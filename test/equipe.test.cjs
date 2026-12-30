'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const lib=require('../equipe.js');
const agora='2026-12-30T13:00:00Z',ontem='2026-12-29T13:00:00Z';
const item=(id,o={})=>({id,ultimo_acesso:ontem,expirado:false,aberturas:1,...o});
test('ordena os retornos pela intenção, depois pela hora, sem duplicar',()=>{
 const f=lib.fila({agora,selecoes:[item('b',{interesses:1}),item('e',{interesses:1,ultimo_acesso:agora})],fichas:[item('c',{vistos:{whatsapp:1}}),item('d',{aberturas:2}),item('a'),item('a')]});
 assert.deepEqual(f.map(x=>x.s.id),['e','b','c','d','a']);
});
test('exclui expirados, futuros, inválidos e fora de sete dias',()=>{
 const f=lib.fila({agora,selecoes:[],fichas:[item('x',{expirado:true}),item('a',{ultimo_acesso:'2026-12-23T12:59:59Z'}),item('ok',{ultimo_acesso:'2026-12-23T13:00:00Z'}),item('b',{ultimo_acesso:'x'}),item('c',{ultimo_acesso:'2026-12-30T13:00:01Z'})]});
 assert.deepEqual(f.map(x=>x.s.id),['ok']);
 assert.throws(()=>lib.fila({agora,erro:'so_admin'}));
});
test('arredondamento do índice não gera alerta falso de divergência',()=>{
 assert.deepEqual(lib.comparar({a:32.5,p:209184,pv:null},32.45,{pp:209183.67}),[]);
 assert.deepEqual(lib.comparar({a:32.5,p:209184},32.44,{pp:209183.40}),['Área divergente','Preço divergente']);
 assert.deepEqual(lib.comparar({a:30,p:100000,pv:80000},30,{pa:100000,pv:80000}),[]);
});
test('vencimento por mês ou por dia, sem inventar datas ausentes',()=>{
 for(const [d,r] of [['2026-12',false],['2026-11',true],['2026-12-29',true],['2026-12-30',false],['2027-01-01',false],[undefined,false]])assert.equal(lib.vencida({d},'2026-12-30'),r);
});
test('concilia modalidades, soma, prazo, área e estoque sem duplicar a unidade',()=>{
 const a=['101',null,30,null,1,1,'disponivel',{pp:123,pv:110}],b=['102',null,35,null,1,2,'disponivel',{}];
 const r=lib.reconciliar({dados:{unidades:[a,b]}},[{n:'101',p:123,pv:110,a:29},{n:'103',a:30}],{
  areaU:x=>x[2],exDe:x=>x[7],precosCampos:()=>[{k:'pp'},{k:'pv'}],precoU:(x,k)=>x[7][k],fluxoDe:(d,x,k)=>x===a&&k==='pp'?{linhas:[{d:'2026-11'}],diferenca:50}:null,gradeDivergente:()=>false,emConferencia:()=>false,hoje:'2026-12-30'
 });
 assert.equal(r.ofertas,2);assert.equal(r.pendentes,2);assert.equal(r.extras,1);assert.equal(r.linhas.length,3);
 for(const txt of ['Vencimento','Total difere','Área divergente','Sem preço','fora da lista'])assert.ok(JSON.stringify(r).includes(txt));
});
const esc=x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;');
function simular(){
 const box={isConnected:true,innerHTML:'',querySelectorAll:()=>[],querySelector:()=>box}, acoes={}, chamadas=[],m=new Map();
 const S={geracao:0,cod:'teste',byId:new Map([['teste',{id:'teste',nome:'Projeto'}]]),det:new Map(),promoEm:Date.now()};
 let lista=[item('ref',{cliente:'<script>',projeto:'teste'})], corpo='';
 global.document={getElementById:()=>box};
 const ctx={S,LS:{get:k=>m.get(k),set:(k,v)=>!!m.set(k,v)},acoes,esc,genio:()=>'',dono:()=>'dono_mock',enOque:()=>'<html>',toast:()=>{},
  rpc:async(fn,args)=>{
   chamadas.push({fn,args});
   if(fn==='espelhos_retomar_35')return {agora,selecoes:[],fichas:lista};
   if(fn==='espelhos_retorno_35'){lista=args.p_acao==='desfazer'?[item('ref')]:[];return {ok:true};}
   if(fn==='espelhos_favoritos_35')return {ok:true,projetos:['Teste'],buscas:[]};
  },
  carregarPromo:async()=>{},detalhe:async pid=>({id:pid,dados:{unidades:[['101',null,30,null,0,0,'disponivel',{pp:110}]]}}),
  areaU:u=>u[2],gradeDivergente:()=>false,emConferencia:()=>false,precoU:(u,k)=>u[7][k],mtMapa:()=>'https://example.org/map',precosCampos:()=>[{k:'pp',label:'Comercial'}],apresentar:()=>'',abrirFolha:()=>{},corpoFolha:t=>{corpo=t;},BRL2:v=>'R$ '+v,fmtM2:n=>n+' m²',
  selecao:()=>ctx.opcoes,AV:{},
 };
 return {a:lib.instalar(ctx),ctx,box,acoes,chamadas,m,setLista:v=>lista=v,getCorpo:()=>corpo};
}
test('Enviadas escapa nomes e textos, adia e desfaz usando a mesma referência',async()=>{
 const {a,acoes,box,chamadas}=simular();await a.retomar();
 assert.ok(box.innerHTML.includes('&lt;script&gt;'));assert.ok(!box.innerHTML.includes('<html>'));
 const el={closest:()=>box,dataset:{i:0}};await acoes['f35-adiar'](el);
 assert.match(box.innerHTML,/Adiado para amanhã/);await acoes['f35-desfazer'](el);
 assert.deepEqual(chamadas.filter(x=>x.fn==='espelhos_retorno_35').map(x=>[x.args.p_acao,x.args.p_tipo,x.args.p_id]),[['amanha','fic','ref'],['desfazer','fic','ref']]);
});
test('uma nova interação do cliente invalida a ação antiga',async()=>{
 const {a,acoes,box,chamadas,setLista}=simular();await a.retomar();setLista([item('ref',{ultimo_acesso:agora})]);
 await acoes['f35-ok']({closest:()=>box,dataset:{i:0}});
 assert.equal(chamadas.some(x=>x.fn==='espelhos_retorno_35'),false);
 assert.match(box.textContent,/Atualize/);
});
test('favorito local não dispara comunicação, sincronização envia apenas identificadores',async()=>{
 const {acoes,chamadas,box,ctx}=simular();
 acoes['f35-fav']({dataset:{p:'teste'},closest:()=>null});assert.equal(chamadas.length,0);
 await acoes['f35-sync']({closest:()=>box});
 assert.deepEqual(chamadas[0].args,{p_codigo:ctx.S.cod,p_dono:'dono_mock',p_projetos:['teste'],p_buscas:[]});
});
test('modo visita consulta preço e mapa e recusa unidade que saiu do espelho',async()=>{
 const {acoes,getCorpo,ctx}=simular();
 await acoes['f35-visita']({dataset:{p:'teste',n:'101',modo:'pp'}});
 assert.match(getCorpo(),/R\$ 110/);assert.match(getCorpo(),/Ver no mapa/);
 await acoes['f35-visita']({dataset:{p:'teste',n:'202',modo:'pp'}});
 assert.match(getCorpo(),/Não foi possível confirmar/);
});
test('comparação não apresenta preço divergente e mostra de dois a quatro com preço vigente',async()=>{
 const {ctx,acoes,getCorpo}=simular();
 ctx.S.cp={modo:'pp'};
 ctx.opcoes=Array.from({length:4},(_,i)=>({p:String(i),n:'101',v:110,k:'pp'}));
 for (const {p} of ctx.opcoes)ctx.S.byId.set(p,{id:p,nome:'Residencial '+p});
 await acoes['f35-comparar']();assert.equal((getCorpo().match(/e35-cartao/g)||[]).length,4);
 ctx.opcoes=ctx.opcoes.slice(0,2);await acoes['f35-comparar']();assert.equal((getCorpo().match(/e35-cartao/g)||[]).length,2);
 ctx.opcoes[0].v=75;await acoes['f35-comparar']();assert.match(getCorpo(),/Não foi possível confirmar/);
});
test('leitor só aceita PDFs do acervo autorizado para o projeto nas novas fontes',()=>{
 const pdf={u:'https://www.fitcasa.com.br/book.pdf',k:'book'};
 assert.ok(lib.pdfPublico(pdf,'https://example.com',[pdf]));
 assert.ok(!lib.pdfPublico(pdf,'https://example.com',[]));
 for(const x of [{u:pdf.u+'?versao=vetada'},{u:'https://example.com/privado.pdf'},{k:'pasta'},{interno:true}]){
   const reg={...pdf,...x};assert.ok(!lib.pdfPublico(reg,'https://example.com',[reg]));
 }
});
