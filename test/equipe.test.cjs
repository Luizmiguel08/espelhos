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
function simular(opt={}){
 const box={isConnected:true,innerHTML:'',querySelectorAll:()=>[],querySelector:()=>box}, acoes={}, chamadas=[],m=new Map();
 const S={geracao:0,cod:'teste',byId:new Map([['teste',{id:'teste',nome:'Projeto'}]]),det:new Map(),promoEm:Date.now()};
 let lista=[item('ref',{cliente:'<script>',projeto:'teste'})], corpo='';
 global.document={getElementById:()=>box};
 const ctx={S,LS:{get:k=>m.get(k),set:(k,v)=>!!m.set(k,v)},acoes,esc,genio:()=>opt.wa||'',dono:()=>opt.dono||'dono_mock',agora:()=>opt.agora??Date.now(),enOque:()=>'<html>',toast:()=>{},
  rpc:async(fn,args)=>{
   chamadas.push({fn,args});
   if(opt.interceptar){
     const r=await opt.interceptar(fn,args);
     if(r!==undefined)return r;
   }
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

const botaoRetorno=(box,i=0,rodada)=>({closest:()=>box,isConnected:true,dataset:{i:String(i),rodada}});
const gravacoes=st=>st.chamadas.filter(q=>q.fn==='espelhos_retorno_35');
const respostaFila=(fichas,extras={})=>({agora,selecoes:[],fichas,...extras});

test('Retomar usa a leitura mais recente, o maior sinal no empate e separa os tipos de link',()=>{
 const r=respostaFila([item('mesmo',{interesses:1}),item('mesmo',{ultimo_acesso:agora}),
   item('mesmo',{ultimo_acesso:agora,vistos:{whatsapp:1}}),item('  '),item(7),null],
   {selecoes:[item('mesmo',{interesses:1})]});
 for(const fichas of [r.fichas,r.fichas.slice().reverse()]){
   const fila=lib.fila({...r,fichas});
   assert.deepEqual(fila.map(x=>[x.k,x.t,x.prioridade]),[['sel:mesmo',Date.parse(ontem),0],['fic:mesmo',Date.parse(agora),1]]);
 }
 for(const x of [{ok:false},{erro:'sem_cadastro'}])assert.throws(()=>lib.fila({...r,...x}));
});

test('Retomar mostra os oito primeiros, abre os demais e oferece comandos para revisão humana',async()=>{
 const st=simular({wa:'5511000000000'});
 st.setLista(Array.from({length:10},(_,i)=>item('id'+i,{cliente:'Pessoa '+i,aberturas:i===1?2:1,interesses:i===9?1:0})));
 await st.a.retomar();
 const h=st.box.innerHTML;
 assert.match(h,/Retomar hoje · 10/);
 assert.match(h,/1\. Interesse declarado/);
 assert.match(h,/Pessoa 9/);
 assert.match(h,/Mostrar mais retornos · 8 de 10/);
 assert.equal((h.match(/data-acao="f35-ok"/g)||[]).length,8);
 assert.match(h,/Retomar%20hoje/);
 assert.match(h,/Minhas%20visitas%20de%20hoje/);
 assert.match(h,/Meu%20app%20est%C3%A1%20ligado/);
 assert.ok([...h.matchAll(/href="([^"]+)"/g)].every(m=>!m[1].includes('Pessoa')));
 st.acoes['f35-mais'](botaoRetorno(st.box));
 assert.equal((st.box.innerHTML.match(/data-acao="f35-ok"/g)||[]).length,10);
 assert.equal(st.chamadas.length,1);
});

test('uma posição antiga não identifica outro retorno depois de atualizar a lista',async()=>{
 const st=simular();await st.a.retomar();
 const rodada=st.box.innerHTML.match(/data-rodada="(\d+)"/)[1];
 st.setLista([item('outra')]);await st.a.retomar();
 await st.acoes['f35-ok'](botaoRetorno(st.box,0,rodada));
 assert.equal(st.chamadas.length,2);
 assert.equal(gravacoes(st).length,0);
});

test('nova ordem preserva a referência e novo sinal de interesse exige revisão',async()=>{
 const st=simular();await st.a.retomar();
 st.setLista([item('outra',{interesses:1}),item('ref')]);
 await st.acoes['f35-ok'](botaoRetorno(st.box));
 assert.equal(gravacoes(st).length,1);assert.equal(gravacoes(st)[0].args.p_id,'ref');
 assert.match(st.box.innerHTML,/Atendimento registrado/);
 st.setLista([item('ref')]);await st.a.retomar();
 assert.doesNotMatch(st.box.innerHTML,/f35-desfazer/);
 st.setLista([item('ref',{interesses:1})]);
 await st.acoes['f35-adiar'](botaoRetorno(st.box));
 assert.equal(gravacoes(st).length,1);
 assert.match(st.box.textContent,/Atualize/);
});

test('validade de 15 minutos vale antes e durante a releitura e independe de ajuste no relógio do aparelho',async()=>{
 for(const momento of ['antes','durante','servidor']){
   const opt={agora:1000},st=simular(opt);
   await st.a.retomar();
   if(momento==='antes')opt.agora+=900000;
   opt.interceptar=()=>{
     if(momento==='durante')opt.agora+=900000;
     if(momento==='servidor')return respostaFila([item('ref')],{agora:'2026-12-30T13:15:00Z'});
   };
   await st.acoes['f35-ok'](botaoRetorno(st.box));
   assert.equal(gravacoes(st).length,0,momento);
   assert.equal(st.chamadas.length,momento==='antes'?1:2);
   assert.match(st.box.textContent,/venceu/);
 }
});

test('desfazer não prolonga a validade por meio de nova consulta',async()=>{
 const opt={agora:0},st=simular(opt);
 await st.a.retomar();
 opt.agora=899999;
 await st.acoes['f35-ok'](botaoRetorno(st.box));
 assert.match(st.box.innerHTML,/f35-desfazer/);
 opt.agora=900000;
 await st.acoes['f35-desfazer'](botaoRetorno(st.box));
 assert.deepEqual(gravacoes(st).map(x=>x.args.p_acao),['atendido']);
 assert.match(st.box.textContent,/venceu/);
});

test('desfazer respeita o prazo original do servidor quando o relógio local está atrasado',async()=>{
 const opt={agora:0},st=simular(opt);
 await st.a.retomar();
 let consultas=0;
 opt.interceptar=fn=>{
   if(fn!=='espelhos_retomar_35')return;
   consultas++;
   if(consultas===1)return respostaFila([item('ref')],{agora:'2026-12-30T13:10:00Z'});
   return respostaFila([],{agora:consultas===2?'2026-12-30T13:10:03Z':'2026-12-30T13:15:00Z'});
 };
 await st.acoes['f35-ok'](botaoRetorno(st.box));
 assert.match(st.box.innerHTML,/f35-desfazer/);
 await st.acoes['f35-desfazer'](botaoRetorno(st.box));
 assert.equal(gravacoes(st).length,1);
 assert.match(st.box.textContent,/venceu/);
});

test('troca de dono ou nova entrada não aproveita uma lista antiga nem bloqueia a consulta seguinte',async()=>{
 for(const troca of ['dono','entrada']){
   const opt={},st=simular(opt);
   await st.a.retomar();
   let liberar;
   opt.interceptar=()=>new Promise(resolve=>{liberar=resolve;});
   const anterior=st.acoes['f35-adiar'](botaoRetorno(st.box));
   await st.acoes['f35-ok'](botaoRetorno(st.box));
   assert.equal(st.chamadas.length,2);
   if(troca==='dono')opt.dono='novo_dono';
   else{st.ctx.S.geracao++;st.a.limpar();}
   opt.interceptar=null;st.setLista([item('novo',{cliente:'Atual'})]);
   await st.a.retomar();
   liberar(respostaFila([item('ref')]));
   await anterior;
   assert.equal(st.chamadas.length,3);
   assert.equal(gravacoes(st).length,0);
   assert.match(st.box.innerHTML,/Atual/);
   assert.doesNotMatch(st.box.innerHTML,/Adiado para amanhã/);
 }
});

test('resposta não confirmada não informa atendimento nem oferece desfazer',async()=>{
 const st=simular({interceptar:fn=>fn==='espelhos_retorno_35'?{ok:'false'}:undefined});
 await st.a.retomar();
 await st.acoes['f35-ok'](botaoRetorno(st.box));
 assert.equal(gravacoes(st).length,1);
 assert.match(st.box.textContent,/Não foi possível confirmar/);
 assert.doesNotMatch(st.box.innerHTML,/f35-desfazer|Atendimento registrado/);
});

const relatorio=()=>({
 total:5,nao_identificados:1,crm:4,visitas:3,propostas:2,vendas:2,presenca_venda:1,
 links:9,abertos:6,reabertos:2,fonte_em:'2026-12-30T01:15:00Z',itens:[
   {id:'b',agendadas:0,crm:0,visitas:0,propostas:0,vendas:0,baixas:12},
   {id:'a',agendadas:4,crm:3,visitas:2,propostas:1,vendas:1,baixas:0}
 ]
});
const gestor=(r,dias=7)=>lib.painelConversao(r,dias,new Map([['a','<Projeto A>'],['b','Projeto B']]),esc);
test('gestão separa vendas, comparecimentos, baixas e agendamentos sem projeto nos quatro períodos',()=>{
 for(const dias of [1,7,30,90]){
   const html=gestor(relatorio(),dias);
   assert.ok(html.includes(dias===1?'Hoje':'Últimos '+dias+' dias'));
   assert.match(html,/Agendamentos<\/span><strong>5</);
   assert.match(html,/Vendas registradas<\/span><strong>2</);
   assert.match(html,/Visita → venda<\/span><strong>33,3%/);
   assert.match(html,/12 baixas no espelho/);
   assert.match(html,/1 agendamento sem projeto confirmado entra apenas nos totais/);
   assert.match(html,/9 links criados no período · 6 abertos · 2 reabertos/);
   assert.match(html,/29\/12\/2026.*22:15/);
   assert.ok(html.indexOf('&lt;Projeto A&gt;')<html.indexOf('Projeto B'));
   assert.doesNotMatch(html,/<Projeto A>/);
   assert.equal((html.match(/scope="row"/g)||[]).length,2);
 }
});

test('gestão mostra falta de dados, denominador zero e totais que exigem revisão',()=>{
 const incompleto=gestor({total:0,visitas:0,presenca_venda:0,itens:[]});
 assert.match(incompleto,/Agendamentos<\/span><strong>0</);
 assert.match(incompleto,/Vendas registradas<\/span><strong>—</);
 assert.match(incompleto,/Visita → venda<\/span><strong>—/);
 assert.match(incompleto,/Sem comparecimentos/);
 const incorreto=gestor({...relatorio(),total:8,presenca_venda:4});
 assert.match(incorreto,/não fecham com o total/);
 assert.match(incorreto,/precisam de conferência/);
 assert.match(incorreto,/Visita → venda<\/span><strong>—/);
 assert.doesNotMatch(incorreto,/133,3%|NaN|undefined/);
 const r=relatorio();
 for(const x of [{erro:'so_admin'},{total:-1},{vendas:1.5},{visitas:'inválido'},{itens:[r.itens[0],r.itens[0]]}]){
   assert.throws(()=>gestor({...r,...x}));
 }
 assert.throws(()=>gestor(r,31));
});

test('modo visita mostra o preço por m² e solicita atualização se a área mudou',async()=>{
 const {ctx,acoes,getCorpo}=simular();
 ctx.S.cp={modo:'pp'};
 ctx.opcoes=['a','b'].map(p=>({p,n:'101',v:110,k:'pp',ar:30}));
 for (const {p} of ctx.opcoes)ctx.S.byId.set(p,{id:p,nome:'Residencial '+p});
 await acoes['f35-comparar']();
 assert.equal((getCorpo().match(/por m²/g)||[]).length,2);
 ctx.opcoes[0].ar=31;
 await acoes['f35-comparar']();
 assert.match(getCorpo(),/Não foi possível confirmar/);
});
