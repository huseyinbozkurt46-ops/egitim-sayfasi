/* OkuPuan - form yerleşimi (mm cinsinden, A4 dikey).
   Aynı fonksiyon hem formu çizerken hem de okurken kullanılır. */
(function (root) {
  'use strict';
  var PAGE_W = 210, PAGE_H = 297;
  var LETTERS = ['A', 'B', 'C', 'D', 'E'];

  // İşaret kareleri (merkezler). TM dikdörtgendir (yön bulmak için).
  var MARKERS = {
    TL: { x: 14, y: 14, w: 8, h: 8 },
    TR: { x: 196, y: 14, w: 8, h: 8 },
    BR: { x: 196, y: 283, w: 8, h: 8 },
    BL: { x: 14, y: 283, w: 8, h: 8 },
    TM: { x: 105, y: 14, w: 16, h: 8 },
    BM: { x: 105, y: 283, w: 8, h: 8 },
    ML: { x: 14, y: 148.5, w: 8, h: 8 },
    MR: { x: 196, y: 148.5, w: 8, h: 8 }
  };

  var AREA = { x0: 24, x1: 186, y0: 108, y1: 276 };
  var NUM_DIGITS = 4;

  function parseSections(cfg) {
    var secs = [];
    if (cfg.sections && cfg.sections.length) {
      cfg.sections.forEach(function (s) {
        var c = Math.max(0, Math.min(100, parseInt(s.count, 10) || 0));
        if (c > 0) secs.push({ name: String(s.name || '').trim(), count: c });
      });
    }
    if (!secs.length) secs.push({ name: '', count: Math.max(1, Math.min(100, parseInt(cfg.questions, 10) || 20)) });
    return secs;
  }

  function computeLayout(cfg) {
    cfg = cfg || {};
    var nOpt = Math.max(2, Math.min(5, parseInt(cfg.options, 10) || 4));
    var secs = parseSections(cfg);
    var total = secs.reduce(function (a, s) { return a + s.count; }, 0);
    var hasNames = secs.some(function (s) { return s.name; });

    // Sütunlara yerleştir: başlık 1 satır, soru 1 satır.
    // mode 0: her ders ayrı sütun, 1: dersleri bölmeden diz, 2: gerekirse böl.
    function pack(slots, mode) {
      var cols = [], cur = [], used = 0, q = 0, H = hasNames ? 1 : 0;
      if (!hasNames) {
        var nc = Math.ceil(total / slots), per = Math.ceil(total / nc);
        for (var c = 0; c < nc; c++) {
          var cnt = Math.min(per, total - q);
          if (cnt > 0) cols.push([{ section: 0, name: '', cont: false, start: q, count: cnt }]);
          q += cnt;
        }
        return cols;
      }
      secs.forEach(function (s, si) {
        var left = s.count, first = true;
        if (mode === 0 && cur.length) { cols.push(cur); cur = []; used = 0; }
        if (mode === 1 && used > 0 && used + H + left > slots && H + left <= slots) { cols.push(cur); cur = []; used = 0; }
        while (left > 0) {
          if (used + H + 1 > slots) { cols.push(cur); cur = []; used = 0; }
          var take = Math.min(slots - used - H, left);
          cur.push({ section: si, name: s.name, cont: !first, start: q, count: take });
          used += H + take; q += take; left -= take; first = false;
        }
      });
      if (cur.length) cols.push(cur);
      return cols;
    }

    var areaW = AREA.x1 - AREA.x0, areaH = AREA.y1 - AREA.y0;
    var pitch = 7.5, cols, gap, numW, done = false;
    for (var mode = 0; mode < 3 && !done; mode++) {
      for (pitch = 7.5; pitch >= (mode < 2 ? 6.5 : 4.5); pitch -= 0.25) {
        var slots = Math.floor(areaH / pitch);
        cols = pack(slots, mode);
        numW = pitch * 1.05; gap = pitch * 0.75;
        var w = cols.length * (numW + nOpt * pitch) + (cols.length - 1) * gap;
        if (w <= areaW) { done = true; break; }
      }
    }
    var r = Math.min(3, pitch * 0.4);
    var colW = numW + nOpt * pitch;
    var totalW = cols.length * colW + (cols.length - 1) * gap;
    var startX = AREA.x0 + (areaW - totalW) / 2;

    var questions = [], headers = [], blocks = [];
    cols.forEach(function (col, ci) {
      var x0 = startX + ci * (colW + gap);
      var y = AREA.y0;
      col.forEach(function (chunk) {
        if (hasNames) {
          headers.push({ x: x0, y: y, w: colW, h: pitch, text: chunk.name + (chunk.cont ? ' (devam)' : ''), section: chunk.section });
          y += pitch;
        }
        var block = { questions: [] };
        for (var k = 0; k < chunk.count; k++) {
          var qi = chunk.start + k;
          var cy = y + pitch / 2;
          var opts = [];
          for (var o = 0; o < nOpt; o++) opts.push({ x: x0 + numW + pitch * (o + 0.5), y: cy });
          questions.push({ index: qi, label: String(qi + 1), section: chunk.section, numX: x0 + numW * 0.55, y: cy, opts: opts });
          block.questions.push(qi);
          y += pitch;
        }
        blocks.push(block);
      });
    });

    // Öğrenci numarası ızgarası (sağ üst)
    var nd = NUM_DIGITS, np = 5.6, nr = 2.25;
    var gx0 = 158, gy0 = 49.5; // ilk satırın (0) merkezi
    var digits = [];
    for (var d = 0; d < nd; d++) {
      var col2 = [];
      for (var v = 0; v < 10; v++) col2.push({ x: gx0 + d * np, y: gy0 + v * np });
      digits.push(col2);
    }

    return {
      pageW: PAGE_W, pageH: PAGE_H, markers: MARKERS,
      nOpt: nOpt, letters: LETTERS.slice(0, nOpt), total: total, sections: secs, hasNames: hasNames,
      pitch: pitch, r: r, questions: questions, headers: headers, blocks: blocks,
      number: { digits: digits, r: nr, pitch: np, x0: gx0, y0: gy0, n: nd },
      area: AREA
    };
  }

  var api = { computeLayout: computeLayout, MARKERS: MARKERS, PAGE_W: PAGE_W, PAGE_H: PAGE_H, LETTERS: LETTERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OPLayout = api;
})(this);
