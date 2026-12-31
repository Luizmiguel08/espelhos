'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const lib=require('../comercial.js');
const agora='2026-12-31T19:30:00Z',hoje='2026-12-31';
const perfil=(extras={})=>({id:'perfil-carteira',cliente:'id-opaco',ref:'A1B2C3D4',projeto:'residencial',modo:'pp',estado:'confirmada',unidades:['301','302'],
  entrada:30000,mensal:2500,chaves:5000,financiamento:185000,motivo:'reforco',atualizado:agora,apelido:'Interno',condicao:'Rever reforços',...extras});
const evento=(extras={})=>({ref:'A1B2C3D4',evento:'atendimento',resultado:'contato',abordagem:'fluxo',em:agora,retorno:'2027-01-04',detalhe:'Combinar visita',...extras});
const resposta=(perfis=[perfil()],eventos=[evento()])=>({ok:true,perfis,eventos,agora});
const esc=v=>String(v??'').replaceAll('<','&lt;').replaceAll('>','&gt;');
const caixa=()=>({innerHTML:'',textContent:'',focus(){},isConnected:true,querySelector(){return null;},querySelectorAll(){return [];},insertAdjacentHTML(_,v){this.innerHTML+=v;}});
function ambiente(){
  const atual=perfil(),agenda=caixa(),box=caixa(),erro=caixa(),pedidos=[],link=caixa(),copias=[];
  box.querySelector=k=>k==='#cm-agenda'?agenda:k==='[data-cm-proposta="0"]'?link:null;
  const t={perfis:[atual],grupo:[atual],box,ciclo:0,gestao:false,codigo:'testar',dono:'aparelho',comercial:true};
  const st={t,agenda,box,erro,pedidos,link,copias,executar:()=>resposta(),recarregou:0};
  const ctx={S:{byId:new Map([['residencial',{nome:'Residencial'}],['praia',{nome:'Praia'}]])},ativo:(s,n=s.ciclo)=>s===t&&s.ciclo===n&&s.box.isConnected&&s.codigo==='testar',
    rpc:async(fn,args)=>{pedidos.push({fn,...args});return st.executar(args);},esc,data:s=>s,diaKey:()=>hoje,modos:{pp:'Parcelado'},motivos:{reforco:'Reforços',mensal:'Mensal'},
    perfilNome:p=>p.apelido,botao:(k,t)=>'<button data-dm="'+k+'">'+t+'</button>',nota:v=>'<p>'+v+'</p>',aviso:esc,reais:n=>'R$ '+n,
    listar:async t=>{st.recarregou++;++t.ciclo;t.memoria=null;},mostrar:t=>{t.memoria=null;},copiar:s=>copias.push(s)};
  const cm=lib.instalar(ctx);
  st.cm=cm;
  st.abrir=()=>cm.clicar(t,'cm-memoria','0');
  st.form=(dados={})=>({elements:{...Object.fromEntries(Object.entries({...evento(),...dados}).map(([k,v])=>[k,{value:v}])),confirmacao:{checked:!!dados.confirmar}},querySelector:k=>k==='.dm-erro'?erro:caixa()});
  st.salvar=d=>cm.salvar(t,st.form(d));
  return st;
}
test('valida data de retorno no calendário, abordagem, resultado e privacidade',()=>{
  assert.equal(lib.validar(evento({retorno:hoje}),hoje),'');
  assert.equal(lib.validar(evento({retorno:null}),hoje),'');
  for(const dados of [{retorno:'2026-12-30'},{retorno:'2027-02-29'},{retorno:'01/01/2027'},{abordagem:'__proto__'},{resultado:'interesse'},
    {detalhe:'teste@exemplo'},{detalhe:'999.999.999-00'},{detalhe:'x'.repeat(241)},{resultado:'perda'},{resultado:'venda'}]){
    assert.ok(lib.validar(evento(dados),hoje),JSON.stringify(dados));
  }
  assert.equal(lib.dataValida('2028-02-29'),true);
});
test('retornos ordenados, restritos a confirmações da própria carteira até hoje',async()=>{
  const a=ambiente(),u=perfil({ref:'22222222',apelido:'Segundo'});
  a.t.perfis.push(u,perfil({ref:'33333333',estado:'pendente'}));
  const dados=resposta([evento({projeto:'residencial',retorno:hoje}),evento({ref:u.ref,projeto:u.projeto,retorno:'2026-12-20'}),
    evento({ref:'33333333',projeto:'residencial',retorno:hoje}),evento({ref:'44444444',projeto:'residencial',retorno:hoje})]);
  a.executar=()=>dados;
  await a.cm.retornos(a.t);
  assert.equal(a.pedidos[0].p_acao,'retornos');
  assert.match(a.agenda.innerHTML,/1 para hoje · 1 em atraso/);
  assert.ok(a.agenda.innerHTML.indexOf('Segundo')<a.agenda.innerHTML.indexOf('Interno'));
  a.t.gestao=true;
  assert.equal(lib.agenda(dados,a.t,hoje).length,0);
  await a.cm.retornos(a.t);
  await a.abrir();
  assert.equal(a.pedidos.length,1);
});
test('memória compara alterações por projeto e modalidade e protege o histórico',async()=>{
  const a=ambiente();
  const anterior=perfil({estado:'arquivada',ref:'55555555',mensal:2000,unidades:['301','303'],atualizado:'2026-12-01T18:00:00Z'});
  a.executar=()=>resposta([perfil(),anterior,perfil({ref:'22222222',projeto:'praia',mensal:900})],[evento({detalhe:'<img onerror=x>'})]);
  await a.abrir();
  assert.deepEqual(a.pedidos[0],{fn:'espelhos_comercial_37',p_codigo:'testar',p_dono:'aparelho',p_acao:'memoria',p_dados:{ref:'A1B2C3D4'}});
  assert.match(a.box.innerHTML,/Mensal de R\$ 2000 para R\$ 2500/);
  assert.match(a.box.innerHTML,/Unidades incluídas · 302/);
  assert.match(a.box.innerHTML,/Unidades retiradas · 303/);
  assert.match(a.box.innerHTML,/Retorno em 04\/01\/2027/);
  assert.match(a.box.innerHTML,/Praia/);
  assert.doesNotMatch(a.box.innerHTML,/<img|id-opaco|Mensal de R\$ 900/);
});
test('repete uma gravação sem duplicação e gera nova chave ao mudar o conteúdo',async()=>{
  const a=ambiente();
  await a.abrir();
  a.executar=()=>{throw Error('falha');};
  await a.salvar();
  assert.match(a.erro.textContent,/Não houve confirmação/);
  await a.salvar();
  await a.salvar({detalhe:'Novo combinado'});
  const [x,y,z]=a.pedidos.slice(1).map(p=>p.p_dados);
  assert.equal(x.requisicao,y.requisicao);
  assert.notEqual(x.requisicao,z.requisicao);
  assert.equal(a.pedidos[1].p_acao,'registrar');
  assert.deepEqual(Object.keys(x).sort(),['abordagem','detalhe','ref','requisicao','resultado','retorno']);
  a.executar=()=>resposta([perfil()],[evento({retorno:null})]);
  await a.salvar({retorno:''});
  assert.equal(a.pedidos.at(-1).p_dados.retorno,null);
  assert.match(a.box.innerHTML,/Sem retorno marcado/);
});
test('venda e perda requerem encerramento confirmado e recarregam a carteira',async()=>{
  for(const resultado of ['venda','perda']){
    const a=ambiente();
    await a.abrir();
    await a.salvar({resultado});
    assert.equal(a.pedidos.length,1);
    assert.match(a.erro.textContent,/encerramento/);
    a.executar=()=>resposta([perfil({estado:'arquivada'})],[evento({resultado,retorno:null})]);
    await a.salvar({resultado,confirmar:true});
    assert.equal(a.pedidos.at(-1).p_dados.retorno,null);
    assert.equal(a.recarregou,1);
  }
});
test('uma memória em trânsito é descartada na mudança de tela ou sessão',async()=>{
  for(const mudar of [t=>t.ciclo++,t=>t.codigo='nova',t=>t.gestao=true,t=>t.box.isConnected=false]){
    const a=ambiente();
    let resolver;
    a.executar=()=>new Promise(ok=>{resolver=ok;});
    const pr=a.abrir();
    mudar(a.t);
    resolver(resposta());
    await pr;
    assert.doesNotMatch(a.box.innerHTML,/Combinar visita/);
  }
});
test('gera e copia só o link originado da resposta válida, revoga sem expor dados da carteira',async()=>{
  const a=ambiente(),token='b'.repeat(64),expira=new Date(Date.now()+48*3600000).toISOString();
  a.executar=({p_acao})=>p_acao==='criar'?{ok:true,token,expira}:{ok:true};
  await a.cm.clicar(a.t,'cm-criar','0');
  assert.deepEqual(a.pedidos[0],{fn:'espelhos_link_demanda_37',p_codigo:'testar',p_dono:'aparelho',p_acao:'criar',p_dados:{ref:'A1B2C3D4'}});
  assert.match(a.link.innerHTML,/noreferrer/);
  assert.doesNotMatch(a.link.innerHTML,/id-opaco|Interno|A1B2C3D4|Rever reforços/);
  await a.cm.clicar(a.t,'cm-copiar','0');
  assert.deepEqual(a.copias,['https://luizmiguel08.github.io/espelhos/proposta.html#'+token]);
  await a.cm.clicar(a.t,'cm-revogar','0');
  assert.equal(a.pedidos[1].p_acao,'revogar');
  assert.doesNotMatch(a.link.innerHTML,/https:/);
  await a.cm.clicar(a.t,'cm-copiar','0');
  assert.equal(a.copias.length,1);
});
test('link bloqueado em gestão, rascunho, expiração, retorno inválido ou saída da tela',async()=>{
  const a=ambiente();
  for(const p of [perfil({estado:'pendente'}),perfil({cliente:null})]){
    a.t.perfis=a.t.grupo=[p];
    await a.cm.clicar(a.t,'cm-criar','0');
    assert.equal(a.cm.proposta(a.t,p,0),'');
  }
  a.t.perfis=a.t.grupo=[perfil()];
  a.t.gestao=true;
  await a.cm.clicar(a.t,'cm-criar','0');
  assert.equal(a.pedidos.length,0);
  a.t.gestao=false;
  const token='a'.repeat(64),expira=new Date(Date.now()+60000).toISOString();
  for(const r of [{ok:true,token,expira:'2020-01-01'},{ok:true,token:token+'?x',expira},{erro:'Confira as unidades.'}]){
    a.executar=()=>r;
    await a.cm.clicar(a.t,'cm-criar','0');
    assert.doesNotMatch(a.link.innerHTML,/https:/);
  }
  a.executar=()=>{a.t.ciclo++;return {ok:true,token,expira};};
  await a.cm.clicar(a.t,'cm-criar','0');
  assert.doesNotMatch(a.link.innerHTML,/https:/);
});
test('pedido de visita na proposta não conta como atendimento nem apaga retorno anterior',async()=>{
  const a=ambiente();
  a.executar=()=>resposta([perfil()],[evento({evento:'interesse',resultado:'visita',detalhe:'Unidade 302',retorno:null,abordagem:null}),
    evento({evento:'proposta',resultado:'criada',retorno:null,abordagem:null}),evento({em:'2026-12-29T12:00:00Z'})]);
  await a.abrir();
  assert.match(a.box.innerHTML,/Cliente pediu uma visita/);
  assert.match(a.box.innerHTML,/Link de proposta criado/);
  assert.match(a.box.innerHTML,/Último resultado<\/strong> · Contato/);
  assert.match(a.box.innerHTML,/Retorno em 04\/01\/2027/);
});
