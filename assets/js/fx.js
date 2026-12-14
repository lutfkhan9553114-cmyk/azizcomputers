/* ==========================================================================
   MOTION + "LOOK INSIDE" EXPLODED VIEWS
   --------------------------------------------------------------------------
   Loaded on every page, after app.js and before pages.js. Nothing to set up
   on the page itself:

     - cards, section titles, tiles and panels rise into view one by one as
       the visitor scrolls (grids drawn later, e.g. after a filter, too)
     - numbers marked data-count="512" count up when they come into view
     - the homepage promo banners unveil their photo, raise their title word
       by word and tick off their steps; their photos take turns and drift
     - a soft glow follows the pointer over cards; category tiles tilt
     - a thin bar at the top of the window shows how far down the page is

     Fx.inside(host, list, opts)
       The "Look inside" exploded view: a laptop drawn part by part that
       comes apart as it scrolls into view, every part labelled from that
       product's own listing (App.Catalog.parts). list: [{ id, theme }].
       Used by the homepage (config.js -> insideLaptops) and by the product
       page of every laptop whose listing names enough parts.

   Visitors whose device asks for less motion see everything in place,
   already taken apart, with nothing moving.
   ========================================================================== */

var Fx = (function () {
  'use strict';

  var A = App, C = A.Catalog, esc = A.esc, money = A.money, icons = A.icons;
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  var still = mq('(prefers-reduced-motion: reduce)');
  var fine = mq('(hover: hover) and (pointer: fine)');
  var IO = window.IntersectionObserver;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  /* =======================================================================
     SCROLL REVEAL
     ===================================================================== */
  var REVEAL = [
    '.section-head', '.pcard', '.cat-tile', '.usp-item', '.stat', '.pstrip', '.banner', '.value-card',
    '.contact-card', '.store-grid > *', '.xv', '.prose > h2', '.prose > h3', '.prose > p', '.prose > ul',
    '.prose > .value-grid', '.prose > .terms-table-wrap', '.panel', '.brand-band-head', '.brand-marquee',
    '.ad-video-card', '.tabs', '.empty', '.grid-ad', '.page-ad'
  ].join(',');
  /* never inside these: they have motion of their own, or open and close */
  var SKIP = '.header, #cart-drawer, .ad-carousel, .mega, .filters, .mobile-nav, .hb';

  var io = null, countIO = null, initial = true;

  function prepare(el) {
    var up = el.parentNode;
    if (el.classList.contains('rv') || el.closest(SKIP) || (up && up.closest && up.closest('.rv'))) { return; }
    /* something already painted on screen before this ran stays put: making
       it vanish and come back would look like a flicker, not an entrance */
    if (initial) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) { return; }
    }
    el.classList.add('rv');
    io.observe(el);
  }

  function scan(node) {
    if (!node || node.nodeType !== 1) { return; }
    if (node.matches(REVEAL)) { prepare(node); }
    each(node.querySelectorAll(REVEAL), prepare);
    if (node.matches('[data-count]')) { countIO.observe(node); }
    each(node.querySelectorAll('[data-count]'), function (n) { countIO.observe(n); });
    each(node.matches('.pcard-media img') ? [node] : node.querySelectorAll('.pcard-media img'), fitPhoto);
    each(node.matches('.bn') ? [node] : node.querySelectorAll('.bn'), banner);
  }

  function show(el, i) {
    var d = Math.min(i, 7) * 85;
    el.style.setProperty('--rv-d', d + 'ms');
    el.classList.add('rv-in');
    /* once in place the element goes back to its own styles (hover etc.) */
    setTimeout(function () {
      el.classList.remove('rv', 'rv-in');
      el.style.removeProperty('--rv-d');
    }, d + 1100);
  }

  function reveal() {
    if (still || !IO || !window.MutationObserver) { return; }
    document.documentElement.classList.add('fx-on');
    io = new IO(function (entries) {
      var list = entries.filter(function (e) { return e.isIntersecting; }).map(function (e) { return e.target; });
      /* one by one: top row first, left to right */
      list.sort(function (a, b) {
        var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return (Math.round(ra.top / 8) - Math.round(rb.top / 8)) || (ra.left - rb.left);
      });
      list.forEach(function (el, i) { io.unobserve(el); show(el, i); });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    scan(document.body);
    initial = false;
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { each(m.addedNodes, scan); });
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* a photo that isn't roughly square sits on a soft, blurred copy of
     itself instead of plain white bars (product cards). Products with
     whitePhoto: true keep clean white: their photo already has a white
     background, so a blurred copy would only look like a dark smudge */
  function fitPhoto(img) {
    function fit() {
      var r = img.naturalWidth / img.naturalHeight, box = img.parentNode;
      if (!r || !box || box.classList.contains('is-plain') || /^data:/.test(img.currentSrc || img.src)) { return; }
      if (r > 1.22 || r < 0.82) {
        box.style.setProperty('--img', 'url("' + String(img.currentSrc || img.src).replace(/"/g, '%22') + '")');
        box.classList.add('is-odd');
      }
    }
    if (img.complete) { fit(); } else { img.addEventListener('load', fit); }
  }

  /* =======================================================================
     PROMO BANNERS (homepage, config.js -> banners)
     -----------------------------------------------------------------------
     Once a banner is a third on screen it gets .bn-in: the photo is
     unveiled, the words rise, the steps tick off (all CSS). While it is on
     screen its two photos take turns, slowly zooming; and as the page
     scrolls --py (-1 below the middle of the window ... 1 above it) moves
     the photo a little slower than the page, for depth.
     ===================================================================== */
  var bnList = [], bnRaf = 0;
  function banner(el) {
    if (el._bn) { return; }
    el._bn = true;
    el.classList.add('bn-armed');
    var imgs = el.querySelectorAll('.bn-img'), k = 0, timer = 0;
    function turn() {
      if (document.hidden || imgs.length < 2) { return; }
      imgs[k].classList.remove('is-on');
      k = (k + 1) % imgs.length;
      imgs[k].classList.add('is-on');
    }
    new IO(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) {
          el.classList.add('bn-in');
          if (!timer && imgs.length > 1) { timer = setInterval(turn, 6500); }
        } else if (timer) {
          clearInterval(timer);
          timer = 0;
        }
      });
    }, { threshold: 0.3 }).observe(el);
    bnList.push(el);
    bnQueue();
  }
  function bnQueue() { if (!bnRaf) { bnRaf = requestAnimationFrame(bnDepth); } }
  function bnDepth() {
    bnRaf = 0;
    var vh = window.innerHeight;
    bnList.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < -80 || r.top > vh + 80) { return; }
      var p = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);
      el.style.setProperty('--py', Math.max(-1, Math.min(1, p)).toFixed(3));
    });
  }
  window.addEventListener('scroll', bnQueue, { passive: true });
  window.addEventListener('resize', bnQueue);

  /* =======================================================================
     COUNT UP   <b data-count="512" data-suffix="+">512+</b>
     ===================================================================== */
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function countUp(el) {
    var end = parseFloat(el.getAttribute('data-count')) || 0, suffix = el.getAttribute('data-suffix') || '';
    if (still) { el.textContent = fmt(end) + suffix; return; }
    var t0 = 0, dur = 1500 + Math.min(end, 1000) * 0.6;
    function step(t) {
      if (!t0) { t0 = t; }
      var k = Math.min(1, (t - t0) / dur);
      el.textContent = fmt(end * (1 - Math.pow(1 - k, 4))) + suffix;
      if (k < 1) { requestAnimationFrame(step); }
    }
    el.textContent = '0' + suffix;
    requestAnimationFrame(step);
  }
  function counters() {
    if (!IO) { countIO = { observe: function () {} }; return; }
    countIO = new IO(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { countIO.unobserve(e.target); countUp(e.target); }
      });
    }, { threshold: 0.6 });
  }

  /* =======================================================================
     POINTER: a glow under the cursor on cards, a gentle tilt on tiles
     ===================================================================== */
  function pointer() {
    if (!fine || still) { return; }
    var cur = null, ev = null, raf = 0;
    var GLOW = '.pcard, .cat-tile, .value-card, .contact-card, .usp-item, .stat, .hero-card, .panel, .brand-pill, .bn';
    var TILT = '.cat-tile, .hero-card, .stat, .bn';
    function apply() {
      raf = 0;
      var el = ev.target && ev.target.closest ? ev.target.closest(GLOW) : null;
      if (cur && cur !== el) { cur.style.removeProperty('--tx'); cur.style.removeProperty('--ty'); }
      cur = el;
      if (!el) { return; }
      var r = el.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      el.style.setProperty('--mx', x.toFixed(0) + 'px');
      el.style.setProperty('--my', y.toFixed(0) + 'px');
      if (el.matches(TILT)) {
        el.style.setProperty('--tx', (x / r.width - 0.5).toFixed(3));
        el.style.setProperty('--ty', (y / r.height - 0.5).toFixed(3));
      }
    }
    document.addEventListener('pointermove', function (e) {
      ev = e;
      if (!raf) { raf = requestAnimationFrame(apply); }
    }, { passive: true });
  }

  /* =======================================================================
     READING PROGRESS (top of the window)
     ===================================================================== */
  function progress() {
    var bar = document.createElement('div');
    bar.className = 'fx-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    var raf = 0;
    function upd() {
      raf = 0;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (h > 40 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0).toFixed(4) + ')';
    }
    window.addEventListener('scroll', function () { if (!raf) { raf = requestAnimationFrame(upd); } }, { passive: true });
    window.addEventListener('resize', upd);
    upd();
  }

  /* =======================================================================
     "LOOK INSIDE" — THE EXPLODED LAPTOP
     -----------------------------------------------------------------------
     Drawn in SVG with an isometric projection: every part is drawn flat (x
     across the laptop, y from the hinge to the front edge) and the matrix
     below tilts it into place. Each layer is a group moved up or down by
     --e (0 = closed laptop, 1 = fully apart), so one CSS variable drives
     the whole explosion and the scroll position drives that variable.
     ===================================================================== */
  var IA = 0.82, IB = 0.34;         /* projection: x -> (IA, IB), y -> (-IA, IB) */
  var W = 380, D = 260, LID = 236;  /* footprint and screen height, in drawing units */
  var OX = 250, OY = 494;           /* screen point of the back-left corner */
  var VBW = 1000, VBW_SM = 600, VBH = 912;
  var TILT_S = 0.2, TILT_C = 0.98;  /* the screen leans back about 12 degrees */

  /* bottom to top: assembled height of the top surface, thickness, and how
     far the layer travels when the laptop comes apart (+ down, - up) */
  var LAYERS = {
    base: { z: 20, t: 20, o: 168 },
    battery: { z: 13, t: 5, o: 84 },
    board: { z: 15, t: 3, o: 0 },
    cooling: { z: 21, t: 4, o: -98 },
    deck: { z: 26, t: 6, o: -204 }
  };

  function pt(x, y, z) { return [OX + IA * (x - y), OY + IB * (x + y) - z]; }
  function pts(list) { return list.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
  function flat(z) { return 'matrix(' + IA + ' ' + IB + ' ' + (-IA) + ' ' + IB + ' ' + OX + ' ' + (OY - z) + ')'; }
  /* the screen: u across, v down from its top edge */
  function lidMatrix(z) {
    return 'matrix(' + IA + ' ' + IB + ' ' + (-IA * TILT_S).toFixed(3) + ' ' + (IB * TILT_S + TILT_C).toFixed(3) + ' ' +
      (OX + IA * LID * TILT_S).toFixed(1) + ' ' + (OY - z - IB * LID * TILT_S - LID * TILT_C).toFixed(1) + ')';
  }
  function lidPoint(u, v, z) {
    var h = LID - v;
    return [OX + IA * u + IA * h * TILT_S, OY + IB * u - IB * h * TILT_S - z - h * TILT_C];
  }
  function rect(x, y, w, h, r, cls, extra) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"' + (r ? ' rx="' + r + '"' : '') +
      (cls ? ' class="' + cls + '"' : '') + (extra || '') + '/>';
  }
  /* a box: its bottom outline, the two sides that face us, then its top */
  function slab(x0, y0, x1, y1, z, t, r, cls, top) {
    var k = r * 0.6;
    return '<g transform="' + flat(z - t) + '">' + rect(x0, y0, x1 - x0, y1 - y0, r, cls + '-s') + '</g>' +
      '<polygon class="' + cls + '-l" points="' + pts([pt(x0 + k, y1, z), pt(x1 - k, y1, z), pt(x1 - k, y1, z - t), pt(x0 + k, y1, z - t)]) + '"/>' +
      '<polygon class="' + cls + '-r" points="' + pts([pt(x1, y0 + k, z), pt(x1, y1 - k, z), pt(x1, y1 - k, z - t), pt(x1, y0 + k, z - t)]) + '"/>' +
      '<g transform="' + flat(z) + '">' + rect(x0, y0, x1 - x0, y1 - y0, r, cls + '-t') + (top || '') + '</g>';
  }

  /* ---- the parts, drawn flat ---- */
  function keyboard() {
    var rows = [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
      [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
      [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
      [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
      [1.25, 1.25, 1.25, 5.75, 1.25, 1.25, 1, 1, 1]
    ];
    var U = 21.3, out = '';
    rows.forEach(function (row, ri) {
      var x = 30, h = ri ? 17.5 : 12, y = ri ? 48 + (ri - 1) * 21 : 32;
      row.forEach(function (w) {
        out += rect((x + 1.2).toFixed(1), y, (w * U - 2.4).toFixed(1), h, 2.6);
        x += w * U;
      });
    });
    return out;
  }

  function fan(cx, cy, r, id) {
    var blades = '';
    for (var i = 0; i < 11; i++) {
      blades += '<path d="M0 -' + (r * 0.3).toFixed(1) + ' C ' + (r * 0.32).toFixed(1) + ' -' + (r * 0.5).toFixed(1) + ' ' +
        (r * 0.5).toFixed(1) + ' -' + (r * 0.72).toFixed(1) + ' ' + (r * 0.3).toFixed(1) + ' -' + (r * 0.9).toFixed(1) +
        ' L 0 -' + (r * 0.32).toFixed(1) + ' Z" transform="rotate(' + (i * 360 / 11).toFixed(1) + ')"/>';
    }
    return '<g transform="translate(' + cx + ' ' + cy + ')">' +
      '<circle r="' + r + '" class="xv-fan-house"/>' +
      '<g class="xv-fan-blades' + (id ? ' xv-fan-b' : '') + '">' + blades + '</g>' +
      '<circle r="' + (r * 0.3).toFixed(1) + '" class="xv-fan-hub"/>' +
      '<circle r="' + (r * 0.3).toFixed(1) + '" class="xv-fan-ring"/></g>';
  }

  function traces() {
    /* a fixed pattern of copper-like tracks, the same every time */
    var d = '', seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 26; i++) {
      var x = 24 + rnd() * 330, y = 16 + rnd() * 140, len = 20 + rnd() * 60, dir = rnd() > 0.5;
      d += 'M' + x.toFixed(0) + ' ' + y.toFixed(0) + (dir ? 'h' + len.toFixed(0) + 'l8 8' : 'v' + (len * 0.5).toFixed(0) + 'l8 8h' + (len * 0.6).toFixed(0));
    }
    return '<path class="xv-trace" d="' + d + '"/>';
  }

  /* ---- the whole drawing for one laptop -> { svg, labels } ---- */
  function drawing(p, uid) {
    var x = C.parts(p), L = LAYERS, has = function (k) { return !!x[k]; };
    var dGpu = has('gpu') && !/Intel/.test(x.gpu);
    var rgb = /rgb/i.test(x.keyboard || '') ? 'rgb' : (/white/i.test(x.keyboard || '') ? 'white' : 'accent');
    var hz = (/(\d{2,3}) Hz/.exec(x.display || '') || [])[1];
    var id = function (n) { return uid + '-' + n; };

    var defs = '<defs>' +
      '<linearGradient id="' + id('deck') + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3A3F4A"/><stop offset="1" stop-color="#20232B"/></linearGradient>' +
      '<linearGradient id="' + id('cu') + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F6B27A"/><stop offset=".5" stop-color="#B9652C"/><stop offset="1" stop-color="#F0A464"/></linearGradient>' +
      '<linearGradient id="' + id('rgb') + '" x1="30" y1="0" x2="350" y2="0" gradientUnits="userSpaceOnUse">' +
        ['#FF3B5C', '#FF9F1C', '#FFE14D', '#3DFF8E', '#2EC5FF', '#5B6CFF', '#C24BFF'].map(function (c, i) {
          return '<stop offset="' + (i / 6).toFixed(3) + '" stop-color="' + c + '"/>';
        }).join('') + '</linearGradient>' +
      '<radialGradient id="' + id('scr') + '" cx=".5" cy=".85" r=".9"><stop offset="0" style="stop-color:var(--p2)" stop-opacity=".95"/>' +
        '<stop offset=".45" style="stop-color:var(--p3)" stop-opacity=".55"/><stop offset="1" stop-color="#05060A"/></radialGradient>' +
      '<linearGradient id="' + id('sheen') + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<filter id="' + id('blur') + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>' +
    '</defs>';

    /* -- bottom case -- */
    var vents = '';
    for (var vx = 34; vx < 350; vx += 9) { vents += rect(vx, 14, 4.5, 30, 2.2, 'xv-vent'); }
    var base = slab(0, 0, W, D, L.base.z, L.base.t, 12, 'xv-shell',
      rect(9, 9, W - 18, D - 18, 8, 'xv-floor') + vents +
      [[22, 64], [358, 64], [22, 238], [358, 238], [190, 238], [190, 150]].map(function (c) {
        return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="5" class="xv-post"/>';
      }).join('') +
      '<path class="xv-rib" d="M30 150H350M120 60V240M260 60V240"/>') +
      /* ports on the right-hand side */
      [[56, 74], [88, 102], [118, 130], [150, 160]].map(function (s) {
        return '<polygon class="xv-port" points="' + pts([pt(W, s[0], 13), pt(W, s[1], 13), pt(W, s[1], 7), pt(W, s[0], 7)]) + '"/>';
      }).join('');

    /* -- battery (front, under the palm rest) -- */
    var battery = slab(36, 172, 344, 248, L.battery.z, L.battery.t, 6, 'xv-batt',
      '<path class="xv-cell" d="M113 176V244M190 176V244M267 176V244"/>' +
      rect(46, 182, 54, 10, 3, 'xv-batt-tag') +
      '<text x="58" y="223" class="xv-etch">Li-ion</text>' + rect(300, 160, 18, 14, 2, 'xv-conn'));

    /* -- main board -- */
    var gpu = dGpu
      ? rect(110, 70, 60, 60, 4, 'xv-pkg') + rect(123, 83, 34, 34, 3, 'xv-die') +
        [[98, 76], [98, 110], [172, 76], [172, 110]].map(function (c) { return rect(c[0], c[1], 10, 14, 1.5, 'xv-chip'); }).join('') +
        '<text x="140" y="104" class="xv-etch" text-anchor="middle">GPU</text>'
      : '';
    var boardTop = traces() + gpu +
      rect(210, 70, 44, 44, 4, 'xv-pkg') + rect(221, 81, 22, 22, 2, 'xv-die xv-die-cpu') +
      '<text x="232" y="96" class="xv-etch" text-anchor="middle">CPU</text>' +
      [0, 1, 2, 3, 4, 5, 6].map(function (i) { return rect(198 + i * 9, 122, 6, 6, 1, 'xv-chip'); }).join('') +
      rect(268, 124, 84, 15, 2, 'xv-dimm') + rect(268, 143, 84, 15, 2, 'xv-dimm') +
      [272, 292, 312, 332].map(function (cx) { return rect(cx, 127, 14, 9, 1, 'xv-chip') + rect(cx, 146, 14, 9, 1, 'xv-chip'); }).join('') +
      rect(28, 132, 80, 20, 2.5, 'xv-m2') + rect(36, 136, 20, 12, 1.5, 'xv-chip') + rect(62, 136, 20, 12, 1.5, 'xv-chip') +
      '<text x="96" y="146" class="xv-etch xv-etch-s" text-anchor="middle">SSD</text>' +
      rect(176, 18, 22, 28, 2, 'xv-wifi') + '<path class="xv-wire" d="M182 18C180 8 170 6 160 4M192 18C196 8 210 6 222 4"/>';
    var board = '<path class="xv-pcb-s" transform="' + flat(L.board.z - L.board.t) + '" d="M14 8H366V162H14Z"/>' +
      '<polygon class="xv-pcb-l" points="' + pts([pt(14, 162, L.board.z), pt(366, 162, L.board.z), pt(366, 162, L.board.z - L.board.t), pt(14, 162, L.board.z - L.board.t)]) + '"/>' +
      '<polygon class="xv-pcb-r" points="' + pts([pt(366, 8, L.board.z), pt(366, 162, L.board.z), pt(366, 162, L.board.z - L.board.t), pt(366, 8, L.board.z - L.board.t)]) + '"/>' +
      '<g transform="' + flat(L.board.z) + '"><path class="xv-pcb" fill-rule="evenodd" d="M14 8H366V162H14Z' +
        'M66 26a48 48 0 1 0 0.01 0ZM314 26a48 48 0 1 0 0.01 0Z"/>' + boardTop + '</g>';

    /* -- cooling: two fans, fin stacks, copper heat pipes -- */
    var cooling = '<g transform="' + flat(L.cooling.z) + '">' +
      rect(18, 4, 100, 16, 2, 'xv-fins') + rect(262, 4, 100, 16, 2, 'xv-fins') +
      fan(66, 74, 44, true) + fan(314, 74, 44, true) +
      (dGpu ? rect(116, 76, 48, 48, 5, 'xv-plate') : '') + rect(212, 72, 40, 40, 5, 'xv-plate') +
      '<path class="xv-pipe" stroke="url(#' + id('cu') + ')" d="M44 14C70 40 110 70 140 100S206 108 232 92 300 40 336 14"/>' +
      '<path class="xv-pipe" stroke="url(#' + id('cu') + ')" d="M88 12C112 46 128 86 150 112S214 112 236 104 318 52 352 16"/>' +
      (dGpu ? '<path class="xv-pipe" stroke="url(#' + id('cu') + ')" d="M30 16C60 52 96 86 128 92"/>' : '') +
    '</g>';

    /* -- top case: keyboard, touchpad, light bar -- */
    var keyCls = 'xv-keys xv-keys--' + rgb;
    var deck = slab(0, 0, W, D, L.deck.z, L.deck.t, 12, 'xv-deck',
      rect(22, 26, 336, 130, 7, 'xv-well') +
      rect(26, 30, 328, 122, 6, 'xv-glow xv-glow--' + rgb, ' filter="url(#' + id('blur') + ')"' + (rgb === 'rgb' ? ' fill="url(#' + id('rgb') + ')"' : '')) +
      '<g class="' + keyCls + '"' + (rgb === 'rgb' ? ' stroke="url(#' + id('rgb') + ')"' : '') + '>' + keyboard() + '</g>' +
      rect(130, 170, 120, 68, 7, 'xv-pad') +
      '<path class="xv-bar" d="M24 255H356"/>');
    /* the screen, standing on the top case's back edge */
    var screenTxt = hz ? '<text x="26" y="40" class="xv-hud">' + esc(hz) + ' Hz</text>' : '';
    var lid = '<g transform="' + lidMatrix(L.deck.z) + '">' +
      rect(-3, 0, W + 6, LID + 4, 11, 'xv-lid-back') +
      rect(0, 0, W, LID, 10, 'xv-lid') +
      rect(9, 9, W - 18, LID - 26, 4, '', ' fill="url(#' + id('scr') + ')"') +
      '<g class="xv-scene">' +
        '<circle cx="190" cy="132" r="36" class="xv-sun"/>' +
        '<path class="xv-hill xv-hill--2" d="M9 160 L70 112 L118 146 L176 96 L236 150 L292 104 L371 158 V210 H9Z"/>' +
        '<path class="xv-hill" d="M9 182 L64 148 L128 176 L196 134 L262 178 L322 146 L371 172 V210 H9Z"/>' +
        '<path class="xv-grid" d="M9 194H371M9 202H371M60 210L120 182M190 210V182M320 210L260 182"/>' +
      '</g>' + screenTxt +
      rect(9, 9, W - 18, LID - 26, 4, '', ' fill="url(#' + id('sheen') + ')"') +
      '<circle cx="190" cy="5" r="1.8" class="xv-cam"/>' +
      rect(30, LID - 12, W - 60, 8, 3, 'xv-hinge') +
    '</g>';

    /* -- labels: only what the listing says -- */
    var list = [];
    function label(key, title, value, layer, at) {
      if (!value) { return; }
      var o = layer === 'lid' ? L.deck.o : L[layer].o;
      list.push({ key: key, title: title, value: value, layer: layer, ax: at[0], ay: at[1] + o, sx: at[0], sy: at[1] });
    }
    label('display', 'Display', x.display, 'lid', lidPoint(300, 70, L.deck.z));
    label('keyboard', 'Keyboard', x.keyboard ? x.keyboard + ' keyboard' : '', 'deck', pt(258, 96, L.deck.z));
    label('cooling', 'Cooling', dGpu ? 'Twin fans + copper heat pipes' : 'Active fan cooling', 'cooling', pt(314, 74, L.cooling.z));
    label('gpu', 'Graphics', dGpu ? x.gpu : '', 'board', pt(140, 100, L.board.z));
    label('cpu', 'Processor', x.cpu, 'board', pt(232, 92, L.board.z));
    label('wifi', 'Wireless', x.wifi, 'board', pt(187, 30, L.board.z));
    label('ram', 'Memory', x.ram, 'board', pt(310, 141, L.board.z));
    label('ssd', 'Storage', x.ssd, 'board', pt(66, 142, L.board.z));
    label('chassis', 'Chassis', x.colour ? x.colour + ' finish' : '', 'base', pt(330, 206, L.base.z));

    /* number them top to bottom, then spread the text column so no two
       labels overlap (each keeps a line to its part) */
    list.sort(function (a, b) { return a.ay - b.ay; });
    var GAP = 84, TOP = 34, BOT = VBH - 40;
    list.forEach(function (l, i) { l.n = i + 1; l.ly = Math.max(l.ay, i ? list[i - 1].ly + GAP : TOP); });
    for (var i = list.length - 1; i >= 0; i--) { list[i].ly = Math.min(list[i].ly, i === list.length - 1 ? BOT : list[i + 1].ly - GAP); }
    list.forEach(function (l, i) { l.ly = Math.max(l.ly, i ? list[i - 1].ly + GAP * 0.7 : TOP); });

    function marks(layer) {
      return list.filter(function (l) { return l.layer === layer || (layer === 'deck' && l.layer === 'lid'); }).map(function (l) {
        return '<g class="xv-mark" style="--k:' + l.n + '" transform="translate(' + l.sx.toFixed(1) + ' ' + l.sy.toFixed(1) + ')">' +
          '<circle r="17" class="xv-mark-pulse"/><circle r="12" class="xv-mark-dot"/>' +
          '<text y="4.5" text-anchor="middle">' + l.n + '</text></g>';
      }).join('');
    }
    function layer(key, body, inner) {
      var o = LAYERS[key].o;
      return '<g class="xv-layer xv-layer--' + key + (inner ? ' xv-inner' : '') + '" style="--o:' + o + '">' + body + marks(key) + '</g>';
    }
    var lines = list.map(function (l) {
      return '<path class="xv-line" style="--k:' + l.n + '" pathLength="1" d="M' + l.ax.toFixed(1) + ' ' + l.ay.toFixed(1) +
        'L' + (VBW_SM + 8) + ' ' + l.ly.toFixed(1) + 'H' + (VBW_SM + 34) + '"/>';
    }).join('');

    var svg = '<svg class="xv-svg" viewBox="0 0 ' + VBW + ' ' + VBH + '" role="img" aria-label="Exploded illustration of the ' +
        esc(A.Promo.shortName(p)) + ': ' + esc(list.map(function (l) { return l.title + ' ' + l.value; }).join(', ')) + '">' + defs +
      '<g class="xv-shadow"><ellipse cx="' + (OX + 50) + '" cy="' + (OY + 236) + '" rx="300" ry="54"/></g>' +
      layer('base', base) + layer('battery', battery, true) + layer('board', board, true) +
      layer('cooling', cooling, true) + layer('deck', lid + deck) +
      '<g class="xv-lines">' + lines + '</g></svg>';
    return { svg: svg, labels: list };
  }

  /* ---- brand colour for a laptop, unless config.js names one ---- */
  function themeFor(p, wanted) {
    if (wanted && A.Promo.themes.indexOf(wanted) !== -1) { return wanted; }
    return { Asus: 'red', MSI: 'red', Lenovo: 'blue', HP: 'blue', Dell: 'emerald', Acer: 'emerald', Gigabyte: 'gold' }[p.brand] || 'violet';
  }
  function tabName(p) {
    return A.Promo.shortName(p).replace(/\b(Gaming|AI|Laptop|Notebook)\b/gi, '').replace(/\s+/g, ' ').trim();
  }
  /* enough named parts to be worth taking apart */
  function worthIt(p) {
    var x = C.parts(p);
    return !!(p && p.category === 'laptops' && x.cpu && x.ssd && (x.gpu || x.ram) && x.display);
  }

  var uidN = 0;

  function inside(host, list, opts) {
    host = typeof host === 'string' ? document.querySelector(host) : host;
    opts = opts || {};
    if (!host) { return false; }
    var items = (list || []).map(function (it) {
      var p = C.byId(it.id);
      return p && C.inStock(p) && worthIt(p) ? { p: p, theme: themeFor(p, it.theme) } : null;
    }).filter(Boolean);
    if (!items.length) { return false; }

    var cur = 0, uid = 'xv' + (++uidN);
    var tabs = items.length > 1
      ? '<div class="xv-tabs" role="tablist" aria-label="Choose a laptop">' + items.map(function (it, i) {
          return '<button type="button" role="tab" class="xv-tab" data-i="' + i + '" aria-selected="' + (i ? 'false' : 'true') + '">' +
            '<span class="xv-tab-img">' + A.imgTag(it.p.images[0], '') + '</span>' +
            '<span class="xv-tab-name">' + esc(tabName(it.p)) + '</span></button>';
        }).join('') + '</div>'
      : '';
    host.innerHTML = '<div class="xv promo">' + tabs +
      '<div class="xv-grid"><div class="xv-info" aria-live="polite"></div>' +
      '<div class="xv-stage" style="--e:0"><div class="xv-draw"></div><div class="xv-labels"></div></div></div>' +
      '<ol class="xv-legend"></ol>' +
      '<p class="xv-note">Illustration. The parts and specifications come from the product listing.</p></div>';

    var box = host.querySelector('.xv'), stage = box.querySelector('.xv-stage');
    var small = window.matchMedia ? window.matchMedia('(max-width: 760px)') : { matches: false };
    var e = still ? 1 : 0, tween = null;

    function setE(v) {
      e = v;
      stage.style.setProperty('--e', v.toFixed(4));
      var open = v > 0.96;
      if (open !== stage.classList.contains('is-open')) { stage.classList.toggle('is-open', open); }
    }
    function fitView() {
      var svg = stage.querySelector('svg');
      var w = small.matches ? VBW_SM : VBW;
      stage.style.setProperty('--vbw', w);
      if (svg) { svg.setAttribute('viewBox', '0 0 ' + w + ' ' + VBH); }
    }

    function render(i) {
      cur = i;
      var it = items[i], p = it.p, d = drawing(p, uid + '-' + i), off = C.discountPct(p);
      A.Promo.themes.forEach(function (t) { box.classList.remove('promo--' + t); });
      box.classList.add('promo--' + it.theme);
      stage.querySelector('.xv-draw').innerHTML = d.svg;
      stage.querySelector('.xv-labels').innerHTML = d.labels.map(function (l) {
        return '<div class="xv-label" style="--k:' + l.n + ';--y:' + (l.ly / VBH).toFixed(4) + '">' +
          '<b>' + l.n + '</b><span><small>' + esc(l.title) + '</small>' + esc(l.value) + '</span></div>';
      }).join('');
      box.querySelector('.xv-legend').innerHTML = d.labels.map(function (l) {
        return '<li><b>' + l.n + '</b><span><small>' + esc(l.title) + '</small>' + esc(l.value) + '</span></li>';
      }).join('');
      var href = 'product.html?p=' + encodeURIComponent(p.slug);
      box.querySelector('.xv-info').innerHTML =
        A.Promo.kicker((opts.kicker || 'Look inside') + ' · ' + p.brand) +
        '<h3 class="xv-title">' + (opts.single ? 'Every part of this laptop, laid out' : '<a href="' + href + '">' + esc(tabName(p)) + '</a>') + '</h3>' +
        '<p class="xv-sub">' + (still ? 'Here it is taken apart.' : 'Scroll and watch it come apart.') +
          ' Every part is labelled from ' + (opts.single ? 'this' : 'its') + ' listing.</p>' +
        (opts.single ? '' :
          '<div class="xv-price">' + A.Promo.price(p) + (off >= 5 ? '<span class="hb-off">−' + off + '%</span>' : '') + '</div>' +
          '<ul class="xv-chips">' + C.keySpecs(p).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
          '<div class="xv-actions">' +
            '<button class="promo-cta" type="button" data-add="' + esc(p.id) + '">' + icons.cart + ' Add to cart</button>' +
            '<a class="xv-more" href="' + href + '">Full details <span aria-hidden="true">→</span></a>' +
          '</div>') +
        (still ? '' : '<button class="xv-replay" type="button"><span aria-hidden="true">↻</span> Put it together and take it apart again</button>');
      fitView();
      each(box.querySelectorAll('.xv-tab'), function (b, k) { b.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
      setE(e);
    }

    /* play the explosion over time (a new laptop picked, or "again") */
    function play(from) {
      if (still) { return; }
      var t0 = 0, dur = 1700;
      tween = true;
      setE(from);
      function step(t) {
        if (!t0) { t0 = t; }
        var k = Math.min(1, (t - t0) / dur);
        var v = from + (1 - from) * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
        setE(v);
        if (k < 1) { requestAnimationFrame(step); } else { tween = null; }
      }
      requestAnimationFrame(step);
    }

    /* the scroll position drives the explosion: closed as it comes into
       view, fully apart a little before its middle reaches the middle of the window */
    var raf = 0;
    function queue() { if (!raf) { raf = requestAnimationFrame(onScroll); } }
    function onScroll() {
      raf = 0;
      if (!box.isConnected) { window.removeEventListener('scroll', queue); window.removeEventListener('resize', onScroll); return; }
      if (tween || still) { return; }
      var r = stage.getBoundingClientRect(), vh = window.innerHeight || 800;
      var k = Math.min(1, Math.max(0, (vh * 0.96 - (r.top + r.height * 0.5)) / (vh * 0.38)));
      setE(k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
    }

    render(0);
    if (!still) {
      window.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', onScroll);
      onScroll();
    } else {
      setE(1);
    }
    if (small.addEventListener) { small.addEventListener('change', fitView); } else if (small.addListener) { small.addListener(fitView); }

    box.addEventListener('click', function (ev) {
      var tab = ev.target.closest('.xv-tab');
      if (tab) {
        var i = parseInt(tab.getAttribute('data-i'), 10);
        if (i !== cur) { render(i); play(0); }
        return;
      }
      if (ev.target.closest('.xv-replay')) { play(0); }
    });
    /* arrow keys move between the laptop tabs */
    box.addEventListener('keydown', function (ev) {
      var tab = ev.target.closest('.xv-tab');
      if (!tab || (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft')) { return; }
      var n = (cur + (ev.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
      render(n); play(0);
      box.querySelectorAll('.xv-tab')[n].focus();
    });
    return true;
  }

  /* ---------------------------------------------------------------- boot */
  counters();
  reveal();
  pointer();
  progress();

  return { inside: inside, worthIt: worthIt, themeFor: themeFor, countUp: countUp };
})();
