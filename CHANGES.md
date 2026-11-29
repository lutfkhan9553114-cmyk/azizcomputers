# What changed in this update (22 Nov 2026)

## Payments and server
- **Card payments fixed:** `server.js` could not read `products.js` (template-string descriptions), so every card attempt failed. It now loads the data files in an isolated VM context.
- **VAT (updated 29 Nov):** product prices are WITHOUT VAT. The cart, checkout, WhatsApp message and card payment add 5% VAT on top of items + delivery, shown as a separate "VAT (5%)" line. Site and server use the same whole-fils rule, so the totals always match.
- **Order alerts:** new Stripe webhook `/api/stripe-webhook` + email (Resend) / Slack-Discord webhook notification with customer details. Needs `STRIPE_WEBHOOK_SECRET` (README section 4).
- Long carts no longer lose line items in Stripe metadata; real payment time is returned; rate-limit memory is bounded; README/server/package files and `.md` files are not served; JSON errors; security headers.
- Checkout wakes the Render server early (free plan cold start).

## Checkout and pages
- Checkout page: restored the order summary, closed the missing `</div>`, corrected the copy that said "nothing is charged".
- Success page: uses the WhatsApp number from `config.js` (was a different number), shows the real payment time, theme matches other pages.
- Homepage theme key fixed (`aziz.theme`).
- AdSense removed from checkout, success, 404 and legal pages.
- New pages: `privacy.html`, `terms.html`, `returns.html` (linked in footer, in sitemap). Review them.
- Business name unified to "Aziz Computers".

## Catalogue and config
- Fixed 9 products whose sale price was higher than price (kept the price customers were being charged) and removed 230 fake "sales" where sale price equalled price.
- `aio-001` (priced AED 5) set to out of stock until you enter the real price.
- "New" badge limited to 12 products (was 252); brand spellings normalised; ASRock, Palit, Sapphire added; empty categories and unused brands hidden automatically.
- Opening hours made consistent (Mon–Sat 10–6, Sunday/holidays closed — **please confirm**).
- Placeholder social links and P.O. box removed; fake payment badges (Apple Pay, Tabby, Tamara) removed.

## SEO and performance
- `sitemap.xml` regenerated: all 267 real products + populated categories (`npm run sitemap`). Success page blocked in robots.txt.
- Absolute `og:image` and JSON-LD image URLs; shorter page titles for long product names; long product names clamped on cards.
- Videos 72 MB → 2.9 MB, hero/banner images 3.6 MB → ~0.3 MB.

## Not solved (needs you)
- Real stock numbers (stock is not decremented on sale).
- Real social links; real price for `aio-001`; product specs for ~149 products.
- Product photos hosted on other sites: use `tools/localize-images.js` (needs internet).
- Legal review of the policy pages.
