/* ==========================================================================
   AZIZ COMPUTERS — CENTRAL CONFIGURATION
   --------------------------------------------------------------------------
   THIS IS THE ONLY FILE YOU NEED TO EDIT FOR BUSINESS DETAILS.
   Everything below feeds the header, footer, contact page, WhatsApp
   messages, checkout totals and SEO tags automatically.
   ========================================================================== */

const storeConfig = {

  /* ---- 1. BUSINESS IDENTITY ------------------------------------------- */
  businessName: 'Aziz Computers',
  legalName: 'Aziz Uthman Computers & Requisites Trading Co. LLC',
  tagline: 'AND REQUISITES TRADING CO · DUBAI',
  shortDescription:
    'Computer hardware, components and accessories supplied to homes, offices and trade customers across the UAE.',

  /* Replace this file to change the logo: assets/images/logo.png
     Keep it square and transparent (PNG or SVG) for best results. */
  logo: 'assets/images/logo.png',
  favicon: 'assets/images/favicon.png',

  /* ---- 2. CONTACT ------------------------------------------------------ */
  phone: '+971 52 913 5474',          // shown on the site
  phoneDial: '+971529135474',         // used by tel: links — no spaces
  whatsapp: '971529135474',           // digits only, country code first, no "+" or 0
  email: 'info@azizcomputers.com',

  /* UAE VAT Tax Registration Number (15 digits). Fill it in and the receipt
     customers print after paying becomes a "Tax Invoice" that shows it.
     Leave '' and it prints as a plain "Receipt". */
  trn: '104971455100003',

  address: {
    line1: 'OFFICE 65, FLOOR 03, AL ASHRAM BUILDING',
    line2: 'BEHIND AL YOUSAF PERFUMES AL SOUQ AL KABEER BUR DUBAI',
    city: 'DUBAI',
    country: 'UNITED ARAB EMIRATES',
    poBox: ''   // not shown anywhere; add your real P.O. Box if you have one
  },

  /* Paste the "Embed a map" iframe SRC from Google Maps here.
     Google Maps -> Share -> Embed a map -> copy the src="..." value only. */
  googleMapsEmbed:
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2851.874249270878!2d55.29045757415609!3d25.26041832913945!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3e5f433e3043d3b9%3A0x4cd5f4f8c9b62167!2sAshram%20Building%20-%20Al%20Souq%20Al%20Kabeer%20-%20Al%20Fahidi%20-%20Dubai%20-%20United%20Arab%20Emirates!5e1!3m2!1sen!2s!4v1793542157016!5m2!1sen!2s',
  googleMapsUrl: 'https://maps.app.goo.gl/5Bpn8HPvSHrXnfBn6',

  /* ---- 3. OPENING HOURS ------------------------------------------------ */
  hours: [
    { day: 'Monday – Saturday', time: '10:00 AM – 09:00 PM' },
    { day: 'Sunday & public holidays', time: 'Closed' }
  ],

  /* ---- 4. SOCIAL LINKS (leave '' to hide the icon) --------------------- */
  social: {
    instagram: '',   // paste your real profile URL here to show the icon
    facebook: '',    // paste your real page URL here
    tiktok: '',
    linkedin: '',    // paste your real company URL here
    x: ''
  },

  /* ---- 5. COMMERCE SETTINGS ------------------------------------------- */
  currency: 'AED',
  currencyLocale: 'en-AE',
  vatRate: 0.05,                 // UAE VAT 5% — ADDED on top of prices in the cart / checkout
  vatIncludedInPrices: false,    // product prices in products.js are WITHOUT VAT
  minimumOrder: 0,

  /* DELIVERY — the rules themselves are in assets/js/delivery.js; the cart,
     checkout, top bar, product page, order confirmation and the card
     payment server all read these numbers. Times are Dubai time.
     Customers are told a time, never a day name:
       Normal: "within 48–72 hours".
       Urgent: "within 24 hours". Not offered on Saturday after the cut-off
               or on Sunday (it could not arrive sooner than Normal then):
               the checkout hides it and the card server refuses it.
     Offered in every emirate. */
  deliveryFee: 25,               // Normal delivery, AED, on orders under freeDeliveryOver
  freeDeliveryOver: 500,         // AED: Normal delivery is free from this subtotal up
  urgentDeliveryFee: 100,        // Urgent delivery, AED, on orders under freeDeliveryOver
  urgentDeliveryFeeOver: 50,     // Urgent delivery, AED, on orders from freeDeliveryOver up
  urgentDeliveryTime: '24 hours',     // what customers are told for Urgent: "within 24 hours"
  normalDeliveryTime: '48–72 hours',  // ...and for Normal: "within 48–72 hours" (or e.g. '1–2 days')
  urgentCutoffHour: 14,          // Urgent ordered before 2 PM goes out the same day...
  urgentCutoffByDay: { 6: 13 },  // ...before 1 PM on Saturday (0 Sun, 1 Mon ... 6 Sat); after it, and
                                 // all Sunday, Urgent is not offered (no delivery the next day)
  deliveryWeekdays: [1, 2, 3, 4, 5, 6],  // days you deliver: Monday to Saturday (Sunday off, orders still taken)
  deliveryTime: 'Normal delivery within 48–72 hours · Urgent within 24 hours',

  returnWindowDays: 7,

  /* COURIERS — picked on the orders desk when an order is sent out. The
     customer sees the courier and tracking number on their tracking page
     (track.html) and in the "on its way" email, with a button to the
     courier's own tracking page: {number} in "track" is replaced by the
     tracking number. Where a courier's site cannot take the number in the
     address, give its tracking page: the button copies the number first,
     so the customer only has to paste it. "own: true" = your own driver,
     no tracking number needed. Add, remove or reorder freely; the orders
     desk also has "Other courier" for anyone not on the list. */
  couriers: [
    { id: 'own',          name: 'Our own driver', own: true },
    { id: 'aramex',       name: 'Aramex',         track: 'https://www.aramex.com/ae/en/track/results?ShipmentNumber={number}' },
    { id: 'dhl',          name: 'DHL Express',    track: 'https://www.dhl.com/ae-en/home/tracking/tracking-express.html?submit=1&tracking-id={number}' },
    { id: 'fedex',        name: 'FedEx',          track: 'https://www.fedex.com/fedextrack/?trknbr={number}' },
    { id: 'ups',          name: 'UPS',            track: 'https://www.ups.com/track?loc=en_AE&tracknum={number}' },
    { id: 'emiratespost', name: 'Emirates Post',  track: 'https://www.emiratespost.ae/' },
    { id: 'smsa',         name: 'SMSA Express',   track: 'https://www.smsaexpress.com/' }
  ],

  /* Payment methods shown in the footer and on checkout.
     "online: false" means it is handled manually (COD, bank transfer, etc.)
     "online: true" = paid on the site by card through Stripe (see README). */
  paymentMethods: [
    { id: 'cod',      label: 'Cash on Delivery', note: 'Pay the driver in cash when your order arrives.', online: false, enabled: true },
    { id: 'card',     label: 'Card Online (Visa / Mastercard)', note: 'Pay securely now with Visa or Mastercard.', online: true, enabled: true },
    { id: 'transfer', label: 'Bank Transfer',    note: 'We send account details on WhatsApp after you place the order.', online: false, enabled: true },
    { id: 'store',    label: 'Pay at the Shop',  note: 'Reserve online and pay when you collect from Bur Dubai.', online: false, enabled: true },
    { id: 'con',      label: 'Pay Online on Delivery', note: 'Card machine available on delivery in Dubai and Sharjah.', online: false, enabled: true },
    { id: 'tabby',    label: 'Tabby — 4 payments', note: 'Coming soon — gateway not connected yet.', online: true, enabled: false }
  ],

  /* Badges shown in the footer only (visual trust signals). Visa and
     Mastercard show as their card marks; names with "cash" or "bank" /
     "transfer" get a matching icon; anything else shows as plain text. */
  paymentBadges: ['Cash on Delivery', 'Visa', 'Mastercard', 'Bank Transfer'],

  /* ---- 6. THEMES AND COLOURS ------------------------------------------ */
  /* The site ships with two full themes and a toggle in the top bar.
       light -> blue gradient accent on a light canvas
       dark  -> gold gradient accent on near-black (matches the logo)

     defaultTheme: 'auto' follows the visitor's device setting on their first
     visit, then remembers whatever they pick. Use 'light' or 'dark' to force
     one. Set showThemeToggle to false to hide the switch entirely. */
  defaultTheme: 'auto',
  showThemeToggle: true,

  theme: {
    light: {
      accent: '#1B4FD8',      // blue — buttons, links, highlights
      accentDeep: '#12327F',  // stronger blue for text and hovers
      gradient: 'linear-gradient(135deg, #3B7BFF 0%, #1B4FD8 55%, #12327F 100%)',
      tint: '#F2F6FF'         // faint accent background for notes and selections
    },
    dark: {
      accent: '#D9B463',      // gold — taken from the logo
      accentDeep: '#E8C87A',
      gradient: 'linear-gradient(135deg, #F0D999 0%, #D9B463 45%, #A8812C 100%)',
      tint: '#1E1A10'
    }
  },

  /* ---- 7. SITE / SEO --------------------------------------------------- */
  siteUrl: 'https://www.azizcomputers.com',   // used for canonical + OG tags

  /* Where server.js runs (Render). Card payments and every other order are
     sent here; it alerts you by email / WhatsApp and lists the order on the
     orders desk (orders.html). Use '' if the site itself is served by server.js. */
  apiBase: 'https://azizcomputers.onrender.com',
  defaultMetaDescription:
    'Buy laptops, graphics cards, processors, monitors and PC accessories in Dubai. Genuine stock, warranty, delivery to every emirate (Urgent 24-hour option) and cash on delivery.',

  /* ---- 8. HOMEPAGE PROMO BANNERS --------------------------------------
     Full-width banners, one under the other. As one scrolls into view its
     photo is unveiled, the title rises word by word and the steps in
     "card" tick themselves off one after another.
       title    wrap words in *stars* to light them up in colour
       theme    'violet' | 'blue' | 'emerald' | 'red' | 'gold' (glow + button)
       image    the photo; image2 (optional) slowly fades in and out with it
       card     { title, points: [...] } the steps along the bottom (2 to 6) */
  banners: [
    {
      kicker: 'BUILD SEASON',
      title: 'Custom gaming rigs, *assembled in-store*',
      text: 'Bring your parts list or let us spec it. Assembly, cable management and stress testing included.',
      cta: 'Talk to a builder',
      href: 'contact.html',
      theme: 'violet',
      image: 'https://images.unsplash.com/photo-1604754742629-3e5728249d73?auto=format&fit=crop&w=1600&q=70',   // a builder fitting a graphics card
      image2: 'https://images.unsplash.com/photo-1788525509032-b7aa342288d5?auto=format&fit=crop&w=1600&q=70',  // the finished rig, lit up
      card: { title: 'Your build, step by step', points: ['Parts list or full spec', 'Assembled in-store', 'Cable management', 'Stress tested'] }
    },
    {
      kicker: 'BUSINESS & TRADE',
      title: 'Bulk pricing *for offices*',
      text: 'Workstations, monitors and networking supplied with tax invoice and delivery.',
      cta: 'Request a quote',
      href: 'contact.html',
      theme: 'blue',
      image: 'https://images.unsplash.com/photo-1643199187247-b3b6009bf0bb?auto=format&fit=crop&w=1600&q=70',   // a room of new workstations
      image2: 'https://images.unsplash.com/photo-1748256467077-c75ef01579aa?auto=format&fit=crop&w=1600&q=70',  // the office up and running
      card: { title: 'Your office order', points: ['Workstations', 'Monitors', 'Networking', 'Tax invoice', 'Delivery'] }
    }
  ],

  /* ---- THE NUMBERS BAND (homepage, under "Why choose us") ------------
     The first four blocks are counted from the catalogue for you (products
     in stock, brands, emirates, categories). These four are yours: update
     the numbers as the shop grows. 0 (or false) hides that block. */
  storeNumbers: {
    yearsInMarket: 4,        // "4+  Years in the market"
    piecesSold: 15000,       // "15,000+  Pieces sold"
    happyCustomers: 5000,    // "5,000+  Satisfied customers"
    brandPartner: true       // "Trusted  Partner to top brands" (names your 3 biggest brands)
  },

  /* ---- 9. WHY CHOOSE US (homepage strip) ------------------------------ */
  usps: [
    /* {normal} / {urgent} = the delivery times, {free} = freeDeliveryOver (all from section 5) */
    { icon: 'truck',  title: 'Delivery to every emirate', text: 'Normal within {normal}, free over {free}. Urgent within {urgent}.' },
    { icon: 'shield', title: 'Genuine stock, warranty', text: 'Manufacturer warranty on every item we sell.' },
    { icon: 'cash',   title: 'Cash on delivery',        text: 'Pay when it reaches your door across the UAE.' },
    { icon: 'tools',  title: 'In-house build service',  text: 'Assembly, upgrades and repairs at the shop.' }
  ],

  /* ---- 10. TOP AD CAROUSEL (beneath the main nav bar) ------------------
     Up to 10 full-width slides that rotate on their own. Three kinds:

     A) type: 'promo' — a DESIGNED slide built from your real products.
        Photos, prices and discounts are read from products.js every time the
        page loads, so the slide is never out of date. If none of its products
        are in stock, the slide hides itself.
          theme    'gold' | 'blue' | 'violet' | 'emerald' | 'red'
          kicker   small label at the top
          title    the headline. Put *stars* around words to colour them.
          text     one supporting line
          points   up to 3 short ticks, e.g. ['Genuine stock', 'Warranty']
          cta      button text;  href  where the slide links to
          background  optional picture behind the slide (it is darkened)
          products which products to show and count:
            category  'laptops' (or a list: ['laptops', 'towers'])
            only      'deals' | 'new' | 'featured'
            match     words in the name or tags, e.g. 'gaming' or 'rtx 5080, rtx 5090' (any of them)
            ids       exact product ids instead, e.g. ['gpu-004', 'lap-001']
            sort      'discount' | 'price' | 'price-high' | 'featured'
            show      how many product photos (1 to 3)
        Live numbers you can use in title / text / cta:
          {maxOff} biggest discount %   {deals} how many on offer
          {count}  how many products    {from}  lowest price, e.g. AED 1,269
          {brands} e.g. "HP, Lenovo and Dell"
        A slide that would say "0" (e.g. "up to 0% off") is left out.

     B) type: 'image' — your own picture, shown whole (never cropped) over a
        blurred copy of itself. Best size: 1600 x 500 px. Add fit: 'cover'
        to fill the slide edge to edge instead (may trim the edges).
          src, alt, href, and optional kicker / title / cta written over it

     C) type: 'video' — src: an .mp4, poster: a still picture, plus the same
        fields as an image. */
  heroCarouselInterval: 8000, // ms between automatic slide changes
  /* the "FEATURED THIS WEEK" card beside the big headline: every product
     with featured: true (products.js) takes a turn, this many ms each */
  heroCardInterval: 15000,    // 15000 = 15 seconds
  heroCarousel: [
    { type: 'promo', theme: 'violet', kicker: 'GAMING LAPTOPS',
      title: 'Play at *full speed*, take it anywhere',
      text: '{count} gaming laptops by {brands}, starting at {from}.',
      points: ['RTX graphics', 'Urgent 24-hour delivery', 'Full warranty'],
      cta: 'Shop gaming laptops', href: 'gaming.html?type=laptops',
      background: 'assets/images/gaming-laptop-ad.jpg',
      products: { category: 'laptops', match: 'gaming', sort: 'featured', show: 3 } },

    { type: 'promo', theme: 'gold', kicker: 'DEAL OF THE WEEK',
      title: 'Up to *{maxOff}% off* graphics cards',
      text: '{deals} cards on offer right now, from {from}. Genuine stock with warranty.',
      points: ['Gaming and workstation cards', 'Cash on delivery'],
      cta: 'See the {deals} deals', href: 'shop.html?category=graphics-cards&deals=1',
      products: { category: 'graphics-cards', only: 'deals', sort: 'discount', show: 3 } },

    { type: 'promo', theme: 'blue', kicker: 'JUST LANDED',
      title: '*{count} new* laptops and PCs on the shelf',
      text: 'Fresh stock from {brands}, starting at {from}.',
      points: ['OLED and 2-in-1 models', 'Windows 11 ready'],
      cta: 'See what\'s new', href: 'shop.html?new=1',
      products: { only: 'new', sort: 'price-high', show: 3 } },

    { type: 'promo', theme: 'emerald', kicker: 'IN-STORE BUILD SERVICE',
      title: 'Your custom PC, *built while you wait*',
      text: 'Pick from {count} RTX 50-series cards and we do the rest: assembly, cable management, stress test.',
      points: ['Tested before it leaves', 'Upgrades and repairs'],
      cta: 'Talk to a builder', href: 'contact.html',
      products: { category: 'graphics-cards', match: 'rtx 5050, rtx 5060, rtx 5070, rtx 5080, rtx 5090', sort: 'price-high', show: 3 } },

    { type: 'promo', theme: 'red', kicker: 'BUSINESS & TRADE',
      title: 'Equip your whole office on *one VAT invoice*',
      text: 'Business laptops and desktops from {from}, supplied with a VAT invoice and delivery.',
      points: ['Bulk pricing', 'ThinkPad, EliteBook, Dell'],
      cta: 'Request a quote', href: 'contact.html',
      products: { category: ['laptops', 'towers'], match: 'business, thinkpad, elitebook, thinkbook, probook, latitude', sort: 'featured', show: 3 } }

    /* Your own picture instead (shown whole, never cropped):
    { type: 'image', src: 'assets/images/ADs/my-banner.jpg', alt: 'Describe the picture', href: 'shop.html' }, */
  ],

  /* ---- 11. AD TILES BENEATH THE HERO -----------------------------------
     Up to 4 tiles: a tall one on the left, one or two wide ones stacked in
     the middle, and a tall one on the right. On phones the wide tiles take
     a full row each and the two tall ones sit side by side.
       position: 'left', 'mid' or 'right'
       type: 'image' (src) | 'video' (src, poster) | 'products' (photos of the
         products themselves, picked by "products" below)
       Your pictures and clips are always shown whole, at their own shape,
       so any size works. A video only downloads and plays while it is on
       screen, and has a pause button.
       theme: 'gold' | 'blue' | 'violet' | 'emerald' | 'red'
       kicker, title, text, cta, href, alt: the words and the link. Put
         *stars* round words to light them up. Separate short facts in
         "text" with ' · ' to show them as chips. Leave the words out to
         show only the picture.
       product: 'id' - a tile about one product: its name, live price and
         saving are added, and it links to that product. Hidden if it sells out.
       products: { category, only, match, sort, show } - a tile about a group
         (same options as the carousel): {count} {from} {maxOff} {deals}
         {brands} in the words are filled in from products.js. A tile whose
         number would be 0, or with no products in stock, hides itself.
       points: up to 3 short ticks (tall tiles, bigger screens only).
       A tall picture or video tile with "products" also lists its top
       products (the first "show" of them, as many as fit). */
  adBannersHero: [
    { position: 'left', type: 'image', theme: 'blue', alt: 'HP Victus gaming laptop',
      src: 'assets/images/ADs/left-add.jpg',
      kicker: 'Game ready', title: 'Gaming laptops from *{from}*', text: '{count} models in stock',
      points: ['Genuine stock, full warranty', 'Urgent 24-hour delivery option'],
      cta: 'Shop gaming', href: 'gaming.html?type=laptops',
      products: { category: 'laptops', match: 'gaming', sort: 'discount', show: 3 } },
    { position: 'mid', type: 'image', theme: 'violet', alt: 'ASUS ROG Strix G16 with RTX 5060',
      src: 'assets/images/ADs/upper-add.jpg',
      product: 'B0DZZWMB2L', text: 'RTX 5060 · Core i7-14650HX · 16 GB DDR5 · 1 TB SSD', cta: 'View deal' },
    { position: 'mid', type: 'video', theme: 'gold', alt: 'Gaming laptop in use',
      src: 'assets/videos/laptop-ad.mp4', poster: 'assets/images/ADs/laptop-ad-poster.jpg',
      kicker: 'Laptop deals', title: 'Up to *{maxOff}% off* laptops', text: '{deals} laptops on offer, from {from}',
      cta: 'Shop the deals', href: 'shop.html?category=laptops&deals=1',
      products: { category: 'laptops', only: 'deals' } },
    { position: 'right', type: 'products', theme: 'emerald',
      kicker: 'Graphics cards', title: '*{count}* graphics cards in stock', text: 'Every budget, from {from}',
      points: ['Genuine stock, full warranty', 'Tested before dispatch'],
      cta: 'Shop GPUs', href: 'shop.html?category=graphics-cards',
      products: { category: 'graphics-cards', sort: 'discount', show: 3 } }
  ],

  /* ---- 11b. TEXT PANELS IN THE MARGIN BESIDE THE BANNER ROW ------------
     The banner row above is capped at 900px, so on wide screens there is
     empty space either side of it. These optional panels fill that space
     with a short written message instead of another image — good for a
     tagline, a guarantee, or a short pitch. They disappear on narrower
     screens (there isn't room), leaving just the banner row.
     Set either side (or both) to null to leave that space empty. */
  adSideText: {
    left: {
      kicker: 'WHY BUY FROM US',
      title: 'Every part, tested before it leaves the shop',
      text: 'No sealed-box gambles — we check it works, then we box it for you.',
      cta: 'Read more', href: 'about.html'
    },
    right: {
      kicker: 'NEED HELP CHOOSING',
      title: 'Tell us your budget and workload',
      text: 'Message us on WhatsApp and we will put a build together for you.',
      cta: 'Chat with us', href: '' // leave blank to open WhatsApp automatically
    }
  },

  /* ---- 12. VIDEO AD INSIDE "Picked by our counter staff" ---------------
     Takes one card's place in that grid (8 products becomes 7 + this ad).
     Set to null to turn it off and show 8 products instead. */
  featuredVideoAd: {
    title: 'This month\'s counter pick',
    text: 'Ask us about it in-store or on WhatsApp — stock moves fast.',
    cta: 'Ask on WhatsApp',
    href: '', // leave blank to open WhatsApp automatically, or set a product/shop link
    poster: 'https://images.unsplash.com/photo-1587202372634-32705e3bf49c?auto=format&fit=crop&w=800&q=70',
    src: 'assets/videos/featured-ad.mp4'
  },

  /* ---- 13. "On offer" / "Just landed" AD STRIPS ------------------------
     One banner plus a short line of text beneath each section.
     Set either to null to turn it off.
       type: 'deals' or 'new' — a DESIGNED strip built from your products:
         the biggest discount (or "New"), a headline, three product tiles with
         prices and a button. It skips the products already shown in the grid
         just above it. Optional: theme, kicker, title, subtitle, cta, href,
         points (up to 3 short ticks), products (same options as the
         carousel), with the same {numbers}.
       type: 'image' — your own picture, shown whole at its own shape (never
         cropped). Any width works; a wide strip like 1600 x 245 px is ideal.
       text — the small line shown under the strip. */
  dealsAd: {
    type: 'deals', theme: 'gold', href: 'shop.html?deals=1',
    points: ['Genuine stock, full warranty', 'Cash on delivery'],
    text: 'Prices change the moment stock changes — check back often for the best price on the day.'
  },
  newArrivalsAd: {
    type: 'new', theme: 'blue', href: 'shop.html?new=1',
    points: ['Full warranty', 'Delivery to every emirate'],
    text: 'New lines land every month — follow us on Instagram to see them the day they arrive.'
  },
  /* Your own picture instead, e.g. the HP banner (shown whole, not cropped):
  newArrivalsAd: {
    type: 'image', href: 'shop.html?new=1', alt: 'HP Spectre x360 banner',
    src: 'assets/images/Hp-banner.jpg',
    text: 'New lines land every month.'
  } */

  /* ---- 14. "LOOK INSIDE" — EXPLODED LAPTOPS ---------------------------
     The homepage section where a laptop comes apart as the visitor scrolls,
     each part labelled from that laptop's own listing (processor, graphics,
     memory, storage, screen...). Up to 4 laptops, picked with the tabs.
       id     the product id from products.js
       theme  'gold' | 'blue' | 'violet' | 'emerald' | 'red' (its glow colour)
     A laptop that is sold out, or whose name doesn't say enough about its
     parts, is skipped. With none left, the section hides itself.
     insideOnProductPages: also show it on the page of every laptop whose
     listing names its parts (false to turn that off). */
  insideLaptops: [
    { id: 'B0DZZWMB2L', theme: 'red' },     // ASUS ROG Strix G16 (2025)
    { id: 'B0FP3XNKG7', theme: 'blue' },    // Lenovo Legion 5 15IRX10 (OLED, i7-14700HX, 32 GB)
    { id: 'B0FWCQ2B6J', theme: 'emerald' }  // Dell Alienware 16X Aurora
  ],
  insideOnProductPages: true,

  /* ---- 14b. THE SHOWROOM AT THE TOP OF THE HOMEPAGE -------------------
     First visit in a browser session: a welcome screen with the crest and
     the name, then the view flies through the "A" onto the laptop wall.
     The wall moves as the visitor scrolls down, or sideways: a swipe on a
     phone or trackpad, dragging with the mouse, Shift + wheel, or the
     arrow keys. One column per brand, three shelves each, then the 3D
     showcase where the laptop below comes out of its box and comes apart.

     Which laptops stand on the wall: tick them in products.js with
       shelf: true,
     (or the "Wall" tick in the Product Importer). Up to 3 per brand, in
     the order they appear in products.js; a sold-out laptop leaves the
     wall by itself, and a brand with none ticked has no column. After
     ticking a new one, make its see-through photo:  npm run shelf-photos
       enabled    false hides the whole showroom (welcome screen included)
       intro      false skips the welcome screen
       brands     the column order (other ticked brands follow at the end)
       showcase   the product id of the laptop in the 3D showcase
       title, text  the words on the left of the wall; {count} and
                  {brands} become the number of laptops and brands */
  showroom: {
    enabled: true,
    intro: true,
    brands: ['Apple', 'Asus', 'MSI', 'Lenovo', 'HP', 'Dell', 'Acer', 'Razer'],
    showcase: 'B0F8HLG93M',            // ASUS ROG Strix G18 (G815LW)
    title: 'Welcome to the store.',
    text: 'Walk along our laptop wall: {count} machines from {brands} brands, picked at the counter and in stock in Bur Dubai today.'
  },

  /* ---- 14b. THE GAMING PAGE (gaming.html) ------------------------------
     It shows every product with gaming: true in products.js (the "Gaming"
     tick in the product importer). startBudget: where the budget slider
     stands when the page opens, in AED, per category. */
  gamingPage: {
    startBudget: { 'laptops': 6000, 'graphics-cards': 3000 }
  },

  /* ---- 15. ADS ON THE OTHER PAGES --------------------------------------
     Designed strips built from your products, like the ones on the homepage
     (same options as section 13: theme, kicker, title, subtitle, cta, href,
     points, products, with the same {numbers}). Set one to null to remove it.

     shopGridAd      a strip across the shop grid after the 8th product: the
                     deals of the category being browsed. Its colour changes
                     from page to page through "themes".
     productPageAd   under "Related products": deals in the same category.
     pageAds         at the bottom of the other pages. A page can have a list
                     of strips: pageAds.about: [ {...}, {...} ]. */
  shopGridAd: {
    themes: ['violet', 'emerald', 'red', 'gold', 'blue'],
    points: ['Genuine stock, full warranty', 'Cash on delivery']
  },
  productPageAd: {
    theme: 'violet',
    points: ['Genuine stock, full warranty', 'Urgent 24-hour delivery']
  },
  pageAds: {
    about: {
      type: 'deals', theme: 'red', kicker: 'GAMING LAPTOPS', href: 'gaming.html?type=laptops',
      title: 'Gaming laptops from *{from}*', subtitle: '{count} models by {brands}',
      cta: 'Shop gaming laptops', points: ['RTX graphics', 'Full warranty'],
      products: { category: 'laptops', match: 'gaming', sort: 'discount' }
    },
    contact: {
      type: 'deals', theme: 'emerald', kicker: 'GRAPHICS CARDS', href: 'shop.html?category=graphics-cards',
      title: '*{count}* graphics cards in stock', subtitle: 'Every budget, from {from}',
      cta: 'Shop graphics cards', points: ['Tested before dispatch', 'Cash on delivery'],
      products: { category: 'graphics-cards', sort: 'discount' }
    },
    terms: { type: 'deals', theme: 'gold', href: 'shop.html?deals=1', points: ['Genuine stock, full warranty', 'Cash on delivery'] },
    privacy: { type: 'new', theme: 'blue', href: 'shop.html?new=1', points: ['Full warranty', 'Delivery to every emirate'] },
    returns: { type: 'deals', theme: 'violet', href: 'shop.html?deals=1', points: ['7-day replacement on faulty items', 'Cash on delivery'] },
    notFound: { type: 'deals', theme: 'red', href: 'shop.html?deals=1' }
  }
};

/* ==========================================================================
   CATEGORIES
   Add, remove or reorder freely. "slug" must match the category slug used
   in assets/js/products.js. "icon" picks one of the inline SVGs in app.js.
   "group" controls which column it appears in inside the mega menu.
   A category with no products yet hides itself; add showEmpty: true to show
   it anyway, marked "Arriving soon", until its first product is added.
   ========================================================================== */
const categories = [
  { slug: 'laptops',        name: 'Laptops',          group: 'Systems',     icon: 'laptop',   featured: true,
    image: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=500&q=70' },
  { slug: 'desktops',       name: 'Desktop PCs',      group: 'Systems',     icon: 'desktop',  featured: true,
    image: 'https://images.unsplash.com/photo-1587831990711-23ca6441447b?auto=format&fit=crop&w=500&q=70' },
  { slug: 'graphics-cards', name: 'Graphics Cards',   group: 'Components',  icon: 'gpu',      featured: true,
    image: 'https://images.unsplash.com/photo-1591488320449-011701bb6704?auto=format&fit=crop&w=500&q=70' },
  { slug: 'processors',     name: 'Processors',       group: 'Components',  icon: 'cpu',      featured: true,
    image: 'https://images.unsplash.com/photo-1555617981-dac3880eac6e?auto=format&fit=crop&w=500&q=70' },
  { slug: 'motherboards',   name: 'Motherboards',     group: 'Components',  icon: 'board',    featured: false,
    image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=500&q=70' },
  { slug: 'memory',         name: 'Memory (RAM)',     group: 'Components',  icon: 'ram',      featured: true,
    image: 'https://images.unsplash.com/photo-1562976540-1502c2145186?auto=format&fit=crop&w=500&q=70' },
  { slug: 'storage',        name: 'Storage & SSDs',   group: 'Components',  icon: 'ssd',      featured: true,
    image: 'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=500&q=70' },
  { slug: 'power-supplies', name: 'Power Supplies',   group: 'Components',  icon: 'power',    featured: false,
    image: 'https://images.unsplash.com/photo-1587202372634-32705e3bf49c?auto=format&fit=crop&w=500&q=70' },
  { slug: 'cooling-systems', name: 'Cooling Systems', group: 'Components',  icon: 'fan',      featured: true,
    image: 'assets/images/cooling-systems.svg' },
  { slug: 'cases',          name: 'PC Cases',         group: 'Components',  icon: 'case',     featured: false,
    image: 'https://images.unsplash.com/photo-1593640408182-31c70c8268f5?auto=format&fit=crop&w=500&q=70' },
  { slug: 'gaming-pc',      name: 'Gaming Setups',     group: 'Systems',     icon: 'cpu',      featured: true,
    image: 'https://images.unsplash.com/photo-1696710257827-75e2e5954059?q=80&w=774&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D' },
  { slug: 'consoles',       name: 'Consoles',         group: 'Systems',     icon: 'gamepad',  featured: true,  showEmpty: true,
    image: 'assets/images/consoles.svg' },
  { slug: 'smartphones',    name: 'Smartphones',      group: 'Mobile',      icon: 'smartphone', featured: true, showEmpty: true,
    image: 'assets/images/smartphones.svg' },
  { slug: 'pads',           name: 'Pads',             group: 'Mobile',      icon: 'tablet',   featured: true,  showEmpty: true,
    image: 'assets/images/pads.svg' },
  { slug: 'monitors',       name: 'Monitors',         group: 'Peripherals', icon: 'monitor',  featured: true,
    image: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=500&q=70' },
  { slug: 'keyboards',      name: 'Keyboards',        group: 'Peripherals', icon: 'keyboard', featured: false,
    image: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=500&q=70' },
  { slug: 'mice',           name: 'Mice',             group: 'Peripherals', icon: 'mouse',    featured: false,
    image: 'https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=500&q=70' },
  { slug: 'headsets',       name: 'Headsets',         group: 'Peripherals', icon: 'headset',  featured: true,
    image: 'assets/images/headsets.svg' },
  { slug: 'printers',       name: 'Printers',         group: 'Peripherals', icon: 'printer',  featured: true,  showEmpty: true,
    image: 'assets/images/printers.svg' },
  { slug: 'accessories',    name: 'Accessories',      group: 'Peripherals', icon: 'bag',      featured: true,
    image: 'assets/images/accessories.svg' },
  { slug: 'towers',        name: 'Desktop Towers',    group: 'Systems',    icon: 'case',     featured: false,
    image: 'https://images.unsplash.com/photo-1755182528946-1dad8a79f44d?q=80&w=774&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D' },
  { slug: 'mobile-workstation', name: 'Mobile Workstation', group: 'Systems', icon: 'laptop',  featured: false,
    image: 'https://sm.pcmag.com/pcmag_uk/guide/t/the-best-m/the-best-mobile-workstations-for-2026_heft.jpg' },
  { slug: 'docking-station',    name: 'Docking Station',      group: 'Systems', icon: 'desktop',     featured: true,
    image: 'assets/images/docking-station.jpg' }
];

/* ==========================================================================
   BRANDS — used by the menus, the shop filters and the "Brands we carry" strip.
   Every brand here shows on the site, also before it has any products.
   ========================================================================== */
// Plain string array for product filtering logic — don't remove entries from
// here without also removing them from brandLogos below.
const brands = [
  'HP', 'Lenovo', 'Acer', 'Dell', 'Asus', 'MSI', 'NVIDIA', 'ASRock', 'Palit', 'Sapphire',
  'Microsoft', 'Apple', 'Samsung', 'Zotac', 'Gigabyte', 'PNY', 'LogiTech', 'Razer', 'Epson',
  'Canon', 'Brother', 'Cisco', 'Sony', 'Dyson', 'Realme', 'XIAOMI', 'SanDisk', 'Seagate',
  'WD', 'Kaspersky', 'Google', 'Zebra', 'JBL', 'Huawei', 'AULA', 'Keychron', 'GravaStar',
  'Royal Kludge', 'Ajazz', 'Epomaker', 'NuPhy', 'SteelSeries', 'Wooting', 'Corsair',
  'Attack Shark', 'Rapoo',
  'InnoView', 'KEFEYA', 'Z Z-Edge', 'GeeekPi', 'UPERFECT', 'LG', 'Blackview', 'BenQ',
  'ARZOPA', 'DAHUA', 'JSAUX', 'Aesno', 'MT-VIKI', 'CRUA', 'MAGICRAVEN', 'Great voell', 'KTC',
  'Teamgee', 'KOORUI', 'cocopar', 'Yodoit', 'XUNDEFINED', 'ViewSonic', 'eufy Security',
  'Thrustmaster', 'PXN', 'K Gaming', 'Kisonli', 'Mowsil', 'Intel', 'AMD', 'Crucial', 'Kingston',
  'Transcend', 'TeamGroup', 'TIMETEC', 'ADATA', 'Lexar', 'Apacer', 'GSkill', 'Synology', 'HIKSEMI',
  'Toshiba', 'XPG', 'GameMax', 'EVGA', 'NZXT', 'Thermaltake', 'Fractal', 'FSP', 'AZTECH',
  'Cooler Master', 'DeepCool', 'Lian Li', 'be quiet!', 'Silverstone', 'Xigmatek', 'Zalman',
  'Raidmax', 'Tryx', 'Noctua', 'Cougar', 'AeroCool',
  'Promate', 'Havit', 'Port', 'Powerology', 'UGREEN', 'LINKCOMN', 'j5create', 'Philips',
  'Genuine', 'TP-Link', 'Targus', 'LDNIO', 'Belkin', 'Unitek',
  'POWER LAP',
  'D-Link', 'Reolink', 'PeopleLink', 'AOSU',
  'Phanteks', 'WIN', 'GAMDIAS', 'Hyte'
];

/* Logo shown in the homepage "Brands we carry" strip, keyed by the exact
   name used in the `brands` array above. Drop your logo files into
   assets/images/brands/ and point to them here — PNG or SVG, transparent
   background, roughly the same visual weight/size across all of them so the
   row lines up. Any brand left out of this map (or given an empty string)
   falls back to its name shown as plain text, so you can add logos
   gradually. */
const brandLogos = {
  'HP': 'assets/images/brands/hp.svg',
  'Lenovo': 'assets/images/brands/lenovo.svg',
  'Acer': 'assets/images/brands/acer.svg',
  'Dell': 'assets/images/brands/dell.svg',
  'Asus': 'assets/images/brands/asus.svg',
  'MSI': 'assets/images/brands/msi.svg',
  'NVIDIA': 'assets/images/brands/nvidia.svg',
  'Microsoft': 'assets/images/brands/microsoft.svg',
  'Apple': 'assets/images/brands/apple.svg',
  'Samsung': 'assets/images/brands/samsung.svg',
  'Zotac': 'assets/images/brands/zotac.svg',
  'Gigabyte': 'assets/images/brands/gigabyte.svg',
  'PNY': 'assets/images/brands/pny.svg',
  'ASRock':  'assets/images/brands/asrock.svg',
  'Palit': 'assets/images/brands/palit.svg',
  'Sapphire': 'assets/images/brands/sapphire.svg',
  'LogiTech': 'assets/images/brands/logitech.svg',
  'Razer': 'assets/images/brands/razer.svg',
  'Epson': 'assets/images/brands/epson.svg',
  'Canon': 'assets/images/brands/canon.svg',
  'Brother': 'assets/images/brands/brother.svg',
  'Cisco': 'assets/images/brands/cisco.svg',
  'Sony': 'assets/images/brands/sony.svg',
  'Dyson': 'assets/images/brands/dyson.svg',
  'Realme': 'assets/images/brands/realme.svg',
  'XIAOMI': 'assets/images/brands/xiaomi.svg',
  'SanDisk': 'assets/images/brands/sandisk.svg',
  'Seagate': 'assets/images/brands/seagate.svg',
  'WD': 'assets/images/brands/wd.svg',
  'Kaspersky': 'assets/images/brands/kaspersky.svg',
  'Google': 'assets/images/brands/google.svg',
  'Zebra': 'assets/images/brands/zebra.svg',
  'JBL': 'assets/images/brands/jbl.svg',
  'Huawei': 'assets/images/brands/huawei.svg',
  'AULA': 'assets/images/brands/aula.svg',
  'Keychron': 'assets/images/brands/keychron.svg',
  'GravaStar': 'assets/images/brands/gravastar.svg',
  'Royal Kludge': 'assets/images/brands/royalkludge.svg',
  'Ajazz': 'assets/images/brands/ajazz.svg',
  'Epomaker': 'assets/images/brands/epomaker.svg',
  'NuPhy': 'assets/images/brands/nuphy.svg',
  'SteelSeries': 'assets/images/brands/steelseries.svg',
  'Wooting': 'assets/images/brands/wooting.svg',
  'Corsair': 'assets/images/brands/corsair.svg',
  'Attack Shark': 'assets/images/brands/attackshark.svg',
  'Rapoo': 'assets/images/brands/rapoo.svg',
  'InnoView': 'assets/images/brands/innoview.svg',
  'KEFEYA': 'assets/images/brands/kefeya.svg',
  'Z Z-Edge': 'assets/images/brands/zedge.svg',
  'GeeekPi': 'assets/images/brands/geeekpi.svg',
  'UPERFECT': 'assets/images/brands/uperfect.svg',
  'LG': 'assets/images/brands/lg.svg',
  'Blackview': 'assets/images/brands/blackview.svg',
  'BenQ': 'assets/images/brands/benq.webp',
  'ARZOPA': 'assets/images/brands/arzopa.svg',
  'DAHUA': 'assets/images/brands/dahua.svg',
  'JSAUX': 'assets/images/brands/jsaux.svg',
  'Aesno': 'assets/images/brands/aesno.svg',
  'MT-VIKI': 'assets/images/brands/mtviki.svg',
  'CRUA': 'assets/images/brands/crua.svg',
  'MAGICRAVEN': 'assets/images/brands/magicraven.svg',
  'Great voell': 'assets/images/brands/greatvoell.svg',
  'KTC': 'assets/images/brands/ktc.svg',
  'Teamgee': 'assets/images/brands/teamgee.svg',
  'KOORUI': 'assets/images/brands/koorui.svg',
  'cocopar': 'assets/images/brands/cocopar.svg',
  'Yodoit': 'assets/images/brands/yodoit.svg',
  'XUNDEFINED': 'assets/images/brands/xundefined.svg',
  'ViewSonic': 'assets/images/brands/viewsonic.svg',
  'eufy Security': 'assets/images/brands/eufy.svg',
  'Intel': 'assets/images/brands/intel.svg',
  'AMD': 'assets/images/brands/amd.svg',
  'Kingston': 'assets/images/brands/kingston.svg',
  'Synology': 'assets/images/brands/synology.svg',
  'Toshiba': 'assets/images/brands/toshiba.svg',
  'NZXT': 'assets/images/brands/nzxt.svg',
  'Cooler Master': 'assets/images/brands/coolermaster.svg',
  'DeepCool': 'assets/images/brands/deepcool.svg',
  'Philips': 'assets/images/brands/philips.svg',
  'TP-Link': 'assets/images/brands/tplink.svg',
  'Reolink': 'assets/images/brands/reolink.svg'
};

/* The same logos for the DARK theme: a copy with white lettering, for logos
   whose normal colours vanish on a dark background. A brand left out here
   uses its normal logo in both themes. */
const brandLogosDark = {
  'HP': 'assets/images/brands/hp-dark.svg',
  'Apple': 'assets/images/brands/apple-dark.svg',
  'Asus': 'assets/images/brands/asus-dark.svg',
  'MSI': 'assets/images/brands/msi-dark.svg',
  'NVIDIA': 'assets/images/brands/nvidia-dark.svg',
  'Microsoft': 'assets/images/brands/microsoft-dark.svg',
  'Samsung': 'assets/images/brands/samsung-dark.svg',
  'Zotac': 'assets/images/brands/zotac-dark.svg',
  'Gigabyte': 'assets/images/brands/gigabyte-dark.svg',
  'PNY': 'assets/images/brands/pny-dark.svg',
  'Palit': 'assets/images/brands/palit-dark.svg',
  'Sapphire': 'assets/images/brands/sapphire-dark.svg',
  'LogiTech': 'assets/images/brands/logitech-dark.svg',
  'Razer': 'assets/images/brands/razer-dark.svg',
  'Epson': 'assets/images/brands/epson-dark.svg',
  'Canon': 'assets/images/brands/canon-dark.svg',
  'Brother': 'assets/images/brands/brother-dark.svg',
  'Sony': 'assets/images/brands/sony-dark.svg',
  'Dyson': 'assets/images/brands/dyson-dark.svg',
  'XIAOMI': 'assets/images/brands/xiaomi-dark.svg',
  'SanDisk': 'assets/images/brands/sandisk-dark.svg',
  'Seagate': 'assets/images/brands/seagate-dark.svg',
  'WD': 'assets/images/brands/wd-dark.svg',
  'Kaspersky': 'assets/images/brands/kaspersky-dark.svg',
  'Zebra': 'assets/images/brands/zebra-dark.svg',
  'Huawei': 'assets/images/brands/huawei-dark.svg',
  'Keychron': 'assets/images/brands/keychron-dark.svg',
  'GravaStar': 'assets/images/brands/gravastar-dark.svg',
  'Royal Kludge': 'assets/images/brands/royalkludge-dark.svg',
  'Epomaker': 'assets/images/brands/epomaker-dark.svg',
  'NuPhy': 'assets/images/brands/nuphy-dark.svg',
  'SteelSeries': 'assets/images/brands/steelseries-dark.svg',
  'Wooting': 'assets/images/brands/wooting-dark.svg',
  'Corsair': 'assets/images/brands/corsair-dark.svg',
  'Attack Shark': 'assets/images/brands/attackshark-dark.svg',
  'Rapoo': 'assets/images/brands/rapoo-dark.svg',
  'InnoView': 'assets/images/brands/innoview-dark.svg',
  'KEFEYA': 'assets/images/brands/kefeya-dark.svg',
  'Z Z-Edge': 'assets/images/brands/zedge-dark.svg',
  'GeeekPi': 'assets/images/brands/geeekpi-dark.svg',
  'UPERFECT': 'assets/images/brands/uperfect-dark.svg',
  'LG': 'assets/images/brands/lg-dark.svg',
  'Blackview': 'assets/images/brands/blackview-dark.svg',
  'ARZOPA': 'assets/images/brands/arzopa-dark.svg',
  'DAHUA': 'assets/images/brands/dahua-dark.svg',
  'JSAUX': 'assets/images/brands/jsaux-dark.svg',
  'Aesno': 'assets/images/brands/aesno-dark.svg',
  'MT-VIKI': 'assets/images/brands/mtviki-dark.svg',
  'CRUA': 'assets/images/brands/crua-dark.svg',
  'MAGICRAVEN': 'assets/images/brands/magicraven-dark.svg',
  'Great voell': 'assets/images/brands/greatvoell-dark.svg',
  'Teamgee': 'assets/images/brands/teamgee-dark.svg',
  'cocopar': 'assets/images/brands/cocopar-dark.svg',
  'Yodoit': 'assets/images/brands/yodoit-dark.svg',
  'XUNDEFINED': 'assets/images/brands/xundefined-dark.svg',
  'ViewSonic': 'assets/images/brands/viewsonic-dark.svg',
  'eufy Security': 'assets/images/brands/eufy-dark.svg',
  'Intel': 'assets/images/brands/intel-dark.svg',
  'AMD': 'assets/images/brands/amd-dark.svg',
  'Kingston': 'assets/images/brands/kingston-dark.svg',
  'Synology': 'assets/images/brands/synology-dark.svg',
  'NZXT': 'assets/images/brands/nzxt-dark.svg',
  'Cooler Master': 'assets/images/brands/coolermaster-dark.svg',
  'TP-Link': 'assets/images/brands/tplink-dark.svg',
  'Reolink': 'assets/images/brands/reolink-dark.svg'
};

/* Logos that are only a symbol, with no name in the picture. The site writes
   the brand's name next to these, so customers know which brand it is. */
const brandLogosWithName = ['Kingston', 'DeepCool'];
