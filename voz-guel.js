// Guel a partir do comando do Gênio. O link só sugere unidades e premissas.
// A carteira, a modalidade e os preços vêm da sessão atual do Espelhos.
(function (root) {
  'use strict';
  const modalidades = {pp:'Parcelado', pa:'Associativo'};
  const campos = {
    aluguel:'Diária (R$)', ocup:'Ocupação média (%)', taxa:'Taxas sobre a receita (%)',
    fixos:'Despesas mensais (R$)', divida:'Prestação mensal (R$)', extras:'Custos iniciais (R$)'
  };
  const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const numero = x => x.toLocaleString('pt-BR', {maximumFractionDigits:2});
  const pct = x => numero(x) + '%';
  const data = s => new Date(s).toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
  const recente = ms => Number.isFinite(ms) && ms > 0 && Date.now() >= ms && Date.now() - ms < 300000;
  const botao = (acao, nome, classe='') => '<button type="button" class="btn ' + classe + '" data-vg="' + acao + '">' + nome + '</button>';
  const voltar = '<a class="btn btn-fino" href="#/demanda">Espelho da Demanda</a>';
  const falhas = {
    link:'O link está incompleto ou inválido. Peça uma nova simulação ao Gênio.',
    perfil:'Confira o vínculo com o Gênio, a demanda confirmada e as unidades da sua carteira.',
    estoque:'Não foi possível confirmar o estoque e os preços atuais. Atualize a consulta.',
    tabela:'Confira a disponibilidade, a metragem e o fluxo original de todas as unidades escolhidas.',
    expirada:'Os dados mudaram ou a consulta expirou. Consulte novamente e confira as premissas antes de copiar.',
    conexao:'Não foi possível consultar a carteira. Confira sua conexão e tente novamente.',
    versao:'Atualize o Espelhos para carregar as calculadoras do Guel e da demanda.'
  };
  function pedido(hash) {
    if (typeof hash !== 'string' || !/^#\/guel-demanda\?[^?#]+$/.test(hash) || hash.length > 250) return null;
    const q = new URLSearchParams(hash.split('?')[1]);
    for (const k of q.keys()) {
      if (!['ref','u','u2','diaria','ocupacao'].includes(k) || q.getAll(k).length !== 1) return null;
    }
    const ref = q.get('ref'), ids = [q.get('u')];
    if (q.has('u2')) ids.push(q.get('u2'));
    if (!/^[0-9A-F]{8}$/.test(ref) || new Set(ids).size !== ids.length ||
        ids.some(x => !x || !/^[a-zA-Z0-9._/-]{1,20}$/.test(x) || /\d{9}/.test(x))) return null;
    const decimal = k => /^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/.test(q.get(k)) ? Number(q.get(k)) : NaN;
    const aluguel = decimal('diaria'), ocup = decimal('ocupacao');
    if (!(aluguel > 0 && aluguel <= 999999.99 && ocup >= 0 && ocup <= 100)) return null;
    return {ref, ids, aluguel, ocup};
  }

  function perfil(r, link) {
    if (r?.ok !== true || r.erro || r.vinculado !== true || !Array.isArray(r.perfis) ||
        !Number.isFinite(Date.parse(r.agora))) return null;
    const encontrados = r.perfis.filter(p => p?.ref === link.ref);
    const p = encontrados[0];
    if (encontrados.length !== 1 || !p.id || p.estado !== 'confirmada' ||
        typeof p.cliente !== 'string' || !p.cliente.trim() || !Object.hasOwn(modalidades, p.modo) ||
        !Number.isFinite(Date.parse(p.atualizado)) || !/^[a-zA-Z0-9_-]{1,100}$/.test(p.projeto || '') ||
        !Array.isArray(p.unidades) || !link.ids.every(id => p.unidades.includes(id))) return null;
    // Não guardar a ficha, a chave do cliente ou os limites do comprador.
    return {projeto:p.projeto, modo:p.modo, id:p.id, atualizado:p.atualizado, agora:r.agora};
  }

  function ofertas(c, base, det, ids, hoje) {
    const {projeto, modo} = base;
    if (det?.id !== projeto || (det.dados?.id && det.dados.id !== projeto) || det.dados?.oculto ||
        !Array.isArray(det.dados?.unidades) || !c.precosCampos(det).some(x => x.k === modo)) throw Error('tabela');
    const unidades = ids.map(id => {
      const linhas = det.dados.unidades.filter(a => a?.[0] != null && String(a[0]) === id);
      const a = linhas[0];
      if (linhas.length !== 1 || a[6] !== 'disponivel' || c.gradeDivergente(det,a) ||
          c.emConferencia(det,a) || c.feAberto(projeto,a[0])) throw Error('tabela');
      const area = c.areaU(a), preco = c.precoU(a,modo), ex = c.exDe(a);
      if (!Number.isFinite(area) || area <= 0 || !Number.isFinite(preco) || preco <= 0 ||
          (modo === 'pp' && ex?._promo && '_pp0' in ex && ex._pp0 !== preco)) throw Error('tabela');
      const fluxo = c.fluxoDe(det,a,modo);
      if (fluxo?.k !== modo || fluxo.src !== 'T' || fluxo.preco !== preco) throw Error('tabela');
      return {id, status:'disponivel', area, preco, fluxo};
    });
    // As mesmas verificações de datas, total e periodicidade do Espelho da Demanda.
    const tabela = root.FortalDemanda.simular({hoje, unidades, perfis:[]}).tabela;
    if (tabela.bloqueadas.length || tabela.planos.length !== unidades.length) throw Error('tabela');
    return unidades.map(({id, area, preco, fluxo}, i) => {
      const f = root.FortalGuel.resumo(fluxo,hoje);
      if (!f || f.outros || f.total !== preco) throw Error('tabela');
      return {id, area, preco, f, calendario:tabela.planos[i].calendario};
    });
  }

  function calcular(c, itens, entradas) {
    return itens.map((item,i) => {
      const v = {mensal:false, preco:item.preco};
      for (const k of Object.keys(campos)) {
        const t = entradas[i][k].trim();
        if (!t || (['ocup','taxa'].includes(k) && !/^\d+(?:[.,]\d{1,2})?$/.test(t))) throw Error(campos[k]);
        v[k] = c.iaNumero(t);
        if (!Number.isFinite(v[k]) || v[k] < 0 || v[k] > 1e10 ||
            (k === 'aluguel' && (v[k] <= 0 || v[k] > 999999.99)) ||
            (['ocup','taxa'].includes(k) && v[k] > 100)) throw Error(campos[k]);
      }
      const r = c.iaRendimento(v);
      if (!r) throw Error('as premissas');
      const orc = root.FortalGuel.orcamento(item.f,v.extras,null,r.saldo);
      if (orc.aporte == null) throw Error('o fluxo');
      return {...item, v, r, orc, brutoAnual:1200 * r.bruto / r.investido};
    });
  }

  function resumo(nome, modo, agora, resultados, brl) {
    const linhas = ['Guel · Simulação de locação por diária', nome + ' · ' + modalidades[modo],
      'Tabela consultada em ' + data(agora) + ' (Brasília)'];
    for (const {id,area,v,r,orc,brutoAnual,f} of resultados) {
      linhas.push('', 'Unidade ' + id + ' · ' + numero(area) + ' m² · ' + brl(v.preco),
        'Diária de ' + brl(v.aluguel) + ' com ' + pct(v.ocup) + ' de ocupação.',
        'Taxas de ' + pct(v.taxa) + ', despesas de ' + brl(v.fixos) + ' por mês e prestação de ' + brl(v.divida) + '.',
        'Custos iniciais de ' + brl(v.extras) + ' e aporte próprio total de ' + brl(orc.aporte) + '.',
        'Receita bruta mensal de ' + brl(r.bruto) + ' e resultado operacional mensal de ' + brl(r.operacional) + '.',
        'Saldo mensal após a prestação de ' + brl(r.saldo) + '.',
        'Retorno anual bruto de ' + pct(brutoAnual) + ' e operacional de ' + pct(r.anual) + ' sobre ' + brl(r.investido) + '.');
      if (f.financiado > 0 && !v.divida) linhas.push('Prestação do financiamento excluída.');
    }
    return linhas.concat('', 'Médias após o início da locação. Custos zerados ficam de fora. Sem garantia de renda.',
      'Confirme as regras de locação por diária, os custos, a disponibilidade e os valores da tabela.').join('\n');
  }

  function formulario(t) {
    const {aluguel,ocup} = t.link;
    return '<header class="vg-topo"><div><span>Gênio · Guel</span><h1 class="t-1">Rentabilidade por diária</h1>' +
      '<p>' + esc(t.nome) + ' · ' + modalidades[t.base.modo] + ' · ' + data(t.base.agora) + ' (Brasília)</p></div>' + voltar + '</header>' +
      '<p class="vg-nota">Confira o que o Gênio entendeu. Ajuste cada unidade antes de apresentar. ' +
      'Inclua condomínio, IPTU e manutenção nas despesas e mobília, obra e aquisição nos custos iniciais. Valores zerados ficam de fora.</p>' +
      '<div class="vg-entradas">' + t.itens.map(({id, area},i) => {
        const inicial = {aluguel,ocup};
        const camposHtml = Object.entries(campos).map(([k,label]) =>
          '<label>' + label + '<input inputmode="decimal" autocomplete="off" maxlength="18" id="vg-' + i + '-' + k +
          '" value="' + numero(inicial[k] ?? 0) + '"></label>').join('');
        return '<fieldset><legend>Unidade ' + esc(id) + ' · ' + numero(area) + ' m²</legend><div>' + camposHtml + '</div></fieldset>';
      }).join('') + '</div><div id="vg-saida" aria-live="polite"></div>' +
      '<details class="vg-regras"><summary>Como o Guel calcula</summary><p>Receita mensal bruta = diária × 365 ÷ 12 × ocupação. ' +
      'O resultado operacional desconta taxas e despesas mensais. O saldo desconta também a prestação.</p>' +
      '<p>O retorno anual usa doze meses de receita bruta ou resultado operacional sobre o preço mais os custos iniciais. ' +
      'O aporte próprio soma as parcelas da compra e os custos iniciais, excluindo o financiamento.</p>' +
      '<p>A ocupação nos cenários varia até dez pontos percentuais para cada lado, respeitando 0% e 100%. ' +
      'Valores nominais, sem valorização, correção do fluxo nem impostos ou custos que não tenham sido informados.</p></details>';
  }

  function painel(t, resultados, brl) {
    const tr = (nome, valor, fmt=brl) => '<tr><th scope="row">' + nome + '</th>' +
      resultados.map(x => '<td>' + esc(fmt(valor(x))) + '</td>').join('') + '</tr>';
    const resumoTexto = resumo(t.nome,t.base.modo,t.base.agora,resultados,brl);
    const alerta = resultados.filter(x => x.f.financiado && !x.v.divida).map(x => esc(x.id));
    const sens = c => pct(c.ocup) + ' · ' + brl(c.saldo);
    return '<div class="vg-saldos">' + resultados.map(x => '<div><span>Unidade ' + esc(x.id) + ' · saldo por mês</span>' +
      '<strong>' + esc(brl(x.r.saldo)) + '</strong><span>' + pct(x.r.anual) + ' de retorno operacional anual</span></div>').join('') + '</div>' +
      (alerta.length ? '<p class="vg-alerta">Prestação do financiamento excluída em ' + alerta.join(' e ') +
      '. Informe o valor mensal para descontá-lo da renda.</p>' : '') +
      '<div class="vg-tabela" tabindex="0" role="region" aria-label="Indicadores de locação e compra">' +
      '<table><caption>Locação e fluxo de compra</caption><thead><tr><th scope="col">Indicador</th>' +
      resultados.map(x => '<th scope="col">Un. ' + esc(x.id) + '</th>').join('') + '</tr></thead><tbody>' +
      tr('Receita bruta por mês',x=>x.r.bruto) + tr('Líquido operacional por mês',x=>x.r.operacional) +
      tr('Saldo após prestação por mês',x=>x.r.saldo) + tr('Saldo em 12 meses',x=>x.r.saldo*12) +
      tr('Complemento por mês',x=>x.orc.complemento) + tr('Retorno bruto anual',x=>x.brutoAnual,pct) +
      tr('Retorno operacional anual',x=>x.r.anual,pct) +
      tr('Ocupação de equilíbrio',x=>x.r.equilibrio,v=>v == null || v > 100 ? 'Inviável' : pct(Math.ceil(v*100)/100)) +
      tr('Menor ocupação e saldo',x=>x.r.cenarios[0],sens) + tr('Maior ocupação e saldo',x=>x.r.cenarios.at(-1),sens) +
      tr('Preço de tabela',x=>x.preco) + tr('Preço com custos iniciais',x=>x.r.investido) +
      tr('Entrada e ato',x=>x.f.entrada) + tr('Pico das mensais',x=>x.f,f=>(f.incerto?'Até ':'')+brl(f.pico)) +
      tr('Reforços',x=>x.f.reforcos) + tr('Chaves',x=>x.f.chaves) + tr('A financiar',x=>x.f.financiado) +
      tr('Aporte próprio com custos iniciais',x=>x.orc.aporte) + '</tbody></table></div>' +
      '<p class="vg-nota">O pico considera as mensais, sem entrada, reforços ou chaves. Estimativas após o início da locação, sem garantia de renda. ' +
      'Verifique se o imóvel permite locação por diária.</p>' +
      '<details class="vg-resumo"><summary>Resumo do atendimento</summary><pre>' + esc(resumoTexto) + '</pre>' +
      botao('copiar','Copiar resumo','btn-pri') + '<p role="status" id="vg-status"></p></details>';
  }

  function instalar(c) {
    const {S, pos, dono, diaKey, BRL2} = c;
    let atual = null;
    const ativo = t => atual === t && !!t.codigo && t.codigo === S.cod && t.dono === dono() &&
      t.geracao === S.geracao && t.box.isConnected && t.hash === root.location.hash;
    function limpar() {
      if (!atual) return;
      atual.box.onclick = atual.box.oninput = null;
      atual.box.replaceChildren();
      atual = null;
    }
    function falhar(t,k) {
      if (!ativo(t)) return;
      t.itens = null;
      t.box.innerHTML = '<h1 class="t-1">Guel</h1><p role="alert">' + (Object.hasOwn(falhas,k) ? falhas[k] : falhas.conexao) +
        '</p><div class="vg-acoes">' + (k === 'link' ? '' : botao('atualizar','Consultar novamente')) + voltar + '</div>';
    }
    function recenteAgora(base,det) {
      const ref = S.det.get(base.projeto);
      return !S.offline && ref?.v === det && !ref.pr && !ref.salvo && recente(ref.em) && recente(S.promoEm) &&
        diaKey(Date.now()) === diaKey(Date.parse(base.agora));
    }
    async function carregar(t) {
      if (!root.FortalGuel?.resumo || !root.FortalGuel.orcamento || !root.FortalDemanda?.simular ||
          !c.iaRendimento || !c.iaNumero) throw Error('versao');
      const r = await c.rpc('espelhos_demanda_36',{p_codigo:t.codigo,p_dono:t.dono,p_acao:'listar',p_dados:{}},20000);
      if (!ativo(t)) return;
      const base = perfil(r,t.link);
      if (!base || !S.byId.has(base.projeto)) throw Error('perfil');
      const [det] = await Promise.all([c.detalhe(base.projeto,true),c.carregarPromo()]);
      if (!ativo(t)) return;
      if (!det || !recenteAgora(base,det)) throw Error('estoque');
      c.promoNoDet(base.projeto,det);
      const nome = String(det.dados?.nome || S.byId.get(base.projeto)?.nome || '');
      if (!nome || /[\u0000-\u001f@]|(?:\d[. \-()/]*){10}/.test(nome)) throw Error('tabela');
      const itens = ofertas(c,base,det,t.link.ids,diaKey(Date.parse(base.agora)));
      const selo = JSON.stringify([base.id,base.atualizado,base.projeto,base.modo,nome,itens]);
      return {base,det,nome,itens,selo};
    }
    const entradas = t => t.itens.map((_,i) => Object.fromEntries(Object.keys(campos).map(k =>
      [k,t.box.querySelector('#vg-' + i + '-' + k).value])));
    function atualizar(t) {
      if (!ativo(t)) { if (atual === t) limpar(); return; }
      if (!t.itens || t.ocupado) return;
      if (!recenteAgora(t.base,t.det)) return falhar(t,'expirada');
      const saida = t.box.querySelector('#vg-saida');
      try {
        const r = calcular(c,t.itens,entradas(t));
        saida.innerHTML = painel(t,r,BRL2);
      } catch (e) {
        const campo = Object.values(campos).includes(e.message) ? e.message : 'as premissas';
        saida.innerHTML = '<p class="vg-alerta" role="alert">Confira ' + campo +
          '. Use valores não negativos, diária de R$ 0,01 a R$ 999.999,99 e percentuais entre 0 e 100.</p>';
      }
    }
    async function abrir(t) {
      if (!ativo(t) || t.ocupado) return;
      if (!t.link) return falhar(t,'link');
      t.ocupado = true;
      try {
        const nova = await carregar(t);
        if (!nova || !ativo(t)) return;
        Object.assign(t,nova);
        t.box.innerHTML = formulario(t);
        t.ocupado = false;
        atualizar(t);
      } catch(e) { falhar(t,e.message); }
      finally { t.ocupado = false; }
    }
    async function copiar(t) {
      if (!t.itens || t.ocupado) return;
      if (!recenteAgora(t.base,t.det)) return falhar(t,'expirada');
      t.ocupado = true;
      try {
        const antes = entradas(t);
        t.box.querySelector('#vg-status').textContent = 'Revalidando a demanda e a tabela…';
        const nova = await carregar(t);
        if (!nova || !ativo(t)) return;
        if (nova.selo !== t.selo || !recenteAgora(nova.base,nova.det)) return falhar(t,'expirada');
        Object.assign(t,nova);
        if (JSON.stringify(antes) !== JSON.stringify(entradas(t))) return;
        const r = calcular(c,t.itens,antes);
        await c.copiar(resumo(t.nome,t.base.modo,t.base.agora,r,BRL2),'Resumo do Guel copiado para revisão.');
      } catch(e) { falhar(t,e.message); }
      finally {
        t.ocupado = false;
        if (ativo(t) && t.itens) atualizar(t);
      }
    }
    function tela() {
      if (atual && ativo(atual) && atual.itens && recenteAgora(atual.base,atual.det)) return null;
      limpar();
      const hash = root.location.hash, codigo = S.cod, geracao = S.geracao, dispositivo = dono();
      pos.push(() => {
        const box = root.document.getElementById('vg37');
        if (!box || !codigo || !dispositivo || codigo !== S.cod || geracao !== S.geracao ||
            dispositivo !== dono() || hash !== root.location.hash) return;
        const t = atual = {box,codigo,geracao,hash,dono:dispositivo,link:pedido(hash)};
        box.oninput = () => atualizar(t);
        box.onclick = e => {
          if (!ativo(t)) { if (atual === t) limpar(); return; }
          const acao = e.target.closest('[data-vg]')?.dataset.vg;
          if (acao === 'atualizar') return abrir(t);
          if (acao === 'copiar') return copiar(t);
        };
        return abrir(t);
      });
      return '<section class="vg37" id="vg37"><p role="status">Guel está conferindo sua carteira e o estoque…</p></section>';
    }
    root.addEventListener?.('hashchange', () => { if (atual && atual.hash !== root.location.hash) limpar(); });
    root.document?.addEventListener?.('visibilitychange', () => {
      if (!atual || root.document.visibilityState === 'hidden') return;
      if (!ativo(atual)) limpar();
      else if (atual.itens && !atual.ocupado && !recenteAgora(atual.base,atual.det)) falhar(atual,'expirada');
    });
    return {tela,limpar};
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {instalar,pedido,perfil,ofertas,calcular,resumo};
  else root.EspelhosVozGuel = Object.freeze({instalar});
})(globalThis);
