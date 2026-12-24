// ==UserScript==
// @name         Robô do Espelho de Vendas
// @namespace    https://luizmiguel08.github.io/espelhos/
// @version      1.18.1
// @description  Lê a disponibilidade na BLL, no CV CRM (VitaUrbana, Maskan e Vitacon), no portal da ONE no Dommus da Mundo Apto, no espelho da Lavvi na Lior e no Anapro da Metrocasa (a lista de projetos vem do servidor) e atualiza o app Espelhos de Vendas. Só lê; não altera nada nos sistemas (na ONE, lê os outros empreendimentos em segundo plano, sem mexer na tela).
// @match        https://app.blladv.com.br/*
// @match        https://vitaurbana.cvcrm.com.br/*
// @match        https://maskan.cvcrm.com.br/*
// @match        https://vitacon.cvcrm.com.br/*
// @match        https://cambur.cvcrm.com.br/*
// @match        https://portaldevendas.oneinnovation.com.br/*
// @match        https://mundoapto.dommus2.com.br/*
// @match        https://painel.dommus.com.br/*
// @match        https://app.liorassociados.com.br/*
// @match        https://metrocasa.anapro.com.br/*
// @match        https://portal.sivez.com.br/*
// @match        https://planoeplano.my.site.com/*
// @match        https://vendas.canopus.com.br/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      dptchfjbotmddaniuzvr.supabase.co
// @run-at       document-idle
// @updateURL    https://luizmiguel08.github.io/espelhos/robo.user.js
// @downloadURL  https://luizmiguel08.github.io/espelhos/robo.user.js
// ==/UserScript==

(function () {
  'use strict';
  const API = 'https://dptchfjbotmddaniuzvr.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_K9--vOhW8y5ldlbwzo6m_Q_g_gB9rYP';
  const VERSAO = '1.18.1';
  const host = location.hostname;
  const FONTE = host.includes('blladv') ? 'bll' : host.includes('maskan.cvcrm') ? 'cvmaskan' : host.includes('vitacon.cvcrm') ? 'cvvitacon' : host.includes('cambur.cvcrm') ? 'cvcambur' : host.includes('cvcrm') ? 'cv' : host.includes('oneinnovation') ? 'one' : host.includes('dommus2') ? 'dommus' : host === 'painel.dommus.com.br' ? 'dommusgu' : host === 'app.liorassociados.com.br' ? 'lior' : host === 'metrocasa.anapro.com.br' ? 'anapro' : host === 'portal.sivez.com.br' ? 'sivez' : host === 'planoeplano.my.site.com' ? 'planoeplano' : host === 'vendas.canopus.com.br' ? 'canopus' : null;
  if (!FONTE) return;
  const TOPO = window.top === window.self;
  if (FONTE !== 'one' && !TOPO) return;          // BLL, CV e Dommus: só a página principal
  let INTERVALO = FONTE === 'bll' ? 60000 : 90000;
  const ID = Math.random().toString(36).slice(2);
  const st = { fase: 'iniciando', ultimo: null, mudancas: 0, erro: null, sessao: false, aviso: null };
  let cfg = FONTE === 'one' ? { sincronizar: false, recarregar: 'nenhum', intervalo: 120 } : null;

  // ---------- armazenamento (compartilhado entre as abas do robô) ----------
  const gget = (k, d) => { try { return GM_getValue(k, d); } catch (e) { return d; } };
  const gset = (k, v) => { try { GM_setValue(k, v); } catch (e) {} };
  const chave = () => (gget('chave', '') || '').trim();
  function batimento() {
    const hb = { id: ID, t: Date.now() };
    gset('hb:' + FONTE, hb);
    try { localStorage.setItem('roboEspelho:hb', JSON.stringify(hb)); } catch (e) {}
  }
  function outroVivo() { const hb = gget('hb:' + FONTE, null); return hb && hb.id !== ID && (Date.now() - hb.t) < Math.max(150000, INTERVALO * 2.5); }

  // ---------- selo na tela ----------
  const host$ = document.createElement('div');
  host$.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483646';
  const sh = host$.attachShadow({ mode: 'open' });
  sh.innerHTML = `<style>
    .b{font:12px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#182030;color:#eef1f7;border-radius:10px;padding:7px 10px;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:320px;display:flex;flex-direction:column;gap:6px}
    .l{display:flex;align-items:center;gap:7px;cursor:pointer}
    .d{width:8px;height:8px;border-radius:50%;background:#8b94a6;flex:none}
    .ok .d{background:#34b233}.warn .d{background:#e0a100}.bad .d{background:#e8473a}
    .f{display:none;gap:6px}.aberto .f{display:flex}
    .m{align-items:center;cursor:pointer;font-size:11px}.m input{flex:none;width:auto;margin:0}
    input{flex:1;min-width:0;border:0;border-radius:6px;padding:5px 7px;font:inherit;color:#182030}
    button{border:0;border-radius:6px;padding:5px 9px;font:inherit;font-weight:600;background:#7d97ff;color:#0b1230;cursor:pointer}
  </style><div class="b" id="b"><div class="l" id="l"><span class="d"></span><span id="t">Robô do Espelho</span></div>
  <div class="f"><input id="k" type="password" placeholder="Cole a chave do robô (ROBO-...)" autocomplete="off"><button id="s">Salvar</button></div>
  <label class="f m"><input id="m24" type="checkbox"><span id="m24t">Robô 24h: entra sozinho quando a sessão cai</span></label></div>`;
  const $ = id => sh.getElementById(id);
  let mostrar = FONTE !== 'one' && FONTE !== 'dommusgu';   // na ONE, o selo só aparece no quadro do espelho; no painel do Dommus, só ao renovar
  const montar = () => { if (mostrar && document.body && document.body.tagName === 'BODY' && !host$.isConnected) document.body.appendChild(host$); };
  montar();
  $('l').addEventListener('click', () => $('b').classList.toggle('aberto'));
  $('s').addEventListener('click', () => { const v = $('k').value.trim(); if (!v) return; gset('chave', v); $('k').value = ''; $('b').classList.remove('aberto'); st.erro = null; ciclo(); });
  try { $('m24').checked = !!gget('modo24h', false); $('m24').addEventListener('change', () => { gset('modo24h', !!$('m24').checked); pintar(); }); } catch (e) {}
  const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function pintar() {
    montar();
    const b = $('b'); b.classList.remove('ok', 'warn', 'bad');
    let txt;
    if (!chave()) { b.classList.add('warn', 'aberto'); txt = 'Robô do Espelho: cole a chave para começar'; }
    else if (st.sessao) { b.classList.add('bad'); txt = 'Robô do Espelho: sessão expirada — faça login'; }
    else if (st.erro) { b.classList.add('bad'); txt = 'Robô do Espelho: ' + st.erro; }
    else if (st.aviso) { b.classList.add('warn'); txt = 'Robô do Espelho: ' + st.aviso; }
    else if (st.fase === 'espera') { b.classList.add('ok'); txt = 'Robô do Espelho: outra aba já está atualizando'; }
    else if (st.fase === 'mapeando') { b.classList.add('ok'); txt = 'Robô do Espelho · lendo o espelho da ONE (fase de teste) · ' + hora(st.ultimo || Date.now()); }
    else if (st.ultimo) { b.classList.add('ok'); txt = 'Robô do Espelho · ao vivo · ' + hora(st.ultimo) + (st.mudancas ? ' · ' + st.mudancas + ' mudança(s)' : ''); }
    else txt = 'Robô do Espelho · iniciando…';
    $('t').textContent = gget('modo24h', false) ? txt.replace('Robô do Espelho', 'Robô 24h') : txt;
    try { $('m24t').textContent = 'Robô 24h: entra sozinho quando a sessão cai' + (gget('login:' + location.hostname, null) ? ' · login guardado' : ''); } catch (e) {}
  }

  // ---------- servidor ----------
  function rpcGM(fn, args) {
    return new Promise((ok, falha) => {
      GM_xmlhttpRequest({ method: 'POST', url: API + fn, headers: { apikey: KEY, 'Content-Type': 'application/json' }, data: JSON.stringify(args),
        onload: r => { if (r.status >= 200 && r.status < 300) { try { ok(r.responseText ? JSON.parse(r.responseText) : null); } catch (e) { ok(null); } } else { const e = new Error(r.responseText); e.status = r.status; falha(e); } },
        onerror: () => falha(new Error('rede')), ontimeout: () => falha(new Error('tempo')) });
    });
  }
  async function rpc(fn, args) {
    let r;
    try { r = await fetch(API + fn, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) }); }
    catch (e) { if (typeof GM_xmlhttpRequest === 'function') return rpcGM(fn, args); throw e; }
    const t = await r.text();
    if (!r.ok) { const e = new Error(t); e.status = r.status; throw e; }
    return t ? JSON.parse(t) : null;
  }

  // ---------- robô 24h: entra sozinho quando a sessão cai ----------
  // Só vale no navegador marcado como "Robô 24h" (a VPS). O login de cada sistema fica guardado só neste navegador
  // (armazenamento do Tampermonkey) e é gravado quando você entra uma vez à mão com o modo ligado. Nada disso sai daqui:
  // para o servidor vão só o resultado ("tentou", "entrou", "pediu código"). Captcha ou código: não mexe, avisa.
  const NOME_FONTE = { bll: 'BLL', cv: 'CV da VitaUrbana', cvmaskan: 'CV da Maskan', cvvitacon: 'CV da Vitacon', cvcambur: 'CV da Cambur',
    dommus: 'Dommus da Mundo Apto', dommusgu: 'painel do Dommus', lior: 'Lior', anapro: 'Anapro da Metrocasa', sivez: 'SIVEZ', planoeplano: 'portal da Plano&Plano', canopus: 'portal da Canopus', one: 'portal da ONE' };
  const modo24h = () => !!gget('modo24h', false);
  const loginDe = h => gget('login:' + h, null);
  let entrandoAuto = false;
  function foraDoPortalPP() {                      // a raiz do endereço da Plano&Plano é outro site (Bot Priscila), com outro login
    return FONTE === 'planoeplano' && !/^\/corretores\b/i.test(location.pathname);
  }
  function visivel(el) {
    if (!el || el.disabled) return false;
    const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
    const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function formLogin() {
    const pw = [...document.querySelectorAll('input[type=password]')].find(visivel);
    if (!pw) return null;
    const escopo = pw.form || document;
    const cands = [...escopo.querySelectorAll('input')].filter(i => i !== pw && visivel(i) && /^(text|email|tel|number|)$/i.test(i.getAttribute('type') || ''));
    let user = null;
    for (const c of cands) if (c.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING) user = c;
    if (!user) user = cands[0] || null;
    const btns = [...escopo.querySelectorAll('button, input[type=submit], input[type=button], [role=button]')].filter(visivel);
    const btn = btns.find(b => /entrar|acessar|login|logar|sign in/i.test(String(b.textContent || b.value || '').trim()))
             || btns.find(b => /^submit$/i.test(b.getAttribute('type') || '')) || null;
    return { pw, user, btn, form: pw.form || null };
  }
  function temDesafio() {                          // captcha ou código pedido pelo sistema: o robô não mexe
    if (document.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, input[autocomplete="one-time-code"]')) return true;
    const t = String(document.body && document.body.innerText || '').slice(0, 5000);
    return /c[óo]digo de (verifica|seguran|acesso|confirma)|enviamos um c[óo]digo|token (enviado|de acesso)|n[ãa]o sou um rob[ôo]|autentica[çc][ãa]o em dois/i.test(t);
  }
  function digitar(el, v) {
    const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
    try { el.focus(); } catch (e) {}
    if (d && d.set) d.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function diag24(resultado, extra) {
    if (!chave()) return;
    rpc('diagnostico_robo', { p_chave: chave(), p_fonte: FONTE === 'dommusgu' ? 'dommus' : FONTE, p_caminho: '/robo24h/' + host,
      p_info: Object.assign({ versao: VERSAO, em: new Date().toISOString(), resultado, pagina: location.pathname }, extra || {}) }).catch(() => {});
  }
  function avisar24(rotulo, motivo) {
    if (!chave()) return;
    rpc('alerta_robo', { p_chave: chave(), p_fonte: FONTE === 'dommusgu' ? 'dommus' : FONTE,
      p_msg: 'O robô 24h não conseguiu entrar sozinho no ' + rotulo + ' (' + motivo + '). Abra esse portal no Chrome do computador e entre à mão.' }).catch(() => {});
  }
  function guardarLoginAoEntrar() {               // modo 24h ligado e você entrando à mão: guarda o login deste sistema
    const pegar = () => {
      if (entrandoAuto || !modo24h() || foraDoPortalPP()) return;
      const f = formLogin(); if (!f || !f.user) return;
      const u = String(f.user.value || '').trim(), sn = String(f.pw.value || '');
      if (!u || !sn) return;
      const ant = loginDe(host);
      if (ant && ant.u === u && ant.s === sn) return;
      gset('login:' + host, { u, s: sn, em: Date.now() });
      gset('tentativa:' + host, { t: 0, n: 0 });
      st.aviso = 'login deste sistema guardado no robô 24h'; pintar(); diag24('login_guardado');
    };
    document.addEventListener('submit', pegar, true);
    document.addEventListener('click', e => { const el = e.target; if (el && el.closest && el.closest('button, input[type=submit], input[type=button], [role=button]')) pegar(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Enter') pegar(); }, true);
  }
  function entrarSozinho(rotulo) {                 // true = tentou (ou está esperando para tentar de novo)
    if (!modo24h() || FONTE === 'one' || foraDoPortalPP()) return false;
    const cred = loginDe(host); if (!cred) return false;
    const f = formLogin(); if (!f) return false;
    const tent = gget('tentativa:' + host, { t: 0, n: 0 });
    if (tent.n >= 3) { st.sessao = true; pintar(); avisar24(rotulo, 'três tentativas sem conseguir'); return false; }
    if (Date.now() - tent.t < 10 * 60000) return true;
    if (temDesafio()) { gset('tentativa:' + host, { t: Date.now(), n: 3 }); diag24('desafio'); avisar24(rotulo, 'pediu código ou captcha'); return false; }
    gset('tentativa:' + host, { t: Date.now(), n: tent.n + 1 });
    entrandoAuto = true;
    if (f.user) digitar(f.user, cred.u);
    digitar(f.pw, cred.s);
    st.aviso = 'entrando sozinho no ' + rotulo; pintar(); diag24('tentou', { n: tent.n + 1 });
    setTimeout(() => {
      try {
        if (f.btn) f.btn.click();
        else if (f.form && f.form.requestSubmit) f.form.requestSubmit();
        else f.pw.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      } finally { setTimeout(() => { entrandoAuto = false; }, 3000); }
    }, 800);
    return true;
  }
  function voltarAoLogin() {                       // sessão caiu no robô 24h: abre de novo a página do sistema, que leva ao login
    if (!modo24h() || FONTE === 'one' || !loginDe(host)) return false;
    if (gget('tentativa:' + host, { t: 0, n: 0 }).n >= 3) return false;
    if (Date.now() - gget('volta:' + host, 0) < 10 * 60000) return false;
    gset('volta:' + host, Date.now());
    st.aviso = 'a sessão caiu: entrando de novo'; pintar(); diag24('voltando');
    const casa = String(gget('home:' + host, '') || (FONTE === 'planoeplano' ? '/corretores/s/' : '/'));
    setTimeout(() => { location.href = location.origin + (casa.charAt(0) === '/' ? casa : '/'); }, 1500);
    return true;
  }

  // ---------- painel do Dommus: volta para o VENDE quando a entrada do espelho vence ----------
  // A entrada no VENDE (espelho da Mundo Apto) vence umas 3 h depois do login, mas o painel continua logado. Quando foi o robô
  // que mandou a aba para cá, ou quando a aba do robô caiu aqui sozinha, ele clica em "Acessar" no card VENDE. Nunca digita
  // senha: se o painel pedir login, só avisa. Painel aberto por você só é mexido no modo Robô 24h, e só quando nenhum espelho está vivo.
  if (FONTE === 'dommusgu') {
    const agora = Date.now(), renov = gget('dommus:renov', 0), hbD = gget('hb:dommus', null);
    const pedido = agora - renov < 5 * 60000;
    const caiu = !!hbD && agora - hbD.t < 15 * 60000 && /dommus2\.com\.br/.test(document.referrer || '') && agora - renov > 30 * 60000;
    if (modo24h()) {
      guardarLoginAoEntrar();
      if (loginDe(host) && formLogin()) { gset('dommus:renov', Date.now()); mostrar = true; pintar(); setTimeout(() => entrarSozinho('painel do Dommus'), 3000); return; }
    }
    const parado = modo24h() && !!chave() && (!hbD || agora - hbD.t > 15 * 60000) && agora - renov > 30 * 60000;   // Robô 24h e nenhum espelho da Mundo Apto vivo
    if (!pedido && !caiu && !parado) return;
    const avisar = msg => { if (chave()) rpc('alerta_robo', { p_chave: chave(), p_fonte: 'dommus', p_msg: msg }).catch(() => {}); };
    mostrar = true;
    if (agora - gget('dommus:clique', 0) < 10 * 60000) {   // já clicou em Acessar há pouco e caiu de novo: não insiste
      st.sessao = true; pintar();
      avisar('Não consegui voltar para o espelho da Mundo Apto pelo painel do Dommus. Entre no VENDE pelo Chrome do computador para os projetos continuarem ao vivo.');
      return;
    }
    if (caiu || parado) gset('dommus:renov', agora);
    st.aviso = 'voltando para o espelho da Mundo Apto'; pintar();
    const t0 = Date.now();
    const tentar = () => {
      if (/\/login/.test(location.pathname) || document.querySelector('input[type=password]')) {
        if (modo24h() && loginDe(host) && entrarSozinho('painel do Dommus')) return;
        st.aviso = null; st.sessao = true; pintar();
        avisar('O painel do Dommus pediu login de novo no Chrome do computador. Entre com a senha para os projetos da Mundo Apto continuarem ao vivo.');
        return;
      }
      const b = [...document.querySelectorAll('button.btn-acessar')].find(x => !x.disabled && /^VENDE\b/i.test((((x.closest('.conteudo-section') || x.parentElement).querySelector('.title')) || {}).textContent || ''));
      if (b) { gset('dommus:clique', Date.now()); b.click(); return; }
      if (Date.now() - t0 < 60000) setTimeout(tentar, 2000);
      else { st.aviso = 'não achei o Acessar do VENDE no painel'; pintar(); }
    };
    setTimeout(tentar, parado ? 10000 : 2500);   // painel aberto por você: dá tempo de ver o aviso antes de sair da página
    return;
  }

  // ---------- leitura BLL e CV ----------
  const MAPA_BLL = { 0: 'disponivel', 1: 'reservada', 2: 'vendida', 3: 'processo_final' };
  const MAPA_CV = { disponivel: 'disponivel', reservada: 'reservada', vendida: 'vendida', processo_final: 'processo_final', emprocesso: 'processo_final' };
  class Sessao extends Error {}

  let cfgFonte = null;
  async function lerConfigFonte() {
    try { const c = await rpc('robo_config', { p_chave: chave(), p_fonte: FONTE }); if (c && typeof c === 'object') cfgFonte = c; }
    catch (e) { if (e && (e.status === 401 || e.status === 403)) throw e; }
  }
  async function lerBLL() {
    let tok = '';
    try { tok = localStorage.getItem('@BLL:token') || ''; const p = JSON.parse(tok); if (typeof p === 'string') tok = p; } catch (e) {}
    if (!tok) throw new Sessao('sem login');
    const lista = (cfgFonte && Array.isArray(cfgFonte.empreendimentos) && cfgFonte.empreendimentos.length) ? cfgFonte.empreendimentos : [{ id: 14, projeto: 'raj-mendes' }];
    const out = [];
    for (const e of lista) {
      const r = await fetch('/api/unidades/empreendimento/' + encodeURIComponent(e.id), { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
      if (r.status === 401 || r.status === 403) throw new Sessao('401');
      if (!r.ok) { out.push({ projeto: e.projeto, erro: 'BLL respondeu ' + r.status }); continue; }
      const us = await r.json();
      const s = {};
      for (const u of us) { const v = MAPA_BLL[u.status]; if (v && u.numero != null) s[String(u.numero).trim()] = v; }
      out.push({ projeto: e.projeto, status: s });
    }
    return out;
  }
  // Maskan: a unidade vem como "HIS 2 - 1802", "T00-0102", "U-141", "L00-0001"... No app fica só o número
  // (sem zeros à esquerda) e as lojas como "Loja N" (mesma regra usada para montar os projetos).
  function chaveMaskan(nome, tip) {
    const s = String(nome || '').trim();
    const partes = s.split(/\s*-\s*/);
    let p = partes[partes.length - 1].trim();
    if (/^\d+$/.test(p)) p = String(parseInt(p, 10));
    if (Number(tip) === 17 || /^LOJA/i.test(s)) { const n = /^\d+$/.test(p) ? parseInt(p, 10) : 0; return n ? 'Loja ' + n : 'Loja'; }
    return p;
  }
  // Vitacon: "U-0503", "A-1203", "U1503-01", "LOJA 01"... No app fica o número sem zeros à esquerda; o prefixo só fica quando a
  // torre ou o tipo repete o número (lista "manter" de cada mapa, vinda do servidor) e as lojas viram "Loja N". Vagas e
  // lockers ficam de fora (mesma regra usada para montar os projetos, vitacon/cv/montar_vitacon_cv.py).
  function chaveVitacon(nome, area, m) {
    const s = semAcento(String(nome || '')).replace(/\s+/g, '');
    if (/^V[DSGPTU]-?\d/.test(s) || /^\d+P$/.test(s) || /^VAGA/.test(s)) return null;
    const a = parseFloat(String(area == null ? '' : area).replace(',', '.'));
    if (a > 0 && a < 3) return null;
    if (/^[AB]?(LOJA|LJ)/.test(s) || s === 'RESTAURANTE') {
      const d = String(nome).match(/\d+/g), t = /^([AB])LOJA/.exec(s);
      return (d || t) ? ('Loja ' + (t ? t[1] : '') + (d ? String(parseInt(d[d.length - 1], 10)) : '')).trim() : (s === 'RESTAURANTE' ? 'Restaurante' : 'Loja');
    }
    const p = /^([A-Z]{1,2})?-?(\d{2,5})(?:-(\d{2}))?([A-Z.]*)$/.exec(s);
    if (!p) return String(nome).trim();
    const rot = String(parseInt(p[2], 10)) + (p[3] ? '-' + p[3] : '') + (p[4] || '').replace(/^\.+|\.+$/g, '');
    return (m && Array.isArray(m.manter) && p[1] && m.manter.includes(p[1])) ? p[1] + '-' + rot : rot;
  }
  // unidade de investidor (lista "inv" do mapa, vinda do servidor): o CV mostra como disponível, mas a Vitacon já vendeu
  // (valor zerado ou simbólico na tabela, como disse o diretor da Vitacon em 08/10/2026); no app ela segue vendida
  const investidor = (k, st, m) => (st === 'disponivel' && m && Array.isArray(m.inv) && m.inv.includes(k) ? 'vendida' : st);
  // bloco que o servidor manda ignorar no mapa (lista "ignorar" com os ids de bloco do CV): aparece no mapa, mas não é do projeto
  const foraBloco = (j, m) => !!(m && Array.isArray(m.ignorar) && m.ignorar.length && Object.keys(j).some(k => /bloco/i.test(k) && m.ignorar.map(String).includes(String(j[k]).trim())));
  const SITUACAO_CV = { 1: 'disponivel', 2: 'reservada', 3: 'vendida', 5: 'processo_final' };
  async function lerCV() {
    const out = [];
    const padrao = FONTE === 'cv' ? [['23', 'consolacao'], ['28', 'sumare']] : [];
    const mapas = (cfgFonte && Array.isArray(cfgFonte.mapas) && cfgFonte.mapas.length) ? cfgFonte.mapas.map(m => [String(m.id), m.projeto, m]) : padrao;
    const painel = (cfgFonte && /^[a-z]+$/.test(cfgFonte.painel || '')) ? cfgFonte.painel : 'imobiliaria';
    const modo = cfgFonte && cfgFonte.chave, porJson = modo === 'maskan' || modo === 'vitacon';
    for (const [id, projeto, mcfg] of mapas) {
      // um mapa com problema não derruba os outros (a lista vem do servidor, com os projetos em rodízio)
      let html;
      try {
        const r = await fetch('/' + painel + '/comercial/mapadisponibilidade/' + id, { credentials: 'include', cache: 'no-store' });
        html = await r.text();
      } catch (e) { out.push({ projeto, erro: 'rede' }); continue; }
      const d = new DOMParser().parseFromString(html, 'text/html');
      const blocos = d.querySelectorAll('.disp-bloco');
      if (!blocos.length) { if (/Acesse sua conta|Sua senha/i.test(html)) throw new Sessao('login'); out.push({ projeto, erro: 'mapa vazio' }); continue; }
      const s = {};
      blocos.forEach(b => {
        if (porJson) {
          let j = null; try { j = JSON.parse((b.querySelector('div') || {}).textContent || ''); } catch (e) {}
          if (j && foraBloco(j, mcfg)) return;
          if (j && j['data-filtro-nome-unidade'] && SITUACAO_CV[j['data-filtro-situacao']]) {
            const k = modo === 'vitacon' ? chaveVitacon(j['data-filtro-nome-unidade'], j['data-filtro-areaprivativa'], mcfg) : chaveMaskan(j['data-filtro-nome-unidade'], j['data-filtro-idtipologia']);
            if (k) s[k] = investidor(k, SITUACAO_CV[j['data-filtro-situacao']], mcfg);
            return;
          }
        }
        const c = ([...b.classList].find(x => x.startsWith('div-')) || '').replace('div-', '');
        const sp = b.querySelector('span'); const n = sp ? sp.textContent.trim() : '';
        const k = !n ? null : modo === 'vitacon' ? chaveVitacon(n, null, mcfg) : porJson ? chaveMaskan(n, null) : n;
        if (k && MAPA_CV[c]) s[k] = investidor(k, MAPA_CV[c], mcfg);
      });
      out.push({ projeto, status: s });
    }
    return out;
  }

  // ---------- leitura Dommus (Mundo Apto) ----------
  // Usa a mesma consulta da tela do espelho (ajax/Unidades.php, ação "buscar"): todas as unidades do empreendimento, com a
  // situação e, nas disponíveis, o preço. Só lê. Mesma regra usada para montar os projetos (central_mundoapto/montar_mundoapto.py):
  // vagas ficam de fora, lojas viram "Loja N", a letra depois do número ("2310 P", "509 ´P", "2901 M") sai e unidade
  // disponível com valor simbólico (abaixo de R$ 100 mil) fica como vendida. Dados de cliente e corretor não saem daqui.
  const D_SIMBOLICO = 100000;
  const txtD = v => String(v == null ? '' : v).toUpperCase();
  const valD = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };          // "**********" (indisponível) vira null
  const ehVagaD = u => txtD(u.tipoUnidade).startsWith('VAGA') || txtD(u.nome_bloco).includes('VAGA') || txtD(u.rotulo_unidade).startsWith('VG') || txtD(u.rotulo_unidade).startsWith('VAGA');
  const ehLojaD = u => { const r = txtD(u.rotulo_unidade), t = txtD(u.tipoUnidade); return t.includes('LOJA') || r.includes('LOJA') || /LJ\d/.test(r) || t.startsWith('NR1-3'); };
  function numD(rot) { const r = String(rot == null ? '' : rot).trim(); const m = /^(\d+)\s*[´`']?\s*([A-Z])$/.exec(r); return m ? m[1] : r; }
  function stD(u) {
    if (!String(u.descricao_disponibilidade || '').startsWith('DISPON')) return 'vendida';
    const v = valD(u.valor_unidade);
    return v != null && v < D_SIMBOLICO ? 'vendida' : 'disponivel';
  }
  function precoD(u) {
    const v = valD(u.valor_unidade);
    if (v == null || v < D_SIMBOLICO) return null;
    const o = { pp: Math.round(v * 100) / 100 };
    const av = valD(u.valor_avaliacao_padrao); if (av != null && av > 0) o.av = Math.round(av);
    return o;
  }
  function montarDommus(us, blocos, prefixos) {   // unidades do Dommus -> { status: {unidade: situação}, precos: {unidade: {pp, av}} }
    if (Array.isArray(blocos) && blocos.length) us = us.filter(u => blocos.includes(u.rotulo_bloco));
    const pre = u => (prefixos && typeof prefixos === 'object' && prefixos[u.rotulo_bloco]) || '';   // torres lado a lado num projeto só: "A-1001", "B-1001"
    const status = {}, precos = {};
    const pos = (k, u) => { const s = stD(u); status[k] = s; if (s === 'disponivel') { const p = precoD(u); if (p) precos[k] = p; } };
    for (const u of us) if (!ehVagaD(u) && !ehLojaD(u)) pos(pre(u) + numD(u.rotulo_unidade), u);
    const lojas = us.filter(u => ehLojaD(u) && !ehVagaD(u)).sort((a, b) => { const x = String(a.rotulo_unidade || ''), y = String(b.rotulo_unidade || ''); return x < y ? -1 : x > y ? 1 : 0; });
    lojas.forEach((u, i) => pos('Loja ' + (String(u.rotulo_unidade || '').replace(/\D/g, '').slice(-2).replace(/^0+/, '') || String(i + 1)), u));
    return { status, precos };
  }
  function renovarDommus() {                       // sessão do VENDE vencida: vai ao painel e volta pelo Acessar (no máximo 1 vez a cada 30 min)
    if (Date.now() - gget('dommus:renov', 0) < 30 * 60000) return false;
    gset('dommus:renov', Date.now());
    st.aviso = 'renovando a entrada no Dommus'; st.sessao = false;
    setTimeout(() => { location.href = 'https://painel.dommus.com.br/dashboard'; }, 1500);
    return true;
  }
  // Canopus: espelho do portal do corretor (vendas.canopus.com.br). A tela do espelho chama a API com o idToken da sessão
  // guardada em "@canopus"; o robô faz a mesma chamada, um empreendimento por item do rodízio (id = EmgCodigo do portal).
  // Situação pelo nome da legenda (a cor da unidade): Disponível; Reserva Temporária, para Venda e Definitiva = reservada;
  // P.A. e minutas = em contrato; Assinado e o resto = vendida. Loja vem como tipo "L" e no app fica "Loja N".
  // Preço: valor da unidade no espelho, só nas disponíveis; vai pela precos_canopus, que corrige à vista e fluxo na mesma proporção.
  const LETRA_CANOPUS = { A: 'disponivel', T: 'reservada', V: 'reservada', D: 'reservada', E: 'vendida' };
  function situacaoCanopus(rotulo, letra) {
    const s = semAcento(String(rotulo || '')).trim();
    if (!s) return LETRA_CANOPUS[String(letra || '').toUpperCase()] || 'vendida';
    if (/^DISPONIVEL/.test(s)) return 'disponivel';
    if (/RESERVA/.test(s)) return 'reservada';
    if (/^P\.?\s*A\.?$|MINUTA/.test(s)) return 'processo_final';
    return 'vendida';
  }
  async function lerCanopus() {
    let tok = '';
    try { const o = JSON.parse(localStorage.getItem('@canopus') || 'null'); tok = (o && o.token && o.token.idToken) || ''; } catch (e) {}
    if (!tok) throw new Sessao('sem login');
    const mapas = (cfgFonte && Array.isArray(cfgFonte.mapas)) ? cfgFonte.mapas : [];
    if (!mapas.length) throw new Error('sem a lista de projetos do servidor');
    const out = [];
    for (const m of mapas) {
      if (!m || m.id == null || !m.projeto) continue;
      const r = await fetch('https://backend-prd-portalcorretor.canopus.com.br/api/v1/Unidades/buscar?ItensPorPagina=1000&EmgCodigo=' + encodeURIComponent(m.id), { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, cache: 'no-store' });
      if (r.status === 401 || r.status === 403) throw new Sessao(String(r.status));
      if (!r.ok) { out.push({ projeto: m.projeto, erro: 'Canopus respondeu ' + r.status }); continue; }
      const j = await r.json();
      if (!j || !Array.isArray(j.itens) || (j.totalPaginas || 1) > 1) { out.push({ projeto: m.projeto, erro: 'Canopus: resposta fora do formato' }); continue; }
      const legenda = {};
      for (const x of Array.isArray(j.status) ? j.status : []) if (x && x.hex) legenda[String(x.hex).toUpperCase()] = x.label;
      const status = {}, precos = {};
      for (const u of j.itens) {
        if (!u || u.un_Numero == null || isNaN(parseInt(u.un_Numero, 10))) continue;
        const n = parseInt(u.un_Numero, 10), k = String(u.un_Tipo || '').toUpperCase() === 'L' ? 'Loja ' + n : String(n);
        const sit = situacaoCanopus(legenda[String(u.cor_Hexadecimal || '').toUpperCase()], u.un_Status);
        status[k] = sit;
        const v = +u.valor_Unidade;
        if (sit === 'disponivel' && v >= 100000) precos[k] = { pp: Math.round(v * 100) / 100 };
      }
      out.push({ projeto: m.projeto, status, precos, fn: 'precos_canopus' });
    }
    return out;
  }
  async function lerDommus() {
    const mapas = (cfgFonte && Array.isArray(cfgFonte.mapas)) ? cfgFonte.mapas : [];
    if (!mapas.length) throw new Error('sem a lista de projetos do servidor');
    const out = [], cache = {};
    for (const m of mapas) {
      const alvos = Array.isArray(m.alvos) ? m.alvos : [{ projeto: m.projeto, blocos: m.blocos, prefixos: m.prefixos }];
      let us = cache[m.id];
      if (!us) {
        let r, t = '', j = null;
        try {
          r = await fetch('/2.0/ajax/Unidades.php', { method: 'POST', credentials: 'include', cache: 'no-store',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
            body: new URLSearchParams({ idSessaoPhp: '', action: 'buscar', id_empreendimento: String(m.id), filtrar: 'true' }) });
          t = await r.text();
        } catch (e) { alvos.forEach(a => out.push({ projeto: a.projeto, erro: 'rede' })); continue; }
        if (r.status === 401 || r.status === 403 || (r.redirected && !/Unidades\.php/.test(r.url))) throw new Sessao('login');
        try { j = JSON.parse(t); } catch (e) {}
        if (!Array.isArray(j)) { if (/senha|login|<form/i.test(t)) throw new Sessao('login'); alvos.forEach(a => out.push({ projeto: a.projeto, erro: 'resposta ' + r.status })); continue; }
        if (!j.length) { alvos.forEach(a => out.push({ projeto: a.projeto, erro: 'espelho vazio' })); continue; }
        us = cache[m.id] = j;
      }
      for (const a of alvos) { const l = montarDommus(us, a.blocos, a.prefixos); out.push({ projeto: a.projeto, status: l.status, precos: l.precos }); }
    }
    return out;
  }

  // ---------- leitura Lior (espelho de vendas da Lavvi, api-m.lavvi.com.br) ----------
  // Só lê (GET no sales-mirror) com o login que já está aberto nesta aba (cookie accessToken). Da resposta só usa código,
  // situação e valor das unidades; os dados de corretor e cliente que vêm junto são ignorados e não saem da aba.
  const MAPA_LIOR = { 10: 'disponivel', 11: 'reservada', 9: 'processo_final', 13: 'processo_final', 15: 'processo_final', 23: 'processo_final', 24: 'processo_final', 26: 'processo_final', 28: 'processo_final' };   // o resto (vendida, quitada, permuta, bloqueada, rateio...) = vendida
  function tokenLior() {
    const c = document.cookie.split(/;\s*/).find(x => x.indexOf('accessToken=') === 0);
    try { return c ? decodeURIComponent(c.slice(12)) : ''; } catch (e) { return ''; }
  }
  function montarLior(esp, alvo, fator) {          // espelho da Lior -> { status: {unidade: situação}, precos: {unidade: {pp}} } de um projeto do app
    const fs = (alvo.blocos || []).map(x => String(x).toUpperCase());
    const blocos = new Set((esp.project_block || []).filter(b => !fs.length || fs.some(f => String(b.name || '').toUpperCase().includes(f))).map(b => b.id));
    const por = new Map();
    for (const f of (esp.project_final || [])) for (const u of (f.project_unit || [])) {
      const b = u.block_id != null ? u.block_id : f.block_id;
      if (!blocos.has(b) || u.code == null || String(u.code).trim() === '') continue;
      const k = String(u.code).trim(), s = u.status_id == null ? null : u.status_id;
      const vpp = (s === 10 || s === 11) ? u.value_plus_percentage : null;
      const v = por.get(k);
      if (!v) { por.set(k, { s, vpp }); continue; }   // duplex repetido: fica a situação "à venda" e o primeiro valor
      if (v.vpp == null) v.vpp = vpp;
      if (v.s == null || ((s === 10 || s === 11) && v.s !== 10 && v.s !== 11)) { if (s != null) v.s = s; }
    }
    const status = {}, precos = {};
    for (const [k, v] of por) {
      const st = MAPA_LIOR[v.s] || 'vendida';
      status[k] = st;
      const p = v.vpp == null ? 0 : Number(Number(v.vpp).toFixed(2));   // valor da Lior em reais e centavos
      if ((st === 'disponivel' || st === 'reservada') && p > 0) precos[k] = { pp: Number((p * fator).toFixed(2)) };   // valor da Lior x fator = listagem do mês
    }
    return { status, precos };
  }
  async function lerLior() {
    const mapas = (cfgFonte && Array.isArray(cfgFonte.mapas)) ? cfgFonte.mapas : [];
    if (!mapas.length) throw new Error('sem a lista de projetos do servidor');
    const tok = tokenLior();
    if (!tok) throw new Sessao('sem login');
    const out = [];
    for (const m of mapas) {
      const alvos = Array.isArray(m.alvos) ? m.alvos : [];
      let r = null, j = null;
      try {
        r = await fetch('https://api-m.lavvi.com.br/api/v1/sales-mirror/' + encodeURIComponent(m.id), { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, cache: 'no-store' });
        if (r.status === 401 || r.status === 403) throw new Sessao('login');
        if (r.ok) j = await r.json();
      } catch (e) { if (e instanceof Sessao) throw e; alvos.forEach(a => out.push({ projeto: a.projeto, erro: 'rede' })); continue; }
      const esp = j && Array.isArray(j.project_final) ? j : (j && j.data && Array.isArray(j.data.project_final) ? j.data : null);
      if (!esp) { alvos.forEach(a => out.push({ projeto: a.projeto, erro: 'resposta ' + (r ? r.status : '?') })); continue; }
      const fator = Number(m.fator) > 0 ? Number(m.fator) : 1;
      for (const a of alvos) {
        const l = montarLior(esp, a, fator);
        if (!Object.keys(l.status).length) { out.push({ projeto: a.projeto, erro: 'espelho vazio' }); continue; }
        out.push({ projeto: a.projeto, status: l.status, precos: l.precos });
      }
    }
    return out;
  }

  // ---------- leitura Anapro (painel de vendas da Metrocasa) ----------
  // Só lê (GET no painel dinâmico) com o login que já está aberto nesta aba. Da resposta só usa bloco, número, situação e valor
  // das unidades; o resto (equipes, comissão etc.) é ignorado e não sai da aba. Nunca reserva nem clica em nada.
  function stAnapro(s) {
    const t = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '').toLowerCase();
    if (t === 'disponivel') return 'disponivel';
    if (t.indexOf('reserv') === 0 || t.indexOf('negocia') >= 0) return 'reservada';
    if (t.indexOf('emaprovacao') >= 0 || t.indexOf('analise') >= 0) return 'processo_final';
    return 'vendida';                               // vendida, permuta, venda suspensa, fora de venda
  }
  const numAnapro = n => String(n || '').trim().replace(/^[^-]{1,8}-/, '');   // "1-0901" -> "0901" (o bloco sai do número)
  function valorAnapro(v) {
    let s = String(v || '').replace(/[^\d.,-]/g, '');
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    const x = Number(s); return isFinite(x) ? x : 0;
  }
  async function lerAnapro() {
    const mapas = (cfgFonte && Array.isArray(cfgFonte.mapas)) ? cfgFonte.mapas : [];
    if (!mapas.length) throw new Error('sem a lista de projetos do servidor');
    const out = [];
    for (const m of mapas) {
      const alvos = Array.isArray(m.alvos) ? m.alvos : [];
      let us = null, r = null;
      try {
        const q = new URLSearchParams({ construtora: cfgFonte.construtora || '', empreendimento: m.enc || '', andarInicio: '', andarFim: '', numero: '',
          equipe: cfgFonte.equipe || '', tipoResposta: 'disponibilidade', obraTipo: 'I', _: String(Date.now()) });
        r = await fetch('/anapro/ws/painelDinamico.aspx?' + q.toString(), { credentials: 'include', cache: 'no-store' });
        const t = await r.text();
        const caminho = new URL(r.url || location.href, location.href).pathname;
        if (r.status === 401 || r.status === 403 || (r.redirected && !/painelDinamico/i.test(caminho)) || /type=["']?password/i.test(t)) throw new Sessao('login');
        if (r.ok && t.indexOf('<Unidade') >= 0) us = [...new DOMParser().parseFromString(t, 'text/xml').getElementsByTagName('Unidade')];
      } catch (e) { if (e instanceof Sessao) throw e; alvos.forEach(a => out.push({ projeto: a.projeto, erro: 'rede' })); continue; }
      if (!us || !us.length) { alvos.forEach(a => out.push({ projeto: a.projeto, erro: 'resposta ' + (r ? r.status : '?') })); continue; }
      for (const a of alvos) {
        const bl = new Set((a.blocos || []).map(String));
        const status = {}, precos = {};
        for (const u of us) {
          if (bl.size && !bl.has(String(u.getAttribute('Bloco') || ''))) continue;
          const n = numAnapro(u.getAttribute('Numero')); if (!n) continue;
          const s = stAnapro(u.getAttribute('Status'));
          status[n] = s;
          const v = valorAnapro(u.getAttribute('ValorVenda'));
          if ((s === 'disponivel' || s === 'reservada') && v > 0) precos[n] = { pp: Number(v.toFixed(2)) };
        }
        if (!Object.keys(status).length) { out.push({ projeto: a.projeto, erro: 'espelho vazio' }); continue; }
        out.push({ projeto: a.projeto, status, precos });
      }
    }
    return out;
  }

  // ---------- leitura SIVEZ (EZTEC) ----------
  // Lê a mesma tela que o corretor abre pelo mapa (espelhoSivez.do), uma torre por vez e sem clicar em nada
  // (nunca em "Criar Proposta"). O endereço de cada torre sai do próprio mapa e fica só na memória desta aba.
  // Verde = disponível; as outras cores = vendida (o SIVEZ não mostra ao corretor se está reservada). Vagas ficam de fora.
  let linksSivez = null, linksSivezEm = 0;
  const cruaSivez = {};                            // última leitura crua mandada de cada torre (para completar metragem)
  const numSivez = s => Number(String(s).replace(/\./g, '').replace(',', '.'));
  const pausaSivez = ms => new Promise(r => setTimeout(r, ms));
  async function htmlSivez(url, re) {
    const r = await fetch(url, { credentials: 'include', cache: 'no-store' });
    const b = await r.arrayBuffer();
    let t; try { t = new TextDecoder('windows-1252').decode(b); } catch (e) { t = new TextDecoder().decode(b); }
    const caminho = new URL(r.url || location.href, location.href).pathname;
    if (r.status === 401 || r.status === 403 || (r.redirected && !re.test(caminho)) || /type=["']?password/i.test(t)) throw new Sessao('login');
    if (!r.ok) throw new Error('resposta ' + r.status);
    return t;
  }
  async function mapaSivez() {                     // torre -> endereço do espelho, nome e contagem do mapa
    if (linksSivez && Date.now() - linksSivezEm < 3600000) return linksSivez;
    const t = await htmlSivez('/Crm/mapaSivez.do?mapa=1&busca=todos&tipo=VENDAS', /mapaSivez/i);
    const doc = new DOMParser().parseFromString(t, 'text/html');
    const tx = c => String(c && c.textContent || '').replace(/\s+/g, ' ').trim();
    const nm = c => Number(tx(c).replace(/\D/g, '')) || 0;
    const emps = {};
    doc.querySelectorAll('tr.emp').forEach(tr => { emps[tr.getAttribute('rel')] = tx(tr.cells[1]); });
    const links = {};
    doc.querySelectorAll('tr.blocos').forEach(tr => {
      const m = /window\.open\(\s*['"]([^'"]+)['"]/.exec(tr.getAttribute('onclick') || ''); if (!m) return;
      let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), location.href); } catch (e) { return; }
      if (!/espelhoSivez/i.test(u.pathname)) return;
      const rel = (/\bemp(\d+)\b/.exec(String(tr.className)) || [])[1];
      links[u.searchParams.get('vEMPR_CODIGO') + ':' + u.searchParams.get('vBLC_CODIGO')] =
        { url: u.pathname + u.search, emp: emps[rel] || '', torre: tx(tr.cells[1]), c: [3, 5, 7, 9, 11, 13].map(i => nm(tr.cells[i])) };
    });
    if (!Object.keys(links).length) { if (/senha|login/i.test(t)) throw new Sessao('login'); throw new Error('mapa do SIVEZ sem torres'); }
    linksSivez = links; linksSivezEm = Date.now();
    return links;
  }
  function vagaSivez(u) {
    return /^\d+[A-Z]?[MGP]\//.test(u.n) || /\/\d*S{1,2}$/.test(u.n) || /COBERTA/i.test(u.n) || /^VAGA/i.test(u.ag || '') || /VAGA|GARAGEM|DEP[OÓ]SITO/i.test(u.mod || '');
  }
  function espelhoSivez(t) {                       // { us: [{ n, v, lin, col, a, mod, ag, p, tab }], cab }
    const d = new DOMParser().parseFromString(t, 'text/html');
    const us = [];
    for (const td of d.querySelectorAll('td.undFormat')) {
      const sp = td.querySelector('span.undDesc'); if (!sp) continue;
      const cor = sp.getAttribute('data-color') || '';
      const n = String(sp.textContent || '').trim();
      if (!cor || !n || !/\d/.test(n)) continue;   // rótulos de andar (TER, SUB) e casas vazias
      const tr = td.parentElement;
      const u = { n, v: cor === 'verde', lin: tr ? tr.rowIndex : -1, col: td.cellIndex };
      const fm = td.querySelector('.float-menu');
      if (fm) for (const li of fm.querySelectorAll('li')) {
        const x = String(li.textContent || '').replace(/\s+/g, ' ').trim(); let m;
        if ((m = /^Agrupador:\s*(.*)$/i.exec(x))) u.ag = m[1].slice(0, 80);
        else if ((m = /^Metragem:\s*([\d.]+(?:,\d+)?)/i.exec(x))) u.a = numSivez(m[1]);
        else if ((m = /^Modalidade:\s*(.*)$/i.exec(x))) u.mod = m[1].slice(0, 30);
        else if (u.p == null && (m = /^([A-Z0-9]{3,12})\s*R\$\s*([\d.]+,\d{2})/.exec(x))) { u.tab = m[1]; u.p = numSivez(m[2]); }
      }
      if (!vagaSivez(u)) us.push(u);
    }
    const corpo = d.body ? d.body.cloneNode(true) : null;
    if (corpo) corpo.querySelectorAll('table,script,style').forEach(e => e.remove());
    const cab = corpo ? String(corpo.textContent || '').replace(/\s+/g, ' ').replace(/Alerta do SIVEZ Mensagem de alerta\. Fechar/g, '').trim().slice(0, 300) : '';
    return { us, cab };
  }
  async function cruaParaServidor(k, L, e, projeto) {
    const cel = e.us.map(u => [u.n, u.v ? 1 : 0, u.lin, u.col, u.a == null ? null : u.a, u.mod || null, u.ag || null, u.p == null ? null : u.p, u.tab || null]);
    try {
      await rpc('leitura_robo', { p_chave: chave(), p_fonte: 'sivez', p_alvo: k, p_projeto: projeto || null, p_rotulo: (L.emp + ' | ' + L.torre).slice(0, 300), p_celulas: cel,
        p_info: { versao: VERSAO, em: new Date().toISOString(), emp: L.emp, torre: L.torre, mapa: L.c, cab: e.cab } });
      cruaSivez[k] = Date.now();
    } catch (x) { if (x && (x.status === 401 || x.status === 403)) throw x; }
  }
  async function lerSivez() {
    const mapas = (cfgFonte && Array.isArray(cfgFonte.mapas)) ? cfgFonte.mapas : [];
    if (!mapas.length) throw new Error('sem a lista de projetos do servidor');
    const links = await mapaSivez();
    const out = [];
    for (const m of mapas) {
      const ks = (Array.isArray(m.blocos) && m.blocos.length ? m.blocos : [m.alvo]).map(x => String(x || '')).filter(Boolean);
      const lidas = []; let falha = ks.length ? null : 'sem torre';
      for (const k of ks) {
        const L = links[k];
        if (!L) { falha = 'torre fora do mapa'; break; }
        try { lidas.push({ k, L, e: espelhoSivez(await htmlSivez(L.url, /espelhoSivez/i)) }); }
        catch (e) { if (e instanceof Sessao) throw e; falha = 'rede'; break; }
        await pausaSivez(300);
      }
      if (!m.projeto) {                            // descoberta: manda a leitura crua para montar o projeto no app
        for (const x of lidas) await cruaParaServidor(x.k, x.L, x.e, null);
        continue;
      }
      if (falha) { out.push({ projeto: m.projeto, erro: falha }); continue; }
      const status = {}, precos = {};
      for (const x of lidas) {
        const pre = (m.prefixos && m.prefixos[x.k]) || '';
        for (const u of x.e.us) {
          status[pre + u.n] = u.v ? 'disponivel' : 'vendida';
          if (u.v && u.p > 0) precos[pre + u.n] = { pp: Number(u.p.toFixed(2)) };
        }
        if (!cruaSivez[x.k] || Date.now() - cruaSivez[x.k] > 6 * 3600000) await cruaParaServidor(x.k, x.L, x.e, m.projeto);
      }
      if (!Object.keys(status).length) { out.push({ projeto: m.projeto, erro: 'espelho vazio' }); continue; }
      out.push({ projeto: m.projeto, status, precos: Object.keys(precos).length ? precos : null });
    }
    return out;
  }

  // ---------- leitura Plano&Plano (portal do corretor, Salesforce) ----------
  // Faz a mesma chamada que a tela do espelho faz (EspelhoVendasController.obterBlocosNovo), com a sessão já aberta neste
  // Chrome. Só leitura. Para o servidor vão só número, bloco, andar, final, área, situação, enquadramento, dormitórios,
  // classificação e preço de tabela de cada unidade: nada de quem mexeu na unidade nem do motivo do status.
  let ppSeq = 0;
  const pausaPP = ms => new Promise(r => setTimeout(r, ms));
  function recarregarPP() {                         // o portal trocou de versão (clientOutOfSync): recarrega no máximo a cada 10 min
    if (Date.now() - gget('pp:recarga', 0) < 10 * 60000) return;
    gset('pp:recarga', Date.now());
    setTimeout(() => { try { location.reload(); } catch (e) {} }, 1500);
  }
  // A sessão (token e contexto do Aura) fica em Aura.initConfig só quando o script da página roda antes do framework. Com o
  // framework já pronto (é o que acontece no Chrome do Mac), a página não deixa nada ali: a configuração vem do HTML do próprio
  // portal e o token, do cookie que ela indica. Fica só na memória desta aba.
  let ppSessao = null;
  function configPP(html) {                        // objeto "auraConfig = {...}" do HTML, achando a chave que fecha
    const i = html.search(/\bauraConfig\s*=\s*\{/); if (i < 0) return null;
    const ini = html.indexOf('{', i);
    let nivel = 0, texto = false, escape = false;
    for (let k = ini; k < html.length; k++) {
      const ch = html[k];
      if (texto) { if (escape) escape = false; else if (ch === '\\') escape = true; else if (ch === '"') texto = false; continue; }
      if (ch === '"') texto = true;
      else if (ch === '{') nivel++;
      else if (ch === '}' && --nivel === 0) { try { return JSON.parse(html.slice(ini, k + 1)); } catch (e) { return null; } }
    }
    return null;
  }
  async function sessaoPP(nova) {                  // nova = o portal recusou a sessão que a aba tinha: busca outra
    const ic = W.Aura && W.Aura.initConfig;
    if (!nova && ic && ic.token && ic.context && ic.context.fwuid) return { token: ic.token, c: ic.context };
    if (!nova && ppSessao && Date.now() - ppSessao.em < 20 * 60000) return ppSessao;
    const r = await fetch('/corretores/s/', { credentials: 'same-origin', cache: 'no-store' }), html = await r.text();
    const cfg = r.ok ? configPP(html) : null, c = cfg && cfg.context, nome = cfg && cfg.eikoocnekot;
    if (!cfg && html.length < 20000 && /\/login/.test(html)) throw new Sessao('login');   // deslogado, o portal devolve só o desvio para o login
    const ck = nome ? document.cookie.split(/;\s*/).find(x => x.indexOf(nome + '=') === 0) : null;
    let token = ''; try { token = ck ? decodeURIComponent(ck.slice(nome.length + 1)) : ''; } catch (e) {}
    if (!c || !c.fwuid || !token) { if (nova || ppSessao) throw new Sessao('login'); throw new Error('portal ainda carregando'); }
    ppSessao = { token, c, em: Date.now() };
    return ppSessao;
  }
  async function apexPP(classe, metodo, params, nova) {
    if (/\/login\b/i.test(location.pathname)) throw new Sessao('login');
    const s = await sessaoPP(nova), c = s.c;
    const n = 9000 + (++ppSeq);
    const ctx = JSON.stringify({ mode: c.mode, fwuid: c.fwuid, app: c.app, loaded: c.loaded, dn: [], globals: {}, uad: true });
    const msg = { actions: [{ id: n + ';a', descriptor: 'aura://ApexActionController/ACTION$execute', callingDescriptor: 'UNKNOWN',
      params: { namespace: '', classname: classe, method: metodo, params: params, cacheable: false, isContinuation: false } }] };
    const corpo = new URLSearchParams({ message: JSON.stringify(msg), 'aura.context': ctx, 'aura.pageURI': location.pathname + location.search, 'aura.token': s.token });
    const r = await fetch((c.contextPath || '/corretores/s/sfsites') + '/aura?r=' + n + '&aura.ApexAction.execute=1', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: corpo });
    const t = await r.text();
    if (r.status === 401 || r.status === 403 || /aura:invalidSession/.test(t)) {
      if (!nova) return apexPP(classe, metodo, params, true);   // token velho: pega outro uma vez antes de dizer que a sessão caiu
      throw new Sessao('login');
    }
    if (/aura:clientOutOfSync/.test(t)) { ppSessao = null; recarregarPP(); throw new Error('o portal mudou de versão: recarregando'); }
    let j; try { j = JSON.parse(t.replace(/^while\(1\);\s*/, '')); } catch (e) { throw new Error('resposta do portal fora do padrão (' + r.status + ')'); }
    const a = j && Array.isArray(j.actions) ? j.actions[0] : null;
    if (!a) throw new Error('o portal não respondeu');
    if (a.state !== 'SUCCESS') {
      const m = String((a.error && a.error[0] && a.error[0].message) || a.state || '');
      if (/sess(ão|ion)|acesso|access/i.test(m)) throw new Sessao('login');
      throw new Error('portal: ' + m.slice(0, 60));
    }
    return a.returnValue && a.returnValue.returnValue;
  }
  const codPP = u => String(u.CodigoUnidadeBEXS__c || String(u.Name || '').split('-')[0] || '').trim();
  function stPP(u) {
    const s = String(u.Status || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
    const travada = u.BloqueadaVenda__c === 'Sim' || u.BloqueadoSalesforce__c === true;
    if (s === 'DISPONIVEL') return travada ? 'vendida' : 'disponivel';
    if (/^RESERVAD/.test(s)) return 'reservada';
    if (/^(CONTRATO ENVIADO|AGUARDANDO CONTRATO|EM ANALISE|PROPOSTA)/.test(s)) return 'processo_final';
    return 'vendida';                                // assinada, desembolsada, quitada, bloqueada, permuta, não lançada etc.
  }
  const numPP = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
  async function lerPlanoeplano() {
    const mapas = (cfgFonte && Array.isArray(cfgFonte.mapas)) ? cfgFonte.mapas : [];
    if (!mapas.length) throw new Error('sem a lista de projetos do servidor');
    const out = [];
    for (const m of mapas) {
      const alvo = String(m.alvo || '');
      if (!alvo) continue;
      let rv;
      try { rv = await apexPP('EspelhoVendasController', 'obterBlocosNovo', { idEmpreendimento: alvo }); }
      catch (e) { if (e instanceof Sessao) throw e; if (m.projeto) out.push({ projeto: m.projeto, erro: 'rede' }); continue; }
      const blocos = rv && Array.isArray(rv.blocos) ? rv.blocos : [];
      if (!m.projeto) {                              // descoberta: manda a leitura crua de cada bloco para montar o projeto no app
        for (const b of blocos) {
          const us = Array.isArray(b.BlocoAtivos__r) ? b.BlocoAtivos__r : [];
          const cel = us.map(u => [codPP(u), numPP(u.Andar__c), u.CodigoFinal__c == null ? null : String(u.CodigoFinal__c), numPP(u.Area__c),
            String(u.Status || '').slice(0, 30), u.Tipo__c || null, u.Classificacao__c || null, numPP(u.ValorUnidadeTabelaPadrao__c),
            numPP(u.NumeroDormitorios__c), numPP(u.ValorLimiteRendaParaTipo__c), u.TipoUnidade__c || null,
            (u.BloqueadaVenda__c === 'Sim' || u.BloqueadoSalesforce__c === true) ? 1 : 0]);
          try {
            await rpc('leitura_robo', { p_chave: chave(), p_fonte: 'planoeplano', p_alvo: alvo + ':' + String(b.Id || b.Name), p_projeto: null,
              p_rotulo: (String(rv.nomeEmpreendimento || alvo) + ' | ' + String(b.Name || '')).slice(0, 300), p_celulas: cel,
              p_info: { versao: VERSAO, em: new Date().toISOString(), emp: rv.nomeEmpreendimento || null, empId: alvo, bloco: b.Name || null, habitese: b.DataHabitese__c || null } });
          } catch (x) { if (x && (x.status === 401 || x.status === 403)) throw x; }
        }
        await pausaPP(300);
        continue;
      }
      const quer = Array.isArray(m.blocos) && m.blocos.length ? new Set(m.blocos.map(String)) : null;
      const status = {}, precos = {};
      for (const b of blocos) {
        if (quer && !quer.has(String(b.Name))) continue;
        const pre = (m.prefixos && m.prefixos[b.Name]) || '';
        for (const u of (Array.isArray(b.BlocoAtivos__r) ? b.BlocoAtivos__r : [])) {
          const cod = codPP(u); if (!cod) continue;
          const k = pre + cod, s = stPP(u);
          status[k] = s;
          const p = numPP(u.ValorUnidadeTabelaPadrao__c);
          if (s === 'disponivel' && p > 0) precos[k] = { pp: Number(p.toFixed(2)) };
        }
      }
      if (!Object.keys(status).length) out.push({ projeto: m.projeto, erro: 'espelho vazio' });
      else out.push({ projeto: m.projeto, status, precos: Object.keys(precos).length ? precos : null });
      await pausaPP(300);
    }
    return out;
  }

  // ---------- leitura ONE (portal Vimob) ----------
  // Lê o espelho que já está aberto neste quadro. Não abre outra aba (o Vimob derruba a sessão).
  const semAcento = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const PALETA = { '204,255,204': 'disponivel', '204,0,0': 'vendida', '255,102,0': 'reservada', '0,204,204': 'processo_final' };
  function stTexto(linha) {
    const t = semAcento(linha);
    if (/^DISPONIVEL\b/.test(t)) return 'disponivel';
    if (/^VENDID/.test(t)) return 'vendida';
    if (/^RESERVAD/.test(t)) return 'reservada';
    if (/^(PEND|PAGAMENTO|EM PROCESSO|PROCESSO)/.test(t)) return 'processo_final';
    return null;
  }
  function cor(el) {
    const c = getComputedStyle(el).backgroundColor || '';
    const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
    if (!m || (m[4] !== undefined && +m[4] === 0)) return null;
    return m[1] + ',' + m[2] + ',' + m[3];
  }
  const BLOCO = /^(DIV|P|TR|TD|TH|LI|TABLE|TBODY|UL|OL|H\d|SECTION|ARTICLE|CENTER|FORM)$/;
  function linhas(el) {                           // texto em linhas, sem depender de o quadro estar visível
    const out = []; let cur = '';
    const quebra = () => { const t = cur.replace(/\s+/g, ' ').trim(); if (t) out.push(t); cur = ''; };
    (function andar(n) {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) cur += c.nodeValue;
        else if (c.nodeType === 1) {
          if (c.tagName === 'SCRIPT' || c.tagName === 'STYLE') continue;
          if (c.tagName === 'BR') { quebra(); continue; }
          const b = BLOCO.test(c.tagName); if (b) quebra();
          andar(c); if (b) quebra();
        }
      }
    })(el);
    quebra(); return out;
  }
  const RE_UNID = /^(?:apto\.?|apartamento|unid(?:ade)?\.?|ap\.?|loja|sala)?\s*(\d{1,4})(?:\s*[-–]?\s*[A-Z][A-Z0-9]{1,3})?$/i;
  function acharNumero(ls) {
    for (const l of ls) {
      if (/m²|m2\b|R\$/i.test(l) || /\d[.,]\d/.test(l)) continue;
      const m = l.match(RE_UNID); if (m) return String(parseInt(m[1], 10));
    }
    return null;
  }
  function linhasVis(el) {                        // texto visível (innerText); se o quadro estiver oculto, cai no texto bruto
    const it = (el.innerText || '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return it.length ? it : linhas(el);
  }
  const semValores = h => h.replace(/="[^"]{40,}"/g, '="…"').replace(/='[^']{40,}'/g, "='…'");
  // linhas úteis da célula (status, número/tipo, m², preço, tipologia): as visíveis e depois as ocultas, no máximo 8.
  // Outras linhas (ex.: quem está com a reserva) não são enviadas.
  const UTIL = /m²|m2\b|R\$|^\d|dorm|stud|su[ií]te|garden|cobert|duplex|loja|sala|vaga|\b(NR|HIS|HMP|R2V|RES|FA)\b|dispon|vend|reserv|pend|bloq|permut|indisp|process/i;
  function detalhe(el, vis) {
    const out = vis.filter(l => UTIL.test(l)).slice(0, 8);
    try { for (const l of linhas(el)) { if (out.length >= 8) break; if (UTIL.test(l) && !out.includes(l)) out.push(l); } } catch (e) {}
    return out.map(x => x.slice(0, 40));
  }
  function lerCelulasONE(doc) {
    const PAL = Object.assign({}, PALETA, (cfg && cfg.paleta) || {});
    const hist = {}, coloridos = [];
    for (const el of doc.querySelectorAll('td,div,span,a,li,button,section,article,p')) {
      const k = cor(el); if (!k) continue;
      hist[k] = (hist[k] || 0) + 1;
      if (PAL[k]) coloridos.push({ el, k });
    }
    // quantos quadradinhos coloridos cada ancestral contém (para não pegar número do vizinho)
    const conta = new Map();
    for (const c of coloridos) { let p = c.el.parentElement, i = 0; while (p && i < 4) { conta.set(p, (conta.get(p) || 0) + 1); p = p.parentElement; i++; } }
    const status = {}, det = {}, amostra = [], semNumero = []; let dup = 0;
    const dentro = new Set(coloridos.map(c => c.el));
    for (const c of coloridos) {
      // se um colorido está dentro de outro colorido da mesma cor, fica com o mais interno
      let p = c.el.parentElement, aninhado = false; for (let i = 0; p && i < 3; i++, p = p.parentElement) if (dentro.has(p)) { aninhado = true; break; }
      let ls = linhasVis(c.el), num = acharNumero(ls), stt = null;
      for (const l of ls) { stt = stTexto(l); if (stt) break; }
      if (!num) { let q = c.el.parentElement; for (let i = 0; q && i < 3 && (conta.get(q) || 0) <= 1; i++, q = q.parentElement) { const l2 = linhasVis(q); num = acharNumero(l2); if (num) { if (!stt) for (const l of l2) { stt = stTexto(l); if (stt) break; } break; } } }
      if (!stt) stt = PAL[c.k];
      if (!num) { if (semNumero.length < 4) semNumero.push({ tag: c.el.tagName, cor: c.k, linhas: ls.slice(0, 6).map(x => x.slice(0, 40)), html: semValores(c.el.outerHTML).slice(0, 500) }); continue; }
      if (status[num]) { if (!aninhado) dup++; continue; }
      status[num] = stt; det[num] = detalhe(c.el, ls);
      if (!det[num].some(l => /R\$|\d{1,3}(\.\d{3})+,\d{2}/.test(l))) {   // preço fora do quadradinho colorido?
        let q = c.el.parentElement;
        for (let i = 0; q && i < 3 && (conta.get(q) || 0) <= 1; i++, q = q.parentElement) {
          const extra = detalhe(q, linhasVis(q)).filter(l => /R\$|\d{1,3}(\.\d{3})+,\d{2}/.test(l) && !det[num].includes(l));
          if (extra.length) { det[num] = det[num].concat(extra).slice(0, 8); break; }
        }
      }
      if (amostra.length < 6 || (stt !== 'disponivel' && amostra.length < 12)) amostra.push({ tag: c.el.tagName, cls: String(c.el.className || '').slice(0, 60), cor: c.k, st: stt, n: num, linhas: ls.slice(0, 7).map(x => x.slice(0, 40)) });
    }
    // amostras cruas por cor (para ajustar a leitura se precisar)
    const cruas = [];
    for (const k of Object.keys(PAL)) {
      coloridos.filter(c => c.k === k).slice(0, 2).forEach(c => {
        const pais = []; let q = c.el.parentElement; for (let i = 0; q && i < 4; i++, q = q.parentElement) pais.push(q.tagName + '.' + String(q.className || '').slice(0, 30) + ' [' + (q.textContent || '').length + ']');
        cruas.push({ cor: k, tag: c.el.tagName, texto: (c.el.innerText || '').slice(0, 160), tamTexto: (c.el.textContent || '').length, html: semValores(c.el.outerHTML).slice(0, 700), pais });
      });
    }
    return { status, det, amostra, dup, hist, semNumero, cruas, coloridos: coloridos.length, els: coloridos.slice(0, 6).map(c => c.el) };
  }
  const ehNex = doc => (cfg && cfg.nome ? new RegExp(cfg.nome, 'i') : /bela\s*c[iy]ntra|\bnex\b/i).test((doc.title || '') + ' ' + ((doc.body && doc.body.textContent) || '').slice(0, 20000) + ' ' + [...doc.querySelectorAll('select')].map(s => s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : '').join(' '));

  function retrato(doc, leitura) {                // o que o robô enxerga neste quadro (para ajustar a leitura)
    const txt = s => String(s || '').replace(/\s+/g, ' ').trim();
    const trechos = [];
    for (const s of doc.scripts) {
      if (s.src) { trechos.push('src:' + s.src.replace(/\?.*$/, '').slice(-80)); continue; }
      const c = s.textContent || '';
      for (const kw of ['setInterval', 'setTimeout', 'reload', 'location', '__doPostBack', 'ajax', '.asmx', '.ashx', 'PageMethods', 'XMLHttpRequest', 'fetch(', 'window.name', 'sessionStorage']) {
        let i = c.indexOf(kw); let n = 0;
        while (i >= 0 && n < 2 && trechos.length < 40) { trechos.push(kw + ': ' + txt(c.slice(Math.max(0, i - 80), i + 120)).replace(/([?&][\w.]+=)[^&'"\s]*/g, '$1…')); i = c.indexOf(kw, i + 1); n++; }
      }
    }
    const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    const hist = Object.entries(leitura.hist).sort((a, b) => b[1] - a[1]).slice(0, 15);
    const cont = {}; for (const v of Object.values(leitura.status)) cont[v] = (cont[v] || 0) + 1;
    return {
      versao: VERSAO, em: new Date().toISOString(), caminho: location.pathname, params: [...new URLSearchParams(location.search).keys()],
      topo: TOPO, titulo: txt(doc.title).slice(0, 80), rotulo: rotuloEspelho(doc), nav: { tipo: nav.type, redirecionamentos: nav.redirectCount },
      referencia: (document.referrer || '').replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, ''),
      nex: ehNex(doc), celulas: Object.keys(leitura.status).length, contagem: cont, duplicadas: leitura.dup,
      mapa: Object.entries(leitura.status).map(([n, s]) => n + ':' + s[0]).join(','),
      amostra: leitura.amostra, cores: hist, coloridos: leitura.coloridos, semNumero: leitura.semNumero, cruas: leitura.cruas,
      funcoes: funcoesPagina(), controles: controlesDX(),
      forms: [...doc.forms].map(f => ({ id: f.id || f.name, acao: (f.getAttribute('action') || '').replace(/\?.*$/, ''), metodo: f.method, campos: f.elements.length, ocultos: [...f.querySelectorAll('input[type=hidden]')].map(i => i.name || i.id).slice(0, 25) })),
      botoes: [...doc.querySelectorAll('input[type=submit],input[type=button],input[type=image],button,a[href^="javascript"],a[onclick],img[onclick]')].slice(0, 40).map(b => ({ tag: b.tagName, id: (b.id || b.name || '').slice(0, 50), txt: txt(b.value || b.textContent || b.title || b.alt).slice(0, 40), js: txt(b.getAttribute('onclick') || (b.getAttribute('href') || '').replace(/^javascript:/, '')).slice(0, 140) })),
      selects: [...doc.querySelectorAll('select')].slice(0, 10).map(s => ({ id: (s.id || s.name || '').slice(0, 50), sel: s.options[s.selectedIndex] ? txt(s.options[s.selectedIndex].text).slice(0, 60) : null, n: s.options.length, ops: [...s.options].slice(0, 25).map(o => txt(o.text).slice(0, 50)), js: txt(s.getAttribute('onchange')).slice(0, 120) })),
      quadros: [...doc.querySelectorAll('frame,iframe')].map(f => (f.getAttribute('src') || '').replace(/\?.*$/, '') + ' #' + (f.name || f.id || '')),
      meta: [...doc.querySelectorAll('meta[http-equiv]')].map(m => m.getAttribute('http-equiv') + '=' + (m.getAttribute('content') || '').replace(/url=.*/i, 'url=…')),
      scripts: trechos, elementos: doc.getElementsByTagName('*').length,
      inicio: txt(doc.body ? doc.body.textContent : '').slice(0, 700),
    };
  }
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  function funcoesPagina() {
    const out = [];
    try { for (const k of Object.keys(W)) { if (out.length >= 30) break; if (!/espelho|atualiz|pesquis|refresh|recarreg|callback|mapa|filtr/i.test(k)) continue; const f = W[k]; if (typeof f === 'function') out.push(k + ': ' + String(f).replace(/\s+/g, ' ').slice(0, 220)); } } catch (e) {}
    return out;
  }
  function controlesDX() {
    const out = [];
    try { const col = W.ASPxClientControl && W.ASPxClientControl.GetControlCollection(); if (col && col.ForEachControl) col.ForEachControl(c => { if (out.length < 40 && /espelho|cbp|callback|grid|mapa/i.test(c.name || '')) out.push((c.name || '').replace(/^ctl00_RoundPanelConteudo_cphConteudo_/, '…') + ' :: ' + (c.constructor && c.constructor.name || typeof c) + (typeof c.PerformCallback === 'function' ? ' [callback]' : '')); }); } catch (e) { out.push('erro: ' + String(e).slice(0, 80)); }
    return out;
  }
  // ---------- ONE: rótulo do espelho, descoberta e rodízio dos empreendimentos (só leitura, mesma janela) ----------
  const limpa = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const semSegredo = s => s.replace(/([?&][\w.]+=)[^&'"\s]*/g, '$1…').replace(/[A-Za-z0-9+/=_-]{40,}/g, '…');
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  function dxCol() { try { return W.ASPxClientControl && W.ASPxClientControl.GetControlCollection(); } catch (e) { return null; } }
  function dxAchar(sufixo) {                      // controle DevExpress da página cujo nome termina com o sufixo
    const col = dxCol(); let r = null;
    try { if (col && col.ForEachControl) col.ForEachControl(c => { if (!r && c && typeof c.name === 'string' && c.name.endsWith(sufixo)) r = c; }); } catch (e) {}
    return r;
  }
  function emCallback() {                         // algum controle da página ainda carregando?
    const col = dxCol(); let ocupado = false;
    try { if (col && col.ForEachControl) col.ForEachControl(c => { try { if (!ocupado && c && typeof c.InCallback === 'function' && c.InCallback()) ocupado = true; } catch (e) {} }); } catch (e) {}
    return ocupado;
  }
  function rotuloEspelho(doc) {                   // texto que identifica qual espelho está na tela
    const sel = (cfg && cfg.rotulo_sel) || '[id$="rpnEspelho_HTC_lblEspelho"]';
    try { return [...doc.querySelectorAll(sel)].map(el => limpa(el.textContent)).filter(Boolean).join(' | ').slice(0, 250); } catch (e) { return ''; }
  }
  function eventosDX(c) {                         // funções ligadas aos eventos do controle (ex.: clique no nó da árvore)
    const out = {};
    try {
      for (const k in c) {
        let v; try { v = c[k]; } catch (e) { continue; }
        if (v && typeof v === 'object' && Array.isArray(v.handlerInfoList) && v.handlerInfoList.length)
          out[k] = v.handlerInfoList.slice(0, 3).map(h => semSegredo(limpa(String(h && h.handler))).slice(0, 600));
      }
    } catch (e) {}
    return out;
  }
  function propsDX(c) {
    const out = {};
    try {
      for (const k in c) {
        if (Object.keys(out).length >= 30) break;
        if (!/^cp|^properties$|focused|selected|^key|nodeKey|expanded/i.test(k)) continue;
        let v; try { v = c[k]; } catch (e) { continue; }
        if (v == null || typeof v === 'function' || (typeof v === 'object' && v.nodeType)) continue;
        try { out[k] = semSegredo(JSON.stringify(v)).slice(0, 800); } catch (e) {}
      }
    } catch (e) {}
    return out;
  }
  function descobrirONE(doc) {                    // o que existe na página para trocar de empreendimento (nada é clicado aqui)
    const d = { rotulo: rotuloEspelho(doc) };
    const tree = dxAchar('_treEmpBlo');
    if (tree) {
      const a = { nome: tree.name.replace(/^ctl00_RoundPanelConteudo_cphConteudo_/, '…'), eventos: eventosDX(tree), props: propsDX(tree) };
      try { a.foco = tree.GetFocusedNodeKey ? tree.GetFocusedNodeKey() : null; } catch (e) {}
      try {
        const ks = tree.GetVisibleNodeKeys ? tree.GetVisibleNodeKeys() : [];
        a.total = ks.length;
        a.nos = ks.slice(0, 400).map(k => {
          let el = null, t = null, estado = null, recuo = null;
          try { el = tree.GetNodeHtmlElement(k); } catch (e) {}
          if (el) { t = limpa(el.textContent).slice(0, 90); recuo = el.querySelectorAll('td[class*="Indent"],td[class*="dxtl__I"]').length; }
          try { estado = tree.GetNodeState ? tree.GetNodeState(k) : null; } catch (e) {}
          return [k, t, estado, recuo];
        });
        a.amostras = ks.slice(0, 3).map(k => { try { const el = tree.GetNodeHtmlElement(k); return el ? semValores(el.outerHTML).slice(0, 1500) : null; } catch (e) { return null; } });
      } catch (e) { a.erro = String(e).slice(0, 160); }
      d.arvore = a;
    }
    const elArv = doc.querySelector('[id$="_treEmpBlo"]');
    if (elArv && !(d.arvore && d.arvore.total)) d.arvoreHtml = semValores(elArv.outerHTML).slice(0, 8000);
    d.combos = {};
    for (const suf of ['_cboFiltroEmp', '_cboFaseObraEmp']) {
      const c = dxAchar(suf); if (!c) continue;
      const o = { eventos: eventosDX(c) };
      try { const n = c.GetItemCount(); o.n = n; o.itens = []; for (let i = 0; i < Math.min(n, 300); i++) { const it = c.GetItem(i); o.itens.push([limpa(it.text).slice(0, 90), it.value]); } } catch (e) { o.erro = String(e).slice(0, 120); }
      try { o.valor = c.GetValue(); o.texto = c.GetText(); } catch (e) {}
      d.combos[suf.slice(1)] = o;
    }
    d.controles = {};
    for (const suf of ['_cbpEspelho', '_btnPesquisar', '_btnLimpar', '_btnRefresh', '_hdfEspelhoVendas', '_popEspelhoEmpreendimento', '_txtFiltroPesquisa', '_rpnEspelho']) {
      const c = dxAchar(suf); if (!c) continue;
      const o = { nome: c.name.replace(/^ctl00_RoundPanelConteudo_cphConteudo_/, '…'), eventos: eventosDX(c), props: propsDX(c) };
      try { if (c.properties) o.valores = semSegredo(JSON.stringify(c.properties)).slice(0, 1500); } catch (e) {}
      d.controles[suf.slice(1)] = o;
    }
    d.rotulos = {};
    for (const suf of ['lblQtdEmpreendimentos', 'lblSemEmpreendimentos', 'lblTreeList', 'lblFiltroPesquisa', 'lblEmpreendimento', 'lblEmprendimento', 'lblLocalizacao', 'lblFaseObra', 'lblAreaM2', 'lblEspelho']) {
      const el = doc.querySelector('[id$="_' + suf + '"]'); if (el) d.rotulos[suf] = limpa(el.textContent).slice(0, 200);
    }
    const tr = [];
    for (const s of doc.scripts) {
      if (s.src) continue;
      const c = s.textContent || '';
      for (const kw of ['treEmpBlo', 'cbpEspelho', 'NodeClick', 'FocusedNodeChanged', 'PerformCallback', 'hdfEspelhoVendas', 'EspelhoVendas']) {
        let i = c.indexOf(kw), n = 0;
        while (i >= 0 && n < 3 && tr.length < 40) { tr.push(kw + ': ' + semSegredo(limpa(c.slice(Math.max(0, i - 160), i + 260)))); i = c.indexOf(kw, i + kw.length); n++; }
      }
    }
    d.trechos = tr;
    const fx = [];
    try { for (const k of Object.keys(W)) { if (fx.length >= 40) break; if (!/espelho|bloco|empreend|arvore|tree|carreg|unidade/i.test(k)) continue; let f; try { f = W[k]; } catch (e) { continue; } if (typeof f === 'function') fx.push(k + ': ' + semSegredo(limpa(String(f))).slice(0, 500)); } } catch (e) {}
    d.funcoes = fx;
    try {
      const l = lerCelulasONE(doc), am = [];
      for (const el of doc.querySelectorAll('td,div,span,a,li')) {
        if (am.length >= 2) break;
        if (cor(el) !== '204,255,204') continue;           // só disponíveis (sem nome de quem reservou)
        am.push({ html: semValores(el.outerHTML).slice(0, 1200), pai: el.parentElement ? semValores(el.parentElement.outerHTML).slice(0, 2500) : null, linhas: linhasVis(el).slice(0, 8), brutas: linhas(el).slice(0, 12) });
      }
      d.celulas = am; d.detalhe = Object.entries(l.det).slice(0, 5);
    } catch (e) { d.celulas = String(e).slice(0, 120); }
    return d;
  }
  let ultDescoberta = 0;
  async function enviarDescoberta(doc) {
    if (Date.now() - ultDescoberta < 600000) return;          // no máximo a cada 10 min
    ultDescoberta = Date.now();
    let d; try { d = descobrirONE(doc); } catch (e) { d = { erro: String(e).slice(0, 200) }; }
    try { await rpc('diagnostico_robo', { p_chave: chave(), p_fonte: 'one', p_caminho: '/descoberta', p_info: { versao: VERSAO, em: new Date().toISOString(), descoberta: d } }); } catch (e) {}
  }

  // uso do portal por uma pessoa (qualquer quadro): o rodízio pausa para não atrapalhar
  const USO = 'uso:one';
  if (FONTE === 'one') {
    let ultUso = 0;
    const marcaUso = e => { if (!e.isTrusted) return; const t = Date.now(); if (t - ultUso < 5000) return; ultUso = t; gset(USO, t); };
    ['mousedown', 'keydown', 'wheel', 'touchstart'].forEach(ev => { try { window.addEventListener(ev, marcaUso, { capture: true, passive: true }); } catch (e) {} });
  }
  const emUso = () => Date.now() - (gget(USO, 0) || 0) < Math.max(30, (cfg && cfg.pausa_uso) || 180) * 1000;

  // ações de navegação: só trocam o que aparece no espelho; nunca em botão/opção de reserva, proposta, envio etc.
  const PROIBIDO = /reserv|propost|confirm|enviar|salvar|gravar|exclu|apagar|logoff|sair|cancel|descart|recuper|vender|compr|aprov|assin|contrat|pagar|boleto/i;
  function clicar(el) {
    const o = { bubbles: true, cancelable: true };
    try { el.dispatchEvent(new MouseEvent('mousedown', o)); el.dispatchEvent(new MouseEvent('mouseup', o)); } catch (e) {}
    el.click();
  }
  async function esperarLivre(ms) { const t0 = Date.now(); await dormir(300); while (Date.now() - t0 < ms && emCallback()) await dormir(300); }
  function acharNo(tree, a) {
    if (a.chave != null) return String(a.chave);
    if (!a.texto) return null;
    const re = new RegExp(a.texto, 'i');
    try { return (tree.GetVisibleNodeKeys() || []).find(k => { const el = tree.GetNodeHtmlElement(k); return el && re.test(limpa(el.textContent)); }) || null; } catch (e) { return null; }
  }
  async function executar(a) {                    // devolve null se deu certo, ou o motivo
    if (!a || !a.tipo) return 'sem ação';
    if (a.tipo === 'no' || a.tipo === 'expandir') {
      const tree = dxAchar(a.arvore || '_treEmpBlo'); if (!tree) return 'árvore não encontrada';
      for (const k of [].concat(a.expandir || [])) { try { if (tree.GetNodeState && tree.GetNodeState(String(k)) === 'Collapsed') { tree.ExpandNode(String(k)); await esperarLivre(15000); } } catch (e) {} }
      if (a.tipo === 'expandir') return null;
      const k = acharNo(tree, a); if (k == null) return 'nó não encontrado';
      let row = null; try { row = tree.GetNodeHtmlElement(k); } catch (e) {}
      if (!row) return 'nó sem elemento';
      const el = (a.sel && row.querySelector(a.sel)) || [...row.querySelectorAll('td')].reverse().find(td => limpa(td.textContent)) || row;
      if (PROIBIDO.test(limpa(el.textContent) + ' ' + (el.id || ''))) return 'bloqueado';
      clicar(el); return null;
    }
    if (a.tipo === 'callback') {
      const c = dxAchar(a.controle || '_cbpEspelho'); if (!c || typeof c.PerformCallback !== 'function') return 'controle não encontrado';
      if (PROIBIDO.test(c.name)) return 'bloqueado';
      if (a.hdf) { const h = dxAchar(a.hdf.controle || '_hdfEspelhoVendas'); if (h && h.Set) for (const [kk, vv] of Object.entries(a.hdf.valores || {})) h.Set(kk, vv); }
      c.PerformCallback(a.arg == null ? '' : String(a.arg)); return null;
    }
    if (a.tipo === 'combo') {
      const c = dxAchar(a.controle || '_cboFiltroEmp'); if (!c) return 'combo não encontrado';
      if (a.valor != null) c.SetValue(a.valor);
      else if (a.texto) { const re = new RegExp(a.texto, 'i'); let i = -1; for (let j = 0; j < c.GetItemCount(); j++) if (re.test(c.GetItem(j).text)) { i = j; break; } if (i < 0) return 'item não encontrado'; c.SetSelectedIndex(i); }
      if (a.disparar) { try { const ev = c.SelectedIndexChanged; if (ev && ev.FireEvent) ev.FireEvent(c, {}); } catch (e) {} }
      if (a.botao) {
        const b = dxAchar(a.botao); if (!b) return 'botão não encontrado';
        let tb = ''; try { tb = b.GetText ? b.GetText() : ''; } catch (e) {}
        if (PROIBIDO.test(b.name + ' ' + tb)) return 'bloqueado';
        if (typeof b.DoClick === 'function') b.DoClick(); else { const el = document.getElementById(b.name); if (!el) return 'botão sem elemento'; clicar(el); }
      }
      return null;
    }
    if (a.tipo === 'clique') {
      let el = null; try { el = document.querySelector(a.sel); } catch (e) {}
      if (!el) return 'elemento não encontrado';
      if (PROIBIDO.test(limpa(el.textContent) + ' ' + (el.id || '') + ' ' + (el.value || '') + ' ' + (el.getAttribute('onclick') || '') + ' ' + (el.getAttribute('href') || ''))) return 'bloqueado';
      clicar(el); return null;
    }
    if (a.tipo === 'funcao') {
      if (!/^[A-Za-z_$][\w$]*$/.test(a.nome || '') || PROIBIDO.test(a.nome)) return 'bloqueado';
      const f = W[a.nome]; if (typeof f !== 'function') return 'função não encontrada';
      f.apply(W, (a.args || []).filter(x => x == null || ['string', 'number', 'boolean'].includes(typeof x))); return null;
    }
    return 'ação desconhecida';
  }
  async function esperarEspelho(antes, re, ms) {  // espera o espelho ser trocado (células antigas saem da página) e estabilizar
    const t0 = Date.now(); let ult = null;
    while (Date.now() - t0 < ms) {
      await dormir(700);
      if (emCallback()) continue;
      if (antes && antes.length && !antes.some(el => !el.isConnected)) continue;
      const rot = rotuloEspelho(document);
      if (re && !re.test(rot)) continue;
      const l = lerCelulasONE(document); const ks = Object.keys(l.status);
      if (!ks.length) continue;
      const ass = ks.length + '|' + ks.slice(0, 12).join(',') + '|' + rot;
      if (ass === ult) return { leitura: l, rotulo: rot };
      ult = ass;
    }
    return null;
  }
  async function enviarLeitura(a, l, rot, info) {
    let cel = null;
    if (l) { cel = {}; for (const [n, s] of Object.entries(l.status)) cel[n] = a.det === false ? s : [s].concat(l.det[n] || []); }
    const inf = Object.assign({ versao: VERSAO, em: new Date().toISOString() }, info || {});
    if (l) { const cont = {}; for (const v of Object.values(l.status)) cont[v] = (cont[v] || 0) + 1; inf.contagem = cont; inf.n = Object.keys(l.status).length; inf.dup = l.dup; inf.semNumero = l.semNumero; inf.cores = Object.entries(l.hist).sort((x, y) => y[1] - x[1]).slice(0, 14); }
    try { await rpc('leitura_robo', { p_chave: chave(), p_fonte: 'one', p_alvo: String(a.alvo), p_projeto: a.projeto || null, p_rotulo: rot || null, p_celulas: cel, p_info: inf }); }
    catch (e) { if (e && (e.status === 401 || e.status === 403)) throw e; }
  }
  const rodizioLigado = () => !!(cfg && Array.isArray(cfg.alvos) && cfg.alvos.length && cfg.rotulo_casa && cfg.casa);
  let navegando = false, ultRodizio = 0, ultVolta = 0;
  async function voltarCasa() {                   // volta para o espelho do NEX Bela Cintra
    const reCasa = new RegExp(cfg.rotulo_casa, 'i');
    if (reCasa.test(rotuloEspelho(document))) return true;
    const antes = lerCelulasONE(document).els;
    const err = await executar(cfg.casa).catch(e => String(e && e.message || e));
    if (err) { st.aviso = 'não consegui voltar para o NEX Bela Cintra (' + err + ')'; return false; }
    return !!(await esperarEspelho(antes, reCasa, Math.max(5, cfg.espera || 25) * 1000));
  }
  async function rodizioONE() {                   // lê alguns empreendimentos por vez e volta para o Bela Cintra
    if (!rodizioLigado() || navegando) return;
    if (Date.now() - ultRodizio < Math.max(30, cfg.rodizio_cada || 90) * 1000) return;
    if (emUso()) { st.aviso = 'outros empreendimentos: pausado enquanto alguém usa o portal'; return; }
    const alvos = cfg.alvos.filter(a => a && a.alvo && a.acao);
    if (!alvos.length) return;
    ultRodizio = Date.now(); navegando = true;
    const k = Math.min(Math.max(1, cfg.alvos_por_ciclo || 2), alvos.length);
    let pos = (+gget('pos:one', 0) || 0) % alvos.length;
    let lidos = 0;
    try {
      for (let i = 0; i < k; i++) {
        if (emUso()) break;
        const a = alvos[pos]; pos = (pos + 1) % alvos.length; gset('pos:one', pos);
        const t0 = Date.now();
        const antes = lerCelulasONE(document).els;
        const err = await executar(a.acao).catch(e => 'erro: ' + String(e && e.message || e).slice(0, 80));
        if (err) { await enviarLeitura(a, null, rotuloEspelho(document), { erro: err }); continue; }
        const r = await esperarEspelho(antes, a.rotulo ? new RegExp(a.rotulo, 'i') : null, Math.max(5, cfg.espera || 25) * 1000);
        if (!r) { await enviarLeitura(a, null, rotuloEspelho(document), { erro: 'tempo', ms: Date.now() - t0 }); continue; }
        await enviarLeitura(a, r.leitura, r.rotulo, { ms: Date.now() - t0 });
        lidos++;
        if (a.sync && a.projeto && a.rotulo) {
          try { const res = await rpc('sincronizar', { p_chave: chave(), p_projeto: a.projeto, p_status: r.leitura.status, p_fonte: 'one' }); if (res && res.mudancas) st.mudancas += res.mudancas.length; }
          catch (e) { if (e && (e.status === 401 || e.status === 403)) throw e; }
        }
      }
    } finally {
      try { await voltarCasa(); } catch (e) {}
      navegando = false;
      if (lidos) st.aviso = null;
    }
  }

  // ---------- ONE: espelho completo de outros empreendimentos, lido em segundo plano (sem mexer na tela) ----------
  // Busca a mesma página que o portal abre no botão "Espelho completo do produto" (EspelhoEmpreendimento.aspx?Emp=...),
  // só leitura, e lê as unidades do HTML. Não navega, não abre aba e não clica em nada.
  const LS_DONO = 'roboEspelho:dono:' + FONTE, LS_POSC = 'roboEspelho:posc:' + FONTE, LS_TODOS = 'roboEspelho:todos:' + FONTE;
  const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  async function souDono() {                      // se houver duas cópias do robô na mesma página, só uma trabalha
    const ttl = Math.max(150000, INTERVALO * 2.5);
    let d = lsGet(LS_DONO);
    if (d && d.id !== ID && Date.now() - d.t < ttl) return false;
    if (!d || d.id !== ID) { lsSet(LS_DONO, { id: ID, t: Date.now() }); await dormir(300 + Math.random() * 900); d = lsGet(LS_DONO); if (!d || d.id !== ID) return false; }
    lsSet(LS_DONO, { id: ID, t: Date.now() }); return true;
  }
  function rgbDe(s) {
    s = String(s || '').trim().toLowerCase();
    let m = s.match(/^#([0-9a-f]{6})$/); if (m) { const v = parseInt(m[1], 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255].join(','); }
    m = s.match(/^#([0-9a-f]{3})$/); if (m) return m[1].split('').map(c => parseInt(c + c, 16)).join(',');
    m = s.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/); if (m) return m[1] + ',' + m[2] + ',' + m[3];
    return null;
  }
  function corInline(el) {                        // cor de fundo escrita no HTML (sem CSS calculado)
    if (!el || !el.getAttribute) return null;
    const b = el.getAttribute('bgcolor'); if (b) return rgbDe(b);
    const m = (el.getAttribute('style') || '').match(/background(?:-color)?\s*:\s*(#[0-9a-f]{3,6}|rgba?\([^)]*\))/i);
    return m ? rgbDe(m[1]) : null;
  }
  const RE_RS = /R\$|\d{1,3}(\.\d{3})+,\d{2}/;
  function lerCelulasDoc(doc, opt) {              // unidades de um documento sem renderização (DOMParser)
    opt = opt || {};
    const PAL = Object.assign({}, PALETA, (cfg && cfg.paleta) || {});
    const reNum = opt.num_re ? new RegExp(opt.num_re, 'i') : null;
    const reRot = opt.rotulo_re ? new RegExp(opt.rotulo_re, 'i') : null;   // rótulo com a torre: grupos nomeados (torre, num) ou (num2, torre2)
    const minTxt = opt.min_texto != null ? +opt.min_texto : 4;
    const numDe = ls => {
      if (reRot) { for (const l of ls) { const m = l.match(reRot), g = m && m.groups; if (g && (g.num || g.num2)) { const t = (g.torre || g.torre2 || '').toUpperCase(); return (t ? t + '-' : '') + String(parseInt(g.num || g.num2, 10)); } } }
      if (reNum) { for (const l of ls) { const m = l.match(reNum); if (m) return String(parseInt(m[1], 10)); } return null; }
      return acharNumero(ls);
    };
    const hist = {};
    const coloridos = [];                          // quadros com cor de situação conhecida (para o diagnóstico do que não foi lido)
    for (const el of doc.querySelectorAll('[style*="background"],[bgcolor]')) { const k = corInline(el); if (k) { hist[k] = (hist[k] || 0) + 1; if (PAL[k] && coloridos.length < 3000) coloridos.push({ el, k }); } }
    const base = opt.celula_sel ? [...doc.querySelectorAll(opt.celula_sel)] : [...doc.querySelectorAll('td,div,span,a,li,p,section,article')];
    const cand = new Map();
    for (const el of base) {
      const tl = (el.textContent || '').length;
      if (!opt.celula_sel && (tl < minTxt || tl > 400)) continue;
      const ls = linhas(el); if (!ls.length || ls.length > 25) continue;
      const num = numDe(ls); if (!num) continue;
      let stt = null; for (const l of ls) { stt = stTexto(l); if (stt) break; }
      let k = null;
      if (!stt && opt.textos) { for (const l of ls) { for (const [re, v] of Object.entries(opt.textos)) { if (new RegExp(re, 'i').test(l)) { stt = v; break; } } if (stt) break; } }
      if (!stt) { let q = el; for (let i = 0; q && i < 3 && !stt; i++, q = q.parentElement) { k = corInline(q); if (k && PAL[k]) stt = PAL[k]; } }
      if (!stt && opt.classes) { let q = el; for (let i = 0; q && i < 3 && !stt; i++, q = q.parentElement) { const cl = String(q.className || ''); for (const [c, v] of Object.entries(opt.classes)) { if (cl.includes(c)) { stt = v; break; } } } }
      if (!stt || !['disponivel', 'reservada', 'processo_final', 'vendida'].includes(stt)) continue;
      cand.set(el, { el, num, stt, ls, cor: k });
    }
    const achados = [];                            // fica com o mais interno quando um candidato contém outro
    for (const c of cand.values()) { let tem = false; for (const d of c.el.querySelectorAll('*')) { if (cand.has(d)) { tem = true; break; } } if (!tem) achados.push(c); }
    // blocos/torres: pelo seletor do servidor ou, havendo números repetidos, pelo ancestral com id "_IT<n>_"
    const grupos = new Map(); const gDe = el => {
      let g = null;
      if (opt.grupo_sel) { const a = el.closest(opt.grupo_sel); if (a) g = a; }
      if (!g) { for (let q = el.parentElement; q; q = q.parentElement) { if (q.id && /_IT\d+(_|$)/.test(q.id)) { g = q; break; } } }
      if (!g) return 0;
      if (!grupos.has(g)) grupos.set(g, { i: grupos.size, rotulo: limpa((linhas(g)[0] || '')).slice(0, 80), n: 0 });
      return grupos.get(g).i;
    };
    const vistos = {}; let dup = 0;
    for (const c of achados) { c.g = gDe(c.el); vistos[c.num] = (vistos[c.num] || 0) + 1; if (vistos[c.num] > 1) dup++; }
    const status = {}, det = {}; const porGrupo = dup > 0 || !!opt.grupo_sel;
    for (const c of achados) {
      let key = porGrupo && grupos.size > 1 ? c.g + '|' + c.num : c.num;
      if (/^[A-Z]-\d/.test(c.num)) key = c.num;      // o rótulo já traz a torre (A-207)
      else if (opt.grupo_letras && opt.grupo_sel) {   // torre pela caixa do espelho em que a unidade está, na ordem da página
        const ge = c.el.closest(opt.grupo_sel), L = ge && grupos.has(ge) ? opt.grupo_letras[grupos.get(ge).i] : null;
        if (L) key = L + '-' + c.num;
      }
      if (status[key]) continue;
      status[key] = c.stt; det[key] = c.ls.filter(l => UTIL.test(l)).slice(0, 8).map(x => x.slice(0, 40));
      if (grupos.size) for (const g of grupos.values()) if (g.i === c.g) g.n++;
    }
    let naoLidas = [];                             // muitos quadros coloridos e pouca unidade lida: guarda alguns para ajustar a leitura
    if (coloridos.length >= 20 && achados.length < coloridos.length * 0.5) {
      const acs = achados.map(c => c.el);
      naoLidas = coloridos.filter(c => !acs.some(a => a === c.el || a.contains(c.el) || c.el.contains(a)))
        .sort((x, y) => (PAL[y.k] === 'disponivel') - (PAL[x.k] === 'disponivel')).slice(0, 4);
    }
    return { status, det, dup, hist, achados, grupos: [...grupos.values()], naoLidas };
  }
  function diagCompleto(doc, html, r, l, ms) {    // retrato da página buscada (para ajustar a leitura pelo servidor)
    const anc = el => { const o = []; for (let q = el.parentElement, i = 0; q && i < 5; i++, q = q.parentElement) o.push(q.tagName + (q.id ? '#' + q.id.slice(-40) : '') + (q.className ? '.' + String(q.className).slice(0, 30) : '')); return o; };
    const cont = {}; for (const v of Object.values(l.status)) cont[v] = (cont[v] || 0) + 1;
    const cab = []; for (const el of doc.querySelectorAll('span,td,div,h1,h2,h3,a,label')) { if (cab.length >= 15) break; const t = limpa(el.textContent); if (t.length < 90 && /Livre|Bloco|Torre|Fase|Espelho/i.test(t) && !cab.includes(t)) cab.push(t); }
    return { http: r.status, caminho: (r.url || '').replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, ''), tam: html.length, ms,
      titulo: limpa(doc.title).slice(0, 80), elementos: doc.getElementsByTagName('*').length, n: Object.keys(l.status).length, dup: l.dup, contagem: cont,
      cores: Object.entries(l.hist).sort((a, b) => b[1] - a[1]).slice(0, 12), grupos: l.grupos.slice(0, 20), cabecalhos: cab,
      naoLidas: (l.naoLidas || []).map(c => ({ cor: c.k, linhas: linhas(c.el).slice(0, 6).map(x => x.slice(0, 40)), html: semValores(c.el.outerHTML).replace(/\s+/g, ' ').slice(0, 600), anc: anc(c.el) })),
      amostras: l.achados.filter(c => c.stt === 'disponivel').concat(l.achados.filter(c => c.stt !== 'disponivel')).slice(0, 3)
        .map(c => ({ st: c.stt, html: semValores(c.el.outerHTML).slice(0, 700), anc: anc(c.el), linhas: (c.stt === 'disponivel' ? c.ls : c.ls.filter(x => UTIL.test(x))).slice(0, 8).map(x => x.slice(0, 40)) })),
      inicio: l.achados.length ? undefined : limpa(doc.body ? doc.body.textContent : '').slice(0, 1200),
      html: l.achados.length ? undefined : semValores(doc.body ? doc.body.innerHTML : html).replace(/\s+/g, ' ').slice(0, 3000) };
  }
  async function lerCompletoONE(a) {
    const url = a.url || ('/Vendas/EspelhoEmpreendimento.aspx?Emp=' + encodeURIComponent(a.emp));
    const t0 = Date.now(); let r, html;
    try { r = await fetch(url, { credentials: 'include', cache: 'no-store' }); html = await r.text(); }
    catch (e) { return { info: { erro: 'rede', ms: Date.now() - t0 } }; }
    const fim = (r.url || '').replace(/^https?:\/\/[^/]+/, '');
    if (/sair\.aspx|login/i.test(fim) || /type=["']?password/i.test(html)) return { sessao: true, info: { erro: 'sessao', caminho: fim.replace(/\?.*$/, ''), http: r.status } };
    if (!r.ok) return { info: { erro: 'http ' + r.status, ms: Date.now() - t0 } };
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const l = lerCelulasDoc(doc, Object.assign({}, (cfg && cfg.completo) || {}, a.completo || {}));   // a.completo: ajuste só deste empreendimento
    const info = diagCompleto(doc, html, r, l, Date.now() - t0);
    const rot = a.rotulo_sel ? limpa((doc.querySelector(a.rotulo_sel) || {}).textContent) : (info.cabecalhos[0] || info.titulo);
    return { leitura: Object.keys(l.status).length ? l : null, rotulo: rot, info };
  }
  let ultCompleto = 0, buscando = false;
  async function completosONE() {
    const lista = ((cfg && cfg.completos) || []).filter(a => a && a.alvo && (a.emp || a.url));
    if (!lista.length || buscando) return false;
    const todos = !!cfg.todos;                    // todos de uma vez (cfg.todos_cada entre uma rodada e outra) ou poucos por ciclo
    const cada = Math.max(20, (todos ? cfg.todos_cada || 600 : cfg.completos_cada || 90)) * 1000;
    if (Date.now() - (todos ? Math.max(ultCompleto, +lsGet(LS_TODOS) || 0) : ultCompleto) < cada) return false;
    if (!(await souDono())) return false;
    buscando = true; ultCompleto = Date.now(); if (todos) lsSet(LS_TODOS, ultCompleto);
    const k = todos ? lista.length : Math.min(Math.max(1, cfg.completos_por_ciclo || 2), lista.length);
    let pos = (+lsGet(LS_POSC) || 0) % lista.length;
    try {
      for (let i = 0; i < k; i++) {
        lsSet(LS_DONO, { id: ID, t: Date.now() }); if (todos) batimento();   // rodada longa: segue como dono
        const a = lista[pos]; pos = (pos + 1) % lista.length; lsSet(LS_POSC, pos);
        const r = await lerCompletoONE(a);
        if (r.sessao) { st.aviso = 'o portal pediu login ao ler outro empreendimento; pausado'; ultCompleto = Date.now() + 600000; if (todos) lsSet(LS_TODOS, 0); await enviarLeitura(a, null, null, r.info); break; }
        if (r.info && r.info.erro === 'rede') { await enviarLeitura(a, null, null, r.info); break; }   // falha de rede: tenta no próximo ciclo
        const l = r.leitura;
        await enviarLeitura(a, l ? { status: l.status, det: l.det, dup: l.dup, semNumero: [], hist: l.hist } : null, r.rotulo || null, r.info);
        if (l && a.sync && a.projeto) {
          try { const res = await rpc('sincronizar', { p_chave: chave(), p_projeto: a.projeto, p_status: l.status, p_fonte: 'one' }); if (res && res.mudancas) st.mudancas += res.mudancas.length; }
          catch (e) { if (e && (e.status === 401 || e.status === 403)) throw e; }
        }
        await dormir(1500 + Math.random() * 1500);
      }
    } finally { buscando = false; }
    return true;
  }

  let ultRetrato = 0, ultAssinatura = '';
  async function enviarRetrato(doc, leitura, forcar) {
    const r = retrato(doc, leitura);
    const ass = r.mapa + '|' + r.botoes.length + '|' + r.elementos;
    if (!forcar && ass === ultAssinatura && Date.now() - ultRetrato < 600000) return;
    ultAssinatura = ass; ultRetrato = Date.now();
    try { await rpc('diagnostico_robo', { p_chave: chave(), p_fonte: 'one', p_caminho: location.pathname + (TOPO ? ' (topo)' : ''), p_info: r }); } catch (e) {}
  }
  let recarregado = false, jaSincronizado = false;
  async function lerConfig() {
    try { const c = await rpc('robo_config', { p_chave: chave(), p_fonte: 'one' }); if (c && typeof c === 'object') { cfg = Object.assign({ sincronizar: false, recarregar: 'nenhum', intervalo: 120 }, c); INTERVALO = Math.max(30, cfg.intervalo || 120) * 1000; } }
    catch (e) { if (e && e.status) throw e; }
  }
  let tRecarga = null;
  function agendarRecarga() { clearTimeout(tRecarga); tRecarga = setTimeout(recarregarONE, Math.max(30, (cfg.intervalo || 120)) * 1000); }
  function recarregarONE() {                      // só quando configurado no servidor; nunca abre outra aba
    if (!cfg || recarregado) return;
    if (navegando) { agendarRecarga(); return; }  // no meio do rodízio: deixa para depois
    if (cfg.recarregar === 'quadro') { recarregado = true; location.replace(location.href); }
    else if (cfg.recarregar === 'botao' && cfg.seletor) { const b = document.querySelector(cfg.seletor); if (b) { recarregado = true; b.click(); } }
    else if (cfg.recarregar === 'callback' && cfg.controle) { try { const c = W.ASPxClientControl.GetControlCollection().GetByName(cfg.controle); if (c && c.PerformCallback) { recarregado = true; c.PerformCallback(cfg.arg || ''); } } catch (e) {} }
    else if (cfg.recarregar === 'funcao' && cfg.funcao && typeof W[cfg.funcao] === 'function') { recarregado = true; try { W[cfg.funcao](); } catch (e) {} }
  }
  // Com cfg.todos no servidor basta estar logado no portal, em qualquer página: lê todos os empreendimentos de uma vez
  // (a mesma página do botão "Espelho completo do produto"), sem depender da janela estar no espelho do NEX Bela Cintra.
  async function todosONE() {
    if (/sair\.aspx|login/i.test(location.pathname) || !document.body || document.body.tagName !== 'BODY') return;
    if (document.querySelector('input[type=password]')) return;   // tela de login
    if (window.innerWidth * window.innerHeight < 150000) return;    // quadro pequeno do portal (menu, topo)
    if (!cfg) await lerConfig();
    if (!cfg || !cfg.todos) return;
    if (outroVivo() || !(await souDono())) return;
    batimento();
    await lerConfig();
    if (!cfg || !cfg.todos || !Array.isArray(cfg.completos) || !cfg.completos.length) return;
    mostrar = true;
    if (!st.ultimo) st.fase = 'lendo';
    const leu = await completosONE();
    if (leu) { st.ultimo = Date.now(); st.fase = 'ok'; if (!/pausado/.test(st.aviso || '')) st.aviso = null; }
    batimento();
  }

  async function cicloONE() {
    if (/Sair\.aspx/i.test(location.pathname)) {
      const m = new URLSearchParams(location.search).get('msg');
      if (cfg && cfg.sincronizar && (m === '1' || m === '2' || m === '5')) {
        rpc('alerta_robo', { p_chave: chave(), p_fonte: 'one', p_msg: m === '2' ? 'O portal da ONE saiu porque foi aberto em outra aba. Deixe só uma janela do portal aberta e entre de novo para o NEX Bela Cintra continuar ao vivo.' : 'A sessão do portal da ONE expirou no Chrome do computador — faça login de novo para o NEX Bela Cintra continuar ao vivo.' }).catch(() => {});
      }
      return;
    }
    if (!document.body || document.body.tagName !== 'BODY') return;
    const leitura = lerCelulasONE(document);
    const n = Object.keys(leitura.status).length;
    const espelho = /espelho/i.test(location.pathname);
    if (n < 20 && !espelho) return;               // quadros sem espelho: nada a fazer
    await lerConfig();
    // com o rodízio ligado, o Bela Cintra é reconhecido pelo rótulo do espelho (a árvore lista todos os empreendimentos)
    const rot = rotuloEspelho(document);
    const naCasa = cfg && cfg.rotulo_casa ? new RegExp(cfg.rotulo_casa, 'i').test(rot) : null;
    if (naCasa === false && rodizioLigado() && !navegando && !emUso() && Date.now() - ultVolta > 60000) {
      ultVolta = Date.now(); navegando = true;
      try { await voltarCasa(); } finally { navegando = false; }
      return;
    }
    if (n < 20) { mostrar = true; st.aviso = cfg && cfg.todos ? null : 'abra o espelho do NEX Bela Cintra nesta janela'; await enviarRetrato(document, leitura, false); if (cfg && cfg.descobrir !== false) await enviarDescoberta(document); return; }
    mostrar = true; st.aviso = null;
    const nex = naCasa === null ? ehNex(document) : naCasa;
    await enviarRetrato(document, leitura, false);
    if (cfg && cfg.descobrir !== false) await enviarDescoberta(document);
    if (cfg && cfg.todos) return;                 // com todos ligado, leitura e sincronização ficam com o todosONE
    if (!nex) { st.aviso = cfg && cfg.todos ? null : 'este espelho não é o do NEX Bela Cintra'; return; }
    if (!cfg || !cfg.sincronizar) { st.fase = 'mapeando'; st.ultimo = Date.now(); return; }
    if (cfg.recarregar === 'nenhum' && jaSincronizado) return;   // sem recarregar, a tela não muda: não finge conferência nova
    if (outroVivo()) { st.fase = 'espera'; return; }
    batimento(); st.fase = 'lendo';
    const res = await rpc('sincronizar', { p_chave: chave(), p_projeto: cfg.projeto || 'nex-bela-cintra', p_status: leitura.status, p_fonte: 'one' });
    if (res && res.ok === false) throw new Error('leitura incompleta (' + res.lidos + ' de ' + res.total + ')');
    st.ultimo = Date.now(); st.mudancas = res && res.mudancas ? res.mudancas.length : 0; st.fase = 'ok'; jaSincronizado = true;
    batimento();
    agendarRecarga();
    if (rodizioLigado()) await rodizioONE();      // outros empreendimentos da ONE (poucos por vez) e volta para o Bela Cintra
    if (cfg && Array.isArray(cfg.completos) && cfg.completos.length) await completosONE();   // outros empreendimentos, em segundo plano
  }

  // ---------- ciclo ----------
  let rodando = false, timer = null;
  async function ciclo() {
    clearTimeout(timer); timer = setTimeout(ciclo, INTERVALO);
    if (rodando) return; rodando = true;
    try {
      if (!chave()) { st.fase = 'sem-chave'; return; }
      if (FONTE === 'one') {
        await cicloONE();
        await todosONE();
        st.erro = null; st.sessao = false;
        return;
      }
      if (foraDoPortalPP()) { st.aviso = 'este não é o portal do corretor, abra planoeplano.my.site.com/corretores'; return; }
      if (outroVivo()) { st.fase = 'espera'; return; }
      batimento(); st.fase = 'lendo';
      await lerConfigFonte();
      const leituras = FONTE === 'bll' ? await lerBLL() : FONTE === 'dommus' ? await lerDommus() : FONTE === 'lior' ? await lerLior() : FONTE === 'anapro' ? await lerAnapro() : FONTE === 'sivez' ? await lerSivez() : FONTE === 'canopus' ? await lerCanopus() : FONTE === 'planoeplano' ? await lerPlanoeplano() : await lerCV();
      let m = 0; const falhas = [];
      for (const l of leituras) {
        if (l.erro) { falhas.push(l.projeto); continue; }
        try {
          if (l.precos) {                         // Dommus, Lior, Anapro e SIVEZ: preço antes da situação (a unidade liberada já chega com preço)
            try { await rpc(l.fn || 'precos_robo', { p_chave: chave(), p_projeto: l.projeto, p_precos: l.precos, p_fonte: FONTE }); }
            catch (e) { if (e && (e.status === 401 || e.status === 403)) throw e; }
          }
          const res = await rpc('sincronizar', { p_chave: chave(), p_projeto: l.projeto, p_status: l.status, p_fonte: FONTE });
          if (res && res.ok === false) { falhas.push(l.projeto); continue; }
          m += (res && res.mudancas ? res.mudancas.length : 0);
        } catch (e) { if (e && (e.status === 401 || e.status === 403)) throw e; falhas.push(l.projeto); }
      }
      if (falhas.length === leituras.length && leituras.length) throw new Error('não consegui ler ' + falhas.join(', '));
      st.ultimo = Date.now(); st.mudancas = m; st.erro = null; st.sessao = false; st.fase = 'ok';
      if (modo24h()) { gset('tentativa:' + host, { t: 0, n: 0 }); gset('home:' + host, location.pathname); }
      st.aviso = falhas.length ? 'não consegui ler ' + falhas.join(', ') : null;
      batimento();
    } catch (e) {
      if (e instanceof Sessao) {
        if (FONTE === 'dommus' && renovarDommus()) return;
        if (voltarAoLogin()) return;
        st.sessao = true;
        const msg = FONTE === 'bll' ? 'A sessão da BLL expirou no Chrome do computador — faça login de novo para o espelho do RAJ MENDES continuar ao vivo.'
                  : FONTE === 'cvmaskan' ? 'A sessão do CV da Maskan expirou no Chrome do computador — faça login de novo (painel Corretor) para os projetos da Maskan continuarem ao vivo.'
                  : FONTE === 'cvvitacon' ? 'A sessão do CV da Vitacon expirou no Chrome do computador. Faça login de novo (painel Corretor) para os projetos da Vitacon continuarem ao vivo.'
                  : FONTE === 'cvcambur' ? 'A sessão do CV da Cambur expirou no Chrome do computador. Faça login de novo (painel Corretor) para os projetos da Cambur continuarem ao vivo.'
                  : FONTE === 'dommus' ? 'A sessão do Dommus da Mundo Apto expirou no Chrome do computador. Faça login de novo para os projetos da Mundo Apto continuarem ao vivo.'
                  : FONTE === 'lior' ? 'O login da Lior (espelho da Lavvi) venceu no Chrome do computador. Entre de novo na Lior para os projetos da Lavvi continuarem ao vivo (o login dura 24 horas).'
                  : FONTE === 'anapro' ? 'O login do Anapro da Metrocasa venceu no Chrome do computador. Entre de novo no Anapro para os projetos da Metrocasa continuarem ao vivo.'
                  : FONTE === 'planoeplano' ? 'O login do portal do corretor da Plano&Plano venceu no Chrome do computador. Entre de novo no portal para os projetos da Plano&Plano continuarem ao vivo.'
                  : FONTE === 'sivez' ? 'O login do SIVEZ (EZTEC) venceu no Chrome do computador. Entre de novo no SIVEZ para os projetos da EZTEC continuarem ao vivo.'
                                    : 'A sessão do CV CRM expirou no Chrome do computador — faça login de novo para os projetos do CV (Consolação, Sumaré e VitaUrbana) continuarem ao vivo.';
        rpc('alerta_robo', { p_chave: chave(), p_fonte: FONTE, p_msg: msg }).catch(() => {});
      } else if (e && (e.status === 401 || e.status === 403) && /chave_invalida/.test(e.message || '')) {
        st.erro = 'chave do robô inválida'; gset('chave', '');
      } else {
        st.erro = 'falha temporária (' + String(e && e.message || e).slice(0, 60) + ')';
      }
    } finally { rodando = false; pintar(); }
  }
  pintar();
  if (FONTE !== 'one' && modo24h()) {
    guardarLoginAoEntrar();
    setTimeout(() => { if (formLogin()) entrarSozinho(NOME_FONTE[FONTE] || FONTE); }, 4000);
  }
  setTimeout(ciclo, FONTE === 'one' ? 4000 : 3000);
  if (FONTE === 'one' && document.body && document.body.tagName === 'BODY') {
    let tMut = null, ultMut = 0;
    new MutationObserver(() => {
      clearTimeout(tMut);
      tMut = setTimeout(() => { if (Date.now() - ultMut < 15000) return; ultMut = Date.now(); jaSincronizado = false; recarregado = false; ciclo(); }, 4000);
    }).observe(document.body, { childList: true, subtree: true });
    [15000, 35000].forEach(t => setTimeout(() => { if (!st.ultimo) ciclo(); }, t));
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && st.ultimo && Date.now() - st.ultimo > INTERVALO) ciclo(); });
})();
