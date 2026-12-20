/* OkuPuan - yazdırılabilir optik form (SVG, mm birimli A4). */
(function (root) {
  'use strict';
  var L = (typeof module !== 'undefined' && module.exports) ? require('./layout.js') : root.OPLayout;

  var INK = '#2B2950';        // koyu yazı
  var BUB = '#EC4F86';        // daire rengi (pembe: okurken kırmızı kanalda kaybolur)
  var SEC_COLORS = ['#FFD9E6', '#D5E9FF', '#D8F3D2', '#FFEFC2', '#E7DCFF', '#CFF3F0'];
  var SEC_STROKE = ['#F48FB1', '#7FB3F5', '#7CCB74', '#F3C44F', '#A98BEA', '#5FCFC4'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function f(n) { return Math.round(n * 100) / 100; }
  function text(x, y, s, size, opts) {
    opts = opts || {};
    return '<text x="' + f(x) + '" y="' + f(y) + '" font-size="' + size + '"' +
      ' fill="' + (opts.fill || INK) + '"' +
      (opts.weight ? ' font-weight="' + opts.weight + '"' : '') +
      (opts.anchor ? ' text-anchor="' + opts.anchor + '"' : '') +
      ' dominant-baseline="' + (opts.baseline || 'central') + '">' + esc(s) + '</text>';
  }

  /* info: {school, className, examName, date, teacher, student:{name,no}} */
  function renderSVG(cfg, info) {
    info = info || {};
    var lay = L.computeLayout(cfg);
    var o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" ' +
      'font-family="Nunito, \'Arial Rounded MT Bold\', \'Segoe UI\', Arial, sans-serif">');
    o.push('<defs><linearGradient id="bn" x1="0" x2="1" y1="0" y2="0">' +
      '<stop offset="0" stop-color="#FFE0EC"/><stop offset="0.5" stop-color="#FFF4D6"/><stop offset="1" stop-color="#DDEEFF"/></linearGradient></defs>');
    o.push('<rect x="0" y="0" width="210" height="297" fill="#FFFFFF"/>');

    // İşaret kareleri
    Object.keys(lay.markers).forEach(function (k) {
      var m = lay.markers[k];
      o.push('<rect x="' + f(m.x - m.w / 2) + '" y="' + f(m.y - m.h / 2) + '" width="' + m.w + '" height="' + m.h + '" fill="#000"/>');
    });

    // Başlık bandı
    o.push('<rect x="24" y="22" width="162" height="13" rx="4" fill="url(#bn)" stroke="#F7A8C4" stroke-width="0.4"/>');
    o.push(text(30, 28.5, 'OPTİK CEVAP FORMU', 5.2, { weight: 800 }));
    o.push(text(180, 26.3, info.school || 'Okul adı', 3.4, { anchor: 'end', weight: 700 }));
    o.push(text(180, 31.2, (info.className ? info.className + ' sınıfı' : '') + (info.teacher ? '  •  ' + info.teacher : ''), 3, { anchor: 'end' }));

    // Bilgi alanı (sol)
    var lx = 24;
    o.push(text(lx, 41, 'Sınav:', 3.3, { weight: 700 }));
    o.push(text(lx + 13, 41, info.examName || '', 3.3));
    o.push(text(lx + 80, 41, 'Tarih:', 3.3, { weight: 700 }));
    o.push(text(lx + 93, 41, info.date || '', 3.3));
    o.push(text(lx, 49, 'Adı Soyadı:', 3.3, { weight: 700 }));
    o.push('<rect x="' + (lx + 22) + '' + '" y="44.5" width="100" height="9" rx="2" fill="#FFFDF5" stroke="#C9C4E8" stroke-width="0.35"/>');
    if (info.student && info.student.name) o.push(text(lx + 25, 49, info.student.name, 4.2, { weight: 700 }));

    // Nasıl işaretlenir kutusu
    o.push('<rect x="' + lx + '" y="58" width="122" height="42" rx="4" fill="#F6F3FF" stroke="#C9B8F2" stroke-width="0.35"/>');
    o.push(text(lx + 4, 63.5, 'Nasıl işaretlemeliyim?', 3.4, { weight: 800, fill: '#5B3FB8' }));
    o.push(text(lx + 4, 69.5, '• Kurşun kalemle daireyi tamamen ve koyu doldur.', 2.9));
    o.push(text(lx + 4, 74.5, '• Her soruya yalnız bir cevap işaretle.', 2.9));
    o.push(text(lx + 4, 79.5, '• Değiştirirken eski işareti iyice sil.', 2.9));
    o.push(text(lx + 4, 84.5, '• Siyah karelere yazı yazma, formu katlama.', 2.9));
    // örnekler
    var ex = [
      { x: lx + 18, ok: true, t: 'Doğru' },
      { x: lx + 50, mark: 'tick', t: 'Yanlış' },
      { x: lx + 70, mark: 'cross', t: 'Yanlış' },
      { x: lx + 90, mark: 'dot', t: 'Yanlış' },
      { x: lx + 110, mark: 'half', t: 'Yanlış' }
    ];
    ex.forEach(function (e) {
      var cy = 92;
      o.push('<circle cx="' + e.x + '" cy="' + cy + '" r="2.3" fill="none" stroke="' + BUB + '" stroke-width="0.35"/>');
      if (e.ok) o.push('<circle cx="' + e.x + '" cy="' + cy + '" r="2.1" fill="#555"/>');
      if (e.mark === 'tick') o.push('<path d="M' + (e.x - 1.5) + ' ' + cy + ' l1.1 1.3 l2.2 -2.8" fill="none" stroke="#555" stroke-width="0.5"/>');
      if (e.mark === 'cross') o.push('<path d="M' + (e.x - 1.4) + ' ' + (cy - 1.4) + ' l2.8 2.8 M' + (e.x + 1.4) + ' ' + (cy - 1.4) + ' l-2.8 2.8" stroke="#555" stroke-width="0.5"/>');
      if (e.mark === 'dot') o.push('<circle cx="' + e.x + '" cy="' + cy + '" r="0.6" fill="#555"/>');
      if (e.mark === 'half') o.push('<path d="M' + (e.x - 2.1) + ' ' + cy + ' a2.1 2.1 0 0 1 4.2 0 z" fill="#555"/>');
      o.push(text(e.x + (e.ok ? -9 : 0), cy + (e.ok ? 0 : 4.6), e.t, 2.6, { anchor: 'middle', fill: e.ok ? '#2E8B57' : '#C0392B', weight: 700 }));
    });

    // Öğrenci numarası
    var N = lay.number;
    var gw = (N.n - 1) * N.pitch;
    o.push('<rect x="' + f(N.x0 - 8.5) + '" y="35.5" width="' + f(gw + 13.5) + '" height="67" rx="3" fill="#F2FBFF" stroke="#9CCBEB" stroke-width="0.35"/>');
    o.push(text(N.x0 + gw / 2 - 2, 38.5, 'ÖĞRENCİ NO', 2.7, { anchor: 'middle', weight: 800, fill: '#1F6FA8' }));
    var stNo = info.student && info.student.no ? String(info.student.no).replace(/\D/g, '') : '';
    var noDigits = stNo ? stNo.split('') : [];
    for (var d = 0; d < N.n; d++) {
      var cx = N.x0 + d * N.pitch;
      o.push('<rect x="' + f(cx - 2.5) + '" y="40.3" width="5" height="5.6" rx="0.8" fill="#FFF" stroke="#9CCBEB" stroke-width="0.3"/>');
      if (noDigits[d] != null) o.push(text(cx, 43.2, noDigits[d], 3.6, { anchor: 'middle', weight: 800 }));
      for (var v = 0; v < 10; v++) {
        var p = N.digits[d][v];
        var filled = noDigits[d] != null && +noDigits[d] === v;
        o.push('<circle cx="' + f(p.x) + '" cy="' + f(p.y) + '" r="' + N.r + '" fill="' + (filled ? '#333' : 'none') + '" stroke="' + BUB + '" stroke-width="0.3"/>');
        if (!filled) o.push(text(p.x, p.y + 0.1, String(v), 2.3, { anchor: 'middle', fill: BUB, weight: 700 }));
      }
    }

    // Ders başlıkları
    lay.headers.forEach(function (h) {
      var c = h.section % SEC_COLORS.length;
      o.push('<rect x="' + f(h.x) + '" y="' + f(h.y + 0.6) + '" width="' + f(h.w) + '" height="' + f(h.h - 1.4) + '" rx="2" fill="' + SEC_COLORS[c] + '" stroke="' + SEC_STROKE[c] + '" stroke-width="0.35"/>');
      o.push(text(h.x + h.w / 2, h.y + h.h / 2, h.text, Math.min(3.3, lay.pitch * 0.45), { anchor: 'middle', weight: 800 }));
    });

    // Sorular
    var fs = Math.min(2.9, lay.r * 0.95);
    lay.questions.forEach(function (q, i) {
      if (i % 2 === 1) {
        var a = q.opts[0], b = q.opts[q.opts.length - 1];
        o.push('<rect x="' + f(q.numX - lay.pitch * 0.5) + '" y="' + f(q.y - lay.pitch / 2 + 0.3) + '" width="' + f(b.x - q.numX + lay.pitch * 1.0) + '" height="' + f(lay.pitch - 0.6) + '" rx="1.5" fill="#FFF7FA"/>');
      }
      o.push(text(q.numX, q.y + 0.1, q.label, Math.min(3.2, lay.pitch * 0.42), { anchor: 'middle', weight: 800 }));
      q.opts.forEach(function (p, k) {
        o.push('<circle cx="' + f(p.x) + '" cy="' + f(p.y) + '" r="' + f(lay.r) + '" fill="#FFF" stroke="' + BUB + '" stroke-width="0.35"/>');
        o.push(text(p.x, p.y + 0.1, lay.letters[k], fs, { anchor: 'middle', fill: BUB, weight: 700 }));
      });
    });

    // Alt bilgi (işaret kareleri arasında)
    o.push(text(22, 283, 'Siyah karelere dokunma, formu katlama.', 2.5, { fill: '#8A86A8', baseline: 'central' }));
    o.push(text(188, 283, 'OkuPuan • ' + lay.total + ' soru', 2.5, { anchor: 'end', fill: '#8A86A8' }));
    o.push('</svg>');
    return o.join('');
  }

  var api = { renderSVG: renderSVG, BUB: BUB };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OPForm = api;
})(this);
