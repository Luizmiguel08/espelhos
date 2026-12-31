'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const voz = require('../voz-guel.js');
const guel = require('../guel.js');
const motor = require('../demanda-motor.js');
const ler = arquivo => fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8');
const app = ler('app.js');
const {iaNumero,iaRendimento} = Function(
  app.slice(app.indexOf('  function iaNum('), app.indexOf('  // valor em reais de um número')) +
  app.slice(app.indexOf('  function iaNumero('), app.indexOf('  function iaSimular(')) +
  '\nreturn {iaNumero,iaRendimento};'
)();
const hash = '#/guel-demanda?ref=ABCD1234&u=301&diaria=250&ocupacao=70';
const hoje = '2026-12-31', agora = hoje + 'T11:00:00Z';
const perfil = {id:'perfil-secreto',cliente:'chave-secreta',apelido:'NOME PRIVADO',condicao:'DADO PRIVADO',
  mensal:87654.32,ref:'ABCD1234',estado:'confirmada',atualizado:agora,modo:'pp',projeto:'ipe',unidades:['301','302']};
function unidade(id, preco) {
  const linhas = [{t:'ato',n:1,v:30000},{t:'mensal',n:24,v:2000,d:'2027-01'},
    {t:'inter',n:1,v:12000,d:'2027-06'},{t:'fin',n:1,v:preco-90000}];
  return [id,'',45,'',3,1,'disponivel',{pp:preco, fluxo:{k:'pp',src:'T',preco,total:preco,linhas}}];
}

function ambiente(rota=hash) {
  const eventos = {}, chamadas = [], copias = [], guelUsado = [], detalhes = [];
  const saida = {innerHTML:''}, status = {}, valores = {};
  let texto = '';
  const box = {
    isConnected:true,
    get innerHTML() { return texto; },
    set innerHTML(v) {
      texto = v; saida.innerHTML = '';
      for (const m of v.matchAll(/id="(vg-\d-[a-z]+)" value="([^"]*)"/g)) valores['#'+m[1]] = {value:m[2]};
    },
    querySelector(k) { return k === '#vg-saida' ? saida : k === '#vg-status' ? status : valores[k]; },
    replaceChildren() { this.innerHTML = ''; }
  };
  const w = {URLSearchParams, location:{hash:rota}, addEventListener:(k,fn)=>{eventos[k]=fn;},
    document:{getElementById:k=>k==='vg37'?box:null,addEventListener:(k,fn)=>{eventos[k]=fn;}},
    FortalDemanda:motor,FortalGuel:{
      resumo(...a) { guelUsado.push('resumo'); return guel.resumo(...a); },
      orcamento(...a) { guelUsado.push('orcamento'); return guel.orcamento(...a); }
    }
  };
  vm.runInNewContext(ler('voz-guel.js'), w);
  const det = {id:'ipe',dados:{id:'ipe',nome:'Residencial Ipê',unidades:[unidade(301,300000),unidade('302',350000)]}};
  const r = {ok:true, agora, vinculado:true, perfis:[structuredClone(perfil)]};
  const S = {cod:'codigo-interno', geracao:1, dono:'equipamento-interno', byId:new Map([['ipe',{id:'ipe',nome:'Residencial Ipê'}]]),
    det:new Map(), offline:false, promoEm:Date.now()};
  const ctx = {
    S,pos:[],dono:()=>S.dono,diaKey:()=>hoje, BRL2:n=>'R$ '+n.toFixed(2),
    iaNumero,iaRendimento, copiar:s=>copias.push(s), exDe:a=>a[7], gradeDivergente:()=>false,emConferencia:()=>false,
    feAberto:()=>false,precosCampos:()=>[{k:'pp'},{k:'pa'}],fluxoDe:(_,a)=>a[7].fluxo,
    precoU:(a,k)=>a[7][k],areaU:a=>a[2],carregarPromo:async()=>{},promoNoDet:()=>{},
    rpc:async(fn,p)=>{chamadas.push([fn,p]);return r;},
    detalhe:async(id,forcar)=>{detalhes.push([id,forcar]);S.det.set(id,{v:det,em:Date.now()});return det;}
  };
  const tela = w.EspelhosVozGuel.instalar(ctx);
  return {w,S,ctx,det,r,box,saida,eventos,chamadas,copias,guelUsado,detalhes,tela,
    abrir:()=>{tela.tela();return ctx.pos.shift()();},
    mudar:(k,valor)=>{valores['#vg-'+k].value=valor;return box.oninput();},
    clicar:vg=>box.onclick?.({target:{closest:()=>({dataset:{vg}})}}),
    html:()=>box.innerHTML+saida.innerHTML};
}

test('rota de voz aceita o contrato exato, com duas unidades opcionais e até dois decimais',()=>{
  assert.deepEqual(voz.pedido(hash),{ref:'ABCD1234',ids:['301'],aluguel:250,ocup:70});
  const com = (diaria,ocup) => hash.replace('250',diaria).replace('70',ocup);
  assert.equal(voz.pedido(com('0.01','0')).ocup,0);
  assert.equal(voz.pedido(com('999999.99','100')).aluguel,999999.99);
  assert.deepEqual(voz.pedido(hash+'&u2=A%2F302').ids,['301','A/302']);
  for (const invalida of [hash+'&u2=',hash+'&u2=301',hash+'&u2=123456789',hash+'&telefone=1',hash+'&diaria=1',
    hash.replace('ABCD','abcd'),hash.replace('301',''),hash.replace('301','a@b'),hash.replace('301','A'.repeat(21)),
    hash.replace('301','123456789'),com('1,25','50'),com('1e5','100'),com('0','0'),com('0.001','80'),com('1','101'),
    com('1000000','5'),com('2','70.001'),com('100','-1'),com('1','1,1'),com('1',''),hash+'#outro'])
    assert.equal(voz.pedido(invalida),null,invalida);
});

test('carrega a carteira pessoal e a tabela atual. Usa as funções de cálculo reais do Guel e do Espelhos',async()=>{
  const a = ambiente(hash+'&u2=302');
  await a.abrir();
  assert.deepEqual(a.detalhes,[['ipe',true]]);
  assert.equal(a.chamadas[0][0],'espelhos_demanda_36');
  assert.deepEqual(JSON.parse(JSON.stringify(a.chamadas[0][1])),{p_acao:'listar',p_codigo:a.S.cod,p_dono:a.S.dono,p_dados:{}});
  assert.deepEqual(a.guelUsado,['resumo','resumo','orcamento','orcamento']);
  assert.match(a.html(),/Unidade 301/);assert.match(a.html(),/Unidade 302/);
  assert.match(a.html(),/R\$ 5322.92/);
  assert.match(a.html(),/R\$ 90000.00/);
  assert.match(a.html(),/21,29%/);
  assert.match(a.html(),/18,25%/);
  assert.match(a.html(),/Prestação do financiamento excluída/);
  assert.equal(a.copias.length,0);
  assert.doesNotMatch(a.html(),/secreta|PRIVADO|ABCD1234|87654|equipamento-interno/);
  for (const [campo,valor] of [['taxa','15'],['fixos','1.500,30'],['divida','2.000'],['extras','20.000']]) a.mudar('0-'+campo,valor);
  const r = iaRendimento({preco:300000,mensal:false,aluguel:250,ocup:70,taxa:15,fixos:1500.30,divida:2000,extras:20000});
  assert.ok(a.html().includes(a.ctx.BRL2(r.saldo)));
  assert.ok(a.html().includes(a.ctx.BRL2(r.operacional)));
  assert.ok(a.html().includes(a.ctx.BRL2(110000)));
  assert.match(a.html(),/R\$ 5322.92/);
  assert.equal(a.chamadas.length,1);
  await a.clicar('copiar');
  assert.equal(a.chamadas.length,2);
  assert.equal(a.detalhes.length,2);
  assert.equal(a.copias.length,1);
  assert.match(a.copias[0],/Unidade 301/);assert.match(a.copias[0],/Unidade 302/);
  assert.ok(a.copias[0].includes(a.ctx.BRL2(r.saldo)));
  assert.doesNotMatch(a.copias[0],/secreta|secreto|PRIVADO|ABCD1234|87654|equipamento-interno|codigo-interno|https?:\/\//);
});

test('tela recusa link malformado antes de qualquer RPC e não abre carteira de equipe',async()=>{
  const a=ambiente(hash+'&nome=alguem');
  await a.abrir();
  assert.match(a.html(),/link está incompleto/);
  assert.equal(a.chamadas.length,0);
  for (const mudar of [
    x=>x.r.ok=false,x=>x.r.vinculado=false,x=>x.r.perfis.push(perfil),x=>x.r.perfis[0].estado='pendente',
    x=>x.r.perfis[0].cliente=null,x=>x.r.perfis[0].ref='CCCCEEEE',x=>x.r.perfis[0].unidades=['302'],
    x=>x.r.perfis[0].modo='pv',x=>x.S.byId.clear()
  ]) {
    const x=ambiente();mudar(x); await x.abrir();
    assert.match(x.html(),/Confira o vínculo/);
    assert.equal(x.detalhes.length,0);
  }
});

test('não aceita preço, grade, promoção, divergência, edição manual, juros ou cronograma vencido',async()=>{
  for (const mudar of [
    x=>x.S.offline=true,x=>x.S.promoEm=0,x=>x.det.id='diferente',x=>x.ctx.emConferencia=()=>true,
    x=>x.ctx.gradeDivergente=()=>true,x=>x.ctx.feAberto=()=>true,x=>x.ctx.precosCampos=()=>[],
    x=>x.det.dados.unidades.push(unidade('302',350000)),
    (x,a)=>a[6]='vendido',(x,a)=>a[2]=0,(x,a)=>a[7].pp=1,
    (x,a)=>Object.assign(a[7],{_promo:{},_pp0:330000}),
    (x,a,f)=>f.src='I',(x,a,f)=>f.k='pa',(x,a,f)=>f.juros=true,(x,a,f)=>f.pers=true,
    (x,a,f)=>f.total+=.01,(x,a,f)=>f.linhas[2].d='2025-01',(x,a,f)=>delete f.linhas[1].d,
    (x,a,f)=>f.bloqueado=true,(x,a,f)=>f.aprox=true
  ]) {
    const x=ambiente(hash+'&u2=302'), a=x.det.dados.unidades[1];
    mudar(x,a,a[7].fluxo);await x.abrir();
    assert.match(x.html(),/role="alert"/,String(mudar));
    assert.doesNotMatch(x.html(),/Receita bruta|Copiar resumo/);
    await x.clicar('copiar');
    assert.equal(x.copias.length,0);
  }
});

test('campos inválidos retiram a conta e o resumo, prestação maior mostra o complemento',async()=>{
  const a=ambiente();
  await a.abrir();
  for(const [k,v] of [['taxa','100,1'],['ocup','101'],['ocup','10.000'],['divida','-10'],['extras',''],['fixos','10.345,678'],
    ['aluguel','1.000.000'],['aluguel','0']]) {
    a.mudar('0-'+k,v);
    assert.match(a.saida.innerHTML,/role="alert"/);
    assert.doesNotMatch(a.saida.innerHTML,/Copiar resumo|Receita bruta/);
    a.mudar('0-'+k,'10');
  }
  a.mudar('0-ocup','0');a.mudar('0-divida','2580,95');a.mudar('0-fixos','100');
  assert.match(a.html(),/R\$ -2680.95/);
  assert.match(a.html(),/R\$ 2680.95/);
  assert.match(a.html(),/Inviável/);
  a.tela.limpar();assert.equal(a.html(),'');assert.equal(a.box.oninput,null);
});

test('não copia depois de mudança de dono, preço, fluxo, estado ou estoque',async()=>{
  for(const mudar of [
    a=>a.S.cod='',a=>a.S.dono='outro',a=>a.S.geracao++,a=>a.S.det.clear(),
    a=>a.S.det.get('ipe').em=1,a=>a.S.promoEm=0,a=>a.S.offline=true,
    a=>a.r.perfis[0].estado='arquivada',a=>a.r.perfis[0].atualizado='2026-12-31T15:30:00Z',
    a=>a.det.dados.unidades[0]=unidade(301,301000),
    a=>a.det.dados.unidades[0][7].fluxo.linhas[2].d='2027-12',a=>a.det.dados.unidades[0][6]='reservado'
  ]){
    const a=ambiente();await a.abrir();
    mudar(a);await a.clicar('copiar');
    assert.equal(a.copias.length,0,String(mudar));
    assert.doesNotMatch(a.html(),/Copiar resumo/);
  }
});

test('uma resposta em trânsito não atravessa logout, navegação ou mudança de aparelho',async()=>{
  for(const mudar of [a=>a.S.cod='',a=>a.S.dono='outro',a=>a.S.geracao++,a=>a.w.location.hash='#/',a=>a.tela.limpar()]){
    const a=ambiente();
    let liberar;
    a.ctx.rpc=()=>new Promise(ok=>{liberar=ok;});
    const pendente=a.abrir();
    mudar(a);liberar(a.r);await pendente;
    assert.equal(a.detalhes.length,0);
    assert.doesNotMatch(a.html(),/Unidade 301/);
  }
  const b=ambiente();await b.abrir();
  let liberar;
  b.ctx.rpc=()=>new Promise(ok=>{liberar=ok;});
  const pendente=b.clicar('copiar');
  b.mudar('0-extras','5000');
  liberar(b.r);await pendente;
  assert.equal(b.copias.length,0);
  assert.match(b.html(),/R\$ 95000.00/);
});

test('escapa nomes de projeto e não copia contatos em vez do nome oficial',async()=>{
  const a=ambiente();
  a.det.dados.nome='Edifício <script>alert("x")</script>';await a.abrir();
  assert.doesNotMatch(a.html(),/<script>/);
  assert.match(a.html(),/&lt;script&gt;/);
  const b=ambiente();b.det.dados.nome='Contato (11) 12345-6789';await b.abrir();
  assert.doesNotMatch(b.html(),/12345-6789|Copiar resumo/);
});

test('o navegador expõe os cálculos já utilizados pela calculadora Guel do app',()=>{
  const w={};
  vm.runInNewContext(ler('guel.js'),w);
  assert.equal(typeof w.FortalGuel.resumo,'function');
  assert.equal(typeof w.FortalGuel.orcamento,'function');
  assert.match(app,/EspelhosVozGuel\?\.instalar/);
  assert.match(ler('index.html'),/voz-guel\.js/);
});
