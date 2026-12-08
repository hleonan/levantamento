/* Interface do aplicativo, versão 4.3: trilha de etapas, uma tela curta de cada vez. Sem frameworks, sem CDN. */
(function () {
  var LV = window.LV;
  var S = { model: null, unidades: [], perfil: null, cur: null, fotos: [], saveTimer: null, urls: [], swReg: null, faixaOk: null, vista: null };
  var $app;
  /* retorno à Conferência (modo Alterar): guardado na sessão da aba e no endereço (r=1), para sobreviver a recarga (o Android pode derrubar o navegador ao abrir a câmera) */
  var voltaMem = null;
  try { voltaMem = JSON.parse(sessionStorage.getItem('lv-volta') || 'null'); } catch (e) { voltaMem = null; }
  Object.defineProperty(S, 'volta', {
    get: function () { return voltaMem; },
    set: function (v) { voltaMem = v || null; try { if (voltaMem) sessionStorage.setItem('lv-volta', JSON.stringify(voltaMem)); else sessionStorage.removeItem('lv-volta'); } catch (e) { /* sem sessionStorage: o endereço r=1 segura */ } }
  });

  /* ---------- utilidades de DOM ---------- */
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) for (var k in props) {
      var v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === undefined || c === null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  function go(hash) { if (location.hash === '#' + hash) route(); else location.hash = hash; }
  /* efemero: o aviso só vale para a tela em que apareceu e some quando a pessoa troca de tela */
  function toast(msg, ms, efemero) {
    Array.prototype.forEach.call(document.querySelectorAll('.toast'), function (x) { x.remove(); });
    if (!msg) return;
    var t = h('div', { class: 'toast' + (efemero ? ' toast-tela' : ''), role: 'status', text: msg }); document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 3500);
  }
  /* aviso com botão Desfazer, por alguns segundos */
  function toastDesfazer(msg, desfaz, ms) {
    toast('');
    Array.prototype.forEach.call(document.querySelectorAll('.toast-desfaz'), function (x) { x.remove(); });
    var t = h('div', { class: 'toast toast-desfaz', role: 'status' }, h('span', { class: 'tx', text: msg }),
      h('button', { type: 'button', class: 'desfazer', id: 'btn-desfazer', text: 'Desfazer', onclick: function () { t.remove(); desfaz(); } }));
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 8000);
  }
  function fmtDataHora(iso) { if (!iso) return ''; var d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function p2(n) { return ('0' + n).slice(-2); }
  function fmtDiaHora(iso) { if (!iso) return ''; var d = new Date(iso); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' às ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  var STATUS = { rascunho: 'Em andamento', finalizado: 'Pronto para enviar', enviado: 'Enviado', aguardando: 'Aguardando envio' };
  var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

  /* ---------- ícones (SVG próprio, mesmo traço) ---------- */
  var ICO = {
    check: 'M5 12.5l4.5 4.5L19 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18',
    back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    lock: 'M7 11V8a5 5 0 0110 0v3M6 11h12v9H6z', clock: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
    dot: 'M12 8a4 4 0 100 8 4 4 0 000-8z', alert: 'M12 8v5M12 17h.01M10.3 4l-8 14a2 2 0 001.7 3h16a2 2 0 001.7-3l-8-14a2 2 0 00-3.4 0z',
    pin: 'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 7.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z', edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
    send: 'M4 12l16-8-6 16-2-7-8-1z', cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 11a3.5 3.5 0 100 7 3.5 3.5 0 000-7z', file: 'M7 3h7l4 4v14H7zM14 3v4h4', info: 'M12 11v6M12 7h.01M12 3a9 9 0 100 18 9 9 0 000-18z',
    wifioff: 'M3 3l18 18M2.5 9a15 15 0 019-3.7M6 12.8a10 10 0 014-2.4M9.5 16.2a5 5 0 012.5-1.2M12 19.5h.01'
  };
  function ico(n, cls) { return h('span', { html: '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + ICO[n] + '"/></svg>', style: 'display:inline-flex' }); }
  function svgChk() { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICO.check + '"/></svg>'; }
  var ESC = { brr: 'Bom: sem defeito à vista. Regular: defeito que não impede o uso. Ruim: precisa de conserto ou obra.', brri: 'Bom: sem defeito à vista. Regular: defeito que não impede o uso. Ruim: precisa de conserto ou obra. Inexistente: não há.' };
  var SIT = { concluida: ['Concluída', 'check'], andamento: ['Em andamento', 'edit'], fazer: ['A fazer', 'dot'], bloqueada: ['Bloqueada', 'lock'],
    enviado: ['Enviado', 'check'], finalizado: ['Pronto para enviar', 'send'], aguardando: ['Aguardando envio', 'clock'], rascunho: ['Em andamento', 'edit'], anterior: ['Versão anterior', 'clock'] };
  function tag(k, rotulo) { var s = SIT[k] || [k, 'dot']; return h('span', { class: 'tag ' + k }, ico(s[1], 'sm'), rotulo || s[0]); }
  function tagAlerta(txt) { return h('span', { class: 'tag alerta' }, ico('alert', 'sm'), txt || 'Achado'); }
  /* marca da aplicação: símbolo próprio e nome */
  function marca() {
    return h('div', { class: 'marca' },
      h('span', { class: 'marca-sim', html: '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect width="48" height="48" rx="12" fill="#0f2a4a"/><path d="M13 35V19l11-7 11 7v16M13 35h22M20 35v-8h8v8M19.5 22.5h9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
      h('div', { class: 'marca-tx' }, h('b', { text: 'Levantamento da Unidade' }), h('span', { text: 'DETRAN-RJ · CGIS' })));
  }

  /* ---------- salvamento ---------- */
  function mark() { clearTimeout(S.saveTimer); S.saveTimer = setTimeout(save, 200); }
  function save() {
    clearTimeout(S.saveTimer); S.saveTimer = null;
    if (!S.cur) return Promise.resolve();
    S.cur.atualizado_em = new Date().toISOString();
    return LV.db.putLev(S.cur).then(function () { var el = document.getElementById('saveind'); if (el) el.textContent = 'Salvo ' + LV.agoraHora(); });
  }
  function flush() { if (S.saveTimer) return save(); return Promise.resolve(); }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });


  /* ---------- cabeçalho enxuto: nome curto da etapa, linha de etapa, barra fina, internet ---------- */
  function pintaRede(el) {
    var on = navigator.onLine;
    el.className = 'net' + (on ? '' : ' off');
    el.setAttribute('aria-label', on ? 'Com internet' : 'Sem internet'); el.setAttribute('title', on ? 'Com internet' : 'Sem internet');
    el.innerHTML = on ? '' : '<svg class="ico sm" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + ICO.wifioff + '"/></svg><span>Sem internet</span>';
  }
  function netEl() { var el = h('span', { id: 'netpill', role: 'status' }); pintaRede(el); return el; }
  function topbar(o) {
    o = o || {};
    var ft = S.model && S.model.spec.teste;
    var mapa = o.mapa ? h('button', { type: 'button', class: 'top-btn', id: 'btn-etapas', 'aria-haspopup': 'dialog', 'aria-label': 'Etapas', onclick: abreMapa }, ico('list'), h('span', { class: 'top-btn-tx', text: 'Etapas' })) : null;
    return h('header', { class: 'top' },
      ft && ft.ativo ? h('div', { class: 'faixa-teste', text: ft.texto }) : null,
      h('div', { class: 'top-row' },
        o.voltar ? h('a', { class: 'top-btn', href: '#' + o.voltar, 'aria-label': o.rotulo || 'Sair para a lista', id: 'top-voltar' }, ico('back')) : null,
        h('div', { class: 'top-titles' }, h('span', { class: 'top-ttl', id: 'top-ttl', text: o.titulo || 'Levantamento' }), o.sub ? h('span', { class: 'top-sub', id: 'top-sub', text: o.sub }) : null),
        netEl(), mapa),
      o.pct !== undefined ? h('div', { class: 'prog', role: 'progressbar', 'aria-label': 'Andamento do levantamento', 'aria-valuenow': o.pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: 'width:' + o.pct + '%' })) : null);
  }
  function atualizaRede() {
    var p = document.getElementById('netpill'); if (p) pintaRede(p);
    var n = document.getElementById('net-note'); if (n) n.hidden = navigator.onLine;
  }
  window.addEventListener('online', atualizaRede); window.addEventListener('offline', atualizaRede);

  function render(nodes, comRodape) {
    fechaMapa(); S.criando = false;
    Array.prototype.forEach.call(document.querySelectorAll('.toast-desfaz, .toast-tela'), function (x) { x.remove(); });
    $app.innerHTML = ''; add($app, nodes); window.scrollTo(0, 0); $app.setAttribute('data-hash', location.hash);
    document.body.classList.toggle('tem-rodape', !!comRodape); document.body.classList.toggle('rodape-2', comRodape === 2);
    var b = document.getElementById('upd'); if (b && S.updPronto) b.hidden = false;
    medeCabecalho();
  }
  /* altura do cabeçalho fixo, para o scroll-margin-top das caixas de pendência (0 quando o cabeçalho não é fixo) */
  function medeCabecalho() {
    var t = document.querySelector('.top'); if (!t) return;
    var fixo = getComputedStyle(t).position === 'sticky' || getComputedStyle(t).position === 'fixed';
    document.documentElement.style.setProperty('--head-h', (fixo ? t.offsetHeight : 0) + 'px');
    var vl = document.getElementById('btn-volta-confira');
    document.documentElement.style.setProperty('--volta-h', (vl ? vl.offsetHeight : 0) + 'px');
    var fn = document.querySelector('.foot-nav');
    document.documentElement.style.setProperty('--foot-h', (fn ? fn.offsetHeight : 0) + 'px');
    if (fn && window.ResizeObserver) { if (S.footRO) S.footRO.disconnect(); S.footRO = new ResizeObserver(function () { var f2 = document.querySelector('.foot-nav'); if (f2) document.documentElement.style.setProperty('--foot-h', f2.offsetHeight + 'px'); }); S.footRO.observe(fn); }
  }
  window.addEventListener('resize', function () { medeCabecalho(); });
  /* conf: botão "Voltar à conferência" (depois de Alterar), numa linha própria acima de Voltar e Continuar */
  function rodape(voltar, avancar, msg, conf) {
    return h('nav', { class: 'foot-nav' + (conf ? ' com-conf' : ''), 'aria-label': 'Navegação' }, msg ? h('div', { class: 'foot-msg', id: 'foot-msg', role: 'alert', text: msg }) : null,
      conf ? h('div', { class: 'foot-conf' }, conf) : null,
      h('div', { class: 'foot-in' }, voltar, avancar));
  }
  function btnLink(id, href, texto, cls, icone, depois) {
    return h('a', { class: 'btn ' + (cls || ''), id: id, href: href }, icone && !depois ? ico(icone) : null, texto, icone && depois ? ico(icone) : null);
  }

  /* ---------- roteador ----------
     #/lev/ID/e/<etapa>/<n>   etapa: chegada | fila | a-HAB | mobiliario | infra | tec | apoio | fotos | avisos
     #/lev/ID/confira         #/lev/ID/resumo (enviado)
     #/novo (município)   #/novo/m/<município> (tipo)   #/novo/m/<município>/t/<tipo> (unidade)   #/novo/nl?m=&t= (não estava na relação)   #/lista (realizados) */
  function revogaUrls() { S.urls.forEach(function (u) { URL.revokeObjectURL(u); }); S.urls = []; }
  /* tela de erro com botão Recarregar (nunca deixa o aplicativo preso em "Carregando...") */
  function erroTela(e) {
    try {
      var det = String((e && e.message) || e || '');
      document.body.classList.remove('tem-rodape');
      if (!$app) $app = document.getElementById('app');
      $app.innerHTML = '';
      add($app, h('main', { class: 'wrap erro-tela', id: 'erro-tela' }, marca(),
        h('div', { class: 'alert err' }, ico('alert'), h('div', { class: 'corpo' }, h('b', { text: 'Não foi possível abrir esta tela' }),
          h('div', { text: 'Seus levantamentos continuam guardados neste aparelho. Toque em Recarregar para tentar de novo.' }), det ? h('div', { class: 'hint', text: det }) : null)),
        h('button', { type: 'button', class: 'btn grande', id: 'btn-recarregar', onclick: function () { location.reload(); } }, 'Recarregar')));
    } catch (x) { document.body.textContent = 'Não foi possível abrir o aplicativo. Recarregue a página.'; }
  }
  function route() {
    revogaUrls();
    flush().then(function () {
      S.recarga = !!S.primeiraRota; S.primeiraRota = false;
      var raw = location.hash.slice(1) || '/', q = {}, i = raw.indexOf('?');
      if (i >= 0) { raw.slice(i + 1).split('&').forEach(function (p) { var kv = p.split('='); q[kv[0]] = decodeURIComponent(kv[1] || ''); }); raw = raw.slice(0, i); }
      var p = raw.split('/').filter(Boolean).map(decodeURIComponent);
      if (!S.perfil && p[0] !== 'ident') return go('/ident');
      if (!p.length) return vHome();
      if (p[0] === 'ident') return vIdent();
      if (p[0] === 'config') return vConfig();
      if (p[0] === 'ajuda') return vAjuda();
      if (p[0] === 'novo') {
        if (p[1] === 'm' && p[2] === RIO) return p[3] === 'z' && p[4] ? vNovoRio(p[4]) : vNovoZona();   /* Rio: município > zona > unidade (sem passo de tipo) */
        if (p[1] === 'm' && p[2]) return p[3] === 't' && p[4] ? vNovoUnidade(p[2], p[4]) : vNovoTipo(p[2]);
        if (p[1] === 'nl') return vNaoRelacao(q.m || '', q.t || '', q.z || '');
        return vNovo();
      }
      if (p[0] === 'lista') return vLista();
      if (p[0] === 'lev' && p[1]) return abre(p[1]).then(function (l) {
        if (!l) return go('/');
        if (l.versao_instrumento !== S.model.spec.version) return vAnterior();
        if (p[2] === 'e') { if (q.r) S.volta = { etapa: p[3], id: l.id, pos: S.confPos || (S.volta && S.volta.id === l.id && S.volta.pos) || undefined }; else if (S.volta && (S.volta.etapa !== p[3] || (S.volta.id && S.volta.id !== l.id))) S.volta = null; return vEtapa(p[3], +p[4] || 1, q.f); }
        if (p[2] === 'confira') return vConfira();
        if (p[2] === 'resumo') return vResumo();
        return go(l.situacao === 'rascunho' ? '/lev/' + l.id + '/' + (l.passo || 'e/chegada/1') : '/lev/' + l.id + '/resumo');
      });
      go('/');
    }).catch(erroTela);
  }
  function abre(id) {
    return Promise.all([LV.db.getLev(id), LV.db.fotosDe(id)]).then(function (a) {
      S.cur = a[0] || null; S.fotos = a[1] || [];
      if (S.cur && S.cur.situacao === 'rascunho' && S.cur.versao_instrumento === S.model.spec.version) LV.deriva(S.cur, S.fotos, S.model);
      return S.cur;
    });
  }
  function recarregaFotos() { return LV.db.fotosDe(S.cur.id).then(function (f) { S.fotos = f; }); }
  function trilha() { return LV.etapasDe(S.cur, S.model); }
  function hrefEtapa(l, id, n, f) { return '#/lev/' + l.id + '/e/' + id + '/' + (n || 1) + (f ? '?f=' + encodeURIComponent(f) : ''); }

  /* ---------- telas (blocos) de uma etapa e contagem de respostas (nada aqui depende de S.cur: a tela inicial também usa) ---------- */
  function telasDe(et, l) {
    if (et.tipo === 'dir') return S.model.parts;
    var e = S.model.etapas.filter(function (x) { return x.id === et.id; })[0];
    return LV.telasAtivas(l || S.cur, e);
  }
  function storeDe(et, criar) { return et.tipo === 'dir' ? LV.areaDados(S.cur, et.areaId, criar) : S.cur.dados; }
  function preenchido(v) { return v !== undefined && v !== null && String(v).trim() !== ''; }
  /* perguntas de uma tela: campo visível, linha de grade ou foto padrão. Fora da conta: texto longo opcional, o que o aplicativo preenche, o que a CGIS preenche e o que a spec marca como opcional (opc) */
  function contaTela(b, store, areaId, l) {
    var f = 0, t = 0, J = l.foto_just || {}, D = l.dados || {};
    b.items.forEach(function (it) {
      if (it.opc) return;
      if (it.type === 'fields') it.rows.forEach(function (d) {
        if (d.cgis || d.opc || d.kind === 'fotos' || (d.calc && d.calc !== 'foto_feita') || (areaId && !LV.naArea(d, areaId, l)) || !LV.visivel(d, store)) return;
        if (d.kind === 'long' && !d.obrig) return;
        if (d.auto && d.auto !== 'agora_primeira_contagem' && d.auto !== 'agora_fim') return;
        t++;
        if (d.kind === 'foto') { if (D[d.key] === 'Feita' || preenchido(J[d.code])) f++; }
        else if (preenchido(store[d.key])) f++;
      });
      else if (it.type === 'grid') it.rows.forEach(function (r) {
        if (r.cgis || r.opc || r.soma_de || (areaId && !LV.naArea(r, areaId, l))) return;
        var ent = r.cells.filter(function (d) { return !d.calc && LV.visivel(d, store); });
        if (!ent.length) return;
        t++;
        /* linha Total / Com defeito: vale como respondida quando o Total está preenchido (Com defeito em branco conta como 0) */
        var dcl = r.cells.filter(function (d) { return d.calc === 'dif'; })[0];
        if (dcl) { if (preenchido(store[dcl.difTotal])) f++; }
        else if (it.sel || r.todas ? ent.every(function (d) { return preenchido(store[d.key]); }) : ent.some(function (d) { return preenchido(store[d.key]); })) f++;
      });
    });
    return { f: f, t: t };
  }
  function etapaProg(l, et) {
    var f = 0, t = 0, st = et.tipo === 'dir' ? ((l.areas && l.areas[et.areaId] && l.areas[et.areaId].dados) || {}) : l.dados;
    telasDe(et, l).forEach(function (b) { var r = contaTela(b, st, et.tipo === 'dir' ? et.areaId : null, l); f += r.f; t += r.t; });
    return { f: f, t: t };
  }
  function progTotal(l) {
    var f = 0, t = 0;
    LV.etapasDe(l, S.model).forEach(function (et) { if (et.tipo === 'conf') return; var p = etapaProg(l, et); f += p.f; t += p.t; });
    return t ? Math.round(100 * f / t) : 0;
  }
  function barra(pct) { return h('div', { class: 'barra', role: 'progressbar', 'aria-label': 'Respondido', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: 'width:' + pct + '%' })); }
  /* ---------- listas do servidor e utilidades ---------- */
  function listasSilencioso() {
    if (!navigator.onLine) return;
    LV.getConfig().then(function (c) { if (c.url && c.token) return LV.atualizaListas().then(function () { return LV.db.getMeta('listas'); }).then(function (l) { LV.aplicaListas(S.model, l); }); }).catch(function () {});
  }
  window.addEventListener('online', listasSilencioso);
  function usuarioTxt(perf) { return perf.nome + (perf.idf ? ', ID ' + perf.idf : ''); }
  function ctxOpc() { return { lists: S.model.lists, areaId: (S.vista && S.vista.areaId) || '', municipio: S.cur ? (S.cur.dados.c1_06 || (S.cur.unidade || {}).municipio || '') : '' }; }
  /* campo do codigo: formata a cada tecla; se colaram o nome junto, fica so o codigo (aviso em #cod-aviso, guardado em el._aviso) */
  function campoCodigo(id, valor) {
    var el = h('input', { id: id, type: 'text', class: 'cod', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX' });
    var av = h('p', { id: 'cod-aviso', class: 'hint', role: 'status', hidden: true, text: 'Aproveitei só o código de acesso.' }); el._aviso = av;
    el.value = valor ? LV.fmtCodigo(valor) : '';
    el.addEventListener('input', function () {
      var ext = LV.extraiCodigo(el.value);
      if (ext) { el.value = LV.fmtCodigo(ext); av.hidden = false; try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} return; }
      av.hidden = true;
      var v = el.value, pos = el.selectionStart === null ? v.length : el.selectionStart, f = LV.fmtCodigo(v);
      if (f === v) return;
      var antes = LV.normCodigo(v.slice(0, pos)).length, c = 0, i = 0;
      el.value = f;
      for (; i < f.length && c < antes; i++) if (/[A-Z0-9]/.test(f.charAt(i))) c++;
      try { el.setSelectionRange(i, i); } catch (e) {}
    });
    return el;
  }
  var MSG_RECUSADO = 'Código de acesso não reconhecido. Confira as letras e os números com a CGIS.';
  var MSG_SEM_VALIDAR = 'Não foi possível validar o código agora. Conecte à internet e tente de novo.';
  function msgTamanho(cod) {
    var n = LV.normCodigo(cod).length;
    return n > 12 ? 'O código de acesso tem 12 letras e números, no formato XXXX-XXXX-XXXX. O que foi digitado tem ' + n + '. Apague o que estiver a mais (o nome, por exemplo).' : '';
  }

  /* ---------- Localizacao (GPS do celular; funciona sem internet) ---------- */
  var geoBusca = {}, geoErro = {};
  var MSG_GPS_NEGADO = 'O celular bloqueou a localização. Libere a localização para este site nas configurações do navegador e toque em Registrar de novo.';
  var MSG_GPS_FALHOU = 'Não deu para achar a sua posição. Tente de novo em um lugar aberto.';
  function registraLocal(id) {
    geoBusca[id] = true; delete geoErro[id]; atualizaGeoBox();
    var fim = function (geo, erro) {
      delete geoBusca[id];
      if (!geo) { if (erro) geoErro[id] = erro; atualizaGeoBox(); return; }
      /* grava direto no banco: a tela pode estar carregando o levantamento no mesmo instante e trocaria o objeto em memoria */
      LV.db.getLev(id).then(function (l) {
        if (!l) return;
        l.geo = geo; l.geo_proposta = '';   /* posição nova: a avaliação e a resposta começam de novo */
        return LV.db.putLev(l).then(function () { if (S.cur && S.cur.id === id) { S.cur.geo = geo; S.cur.geo_proposta = ''; mark(); } });
      }).then(atualizaGeoBox, atualizaGeoBox);
    };
    if (!navigator.geolocation) return fim(null, MSG_GPS_FALHOU);
    try {
      navigator.geolocation.getCurrentPosition(function (pos) {
        fim({ lat: +pos.coords.latitude.toFixed(6), lon: +pos.coords.longitude.toFixed(6), precisao_m: Math.round(pos.coords.accuracy || 0), em: new Date().toISOString() });
      }, function (err) { fim(null, err && err.code === 1 ? MSG_GPS_NEGADO : MSG_GPS_FALHOU); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    } catch (e) { fim(null, MSG_GPS_FALHOU); }
  }

  /* ---------- Identificação ---------- */
  function perfilSel(id) {
    return h('select', { id: id }, h('option', { value: 'Supervisor Regional', text: 'Supervisor Regional' }), h('option', { value: 'AVA', text: 'AVA (Agente de Verificação do Atendimento)' }));
  }
  function vIdent() {
    LV.defaultConfig().then(function (def) {
      var nome = h('input', { id: 'in-nome', type: 'text', autocomplete: 'name', value: (S.perfil && S.perfil.nome) || '' });
      var idf = h('input', { id: 'in-idf', type: 'text', autocomplete: 'off', value: (S.perfil && S.perfil.idf) || '' });
      var perfil = perfilSel('in-perfil'); if (S.perfil) perfil.value = S.perfil.perfil;
      var cod = campoCodigo('in-codigo');
      var url = def.backend_url ? null : h('input', { id: 'in-url', type: 'url', placeholder: 'https://script.google.com/macros/s/.../exec', autocapitalize: 'off' });
      var msg = h('p', { class: 'errmsg', id: 'ident-msg', role: 'alert' });
      var btn = h('button', { class: 'btn', id: 'btn-entrar', text: 'Entrar' });
      var ind = h('div', { class: 'ind-prog', id: 'ident-prog', role: 'status', hidden: true }, h('span', { class: 'ind-barra', 'aria-hidden': 'true' }, h('i')), h('span', { class: 'tx', id: 'ident-prog-tx', text: 'Verificando o código de acesso...' }));
      var lentoTm = null;
      function fimVerif() { clearTimeout(lentoTm); ind.hidden = true; btn.disabled = false; btn.classList.remove('carregando'); }
      LV.getConfig().then(function (c) { if (!cod.value) cod.value = LV.fmtCodigo(c.token || ''); if (url && !url.value) url.value = c.url || ''; });
      function entrar() {
        if (btn.disabled) return;
        if (!nome.value.trim()) { msg.textContent = 'Informe seu nome completo.'; return; }
        if (!LV.normCodigo(cod.value)) { msg.textContent = 'Informe o código de acesso fornecido pela CGIS.'; return; }
        var mt = msgTamanho(cod.value); if (mt) { msg.textContent = mt; return; }
        var perf = { nome: nome.value.trim(), idf: idf.value.trim(), perfil: perfil.value };
        var cfg = { url: url ? url.value.trim() : '', token: LV.fmtCodigo(cod.value) };
        var teste = { url: cfg.url || def.backend_url || '', token: cfg.token };
        msg.textContent = ''; btn.disabled = true; btn.classList.add('carregando');
        ind.hidden = false; document.getElementById('ident-prog-tx').textContent = 'Verificando o código de acesso...';
        lentoTm = setTimeout(function () { document.getElementById('ident-prog-tx').textContent = 'A conexão está lenta. Aguarde.'; }, 5000);
        var fim = function (estado, aviso) {
          clearTimeout(lentoTm);
          cfg.estado_codigo = estado;
          return LV.db.setMeta('perfil', perf).then(function () { return LV.db.setMeta('config', cfg); }).then(function () {
            S.perfil = perf; if (aviso) toast(aviso, 5000); listasSilencioso(); go('/');
          });
        };
        /* primeiro acesso (nenhum código validado antes neste aparelho): só entra com a resposta do servidor token_valido === true */
        LV.db.getMeta('config').then(function (c0) {
          var jaValidou = !!(c0 && c0.estado_codigo === 'ok' && LV.normCodigo(c0.token) === LV.normCodigo(cfg.token));
          function semValidar() { fimVerif(); msg.textContent = MSG_SEM_VALIDAR; }
          if (!navigator.onLine) return jaValidou ? fim('ok') : semValidar();
          if (!teste.url) return jaValidou ? fim('ok', 'Endereço do servidor não informado: o envio ficará pendente.') : semValidar();
          return LV.ping(teste).then(function (j) {
            if (j.token_valido === false) { fimVerif(); msg.textContent = MSG_RECUSADO; return; }
            if (j.token_limpo) cfg.token = LV.fmtCodigo(j.token_limpo);
            if (j.token_valido === true) return fim('ok');
            return jaValidou ? fim('ok') : semValidar();
          }, function () { return jaValidou ? fim('ok') : semValidar(); });
        });
      }
      btn.addEventListener('click', entrar);
      render([topbar({ titulo: 'Primeiro acesso' }), h('main', { class: 'wrap' },
        marca(),
        h('h1', { text: 'Identificação' }),
        h('p', { class: 'lead', text: 'Estes dados ficam só neste aparelho e identificam quem fez o levantamento.' }),
        h('label', { class: 'lbl', for: 'in-nome', text: 'Seu nome completo' }), nome,
        h('label', { class: 'lbl', for: 'in-idf', text: 'ID funcional (se tiver)' }), idf,
        h('label', { class: 'lbl', for: 'in-perfil', text: 'Perfil' }), perfil,
        h('label', { class: 'lbl', for: 'in-codigo', text: 'Código de acesso (fornecido pela CGIS)' }), cod, cod._aviso,
        url ? [h('label', { class: 'lbl', for: 'in-url', text: 'Endereço do servidor' }), url] : null,
        msg, ind, btn)]);
    });
  }

  /* ---------- Configurações ---------- */
  function vConfig() {
    var url = h('input', { id: 'cf-url', type: 'url', autocapitalize: 'off', placeholder: 'https://script.google.com/macros/s/.../exec' });
    var cod = campoCodigo('cf-codigo');
    var nome = h('input', { id: 'cf-nome', type: 'text', value: S.perfil.nome });
    var idf = h('input', { id: 'cf-idf', type: 'text', autocomplete: 'off', value: S.perfil.idf || '' });
    var perfil = perfilSel('cf-perfil'); perfil.value = S.perfil.perfil;
    var msg = h('p', { class: 'errmsg', id: 'cf-msg', role: 'status' });
    var info = h('p', { class: 'hint', id: 'cf-listas' });
    function listasTxt() {
      LV.db.getMeta('listas').then(function (l) {
        var n = (S.model.lists.empresas || []).length;
        info.textContent = l && l.dados ? 'Lista de empresas: ' + LV.pl(n, 'item', 'itens') + ', atualizada em ' + fmtDataHora(l.em) + '.' : 'Lista de empresas: a que vem no aplicativo (' + LV.pl(n, 'item', 'itens') + ').';
      });
    }
    LV.db.getMeta('config').then(function (c) { c = c || {}; url.value = c.url || ''; cod.value = LV.fmtCodigo(c.token || ''); });
    listasTxt();
    function salvar() {
      if (!LV.normCodigo(cod.value)) { msg.textContent = 'Informe o código de acesso.'; return; }
      var mt = msgTamanho(cod.value); if (mt) { msg.textContent = mt; return; }
      var perf = { nome: nome.value.trim() || S.perfil.nome, idf: idf.value.trim(), perfil: perfil.value };
      var tk = LV.fmtCodigo(cod.value); cod.value = tk;
      msg.textContent = 'Salvando...';
      return LV.db.setMeta('perfil', perf).then(function () { S.perfil = perf; return LV.salvaConfig({ url: url.value.trim(), token: tk, estado_codigo: 'pendente' }); }).then(function () {
        if (!navigator.onLine) { msg.textContent = 'Salvo. O código será conferido quando houver internet.'; return; }
        msg.textContent = 'Salvo. Conferindo o código...';
        return LV.getConfig().then(function (c) { return LV.ping(c); }).then(function (j) {
          if (j.token_valido === false) { msg.textContent = MSG_RECUSADO; return LV.salvaConfig({ estado_codigo: 'recusado' }); }
          if (j.token_limpo) { cod.value = LV.fmtCodigo(j.token_limpo); return LV.salvaConfig({ token: cod.value }).then(function () { return j; }); }
          return j;
        }).then(function (j) {
          if (!j || j.token_valido === false) return;
          return LV.salvaConfig({ estado_codigo: j.token_valido === true ? 'ok' : 'pendente' }).then(function () {
            msg.textContent = 'Código de acesso reconhecido' + (j.nome ? ' (' + j.nome + ')' : '') + '. Configurações salvas.';
            listasSilencioso(); LV.enviarPendentes(true);
          });
        }, function () { msg.textContent = 'Salvo, mas não foi possível conferir agora. O código será conferido quando houver conexão.'; });
      });
    }
    render([topbar({ titulo: 'Configurações', voltar: '/' }), h('main', { class: 'wrap' },
      h('label', { class: 'lbl', for: 'cf-nome', text: 'Nome completo' }), nome,
      h('label', { class: 'lbl', for: 'cf-idf', text: 'ID funcional (se tiver)' }), idf,
      h('label', { class: 'lbl', for: 'cf-perfil', text: 'Perfil' }), perfil,
      h('label', { class: 'lbl', for: 'cf-codigo', text: 'Código de acesso' }), cod, cod._aviso, msg,
      h('button', { class: 'btn', id: 'cf-salvar', text: 'Salvar e conferir', onclick: salvar }),
      h('button', { class: 'btn sec', id: 'cf-listas-btn', text: 'Atualizar listas', onclick: function () {
        msg.textContent = 'Baixando listas...';
        LV.atualizaListas().then(function () { return LV.db.getMeta('listas'); }).then(function (l) { LV.aplicaListas(S.model, l); msg.textContent = 'Listas atualizadas.'; listasTxt(); })
          .catch(function (e) { msg.textContent = LV.msgErro(e && e.codigo || (e && e.message)) || 'Não foi possível atualizar as listas.'; });
      } }), info,
      h('details', { class: 'disc' }, h('summary', { text: 'Avançado' }), h('div', { class: 'corpo' },
        h('label', { class: 'lbl', for: 'cf-url', text: 'Endereço do servidor (deixe em branco para usar o do aplicativo)' }), url)),
      h('p', { class: 'hint', text: 'Versão ' + LV.APP_VERSION + ' | lista de unidades: ' + LV.pl(S.unidades.length, 'unidade', 'unidades') + '.' }))]);
  }

  /* ---------- Ajuda ---------- */
  function vAjuda() {
    var sp = S.model.spec;
    function bloco(tit, itens) { return h('section', { class: 'info-card' }, h('h2', { text: tit }), itens.map(function (i) { return h('p', null, h('b', { text: i[0] + ': ' }), LV.clean(i[1])); })); }
    render([topbar({ titulo: 'Ajuda', voltar: '/' }), h('main', { class: 'wrap' },
      bloco(sp.howto.title, sp.howto.items), bloco('Regras de conduta', sp.intro.rules),
      h('section', { class: 'info-card' }, h('h2', { text: 'Neste aplicativo' }),
        h('p', { text: 'Tudo é salvo no aparelho a cada resposta. Sem internet, o levantamento e o PDF funcionam normalmente; o envio acontece sozinho quando a conexão voltar. O aplicativo grava as horas, a localização do celular e as somas: não precisa preencher. Nunca registre nome, documento, CPF ou placa de quem é atendido. As fotos podem ser tiradas pela câmera ou escolhidas na galeria; cubra os rostos e as placas de veículos em cada foto antes de salvar. Um levantamento em andamento pode ser apagado, com as fotos dele, em Levantamentos realizados (Apagar rascunho). Depois de enviar, o botão Corrigir reabre o levantamento; o enviado continua valendo na CGIS até você reenviar, e Desistir da correção devolve o levantamento ao estado enviado. O código de acesso tem 12 letras e números e pode ser digitado em maiúsculas ou minúsculas, com ou sem hífen. Não digite o nome junto com o código.' })))]);
  }

  /* ---------- Início ---------- */
  function faixaCodigo(c) {
    if (c.estado_codigo === 'recusado') return h('a', { class: 'faixa verm', id: 'faixa-recusado', href: '#/config', text: 'Código de acesso recusado. Toque aqui para corrigir. Seus levantamentos continuam guardados no aparelho.' });
    if (c.estado_codigo === 'pendente') return h('div', { class: 'faixa amar', id: 'faixa-pendente', text: 'Código de acesso ainda não conferido. Será conferido quando houver internet.' });
    return null;
  }
  function naInicial() { return !location.hash.slice(1).split('?')[0].split('/').filter(Boolean).length; }
  /* onde o levantamento parou: "Parou em Infraestrutura, tela 2 de 5" */
  function paradoEm(l) {
    if (l.passo === 'confira') return 'Parou na conferência';
    var m = /^e\/([^/]+)\/(\d+)/.exec(l.passo || ''); if (!m) return 'Em andamento';
    var et = LV.etapasDe(l, S.model).filter(function (e) { return e.id === m[1]; })[0];
    if (!et) return 'Em andamento';
    /* rascunho de outra versão pode ter parado numa tela que a trilha atual não tem: mostra a última */
    return 'Parou em ' + et.curto + (et.telas > 1 ? ', tela ' + Math.min(+m[2], et.telas) + ' de ' + et.telas : '');
  }
  function situacaoTxt(l, atual) {
    if (!atual) return 'Feito em versão anterior do aplicativo';
    if (l.situacao === 'rascunho') return paradoEm(l);
    if (l.situacao === 'enviado') return 'Enviado em ' + fmtDiaHora(l.enviado_em || l.finalizado_em);
    if (l.situacao === 'aguardando') return 'Finalizado em ' + fmtDiaHora(l.finalizado_em) + ', aguardando envio';
    return 'Finalizado em ' + fmtDiaHora(l.finalizado_em) + ', pronto para enviar';
  }
  /* dados da tela inicial e da lista: levantamentos (do mais novo ao mais antigo), configuração e fotos pendentes dos enviados */
  function dadosLevs() {
    return Promise.all([LV.db.allLev(), LV.getConfig()]).then(function (a) {
      return Promise.all(a[0].map(function (l) { return l.situacao === 'enviado' ? LV.fotosResumo(l.id) : null; })).then(function (fr) {
        var fm = {}; a[0].forEach(function (l, i) { if (fr[i]) fm[l.id] = fr[i]; }); a.push(fm); return a;
      });
    });
  }
  function bloEnvio(ls, fm) {
    var pend = ls.filter(function (l) { return l.situacao === 'finalizado' || l.situacao === 'aguardando' || (fm[l.id] && fm[l.id].enviadas < fm[l.id].total); }).length;
    var pendDados = ls.filter(function (l) { return l.situacao === 'finalizado' || l.situacao === 'aguardando'; }).length;
    var pendFotos = ls.reduce(function (n, l) { return n + (fm[l.id] ? Math.max(0, fm[l.id].total - fm[l.id].enviadas) : 0); }, 0);
    var soFotosHome = pendDados === 0 && pendFotos > 0;
    var info = h('p', { class: 'errmsg', id: 'home-msg', role: 'status' });
    return [pend ? h('button', { class: 'btn sec', id: 'btn-enviar', text: soFotosHome ? 'Enviar fotos agora (' + pendFotos + ')' : 'Enviar agora (' + pend + ')', onclick: function () { enviarAgora(info, soFotosHome); } }) : null, info];
  }
  function avisoAtualiza() { return h('div', { id: 'upd', class: 'upd', hidden: true }, h('span', { text: 'Nova versão do aplicativo pronta.' }), h('button', { class: 'btn sm', id: 'btn-upd', text: 'Atualizar', onclick: atualizaApp })); }
  function rodapeLinks() { return h('nav', { class: 'foot' }, h('a', { href: '#/config', text: 'Configurações' }), h('a', { href: '#/ajuda', text: 'Ajuda' }), h('span', { class: 'hint', text: 'Versão ' + LV.APP_VERSION })); }
  function vHome() {
    dadosLevs().then(function (a) {
      if (!naInicial()) return;
      var ls = a[0], cfg = a[1], fm = a[2];
      var andam = ls.filter(function (l) { return l.situacao === 'rascunho'; }).length;
      var corrs = ls.filter(function (l) { return l.situacao === 'rascunho' && (l.enviado_em || (l.antes_correcao && l.antes_correcao.enviado_em)); }).length;
      var envio = bloEnvio(ls, fm);
      render([topbar({ titulo: 'Levantamento da Unidade' }), h('main', { class: 'wrap' },
        avisoAtualiza(),
        marca(),
        faixaCodigo(cfg),
        h('h1', { text: 'Início' }),
        h('p', { class: 'lead', text: S.perfil.nome + ' · ' + S.perfil.perfil }),
        h('div', { class: 'menu-home' },
          h('a', { class: 'btn menu-btn', id: 'btn-novo', href: '#/novo' }, ico('plus', 'lg'), 'Iniciar levantamento'),
          h('a', { class: 'btn sec menu-btn', id: 'btn-lista', href: '#/lista' }, ico('list', 'lg'), 'Levantamentos realizados')),
        andam ? h('a', { class: 'andamento', id: 'card-andamento', href: '#/lista' }, ico('edit'), h('span', { class: 'tx' }, 'Você tem ' + LV.pl(andam, 'levantamento', 'levantamentos') + ' em andamento',
          corrs ? h('span', { class: 'sub', id: 'andamento-corr', text: corrs === 1 ? (andam === 1 ? 'É a correção de um levantamento já enviado' : '1 é correção de levantamento já enviado') : corrs + ' são correções de levantamentos já enviados' }) : null), ico('fwd', 'sm')) : null,
        envio,
        rodapeLinks())]);
    }).catch(erroTela);
  }
  function naLista() { return location.hash.slice(1).split('?')[0].split('/').filter(Boolean)[0] === 'lista' && location.hash.slice(1).split('?')[0].split('/').filter(Boolean).length === 1; }
  function vLista() {
    dadosLevs().then(function (a) {
      if (!naLista()) return;
      var ls = a[0], cfg = a[1], fm = a[2];
      /* rascunhos primeiro (são os que a pessoa precisa retomar), depois o resto; em cada grupo, o mais novo antes */
      ls.sort(function (x, y) {
        var rx = x.situacao === 'rascunho' ? 0 : 1, ry = y.situacao === 'rascunho' ? 0 : 1;
        if (rx !== ry) return rx - ry;
        return (y.criado_em || '') < (x.criado_em || '') ? -1 : 1;
      });
      var envio = bloEnvio(ls, fm);
      var cards = ls.length ? ls.map(function (l) {
        var st = l.situacao, atual = l.versao_instrumento === S.model.spec.version;
        var pode = atual && st !== 'rascunho', rasc = st === 'rascunho' && atual, pct = rasc ? progTotal(l) : 0;
        var jaEnviado = foiEnviado(l), corrAnd = rasc && jaEnviado;
        return h('div', { class: 'lev', 'data-id': l.id },
          h('div', { class: 'lt' }, h('b', { text: l.unidade.nome || '(sem nome)' }), atual ? tag(st) : tag('anterior')),
          h('div', { class: 'meta', text: [l.unidade.tipo || '', l.unidade.bairro || '', l.unidade.municipio || '', l.dados.c1_18 ? 'visita ' + l.dados.c1_18 : '', l.levantado_por ? 'por ' + l.levantado_por : ''].filter(Boolean).join(' · ') }),
          st === 'rascunho' && l.criado_em ? h('div', { class: 'meta inicio', text: 'Iniciado em ' + fmtDiaHora(l.criado_em) }) : null,
          h('div', { class: 'sit', text: situacaoTxt(l, atual) }),
          corrAnd ? h('div', { class: 'hint corr-aviso', text: (l.enviado_em || (l.antes_correcao && l.antes_correcao.enviado_em)) ? 'Correção de levantamento já enviado. O enviado continua valendo na CGIS até você reenviar.' : 'Correção em andamento. A CGIS ainda não recebeu este levantamento; reenvie para concluir.' }) : null,
          rasc ? barra(pct) : null,
          st === 'aguardando' && l.ultimo_erro ? h('div', { class: 'hint', text: 'Último erro: ' + LV.msgErro(l.ultimo_erro) }) : null,
          fm[l.id] && fm[l.id].enviadas < fm[l.id].total ? h('div', { class: 'hint ambar', text: 'Enviado, fotos a caminho (' + fm[l.id].enviadas + ' de ' + fm[l.id].total + ')' }) : null,
          st === 'enviado' && atual && l.pdf && l.pdf.estado !== 'enviado' ? h('div', { class: 'hint', text: 'PDF aguardando envio' }) : null,
          h('div', { class: 'acoes' },
            h('a', { class: 'btn' + (rasc ? '' : ' sec'), href: '#/lev/' + l.id, 'data-abrir': l.id }, rasc ? 'Continuar' : 'Abrir'),
            pode ? h('button', { type: 'button', class: 'btn sec corrigir', 'data-corrigir': l.id, onclick: function () { corrigir(l.id); } }, ico('edit'), 'Corrigir') : null,
            st === 'rascunho' && !jaEnviado ? h('button', { type: 'button', class: 'btn sec danger apagar-rasc', 'data-apagar-rascunho': l.id, onclick: function () { apagaRascunho(l); } }, 'Apagar rascunho') : null,
            corrAnd && l.antes_correcao ? h('button', { type: 'button', class: 'btn sec desistir', 'data-desistir': l.id, onclick: function () { desisteCorrecao(l); } }, 'Desistir da correção') : null));
      }) : h('div', { class: 'vazio' }, ico('file', 'lg'), h('p', { text: 'Nenhum levantamento neste aparelho ainda. Volte ao início e toque em Iniciar levantamento.' }));
      render([topbar({ titulo: 'Levantamentos realizados', voltar: '/' }), h('main', { class: 'wrap' },
        avisoAtualiza(),
        faixaCodigo(cfg),
        h('h1', { text: 'Levantamentos realizados' }),
        h('p', { class: 'lead', text: 'Os que estão em andamento aparecem primeiro.' }),
        envio, h('div', { class: 'list', id: 'lista' }, cards))]);
    }).catch(erroTela);
  }
  /* Apagar rascunho: tira do aparelho o levantamento em andamento e as fotos locais dele (nada foi enviado) */
  function apagaRascunho(l) {
    var fotos = LV.db.fotosDe(l.id).then(function (f) { return f.length; }, function () { return 0; });
    return fotos.then(function (nf) {
      return LV.confirma({ titulo: 'Apagar este rascunho?', texto: 'O levantamento em andamento de ' + (l.unidade.nome || 'esta unidade') + ' será apagado deste aparelho' + (nf ? ', com ' + LV.pl(nf, 'foto', 'fotos') + ' dele' : '') + '. Nada foi enviado ainda, e isso não pode ser desfeito.', ok: 'Apagar rascunho', perigo: true });
    }).then(function (sim) {
      if (!sim) return;
      return LV.db.delFotosDe(l.id).then(function () { return LV.db.delAnexosDe(l.id); }).then(function () { return LV.db.delLev(l.id); }).then(function () {
        if (S.cur && S.cur.id === l.id) S.cur = null;
        toast('Rascunho apagado.', 3000); if (naLista()) vLista(); else go('/lista');
      });
    });
  }
  /* levantamento que já passou por uma finalização (ou foi recebido): apagar o rascunho reaberto perderia o que a CGIS já tem */
  function foiEnviado(l) { return !!(l.primeira_finalizacao_em || l.enviado_em || (l.reaberturas && l.reaberturas.length)); }
  var AID_FOTOS_ANTES = ':fotos-antes';
  /* Corrigir: reabre o mesmo levantamento (mesmo id); ao enviar de novo grava na mesma linha da planilha.
     Antes de reabrir guarda, só neste aparelho, uma cópia do estado enviado (antes_correcao, mais as fotos nos anexos): "Desistir da correção" volta a ele. Nada disso vai no envio. */
  function corrigir(id) {
    return LV.db.getLev(id).then(function (l0) {
      var recebida = !!(l0 && (l0.enviado_em || (l0.antes_correcao && l0.antes_correcao.enviado_em)));   /* mesma regra de Desistir da correção: a CGIS já recebeu? */
      return LV.confirma({ titulo: 'Corrigir este levantamento?', texto: 'Ele será reaberto e será preciso enviar de novo. ' + (recebida ? 'O que já foi enviado continua valendo na CGIS até você reenviar.' : 'A CGIS ainda não recebeu este levantamento.') + ' Se mudar de ideia, use Desistir da correção na lista.', ok: 'Corrigir' });
    }).then(function (sim) {
      if (!sim) return;
      var criouCopia = false;
      return LV.db.getLev(id).then(function (l) {
        if (!l || l.situacao === 'rascunho') return;
        return LV.db.fotosDe(id).then(function (fs) {
          if (!l.antes_correcao) {
            criouCopia = true;
            var cp = JSON.parse(JSON.stringify(l)); delete cp.antes_correcao;
            l.antes_correcao = cp;
            return LV.db.putAnexo({ aid: id + AID_FOTOS_ANTES, levId: id, fotos: fs, criado_em: new Date().toISOString() });
          }
        }).then(function () {
          l.situacao = 'rascunho'; (l.reaberturas = l.reaberturas || []).push(new Date().toISOString()); l.proxima_tentativa = null; l.passo = 'e/chegada/1';
          return LV.db.putLev(l).then(function () { S.cur = l; go('/lev/' + id + '/confira'); });
        });
      }).catch(function () {
        /* a gravação falhou (ex.: aparelho sem espaço): o levantamento continua como estava e a cópia de antes, se criada agora, é descartada */
        var limpa = criouCopia ? LV.db.delAnexo(id + AID_FOTOS_ANTES).catch(function () {}) : Promise.resolve();
        return limpa.then(function () { toast('Não foi possível preparar a correção. Libere espaço no aparelho e tente de novo.', 7000); });
      });
    });
  }
  /* Desistir da correção: devolve o levantamento ao estado enviado que existia ao tocar em Corrigir (dados, fotos, situação) */
  function desisteCorrecao(l) {
    var recebida = !!(l.enviado_em || (l.antes_correcao && l.antes_correcao.enviado_em));   /* mesma regra do cartão: a CGIS já recebeu? */
    return LV.confirma({ titulo: 'Desistir da correção?', texto: recebida ? 'O que você mudou desde que tocou em Corrigir será descartado e o levantamento volta ao estado em que foi enviado, com as fotos de antes. A CGIS continua com a versão enviada.' : 'O que você mudou desde que tocou em Corrigir será descartado. O levantamento volta a como estava quando você o finalizou e será enviado quando houver internet.', ok: 'Desistir da correção', cancelar: 'Continuar corrigindo', perigo: true }).then(function (sim) {
      if (!sim) return;
      return LV.db.getLev(l.id).then(function (atual) {
        var snap = atual && atual.antes_correcao; if (!snap || atual.situacao !== 'rascunho') return;
        return LV.db.getAnexo(l.id + AID_FOTOS_ANTES).then(function (a) {
          var fotos = a && a.fotos;
          /* foto que subiu durante a correção e continua com o mesmo rev (mesmo conteúdo da cópia) segue como enviada: não volta para a fila */
          var fotosP = fotos ? LV.db.fotosDe(l.id).then(function (atuais) {
            fotos.forEach(function (f) {
              var c = atuais.filter(function (x) { return x.codigo === f.codigo; })[0];
              if (c && c.enviada && !f.enviada && f.rev && (c.rev || '') === f.rev) { f.enviada = true; f.erro = ''; f.tentativas = 0; f.proxima_tentativa = null; }
            });
            return LV.db.delFotosDe(l.id);
          }).then(function () { return Promise.all(fotos.map(function (f) { return LV.db.putFoto(f); })); }) : Promise.resolve();
          return fotosP.then(function () { return LV.db.delAnexo(l.id + AID_FOTOS_ANTES); });
        }).then(function () {
          var volta = JSON.parse(JSON.stringify(snap)); delete volta.antes_correcao;
          return LV.db.putLev(volta);
        }).then(function () {
          if (S.cur && S.cur.id === l.id) { S.cur = null; S.fotos = []; }
          toast('Correção descartada. O levantamento voltou ao estado enviado.', 4000);
          if (naLista()) vLista(); else go('/lista');
          LV.enviarPendentes(false);
        });
      });
    });
  }
  function enviarAgora(info, soFotos) {
    var pre = soFotos ? 'Fotos ainda não enviadas: ' : 'Não enviado: ';
    if (info) info.textContent = 'Enviando...';
    LV.enviarPendentes(true).then(function (r) {
      var e = LV.msgErro(r.erro);
      if (info) info.textContent = r.enviados ? LV.pl(r.enviados, 'enviado', 'enviados') + '.' + (r.falhas ? ' ' + LV.pl(r.falhas, 'com falha', 'com falha') + ': ' + e : '') : (r.erro ? pre + e : 'Nada a enviar.');
      toast(r.enviados ? 'Enviado com sucesso.' : (r.erro ? pre + e : 'Nada a enviar.'), 5000);
      if (naInicial() || naLista()) vHomeSoft();
    });
  }
  LV.onSync(function () { if (!S.cur || location.hash.indexOf('resumo') < 0) { if (naInicial() || naLista()) { var m = document.getElementById('home-msg'); if (m && /Enviando/.test(m.textContent)) return; vHomeSoft(); } } else vResumoSoft(); });
  function vHomeSoft() { var m = document.getElementById('home-msg'), t = m ? m.textContent : ''; if (naLista()) vLista(); else vHome(); setTimeout(function () { var n = document.getElementById('home-msg'); if (n && t) n.textContent = t; }, 60); }
  /* atualiza a tela "Enviado" quando o envio anda: recarrega também as fotos (a contagem de fotos enviadas não pode ficar velha) */
  function vResumoSoft() {
    if (!S.cur) return;
    var id = S.cur.id;
    Promise.all([LV.db.getLev(id), LV.db.fotosDe(id)]).then(function (a) {
      var l = a[0];
      if (l && S.cur && S.cur.id === l.id && l.situacao !== 'rascunho' && location.hash.indexOf('/lev/' + l.id + '/resumo') >= 0) { S.cur = l; S.fotos = a[1] || []; vResumo(); }
    });
  }
  function atualizaApp() { if (S.swReg && S.swReg.waiting) S.swReg.waiting.postMessage({ type: 'SKIP_WAITING' }); else location.reload(); }

  /* ---------- Iniciar levantamento: município, tipo, unidade (ou "Não estava na relação") ---------- */
  var TIPOS_ORDEM = ['CIRETRAN', 'SAT', 'Posto de Atendimento', 'Posto de Habilitação', 'Posto da DIC', 'Posto da DRV', 'Posto de Vistoria', 'Posto conveniado', 'Rio Poupa Tempo', 'USV', 'Sede', 'Outro'];
  function ordemTipo(t) { var i = TIPOS_ORDEM.indexOf(t); return t === 'Outro' ? 999 : (i < 0 ? 500 : i); }
  function municipiosDe() {
    var m = {};
    S.unidades.forEach(function (u) { if (u.municipio) m[u.municipio] = (m[u.municipio] || 0) + 1; });
    return Object.keys(m).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }).map(function (n) { return { nome: n, qtd: m[n] }; });
  }
  function tiposDe(mun) {
    var m = {};
    S.unidades.forEach(function (u) { if (u.municipio === mun) m[u.tipo || 'Outro'] = (m[u.tipo || 'Outro'] || 0) + 1; });
    return Object.keys(m).sort(function (a, b) { return ordemTipo(a) - ordemTipo(b) || a.localeCompare(b, 'pt-BR'); }).map(function (n) { return { nome: n, qtd: m[n] }; });
  }
  function hNovoMun(m) { return '/novo/m/' + encodeURIComponent(m); }
  function hNovoTipo(m, t) { return hNovoMun(m) + '/t/' + encodeURIComponent(t); }
  function hNaoRel(m, t, z) { return '/novo/nl' + (m ? '?m=' + encodeURIComponent(m) + (t ? '&t=' + encodeURIComponent(t) : '') + (z ? '&z=' + encodeURIComponent(z) : '') : ''); }
  function btnNaoRel(m, t, z) { return h('a', { class: 'btn sec', id: 'btn-nl', href: '#' + hNaoRel(m, t, z) }, ico('plus'), 'Não estava na relação'); }
  function passoTxt(n) { return 'Passo ' + n + ' de 3'; }
  function vNovo() {
    var muns = municipiosDe();
    var busca = h('input', { id: 'busca', type: 'search', placeholder: 'Buscar município', autocomplete: 'off', 'aria-label': 'Buscar município' });
    var lista = h('div', { class: 'list', id: 'mlista' });
    function pinta() {
      var q = LV.semAcento(busca.value.trim());
      var r = muns.filter(function (m) { return !q || LV.semAcento(m.nome).indexOf(q) >= 0; });
      lista.innerHTML = '';
      r.forEach(function (m) {
        lista.appendChild(h('a', { class: 'uni linha', href: '#' + hNovoMun(m.nome), 'data-mun': m.nome }, h('b', { text: m.nome }), h('span', { class: 'qtd', text: LV.pl(m.qtd, 'unidade', 'unidades') })));
      });
      if (!r.length) lista.appendChild(h('p', { class: 'hint', text: 'Nenhum município encontrado. Se o município não está na relação, use o botão abaixo.' }));
    }
    busca.addEventListener('input', pinta);
    render([topbar({ rotulo: 'Voltar', titulo: 'Iniciar levantamento', sub: passoTxt(1), voltar: '/' }), h('main', { class: 'wrap' },
      h('h1', { text: 'Em qual município fica a unidade?' }), h('p', { class: 'lead', text: 'Escolha o município. Se não achar, busque pelo nome.' }),
      busca, lista, btnNaoRel('', ''))]);
    pinta();
  }
  function vNovoTipo(mun) {
    if (mun === RIO) return vNovoZona();
    var tipos = tiposDe(mun);
    if (!tipos.length) return go('/novo');
    render([topbar({ rotulo: 'Voltar', titulo: mun, sub: passoTxt(2), voltar: '/novo' }), h('main', { class: 'wrap' },
      h('h1', { text: 'Que tipo de unidade?' }), h('p', { class: 'lead', text: 'Só aparecem os tipos que existem em ' + mun + '.' }),
      h('div', { class: 'list', id: 'tlista' }, tipos.map(function (t) {
        return h('a', { class: 'btn sec grande tipo-btn', href: '#' + hNovoTipo(mun, t.nome), 'data-tipo': t.nome }, h('span', { class: 'tx', text: t.nome }), h('span', { class: 'qtd', text: String(t.qtd) }));
      })),
      btnNaoRel(mun, ''))]);
  }
  /* ---------- Rio de Janeiro: município > zona > unidades agrupadas por bairro ---------- */
  var RIO = 'Rio de Janeiro', ZONAS_RIO = ['Centro', 'Zona Sul', 'Zona Norte', 'Zona Oeste'];
  function hNovoZona(z) { return hNovoMun(RIO) + '/z/' + encodeURIComponent(z); }
  function vNovoZona() {
    var cont = {}; S.unidades.forEach(function (u) { if (u.municipio === RIO && u.zona) cont[u.zona] = (cont[u.zona] || 0) + 1; });
    var zonas = ZONAS_RIO.filter(function (z) { return cont[z]; }).concat(Object.keys(cont).filter(function (z) { return ZONAS_RIO.indexOf(z) < 0; }).sort());
    if (!zonas.length) return go('/novo');
    render([topbar({ rotulo: 'Voltar', titulo: RIO, sub: passoTxt(2), voltar: '/novo' }), h('main', { class: 'wrap' },
      h('h1', { text: 'Em qual zona fica a unidade?' }), h('p', { class: 'lead', text: 'Escolha a zona do Rio de Janeiro.' }),
      h('div', { class: 'list', id: 'zlista' }, zonas.map(function (z) {
        return h('a', { class: 'btn sec grande tipo-btn', href: '#' + hNovoZona(z), 'data-zona': z }, h('span', { class: 'tx', text: z }), h('span', { class: 'qtd', text: String(cont[z]) }));
      })),
      btnNaoRel(RIO, '', ''))]);
  }
  function vNovoRio(zona) {
    var us = S.unidades.filter(function (u) { return u.municipio === RIO && u.zona === zona; });
    if (!us.length) return go(hNovoMun(RIO));
    var busca = h('input', { id: 'busca', type: 'search', placeholder: 'Bairro, nome, tipo ou endereço', autocomplete: 'off', 'aria-label': 'Bairro, nome, tipo ou endereço' });
    var lista = h('div', { class: 'list', id: 'ulista' });
    function bairroDe(u) { return u.bairro || 'Sem bairro'; }
    function pinta() {
      var q = LV.semAcento(busca.value.trim()), grupos = {}, n = 0;
      us.filter(function (u) { return !q || LV.semAcento(bairroDe(u) + ' ' + u.nome + ' ' + (u.tipo || '') + ' ' + (u.endereco || '')).indexOf(q) >= 0; }).forEach(function (u) { (grupos[bairroDe(u)] = grupos[bairroDe(u)] || []).push(u); n++; });
      lista.innerHTML = '';
      Object.keys(grupos).sort(function (a, b) { return a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }); }).forEach(function (b) {
        var sec = h('section', { class: 'bairro', 'data-bairro': b, 'aria-label': 'Bairro ' + b }, h('h2', { class: 'bairro-ttl', text: b }));
        grupos[b].sort(function (x, y) { return x.nome.localeCompare(y.nome, 'pt-BR', { sensitivity: 'base', numeric: true }); }).forEach(function (u) {
          sec.appendChild(h('button', { class: 'uni', type: 'button', 'data-uid': u.id, onclick: function () { escolheUnidade(u); } },
            h('span', { class: 'uni-l1' }, h('b', { text: u.nome }), u.tipo ? h('span', { class: 'tipo-tag', text: u.tipo }) : null),
            h('span', { class: 'hint', text: u.endereco || 'Sem endereço no cadastro' })));
        });
        lista.appendChild(sec);
      });
      if (!n) lista.appendChild(h('p', { class: 'hint', text: 'Nenhuma unidade encontrada. Se a unidade não está na relação, use o botão abaixo.' }));
    }
    busca.addEventListener('input', pinta);
    render([topbar({ rotulo: 'Voltar', titulo: zona, sub: RIO + ' · ' + passoTxt(3), voltar: hNovoMun(RIO) }), h('main', { class: 'wrap' },
      h('h1', { text: 'Qual unidade você vai visitar?' }), h('p', { class: 'lead', text: 'Toque na unidade para começar. Se não achar, busque pelo bairro, nome, tipo ou endereço.' }),
      busca, lista,
      btnNaoRel(RIO, '', zona))]);
    pinta();
  }
  function vNovoUnidade(mun, tipo) {
    var us = S.unidades.filter(function (u) { return u.municipio === mun && (u.tipo || 'Outro') === tipo; });
    if (!us.length) return go(hNovoMun(mun));
    us = us.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base', numeric: true }); });
    var busca = us.length > 8 ? h('input', { id: 'busca', type: 'search', placeholder: 'Buscar unidade', autocomplete: 'off', 'aria-label': 'Buscar unidade' }) : null;
    var lista = h('div', { class: 'list', id: 'ulista' });
    function pinta() {
      var q = busca ? LV.semAcento(busca.value.trim()) : '';
      var r = us.filter(function (u) { return !q || LV.semAcento(u.nome + ' ' + (u.endereco || '')).indexOf(q) >= 0; });
      lista.innerHTML = '';
      r.forEach(function (u) {
        lista.appendChild(h('button', { class: 'uni', type: 'button', 'data-uid': u.id, onclick: function () { escolheUnidade(u); } },
          h('b', { text: u.nome }), h('span', { class: 'hint', text: u.endereco || 'Sem endereço no cadastro' })));
      });
      if (!r.length) lista.appendChild(h('p', { class: 'hint', text: 'Nenhuma unidade encontrada. Se a unidade não está na relação, use o botão abaixo.' }));
    }
    if (busca) busca.addEventListener('input', pinta);
    render([topbar({ rotulo: 'Voltar', titulo: tipo, sub: mun + ' · ' + passoTxt(3), voltar: hNovoMun(mun) }), h('main', { class: 'wrap' },
      h('h1', { text: 'Qual unidade você vai visitar?' }), h('p', { class: 'lead', text: busca ? 'Toque na unidade para começar. Se não achar, busque pelo nome.' : 'Toque na unidade para começar.' }),
      busca, lista,
      btnNaoRel(mun, tipo))]);
    pinta();
  }
  /* toque na unidade: trava o toque (duplo toque não cria dois) e, se já há rascunho dela no aparelho, pergunta se continua o existente */
  function escolheUnidade(u) {
    if (S.criando) return;
    S.criando = true;
    Array.prototype.forEach.call(document.querySelectorAll('#ulista .uni'), function (b) { b.disabled = true; });
    function destrava() { S.criando = false; Array.prototype.forEach.call(document.querySelectorAll('#ulista .uni'), function (b) { b.disabled = false; }); }
    LV.db.allLev().then(function (ls) {
      var ex = ls.filter(function (l) { return l.situacao === 'rascunho' && l.unidade && l.unidade.id === u.id; })
        .sort(function (a, b) { return (b.atualizado_em || b.criado_em || '') < (a.atualizado_em || a.criado_em || '') ? -1 : 1; })[0];
      if (!ex) return cria(u);
      return LV.confirma({ titulo: 'Levantamento em andamento', texto: 'Já existe um levantamento em andamento desta unidade. Continuar o existente ou começar outro?',
        ok: 'Continuar o existente', cancelar: 'Começar outro', fundo: true, voltar: null }).then(function (cont) {
        if (cont === null) return destrava();   /* Voltar do aparelho: fica na lista, sem criar nada */
        if (cont) return go('/lev/' + ex.id);
        return cria(u);
      });
    }).catch(function (e) { destrava(); erroTela(e); });
  }
  /* tipo da lista de passos -> tipo da lista do formulário (spec); vazio quando não há equivalente claro */
  function tipoDoForm(t) { return t ? (LV.mapTipo(t, '', S.model.tipos) || (S.model.tipos.indexOf(t) >= 0 ? t : '')) : ''; }
  function vNaoRelacao(mun, tipo, zona) {
    var voltar = mun ? (zona ? hNovoZona(zona) : tipo ? hNovoTipo(mun, tipo) : hNovoMun(mun)) : '/novo';
    var nl = h('div', { class: 'info-card', id: 'nl' },
      h('h2', { text: 'Não estava na relação' }),
      h('label', { class: 'lbl', for: 'nl-nome', text: 'Nome da unidade' }), h('input', { id: 'nl-nome', type: 'text' }),
      h('label', { class: 'lbl', for: 'nl-tipo', text: 'Tipo' }), h('select', { id: 'nl-tipo' }, h('option', { value: '', text: 'Selecione' }), S.model.tipos.map(function (o) { return h('option', { value: o, text: o }); })),
      h('label', { class: 'lbl', for: 'nl-mun', text: 'Município' }), h('input', { id: 'nl-mun', type: 'text', value: mun || '' }),
      h('label', { class: 'lbl', for: 'nl-end', text: 'Endereço' }), h('input', { id: 'nl-end', type: 'text' }),
      h('p', { class: 'errmsg', id: 'nl-msg', role: 'alert' }),
      h('button', { class: 'btn', id: 'nl-ok', text: 'Criar levantamento', onclick: function () {
        var v = function (id) { return document.getElementById(id).value.trim(); };
        if (S.criando) return;
        if (!v('nl-nome') || !v('nl-tipo') || !v('nl-mun')) { document.getElementById('nl-msg').textContent = 'Informe nome, tipo e município.'; return; }
        S.criando = true;
        cria({ id: 'NL-' + LV.uuid().slice(0, 6).toUpperCase(), tipo: v('nl-tipo'), municipio: v('nl-mun'), nome: v('nl-nome'), endereco: v('nl-end'), horario: '', zona: zona || '', conf: '', listada: false, servicos_site: [], postos: [] });
      } }));
    render([topbar({ rotulo: 'Voltar', titulo: 'Não estava na relação', sub: mun ? mun + (zona ? ' · ' + zona : tipo ? ' · ' + tipo : '') : '', voltar: voltar }), h('main', { class: 'wrap' },
      h('p', { class: 'lead', text: 'Informe os dados da unidade para criar o levantamento.' }), nl)]);
    var st = document.getElementById('nl-tipo'), pre = tipoDoForm(tipo); if (pre) st.value = pre;
  }
  function cria(u) {
    var M = S.model, d = {};
    var auto = { unidade_id: u.listada === false ? '' : u.id, unidade_nome: u.nome, unidade_municipio: u.municipio, hoje: LV.hojeBr(), agora: LV.agoraHora(), usuario: usuarioTxt(S.perfil) };
    Object.keys(auto).forEach(function (nome) { (M.auto[nome] || []).forEach(function (k) { if (auto[nome]) d[k] = auto[nome]; }); });
    if (u.listada === false) { d.c1_10 = 'Não'; d.c1_11 = u.endereco; }
    var tipoU = LV.mapTipo(u.tipo, u.nome, M.tipos) || (u.listada === false ? u.tipo : '') || u.tipo || '';
    var l = { id: LV.uuid(), versao_instrumento: M.spec.version, versao_app: LV.APP_VERSION, unidade: u, tipo_unidade: tipoU, levantado_por: S.perfil.nome, perfil: S.perfil.perfil,
      situacao: 'rascunho', criado_em: new Date().toISOString(), dados: d, areas: {}, etapas: {}, geo: null, reaberturas: [], passo: 'e/chegada/1' };
    LV.deriva(l, [], M);
    return LV.db.putLev(l).then(function () { S.cur = l; S.fotos = []; go('/lev/' + l.id + '/e/chegada/1'); registraLocal(l.id); });
  }

  /* "Ainda não cheguei": apaga a posição e pede para registrar de novo na unidade. "Estou na unidade": a posição segue como proposta de nova localização (o cadastro não muda). */
  function respondeGeo(l, sim) {
    LV.db.getLev(l.id).then(function (x) {
      if (!x) return;
      if (sim) x.geo_proposta = 'sim'; else { x.geo = null; x.geo_proposta = ''; }
      return LV.db.putLev(x).then(function () { if (S.cur && S.cur.id === x.id) { S.cur.geo = x.geo; S.cur.geo_proposta = x.geo_proposta; } });
    }).then(function () { atualizaGeoBox(); atualizaTopo(); if (!sim) toast('Posição apagada. Registre de novo quando chegar à unidade.', 5000, true); });
  }
  function geoBox(l) {
    var g = l.geo, box = h('div', { id: 'geo-box', class: 'geo' });
    if (geoBusca[l.id]) { box.classList.add('sem'); add(box, [h('b', null, ico('pin'), 'Registrando a localização...'), h('span', { class: 'hint', text: 'Se o celular pedir permissão para usar a localização, toque em Permitir.' })]); return box; }
    if (g && typeof g.lat === 'number') {
      var av = LV.geoAvalia(l), proposta = l.geo_proposta === 'sim', dist = av.dist !== null ? 'Você está a ' + LV.fmtDistancia(av.dist) + ' do endereço cadastrado' : '';
      var margem = h('div', { class: 'hint', id: 'geo-margem', text: 'margem do GPS: ' + av.margem + ' m' });
      var links = h('div', { class: 'acoes' }, h('a', { id: 'geo-link', href: 'https://www.google.com/maps?q=' + g.lat + ',' + g.lon, target: '_blank', rel: 'noopener', text: 'Ver no mapa' }),
        h('button', { type: 'button', class: 'linkbtn', id: 'btn-geo', text: 'Registrar de novo', onclick: function () { registraLocal(l.id); } }));
      var distEl = dist ? h('div', { class: 'geo-dist', id: 'geo-dist', text: dist }) : null;
      var erroEl = geoErro[l.id] ? h('p', { class: 'errmsg', id: 'geo-erro', role: 'alert', text: geoErro[l.id] }) : null;
      if (av.estado === 'fraco') {
        box.classList.add('alerta');
        add(box, [h('b', { id: 'geo-txt' }, ico('alert'), 'Sinal de GPS fraco (margem de ' + av.margem + ' m). Registre de novo perto de uma janela ou na rua.'), erroEl, margem, links]);
      } else if (av.estado === 'dentro') {
        box.classList.add('ok');
        add(box, [h('b', { id: 'geo-txt' }, ico('check'), 'Você está na unidade'), distEl, margem, erroEl, links]);
      } else if (av.estado === 'fora' && !proposta) {
        box.classList.add('alerta');
        add(box, [h('b', { id: 'geo-txt' }, ico('alert'), 'O endereço não bate. Você está na unidade?'), distEl, margem,
          h('div', { class: 'geo-resp' },
            h('button', { type: 'button', class: 'btn sm', id: 'btn-geo-sim', text: 'Estou na unidade', onclick: function () { respondeGeo(l, true); } }),
            h('button', { type: 'button', class: 'btn sm sec', id: 'btn-geo-nao', text: 'Ainda não cheguei', onclick: function () { respondeGeo(l, false); } })), links]);
      } else if (av.estado === 'fora') {
        box.classList.add('info');
        add(box, [h('b', { id: 'geo-txt' }, ico('check'), 'Localização registrada'), distEl, margem,
          h('p', { class: 'hint geo-prop', id: 'geo-prop', text: 'Sua posição vai para a CGIS como proposta de nova localização da unidade. O cadastro só muda depois que a CGIS validar.' }), links]);
      } else if (av.estado === 'aproximada') {
        box.classList.add('info');
        add(box, [h('b', { id: 'geo-txt' }, ico('check'), 'Localização registrada'), distEl, margem,
          h('p', { class: 'hint', id: 'geo-aprox', text: 'O endereço cadastrado só tem localização aproximada. A distância serve só de referência.' }), links]);
      } else if (av.estado === 'sem_coord') {
        box.classList.add('info');
        add(box, [h('b', { id: 'geo-txt' }, ico('check'), 'Localização registrada'), margem,
          h('p', { class: 'hint', id: 'geo-semcoord', text: 'A distância até a unidade aparece quando a CGIS tiver a coordenada dela.' }), links]);
      } else {
        box.classList.add('info');
        add(box, [h('b', { id: 'geo-txt' }, ico('check'), 'Localização registrada'), margem, links]);
      }
      return box;
    }
    box.classList.add('sem');
    add(box, [h('b', { id: 'geo-txt' }, ico('pin'), 'Localização ainda não registrada'),
      geoErro[l.id] ? h('p', { class: 'errmsg', id: 'geo-erro', role: 'alert', text: geoErro[l.id] }) : h('span', { class: 'hint', text: 'Toque no botão quando estiver na unidade.' }),
      h('button', { type: 'button', class: 'btn sm', id: 'btn-geo', text: geoErro[l.id] ? 'Registrar de novo' : 'Registrar localização', onclick: function () { registraLocal(l.id); } })]);
    return box;
  }
  function atualizaGeoBox() { var el = document.getElementById('geo-box'); if (!el || !S.cur) return; el.replaceWith(geoBox(S.cur)); }

  /* ---------- perguntas ---------- */
  function curtas(ops) { return ops.length <= 4 && ops.every(function (o) { return o.length <= 14; }); }
  /* 4.2.1 (m7): em aparelho de 320 px, três opções de palavras curtas (ex.: Sim, Não, Não havia prioritário) ficam lado a lado em vez de empilhadas */
  function trioEstreito(ops) { return window.innerWidth <= 340 && ops.length === 3 && ops.every(function (o) { return o.length <= 26 && o.split(' ').every(function (w) { return w.length <= 12; }); }); }
  /* escolha única (radio) ou múltipla (caixas) em cartões grandes; lista suspensa só com mais de 6 opções.
     Respostas que são achado (campo alerta do spec) ganham a marca âmbar quando escolhidas. */
  function opcoesEl(d, val, multi) {
    var ops = LV.opcoes(d, ctxOpc()), marc = multi ? String(val || '').split('; ').filter(Boolean) : [String(val || '')];
    if (multi) marc.forEach(function (m) { if (ops.indexOf(m) < 0) ops.push(m); });
    var comp = !multi && (curtas(ops) || trioEstreito(ops)), nome = 'r-' + d.key + '-' + Math.random().toString(36).slice(2, 6);
    var cls = 'opts';
    if (comp) {
      var longo = ops.some(function (o) { return o.length > 7; });
      cls += ' compacto ' + (ops.length === 3 ? (longo && !trioEstreito(ops) ? 'cols1' : 'cols3') : (ops.length === 1 ? 'cols1' : 'cols2'));
    } else if (d.cols2) cls += ' cols2';
    var box = h('div', { class: cls, id: 'f-' + d.key, 'data-key': d.key, role: multi ? 'group' : 'radiogroup', 'aria-label': d.label });
    ops.forEach(function (o) {
      var on = marc.indexOf(o) >= 0, ds = d.opts_desc && d.opts_desc[o], al = Array.isArray(d.alerta) && d.alerta.indexOf(o) >= 0;
      var inp = h('input', { type: multi ? 'checkbox' : 'radio', value: o, 'data-mk': d.key, name: multi ? null : nome, checked: on });
      var lab = h('label', { class: 'opt' + (multi ? ' mult' : '') + (on ? ' on' : '') + (al ? ' alerta' : ''), 'data-val': o }, inp,
        comp ? null : h('span', { class: 'box', html: svgChk() }), h('span', { class: 'tx' }, o, ds ? h('span', { class: 'desc', text: ds }) : null));
      if (comp) lab.appendChild(h('span', { class: 'ck', html: svgChk() }));
      if (!multi) {
        var antes = false;
        inp.addEventListener('pointerdown', function () { antes = inp.checked; });
        inp.addEventListener('mousedown', function () { antes = inp.checked; });
        inp.addEventListener('click', function () { if (antes) { inp.checked = false; antes = false; inp.dispatchEvent(new Event('change', { bubbles: true })); } });
      }
      box.appendChild(lab);
    });
    return box;
  }
  function numEl(d, val, id) {
    var inp = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', 'data-key': d.key, id: id || 'f-' + d.key, placeholder: '-', autocomplete: 'off', 'aria-label': d.colLabel ? d.label + ', ' + d.colLabel : d.label });
    inp.value = val === undefined ? '' : val;
    return h('div', { class: 'stepper', 'data-stepper': d.key },
      h('button', { type: 'button', class: 'step-btn', 'data-step': '-1', 'data-for': d.key, 'aria-label': 'Diminuir' }, ico('minus')), inp,
      h('button', { type: 'button', class: 'step-btn', 'data-step': '1', 'data-for': d.key, 'aria-label': 'Aumentar' }, ico('plus')));
  }
  /* mês e ano: dois seletores (o valor guardado é MM/AAAA, num campo escondido que leva a chave) */
  function mesanoEl(d, val) {
    var m = /^(\d\d)\/(\d{4})$/.exec(val || ''), ano0 = new Date().getFullYear();
    var mes = h('select', { 'aria-label': (d.label || '') + ', mês', class: 'mes-sel' }, h('option', { value: '', text: 'Mês' }), MESES.map(function (n, i) { return h('option', { value: p2(i + 1), text: n }); }));
    var ano = h('select', { 'aria-label': (d.label || '') + ', ano', class: 'ano-sel' }, h('option', { value: '', text: 'Ano' }), [0, 1, 2, 3, 4].map(function (k) { return h('option', { value: String(ano0 - k), text: String(ano0 - k) }); }));
    if (m) { mes.value = m[1]; if (!ano.querySelector('option[value="' + m[2] + '"]')) ano.appendChild(h('option', { value: m[2], text: m[2] })); ano.value = m[2]; }
    var hid = h('input', { type: 'hidden', 'data-key': d.key, id: 'f-' + d.key, value: val || '' });
    function muda() { hid.value = mes.value && ano.value ? mes.value + '/' + ano.value : ''; hid.dispatchEvent(new Event('input', { bubbles: true })); }
    mes.addEventListener('change', muda); ano.addEventListener('change', muda);
    return h('div', { class: 'mesano', 'data-mesano': d.key }, mes, ano, hid);
  }
  function inputFor(d, val) {
    val = val === undefined ? '' : val;
    var a = { 'data-key': d.key, id: 'f-' + d.key }, el;
    if (d.kind === 'sel') {
      var ops = LV.opcoes(d, ctxOpc());
      if (ops.length <= 6 && !(val && ops.indexOf(val) < 0)) return opcoesEl(d, val, false);
      el = h('select', a, h('option', { value: '', text: 'Selecione' }), ops.map(function (o) { return h('option', { value: o, text: o }); }));
      if (val && ops.indexOf(val) < 0) el.appendChild(h('option', { value: val, text: val }));
      el.value = val; return el;
    }
    if (d.kind === 'multi') return opcoesEl(d, val, true);
    if (d.kind === 'num') return numEl(d, val);
    if (d.kind === 'mesano') return mesanoEl(d, val);
    if (d.kind === 'long') { el = h('textarea', a); el.value = val; el.rows = 2; return el; }
    if (d.kind === 'date') { el = h('input', Object.assign({ type: 'date' }, a)); el.value = LV.brToIso(val); return el; }
    if (d.kind === 'time') { el = h('input', Object.assign({ type: 'time' }, a)); el.value = val; return el; }
    el = h('input', Object.assign({ type: 'text', autocomplete: 'off' }, a)); el.value = val; return el;
  }
  /* data e hora já mostram o valor no próprio campo: nada de linha "Registrado" por baixo */
  function txtCalc(d, store) {
    var v = store && store[d.key];
    return v === undefined || v === '' ? 'sem resposta' : v;
  }
  /* sinalização: toda pergunta é obrigatória, salvo as marcadas "(opcional)". Vale a mesma regra da validação (obrig no spec, mais os campos fixos da chegada) */
  var FIXAS = ['c1_02', 'c1_18', 'c1_19', 'c1_20', 'c1_23'];
  function opcionalD(d) { return !d.obrig && !d.cgis && !d.calc && !d.auto && FIXAS.indexOf(d.key) < 0 && d.kind !== 'foto'; }
  function tagOpc() { return h('span', { class: 'opc-tag', text: '(opcional)' }); }
  /* uma pergunta completa: título, dica sempre visível, campo (a régua Bom/Regular/Ruim fica uma vez no alto da tela) */
  function pergunta(d, store, areaId) {
    var val = store[d.key], q = h('div', { class: 'q', 'data-fk': d.key });
    var campo = inputFor(d, val), rot = campo.tagName === 'DIV' && !campo.classList.contains('stepper') && !campo.classList.contains('mesano');
    var unico = d.code === '1.30';
    var lab = h(rot ? 'div' : 'label', { class: 'q-label' + (unico ? ' sr' : ''), for: rot || campo.classList.contains('stepper') || campo.classList.contains('mesano') ? null : campo.id }, d.label, opcionalD(d) && !unico ? tagOpc() : null);
    if (campo.classList.contains('stepper')) lab.setAttribute('for', 'f-' + d.key);
    var dica = d.hint;
    if (d.code === '1.10' && S.cur && S.cur.unidade) {
      dica = S.cur.unidade.listada === false ? 'Esta unidade não estava na relação, então não há endereço de cadastro. Confira o endereço que você informou ao criar o levantamento.'
        : 'Cadastro: ' + (S.cur.unidade.endereco || 'sem endereço') + '. Se a unidade ficou noutro lugar, responda Não.';
    }
    add(q, [lab, dica ? h('div', { class: 'q-hint', text: LV.clean(dica) }) : null]);
    if (d.kind === 'time' && !d.sem_agora) q.appendChild(h('div', { class: 'timebox' }, campo, h('button', { type: 'button', class: 'now', 'data-now': d.key, text: 'Agora' })));
    else q.appendChild(campo);
    if (d.foto_em) q.appendChild(atalhoFoto(d, store));
    if (d.when) { q.setAttribute('data-when', d.key); if (!LV.visivel(d, store)) q.hidden = true; }
    return q;
  }
  /* uma linha de contagem (grade): equipamentos, pessoas, serviços, pedidos */
  function linhaGrade(r, store, it) {
    var box = h('div', { class: 'gr', 'data-row': r.code }), dc = r.cells.filter(function (d) { return d.calc === 'dif'; })[0];
    if (dc) box.setAttribute('data-dif', dc.key);
    var ent = r.cells.filter(function (d) { return !d.calc; }), calc = r.cells.filter(function (d) { return d.calc; });
    var totEl = calc.length ? h('div', { class: 'gtotal' }, calc.map(function (d) {
      return h('span', null, (d.colLabel || 'Total') + ': ', h('b', { class: 'num', 'data-calc': d.key, id: 'f-' + d.key, text: txtCalc(d, store) }));
    })) : null;
    /* o total calculado (ex.: Funcionando) fica na linha do título: uma linha a menos por item */
    add(box, [h('div', { class: 'gr-head' }, h('div', { class: 'gr-ttl' }, r.label, !r.obrig && !r.soma_de && !r.cgis && !it.sel ? tagOpc() : null), totEl), r.hint ? h('div', { class: 'gr-hint', text: LV.clean(r.hint) }) : null]);
    var cel = h('div', { class: 'gcells' + (ent.length === 1 ? ' um' : '') });
    ent.forEach(function (d) {
      var larga = d.kind === 'sel' || d.kind === 'txt' || d.kind === 'text' || d.kind === 'long' || d.kind === 'mesano';
      var c = h('div', { class: 'cel' + (larga && ent.length > 1 && it.cols.length > 2 ? ' larga' : '') + (it.sel ? ' larga' : ''), 'data-fk': d.key });
      var campo = inputFor(d, store[d.key]), semFor = campo.classList && campo.classList.contains('mesano');
      add(c, [ent.length > 1 || d.kind !== 'num' ? h(semFor ? 'div' : 'label', { class: 'cel-lab', for: semFor ? null : (campo.classList && campo.classList.contains('stepper') ? 'f-' + d.key : (campo.id || null)), text: d.colLabel }) : null, campo]);
      if (d.when) { c.setAttribute('data-when', d.key); if (!LV.visivel(d, store)) c.hidden = true; }
      cel.appendChild(c);
    });
    if (ent.length) box.appendChild(cel);
    if (dc) pintaDefeitoLinha(box, store, dc);
    return box;
  }

  /* ---------- relações entre contagens: aviso âmbar na hora (não impede) ---------- */
  function numOuNull(v) { return /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? +String(v).trim() : null; }
  LV.relacoes = function (l, model) {
    var out = [];
    LV.areasMarcadas(l, model).forEach(function (id) {
      var A = (l.areas && l.areas[id] && l.areas[id].dados) || {}, nome = LV.areaNome(model, id);
      model.parts.forEach(function (pt) {
        pt.items.forEach(function (it) {
          if (it.type !== 'grid') return;
          it.rows.forEach(function (r) {
            if (r.soma_de || !LV.naArea(r, id, l)) return;
            var pr = null, at = null;
            r.cells.forEach(function (d) { if (d.colLabel === 'Presentes') pr = d; if (d.colLabel === 'Atendendo') at = d; });
            if (!pr || !at) return;
            var vp = numOuNull(A[pr.key]), va = numOuNull(A[at.key]);
            if (vp !== null && va !== null && va > vp) out.push({ areaId: id, key: at.key, bloqueia: nome + ', "' + r.label + '": atendendo (' + va + ') é maior que presentes (' + vp + '). Corrija um dos dois números.',
              curta: 'Atendendo (' + va + ') não pode passar de Presentes (' + vp + '). Corrija um dos dois números para concluir.', longa: nome + ', "' + r.label + '": atendendo em número maior que presentes.' });
          });
        });
      });
      var c6 = numOuNull(A.c6_06), c3 = numOuNull(A.c3_01_c1), em = numOuNull(A.c6_04), de = numOuNull(A.c6_02);
      if (c6 !== null && c3 !== null && c6 > c3) out.push({ areaId: id, key: 'c6_06', curta: 'Guichês atendendo não pode passar do total de guichês (' + c3 + ').', longa: nome + ': guichês atendendo em número maior que o total de guichês.' });
      if (em !== null && de !== null && em > de) out.push({ areaId: id, key: 'c6_04', curta: 'Pessoas em pé não pode passar de pessoas esperando dentro (' + de + ').', longa: nome + ': pessoas em pé em número maior que as esperando dentro.' });
    });
    return out;
  };
  /* contagens acima de 500 que ninguém confirmou */
  LV.acima500 = function (l, model) {
    var out = [], D = l.dados || {}, C = l.conf500 || {};
    function ver(S, campos, pref, areaId) {
      Object.keys(campos).forEach(function (k) {
        var d = campos[k]; if (d.kind !== 'num' || d.calc || d.cgis) return;
        var n = numOuNull(S[k]); if (n === null || n <= 500) return;
        if (areaId && !LV.naArea(d, areaId, l)) return;
        if (C[pref + k] === String(S[k]).trim()) return;
        var lc = LV.localDe(model, d, areaId);
        out.push({ etapa: lc.etapa, n: lc.n, key: k, msg: (areaId ? LV.areaNome(model, areaId) + ', ' : '') + (d.label + (d.colLabel ? ' (' + d.colLabel + ')' : '')) + ': valor ' + n + ' sem confirmação.' });
      });
    }
    ver(D, model.fields, '', null);
    LV.areasMarcadas(l, model).forEach(function (id) { ver((l.areas && l.areas[id] && l.areas[id].dados) || {}, model.afields, id + ':', id); });
    return out;
  };
  /* Total e Com defeito: "com defeito" maior que o total (ou sem total) mostra o erro na hora, na própria linha */
  function pintaDefeitoLinha(box, store, dc) {
    var msg = LV.erroDefeito(store, dc), cel = box.querySelector('[data-fk="' + dc.difMenos + '"]'), ant = box.querySelector('.dif-err');
    if (!cel) return;
    var stp = cel.querySelector('.stepper');
    if (!msg) { if (ant) ant.remove(); if (stp) stp.classList.remove('err'); return; }
    if (stp) stp.classList.add('err');
    if (ant) { if (ant.textContent !== msg) ant.textContent = msg; return; }
    box.appendChild(h('div', { class: 'errmsg dif-err', role: 'alert', text: msg }));
  }
  function pintaDefeito(cont, store, defDe) {
    Array.prototype.forEach.call(cont.querySelectorAll('[data-dif]'), function (box) {
      var dc = defDe(box.getAttribute('data-dif')); if (dc) pintaDefeitoLinha(box, store, dc);
    });
  }
  function pintaRelacoes(cont) {
    Array.prototype.forEach.call(cont.querySelectorAll('.avis-auto'), function (x) { x.remove(); });
    if (!S.vista || !S.vista.areaId) return;
    LV.relacoes(S.cur, S.model).filter(function (r) { return r.areaId === S.vista.areaId; }).forEach(function (r) {
      var alvo = cont.querySelector('[data-fk="' + r.key + '"]'); if (!alvo) return;
      alvo.appendChild(h('div', { class: 'avis avis-auto', role: 'status' }, ico('alert', 'sm'), h('span', { text: r.curta })));
    });
  }
  /* acima de 500: pergunta na própria tela "Confirma 600?" (nada de diálogo nativo) */
  function pintaConf500(cont) {
    var areaId = (S.vista && S.vista.areaId) || '';
    Array.prototype.forEach.call(cont.querySelectorAll('input[data-key]'), function (inp) {
      if (inp.getAttribute('inputmode') !== 'numeric') return;
      var fld = inp.closest('.cel, .q'); if (!fld) return;
      var ant = fld.querySelector('.conf500'), v = inp.value.trim(), n = /^\d+$/.test(v) ? +v : 0;
      var id = (areaId ? areaId + ':' : '') + inp.getAttribute('data-key');
      if (n > 500 && (S.cur.conf500 || {})[id] !== v) {
        if (ant && ant.getAttribute('data-v') === v) return;
        if (ant) ant.remove();
        var bx = h('div', { class: 'avis conf500', role: 'alert', 'data-v': v }, h('span', { class: 't', text: 'Confirma ' + v + '?' }),
          h('span', { class: 'bts' },
            h('button', { type: 'button', class: 'btn sm', 'data-conf': 'sim', text: 'Sim, é ' + v, onclick: function () { (S.cur.conf500 = S.cur.conf500 || {})[id] = v; bx.remove(); mark(); } }),
            h('button', { type: 'button', class: 'btn sm sec', 'data-conf': 'corrigir', text: 'Corrigir', onclick: function () { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); try { inp.focus(); } catch (e) {} } })));
        fld.appendChild(bx);
      } else if (ant) ant.remove();
    });
  }

  /* ---------- ligação dos campos: grava, valida, mostra e esconde no lugar ---------- */
  function ligaCampos(cont, getStore, onchange, guarda) {
    function defDe(key) { return (cont._defs && cont._defs[key]) || S.model.fields[key]; }
    function pintaOpcoes(grupo) {
      Array.prototype.forEach.call(grupo.querySelectorAll('.opt'), function (lb) { lb.classList.toggle('on', lb.querySelector('input').checked); });
    }
    function aplica(el, semGuarda) {
      var key = el.getAttribute('data-key') || el.getAttribute('data-mk'); if (!key) return;
      var d = defDe(key), kind = d ? d.kind : 'text', v = el.value, grupo = null;
      if (el.type === 'checkbox' || el.type === 'radio') {
        grupo = el.closest('[data-key]');
        v = Array.prototype.filter.call(grupo.querySelectorAll('input'), function (c) { return c.checked; }).map(function (c) { return c.value; }).join('; ');
      }
      if (kind === 'date') v = LV.isoToBr(v);
      if (kind === 'num') { var lim = el.value.replace(/\D/g, ''); if (lim !== el.value) el.value = lim; v = lim; }
      if (guarda && grupo && !semGuarda) {
        var g = guarda(key, v);
        if (g && typeof g.then === 'function') {   /* pergunta na folha própria: volta a marca já e só vale se a pessoa confirmar */
          el.checked = !el.checked; pintaOpcoes(grupo);
          g.then(function (ok) { if (ok) { el.checked = !el.checked; aplica(el, true); } });
          return;
        }
        if (g === false) { el.checked = !el.checked; pintaOpcoes(grupo); return; }
      }
      if (grupo) pintaOpcoes(grupo);
      var st = getStore(v !== ''); if (st) st[key] = v;
      var bad = !LV.valid(kind, v), alvo = el.closest('.stepper') || el; alvo.classList.toggle('err', bad);
      var fld = el.closest('.q, .cel'), em = fld && fld.querySelector('.errmsg');
      if (bad) { if (!em && fld) fld.appendChild(h('div', { class: 'errmsg', text: 'Formato inválido: ' + LV.fmtMsg[kind] })); } else if (em) em.remove();
      if ((kind === 'text' || kind === 'long') && LV.pareceDadoPessoal(v)) toast('Atenção: parece CPF ou placa. Não registre dado de quem é atendido.', 6000);
      if (onchange) onchange(key, v);
      LV.deriva(S.cur, S.fotos, S.model);
      sincroniza(cont, getStore(false) || {}, defDe);
      pintaDefeito(cont, getStore(false) || {}, defDe); pintaRelacoes(cont); pintaConf500(cont);
      atualizaTopo(); mark();
    }
    cont.addEventListener('input', function (e) { if (e.target.matches('input,textarea') && e.target.type !== 'checkbox' && e.target.type !== 'radio') aplica(e.target); });
    cont.addEventListener('change', function (e) { if (e.target.matches('select,input,textarea') && !e.target.closest('.mesano') && e.target.type !== 'hidden') aplica(e.target); });
    cont.addEventListener('focusout', function (e) {
      var el = e.target, key = el.getAttribute && el.getAttribute('data-key'), d = key && defDe(key);
      if (!d || d.kind !== 'num' || el.tagName !== 'INPUT') return;
      var nv = LV.semZeroEsq(el.value);
      if (nv !== el.value && /^\d+$/.test(nv)) { el.value = nv; aplica(el); }
    });
    cont.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-now],[data-step]'); if (!b) return;
      if (b.hasAttribute('data-now')) { var el = cont.querySelector('[data-key="' + b.getAttribute('data-now') + '"]'); el.value = LV.agoraHora(); aplica(el); return; }
      var inp = cont.querySelector('input[data-key="' + b.getAttribute('data-for') + '"]');
      var n = (parseInt(inp.value, 10) || 0) + (+b.getAttribute('data-step'));
      inp.value = String(Math.min(9999, Math.max(0, n))); aplica(inp);
    });
    cont._sync = function () { sincroniza(cont, getStore(false) || {}, defDe); };
  }
  function sincroniza(cont, store, defDe) {
    Array.prototype.forEach.call(cont.querySelectorAll('[data-when]'), function (el) {
      var d = defDe(el.getAttribute('data-when')); if (!d) return;
      var vis = LV.visivel(d, store);
      if (el.hidden === vis) {
        el.hidden = !vis;
        if (!vis) {
          Array.prototype.forEach.call(el.querySelectorAll('input,select,textarea'), function (i) { if (i.type === 'checkbox' || i.type === 'radio') i.checked = false; else i.value = ''; i.classList.remove('err'); });
          Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (x) { x.classList.remove('on'); });
          Array.prototype.forEach.call(el.querySelectorAll('.errmsg'), function (x) { x.remove(); });
          Array.prototype.forEach.call(el.querySelectorAll('.fmtshow'), function (x) { x.textContent = x.getAttribute('data-ph'); });
        }
      }
    });
    Array.prototype.forEach.call(cont.querySelectorAll('[data-atalho]'), function (el) {
      var d = defDe(el.getAttribute('data-atalho')); if (!d) return;
      el.hidden = (d.foto_quando || []).indexOf(String(store[d.key] === undefined ? '' : store[d.key])) < 0;
    });
    Array.prototype.forEach.call(cont.querySelectorAll('[data-calc]'), function (el) {
      var d = defDe(el.getAttribute('data-calc')); if (!d || d.kind === 'foto') return;
      el.textContent = txtCalc(d, store);
    });
  }
  function aoMudarApc(body, getStore) {
    return function (key, v) {
      var ak = S.model.apc[key] || (S.model.apc[key]), st = getStore(false);
      if (ak && v !== '' && st && !st[ak]) {
        var hora = LV.agoraHora(); st[ak] = hora;
        var inp = body.querySelector('[data-key="' + ak + '"]'); if (inp) inp.value = hora;
        var fb = body.querySelector('.fmtshow[data-for="' + ak + '"]'); if (fb) fb.textContent = 'Registrado: ' + hora;
      }
    };
  }
  /* desmarcar uma diretoria pede confirmação e apaga os dados dela */
  /* desmarcar uma diretoria pede confirmação (folha própria) e apaga os dados dela */
  function guardaAreas(key, v) {
    if (key === 'c1_14') {
      /* unidade sem funcionamento não tem diretorias: o que já foi preenchido nelas seria perdido */
      var L = S.cur, tem = L.areas && Object.keys(L.areas).some(function (id) { return Object.keys(L.areas[id].dados || {}).length; });
      if (v !== 'Sem funcionamento' || !tem) return true;
      return LV.confirma({ titulo: 'Apagar os dados das diretorias?', texto: 'Unidade sem funcionamento não tem diretorias. Os dados já preenchidos nelas serão apagados. Deseja continuar?', ok: 'Apagar', perigo: true }).then(function (ok) { if (ok) L.areas = {}; return ok; });
    }
    if (key !== 'c1_30') return true;
    var M = S.model, l = S.cur, antes = LV.areasMarcadas(l, M);
    var marc = v.split('; ').filter(Boolean);
    var depois = M.areas.filter(function (a) { return marc.indexOf(a.nome) >= 0; }).map(function (a) { return a.id; });
    var tiradas = antes.filter(function (id) { return depois.indexOf(id) < 0; });
    if (!tiradas.length) return true;
    var nomes = tiradas.map(function (id) { return LV.areaNome(M, id); }).join(', ');
    function apaga() { tiradas.forEach(function (id) { if (l.areas) delete l.areas[id]; }); }
    if (!(l.areas && tiradas.some(function (id) { return l.areas[id]; }))) { apaga(); return true; }
    return LV.confirma({ titulo: 'Apagar os dados de ' + nomes + '?', texto: 'Os dados de ' + nomes + ' serão apagados. Deseja continuar?', ok: 'Apagar', perigo: true }).then(function (ok) { if (ok) apaga(); return ok; });
  }

  /* ---------- uma tela: título, orientação, perguntas ---------- */
  /* cadastro: o supervisor vê nome, endereço e horário; o resto fica em "Ver cadastro completo" */
  function infoUnidade(u) {
    function lista(pares) {
      var dl = h('dl', { class: 'kv' });
      pares.forEach(function (x) { if (x[1]) { dl.appendChild(h('dt', { text: x[0] })); dl.appendChild(h('dd', { text: LV.clean(x[1]) })); } });
      return dl;
    }
    var pares = [['Nome', u.nome], ['Endereço', u.endereco], ['Horário', u.horario], ['Tipo', u.tipo], ['Município', u.municipio]];
    if (u.servicos_site && u.servicos_site.length) pares.push(['Serviços no site', u.servicos_site.join(', ')]);
    if (u.servicos_contrato && u.servicos_contrato.length) pares.push(['Serviços no contrato', [].concat(u.servicos_contrato).join(', ')]);
    return h('details', { class: 'disc', id: 'cadastro' }, h('summary', { text: 'Ver o cadastro da unidade' }), h('div', { class: 'corpo' }, lista(pares)));
  }
  function temDadosLinha(r, store) { return r.cells.some(function (c) { var v = store[c.key]; return v !== undefined && v !== ''; }); }
  /* "Copiar de <área>": copia as respostas da diretoria concluída por último (elas abrem em qualquer ordem).
     Só o que se repete de verdade (horário dos prestadores). Nunca copia contagem física (pessoas, supervisores, equipamentos). */
  function areaAnterior(areaId) {
    var l = S.cur, ord = LV.areasMarcadas(l, S.model).filter(function (id) { return id !== areaId && LV.areaConcluida(l, id); });
    ord.sort(function (a, b) { return l.areas[a].concluida_em < l.areas[b].concluida_em ? -1 : 1; });
    return ord.length ? ord[ord.length - 1] : null;
  }
  function chavesCopia(it) {
    var ks = [];
    if (it.type === 'fields') it.rows.forEach(function (d) { if (!d.cgis && !d.calc && d.kind !== 'foto' && d.kind !== 'fotos' && d.kind !== 'num') ks.push(d.key); });
    return ks;
  }
  function recarregaTela() { var y = window.scrollY; return save().then(function () { vEtapa(S.vista.id, S.vista.n); window.scrollTo(0, y); }); }
  function botaoCopiar(it, areaId) {
    var ant = areaAnterior(areaId); if (!ant) return null;
    var src = (S.cur.areas[ant] && S.cur.areas[ant].dados) || {};
    if (it.type === 'grid') return botaoCompartilhado(it, areaId, ant);
    var ks = chavesCopia(it).filter(function (k) { var d = S.model.afields[k]; return d && LV.naArea(d, areaId, S.cur) && LV.naArea(d, ant, S.cur) && preenchido(src[k]); });
    if (!ks.length) return null;
    var nome = LV.areaCurto(S.model, ant);
    return h('div', { class: 'copiar-box' },
      h('button', { type: 'button', class: 'btn sec', id: 'btn-copiar-' + it.rows[0].code.replace('.', '_'), 'data-copiar': ant, onclick: function () {
        var dst0 = LV.areaDados(S.cur, areaId, true), digitado = ks.some(function (k) { return preenchido(dst0[k]); });
        LV.confirma({ titulo: 'Copiar de ' + nome + '?', texto: (digitado ? 'Esta parte já tem respostas digitadas. Copiar troca todas pelas de ' + nome + '. ' : 'As respostas desta parte serão copiadas de ' + nome + '. ') + 'Depois você pode alterar o que for diferente.', ok: 'Copiar' }).then(function (ok) {
          if (!ok) return;
          var dst = LV.areaDados(S.cur, areaId, true);
          ks.forEach(function (k) { dst[k] = src[k]; });
          LV.deriva(S.cur, S.fotos, S.model);
          recarregaTela().then(function () { toast('Respostas copiadas de ' + nome + '. Confira e altere o que for diferente.', 4500, true); });
        });
      } }, ico('file'), 'Copiar de ' + nome),
      h('p', { class: 'hint', text: 'Copia o que se repete, como o horário dos prestadores. Números não são copiados.' }));
  }
  /* Equipamento compartilhado: o equipamento é o mesmo da diretoria anterior, então aqui fica 0 em todas as linhas (não conta de novo) */
  var FRASE_COMPART = 'Equipamentos de apoio compartilhados com ';
  function botaoCompartilhado(it, areaId, ant) {
    var nome = LV.areaCurto(S.model, ant), l = S.cur, marcado = !!(l.compart && l.compart[areaId] === ant), frase = FRASE_COMPART + nome;
    var ks = [];
    it.rows.forEach(function (r) { if (!LV.naArea(r, areaId, l)) return; r.cells.forEach(function (d) { if (!d.calc) ks.push(d.key); }); });
    if (!ks.length) return null;
    /* o registro fica no campo de observações dos equipamentos (3.27, que já existe na tela e no envio), não em chave nova */
    var OBS = 'c3_27', obsOk = !!S.model.afields[OBS] && LV.naArea(S.model.afields[OBS], areaId, l);
    function poeFrase(dst) { if (!obsOk) return; var v = String(dst[OBS] || ''); if (v.indexOf(frase) >= 0) return; dst[OBS] = v.trim() ? v.replace(/\s+$/, '') + '\n' + frase : frase; }
    function aplica() {
      var dst = LV.areaDados(l, areaId, true), antes = {}, antesFlag = l.compart ? l.compart[areaId] : undefined, antesObs = dst[OBS];
      ks.forEach(function (k) { antes[k] = dst[k]; dst[k] = '0'; });
      poeFrase(dst);
      (l.compart = l.compart || {})[areaId] = ant;
      LV.deriva(l, S.fotos, S.model);
      recarregaTela().then(function () {
        toastDesfazer('Marcado como compartilhado com ' + nome + ': 0 em todas as linhas.', function () {
          var d2 = LV.areaDados(l, areaId, true);
          ks.forEach(function (k) { if (antes[k] === undefined) delete d2[k]; else d2[k] = antes[k]; });
          if (obsOk) { if (antesObs === undefined) delete d2[OBS]; else d2[OBS] = antesObs; }
          if (antesFlag === undefined) delete l.compart[areaId]; else l.compart[areaId] = antesFlag;
          LV.deriva(l, S.fotos, S.model);
          recarregaTela().then(function () { toast('Desfeito.', 2500, true); });
        }, 9000);
      });
    }
    /* segundo toque: desmarca (com confirmação), tira só a frase que o app inseriu em 3.27 e deixa os números como estão */
    function desmarca() {
      LV.confirma({ titulo: 'Desmarcar como compartilhado?', texto: 'A anotação "' + frase + '" sai das observações. Os números desta parte ficam como estão.', ok: 'Desmarcar' }).then(function (ok) {
        if (!ok) return;
        var dst = LV.areaDados(l, areaId, true);
        if (obsOk && dst[OBS] !== undefined) {
          var rest = String(dst[OBS]).split('\n').filter(function (ln) { return ln.trim() !== frase; }).join('\n').split(frase).join('').replace(/^\s+|\s+$/g, '');
          if (rest) dst[OBS] = rest; else delete dst[OBS];
        }
        if (l.compart) delete l.compart[areaId];
        LV.deriva(l, S.fotos, S.model);
        recarregaTela().then(function () { toast('Desmarcado. Os números continuam como estavam.', 3500, true); });
      });
    }
    /* a marca e a dica acompanham os números: com 0 em tudo vale "Marcado"; se alguém digitar por cima, a dica avisa em vez de sumir */
    function textoDica() {
      var dstAtual = (l.areas && l.areas[areaId] && l.areas[areaId].dados) || {}, comNumero = ks.some(function (k) { return preenchido(dstAtual[k]) && String(dstAtual[k]).trim() !== '0'; });
      if (!(l.compart && l.compart[areaId] === ant)) return 'Use se são os mesmos equipamentos de ' + nome + '. Marca 0 nas linhas e anota nas observações.';
      return (comNumero ? 'Marcado como compartilhado com ' + nome + ', mas há números acima de 0 aqui. Confira.'
        : 'Contados em ' + nome + '; aqui ficam com 0. Anotado nas observações.') + ' Toque de novo para desmarcar.';
    }
    var dicaEl = h('p', { class: 'hint', id: 'compart-dica', text: textoDica() });
    dicaEl._atualiza = function () { dicaEl.textContent = textoDica(); };
    return h('div', { class: 'copiar-box' + (marcado ? ' marcado' : '') },
      h('button', { type: 'button', class: 'btn sec', id: 'btn-compartilhado-' + it.rows[0].code.replace('.', '_'), 'data-compartilhado': ant, 'aria-pressed': marcado ? 'true' : 'false', onclick: function () {
        if (marcado) return desmarca();
        var dst = LV.areaDados(l, areaId, true), digitado = ks.some(function (k) { return preenchido(dst[k]) && String(dst[k]).trim() !== '0'; });
        if (!digitado) return aplica();
        LV.confirma({ titulo: 'Marcar como compartilhado?', texto: 'Esta parte já tem números digitados. Marcar como compartilhado com ' + nome + ' troca todos por 0. Dá para desfazer logo em seguida.', ok: 'Trocar por 0' }).then(function (ok) { if (ok) aplica(); });
      } }, ico(marcado ? 'check' : 'file'), marcado ? 'Compartilhado com ' + nome : 'Compartilhado com ' + nome + ' (não contar de novo)'),
      dicaEl);
  }
  function corpoItens(items, store, areaId, body, regua) {
    var l = S.cur;
    items.forEach(function (it) {
      if (it.type === 'static' || it.type === 'paras') return;
      var visiveis = it.type === 'fields' ? it.rows.filter(function (d) { return !d.cgis && d.calc !== 'just_fotos' && (!areaId || LV.naArea(d, areaId, l)) && (d.kind !== 'foto' || LV.visivel(d, store)); }) : it.rows.filter(function (r) { return !r.cgis && (!areaId || LV.naArea(r, areaId, l)); });
      if (!visiveis.length) return;
      var alvo = body;
      if (it.recolhido) { alvo = h('div', { class: 'corpo' }); body.appendChild(h('details', { class: 'disc', id: 'disc-' + visiveis[0].key }, h('summary', { text: it.subtitle || 'Dados do aplicativo' }), it.nota ? h('p', { class: 'sec-nota', text: LV.clean(it.nota) }) : null, alvo)); }
      else { if (it.subtitle) body.appendChild(h('h2', { class: 'sec-title', text: it.subtitle })); if (it.nota) body.appendChild(h('p', { class: 'sec-nota', text: LV.clean(deArea(it.nota, areaId)) })); }
      if (it.copiar && areaId) { var bcp = botaoCopiar(it, areaId); if (bcp) alvo.appendChild(bcp); }
      if (it.type === 'fields') {
        var poe = function (pai) {
          return function (d) {
            if (d.kind === 'foto' || d.kind === 'fotos') return pai.appendChild(n9linha(d));
            var q = pergunta(d, store, areaId);
            /* a régua Bom, Regular e Ruim vem uma vez por tela, logo sob a primeira pergunta de escala (assim não empurra a pergunta para baixo) */
            if (regua && d.escala && !regua.parentNode) { var cp = q.querySelector('.opts, select'); if (cp) q.insertBefore(regua, cp); }
            pai.appendChild(q);
          };
        };
        var mais = it.mais;
        (mais ? visiveis.slice(0, mais.a_partir) : visiveis).forEach(poe(alvo));
        if (mais) {
          /* problemas seguintes: só aparecem com "Adicionar outro problema" (ou se já têm resposta) */
          var resto = visiveis.slice(mais.a_partir), blocos = [];
          for (var ci = 0; ci < resto.length; ci += mais.passo) {
            var rs = resto.slice(ci, ci + mais.passo), w = h('div', { class: 'mais-bloco' });
            rs.forEach(poe(w)); w._chave = rs[0].key; w.hidden = !rs.some(function (d) { return preenchido(store[d.key]); });
            blocos.push(w); alvo.appendChild(w);
          }
          var bmais = h('button', { type: 'button', class: 'btn sec', id: 'btn-mais', onclick: function () {
            var nx = blocos.filter(function (w) { return w.hidden; })[0]; if (!nx) return;
            nx.hidden = false; bmais.hidden = !blocos.some(function (w) { return w.hidden; });
            foca(nx._chave);
          } }, ico('plus'), mais.texto);
          bmais.hidden = !blocos.some(function (w) { return w.hidden; });
          alvo.appendChild(bmais);
        }
      }
      else {
        var caixas = visiveis.map(function (r) { return linhaGrade(r, store, it); }), resto = [], ad = null;
        if (it.adicionar) {
          caixas.forEach(function (bx, i) { if (i > 0 && !temDadosLinha(visiveis[i], store)) { bx.hidden = true; resto.push(bx); } });
          ad = h('button', { type: 'button', class: 'btn sec', id: 'btn-add-linha', onclick: function () {
            var nx = resto.shift(); if (nx) { nx.hidden = false; try { nx.scrollIntoView({ block: 'center' }); } catch (e) {} }
            if (!resto.length) ad.hidden = true;
          } }, ico('plus'), it.adicionar);
          if (!resto.length) ad.hidden = true;
        }
        caixas.forEach(function (bx) { alvo.appendChild(bx); });
        if (ad) alvo.appendChild(ad);
      }
    });
  }
  /* "{area}" nos textos do formulário vira o nome da diretoria, sem a sigla entre parênteses (ex.: "Habilitação") */
  function deArea(txt, areaId) { return areaId ? String(txt).replace(/\{area\}/g, LV.areaNome(S.model, areaId).replace(/\s*\([^)]*\)\s*$/, '')) : txt; }
  function leadTxt(b) { return b.lead ? LV.clean(typeof b.lead === 'string' ? b.lead : b.lead.join(' ')) : ''; }
  /* a régua Bom, Regular e Ruim aparece uma vez por tela, num quadro no alto */
  function reguaEl(b) {
    var tem = false, inex = false;
    b.items.forEach(function (it) { if (it.type === 'fields') it.rows.forEach(function (d) { if (d.escala) { tem = true; if (d.escala === 'brri') inex = true; } }); });
    if (!tem) return null;
    var box = h('div', { class: 'regua', id: 'regua' });
    [['Bom', 'sem defeito à vista'], ['Regular', 'defeito que não impede o uso'], ['Ruim', 'precisa de conserto ou obra']].concat(inex ? [['Inexistente', 'não há']] : []).forEach(function (x, i) {
      box.appendChild(h('span', { class: 'rg' }, h('b', { text: x[0] }), ': ' + x[1] + (i < (inex ? 3 : 2) ? '. ' : '.')));
    });
    return box;
  }
  /* linhas que SAT ou CIRETRAN não repetem porque a diretoria marcada já as contou: nomes das diretorias, para o aviso na tela */
  function coberturaNaTela(b, et) {
    if (et.tipo !== 'dir') return [];
    var m = LV.areasMarcadas(S.cur, S.model), achou = {};
    b.items.forEach(function (it) {
      (it.rows || []).forEach(function (r) {
        if (!r.cobre || (r.areas && r.areas.indexOf(et.areaId) < 0) || LV.naArea(r, et.areaId, S.cur)) return;
        r.cobre.forEach(function (c) { if (m.indexOf(c) >= 0) achou[c] = true; });
      });
    });
    return Object.keys(achou).map(function (id) { return LV.areaCurto(S.model, id); });
  }
  function juntaNomes(lista) { return lista.length > 1 ? lista.slice(0, -1).join(', ') + ' e ' + lista[lista.length - 1] : (lista[0] || ''); }

  /* ---------- topo: linha de etapa, barra fina e uma linha de situação da tela ---------- */
  function posicao() {
    var v = S.vista, tr = S.cur ? trilha() : [], i = -1;
    if (!v) return null;
    tr.forEach(function (e, k) { if (e.id === v.id) i = k; });
    if (i < 0) return null;
    var tot = totalEtapas();
    return { i: i, total: tot, et: tr[i], pct: Math.round(100 * (i + (v.n - 1) / (v.telas || 1)) / tot) };
  }
  /* Antes de marcar o que funciona na unidade (1.30) a trilha ainda não tem as diretorias: o total é uma estimativa pelo tipo da unidade
     (CIRETRAN 2 diretorias, Rio Poupa Tempo 3, os demais 1), ajustada na hora em que a pessoa marca 1.30 ou Sem funcionamento. */
  var DIRS_ESTIMADAS = { 'CIRETRAN': 2, 'Rio Poupa Tempo': 3 };
  function totalEtapas() {
    var l = S.cur, n = trilha().length;
    if (!l || l.dados.c1_30 || l.dados.c1_14 === 'Sem funcionamento') return n;
    return n + (DIRS_ESTIMADAS[l.tipo_unidade] || 1);
  }
  function subTxt(p) { return 'Etapa ' + (p.i + 1) + ' de ' + p.total; }
  /* itens pendentes da tela que está aberta (sem a conclusão da etapa) */
  function pendsDaTela() {
    var v = S.vista; if (!v) return [];
    return LV.pendencias(S.cur, S.fotos, S.model).filter(function (x) { return x.etapa === v.id && x.n === v.n && !x.conclusao; });
  }
  function pendDaTela() { return pendsDaTela().filter(function (x) { return x.falta; }).length; }
  /* avisos da tela: relações entre contagens (bloqueiem ou não), formato inválido e valor acima de 500 sem confirmação */
  function avisosDaTela() {
    var v = S.vista; if (!v) return 0;
    var n = pendsDaTela().filter(function (x) { return !x.falta && !x.rel; }).length;
    LV.relacoes(S.cur, S.model).forEach(function (r) {
      var d = S.model.afields[r.key]; if (!d || r.areaId !== v.areaId) return;
      if (LV.localDe(S.model, d, r.areaId).n === v.n) n++;
    });
    return n;
  }
  /* UMA linha de situação da tela: "Tela 3 de 8 · 3 de 5 respondidas", "2 obrigatórias por responder", "1 aviso nesta tela" ou "Tudo certo nesta tela" (só com tudo respondido e sem aviso) */
  function linhaTxt() {
    var v = S.vista, tr = trilha(), et = tr.filter(function (e) { return e.id === v.id; })[0], partes = [];
    var b = et ? telasDe(et)[v.n - 1] : null, c = b ? contaTela(b, storeDe(et, false) || {}, et.tipo === 'dir' ? et.areaId : null, S.cur) : { f: 0, t: 0 };
    var nOb = pendDaTela(), nAv = avisosDaTela();
    if (v.telas > 1) partes.push('Tela ' + v.n + ' de ' + v.telas);
    if (nOb) partes.push(LV.pl(nOb, 'pergunta', 'perguntas') + ' por responder');
    else if (c.t === 0) partes.push('Tela opcional');
    else if (c.f < c.t) partes.push(c.f + ' de ' + c.t + (c.t === 1 ? ' respondida' : ' respondidas'));
    else if (!nAv) partes.push('Tudo certo nesta tela');
    if (nAv) partes.push(LV.pl(nAv, 'aviso', 'avisos') + ' nesta tela');
    return partes.join(' · ');
  }
  function atualizaTopo() {
    var v0 = S.vista, et0 = v0 && trilha().filter(function (e) { return e.id === v0.id; })[0];
    if (et0) v0.telas = telasDe(et0).length;   /* o número de telas da etapa muda na hora (ex.: Sem funcionamento tira a tela 4 da Chegada) */
    var p = posicao(); if (!p) return;
    var ln = document.getElementById('prog-linha'); if (ln) ln.textContent = linhaTxt();
    var sb = document.getElementById('top-sub'); if (sb) sb.textContent = subTxt(p);
    var b = document.querySelector('.top .prog'); if (b) { b.setAttribute('aria-valuenow', p.pct); b.firstChild.style.width = p.pct + '%'; }
    atualizaPendEtapa(); pintaFalta(); atualizaZerar();
    var dc = document.getElementById('compart-dica'); if (dc && dc._atualiza) dc._atualiza();
  }
  /* quadro "Para concluir, resolva N pendências": a cada mudança de campo refaz a conta; zero tira o quadro e a mensagem do rodapé */
  /* o que o quadro mostra: respostas obrigatórias em branco viram UMA linha por tela ("Banheiros e água: 7 sem resposta", "Ir à tela"); o resto fica uma linha cada */
  function agrupaTela(p) {
    var out = [], idx = {}, tr = trilha();
    p.forEach(function (x) {
      if (!x.falta || !x.key) { out.push({ msg: x.msg, href: hrefEtapa(S.cur, x.etapa, x.n, x.key), txt: 'Ir ao campo' }); return; }
      var k = x.etapa + '|' + x.n, g = idx[k];
      if (!g) { g = idx[k] = { etapa: x.etapa, n: x.n, key: x.key, c: 0 }; out.push(g); }
      g.c++;
    });
    return out.map(function (g) {
      if (g.msg) return g;
      var et = tr.filter(function (e) { return e.id === g.etapa; })[0], b = et && telasDe(et)[g.n - 1];
      return { msg: (b ? b.title : 'Tela ' + g.n) + ': ' + g.c + ' sem resposta', href: hrefEtapa(S.cur, g.etapa, g.n, g.key), txt: 'Ir à tela', tela: true };
    });
  }
  function montaPend(p) {
    var g = agrupaTela(p);
    return h('div', { class: 'alert err', id: 'pend-lista' }, ico('alert'), h('div', { class: 'corpo' }, h('b', { id: 'pend-tit', text: 'Para concluir, resolva ' + LV.pl(g.length, 'pendência', 'pendências') + ':' }), g.map(function (x) {
      return h('div', { class: 'pend' }, h('span', { class: 't', text: x.msg }), h('a', { class: 'lk', href: x.href, text: x.txt, onclick: function () { if (x.tela) S.faltaNext = true; } }));
    })));
  }
  /* perguntas obrigatórias em branco da tela: contorno vermelho e "Falta responder" (some quando a pergunta é respondida) */
  function pintaFalta() {
    var cont = document.getElementById('blk'); if (!cont) return;
    Array.prototype.forEach.call(cont.querySelectorAll('.falta'), function (x) { x.classList.remove('falta'); });
    if (!S.faltaOn) return;
    pendsDaTela().filter(function (x) { return x.falta && x.key; }).forEach(function (x) {
      var el = cont.querySelector('[data-fk="' + x.key + '"]') || cont.querySelector('[data-key="' + x.key + '"]'); if (!el) return;
      var bx = el.closest('.q, .gr, .foto-row'); if (bx) bx.classList.add('falta');
    });
  }
  /* Continuar com obrigatória em branco: destaca, rola até a primeira e abre a folha "Faltam N obrigatórias nesta tela" */
  function bloqueiaContinuar(href, n) {
    S.faltaOn = true; pintaFalta();
    var prim = pendsDaTela().filter(function (x) { return x.falta && x.key; })[0];
    var el = prim && (document.querySelector('#blk .falta') || null);
    if (el) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} }
    return LV.confirma({ titulo: (n === 1 ? 'Falta ' : 'Faltam ') + LV.pl(n, 'resposta', 'respostas') + ' nesta tela', texto: 'Responda agora, ou continue e resolva depois. ' + (n === 1 ? 'Ela segue pendente e impede' : 'Elas seguem pendentes e impedem') + ' concluir a etapa.',
      ok: 'Responder agora', cancelar: 'Continuar assim mesmo', fundo: true }).then(function (fica) {
      if (fica) { if (prim) foca(prim.key); return; }
      S.faltaOn = false; location.hash = href;
    });
  }
  /* contadores vazios da tela e o botão que zera de uma vez só os que ficaram vazios */
  function contadoresVazios(cont) {
    return Array.prototype.filter.call(cont.querySelectorAll('input[data-key][inputmode="numeric"]'), function (i) { return i.value.trim() === '' && !i.closest('[hidden]'); });
  }
  function atualizaZerar() {
    var b = document.getElementById('btn-zerar'), cont = document.getElementById('blk'); if (!b || !cont) return;
    b.hidden = !contadoresVazios(cont).length;
  }
  function botaoZerar(cont) {
    if (cont.querySelectorAll('input[data-key][inputmode="numeric"]').length < 2) return null;
    var b = h('button', { type: 'button', class: 'btn sec zerar', id: 'btn-zerar', onclick: function () {
      var zerados = contadoresVazios(cont);
      zerados.forEach(function (i) { i.value = '0'; i.dispatchEvent(new Event('input', { bubbles: true })); });
      atualizaZerar();
      toastDesfazer(LV.pl(zerados.length, 'campo marcado', 'campos marcados') + ' com 0.', function () {
        zerados.forEach(function (i) { if (i.isConnected && i.value === '0') { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } });
        atualizaZerar();
      });
    } }, 'Não há os demais (marcar 0)');
    b.hidden = !contadoresVazios(cont).length;
    return b;
  }
  function atualizaPendEtapa() {
    var box = document.getElementById('pend-etapa'), fm = document.getElementById('foot-msg');
    if (!box || (!box.firstChild && !fm) || !S.vista) return;
    var p = LV.pendencias(S.cur, S.fotos, S.model).filter(function (x) { return x.etapa === S.vista.id && !x.conclusao; });
    if (!p.length) { box.innerHTML = ''; if (fm) fm.remove(); return; }
    var antes = box.querySelector('#pend-lista');
    box.innerHTML = ''; box.appendChild(montaPend(p));
    if (fm) fm.textContent = 'Falta resolver ' + LV.pl(agrupaTela(p).length, 'pendência', 'pendências') + ' para concluir.';
    void antes;
  }
  /* aviso verde de etapa concluída: fica acima do rodapé (não empurra nem cobre a pergunta, e não pega toque); some sozinho, ao rolar ou pouco depois do primeiro toque
     (se sumisse no instante do toque, a tela subiria debaixo do dedo e o toque cairia noutro botão) */
  function faixaOkEl(txt) {
    var el = h('div', { class: 'faixa-ok', id: 'faixa-ok', role: 'status' }, ico('check'), h('span', { text: txt }));
    var tm = null, ev = ['pointerdown', 'keydown'];
    function some() { clearTimeout(tm); el.remove(); ev.forEach(function (t) { document.removeEventListener(t, tocou, true); }); window.removeEventListener('scroll', some); }
    function tocou() { some(); }
    tm = setTimeout(some, 2000);
    setTimeout(function () {
      ev.forEach(function (t) { document.addEventListener(t, tocou, { capture: true, passive: true, once: true }); });
      window.addEventListener('scroll', some, { passive: true, once: true });
    }, 400);
    return el;
  }

  /* ---------- mapa das etapas ----------
     Abre como tela por cima (LV.abreTela): Voltar do aparelho fecha só o mapa e a pessoa continua na tela em que estava. */
  function fechaMapa() {
    var m = document.getElementById('mapa-etapas'), t = S.mapaTela;
    S.mapaTela = null; document.removeEventListener('keydown', escMapa);
    if (t) t.fechar(); else if (m) m.remove();
  }
  function escMapa(e) { if (e.key === 'Escape') fechaMapa(); }
  /* tocar numa etapa: fecha o mapa (desfaz o passo do histórico) e só então vai para a etapa */
  function irDoMapa(href) {
    var t = S.mapaTela; S.mapaTela = null; document.removeEventListener('keydown', escMapa);
    (t ? t.fechar() : Promise.resolve()).then(function () { go(href.slice(1)); });
  }
  function abreMapa() {
    var l = S.cur; if (!l) return;
    fechaMapa();
    var atual = S.vista ? S.vista.id : '', tr = trilha(), M = S.model;
    var corpo = h('div', { class: 'sheet-body' });
    function item(n, et) {
      var est = et.tipo === 'conf' ? 'fazer' : LV.etapaEstado(l, et, M);
      var conteudo = [h('span', { class: 'n', text: n }), h('span', { class: 'nm' }, et.title, et.tipo === 'dir' ? h('small', { text: 'Diretoria marcada' }) : null),
        et.tipo === 'conf' ? null : tag(est)];
      var href = et.tipo === 'conf' ? '#/lev/' + l.id + '/confira' : hrefEtapa(l, et.id, 1);
      return h('a', { class: 'et' + (et.id === atual ? ' atual' : ''), href: href, 'data-etapa': et.id, 'data-estado': est, onclick: function (e) { e.preventDefault(); irDoMapa(href); } }, conteudo);
    }
    var un0 = tr.filter(function (e) { return e.tipo === 'unid' && e.id === 'chegada'; }), dirs = tr.filter(function (e) { return e.tipo === 'dir'; }),
      antes = tr.filter(function (e) { return e.tipo === 'unid' && e.id !== 'chegada' && M.etapas.filter(function (x) { return x.id === e.id; })[0].antes; }),
      un = tr.filter(function (e) { return e.tipo === 'unid' && e.id !== 'chegada' && !M.etapas.filter(function (x) { return x.id === e.id; })[0].antes; }), conf = tr.filter(function (e) { return e.tipo === 'conf'; });
    var n = 0;
    corpo.appendChild(item(++n, un0[0]));
    antes.forEach(function (e) { corpo.appendChild(item(++n, e)); });
    if (dirs.length) { corpo.appendChild(h('div', { class: 'sheet-sec', text: 'Diretorias da unidade (em qualquer ordem)' })); dirs.forEach(function (e) { corpo.appendChild(item(++n, e)); }); }
    corpo.appendChild(h('div', { class: 'sheet-sec', text: 'A unidade como um todo' })); un.forEach(function (e) { corpo.appendChild(item(++n, e)); });
    corpo.appendChild(h('div', { class: 'sheet-sec', text: 'Envio' })); corpo.appendChild(item(++n, conf[0]));
    var back = h('div', { class: 'sheet-back', id: 'mapa-etapas', onclick: function (e) { if (e.target === back) fechaMapa(); } },
      h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Etapas do levantamento' },
        h('div', { class: 'sheet-head' }, h('h2', { text: 'Etapas' }), h('button', { type: 'button', class: 'sheet-x', id: 'mapa-fechar', 'aria-label': 'Fechar', onclick: fechaMapa }, ico('x'))), corpo));
    S.mapaTela = LV.abreTela(back, function () { S.mapaTela = null; document.removeEventListener('keydown', escMapa); }, true);
    document.addEventListener('keydown', escMapa);
    var fx = document.getElementById('mapa-fechar'); if (fx) fx.focus();
  }

  function tituloTela(b, areaId) { return LV.tituloParte(b, areaId, S.cur); }

  /* ---------- a etapa ---------- */
  function vEtapa(id, n, foco) {
    revogaUrls();
    var M = S.model, l = S.cur;
    if (l.situacao !== 'rascunho') return go('/lev/' + l.id + '/resumo');
    var tr = trilha(), idx = -1; tr.forEach(function (e, k) { if (e.id === id) idx = k; });
    if (idx < 0) return go('/lev/' + l.id + '/e/chegada/1');
    var et = tr[idx];
    if (et.tipo === 'conf') return go('/lev/' + l.id + '/confira');
    var telas = telasDe(et); n = Math.max(1, Math.min(telas.length, n));
    var b = telas[n - 1], store = storeDe(et, true), areaId = et.tipo === 'dir' ? et.areaId : null;
    if (et.tipo === 'unid') { l.etapas = l.etapas || {}; if (!l.etapas[et.id]) l.etapas[et.id] = { aberta_em: new Date().toISOString(), concluida_em: '' }; }
    S.faltaOn = !!S.faltaNext; S.faltaNext = false;
    l.passo = 'e/' + id + '/' + n; S.vista = { id: id, n: n, telas: telas.length, areaId: areaId || '' }; mark();
    var body = h('div', { class: 'blk', id: 'blk' });
    var cob = coberturaNaTela(b, et), rg = reguaEl(b);
    add(body, [h('p', { class: 'prog-linha', id: 'prog-linha', 'aria-live': 'polite', text: linhaTxt() }), h('h1', { id: 'tela-titulo', text: tituloTela(b, areaId) }), leadTxt(b) ? h('p', { class: 'lead', text: leadTxt(b) }) : null]);
    if (id === 'chegada' && n === 1) body.appendChild(h('p', { class: 'lead aviso-obrig', id: 'aviso-obrig', text: 'Todas as perguntas são obrigatórias, salvo as marcadas como opcionais.' }));
    if (S.faixaAviso) { body.appendChild(h('div', { class: 'alert warn', id: 'aviso-bloqueio', role: 'status' }, ico('lock'), h('div', { class: 'corpo', text: S.faixaAviso }))); S.faixaAviso = ''; }
    if (b.cartao === 'cadastro') body.appendChild(infoUnidade(l.unidade));
    corpoItens(b.items, store, areaId, body, rg);
    var zer = botaoZerar(body); if (zer) body.appendChild(zer);
    if (b.cartao === 'local') body.appendChild(geoBox(l));   /* a localização fica abaixo das perguntas: a primeira pergunta aparece logo no alto */
    if (b.vazio && !body.querySelector('.q:not([hidden]), .gr, .foto-row')) { var ld = body.querySelector('p.lead:not(.aviso-obrig)'); if (ld) ld.remove(); }
    if (b.vazio && !body.querySelector('.q:not([hidden]), .gr, .foto-row')) body.appendChild(h('div', { class: 'alert info', id: 'tela-vazia', role: 'status' }, ico('info'), h('div', { class: 'corpo', text: b.vazio })));
    if (b.tail) body.appendChild(h('p', { class: 'hint', text: LV.clean(b.tail) }));
    if (cob.length) body.appendChild(h('p', { class: 'hint cobre-aviso', id: 'cobre-aviso', text: 'Itens já contados em ' + juntaNomes(cob) + ' não se repetem aqui.' }));
    if (et.tipo === 'dir') body._defs = M.afields;
    var getSt = function () { return et.tipo === 'dir' ? LV.areaDados(l, et.areaId, true) : l.dados; };
    ligaCampos(body, getSt, aoMudarApc(body, getSt), et.tipo === 'unid' && et.id === 'chegada' ? guardaAreas : null);
    pintaRelacoes(body); pintaConf500(body);
    /* rodapé: rótulos fixos, para o botão principal nunca sair da tela */
    var ant, prevEt = tr[idx - 1], emAlterar = !!(S.volta && S.volta.etapa === id), rr = emAlterar ? '?r=1' : '';
    if (n > 1) ant = btnLink('btn-ant', hrefEtapa(l, id, n - 1) + rr, 'Voltar', 'sec', 'back');
    else if (emAlterar) ant = btnLink('btn-ant', '#/lev/' + l.id + '/confira', 'Voltar', 'sec', 'back');   /* primeira tela da etapa aberta por Alterar: volta à Conferência */
    else if (prevEt && prevEt.tipo !== 'conf') ant = btnLink('btn-ant', hrefEtapa(l, prevEt.id, telasDe(prevEt).length), 'Voltar', 'sec', 'back');
    else ant = btnLink('btn-ant', '#/', 'Início', 'sec', 'back');
    /* depois de Alterar na conferência: link pequeno no alto da tela (não ocupa uma linha do rodapé fixo) */
    var voltaConf = S.volta && S.volta.etapa === id ? h('a', { class: 'volta-conf', id: 'btn-volta-confira', href: '#/lev/' + l.id + '/confira' }, ico('back', 'sm'), 'Voltar à conferência') : null;
    var prox, concl = LV.etapaConcluida(l, et), proxEt = proximaSugerida(tr, idx);
    if (n < telas.length) prox = btnLink('btn-prox', hrefEtapa(l, id, n + 1) + rr, 'Continuar', 'principal', 'fwd', true);
    else if (concl) prox = btnLink('btn-prox', voltaConf || proxEt.tipo === 'conf' ? '#/lev/' + l.id + '/confira' : hrefEtapa(l, proxEt.id, 1), 'Continuar', 'principal', 'fwd', true);   /* veio de Alterar: a última tela volta à Conferência */
    else prox = h('button', { type: 'button', class: 'btn principal ok', id: 'btn-concluir', onclick: function () { concluiEtapa(et); } }, 'Concluir etapa', ico('check'));
    if (prox.tagName === 'A' && prox.id === 'btn-prox') prox.addEventListener('click', function (e) {
      var np = pendDaTela(); if (!np) return;
      e.preventDefault(); bloqueiaContinuar(prox.getAttribute('href'), np);
    });
    var salvo = h('div', { class: 'hint salvo' }, h('span', { id: 'saveind', text: 'Tudo salvo no aparelho' }));
    var faixa = n === 1 && S.faixaOk ? faixaOkEl(S.faixaOk) : null; S.faixaOk = '';
    var p = posicao();
    render([topbar({ titulo: et.curto || et.title, sub: subTxt(p), voltar: '/', mapa: true, pct: p.pct }),
      h('main', { class: 'wrap' }, voltaConf, faixa, h('div', { id: 'pend-etapa' }), body, salvo), rodape(ant, prox, null)], true);
    pintaFalta();
    if (foco) setTimeout(function () { foca(foco); }, 50);
  }
  function foca(key) {
    var el = document.querySelector('[data-key="' + key + '"]') || document.querySelector('[data-fk="' + key + '"]'); if (!el) return;
    var det = el.closest('details'); if (det) det.open = true;
    el.scrollIntoView({ block: 'center' });
    /* o campo não pode ficar sob a barra do topo nem sob o link "Voltar à conferência" (sticky logo abaixo da barra) */
    var tp = document.querySelector('.top'), vl = document.getElementById('btn-volta-confira'), lim = 0;
    if (tp && /sticky|fixed/.test(getComputedStyle(tp).position)) lim = tp.getBoundingClientRect().bottom;
    if (vl) lim = Math.max(lim, vl.getBoundingClientRect().bottom);
    var rc = el.getBoundingClientRect(); if (rc.top < lim + 8) window.scrollBy(0, rc.top - lim - 8);
    var f = el.matches('input,select,textarea') ? el : (el.querySelector('input,button,textarea') || el); try { f.focus({ preventScroll: true }); } catch (e) {}
    var bx = el.closest('.q, .gr, .foto-row, .cel'); if (bx) { bx.classList.add('hl'); setTimeout(function () { bx.classList.remove('hl'); }, 3500); }
  }
  /* depois de concluir uma diretoria (elas abrem em qualquer ordem), a próxima sugerida é a próxima diretoria que ainda não foi concluída;
     sem nenhuma pendente, segue a ordem da trilha */
  function proximaSugerida(tr, k) {
    if (tr[k].tipo === 'dir') {
      var f = tr.slice(k + 1).concat(tr.slice(0, k)).filter(function (e) { return e.tipo === 'dir' && !LV.etapaConcluida(S.cur, e); })[0];
      if (f) return f;
    }
    return tr[k + 1];
  }
  function concluiEtapa(et) {
    var l = S.cur, M = S.model;
    LV.normalizaNumeros(l, M); LV.deriva(l, S.fotos, M);
    var p = LV.pendencias(l, S.fotos, M).filter(function (x) { return x.etapa === et.id && !x.conclusao; }), box = document.getElementById('pend-etapa');
    if (p.length) {
      if (box) { box.innerHTML = ''; add(box, montaPend(p)); box.scrollIntoView({ block: 'start' }); }
      var fm = document.getElementById('foot-msg'); if (!fm) { var fi = document.querySelector('.foot-nav'); if (fi) fi.insertBefore(h('div', { class: 'foot-msg', id: 'foot-msg', role: 'alert' }), fi.firstChild); fm = document.getElementById('foot-msg'); }
      if (fm) fm.textContent = 'Falta resolver ' + LV.pl(agrupaTela(p).length, 'pendência', 'pendências') + ' para concluir.';
      return;
    }
    var agora = new Date().toISOString();
    if (et.tipo === 'dir') l.areas[et.areaId].concluida_em = agora; else { l.etapas = l.etapas || {}; (l.etapas[et.id] = l.etapas[et.id] || { aberta_em: agora }).concluida_em = agora; }
    var tr = trilha(), k = -1; tr.forEach(function (e, i) { if (e.id === et.id) k = i; });
    var prox = proximaSugerida(tr, k);
    if (S.volta && S.volta.etapa === et.id) { S.faixaOk = 'Etapa ' + (et.curto || et.title) + ' concluída.'; return save().then(function () { go('/lev/' + l.id + '/confira'); }); }
    S.faixaOk = 'Etapa ' + (et.curto || et.title) + ' concluída. Agora: ' + (prox.tipo === 'conf' ? 'Conferência' : (prox.curto || prox.title)) + '.';
    save().then(function () { go(prox.tipo === 'conf' ? '/lev/' + l.id + '/confira' : '/lev/' + l.id + '/e/' + prox.id + '/1'); });
  }

  /* ---------- Fotos ---------- */
  function fotoDe(codigo) { return S.fotos.filter(function (f) { return f.codigo === codigo; })[0]; }
  function fotoRotulo(codigo) {
    var base = String(codigo).split('-')[0], d = S.model.fields['c' + base.replace('.', '_')], n = String(codigo).split('-')[1];
    return (d ? d.label : 'Foto') + (n ? ' ' + n : '');
  }
  function thumbEl(f) {
    var u = URL.createObjectURL(f.blob); S.urls.push(u);
    return h('img', { class: 'thumb', src: u, alt: 'Foto: ' + fotoRotulo(f.codigo) });
  }
  function rotuloFoto(d) { return h('div', { class: 'q-label' }, d.label, d.kind === 'fotos' ? tagOpc() : null); }
  /* a orientação da foto fica abaixo dos botões, para o botão Tirar foto aparecer logo no alto da tela */
  function dicaFoto(d) { return d.hint ? h('div', { class: 'q-hint dica-foto', text: LV.clean(d.hint) }) : null; }
  function fotoLinhas(f) {
    var fi = LV.fotoInfo(f, S.cur.dados.c1_18 || '');
    return [h('div', { class: 'fotolinha', 'data-info': f.codigo, text: fi.rotulo }), fi.aviso ? h('div', { class: 'fotoaviso', text: fi.aviso }) : null];
  }
  function fotoStatus(f) { return f.revisada ? 'Rostos e placas conferidos' + (f.cobertas ? ' (' + LV.pl(f.cobertas, 'área coberta', 'áreas cobertas') + ')' : '') : 'Confira rostos e placas e salve.'; }
  /* botão de foto: "Tirar foto" é o principal, "Da galeria" é secundário; o <input> cobre o botão inteiro */
  function botaoFoto(alvo, texto, origem, varias, codigo, depois, cls) {
    var at = { type: 'file', accept: 'image/*', class: 'filein', 'data-cod': codigo, 'data-origem': origem, 'aria-label': texto + ': ' + fotoRotulo(codigo) };
    if (origem === 'camera') at.capture = 'environment';
    if (varias) at.multiple = true;
    var inp = h('input', at);
    inp.addEventListener('change', function () {
      var files = Array.prototype.slice.call(inp.files || []); try { inp.value = ''; } catch (e) {}
      if (files.length) processaFotos(alvo, files, origem, depois);
    });
    return h('label', { class: 'btn filelab ' + (cls || (origem === 'camera' ? '' : 'sec')) }, ico(origem === 'camera' ? 'cam' : 'file'), texto, inp);
  }
  function fotosDoItem(pref) { return S.fotos.filter(function (f) { return f.codigo.indexOf(pref + '-') === 0; }).sort(function (a, b) { return +a.codigo.split('-')[1] - +b.codigo.split('-')[1]; }); }
  function proxCodigo(pref) { var n = 1; while (fotoDe(pref + '-' + n)) n++; return pref + '-' + n; }
  /* foto padrão: antes de tirar, dois botões lado a lado; depois, miniatura à esquerda, Refazer e Remover à direita */
  function n9linha(d) {
    if (d.kind === 'fotos') return n9extra(d);
    var f = fotoDe(d.code), l = S.cur, area = h('div', { class: 'fotoarea', 'data-foto': d.code });
    if (f) {
      add(area, [h('div', { class: 'fmain' }, thumbEl(f), h('div', { class: 'fcol' },
          botaoFoto({ fixa: d.code }, 'Refazer', 'camera', false, d.code, null, 'sec'),
          h('button', { type: 'button', class: 'lk-rem', 'data-remover': d.code, text: 'Remover', onclick: function () { removeFoto(f); } }))),
        dicaFoto(d), fotoLinhas(f), h('div', { class: 'hint' + (f.revisada ? '' : ' fotoaviso'), text: fotoStatus(f) }),
        h('button', { type: 'button', class: 'btn sec cobrir', text: 'Cobrir rostos ou placas', onclick: function () { reedita(f); } })]);
    } else {
      area.appendChild(h('div', { class: 'btnrow' }, botaoFoto({ fixa: d.code }, 'Tirar foto', 'camera', false, d.code, null, 'principal'), botaoFoto({ fixa: d.code }, 'Da galeria', 'galeria', false, d.code, null, 'sec')));
      if (d.hint) area.appendChild(dicaFoto(d));
      var tx = h('textarea', { class: 'inp just', id: 'just-' + d.code.replace('.', '_'), rows: '2', 'data-just': d.code, placeholder: 'Se não deu para fotografar, diga o motivo', 'aria-label': 'Motivo da falta da foto: ' + d.label });
      tx.value = (l.foto_just || {})[d.code] || '';
      tx.addEventListener('input', function () {
        l.foto_just = l.foto_just || {}; if (tx.value.trim()) l.foto_just[d.code] = tx.value; else delete l.foto_just[d.code];
        LV.deriva(l, S.fotos, S.model); atualizaTopo(); mark();
      });
      area.appendChild(h('label', { class: 'q-label just-lab', for: tx.id, text: 'Motivo, se a foto não for feita' })); area.appendChild(tx);
    }
    return h('div', { class: 'foto-row', 'data-fk': d.key }, h('div', { class: 'fhead' }, h('div', { class: 'fh-tx' }, rotuloFoto(d)),
      f ? h('span', { class: 'tag concluida', id: 'f-' + d.key }, ico('check', 'sm'), 'Feita') : h('span', { class: 'tag fazer', id: 'f-' + d.key }, 'Não feita')), area);
  }
  /* fotos livres (problemas graves, adicionais): lista de cartões pequenos e dois botões */
  function n9extra(d) {
    var pref = d.code, fs = fotosDoItem(pref);
    var area = h('div', { class: 'fotoarea', 'data-foto': pref }, fs.map(function (f) {
      return h('div', { class: 'fx' }, h('div', { class: 'fmain' }, thumbEl(f), h('div', { class: 'fcol' },
          h('div', { class: 'hint', text: fotoRotulo(f.codigo) }),
          h('button', { type: 'button', class: 'lk-rem', 'data-remover': f.codigo, text: 'Remover', onclick: function () { removeFoto(f); } }))),
        fotoLinhas(f), h('div', { class: 'hint' + (f.revisada ? '' : ' fotoaviso'), text: fotoStatus(f) }),
        h('button', { type: 'button', class: 'btn sec cobrir', text: 'Cobrir rostos ou placas', onclick: function () { reedita(f); } }));
    }));
    area.appendChild(h('div', { class: 'btnrow' }, botaoFoto({ extra: pref }, 'Tirar foto', 'camera', false, proxCodigo(pref), null, 'principal'), botaoFoto({ extra: pref }, 'Da galeria', 'galeria', true, proxCodigo(pref), null, 'sec')));
    if (d.hint) area.appendChild(dicaFoto(d));
    return h('div', { class: 'foto-row', 'data-fk': d.key }, h('div', { class: 'fhead' }, h('div', { class: 'fh-tx' }, rotuloFoto(d)),
      h('span', { class: 'fstat', id: 'f-' + d.key, text: LV.pl(fs.length, 'foto', 'fotos', 'Nenhuma foto') })), area);
  }
  function agoraMin() { return LV.isoParaMin(new Date().toISOString()); }
  function processaFotos(alvo, files, origem, depois) {
    var n = files.length, i = 0, fim = depois || acertaCamposFoto, ruins = 0;
    function proxima() {
      if (i >= n) return Promise.resolve();
      var file = files[i++], pos = i;
      return umaFoto(alvo, file, origem, pos, n).then(function (r) { if (r === 'erro') ruins++; return proxima(); });
    }
    return proxima().then(function () { return fim(); }).then(function () {
      if (ruins) toast(n === 1 ? 'Não foi possível abrir esta foto. Escolha outra ou use a câmera.' : 'Não foi possível abrir ' + ruins + ' das ' + n + ' fotos. Escolha outras ou use a câmera.', 6000);
    });
  }
  function umaFoto(alvo, file, origem, pos, total) {
    var codigo = alvo.fixa || proxCodigo(alvo.extra), titulo = fotoRotulo(codigo) + (total > 1 ? ' (' + pos + ' de ' + total + ')' : '');
    toast('Processando foto...', 1200);
    var tirada = origem === 'galeria' ? LV.dataExif(file) : Promise.resolve(agoraMin());
    return Promise.all([tirada, LV.comprimir(file)]).then(function (x) {
      toast('');
      return LV.editorRostos(x[1].blob, titulo, {}).then(function (ed) {
        if (!ed) return;
        var cod = alvo.fixa || proxCodigo(alvo.extra), velha = fotoDe(cod);
        var rec = { fid: LV.uuid(), levId: S.cur.id, codigo: cod, blob: ed.blob, w: ed.w, h: ed.h, revisada: true, cobertas: ed.cobertas || 0, criado_em: new Date().toISOString(), enviada: false, rev: LV.uuid(), erro: '', tentativas: 0, proxima_tentativa: null, origem: origem, tirada_em: x[0] || '' };
        return (velha ? LV.db.delFoto(velha.fid) : Promise.resolve()).then(function () { return LV.db.putFoto(rec); }).then(recarregaFotos);
      });
    }, function () { toast(''); return 'erro'; }).catch(function (e) { toast('Não foi possível processar a foto: ' + (e && e.message || e), 6000); });
  }
  function reedita(f) {
    return LV.editorRostos(f.blob, fotoRotulo(f.codigo), { edicao: true }).then(function (ed) {
      if (!ed) return;
      f.blob = ed.blob; f.w = ed.w; f.h = ed.h; f.revisada = true; f.cobertas = (f.cobertas || 0) + ed.cobertas; f.enviada = false; f.rev = LV.uuid(); f.erro = ''; f.tentativas = 0; f.proxima_tentativa = null;
      return LV.db.putFoto(f).then(function () { return recarregaFotos(); }).then(function () { return acertaCamposFoto(); });
    });
  }
  function removeFoto(f) {
    return LV.confirma({ titulo: 'Remover esta foto?', texto: fotoRotulo(f.codigo) + '. Depois de removida, será preciso tirar outra.', ok: 'Remover', perigo: true }).then(function (sim) {
      if (!sim) return;
      return LV.db.delFoto(f.fid).then(recarregaFotos).then(function () { return acertaCamposFoto(); });
    });
  }
  function acertaCamposFoto() {
    LV.deriva(S.cur, S.fotos, S.model);
    var y = window.scrollY, naFotos = S.vista && S.vista.id === 'fotos' && /\/e\/fotos\//.test(location.hash);
    return save().then(function () {
      if (naFotos) { vEtapa('fotos', S.vista.n); window.scrollTo(0, y); }
      else { Array.prototype.forEach.call(document.querySelectorAll('[data-atalho]'), function (el) { if (el._refresh) el._refresh(); }); atualizaTopo(); }
    });
  }
  /* atalho sob uma resposta que é achado: um só botão, "Fotografar o problema" */
  function atalhoFoto(d, store) {
    var pref = d.foto_em, box = h('div', { class: 'atalho', 'data-atalho': d.key });
    function monta() {
      var n = fotosDoItem(pref).length, prox = proxCodigo(pref);
      box.innerHTML = '';
      add(box, [d.foto_hint ? h('p', { class: 'q-hint', text: LV.clean(d.foto_hint) }) : null,
        botaoFoto({ extra: pref }, 'Fotografar o problema', 'camera', false, prox, null, 'sec'),
        n ? h('p', { class: 'fstat', 'data-atalho-cont': pref, text: LV.pl(n, 'foto deste problema', 'fotos deste problema') }) : null]);
    }
    box._refresh = monta; monta();
    box.hidden = (d.foto_quando || []).indexOf(String((store || {})[d.key] === undefined ? '' : store[d.key])) < 0;
    return box;
  }

  /* ---------- pendências (impedem enviar) e avisos (não impedem) ---------- */
  LV.pendencias = function (l, fotos, model) {
    var p = [], D = l.dados;
    function nomeCampo(d) { return d.label + (d.colLabel ? ' (' + d.colLabel + ')' : ''); }
    function poe(d, areaId, msg, extra) {
      var lc = LV.localDe(model, d, areaId), x = { etapa: lc.etapa, n: lc.n, key: d.key, msg: msg };
      if (extra) for (var k in extra) x[k] = extra[k];
      p.push(x);
    }
    function vazio(v) { return v === undefined || v === null || String(v).trim() === ''; }
    /* respostas obrigatórias de uma lista de telas: campo visível em branco, ou linha de contagem com todas as células em branco (se uma estiver preenchida, a outra vale 0) */
    function obrigDe(blocos, S, areaId, pref) {
      blocos.forEach(function (b) {
        b.items.forEach(function (it) {
          if (it.type === 'fields') it.rows.forEach(function (d) {
            if (d.obrig && !d.cgis && !d.calc && (!areaId || LV.naArea(d, areaId, l)) && LV.visivel(d, S) && vazio(S[d.key])) poe(d, areaId, pref + d.label + ' (sem resposta)', { falta: true });
          });
          else if (it.type === 'grid') it.rows.forEach(function (r) {
            if (!r.obrig || r.cgis || r.soma_de || (areaId && !LV.naArea(r, areaId, l))) return;
            var ent = r.cells.filter(function (d) { return !d.calc && LV.visivel(d, S); });
            var vz = ent.filter(function (d) { return vazio(S[d.key]); });
            if (ent.length && (r.todas ? vz.length : vz.length === ent.length)) poe(vz[0], areaId, pref + r.label + (vz[0].kind === 'sel' ? ' (responda Sim ou Não)' : ' (se não houver, digite 0)'), { falta: true });
          });
        });
      });
    }
    /* grade Total / Com defeito: "com defeito" maior que o total */
    function defeitos(blocos, S, areaId, pref) {
      blocos.forEach(function (b) {
        b.items.forEach(function (it) {
          if (it.type !== 'grid') return;
          it.rows.forEach(function (r) {
            if (r.cgis || (areaId && !LV.naArea(r, areaId, l))) return;
            var dc = r.cells.filter(function (c) { return c.calc === 'dif'; })[0]; if (!dc) return;
            var m = LV.erroDefeito(S, dc);
            if (m) poe(dc, areaId, pref + r.label + ': ' + m, { key: dc.difMenos, formato: true });
          });
        });
      });
    }
    ['c1_02', 'c1_18', 'c1_19', 'c1_23'].forEach(function (k) { var d = model.fields[k]; if (!D[k]) poe(d, null, d.label + ' (sem resposta)', { falta: true }); });
    Object.keys(D).forEach(function (k) { var d = model.fields[k]; if (d && !LV.valid(d.kind, D[k])) poe(d, null, nomeCampo(d) + ': formato inválido, ' + LV.fmtMsg[d.kind], { formato: true }); });
    obrigDe(LV.blocosAtivos(l, model), D, null, ''); defeitos(LV.blocosAtivos(l, model), D, null, '');
    var dia = (D.c1_18 || '').slice(0, 5);
    if (D.c1_19 && D.c1_20 && LV.valid('time', D.c1_19) && LV.valid('time', D.c1_20) && D.c1_20 < D.c1_19) poe(model.fields.c1_20, null, 'A hora de saída é anterior à hora de chegada. Informe a hora em que você saiu da unidade no dia da visita (' + dia + ').', { formato: true });
    if (!D.c1_20 && D.c1_18 && LV.valid('date', D.c1_18) && D.c1_18 !== LV.hojeBr()) poe(model.fields.c1_20, null, 'Informe a hora em que você saiu da unidade no dia da visita (' + dia + ').', { falta: true });
    LV.etapasDe(l, model).forEach(function (et) {
      if (et.tipo === 'unid' && !LV.etapaConcluida(l, et)) p.push({ etapa: et.id, n: 1, key: null, conclusao: true, msg: et.title + ': falta concluir esta etapa.' });
    });
    LV.areasMarcadas(l, model).forEach(function (id) {
      var A = l.areas && l.areas[id], AD = A ? A.dados : {}, nome = LV.areaNome(model, id);
      if (!LV.areaConcluida(l, id)) p.push({ etapa: 'a-' + id, n: 1, key: null, conclusao: true, msg: nome + ': falta concluir esta etapa.' });
      Object.keys(AD).forEach(function (k) { var d = model.afields[k]; if (d && !LV.valid(d.kind, AD[k])) poe(d, id, nome + ', ' + nomeCampo(d) + ': formato inválido, ' + LV.fmtMsg[d.kind], { formato: true }); });
      obrigDe(model.parts, AD, id, nome + ': '); defeitos(model.parts, AD, id, nome + ': ');
    });
    LV.relacoes(l, model).filter(function (r) { return r.bloqueia; }).forEach(function (r) {
      var d = model.afields[r.key]; poe(d, r.areaId, r.bloqueia, { rel: true });
    });
    LV.acima500(l, model).forEach(function (x) { x.formato = true; p.push(x); });
    fotos.forEach(function (f) { if (!f.revisada) p.push({ etapa: 'fotos', n: 1, key: null, falta: true, msg: 'Foto "' + fotoRotulo(f.codigo) + '": confira rostos e placas e salve' }); });
    var J = l.foto_just || {};
    (model.calcs.foto_feita || []).forEach(function (k) {
      var d = model.fields[k];
      if (!LV.visivel(d, D)) return;   /* foto que não se aplica (ex.: Guichês e Espera sem funcionamento) */
      if (D[k] !== 'Feita' && !String(J[d.code] || '').trim()) poe(d, null, 'Foto "' + d.label + '": faça a foto ou escreva o motivo no cartão dela.', { falta: true });
    });
    return p;
  };
  LV.avisos = function (l, fotos, model) {
    var a = [], D = l.dados;
    if (!(l.geo && typeof l.geo.lat === 'number')) a.push({ etapa: 'chegada', n: 2, key: null, msg: 'Localização não registrada. Registre quando estiver na unidade.' });
    else if (LV.geoAvalia(l).estado === 'fora' && l.geo_proposta !== 'sim') a.push({ etapa: 'chegada', n: 2, key: null, msg: 'A localização registrada não bate com o endereço cadastrado. Responda se você está na unidade.' });
    else if (LV.geoAvalia(l).estado === 'fraco') a.push({ etapa: 'chegada', n: 2, key: null, msg: 'Sinal de GPS fraco (margem de ' + LV.geoAvalia(l).margem + ' m): a localização não confirma o endereço. Registre de novo perto de uma janela ou na rua.' });
    LV.relacoes(l, model).filter(function (r) { return !r.bloqueia; }).forEach(function (r) {
      var d = model.afields[r.key], lc = LV.localDe(model, d, r.areaId);
      a.push({ etapa: lc.etapa, n: lc.n, key: r.key, msg: r.longa });
    });
    LV.areasMarcadas(l, model).forEach(function (id) {
      var A = (l.areas && l.areas[id] && l.areas[id].dados) || {}, nome = LV.areaNome(model, id);
      if (['c6_02', 'c6_04', 'c6_05', 'c6_06'].every(function (k) { var d = model.afields[k]; return !d || !LV.naArea(d, id, l) || A[k] === undefined || A[k] === ''; })) {
        var d6 = model.afields.c6_02, lc6 = LV.localDe(model, d6, id); a.push({ etapa: lc6.etapa, n: lc6.n, key: 'c6_02', msg: nome + ': a fila não foi contada.' });
      }
    });
    var J = l.foto_just || {}, sem = [];
    (model.calcs.foto_feita || []).forEach(function (k) { var d = model.fields[k]; if (LV.visivel(d, D) && D[k] !== 'Feita' && String(J[d.code] || '').trim()) sem.push(d.label); });
    if (sem.length) a.push({ etapa: 'fotos', n: 1, key: null, msg: 'Fotos padrão não feitas (com motivo): ' + sem.join(', ') + '.' });
    var forad = fotos.filter(function (f) { var i = LV.fotoInfo(f, D.c1_18 || ''); return i.fora || i.sem; }).map(function (f) { return fotoRotulo(f.codigo); });
    if (forad.length) a.push({ etapa: 'fotos', n: 1, key: null, msg: 'Fotos que não são do dia da visita ou sem data: ' + forad.join(', ') + '.' });
    return a;
  };

  /* ---------- Confira antes de enviar ---------- */
  function valorGrade(r, st) {
    var partes = [];
    r.cells.forEach(function (d) { var v = st[d.key]; if (v !== undefined && v !== '') partes.push((d.colLabel ? d.colLabel + ' ' : '') + v); });
    return partes.join(', ');
  }
  function resumoEtapa(l, et) {
    var st = et.tipo === 'dir' ? ((l.areas && l.areas[et.areaId] && l.areas[et.areaId].dados) || {}) : l.dados, areaId = et.tipo === 'dir' ? et.areaId : null, out = [];
    telasDe(et, l).forEach(function (b) {
      b.items.forEach(function (it) {
        if (it.type === 'fields') it.rows.forEach(function (d) {
          if (!d.res || d.cgis || (areaId && !LV.naArea(d, areaId, l)) || !LV.visivel(d, st) || d.kind === 'foto') return;
          out.push({ r: d.curto || d.label, v: LV.valorSaida(d.key, st[d.key], st), key: d.key, tela: S.model.telaDe[d.block], alerta: LV.ehAlerta(d, st[d.key]) });
        });
        else if (it.type === 'grid') it.rows.forEach(function (r) {
          /* linhas do mesmo grupo (ex.: efetivos sem e com cargo em comissão) viram uma só no resumo, com a soma */
          if (r.resGrupo && !r.cgis && (!areaId || LV.naArea(r, areaId, l))) {
            var gr = out.filter(function (o) { return o.grupo === r.resGrupo; })[0];
            if (!gr) { gr = { r: r.resGrupo, grupo: r.resGrupo, tot: {}, key: r.cells[0] ? r.cells[0].key : null, tela: r.cells[0] ? S.model.telaDe[r.cells[0].block] : null }; out.push(gr); }
            r.cells.forEach(function (d) { var n = numOuNull(st[d.key]); if (n !== null) gr.tot[d.colLabel] = (gr.tot[d.colLabel] || 0) + n; });
            gr.v = Object.keys(gr.tot).map(function (c) { return c + ' ' + gr.tot[c]; }).join(', ');
            return;
          }
          if (!r.res || r.cgis || (areaId && !LV.naArea(r, areaId, l))) return;
          /* linha calculada (ex.: Total de prestadores): o Alterar leva ao primeiro campo de onde a soma vem */
          var c0 = r.cells[0], kAlt = c0 ? (c0.calc && c0.somaFrom && c0.somaFrom.length ? (c0.somaFrom.filter(function (k2) { var d2 = S.model.afields[k2] || S.model.fields[k2]; return d2 && (!areaId || LV.naArea(d2, areaId, l)); })[0] || null) : (c0.calc ? null : c0.key)) : null;
          out.push({ r: r.curto || r.label, v: valorGrade(r, st), key: kAlt, tela: c0 ? S.model.telaDe[c0.block] : null });
        });
      });
    });
    return out;
  }
  /* Pendências na conferência: etapa ainda não concluída vira UMA linha (com quantas respostas obrigatórias faltam e link para a primeira), na ordem da trilha */
  function agrupaPend(p, tr) {
    var naoConc = {}, cont = {}, primeiro = {}, out = [];
    p.forEach(function (x) { if (x.conclusao) naoConc[x.etapa] = true; });
    p.forEach(function (x) {
      if (x.falta && naoConc[x.etapa]) { cont[x.etapa] = (cont[x.etapa] || 0) + 1; if (!primeiro[x.etapa]) primeiro[x.etapa] = x; return; }
      out.push(x);
    });
    out = out.map(function (x) {
      if (!x.conclusao) return x;
      var n = cont[x.etapa] || 0, f = primeiro[x.etapa];
      /* tudo respondido e só falta concluir: abre na última tela da etapa, onde está o botão Concluir etapa */
      var etx = tr.filter(function (e) { return e.id === x.etapa; })[0], ult = etx ? telasDe(etx).length : 1;
      return { etapa: x.etapa, n: f ? f.n : ult, key: f ? f.key : null, conclusao: true,
        msg: x.msg.replace(/\.$/, '') + (n ? ' (' + LV.pl(n, 'resposta em branco', 'respostas em branco') + ')' : '') + '.' };
    });
    function pos(x) { for (var i = 0; i < tr.length; i++) if (tr[i].id === x.etapa) return i; return 999; }
    return out.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return pos(a.x) - pos(b.x) || a.i - b.i; }).map(function (o) { return o.x; });
  }
  /* posição da Conferência guardada na sessão da aba: sobrevive a recarregar a página */
  function posConfira(id) { try { var p = JSON.parse(sessionStorage.getItem('lv-confpos') || 'null'); return p && p.id === id ? p : null; } catch (e) { return null; } }
  var confTm = null;
  function guardaPosConfira() {
    clearTimeout(confTm); confTm = null;
    if (!S.vista || S.vista.id !== 'confira' || !S.cur || !document.querySelector('details.res-et')) return;
    var ab = {}; Array.prototype.forEach.call(document.querySelectorAll('details.res-et'), function (d) { ab[d.getAttribute('data-etapa')] = d.open; });
    try { sessionStorage.setItem('lv-confpos', JSON.stringify({ id: S.cur.id, y: Math.round(window.scrollY), ab: ab, ach: !!S.achAberto })); } catch (e) { /* sem sessionStorage: segue sem guardar */ }
  }
  window.addEventListener('scroll', function () { if (S.vista && S.vista.id === 'confira' && !confTm) confTm = setTimeout(guardaPosConfira, 250); }, { passive: true });
  window.addEventListener('pagehide', guardaPosConfira);
  document.addEventListener('visibilitychange', function () { if (document.hidden) guardaPosConfira(); });
  document.addEventListener('toggle', function (e) { if (e.target && e.target.matches && e.target.matches('details.res-et')) guardaPosConfira(); }, true);
  function vConfira() {
    var l = S.cur, vp = S.volta && S.volta.id === l.id ? S.volta.pos : null;
    if (vp && S.confY === undefined) { S.confY = vp.y; S.confAbertos = vp.ab || {}; S.achAberto = !!vp.ach; }   /* depois de recarga, a posição vem junto de lv-volta (sessionStorage) */
    var restaura = !!S.volta && S.confY !== undefined, yAntes = S.confY; S.volta = null; S.confPos = null; S.vista = null;
    /* página recarregada na própria Conferência (F5, ou o navegador derrubado ao abrir a câmera): volta ao ponto em que estava */
    if (!restaura && S.recarga) { var pm = posConfira(l.id); if (pm) { S.confY = yAntes = pm.y; S.confAbertos = pm.ab || {}; S.achAberto = !!pm.ach; restaura = true; } }
    S.recarga = false;
    if (l.situacao !== 'rascunho') return go('/lev/' + l.id + '/resumo');
    LV.deriva(l, S.fotos, S.model);
    l.passo = 'confira'; mark();
    var M = S.model, tr = trilha(), pAll = LV.pendencias(l, S.fotos, M), p = agrupaPend(pAll, tr), av = LV.avisos(l, S.fotos, M), ach = LV.achados(l, M);
    function href(x) { return hrefEtapa(l, x.etapa, x.n, x.key) + (x.key ? '&r=1' : '?r=1'); }
    /* guarda onde a pessoa estava na página para voltar ao mesmo ponto depois de "Alterar" ou "Ir ao campo" */
    function salvaPos() {
      S.confY = window.scrollY;
      S.confAbertos = {}; Array.prototype.forEach.call(document.querySelectorAll('details.res-et'), function (d) { S.confAbertos[d.getAttribute('data-etapa')] = d.open; });
      S.confPos = { y: S.confY, ab: S.confAbertos, ach: !!S.achAberto };
    }
    function lk(x, texto, extra) { return h('a', Object.assign({ class: 'lk', href: href(x), text: texto, onclick: salvaPos }, extra || {})); }
    var lista = null;
    if (p.length) lista = h('div', { class: 'alert err', id: 'pendencias' }, ico('alert'), h('div', { class: 'corpo' }, h('b', { id: 'npend', text: LV.pl(p.length, 'pendência', 'pendências') + ' para resolver antes de enviar:' }),
      p.map(function (x) { return h('div', { class: 'pend' }, h('span', { class: 't', text: x.msg }), lk(x, x.key ? 'Ir ao campo' : 'Abrir a etapa')); })));
    else lista = h('div', { class: 'alert okk', id: 'pendencias' }, ico('check'), h('div', { class: 'corpo' }, h('b', { id: 'npend', text: 'Sem pendências. Tudo o que é exigido está preenchido e os formatos estão válidos.' })));
    var listaAv = av.length ? h('div', { class: 'alert warn', id: 'avisos' }, ico('info'), h('div', { class: 'corpo' }, h('b', { text: 'Avisos (não impedem o envio):' }),
      av.map(function (x) { return h('div', { class: 'pend' }, h('span', { class: 't', text: x.msg }), lk(x, 'Ver')); }))) : null;
    /* achados agrupados por etapa: aparecem 5 e "Ver todos (N)" abre o resto */
    var MAXA = 5, grupos = [], idxG = {};
    ach.forEach(function (x) { var g = idxG[x.onde]; if (!g) { g = idxG[x.onde] = { onde: x.onde, itens: [] }; grupos.push(g); } g.itens.push(x); });
    var listaAch = null;
    if (ach.length) {
      var corpoAch = h('div', { id: 'achados-corpo' }), aberto = restaura && !!S.achAberto, btnAch = null;   /* ao voltar de Alterar, a lista fica como estava */
      var desenhaAch = function () {
        corpoAch.innerHTML = ''; var mostrados = 0;
        grupos.forEach(function (g) {
          var itens = aberto ? g.itens : g.itens.slice(0, Math.max(0, MAXA - mostrados)); if (!itens.length) return; mostrados += itens.length;
          corpoAch.appendChild(h('h3', { class: 'ach-grupo', text: g.onde + (aberto ? ' (' + g.itens.length + ')' : '') }));
          itens.forEach(function (x) {
            corpoAch.appendChild(h('div', { class: 'ach' }, h('div', { class: 'ach-tx' }, h('span', { class: 'ach-q', text: x.label }), h('span', { class: 'ach-v', text: LV.clean(x.valor) })), lk(x, 'Ver', { 'data-ach': x.code })));
          });
        });
        if (btnAch) { btnAch.textContent = aberto ? 'Mostrar menos' : 'Ver todos (' + ach.length + ')'; btnAch.setAttribute('aria-expanded', aberto ? 'true' : 'false'); }
      };
      if (ach.length > MAXA) btnAch = h('button', { type: 'button', class: 'btn sec sm', id: 'btn-achados-todos', 'aria-expanded': 'false', 'aria-controls': 'achados-corpo', onclick: function () { aberto = !aberto; S.achAberto = aberto; desenhaAch(); } });
      desenhaAch();
      listaAch = h('section', { class: 'achados', id: 'achados' }, h('h2', { id: 'achados-tit', text: 'Achados (' + ach.length + ')' }), corpoAch, btnAch);
    }
    var comAchado = {}, comPend = {};
    ach.forEach(function (x) { comAchado[x.etapa] = true; });
    p.forEach(function (x) { comPend[x.etapa] = true; });
    var cards = tr.filter(function (e) { return e.tipo !== 'conf'; }).map(function (et) {
      var est = LV.etapaEstado(l, et, M), pr = etapaProg(l, et), res = resumoEtapa(l, et), dl = h('dl', { class: 'kv' });
      var semNada = et.id !== 'fotos' && res.length > 0 && res.every(function (x) { return x.v === undefined || x.v === ''; });
      if (!semNada) res.forEach(function (x) {
        var vtxt = x.v === undefined || x.v === '' ? 'Sem resposta' : LV.clean(String(x.v));
        dl.appendChild(h('dt', { text: x.r }));
        /* cada resposta tem o seu "Alterar": leva à tela daquela pergunta e volta para cá no mesmo ponto */
        dl.appendChild(h('dd', { 'data-key-res': x.key || '' }, h('span', { class: 'val', text: vtxt }), x.alerta ? tagAlerta('Achado') : null,
          x.key && x.tela ? h('a', { class: 'alt-row', href: href({ etapa: et.id, n: x.tela.n, key: x.key }), 'data-alterar-key': x.key, 'aria-label': 'Alterar ' + x.r, onclick: salvaPos, text: 'Alterar' }) : null));
      });
      var contTxt = pr.f + ' de ' + LV.pl(pr.t, 'pergunta respondida', 'perguntas respondidas');
      if (et.id === 'fotos') {
        var fpad = (M.calcs.foto_feita || []).filter(function (k) { return LV.visivel(M.fields[k], l.dados); });
        var tot = fpad.length, feitas = fpad.filter(function (k) { return l.dados[k] === 'Feita'; }).length, falta = tot - feitas;
        var J = l.foto_just || {}, semMotivo = fpad.filter(function (k) { return l.dados[k] !== 'Feita' && !String(J[M.fields[k].code] || '').trim(); }).length;
        contTxt = feitas + ' de ' + tot + ' fotos padrão';
        if (falta) { dl.appendChild(h('dt', { text: 'Fotos que faltam' })); dl.appendChild(h('dd', null, h('span', { class: 'val', text: String(falta) }), tagAlerta(semMotivo ? (falta === 1 ? 'Falta 1 foto' : 'Faltam ' + falta + ' fotos') : 'Justificado'))); }
        dl.appendChild(h('dt', { text: 'Total de fotos' })); dl.appendChild(h('dd', { text: String(S.fotos.length) }));
      }
      /* "Alterar a etapa" abre na tela da primeira resposta que o cartão mostra */
      var prim = res.filter(function (x) { return x.tela; })[0], telaAlt = prim ? prim.tela.n : 1;
      /* recolhido; abre sozinho só quando a etapa tem achado ou pendência (ou se a pessoa o tinha aberto antes de tocar em Alterar) */
      var abre = !!comPend[et.id] || (restaura && !!(S.confAbertos || {})[et.id]);
      /* fechado: uma linha só, título e situação (o achado já está resumido na lista de achados lá em cima) */
      var det = h('details', { class: 'res-et', 'data-etapa': et.id, open: abre ? true : null },
        h('summary', { class: 'cab' }, h('h2', { text: et.title }),
          h('span', { class: 'cab-tags' }, comPend[et.id] ? h('span', { class: 'tag pend-tag' }, ico('alert', 'sm'), 'Pendência') : (comAchado[et.id] ? tagAlerta('Achado') : tag(est)))),
        h('div', { class: 'res-corpo' }, h('p', { class: 'cont', text: contTxt }), semNada ? h('p', { class: 'hint sem-resp', text: 'Etapa sem respostas' }) : (res.length || et.id === 'fotos' ? dl : null),
          h('a', { class: 'alt', 'data-alterar': et.id, href: hrefEtapa(l, et.id, telaAlt) + '?r=1', 'aria-label': 'Alterar ' + et.title, onclick: salvaPos }, ico('edit', 'sm'), 'Alterar a etapa')));
      return det;
    });
    var tem = S.fotos.length > 0;
    var chk = h('input', { type: 'checkbox', id: 'chk-rostos' });
    var fmsg = h('p', { class: 'errmsg', id: 'fin-msg', role: 'alert' });
    var chkLab = h('label', { class: 'chk', id: 'chk-lab' }, chk, h('span', { text: 'Confirmo que os rostos e as placas de veículos foram cobertos em todas as fotos.' }));
    chk.addEventListener('change', function () { if (chk.checked) { fmsg.textContent = ''; chkLab.classList.remove('hl'); } });
    function tenta() {
      if (p.length) { fmsg.textContent = 'Resolva antes ' + (p.length === 1 ? 'a pendência' : 'as ' + p.length + ' pendências') + ' da lista no alto da página.'; document.getElementById('pendencias').scrollIntoView({ block: 'start' }); return; }
      if (tem && !chk.checked) { fmsg.textContent = 'Falta marcar a confirmação das fotos, logo acima.'; chkLab.classList.add('hl'); chkLab.scrollIntoView({ block: 'center' }); return; }
      fmsg.textContent = ''; finaliza();
    }
    var btn = h('button', { type: 'button', class: 'btn principal', id: 'btn-finalizar', onclick: tenta }, ico('send'), 'Enviar');
    function hhmm(iso) { return LV.isoParaMin(iso).slice(11); }
    function finaliza() {
      btn.disabled = true; btn.classList.add('carregando');
      LV.normalizaNumeros(l, S.model);
      var agora = LV.agoraHora(), atualFim = l.dados.c1_20;
      var doApp = !atualFim || (l.auto_fim ? atualFim === l.auto_fim : (!!l.finalizado_em && atualFim === hhmm(l.finalizado_em)));
      var noDia = !l.dados.c1_18 || l.dados.c1_18 === LV.hojeBr();
      if (doApp && noDia) { l.dados.c1_20 = agora; l.auto_fim = agora; }
      var agoraIso = new Date().toISOString();
      if (!l.primeira_finalizacao_em) l.primeira_finalizacao_em = agoraIso;
      l.versao_app = LV.APP_VERSION;
      l.situacao = 'finalizado'; l.finalizado_em = agoraIso; l.tentativas = 0; l.proxima_tentativa = null; l.ultimo_erro = '';
      l.pdf = LV.novoEstadoPdf(l);
      if (l.antes_correcao) { delete l.antes_correcao; LV.db.delAnexo(l.id + AID_FOTOS_ANTES).catch(function () {}); }   /* a correção foi reenviada: a cópia do estado anterior não serve mais */
      LV.deriva(l, S.fotos, S.model);
      LV.getConfig().then(function (c) { if (c.url && c.token) l.situacao = 'aguardando'; }).then(save).then(function () {
        go('/lev/' + l.id + '/resumo'); LV.enviarPendentes(true);
        LV.garantePdf(l).catch(function () { /* o envio tenta de novo */ });
      });
    }
    var ult = tr[tr.length - 2];
    var faixa = S.faixaOk ? faixaOkEl(S.faixaOk) : null; S.faixaOk = '';
    render([topbar({ titulo: 'Conferência', sub: 'Etapa ' + tr.length + ' de ' + tr.length, voltar: '/', mapa: true, pct: 100 }),
      h('main', { class: 'wrap' }, faixa, h('h1', { text: 'Confira antes de enviar' }), h('p', { class: 'lead', text: l.unidade.nome + '. Toque em Alterar para corrigir uma resposta.' }),
        l.antes_correcao && (l.enviado_em || l.antes_correcao.enviado_em) ? h('div', { class: 'alert warn', id: 'corr-ja-enviado', role: 'status' }, ico('alert'), h('div', { class: 'corpo', text: 'Correção de levantamento já enviado. O enviado continua valendo na CGIS até você reenviar.' })) : null,
        h('p', { class: 'alert warn net-note', id: 'net-note', hidden: navigator.onLine }, ico('wifioff'), h('span', { text: 'Sem internet: o envio fica na fila.' })),
        listaAch, lista, listaAv, h('h2', { class: 'sec-etapas', text: 'Respostas por etapa' }), cards, tem ? chkLab : null, fmsg),
      rodape(btnLink('btn-ant', hrefEtapa(l, ult.id, telasDe(ult).length), 'Voltar', 'sec', 'back'), btn)], true);
    S.vista = { id: 'confira', n: 1, telas: 1 };
    if (restaura && yAntes) window.scrollTo(0, yAntes);   /* voltou de Alterar ou de Ir ao campo: mesmo ponto da página */
  }

  /* ---------- Enviado ---------- */
  function apagaDoAparelho(l) {
    return LV.confirma({ titulo: 'Apagar do aparelho?', texto: l.situacao === 'enviado' ? 'O levantamento já foi enviado. Só a cópia deste aparelho será apagada.' : 'Este levantamento ainda não foi enviado. Se apagar, os dados serão perdidos.', ok: 'Apagar', perigo: true }).then(function (sim) {
      if (!sim) return;
      return LV.db.delFotosDe(l.id).then(function () { return LV.db.delAnexosDe(l.id); }).then(function () { return LV.db.delLev(l.id); }).then(function () { S.cur = null; go('/'); });
    });
  }
  function vResumo() {
    var l = S.cur; S.vista = null;
    var info = h('p', { class: 'hint', id: 'rs-msg', role: 'status' });
    var mini = h('input', { type: 'checkbox', id: 'chk-mini', checked: true });
    function pdf(modo) {
      info.textContent = 'Gerando PDF...';
      LV.pdfDoLevantamento(l, mini.checked).then(function (blob) {
        var nome = ((l.unidade.id || 'unidade') + ' Levantamento ' + (l.dados.c1_18 || '').replace(/\//g, '-')).replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '_') + '.pdf';
        var file = new File([blob], nome, { type: 'application/pdf' });
        info.textContent = 'PDF gerado: ' + nome + ' (' + Math.round(blob.size / 1024) + ' KB)';
        if (modo === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: nome }).catch(function (e) { if (e && e.name !== 'AbortError') baixa(blob, nome); });
        }
        baixa(blob, nome);
      }).catch(function (e) { info.textContent = 'Erro ao gerar o PDF: ' + (e && e.message || e); });
    }
    function baixa(blob, nome) {
      var u = URL.createObjectURL(blob), a = h('a', { href: u, download: nome }); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
    }
    var nf = S.fotos.length, ne = S.fotos.filter(function (f) { return f.enviada; }).length;
    function motivo(cod) { var m = LV.msgErro(cod).replace(/\.$/, ''); return m.charAt(0).toLowerCase() + m.slice(1); }
    var p = l.pdf, pdfTxt = !p ? 'PDF: aguardando envio' : (p.estado === 'enviado' ? 'PDF: enviado à CGIS em ' + fmtDataHora(p.enviado_em) :
      (p.estado === 'erro' ? 'PDF: ainda não enviado (' + motivo(p.erro) + '). O aplicativo tenta de novo sozinho.' : 'PDF: aguardando envio'));
    var enviado = l.situacao === 'enviado', fotosCaminho = enviado && ne < nf;
    var titulo = fotosCaminho ? 'Enviado, fotos a caminho (' + ne + ' de ' + nf + ')' : (enviado ? 'Levantamento enviado' : (l.situacao === 'aguardando' ? 'Aguardando envio' : 'Pronto para enviar'));
    var sub = fotosCaminho ? 'Os dados já chegaram à CGIS. As fotos seguem sozinhas ' + (navigator.onLine ? 'na próxima tentativa.' : 'quando houver internet.') : (enviado ? 'Recebido pelo servidor da CGIS.' : 'O aplicativo envia sozinho quando houver internet.');
    var cod = String(l.id || '').slice(-8).toUpperCase();
    var fErro = (S.fotos.filter(function (f) { return !f.enviada && f.erro; })[0] || {}).erro || '';
    var soFotos = fotosCaminho && (!p || p.estado === 'enviado');
    render([topbar({ titulo: enviado ? 'Enviado' : 'Levantamento', voltar: '/' }), h('main', { class: 'wrap' },
      h('div', { class: 'alert ' + (fotosCaminho ? 'warn' : (enviado ? 'okk' : 'info')), id: 'rs-aviso' }, ico(enviado && !fotosCaminho ? 'check' : 'clock'), h('div', { class: 'corpo' },
        h('b', { id: 'rs-titulo', text: titulo }), h('div', { text: sub }), fotosCaminho && fErro ? h('div', { id: 'rs-foto-erro', text: 'Fotos ainda não enviadas: ' + motivo(fErro).replace(/^./, function (m) { return m.toUpperCase(); }) + '.' }) : null)),
      h('h1', { text: l.unidade.nome }),
      h('section', { class: 'info-card' }, h('dl', { class: 'kv' },
        h('dt', { text: 'Situação' }), h('dd', null, h('span', { id: 'rs-status' }, tag(l.situacao))),
        h('dt', { text: 'Visita' }), h('dd', { text: l.dados.c1_18 || '' }),
        h('dt', { text: 'Finalizado' }), h('dd', { text: fmtDataHora(l.finalizado_em) }),
        l.enviado_em ? [h('dt', { text: 'Enviado' }), h('dd', { text: fmtDataHora(l.enviado_em) })] : null,
        h('dt', { text: 'Fotos' }), h('dd', { id: 'rs-fotos', text: nf ? ne + ' de ' + nf + (nf === 1 ? ' enviada' : ' enviadas') : 'Nenhuma foto' }),
        h('dt', { text: 'PDF' }), h('dd', { id: 'rs-pdf', 'data-estado': p ? p.estado : 'pendente', text: pdfTxt.replace(/^PDF: /, '') }),
        h('dt', { text: 'Código' }), h('dd', { id: 'rs-codigo', text: cod })),
        l.ultimo_erro && !enviado ? h('p', { class: 'errmsg', id: 'rs-erro', text: 'Último erro de envio: ' + LV.msgErro(l.ultimo_erro) + (l.proxima_tentativa ? ' (nova tentativa automática após ' + fmtDataHora(l.proxima_tentativa) + ')' : '') }) : null),
      !enviado || (p && p.estado !== 'enviado') || fotosCaminho ? h('button', { type: 'button', class: 'btn principal', id: 'btn-enviar', text: soFotos ? 'Enviar fotos agora' : 'Enviar agora', onclick: function () { enviarAgora(info, soFotos); } }) : null,
      h('button', { type: 'button', class: 'btn sec', id: 'btn-corrigir', onclick: function () { corrigir(l.id); } }, ico('edit'), 'Corrigir'),
      h('p', { class: 'hint', text: 'Corrigir reabre este levantamento. Ao enviar de novo, a planilha é atualizada na mesma linha.' }),
      h('section', { class: 'info-card' }, h('h2', { text: 'PDF do levantamento' }),
        h('label', { class: 'chk' }, mini, h('span', { text: 'Incluir miniaturas das fotos no PDF' })),
        navigator.canShare ? h('button', { type: 'button', class: 'btn', id: 'btn-share', text: 'Compartilhar PDF', onclick: function () { pdf('share'); } }) : null,
        h('button', { type: 'button', class: navigator.canShare ? 'btn sec' : 'btn', id: 'btn-pdf', text: 'Baixar PDF', onclick: function () { pdf('down'); } }), info,
        h('p', { class: 'hint', text: 'O PDF segue sozinho para a CGIS.' })),
      h('a', { class: 'btn sec', href: '#/', text: 'Voltar ao início' }),
      h('button', { type: 'button', class: 'lk-rem apagar', id: 'btn-apagar', text: 'Apagar do aparelho', onclick: function () { apagaDoAparelho(l); } }))]);
  }

  /* ---------- levantamento de versão anterior ---------- */
  function vAnterior() {
    var l = S.cur, info = h('p', { class: 'hint', id: 'rs-msg', role: 'status' });
    var pode = l.situacao === 'finalizado' || l.situacao === 'aguardando';
    render([topbar({ titulo: 'Versão anterior', voltar: '/' }), h('main', { class: 'wrap' },
      h('h1', { text: 'Levantamento de versão anterior' }), h('p', { class: 'lead', text: l.unidade.nome || '' }),
      h('p', null, h('span', { id: 'rs-status' }, tag(l.situacao))),
      h('div', { class: 'alert warn' }, ico('info'), h('div', { class: 'corpo', id: 'ant-msg', text: pode ? 'Este levantamento foi feito em uma versão anterior do aplicativo e não pode mais ser editado. Ele ainda pode ser enviado como está.' : (l.situacao === 'enviado' ? 'Este levantamento foi feito em uma versão anterior do aplicativo e não pode mais ser editado. Já foi recebido pelo servidor.' : 'Este rascunho foi feito numa versão anterior do aplicativo e não pode ser aberto. Apague e comece de novo.') })),
      l.ultimo_erro && l.situacao !== 'enviado' ? h('p', { class: 'errmsg', text: 'Último erro de envio: ' + LV.msgErro(l.ultimo_erro) }) : null,
      pode ? h('button', { type: 'button', class: 'btn', id: 'btn-enviar', text: 'Enviar agora', onclick: function () { enviarAgora(info); } }) : null, info,
      h('a', { class: 'btn sec', href: '#/', text: 'Voltar ao início' }),
      h('button', { type: 'button', class: l.situacao === 'rascunho' ? 'btn' : 'lk-rem apagar', id: 'btn-apagar', text: l.situacao === 'rascunho' ? 'Apagar este rascunho' : 'Apagar do aparelho', onclick: function () { apagaDoAparelho(l); } }))]);
  }

  /* ---------- inicialização ---------- */
  function carrega(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.text(); }).then(function (t) { return JSON.parse(t.replace(/[\u2013\u2014]/g, '-')); });
  }
  function normUnidades(lst) {
    return (Array.isArray(lst) ? lst : (lst && lst.unidades) || []).filter(function (u) { return u && u.id && u.nome; }).map(function (u) {
      var o = Object.assign({}, u);
      ['tipo', 'municipio', 'endereco', 'horario', 'zona', 'conf'].forEach(function (k) { o[k] = o[k] === undefined || o[k] === null ? '' : String(o[k]); });
      ['servicos_site', 'postos'].forEach(function (k) { o[k] = Array.isArray(o[k]) ? o[k] : (o[k] ? [String(o[k])] : []); });
      o.listada = true; return o;
    });
  }
  function registraSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      S.swReg = reg;
      function aviso() { S.updPronto = true; var b = document.getElementById('upd'); if (b) b.hidden = false; }
      if (reg.waiting && navigator.serviceWorker.controller) aviso();
      reg.addEventListener('updatefound', function () {
        var nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', function () { if (nw.state === 'installed' && navigator.serviceWorker.controller) aviso(); });
      });
      setInterval(function () { reg.update().catch(function () {}); }, 3600000);
    }).catch(function () {});
    var recarregou = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (recarregou || !S.tinhaController) return; recarregou = true; location.reload(); });
    S.tinhaController = !!navigator.serviceWorker.controller;
  }
  function boot() {
    $app = document.getElementById('app');
    LV.aoBloquearBanco = function () { if (!S.model) $app.textContent = 'Para terminar a atualização, feche as outras janelas ou abas deste aplicativo. Esta tela continua sozinha.'; };
    Promise.all([carrega('spec.json'), carrega('unidades_app.json'), LV.db.getMeta('perfil'), LV.db.getMeta('listas')]).then(function (a) {
      S.model = LV.model = LV.buildModel(a[0]); S.unidades = normUnidades(a[1]); S.perfil = a[2] || null; LV.aplicaListas(S.model, a[3]);
      window.LVAPP = S;
      registraSW();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      window.addEventListener('hashchange', route);
      S.primeiraRota = true;
      try { route(); LV.iniciaFila(); LV.reconfereCodigo(true); listasSilencioso(); } catch (e) { erroTela(e); }
      document.documentElement.setAttribute('data-pronto', '1');
      if (window.LVSplashPronto) window.LVSplashPronto();
    }).catch(function (e) { erroTela(e); if (window.LVSplashPronto) window.LVSplashPronto(); });
  }
  window.addEventListener('error', function (ev) { if (!document.documentElement.getAttribute('data-pronto') && $app && /Carregando/.test($app.textContent || '')) erroTela(ev && ev.error || ev && ev.message); });
  document.addEventListener('DOMContentLoaded', boot);
})();
