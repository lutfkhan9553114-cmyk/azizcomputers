/* Smoke tests for the backend and the catalogue. No network, no real Stripe.
   Run:  npm test   (or  node test/smoke.js) */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createApp, readConst, readDelivery } = require('../server.js');

const root = path.join(__dirname, '..');
let passed = 0;
const quiet = { log() {}, error() {}, warn() {} };
function ok(name, fn) {
  return Promise.resolve().then(fn).then(
    () => { passed++; console.log('  ✓ ' + name); },
    (e) => { console.error('  ✗ ' + name + '\n    ' + (e && e.message)); process.exitCode = 1; }
  );
}

/* a stand-in for the Stripe SDK */
const created = [];
let retrieveMeta = null; // metadata the fake "retrieve" returns (null = a bare payment)
const fakeStripe = {
  paymentIntents: {
    async create(params) { created.push(params); return { id: 'pi_test123', client_secret: 'pi_test123_secret_x', ...params }; },
    async retrieve(id) {
      return {
        id, client_secret: id + '_secret_ok', status: 'succeeded', amount: 12345, currency: 'aed', created: 1790000000,
        metadata: retrieveMeta || { ref: 'AZ-TEST01' }
      };
    }
  },
  webhooks: {
    constructEvent(body, sig, secret) {
      if (sig !== 'good-signature' || secret !== 'whsec_test') { throw new Error('bad signature'); }
      return JSON.parse(body.toString('utf8'));
    }
  }
};

(async () => {
  const config = readConst(fs.readFileSync(path.join(root, 'assets/js/config.js'), 'utf8'), 'storeConfig');
  const products = readConst(fs.readFileSync(path.join(root, 'assets/js/products.js'), 'utf8'), 'products');
  const categories = readConst(fs.readFileSync(path.join(root, 'assets/js/config.js'), 'utf8'), 'categories');
  const brands = readConst(fs.readFileSync(path.join(root, 'assets/js/config.js'), 'utf8'), 'brands');

  console.log('Catalogue');
  await ok('products.js is readable by the server (template strings and all)', () => assert(products.length > 200));
  await ok('no sale price that is >= the normal price', () => {
    const bad = products.filter((p) => p.salePrice != null && p.salePrice >= p.price).map((p) => p.id);
    assert.deepStrictEqual(bad, []);
  });
  await ok('ids, slugs and SKUs are unique', () => {
    ['id', 'slug', 'sku'].forEach((k) => {
      const seen = new Set();
      products.forEach((p) => { assert(!seen.has(p[k]), 'duplicate ' + k + ': ' + p[k]); seen.add(p[k]); });
    });
  });
  await ok('every product has a known category', () => {
    const slugs = new Set(categories.map((c) => c.slug));
    products.forEach((p) => assert(slugs.has(p.category), p.id + ' -> ' + p.category));
  });
  await ok('every product brand is in the brands list', () => {
    const bad = products.filter((p) => brands.indexOf(p.brand) === -1).map((p) => p.id + ':' + p.brand);
    assert.deepStrictEqual(bad, []);
  });
  await ok('no price under AED 50 is on sale in stock (catches test prices)', () => {
    const bad = products.filter((p) => p.stock > 0 && p.price < 50).map((p) => p.id);
    assert.deepStrictEqual(bad, []);
  });
  await ok('local images referenced by products exist', () => {
    products.flatMap((p) => p.images).filter((i) => !/^https?:/.test(i))
      .forEach((i) => assert(fs.existsSync(path.join(root, i)), 'missing ' + i));
  });

  console.log('Pages');
  const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html') && !f.startsWith('__'));
  await ok('every page loads its own CSS/JS with a deploy tag (so a push is never stuck behind a cache)', () => {
    pages.forEach((f) => {
      const html = fs.readFileSync(path.join(root, f), 'utf8').replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
      assert(!/<script[^>]+src="assets\//.test(html), f + ': a plain <script src="assets/..."> skips the tag; add it to loadAssets([...])');
      assert(!/<link[^>]+href="assets\/css\//.test(html), f + ': a plain stylesheet <link> skips the tag; add it to loadAssets([...])');
      assert(html.includes('window.loadAssets'), f + ': the loader script in <head> is missing');
      (html.match(/loadAssets\(\[[^\]]*\]\)/g) || []).forEach((call) => {
        (call.match(/'[^']+'/g) || []).forEach((q) => assert(fs.existsSync(path.join(root, q.slice(1, -1))), f + ': missing ' + q));
      });
    });
  });
  await ok('the loader writes the files in order, tagged with the deploy time', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const loader = html.match(/<script>\s*\/\* Loads this site's own CSS and JS[\s\S]*?<\/script>/)[0].slice(8, -9);
    const written = [];
    const vm = require('vm');
    const page = { document: { lastModified: '12/06/2026 09:58:25', write: (s) => written.push(s) } };
    page.window = page;
    vm.runInNewContext(loader + "\nloadAssets(['assets/js/config.js', 'assets/js/app.js']);", page);
    const v = page.assetV;
    assert(/^[a-z0-9]+$/.test(v), 'tag: ' + v);
    assert.deepStrictEqual(written, [
      '<link rel="stylesheet" href="assets/css/styles.css?v=' + v + '">',
      '<script src="assets/js/config.js?v=' + v + '"></script>',
      '<script src="assets/js/app.js?v=' + v + '"></script>'
    ]);
    page.document.lastModified = '12/07/2026 10:00:00';
    vm.runInNewContext("window.assetV = " + loader.match(/window\.assetV = ([^\n]+);/)[1], page);
    assert.notStrictEqual(page.assetV, v, 'a new deploy must give a new tag');
  });

  console.log('Delivery');
  const D = readDelivery(fs.readFileSync(path.join(root, 'assets/js/delivery.js'), 'utf8'));
  /* UAE time (UTC+4): 12 Dec 2026 is a Saturday */
  const uae = (day, h, m) => Date.UTC(2026, 11, day, h - 4, m || 0);
  /* [Urgent offered?, the day it goes out, same day?] */
  const when = (at) => { const p = D.plan(config, at); return [p.urgent.offered, D.date(p.urgent.day), p.urgent.sameDay]; };
  await ok('fees: Normal 25 / free from 500, Urgent 100 / 50 from 500', () => {
    assert.deepStrictEqual([D.fee(config, 'normal', 499.99), D.fee(config, 'normal', 500), D.fee(config, 'urgent', 499.99), D.fee(config, 'urgent', 500), D.fee(config, 'x', 100)],
      [config.deliveryFee, 0, config.urgentDeliveryFee, config.urgentDeliveryFeeOver, config.deliveryFee]);
    assert.deepStrictEqual([config.deliveryFee, config.freeDeliveryOver, config.urgentDeliveryFee, config.urgentDeliveryFeeOver], [25, 500, 100, 50]);
  });
  await ok('customers are told "within 24 hours" (Urgent) and "within 48–72 hours" (Normal)', () => {
    const p = D.plan(config, uae(14, 10));
    assert.deepStrictEqual([D.promise(config, p, 'urgent'), D.promise(config, p, 'normal')], ['within 24 hours', 'within 48–72 hours']);
  });
  await ok('Saturday: Urgent offered before 1 PM (with a countdown), hidden after it', () => {
    assert.deepStrictEqual(when(uae(12, 12, 59)), [true, 'Saturday 12 Dec', true]);
    assert.strictEqual(D.plan(config, uae(12, 11, 30)).urgent.closesIn, 90);
    assert.strictEqual(when(uae(12, 13, 0))[0], false);
    assert.strictEqual(when(uae(12, 23, 59))[0], false);
  });
  await ok('Sunday (no deliveries): Urgent hidden all day', () => {
    assert.strictEqual(when(uae(13, 0, 5))[0], false);
    assert.strictEqual(when(uae(13, 23, 30))[0], false);
  });
  await ok('Monday: Urgent offered all day, same day before 2 PM; no countdown on weekdays', () => {
    assert.deepStrictEqual(when(uae(14, 0, 5)), [true, 'Monday 14 Dec', true]);
    assert.deepStrictEqual(when(uae(14, 13, 59)), [true, 'Monday 14 Dec', true]);
    assert.deepStrictEqual(when(uae(14, 14, 0)), [true, 'Tuesday 15 Dec', false]);
    assert.strictEqual(D.plan(config, uae(14, 10)).urgent.closesIn, 0);
  });
  await ok('Friday after the cut-off: Urgent offered, goes out on Saturday', () => {
    assert.deepStrictEqual(when(uae(11, 16)), [true, 'Saturday 12 Dec', false]);
  });
  await ok('day count is UAE time, not the server clock (late-night UTC)', () => {
    assert.deepStrictEqual(when(Date.UTC(2026, 11, 13, 21, 0)), [true, 'Monday 14 Dec', true]); // 1 AM Monday in Dubai
    assert.strictEqual(when(Date.UTC(2026, 11, 12, 21, 0))[0], false);                          // 1 AM Sunday
  });
  await ok('when Urgent is hidden is worded from the settings', () => {
    assert.strictEqual(D.urgentOffText(config), 'on Saturday after 1 PM or on Sunday');
  });

  await ok('terms.html states the delivery fees, cut-offs and days from config.js', () => {
    const terms = fs.readFileSync(path.join(root, 'terms.html'), 'utf8').replace(/&ndash;/g, '–');
    const need = [config.deliveryFee, config.freeDeliveryOver, config.urgentDeliveryFee, config.urgentDeliveryFeeOver].map((n) => 'AED ' + n)
      .concat([D.hour(config.urgentCutoffHour)], Object.keys(config.urgentCutoffByDay || {}).map((k) => D.hour(config.urgentCutoffByDay[k])),
        [D.workDaysText(config), 'within ' + config.urgentDeliveryTime, 'within ' + config.normalDeliveryTime]);
    need.forEach((t) => assert(terms.indexOf(t) !== -1, 'terms.html does not mention "' + t + '" — update its Delivery section'));
  });

  console.log('Server');
  let clock = uae(12, 10);   // the server's "now": Saturday 10 AM, Urgent offered
  const notifications = [];
  const fakeFetch = async (url, opts) => { notifications.push({ url, body: JSON.parse(opts.body) }); return { ok: true, status: 200 }; };
  const app = createApp({
    stripe: fakeStripe, rootDir: root, log: quiet, fetch: fakeFetch, now: () => clock,
    env: { STRIPE_WEBHOOK_SECRET: 'whsec_test', NOTIFY_WEBHOOK_URL: 'https://hooks.example/test', NODE_ENV: 'test' }
  });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (p, body, headers) => fetch(base + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: typeof body === 'string' ? body : JSON.stringify(body) });
  const customer = { name: 'Test Customer', phone: '0501234567', email: 'a@b.co', address: 'Building 1, Street 2, Bur Dubai', city: 'Dubai', notes: '' };

  const cheap = products.filter((p) => p.stock > 0).sort((a, b) => a.price - b.price)[0];
  const priceOf = (p) => (p.salePrice != null && p.salePrice < p.price ? p.salePrice : p.price);

  await ok('health check answers', async () => { assert.strictEqual((await fetch(base + '/healthz')).status, 200); });

  await ok('card total = goods + delivery + 5% VAT on top', async () => {
    const r = await post('/api/create-payment-intent', { items: [{ id: cheap.id, qty: 1 }], customer });
    const d = await r.json();
    assert.strictEqual(r.status, 200, JSON.stringify(d));
    const goods = priceOf(cheap);
    const delivery = goods >= config.freeDeliveryOver ? 0 : config.deliveryFee;
    const base = Math.round((goods + delivery) * 100);
    const vat = Math.round(base * config.vatRate);
    assert.strictEqual(d.amount, (base + vat) / 100);
    const last = created[created.length - 1];
    assert.strictEqual(last.amount, base + vat);
    assert.strictEqual(Number(last.metadata.vat), vat / 100);
  });

  await ok('server total matches the browser formula for several carts', async () => {
    const pick = products.filter((p) => p.stock > 0);
    for (const n of [1, 3, 7]) {
      const items = pick.slice(n * 5, n * 5 + 2).map((p) => ({ id: p.id, qty: 2 }));
      const r = await post('/api/create-payment-intent', { items, customer });
      const d = await r.json();
      const sub = items.reduce((s, it) => s + priceOf(products.find((p) => p.id === it.id)) * it.qty, 0);
      const delivery = sub >= config.freeDeliveryOver ? 0 : config.deliveryFee;
      const base = Math.round((sub + delivery) * 100);
      assert.strictEqual(d.amount, (base + Math.round(base * config.vatRate)) / 100);
    }
  });

  await ok('Urgent delivery: the card total includes the Urgent fee, under and over AED 500', async () => {
    const big = products.filter((p) => p.stock > 0 && priceOf(p) >= config.freeDeliveryOver)[0];
    for (const p of [cheap, big]) {
      const r = await post('/api/create-payment-intent', { items: [{ id: p.id, qty: 1 }], customer, delivery: 'urgent' });
      const d = await r.json();
      assert.strictEqual(r.status, 200, JSON.stringify(d));
      const goods = priceOf(p);
      const fee = goods >= config.freeDeliveryOver ? config.urgentDeliveryFeeOver : config.urgentDeliveryFee;
      const base = Math.round((goods + fee) * 100);
      assert.strictEqual(d.amount, (base + Math.round(base * config.vatRate)) / 100, p.id);
      const m = created[created.length - 1].metadata;
      assert.strictEqual(m.delivery, fee.toFixed(2));
      assert.strictEqual(m.delivery_speed, 'urgent');
      assert.strictEqual(m.delivery_eta, 'within 24 hours');
    }
    clock = uae(13, 9);       // Sunday: Urgent is not offered, the server refuses it
    try {
      const no = await post('/api/create-payment-intent', { items: [{ id: cheap.id, qty: 1 }], customer, delivery: 'urgent' });
      assert.strictEqual(no.status, 400);
      assert(/not offered on Saturday after 1 PM or on Sunday/.test((await no.json()).error));
    } finally { clock = uae(12, 10); }
    const r = await post('/api/create-payment-intent', { items: [{ id: cheap.id, qty: 1 }], customer, delivery: 'rocket' });
    assert.strictEqual(r.status, 200);
    const m = created[created.length - 1].metadata;
    assert.deepStrictEqual([m.delivery_speed, m.delivery_eta], ['normal', 'within 48–72 hours']);
  });

  await ok('a long cart keeps every line item (metadata is split, not cut off)', async () => {
    const items = products.filter((p) => p.stock > 0).slice(0, 30).map((p) => ({ id: p.id, qty: 1 }));
    const r = await post('/api/create-payment-intent', { items, customer });
    assert.strictEqual(r.status, 200);
    const m = created[created.length - 1].metadata;
    const joined = Object.keys(m).filter((k) => /^items(_\d+)?$/.test(k)).map((k) => m[k]).join('; ');
    assert.strictEqual(joined.split('; ').length, 30);
    Object.keys(m).forEach((k) => assert(String(m[k]).length <= 500, k + ' too long'));
  });

  await ok('out-of-stock item is refused', async () => {
    const oos = products.find((p) => p.stock <= 0);
    if (!oos) { return; }
    const r = await post('/api/create-payment-intent', { items: [{ id: oos.id, qty: 1 }], customer });
    assert.strictEqual(r.status, 400);
  });
  await ok('unknown product, bad quantity and bad details are refused', async () => {
    assert.strictEqual((await post('/api/create-payment-intent', { items: [{ id: 'nope', qty: 1 }], customer })).status, 400);
    assert.strictEqual((await post('/api/create-payment-intent', { items: [{ id: cheap.id, qty: 0 }], customer })).status, 400);
    assert.strictEqual((await post('/api/create-payment-intent', { items: [{ id: cheap.id, qty: 1 }], customer: { name: 'x' } })).status, 400);
    assert.strictEqual((await post('/api/create-payment-intent', '{not json')).status, 400);
  });

  await ok('verify-payment returns the real payment time', async () => {
    const d = await (await fetch(base + '/api/verify-payment?payment_intent=pi_abc123')).json();
    assert.strictEqual(d.paid, true);
    assert.strictEqual(d.at, 1790000000 * 1000);
    assert.strictEqual((await fetch(base + '/api/verify-payment?payment_intent=bad')).status, 400);
  });

  await ok('each order line records the unit price paid (excl. VAT)', async () => {
    const r = await post('/api/create-payment-intent', { items: [{ id: cheap.id, qty: 2 }], customer });
    assert.strictEqual(r.status, 200);
    const m = created[created.length - 1].metadata;
    assert.strictEqual(m.items, (cheap.sku || cheap.id) + ' x2 @ ' + priceOf(cheap).toFixed(2));
  });

  await ok('verify-payment: order details only with the right client secret', async () => {
    const r = await post('/api/create-payment-intent', { items: [{ id: cheap.id, qty: 2 }], customer });
    assert.strictEqual(r.status, 200);
    retrieveMeta = created[created.length - 1].metadata;
    try {
      const url = base + '/api/verify-payment?payment_intent=pi_abc123';
      for (const q of ['', '&client_secret=', '&client_secret=pi_abc123_secret_WRONG', '&client_secret=pi_other_secret_ok']) {
        const d = await (await fetch(url + q)).json();
        assert.strictEqual(d.paid, true);
        ['details', 'name', 'phone', 'email', 'address', 'items'].forEach((k) => assert(!(k in d), k + ' leaked with "' + q + '"'));
      }
      const d = await (await fetch(url + '&client_secret=pi_abc123_secret_ok')).json();
      assert.strictEqual(d.details, true);
      assert.strictEqual(d.name, customer.name);
      assert.strictEqual(d.speed, 'normal');
      assert.strictEqual(d.eta, 'within 48–72 hours');
      assert.strictEqual(d.city, customer.city);
      assert.strictEqual(d.items.length, 1);
      const it = d.items[0];
      assert.strictEqual(it.name, cheap.name);
      assert.strictEqual(it.slug, cheap.slug);
      assert.strictEqual(it.qty, 2);
      assert.strictEqual(it.unit, priceOf(cheap));
      assert.strictEqual(it.total, Math.round(priceOf(cheap) * 100) * 2 / 100);
      assert.strictEqual(Math.round((d.subtotal + d.delivery + d.vat) * 100), Math.round(Number(retrieveMeta.subtotal) * 100 + Number(retrieveMeta.delivery) * 100 + Number(retrieveMeta.vat) * 100));
    } finally { retrieveMeta = null; }
  });

  await ok('verify-payment: a long cart comes back in order, and old orders without prices still work', async () => {
    const pick = products.filter((p) => p.stock > 0).slice(0, 30);
    const r = await post('/api/create-payment-intent', { items: pick.map((p) => ({ id: p.id, qty: 1 })), customer });
    assert.strictEqual(r.status, 200);
    retrieveMeta = created[created.length - 1].metadata;
    try {
      let d = await (await fetch(base + '/api/verify-payment?payment_intent=pi_abc123&client_secret=pi_abc123_secret_ok')).json();
      assert.deepStrictEqual(d.items.map((i) => i.name), pick.map((p) => p.name));
      retrieveMeta = { ref: 'AZ-OLD001', name: 'Old', city: 'Dubai', items: (pick[0].sku || pick[0].id) + ' x3; UNKNOWN-SKU x1' };
      d = await (await fetch(base + '/api/verify-payment?payment_intent=pi_abc123&client_secret=pi_abc123_secret_ok')).json();
      assert.strictEqual(d.items[0].name, pick[0].name);
      assert.strictEqual(d.items[0].qty, 3);
      assert.strictEqual(d.items[0].unit, null);
      assert.strictEqual(d.items[1].name, 'UNKNOWN-SKU');
      assert.strictEqual(d.subtotal, null);
    } finally { retrieveMeta = null; }
  });

  await ok('webhook: bad signature is rejected', async () => {
    assert.strictEqual((await post('/api/stripe-webhook', '{}', { 'stripe-signature': 'nope' })).status, 400);
  });
  await ok('webhook: paid order sends a notification with the customer details', async () => {
    const event = { id: 'evt_1', type: 'payment_intent.succeeded', data: { object: {
      id: 'pi_x', amount: 52500, currency: 'aed',
      metadata: { ref: 'AZ-ABC123', name: 'Ali', phone: '0501112222', address: 'Tower 1', city: 'Dubai', items: 'SKU1 x2', vat: '25.00', subtotal: '500.00', delivery: '0.00' } } } };
    const r = await post('/api/stripe-webhook', event, { 'stripe-signature': 'good-signature' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(notifications.length, 1);
    assert(/AZ-ABC123/.test(notifications[0].body.text) && /0501112222/.test(notifications[0].body.text) && /525\.00 AED/.test(notifications[0].body.text));
    await post('/api/stripe-webhook', event, { 'stripe-signature': 'good-signature' });
    assert.strictEqual(notifications.length, 1, 'a retried event must not notify twice');
  });
  await ok('webhook: an Urgent order is flagged in the notification', async () => {
    const event = { id: 'evt_2', type: 'payment_intent.succeeded', data: { object: {
      id: 'pi_y', amount: 63000, currency: 'aed',
      metadata: { ref: 'AZ-URG001', name: 'Sara', phone: '0503334444', address: 'Villa 2', city: 'Sharjah', items: 'SKU1 x1', vat: '30.00', subtotal: '500.00', delivery: '50.00',
        delivery_speed: 'urgent', delivery_eta: 'Saturday 12 Dec (same day)' } } } };
    assert.strictEqual((await post('/api/stripe-webhook', event, { 'stripe-signature': 'good-signature' })).status, 200);
    assert(/DELIVERY: URGENT — must arrive Saturday 12 Dec \(same day\)/.test(notifications[1].body.text), notifications[1].body.text);
  });

  await ok('private files are not served', async () => {
    for (const p of ['/server.js', '/package.json', '/package-lock.json', '/README.md', '/.env', '/.git/config', '/test/smoke.js', '/tools/generate-sitemap.js']) {
      assert.strictEqual((await fetch(base + p)).status, 404, p);
    }
  });
  await ok('site pages are served', async () => {
    for (const p of ['/index.html', '/checkout.html', '/privacy.html', '/terms.html', '/returns.html', '/assets/js/products.js']) {
      assert.strictEqual((await fetch(base + p)).status, 200, p);
    }
  });

  server.close();
  const noSecret = createApp({ stripe: fakeStripe, rootDir: root, log: quiet, env: {} });
  const s2 = await new Promise((r) => { const s = noSecret.listen(0, () => r(s)); });
  await ok('webhook without STRIPE_WEBHOOK_SECRET answers 503', async () => {
    const r = await fetch('http://127.0.0.1:' + s2.address().port + '/api/stripe-webhook', { method: 'POST', body: '{}' });
    assert.strictEqual(r.status, 503);
  });
  s2.close();

  console.log('\n' + passed + ' checks passed' + (process.exitCode ? ', some FAILED' : '.'));
})();
