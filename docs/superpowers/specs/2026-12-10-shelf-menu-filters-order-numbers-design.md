# Shelf photos, menu, filters and order numbers

Date: 2026-12-10. Status: approved by the owner ("Yes, build all four").

## 1. No white box behind a new laptop on the wall

- Cause: a laptop ticked for the wall (`shelf: true`) without a cut-out in
  `assets/images/shelf/<id>.webp` falls back to its product photo, which has a
  white background, shown on a white card.
- Fix: when the cut-out file is missing, the wall makes the cut-out itself in
  the visitor's browser from the product photo. It is the same method as
  `tools/shelf-photos.py`: flood-fill the near-white background from the photo's
  border, soften the edge, trim, and draw the result as a see-through image.
  Amazon (`m.media-amazon.com`) and Shopify (`cdn.shopify.com`) photos allow
  this; we checked that Amazon sends `Access-Control-Allow-Origin: *`.
- If the photo can't be read (the host refuses) or has no plain white
  background, the laptop keeps today's lit-card fallback.
- `npm run shelf-photos` still makes a sharper, saved cut-out and stays the
  better option. It's no longer required.

## 2. Menu drawer

- Each main link (Home, Shop all, Deals, New arrivals, Saved items, Track your
  order) is a rounded box with its own coloured round icon and a chevron. On
  hover or focus it glows in its colour and slides a little.
- Categories are a two-column grid of tiles with round icons.
- Brands show their real logos (`brandLogos` / `brandLogosDark`) in circles and
  link to the shop filtered by brand.
- The header has the store logo in a gradient ring, the name and a round close
  button.
- The light/dark switch is a two-way toggle showing both choices.
- The phone number and a WhatsApp button sit at the bottom.
- When the drawer opens, items slide in one after another.
- Colours: dark theme gold, coral and violet on black; light theme blue,
  violet, pink and amber on white.
- Reduced motion: no slide-in; hover glows stay.

## 3. Shop filters

- Each category and brand choice is a rounded chip with a round icon (category
  icon, or brand logo, or the brand's initials when there's no logo) and a
  count bubble.
- Brands are a two-column grid.
- A chosen chip glows and its circle fills with the gradient and a tick.
- The panel header shows "N on" when filters are active, and "Clear all" is a
  pill.
- A gradient line runs along the panel's top edge.
- "In stock only" and "On offer only" become switches.
- The price boxes are restyled.
- The real checkboxes stay underneath, so the existing filtering, keyboard use
  and screen readers keep working.

## 4. Order numbers AZ-AX001, AZ-AX002 …

- Numbers count up from AZ-AX001. After AZ-AX999 comes AZ-AX1000.
- Counting uses the Upstash database (`UPSTASH_REDIS_REST_URL` / `_TOKEN`).
  Without it the server forgets everything on a restart, so it keeps making
  random numbers (as today) to never give two orders the same number. The
  orders desk says which mode is on.
- If the database fails at the moment of an order, that order gets a random
  number rather than being lost.
- Card payments get their number when the payment goes through (webhook or
  receipt page, whichever is first), so declined cards don't use numbers. The
  same payment always gets the same number. The Stripe payment's description and
  metadata are updated to the number.
- Checkout orders (cash on delivery, bank transfer and the rest): the browser no
  longer makes the number.
  - "Place order" sends the order to the server first and shows "Placing your
    order…".
  - The answer brings the number; the confirmation screen then shows it, the
    Track button and a "Send on WhatsApp" button whose message includes the
    number.
  - If the server hasn't answered after about 15 seconds (Render waking up),
    the screen offers "Send on WhatsApp now" without a number and keeps
    waiting; the number appears when it arrives.
  - If the server can't be reached at all, WhatsApp is the way to send the
    order, as today.
  - A retry of the same order (same request id) gets the same number and isn't
    saved twice.
- The cart's quick "Order on WhatsApp" button never reaches the server: its
  message has no order number.
- Old orders keep their numbers. The tracking page accepts "AX001", "ax001" and
  "AZ-AX001", and its examples show AZ-AX001.

## Must hold

- `npm test` passes. Existing behaviour without the database is unchanged,
  except that new browsers no longer send a made-up number.
- Both themes, phones, keyboard focus visible, reduced motion respected.

## Approaches considered

- Shelf: (a) cut-out in the browser, (b) a GitHub Action running the Python
  tool on every push, (c) the Product Importer making the file. (a) needs nothing
  from the owner and works the moment a laptop is ticked, so it was picked.
- Card numbers: given at "Pay" (simple, but declined cards leave gaps) or at
  success (no gaps). At success was picked, because the owner wants the number
  to follow the count of orders.
- Checkout numbers: WhatsApp first with a browser-made number (today; can't
  count), or server first and then WhatsApp with the real number (one more
  tap). The second was picked.
