/* Modelo do formulario: tudo vem de spec.json. Chaves de dados conforme o contrato com o servidor. */
(function () {
  var LV = window.LV = window.LV || {};
  LV.CGIS_TXT = 'Preenchido pela CGIS na base';

  LV.clean = function (s) { return typeof s === 'string' ? s.replace(/[\u2013\u2014]/g, '-') : s; };
  /* plural: LV.pl(1, 'foto', 'fotos') = "1 foto"; LV.pl(2, ...) = "2 fotos"; com o 4o argumento, o zero vira texto ("Nenhuma foto") */
  LV.pl = function (n, um, varios, zero) {
    n = +n || 0;
    if (n === 0 && zero) return zero;
    return n + ' ' + (n === 1 ? um : varios);
  };

  function keyOf(code) { return 'c' + code.replace('.', '_'); }
  function norm(k) { return (k === 'txt' || k === 'text') ? 'text' : k; }

  /* Constroi blocos comuns, partes de area, itens e dicionarios de campos a partir do spec.
     fields: campos dos blocos comuns (guardados em l.dados). afields: campos das partes de area (guardados em l.areas[ID].dados;
     as mesmas chaves valem para todas as areas, e cada linha leva a lista de areas em que aparece, ou null = todas). */
  LV.buildModel = function (spec) {
    var fields = {}, afields = {}, auto = {}, calcs = {}, apc = {};
    var lists = {};
    Object.keys(spec.lists || {}).forEach(function (k) { lists[k] = spec.lists[k].slice(); });
    function def(r, bid, ex) {
      var d = { key: keyOf(r.code), code: r.code, label: r.label, kind: norm(r.kind), opts: r.opts || null, cgis: !!r.cgis, block: bid,
        opts_ref: r.opts_ref || null, extra: r.extra || null, primeiro: r.primeiro || null, hint: r.hint || '', when: r.when || null,
        auto: r.auto || null, calc: r.calc || null, sem_agora: !!r.sem_agora, obrig: !!r.obrig, areas: r.so_areas || null,
        foto_em: r.foto_em || null, foto_quando: r.foto_quando || null, foto_hint: r.foto_hint || '',
        escala: r.escala || null, opts_desc: r.opts_desc || null, res: !!r.res, curto: r.curto || '',
        alerta: r.alerta || null, cobre: r.cobre || null, cols2: !!r.cols2, opc: !!r.opc, optsArea: r.opts_por_area || null, resGrupo: r.res_grupo || null };
      if (ex) for (var k in ex) d[k] = ex[k];
      if (d.escala && !d.foto_em) { d.foto_em = '9.08'; d.foto_quando = ['Ruim']; d.foto_hint = 'Se puder, fotografe o problema. A foto é opcional e entra em "Fotos adicionais".'; }
      return d;
    }
    function registra(d, daArea) {
      if (daArea) return;
      if (d.auto) (auto[d.auto] = auto[d.auto] || []).push(d.key);
      if (d.calc) (calcs[d.calc] = calcs[d.calc] || []).push(d.key);
    }
    /* monta os itens de um bloco ou parte; daArea = true: os campos vao para afields */
    function itens(b, daArea) {
      var items = [], alvo = daArea ? afields : fields;
      b.groups.forEach(function (g) {
        var t = g.type;
        if (t === 'fields') {
          var rows = g.rows.map(function (r) { var d = def(r, b.id); alvo[d.key] = d; registra(d, daArea); if (d.auto === 'agora_primeira_contagem') d.apcPai = true; return d; });
          var apcKey = null;
          rows.forEach(function (d) { if (d.auto === 'agora_primeira_contagem') apcKey = d.key; });
          if (apcKey) rows.forEach(function (d) { if (d.key !== apcKey) apc[d.key] = apcKey; });
          items.push({ type: 'fields', mais: g.mais || null, copiar: !!g.copiar, subtitle: g.subtitle, nota: g.nota || '', recolhido: !!g.recolhido, opc: !!g.opc || !!g.recolhido, soPlanilha: !!g.so_planilha, rows: rows });
        } else if (t === 'grid' || t === 'selgrid') {
          var sel = t === 'selgrid';
          var cols = g.cols.map(function (c) { return sel ? c[0] : c; });
          var ids = g.ids || cols.map(function (_, i) { return i + 1; });
          var rows2 = g.rows.map(function (r) {
            var row = { code: r.code, label: r.label, hint: r.hint || '', cgis: !!r.cgis, soma_de: r.soma_de || null, areas: r.so_areas || null, cobre: r.cobre || null, res: !!r.res, resGrupo: r.res_grupo || null, curto: r.curto || '', obrig: !!r.obrig, todas: r.obrig === 'todas', opc: !!r.opc || !!g.opc, cells: [] };
            if (r.cgis) return row;
            cols.forEach(function (cn, i) {
              var kind = sel ? 'sel' : (g.kinds && g.kinds[ids[i]] ? g.kinds[ids[i]] : (norm(r.kind) !== 'text' ? norm(r.kind) : norm(g.cell || 'txt')));
              var ex = { key: keyOf(r.code) + '_c' + ids[i], kind: kind, colLabel: cn, colId: ids[i], opts: sel ? g.cols[i][1] : null, row: row };
              var d = def(r, b.id, ex);
              if (r.soma_de) { d.calc = 'soma_linha'; d.somaFrom = r.soma_de.map(function (rc) { return keyOf(rc) + '_c' + ids[i]; }); }
              else if (g.dif && g.dif.col === ids[i]) { d.calc = 'dif'; d.difTotal = keyOf(r.code) + '_c' + g.dif.total; d.difMenos = keyOf(r.code) + '_c' + g.dif.menos; }
              else if (g.soma && g.soma.col === ids[i]) { d.calc = 'soma'; d.somaFrom = g.soma.de.map(function (id) { return keyOf(r.code) + '_c' + id; }); }
              if (sel && g.dep) g.dep.forEach(function (dp) { if (dp.col === ids[i]) d.when = { key: keyOf(r.code) + '_c' + dp.de, in: dp.in }; });
              alvo[d.key] = d; row.cells.push(d);
            });
            return row;
          });
          items.push({ type: 'grid', subtitle: g.subtitle, nota: g.nota || '', opc: !!g.opc, cols: cols, ids: ids, rows: rows2, sel: sel, copiar: !!g.copiar, difCol: g.dif ? g.dif.col : null, adicionar: g.adicionar || '' });
        } else if (t === 'paras') {
          items.push({ type: 'paras', items: g.items });
        } else if (t === 'static') {
          items.push({ type: 'static', subtitle: g.subtitle, cols: g.cols, rows: g.rows, note: g.note || [] });
        }
      });
      return { id: b.id, title: b.title, lead: b.lead, tail: b.tail, vazio: b.vazio || '', cartao: b.cartao || null, quando: b.quando || null, items: items };
    }
    var blocks = spec.blocks.map(function (b) { return itens(b, false); });
    var parts = (spec.area_parts || []).map(function (p) { return itens(p, true); });
    /* etapas da unidade (cada uma com as suas telas) e posicao de cada campo: {etapa, n} (telas da unidade) ou {parte: n} (telas de cada item marcado) */
    var etapas = (spec.etapas || []).map(function (e) {
      return { id: e.id, title: e.title, curto: e.curto || e.title, antes: !!e.antes, quando: e.quando || null, tipo: 'unid', telas: e.blocos.map(function (bid) { return blocks.filter(function (b) { return b.id === bid; })[0]; }) };
    });
    var telaDe = {};
    etapas.forEach(function (e) { e.telas.forEach(function (t, i) { telaDe[t.id] = { etapa: e.id, n: i + 1 }; }); });
    parts.forEach(function (p, i) { telaDe[p.id] = { parte: true, n: i + 1 }; });
    return { spec: spec, blocks: blocks, parts: parts, etapas: etapas, telaDe: telaDe, tipos: (spec.tipos_unidade || []).slice(),
      areas: (spec.areas || []).map(function (a) { return { id: a.id, nome: a.nome, curto: a.curto || a.nome, desc: a.desc || '' }; }),
      fields: fields, afields: afields, lists: lists, auto: auto, calcs: calcs, apc: apc };
  };

  /* Troca a lista de empresas pela baixada do servidor (se tiver ao menos 1 item); sem ela, vale a do spec */
  LV.aplicaListas = function (model, baixada) {
    var e = baixada && baixada.dados && baixada.dados.empresas;
    if (Array.isArray(e) && e.length) model.lists.empresas = e.map(String);
    else model.lists.empresas = (model.spec.lists.empresas || []).slice();
    LV.unidadesGeo = baixada && baixada.dados && baixada.dados.unidades_geo && typeof baixada.dados.unidades_geo === 'object' ? baixada.dados.unidades_geo : {};
  };

  /* ---------- localizacao: distancia do celular ate o endereco cadastrado ----------
     Mesma regra do servidor (LIMITE_LOCAL_M no Apps Script). A coordenada da unidade vem da lista baixada do servidor
     (unidades_geo: {id: [lat, lon, qualidade]}), guardada no aparelho; sem ela, vale lat e lon do cadastro do aplicativo. */
  LV.LIMITE_LOCAL_M = 300;
  LV.MARGEM_FRACA_M = 150;  /* acima desta margem o GPS e fraco demais para dizer se bate ou nao */
  LV.MARGEM_MAX_M = 100;   /* a margem do GPS entra na conta, mas so ate este valor */
  LV.unidadesGeo = LV.unidadesGeo || {};
  LV.distanciaM = function (lat1, lon1, lat2, lon2) {
    var R = 6371000, rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };
  /* {lat, lon, q} da unidade, ou null quando a CGIS ainda nao tem a coordenada */
  LV.geoDaUnidade = function (u) {
    if (!u || u.listada === false || !u.id) return null;
    var g = LV.unidadesGeo && LV.unidadesGeo[u.id];
    if (Array.isArray(g) && isFinite(parseFloat(g[0])) && isFinite(parseFloat(g[1]))) return { lat: parseFloat(g[0]), lon: parseFloat(g[1]), q: String(g[2] || '') };
    if (u.lat !== undefined && u.lon !== undefined && isFinite(parseFloat(u.lat)) && isFinite(parseFloat(u.lon))) return { lat: parseFloat(u.lat), lon: parseFloat(u.lon), q: String(u.geo_q || '') };
    return null;
  };
  /* abaixo de 1 km, em metros; de 1 km em diante, em km com uma casa (vírgula) */
  LV.fmtDistancia = function (m) {
    if (m < 1000) return Math.round(m) + ' m';
    return (Math.round(m / 100) / 10).toFixed(1).replace('.', ',') + ' km';
  };
  /* Situacao da localizacao registrada:
     estado: 'sem' (nao registrada) | 'nao_listada' | 'sem_coord' | 'fraco' (margem do GPS acima de 150 m) | 'aproximada' (so informa a distancia) | 'dentro' | 'fora'
     Com qualidade ROOFTOP, RANGE_INTERPOLATED ou CGIS (coordenada digitada pela CGIS) o endereco e confiavel: dentro do raio mais a margem do GPS vale "Você está na unidade", fora dele pede confirmação. */
  LV.geoAvalia = function (l) {
    var g = l && l.geo, out = { estado: 'sem', dist: null, margem: 0, q: '' };
    if (!g || typeof g.lat !== 'number') return out;
    out.margem = Math.max(0, Math.round(+g.precisao_m || 0));
    var u = l.unidade || {};
    if (u.listada === false) { out.estado = 'nao_listada'; return out; }
    var c = LV.geoDaUnidade(u);
    if (!c) { out.estado = 'sem_coord'; return out; }
    out.dist = LV.distanciaM(g.lat, g.lon, c.lat, c.lon); out.q = c.q;
    if (out.margem > LV.MARGEM_FRACA_M) { out.estado = 'fraco'; return out; }
    if (c.q !== 'ROOFTOP' && c.q !== 'RANGE_INTERPOLATED' && c.q !== 'CGIS') { out.estado = 'aproximada'; return out; }
    out.estado = out.dist <= LV.LIMITE_LOCAL_M + Math.min(out.margem, LV.MARGEM_MAX_M) ? 'dentro' : 'fora';
    return out;
  };

  /* Saida (resumo, PDF): a opcao "Outro (escrever abaixo)" vira "Outro: <texto digitado>", nunca o rotulo literal */
  LV.OUTRO_LABEL = 'Outro (escrever abaixo)';
  LV.OUTRO_TEXTO = { c5_30: 'c5_31' };
  LV.valorSaida = function (key, v, st) {
    if (typeof v !== 'string' || v.indexOf(LV.OUTRO_LABEL) < 0) return v;
    var tk = LV.OUTRO_TEXTO[key], tx = tk && st ? String(st[tk] || '').trim() : '';
    return v.split('; ').map(function (x) { return x === LV.OUTRO_LABEL ? (tx ? 'Outro: ' + tx : 'Outro') : x; }).join('; ');
  };

  /* Titulo da tela de area: "Chefia e supervisores" vira so "Chefia" na area sem prestador (SAT), que nao tem supervisores de empresa */
  LV.tituloParte = function (b, areaId, l) {
    if (b.id !== 'che' || !areaId) return b.title;
    var tem = b.items.some(function (it) { return it.type === 'fields' && it.rows.some(function (d) { return d.areas && LV.naArea(d, areaId, l); }); });
    return tem ? b.title : 'Chefia';
  };

  /* Lista plana de chaves gravaveis dos blocos comuns, na ordem do spec. Inclui auto e calc; exclui so cgis. */
  LV.fieldKeys = function (model) {
    var out = [];
    model.blocks.forEach(function (b) {
      b.items.forEach(function (it) {
        if (it.type === 'fields') it.rows.forEach(function (d) { if (!d.cgis) out.push(d.key); });
        else if (it.type === 'grid') it.rows.forEach(function (r) { r.cells.forEach(function (d) { out.push(d.key); }); });
      });
    });
    return out;
  };
  /* Idem para as partes de area (mesma lista para todas as areas) */
  LV.areaFieldKeys = function (model) {
    var out = [];
    model.parts.forEach(function (b) {
      b.items.forEach(function (it) {
        if (it.type === 'fields') it.rows.forEach(function (d) { out.push(d.key); });
        else if (it.type === 'grid') it.rows.forEach(function (r) { r.cells.forEach(function (d) { out.push(d.key); }); });
      });
    });
    return out;
  };

  /* ---------- opcoes de um campo ---------- */
  function semPrep(s) { return LV.semAcento(s).replace(/\b(de|do|da|dos|das)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  LV.opcoes = function (d, ctx) {
    ctx = ctx || {};
    var lists = ctx.lists || (LV.model && LV.model.lists) || {};
    var base = d.opts ? d.opts.slice() : (d.opts_ref && lists[d.opts_ref] ? lists[d.opts_ref].slice() : []);
    /* lista que muda conforme a area (ex.: servicos oferecidos: cada diretoria tem os seus) */
    if (d.optsArea) base = (d.optsArea[ctx.areaId] || []).slice();
    if (d.primeiro === 'unidade_municipio' && ctx.municipio) {
      var alvo = semPrep(ctx.municipio), i;
      for (i = 0; i < base.length; i++) if (semPrep(base[i]) === alvo) break;
      if (i < base.length) base.unshift(base.splice(i, 1)[0]);
    }
    if (d.extra) d.extra.forEach(function (x) { if (base.indexOf(x) < 0) base.push(x); });
    return base;
  };

  /* ---------- condicoes (when) ---------- */
  function cond(c, st) {
    if (!c) return true;
    if (c.any) return c.any.some(function (x) { return cond(x, st); });
    if (c.all) return c.all.every(function (x) { return cond(x, st); });
    var v = st && st[c.key] !== undefined && st[c.key] !== null ? String(st[c.key]) : '';
    if (c.in) return c.in.indexOf(v) >= 0;
    if (c.not_in) return c.not_in.indexOf(v) < 0;
    if (c.gt !== undefined) return /^\d+$/.test(v.trim()) && +v.trim() > c.gt;
    if (c.filled) return v.trim() !== '';
    if (c.has) return v.split('; ').indexOf(c.has) >= 0;
    return true;
  }
  LV.visivel = function (d, store) { return !d || !d.when || cond(d.when, store || {}); };

  /* ---------- codigo de acesso ---------- */
  LV.normCodigo = function (x) { return String(x === undefined || x === null ? '' : x).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  LV.fmtCodigo = function (x) {
    var n = LV.normCodigo(x);
    if (n.length > 12) return n;
    return n.replace(/(.{4})(?=.)/g, '$1-');
  };

  /* Texto colado com o nome junto: se ha exatamente um trecho XXXX-XXXX-XXXX (sem letra ou numero colado antes ou depois)
     e sobra mais coisa, devolve so o trecho; senao null. */
  LV.extraiCodigo = function (bruto) {
    var s = String(bruto === undefined || bruto === null ? '' : bruto), re = /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}/, achados = [], i;
    for (i = 0; i < s.length; i++) {
      if (i > 0 && /[A-Za-z0-9]/.test(s.charAt(i - 1))) continue;
      var m = re.exec(s.slice(i));
      if (m && !/[A-Za-z0-9]/.test(s.charAt(i + 14) || '')) achados.push(m[0]);
    }
    if (achados.length !== 1) return null;
    return LV.normCodigo(s).length > LV.normCodigo(achados[0]).length ? achados[0] : null;
  };

  /* ---------- fotos: origem e dia ---------- */
  function p2(n) { return ('0' + n).slice(-2); }
  /* ISO completo -> 'AAAA-MM-DDTHH:MM' no horario do aparelho */
  LV.isoParaMin = function (iso) {
    var d = new Date(iso); if (!iso || isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  };
  /* ISO -> 'dd/mm/aaaa hh:mm' no horario do aparelho */
  LV.isoParaBr = function (iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(LV.isoParaMin(iso)); return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : '';
  };
  /* Origem, data e avisos de uma foto (registro antigo sem origem vale como camera, com a data de criado_em) */
  LV.fotoInfo = function (f, visitaBr) {
    var origem = f.origem === 'galeria' ? 'galeria' : 'camera';
    var t = f.tirada_em !== undefined && f.tirada_em !== null ? f.tirada_em : (origem === 'camera' ? LV.isoParaMin(f.criado_em) : '');
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(t || '');
    var dia = m ? m[3] + '/' + m[2] + '/' + m[1] : '', hora = m ? m[4] + ':' + m[5] : '';
    var rotulo = origem === 'camera' ? (m ? 'Câmera, ' + dia + ' ' + hora : 'Câmera') : (m ? 'Galeria, foto de ' + dia + ' ' + hora : 'Galeria, sem data na foto');
    var fora = !!m && !!visitaBr && dia !== visitaBr, sem = !m;
    return { origem: origem, dia: dia, hora: hora, rotulo: rotulo, fora: fora, sem: sem,
      aviso: fora ? 'Esta foto não é do dia da visita.' : (sem ? 'Não foi possível confirmar o dia desta foto.' : '') };
  };

  function minutos(v) { var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v || ''); return m ? +m[1] * 60 + +m[2] : null; }
  LV.minutos = minutos;

  /* ---------- areas ---------- */
  /* ids das areas marcadas em 1.30, na ordem fixa da lista */
  LV.areasMarcadas = function (l, model) {
    var marc = String((l.dados || {}).c1_30 || '').split('; ').filter(Boolean);
    return model.areas.filter(function (a) { return marc.indexOf(a.nome) >= 0; }).map(function (a) { return a.id; });
  };
  LV.areaNome = function (model, id) { var r = model.areas.filter(function (a) { return a.id === id; })[0]; return r ? r.nome : id; };
  LV.areaOrdem = function (model, id) { for (var i = 0; i < model.areas.length; i++) if (model.areas[i].id === id) return i + 1; return 0; };
  LV.areaConcluida = function (l, id) { return !!(l.areas && l.areas[id] && l.areas[id].concluida_em); };
  /* as diretorias marcadas abrem em qualquer ordem (a Conferencia so deixa enviar com todas concluidas) */
  LV.areaLiberada = function (l, id, model) {
    return LV.areaConcluida(l, id) || LV.areasMarcadas(l, model).indexOf(id) >= 0;
  };
  /* ---------- trilha da visita ----------
     Lista as etapas na ordem: Chegada, uma etapa para cada item marcado em 1.30 (na ordem da lista), as demais etapas da unidade e a conferencia.
     {id, tipo: 'unid' | 'dir' | 'conf', title, areaId?, telas (n de telas)} */
  LV.etapasDe = function (l, model) {
    var out = [], un = model.etapas.filter(function (e, i) { return i === 0 || LV.etapaAtiva(l, e); });
    out.push({ id: un[0].id, tipo: 'unid', title: un[0].title, curto: un[0].curto, telas: LV.telasAtivas(l, un[0]).length });
    un.slice(1).filter(function (e) { return e.antes; }).forEach(function (e) { out.push({ id: e.id, tipo: 'unid', title: e.title, curto: e.curto, telas: LV.telasAtivas(l, e).length }); });
    LV.areasMarcadas(l, model).forEach(function (id) {
      var a = model.areas.filter(function (x) { return x.id === id; })[0];
      out.push({ id: 'a-' + id, tipo: 'dir', title: a.curto, curto: a.curto, nome: a.nome, areaId: id, telas: model.parts.length });
    });
    un.slice(1).filter(function (e) { return !e.antes; }).forEach(function (e) { out.push({ id: e.id, tipo: 'unid', title: e.title, curto: e.curto, telas: LV.telasAtivas(l, e).length }); });
    out.push({ id: 'confira', tipo: 'conf', title: 'Confira antes de enviar', curto: 'Conferência', telas: 1 });
    return out;
  };
  /* etapa da unidade condicionada a uma resposta (ex.: fila da unidade some quando a unidade esta sem funcionamento) */
  LV.etapaAtiva = function (l, e) { return !e.quando || cond(e.quando, l.dados || {}); };
  /* telas de uma etapa da unidade: a tela com "quando" falso (ex.: "O que funciona nesta unidade?" sem funcionamento) nao existe */
  LV.telasAtivas = function (l, e) { return e.telas.filter(function (b) { return !b.quando || cond(b.quando, l.dados || {}); }); };
  /* blocos (telas) das etapas ativas */
  LV.blocosAtivos = function (l, model) {
    var out = [];
    model.etapas.forEach(function (e) { if (LV.etapaAtiva(l, e)) LV.telasAtivas(l, e).forEach(function (b) { out.push(b); }); });
    return out;
  };
  LV.etapaConcluida = function (l, et) {
    if (et.tipo === 'dir') return LV.areaConcluida(l, et.areaId);
    return !!(l.etapas && l.etapas[et.id] && l.etapas[et.id].concluida_em);
  };
  /* concluida | andamento | fazer | bloqueada */
  LV.etapaEstado = function (l, et, model) {
    if (et.tipo === 'conf') return 'fazer';
    if (LV.etapaConcluida(l, et)) return 'concluida';
    if (et.tipo === 'dir') {
      if (!LV.areaLiberada(l, et.areaId, model)) return 'bloqueada';
      return l.areas && l.areas[et.areaId] ? 'andamento' : 'fazer';
    }
    return l.etapas && l.etapas[et.id] ? 'andamento' : 'fazer';
  };
  /* a linha (campo ou celula de grade) aparece nesta area? */
  /* a linha aparece nesta area? SAT e CIRETRAN (balcao unico) nao repetem o que ja foi contado em Habilitacao, Veiculos ou Identificacao marcadas (l: o levantamento) */
  LV.naArea = function (d, areaId, l) {
    if (d.areas && d.areas.indexOf(areaId) < 0) return false;
    if (l && d.cobre && (areaId === 'SAT' || areaId === 'CIRETRAN') && LV.model) {
      var m = LV.areasMarcadas(l, LV.model);
      if (d.cobre.some(function (c) { return m.indexOf(c) >= 0; })) return false;
    }
    return true;
  };
  /* a diretoria (HAB, DRV, DIC) que ja cobre linhas do SAT ou da CIRETRAN: lista de nomes curtos, para o aviso na tela */
  LV.coberturaDe = function (l, areaId, model) {
    if (areaId !== 'SAT' && areaId !== 'CIRETRAN') return [];
    return LV.areasMarcadas(l, model).filter(function (id) { return id === 'HAB' || id === 'DRV' || id === 'DIC'; });
  };
  LV.areaDados = function (l, id, criar) {
    if (!l.areas) { if (!criar) return null; l.areas = {}; }
    if (!l.areas[id]) { if (!criar) return null; l.areas[id] = { dados: {}, concluida_em: '', aberta_em: new Date().toISOString() }; }
    return l.areas[id].dados;
  };

  /* Apaga o valor dos campos cuja condicao e falsa (repete ate estabilizar: um campo escondido pode esconder outro).
     Nas areas, apaga tambem o valor de linha que nao existe naquela area. */
  LV.limpaEscondidos = function (l, model) {
    var mudou = true, n = 0;
    while (mudou && n++ < 8) {
      mudou = false;
      Object.keys(model.fields).forEach(function (k) {
        var d = model.fields[k], te = model.telaDe[d.block], et = te && model.etapas.filter(function (e) { return e.id === te.etapa; })[0];
        if (et && !LV.etapaAtiva(l, et) && l.dados[k] !== undefined && !d.auto && !d.calc) { delete l.dados[k]; mudou = true; return; }
        if (d.when && d.calc !== 'foto_feita' && l.dados[k] !== undefined && !LV.visivel(d, l.dados)) { delete l.dados[k]; mudou = true; }
      });
      Object.keys(l.areas || {}).forEach(function (id) {
        var D = l.areas[id].dados;
        Object.keys(D).forEach(function (k) {
          var d = model.afields[k];
          if (!d || !LV.naArea(d, id, l) || (d.when && !LV.visivel(d, D))) { delete D[k]; mudou = true; }
        });
      });
    }
  };

  /* onde fica o campo na trilha: {etapa, n} */
  LV.localDe = function (model, d, areaId) {
    var t = model.telaDe[d.block] || { etapa: 'chegada', n: 1 };
    return t.parte ? { etapa: 'a-' + areaId, n: t.n } : { etapa: t.etapa, n: t.n };
  };
  /* a resposta e um achado? (campo "alerta" do spec: lista de respostas, ou {gt: n} para numero) */
  LV.ehAlerta = function (d, v) {
    if (!d || !d.alerta || v === undefined || v === null || v === '') return false;
    if (Array.isArray(d.alerta)) return String(v).split('; ').some(function (x) { return d.alerta.indexOf(x) >= 0; });
    if (d.alerta.gt !== undefined) return /^\d+$/.test(String(v).trim()) && +String(v).trim() > d.alerta.gt;
    return false;
  };
  /* Lista de achados do levantamento: [{code, label, valor, onde, areaId, etapa, n, key}] na ordem da trilha */
  LV.achados = function (l, model) {
    var out = [], D = l.dados || {};
    function um(d, S, areaId, onde) {
      if (d.cgis || !LV.visivel(d, S) || !LV.ehAlerta(d, S[d.key])) return;
      var lc = LV.localDe(model, d, areaId);
      out.push({ code: d.code, label: d.curto || d.label, labelLonga: d.label, valor: String(S[d.key]), onde: onde, areaId: areaId || '', etapa: lc.etapa, n: lc.n, key: d.key });
    }
    model.etapas.forEach(function (e, ei) {
      if (LV.etapaAtiva(l, e)) e.telas.forEach(function (b) {
        b.items.forEach(function (it) { if (it.type === 'fields') it.rows.forEach(function (d) { um(d, D, null, e.curto); }); });
      });
      if (ei === 0) LV.areasMarcadas(l, model).forEach(function (id) {
        var AD = (l.areas && l.areas[id] && l.areas[id].dados) || {};
        model.parts.forEach(function (pt) {
          pt.items.forEach(function (it) { if (it.type === 'fields') it.rows.forEach(function (d) { if (LV.naArea(d, id, l)) um(d, AD, id, LV.areaCurto(model, id)); }); });
        });
      });
    });
    return out;
  };
  LV.areaCurto = function (model, id) { var r = model.areas.filter(function (a) { return a.id === id; })[0]; return r ? r.curto : id; };

  /* Numero sem zero a esquerda: "04" -> "4", "00" -> "0". Outros valores ficam como estao. */
  LV.semZeroEsq = function (v) {
    var s = String(v === undefined || v === null ? '' : v).trim();
    return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : v;
  };
  /* Na finalizacao: tira zero a esquerda dos campos numericos (blocos e areas) e, na grade com soma,
     na linha em que uma coluna somada tem numero e a outra esta vazia, a vazia vira "0". Linha toda vazia fica vazia. */
  LV.normalizaNumeros = function (l, model) {
    function temNum(v) { return /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()); }
    function vazio(v) { return v === undefined || v === null || String(v).trim() === ''; }
    function um(D, campos, areaId) {
      Object.keys(D).forEach(function (k) { var d = campos[k]; if (d && d.kind === 'num') D[k] = LV.semZeroEsq(D[k]); });
      Object.keys(campos).forEach(function (k) {
        var d = campos[k];
        /* total digitado e "com defeito" em branco: nenhum com defeito (0) */
        if (d.calc === 'dif' && (!areaId || LV.naArea(d, areaId, l)) && LV.visivel(d, D) && temNum(D[d.difTotal]) && vazio(D[d.difMenos])) D[d.difMenos] = '0';
        if (d.calc !== 'soma' || (areaId && !LV.naArea(d, areaId, l)) || !LV.visivel(d, D)) return;
        var origem = d.somaFrom;
        if (origem.some(function (kk) { return temNum(D[kk]); })) origem.forEach(function (kk) { if (vazio(D[kk]) && LV.visivel(campos[kk], D)) D[kk] = '0'; });
      });
    }
    um(l.dados, model.fields, null);
    Object.keys(l.areas || {}).forEach(function (id) { um(l.areas[id].dados, model.afields, id); });
    return l;
  };

  /* grade Total / Funcionando / Com defeito: o supervisor digita Total e Com defeito; Funcionando e a diferenca.
     Devolve o texto do erro da linha (ou ''): "com defeito" maior que o total, ou informado sem o total. */
  LV.erroDefeito = function (S, calcCell) {
    function num(v) { return /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? +String(v).trim() : null; }
    var t = num(S[calcCell.difTotal]), x = num(S[calcCell.difMenos]);
    if (x === null) return '';
    if (t === null) return 'Digite o Total antes de informar quantos estão com defeito.';
    if (x > t) return 'Com defeito (' + x + ') não pode ser maior que o Total (' + t + ').';
    return '';
  };

  /* Calcula somas e contagens de foto e grava em l.dados e em cada area; chamada em todo salvamento e na finalizacao */
  LV.deriva = function (l, fotos, model) {
    var D = l.dados; fotos = fotos || [];
    function num(v) { return /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? +String(v).trim() : null; }
    function poeEm(S, k, v) { if (v === null || v === undefined || v === '') delete S[k]; else S[k] = String(v); }
    function somas(S, campos, areaId) {
      Object.keys(campos).forEach(function (k) {
        var d = campos[k];
        if (d.calc !== 'soma' && d.calc !== 'soma_linha') return;
        if (areaId && !LV.naArea(d, areaId, l)) return;
        var s = 0, algum = false;
        d.somaFrom.forEach(function (kk) { var n = num(S[kk]); if (n !== null) { s += n; algum = true; } });
        poeEm(S, k, algum ? s : null);
      });
    }
    function difs(S, campos, areaId) {
      Object.keys(campos).forEach(function (k) {
        var d = campos[k];
        if (d.calc !== 'dif' || (areaId && !LV.naArea(d, areaId, l))) return;
        var t = num(S[d.difTotal]), x = num(S[d.difMenos]);
        /* Com defeito em branco vale 0 (a dica diz "se nao houver, digite 0"): Funcionando = Total ja na hora */
        poeEm(S, k, t !== null && (x === null || x <= t) ? t - (x || 0) : null);
      });
    }
    somas(D, model.fields, null); difs(D, model.fields, null);
    Object.keys(model.fields).forEach(function (k) {
      var d = model.fields[k];
      /* foto que não se aplica (ex.: Espera e Guichês sem funcionamento) não tem resposta: nada de "Não feita" no envio */
      if (d.calc === 'foto_feita') { if (!LV.visivel(d, D)) delete D[k]; else D[k] = fotos.some(function (f) { return f.codigo === d.code; }) ? 'Feita' : 'Não feita'; }
      else if (d.calc === 'conta_fotos') D[k] = String(fotos.filter(function (f) { return f.codigo.indexOf(d.code + '-') === 0; }).length);
      else if (d.calc === 'just_fotos') {
        var j = l.foto_just || {}, partes = [];
        (model.calcs.foto_feita || []).forEach(function (kf) {
          var df = model.fields[kf], t = String(j[df.code] || '').trim();
          if (D[kf] !== 'Feita' && t && LV.visivel(df, D)) partes.push(df.label + ': ' + t);
        });
        poeEm(D, k, partes.join('; '));
      }
    });
    Object.keys(l.areas || {}).forEach(function (id) { somas(l.areas[id].dados, model.afields, id); difs(l.areas[id].dados, model.afields, id); });
    LV.limpaEscondidos(l, model);
    return l;
  };

  /* ---------- formatos ---------- */
  function validDate(v) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v); if (!m) return false;
    var d = +m[1], mo = +m[2], y = +m[3];
    if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1) return false;
    var dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
  }
  LV.valid = function (kind, v) {
    if (v === undefined || v === null || v === '') return true;
    if (kind === 'date') return validDate(v);
    if (kind === 'time') return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
    if (kind === 'num') return /^\d+$/.test(v);
    if (kind === 'mesano') return /^(0[1-9]|1[0-2])\/\d{4}$/.test(v);
    return true; /* multi, foto e fotos nao tem formato a validar */
  };
  LV.fmtMsg = { date: 'use dd/mm/aaaa', time: 'use hh:mm (00:00 a 23:59)', num: 'use só algarismos', mesano: 'escolha o mês e o ano' };
  LV.brToIso = function (v) { var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v || ''); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
  LV.isoToBr = function (v) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  LV.hojeBr = function () { var d = new Date(); var p = function (n) { return ('0' + n).slice(-2); }; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); };
  LV.agoraHora = function () { var d = new Date(); var p = function (n) { return ('0' + n).slice(-2); }; return p(d.getHours()) + ':' + p(d.getMinutes()); };

  /* Detecta o que parece CPF ou placa (a pessoa atendida nunca deve ser identificada) */
  LV.pareceDadoPessoal = function (s) {
    if (!s) return false;
    return /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(s) || /\b[A-Za-z]{3}-?\d[A-Za-z0-9]\d{2}\b/.test(s);
  };

  LV.uuid = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.random() * 256; });
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };

  LV.semAcento = function (s) { return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };

  /* Mapeia o tipo do cadastro do site para as opcoes do item 1.03 */
  LV.mapTipo = function (t, nome, opts) {
    opts = opts || (LV.model && LV.model.tipos) || [];
    var m = { 'CIRETRAN': 'CIRETRAN', 'SAT': 'SAT', 'Sede': 'Sede', 'USV': 'Posto de vistoria ou USV', 'Posto de Vistoria': 'Posto de vistoria ou USV', 'Posto de Habilitação': 'Posto de habilitação', 'Rio Poupa Tempo': 'Rio Poupa Tempo',
      'Posto da DIC': 'Posto de identificação civil', 'Posto da DRV': 'Posto de vistoria ou USV', 'Posto conveniado': 'Outro', 'Outro': 'Outro' };
    var r = m[t] || '';
    if (t === 'Posto de Atendimento') r = /shopping/i.test(nome || '') ? 'Posto em shopping' : '';
    return opts.indexOf(r) >= 0 ? r : '';
  };
})();
