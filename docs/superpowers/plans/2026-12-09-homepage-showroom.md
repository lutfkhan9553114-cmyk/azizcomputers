# Homepage Showroom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the homepage with a branded welcome screen that flies through the "A" into a
right-to-left laptop wall, ending in a scroll-driven three.js ROG Strix unboxing and teardown.

**Architecture:** A static site with no build step. `index.html` carries the welcome screen as
inline critical HTML/CSS so it paints before any script. `assets/js/showroom.js` (classic
script, ES5 style like the rest) builds the wall, pins it, maps vertical scroll to horizontal
movement and to the showcase timeline, and lazily `import()`s `assets/js/showroom-3d.js` (ES
module) which imports the vendored three.js. Data comes from `products.js` (`shelf: true`) and
`config.js` (`showroom`).

**Tech Stack:** vanilla JS, CSS, three.js (vendored, current release from npm), Python 3 + Pillow
for the photo cut-out tool, Node smoke tests (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-09-homepage-showroom-design.md`

## Global Constraints

- No copied ASUS box photos or ROG artwork; box graphics and wallpaper are drawn in code.
- three.js lives in `assets/vendor/three/`; addon files have `from 'three'` rewritten to a relative path. No CDN at run time.
- New files LF. `styles.css`, `app.js`, existing HTML pages stay CRLF (index.html is CRLF).
- Every page still loads its own CSS/JS through `loadAssets([...])` (existing test).
- Brand order: Asus, MSI, Lenovo, HP, Dell, Acer, Razer (match `product.brand` case-insensitively). At most 3 laptops per brand, in file order.
- Showcase product default `B0F8HLG93M`.
- The page keeps its single `h1` (the existing hero); the wall headline is an `h2`.
- Welcome screen: homepage only, once per browser session (`sessionStorage['aziz.intro']`), min ≈2 s, max 5 s, skippable by click/tap/key, never shown with `prefers-reduced-motion: reduce`.
- The wall is dark in both themes.
- Do not commit; the owner commits.

## Review Focus

- Reload or Back into the middle of the wall: the wall and the showcase must open at the position matching the current scroll, not at the start (Task 4 test: init with `scrollY` inside the section).
- Phone rotation / window resize: track length and pin distance recomputed, no gap or jump (Task 4: resize handler re-measures; checked in the 390→844 rotate screenshot).
- A slow or failing image/CDN: the welcome screen still leaves by 5 s; the wall shows a lit plinth when a cut-out is missing (Task 3 cap; Task 4 fallback image test).
- No WebGL or a lost context: the showcase shows the product photo and specs, and nothing else on the homepage breaks (Task 5: forced-fail flag `?no3d`).
- Keyboard: tabbing to a laptop on the wall scrolls the page to the scroll position that shows it; glass buttons have visible focus; Escape/Enter/Space skip the welcome screen (Task 4 and Task 6 checks).

---

### Task 1: Vendor three.js, the cut-out tool and the shelf photos

**Files:**
- Create: `assets/vendor/three/three.module.min.js`, `assets/vendor/three/addons/geometries/RoundedBoxGeometry.js`, `assets/vendor/three/addons/environments/RoomEnvironment.js`, `assets/vendor/three/addons/postprocessing/{EffectComposer,RenderPass,ShaderPass,MaskPass,Pass,UnrealBloomPass,OutputPass}.js`, `assets/vendor/three/addons/shaders/{CopyShader,LuminosityHighPassShader,OutputShader}.js`, `assets/vendor/three/LICENSE`
- Create: `tools/shelf-photos.py`, `assets/images/shelf/<id>.webp`
- Modify: `package.json` (script `"shelf-photos": "python tools/shelf-photos.py"`)

**Interfaces:**
- Produces: `python tools/shelf-photos.py [--force] [id ...]` → for each `shelf: true` product (or the ids given), writes `assets/images/shelf/<id>.webp`: first photo, background connected to the border and near-white made transparent with soft edges (colour-to-alpha against white), trimmed to content, max 900 px wide, WebP q≈82. Prints one line per product. Reads products via `node -e` (vm) so the file format never needs parsing in Python.

- [ ] Install three into the scratchpad (`npm install three`), copy the files above, rewrite `from 'three'` to the relative build path, run `node --check` on nothing (modules) — instead load them in the browser test page in Task 5.
- [ ] Write the tool; run it on the 20 shelf laptops chosen in Task 2; look at 4 results on a black background.

### Task 2: Data and tests (`shelf` flag, `showroom` config)

**Files:** Modify `assets/js/products.js` (add `shelf: true` to up to 3 laptops per brand: flagships first), `assets/js/config.js` (add `showroom`), `test/smoke.js` (new "Showroom" group).

**Interfaces:**
- Produces: `storeConfig.showroom = { enabled: true, intro: true, brands: ['Asus','MSI','Lenovo','HP','Dell','Acer','Razer'], showcase: 'B0F8HLG93M', title, text, cta: { label, href } }`.

- [ ] Tests (fail first):
  - `shelf laptops are laptops, in stock, at most 3 per brand`
  - `every shelf laptop has a cut-out photo in assets/images/shelf/`
  - `the showcase product exists and is a laptop`
  - `three.js is vendored and its addons import it by relative path` (no `from 'three'` left)
  - `the homepage loads the showroom files` (`showroom.css`, `showroom.js` in index.html's loadAssets)
- [ ] Add flags and config; `npm test` passes.

### Task 3: Welcome screen and the A-reveal

**Files:** Modify `index.html` (inline `<style id="intro-css">` + intro markup right after `<body>` + head script deciding `html.intro-on`), create `assets/css/showroom.css`, create `assets/js/showroom.js` (`Showroom.intro`).

**Interfaces:**
- Produces: `#intro` markup: crest `<img>`, wordmark `<span class="iw-a">A</span>ZIZ` + `COMPUTERS`, progress hairline `<i class="intro-line">`. `html.intro-on` set by the head script when the intro should run; CSS-only fallback removes it after 6 s if no JS.
- Produces: `Showroom.intro.leave()` → measures the A's counter (canvas, same font and size), sets `clip-path: path(evenodd, ...)` on `#intro`, scales `#intro` about the counter centre to cover the screen (≈1.1 s, ease-in), removes it, sets `sessionStorage['aziz.intro']='1'`, dispatches `document` event `showroom:revealed`. Fallback when measuring fails: fade + scale.
- [ ] Check in the browser: dark and light, 1440 and 390 wide; skip by click and Escape; `?intro=1` forces it for testing.

### Task 4: The laptop wall

**Files:** `assets/js/showroom.js` (`Showroom.wall`), `assets/css/showroom.css`, `index.html` (`<section class="showroom" id="showroom">` before `#site-header`).

**Interfaces:**
- Consumes: `storeConfig.showroom`, `App.Catalog` products, `assets/images/brands/<brand>-dark.svg` (fallback `<brand>.svg`).
- Produces: DOM `.sr-pin` (sticky, 100vh) > `.sr-track` > `.sr-intro-panel`, `.sr-col` ×n (`.sr-brand`, 3× `.sr-shelf` with `a.sr-item > img + .sr-name`), `.sr-show` (100vw, hosts the canvas). Section height = track overflow + showcase length (`4 × innerHeight`).
- Produces: `Showroom.progress()` → `{ wall: 0..1, show: 0..1 }` from `scrollY`, recomputed on resize; listeners get it each frame via `Showroom.on('frame', fn)`.
- [ ] Reduced motion: no pin, `.sr-track` becomes `overflow-x:auto` with scroll snap.
- [ ] Focus: `focusin` on an `.sr-item` scrolls the window to the matching `wall` progress.
- [ ] Missing cut-out → `img.onerror` swaps to the product photo inside `.sr-plinth`.

### Task 5: The 3D showcase

**Files:** Create `assets/js/showroom-3d.js` (ES module).

**Interfaces:**
- Consumes: `Showroom.on('frame', fn)` progress `show`; the product (`App.Catalog.byId(cfg.showcase)`), its parts (`App.Catalog.parts(p)`).
- Produces: `export function createShowcase(canvas, { product, parts, still, quality, brandLogo }) → { setProgress(t), setPointer(nx, ny), resize(w, h), dispose(), labels: [{ key, label, value, el }] }`.
- Timeline on `t`: 0–.10 emblem in · .10–.22 emblem onto lid, box appears · .22–.34 box tips back, lid opens, red light · .34–.50 laptop rises, box falls away · .50–.58 lid opens, screen + RGB on · .58–.75 360° turn · .75–.95 explode with labels · .95–1 hold + CTA. Damped (`current += (target-current)*0.12`).
- Backdrop: InstancedMesh pyramids, red point light + push-out near the pointer.
- [ ] `?no3d` and WebGL failure → photo + spec list fallback; screenshots at t = .05, .3, .45, .55, .7, .9.

### Task 6: Glass header and page order

**Files:** `assets/js/showroom.js` (`Showroom.bar`), `assets/css/showroom.css`, `index.html` (move `#site-header` after the showroom).

**Interfaces:** buttons `.sr-bar a.sr-home`, `button.sr-search` (opens `form.sr-find` → `shop.html?q=`), `button.sr-cart` (calls `App.UI.openCart`, shows the cart count), `button.sr-menu` (opens `#mobile-nav` like `#burger`). Hidden once `#site-header` reaches the top.

### Task 7: Importer tick and docs

**Files:** `D:\azizcomputers-main\Product Importer\product-importer.html` (keep `shelf` on import/export, a "Wall" checkbox/column), `README.md`, `EDIT-GUIDE.md`.

### Task 8: Final verification

- [ ] `npm test`; headless screenshots of every stage (both themes, 1440 and 390); real-time check in the browser pane; reduced-motion run; no console errors.
