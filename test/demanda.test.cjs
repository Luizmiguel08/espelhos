'use strict';
// Testes locais. Todos os dados, o DOM e as chamadas ao serviço são simulados.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const demanda=require('../demanda.js'),motor=require('../demanda-motor.js');
const dia='2026-12-31',agora=dia+'T12:00:00Z';
const base={projeto:'residencial',modo:'pp',unidades:['301','302'],entrada:30000,mensal:2500,dezembro:13500,chaves:10000,financiamento:200000,
  apelido:'Iniciais internas',condicao:'Condição confidencial',motivo:'reforco',meses:{}};
const perfil=(p={})=>({...base,id:'p1',cliente:'crm-secreto',estado:'confirmada',atualizado:agora,ref:'A12B34CD',...p});
const rascunho=perfil({id:'p2',cliente:null,estado:'pendente'});
const form={...base,entrada:'30.000,00',meses:[['2027-05','3.100,50']]};
const fluxo={src:'T',preco:300000,total:300000,linhas:[{t:'ato',n:1,v:30000},{t:'mensal',n:24,v:1500,d:'2027-01'},
  {t:'semestral',n:4,v:6000,d:'2027-06'},{t:'chaves',n:1,v:10000,d:'2029-01'},{t:'fin',n:1,v:200000}]};
const ofertas=['301','302'].map(id=>({id,status:'disponivel',fluxo}));
const simular=(perfis=[perfil(),rascunho],id=null)=>demanda.simular(perfis,ofertas,dia,2,id,motor);
const contexto={nome:'Residencial',modo:'pp',agora,desconto:2,plano:'livre',grupo:[perfil(),rascunho]};
test('valores brasileiros preservam centavos e zero, com limites explícitos',()=>{
  const {dinheiro:d}=demanda;
  assert.equal(d('R$ 1.234,50'),1234.5);
  assert.equal(d('125.40'),125.4);
  assert.equal(d(0),0);
  assert.equal(d(' '),null);
  assert.equal(d('1.000.000.000'),1e9);
  for(const v of ['1.000.000.000,01','1e2','-1200','1,234.56','2.50.0','1,123','A','1 2 3'])assert.ok(Number.isNaN(d(v)),v);
  const r=demanda.validar({...form,junho:0,mensal:0});
  assert.deepEqual(r.perfil.meses,{'2027-05':3100.5});
  assert.equal(r.perfil.mensal,0);
  assert.equal(r.perfil.junho,0);
  assert.ok(!('preco' in r.perfil));
});
test('rejeita falta de reservas, datas inválidas, meses repetidos, documentos e opções não aceitas',()=>{
  const validar=d=>demanda.validar({...form,...d});
  for(const campo of ['entrada','mensal','chaves','financiamento','motivo','projeto','modo'])assert.equal(validar({[campo]:''}).campo,campo);
  for(const entrada of [{preco:'0'},{unidades:[]},{unidades:Array.from({length:41},(_,i)=>String(i))},{modo:'pv'},{motivo:'__proto__'},
    {apelido:'contato@exemplo'},{condicao:'123.456.789-00'},{condicao:'x'.repeat(241)},{meses:[['2027-13','0']]},
    {meses:[['2027-01','100'],['2027-01','1']]},{meses:Array.from({length:37},(_,i)=>[(2027+i)+'-01','200'])}]){
    assert.ok(validar(entrada).msg,JSON.stringify(entrada));
  }
  assert.deepEqual(validar({unidades:['302','302']}).perfil.unidades,['302']);
});
test('o Gênio recebe apenas o comando e a referência no número validado da resposta',()=>{
  const numero='+55 (11) 90000-0000';
  const link=demanda.linkGenio(rascunho,numero);
  assert.equal(new URL(link).searchParams.get('text'),'Vincular demanda A12B34CD');
  assert.equal(new URL(link).origin,'https://wa.me');
  assert.doesNotMatch(link,/crm-secreto|confidencial|Iniciais|residencial/);
  assert.equal(demanda.linkGenio(perfil(),numero),'');
  assert.equal(demanda.linkGenio({...rascunho,ref:'A12B34CD&foo=x'},numero),'');
  for(const fone of ['',null,'11900000000','+5511900000000?x=1',{},['5599900000000']])assert.equal(demanda.linkGenio(rascunho,fone),'');
});
test('dados retornados são escapados no formulário, na memória e no histórico',()=>{
  const ataque='</textarea><img src=x onerror="x()">',p={...rascunho,apelido:ataque,condicao:ataque,historico:[{em:agora,evento:ataque}]};
  for(const h of [demanda.ficha(p,0,{}),demanda.formulario([{id:'x',nome:ataque}],p)]){
    assert.doesNotMatch(h,/<img|<script/);
    assert.match(h,/&lt;img/);
  }
  assert.doesNotMatch(demanda.ficha(p,0,{}),/wa\.me/);
  assert.match(demanda.ficha(p,0,{}),/Copiar comando/);
});
test('unidades divergentes ou repetidas ficam fora do cálculo, sem inventar preço',()=>{
  const u=(n,s='disponivel',a=45,p=300000)=>[n,null,a,null,1,1,s,{pp:p}];
  const det={dados:{unidades:[u('301'),u(301),u(302),u(303,'vendida'),u(304),u(305),u(306,'disponivel',0),u(307,'disponivel',45,0)]}};
  const lista=demanda.unidadesDoProjeto(det,'pp',{areaU:a=>a[2],precoU:(a,k)=>a[7][k],gradeDivergente:(d,a)=>a[0]===304,emConferencia:(d,a)=>a[0]===305,fluxoDe:()=>fluxo});
  assert.deepEqual(lista.map(u=>u.status),['revisao','disponivel','vendida','revisao','revisao','revisao','revisao']);
  assert.deepEqual(lista.filter(x=>x.fluxo).map(x=>x.id),['302']);
});
test('rascunho só simula separadamente e nunca oferece resumo ou cópia para a construtora',()=>{
  assert.equal(simular([rascunho]),null);
  assert.equal(simular([perfil()],rascunho.id),null);
  const resultado=simular([rascunho],rascunho.id);
  assert.equal(resultado.mensal.alocados,1);
  const h=demanda.painel({...contexto,resultado,rascunho:rascunho.id});
  assert.match(h,/Simulação individual/);
  assert.doesNotMatch(h,/data-dm="copiar"|dm-resumo/);
});
test('apenas o perfil confirmado mais recente por cliente entra no agrupamento',()=>{
  const anterior=perfil({id:'p0',motivo:'preco',atualizado:'2026-12-30T18:00:00Z'}),grupo=[anterior,perfil(),rascunho,perfil({id:'sem',cliente:null})];
  const r=simular(grupo);
  assert.equal(r.duplicados,1);
  assert.equal(r.tabela.clientes,1);
  assert.deepEqual(demanda.agrupar(grupo,r.tabela),[{motivo:'Reforços',quantidade:1}]);
  assert.equal(r.tabela.alocados,0);
  assert.equal(r.mensal.alocados,1);
  assert.equal(r.dezembro.alocados,1);
});
test('o modo flexível usa somente o fluxo alocado e o resumo não inclui cliente nem unidades',()=>{
  const resultado=simular(),t={...contexto,resultado};
  const txt=demanda.resumo(t.nome,t.modo,t.agora,resultado,t.plano,2);
  assert.match(txt,/Diluir nas mensais \(1\)/);
  assert.doesNotMatch(txt,/dezembro|301|302|crm-secreto|confidencial|Iniciais|A12B34CD/);
  assert.equal(demanda.resumo(t.nome,t.modo,t.agora,resultado,'tabela',2),'');
  const pessoa=demanda.painel(t),equipe=demanda.painel({...t,gestao:true});
  assert.match(pessoa,/Mensal R\$ 2\.500/);
  assert.doesNotMatch(pessoa,/Reforço R\$ 12\.000/);
  assert.match(equipe,/Reforços/);
  assert.doesNotMatch(equipe,/crm-secreto|confidencial|Iniciais|A12B34CD|unidade 301/);
});
const drenar=()=>new Promise(resolve=>setImmediate(resolve));
function ambiente({hash='#/demanda',perfis=[],admin=false,comercial=false}={}){
  let dono='dono-de-teste',usuarioAdmin=admin;
  const chamadas=[],checagens=[],copias=[];
  const pos=[],p={id:base.projeto,nome:'Residencial'},S={byId:new Map([[p.id,p]]),P:[p],cod:'codigo',geracao:1,admin,det:new Map()};
  const caixa=()=>({innerHTML:'',textContent:'',isConnected:true,focus(){},setAttribute(){},removeAttribute(){},replaceChildren(){this.innerHTML='';},
    scrollIntoView(){},querySelectorAll(){return [];},querySelector(s){return alvos[s]||null;}});
  const box=caixa(),alvos=Object.fromEntries(['.dm-erro','#dm-painel','.dm-ficha','h1','h2','form','#dm-unidades','button[type="submit"]'].map(k=>[k,caixa()]));
  alvos.form.elements={projeto:{value:p.id},modo:{value:'pp'}};
  class Dados extends Map{getAll(k){const a=this.get(k);return Array.isArray(a)?a:a?[a]:[];}}
  const eventos={},addEventListener=(k,f)=>{eventos[k]=f;};
  const script={document:{getElementById:()=>box,addEventListener},location:{hash},crypto,URLSearchParams,FormData:Dados,FortalDemanda:motor,addEventListener};
  vm.createContext(script);
  if(comercial)vm.runInContext(fs.readFileSync(path.join(__dirname,'..','comercial.js'),'utf8'),script);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','demanda.js'),'utf8'),script);
  const ctx={S,pos,dono:()=>dono,diaKey:()=>dia,copiar:v=>copias.push(v),
    ehAdmin:async forcar=>{checagens.push(forcar);S.admin=usuarioAdmin;return usuarioAdmin;},
    rpc:async (fn,args)=>{chamadas.push({fn,...args});return st.executar(args);},
    carregarPromo:()=>{S.promoEm=Date.now();},promoNoDet(){},precosCampos:()=>[{k:'pp',label:'Parcelado'}],
    detalhe:async id=>{const det={id,dados:{unidades:ofertas.map(u=>[u.id,null,45,null,1,1,u.status,{pp:300000}])}};S.det.set(id,{v:det,em:Date.now()});return det;},
    areaU:a=>a[2],precoU:(a,k)=>a[7][k],gradeDivergente:()=>false,emConferencia:()=>false,fluxoDe:()=>fluxo};
  const inst=script.EspelhosDemanda.instalar(ctx);
  const st={S,box,alvos,script,inst,chamadas,checagens,copias,eventos,
    executar:()=>({ok:true,agora,perfis}),
    trocarDono:()=>{dono='outra-conta';},
    alterarAdmin:v=>{usuarioAdmin=v;},
    async iniciar(){inst.tela();pos.shift()();await drenar();},
    async clicar(dm,props={}){await box.onclick({target:{closest:()=>({dataset:{dm,...props}})}});await drenar();},
    async salvar(dados){await box.onsubmit({preventDefault(){},target:Object.entries(dados)});await drenar();}};
  return st;
}
test('abertura pela unidade, persistência idempotente após falha, comando e simulação',async()=>{
  const a=ambiente({hash:'#/demanda?p=residencial&u=301'});
  await a.iniciar();
  assert.match(a.box.innerHTML,/Nova demanda/);
  assert.match(a.alvos['#dm-unidades'].innerHTML,/value="301" checked/);
  assert.equal(a.inst.tela(),null,'atualização automática deve preservar o cadastro');
  const dados={...form,unidade:['301'],mes:['2027-05'],valorMes:['3100,50']};
  a.executar=()=>{throw Error('sem rede');};
  await a.salvar(dados);
  assert.match(a.alvos['.dm-erro'].textContent,/Sem confirmação/);
  a.executar=()=>({ok:true,agora,perfil:rascunho});
  await a.salvar(dados);
  const [x,y]=a.chamadas.slice(1);
  assert.equal(x.fn,'espelhos_demanda_36');
  assert.equal(x.p_acao,'salvar');
  assert.equal(x.p_dados.meses['2027-05'],3100.5);
  assert.ok(x.p_dados.requisicao&&x.p_dados.requisicao===y.p_dados.requisicao);
  assert.match(a.box.innerHTML,/Aguardando vínculo/);
  await a.clicar('comando',{i:0});
  assert.deepEqual(a.copias,['Vincular demanda A12B34CD']);
  await a.clicar('simular',{i:0});
  assert.match(a.alvos['#dm-painel'].innerHTML,/Simulação individual/);
});
test('gestão exige permissão renovada, RPC de equipe e nova autorização antes da cópia',async()=>{
  const pessoal=ambiente({perfis:[perfil()]});
  await pessoal.iniciar();
  await pessoal.clicar('gestao');
  assert.doesNotMatch(pessoal.box.innerHTML,/data-dm="gestao"/);
  assert.deepEqual(pessoal.chamadas.map(x=>x.p_acao),['listar']);
  const a=ambiente({admin:true,perfis:[perfil()]});
  await a.iniciar();
  await a.clicar('gestao');
  assert.deepEqual(a.chamadas.map(x=>x.p_acao),['listar','gestao']);
  assert.equal(a.checagens.at(-1),true);
  assert.doesNotMatch(a.box.innerHTML,/Iniciais internas/);
  await a.clicar('plano',{k:'mensal'});
  await a.clicar('copiar');
  assert.equal(a.copias.length,1);
  a.alterarAdmin(false);
  await a.clicar('copiar');
  assert.equal(a.copias.length,1);
  assert.match(a.box.innerHTML,/acesso à equipe/);
});
test('nega o relatório se a RPC recusar, mesmo com acesso administrativo local',async()=>{
  const a=ambiente({admin:true});
  await a.iniciar();
  a.executar=()=>({erro:'Permissão revogada',perfis:[perfil()]});
  await a.clicar('gestao');
  assert.match(a.box.innerHTML,/Permissão revogada/);
  assert.doesNotMatch(a.box.innerHTML,/Iniciais internas/);
});
test('respostas em trânsito não atravessam logout, geração, aparelho ou rota',async()=>{
  for(const interromper of [a=>a.inst.limpar(),a=>a.S.geracao++,a=>a.trocarDono(),a=>a.script.location.hash='#/mais',a=>a.S.cod='B']){
    const a=ambiente();
    let resolver;
    a.executar=()=>new Promise(ok=>{resolver=ok;});
    await a.iniciar();
    interromper(a);
    resolver({ok:true,agora,perfis:[perfil()]});
    await drenar();
    assert.doesNotMatch(a.box.innerHTML,/Iniciais internas/);
  }
});
test('não permite copiar uma análise com estoque desatualizado',async()=>{
  const a=ambiente({perfis:[perfil()]});
  await a.iniciar();
  await a.clicar('plano',{k:'livre'});
  a.S.det.get(base.projeto).em=0;
  await a.clicar('copiar');
  assert.equal(a.copias.length,0);
  assert.match(a.alvos['#dm-painel'].innerHTML,/expirou/);
});
test('retorno do WhatsApp consulta o CRM uma vez e só a resposta confirma o vínculo',async()=>{
  const a=ambiente({perfis:[rascunho]});
  await a.iniciar();
  a.eventos.pageshow();
  await a.clicar('vincular',{i:0});
  assert.match(a.box.innerHTML,/Aguardando vínculo/);
  assert.equal(a.chamadas.length,1);
  a.script.document.visibilityState='hidden';
  a.eventos.visibilitychange();
  assert.equal(a.chamadas.length,1);
  a.executar=()=>({ok:true,agora,perfis:[perfil({id:rascunho.id})]});
  a.script.document.visibilityState='visible';
  a.eventos.visibilitychange();
  a.eventos.pageshow();
  await drenar();
  assert.deepEqual(a.chamadas.map(x=>x.p_acao),['listar','listar']);
  assert.match(a.box.innerHTML,/Vinculada ao CRM/);
  a.script.location.hash='#/mais';
  a.eventos.hashchange();
  assert.equal(a.box.innerHTML,'');
  assert.equal(a.box.onclick,null);
});
test('apenas a ficha confirmada oferece memória e proposta, sem acesso em gestão',async()=>{
  const a=ambiente({admin:true,comercial:true});
  a.executar=({p_acao})=>({ok:true,agora,perfis:p_acao==='memoria'?[perfil()]:[perfil(),rascunho],eventos:[]});
  await a.iniciar();
  assert.equal((a.box.innerHTML.match(/data-dm="cm-memoria"/g)||[]).length,1);
  assert.equal((a.box.innerHTML.match(/data-dm="cm-criar"/g)||[]).length,1);
  await a.clicar('cm-memoria',{i:0});
  assert.match(a.box.innerHTML,/Registrar atendimento/);
  assert.equal(a.chamadas.at(-1).fn,'espelhos_comercial_37');
  await a.clicar('cm-voltar');
  await a.clicar('gestao');
  assert.doesNotMatch(a.box.innerHTML,/cm-memoria|cm-criar|cm-agenda/);
});
test('atalho do estoque só compara uma confirmação devolvida para o próprio aparelho',async()=>{
  const alvo=perfil({modo:'pa',apelido:'Selecionada'});
  const hash='#/demanda?comparar='+alvo.ref;
  const a=ambiente({hash,perfis:[perfil({id:'outra',ref:'99999999'}),alvo]});
  await a.iniciar();
  assert.match(a.box.innerHTML,/value="pa" selected/);
  assert.match(a.alvos['#dm-painel'].innerHTML,/Em foco · Selecionada/);
  assert.doesNotMatch(a.box.innerHTML,/Nova demanda<\/h2>/);
  assert.equal(a.chamadas[0].p_dono,'dono-de-teste');
  assert.equal(a.chamadas[0].p_acao,'listar');
  for(const perfis of [[],[rascunho],[perfil({estado:'arquivada'})],[perfil({ref:'77777777'})]]){
    const b=ambiente({hash,perfis});
    await b.iniciar();
    assert.match(b.box.innerHTML,/não encontrada na carteira/);
    assert.doesNotMatch(b.box.innerHTML,/Memória dos clientes/);
  }
});
