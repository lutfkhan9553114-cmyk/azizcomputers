# Aziz Computers — "Where do I edit this?" guide

How to use: find what you want to change in the list, open the file named, change the text, save, then follow section 0 to publish.
Line numbers are approximate (they shift when you add lines). Search for the **bold word** with Ctrl+F instead.

---

## 0. How to publish any change

1. Open the project folder in VS Code (or Notepad).
2. Edit the file, save it.
3. (Optional) Test on your computer: `npm start`, open http://localhost:4242
4. Upload to GitHub: `git add .` → `git commit -m "describe change"` → `git push`
   (or drag the changed files in the GitHub website: Add file → Upload files).
5. Wait 1–2 minutes, then refresh the site with Ctrl+F5.

Every page loads its CSS and JS with a tag like `app.js?v=tpmbw1`, which is the time of the last push. Each push changes the tag, so Cloudflare and visitors' browsers fetch the new files straight away instead of keeping old copies for up to 4 hours. This works on its own. If you ever add a page or a new script, list the files in that page's `loadAssets([...])` line, and copy the loader `<script>` from the `<head>` of any existing page. `npm test` warns you if a page loads a file without the tag.

Always edit **text between quote marks** only. Don't delete commas, quotes or brackets. Run `npm test` after editing products: it tells you if you broke something.

---

## 1. Business details → `assets/js/config.js` (top of the file)

| What you want to change | Search for | Notes |
|---|---|---|
| Shop name in header | **businessName** | |
| Legal name (footer, policies) | **legalName** | |
| Small line under the name | **tagline** | |
| Logo / favicon | **logo**, **favicon** | Replace the picture in `assets/images/` with the same file name, or change the path |
| Phone shown on the site | **phone** | e.g. `+971 52 913 5474` |
| Phone for tap-to-call | **phoneDial** | No spaces |
| WhatsApp number | **whatsapp** | Digits only, with country code, no `+`. This one number is used everywhere (header button, checkout, success page) |
| Email shown | **email** | |
| VAT number on receipts | **trn** | Your 15-digit Tax Registration Number. Once filled in, the receipt customers print after paying is titled "Tax Invoice" and shows it |
| Address lines | **address** → line1, line2, city, poBox | Leave `poBox` empty to hide it |
| Map on the Contact page | **googleMapsEmbed** | Google Maps → Share → Embed a map → copy only the `src="..."` value |
| "Open in Google Maps" link | **googleMapsUrl** | |
| **Opening hours** | **hours** | Each line: `{ day: '...', time: '...' }`. Add or delete lines freely. Example: `{ day: 'Friday', time: '2:00 PM – 6:00 PM' }` |
| Social media icons | **social** | Paste full URLs. Empty `''` hides the icon |

## 2. Money, delivery, VAT → `assets/js/config.js` (section 5)

| Change | Search for |
|---|---|
| Normal delivery fee (AED) | **deliveryFee** (25) |
| Free Normal delivery from (AED, before VAT) | **freeDeliveryOver** (500) — the top bar, cart and checkout update by themselves |
| Urgent delivery fee | **urgentDeliveryFee** (100) and **urgentDeliveryFeeOver** (50, for orders from freeDeliveryOver) |
| Delivery time customers see ("within 24 hours", "within 48–72 hours") | **urgentDeliveryTime** (`'24 hours'`) and **normalDeliveryTime** (`'48–72 hours'`, or e.g. `'1–2 days'`). Change the table in `terms.html` to match |
| Saturday cut-off (after it, and all Sunday, Urgent is hidden) | **urgentCutoffByDay** (`{ 6: 13 }` = Saturday 1 PM; 0 Sun … 6 Sat). **urgentCutoffHour** (`14` = 2 PM) is the weekday same-day dispatch time; customers are told 24 hours either way |
| Delivery days | **deliveryWeekdays** (`[1, 2, 3, 4, 5, 6]` = Monday to Saturday; Sunday off, orders still taken) |
| Minimum order | **minimumOrder** |
| Delivery sentence used when JavaScript dates are unavailable | **deliveryTime** |
| Return days | **returnWindowDays** (also change "7 days" in `returns.html`) |
| VAT rate | **vatRate** (0.05 = 5%). Prices in `products.js` are **without** VAT; the cart adds this rate on top. Set to `0` to turn VAT off |
| Payment methods on/off | **paymentMethods** → set `enabled: true` or `false` for each |
| Payment method wording | same place: `label` and `note` |
| Logos in footer | **paymentBadges** |
| Couriers offered on the orders desk when an order goes out | **couriers**. Each has a `name` and a `track` link where `{number}` is replaced by the tracking number (e.g. `'https://www.fedex.com/fedextrack/?trknbr={number}'`). A link without `{number}` just opens the courier's tracking page; the customer's page copies the number for them to paste. `own: true` marks your own driver (no number needed). Keep each `id` once orders use it |

> If you change delivery fees, the free-delivery limit, cut-offs, delivery days or VAT, the website **and** the card payment server both pick it up automatically (the server reads this same file and the rules in `assets/js/delivery.js`). Push the change to GitHub and Render redeploys.
>
> The checkout, cart, top bar countdown, product pages, WhatsApp message and order-confirmation page all work out the delivery day from these settings. **Only `terms.html` (Delivery section and its table) and `about.html` are written by hand — change the numbers there too.** `npm test` warns you if `terms.html` no longer matches.

## 3. Homepage text and look

| Change | File | Search for |
|---|---|---|
| The welcome screen, the laptop wall and the 3D box at the very top | `assets/js/config.js` | **showroom** — `enabled: false` removes all three; `intro: false` skips only the welcome screen (it shows once per visit and never to visitors who turned on "reduce motion"); `brands` is the column order on the wall; `showcase` is the product id of the laptop that comes out of the box; `title` and `text` are the words on the left of the wall (`{count}` and `{brands}` are filled in). Visitors move along the wall by scrolling down or sideways: a swipe on a phone or trackpad, dragging with the mouse, Shift + wheel, or the arrow keys |
| The header on the homepage | `assets/css/showroom.css` | The homepage has no delivery strip or big header: the small glass bar (logo, search, cart, menu) does their job, sliding in near the top or when the visitor scrolls up. Its menu holds the light/dark switch and every link. Turning the showroom off (`enabled: false` above) brings the normal header back |
| The coloured light in the header on the other pages | `assets/css/styles.css` | Section **05b HEADER LIGHT**: `--hdr-c1/2/3` are the light's colours, `--hdr-a` its strength, `--ib-saved/cart/menu` the button glows, `--grad-live` the delivery text. Each has a light-theme and a dark-theme value |
| Which laptops stand on the wall | `assets/js/products.js` | **shelf: true** on a laptop (or tick **Wall** in the Product Importer). Up to 3 per brand; a brand with none ticked has no column. The white background is removed automatically; `npm run shelf-photos` makes sharper cut-outs that load faster |
| Big headline "Components you can hold…" and paragraph | `index.html` | **hero-eyebrow** (about line 44–46) |
| Hero buttons | `index.html` | **hero-actions** |
| The 3 small boxes (Urgent delivery / Payment / Warranty) | `index.html` | **hero-stats** |
| The Gaming page (`gaming.html`) | `assets/js/products.js` + `assets/js/config.js` | Every product with **gaming: true** is on it (or tick **Gaming** in the Product Importer). The light tubes, prices and filters build themselves from those products. **gamingPage** → `startBudget` is the budget the slider starts on. The heading and text are in `gaming.html` |
| Section titles ("Shop by category", "On offer now"…) | `index.html` | the `<h2>` tags |
| The two big banners ("Custom gaming rigs", "Bulk pricing for offices") | `assets/js/config.js` | **banners** — `kicker`, `title` (wrap words in `*stars*` to light them up in colour), `text`, `cta`, `href`, `theme` (`violet` / `blue` / `emerald` / `red` / `gold`), `image` and optional `image2` (the two photos slowly take turns), and `card: { title, points }`: the 2 to 6 steps along the bottom that tick off one by one |
| The numbers band (280+ products, 4+ years, 15,000+ sold…) | `assets/js/config.js` | **storeNumbers** — `yearsInMarket`, `piecesSold`, `happyCustomers` are yours to update; `brandPartner: true` shows the "Trusted partner" block with your 3 biggest brands. 0 (or `false`) hides a block. The first four numbers are counted from the catalogue |
| The 4 selling points (first one: delivery) | `assets/js/config.js` | **usps** — `{free}` and `{cutoff}` in the text are filled in from the delivery settings |
| Top slideshow slides (picture, title, button, link) | `assets/js/config.js` | **heroCarousel** — copy one `{ ... }` block to add a slide, delete one to remove. `type: 'promo'` slides are designed from your products: they pick live photos, prices and discounts, and fill in numbers like `{maxOff}`, `{count}` and `{from}`. A slide with no matching products hides itself. `type: 'image'` / `'video'` show your own picture or clip |
| Slide speed | `assets/js/config.js` | **heroCarouselInterval** (milliseconds, 10000 = 10 s) |
| "FEATURED THIS WEEK" card beside the headline | `assets/js/products.js` + `assets/js/config.js` | Every product with **featured: true** takes a turn; **heroCardInterval** is how long each one stays (30000 = 30 s). It waits while a visitor points at it |
| Ad tiles under the hero | `assets/js/config.js` | **adBannersHero** — up to 4 tiles: `position` left / mid / right. Your picture or video is always shown whole, so any size works. Add words (`kicker`, `title`, `text`, `cta`) and `product: 'id'` for one product's live price and saving, or `products: {...}` to fill in `{count}`, `{from}`, `{maxOff}` from your stock. Put ` · ` between short facts in `text` to show them as chips. `type: 'products'` shows the product photos instead of a picture. A tile with nothing to show hides itself |
| Text panels at the sides | `assets/js/config.js` | **adSideText** (set to `null` to remove) |
| Video card in "Picked by our counter staff" | `assets/js/config.js` | **featuredVideoAd** |
| Banner under "On offer" / "Just landed" | `assets/js/config.js` | **dealsAd**, **newArrivalsAd**. `type: 'deals'` / `'new'` builds the strip from live products: the biggest discount, 3 product tiles and the tick points. `type: 'image'` shows your own picture, never cropped |
| "Look inside our top laptops" (the laptop that comes apart as you scroll) | `assets/js/config.js` | **insideLaptops** — up to 4 `{ id, theme }` (product id from products.js; theme `red` / `blue` / `emerald` / `violet` / `gold`). The parts and labels come from that laptop's own listing, so a laptop whose name doesn't list its processor, storage and screen is skipped. **insideOnProductPages**: `false` stops it showing on every laptop's own page |
| Ad strip in the middle of the shop grid | `assets/js/config.js` | **shopGridAd** — `themes` is the colour order from page to page, `points` the ticks |
| Ad strip under "Related products" on product pages | `assets/js/config.js` | **productPageAd** |
| Ad strips on About, Contact, Privacy, Terms, Returns and the "page not found" page | `assets/js/config.js` | **pageAds** — one entry per page, same options as **dealsAd**. Set one to `null` to remove it |
| "Brands we carry" ribbon above the footer (every page) | `assets/js/config.js` | **brands** — it is built from that list, with each brand's product count |
| Animations (cards appearing one by one, counting numbers, card tilt) | `assets/js/fx.js` | They switch themselves off for visitors who have "reduce motion" turned on |
| Colours (blue light theme, gold dark theme) | `assets/js/config.js` | **theme** → accent, accentDeep, gradient |
| Default light/dark, hide the toggle | `assets/js/config.js` | **defaultTheme**, **showThemeToggle** |
| Fonts, spacing, detailed styling | `assets/css/styles.css` | search the class name |

**Adding your own banner picture:** put the file in `assets/images/ADs/`, then in `config.js` set `src: 'assets/images/ADs/your-file.jpg'`. Keep images under ~300 KB (use squoosh.app to shrink them). Videos: keep under ~3 MB, use .mp4.

## 4. Products → `assets/js/products.js`

Each product is one block between `{` and `},`. Copy an existing block to add a product.

| Field | Meaning |
|---|---|
| **id** | Unique, no spaces (e.g. `lap-099`) |
| **name** | Full title |
| **slug** | Unique web address word, lowercase with dashes |
| **brand** | Must exist in the `brands` list in `config.js` |
| **category** | Must match a `slug` in the `categories` list in `config.js` |
| **subcategory** | The type inside its category, for example `'Air Cooler'` in Cooling Systems. The website makes its type buttons, filters and menu links from these words by itself, so spell the same type the same way every time. One type per product, no commas |
| **group, groupName, options** | Ties the versions of one product together, so the shop shows one card and the customer picks storage, colour, RAM and so on. See "Versions" below. Leave the lines out for a product with no versions |
| **price** | Normal price in AED, **without VAT** (5% is added in the cart) |
| **salePrice** | A **lower** price, or `null` for no sale. Never equal or higher than price |
| **images** | `['assets/images/products/photo.jpg']` — first one is the main picture |
| **shortDescription / description** | Text on the product page. Descriptions use backticks `` ` `` — keep them |
| **specifications** | The spec table on the product page |
| **stock** | How many you have. `0` = "Out of stock", can't be bought; customers see **Notify me** instead. **Does not go down automatically** — change it yourself |
| **sku** | Your stock code, unique |
| **featured** | `true` shows it in "Picked by our counter staff" (8 shown) |
| **newProduct** | `true` shows it in "Just landed" (keep to a few) |
| **shelf** | Laptops only: `true` puts it on the laptop wall at the top of the homepage (3 per brand). Leave the line out for every other product. The white background is removed automatically |
| **gaming** | `true` shows it on the Gaming page. Leave the line out for everything else |
| **whitePhoto** | `true` for a wide photo that already has a white background (most keyboards): the card stays clean white instead of showing a blurred copy behind it. Leave the line out for everything else |
| **specsFrom** | `'Icecat'` when the product was added from part numbers in the Product Importer. The product page then shows a small "Specs Icecat" link under the specifications, which Icecat's free rules ask for. Leave the line out for everything else |
| **tags** | Search words |

Daily jobs:
- **Change a price:** find the product (Ctrl+F the name or sku) → edit `price`.
- **Put on sale:** set `salePrice` lower than `price`. Remove sale: `salePrice: null`.
- **Mark sold out:** `stock: 0`. Customers can then press **Notify me**.
- **Back in stock:** set `stock` above 0 and publish. Waiting customers with an email are told by themselves; WhatsApp numbers appear on the orders desk under **Waiting for stock**, with the message written (README section 5, point 7).
- **Remove a product:** delete its whole `{ ... },` block.
- **Product `aio-001`:** still needs its real price and stock (it's set to 0 stock).

**Versions (same product, other storage, RAM or colour).** Each version is its own block, with its own price, stock, SKU and photos. Three lines tie them together:

```js
group: 'iphone-18-pro-max',          // the same in every version
groupName: 'iPhone 18 Pro Max',      // the same in every version: the name on the card
options: { 'Storage': '512GB', 'Colour': 'Burgundy' },   // what is different
```

Every version of a family needs the same choices (all with Storage and Colour, for example), and no two versions may be equal. To take a product out of its family, delete its three lines. The Product Importer fills these in when you add products, and its Excel file has them as **variantGroup** and **variantOptions**.

After any product change: run `npm run sitemap` (updates Google's list of pages), then `npm test` (checks mistakes), then publish.

## 5. Categories and brands → `assets/js/config.js` (bottom)

**The easy way:** box F, "New brands and categories", in the Product Importer adds a brand (with its logo) or a category (with its icon and picture) to this file for you. By hand:

- **categories** — name, slug, which menu column (`group`), icon. A category with no products is hidden automatically, unless it has `showEmpty: true`: then it shows as "Arriving soon" until its first product is added (Consoles, Smartphones, Pads and Printers do this).
  In the **Categories** drop-down each one gets a coloured icon tile (the same colour as its homepage tile). Pointing at it previews it on the right: its `image`, how many products, the lowest price and three top picks (featured products first, then the biggest saving). The brands row under it shows your 8 brands with the most products, and a button that opens all of them.
- **brands** — the list of allowed brand names. Spell exactly like the `brand` field in products. Every brand in the list shows on the site, also with no products yet: its page then says "arriving soon" with a WhatsApp button.
- **brandLogos**: the logo picture shown for each brand, used in the light theme. Use a logo with dark lettering on a transparent background, with no white box behind it.
- **brandLogosDark**: a copy of the logo for the dark theme, with white lettering (for example `msi-dark.svg`). Add one when a logo's lettering is black or dark. Brands left out use the same logo in both themes. A brand with no logo file shows its name instead.
- **brandLogosWithName**: brands whose logo is only a symbol, with no name in the picture (Kingston, DeepCool). The site writes the name next to these.

## 6. Pages with their own text

| Page | File | What to edit |
|---|---|---|
| About us | `about.html` | The text inside the `<p>` / `<h2>` tags |
| Contact page text | `contact.html` | Text inside tags; phone, email, hours come from `config.js` |
| Privacy policy | `privacy.html` | Text. Please have a lawyer check it |
| Terms & conditions | `terms.html` | Text (mentions 5% VAT, delivery, warranty) |
| Returns & refunds | `returns.html` | Text (7-day window) |
| "Page not found" | `404.html` | Text |
| Order confirmed page | `success.html` | Text. The delivery day (Normal or Urgent, as chosen at checkout), VAT number (TRN), business details and WhatsApp number come from `config.js` |
| Checkout page wording | `checkout.html` | Text above/below the form |
| Footer links and text, top bar ("Order now for Urgent delivery within 24 hours") | `assets/js/app.js` | Search **site-footer** or **deliveryLine** |

Not sure where a sentence lives? Search the whole folder for a few of its words (VS Code: Ctrl+Shift+F).

## 7. Google / SEO

| Change | Where |
|---|---|
| Website address | `config.js` → **siteUrl** |
| Default Google description | `config.js` → **defaultMetaDescription** |
| Page title/description of a page | `<title>` and `<meta name="description">` at top of its `.html` file |
| List of pages for Google | run `npm run sitemap` (rebuilds `sitemap.xml`) |
| Block pages from Google | `robots.txt` |
| Your domain name | `CNAME` file (one line) |

## 8. Card payments (Stripe) and order alerts

| Setting | Where | Notes |
|---|---|---|
| Secret key `sk_live_...` | **Render → your service → Environment** → `STRIPE_SECRET_KEY` | Never put it in a file or GitHub |
| Public key `pk_live_...` | `assets/js/stripe-integration.js` → **STRIPE_PUBLISHABLE_KEY** | Safe to be public |
| Backend address | `assets/js/config.js` → **apiBase** (currently `https://azizcomputers.onrender.com`) | Card payments and every other order go here. Change only if you move the server |
| Order alert secret | Render → Environment → `STRIPE_WEBHOOK_SECRET` (`whsec_...`) | Create it in Stripe → Developers → Webhooks → endpoint `https://azizcomputers.onrender.com/api/stripe-webhook`, event `payment_intent.succeeded` |
| Email to you for each order | Render → Environment → `RESEND_API_KEY`, `NOTIFY_EMAIL` | Free account at resend.com. README section 5 |
| Confirmation email to customers | Render → Environment → `NOTIFY_FROM` (`Aziz Computers <orders@azizcomputers.com>`) | Verify your domain in Resend first. `CUSTOMER_EMAILS` = `off` stops them |
| WhatsApp to your phone for each order | Render → Environment → `CALLMEBOT_PHONE`, `CALLMEBOT_APIKEY` | Free key from callmebot.com |
| **Orders desk** password | Render → Environment → `ADMIN_KEY` | Then open `/orders.html` on the site |
| Keep orders, reviews and the "Notify me" list after a restart, and count order numbers from AZ-AX001 | Render → Environment → `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Free database at upstash.com. Without it order numbers are random |
| Slack/Discord alert | Render → Environment → `NOTIFY_WEBHOOK_URL` | |
| Extra website addresses allowed | Render → Environment → `ALLOWED_ORIGINS` | Comma separated |

After changing environment variables, Render restarts the server by itself.

## 9. Images

| Image type | Folder | Notes |
|---|---|---|
| Product photos | `assets/images/products/` | Name each file clearly, use in `images: [...]` |
| Banners | `assets/images/ADs/` | |
| Brand logos | `assets/images/brands/` | |
| Logo, favicon | `assets/images/logo.png`, `favicon.png` | |
| Videos | `assets/videos/` | |

To copy all product pictures that load from other websites into your own folder, run `node tools/localize-images.js` (needs internet, only for images you may use).

## 10. Quick problem solver

| Problem | Check |
|---|---|
| My change doesn't show | Did you push to GitHub? Press Ctrl+F5. Wait 2 minutes. If an image you replaced under the same file name still shows the old one, Cloudflare is caching it: give the new image a new file name, or purge it in Cloudflare → Caching → Configuration |
| Whole site is blank | A comma, quote or bracket was deleted. Undo in the editor (Ctrl+Z), or run `npm test` |
| Card payment says "could not start" | Render → Logs. Check `STRIPE_SECRET_KEY` is set; the first request after idle can take ~60 s |
| An order came but no alert | Orders desk → **Alerts**: is that channel on? Press **Send a test alert** and read what it says. Then Render → Logs |
| Orders desk says "not switched on" | `ADMIN_KEY` is missing in Render → Environment (10 characters or more) |
| The "Waiting for stock" list is empty | Add the free Upstash database (section 8): without it the list is lost each time you publish |
| Orders desk lost older orders | Add the free Upstash database (section 8) so orders survive restarts |
| Product missing from shop | Its `category` or `brand` name has a typo; `stock` is 0; or a missing comma |
| Total looks different from server | Delivery fees / free-delivery limit / VAT are only in `config.js` (rules in `delivery.js`) — don't write them in other JavaScript files. After changing them, push so Render gets the same files |

## 11. Never edit / never upload

- `server.js` — only change if you know Node.
- `node_modules/` and `.env` — never upload to GitHub.
- `package-lock.json` — generated.

---
Also see `README.md` (technical overview) and `CHANGES.md` (what was changed in the last update).
