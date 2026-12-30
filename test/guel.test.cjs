'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { resumo, orcamento, opcoes, tipo } = require('../guel.js');
const linha = (t,n,v,outros={}) => ({t,n,v,...outros});
const plano = (...linhas) => ({linhas, total:linhas.reduce((s,l)=>s+l.v*l.n,0)});
const base = plano(linha('ato',1,15000),linha('sinal',2,2500),linha('mensal',36,1000,{ini:1}),
  linha('anual',3,2000),linha('semestral',2,1500),linha('chaves',1,5000),linha('fin',1,130000));
test('soma em centavos e separa financiamento, entrada, chaves e reforços',()=>{
  const f = resumo(base);
  assert.deepEqual(f,{entrada:20000,mensais:36000,reforcos:9000,chaves:5000,financiado:130000,outros:0,total:200000,pico:1000,incerto:false});
  assert.deepEqual(orcamento(f,2000,850,-100.01),{aporte:72000,margem:-150,complemento:100.01});
  assert.deepEqual(orcamento(f,0,1000,100),{aporte:70000,margem:0,complemento:0});
  assert.equal(resumo(plano(linha('mensal',3,19.99))).total,59.97);
});
test('sem fluxo ou com valores incompletos não informa margem ou aporte fictício',()=>{
  assert.deepEqual(orcamento(null,100,2000,null),{aporte:null,margem:null,complemento:null});
  assert.deepEqual(orcamento(resumo(base),NaN,-10,NaN),{aporte:null,margem:null,complemento:null});
  assert.equal(orcamento(resumo(plano(linha('ato',1,100000))),0,2000,0).margem,null);
  assert.equal(orcamento(resumo(plano(linha('outros',2,2))),0,2000,0).aporte,null);
});
test('não calcula fluxo bloqueado, aproximado, adulterado ou com números inválidos',()=>{
  for (const f of [null,{}, {...base,bloqueado:true},{...base,aprox:true},{...base,total:base.total+.01},
    plano(linha('ato',1,-1)),plano(linha('ato',1,1.011)),plano(linha('ato',0,1)),
    plano(linha('mensal',481,1)),plano(linha('mensal',1.5,1)),plano(linha('mensal',1,Infinity))]) assert.equal(resumo(f),null);
});
test('pico mensal respeita séries simultâneas e intervalos consecutivos',()=>{
  const a=linha('mensal',2,800,{d:'2027-12'}), b=linha('mensal',2,500,{d:'2028-01-10'}), c=linha('pos',2,600,{d:'2028-02',rot:'Mensais pós-chaves'});
  const s=resumo(plano(a,b,c));
  assert.equal(s.pico,1300); assert.equal(s.incerto,false);
  assert.equal(resumo(plano(a,c)).pico,800);
  assert.equal(resumo(plano(a,{...c,d:null,ini:3})).incerto,true);
  assert.equal(resumo(plano(a,{...c,d:null})).pico,1400);
});
test('não confunde saldo ou reforços com dívida bancária',()=>{
  for (const [nome,t] of [['Ato','ato'],['Mensais 1','mensal'],['Financiamento bancário','fin'],['Chaves','chaves'],['Intermediárias anuais','inter'],['Saldo','outros']]) assert.equal(tipo(nome),t);
});
const a=['101',null,null,null,1,1,'disponivel',{_promo:{ov:185000,ob:'À vista'}}];
const p={id:'p'}, det={id:'p',dados:{unidades:[a]}};
const ctx={gradeDivergente:()=>false,emConferencia:()=>false,feAberto:()=>false,precosCampos:()=>[{k:'pp',label:'Parcelado'},{k:'pv',label:'À vista'}],
  precoU:()=>200000,fluxoDe:()=>base,persAtual:(d,u,o)=>o,persDe:()=>null,erroPers:()=>''};
test('fluxo vinculado à modalidade e à oferta da própria unidade',()=>{
  const [pp,pv]=opcoes(ctx,p,det,a);
  assert.equal(resumo(pp).financiado,130000);assert.equal(pv.preco,185000);
  assert.equal(resumo(pv).entrada,185000);assert.equal(resumo(pv).financiado,0);
});
test('rejeita unidades duplicadas, indisponíveis, em revisão e projetos divergentes',()=>{
  assert.deepEqual(opcoes(ctx,p,{...det,id:'x'},a),[]);
  assert.deepEqual(opcoes(ctx,p,{...det,dados:{unidades:[a,a]}},a),[]);
  const vendido=[...a];vendido[6]='vendida';
  assert.deepEqual(opcoes(ctx,p,det,vendido),[]);
  for(const k of ['gradeDivergente','emConferencia','feAberto']) assert.deepEqual(opcoes({...ctx,[k]:()=>true},p,det,a),[]);
});
test('somente condição personalizada validada entra no cálculo',()=>{
  const entrada={...ctx,persDe:()=>({linhas:[{nome:'Entrada',q:1,valor:20000},{nome:'Financiamento',q:1,valor:175000}]})};
  const custom=opcoes(entrada,p,det,a).find(x=>x.k==='pers');
  assert.equal(custom.preco,195000);assert.equal(orcamento(resumo(custom),5000,0,0).aporte,25000);
  assert.equal(opcoes({...entrada,erroPers:()=> 'incompleto'},p,det,a).some(x=>x.k==='pers'),false);
});

// A ficha e a comparação compartilham a conta de locação do app.
const fonte = require('node:fs').readFileSync(require.resolve('../app.js'),'utf8');
const inicio = fonte.indexOf('function iaRendimento(v)');
const fim = fonte.indexOf('function iaSimular(',inicio);
assert.ok(inicio>=0 && fim>inicio,'A função de locação precisa estar disponível no app.');
const renda = require('node:vm').runInNewContext('('+fonte.slice(inicio,fim).trim()+')');
const premissas = {preco:200000,extras:0,aluguel:360,mensal:false,ocup:80,taxa:15,fixos:300,divida:1300};
test('compara dois custos de aquisição sem descontar a prestação duas vezes',()=>{
  const a=renda(premissas),b=renda({...premissas,extras:20000});
  assert.equal(a.bruto,8760);assert.equal(a.operacional,7146);assert.equal(a.saldo,5846);
  assert.equal(b.saldo,a.saldo);assert.equal(a.anual.toFixed(2),'42.88');assert.equal(b.anual.toFixed(2),'38.98');
  assert.deepEqual(Array.from(a.cenarios,x=>x.saldo.toFixed(2)),['4915.25','5846.00','6776.75']);
});
test('locação mensal e cenário sem ocupação exigem complemento para despesas e prestação',()=>{
  const r=renda({...premissas,mensal:true,ocup:0});
  assert.equal(r.saldo,-1600);assert.equal(orcamento(resumo(base),0,null,r.saldo).complemento,1600);
  assert.deepEqual(Array.from(r.cenarios,x=>x.ocup),[0,10]);
  assert.equal(renda({...premissas,ocup:100}).cenarios.at(-1).ocup,100);
  assert.equal(renda({...premissas,taxa:101}),null);
  assert.equal(renda({...premissas,fixos:NaN}),null);
});

test('somente datas válidas e vigentes permitem calcular as parcelas da unidade',()=>{
  const noDia = d=>resumo(plano(linha('mensal',2,123,{d})),'2026-12-30');
  for(const d of ['2026-12-29','2026-11','2027-02-29','2027-01-00','2027-13','inválida']) assert.equal(noDia(d),null,d);
  for(const d of ['2026-12','2026-12-30','2028-02-29',undefined]) assert.equal(noDia(d).pico,123,d);
  const vencido=opcoes({...ctx,fluxoDe:()=>plano(linha('mensal',2,100000,{d:'2020-01'}))},p,det,a)[0];
  assert.equal(vencido.preco,200000);
  assert.equal(orcamento(resumo(vencido),2000,5000,0).aporte,null);
});

test('distingue o preço da compra do total com juros e não conta os juros duas vezes',()=>{
  const juros={...plano(linha('ato',1,20000),linha('pos',40,1500,{rot:'Mensais pós-chaves com juros'}),linha('fin',1,130000)),
    preco:200000,juros:true,diferenca:10000};
  const [op]=opcoes({...ctx,fluxoDe:()=>juros},p,det,a);
  const f=resumo(op);
  assert.equal(op.preco,200000);assert.equal(f.total,210000);assert.equal(f.acrescimo,10000);
  assert.equal(f.pico,1500);assert.equal(orcamento(f,5000,1800,0).aporte,85000);
  assert.equal(resumo({...op,juros:false}),null);
  assert.equal(resumo({...op,diferenca:1000}),null);
  assert.equal(resumo({...op,linhas:op.linhas.map(l=>({...l,rot:'Mensais pós-chaves'}))}),null);
});

test('diferencia o arredondamento comprovável de uma diferença sem composição',()=>{
  const comPct={...plano(linha('mensal',3,333.33,{p:100})),preco:1000,diferenca:-.01};
  const r=resumo(comPct);
  assert.equal(r.arredondamento,-.01);assert.equal(r.total,999.99);
  assert.equal(orcamento(r,10,400,0).aporte,1009.99);
  assert.equal(resumo({...comPct,linhas:[linha('mensal',3,333.33)]}),null);
  assert.equal(resumo({...comPct,linhas:[linha('mensal',3,333.33,{p:99})]}),null);
  assert.equal(resumo({...plano(linha('mensal',3,333.34,{p:100})),preco:1000}),null);
  assert.equal(resumo({...comPct,total:999.991}),null);
});

test('troca de modalidade, preço ou unidade não carrega as parcelas de outra condição',()=>{
  for(const fx of [{...base,k:'pa'},{...base,preco:205000}]){
    const [op]=opcoes({...ctx,fluxoDe:()=>fx},p,det,a);
    assert.equal(op.preco,200000);assert.equal(resumo(op),null);assert.match(op.aviso,/condição/);
  }
  assert.deepEqual(opcoes(ctx,p,det,[...a]),[]);
  assert.deepEqual(opcoes(ctx,p,{id:'p',dados:{id:'outro',unidades:[a]}},a),[]);
  assert.deepEqual(opcoes(ctx,p,{id:'p'},a),[]);
});

test('uma condição personalizada vencida não substitui o fluxo vigente e a oferta tem aviso',()=>{
  const [pp,pv]=opcoes({...ctx,persDe:()=>({}),erroPers:()=>'Vencimento passado.',
    f3Oferta:(u,k,v)=>k==='pv'&&u===a&&v===185000?'Oferta até 31/12/2026.':''},p,det,a);
  assert.match(pp.aviso,/Vencimento passado/);assert.equal(resumo(pp).total,200000);
  assert.match(pv.aviso,/Oferta até 31\/12\/2026/);assert.equal(resumo(pv).total,185000);
});

test('sem datas comparáveis, não atribui folga ou estouro do teto às parcelas estimadas',()=>{
  const s=resumo(plano(linha('mensal',20,1200,{ini:1}),linha('mensal',12,600)));
  assert.equal(s.pico,1800);assert.equal(s.incerto,true);
  assert.equal(orcamento(s,0,1500,0).margem,null);
});

test('tela da compra separa o total com juros e retira as parcelas ao mudar o preço ou escolher um plano vencido',()=>{
  const nos={},eventos={};
  const no=id=>nos[id]??={
    value:'',texto:'',insertAdjacentHTML(){},addEventListener(){},
    set innerHTML(h){this.texto=h;if(h.startsWith('<option'))this.value=h.match(/value="([^"]*)"/)[1];},
    get innerHTML(){return this.texto;},
    set textContent(t){this.texto=t;},
    get textContent(){return this.texto;}
  };
  const d={querySelector:s=>s==='.guel'?null:no(s),addEventListener:(k,fn)=>{eventos[k]=fn;}};
  const el=k=>no('#rend-'+k), gu=k=>no('#gu-'+k);
  el('extras').value='0';
  const valores={pp:{...plano(linha('ato',1,180000),linha('pos',20,1200,{rot:'Mensais pós-chaves com juros',d:'2027-01-23'})),juros:true},
    pa:plano(linha('mensal',100,2000,{d:'2026-12-29'}))};
  require('../guel.js').iniciar({...ctx,d,p,det,el,unidade:()=>a,esc:String,iaRendimento:renda,calcular:()=>{},
    iaNumero:v=>v?Number(v.replaceAll('.','').replace(',','.')):NaN,diaKey:()=> '2026-12-30',
    modoTabela:()=> 'pp',precosCampos:()=>[{k:'pp'},{k:'pa'}],fluxoDe:(_d,_a,k)=>valores[k],
    ROT_FLUXO:{ato:'Ato'},fxQuando:()=>''});
  assert.match(gu('plano-a').innerHTML,/23\/01\/2027/);
  assert.match(gu('custo-a').innerHTML,/Preço-base.*200\.000,00.*Acréscimo com juros.*4\.000,00.*Total das parcelas.*204\.000,00/);
  el('preco').value='182000';eventos.change({target:el('preco')});
  assert.match(gu('plano-a').textContent,/desvinculadas/);assert.equal(gu('custo-a').innerHTML,'');
  gu('modo-a').value='1';eventos.change({target:gu('modo-a')});
  assert.match(gu('plano-a').innerHTML,/vencimentos passados/);assert.equal(gu('custo-a').innerHTML,'');
});

test('a proposta e o simulador expõem a mesma conferência de vencimentos e soma',()=>{
  const vm=require('node:vm'),fs=require('node:fs'),browser={};
  vm.runInNewContext(fs.readFileSync(require.resolve('../guel.js'),'utf8'),browser);
  for(const validar of [browser.FortalGuel.pendencia,require('../guel.js').pendencia]){
    assert.equal(validar(base),'');
    assert.equal(validar(null),'');
    assert.match(validar({...base,total:base.total+.01}),/soma/);
    assert.match(validar({...base,preco:base.total-.01}),/preço/);
    assert.match(validar(plano(linha('mensal',1,100,{d:'2026-12-29'})),'2026-12-30'),/vencimentos/);
    assert.match(validar(plano(linha('mensal',1,100,{d:'2027-02-29'})),'2026-12-30'),/inválida/);
  }
});
