/* A memória pertence à carteira do aparelho. Nenhuma consulta individual em gestão. */
'use strict';
(function(root){
  const resultados={contato:'Contato',agendamento:'Agendamento',visita:'Visita',proposta:'Proposta',objecao:'Objeção',venda:'Venda',perda:'Perda'};
  const abordagens={fluxo:'Fluxo de pagamento',comparativo:'Comparativo',visita:'Visita',rentabilidade:'Rentabilidade',desconto:'Desconto',outra:'Outra'};
  const respostas={negociar:'Cliente quer negociar',visita:'Cliente pediu uma visita',recusar:'Cliente recusou a opção',duvida:'Cliente tem uma dúvida'};
  const links={criada:'Link de proposta criado',revogada:'Link de proposta revogado'};
  const limites={entrada:'Entrada',mensal:'Mensal',chaves:'Chaves',financiamento:'Financiamento',preco:'Preço máximo',junho:'Junho',dezembro:'Dezembro'};
  const encerra=k=>k==='venda'||k==='perda';
  const referencia=v=>typeof v==='string'&&/^[A-F0-9]{8}$/.test(v);
  const dataValida=v=>typeof v==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
  const dia=v=>dataValida(v)?v.split('-').reverse().join('/'):'Sem data';
  const ordenar=(a,b)=>Date.parse(b.em)-Date.parse(a.em);
  const escolhido=(p,t)=>!t.gestao&&p?.estado==='confirmada'&&p.cliente&&referencia(p.ref)&&t.perfis.includes(p);
  function validar(d,hoje){
    if(!Object.hasOwn(resultados,d.resultado))return 'Informe o resultado do atendimento.';
    if(!Object.hasOwn(abordagens,d.abordagem))return 'Escolha a abordagem usada.';
    if(d.detalhe.length>240||/@|(?:\d[. +()/-]*){10}/.test(d.detalhe))return 'Use até 240 caracteres e retire telefone, e-mail ou documento.';
    if(d.retorno&&encerra(d.resultado))return 'Retire o retorno para encerrar a demanda.';
    if(d.retorno&&(!dataValida(d.retorno)||d.retorno<hoje))return 'Escolha hoje ou uma data futura para o retorno.';
    return '';
  }
  function agenda(r,t,hoje){
    const ativos=new Map();
    t.perfis.forEach((p,i)=>{if(escolhido(p,t))ativos.set(p.ref,i);});
    const itens=[];
    for(const x of r.perfis){
      if(!x||!ativos.has(x.ref)||!dataValida(x.retorno)||x.retorno>hoje||encerra(x.resultado))continue;
      const i=ativos.get(x.ref),p=t.perfis[i];
      if(p.projeto!==x.projeto)continue;
      ativos.delete(x.ref);
      itens.push({i,p,resultado:x.resultado,retorno:x.retorno});
    }
    return itens.sort((a,b)=>a.retorno.localeCompare(b.retorno));
  }
  function diferencas(p,anterior,reais,motivos){
    if(!anterior)return [];
    const linhas=[];
    for(const [k,nome] of Object.entries(limites)){
      if((p[k]??null)!==(anterior[k]??null))linhas.push(nome+' de '+reais(anterior[k])+' para '+reais(p[k]));
    }
    if(p.motivo!==anterior.motivo)linhas.push('Impedimento de '+(motivos[anterior.motivo]||'Outro')+' para '+(motivos[p.motivo]||'Outro'));
    const antes=new Set(anterior.unidades),agora=new Set(p.unidades);
    const entrou=[...agora].filter(u=>!antes.has(u)),saiu=[...antes].filter(u=>!agora.has(u));
    if(entrou.length)linhas.push('Unidades incluídas · '+entrou.join(', '));
    if(saiu.length)linhas.push('Unidades retiradas · '+saiu.join(', '));
    return linhas;
  }
  function instalar(ctx){
    const {S,rpc,ativo,esc,data,diaKey,modos,motivos,perfilNome,botao,nota,aviso,reais,listar,mostrar,copiar}=ctx;
    const propostas=new WeakMap();
    const nome=id=>S.byId.get(id)?.nome||id;
    const rotulo=(lista,k)=>Object.hasOwn(lista,k)?lista[k]:'';
    const tipoEvento=e=>rotulo(e.evento==='interesse'?respostas:e.evento==='proposta'?links:resultados,e.resultado)||'Atualização';
    const consultar=(t,acao,dados={})=>rpc('espelhos_comercial_37',{p_codigo:t.codigo,p_dono:t.dono,p_acao:acao,p_dados:dados},20000);
    const resposta=r=>r?.ok===true&&!r.erro&&Array.isArray(r.perfis)&&Number.isFinite(Date.parse(r.agora));
    const status=(t,n)=>ativo(t,n)&&!t.gestao&&escolhido(t.memoria,t);
    const diaAtual=r=>diaKey(Date.parse(r.agora));
    const titulo=t=>'<div class="dm-cab"><div><span class="dm-selo">Minha carteira · CRM</span><h1 class="t-1" tabindex="-1">'+esc(perfilNome(t.memoria))+'</h1></div>'+
      botao('cm-voltar','Voltar às demandas')+'</div>';
    function painelAgenda(t,r){
      const hoje=diaAtual(r),itens=agenda(r,t,hoje);
      if(!itens.length)return '<div class="dm-cab"><strong>Retornos da carteira</strong><span class="dm-nota">Sem pendências em '+dia(hoje)+'</span></div>';
      const atrasados=itens.filter(x=>x.retorno<hoje).length;
      return '<details><summary>Retornos da carteira · '+(itens.length-atrasados)+' para hoje · '+atrasados+' em atraso</summary>'+
        '<ul class="cm-lista">'+itens.map(({p,i,retorno,resultado})=>'<li class="dm-cab"><div><strong>'+esc(perfilNome(p))+'</strong>'+
          nota(esc(nome(p.projeto))+' · '+esc(rotulo(resultados,resultado))+' · '+(retorno===hoje?'Hoje':'Em atraso desde '+dia(retorno)))+'</div>'+
          botao('cm-retorno','Abrir atendimento','', 'data-i="'+i+'"')+'</li>').join('')+'</ul></details>';
    }
    async function retornos(t){
      if(!ativo(t)||t.gestao)return;
      const el=t.box.querySelector('#cm-agenda');
      if(!el)return;
      el.innerHTML='<span role="status">Consultando retornos…</span>';
      const atual=()=>ativo(t)&&!t.gestao&&el.isConnected&&t.box.querySelector('#cm-agenda')===el;
      try{
        const r=await consultar(t,'retornos');
        if(!atual())return;
        if(!resposta(r))throw Error('retornos');
        el.innerHTML=painelAgenda(t,r);
      }catch{
        if(atual())el.innerHTML='<div class="dm-cab">'+nota('Não foi possível conferir os retornos da carteira.')+botao('cm-agenda','Consultar de novo')+'</div>';
      }
    }
    function projeto(p,anterior,atual){
      const alteracoes=diferencas(p,anterior,reais,motivos);
      return '<details'+(atual?' open':'')+'><summary>'+esc(nome(p.projeto))+' · '+esc(rotulo(modos,p.modo))+' · '+(p.estado==='confirmada'?'Ativa':'Arquivada')+'</summary>'+
        nota('Atualização em '+data(p.atualizado)+' · '+esc(rotulo(motivos,p.motivo))+' · Unidades '+p.unidades.map(esc).join(', '))+
        '<dl class="dm-tetos">'+Object.entries(limites).filter(([k])=>p[k]!=null).map(([k,v])=>'<div><dt>'+v+'</dt><dd>'+reais(p[k])+'</dd></div>').join('')+'</dl>'+
        (alteracoes.length?'<div class="cm-alteracoes"><strong>O que mudou nesta tabela</strong><ul>'+alteracoes.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'')+'</details>';
    }
    function registro(p,r){
      const menu=(k,t,o)=>'<label>'+t+'<select required name="'+k+'"><option value="">Escolher</option>'+
        Object.entries(o).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')+'</select></label>';
      return '<form id="cm-form" class="dm-caixa" autocomplete="off"><h2 class="t-2">Registrar atendimento</h2>'+
        nota(esc(nome(p.projeto))+' · '+esc(modos[p.modo])+'. Registro do corretor no Espelhos. A etapa do cliente no CRM permanece a mesma.')+
        '<div class="dm-dupla">'+menu('resultado','Resultado',resultados)+menu('abordagem','Abordagem usada',abordagens)+'</div>'+
        '<label>O que ficou combinado? (opcional)<textarea name="detalhe" maxlength="240" rows="2" placeholder="Anote o próximo passo sem dados pessoais."></textarea></label>'+
        '<label class="cm-data">Próximo retorno (opcional)<input type="date" name="retorno" min="'+diaAtual(r)+'" aria-describedby="cm-dica"></label>'+
        '<p id="cm-dica" class="dm-nota">Sem data, o retorno anterior desta demanda será removido.</p>'+
        '<label class="cm-encerrar" hidden><input type="checkbox" name="confirmacao"> Confirmo o encerramento desta demanda. Ela sairá da carteira ativa e dos retornos.</label>'+
        '<div class="dm-erro" role="alert" tabindex="-1"></div><button class="btn btn-pri" type="submit">Registrar atendimento</button></form>';
    }
    function historico(eventos,porRef){
      return '<section class="dm-caixa"><h2 class="t-2">Histórico de atendimento</h2>'+
        (eventos.length?'<ol class="cm-hist">'+eventos.map(e=>'<li><strong>'+esc(tipoEvento(e))+'</strong>'+
          nota([data(e.em),porRef.has(e.ref)?esc(nome(porRef.get(e.ref).projeto)):'',esc(rotulo(abordagens,e.abordagem))].filter(Boolean).join(' · '))+
          (e.detalhe?'<p>'+esc(e.detalhe)+'</p>':'')+(e.retorno?nota('Retorno combinado para '+dia(e.retorno)):'')+'</li>').join('')+'</ol>':
          nota('Sem registros de atendimento para este cliente.'))+'</section>';
    }
    function memoria(t,r,gravado){
      const p=t.memoria;
      if(!resposta(r)||!Array.isArray(r.eventos)||!r.perfis.some(x=>x.ref===p.ref&&x.projeto===p.projeto&&x.modo===p.modo&&x.estado==='confirmada'))throw Error('memoria');
      if(r.perfis.some(x=>!referencia(x.ref)||!Array.isArray(x.unidades)||x.cliente&&x.cliente!==p.cliente))throw Error('perfil');
      const perfis=[...r.perfis].sort((a,b)=>Date.parse(b.atualizado)-Date.parse(a.atualizado));
      const porRef=new Map(perfis.map(x=>[x.ref,x]));
      const eventos=r.eventos.filter(e=>e&&Number.isFinite(Date.parse(e.em))&&(!e.ref||porRef.has(e.ref))).sort(ordenar);
      const ultimo=eventos.find(e=>e.ref===p.ref&&e.evento==='atendimento'&&Object.hasOwn(resultados,e.resultado));
      const pedido=eventos.find(e=>e.ref===p.ref&&e.evento==='interesse');
      const retorno=ultimo?.retorno;
      const proximo=retorno?(retorno<diaAtual(r)?'Retorno em atraso desde ':retorno===diaAtual(r)?'Retorno hoje · ':'Retorno em ')+dia(retorno):'Sem retorno marcado';
      t.hojeComercial=diaAtual(r);
      t.envioComercial=null;
      t.box.innerHTML=titulo(t)+(gravado?'<p class="cm-sucesso" role="status">Atendimento registrado.</p>':'')+
        '<section class="dm-caixa cm-proximo"><div class="dm-cab"><h2 class="t-2">'+proximo+'</h2>'+botao('cm-registrar','Novo atendimento','btn-pri')+'</div>'+
        nota(esc(nome(p.projeto))+' · '+esc(modos[p.modo])+' · '+esc(rotulo(motivos,p.motivo)))+
        (p.condicao?'<p><strong>Condição de avanço</strong> · '+esc(p.condicao)+'</p>':'')+
        (ultimo?'<p><strong>Último resultado</strong> · '+esc(resultados[ultimo.resultado])+' · '+data(ultimo.em)+'</p>'+(ultimo.detalhe?'<p>'+esc(ultimo.detalhe)+'</p>':''):'')+
        (pedido?'<p><strong>Última resposta à proposta</strong> · '+esc(tipoEvento(pedido))+' · '+esc(pedido.detalhe)+' · '+data(pedido.em)+'</p>':'')+'</section>'+
        '<section class="dm-caixa"><h2 class="t-2">Projetos e limites</h2>'+nota('Demandas deste cliente na sua carteira, incluindo as anteriores.')+
        perfis.map((x,i)=>projeto(x,perfis.slice(i+1).find(y=>y.projeto===x.projeto&&y.modo===x.modo),x.ref===p.ref)).join('')+'</section>'+
        historico(eventos,porRef)+registro(p,r);
      t.box.querySelector('h1')?.focus();
    }
    async function abrir(t,p){
      if(!ativo(t)||!escolhido(p,t)||t.ocupado)return;
      const n=++t.ciclo;
      t.memoria=p;
      t.resultado=t.rascunho=t.envioComercial=null;
      t.conferirVinculo=false;
      t.box.innerHTML=titulo(t)+'<p role="status">Consultando a memória do cliente…</p>';
      try{
        const r=await consultar(t,'memoria',{ref:p.ref});
        if(!status(t,n))return;
        memoria(t,r,false);
      }catch{
        if(status(t,n))t.box.innerHTML=titulo(t)+aviso('Não foi possível conferir este cliente na sua carteira. Atualize as demandas ou consulte novamente.')+botao('cm-repetir','Consultar novamente');
      }
    }
    function mudar(t,el){
      if(el.name!=='resultado'||!status(t,t.ciclo))return;
      const fecha=encerra(el.value),f=el.form;
      f.elements.retorno.disabled=fecha;
      f.elements.confirmacao.required=fecha;
      f.elements.confirmacao.checked=false;
      f.querySelector('.cm-encerrar').hidden=!fecha;
      f.querySelector('button[type="submit"]').textContent=fecha?'Registrar e encerrar':'Registrar atendimento';
    }
    async function salvar(t,f){
      const n=t.ciclo;
      if(!status(t,n)||t.ocupado)return;
      const erro=f.querySelector('.dm-erro');
      const falhar=msg=>{erro.textContent=msg;erro.focus();};
      const {resultado,abordagem,detalhe,retorno,confirmacao}=f.elements,fecha=encerra(resultado.value);
      const d={ref:t.memoria.ref,resultado:resultado.value,abordagem:abordagem.value,detalhe:detalhe.value.trim(),retorno:fecha?null:retorno.value||null};
      const msg=validar(d,t.hojeComercial);
      if(msg)return falhar(msg);
      if(fecha&&!confirmacao.checked)return falhar('Confirme o encerramento da demanda.');
      if(!root.crypto?.randomUUID)return falhar('Atualize o navegador e abra o Espelhos em conexão segura para registrar.');
      const chave=JSON.stringify(d);
      if(t.envioComercial?.chave!==chave)t.envioComercial={chave,id:root.crypto.randomUUID()};
      d.requisicao=t.envioComercial.id;
      const controles=[...t.box.querySelectorAll('select:enabled,input:enabled,textarea:enabled,button:enabled')];
      t.ocupado=true;
      erro.textContent='';
      for(const x of controles)x.disabled=true;
      try{
        const r=await consultar(t,'registrar',d);
        if(!status(t,n))return;
        if(!resposta(r)||!Array.isArray(r.eventos))return falhar(r?.erro||'Não foi possível confirmar o registro. Consulte a memória do cliente.');
        if(fecha){
          await listar(t);
          if(ativo(t))t.box.insertAdjacentHTML('afterbegin','<p class="cm-sucesso" role="status">Atendimento registrado e demanda encerrada.</p>');
        }else memoria(t,r,true);
      }catch{
        if(status(t,n))falhar('Não houve confirmação. Tente novamente sem alterar os dados para evitar duplicar o registro.');
      }finally{
        t.ocupado=false;
        for(const x of controles)x.disabled=false;
      }
    }
    function proposta(t,p,i){
      if(!escolhido(p,t))return '';
      const at='data-i="'+i+'"';
      return '<details class="cm-proposta"><summary>Proposta para o cliente</summary>'+
        nota('O link mostra todas as unidades desta demanda com preço de tabela, sem promoções ou fluxo de pagamento. Confirme as condições comerciais antes de negociar.')+
        nota('Quem tiver o link poderá consultar e responder por 48 horas. Gerar outro link desativa o anterior. Nenhuma mensagem é enviada.')+
        '<div data-cm-proposta="'+i+'" aria-live="polite"></div>'+
        botao('cm-criar','Gerar link de proposta','btn-pri',at)+
        '<details><summary>Revogar o link desta demanda</summary>'+nota('A pessoa que recebeu o link perderá o acesso.')+
        botao('cm-revogar','Confirmar revogação','',at)+'</details></details>';
    }
    async function link(t,dm,i){
      const p=t.grupo[i],n=t.ciclo;
      if(!Number.isInteger(i)||!escolhido(p,t)||t.memoria)return;
      const el=t.box.querySelector('[data-cm-proposta="'+i+'"]');
      if(!el)return;
      if(dm==='cm-copiar'){
        const proposta=propostas.get(el);
        if(proposta?.ref===p.ref&&proposta.expira>Date.now())return copiar(proposta.url,'Link da proposta copiado.');
        el.innerHTML=aviso('Este link expirou. Gere outro para continuar.');
        return;
      }
      const acao=dm==='cm-criar'?'criar':'revogar';
      const controles=[...t.box.querySelectorAll('button:enabled,select:enabled')];
      t.ocupado=true;
      for(const x of controles)x.disabled=true;
      propostas.delete(el);
      el.innerHTML=nota(acao==='criar'?'Conferindo as unidades com a tabela…':'Revogando o link…');
      const atual=()=>ativo(t,n)&&el.isConnected&&escolhido(p,t);
      try{
        const r=await rpc('espelhos_link_demanda_37',{p_codigo:t.codigo,p_dono:t.dono,p_acao:acao,p_dados:{ref:p.ref}},20000);
        if(!atual())return;
        if(r?.ok!==true||r.erro){el.innerHTML=aviso(r?.erro||'Não foi possível confirmar a operação.');return;}
        if(acao==='revogar'){el.innerHTML='<p class="cm-sucesso">Link revogado.</p>';return;}
        const expira=Date.parse(r.expira);
        if(typeof r.token!=='string'||!/^[a-f0-9]{64}$/.test(r.token)||!Number.isFinite(expira)||expira<=Date.now())throw Error('proposta');
        const url='https://luizmiguel08.github.io/espelhos/proposta.html#'+r.token;
        propostas.set(el,{url,expira,ref:p.ref});
        el.innerHTML='<div class="cm-link"><strong>Disponível até '+data(r.expira)+' · Brasília</strong><code>'+esc(url)+'</code>'+
          '<div class="dm-linha">'+botao('cm-copiar','Copiar link','', 'data-i="'+i+'"')+
          '<a href="'+url+'" class="btn btn-peq" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Abrir proposta</a></div></div>';
      }catch{
        if(atual())el.innerHTML=aviso('Sem confirmação. Verifique a memória do cliente antes de repetir a operação.');
      }finally{
        t.ocupado=false;
        for(const x of controles)x.disabled=false;
      }
    }
    function clicar(t,dm,i){
      if(!ativo(t)||t.gestao||t.ocupado)return;
      if(['cm-criar','cm-revogar','cm-copiar'].includes(dm))return link(t,dm,+i);
      if(dm==='cm-agenda')return retornos(t);
      if(dm==='cm-retorno')return abrir(t,t.perfis[+i]);
      if(dm==='cm-memoria')return abrir(t,t.grupo[+i]);
      if(!status(t,t.ciclo))return;
      if(dm==='cm-repetir')return abrir(t,t.memoria);
      if(dm==='cm-registrar')return t.box.querySelector('#cm-form [name="resultado"]')?.focus();
      if(dm==='cm-voltar'){
        t.projeto=t.memoria.projeto;
        t.modo=t.memoria.modo;
        const id=t.memoria.id;
        mostrar(t);
        t.box.querySelector('[data-dm="cm-memoria"][data-i="'+t.grupo.findIndex(p=>p.id===id)+'"]')?.focus();
      }
    }
    return {retornos,clicar,salvar,mudar,proposta};
  }
  const api=Object.freeze({instalar});
  if(typeof module!=='undefined'&&module.exports)module.exports={...api,agenda,diferencas,validar,dataValida};
  else root.EspelhosComercial=api;
})(globalThis);
