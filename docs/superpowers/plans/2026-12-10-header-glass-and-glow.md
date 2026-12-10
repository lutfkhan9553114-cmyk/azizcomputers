# Header glass bar and pointer light Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the homepage, the glass bar replaces the old header for the whole page and appears on scroll-up or when the mouse is near the top. On every other page, the header gets a pointer-following coloured light, coloured hover glows and idle effects.

**Architecture:** The homepage hides `#site-header > .topbar` and `> .header` with a CSS sibling rule in showroom.css, so they come back by themselves when the showroom is turned off (showroom.js removes the section). The glass bar's show/hide logic in showroom.js becomes a small state machine (top of page, scroll direction, mouse near top, pinned). The header light is two decorative layers that renderHeader adds inside `.header`. They move only by `transform` and `opacity`; app.js sets the pointer position, and CSS keyframes run the idle drift and shimmer.

**Tech Stack:** Static HTML, CSS and vanilla JS (ES5 style in app.js and showroom.js), and Node smoke tests (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-10-header-glass-and-glow-design.md`

## Global Constraints

- Line endings: styles.css, app.js and index.html are CRLF. showroom.css, showroom.js, test/smoke.js and the new docs are LF. Keep each file's style.
- No new asset files, so the per-page `loadAssets` lists don't change.
- Dark theme colours: gold `#F0D999`/`#D9B463`, coral `#E0785A`, violet `#B26BFF`. Light theme colours: blue `#3B7BFF`, violet `#8B5CF6`, pink `#EC4899`, amber `#F59E0B`.
- Button glows: saved items pink, cart gold in dark and blue in light, menu violet.
- Reduced motion: no idle drift, no shimmer, no flowing delivery text. Hover glows still appear.
- Moving parts use `transform` and `opacity` only. The one exception is the small delivery text, whose gradient flows by `background-position`.
- `npm test` keeps passing.

## Review Focus

1. In light theme below the showroom, the glass bar sits on a white page, so its white icons on dark glass must switch to light glass.
2. Small scroll bounces (trackpad momentum, iOS rubber-band at the top) must not flicker the bar. Only a deliberate scroll of about 24px or more in one direction changes it.
3. With `showroom.enabled = false` in config.js, the homepage shows the normal header again.
4. On other pages, the mega menu and search suggestions still open above the light layers and stay clickable. Their `overflow` and `z-index` must not clip them.
5. Opening the menu drawer from the glass bar and closing it returns keyboard focus to the glass menu button, not to a hidden element.

---

### Task 1: Homepage — glass bar for the whole page

**Files:**
- Modify: `assets/css/showroom.css`. Change the `.sr-bar` rules near line 251. Replace the old `.showroom ~ #site-header .header.header-hide` override with the hiding rule.
- Modify: `assets/js/showroom.js`. In `bar()`, replace `place()` and its listeners (around lines 587-597) with the reveal logic, and make the menu button return focus when the drawer closes.
- Test: `test/smoke.js`, in the Showroom group.

**Interfaces:**
- Produces these CSS hooks:
  - `.sr-bar.is-off`: hidden (exists already).
  - `.sr-bar.is-page`: past the showroom. Light theme uses light glass, and the hover tint uses `--glow` instead of red.
  - `body.sr-bar-on`: exists already and still hides `.cart-fab`.

- [ ] **Step 1: Write the failing test** `'the homepage hides the old header but keeps its menu drawer'`. Read showroom.css and assert:
  - It matches `/\.showroom\s*~\s*#site-header\s*>\s*\.topbar[^{]*\{[^}]*display:\s*none/`.
  - The same pattern matches for `> \.header`.
  - It does NOT match `/\.showroom\s*~\s*#site-header\s*>\s*\.mobile-nav[^{]*\{[^}]*display:\s*none/`.
- [ ] **Step 2: Run** `npm test`. Expected: this one check fails.
- [ ] **Step 3: CSS.** Add `.showroom ~ #site-header > .topbar, .showroom ~ #site-header > .header{display:none;}` and remove the `header-hide` override. Add the `.sr-bar.is-page` styles:
  - Dark theme: keep the dark glass, with hover `rgba(var(--glow),.22)` and border `rgba(var(--glow),.55)`.
  - Light theme: `[data-theme="light"] .sr-bar.is-page .sr-glass`: background `rgba(255,255,255,.62)`, colour `var(--ink)`, border `rgba(16,18,21,.1)`. Do the same for the search input when it's open.
- [ ] **Step 4: JS reveal logic** in `bar()`. Keep `setOpen` and `syncCount`. Replace `place()` with:
  - Inputs:
    - `y = scrollY`.
    - `acc`: summed scroll delta, reset when the direction flips.
    - `near`: true when the last mouse `pointermove` (pointerType `mouse` only) has `clientY < 80`.
    - `pinned = b.matches(':hover') || find.classList.contains('is-open') || b.contains(document.activeElement)`.
  - Rules, in order:
    - `y < 60` → show.
    - `near` → show (remember the reason was `mouse`).
    - `acc <= -24` → show.
    - `acc >= 24 && !pinned` → hide.
    - Mouse moves to `clientY > 140` while the reason is `mouse`, `!pinned` and `y >= 60` → hide.
    - `focusin` on the bar → show. `focusout` → run the rules again.
  - Showing or hiding toggles `is-off` and `body.sr-bar-on`. Hiding also calls `setOpen(false)`.
  - On every scroll, `is-page` = `section.getBoundingClientRect().bottom <= 72`.
  - Listeners: scroll (passive, rAF-throttled), pointermove (rAF-throttled), focusin/focusout on `b`, resize.
- [ ] **Step 5: Menu focus return.** When `.sr-menu` opens the drawer, observe `#mobile-nav` `class` with a one-off MutationObserver. When `open` goes away and focus is inside the drawer or on `body`, focus `.sr-menu` and disconnect.
- [ ] **Step 6: Run** `npm test`. Expected: all checks pass.
- [ ] **Step 7: Browser check** (preview on port 4242, `index.html` with the intro skipped via `sessionStorage aziz.intro=1`):
  - Scroll down 600px → the bar is hidden.
  - Scroll up 40px → it shows. Scroll 10px back and forth → no change.
  - Move the mouse to y=20 → it shows. Move to y=400 → it hides.
  - Light theme below the showroom → light glass, icons readable.
  - Menu button → the drawer opens. Close it → focus is on the glass menu button.
  - With `showroom.enabled=false` (set temporarily in the browser by removing the section before the header renders, or tested by editing config.js and reverting) → the old header shows.
  - No console errors.

### Task 2: Other pages — pointer light header

**Files:**
- Modify: `assets/js/app.js`:
  - In `renderHeader` (~line 1217), add the light layers and button classes.
  - Add `wireHeaderLight` next to `wireStickyHeader` (~line 1562) and call it from `wireHeader`.
- Modify: `assets/css/styles.css`. Add a new block "05b HEADER LIGHT" at the end of the file, so it wins over the earlier header rules without specificity fights.
- Test: `test/smoke.js`, in a new group "Header".

**Interfaces:**
- Markup inside `<header class="header">`, first child:
  - `<span class="hdr-fx" aria-hidden="true"><i class="hdr-idle"></i><i class="hdr-glow"></i></span>`.
  - Last child: `<span class="hdr-line" aria-hidden="true"><i></i></span>`.
- Button classes: `ib-saved` on the saved-items link, `ib-cart` on `#cart-open`, `ib-menu` on `#burger`.
- `UI.wireHeaderLight()`: on `.header` `pointermove` (mouse only, rAF-throttled), set `--hx`/`--hy` in px relative to the header. Add `is-lit` on `pointerenter` (mouse) and remove it on `pointerleave`.
- CSS custom properties per theme:
  - `--hdr-c1`, `--hdr-c2`, `--hdr-c3`: the light colours as `r,g,b` triplets.
  - `--grad-live`: the delivery text gradient. On the dark top strip in light theme it uses brighter stops `#7FA6FF`, `#B79BFF`, `#FF7BAC`, `#FFC25C` so it stays readable.

- [ ] **Step 1: Write the failing tests:**
  - `'every page header gets the light layers and coloured buttons'`: app.js contains `hdr-fx`, `hdr-line`, `ib-saved`, `ib-cart`, `ib-menu` and `wireHeaderLight`.
  - `'the header's moving effects stop for visitors who turn motion off'`: in styles.css, collect every selector whose declaration block has `animation:` with an `hdr` keyframe name, and assert each selector appears inside an `@media (prefers-reduced-motion:reduce)` block that sets `animation:none`.
- [ ] **Step 2: Run** `npm test`. Expected: both new checks fail.
- [ ] **Step 3: Markup and wiring** in app.js, as in Interfaces.
- [ ] **Step 4: CSS block "05b HEADER LIGHT":**
  - Layering:
    - `.header` gets `isolation:isolate`.
    - `.hdr-fx` is `position:absolute; inset:0; overflow:hidden; pointer-events:none; z-index:0`.
    - `.header-main` and `.navbar` get `position:relative; z-index:1`.
    - `.navbar` gets a transparent background, so the light shows through.
    - Keep `.mega` and `.suggest` above everything (they are already positioned children of the z-index:1 rows).
  - `.hdr-idle`: a 460px soft radial blob in the three colours.
    - It drifts with keyframes `hdrDrift` by `transform: translate3d(...vw, ...)` across the header, about 22s, alternating.
    - Opacity .55 in dark theme, .4 in light theme.
    - It fades out under `.is-lit`.
  - `.hdr-glow`: a 360px blob placed by `transform: translate3d(calc(var(--hx) - 180px), calc(var(--hy) - 180px), 0)`. Opacity 0, and 1 under `.is-lit`, with a .3s opacity transition.
  - `.hdr-line`: absolute, bottom 0, 2px tall, `z-index:1`, sitting over the existing `.header::after` line.
    - Its `i` is a 260px bright highlight moved by `translateX(calc(var(--hx) - 130px))`, visible under `.is-lit`.
    - Its `::after` is the shimmer: keyframes `hdrShimmer`, a 180px streak sweeping left to right in the first 30% of a 6s loop, then waiting.
  - Hover glows:
    - `.ib-saved`, `.ib-cart` and `.ib-menu` each set `--ib` (an `r,g,b` triplet) for their colour. Hover sets `color: rgb(var(--ib))` and `box-shadow: 0 0 0 1px rgba(var(--ib),.5), 0 0 22px rgba(var(--ib),.45)`.
    - `.search input` on hover and focus: border coral (dark) or blue (light), plus a soft glow.
    - `.brand:hover .brand-name`: text glow.
    - `.nav-link::after`: a gradient underline (`--grad-multi`) that grows with `scaleX` on hover. `[aria-current]` shows it always and drops the old `border-bottom`.
    - `.topbar a:hover`: text glow.
  - `.topbar-left b`: `background: var(--grad-live)`, `background-size: 200%`, clipped to the text, with keyframes `hdrFlow` at 8s linear infinite.
  - `@media (prefers-reduced-motion:reduce)`: `.hdr-idle`, `.hdr-line::after` and `.topbar-left b` get `animation:none`, and `.hdr-idle` gets a fixed position.
- [ ] **Step 5: Run** `npm test`. Expected: all checks pass.
- [ ] **Step 6: Browser check** on `shop.html` and `track.html`, in dark and light, at 1280 and 390 wide:
  - Idle light drifts. The shimmer runs about every 6s. The delivery text flows.
  - The mouse over the header lights it and the bottom line under the pointer.
  - Each icon glows in its colour.
  - The mega menu opens fully and is clickable. Search suggestions show above everything.
  - With emulated reduced motion, nothing moves on its own.
  - On a phone the idle effects show and the layout is unchanged.
  - No console errors.

### Task 3: Docs

- [ ] **Step 1:** Add one line to `EDIT-GUIDE.md`: the homepage uses the glass bar instead of the header, and turning the showroom off brings the header back.
- [ ] **Step 2:** Run `npm test`. Expected: all checks pass.
