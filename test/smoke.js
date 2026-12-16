/* Smoke tests for the backend and the catalogue. No network, no real Stripe.
   Run:  npm test   (or  node test/smoke.js) */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createApp, readConst, readDelivery, readVariants } = require('../server.js');
const { createOrderStore } = require('../lib/order-store.js');
const { waNumber } = require('../lib/notify.js');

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

/* a stand-in for the Upstash database (the commands the order store uses) */
const fakeUpstash = (opts) => {
  const db = new Map();
  const zset = [];
  const f = async (url, req) => {
    if (String(url).indexOf('upstash') === -1) { return { ok: true, status: 200, json: async () => ({ id: 'x' }), text: async () => '' }; }
    const [cmd, ...a] = JSON.parse(req.body);
    if (opts && opts.down && opts.down.includes(cmd)) { return { ok: false, status: 503, json: async () => ({ error: 'down' }) }; }
    let result = null;
    if (cmd === 'SET') { if (a[2] === 'NX' && db.has(a[0])) { result = null; } else { db.set(a[0], a[1]); result = 'OK'; } }
    if (cmd === 'GET') { result = db.has(a[0]) ? db.get(a[0]) : null; }
    if (cmd === 'MGET') { result = a.map((k) => (db.has(k) ? db.get(k) : null)); }
    if (cmd === 'INCR') { const v = Number(db.get(a[0]) || 0) + 1; db.set(a[0], String(v)); result = v; }
    if (cmd === 'ZADD') { zset.push([a[0], a[1], a[2]]); result = 1; }
    if (cmd === 'ZREVRANGE') { result = zset.slice().sort((x, y) => y[1] - x[1]).map((z) => z[2]).slice(a[1], a[2] + 1); }
    return { ok: true, status: 200, json: async () => ({ result }) };
  };
  f.db = db;
  return f;
};
const UPSTASH = { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io/', UPSTASH_REDIS_REST_TOKEN: 't' };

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
  await ok('no test price is on sale in stock (small accessories from AED 10, everything else from AED 30)', () => {
    const bad = products.filter((p) => p.stock > 0 && p.price < (p.category === 'accessories' ? 10 : 30)).map((p) => p.id);
    assert.deepStrictEqual(bad, []);
  });
  await ok('every photo is one address of its own, and no description shows HTML code', () => {
    products.forEach((p) => {
      p.images.forEach((i) => assert(!/,\s*https?:/.test(i) && i.trim(), p.id + ': several photo addresses in one'));
      assert(!/<\/?(ul|li|p|br|div|span|b|strong)\b/i.test(p.description + p.shortDescription), p.id + ': HTML code in its text');
    });
  });
  await ok('products have a subcategory, and every page is in the sitemap', () => {
    assert.deepStrictEqual(products.filter((p) => /[,|]/.test(p.subcategory || '')).map((p) => p.id), []);
    /* a brand-new category has no types yet; nearly everything else has one */
    const none = products.filter((p) => !p.subcategory);
    assert(none.length <= products.length * 0.05, none.length + ' products have no subcategory, for example ' + none.slice(0, 5).map((p) => p.id).join(', '));
    const map = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
    products.forEach((p) => {
      assert(map.includes('product.html?p=' + encodeURIComponent(p.slug) + '<'), p.id + ' is missing: run node tools/generate-sitemap.js');
      assert(!p.subcategory || map.includes('category=' + p.category + '&amp;sub=' + encodeURIComponent(p.subcategory) + '<'), p.subcategory + ' is missing: run node tools/generate-sitemap.js');
    });
  });
  await ok('local images referenced by products exist', () => {
    products.flatMap((p) => p.images).filter((i) => !/^https?:/.test(i))
      .forEach((i) => assert(fs.existsSync(path.join(root, i)), 'missing ' + i));
  });

  await ok('brands always show; an empty category shows only with showEmpty', () => {
    const run = (cats, brs) => {
      const page = { categories: cats, brands: brs };
      require('vm').runInNewContext(fs.readFileSync(path.join(root, 'assets/js/products.js'), 'utf8'), page);
      return page;
    };
    const page = run([{ slug: 'laptops' }, { slug: 'nothing-here' }, { slug: 'nothing-yet', showEmpty: true }], ['HP', 'A brand with nothing']);
    assert.deepStrictEqual(page.categories.map((c) => c.slug), ['laptops', 'nothing-yet']);
    assert.strictEqual(page.brands.length, 2);
  });
  await ok('Consoles, Smartphones, Cooling Systems, Headsets, Accessories ... are there, and every category has its picture and icon', () => {
    ['consoles', 'smartphones', 'pads', 'printers', 'cooling-systems', 'headsets', 'accessories'].forEach((slug) => {
      const c = categories.find((x) => x.slug === slug);
      assert(c && (c.showEmpty || products.some((p) => p.category === slug)), slug + ' would be hidden');
    });
    const app = fs.readFileSync(path.join(root, 'assets/js/app.js'), 'utf8');
    categories.forEach((x) => {
      if (x.image && !/^https?:/.test(x.image)) { assert(fs.existsSync(path.join(root, x.image)), x.slug + ': missing ' + x.image); }
      if (x.icon) { assert(new RegExp('\\b' + x.icon + ':').test(app), x.slug + ': no icon called ' + x.icon); }
    });
  });
  await ok('every brand logo belongs to a brand in the list, and its file exists', () => {
    const src = fs.readFileSync(path.join(root, 'assets/js/config.js'), 'utf8');
    [readConst(src, 'brandLogos'), readConst(src, 'brandLogosDark')].forEach((logos) => {
      Object.keys(logos).forEach((b) => {
        assert(brands.includes(b), b + ' is not in the brands list');
        assert(/^https?:/.test(logos[b]) || fs.existsSync(path.join(root, logos[b])), b + ': missing ' + logos[b]);
      });
    });
    assert.strictEqual(new Set(brands.map((b) => b.toLowerCase())).size, brands.length, 'a brand is listed twice');
  });

  console.log('Versions of one product (group, groupName, options in products.js)');
  const Variants = readVariants(fs.readFileSync(path.join(root, 'assets/js/variants.js'), 'utf8'));
  const families = Variants.families(products);
  await ok('every version has all three lines, the same brand, category and choices as the others, and none is there twice', () => {
    products.forEach((p) => {
      const n = [p.group, p.groupName, p.options].filter((x) => x !== undefined).length;
      assert(n === 0 || n === 3, p.id + ': group, groupName and options go together');
      if (n) { assert(/^[a-z0-9-]+$/.test(p.group) && Object.keys(p.options).length && Object.values(p.options).every((v) => typeof v === 'string' && v.trim()), p.id + ': odd group or options'); }
    });
    Object.keys(families).forEach((g) => {
      const list = families[g], a = list[0];
      list.forEach((p) => {
        assert(p.groupName === a.groupName && p.brand === a.brand && p.category === a.category, g + ': ' + p.id + ' does not belong');
        assert.deepStrictEqual(Object.keys(p.options).sort(), Object.keys(a.options).sort(), g + ': ' + p.id + ' has other choices');
      });
      assert.strictEqual(new Set(list.map((p) => Variants.label(p))).size, list.length, g + ': two versions cannot be told apart');
    });
  });
  await ok('every version can be reached by choosing, and choosing keeps as much as possible', () => {
    Object.values(families).forEach((list) => {
      Variants.rows(list).forEach((r) => r.values.forEach((v) => {
        const got = Variants.choose(list, list[0], r.name, v);
        assert(got && got.product.options[r.name] === v, list[0].group + ': ' + r.name + ' ' + v);
      }));
      list.forEach((p) => {                                   // change one choice after another until it is this one
        let at = list[0];
        for (let i = 0; i < 4 && at !== p; i++) { Object.keys(p.options).forEach((k) => { if (at.options[k] !== p.options[k]) { at = Variants.choose(list, at, k, p.options[k]).product; } }); }
        assert.strictEqual(at.id, p.id, 'cannot reach ' + p.id);
      });
    });
  });
  await ok('names, order of sizes, card words and the version a card starts from', () => {
    const v = (storage, colour, price, stock) => ({ id: storage + colour, name: 'x', group: 'g', groupName: 'Phone 1', options: { Storage: storage, Colour: colour }, price, stock: stock === undefined ? 5 : stock });
    const list = [v('1TB', 'Silver', 300), v('256GB', 'Burgundy', 100, 0), v('512GB', 'Burgundy', 200), v('512GB', 'Silver', 210)];
    assert.strictEqual(Variants.fullName(list[2]), 'Phone 1 — 512GB, Burgundy');
    assert.strictEqual(Variants.fullName({ name: 'Plain' }), 'Plain');
    assert.strictEqual(Variants.label({ group: 'l', groupName: 'L', options: { RAM: '16GB', SSD: '512GB (8-core GPU)' } }), '16GB RAM, 512GB SSD (8-core GPU)');
    assert.deepStrictEqual([...Variants.rows(list)[0].values], ['256GB', '512GB', '1TB']);
    assert.deepStrictEqual([...Variants.summary(list)], ['256GB – 1TB', 'Silver or Burgundy']);
    assert.strictEqual(Variants.lead(list).id, '512GBBurgundy', 'the cheapest one in stock');
    const got = Variants.choose(list, list[0], 'Colour', 'Burgundy');
    assert.deepStrictEqual([got.product.id, got.same], ['512GBBurgundy', false], 'the closest one, in stock first');
  });
  await ok('the shop shows 24 products at a time with "Show more", and the types of a category', () => {
    const page = fs.readFileSync(path.join(root, 'shop.html'), 'utf8');
    const js = fs.readFileSync(path.join(root, 'assets/js/pages.js'), 'utf8');
    ['shop-types', 'shop-more', 'shop-grid', 'pagination'].forEach((id) => assert(page.includes('id="' + id + '"'), 'shop.html has no #' + id));
    assert(/perPage: 24\b/.test(js), 'products per page');
    assert(/var MORE = 24;/.test(fs.readFileSync(path.join(root, 'assets/js/gaming.js'), 'utf8')), 'gaming page');
  });
  await ok('every page of the shop loads variants.js before app.js', () => {
    fs.readdirSync(root).filter((f) => f.endsWith('.html')).forEach((f) => {
      const html = fs.readFileSync(path.join(root, f), 'utf8');
      if (!html.includes("'assets/js/app.js'")) { return; }
      assert(html.indexOf("'assets/js/variants.js'") !== -1 && html.indexOf("'assets/js/variants.js'") < html.indexOf("'assets/js/app.js'"), f);
    });
  });

  console.log('Gaming page');
  const Gaming = require('vm').runInNewContext(fs.readFileSync(path.join(root, 'assets/js/gaming.js'), 'utf8') + ';Gaming');
  const gaming = products.filter((p) => p.gaming);
  const pays = (p) => (p.salePrice != null && p.salePrice < p.price ? p.salePrice : p.price);
  await ok('gaming is either "gaming: true" or left out, and the page has products', () => {
    const odd = products.filter((p) => p.gaming !== undefined && p.gaming !== true).map((p) => p.id);
    assert.deepStrictEqual(odd, []);
    assert(gaming.length > 0, 'no product has gaming: true, so gaming.html would be empty');
  });
  await ok('graphics chips are read from names and specifications', () => {
    const name = (n, specifications) => { const c = Gaming.chip({ name: n, specifications }); return c && c.name; };
    assert.strictEqual(name('Gigabyte GeForce RTX 5070 Ti Gaming OC 16G'), 'RTX 5070 Ti');
    assert.strictEqual(name('ASUS RTX4070TiSUPER'), 'RTX 4070 Ti Super');
    assert.strictEqual(name('Sapphire Radeon RX 9070 XT 16GB'), 'RX 9070 XT');
    assert.strictEqual(name('HP Victus 15', { Graphics: 'NVIDIA®GeForce®RTX 4050 6GB' }), 'RTX 4050');
    assert.strictEqual(name('PNY RTX A400 4GB'), null);
    assert.strictEqual(name('Logitech keyboard'), null);
    const power = (n) => Gaming.chip({ name: n }).power;
    ['RTX 3050', 'RTX 4060', 'RTX 5060 Ti', 'RTX 5070', 'RTX 5070 Ti', 'RTX 5080', 'RTX 5090'].reduce((a, b) => {
      assert(power(a) < power(b), a + ' should be weaker than ' + b);
      return b;
    });
  });
  await ok('the budget slider never suggests something over budget or out of stock', () => {
    ['laptops', 'graphics-cards'].forEach((cat) => {
      const tubes = Gaming.rack(gaming.filter((p) => p.category === cat), pays);
      assert(tubes.length > 1, cat + ': fewer than two chips in stock');
      assert.strictEqual(Gaming.budgetAt(tubes, tubes.length - 1), Infinity);
      let power = 0;
      for (let pos = 0; pos <= tubes.length - 1; pos += 0.25) {
        const budget = Gaming.budgetAt(tubes, pos), best = Gaming.pick(tubes, budget, pays);
        assert(best, cat + ': nothing for AED ' + budget);
        assert(pays(best.product) <= budget && best.product.stock > 0, cat + ': ' + best.product.id + ' for AED ' + budget);
        assert(best.tube.power >= power, cat + ': a bigger budget gave a weaker chip');
        power = best.tube.power;
      }
    });
  });
  await ok('the Gaming page is linked in the menu, the phone menu, the footer and the sitemap', () => {
    const app = fs.readFileSync(path.join(root, 'assets/js/app.js'), 'utf8');
    assert(app.split('gaming.html').length - 1 >= 3, 'a link to gaming.html is missing in app.js');
    assert(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').includes('/gaming.html'), 'run npm run sitemap');
  });

  console.log('Showroom (laptop wall and 3D showcase on the homepage)');
  const wall = products.filter((p) => p.shelf);
  await ok('only laptops are ticked for the wall, at most 3 in stock per brand', () => {
    const notLaptops = wall.filter((p) => p.category !== 'laptops').map((p) => p.id);
    assert.deepStrictEqual(notLaptops, [], 'shelf: true on a product that is not a laptop');
    const perBrand = {};
    wall.filter((p) => p.stock !== 0).forEach((p) => { perBrand[p.brand] = (perBrand[p.brand] || 0) + 1; });
    const over = Object.keys(perBrand).filter((b) => perBrand[b] > 3).map((b) => b + ': ' + perBrand[b]);
    assert.deepStrictEqual(over, [], 'a brand column holds 3 laptops; untick the extra ones');
  });
  /* a saved cut-out (npm run shelf-photos) is sharper, but no longer needed: the wall cuts the photo out itself */
  await ok('every wall laptop has a cut-out or a photo to cut out', () => {
    const missing = wall.filter((p) => !fs.existsSync(path.join(root, 'assets/images/shelf', p.id + '.webp')) && !(p.images || [])[0]).map((p) => p.id);
    assert.deepStrictEqual(missing, []);
  });
  await ok('the 3D showcase laptop is in the catalogue and is a laptop', () => {
    const id = config.showroom && config.showroom.showcase;
    const p = products.find((x) => x.id === id);
    assert(p, 'storeConfig.showroom.showcase = ' + id + ' is not a product id');
    assert.strictEqual(p.category, 'laptops');
  });
  await ok('three.js is kept in the site and the 3D file imports only that copy', () => {
    const src = fs.readFileSync(path.join(root, 'assets/js/showroom-3d.js'), 'utf8');
    const froms = (src.match(/from\s+'([^']+)'/g) || []).map((m) => m.replace(/^from\s+'|'$/g, ''));
    assert(froms.length > 0, 'no import found');
    froms.forEach((f) => {
      assert(f.startsWith('.'), 'bare import "' + f + '" needs a build step this site does not have');
      assert(fs.existsSync(path.join(root, 'assets/js', f)), 'missing ' + f);
    });
    assert(fs.existsSync(path.join(root, 'assets/vendor/three/LICENSE')), 'three.js licence file is missing');
  });
  await ok('every three.js part the 3D file uses is in the trimmed three.js copy', () => {
    const src = fs.readFileSync(path.join(root, 'assets/js/showroom-3d.js'), 'utf8');
    const lib = fs.readFileSync(path.join(root, 'assets/vendor/three/three-r187.min.js'), 'utf8');
    const tail = lib.slice(lib.lastIndexOf('export{'));
    const have = new Set((tail.match(/ as ([A-Za-z0-9_]+)/g) || []).map((m) => m.slice(4)));
    const used = new Set((src.match(/THREE\.([A-Za-z0-9_]+)/g) || []).map((m) => m.slice(6)));
    (src.match(/const \{([^}]+)\} = THREE/) || ['', ''])[1].split(',').map((s) => s.trim()).filter(Boolean).forEach((n) => used.add(n));
    const missing = [...used].filter((n) => !have.has(n));
    assert.deepStrictEqual(missing, [], 'rebuild assets/vendor/three (see its README)');
  });
  await ok('the homepage loads the showroom files', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const calls = (html.match(/loadAssets\(\[[^\]]*\]\)/g) || []).join(' ');
    ['assets/css/showroom.css', 'assets/js/showroom.js'].forEach((f) => assert(calls.includes("'" + f + "'"), f));
  });
  await ok('the wall also moves with sideways scrolling, and leaves up-and-down swipes to the page', () => {
    const js = fs.readFileSync(path.join(root, 'assets/js/showroom.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'assets/css/showroom.css'), 'utf8');
    assert(/pin\.addEventListener\('wheel'[\s\S]*?\{ passive: false \}\)/.test(js), 'without passive: false a sideways trackpad swipe goes back a page');
    assert(/\.sr-pin\{[^}]*touch-action:\s*pan-y/.test(css), 'without touch-action: pan-y the browser keeps sideways swipes to itself');
  });
  await ok('product names hang at the front edge of the shelves, not hidden behind it', () => {
    const js = fs.readFileSync(path.join(root, 'assets/js/showroom.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'assets/css/showroom.css'), 'utf8');
    assert(/\n\.sr-name\{[^}]*transform:\s*translateZ\(var\(--sr-depth\)\)/.test(css), '.sr-name');
    const seen = (css.match(/perspective:(\d+)px/) || [])[1];
    assert(js.includes('(' + seen + ' - depth / 2)'), 'showroom.js turn() must use the same perspective as .sr-pin (' + seen + ')');
    ['sr-top', 'sr-under', 'sr-front', 'sr-end-l', 'sr-end-r'].forEach((f) => assert(js.includes(f) && css.includes('.' + f + '{'), 'a shelf has no ' + f));
  });
  /* a test photo: white, with a dark laptop-like box that has a white key inside it */
  const photo = (w, h, paint) => {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) { const c = paint(x, y); const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = c; px[i + 3] = 255; }
    }
    return px;
  };
  await ok('a wall laptop without a cut-out gets its white background removed', () => {
    const { cut } = require('../assets/js/cutout.js');
    const inBox = (x, y) => x >= 50 && x < 150 && y >= 45 && y < 105;
    const inKey = (x, y) => x >= 90 && x < 110 && y >= 70 && y < 80;
    const out = cut(photo(200, 150, (x, y) => (inKey(x, y) ? 255 : inBox(x, y) ? 30 : (x * 7 + y * 3) % 3 + 252)), 200, 150);
    assert(out, 'no cut-out made');
    assert.deepStrictEqual([out.w, out.h], [104, 64], 'cropped to the laptop with a 1% margin');
    const a = (x, y) => out.rgba[(y * out.w + x) * 4 + 3];
    assert.strictEqual(a(10, 10), 255, 'the laptop itself stays solid');
    assert.strictEqual(a(52, 32), 255, 'white inside the laptop (a key) is kept');
    assert.strictEqual(a(0, 0), 0, 'the background around it is see-through');
  });
  await ok('a photo without a white background is left alone', () => {
    const { cut } = require('../assets/js/cutout.js');
    assert.strictEqual(cut(photo(30, 20, () => 120), 30, 20), null);
  });
  await ok('the homepage hides the old header but keeps its menu drawer', () => {
    const css = fs.readFileSync(path.join(root, 'assets/css/showroom.css'), 'utf8');
    const hides = (part) => new RegExp('\\.showroom\\s*~\\s*#site-header\\s*>\\s*\\.' + part + '[^{]*\\{[^}]*display:\\s*none').test(css);
    assert(hides('topbar'), 'the delivery strip still shows on the homepage');
    assert(hides('header'), 'the big header still shows on the homepage');
    assert(!hides('mobile-nav'), 'the menu drawer must stay: the glass bar menu button opens it');
  });

  console.log('Header (pointer light on every page but the homepage)');
  await ok('every page header gets the light layers and coloured buttons', () => {
    const app = fs.readFileSync(path.join(root, 'assets/js/app.js'), 'utf8');
    ['hdr-fx', 'hdr-idle', 'hdr-glow', 'hdr-line', 'ib-saved', 'ib-cart', 'ib-menu', 'wireHeaderLight'].forEach((s) => assert(app.includes(s), 'app.js has no ' + s));
  });
  await ok('the menu drawer has round icons, category tiles and brand logos', () => {
    const app = fs.readFileSync(path.join(root, 'assets/js/app.js'), 'utf8');
    ['mn-link', 'mn-ico', 'mn-cat', 'mn-brand', 'mn-theme'].forEach((s) => assert(app.includes(s), 'app.js has no ' + s));
  });
  await ok('the shop filters show category icons and brand logos', () => {
    const js = fs.readFileSync(path.join(root, 'assets/js/pages.js'), 'utf8');
    ['fo-ico', 'is-brands', 'is-switch', 'filter-on', 'brandLogos'].forEach((s) => assert(js.includes(s), 'pages.js has no ' + s));
  });
  await ok("the header's and the menu's moving effects stop for visitors who turn motion off", () => {
    const css = fs.readFileSync(path.join(root, 'assets/css/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = (text) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({ sels: r[1].split(',').map((s) => s.trim()), body: r[2] }));
    const reduce = [];
    const head = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/g;
    let m;
    while ((m = head.exec(css))) {
      let depth = 1, i = head.lastIndex;
      while (depth && i < css.length) { if (css[i] === '{') { depth++; } else if (css[i] === '}') { depth--; } i++; }
      reduce.push(...rules(css.slice(head.lastIndex, i - 1)));
    }
    const outside = css.replace(/@(media|keyframes)[^{]*\{(?:[^{}]*\{[^}]*\})*[^{}]*\}/g, '');
    const moving = rules(outside).filter((r) => /animation[^;]*\b(hdr|mn)[A-Z][A-Za-z]*/.test(r.body)).flatMap((r) => r.sels);
    assert(moving.length >= 3, 'expected the idle light, the shimmer and the delivery text to move');
    moving.forEach((s) => assert(reduce.some((r) => r.sels.includes(s) && /animation:\s*none/.test(r.body)), s + ' keeps moving for visitors who turn motion off'));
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
      '<link rel="stylesheet" href="assets/css/showroom.css?v=' + v + '">',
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
  /* every alert the server sends (email, WhatsApp, Slack) lands here */
  const notifications = [];
  const fakeFetch = async (url, opts) => {
    notifications.push({ url, body: opts && opts.body ? JSON.parse(opts.body) : null });
    return { ok: true, status: 200, json: async () => ({ id: 'x' }), text: async () => 'Message queued' };
  };
  const HOOK = 'https://hooks.example/test';
  const hooks = (ref) => notifications.filter((n) => n.url === HOOK && n.body.text.indexOf(ref) !== -1);
  const whatsapps = (ref) => notifications.filter((n) => n.url.indexOf('api.callmebot.com') !== -1 && decodeURIComponent(n.url).indexOf(ref) !== -1);
  const emails = (ref) => notifications.filter((n) => n.url === 'https://api.resend.com/emails' && n.body.subject.indexOf(ref) !== -1);
  const settle = () => new Promise((r) => setTimeout(r, 60));   // alerts go out just after the answer
  const ADMIN = 'desk-key-12345';
  const app = createApp({
    stripe: fakeStripe, rootDir: root, log: quiet, fetch: fakeFetch, now: () => clock,
    env: {
      STRIPE_WEBHOOK_SECRET: 'whsec_test', NOTIFY_WEBHOOK_URL: HOOK, NODE_ENV: 'test',
      RESEND_API_KEY: 're_test', NOTIFY_EMAIL: 'shop@example.com', NOTIFY_FROM: 'Aziz Computers <orders@azizcomputers.com>',
      CALLMEBOT_PHONE: '+971 50 000 0000', CALLMEBOT_APIKEY: '123456', ADMIN_KEY: ADMIN
    }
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
      assert.deepStrictEqual(d.items.map((i) => i.name), pick.map((p) => Variants.fullName(p)));
      retrieveMeta = { ref: 'AZ-OLD001', name: 'Old', city: 'Dubai', items: (pick[0].sku || pick[0].id) + ' x3; UNKNOWN-SKU x1' };
      d = await (await fetch(base + '/api/verify-payment?payment_intent=pi_abc123&client_secret=pi_abc123_secret_ok')).json();
      assert.strictEqual(d.items[0].name, Variants.fullName(pick[0]));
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
    assert.strictEqual(hooks('AZ-ABC123').length, 1);
    const text = hooks('AZ-ABC123')[0].body.text;
    assert(/0501112222/.test(text) && /525\.00 AED/.test(text) && /NEW PAID ORDER/.test(text), text);
    assert.strictEqual(whatsapps('AZ-ABC123').length, 1, 'WhatsApp alert');
    await post('/api/stripe-webhook', event, { 'stripe-signature': 'good-signature' });
    await post('/api/stripe-webhook', Object.assign({}, event, { id: 'evt_1b' }), { 'stripe-signature': 'good-signature' });
    assert.strictEqual(hooks('AZ-ABC123').length, 1, 'a retried event must not notify twice');
  });
  await ok('webhook: an Urgent order is flagged in the notification', async () => {
    const event = { id: 'evt_2', type: 'payment_intent.succeeded', data: { object: {
      id: 'pi_y', amount: 63000, currency: 'aed',
      metadata: { ref: 'AZ-URG001', name: 'Sara', phone: '0503334444', address: 'Villa 2', city: 'Sharjah', items: 'SKU1 x1', vat: '30.00', subtotal: '500.00', delivery: '50.00',
        delivery_speed: 'urgent', delivery_eta: 'Saturday 12 Dec (same day)' } } } };
    assert.strictEqual((await post('/api/stripe-webhook', event, { 'stripe-signature': 'good-signature' })).status, 200);
    const text = hooks('AZ-URG001')[0].body.text;
    assert(/DELIVERY: URGENT — must arrive Saturday 12 Dec \(same day\)/.test(text), text);
    assert(/URGENT/.test(decodeURIComponent(whatsapps('AZ-URG001')[0].url)));
    assert(/^⚡ URGENT/.test(emails('AZ-URG001')[0].body.subject));
  });

  console.log('Orders and alerts');
  /* each test order from its own address, so the 8-per-10-minutes limit
     (tested below) does not get in the way */
  let ip = 10;
  const order = (body) => fetch(base + '/api/order', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Forwarded-For': '10.0.0.' + (ip++) }, body: JSON.stringify(body) });
  const desk = (p, opts) => fetch(base + p, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + ADMIN, 'Content-Type': 'application/json' }, opts && opts.headers) }));
  const cash = { ref: 'AZ-CASH01', items: [{ id: cheap.id, qty: 2 }], customer: Object.assign({}, customer, { email: 'cash@example.com' }), payment: 'cod', delivery: 'normal' };

  await ok('cash order: priced by the server, saved, and the shop is alerted by email, WhatsApp and Slack', async () => {
    const r = await order(Object.assign({}, cash, { items: [{ id: cheap.id, qty: 2, price: 1 }] }));   // a price from the browser is ignored
    const d = await r.json();
    assert.strictEqual(r.status, 200, JSON.stringify(d));
    assert.deepStrictEqual([d.ok, d.ref, d.duplicate], [true, 'AZ-CASH01', false]);
    const goods = Math.round(priceOf(cheap) * 100) * 2;
    const delivery = goods >= config.freeDeliveryOver * 100 ? 0 : config.deliveryFee * 100;
    assert.strictEqual(d.total, (goods + delivery + Math.round((goods + delivery) * config.vatRate)) / 100);
    await settle();
    assert.strictEqual(hooks('AZ-CASH01').length, 1);
    assert(/NEW ORDER AZ-CASH01 — CASH ON DELIVERY \(not paid yet\)/.test(hooks('AZ-CASH01')[0].body.text));
    const wa = decodeURIComponent(whatsapps('AZ-CASH01')[0].url);
    assert(/phone=\+971500000000/.test(wa) && /apikey=123456/.test(wa) && wa.indexOf(cheap.name.slice(0, 40)) !== -1, wa);
    const mails = emails('AZ-CASH01');
    const shop = mails.find((m) => m.body.to[0] === 'shop@example.com');
    const cust = mails.find((m) => m.body.to[0] === 'cash@example.com');
    assert(shop && cust, 'one email to the shop and one to the customer');
    assert.strictEqual(shop.body.reply_to, 'cash@example.com', 'the shop can reply straight to the customer');
    assert.strictEqual(cust.body.reply_to, config.email);
    assert.strictEqual(cust.body.from, 'Aziz Computers <orders@azizcomputers.com>');
    assert(cust.body.html.indexOf('AZ-CASH01') !== -1 && cust.body.html.indexOf('Pay the driver in cash') !== -1);
    assert(cust.body.html.indexOf('<script') === -1);
  });
  await ok('the same order sent twice (a retry) is saved and announced once', async () => {
    const d = await (await order(cash)).json();
    assert.deepStrictEqual([d.ref, d.duplicate], ['AZ-CASH01', true]);
    await settle();
    assert.strictEqual(hooks('AZ-CASH01').length, 1);
  });
  await ok('a reference already used by another customer gets a new one', async () => {
    const d = await (await order(Object.assign({}, cash, { customer: Object.assign({}, cash.customer, { phone: '0559998877' }) }))).json();
    assert(/^AZ-[A-Z0-9]{6}$/.test(d.ref) && d.ref !== 'AZ-CASH01', d.ref);
  });
  await ok('card, unknown or switched-off payment methods, bad details and empty carts are refused', async () => {
    for (const payment of ['card', 'tabby', 'bitcoin', '']) {
      assert.strictEqual((await order(Object.assign({}, cash, { ref: 'AZ-BAD001', payment }))).status, 400, payment);
    }
    assert.strictEqual((await order(Object.assign({}, cash, { ref: 'AZ-BAD002', customer: { name: 'x' } }))).status, 400);
    assert.strictEqual((await order(Object.assign({}, cash, { ref: 'AZ-BAD003', items: [] }))).status, 400);
    assert.strictEqual((await order(Object.assign({}, cash, { ref: 'AZ-BAD004', items: [{ id: 'nope', qty: 1 }] }))).status, 400);
    assert.strictEqual((await fetch(base + '/api/order', { method: 'POST', headers: { 'Content-Type': 'text/plain', 'X-Forwarded-For': '10.0.1.1' }, body: '{nope' })).status, 400);
  });
  await ok('one address can send at most 8 orders in 10 minutes', async () => {
    const codes = [];
    for (let i = 0; i < 9; i++) {
      codes.push((await fetch(base + '/api/order', { method: 'POST', headers: { 'Content-Type': 'text/plain', 'X-Forwarded-For': '10.0.2.1' }, body: '{}' })).status);
    }
    assert.deepStrictEqual(codes, Array(8).fill(400).concat([429]));
  });
  await ok('an out-of-stock item is still recorded, with a warning for the shop', async () => {
    const oos = products.find((p) => p.stock <= 0);
    if (!oos) { return; }
    const d = await (await order(Object.assign({}, cash, { ref: 'AZ-OOS001', payment: 'transfer', items: [{ id: oos.id, qty: 1 }] }))).json();
    assert.strictEqual(d.ref, 'AZ-OOS001');
    await settle();
    assert(/CHECK: .*out of stock/.test(hooks('AZ-OOS001')[0].body.text));
  });
  await ok('a card payment reaching the receipt page is recorded even without the webhook', async () => {
    retrieveMeta = { ref: 'AZ-CARD77', name: 'Mona', phone: '0507770000', email: 'mona@example.com', address: 'Marina Tower 5', city: 'Dubai', items: (cheap.sku || cheap.id) + ' x1 @ ' + priceOf(cheap).toFixed(2) };
    try {
      await fetch(base + '/api/verify-payment?payment_intent=pi_card77');
      await settle();
      await fetch(base + '/api/verify-payment?payment_intent=pi_card77');
      await settle();
    } finally { retrieveMeta = null; }
    assert.strictEqual(hooks('AZ-CARD77').length, 1);
    const cust = emails('AZ-CARD77').find((m) => m.body.to[0] === 'mona@example.com');
    assert(cust && /^Payment received/.test(cust.body.subject), 'customer receipt email');
  });

  await ok('orders desk: needs the right key', async () => {
    assert.strictEqual((await fetch(base + '/api/admin/orders')).status, 401);
    assert.strictEqual((await fetch(base + '/api/admin/orders', { headers: { Authorization: 'Bearer wrong-key-1234' } })).status, 401);
    const r = await desk('/api/admin/orders');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  });
  await ok('orders desk: lists every order newest first, with the alert channels', async () => {
    const d = await (await desk('/api/admin/orders')).json();
    const refs = d.orders.map((o) => o.ref);
    ['AZ-CASH01', 'AZ-CARD77', 'AZ-ABC123', 'AZ-URG001'].forEach((r) => assert(refs.indexOf(r) !== -1, r + ' missing'));
    const cashOrder = d.orders.find((o) => o.ref === 'AZ-CASH01');
    assert.deepStrictEqual([cashOrder.status, cashOrder.payment.id, cashOrder.payment.paid, cashOrder.notified], ['new', 'cod', false, true]);
    assert.strictEqual(cashOrder.items[0].name, cheap.name);
    assert.strictEqual(d.orders.find((o) => o.ref === 'AZ-CARD77').payment.paid, true);
    assert.deepStrictEqual(d.channels, { email: true, whatsapp: true, webhook: true, customer: true });
    assert.strictEqual(d.storage.saved, false);
    const same = await (await desk('/api/admin/orders?v=' + encodeURIComponent(d.version))).json();
    assert.deepStrictEqual(same, { same: true, version: d.version });
  });
  await ok('orders desk: status changes are kept with their time', async () => {
    const before = (await (await desk('/api/admin/orders')).json()).version;
    const r = await desk('/api/admin/orders/AZ-CASH01', { method: 'POST', body: JSON.stringify({ status: 'confirmed' }) });
    const d = await r.json();
    assert.strictEqual(r.status, 200);
    assert.strictEqual(d.order.status, 'confirmed');
    assert.deepStrictEqual(d.order.history.map((h) => h.status), ['new', 'confirmed']);
    assert.notStrictEqual(d.version, before, 'the desk sees the change');
    assert.strictEqual((await desk('/api/admin/orders/AZ-CASH01', { method: 'POST', body: JSON.stringify({ status: 'lost' }) })).status, 400);
    assert.strictEqual((await desk('/api/admin/orders/AZ-NONE00', { method: 'POST', body: JSON.stringify({ status: 'confirmed' }) })).status, 404);
  });
  await ok('orders desk: "send a test alert" goes through every channel and saves nothing', async () => {
    const before = (await (await desk('/api/admin/orders')).json()).orders.length;
    const d = await (await desk('/api/admin/test-alert', { method: 'POST', body: '{}' })).json();
    assert.deepStrictEqual(d.results, { email: 'sent', whatsapp: 'sent', webhook: 'sent', customer: 'sent' });
    const sample = emails('Test order').length ? null : notifications.filter((n) => n.url === 'https://api.resend.com/emails').slice(-1)[0];
    assert(sample && sample.body.to[0] === 'shop@example.com', 'the customer email of the test goes to the shop');
    assert.strictEqual((await (await desk('/api/admin/orders')).json()).orders.length, before);
  });
  await ok('WhatsApp numbers are written the way WhatsApp wants them', () => {
    assert.deepStrictEqual(['0501234567', '+971 50 123 4567', '00971501234567', '501234567'].map(waNumber), Array(4).fill('971501234567'));
  });

  console.log('Tracking page, couriers and reviews');
  const track = (body, from) => fetch(base + '/api/track', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Forwarded-For': from || '10.0.3.1' }, body: JSON.stringify(body) });
  const review = (body) => fetch(base + '/api/review', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Forwarded-For': '10.0.4.1' }, body: JSON.stringify(body) });
  const trk = { ref: 'AZ-TRK001', items: [{ id: cheap.id, qty: 1 }], customer: Object.assign({}, customer, { name: 'Sara Khan', phone: '050 765 4321', email: 'trk@example.com' }), payment: 'cod', delivery: 'normal' };
  let trkKey = '';
  const toCustomer = (ref) => emails(ref).filter((m) => m.body.to[0] === 'trk@example.com');

  await ok('a new order gets a private tracking link; it shows the order without phone, email or street', async () => {
    const d = await (await order(trk)).json();
    assert.strictEqual(d.ref, 'AZ-TRK001');
    assert(/^[0-9a-f]{20}$/.test(d.track), 'key: ' + d.track);
    trkKey = d.track;
    const r = await track({ ref: 'AZ-TRK001', key: trkKey });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers.get('cache-control'), 'no-store');
    const raw = await r.text();
    const o = JSON.parse(raw).order;
    assert.deepStrictEqual([o.ref, o.status, o.first, o.city, o.courier, o.items[0].id], ['AZ-TRK001', 'new', 'Sara', 'Dubai', null, cheap.id]);
    ['765 4321', '7654321', 'trk@example.com', 'Building 1', 'Khan'].forEach((s) => assert(raw.indexOf(s) === -1, 'leaks ' + s));
    await settle();
    const placed = toCustomer('AZ-TRK001')[0];
    assert(placed && placed.body.html.indexOf('track.html?o=AZ-TRK001') !== -1, 'the confirmation email links to the tracking page');
    const bad = await track({ ref: 'AZ-TRK001', key: 'f'.repeat(20) });
    assert.strictEqual(bad.status, 404);
    assert.strictEqual((await bad.json()).link, true);
  });
  await ok('lookup by order number + last 4 phone digits; 8 wrong tries lock it for an hour, the link still works', async () => {
    assert.strictEqual((await track({ ref: 'trk001', phone: '4321' }, '10.0.3.2')).status, 200, 'typed without AZ- and in lower case');
    assert.strictEqual((await track({ ref: 'AZ-TRK001', phone: '12' }, '10.0.3.2')).status, 400);
    assert.strictEqual((await track({ ref: 'x1', phone: '4321' }, '10.0.3.2')).status, 400);
    assert.strictEqual((await track({ ref: 'AZ-NONE99', phone: '4321' }, '10.0.3.2')).status, 404);
    const codes = [];
    for (let i = 0; i < 8; i++) { codes.push((await track({ ref: 'AZ-TRK001', phone: '000' + i }, '10.0.3.3')).status); }
    assert.deepStrictEqual(codes, Array(8).fill(404));
    assert.strictEqual((await track({ ref: 'AZ-TRK001', phone: '4321' }, '10.0.3.4')).status, 429, 'locked, even with the right digits');
    assert.strictEqual((await track({ ref: 'AZ-TRK001', key: trkKey }, '10.0.3.4')).status, 200);
    const was = clock;
    clock += 3600 * 1000 + 1;
    try { assert.strictEqual((await track({ ref: 'AZ-TRK001', phone: '4321' }, '10.0.3.4')).status, 200, 'open again after an hour'); }
    finally { clock = was; }
  });
  await ok('sending out: the courier is checked, shown on the tracking page and emailed to the customer once', async () => {
    const send = (body) => desk('/api/admin/orders/AZ-TRK001', { method: 'POST', body: JSON.stringify(body) });
    assert.strictEqual((await send({ status: 'confirmed' })).status, 200);
    assert.strictEqual((await send({ status: 'out', courier: { id: 'aramex' } })).status, 400, 'a tracking number is needed');
    assert.strictEqual((await send({ status: 'out', courier: { id: 'pigeon', number: '1' } })).status, 400, 'unknown courier');
    assert.strictEqual((await send({ status: 'out', courier: { id: 'aramex', number: '<b>1</b>' } })).status, 400, 'odd characters');
    assert.strictEqual((await send({ status: 'out', courier: { id: 'other', name: 'Quick Run', number: 'QR1', link: 'http://quick.example' } })).status, 400, 'links must be https');
    assert.strictEqual((await track({ ref: 'AZ-TRK001', key: trkKey })).status, 200);
    const r = await send({ status: 'out', courier: { id: 'aramex', number: '44712290315' } });
    assert.strictEqual(r.status, 200);
    const saved = (await r.json()).order.courier;
    assert.deepStrictEqual([saved.id, saved.number], ['aramex', '44712290315']);
    const o = (await (await track({ ref: 'AZ-TRK001', key: trkKey })).json()).order;
    assert.strictEqual(o.status, 'out');
    assert.deepStrictEqual([o.courier.name, o.courier.number, o.courier.own], ['Aramex', '44712290315', false]);
    assert(o.courier.url.indexOf('44712290315') !== -1, o.courier.url);
    await settle();
    await send({ status: 'out' });
    await settle();
    const out = toCustomer('AZ-TRK001').filter((m) => /^On its way/.test(m.body.subject));
    assert.strictEqual(out.length, 1, 'one "on its way" email');
    assert(out[0].body.html.indexOf('44712290315') !== -1 && out[0].body.html.indexOf('Aramex') !== -1);
    assert(out[0].body.text.indexOf('44712290315') !== -1);
    const own = await send({ courier: { id: 'own' } });
    assert.strictEqual(own.status, 200, 'our own driver needs no number');
    assert.strictEqual((await (await track({ ref: 'AZ-TRK001', key: trkKey })).json()).order.courier.own, true);
  });
  await ok('reviews: only once delivered, checked, editable until approved, then shown on the product page', async () => {
    const good = { ref: 'AZ-TRK001', key: trkKey, product: cheap.id, stars: 5, text: 'Works great.\n\n\n\nFast delivery.', name: '' };
    assert.strictEqual((await review(good)).status, 409, 'not delivered yet');
    assert.strictEqual((await desk('/api/admin/orders/AZ-TRK001', { method: 'POST', body: JSON.stringify({ status: 'delivered' }) })).status, 200);
    await settle();
    const done = toCustomer('AZ-TRK001').filter((m) => /^Delivered/.test(m.body.subject));
    assert.strictEqual(done.length, 1, 'one "delivered" email');
    assert(/rate=5/.test(done[0].body.html) && /rate=1/.test(done[0].body.html), 'star links in the email');
    assert.strictEqual((await review(Object.assign({}, good, { key: 'f'.repeat(20) }))).status, 403);
    assert.strictEqual((await review(Object.assign({}, good, { product: 'not-in-order' }))).status, 400);
    for (const stars of [0, 6, 2.5, 'x']) { assert.strictEqual((await review(Object.assign({}, good, { stars }))).status, 400, 'stars ' + stars); }
    const r = await review(good);
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual((await r.json()).review, { stars: 5, text: 'Works great.\n\nFast delivery.', name: 'Sara K.', status: 'pending' });
    await settle();
    assert.strictEqual(notifications.filter((n) => n.url === 'https://api.resend.com/emails' && /^⭐ New 5-star review waiting/.test(n.body.subject)).length, 1, 'the shop hears about it');
    const pub = () => fetch(base + '/api/reviews?product=' + encodeURIComponent(cheap.id)).then((x) => x.json());
    assert.strictEqual((await pub()).count, 0, 'not shown before it is approved');
    assert.strictEqual((await review(Object.assign({}, good, { stars: 4, name: 'Sara' }))).status, 200, 'changed while waiting');
    const list = (await (await desk('/api/admin/orders')).json()).reviews;
    const mine = list.filter((x) => x.ref === 'AZ-TRK001');
    assert.deepStrictEqual(mine.map((x) => [x.id, x.stars, x.name, x.status]), [['AZ-TRK001~' + cheap.id, 4, 'Sara', 'pending']]);
    assert.strictEqual((await desk('/api/admin/reviews/' + encodeURIComponent(mine[0].id), { method: 'POST', body: JSON.stringify({ status: 'shown' }) })).status, 400);
    assert.strictEqual((await desk('/api/admin/reviews/AZ-NONE~1', { method: 'POST', body: JSON.stringify({ status: 'approved' }) })).status, 404);
    assert.strictEqual((await fetch(base + '/api/admin/reviews/' + encodeURIComponent(mine[0].id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"status":"approved"}' })).status, 401);
    assert.strictEqual((await desk('/api/admin/reviews/' + encodeURIComponent(mine[0].id), { method: 'POST', body: JSON.stringify({ status: 'approved' }) })).status, 200);
    const shown = await pub();
    assert.deepStrictEqual([shown.count, shown.average, shown.bars[4]], [1, 4, 1]);
    assert.deepStrictEqual(Object.keys(shown.reviews[0]).sort(), ['at', 'city', 'name', 'stars', 'text'], 'no order number or contact details');
    assert.strictEqual((await review(good)).status, 409, 'locked once it is on the site');
    const o = (await (await track({ ref: 'AZ-TRK001', key: trkKey })).json()).order;
    assert.deepStrictEqual([o.reviews[cheap.id].stars, o.reviews[cheap.id].status], [4, 'approved']);
  });

  await ok('saved orders survive a restart (Upstash database)', async () => {
    const db = new Map();
    const zset = [];
    const upstash = async (url, opts) => {
      const [cmd, ...a] = JSON.parse(opts.body);
      let result = null;
      if (cmd === 'SET') { if (a[2] === 'NX' && db.has(a[0])) { result = null; } else { db.set(a[0], a[1]); result = 'OK'; } }
      if (cmd === 'GET') { result = db.has(a[0]) ? db.get(a[0]) : null; }
      if (cmd === 'MGET') { result = a.map((k) => (db.has(k) ? db.get(k) : null)); }
      if (cmd === 'ZADD') { zset.push([a[0], a[1], a[2]]); result = 1; }
      if (cmd === 'ZREVRANGE') { result = zset.slice().sort((x, y) => y[1] - x[1]).map((z) => z[2]).slice(a[1], a[2] + 1); }
      return { ok: true, status: 200, json: async () => ({ result }) };
    };
    const env = { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io/', UPSTASH_REDIS_REST_TOKEN: 't' };
    const one = createOrderStore({ env, fetch: upstash, log: quiet });
    assert((await one.add({ ref: 'AZ-KEEP01', at: 1, phone: '1' })).added);
    assert((await one.add({ ref: 'AZ-KEEP02', at: 2, phone: '2' })).added);
    await one.update('AZ-KEEP01', { status: 'delivered' });
    const two = createOrderStore({ env, fetch: upstash, log: quiet });   // after a restart
    assert.deepStrictEqual((await two.list()).map((o) => o.ref), ['AZ-KEEP02', 'AZ-KEEP01']);
    assert.strictEqual((await two.get('AZ-KEEP01')).status, 'delivered');
    assert.strictEqual((await two.add({ ref: 'AZ-KEEP02', at: 2 })).added, false);
    assert(two.status().saved);
  });

  await ok('order numbers count up from AZ-AX001 with the database, and a retry keeps its number', async () => {
    const up = fakeUpstash();
    const random = () => 'AZ-RAND01';
    const one = createOrderStore({ env: UPSTASH, fetch: up, log: quiet });
    assert.strictEqual(await one.refFor('rid:a', random), 'AZ-AX001');
    assert.strictEqual(await one.refFor('rid:b', random), 'AZ-AX002');
    assert.strictEqual(await one.refFor('rid:a', random), 'AZ-AX001', 'the same order asked again');
    const two = createOrderStore({ env: UPSTASH, fetch: up, log: quiet });   // after a restart
    assert.strictEqual(await two.refFor('rid:a', random), 'AZ-AX001');
    assert.strictEqual(await two.refFor(null, random), 'AZ-AX003');
    up.db.set('aziz:counter:order', '998');
    assert.deepStrictEqual([await two.refFor('rid:x', random), await two.refFor('rid:y', random)], ['AZ-AX999', 'AZ-AX1000']);
    assert.strictEqual(two.status().counting, true);
  });
  await ok('without the database (or when it fails) order numbers are random, as before', async () => {
    const plain = createOrderStore({ env: {}, log: quiet });
    assert.strictEqual(plain.status().counting, false);
    assert.strictEqual(await plain.refFor('rid:a', () => 'AZ-RAND01'), 'AZ-RAND01');
    assert.strictEqual(await plain.refFor('rid:a', () => 'AZ-RAND02'), 'AZ-RAND01', 'a retry keeps its number');
    const broken = createOrderStore({ env: UPSTASH, fetch: fakeUpstash({ down: ['INCR', 'GET'] }), log: quiet });
    assert.strictEqual(await broken.refFor('rid:a', () => 'AZ-RAND03'), 'AZ-RAND03', 'the order is still taken');
  });
  await ok('a database that never answers does not hold up an order', async () => {
    const stuck = createOrderStore({ env: UPSTASH, fetch: () => new Promise(() => {}), log: quiet, timeout: 40 });
    const late = new Promise((r) => setTimeout(r, 1500, 'still waiting'));
    assert.strictEqual(await Promise.race([stuck.refFor('rid:a', () => 'AZ-RAND04'), late]), 'AZ-RAND04');
    assert.strictEqual(await Promise.race([stuck.add({ ref: 'AZ-RAND04', at: 1 }).then((x) => x.added), late]), true);
  });
  await ok('private files are not served', async () => {
    for (const p of ['/server.js', '/package.json', '/package-lock.json', '/README.md', '/.env', '/.git/config', '/test/smoke.js', '/tools/generate-sitemap.js', '/lib/notify.js', '/lib/order-store.js']) {
      assert.strictEqual((await fetch(base + p)).status, 404, p);
    }
  });
  await ok('site pages are served', async () => {
    for (const p of ['/index.html', '/checkout.html', '/privacy.html', '/terms.html', '/returns.html', '/track.html', '/assets/js/track.js', '/assets/css/track.css', '/assets/js/products.js']) {
      assert.strictEqual((await fetch(base + p)).status, 200, p);
    }
  });

  server.close();
  console.log('"Notify me" on a sold-out product');
  await (async () => {
    /* a small shop of its own, so the stock can change during the test */
    const os = require('os');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aziz-restock-'));
    fs.mkdirSync(path.join(dir, 'assets/js'), { recursive: true });
    ['config.js', 'delivery.js', 'variants.js'].forEach((f) => fs.copyFileSync(path.join(root, 'assets/js', f), path.join(dir, 'assets/js', f)));
    const item = (id, storage, stock) => ({ id, sku: 'SKU-' + id, slug: 'phone-' + id, name: 'Long shop name ' + id, brand: 'Apple', category: 'smartphones',
      group: 'phone-1', groupName: 'Phone 1', options: { Storage: storage }, price: 1000, salePrice: 900, stock, images: ['https://x.test/a.jpg'] });
    let tick = 1;
    const setStock = (a, b) => {
      const f = path.join(dir, 'assets/js/products.js');
      fs.writeFileSync(f, 'const categories = []; const brands = [];\nconst products = ' + JSON.stringify([item('p1', '256GB', a), item('p2', '512GB', b)]) + ';');
      fs.utimesSync(f, new Date(), new Date(Date.now() + 1000 * tick++));
    };
    setStock(5, 0);

    const sent = [], up = fakeUpstash();
    const net = async (url, opts) => {
      if (/upstash/.test(url)) { return up(url, opts); }
      sent.push({ url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null });
      return { ok: true, status: 200, json: async () => ({}), text: async () => 'ok' };
    };
    const env = Object.assign({ NODE_ENV: 'test', ADMIN_KEY: ADMIN, RESEND_API_KEY: 're_x', NOTIFY_EMAIL: 'shop@example.com', NOTIFY_FROM: 'Shop <orders@shop.example>' }, UPSTASH);
    const open = async (extra) => {
      const a = createApp({ stripe: fakeStripe, rootDir: dir, log: quiet, fetch: net, env: Object.assign({}, env, extra) });
      const srv = await new Promise((r) => { const s = a.listen(0, () => r(s)); });
      const at = 'http://127.0.0.1:' + srv.address().port;
      let from = 1;
      return { app: a, at, close: () => srv.close(),
        ask: (body) => fetch(at + '/api/restock', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Forwarded-For': '10.9.0.' + (from++) }, body: JSON.stringify(body) }),
        desk: (p, body) => fetch(at + p, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + ADMIN, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json()) };
    };
    const mails = (to, re) => sent.filter((m) => m.url === 'https://api.resend.com/emails' && m.body.to[0] === to && re.test(m.body.subject));
    let shop = await open();

    await ok('the request is checked, saved once, and the shop hears what is wanted', async () => {
      assert.strictEqual((await shop.ask({ product: 'nope', email: 'a@example.com' })).status, 400);
      assert.strictEqual((await shop.ask({ product: 'p2', email: 'not-an-email' })).status, 400);
      assert.strictEqual((await shop.ask({ product: 'p2', phone: '123' })).status, 400);
      assert.strictEqual((await shop.ask({ product: 'p2' })).status, 400);
      assert.strictEqual((await (await shop.ask({ product: 'p1', email: 'a@example.com' })).json()).inStock, true, 'nothing to wait for');
      assert.deepStrictEqual(await (await shop.ask({ product: 'p2', email: 'A@Example.com' })).json(), { ok: true });
      assert.strictEqual((await (await shop.ask({ product: 'p2', email: 'a@example.com' })).json()).already, true, 'the same person twice');
      assert.strictEqual((await (await shop.ask({ product: 'p2', phone: '050 123 4567' })).json()).ok, true);
      assert.strictEqual((await (await shop.ask({ product: 'p2', phone: '+971 50 123 4567' })).json()).already, true, 'the same number written differently');
      await settle();
      const told = mails('shop@example.com', /sold out/);
      assert.strictEqual(told.length, 2);
      assert(/2 customers want Phone 1 — 512GB/.test(told[1].body.subject) && /050 123 4567/.test(told[1].body.text), told[1].body.subject);
    });
    await ok('nobody is written to while it is sold out; the desk lists who waits', async () => {
      await shop.app.checkRestock();
      assert.strictEqual(mails('a@example.com', /./).length, 0);
      const d = await shop.desk('/api/admin/orders');
      assert.deepStrictEqual(d.alerts.map((a) => [a.via, a.status, a.name, a.stock]).sort(), [['email', 'waiting', 'Phone 1 — 512GB', 0], ['whatsapp', 'waiting', 'Phone 1 — 512GB', 0]]);
      assert.strictEqual((await fetch(shop.at + '/api/admin/alerts/x', { method: 'POST' })).status, 401, 'needs the key');
    });
    await ok('back in stock after a restart: one email by itself, WhatsApp ready on the desk, the shop is told', async () => {
      shop.close();
      setStock(5, 3);
      shop = await open();                                    // a new products.js restarts the server
      await shop.app.checkRestock();
      await shop.app.checkRestock();
      const mail = mails('a@example.com', /^Back in stock: Phone 1 — 512GB$/);
      assert.strictEqual(mail.length, 1, 'exactly one email');
      assert(/product\.html\?p=phone-p2/.test(mail[0].body.html) && /AED 900/.test(mail[0].body.html) && /AED 1,000/.test(mail[0].body.html));
      assert.strictEqual(mails('shop@example.com', /Back in stock: 1 customer to message/).length, 1);
      let d = await shop.desk('/api/admin/orders');
      const wa = d.alerts.find((a) => a.via === 'whatsapp');
      assert.deepStrictEqual([wa.status, wa.wa], ['ready', '971501234567']);
      assert(/Phone 1 — 512GB is back in stock at AED 900/.test(wa.text) && /phone-p2/.test(wa.text), wa.text);
      assert.strictEqual(d.alerts.find((a) => a.via === 'email').status, 'told');
      d = await shop.desk('/api/admin/alerts/' + encodeURIComponent(wa.id), { status: 'told' });
      assert.strictEqual(d.alerts.find((a) => a.id === wa.id).status, 'told');
      assert.strictEqual((await shop.desk('/api/admin/alerts/' + encodeURIComponent(wa.id), { status: 'nonsense' })).error, 'Unknown status.');
    });
    await ok('sold out again before the shop wrote: back to waiting; asking again after being told works', async () => {
      setStock(5, 0);
      assert.strictEqual((await (await shop.ask({ product: 'p2', phone: '0501234567' })).json()).already, undefined);
      setStock(5, 2);
      await shop.app.checkRestock();
      const status = async () => (await shop.desk('/api/admin/orders')).alerts.find((a) => a.via === 'whatsapp').status;
      assert.strictEqual(await status(), 'ready');
      setStock(5, 0);
      assert.strictEqual(await status(), 'waiting');
    });
    await ok('without customer emails set up, email addresses are listed on the desk instead', async () => {
      const plain = await open({ NOTIFY_FROM: '', UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' });
      await plain.ask({ product: 'p2', email: 'b@example.com' });
      await settle();
      assert(/Keep this message/.test(mails('shop@example.com', /sold out/).pop().body.text), 'the shop is warned that nothing is saved');
      setStock(5, 4);
      const d = await plain.desk('/api/admin/orders');
      assert.deepStrictEqual(d.alerts.map((a) => [a.email, a.status, a.mail]), [['b@example.com', 'ready', 'off']]);
      assert.strictEqual(mails('b@example.com', /./).length, 0);
      plain.close();
    });
    shop.close();
    fs.rmSync(dir, { recursive: true, force: true });
  })();

  const noSecret = createApp({ stripe: fakeStripe, rootDir: root, log: quiet, env: {} });
  const s2 = await new Promise((r) => { const s = noSecret.listen(0, () => r(s)); });
  await ok('webhook without STRIPE_WEBHOOK_SECRET answers 503', async () => {
    const r = await fetch('http://127.0.0.1:' + s2.address().port + '/api/stripe-webhook', { method: 'POST', body: '{}' });
    assert.strictEqual(r.status, 503);
  });
  await ok('without ADMIN_KEY the orders desk is switched off; orders are still taken', async () => {
    const b2 = 'http://127.0.0.1:' + s2.address().port;
    const r = await fetch(b2 + '/api/admin/orders', { headers: { Authorization: 'Bearer anything-at-all' } });
    assert.strictEqual(r.status, 503);
    assert((await r.json()).setup);
    const o = await fetch(b2 + '/api/order', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(cash) });
    assert.strictEqual(o.status, 200);
  });
  s2.close();

  const counted = createApp({ stripe: fakeStripe, rootDir: root, log: quiet, fetch: fakeUpstash(), env: Object.assign({ NODE_ENV: 'test' }, UPSTASH) });
  const s3 = await new Promise((r) => { const s = counted.listen(0, () => r(s)); });
  await ok('checkout and card orders get counted numbers (AZ-AX001 …)', async () => {
    const b3 = 'http://127.0.0.1:' + s3.address().port;
    const send = async (body) => (await fetch(b3 + '/api/order', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })).json();
    const first = Object.assign({}, cash, { ref: undefined, rid: 'r1-abcdefgh' });
    assert.deepStrictEqual(await send(first).then((d) => [d.ref, d.duplicate]), ['AZ-AX001', false]);
    assert.deepStrictEqual(await send(first).then((d) => [d.ref, d.duplicate]), ['AZ-AX001', true], 'a retry keeps its number');
    assert.strictEqual((await send(Object.assign({}, first, { rid: 'r2-abcdefgh' }))).ref, 'AZ-AX002');
    const oldPage = Object.assign({}, cash, { ref: 'AZ-OLDPG1' });   // a checkout page cached from before
    assert.strictEqual((await send(oldPage)).ref, 'AZ-AX003');
    assert.deepStrictEqual(await send(oldPage).then((d) => [d.ref, d.duplicate]), ['AZ-AX003', true]);
    const paid = async () => (await fetch(b3 + '/api/verify-payment?payment_intent=pi_count1')).json();
    assert.deepStrictEqual([(await paid()).ref, (await paid()).ref], ['AZ-AX004', 'AZ-AX004'], 'a card order gets its number once it is paid');
    const tracked = await (await fetch(b3 + '/api/track', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ref: 'ax1', phone: '4567' }) })).json();
    assert.strictEqual(tracked.order && tracked.order.ref, 'AZ-AX001', 'AX1 is enough on the tracking page');
  });
  s3.close();

  console.log('\n' + passed + ' checks passed' + (process.exitCode ? ', some FAILED' : '.'));
})();
