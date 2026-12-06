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
     ALLOWED_ORIGINS         extra site origins, comma separated       optional
   ========================================================================== */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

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

/* ---------------------------------------------------------------- the app */

function createApp(options) {
  const stripe = options.stripe;
  const rootDir = options.rootDir || __dirname;
  const env = options.env || process.env;
  const fetchImpl = options.fetch || (typeof fetch === 'function' ? fetch : null);
  const log = options.log || console;
  const now = options.now || Date.now;

  const cache = { products: null, config: null, delivery: null, mtime: '' };
  function siteData() {
    const pFile = path.join(rootDir, 'assets/js/products.js');
    const cFile = path.join(rootDir, 'assets/js/config.js');
    const dFile = path.join(rootDir, 'assets/js/delivery.js');
    const dTime = fs.existsSync(dFile) ? fs.statSync(dFile).mtimeMs : 0;
    const stamp = fs.statSync(pFile).mtimeMs + ':' + fs.statSync(cFile).mtimeMs + ':' + dTime;
    if (stamp !== cache.mtime) {
      const list = readConst(fs.readFileSync(pFile, 'utf8'), 'products');
      const byId = {};
      const bySku = {};
      list.forEach((p) => { if (p && p.id) { byId[p.id] = p; bySku[p.sku || p.id] = p; } });
      cache.products = byId;
      cache.bySku = bySku;
      cache.config = readConst(fs.readFileSync(cFile, 'utf8'), 'storeConfig');
      cache.delivery = dTime ? readDelivery(fs.readFileSync(dFile, 'utf8')) : null;
      cache.mtime = stamp;
    }
    return cache;
  }

  /* Prices in products.js EXCLUDE VAT. VAT (vatRate in config.js) is added on
     top of goods + delivery, in whole fils — the browser (app.js) does the same.
     speed is 'normal' or 'urgent' (Urgent delivery costs more, see config.js). */
  function quote(items, speed) {
    const { products, config, delivery } = siteData();
    const merged = {};
    items.forEach((it) => {
      const id = String((it && it.id) || '');
      const qty = parseInt(it && it.qty, 10);
      if (!id || !qty || qty < 1) { throw clientError('Invalid quantity in your cart.'); }
      merged[id] = (merged[id] || 0) + qty;
    });

    const lines = [];
    let subtotalFils = 0;
    Object.keys(merged).forEach((id) => {
      const p = products[id];
      const qty = merged[id];
      if (!p) { throw clientError('An item in your cart is no longer sold. Please refresh the page.'); }
      const stock = Number(p.stock) || 0;
      if (stock <= 0) { throw clientError(p.name + ' is out of stock.'); }
      if (qty > stock || qty > 99) { throw clientError('Only ' + Math.min(stock, 99) + ' of "' + String(p.name).slice(0, 60) + '" available.'); }
      const price = (p.salePrice != null && p.salePrice < p.price) ? p.salePrice : p.price;
      subtotalFils += Math.round(price * 100) * qty;
      /* "SKU x2 @ 1299.00": the unit price (excl. VAT) at the time of the order,
         so the receipt stays right even if the catalogue price changes later */
      lines.push((p.sku || p.id) + ' x' + qty + ' @ ' + (Math.round(price * 100) / 100).toFixed(2));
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
      lines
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
        sku: x[1],
        name: p ? String(p.name) : x[1],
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

  /* ------------------------------------------------ order notifications */

  function orderText(pi) {
    const m = pi.metadata || {};
    const items = itemLines(m).join('; ');
    const total = ((pi.amount || 0) / 100).toFixed(2) + ' ' + String(pi.currency || '').toUpperCase();
    return [
      'NEW PAID ORDER ' + (m.ref || pi.id),
      'Amount: ' + total + ' (paid by card, incl. VAT ' + (m.vat || '0.00') + ')',
      'Items: ' + (items || '—'),
      'Subtotal ' + (m.subtotal || '—') + ' · Delivery ' + (m.delivery || '—'),
      m.delivery_speed === 'urgent'
        ? 'DELIVERY: URGENT — must arrive ' + (m.delivery_eta || 'within 24 hours')
        : 'Delivery: Normal — arrives ' + (m.delivery_eta || 'within 48–72 hours'),
      '',
      'Customer: ' + (m.name || '—'),
      'Phone / WhatsApp: ' + (m.phone || '—'),
      'Email: ' + (m.email || '—'),
      'Address: ' + (m.address || '—') + ', ' + (m.city || ''),
      'Notes: ' + (m.notes || '—'),
      '',
      'Stripe payment: ' + pi.id
    ].join('\n');
  }

  async function notifyOrder(pi) {
    const text = orderText(pi);
    log.log('\n' + text + '\n');
    const jobs = [];
    if (fetchImpl && env.RESEND_API_KEY && env.NOTIFY_EMAIL) {
      jobs.push(fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: env.NOTIFY_FROM || 'Aziz Computers <onboarding@resend.dev>',
          to: String(env.NOTIFY_EMAIL).split(',').map((s) => s.trim()).filter(Boolean),
          subject: 'New paid order ' + ((pi.metadata && pi.metadata.ref) || pi.id),
          text
        })
      }).then((r) => { if (!r.ok) { throw new Error('Resend answered ' + r.status); } }));
    }
    if (fetchImpl && env.NOTIFY_WEBHOOK_URL) {
      jobs.push(fetchImpl(env.NOTIFY_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, content: text })
      }).then((r) => { if (!r.ok) { throw new Error('Webhook answered ' + r.status); } }));
    }
    if (!jobs.length) { return { configured: 0, ok: 0 }; }
    const results = await Promise.allSettled(jobs);
    results.forEach((r) => { if (r.status === 'rejected') { log.error('Order notification failed:', r.reason && r.reason.message); } });
    return { configured: jobs.length, ok: results.filter((r) => r.status === 'fulfilled').length };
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
        const out = await notifyOrder(event.data.object);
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

      const name = String(c.name || '').trim();
      const phone = String(c.phone || '').trim();
      const email = String(c.email || '').trim();
      const address = String(c.address || '').trim();
      const city = String(c.city || '').trim();
      if (name.length < 2 || phone.replace(/\D/g, '').length < 9 || address.length < 8 || city.length < 2) {
        throw clientError('Please check your delivery details.');
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { throw clientError('That email address does not look right.'); }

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
      if (sameSecret(req.query.client_secret, pi.client_secret)) {
        Object.assign(out, orderDetails(pi));
      }
      res.json(out);
    } catch (err) {
      console.error('verify-payment failed:', err && err.message);
      res.status(502).json({ error: 'Could not confirm the payment.' });
    }
  });

  /* keep server code, dependency files and project notes private */
  app.use((req, res, next) => {
    let p;
    try { p = decodeURIComponent(req.path).toLowerCase(); } catch (e) { return res.status(400).send('Bad request'); }
    if (/^\/(server\.js|package(-lock)?\.json|render\.ya?ml|node_modules|worker|tools|test|readme\.md|changes\.md|cname)(\/|$)/.test(p) ||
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

module.exports = { createApp, readConst, readDelivery };

if (require.main === module) {
  if (!process.env.STRIPE_SECRET_KEY) {
    console.error('STRIPE_SECRET_KEY is not set. Add it in Render -> Environment.');
    process.exit(1);
  }
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    console.warn('STRIPE_WEBHOOK_SECRET is not set: you will NOT be notified of card orders. See README section 7.');
  }
  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const PORT = process.env.PORT || 4242;
  createApp({ stripe }).listen(PORT, () => {
    console.log('Aziz Computers backend running at http://localhost:' + PORT);
  });
}
