/* PDF A4 retrato gerado no aparelho com jsPDF (funciona sem internet) */
(function () {
  var LV = window.LV = window.LV || {};
  var AZUL = [15, 42, 74], AMBAR = [122, 77, 0], CINZA = [242, 245, 248], LINHA = [184, 196, 206], TXT = [31, 41, 51];
  var M = 14, PW = 210, PH = 297, CW = PW - 2 * M;

  function t(s) {
    if (s === undefined || s === null) return '';
    return String(s).replace(/m\u00b2/g, 'm2').replace(/[\u2013\u2014]/g, '-').replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'")
      .replace(/…/g, '...').replace(/[^\x09\x0a\x0d\x20-\xff]/g, '?');
  }
  function blobDataUrl(blob) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(blob); });
  }

  LV.gerarPDF = function (lev, model, fotos, opts) {
    opts = opts || {};
    var spec = model.spec;
    /* trabalha numa copia: recalcula somas e medias e tira o que esta escondido, sem mexer no registro guardado */
    lev = Object.assign({}, lev, { dados: JSON.parse(JSON.stringify(lev.dados || {})), areas: JSON.parse(JSON.stringify(lev.areas || {})) });
    LV.deriva(lev, fotos || [], model);
    var D = lev.dados;
    var J = window.jspdf.jsPDF;
    var doc = new J({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    doc.setProperties({ title: t(spec.title) + ' - versão ' + LV.APP_VERSION, author: 'DETRAN-RJ CGIS' });
    var teste = spec.teste && spec.teste.ativo ? t(spec.teste.texto) : '';
    var y = 16;

    var quebras = [];   /* altura usada (mm) em cada página no momento da quebra: os testes conferem que não sobram páginas pela metade */
    function novaPagina() {
      quebras.push(Math.round(y));
      doc.addPage();
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(AZUL[0], AZUL[1], AZUL[2]);
      doc.text(t('DETRAN-RJ · Coordenadoria-Geral de Integração de Serviços'), M, 13);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 112, 124);
      doc.text(t('Unidade: ' + (lev.unidade.nome || '')), PW - M, 13, { align: 'right' });
      doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.line(M, 15, PW - M, 15);
      y = 20;
    }
    /* títulos preguiçosos: o título só é desenhado junto do primeiro conteúdo que vem depois dele, na mesma página (nunca fica título órfão no pé) */
    var pend = [];
    function altTit(p) { return p.barra ? 9.5 : 6; }
    function desenhaTit(p) {
      if (p.barra) {
        doc.setFillColor(AZUL[0], AZUL[1], AZUL[2]); doc.rect(M, y, CW, 7, 'F');
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
        doc.text(t(p.titulo), M + 2, y + 4.9); y += 9.5;
      } else {
        doc.setTextColor(AZUL[0], AZUL[1], AZUL[2]); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
        doc.text(t(p.titulo), M, y + 3); y += 6;
      }
    }
    function precisa(h) {
      var extra = pend.reduce(function (n, p) { return n + altTit(p); }, 0);
      if (y + extra + h > PH - 16) novaPagina();
      while (pend.length) desenhaTit(pend.shift());
    }
    function barra(titulo) { pend.push({ barra: true, titulo: titulo }); }
    function sub(titulo) { pend.push({ barra: false, titulo: titulo }); }
    function para(txt, size, bold, cor) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size || 8.5);
      doc.setTextColor.apply(doc, cor || TXT);
      var lh = (size || 8.5) * 0.3528 * 1.3, ls = doc.splitTextToSize(t(txt), CW);
      ls.forEach(function (l) { precisa(lh); doc.text(l, M, y + lh * 0.8); y += lh; });
      y += 1.5;
    }

    function tabela(widths, heads, rows) {
      var fs = 8, lh = fs * 0.3528 * 1.25, pad = 1.2;
      function cabeca() {
        precisa(lh * 2 + 2 * pad + 12);
        var h = lh * 2 + 2 * pad;
        doc.setFillColor(AZUL[0], AZUL[1], AZUL[2]); doc.rect(M, y, CW, h, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(255, 255, 255);
        var x = M;
        heads.forEach(function (hd, i) {
          var ls = doc.splitTextToSize(t(hd), widths[i] - 2 * pad).slice(0, 2);
          ls.forEach(function (l, j) { doc.text(l, x + pad, y + pad + lh * 0.8 + j * lh); });
          x += widths[i];
        });
        y += h;
      }
      cabeca();
      rows.forEach(function (row, ri) {
        doc.setFontSize(fs);
        var cells = row.map(function (c, i) {
          var txt = (c && c.txt !== undefined) ? c.txt : c;
          doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
          return { lines: doc.splitTextToSize(t(txt), widths[i] - 2 * pad), it: !!(c && c.it) };
        });
        var pos = 0, total = Math.max.apply(null, cells.map(function (c) { return c.lines.length; }));
        while (pos < total) {
          var livre = Math.floor((PH - 16 - y - 2 * pad) / lh);
          if (livre < 1 || (pos === 0 && total <= 3 && livre < total)) { novaPagina(); cabeca(); continue; }
          var n = Math.min(livre, total - pos), h = n * lh + 2 * pad;
          if (ri % 2 === 0) { doc.setFillColor(CINZA[0], CINZA[1], CINZA[2]); doc.rect(M, y, CW, h, 'F'); }
          var x = M;
          cells.forEach(function (c, i) {
            doc.setFont('helvetica', i === 0 ? 'bold' : (c.it ? 'italic' : 'normal')); doc.setFontSize(fs);
            doc.setTextColor.apply(doc, c.it ? [100, 112, 124] : TXT);
            c.lines.slice(pos, pos + n).forEach(function (l, j) { doc.text(l, x + pad, y + pad + lh * 0.8 + j * lh); });
            x += widths[i];
          });
          doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.setLineWidth(0.15); doc.line(M, y + h, M + CW, y + h);
          y += h; pos += n;
          if (pos < total) { novaPagina(); cabeca(); }
        }
      });
      y += 3;
    }

    function fotoLegenda(codigo) {
      var base = String(codigo).split('-')[0], d = model.fields['c' + base.replace('.', '_')], n = String(codigo).split('-')[1];
      return 'Foto ' + codigo + ' - ' + (d ? d.label : 'Foto') + (n ? ' ' + n : '');
    }
    function resp(d, v) {
      if (d.cgis) return { txt: LV.CGIS_TXT, it: true };
      if (d.kind === 'fotos') return LV.pl(v === undefined || v === null || v === '' ? 0 : v, 'foto', 'fotos');
      if (d.kind === 'foto') return v || 'Não feita';
      if (d.calc && (v === undefined || v === '')) return 'sem dados';
      return v === undefined || v === null ? '' : v;
    }

    /* ---------- texto que sempre cabe na caixa ----------
       fitLines: quebra em linhas da largura w e, se passar de max linhas, corta no fim de uma palavra e põe reticências na última.
       fitPara: tenta cada corpo da lista antes de cortar. fitValor: encolhe o corpo de um valor curto até caber (ou corta). */
    /* palavra mais larga que a caixa (ex.: texto sem espaços): parte em pedaços que cabem */
    function partePalavras(txt, w) {
      return txt.replace(/\S+/g, function (p) {
        if (doc.getTextWidth(p) <= w) return p;
        var out = '', cur = '';
        p.split('').forEach(function (c) { if (doc.getTextWidth(cur + c) > w) { out += cur + ' '; cur = c; } else cur += c; });
        return out + cur;
      });
    }
    function fitLines(txt, w, max, size, bold) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size);
      var ls = doc.splitTextToSize(partePalavras(t(txt), w), w);
      if (ls.length <= max) return ls;
      var out = ls.slice(0, max), ws = out[max - 1].split(' ');
      while (ws.length > 1 && doc.getTextWidth(ws.join(' ') + '...') > w) ws.pop();
      var tx = ws.join(' ').replace(/[ ,;:.\-]+$/, '');
      while (tx.length > 1 && doc.getTextWidth(tx + '...') > w) tx = tx.slice(0, -1);
      out[max - 1] = tx + '...';
      return out;
    }
    function fitPara(txt, w, max, sizes) {
      for (var i = 0; i < sizes.length; i++) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(sizes[i]);
        var ls = doc.splitTextToSize(partePalavras(t(txt), w), w);
        if (ls.length <= max) return { lines: ls, size: sizes[i] };
      }
      var sz = sizes[sizes.length - 1]; return { lines: fitLines(txt, w, max, sz, false), size: sz };
    }
    /* até max linhas; passando, corta no fim de uma palavra e fecha com "... (texto completo no anexo)" (a última linha sempre cabe em w) */
    var FIM_CORTE = '... (texto completo no anexo)';
    function fitCorte(txt, w, max, sizes) {
      for (var i = 0; i < sizes.length; i++) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(sizes[i]);
        var ls = doc.splitTextToSize(partePalavras(t(txt), w), w);
        if (ls.length <= max) return { lines: ls, size: sizes[i], cortou: false };
      }
      var sz = sizes[sizes.length - 1]; doc.setFont('helvetica', 'normal'); doc.setFontSize(sz);
      var todas = doc.splitTextToSize(partePalavras(t(txt), w), w), out = todas.slice(0, max), ws = out[max - 1].split(' ');
      while (ws.length > 1 && doc.getTextWidth(ws.join(' ').replace(/[ ,;:.\-]+$/, '') + FIM_CORTE) > w) ws.pop();
      var tx = ws.join(' ').replace(/[ ,;:.\-]+$/, '');
      while (tx.length > 1 && doc.getTextWidth(tx + FIM_CORTE) > w) tx = tx.slice(0, -1);
      out[max - 1] = tx + FIM_CORTE;
      return { lines: out, size: sz, cortou: true };
    }
    function fitValor(txt, w, maxSize, minSize) {
      var sz = maxSize; txt = t(txt);
      doc.setFont('helvetica', 'bold');
      for (; sz >= minSize; sz -= 0.5) { doc.setFontSize(sz); if (doc.getTextWidth(txt) <= w) return { txt: txt, size: sz }; }
      return { txt: fitLines(txt, w, 1, minSize, true)[0], size: minSize };
    }

    /* capa: marca, nome do aplicativo, órgão, unidade, data e dupla */
    doc.setFillColor(AZUL[0], AZUL[1], AZUL[2]); doc.roundedRect(M, y, 15, 15, 3, 3, 'F');
    doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5);
    doc.lines([[4.2, -2.6], [4.2, 2.6], [0, 5.6], [-8.4, 0], [0, -5.6]], M + 3.4, y + 6.4, [1, 1], 'S', true);
    doc.rect(M + 6.2, y + 9.2, 2.6, 3.2);
    doc.setTextColor(AZUL[0], AZUL[1], AZUL[2]); doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
    doc.text(t('Levantamento da Unidade'), M + 19, y + 6.2);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(80, 92, 104);
    doc.text(t('DETRAN-RJ · ' + spec.header[spec.header.length - 1]), M + 19, y + 11.8);
    y += 19;
    doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.setLineWidth(0.2); doc.line(M, y, PW - M, y); y += 7;
    doc.setTextColor.apply(doc, TXT); doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
    fitLines(lev.unidade.nome || '', CW, 3, 13, true).forEach(function (l) { doc.text(l, M, y); y += 5.6; });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(80, 92, 104);
    doc.text(fitLines('Visita em ' + (D.c1_18 || '') + ' · ' + (D.c1_31 ? 'dupla: ' + D.c1_31 : 'sem dupla') + ' · versão ' + LV.APP_VERSION, CW, 1, 9.5, false), M, y); y += 8;
    var u = lev.unidade, g = lev.geo || null;
    /* distância até o endereço cadastrado (quando a unidade tem coordenada) e proposta de nova localização */
    function geoDist(L) {
      var av = LV.geoAvalia(L), x = '';
      if (av.dist !== null) x += '; ' + LV.fmtDistancia(av.dist) + ' do endereço cadastrado';
      if (L.geo_proposta === 'sim') x += '; enviada à CGIS como proposta de nova localização da unidade';
      return x;
    }
    var marcadas = LV.areasMarcadas(lev, model), AR = lev.areas || {};
    var locTxt = g && typeof g.lat === 'number' && typeof g.lon === 'number'
      ? 'Registrada em ' + LV.isoParaBr(g.em) + ' (margem do GPS: ' + g.precisao_m + ' m)' + geoDist(lev) + '. Mapa: https://www.google.com/maps?q=' + g.lat + ',' + g.lon
      : 'Não registrada';

    /* ---------- página 1: capa de síntese (sem cor de semáforo: quem atribui cor é a CGIS) ---------- */
    function nn(v) { return /^\d+$/.test(String(v === undefined || v === null ? '' : v).trim()) ? +String(v).trim() : null; }
    function somaAreas(chaves) {
      var tot = 0, algum = false;
      marcadas.forEach(function (id) { var S = (AR[id] || {}).dados || {}; chaves.forEach(function (k) { var x = nn(S[k]); if (x !== null) { tot += x; algum = true; } }); });
      return algum ? tot : null;
    }
    function txtN(v) { return v === null ? 'sem dados' : String(v); }
    var semFunc = D.c1_14 === 'Sem funcionamento', situacao = D.c1_14 || 'sem resposta';
    var nAchados = LV.achados(lev, model).length;
    var pres = somaAreas(['c4_01_c2', 'c4_33_c2', 'c4_02_c2', 'c4_03_c2']), atend = somaAreas(['c4_01_c3', 'c4_33_c3', 'c4_02_c3', 'c4_03_c3']);
    var guiT = somaAreas(['c3_01_c1']), guiUso = somaAreas(['c6_06']);
    var filaDentro = somaAreas(['c6_02']), filaFora = nn(D.c6_03);
    var defeitos = 0, algumDef = false;
    Object.keys(model.fields).forEach(function (k) { var d = model.fields[k]; if (d.calc === 'dif' && LV.visivel(d, D)) { var x = nn(D[d.difMenos]); if (x !== null) { defeitos += x; algumDef = true; } } });
    marcadas.forEach(function (id) {
      var S = (AR[id] || {}).dados || {};
      Object.keys(model.afields).forEach(function (k) { var d = model.afields[k]; if (d.calc === 'dif' && LV.naArea(d, id, lev)) { var x = nn(S[d.difMenos]); if (x !== null) { defeitos += x; algumDef = true; } } });
    });
    var esperas = marcadas.map(function (id) { var v = ((AR[id] || {}).dados || {}).c11_04; return v ? LV.areaCurto(model, id) + ': ' + v : ''; }).filter(Boolean);
    function sec(titulo) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(AZUL[0], AZUL[1], AZUL[2]); doc.text(t(titulo), M, y + 3);
      doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.setLineWidth(0.2); doc.line(M, y + 5, PW - M, y + 5); y += 8.5;
    }
    sec('Identificação');
    var idl = [['Unidade', (u.nome || '') + (u.id ? ' (' + u.id + ')' : '')], ['Tipo e município', [lev.tipo_unidade || u.tipo || '', D.c1_06 || u.municipio || ''].filter(Boolean).join(' - ')],
      ['Data e horário', (D.c1_18 || '') + ' · ' + (D.c1_19 || '') + (D.c1_19 || D.c1_20 ? ' a ' : '') + (D.c1_20 || '')], ['Levantado por', (lev.levantado_por || '') + (lev.perfil ? ' (' + lev.perfil + ')' : '')],
      ['Dupla', D.c1_31 || 'Sem dupla'], ['Situação hoje', situacao], ['Achados', nAchados ? LV.pl(nAchados, 'achado registrado', 'achados registrados') : 'Nenhum achado registrado'],
      ['Diretorias avaliadas', marcadas.map(function (id) { return LV.areaNome(model, id); }).join('; ') || 'Nenhuma (unidade sem funcionamento ou sem diretorias)']];
    idl.forEach(function (r) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(80, 92, 104); doc.text(t(r[0]), M, y + 3);
      doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, TXT);
      var ls = fitLines(r[1], CW - 40, 2, 8.5, false); ls.forEach(function (l, j) { doc.text(l, M + 38, y + 3 + j * 4); }); y += 4.6 + (ls.length - 1) * 4;
    });
    y += 3;
    var bw = (CW - 8) / 3, bh = 22;
    if (semFunc) {
      /* sem funcionamento: a situação em destaque, no lugar das caixas de números (não há pessoas, guichês nem fila para contar) */
      sec('Situação da unidade');
      var hb = 24;
      doc.setFillColor(255, 243, 214); doc.setDrawColor(225, 182, 83); doc.setLineWidth(0.4); doc.roundedRect(M, y, CW, hb, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(AMBAR[0], AMBAR[1], AMBAR[2]); doc.text(t('Situação: Sem funcionamento'), M + 4, y + 10.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, TXT);
      fitLines('A unidade não atende ao público. Por isso não há diretorias avaliadas, nem contagem de pessoas, guichês e fila.', CW - 8, 2, 8.5, false).forEach(function (l, j) { doc.text(l, M + 4, y + 16.5 + j * 4); });
      y += hb + 6;
    } else {
      sec('Números-chave');
      var caixas = [
        ['Servidores presentes x atendendo', txtN(pres) + ' x ' + txtN(atend), 'efetivos, cedidos e comissionados'],
        ['Guichês existentes x em uso', txtN(guiT) + ' x ' + txtN(guiUso), 'total de guichês x atendendo agora'],
        ['Pessoas na fila', filaDentro === null && filaFora === null ? 'sem dados' : String((filaDentro || 0) + (filaFora || 0)), (filaDentro === null ? 'dentro: sem dados' : 'dentro: ' + filaDentro) + (filaFora === null ? '' : '; fora: ' + filaFora)],
        ['Espera', esperas.length ? '' : 'sem dados', esperas.length ? '' : 'informada pela chefia'],
        ['Itens com defeito', algumDef ? String(defeitos) : 'sem dados', 'soma dos itens contados']];
      caixas.forEach(function (c, i) {
        var bx = M + (i % 3) * (bw + 4), by = y + Math.floor(i / 3) * (bh + 4), iw = bw - 5;
        doc.setFillColor(CINZA[0], CINZA[1], CINZA[2]); doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.setLineWidth(0.2); doc.roundedRect(bx, by, bw, bh, 2, 2, 'FD');
        doc.setTextColor(80, 92, 104); doc.text(fitLines(c[0], iw, 2, 7.5, true), bx + 2.5, by + 4.5);
        if (c[1]) { var fv = fitValor(c[1], iw, 15, 8); doc.setFont('helvetica', 'bold'); doc.setFontSize(fv.size); doc.setTextColor(AZUL[0], AZUL[1], AZUL[2]); doc.text(fv.txt, bx + 2.5, by + 13.5); }
        if (c[2]) { doc.setTextColor(100, 112, 124); doc.text(fitLines(c[2], iw, 2, 6.8, false), bx + 2.5, by + 18.2); }
        if (i === 3 && esperas.length) {
          doc.setTextColor.apply(doc, TXT);
          fitLines(esperas.join('; '), iw, 4, 7.5, false).forEach(function (l, j) { doc.text(l, bx + 2.5, by + 9 + j * 3.2); });
        }
      });
      y += 2 * bh + 4 + 5;
    }
    sec('Principais problemas e providências');
    var semProb = /^n[aã]o havia\.?$/i;
    var provs = [], probs = [];
    ['c10_06a', 'c10_06b', 'c10_06c'].forEach(function (k) { if (D[k] && !semProb.test(String(D[k]).trim())) provs.push(String(D[k]).trim()); });
    ['c8_01', 'c8_02', 'c8_03'].forEach(function (k) {
      marcadas.forEach(function (id) { var S2 = (AR[id] || {}).dados || {}; if (S2[k] && !semProb.test(String(S2[k]).trim())) probs.push('(' + LV.areaCurto(model, id) + ') ' + String(S2[k]).trim()); });
    });
    /* a capa precisa deixar lugar para a seção Fotos: se os textos não couberem com 4 linhas cada, todos passam a 3 e depois a 2 linhas */
    var MAX_LINHAS = 4;
    function alturaLista(itens, ml) {
      var a = 5.2 + 1.5;
      if (!itens.length) return a + 1;
      itens.slice(0, 3).forEach(function (txt, i) { var f = fitCorte((i + 1) + '. ' + txt, CW - 6, ml, [8.5, 7.5]); a += f.lines.length * f.size * 0.3528 * 1.3 + 1.5; });
      return a;
    }
    for (var ml0 = 4; ml0 >= 2; ml0--) {
      MAX_LINHAS = ml0;
      if (y + alturaLista(provs, ml0) + alturaLista(probs, ml0) + 1 + 8.5 + 9 <= PH - 16) break;
    }
    function listaCapa(titulo, itens, vazio) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(80, 92, 104); doc.text(t(titulo), M, y + 3); y += 5.2;
      if (!itens.length) { doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(100, 112, 124); doc.text(t(vazio), M + 1, y + 3); y += 6; return; }
      itens.slice(0, 3).forEach(function (txt, i) {
        /* até 4 linhas (corpo 8,5; se passar, 7,5); passando ainda, corta no fim de uma palavra e termina com "(texto completo no anexo)". Folga na margem direita. */
        var f = fitCorte((i + 1) + '. ' + txt, CW - 6, MAX_LINHAS, [8.5, 7.5]);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(f.size); doc.setTextColor.apply(doc, TXT);
        var lh = f.size * 0.3528 * 1.3;
        f.lines.forEach(function (l, j) { doc.text(l, M + 2, y + 3 + j * lh); }); y += f.lines.length * lh + 1.5;
      });
      y += 1.5;
    }
    listaCapa('Providências propostas', provs, 'Nenhuma providência registrada.');
    listaCapa('Problemas apontados nas diretorias', probs, semFunc ? 'Não se aplica: unidade sem funcionamento.' : 'Nenhum problema registrado.');
    y += 1;
    var capaFotos = (fotos || []).filter(function (f) { return f.thumb; }).slice(0, 3);
    sec('Fotos');
    /* altura que sobra na capa: com texto muito longo as miniaturas encolhem; sem espaço mínimo, só a contagem */
    var fhMax = Math.min(40, PH - 16 - y - 9);
    if (capaFotos.length && fhMax >= 22) {
      var fw = (CW - 8) / 3, fh = fhMax;
      capaFotos.forEach(function (f, i) {
        var x = M + i * (fw + 4), asp = f.w && f.h ? f.w / f.h : fw / fh, iw2 = fw, ih = fh;
        if (asp > fw / fh) ih = fw / asp; else iw2 = fh * asp;
        try { doc.addImage(f.thumb, 'JPEG', x + (fw - iw2) / 2, y + (fh - ih) / 2, iw2, ih, undefined, 'FAST'); } catch (e) {}
        doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.rect(x, y, fw, fh);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, TXT); doc.text(fitLines(fotoLegenda(f.codigo), fw, 1, 7.5, false), x, y + fh + 3.5);
      });
      y += fh + 8;
    } else {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(100, 112, 124);
      doc.text(t(fotos && fotos.length ? LV.pl(fotos.length, 'foto registrada', 'fotos registradas') + ' (miniaturas não incluídas).' : 'Nenhuma foto registrada.'), M, y + 3); y += 7;
    }
    quebras.push(Math.round(y));

    /* ---------- anexo: as tabelas do levantamento ---------- */
    doc.addPage(); y = 20;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(AZUL[0], AZUL[1], AZUL[2]);
    doc.text(t('DETRAN-RJ · Coordenadoria-Geral de Integração de Serviços'), M, 13);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 112, 124); doc.text(t('Unidade: ' + (lev.unidade.nome || '')), PW - M, 13, { align: 'right' });
    doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.line(M, 15, PW - M, 15);
    barra('Anexo: dados do levantamento');
    tabela([34, CW - 34], ['Dado', 'Informação'], [
      ['Unidade', (u.nome || '') + (u.id ? ' (' + u.id + ')' : '')],
      ['Tipo e município', [lev.tipo_unidade || u.tipo || '', D.c1_06 || u.municipio || ''].filter(Boolean).join(' - ')],
      ['Data da visita', D.c1_18 || ''],
      ['Chegada e saída', (D.c1_19 || '') + (D.c1_19 || D.c1_20 ? ' a ' : '') + (D.c1_20 || '')],
      ['Levantado por', (lev.levantado_por || '') + (lev.perfil ? ' (' + lev.perfil + ')' : '')],
      ['Dupla', D.c1_31 || 'Sem dupla'],
      ['Diretorias avaliadas', marcadas.map(function (id) { return LV.areaNome(model, id); }).join('; ') || 'Nenhuma'],
      ['Localização', locTxt],
      ['ID do levantamento', lev.id]
    ]);

    /* achados no topo (campo "alerta" do formulário) e sumário das etapas */
    var achados = LV.achados(lev, model).map(function (a) { return [a.onde, a.labelLonga || a.label, a.valor]; });
    sub('Achados (' + achados.length + ')');
    if (achados.length) tabela([30, 100, CW - 130], ['Onde', 'Item', 'Resposta'], achados);
    else para('Nenhuma resposta foi marcada como achado.', 9);
    sub('Etapas deste levantamento');
    var trilha = LV.etapasDe(lev, model).filter(function (e) { return e.tipo !== 'conf'; }), nomesEt = trilha.map(function (e) { return e.tipo === 'dir' ? LV.areaNome(model, e.areaId) : e.title; });
    /* lista em duas colunas, inteira na mesma página do título (nunca partida entre páginas) */
    var meio = Math.ceil(nomesEt.length / 2);
    precisa(meio * 4.6 + 3);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, TXT);
    nomesEt.forEach(function (n, i) { doc.text(t((i + 1) + '. ' + n), M + 1 + (i >= meio ? CW / 2 : 0), y + 3 + (i % meio) * 4.6); });
    y += meio * 4.6 + 3;

    /* tabelas de uma lista de itens (bloco comum ou parte de area); areaId filtra as linhas que nao existem na area */
    function itensPdf(items, S, areaId) {
      items.forEach(function (it) {
        if (it.type === 'fields') {
          var rs = it.rows.filter(function (d) { return !d.cgis && (!areaId || LV.naArea(d, areaId, lev)) && LV.visivel(d, S); });
          if (!rs.length) return;
          if (it.subtitle) sub(it.subtitle);
          tabela([13, 100, CW - 113], ['Código', 'Item', 'Resposta'], rs.map(function (d) { var r = resp(d, LV.valorSaida(d.key, S[d.key], S)); return [d.code, d.label, LV.ehAlerta(d, S[d.key]) && typeof r === 'string' ? r + ' (achado)' : r]; }));
        } else if (it.type === 'grid') {
          if (it.subtitle) sub(it.subtitle);
          var nc = it.cols.length, iw = nc >= 4 ? 52 : 64, cw = (CW - 13 - iw) / nc;
          var ws = [13, iw]; for (var i = 0; i < nc; i++) ws.push(cw);
          tabela(ws, ['Código', 'Item'].concat(it.cols), it.rows.filter(function (r) { return !r.cgis && (!areaId || LV.naArea(r, areaId, lev)); }).map(function (r) {
            if (r.cgis) { var row = [r.code, r.label]; for (var k = 0; k < nc; k++) row.push(k === 0 ? { txt: LV.CGIS_TXT, it: true } : ''); return row; }
            return [r.code, r.label].concat(r.cells.map(function (d) { return LV.visivel(d, S) ? (S[d.key] || '') : ''; }));
          }));
        }
      });
    }

    function secaoArea(id) {
      var A = (lev.areas || {})[id];
      barra('Etapa: ' + LV.areaNome(model, id));
      if (!A) { para('Etapa não preenchida.', 8.5, false, [100, 112, 124]); return; }
      para(A.concluida_em ? 'Concluída em ' + LV.isoParaBr(A.concluida_em) + '.' : 'Etapa não concluída.', 8.5, false, [100, 112, 124]);
      model.parts.forEach(function (pt) { sub(LV.tituloParte(pt, id, lev)); itensPdf(pt.items, A.dados || {}, id); });
    }
    function secaoFotos() {
      sub('Fotos registradas');
      if (!fotos.length) para('Nenhuma foto registrada.', 8.5, false, [100, 112, 124]);
      else if (!opts.fotos) para(LV.pl(fotos.length, 'foto registrada', 'fotos registradas') + ': ' + fotos.map(function (f) { return f.codigo; }).join(', ') + '.', 8.5);
      else {
        var gap = 2, tw = (CW - gap) / 2, th = 68, per = 2, idx = 0;
        while (idx < fotos.length) {
          precisa(th + 14);
          for (var c = 0; c < per && idx < fotos.length; c++, idx++) {
            var f = fotos[idx], x = M + c * (tw + gap);
            /* a foto mantem a proporcao dentro da caixa (foto em pe nao sai achatada) */
            var asp = f.w && f.h ? f.w / f.h : tw / th, iw2 = tw, ih = th;
            if (asp > tw / th) ih = tw / asp; else iw2 = th * asp;
            var ix = x + (tw - iw2) / 2, iy = y + (th - ih) / 2;
            try { doc.addImage(f.thumb, 'JPEG', ix, iy, iw2, ih, undefined, 'FAST'); } catch (e) {}
            doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.rect(x, y, tw, th);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, TXT);
            doc.text(doc.splitTextToSize(t(fotoLegenda(f.codigo)), tw).slice(0, 1), x, y + th + 3.5);
            var fi = LV.fotoInfo(f, D.c1_18 || '');
            if (fi.sem) doc.text('(sem data)', x, y + th + 7);
            else if (fi.fora) doc.text(t('(foto de ' + fi.dia + ')'), x, y + th + 7);
          }
          y += th + 11;
        }
      }
    }
    /* mesma ordem da trilha do aplicativo: Chegada, Fila da unidade, uma etapa por item marcado, Mobiliario, Infraestrutura, Tecnologia, Apoio, Fotos, Avisos */
    trilha.forEach(function (et) {
      if (et.tipo === 'dir') return secaoArea(et.areaId);
      var e = model.etapas.filter(function (x) { return x.id === et.id; })[0];
      barra(e.title);
      e.telas.forEach(function (b) {
        if (e.telas.length > 1 || b.title !== e.title) sub(b.title);
        itensPdf(b.items, D, null);
        if (b.id === 'fo2') secaoFotos();
      });
    });

    var total = doc.getNumberOfPages();
    for (var p = 1; p <= total; p++) {
      doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(100, 112, 124);
      doc.setDrawColor(LINHA[0], LINHA[1], LINHA[2]); doc.line(M, PH - 12, PW - M, PH - 12);
      doc.text(t(spec.footer_pdf + '  |  versão ' + LV.APP_VERSION + '  |  ID ' + lev.id), M, PH - 8);
      doc.text('Página ' + p + ' de ' + total, PW - M, PH - 8, { align: 'right' });
      if (teste) { doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(163, 21, 21); doc.text(teste, PW / 2, 6, { align: 'center' }); }
    }
    LV.ultimoPdf = { paginas: total, quebras: quebras };
    return doc.output('blob');
  };

  LV.prepararMiniaturas = function (fotos) {
    return Promise.all(fotos.map(function (f) {
      return LV.comprimir(f.blob, 720, 0.62).then(function (r) { return blobDataUrl(r.blob).then(function (u) { return { codigo: f.codigo, thumb: u, w: f.w || r.w, h: f.h || r.h }; }); });
    }));
  };

  /* PDF do levantamento guardado no aparelho (fotos do banco). miniaturas = false: so a lista de fotos. */
  LV.pdfDoLevantamento = function (l, miniaturas) {
    return LV.db.fotosDe(l.id).then(function (fs) {
      fs.sort(function (a, b) { return a.codigo < b.codigo ? -1 : 1; });
      return (miniaturas ? LV.prepararMiniaturas(fs) : Promise.resolve([])).then(function (th) {
        var map = {}; th.forEach(function (x) { map[x.codigo] = x; });
        var lst = fs.map(function (f) { var x = map[f.codigo] || {}; return { codigo: f.codigo, thumb: x.thumb, w: f.w, h: f.h, origem: f.origem, tirada_em: f.tirada_em, criado_em: f.criado_em }; });
        return LV.gerarPDF(l, LV.model, lst, { fotos: !!miniaturas });
      });
    });
  };
})();
