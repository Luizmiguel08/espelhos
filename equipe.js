/* Espelhos · funções compartilhadas pelas telas comercial e de gestão. */
'use strict';
(function(root){
  const SETE_DIAS=7*86400000, VALIDADE_RETORNO=15*60000;
  const motivos=['Interesse declarado','Clique no WhatsApp','Reabertura','Abertura única'];
  function fila(d){
    const agora=Date.parse(d?.agora);
    if(d?.erro||d?.ok===false||!Number.isFinite(agora)||!Array.isArray(d?.selecoes)||!Array.isArray(d?.fichas))throw Error('retornos_indisponiveis');
    // Um link só ocupa uma posição, mesmo se a fonte devolver o mesmo registro duas vezes.
    // O acesso mais recente vence. Se os horários coincidirem, preservar o sinal mais forte.
    const itens=new Map();
    for(const [tipo,ls] of [['sel',d.selecoes],['fic',d.fichas]])for(const s of ls){
      if(s?.expirado!==false||typeof s.id!=='string'||!s.id.trim()||s.id.length>160)continue;
      const t=Date.parse(s.ultimo_acesso),k=tipo+':'+s.id;
      if(!(t<=agora&&t>=agora-SETE_DIAS))continue;
      const prioridade=+s.interesses>0?0:+s.vistos?.whatsapp>0?1:+s.aberturas>1?2:3;
      const anterior=itens.get(k);
      if(anterior&&(anterior.t>t||anterior.t===t&&anterior.prioridade<=prioridade))continue;
      itens.set(k,{k,t,tipo,s,prioridade,motivo:motivos[prioridade]});
    }
    return [...itens.values()].sort((a,b)=>a.prioridade-b.prioridade||b.t-a.t||a.s.id.localeCompare(b.s.id));
  }
  // Apenas a tela de gestão, após as duas verificações de acesso, chama este renderizador.
  // Uma ausência no relatório não equivale a um zero observado.
  function painelConversao(r,periodo,nomes,esc){
    if(![1,7,30,90].includes(periodo)||!r||r.erro||r.ok===false||!Array.isArray(r.itens))throw Error('conversao_indisponivel');
    const campos=['agendadas','crm','visitas','propostas','vendas','baixas'];
    const valor=v=>{
      if(v==null)return null;
      if(typeof v==='string'&&/^\d+$/.test(v))v=Number(v);
      if(!Number.isSafeInteger(v)||v<0)throw Error('contagem_invalida');
      return v;
    };
    const num=n=>n==null?'—':n.toLocaleString('pt-BR');
    const taxa=(n,d)=>n!=null&&d>0&&n<=d?(100*n/d).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—';
    const tot={};
    for(const k of ['total','nao_identificados','crm','visitas','propostas','vendas','presenca_venda','links','abertos','reabertos'])tot[k]=valor(r[k]);
    const ids=new Set(),projetos=[];
    for(const x of r.itens){
      if(typeof x?.id!=='string'||!x.id.trim()||ids.has(x.id))throw Error('projeto_invalido');
      ids.add(x.id);
      const linha={nome:nomes.get(x.id)||x.id};
      for(const k of campos)linha[k]=valor(x[k]);
      projetos.push(linha);
    }
    const soma=k=>projetos.length&&projetos.every(x=>x[k]!=null)?projetos.reduce((s,x)=>s+x[k],0):null;
    const registros=projetos.filter(x=>campos.some(k=>x[k]>0))
      .sort((a,b)=>b.vendas-a.vendas||b.visitas-a.visitas||b.agendadas-a.agendadas||b.baixas-a.baixas||a.nome.localeCompare(b.nome,'pt-BR'));
    const avisos=[],identificados=soma('agendadas');
    if(tot.nao_identificados!=null&&tot.total!=null&&(tot.nao_identificados>tot.total||
      identificados!=null&&identificados+tot.nao_identificados!==tot.total))
      avisos.push('Os agendamentos por projeto e os sem identificação não fecham com o total. Confira o CRM.');
    const foraDaBase=tot.presenca_venda!=null&&(tot.visitas!=null&&tot.presenca_venda>tot.visitas||tot.vendas!=null&&tot.presenca_venda>tot.vendas);
    if(foraDaBase)avisos.push('As vendas com comparecimento precisam de conferência no CRM.');
    const conversao=foraDaBase?'—':taxa(tot.presenca_venda,tot.visitas);
    const indicadores=[['Agendamentos',num(tot.total)],['Com visita no CRM',num(tot.crm)],['Comparecimentos',num(tot.visitas)],
      ['Propostas',num(tot.propostas)],['Vendas registradas',num(tot.vendas)],['Visita → venda',conversao]];
    const janela=periodo===1?'Hoje':'Últimos '+periodo+' dias';
    const porProjeto=registros.length?'<div class="e35-tabela" role="region" aria-label="Resultados por empreendimento" tabindex="0">'+
      '<table><thead><tr>'+['Projeto','Agend.','CRM','Visitas','Propostas','Vendas registradas','Baixas no espelho'].map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+
      registros.map(x=>'<tr><th scope="row">'+esc(x.nome)+'</th>'+campos.map(k=>'<td>'+num(x[k])+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div>':'<p class="nota">Sem resultados por projeto neste período.</p>';
    const fonte=Date.parse(r.fonte_em),baixas=soma('baixas');
    const semProjeto=tot.nao_identificados===1?'1 agendamento sem projeto confirmado entra apenas nos totais.':
      tot.nao_identificados==null?'Quantidade sem projeto indisponível.':num(tot.nao_identificados)+' agendamentos sem projeto confirmado entram apenas nos totais.';
    return '<div class="e35-cab"><h2 class="t-2">Gênio e CRM</h2><strong>'+janela+'</strong></div>'+
      '<p class="nota">Apenas resultados vinculados aos agendamentos do Gênio criados no período. Horário de São Paulo.</p>'+
      '<div class="g33-kpis">'+indicadores.map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+'</div>'+
      avisos.map(t=>'<p class="aviso fino" role="alert">'+t+'</p>').join('')+
      '<p class="nota">'+(conversao!=='—'?'Vendas com comparecimento registrado em '+num(tot.presenca_venda)+' de '+num(tot.visitas)+(tot.visitas===1?' visita. ':' visitas. '):
        tot.visitas===0?'Sem comparecimentos para calcular a conversão. ':'Sem base confirmada para calcular a conversão. ')+semProjeto+'</p>'+
      '<p><strong>'+num(baixas)+(baixas===1?' baixa':' baixas')+' no espelho</strong> · Movimento do estoque, separado das vendas da Fortal. Pode incluir outras empresas.</p>'+
      '<details><summary>Resultados por projeto</summary>'+porProjeto+'</details>'+
      '<details><summary>Links e critérios da consulta</summary><p class="nota">'+num(tot.links)+' links criados no período · '+num(tot.abertos)+' abertos · '+num(tot.reabertos)+' reabertos.</p>'+
      '<p class="nota">A conversão divide as vendas com comparecimento pelo total de comparecimentos. O traço indica dado indisponível ou taxa sem base de cálculo.</p>'+
      (Number.isFinite(fonte)?'<p class="nota">Último agendamento registrado na base em '+new Date(fonte).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})+'.</p>':'')+
      '</details>';
  }
  function vencida(l,hoje){
    const d=String(l.d||'');
    if(!/^\d{4}-(0[1-9]|1[0-2])(?:-\d\d)?$/.test(d))return false;
    return d<hoje.slice(0,d.length);
  }
  // O índice de busca usa uma casa de área e reais inteiros. O detalhe preserva os centavos.
  function comparar(u,area,ex){
    if(!u)return ['Fora do índice'];
    const delta=(x,y,t)=>x==null||y==null?x!=null||y!=null:Math.abs(+x-y)>t+1e-7;
    const notas=[];
    if(delta(u.a,area,.05))notas.push('Área divergente');
    const p=['pp','pa','pl','p12','p3','pd','pv'].map(k=>ex[k]).find(Number.isFinite);
    if(delta(u.p,p,.5)||delta(u.pv,ex.pv,.5))notas.push('Preço divergente');
    return notas;
  }
  function reconciliar(det,indice,ctx){
    const {areaU,exDe,precosCampos,precoU,fluxoDe,gradeDivergente,emConferencia,hoje}=ctx;
    const porN=new Map(),duplicados=new Set(), nomes=new Set(), linhas=[];
    for(const x of indice){const n=String(x.n);if(porN.has(n))duplicados.add(n);porN.set(n,x);}
    const livres=det.dados.unidades.filter(a=>a[6]==='disponivel');
    for(const a of det.dados.unidades){const n=String(a[0]);if(nomes.has(n))duplicados.add(n);nomes.add(n);}
    let ofertas=0,semFluxo=0,pendentes=0;
    const campos=precosCampos(det);
    for(const a of livres){
      const n=String(a[0]),u=porN.get(n),ex=exDe(a),area=areaU(a);
      porN.delete(n);
      const notas=comparar(u,area,ex);
      if(duplicados.has(n)||gradeDivergente(det,a))notas.push('Identificação ou estoque divergente');
      if(!(area>0)||emConferencia(det,a))notas.push('Conferir metragem');
      let preco=false;
      for(const campo of campos){
        const k=campo.k,v=precoU(a,k),fx=fluxoDe(det,a,k);
        if(!v&&!fx)continue;
        const erros=[];
        if(v){preco=true;ofertas++;}
        if(!v||fx?.bloqueado)erros.push(fx?.aviso||'Preço inválido');
        else if(k!=='pv'){
          if(fx?.aprox||!fx?.linhas?.length){semFluxo++;erros.push(fx?.aprox?'Fluxo aproximado':'Somente preço');}
          else{
            if(fx.linhas.some(l=>vencida(l,hoje)))erros.push('Vencimento anterior à consulta');
            if(Math.abs(fx.diferenca||0)>=.01)erros.push(fx.juros?'Juros declarados, conferir total':'Total difere do preço');
          }
        }
        if(erros.length)notas.push((campo.label||k)+' · '+erros.join(', '));
      }
      if(!preco)notas.push('Sem preço');
      if(notas.length){pendentes++;linhas.push({n,notas});}
    }
    for(const n of porN.keys())linhas.push({n,notas:['No índice, fora da lista de disponíveis']});
    return {ofertas,semFluxo,pendentes,extras:porN.size,linhas};
  }
  function pdfPublico(x,origem,acervo){
    try{
      const u=new URL(x.u);
      if(!/\.pdf$/i.test(u.pathname)||u.search||u.username||u.password||u.protocol!=='https:')return false;
      if(x.k==='book'&&((u.origin===origem&&u.pathname.startsWith('/espelhos/'))||
        u.origin==='https://hub.eztec.com.br'||u.origin==='https://files.grupometrocasa.com'))return true;
      const fonte=acervo.find(v=>v.u===x.u&&v.k===x.k);
      return !!fonte&&!fonte.interno&&!fonte.restrito&&['book','doc'].includes(x.k)&&
        ['https://www.eztec.com.br','https://www.fitcasa.com.br'].includes(u.origin);
    }catch{return false;}
  }
  function instalar(ctx){
    const {S,LS,esc,rpc,dono,acoes,toast,enOque,abrirFolha,corpoFolha,detalhe,mtMapa,precoU,areaU,BRL2,fmtM2,emConferencia,gradeDivergente,precosCampos,carregarPromo,apresentar,obterBuscas,AV}=ctx;
    const fmt=d=>new Date(d).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    const btn=(acao,titulo,extra='',cls='')=>'<button type="button" class="btn btn-peq '+cls+'" data-acao="'+acao+'" '+extra+'>'+esc(titulo)+'</button>';
    const chave='espelhos-favoritos-35';
    function ler(k){try{const v=JSON.parse(LS.get(k));return Array.isArray(v)?v:[];}catch{return [];}}
    const favoritos=()=>[...new Set(ler(chave))].filter(id=>S.byId.has(id));
    function favoritar(p){
      const sim=favoritos().includes(p.id);
      return btn('f35-fav',sim?'★ Favorito':'☆ Favoritar','data-p="'+esc(p.id)+'" aria-pressed="'+sim+'"','e35-estrela');
    }
    acoes['f35-fav']=el=>{
      const p=S.byId.get(el.dataset.p);if(!p)return;
      const ids=new Set(favoritos());if(ids.has(p.id))ids.delete(p.id);else ids.add(p.id);
      if(!LS.set(chave,JSON.stringify([...ids])))return toast('Sem espaço para salvar favoritos.');
      if(el.closest('#folha-fav35'))mostrarFavoritos();
      else el.outerHTML=favoritar(p);
    };
    function mostrarFavoritos(){
      const ids=favoritos();
      const cards=ids.map(id=>{const p=S.byId.get(id);return '<li><a href="#/p/'+encodeURIComponent(id)+'">'+esc(p.nome)+'</a>'+favoritar(p)+'</li>';}).join('');
      const corpo='<p class="nota">Esta lista fica neste aparelho. Você decide quando atualizar a cópia do Gênio.</p>'+
        (ids.length?'<ul class="e35-lista">'+cards+'</ul>':'<p class="nota">Abra a ficha de um imóvel e toque em Favoritar.</p>')+
        '<section class="e35-bloco"><h3 class="t-3">Favoritos no Gênio</h3><p class="nota">Ao atualizar, a lista substitui a anterior. Você pode incluir os três primeiros projetos encontrados por busca salva. Critérios pessoais e contatos ficam de fora.</p>'+
        '<label><input type="checkbox" id="e35-buscas"> Incluir resultados de buscas salvas</label><div class="e35-barra">'+btn('f35-sync','Atualizar no Gênio')+btn('f35-apagar','Limpar cópia no Gênio')+'</div><p role="status" id="e35-sinc"></p></section>';
      if(document.getElementById('folha-fav35'))corpoFolha(corpo);
      else abrirFolha('fav35','Meus favoritos',corpo);
    }
    acoes['f35-favs']=mostrarFavoritos;
    async function sincronizar(el,apagar){
      const dlg=el.closest('dialog'),status=dlg.querySelector('#e35-sinc'),geracao=S.geracao,dd=dono();
      const atual=()=>dlg.isConnected&&status.isConnected&&geracao===S.geracao&&S.cod&&dd===dono();
      if(apagar&&!confirm('Limpar os favoritos e as buscas no Gênio? Os favoritos locais serão mantidos.'))return;
      if(!apagar&&!favoritos().length&&!dlg.querySelector('#e35-buscas').checked){status.textContent='Marque um projeto ou inclua as buscas.';return;}
      const botoes=dlg.querySelectorAll('button[data-acao^="f35-"]');botoes.forEach(b=>b.disabled=true);
      try{
        status.textContent='Conferindo a seleção…';
        const grupos=(!apagar&&dlg.querySelector('#e35-buscas').checked)?await obterBuscas():[];
        if(!atual())return;
        if(!Array.isArray(grupos)||grupos.length>40||AV.erroBuscas&&grupos.length)throw Error();
        const ids=apagar?[]:favoritos();
        if(!apagar&&!ids.length&&!grupos.some(g=>g.length))throw Error();
        const r=await rpc('espelhos_favoritos_35',{p_codigo:S.cod,p_dono:dd,p_projetos:ids,p_buscas:grupos});
        if(!atual())return;
        if(r?.ok!==true||r.projetos?.length!==ids.length||r.buscas?.length!==grupos.length)throw Error();
        status.textContent=apagar?'Cópia removida.':ids.length+' favoritos e '+grupos.length+' buscas atualizados. No WhatsApp vinculado, peça “Meus favoritos do Espelhos”.';
      }catch{if(atual())status.textContent='Não foi possível confirmar a atualização. Confira a conexão e as buscas salvas.';}
      finally{botoes.forEach(b=>b.disabled=false);}
    }
    acoes['f35-sync']=el=>sincronizar(el,false);
    acoes['f35-apagar']=el=>sincronizar(el,true);
    // A ordem dos números é a da consulta mostrada. Nunca substituir o item por
    // outro que passou a ocupar seu lugar após uma reabertura ou mudança de sessão.
    let lista=null,ultimo=null,operacao=null,rodada=0;
    const agora=ctx.agora||Date.now;
    const mesmaSessao=x=>!!x&&!!S.cod&&x.g===S.geracao&&x.cod===S.cod&&x.d===dono();
    const visivel=x=>mesmaSessao(x)&&x===lista&&x.box.isConnected;
    function atalhosCRM(){
      const wa=ctx.genio(),contato=/^[1-9]\d{7,14}$/.test(wa)?wa:'';
      const opcoes=['Retomar hoje','Minhas tarefas','Minhas visitas de hoje','Meu app está ligado?','Meus favoritos do Espelhos'];
      const rotulo=contato?'Abra o WhatsApp e revise o pedido antes de enviar ao Gênio.':'Copie um pedido e envie ao Gênio no WhatsApp.';
      const itens=opcoes.map(t=>contato?'<a class="btn btn-peq" href="https://wa.me/'+contato+'?text='+encodeURIComponent(t)+'" target="_blank" rel="noopener noreferrer">'+esc(t)+'</a>':'<button type="button" class="btn btn-peq" data-acao="f35-copiar" data-texto="'+esc(t)+'">'+esc(t)+' · copiar</button>');
      return '<details class="e35-hist"><summary>Gênio · Tarefas e visitas no CRM</summary><p class="nota">'+rotulo+'</p><div class="e35-barra">'+itens.join('')+'</div></details>';
    }
    acoes['f35-copiar']=el=>ctx.copiar(el.dataset.texto,'Copiado. Cole na conversa do Gênio.');
    function pintar(l){
      const {itens,box,confirmado}=l;
      const estado=confirmado&&Number.isFinite(Date.parse(confirmado))?'Última confirmação do Gênio em '+fmt(confirmado)+'.':'Sem confirmação recente do vínculo. Pergunte “Meu app está ligado?” ao Gênio.';
      const contagem=[0,0,0,0];
      for(const it of itens)contagem[it.prioridade]++;
      const grupos=motivos.map((nome,i)=>
        contagem[i]?'<span><b>'+contagem[i]+'</b> · '+nome+'</span>':'').join('');
      const versao='data-rodada="'+l.rodada+'"';
      const qtd=itens.length,visiveis=Math.min(qtd,l.limite);
      box.innerHTML='<div class="e35-cab"><h2 class="t-2">Retomar hoje'+(qtd?' · '+qtd:'')+'</h2>'+btn('f35-atualizar','Atualizar')+'</div>'+
       '<p class="nota">Consulta em '+fmt(l.em)+' · '+esc(estado)+'</p>'+
       (qtd?'<div class="g33-flags" aria-label="Links por sinal de interesse">'+grupos+'</div>':'')+
       '<p class="nota">Links válidos acessados nos últimos 7 dias. Uma abertura pode ser um teste. Atualize a lista após 15 minutos. Nenhuma ação envia mensagem ao cliente.</p>'+
       (ultimo?'<div class="e35-cab" role="status"><span>'+esc(ultimo.msg)+'</span>'+btn('f35-desfazer','Desfazer',versao)+'</div>':'')+
       (qtd?'<ol class="e35-lista">'+itens.slice(0,visiveis).map((it,i)=>{
        const s=it.s,refs=it.tipo==='sel'?(Array.isArray(s.refs)?s.refs.map(r=>r?.p):[]):[s.projeto];
        const projetos=[...new Set(refs)].filter(id=>S.byId.has(id));
        const links=projetos.slice(0,3).map(id=>'<a href="#/p/'+encodeURIComponent(id)+'">'+(projetos.length===1?'Conferir imóvel':esc(S.byId.get(id).nome))+'</a>').join('');
        const pos=versao+' data-i="'+i+'"';
        return '<li><div><small>'+(i+1)+'. '+it.motivo+' · '+fmt(it.t)+'</small><strong>'+esc(s.cliente||'Sem nome informado')+'</strong><span>'+esc(enOque(it))+'</span></div><div class="e35-barra">'+links+
          btn('f35-adiar','Amanhã',pos+' aria-label="Adiar retorno '+(i+1)+' para amanhã"')+
          btn('f35-ok','Atendido',pos+' aria-label="Marcar retorno '+(i+1)+' como atendido"')+'</div></li>';
       }).join('')+'</ol>':'<p>Nenhum retorno pendente neste aparelho.</p>')+
       (visiveis<qtd?btn('f35-mais','Mostrar mais retornos · '+visiveis+' de '+qtd,versao):'')+
       '<p class="nota" role="status" data-erro></p>'+atalhosCRM();
    }
    function aviso(l,msg){
      const alvo=l.box.querySelector('[data-erro]');
      if(alvo)alvo.textContent=msg;
    }
    async function retomar(){
      const box=document.getElementById('retomar35');if(!box||!S.cod)return;
      if(mesmaSessao(operacao)){
        if(box!==operacao.box)box.innerHTML='<p role="status">Confirmando o retorno anterior…</p>';
        return;
      }
      const l=lista={box,g:S.geracao,cod:S.cod,d:dono(),rodada:++rodada,limite:8};
      box.innerHTML='<p role="status">Conferindo os últimos acessos…</p>';
      try{
        const r=await rpc('espelhos_retomar_35',{p_codigo:l.cod,p_dono:l.d});
        if(!visivel(l))return;
        l.itens=fila(r);
        l.em=Date.parse(r.agora);l.confirmado=r.confirmado;l.ate=agora()+VALIDADE_RETORNO;l.ateServidor=l.em+VALIDADE_RETORNO;
        if(!mesmaSessao(ultimo)||ultimo.ate<=agora()||ultimo.ateServidor<=l.em||l.itens.some(it=>it.k===ultimo.it.k))ultimo=null;
        pintar(l);
      }catch{
        if(!visivel(l))return;
        l.itens=null;
        box.innerHTML='<p>Retornos indisponíveis nesta consulta.</p>'+btn('f35-atualizar','Tentar novamente');
      }
    }
    function naLista(el,l){
      return !!l?.itens&&el.isConnected!==false&&el.closest('#retomar35')===l.box&&visivel(l)&&
        (el.dataset.rodada==null||String(l.rodada)===el.dataset.rodada)&&!mesmaSessao(operacao);
    }
    acoes['f35-mais']=el=>{
      if(!naLista(el,lista))return;
      lista.limite+=8;
      pintar(lista);
    };
    async function acao(el,acao){
      const l=lista,desfazer=acao==='desfazer';
      if(!naLista(el,l))return;
      const it=desfazer?ultimo?.it:l.itens[+el.dataset.i];
      if(!it)return;
      const {ate,ateServidor}=desfazer?ultimo:l;
      const mudou='A lista mudou ou venceu. Atualize os retornos antes de agir.';
      if(agora()>=ate||desfazer&&!mesmaSessao(ultimo)){aviso(l,mudou);return;}
      const {box}=l,args={p_codigo:l.cod,p_dono:l.d};
      const botoes=box.querySelectorAll('button');
      operacao=l;botoes.forEach(b=>b.disabled=true);
      aviso(l,'Conferindo o retorno…');
      try{
        const recente=await rpc('espelhos_retomar_35',args);
        if(!visivel(l))return;
        const revisao=fila(recente).find(x=>x.k===it.k);
        if(agora()>=ate||Date.parse(recente.agora)>=ateServidor||
           (desfazer?!!revisao:revisao?.t!==it.t||revisao.prioridade!==it.prioridade)){
          aviso(l,mudou);return;
        }
        const r=await rpc('espelhos_retorno_35',{...args,p_tipo:it.tipo,p_id:it.s.id,p_acao:acao});
        if(!mesmaSessao(l))return;
        if(r?.ok!==true)throw Error();
        ultimo=desfazer?null:{it,d:l.d,cod:l.cod,g:l.g,ate,ateServidor,msg:acao==='amanha'?'Adiado para amanhã.':'Atendimento registrado.'};
      }catch{
        if(visivel(l))aviso(l,'Não foi possível confirmar. Atualize a lista antes de tentar novamente.');
        return;
      }finally{
        if(operacao===l){
          operacao=null;
          if(visivel(l))botoes.forEach(b=>b.disabled=false);
          else if(mesmaSessao(l))retomar();
        }
      }
      if(visivel(l))await retomar();
    }
    acoes['f35-atualizar']=retomar;
    acoes['f35-adiar']=el=>acao(el,'amanha');
    acoes['f35-ok']=el=>acao(el,'atendido');
    acoes['f35-desfazer']=el=>acao(el,'desfazer');
    const historico=(p,n,k,v)=>{
      const chave='espelhos-precos-35',itens=ler(chave).filter(x=>x&&typeof x.id==='string'&&x.v>0&&Number.isFinite(x.em));
      const id=JSON.stringify([p.id,n==null?null:String(n),k]);
      const anteriores=itens.filter(i=>i.id===id),ult=anteriores[0];
      if(!S.offline&&!S.cacheEm&&!S.det.get(p.id)?.salvo&&v>0&&v!==ult?.v){
        const x={id,v,em:Date.now()};
        if(LS.set(chave,JSON.stringify([x,...itens].slice(0,400))))anteriores.unshift(x);
      }
      if(!anteriores.length)return '';
      return '<details class="e35-hist"><summary>Histórico de preços · '+esc(n==null?'menor valor do projeto':'unidade '+n)+'</summary><p class="nota">Mudanças observadas neste aparelho na modalidade '+esc(k.toUpperCase())+'. Valores sujeitos a nova consulta.</p>'+
        anteriores.slice(0,8).map(x=>'<p>'+fmt(x.em)+' · '+esc(BRL2(x.v))+'</p>').join('')+'</details>';
    };
    const acesso=(p,n,k,v)=>'<div class="e35-barra">'+favoritar(p)+btn('f35-visita','Modo visita','data-p="'+esc(p.id)+'" data-n="'+esc(n??'')+'" data-modo="'+esc(k)+'"')+'</div>'+historico(p,n,k,v);
    async function visita(itens,modo){
      if(!itens.length||itens.length>4)return toast('Escolha até quatro opções.');
      const g=S.geracao;
      abrirFolha('visita35','Apresentação','<p role="status">Conferindo a tabela e a disponibilidade…</p>','','e35-visita');
      const dlg=document.getElementById('folha-visita35'),ok=()=>dlg?.isConnected&&g===S.geracao;
      try{
        if(navigator.onLine===false)throw Error();
        await carregarPromo();
        if(!ok())return;
        if(!S.promoEm||Date.now()-S.promoEm>300000)throw Error();
        const projetos=new Map();
        for(const {p} of itens)if(!projetos.has(p))projetos.set(p,detalhe(p,true));
        const cards=await Promise.all(itens.map(async item=>{
          const p=S.byId.get(item.p),det=await projetos.get(item.p);
          if(!p||det?.id!==p.id||!ok())throw Error();
          const linhas=det.dados.unidades, k=item.k||modo||'pp';
          const matches=linhas.filter(a=>!item.n||String(a[0])===String(item.n));
          if(item.n&&matches.length!==1)throw Error();
          const a=matches.filter(a=>a[6]==='disponivel'&&!gradeDivergente(det,a)&&!emConferencia(det,a)&&precoU(a,k)>0&&areaU(a)>0).sort((a,b)=>precoU(a,k)-precoU(b,k))[0];
          if(!a||linhas.filter(l=>String(l[0])===String(a[0])).length!==1)throw Error();
          const valor=precoU(a,k);
          if(!Number.isFinite(areaU(a)) || (item.v>0&&Math.abs(item.v-valor)>.500001) ||
             (item.ar!=null&&(!(item.ar>0)||Math.abs(item.ar-areaU(a))>.050001)))throw Error();
          const mapa=mtMapa(p,det), foto=apresentar(p,det,a),rot=precosCampos(det).find(x=>x.k===k)?.label||(k==='pv'?'À vista':'Tabela');
          return '<section class="e35-cartao">'+foto+'<div><small>'+esc([p.bairro,p.construtora].filter(Boolean).join(' · '))+'</small><h3 class="t-2">'+esc(p.nome)+'</h3><p>Unidade '+esc(a[0])+' · '+esc(fmtM2(areaU(a)))+'</p><strong>'+esc(BRL2(valor))+'</strong><p>'+esc(rot)+'</p><div class="e35-metro">'+esc(BRL2(valor/areaU(a)))+' por m²</div>'+
            (mapa?'<a target="_blank" rel="noopener noreferrer" href="'+esc(mapa)+'">Ver no mapa ↗</a>':'')+'</div></section>';
        }));
        if(!ok())return;
        corpoFolha('<div class="e35-grade">'+cards.join('')+'</div><p class="nota">Consulta em '+fmt(Date.now())+'. Sujeito à disponibilidade e à confirmação da incorporadora.</p>',null,dlg);
      }catch{if(ok())corpoFolha('<p role="alert">Não foi possível confirmar todas as opções. Revise a unidade, a modalidade e a disponibilidade antes de apresentar.</p>',null,dlg);}
    }
    acoes['f35-visita']=el=>visita([{p:el.dataset.p,n:el.dataset.n}],el.dataset.modo);
    acoes['f35-comparar']=()=>{
      if(!S.cp)return;
      const ls=ctx.selecao();
      if(ls.length<2||ls.length>4)return toast('Escolha de duas a quatro opções.');
      return visita(ls,S.cp.modo);
    };
    return {retomar,acesso,limpar:()=>{lista=null;ultimo=null;operacao=null;}};
  }
  const api={fila,painelConversao,vencida,comparar,reconciliar,pdfPublico,instalar};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.EspelhosEquipe=api;
})(globalThis);
