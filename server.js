/* ==========================================================================
   AZIZ COMPUTERS — BACKEND (Express on Render)
   --------------------------------------------------------------------------
   Serves the website files and takes card payments through Stripe.

   Environment variables (Render -> Environment):
     STRIPE_SECRET_KEY       sk_live_... (or sk_test_...)              REQUIRED
     STRIPE_WEBHOOK_SECRET   whsec_...  from Stripe -> Webhooks        recommended
     RESEND_API_KEY          re_...     sends you an email per order   optional
     NOTIFY_EMAIL            where the order emails go                 optional
     NOTIFY_FROM             "Aziz Computers <orders@yourdomain>"      optional
     NOTIFY_WEBHOOK_URL      Slack / Discord / Zapier incoming webhook optional
     CALLMEBOT_PHONE         your WhatsApp number, e.g. +971529135474  optional
     CALLMEBOT_APIKEY        from callmebot.com: a WhatsApp per order  optional
     ADMIN_KEY               password of the orders desk (orders.html) optional
     UPSTASH_REDIS_REST_URL  free Upstash Redis: keeps orders through  optional
     UPSTASH_REDIS_REST_TOKEN  restarts (else they live in memory)    optional
     ALLOWED_ORIGINS         extra site origins, comma separated       optional
   README section 5 walks through the order alerts step by step.

   Customers follow their order on track.html (order number + the last 4
   digits of their phone, or the link in their emails): the stage it is at,
   the courier and tracking number once it is out, and after delivery they
   rate what they bought. Reviews show on the product page once the shop
   approves them on the orders desk.

   "Notify me" on a sold-out product: POST /api/restock keeps the customer's
   email or WhatsApp number. When that product's stock in products.js is above
   0 again, customers who left an email are emailed by this server; WhatsApp
   numbers appear on the orders desk with the message ready to send.
   ========================================================================== */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { createOrderStore, createReviewStore, createAlertStore } = require('./lib/order-store');
const { createNotifier, waNumber } = require('./lib/notify');

/* ---------------------------------------------- reading products / config */

/* The site's data files (config.js, products.js) are plain browser scripts.
   Instead of a hand-written parser (which broke on template strings), run the
   file in an isolated VM context and read the named constant back out. These
   are your own files, and the context has no access to require/process/fs. */
function readConst(src, name) {
  const ctx = vm.createContext({});
  try {
    vm.runInContext(
      src + '\n;this.__value = (typeof ' + name + ' !== "undefined") ? ' + name + ' : undefined;',
      ctx,
      { timeout: 3000 }
    );
  } catch (e) {
    throw new Error('Could not read "' + name + '": ' + e.message);
  }
  if (ctx.__value === undefined) { throw new Error('Could not find "const ' + name + '"'); }
  return JSON.parse(JSON.stringify(ctx.__value));
}

/* The delivery rules (assets/js/delivery.js) are shared with the website, so
   the card total and the delivery day are worked out exactly as the checkout
   showed them. Unlike readConst this keeps the functions. */
function readDelivery(src) {
  const ctx = vm.createContext({});
  vm.runInContext(src + '\n;this.__value = Delivery;', ctx, { timeout: 3000 });
  const D = ctx.__value;
  if (!D || typeof D.fee !== 'function' || typeof D.plan !== 'function' || typeof D.promise !== 'function') {
    throw new Error('delivery.js has no Delivery.fee / Delivery.plan / Delivery.promise');
  }
  return D;
}

/* The names of products that come in several versions (assets/js/variants.js),
   also shared with the website: "iPhone 18 Pro Max — 512GB, Burgundy" */
function readVariants(src) {
  const ctx = vm.createContext({});
  vm.runInContext(src + '\n;this.__value = Variants;', ctx, { timeout: 3000 });
  const V = ctx.__value;
  if (!V || typeof V.fullName !== 'function') { throw new Error('variants.js has no Variants.fullName'); }
  return V;
}

/* ---------------------------------------------------------------- the app */

function createApp(options) {
  const stripe = options.stripe;
  const rootDir = options.rootDir || __dirname;
  const env = options.env || process.env;
  const fetchImpl = options.fetch || (typeof fetch === 'function' ? fetch : null);
  const log = options.log || console;
  const now = options.now || Date.now;

  const cache = { products: null, config: null, delivery: null, variants: null, mtime: '' };
  function siteData() {
    const pFile = path.join(rootDir, 'assets/js/products.js');
    const cFile = path.join(rootDir, 'assets/js/config.js');
    const dFile = path.join(rootDir, 'assets/js/delivery.js');
    const dTime = fs.existsSync(dFile) ? fs.statSync(dFile).mtimeMs : 0;
    const vFile = path.join(rootDir, 'assets/js/variants.js');
    const vTime = fs.existsSync(vFile) ? fs.statSync(vFile).mtimeMs : 0;
    const stamp = fs.statSync(pFile).mtimeMs + ':' + fs.statSync(cFile).mtimeMs + ':' + dTime + ':' + vTime;
    if (stamp !== cache.mtime) {
      const list = readConst(fs.readFileSync(pFile, 'utf8'), 'products');
      const byId = {};
      const bySku = {};
      list.forEach((p) => { if (p && p.id) { byId[p.id] = p; bySku[p.sku || p.id] = p; } });
      cache.products = byId;
      cache.bySku = bySku;
      cache.config = readConst(fs.readFileSync(cFile, 'utf8'), 'storeConfig');
      cache.delivery = dTime ? readDelivery(fs.readFileSync(dFile, 'utf8')) : null;
      cache.variants = vTime ? readVariants(fs.readFileSync(vFile, 'utf8')) : null;
      cache.mtime = stamp;
    }
    return cache;
  }

  /* the name of exactly this version, as the customer saw it */
  function titleOf(p) {
    const { variants } = siteData();
    return String((variants && variants.fullName(p)) || p.name || '');
  }
  const priceOf = (p) => ((p.salePrice != null && p.salePrice < p.price) ? p.salePrice : p.price);

  /* Prices in products.js EXCLUDE VAT. VAT (vatRate in config.js) is added on
     top of goods + delivery, in whole fils — the browser (app.js) does the same.
     speed is 'normal' or 'urgent' (Urgent delivery costs more, see config.js). */
  function quote(items, speed, lenient) {
    const { products, config, delivery } = siteData();
    const merged = {};
    items.forEach((it) => {
      const id = String((it && it.id) || '');
      const qty = parseInt(it && it.qty, 10);
      if (!id || !qty || qty < 1) { throw clientError('Invalid quantity in your cart.'); }
      merged[id] = (merged[id] || 0) + qty;
    });

    const lines = [];
    const detail = [];
    const warnings = [];
    let subtotalFils = 0;
    Object.keys(merged).forEach((id) => {
      const p = products[id];
      const qty = merged[id];
      if (!p) { throw clientError('An item in your cart is no longer sold. Please refresh the page.'); }
      const stock = Number(p.stock) || 0;
      const name = titleOf(p);
      const short = stock <= 0 ? name + ' is out of stock.'
        : (qty > stock || qty > 99) ? 'Only ' + Math.min(stock, 99) + ' of "' + clip(name, 80) + '" available.' : '';
      /* lenient: an order already sent on WhatsApp is recorded anyway, with a
         warning for the shop, instead of being lost */
      if (short && (!lenient || qty > 99)) { throw clientError(short); }
      if (short) { warnings.push(short.replace(/\.$/, '') + ' — ' + qty + ' ordered'); }
      const unitFils = Math.round(priceOf(p) * 100);
      subtotalFils += unitFils * qty;
      /* "SKU x2 @ 1299.00": the unit price (excl. VAT) at the time of the order,
         so the receipt stays right even if the catalogue price changes later */
      lines.push((p.sku || p.id) + ' x' + qty + ' @ ' + (unitFils / 100).toFixed(2));
      detail.push({
        id: p.id, sku: String(p.sku || p.id), name, slug: String(p.slug || ''),
        image: Array.isArray(p.images) && p.images[0] ? String(p.images[0]) : '',
        qty, unit: unitFils / 100, total: unitFils * qty / 100
      });
    });
    if (!lines.length) { throw clientError('Your cart is empty.'); }

    const freeOver = Math.round(Number(config.freeDeliveryOver) * 100);
    const deliveryFils = delivery
      ? Math.round(delivery.fee(config, speed, subtotalFils / 100) * 100)
      : (subtotalFils >= freeOver ? 0 : Math.round((Number(config.deliveryFee) || 0) * 100));
    const rate = Number(config.vatRate) || 0;
    const baseFils = subtotalFils + deliveryFils;
    const vatFils = rate > 0 ? Math.round(baseFils * rate) : 0;
    const totalFils = baseFils + vatFils;
    return {
      currency: String(config.currency || 'AED').toLowerCase(),
      subtotalFils, deliveryFils, vatFils, totalFils,
      lines, detail, warnings
    };
  }

  /* "within 24 hours" / "within 48–72 hours" — when an order paid at time
     "at" arrives, in the words the customer was given */
  function eta(speed, at) {
    const { config, delivery } = siteData();
    if (!delivery) { return ''; }
    return delivery.promise(config, delivery.plan(config, at), speed);
  }

  function clientError(message) { const e = new Error(message); e.client = true; return e; }

  const clip = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const makeRef = () => 'AZ-' + crypto.randomBytes(4).readUInt32BE(0).toString(36).toUpperCase().padStart(6, '0').slice(-6);

  /* Stripe metadata values are limited to 500 characters, so a big cart is
     split over items, items_2, items_3 ... instead of being cut off. */
  function itemsMetadata(lines) {
    const out = {};
    let chunk = '';
    let n = 1;
    const flush = () => { if (chunk) { out[n === 1 ? 'items' : 'items_' + n] = chunk; n++; chunk = ''; } };
    lines.forEach((l) => {
      if (chunk && (chunk + '; ' + l).length > 480) { flush(); }
      chunk = chunk ? chunk + '; ' + l : l;
    });
    flush();
    return out;
  }

  /* the reverse: every "SKU x2 @ 1299.00" line, in order, from items, items_2 ... */
  function itemLines(m) {
    const n = (k) => (k === 'items' ? 1 : Number(k.slice(6)));
    return Object.keys(m || {}).filter((k) => /^items(_\d+)?$/.test(k)).sort((a, b) => n(a) - n(b))
      .map((k) => m[k]).join('; ').split('; ').map((l) => l.trim()).filter(Boolean);
  }

  const sameSecret = (a, b) => {
    const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
    return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
  };

  /* Full order for the success page and receipt: items with names and photos,
     the price breakdown and the delivery details the customer typed in. */
  function orderDetails(pi) {
    const m = pi.metadata || {};
    const { products, bySku } = siteData();
    const num = (v) => (v === undefined || v === '' || !isFinite(Number(v)) ? null : Number(v));
    const items = itemLines(m).map((line) => {
      const x = /^(.*) x(\d+)(?: @ (\d+(?:\.\d+)?))?$/.exec(line);
      if (!x) { return { sku: '', name: line, slug: '', image: '', qty: null, unit: null, total: null }; }
      const p = bySku[x[1]] || products[x[1]];
      const qty = Number(x[2]);
      const unit = x[3] === undefined ? null : Number(x[3]);
      return {
        id: p ? String(p.id) : '',
        sku: x[1],
        name: p ? titleOf(p) : x[1],
        slug: p ? String(p.slug || '') : '',
        image: p && Array.isArray(p.images) && p.images[0] ? String(p.images[0]) : '',
        qty,
        unit,
        total: unit === null ? null : Math.round(unit * 100) * qty / 100
      };
    });
    return {
      details: true,
      name: m.name || '', phone: m.phone || '', email: m.email || '',
      address: m.address || '', city: m.city || '',
      subtotal: num(m.subtotal), delivery: num(m.delivery), vat: num(m.vat),
      eta: m.delivery_eta || '',
      items
    };
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  /* Explicitly whitelist your production domain to prevent CORS blocking */
  function allowedOrigins() {
    const list = [
      'https://azizcomputers.com',
      'https://www.azizcomputers.com'
    ];
    const add = (u) => { try { if (u) { list.push(new URL(u.trim()).origin); } } catch (e) { /* ignore */ } };
    try { add(siteData().config.siteUrl); } catch (e) { /* ignore */ }
    add(env.RENDER_EXTERNAL_URL);
    String(env.ALLOWED_ORIGINS || '').split(',').forEach(add);
    if (env.NODE_ENV !== 'production') { add('http://localhost:4242'); add('http://localhost:8080'); }
    return list;
  }

  /* ------------------------------------------------ orders and alerts */

  const store = options.store || createOrderStore({ env, fetch: fetchImpl, log });
  const reviews = options.reviews || createReviewStore({ env, fetch: fetchImpl, log });
  const alerts = options.alerts || createAlertStore({ env, fetch: fetchImpl, log });
  const notifier = createNotifier({ env, fetch: fetchImpl, log, site: () => siteData().config });
  const digits = (s) => String(s || '').replace(/\D/g, '');

  /* the secret in the customer's tracking link (track.html?o=AZ-...&k=...) */
  const newKey = () => crypto.randomBytes(10).toString('hex');
  async function keyFor(o) {
    if (!o.trackKey) {
      const u = await store.update(o.ref, { trackKey: newKey() });
      if (u) { o.trackKey = u.trackKey; }
    }
    return o.trackKey;
  }

  /* the catalogue id of an order line (older card orders only kept the SKU) */
  function itemProductId(it) {
    if (it && it.id) { return String(it.id); }
    const { products, bySku } = siteData();
    const p = (bySku || {})[it && it.sku] || products[it && it.sku];
    return p ? String(p.id) : '';
  }

  /* what the customer sees on track.html: no phone, email or street address,
     so an order number that ends up in a screenshot gives little away */
  const FLOW = ['new', 'confirmed', 'out', 'delivered'];
  function publicOrder(o, mine) {
    const pickup = !!(o.payment && o.payment.id === 'store');
    const steps = {};
    (o.history || []).forEach((h) => { if (h && h.status) { steps[h.status] = h.at; } });
    const reached = FLOW.indexOf(o.status);
    if (reached !== -1) { FLOW.slice(reached + 1).forEach((s) => { delete steps[s]; }); }   // a reopened order
    if (!steps.new) { steps.new = o.at; }
    const p = o.payment || {};
    return {
      ref: o.ref, at: o.at, status: o.status, steps,
      first: String(o.name || '').trim().split(/\s+/)[0] || '', city: o.city || '', pickup,
      payment: { id: p.id || '', label: p.paid ? 'Card online' : String(p.label || ''), paid: !!p.paid },
      items: (o.items || []).map((it) => ({
        id: itemProductId(it), name: String(it.name || it.sku || ''), slug: it.slug || '', image: it.image || '',
        qty: it.qty, unit: it.unit, total: it.total
      })),
      subtotal: o.subtotal, delivery: o.delivery, vat: o.vat, total: o.total, currency: o.currency, speed: o.speed, eta: o.eta || '',
      courier: (o.status === 'out' || o.status === 'delivered') && !pickup ? notifier.courierOf(o) : null,
      reviews: mine || {},
      key: o.trackKey
    };
  }

  /* this order's own reviews, by product id */
  async function reviewsOf(ref) {
    const out = {};
    (await reviews.list()).forEach((r) => {
      if (r.ref === ref) { out[r.product] = { stars: r.stars, text: r.text, name: r.name, status: r.status }; }
    });
    return out;
  }

  /* the courier picked on the orders desk, checked against config.js */
  function readCourier(c) {
    if (c === null) { return null; }
    if (!c || typeof c !== 'object') { throw clientError('Choose a courier.'); }
    const id = String(c.id || '').trim();
    const known = (siteData().config.couriers || []).find((x) => x && x.id === id);
    if (!known && id !== 'other') { throw clientError('Choose a courier.'); }
    const number = String(c.number || '').trim().replace(/\s+/g, ' ');
    if (number.length > 60 || (number && !/^[A-Za-z0-9][A-Za-z0-9 ./_-]*$/.test(number))) {
      throw clientError('The tracking number can only have letters, numbers, spaces and - / . _');
    }
    if (!number && !(known && known.own)) { throw clientError('Add the tracking number.'); }
    const name = id === 'other' ? String(c.name || '').trim().replace(/\s+/g, ' ').slice(0, 60) : String(known.name);
    if (!name) { throw clientError('Type the courier name.'); }
    const link = id === 'other' ? String(c.link || '').trim() : '';
    if (link && (!/^https:\/\/\S+$/i.test(link) || link.length > 400)) { throw clientError('The tracking link must start with https://'); }
    return { id, name, number, link };
  }

  /* the email that tells the customer their order moved on: once per step */
  async function customerUpdate(order, status) {
    const kind = status === 'delivered' ? 'delivered' : (order.payment && order.payment.id === 'store') ? 'ready' : 'out';
    if (order.mailed && order.mailed[kind] === 'sent') { return; }
    const result = await notifier.emailCustomer(order, now(), false, kind);
    await store.update(order.ref, { mailed: Object.assign({}, order.mailed, { [kind]: result }) });
  }

  /* a JSON body sent as text/plain (no CORS pre-check) or as JSON */
  function bodyOf(req) {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { throw clientError('Bad request.'); }
    }
    return body && typeof body === 'object' ? body : {};
  }

  /* the delivery details as typed at checkout, checked the same way the
     checkout page checks them */
  function readCustomer(c) {
    c = c || {};
    const out = {
      name: String(c.name || '').trim(), phone: String(c.phone || '').trim(), email: String(c.email || '').trim(),
      address: String(c.address || '').trim().replace(/\s*\n\s*/g, ', '), city: String(c.city || '').trim(), notes: String(c.notes || '').trim()
    };
    if (out.name.length < 2 || digits(out.phone).length < 9 || out.address.length < 8 || out.city.length < 2) {
      throw clientError('Please check your delivery details.');
    }
    if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) { throw clientError('That email address does not look right.'); }
    return out;
  }

  /* Tell the shop (email, WhatsApp, Slack ...) and email the customer, once
     per order: a second call for the same order while the first is still
     running waits for it instead of sending again. */
  const inflight = new Map();
  function announce(order) {
    if (inflight.has(order.ref)) { return inflight.get(order.ref); }
    const job = (async () => {
      const out = await notifier.notifyShop(order);
      const patch = { alerts: out.results };
      if (out.configured === 0 || out.ok > 0) { patch.notified = true; }
      await store.update(order.ref, patch);
      if (!order.customerEmail) {
        await store.update(order.ref, { customerEmail: await notifier.emailCustomer(order, now()) });
      }
      return out;
    })().catch((e) => {
      log.error('Order alert for ' + order.ref + ' failed:', e && e.message);
      return { configured: 1, ok: 0 };
    }).finally(() => inflight.delete(order.ref));
    inflight.set(order.ref, job);
    return job;
  }

  /* a paid Stripe payment as an order of the orders desk */
  function cardOrder(pi) {
    const m = pi.metadata || {};
    const d = orderDetails(pi);
    return {
      ref: m.ref || pi.id, at: pi.created ? pi.created * 1000 : now(), status: 'new', source: 'card',
      payment: { id: 'card', label: 'Card online', paid: true },
      name: d.name, phone: d.phone, email: d.email, address: d.address, city: d.city, notes: m.notes || '',
      items: d.items, subtotal: d.subtotal, delivery: d.delivery, vat: d.vat,
      total: (pi.amount || 0) / 100, currency: String(pi.currency || 'aed').toUpperCase(),
      speed: m.delivery_speed === 'urgent' ? 'urgent' : 'normal', eta: m.delivery_eta || '',
      stripe: pi.id, warnings: [], history: [{ status: 'new', at: now() }], notified: false, trackKey: newKey()
    };
  }

  /* A card order gets its number once it is paid (not when the payment
     starts), so declined cards use none; the same payment always gets the
     same number. A payment saved before numbers were counted keeps its own. */
  async function cardOrderFor(pi) {
    const o = cardOrder(pi);
    const before = await store.get(o.ref);
    if (before && before.stripe === pi.id) { return o; }
    o.ref = await store.refFor('pi:' + pi.id, () => o.ref);
    return o;
  }
  async function saveCardOrder(pi) {
    const saved = await store.add(await cardOrderFor(pi));
    const m = pi.metadata || {};
    /* the payment in the Stripe dashboard shows the same number (best effort) */
    if (saved.added && saved.order.ref !== m.ref && stripe.paymentIntents && typeof stripe.paymentIntents.update === 'function') {
      Promise.resolve().then(() => stripe.paymentIntents.update(pi.id, {
        description: 'Order ' + saved.order.ref + (m.name ? ' — ' + clip(m.name, 60) : ''),
        metadata: { ref: saved.order.ref }
      })).catch((e) => log.error('Could not put the order number on ' + pi.id + ':', e && e.message));
    }
    return saved;
  }

  /* Called by the Stripe webhook AND when the customer lands on the receipt
     page, so a card order is never missed even before the webhook is set up.
     Whichever comes first records it; the other finds it already there. */
  async function recordCardOrder(pi, saved) {
    const { added, order } = saved || await saveCardOrder(pi);
    if (!added && order.notified) { return { configured: 0, ok: 0, duplicate: true }; }
    return announce(order);
  }

  /* Stripe calls this when a payment finishes — even if the customer closed
     the tab. It must see the RAW body, so it is registered before express.json */
  const seenEvents = new Set();
  app.post('/api/stripe-webhook', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
    const secret = env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      log.error('Webhook received but STRIPE_WEBHOOK_SECRET is not set.');
      return res.status(503).send('Webhook not configured');
    }
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret);
    } catch (err) {
      log.error('Webhook signature check failed:', err && err.message);
      return res.status(400).send('Bad signature');
    }
    try {
      if (event.type === 'payment_intent.succeeded' && !seenEvents.has(event.id)) {
        const out = await recordCardOrder(event.data.object);
        if (out.configured > 0 && out.ok === 0) { return res.status(500).send('Notification failed'); }
        seenEvents.add(event.id);
        if (seenEvents.size > 2000) { seenEvents.delete(seenEvents.values().next().value); }
      } else if (event.type === 'payment_intent.payment_failed') {
        const pi = event.data.object;
        log.log('Payment failed for ' + ((pi.metadata && pi.metadata.ref) || pi.id));
      }
      res.json({ received: true });
    } catch (err) {
      log.error('Webhook handler error:', err && err.message);
      res.status(500).send('Handler error');
    }
  });

  app.use(cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins().indexOf(origin) !== -1) { return cb(null, true); }
      return cb(null, false);
    }
  }));
  app.use(express.json({ limit: '20kb' }));

  const hits = new Map();
  function limit(max, windowMs) {
    return (req, res, next) => {
      const now = Date.now();
      if (hits.size > 5000) {
        /* forget visitors who have been quiet for an hour, so memory stays flat */
        hits.forEach((times, k) => { if (!times.length || now - times[times.length - 1] > 3600 * 1000) { hits.delete(k); } });
      }
      const key = req.ip + req.path;
      const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
      if (recent.length >= max) { return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' }); }
      recent.push(now);
      hits.set(key, recent);
      next();
    };
  }

  app.get('/healthz', (req, res) => res.json({ ok: true }));

  app.post('/api/create-payment-intent', limit(20, 10 * 60 * 1000), async (req, res) => {
    try {
      const body = req.body || {};
      const items = Array.isArray(body.items) ? body.items : [];
      const c = body.customer || {};
      if (!items.length || items.length > 50) { throw clientError('Your cart is empty.'); }

      const { name, phone, email, address, city } = readCustomer(c);

      const speed = body.delivery === 'urgent' ? 'urgent' : 'normal';
      /* Urgent is not offered on Saturday after the cut-off or on Sunday; the
         checkout hides it then, but a page left open past the cut-off could
         still ask for it */
      if (speed === 'urgent') {
        const { config, delivery } = siteData();
        if (delivery && delivery.plan(config, now()).urgent.offered === false) {
          const off = typeof delivery.urgentOffText === 'function' ? delivery.urgentOffText(config) : '';
          throw clientError('Urgent delivery is not offered ' + (off || 'right now') +
            '. Please choose Normal delivery and try again.');
        }
      }
      const q = quote(items, speed);
      const ref = makeRef();
      const meta = Object.assign({
        ref, name: clip(name, 480), phone: clip(phone, 480), email: clip(email, 480),
        address: clip(address.replace(/\s*\n\s*/g, ', '), 480), city: clip(city, 480),
        notes: clip(c.notes, 480),
        subtotal: (q.subtotalFils / 100).toFixed(2), delivery: (q.deliveryFils / 100).toFixed(2), vat: (q.vatFils / 100).toFixed(2),
        delivery_speed: speed, delivery_eta: eta(speed, now())
      }, itemsMetadata(q.lines));
      Object.keys(meta).forEach((k) => { if (meta[k] === '') { delete meta[k]; } });

      const params = {
        amount: q.totalFils,
        currency: q.currency,
        automatic_payment_methods: { enabled: true },
        description: 'Order ' + ref + ' — ' + clip(name, 60),
        metadata: meta
      };
      if (email) { params.receipt_email = email; }

      const intent = await stripe.paymentIntents.create(params);
      res.json({ clientSecret: intent.client_secret, ref, amount: q.totalFils / 100 });
    } catch (err) {
      if (err.client) { return res.status(400).json({ error: err.message }); }
      console.error('create-payment-intent failed:', err && err.message);
      res.status(500).json({ error: 'We could not start the card payment. Please try again or choose another payment method.' });
    }
  });

  app.get('/api/verify-payment', limit(60, 10 * 60 * 1000), async (req, res) => {
    const id = String(req.query.payment_intent || '');
    if (!/^pi_[A-Za-z0-9]+$/.test(id)) { return res.status(400).json({ error: 'Invalid payment.' }); }
    try {
      const pi = await stripe.paymentIntents.retrieve(id);
      const out = {
        paid: pi.status === 'succeeded',
        processing: pi.status === 'processing',
        ref: (pi.metadata && pi.metadata.ref) || '',
        total: (pi.amount || 0) / 100,
        currency: String(pi.currency || '').toUpperCase(),
        at: (pi.created || 0) * 1000,
        speed: (pi.metadata && pi.metadata.delivery_speed) || ''   // '' = an order from before Urgent delivery
      };
      /* Name, address and items only for the customer who paid: Stripe hands
         their browser the payment's client secret on the way back to the site.
         The payment id alone (which can end up in a shared link) is not enough. */
      let saved = null;
      if (pi.status === 'succeeded') {
        try { saved = await saveCardOrder(pi); } catch (e) { /* the webhook records it instead */ }
      }
      if (saved) { out.ref = saved.order.ref; }   // its counted number (AZ-AX…)
      if (sameSecret(req.query.client_secret, pi.client_secret)) {
        Object.assign(out, orderDetails(pi));
        /* the key of the customer's tracking page (track.html) */
        if (saved) { out.track = await keyFor(saved.order); }
      }
      res.json(out);
      if (pi.status === 'succeeded') { recordCardOrder(pi, saved || undefined).catch(() => {}); }
    } catch (err) {
      console.error('verify-payment failed:', err && err.message);
      res.status(502).json({ error: 'Could not confirm the payment.' });
    }
  });

  /* ---------------------------------------------- every other order */

  /* Cash on delivery, bank transfer, pay at the shop, card on delivery. The
     checkout sends the order here first, gets its number back and offers it on
     WhatsApp, so the shop hears about it even if the customer never does that.
     The browser sends it as text/plain: that needs no CORS pre-check, so it
     still arrives if the customer closes the tab while Render wakes up. */
  app.post('/api/order', limit(8, 10 * 60 * 1000), express.text({ type: 'text/plain', limit: '20kb' }), async (req, res) => {
    try {
      const body = bodyOf(req);
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length || items.length > 50) { throw clientError('Your cart is empty.'); }
      const customer = readCustomer(body.customer);
      const { config, delivery } = siteData();
      const method = (config.paymentMethods || []).find((m) => m && m.id === String(body.payment || ''));
      if (!method || method.enabled === false || method.id === 'card') { throw clientError('Please choose a payment method.'); }

      const speed = body.delivery === 'urgent' ? 'urgent' : 'normal';
      const q = quote(items, speed, true);
      if (speed === 'urgent' && delivery && delivery.plan(config, now()).urgent.offered === false) {
        q.warnings.push('Urgent delivery was chosen but is not offered right now');
      }

      /* The order number: counted (AZ-AX001 …) when the database is on,
         random otherwise (lib/order-store.js refFor). The checkout sends a
         request id (rid) that stays the same when it retries, so a retry gets
         the same number and is recognised as a repeat; a checkout page cached
         from before sends its own number instead, which names it the same way. */
      const rid = /^[A-Za-z0-9_-]{8,40}$/.test(String(body.rid || '')) ? String(body.rid) : '';
      const sent = /^AZ-[A-Z0-9]{4,10}$/.test(String(body.ref || '')) ? String(body.ref) : '';
      let ref = await store.refFor(rid ? 'rid:' + rid : (sent ? 'ref:' + sent : null), () => sent || makeRef());
      let existing = await store.get(ref);
      if (existing && digits(existing.phone) === digits(customer.phone)) {
        return res.json({ ok: true, ref, total: existing.total, duplicate: true, track: await keyFor(existing) });
      }
      /* the number is another customer's order: take the next one */
      for (let tries = 0; existing && tries < 3; tries++) { ref = await store.refFor(null, makeRef); existing = await store.get(ref); }
      if (existing) { ref = makeRef(); }
      const at = now();
      const order = Object.assign({
        ref, at, status: 'new', source: 'checkout',
        payment: { id: method.id, label: String(method.label || method.id), paid: false }
      }, {
        name: clip(customer.name, 120), phone: clip(customer.phone, 40), email: clip(customer.email, 160),
        address: clip(customer.address, 400), city: clip(customer.city, 80), notes: clip(customer.notes, 600)
      }, {
        items: q.detail,
        subtotal: q.subtotalFils / 100, delivery: q.deliveryFils / 100, vat: q.vatFils / 100, total: q.totalFils / 100,
        currency: q.currency.toUpperCase(), speed, eta: eta(speed, at),
        warnings: q.warnings, history: [{ status: 'new', at }], notified: false, trackKey: newKey()
      });
      const saved = await store.add(order);
      res.json({
        ok: true, ref: saved.order.ref, total: saved.order.total, duplicate: !saved.added,
        email: !!(saved.order.email && notifier.channels().customer),   // "a confirmation is on its way"
        track: await keyFor(saved.order)                                // opens track.html without typing
      });
      if (saved.added) { announce(saved.order); }
    } catch (err) {
      if (err.client) { return res.status(400).json({ error: err.message }); }
      log.error('order failed:', err && err.message);
      res.status(500).json({ error: 'We could not send your order to the shop.' });
    }
  });

  /* ------------------------------------------- the customer's side */

  /* track.html: { ref, key } from the link in the customer's emails, or
     { ref, phone } typed in (the last 4 digits are enough). Eight wrong
     phone numbers for one order lock that order's phone check for an hour,
     so the digits cannot simply be guessed; the link keeps working. */
  const trackFails = new Map();
  app.post('/api/track', limit(60, 10 * 60 * 1000), express.text({ type: 'text/plain', limit: '2kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = bodyOf(req);
      let ref = String(body.ref || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
      ref = ref.replace(/^(?:AZ-?)?AX(\d{1,2})$/, (all, n) => 'AX' + n.padStart(3, '0'));   // "AX1" = AZ-AX001
      if (/^[A-Z0-9]{4,10}$/.test(ref) && ref.indexOf('AZ') !== 0) { ref = 'AZ-' + ref; }
      ref = ref.replace(/^AZ(?=[A-Z0-9]{4,10}$)/, 'AZ-');
      if (!/^AZ-[A-Z0-9]{4,10}$/.test(ref)) { throw clientError('Check the order number. It looks like AZ-AX001.'); }
      const key = String(body.key || '');
      const o = await store.get(ref);
      if (key) {
        if (!o || !o.trackKey || !sameSecret(key, o.trackKey)) {
          return res.status(404).json({ error: 'This tracking link no longer works. Enter your order number and phone number instead.', link: true });
        }
      } else {
        const phone = digits(body.phone);
        if (phone.length < 4) { throw clientError('Enter the last 4 digits of the phone number you ordered with.'); }
        const t = now();
        const fails = (trackFails.get(ref) || []).filter((x) => t - x < 3600 * 1000);
        if (fails.length >= 8) {
          return res.status(429).json({ error: 'Too many tries for this order. Open the link in your order email, or message us on WhatsApp.' });
        }
        if (!o || digits(o.phone).slice(-4) !== phone.slice(-4)) {
          fails.push(t);
          if (trackFails.size > 5000) { trackFails.clear(); }
          trackFails.set(ref, fails);
          return res.status(404).json({ error: 'We could not find an order with that number and phone number. Check both and try again.' });
        }
      }
      await keyFor(o);
      res.json({ order: publicOrder(o, await reviewsOf(o.ref)), now: now() });
    } catch (err) {
      if (err.client) { return res.status(400).json({ error: err.message }); }
      log.error('track failed:', err && err.message);
      res.status(500).json({ error: 'We could not look up your order right now. Please try again.' });
    }
  });

  /* a review from track.html once the order is delivered: one per product
     per order. It waits for the shop to approve it on the orders desk;
     until then the customer can still change it. */
  app.post('/api/review', limit(20, 10 * 60 * 1000), express.text({ type: 'text/plain', limit: '8kb' }), async (req, res) => {
    try {
      const body = bodyOf(req);
      const o = await store.get(String(body.ref || ''));
      if (!o || !o.trackKey || !sameSecret(String(body.key || ''), o.trackKey)) {
        return res.status(403).json({ error: 'This review link no longer works. Open your order again from your email.' });
      }
      if (o.status !== 'delivered') { return res.status(409).json({ error: 'You can review your order once it has been delivered.' }); }
      const product = String(body.product || '');
      const item = (o.items || []).find((it) => product && itemProductId(it) === product);
      if (!item) { throw clientError('That product is not part of this order.'); }
      const stars = Number(body.stars);
      if (!(stars >= 1 && stars <= 5 && Math.round(stars) === stars)) { throw clientError('Choose from 1 to 5 stars.'); }
      const tidy = (s, n) => String(s || '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
      const parts = String(o.name || '').trim().split(/\s+/);
      const name = tidy(body.name, 40).replace(/\n/g, ' ') || (parts[0] + (parts[1] ? ' ' + parts[1][0].toUpperCase() + '.' : ''));
      const id = o.ref + '~' + product;
      const before = await reviews.get(id);
      if (before && before.status === 'approved') {
        return res.status(409).json({ error: 'Your review is already on the product page. Thank you!' });
      }
      const record = {
        id, ref: o.ref, product, sku: String(item.sku || ''), productName: String(item.name || ''), slug: String(item.slug || ''),
        stars, text: tidy(body.text, 1000), name, city: String(o.city || '').slice(0, 40),
        at: before ? before.at : now(), edited: before ? now() : 0, status: 'pending'
      };
      if (before) { await reviews.update(id, record); } else { await reviews.add(record); }
      res.json({ ok: true, review: { stars, text: record.text, name, status: 'pending' } });
      if (!before) { notifier.notifyReview(record).catch(() => {}); }
    } catch (err) {
      if (err.client) { return res.status(400).json({ error: err.message }); }
      log.error('review failed:', err && err.message);
      res.status(500).json({ error: 'We could not save your review. Please try again.' });
    }
  });

  /* ------------------------------------------------ "Notify me" (restock) */

  /* a product as it is written to people: name, price, link, photo */
  function restockItem(p) {
    const { config } = siteData();
    const money = (n) => String(config.currency || 'AED') + ' ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return {
      name: titleOf(p), price: money(priceOf(p)), was: priceOf(p) < p.price ? money(p.price) : '',
      link: String(config.siteUrl || '').replace(/\/+$/, '') + '/product.html?p=' + encodeURIComponent(p.slug || ''),
      image: Array.isArray(p.images) && p.images[0] ? String(p.images[0]) : ''
    };
  }

  /* { product, email } or { product, phone }: tell this customer when it is back */
  app.post('/api/restock', limit(12, 10 * 60 * 1000), express.text({ type: 'text/plain', limit: '2kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = bodyOf(req);
      const p = siteData().products[String(body.product || '')];
      if (!p) { throw clientError('We could not find that product. Please reload the page.'); }
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      if (email) {
        if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { throw clientError('That email address does not look right.'); }
      } else if (phone.length > 40 || digits(phone).length < 9 || digits(phone).length > 15) {
        throw clientError('Enter your full number, for example 050 123 4567.');
      }
      if (Number(p.stock) > 0) { return res.json({ ok: true, inStock: true }); }

      const contact = email || waNumber(phone);
      const id = p.id + '~' + crypto.createHash('sha256').update(contact).digest('hex').slice(0, 12);
      const before = await alerts.get(id);
      if (before && before.status === 'waiting') { return res.json({ ok: true, already: true }); }
      const all = await alerts.list();
      if (all.filter((a) => a.status === 'waiting' && (a.email || waNumber(a.phone)) === contact).length >= 25) {
        throw clientError('You are already waiting for many products. Please message us on WhatsApp instead.');
      }
      const item = restockItem(p);
      const record = {
        id, product: p.id, sku: String(p.sku || p.id), name: item.name, slug: String(p.slug || ''), image: item.image,
        via: email ? 'email' : 'whatsapp', email, phone: email ? '' : phone,
        at: now(), status: 'waiting', readyAt: 0, toldAt: 0, mail: ''
      };
      if (before) { await alerts.update(id, record); } else { await alerts.add(record); }
      res.json({ ok: true });
      const waiting = all.filter((a) => a.product === p.id && a.status === 'waiting' && a.id !== id).length + 1;
      notifier.notifyWaiting(record, item, waiting, alerts.remote).catch(() => {});
    } catch (err) {
      if (err.client) { return res.status(400).json({ error: err.message }); }
      log.error('restock request failed:', err && err.message);
      res.status(500).json({ error: 'We could not save that. Please try again.' });
    }
  });

  /* Who is waiting for something that is in stock again? Emails go out by
     themselves; WhatsApp numbers (and emails while customer emails are not set
     up) become "ready": the orders desk shows them with the message written.
     Runs when the server starts (a new products.js restarts it), every ten
     minutes, and when the orders desk is open. */
  let checking = null;
  function checkRestock() {
    if (!checking) { checking = sweepAlerts().finally(() => { checking = null; }); }
    return checking;
  }
  async function sweepAlerts() {
    const { products } = siteData();
    const news = {};
    const note = (a, p, what) => {
      const n = news[p.id] = news[p.id] || { name: titleOf(p), emailed: 0, toTell: 0 };
      n[what]++;
    };
    for (const a of (await alerts.list()).slice().reverse()) {          // first come, first served
      if (a.status !== 'waiting' && a.status !== 'ready') { continue; }
      const p = products[a.product];
      const back = !!p && Number(p.stock) > 0;
      if (a.status === 'ready') {
        if (!back) { await alerts.update(a.id, { status: 'waiting', readyAt: 0 }); }   // sold out again before they were told
        continue;
      }
      if (!back) { continue; }
      if (a.via === 'email') {
        const mail = await notifier.emailRestock(a, restockItem(p), now());
        if (mail === 'later') { continue; }
        if (mail === 'sent') { await alerts.update(a.id, { status: 'told', toldAt: now(), mail }); note(a, p, 'emailed'); continue; }
        await alerts.update(a.id, { status: 'ready', readyAt: now(), mail });
      } else {
        await alerts.update(a.id, { status: 'ready', readyAt: now() });
      }
      note(a, p, 'toTell');
    }
    const list = Object.keys(news).map((k) => news[k]);
    if (list.length) { await notifier.notifyRestocked(list); }
    return list;
  }
  app.checkRestock = checkRestock;

  /* for the orders desk: everyone waiting or ready, and the last 60 who were told */
  async function deskAlerts() {
    const { products } = siteData();
    let told = 0;
    return (await alerts.list()).filter((a) => a.status !== 'closed' && (a.status !== 'told' || ++told <= 60)).map((a) => {
      const p = products[a.product];
      return Object.assign({}, a, {
        name: p ? titleOf(p) : a.name, stock: p ? Number(p.stock) || 0 : null,
        wa: a.via === 'whatsapp' ? waNumber(a.phone) : '', text: p ? notifier.restockText(restockItem(p)) : ''
      });
    });
  }

  /* approved reviews for a product page. "id,id,id": a product that comes in
     several versions shows the reviews of all of them */
  app.get('/api/reviews', limit(120, 10 * 60 * 1000), async (req, res) => {
    try {
      const product = String(req.query.product || '').slice(0, 2000);
      const ids = product.split(',');
      const list = (await reviews.list()).filter((r) => ids.indexOf(r.product) !== -1 && r.status === 'approved')
        .sort((a, b) => b.at - a.at);
      const count = list.length;
      const sum = list.reduce((s, r) => s + r.stars, 0);
      const bars = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      list.forEach((r) => { bars[r.stars]++; });
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json({
        product, count, average: count ? Math.round(sum / count * 10) / 10 : 0, bars,
        reviews: list.slice(0, 60).map((r) => ({ stars: r.stars, text: r.text, name: r.name, city: r.city, at: r.at }))
      });
    } catch (err) {
      log.error('reviews failed:', err && err.message);
      res.status(500).json({ error: 'Could not read the reviews.' });
    }
  });

  /* ------------------------------------------------- the orders desk */

  /* orders.html signs in with ADMIN_KEY (set on Render). Ten wrong keys
     from one address lock it out for 15 minutes. */
  const adminFails = new Map();
  function admin(req, res, next) {
    res.setHeader('Cache-Control', 'no-store');
    const key = String(env.ADMIN_KEY || '');
    if (key.length < 10) {
      return res.status(503).json({ setup: true, error: 'The orders desk is not switched on yet: add ADMIN_KEY (10 or more characters) in Render → Environment.' });
    }
    const t = Date.now();
    const fails = (adminFails.get(req.ip) || []).filter((x) => t - x < 15 * 60 * 1000);
    if (fails.length >= 10) { return res.status(429).json({ error: 'Too many wrong keys. Please wait 15 minutes.' }); }
    const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!sameSecret(got, key)) {
      fails.push(t);
      if (adminFails.size > 5000) { adminFails.clear(); }
      adminFails.set(req.ip, fails);
      return res.status(401).json({ error: 'That key is not right.' });
    }
    next();
  }

  /* ?v=<version>: "anything new since?" — answered without the list when not */
  const deskVersion = () => store.version() + '|' + reviews.version() + '|' + alerts.version();
  app.get('/api/admin/orders', admin, async (req, res) => {
    try {
      await store.list(1);
      await reviews.list(1);
      await alerts.list(1);
      await checkRestock().catch((e) => log.error('Stock check failed:', e && e.message));
      const version = deskVersion();
      if (req.query.v && String(req.query.v) === version) { return res.json({ same: true, version }); }
      res.json({
        version, orders: await store.list(300), reviews: await reviews.list(500), alerts: await deskAlerts(),
        channels: notifier.channels(), storage: store.status(), now: now()
      });
    } catch (err) {
      log.error('orders list failed:', err && err.message);
      res.status(500).json({ error: 'Could not read the orders.' });
    }
  });

  /* { status } moves an order on; { courier: { id, number, name, link } }
     records who delivers it (both at once when it is sent out). Going out
     and being delivered each email the customer once. */
  const STATUSES = ['new', 'confirmed', 'out', 'delivered', 'cancelled'];
  app.post('/api/admin/orders/:ref', admin, async (req, res) => {
    try {
      const body = req.body || {};
      const status = body.status === undefined ? '' : String(body.status);
      if (status && STATUSES.indexOf(status) === -1) { return res.status(400).json({ error: 'Unknown status.' }); }
      const courier = body.courier === undefined ? undefined : readCourier(body.courier);
      if (!status && courier === undefined) { return res.status(400).json({ error: 'Nothing to change.' }); }
      const o = await store.get(String(req.params.ref));
      if (!o) { return res.status(404).json({ error: 'No such order.' }); }
      const patch = {};
      if (courier !== undefined) { patch.courier = courier; }
      if (status) {
        patch.status = status;
        patch.history = (o.history || []).concat([{ status, at: now() }]).slice(-30);
      }
      if (!o.trackKey) { patch.trackKey = newKey(); }
      const moved = status && status !== o.status;
      const order = await store.update(o.ref, patch);
      res.json({ order, version: deskVersion() });
      if (moved && (status === 'out' || status === 'delivered')) {
        customerUpdate(order, status).catch((e) => log.error('Update email for ' + order.ref + ' failed:', e && e.message));
      }
    } catch (err) {
      if (err.client) { return res.status(400).json({ error: err.message }); }
      log.error('order change failed:', err && err.message);
      res.status(500).json({ error: 'Could not change the order.' });
    }
  });

  /* approve a review (it shows on the product page), hide it, or put it back */
  app.post('/api/admin/reviews/:id', admin, async (req, res) => {
    const status = String((req.body && req.body.status) || '');
    if (['approved', 'hidden', 'pending'].indexOf(status) === -1) { return res.status(400).json({ error: 'Unknown status.' }); }
    const r = await reviews.get(String(req.params.id));
    if (!r) { return res.status(404).json({ error: 'No such review.' }); }
    const review = await reviews.update(r.id, { status, decided: now() });
    res.json({ review, version: deskVersion() });
  });

  /* a waiting customer: told (you messaged them), closed (take them off the
     list) or waiting (put them back) */
  app.post('/api/admin/alerts/:id', admin, async (req, res) => {
    const status = String((req.body && req.body.status) || '');
    if (['told', 'closed', 'waiting'].indexOf(status) === -1) { return res.status(400).json({ error: 'Unknown status.' }); }
    const a = await alerts.get(String(req.params.id));
    if (!a) { return res.status(404).json({ error: 'No such request.' }); }
    const p = siteData().products[a.product];
    const back = status === 'waiting' && p && Number(p.stock) > 0;
    await alerts.update(a.id, { status: back ? 'ready' : status, toldAt: status === 'told' ? now() : 0, readyAt: back ? now() : a.readyAt || 0 });
    res.json({ alerts: await deskAlerts(), version: deskVersion() });
  });

  /* "Send a test alert" on the orders desk: a sample order through every
     channel that is set up (nothing is saved), and the customer email to
     your own NOTIFY_EMAIL so you see what customers get */
  app.post('/api/admin/test-alert', admin, limit(6, 10 * 60 * 1000), async (req, res) => {
    try {
      const { config, products } = siteData();
      const p = Object.keys(products).map((k) => products[k]).find((x) => Number(x.stock) > 0);
      const q = quote([{ id: p.id, qty: 1 }], 'normal', true);
      const at = now();
      const sample = {
        ref: 'AZ-TEST' + String(at % 100).padStart(2, '0'), at, status: 'new', source: 'test',
        payment: { id: 'cod', label: 'Cash on Delivery', paid: false },
        name: 'Test order — please ignore', phone: config.phone || '+971 50 000 0000',
        email: String(env.NOTIFY_EMAIL || '').split(',')[0].trim(),
        address: 'Al Ashram Building, Al Souq Al Kabeer, Bur Dubai', city: 'Dubai', notes: 'This is a test alert from the orders desk.',
        items: q.detail, subtotal: q.subtotalFils / 100, delivery: q.deliveryFils / 100, vat: q.vatFils / 100, total: q.totalFils / 100,
        currency: q.currency.toUpperCase(), speed: 'normal', eta: eta('normal', at), warnings: []
      };
      const shop = await notifier.notifyShop(sample);
      const customer = await notifier.emailCustomer(sample, at, true);
      res.json({ channels: notifier.channels(), results: Object.assign({}, shop.results, { customer }) });
    } catch (err) {
      log.error('test alert failed:', err && err.message);
      res.status(500).json({ error: 'The test alert could not be sent.' });
    }
  });

  /* keep server code, dependency files and project notes private */
  app.use((req, res, next) => {
    let p;
    try { p = decodeURIComponent(req.path).toLowerCase(); } catch (e) { return res.status(400).send('Bad request'); }
    if (/^\/(server\.js|package(-lock)?\.json|render\.ya?ml|node_modules|lib|worker|tools|test|readme\.md|changes\.md|cname)(\/|$)/.test(p) ||
        /\.(md|env|rar|zip)$/.test(p) || p.indexOf('/.') !== -1) {
      return res.status(404).send('Not found');
    }
    next();
  });
  app.use(express.static(rootDir, { dotfiles: 'deny' }));

  /* bad JSON etc. -> a JSON error instead of an HTML stack page */
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (res.headersSent) { return next(err); }
    res.status(err.status && err.status < 500 ? err.status : 500).json({ error: 'Bad request.' });
  });

  return app;
}

module.exports = { createApp, readConst, readDelivery, readVariants };

if (require.main === module) {
  if (!process.env.STRIPE_SECRET_KEY) {
    console.error('STRIPE_SECRET_KEY is not set. Add it in Render -> Environment.');
    process.exit(1);
  }
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    console.warn('STRIPE_WEBHOOK_SECRET is not set: card orders are only recorded when the customer reaches the receipt page. See README section 4.');
  }
  if (!process.env.ADMIN_KEY) { console.warn('ADMIN_KEY is not set: the orders desk (orders.html) is switched off. See README section 5.'); }
  if (!process.env.UPSTASH_REDIS_REST_URL) { console.warn('UPSTASH_REDIS_REST_URL is not set: orders are kept in memory only and are lost on a restart. See README section 5.'); }
  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const PORT = process.env.PORT || 4242;
  const app = createApp({ stripe });
  app.listen(PORT, () => {
    console.log('Aziz Computers backend running at http://localhost:' + PORT);
  });
  /* "Notify me": a new products.js restarts this server, so look right after
     the start (a minute later, when the website has the new stock too) and
     then every ten minutes */
  const look = () => app.checkRestock().catch((e) => console.error('Stock check failed:', e && e.message));
  setTimeout(look, 60 * 1000);
  setInterval(look, 10 * 60 * 1000);
}
