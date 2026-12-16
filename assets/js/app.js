/* ==========================================================================
   AZIZ COMPUTERS — core application script
   --------------------------------------------------------------------------
   Loaded on every page, after config.js and products.js.
   Provides: money formatting, catalogue queries, cart state (localStorage),
   wishlist, header/footer rendering, cart drawer, search, WhatsApp links.

   You should not need to edit this file to change business details or
   products — use assets/js/config.js and assets/js/products.js instead.
   ========================================================================== */

/* eslint-disable no-var */
var App = (function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */

  var STORAGE = {
    cart: 'aziz.cart.v1',
    wishlist: 'aziz.wishlist.v1',
    recent: 'aziz.recent.v1',
    restock: 'aziz.restock.v1'
  };

  /* localStorage with an in-memory fallback (private mode / sandboxes) */
  var store = (function () {
    var mem = {};
    var ok = false;
    try {
      window.localStorage.setItem('__t', '1');
      window.localStorage.removeItem('__t');
      ok = true;
    } catch (e) { ok = false; }
    return {
      get: function (k) {
        try { return ok ? window.localStorage.getItem(k) : (mem[k] || null); }
        catch (e) { return mem[k] || null; }
      },
      set: function (k, v) {
        try { if (ok) { window.localStorage.setItem(k, v); } else { mem[k] = v; } }
        catch (e) { mem[k] = v; }
      }
    };
  })();

  function readJSON(key, fallback) {
    var raw = store.get(key);
    if (!raw) { return fallback; }
    try {
      var parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) { store.set(key, JSON.stringify(value)); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function param(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (e) { return null; }
  }

  /* Whole amounts show without decimals (AED 2,299). Amounts with fils, such
     as a 5% VAT line, show both decimals (AED 114.95) so nothing is rounded
     away and the cart always adds up to exactly what Stripe charges. */
  function money(amount) {
    var n = Math.round((Number(amount) || 0) * 100) / 100;
    var whole = Math.abs(n - Math.round(n)) < 0.005;
    var opts = whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    var num;
    try { num = new Intl.NumberFormat(storeConfig.currencyLocale || 'en-AE', opts).format(n); }
    catch (e) {
      num = whole ? String(Math.round(n)) : n.toFixed(2);
      num = num.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    return storeConfig.currency + ' ' + num;
  }

  /* Placeholder used when a product photo is missing or fails to load */
  var FALLBACK_IMG = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">' +
    '<rect width="400" height="400" fill="#F0EFEA"/>' +
    '<rect x="140" y="150" width="120" height="90" rx="6" fill="none" stroke="#C3BFB2" stroke-width="7"/>' +
    '<path d="M170 250h60M200 240v10" stroke="#C3BFB2" stroke-width="7" stroke-linecap="round"/>' +
    '</svg>');

  function imgTag(src, alt, cls) {
    var safe = src && String(src).length ? src : FALLBACK_IMG;
    return '<img src="' + esc(safe) + '" alt="' + esc(alt || '') + '" loading="lazy"' +
      (cls ? ' class="' + cls + '"' : '') +
      ' onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'">';
  }

  /* ----------------------------------------------------------------- icons */
  var icons = {
    home: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3.5 10.5 12 3.8l8.5 6.7"/><path d="M5.8 9v10.7h4.4v-5.6h3.6v5.6h4.4V9"/></svg>',
    store: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 9.2 5.4 4.5h13.2L20 9.2"/><path d="M4 9.2c0 1.5 1.2 2.6 2.7 2.6s2.6-1.1 2.6-2.6c0 1.5 1.2 2.6 2.7 2.6s2.7-1.1 2.7-2.6c0 1.5 1.1 2.6 2.6 2.6S20 10.7 20 9.2"/><path d="M5.4 11.6v8h13.2v-8M10 19.6v-4.4h4v4.4"/></svg>',
    spark: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5c.6 3.9 1.9 5.3 5.8 6-3.9.7-5.2 2.1-5.8 6-.6-3.9-1.9-5.3-5.8-6 3.9-.7 5.2-2.1 5.8-6z"/><path d="M18.5 15.5c.3 1.6.8 2.2 2.4 2.5-1.6.3-2.1.9-2.4 2.5-.3-1.6-.8-2.2-2.4-2.5 1.6-.3 2.1-.9 2.4-2.5z"/></svg>',
    search: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
    cart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 4h2.2l2 12.2h11.2L21 7H6"/><circle cx="9.5" cy="20" r="1.4"/><circle cx="17.5" cy="20" r="1.4"/></svg>',
    heart: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7.5-4.6-7.5-9.6A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/></svg>',
    heartFill: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7.5-4.6-7.5-9.6A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/></svg>',
    user: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4S18.1 16.4 19.5 20"/></svg>',
    menu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    close: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 5l14 14M19 5 5 19"/></svg>',
    chevron: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m7 10 5 5 5-5"/></svg>',
    chevronLeft: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 5-7 7 7 7"/></svg>',
    chevronRight: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 5 7 7-7 7"/></svg>',
    play: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
    phone: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4h3.5l1.6 4-2 1.4a12 12 0 0 0 6.5 6.5l1.4-2 4 1.6V19a1.5 1.5 0 0 1-1.7 1.5A15.5 15.5 0 0 1 3.5 5.7 1.5 1.5 0 0 1 5 4z"/></svg>',
    mail: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.6 6.5 8.4 6 8.4-6"/></svg>',
    pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
    clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.3 2"/></svg>',
    whatsapp: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm5.8 14.03c-.25.69-1.44 1.32-1.99 1.37-.53.05-1.02.24-3.44-.72-2.9-1.14-4.73-4.1-4.87-4.29-.14-.19-1.16-1.54-1.16-2.94s.73-2.09 1-2.38c.26-.29.57-.36.76-.36l.55.01c.18.01.41-.07.64.49.25.6.83 2.07.9 2.22.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.31.38-.44.51-.15.14-.3.3-.13.59.17.29.76 1.26 1.63 2.04 1.12 1 2.07 1.31 2.36 1.46.29.15.46.12.63-.07.17-.19.73-.85.92-1.15.19-.29.39-.24.65-.14.26.1 1.65.78 1.93.92.29.14.48.22.55.34.07.12.07.7-.18 1.39z"/></svg>',
    bell: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10.2a6 6 0 0 1 12 0c0 4.6 1.8 6 1.8 6H4.2S6 14.8 6 10.2z"/><path d="M10 19.4a2.1 2.1 0 0 0 4 0"/></svg>',
    truck: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 7h10v9H3zM13 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.7"/><circle cx="17" cy="18" r="1.7"/></svg>',
    shield: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3.2 5 6v5.5c0 4.3 3 7.6 7 9.3 4-1.7 7-5 7-9.3V6z"/><path d="m9 12 2.2 2.2L15.4 10"/></svg>',
    award: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><circle cx="12" cy="9" r="5.8"/><path d="m8.6 13.7-1.6 7 5-2.6 5 2.6-1.6-7"/><path d="m12 6.2.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 8.3l2-.3z"/></svg>',
    box: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2.8 20.5 7v10L12 21.2 3.5 17V7z"/><path d="M3.5 7 12 11.2 20.5 7M12 11.2v10"/><path d="m7.8 4.9 8.5 4.3"/></svg>',
    users: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="9" cy="8.5" r="3.3"/><path d="M2.8 19.5c.9-3.5 3.3-5.3 6.2-5.3s5.3 1.8 6.2 5.3"/><path d="M15.6 5.4a3.2 3.2 0 0 1 0 6.2M17.4 14.4c1.9.6 3.2 2.3 3.8 5.1"/></svg>',
    badge: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.6Q16.4 1.4 17.9 6.1Q22.6 7.6 20.4 12Q22.6 16.4 17.9 17.9Q16.4 22.6 12 20.4Q7.6 22.6 6.1 17.9Q1.4 16.4 3.6 12Q1.4 7.6 6.1 6.1Q7.6 1.4 12 3.6z"/><path d="m8.7 12.1 2.2 2.2 4.4-4.5" stroke-linecap="round"/></svg>',
    cash: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/></svg>',
    tools: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M14.5 6.5a3.5 3.5 0 0 0 4.6 4.6l-8 8a2.3 2.3 0 0 1-3.3-3.3z"/><path d="M6 6l3 3"/></svg>',
    check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    laptop: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2.5 19h19"/></svg>',
    desktop: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="6" y="3" width="12" height="18" rx="1.6"/><path d="M9 7h6M9 10h3"/></svg>',
    gpu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="7" width="19" height="10" rx="1.5"/><circle cx="9" cy="12" r="2.4"/><circle cx="16" cy="12" r="2.4"/></svg>',
    gamepad: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7.4 7h9.2c2.4 0 4 1.7 4.4 4.2l.7 4.1c.3 1.8-.8 3.2-2.4 3.2-1 0-1.8-.5-2.5-1.4L15.3 15.5H8.7L7.2 17.1c-.7.9-1.5 1.4-2.5 1.4-1.6 0-2.7-1.4-2.4-3.2l.7-4.1C3.4 8.7 5 7 7.4 7z"/><path d="M8.3 9.7v3.2M6.7 11.3h3.2M15.2 12.5h.01M17.4 10.3h.01"/></svg>',
    cpu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3"/></svg>',
    board: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="6" height="6" rx="1"/><path d="M16 8h2M16 11h2M8 17h8"/></svg>',
    ram: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="8" width="19" height="8" rx="1.2"/><path d="M6 16v2M10 16v2M14 16v2M18 16v2"/></svg>',
    ssd: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="3.4"/></svg>',
    power: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="9" cy="12" r="3"/><path d="M15 10h3M15 14h3"/></svg>',
    case: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="2.5" width="14" height="19" rx="1.6"/><circle cx="12" cy="9" r="3"/><path d="M9 16h6"/></svg>',
    fan: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 10V5M14 12h5M12 14v5M10 12H5"/></svg>',
    smartphone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.6 5.2h2.8M11 18.6h2"/></svg>',
    tablet: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3" width="13.5" height="18" rx="2.2"/><path d="M8 18h2.500M21.300 5.400v10.800l-1.100 2.600-1.100-2.600V5.400a1.100 1.100 0 0 1 2.200 0z"/></svg>',
    monitor: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="18" height="12" rx="1.6"/><path d="M9 20h6M12 16v4"/></svg>',
    keyboard: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="6.5" width="19" height="11" rx="1.6"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M8 14h8"/></svg>',
    mouse: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3"/></svg>',
    printer: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8.500V3h10v5.500"/><path d="M7 17H5a2 2 0 0 1-2-2v-4.500a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7zM17.500 11.500h.01"/></svg>',
    headset: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.5" y="13" width="4.5" height="6" rx="1.6"/><rect x="17" y="13" width="4.5" height="6" rx="1.6"/></svg>',
    bag: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 8.2h13.6l1 11.3a1.5 1.5 0 0 1-1.5 1.6H5.7a1.5 1.5 0 0 1-1.5-1.6z"/><path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4"/></svg>',
    wifi: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3.5 9a13 13 0 0 1 17 0M6.5 12.5a8.5 8.5 0 0 1 11 0M9.5 16a4 4 0 0 1 5 0"/><circle cx="12" cy="19" r="1.2"/></svg>',
    plug: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v4"/></svg>',
    sun: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6"/></svg>',
    moon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.5 13.4A8.4 8.4 0 0 1 10.6 3.5a8.4 8.4 0 1 0 9.9 9.9z"/></svg>',
    instagram: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17" cy="7" r="1"/></svg>',
    facebook: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21v-8h2.7l.4-3h-3.1V8.2c0-.9.3-1.5 1.5-1.5h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3h2.7v8z"/></svg>',
    linkedin: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M6.9 20H4V9h2.9zM5.4 7.6A1.7 1.7 0 1 1 5.4 4a1.7 1.7 0 0 1 0 3.6zM20 20h-2.9v-5.4c0-1.3-.5-2.2-1.6-2.2-.9 0-1.4.6-1.6 1.2-.1.2-.1.5-.1.8V20H10.9V9h2.9v1.5a2.9 2.9 0 0 1 2.6-1.4c1.9 0 3.6 1.2 3.6 4z"/></svg>',
    tiktok: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 3c.4 2 1.6 3.3 3.5 3.5v2.6c-1.3.1-2.5-.2-3.6-.9v5.9a5.5 5.5 0 1 1-5.5-5.5c.3 0 .5 0 .8.1v2.7a2.8 2.8 0 1 0 2 2.7V3z"/></svg>',
    x: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 3h3l-6.6 7.5L21.8 21h-5.9l-4.3-5.6L6.6 21H3.5l7-8L2.6 3h6l3.9 5.2zm-1 16h1.6L8.1 4.6H6.4z"/></svg>'
  };

  /* ------------------------------------------------------------ catalogue */

  /* Some imported products carry all their photo addresses in one string
     ("a.webp?v=1, b.webp?v=1, ..."), so only the first photo showed. Split
     them, so the product page shows every photo. */
  products.forEach(function (p) {
    var list = Array.isArray(p.images) ? p.images : (p.images ? [p.images] : []);
    p.images = list.reduce(function (all, u) {
      return all.concat(String(u).split(/\s*,\s*(?=https?:\/\/)/));
    }, []).map(function (u) { return u.trim(); }).filter(Boolean);
  });

  /* Products that are the same model in another size, memory or colour
     (group / groupName / options in products.js, rules in variants.js):
     { group: [its versions, cheapest first] } */
  var families = Variants.families(products);
  var modelList = null;

  var Catalog = {
    /* every version of every product */
    all: function () { return products.slice(); },

    /* every product once: one of its versions stands for a group */
    models: function () { return (modelList = modelList || Catalog.collapse(products)).slice(); },

    /* the versions a customer can choose from, cheapest first ([p] when there is only one) */
    family: function (p) { return (p.group && families[p.group]) || [p]; },

    /* one per group, in the order given. By default the cheapest version in
       stock of those in the list; keepFirst: the one that comes first. */
    collapse: function (list, keepFirst) {
      var by = {};
      list.forEach(function (p) { if (families[p.group]) { (by[p.group] = by[p.group] || []).push(p); } });
      return list.filter(function (p) { return !families[p.group] || by[p.group][0] === p; }).map(function (p) {
        return !families[p.group] || keepFirst ? p : Variants.lead(by[p.group]);
      });
    },

    /* "iPhone 18 Pro Max — 512GB, Burgundy" */
    title: function (p) { return Variants.fullName(p); },

    /* How a product reads on a card or in a list. When p is the version its
       group starts from: the group's name and "from"; any other version says
       which one it is. more: the versions to choose from, 0 for none. */
    face: function (p) {
      var all = Catalog.family(p), start = all.length > 1 && Variants.lead(all) === p;
      var prices = all.map(Catalog.price);
      return {
        name: start ? p.groupName : Catalog.title(p),
        more: start ? all.length : 0,
        others: start ? 0 : all.length - 1,
        from: start && Math.max.apply(null, prices) > Math.min.apply(null, prices),
        chips: start ? Variants.summary(all) : [],
        href: 'product.html?p=' + encodeURIComponent(p.slug)
      };
    },

    byId: function (id) {
      for (var i = 0; i < products.length; i++) { if (products[i].id === id) { return products[i]; } }
      return null;
    },

    bySlug: function (slug) {
      for (var i = 0; i < products.length; i++) { if (products[i].slug === slug) { return products[i]; } }
      return null;
    },

    category: function (slug) {
      for (var i = 0; i < categories.length; i++) { if (categories[i].slug === slug) { return categories[i]; } }
      return null;
    },

    categoryName: function (slug) {
      var c = Catalog.category(slug);
      return c ? c.name : slug;
    },

    /* the name inside a sentence: "Storage & SSDs" -> "storage & SSDs" */
    categoryWords: function (slug) {
      return Catalog.categoryName(slug).replace(/[A-Za-z]+/g, function (w) { return /[A-Z].*[A-Z]/.test(w) ? w : w.toLowerCase(); });
    },

    countIn: function (slug) {
      return Catalog.models().filter(function (p) { return p.category === slug; }).length;
    },

    /* the subcategories of a category that have products, the fullest first
       -> [{ s: 'Gaming Monitor', n: 36 }] */
    subsOf: function (slug) {
      var by = {};
      products.forEach(function (p) {
        if (p.category === slug && p.subcategory) { (by[p.subcategory] = by[p.subcategory] || []).push(p); }
      });
      var names = Object.keys(by), sizes = names.every(function (s) { return /\d/.test(s); });
      return names.map(function (s) { return { s: s, n: Catalog.collapse(by[s]).length }; })
        /* "Up to 650W", "700W to 999W" ... run from small to large */
        .sort(function (x, y) { return sizes ? parseInt(/\d+/.exec(x.s)[0], 10) - parseInt(/\d+/.exec(y.s)[0], 10) : (y.n - x.n) || x.s.localeCompare(y.s); });
    },

    /* the shop page of a subcategory */
    subHref: function (slug, sub) {
      return 'shop.html?category=' + encodeURIComponent(slug) + '&sub=' + encodeURIComponent(sub);
    },

    /* every brand in config.js with its number of products: most products
       first, then those with none yet, A to Z -> [{ b, n }] */
    brandList: function () {
      return (typeof brands !== 'undefined' ? brands : []).map(function (b) {
        return { b: b, n: Catalog.models().filter(function (p) { return p.brand === b; }).length };
      }).sort(function (x, y) { return (y.n - x.n) || x.b.localeCompare(y.b); });
    },

    price: function (p) { return (p.salePrice != null && p.salePrice < p.price) ? p.salePrice : p.price; },

    discountPct: function (p) {
      if (p.salePrice == null || p.salePrice >= p.price) { return 0; }
      return Math.round(((p.price - p.salePrice) / p.price) * 100);
    },

    inStock: function (p) { return Number(p.stock) > 0; },

    /* keyword search across name, brand, sku, category, tags */
    search: function (query) {
      var q = String(query || '').trim().toLowerCase();
      if (!q) { return []; }
      var words = q.split(/\s+/);
      return products.filter(function (p) {
        var hay = [
          p.name, p.brand, p.sku, p.subcategory || '',
          Catalog.categoryName(p.category),
          (p.tags || []).join(' '),
          p.shortDescription || '',
          Variants.has(p) ? Catalog.title(p) : ''
        ].join(' ').toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      });
    },

    related: function (p, limit) {
      var own = Catalog.family(p);
      var others = Catalog.models().filter(function (x) { return own.indexOf(x) === -1; });
      var same = others.filter(function (x) { return x.category === p.category; });
      if (same.length < (limit || 4)) {
        var brandMatch = others.filter(function (x) {
          return x.brand === p.brand && x.category !== p.category;
        });
        same = same.concat(brandMatch);
      }
      return same.slice(0, limit || 4);
    },

    /* The main parts of a computer, read from its name and specifications:
       { cpu, gpu, ram, ssd, display, wifi, keyboard, colour } (only the ones
       found). Used by the exploded views (fx.js) and the spec chips that
       slide over a product photo on hover. Anything not stated in the
       listing is left out rather than guessed. */
    parts: function (p) {
      if (p._parts) { return p._parts; }
      var s = p.specifications || {};
      var n = String(p.name || '').replace(/[®™]/g, '').replace(/\s+/g, ' ');
      var all = n + ' | ' + Object.keys(s).map(function (k) { return k + ': ' + s[k]; }).join(' | ').replace(/[®™]/g, '');
      function m(re, src) { return re.exec(src || all); }
      var out = {}, c, g, r, d;
      /* processor */
      if ((c = m(/\bCore\s*Ultra\s*(\d)\s*(\d{3}[A-Z]{0,3})\b/i)) || (c = m(/\bUltra\s*(\d)[\s-]*(\d{3}[A-Z]{0,3})\b/i))) {
        out.cpu = 'Intel Core Ultra ' + c[1] + ' ' + c[2].toUpperCase();
      } else if ((c = m(/\bi([3579])[\s-]?(\d{4,5}[A-Z]{0,3})\b/i))) {
        out.cpu = 'Intel Core i' + c[1] + '-' + c[2].toUpperCase();
      } else if ((c = m(/\bRyzen\s*(AI\s*)?(\d)\s*(?:PRO\s*)?(HX\s*)?(\d{3,4}[A-Z]{0,3})?\b/i))) {
        out.cpu = 'AMD Ryzen ' + (c[1] ? 'AI ' : '') + c[2] + (c[3] ? ' HX' : '') + (c[4] ? ' ' + c[4].toUpperCase() : '');
      } else if ((c = m(/\bCore\s*([3579])\s*(\d{3}[A-Z]{1,2})\b/i))) {
        out.cpu = 'Intel Core ' + c[1] + ' ' + c[2].toUpperCase();
      }
      /* graphics: the memory only when the listing says it is graphics memory */
      if ((g = m(/\b(RTX|GTX)\s*(A?\d{3,4})\s*(Ti|SUPER)?\b/i))) {
        out.gpu = 'NVIDIA GeForce ' + g[1].toUpperCase() + ' ' + g[2] + (g[3] ? ' ' + (/ti/i.test(g[3]) ? 'Ti' : 'SUPER') : '');
        var after = all.slice(g.index + g[0].length, g.index + g[0].length + 40);
        var v = /^[\s,]*(?:Laptop\s*GPU[\s,]*)?(\d{1,2})\s*GB\s*\(?\s*(GDDR\d\w?|VRAM|GPU|Graphics)/i.exec(after);
        if (v) { out.gpu += ' ' + v[1] + ' GB' + (/GDDR/i.test(v[2]) ? ' ' + v[2].toUpperCase() : ''); }
      } else if ((g = m(/\bRadeon\s*(RX\s*)?(\d{3,4}[A-Z]{0,2})\b/i))) {
        out.gpu = 'AMD Radeon ' + (g[1] ? 'RX ' : '') + g[2].toUpperCase();
      } else if ((g = m(/\bIntel\s*(Arc|Iris\s*Xe)\b/i))) {
        out.gpu = 'Intel ' + g[1].replace(/\s+/, ' ') + ' graphics';
      }
      /* memory */
      if ((r = m(/\b(\d{1,3})\s*GB\s*(LPDDR\dX?|DDR\d)\b/i, n) || m(/\b(\d{1,3})\s*GB\s*(?:of\s*)?(?:RAM|Memory)\b/i, n))) {
        out.ram = r[1] + ' GB ' + (r[2] ? r[2].toUpperCase() : 'RAM');
      }
      /* storage */
      if ((d = m(/\b(\d(?:\.\d)?)\s*TB\b[^|,]{0,24}?\bSSD\b/i, n) || m(/\b(\d{3,4})\s*GB\b[^|,]{0,24}?\bSSD\b/i, n) ||
          m(/\b(\d(?:\.\d)?)\s*TB\s*(?:PCIe|NVMe|M\.2)/i, n))) {
        var gen = /Gen\s*(\d)/i.exec(d[0]);
        out.ssd = d[1] + (/TB/i.test(d[0]) ? ' TB ' : ' GB ') + (gen ? 'PCIe Gen ' + gen[1] + ' ' : (/PCIe|NVMe/i.test(d[0]) ? 'NVMe ' : '')) + 'SSD';
      }
      /* screen */
      var sz = m(/\b(1[0-8](?:\.\d)?)\s*(?:["″”]|''|-?\s?inch(?:es)?\b)/i, n);
      var hz = m(/\b(\d{2,3})\s*Hz\b/i, n);
      var res = m(/\b(WQUXGA|WQXGA|WUXGA|QHD\+?|FHD\+?|UHD\+?|2\.5K|2\.8K|3K|4K)(?=\W|$)(?!\s*Graphics)/i, n);
      var panel = m(/\b(OLED|IPS|Mini[- ]?LED)\b/i, n);
      if (sz || hz || res || panel) {
        out.display = [sz && sz[1] + '″', res && res[1].toUpperCase(), panel && panel[1].replace(/^mini[- ]?led$/i, 'Mini-LED').replace(/^(oled|ips)$/i, function (x) { return x.toUpperCase(); }),
          hz && hz[1] + ' Hz'].filter(Boolean).join(' · ');
      }
      var w = m(/\bWi-?Fi\s*(\d[E]?)\b/i);
      if (w) { out.wifi = 'Wi-Fi ' + w[1].toUpperCase(); }
      var k = m(/\b(?:(per-key|\d-zone)\s*)?(RGB|White)\b[\w\s-]{0,14}?(?:Keyboard|KB)\b/i) || m(/\b(Backlit|Esports-ready)\s*(?:Keyboard|KB)\b/i);
      if (k) {
        out.keyboard = /rgb/i.test(k[0]) ? (k[1] && /zone|key/i.test(k[1]) ? k[1] + ' ' : '') + 'RGB backlit'
          : (/white/i.test(k[0]) ? 'White backlit' : (/esports/i.test(k[0]) ? 'Esports-ready' : 'Backlit'));
      }
      var named = (/\b(Eclipse|Jaeger|Volt|Mecha|Storm|Interstellar|Lunar|Glacier|Platinum|Midnight|Cosmic|Mica)\s+[A-Z][a-z]+\b/.exec(n) || [])[0];
      var col = s.Colour || s.Color || named;
      /* "Black" in the specifications, "Eclipse Black" in the name: use the full name */
      if (named && col && named.toLowerCase().indexOf(String(col).toLowerCase()) > -1) { col = named; }
      if (col && col.length < 28) { out.colour = col; }
      p._parts = out;
      return out;
    },

    /* up to three short facts for the hover chips: "RTX 5060", "i7-13650HX", "16 GB" */
    keySpecs: function (p) {
      var x = Catalog.parts(p), list = [];
      if (x.gpu && !/Intel/.test(x.gpu)) { list.push(x.gpu.replace(/^(NVIDIA GeForce|AMD) /, '').replace(/\s+\d+\s*GB.*$/, '')); }
      if (x.cpu) { list.push(x.cpu.replace(/^Intel Core /, '').replace(/^AMD /, '')); }
      if (x.ram) { list.push(x.ram.replace(/ (RAM|DDR\d|LPDDR\dX?)$/, '') + ' RAM'); }
      if (list.length < 3 && x.ssd) { list.push(x.ssd.replace(/ (PCIe Gen \d |NVMe )?SSD$/, ' SSD')); }
      if (list.length < 3 && x.display) { list.push(x.display.split(' · ').slice(0, 2).join(' ')); }
      return list.slice(0, 3);
    },

    /* the same, but only what every version of it has in common */
    sharedSpecs: function (p) {
      var all = Catalog.family(p).map(Catalog.keySpecs);
      return all[0].filter(function (t) { return all.every(function (l) { return l.indexOf(t) !== -1; }); });
    }
  };

  /* ------------------------------------------------------------ recently viewed */

  var Recent = {
    list: function () {
      return readJSON(STORAGE.recent, []).filter(function (id) { return !!Catalog.byId(id); });
    },
    push: function (id) {
      /* another version of the same product takes its place in the list */
      var own = Catalog.family(Catalog.byId(id) || {}).map(function (p) { return p.id; });
      var list = Recent.list().filter(function (x) { return x !== id && own.indexOf(x) === -1; });
      list.unshift(id);
      writeJSON(STORAGE.recent, list.slice(0, 8));
    }
  };

  /* --------------------------------------------------------- "Notify me" */

  /* For a product that is out of stock: the customer leaves a WhatsApp number
     or an email address, and hears from us once when it is back. The request
     goes to server.js (POST /api/restock), which watches the stock numbers in
     products.js, emails the customer by itself and lists the WhatsApp numbers
     on the orders desk. If the server cannot be reached, the same request is
     offered as a WhatsApp message to the shop.
     The form sits on the product page; cards open it in a small window. */
  var Notify = {
    asked: function (id) {
      var a = readJSON(STORAGE.restock, {})[id];
      return a && Date.now() - a.at < 180 * 24 * 3600 * 1000 ? a : null;
    },

    doneHtml: function (p, a) {
      return '<div class="nt-done" role="status" tabindex="-1">' + icons.check +
        '<div><b>You are on the list</b><p>We will ' + (a.via === 'email' ? 'email ' : 'message you on WhatsApp at ') + '<span class="nt-to">' + esc(a.to) +
        '</span> when ' + esc(Variants.has(p) ? Variants.fullName(p) : 'it') + ' is back.</p>' +
        '<button type="button" class="nt-again" data-nt-again="' + esc(p.id) + '">Use another number or email</button></div></div>';
    },

    /* again: show the form even when this browser has already asked */
    html: function (p, again) {
      var a = Notify.asked(p.id);
      if (a && !again) { return Notify.doneHtml(p, a); }
      var email = a && a.via === 'email', id = 'nt-' + esc(p.id);
      function way(value, icon, text, on) {
        return '<label><input type="radio" name="via" value="' + value + '"' + (on ? ' checked' : '') + '><span>' + icon + text + '</span></label>';
      }
      return '<form class="nt" data-restock="' + esc(p.id) + '" novalidate>' +
        '<p class="nt-t">' + icons.bell + 'Tell me when it is back</p>' +
        '<p class="nt-p">' + esc(Variants.has(p) ? Variants.fullName(p) + ' is sold out' : 'It is sold out') + ' right now. We will message you once, as soon as you can buy it.</p>' +
        '<div class="nt-ways" role="radiogroup" aria-label="How should we tell you?">' +
          way('whatsapp', icons.whatsapp, 'WhatsApp', !email) + way('email', icons.mail, 'Email', email) + '</div>' +
        '<div class="field"><label for="' + id + '">' + (email ? 'Your email' : 'Your WhatsApp number') + '</label>' +
          '<input id="' + id + '" name="to" required aria-describedby="' + id + '-e" ' + Notify.field(email) + '>' +
          '<span class="error" id="' + id + '-e"></span></div>' +
        '<button class="btn btn-gold btn-block" type="submit">Notify me</button>' +
        '<div class="nt-msg" role="status"></div>' +
        '<p class="nt-s">We use it for this one message only.</p>' +
      '</form>';
    },
    field: function (email) {
      return email ? 'type="email" autocomplete="email" placeholder="you@example.com"'
        : 'type="tel" inputmode="tel" autocomplete="tel" placeholder="050 123 4567"';
    },

    /* in a small window, from a product card */
    open: function (p) {
      var d = document.getElementById('nt-dialog');
      if (!d) {
        d = document.createElement('dialog');
        d.id = 'nt-dialog';
        d.className = 'nt-dialog';
        d.setAttribute('aria-label', 'Tell me when it is back in stock');
        document.body.appendChild(d);
        d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-nt-close]')) { d.close(); } });
      }
      if (!d.showModal) { window.location.href = 'product.html?p=' + encodeURIComponent(p.slug) + '#notify'; return; }
      d.innerHTML = '<div class="nt-box"><button class="nt-x" type="button" data-nt-close aria-label="Close">' + icons.close + '</button>' +
        '<div class="nt-pic">' + imgTag(p.images && p.images[0], '') + '</div><div data-nt-host>' + Notify.html(p) + '</div></div>';
      d.showModal();
      var input = d.querySelector('input[name="to"]');
      if (input) { input.focus(); }
    },

    /* what is wrong with it, or '' */
    check: function (via, to) {
      if (via === 'email') { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) ? '' : 'Enter an email address like you@example.com.'; }
      var n = to.replace(/\D/g, '').length;
      return n >= 9 && n <= 15 ? '' : 'Enter your full number, for example 050 123 4567.';
    },

    send: function (form) {
      var p = Catalog.byId(form.getAttribute('data-restock'));
      var input = form.elements.to, via = form.elements.via.value, to = input.value.trim();
      var field = input.closest('.field'), bad = Notify.check(via, to);
      var btn = form.querySelector('[type="submit"]'), msg = form.querySelector('.nt-msg');
      field.classList.toggle('invalid', !!bad);
      field.querySelector('.error').textContent = bad;
      input.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad || !p) { input.focus(); return; }

      btn.disabled = true;
      btn.textContent = 'Saving…';
      msg.textContent = '';
      /* the server sleeps when nobody used it for a while and needs up to a minute to wake */
      var slow = window.setTimeout(function () { msg.textContent = 'Still saving. This can take up to a minute.'; }, 6000);
      var stop = window.AbortController ? new AbortController() : null;
      var late = window.setTimeout(function () { if (stop) { stop.abort(); } }, 75000);
      function over() { window.clearTimeout(slow); window.clearTimeout(late); btn.disabled = false; btn.textContent = 'Notify me'; }

      var body = { product: p.id };
      body[via === 'email' ? 'email' : 'phone'] = to;
      /* sent as plain text: no CORS pre-check, like the checkout's orders */
      fetch(String(storeConfig.apiBase || '').replace(/\/+$/, '') + '/api/restock',
        { method: 'POST', body: JSON.stringify(body), keepalive: true, signal: stop ? stop.signal : undefined })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
        .then(function (r) {
          over();
          if (r.ok && r.d.inStock) { msg.innerHTML = 'Good news: it is back in stock. <a href="product.html?p=' + encodeURIComponent(p.slug) + '">Reload the page</a> to buy it.'; return; }
          if (r.ok && r.d.ok) {
            var all = readJSON(STORAGE.restock, {}), a = all[p.id] = { via: via, to: to, at: Date.now() };
            writeJSON(STORAGE.restock, all);
            var host = form.parentNode;
            host.innerHTML = Notify.doneHtml(p, a);
            host.firstChild.focus({ preventScroll: true });
            return;
          }
          if ((r.status === 400 || r.status === 429) && r.d.error) { msg.textContent = r.d.error; return; }
          Notify.fallback(p, via, to, msg);
        })
        .catch(function () { over(); Notify.fallback(p, via, to, msg); });
    },

    fallback: function (p, via, to, msg) {
      msg.innerHTML = '<p>We could not save that just now. Send us the same request on WhatsApp and we will tell you when it is back.</p>' +
        '<a class="btn btn-whatsapp btn-block" target="_blank" rel="noopener" href="' + esc(WhatsApp.link('Hello, please tell me when this is back in stock:\n' +
          Catalog.title(p) + '\nSKU: ' + p.sku + (via === 'email' ? '\nMy email: ' + to : ''))) + '">' + icons.whatsapp + ' Ask on WhatsApp</a>';
    },

    wire: function () {
      document.addEventListener('submit', function (e) {
        if (e.target.matches && e.target.matches('form[data-restock]')) { e.preventDefault(); Notify.send(e.target); }
      });
      document.addEventListener('change', function (e) {
        var form = e.target.name === 'via' && e.target.closest('form[data-restock]');
        if (!form) { return; }
        /* WhatsApp or email: the same box, with the right label and keyboard */
        var email = e.target.value === 'email', input = form.elements.to, field = input.closest('.field');
        field.classList.remove('invalid');
        field.querySelector('label').textContent = email ? 'Your email' : 'Your WhatsApp number';
        input.type = email ? 'email' : 'tel';
        input.setAttribute('inputmode', email ? 'email' : 'tel');
        input.setAttribute('autocomplete', email ? 'email' : 'tel');
        input.placeholder = email ? 'you@example.com' : '050 123 4567';
        input.value = '';
      });
      /* wake the server while the customer types */
      var woken = false;
      document.addEventListener('focusin', function (e) {
        if (woken || !e.target.closest || !e.target.closest('form[data-restock]')) { return; }
        woken = true;
        try { fetch(String(storeConfig.apiBase || '').replace(/\/+$/, '') + '/healthz', { mode: 'no-cors' }).catch(function () {}); } catch (err) { /* ignore */ }
      });
      document.addEventListener('click', function (e) {
        var ask = e.target.closest('[data-notify]');
        if (ask) { Notify.open(Catalog.byId(ask.getAttribute('data-notify'))); return; }
        var again = e.target.closest('[data-nt-again]');
        if (again) {
          var host = again.closest('.nt-done').parentNode;
          host.innerHTML = Notify.html(Catalog.byId(again.getAttribute('data-nt-again')), true);
          host.querySelector('input[name="to"]').focus();
        }
      });
    }
  };

  /* ------------------------------------------------------------- wishlist */

  var Wishlist = {
    ids: function () {
      return readJSON(STORAGE.wishlist, []).filter(function (id) { return !!Catalog.byId(id); });
    },
    has: function (id) { return Wishlist.ids().indexOf(id) !== -1; },
    toggle: function (id) {
      var list = Wishlist.ids();
      var i = list.indexOf(id);
      if (i === -1) { list.push(id); } else { list.splice(i, 1); }
      writeJSON(STORAGE.wishlist, list);
      UI.syncCounts();
      return i === -1;
    }
  };

  /* ---------------------------------------------------------------- theme */

  /* Two themes: 'light' (blue gradient) and 'dark' (gold gradient).
     The choice is remembered per visitor. storeConfig.defaultTheme decides
     what a first-time visitor sees: 'auto' follows their device setting. */
  var Theme = {
    KEY: 'aziz.theme',

    saved: function () {
      var v = store.get(Theme.KEY);
      return (v === 'light' || v === 'dark') ? v : null;
    },

    systemPrefersDark: function () {
      try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; }
      catch (e) { return false; }
    },

    current: function () {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    },

    /* write the palette from config over the CSS variables */
    apply: function (mode, remember) {
      var t = (storeConfig.theme && storeConfig.theme[mode]) || {};
      var root = document.documentElement;
      root.setAttribute('data-theme', mode);
      if (t.accent) { root.style.setProperty('--gold', t.accent); }
      if (t.accentDeep) { root.style.setProperty('--gold-deep', t.accentDeep); }
      if (t.gradient) { root.style.setProperty('--grad', t.gradient); }
      if (t.tint) { root.style.setProperty('--tint', t.tint); }
      if (remember) { store.set(Theme.KEY, mode); }
      Theme.syncButtons();
    },

    toggle: function () {
      Theme.apply(Theme.current() === 'dark' ? 'light' : 'dark', true);
    },

    syncButtons: function () {
      var dark = Theme.current() === 'dark';
      var nodes = document.querySelectorAll('[data-theme-toggle]');
      Array.prototype.forEach.call(nodes, function (btn) {
        /* the menu drawer's switch shows both sides, the current one lit */
        btn.innerHTML = btn.classList.contains('mn-theme')
          ? '<b' + (dark ? '' : ' class="is-on"') + '>' + icons.sun + 'Light</b><b' + (dark ? ' class="is-on"' : '') + '>' + icons.moon + 'Dark</b>'
          : (dark ? icons.sun : icons.moon) + '<span>' + (dark ? 'Light' : 'Dark') + '</span>';
        btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
        btn.setAttribute('aria-label', 'Switch to ' + (dark ? 'light' : 'dark') + ' theme');
      });
    },

    init: function () {
      var choice = Theme.saved();
      if (!choice) {
        var def = storeConfig.defaultTheme || 'auto';
        choice = def === 'auto' ? (Theme.systemPrefersDark() ? 'dark' : 'light') : def;
      }
      Theme.apply(choice, false);

      /* follow the device setting until the visitor picks a side themselves */
      try {
        if (window.matchMedia) {
          var mq = window.matchMedia('(prefers-color-scheme: dark)');
          var onChange = function (e) {
            if (!Theme.saved() && (storeConfig.defaultTheme || 'auto') === 'auto') {
              Theme.apply(e.matches ? 'dark' : 'light', false);
            }
          };
          if (mq.addEventListener) { mq.addEventListener('change', onChange); }
          else if (mq.addListener) { mq.addListener(onChange); }
        }
      } catch (e) { /* matchMedia unavailable — ignore */ }
    }
  };

  /* ----------------------------------------------------------------- cart */

  var speedNow = null; /* the delivery speed picked at checkout (see Cart.speed) */
  var Cart = {
    lines: [],

    load: function () {
      Cart.lines = readJSON(STORAGE.cart, [])
        .filter(function (l) { return l && Catalog.byId(l.id); })
        .map(function (l) { return { id: l.id, qty: Cart.clamp(l.id, parseInt(l.qty, 10) || 1) }; });
    },

    save: function () { writeJSON(STORAGE.cart, Cart.lines); },

    clamp: function (id, qty) {
      var p = Catalog.byId(id);
      var max = p ? Math.max(1, Number(p.stock) || 1) : 99;
      if (isNaN(qty) || qty < 1) { return 1; }
      return Math.min(qty, Math.min(max, 99));
    },

    find: function (id) {
      for (var i = 0; i < Cart.lines.length; i++) { if (Cart.lines[i].id === id) { return Cart.lines[i]; } }
      return null;
    },

    add: function (id, qty) {
      var p = Catalog.byId(id);
      if (!p) { return false; }
      if (!Catalog.inStock(p)) { UI.toast('That one is out of stock. We can tell you when it is back.'); return false; }
      var line = Cart.find(id);
      var want = (line ? line.qty : 0) + (qty || 1);
      if (line) { line.qty = Cart.clamp(id, want); } else { Cart.lines.push({ id: id, qty: Cart.clamp(id, want) }); }
      Cart.save();
      UI.renderCart();
      UI.bump();
      UI.toast(Catalog.title(p) + ' added to cart');
      return true;
    },

    setQty: function (id, qty) {
      var line = Cart.find(id);
      if (!line) { return; }
      if (qty < 1) { Cart.remove(id); return; }
      var clamped = Cart.clamp(id, qty);
      if (clamped < qty) { UI.toast('Only ' + clamped + ' in stock right now'); }
      line.qty = clamped;
      Cart.save();
      UI.renderCart();
    },

    remove: function (id) {
      var p = Catalog.byId(id);
      Cart.lines = Cart.lines.filter(function (l) { return l.id !== id; });
      Cart.save();
      UI.renderCart();
      if (p) { UI.toast(Catalog.title(p) + ' removed'); }
    },

    clear: function () {
      Cart.lines = [];
      Cart.speed('normal'); /* an order is placed: the next one starts on Normal delivery again */
      Cart.save(); UI.renderCart();
    },

    count: function () {
      return Cart.lines.reduce(function (n, l) { return n + l.qty; }, 0);
    },

    subtotal: function () {
      return Cart.lines.reduce(function (sum, l) {
        var p = Catalog.byId(l.id);
        return p ? sum + Catalog.price(p) * l.qty : sum;
      }, 0);
    },

    savings: function () {
      return Cart.lines.reduce(function (sum, l) {
        var p = Catalog.byId(l.id);
        if (!p || p.salePrice == null || p.salePrice >= p.price) { return sum; }
        return sum + (p.price - p.salePrice) * l.qty;
      }, 0);
    },

    /* 'normal' or 'urgent', picked at checkout; kept for this visit (tab) only.
       Urgent counts only while it is offered (not Saturday after the cut-off
       or Sunday): then the order goes Normal. */
    speed: function (set) {
      if (set) {
        speedNow = set === 'urgent' ? 'urgent' : 'normal';
        try { sessionStorage.setItem('aziz.delivery', speedNow); } catch (e) { /* private mode */ }
      }
      if (!speedNow) { try { speedNow = sessionStorage.getItem('aziz.delivery'); } catch (e) { /* ignore */ } }
      return speedNow === 'urgent' && UI.urgentOffered() ? 'urgent' : 'normal';
    },

    /* the delivery charge for the chosen speed (rules: delivery.js; numbers:
       config.js). server.js charges a card payment exactly the same. */
    delivery: function () {
      var sub = Cart.subtotal();
      if (sub <= 0) { return 0; }
      if (typeof Delivery !== 'undefined') { return Delivery.fee(storeConfig, Cart.speed(), sub); }
      return sub >= storeConfig.freeDeliveryOver ? 0 : storeConfig.deliveryFee;
    },

    /* "Urgent delivery" / "Normal delivery" */
    speedName: function () { return Cart.speed() === 'urgent' ? 'Urgent delivery' : 'Normal delivery'; },

    /* "within 24 hours" / "within 48–72 hours" for the chosen speed, ordered now */
    arrival: function () {
      if (typeof Delivery === 'undefined') { return ''; }
      return Delivery.promise(storeConfig, Delivery.plan(storeConfig, Date.now()), Cart.speed());
    },

    /* Prices in products.js are EXCLUDING VAT. VAT is ADDED ON TOP of the
       goods plus delivery, rounded to the nearest fils. server.js uses exactly
       the same rule (in whole fils). The rate comes from vatRate in config.js;
       set it to 0 to switch VAT off. */
    vatPortion: function () {
      var rate = storeConfig.vatRate || 0;
      if (!rate) { return 0; }
      var baseFils = Math.round((Cart.subtotal() + Cart.delivery()) * 100);
      return Math.round(baseFils * rate) / 100;
    },

    /* grand total = goods + delivery + VAT, in whole fils */
    total: function () {
      return Math.round((Cart.subtotal() + Cart.delivery()) * 100 + Cart.vatPortion() * 100) / 100;
    },

    /* "VAT (5%)" for labels, whatever the rate in config.js is */
    vatLabel: function () {
      return 'VAT (' + (Math.round((storeConfig.vatRate || 0) * 10000) / 100) + '%)';
    },

    detailed: function () {
      return Cart.lines.map(function (l) {
        var p = Catalog.byId(l.id);
        return { product: p, qty: l.qty, lineTotal: Catalog.price(p) * l.qty };
      }).filter(function (x) { return !!x.product; });
    }
  };

  /* ------------------------------------------------ designed live banners */
  /* Banners built from the real catalogue every time the page loads: product
     photos, prices and discounts come from products.js, so a banner never
     shows a price, a discount or a product you don't have. A banner whose
     products are all gone (or whose "up to X% off" would be 0%) hides itself.
     Set up in config.js -> heroCarousel, dealsAd, newArrivalsAd. */
  var Promo = {
    themes: ['gold', 'blue', 'violet', 'emerald', 'red'],

    /* the products a banner is about:
       { category, only: 'deals'|'new'|'featured', match: 'word, word', ids: [...],
         sort: 'discount'|'price'|'price-high'|'featured', show: 3 } */
    pool: function (spec, exclude) {
      spec = spec || {};
      var list = (spec.ids && spec.ids.length)
        ? spec.ids.map(Catalog.byId).filter(function (p) { return !!p; })
        : products.slice();
      list = list.filter(Catalog.inStock);
      if (spec.category) {
        var cats = [].concat(spec.category);
        list = list.filter(function (p) { return cats.indexOf(p.category) !== -1; });
      }
      if (spec.only === 'deals') { list = list.filter(function (p) { return Catalog.discountPct(p) > 0; }); }
      if (spec.only === 'new') { list = list.filter(function (p) { return p.newProduct; }); }
      if (spec.only === 'featured') { list = list.filter(function (p) { return p.featured; }); }
      if (spec.match) {
        var words = String(spec.match).toLowerCase().split(/\s*,\s*/).filter(Boolean);
        list = list.filter(function (p) {
          var hay = (p.name + ' ' + (p.groupName || '') + ' ' + (p.tags || []).join(' ') + ' ' + (p.subcategory || '')).toLowerCase();
          return words.some(function (w) { return hay.indexOf(w) !== -1; });
        });
      }
      var sort = spec.sort || (spec.only === 'deals' ? 'discount' : '');
      var by = {
        discount: function (a, b) { return Catalog.discountPct(b) - Catalog.discountPct(a); },
        price: function (a, b) { return Catalog.price(a) - Catalog.price(b); },
        'price-high': function (a, b) { return Catalog.price(b) - Catalog.price(a); },
        featured: function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || Catalog.discountPct(b) - Catalog.discountPct(a); }
      }[sort];
      if (by) { list.sort(by); }
      /* the products to show, each model once: skip ones already on screen nearby, if possible */
      var once = Catalog.collapse(list, true);
      var near = (exclude || []).map(Catalog.byId).filter(Boolean);
      var shown = once.filter(function (p) { return !near.some(function (x) { return x === p || (x.group && x.group === p.group); }); });
      return { all: list, show: (shown.length ? shown : once).slice(0, spec.show || 3) };
    },

    stats: function (list) {
      /* versions of one model count as one product */
      var s = { count: Catalog.collapse(list).length, maxOff: 0, from: Infinity, brands: [],
        deals: Catalog.collapse(list.filter(function (p) { return Catalog.discountPct(p) > 0; })).length };
      list.forEach(function (p) {
        s.maxOff = Math.max(s.maxOff, Catalog.discountPct(p));
        s.from = Math.min(s.from, Catalog.price(p));
        if (s.brands.indexOf(p.brand) === -1) { s.brands.push(p.brand); }
      });
      if (s.from === Infinity) { s.from = 0; }
      return s;
    },

    /* "Up to *{maxOff}% off*" -> "Up to <em>28% off</em>". Returns null when a
       number it needs is zero, so the banner is left out rather than wrong. */
    fill: function (text, s) {
      if (!text) { return ''; }
      var bad = false;
      var need = function (v) { if (!v) { bad = true; } return v; };
      var out = esc(text).replace(/\{(\w+)\}/g, function (m, k) {
        if (k === 'maxOff') { return need(s.maxOff); }
        if (k === 'deals') { return need(s.deals); }
        if (k === 'count') { return need(s.count); }
        if (k === 'from') { need(s.count); return esc(money(s.from)).replace(/ /g, '&nbsp;'); }
        if (k === 'brands') {
          var b = s.brands.slice(0, 4);
          return esc(b.length > 1 ? b.slice(0, -1).join(', ') + ' and ' + b[b.length - 1] : b.join(''));
        }
        return m;
      }).replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return bad ? null : out;
    },

    /* "Lenovo Legion 5 15IRX10 – 15.1in OLED ..." -> "Lenovo Legion 5 15IRX10" */
    shortName: function (p) {
      var n = String(Variants.has(p) ? p.groupName : p.name).replace(/\([^)]*\)/g, ' ').split(/\s[|–—-]\s|[,:|]/)[0].replace(/\s+/g, ' ').trim();
      return n.length > 48 ? n.slice(0, 47).replace(/\s+\S*$/, '') + '…' : n;
    },

    price: function (p) {
      var off = Catalog.discountPct(p);
      return '<span class="promo-price"><b>' + esc(money(Catalog.price(p))) + '</b>' +
        (off ? '<s>' + esc(money(p.price)) + '</s>' : '') + '</span>';
    },

    /* the round "−28%" badge: only for a saving worth shouting about (the
       crossed-out old price still shows smaller savings) */
    badge: function (p) {
      var off = Catalog.discountPct(p);
      return off >= 5 ? '<span class="promo-off">−' + off + '%</span>' : '';
    },

    figure: function (p, i) {
      return '<figure class="promo-prod promo-prod--' + (i + 1) + '">' +
        '<span class="promo-prod-img">' + imgTag(p.images && p.images[0], '') + '</span>' +
        (i === 0 ? '<figcaption><span class="promo-prod-name">' + esc(Promo.shortName(p)) + '</span>' + Promo.price(p) + '</figcaption>' : '') +
        Promo.badge(p) +
        '</figure>';
    },

    kicker: function (text) { return text ? '<span class="promo-kicker"><i></i>' + esc(text) + '</span>' : ''; },
    theme: function (t) { return Promo.themes.indexOf(t) !== -1 ? t : 'gold'; },
    plain: function (html) { return String(html || '').replace(/<[^>]+>/g, ''); },

    /* one designed carousel slide -> { cls, label, html } or null */
    slide: function (s) {
      var pool = Promo.pool(s.products);
      if (s.products && !pool.all.length) { return null; }
      var st = Promo.stats(pool.all);
      var title = Promo.fill(s.title, st), text = Promo.fill(s.text, st), cta = Promo.fill(s.cta, st);
      if (title === null || text === null) { return null; }
      if (cta === null) { cta = esc(String(s.cta).replace(/\s*\{\w+\}\s*/g, ' ').trim()); }
      var stage = s.products ? pool.show : [];
      return {
        cls: 'promo promo--' + Promo.theme(s.theme),
        label: Promo.plain(title) || esc(s.alt || 'Promotion'),
        html:
          '<div class="promo-bg">' +
            (s.background ? '<img class="promo-bg-img" src="' + esc(s.background) + '" alt="">' : '') +
          '</div>' +
          '<div class="promo-inner">' +
            '<div class="promo-copy">' +
              Promo.kicker(s.kicker) +
              (title ? '<h3 class="promo-title">' + title + '</h3>' : '') +
              (text ? '<p class="promo-text">' + text + '</p>' : '') +
              (s.points && s.points.length ? '<ul class="promo-points">' + s.points.slice(0, 3).map(function (pt) {
                return '<li>' + icons.check + esc(pt) + '</li>';
              }).join('') + '</ul>' : '') +
              (cta ? '<span class="promo-cta">' + cta + '<span aria-hidden="true">→</span></span>' : '') +
            '</div>' +
            (stage.length ? '<div class="promo-stage promo-stage--' + stage.length + '">' + stage.map(Promo.figure).join('') + '</div>' : '') +
          '</div>'
      };
    },

    /* the wide strip under "On offer now" / "Just landed" -> html or null */
    strip: function (ad, exclude) {
      var isNew = ad.type === 'new';
      var spec = ad.products || (isNew ? { only: 'new' } : { only: 'deals' });
      var pool = Promo.pool(spec, exclude);
      if (!pool.all.length) { return null; }
      var st = Promo.stats(pool.all);
      var title = Promo.fill(ad.title || (isNew ? '*{count} new arrivals* on the shelf' : 'Up to *{maxOff}% off* right now'), st);
      var sub = Promo.fill(ad.subtitle || (isNew ? '{brands} · starting at {from}' : '{deals} products on offer · from {from}'), st);
      if (title === null || sub === null) { return null; }
      var cta = Promo.fill(ad.cta || (isNew ? 'See what\'s new' : 'All {deals} deals'), st) || esc(ad.cta || 'Shop now');
      var big = isNew ? '<span class="pstrip-big pstrip-big--word">New</span>'
        : (st.maxOff ? '<span class="pstrip-big">−' + st.maxOff + '<small>%</small></span>' : '');
      return '<a class="pstrip promo--' + Promo.theme(ad.theme) + '" href="' + esc(ad.href || (isNew ? 'shop.html?new=1' : 'shop.html?deals=1')) +
          '" aria-label="' + Promo.plain(title) + '">' +
        '<div class="pstrip-lead">' + big +
          '<div class="pstrip-copy">' + Promo.kicker(ad.kicker || (isNew ? 'JUST LANDED' : 'PRICE DROPS')) +
            '<b class="pstrip-title">' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' +
        '</div>' +
        (ad.points && ad.points.length ? '<ul class="pstrip-points">' + ad.points.slice(0, 3).map(function (pt) {
          return '<li>' + icons.check + esc(pt) + '</li>';
        }).join('') + '</ul>' : '') +
        '<ul class="pstrip-items">' + pool.show.map(function (p) {
          return '<li><span class="pstrip-thumb">' + imgTag(p.images && p.images[0], '') + '</span>' +
            '<span class="pstrip-info"><span class="pstrip-name">' + esc(Promo.shortName(p)) + '</span>' + Promo.price(p) + '</span>' +
            Promo.badge(p) + '</li>';
        }).join('') + '</ul>' +
        '<span class="promo-cta">' + cta + '<span aria-hidden="true">→</span></span>' +
      '</a>';
    },

    /* one tile of the grid under the hero (config.js -> adBannersHero) ->
       html or null. shape: 'tall' (left and right) or 'wide' (middle).
       area: its place in the grid ('l', 'r', 'm1', 'm2'). exclude: product
       ids already shown in other tiles. A picture or clip is always shown
       whole, at its own shape. */
    tile: function (b, shape, area, exclude) {
      var one = b.product ? Catalog.byId(b.product) : null;
      if (b.product && (!one || !Catalog.inStock(one))) { return null; }
      var isProducts = b.type === 'products', isVideo = b.type === 'video';
      var spec = b.products || (isProducts ? { only: 'featured' } : null);
      var pool = spec ? Promo.pool(spec, exclude) : null;
      if (pool && !pool.all.length) { return null; }
      var st = Promo.stats(one ? [one] : (pool ? pool.all : []));
      var title = (one && !b.title) ? esc(Promo.shortName(one)) : Promo.fill(b.title, st);
      var text = Promo.fill(b.text, st);
      if (title === null || text === null) { return null; }
      var cta = Promo.fill(b.cta || (one ? 'View deal' : ''), st);
      if (cta === null) { cta = esc(String(b.cta).replace(/\s*\{\w+\}\s*/g, ' ').trim()); }
      var href = b.href || (one ? 'product.html?p=' + encodeURIComponent(one.slug) : 'shop.html');

      var media;
      if (isProducts) {
        media = '<span class="hb-stage hb-stage--' + pool.show.length + '">' + pool.show.map(function (p, i) {
          return '<span class="hb-prod hb-prod--' + (i + 1) + '">' + imgTag(p.images && p.images[0], '') +
            (i === 0 ? Promo.badge(p) : '') + '</span>';
        }).join('') + '</span>';
      } else if (isVideo) {
        /* preload="none": the clip is only downloaded once it scrolls into view */
        media = '<video class="hb-video" muted loop playsinline preload="none"' +
          (b.poster ? ' poster="' + esc(b.poster) + '"' : '') + '>' +
          '<source src="' + esc(b.src) + '" type="video/mp4"></video>';
      } else {
        media = '<span class="hb-pic">' + imgTag(b.src, b.alt || '').replace(' loading="lazy"', ' decoding="async"') + '</span>';
      }
      var points = shape === 'tall' && b.points && b.points.length
        ? '<ul class="hb-points">' + b.points.slice(0, 3).map(function (pt) { return '<li>' + icons.check + esc(pt) + '</li>'; }).join('') + '</ul>'
        : '';
      /* a tall tile about a group also lists its top products, as many as
         fit in the room left (the rest are hidden by the layout) */
      var picks = shape === 'tall' && pool && !isProducts
        ? '<ul class="hb-picks"><li class="hb-picks-pad" aria-hidden="true"></li>' + pool.show.map(function (p) {
            return '<li><span class="hb-pick-img">' + imgTag(p.images && p.images[0], '') + '</span>' +
              '<span class="hb-pick-info"><span class="hb-pick-name">' + esc(Promo.shortName(p)) + '</span>' +
              Promo.price(p) + '</span></li>';
          }).join('') + '</ul>'
        : '';
      var off = one ? Catalog.discountPct(one) : 0;
      /* "RTX 5060 · 16 GB · 1 TB SSD" -> a row of spec chips */
      var parts = text ? text.split(' · ') : [];
      var copy = Promo.kicker(b.kicker) +
        (title ? '<b class="hb-title">' + title + '</b>' : '') +
        (parts.length > 1 ? '<span class="hb-specs">' + parts.map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</span>'
          : (text ? '<span class="hb-text">' + text + '</span>' : '')) +
        (one ? '<span class="hb-price">' + Promo.price(one) + (off >= 5 ? '<span class="hb-off">−' + off + '%</span>' : '') + '</span>' : '') +
        points;
      var body = copy || cta
        ? '<span class="hb-body"><span class="hb-copy">' + copy + '</span>' + picks +
            (cta ? '<span class="promo-cta">' + cta + '<span aria-hidden="true">→</span></span>' : '') + '</span>'
        : '';
      var label = Promo.plain(title) || esc(b.alt || 'Promotion');
      if (one) { label += ', ' + esc(money(Catalog.price(one))); }

      return '<div class="hb hb--' + shape + ' hb--' + (isProducts ? 'products' : isVideo ? 'video' : 'image') +
          (body ? '' : ' hb--bare') + ' promo promo--' + Promo.theme(b.theme) + '" style="grid-area:' + area + '">' +
        '<a class="hb-link" href="' + esc(href) + '" aria-label="' + label + '">' +
          '<span class="hb-media">' + media + '</span>' + body +
        '</a>' +
        (isVideo ? '<button class="hb-play" type="button"></button>' : '') +
      '</div>';
    },

    /* once the tiles are on the page: fit each frame to its picture, play a
       clip only while it is on screen (with a pause button), and let the
       tiles rise in as they scroll into view */
    wireTiles: function (host) {
      var PAUSE = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
      var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      var IO = window.IntersectionObserver;

      Array.prototype.forEach.call(host.querySelectorAll('.hb-pic img'), function (img) {
        function fit() {
          if (img.naturalWidth && img.naturalHeight) {
            img.parentNode.style.setProperty('--ar', img.naturalWidth + ' / ' + img.naturalHeight);
          }
        }
        if (img.complete) { fit(); } else { img.addEventListener('load', fit); }
      });

      Array.prototype.forEach.call(host.querySelectorAll('.hb--video'), function (tile) {
        var v = tile.querySelector('video'), btn = tile.querySelector('.hb-play');
        var seen = !IO, stopped = still; /* asked for less motion: they start it themselves */
        function sync() {
          var go = seen && !stopped && !document.hidden;
          if (go && v.paused) { var pr = v.play(); if (pr && pr.catch) { pr.catch(function () {}); } }
          if (!go && !v.paused) { v.pause(); }
          btn.innerHTML = stopped ? icons.play : PAUSE;
          btn.setAttribute('aria-label', stopped ? 'Play the video' : 'Pause the video');
        }
        btn.addEventListener('click', function () { stopped = !stopped; sync(); });
        document.addEventListener('visibilitychange', sync);
        if (IO) { new IO(function (es) { seen = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0.35 }).observe(v); }
        sync();
      });

      if (IO && !still) {
        host.classList.add('hb-anim');
        var io = new IO(function (es) {
          es.forEach(function (e) {
            if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
          });
        }, { threshold: 0.12 });
        Array.prototype.forEach.call(host.querySelectorAll('.hb'), function (t) { io.observe(t); });
      }
    }
  };

  /* ------------------------------------------------------------- WhatsApp */

  var WhatsApp = {
    base: function () { return 'https://wa.me/' + String(storeConfig.whatsapp).replace(/\D/g, ''); },

    link: function (text) { return WhatsApp.base() + '?text=' + encodeURIComponent(text); },

    /* "Order on WhatsApp" from a product page or card */
    product: function (p, qty) {
      var lines = [
        'Hello ' + storeConfig.businessName + ', I am interested in ordering:',
        '',
        'Product: ' + Catalog.title(p),
        'SKU: ' + p.sku,
        'Quantity: ' + (qty || 1),
        'Price: ' + storeConfig.currency + ' ' + Catalog.price(p).toLocaleString('en-US'),
        '',
        'Is this in stock?'
      ];
      return WhatsApp.link(lines.join('\n'));
    },

    /* Whole cart, with or without customer details */
    /* The order as a WhatsApp message. ref: the order number the shop's
       server gave it (AZ-AX001 ...). Without one the message carries no
       number: the cart's quick button never reaches the server, so the shop
       numbers that order itself. */
    orderText: function (details, ref) {
      var lines = [];
      lines.push('*New order — ' + storeConfig.businessName + '*');
      if (ref) { lines.push('Order number: ' + ref); }
      lines.push('');
      lines.push('*Items*');
      Cart.detailed().forEach(function (item, i) {
        lines.push((i + 1) + '. ' + Catalog.title(item.product));
        lines.push('   SKU: ' + item.product.sku);
        lines.push('   ' + item.qty + ' × ' + money(Catalog.price(item.product)) + ' = ' + money(item.lineTotal));
      });
      lines.push('');
      lines.push('Subtotal: ' + money(Cart.subtotal()));
      if (Cart.savings() > 0) { lines.push('You save: ' + money(Cart.savings())); }
      var speedLine = Cart.speedName() + ': ' + (Cart.delivery() === 0 ? 'Free' : money(Cart.delivery())) +
        (Cart.arrival() ? ' — arrives ' + Cart.arrival() : '');
      lines.push(Cart.speed() === 'urgent' ? '*⚡ ' + speedLine + '*' : speedLine); /* bold in WhatsApp, so the shop sees it at once */
      if (Cart.vatPortion() > 0) { lines.push(Cart.vatLabel() + ': ' + money(Cart.vatPortion())); }
      lines.push('*Total (incl. VAT): ' + money(Cart.total()) + '*');

      if (details) {
        lines.push('');
        lines.push('*Delivery details*');
        lines.push('Name: ' + details.name);
        lines.push('Phone: ' + details.phone);
        if (details.email) { lines.push('Email: ' + details.email); }
        lines.push('Address: ' + details.address);
        lines.push('Emirate / City: ' + details.city);
        lines.push('Payment: ' + details.payment);
        if (details.notes) { lines.push('Notes: ' + details.notes); }
      }
      lines.push('');
      lines.push('Please confirm stock and delivery time. Thank you.');
      return lines.join('\n');
    },

    order: function (details, ref) {
      return { url: WhatsApp.link(WhatsApp.orderText(details, ref)), ref: ref || '' };
    },

    enquiry: function (subject) {
      return WhatsApp.link('Hello ' + storeConfig.businessName + ', I would like to ask about ' + (subject || 'a product') + '.');
    }
  };

  /* --------------------------------------------------------- product card */

  /* One product tile (every grid on the site). The title is held to two
     lines and the key specs slide over the photo on hover, so the card
     invites a click through to the product page for the rest. A product that
     comes in several versions (variants.js) gets one card: what there is to
     choose, "From AED ..." and "Choose options". Out of stock: "Notify me". */
  function productCard(p) {
    var onSale = Catalog.discountPct(p) > 0;
    var out = !Catalog.inStock(p);
    var face = Catalog.face(p), name = face.name, href = face.href;

    var flags = '';
    /* the red "-X%" chip only for a real saving; 1-4% still shows as the
       crossed-out old price */
    if (Catalog.discountPct(p) >= 5) { flags += '<span class="chip chip-sale">-' + Catalog.discountPct(p) + '%</span>'; }
    if (p.newProduct) { flags += '<span class="chip chip-new">New</span>'; }

    var left = face.more ? Catalog.family(p).reduce(function (n, v) { return n + (Number(v.stock) || 0); }, 0) : p.stock;
    var stockChip = out
      ? '<span class="chip chip-out">Out of stock</span>'
      : (left <= 5
        ? '<span class="chip chip-low">Only ' + left + ' left</span>'
        : '<span class="chip chip-stock">In stock</span>');

    var save = onSale ? p.price - Catalog.price(p) : 0;
    var priceBlock = '<div class="price">' + (face.from ? '<span class="from">From</span>' : '') + '<span class="now">' + money(Catalog.price(p)) + '</span>' +
      (onSale ? '<span class="was">' + money(p.price) + '</span>' : '') + '</div>' +
      (save >= 10 ? '<span class="pcard-save">Save ' + money(save) + '</span>' : '');

    var saved = Wishlist.has(p.id);
    var specs = face.more ? Catalog.sharedSpecs(p) : Catalog.keySpecs(p);

    var buy;
    if (face.more) {
      buy = '<a class="btn btn-primary btn-sm pcard-add" href="' + href + (out ? '#notify' : '') + '" aria-label="' +
        (out ? 'Out of stock. Ask to be told when ' + esc(name) + ' is back' : 'Choose options for ' + esc(name)) + '">' +
        (out ? icons.bell + '<span class="pcard-l">Notify me</span><span class="pcard-s">Notify</span>'
             : '<span class="pcard-l">Choose options</span><span class="pcard-s">Choose</span>') + '</a>';
    } else if (out) {
      buy = '<button class="btn btn-primary btn-sm pcard-add" type="button" data-notify="' + esc(p.id) +
        '" aria-label="Out of stock. Tell me when ' + esc(name) + ' is back">' +
        icons.bell + '<span class="pcard-l">Notify me</span><span class="pcard-s">Notify</span></button>';
    } else {
      buy = '<button class="btn btn-primary btn-sm pcard-add" type="button" data-add="' + esc(p.id) +
        '" aria-label="Add ' + esc(name) + ' to cart">' +
        icons.cart + '<span class="pcard-l">Add to cart</span><span class="pcard-s">Add</span></button>';
    }

    return '' +
      '<article class="pcard' + (face.more ? ' has-options' : '') + '" data-id="' + esc(p.id) + '">' +
        '<a class="pcard-media' + (p.whitePhoto ? ' is-plain' : '') + '" href="' + href + '" aria-label="' + esc(name) + '">' +
          imgTag(p.images && p.images[0], name) +
          (specs.length ? '<span class="pcard-specs" aria-hidden="true">' + specs.map(function (t) {
            return '<span>' + esc(t) + '</span>';
          }).join('') + '</span>' : '') +
        '</a>' +
        '<div class="pcard-flags">' + flags + '</div>' +
        '<button class="pcard-wish" type="button" data-wish="' + esc(p.id) + '" aria-pressed="' + (saved ? 'true' : 'false') +
          '" aria-label="Save ' + esc(name) + ' to wishlist">' + (saved ? icons.heartFill : icons.heart) + '</button>' +
        '<div class="pcard-body">' +
          '<span class="pcard-brand">' + esc(p.brand) + '</span>' +
          '<h3><a href="' + href + '">' + esc(name) + '</a></h3>' +
          '<div class="pcard-meta">' + stockChip + (face.more
            ? face.chips.map(function (t) { return '<span class="chip chip-opt">' + esc(t) + '</span>'; }).join('')
            : '<span class="chip">' + esc(p.subcategory || Catalog.categoryName(p.category)) + '</span>' +
              (face.others ? '<span class="chip chip-opt">+' + face.others + ' more version' + (face.others === 1 ? '' : 's') + '</span>' : '')) + '</div>' +
        '</div>' +
        '<div class="pcard-foot">' +
          priceBlock +
          '<div class="pcard-actions">' +
            buy +
            '<a class="btn btn-ghost btn-sm pcard-more" href="' + href + '" tabindex="-1">' +
              '<span class="pcard-l">Details</span><span class="pcard-s">View</span><span class="pcard-arrow" aria-hidden="true">→</span></a>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  /* ------------------------------------------------------------------- UI */

  var UI = {
    el: {},

    /* set the light or dark theme (see the Theme module above) */
    applyTheme: function () { Theme.init(); },

    /* page <title>, meta description, canonical, favicon, OG tags */
    applyMeta: function (opts) {
      opts = opts || {};
      var shortTitle = opts.title || '';
      if (shortTitle.length > 60) { shortTitle = shortTitle.slice(0, 57).replace(/\s+\S*$/, '') + '…'; }
      var title = shortTitle
        ? shortTitle + ' | ' + storeConfig.businessName
        : storeConfig.businessName + ' — Computer Hardware & Accessories in Dubai';
      document.title = title;

      function meta(attr, key, content) {
        if (!content) { return; }
        var node = document.head.querySelector('meta[' + attr + '="' + key + '"]');
        if (!node) {
          node = document.createElement('meta');
          node.setAttribute(attr, key);
          document.head.appendChild(node);
        }
        node.setAttribute('content', content);
      }
      var desc = opts.description || storeConfig.defaultMetaDescription;
      meta('name', 'description', desc);
      meta('property', 'og:title', title);
      meta('property', 'og:description', desc);
      meta('property', 'og:type', opts.type || 'website');
      meta('property', 'og:site_name', storeConfig.businessName);
      var ogImage = opts.image || storeConfig.logo;
      if (ogImage && !/^https?:\/\//i.test(ogImage)) {
        ogImage = (storeConfig.siteUrl || '').replace(/\/$/, '') + '/' + String(ogImage).replace(/^\//, '');
      }
      meta('property', 'og:image', ogImage);
      meta('name', 'twitter:card', 'summary_large_image');

      var canonical = document.head.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }
      var path = window.location.pathname.split('/').pop() || 'index.html';
      canonical.setAttribute('href', (storeConfig.siteUrl || '').replace(/\/$/, '') + '/' + path + (opts.canonicalQuery || ''));

      var icon = document.head.querySelector('link[rel="icon"]');
      if (!icon) {
        icon = document.createElement('link');
        icon.setAttribute('rel', 'icon');
        document.head.appendChild(icon);
      }
      icon.setAttribute('href', storeConfig.favicon || storeConfig.logo);
    },

    /* structured data (JSON-LD) */
    /* id: replaces the one added under the same id before */
    jsonLd: function (obj, id) {
      var s = document.createElement('script');
      if (id) {
        var old = document.getElementById(id);
        if (old) { old.remove(); }
        s.id = id;
      }
      s.type = 'application/ld+json';
      s.textContent = JSON.stringify(obj);
      document.head.appendChild(s);
    },

    /* ---------------------------------------------------- header + footer */

    /* ---- live delivery promise (rules: delivery.js) ---------------------- */

    /* is Urgent delivery offered right now? (not on Saturday after the cut-off or on Sunday) */
    urgentOffered: function () {
      return typeof Delivery === 'undefined' || Delivery.plan(storeConfig, Date.now()).urgent.offered;
    },

    /* the top bar line: "Order now for Urgent delivery within 24 hours"; on
       Saturday morning a countdown to the 1 PM cut-off; while Urgent is not
       offered, the Normal delivery time */
    deliveryLine: function () {
      if (typeof Delivery === 'undefined') { return storeConfig.deliveryTime; }
      var p = Delivery.plan(storeConfig, Date.now());
      if (!p.urgent.offered) { return 'Order now for delivery ' + Delivery.promise(storeConfig, p, 'normal'); }
      var when = Delivery.promise(storeConfig, p, 'urgent');
      if (p.urgent.closesIn > 0) { return 'Order in the next ' + Delivery.left(p.urgent.closesIn) + ' for Urgent delivery ' + when; }
      return 'Order now for Urgent delivery ' + when;
    },

    /* both choices for an order placed now (checkout and product page);
       urgent is null while it is not offered */
    deliveryChoices: function (subtotal) {
      var p = Delivery.plan(storeConfig, Date.now()), urgent = Delivery.promise(storeConfig, p, 'urgent');
      return {
        urgent: !p.urgent.offered ? null : {
          fee: Delivery.fee(storeConfig, 'urgent', subtotal),
          when: urgent,
          note: p.urgent.closesIn > 0 ? 'Only for the next ' + Delivery.left(p.urgent.closesIn) + ' today' : ''
        },
        normal: {
          fee: Delivery.fee(storeConfig, 'normal', subtotal),
          when: Delivery.promise(storeConfig, p, 'normal'),
          note: ''
        }
      };
    },

    /* keep every [data-delivery-live] line current as the clock passes a cut-off */
    liveDelivery: function () {
      function tick() {
        var line = UI.deliveryLine();
        Array.prototype.forEach.call(document.querySelectorAll('[data-delivery-live]'), function (el) {
          if (el.textContent !== line) { el.textContent = line; }
        });
        if (typeof Pages !== 'undefined' && Pages.onClockTick) { Pages.onClockTick(); }
      }
      tick();
      if (!UI.deliveryTimer) { UI.deliveryTimer = setInterval(tick, 30000); }
    },

    /* The Categories menu. Each category is a coloured icon tile (the same
       colour as its tile on the homepage), grouped as in config.js. The
       right-hand side previews the category under the pointer or keyboard
       focus: its photo, how many products and the lowest price, and its top
       three picks. Below: the brands with the most products, and the
       WhatsApp help card. Photos and logos carry data-src and only download
       when they are first shown (see wireHeader). */
    megaMenu: function () {
      if (!categories.length) { return ''; }
      var tones = ['59,123,255', '139,92,246', '16,185,129', '244,63,94', '245,158,11', '6,182,212'];
      var miss = ' onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'"';
      function count(n) { return n ? n + (n === 1 ? ' product' : ' products') : 'Arriving soon'; }
      function vtag(u) { return u && window.assetV && !/^https?:/.test(u) ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + window.assetV : u; }

      var info = categories.map(function (c, i) {
        var all = Catalog.models().filter(function (p) { return p.category === c.slug; });
        var live = all.filter(function (p) { return Catalog.inStock(p) && p.images && p.images.length; });
        return {
          c: c, i: i, n: all.length, tone: tones[i % tones.length], subs: Catalog.subsOf(c.slug),
          from: live.length ? Math.min.apply(null, live.map(function (p) { return Catalog.price(p); })) : 0,
          /* featured first, then the biggest saving */
          picks: live.slice().sort(function (x, y) {
            return ((y.featured ? 1 : 0) - (x.featured ? 1 : 0)) || (Catalog.discountPct(y) - Catalog.discountPct(x));
          }).slice(0, 3)
        };
      });

      var groups = {}, k = 0;
      info.forEach(function (m) { (groups[m.c.group] = groups[m.c.group] || []).push(m); });
      /* three columns of about the same height: the biggest group first, each into the
         shortest column; the columns then stand in the order of config.js */
      var order = Object.keys(groups), sets = [[], [], []];
      function rows(set) { return set.reduce(function (n, g) { return n + groups[g].length + 1; }, 0); }
      order.slice().sort(function (x, y) { return groups[y].length - groups[x].length; }).forEach(function (g) {
        sets.slice().sort(function (x, y) { return rows(x) - rows(y); })[0].push(g);
      });
      function drawGroup(g) {
        return '<div class="mega-group"><h3>' + esc(g) + '</h3><ul>' +
          groups[g].map(function (m) {
            return '<li><a class="mega-item' + (m.i ? '' : ' is-on') + '" href="shop.html?category=' + encodeURIComponent(m.c.slug) +
              '" data-mega="' + m.i + '" style="--tc:' + m.tone + ';--i:' + (k++) + '">' +
              '<span class="mega-ico" aria-hidden="true">' + (icons[m.c.icon] || icons.laptop) + '</span>' +
              '<span class="mega-txt"><b>' + esc(m.c.name) + '</b><small>' + count(m.n) + '</small></span>' +
              '<span class="mega-go" aria-hidden="true">' + icons.chevronRight + '</span></a></li>';
          }).join('') + '</ul></div>';
      }
      var cols = sets.filter(function (set) { return set.length; })
        .map(function (set) { return set.sort(function (x, y) { return order.indexOf(x) - order.indexOf(y); }); })
        .sort(function (x, y) { return order.indexOf(x[0]) - order.indexOf(y[0]); })
        .map(function (set) { return '<div class="mega-col">' + set.map(drawGroup).join('') + '</div>'; }).join('');

      var slides = info.map(function (m) {
        var sub = count(m.n) + (m.from ? ' · from ' + money(m.from) : '');
        return '<div class="mega-slide' + (m.i ? '' : ' is-on') + '" data-slide="' + m.i + '" data-tone="' + m.tone + '" style="--tc:' + m.tone + '">' +
          '<a class="mega-hero" href="shop.html?category=' + encodeURIComponent(m.c.slug) + '">' +
            '<img data-src="' + esc(m.c.image || FALLBACK_IMG) + '" alt=""' + miss + '>' +
            '<span class="mega-hero-cap"><small>' + esc(m.c.group) + '</small><b>' + esc(m.c.name) + '</b>' +
              '<span>' + esc(sub) + '</span></span>' +
            '<span class="mega-hero-go" aria-hidden="true">' + icons.chevronRight + '</span>' +
          '</a>' +
          /* its subcategories: the fullest four, the rest are on the category's page */
          (m.subs.length > 1
            ? '<ul class="mega-subs">' + m.subs.slice(0, 4).map(function (x) {
                return '<li><a href="' + esc(Catalog.subHref(m.c.slug, x.s)) + '">' + esc(x.s) + ' <small>' + x.n + '</small></a></li>';
              }).join('') + (m.subs.length > 4
                ? '<li><a href="shop.html?category=' + encodeURIComponent(m.c.slug) + '">+' + (m.subs.length - 4) + ' more</a></li>' : '') + '</ul>'
            : '') +
          (m.picks.length
            ? '<p class="mega-picks-t">Top picks</p><ul class="mega-picks">' + m.picks.map(function (p, j) {
                var off = Catalog.discountPct(p);
                return '<li style="--k:' + j + '"><a href="product.html?p=' + encodeURIComponent(p.slug) + '">' +
                  '<span class="mega-pick-img"><img data-src="' + esc(p.images[0]) + '" alt=""' + miss + '>' +
                    (off >= 5 ? '<i>−' + off + '%</i>' : '') + '</span>' +
                  '<span class="mega-pick-n">' + esc(Promo.shortName(p)) + '</span>' +
                  '<span class="mega-pick-p">' + esc(money(Catalog.price(p))) + '</span></a></li>';
              }).join('') + '</ul>'
            : '<p class="mega-picks-none">More stock is on the way. <a href="' + WhatsApp.enquiry(m.c.name) +
                '" target="_blank" rel="noopener">Ask us on WhatsApp</a> what we can get for you.</p>') +
        '</div>';
      }).join('');

      var every = Catalog.brandList(), top = every.slice(0, 8);
      var named = typeof brandLogosWithName !== 'undefined' ? brandLogosWithName : [];
      var chips = top.map(function (x, j) {
        var logo = vtag(typeof brandLogos !== 'undefined' && brandLogos[x.b] || '');
        var dark = vtag(typeof brandLogosDark !== 'undefined' && brandLogosDark[x.b] || '');
        var gone = ' onerror="this.onerror=null;this.parentNode.classList.remove(\'has-logo\')"';
        return '<a class="mega-brand' + (logo ? ' has-logo' : '') + (logo && named.indexOf(x.b) !== -1 ? ' has-name' : '') + '" href="shop.html?brand=' + encodeURIComponent(x.b) +
          '" aria-label="' + esc(x.b) + ', ' + count(x.n) + '" style="--i:' + (k + j) + '">' +
          (logo ? '<img' + (dark ? ' class="logo-l"' : '') + ' data-src="' + esc(logo) + '" alt=""' + gone + '>' : '') +
          (logo && dark ? '<img class="logo-d" data-src="' + esc(dark) + '" alt=""' + gone + '>' : '') +
          '<span>' + esc(x.b) + '</span></a>';
      }).join('') + (every.length > top.length
        ? '<a class="mega-brand mega-brand--all" href="#all-brands" data-all-brands style="--i:' + (k + top.length) + '"><span>All ' + every.length + ' brands</span></a>' : '');

      /* quick links under the tiles: gaming, deals, new arrivals, delivery */
      var play = Catalog.collapse(products.filter(function (p) { return p.gaming; })).length;
      var onSale = products.filter(function (p) { return Catalog.discountPct(p) > 0; });
      var deals = Catalog.collapse(onSale).length;
      var maxOff = onSale.reduce(function (m, p) { return Math.max(m, Catalog.discountPct(p)); }, 0);
      var fresh = Catalog.collapse(products.filter(function (p) { return p.newProduct; })).length;
      var quick = [
        play ? { href: 'gaming.html', tone: '124,92,255', g: '#B670FF,#5B43E8', t: 'Gaming', s: count(play) + ', by budget', ico: icons.gamepad } : null,
        onSale.length ? { href: 'shop.html?deals=1', tone: '244,63,94', g: '#FB7185,#F59E0B', t: 'Up to ' + maxOff + '% off', s: count(deals) + ' on offer',
          ico: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.4"/><circle cx="17" cy="17" r="2.4"/></svg>' } : null,
        fresh ? { href: 'shop.html?new=1', tone: '139,92,246', g: '#A78BFA,#3B7BFF', t: 'New arrivals', s: fresh + ' just landed',
          ico: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.5 13.9 9 19.5 11 13.9 13 12 18.5 10.1 13 4.5 11 10.1 9z"/><path d="M18.5 3.5v3M17 5h3M5.5 16.5v3M4 18h3"/></svg>' } : null,
        { href: 'terms.html#delivery', tone: '16,185,129', g: '#34D399,#0EA5E9', t: 'Delivery to every emirate',
          s: 'Free over ' + money(storeConfig.freeDeliveryOver) + (storeConfig.urgentDeliveryTime ? ' · Urgent within ' + storeConfig.urgentDeliveryTime : ''), ico: icons.truck }
      ].filter(Boolean).map(function (q, j) {
        return '<a class="mega-q" href="' + q.href + '" style="--qc:' + q.tone + ';--qg:linear-gradient(135deg,' + q.g + ');--i:' + (k + j) + '">' +
          '<span class="mega-q-ico" aria-hidden="true">' + q.ico + '</span>' +
          '<span class="mega-q-txt"><b>' + esc(q.t) + '</b><small>' + esc(q.s) + '</small></span></a>';
      }).join('');

      return '<div class="mega-fx" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<div class="mega-main">' +
          '<div class="mega-head">' +
            '<div><span class="mega-k">Shop by category</span>' +
              '<p class="mega-title">Explore <em>' + Catalog.models().length + ' products</em> in ' + info.length + (info.length === 1 ? ' category' : ' categories') + '</p></div>' +
            '<a class="mega-all" href="shop.html">Shop all ' + icons.chevronRight + '</a>' +
          '</div>' +
          '<div class="mega-groups">' + cols + '</div>' +
          '<div class="mega-quick">' + quick + '</div>' +
          (chips ? '<div class="mega-foot"><span class="mega-k">Top brands</span><div class="mega-brands">' + chips + '</div></div>' : '') +
        '</div>' +
        '<div class="mega-side">' +
          '<div class="mega-show">' + slides + '</div>' +
          '<div class="mega-help">' +
            '<span class="mega-help-ico" aria-hidden="true">' + icons.whatsapp + '</span>' +
            '<div><b>Need help choosing?</b><p>Send us your budget and use case. We will put a parts list together for you.</p></div>' +
            '<a class="mega-help-btn" href="' + WhatsApp.enquiry('a build recommendation') + '" target="_blank" rel="noopener">Ask on WhatsApp ' + icons.chevronRight + '</a>' +
          '</div>' +
        '</div>';
    },

    renderHeader: function (active) {
      var host = document.getElementById('site-header');
      if (!host) { return; }
      var a = storeConfig.address;

      /* the menu drawer: every link a rounded box with its own coloured round icon (styles.css 05c);
         --c is the colour of the dark theme, --cl of the light theme, --i the order they slide in */
      var mnLinks = [
        ['index.html', 'Home', 'home', '240,217,153', '59,123,255'],
        ['shop.html', 'Shop all', 'store', '224,120,90', '139,92,246'],
        ['gaming.html', 'Gaming', 'gamepad', '182,112,255', '91,67,232'],
        ['shop.html?deals=1', 'Deals', 'badge', '244,63,94', '236,72,153'],
        ['shop.html?new=1', 'New arrivals', 'spark', '178,107,255', '245,158,11'],
        ['shop.html?saved=1', 'Saved items', 'heart', '255,123,172', '244,63,94'],
        ['track.html', 'Track your order', 'truck', '45,212,191', '6,182,212']
      ];
      var tones = [['240,217,153', '59,123,255'], ['224,120,90', '139,92,246'], ['178,107,255', '236,72,153'], ['255,123,172', '245,158,11']];
      var mobileLinks = mnLinks.map(function (l, i) {
        return '<a class="mn-link" href="' + l[0] + '" style="--c:' + l[3] + ';--cl:' + l[4] + ';--i:' + i + '">' +
          '<span class="mn-ico">' + (icons[l[2]] || '') + '</span><span class="mn-txt">' + esc(l[1]) + '</span>' +
          '<span class="mn-arrow">' + icons.chevronRight + '</span></a>';
      }).join('');
      var mobileCats = categories.map(function (c, i) {
        var t = tones[i % tones.length];
        return '<a class="mn-cat" href="shop.html?category=' + encodeURIComponent(c.slug) + '" style="--c:' + t[0] + ';--cl:' + t[1] + ';--i:' + (i + 7) + '">' +
          '<span class="mn-ico">' + (icons[c.icon] || icons.box) + '</span><span class="mn-txt">' + esc(c.name) + '</span></a>';
      }).join('');
      var logos = typeof brandLogos !== 'undefined' ? brandLogos : {};
      var logosDark = typeof brandLogosDark !== 'undefined' ? brandLogosDark : {};
      /* every brand, the ones with the most products first: its logo in a circle
         (a dark-theme copy when there is one), or its name when there is no logo file */
      var vt = function (u) { return u && window.assetV && !/^https?:/.test(u) ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + window.assetV : u; };
      var mobileBrands = Catalog.brandList().map(function (x, i) {
        var dark = logosDark[x.b], late = Math.min(i, 14) + 8;
        /* a circle has no room for a symbol and a name: the name says more */
        if (!logos[x.b] || (typeof brandLogosWithName !== 'undefined' && brandLogosWithName.indexOf(x.b) !== -1)) {
          return '<a class="mn-brand mn-brand--t" href="shop.html?brand=' + encodeURIComponent(x.b) + '" style="--i:' + late + '"><b>' + esc(x.b) + '</b></a>';
        }
        return '<a class="mn-brand" href="shop.html?brand=' + encodeURIComponent(x.b) + '" aria-label="' + esc(x.b) + '" title="' + esc(x.b) + '" style="--i:' + late + '">' +
          '<img' + (dark ? ' class="logo-l"' : '') + ' src="' + esc(vt(logos[x.b])) + '" alt="" loading="lazy">' +
          (dark ? '<img class="logo-d" src="' + esc(vt(dark)) + '" alt="" loading="lazy">' : '') + '</a>';
      }).join('');

      host.innerHTML = '' +
        '<div class="topbar"><div class="wrap">' +
          '<div class="topbar-left"><b data-delivery-live>' + esc(UI.deliveryLine()) + '</b><span class="topbar-extra"> · Normal delivery free over ' + money(storeConfig.freeDeliveryOver) + '</span></div>' +
          '<div class="topbar-right">' +
            '<a class="hide-sm" href="tel:' + esc(storeConfig.phoneDial) + '">' + esc(storeConfig.phone) + '</a>' +
            '<a class="hide-xs" href="track.html">Track your order</a>' +
            '<a class="hide-sm" href="shop.html?saved=1">Saved items</a>' +
            '<a class="hide-xs" href="contact.html">Store &amp; support</a>' +
            (storeConfig.showThemeToggle === false ? '' :
              '<button class="theme-toggle" type="button" data-theme-toggle aria-pressed="false"></button>') +
          '</div>' +
        '</div></div>' +

        '<header class="header">' +
          '<span class="hdr-fx" aria-hidden="true"><i class="hdr-idle"></i><i class="hdr-glow"></i></span>' +
          '<div class="wrap header-main">' +
            '<a class="brand" href="index.html">' +
              '<img src="' + esc(storeConfig.logo) + '" alt="' + esc(storeConfig.businessName) + ' logo" width="52" height="52">' +
              '<span class="brand-text">' +
                '<span class="brand-name">' + esc(storeConfig.businessName) + '</span>' +
                '<span class="brand-tag">' + esc(storeConfig.tagline) + '</span>' +
              '</span>' +
            '</a>' +

            '<div class="search">' + icons.search +
              '<label class="sr-only" for="site-search">Search products</label>' +
              '<input id="site-search" type="search" autocomplete="off" placeholder="Search by product, brand or SKU…" role="combobox" aria-expanded="false" aria-controls="search-suggest">' +
              '<div class="suggest" id="search-suggest" role="listbox"></div>' +
            '</div>' +

            '<div class="header-actions">' +
              '<a class="iconbtn ib-saved" href="shop.html?saved=1" aria-label="Saved items">' + icons.heart +
                '<span class="count" id="wish-count" hidden>0</span></a>' +
              '<button class="iconbtn ib-cart" type="button" id="cart-open" aria-haspopup="dialog" aria-controls="cart-drawer">' +
                icons.cart + '<span class="label">Cart</span>' +
                '<span class="count" id="cart-count" hidden>0</span></button>' +
              '<button class="iconbtn burger ib-menu" type="button" id="burger" aria-label="Open menu" aria-expanded="false">' + icons.menu + '</button>' +
            '</div>' +
          '</div>' +

          '<nav class="navbar" aria-label="Main"><div class="wrap">' +
            '<div class="has-mega" id="mega-wrap">' +
              '<button class="nav-link" type="button" id="mega-btn" aria-expanded="false" aria-controls="mega-panel">Categories ' + icons.chevron + '</button>' +
              '<div class="mega" id="mega-panel">' + UI.megaMenu() + '</div>' +
            '</div>' +
            '<a class="nav-link" href="shop.html"' + (active === 'shop' ? ' aria-current="page"' : '') + '>Shop all</a>' +
            '<a class="nav-link" href="gaming.html"' + (active === 'gaming' ? ' aria-current="page"' : '') + '>Gaming</a>' +
            '<a class="nav-link" href="shop.html?deals=1"' + (active === 'deals' ? ' aria-current="page"' : '') + '>Deals</a>' +
            '<a class="nav-link" href="shop.html?new=1">New arrivals</a>' +
            '<a class="nav-link" href="about.html"' + (active === 'about' ? ' aria-current="page"' : '') + '>About</a>' +
            '<a class="nav-link" href="contact.html"' + (active === 'contact' ? ' aria-current="page"' : '') + '>Contact</a>' +
            '<div class="nav-cta">' +
              '<a href="tel:' + esc(storeConfig.phoneDial) + '" class="phone">' + esc(storeConfig.phone) + '</a>' +
              '<a class="btn btn-whatsapp btn-sm" href="' + WhatsApp.enquiry('a product') + '" target="_blank" rel="noopener">' + icons.whatsapp + ' WhatsApp</a>' +
            '</div>' +
          '</div></nav>' +
          '<span class="hdr-line" aria-hidden="true"><i></i></span>' +
        '</header>' +

        '<nav class="mobile-nav" id="mobile-nav" aria-label="Mobile">' +
          '<span class="mn-glow" aria-hidden="true"></span>' +
          '<div class="mobile-nav-head mn-head">' +
            '<a class="mn-logo" href="index.html"><span class="mn-ring"><img src="' + esc(storeConfig.logo) + '" alt="" width="34" height="34"></span>' +
              '<span class="brand-name">' + esc(storeConfig.businessName) + '</span></a>' +
            '<button class="icon-x" type="button" id="mobile-close" aria-label="Close menu">' + icons.close + '</button>' +
          '</div>' +
          '<div class="mobile-nav-body">' +
            '<div class="mn-links">' + mobileLinks + '</div>' +
            '<div class="mn-group">Categories</div>' +
            '<div class="mn-cats">' + mobileCats + '</div>' +
            (mobileBrands ? '<div class="mn-group">Brands</div><div class="mn-brands">' + mobileBrands + '</div>' : '') +
            '<div class="mn-group">Aziz Computers</div>' +
            '<div class="mn-small">' +
              '<a href="about.html">About us</a><a href="contact.html">Contact and store</a>' +
            '</div>' +
          '</div>' +
          '<div class="mn-foot">' +
            (storeConfig.showThemeToggle === false ? '' :
              '<button class="theme-toggle mn-theme" type="button" data-theme-toggle aria-pressed="false"></button>') +
            '<a class="mn-call" href="tel:' + esc(storeConfig.phoneDial) + '" aria-label="Call ' + esc(storeConfig.phone) + '">' + icons.phone + '</a>' +
            '<a class="mn-wa" href="' + WhatsApp.enquiry('a product') + '" target="_blank" rel="noopener">' + icons.whatsapp + ' WhatsApp</a>' +
          '</div>' +
        '</nav>';

      UI.wireHeader();
    },

    renderFooter: function () {
      var host = document.getElementById('site-footer');
      if (!host) { return; }
      var a = storeConfig.address;

      var shopLinks = categories.filter(function (c) { return c.featured; }).map(function (c) {
        return '<li><a href="shop.html?category=' + encodeURIComponent(c.slug) + '">' + esc(c.name) + '</a></li>';
      }).join('');

      var socialLinks = Object.keys(storeConfig.social || {}).filter(function (k) {
        return storeConfig.social[k] && icons[k];
      }).map(function (k) {
        return '<a href="' + esc(storeConfig.social[k]) + '" target="_blank" rel="noopener" aria-label="' + k + '">' + icons[k] + '</a>';
      }).join('');

      /* footer payment badges (config.js -> paymentBadges): known names get
         their logo; card brands show as their mark on a white card, the
         name kept for screen readers */
      var PAY = {
        cash: '<span class="pay-ico pay-ico--cash" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/></svg></span>',
        bank: '<span class="pay-ico pay-ico--bank" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9 12 4.5 20.5 9z"/><path d="M6.5 11.5v5M10 11.5v5M14 11.5v5M17.5 11.5v5M4 19.5h16"/></svg></span>',
        visa: '<svg class="pay-mark" viewBox="0 0 48 16" width="44" height="15" aria-hidden="true"><text x="1" y="14" textLength="45" lengthAdjust="spacingAndGlyphs" font-family="Arial Black, Arial, Helvetica, sans-serif" font-size="16" font-weight="900" font-style="italic" fill="#1A1F71">VISA</text></svg>',
        mastercard: '<svg class="pay-mark" viewBox="0 0 30 18" width="30" height="18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#EB001B"/><circle cx="21" cy="9" r="9" fill="#F79E1B"/><path d="M15 2.29A9 9 0 0 1 15 15.71A9 9 0 0 1 15 2.29z" fill="#FF5F00"/></svg>' +
          '<span class="pay-mc-t" aria-hidden="true">mastercard</span>'
      };
      var badges = (storeConfig.paymentBadges || []).map(function (b) {
        var n = String(b).toLowerCase();
        if (/visa/.test(n)) { return '<span class="pay-badge pay-badge--card" title="' + esc(b) + '">' + PAY.visa + '<span class="sr-only">' + esc(b) + '</span></span>'; }
        if (/master/.test(n)) { return '<span class="pay-badge pay-badge--card" title="' + esc(b) + '">' + PAY.mastercard + '<span class="sr-only">' + esc(b) + '</span></span>'; }
        var ico = /cash|cod\b/.test(n) ? PAY.cash : /bank|transfer/.test(n) ? PAY.bank : '';
        return '<span class="pay-badge">' + ico + esc(b) + '</span>';
      }).join('');

      host.innerHTML = UI.brandBand() +
        '<footer class="footer"><div class="wrap">' +
          '<div class="footer-grid">' +
            '<div class="footer-about">' +
              '<img src="' + esc(storeConfig.logo) + '" alt="' + esc(storeConfig.businessName) + ' logo" width="64" height="64">' +
              '<p>' + esc(storeConfig.shortDescription) + '</p>' +
              '<div class="socials">' + socialLinks + '</div>' +
            '</div>' +
            '<div><h3>SHOP</h3><ul>' + shopLinks + '<li><a href="gaming.html">Gaming</a></li><li><a href="shop.html">All products</a></li></ul></div>' +
            '<div><h3>COMPANY</h3><ul>' +
              '<li><a href="about.html">About us</a></li>' +
              '<li><a href="contact.html">Contact</a></li>' +
              '<li><a href="track.html">Track your order</a></li>' +
              '<li><a href="shop.html?deals=1">Deals</a></li>' +
              '<li><a href="contact.html#form">Business enquiries</a></li>' +
              '<li><a href="contact.html#hours">Opening hours</a></li>' +
              '<li><a href="returns.html">Returns &amp; refunds</a></li>' +
              '<li><a href="privacy.html">Privacy policy</a></li>' +
              '<li><a href="terms.html">Terms &amp; conditions</a></li>' +
            '</ul></div>' +
            '<div><h3>GET IN TOUCH</h3><ul class="footer-contact">' +
              '<li>' + icons.pin + '<span>' + esc(a.line1) + '<br>' + esc(a.line2) + '<br>' + esc(a.city) + ', ' + esc(a.country) + '</span></li>' +
              '<li>' + icons.phone + '<a href="tel:' + esc(storeConfig.phoneDial) + '">' + esc(storeConfig.phone) + '</a></li>' +
              '<li>' + icons.mail + '<a href="mailto:' + esc(storeConfig.email) + '">' + esc(storeConfig.email) + '</a></li>' +
              '<li>' + icons.clock + '<span>' + esc(storeConfig.hours[0].day) + '<br>' + esc(storeConfig.hours[0].time) + '</span></li>' +
            '</ul></div>' +
          '</div>' +
          '<div class="payments">' +
            '<div class="pay-list">' + badges + '</div>' +
            '<p class="copyright">© ' + new Date().getFullYear() + ' ' + esc(storeConfig.legalName) + '. All rights reserved.</p>' +
          '</div>' +
        '</div></footer>' +

        '<a class="whatsapp-fab" href="' + WhatsApp.enquiry('a product') + '" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">' + icons.whatsapp + '</a>' +

        '<button class="cart-fab" type="button" id="cart-fab" aria-haspopup="dialog" aria-controls="cart-drawer" aria-label="Open cart">' +
          icons.cart + '<span class="count" id="cart-fab-count" hidden>0</span></button>';
    },

    /* "Brands we carry": a moving ribbon of logos above the footer on every
       page (config.js -> brands, brandLogos, brandLogosDark) */
    brandBand: function () {
      if (typeof brands === 'undefined' || !brands.length) { return ''; }
      /* logos carry the deploy tag too (see the loader in each page's <head>),
         so a logo replaced under the same file name shows up after a push */
      function tag(u) { return u && window.assetV && !/^https?:/.test(u) ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + window.assetV : u; }
      var items = brands.map(function (b) {
        var logo = tag((typeof brandLogos !== 'undefined' && brandLogos[b]) ? brandLogos[b] : '');
        var dark = tag((typeof brandLogosDark !== 'undefined' && brandLogosDark[b]) ? brandLogosDark[b] : '');
        var count = Catalog.models().filter(function (p) { return p.brand === b; }).length;
        var named = logo && typeof brandLogosWithName !== 'undefined' && brandLogosWithName.indexOf(b) !== -1;
        var fallback = named ? ' onerror="this.remove()"' : ' onerror="this.onerror=null;this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'brand-pill-text\',textContent:\'' + esc(b).replace(/'/g, "\\'") + '\'}));"';
        /* with a dark-theme copy, both are listed and CSS shows the right one
           (a hidden lazy image is never downloaded) */
        var inner = logo
          ? '<img' + (dark ? ' class="logo-l"' : '') + ' src="' + esc(logo) + '" alt="' + esc(b) + '" loading="lazy"' + fallback + '>' +
            (dark ? '<img class="logo-d" src="' + esc(dark) + '" alt="' + esc(b) + '" loading="lazy"' + fallback + '>' : '') +
            (named ? '<span class="brand-pill-text">' + esc(b) + '</span>' : '')
          : '<span class="brand-pill-text">' + esc(b) + '</span>';
        return '<a class="brand-pill' + (named ? ' has-name' : '') + '" href="shop.html?brand=' + encodeURIComponent(b) + '" aria-label="' + esc(b) +
          (count ? ', ' + count + ' products' : '') + '">' + inner +
          (count ? '<span class="brand-pill-n" aria-hidden="true">' + count + '</span>' : '') + '</a>';
      }).join('');
      return '<section class="brand-band" id="brand-band" aria-labelledby="brand-band-title" style="--brands:' + brands.length + '"><div class="wrap">' +
          '<div class="brand-band-head">' +
            '<div><span class="brand-band-k">GENUINE STOCK · OFFICIAL WARRANTY</span>' +
              '<h2 id="brand-band-title" tabindex="-1">Brands we carry</h2></div>' +
            '<p>Looking for something we don\'t list? We can usually source it. <a class="link-more" href="contact.html">Ask us</a></p>' +
          '</div>' +
          /* the list twice, the second copy hidden from screen readers and
             the keyboard, so the ribbon can loop without a gap */
          '<div class="brand-marquee"><div class="brand-strip">' + items +
            items.replace(/<a class="brand-pill( has-name)?"/g, '<a class="brand-pill$1" aria-hidden="true" tabindex="-1"') +
          '</div></div>' +
          '<button class="btn btn-outline btn-sm brand-all" type="button" aria-expanded="false">Show all ' + brands.length + ' brands</button>' +
        '</div></section>';
    },

    /* the ribbon stops and lays every brand out, side by side */
    showAllBrands: function (on) {
      var band = document.getElementById('brand-band');
      if (!band) { return; }
      var btn = band.querySelector('.brand-all');
      band.classList.toggle('is-all', on);
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
      btn.textContent = on ? 'Back to the moving row' : 'Show all ' + brands.length + ' brands';
    },

    /* optical sizing: a square logo (HP, Dell) and a long wordmark (Gigabyte)
       get the same visual weight instead of the same height */
    sizeLogos: function () {
      Array.prototype.forEach.call(document.querySelectorAll('.brand-strip img'), function (img) {
        function size() {
          var r = img.naturalWidth / img.naturalHeight;
          if (!r || !isFinite(r)) { return; }
          var h = Math.max(20, Math.min(40, Math.sqrt(3400 / r)));
          var w = Math.min(150, h * r);
          img.style.width = Math.round(w) + 'px';
          img.style.height = Math.round(w / r) + 'px';
        }
        if (img.complete) { size(); } else { img.addEventListener('load', size); }
      });
    },

    renderDrawer: function () {
      if (document.getElementById('cart-drawer')) { return; }
      var node = document.createElement('div');
      node.innerHTML = '' +
        '<div class="scrim" id="scrim" hidden></div>' +
        '<aside class="drawer" id="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title" aria-hidden="true">' +
          '<div class="drawer-head">' +
            '<h2 id="cart-title">Your cart</h2>' +
            '<button class="icon-x" type="button" id="cart-close" aria-label="Close cart">' + icons.close + '</button>' +
          '</div>' +
          '<div class="drawer-body" id="cart-body"></div>' +
          '<div class="drawer-foot">' +
            '<div class="totals" id="cart-totals"></div>' +
            '<a class="btn btn-primary btn-block" id="cart-checkout" href="checkout.html">Proceed to checkout</a>' +
            '<a class="btn btn-whatsapp btn-block" id="cart-whatsapp" style="margin-top:10px" href="#" target="_blank" rel="noopener">' + icons.whatsapp + ' Order on WhatsApp</a>' +
            '<button class="btn btn-ghost btn-block" style="margin-top:10px" type="button" id="cart-continue">Continue shopping</button>' +
          '</div>' +
        '</aside>' +
        '<div class="toast" id="toast" role="status" aria-live="polite"></div>';
      document.body.appendChild(node);
      UI.wireDrawer();
    },

    /* ------------------------------------------------------- ad carousel */
    /* Generic auto-advancing slider used for the strip beneath the nav bar.
       slides: [{ type:'image'|'video', src, poster, alt, kicker, title, cta, href }]
       opts: { interval: ms between auto-advances } */
    renderCarousel: function (containerId, slides, opts) {
      var host = document.getElementById(containerId);
      if (!host) { return; }
      opts = opts || {};
      var interval = opts.interval || 20000;

      /* designed slides first become { cls, label, html }; any whose products
         are gone drop out here, before the dots are counted */
      var built = (slides || []).map(function (s) {
        if (s.type === 'promo') {
          var p = Promo.slide(s);
          if (p) { p.href = s.href; }
          return p;
        }
        /* your own picture or video: shown whole at its own shape over a
           blurred copy of itself, never cropped (fit: 'cover' to fill instead) */
        var cover = s.fit === 'cover';
        var media = s.type === 'video'
          ? '<video autoplay muted loop playsinline preload="metadata"' +
              (s.poster ? ' poster="' + esc(s.poster) + '"' : '') + '>' +
              '<source src="' + esc(s.src) + '" type="video/mp4"></video>'
          : (cover ? '' : '<img class="ad-slide-fill" src="' + esc(s.src) + '" alt="" aria-hidden="true">') + imgTag(s.src, s.alt || '');
        var caption = (s.kicker || s.title || s.cta)
          ? '<div class="ad-slide-caption">' +
              (s.kicker ? '<span class="k">' + esc(s.kicker) + '</span>' : '') +
              (s.title ? '<h3>' + esc(s.title) + '</h3>' : '') +
              (s.cta ? '<span class="btn btn-gold btn-sm">' + esc(s.cta) + '</span>' : '') +
            '</div>'
          : '';
        return {
          cls: 'ad-slide--media' + (cover || s.type === 'video' ? ' ad-slide--cover' : ''),
          label: esc(s.title || s.alt || 'Promotion'), html: media + caption, href: s.href
        };
      }).filter(Boolean).slice(0, 10);
      slides = built;
      if (!slides.length) { host.remove(); return; }

      var slidesHtml = slides.map(function (s, i) {
        return '<div class="ad-slide ' + s.cls + (i === 0 ? ' active' : '') + '" data-index="' + i + '">' +
          (s.href ? '<a href="' + esc(s.href) + '" aria-label="' + s.label + '">' + s.html + '</a>' : s.html) +
          '</div>';
      }).join('');

      var controls = slides.length > 1
        ? '<button class="ad-carousel-arrow prev" type="button" aria-label="Previous slide">' + icons.chevronLeft + '</button>' +
          '<button class="ad-carousel-arrow next" type="button" aria-label="Next slide">' + icons.chevronRight + '</button>' +
          '<div class="ad-carousel-dots">' + slides.map(function (_, i) {
            return '<button class="ad-dot' + (i === 0 ? ' active' : '') + '" type="button" data-goto="' + i + '" aria-label="Go to slide ' + (i + 1) + '"></button>';
          }).join('') + '</div>'
        : '';

      host.innerHTML = '<div class="ad-carousel-track">' + slidesHtml + '</div>' + controls;
      if (slides.length <= 1) { return; }

      var idx = 0;
      var slideEls = host.querySelectorAll('.ad-slide');
      var dotEls = host.querySelectorAll('.ad-dot');
      var timer = null;

      function show(n) {
        idx = (n + slides.length) % slides.length;
        Array.prototype.forEach.call(slideEls, function (el, i) {
          el.classList.toggle('active', i === idx);
          var v = el.querySelector('video');
          if (v) { if (i === idx) { v.currentTime = 0; v.play().catch(function () {}); } else { v.pause(); } }
        });
        Array.prototype.forEach.call(dotEls, function (el, i) { el.classList.toggle('active', i === idx); });
      }
      function next() { show(idx + 1); }
      function restart() { if (timer) { clearInterval(timer); } timer = setInterval(next, interval); }

      var prevBtn = host.querySelector('.ad-carousel-arrow.prev');
      var nextBtn = host.querySelector('.ad-carousel-arrow.next');
      if (prevBtn) { prevBtn.addEventListener('click', function () { show(idx - 1); restart(); }); }
      if (nextBtn) { nextBtn.addEventListener('click', function () { next(); restart(); }); }
      Array.prototype.forEach.call(dotEls, function (el, i) {
        el.addEventListener('click', function () { show(i); restart(); });
      });
      host.addEventListener('mouseenter', function () { if (timer) { clearInterval(timer); } });
      host.addEventListener('mouseleave', restart);
      /* swipe left / right on phones */
      var touchX = null, touchY = null;
      host.addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; touchY = e.touches[0].clientY; }, { passive: true });
      host.addEventListener('touchend', function (e) {
        if (touchX === null) { return; }
        var dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
        touchX = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { show(idx + (dx < 0 ? 1 : -1)); restart(); }
      }, { passive: true });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { if (timer) { clearInterval(timer); } } else { restart(); }
      });
      restart();
    },

    /* Renders the banner-plus-text-line strip used under the "On offer" and
       "Just landed" sections. ad.type 'deals' / 'new' = designed live strip
       (exclude: ids of products already shown just above it); 'image' /
       'video' = your own file, shown whole at its own shape. */
    adStrip: function (containerId, ad, exclude) {
      var host = document.querySelector(containerId);
      if (!host) { return; }
      if (!ad) { host.remove(); return; }
      var note = ad.text ? '<p class="strip-ad-text">' + esc(ad.text) + '</p>' : '';
      if (ad.type === 'deals' || ad.type === 'new') {
        var strip = Promo.strip(ad, exclude);
        if (!strip) { host.remove(); return; }
        host.innerHTML = strip + note;
        return;
      }
      var media = ad.type === 'video'
        ? '<video autoplay muted loop playsinline' + (ad.poster ? ' poster="' + esc(ad.poster) + '"' : '') + '>' +
            '<source src="' + esc(ad.src) + '" type="video/mp4"></video>'
        : imgTag(ad.src, ad.alt || '');
      host.innerHTML =
        '<a class="strip-ad" href="' + esc(ad.href || '#') + '" aria-label="' + esc(ad.alt || 'Promotion') + '">' +
          media + (ad.type === 'video' ? '<span class="ad-badge">' + icons.play + ' AD</span>' : '') +
        '</a>' +
        (ad.text ? '<p class="strip-ad-text">' + esc(ad.text) + '</p>' : '');
    },

    /* --------------------------------------------------- sticky header */
    /* Hides the nav bar on scroll-down, brings it back on scroll-up, and
       also brings it back whenever the cursor rests near the top of the
       viewport (handy on desktop when the page is scrolled with a wheel
       and the visitor just wants the bar back without scrolling up). */
    wireStickyHeader: function () {
      var header = document.querySelector('.header');
      if (!header) { return; }
      var lastY = window.scrollY || 0;
      var ticking = false;

      function onScroll() {
        var y = window.scrollY || 0;
        if (y > lastY && y > 140) {
          header.classList.add('header-hide');
        } else {
          header.classList.remove('header-hide');
        }
        lastY = y;
        ticking = false;
      }
      window.addEventListener('scroll', function () {
        if (!ticking) { window.requestAnimationFrame(onScroll); ticking = true; }
      }, { passive: true });

      document.addEventListener('mousemove', function (e) {
        if (e.clientY < 60) { header.classList.remove('header-hide'); }
      });
    },

    /* ---------------------------------------- header light (styles.css 05b) */
    /* A soft coloured light follows the mouse across the header and lights the
       bottom line under it. Only the pointer position is set here: the look, the
       light that drifts by itself and the shimmer are all CSS. Touch screens have
       no pointer to follow and keep the idle effects. */
    wireHeaderLight: function () {
      var header = document.querySelector('.header');
      if (!header || !header.querySelector('.hdr-fx')) { return; }
      var x = 0, y = 0, t = 0;
      function paint() {
        t = 0;
        header.style.setProperty('--hx', Math.round(x) + 'px');
        header.style.setProperty('--hy', Math.round(y) + 'px');
      }
      header.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') { return; }
        var r = header.getBoundingClientRect();
        x = e.clientX - r.left;
        y = e.clientY - r.top;
        /* first move: put the light under the pointer before it fades in */
        if (!header.classList.contains('is-lit')) { paint(); header.classList.add('is-lit'); return; }
        if (!t) { t = window.requestAnimationFrame(paint); }
      }, { passive: true });
      header.addEventListener('pointerleave', function () { header.classList.remove('is-lit'); });
    },

    /* ------------------------------------------------------------ wiring */

    wireHeader: function () {
      UI.wireHeaderLight();
      var mega = document.getElementById('mega-wrap');
      var megaBtn = document.getElementById('mega-btn');
      if (mega && megaBtn) {
        var panel = document.getElementById('mega-panel');
        var megaItems = Array.prototype.slice.call(mega.querySelectorAll('.mega-item'));
        var megaSlides = Array.prototype.slice.call(mega.querySelectorAll('.mega-slide'));
        var megaWait = 0;
        /* photos and logos download the first time they are shown */
        var megaLoad = function (root) {
          Array.prototype.forEach.call(root.querySelectorAll('img[data-src]'), function (img) {
            img.src = img.getAttribute('data-src');
            img.removeAttribute('data-src');
          });
        };
        /* preview category n: highlight its tile, show its slide and tint
           the panel's glow with its colour */
        var megaShow = function (n) {
          megaItems.forEach(function (it) { it.classList.toggle('is-on', it.getAttribute('data-mega') === n); });
          megaSlides.forEach(function (s) {
            var on = s.getAttribute('data-slide') === n;
            s.classList.toggle('is-on', on);
            if (on) {
              megaLoad(s);
              panel.style.setProperty('--mega-tone', 'rgb(' + s.getAttribute('data-tone') + ')');
            }
          });
        };
        /* never taller than the window: the header is sticky, so a part
           below the bottom edge could not be scrolled into view */
        var megaFit = function () {
          var top = megaBtn.getBoundingClientRect().bottom + 10;
          panel.style.maxHeight = Math.max(300, Math.floor(window.innerHeight - top - 14)) + 'px';
        };
        window.addEventListener('resize', function () { if (mega.classList.contains('open')) { megaFit(); } });
        var openMega = function () {
          megaFit();
          mega.classList.add('open');
          megaBtn.setAttribute('aria-expanded', 'true');
          var foot = mega.querySelector('.mega-foot');
          if (foot) { megaLoad(foot); }
          var on = mega.querySelector('.mega-slide.is-on');
          if (on) { megaLoad(on); }
        };
        var closeMega = function () {
          clearTimeout(megaWait);
          mega.classList.remove('open');
          megaBtn.setAttribute('aria-expanded', 'false');
        };
        megaBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (mega.classList.contains('open')) { closeMega(); } else { openMega(); }
        });
        megaItems.forEach(function (it) {
          var n = it.getAttribute('data-mega');
          /* a short pause before switching, so crossing other tiles on the
             way to the preview does not change it */
          it.addEventListener('pointerenter', function () {
            clearTimeout(megaWait);
            megaWait = setTimeout(function () { megaShow(n); }, 110);
          });
          it.addEventListener('pointerleave', function () { clearTimeout(megaWait); });
          it.addEventListener('focus', function () { clearTimeout(megaWait); megaShow(n); });
        });
        mega.addEventListener('mouseleave', closeMega);
        mega.addEventListener('focusout', function (e) {
          if (e.relatedTarget && !mega.contains(e.relatedTarget)) { closeMega(); }
        });
        document.addEventListener('click', function (e) { if (!mega.contains(e.target)) { closeMega(); } });
        document.addEventListener('keydown', function (e) {
          if (e.key !== 'Escape' || !mega.classList.contains('open')) { return; }
          var inside = mega.contains(document.activeElement);
          closeMega();
          if (inside) { megaBtn.focus(); }
        });
        /* arrow keys: Down on the button opens the menu at the first
           category; Up and Down then step through the categories */
        mega.addEventListener('keydown', function (e) {
          if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !megaItems.length) { return; }
          var at = megaItems.indexOf(document.activeElement);
          if (document.activeElement === megaBtn && e.key === 'ArrowDown') {
            e.preventDefault();
            openMega();
            megaItems[0].focus();
          } else if (at > -1) {
            e.preventDefault();
            megaItems[(at + (e.key === 'ArrowDown' ? 1 : megaItems.length - 1)) % megaItems.length].focus();
          }
        });
      }

      var burger = document.getElementById('burger');
      var mobile = document.getElementById('mobile-nav');
      var mobileClose = document.getElementById('mobile-close');
      if (burger && mobile) {
        burger.addEventListener('click', function () {
          mobile.classList.add('open');
          burger.setAttribute('aria-expanded', 'true');
          UI.showScrim(true);
          if (mobileClose) { mobileClose.focus(); }
        });
        var hide = function () {
          if (!mobile.classList.contains('open')) { return; }
          var had = mobile.contains(document.activeElement);
          mobile.classList.remove('open');
          burger.setAttribute('aria-expanded', 'false');
          if (!document.getElementById('cart-drawer').classList.contains('open')) { UI.showScrim(false); }
          if (had) { burger.focus(); }   /* keyboard users carry on from the menu button */
        };
        if (mobileClose) { mobileClose.addEventListener('click', hide); }
        mobile.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) { hide(); } });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { hide(); } });
        UI._closeMobile = hide;
      }

      var cartOpen = document.getElementById('cart-open');
      if (cartOpen) { cartOpen.addEventListener('click', UI.openCart); }

      Theme.syncButtons();
      Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (btn) {
        btn.addEventListener('click', function (e) { e.stopPropagation(); Theme.toggle(); });
      });

      UI.wireSearch();
      UI.syncCounts();
    },

    wireSearch: function () {
      var input = document.getElementById('site-search');
      var panel = document.getElementById('search-suggest');
      if (!input || !panel) { return; }

      var timer = null;

      function close() { panel.classList.remove('open'); input.setAttribute('aria-expanded', 'false'); }

      function render() {
        var q = input.value.trim();
        if (q.length < 2) { close(); return; }
        var results = Catalog.collapse(Catalog.search(q)).slice(0, 6);
        if (!results.length) {
          panel.innerHTML = '<div class="s-empty">No products match “' + esc(q) + '”. Try a brand, category or SKU — or ' +
            '<a href="' + WhatsApp.enquiry(q) + '" target="_blank" rel="noopener" style="color:var(--gold-deep);font-weight:600">ask us on WhatsApp</a>.</div>';
        } else {
          panel.innerHTML = results.map(function (p) {
            var f = Catalog.face(p);
            return '<a href="' + f.href + '" role="option">' +
              imgTag(p.images && p.images[0], f.name) +
              '<span><span class="s-name">' + esc(f.name) + '</span><br>' +
              '<span class="s-meta">' + esc(p.brand) + ' · ' + esc(f.more ? f.chips.join(' · ') : p.sku) + '</span></span>' +
              '<span class="s-price">' + (f.from ? '<small>From</small> ' : '') + money(Catalog.price(p)) + '</span></a>';
          }).join('') +
          '<a href="shop.html?q=' + encodeURIComponent(q) + '" style="justify-content:center;font-weight:600;color:var(--gold-deep)">' +
            'See all results for “' + esc(q) + '”</a>';
        }
        panel.classList.add('open');
        input.setAttribute('aria-expanded', 'true');
      }

      input.addEventListener('input', function () {
        window.clearTimeout(timer);
        timer = window.setTimeout(render, 130);
      });
      input.addEventListener('focus', function () { if (input.value.trim().length >= 2) { render(); } });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          var q = input.value.trim();
          if (q) { window.location.href = 'shop.html?q=' + encodeURIComponent(q); }
        }
        if (e.key === 'Escape') { close(); }
      });
      document.addEventListener('click', function (e) {
        if (!panel.contains(e.target) && e.target !== input) { close(); }
      });
    },

    wireDrawer: function () {
      var drawer = document.getElementById('cart-drawer');
      var scrim = document.getElementById('scrim');
      document.getElementById('cart-close').addEventListener('click', UI.closeCart);
      document.getElementById('cart-continue').addEventListener('click', UI.closeCart);

      scrim.addEventListener('click', function () {
        UI.closeCart();
        if (UI._closeMobile) { UI._closeMobile(); }
        var filters = document.getElementById('filters');
        if (filters) { filters.classList.remove('open'); }
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && drawer.classList.contains('open')) { UI.closeCart(); }
      });

      document.getElementById('cart-body').addEventListener('click', function (e) {
        var inc = e.target.closest('[data-inc]');
        var dec = e.target.closest('[data-dec]');
        var rem = e.target.closest('[data-remove]');
        if (inc) { var l1 = Cart.find(inc.getAttribute('data-inc')); Cart.setQty(inc.getAttribute('data-inc'), (l1 ? l1.qty : 0) + 1); }
        else if (dec) { var l2 = Cart.find(dec.getAttribute('data-dec')); Cart.setQty(dec.getAttribute('data-dec'), (l2 ? l2.qty : 0) - 1); }
        else if (rem) { Cart.remove(rem.getAttribute('data-remove')); }
      });
    },

    showScrim: function (on) {
      var scrim = document.getElementById('scrim');
      if (!scrim) { return; }
      if (on) {
        scrim.hidden = false;
        window.requestAnimationFrame(function () { scrim.classList.add('open'); });
        document.body.style.overflow = 'hidden';
      } else {
        scrim.classList.remove('open');
        document.body.style.overflow = '';
        window.setTimeout(function () { if (!scrim.classList.contains('open')) { scrim.hidden = true; } }, 300);
      }
    },

    openCart: function () {
      var drawer = document.getElementById('cart-drawer');
      UI._lastFocus = document.activeElement;
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
      UI.showScrim(true);
      document.getElementById('cart-close').focus();
    },

    closeCart: function () {
      var drawer = document.getElementById('cart-drawer');
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      UI.showScrim(false);
      if (UI._lastFocus && UI._lastFocus.focus) { UI._lastFocus.focus(); }
    },

    renderCart: function () {
      var body = document.getElementById('cart-body');
      var totals = document.getElementById('cart-totals');
      if (!body || !totals) { return; }

      var items = Cart.detailed();

      if (!items.length) {
        body.innerHTML = '<div class="cart-empty"><strong>Your cart is empty</strong>' +
          '<span>Browse the catalogue and add what you need — we will confirm stock before dispatch.</span>' +
          '<p style="margin-top:18px"><a class="btn btn-outline btn-sm" href="shop.html">Start shopping</a></p></div>';
      } else {
        body.innerHTML = items.map(function (it) {
          var p = it.product, name = Catalog.title(p);
          return '<div class="cline">' +
            '<div class="cline-media">' + imgTag(p.images && p.images[0], name) + '</div>' +
            '<div>' +
              '<div class="cline-top">' +
                '<h3><a href="product.html?p=' + encodeURIComponent(p.slug) + '">' + esc(name) + '</a></h3>' +
                '<button class="cline-remove" type="button" data-remove="' + esc(p.id) + '" aria-label="Remove ' + esc(name) + '">' + icons.close + '</button>' +
              '</div>' +
              '<span class="sku">' + esc(p.sku) + ' · ' + money(Catalog.price(p)) + ' each</span>' +
              '<div class="cline-foot">' +
                '<div class="qty-sm">' +
                  '<button type="button" data-dec="' + esc(p.id) + '" aria-label="Decrease quantity">−</button>' +
                  '<span>' + it.qty + '</span>' +
                  '<button type="button" data-inc="' + esc(p.id) + '" aria-label="Increase quantity">+</button>' +
                '</div>' +
                '<span class="cline-price">' + money(it.lineTotal) + '</span>' +
              '</div>' +
            '</div>' +
          '</div>';
        }).join('');
      }

      var savings = Cart.savings();
      totals.innerHTML =
        '<div class="trow"><span>Subtotal</span><span>' + money(Cart.subtotal()) + '</span></div>' +
        (savings > 0 ? '<div class="trow" style="color:var(--success)"><span>Discount saved</span><span>−' + money(savings) + '</span></div>' : '') +
        '<div class="trow"><span>' + (Cart.speed() === 'urgent' ? 'Urgent delivery' : 'Delivery') + '</span><span>' + (Cart.delivery() === 0 ? (Cart.subtotal() > 0 ? 'Free' : money(0)) : money(Cart.delivery())) + '</span></div>' +
        (Cart.vatPortion() > 0 ? '<div class="trow"><span>' + Cart.vatLabel() + '</span><span>' + money(Cart.vatPortion()) + '</span></div>' : '') +
        '<div class="trow grand"><span>Total</span><span>' + money(Cart.total()) + '</span></div>';

      var checkout = document.getElementById('cart-checkout');
      var wa = document.getElementById('cart-whatsapp');
      var empty = items.length === 0;
      if (checkout) {
        checkout.classList.toggle('hide', empty);
      }
      if (wa) {
        wa.classList.toggle('hide', empty);
        if (!empty) { wa.setAttribute('href', WhatsApp.order(null).url); }
      }

      UI.syncCounts();
      if (typeof Pages !== 'undefined' && Pages.onCartChange) { Pages.onCartChange(); }
    },

    syncCounts: function () {
      var n = Cart.count();
      var c = document.getElementById('cart-count');
      if (c) { c.textContent = n; c.hidden = n === 0; }
      var fc = document.getElementById('cart-fab-count');
      if (fc) { fc.textContent = n; fc.hidden = n === 0; }
      var w = document.getElementById('wish-count');
      if (w) {
        var m = Wishlist.ids().length;
        w.textContent = m;
        w.hidden = m === 0;
      }
    },

    bump: function () {
      ['cart-count', 'cart-fab-count'].forEach(function (id) {
        var c = document.getElementById(id);
        if (!c) { return; }
        c.classList.remove('bump');
        void c.offsetWidth;
        c.classList.add('bump');
      });
    },

    toast: function (msg) {
      var t = document.getElementById('toast');
      if (!t) { return; }
      t.textContent = msg;
      t.classList.add('show');
      window.clearTimeout(UI._toastTimer);
      UI._toastTimer = window.setTimeout(function () { t.classList.remove('show'); }, 2400);
    },

    /* global delegated clicks: add-to-cart and wishlist buttons anywhere */
    wireGlobalActions: function () {
      UI.wireStickyHeader();
      Notify.wire();

      var cartFab = document.getElementById('cart-fab');
      if (cartFab) { cartFab.addEventListener('click', UI.openCart); }

      document.addEventListener('click', function (e) {
        var all = e.target.closest('.brand-all');
        if (all) { UI.showAllBrands(all.getAttribute('aria-expanded') !== 'true'); return; }
        if (e.target.closest('[data-all-brands]')) {
          e.preventDefault();
          UI.showAllBrands(true);
          var title = document.getElementById('brand-band-title');
          if (title) { title.focus({ preventScroll: true }); document.getElementById('brand-band').scrollIntoView({ block: 'center' }); }
          return;
        }
        var add = e.target.closest('[data-add]');
        if (add && !add.disabled) {
          var id = add.getAttribute('data-add');
          var qtyInput = add.getAttribute('data-qty-source');
          var qty = 1;
          if (qtyInput) {
            var node = document.getElementById(qtyInput);
            qty = node ? (parseInt(node.textContent, 10) || 1) : 1;
          }
          if (Cart.add(id, qty)) {
            var original = add.innerHTML;
            add.innerHTML = icons.check + ' Added';
            window.setTimeout(function () { add.innerHTML = original; }, 1200);
          }
          return;
        }
        var wish = e.target.closest('[data-wish]');
        if (wish) {
          var wid = wish.getAttribute('data-wish');
          var on = Wishlist.toggle(wid);
          wish.setAttribute('aria-pressed', on ? 'true' : 'false');
          wish.innerHTML = on ? icons.heartFill : icons.heart;
          UI.toast(on ? 'Saved to your list' : 'Removed from your list');
          if (typeof Pages !== 'undefined' && Pages.onWishChange) { Pages.onWishChange(); }
        }
      });
    }
  };

  /* --------------------------------------------------------------- boot */

  function init(opts) {
    opts = opts || {};
    UI.applyTheme();
    UI.applyMeta(opts.meta);
    Cart.load();
    UI.renderHeader(opts.active);
    UI.renderFooter();
    UI.sizeLogos();
    UI.renderDrawer();
    UI.renderCart();
    UI.wireGlobalActions();
    UI.liveDelivery();

    /* keep two open tabs in sync */
    window.addEventListener('storage', function (e) {
      if (e.key === STORAGE.cart) { Cart.load(); UI.renderCart(); }
      if (e.key === STORAGE.wishlist) { UI.syncCounts(); }
      if (e.key === Theme.KEY && (e.newValue === 'light' || e.newValue === 'dark')) { Theme.apply(e.newValue, false); }
    });

    /* organisation schema on every page */
    UI.jsonLd({
      '@context': 'https://schema.org',
      '@type': 'ElectronicsStore',
      name: storeConfig.businessName,
      legalName: storeConfig.legalName,
      description: storeConfig.shortDescription,
      telephone: storeConfig.phoneDial,
      email: storeConfig.email,
      url: storeConfig.siteUrl,
      image: storeConfig.siteUrl + '/' + storeConfig.logo,
      address: {
        '@type': 'PostalAddress',
        streetAddress: storeConfig.address.line1 + ', ' + storeConfig.address.line2,
        addressLocality: storeConfig.address.city,
        addressCountry: 'AE'
      },
      priceRange: 'AED',
      paymentAccepted: (storeConfig.paymentBadges || []).join(', ')
    });
  }

  return {
    init: init,
    esc: esc,
    param: param,
    money: money,
    imgTag: imgTag,
    icons: icons,
    Catalog: Catalog,
    Cart: Cart,
    Wishlist: Wishlist,
    Recent: Recent,
    WhatsApp: WhatsApp,
    Notify: Notify,
    Promo: Promo,
    UI: UI,
    Theme: Theme,
    productCard: productCard,
    FALLBACK_IMG: FALLBACK_IMG
  };
})();
