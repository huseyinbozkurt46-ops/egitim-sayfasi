/* OkuPuan - optik okuma çekirdeği (saf JavaScript, kütüphanesiz).
   img = { width, height, data: RGBA dizisi } */
(function (root) {
  'use strict';

  // ---------- küçük yardımcılar ----------
  function solve(A, b) { // Gauss eliminasyonu
    var n = b.length, i, j, k;
    for (i = 0; i < n; i++) {
      var p = i, mx = Math.abs(A[i][i]);
      for (k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > mx) { mx = Math.abs(A[k][i]); p = k; }
      if (mx < 1e-12) return null;
      var t = A[i]; A[i] = A[p]; A[p] = t; var tb = b[i]; b[i] = b[p]; b[p] = tb;
      for (k = i + 1; k < n; k++) {
        var f = A[k][i] / A[i][i];
        for (j = i; j < n; j++) A[k][j] -= f * A[i][j];
        b[k] -= f * b[i];
      }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) {
      var s = b[i];
      for (j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = s / A[i][i];
    }
    return x;
  }
  // src -> dst 4 nokta homografisi
  function homography(src, dst) {
    var A = [], b = [];
    for (var i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var h = solve(A, b);
    if (!h) return null;
    h.push(1);
    return h;
  }
  function applyH(h, x, y) {
    var w = h[6] * x + h[7] * y + h[8];
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  }
  function shoelace(q) {
    var s = 0;
    for (var i = 0; i < q.length; i++) { var a = q[i], c = q[(i + 1) % q.length]; s += a.x * c.y - c.x * a.y; }
    return s / 2;
  }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function hull(pts) {
    var p = pts.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    if (p.length < 3) return p;
    function cr(o, a, b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); }
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }

  // ---------- 1) gri ölçek + küçültme ----------
  function toGraySmall(img, maxDim) {
    var s = Math.max(1, Math.max(img.width, img.height) / maxDim);
    var W = Math.max(1, Math.floor(img.width / s)), H = Math.max(1, Math.floor(img.height / s));
    var g = new Float32Array(W * H), d = img.data, iw = img.width;
    var step = Math.max(1, Math.floor(s / 2));
    for (var y = 0; y < H; y++) {
      var y0 = Math.floor(y * s), y1 = Math.min(img.height, Math.floor((y + 1) * s));
      for (var x = 0; x < W; x++) {
        var x0 = Math.floor(x * s), x1 = Math.min(iw, Math.floor((x + 1) * s));
        var sum = 0, n = 0;
        for (var yy = y0; yy < y1; yy += step) for (var xx = x0; xx < x1; xx += step) {
          var i = (yy * iw + xx) * 4; sum += d[i] + d[i + 1] + d[i + 2]; n++;
        }
        g[y * W + x] = n ? sum / (3 * n) : 255;
      }
    }
    return { g: g, W: W, H: H, s: s };
  }

  // ---------- 2) koyu bileşenler ----------
  function components(G) {
    var W = G.W, H = G.H, g = G.g;
    var I = new Float64Array((W + 1) * (H + 1));
    for (var y = 0; y < H; y++) {
      var row = 0;
      for (var x = 0; x < W; x++) { row += g[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; }
    }
    var r = Math.max(8, Math.round(Math.max(W, H) / 14));
    var bin = new Uint8Array(W * H);
    for (y = 0; y < H; y++) {
      var ya = Math.max(0, y - r), yb = Math.min(H, y + r + 1);
      for (x = 0; x < W; x++) {
        var xa = Math.max(0, x - r), xb = Math.min(W, x + r + 1);
        var sum = I[yb * (W + 1) + xb] - I[ya * (W + 1) + xb] - I[yb * (W + 1) + xa] + I[ya * (W + 1) + xa];
        var mean = sum / ((yb - ya) * (xb - xa));
        var v = g[y * W + x];
        if (v < mean * 0.7 && v < 170) bin[y * W + x] = 1;
      }
    }
    var lab = new Int32Array(W * H), stack = new Int32Array(W * H), comps = [];
    var maxArea = W * H * 0.04;
    for (var p = 0; p < W * H; p++) {
      if (!bin[p] || lab[p]) continue;
      var id = comps.length + 1, sp = 0;
      stack[sp++] = p; lab[p] = id;
      var n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, minx = W, maxx = 0, miny = H, maxy = 0;
      while (sp) {
        var q = stack[--sp], qx = q % W, qy = (q - qx) / W;
        n++; sx += qx; sy += qy; sxx += qx * qx; syy += qy * qy; sxy += qx * qy;
        if (qx < minx) minx = qx; if (qx > maxx) maxx = qx; if (qy < miny) miny = qy; if (qy > maxy) maxy = qy;
        if (qx > 0 && bin[q - 1] && !lab[q - 1]) { lab[q - 1] = id; stack[sp++] = q - 1; }
        if (qx < W - 1 && bin[q + 1] && !lab[q + 1]) { lab[q + 1] = id; stack[sp++] = q + 1; }
        if (qy > 0 && bin[q - W] && !lab[q - W]) { lab[q - W] = id; stack[sp++] = q - W; }
        if (qy < H - 1 && bin[q + W] && !lab[q + W]) { lab[q + W] = id; stack[sp++] = q + W; }
      }
      comps.push({ n: n });
      if (n < 20 || n > maxArea) continue;
      if (minx === 0 || miny === 0 || maxx === W - 1 || maxy === H - 1) continue;
      var mx = sx / n, my = sy / n;
      var cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my;
      var tr = cxx + cyy, det = cxx * cyy - cxy * cxy;
      if (det <= 0) continue;
      var disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
      var l1 = tr / 2 + disc, l2 = tr / 2 - disc;
      if (l2 <= 0) continue;
      var solid = n / (12 * Math.sqrt(det));
      var elong = Math.sqrt(l1 / l2);
      if (solid < 0.82 || solid > 1.2 || elong > 2.6) continue;
      comps[comps.length - 1] = { n: n, x: mx, y: my, elong: elong, solid: solid, cand: true };
    }
    return comps.filter(function (c) { return c.cand; });
  }

  // ---------- 3) işaretleri bul ----------
  function bestQuad(h) {
    if (h.length < 4) return null;
    if (h.length === 4) return h;
    var best = null, ba = -1, n = h.length;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) for (var c = b + 1; c < n; c++) for (var d = c + 1; d < n; d++) {
      var q = [h[a], h[b], h[c], h[d]], ar = Math.abs(shoelace(q));
      if (ar > ba) { ba = ar; best = q; }
    }
    return best;
  }

  function detectMarkers(img, tpl, opts) {
    opts = opts || {};
    var G = toGraySmall(img, opts.maxDim || 1000);
    var cands = components(G);
    var res = { ok: false, cands: cands.length, s: G.s };
    if (cands.length < 4) return res;
    var M = tpl.markers, cornerNames = ['TL', 'TR', 'BR', 'BL'];
    var mids = Object.keys(M).filter(function (k) { return cornerNames.indexOf(k) < 0; });
    var pageCorners = cornerNames.map(function (k) { return [M[k].x, M[k].y]; });
    var cornerArea = M.TL.w * M.TL.h;
    var pageRatio = (M.TR.x - M.TL.x) / (M.BL.y - M.TL.y);
    var imgArea = G.W * G.H;

    var sorted = cands.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 80);
    var seen = {}, best = null, evals = 0;

    function evalQuad(q) {
      if (shoelace(q) < 0) q = q.slice().reverse();
      var qa = Math.abs(shoelace(q));
      if (qa < imgArea * 0.06) return null;
      var mean = (q[0].n + q[1].n + q[2].n + q[3].n) / 4;
      var mn = Math.min(q[0].n, q[1].n, q[2].n, q[3].n), mxn = Math.max(q[0].n, q[1].n, q[2].n, q[3].n);
      if (mxn > mn * 3) return null;
      var out = null;
      for (var k = 0; k < 4; k++) {
        var TL = q[k], TR = q[(k + 1) % 4], BR = q[(k + 2) % 4], BL = q[(k + 3) % 4];
        var ratio = (dist(TL, TR) + dist(BL, BR)) / (dist(TL, BL) + dist(TR, BR));
        var rr = ratio / pageRatio;
        if (rr < 0.62 || rr > 1.6) continue;
        var Hm = homography(pageCorners, [[TL.x, TL.y], [TR.x, TR.y], [BR.x, BR.y], [BL.x, BL.y]]);
        if (!Hm) continue;
        var mSize = Math.sqrt(mean);
        var score = 4, found = {}, used = [TL, TR, BR, BL], resid = 0;
        var hc = { TL: TL, TR: TR, BR: BR, BL: BL };
        mids.forEach(function (name) {
          var m = M[name], pr = applyH(Hm, m.x, m.y), bestC = null, bd = 1e9;
          cands.forEach(function (c) {
            if (used.indexOf(c) >= 0) return;
            var dd = Math.hypot(c.x - pr[0], c.y - pr[1]);
            if (dd < bd) { bd = dd; bestC = c; }
          });
          if (!bestC || bd > mSize * 1.0) return;
          // en yakın iki köşenin alanına göre (perspektif dengelenir)
          var near = cornerNames.slice().sort(function (a, b) {
            return Math.hypot(M[a].x - m.x, M[a].y - m.y) - Math.hypot(M[b].x - m.x, M[b].y - m.y);
          });
          var localRef = (hc[near[0]].n + hc[near[1]].n) / 2;
          var expRatio = (m.w * m.h) / cornerArea, gotRatio = bestC.n / localRef;
          if (gotRatio < expRatio * 0.6 || gotRatio > expRatio * 1.6) return;
          score += 1; used.push(bestC); resid += bd / mSize;
          found[name] = { x: bestC.x, y: bestC.y, n: bestC.n };
        });
        // yön işareti ayırt etmiyorsa: üstü görüntüde yukarıda olanı tercih et
        score += ((TL.y + TR.y) < (BL.y + BR.y)) ? 0.25 : 0;
        var nf = Object.keys(found).length;
        var c = { score: score, nf: nf, resid: nf ? resid / nf : 1, area: qa, corners: hc, found: found, mSize: mSize };
        if (!out || c.score > out.score) out = c;
      }
      return out;
    }

    function consider(c) {
      var need = Math.min(mids.length, opts.minMids != null ? opts.minMids : 3);
      if (!c || c.nf < need) return;
      // önce bulunan kenar işareti sayısı; sonra tutarlılık (kenar işaretleri tahmine yakın) ve büyüklük
      c.rank = c.nf * 10 - c.resid * 2 + Math.log(c.area);
      if (!best || c.rank > best.rank) best = c;
    }

    function search(grp, depth) {
      if (grp.length < 4 || evals > 400) return;
      var key = grp.map(function (c) { return sorted.indexOf(c); }).sort(function (a, b) { return a - b; }).join(',');
      if (seen[key]) return; seen[key] = 1; evals++;
      var q = bestQuad(hull(grp));
      if (!q) return;
      var c = evalQuad(q);
      consider(c);
      if (depth >= ((c && c.nf >= mids.length) ? 1 : 3)) return;
      // bir köşe yanlış (arka plan lekesi) olabilir: her köşeyi çıkarıp yeniden dene
      q.forEach(function (v) { search(grp.filter(function (g) { return g !== v; }), depth + 1); });
    }

    sorted.forEach(function (ref) {
      if (ref.elong > 1.6) return;
      var grp = sorted.filter(function (c) { return c.elong <= 1.6 && c.n >= ref.n * 0.45 && c.n <= ref.n * 2.2; });
      search(grp, 0);
    });
    if (!best) return res;
    var s = G.s;
    function up(p) { return { x: (p.x + 0.5) * s - 0.5, y: (p.y + 0.5) * s - 0.5 }; }
    res.ok = true;
    res.score = best.score;
    res.midCount = best.nf;
    res.corners = {}; res.found = {};
    Object.keys(best.corners).forEach(function (k) { res.corners[k] = up(best.corners[k]); });
    Object.keys(best.found).forEach(function (k) { res.found[k] = up(best.found[k]); });
    res.markerPx = best.mSize * s;
    return res;
  }

  // ---------- 4) sayfa(mm) -> görüntü(px) eşlemesi ----------
  function buildMapper(tpl, det) {
    var M = tpl.markers, names = ['TL', 'TR', 'BR', 'BL'];
    var H = homography(names.map(function (k) { return [M[k].x, M[k].y]; }),
      names.map(function (k) { return [det.corners[k].x, det.corners[k].y]; }));
    var x0 = M.TL.x, x1 = M.TR.x, y0 = M.TL.y, y1 = M.BL.y;
    // Kenar ortası işaretlerinden sapmalar (Coons yaması ile içeri yayılır)
    var edges = { top: null, bottom: null, left: null, right: null };
    Object.keys(det.found || {}).forEach(function (k) {
      var m = M[k], p = applyH(H, m.x, m.y);
      var r = { dx: det.found[k].x - p[0], dy: det.found[k].y - p[1] };
      var u = (m.x - x0) / (x1 - x0), v = (m.y - y0) / (y1 - y0);
      if (Math.abs(v) < 0.05) edges.top = { t: u, r: r };
      else if (Math.abs(v - 1) < 0.05) edges.bottom = { t: u, r: r };
      else if (Math.abs(u) < 0.05) edges.left = { t: v, r: r };
      else if (Math.abs(u - 1) < 0.05) edges.right = { t: v, r: r };
    });
    function edgeVal(e, t, key) {
      if (!e) return 0;
      if (t <= 0 || t >= 1) return 0;
      return e.r[key] * t * (1 - t) / (e.t * (1 - e.t));
    }
    var any = edges.top || edges.bottom || edges.left || edges.right;
    return function (x, y) {
      var p = applyH(H, x, y);
      if (!any) return p;
      var u = (x - x0) / (x1 - x0), v = (y - y0) / (y1 - y0);
      var uc = Math.max(0, Math.min(1, u)), vc = Math.max(0, Math.min(1, v));
      var dx = (1 - vc) * edgeVal(edges.top, uc, 'dx') + vc * edgeVal(edges.bottom, uc, 'dx') +
        (1 - uc) * edgeVal(edges.left, vc, 'dx') + uc * edgeVal(edges.right, vc, 'dx');
      var dy = (1 - vc) * edgeVal(edges.top, uc, 'dy') + vc * edgeVal(edges.bottom, uc, 'dy') +
        (1 - uc) * edgeVal(edges.left, vc, 'dy') + uc * edgeVal(edges.right, vc, 'dy');
      return [p[0] + dx, p[1] + dy];
    };
  }

  // ---------- 5) örnekleme ----------
  function makeSampler(img) {
    var d = img.data, W = img.width, H = img.height;
    return function (ch, x, y) { // ch: 0=R 1=G 2=B 3=ortalama
      if (x < 0) x = 0; if (y < 0) y = 0; if (x > W - 1.001) x = W - 1.001; if (y > H - 1.001) y = H - 1.001;
      var x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * W + x0) * 4, j = i + W * 4;
      if (ch === 3) {
        var a = (d[i] + d[i + 1] + d[i + 2]), b = (d[i + 4] + d[i + 5] + d[i + 6]), c = (d[j] + d[j + 1] + d[j + 2]), e = (d[j + 4] + d[j + 5] + d[j + 6]);
        return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy) / 3;
      }
      return (d[i + ch] * (1 - fx) + d[i + 4 + ch] * fx) * (1 - fy) + (d[j + ch] * (1 - fx) + d[j + 4 + ch] * fx) * fy;
    };
  }
  var RING = [], INNER = [];
  (function () {
    for (var i = 0; i < 28; i++) { var a = 2 * Math.PI * i / 28; RING.push([Math.cos(a), Math.sin(a)]); }
    INNER.push([0, 0]);
    [[0.2, 8], [0.38, 12], [0.55, 16]].forEach(function (rr) {
      for (var k = 0; k < rr[1]; k++) { var a = 2 * Math.PI * (k + 0.5 * (rr[1] % 2)) / rr[1]; INNER.push([rr[0] * Math.cos(a), rr[0] * Math.sin(a)]); }
    });
  })();

  function percentile(arr, p) {
    var a = arr.slice().sort(function (x, y) { return x - y; });
    return a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))];
  }

  /* Bubble grubu: [{x,y}] mm, r mm. Geri dönüş: her baloncuk için doluluk 0..1
     opts.fillCh: doluluk kanalı (0=R), opts.ringCh: hizalama kanalı (1=G) */
  function prepBubbles(mapper, pts) {
    return pts.map(function (p) {
      var c = mapper(p.x, p.y), cx1 = mapper(p.x + 1, p.y), cy1 = mapper(p.x, p.y + 1);
      return { x: c[0], y: c[1], jx: [cx1[0] - c[0], cx1[1] - c[1]], jy: [cy1[0] - c[0], cy1[1] - c[1]] };
    });
  }
  function ringScore(S, b, u, v, r, ch) {
    var ring = 0, out = 0, n = RING.length;
    for (var i = 0; i < n; i++) {
      var cx = RING[i][0], cy = RING[i][1];
      var mx = u + cx * r, my = v + cy * r;
      ring += S(ch, b.x + b.jx[0] * mx + b.jy[0] * my, b.y + b.jx[1] * mx + b.jy[1] * my);
      var ox = u + cx * r * 1.32, oy = v + cy * r * 1.32;
      out += S(ch, b.x + b.jx[0] * ox + b.jy[0] * oy, b.y + b.jx[1] * ox + b.jy[1] * oy);
    }
    return (out - ring) / n;
  }
  function alignGroup(S, bs, r, ch, u0, v0, range, step) {
    var best = -1e9, bu = u0, bv = v0;
    for (var u = u0 - range; u <= u0 + range + 1e-9; u += step) {
      for (var v = v0 - range; v <= v0 + range + 1e-9; v += step) {
        var sc = 0;
        for (var i = 0; i < bs.length; i++) sc += ringScore(S, bs[i], u, v, r, ch);
        if (sc > best) { best = sc; bu = u; bv = v; }
      }
    }
    return { u: bu, v: bv, score: best / bs.length };
  }
  function fillValues(S, bs, r, u, v, fillCh) {
    var whites = [];
    var means = bs.map(function (b) {
      var s = 0;
      for (var i = 0; i < INNER.length; i++) {
        var mx = u + INNER[i][0] * r, my = v + INNER[i][1] * r;
        s += S(fillCh, b.x + b.jx[0] * mx + b.jy[0] * my, b.y + b.jx[1] * mx + b.jy[1] * my);
      }
      for (var k = 0; k < RING.length; k += 2) {
        var ox = u + RING[k][0] * r * 1.32, oy = v + RING[k][1] * r * 1.32;
        whites.push(S(fillCh, b.x + b.jx[0] * ox + b.jy[0] * oy, b.y + b.jx[1] * ox + b.jy[1] * oy));
      }
      return s / INNER.length;
    });
    var white = Math.max(40, percentile(whites, 0.8));
    return means.map(function (m) { return Math.max(0, Math.min(1, 1 - m / white)); });
  }

  function fillValuesLocal(S, bs, r, u, v, fillCh, ringCh) {
    var whites = [], means = [];
    bs.forEach(function (b) {
      var al = alignGroup(S, [b], r, ringCh, u, v, 0.45, 0.15);
      var bu = al.u, bv = al.v, s = 0;
      for (var i = 0; i < INNER.length; i++) {
        var mx = bu + INNER[i][0] * r, my = bv + INNER[i][1] * r;
        s += S(fillCh, b.x + b.jx[0] * mx + b.jy[0] * my, b.y + b.jx[1] * mx + b.jy[1] * my);
      }
      for (var k = 0; k < RING.length; k += 2) {
        var ox = bu + RING[k][0] * r * 1.32, oy = bv + RING[k][1] * r * 1.32;
        whites.push(S(fillCh, b.x + b.jx[0] * ox + b.jy[0] * oy, b.y + b.jx[1] * ox + b.jy[1] * oy));
      }
      means.push(s / INNER.length);
    });
    var white = Math.max(40, percentile(whites, 0.8));
    return means.map(function (m) { return Math.max(0, Math.min(1, 1 - m / white)); });
  }

  /* Bir satırdaki doluluklardan karar */
  function decide(vals, T, baseArr) {
    T = T || {};
    var tFill = T.fill || 0.3, tFaint = T.faint || 0.16;
    var mn = Math.min.apply(null, vals);
    // boş daire seviyesi: harf başına (varsa) ama satırdaki en düşükten çok yüksek değil
    var rel = vals.map(function (v, i) {
      var b = baseArr ? Math.min(baseArr[i], mn + 0.2) : mn;
      if (!baseArr && vals.length >= 3 && mn > 0.35) b = 0.08; // hepsi işaretli
      return v - b;
    });
    var idx = rel.map(function (_, i) { return i; }).sort(function (a, b) { return rel[b] - rel[a]; });
    var top = rel[idx[0]];
    if (top < tFaint) return { choice: [], flag: null };
    if (top < tFill) return { choice: [], flag: 'soluk', hint: idx[0] };
    var chosen = idx.filter(function (i) { return rel[i] >= Math.max(tFill, top * 0.6); });
    var flag = null;
    if (chosen.length > 1) flag = 'çift';
    else {
      var sec = rel[idx[1]];
      if (sec >= tFaint && sec >= top * 0.35) flag = 'silinti';
    }
    return { choice: chosen.sort(function (a, b) { return a - b; }), flag: flag };
  }

  /* layout: OPLayout.computeLayout çıktısı (veya aynı biçimde şablon) */
  function readSheet(img, layout, opts) {
    opts = opts || {};
    var tpl = { markers: layout.markers, pageW: layout.pageW, pageH: layout.pageH };
    var det = opts.det || detectMarkers(img, tpl, opts);
    if (!det.ok) return { ok: false, reason: 'İşaret kareleri bulunamadı', det: det };
    var mapper = buildMapper(tpl, det);
    var S = makeSampler(img);
    var fillCh = opts.fillCh != null ? opts.fillCh : 0, ringCh = opts.ringCh != null ? opts.ringCh : 1;
    var r = layout.r, T = opts.thresholds;
    var answers = new Array(layout.questions.length), positions = new Array(layout.questions.length);
    var alignScores = [];

    (layout.blocks || [{ questions: layout.questions.map(function (q, i) { return i; }) }]).forEach(function (blk) {
      var qs = blk.questions.map(function (i) { return layout.questions[i]; });
      var all = [];
      var prepped = qs.map(function (q) { var b = prepBubbles(mapper, q.opts); all = all.concat(b); return b; });
      var coarse = alignGroup(S, all, r, ringCh, 0, 0, opts.coarseRange || 2.4, 0.3);
      coarse = alignGroup(S, all, r, ringCh, coarse.u, coarse.v, 0.3, 0.1);
      prepped.forEach(function (bs, k) {
        var q = qs[k];
        var fine = alignGroup(S, bs, r, ringCh, coarse.u, coarse.v, 0.7, 0.14);
        alignScores.push(fine.score);
        var vals = fillValuesLocal(S, bs, r, fine.u, fine.v, fillCh, ringCh);
        answers[q.index] = { vals: vals.map(function (v) { return Math.round(v * 1000) / 1000; }) };
        positions[q.index] = q.opts.map(function (p) { return { x: p.x + fine.u, y: p.y + fine.v }; });
      });
    });

    // Harf başına boş-daire seviyesi (koyu basılmış harfler için): sütunun alt çeyreği
    var nOpt = layout.questions[0].opts.length, baseArr = null;
    if (layout.questions.length >= 6) {
      baseArr = [];
      for (var o = 0; o < nOpt; o++) baseArr.push(percentile(answers.map(function (a) { return a.vals[o]; }), 0.25));
    }
    // Sayfanın karşıtlığına göre eşik: koyu basılmış formlarda dolu/boş farkı daha az
    if (baseArr && !T) {
      var rels = [];
      answers.forEach(function (a) { a.vals.forEach(function (v, i) { rels.push(v - baseArr[i]); }); });
      var contrast = percentile(rels, 0.95);
      var tf = Math.max(0.15, Math.min(0.3, 0.5 * contrast));
      T = { fill: tf, faint: tf * 0.55 };
    }
    answers.forEach(function (a) {
      var dc = decide(a.vals, T, baseArr);
      a.choice = dc.choice; a.flag = dc.flag; a.hint = dc.hint;
    });

    var number = null;
    if (layout.number && opts.readNumber !== false) {
      var N = layout.number, allN = [];
      var cols = N.digits.map(function (col) { var b = prepBubbles(mapper, col); allN = allN.concat(b); return b; });
      var c0 = alignGroup(S, allN, N.r, ringCh, 0, 0, 2.0, 0.25);
      c0 = alignGroup(S, allN, N.r, ringCh, c0.u, c0.v, 0.25, 0.08);
      var digits = [], nflag = null;
      cols.forEach(function (bs) {
        var vals = fillValues(S, bs, N.r, c0.u, c0.v, fillCh);
        var dc = decide(vals, T);
        if (dc.choice.length === 1) digits.push(String(dc.choice[0]));
        else if (dc.choice.length > 1) { digits.push('?'); nflag = 'çift'; }
        else digits.push('');
        if (dc.flag === 'soluk') nflag = nflag || 'soluk';
      });
      number = { value: digits.join(''), digits: digits, flag: nflag, u: c0.u, v: c0.v };
    }

    var meanAlign = alignScores.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, alignScores.length);
    var goodRows = alignScores.filter(function (v) { return v > (opts.minRing || 6); }).length / Math.max(1, alignScores.length);
    if (goodRows < 0.85) return { ok: false, reason: 'Form net okunamadı', det: det, align: meanAlign, goodRows: goodRows };
    return { ok: true, goodRows: goodRows, det: det, mapper: mapper, answers: answers, positions: positions, number: number, align: meanAlign };
  }

  // ---------- 6) düzeltilmiş (kuşbakışı) görüntü ----------
  function rectify(img, mapper, pageW, pageH, pxPerMm) {
    var W = Math.round(pageW * pxPerMm), H = Math.round(pageH * pxPerMm);
    var out = new Uint8ClampedArray(W * H * 4), S = makeSampler(img);
    var step = 8, gw = Math.ceil(W / step) + 1, gh = Math.ceil(H / step) + 1, grid = new Float64Array(gw * gh * 2);
    for (var gy = 0; gy < gh; gy++) for (var gx = 0; gx < gw; gx++) {
      var p = mapper(gx * step / pxPerMm, gy * step / pxPerMm);
      grid[(gy * gw + gx) * 2] = p[0]; grid[(gy * gw + gx) * 2 + 1] = p[1];
    }
    for (var y = 0; y < H; y++) {
      var gyf = y / step, gy0 = Math.floor(gyf), fy = gyf - gy0;
      for (var x = 0; x < W; x++) {
        var gxf = x / step, gx0 = Math.floor(gxf), fx = gxf - gx0;
        var i00 = (gy0 * gw + gx0) * 2, i01 = i00 + 2, i10 = i00 + gw * 2, i11 = i10 + 2;
        var sx = (grid[i00] * (1 - fx) + grid[i01] * fx) * (1 - fy) + (grid[i10] * (1 - fx) + grid[i11] * fx) * fy;
        var sy = (grid[i00 + 1] * (1 - fx) + grid[i01 + 1] * fx) * (1 - fy) + (grid[i10 + 1] * (1 - fx) + grid[i11 + 1] * fx) * fy;
        var o = (y * W + x) * 4;
        out[o] = S(0, sx, sy); out[o + 1] = S(1, sx, sy); out[o + 2] = S(2, sx, sy); out[o + 3] = 255;
      }
    }
    return { width: W, height: H, data: out };
  }

  var api = { detectMarkers: detectMarkers, buildMapper: buildMapper, readSheet: readSheet, rectify: rectify, decide: decide, homography: homography, applyH: applyH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OMR = api;
})(this);
