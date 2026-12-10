/* ==========================================================================
   AZIZ COMPUTERS — CUT-OUT OF A PRODUCT PHOTO (laptop wall on the homepage)
   --------------------------------------------------------------------------
   A laptop ticked for the wall without a saved cut-out
   (assets/images/shelf/<id>.webp, made by npm run shelf-photos) would show its
   product photo on a white card. showroom.js passes the photo's pixels here
   instead, and gets back the laptop alone, on a see-through background.

   The same method as tools/shelf-photos.py: the near-white background is
   flood-filled from the photo's border (so white parts inside the laptop, such
   as keys, are kept), its edge is softened, and the picture is trimmed.

   cut(rgba, width, height) -> { rgba, w, h }, or null when the photo has no
   plain white background to remove. Pure: no page, no canvas, so the tests
   can run it in Node.
   ========================================================================== */
(function (root) {
  'use strict';

  var WHITE_MIN = 5, WHITE_MAX = 26;   // how far from pure white still counts as background
  var EDGE = 3;                        // pixels of soft edge

  function cut(px, w, h) {
    var n = w * h, i, x, y, k;
    var dist = new Float32Array(n);    // 0 = pure white
    for (i = 0; i < n; i++) {
      k = i * 4;
      dist[i] = 255 - Math.min(px[k], px[k + 1], px[k + 2]);
    }

    /* the limit sits just above the border's own noise (JPEG), so a white
       laptop is not eaten along with the background */
    var border = [];
    for (x = 0; x < w; x++) { border.push(x, (h - 1) * w + x); }
    for (y = 1; y < h - 1; y++) { border.push(y * w, y * w + w - 1); }
    var bd = border.map(function (j) { return dist[j]; }).sort(function (a, b) { return a - b; });
    var p97 = bd[Math.min(bd.length - 1, Math.floor(bd.length * 0.97))];
    var limit = Math.min(Math.max(p97 + 5, WHITE_MIN), WHITE_MAX);

    /* flood fill from the border through near-white (or already see-through) pixels */
    var bg = new Uint8Array(n);
    var stack = [];
    function allowed(j) { return dist[j] < limit || px[j * 4 + 3] < 13; }
    border.forEach(function (j) { if (!bg[j] && allowed(j)) { bg[j] = 1; stack.push(j); } });
    var count = stack.length;
    while (stack.length) {
      i = stack.pop();
      x = i % w;
      y = (i - x) / w;
      var next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (k = 0; k < 4; k++) {
        var j = next[k];
        if (j >= 0 && !bg[j] && allowed(j)) { bg[j] = 1; stack.push(j); count++; }
      }
    }
    if (count / n < 0.08) { return null; }

    /* the soft edge: EDGE pixels into the laptop, light fringes fade out
       (colour-to-alpha against white) */
    var near = new Uint8Array(bg);
    for (var r = 0; r < EDGE; r++) {
      var grown = new Uint8Array(near);
      for (i = 0; i < n; i++) {
        if (near[i]) { continue; }
        x = i % w;
        if ((x > 0 && near[i - 1]) || (x < w - 1 && near[i + 1]) || (i >= w && near[i - w]) || (i < n - w && near[i + w])) { grown[i] = 1; }
      }
      near = grown;
    }

    var out = new Uint8ClampedArray(n * 4);
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (i = 0; i < n; i++) {
      k = i * 4;
      var a0 = px[k + 3] / 255;
      var a = bg[i] ? 0 : 1;
      var R = px[k], G = px[k + 1], B = px[k + 2];
      if (!bg[i] && near[i]) {
        a = Math.min(a, Math.min(dist[i] / 110, 1));
        var s = Math.max(a, 0.001);
        R = (R - (1 - s) * 255) / s; G = (G - (1 - s) * 255) / s; B = (B - (1 - s) * 255) / s;
      }
      a *= a0;
      out[k] = R; out[k + 1] = G; out[k + 2] = B; out[k + 3] = Math.round(a * 255);
      if (a > 0.04) {
        x = i % w; y = (i - x) / w;
        if (x < minX) { minX = x; } if (x > maxX) { maxX = x; }
        if (y < minY) { minY = y; } if (y > maxY) { maxY = y; }
      }
    }
    if (maxX < 0) { return null; }

    /* trim, keeping 1% around the laptop */
    var pad = Math.round(Math.max(w, h) * 0.01);
    minX = Math.max(minX - pad, 0); minY = Math.max(minY - pad, 0);
    maxX = Math.min(maxX + pad, w - 1); maxY = Math.min(maxY + pad, h - 1);
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    var crop = new Uint8ClampedArray(cw * ch * 4);
    for (y = 0; y < ch; y++) {
      crop.set(out.subarray(((y + minY) * w + minX) * 4, ((y + minY) * w + minX + cw) * 4), y * cw * 4);
    }
    return { rgba: crop, w: cw, h: ch };
  }

  var api = { cut: cut };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  else { root.AzizCutout = api; }
})(this);
