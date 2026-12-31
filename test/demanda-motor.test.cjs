'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {simular} = require('../demanda-motor.js');
const hoje = '2026-12-31';
const linha = (t, n, v, d, mais) => ({t, n, v, d, fin:t === 'fin', ...mais});
const c = x => Math.round(x * 100);
function fluxo(...linhas) {
  const preco = linhas.reduce((s, l) => s + c(l.v) * l.n, 0) / 100;
  return {src:'T', k:'pp', preco, total:preco, diferenca:0, linhas};
}
const original = fluxo(linha('ato', 1, 30000), linha('mensal', 24, 2000, '2027-01'),
  linha('inter', 1, 12000, '2027-06'), linha('fin', 1, 210000));
const apto = (id, f=original) => ({id:String(id), status:'disponivel', fluxo:f});
const perfil = (id, mais={}) => ({id, cliente:'crm-' + id, unidades:['301'], mensal:2000, entrada:30000,
  chaves:0, financiamento:210000, preco:300000, ...mais});
const caso = (f, p={}, desconto=2) => simular({hoje, unidades:[apto(301, f)], perfis:[perfil('X', p)], desconto});
const mesa = {
  hoje, desconto:2, unidades:[301,302,401,402,502].map(id => apto(id)),
  perfis:[
    ['A',2500,2500,2500,[301,401]], ['B',2600,8000,2600,[302]],
    ['C',2500,2500,8000,[402,502]], ['D',2000,2000,8000,[301]],
    ['E',2100,8000,9000,[302,402]], ['F',2200,2200,8000,[502]],
    ['G',2100,4000,3500,[401,502]]
  ].map(([id, mensal, junho, dezembro, unidades]) => perfil(id, {mensal, junho, dezembro, unidades}))
};

test('7 clientes, 5 unidades e 5 cenários. VGV só das unidades efetivamente combinadas', () => {
  const antes = structuredClone(mesa);
  const r = simular(mesa);
  for (const [modo, compativeis, alocados, vgv] of [
    ['tabela',0,0,0], ['desconto',2,2,588000], ['mensal',3,3,900000],
    ['dezembro',4,4,1200000], ['livre',6,5,1500000]
  ]) {
    const x = r[modo];
    assert.deepEqual([x.clientes,x.compativeis,x.alocados,x.vgv], [7,compativeis,alocados,vgv], modo);
    const usados = x.perfis.filter(p => p.unidade != null);
    assert.equal(new Set(usados.map(p => p.unidade)).size, alocados);
    assert.equal(new Set(usados.map(p => p.cliente)).size, alocados);
    for (const p of usados) {
      const origem = mesa.perfis.find(k => k.id === p.id);
      assert.ok(origem.unidades.includes(Number(p.unidade)));
      assert.equal(p.cliente, origem.cliente);
      assert.ok(p.opcoes.some(o => o.unidade === p.unidade && o.modo === p.modo));
    }
  }
  assert.equal(r.livre.perfis.filter(p => p.estado === 'espera').length, 1);
  assert.equal(r.livre.perfis.find(p => p.id === 'G').estado, 'fora');
  assert.ok(r.livre.planos.every(p => ['mensal','dezembro'].includes(p.modo) && !p.abatimento));
  assert.deepEqual(r.tabela.gargalos, [{motivo:'Reforço acima do limite mensal.', quantidade:7}]);
  assert.equal(r.desconto.planos[0].calendario.find(l => l.mes === '2027-06').desembolso, 8000);
  assert.deepEqual(mesa, antes);
});

test('versões por cliente usam a mais recente. Não mesclar limites, duplicar ou divulgar a ficha', () => {
  const comum = {cliente:'abc', nome:'NOME_SENSIVEL', telefone:'TELEFONE_SENSIVEL', anotacao:'TEXTO_SENSIVEL'};
  const a = perfil('primeiro', {...comum, atualizadoEm:'2026-12-01T08:00:00-03:00', mensal:2500});
  const b = perfil('ultimo', {...comum, atualizado:'2026-12-01T11:00:01Z', dezembro:8000, unidades:[302,302]});
  for (const perfis of [[a,b], [b,a]]) {
    const r = simular({...mesa, perfis});
    assert.equal(r.duplicados, 1);
    assert.equal(r.mensal.compativeis, 0);
    assert.equal(r.livre.alocados, 1);
    assert.deepEqual(r.livre.perfis[0].opcoes, [{unidade:'302', modo:'dezembro', preco:300000}]);
    assert.equal(r.livre.perfis[0].id, 'ultimo');
    assert.doesNotMatch(JSON.stringify(r), /SENSIVEL/);
  }
  const empate = simular({...mesa, perfis:[b, {...a, atualizadoEm:b.atualizado}]});
  assert.equal(empate.livre.perfis[0].id, 'ultimo');
});

test('ordens adversas exigem um caminho aumentante. Duas modalidades cabem, só uma é usada', () => {
  const perfis = [[301,302], [302,401], [401,402], [402,502], [301]].map((unidades, i) =>
    perfil('P' + i, {mensal:2500, dezembro:8000, unidades}));
  const r = simular({...mesa, perfis}).livre;
  assert.deepEqual(r.perfis.map(p => p.unidade), ['302','401','402','502','301']);
  assert.equal(r.perfis[0].opcoes.length, 4);
  assert.equal(r.vgv, 1500000);
});

test('matching confere com busca exaustiva em todas as 512 relações entre 3 clientes e 3 imóveis', () => {
  function max(opcoes, i, livres) {
    if (i === opcoes.length) return 0;
    const alt = opcoes[i].filter(u => livres.includes(u));
    return Math.max(max(opcoes, i + 1, livres), ...alt.map(u => 1 + max(opcoes, i + 1, livres.filter(x => x !== u))));
  }
  const ids = [301,302,401];
  const unidades = ids.map(id => apto(id, fluxo(linha('ato', 1, id))));
  for (let bits = 0; bits < 512; bits++) {
    const opcoes = ids.map((_, i) => ids.filter((_, j) => bits & (1 << (i * 3 + j))));
    const perfis = opcoes.map((unidades, i) => perfil(i, {unidades}));
    const r = simular({hoje, unidades, perfis}).tabela;
    assert.equal(r.alocados, max(opcoes, 0, ids), 'grafo ' + bits);
    assert.equal(r.vgv, r.perfis.reduce((s, p) => s + Number(p.unidade), 0));
  }
});

test('reservas únicas, séries que colidem no mês e financiamento fora do desembolso', () => {
  const f = fluxo(linha('ato', 1, 10), linha('parc', 2, 5, '2027-01'), linha('mensal', 3, 7, '2027-01'),
    linha('mensal', 2, 4, '2027-02'), linha('semestral', 2, 9, '2027-02'), linha('unica', 1, 11, '2027-02'),
    linha('chaves', 1, 25, '2027-02'), linha('fin', 1, 90, '2027-02'));
  const b = {entrada:20, mensal:11, meses:{'2027-02':31}, chaves:25, financiamento:90};
  const r = caso(f, b).tabela;
  assert.equal(r.alocados, 1);
  assert.deepEqual(r.planos[0].calendario.find(l => l.mes === '2027-02'), {
    mes:'2027-02', entrada:5, mensal:11, reforco:20, chaves:25, financiamento:90, desembolso:61
  });
  for (const [limite, valor, mes] of [['entrada',19.99,'2027-02'], ['mensal',10.99,'2027-03'],
    ['chaves',24.99,'2027-02'], ['financiamento',89.99,'2027-02'], ['meses',{'2027-02':30.99},'2027-02'],
    ['preco',f.preco - 0.01,null]]) {
    const p = caso(f, {...b, [limite]:valor}).tabela.perfis[0];
    assert.deepEqual([p.estado,p.mes,p.falta], ['fora',mes,0.01], limite);
  }
});

test('o teto específico substitui o sazonal e inclui todos os reforços simultâneos', () => {
  const f = fluxo(linha('mensal', 24, 200, undefined, {ini:'1'}), linha('anual', 2, 500, '2027-06'),
    linha('semestral', 4, 50, '2027-06'));
  const b = {mensal:200, junho:750, dezembro:250};
  assert.equal(caso(f, b).tabela.alocados, 1);
  const p = caso(f, {...b, meses:{'2028-06':0}}).tabela.perfis[0];
  assert.deepEqual([p.mes,p.falta], ['2028-06',750]);
  assert.equal(caso(f, {...b, dezembro:249.99}).tabela.perfis[0].mes, '2027-12');
  assert.equal(caso(original, {dezembro:8000, meses:{'2028-12':7999.99}}).dezembro.alocados, 0);
});

test('todos os rateios preservam os centavos. Desconto não consome entrada, chaves ou mensal', () => {
  const f = fluxo(linha('mensal', 27, 100.03, '2027-01'), linha('inter', 1, 11.11, '2027-02'),
    linha('anual', 2, 334.47, '2027-06'), linha('ato', 1, 123.45), linha('fin', 1, 450.34));
  const r = caso(f, {}, 2.75);
  for (const modo of ['tabela','mensal','dezembro','desconto','livre']) {
    for (const p of r[modo].planos) {
      assert.equal(p.calendario.reduce((s,l) => s + c(l.desembolso) + c(l.financiamento), 0), c(p.preco));
      assert.equal(c(p.preco) + c(p.abatimento), c(f.preco));
      assert.ok(p.calendario.every(l => l.reforco >= 0));
    }
  }
  assert.deepEqual(r.dezembro.planos[0].calendario.filter(l => l.reforco).map(l => l.reforco), [340.03,340.02]);
  assert.equal(r.desconto.planos[0].abatimento, Math.round(c(f.preco) * .0275) / 100);
  const teto = caso(original, {}, 20).desconto.planos[0];
  assert.deepEqual([teto.preco,teto.abatimento], [288000,12000]);
  assert.equal(teto.calendario.at(-1).financiamento, 210000);
  for (const desconto of [-1,'2',NaN,1.111,101]) assert.equal(caso(f, {}, desconto).desconto.planos.length, 0);
});

test('não criar meses nem prolongar o prazo para caber outro dezembro', () => {
  const f = fluxo(linha('mensal', 14, 100, '2027-01'), linha('inter', 1, 1000, '2027-03'),
    linha('chaves', 1, 20, '2028-01'), linha('pos', 15, 10, '2028-02', {rot:'Mensais pós-chaves'}));
  const r = caso(f, {chaves:20});
  assert.equal(r.tabela.alocados, 1);
  assert.equal(r.dezembro.planos.length, 0);
  assert.equal(r.livre.planos.length, 1);
  assert.equal(r.livre.perfis[0].modo, 'mensal');
  assert.equal(r.mensal.planos[0].calendario.find(l => l.mes === '2028-01').mensal, 100);
  assert.equal(caso(fluxo(linha('ato', 1, 100))).livre.planos.length, 0);
  assert.equal(caso(fluxo(linha('inter', 1, 100, '2027-01'))).mensal.planos.length, 0);
});

test('mês sem dia permanece vigente até o final. Séries sem início e datas inválidas ficam em revisão', () => {
  const em = d => caso(fluxo(linha('mensal', 1, 200, d))).tabela;
  for (const d of ['2026-12',hoje,'2028-02-29']) assert.equal(em(d).alocados, 1);
  for (const d of ['2026-12-30','2026-11','2027-02-29','2027-04-31','2027-13','2027-01-00',null,undefined,'']) {
    assert.equal(em(d).perfis[0].estado, 'revisar', String(d));
    assert.match(em(d).bloqueadas[0].motivo, /vencimento/i);
  }
  assert.throws(() => simular({...mesa, hoje:'2026-02-29'}), RangeError);
});

test('dados divergentes, bloqueados, aproximados, com juros e condições desconhecidas nunca entram no VGV', () => {
  const vetados = [null, {bloqueado:true}, {soPreco:true}, {aprox:true}, {juros:true}, {src:'I'}, {pers:true},
    {linhas:[]}, {linhas:new Array(9).fill(linha('ato', 1, 1))}, {preco:300000.01}, {diferenca:.01},
    {total:299999.99}, {total:299999.99, preco:299999.99},
    fluxo(linha('inter', 2, 500, '2027-01')), fluxo(linha('mensal', 481, 1, '2027-01')),
    fluxo(linha('pos', 12, 100, '2027-01', {rot:'Mensais com juros'})), fluxo(linha('pos', 2, 50, '2027-01')),
    fluxo(linha('mensal', 1, .001, '2027-01')), fluxo(linha('outro', 1, 100, '2027-01')),
    fluxo(linha('ato', 1, NaN)), fluxo(linha('ato', 1, '300')), fluxo(linha('fin', 2, 100))];
  for (const modificador of vetados) {
    const r = caso(modificador && {...original, ...modificador}, {mensal:15000});
    for (const x of [r.tabela,r.desconto,r.livre,r.mensal,r.dezembro]) {
      assert.equal(x.alocados + x.vgv + x.planos.length, 0);
      assert.ok(x.bloqueadas[0].motivo);
      assert.equal(x.perfis[0].estado, 'revisar');
    }
  }
});

test('revenda em conferência no Espelhos. Preço isolado e soma retida são ambos inelegíveis', () => {
  // Série original anonimizada de uma das 19 divergências em revisão.
  const retido = fluxo(linha('ato', 1, 151035.10), linha('mensal', 8, 888.39, '2027-01'), linha('fin', 1, 455465.42));
  assert.equal(retido.total, 613607.64);
  const preco = 614496.03;
  for (const f of [{...retido, preco}, {preco, soPreco:true, bloqueado:true, linhas:[], total:null}]) {
    const r = caso(f, {preco, entrada:preco, financiamento:preco});
    assert.equal(r.tabela.vgv, 0);
    assert.equal(r.tabela.perfis[0].estado, 'revisar');
  }
});

test('status, preço, área, chaves duplicadas, limites inválidos e interesses vazios', () => {
  const u = apto(301);
  const p = perfil('A', {mensal:2500});
  for (const alteracao of [{status:'vendido'}, {status:'revisao'}, {status:null}, {area:0}, {preco:299999}])
    assert.equal(simular({hoje, unidades:[{...u, ...alteracao}], perfis:[p]}).livre.alocados, 0);
  assert.equal(simular({hoje, unidades:[u,u], perfis:[p]}).livre.alocados, 0);
  assert.equal(simular({hoje, unidades:[u], perfis:[p,{...p, cliente:'outro'}]}).livre.alocados, 0);
  for (const dados of [{mensal:NaN}, {chaves:-1}, {entrada:null}, {financiamento:undefined},
    {preco:Infinity}, {unidades:[]}, {unidades:[999]}, {meses:{'2027-13':3000}}, {meses:{'2027-01':'3000'}}])
    assert.equal(caso(original, {...p, ...dados}).mensal.perfis[0].estado, 'revisar');
});

test('mesma API em script de navegador e CommonJS sem rede, armazenamento ou DOM', () => {
  const browser = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../demanda-motor.js'), 'utf8'), browser);
  assert.equal(JSON.stringify(browser.FortalDemanda.simular(mesa)), JSON.stringify(simular(mesa)));
});
