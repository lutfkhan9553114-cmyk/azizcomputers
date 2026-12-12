/* ==========================================================================
   AZIZ COMPUTERS — TRACK YOUR ORDER (track.html)
   --------------------------------------------------------------------------
   The customer's own page for an order, straight from the orders desk:

     - find it with the order number + the last 4 digits of the phone, or
       open it from the link in the order emails (track.html?o=AZ-...&k=...)
     - "the journey": our shop -> the customer, filled up to where the order
       is now (received, confirmed, on its way / ready to collect, delivered)
       and kept live: when the shop moves it on, the page moves with it
     - once it is out: the courier, the tracking number and a button to the
       courier's own tracking page (couriers are listed in config.js)
     - once it is delivered: stars and a few words for each product. They
       show on the product page after the shop approves them.

   It talks to server.js (apiBase in config.js): POST /api/track and
   POST /api/review. The page shows no phone, email or street address.
   ========================================================================== */
(function () {
  'use strict';

  var A = App, esc = A.esc;
  var API = String(storeConfig.apiBase || '').replace(/\/+$/, '');
  var SHOP = storeConfig.businessName || 'Aziz Computers';
  var LAST = 'aziz.track.last';
  var PARTY = 'aziz.track.party';
  var FLOW = ['new', 'confirmed', 'out', 'delivered'];
  var POLL = 30000;
  var WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var S = { ref: '', key: '', order: null, lastOk: 0, timer: null, ticker: null, raf: 0, journey: null, drafts: {}, rate: 0 };

  var ICON = {
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8M7.5 5.5l9 5"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11 12 4l9 7"/><path d="M5 9.5V20h14V9.5"/><path d="m9 14.5 2 2 4-4"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v10h16V10M3 6l1.5-3h15L21 6v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M10 20v-5h4v5"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6h13v10H1zM14 9h4.5l3.5 3.5V16h-8z"/><circle cx="5.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/></svg>',
    live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>'
  };

  /* ------------------------------------------------------------ helpers */

  function $(s, root) { return (root || document).querySelector(s); }
  function $$(s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); }
  function money(n) { return A.money(n); }
  function fmt(t) {
    try {
      return new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' });
    } catch (e) { return new Date(t).toLocaleString(); }
  }
  function day(t) {
    try { return new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Dubai' }); }
    catch (e) { return new Date(t).toDateString(); }
  }
  function stars(n) { return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
  function readLast() { try { var v = JSON.parse(localStorage.getItem(LAST)); return v && v.ref && v.key ? v : null; } catch (e) { return null; } }
  function saveLast(v) { try { localStorage.setItem(LAST, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function linkOf(ref, key) { return 'track.html?o=' + encodeURIComponent(ref) + '&k=' + encodeURIComponent(key); }
  function done(o) { return !o || o.status === 'delivered' || o.status === 'cancelled'; }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) { return navigator.clipboard.writeText(text); }
    return new Promise(function (ok, no) {
      var t = document.createElement('textarea');
      t.value = text;
      t.setAttribute('readonly', '');
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      try { document.execCommand('copy'); ok(); } catch (e) { no(e); }
      t.remove();
    });
  }
  /* "ax001", "AX1", "az ax001" and "AZAX001" all mean AZ-AX001 (older orders: AZ-1A2B3C) */
  function normRef(v) {
    v = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    v = v.replace(/^(?:AZ)?AX(\d{1,2})$/, function (all, n) { return 'AX' + ('00' + n).slice(-3); });
    if (/^AZ[A-Z0-9]{4,10}$/.test(v)) { return 'AZ-' + v.slice(2); }
    if (/^[A-Z0-9]{4,10}$/.test(v)) { return 'AZ-' + v; }
    return '';
  }

  function post(path, body) {
    return fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },   // no CORS pre-check
      body: JSON.stringify(body),
      cache: 'no-store'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) {
          var e = new Error(d.error || 'Our server answered ' + r.status + '. Please try again.');
          e.status = r.status;
          e.link = !!d.link;
          throw e;
        }
        return d;
      });
    }, function () {
      throw new Error('We could not reach our server. Check your connection and try again.');
    });
  }

  /* ---------------------------------------------------- what to say */

  function words(o) {
    var n = o.first ? ', ' + o.first : '';
    var k = o.courier;
    var paid = o.payment && o.payment.paid;
    switch (o.status) {
      case 'new':
        return { t: 'We have your order' + n, s: (paid ? 'Your payment went through. ' : '') +
          'Our team is checking stock and will call or WhatsApp you to confirm.' +
          (o.payment && o.payment.id === 'transfer' ? ' Our bank details come on WhatsApp.' : '') };
      case 'confirmed':
        return { t: 'Your order is confirmed', s: o.pickup
          ? 'We are getting it ready. This page changes the moment you can collect it.'
          : 'We are packing it now. Delivery ' + (o.eta || 'soon') + ' of ordering.' };
      case 'out':
        if (o.pickup) { return { t: 'Ready to collect' + n, s: 'It is packed and waiting at our shop in Bur Dubai. Bring your order number.' }; }
        return { t: 'On its way to you' + n, s: k && k.own ? 'Our own driver is bringing it and will call you before arriving.'
          : k ? 'Handed to ' + k.name + '. Follow every move with the tracking number below.' : 'It has left our shop and is on the road.' };
      case 'delivered':
        return { t: (o.pickup ? 'Collected' : 'Delivered') + '. Enjoy it' + n + '!',
          s: (o.pickup ? 'Collected on ' : 'Delivered on ') + day((o.steps || {}).delivered || Date.now()) + '. How did we do? Rate what you bought below.' };
      default:
        return { t: 'This order was cancelled', s: 'If you did not expect this, message us on WhatsApp and we will sort it out.' };
    }
  }
  function stepNames(o) {
    return ['Order received', 'Confirmed', o.pickup ? 'Ready to collect' : 'On its way', o.pickup ? 'Collected' : 'Delivered'];
  }

  /* ======================================================== the journey */

  /* how far a cancelled order got before it stopped */
  function furthest(o) {
    var n = 0;
    FLOW.forEach(function (s, i) { if (o.steps && o.steps[s]) { n = i; } });
    return n;
  }

  function drawJourney(o, opts) {
    opts = opts || {};
    var box = $('#journey');
    var demo = !!opts.demo;
    var cancelled = !demo && o.status === 'cancelled';
    var reached = demo ? 3 : cancelled ? furthest(o) : Math.max(0, FLOW.indexOf(o.status));
    var names = stepNames(o);
    box.className = 'journey' + (demo ? ' is-demo' : '') + (cancelled ? ' is-cancelled' : '');
    if (demo) { box.setAttribute('aria-hidden', 'true'); } else { box.removeAttribute('aria-hidden'); }
    box.innerHTML =
      '<div class="j-ends" aria-hidden="true"><span>' + ICON.store + esc(SHOP) + ', Bur Dubai</span>' +
        '<span>' + ICON.pin + esc(o.pickup ? 'You, at our shop' : 'You' + (o.city ? ', ' + o.city : '')) + '</span></div>' +
      '<svg class="j-svg" aria-hidden="true" focusable="false"><defs><linearGradient id="jg" gradientUnits="userSpaceOnUse">' +
        '<stop class="jg1" offset="0"/><stop class="jg2" offset=".36"/><stop class="jg3" offset=".68"/><stop class="jg4" offset="1"/>' +
        '</linearGradient></defs><path class="j-base"/><path class="j-glow"/><path class="j-fill"/></svg>' +
      '<ol class="j-stops"' + (demo ? '' : ' aria-label="Order progress"') + '>' + names.map(function (name, i) {
        var at = !demo && o.steps && o.steps[FLOW[i]] && i <= reached ? o.steps[FLOW[i]] : 0;
        var eta = !demo && !cancelled && i === 3 && reached < 3 && !o.pickup && o.eta ? 'Expected ' + o.eta : '';
        var now = !demo && !cancelled && i === reached;
        return '<li class="j-stop" data-i="' + i + '"' + (now ? ' aria-current="step"' : '') + '>' +
          '<span class="j-dot" aria-hidden="true">' + (i + 1) + '</span>' +
          '<div><span class="j-name">' + esc(name) + '</span>' +
          (demo ? '' : '<span class="sr-only">' + (i < reached || (i === reached && !now) ? ', done' : now ? ', your order is here now' : ', not yet') + '</span>') +
          '<span class="j-time' + (eta ? ' is-eta' : '') + '">' + esc(at ? fmt(at) : eta) + '</span></div></li>';
      }).join('') + '</ol>' +
      (cancelled ? '<div class="j-stamp" aria-hidden="true">Cancelled</div>' : '') +
      '<div class="j-parcel" aria-hidden="true"><span class="j-box">' + (reached === 3 && !demo ? ICON.home : ICON.box) + '</span></div>';
    S.journey = { reached: reached, demo: demo, cancelled: cancelled, ref: o.ref };
    var from = opts.animate ? (opts.from == null || opts.from < 0 ? -1 : opts.from) : null;
    /* wait for the fonts: they move the stops a little once they load */
    var go = function () { layout(from); };
    if (document.fonts && document.fonts.ready && from !== null) {
      var once = false;
      var run = function () { if (!once) { once = true; go(); } };
      document.fonts.ready.then(run);
      setTimeout(run, 700);
    } else { go(); }
  }

  /* the route as a wave through the centre of each stop */
  function measure(box) {
    var dots = $$('.j-dot', box);
    if (dots.length !== 4) { return null; }
    var b = box.getBoundingClientRect();
    var pts = dots.map(function (d) {
      var r = d.getBoundingClientRect();
      return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top };
    });
    var axis = Math.abs(pts[3].x - pts[0].x) >= Math.abs(pts[3].y - pts[0].y) ? 'x' : 'y';
    var d = 'M ' + pts[0].x + ' ' + pts[0].y;
    var probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    var svg = $('.j-svg', box);
    svg.appendChild(probe);
    var cum = [0];
    for (var i = 1; i < pts.length; i++) {
      var p = pts[i - 1], q = pts[i], w = (i % 2 ? -1 : 1) * (axis === 'x' ? 24 : 18);
      if (axis === 'x') {
        var mx = (p.x + q.x) / 2;
        d += ' C ' + mx + ' ' + (p.y + w) + ', ' + mx + ' ' + (q.y + w) + ', ' + q.x + ' ' + q.y;
      } else {
        var my = (p.y + q.y) / 2;
        d += ' C ' + (p.x + w) + ' ' + my + ', ' + (q.x + w) + ' ' + my + ', ' + q.x + ' ' + q.y;
      }
      probe.setAttribute('d', d);
      cum.push(probe.getTotalLength());
    }
    svg.removeChild(probe);
    return { d: d, cum: cum, total: cum[cum.length - 1], axis: axis, pts: pts };
  }

  /* from: null = no animation, -1 = from our shop, 0..3 = from that stop */
  function layout(from) {
    var box = $('#journey');
    var J = S.journey;
    if (!J || !box) { return; }
    var g = measure(box);
    if (!g || !g.total) { return; }
    var grad = $('#jg', box);
    grad.setAttribute('x1', g.pts[0].x); grad.setAttribute('y1', g.pts[0].y);
    grad.setAttribute('x2', g.pts[3].x); grad.setAttribute('y2', g.pts[3].y);
    var base = $('.j-base', box), fill = $('.j-fill', box), glow = $('.j-glow', box);
    [base, fill, glow].forEach(function (p) { p.setAttribute('d', g.d); });
    [fill, glow].forEach(function (p) { p.style.strokeDasharray = g.total + ' ' + g.total; });
    var stops = $$('.j-stop', box);
    var parcel = $('.j-parcel', box);
    var target = g.cum[J.reached];
    var start = from === null ? target : from < 0 ? 0 : g.cum[Math.min(from, J.reached)];

    function place(len) {
      var off = g.total - len;
      fill.style.strokeDashoffset = off;
      glow.style.strokeDashoffset = off;
      var p = base.getPointAtLength(Math.max(0, Math.min(len, g.total)));
      var lift = g.axis === 'x' ? -42 : 0;
      parcel.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + (p.y + lift).toFixed(1) + 'px)';
      stops.forEach(function (li, i) {
        var lit = i <= J.reached && len >= g.cum[i] - 2;
        if (lit !== li.classList.contains('is-lit')) {
          li.classList.toggle('is-lit', lit);
          var dot = $('.j-dot', li);
          dot.innerHTML = lit ? ICON.check : String(i + 1);
        }
      });
    }
    function finish(animated) {
      stops.forEach(function (li, i) { li.classList.toggle('is-now', !J.demo && !J.cancelled && i === J.reached && J.reached < 3); });
      parcel.classList.add(J.reached === 3 && !J.demo ? 'is-home' : 'is-resting');
      if (animated && J.reached === 3 && !J.demo && firstParty(J.ref)) {
        var p = base.getPointAtLength(g.total);
        burst(box, p.x, p.y + (g.axis === 'x' ? -42 : 0));
      }
    }

    cancelAnimationFrame(S.raf);
    parcel.classList.remove('is-resting', 'is-home');
    parcel.classList.toggle('is-on', !J.cancelled);
    if (start === target || still) { place(target); finish(false); return; }
    var dur = J.demo ? 3400 : Math.min(2800, 900 + Math.abs(target - start) * 1.7);
    var t0 = 0;
    place(start);
    S.raf = requestAnimationFrame(function step(t) {
      if (!t0) { t0 = t; }
      var k = Math.min(1, (t - t0) / dur);
      var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      place(start + (target - start) * e);
      if (k < 1) { S.raf = requestAnimationFrame(step); } else { finish(true); }
    });
  }

  /* the little celebration, once per order on this device */
  function firstParty(ref) {
    try {
      var seen = JSON.parse(localStorage.getItem(PARTY)) || [];
      if (seen.indexOf(ref) !== -1) { return false; }
      seen.push(ref);
      localStorage.setItem(PARTY, JSON.stringify(seen.slice(-40)));
    } catch (e) { /* private mode: celebrate anyway */ }
    return true;
  }
  function burst(box, x, y) {
    if (still) { return; }
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var colours = dark ? ['#F0D999', '#D9B463', '#E0785A', '#B26BFF', '#FFFFFF'] : ['#3B7BFF', '#8B5CF6', '#EC4899', '#F59E0B', '#1B4FD8'];
    var b = document.createElement('div');
    b.className = 'j-burst';
    b.style.left = x + 'px';
    b.style.top = y + 'px';
    var html = '';
    for (var i = 0; i < 38; i++) {
      var a = Math.random() * Math.PI * 2;
      var dist = 60 + Math.random() * 110;
      html += '<i style="--c:' + colours[i % colours.length] + ';--x:' + Math.round(Math.cos(a) * dist) + 'px;--y:' +
        Math.round(Math.sin(a) * dist * 0.8 - 40) + 'px;--r:' + Math.round(200 + Math.random() * 520) + 'deg;--d:' + Math.round(Math.random() * 140) + 'ms"></i>';
    }
    b.innerHTML = html;
    box.appendChild(b);
    setTimeout(function () { b.remove(); }, 2200);
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (S.journey) { layout(null); } }, 150);
  });

  /* ========================================================= the lookup */

  function showLookup(message, prefill) {
    stopPolling();
    S.order = null;
    S.journey = null;
    document.title = 'Track your order | ' + SHOP;
    var last = readLast();
    $('#trk-top').innerHTML =
      '<div class="trk-lookup">' +
        '<div>' +
          '<h1>Where is my order?</h1>' +
          '<p class="lead">Enter your order number and the last 4 digits of your phone number. You will see where your order is right now, straight from our shop floor in Bur Dubai.</p>' +
          '<ul class="trk-points">' +
            '<li><i>' + ICON.live + '</i>Every step, the moment it happens</li>' +
            '<li><i>' + ICON.truck + '</i>The courier and tracking number once it leaves</li>' +
            '<li><i>' + ICON.star + '</i>Rate what you bought when it arrives</li>' +
          '</ul>' +
        '</div>' +
        '<form class="find-card" id="find" novalidate>' +
          '<h2>Find your order</h2>' +
          '<p class="sub">Your order number is in your confirmation email and WhatsApp message.</p>' +
          (last && last.ref !== prefill ? '<p class="find-recent"><span>Your last order on this device</span><a href="' + esc(linkOf(last.ref, last.key)) + '">' + esc(last.ref) + '</a></p>' : '') +
          '<div class="field f-ref"><label for="f-ref">Order number</label>' +
            '<input id="f-ref" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16" placeholder="AZ-AX001" value="' + esc(prefill || '') + '"></div>' +
          '<div class="field f-pin"><label for="f-pin">Last 4 digits of your phone</label>' +
            '<input id="f-pin" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0000"></div>' +
          '<button class="btn btn-gold" type="submit" id="f-go">' + ICON.search + '<span>Find my order</span></button>' +
          '<p class="find-err" id="f-err" role="alert">' + esc(message || '') + '</p>' +
          '<p class="find-note" id="f-note" role="status"></p>' +
        '</form>' +
      '</div>';
    $('#trk-body').innerHTML = '';
    drawJourney({ pickup: false, city: '', steps: {} }, { demo: true, animate: true, from: -1 });

    var ref = $('#f-ref'), pin = $('#f-pin');
    ref.addEventListener('input', function () { var p = ref.selectionStart; ref.value = ref.value.toUpperCase(); try { ref.setSelectionRange(p, p); } catch (e) { /* ignore */ } });
    pin.addEventListener('input', function () { pin.value = pin.value.replace(/\D/g, '').slice(0, 4); });
    $('#find').addEventListener('submit', find);
    /* a phone keyboard popping up on arrival is jarring: only after a problem */
    if (prefill || message) { (prefill ? pin : ref).focus({ preventScroll: true }); }
  }

  function find(e) {
    e.preventDefault();
    var ref = normRef($('#f-ref').value);
    var pin = $('#f-pin').value.replace(/\D/g, '');
    var err = $('#f-err');
    if (!ref) { err.textContent = 'Check the order number. It looks like AZ-AX001.'; $('#f-ref').focus(); return; }
    if (pin.length !== 4) { err.textContent = 'Enter the last 4 digits of the phone number you ordered with.'; $('#f-pin').focus(); return; }
    err.textContent = '';
    $('#f-ref').value = ref;
    var btn = $('#f-go');
    btn.disabled = true;
    btn.innerHTML = '<i class="spin" aria-hidden="true"></i><span>Finding your order…</span>';
    var note = $('#f-note');
    var wake = setTimeout(function () { note.className = 'find-note is-wait'; note.textContent = 'Waking up our server. The first look can take up to a minute.'; }, 5000);
    post('/api/track', { ref: ref, phone: pin }).then(function (d) {
      clearTimeout(wake);
      open(d.order, true);
    }).catch(function (x) {
      clearTimeout(wake);
      note.textContent = '';
      btn.disabled = false;
      btn.innerHTML = ICON.search + '<span>Find my order</span>';
      err.textContent = x.message;
    });
  }

  /* ========================================================== the order */

  function open(o, fresh) {
    S.ref = o.ref;
    S.key = o.key;
    S.lastOk = Date.now();
    saveLast({ ref: o.ref, key: o.key });
    try { history.replaceState(null, '', linkOf(o.ref, o.key) + (S.rate ? '&rate=' + S.rate : '') + location.hash); } catch (e) { /* file:// */ }
    var swap = function () { S.order = o; renderOrder(o); };
    if (fresh && document.startViewTransition && !still) { document.startViewTransition(swap); } else { swap(); }
    startPolling();
  }

  function renderOrder(o) {
    var w = words(o);
    document.title = o.ref + ': ' + w.t + ' | ' + SHOP;
    $('#trk-top').innerHTML =
      '<div class="trk-meta">' +
        '<span class="ref-chip">' + esc(o.ref) + '<button type="button" id="copy-ref" aria-label="Copy the order number">Copy</button></span>' +
        '<span>Placed ' + esc(fmt(o.at)) + '</span>' +
        '<span class="live-dot" id="live"' + (done(o) ? ' hidden' : '') + '><i></i><span>Live</span></span>' +
        '<button class="trk-another" type="button" id="another">Track another order</button>' +
      '</div>' +
      '<h1 class="trk-title" id="trk-title">' + esc(w.t) + '</h1>' +
      '<p class="trk-sub" id="trk-sub">' + esc(w.s) + '</p>';
    $('#copy-ref').addEventListener('click', function () {
      var b = this;
      copy(o.ref).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1600); });
    });
    $('#another').addEventListener('click', function () {
      try { history.replaceState(null, '', 'track.html'); } catch (e) { /* ignore */ }
      S.rate = 0;
      showLookup('', '');
      window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    });
    drawJourney(o, { animate: true, from: -1 });
    renderBody(o);
    /* from the "how did we do?" email: straight to the stars */
    if (o.status === 'delivered' && (S.rate || location.hash === '#review')) {
      setTimeout(function () {
        var r = $('#review');
        if (r) { r.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); }
      }, still ? 0 : 900);
    }
  }

  /* a newer copy of the order from the server */
  function update(o) {
    var before = S.order;
    if (!before || before.ref !== o.ref) { return; }
    S.order = o;
    var moved = before.status !== o.status;
    if (moved) {
      var w = words(o);
      swapText($('#trk-title'), w.t);
      swapText($('#trk-sub'), w.s);
      document.title = o.ref + ': ' + w.t + ' | ' + SHOP;
      drawJourney(o, { animate: true, from: Math.max(0, FLOW.indexOf(before.status)) });
      renderBody(o);
      var live = $('#live');
      if (live) { live.hidden = done(o); }
      A.UI.toast(o.status === 'cancelled' ? 'Update: your order was cancelled' : 'Update: ' + stepNames(o)[FLOW.indexOf(o.status)].toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); }));
    } else if (JSON.stringify(before.courier) !== JSON.stringify(o.courier)) {
      var sub = words(o).s;
      if ($('#trk-sub').textContent !== sub) { swapText($('#trk-sub'), sub); }
      renderBody(o);
    }
  }

  function swapText(el, text) {
    if (!el) { return; }
    el.textContent = text;
    el.classList.remove('is-swap');
    void el.offsetWidth;            // restart the animation
    el.classList.add('is-swap');
  }

  /* ------------------------------------------------------------ cards */

  function renderBody(o) {
    var main = o.status === 'delivered'
      ? reviewCard(o) + courierCard(o) + itemsCard(o)
      : courierCard(o) + itemsCard(o);
    $('#trk-body').innerHTML =
      '<div class="trk-grid"><div class="trk-main">' + main + '</div>' +
      '<aside class="trk-side">' + detailsCard(o) + helpCard(o) + '</aside></div>';
    wireBody(o);
  }

  function courierCard(o) {
    var delivered = o.status === 'delivered';
    if (o.pickup) {
      if (o.status !== 'out') { return ''; }
      var a = storeConfig.address || {};
      var h = (storeConfig.hours || [])[0];
      return '<section class="tcard kcard" aria-label="Where to collect it"><span class="tlabel">Collect it from</span>' +
        '<div class="kc-name">' + esc(SHOP) + '</div>' +
        '<div class="kc-own"><i>' + ICON.store + '</i><p>' + esc([a.line1, a.line2, a.city].filter(Boolean).join(', ').toLowerCase().replace(/(^|[\s,])([a-z])/g, function (m, s, c) { return s + c.toUpperCase(); })) +
          (h ? '<br>' + esc(h.day + ': ' + h.time) : '') + '</p></div>' +
        '<div class="kc-acts">' +
          (storeConfig.googleMapsUrl ? '<a class="btn btn-gold" href="' + esc(storeConfig.googleMapsUrl) + '" target="_blank" rel="noopener noreferrer">' + ICON.pin + 'Open in Maps</a>' : '') +
          '<a class="btn btn-ghost" href="tel:' + esc(storeConfig.phoneDial) + '">' + ICON.phone + 'Call the shop</a></div></section>';
    }
    if (o.status !== 'out' && !delivered) { return ''; }
    var k = o.courier;
    if (!k) {
      return delivered ? '' : '<section class="tcard kcard"><span class="tlabel">On the road</span><div class="kc-name">It has left our shop</div>' +
        '<p class="kc-note">The courier and tracking number appear here as soon as we add them. No need to refresh.</p></section>';
    }
    if (k.own) {
      return '<section class="tcard kcard"><span class="tlabel">' + (delivered ? 'Delivered by' : 'Bringing it to you') + '</span>' +
        '<div class="kc-name">Our own driver</div>' +
        '<div class="kc-own"><i>' + ICON.truck + '</i><p>' + (delivered ? 'Delivered by our own team.' :
          'They will call you on the number you gave us before arriving, so keep your phone close.') + '</p></div>' +
        (delivered ? '' : '<div class="kc-acts"><a class="btn btn-ghost" href="tel:' + esc(storeConfig.phoneDial) + '">' + ICON.phone + 'Call the shop</a></div>') +
        '</section>';
    }
    return '<section class="tcard kcard" aria-label="Courier and tracking number"><span class="tlabel">' + (delivered ? 'Delivered by' : 'Handed to') + '</span>' +
      '<div class="kc-name">' + esc(k.name) + '</div>' +
      (k.number ? '<div class="kc-num"><div><span class="tlabel">Tracking number</span><code id="kc-code">' + esc(k.number) + '</code></div>' +
        '<button class="kc-copy" type="button" id="kc-copy">' + ICON.copy + '<span>Copy</span></button></div>' : '') +
      (k.url ? '<div class="kc-acts"><a class="btn btn-gold" id="kc-go" href="' + esc(k.url) + '" target="_blank" rel="noopener noreferrer">Track with ' + esc(k.name) + ICON.out + '</a></div>' +
        '<p class="kc-note">Opens ' + esc(k.name) + '\'s own tracking page' + (k.number ? '. We copy the number for you, so you can paste it there if it does not fill in by itself.' : '.') + '</p>' : '') +
      '</section>';
  }

  function reviewCard(o) {
    var seen = {};
    var items = (o.items || []).filter(function (it) {
      if (!it.id || seen[it.id]) { return false; }
      seen[it.id] = 1;
      return true;
    });
    if (!items.length) { return ''; }
    if (S.rate && !S.drafts.__rated) {
      /* the star tapped in the email: the first product not rated yet */
      var first = items.filter(function (it) { return !(o.reviews || {})[it.id]; })[0];
      if (first) { S.drafts[first.id] = { stars: S.rate, text: '', name: o.first || '' }; }
      S.drafts.__rated = true;
    }
    return '<section class="tcard rcard" id="review" aria-labelledby="rw-title">' +
      '<h2 id="rw-title">How was it?</h2>' +
      '<p class="sub">Rate what you bought. Your review shows on the product page once we have checked it.</p>' +
      items.map(function (it, i) { return reviewItem(o, it, i); }).join('') + '</section>';
  }

  function reviewItem(o, it, i) {
    var mine = (o.reviews || {})[it.id];
    var dr = S.drafts[it.id] || (S.drafts[it.id] = { stars: 0, text: '', name: o.first || '' });
    var head = '<div class="rw-head">' + (it.image ? A.imgTag(it.image, '') : '') +
      '<div><b>' + esc(it.name) + '</b><small>' + (mine && !dr.editing ? 'Your review' : 'Tap a star to rate it') + '</small></div></div>';
    if (mine && !dr.editing) {
      return '<div class="rw" data-p="' + esc(it.id) + '">' + head +
        '<div class="rw-done' + (dr.justSent ? ' is-new' : '') + '">' +
          '<span class="st" role="img" aria-label="' + mine.stars + ' out of 5 stars">' + stars(mine.stars) + '</span>' +
          '<p>' + (mine.status === 'approved' ? 'On the product page now. Thank you!' : mine.status === 'hidden' ? 'Thank you for telling us.' : 'Thank you! It shows on the product page once we have checked it.') + '</p>' +
          (mine.status === 'pending' ? '<button type="button" data-edit>Change my review</button>' : '') +
        '</div></div>';
    }
    var v = dr.stars;
    return '<div class="rw" data-p="' + esc(it.id) + '">' + head +
      '<div class="rw-stars" role="radiogroup" aria-label="Your rating for ' + esc(it.name) + '">' +
        [1, 2, 3, 4, 5].map(function (n) {
          return '<button type="button" role="radio" data-v="' + n + '" aria-checked="' + (v === n) + '" tabindex="' + ((v ? v === n : n === 1) ? '0' : '-1') + '"' +
            ' aria-label="' + n + ' star' + (n > 1 ? 's' : '') + ', ' + WORDS[n] + '"' + (n <= v ? ' class="is-on"' : '') + '>' + ICON.starFill + '</button>';
        }).join('') +
        '<span class="rw-word" aria-hidden="true">' + (v ? WORDS[v] : '') + '</span></div>' +
      '<div class="rw-more' + (v ? ' is-open' : '') + '"><div>' +
        '<div class="field"><label for="rt-' + i + '">What stood out? (optional)</label>' +
          '<textarea id="rt-' + i + '" maxlength="1000" rows="3" placeholder="Performance, build quality, how it arrived…">' + esc(dr.text) + '</textarea></div>' +
        '<div class="field"><label for="rn-' + i + '">Show my name as</label>' +
          '<input id="rn-' + i + '" maxlength="40" autocomplete="given-name" value="' + esc(dr.name) + '"></div>' +
        '<div class="rw-row"><button class="btn btn-primary" type="button" data-send>' + (mine ? 'Update my review' : 'Post my review') + '</button>' +
          (mine ? '<button class="btn btn-ghost" type="button" data-keep>Keep the old one</button>' : '') +
          '<p class="rw-err" role="alert"></p></div>' +
      '</div></div></div>';
  }

  function itemsCard(o) {
    var rows = (o.items || []).map(function (it) {
      var href = it.slug ? 'product.html?p=' + encodeURIComponent(it.slug) : '';
      var name = esc(it.name);
      return '<li>' + A.imgTag(it.image, '') +
        '<div class="nm"><span class="nt">' + (href ? '<a href="' + href + '">' + name + '</a>' : name) + '</span>' +
          '<small>Qty ' + esc(it.qty) + (it.unit != null ? ' × ' + esc(money(it.unit)) : '') + '</small></div>' +
        '<div class="pr">' + (it.total != null ? esc(money(it.total)) : '') + '</div></li>';
    }).join('');
    return '<section class="tcard" aria-labelledby="ti-title"><h2 id="ti-title">Your order</h2>' +
      '<p class="sub">' + (o.items || []).length + ' item' + ((o.items || []).length === 1 ? '' : 's') + ', prices without VAT</p>' +
      '<ul class="titems">' + rows + '</ul>' +
      '<div class="ttot">' +
        '<div><span>Subtotal</span><span>' + esc(money(o.subtotal)) + '</span></div>' +
        (o.pickup ? '' : '<div><span>' + (o.speed === 'urgent' ? 'Urgent delivery' : 'Delivery') + '</span><span>' + (o.delivery ? esc(money(o.delivery)) : 'Free') + '</span></div>') +
        (o.vat ? '<div><span>VAT</span><span>' + esc(money(o.vat)) + '</span></div>' : '') +
        '<div class="grand"><span>Total' + (o.vat ? ' incl. VAT' : '') + '</span><span>' + esc(money(o.total)) + '</span></div>' +
      '</div></section>';
  }

  function detailsCard(o) {
    var p = o.payment || {};
    var delivered = o.status === 'delivered';
    var how = p.paid ? 'Paid online.'
      : p.id === 'cod' ? 'Pay the driver ' + money(o.total) + ' in cash when it arrives.'
        : p.id === 'transfer' ? 'Our bank details come on WhatsApp. It ships once the transfer arrives.'
          : p.id === 'store' ? 'Pay when you collect it.'
            : p.id === 'con' ? 'The driver brings a card machine.' : '';
    var chip = p.paid ? '<span class="paid-chip is-paid">Paid</span>'
      : (!delivered && o.status !== 'cancelled' ? '<span class="paid-chip is-due">Not paid yet</span>' : '');
    return '<section class="tcard" aria-labelledby="td-title"><h2 id="td-title">Details</h2><p class="sub">As you gave them at checkout.</p>' +
      '<dl class="tkv">' +
        (o.pickup
          ? '<div><dt>Collection</dt><dd>From our shop in Bur Dubai<small>We tell you when it is ready.</small></dd></div>'
          : '<div><dt>Delivering to</dt><dd>' + esc(o.city || 'Your address') + '</dd></div>' +
            '<div><dt>Delivery</dt><dd>' + (o.speed === 'urgent' ? 'Urgent' : 'Normal') + (o.eta ? '<small>' + esc(o.eta.replace(/^./, function (c) { return c.toUpperCase(); })) + ' of ordering</small>' : '') + '</dd></div>') +
        '<div><dt>Payment</dt><dd>' + esc(p.label || '') + chip + (how && !delivered ? '<small>' + esc(how) + '</small>' : '') + '</dd></div>' +
      '</dl></section>';
  }

  function helpCard(o) {
    return '<section class="tcard" aria-labelledby="th-title"><h2 id="th-title">Questions about this order?</h2>' +
      '<p class="sub">We usually reply within the hour during shop hours.</p>' +
      '<div class="help-acts">' +
        '<a class="btn btn-whatsapp" href="' + esc(A.WhatsApp.link('Hello ' + SHOP + ', about my order ' + o.ref + ':')) + '" target="_blank" rel="noopener">' + A.icons.whatsapp + 'WhatsApp us</a>' +
        '<a class="btn btn-ghost" href="tel:' + esc(storeConfig.phoneDial) + '">' + ICON.phone + 'Call ' + esc(storeConfig.phone) + '</a>' +
      '</div></section>';
  }

  /* ------------------------------------------------------------ wiring */

  function wireBody(o) {
    var c = $('#kc-copy');
    if (c) {
      c.addEventListener('click', function () {
        copy(o.courier.number).then(function () {
          c.classList.add('is-done');
          c.lastChild.textContent = 'Copied';
          setTimeout(function () { c.classList.remove('is-done'); c.lastChild.textContent = 'Copy'; }, 1800);
        }, function () { A.UI.toast('Select the number and copy it'); });
      });
    }
    var go = $('#kc-go');
    if (go && o.courier && o.courier.number) {
      /* the courier's page opens in a new tab; the number is already copied */
      go.addEventListener('click', function () { copy(o.courier.number).then(function () { A.UI.toast('Tracking number copied'); }, function () {}); });
    }
    $$('.rw').forEach(function (el) { wireReview(o, el); });
  }

  function redrawReview(o, id) {
    var el = $$('.rw').filter(function (x) { return x.getAttribute('data-p') === id; })[0];
    if (!el) { return null; }
    var items = (o.items || []);
    var idx = 0;
    var it = items.filter(function (x, i) { if (x.id === id) { idx = i; return true; } return false; })[0];
    var tmp = document.createElement('div');
    tmp.innerHTML = reviewItem(o, it, idx);
    var fresh = tmp.firstChild;
    el.parentNode.replaceChild(fresh, el);
    wireReview(o, fresh);
    return fresh;
  }

  function wireReview(o, el) {
    var id = el.getAttribute('data-p');
    var dr = S.drafts[id];
    var edit = $('[data-edit]', el);
    if (edit) {
      edit.addEventListener('click', function () {
        var mine = o.reviews[id];
        dr.editing = true;
        dr.justSent = false;
        dr.stars = mine.stars;
        dr.text = mine.text || '';
        dr.name = mine.name || dr.name;
        var f = redrawReview(o, id);
        var b = f && $('[aria-checked="true"]', f);
        if (b) { b.focus(); }
      });
      return;
    }
    var group = $('.rw-stars', el);
    if (!group) { return; }
    var btns = $$('[data-v]', group);
    var word = $('.rw-word', group);
    function paint(n) {
      btns.forEach(function (b, i) { b.classList.toggle('is-on', i < n); });
      word.textContent = n ? WORDS[n] : '';
    }
    function pick(n, focus) {
      dr.stars = n;
      btns.forEach(function (b, i) {
        b.setAttribute('aria-checked', String(i + 1 === n));
        b.tabIndex = i + 1 === n ? 0 : -1;
        b.classList.remove('is-picked');
      });
      paint(n);
      var b = btns[n - 1];
      void b.offsetWidth;
      b.classList.add('is-picked');
      if (focus) { b.focus(); }
      var more = $('.rw-more', el);
      if (!more.classList.contains('is-open')) {
        more.classList.add('is-open');
        setTimeout(function () { var t = $('textarea', el); if (t && !focus) { t.focus({ preventScroll: true }); } }, still ? 0 : 350);
      }
    }
    btns.forEach(function (b) {
      var n = Number(b.getAttribute('data-v'));
      b.addEventListener('click', function () { pick(n, false); });
      b.addEventListener('mouseenter', function () { paint(n); });
      b.addEventListener('focus', function () { paint(dr.stars || 0); });
      b.addEventListener('keydown', function (e) {
        var k = e.key;
        if (k === 'ArrowRight' || k === 'ArrowUp') { e.preventDefault(); pick(Math.min(5, (dr.stars || 0) + 1), true); }
        if (k === 'ArrowLeft' || k === 'ArrowDown') { e.preventDefault(); pick(Math.max(1, (dr.stars || 2) - 1), true); }
      });
    });
    group.addEventListener('mouseleave', function () { paint(dr.stars || 0); });
    var text = $('textarea', el), name = $('input', el);
    text.addEventListener('input', function () { dr.text = text.value; });
    name.addEventListener('input', function () { dr.name = name.value; });
    var keep = $('[data-keep]', el);
    if (keep) { keep.addEventListener('click', function () { dr.editing = false; redrawReview(o, id); }); }
    $('[data-send]', el).addEventListener('click', function () {
      var send = this;
      var err = $('.rw-err', el);
      if (!dr.stars) { err.textContent = 'Choose from 1 to 5 stars first.'; btns[0].focus(); return; }
      err.textContent = '';
      send.disabled = true;
      send.textContent = 'Posting…';
      post('/api/review', { ref: o.ref, key: S.key, product: id, stars: dr.stars, text: dr.text, name: dr.name }).then(function (d) {
        o.reviews = o.reviews || {};
        o.reviews[id] = d.review;
        dr.editing = false;
        dr.justSent = true;
        var f = redrawReview(o, id);
        if (f) { var p = $('.rw-done p', f); if (p) { p.setAttribute('tabindex', '-1'); p.focus({ preventScroll: true }); } }
        A.UI.toast('Thank you for your review!');
      }).catch(function (x) {
        send.disabled = false;
        send.textContent = o.reviews && o.reviews[id] ? 'Update my review' : 'Post my review';
        err.textContent = x.message;
      });
    });
  }

  /* ------------------------------------------------------------ polling */

  function startPolling() {
    stopPolling();
    if (done(S.order)) { return; }
    S.timer = setTimeout(poll, POLL);
    S.ticker = setInterval(liveLabel, 5000);
  }
  function stopPolling() { clearTimeout(S.timer); clearInterval(S.ticker); S.timer = null; }
  function poll() {
    clearTimeout(S.timer);
    if (!S.key || !S.order) { return; }
    if (document.visibilityState !== 'visible') { S.timer = setTimeout(poll, POLL); return; }
    post('/api/track', { ref: S.ref, key: S.key }).then(function (d) {
      S.lastOk = Date.now();
      update(d.order);
    }).catch(function () { /* try again next time */ }).then(function () {
      liveLabel();
      if (done(S.order)) { stopPolling(); } else { S.timer = setTimeout(poll, POLL); }
    });
  }
  function liveLabel() {
    var el = $('#live');
    if (!el || !S.order) { return; }
    var s = Math.round((Date.now() - S.lastOk) / 1000);
    el.classList.toggle('is-off', s > 120);
    el.lastChild.textContent = s > 120 ? 'Reconnecting…' : 'Live, checked ' + (s < 10 ? 'just now' : s < 60 ? s + ' s ago' : Math.round(s / 60) + ' min ago');
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && S.order && !done(S.order) && Date.now() - S.lastOk > 10000) { poll(); }
  });

  /* -------------------------------------------------------------- begin */

  function boot() {
    A.init({ meta: { title: 'Track your order', description: 'See where your ' + SHOP + ' order is right now.' } });
    var q = {};
    location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) { try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); } catch (e) { /* ignore */ } }
    });
    S.rate = Math.max(0, Math.min(5, parseInt(q.rate, 10) || 0));
    var ref = normRef(q.o);
    if (!ref || !q.k) { showLookup('', ref); return; }

    $('#trk-top').innerHTML = '<div class="trk-wait" role="status"><i class="spin" aria-hidden="true"></i><span id="wait-t">Finding order ' + esc(ref) + '…</span></div>';
    var wake = setTimeout(function () { var t = $('#wait-t'); if (t) { t.textContent = 'Waking up our server. The first look can take up to a minute…'; } }, 5000);
    post('/api/track', { ref: ref, key: q.k }).then(function (d) {
      clearTimeout(wake);
      open(d.order, false);
    }).catch(function (x) {
      clearTimeout(wake);
      showLookup(x.message, ref);
    });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
