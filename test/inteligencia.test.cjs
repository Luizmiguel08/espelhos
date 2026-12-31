'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const lib=require('../inteligencia.js');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const agora='2026-12-31T15:00:00Z';
const grupos=[
  {motivo:'reforco',abordagem:'fluxo',clientes:10,avancos:2,vendas:1},
  {motivo:'reforco',abordagem:'comparativo',clientes:5,avancos:3,vendas:1},
  {motivo:'mensal',abordagem:'fluxo',clientes:8,avancos:3,vendas:2}
];
const resposta={ok:true,agora,grupos};
const f={motivo:'',abordagem:'',ordem:'clientes'};
test('rejeita grupos pequenos, duplicados, não reconhecidos e contagens inconsistentes',()=>{
  const g=grupos[0];
  for(const mudanca of [{clientes:4},{clientes:Infinity},{clientes:'10'},{avancos:0},{avancos:11},{avancos:1.5},{vendas:-1},
    {vendas:3},{motivo:'falso'},{abordagem:'__proto__'}])assert.throws(()=>lib.conferir({...resposta,grupos:[{...g,...mudanca}]}));
  for(const m of [{ok:false},{erro:'privado'},{agora:null},{grupos:null},{grupos:[g,g]}])assert.throws(()=>lib.conferir({...resposta,...m}));
  assert.deepEqual(lib.conferir({...resposta,grupos:[{...g,cliente:'privado',detalhe:'confidencial'}]}),[g]);
});
test('filtra por dois critérios e ordena por proporção sem alterar a base de clientes',()=>{
  assert.deepEqual(lib.filtrar(grupos,f),[grupos[0],grupos[2],grupos[1]]);
  assert.deepEqual(lib.filtrar(grupos,{...f,motivo:'reforco',ordem:'avancos'}),[grupos[1],grupos[0]]);
  assert.deepEqual(lib.filtrar(grupos,{...f,abordagem:'fluxo',ordem:'vendas'}),[grupos[2],grupos[0]]);
  assert.deepEqual(lib.filtrar(grupos,{...f,motivo:'mensal',abordagem:'comparativo'}),[]);
  assert.deepEqual(lib.filtrar(grupos,{...f,motivo:'mensal',abordagem:'fluxo'}),[grupos[2]]);
});
test('taxa usa clientes distintos do próprio grupo e vendas são declaradas',()=>{
  const h=lib.aprendizado(grupos,f,agora);
  assert.match(h,/90 dias/);
  assert.match(h,/Vendas declaradas/);
  assert.match(h,/37,5%/);
  assert.match(h,/3 de 8/);
  assert.match(h,/Evite somá-las/);
  assert.doesNotMatch(h,/23 clientes|8 de 23|4 de 23|melhor abordagem/i);
  assert.match(lib.aprendizado([],f,agora),/base suficiente/);
  assert.match(lib.resultados([]),/ampliar os filtros/);
});
const aguardar=()=>new Promise(ok=>setImmediate(ok));
function ambiente(completo=false){
  const painel={innerHTML:'',contains:()=>true,querySelector:k=>k==='#in-resultados'?lista:null};
  const lista={innerHTML:''};
  const gestao={innerHTML:'',focus(){},querySelector:()=>null},atalho={hidden:true},estoque={innerHTML:'',contains:()=>false,querySelector:()=>null};
  const box={isConnected:true,querySelector:k=>k==='#in-aprendizado'?painel:completo?({'#in-gestao':gestao,'#in-estoque':estoque,'[data-int="ir-gestao"]':atalho}[k]||null):null,replaceChildren(){this.isConnected=false;}};
  const s={box,painel,lista,gestao,estoque,atalho,admin:false,permissoes:[],S:{cod:'TESTE',geracao:0,byId:new Map()},chamadas:[],dono:'aparelho',buscar:()=>resposta};
  const vmctx={document:{getElementById:()=>box,addEventListener:(k,v)=>{s[k]=v;}},location:{hash:'#/inteligencia'}};
  vm.createContext(vmctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','inteligencia.js'),'utf8'),vmctx);
  const pos=[];
  s.vmctx=vmctx;
  s.inst=vmctx.EspelhosInteligencia.instalar({S:s.S,dono:()=>s.dono,pos,BRL2:n=>'R$ '+n,
    ehAdmin:async forcar=>{s.permissoes.push(forcar);s.S.admin=s.admin;return s.admin;},
    rpc:async(fn,dados)=>{s.chamadas.push({fn,...dados});return s.buscar(fn);}});
  s.iniciar=async()=>{s.inst.tela();pos.shift()();await aguardar();};
  s.clicar=async k=>{await box.onclick({target:{closest:()=>({dataset:{int:k}})}});await aguardar();};
  s.mudar=(name,value)=>box.onchange({target:{name,value}});
  return s;
}
test('a equipe consulta grupos anônimos e usa filtros locais sem novas chamadas',async()=>{
  const a=ambiente();
  await a.iniciar();
  assert.match(a.painel.innerHTML,/Resultados por abordagem/);
  a.mudar('motivo','mensal');
  assert.match(a.lista.innerHTML,/3 de 8/);
  assert.doesNotMatch(a.lista.innerHTML,/3 de 5/);
  a.mudar('abordagem','comparativo');
  assert.match(a.lista.innerHTML,/ampliar/);
  await a.clicar('limpar');
  assert.match(a.painel.innerHTML,/3 grupos disponíveis/);
  assert.deepEqual(a.chamadas,[{fn:'espelhos_aprendizado_37',p_codigo:'TESTE',p_dono:'aparelho'}]);
});
test('falha no servidor remove os resultados antigos e não exibe conteúdo bruto',async()=>{
  const a=ambiente();
  await a.iniciar();
  a.buscar=()=>({erro:'interno <img src=x>',grupos});
  await a.clicar('atualizar');
  assert.match(a.painel.innerHTML,/Tentar novamente/);
  assert.doesNotMatch(a.painel.innerHTML,/interno|3 de 8/);
});
test('descarta consultas atrasadas em outra rota, navegador, sessão ou após sair',async()=>{
  for(const trocar of [a=>a.S.cod='',a=>a.S.geracao++,a=>a.dono='outra',a=>a.vmctx.location.hash='#/mais',a=>a.inst.limpar()]){
    const a=ambiente();
    let responder;
    a.buscar=()=>new Promise(ok=>{responder=ok;});
    await a.iniciar();
    trocar(a);
    responder(resposta);
    await aguardar();
    assert.doesNotMatch(a.painel.innerHTML,/Resultados por abordagem/);
  }
});
const unidade=(extra={})=>({ref:'A1A2B3C4',projeto:'condominio',modo:'pp',unidade:'301',anterior:200000.01,preco:200000,
  status:'disponivel',voltou:true,desde:'2026-12-28T12:00:00Z',alteracao:'2026-12-30T09:30:00Z',...extra});
const estoque=unidades=>lib.conferirEstoque({ok:true,agora,unidades});
test('estoque preserva centavos e admite baixa e retorno da mesma unidade sem duplicá-la',()=>{
  const dados=estoque([unidade(),unidade({ref:'ABCDEF00',anterior:199000,voltou:false,projeto:'outro'})]);
  assert.equal(dados[0].delta,-.01);
  assert.deepEqual(lib.filtrarEstoque(dados,{movimento:'voltou'}),[dados[0]]);
  assert.deepEqual(lib.filtrarEstoque(dados,{movimento:'baixou'}),[dados[0]]);
  assert.deepEqual(lib.filtrarEstoque(dados,{movimento:'subiu',projeto:'outro'}),[dados[1]]);
  const h=lib.linhasEstoque(dados,1,()=>'<img>',n=>'R$ '+n);
  assert.match(h,/Baixou R\$ 0.01/);
  assert.match(h,/#\/demanda\?comparar=A1A2B3C4/);
  assert.match(h,/Mostrar mais/);
  assert.doesNotMatch(h,/<img|ABCDEF00/);
});
test('indisponíveis e itens em revisão não geram alertas de preço ou atalhos de fluxo',()=>{
  const dados=estoque(['vendida','reservada','processo_final','revisao','disponivel'].map((status,i)=>unidade({unidade:String(i),status,preco:i===4?null:150000})));
  assert.equal(lib.filtrarEstoque(dados,{movimento:'indisponivel'}).length,3);
  assert.equal(lib.filtrarEstoque(dados,{movimento:'revisao'}).length,2);
  assert.equal(lib.filtrarEstoque(dados,{movimento:'voltou'}).length,0);
  assert.equal(lib.filtrarEstoque(dados,{movimento:'baixou'}).length,0);
  assert.doesNotMatch(lib.linhasEstoque(dados,12,x=>x,n=>String(n)),/Comparar fluxo|150000|Voltou ao estoque/);
});
test('estoque rejeita referências inválidas, duplicação e bases ausentes',()=>{
  assert.throws(()=>estoque([unidade(),unidade()]));
  for(const dado of [{ref:'???'},{anterior:0},{preco:-1},{desde:null},{status:'outro'}])assert.throws(()=>estoque([unidade(dado)]));
});
test('unidade anterior sem preço não inventa diferença nem derruba as demais',()=>{
  const r=estoque([unidade({anterior:null}),unidade({unidade:'302'})]);
  assert.equal(lib.filtrarEstoque(r,{movimento:'baixou'}).length,1);
  assert.match(lib.linhasEstoque(r,12,x=>x,n=>String(n)),/Sem preço anterior/);
});
const resumo={ok:true,agora,clientes:7,demandas:9,retornos:3,propostas:4,respostas:6,visitas:8,vendas:2,
  projetos:[{projeto:'Bosque',clientes:6,demandas:6},{projeto:'Parque',clientes:3,demandas:3}],motivos:[{motivo:'mensal',clientes:6},{motivo:'reforco',clientes:3}]};
function completo(admin=true){
  const a=ambiente(true);
  a.admin=admin;
  a.buscar=fn=>fn==='espelhos_aprendizado_37'?resposta:fn==='espelhos_estoque_37'?{ok:true,agora,unidades:[unidade()]}:resumo;
  return a;
}
test('painel confere totais, aceita respostas de propostas anteriores e não soma clientes por grupo',()=>{
  const r=lib.conferirExecutivo(resumo);
  assert.equal(r.respostas,6);
  assert.match(lib.respostaGestao(r,'resumo'),/7 clientes/);
  assert.match(lib.respostaGestao(r,'projetos',v=>v),/Evite somar/);
  assert.doesNotMatch(lib.respostaGestao(r,'projetos',()=>'<img>'),/<img/);
  for(const d of [{clientes:null},{demandas:1},{retornos:10},{visitas:-1},{motivos:[{motivo:'mensal',clientes:8}]},{erro:'apenas gestores'}]){
    assert.throws(()=>lib.conferirExecutivo({...resumo,...d}));
  }
});
test('consulta local identifica temas disponíveis e rejeita dados individuais ou outro período',()=>{
  assert.equal(lib.tema('Onde está a demanda?'),'projetos');
  assert.equal(lib.tema('Quais as principais objeções?'),'motivos');
  assert.equal(lib.tema('Quantos retornos pendentes?'),'retornos');
  assert.equal(lib.tema('Quantas propostas receberam respostas?'),'propostas');
  assert.equal(lib.tema('Visitas e vendas'),'vendas');
  assert.equal(lib.tema('Qual o corretor com mais vendas?'),'');
  assert.equal(lib.tema('Visitas de ontem'),'');
  assert.equal(lib.tema('Vendas em 2025'),'');
});
test('usuário comum consulta estoque e aprendizado, sem solicitar o resumo executivo',async()=>{
  const a=completo(false);
  await a.iniciar();
  assert.deepEqual(a.chamadas.map(x=>x.fn),['espelhos_aprendizado_37','espelhos_estoque_37']);
  assert.match(a.estoque.innerHTML,/Estoque da minha carteira/);
  assert.equal(a.gestao.innerHTML,'');
  assert.equal(a.atalho.hidden,true);
  await a.clicar('pergunta-vendas');
  assert.equal(a.chamadas.length,2);
});
test('perguntas revalidam o perfil, usam a RPC agregada sem transmitir texto e ocultam o painel ao revogar',async()=>{
  const a=completo();
  await a.iniciar();
  assert.equal(a.atalho.hidden,false);
  assert.match(a.gestao.innerHTML,/Resumo executivo/);
  await a.clicar('pergunta-projetos');
  assert.match(a.gestao.innerHTML,/Bosque/);
  await a.box.onsubmit({target:{id:'in-pergunta',elements:{pergunta:{value:'Quantos retornos pendentes?'}}},preventDefault(){}});
  assert.match(a.gestao.innerHTML,/Retornos devidos hoje/);
  assert.deepEqual(a.chamadas.at(-1),{fn:'espelhos_executivo_37',p_codigo:'TESTE',p_dono:'aparelho'});
  assert.deepEqual(a.permissoes,[true,true,true]);
  a.admin=false;
  await a.clicar('pergunta-motivos');
  assert.equal(a.gestao.innerHTML,'');
  assert.equal(a.atalho.hidden,true);
});
test('gestão não reaparece ao ocultar a página durante uma consulta administrativa',async()=>{
  const a=completo();
  await a.iniciar();
  let concluir;
  a.buscar=()=>new Promise(ok=>{concluir=ok;});
  const pedido=a.clicar('atualizar-gestao');
  await aguardar();
  a.vmctx.document.visibilityState='hidden';
  a.visibilitychange();
  concluir(resumo);
  await pedido;
  assert.equal(a.gestao.innerHTML,'');
  a.admin=false;
  a.vmctx.document.visibilityState='visible';
  a.visibilitychange();
  await aguardar();
  assert.equal(a.gestao.innerHTML,'');
});
