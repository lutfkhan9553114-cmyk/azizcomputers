# Header: glass bar on the homepage, pointer light everywhere else

Date: 2026-12-10. Status: short design, waiting for approval.

## Why

The owner wants the homepage to stay the showroom from top to bottom, without the
old delivery strip and big header. The other pages should have a header as
colourful and eye-catching as the rest of the site, and it should glow under the
mouse.

## Homepage (index.html)

- The delivery strip and the big header (logo, search, icons, links row) are no
  longer shown on the homepage. The side menu drawer they open stays, because the
  glass bar's menu button opens it.
- The small glass bar from the showroom (logo, search, cart, menu) serves the
  whole homepage, not only the showroom part.
- When it shows (option A, picked by the owner):
  - It is shown on the first screen until the visitor starts scrolling.
  - After that it is hidden. It slides in when the visitor scrolls up a little,
    and slides away when they scroll down.
  - On computers it also slides in when the mouse moves near the top of the
    window, and stays while the mouse is over it or its search box is open.
  - It also shows when a keyboard user tabs into it.
  - It stays hidden while the welcome screen plays.
- Dropped from the homepage, still on every other page: the "urgent delivery
  within 24 hours" line, and the live search suggestions. The glass bar's search
  goes straight to the results page. The light/dark switch, categories, deals and
  contact links are in the menu drawer.
- The floating cart button keeps its current rule: hidden while the glass bar
  shows, so the cart is always one tap away.

## Other pages (shop, product, track, about, contact, checkout, and the rest)

Direction 2, "pointer light", picked by the owner, with effects that run even
when nobody hovers.

- The header stays dark (dark theme) or white (light theme), with the same
  layout and links as now.
- Under the mouse: a soft coloured light follows the pointer across the header,
  and the gradient line along the bottom lights up beneath it.
- Each button glows in its own colour on hover: saved items pink, cart gold (blue
  in light theme), menu violet. The search box glows when hovered or in use. The
  store name glows on hover.
- Links in the row get a gradient underline that grows in on hover (taken from
  direction 1).
- The "urgent delivery" text in the top strip is written in the gradient.
- When nobody hovers (the owner's addition):
  - The coloured light drifts slowly along the header by itself, like the
    homepage wall's light when nobody points at it.
  - A shimmer runs along the bottom line every few seconds.
  - The gradient in the delivery text flows slowly.
- Colours: dark theme gold, coral and violet. Light theme blue, violet, pink and
  amber (the site's existing two gradients).

## Must hold

- Visitors with reduced motion get no drifting light, shimmer or flowing text; the
  hover glows still appear.
- Phones and tablets get the drifting light and shimmer; they have no pointer
  light.
- The moving parts use only cheap animation (moving and fading layers), so the
  header doesn't slow down pages on older phones.
- Readable text in both themes; keyboard focus stays visible.
- The existing tests keep passing.

## Approaches considered

- Header style: 1 colour strip (always-moving bright band), 2 pointer light, 3
  neon pills (loudest, reads like a gaming site). The owner picked 2 and asked
  for idle effects too.
- Phones on the homepage: A show on scroll up, B always shown, C a tap tab. The
  owner picked A.

## Left to the builder

- Exact sizes, speeds and colour strengths.
- How near the top the mouse must be (around 80px is the starting point).
- How the old header is hidden on the homepage, as long as the menu drawer,
  cart counts and theme switch keep working.

## Not part of this

- The header on other pages doesn't stay stuck to the top while scrolling. That
  was already so before this change and isn't fixed here.
