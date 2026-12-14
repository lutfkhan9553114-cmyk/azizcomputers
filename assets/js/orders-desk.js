/* ==========================================================================
   AZIZ COMPUTERS — ORDERS DESK (orders.html)
   --------------------------------------------------------------------------
   A private page for the shop. Every order (card, cash on delivery, bank
   transfer ...) hangs on the rail as a docket: New -> Confirmed -> Out for
   delivery -> Delivered. A new order rings a counter bell, shows a desktop
   alert and swings onto the rail. One tap calls or WhatsApps the customer.
   Sending an order out asks for the courier and tracking number, which the
   customer then sees on their tracking page (track.html) and in an email.
   Reviews customers leave after delivery wait under "Reviews" until you
   approve them for the product page.

   It signs in with ADMIN_KEY, the password you set on Render, and reads the
   orders from server.js (apiBase in config.js). README section 5.
   ========================================================================== */
(function () {
  'use strict';

  var API = String(storeConfig.apiBase || '').replace(/\/+$/, '');
  var KEY = 'aziz.desk.key';
  var PREFS = 'aziz.desk.prefs';
  var SEEN = 'aziz.desk.seen';
  var POLL_VISIBLE = 10000;
  var POLL_HIDDEN = 30000;

  var FLOW = ['new', 'confirmed', 'out', 'delivered'];
  var NAMES = { 'new': 'New', confirmed: 'Confirmed', out: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
  var EMPTY = {
    'new': 'No new orders. They hang here the moment a customer orders.',
    confirmed: 'Nothing confirmed and waiting to go out.',
    out: 'Nothing on the road right now.',
    delivered: 'Nothing delivered yet today.'
  };

  var state = {
    key: '', orders: [], reviews: [], version: '', channels: null, storage: null,
    tab: 'new', find: '', openRef: '', lastOk: 0, failing: 0, slow: false,
    unseen: {}, rings: 0, first: true,
    editCourier: '', drafts: {}, revFilter: 'pending',
    alerts: [], waitFilter: ''
  };
  var prefs = read(PREFS) || { sound: true, desktop: false, screen: false };
  var timer = null;
  var ringTimer = null;
  var ticker = null;
  var tick = 0;
  var wakeLock = null;

  /* ------------------------------------------------------------ helpers */

  function $(s, root) { return (root || document).querySelector(s); }
  function $$(s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function money(o, n) {
    return (o.currency || storeConfig.currency || 'AED') + ' ' +
      Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function first(name) { return String(name || '').trim().split(/\s+/)[0] || ''; }
  function waNumber(phone) {
    var d = String(phone || '').replace(/\D/g, '');
    if (d.indexOf('00') === 0) { d = d.slice(2); }
    if (d.length === 10 && d.charAt(0) === '0') { d = '971' + d.slice(1); }
    if (d.length === 9 && d.charAt(0) === '5') { d = '971' + d; }
    return d;
  }
  function tel(phone) { return 'tel:' + String(phone || '').replace(/[^\d+]/g, ''); }
  function mapLink(o) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([o.address, o.city].filter(Boolean).join(', ')); }
  function imgSrc(src) {
    src = String(src || '');
    return !src || /^https?:\/\//.test(src) ? src : String(storeConfig.siteUrl || '').replace(/\/+$/, '') + '/' + src.replace(/^\/+/, '');
  }
  function sameDay(a, b) { a = new Date(a); b = new Date(b); return a.toDateString() === b.toDateString(); }
  function clock(t) { return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function when(t) {
    var s = Math.round((Date.now() - t) / 1000);
    if (s < 45) { return 'just now'; }
    if (s < 3600) { return Math.round(s / 60) + ' min ago'; }
    if (sameDay(t, Date.now())) { return 'today ' + clock(t); }
    if (sameDay(t, Date.now() - 864e5)) { return 'yesterday ' + clock(t); }
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + clock(t);
  }
  function fullDate(t) {
    return new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  /* each docket hangs a little crooked, always the same way for one order */
  function tilt(ref) {
    var h = 0;
    for (var i = 0; i < ref.length; i++) { h = (h * 31 + ref.charCodeAt(i)) | 0; }
    return ((Math.abs(h) % 13) - 6) / 10;
  }
  function payName(o) {
    var p = o.payment || {};
    return p.paid ? 'Paid by card' : (p.label || '');
  }
  function isPickup(o) { return !!(o.payment && o.payment.id === 'store'); }
  function couriers() { return (storeConfig.couriers || []).filter(function (c) { return c && c.id && c.name; }); }
  function courierDef(id) { return couriers().filter(function (c) { return c.id === id; })[0] || null; }
  /* the courier of an order, as the customer sees it: { name, number, url, own } */
  function courierOf(o) {
    var c = o.courier;
    if (!c || !c.id) { return null; }
    var k = courierDef(c.id);
    var number = String(c.number || '');
    var url = /^https:\/\//i.test(c.link || '') ? c.link : '';
    if (!url && k && k.track) {
      url = k.track.indexOf('{number}') !== -1 ? (number ? k.track.replace('{number}', encodeURIComponent(number)) : '') : k.track;
    }
    return { name: c.name || (k && k.name) || 'Courier', number: number, url: url, own: !!(k && k.own) };
  }
  /* the customer's own page for this order: opens without typing anything */
  function trackLink(o) {
    return String(storeConfig.siteUrl || '').replace(/\/+$/, '') + '/track.html?o=' + encodeURIComponent(o.ref) +
      (o.trackKey ? '&k=' + encodeURIComponent(o.trackKey) : '');
  }
  function stars(n) { n = Math.max(0, Math.min(5, Math.round(n || 0))); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
  function stepName(o, s) { return s === 'out' && isPickup(o) ? 'Ready to collect' : NAMES[s]; }
  function nextAction(o) {
    if (o.status === 'new') { return { to: 'confirmed', text: 'Confirm order' }; }
    if (o.status === 'confirmed') { return isPickup(o) ? { to: 'out', text: 'Ready to collect' } : { to: 'out', text: 'Send out for delivery' }; }
    if (o.status === 'out') { return { to: 'delivered', text: isPickup(o) ? 'Mark collected' : 'Mark delivered' }; }
    return null;
  }

  /* the WhatsApp message for the customer, fitting where the order is */
  function waText(o) {
    var shop = storeConfig.businessName || 'Aziz Computers';
    var hi = 'Hello ' + (first(o.name) || 'there') + ', this is ' + shop + '. ';
    if (o.status === 'new') {
      return hi + 'Thank you for your order ' + o.ref + ' (' + money(o, o.total) + '). We are checking stock now. ' +
        (isPickup(o) ? 'We will tell you when it is ready to collect.' : 'Is ' + [o.address, o.city].filter(Boolean).join(', ') + ' the right delivery address?');
    }
    if (o.status === 'confirmed') {
      return hi + 'Your order ' + o.ref + ' is confirmed' + (isPickup(o) ? '. We will message you when it is ready to collect.' : ' and arrives ' + (o.eta || 'soon') + '.');
    }
    if (o.status === 'out') {
      if (isPickup(o)) { return hi + 'Your order ' + o.ref + ' is ready to collect from our shop in Bur Dubai.'; }
      var k = courierOf(o);
      return hi + 'Your order ' + o.ref + ' is on its way to you now' +
        (k && !k.own ? ' with ' + k.name + (k.number ? '. Tracking number: ' + k.number : '') + '.' : '. Our driver will call you before arriving.') +
        ' Follow it here: ' + trackLink(o);
    }
    if (o.status === 'delivered') {
      return hi + 'Thank you for shopping with us! If you have a minute, tell other shoppers what you think of your order ' + o.ref + ' here: ' + trackLink(o) + '#review';
    }
    return hi + 'About your order ' + o.ref + ': ';
  }

  var ICON = {
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.4-1.5-.9-.8-1.5-1.8-1.6-2.1-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 0 1 12 2.2a9.8 9.8 0 0 1 9.8 9.8c0 5.4-4.4 9.8-9.8 9.8zm8.4-18.2A11.8 11.8 0 0 0 12 .2C5.5.2.2 5.5.2 12c0 2.1.5 4.1 1.6 5.9L.1 24l6.3-1.6a11.8 11.8 0 0 0 5.6 1.4c6.5 0 11.8-5.3 11.8-11.8 0-3.2-1.2-6.1-3.4-8.4z"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
    screen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    monitor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6h13v10H1zM14 9h4.5l3.5 3.5V16h-8z"/><circle cx="5.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  };
  var LOGO = esc(storeConfig.logo || 'assets/images/logo.png');

  /* ---------------------------------------------------------------- api */

  function call(path, opts) {
    opts = opts || {};
    var headers = { Authorization: 'Bearer ' + state.key };
    if (opts.body) { headers['Content-Type'] = 'application/json'; }
    return fetch(API + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: 'no-store' })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) { var e = new Error(d.error || ('The server answered ' + r.status)); e.status = r.status; e.setup = !!d.setup; throw e; }
          return d;
        });
      });
  }

  /* --------------------------------------------------------------- sound */

  var audio = null;
  function ctx() {
    if (!audio) {
      var A = window.AudioContext || window.webkitAudioContext;
      if (!A) { return null; }
      audio = new A();
    }
    if (audio.state === 'suspended') { audio.resume(); }
    return audio;
  }
  /* a shop-counter service bell, struck twice */
  function bell() {
    if (!prefs.sound) { return; }
    var a = ctx();
    if (!a) { return; }
    var t = a.currentTime + 0.02;
    [0, 0.32].forEach(function (d) {
      [[1568, 0.32], [3920, 0.12], [6100, 0.05]].forEach(function (p) {
        var o = a.createOscillator();
        var g = a.createGain();
        o.type = 'sine';
        o.frequency.value = p[0];
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(p[1], t + d + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.6);
        o.connect(g);
        g.connect(a.destination);
        o.start(t + d);
        o.stop(t + d + 1.7);
      });
    });
  }

  /* ------------------------------------------------------- the sign in */

  function gate(message, info) {
    stopPolling();
    document.title = 'Orders desk | ' + (storeConfig.businessName || 'Aziz Computers');
    $('#app').innerHTML =
      '<main class="gate"><form class="gate-card" id="gate" novalidate>' +
        '<img src="' + LOGO + '" alt="">' +
        '<h1>Orders desk</h1>' +
        '<p>Every order from the website, as it comes in. Enter the desk key you set on Render (<b>ADMIN_KEY</b>).</p>' +
        '<label for="g-key">Desk key</label>' +
        '<input id="g-key" type="password" autocomplete="current-password" required>' +
        '<label class="check"><input type="checkbox" id="g-keep" checked> Keep me signed in on this device</label>' +
        '<button class="btn btn-felt btn-block" type="submit">Open the orders desk</button>' +
        '<p class="gate-msg' + (info ? ' is-info' : '') + '" id="g-msg" role="alert">' + esc(message || '') + '</p>' +
      '</form></main>';
    var input = $('#g-key');
    input.focus();
    $('#gate').addEventListener('submit', function (e) {
      e.preventDefault();
      ctx();                                  // a click: the browser now lets the bell ring later
      var key = input.value.trim();
      if (!key) { $('#g-msg').textContent = 'Type the desk key first.'; return; }
      var btn = $('#gate button');
      btn.disabled = true;
      btn.textContent = 'Opening…';
      var waking = setTimeout(function () {
        var m = $('#g-msg');
        if (m) { m.className = 'gate-msg is-info'; m.textContent = 'The server is waking up. This takes up to a minute the first time.'; }
      }, 4000);
      state.key = key;
      call('/api/admin/orders').then(function (d) {
        clearTimeout(waking);
        try {
          sessionStorage.setItem(KEY, key);
          if ($('#g-keep').checked) { localStorage.setItem(KEY, key); } else { localStorage.removeItem(KEY); }
        } catch (err) { /* private mode */ }
        start(d);
      }).catch(function (err) {
        clearTimeout(waking);
        state.key = '';
        btn.disabled = false;
        btn.textContent = 'Open the orders desk';
        var m = $('#g-msg');
        m.className = 'gate-msg';
        m.textContent = err.status ? err.message : 'The server did not answer. Check your connection and try again.';
      });
    });
  }

  function signOut() {
    try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    state.key = '';
    releaseScreen();
    gate('Signed out.', true);
  }

  /* --------------------------------------------------------- the desk */

  function start(data) {
    $('#app').innerHTML =
      '<div class="desk">' +
        '<header class="top">' +
          '<a class="brand" href="index.html"><img src="' + LOGO + '" alt=""><h1>Orders desk</h1></a>' +
          '<div class="live" id="live" role="status"><i></i><span>Live</span></div>' +
          '<div class="tools">' +
            '<button class="tool" id="t-sound" type="button" aria-pressed="false">' + ICON.bell + 'Sound</button>' +
            '<button class="tool" id="t-desktop" type="button" aria-pressed="false">' + ICON.monitor + 'Desktop alerts</button>' +
            '<button class="tool" id="t-screen" type="button" aria-pressed="false">' + ICON.screen + 'Keep screen on</button>' +
            '<button class="tool" id="t-wait" type="button" aria-expanded="false" aria-controls="waits">' + ICON.box + 'Waiting for stock<b class="badge" id="wait-badge" hidden></b></button>' +
            '<button class="tool" id="t-revs" type="button" aria-expanded="false" aria-controls="revs">' + ICON.star + 'Reviews<b class="badge" id="rev-badge" hidden></b></button>' +
            '<button class="tool" id="t-setup" type="button" aria-expanded="false" aria-controls="setup"><i class="dot"></i>Alerts</button>' +
            '<button class="tool" id="t-out" type="button">' + ICON.lock + 'Sign out</button>' +
          '</div>' +
        '</header>' +
        '<p class="today" id="today"></p>' +
        '<button class="unlock" id="unlock" type="button" hidden>' + ICON.bell + 'Click here once so new orders can ring</button>' +
        '<section class="setup" id="setup" hidden></section>' +
        '<section class="revs" id="waits" hidden></section>' +
        '<section class="revs" id="revs" hidden></section>' +
        '<div class="bar">' +
          '<label class="find">' + ICON.search + '<span class="sr-only">Find an order</span>' +
            '<input type="search" id="find" placeholder="Find by name, phone or order number" autocomplete="off"></label>' +
          '<div class="tabs" role="tablist" id="tabs"></div>' +
        '</div>' +
        '<div class="rail" id="rail"></div>' +
        '<section class="past" id="past"></section>' +
      '</div>' +
      '<div class="scrim" id="scrim"></div>' +
      '<aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-labelledby="dr-title" tabindex="-1"></aside>' +
      '<div class="toast" id="toast" role="status" aria-live="polite"></div>';

    wireTools();
    $('#find').addEventListener('input', function (e) { state.find = e.target.value.trim().toLowerCase(); render(); });
    $('#scrim').addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.openRef) { closeDrawer(); } });
    /* any touch or key while the page is in view means "I have seen it";
       it is also the click browsers want before a page may play a sound */
    ['pointerdown', 'keydown'].forEach(function (t) {
      document.addEventListener(t, function () { acknowledge(); if (prefs.sound) { ctx(); setTimeout(checkSound, 150); } }, true);
    });
    $('#unlock').addEventListener('click', function () { ctx(); bell(); setTimeout(checkSound, 150); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { if (prefs.screen) { holdScreen(); } schedule(500); }
    });

    state.first = true;
    state.lastOk = Date.now();
    take(data);
    schedule(POLL_VISIBLE);
    clearInterval(ticker);
    ticker = setInterval(liveLabel, 1000);
    if (prefs.screen) { holdScreen(); }
    checkSound();
  }

  /* Browsers keep a page silent until it is clicked once. When the desk
     opens by itself (saved key), ask for that click so the bell can ring. */
  function checkSound() {
    var b = $('#unlock');
    if (b) { b.hidden = !prefs.sound || !!(audio && audio.state === 'running'); }
  }

  /* a list from the server: find what is new, ring, redraw */
  function take(d) {
    if (d.same) { return; }
    state.version = d.version;
    state.channels = d.channels;
    state.storage = d.storage;
    var pendingBefore = pending().length;
    state.reviews = d.reviews || [];
    if (!state.first && pending().length > pendingBefore) {
      var r = pending()[0];
      toast('New ' + r.stars + '-star review for ' + r.productName + '. Open Reviews to approve it.');
    }
    var readyBefore = waitingIn('ready').length;
    state.alerts = d.alerts || [];
    if (!state.first && waitingIn('ready').length > readyBefore) {
      toast(waitingIn('ready')[0].name + ' is back in stock. Open Waiting for stock to tell the customers.');
    }
    var seen = read(SEEN);
    var known = {};
    (seen || []).forEach(function (r) { known[r] = 1; });
    var arrived = [];
    (d.orders || []).forEach(function (o) {
      if (!known[o.ref]) {
        /* the very first visit on this device: everything already there is old news */
        if (seen && !state.first) { arrived.push(o); state.unseen[o.ref] = 1; }
        else if (seen && state.first && o.status === 'new' && Date.now() - o.at < 6 * 3600 * 1000) { arrived.push(o); state.unseen[o.ref] = 1; }
        known[o.ref] = 1;
      }
    });
    write(SEEN, Object.keys(known).slice(-800));
    state.orders = d.orders || [];
    state.first = false;
    render(arrived);
    if (arrived.length) { announce(arrived); }
  }

  function filtered() {
    var q = state.find;
    if (!q) { return state.orders; }
    var qd = q.replace(/\D/g, '');
    return state.orders.filter(function (o) {
      return (o.ref + ' ' + o.name + ' ' + o.city + ' ' + o.address + ' ' + (o.email || '')).toLowerCase().indexOf(q) !== -1 ||
        (qd.length >= 3 && String(o.phone || '').replace(/\D/g, '').indexOf(qd) !== -1);
    });
  }

  function lanes(list) {
    var now = Date.now();
    var out = { 'new': [], confirmed: [], out: [], delivered: [], past: [] };
    list.forEach(function (o) {
      if (o.status === 'delivered') {
        var at = deliveredAt(o);
        (sameDay(at, now) ? out.delivered : out.past).push(o);
      } else if (o.status === 'cancelled') {
        out.past.push(o);
      } else {
        (out[o.status] || out['new']).push(o);
      }
    });
    /* urgent first, then oldest first: the order to deal with next is on top */
    ['new', 'confirmed', 'out'].forEach(function (k) {
      out[k].sort(function (a, b) { return (b.speed === 'urgent') - (a.speed === 'urgent') || a.at - b.at; });
    });
    return out;
  }
  function deliveredAt(o) {
    var h = (o.history || []).filter(function (x) { return x.status === 'delivered'; }).pop();
    return h ? h.at : o.at;
  }

  function render(arrived) {
    var L = lanes(filtered());
    var fresh = {};
    (arrived || []).forEach(function (o) { fresh[o.ref] = 1; });

    $('#rail').innerHTML = FLOW.map(function (s) {
      var list = L[s];
      var title = s === 'delivered' ? 'Delivered today' : NAMES[s];
      return '<section class="lane' + (state.tab === s ? ' is-shown' : '') + '" data-lane="' + s + '" id="lane-' + s + '" role="tabpanel" aria-label="' + esc(title) + '">' +
        '<div class="lane-head"><h2>' + esc(title) + '</h2><span>' + list.length + '</span></div>' +
        '<div class="lane-rod" aria-hidden="true"></div>' +
        (list.length
          ? '<div class="lane-list">' + list.map(function (o) { return docket(o, fresh[o.ref]); }).join('') + '</div>'
          : '<p class="lane-empty">' + esc(state.find ? 'No orders here match your search.' : EMPTY[s]) + '</p>') +
        '</section>';
    }).join('');

    $('#tabs').innerHTML = FLOW.map(function (s) {
      var label = s === 'out' ? 'Sent out' : NAMES[s];
      return '<button type="button" role="tab" data-tab="' + s + '" aria-controls="lane-' + s + '" aria-selected="' + (state.tab === s) + '">' + label + '<em>' + L[s].length + '</em></button>';
    }).join('');

    renderPast(L.past);
    renderToday();
    renderSetup();
    renderWaits();
    renderReviews();
    updateTitle();
    wireDockets();
    if (state.openRef) { fillDrawer(); }
  }

  function docket(o, arriving) {
    var paid = o.payment && o.payment.paid;
    var stamps = '<span class="stamp ' + (paid ? 'stamp--paid">Paid' : 'stamp--due">' + esc(o.payment && o.payment.id === 'store' ? 'Pay at shop' : o.payment && o.payment.id === 'transfer' ? 'Bank transfer' : o.payment && o.payment.id === 'con' ? 'Card on delivery' : 'Cash on delivery')) + '</span>' +
      (o.speed === 'urgent' ? '<span class="stamp stamp--urgent">Urgent ' + esc(o.eta === 'within 24 hours' ? '24 h' : '') + '</span>' : '');
    var items = (o.items || []);
    var lines = items.slice(0, 3).map(function (it) {
      return '<li><b>' + esc(it.qty) + '×</b><span>' + esc(it.name) + '</span></li>';
    }).join('') + (items.length > 3 ? '<li><b>+' + (items.length - 3) + '</b><span>more items</span></li>' : '');
    var next = nextAction(o);
    var wa = waNumber(o.phone);
    return '<article class="docket' + (state.unseen[o.ref] ? ' is-unseen' : '') + (arriving ? ' is-arriving' : '') + '" data-ref="' + esc(o.ref) + '" tabindex="0" ' +
      'style="--tilt:' + tilt(o.ref) + 'deg" aria-label="Order ' + esc(o.ref) + ' from ' + esc(o.name) + ', ' + esc(money(o, o.total)) + '">' +
      '<div class="d-top"><span class="d-ref">' + esc(o.ref) + '</span><span class="d-time">' + esc(when(o.at)) + '</span></div>' +
      '<div class="stamps">' + stamps + '</div>' +
      '<h3 class="d-who">' + esc(o.name) + '</h3>' +
      '<p class="d-where">' + esc([o.city, o.phone].filter(Boolean).join(', ')) + '</p>' +
      '<ul class="d-lines">' + lines + '</ul>' +
      courierLine(o) +
      (o.warnings && o.warnings.length ? '<p class="d-warn">' + esc(o.warnings[0]) + '</p>' : '') +
      '<div class="d-sum"><span>' + esc(payName(o)) + '</span><strong>' + esc(money(o, o.total)) + '</strong></div>' +
      '<div class="d-acts">' +
        '<a class="d-act" href="' + esc(tel(o.phone)) + '">' + ICON.phone + 'Call</a>' +
        (wa ? '<a class="d-act d-act--wa" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(waText(o)) + '" target="_blank" rel="noopener">' + ICON.wa + 'WhatsApp</a>' : '') +
        (isPickup(o) ? '' : '<a class="d-act" href="' + esc(mapLink(o)) + '" target="_blank" rel="noopener">' + ICON.pin + 'Map</a>') +
      '</div>' +
      (next ? '<button class="d-next" type="button" data-to="' + next.to + '">' + esc(next.text) + '</button>' : '') +
      '</article>';
  }

  /* "Aramex 1234567" under an order that is on its way */
  function courierLine(o) {
    if ((o.status !== 'out' && o.status !== 'delivered') || isPickup(o)) { return ''; }
    var k = courierOf(o);
    if (!k) { return o.status === 'out' ? '<p class="d-courier is-missing">' + ICON.truck + '<span>No courier recorded</span></p>' : ''; }
    return '<p class="d-courier">' + ICON.truck + '<b>' + esc(k.name) + '</b>' + (k.number ? '<code>' + esc(k.number) + '</code>' : '') + '</p>';
  }

  function renderPast(list) {
    var box = $('#past');
    if (!list.length) {
      box.innerHTML = state.orders.length ? '' : '<h2>Earlier orders</h2><p>Delivered and cancelled orders move here.</p>';
      return;
    }
    list.sort(function (a, b) { return b.at - a.at; });
    box.innerHTML = '<h2>Earlier orders</h2><p>Delivered before today, and cancelled orders. Select one to see it.</p>' +
      '<table class="past-table"><thead><tr><th>Order</th><th class="hide-sm">Placed</th><th>Customer</th><th class="hide-sm">Payment</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>' +
      list.slice(0, 200).map(function (o) {
        return '<tr data-ref="' + esc(o.ref) + '" tabindex="0">' +
          '<td class="ref">' + esc(o.ref) + '</td>' +
          '<td class="hide-sm">' + esc(when(o.at)) + '</td>' +
          '<td>' + esc(o.name) + '</td>' +
          '<td class="hide-sm">' + esc(payName(o)) + '</td>' +
          '<td class="num">' + esc(money(o, o.total)) + '</td>' +
          '<td><span class="pill pill--' + esc(o.status) + '">' + esc(NAMES[o.status] || o.status) + '</span></td></tr>';
      }).join('') + '</tbody></table>';
  }

  function renderToday() {
    var now = Date.now();
    var today = state.orders.filter(function (o) { return sameDay(o.at, now) && o.status !== 'cancelled'; });
    var sum = today.reduce(function (s, o) { return s + Number(o.total || 0); }, 0);
    var waiting = state.orders.filter(function (o) { return o.status === 'new'; });
    var urgent = state.orders.filter(function (o) { return o.speed === 'urgent' && (o.status === 'new' || o.status === 'confirmed'); });
    var any = { currency: (today[0] && today[0].currency) || storeConfig.currency };
    var text;
    if (!today.length && !waiting.length) {
      text = 'No orders yet today. Keep this page open: new orders ring and appear here the moment they are placed.';
    } else {
      text = 'Today: <b>' + today.length + ' order' + (today.length === 1 ? '' : 's') + '</b> worth <b>' + esc(money(any, sum)) + '</b>. ' +
        (waiting.length ? waiting.length + ' waiting for you to confirm' + (urgent.length ? ', ' + urgent.length + ' of them urgent.' : '.') : 'Nothing waiting to be confirmed.');
    }
    $('#today').innerHTML = text;
  }

  function renderSetup() {
    var c = state.channels || {};
    var s = state.storage || {};
    var rows = [
      [c.email, 'Email to you', 'An email for every order.', '<code>RESEND_API_KEY</code> and <code>NOTIFY_EMAIL</code>'],
      [c.whatsapp, 'WhatsApp to you', 'A WhatsApp message to your phone.', '<code>CALLMEBOT_PHONE</code> and <code>CALLMEBOT_APIKEY</code>'],
      [c.customer, 'Email to the customer', 'Order updates, and "Back in stock" when they asked for it.', '<code>NOTIFY_FROM</code> on your verified domain'],
      [s.saved, 'Orders and waiting lists kept after a restart', 'Saved in your free database.', '<code>UPSTASH_REDIS_REST_URL</code> and <code>UPSTASH_REDIS_REST_TOKEN</code>'],
      [s.counting, 'Order numbers count up', 'New orders are AZ-AX001, AZ-AX002 and so on.', 'the two database settings above. Until then numbers are random, so none is used twice']
    ];
    var on = rows.filter(function (r) { return r[0]; }).length;
    var dot = $('#t-setup .dot');
    if (dot) { dot.classList.toggle('is-ok', on === rows.length); }
    $('#t-setup').lastChild.textContent = 'Alerts ' + on + '/' + rows.length;
    $('#setup').innerHTML =
      '<h2>Alerts and saving</h2>' +
      '<p>Anything not switched on needs its setting added in Render, Environment. README section 5 has the steps.</p>' +
      '<ul class="chan">' + rows.map(function (r) {
        return '<li class="' + (r[0] ? 'is-on' : '') + '"><i></i><div><b>' + r[1] + ': ' + (r[0] ? 'on' : 'off') + '</b>' +
          '<span>' + (r[0] ? r[2] : 'Add ' + r[3] + '.') + '</span></div></li>';
      }).join('') + '</ul>' +
      (s.error ? '<p class="test-out">Last problem saving orders: ' + esc(s.error) + '</p>' : '') +
      '<button class="btn btn-brass" type="button" id="test-alert">Send a test alert</button>' +
      '<p class="test-out" id="test-out" role="status"></p>';
    $('#test-alert').addEventListener('click', testAlert);
  }

  /* -------------------------------------------------- waiting for stock */

  /* Customers who pressed "Notify me" on a sold-out product. The server
     emails the ones who left an email; WhatsApp numbers turn up under "Back
     in stock" with the message written: press WhatsApp, then send. */
  function waitingIn(status) { return state.alerts.filter(function (a) { return a.status === status; }); }

  function renderWaits() {
    var box = $('#waits');
    if (!box) { return; }
    var ready = waitingIn('ready').length;
    var badge = $('#wait-badge');
    badge.hidden = !ready;
    badge.textContent = ready;
    var groups = { ready: 'Back in stock', waiting: 'Still sold out', told: 'Told' };
    var tab = state.waitFilter || (ready || !waitingIn('waiting').length ? 'ready' : 'waiting');

    /* one card per product, the most wanted first */
    var by = {}, cards = [];
    waitingIn(tab).forEach(function (a) {
      if (!by[a.product]) { by[a.product] = { a: a, people: [] }; cards.push(by[a.product]); }
      by[a.product].people.push(a);
    });
    cards.forEach(function (c) { c.people.sort(function (a, b) { return tab === 'told' ? b.toldAt - a.toldAt : a.at - b.at; }); });
    cards.sort(function (a, b) { return tab === 'told' ? b.people[0].toldAt - a.people[0].toldAt : b.people.length - a.people.length || a.people[0].at - b.people[0].at; });

    box.innerHTML =
      '<div class="revs-head"><div><h2>Waiting for stock</h2>' +
        '<p>Customers who pressed Notify me on a sold-out product. Set its stock above 0 in products.js when it arrives: ' +
        ((state.channels || {}).customer ? 'emails go out by themselves, and WhatsApp numbers appear here with the message written.'
          : 'they appear here with the message written. Emails go out by themselves once NOTIFY_FROM is set on Render.') + '</p>' +
        ((state.storage || {}).saved ? '' : '<p class="wait-warn">This list is empty again after every restart of the server until the free database is set up (Alerts, above).</p>') + '</div>' +
        '<div class="rev-tabs" role="tablist">' + Object.keys(groups).map(function (g) {
          return '<button type="button" role="tab" data-wf="' + g + '" aria-selected="' + (tab === g) + '">' + groups[g] + '<em>' + waitingIn(g).length + '</em></button>';
        }).join('') + '</div></div>' +
      (cards.length
        ? '<ul class="rev-list">' + cards.map(function (c) {
            var a = c.a, n = c.people.length;
            return '<li class="rev wait">' +
              '<div class="wait-top">' + (a.image ? '<img src="' + esc(imgSrc(a.image)) + '" alt="" loading="lazy">' : '') +
                '<div><a class="rev-prod" href="product.html?p=' + encodeURIComponent(a.slug) + '" target="_blank" rel="noopener">' + esc(a.name) + '</a>' +
                '<span class="wait-n">' + (tab === 'told' ? n + ' told' : n + (n === 1 ? ' person' : ' people') + ' waiting') +
                  (a.stock === null ? ', no longer on the website' : tab === 'ready' ? ', ' + a.stock + ' in stock' : '') + '</span></div></div>' +
              '<ul class="wait-who">' + c.people.map(function (p) { return waitRow(p, tab); }).join('') + '</ul></li>';
          }).join('') + '</ul>'
        : '<p class="rev-empty">' + (tab === 'ready' ? 'Nobody to message right now. When something sold out comes back, the customers who asked for it appear here.' :
            tab === 'waiting' ? 'Nobody is waiting. When a customer presses Notify me on a sold-out product, they appear here.' : 'Nobody has been told yet.') + '</p>');

    $$('[data-wf]', box).forEach(function (b) {
      b.addEventListener('click', function () { state.waitFilter = b.getAttribute('data-wf'); renderWaits(); });
    });
    $$('[data-ws]', box).forEach(function (b) {
      /* WhatsApp and Email are links: they open by themselves, and the customer moves to "Told" */
      b.addEventListener('click', function () { setWait(b.closest('[data-wait]').getAttribute('data-wait'), b.getAttribute('data-ws')); });
    });
  }

  function waitRow(a, tab) {
    var to = a.via === 'email' ? a.email : a.phone;
    var acts = '';
    if (tab === 'ready') {
      acts = a.via === 'email'
        ? '<a class="btn-line is-go" data-ws="told" href="mailto:' + esc(a.email) + '?subject=' + encodeURIComponent('Back in stock: ' + a.name) + '&body=' + encodeURIComponent(a.text) + '">' + ICON.mail + 'Email</a>'
        : '<a class="btn-line is-go" data-ws="told" href="https://wa.me/' + esc(a.wa) + '?text=' + encodeURIComponent(a.text) + '" target="_blank" rel="noopener">' + ICON.wa + 'WhatsApp</a>';
    }
    acts += tab === 'told' ? '<button class="btn-line" type="button" data-ws="waiting">Put back</button>'
      : '<button class="btn-line wait-x" type="button" data-ws="closed" aria-label="Remove ' + esc(to) + ' from the list">' + ICON.close + '</button>';
    var failed = tab === 'ready' && a.via === 'email' && /^error/.test(a.mail || '');
    return '<li data-wait="' + esc(a.id) + '"><span><b>' + esc(to) + '</b><small>' +
      (tab === 'told' ? (a.mail === 'sent' ? 'Emailed ' : 'Told ') + esc(when(a.toldAt)) : 'Asked ' + esc(when(a.at))) +
      (failed ? '. The email could not be sent' : '') + '</small></span><span class="wait-acts">' + acts + '</span></li>';
  }

  function setWait(id, status) {
    var a = state.alerts.filter(function (x) { return x.id === id; })[0];
    if (!a) { return; }
    var before = a.status;
    a.status = status;
    if (status === 'told') { a.toldAt = Date.now(); }
    /* redraw after the click, so a link that was pressed still opens */
    setTimeout(renderWaits, 0);
    call('/api/admin/alerts/' + encodeURIComponent(id), { method: 'POST', body: { status: status } }).then(function (d) {
      state.alerts = d.alerts || state.alerts;
      state.version = '';
      renderWaits();
      toast(status === 'told' ? 'Moved to Told.' : status === 'closed' ? 'Taken off the list.' : 'Back on the list.');
    }).catch(function (e) {
      a.status = before;
      renderWaits();
      toast('Could not save that: ' + e.message);
    });
  }

  /* ------------------------------------------------------------ reviews */

  function pending() { return state.reviews.filter(function (r) { return r.status === 'pending'; }); }

  function renderReviews() {
    var box = $('#revs');
    if (!box) { return; }
    var waiting = pending().length;
    var badge = $('#rev-badge');
    badge.hidden = !waiting;
    badge.textContent = waiting;
    var groups = { pending: 'Waiting', approved: 'On the site', hidden: 'Hidden' };
    var list = state.reviews.filter(function (r) { return r.status === state.revFilter; })
      .sort(function (a, b) { return (b.edited || b.at) - (a.edited || a.at); }).slice(0, 90);
    box.innerHTML =
      '<div class="revs-head"><div><h2>Reviews</h2>' +
        '<p>Customers rate what they bought once it is delivered. A review shows on the product page after you approve it.</p></div>' +
        '<div class="rev-tabs" role="tablist">' + Object.keys(groups).map(function (g) {
          var n = state.reviews.filter(function (r) { return r.status === g; }).length;
          return '<button type="button" role="tab" data-rf="' + g + '" aria-selected="' + (state.revFilter === g) + '">' + groups[g] + '<em>' + n + '</em></button>';
        }).join('') + '</div></div>' +
      (list.length
        ? '<ul class="rev-list">' + list.map(function (r) {
            return '<li class="rev" data-rev="' + esc(r.id) + '">' +
              '<div class="rev-top"><span class="rev-stars" aria-label="' + r.stars + ' out of 5 stars">' + stars(r.stars) + '</span><span class="d-time">' + esc(when(r.edited || r.at)) + '</span></div>' +
              '<b class="rev-prod">' + esc(r.productName) + '</b>' +
              (r.text ? '<p class="rev-text">' + esc(r.text) + '</p>' : '<p class="rev-text is-empty">Stars only, no words.</p>') +
              '<p class="rev-by">' + esc(r.name) + (r.city ? ', ' + esc(r.city) : '') + ' · <button type="button" class="linkish" data-open="' + esc(r.ref) + '">' + esc(r.ref) + '</button></p>' +
              '<div class="rev-acts">' +
                (r.status !== 'approved' ? '<button class="btn-line is-go" type="button" data-rs="approved">Approve</button>' : '') +
                (r.status !== 'hidden' ? '<button class="btn-line" type="button" data-rs="hidden">Hide</button>' : '') +
                (r.status === 'hidden' ? '<button class="btn-line" type="button" data-rs="pending">Move back to waiting</button>' : '') +
                (r.status === 'approved' && r.slug ? '<a class="btn-line" href="product.html?p=' + encodeURIComponent(r.slug) + '#reviews" target="_blank" rel="noopener">See it</a>' : '') +
              '</div></li>';
          }).join('') + '</ul>'
        : '<p class="rev-empty">' + (state.revFilter === 'pending' ? 'No reviews waiting. When a customer rates their order it appears here.' :
            state.revFilter === 'approved' ? 'No reviews on the site yet.' : 'No hidden reviews.') + '</p>');

    $$('[data-rf]', box).forEach(function (b) {
      b.addEventListener('click', function () { state.revFilter = b.getAttribute('data-rf'); renderReviews(); });
    });
    $$('.rev', box).forEach(function (li) {
      $$('[data-rs]', li).forEach(function (b) {
        b.addEventListener('click', function () { setReview(li.getAttribute('data-rev'), b.getAttribute('data-rs'), b); });
      });
      var open = $('[data-open]', li);
      if (open) { open.addEventListener('click', function () { openDrawer(open.getAttribute('data-open')); }); }
    });
  }

  function setReview(id, status, btn) {
    var r = state.reviews.filter(function (x) { return x.id === id; })[0];
    if (!r) { return; }
    var before = r.status;
    if (btn) { btn.disabled = true; }
    r.status = status;
    renderReviews();
    call('/api/admin/reviews/' + encodeURIComponent(id), { method: 'POST', body: { status: status } }).then(function () {
      state.version = '';
      toast(status === 'approved' ? 'Approved: it now shows on the product page.' : status === 'hidden' ? 'Hidden from the product page.' : 'Moved back to waiting.');
    }).catch(function (e) {
      r.status = before;
      renderReviews();
      toast('Could not change the review: ' + e.message);
    });
  }

  function testAlert() {
    var btn = $('#test-alert');
    var out = $('#test-out');
    btn.disabled = true;
    out.textContent = 'Sending…';
    call('/api/admin/test-alert', { method: 'POST', body: {} }).then(function (d) {
      var names = { email: 'Email to you', whatsapp: 'WhatsApp to you', webhook: 'Slack / Discord', customer: 'Customer email (sent to you)' };
      var parts = Object.keys(d.results || {}).map(function (k) {
        var r = d.results[k];
        return (names[k] || k) + ': ' + (r === 'sent' ? 'sent' : r === 'off' ? 'off' : r);
      });
      out.textContent = parts.length ? parts.join('. ') + '.' : 'No alert is switched on yet.';
    }).catch(function (e) { out.textContent = e.message; })
      .then(function () { btn.disabled = false; });
  }

  function updateTitle() {
    var n = Object.keys(state.unseen).length;
    document.title = (n ? '(' + n + ') New order' + (n === 1 ? '' : 's') + ' | ' : '') + 'Orders desk';
  }

  /* --------------------------------------------------- new order alerts */

  function announce(list) {
    bell();
    state.rings = 1;
    clearInterval(ringTimer);
    /* ring again every 25 seconds until someone looks, for up to 5 minutes */
    ringTimer = setInterval(function () {
      if (!Object.keys(state.unseen).length || state.rings >= 12) { clearInterval(ringTimer); return; }
      state.rings++;
      bell();
    }, 25000);
    var o = list[0];
    toast(list.length > 1 ? list.length + ' new orders' : 'New order ' + o.ref + ' from ' + o.name + ', ' + money(o, o.total));
    if (prefs.desktop && 'Notification' in window && Notification.permission === 'granted') {
      list.forEach(function (x) {
        try {
          var n = new Notification((x.speed === 'urgent' ? 'Urgent order ' : 'New order ') + x.ref + ', ' + money(x, x.total), {
            body: x.name + ', ' + x.city + '\n' + (x.items || []).map(function (it) { return it.qty + '× ' + it.name; }).join('\n').slice(0, 180),
            tag: x.ref, icon: LOGO, requireInteraction: true
          });
          n.onclick = function () { window.focus(); openDrawer(x.ref); n.close(); };
        } catch (e) { /* some browsers only allow this from a service worker */ }
      });
    }
  }

  function acknowledge() {
    if (document.visibilityState !== 'visible' || !Object.keys(state.unseen).length) { return; }
    state.unseen = {};
    clearInterval(ringTimer);
    updateTitle();
    $$('.docket.is-unseen').forEach(function (d) { d.classList.remove('is-unseen'); });
  }

  /* -------------------------------------------------------------- tools */

  function wireTools() {
    function sync() {
      $('#t-sound').setAttribute('aria-pressed', String(!!prefs.sound));
      $('#t-desktop').setAttribute('aria-pressed', String(!!prefs.desktop && 'Notification' in window && Notification.permission === 'granted'));
      $('#t-screen').setAttribute('aria-pressed', String(!!prefs.screen));
      write(PREFS, prefs);
    }
    $('#t-sound').addEventListener('click', function () {
      prefs.sound = !prefs.sound;
      sync();
      if (prefs.sound) { bell(); }
      setTimeout(checkSound, 150);
      toast(prefs.sound ? 'Sound on: new orders ring like a counter bell.' : 'Sound off.');
    });
    $('#t-desktop').addEventListener('click', function () {
      if (!('Notification' in window)) { toast('This browser cannot show desktop alerts.'); return; }
      if (prefs.desktop && Notification.permission === 'granted') { prefs.desktop = false; sync(); toast('Desktop alerts off.'); return; }
      Notification.requestPermission().then(function (p) {
        prefs.desktop = p === 'granted';
        sync();
        toast(p === 'granted' ? 'Desktop alerts on, even when this tab is in the background.'
          : 'Your browser is blocking alerts for this site. Allow notifications in the site settings, then try again.');
      });
    });
    $('#t-screen').addEventListener('click', function () {
      prefs.screen = !prefs.screen;
      sync();
      if (prefs.screen) { holdScreen(true); } else { releaseScreen(); toast('The screen can sleep again.'); }
    });
    $('#t-setup').addEventListener('click', function () {
      var box = $('#setup');
      box.hidden = !box.hidden;
      this.setAttribute('aria-expanded', String(!box.hidden));
    });
    [['#t-revs', '#revs'], ['#t-wait', '#waits']].forEach(function (pair) {
      $(pair[0]).addEventListener('click', function () {
        var box = $(pair[1]);
        box.hidden = !box.hidden;
        this.setAttribute('aria-expanded', String(!box.hidden));
        if (!box.hidden) { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      });
    });
    $('#t-out').addEventListener('click', signOut);
    $('#tabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]');
      if (!b) { return; }
      state.tab = b.getAttribute('data-tab');
      render();
    });
    sync();
  }

  function holdScreen(say) {
    if (!('wakeLock' in navigator)) { if (say) { toast('This browser cannot keep the screen on.'); } return; }
    navigator.wakeLock.request('screen').then(function (lock) {
      wakeLock = lock;
      if (say) { toast('The screen stays on while this page is open.'); }
    }).catch(function () { /* not allowed right now (tab hidden) */ });
  }
  function releaseScreen() { if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; } }

  var toastTimer = null;
  function toast(text) {
    var t = $('#toast');
    if (!t) { return; }
    t.textContent = text;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 4200);
  }

  /* ------------------------------------------------- status changes */

  /* courier: { id, number, name, link } to record who delivers it (sent
     together with 'out' when an order is handed over) */
  function setStatus(ref, status, btn, courier) {
    var o = find(ref);
    if (!o) { return; }
    var before = o.status;
    var beforeCourier = o.courier;
    if (btn) { btn.disabled = true; }
    if (state.unseen[ref]) { delete state.unseen[ref]; updateTitle(); }
    var body = {};
    if (status) {
      body.status = status;
      o.status = status;                     // show it at once; put it back if the server says no
      o.history = (o.history || []).concat([{ status: status, at: Date.now() }]);
    }
    if (courier !== undefined) { body.courier = courier; o.courier = courier; }
    state.editCourier = '';
    render();
    call('/api/admin/orders/' + encodeURIComponent(ref), { method: 'POST', body: body }).then(function (d) {
      var i = state.orders.indexOf(o);
      if (i !== -1 && d.order) { state.orders[i] = d.order; }
      delete state.drafts[ref];
      state.version = '';                     // fetch the full list next time
      render();
      var k = courierOf(d.order || o);
      toast(ref + ': ' + (status ? stepName(o, status) + (status === 'out' && k && !k.own ? ' with ' + k.name : '') : 'courier saved') + '.' +
        ((status === 'out' || status === 'delivered') && o.email && state.channels && state.channels.customer ? ' The customer gets an email.' : ''));
    }).catch(function (e) {
      if (status) { o.status = before; o.history.pop(); }
      if (courier !== undefined) { o.courier = beforeCourier; state.editCourier = status ? '' : ref; }
      render();
      toast('Could not change ' + ref + ': ' + e.message);
    });
  }

  function find(ref) {
    for (var i = 0; i < state.orders.length; i++) { if (state.orders[i].ref === ref) { return state.orders[i]; } }
    return null;
  }

  function wireDockets() {
    $$('.docket, .past-table tbody tr').forEach(function (el) {
      el.addEventListener('click', function (e) {
        var next = e.target.closest('.d-next');
        if (next) {
          e.stopPropagation();
          var o = find(el.getAttribute('data-ref'));
          /* sending out asks who delivers it first */
          if (o && next.getAttribute('data-to') === 'out' && !isPickup(o)) { openDrawer(o.ref, '#hand-courier'); return; }
          setStatus(el.getAttribute('data-ref'), next.getAttribute('data-to'), next);
          return;
        }
        if (e.target.closest('a')) { return; }
        openDrawer(el.getAttribute('data-ref'));
      });
      el.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); openDrawer(el.getAttribute('data-ref')); }
      });
    });
  }

  /* --------------------------------------------------------- the drawer */

  var lastFocus = null;
  function openDrawer(ref, focusSel) {
    if (!find(ref)) { return; }
    lastFocus = document.activeElement;
    state.openRef = ref;
    state.editCourier = '';
    fillDrawer();
    $('#scrim').classList.add('is-on');
    var d = $('#drawer');
    d.classList.add('is-on');
    setTimeout(function () {
      var f = focusSel && $(focusSel);
      if (f) { f.scrollIntoView({ block: 'center' }); f.focus(); } else { d.focus(); }
    }, 60);
  }
  function closeDrawer() {
    state.openRef = '';
    state.editCourier = '';
    $('#scrim').classList.remove('is-on');
    $('#drawer').classList.remove('is-on');
    var back = lastFocus && document.body.contains(lastFocus) ? lastFocus : null;
    if (!back && lastFocus && lastFocus.getAttribute) {
      back = $('[data-ref="' + lastFocus.getAttribute('data-ref') + '"]');
    }
    if (back) { back.focus(); }
  }

  /* --------------------------------------------- courier (in the drawer) */

  /* the order is redrawn when the list changes: keep what was typed */
  function draft(o) {
    if (!state.drafts[o.ref]) {
      var c = o.courier || {};
      state.drafts[o.ref] = {
        id: c.id || prefs.lastCourier || (couriers()[0] && couriers()[0].id) || 'other',
        number: c.number || '', name: c.id === 'other' ? c.name || '' : '', link: c.link || ''
      };
    }
    return state.drafts[o.ref];
  }

  function courierSection(o) {
    if (isPickup(o) || (o.status !== 'confirmed' && o.status !== 'out' && o.status !== 'delivered')) { return ''; }
    var k = courierOf(o);
    var editing = o.status === 'confirmed' || state.editCourier === o.ref || (o.status === 'out' && !k);
    if (!editing) {
      return '<div class="dr-sec"><h3>Courier</h3><div class="k-card">' +
        '<b>' + esc(k ? k.name : 'No courier recorded') + '</b>' +
        (k && k.number ? '<code>' + esc(k.number) + '</code>' : '') +
        (k && k.url ? '<a href="' + esc(k.url) + '" target="_blank" rel="noopener noreferrer">Open ' + esc(k.name) + ' tracking</a>' : '') +
        '</div><div class="dr-acts"><button class="d-act" type="button" id="k-edit">Change courier</button></div></div>';
    }
    var dr = draft(o);
    var def = courierDef(dr.id);
    var own = !!(def && def.own);
    var opts = couriers().map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === dr.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('') + '<option value="other"' + (dr.id === 'other' ? ' selected' : '') + '>Other courier</option>';
    var sending = o.status === 'confirmed';
    return '<div class="dr-sec"><h3>' + (sending ? 'Hand it to a courier' : 'Courier') + '</h3>' +
      '<form class="hand" id="hand" novalidate>' +
        '<div><label for="hand-courier">Courier</label><select id="hand-courier">' + opts + '</select></div>' +
        (dr.id === 'other'
          ? '<div><label for="hand-name">Courier name</label><input id="hand-name" autocomplete="off" maxlength="60" value="' + esc(dr.name) + '" placeholder="e.g. Quiqup"></div>' : '') +
        (own ? '' : '<div><label for="hand-number">Tracking number</label><input class="mono" id="hand-number" autocomplete="off" spellcheck="false" maxlength="60" value="' + esc(dr.number) + '" placeholder="From the courier\'s label or app"></div>') +
        (dr.id === 'other'
          ? '<div><label for="hand-link">Tracking link <span class="opt">(optional)</span></label><input id="hand-link" type="url" autocomplete="off" maxlength="400" value="' + esc(dr.link) + '" placeholder="https://"></div>' : '') +
        '<p class="hint">' + (own ? 'Your driver needs no tracking number. ' : '') +
          'The customer sees ' + (own ? 'this' : 'the courier and tracking number') + ' on their order page' +
          (o.email && state.channels && state.channels.customer ? (sending ? ', and gets an email as soon as you send it out' : '') : '') + '.</p>' +
        '<p class="err" id="hand-err" role="alert"></p>' +
        '<div class="hand-row">' +
          '<button class="d-next" type="submit" id="hand-go">' + (sending ? 'Send out for delivery' : 'Save courier') + '</button>' +
          (!sending && k ? '<button class="btn-line" type="button" id="hand-cancel">Cancel</button>' : '') +
        '</div>' +
      '</form></div>';
  }

  function wireCourier(o) {
    var form = $('#hand');
    var edit = $('#k-edit');
    if (edit) { edit.addEventListener('click', function () { state.editCourier = o.ref; fillDrawer(); var s = $('#hand-courier'); if (s) { s.focus(); } }); }
    if (!form) { return; }
    var dr = draft(o);
    ['hand-number', 'hand-name', 'hand-link'].forEach(function (id) {
      var f = $('#' + id);
      if (f) { f.addEventListener('input', function () { dr[{ 'hand-number': 'number', 'hand-name': 'name', 'hand-link': 'link' }[id]] = f.value; }); }
    });
    $('#hand-courier').addEventListener('change', function () {
      dr.id = this.value;
      fillDrawer();
      var next = $('#hand-name') || $('#hand-number') || $('#hand-go');
      if (next) { next.focus(); }
    });
    var cancel = $('#hand-cancel');
    if (cancel) { cancel.addEventListener('click', function () { state.editCourier = ''; delete state.drafts[o.ref]; fillDrawer(); }); }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var def = courierDef(dr.id);
      var err = $('#hand-err');
      var number = String(dr.number || '').trim();
      if (dr.id === 'other' && !String(dr.name || '').trim()) { err.textContent = 'Type the courier name.'; $('#hand-name').focus(); return; }
      if (!(def && def.own) && !number) { err.textContent = 'Add the tracking number. It is on the courier\'s label or in their app.'; $('#hand-number').focus(); return; }
      if (dr.id === 'other' && dr.link && !/^https:\/\//i.test(String(dr.link).trim())) { err.textContent = 'The tracking link must start with https://'; $('#hand-link').focus(); return; }
      prefs.lastCourier = dr.id;
      write(PREFS, prefs);
      var courier = { id: dr.id, number: def && def.own ? '' : number, name: dr.id === 'other' ? String(dr.name).trim() : '', link: dr.id === 'other' ? String(dr.link || '').trim() : '' };
      setStatus(o.ref, o.status === 'confirmed' ? 'out' : '', $('#hand-go'), courier);
    });
  }

  function fillDrawer() {
    var o = find(state.openRef);
    var d = $('#drawer');
    if (!o) { closeDrawer(); return; }
    var hist = {};
    (o.history || []).forEach(function (h) { hist[h.status] = h.at; });
    var reached = FLOW.indexOf(o.status);
    var steps = FLOW.map(function (s, i) {
      return '<li class="' + (o.status !== 'cancelled' && i <= reached ? 'is-done' : '') + '">' + esc(stepName(o, s)) +
        (hist[s] ? '<small>' + esc(when(hist[s])) + '</small>' : '') + '</li>';
    }).join('');
    var next = nextAction(o);
    var wa = waNumber(o.phone);
    var alerts = o.alerts ? Object.keys(o.alerts).map(function (k) {
      return ({ email: 'Email to you', whatsapp: 'WhatsApp to you', webhook: 'Slack / Discord' }[k] || k) + ': ' + o.alerts[k];
    }) : [];
    if (o.customerEmail) { alerts.push('Email to the customer: ' + o.customerEmail); }
    Object.keys(o.mailed || {}).forEach(function (k) {
      alerts.push('Email to the customer (' + ({ out: 'on its way', ready: 'ready to collect', delivered: 'delivered' }[k] || k) + '): ' + o.mailed[k]);
    });
    var handing = o.status === 'confirmed' && !isPickup(o);
    /* focus stays where it was when the drawer is redrawn */
    var active = document.activeElement && d.contains(document.activeElement) ? document.activeElement.id : '';

    d.innerHTML =
      '<div class="dr-head"><h2 id="dr-title">' + esc(o.ref) + '</h2><span class="d-time">' + esc(fullDate(o.at)) + '</span>' +
        '<button class="dr-close" type="button" id="dr-close" aria-label="Close">' + ICON.close + '</button></div>' +
      '<div class="dr-body">' +
        '<div class="dr-sec"><h3>' + (o.status === 'cancelled' ? 'Cancelled' : 'Progress') + '</h3>' +
          '<ol class="steps' + (o.status === 'cancelled' ? ' is-cancelled' : '') + '">' + steps + '</ol></div>' +
        '<div class="dr-sec"><h3>Customer</h3>' +
          '<div class="dr-who">' + esc(o.name) + '</div>' +
          '<p class="dr-line"><a href="' + esc(tel(o.phone)) + '">' + esc(o.phone) + '</a>' +
            (o.email ? ', <a href="mailto:' + esc(o.email) + '">' + esc(o.email) + '</a>' : '') + '</p>' +
          '<p class="dr-line">' + esc(o.address) + ', ' + esc(o.city) + '</p>' +
          (o.notes ? '<p class="dr-note">' + esc(o.notes) + '</p>' : '') +
          '<div class="dr-acts">' +
            '<a class="d-act" href="' + esc(tel(o.phone)) + '">' + ICON.phone + 'Call</a>' +
            (wa ? '<a class="d-act d-act--wa" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(waText(o)) + '" target="_blank" rel="noopener">' + ICON.wa + 'WhatsApp</a>' : '') +
            '<a class="d-act" href="' + esc(mapLink(o)) + '" target="_blank" rel="noopener">' + ICON.pin + 'Map</a>' +
            '<button class="d-act" type="button" id="copy-addr">Copy address</button>' +
            '<button class="d-act" type="button" id="copy-track">' + ICON.link + 'Copy tracking link</button>' +
          '</div></div>' +
        courierSection(o) +
        '<div class="dr-sec"><h3>Items</h3><ul class="dr-items">' +
          (o.items || []).map(function (it) {
            return '<li>' + (it.image ? '<img src="' + esc(imgSrc(it.image)) + '" alt="" loading="lazy">' : '<span></span>') +
              '<div class="nm">' + esc(it.name) + '<small>' + (it.sku ? 'SKU ' + esc(it.sku) + ', ' : '') + 'qty ' + esc(it.qty) +
                (it.unit != null ? ' at ' + esc(money(o, it.unit)) : '') + '</small></div>' +
              '<div class="pr">' + (it.total != null ? esc(money(o, it.total)) : '') + '</div></li>';
          }).join('') + '</ul>' +
          '<div class="dr-tot">' +
            '<div><span>Subtotal</span><span>' + esc(money(o, o.subtotal)) + '</span></div>' +
            '<div><span>' + (o.speed === 'urgent' ? 'Urgent delivery' : 'Delivery') + '</span><span>' + (o.delivery ? esc(money(o, o.delivery)) : 'Free') + '</span></div>' +
            (o.vat ? '<div><span>VAT</span><span>' + esc(money(o, o.vat)) + '</span></div>' : '') +
            '<div class="grand"><span>Total</span><span>' + esc(money(o, o.total)) + '</span></div>' +
          '</div></div>' +
        '<div class="dr-sec"><h3>Payment and delivery</h3><dl class="dr-kv">' +
          '<dt>Payment</dt><dd>' + esc(payName(o)) + (o.payment && !o.payment.paid ? ' (not paid yet)' : '') + '</dd>' +
          (o.stripe ? '<dt>Stripe</dt><dd>' + esc(o.stripe) + '</dd>' : '') +
          '<dt>Delivery</dt><dd>' + (isPickup(o) ? 'Collect from the shop' : (o.speed === 'urgent' ? 'Urgent' : 'Normal') + ', arrives ' + esc(o.eta || '')) + '</dd>' +
          (o.warnings && o.warnings.length ? '<dt>Check</dt><dd>' + esc(o.warnings.join('. ')) + '</dd>' : '') +
          (alerts.length ? '<dt>Alerts</dt><dd>' + esc(alerts.join('. ')) + '</dd>' : '') +
        '</dl></div>' +
        '<div class="dr-sec dr-foot">' +
          (next && !handing ? '<button class="d-next" type="button" id="dr-next" data-to="' + next.to + '">' + esc(next.text) + '</button>' : '') +
          (o.status === 'cancelled'
            ? '<button class="btn-line" type="button" id="dr-reopen">Reopen order</button>'
            : o.status !== 'delivered' ? '<button class="btn-line is-danger" type="button" id="dr-cancel">Cancel order</button>' : '') +
        '</div>' +
      '</div>';

    $('#dr-close').addEventListener('click', closeDrawer);
    $('#copy-addr').addEventListener('click', function () {
      var text = o.name + '\n' + o.phone + '\n' + o.address + ', ' + o.city;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Address copied.'); }, function () { toast('Could not copy. Select the address and copy it.'); });
    });
    $('#copy-track').addEventListener('click', function () {
      (navigator.clipboard ? navigator.clipboard.writeText(trackLink(o)) : Promise.reject()).then(function () {
        toast('Tracking link copied. Paste it to the customer: it opens their order without a login.');
      }, function () { toast('Could not copy the link.'); });
    });
    wireCourier(o);
    if (active && $('#' + active)) {
      var a = $('#' + active);
      a.focus();
      if (a.setSelectionRange && typeof a.value === 'string' && a.type !== 'url') { try { a.setSelectionRange(a.value.length, a.value.length); } catch (x) { /* ignore */ } }
    }
    var n = $('#dr-next');
    if (n) { n.addEventListener('click', function () { setStatus(o.ref, n.getAttribute('data-to'), n); }); }
    var c = $('#dr-cancel');
    if (c) {
      c.addEventListener('click', function () {
        /* two steps: the first press asks, the second cancels */
        if (!c.classList.contains('is-armed')) { c.classList.add('is-armed'); c.textContent = 'Press again to cancel'; return; }
        setStatus(o.ref, 'cancelled', c);
      });
    }
    var r = $('#dr-reopen');
    if (r) { r.addEventListener('click', function () { setStatus(o.ref, 'new', r); }); }
  }

  /* ------------------------------------------------------------ polling */

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(poll, ms);
  }
  function stopPolling() { clearTimeout(timer); timer = null; }

  function poll() {
    if (!state.key) { return; }
    var slowTimer = setTimeout(function () { state.slow = true; liveLabel(); }, 4000);
    call('/api/admin/orders' + (state.version ? '?v=' + encodeURIComponent(state.version) : '')).then(function (d) {
      state.lastOk = Date.now();
      state.failing = 0;
      take(d);
    }).catch(function (e) {
      if (e.status === 401 || e.status === 503) { signOut(); $('#g-msg').textContent = e.message; return; }
      state.failing++;
    }).then(function () {
      clearTimeout(slowTimer);
      state.slow = false;
      liveLabel();
      if (state.key) { schedule(document.visibilityState === 'visible' ? POLL_VISIBLE : POLL_HIDDEN); }
    });
  }

  function liveLabel() {
    var el = $('#live');
    if (!el) { return; }
    var span = el.querySelector('span');
    el.className = 'live';
    if (state.slow) { el.classList.add('is-waking'); span.textContent = 'Waking the server…'; return; }
    if (state.failing) { el.classList.add('is-off'); span.textContent = 'Offline, trying again'; return; }
    var s = Math.max(0, Math.round((Date.now() - state.lastOk) / 1000));
    span.textContent = 'Live, checked ' + (s < 5 ? 'just now' : s + ' s ago');
    /* refresh the "4 min ago" times every half minute */
    if (++tick % 30 === 0) {
      $$('.docket .d-time').forEach(function (t) { var o = find(t.closest('.docket').getAttribute('data-ref')); if (o) { t.textContent = when(o.at); } });
    }
  }

  /* ------------------------------------------------------------- begin */

  function boot() {
    var key = '';
    try { key = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch (e) { /* private mode */ }
    if (!key) { gate(); return; }
    state.key = key;
    $('#app').innerHTML = '<main class="gate"><div class="gate-card"><img src="' + LOGO + '" alt=""><h1>Orders desk</h1><p id="g-msg" class="gate-msg is-info">Opening…</p></div></main>';
    var waking = setTimeout(function () { var m = $('#g-msg'); if (m) { m.textContent = 'The server is waking up. This takes up to a minute the first time.'; } }, 4000);
    call('/api/admin/orders').then(function (d) { clearTimeout(waking); state.lastOk = Date.now(); start(d); })
      .catch(function (e) {
        clearTimeout(waking);
        if (e.status === 401) { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (x) { /* ignore */ } state.key = ''; gate('The saved key no longer works. Enter the current one.'); return; }
        state.key = '';
        gate(e.status ? e.message : 'The server did not answer. Check your connection and try again.');
      });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
