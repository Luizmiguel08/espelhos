// Página do comprador. O único dado de acesso é o fragmento do link.
(function (root) {
  'use strict';
  const url = 'https://dptchfjbotmddaniuzvr.supabase.co/rest/v1/rpc/espelhos_proposta_37';
  const chave = 'sb_publishable_K9--vOhW8y5ldlbwzo6m_Q_g_gB9rYP';
  const interesses = Object.freeze({
    visita:'Quero visitar', negociar:'Quero negociar', duvida:'Tenho uma dúvida', recusar:'Não tenho interesse'
  });
  const modos = {pp:'Parcelado', pa:'Associativo'};
  const moeda = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
  const numero = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:2});
  const data = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short', timeStyle:'short', timeZone:'America/Sao_Paulo'});
  const esc = valor => String(valor).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cent = n => Math.round(n * 100);
  const tokenDe = hash => typeof hash === 'string' && /^#[a-f0-9]{64}$/.test(hash) ? hash.slice(1) : null;
  const texto = (s, max) => typeof s === 'string' && s.trim() !== '' && s.length <= max;
  const instante = s => typeof s === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s) && Number.isFinite(Date.parse(s));
  const opcao = s => typeof s === 'string' && Object.hasOwn(interesses, s);

  // O teto permanece no aparelho até a página ser fechada. Não pedir renda,
  // entrada ou capacidade de financiamento para comparar preços de tabela.
  function lerTeto(valor) {
    const s = valor.trim().replace(/^R\$\s*/i, '');
    if (!valor.trim()) return null;
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s)) return NaN;
    const n = Number(s.replace(/\./g, '').replace(',', '.'));
    return n > 0 && n <= 1e10 ? cent(n) : NaN;
  }

  function validar(v) {
    if (v?.ok !== true || !texto(v.projeto, 300) || !['pp','pa'].includes(v.modo) || !instante(v.expira) ||
        !Array.isArray(v.unidades) || !v.unidades.length) return false;
    const ids = new Set();
    for (const u of v.unidades) {
      if (!texto(u?.id, 60) || ids.has(u.id) || !Number.isFinite(u.preco) || cent(u.preco) <= 0 ||
          u.preco > 1e10 || Math.abs(u.preco - cent(u.preco) / 100) > 1e-6 ||
          !(u.area === null || (Number.isFinite(u.area) && u.area > 0))) return false;
      ids.add(u.id);
    }
    const r = v.resposta;
    return r === null || (!!r && ids.has(r.unidade) && opcao(r.interesse) && instante(r.em));
  }

  function comparar(p, estado) {
    const {unidade, interesse, limite, digitado, erro, enviando} = estado;
    const todas = [...p.unidades].sort((a,b) => a.preco - b.preco);
    const lista = todas.filter(u => limite == null || cent(u.preco) <= limite);
    const qtd = lista.length === 1 ? '1 unidade' : lista.length + ' unidades';
    const menor = cent(todas[0].preco);
    const desabilitar = enviando ? ' disabled' : '';
    const cartoes = lista.map((u, i) => {
      const diferenca = cent(u.preco) - menor;
      const selo = todas.length === 1 ? '' : diferenca === 0 ? 'Menor preço' : '+ ' + moeda.format(diferenca / 100);
      return '<label class="unidade' + (unidade === u.id ? ' marcada' : '') + '">' +
        '<span class="linha"><b>Unidade ' + esc(u.id) + '</b>' +
        '<input type="radio" id="un-' + i + '" name="unidade" value="' + esc(u.id) + '"' +
          (unidade === u.id ? ' checked' : '') + desabilitar + '></span>' +
        '<strong>' + moeda.format(u.preco) + '</strong>' +
        '<span class="medidas">' + (u.area == null ? 'Metragem a confirmar' :
          numero.format(u.area) + ' m² · ' + moeda.format(u.preco / u.area) + '/m²') + '</span>' +
        (selo ? '<span class="diferenca">' + selo + '</span>' : '') + '</label>';
    }).join('');
    const alternativas = Object.entries(interesses).map(([k, v]) =>
      '<label class="interesse"><input type="radio" id="op-' + k + '" name="interesse" value="' + k + '"' +
      (k === interesse ? ' checked' : '') + desabilitar + '> ' + v + '</label>').join('');
    return '<div class="largura colunas"><section aria-label="Unidades da proposta">' +
      '<div class="filtro"><label for="teto">Preço até <span>(opcional)</span></label>' +
      '<div class="campo"><input id="teto" inputmode="decimal" autocomplete="off" spellcheck="false" maxlength="24" ' +
        'placeholder="Ex. 450.000" aria-describedby="privacidade erro" value="' + esc(digitado) + '"' + desabilitar + '>' +
        '<button type="button" data-acao="filtrar"' + desabilitar + '>Filtrar</button>' +
        (limite == null ? '' : '<button type="button" class="limpar" data-acao="limpar"' + desabilitar + '>Limpar</button>') +
      '</div><p class="nota" id="privacidade">O corretor não recebe o valor do filtro.</p>' +
      '<div class="erro" id="erro" role="alert">' + esc(erro) + '</div></div>' +
      '<fieldset><legend tabindex="-1" id="opcoes">1. Marque a unidade de sua preferência</legend>' +
      '<p class="nota" role="status">' + qtd + (limite == null ? '' : ' até ' + moeda.format(limite / 100)) +
        (lista.length > 1 ? ' · Diferenças em relação ao menor preço' : '') + '</p>' +
      '<div class="grade">' + (cartoes || '<p class="vazio">Nenhuma unidade dentro desse limite. Altere o valor ou limpe o filtro.</p>') +
      '</div></fieldset></section>' +
      '<section class="retorno" aria-label="Resposta ao corretor">' +
        '<fieldset><legend>2. Qual é seu interesse?</legend>' +
        '<p class="escolha" aria-live="polite">' + (unidade ? 'Unidade ' + esc(unidade) : 'Escolha uma unidade para responder.') + '</p>' +
        alternativas + '</fieldset>' +
        '<p class="nota" id="termos">O corretor verá a unidade e a opção escolhida. Você pode responder apenas uma vez. ' +
        'O envio não garante reserva, aprovação de crédito ou agendamento.</p>' +
        '<button type="button" class="enviar" data-acao="enviar" aria-describedby="termos"' +
        (unidade && interesse && !enviando ? '' : ' disabled') + '>' +
        (enviando ? 'Enviando…' : 'Enviar resposta ao corretor') + '</button>' +
      '</section></div>';
  }

  function conteudo(p, estado) {
    const r = p.resposta;
    return '<section class="capa"><div class="largura">' +
      '<div class="rotulo">Tabela · ' + modos[p.modo] + '</div><h1 tabindex="-1" id="titulo">' + esc(p.projeto) + '</h1>' +
      '<p>Valores de tabela sem descontos promocionais. Preços e disponibilidade sujeitos à confirmação.</p>' +
      '<p class="prazo">Proposta válida até ' + data.format(new Date(p.expira)) + ' (Brasília)</p></div></section>' +
      (!r ? comparar(p, estado) :
        '<section class="aviso largura" role="status"><h2 id="confirmacao" tabindex="-1">Resposta registrada</h2>' +
        '<p>Unidade ' + esc(r.unidade) + ' · ' + interesses[r.interesse] + '</p>' +
        '<p class="nota">O corretor pode ver sua resposta de ' + data.format(new Date(r.em)) + ' (Brasília). ' +
        'O envio não garante reserva, aprovação de crédito ou agendamento.</p></section>');
  }

  async function consultar(navegador, token, acao, dados, signal) {
    const r = await navegador.fetch(url, {
      method:'POST', credentials:'omit', redirect:'error', cache:'no-store', referrerPolicy:'no-referrer', signal,
      headers:{apikey:chave, 'Content-Type':'application/json'},
      body:JSON.stringify({p_token:token, p_acao:acao, p_dados:dados})
    });
    if (!r.ok) throw Error('Falha na consulta.');
    return r.json();
  }

  function instalar(w) {
    const box = w.document.getElementById('proposta');
    let p, estado, geracao = 0, requisicao, vencimento;
    function limpar() {
      geracao++;
      requisicao?.abort();
      w.clearTimeout(vencimento);
      p = estado = null;
      box.innerHTML = '';
    }
    function mostrar(html, foco, ocupado = false) {
      box.setAttribute('aria-busy', String(ocupado));
      box.innerHTML = html;
      if (foco) w.document.getElementById(foco)?.focus({preventScroll:false});
    }
    function aviso(titulo, mensagem, repetir = false) {
      limpar();
      mostrar('<section class="aviso largura" role="status"><h1 tabindex="-1" id="titulo">' + esc(titulo) +
        '</h1><p>' + esc(mensagem) + '</p>' +
        (repetir ? '<button type="button" data-acao="reabrir">Consultar novamente</button>' : '') +
        '</section>', 'titulo');
    }
    function vigente() {
      if (!p) return false;
      if (estado.token !== tokenDe(w.location.hash)) { limpar(); return false; }
      if (Date.parse(p.expira) > Date.now()) return true;
      aviso('Proposta expirada', 'Peça ao corretor uma proposta atualizada.');
      return false;
    }
    function agendarFim() {
      if (!vigente()) return;
      w.clearTimeout(vencimento);
      vencimento = w.setTimeout(agendarFim, Math.min(Date.parse(p.expira) - Date.now(), 2147483647));
    }
    function exibir(foco) {
      if (vigente()) mostrar(conteudo(p, estado), foco, estado.enviando);
    }
    async function executar(acao, dados) {
      const token = estado.token;
      if (!token) return aviso('Link inválido', 'Abra o link completo enviado pelo corretor.');
      const versao = geracao;
      const controle = requisicao = new AbortController();
      const fim = w.setTimeout(() => controle.abort(), 15000);
      const atual = () => versao === geracao && token === tokenDe(w.location.hash);
      try {
        const v = await consultar(w, token, acao, dados, controle.signal);
        if (!atual()) return;
        if (v?.ok !== true) {
          const msg = texto(v?.erro, 220) && !v.erro.includes(token) ? v.erro : 'Peça um novo link ao corretor.';
          return aviso(acao === 'abrir' ? 'Proposta indisponível' : 'Confira sua resposta', msg, true);
        }
        if (acao === 'responder' && !v.resposta) return abrir();
        const nova = acao === 'abrir' ? v : {...p, resposta:v.resposta};
        if (!validar(nova)) throw Error('Proposta incompleta.');
        p = nova;
        agendarFim();
        exibir(p?.resposta ? 'confirmacao' : 'titulo');
      } catch {
        if (atual()) aviso(acao === 'abrir' ? 'Não foi possível abrir a proposta' : 'Não foi possível confirmar o envio',
          'Confira a conexão e consulte a proposta novamente para verificar a situação.', true);
      } finally {
        w.clearTimeout(fim);
      }
    }
    function abrir() {
      limpar();
      estado = {token:tokenDe(w.location.hash), unidade:null, interesse:null, limite:null, digitado:'', erro:'', enviando:false};
      mostrar('<section class="aviso largura" role="status">Consultando a proposta…</section>', null, true);
      return executar('abrir', {});
    }
    function podeEscolher() {
      return vigente() && !p.resposta && !estado.enviando;
    }
    box.addEventListener('input', ({target}) => {
      if (target.id === 'teto' && podeEscolher()) estado.digitado = target.value;
    });
    box.addEventListener('change', ({target}) => {
      if (!podeEscolher() || !target.checked) return;
      if (target.name === 'unidade' && p.unidades.some(u => u.id === target.value &&
          (estado.limite == null || cent(u.preco) <= estado.limite))) estado.unidade = target.value;
      else if (target.name === 'interesse' && opcao(target.value)) estado.interesse = target.value;
      else return;
      exibir(target.id);
    });
    function filtrar(limparFiltro) {
      if (!podeEscolher()) return;
      estado.digitado = limparFiltro ? '' : w.document.getElementById('teto').value;
      const limite = lerTeto(estado.digitado);
      estado.erro = Number.isNaN(limite) ? 'Digite um preço como 450.000 ou 450.000,50.' : '';
      if (estado.erro) return exibir('teto');
      estado.limite = limite;
      if (limite != null && p.unidades.some(u => u.id === estado.unidade && cent(u.preco) > limite))
        estado.unidade = estado.interesse = null;
      exibir('opcoes');
    }
    box.addEventListener('keydown', e => {
      if (e.target.id === 'teto' && e.key === 'Enter') { e.preventDefault(); filtrar(false); }
    });
    box.addEventListener('click', ({target}) => {
      const acao = target.dataset?.acao;
      if (acao === 'reabrir' && !p) return abrir();
      if (acao === 'filtrar' || acao === 'limpar') return filtrar(acao === 'limpar');
      if (acao !== 'enviar' || !podeEscolher() || !estado.unidade || !estado.interesse) return;
      const {unidade, interesse} = estado;
      estado.enviando = true;
      mostrar(conteudo(p, estado), null, true);
      return executar('responder', {unidade, interesse});
    });
    w.addEventListener('hashchange', abrir);
    w.addEventListener('pagehide', limpar);
    w.addEventListener('pageshow', e => { if (e.persisted) abrir(); });
    return abrir();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {instalar, validar, lerTeto, tokenDe, conteudo};
  else instalar(root);
})(globalThis);
