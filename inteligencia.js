/* Inteligência comercial · grupos anônimos, sem soma entre coortes sobrepostas. */
'use strict';
(function(root){
  const motivos={entrada:'Entrada',mensal:'Mensal',reforco:'Reforços',chaves:'Chaves',financiamento:'Financiamento',preco:'Preço total',prazo:'Prazo',outro:'Outro'};
  const abordagens={fluxo:'Fluxo de pagamento',comparativo:'Comparativo',visita:'Visita',rentabilidade:'Rentabilidade',desconto:'Desconto',outra:'Outra'};
  const ordens={clientes:'Mais clientes',avancos:'Maior taxa de avanço',vendas:'Maior taxa de venda'};
  const situacoes={disponivel:'Disponível',vendida:'Vendida',reservada:'Reservada',processo_final:'Em fechamento',revisao:'Em revisão'};
  const movimentos={baixou:'Baixou de preço',subiu:'Subiu de preço',voltou:'Voltou ao estoque',indisponivel:'Indisponível',revisao:'Em revisão'};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=v=>v.toLocaleString('pt-BR');
  const data=iso=>new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
  const percentual=(n,total)=>(100*n/total).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
  function conferir(r){
    if(r?.ok!==true||r.erro||!Array.isArray(r.grupos)||!Number.isFinite(Date.parse(r.agora)))throw Error('leitura');
    const vistas=new Set();
    return r.grupos.map(x=>{
      const {motivo,abordagem,clientes,avancos,vendas}=x||{};
      const chave=motivo+'|'+abordagem;
      if(typeof motivo!=='string'||typeof abordagem!=='string'||!Object.hasOwn(motivos,motivo)||!Object.hasOwn(abordagens,abordagem)||vistas.has(chave)||
        ![clientes,avancos,vendas].every(Number.isSafeInteger)||clientes<5||vendas<0||vendas>avancos||avancos>clientes)throw Error('grupo');
      vistas.add(chave);
      return {motivo,abordagem,clientes,avancos,vendas};
    });
  }
  function filtrar(grupos,f){
    const peso=x=>f.ordem==='avancos'||f.ordem==='vendas'?x[f.ordem]/x.clientes:x.clientes;
    return grupos.filter(x=>(!f.motivo||x.motivo===f.motivo)&&(!f.abordagem||x.abordagem===f.abordagem))
      .sort((a,b)=>peso(b)-peso(a)||b.clientes-a.clientes||motivos[a.motivo].localeCompare(motivos[b.motivo],'pt-BR')||
        abordagens[a.abordagem].localeCompare(abordagens[b.abordagem],'pt-BR'));
  }
  function botao(k,txt){
    return '<button type="button" class="btn btn-peq" data-int="'+k+'">'+txt+'</button>';
  }
  function filtro(k,nome,opcoes,f,todos){
    const opcao=(v,t)=>'<option value="'+esc(v)+'"'+(v===f[k]?' selected':'')+'>'+esc(t)+'</option>';
    return '<label>'+nome+'<select name="'+k+'">'+(todos?opcao('',todos):'')+
      Object.entries(opcoes).map(([v,t])=>opcao(v,t)).join('')+'</select></label>';
  }
  function indicador(titulo,n,clientes,classe){
    return '<div class="in-metrica '+classe+'"><span>'+titulo+'</span><div><b>'+percentual(n,clientes)+'</b><span>'+num(n)+' de '+num(clientes)+
      '</span></div><meter aria-hidden="true" value="'+n+'" min="0" max="'+clientes+'"></meter></div>';
  }
  function resultados(grupos){
    if(!grupos.length)return '<p class="in-vazio" role="status">Nenhum grupo disponível para essa combinação. Tente ampliar os filtros.</p>';
    return '<p class="in-sub" role="status">'+grupos.length+(grupos.length===1?' grupo disponível':' grupos disponíveis')+'</p>'+
      '<ul class="in-grupos">'+grupos.map(x=>'<li><div class="in-identidade"><span>'+motivos[x.motivo]+'</span><strong>'+abordagens[x.abordagem]+'</strong>'+
        '<small>'+num(x.clientes)+' clientes distintos</small></div>'+
        indicador('Avanços',x.avancos,x.clientes,'in-avancos')+indicador('Vendas declaradas',x.vendas,x.clientes,'in-vendas')+'</li>').join('')+'</ul>';
  }
  function aprendizado(grupos,f,agora){
    return '<div class="in-linha"><div><span class="in-selo">Últimos 90 dias · Equipe</span><h2 class="t-2">Resultados por abordagem</h2></div>'+botao('atualizar','Atualizar')+'</div>'+
      '<p class="in-sub">Atualizado em '+data(agora)+' · Horário de Brasília</p>'+
      '<p>Compare o que aconteceu com clientes que relataram o mesmo impedimento. Cada linha considera os clientes distintos daquele grupo.</p>'+
      '<div class="in-nota">Avanço significa visita, proposta ou venda. As vendas foram declaradas pelos corretores no Espelhos e também contam como avanços.</div>'+
      (grupos.length?'<div class="in-filtros">'+filtro('motivo','Impedimento',motivos,f,'Todos os impedimentos')+
        filtro('abordagem','Abordagem',abordagens,f,'Todas as abordagens')+filtro('ordem','Ordenar por',ordens,f)+'</div>':'')+
      '<div class="in-linha"><p class="in-sub in-base">Só aparecem grupos com pelo menos cinco clientes. Um cliente pode aparecer em várias linhas. Evite somá-las.</p>'+
      (grupos.length?botao('limpar','Limpar filtros'):'')+'</div>'+
      '<p class="in-sub">As taxas mostram o que a equipe registrou. Outros fatores podem explicar as diferenças entre abordagens.</p>'+
      (grupos.length?'<div id="in-resultados">'+resultados(filtrar(grupos,f))+'</div>':
        '<p class="in-vazio" role="status">Ainda não há grupos com base suficiente neste período.</p>');
  }
  function conferirEstoque(r){
    if(r?.ok!==true||r.erro||!Array.isArray(r.unidades)||!Number.isFinite(Date.parse(r.agora)))throw Error('estoque');
    const vistas=new Set(),precoValido=v=>Number.isFinite(v)&&v>0&&Number.isSafeInteger(Math.round(v*100));
    return r.unidades.map(x=>{
      const {ref,projeto,modo,unidade,anterior,preco,status,voltou,desde,alteracao}=x||{};
      const chave=ref+'|'+unidade;
      if(typeof ref!=='string'||!/^[A-F0-9]{8}$/.test(ref)||typeof projeto!=='string'||!projeto.trim()||
        !['pp','pa'].includes(modo)||typeof unidade!=='string'||!unidade.trim()||!Object.hasOwn(situacoes,status)||
        typeof voltou!=='boolean'||!Number.isFinite(Date.parse(desde))||alteracao!=null&&!Number.isFinite(Date.parse(alteracao))||
        anterior!=null&&!precoValido(anterior)||preco!=null&&!precoValido(preco)||vistas.has(chave))throw Error('unidade');
      vistas.add(chave);
      const disponivel=status==='disponivel'&&preco!=null;
      const delta=disponivel&&anterior!=null?(Math.round(preco*100)-Math.round(anterior*100))/100:null;
      const tags=[];
      if(disponivel){
        if(voltou)tags.push('voltou');
        if(delta)tags.push(delta>0?'subiu':'baixou');
      }else tags.push(status==='revisao'||status==='disponivel'?'revisao':'indisponivel');
      return {ref,projeto,modo,unidade,anterior,preco:disponivel?preco:null,status:tags.includes('revisao')?'revisao':status,
        desde,alteracao,delta,tags};
    }).sort((a,b)=>Number(!!b.tags.length)-Number(!!a.tags.length)||Date.parse(b.alteracao||b.desde)-Date.parse(a.alteracao||a.desde));
  }
  const filtrarEstoque=(unidades,f)=>unidades.filter(x=>(!f.projeto||x.projeto===f.projeto)&&(!f.movimento||x.tags.includes(f.movimento)));
  function linhasEstoque(unidades,limite,nome,reais){
    if(!unidades.length)return '<p class="in-vazio" role="status">Nenhuma opção com esses filtros.</p>';
    return '<p class="in-sub" role="status">'+num(unidades.length)+(unidades.length===1?' opção acompanhada':' opções acompanhadas')+'</p>'+
      '<ul class="in-grupos in-unidades">'+unidades.slice(0,limite).map(x=>{
        const disponivel=x.status==='disponivel';
        const variacao=x.delta===0?'Preço mantido':x.delta==null?'Sem preço anterior':(x.delta<0?'Baixou ':'Subiu ')+reais(Math.abs(x.delta));
        return '<li><div class="in-identidade"><span>'+esc(nome(x.projeto))+'</span><strong>Unidade '+esc(x.unidade)+'</strong>'+
          '<small>'+(x.modo==='pp'?'Parcelado':'Associativo')+' · Demanda '+esc(x.ref)+'</small></div>'+
          '<div><strong>'+situacoes[x.status]+'</strong>'+(x.tags.includes('voltou')?'<span class="in-volta">Voltou ao estoque</span>':'')+
          (disponivel?'<p>'+reais(x.preco)+' · '+variacao+'</p>':'')+
          '<div class="in-sub">Referência em '+data(x.desde)+' · '+(x.anterior==null?'Sem preço':reais(x.anterior))+'</div>'+
          (x.alteracao?'<div class="in-sub">Situação alterada em '+data(x.alteracao)+'</div>':'')+'</div>'+
          (disponivel?'<a class="btn btn-peq" href="#/demanda?comparar='+x.ref+'">Comparar fluxo</a>':'<span class="in-sub">Rever as opções com o cliente</span>')+
          '</li>';
      }).join('')+'</ul>'+(unidades.length>limite?botao('mais-estoque','Mostrar mais opções'):'');
  }
  function estoque(s,nome,reais){
    const projetos=Object.fromEntries([...new Set(s.unidades.map(x=>x.projeto))].map(id=>[id,nome(id)]).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')));
    return '<section class="in-bloco"><div class="in-linha"><h2 class="t-2">Estoque da minha carteira</h2>'+botao('atualizar-estoque','Atualizar estoque')+'</div>'+
      '<p class="in-sub">Consulta em '+data(s.estoqueEm)+' · Horário de Brasília</p>'+
      '<p>Compare a tabela atual com a referência salva ao confirmar a demanda ou ao iniciar o acompanhamento. Uma unidade pode aparecer em mais de uma demanda.</p>'+
      '<p class="in-sub">“Voltou ao estoque” indica que a última mudança de situação desde a confirmação foi para disponível. O acompanhamento não reserva unidades.</p>'+
      (s.unidades.length?'<div class="in-filtros in-filtros-estoque">'+filtro('projeto','Empreendimento',projetos,s.estoqueFiltro,'Todos os empreendimentos')+
        filtro('movimento','Mudança',movimentos,s.estoqueFiltro,'Todas as opções')+'</div><div id="in-lista-estoque">'+
        linhasEstoque(filtrarEstoque(s.unidades,s.estoqueFiltro),s.limite,nome,reais)+'</div>':
        '<p class="in-vazio" role="status">Sem unidades de demandas confirmadas para acompanhar.</p>')+'</section>';
  }
  const agoraCampos={clientes:'Clientes distintos',demandas:'Demandas ativas',retornos:'Retornos devidos'};
  const periodoCampos={propostas:'Propostas geradas',respostas:'Respostas recebidas',visitas:'Visitas declaradas',vendas:'Vendas declaradas'};
  const perguntas={projetos:'Onde está a demanda?',motivos:'O que impede o avanço?',retornos:'Quais retornos vencem?',propostas:'Como estão as propostas?',vendas:'Visitas e vendas'};
  function conferirExecutivo(r){
    if(r?.ok!==true||r.erro||!Array.isArray(r.projetos)||!Array.isArray(r.motivos)||!Number.isFinite(Date.parse(r.agora)))throw Error('gestao');
    const valor=n=>Number.isSafeInteger(n)&&n>=0;
    const out={agora:r.agora};
    for(const k of Object.keys({...agoraCampos,...periodoCampos})){
      if(!valor(r[k]))throw Error('indicador');
      out[k]=r[k];
    }
    if(r.clientes>r.demandas||r.retornos>r.demandas)throw Error('contagens');
    for(const k of ['projeto','motivo']){
      const vistos=new Set();
      out[k+'s']=r[k+'s'].map(x=>{
        const id=x?.[k];
        if(typeof id!=='string'||!id.trim()||vistos.has(id)||!valor(x.clientes)||x.clientes>r.clientes||
          (k==='projeto'?(!valor(x.demandas)||x.demandas<x.clientes||x.demandas>r.demandas):!Object.hasOwn(motivos,id)))throw Error('grupo');
        vistos.add(id);
        return k==='projeto'?{projeto:id,clientes:x.clientes,demandas:x.demandas}:{motivo:id,clientes:x.clientes};
      }).sort((a,b)=>b.clientes-a.clientes);
    }
    return out;
  }
  function tema(frase){
    const q=String(frase).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if(/\b(corretor\w*|telefone\w*|nome\w*|contato\w*|cpf|quem|ontem|amanha|semana|mes|ano|\d+)\b/.test(q))return '';
    if(/retorno|pendente|atrasad/.test(q))return 'retornos';
    if(/motivo|imped|obstaculo|objec|barreira|trava/.test(q))return 'motivos';
    if(/propost|respost|link/.test(q))return 'propostas';
    if(/vend|visit/.test(q))return 'vendas';
    if(/projeto|empreendimento|onde/.test(q))return 'projetos';
    if(/carteira|cliente|demanda|resumo/.test(q))return 'resumo';
    return '';
  }
  function respostaGestao(r,tipo,nome){
    if(tipo==='retornos')return 'Retornos devidos hoje ou em atraso na carteira ativa · '+num(r.retornos)+'.';
    if(tipo==='propostas')return 'Nos últimos 30 dias, a equipe gerou '+num(r.propostas)+' propostas. Respostas recebidas no período · '+num(r.respostas)+'. As respostas podem se referir a propostas anteriores.';
    if(tipo==='vendas')return 'Registros dos corretores nos últimos 30 dias · '+num(r.visitas)+' visitas e '+num(r.vendas)+' vendas declaradas no Espelhos.';
    if(tipo==='resumo')return 'A carteira tem '+num(r.clientes)+' clientes distintos e '+num(r.demandas)+' demandas ativas. Retornos para hoje ou em atraso · '+num(r.retornos)+'.';
    if(tipo==='projetos'||tipo==='motivos'){
      const lista=r[tipo],projeto=tipo==='projetos';
      if(!lista.length)return 'Nenhum grupo ativo disponível para esta consulta.';
      return '<strong>'+(projeto?'Clientes por empreendimento':'Clientes por impedimento')+'</strong><ol>'+
        lista.map(x=>'<li>'+esc(projeto?nome(x.projeto):motivos[x.motivo])+' · '+num(x.clientes)+(x.clientes===1?' cliente':' clientes')+
          (projeto?' · '+num(x.demandas)+(x.demandas===1?' demanda':' demandas'):'')+'</li>').join('')+'</ol>'+
        'Um cliente pode aparecer em mais de um grupo. Evite somar os grupos.';
    }
    return 'Posso consultar os totais da carteira atual e os indicadores dos últimos 30 dias. Escolha uma das perguntas acima.';
  }
  function gestao(r,nome,tipo){
    const cards=campos=>'<dl class="in-contagens">'+Object.entries(campos).map(([k,v])=>'<div><dt>'+v+'</dt><dd>'+num(r[k])+'</dd></div>').join('')+'</dl>';
    return '<section class="in-bloco"><div class="in-linha"><div><span class="in-selo">Gestão · Equipe</span><h2 class="t-2">Resumo executivo</h2></div>'+
      botao('atualizar-gestao','Atualizar gestão')+'</div><p class="in-sub">Consulta em '+data(r.agora)+' · Horário de Brasília</p>'+
      '<h3 class="t-3">Carteira confirmada agora</h3>'+cards(agoraCampos)+
      '<p class="in-sub">Retornos devidos incluem os de hoje e os que estão em atraso.</p>'+
      '<h3 class="t-3">Últimos 30 dias</h3>'+cards(periodoCampos)+
      '<p class="in-sub">Visitas e vendas são declarações dos corretores no Espelhos. A confirmação no CRM é uma etapa separada.</p>'+
      '<h3 class="t-3">Perguntas rápidas</h3><div class="in-atalhos">'+Object.entries(perguntas).map(([k,v])=>botao('pergunta-'+k,v)).join('')+'</div>'+
      '<form id="in-pergunta" autocomplete="off"><label>Consulte um indicador<input name="pergunta" type="text" required maxlength="120" placeholder="Quantos retornos estão pendentes?"></label>'+
      '<button type="submit" class="btn btn-pri btn-peq">Consultar</button></form>'+
      '<p class="in-sub">Use os temas acima, sem dados pessoais. A pergunta fica neste aparelho.</p>'+
      '<div id="in-resposta" tabindex="-1" role="status" class="in-nota">'+respostaGestao(r,tipo,nome)+'</div></section>';
  }
  function instalar(ctx){
    const {S,rpc,dono,pos,BRL2,ehAdmin}=ctx;
    const nome=id=>S.byId.get(id)?.nome||id;
    let estado;
    const padrao=()=>({motivo:'',abordagem:'',ordem:'clientes'});
    const ativo=(s,n=s.leitura)=>estado===s&&s.leitura===n&&s.box.isConnected&&!!s.cod&&s.cod===S.cod&&s.geracao===S.geracao&&s.d===dono()&&s.hash===location.hash;
    function limpar(){
      if(!estado)return;
      estado.box.onclick=estado.box.onchange=estado.box.onsubmit=null;
      estado.box.replaceChildren();
      estado=null;
    }
    async function atualizar(s){
      if(!ativo(s))return;
      const n=++s.leitura;
      s.grupos=[];
      s.painel.innerHTML='<p role="status">Conferindo resultados da equipe…</p>';
      try{
        const r=await rpc('espelhos_aprendizado_37',{p_codigo:s.cod,p_dono:s.d},20000);
        if(!ativo(s,n))return;
        s.grupos=conferir(r);
        s.agora=r.agora;
        s.painel.innerHTML=aprendizado(s.grupos,s.f,s.agora);
      }catch{
        if(ativo(s,n))s.painel.innerHTML='<p role="alert">Não foi possível conferir os resultados da equipe.</p>'+botao('atualizar','Tentar novamente');
      }
    }
    async function atualizarEstoque(s){
      if(!s.estoque||!ativo(s))return;
      const n=++s.leituraEstoque;
      s.unidades=[];
      s.estoque.innerHTML='<p role="status">Conferindo o estoque da sua carteira…</p>';
      try{
        const r=await rpc('espelhos_estoque_37',{p_codigo:s.cod,p_dono:s.d},20000);
        if(!ativo(s)||s.leituraEstoque!==n)return;
        s.unidades=conferirEstoque(r);
        s.estoqueEm=r.agora;
        if(!s.unidades.some(x=>x.projeto===s.estoqueFiltro.projeto))s.estoqueFiltro.projeto='';
        s.estoque.innerHTML=estoque(s,nome,BRL2);
      }catch{
        if(ativo(s)&&s.leituraEstoque===n)s.estoque.innerHTML='<div class="in-bloco"><p role="alert">Estoque da carteira indisponível para conferência.</p>'+botao('atualizar-estoque','Consultar de novo')+'</div>';
      }
    }
    function listarEstoque(s){
      const el=s.estoque.querySelector('#in-lista-estoque');
      if(el)el.innerHTML=linhasEstoque(filtrarEstoque(s.unidades,s.estoqueFiltro),s.limite,nome,BRL2);
    }
    function recolher(s){
      ++s.leituraGestao;
      if(s.gestao)s.gestao.innerHTML='';
      if(s.irGestao)s.irGestao.hidden=true;
    }
    async function atualizarGestao(s,tipo='resumo',responder=false){
      if(!s.gestao||!ativo(s)||document.visibilityState==='hidden')return;
      const n=++s.leituraGestao;
      const vigente=()=>ativo(s)&&s.leituraGestao===n&&document.visibilityState!=='hidden';
      s.gestao.innerHTML='';
      if(s.irGestao)s.irGestao.hidden=true;
      try{
        if(!await ehAdmin(true)||!vigente()||S.admin!==true)return;
        const r=await rpc('espelhos_executivo_37',{p_codigo:s.cod,p_dono:s.d},20000);
        if(!vigente()||S.admin!==true)return;
        const resumo=conferirExecutivo(r);
        s.gestao.innerHTML=gestao(resumo,nome,tipo);
        if(s.irGestao)s.irGestao.hidden=false;
        if(responder==='topo')s.gestao.focus();
        else if(responder)s.gestao.querySelector('#in-resposta')?.focus();
      }catch{
        if(vigente()&&S.admin===true)s.gestao.innerHTML='<div class="in-bloco"><p role="alert">Não foi possível confirmar o acesso ao resumo da gestão.</p>'+botao('atualizar-gestao','Tentar novamente')+'</div>';
      }
    }
    function tela(){
      limpar();
      const hash=location.hash;
      pos.push(()=>{
        const box=document.getElementById('in37');
        if(!box||!S.cod||location.hash!==hash)return;
        const painel=box.querySelector('#in-aprendizado');
        const s=estado={cod:S.cod,geracao:S.geracao,d:dono(),hash,box,painel,f:padrao(),leitura:0,
          estoque:box.querySelector('#in-estoque'),leituraEstoque:0,estoqueFiltro:{projeto:'',movimento:''},limite:12,
          gestao:box.querySelector('#in-gestao'),leituraGestao:0,irGestao:box.querySelector('[data-int="ir-gestao"]')};
        box.onchange=e=>{
          if(!ativo(s))return;
          const {name,value}=e.target;
          if(s.estoque?.contains(e.target)&&Object.hasOwn(s.estoqueFiltro,name)){
            s.estoqueFiltro[name]=value;
            s.limite=12;
            return listarEstoque(s);
          }
          if(!painel.contains(e.target))return;
          if(!Object.hasOwn(s.f,name))return;
          s.f[name]=value;
          const el=painel.querySelector('#in-resultados');
          if(el)el.innerHTML=resultados(filtrar(s.grupos,s.f));
        };
        box.onclick=e=>{
          const acao=e.target.closest('[data-int]')?.dataset.int;
          if(!acao||!ativo(s))return;
          if(acao==='atualizar')return atualizar(s);
          if(acao==='atualizar-estoque')return atualizarEstoque(s);
          if(acao==='mais-estoque'){s.limite+=12;return listarEstoque(s);}
          if(acao==='ir-estoque')return s.estoque.focus();
          if(acao==='ir-gestao')return atualizarGestao(s,'resumo','topo');
          if(acao==='atualizar-gestao')return atualizarGestao(s);
          if(acao.startsWith('pergunta-')&&Object.hasOwn(perguntas,acao.slice(9)))return atualizarGestao(s,acao.slice(9),true);
          if(acao==='limpar'){
            s.f=padrao();
            s.painel.innerHTML=aprendizado(s.grupos,s.f,s.agora);
            s.painel.querySelector('[name="motivo"]')?.focus();
          }
        };
        box.onsubmit=e=>{
          if(e.target.id!=='in-pergunta')return;
          e.preventDefault();
          if(ativo(s))return atualizarGestao(s,tema(e.target.elements.pergunta.value),true);
        };
        atualizar(s);
        atualizarEstoque(s);
        atualizarGestao(s);
      });
      return '<div id="in37"><header class="pg-cab"><div><h1 class="t-1">Inteligência comercial</h1></div>'+
        '<a class="btn btn-peq" href="#/demanda">Espelho da Demanda</a></header><div class="in-atalhos">'+botao('ir-estoque','Estoque da minha carteira')+
        '<button hidden type="button" data-int="ir-gestao" class="btn btn-peq">Resumo executivo</button></div>'+
        '<section id="in-aprendizado" class="in-bloco" aria-label="Resultados por abordagem"></section>'+
        '<div id="in-estoque" tabindex="-1"></div><div id="in-gestao" tabindex="-1"></div></div>';
    }
    root.document?.addEventListener?.('visibilitychange',()=>{
      const s=estado;
      if(!s)return;
      if(!ativo(s))return limpar();
      if(document.visibilityState==='hidden')recolher(s);
      else atualizarGestao(s);
    });
    root.addEventListener?.('hashchange',()=>{if(estado&&estado.hash!==location.hash)limpar();});
    return {limpar,tela};
  }
  const api=Object.freeze({instalar});
  if(typeof module!=='undefined'&&module.exports)module.exports={...api,conferir,filtrar,aprendizado,resultados,conferirEstoque,filtrarEstoque,linhasEstoque,conferirExecutivo,tema,respostaGestao};
  else root.EspelhosInteligencia=api;
})(globalThis);
