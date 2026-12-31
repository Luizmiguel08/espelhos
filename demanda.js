/* Espelho da Demanda · nenhum perfil é gravado no navegador. */
'use strict';
(function(root){
  const motivos={entrada:'Entrada',mensal:'Mensal',reforco:'Reforços',chaves:'Chaves',financiamento:'Financiamento',preco:'Preço total',prazo:'Prazo',outro:'Outro'};
  const tetos={entrada:'Entrada',mensal:'Por mês',chaves:'Chaves',financiamento:'Financiamento',preco:'Preço máximo',junho:'Total em junho',dezembro:'Total em dezembro'};
  const obrigatorios=['entrada','mensal','chaves','financiamento'];
  const modos={pp:'Parcelado',pa:'Associativo'};
  const planos={tabela:'Tabela atual',mensal:'Diluir nas mensais',dezembro:'Reforços em dezembro',livre:'Combinar alternativas',desconto:'Negociar desconto'};
  const descricoes={tabela:'Condições publicadas',mensal:'Redistribuir reforços',dezembro:'Dividir em dois dezembros',livre:'Mensais ou dezembros por cliente',desconto:'Abater dos reforços'};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const reais=n=>n==null?'—':'R$ '+fmt(n);
  const data=v=>Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'Horário indisponível';
  const opcao=(v,t,sel)=>'<option value="'+esc(v)+'"'+(sel===v?' selected':'')+'>'+esc(t)+'</option>';
  const botao=(acao,t,mais='',atr='')=>'<button type="button" data-dm="'+acao+'" class="btn btn-peq '+mais+'" '+atr+'>'+esc(t)+'</button>';
  const nota=t=>'<p class="dm-nota">'+t+'</p>';
  const aviso=t=>'<p class="dm-aviso" role="alert">'+esc(t)+'</p>';
  const confirmado=p=>p.estado==='confirmada'&&typeof p.cliente==='string'&&p.cliente.trim();
  const perfilNome=p=>p.apelido||'Demanda '+(p.ref||'sem apelido');
  const codGenio=p=>p.estado==='pendente'&&typeof p.ref==='string'&&/^[A-F0-9]{8}$/.test(p.ref)?'Vincular demanda '+p.ref:'';
  function linkGenio(p,whats){
    const cmd=codGenio(p),n=typeof whats==='string'?whats.replace(/[ ()+-]/g,''):'';
    if(!cmd||!/^55[1-9]\d9\d{8}$/.test(n))return '';
    return 'https://wa.me/'+n+'?text='+encodeURIComponent(cmd);
  }
  function dinheiro(v){
    const s=String(v??'').trim().replace(/^R\$\s*/i,'');
    if(!s)return null;
    // Ponto como separador de milhares no Brasil ou decimal do teclado numérico.
    if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(s)&&!/^\d+\.\d{1,2}$/.test(s))return NaN;
    const n=Number(/^\d+\.\d{1,2}$/.test(s)?s:s.replace(/\./g,'').replace(',','.'));
    return n<=1e9?n:NaN;
  }
  function validar(f){
    const p={projeto:f.projeto,modo:f.modo,unidades:[...new Set(f.unidades)],apelido:f.apelido.trim(),motivo:f.motivo,condicao:f.condicao.trim(),meses:{}};
    const erro=(campo,msg)=>({campo,msg});
    if(!p.projeto)return erro('projeto','Escolha o empreendimento.');
    if(!Object.hasOwn(modos,p.modo))return erro('modo','Escolha uma tabela com fluxo parcelado ou associativo.');
    if(!p.unidades.length||p.unidades.length>40)return erro('busca','Selecione de 1 a 40 unidades disponíveis que o cliente aceita.');
    for(const k of Object.keys(tetos)){
      const v=dinheiro(f[k]);
      if(v==null&&!obrigatorios.includes(k))continue;
      if(!Number.isFinite(v)||(k==='preco'&&v<=0))return erro(k,tetos[k]+' deve ter um valor '+(k==='preco'?'positivo':'a partir de zero')+' de até R$ 1 bilhão, com até duas casas decimais.');
      p[k]=v;
    }
    for(const [mes,valor] of f.meses){
      const v=dinheiro(valor);
      if(!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes)||Object.hasOwn(p.meses,mes)||!Number.isFinite(v)||Object.keys(p.meses).length>=36)
        return erro('mes','Use até 36 meses diferentes com o valor total de cada mês. Remova as linhas vazias.');
      p.meses[mes]=v;
    }
    if(p.apelido.length>40||p.condicao.length>240||/@|(?:\d[. +()/-]*){10}/.test(p.apelido+' '+p.condicao))
      return erro('apelido','Use só iniciais ou um apelido de até 40 caracteres. Retire e-mail, telefone ou documento da anotação.');
    if(!Object.hasOwn(motivos,p.motivo))return erro('motivo','Indique o principal impedimento da compra.');
    return {perfil:p};
  }
  function unidadesDoProjeto(det,modo,ctx,ids){
    const grade=new Map();
    for(const a of det.dados.unidades){
      if(a?.[0]==null)continue;
      const id=String(a[0]);
      if(ids&&!ids.has(id))continue;
      if(grade.has(id)){grade.set(id,{id,status:'revisao'});continue;}
      const area=ctx.areaU(a),preco=ctx.precoU(a,modo);
      let status=a[6]||'indisponivel',fluxo=null;
      if(status==='disponivel'){
        if(ctx.gradeDivergente(det,a)||ctx.emConferencia(det,a)||!(area>0)||!(preco>0))status='revisao';
        else fluxo=ctx.fluxoDe(det,a,modo);
      }
      grade.set(id,{id,area,preco,status,fluxo});
    }
    return [...grade.values()];
  }
  function simular(perfis,unidades,hoje,desconto,rascunho,motor){
    const selecionados=perfis.filter(p=>rascunho?p.estado==='pendente'&&p.id===rascunho:confirmado(p));
    if(!selecionados.length)return null;
    // Nem apelido, nem condição de avanço, nem histórico saem da ficha pessoal.
    const entrada=selecionados.map(p=>{
      const {id,unidades,entrada,mensal,junho,dezembro,chaves,financiamento,preco,meses}=p;
      return {id,cliente:rascunho?id:p.cliente,atualizadoEm:p.atualizado,unidades,entrada,mensal,junho,dezembro,chaves,financiamento,preco,meses};
    });
    return motor.simular({perfis:entrada,unidades,hoje,desconto});
  }
  function agrupar(perfis,c){
    const ids=new Set(c.perfis.map(p=>p.id)),totais=new Map();
    for(const p of perfis)if(ids.has(p.id)){
      const k=Object.hasOwn(motivos,p.motivo)?p.motivo:'outro';
      totais.set(k,(totais.get(k)||0)+1);
    }
    return [...totais].sort((a,b)=>b[1]-a[1]).map(([k,n])=>({motivo:motivos[k],quantidade:n}));
  }
  const planoNome=(k,d)=>k==='desconto'?'Desconto de até '+fmt(d)+'%':planos[k];
  function resumo(nome,modo,agora,resultado,k,d){
    const c=resultado[k],base=resultado.tabela;
    if(!c.alocados)return '';
    const linha=x=>x.alocados+' de '+x.clientes+' clientes com unidade distinta · VGV potencial de '+reais(x.vgv);
    const atribuidos=c.perfis.filter(x=>x.estado==='alocado');
    const condicoes=Object.keys(planos).filter(p=>atribuidos.some(x=>x.modo===p)).map(p=>planoNome(p,d)+' ('+atribuidos.filter(x=>x.modo===p).length+')');
    return ['FORTAL · Estudo de negociação',nome+' · '+modos[modo]+' · '+data(agora)+' (Brasília)',
      'Tabela atual — '+linha(base),
      ...(k==='tabela'?[]:[planoNome(k,d)+' — '+linha(c),'Composição sugerida — '+condicoes.join(' · ')]),
      ...(k==='desconto'?['O abatimento fica limitado ao saldo dos reforços de cada unidade.']:[]),
      'Base de clientes vinculados ao CRM, sem nomes ou contatos. Cada cliente e unidade entram uma única vez.',
      'Simulação sujeita à disponibilidade, análise de crédito e aprovação da construtora. Sem reserva ou compromisso de venda.'].join('\n');
  }
  function linhaMes(m='',v=''){
    return '<div class="dm-mes"><label>Mês<input type="month" name="mes" value="'+esc(m)+'" placeholder="AAAA-MM"></label>'+
      '<label>Total (R$)<input type="text" inputmode="decimal" name="valorMes" maxlength="18" value="'+esc(v===''?'':fmt(v))+'"></label>'+
      botao('tirar-mes','Remover','btn-fino')+'</div>';
  }
  function formulario(projetos,p){
    const quantia=k=>'<label>'+tetos[k]+' (R$)<input name="'+k+'" inputmode="decimal" type="text" maxlength="18" placeholder="'+
      (obrigatorios.includes(k)?'0,00':'Opcional')+'" value="'+esc(p[k]==null?'':fmt(p[k]))+'"'+(obrigatorios.includes(k)?' required':'')+'></label>';
    return '<form class="dm-caixa" id="dm-form" novalidate autocomplete="off">'+
      '<div class="dm-cab"><h2 class="t-2" tabindex="-1">'+(p.id?'Editar rascunho':'Nova demanda')+'</h2>'+botao('cancelar','Cancelar')+'</div>'+
      '<fieldset><legend>1 · O que o cliente aceita</legend><div class="dm-dupla"><label>Empreendimento<select name="projeto" required>'+
      opcao('','Escolher empreendimento',p.projeto)+projetos.map(x=>opcao(x.id,x.nome,p.projeto)).join('')+'</select></label>'+
      '<label>Tabela<select name="modo" required disabled><option>Escolha o projeto</option></select></label></div>'+
      '<div id="dm-unidades"></div></fieldset>'+
      '<fieldset><legend>2 · Limites do cliente</legend>'+nota('Preencha os quatro primeiros valores. Use zero quando não houver verba. Entrada e chaves são reservas separadas do orçamento mensal.')+
      '<div class="dm-valores">'+obrigatorios.concat('preco').map(quantia).join('')+'</div>'+
      '<details'+(p.junho!=null||p.dezembro!=null||Object.keys(p.meses||{}).length?' open':'')+'><summary>Meses com orçamento diferente</summary>'+
      nota('Informe o total que cabe no mês, incluindo mensal e reforço. Um mês específico tem prioridade sobre os demais limites.')+
      '<div class="dm-dupla">'+quantia('junho')+quantia('dezembro')+'</div><div id="dm-meses">'+Object.entries(p.meses||{}).sort().map(([m,v])=>linhaMes(m,v)).join('')+'</div>'+
      botao('adicionar-mes','+ Mês específico')+'</details></fieldset>'+
      '<fieldset><legend>3 · Memória da conversa</legend>'+nota('Use iniciais ou apelido interno. Deixe nome completo, telefone e documentos no CRM.')+
      '<div class="dm-dupla"><label>Apelido interno<input type="text" name="apelido" maxlength="40" placeholder="Iniciais" value="'+esc(p.apelido)+'"></label>'+
      '<label>Principal impedimento<select name="motivo" required>'+opcao('','Escolher impedimento',p.motivo)+Object.entries(motivos).map(([v,t])=>opcao(v,t,p.motivo)).join('')+
      '</select></label></div><label>O que faria o cliente avançar?<textarea name="condicao" rows="2" maxlength="240" placeholder="Ex. Distribuir o reforço de junho nas mensais">'+esc(p.condicao)+'</textarea></label></fieldset>'+
      '<div role="alert" class="dm-erro" tabindex="-1"></div><div class="dm-linha"><button type="submit" class="btn btn-pri">Salvar rascunho</button>'+botao('cancelar','Voltar sem salvar','btn-fino')+'</div>'+
      nota('Depois de salvar, confirme o cliente com o Gênio. Só demandas vinculadas ao CRM entram na análise coletiva.')+'</form>';
  }
  const quandoMes=m=>m?String(m).replace(/^(\d{4})-(\d{2})$/,'$2/$1'):'Sem data';
  function calendario(plano){
    const cols={entrada:'Entrada',mensal:'Mensal',reforco:'Reforço',chaves:'Chaves',financiamento:'Financiamento'};
    return '<details><summary>Ver fluxo da unidade '+esc(plano.unidade)+'</summary><div class="dm-rolagem" role="region" aria-label="Fluxo mensal" tabindex="0">'+
      '<table><thead><tr><th scope="col">Mês</th><th scope="col">Composição</th><th scope="col">Desembolso</th></tr></thead><tbody>'+
      plano.calendario.map(m=>'<tr><th scope="row">'+esc(quandoMes(m.mes))+'</th><td>'+Object.keys(cols).filter(k=>m[k]>0).map(k=>cols[k]+' '+reais(m[k])).join(' · ')+'</td>'+
        '<td>'+reais(m.desembolso)+'</td></tr>').join('')+'</tbody></table></div>'+nota('O financiamento aparece à parte do desembolso do cliente.')+'</details>';
  }
  function ficha(p,i,t){
    const rascunho=p.estado==='pendente',cmd=codGenio(p),url=linkGenio(p,t.whats),at='data-i="'+i+'"';
    const h=Array.isArray(p.historico)?p.historico:[];
    const eventos={criada:'Rascunho criado',criado:'Rascunho criado',editada:'Limites atualizados',editado:'Limites atualizados',atualizada:'Limites atualizados',confirmada:'Vínculo confirmado no CRM',vinculada:'Vínculo confirmado no CRM',arquivada:'Demanda arquivada'};
    const v=p=>'<div><dt>'+esc(p[0])+'</dt><dd>'+reais(p[1])+'</dd></div>';
    return '<article class="dm-ficha"><div class="dm-cab"><h3 class="t-3">'+esc(perfilNome(p))+'</h3><span class="dm-tag '+(rascunho?'':'dm-ok')+'">'+
      (rascunho?'Aguardando vínculo':'Vinculada ao CRM')+'</span></div>'+
      nota(esc(motivos[p.motivo]||'Outro')+' · '+p.unidades.length+(p.unidades.length===1?' unidade':' unidades')+' · Atualização em '+data(p.atualizado))+
      (p.condicao?'<p>'+esc(p.condicao)+'</p>':'')+
      (rascunho?'<div class="dm-vinculo">'+nota('Envie este comando ao Gênio e identifique o cliente na conversa. Depois, atualize as demandas aqui.')+
        (cmd?'<code>'+cmd+'</code><div class="dm-linha">'+(url?'<a class="btn btn-pri btn-peq" data-dm="vincular" '+at+' href="'+url+'" target="_blank" referrerpolicy="no-referrer" rel="noopener noreferrer">Abrir Gênio no WhatsApp</a>':'')+
          botao('comando','Copiar comando','',at)+botao('atualizar','Atualizar demandas','btn-fino')+'</div>':aviso('Código indisponível. Atualize suas demandas para tentar de novo.'))+
        (t.vinculado&&url?'':nota('Se o Gênio pedir a identificação do aparelho, <a href="#/enviadas">confira o vínculo em Enviadas</a>.'))+'</div>':'')+
      '<details><summary>Limites, unidades e histórico</summary><dl class="dm-tetos">'+
      Object.entries(tetos).filter(([k])=>p[k]!=null).map(([k,n])=>v([n,p[k]])).join('')+Object.entries(p.meses||{}).sort().map(([k,n])=>v([quandoMes(k),n])).join('')+'</dl>'+
      '<p>Unidades aceitas · '+p.unidades.map(esc).join(', ')+'</p>'+
      (h.length?'<ol class="dm-hist">'+h.map(x=>'<li>'+data(x.em)+' · '+esc(Object.hasOwn(eventos,x.evento)?eventos[x.evento]:x.evento)+'</li>').join('')+'</ol>':'')+
      '<details><summary>Arquivar demanda</summary>'+nota('Esta demanda sairá das simulações e dos totais ativos. O vínculo do cliente no CRM permanece.')+
      botao('arquivar','Confirmar arquivamento','',at)+'</details></details>'+
      '<div class="dm-linha">'+(rascunho?botao('simular','Simular rascunho','',at)+botao('editar','Editar limites','btn-fino',at):
        (t.comercial?botao('cm-memoria','Memória do cliente','',at):'')+botao('revisar','Revisar limites','btn-fino',at))+'</div>'+
      (t.comercial&&!rascunho?t.comercial.proposta(t,p,i):'')+'</article>';
  }
  const badge=(n,t)=>'<div><strong>'+n+'</strong><span>'+t+'</span></div>';
  function grupo(titulo,itens){
    if(!itens?.length)return '';
    const max=Math.max(1,...itens.map(i=>i.quantidade));
    return '<section><h3 class="t-3">'+titulo+'</h3><ul class="dm-motivos">'+itens.map(i=>'<li><span>'+esc(i.motivo)+'</span><b>'+fmt(i.quantidade)+'</b>'+
      '<meter aria-hidden="true" value="'+fmt(i.quantidade).replace(/\./g,'')+'" min="0" max="'+max+'"></meter></li>').join('')+'</ul></section>';
  }
  function parecer(c,t){
    const perfis=new Map(t.grupo.map(p=>[p.id,p])),porUnidade=new Map(c.planos.map(p=>[p.modo+'|'+p.unidade,p]));
    return '<section class="dm-parecer"><h3 class="t-3">Próximo passo por cliente</h3>'+
      [...c.perfis].sort((a,b)=>Number(b.id===t.foco)-Number(a.id===t.foco)).map(p=>{
        const f=perfis.get(p.id),plano=porUnidade.get(p.modo+'|'+p.unidade),alocado=p.estado==='alocado';
        const status=alocado?'Unidade '+esc(p.unidade)+' · '+reais(p.preco):p.estado==='espera'?'Em disputa':p.estado==='revisar'?'Revisar tabela':'Acima do limite';
        const motivo=alocado?planoNome(p.modo,t.desconto):p.motivo||'Confira as opções disponíveis.';
        return '<article><div class="dm-cab"><strong>'+(p.id===t.foco?'Em foco · ':'')+esc(f?perfilNome(f):'Demanda')+'</strong><span class="dm-tag '+(alocado?'dm-ok':'')+'">'+status+'</span></div>'+
          nota(esc(motivo)+(p.falta>0?' · Faltam '+reais(p.falta)+(p.mes?' em '+esc(quandoMes(p.mes)):''):'')+
          (p.opcoes?.length>1?' · '+new Set(p.opcoes.map(o=>o.unidade)).size+' opções de unidade':''))+
          (alocado&&plano?calendario(plano):'')+'</article>';
      }).join('')+'</section>';
  }
  function painel(t){
    const r=t.resultado,c=r[t.plano],delta=c.alocados-r.tabela.alocados,dif=c.vgv-r.tabela.vgv;
    const titulo=t.rascunho?'Simulação individual · '+esc(perfilNome(t.grupo.find(x=>x.id===t.rascunho))):'Potencial de venda';
    const texto=t.rascunho?'':resumo(t.nome,t.modo,t.agora,r,t.plano,t.desconto);
    return '<div class="dm-cab"><h2 class="t-2" tabindex="-1">'+titulo+'</h2>'+(t.rascunho?botao('voltar','Voltar à carteira'):'')+'</div>'+
      nota(t.rascunho?'Este rascunho fica fora dos totais até a confirmação no CRM.':'Um cliente por unidade. Escolha a condição para comparar com a tabela atual.')+
      '<div class="dm-planos" role="group" aria-label="Condição de pagamento">'+Object.entries(planos).map(([k,v])=>
        '<button type="button" data-dm="plano" data-k="'+k+'" aria-pressed="'+(t.plano===k)+'">'+
        '<span>'+esc(planoNome(k,t.desconto))+'</span><strong>'+r[k].alocados+'<small> / '+c.clientes+'</small></strong><small>'+descricoes[k]+'</small></button>').join('')+'</div>'+
      '<div class="dm-linha dm-desconto"><label>Desconto (%)<input name="desconto" maxlength="6" type="text" inputmode="decimal" value="'+fmt(t.desconto)+'"></label>'+
      botao('desconto','Testar desconto')+'<span role="alert" class="dm-erro"></span></div>'+
      '<div class="dm-destaque" role="status"><div><span>VGV potencial</span><strong>'+reais(c.vgv)+'</strong></div>'+
      '<div class="dm-indices">'+badge(c.alocados,'Com unidade')+badge(c.compativeis-c.alocados,'Em disputa')+badge(c.clientes-c.compativeis,'Sem encaixe')+'</div>'+
      (t.plano==='tabela'?'':nota((delta>0?'+':'')+delta+(Math.abs(delta)===1?' unidade':' unidades')+' · '+(dif>0?'+ ':dif<0?'− ':'')+reais(Math.abs(dif))+' sobre a tabela atual'))+'</div>'+
      (t.plano==='desconto'?nota('O percentual solicitado incide sobre o preço e fica limitado ao saldo dos reforços de cada unidade.'):'')+
      nota('Cenários hipotéticos. Nada é reservado, enviado ou aprovado. O VGV soma só as unidades alocadas. Os limites podem impedir o encaixe mesmo com estoque disponível.')+
      (r.duplicados?nota('Perfis repetidos na mesma tabela · '+fmt(r.duplicados)+'. Mantivemos o mais recente por cliente.'):'')+
      (c.bloqueadas?.length?'<details><summary>'+c.bloqueadas.length+' com restrição de cálculo</summary><ul>'+c.bloqueadas.map(x=>'<li>Unidade '+esc(x.id)+' · '+esc(x.motivo)+'</li>').join('')+'</ul></details>':'')+
      '<div class="dm-dupla">'+grupo('Objeções declaradas',agrupar(t.grupo,c))+grupo('Impedimentos do fluxo',c.gargalos)+'</div>'+
      (t.gestao?'':parecer(c,t))+
      (texto?'<details class="dm-resumo"><summary>Preparar negociação com a construtora</summary>'+nota('Texto agregado para revisão. O botão só copia o conteúdo.')+
        '<pre>'+esc(texto)+'</pre>'+botao('copiar','Copiar resumo','btn-pri')+'</details>':'');
  }
  function instalar(ctx){
    const {S,rpc,dono,ehAdmin,detalhe,precosCampos,carregarPromo,promoNoDet,copiar,diaKey,pos}=ctx;
    let atual=null;
    const ativo=(t,n=t.ciclo)=>atual===t&&n===t.ciclo&&!!t.codigo&&t.codigo===S.cod&&t.geracao===S.geracao&&t.dono===dono()&&t.box.isConnected&&t.hash===location.hash;
    const consulta=(t,acao,dados={})=>rpc('espelhos_demanda_36',{p_codigo:t.codigo,p_dono:t.dono,p_acao:acao,p_dados:dados},20000);
    const promoRecente=()=>!!S.promoEm&&Date.now()-S.promoEm<300000;
    const buscar=(t,seletor)=>t.box.querySelector(seletor);
    const comercial=root.EspelhosComercial?.instalar({S,rpc,ativo,esc,data,diaKey,modos,motivos,perfilNome,botao,nota,aviso,reais,listar,mostrar,copiar});
    function limpar(){
      if(atual){
        atual.box.onclick=atual.box.onchange=atual.box.onsubmit=atual.box.oninput=null;
        atual.box.replaceChildren();
        atual=null;
      }
    }
    function cab(t){
      return '<div class="dm-cab"><div><span class="dm-selo">Espelhos · Gênio · CRM</span><h1 class="t-1" tabindex="-1">Espelho da Demanda</h1></div>'+
        '<div class="dm-linha">'+(t.gestao?'':botao('novo','+ Nova demanda','btn-pri'))+botao('atualizar','Atualizar')+'</div></div>'+
        '<div class="dm-cab"><div class="dm-linha">'+(t.admin&&S.admin===true?['Minhas demandas','Equipe'].map((k,i)=>botao(i?'gestao':'pessoal',k,'btn-fino','aria-pressed="'+(t.gestao===!!i)+'"')).join(''):
          '<strong>Minhas demandas</strong>')+'</div><span class="dm-nota">'+data(t.agora)+' · Brasília</span></div>'+
        '<div role="alert" class="dm-erro" tabindex="-1"></div>';
    }
    function falha(t,msg){
      t.box.innerHTML=aviso(msg||'Não foi possível atualizar suas demandas. Confira a conexão e tente de novo.')+botao('pessoal','Carregar minhas demandas');
      t.perfis=t.grupo=[];
      t.gestao=false;
    }
    async function listar(t,gestao=false,abrir=false){
      const n=++t.ciclo;
      t.box.innerHTML='<p role="status">Consultando demandas…</p>';
      t.perfis=t.grupo=[];
      t.editando=t.resultado=t.rascunho=t.requisicao=t.memoria=t.envioComercial=null;
      t.conferirVinculo=false;
      t.gestao=gestao;
      t.foco=null;
      try{
        if(gestao){
          const ok=await ehAdmin(true);
          if(!ativo(t,n))return;
          if(!ok||S.admin!==true)return falha(t,'Acesso à equipe indisponível. Confira sua permissão de gestão.');
        }
        const [r,admin]=await Promise.all([consulta(t,gestao?'gestao':'listar'),gestao||ehAdmin()]);
        if(!ativo(t,n))return;
        if(gestao&&S.admin!==true)return falha(t,'Acesso à equipe indisponível.');
        if(!r?.ok||r.erro||!Array.isArray(r.perfis)||!Number.isFinite(Date.parse(r.agora)))return falha(t,r?.erro);
        t.admin=admin===true;
        t.agora=r.agora;
        t.perfis=r.perfis.filter(p=>p&&p.id&&p.projeto&&Object.hasOwn(modos,p.modo)&&Array.isArray(p.unidades)&&(confirmado(p)||!gestao&&p.estado==='pendente'));
        t.vinculado=r.vinculado===true;
        t.whats=r.whats;
        if(abrir&&!gestao&&t.comparar!=null){
          const p=/^[A-F0-9]{8}$/.test(t.comparar)&&t.perfis.find(x=>x.ref===t.comparar&&confirmado(x));
          if(!p)return falha(t,'Demanda confirmada não encontrada na carteira deste aparelho.');
          t.projeto=p.projeto;
          t.modo=p.modo;
          t.foco=p.id;
        }else if(abrir&&S.byId.has(t.projeto))return editar(t,{projeto:t.projeto,unidades:t.unidade?[t.unidade]:[]});
        mostrar(t);
      }catch{if(ativo(t,n))falha(t);}
    }
    function mostrar(t,foco){
      t.rascunho=t.resultado=t.editando=t.requisicao=t.memoria=t.envioComercial=null;
      t.comercial=!t.gestao&&t.perfis.some(confirmado)?comercial:null;
      const projetos=[...new Set(t.perfis.map(x=>x.projeto))].map(id=>({id,nome:S.byId.get(id)?.nome||id})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
      if(!projetos.length){
        t.box.innerHTML=cab(t)+'<section class="dm-caixa dm-vazio"><h2 class="t-2">'+(t.gestao?'Sem clientes vinculados':'Quais unidades cabem no orçamento?')+
          '</h2>'+nota(t.gestao?'O painel considera apenas clientes confirmados pelo Gênio no CRM.':'Cadastre os limites, escolha as unidades que o cliente aceita e veja onde o fluxo pesa. Teste alternativas antes de negociar com a construtora.')+
          (t.gestao?'':botao('novo','Cadastrar primeira demanda','btn-pri'))+'</section>';
        return;
      }
      if(!projetos.some(p=>p.id===t.projeto))t.projeto=t.perfis[0].projeto;
      const opcoes=[...new Set(t.perfis.filter(x=>x.projeto===t.projeto).map(x=>x.modo))];
      if(!opcoes.includes(t.modo))t.modo=opcoes[0];
      t.nome=projetos.find(x=>x.id===t.projeto).nome;
      t.grupo=t.perfis.filter(p=>p.projeto===t.projeto&&p.modo===t.modo);
      t.box.innerHTML=cab(t)+(t.comercial?'<section id="cm-agenda" aria-label="Retornos da carteira"></section>':'')+
        '<div class="dm-dupla dm-filtros"><label>Empreendimento<select name="filtro-projeto">'+projetos.map(p=>opcao(p.id,p.nome,t.projeto)).join('')+
        '</select></label><label>Tabela<select name="filtro-modo">'+opcoes.map(m=>opcao(m,modos[m],t.modo)).join('')+'</select></label></div>'+
        '<section id="dm-painel" class="dm-caixa"></section>'+
        (t.gestao?'':'<section class="dm-caixa"><h2 class="t-2">Memória dos clientes <span class="q">'+t.grupo.length+'</span></h2>'+
          t.grupo.map((p,i)=>ficha(p,i,t)).join('')+'</section>');
      if(foco)buscar(t,'[name="'+foco+'"]')?.focus();
      analisar(t);
      if(t.comercial)comercial.retornos(t);
    }
    async function carregar(t,id,n){
      const [det]=await Promise.all([detalhe(id,true),carregarPromo()]);
      if(!ativo(t,n))return;
      if(det?.id!==id||!Array.isArray(det.dados?.unidades)||S.det.get(id)?.v!==det||!S.det.get(id)?.em)throw Error('estoque');
      promoNoDet(id,det);
      return det;
    }
    async function analisar(t){
      const n=++t.ciclo,el=buscar(t,'#dm-painel');
      t.resultado=null;
      t.plano='tabela';
      if(!t.rascunho&&!t.grupo.some(confirmado)){
        el.innerHTML='<h2 class="t-2">Pronto para simular?</h2>'+nota('Abra um rascunho abaixo para testar os limites ou confirme o cliente com o Gênio para analisar o grupo.');
        return;
      }
      el.innerHTML='<p role="status">Conferindo estoque, preços e fluxos…</p>';
      if(t.rascunho)el.scrollIntoView({block:'start'});
      try{
        const det=await carregar(t,t.projeto,n);
        if(!det||!ativo(t,n))return;
        if(t.gestao&&S.admin!==true)return falha(t,'Acesso à equipe indisponível.');
        if(!promoRecente()||S.offline)throw Error('promo');
        const ids=new Set(t.grupo.filter(p=>t.rascunho?p.id===t.rascunho:confirmado(p)).flatMap(p=>p.unidades));
        t.unidades=unidadesDoProjeto(det,t.modo,ctx,ids);
        t.estoque=det;
        calcular(t);
      }catch{
        if(ativo(t,n))el.innerHTML=aviso('Não foi possível conferir o estoque, as promoções e o fluxo para esta simulação. Os dados da demanda estão preservados.')+botao('recalcular','Tentar novamente');
      }
    }
    function calcular(t){
      t.resultado=simular(t.grupo,t.unidades,diaKey(Date.parse(t.agora)),t.desconto,t.rascunho,root.FortalDemanda);
      if(!t.resultado||t.resultado.ignorados)throw Error('perfis');
      buscar(t,'#dm-painel').innerHTML=painel(t);
    }
    function editar(t,p={}){
      ++t.ciclo;
      t.editando=p;
      t.requisicao=null;
      t.detalhe=null;
      t.resultado=t.rascunho=null;
      const projetos=[...S.P].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
      t.box.innerHTML=formulario(projetos,p);
      const f=buscar(t,'form');
      if(p.estado==='confirmada')f.querySelector('.dm-cab').insertAdjacentHTML('afterend',
        nota('Os limites anteriores continuam ativos até você confirmar o novo rascunho com o Gênio para o mesmo cliente, empreendimento e tabela.'));
      f.querySelector('h2').focus();
      if(p.projeto)lerProjeto(t,p.modo,p.unidades||[]);
    }
    async function lerProjeto(t,modo,selecionadas=[]){
      const n=++t.ciclo,f=buscar(t,'form'),el=buscar(t,'#dm-unidades'),id=f.elements.projeto.value,sel=f.elements.modo;
      t.detalhe=null;
      sel.disabled=true;
      sel.innerHTML='<option value="">Escolha o projeto</option>';
      f.querySelector('button[type="submit"]').disabled=!!id;
      el.innerHTML=id?'<p role="status">Buscando unidades disponíveis…</p>':'';
      if(!id)return;
      try{
        const det=await carregar(t,id,n);
        if(!det||!ativo(t,n))return;
        t.detalhe=det;
        const campos=precosCampos(det).filter(x=>Object.hasOwn(modos,x.k));
        if(!campos.length){el.innerHTML=aviso('Neste projeto não há tabela parcelada ou associativa compatível. Selecione outro empreendimento.');return;}
        sel.innerHTML=campos.map(x=>opcao(x.k,x.label||modos[x.k],modo)).join('');
        sel.disabled=false;
        exibirUnidades(t,selecionadas);
        f.querySelector('button[type="submit"]').disabled=false;
      }catch{if(ativo(t,n))el.innerHTML=aviso('Não foi possível consultar o estoque. Tente novamente sem fechar o formulário.')+botao('recarregar','Consultar estoque');}
    }
    function exibirUnidades(t,selecionadas){
      const f=buscar(t,'form'),el=buscar(t,'#dm-unidades'),modo=f.elements.modo.value;
      const livres=unidadesDoProjeto(t.detalhe,modo,ctx).filter(x=>x.status==='disponivel');
      livres.sort((a,b)=>Number(selecionadas.includes(b.id))-Number(selecionadas.includes(a.id))||a.id.localeCompare(b.id,'pt-BR',{numeric:true}));
      const qtd=livres.filter(x=>selecionadas.includes(x.id)).length,precosOk=promoRecente();
      el.innerHTML=(precosOk?'':aviso('Promoções sem confirmação. Registre a demanda agora e atualize antes de simular.'))+
        (selecionadas.length>qtd?aviso('Algumas unidades saíram da seleção. Confira as opções disponíveis.'): '')+
        (!livres.length?nota('Sem unidades livres com preço e identificação conferidos nesta tabela.'):'<div class="dm-cab"><label>Buscar por unidade<input type="search" name="busca"></label>'+
          '<span role="status" id="dm-qtd">'+qtd+' de 40 selecionadas</span></div>'+
          '<div class="dm-grade" role="group" aria-label="Unidades que o cliente aceita">'+livres.map(x=>
            '<label><input name="unidade" type="checkbox" value="'+esc(x.id)+'"'+(selecionadas.includes(x.id)?' checked':'')+'><span><b>'+esc(x.id)+'</b> · '+fmt(x.area)+' m²'+
            (precosOk?'<small>'+reais(x.preco)+'</small>':'')+(!x.fluxo||x.fluxo.bloqueado||x.fluxo.src!=='T'?'<small>Fluxo sob consulta</small>':'')+'</span></label>').join('')+
          '<p hidden>Nenhuma unidade encontrada.</p></div>'+nota('Escolha até 40 opções. A simulação considera apenas fluxos originais com valores e datas conferidos.'));
    }
    function erro(t,msg,campo){
      const alvo=buscar(t,'.dm-erro'),input=campo&&buscar(t,'[name="'+campo+'"]');
      if(alvo){
        alvo.textContent=msg;
        if(input){
          input.closest('details')?.setAttribute('open','');
          input.setAttribute('aria-invalid','true');
          input.setCustomValidity(msg);
          input.reportValidity();
        }else alvo.focus();
      }
    }
    async function alterar(t,acao,dados){
      if(t.ocupado)return;
      const n=++t.ciclo;
      t.ocupado=true;
      t.box.setAttribute('aria-busy','true');
      const controles=[...t.box.querySelectorAll('input:enabled,select:enabled,textarea:enabled,button:enabled')];
      for(const el of controles)el.disabled=true;
      try{
        const r=await consulta(t,acao,dados);
        if(!ativo(t,n))return;
        if(!r?.ok||r.erro)return erro(t,r?.erro||'Não foi possível concluir. Atualize as demandas e tente novamente.');
        if(acao==='salvar'){
          const p=r.perfil;
          if(!p?.id||p.estado!=='pendente'||!Array.isArray(p.unidades))throw Error('perfil');
          t.perfis=[p,...t.perfis.filter(x=>x.id!==p.id)];
          t.projeto=p.projeto;
          t.modo=p.modo;
          t.whats=r.whats;
          t.vinculado=r.vinculado===true;
          t.agora=r.agora||p.atualizado;
        }else t.perfis=t.perfis.filter(x=>x.id!==dados.id);
        mostrar(t);
        const alvo=buscar(t,acao==='salvar'?'.dm-ficha':'h1');
        if(alvo){
          alvo.setAttribute('tabindex','-1');
          alvo.focus();
          alvo.scrollIntoView({block:'start'});
        }
      }catch{
        if(ativo(t,n))erro(t,'Sem confirmação da gravação. Consulte suas demandas antes de repetir a ação.');
      }finally{
        t.ocupado=false;
        t.box.removeAttribute('aria-busy');
        for(const el of controles)el.disabled=false;
      }
    }
    function salvar(t,f){
      if(!ativo(t)||!t.editando||t.gestao||t.ocupado)return;
      const d=new FormData(f),vs=d.getAll('valorMes');
      const {perfil,campo,msg}=validar({...Object.fromEntries(d),unidades:d.getAll('unidade'),meses:d.getAll('mes').map((m,i)=>[m,vs[i]])});
      if(!perfil)return erro(t,msg,campo);
      if(!t.detalhe||t.detalhe.id!==perfil.projeto)return erro(t,'Consulte o estoque antes de salvar.');
      if(t.editando.id)Object.assign(perfil,{id:t.editando.id,atualizado:t.editando.atualizado});
      else if(root.crypto?.randomUUID){
        const chave=JSON.stringify(perfil);
        if(t.requisicao?.chave!==chave)t.requisicao={chave,id:root.crypto.randomUUID()};
        perfil.requisicao=t.requisicao.id;
      }
      return alterar(t,'salvar',perfil);
    }
    function entrada(t,el){
      if(!ativo(t)||t.ocupado)return;
      if(el.name==='busca'){
        const q=el.value.trim().toLowerCase(),opts=buscar(t,'.dm-grade').querySelectorAll('input');
        let visiveis=0;
        for(const u of opts){
          u.parentNode.hidden=!u.value.toLowerCase().includes(q);
          if(!u.parentNode.hidden)visiveis++;
        }
        buscar(t,'.dm-grade p').hidden=!!visiveis;
      }
      if(t.editando){
        buscar(t,'.dm-erro').textContent='';
        for(const item of t.box.querySelectorAll('[aria-invalid]')){
          item.removeAttribute('aria-invalid');
          item.setCustomValidity('');
        }
      }
    }
    function mudar(t,el){
      if(!ativo(t)||t.ocupado)return;
      if(!autorizado(t))return;
      if(t.memoria)return comercial?.mudar(t,el);
      if(el.name==='filtro-projeto'){t.projeto=el.value;mostrar(t,el.name);}
      if(el.name==='filtro-modo'){t.modo=el.value;mostrar(t,el.name);}
      if(el.name==='projeto')lerProjeto(t);
      if(el.name==='modo')exibirUnidades(t,[...t.box.querySelectorAll('[name="unidade"]:checked')].map(x=>x.value));
      if(el.name==='unidade'){
        const n=t.box.querySelectorAll('[name="unidade"]:checked').length;
        if(n>40)el.checked=false;
        buscar(t,'#dm-qtd').textContent=n>40?'Limite de 40 unidades atingido':n+' de 40 selecionadas';
      }
    }
    function autorizado(t){
      if(!t.gestao||t.admin&&S.admin===true)return true;
      falha(t,'Consulte novamente os dados da equipe.');
      return false;
    }
    async function clicar(t,b){
      if(!b||!ativo(t)||t.ocupado||!autorizado(t))return;
      const {dm,i,k}=b.dataset,p=t.grupo[+i];
      if(dm.startsWith('cm-')&&t.comercial&&!t.gestao)return comercial.clicar(t,dm,i);
      if(dm==='pessoal')return listar(t);
      if(dm==='gestao'&&t.admin&&S.admin===true)return listar(t,true);
      if(dm==='atualizar')return listar(t,t.gestao);
      if(dm==='voltar'||dm==='cancelar'){mostrar(t);buscar(t,'h1').focus();return;}
      if(dm==='recalcular')return analisar(t);
      if(!t.gestao){
        if(dm==='novo')return editar(t,{projeto:t.projeto,modo:t.modo});
        if(dm==='recarregar')return lerProjeto(t,t.editando?.modo,t.editando?.unidades);
        if(dm==='adicionar-mes'){
          const meses=buscar(t,'#dm-meses');
          if(meses.children.length>=36)return erro(t,'Use até 36 meses específicos.');
          meses.insertAdjacentHTML('beforeend',linhaMes());
          meses.lastElementChild.querySelector('input').focus();
          return;
        }
        if(dm==='tirar-mes'){b.closest('.dm-mes').remove();buscar(t,'[data-dm="adicionar-mes"]').focus();return;}
        if(dm==='arquivar'&&p)return alterar(t,'arquivar',{id:p.id,atualizado:p.atualizado});
        if(dm==='revisar'&&p&&confirmado(p))return editar(t,{...p,id:null});
        if(p?.estado==='pendente'){
          if(dm==='editar')return editar(t,p);
          if((dm==='vincular'||dm==='comando')&&codGenio(p)){
            t.conferirVinculo=true;
            if(dm==='comando')return copiar(codGenio(p));
            return;
          }
          if(dm==='simular'){t.rascunho=p.id;return analisar(t);}
        }
      }
      if(!t.resultado||!['copiar','plano','desconto'].includes(dm))return;
      const n=t.ciclo;
      if(dm==='copiar'&&t.gestao){
        const ok=await ehAdmin(true);
        if(!ativo(t,n))return;
        if(!ok||S.admin!==true)return falha(t,'Não foi possível confirmar seu acesso à equipe.');
      }
      const ref=S.det.get(t.projeto);
      if(!promoRecente()||!ref?.em||ref.v!==t.estoque||Date.now()-ref.em>=300000||S.offline||
         diaKey(Date.now())!==diaKey(Date.parse(t.agora))){
        buscar(t,'#dm-painel').innerHTML=aviso('A consulta expirou. Atualize as demandas e confira o estoque novamente.')+botao('atualizar','Atualizar demandas');
        t.resultado=null;
        return;
      }
      if(dm==='copiar'&&!t.rascunho){
        const texto=resumo(t.nome,t.modo,t.agora,t.resultado,t.plano,t.desconto);
        if(texto)return copiar(texto,'Resumo copiado para revisão.');
      }
      if(dm==='desconto'){
        const el=buscar(t,'[name="desconto"]'),v=el.value.trim(),d=dinheiro(v);
        if(!/^\d+(?:[,.]\d{1,2})?$/.test(v)||!Number.isFinite(d)||d<=0||d>100){
          buscar(t,'.dm-desconto .dm-erro').textContent='Use de 0,01% a 100%, com até duas casas decimais.';
          el.focus();
          return;
        }
        t.desconto=d;
        t.plano='desconto';
        calcular(t);
      }else if(dm==='plano'&&Object.hasOwn(planos,k)){
        t.plano=k;
        buscar(t,'#dm-painel').innerHTML=painel(t);
      }
      buscar(t,'[data-dm="plano"][aria-pressed="true"]')?.focus({preventScroll:true});
    }
    function tela(){
      if(atual&&ativo(atual)&&(atual.editando||atual.ocupado||atual.memoria))return null;
      limpar();
      const hash=location.hash;
      pos.push(()=>{
        const box=document.getElementById('dm36');
        if(!box||!S.cod||location.hash!==hash)return;
        const qs=new URLSearchParams(hash.split('?')[1]||'');
        const t=atual={box,hash,geracao:S.geracao,codigo:S.cod,dono:dono(),ciclo:0,grupo:[],projeto:qs.get('p'),unidade:qs.get('u'),comparar:qs.get('comparar'),desconto:2};
        box.onclick=e=>clicar(t,e.target.closest('[data-dm]'));
        box.onchange=e=>mudar(t,e.target);
        box.oninput=e=>entrada(t,e.target);
        box.onsubmit=e=>{e.preventDefault();return e.target.id==='cm-form'?comercial?.salvar(t,e.target):salvar(t,e.target);};
        listar(t,false,true);
      });
      return '<section id="dm36" class="dm36"><p role="status">Consultando demandas…</p></section>';
    }
    function voltar(){
      const t=atual;
      if(!t||document.visibilityState==='hidden')return;
      if(!ativo(t)){limpar();return;}
      // Só consultar após uma ação explícita. Abertura do WhatsApp nunca confirma o vínculo.
      if(t.conferirVinculo&&!t.gestao&&!t.editando&&!t.ocupado)listar(t);
    }
    root.document?.addEventListener?.('visibilitychange',voltar);
    root.addEventListener?.('pageshow',voltar);
    root.addEventListener?.('hashchange',()=>{if(atual&&atual.hash!==location.hash)limpar();});
    return {tela,limpar};
  }
  const api=Object.freeze({instalar});
  if(typeof module!=='undefined'&&module.exports)module.exports={...api,dinheiro,validar,linkGenio,unidadesDoProjeto,simular,resumo,agrupar,ficha,painel,formulario};
  else root.EspelhosDemanda=api;
})(globalThis);
