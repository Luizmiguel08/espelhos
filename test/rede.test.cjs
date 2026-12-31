// Integração do app real com DOM, cache, relógio de rede e RPCs simulados.
// node --test test/rede.test.cjs — não há chamadas externas ou dados de usuários.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const P = 'pp-jardim-das-origens-parque-naia', NOME = 'Jardim das Origens · Parque Náia';
const chave = 'espelhos-codigo', cache = 'corretor-resumo-v2';
const ler = nome => fs.readFileSync(path.join(__dirname, '..', nome), 'utf8');
const resumo = (cod, preco = 209184) => ({
  campos_p: ['id','nome','construtora','bairro','zona','livres','total','preco','tipos','area_min','area_max','fase','entrega'],
  p: [[P, cod === 'ALFA' ? NOME : 'Residencial Beta', 'Teste', 'Jardim Helena', 'Leste', 1, 5, preco, '2', 32, 35, 'lancamento', '2030-04-01']],
  m: [], campos_m: [], gerado_em: new Date().toISOString()
});
const descanse = () => new Promise(resolve => setImmediate(resolve));
const resposta = (json, status=200) => ({ ok: status>=200 && status<300, status, text:async()=>JSON.stringify(json), json:async()=>json });
const nada = () => {};
function memoria() {
  const m = new Map();
  return { getItem:k=>m.get(k) ?? null, setItem:(k,v)=>m.set(k,String(v)), removeItem:k=>m.delete(k) };
}

function ambiente(opt={}) {
  const ls=opt.ls || memoria(), eventos={}, nos={}, erros=[], fotos=[], chamadas=[], timers=[];
  if (!opt.semLogin) ls.setItem(chave,'ALFA');
  function no(id) {
    const eventos={};
    return {id, eventos, classList:{add:nada, remove:nada, toggle:nada, contains:()=>false}, dataset:{}, style:{}, value:'',
      innerHTML:'', textContent:'', setAttribute:nada, removeAttribute:nada, getAttribute:()=>null, focus:nada, append:nada, appendChild:nada,
      querySelector:()=>null, querySelectorAll:()=>[], remove(){delete nos[id]}, addEventListener(k,fn){eventos[k]=fn},
      insertAdjacentHTML(p,h){ if(h.includes('aviso-rede')) Object.assign(nos['aviso-rede']=no('aviso-rede'), {outerHTML:h}); } };
  }
  for(const id of ['app','lat-vivo','imv-sub','imv-res','imv-chips','imv-n','imv-aviso','cod','cod-ok','cod-erro','f-portao']) nos[id]=no(id);
  const doc={body:no('body'),head:no('head'),documentElement:no('html'), visibilityState:'visible',
    querySelector:s=>s[0]==='#'?nos[s.slice(1)]||null:null, querySelectorAll:()=>[], getElementById:id=>nos[id]||null,
    addEventListener(k,fn){(eventos['doc:'+k]??=[]).push(fn);},createElement:tag=>no(tag)};
  const st={nos,ls,erros,fotos,chamadas,estado:opt.estado,preco:209184};
  const ctx={
    document:doc, navigator:{onLine:true,userAgent:'test'},location:new URL('http://localhost/espelhos/#/imoveis'),
    matchMedia:q=>({matches:opt.largo && q.includes('1024'),addEventListener:nada}), localStorage:ls, sessionStorage:memoria(),
    URL, URLSearchParams, crypto, btoa, atob, AbortController, TextDecoder, TextEncoder, Blob, performance,
    scrollY:0,scrollTo:nada,requestAnimationFrame:nada,clearTimeout:nada,setInterval:nada,clearInterval:nada,
    setTimeout(fn,ms){timers.push({fn,ms});return timers.length;},
    addEventListener(k,fn){(eventos[k]??=[]).push(fn);}, MutationObserver:class {observe(){}},
    console:{warn:nada,log:nada,error:(...e)=>erros.push(e.map(x=>x?.stack||String(x)).join(' ').slice(0,350))},
    Image:class { set src(u){fotos.push(u); this.naturalWidth=480;this.naturalHeight=360;queueMicrotask(()=>this.onload?.());} },
    fetch:async(url,opt={})=>{
      const fn=new URL(url).pathname.split('/').pop(), cod=JSON.parse(opt.body||'{}').p_codigo;
      chamadas.push([fn,cod]);
      if(fn===st.atrasar && cod==='ALFA') return new Promise(resolve=>st.liberar=resolve);
      if(fn==='corretor_resumo'){
        if(st.estado==='falha')throw new TypeError('fetch');
        if(st.estado==='ruim')return resposta({p:'invalido'});
        if(st.estado==='revogado')return resposta({msg:'codigo_invalido'},401);
        if(typeof st.estado==='number')return resposta({},st.estado);
        return resposta(resumo(cod,st.preco));
      }
      if(fn==='corretor_unidades')return st.estado==='sem unidades'?resposta({},503):resposta({u:{[P]:'101|2|32|1|209184||HIS2|0|1'},versao:'v'});
      if(fn==='corretor_promocoes')return resposta({itens:[]});
      return resposta({});
    }
  };
  ctx.window=ctx;vm.createContext(ctx);
  const scripts=[...ler('index.html').matchAll(/<script[^>]*src="([\w.-]+\.js)/g)].map(x=>x[1]);
  for(const rel of scripts){
    let js=ler(rel);
    // Somente no VM, expõe os pontos de entrada sem substituir a lógica do aplicativo.
    if(rel==='app.js') js=js.replace("ACOES_X['p3-abrir']=abrir;", "window.pdfTeste={documento,dados};ACOES_X['p3-abrir']=abrir;")
      .replace("async function conversao(t,periodo){","window.testarConversao=(t,n)=>{estado=t;dias=n;return conversao(t,n)};async function conversao(t,periodo){")
      .replace("function qcResumo(a,p,c){","window.testarQC=qcResumo;function qcResumo(a,p,c){")
      .replace(/\}\)\(\);\s*$/, 'window.qa={S,ACOES_X,genio35,carregar,carregarUnidades,carregarBolso,detalhe,sair,render,salvarCapa,faixaOffline,plantasEnvio,projetoHtml,conferirEnvio,conferirMedidas,cpFluxo,fluxoDe,valoresTabela,valoresDoEnvio,persGravar,valoresPers,erroDataPers,linhasDaTabela,unidadeCorpoHtml};})();');
    vm.runInContext(js,ctx,{filename:rel});
  }
  st.ctx=ctx;
  Object.assign(st,ctx.qa);
  st.evento=async k=>{ctx.navigator.onLine=k==='online';for(const fn of eventos[k]||[])fn();await st.drenar();};
  st.visibilidade=async estado=>{
    doc.visibilityState=estado;doc.hidden=estado==='hidden';
    for(const fn of eventos['doc:visibilitychange']||[])fn();
    await st.drenar();
  };
  st.drenar=async()=>{
    for(let n=0;n<3;n++){
      await descanse();
      for(const t of timers.splice(0))if([0,600,900].includes(t.ms))t.fn();
    }
    assert.deepEqual(erros,[]);
  };
  st.entrar=async cod=>{nos.cod.value=cod;await nos['f-portao'].eventos.submit({preventDefault:nada});await st.drenar();};
  return st;
}

test('carrega Imóveis e usa somente a reserva do mesmo empreendimento',async()=>{
  const a=ambiente();await a.drenar();
  assert.match(a.nos['imv-res'].innerHTML,/Jardim das Origens · Parque Náia/);
  assert.match(a.nos['imv-sub'].textContent,/1 unidade livre/);
  assert.equal(a.faixaOffline(),'');
  const p=a.S.byId.get(P), capa=a.ctx.FortalAcervo.capas[P];
  assert.equal(p.capa,capa.u);
  const src=await a.salvarCapa(p,p.capa);
  assert.equal(src,capa.reservas[0]);
  assert.deepEqual(a.fotos,[src]);
});

test('queda do aparelho, falha HTTP e recuperação preservam filtro e preço salvo',async()=>{
  const a=ambiente({largo:true}); await a.drenar();
  a.S.f.q='Jardim';
  await a.evento('offline');
  assert.match(a.faixaOffline(),/Aparelho sem internet/);
  assert.match(a.faixaOffline(),/Consulta salva em/);
  assert.match(a.nos['imv-sub'].textContent,/última consulta/);
  const salvo=a.ls.getItem(cache);
  a.estado=503;
  await a.evento('online');
  assert.match(a.faixaOffline(),/Servidor temporariamente indisponível/);
  assert.doesNotMatch(a.faixaOffline(),/sem internet/);
  assert.equal(a.ls.getItem(cache),salvo);
  assert.match(a.nos['imv-res'].innerHTML,/209\.184/);
  a.estado=null; a.preco=214500;
  await a.carregar('inicio'); await a.drenar();
  assert.equal(a.faixaOffline(),'');
  assert.match(a.nos['imv-sub'].textContent,/ao vivo/);
  assert.match(a.nos['imv-res'].innerHTML,/214\.500/);
  assert.equal(a.S.f.q,'Jardim');
});

test('não apresenta ao vivo na lateral do computador com conexão indisponível',async()=>{
  const a=ambiente({largo:true});await a.drenar();
  await a.evento('offline');
  assert.doesNotMatch(a.nos['lat-vivo'].innerHTML,/>Ao vivo/i);
  await a.evento('online');
  assert.match(a.nos['lat-vivo'].innerHTML,/Ao vivo/i);
});

test('timeout HTTP, resposta malformada e erro de transporte mantêm dados sem alegar perda de internet',async()=>{
  const a=ambiente();await a.drenar();
  for(const estado of [504,'ruim','falha']){
    a.estado=estado;
    await a.carregar('inicio');await a.drenar();
    assert.match(a.faixaOffline(),estado===504?/demorou a responder/:/Não foi possível atualizar/);
    assert.doesNotMatch(a.faixaOffline(),/sem internet/);
    assert.match(a.nos['imv-sub'].textContent,/última consulta/);
    assert.match(a.nos['imv-res'].innerHTML,/209\.184/);
  }
});

test('início sem cópia disponível exibe falha do servidor e se recupera',async()=>{
  const a=ambiente({estado:503});await a.drenar();
  assert.match(a.nos.app.innerHTML,/Servidor temporariamente indisponível/);
  assert.match(a.nos.app.innerHTML,/Tentar novamente/);
  assert.match(a.nos.app.innerHTML,/não há uma cópia salva/);
  a.estado=null;await a.carregar('inicio');await a.drenar();
  assert.equal(a.S.carregado,true);
  assert.match(a.nos['imv-res'].innerHTML,/209\.184/);
});

test('reabrir com cache preserva preço e marca o horário anterior quando o servidor falha',async()=>{
  const ls=memoria(), quando=Date.now()-60*60000;
  ls.setItem(cache,JSON.stringify({em:quando,r:resumo('ALFA',224400)}));
  const a=ambiente({ls,estado:503});await a.drenar();
  assert.equal(a.S.cacheEm,quando);
  assert.match(a.nos['imv-res'].innerHTML,/224\.400/);
  assert.match(a.faixaOffline(),/Servidor temporariamente indisponível/);
  assert.match(a.faixaOffline(),/Consulta salva em/);
  assert.doesNotMatch(a.nos['imv-sub'].textContent,/ao vivo/);
});

test('falha só nas unidades não apaga o índice e desaparece após nova consulta',async()=>{
  const a=ambiente();await a.drenar();
  a.estado='sem unidades';await a.carregarUnidades(true);await a.drenar();
  assert.match(a.faixaOffline(),/Unidades sem atualização/);
  assert.equal(a.S.U.get(P)[0].n,'101');
  assert.match(a.nos['imv-sub'].textContent,/última consulta/);
  a.estado=null;await a.carregar('inicio');await a.drenar();
  assert.equal(a.faixaOffline(),'');
  assert.match(a.nos['imv-sub'].textContent,/ao vivo/);
});

test('código efetivamente revogado elimina resumo salvo e pede acesso novo',async()=>{
  const a=ambiente();await a.drenar();
  a.estado='revogado';await a.carregar('inicio');await a.drenar();
  assert.equal(a.ls.getItem(cache),null);
  assert.equal(a.ls.getItem(chave),null);
  assert.match(a.nos.app.innerHTML,/Esse código não vale mais/);
});

test('reconexão durante uma resposta pendente repete a leitura após falha',async()=>{
  const a=ambiente();await a.drenar();
  a.atrasar='corretor_resumo';
  const antes=a.chamadas.length, pendente=a.carregar('auto');
  await a.evento('offline');
  a.atrasar=null; // só a consulta anterior à queda deve ficar suspensa
  await a.evento('online');
  a.liberar(resposta({},503));
  await pendente;await a.drenar();
  assert.equal(a.chamadas.slice(antes).filter(([fn])=>fn==='corretor_resumo').length,2);
  assert.equal(a.faixaOffline(),'');
});

for(const rpc of ['corretor_resumo','corretor_unidades','corretor_bolso']){
  for(const status of [200,401]){
    test('resposta atrasada de '+rpc+' ('+status+') não interfere na nova sessão',async()=>{
      const a=ambiente();await a.drenar();
      a.atrasar=rpc;
      const anterior=rpc==='corretor_resumo'?a.carregar('auto'):rpc==='corretor_unidades'?a.carregarUnidades(true):a.carregarBolso(true);
      assert.equal(typeof a.liberar,'function');
      a.sair('');
      await a.entrar('BETA');
      assert.equal(a.S.cod,'BETA');
      const salvo=a.ls.getItem(cache);
      a.liberar(status===401?resposta({message:'codigo_invalido'},401):resposta(
        rpc==='corretor_resumo'?resumo('ALFA'):{u:{[P]:'999|2|35|1|999999'},versao:'antiga'}));
      await anterior;await a.drenar();
      assert.equal(a.S.cod,'BETA');
      assert.equal(a.ls.getItem(cache),salvo);
      assert.equal(a.S.U.get(P)[0].n,'101');
      assert.equal(a.S.B,null);
      assert.equal(a.faixaOffline(),'');
      assert.match(a.nos['imv-res'].innerHTML,/Residencial Beta/);
    });
  }
}

for(const status of [200,401]){
  test('uma ficha antiga não substitui dados depois de nova entrada com o mesmo código ('+status+')',async()=>{
    const a=ambiente();await a.drenar();
    a.atrasar='corretor_projeto';
    const consulta=a.detalhe(P,true);
    const verificar=assert.rejects(consulta,/leitura_superada|sessao_alterada/);
    a.sair('');await a.entrar('ALFA');
    a.liberar(status===401?resposta({message:'codigo_invalido'},401):resposta({id:P,dados:{unidades:[]},info:{}}));
    await verificar;await a.drenar();
    assert.equal(a.S.cod,'ALFA');
    assert.equal(a.S.det.has(P),false);
  });
}

test('sem rede na entrada e servidor fora do ar têm mensagens diferentes', async()=>{
  const a=ambiente({semLogin:true,estado:503});await a.drenar();
  await a.entrar('ALFA');
  assert.match(a.nos['cod-erro'].textContent,/servidor não confirmou/);
  await a.evento('offline');
  await a.entrar('ALFA');
  assert.match(a.nos['cod-erro'].textContent,/Aparelho sem internet/);
  assert.equal(a.ls.getItem(chave),null);
  a.estado=null;
  await a.evento('online');await a.entrar('ALFA');
  assert.equal(a.S.cod,'ALFA');
  assert.match(a.nos['imv-res'].innerHTML,/209\.184/);
});

test('arquivos versionados do HTML constam do cache offline da mesma versão',()=>{
  const html=ler('index.html'),sw=ler('sw.js');
  const scripts=[...html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css)\?v=[\w-]+)"/g)].map(x=>x[1]);
  assert.ok(scripts.length>=5);
  for(const s of scripts){
    assert.ok(fs.existsSync(path.join(__dirname,'..',s.split('?')[0])),s);
    assert.ok(sw.includes(s),'Falta na versão offline: '+s);
  }
  const ordem=scripts.filter(s=>s.includes('.js?')).map(s=>s.split('?')[0]);
  for(const dep of ['plantas-fortal.js','acervo-fortal.js','guel.js','equipe.js']){
    assert.ok(ordem.includes(dep)&&ordem.indexOf(dep)<ordem.indexOf('app.js'),dep);
  }
});
function exemplo(){
  const p={id:'exemplo',nome:'Residencial Teste',construtora:'Teste',bairro:'Centro',livres:1,total:1};
  const a=['101','A',32.45,'HIS2',1,0,'disponivel',{a:32.45,tl:'2 dorms',pp:210000,fs:['F',10000,2000,160000]}];
  const cols=[{t:'ato'},{t:'mensal',n:20,d:'2032-01'},{t:'fin'}];
  const det={id:p.id,dados:{id:p.id,nome:p.nome,grade:{rotulos_colunas:['01'],andares:[1],colunas:1},unidades:[a],precos_campos:[{k:'pp',label:'Tabela'}],tabela:{fluxos:{F:{cols}}}},
    info:{endereco:'Rua de Teste',plantas:[{u:'https://example.org/planta.jpg',t:'Planta 2 dorms 32,45 m²',a:[32.45],fin:[1]}]},fotos:[]};
  return {p,det,a,cols};
}
test('proposta inclui planta compatível, dados da unidade e fluxo escolhido sem informação interna',async()=>{
  const st=ambiente();await st.drenar();const {p,det,a}=exemplo();
  const o=st.ctx.pdfTeste.dados(p,det,{fatos:[['Comissão','secreto'],['Torres','Uma']]},a[0]);
  assert.equal(o.alternativas.length,1);
  assert.ok(o.alternativas[0].exata);
  o.personalizado={alvo:210000,linhas:[{nome:'Ato',q:1,valor:10000},{nome:'Reforço',q:2,valor:100000}]};
  o.precos.push({k:'pers',label:'Fluxo personalizado'});
  const {h,erro}=st.ctx.pdfTeste.documento(o,{modo:'pers',planta:true,imagem:o.alternativas[0].key,cli:'<script>'});
  assert.ok(!erro,erro);assert.match(h,/planta\.jpg/);assert.match(h,/Unidade 101/);
  assert.match(h,/Reforço/);assert.match(h,/210\.000,00/);assert.doesNotMatch(h,/secreto|Comissão|<script>/);
});
test('metragem, final e andar impedem troca indevida de planta',async()=>{
  const st=ambiente();await st.drenar();const {det,a}=exemplo();
  const pl=det.info.plantas[0];
  for(const mudanca of [{fin:[2]},{a:[32.46],t:'Planta 2 dorms 32,46 m²'},{de:2,ate:4},{bl:'B'}]){
    det.info.plantas=[{...pl,...mudanca}];assert.equal(st.plantasEnvio(det,null,a).length,0,JSON.stringify(mudanca));
  }
});
test('proposta bloqueia vencimento passado, soma incorreta e planta retirada',async()=>{
  const st=ambiente();await st.drenar();const {p,det,a,cols}=exemplo();
  const {dados,documento}=st.ctx.pdfTeste;const o=dados(p,det,null,a[0]);
  assert.match(documento(o,{modo:'pp',imagem:'removida',planta:true}).erro,/planta/);
  assert.match(documento(o,{modo:'pp'}).h,/Total das parcelas/);
  cols[1].d='2020-01';
  assert.match(documento(o,{modo:'pp'}).erro,/vencimentos/);assert.throws(()=>st.valoresTabela(det,a,'pp'));
  cols[1].d='2032-01'; a[7].fs[1]=5;
  assert.ok(st.fluxoDe(det,a,'pp').bloqueado);assert.match(documento(o,{modo:'pp'}).erro,/divergência/);
});
test('proposta bloqueia duplicidade e unidade indisponível antes da montagem',async()=>{
  const st=ambiente();await st.drenar();const {p,det,a}=exemplo();
  det.dados.unidades.push(a);assert.equal(st.ctx.pdfTeste.dados(p,det,null,a[0]),null);
  det.dados.unidades.pop();a[6]='vendida';assert.equal(st.ctx.pdfTeste.dados(p,det,null,a[0]),null);
});
test('abre a ficha com botões de visita e favorito e concilia o resumo',async()=>{
  const st=ambiente();await st.drenar();const {p,det,a}=exemplo();
  st.S.byId.set(p.id,p);st.S.U.set(p.id,[{n:'101',p:210000,a:32.5}]);
  const h=st.projetoHtml(p,det,null);assert.match(h,/f35-visita/);assert.match(h,/f35-fav/);
  const qc=st.ctx.testarQC(det,p,null);assert.equal(qc.ofertas,1);assert.equal(qc.extras,0);assert.equal(qc.pendentes,0);
  assert.match(st.unidadeCorpoHtml(p,det,null,a),/f35-visita/);
});
test('Gestão separa baixa de venda e não carrega indicadores sem perfil de gestor',async()=>{
  const st=ambiente();await st.drenar();st.ctx.location.hash='#/gestao';
  const alvo={isConnected:true},box={isConnected:true,querySelector:()=>alvo};let chamadas=0;
  st.ctx.fetch=async (url,opt)=>{chamadas++;const dias=JSON.parse(opt.body).p_dias;return resposta({total:dias,visitas:1,presenca_venda:1,nao_identificados:1,propostas:1,vendas:1,itens:[{id:'exemplo',vendas:1,baixas:8,agendadas:2}]})};
  const t={box,cod:st.S.cod,base:[{id:'exemplo',nome:'Residencial Teste'}]};st.S.admin=false;
  await st.ctx.testarConversao(t,7);assert.equal(chamadas,0);
  st.S.admin=true;
  for(const n of [1,7,30,90]){
    await st.ctx.testarConversao(t,n);
    assert.match(alvo.innerHTML,/Residencial Teste/);assert.match(alvo.innerHTML,/<td>1<\/td><td>8<\/td>/);
    assert.ok(alvo.innerHTML.includes('<strong>'+n+'</strong>'));
  }
});

// Uma só leitura fica suspensa. Se a conexão mudar, a próxima pode responder
// imediatamente, mesmo que o transporte anterior não tenha observado o cancelamento.
function suspenderUmaLeitura(a, rpc) {
  const original=a.ctx.fetch;
  let liberar, chamadas=0;
  a.ctx.fetch=async(url,opt)=>{
    if(new URL(url).pathname.split('/').pop()===rpc && ++chamadas===1){
      return new Promise(resolve=>{liberar=resolve;});
    }
    return original(url,opt);
  };
  return {
    total:()=>chamadas,
    responder:r=>{assert.equal(typeof liberar,'function','a primeira leitura precisa estar pendente');liberar(r);}
  };
}

test('reconexão busca o preço novo sem esperar o resumo antigo e ignora o 200 atrasado',async()=>{
  const a=ambiente();await a.drenar();
  const antes=resumo('ALFA',209184);
  const leitura=suspenderUmaLeitura(a,'corretor_resumo');
  const pendente=a.carregar('auto');
  assert.equal(leitura.total(),1);
  await a.evento('offline');
  a.preco=220000;
  await a.evento('online');
  const novas=leitura.total()-1, precoAntesDaRespostaAntiga=a.S.byId.get(P).preco;
  leitura.responder(resposta(antes));
  await pendente;await a.drenar();
  assert.equal(novas,1,'a reconexão deve iniciar um resumo novo mesmo com o anterior pendente');
  assert.equal(precoAntesDaRespostaAntiga,220000);
  assert.equal(a.S.byId.get(P).preco,220000);
  const salvo=JSON.parse(a.ls.getItem(cache)).r;
  assert.equal(salvo.p[0][salvo.campos_p.indexOf('preco')],220000);
  assert.match(a.nos['imv-res'].innerHTML,/220\.000/);
  assert.equal(a.faixaOffline(),'');
});

test('reconexão substitui consulta de unidades pendente e ignora o 503 antigo',async()=>{
  const a=ambiente();await a.drenar();
  const leitura=suspenderUmaLeitura(a,'corretor_unidades');
  const pendente=a.carregarUnidades(true);
  assert.equal(leitura.total(),1);
  await a.evento('offline');
  await a.evento('online');
  const novas=leitura.total()-1;
  leitura.responder(resposta({},503));
  await pendente;await a.drenar();
  assert.equal(novas,1,'o novo índice deve ser pedido antes de terminar a leitura antiga');
  assert.equal(a.S.Uerro,false);
  assert.equal(a.S.U.get(P)[0].n,'101');
  assert.equal(a.faixaOffline(),'');
  assert.match(a.nos['imv-sub'].textContent,/ao vivo/i);
});

test('reconexão só indica ao vivo após confirmar o novo índice de unidades',async()=>{
  const a=ambiente({largo:true});await a.drenar();
  const leitura=suspenderUmaLeitura(a,'corretor_unidades');
  await a.evento('offline');
  await a.evento('online');
  assert.equal(leitura.total(),1);
  const subtitulo=a.nos['imv-sub'].textContent, lateral=a.nos['lat-vivo'].innerHTML;
  const faixa=a.faixaOffline();
  leitura.responder(resposta({u:{[P]:'202|2|32|2|209184||HIS2|0|1'},versao:'v2'}));
  await a.drenar();
  assert.doesNotMatch(subtitulo,/ao vivo/i);
  assert.doesNotMatch(lateral,/>Ao vivo/i);
  assert.match(subtitulo+' '+faixa,/última consulta|atualizando|consultando|sincronizando|conferindo|sem atualização/i);
  assert.equal(a.S.U.get(P)[0].n,'202');
  assert.equal(a.faixaOffline(),'');
  assert.match(a.nos['imv-sub'].textContent,/ao vivo/i);
  assert.match(a.nos['lat-vivo'].innerHTML,/>Ao vivo/i);
});

for(const destino of ['link','PDF']){
  test('fluxo personalizado no '+destino+' exige revisão de uma data já vencida e aceita prazos relativos',async()=>{
    const st=ambiente();await st.drenar();
    const {p,det,a}=exemplo(), {dados,documento}=st.ctx.pdfTeste;
    const o=dados(p,det,null,a[0]);
    o.precos.push({k:'pers',label:'Fluxo personalizado'});
    const emitir=quando=>{
      o.personalizado={alvo:210000,linhas:[
        {nome:'Ato',q:1,valor:10000,quando:'no fechamento'},
        {nome:'Reforço',q:2,valor:100000,quando}
      ]};
      if(destino==='link'){
        try{return {texto:st.valoresPers(o.personalizado).linhas[1].s};}
        catch(e){if(!e.fluxo)throw e;return {erro:e.message};}
      }
      const {h,erro}=documento(o,{modo:'pers'});return {texto:h,erro};
    };
    for(const quando of ['na entrega das chaves','a partir de jan/2099','15/01/2099','2099-01']){
      const r=emitir(quando);assert.ok(!r.erro,r.erro);assert.ok(r.texto.includes(quando),quando);
    }
    for(const quando of ['a partir de jan/2020','em jan/2020','01/02/2020','2020-01']){
      const r=emitir(quando);assert.match(r.erro||'',/venc|data|prazo/i,quando);assert.ok(!r.texto,quando);
    }
  });
}

test('datas de calendário respeitam o dia, o mês sem dia e o ano bissexto',async()=>{
  const s=ambiente();await s.drenar();
  const hoje='2028-03-15';
  for(const d of ['15/03/2028','03/2028','2028-03','em março de 2028','a partir do mês 3','na entrega das chaves','20 de março de 2028','a partir de abr/2028'])
    assert.equal(s.erroDataPers(d,hoje),'',d);
  for(const d of ['29/02/2028','14/03/2028','2028-03-14','em 14 de março de 2028','fev/2028','em 2028-02','a partir de 2028-03-14','a partir de janeiro de 2028','02/2028 a 12/2029'])
    assert.match(s.erroDataPers(d,hoje),/Vencimento passado/,d);
  for(const d of ['31/04/2028','29/02/2029','00/02/2028','2028-13'])
    assert.match(s.erroDataPers(d,hoje),/inválida/,d);
});
test('editor mantém o dia da primeira mensal herdada da tabela',async()=>{
  const st=ambiente();await st.drenar();
  const {det,a,cols}=exemplo();cols[1].d='2032-01-12';
  assert.equal(st.linhasDaTabela(det,a,'pp').ls[1].quando,'a partir de 12/01/2032');
});

test('Parque Náia separa plantas da galeria da proposta sem planta comprovada',async()=>{
  const st=ambiente();await st.drenar();
  const {det,a}=exemplo(),pl=st.ctx.FortalPlantas;
  det.id=det.dados.id=P;det.info=pl.complementar(P,{plantas:[]},true);
  a[0]='A-4';a[4]='T';a[5]=3;det.dados.grade.rotulos_colunas=['01','02','03','04'];
  assert.equal(det.info.plantas.length,3);
  assert.ok(det.info.plantas.every(x=>x.galeria&&x.ilustrativa));
  assert.equal(st.plantasEnvio(det,null,a).length,0);
  assert.equal(pl.complementar(P,{plantas:[]},false).plantas.length,0);
});
test('uma consulta de ficha anterior à perda da rede não sobrescreve a nova',async()=>{
  const st=ambiente();await st.drenar();
  const {det}=exemplo();
  const leitura=suspenderUmaLeitura(st,'corretor_projeto');
  const antiga=assert.rejects(st.detalhe(det.id,true),/leitura_superada/);
  await st.evento('offline');await st.evento('online');
  st.ctx.fetch=async()=>resposta(det);
  const atual=await st.detalhe(det.id,true);
  leitura.responder(resposta({...det,info:{}}));
  await antiga;await st.drenar();
  assert.equal(st.S.det.get(det.id).v,atual);
});
test('após a reconexão, erro no novo índice mantém a data da última consulta',async()=>{
  const st=ambiente();await st.drenar();
  const em=st.S.Uem;await st.evento('offline');st.estado='sem unidades';await st.evento('online');
  assert.equal(st.S.Uem,em);assert.ok(st.S.Uerro);
  assert.match(st.faixaOffline(),/Unidades consultadas em/);
  assert.doesNotMatch(st.nos['imv-sub'].textContent,/ao vivo/);
  st.estado=null;await st.carregar('auto');await st.drenar();
  assert.equal(st.faixaOffline(),'');
});

test('a mesma revisão vale para proposta, link e comparativo, sem trocar a condição à vista',async()=>{
  const st=ambiente();await st.drenar();
  const {a,det,p,cols}=exemplo();
  det.dados.precos_campos.push({k:'pv',label:'À vista'});a[7].pv=194700;
  const {dados,documento}=st.ctx.pdfTeste, o=dados(p,det,null,'101');
  for(const [data,valor,motivo] of [['2032-02-30',10000,/inválida/],['2020-01',10000,/vencimentos/],['2032-02',10000.03,/diverge/]]){
    cols[1].d=data;a[7].fs[1]=valor;
    const fx=st.fluxoDe(det,a,'pp');
    assert.equal(fx.bloqueado,true);assert.equal(fx.linhas.length,0);assert.match(fx.aviso,motivo);
    assert.throws(()=>st.valoresTabela(det,a,'pp'),motivo);
    assert.match(documento(o,{modo:'pp'}).erro,motivo);
    assert.match(st.cpFluxo(det,a,'pp').txt,motivo);
    assert.match(st.cpFluxo(det,a,'pv').txt,/À vista · pagamento único/);
    const vista=documento(o,{modo:'pv'}).h;
    assert.match(vista,/6\.000,00 por m²/);assert.doesNotMatch(vista,/160\.000/);
  }
});
test('área ausente ou alterada interrompe a proposta e a conferência de envio',async()=>{
  const st=ambiente();await st.drenar();
  const {a,det,p}=exemplo(), {dados,documento}=st.ctx.pdfTeste, o=dados(p,det,null,'101');
  assert.doesNotThrow(()=>st.conferirMedidas(a,null,{a:32.5},'101'));
  assert.throws(()=>st.conferirMedidas(a,null,{a:32.6},'101'),/mudou de metragem/);
  const anterior=JSON.parse(JSON.stringify(a));
  a[7].a+=.01;
  assert.throws(()=>st.conferirMedidas(a,anterior,null,'101'),/mudou de metragem/);
  for(const area of [0,-10,'invalida',Infinity]){
    a[7].a=area;
    assert.throws(()=>st.conferirMedidas(a,null,null,'101'),/metragem/);
    assert.match(documento(o,{modo:'pp'}).erro,/metragem/);
  }
});
test('a ficha exibe o preço por m² da modalidade ativa e o estado da tabela',async()=>{
  const st=ambiente();await st.drenar();
  const {a,det,p}=exemplo();
  det.dados.precos_campos.push({k:'pv',label:'À vista'});a[7].pv=194700;
  st.S.ui.tabModo[p.id]='pv';
  const html=st.unidadeCorpoHtml(p,det,null,a);
  assert.match(html,/Por m² · À vista/);assert.match(html,/6\.000,00/);assert.match(html,/Data da tabela a confirmar/);
});

test('revenda em conferência separa cálculo interno do preço enviado e impresso',async()=>{
  const st=ambiente();await st.drenar();
  const {a,det,p}=exemplo();
  p.id=det.id=det.dados.id='rev-teste';
  const ex=a[7];delete ex.fs;
  ex.fs_revisao={motivo:'soma',original:['F',10000,2000,164000],preco:210000,soma:214000,entrada:10000,restante:200000};
  const {dados,documento}=st.ctx.pdfTeste;
  const fx=st.fluxoDe(det,a,'pp');
  assert.ok(fx.bloqueado && fx.soPreco);
  assert.equal(fx.total,null);assert.equal(fx.linhas.length,0);
  assert.doesNotMatch(JSON.stringify(fx),/214000|164000|200000/);
  const html=st.unidadeCorpoHtml(p,det,null,a);
  assert.match(html,/Restante a detalhar/);assert.match(html,/200\.000,00/);
  const v=st.valoresTabela(det,a,'pp');
  assert.equal(v.total,210000);assert.equal(v.linhas.length,1);assert.match(v.nota,/Parcelas sob consulta/);
  st.persGravar(p.id,a[0],{alvo:211000,linhas:[{nome:'Ato',q:1,valor:211000}]});
  assert.throws(()=>st.valoresDoEnvio(det,p.id,[a[0]],'pers','pp'),/sob consulta/);
  const o=dados(p,det,null,a[0]);
  assert.ok(!o.personalizado && !o.precos.some(x=>x.k==='pers'));
  const doc=documento(o,{modo:'pp'});
  assert.ok(!doc.erro);assert.match(doc.h,/Parcelas sob consulta/);
  for(const txt of [JSON.stringify(v),doc.h]){
    assert.match(txt,/210\.000/);assert.doesNotMatch(txt,/214\.000|164\.000|200\.000|Conferência interna/);
  }
});
test('revenda sem ato não inventa entrada, bloqueia cópia inconsistente e aceita fluxo novo',async()=>{
  const st=ambiente();await st.drenar();
  const {a,det,p}=exemplo();p.id=det.id=det.dados.id='rev-teste';
  const ex=a[7];delete ex.fs;
  ex.fs_revisao={motivo:'soma',original:['F',null,2000,160000],preco:210000,soma:200000,entrada:null,restante:210000};
  const html=st.unidadeCorpoHtml(p,det,null,a);
  assert.match(html,/Total a distribuir/);assert.match(html,/A confirmar/);
  for(const [k,v] of [['preco',209999],['soma',200001],['restante',1],['entrada',1],['original',null]]){
    const anterior=ex.fs_revisao[k];ex.fs_revisao[k]=v;
    assert.throws(()=>st.valoresTabela(det,a,'pp'));
    ex.fs_revisao[k]=anterior;
  }
  ex.fs=['F',10000,2000,160000];
  assert.equal(st.fluxoDe(det,a,'pp').total,210000);
  assert.ok(st.valoresTabela(det,a,'pp').linhas.length>1);
});

// A conversa com o WhatsApp é representada só pelas respostas simuladas do servidor.
// Nenhum teste abre o link. O telefone e o código abaixo são fictícios.
const telGenio='5511900000000', codGenio='A1B2C3', consultaGenio='-app-353';
const acaoRetomar=/wa\.me\/5511900000000\?text=Retomar%20hoje|data-acao="en-gretomar"/;
async function ambienteGenio(op={}){
  const st=ambiente({ls:op.ls});await st.drenar();
  st.ctx.location.hash='#/enviadas';
  const box=st.nos['en-genio']={isConnected:true,innerHTML:'',querySelector:()=>null};
  const agora=new Date().toISOString(), expira_em=new Date(Date.now()+15*60000).toISOString();
  const srv={
    resumo:op.falhaInicial||{ok:true,agora,confirmado_em:null,expira_em:null,whats:telGenio,...op.resumo},
    criar:{ok:true,codigo:codGenio,expira_em},
    status:{ok:true,agora,usado:false,expirado:false,movidos:0,confirmado_em:null,expira_em},
    confirmar(){this.status={...this.status,usado:true,confirmado_em:agora};},
    pedidos:[],gravouCodigo:false
  };
  for(const arm of [st.ls,st.ctx.sessionStorage]){
    const gravar=arm.setItem;
    arm.setItem=(k,v)=>{if((k+String(v)).includes(codGenio))srv.gravouCodigo=true;gravar(k,v);};
  }
  const fetchSimulado=st.ctx.fetch;
  st.ctx.fetch=async(url,opt)=>{
    const fn=new URL(url).pathname.split('/').pop();
    if(fn!=='vinculo_status'&&fn!=='vinculo_criar')return fetchSimulado(url,opt);
    const args=JSON.parse(opt.body);
    srv.pedidos.push({fn,...args});
    const r=fn==='vinculo_criar'?srv.criar:args.p_vinculo===consultaGenio?srv.resumo:srv.status;
    return typeof r==='number'?resposta({},r):resposta(r);
  };
  const gerar=()=>st.ACOES_X['en-genio']({}), verificar=()=>st.ACOES_X['en-gverificar']({});
  await st.genio35.abrir();await st.drenar();
  return {st,srv,gerar,verificar,html:()=>box.innerHTML};
}

test('Gênio consulta o servidor, prepara o WhatsApp e só exibe o vínculo após a confirmação',async()=>{
  const {st,srv,gerar,verificar,html}=await ambienteGenio();
  assert.deepEqual(srv.pedidos.map(p=>p.p_vinculo),[consultaGenio]);
  assert.match(html(),/data-acao="en-genio"/);
  assert.equal(st.genio35.numero(),telGenio);
  await gerar();
  assert.match(html(),/wa\.me\/5511900000000\?text=ligar%20app%20A1B2C3/);
  assert.match(html(),/data-acao="en-gverificar"/);
  assert.equal(srv.gravouCodigo,false);
  srv.confirmar();await verificar();await st.drenar();
  assert.deepEqual(srv.pedidos.map(p=>p.p_vinculo||p.fn),[consultaGenio,'vinculo_criar',codGenio]);
  assert.ok(srv.pedidos.every(p=>p.p_codigo==='ALFA'&&p.p_dono===st.ls.getItem('espelhos-dono')));
  assert.match(html(),/confirmado/i);assert.match(html(),acaoRetomar);
  assert.doesNotMatch(html(),/A1B2C3/);assert.equal(srv.gravouCodigo,false);
  assert.equal(st.genio35.numero(),telGenio);
});

test('Gênio sem número oferece cópia do comando e não abre uma conversa genérica',async()=>{
  const {st,gerar,html}=await ambienteGenio({resumo:{whats:null}});
  await gerar();
  assert.doesNotMatch(html(),/wa\.me|whatsapp:\/\//i);
  assert.match(html(),/data-acao="en-gcopiar"/);
  let copiado='';st.ctx.navigator.clipboard={writeText:async t=>{copiado=t;}};
  await st.ACOES_X['en-gcopiar']({});
  assert.equal(copiado,'ligar app '+codGenio);
});

test('Gênio ignora a marca de vínculo local quando o servidor não confirma',async()=>{
  const ls=memoria();ls.setItem('espelhos-genio','1');
  const {html}=await ambienteGenio({ls});
  assert.match(html(),/data-acao="en-genio"/);
  assert.match(html(),/Sem confirmação recente/);
  assert.doesNotMatch(html(),/Vínculo registrado neste aparelho|Vínculo confirmado/i);
  assert.doesNotMatch(html(),acaoRetomar);
});

test('Gênio refaz a consulta após HTTP 503 sem criar um código para quem já confirmou',async()=>{
  const {st,srv,html}=await ambienteGenio({falhaInicial:503});
  assert.doesNotMatch(html(),acaoRetomar);
  assert.match(html(),/Tentar novamente/);
  const agora=new Date().toISOString();
  srv.resumo={ok:true,agora,confirmado_em:agora,expira_em:null,whats:telGenio};
  await st.genio35.conferir();
  assert.match(html(),/confirmado/i);assert.match(html(),acaoRetomar);
  assert.deepEqual(srv.pedidos.map(p=>p.p_vinculo),[consultaGenio,consultaGenio]);
});

test('Gênio mantém o código durante falhas e rejeita confirmações malformadas',async()=>{
  const {st,srv,gerar,html}=await ambienteGenio();
  await gerar();const pendente=srv.status;
  for(const r of [503,{...pendente,usado:'false'},{...pendente,usado:true,expirado:true,confirmado_em:pendente.agora},
    {...pendente,usado:true,confirmado_em:null},{...pendente,ok:null,usado:true,confirmado_em:pendente.agora}]){
    srv.status=r;await st.genio35.conferir();
    assert.match(html(),/A1B2C3/);
    assert.match(html(),/Não foi possível confirmar/);
    assert.doesNotMatch(html(),acaoRetomar);
  }
  srv.status=pendente;srv.confirmar();await st.genio35.conferir();
  assert.match(html(),acaoRetomar);
  assert.equal(srv.pedidos.filter(p=>p.fn==='vinculo_criar').length,1);
});

test('Gênio descarta código vencido e permite gerar outro sem confirmar vínculo',async()=>{
  const {st,srv,gerar,html}=await ambienteGenio();
  await gerar();
  srv.status={...srv.status,usado:false,expirado:true,expira_em:new Date(Date.now()-1000).toISOString()};
  await st.genio35.conferir();
  assert.match(html(),/venceu|expirou/i);
  assert.doesNotMatch(html(),/A1B2C3/);assert.doesNotMatch(html(),acaoRetomar);
  assert.match(html(),/data-acao="en-genio"/);
});

test('Gênio remove o código recusado pelo servidor mesmo se vier usado na resposta',async()=>{
  const {st,srv,gerar,html}=await ambienteGenio();await gerar();
  srv.confirmar();srv.status.ok=false;await st.genio35.conferir();
  assert.match(html(),/Código indisponível/);
  assert.doesNotMatch(html(),/A1B2C3/);assert.doesNotMatch(html(),acaoRetomar);
});

test('Gênio recupera a confirmação ao reabrir a aba sem armazenar nem emitir outro código',async()=>{
  const a=await ambienteGenio();await a.gerar();
  const b=await ambienteGenio({ls:a.st.ls,resumo:{expira_em:a.srv.criar.expira_em}});
  assert.match(b.html(),/Já enviei/i);assert.doesNotMatch(b.html(),/A1B2C3/);
  b.srv.resumo.confirmado_em=b.srv.resumo.agora;b.srv.resumo.expira_em=null;
  await b.verificar();await b.st.drenar();
  assert.deepEqual(b.srv.pedidos.map(p=>p.p_vinculo),[consultaGenio,consultaGenio]);
  assert.match(b.html(),/confirmado/i);assert.match(b.html(),acaoRetomar);
});

test('Gênio evita gerar dois códigos se houver toques simultâneos',async()=>{
  const {st,srv,gerar,html}=await ambienteGenio();
  const espera=suspenderUmaLeitura(st,'vinculo_criar');
  const p=gerar(),q=gerar();await descanse();
  assert.equal(espera.total(),1);espera.responder(resposta(srv.criar));
  await Promise.all([p,q]);assert.match(html(),/A1B2C3/);
});

for(const fn of ['vinculo_criar','vinculo_status']){
  test('Gênio ignora resposta de '+fn+' após sair e entrar em outra sessão',async()=>{
    const {st,srv,gerar}=await ambienteGenio();
    if(fn==='vinculo_status'){await gerar();srv.confirmar();}
    const espera=suspenderUmaLeitura(st,fn);
    const anterior=fn==='vinculo_criar'?gerar():st.genio35.conferir();
    await descanse();assert.equal(espera.total(),1);
    st.ctx.location.hash='#/imoveis';st.sair('');await st.entrar('BETA');
    espera.responder(resposta(fn==='vinculo_criar'?srv.criar:srv.status));
    await anterior;await st.drenar();
    assert.equal(st.S.cod,'BETA');assert.doesNotMatch(st.genio35.html(),/A1B2C3|Vínculo confirmado/);
    assert.doesNotMatch(st.genio35.html(),acaoRetomar);assert.equal(st.genio35.numero(),'');
  });
}

test('Gênio confere o código pendente ao voltar do WhatsApp',async()=>{
  const {st,srv,gerar,html}=await ambienteGenio();
  await gerar();await st.visibilidade('hidden');srv.confirmar();
  await st.visibilidade('visible');
  assert.match(html(),acaoRetomar);
  assert.equal(srv.pedidos.filter(p=>p.p_vinculo===codGenio).length,1);
});
