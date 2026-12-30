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
