# Shelf photos, menu, filters and order numbers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the four approved changes: browser cut-outs for wall laptops, the restyled menu drawer and shop filters, and counted order numbers.

**Architecture:** A small pure cut-out module, `assets/js/cutout.js`, can be tested in Node and is used by showroom.js. The menu and filter changes are markup in app.js and pages.js plus new CSS blocks at the end of styles.css. Order numbers come from a new `refFor(key, fallback)` in lib/order-store.js, which uses INCR and SET NX in Upstash and an in-memory map otherwise. server.js and the checkout page use it.

**Tech Stack:** Static HTML, CSS and ES5 JS; a Node/Express server; Node smoke tests (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-10-shelf-menu-filters-order-numbers-design.md`

## Global Constraints

- Line endings: styles.css, app.js, index.html and pages.js are CRLF (check each file before editing). showroom.js, showroom.css, test/smoke.js, server.js, lib/*.js and new files are LF unless the file says otherwise.
- New files load through `window.loadAssets([...])`, never a plain script tag.
- Number format: `'AZ-AX' + String(n).padStart(3, '0')`, so 1 gives AZ-AX001 and 1000 gives AZ-AX1000.
- Server refs must still match `/^AZ-[A-Z0-9]{4,10}$/`.
- Reduced motion: every new keyframe animation is switched off.

## Review Focus

1. A stuck Upstash database at order time: the order must still be saved with a random number, not rejected.
2. The Stripe webhook and the receipt page racing for the same payment must give one number, and one order.
3. A white laptop on a white background must not be eaten. Only white pixels connected to the border are removed, and the threshold follows the border noise.
4. A product photo host that refuses CORS must leave the old fallback, with no console error.
5. An old cached checkout page sending `ref` must still work: its retries get the same number.

---

### Task 1: Browser cut-out for wall laptops

**Files:**
- Create `assets/js/cutout.js`.
- Modify `assets/js/showroom.js` (the fallback around line 138) and `assets/css/showroom.css`.
- Modify `index.html` so loadAssets includes cutout.js before showroom.js.
- Tests in `test/smoke.js`.

**Interfaces:** `AzizCutout.cut(rgba: Uint8ClampedArray, w, h) -> { rgba, w, h } | null`. It is pure: it returns cropped RGBA, or null when there is no plain white background (under 8%). It is exported as `window.AzizCutout`, and as `module.exports` under Node.

- [ ] Test `'a wall laptop without a cut-out gets its white background removed'`. Use a 40×30 white image holding a dark 20×12 box that has a white 4×4 hole inside it. Expect:
  - Border pixels have alpha 0.
  - The dark box has alpha 255.
  - The inner white hole stays opaque.
  - The output is cropped to about the box plus padding.
- [ ] Test `'a photo without a white background is left alone'`. An all-grey image returns null.
- [ ] Implement the port of `cut_out()`:
  - Limit = clamp(97th percentile of the border's distance-from-white + 5, 5, 26).
  - 4-neighbour flood fill from the border.
  - A 3px soft edge using colour-to-alpha.
  - Crop at alpha > .04 with 1% padding.
- [ ] showroom.js: on the cut-out file's error, load the photo with `crossOrigin='anonymous'`. Scale it to at most 1260px, run `AzizCutout.cut`, and draw to a canvas, then replace the img's src with a `toDataURL('image/webp')` of it (fall back to png) and set the mask variable to it. If the photo or the cut-out fails, use today's `is-photo` card.
- [ ] Browser check on index.html: the HP Victus (B0HDQV9YB7) stands on its shelf with no white box.

### Task 2: Menu drawer

**Files:**
- Modify `assets/js/app.js`: the `renderHeader` mobile-nav markup and `Theme.syncButtons`.
- Modify `assets/css/styles.css`: a new block "05c MENU DRAWER" at the end.
- Tests in `test/smoke.js`.

**Interfaces:** The markup classes are:
- `mn-head`, `mn-logo`
- `mn-links`, then `a.mn-link` with `style="--c:r,g,b;--i:N"`, `span.mn-ico` and `span.mn-arrow`
- `mn-cats` with `a.mn-cat`
- `mn-brands` with `a.mn-brand`
- `mn-foot`

The theme toggle inside the drawer gets the class `mn-theme`. When a button has `mn-theme`, `Theme.syncButtons` renders it as two halves, `<b>Light</b><b>Dark</b>`, with `.is-on` on the current one.

- [ ] Test `'the menu drawer has round icons, category tiles and brand logos'`. app.js contains `mn-link`, `mn-ico`, `mn-cat`, `mn-brand` and `mn-theme`.
- [ ] Extend the reduced-motion test to cover the keyframe names `hdr*` and `mn*`.
- [ ] Build the markup.
  - Six links, each with an icon: home and store are new SVG icons; deals reuses `badge`; new arrivals is a new `spark` icon; saved items reuses `heart`; track reuses `truck`.
  - Category tiles use `icons[c.icon]`.
  - Brands are those in `brandLogos` that have products, up to 10.
  - The foot holds the phone link, WhatsApp and the theme toggle.
- [ ] Write the CSS, with dark and light colours from the spec. Animation `mnIn` uses `--i` for the stagger and only plays under `.mobile-nav.open`.
- [ ] Browser check, dark and light, phone and desktop: the drawer opens, Escape closes it, focus is visible.

### Task 3: Shop filters

**Files:**
- Modify `assets/js/pages.js` (`buildFilters`, plus the active count).
- Modify `assets/css/styles.css`: a new block "05d SHOP FILTERS".
- Tests in `test/smoke.js`.

**Interfaces:**
- Each `label.filter-opt` keeps its `input`, followed by `span.fo-ico` (an icon, logo images, or initials), `span.fo-name` and `span.n`.
- The brand list gets the class `filter-list is-brands`.
- Each switch is `label.filter-opt.is-switch` containing its input and `span.fo-switch`.
- `#filter-on` is the count badge in `.filter-head`. It is updated by `updateFilterCount()`, which runs inside the existing renderShop.

- [ ] Test `'the shop filters show category icons and brand logos'`. pages.js contains `fo-ico`, `is-brands`, `is-switch`, `filter-on` and `brandLogos`.
- [ ] Build the markup and the count.
- [ ] Write the CSS. Keep the native checkboxes visually hidden but focusable. Use `input:checked ~ .fo-ico` and `input:focus-visible ~ .fo-ico`.
- [ ] Browser check: ticking a chip filters the products, the count shows, "Clear all" works, and the phone filter drawer still opens.

### Task 4: Order numbers

**Files:**
- Modify `lib/order-store.js` (`refFor`, plus `status().counting`).
- Modify `server.js`: `/api/order`, `cardOrder` and recordCardOrder, `/api/verify-payment`, and the track error text.
- Modify `assets/js/pages.js` (the checkout submit), `assets/js/app.js` (`WhatsApp.order` and its message text), `assets/js/track.js` (the examples), `assets/js/orders-desk.js` (the setup line) and the README.
- Tests in `test/smoke.js`.

**Interfaces:**
- `store.refFor(key: string|null, fallback: () => string) -> Promise<string>`:
  - With the database: GET `prefix+'refkey:'+key`. If it is missing, INCR `prefix+'counter:'+kind`, format the number, and `SET refkey ref NX EX 2592000`. If the SET loses a race, GET the winner's ref.
  - Without the database, or on any database error: an in-memory Map from key to `fallback()`.
  - A null key skips the lookup.
- `WhatsApp.orderText(details, ref)` returns the plain text. A null ref means no Ref line.
- `/api/order` accepts `rid` (a string of 8 to 40 characters, `[A-Za-z0-9_-]`). The key is `'rid:'+rid`, or else `'ref:'+body.ref`. The fallback is a valid `body.ref`, or else `makeRef()`.
- Card: `ref = await store.refFor('pi:'+pi.id, () => m.ref || pi.id)`. The webhook and verify-payment both go through one `cardOrderFor(pi)` helper. Then `stripe.paymentIntents.update(pi.id, { description, metadata: { ref } })`, best effort and only once a number has been counted.

- [ ] Tests:
  - `'order numbers count up from AZ-AX001 with the database, and a retry keeps its number'`: the store with the fake Upstash (add INCR and EX) gives a→AX001, b→AX002, a→AX001.
  - `'without the database order numbers stay as before'`: refFor gives fallback() and is stable per key.
  - `'checkout and card orders get counted numbers'`: an app with the fake Upstash.
    - POST /api/order with rid r1 gives AZ-AX001.
    - The same rid again gives AZ-AX001 with duplicate:true.
    - rid r2 gives AZ-AX002.
    - verify-payment for a succeeded intent gives AZ-AX003, twice.
- [ ] Implement the store and the server.
- [ ] Client:
  - The checkout submit sends a rid and no ref, then shows "Placing your order…".
  - On success it shows the number, the Track button and the WhatsApp link with the number.
  - After 15 s it shows a WhatsApp link without a number. On failure it shows the WhatsApp link with the failure message.
  - The cart's quick WhatsApp message has no Ref line.
- [ ] Update the track page examples and the server error text to AZ-AX001. Add a line in the desk setup panel and in README section 5.

### Task 5: Check everything

- [ ] `npm test` passes.
- [ ] Browser: index (the shelf, the menu from the glass bar), shop (filters, menu), checkout (the cash order flow against the local server), and track. Dark and light, phone width. No console errors.
