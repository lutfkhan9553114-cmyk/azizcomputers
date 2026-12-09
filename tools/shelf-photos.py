"""Cut-out photos for the laptop wall on the homepage.

For every laptop ticked for the wall (shelf: true in assets/js/products.js)
this takes its first photo, removes the white background around it, trims
it and saves it as assets/images/shelf/<product id>.webp (see-through, so
the laptop stands on the aluminium shelf instead of on a white card).

Run after ticking new laptops for the wall:

    npm run shelf-photos              only laptops that have no cut-out yet
    npm run shelf-photos -- --force   redo every cut-out
    python tools/shelf-photos.py B0F8HLG93M lap-001   just these products

Needs Python 3 with Pillow and numpy (pip install pillow numpy), and Node
(to read products.js). Photos with a busy background (not plain white)
cannot be cut out well: the wall then shows the photo on a small lit
plinth, and a product photo on white works best.
"""

import io
import json
import os
import subprocess
import sys
import urllib.request

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'images', 'shelf')
MAX_W = 900          # wide enough for a sharp laptop on a phone's 2x screen
WHITE = (5, 26)      # how far from pure white still counts as background
                     # (worked out per photo from its border, within these)
EDGE = 3             # pixels of soft edge blended against the wall

READ_PRODUCTS = r"""
const fs = require('fs'), vm = require('vm');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[1], 'utf8').replace(/^\s*const\s+products\s*=/m, 'this.products ='), ctx);
console.log(JSON.stringify(ctx.products.map(p => ({ id: p.id, shelf: !!p.shelf, image: (p.images || [])[0] || '' }))));
"""


def products():
    path = os.path.join(ROOT, 'assets', 'js', 'products.js')
    out = subprocess.run(['node', '-e', READ_PRODUCTS, path], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def bigger(url):
    """Amazon serves the same photo larger when asked for it."""
    if 'media-amazon.com/images/I/' in url:
        head, _, tail = url.rpartition('/')
        name = tail.split('.')[0]
        return head + '/' + name + '._AC_SL1500_.jpg'
    return url


def load(src):
    if not src:
        raise ValueError('no photo')
    if not src.startswith('http'):
        return Image.open(os.path.join(ROOT, src))
    req = urllib.request.Request(bigger(src), headers={'User-Agent': 'Mozilla/5.0 (shelf photo tool)'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return Image.open(io.BytesIO(r.read()))


def grow(seed, allowed):
    """Pixels in `allowed` connected to `seed` (4-neighbour flood fill)."""
    region = seed & allowed
    while True:
        nxt = region.copy()
        nxt[1:, :] |= region[:-1, :]
        nxt[:-1, :] |= region[1:, :]
        nxt[:, 1:] |= region[:, :-1]
        nxt[:, :-1] |= region[:, 1:]
        nxt &= allowed
        if (nxt == region).all():
            return region
        region = nxt


def dilate(mask, n):
    out = mask.copy()
    for _ in range(n):
        m = out.copy()
        m[1:, :] |= out[:-1, :]
        m[:-1, :] |= out[1:, :]
        m[:, 1:] |= out[:, :-1]
        m[:, :-1] |= out[:, 1:]
        out = m
    return out


def cut_out(img):
    img = img.convert('RGBA')
    if img.width > MAX_W * 1.4:
        img = img.resize((int(MAX_W * 1.4), round(img.height * MAX_W * 1.4 / img.width)), Image.LANCZOS)
    px = np.asarray(img).astype(np.float32)
    rgb, alpha = px[..., :3], px[..., 3] / 255.0
    dist = (255.0 - rgb).max(axis=2)              # 0 = pure white
    border = np.zeros(dist.shape, bool)
    border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    # a clean studio white sits at 0-2; JPEG noise pushes it up a little.
    # Keeping the limit just above the border's own noise stops white
    # laptops from being eaten along with the background.
    limit = min(max(float(np.percentile(dist[border], 97)) + 5, WHITE[0]), WHITE[1])
    background = grow(border, (dist < limit) | (alpha < 0.05))
    if background.mean() < 0.08:
        raise ValueError('the photo has no plain white background')
    edge = dilate(background, EDGE) & ~background
    a = np.ones(dist.shape, np.float32)
    a[background] = 0.0
    # colour-to-alpha against white on the edge: light fringes become soft
    soft = np.clip(dist / 110.0, 0.0, 1.0)
    a[edge] = np.minimum(a[edge], soft[edge])
    a *= alpha
    safe = np.maximum(a, 1e-3)[..., None]
    rgb = np.where(edge[..., None], np.clip((rgb - (1.0 - safe) * 255.0) / safe, 0, 255), rgb)
    out = np.dstack([rgb, a * 255.0]).astype(np.uint8)
    pic = Image.fromarray(out, 'RGBA')
    box = Image.fromarray((a > 0.04).astype(np.uint8) * 255).getbbox()
    if not box:
        raise ValueError('nothing left after removing the background')
    pad = round(max(pic.size) * 0.01)
    box = (max(box[0] - pad, 0), max(box[1] - pad, 0), min(box[2] + pad, pic.width), min(box[3] + pad, pic.height))
    pic = pic.crop(box)
    if pic.width > MAX_W:
        pic = pic.resize((MAX_W, round(pic.height * MAX_W / pic.width)), Image.LANCZOS)
    return pic


def main(args):
    force = '--force' in args
    only = [a for a in args if not a.startswith('--')]
    os.makedirs(OUT, exist_ok=True)
    todo = [p for p in products() if (p['id'] in only if only else p['shelf'])]
    if not todo:
        print('No laptops are ticked for the wall (shelf: true in products.js).')
        return 0
    failed = 0
    for p in todo:
        dest = os.path.join(OUT, p['id'] + '.webp')
        if os.path.exists(dest) and not force and not only:
            print('  kept     ' + p['id'])
            continue
        try:
            pic = cut_out(load(p['image']))
            pic.save(dest, 'WEBP', quality=82, method=6)
            print('  made     %s  %dx%d  %d KB' % (p['id'], pic.width, pic.height, os.path.getsize(dest) // 1024))
        except Exception as e:  # one bad photo must not stop the rest
            failed += 1
            print('  FAILED   %s  %s' % (p['id'], e))
    if failed:
        print('%d photo(s) could not be cut out; the wall shows those on a lit plinth.' % failed)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
