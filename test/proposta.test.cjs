'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {instalar, validar, lerTeto, tokenDe} = require('../proposta.js');
const ler = arquivo => fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8');
const token = '0a8def91'.repeat(8);
const hash = '#' + token;
const resposta = {unidade:'101', interesse:'visita', em:'2027-01-10T11:02:03.056789+00:00'};
const proposta = {
  ok:true, projeto:'Residencial Ipê', modo:'pp', expira:'2099-01-01T12:30:15.123456+00:00',
  unidades:[{id:'102', area:null, preco:300000.01}, {id:'101', area:50, preco:300000}], resposta:null
};
const prometer = () => {
  let liberar;
  const promessa = new Promise(resolve => { liberar = resolve; });
  return {promessa, liberar};
};

// DOM mínimo, incluindo cliques, teclado, troca de fragmento e BFCache.
// Toda chamada HTTP fica neste processo de teste, inclusive as falhas.
function navegador(fila, fragmento = hash) {
  const eventos = {}, pagina = {}, chamadas = [], timers = new Map(), focos = [];
  let seq = 0;
  const teto = {value:'', id:'teto'};
  const box = {
    innerHTML:'', setAttribute(k,v) { this[k] = v; },
    addEventListener(tipo, fn) { eventos[tipo] = fn; }
  };
  const w = {
    location:{hash:fragmento},
    document:{getElementById(id) {
      if (id === 'proposta') return box;
      if (id === 'teto') return Object.assign(teto, {focus() { focos.push('teto'); }});
      return {focus() { focos.push(id); }};
    }},
    addEventListener(tipo,fn) { pagina[tipo] = fn; },
    setTimeout(fn,ms) { timers.set(++seq, {fn,ms}); return seq; },
    clearTimeout(id) { timers.delete(id); },
    async fetch(url,op) {
      chamadas.push({url, op, body:JSON.parse(op.body)});
      const item = await fila.shift();
      if (item instanceof Error) throw item;
      if (item === 500) return {ok:false};
      return {ok:true, async json() { return item; }};
    }
  };
  for (const chave of ['localStorage','sessionStorage','indexedDB']) Object.defineProperty(w, chave, {
    get(){ throw Error('A proposta tentou acessar o armazenamento do corretor.'); }
  });
  const clique = acao => eventos.click({target:{dataset:{acao}}});
  const escolher = (name,value) => eventos.change({target:{name, value, checked:true, id:'teste'}});
  const filtrar = (valor, teclado=false) => {
    teto.value = valor;
    eventos.input({target:teto});
    if (teclado) return eventos.keydown({target:teto, key:'Enter', preventDefault(){}});
    return clique('filtrar');
  };
  return {w, pagina, box, chamadas, timers, focos, clique, escolher, filtrar,
    abrir:() => instalar(w), html:() => box.innerHTML.replace(/\u00a0/g,' ')};
}

test('página avulsa sem sessão, scripts externos ou login, com política de origem e sem referência', () => {
  const html = ler('proposta.html');
  assert.match(html, /name="referrer" content="no-referrer"/);
  assert.match(html, /name="robots" content="noindex/);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /connect-src https:\/\/[a-z]+\.supabase\.co/);
  assert.deepEqual(Array.from(html.matchAll(/<script[^>]+src="([^"]+)"/g), m => m[1].split('?')[0]), ['proposta.js']);
  assert.match(html, /proposta\.css/);
  assert.doesNotMatch(html + ler('proposta.js'), /localStorage|sessionStorage|indexedDB|sendBeacon|document\.cookie|x-genio|p_codigo|p_dono/);
  assert.match(ler('proposta.css'), /@media\(max-width:49rem\)/);
  const n = navegador([], '');
  vm.runInNewContext(ler('proposta.js'), n.w);
  assert.match(n.html(), /Link inválido/);
  assert.equal(n.chamadas.length, 0);
});

test('exige 64 hexadecimais minúsculos no fragmento. Ignora query, domínio e parâmetros em texto', async () => {
  assert.equal(tokenDe(hash), token);
  for (const f of [undefined,null,'',token,'?t='+token,hash.slice(1),hash.toUpperCase(),hash+'0',hash.slice(0,-1),
    '#token='+token,hash+'?token=2','#/'+token,hash+'%20']) {
    const n = navegador([], f ?? '');
    n.w.location.search = '?token=' + token;
    await n.abrir();
    assert.equal(n.chamadas.length, 0);
    assert.match(n.html(), /Link inválido/);
    assert.doesNotMatch(n.html(), new RegExp(token));
  }
});

test('abertura envia somente o corpo combinado à mesma RPC e chave publicável do app', async () => {
  const n = navegador([proposta]);
  await n.abrir();
  assert.equal(n.chamadas.length, 1);
  const {url,op,body} = n.chamadas[0];
  const cfg = /const CFG = \{url: '([^']+)', key: '(sb_publishable_[^']+)'/.exec(ler('app.js'));
  assert.equal(url, cfg[1]+'/rest/v1/rpc/espelhos_proposta_37');
  assert.deepEqual(op.headers, {apikey:cfg[2], 'Content-Type':'application/json'});
  assert.deepEqual([op.method,op.credentials,op.cache,op.referrerPolicy,op.redirect], ['POST','omit','no-store','no-referrer','error']);
  assert.deepEqual(body, {p_token:token, p_acao:'abrir', p_dados:{}});
  assert.equal(n.box['aria-busy'], 'false');
  assert.match(n.html(), /Residencial Ipê/);
  assert.match(n.html(), /R\$ 6\.000,00\/m²/);
  assert.match(n.html(), /\+ R\$ 0,01/);
  assert.ok(n.html().indexOf('Unidade 101') < n.html().indexOf('Unidade 102'));
  assert.match(n.html(), /Metragem a confirmar/);
  assert.match(n.html(), /O corretor verá/);
  assert.doesNotMatch(n.html(), new RegExp(token));
});

test('teto local em centavos, sem telemetria. Desmarca uma escolha que deixa de caber', async () => {
  assert.equal(lerTeto(' R$ 1.350.202,07 '), 135020207);
  assert.equal(lerTeto('300000,5'), 30000050);
  assert.equal(lerTeto(''), null);
  for (const v of ['-1','1.23','NaN','1,999','0','1e6','10000abc','0,00','1.200.00','300.000,0.1']) assert.ok(Number.isNaN(lerTeto(v)),v);
  const n = navegador([proposta]);
  await n.abrir();
  n.escolher('unidade','102'); n.escolher('interesse','negociar');
  n.filtrar('300.000,00',true);
  assert.match(n.html(), /Unidade 101/);
  assert.doesNotMatch(n.html(), /Unidade 102| checked/);
  n.clique('enviar');
  n.filtrar('1');
  assert.match(n.html(), /Nenhuma unidade/);
  n.escolher('unidade','102');
  n.escolher('interesse','negociar');
  n.clique('enviar');
  n.filtrar('1,000');
  assert.match(n.html(), /Digite um preço/);
  n.clique('limpar');
  assert.match(n.html(), /Unidade 102/);
  assert.equal(n.chamadas.length, 1);
});

test('só um clique explícito após as duas escolhas envia uma única resposta, sem o teto', async () => {
  for (const interesse of ['visita','negociar','duvida','recusar']) {
    const envio = prometer();
    const n = navegador([proposta,envio.promessa]);
    await n.abrir();
    n.filtrar('300.123,05');
    n.clique('enviar');
    n.escolher('unidade','inexistente');
    n.escolher('interesse','toString');
    n.clique('enviar');
    n.escolher('unidade','101');
    n.clique('enviar');
    n.escolher('interesse',interesse);
    assert.equal(n.chamadas.length,1);
    const fim = n.clique('enviar');
    assert.match(n.html(), /Enviando/);
    n.clique('enviar');
    n.escolher('unidade','102');
    n.clique('filtrar');
    assert.equal(n.chamadas.length,2);
    assert.deepEqual(n.chamadas[1].body,{p_token:token,p_acao:'responder',p_dados:{unidade:'101',interesse}});
    envio.liberar({...proposta,resposta:{...resposta,interesse}});
    await fim;
    assert.match(n.html(), /Resposta registrada/);
    assert.doesNotMatch(n.html(), /<input|data-acao="enviar"/);
    n.clique('enviar');
    assert.equal(n.chamadas.length,2);
  }
});

test('fim da validade impede resposta e remove o comparativo. Rejeita dados incompletos ou inválidos', async () => {
  const {unidades:[a]} = proposta;
  for (const alteracao of [{modo:'dinheiro'}, {unidades:[a,a]}, {unidades:[]}, {expira:'ontem'}, {resposta:{...resposta,unidade:'x'}},
    {resposta:{...resposta, interesse:'constructor'}}, {resposta:{...resposta,em:null}}, {unidades:[{...a,area:0}]},
    {unidades:[{...a,preco:-1}]}, {unidades:[{...a,preco:3000.001}]}, {unidades:[{...a,preco:'300000'}]}]) {
    assert.equal(validar({...proposta,...alteracao}), false);
  }
  const atual = {...proposta, modo:'pa'};
  const n = navegador([atual]);
  await n.abrir();
  assert.match(n.html(), /Associativo/);
  const cron = [...n.timers.values()].at(-1);
  assert.ok(cron.ms > 0 && cron.ms <= 2147483647);
  atual.expira = '2001-01-02T00:00:00Z';
  cron.fn();
  assert.match(n.html(), /Proposta expirada/);
  assert.doesNotMatch(n.html(), /Residencial Ipê|Enviar resposta/);
  n.clique('enviar');
  assert.equal(n.chamadas.length,1);
});

test('falha no envio pede nova consulta, sem repetir a gravação. Link já respondido fica bloqueado', async () => {
  for (const falha of [new Error('timeout'),500,{erro:'Esta proposta já recebeu uma resposta.'}]) {
    const n = navegador([proposta,falha,{...proposta,resposta}]);
    await n.abrir();
    n.escolher('unidade','101');n.escolher('interesse','visita');
    await n.clique('enviar');
    assert.match(n.html(), /Consultar novamente/);
    n.clique('enviar');
    await n.clique('reabrir');
    assert.match(n.html(), /Resposta registrada/);
    assert.doesNotMatch(n.html(), /<input/);
    assert.deepEqual(n.chamadas.map(c=>c.body.p_acao), ['abrir','responder','abrir']);
  }
});

test('não executa conteúdo da vitrine nem revela detalhes de falha de rede', async () => {
  const tag = '"><img onerror="x">';
  const n = navegador([{...proposta, projeto:tag, unidades:[{id:tag,area:50,preco:12}]}]);
  await n.abrir();
  n.filtrar(tag);
  assert.doesNotMatch(n.html(), /<img|<script/);
  assert.match(n.html(), /&lt;img/);
  for (const item of [{erro:tag},{erro:token},new Error(token),500]) {
    const erro = navegador([item]);
    await erro.abrir();
    assert.doesNotMatch(erro.html(), /<img|<input/);
    assert.ok(!erro.html().includes(token));
  }
});

test('troca de fragmento, saída e volta do cache não misturam dados ou respostas antigas', async () => {
  const atrasada = prometer();
  const n = navegador([atrasada.promessa,{...proposta,projeto:'Segundo'},proposta]);
  const primeira = n.abrir();
  n.w.location.hash = '#' + 'c'.repeat(64);
  await n.pagina.hashchange();
  assert.equal(n.chamadas[0].op.signal.aborted,true);
  atrasada.liberar(proposta);
  await primeira;
  assert.match(n.html(), /Segundo/);
  assert.doesNotMatch(n.html(), /Residencial/);
  n.escolher('unidade','101');n.escolher('interesse','visita');
  n.w.location.hash = hash;
  n.clique('enviar');
  assert.equal(n.chamadas.length,2);
  n.pagina.pagehide();
  assert.equal(n.html(),'');
  n.pagina.pageshow({persisted:true});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(n.chamadas.length,3);
  assert.match(n.html(), /Residencial/);
  assert.doesNotMatch(n.html(), / checked/);
});
