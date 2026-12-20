/* OkuPuan - uygulama arayüzü. Tüm veriler bu cihazda (localStorage) kalır. */
(function () {
  'use strict';
  var ANAHTAR = 'okupuan.v1';
  var HARF = ['A', 'B', 'C', 'D', 'E'];
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  // ---------------- veri ----------------
  var V;
  function yukle() {
    try { V = JSON.parse(localStorage.getItem(ANAHTAR)) || null; } catch (e) { V = null; }
    if (!V) V = { ayar: { okul: '', ogretmen: '' }, siniflar: [], sinavlar: [], sonuclar: {} };
    V.ayar = V.ayar || {}; V.siniflar = V.siniflar || []; V.sinavlar = V.sinavlar || []; V.sonuclar = V.sonuclar || {};
  }
  function kaydet() {
    try { localStorage.setItem(ANAHTAR, JSON.stringify(V)); }
    catch (e) { bildir('Kaydedilemedi: tarayıcı depolama alanı dolu olabilir.'); }
  }
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sinif(cid) { return V.siniflar.filter(function (c) { return c.id === cid; })[0]; }
  function sinav(sid) { return V.sinavlar.filter(function (s) { return s.id === sid; })[0]; }
  function sonuclar(sid) { return V.sonuclar[sid] || (V.sonuclar[sid] = []); }
  function bugun() { var d = new Date(); return d.toLocaleDateString('tr-TR'); }

  function yerlesim(s) { return OPLayout.computeLayout({ options: s.secenek, sections: s.dersler, questions: s.soruSayisi }); }

  // ---------------- puanlama ----------------
  function puanla(s, cevaplar) {
    var lay = yerlesim(s), n = lay.total, d = 0, y = 0, b = 0, sayilan = 0;
    var dersler = lay.sections.map(function (x) { return { ad: x.name || 'Genel', d: 0, y: 0, b: 0, n: 0 }; });
    lay.questions.forEach(function (q, i) {
      var k = (s.anahtar || [])[i] || '';
      if (!k) return; // iptal / anahtarsız soru sayılmaz
      sayilan++;
      var c = cevaplar[i] || '', dr = dersler[q.section];
      dr.n++;
      if (!c) { b++; dr.b++; } else if (c === k) { d++; dr.d++; } else { y++; dr.y++; }
    });
    var ceza = +s.ceza || 0;
    var net = ceza ? d - y / ceza : d;
    var puan = sayilan ? Math.max(0, net) / sayilan * 100 : 0;
    dersler.forEach(function (x) { x.net = ceza ? x.d - x.y / ceza : x.d; });
    return { d: d, y: y, b: b, net: Math.round(net * 100) / 100, puan: Math.round(puan * 10) / 10, sayilan: sayilan, n: n, dersler: dersler };
  }

  // ---------------- yardımcı arayüz ----------------
  var gecmis = [];
  function bildir(m, sure) {
    var b = $('#bildirim'); b.textContent = m; b.hidden = false;
    clearTimeout(bildir.t); bildir.t = setTimeout(function () { b.hidden = true; }, sure || 2600);
  }
  function modal(html, kur) {
    var m = $('#modal'); m.innerHTML = '<div class="kutu">' + html + '</div>'; m.hidden = false;
    m.onclick = function (e) { if (e.target === m) kapatModal(); };
    if (kur) kur(m);
  }
  function kapatModal() { var m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
  function onayla(soru, evet, evetYazi) {
    modal('<h2 style="margin-top:0">' + esc(soru) + '</h2><div class="satir" style="justify-content:flex-end;margin-top:16px">' +
      '<button class="btn ikincil" data-h="0">Vazgeç</button><button class="btn tehlike" data-h="1">' + esc(evetYazi || 'Evet') + '</button></div>', function (m) {
      $('[data-h="0"]', m).onclick = kapatModal;
      $('[data-h="1"]', m).onclick = function () { kapatModal(); evet(); };
    });
  }
  function indir(blob, ad) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = ad;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function dosyaAdi(s) { return (s || 'sinav').toLocaleLowerCase('tr-TR').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  // ---------------- yönlendirme ----------------
  var mevcut = { ekran: 'sinavlar' };
  function git(ekran, param, gecmiseEkleme) {
    kameraDurdur();
    if (!gecmiseEkleme && mevcut.ekran) gecmis.push(mevcut);
    mevcut = Object.assign({ ekran: ekran }, param || {});
    ciz();
    window.scrollTo(0, 0);
  }
  function geri() { kameraDurdur(); mevcut = gecmis.pop() || { ekran: 'sinavlar' }; ciz(); }
  function anaGit(ekran) { gecmis = []; kameraDurdur(); mevcut = { ekran: ekran }; ciz(); window.scrollTo(0, 0); }

  function ciz() {
    var e = $('#ekran');
    var ana = ['sinavlar', 'siniflar', 'ayarlar'];
    $('#geriBtn').hidden = ana.indexOf(mevcut.ekran) >= 0;
    $$('#altMenu button').forEach(function (b) {
      var hedef = b.getAttribute('data-git');
      b.classList.toggle('aktif', hedef === mevcut.ekran || (hedef === 'sinavlar' && ['sinav', 'yeniSinav', 'tara', 'kontrol'].indexOf(mevcut.ekran) >= 0) || (hedef === 'siniflar' && mevcut.ekran === 'sinif'));
    });
    $('#ustBilgi').textContent = V.ayar.okul || '';
    ({ sinavlar: ekSinavlar, yeniSinav: ekYeniSinav, sinav: ekSinav, siniflar: ekSiniflar, sinif: ekSinif, ayarlar: ekAyarlar, tara: ekTara, kontrol: ekKontrol }[mevcut.ekran] || ekSinavlar)(e);
  }

  // ---------------- SINAVLAR ----------------
  function ekSinavlar(e) {
    var h = '<div class="satir ara"><h1>Sınavlar</h1><button class="btn" id="yeni">+ Yeni sınav</button></div>';
    if (!V.ayar.okul) h += '<div class="kart" style="background:#FFF7E6;border-color:#F8D38A">İlk iş: <b>Ayarlar</b>\'dan okul adını ve adını yaz, sonra <b>Sınıflar</b>\'a öğrenci listeni ekle. Formların üstüne bunlar basılır.</div>';
    if (!V.sinavlar.length) h += '<div class="bos"><div class="b">📝</div>Henüz sınav yok.<br>“Yeni sınav” ile başla.</div>';
    V.sinavlar.slice().reverse().forEach(function (s) {
      var c = sinif(s.sinifId), n = sonuclar(s.id).length, lay = yerlesim(s);
      var anahtarTam = (s.anahtar || []).filter(Boolean).length;
      h += '<div class="kart tik" data-id="' + s.id + '"><div class="satir ara"><h3>' + esc(s.ad) + '</h3><span class="rozet">' + n + (c ? '/' + c.ogrenciler.length : '') + ' okundu</span></div>' +
        '<div class="soluk">' + esc(s.tarih || '') + (c ? ' • ' + esc(c.ad) : '') + ' • ' + lay.total + ' soru, ' + lay.nOpt + ' şık' +
        (anahtarTam < lay.total ? ' • <span style="color:#B07400">anahtar eksik (' + anahtarTam + '/' + lay.total + ')</span>' : '') + '</div></div>';
    });
    e.innerHTML = h;
    $('#yeni').onclick = function () { git('yeniSinav'); };
    $$('.kart.tik', e).forEach(function (k) { k.onclick = function () { git('sinav', { id: k.getAttribute('data-id'), sekme: 'anahtar' }); }; });
  }

  function dersleriCoz(metin) {
    var out = [];
    String(metin || '').split(/[\n,;]+/).forEach(function (l) {
      var m = l.trim().match(/^(.*?)[\s:=-]*(\d+)\s*$/);
      if (m && +m[2] > 0) out.push({ name: m[1].trim(), count: +m[2] });
    });
    return out;
  }

  function ekYeniSinav(e) {
    var s = mevcut.id ? sinav(mevcut.id) : null;
    var dersMetin = s && s.dersler ? s.dersler.map(function (d) { return d.name + ' ' + d.count; }).join('\n') : '';
    var h = '<h1>' + (s ? 'Sınavı düzenle' : 'Yeni sınav') + '</h1><div class="kart">' +
      '<label class="alan">Sınav adı</label><input class="g" id="ad" placeholder="Örn. 14. Hafta Değerlendirme" value="' + esc(s ? s.ad : '') + '">' +
      '<label class="alan">Tarih</label><input class="g" id="tarih" value="' + esc(s ? s.tarih : bugun()) + '">' +
      '<label class="alan">Sınıf</label><select class="g" id="sinif"><option value="">(Sınıf seçilmedi)</option>' +
      V.siniflar.map(function (c) { return '<option value="' + c.id + '"' + (s && s.sinifId === c.id ? ' selected' : '') + '>' + esc(c.ad) + ' (' + c.ogrenciler.length + ' öğrenci)</option>'; }).join('') + '</select>' +
      '<label class="alan">Şık sayısı</label><select class="g" id="secenek">' + [3, 4, 5].map(function (k) { return '<option' + ((s ? s.secenek : 4) === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select>' +
      '<label class="alan">Dersler ve soru sayıları <span class="soluk">(her satıra bir ders; tek ders için boş bırak)</span></label>' +
      '<textarea class="g" id="dersler" placeholder="Türkçe 8\nMatematik 8\nFen Bilimleri 8\nSosyal Bilgiler 6">' + esc(dersMetin) + '</textarea>' +
      '<label class="alan">Ders yazmadıysan toplam soru sayısı</label><input class="g" id="soru" type="number" min="1" max="100" value="' + (s && s.soruSayisi ? s.soruSayisi : 20) + '">' +
      '<label class="alan">Yanlışlar doğruyu götürsün mü?</label><select class="g" id="ceza">' +
      [[0, 'Hayır'], [4, '4 yanlış 1 doğruyu götürür'], [3, '3 yanlış 1 doğruyu götürür']].map(function (o) { return '<option value="' + o[0] + '"' + ((s ? +s.ceza : 0) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '<div id="ozet" class="soluk" style="margin-top:10px"></div>' +
      '<button class="btn tam" id="kaydet" style="margin-top:14px">' + (s ? 'Kaydet' : 'Sınavı oluştur') + '</button>' +
      (s ? '<button class="btn tehlike tam" id="sinavSil" style="margin-top:10px">Sınavı ve sonuçlarını sil</button>' : '') + '</div>';
    e.innerHTML = h;
    if (s) $('#sinavSil').onclick = function () {
      onayla('“' + s.ad + '” sınavı ve okunan ' + sonuclar(s.id).length + ' form silinsin mi? Bu geri alınamaz.', function () {
        V.sinavlar = V.sinavlar.filter(function (x) { return x.id !== s.id; }); delete V.sonuclar[s.id]; kaydet(); anaGit('sinavlar'); bildir('Sınav silindi.');
      }, 'Sil');
    };
    function ozet() {
      var ders = dersleriCoz($('#dersler').value);
      var lay = OPLayout.computeLayout({ options: +$('#secenek').value, sections: ders, questions: +$('#soru').value });
      $('#ozet').textContent = 'Formda ' + lay.total + ' soru olacak' + (ders.length ? ' (' + ders.map(function (d) { return d.name + ' ' + d.count; }).join(', ') + ')' : '') + '.' + (lay.pitch < 6.5 ? ' Soru çok olduğu için daireler biraz küçülecek.' : '');
    }
    ['dersler', 'soru', 'secenek'].forEach(function (k) { $('#' + k).oninput = ozet; });
    ozet();
    $('#kaydet').onclick = function () {
      var ad = $('#ad').value.trim();
      if (!ad) { bildir('Sınava bir ad ver.'); return; }
      var ders = dersleriCoz($('#dersler').value);
      var yeni = s || { id: id(), anahtar: [], kazanim: [], olusturma: Date.now() };
      var eskiToplam = s ? yerlesim(s).total : 0;
      yeni.ad = ad; yeni.tarih = $('#tarih').value.trim(); yeni.sinifId = $('#sinif').value;
      yeni.secenek = +$('#secenek').value; yeni.dersler = ders; yeni.soruSayisi = +$('#soru').value || 20; yeni.ceza = +$('#ceza').value;
      var top = yerlesim(yeni).total;
      yeni.anahtar = (yeni.anahtar || []).slice(0, top); yeni.kazanim = (yeni.kazanim || []).slice(0, top);
      yeni.anahtar = yeni.anahtar.map(function (k) { return HARF.indexOf(k) < yeni.secenek ? k : ''; });
      if (!s) V.sinavlar.push(yeni);
      kaydet();
      if (s && eskiToplam !== top && sonuclar(s.id).length) bildir('Soru sayısı değişti: eski okumaları kontrol et.', 4000);
      gecmis.pop();
      git('sinav', { id: yeni.id, sekme: 'anahtar' }, true);
    };
  }

  // ---------------- SINAV AYRINTI ----------------
  function ekSinav(e) {
    var s = sinav(mevcut.id);
    if (!s) { anaGit('sinavlar'); return; }
    var sek = mevcut.sekme || 'anahtar';
    var h = '<div class="satir ara"><h1 style="margin-bottom:4px">' + esc(s.ad) + '</h1><button class="btn ikincil kucuk" id="duzenle">Düzenle</button></div>' +
      '<div class="soluk" style="margin-bottom:12px">' + esc(s.tarih || '') + (sinif(s.sinifId) ? ' • ' + esc(sinif(s.sinifId).ad) : '') + '</div>' +
      '<div class="sekmeler">' + [['anahtar', 'Cevap anahtarı'], ['form', 'Optik form'], ['tara', '📷 Tara'], ['sonuc', 'Sonuçlar']].map(function (t) {
        return '<button data-s="' + t[0] + '"' + (t[0] === sek ? ' class="aktif"' : '') + '>' + t[1] + '</button>';
      }).join('') + '</div><div id="sekme"></div>';
    e.innerHTML = h;
    $('#duzenle').onclick = function () { git('yeniSinav', { id: s.id }); };
    $$('.sekmeler button', e).forEach(function (b) {
      b.onclick = function () {
        var t = b.getAttribute('data-s');
        if (t === 'tara') { git('tara', { id: s.id }); return; }
        mevcut.sekme = t; ciz();
      };
    });
    var k = $('#sekme');
    if (sek === 'anahtar') skAnahtar(k, s);
    else if (sek === 'form') skForm(k, s);
    else skSonuc(k, s);
  }

  function skAnahtar(k, s) {
    var lay = yerlesim(s);
    s.anahtar = s.anahtar || []; s.kazanim = s.kazanim || [];
    var kazAcik = !!mevcut.kazAcik;
    var h = '<div class="kart"><div class="satir ara"><b>Doğru cevapları işaretle</b><span class="rozet" id="say"></span></div>' +
      '<div class="soluk" style="margin:6px 0 8px">Bir şıkka dokun. Tekrar dokunursan silinir. Boş bırakılan soru puana katılmaz (iptal).</div>' +
      '<label class="alan">Hızlı giriş <span class="soluk">(örn. BDACDABC… yaz, “Uygula”ya bas)</span></label>' +
      '<div class="satir"><input class="g" id="hizli" style="flex:1;text-transform:uppercase" placeholder="' + lay.letters.join('') + '…"><button class="btn ikincil" id="uygula">Uygula</button></div>' +
      '<label class="satir" style="margin-top:10px;font-size:14px"><input type="checkbox" id="kazAc"' + (kazAcik ? ' checked' : '') + '> Sorulara kazanım / konu yaz</label></div>';
    h += '<div class="izgara">';
    var sonDers = -1;
    lay.questions.forEach(function (q, i) {
      if (lay.hasNames && q.section !== sonDers) { h += '<div class="ders-bas">' + esc(lay.sections[q.section].name) + '</div>'; sonDers = q.section; }
      h += '<div class="soru" data-q="' + i + '"><span class="no">' + (i + 1) + '</span>' + lay.letters.map(function (L) {
        return '<button class="sec' + (s.anahtar[i] === L ? ' dogru-on' : '') + '" data-l="' + L + '">' + L + '</button>';
      }).join('') + (kazAcik ? '<input class="kaz" data-k="' + i + '" placeholder="Kazanım" value="' + esc(s.kazanim[i] || '') + '">' : '') + '</div>';
    });
    h += '</div><div class="satir" style="margin-top:14px"><button class="btn tam" id="formaGec">Tamam, formu hazırla →</button></div>';
    k.innerHTML = h;
    function say() { $('#say').textContent = s.anahtar.filter(Boolean).length + '/' + lay.total; }
    say();
    $$('.soru', k).forEach(function (row) {
      var i = +row.getAttribute('data-q');
      $$('.sec', row).forEach(function (b) {
        b.onclick = function () {
          var L = b.getAttribute('data-l');
          s.anahtar[i] = s.anahtar[i] === L ? '' : L;
          $$('.sec', row).forEach(function (x) { x.classList.toggle('dogru-on', x.getAttribute('data-l') === s.anahtar[i]); });
          kaydet(); say();
        };
      });
    });
    $$('.kaz', k).forEach(function (inp) { inp.onchange = function () { s.kazanim[+inp.getAttribute('data-k')] = inp.value.trim(); kaydet(); }; });
    $('#kazAc').onchange = function () { mevcut.kazAcik = this.checked; ciz(); };
    $('#uygula').onclick = function () {
      var t = $('#hizli').value.toUpperCase().replace(/[^A-E\-_ .]/g, '');
      if (!t) return;
      t.split('').forEach(function (ch, i) { if (i < lay.total) s.anahtar[i] = lay.letters.indexOf(ch) >= 0 ? ch : ''; });
      kaydet(); ciz(); bildir(Math.min(t.length, lay.total) + ' sorunun cevabı girildi.');
    };
    $('#formaGec').onclick = function () { mevcut.sekme = 'form'; ciz(); };
  }

  function formSVG(s, ogr) {
    var c = sinif(s.sinifId);
    return OPForm.renderSVG({ options: s.secenek, sections: s.dersler, questions: s.soruSayisi },
      { school: V.ayar.okul, teacher: V.ayar.ogretmen, className: c ? c.ad : '', examName: s.ad, date: s.tarih, student: ogr });
  }
  function yazdir(sayfalar) {
    var d = $('#yazdir'); if (d) d.remove();
    d = document.createElement('div'); d.id = 'yazdir';
    d.innerHTML = sayfalar.join('');
    document.body.appendChild(d);
    setTimeout(function () { window.print(); }, 150);
  }
  function skForm(k, s) {
    var h = '<div class="kart"><b>Basılacak optik form</b><div class="soluk" style="margin-top:4px">A4 dikey, renkli yazdır. “Sayfaya sığdır” açık olabilir; köşelerdeki siyah karelerin hepsi kağıtta görünmeli.</div>' +
      '<div class="satir" style="margin-top:10px"><button class="btn" id="yaz">🖨️ Yazdır / PDF kaydet</button><button class="btn ikincil" id="svgIndir">Dosya olarak indir</button></div></div>' +
      '<div class="form-on">' + formSVG(s) + '</div>';
    k.innerHTML = h;
    $('#yaz').onclick = function () { yazdir(['<div class="sayfa">' + formSVG(s) + '</div>']); };
    $('#svgIndir').onclick = function () { indir(new Blob([formSVG(s)], { type: 'image/svg+xml' }), dosyaAdi(s.ad) + '-optik-form.svg'); };
  }

  // ---------------- SONUÇLAR ----------------
  function siraliSonuclar(s) {
    return sonuclar(s.id).map(function (r) { return Object.assign({ p: puanla(s, r.cevaplar) }, r); })
      .sort(function (a, b) { return b.p.puan - a.p.puan || String(a.ad).localeCompare(String(b.ad), 'tr'); });
  }
  function soruAnalizi(s, rs) {
    var lay = yerlesim(s);
    return lay.questions.map(function (q, i) {
      var k = (s.anahtar || [])[i] || '', d = 0, y = 0, b = 0, dag = {};
      rs.forEach(function (r) {
        var c = r.cevaplar[i] || '';
        if (!c) b++; else if (c === k) d++; else { y++; dag[c] = (dag[c] || 0) + 1; }
      });
      var cokYanlis = Object.keys(dag).sort(function (a, b2) { return dag[b2] - dag[a]; })[0] || '';
      return { no: i + 1, ders: lay.sections[q.section].name, anahtar: k, kazanim: (s.kazanim || [])[i] || '', d: d, y: y, b: b, oran: rs.length ? d / rs.length : 0, cokYanlis: cokYanlis };
    });
  }
  function skSonuc(k, s) {
    var rs = siraliSonuclar(s), c = sinif(s.sinifId), lay = yerlesim(s);
    if (!rs.length) { k.innerHTML = '<div class="bos"><div class="b">📊</div>Henüz okunan form yok.<br><button class="btn" id="taraGit" style="margin-top:12px">📷 Taramaya başla</button></div>'; $('#taraGit').onclick = function () { git('tara', { id: s.id }); }; return; }
    var puanlar = rs.map(function (r) { return r.p.puan; });
    var ort = puanlar.reduce(function (a, b) { return a + b; }, 0) / puanlar.length;
    var h = '<div class="sayi3"><div class="kart"><b>' + ort.toFixed(1) + '</b><span class="soluk">ortalama puan</span></div>' +
      '<div class="kart"><b>' + Math.max.apply(null, puanlar).toFixed(0) + ' / ' + Math.min.apply(null, puanlar).toFixed(0) + '</b><span class="soluk">en yüksek / düşük</span></div>' +
      '<div class="kart"><b>' + rs.length + (c ? '/' + c.ogrenciler.length : '') + '</b><span class="soluk">okunan form</span></div></div>';
    h += '<div class="satir" style="margin-bottom:12px"><button class="btn yesil kucuk" id="xlsx">⬇️ Excel</button><button class="btn ikincil kucuk" id="csv">CSV</button><button class="btn ikincil kucuk" id="rapor">🖨️ PDF / yazdır</button><button class="btn pembe kucuk" id="taraGit">📷 Taramaya devam</button></div>';
    h += '<h2>Öğrenciler</h2><table class="t"><tr><th>#</th><th>Öğrenci</th><th>D</th><th>Y</th><th>B</th><th>Net</th><th>Puan</th></tr>';
    rs.forEach(function (r, i) {
      h += '<tr class="tik" data-id="' + r.id + '"><td>' + (i + 1) + '</td><td>' + esc(r.ad || '(adsız)') + (r.no ? ' <span class="soluk">' + esc(r.no) + '</span>' : '') + '</td><td>' + r.p.d + '</td><td>' + r.p.y + '</td><td>' + r.p.b + '</td><td>' + r.p.net + '</td><td><b>' + r.p.puan + '</b></td></tr>';
    });
    h += '</table>';
    if (c) {
      var okunan = rs.map(function (r) { return String(r.no); });
      var eksik = c.ogrenciler.filter(function (o) { return okunan.indexOf(String(o.no)) < 0; });
      if (eksik.length) h += '<div class="kart" style="margin-top:10px"><b>Formu okunmayanlar (' + eksik.length + ')</b><div class="soluk" style="margin-top:4px">' + eksik.map(function (o) { return esc(o.ad); }).join(', ') + '</div></div>';
    }
    if (lay.hasNames) {
      h += '<h2>Ders ortalamaları</h2><div class="kart">';
      lay.sections.forEach(function (sec, si) {
        var top = 0, n = 0;
        rs.forEach(function (r) { var dr = r.p.dersler[si]; if (dr.n) { top += dr.d / dr.n; n++; } });
        var o = n ? top / n : 0;
        h += '<div class="satir" style="margin:6px 0"><span style="width:120px">' + esc(sec.name) + '</span><div class="cubuk"><i style="width:' + (o * 100).toFixed(0) + '%"></i></div><b style="width:44px;text-align:right">%' + (o * 100).toFixed(0) + '</b></div>';
      });
      h += '</div>';
    }
    var an = soruAnalizi(s, rs);
    h += '<h2>Soru başarısı</h2><div class="kart">';
    an.forEach(function (a) {
      var cls = a.oran < 0.4 ? 'k' : a.oran < 0.7 ? 's' : 'y';
      h += '<div class="satir" style="margin:5px 0;flex-wrap:nowrap"><b style="width:30px">' + a.no + '</b><span class="soluk" style="width:22px">' + (a.anahtar || '–') + '</span><div class="cubuk ' + cls + '"><i style="width:' + (a.oran * 100).toFixed(0) + '%"></i></div><span style="width:40px;text-align:right;font-weight:800">%' + (a.oran * 100).toFixed(0) + '</span>' +
        '<span class="soluk" style="width:92px;font-size:12px">' + (a.cokYanlis ? 'çok seçilen: ' + (a.cokYanlis === '*' ? 'iki şık' : a.cokYanlis) : '') + '</span></div>' + (a.kazanim ? '<div class="soluk" style="margin:-4px 0 4px 56px;font-size:12px">' + esc(a.kazanim) + '</div>' : '');
    });
    h += '</div>';
    var kaz = kazanimOzet(an);
    if (kaz.length) {
      h += '<h2>Kazanım başarısı</h2><div class="kart">';
      kaz.forEach(function (x) { h += '<div class="satir" style="margin:6px 0;flex-wrap:nowrap"><span style="flex:1;font-size:14px">' + esc(x.ad) + ' <span class="soluk">(' + x.sorular.join(', ') + '. soru)</span></span><div class="cubuk" style="max-width:120px"><i style="width:' + (x.oran * 100).toFixed(0) + '%"></i></div><b style="width:44px;text-align:right">%' + (x.oran * 100).toFixed(0) + '</b></div>'; });
      h += '</div>';
    }
    k.innerHTML = h;
    $('#taraGit').onclick = function () { git('tara', { id: s.id }); };
    $$('tr.tik', k).forEach(function (tr) { tr.onclick = function () { ogrenciDuzenle(s, tr.getAttribute('data-id')); }; });
    $('#xlsx').onclick = function () { indir(XLSXYaz.build(tabloVerisi(s, rs, an, kaz)), dosyaAdi(s.ad) + '-sonuclar.xlsx'); };
    $('#csv').onclick = function () {
      var t = tabloVerisi(s, rs, an, kaz)[0].rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';'); }).join('\r\n');
      indir(new Blob(['\ufeff' + t], { type: 'text/csv;charset=utf-8' }), dosyaAdi(s.ad) + '-sonuclar.csv');
    };
    $('#rapor').onclick = function () { yazdir([raporHTML(s, rs, an, kaz)]); };
  }
  function kazanimOzet(an) {
    var m = {};
    an.forEach(function (a) { if (!a.kazanim || !a.anahtar) return; (m[a.kazanim] = m[a.kazanim] || { ad: a.kazanim, sorular: [], oranlar: [] }); m[a.kazanim].sorular.push(a.no); m[a.kazanim].oranlar.push(a.oran); });
    return Object.keys(m).map(function (k) { var x = m[k]; x.oran = x.oranlar.reduce(function (a, b) { return a + b; }, 0) / x.oranlar.length; return x; }).sort(function (a, b) { return a.oran - b.oran; });
  }
  function tabloVerisi(s, rs, an, kaz) {
    var lay = yerlesim(s);
    var bas = ['Sıra', 'Numara', 'Ad Soyad', 'Doğru', 'Yanlış', 'Boş', 'Net', 'Puan'];
    if (lay.hasNames) lay.sections.forEach(function (sec) { bas.push(sec.name + ' D', sec.name + ' Y', sec.name + ' Net'); });
    lay.questions.forEach(function (q, i) { bas.push('S' + (i + 1)); });
    var rows = [bas];
    rows.push(['', '', 'CEVAP ANAHTARI', '', '', '', '', ''].concat(lay.hasNames ? lay.sections.map(function () { return ['', '', '']; }).reduce(function (a, b) { return a.concat(b); }, []) : []).concat(lay.questions.map(function (q, i) { return (s.anahtar || [])[i] || 'iptal'; })));
    rs.forEach(function (r, i) {
      var row = [i + 1, r.no ? (isNaN(+r.no) ? r.no : +r.no) : '', r.ad || '', r.p.d, r.p.y, r.p.b, r.p.net, r.p.puan];
      if (lay.hasNames) r.p.dersler.forEach(function (dr) { row.push(dr.d, dr.y, Math.round(dr.net * 100) / 100); });
      lay.questions.forEach(function (q, j) { row.push(r.cevaplar[j] || '-'); });
      rows.push(row);
    });
    var soru = [['Soru', 'Ders', 'Doğru cevap', 'Kazanım', 'Doğru', 'Yanlış', 'Boş', 'Başarı %', 'En çok seçilen yanlış']];
    an.forEach(function (a) { soru.push([a.no, a.ders || '', a.anahtar || 'iptal', a.kazanim, a.d, a.y, a.b, Math.round(a.oran * 1000) / 10, a.cokYanlis]); });
    var sheets = [{ name: 'Öğrenciler', rows: rows, widths: [6, 9, 26, 8, 8, 8, 8, 8] }, { name: 'Soru analizi', rows: soru, widths: [7, 16, 12, 40, 8, 8, 8, 10, 18] }];
    if (kaz.length) { var kr = [['Kazanım', 'Sorular', 'Başarı %']]; kaz.forEach(function (x) { kr.push([x.ad, x.sorular.join(', '), Math.round(x.oran * 1000) / 10]); }); sheets.push({ name: 'Kazanımlar', rows: kr, widths: [50, 14, 10] }); }
    return sheets;
  }
  function raporHTML(s, rs, an, kaz) {
    var c = sinif(s.sinifId), lay = yerlesim(s);
    var ort = rs.reduce(function (a, r) { return a + r.p.puan; }, 0) / rs.length;
    var h = '<div class="rapor"><div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #EC4F86;padding-bottom:6pt;margin-bottom:10pt">' +
      '<div><div style="font-size:18pt;font-weight:800">' + esc(s.ad) + '</div><div>' + esc(V.ayar.okul || '') + (c ? ' • ' + esc(c.ad) : '') + ' • ' + esc(s.tarih || '') + '</div></div>' +
      '<div style="text-align:right">Ortalama: <b>' + ort.toFixed(1) + '</b><br>Okunan form: <b>' + rs.length + (c ? '/' + c.ogrenciler.length : '') + '</b></div></div>';
    h += '<table><tr><th>#</th><th>No</th><th>Ad Soyad</th>' + (lay.hasNames ? lay.sections.map(function (x) { return '<th>' + esc(x.name) + ' (D/Y)</th>'; }).join('') : '') + '<th>D</th><th>Y</th><th>B</th><th>Net</th><th>Puan</th></tr>';
    rs.forEach(function (r, i) {
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(r.no || '') + '</td><td>' + esc(r.ad || '') + '</td>' + (lay.hasNames ? r.p.dersler.map(function (d) { return '<td>' + d.d + '/' + d.y + '</td>'; }).join('') : '') +
        '<td>' + r.p.d + '</td><td>' + r.p.y + '</td><td>' + r.p.b + '</td><td>' + r.p.net + '</td><td><b>' + r.p.puan + '</b></td></tr>';
    });
    h += '</table><div style="page-break-before:always;padding-top:4pt"></div><div style="font-size:14pt;font-weight:800;margin:10pt 0 6pt">Soru analizi</div><table><tr><th>Soru</th><th>Ders</th><th>Cevap</th><th>Kazanım</th><th>D</th><th>Y</th><th>B</th><th>Başarı</th><th>Çok seçilen yanlış</th></tr>';
    an.forEach(function (a) { h += '<tr><td>' + a.no + '</td><td>' + esc(a.ders || '') + '</td><td>' + (a.anahtar || 'iptal') + '</td><td>' + esc(a.kazanim) + '</td><td>' + a.d + '</td><td>' + a.y + '</td><td>' + a.b + '</td><td>%' + Math.round(a.oran * 100) + '</td><td>' + a.cokYanlis + '</td></tr>'; });
    h += '</table>';
    if (kaz.length) { h += '<div style="font-size:14pt;font-weight:800;margin:12pt 0 6pt">Kazanım başarısı</div><table><tr><th>Kazanım</th><th>Sorular</th><th>Başarı</th></tr>'; kaz.forEach(function (x) { h += '<tr><td>' + esc(x.ad) + '</td><td>' + x.sorular.join(', ') + '</td><td>%' + Math.round(x.oran * 100) + '</td></tr>'; }); h += '</table>'; }
    return h + '<div style="margin-top:12pt;color:#888;font-size:9pt">OkuPuan ile hazırlandı • ' + new Date().toLocaleString('tr-TR') + '</div></div>';
  }

  function cevapIzgarasi(s, cevaplar, bayraklar) {
    var lay = yerlesim(s), h = '<div class="izgara">', sonDers = -1;
    lay.questions.forEach(function (q, i) {
      if (lay.hasNames && q.section !== sonDers) { h += '<div class="ders-bas">' + esc(lay.sections[q.section].name) + '</div>'; sonDers = q.section; }
      var c = cevaplar[i] || '', k = (s.anahtar || [])[i] || '', bf = bayraklar && bayraklar[i];
      h += '<div class="soru' + (bf ? ' uyari' : '') + '" data-q="' + i + '"><span class="no">' + (i + 1) + '</span>' + lay.letters.map(function (L) {
        var on = c === L || (c === '*' && bf && bf.coklu && bf.coklu.indexOf(L) >= 0);
        var cls = on ? (c === '*' ? ' yanlis-on' : (k ? (L === k ? ' dogru-on' : ' yanlis-on') : ' on')) : '';
        return '<button class="sec' + cls + (k === L && !on ? ' anahtar' : '') + '" data-l="' + L + '">' + L + '</button>';
      }).join('') + (bf ? '<span class="not">' + esc(bf.yazi) + '</span>' : '') + '</div>';
    });
    return h + '</div>';
  }
  function izgaraBagla(kap, s, cevaplar, bayraklar, degisti) {
    $$('.soru', kap).forEach(function (row) {
      var i = +row.getAttribute('data-q');
      $$('.sec', row).forEach(function (b) {
        b.onclick = function () {
          var L = b.getAttribute('data-l');
          cevaplar[i] = cevaplar[i] === L ? '' : L;
          if (bayraklar) bayraklar[i] = null;
          degisti();
        };
      });
    });
  }
  function ogrenciDuzenle(s, rid) {
    var r = sonuclar(s.id).filter(function (x) { return x.id === rid; })[0];
    if (!r) return;
    var cev = r.cevaplar.slice();
    function goster() {
      var p = puanla(s, cev);
      modal('<div class="satir ara"><h2 style="margin:0">' + esc(r.ad || '(adsız)') + '</h2><span class="rozet">' + p.d + ' D • ' + p.y + ' Y • ' + p.b + ' B • ' + p.puan + ' puan</span></div>' +
        '<div class="soluk" style="margin:6px 0 10px">Yeşil doğru, kırmızı yanlış; yeşil çerçeve doğru cevabı gösterir. Düzeltmek için şıkka dokun.</div>' +
        cevapIzgarasi(s, cev) +
        '<div class="satir" style="margin-top:14px;justify-content:space-between"><button class="btn tehlike" id="sil">Sil</button><div class="satir"><button class="btn ikincil" id="kapat">Vazgeç</button><button class="btn" id="kay">Kaydet</button></div></div>', function (m) {
        izgaraBagla(m, s, cev, null, goster);
        $('#kapat', m).onclick = kapatModal;
        $('#kay', m).onclick = function () { r.cevaplar = cev; kaydet(); kapatModal(); ciz(); bildir('Kaydedildi.'); };
        $('#sil', m).onclick = function () { onayla(r.ad + ' için okunan form silinsin mi?', function () { V.sonuclar[s.id] = sonuclar(s.id).filter(function (x) { return x.id !== rid; }); kaydet(); ciz(); }, 'Sil'); };
      });
    }
    goster();
  }

  // ---------------- TARAMA ----------------
  var kam = { akis: null, zaman: null, son: null, sabit: 0, bekleBos: false, mesgul: false };
  function kameraDurdur() {
    if (kam.zaman) { clearInterval(kam.zaman); kam.zaman = null; }
    if (kam.akis) { kam.akis.getTracks().forEach(function (t) { t.stop(); }); kam.akis = null; }
  }
  function ekTara(e) {
    var s = sinav(mevcut.id);
    if (!s) { anaGit('sinavlar'); return; }
    var lay = yerlesim(s);
    var eksik = lay.total - (s.anahtar || []).filter(Boolean).length;
    var okunan = sonuclar(s.id).length, c = sinif(s.sinifId);
    e.innerHTML = '<div class="satir ara" style="margin-bottom:8px"><h1 style="margin:0">📷 ' + esc(s.ad) + '</h1><span class="rozet">' + okunan + (c ? '/' + c.ogrenciler.length : '') + ' okundu</span></div>' +
      (eksik ? '<div class="kart" style="background:#FFF7E6;border-color:#F8D38A;padding:10px">Cevap anahtarında ' + eksik + ' soru boş. Okuma yapılır ama o sorular puana katılmaz.</div>' : '') +
      '<div class="kamera" id="kamKutu"><video id="vid" playsinline muted autoplay></video><canvas id="ust"></canvas><div class="cerceve"></div><div class="ipucu" id="ipucu">Kamera açılıyor…</div></div>' +
      '<div class="satir" style="margin-top:10px"><button class="btn pembe" id="cek" style="flex:1">Şimdi oku</button><button class="btn ikincil" id="foto">🖼️ Fotoğraftan</button></div>' +
      '<div class="soluk" style="margin-top:10px;font-size:13px">Formu düz bir yere koy, 8 siyah kare de ekranda görünsün. Kareler yeşile dönünce form kendiliğinden okunur. Işık yansımasından kaçın.</div>';
    var vid = $('#vid'), ust = $('#ust'), ipucu = $('#ipucu');
    kam.son = null; kam.sabit = 0; kam.mesgul = false;
    kam.bekleBos = !!mevcut.bekleBos; mevcut.bekleBos = false;
    $('#foto').onclick = function () { $('#dosyaGir').click(); };
    $('#dosyaGir').onchange = function () {
      var f = this.files && this.files[0]; this.value = '';
      if (!f) return;
      ipucu.textContent = 'Fotoğraf okunuyor…';
      var img = new Image();
      img.onload = function () {
        var sc = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
        var cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * sc); cv.height = Math.round(img.naturalHeight * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(img.src);
        oku(s, cv);
      };
      img.onerror = function () { bildir('Fotoğraf açılamadı.'); };
      img.src = URL.createObjectURL(f);
    };
    $('#cek').onclick = function () { if (vid.videoWidth) yakala(true); else $('#dosyaGir').click(); };

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      ipucu.textContent = 'Bu tarayıcı kamerayı açamıyor. “Fotoğraftan” ile çekebilirsin.';
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then(function (st) {
        if (mevcut.ekran !== 'tara') { st.getTracks().forEach(function (t) { t.stop(); }); return; }
        kam.akis = st; vid.srcObject = st;
        var p = vid.play(); if (p && p.catch) p.catch(function () {});
        ipucu.textContent = kam.bekleBos ? 'Okunan formu kaldır, sıradakini koy.' : 'Formu çerçeveye yerleştir.';
        kam.zaman = setInterval(dongu, 280);
      })
      .catch(function (err) {
        ipucu.textContent = 'Kameraya izin verilmedi ya da açılamadı. “Fotoğraftan” ile çekebilirsin.';
      });

    var kucuk = document.createElement('canvas');
    function dongu() {
      if (kam.mesgul || !vid.videoWidth) return;
      var W = vid.videoWidth, H = vid.videoHeight, sc = Math.min(1, 720 / Math.max(W, H));
      kucuk.width = Math.round(W * sc); kucuk.height = Math.round(H * sc);
      var cx = kucuk.getContext('2d', { willReadFrequently: true });
      cx.drawImage(vid, 0, 0, kucuk.width, kucuk.height);
      var im = cx.getImageData(0, 0, kucuk.width, kucuk.height);
      var det = OMR.detectMarkers({ width: im.width, height: im.height, data: im.data }, { markers: lay.markers }, { maxDim: 720 });
      kareCiz(det, kucuk.width, kucuk.height);
      if (!det.ok) {
        kam.son = null; kam.sabit = 0;
        if (kam.bekleBos) { kam.bekleBos = false; }
        ipucu.textContent = 'Formun tamamı görünsün (8 siyah kare).';
        return;
      }
      if (kam.bekleBos) { ipucu.textContent = 'Okunan formu kaldır, sıradakini koy.'; return; }
      var hareket = 1e9;
      if (kam.son) hareket = ['TL', 'TR', 'BR', 'BL'].reduce(function (a, k) { return Math.max(a, Math.hypot(det.corners[k].x - kam.son[k].x, det.corners[k].y - kam.son[k].y)); }, 0) / Math.max(kucuk.width, kucuk.height);
      kam.son = det.corners;
      if (hareket < 0.012) kam.sabit++; else kam.sabit = 0;
      ipucu.textContent = kam.sabit >= 1 ? 'Kıpırdatma…' : 'Form bulundu, telefonu sabit tut.';
      if (kam.sabit >= 2) yakala(false);
    }
    function kareCiz(det, w, h) {
      var r = $('#kamKutu').getBoundingClientRect();
      ust.width = r.width * devicePixelRatio; ust.height = r.height * devicePixelRatio;
      var g = ust.getContext('2d'); g.clearRect(0, 0, ust.width, ust.height);
      if (!det.ok) return;
      // object-fit: cover eşlemesi
      var s2 = Math.max(ust.width / w, ust.height / h), ox = (ust.width - w * s2) / 2, oy = (ust.height - h * s2) / 2;
      var pts = det.corners, kenar = det.found || {};
      g.strokeStyle = '#2EE38A'; g.lineWidth = 4 * devicePixelRatio; g.beginPath();
      ['TL', 'TR', 'BR', 'BL'].forEach(function (k, i) { var x = pts[k].x * s2 + ox, y = pts[k].y * s2 + oy; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      g.closePath(); g.stroke();
      g.fillStyle = '#2EE38A';
      Object.keys(pts).concat(Object.keys(kenar)).forEach(function (k) {
        var p = pts[k] || kenar[k];
        g.beginPath(); g.arc(p.x * s2 + ox, p.y * s2 + oy, 9 * devicePixelRatio, 0, 7); g.fill();
      });
    }
    function yakala(elle) {
      if (kam.mesgul) return;
      kam.mesgul = true;
      var cv = document.createElement('canvas'); cv.width = vid.videoWidth; cv.height = vid.videoHeight;
      cv.getContext('2d').drawImage(vid, 0, 0);
      ipucu.innerHTML = '<span class="yukleniyor"></span> Okunuyor…';
      setTimeout(function () {
        var ok = oku(s, cv, elle);
        if (!ok) { kam.mesgul = false; kam.sabit = 0; }
      }, 30);
    }
  }

  function oku(s, cv, elle) {
    var lay = yerlesim(s);
    var cx = cv.getContext('2d', { willReadFrequently: true });
    var im = cx.getImageData(0, 0, cv.width, cv.height);
    var img = { width: im.width, height: im.height, data: im.data };
    var r;
    try { r = OMR.readSheet(img, lay); } catch (err) { r = { ok: false, reason: 'Okuma hatası' }; }
    if (!r.ok) {
      var ip = $('#ipucu');
      if (ip) ip.textContent = (r.reason || 'Okunamadı') + '. Formun tamamı görünsün, ışık yeterli olsun.';
      if (elle !== false) bildir((r.reason || 'Okunamadı') + '. Tekrar dene.');
      return false;
    }
    // kuşbakışı önizleme
    var px = 2.6, rect = OMR.rectify(img, r.mapper, lay.pageW, lay.pageH, px);
    var pc = document.createElement('canvas'); pc.width = rect.width; pc.height = rect.height;
    var pcx = pc.getContext('2d'); pcx.putImageData(new ImageData(rect.data, rect.width, rect.height), 0, 0);
    var cevaplar = [], bayraklar = [];
    r.answers.forEach(function (a, i) {
      if (a.choice.length === 1) cevaplar[i] = lay.letters[a.choice[0]];
      else if (a.choice.length > 1) cevaplar[i] = '*';
      else cevaplar[i] = '';
      if (a.flag === 'çift') bayraklar[i] = { yazi: 'iki şık?', coklu: a.choice.map(function (k) { return lay.letters[k]; }) };
      else if (a.flag === 'soluk') bayraklar[i] = { yazi: 'soluk ' + lay.letters[a.hint] + '?' };
      else if (a.flag === 'silinti') bayraklar[i] = { yazi: 'silinti?' };
      else bayraklar[i] = null;
    });
    // daireleri önizlemeye çiz
    r.positions.forEach(function (ps, i) {
      ps.forEach(function (p, k) {
        var sec = cevaplar[i] === lay.letters[k] || (cevaplar[i] === '*' && r.answers[i].choice.indexOf(k) >= 0);
        if (!sec && !bayraklar[i]) return;
        pcx.beginPath(); pcx.arc(p.x * px, p.y * px, lay.r * px * 1.25, 0, 7);
        pcx.lineWidth = 2.2; pcx.strokeStyle = sec ? (bayraklar[i] ? '#F5A623' : '#18B865') : '#F5A62399'; pcx.stroke();
      });
    });
    var onizleme = pc.toDataURL('image/jpeg', 0.82);
    kameraDurdur();
    git('kontrol', { id: s.id, cevaplar: cevaplar, bayraklar: bayraklar, numara: r.number ? r.number.value : '', numaraBayrak: r.number ? r.number.flag : null, onizleme: onizleme, ogrNo: null }, true);
    return true;
  }

  function ekKontrol(e) {
    var s = sinav(mevcut.id); if (!s) { anaGit('sinavlar'); return; }
    var c = sinif(s.sinifId), lay = yerlesim(s), m = mevcut;
    var liste = c ? c.ogrenciler : [];
    var okunanNo = sonuclar(s.id).map(function (r) { return String(r.no); });
    if (m.ogrNo == null) {
      var bul = liste.filter(function (o) { return String(o.no) === String(m.numara).replace(/^0+(?=\d)/, '') || String(o.no) === String(m.numara); })[0];
      m.ogrNo = bul ? String(bul.no) : '';
    }
    var secili = liste.filter(function (o) { return String(o.no) === m.ogrNo; })[0];
    var p = puanla(s, m.cevaplar);
    var uyariSay = m.bayraklar.filter(Boolean).length;
    var h = '<div class="satir ara"><h1 style="margin:0">Kontrol et</h1><span class="rozet ' + (uyariSay ? 'sari' : 'yesil') + '">' + (uyariSay ? uyariSay + ' soruya bak' : 'Sorunsuz okundu') + '</span></div>';
    h += '<div class="kart" style="margin-top:10px"><label class="alan" style="margin-top:0">Öğrenci <span class="soluk">(formdan okunan no: ' + esc(m.numara || '—') + (m.numaraBayrak ? ', ' + esc(m.numaraBayrak) : '') + ')</span></label>';
    if (liste.length) {
      h += '<select class="g" id="ogr"><option value="">— Öğrenci seç —</option>' + liste.map(function (o) {
        return '<option value="' + esc(o.no) + '"' + (String(o.no) === m.ogrNo ? ' selected' : '') + '>' + esc(o.no) + ' • ' + esc(o.ad) + (okunanNo.indexOf(String(o.no)) >= 0 ? ' (okundu)' : '') + '</option>';
      }).join('') + '</select>';
      if (!secili && m.numara) h += '<div style="color:#B07400;font-size:14px;margin-top:6px">' + esc(m.numara) + ' numaralı öğrenci listede yok. Listeden seç.</div>';
      if (secili && okunanNo.indexOf(String(secili.no)) >= 0) h += '<div style="color:#B07400;font-size:14px;margin-top:6px">Bu öğrencinin formu daha önce okunmuş. Kaydedersen eskisinin yerine geçer.</div>';
    } else {
      h += '<input class="g" id="ogrAd" placeholder="Öğrencinin adı (sınıf listesi eklersen numaradan bulunur)" value="' + esc(m.serbestAd || '') + '">';
    }
    h += '<div class="satir" style="margin-top:10px;gap:6px"><span class="rozet yesil">' + p.d + ' doğru</span><span class="rozet kirmizi">' + p.y + ' yanlış</span><span class="rozet">' + p.b + ' boş</span><span class="rozet">Net ' + p.net + '</span><span class="rozet">' + p.puan + ' puan</span></div></div>';
    h += '<div class="satir" style="margin-bottom:10px"><button class="btn yesil" id="kaydet" style="flex:1">✓ Kaydet ve sıradaki</button><button class="btn ikincil" id="tekrar">Tekrar çek</button></div>';
    h += '<div class="soluk" style="margin-bottom:6px">Sarı satırlara bak; yanlış okunan şıkkı dokunarak düzelt.</div>';
    h += '<div id="izg">' + cevapIzgarasi(s, m.cevaplar, m.bayraklar) + '</div>';
    h += '<h2>Formun okunan hali</h2><img class="onizleme" src="' + m.onizleme + '" alt="Okunan form"><div class="soluk" style="font-size:13px;margin-top:4px">Yeşil halka: okunan işaret. Turuncu: emin olunamayan.</div>';
    e.innerHTML = h;
    izgaraBagla($('#izg'), s, m.cevaplar, m.bayraklar, function () { ciz(); });
    if ($('#ogr')) $('#ogr').onchange = function () { m.ogrNo = this.value; ciz(); };
    if ($('#ogrAd')) $('#ogrAd').oninput = function () { m.serbestAd = this.value; };
    $('#tekrar').onclick = function () { git('tara', { id: s.id }, true); };
    $('#kaydet').onclick = function () {
      var no = '', ad = '';
      if (liste.length) {
        var o = liste.filter(function (x) { return String(x.no) === m.ogrNo; })[0];
        if (!o) { bildir('Önce öğrenciyi seç.'); return; }
        no = String(o.no); ad = o.ad;
      } else { ad = (m.serbestAd || '').trim() || ('Öğrenci ' + (sonuclar(s.id).length + 1)); no = m.numara || ''; }
      var arr = sonuclar(s.id);
      var eski = no ? arr.filter(function (x) { return String(x.no) === no; })[0] : null;
      var kayit = { id: eski ? eski.id : id(), no: no, ad: ad, cevaplar: m.cevaplar.slice(), okunma: Date.now() };
      if (eski) arr[arr.indexOf(eski)] = kayit; else arr.push(kayit);
      kaydet();
      bildir(ad + ': ' + p.puan + ' puan kaydedildi.');
      git('tara', { id: s.id, bekleBos: true }, true);
    };
  }

  // ---------------- SINIFLAR ----------------
  function ekSiniflar(e) {
    var h = '<div class="satir ara"><h1>Sınıflar</h1><button class="btn" id="yeni">+ Sınıf ekle</button></div>';
    if (!V.siniflar.length) h += '<div class="bos"><div class="b">👧👦</div>Sınıf listesi ekle.<br>Formdaki öğrenci numarasından isim otomatik bulunur.</div>';
    V.siniflar.forEach(function (c) { h += '<div class="kart tik" data-id="' + c.id + '"><div class="satir ara"><h3>' + esc(c.ad) + '</h3><span class="rozet">' + c.ogrenciler.length + ' öğrenci</span></div></div>'; });
    e.innerHTML = h;
    $('#yeni').onclick = function () { git('sinif', { id: null }); };
    $$('.kart.tik', e).forEach(function (k) { k.onclick = function () { git('sinif', { id: k.getAttribute('data-id') }); }; });
  }
  function listeCoz(t) {
    var out = [], gor = {};
    String(t || '').split(/\r?\n/).forEach(function (l) {
      l = l.replace(/\t|;|,/g, ' ').replace(/\s+/g, ' ').trim();
      if (!l) return;
      var m = l.match(/^(\d+)\s+(\d+)\s+(.+)$/) || l.match(/^(\d+)\s+(.+)$/);
      if (!m) return;
      var no, ad;
      if (m.length === 4) { no = m[2]; ad = m[3]; } else { no = m[1]; ad = m[2]; }
      if (/^\d+$/.test(ad)) return;
      if (gor[no]) return; gor[no] = 1;
      out.push({ no: no, ad: ad });
    });
    return out;
  }
  function ekSinif(e) {
    var c = mevcut.id ? sinif(mevcut.id) : null;
    var metin = c ? c.ogrenciler.map(function (o) { return o.no + ' ' + o.ad; }).join('\n') : '';
    e.innerHTML = '<h1>' + (c ? esc(c.ad) : 'Yeni sınıf') + '</h1><div class="kart">' +
      '<label class="alan">Sınıf adı</label><input class="g" id="ad" placeholder="Örn. 4/D" value="' + esc(c ? c.ad : '') + '">' +
      '<label class="alan">Öğrenciler <span class="soluk">(her satıra: numara ad soyad)</span></label>' +
      '<textarea class="g" id="liste" style="min-height:260px" placeholder="26 Arif Yılmaz\n109 Ayşe Demir\n…">' + esc(metin) + '</textarea>' +
      '<div class="soluk" style="font-size:13px;margin-top:6px">e-Okul ya da Excel listesini kopyalayıp buraya yapıştırabilirsin. Başta sıra numarası varsa ikinci sayı okul numarası sayılır.</div>' +
      '<div id="say" class="soluk" style="margin-top:8px"></div>' +
      '<div class="satir" style="margin-top:12px;justify-content:space-between">' + (c ? '<button class="btn tehlike" id="sil">Sınıfı sil</button>' : '<span></span>') + '<button class="btn" id="kaydet">Kaydet</button></div></div>';
    function say() { $('#say').textContent = listeCoz($('#liste').value).length + ' öğrenci tanındı.'; }
    $('#liste').oninput = say; say();
    $('#kaydet').onclick = function () {
      var ad = $('#ad').value.trim(); if (!ad) { bildir('Sınıfa bir ad ver.'); return; }
      var ogr = listeCoz($('#liste').value);
      if (c) { c.ad = ad; c.ogrenciler = ogr; } else V.siniflar.push({ id: id(), ad: ad, ogrenciler: ogr });
      kaydet(); bildir('Kaydedildi: ' + ogr.length + ' öğrenci.'); geri();
    };
    if (c) $('#sil').onclick = function () { onayla(c.ad + ' sınıfı silinsin mi? (Sınavlar ve sonuçlar kalır.)', function () { V.siniflar = V.siniflar.filter(function (x) { return x.id !== c.id; }); kaydet(); geri(); }, 'Sil'); };
  }

  // ---------------- AYARLAR ----------------
  function ekAyarlar(e) {
    var boyut = 0; try { boyut = (localStorage.getItem(ANAHTAR) || '').length; } catch (x) {}
    e.innerHTML = '<h1>Ayarlar</h1><div class="kart">' +
      '<label class="alan" style="margin-top:0">Okul adı</label><input class="g" id="okul" value="' + esc(V.ayar.okul || '') + '" placeholder="Örn. Kurtuluş İlkokulu">' +
      '<label class="alan">Öğretmen adı</label><input class="g" id="ogrt" value="' + esc(V.ayar.ogretmen || '') + '" placeholder="Formun üstünde görünür">' +
      '<button class="btn tam" id="kaydet" style="margin-top:14px">Kaydet</button></div>' +
      '<div class="kart"><b>Veriler nerede?</b><div class="soluk" style="margin-top:6px">Sınavlar, öğrenci listeleri ve sonuçlar yalnız bu telefonun tarayıcısında saklanır; hiçbir yere gönderilmez. Tarayıcı verilerini silersen bunlar da silinir, sonuçları Excel\'e aktararak saklayabilirsin. (' + Math.round(boyut / 1024) + ' KB kullanılıyor)</div></div>' +
      '<div class="kart"><b>İyi okuma için</b><ul class="soluk" style="margin:6px 0 0 18px;padding:0;line-height:1.6"><li>Formu renkli yazdır; pembe daireler okumayı kolaylaştırır.</li><li>Öğrenciler kurşun kalemle daireyi tam doldursun.</li><li>Formu düz, iyi ışıklı bir yere koy; gölge ve parlama olmasın.</li><li>Sarı işaretli soruları kaydetmeden önce mutlaka kontrol et.</li></ul></div>' +
      '<div class="soluk" style="text-align:center;font-size:12px">OkuPuan sürüm 1.0</div>';
    $('#kaydet').onclick = function () { V.ayar.okul = $('#okul').value.trim(); V.ayar.ogretmen = $('#ogrt').value.trim(); kaydet(); bildir('Kaydedildi.'); ciz(); };
  }

  // ---------------- başlat ----------------
  yukle();
  $('#geriBtn').onclick = geri;
  $$('#altMenu button').forEach(function (b) { b.onclick = function () { anaGit(b.getAttribute('data-git')); }; });
  document.addEventListener('visibilitychange', function () { if (document.hidden) kameraDurdur(); else if (mevcut.ekran === 'tara') ciz(); });
  ciz();
})();
