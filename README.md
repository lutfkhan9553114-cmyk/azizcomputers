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
- Categories and brands with no products are hidden automatically.
- After changing products, run `npm run sitemap` and commit `sitemap.xml`.

`npm test` will tell you if something is wrong (duplicate ids, sale price higher than price, unknown brand, missing image...).

## 4. Card payments (Stripe) and order alerts

Set these in Render → Environment (or in a local `.env`):

| Variable | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_live_...` (required) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` from the webhook you create below (strongly recommended) |
| `RESEND_API_KEY`, `NOTIFY_EMAIL`, `NOTIFY_FROM` | optional: email yourself every paid order via resend.com |
| `NOTIFY_WEBHOOK_URL` | optional: Slack / Discord / Zapier incoming-webhook URL for order alerts |

**Set up order alerts (one-time):** Stripe Dashboard → Developers → Webhooks → Add endpoint →
URL `https://azizcomputers.onrender.com/api/stripe-webhook`, event `payment_intent.succeeded`.
Copy the signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`. From then on every paid card
order — even if the customer closes the tab — is logged and sent to your email / Slack with the
customer's name, phone, address and items. Without this you only see orders in the Stripe dashboard.

The publishable key (`pk_live_...`) in `stripe-integration.js` is meant to be public.
Render's free plan sleeps when idle; the checkout page wakes it automatically, but a paid Render
plan removes the delay.

## 5. Other orders

Cash on delivery, bank transfer, pay at shop and card-on-delivery orders open WhatsApp with the full
order pre-written (number set by `whatsapp` in `config.js`, the only place it is defined).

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
