// Guel no Espelhos. O estado da comparação só existe na folha de simulação.
(function (root) {
  'use strict';
  const cent = x => Math.round(x * 100);
  const valido = x => Number.isFinite(x) && x >= 0 && x <= 1e10;
  const numero = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const moeda = v => v == null ? '—' : v.toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
  const percentual = v => numero(v) + '%';

  // O fluxo personalizado é texto livre. Não presumir que "saldo" seja financiamento.
  function tipo(nome) {
    const t = String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    if (/^(financiamento|repasse bancario)\b/.test(t)) return 'fin';
    if (/^(ato|entrada|sinal|a vista)\b/.test(t)) return 'ato';
    if (/^mens(al|ais)\b/.test(t)) return 'mensal';
    if (/^(chaves|habite[ -]?se|entrega das chaves)\b/.test(t)) return 'chaves';
    if (/^(anual|anuais|semestral|semestrais|intermediaria|intermediarias|reforco|reforcos)\b/.test(t)) return 'inter';
    return 'outros';
  }

  function resumo(plano) {
    const ls = plano?.linhas;
    if (!Array.isArray(ls) || !ls.length || ls.length > 8 || plano.bloqueado || plano.aprox || !valido(plano.total) || !plano.total) return null;
    const partes = {entrada:0, mensais:0, reforcos:0, chaves:0, financiado:0, outros:0};
    const series = [];
    for (const l of ls) {
      if (!l || !Number.isSafeInteger(l.n) || l.n < 1 || l.n > 480 || !valido(l.v) || !l.v || Math.abs(cent(l.v)/100-l.v)>1e-6) return null;
      const valor = cent(l.v) * l.n;
      if (['ato','sinal','parc'].includes(l.t)) partes.entrada += valor;
      else if (l.t === 'fin') partes.financiado += valor;
      else if (['chaves','habite'].includes(l.t)) partes.chaves += valor;
      else if (['anual','semestral','inter','unica'].includes(l.t)) partes.reforcos += valor;
      else if (l.t === 'mensal' || (l.t === 'pos' && /\bmens(al|ais)\b/i.test(l.rot))) {
        partes.mensais += valor;
        const d = /^(\d{4})-(0[1-9]|1[012])(?:-|$)/.exec(l.d || '');
        const inicio = d ? 12 * +d[1] + +d[2] : /^[1-9]\d{0,2}$/.test(l.ini) ? +l.ini : null;
        series.push({inicio, fim:inicio+l.n, parcela:cent(l.v)});
      } else partes.outros += valor;
    }
    const soma = Object.values(partes).reduce((s,x) => s+x,0);
    if (soma !== cent(plano.total)) return null;
    // Somar séries simultâneas. Sem marcos comparáveis, mostrar só um limite superior.
    const incerto = series.length > 1 && series.some(x => !x.inicio || (x.inicio < 1000) !== (series[0].inicio < 1000));
    const pico = Math.max(0, ...series.map(x => series.reduce((s,y) =>
      s + ((incerto || (x.inicio >= y.inicio && x.inicio < y.fim)) ? y.parcela : 0), 0)));
    for (const k in partes) partes[k] /= 100;
    return {...partes, pico:pico/100, incerto, total:soma/100};
  }

  function orcamento(fluxo, extras, teto, saldo) {
    return {
      aporte: fluxo && !fluxo.outros && valido(extras) ? (cent(fluxo.total)-cent(fluxo.financiado)+cent(extras))/100 : null,
      margem: fluxo?.mensais && valido(teto) ? (cent(teto)-cent(fluxo.pico))/100 : null,
      complemento: Number.isFinite(saldo) ? Math.max(0, -cent(saldo))/100 : null
    };
  }

  function opcoes(ctx, p, det, a) {
    if (!a || a[6] !== 'disponivel' || det?.id !== p?.id || ctx.gradeDivergente(det,a) ||
        ctx.emConferencia?.(det,a) || ctx.feAberto(p.id,a[0]) ||
        det.dados.unidades.filter(u => u && String(u[0]) === String(a[0])).length !== 1) return [];
    const lista = [];
    for (const c of ctx.precosCampos(det)) {
      const promo = a[7]?._promo;
      const oferta = c.k === 'pv' && +promo?.ov > 0 && /^à vista/i.test(promo.ob || '');
      const preco = oferta ? +promo.ov : ctx.precoU(a,c.k);
      if (!valido(preco) || !preco) continue;
      const label = oferta ? 'Oferta à vista' : c.label || c.k;
      if (c.k === 'pv') {
        lista.push({k:c.k, label, preco, total:preco, linhas:[{t:'ato', n:1, v:preco, rot:'À vista'}]});
        continue;
      }
      const fx = ctx.fluxoDe(det,a,c.k);
      const aviso = [fx?.aviso, det.info?.fluxo?.correcao || det.dados.tabela?.correcao].filter(Boolean).join(' ');
      lista.push({...fx, k:c.k, label:(fx?.src === 'I' ? 'Simulação · ' : '') + label, aviso, preco});
    }
    const pers = ctx.persAtual(det,a,ctx.persDe(p.id,a[0]));
    if (pers && !ctx.erroPers(pers)) {
      const linhas = pers.linhas.map(l => ({n:+l.q, v:+l.valor, rot:l.nome, quando:l.quando, t:tipo(l.nome)}));
      const total = linhas.reduce((s,l) => s + cent(l.v) * l.n,0) / 100;
      lista.push({k:'pers',label:'Fluxo personalizado',preco:total,total,linhas,
        aviso:'Proposta local sujeita à aprovação. Confira a classificação das parcelas e os vencimentos.'});
    }
    return lista;
  }

  function iniciar(ctx) {
    const {d,p,det,el,unidade,iaNumero,iaRendimento,esc} = ctx;
    if (!p || !det || !el('un') || d.querySelector('.guel')) return;
    const item = (k,v) => '<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>';
    const campo = (k,nome) => '<label class="campo"><span>'+esc(nome)+'</span><input id="gu-'+k+'" inputmode="decimal" autocomplete="off" maxlength="18"></label>';
    const condicao = k => '<label class="campo" hidden id="gu-box-'+k+'">Condição de compra<select id="gu-modo-'+k+'"></select></label><div id="gu-plano-'+k+'"></div>';
    const gu = k => d.querySelector('#gu-'+k);
    const valores = ['extras','aluguel','ocup','taxa','fixos','divida'];
    const rotulos = ['Mobília, obra e aquisição (R$)','Diária (R$)','Ocupação média (%)','Taxas sobre a receita (%)','Custos por mês (R$)','Prestação mensal (R$)'];
    el('origem').insertAdjacentHTML('afterend','<section class="guel"><h3>Guel · Plano de compra</h3>'+condicao('a')+
      campo('teto','Teto para parcelas mensais (R$) · opcional')+'<div role="status" id="gu-custo-a"></div></section>');
    el('saida').insertAdjacentHTML('afterend','<div class="guel" id="gu-saldo" hidden></div>'+
      '<details class="guel gu-comp" id="gu-comparar"><summary>Comparar com outro imóvel</summary>'+
      '<label class="campo">Segundo projeto<select id="gu-projeto"></select></label>'+
      '<label class="campo">Segunda unidade livre<select id="gu-un"></select></label>'+
      '<p class="ia-nota" role="status" id="gu-estado"></p><div id="gu-b" hidden>'+condicao('b')+
      '<button type="button" class="btn btn-peq" id="gu-copiar">Usar as mesmas premissas de locação e custos</button>'+
      '<div class="ia-rend-grid"><label class="campo">Tipo de aluguel<select id="gu-tipo"><option value="dia">Por diária</option><option value="mes">Mensal</option></select></label>'+
      valores.map((k,i)=>campo(k,rotulos[i])).join('')+'</div><div id="gu-custo-b"></div></div>'+
      '<div id="gu-resultado" aria-live="polite"></div></details>');
    let projetoB, detB, unidadesB=[], pedido=0;
    const planos = {};
    const atual = k => planos[k]?.[gu('modo-'+k).value];
    const outra = () => gu('un').value === '' ? null : unidadesB[+gu('un').value];
    const vinculo = k => {
      const op = atual(k);
      return op && (k==='b' || cent(iaNumero(el('preco').value))===cent(op.preco)) ? op : null;
    };

    function importar(k) {
      if (k !== 'a' || !unidade()) return;
      const op = atual('a');
      el('preco').value = op ? numero(op.preco) : '';
      el('origem').textContent = op ? op.label+' · '+moeda(op.preco)+'. Preço editável.' : 'Condição indisponível ou em revisão. Use somente um valor manual confirmado.';
      ctx.calcular();
    }
    function selecionar(k,projeto,info,a) {
      const lista = planos[k] = a ? opcoes(ctx,projeto,info,a) : [];
      const modo = a ? ctx.modoTabela(projeto,info) : '';
      gu('box-'+k).hidden = !lista.length;
      const ausente = k==='a' && lista.length && !lista.some(x=>x.k===modo);
      gu('modo-'+k).innerHTML = (ausente ? '<option value="">Sem preço nesta modalidade. Escolha outra.</option>' : '') +
        lista.map((x,i)=>'<option value="'+i+'"'+(x.k===modo?' selected':'')+'>'+esc(x.label+' · '+moeda(x.preco))+'</option>').join('');
      importar(k);
    }
    function mostrarPlano(k) {
      const op = vinculo(k), f = resumo(op), box = gu('plano-'+k);
      if (!op) box.textContent = atual(k) ? 'Preço manual. As parcelas do fluxo original foram desvinculadas.' : '';
      else {
        const nota = op.aviso ? '<p class="ia-nota">'+esc(op.aviso)+'</p>' : '';
        const parcelas = f ? '<details><summary>Parcelas e vencimentos · '+moeda(f.total)+'</summary><dl>'+
          op.linhas.map(l => item([l.rot || ctx.ROT_FLUXO[l.t] || 'Parcela',l.quando || ctx.fxQuando(l)].filter(Boolean).join(' '), l.n+' × '+moeda(l.v))).join('')+'</dl></details>' :
          '<p class="ia-nota">Somente o preço. Confirme o fluxo antes de apresentar as parcelas.</p>';
        box.innerHTML = parcelas+nota;
      }
    }
    function calcular(k,teto) {
      const A = k==='a', op = vinculo(k), f = resumo(op), ler = A ? el : gu;
      const v={preco:A ? iaNumero(el('preco').value) : op?.preco, mensal:ler('tipo').value==='mes'};
      for (const nome of valores) v[nome]=iaNumero(ler(nome).value);
      const r = iaRendimento(v), orc = orcamento(f,v.extras,teto,r?.saldo);
      let h = '';
      if (f) {
        const itens = [['Entrada e ato',f.entrada],['Pico das mensais'+(f.incerto?' (estimado)':''),f.pico],['Reforços',f.reforcos],['Chaves',f.chaves],['Saldo a financiar',f.financiado],['Outras parcelas',f.outros],['Aporte próprio com extras',orc.aporte]];
        h = '<dl>'+itens.filter(([,x]) => x!=null && x>0).map(([t,x])=>item(t,moeda(x))).join('')+'</dl>';
        if (f.incerto) h += '<p class="ia-nota">Sem datas comparáveis, o pico soma as séries mensais como se coincidissem.</p>';
        if (f.outros) h += '<p class="ia-nota">Confirme quais parcelas serão financiadas para apurar o aporte próprio.</p>';
        if (f.financiado && !v.divida) h += '<p class="gu-alerta">Prestação do financiamento excluída. Informe a parcela mensal para descontá-la da renda.</p>';
        if (orc.margem!=null) h += '<p class="'+(orc.margem<0?'gu-alerta':'')+'">'+
          (orc.margem<0?'Acima do teto em ':'Folga no teto de ')+moeda(Math.abs(orc.margem))+' nas mensais.</p>';
        h += '<p class="ia-nota">O teto considera apenas as séries mensais. Planeje a entrada, os reforços, as chaves e o financiamento à parte. Confira índices e datas. O aporte inclui parcelas próprias e extras.</p>';
      }
      if (teto!=null && !valido(teto)) h += '<p class="gu-alerta">Revise o teto mensal. Use um valor positivo ou zero.</p>';
      gu('custo-'+k).innerHTML = h;
      return {r,orc,op,f,v};
    }
    function atualizar() {
      const teto = gu('teto').value.trim()==='' ? null : iaNumero(gu('teto').value);
      const A=calcular('a',teto);
      gu('saldo').hidden=!A.r;
      gu('saldo').innerHTML=A.r ? '<h3>Guel · Depois da prestação</h3><dl>'+
        item('Saldo em 12 meses',moeda(A.r.saldo*12))+item('Complemento necessário por mês',moeda(A.orc.complemento))+'</dl>'+
        '<p class="ia-nota">Após o início da locação, com ocupação média e custos constantes. Confira os valores zerados antes de apresentar.</p>' : '';
      const out=gu('resultado');
      out.textContent='';
      if (!gu('comparar').open || !outra()) return;
      const B=calcular('b',teto);
      if (!A.op || !B.op) { out.textContent='Selecione duas unidades com preços vinculados.'; return; }
      if (p.id===projetoB.id && String(unidade()[0])===String(outra()[0])) { out.textContent='Escolha uma unidade diferente para comparar.'; return; }
      const cab = (proj,a,op) => '<th scope="col">'+esc(proj.nome)+'<br>'+esc('Un. '+a[0]+' · '+op.label)+'</th>';
      const tr = (nome,fn,fmt=moeda) => '<tr><th scope="row">'+esc(nome)+'</th>'+[A,B].map(x=>'<td>'+fmt(fn(x))+'</td>').join('')+'</tr>';
      out.innerHTML='<table><caption>Comparação das unidades</caption><thead><tr><th scope="col">Indicador</th>'+
        cab(p,unidade(),A.op)+cab(projetoB,outra(),B.op)+'</tr></thead><tbody>'+tr('Compra',x=>x.v.preco)+tr('Aporte com extras',x=>x.orc.aporte)+
        tr('Pico das mensais',x=>x.f?.pico)+tr('Saldo a financiar',x=>x.f?.financiado)+
        (A.r && B.r ? tr('Líquido operacional por mês',x=>x.r.operacional)+tr('Retorno operacional anual',x=>x.r.anual,percentual)+
          tr('Saldo mensal após prestação',x=>x.r.saldo)+tr('Complemento por mês',x=>x.orc.complemento)+
          tr('Ocupação 10 p.p. menor¹',x=>x.r.cenarios[0].saldo)+tr('Ocupação 10 p.p. maior¹',x=>x.r.cenarios.at(-1).saldo) : '')+
        '</tbody></table><p class="ia-nota">'+(A.r && B.r ? '¹ Saldo mensal com a ocupação limitada entre 0% e 100%. Cada unidade usa suas premissas.':'Preencha a locação e os custos de ambas para comparar os retornos.')+' Valores sem confirmação de disponibilidade em tempo real.</p>';
    }
    function selecionarB() {
      const b=outra();
      selecionar('b',projetoB,detB,b);
      gu('b').hidden=!atual('b');
      mostrarPlano('b');
      gu('estado').textContent = !b || atual('b') ? '' : 'Unidade sem preço ou em revisão. Selecione outra.';
      for (const k of valores) gu(k).value = ['aluguel','ocup'].includes(k) ? '' : '0';
      atualizar();
    }
    async function carregarB() {
      const id=gu('projeto').value, seq=++pedido;
      projetoB=ctx.projetos.get(id); detB=null; unidadesB=[];
      gu('un').innerHTML='<option value="">Escolha a unidade</option>';
      gu('un').disabled=true;
      selecionarB();
      gu('estado').textContent='Consultando unidades…';
      try {
        const info=id===p.id ? det : await ctx.detalhe(id,true);
        if(seq!==pedido || !d.isConnected) return;
        if(info?.id!==id || !Array.isArray(info.dados?.unidades)) throw Error();
        detB=info;
        unidadesB=info.dados.unidades.filter(a=>a && a[6]==='disponivel');
        gu('un').insertAdjacentHTML('beforeend',unidadesB.map((a,i)=>'<option value="'+i+'">'+esc('Un. '+a[0])+'</option>').join(''));
        gu('un').disabled=!unidadesB.length;
        gu('estado').textContent=unidadesB.length?'':'Nenhuma unidade livre neste projeto.';
      } catch (_) {
        if(seq===pedido && d.isConnected) gu('estado').textContent='Falha na consulta. Escolha outro projeto ou tente novamente com conexão.';
      }
    }
    gu('comparar').addEventListener('toggle',()=>{
      if (!gu('comparar').open) return;
      if (!gu('projeto').options.length) {
        gu('projeto').innerHTML = [...ctx.projetos.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))
          .map(x=>'<option value="'+esc(x.id)+'"'+(p.id===x.id?' selected':'')+'>'+esc(x.nome)+'</option>').join('');
        carregarB();
      } else atualizar();
    });
    gu('projeto').onchange=carregarB;
    gu('un').onchange=selecionarB;
    const rotuloB=()=>{ gu('aluguel').previousElementSibling.textContent=gu('tipo').value==='mes'?'Aluguel por mês (R$)':'Diária (R$)'; };
    gu('tipo').onchange=()=>{rotuloB(); gu('aluguel').value='';};
    gu('copiar').onclick=()=>{
      for (const k of ['tipo',...valores]) gu(k).value=el(k).value;
      rotuloB(); atualizar();
    };
    d.addEventListener('change',e=>{
      if(e.target===el('un')) selecionar('a',p,det,unidade());
      if(e.target===gu('modo-a')) importar('a');
      if([el('un'),gu('modo-a'),el('preco')].includes(e.target)) mostrarPlano('a');
      if(e.target===gu('modo-b')) mostrarPlano('b');
      atualizar();
    });
    d.addEventListener('input',e=>{
      if(e.target.tagName!=='INPUT')return;
      if(e.target===el('preco')) mostrarPlano('a');
      atualizar();
    });
    selecionar('a',p,det,unidade()); mostrarPlano('a'); atualizar();
  }
  const api = { iniciar, resumo, orcamento, opcoes, tipo };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FortalGuel = { iniciar };
})(globalThis);
