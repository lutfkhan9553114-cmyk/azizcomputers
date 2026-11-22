/* Downloads every product image that is hosted on someone else's website
   (cdn.shopify.com, m.media-amazon.com ...) into assets/images/products/ and
   rewrites assets/js/products.js to point at your own copies.

   Why: hotlinked images can vanish or be blocked at any time, and the site
   then shows blank cards. Only run this for images you have the right to use
   (your own photos, supplier-provided images, or with the owner's permission).

   Usage (needs Node 18+, no packages):
       node tools/localize-images.js            # does it
       node tools/localize-images.js --dry-run  # just lists what it would do

   It is safe to run again: files already downloaded are skipped, and a URL
   that fails to download is left as it was. A backup is saved first as
   assets/js/products.backup.js. */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const file = path.join(root, 'assets/js/products.js');
const outDir = path.join(root, 'assets/images/products');
const dry = process.argv.includes('--dry-run');

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif' };

(async () => {
  let src = fs.readFileSync(file, 'utf8');
  const urls = Array.from(new Set((src.match(/https?:\/\/[^'"`\s)]+\.(?:jpe?g|png|webp|gif|avif)[^'"`\s)]*/gi) || [])));
  console.log(urls.length + ' external image URLs found.');
  if (dry) { urls.slice(0, 20).forEach((u) => console.log('  ' + u)); return; }

  fs.mkdirSync(outDir, { recursive: true });
  fs.copyFileSync(file, path.join(root, 'assets/js/products.backup.js'));

  let ok = 0, failed = 0;
  for (const url of urls) {
    const name = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
    const existing = fs.readdirSync(outDir).find((f) => f.startsWith(name + '.'));
    let local = existing && 'assets/images/products/' + existing;
    if (!local) {
      try {
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!res.ok) { throw new Error('HTTP ' + res.status); }
        const type = (res.headers.get('content-type') || '').split(';')[0];
        const ext = EXT[type] || path.extname(new URL(url).pathname) || '.jpg';
        fs.writeFileSync(path.join(outDir, name + ext), Buffer.from(await res.arrayBuffer()));
        local = 'assets/images/products/' + name + ext;
      } catch (e) {
        failed++; console.log('  skipped (' + e.message + '): ' + url); continue;
      }
    }
    src = src.split(url).join(local);
    ok++;
  }
  fs.writeFileSync(file, src);
  console.log('Done: ' + ok + ' images localised, ' + failed + ' skipped. Check the site, then delete products.backup.js.');
})();
