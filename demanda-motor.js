// Espelho da Demanda. Uma chamada por empreendimento e modalidade.
// Entradas e respostas em reais. Cronogramas, limites e VGV somados em centavos.
(function (root) {
  'use strict';

  const motivos = {
    data: 'Vencimento ausente ou inválido.',
    vencido: 'Há vencimentos passados. Atualize a tabela.',
    fluxo: 'Fluxo indisponível ou em revisão.',
    tipo: 'Condição de pagamento sem periodicidade suportada.',
    juros: 'Fluxo com juros requer análise individual.',
    soma: 'A soma das parcelas não confere com o preço.',
    limites: 'Confira os limites financeiros do perfil.',
    unidades: 'Confira as unidades aceitas pelo cliente.',
    espera: 'As unidades compatíveis já foram alocadas nesta simulação.'
  };
  const modos = ['tabela', 'desconto', 'mensal', 'dezembro'];
  const ord = d => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1;
  const mesISO = i => String(Math.floor(i / 12)).padStart(4, '0') + '-' + String(i % 12 + 1).padStart(2, '0');
  const reais = n => n / 100;
  function cent(v) {
    if (!Number.isFinite(v) || v < 0 || v > 1e10) return null;
    const c = Math.round(v * 100);
    return Math.abs(c / 100 - v) < 1e-6 ? c : null;
  }
  function data(d) {
    if (typeof d !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[012])(-\d\d)?$/.test(d)) return false;
    if (d.length === 7) return true;
    const ultimo = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
    return +d.slice(8) > 0 && +d.slice(8) <= ultimo;
  }

  // O ato vence agora. O repasse bancário é um teto independente, sem supor
  // parcela de financiamento nem inventar vencimento quando só consta o saldo.
  function inicio(l, hoje) {
    if (l.d != null && l.d !== '') {
      if (!data(l.d)) return motivos.data;
      if (l.d < hoje.slice(0, l.d.length)) return motivos.vencido;
      return ord(l.d);
    }
    if (l.ini != null && l.ini !== '') {
      if (!/^[1-9]\d{0,2}$/.test(l.ini) || +l.ini > 480) return motivos.data;
      return ord(hoje) + Number(l.ini);
    }
    if (l.t === 'ato') return ord(hoje);
    return l.t === 'fin' ? null : motivos.data;
  }

  // Mesmo agrupamento de verbas da ficha do Guel. Período zero indica
  // pagamento único, nunca assumir cadência mensal para intermediárias.
  const tipos = new Map([
    ['ato', ['entrada', 0]], ['sinal', ['entrada', 0]], ['parc', ['entrada', 1]],
    ['chaves', ['chaves', 0]], ['habite', ['chaves', 0]], ['fin', ['financiamento', 0]],
    ['mensal', ['mensal', 1]], ['pos', ['mensal', 1]], ['anual', ['reforco', 12]],
    ['semestral', ['reforco', 6]], ['inter', ['reforco', 0]], ['unica', ['reforco', 0]]
  ]);
  function tabela(u, hoje) {
    if (u.status === 'revisao') return 'Unidade em revisão.';
    if (u.status !== 'disponivel') return 'Unidade indisponível.';
    const f = u.fluxo;
    if (f?.bloqueado) {
      // fluxoDe já pode ter vetado a série. Não copiar texto livre para a resposta.
      if (/vencimentos passados/i.test(f.revisao)) return motivos.vencido;
      if (/data inválida/i.test(f.revisao)) return motivos.data;
      if (/soma das parcelas|diferença/i.test(f.revisao || f.aviso)) return motivos.soma;
    }
    if (!f || f.bloqueado || f.soPreco || !Array.isArray(f.linhas) || !f.linhas.length || f.linhas.length > 8)
      return motivos.fluxo;
    if (f.src !== 'T' || f.aprox || f.pers) return 'É necessário um fluxo original da tabela.';
    if (f.juros) return motivos.juros;
    const preco = cent(f.preco);
    if (!preco || preco !== cent(f.total) || (f.diferenca != null && f.diferenca !== 0)) return motivos.soma;
    if (u.preco != null && cent(u.preco) !== preco) return 'Preço da unidade diferente do fluxo.';
    if (u.area != null && (!Number.isFinite(u.area) || u.area <= 0)) return 'Metragem em revisão.';
    const porMes = new Map();
    let soma = 0, reforcos = 0, entrega = Infinity;
    for (const l of f.linhas) {
      if (!l || !cent(l.v) || !Number.isSafeInteger(l.n) || l.n < 1 || l.n > 480)
        return 'Confira o valor e a quantidade das parcelas.';
      if (l.juros || /\bcom juros\b/i.test(l.rot || '')) return motivos.juros;
      if (!tipos.has(l.t) || (l.fin != null && l.fin !== (l.t === 'fin')) ||
          (l.t === 'pos' && !/\bmens(al|ais)\b/i.test(l.rot || ''))) return motivos.tipo;
      const [verba, passo] = tipos.get(l.t);
      if (!passo && l.n !== 1) return motivos.tipo;
      const de = inicio(l, hoje);
      if (typeof de === 'string') return de;
      if (de != null && de + (l.n - 1) * passo >= 120000) return motivos.data;
      if (l.t === 'pos' || verba === 'chaves') entrega = Math.min(entrega, de);
      const v = cent(l.v);
      soma += l.n * v;
      if (verba === 'reforco') reforcos += l.n * v;
      for (let j = 0; j < l.n; j++) {
        const mes = de == null ? null : mesISO(de + j * passo);
        if (!porMes.has(mes))
          porMes.set(mes, {mes, entrada:0, mensal:0, reforco:0, chaves:0, financiamento:0});
        porMes.get(mes)[verba] += v;
      }
    }
    if (soma !== preco) return motivos.soma;
    const linhas = Array.from(porMes.values()).sort((a, b) => (a.mes || 'z').localeCompare(b.mes || 'z'));
    return {preco, reforcos, entrega, linhas};
  }

  // Produtos de centavos pelo preço podem superar a precisão de Number.
  function proporcao(n, num, den) {
    return Number((BigInt(n) * BigInt(num) + BigInt(Math.floor(den / 2))) / BigInt(den));
  }

  function plano(base, unidade, modo, pontos) {
    if (typeof base === 'string') return base;
    const {preco, reforcos, entrega} = base;
    if (modo !== 'tabela' && !reforcos) return 'Sem reforço na tabela para redistribuir.';
    const linhas = base.linhas.map(l => ({...l}));
    let abatimento = 0;
    if (modo === 'desconto') {
      if (pontos == null || pontos > 10000) return 'Confira o percentual de desconto.';
      abatimento = Math.min(reforcos, proporcao(preco, pontos, 10000));
      // Rateio proporcional cumulativo, fechando o último centavo.
      let antes = 0, aplicado = 0;
      for (const l of linhas) {
        antes += l.reforco;
        const ate = proporcao(abatimento, antes, reforcos);
        l.reforco -= ate - aplicado;
        aplicado = ate;
      }
    } else if (modo !== 'tabela') {
      // Usar apenas meses já previstos com mensal antes das chaves.
      // Não estender o prazo ou transferir saldo para um mês pós-chaves.
      let destino = linhas.filter(l => l.mensal && ord(l.mes) < entrega);
      if (modo === 'dezembro') {
        destino = destino.filter(l => l.mes.endsWith('-12')).slice(0, 2);
        if (destino.length !== 2 || reforcos < 2) return 'Faltam dois dezembros com mensais para dividir o reforço.';
      }
      if (!destino.length) return 'Sem mensais antes das chaves para diluir o reforço.';
      for (const l of linhas) l.reforco = 0;
      const verba = modo === 'dezembro' ? 'reforco' : 'mensal';
      destino.forEach((l, i) => {
        l[verba] += Math.floor(reforcos / destino.length) + Number(i < reforcos % destino.length);
      });
    }
    return {unidade, modo, preco:preco - abatimento, abatimento, linhas};
  }

  function exibir(p) {
    return {unidade:p.unidade, modo:p.modo, preco:reais(p.preco), abatimento:reais(p.abatimento),
      calendario:p.linhas.map(l => ({
        mes:l.mes, entrada:reais(l.entrada), mensal:reais(l.mensal), reforco:reais(l.reforco),
        chaves:reais(l.chaves), financiamento:reais(l.financiamento),
        desembolso:reais(l.entrada + l.mensal + l.reforco + l.chaves)
      }))};
  }

  const chave = v => typeof v === 'string' || Number.isSafeInteger(v) ? String(v).trim() : '';
  // Não propagar nomes, telefone, observações ou conteúdo do CRM. O chamador
  // informa IDs opacos. Cada fotografia do CRM substitui a anterior por inteiro.
  function clientes(perfis) {
    const grupo = new Map(), donos = new Map();
    let ignorados = 0;
    for (const p of perfis) {
      const id = chave(p?.id), cliente = chave(p?.cliente ?? id);
      if (![id, cliente].every(k => /^[\w.:/-]{1,180}$/.test(k))) { ignorados++; continue; }
      if (donos.has(id) && donos.get(id) !== cliente) donos.set(id, null);
      else donos.set(id, cliente);
      const atualizado = Date.parse(p.atualizadoEm ?? p.atualizado) || 0;
      if (!grupo.has(cliente) || atualizado > grupo.get(cliente).atualizado)
        grupo.set(cliente, {id, cliente, atualizado, p});
    }
    const lista = Array.from(grupo.values(), ({p, id, cliente}) => {
      const perfil = {id, cliente};
      if (!donos.get(id)) return {...perfil, motivo:'Identidade do perfil em revisão.'};
      const unidades = Array.isArray(p.unidades) ? Array.from(new Set(p.unidades.map(chave))) : [];
      if (!unidades.length || unidades.includes('')) return {...perfil, motivo:motivos.unidades};
      const limites = {};
      for (const k of ['entrada', 'mensal', 'junho', 'dezembro', 'chaves', 'financiamento', 'preco']) {
        if (p[k] == null) continue;
        limites[k] = cent(p[k]);
        if (limites[k] == null) return {...perfil, motivo:motivos.limites};
      }
      const meses = new Map();
      if (p.meses != null) {
        if (Array.isArray(p.meses) || typeof p.meses !== 'object') return {...perfil, motivo:motivos.limites};
        for (const [mes, valor] of Object.entries(p.meses)) {
          if (!data(mes) || mes.length !== 7 || cent(valor) == null) return {...perfil, motivo:motivos.limites};
          meses.set(mes, cent(valor));
        }
      }
      return {...perfil, unidades, limites, meses};
    });
    return {lista, ignorados, duplicados:perfis.length - ignorados - lista.length};
  }

  // Entrada e chaves são reservas únicas, inclusive quando parceladas. O teto
  // mensal já inclui todos os reforços. Financiamento nunca reduz desembolsos.
  function avaliar({limites:b, meses}, p) {
    if (b.preco != null && p.preco > b.preco)
      return {motivo:'Preço acima do teto.', falta:reais(p.preco - b.preco)};
    const saldo = {entrada:0, chaves:0, financiamento:0};
    const reservas = {entrada:'Entrada', chaves:'Chaves', financiamento:'Financiamento'};
    for (const l of p.linhas) {
      const mes = l.mes;
      for (const k in reservas) {
        if (!l[k]) continue;
        if (b[k] == null) return {motivo:motivos.limites, revisar:true};
        saldo[k] += l[k];
        if (saldo[k] > b[k]) return {mes, motivo:reservas[k] + ' acima do limite.', falta:reais(saldo[k] - b[k])};
      }
      if (!(l.mensal + l.reforco)) continue;
      const extra = mes.endsWith('-06') ? b.junho : mes.endsWith('-12') ? b.dezembro : null;
      const teto = meses.get(mes) ?? extra ?? b.mensal;
      if (teto == null) return {motivo:motivos.limites, revisar:true};
      if (l.mensal + l.reforco > teto)
        return {mes, motivo:l.reforco ? 'Reforço acima do limite mensal.' : 'Mensal acima do limite.',
          falta:reais(l.mensal + l.reforco - teto)};
    }
    return null;
  }

  function cruzar(cliente, porUnidade) {
    const r = {id:cliente.id, cliente:cliente.cliente, estado:'revisar', unidade:null,
      modo:null, preco:null, opcoes:[], motivo:cliente.motivo || '', mes:null, falta:null};
    if (r.motivo) return r;
    let bloqueio, limite;
    for (const id of cliente.unidades) {
      const oferta = porUnidade.get(id);
      if (!oferta || oferta.motivo) { bloqueio ||= oferta?.motivo || motivos.unidades; continue; }
      for (const p of oferta.planos) {
        const erro = avaliar(cliente, p);
        if (!erro) r.opcoes.push({unidade:id, modo:p.modo, preco:reais(p.preco)});
        else if (erro.revisar) bloqueio ||= erro.motivo;
        else if (!limite || erro.falta < limite.falta) limite = erro;
      }
    }
    if (r.opcoes.length) return {...r, estado:'espera', motivo:motivos.espera};
    if (limite) return {...r, ...limite, estado:'fora'};
    return {...r, motivo:bloqueio};
  }

  // Caminhos aumentantes em largura. Mover um cliente para outra opção livre
  // se isso abrir vaga para o próximo, sem repetir cliente, modo ou unidade.
  function alocar(perfis) {
    const ocupadas = new Map();
    for (const origem of perfis) {
      if (!origem.opcoes.length) continue;
      const fila = [origem], via = new Map();
      busca: for (let i = 0; i < fila.length; i++) {
        const atual = fila[i];
        for (const opcao of atual.opcoes) {
          if (via.has(opcao.unidade)) continue;
          via.set(opcao.unidade, {atual, opcao});
          const outro = ocupadas.get(opcao.unidade);
          if (outro) { fila.push(outro); continue; }
          let id = opcao.unidade;
          while (id != null) {
            const passo = via.get(id);
            ocupadas.set(id, passo.atual);
            id = passo.atual.unidade;
            Object.assign(passo.atual, passo.opcao, {estado:'alocado', motivo:''});
          }
          break busca;
        }
      }
    }
    return ocupadas;
  }

  function cenario(lista, estoque, codigos) {
    const porUnidade = new Map(), bloqueadas = [], planos = [];
    for (const [id, alternativas] of estoque) {
      const disponiveis = codigos.map(m => alternativas[m]).filter(p => typeof p !== 'string');
      if (disponiveis.length) {
        porUnidade.set(id, {planos:disponiveis});
        planos.push(...disponiveis.map(exibir));
      } else {
        const motivo = alternativas[codigos[0]];
        bloqueadas.push({id, motivo});
        porUnidade.set(id, {motivo});
      }
    }
    const perfis = lista.map(c => cruzar(c, porUnidade));
    const ocupadas = alocar(perfis);
    const vgv = Array.from(ocupadas.values()).reduce((s, p) => s + cent(p.preco), 0);
    const contagem = new Map();
    for (const p of perfis) if (p.motivo) contagem.set(p.motivo, (contagem.get(p.motivo) || 0) + 1);
    const gargalos = Array.from(contagem, ([motivo, quantidade]) => ({motivo, quantidade}))
      .sort((a, b) => b.quantidade - a.quantidade);
    return {clientes:lista.length, compativeis:perfis.filter(p => p.opcoes.length).length,
      alocados:ocupadas.size, vgv:reais(vgv), perfis, bloqueadas, gargalos, planos};
  }

  function simular({perfis = [], unidades = [], hoje, desconto = 2} = {}) {
    if (hoje === undefined)
      hoje = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo'}).format(Date.now());
    if (!data(hoje) || hoje.length !== 10) throw new RangeError('Informe a data de hoje em AAAA-MM-DD.');
    const {lista, duplicados, ignorados} = clientes(perfis);
    const estoque = new Map(), pontos = cent(desconto);
    for (const u of unidades) {
      const id = chave(u?.id);
      const base = !id || estoque.has(id) ? 'Identificação da unidade ausente ou duplicada.' : tabela(u, hoje);
      const planos = {};
      for (const modo of modos) planos[modo] = plano(base, id, modo, pontos);
      estoque.set(id, planos);
    }
    const resultado = {duplicados, ignorados};
    for (const modo of modos) resultado[modo] = cenario(lista, estoque, [modo]);
    resultado.livre = cenario(lista, estoque, ['mensal', 'dezembro']);
    return resultado;
  }

  const api = Object.freeze({simular});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FortalDemanda = api;
})(globalThis);
