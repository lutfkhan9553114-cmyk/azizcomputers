/* ==========================================================================
   THE SHOWROOM — top of the homepage
   --------------------------------------------------------------------------
   Loaded by index.html after fx.js. Set up in config.js -> showroom and in
   products.js (shelf: true on the laptops that stand on the wall).

     Welcome screen  its markup and first styles are in index.html, so it
                     shows at once; this file waits for the wall's photos,
                     then leaves through the triangle inside the "A"
     The wall        one column per brand, three aluminium shelves each;
                     the section stays put while scrolling down moves the
                     wall right to left. Moving sideways does the same: a
                     sideways swipe (trackpad or finger), Shift + wheel,
                     dragging with the mouse, or the arrow keys
     The showcase    the wall's last panel: the 3D laptop coming out of its
                     box (showroom-3d.js, fetched only when the visitor
                     gets close to it, with three.js)
     Glass buttons   small see-through logo, search, cart and menu buttons
                     floating over the showroom; the normal header follows
                     the showroom in the page

   Visitors whose device asks for less motion get no welcome screen, a wall
   they swipe sideways, and the showcase already taken apart.
   ========================================================================== */

var Showroom = (function () {
  'use strict';

  var A = window.App;
  var section = document.getElementById('showroom');
  var I = window.Intro;
  if (!section || !A || typeof storeConfig === 'undefined') {
    if (I) { I.owned = true; I.free(); }
    return null;
  }

  var C = A.Catalog, esc = A.esc, icons = A.icons;
  var cfg = storeConfig.showroom || {};
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var still = mq('(prefers-reduced-motion: reduce)');
  var pin = section.querySelector('.sr-pin');
  var track = document.getElementById('sr-track');
  var light = section.querySelector('.sr-light');
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var lower = function (s) { return String(s || '').toLowerCase(); };
  var scrollY = function () { return window.scrollY || window.pageYOffset || 0; };

  if (cfg.enabled === false) {
    section.parentNode.removeChild(section);
    if (I) { I.owned = true; I.free(); }
    return null;
  }

  /* ------------------------------------------------------------------ names */
  /* "ASUS ROG Strix G18 G815LW Gaming Laptop, 18" 2.5K..." -> "ROG Strix G18":
     the brand's logo is already above the column. */
  function shortName(p) {
    var n = String((Variants.has(p) && p.groupName) || p.name || '').replace(/[®™]/g, '').replace(/\s+/g, ' ').trim();
    var brand = String(p.brand || '');
    n = n.replace(/^(?:\((?:Upgraded|Renewed)\)|Newest|New|Latest)\s+/i, '');
    if (brand && lower(n).indexOf(lower(brand) + ' ') === 0) { n = n.slice(brand.length + 1); }
    n = n.replace(/^\((?:Upgraded|Renewed)\)\s+/i, '');
    n = n.replace(/^20\d\d\s+(?=[a-z])/i, '');   /* "2026 MacBook Pro": the year is not the model */
    n = n.split(/\s*[,|–—(]\s*|\s+-\s+|\s+with\s+/i)[0];
    n = n.replace(/\s+(?:\d{4}\s+)?(?:(?:Gaming|Business|AI\+?|Touch|Slim|Thin)\s+)*(?:Laptop|Notebook|Computer)\b.*$/i, '');
    n = n.replace(/\s+(?:2-in-1|Copilot\+? PC|Intel|AMD|NVIDIA|Core|Ryzen)\b.*$/i, '');
    n = n.replace(/\s+\d{1,2}(?:\.\d)?(?:["″”]|-?inch).*$/i, '');
    /* model codes (G815LW, 16IAX10, B2HWFK) mean little to a shopper */
    n = n.split(' ').filter(function (w, i) { return i === 0 || !(w.length >= 5 && /\d/.test(w) && /[a-z]/i.test(w)); }).join(' ');
    if (n.length > 26) {
      var words = n.split(' '), out = '';
      for (var i = 0; i < words.length && (out + ' ' + words[i]).trim().length <= 26; i++) { out = (out + ' ' + words[i]).trim(); }
      n = out || n.slice(0, 26);
    }
    /* "14 Plus" alone reads oddly: keep the brand when the name starts with a number */
    return /^\d/.test(n) ? brand + ' ' + n : n;
  }

  /* --------------------------------------------------------- brand logos */
  /* These have a white version (name-dark.svg) for dark backgrounds; the
     others are shown in white by a filter. */
  var WHITE_LOGO = { asus: 1, msi: 1, hp: 1, razer: 1 };
  function brandLogo(brand) {
    var map = typeof brandLogos !== 'undefined' ? brandLogos : {};
    var key = Object.keys(map).filter(function (k) { return lower(k) === lower(brand); })[0];
    var src = key && map[key];
    if (!src) { return null; }
    var white = WHITE_LOGO[lower(brand)] && /\.svg$/.test(src);
    return { src: white ? src.replace(/\.svg$/, '-dark.svg') : src, mono: !white };
  }

  /* --------------------------------------------------------------- the wall */
  function columns() {
    var order = (cfg.brands || []).map(lower), by = {}, keys = [];
    C.all().forEach(function (p) {
      if (!p.shelf || p.stock === 0) { return; }
      var b = lower(p.brand);
      if (!by[b]) { by[b] = []; keys.push(b); }
      if (by[b].length < 3) { by[b].push(p); }
    });
    keys.sort(function (a, b) {
      var x = order.indexOf(a), y = order.indexOf(b);
      return (x < 0 ? 99 : x) - (y < 0 ? 99 : y);
    });
    return keys.map(function (k) { return { brand: by[k][0].brand, items: by[k] }; });
  }

  var NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  var cols = columns();
  var count = cols.reduce(function (n, c) { return n + c.items.length; }, 0);

  (function words() {
    var t = document.getElementById('sr-title'), x = document.getElementById('sr-text');
    if (cfg.title && t) { t.textContent = cfg.title; }
    if (cfg.text && x && count) {
      x.textContent = cfg.text.replace(/\{count\}/g, count).replace(/\{brands\}/g, NUM[cols.length] || cols.length);
    }
  })();

  track.insertAdjacentHTML('beforeend', cols.map(function (col, c) {
    var logo = brandLogo(col.brand);
    return '<div class="sr-col" style="--c:' + c + '">' +
      '<div class="sr-brand">' + (logo
        ? '<img src="' + esc(logo.src) + '" alt="' + esc(col.brand) + '"' + (logo.mono ? ' class="is-mono"' : '') + '>'
        : '<b>' + esc(col.brand) + '</b>') + '</div>' +
      col.items.map(function (p) {
        var src = 'assets/images/shelf/' + encodeURIComponent(p.id) + '.webp';
        /* a url() inside a CSS variable is read against the stylesheet that uses it, so give the full address */
        var abs = new URL(src, document.baseURI).href;
        return '<div class="sr-shelf"><a class="sr-item" href="product.html?p=' + encodeURIComponent(p.slug) + '">' +
          '<span class="sr-lap" style="--img:url(&quot;' + esc(abs) + '&quot;)">' +
            '<img src="' + src + '" alt="" decoding="async" data-photo="' + esc((p.images || [])[0] || '') + '"></span>' +
          '<span class="sr-plank" aria-hidden="true"><i class="sr-under"></i><i class="sr-top"></i>' +
            '<i class="sr-end sr-end-l"></i><i class="sr-end sr-end-r"></i><i class="sr-front"></i><i class="sr-glint"></i></span>' +
          '<span class="sr-name">' + esc(shortName(p)) + '</span>' +
        '</a></div>';
      }).join('') +
    '</div>';
  }).join(''));

  /* A laptop without a saved cut-out (npm run shelf-photos): its product photo is cut out here, in the
     browser (cutout.js), so it stands on the shelf like the others. Only when the photo can't be read
     (its host refuses) or has no plain white background does it stand on a small lit plinth. */
  function plinth(img, photo) {
    img.parentNode.classList.add('is-photo');
    img.parentNode.style.removeProperty('--img');
    img.src = photo;
  }
  function cutOut(img, photo) {
    var pic = new Image();
    pic.crossOrigin = 'anonymous';
    pic.decoding = 'async';
    pic.onerror = function () { plinth(img, photo); };
    pic.onload = function () {
      try {
        var sc = Math.min(1, 1260 / Math.max(pic.naturalWidth, 1));
        var w = Math.max(1, Math.round(pic.naturalWidth * sc)), h = Math.max(1, Math.round(pic.naturalHeight * sc));
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        var cx = cv.getContext('2d');
        cx.drawImage(pic, 0, 0, w, h);
        var res = window.AzizCutout.cut(cx.getImageData(0, 0, w, h).data, w, h);
        if (!res) { plinth(img, photo); return; }
        cv.width = res.w; cv.height = res.h;
        var data = cx.createImageData(res.w, res.h);
        data.data.set(res.rgba);
        cx.putImageData(data, 0, 0);
        var url = cv.toDataURL('image/webp', 0.9);
        if (url.indexOf('data:image/webp') !== 0) { url = cv.toDataURL('image/png'); }
        img.parentNode.style.setProperty('--img', 'url("' + url + '")');
        img.src = url;
      } catch (e) { plinth(img, photo); }
    };
    /* Amazon serves the same photo larger when asked: a sharper cut-out */
    pic.src = /media-amazon\.com\/images\/I\//.test(photo) ? photo.replace(/\/([^/.]+)\.[^/]*$/, '/$1._AC_SL1000_.jpg') : photo;
  }
  each(track.querySelectorAll('.sr-lap img'), function (img) {
    img.addEventListener('error', function () {
      var photo = img.getAttribute('data-photo');
      if (!photo || img.src.indexOf(photo) > -1 || img.src.indexOf('data:') === 0) { return; }
      if (window.AzizCutout && document.createElement('canvas').getContext) { cutOut(img, photo); }
      else { plinth(img, photo); }
    }, { once: true });
  });

  /* ---------------------------------------------------------- the showcase */
  var prod = cfg.showcase && C.byId(cfg.showcase);
  if (prod && (prod.category !== 'laptops' || prod.stock === 0)) { prod = null; }
  var showEl = null, stageEl = null, barEl = null, parts = prod ? C.parts(prod) : {};
  var STAGES = [];
  if (prod) {
    var nm = shortName(prod), logo = brandLogo(prod.brand);
    STAGES = [
      [0, 'Sealed, the way it reaches our counter.'],
      [0.18, 'The lid comes up, and out it comes.'],
      [0.5, parts.display ? 'Screen up: ' + parts.display + '.' : 'Screen up, keyboard lit.'],
      [0.6, 'All the way round: vents, ports and the light bar.'],
      [0.76, 'Inside: every part, labelled from its spec sheet.'],
      [0.93, prod.stock > 0 ? 'In stock at our shop in Bur Dubai.' : 'Ask us when the next one lands.']
    ];
    showEl = document.createElement('div');
    showEl.className = 'sr-show';
    showEl.id = 'sr-show';
    var facts = ['cpu', 'gpu', 'ram', 'ssd', 'display', 'keyboard'].filter(function (k) { return parts[k]; });
    showEl.innerHTML =
      '<div class="sr-show-fallback"><img src="assets/images/shelf/' + encodeURIComponent(prod.id) + '.webp" alt="" decoding="async"></div>' +
      '<canvas aria-hidden="true"></canvas>' +
      '<div class="sr-labels" aria-hidden="true"></div>' +
      '<div class="sr-show-head">' +
        (logo ? '<img src="' + esc(logo.src) + '" alt="' + esc(prod.brand) + '"' + (logo.mono ? ' style="filter:brightness(0) invert(1)"' : '') + '>' : '') +
        '<h3>' + esc(nm) + '</h3>' +
        '<p class="sr-stage">' + esc(STAGES[0][1]) + '</p>' +
        (facts.length ? '<ul class="sr-only">' + facts.map(function (k) { return '<li>' + esc(parts[k]) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>' +
      '<div class="sr-show-foot">' +
        '<span class="sr-progress" aria-hidden="true"><b></b></span>' +
        '<a class="sr-show-cta" href="product.html?p=' + encodeURIComponent(prod.slug) + '">See the ' + esc(nm) +
          ' <em>' + esc(A.money(C.price(prod))) + '</em></a>' +
      '</div>';
    track.appendChild(showEl);
    stageEl = showEl.querySelector('.sr-stage');
    barEl = showEl.querySelector('.sr-progress b');
  }

  var stageAt = 0;
  function stage(t) {
    if (!stageEl) { return; }
    var i = 0;
    for (var k = 0; k < STAGES.length; k++) { if (t >= STAGES[k][0]) { i = k; } }
    if (i !== stageAt) {
      stageAt = i;
      stageEl.classList.add('is-swap');
      clearTimeout(stage.tm);
      stage.tm = setTimeout(function () { stageEl.textContent = STAGES[stageAt][1]; stageEl.classList.remove('is-swap'); }, 220);
    }
    showEl.classList.toggle('is-end', t > 0.9);
    if (barEl) { barEl.style.setProperty('--p', t.toFixed(3)); }
  }

  /* ------------------------------------------- 3D: fetched when it is near */
  var show3d = null, loading = false;
  function webgl() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }
  function load3d() {
    if (loading || !showEl) { return; }
    loading = true;
    if (/[?&]no3d\b/.test(location.search) || !webgl()) { showEl.classList.add('is-flat'); return; }
    var url = new URL('assets/js/showroom-3d.js' + (window.assetV ? '?v=' + window.assetV : ''), document.baseURI).href;
    /* import() through Function so browsers too old for it still run the rest */
    var get;
    try { get = new Function('u', 'return import(u)'); } catch (e) { showEl.classList.add('is-flat'); return; }
    get(url).then(function (m) {
      show3d = m.createShowcase({
        host: showEl,
        canvas: showEl.querySelector('canvas'),
        labels: showEl.querySelector('.sr-labels'),
        product: prod,
        parts: parts,
        still: still,
        small: window.innerWidth < 760,
        logo: brandLogo(prod.brand),
        onReady: function () { showEl.classList.add('is-ready'); }
      });
      if (still) { show3d.setProgress(1, true); stage(1); }
      kick();
    }).catch(function (e) {
      if (window.console) { console.warn('Showroom: the 3D showcase could not start.', e); }
      showEl.classList.add('is-flat');
    });
  }

  /* --------------------------------------------- scroll: wall and showcase */
  var st = { y0: 0, wd: 0, sd: 0, vw: 0, vh: 0, x: 0, last: 0, show: 0, snap: true, showLeft: 0 };
  var raf = 0, inView = false;
  var held = false;      /* the wall is being dragged: it follows the hand closely */
  var views = [], depth = 0;   /* each column, and how far its shelves stick out: see turn() */

  function measure() {
    st.vw = pin.clientWidth;
    st.vh = pin.clientHeight;
    if (showEl) { showEl.style.width = st.vw + 'px'; }
    if (still) {
      section.style.setProperty('--sr-track-w', track.scrollWidth + 'px');
      return;
    }
    st.wd = Math.max(0, track.offsetWidth - st.vw);
    st.sd = showEl ? Math.round(st.vh * (st.vw < 760 ? 3 : 3.6)) : 0;
    section.style.height = (st.vh + st.wd + st.sd) + 'px';
    st.y0 = section.getBoundingClientRect().top + scrollY();
    st.showLeft = showEl ? showEl.offsetLeft : 0;
    views = [];
    each(track.querySelectorAll('.sr-col'), function (el) {
      views.push({ left: el.offsetLeft, w: el.offsetWidth, off: null,
        names: el.querySelectorAll('.sr-name'), glints: el.querySelectorAll('.sr-glint') });
    });
    depth = parseFloat(getComputedStyle(section).getPropertyValue('--sr-depth')) || 0;
    st.snap = true;
  }

  /* What changes with the angle a column is seen from, as the wall goes past:
     - the ceiling light in the shelves' metal edge stays where the visitor stands, so it slides along
     - a name hangs at the shelf's front edge while its laptop stands in the middle: without a nudge the
       two drift apart towards the sides of the screen (1500 is the perspective of .sr-pin)
     Only columns on screen, and only transforms set on the elements themselves: going through CSS
     variables here made the browser repaint every shelf and halved the frame rate. */
  function turn() {
    var lean = depth / 2 / (1500 - depth / 2);
    for (var i = 0; i < views.length; i++) {
      var v = views[i], x = v.left + st.x;
      if (x > st.vw + 60 || x + v.w < -60) { continue; }
      var off = st.vw / 2 - (x + v.w / 2);   /* how far the column is from the middle of the screen */
      if (v.off !== null && Math.abs(off - v.off) < 0.5) { continue; }
      v.off = off;
      var name = 'translate3d(' + (off * lean).toFixed(2) + 'px,0,' + depth + 'px)';
      var glint = 'translate3d(' + (clamp(off / (st.vw / 2), -1, 1) * v.w * 0.2).toFixed(2) + 'px,0,' + (depth + 0.4) + 'px)';
      for (var k = 0; k < v.names.length; k++) { v.names[k].style.transform = name; v.glints[k].style.transform = glint; }
    }
  }

  function frame(now) {
    raf = 0;
    var y = scrollY() - st.y0;
    var wt = st.wd ? clamp(y / st.wd, 0, 1) : 0;
    st.show = st.sd ? clamp((y - st.wd) / st.sd, 0, 1) : 0;
    var tx = -wt * st.wd;
    var dt = st.last ? Math.min(50, now - st.last) : 16.7;
    st.last = now;
    if (st.snap) { st.x = tx; st.snap = false; }
    else {
      st.x += (tx - st.x) * (1 - Math.pow(held ? 0.45 : 0.8, dt / 16.7));
      if (Math.abs(tx - st.x) < 0.25) { st.x = tx; }
    }
    track.style.transform = 'translate3d(' + st.x.toFixed(2) + 'px,0,0)';
    turn();
    if (showEl) {
      if (!loading && (wt > 0.2 || st.show > 0)) { load3d(); }
      var seen = st.showLeft + st.x < st.vw;
      if (show3d) { show3d.setActive(inView && seen); show3d.setProgress(st.show); }
      stage(st.show);
    }
    if (inView) { raf = requestAnimationFrame(frame); }
  }
  function kick() { if (!raf && !still) { raf = requestAnimationFrame(frame); } }

  /* --------------------------------------------- moving the wall sideways */
  /* Everything sideways turns into page scroll, the one thing that moves the wall, so a visitor can mix
     scrolling down and swiping sideways as they like. */
  function sideways() {
    var want = null;       /* where we asked the page to be: the browser rounds it, so small steps would get lost */
    var fling = 0, down = null, justDragged = 0;

    function goTo(y) {
      try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); }
    }
    /* is the wall the thing on screen? (false once the page below has come up) */
    function standing() {
      var y = scrollY() - st.y0;
      return y > -2 && y < st.wd + st.sd + 2;
    }
    function walk(dx) {
      var y = scrollY(), end = st.y0 + st.wd + st.sd;
      if (want === null || Math.abs(want - y) > 2) { want = y; }
      var to = clamp(want + dx, st.y0, end);
      if (to === want) { return false; }
      want = to;
      goTo(to);
      kick();
      return true;
    }
    function stop() { if (fling) { cancelAnimationFrame(fling); fling = 0; } }

    /* trackpads, tilting wheels and Shift + wheel */
    pin.addEventListener('wheel', function (e) {
      if (e.ctrlKey) { return; }   /* zooming */
      var dx = e.deltaX, dy = e.deltaY;
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      stop();
      if (Math.abs(dx) <= Math.abs(dy) || !standing()) { return; }
      /* also at either end of the wall: there the browser would go back a page */
      e.preventDefault();
      walk(dx * (e.deltaMode === 1 ? 32 : (e.deltaMode === 2 ? st.vw : 1)));
    }, { passive: false });

    /* a finger, or the mouse button held down. The page keeps up-and-down swipes for itself
       (touch-action in showroom.css) and hands us the sideways ones. */
    pin.addEventListener('pointerdown', function (e) {
      stop();
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) { return; }
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, t: e.timeStamp, v: 0, on: false };
    });
    window.addEventListener('pointermove', function (e) {
      if (!down || e.pointerId !== down.id) { return; }
      if (!down.on) {
        var mx = Math.abs(e.clientX - down.x), my = Math.abs(e.clientY - down.y);
        if (Math.max(mx, my) < 7) { return; }
        if (mx <= my || !standing()) { down = null; return; }
        down.on = held = true;
        down.last = e.clientX;
        down.t = e.timeStamp;
        section.classList.add('is-held');
        try { pin.setPointerCapture(down.id); } catch (x) { /* it has just been let go */ }
        return;
      }
      var dx = down.last - e.clientX, dt = Math.max(1, e.timeStamp - down.t);
      down.last = e.clientX;
      down.t = e.timeStamp;
      down.v = down.v * 0.6 + (dx / dt) * 0.4;
      /* the showcase is a long scene: one swipe carries it further than the wall */
      walk(dx * (scrollY() - st.y0 >= st.wd ? 2 : 1));
    });
    function release(e) {
      if (!down || e.pointerId !== down.id) { return; }
      var d = down;
      down = null;
      if (!d.on) { return; }
      held = false;
      section.classList.remove('is-held');
      justDragged = Date.now();
      if (e.type === 'pointercancel' || e.timeStamp - d.t > 90 || Math.abs(d.v) < 0.08) { return; }
      /* it keeps rolling for a moment, as a phone's own scrolling does */
      var v = clamp(d.v, -4, 4), last = performance.now();
      fling = requestAnimationFrame(function roll(now) {
        var dt = clamp(now - last, 0, 50);
        last = now;
        /* the first frame can come with no time passed yet: that is not the end of the wall */
        var go = !dt || walk(v * dt * (scrollY() - st.y0 >= st.wd ? 2 : 1));
        v *= Math.exp(-dt / 340);
        fling = go && Math.abs(v) > 0.02 ? requestAnimationFrame(roll) : 0;
      });
    }
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    /* letting go over a laptop is the end of a drag, not a click on it */
    pin.addEventListener('click', function (e) {
      if (Date.now() - justDragged < 80) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    pin.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* left and right arrows: one column at a time */
    document.addEventListener('keydown', function (e) {
      var dir = e.key === 'ArrowRight' ? 1 : (e.key === 'ArrowLeft' ? -1 : 0);
      if (!dir || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !standing()) { return; }
      var t = e.target;
      if (t !== document.body && t !== document.documentElement && !section.contains(t)) { return; }
      stop();
      e.preventDefault();
      walk(dir * (views.length > 1 ? views[1].left - views[0].left : st.vw * 0.5));
    });
  }

  if (still) {
    section.classList.add('is-still');
    var hint = section.querySelector('.sr-hint');
    if (hint) { hint.lastChild.textContent = 'Scroll sideways'; }
    measure();
    if (showEl) {
      var lazy = function () { load3d(); };
      if (window.IntersectionObserver) {
        new IntersectionObserver(function (en, ob) {
          if (en[0].isIntersecting) { ob.disconnect(); lazy(); }
        }, { root: track, rootMargin: '0px 100% 0px 0px' }).observe(showEl);
      } else { window.addEventListener('load', lazy); }
    }
  } else {
    measure();
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (en) {
        inView = en[0].isIntersecting;
        if (show3d && !inView) { show3d.setActive(false); }
        if (inView) { kick(); }
      }).observe(section);
    } else { inView = true; }
    kick();
    var lastW = window.innerWidth, lastH = window.innerHeight;
    window.addEventListener('resize', function () {
      /* phones resize a little as the address bar slides away: ignore that */
      if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 140) { return; }
      lastW = window.innerWidth; lastH = window.innerHeight;
      measure();
      kick();
    });
    window.addEventListener('load', function () { measure(); kick(); });
    window.addEventListener('scroll', kick, { passive: true });

    sideways();

    /* keyboard: tabbing to a laptop brings it into view. Not when it was pressed with the mouse or a finger:
       the wall would jump away from under the pointer before the click lands. */
    var pressed = false;
    document.addEventListener('pointerdown', function () { pressed = true; }, true);
    document.addEventListener('keydown', function () { pressed = false; }, true);
    track.addEventListener('focusin', function (e) {
      if (pressed) { return; }
      var el = e.target.closest('.sr-col, .sr-head, .sr-show');
      if (!el || !st.wd) { return; }
      var want = el === showEl ? 1 : clamp((el.offsetLeft + el.offsetWidth / 2 - st.vw / 2) / st.wd, 0, 1);
      var now = clamp((scrollY() - st.y0) / st.wd, 0, 1);
      if (el === showEl || Math.abs(want - now) * st.wd > st.vw * 0.25) {
        st.snap = true;
        window.scrollTo(0, st.y0 + want * st.wd + (el === showEl ? st.sd : 0));
        kick();
      }
    });
  }

  /* a red light follows the pointer over the wall */
  if (mq('(hover: hover) and (pointer: fine)')) {
    var pm = 0, px = 0, py = 0;
    pin.addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      if (pm) { return; }
      pm = requestAnimationFrame(function () {
        pm = 0;
        var r = pin.getBoundingClientRect();
        light.style.setProperty('--mx', (px - r.left) + 'px');
        light.style.setProperty('--my', (py - r.top) + 'px');
        if (show3d) { show3d.setPointer((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height * 2 - 1)); }
      });
    });
    pin.addEventListener('pointerenter', function () { section.classList.add('has-pointer'); });
    pin.addEventListener('pointerleave', function () {
      section.classList.remove('has-pointer');
      if (show3d) { show3d.setPointer(null); }
    });
  }

  /* ------------------------------------------------ the welcome screen */
  /* The triangle inside the "A", in screen pixels: drawn large on a canvas
     in the same typeface, filled from the edges, and what stays empty is
     the counter. */
  var OPSZ = 12;   /* the A's optical size as it leaves (see .is-leaving .iw-a in index.html) */
  function counterOf(span, base) {
    var cs = getComputedStyle(span), size = 300, W = 420, H = 420, ox = 60, oy = 350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    if (!g) { return null; }
    /* drawn at OPSZ px and scaled up, so the canvas picks the same optical
       size (thicker hairlines) the A has on screen by then */
    g.scale(size / OPSZ, size / OPSZ);
    g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + OPSZ + 'px ' + cs.fontFamily;
    g.textBaseline = 'alphabetic';
    g.fillStyle = g.strokeStyle = '#000';
    g.lineWidth = 2.5 * OPSZ / size;   /* close any hairline thinner than a pixel */
    g.fillText('A', ox * OPSZ / size, oy * OPSZ / size);
    g.strokeText('A', ox * OPSZ / size, oy * OPSZ / size);
    var px = g.getImageData(0, 0, W, H).data, n = W * H, mark = new Uint8Array(n), i, x, y;
    for (i = 0; i < n; i++) { if (px[i * 4 + 3] > 40) { mark[i] = 2; } }
    var stack = [];
    for (x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x); }
    for (y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1); }
    while (stack.length) {
      i = stack.pop();
      if (mark[i]) { continue; }
      mark[i] = 1;
      x = i % W; y = (i / W) | 0;
      if (x > 0) { stack.push(i - 1); }
      if (x < W - 1) { stack.push(i + 1); }
      if (y > 0) { stack.push(i - W); }
      if (y < H - 1) { stack.push(i + W); }
    }
    var rows = {}, top = H, bottom = -1, holes = 0;
    for (i = 0; i < n; i++) {
      if (mark[i]) { continue; }
      holes++;
      x = i % W; y = (i / W) | 0;
      var r = rows[y] || (rows[y] = { a: x, b: x });
      if (x < r.a) { r.a = x; }
      if (x > r.b) { r.b = x; }
      if (y < top) { top = y; }
      if (y > bottom) { bottom = y; }
    }
    if (holes < 60 || bottom - top < 10) { return null; }
    var t = rows[top], b = rows[bottom];
    var pts = [[(t.a + t.b + 1) / 2, top], [b.b + 1, bottom + 1], [b.a, bottom + 1]];
    var box = span.getBoundingClientRect(), line = base.getBoundingClientRect().top;
    var zoom = span.offsetHeight ? box.height / span.offsetHeight : 1;
    var k = parseFloat(cs.fontSize) / size * zoom;
    return pts.map(function (p) { return [box.left + (p[0] - ox) * k, line + (p[1] - oy) * k]; });
  }
  function incenter(P) {
    var d = function (p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1]); };
    var a = d(P[1], P[2]), b = d(P[0], P[2]), c = d(P[0], P[1]), s = a + b + c;
    return [(a * P[0][0] + b * P[1][0] + c * P[2][0]) / s, (a * P[0][1] + b * P[1][1] + c * P[2][1]) / s];
  }
  /* how far to grow the screen about O until the triangle covers it */
  function coverScale(P, O, w, h) {
    var S = 1, corners = [[0, 0], [w, 0], [w, h], [0, h]];
    for (var e = 0; e < 3; e++) {
      var p = P[e], q = P[(e + 1) % 3], r = P[(e + 2) % 3];
      var len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      var nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
      if ((r[0] - p[0]) * nx + (r[1] - p[1]) * ny < 0) { nx = -nx; ny = -ny; }
      var dO = (O[0] - p[0]) * nx + (O[1] - p[1]) * ny;
      if (dO <= 0) { return 0; }
      corners.forEach(function (c) {
        var v = (c[0] - O[0]) * nx + (c[1] - O[1]) * ny;
        if (v < 0) { S = Math.max(S, -v / dO); }
      });
    }
    return S * 1.12;
  }

  function lightsOn() { section.classList.remove('is-dark'); }

  (function intro() {
    var el = document.getElementById('intro');
    if (!I || !el || !el.parentNode) { return; }
    I.owned = true;
    if (cfg.intro === false) { I.free(); return; }
    section.classList.add('is-dark');
    var mark = el.querySelector('.intro-mark');
    var imgs = Array.prototype.slice.call(track.querySelectorAll('.sr-lap img'), 0, 9);
    var waiting = imgs.length, loaded = document.readyState === 'complete', leaving = false;
    var tick = function () { waiting--; };
    imgs.forEach(function (img) {
      if (img.complete) { waiting--; } else { img.addEventListener('load', tick); img.addEventListener('error', tick); }
    });
    window.addEventListener('load', function () { loaded = true; });

    function done() {
      try { sessionStorage.setItem('aziz.intro', '1'); } catch (e) {}
      window.removeEventListener('keydown', onKey, true);
      I.free();
      measure();
      kick();
    }
    function fade() {
      lightsOn();
      el.style.transition = 'opacity .5s ease';
      el.style.opacity = '0';
      setTimeout(done, 520);
    }
    function leave(skip) {
      if (leaving) { return; }
      leaving = true;
      el.classList.add('is-loaded');
      if (skip || !I.go) { fade(); return; }
      var P = null;
      try { P = counterOf(document.getElementById('intro-a'), document.getElementById('intro-base')); } catch (e) { P = null; }
      var vw = window.innerWidth, vh = window.innerHeight;
      var canClip = window.CSS && CSS.supports && CSS.supports('clip-path', 'path(evenodd, "M0 0H1V1Z")');
      if (!P || !canClip) {
        el.classList.add('is-leaving');
        setTimeout(fade, 350);
        return;
      }
      el.classList.add('is-leaving');
      /* the A thickens, grows a little and glides to the middle... */
      var O = incenter(P), mr = mark.getBoundingClientRect();
      mark.style.transformOrigin = (O[0] - mr.left).toFixed(1) + 'px ' + (O[1] - mr.top).toFixed(1) + 'px';
      mark.style.transform = 'translate(' + (vw / 2 - O[0]).toFixed(1) + 'px,' + (vh / 2 - O[1]).toFixed(1) + 'px) scale(1.35)';
      settled(function () {
        try { P = counterOf(document.getElementById('intro-a'), document.getElementById('intro-base')); } catch (e) { P = null; }
        var S = P ? coverScale(P, O = incenter(P), vw, vh) : 0;
        if (!S) { fade(); return; }
        /* ...its triangle opens onto the wall, and the view flies through it */
        var f = function (v) { return v.toFixed(1); };
        el.style.clipPath = 'path(evenodd, "M0 0H' + vw + 'V' + vh + 'H0Z M' + f(P[0][0]) + ' ' + f(P[0][1]) +
          'L' + f(P[1][0]) + ' ' + f(P[1][1]) + 'L' + f(P[2][0]) + ' ' + f(P[2][1]) + 'Z")';
        el.style.transformOrigin = f(O[0]) + 'px ' + f(O[1]) + 'px';
        lightsOn();
        var t0 = performance.now(), dur = 1350, logS = Math.log(S);
        (function fly(now) {
          var p = clamp((now - t0) / dur, 0, 1);
          var e = p * p * (1.6 - 0.6 * p);
          el.style.transform = 'scale(' + Math.exp(logS * e).toFixed(4) + ')';
          if (p < 1) { requestAnimationFrame(fly); } else { done(); }
        })(t0);
      });
    }
    /* the triangle is measured once the A has finished gliding and thickening: on a slow or busy device
       a fixed wait can catch it half way, and the hole would open beside the letter */
    function settled(cb) {
      var called = false;
      var go = function () { if (!called) { called = true; cb(); } };
      setTimeout(go, 1800);
      var list = [];
      try {
        list = mark.getAnimations ? mark.getAnimations({ subtree: true }).filter(function (a) { return a.transitionProperty; }) : [];
      } catch (e) { list = []; }
      if (!list.length) { setTimeout(go, 950); return; }
      Promise.all(list.map(function (a) { return a.finished.catch(function () {}); })).then(function () {
        requestAnimationFrame(function () { requestAnimationFrame(go); });
      });
    }
    function onKey(e) {
      if (e.key === 'Tab' || e.key === 'Shift') { return; }
      e.preventDefault();
      leave(true);
    }
    el.addEventListener('click', function () { leave(true); });
    window.addEventListener('keydown', onKey, true);

    (function wait() {
      if (leaving) { return; }
      var now = Date.now();
      var shown = I.go ? now - I.go : 0;
      var ready = waiting <= 0 && (loaded || now - I.t0 > 3600);
      if ((I.go && shown > 2900 && ready) || now - I.t0 > 5400) { leave(false); return; }
      setTimeout(wait, 100);
    })();
  })();

  /* ------------------------------------------- see-through buttons on top */
  (function bar() {
    var b = document.createElement('div');
    b.className = 'sr-bar';
    b.innerHTML =
      '<a class="sr-glass sr-home" href="index.html" aria-label="Aziz Computers home">' +
        '<img src="' + esc(storeConfig.logo || 'assets/images/logo.png') + '" alt="" width="30" height="30"><span>Aziz Computers</span></a>' +
      '<div class="sr-acts">' +
        '<form class="sr-find" role="search" action="shop.html" method="get">' +
          '<label class="sr-only" for="sr-q">Search products</label>' +
          '<input id="sr-q" name="q" type="search" autocomplete="off" placeholder="Search laptops, parts, brands" tabindex="-1">' +
          '<button class="sr-glass" type="button" aria-label="Search" aria-expanded="false" aria-controls="sr-q">' + icons.search + '</button>' +
        '</form>' +
        '<button class="sr-glass sr-cart" type="button" aria-label="Open cart" aria-haspopup="dialog">' + icons.cart +
          '<span class="count" hidden>0</span></button>' +
        '<button class="sr-glass sr-menu" type="button" aria-label="Open menu" aria-haspopup="dialog">' + icons.menu + '</button>' +
      '</div>';
    /* before the showroom in the page, so keyboard users reach these buttons first */
    section.parentNode.insertBefore(b, section);

    var find = b.querySelector('.sr-find'), input = find.querySelector('input'), sbtn = find.querySelector('button');
    function setOpen(open) {
      find.classList.toggle('is-open', open);
      sbtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      input.tabIndex = open ? 0 : -1;
      if (open) { input.focus(); }
    }
    sbtn.addEventListener('click', function () {
      var open = find.classList.contains('is-open');
      if (open && input.value.trim()) { find.submit(); return; }
      setOpen(!open);
    });
    find.addEventListener('submit', function (e) { if (!input.value.trim()) { e.preventDefault(); } });
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); sbtn.focus(); } });
    input.addEventListener('blur', function () {
      setTimeout(function () { if (!input.value.trim() && document.activeElement !== sbtn) { setOpen(false); } }, 150);
    });

    b.querySelector('.sr-cart').addEventListener('click', function () { A.UI.openCart(); });
    /* the header's own menu button: same drawer, links and theme switch. The header itself is hidden on
       the homepage, so when the drawer closes, keyboard focus comes back here instead of to nowhere. */
    var menuBtn = b.querySelector('.sr-menu');
    menuBtn.addEventListener('click', function () {
      var m = document.getElementById('burger'), nav = document.getElementById('mobile-nav');
      if (!m) { return; }
      m.click();
      if (!nav || !window.MutationObserver) { return; }
      var mo = new MutationObserver(function () {
        if (nav.classList.contains('open')) { return; }
        mo.disconnect();
        var a = document.activeElement;
        if (!a || a === document.body || nav.contains(a)) { show(true, 'focus'); menuBtn.focus(); }
      });
      mo.observe(nav, { attributes: true, attributeFilter: ['class'] });
    });

    var badge = b.querySelector('.count');
    function syncCount() {
      var n = A.Cart && A.Cart.count ? A.Cart.count() : 0;
      badge.textContent = n;
      badge.hidden = !n;
    }
    document.addEventListener('DOMContentLoaded', function () {
      syncCount();
      var src = document.getElementById('cart-fab-count') || document.getElementById('cart-count');
      if (src && window.MutationObserver) {
        new MutationObserver(syncCount).observe(src, { childList: true, characterData: true, subtree: true, attributes: true });
      }
    });

    /* The bar is the homepage's header, out of the way until wanted. It shows on the first screen, when
       the visitor scrolls up a little, when the mouse comes near the top, and while it is in use (hovered,
       search open, focus inside). Scrolling down hides it, and so does the mouse leaving the top if the
       mouse is what brought it in. Small scroll bounces (trackpads, iOS rubber-banding) change nothing:
       only ~24px in one direction counts. */
    var on = null, why = '', lastY = window.scrollY || 0, acc = 0, mouseY = -1, t = 0;
    function pinned() {
      return b.matches(':hover') || find.classList.contains('is-open') || b.contains(document.activeElement);
    }
    function show(v, reason) {
      if (v && reason) { why = reason; }
      /* shown for something other than scrolling up: earlier scrolling must not hide it straight away */
      if (v && reason && reason !== 'up') { acc = 0; }
      if (v === on) { return; }
      on = v;
      b.classList.toggle('is-off', !on);
      document.body.classList.toggle('sr-bar-on', on);
      if (!on) { setOpen(false); why = ''; }
    }
    function update() {
      t = 0;
      var y = window.scrollY || 0, dy = y - lastY;
      lastY = y;
      if (dy && (dy > 0) !== (acc > 0)) { acc = 0; }
      acc += dy;
      b.classList.toggle('is-page', section.getBoundingClientRect().bottom <= 72);
      if (y < 60) { show(true, 'top'); return; }
      if (mouseY >= 0 && mouseY < 80) { show(true, 'mouse'); return; }
      if (acc <= -24) { show(true, 'up'); return; }
      if (pinned()) { return; }
      if (acc >= 24 || (why === 'mouse' && mouseY > 140)) { show(false); }
    }
    function later() { if (!t) { t = requestAnimationFrame(update); } }
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') { return; }
      mouseY = e.clientY;
      later();
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { mouseY = -1; });
    b.addEventListener('focusin', function () { show(true, 'focus'); });
    b.addEventListener('focusout', function () { setTimeout(later, 0); });
    update();
  })();

  return {
    shortName: shortName,
    progress: function () { return { show: st.show }; }
  };
})();
