# Aziz Computers — store website

A static storefront (HTML/CSS/JS, no framework) plus a small Node/Express backend
(`server.js`) that takes card payments through Stripe.

```
index.html  shop.html  product.html  checkout.html  success.html
contact.html  about.html  privacy.html  terms.html  returns.html  404.html
robots.txt  sitemap.xml  CNAME

assets/js/config.js            ► business details, hours, payment methods, banners
assets/js/products.js          ► the product catalogue
assets/js/app.js               engine: cart, search, header/footer
assets/js/pages.js             page logic
assets/js/stripe-integration.js  card form on checkout
server.js                      backend: prices the cart, creates Stripe payments, order alerts
tools/generate-sitemap.js      rebuilds sitemap.xml from your products
tools/localize-images.js       downloads externally hosted product images into your site
test/smoke.js                  automatic checks (npm test)
```

## 1. Running it

```bash
npm install
cp .env.example .env     # then fill in your keys (see section 4)
npm start                # http://localhost:4242
npm test                 # 33 checks, no Stripe account needed
```

Static pages also work by just opening `index.html`, but card payments need the server.

## 2. Prices, VAT and delivery

Every price in `products.js` is in AED and **excludes VAT**. The cart and checkout add
`vatRate` (5%) on top of `items + delivery` and show it as a separate "VAT (5%)" line; the total is
`items + delivery + VAT`.
The browser (`app.js`) and the server (`server.js`) use the same rule, and the server
always recalculates the total itself — it only trusts product ids and quantities from the browser.

Delivery: customers choose at checkout between

- **Normal** — "within 48–72 hours" (`normalDeliveryTime`); `deliveryFee` (AED 25), free from
  `freeDeliveryOver` (AED 500).
- **Urgent** — "within 24 hours" (`urgentDeliveryTime`); `urgentDeliveryFee` (AED 100), or
  `urgentDeliveryFeeOver` (AED 50) from AED 500. Not offered on Saturday after the 1 PM cut-off
  (`urgentCutoffByDay`) or on Sunday: the checkout hides it and `server.js` refuses it.

Customers are told a time, never a day name. Delivery days are `deliveryWeekdays`
(Monday–Saturday; orders are still taken on Sunday, with Normal delivery).
The numbers are in `config.js` (section 5); the rules are in `assets/js/delivery.js`, which the
browser and `server.js` both load, so the card total and the delivery day always match.
`terms.html` explains the rules in words; update it by hand if the numbers change.

## 3. Adding or changing products

Edit `assets/js/products.js`. Copy an existing block and change it:

- `price` is the normal price; `salePrice` is a lower price or `null` (it must be **lower** than `price`, otherwise leave it `null`).
- `brand` must match an entry in the `brands` list in `config.js`; `category` must match a category `slug`.
- `stock: 0` shows "Out of stock" and blocks buying. **Stock is not reduced automatically when someone buys** — update the number yourself.
- `group`, `groupName`, `options` tie the versions of one product together (the same phone in other storage sizes or colours): the shop then shows one card, and the customer picks the version on the product page. Every version stays its own block with its own price, stock, SKU and photos. All versions of a family need the same `group`, the same `groupName` and the same choices in `options`, and no two may be equal (`npm test` checks this). Leave the three lines out for a product with no versions. The Product Importer writes them for you.
  ```js
  group: 'iphone-18-pro-max',
  groupName: 'iPhone 18 Pro Max',
  options: { 'Storage': '512GB', 'Colour': 'Burgundy' },
  ```
- Categories with no products are hidden automatically, unless the category has `showEmpty: true` in `config.js` (Consoles, Smartphones, Pads). Brands always show.
- `gaming: true` puts a product on the Gaming page (`gaming.html`). Leave the line out for everything else.
- After changing products, run `npm run sitemap` and commit `sitemap.xml`.
- `shelf: true` puts a laptop on the laptop wall at the top of the homepage (laptops only, 3 per brand). The wall removes the photo's white background by itself, in the visitor's browser (`assets/js/cutout.js`); the first photo needs a plain white background. For a sharper picture that also loads faster, run `npm run shelf-photos`: it saves the cut-out as `assets/images/shelf/<id>.webp`. It needs Python with Pillow and numpy (`pip install pillow numpy`).

`npm test` will tell you if something is wrong (duplicate ids, sale price higher than price, unknown brand, missing image...).

## 4. Card payments (Stripe) and order alerts

Set these in Render → Environment (or in a local `.env`):

| Variable | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_live_...` (required) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` from the webhook you create below (strongly recommended) |

The alert settings (email, WhatsApp, orders desk) are in section 5.

**Stripe webhook (one-time):** Stripe Dashboard → Developers → Webhooks → Add endpoint →
URL `https://azizcomputers.onrender.com/api/stripe-webhook`, event `payment_intent.succeeded`.
Copy the signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`. Then every paid card order
reaches you even if the customer closes the tab before the receipt page. (Without it, a card order
is still recorded, but only when the customer lands on the receipt page.)

The publishable key (`pk_live_...`) in `stripe-integration.js` is meant to be public.
Render's free plan sleeps when idle; the checkout page wakes it automatically, but a paid Render
plan removes the delay.

## 5. Order alerts and the orders desk

Every order now reaches the server (`apiBase` in `config.js`), whatever the payment method:

- **Card online:** from Stripe (webhook above) and when the customer lands on the receipt page.
- **Cash on delivery, bank transfer, pay at the shop, card on delivery:** "Place order"
  sends the order to the server, which gives it its number. The customer then sees the number, a
  tracking button and **Send on WhatsApp**, with the order written out. So you hear about it even
  if they never press Send. If the server is slow to wake up (about 15 seconds), they can send the
  WhatsApp message without waiting for the number.

The server then tells you through every channel you switch on below, emails the customer, and
puts the order on the **orders desk**. Add each setting in Render → your service → Environment.
Render restarts by itself after a change.

**1. Email to you (Resend, free up to 100 a day)**
Sign up at resend.com → API Keys → Create. Set `RESEND_API_KEY` to the key and `NOTIFY_EMAIL` to
the inbox that should get orders (several: separate with commas). Each order email has the
customer, the items with photos, the total, and buttons to WhatsApp, call or map the customer.
Reply to the email to write to the customer directly.

**2. Confirmation email to the customer**
Resend only sends to other people from your own domain. In Resend → Domains → Add
`azizcomputers.com`, then add the DNS records it shows in Cloudflare → DNS, and wait until Resend
says Verified. Then set `NOTIFY_FROM` to `Aziz Computers <orders@azizcomputers.com>`. Customers who
type an email at checkout get a confirmation with their order number, items, total, how to pay and
when it arrives; their replies go to the `email` in `config.js`. To switch these off set
`CUSTOMER_EMAILS` to `off`. (At most 40 an hour, one per address every 5 minutes, so nobody can use
the order form to send mail to strangers.)

**3. WhatsApp to your phone (CallMeBot, free)**
Go to callmebot.com → "Free WhatsApp API" and follow their steps: you save their number in your
phone and send them the activation message from WhatsApp, and they reply with your API key. Set
`CALLMEBOT_PHONE` to your number with country code (e.g. `+971529135474`) and `CALLMEBOT_APIKEY`
to the key. Each order then arrives as a WhatsApp message: total, payment, urgent or not, customer,
area, items and a link to the orders desk. CallMeBot is a free outside service, not WhatsApp
itself, so a message can sometimes be late; the order's details pass through their server.

**4. The orders desk** — `https://www.azizcomputers.com/orders.html`
Set `ADMIN_KEY` to a long password only you know (16 or more characters, e.g. four random words).
Open the page, type it, and keep the page open on the shop computer or tablet (it works on phones
too; add it to the home screen). It shows every order as a docket on a rail: New → Confirmed →
Out for delivery → Delivered, with Call, WhatsApp (message already written for that step) and Map
buttons. A new order rings a counter bell (until someone touches the page), shows a desktop alert
if you switch **Desktop alerts** on, and **Keep screen on** stops the screen from sleeping. The page
is not linked anywhere and is hidden from Google; without the key it shows nothing. Ten wrong
keys from one place lock it for 15 minutes.

**5. Keep orders when the server restarts (Upstash, free)**
Without this, the desk only lists orders since the server last started (Render restarts it on
every deploy, and the free plan after it sleeps). The alerts are not affected. Sign up at
upstash.com → Create database (Redis, free, region near you) → in its REST API section copy
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` into Render.

This also turns on **counted order numbers**: AZ-AX001, AZ-AX002 … AZ-AX999, AZ-AX1000. The count is
kept in the database, so without it the server would start again at 001 after every restart; until
it is on, order numbers are random (as before). Card orders get their number when the payment goes
through, so declined cards use none. Older orders keep their numbers. The cart's quick "Order on
WhatsApp" button never reaches the server, so those messages carry no number.

**6. The customer's tracking page** — `https://www.azizcomputers.com/track.html`
Every order gets a private link to it, in the confirmation email, on the checkout and receipt
pages, and in the WhatsApp messages the desk writes. Customers without the link type their order
number and the last 4 digits of their phone (eight wrong tries lock that order's phone check for an
hour; the link keeps working). The page follows the order live from the desk: received →
confirmed → on its way → delivered, or ready to collect for shop pickups. It never shows the
phone, email or street address.

- **Sending out:** on the desk, "Send out for delivery" first asks who delivers it: a courier
  from the list in `config.js` (`couriers`) with its tracking number, "Our own driver" (no number
  needed), or "Other courier" with its name and https tracking link. You can change it later in
  the order's drawer. The tracking page then shows the courier, the number with a Copy button, and
  "Track with …", which copies the number and opens the courier's own tracking page. The customer
  also gets an "On its way" email with the same details (pickup orders get "Ready to collect").
- **Delivered:** the customer gets a "How did we do?" email with five star links. Each opens the
  tracking page with those stars already picked.
- **Reviews:** a customer can rate each thing they bought once it is delivered, with optional
  words and the name to show. You get an email, and the desk's **Reviews** button shows a count.
  Approve a review and it appears on that product's page (stars under the name and a Reviews tab,
  also in the product's Google data); Hide keeps it off the site. Until you approve it the customer
  can still change it; once approved it is locked. A product with no approved reviews shows nothing
  about reviews.

Reviews are kept the same way as orders: with Upstash (point 5) they survive restarts.

**7. "Notify me" on sold-out products**
A product with `stock: 0` shows a **Notify me** button instead of Add to cart. The customer leaves
a WhatsApp number or an email address, and you get an alert that somebody wants it. When the stock
in `products.js` goes above 0 again and you publish:

- **Email:** the customer gets a "Back in stock" email by itself, with the photo, the price and a
  link to the product (needs points 1 and 2: a verified domain and `NOTIFY_FROM`).
- **WhatsApp:** WhatsApp does not let a website write to people by itself without a paid WhatsApp
  Business API account. So the number appears on the desk under **Waiting for stock → Back in
  stock** with the message already written: one tap on WhatsApp, then Send.

Everyone is told once. **Set up Upstash (point 5) first:** publishing a new `products.js` restarts
the server, and without the database the waiting list is empty after that. At most 30 of these
emails go out per hour (`RESTOCK_EMAILS_PER_HOUR` changes it); the rest follow in the next hour.

**Check it all:** on the orders desk press **Alerts → Send a test alert**. You get a sample order
through every channel that is on (the customer email of the test comes to you), and the desk says
which ones worked. Nothing is saved.

Slack, Discord or Zapier also work: set `NOTIFY_WEBHOOK_URL` to their incoming-webhook address.
The WhatsApp number customers write to is `whatsapp` in `config.js`, the only place it is defined.

## 6. Things you must fill in yourself

- Real social links in `config.js` → `social` (empty ones are hidden).
- Real stock numbers in `products.js`.
- Product `aio-001` (Lenovo All-in-One) has its price set to a test value — set the real price and stock.
- Review `privacy.html`, `terms.html`, `returns.html` (written from your config, not by a lawyer).
- Images: ~370 product photos and the Unsplash banners are loaded from other websites. Run
  `node tools/localize-images.js` (needs internet; only for images you may use) to copy them into your site.

## 7. Deploy

Frontend: GitHub Pages (`CNAME` = `azizcomputers.com`). Backend: Render, start command `npm start`.
After deploying, place a small real test order (the minimum Stripe allows) and refund it.
