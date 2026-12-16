/* Regenerates sitemap.xml from your real products and categories.
   Run after you add or remove products:   node tools/generate-sitemap.js
   (No packages needed.) */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');

function readConst(file, name) {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8') +
    '\n;this.__v = ' + name + ';', ctx, { timeout: 3000 });
  return JSON.parse(JSON.stringify(ctx.__v));
}

const config = readConst('assets/js/config.js', 'storeConfig');
const categories = readConst('assets/js/config.js', 'categories');
const products = readConst('assets/js/products.js', 'products');
const base = String(config.siteUrl).replace(/\/$/, '');
const today = new Date().toISOString().slice(0, 10);

const urls = [];
const add = (loc, priority, freq) => urls.push({ loc: base + '/' + loc, priority, freq: freq || 'weekly' });

add('index.html', '1.0');
add('shop.html', '0.9');
add('gaming.html', '0.9');
categories
  .filter((c) => products.some((p) => p.category === c.slug))
  .forEach((c) => {
    const page = 'shop.html?category=' + encodeURIComponent(c.slug);
    add(page, '0.8');
    /* its subcategories: the same addresses the shop page uses */
    [...new Set(products.filter((p) => p.category === c.slug && p.subcategory).map((p) => p.subcategory))].sort()
      .forEach((s) => add(page + '&sub=' + encodeURIComponent(s), '0.7'));
  });
/* brands with products (shop.html?brand=...) */
readConst('assets/js/config.js', 'brands')
  .filter((b) => products.some((p) => p.brand === b))
  .forEach((b) => add('shop.html?brand=' + encodeURIComponent(b), '0.6'));
add('shop.html?deals=1', '0.7');
add('shop.html?new=1', '0.7');
add('about.html', '0.5', 'monthly');
add('contact.html', '0.7', 'monthly');
add('track.html', '0.4', 'monthly');
add('returns.html', '0.3', 'yearly');
add('privacy.html', '0.3', 'yearly');
add('terms.html', '0.3', 'yearly');
products.forEach((p) => add('product.html?p=' + encodeURIComponent(p.slug), '0.6'));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u) => '  <url>\n    <loc>' + esc(u.loc) + '</loc>\n    <lastmod>' + today + '</lastmod>\n    <changefreq>' +
    u.freq + '</changefreq>\n    <priority>' + u.priority + '</priority>\n  </url>').join('\n') + '\n</urlset>\n';

fs.writeFileSync(path.join(root, 'sitemap.xml'), xml);
console.log('sitemap.xml written: ' + urls.length + ' URLs (' + products.length + ' products)');
