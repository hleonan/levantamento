/* Interface do aplicativo. Sem frameworks, sem CDN. */
(function () {
  var LV = window.LV;
  var S = { model: null, unidades: [], perfil: null, cur: null, fotos: [], saveTimer: null, urls: [], swReg: null };
  var $app;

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
  function toast(msg, ms) {
    Array.prototype.forEach.call(document.querySelectorAll('.toast'), function (x) { x.remove(); }); /* um aviso de cada vez */
    if (!msg) return;
    var t = h('div', { class: 'toast', role: 'status', text: msg }); document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 3500);
  }
  function fmtDataHora(iso) { if (!iso) return ''; var d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  var STATUS = { rascunho: 'Rascunho', finalizado: 'Finalizado', enviado: 'Enviado', aguardando: 'Aguardando envio' };

  /* ---------- salvamento ---------- */
  function mark() {
    var el = document.getElementById('saveind'); if (el) el.textContent = 'Salvando...';
    clearTimeout(S.saveTimer); S.saveTimer = setTimeout(save, 200);
  }
  function save() {
    clearTimeout(S.saveTimer); S.saveTimer = null;
    if (!S.cur) return Promise.resolve();
    S.cur.atualizado_em = new Date().toISOString();
    return LV.db.putLev(S.cur).then(function () {
      var el = document.getElementById('saveind'); if (el) el.textContent = 'Salvo ' + LV.agoraHora();
    });
  }
  function flush() { if (S.saveTimer) return save(); return Promise.resolve(); }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  /* ---------- cabecalho e estado de rede ---------- */
  function topbar(titulo, voltar) {
    var ft = S.model && S.model.spec.teste;
    return h('header', { class: 'top' }, h('div', { class: 'toprow' },
      voltar ? h('a', { class: 'back', href: '#' + voltar, 'aria-label': 'Voltar', text: '‹' }) : null,
      h('div', { class: 'tt', text: titulo || 'Levantamento' }),
      h('span', { id: 'netpill', class: 'pill ' + (navigator.onLine ? 'on' : 'off'), text: navigator.onLine ? 'Com internet' : 'Sem internet' })),
      ft && ft.ativo ? h('div', { class: 'faixa-teste', text: ft.texto }) : null);
  }
  function atualizaRede() {
    var p = document.getElementById('netpill'); if (!p) return;
    p.className = 'pill ' + (navigator.onLine ? 'on' : 'off'); p.textContent = navigator.onLine ? 'Com internet' : 'Sem internet';
  }
  window.addEventListener('online', atualizaRede); window.addEventListener('offline', atualizaRede);

  function render(nodes) {
    $app.innerHTML = ''; add($app, nodes); window.scrollTo(0, 0);
    var b = document.getElementById('upd'); if (b && S.updPronto) b.hidden = false;
  }

  /* ---------- roteador ---------- */
  function revogaUrls() { S.urls.forEach(function (u) { URL.revokeObjectURL(u); }); S.urls = []; }
  function route() {
    revogaUrls();
    flush().then(function () {
      var raw = location.hash.slice(1) || '/', q = {}, i = raw.indexOf('?');
      if (i >= 0) { raw.slice(i + 1).split('&').forEach(function (p) { var kv = p.split('='); q[kv[0]] = decodeURIComponent(kv[1] || ''); }); raw = raw.slice(0, i); }
      var p = raw.split('/').filter(Boolean);
      if (!S.perfil && p[0] !== 'ident') return go('/ident');
      if (!p.length) return vHome();
      if (p[0] === 'ident') return vIdent();
      if (p[0] === 'config') return vConfig();
      if (p[0] === 'ajuda') return vAjuda();
      if (p[0] === 'novo') return vNovo();
      if (p[0] === 'lev' && p[1]) return abre(p[1]).then(function (l) {
        if (!l) return go('/');
        if (l.versao_instrumento !== S.model.spec.version) return vAnterior();
        if (p[2] === 'b') return vBloco(p[3] || '1', q.f);
        if (p[2] === 'areas') return vAreas();
        if (p[2] === 'a') return vArea(p[3], +p[4] || 1, q.f);
        if (p[2] === 'finalizar') return vFinalizar();
        if (p[2] === 'resumo') return vResumo();
        return go(l.situacao === 'rascunho' ? '/lev/' + l.id + '/' + (l.passo || 'b/1') : '/lev/' + l.id + '/resumo');
      });
      go('/');
    });
  }

  function abre(id) {
    return Promise.all([LV.db.getLev(id), LV.db.fotosDe(id)]).then(function (a) {
      S.cur = a[0] || null; S.fotos = a[1] || [];
      if (S.cur && S.cur.situacao === 'rascunho' && S.cur.versao_instrumento === S.model.spec.version) LV.deriva(S.cur, S.fotos, S.model);
      return S.cur;
    });
  }
  function recarregaFotos() { return LV.db.fotosDe(S.cur.id).then(function (f) { S.fotos = f; }); }

  /* ---------- progresso ---------- */
  function contaItens(items, store, areaId) {
    var f = 0, t = 0;
    function cont(d) {
      if (d.calc || (areaId && !LV.naArea(d, areaId)) || !LV.visivel(d, store)) return;
      t++; var v = store[d.key]; if (v !== undefined && v !== '') f++;
    }
    items.forEach(function (it) {
      if (it.type === 'fields') it.rows.forEach(function (d) { if (!d.cgis) cont(d); });
      else if (it.type === 'grid') it.rows.forEach(function (r) { if (!areaId || !r.areas || r.areas.indexOf(areaId) >= 0) r.cells.forEach(cont); });
    });
    return { f: f, t: t };
  }
  function blocoProg(b, l) { return contaItens(b.items, l.dados, null); }
  function areaProg(l, id) {
    var f = 0, t = 0, D = (l.areas && l.areas[id] && l.areas[id].dados) || {};
    S.model.parts.forEach(function (pt) { var r = contaItens(pt.items, D, id); f += r.f; t += r.t; });
    return { f: f, t: t };
  }
  function progTotal(l) {
    var f = 0, t = 0;
    S.model.blocks.forEach(function (b) { var p = blocoProg(b, l); f += p.f; t += p.t; });
    LV.areasMarcadas(l, S.model).forEach(function (id) { var p = areaProg(l, id); f += p.f; t += p.t; });
    return t ? Math.round(100 * f / t) : 0;
  }
  function barra(pct) { return h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('div', { style: 'width:' + pct + '%' })); }

  /* ---------- listas do servidor e utilidades ---------- */
  function listasSilencioso() {
    if (!navigator.onLine) return;
    LV.getConfig().then(function (c) { if (c.url && c.token) return LV.atualizaListas().then(function () { return LV.db.getMeta('listas'); }).then(function (l) { LV.aplicaListas(S.model, l); }); }).catch(function () {});
  }
  window.addEventListener('online', listasSilencioso);
  function usuarioTxt(perf) { return perf.nome + (perf.idf ? ', ID ' + perf.idf : ''); }
  function ctxOpc() { return { lists: S.model.lists, municipio: S.cur ? (S.cur.dados.c1_06 || (S.cur.unidade || {}).municipio || '') : '' }; }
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
  function msgTamanho(cod) {
    var n = LV.normCodigo(cod).length;
    return n > 12 ? 'O código de acesso tem 12 letras e números, no formato XXXX-XXXX-XXXX. O que foi digitado tem ' + n + '. Apague o que estiver a mais (o nome, por exemplo).' : '';
  }

  /* ---------- Identificacao ---------- */
  function vIdent() {
    LV.defaultConfig().then(function (def) {
      var nome = h('input', { id: 'in-nome', type: 'text', autocomplete: 'name', value: (S.perfil && S.perfil.nome) || '' });
      var idf = h('input', { id: 'in-idf', type: 'text', autocomplete: 'off', value: (S.perfil && S.perfil.idf) || '' });
      var perfil = h('select', { id: 'in-perfil' }, h('option', { value: 'Supervisor Regional', text: 'Supervisor Regional' }), h('option', { value: 'AVA', text: 'AVA (Agente de Verificação do Atendimento)' }));
      if (S.perfil) perfil.value = S.perfil.perfil;
      var cod = campoCodigo('in-codigo');
      var url = def.backend_url ? null : h('input', { id: 'in-url', type: 'url', placeholder: 'https://script.google.com/macros/s/.../exec', autocapitalize: 'off' });
      var msg = h('p', { class: 'msg', id: 'ident-msg' });
      var btn = h('button', { class: 'btn', id: 'btn-entrar', text: 'Entrar' });
      LV.getConfig().then(function (c) { if (!cod.value) cod.value = LV.fmtCodigo(c.token || ''); if (url && !url.value) url.value = c.url || ''; });
      function entrar() {
        if (!nome.value.trim()) { msg.textContent = 'Informe seu nome completo.'; return; }
        if (!LV.normCodigo(cod.value)) { msg.textContent = 'Informe o código de acesso fornecido pela CGIS.'; return; }
        var mt = msgTamanho(cod.value); if (mt) { msg.textContent = mt; return; }
        var perf = { nome: nome.value.trim(), idf: idf.value.trim(), perfil: perfil.value };
        var cfg = { url: url ? url.value.trim() : '', token: LV.fmtCodigo(cod.value) };
        var teste = { url: cfg.url || def.backend_url || '', token: cfg.token };
        msg.textContent = 'Verificando...'; btn.disabled = true;
        var fim = function (estado, aviso) {
          cfg.estado_codigo = estado;
          return LV.db.setMeta('perfil', perf).then(function () { return LV.db.setMeta('config', cfg); }).then(function () {
            S.perfil = perf; if (aviso) toast(aviso, 5000); listasSilencioso(); go('/');
          });
        };
        if (!navigator.onLine) return fim('pendente');
        if (!teste.url) return fim('pendente', 'Endereço do servidor não informado: o envio ficará pendente.');
        LV.ping(teste).then(function (j) {
          if (j.token_valido === false) { msg.textContent = MSG_RECUSADO; btn.disabled = false; return; }
          if (j.token_limpo) cfg.token = LV.fmtCodigo(j.token_limpo);
          return fim(j.token_valido === true ? 'ok' : 'pendente');
        }, function () { return fim('pendente'); });
      }
      btn.addEventListener('click', entrar);
      render([topbar('Primeiro acesso'), h('main', { class: 'wrap' },
        h('div', { class: 'card' },
          h('h1', { text: 'Identificação' }),
          h('p', { text: 'Estes dados ficam só neste aparelho e identificam quem fez o levantamento.' }),
          h('label', { for: 'in-nome', text: 'Seu nome completo' }), nome,
          h('label', { for: 'in-idf', text: 'ID funcional (se tiver)' }), idf,
          h('label', { for: 'in-perfil', text: 'Perfil' }), perfil,
          h('label', { for: 'in-codigo', text: 'Código de acesso (fornecido pela CGIS)' }), cod, cod._aviso,
          url ? [h('label', { for: 'in-url', text: 'Endereço do servidor' }), url] : null,
          msg, btn))]);
    });
  }

  /* ---------- Configuracoes ---------- */
  function vConfig() {
    var url = h('input', { id: 'cf-url', type: 'url', autocapitalize: 'off', placeholder: 'https://script.google.com/macros/s/.../exec' });
    var cod = campoCodigo('cf-codigo');
    var nome = h('input', { id: 'cf-nome', type: 'text', value: S.perfil.nome });
    var idf = h('input', { id: 'cf-idf', type: 'text', autocomplete: 'off', value: S.perfil.idf || '' });
    var perfil = h('select', { id: 'cf-perfil' }, h('option', { value: 'Supervisor Regional', text: 'Supervisor Regional' }), h('option', { value: 'AVA', text: 'AVA' }));
    perfil.value = S.perfil.perfil;
    var msg = h('p', { class: 'msg', id: 'cf-msg' });
    var info = h('p', { class: 'hint', id: 'cf-listas' });
    function listasTxt() {
      LV.db.getMeta('listas').then(function (l) {
        var n = (S.model.lists.empresas || []).length;
        info.textContent = l && l.dados ? 'Lista de empresas: ' + n + ' item(ns), atualizada em ' + fmtDataHora(l.em) + '.' : 'Lista de empresas: a que vem no aplicativo (' + n + ' item(ns)).';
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
    render([topbar('Configurações', '/'), h('main', { class: 'wrap' }, h('div', { class: 'card' },
      h('label', { for: 'cf-nome', text: 'Nome completo' }), nome,
      h('label', { for: 'cf-idf', text: 'ID funcional (se tiver)' }), idf,
      h('label', { for: 'cf-perfil', text: 'Perfil' }), perfil,
      h('label', { for: 'cf-codigo', text: 'Código de acesso' }), cod, cod._aviso, msg,
      h('button', { class: 'btn', id: 'cf-salvar', text: 'Salvar e conferir', onclick: salvar }),
      h('button', { class: 'btn sec', id: 'cf-listas-btn', text: 'Atualizar listas', onclick: function () {
        msg.textContent = 'Baixando listas...';
        LV.atualizaListas().then(function () { return LV.db.getMeta('listas'); }).then(function (l) { LV.aplicaListas(S.model, l); msg.textContent = 'Listas atualizadas.'; listasTxt(); })
          .catch(function (e) { msg.textContent = LV.msgErro(e && e.codigo || (e && e.message)) || 'Não foi possível atualizar as listas.'; });
      } }), info,
      h('details', { class: 'grp' }, h('summary', { text: 'Avançado' }),
        h('label', { for: 'cf-url', text: 'Endereço do servidor (deixe em branco para usar o do aplicativo)' }), url),
      h('p', { class: 'hint', text: 'Versão ' + LV.APP_VERSION + ' | lista de unidades: ' + S.unidades.length + ' unidade(s).' })))]);
  }

  /* ---------- Ajuda ---------- */
  function vAjuda() {
    var sp = S.model.spec;
    render([topbar('Ajuda', '/'), h('main', { class: 'wrap' },
      h('div', { class: 'card' }, h('h1', { text: sp.howto.title }), sp.howto.items.map(function (i) { return h('p', null, h('b', { text: i[0] + ': ' }), LV.clean(i[1])); })),
      h('div', { class: 'card' }, h('h1', { text: 'Regras de conduta' }), sp.intro.rules.map(function (i) { return h('p', null, h('b', { text: i[0] + ': ' }), LV.clean(i[1])); })),
      h('div', { class: 'card' }, h('h1', { text: 'Neste aplicativo' }),
        h('p', { text: 'Tudo é salvo no aparelho a cada alteração. Sem internet, o levantamento e o PDF funcionam normalmente; o envio acontece sozinho quando a conexão voltar. O aplicativo grava as horas, a localização do celular e as somas: não precisa preencher. Marque no Bloco 1 as áreas que funcionam no local: cada área tem a sua avaliação, aberta uma de cada vez, e o imóvel é avaliado uma só vez, no Bloco 2. Algumas perguntas só aparecem conforme a resposta anterior. Nunca registre nome, documento, CPF ou placa de quem é atendido. As fotos podem ser tiradas pela câmera ou escolhidas na galeria do celular; cubra os rostos e as placas de veículos em cada foto antes de salvar. Depois de enviar, o botão Corrigir reabre o levantamento. O código de acesso tem 12 letras e números e pode ser digitado em maiúsculas ou minúsculas, com ou sem hífen. Não digite o nome junto com o código.' })))]);
  }

  /* ---------- Home ---------- */
  function faixaCodigo(c) {
    if (c.estado_codigo === 'recusado') return h('a', { class: 'faixa verm', id: 'faixa-recusado', href: '#/config', text: 'Código de acesso recusado. Toque aqui para corrigir. Seus levantamentos continuam guardados no aparelho.' });
    if (c.estado_codigo === 'pendente') return h('div', { class: 'faixa amar', id: 'faixa-pendente', text: 'Código de acesso ainda não conferido. Será conferido quando houver internet.' });
    return null;
  }
  /* a tela inicial e a rota vazia ('', '#' ou '#/') */
  function naInicial() { return !location.hash.slice(1).split('?')[0].split('/').filter(Boolean).length; }
  function vHome() {
    Promise.all([LV.db.allLev(), LV.getConfig()]).then(function (a) {
      /* a leitura do banco demora um instante: se nesse meio-tempo a pessoa abriu outra tela, a lista nao pode se desenhar por cima dela */
      if (!naInicial()) return;
      var ls = a[0], cfg = a[1];
      ls.sort(function (a, b) { return (b.criado_em || '') < (a.criado_em || '') ? -1 : 1; });
      var pend = ls.filter(function (l) { return l.situacao === 'finalizado' || l.situacao === 'aguardando'; }).length;
      var info = h('p', { class: 'msg', id: 'home-msg' });
      var cards = ls.length ? ls.map(function (l) {
        var st = l.situacao, atual = l.versao_instrumento === S.model.spec.version;
        var pode = atual && st !== 'rascunho';
        return h('div', { class: 'lev', 'data-id': l.id },
          h('a', { class: 'levlink', href: '#/lev/' + l.id, style: 'display:block;color:inherit;text-decoration:none' },
            h('div', { class: 'lt' }, h('b', { text: l.unidade.nome || '(sem nome)' }), h('span', { class: 'st st-' + st, text: STATUS[st] })),
            h('div', { class: 'hint', text: (l.unidade.municipio || '') + (l.dados.c1_18 ? ' | visita ' + l.dados.c1_18 : '') + (atual ? '' : ' | versão anterior') }),
            st === 'rascunho' && atual ? [barra(progTotal(l)), h('div', { class: 'hint', text: progTotal(l) + '% preenchido' })] : null,
            st === 'aguardando' && l.ultimo_erro ? h('div', { class: 'hint', text: 'Último erro: ' + LV.msgErro(l.ultimo_erro) }) : null,
            st === 'enviado' && atual && l.pdf && l.pdf.estado !== 'enviado' ? h('div', { class: 'hint', text: 'PDF aguardando envio' }) : null),
          pode ? h('button', { type: 'button', class: 'btn corrigir', 'data-corrigir': l.id, text: 'Corrigir', onclick: function () { corrigir(l.id); } }) : null);
      }) : h('p', { class: 'hint', text: 'Nenhum levantamento neste aparelho ainda.' });
      render([topbar('Levantamentos'), h('main', { class: 'wrap' },
        h('div', { id: 'upd', class: 'upd', hidden: true }, h('span', { text: 'Nova versão do aplicativo pronta. ' }), h('button', { class: 'btn sm', id: 'btn-upd', text: 'Atualizar', onclick: atualizaApp })),
        faixaCodigo(cfg),
        h('p', { class: 'hint', text: S.perfil.nome + ' | ' + S.perfil.perfil }),
        h('a', { class: 'btn', id: 'btn-novo', href: '#/novo', text: 'Novo levantamento' }),
        pend ? h('button', { class: 'btn sec', id: 'btn-enviar', text: 'Enviar agora (' + pend + ')', onclick: function () { enviarAgora(info); } }) : null,
        info, h('div', { class: 'list', id: 'lista' }, cards),
        h('nav', { class: 'foot' }, h('a', { href: '#/config', text: 'Configurações' }), h('a', { href: '#/ajuda', text: 'Ajuda' }), h('span', { class: 'hint', text: 'Versão ' + LV.APP_VERSION })))]);
    });
  }
  /* Corrigir: reabre o mesmo levantamento (mesmo id); ao finalizar de novo grava na mesma linha da planilha */
  function corrigir(id) {
    if (!confirm('Corrigir este levantamento? Ele será reaberto e será preciso finalizar de novo.')) return Promise.resolve();
    return LV.db.getLev(id).then(function (l) {
      if (!l || l.situacao === 'rascunho') return;
      l.situacao = 'rascunho'; (l.reaberturas = l.reaberturas || []).push(new Date().toISOString()); l.proxima_tentativa = null; l.passo = 'b/1';
      return LV.db.putLev(l).then(function () { S.cur = l; go('/lev/' + id + '/b/1'); });
    });
  }
  function enviarAgora(info) {
    if (info) info.textContent = 'Enviando...';
    LV.enviarPendentes(true).then(function (r) {
      var e = LV.msgErro(r.erro);
      if (info) info.textContent = r.enviados ? r.enviados + ' enviado(s).' + (r.falhas ? ' ' + r.falhas + ' com falha: ' + e : '') : (r.erro ? 'Não enviado: ' + e : 'Nada a enviar.');
      toast(r.enviados ? 'Enviado com sucesso.' : (r.erro ? 'Não enviado: ' + e : 'Nada a enviar.'), 5000);
      if ((location.hash || '#/') === '#/') vHomeSoft(); /* atualiza lista e faixas depois do envio */
    });
  }
  LV.onSync(function () { if (!S.cur || location.hash.indexOf('resumo') < 0) { if ((location.hash || '#/') === '#/') { var m = document.getElementById('home-msg'); if (m && /Enviando/.test(m.textContent)) return; vHomeSoft(); } } else vResumoSoft(); });
  function vHomeSoft() { /* atualiza a lista sem apagar a mensagem */ var m = document.getElementById('home-msg'), t = m ? m.textContent : ''; vHome(); setTimeout(function () { var n = document.getElementById('home-msg'); if (n && t) n.textContent = t; }, 60); }
  function vResumoSoft() { if (S.cur) LV.db.getLev(S.cur.id).then(function (l) { if (l && S.cur && S.cur.id === l.id && l.situacao !== 'rascunho' && location.hash.indexOf('/lev/' + l.id + '/resumo') >= 0) { S.cur = l; vResumo(); } }); }

  function atualizaApp() {
    if (S.swReg && S.swReg.waiting) S.swReg.waiting.postMessage({ type: 'SKIP_WAITING' }); else location.reload();
  }

  /* ---------- Novo levantamento ---------- */
  function vNovo() {
    var tipos = Array.from(new Set(S.unidades.map(function (u) { return u.tipo; }))).sort();
    var busca = h('input', { id: 'busca', type: 'search', placeholder: 'Buscar por nome ou município', autocomplete: 'off' });
    var filtro = h('select', { id: 'ftipo' }, h('option', { value: '', text: 'Todos os tipos' }), tipos.map(function (t) { return h('option', { value: t, text: t }); }));
    var lista = h('div', { class: 'list', id: 'ulista' });
    var LIM = 50;
    function lista_() {
      var q = LV.semAcento(busca.value.trim()), ft = filtro.value;
      var r = S.unidades.filter(function (u) { return (!ft || u.tipo === ft) && (!q || LV.semAcento(u.nome + ' ' + u.municipio).indexOf(q) >= 0); });
      lista.innerHTML = '';
      r.slice(0, LIM).forEach(function (u) {
        lista.appendChild(h('button', { class: 'uni', 'data-uid': u.id, onclick: function () { cria(u); } },
          h('b', { text: u.nome }), h('span', { class: 'hint', text: u.tipo + ' | ' + u.municipio + (u.conf === 'a validar' ? ' | endereço a validar' : '') })));
      });
      if (r.length > LIM) lista.appendChild(h('p', { class: 'hint', text: 'Mostrando ' + LIM + ' de ' + r.length + '. Refine a busca.' }));
      if (!r.length) lista.appendChild(h('p', { class: 'hint', text: 'Nenhuma unidade encontrada.' }));
    }
    busca.addEventListener('input', lista_); filtro.addEventListener('change', lista_);
    var tipoOpts = S.model.fields.c1_03.opts;
    var nl = h('div', { class: 'card', id: 'nl', hidden: true },
      h('h2', { text: 'Unidade não listada' }),
      h('label', { for: 'nl-nome', text: 'Nome da unidade' }), h('input', { id: 'nl-nome', type: 'text' }),
      h('label', { for: 'nl-tipo', text: 'Tipo' }), h('select', { id: 'nl-tipo' }, h('option', { value: '', text: 'Selecione' }), tipoOpts.map(function (o) { return h('option', { value: o, text: o }); })),
      h('label', { for: 'nl-mun', text: 'Município' }), h('input', { id: 'nl-mun', type: 'text' }),
      h('label', { for: 'nl-end', text: 'Endereço' }), h('input', { id: 'nl-end', type: 'text' }),
      h('p', { class: 'msg', id: 'nl-msg' }),
      h('button', { class: 'btn', id: 'nl-ok', text: 'Criar levantamento', onclick: function () {
        var v = function (id) { return document.getElementById(id).value.trim(); };
        if (!v('nl-nome') || !v('nl-tipo') || !v('nl-mun')) { document.getElementById('nl-msg').textContent = 'Informe nome, tipo e município.'; return; }
        cria({ id: 'NL-' + LV.uuid().slice(0, 6).toUpperCase(), tipo: v('nl-tipo'), municipio: v('nl-mun'), nome: v('nl-nome'), endereco: v('nl-end'), horario: '', zona: '', conf: '', listada: false, servicos_site: [], postos: [] });
      } }));
    render([topbar('Nova visita', '/'), h('main', { class: 'wrap' }, busca, filtro, lista,
      h('button', { class: 'btn sec', id: 'btn-nl', text: 'Unidade não listada', onclick: function () { nl.hidden = !nl.hidden; } }), nl)]);
    lista_();
  }
  function cria(u) {
    var M = S.model, d = {};
    var auto = {
      unidade_id: u.listada === false ? '' : u.id, unidade_nome: u.nome, unidade_municipio: u.municipio, hoje: LV.hojeBr(), agora: LV.agoraHora(), usuario: usuarioTxt(S.perfil),
      unidade_tipo: function (k) { return LV.mapTipo(u.tipo, u.nome, M.fields[k].opts) || (u.listada === false ? u.tipo : ''); }
    };
    Object.keys(auto).forEach(function (nome) {
      (M.auto[nome] || []).forEach(function (k) { var v = typeof auto[nome] === 'function' ? auto[nome](k) : auto[nome]; if (v) d[k] = v; });
    });
    if (u.listada === false) { d.c1_10 = 'Não'; d.c1_11 = u.endereco; }
    var l = { id: LV.uuid(), versao_instrumento: M.spec.version, versao_app: LV.APP_VERSION, unidade: u, levantado_por: S.perfil.nome, perfil: S.perfil.perfil,
      situacao: 'rascunho', criado_em: new Date().toISOString(), dados: d, areas: {}, geo: null, reaberturas: [], passo: 'b/1' };
    LV.deriva(l, [], M);
    LV.db.putLev(l).then(function () { S.cur = l; S.fotos = []; go('/lev/' + l.id + '/b/1'); registraLocal(l.id); });
  }

  /* ---------- Localizacao (GPS do celular; funciona sem internet) ---------- */
  var geoBusca = {};
  function registraLocal(id) {
    geoBusca[id] = true; atualizaGeoBox();
    var fim = function (geo) {
      delete geoBusca[id];
      if (!geo) { atualizaGeoBox(); return; }
      /* grava direto no banco: a tela pode estar carregando o levantamento no mesmo instante e trocaria o objeto em memoria */
      LV.db.getLev(id).then(function (l) {
        if (!l) return;
        l.geo = geo;
        return LV.db.putLev(l).then(function () { if (S.cur && S.cur.id === id) { S.cur.geo = geo; mark(); } });
      }).then(atualizaGeoBox, atualizaGeoBox);
    };
    if (!navigator.geolocation) return fim(null);
    try {
      navigator.geolocation.getCurrentPosition(function (pos) {
        fim({ lat: +pos.coords.latitude.toFixed(6), lon: +pos.coords.longitude.toFixed(6), precisao_m: Math.round(pos.coords.accuracy || 0), em: new Date().toISOString() });
      }, function () { fim(null); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    } catch (e) { fim(null); }
  }
  function geoBox(l) {
    var g = l.geo, box = h('div', { id: 'geo-box', class: 'geo' });
    if (geoBusca[l.id]) { box.classList.add('sem'); add(box, [h('b', { text: 'Registrando a localização...' }), h('span', { class: 'hint', text: 'Se o celular pedir permissão para usar a localização, toque em Permitir.' })]); return box; }
    if (g && typeof g.lat === 'number') {
      box.classList.add('ok');
      add(box, [h('b', { id: 'geo-txt', text: 'Localização registrada (precisão de ' + g.precisao_m + ' m)' }),
        h('a', { id: 'geo-link', href: 'https://www.google.com/maps?q=' + g.lat + ',' + g.lon, target: '_blank', rel: 'noopener', text: 'Ver no mapa' }),
        h('button', { type: 'button', class: 'btn sm sec', id: 'btn-geo', text: 'Registrar de novo', onclick: function () { registraLocal(l.id); } })]);
      return box;
    }
    box.classList.add('sem');
    add(box, [h('b', { id: 'geo-txt', text: 'Localização não registrada. Toque em Registrar localização quando estiver na unidade.' }),
      h('button', { type: 'button', class: 'btn sm', id: 'btn-geo', text: 'Registrar localização', onclick: function () { registraLocal(l.id); } })]);
    return box;
  }
  function atualizaGeoBox() {
    var el = document.getElementById('geo-box'); if (!el || !S.cur) return;
    el.replaceWith(geoBox(S.cur));
  }

  /* ---------- Campos ---------- */
  function inputFor(d, val, attrs) {
    var a = { 'data-key': d.key, id: 'f-' + d.key + (attrs && attrs.sfx || '') };
    var el;
    val = val === undefined ? '' : val;
    if (d.kind === 'sel') {
      var ops = LV.opcoes(d, ctxOpc());
      el = h('select', a, h('option', { value: '', text: 'Selecione' }), ops.map(function (o) { return h('option', { value: o, text: o }); }));
      if (val && ops.indexOf(val) < 0) el.appendChild(h('option', { value: val, text: val }));
      el.value = val;
    } else if (d.kind === 'multi') {
      var ops2 = LV.opcoes(d, ctxOpc()), marc = String(val).split('; ').filter(Boolean);
      marc.forEach(function (m) { if (ops2.indexOf(m) < 0) ops2.push(m); });
      el = h('div', { 'data-key': d.key, id: a.id, class: 'multi', role: 'group' }, ops2.map(function (o) {
        return h('label', { class: 'mchk' }, h('input', { type: 'checkbox', value: o, 'data-mk': d.key, checked: marc.indexOf(o) >= 0 }), ' ' + o);
      }));
    } else if (d.kind === 'long') { el = h('textarea', a); el.value = val; el.rows = 3; }
    else if (d.kind === 'num') { el = h('input', Object.assign({ type: 'number', inputmode: 'numeric', min: '0', step: '1', pattern: '[0-9]*' }, a)); el.value = val; }
    else if (d.kind === 'date') { el = h('input', Object.assign({ type: 'date' }, a)); el.value = LV.brToIso(val); }
    else if (d.kind === 'time') { el = h('input', Object.assign({ type: 'time' }, a)); el.value = val; }
    else { el = h('input', Object.assign({ type: 'text', autocomplete: 'off' }, a)); el.value = val; }
    return el;
  }
  function fmtBox(d, val) {
    if (d.kind !== 'date' && d.kind !== 'time') return null;
    var ph = d.kind === 'date' ? 'dd/mm/aaaa' : 'hh:mm';
    return h('small', { class: 'fmtshow', 'data-for': d.key, 'data-ph': ph, text: val ? 'Registrado: ' + val : ph });
  }
  /* texto de um campo calculado (so leitura) */
  function txtCalc(d, store) {
    var v = store && store[d.key], un = '';
    if (d.colLabel) return d.colLabel + ': ' + (v === undefined || v === '' ? '-' : v);
    return v === undefined || v === '' ? 'ainda sem dados' : v + un;
  }
  function calcNode(d, store) {
    return h('div', { class: 'calcval', 'data-calc': d.key, id: 'f-' + d.key, text: txtCalc(d, store) });
  }
  function celula(d, val, extraLabel, store) {
    var box = h('div', { class: 'field' + (d.kind === 'long' ? ' wide' : '') + (d.kind === 'text' ? ' wide' : '') + (d.calc ? ' calcf' : ''), 'data-fk': d.key });
    if (d.when) { box.setAttribute('data-when', d.key); if (!LV.visivel(d, store)) box.hidden = true; }
    if (d.calc) { box.appendChild(calcNode(d, store)); return box; }
    var campo = inputFor(d, val);
    var lbl = extraLabel ? h('label', { for: campo.id, text: extraLabel }) : null;
    add(box, [lbl, campo, fmtBox(d, val)]);
    if (d.kind === 'time' && !d.sem_agora) box.appendChild(h('button', { type: 'button', class: 'now', 'data-now': d.key, text: 'Agora' }));
    return box;
  }
  function campoLinha(d, val, store) {
    store = store || S.cur.dados;
    var row;
    if (d.cgis) row = h('div', { class: 'row' }, h('div', { class: 'lab' }, h('b', { text: d.code }), ' ' + d.label), h('div', { class: 'cgis', text: LV.CGIS_TXT }));
    else {
      var c = celula(d, val, null, store), campo = c.querySelector('[data-key]');
      var rot = campo && /^(INPUT|SELECT|TEXTAREA)$/.test(campo.tagName);
      var lab = h(rot ? 'label' : 'div', { class: 'lab', for: rot ? campo.id : null }, h('b', { text: d.code }), ' ' + d.label, d.obrig ? h('span', { class: 'obrig', text: ' (obrigatório)' }) : null);
      row = h('div', { class: 'row' }, lab, d.hint ? h('div', { class: 'hint rhint', text: LV.clean(d.hint) }) : null, c);
      c.removeAttribute('data-when'); c.hidden = false;
    }
    if (d.foto_em) row.appendChild(atalhoFoto(d, store));
    if (d.when) { row.setAttribute('data-when', d.key); if (!LV.visivel(d, store)) row.hidden = true; }
    return row;
  }

  /* trata qualquer alteracao dentro de um container.
     getStore(criar) devolve o objeto onde gravar (ou null se ainda nao existe e criar e falso). */
  function ligaCampos(cont, getStore, onchange, guarda) {
    function defDe(key) { return S.model.fields[key] || (cont._defs && cont._defs[key]); }
    function aplica(el) {
      var key = el.getAttribute('data-key') || el.getAttribute('data-mk'); if (!key) return;
      var d = defDe(key); var kind = d ? d.kind : 'text';
      var v = el.value;
      if (el.type === 'checkbox') {
        v = Array.prototype.filter.call(el.closest('[data-key]').querySelectorAll('input[type=checkbox]'), function (c) { return c.checked; }).map(function (c) { return c.value; }).join('; ');
      }
      if (kind === 'date') v = LV.isoToBr(v);
      if (kind === 'num') v = el.validity && el.validity.badInput ? 'inválido' : v.trim();
      if (guarda && el.type === 'checkbox' && guarda(key, v) === false) { el.checked = !el.checked; return; }   /* desmarcar com confirmacao */
      var st = getStore(v !== '');
      if (st) st[key] = v;
      var fb = cont.querySelector('.fmtshow[data-for="' + key + '"]');
      if (fb) fb.textContent = v ? 'Registrado: ' + v : fb.getAttribute('data-ph');
      var bad = !LV.valid(kind, v); el.classList.toggle('err', bad);
      var fld = el.closest('.field'); var em = fld && fld.querySelector('.errmsg');
      if (bad) { if (!em && fld) fld.appendChild(h('div', { class: 'errmsg', text: 'Formato inválido: ' + LV.fmtMsg[kind] })); } else if (em) em.remove();
      if ((kind === 'text' || kind === 'long') && LV.pareceDadoPessoal(v)) toast('Atenção: parece CPF ou placa. Não registre dado de quem é atendido.', 6000);
      if (onchange) onchange(key, v);
      LV.deriva(S.cur, S.fotos, S.model);
      sincroniza(cont, getStore(false) || {}, defDe);
      mark();
    }
    cont.addEventListener('input', function (e) { if (e.target.matches('input,textarea') && e.target.type !== 'checkbox') aplica(e.target); });
    cont.addEventListener('change', function (e) { if (e.target.matches('select,input,textarea')) aplica(e.target); });
    /* numero sem zero a esquerda ao sair do campo: "04" vira "4" */
    cont.addEventListener('focusout', function (e) {
      var el = e.target, key = el.getAttribute && el.getAttribute('data-key'), d = key && defDe(key);
      if (!d || d.kind !== 'num' || el.type === 'checkbox') return;
      var nv = LV.semZeroEsq(el.value);
      if (nv !== el.value && /^\d+$/.test(nv)) { el.value = nv; aplica(el); }
    });
    cont.addEventListener('click', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-now'); if (!k) return;
      var el = cont.querySelector('[data-key="' + k + '"]'); el.value = LV.agoraHora(); aplica(el);
    });
    cont._sync = function () { sincroniza(cont, getStore(false) || {}, defDe); };
  }
  /* mostra, esconde e atualiza no lugar, sem redesenhar (nao perde foco nem teclado) */
  function sincroniza(cont, store, defDe) {
    Array.prototype.forEach.call(cont.querySelectorAll('[data-when]'), function (el) {
      var d = defDe(el.getAttribute('data-when')); if (!d) return;
      var vis = LV.visivel(d, store);
      if (el.hidden === vis) {
        el.hidden = !vis;
        if (!vis) {
          Array.prototype.forEach.call(el.querySelectorAll('input,select,textarea'), function (i) { if (i.type === 'checkbox') i.checked = false; else i.value = ''; i.classList.remove('err'); });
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
      var d = defDe(el.getAttribute('data-calc')); if (!d) return;
      el.textContent = txtCalc(d, store);
    });
  }

  /* ---------- Blocos comuns e avaliacao por area ---------- */
  var PASSOS = ['b/1', 'b/2', 'areas', 'b/9', 'b/10'];
  function passoDe(l, atual, delta) { var i = PASSOS.indexOf(atual) + delta; return i >= 0 && i < PASSOS.length ? PASSOS[i] : null; }
  function tituloCurto(b) { return b.title.replace(/^Bloco (\d+)\. /, '$1. '); }
  /* menu de navegacao: blocos comuns, areas e revisao final */
  function menuPassos(l, atual) {
    var M = S.model;
    var sel = h('select', { id: 'bsel', 'aria-label': 'Ir para a etapa', onchange: function () {
      var v = this.value;
      go('/lev/' + l.id + '/' + (v === 'fin' ? 'finalizar' : v));
    } });
    PASSOS.forEach(function (pa) {
      if (pa === 'areas') { sel.appendChild(h('option', { value: 'areas', text: 'Áreas de atendimento (' + LV.areasMarcadas(l, M).length + ' marcada(s))' })); return; }
      var id = pa.split('/')[1], b = M.blocks.filter(function (x) { return x.id === id; })[0], p = blocoProg(b, l);
      sel.appendChild(h('option', { value: pa, text: tituloCurto(b) + ' (' + Math.round(100 * p.f / (p.t || 1)) + '%)' }));
    });
    sel.appendChild(h('option', { value: 'fin', text: 'Revisar e finalizar' }));
    sel.value = atual === 'fin' ? 'fin' : (PASSOS.indexOf(atual) >= 0 ? atual : (atual.indexOf('a/') === 0 ? 'areas' : 'b/1'));
    return sel;
  }
  /* desenha os itens de um bloco ou parte de area na tela. store: onde ficam os valores; areaId: filtra as linhas que nao existem na area */
  function corpoItens(items, store, areaId, body) {
    items.forEach(function (it) {
      var alvo = body;
      if ((it.type === 'fields' || it.type === 'grid') && it.recolhido) {
        alvo = h('details', { class: 'grp' }, h('summary', { text: it.subtitle }), it.nota ? h('p', { class: 'hint', text: LV.clean(it.nota) }) : null);
        body.appendChild(alvo);
      } else if (it.subtitle) {
        body.appendChild(h('h3', { text: it.subtitle }));
        if (it.nota) body.appendChild(h('p', { class: 'hint', text: LV.clean(it.nota) }));
      }
      if (it.type === 'fields') {
        it.rows.forEach(function (d) {
          if (areaId && !LV.naArea(d, areaId)) return;
          if (d.kind === 'foto' || d.kind === 'fotos') alvo.appendChild(n9linha(d));
          else alvo.appendChild(campoLinha(d, store[d.key], store));
        });
      } else if (it.type === 'grid') {
        it.rows.forEach(function (r) {
          if (areaId && r.areas && r.areas.indexOf(areaId) < 0) return;
          if (r.cgis) { alvo.appendChild(h('div', { class: 'row card2' }, h('div', { class: 'lab' }, h('b', { text: r.code }), ' ' + r.label), h('div', { class: 'cgis', text: LV.CGIS_TXT }))); return; }
          alvo.appendChild(h('div', { class: 'row card2', 'data-row': r.code }, h('div', { class: 'lab' }, h('b', { text: r.code }), ' ' + r.label), r.hint ? h('div', { class: 'hint rhint', text: LV.clean(r.hint) }) : null,
            h('div', { class: 'cells' }, r.cells.map(function (d) { return celula(d, store[d.key], d.colLabel, store); }))));
        });
      } else if (it.type === 'paras') {
        body.appendChild(h('details', { class: 'lead', open: true }, h('summary', { text: 'Como conduzir' }), it.items.map(function (p) { return h('p', null, h('b', { text: p[0] + ': ' }), LV.clean(p[1])); })));
      } else if (it.type === 'static') {
        body.appendChild(h('details', { class: 'lead' }, h('summary', { text: 'Regras de cor (aplicadas pela CGIS na base)' }),
          it.rows.map(function (r) { return h('p', null, h('b', { text: r[0] + ': ' }), 'Vermelho: ' + LV.clean(r[1]) + ' | Amarelo: ' + LV.clean(r[2]) + ' | Verde: ' + LV.clean(r[3])); }), it.note.map(function (x) { return h('p', { class: 'hint', text: LV.clean(x) }); })));
      }
    });
  }
  /* hora da primeira contagem: grava quando o primeiro outro campo do mesmo grupo recebe valor */
  function aoMudarApc(body, getStore) {
    return function (key, v) {
      var ak = S.model.apc[key], st = getStore(false);
      if (ak && v !== '' && st && !st[ak]) {
        var hora = LV.agoraHora(); st[ak] = hora;
        var inp = body.querySelector('[data-key="' + ak + '"]'); if (inp) inp.value = hora;
        var fb = body.querySelector('.fmtshow[data-for="' + ak + '"]'); if (fb) fb.textContent = 'Registrado: ' + hora;
      }
    };
  }
  /* 1.30: desmarcar uma area pede confirmacao e apaga os dados dela */
  function guardaAreas(key, v) {
    if (key !== 'c1_30') return true;
    var M = S.model, l = S.cur, antes = LV.areasMarcadas(l, M);
    var marc = v.split('; ').filter(Boolean);
    var depois = M.areas.filter(function (a) { return marc.indexOf(a.nome) >= 0; }).map(function (a) { return a.id; });
    var tiradas = antes.filter(function (id) { return depois.indexOf(id) < 0; });
    if (!tiradas.length) return true;
    var nomes = tiradas.map(function (id) { return LV.areaNome(M, id); }).join(', ');
    if (!confirm('Os dados da área ' + nomes + ' serão apagados. Deseja continuar?')) return false;
    tiradas.forEach(function (id) { if (l.areas) delete l.areas[id]; });
    return true;
  }

  function vBloco(id, foco) {
    revogaUrls();
    var M = S.model, l = S.cur, b = M.blocks.filter(function (x) { return x.id === String(id); })[0];
    if (!b) return go('/lev/' + l.id + '/b/1');
    if (l.situacao !== 'rascunho') return go('/lev/' + l.id + '/resumo');
    var passo = 'b/' + b.id;
    l.passo = passo; mark();
    var sel = menuPassos(l, passo);
    var body = h('div', { class: 'blk', id: 'blk' });
    if (b.lead) body.appendChild(h('details', { class: 'lead' }, h('summary', { text: 'Orientações do bloco' }), h('p', { text: LV.clean(typeof b.lead === 'string' ? b.lead : b.lead.join(' ')) })));
    if (b.id === '1') { body.appendChild(infoUnidade(l.unidade)); body.appendChild(geoBox(l)); }
    corpoItens(b.items, l.dados, null, body);
    if (b.tail) body.appendChild(h('p', { class: 'hint', text: LV.clean(b.tail) }));
    var getSt = function () { return S.cur.dados; };
    ligaCampos(body, getSt, aoMudarApc(body, getSt), guardaAreas);
    var pa = passoDe(l, passo, -1), pr = passoDe(l, passo, 1);
    var ant = pa ? h('a', { class: 'btn sec', id: 'btn-ant', href: '#/lev/' + l.id + '/' + pa, text: 'Anterior' }) : h('a', { class: 'btn sec', href: '#/', text: 'Início' });
    var prox = pr ? h('a', { class: 'btn', id: 'btn-prox', href: '#/lev/' + l.id + '/' + pr, text: 'Próximo' }) : h('a', { class: 'btn', id: 'btn-rev', href: '#/lev/' + l.id + '/finalizar', text: 'Revisar e finalizar' });
    render([topbar(l.unidade.nome, '/'), h('main', { class: 'wrap' },
      h('div', { class: 'bhead' }, sel, barra(progTotal(l)), h('div', { class: 'hint' }, h('span', { text: 'Etapa ' + (PASSOS.indexOf(passo) + 1) + ' de ' + PASSOS.length + ' | ' + progTotal(l) + '% do levantamento | ' }), h('span', { id: 'saveind', text: 'Salvo' }))),
      body), h('nav', { class: 'bnav' }, ant, prox)]);
    if (foco) setTimeout(function () { foca(foco); }, 50);
  }

  /* ---------- Areas: seletor ---------- */
  function statusArea(l, id) {
    if (LV.areaConcluida(l, id)) return 'concluida';
    if (!LV.areaLiberada(l, id, S.model)) return 'bloqueada';
    return l.areas && l.areas[id] ? 'aberta' : 'nova';
  }
  var ROT_AREA = { concluida: 'Concluída', bloqueada: 'Aguardando a anterior', aberta: 'Em andamento', nova: 'Não iniciada' };
  function vAreas() {
    revogaUrls();
    var M = S.model, l = S.cur;
    if (l.situacao !== 'rascunho') return go('/lev/' + l.id + '/resumo');
    l.passo = 'areas'; mark();
    var marc = LV.areasMarcadas(l, M), lista;
    if (!marc.length) {
      lista = h('div', { class: 'aviso', id: 'aviso-areas' }, h('span', { text: 'Marque antes as áreas que funcionam neste local (item 1.30, no Bloco 1). Sem isso, as avaliações de área não abrem. ' }),
        h('a', { class: 'lk', id: 'ir-1-30', href: '#/lev/' + l.id + '/b/1?f=c1_30', text: 'Ir ao item 1.30' }));
    } else {
      lista = h('div', { id: 'lista-areas' }, marc.map(function (id) {
        var st = statusArea(l, id), p = areaProg(l, id), nome = LV.areaNome(M, id);
        var cab = h('div', { class: 'lt' }, h('b', { text: nome }), h('span', { class: 'st st-' + (st === 'concluida' ? 'concluida' : (st === 'bloqueada' ? 'bloqueada' : 'aberta')), text: ROT_AREA[st] }));
        if (st === 'bloqueada') return h('div', { class: 'area bloq', 'data-area': id, 'data-estado': st }, cab, h('div', { class: 'hint', text: 'Disponível depois de concluir a área anterior.' }));
        var cartao = h('div', { class: 'area', 'data-area': id, 'data-estado': st }, cab,
          h('div', { class: 'hint', text: st === 'concluida' ? 'Concluída em ' + LV.isoParaBr(l.areas[id].concluida_em) + '.' : (st === 'aberta' ? p.f + ' de ' + p.t + ' campos respondidos.' : 'Toque em Abrir para começar.') }),
          h('a', { class: 'btn sm', 'data-abrir': id, href: '#/lev/' + l.id + '/a/' + id + '/1', text: st === 'concluida' ? 'Ver' : (st === 'aberta' ? 'Continuar' : 'Abrir') }),
          st === 'concluida' ? h('button', { type: 'button', class: 'btn sm sec', 'data-reabrir': id, text: 'Reabrir área', onclick: function () { reabreArea(id); } }) : null);
        return cartao;
      }));
    }
    var pa = passoDe(l, 'areas', -1), pr = passoDe(l, 'areas', 1);
    render([topbar(l.unidade.nome, '/'), h('main', { class: 'wrap' },
      h('div', { class: 'bhead' }, menuPassos(l, 'areas'), barra(progTotal(l)), h('div', { class: 'hint' }, h('span', { text: 'Etapa 3 de ' + PASSOS.length + ' | ' + progTotal(l) + '% do levantamento | ' }), h('span', { id: 'saveind', text: 'Salvo' }))),
      h('div', { class: 'card' }, h('h1', { text: 'Áreas de atendimento' }),
        h('p', { class: 'hint', text: 'As áreas abrem uma de cada vez, na ordem desta lista. Para abrir a seguinte, conclua a anterior. A área concluída pode ser reaberta para correção.' }), lista)),
      h('nav', { class: 'bnav' }, h('a', { class: 'btn sec', id: 'btn-ant', href: '#/lev/' + l.id + '/' + pa, text: 'Anterior' }), h('a', { class: 'btn', id: 'btn-prox', href: '#/lev/' + l.id + '/' + pr, text: 'Próximo' }))]);
  }
  function reabreArea(id) {
    var l = S.cur; if (!l.areas || !l.areas[id]) return;
    l.areas[id].concluida_em = ''; save().then(function () { vAreas(); });
  }

  /* pendencias obrigatorias de uma area: formato invalido e campos obrigatorios vazios */
  function indiceParte(d) { for (var i = 0; i < S.model.parts.length; i++) if (S.model.parts[i].id === d.block) return i + 1; return 1; }
  LV.pendenciasArea = function (l, id, model) {
    var p = [], A = l.areas && l.areas[id], D = A ? A.dados : {}, nome = LV.areaNome(model, id);
    Object.keys(D).forEach(function (k) {
      var d = model.afields[k]; if (!d) return;
      if (!LV.valid(d.kind, D[k])) p.push({ area: id, parte: indiceParte(d), key: k, msg: nome + ', ' + d.code + (d.colLabel ? ' (' + d.colLabel + ')' : '') + ': formato inválido, ' + LV.fmtMsg[d.kind] });
    });
    Object.keys(model.afields).forEach(function (k) {
      var d = model.afields[k];
      if (!d.obrig || !LV.naArea(d, id) || !LV.visivel(d, D)) return;
      if (D[k] === undefined || String(D[k]).trim() === '') p.push({ area: id, parte: indiceParte(d), key: k, msg: nome + ', ' + d.code + ': ' + d.label + ' (resposta obrigatória)' });
    });
    return p;
  };

  /* ---------- Area: cinco partes ---------- */
  function vArea(id, n, foco) {
    revogaUrls();
    var M = S.model, l = S.cur, area = M.areas.filter(function (a) { return a.id === id; })[0];
    if (l.situacao !== 'rascunho') return go('/lev/' + l.id + '/resumo');
    if (!area || LV.areasMarcadas(l, M).indexOf(id) < 0) return go('/lev/' + l.id + '/areas');
    if (!LV.areaLiberada(l, id, M)) { toast('Conclua antes a área anterior.', 4500); return go('/lev/' + l.id + '/areas'); }
    var pt = M.parts[n - 1]; if (!pt) return go('/lev/' + l.id + '/a/' + id + '/1');
    var D = LV.areaDados(l, id, true), concl = LV.areaConcluida(l, id);
    l.passo = 'a/' + id + '/' + n; mark();
    var body = h('div', { class: 'blk', id: 'blk' });
    var fs = h('fieldset', { class: 'fsarea', style: 'border:0;margin:0;padding:0;min-width:0', disabled: concl });
    if (pt.lead) body.appendChild(h('details', { class: 'lead' }, h('summary', { text: 'Orientações desta parte' }), h('p', { text: LV.clean(pt.lead) })));
    corpoItens(pt.items, D, id, fs);
    if (pt.tail) fs.appendChild(h('p', { class: 'hint', text: LV.clean(pt.tail) }));
    body.appendChild(fs);
    var getSt = function () { return l.areas[id].dados; };
    fs._defs = M.afields;   /* as chaves da area nao estao em model.fields */
    ligaCampos(fs, getSt, aoMudarApc(fs, getSt));
    var p = areaProg(l, id);
    var chips = h('nav', { class: 'partes', 'aria-label': 'Partes da área' }, M.parts.map(function (x, i) {
      return h('a', { class: 'parte' + (i + 1 === n ? ' atual' : ''), 'data-parte': i + 1, href: '#/lev/' + l.id + '/a/' + id + '/' + (i + 1), text: (i + 1) + '. ' + x.title });
    }));
    var avisoConcl = concl ? h('div', { class: 'aviso', id: 'area-concluida' }, h('span', { text: 'Área concluída em ' + LV.isoParaBr(l.areas[id].concluida_em) + '. ' }),
      h('button', { type: 'button', class: 'btn sm', id: 'btn-reabrir-area', text: 'Reabrir área para corrigir', onclick: function () { l.areas[id].concluida_em = ''; save().then(function () { vArea(id, n); }); } })) : null;
    var ant = n > 1 ? h('a', { class: 'btn sec', id: 'btn-ant', href: '#/lev/' + l.id + '/a/' + id + '/' + (n - 1), text: 'Anterior' }) : h('a', { class: 'btn sec', id: 'btn-ant', href: '#/lev/' + l.id + '/areas', text: 'Áreas' });
    var prox;
    if (n < M.parts.length) prox = h('a', { class: 'btn', id: 'btn-prox', href: '#/lev/' + l.id + '/a/' + id + '/' + (n + 1), text: 'Próximo' });
    else if (concl) prox = h('a', { class: 'btn', id: 'btn-prox', href: '#/lev/' + l.id + '/areas', text: 'Voltar às áreas' });
    else prox = h('button', { type: 'button', class: 'btn ok', id: 'btn-concluir', text: 'Concluir área', onclick: function () { concluiArea(id, n); } });
    render([topbar(l.unidade.nome, '/lev/' + l.id + '/areas'), h('main', { class: 'wrap' },
      h('div', { class: 'bhead' }, menuPassos(l, 'a/' + id), h('h1', { id: 'area-titulo', text: 'Área: ' + area.nome }), chips, barra(Math.round(100 * p.f / (p.t || 1))),
        h('div', { class: 'hint' }, h('span', { text: 'Parte ' + n + ' de ' + M.parts.length + ' | ' + pt.title + ' | ' }), h('span', { id: 'saveind', text: 'Salvo' }))),
      avisoConcl, h('div', { id: 'pend-area' }), body), h('nav', { class: 'bnav' }, ant, prox)]);
    if (foco) setTimeout(function () { foca(foco); }, 50);
  }
  function concluiArea(id, n) {
    var l = S.cur, M = S.model;
    LV.normalizaNumeros(l, M); LV.deriva(l, S.fotos, M);
    var p = LV.pendenciasArea(l, id, M), box = document.getElementById('pend-area');
    if (p.length) {
      if (box) { box.innerHTML = ''; add(box, h('div', { class: 'card2', id: 'pend-lista' }, h('b', { text: 'Para concluir a área, resolva ' + p.length + ' pendência(s):' }), p.map(function (x) {
        return h('div', { class: 'pend' }, h('span', { text: x.msg + ' ' }), h('a', { class: 'lk', href: '#/lev/' + l.id + '/a/' + id + '/' + x.parte + '?f=' + x.key, text: 'Ir ao campo' }));
      }))); box.scrollIntoView({ block: 'start' }); }
      toast('Resolva as ' + p.length + ' pendência(s) da área para concluir.', 4500); return;
    }
    l.areas[id].concluida_em = new Date().toISOString();
    save().then(function () { toast('Área concluída.', 2500); go('/lev/' + l.id + '/areas'); });
  }
  function foca(key) {
    var el = document.querySelector('[data-key="' + key + '"]'); if (!el) return;
    var dt = el.closest('details'); if (dt) dt.open = true;
    el.scrollIntoView({ block: 'center' });
    (el.matches('input,select,textarea') ? el : (el.querySelector('input') || el)).focus({ preventScroll: true });
    var bx = el.closest('.row, .field'); if (bx) { bx.classList.add('hl'); setTimeout(function () { bx.classList.remove('hl'); }, 3500); }
  }
  function infoUnidade(u) {
    var linhas = [];
    if (u.endereco) linhas.push('Endereço no cadastro: ' + LV.clean(u.endereco));
    if (u.horario) linhas.push('Horário no cadastro: ' + u.horario);
    if (u.tipo) linhas.push('Tipo no cadastro: ' + u.tipo);
    if (u.servicos_site && u.servicos_site.length) linhas.push('Serviços no site: ' + u.servicos_site.join(', '));
    if (u.servicos_contrato && u.servicos_contrato.length) linhas.push('Serviços no contrato: ' + [].concat(u.servicos_contrato).join(', '));
    if (u.postos && u.postos.length) linhas.push('Postos: ' + u.postos.join('; '));
    if (u.obs) linhas.push('Obs.: ' + u.obs);
    if (u.conf === 'a validar') linhas.push('Endereço a validar: confira no local e use os itens 1.10 e 1.11.');
    return h('div', { class: 'card2 info' }, h('b', { text: 'Dados do cadastro (a confirmar no local)' }), linhas.map(function (x) { return h('div', { text: LV.clean(x) }); }));
  }

  /* ---------- Fotos (Bloco 9 e atalho do item 3.20) ---------- */
  function fotoDe(codigo) { return S.fotos.filter(function (f) { return f.codigo === codigo; })[0]; }
  function thumbEl(f) {
    var u = URL.createObjectURL(f.blob); S.urls.push(u);
    return h('img', { class: 'thumb', src: u, alt: 'Foto ' + f.codigo });
  }
  function rotuloFoto(d) { return [h('div', { class: 'lab' }, h('b', { text: d.code }), ' ' + d.label), d.hint ? h('div', { class: 'hint rhint', text: LV.clean(d.hint) }) : null]; }
  /* linha abaixo da foto: origem, data e, se for o caso, o aviso do dia */
  function fotoLinhas(f) {
    var fi = LV.fotoInfo(f, S.cur.dados.c1_18 || '');
    return [h('div', { class: 'fotolinha', 'data-info': f.codigo, text: fi.rotulo }), fi.aviso ? h('div', { class: 'fotoaviso', text: fi.aviso }) : null];
  }
  function fotoStatus(f) { return f.revisada ? 'Rostos e placas conferidos' + (f.cobertas ? ' (' + f.cobertas + ' área(s) coberta(s))' : '') : 'ATENÇÃO: confira rostos e placas e salve.'; }
  function n9linha(d) {
    if (d.kind === 'fotos') return n9extra(d);
    var f = fotoDe(d.code), l = S.cur;
    var area = h('div', { class: 'fotoarea', 'data-foto': d.code });
    if (f) {
      add(area, [thumbEl(f), fotoLinhas(f), h('div', { class: 'hint' + (f.revisada ? '' : ' fotoaviso'), text: fotoStatus(f) }),
        h('div', { class: 'fb' }, h('button', { class: 'btn sm sec', text: 'Cobrir rostos ou placas', onclick: function () { reedita(f); } }),
          h('button', { class: 'btn sm sec', text: 'Remover', onclick: function () { removeFoto(f); } }))]);
    }
    area.appendChild(h('div', { class: 'btnrow' }, botaoFoto({ fixa: d.code }, f ? 'Refazer foto' : 'Tirar foto', 'camera', false, d.code), botaoFoto({ fixa: d.code }, 'Da galeria', 'galeria', false, d.code)));
    return h('div', { class: 'row', 'data-fk': d.key }, rotuloFoto(d), h('div', { class: 'hint fstat', id: 'f-' + d.key, 'data-calc': d.key, text: l.dados[d.key] || 'Não feita' }), area);
  }
  function fotosDoItem(pref) { return S.fotos.filter(function (f) { return f.codigo.indexOf(pref + '-') === 0; }).sort(function (a, b) { return +a.codigo.split('-')[1] - +b.codigo.split('-')[1]; }); }
  function proxCodigo(pref) { var n = 1; while (fotoDe(pref + '-' + n)) n++; return pref + '-' + n; }
  function n9extra(d) {
    var pref = d.code, fs = fotosDoItem(pref);
    var area = h('div', { class: 'fotoarea', 'data-foto': pref }, fs.map(function (f) {
      return h('div', { class: 'fx' }, thumbEl(f), h('div', { class: 'hint', text: f.codigo + ' | ' + (f.revisada ? 'rostos e placas conferidos' : 'confira rostos e placas e salve') }), fotoLinhas(f),
        h('div', { class: 'fb' }, h('button', { class: 'btn sm sec', text: 'Cobrir rostos ou placas', onclick: function () { reedita(f); } }), h('button', { class: 'btn sm sec', text: 'Remover', onclick: function () { removeFoto(f); } })));
    }));
    area.appendChild(h('div', { class: 'btnrow' }, botaoFoto({ extra: pref }, 'Tirar foto', 'camera', false, proxCodigo(pref)), botaoFoto({ extra: pref }, 'Da galeria', 'galeria', true, proxCodigo(pref))));
    return h('div', { class: 'row', 'data-fk': d.key }, rotuloFoto(d), h('div', { class: 'hint fstat', id: 'f-' + d.key, text: fs.length + ' foto(s)' }), area);
  }
  /* alvo: {fixa: '9.01'} (uma foto, substitui) ou {extra: '9.08'} (acrescenta 9.08-N). depois: o que atualizar ao fim (padrao: redesenhar o Bloco 9) */
  function botaoFoto(alvo, texto, origem, varias, codigo, depois) {
    var at = { type: 'file', accept: 'image/*', class: 'filein', 'data-cod': codigo, 'data-origem': origem, 'aria-label': texto + ' ' + codigo };
    if (origem === 'camera') at.capture = 'environment';
    if (varias) at.multiple = true;
    var inp = h('input', at);
    inp.addEventListener('change', function () {
      var files = Array.prototype.slice.call(inp.files || []); try { inp.value = ''; } catch (e) {}
      if (files.length) processaFotos(alvo, files, origem, depois);
    });
    return h('label', { class: 'btn sm filelab' }, texto, inp);
  }
  function agoraMin() { return LV.isoParaMin(new Date().toISOString()); }
  /* passa as fotos pela tela de foto, uma a uma, na ordem */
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
    var codigo = alvo.fixa || proxCodigo(alvo.extra), titulo = 'Foto ' + codigo + (total > 1 ? ' (' + pos + ' de ' + total + ')' : '');
    toast('Processando foto...', 1200);
    var tirada = origem === 'galeria' ? LV.dataExif(file) : Promise.resolve(agoraMin());
    return Promise.all([tirada, LV.comprimir(file)]).then(function (x) {
      toast('');
      return LV.editorRostos(x[1].blob, titulo, {}).then(function (ed) {
        if (!ed) return;
        var cod = alvo.fixa || proxCodigo(alvo.extra), velha = fotoDe(cod);
        var rec = { fid: LV.uuid(), levId: S.cur.id, codigo: cod, blob: ed.blob, w: ed.w, h: ed.h, revisada: true, cobertas: ed.cobertas || 0, criado_em: new Date().toISOString(), enviada: false, origem: origem, tirada_em: x[0] || '' };
        return (velha ? LV.db.delFoto(velha.fid) : Promise.resolve()).then(function () { return LV.db.putFoto(rec); }).then(recarregaFotos);
      });
    }, function () { toast(''); return 'erro'; }).catch(function (e) { toast('Não foi possível processar a foto: ' + (e && e.message || e), 6000); });
  }
  function reedita(f) {
    return LV.editorRostos(f.blob, 'Foto ' + f.codigo, { edicao: true }).then(function (ed) {
      if (!ed) return;
      f.blob = ed.blob; f.w = ed.w; f.h = ed.h; f.revisada = true; f.cobertas = (f.cobertas || 0) + ed.cobertas; f.enviada = false;
      return LV.db.putFoto(f).then(function () { return recarregaFotos(); }).then(function () { return acertaCamposFoto(); });
    });
  }
  function removeFoto(f) {
    if (!confirm('Remover a foto ' + f.codigo + '?')) return;
    LV.db.delFoto(f.fid).then(recarregaFotos).then(function () { return acertaCamposFoto(); });
  }
  /* depois de mexer nas fotos: recalcula, salva e atualiza a tela sem sair do ponto em que a pessoa estava */
  function acertaCamposFoto() {
    LV.deriva(S.cur, S.fotos, S.model);
    var y = window.scrollY, alvoBloco = /\/b\/(\d+)/.exec(location.hash);
    return save().then(function () {
      if (alvoBloco && +alvoBloco[1] === 9) { vBloco(9); window.scrollTo(0, y); }
      else Array.prototype.forEach.call(document.querySelectorAll('[data-atalho]'), function (el) { if (el._refresh) el._refresh(); });
    });
  }
  /* atalho de foto no proprio campo (spec: foto_em, foto_quando, foto_hint): a foto entra no item foto_em e a pessoa continua onde estava */
  function atalhoFoto(d, store) {
    var pref = d.foto_em, box = h('div', { class: 'atalho', 'data-atalho': d.key });
    function monta() {
      var n = fotosDoItem(pref).length, prox = proxCodigo(pref);
      box.innerHTML = '';
      add(box, [h('p', { class: 'hint', text: LV.clean(d.foto_hint) }),
        h('div', { class: 'btnrow' }, botaoFoto({ extra: pref }, 'Tirar foto', 'camera', false, prox), botaoFoto({ extra: pref }, 'Da galeria', 'galeria', true, prox)),
        h('p', { class: 'fstat', 'data-atalho-cont': pref, text: n + ' foto(s) no item ' + pref })]);
    }
    box._refresh = monta; monta();
    box.hidden = (d.foto_quando || []).indexOf(String((store || {})[d.key] === undefined ? '' : store[d.key])) < 0;
    return box;
  }

  /* ---------- Finalizar ---------- */
  function numOuNull(v) { return /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? +String(v).trim() : null; }
  LV.pendencias = function (l, fotos, model) {
    var p = [], D = l.dados;
    function falta(key, msg) { var d = model.fields[key]; if (!D[key]) p.push({ bloco: d.block, key: key, msg: msg }); }
    falta('c1_02', 'Unidade: informe o nome (1.02)');
    falta('c1_18', 'Data da visita (1.18)'); falta('c1_19', 'Hora de chegada (1.19)');
    falta('c1_23', 'Quem levantou: nome e ID (1.23)');
    if (!String(D.c1_30 || '').trim()) p.push({ bloco: '1', key: 'c1_30', msg: 'Áreas: marque as áreas que funcionam neste local (1.30)' });
    Object.keys(D).forEach(function (k) {
      var d = model.fields[k]; if (!d) return;
      if (!LV.valid(d.kind, D[k])) p.push({ bloco: d.block, key: k, msg: d.code + (d.colLabel ? ' (' + d.colLabel + ')' : '') + ': formato inválido, ' + LV.fmtMsg[d.kind] });
    });
    if (D.c1_19 && D.c1_20 && LV.valid('time', D.c1_19) && LV.valid('time', D.c1_20) && D.c1_20 < D.c1_19) p.push({ bloco: '1', key: 'c1_20', msg: 'Hora de saída (1.20) anterior à hora de chegada (1.19)' });
    LV.areasMarcadas(l, model).forEach(function (id) {
      if (!LV.areaConcluida(l, id)) p.push({ area: id, parte: 1, key: null, msg: 'Área ' + LV.areaNome(model, id) + ': falta concluir a avaliação.' });
      else LV.pendenciasArea(l, id, model).forEach(function (x) { p.push(x); });
    });
    fotos.forEach(function (f) { if (!f.revisada) p.push({ bloco: '9', key: undefined, cod: f.codigo, msg: 'Foto ' + f.codigo + ': confira rostos e placas e salve' }); });
    var semFoto = [];
    (model.calcs.foto_feita || []).forEach(function (k) { if (D[k] !== 'Feita') semFoto.push(model.fields[k].code); });
    if (semFoto.length && !String(D.c9_09 || '').trim()) p.push({ bloco: '9', key: 'c9_09', msg: 'Fotos obrigatórias não feitas: ' + semFoto.join(', ') + '. Explique no item 9.09.' });
    /* finalizacao em outro dia: o aplicativo nao inventa a hora de saida */
    if (!D.c1_20 && D.c1_18 && LV.valid('date', D.c1_18) && D.c1_18 !== LV.hojeBr()) p.push({ bloco: '1', key: 'c1_20', msg: 'Hora de saída (1.20): a visita foi em outro dia. Informe a hora em que você saiu da unidade.' });
    return p;
  };
  /* avisos: aparecem na revisao, mas nao impedem finalizar */
  LV.avisos = function (l, fotos, model) {
    var a = [], D = l.dados;
    if (!(l.geo && typeof l.geo.lat === 'number')) a.push({ bloco: '1', key: null, msg: 'Localização não registrada. Toque em Registrar localização quando estiver na unidade (Bloco 1).' });
    LV.areasMarcadas(l, model).forEach(function (id) {
      var A = (l.areas && l.areas[id] && l.areas[id].dados) || {}, nome = LV.areaNome(model, id);
      function aviso(parte, key, msg) { a.push({ area: id, parte: parte, key: key, msg: nome + ': ' + msg }); }
      var c6 = numOuNull(A.c6_06), c3 = numOuNull(A.c3_01_c1);
      if (c6 !== null && c3 !== null && c6 > c3) aviso(4, 'c6_06', 'guichês atendendo (6.06) em número maior que o total de guichês (3.01).');
      model.parts.forEach(function (pt) {
        pt.items.forEach(function (it) {
          if (it.type !== 'grid') return;
          it.rows.forEach(function (r) {
            if (r.soma_de || (r.areas && r.areas.indexOf(id) < 0)) return;
            var pr = null, at = null;
            r.cells.forEach(function (d) { if (d.colLabel === 'Presentes') pr = d; if (d.colLabel === 'Atendendo') at = d; });
            if (!pr || !at) return;
            var vp = numOuNull(A[pr.key]), va = numOuNull(A[at.key]);
            if (vp !== null && va !== null && va > vp) aviso(2, at.key, 'item ' + r.code + ', atendendo em número maior que presentes.');
          });
        });
      });
      if (['c6_02', 'c6_03', 'c6_04', 'c6_05', 'c6_06'].every(function (k) { return A[k] === undefined || A[k] === ''; })) aviso(4, 'c6_02', 'a fila não foi contada (parte Fila agora).');
    });
    var sem = [];
    (model.calcs.foto_feita || []).forEach(function (k) { if (D[k] !== 'Feita') sem.push(model.fields[k].code); });
    if (sem.length && String(D.c9_09 || '').trim()) a.push({ bloco: '9', key: 'c9_09', msg: 'Fotos obrigatórias não feitas: ' + sem.join(', ') + '.' });
    var forad = fotos.filter(function (f) { var i = LV.fotoInfo(f, D.c1_18 || ''); return i.fora || i.sem; }).map(function (f) { return f.codigo; })
      .sort(function (x, y) { return x < y ? -1 : (x > y ? 1 : 0); });
    if (forad.length) a.push({ bloco: '9', key: null, msg: 'Fotos que não são do dia da visita ou sem data: ' + forad.join(', ') + '.' });
    return a;
  };
  function vFinalizar() {
    var l = S.cur;
    if (l.situacao !== 'rascunho') return go('/lev/' + l.id + '/resumo');
    LV.deriva(l, S.fotos, S.model);
    var p = LV.pendencias(l, S.fotos, S.model), av = LV.avisos(l, S.fotos, S.model);
    function href(x) {
      if (x.area) return '#/lev/' + l.id + '/a/' + x.area + '/' + (x.parte || 1) + (x.key ? '?f=' + x.key : '');
      return '#/lev/' + l.id + '/b/' + x.bloco + (x.key ? '?f=' + x.key : '');
    }
    var M0 = S.model;
    function grupoDe(x) { return x.area ? 'Área: ' + LV.areaNome(M0, x.area) : M0.blocks.filter(function (b) { return b.id === x.bloco; })[0].title; }
    function ordemDe(x) { return x.area ? 2.5 + LV.areaOrdem(M0, x.area) / 10 : +x.bloco; }
    var porGrupo = {}, ordens = {};
    p.forEach(function (x) { var g = grupoDe(x); (porGrupo[g] = porGrupo[g] || []).push(x); ordens[g] = ordemDe(x); });
    var lista = Object.keys(porGrupo).sort(function (a, b) { return ordens[a] - ordens[b]; }).map(function (g) {
      return h('div', { class: 'card2' }, h('b', { text: g }), porGrupo[g].map(function (x) {
        return h('div', { class: 'pend' }, h('span', { text: x.msg + ' ' }), h('a', { class: 'lk', href: href(x), text: 'Ir ao campo' }));
      }));
    });
    var listaAv = av.length ? h('div', { class: 'card2', id: 'avisos' }, h('b', { text: 'Avisos (não impedem finalizar)' }), av.map(function (x) {
      return h('div', { class: 'pend aviso-i' }, h('span', { text: x.msg + ' ' }), h('a', { class: 'lk', href: href(x), text: 'Ir ao campo' }));
    })) : null;
    var tem = S.fotos.length > 0;
    var chk = h('input', { type: 'checkbox', id: 'chk-rostos' });
    var fmsg = h('p', { class: 'msg', id: 'fin-msg', role: 'alert' });
    var chkLab = h('label', { class: 'chk', id: 'chk-lab' }, chk, ' Confirmo que os rostos e as placas de veículos foram cobertos em todas as fotos.');
    var btn = h('button', { class: 'btn', id: 'btn-finalizar', text: 'Finalizar levantamento', onclick: tenta });
    chk.addEventListener('change', function () { if (chk.checked) { fmsg.textContent = ''; chkLab.classList.remove('hl'); } });
    function tenta() {
      if (p.length) { fmsg.textContent = 'Resolva antes as ' + p.length + ' pendência(s) da lista acima.'; return; }
      if (tem && !chk.checked) { fmsg.textContent = 'Falta marcar a confirmação das fotos, logo acima.'; chkLab.classList.add('hl'); chkLab.scrollIntoView({ block: 'center' }); return; }
      fmsg.textContent = ''; finaliza();
    }
    function hhmm(iso) { return LV.isoParaMin(iso).slice(11); }
    function finaliza() {
      btn.disabled = true;
      LV.normalizaNumeros(l, S.model);
      /* 1.20: a hora de agora a cada finalizacao feita no dia da visita, a nao ser que a pessoa tenha digitado outra hora depois da ultima
         gravacao do app. Finalizacao (ou correcao) em outro dia nao mexe na hora de saida: seria a hora de outro dia. */
      var agora = LV.agoraHora(), atualFim = l.dados.c1_20;
      var doApp = !atualFim || (l.auto_fim ? atualFim === l.auto_fim : (!!l.finalizado_em && atualFim === hhmm(l.finalizado_em)));
      var noDia = !l.dados.c1_18 || l.dados.c1_18 === LV.hojeBr();
      if (doApp && noDia) { l.dados.c1_20 = agora; l.auto_fim = agora; }
      var agoraIso = new Date().toISOString();
      if (!l.primeira_finalizacao_em) l.primeira_finalizacao_em = agoraIso;
      l.situacao = 'finalizado'; l.finalizado_em = agoraIso; l.tentativas = 0; l.proxima_tentativa = null; l.ultimo_erro = '';
      l.pdf = LV.novoEstadoPdf(l);
      LV.deriva(l, S.fotos, S.model);
      LV.getConfig().then(function (c) { if (c.url && c.token) l.situacao = 'aguardando'; }).then(save).then(function () {
        go('/lev/' + l.id + '/resumo'); LV.enviarPendentes(true);
        LV.garantePdf(l).catch(function () { /* o envio tenta de novo; o PDF e gerado quando for enviado */ });
      });
    }
    render([topbar('Finalizar', '/lev/' + l.id + '/' + (l.passo || 'b/1')), h('main', { class: 'wrap' },
      h('div', { class: 'card' }, h('h1', { text: 'Revisão final' }), h('p', { text: l.unidade.nome }),
        p.length ? h('p', { class: 'msg', id: 'npend', text: p.length + ' pendência(s) para resolver:' }) : h('p', { class: 'ok', id: 'npend', text: 'Sem pendências. Campos mínimos preenchidos e formatos válidos.' })),
      lista, listaAv,
      tem ? chkLab : null, fmsg, btn,
      h('a', { class: 'btn sec', href: '#/lev/' + l.id + '/' + (l.passo || 'b/1'), text: 'Voltar ao preenchimento' }))]);
  }

  /* ---------- Resumo / PDF / envio ---------- */
  function vResumo() {
    var l = S.cur;
    var info = h('p', { class: 'msg', id: 'rs-msg' });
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
    render([topbar('Levantamento', '/'), h('main', { class: 'wrap' }, h('div', { class: 'card' },
      h('button', { type: 'button', class: 'btn corrigir', id: 'btn-corrigir', text: 'Corrigir', onclick: function () { corrigir(l.id); } }),
      h('p', { class: 'hint', text: 'Corrigir reabre este mesmo levantamento. Ao finalizar de novo, a planilha é atualizada na mesma linha.' }),
      h('h1', { text: l.unidade.nome }), h('p', null, h('span', { class: 'st st-' + l.situacao, id: 'rs-status', text: STATUS[l.situacao] })),
      h('p', { class: 'hint', text: 'Visita ' + (l.dados.c1_18 || '') + ' | finalizado em ' + fmtDataHora(l.finalizado_em) + (l.enviado_em ? ' | enviado em ' + fmtDataHora(l.enviado_em) : '') }),
      h('p', { class: 'hint', text: 'ID ' + l.id }), h('p', { class: 'hint', text: 'Fotos: ' + ne + ' de ' + nf + ' enviadas' }),
      h('p', { class: 'hint', id: 'rs-pdf', 'data-estado': p ? p.estado : 'pendente', text: pdfTxt }),
      l.ultimo_erro && l.situacao !== 'enviado' ? h('p', { class: 'msg', id: 'rs-erro', text: 'Último erro de envio: ' + LV.msgErro(l.ultimo_erro) + (l.proxima_tentativa ? ' (nova tentativa automática após ' + fmtDataHora(l.proxima_tentativa) + ')' : '') }) : null),
      h('div', { class: 'card' }, h('label', { class: 'chk' }, mini, ' Incluir miniaturas das fotos no PDF'),
        navigator.canShare ? h('button', { class: 'btn', id: 'btn-share', text: 'Compartilhar PDF', onclick: function () { pdf('share'); } }) : null,
        h('button', { class: navigator.canShare ? 'btn sec' : 'btn', id: 'btn-pdf', text: 'Baixar PDF', onclick: function () { pdf('down'); } }), info,
        h('p', { class: 'hint', text: 'O PDF segue sozinho para a CGIS.' })),
      h('div', { class: 'card' }, l.situacao === 'enviado' ? h('p', { class: 'ok', text: 'Recebido pelo servidor.' }) : null,
        l.situacao !== 'enviado' || (p && p.estado !== 'enviado') ? h('button', { class: 'btn', id: 'btn-enviar', text: 'Enviar agora', onclick: function () { enviarAgora(info); } }) : null),
      h('a', { class: 'btn sec', href: '#/', text: 'Voltar ao início' }),
      h('button', { class: 'btn danger', id: 'btn-apagar', text: 'Apagar do aparelho', onclick: function () {
        if (!confirm('Apagar este levantamento deste aparelho? ' + (l.situacao === 'enviado' ? '' : 'ELE AINDA NÃO FOI ENVIADO.'))) return;
        LV.db.delFotosDe(l.id).then(function () { return LV.db.delAnexosDe(l.id); }).then(function () { return LV.db.delLev(l.id); }).then(function () { S.cur = null; go('/'); });
      } }))]);
  }

  /* ---------- Levantamento de versao anterior ---------- */
  function vAnterior() {
    var l = S.cur, info = h('p', { class: 'msg', id: 'rs-msg' });
    var pode = l.situacao === 'finalizado' || l.situacao === 'aguardando';
    render([topbar('Versão anterior', '/'), h('main', { class: 'wrap' }, h('div', { class: 'card' },
      h('h1', { text: 'Levantamento da versão anterior' }), h('p', { text: l.unidade.nome || '' }),
      h('p', null, h('span', { class: 'st st-' + l.situacao, id: 'rs-status', text: STATUS[l.situacao] })),
      h('p', { class: 'hint', text: 'Este levantamento foi feito em uma versão anterior do aplicativo e não pode mais ser editado. ' + (pode ? 'Ele ainda pode ser enviado como está.' : (l.situacao === 'enviado' ? 'Já foi recebido pelo servidor.' : 'Como é rascunho, não pode ser enviado: apague e refaça na versão atual.')) }),
      l.ultimo_erro && l.situacao !== 'enviado' ? h('p', { class: 'msg', text: 'Último erro de envio: ' + LV.msgErro(l.ultimo_erro) }) : null,
      pode ? h('button', { class: 'btn', id: 'btn-enviar', text: 'Enviar agora', onclick: function () { enviarAgora(info); } }) : null, info,
      h('a', { class: 'btn sec', href: '#/', text: 'Voltar ao início' }),
      h('button', { class: 'btn danger', id: 'btn-apagar', text: 'Apagar do aparelho', onclick: function () {
        if (!confirm('Apagar este levantamento deste aparelho? ' + (l.situacao === 'enviado' ? '' : 'ELE AINDA NÃO FOI ENVIADO.'))) return;
        LV.db.delFotosDe(l.id).then(function () { return LV.db.delAnexosDe(l.id); }).then(function () { return LV.db.delLev(l.id); }).then(function () { S.cur = null; go('/'); });
      } })))]);
  }

  /* ---------- inicializacao ---------- */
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
      window.LVAPP = S; // diagnostico e testes
      registraSW();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      window.addEventListener('hashchange', route);
      route(); LV.iniciaFila(); LV.reconfereCodigo(true); listasSilencioso();
      document.documentElement.setAttribute('data-pronto', '1');
    }).catch(function (e) {
      $app.textContent = 'Não foi possível iniciar o aplicativo: ' + e.message;
    });
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
