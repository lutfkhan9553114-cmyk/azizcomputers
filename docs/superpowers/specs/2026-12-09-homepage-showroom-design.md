# Homepage showroom: welcome intro, laptop wall, 3D unboxing

Approved in conversation on 9 Dec 2026 (option A: the laptop is built in 3D code).

## Why

The homepage opens like every other shop. The owner wants a first impression nobody else in
Dubai has: a branded welcome, a walk along a wall of real laptops, and a flagship laptop that
comes out of its box and comes apart, before the normal shop page begins.

## What the visitor sees, in order

1. **Welcome screen** (homepage, first visit in a browser session only). The gold crest and an
   "AZIZ COMPUTERS" wordmark in Bodoni Moda, letters rising in, a light sweeping across them, a
   hairline that fills as the page loads. Dark theme: black to deep gold. Light theme: white to
   blue, blue wordmark. It stays at least about 2 s and at most about 5 s, then everything but
   the **A** fades and the view flies through the triangle inside the A: that opening grows until
   it fills the screen, and the wall behind it is what you see through it. A tap, click or key
   skips it. Reduced motion: no welcome screen.
2. **The laptop wall** (dark in both themes). A black wall with slow red glows and a red light
   under the pointer. Left: the headline panel (welcome copy, "Shop all laptops"). Then one
   column per brand, in this order: ASUS, MSI, Lenovo, HP, Dell, Acer, Razer. Each column: the
   brand logo on top, three separate floating brushed-aluminium shelves, one laptop on each
   (photo cut out from its white background), its name underneath; the laptop links to its page.
   Scrolling down moves the wall right to left (the section is pinned while it moves). A brand
   with no ticked laptops has no column (Razer today). Reduced motion: a plain sideways-swipe row.
3. **The 3D showcase** (the end of the wall, pinned while it plays, driven by scroll so it
   reverses when scrolling back). Backdrop: a black wall of pointed blocks that glow red and push
   out near the pointer. Sequence: a glowing ROG STRIX emblem → it settles onto the box as the
   box appears → the box tips back and its lid opens, red light inside → the laptop rises out
   closed, the box falls away → the lid opens and the screen and RGB keyboard light up → a full
   360° turn → it comes apart in layers (lid, keyboard deck, motherboard with CPU, GPU, heat
   pipes and spinning fans, RAM, SSD, battery, bottom cover), parts labelled from the product's
   own specifications → a button to the product page. Reduced motion or no WebGL: the final,
   taken-apart state without movement (or the product photo when WebGL is missing).
4. The existing page continues unchanged (promo carousel, hero, and so on).

**Header:** over the showroom, a small floating row of see-through glass buttons with SVG icons:
the crest (home), search (opens a field), cart (with count), menu (opens the existing menu
drawer, which holds every link and the theme switch). The normal top bar and header follow the
showroom in the page and stick as today once reached; the glass row fades out then.

## Approaches considered (for the 3D laptop)

- **A. Built in code with three.js (chosen).** Modelled on the ROG Strix; real materials and
  reflections; can genuinely come apart; free; about 170 KB compressed, loaded only near the
  showcase.
- B. Shell generated from a photo with Meshy, then switching to A to come apart: closer outside,
  but costs credits, several MB, and the switch shows.
- C. A licensed ready-made model: the owner picks and downloads it; insides still built in code.

## Decisions and constraints

- No ASUS box photos or ROG artwork are copied from the web. The box, its graphics and the
  laptop wallpaper are drawn by us; the ASUS logo already on the site and "ROG STRIX" lettering
  are used. An official ROG logo file from the distributor can be dropped in later.
- three.js is vendored into `assets/vendor/three/` (no build step, no CDN at run time). The
  animation code is ours; no other animation library.
- `products.js` gets `shelf: true` on the laptops for the wall; at most three per brand are
  shown, in file order. The Product Importer (outside the repo) gets the same tick so imports
  keep it.
- Cut-out photos live in `assets/images/shelf/<product id>.webp`, made by
  `tools/shelf-photos.py` (downloads the first photo, removes the white background, trims). A
  ticked laptop without a cut-out still shows, on a small lit plinth.
- Configuration in `config.js` → `showroom`: on/off, brand order, the showcase product id
  (default: ASUS ROG Strix G18, `B0F8HLG93M`), intro on/off.
- Google still reads the homepage normally: the intro is an overlay added on top, the page's
  real content and its one `h1` are unchanged.
- Performance: the 3D scene is created only when the wall is half way along, renders only
  while visible, caps the pixel ratio, and uses bloom on larger screens only.
- Line endings: new files LF; `styles.css`, `app.js` and existing HTML pages keep CRLF.

## Left to the builder

Exact copy on the headline panel, colours within the stated palettes, timings, the laptop's
proportions and part layout, label placement, the mobile column width.
