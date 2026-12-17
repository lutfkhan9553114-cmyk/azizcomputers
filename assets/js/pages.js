/* ==========================================================================
   PAGE CONTROLLERS
   --------------------------------------------------------------------------
   One object per page. Each HTML file calls the matching init at the bottom
   of the document, e.g.  Pages.shop();
   ========================================================================== */

var Pages = (function () {
  'use strict';

  var A = App;
  var esc = A.esc, money = A.money, C = A.Catalog, Cart = A.Cart, UI = A.UI, icons = A.icons;

  function $(sel) { return document.querySelector(sel); }
  function set(sel, html) { var n = $(sel); if (n) { n.innerHTML = html; } }

  /* =======================================================================
     HOME
     ===================================================================== */
  function home() {
    A.init({
      active: 'home',
      meta: {
        title: 'Computer Hardware, Laptops & PC Components in Dubai',
        description: storeConfig.defaultMetaDescription
      }
    });

    /* hero featured product (they take turns) */
    heroCard();

    /* ad carousel — beneath the nav bar */
    UI.renderCarousel('hero-carousel', storeConfig.heroCarousel, { interval: storeConfig.heroCarouselInterval });

    /* ad tiles beneath the hero: a tall tile left and right, one or two wide
       ones in the middle (built by App.Promo.tile). A tile with nothing to
       show hides itself, and the grid closes up around it. */
    (function () {
      var host = document.getElementById('ad-banners-hero');
      if (!host) { return; }
      var slots = (storeConfig.adBannersHero || []).slice(0, 4);
      var left = slots.filter(function (s) { return s.position === 'left'; })[0];
      var right = slots.filter(function (s) { return s.position === 'right'; })[0];
      /* a product with a tile of its own isn't repeated in another tile's list */
      var own = slots.map(function (s) { return s.product; }).filter(Boolean);
      var mids = [];
      slots.forEach(function (s) {
        if (s === left || s === right || mids.length === 2) { return; }
        var h = A.Promo.tile(s, 'wide', 'm' + (mids.length + 1), own);
        if (h) { mids.push(h); }
      });
      var shape = mids.length ? 'tall' : 'wide';
      var l = left ? A.Promo.tile(left, shape, 'l', own) : null;
      var r = right ? A.Promo.tile(right, shape, 'r', own) : null;
      if (!l && !r && !mids.length) {
        var section = host.closest('section');
        if (section) { section.remove(); }
        return;
      }
      /* big screens: [left | middle tiles stacked | right]
         phones: first wide tile, then the tall ones side by side, then the second wide one */
      var rows = [];
      for (var i = 0; i < Math.max(mids.length, 1); i++) {
        rows.push('"' + [l && 'l', mids.length && 'm' + (mids.length === 1 ? 1 : i + 1), r && 'r'].filter(Boolean).join(' ') + '"');
      }
      var pair = l && r ? '"l r"' : (l ? '"l l"' : (r ? '"r r"' : ''));
      host.style.setProperty('--hb-cols', [l && '1fr', mids.length && '2fr', r && '1fr'].filter(Boolean).join(' '));
      host.style.setProperty('--hb-areas', rows.join(' '));
      host.style.setProperty('--hb-areas-sm', [mids[0] && '"m1 m1"', pair, mids[1] && '"m2 m2"'].filter(Boolean).join(' '));
      host.innerHTML = (l || '') + mids.join('') + (r || '');
      A.Promo.wireTiles(host);
    })();

    /* text panels in the margin either side of the banner row */
    (function () {
      var sides = storeConfig.adSideText || {};
      ['left', 'right'].forEach(function (side) {
        var s = sides[side];
        var host = document.getElementById('ad-side-' + side);
        if (!host) { return; }
        if (!s) { host.remove(); return; }
        var sideHref = s.href || (s.cta ? A.WhatsApp.enquiry(s.title || 'this') : '');
        host.innerHTML =
          (s.kicker ? '<span class="k">' + esc(s.kicker) + '</span>' : '') +
          (s.title ? '<h3>' + esc(s.title) + '</h3>' : '') +
          (s.text ? '<p>' + esc(s.text) + '</p>' : '') +
          (s.cta && sideHref ? '<a class="link-more" href="' + esc(sideHref) + '"' + (s.href ? '' : ' target="_blank" rel="noopener"') + '>' + esc(s.cta) + ' →</a>' : '');
      });
    })();

    /* usp strip. {normal}, {urgent}, {cutoff}, {free}, {urgentFee} in the text
       are filled in from the delivery settings (config.js section 5), so they
       never go stale. */
    function uspText(t) {
      var c = storeConfig;
      return String(t || '')
        .replace(/\{normal\}/g, c.normalDeliveryTime || '48–72 hours')
        .replace(/\{urgent\}/g, c.urgentDeliveryTime || '24 hours')
        .replace(/\{cutoff\}/g, typeof Delivery !== 'undefined' ? Delivery.cutoffText(c) : Math.round(c.urgentCutoffHour) + ':00')
        .replace(/\{free\}/g, money(c.freeDeliveryOver))
        .replace(/\{urgentFee\}/g, money(c.urgentDeliveryFee));
    }
    set('#usp-strip', storeConfig.usps.map(function (u) {
      return '<div class="usp-item">' + (icons[u.icon] || icons.check) +
        '<div><h3>' + esc(uspText(u.title)) + '</h3><p>' + esc(uspText(u.text)) + '</p></div></div>';
    }).join(''));

     /* category tiles: one row for up to seven, then rows of about the same
        length (nine = 4 + 5), so no tile is ever left alone on its own row */
    var many = categories.length, rows = many < 8 ? 1 : Math.ceil(many / 6);
    var short = Math.floor(many / rows), shortRows = rows - many % rows;
    set('#category-grid', categories.map(function (c, i) {
      var inRow = i < short * shortRows ? short : short + 1;
      var n = C.countIn(c.slug), count = n ? n + (n === 1 ? ' item' : ' items') : 'Arriving soon';
      return '<a class="cat-tile" style="--row:' + inRow + '" href="shop.html?category=' + encodeURIComponent(c.slug) +
        '" aria-label="' + esc(c.name) + ', ' + count + '">' +
        A.imgTag(c.image, c.name) +
        '<span class="cat-tile-label"><h3>' + esc(c.name) + '</h3>' +
        '<span>' + count + '</span></span></a>';
    }).join(''));

    /* featured products, with an optional video ad taking one card's place */
    var featuredAd = storeConfig.featuredVideoAd;
    var featured = C.collapse(C.all().filter(function (p) { return p.featured; })).slice(0, featuredAd ? 7 : 8);
    var featuredCards = featured.map(A.productCard);
    if (featuredAd) {
      var adHref = featuredAd.href || A.WhatsApp.enquiry(featuredAd.title || 'this product');
      var adTarget = featuredAd.href ? '' : ' target="_blank" rel="noopener"';
      var adCard = '<div class="pcard ad-video-card">' +
        '<div class="ad-video-media">' +
          '<video autoplay muted loop playsinline' + (featuredAd.poster ? ' poster="' + esc(featuredAd.poster) + '"' : '') + '>' +
            '<source src="' + esc(featuredAd.src) + '" type="video/mp4"></video>' +
          '<span class="ad-badge">' + icons.play + ' AD</span>' +
        '</div>' +
        '<div class="ad-video-body">' +
          '<h3>' + esc(featuredAd.title || '') + '</h3>' +
          '<p>' + esc(featuredAd.text || '') + '</p>' +
          '<a class="btn btn-gold btn-sm" href="' + esc(adHref) + '"' + adTarget + '>' + esc(featuredAd.cta || 'Learn more') + '</a>' +
        '</div></div>';
      featuredCards.splice(Math.min(4, featuredCards.length), 0, adCard);
    }
    set('#featured-grid', featuredCards.join(''));

    /* deals */
    var deals = C.collapse(C.all().filter(function (p) { return C.discountPct(p) > 0; })
      .sort(function (a, b) { return C.discountPct(b) - C.discountPct(a); }), true).slice(0, 4);
    set('#deals-grid', deals.map(A.productCard).join(''));
    A.UI.adStrip && A.UI.adStrip('#deals-ad', storeConfig.dealsAd, deals.map(function (p) { return p.id; }));

    /* new arrivals */
    var fresh = C.collapse(C.all().filter(function (p) { return p.newProduct; })).slice(0, 4);
    if (fresh.length < 4) { fresh = fresh.concat(C.models().slice(0, 4 - fresh.length)); }
    set('#new-grid', fresh.map(A.productCard).join(''));
    A.UI.adStrip && A.UI.adStrip('#new-ad', storeConfig.newArrivalsAd, fresh.map(function (p) { return p.id; }));

    /* promo banners (config.js -> banners); the motion is in fx.js */
    set('#banner-grid', storeConfig.banners.map(function (b, i) {
      /* one span per word so the title can rise word by word; *stars* light words up */
      var lit = false;
      var title = esc(b.title).split(/\s+/).map(function (w, k) {
        var open = w.charAt(0) === '*', close = w.length > 1 && w.charAt(w.length - 1) === '*';
        if (open) { lit = true; }
        var html = '<span class="bn-w' + (lit ? ' bn-em' : '') + '" style="--w:' + k + '">' + w.replace(/\*/g, '') + '</span>';
        if (close) { lit = false; }
        return html;
      }).join(' ');
      var pics = [b.image, b.image2].filter(Boolean);
      var steps = b.card && b.card.points && b.card.points.length > 1 ? b.card.points.slice(0, 6) : [];
      return '<div class="banner bn promo promo--' + esc(b.theme || 'violet') + '">' +
        '<div class="bn-media" aria-hidden="true">' +
          pics.map(function (src, k) { return A.imgTag(src, '', 'bn-img' + (k ? '' : ' is-on')); }).join('') +
        '</div>' +
        '<div class="bn-shade" aria-hidden="true"></div><div class="bn-fx" aria-hidden="true"><i></i></div>' +
        '<div class="banner-body">' +
          '<span class="promo-kicker"><i></i>' + esc(b.kicker) + '</span>' +
          '<h3>' + title + '</h3><p>' + esc(b.text) + '</p>' +
          '<a class="btn bn-cta" href="' + esc(b.href) + '">' + esc(b.cta) + ' ' + A.icons.chevronRight + '</a>' +
        '</div>' +
        (steps.length ? '<div class="bn-card">' +
          (b.card.title ? '<p class="bn-card-t" id="bn-card-' + i + '">' + esc(b.card.title) + '</p>' : '') +
          '<ol class="bn-steps" style="--n:' + steps.length + '"' +
            (b.card.title ? ' aria-labelledby="bn-card-' + i + '"' : '') + '>' +
            steps.map(function (s, k) {
              return '<li style="--s:' + k + '"><span class="bn-tick" aria-hidden="true">' +
                '<svg viewBox="0 0 24 24" width="14" height="14"><path d="m6 12.5 4 4 8-9"/></svg></span>' +
                '<span class="bn-step-t">' + esc(s) + '</span></li>';
            }).join('') +
          '</ol></div>' : '') +
      '</div>';
    }).join(''));

    /* the numbers band: counts up as it scrolls into view (fx.js) */
    (function () {
      var host = document.getElementById('stats-band');
      if (!host) { return; }
      var inStock = C.models().filter(C.inStock).length;
      var shown = inStock > 50 ? Math.floor(inStock / 10) * 10 : inStock;
      var stats = [
        { n: shown, suffix: inStock > shown ? '+' : '', label: 'Products in stock', sub: 'On the shelf in Bur Dubai', icon: 'laptop' },
        { n: brands.length, label: 'Brands we carry', sub: 'Genuine, with warranty', icon: 'shield' },
        { n: 7, label: 'Emirates we deliver to', sub: 'Normal or 24-hour Urgent', icon: 'truck' },
        { n: categories.length, label: 'Categories', sub: 'Full systems down to cables', icon: 'board' }
      ];
      /* the shop's own milestones (config.js -> storeNumbers) */
      var mine = storeConfig.storeNumbers || {};
      var big = C.brandList().map(function (x) { return x.b; });
      if (mine.yearsInMarket > 0) {
        stats.push({ n: mine.yearsInMarket, suffix: '+', label: 'Years in the market', sub: 'Trusted by buyers across the UAE', icon: 'award' });
      }
      if (mine.piecesSold > 0) {
        stats.push({ n: mine.piecesSold, suffix: '+', label: 'Pieces sold', sub: 'Laptops, parts and accessories', icon: 'box' });
      }
      if (mine.happyCustomers > 0) {
        stats.push({ n: mine.happyCustomers, suffix: '+', label: 'Satisfied customers', sub: 'Gamers, homes and businesses', icon: 'users' });
      }
      if (mine.brandPartner && big.length) {
        stats.push({ word: 'Trusted', label: 'Partner to top brands',
          sub: big.slice(0, 3).join(', ') + (big.length > 3 ? ' and more' : ''), icon: 'badge' });
      }
      host.innerHTML = stats.map(function (s) {
        return '<div class="stat"><span class="stat-ico">' + (icons[s.icon] || icons.check) + '</span>' +
          (s.word
            ? '<b class="stat-word">' + esc(s.word) + '</b>'
            : '<b data-count="' + s.n + '"' + (s.suffix ? ' data-suffix="' + s.suffix + '"' : '') + '>' +
                Number(s.n).toLocaleString('en-US') + (s.suffix || '') + '</b>') +
          '<span class="stat-l">' + esc(s.label) + '</span><small>' + esc(s.sub) + '</small></div>';
      }).join('');
    })();

    /* "Look inside": the exploded laptops (fx.js, config.js -> insideLaptops) */
    if (typeof Fx === 'undefined' || !Fx.inside('#xv-home', storeConfig.insideLaptops)) {
      var xvSection = document.getElementById('inside');
      if (xvSection) { xvSection.remove(); }
    }

    /* store info block */
    var a = storeConfig.address;
    set('#store-info',
      '<div class="rule-gold"></div>' +
      '<h2 style="font-family:var(--display);font-size:30px;font-weight:500">Visit the shop in Bur Dubai</h2>' +
      '<p style="color:var(--ink-3);margin-top:10px;max-width:46ch">Come and see the stock before you buy, collect an online order, or bring a machine in for an upgrade.</p>' +
      '<ul class="store-list">' +
        '<li>' + icons.pin + '<span><b>ADDRESS</b>' + esc(a.line1) + ', ' + esc(a.line2) + '<br>' + esc(a.city) + ', ' + esc(a.country) + '</span></li>' +
        '<li>' + icons.clock + '<span><b>OPENING HOURS</b>' + storeConfig.hours.map(function (h) { return esc(h.day) + ' — ' + esc(h.time); }).join('<br>') + '</span></li>' +
        '<li>' + icons.phone + '<span><b>PHONE</b><a href="tel:' + esc(storeConfig.phoneDial) + '">' + esc(storeConfig.phone) + '</a></span></li>' +
        '<li>' + icons.mail + '<span><b>EMAIL</b><a href="mailto:' + esc(storeConfig.email) + '">' + esc(storeConfig.email) + '</a></span></li>' +
      '</ul>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:24px">' +
        '<a class="btn btn-whatsapp btn-sm" href="' + A.WhatsApp.enquiry('a product') + '" target="_blank" rel="noopener">' + icons.whatsapp + ' Message us</a>' +
        '<a class="btn btn-outline btn-sm" href="' + esc(storeConfig.googleMapsUrl) + '" target="_blank" rel="noopener">Open in Google Maps</a>' +
      '</div>');

    set('#store-map', '<iframe title="Store location map" src="' + esc(storeConfig.googleMapsEmbed) +
      '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>');
  }

  /* The featured product beside the hero headline. Every featured product
     in stock takes a turn, one every heroCardInterval ms (config.js), fading
     from one to the next; the first one on offer leads. The dots pick one.
     It waits while the visitor points at it or is in it with the keyboard,
     and while it is off screen or the tab is hidden. */
  function heroCard() {
    var host = $('#hero-card');
    if (!host) { return; }
    var list = C.collapse(C.all().filter(function (p) { return p.featured && C.inStock(p) && p.images && p.images.length; }));
    if (!list.length) { list = C.models().slice(0, 1); }
    if (!list.length) { return; }
    var lead = list.filter(function (p) { return C.discountPct(p) > 0; })[0];
    if (lead) { list.splice(list.indexOf(lead), 1); list.unshift(lead); }

    var wait = Math.max(4000, Number(storeConfig.heroCardInterval) || 30000);
    var at = 0, timer = 0, left = wait, since = 0, busy = false;
    var hold = { point: false, focus: false, away: false, hidden: false };

    function slide(p, cls) {
      var f = C.face(p), href = f.href;
      return '<div class="hero-card-slide' + (cls ? ' ' + cls : '') + '">' +
        '<a class="hero-card-media" href="' + href + '">' + A.imgTag(p.images[0], f.name) + '</a>' +
        '<div class="hero-card-body">' +
          '<span class="k">FEATURED THIS WEEK</span>' +
          '<h2><a href="' + href + '">' + esc(f.name) + '</a></h2>' +
          '<p>' + esc(p.shortDescription || '') + '</p>' +
          '<div class="hero-card-price">' + (f.from ? '<span class="from">From</span>' : '') + '<span class="now">' + money(C.price(p)) + '</span>' +
            (C.discountPct(p) ? '<span class="was">' + money(p.price) + '</span>' : '') + '</div>' +
          '<div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">' +
            (f.more ? '<a class="btn btn-gold btn-sm" href="' + href + '">Choose options</a>'
                    : '<button class="btn btn-gold btn-sm" type="button" data-add="' + esc(p.id) + '">Add to cart</button>') +
            '<a class="btn btn-sm" style="border-color:#3A3F47;color:#EDEDE8" href="' + href + '">View details</a>' +
          '</div>' +
        '</div></div>';
    }
    function dots() {
      if (list.length < 2) { return ''; }
      return list.map(function (p, n) {
        return '<button type="button" data-hero="' + n + '"' + (n === at ? ' class="is-on" aria-current="true"' : '') +
          ' aria-label="Featured product ' + (n + 1) + ' of ' + list.length + ': ' + esc(C.face(p).name) + '"><i></i></button>';
      }).join('');
    }

    host.style.setProperty('--hero-wait', wait + 'ms');
    host.innerHTML = slide(list[0]) +
      (list.length > 1 ? '<div class="hero-card-nav" role="group" aria-label="Featured products">' + dots() + '</div>' : '');
    var nav = host.querySelector('.hero-card-nav');
    if (!nav) { return; }

    /* the timer: counts down only while nothing holds it */
    function held() { return hold.point || hold.focus || hold.away || hold.hidden; }
    function pause() {
      if (timer) { clearTimeout(timer); timer = 0; left = Math.max(0, left - (Date.now() - since)); }
      host.classList.add('is-held');
    }
    function run() {
      if (timer || busy || held()) { if (held()) { pause(); } return; }
      host.classList.remove('is-held');
      since = Date.now();
      timer = setTimeout(function () { timer = 0; show(at + 1); }, left);
    }
    function update() { if (held()) { pause(); } else { run(); } }

    function show(n) {
      n = (n + list.length) % list.length;
      if (n === at || busy) { return; }
      if (timer) { clearTimeout(timer); timer = 0; }
      busy = true;
      host.classList.add('is-held');          /* the new dot fills from when the new product is in */
      var p = list[n], old = host.querySelector('.hero-card-slide'), done = false;
      var hadFocus = nav.contains(document.activeElement);
      at = n; left = wait;
      nav.innerHTML = dots();                 /* restarts the fill on the new dot */
      if (hadFocus) { var b = nav.querySelector('[data-hero="' + n + '"]'); if (b) { b.focus(); } }
      old.classList.add('is-out');
      /* load the next photo while the old one fades, so it never pops in */
      var img = new Image();
      function swap() {
        if (done) { return; }
        done = true;
        setTimeout(function () {
          var tmp = document.createElement('div');
          tmp.innerHTML = slide(p, 'is-in');
          host.replaceChild(tmp.firstChild, old);
          busy = false;
          update();
        }, 420);
      }
      img.onload = img.onerror = swap;
      img.src = p.images[0];
      setTimeout(swap, 1500);                  /* a slow photo doesn't stop the turn */
    }

    nav.addEventListener('click', function (e) {
      var b = e.target.closest('[data-hero]');
      if (b) { show(Number(b.getAttribute('data-hero'))); }
    });
    /* a mouse pointing at it holds it (a finger tap would never "leave") */
    host.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { hold.point = true; update(); } });
    host.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { hold.point = false; update(); } });
    host.addEventListener('focusin', function (e) { hold.focus = !nav.contains(e.target); update(); });
    host.addEventListener('focusout', function () {
      setTimeout(function () { hold.focus = host.contains(document.activeElement) && !nav.contains(document.activeElement); update(); }, 0);
    });
    document.addEventListener('visibilitychange', function () { hold.hidden = document.hidden; update(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        hold.away = !entries[entries.length - 1].isIntersecting; update();
      }, { threshold: 0.35 }).observe(host);
    }
    update();
  }

  /* =======================================================================
     SHOP  (also powers category pages, deals, new arrivals, wishlist, search)
     ===================================================================== */
  var shopState = {
    categories: [], subs: [], brands: [], inStockOnly: false,
    min: null, max: null, sort: 'featured', q: '', page: 1, more: 0,
    perPage: 24, deals: false, newOnly: false, saved: false
  };
  /* subs: chosen subcategories as "monitors|Gaming Monitor", so two categories may use the same word.
     page: the first page on show; more: how many further pages "Show more" has added under it */

  function shop() {
    A.init({ active: 'shop', meta: { title: 'Shop' } });

    /* read the URL so links, refreshes and the Back button keep their state */
    function words(name) { return (A.param(name) || '').split(',').filter(Boolean); }
    shopState.categories = words('category');
    shopState.brands = words('brand');
    shopState.q = A.param('q') || '';
    shopState.deals = A.param('deals') === '1';
    shopState.newOnly = A.param('new') === '1';
    shopState.saved = A.param('saved') === '1';
    shopState.inStockOnly = A.param('stock') === '1';
    if (A.param('sort')) { shopState.sort = A.param('sort'); }
    shopState.page = Math.max(1, parseInt(A.param('page'), 10) || 1);
    shopState.more = Math.max(0, Math.min(40, parseInt(A.param('more'), 10) || 0));
    words('sub').forEach(function (s) {
      /* a link with only ?sub=Gaming Monitor finds its category itself */
      var of = C.all().filter(function (p) {
        return p.subcategory && p.subcategory.toLowerCase() === s.toLowerCase() &&
          (!shopState.categories.length || shopState.categories.indexOf(p.category) !== -1);
      })[0];
      if (!of) { return; }
      toggleIn(shopState.categories, of.category, true);
      toggleIn(shopState.subs, of.category + '|' + of.subcategory, true);
    });

    buildFilters();
    wireShop();
    renderShop();
  }

  /* the page's heading, breadcrumbs, title and search-engine address say what is on show */
  function shopHead() {
    var st = shopState, cat = st.categories.length === 1 ? st.categories[0] : '', br = st.brands.length === 1 ? st.brands[0] : '';
    var sub = st.subs.length === 1 && cat ? st.subs[0].split('|')[1] : '';
    var heading = 'All products', line = 'Every item we stock, ready to ship across the UAE.', q = '';
    if (st.saved) { heading = 'Saved items'; line = 'Products you bookmarked on this device.'; q = '?saved=1'; }
    else if (st.deals) { heading = 'Deals'; line = 'Everything currently discounted.'; q = '?deals=1'; }
    else if (st.newOnly) { heading = 'New arrivals'; line = 'Latest stock on the shelves.'; q = '?new=1'; }
    else if (cat) {
      /* "700W to 999W" says nothing on its own */
      heading = /^(up to )?\d/i.test(sub) ? C.categoryName(cat) + ' ' + sub.charAt(0).toLowerCase() + sub.slice(1) : sub || C.categoryName(cat);
      line = sub ? C.categoryName(cat) + ' of this type, ready to ship across the UAE.' : 'Browse our ' + C.categoryWords(cat) + ' range.';
      q = '?category=' + encodeURIComponent(cat) + (sub ? '&sub=' + encodeURIComponent(sub) : '');
      if (!C.countIn(cat)) { line = C.categoryName(cat) + ' are on their way to the shop.'; }
    }
    else if (st.q) { heading = 'Results for “' + st.q + '”'; line = ''; }
    else if (br) {
      heading = br; line = 'Everything we have from ' + br + '.'; q = '?brand=' + encodeURIComponent(br);
      /* a brand from the menus with nothing listed yet */
      if (!C.all().some(function (p) { return p.brand === br; })) { line = br + ' products are on their way to the shop.'; }
    }
    if ($('#shop-title').textContent !== heading || $('#shop-sub').textContent !== line) {
      set('#shop-title', esc(heading));
      set('#shop-sub', esc(line));
      UI.applyMeta({ title: heading, description: line || storeConfig.defaultMetaDescription, canonicalQuery: q });
      set('#shop-crumbs',
        '<a href="index.html">Home</a><span>/</span>' +
        '<a href="shop.html">Shop</a>' +
        (cat && sub ? '<span>/</span><a href="shop.html?category=' + encodeURIComponent(cat) + '">' + esc(C.categoryName(cat)) + '</a>' : '') +
        (cat ? '<span>/</span><span aria-current="page">' + esc(sub || C.categoryName(cat)) + '</span>' : ''));
    }
  }

  /* what is chosen goes into the address, so a refresh, the Back button or a shared link shows the same list */
  function shopAddress() {
    var st = shopState, q = [];
    function add(k, v) { if (v) { q.push(k + '=' + encodeURIComponent(v).replace(/%2C/g, ',')); } }
    add('category', st.categories.join(','));
    add('sub', st.subs.map(function (s) { return s.split('|')[1]; }).join(','));
    add('brand', st.brands.join(','));
    add('q', st.q);
    add('deals', st.deals && '1'); add('new', st.newOnly && '1'); add('saved', st.saved && '1'); add('stock', st.inStockOnly && '1');
    add('sort', st.sort !== 'featured' && st.sort);
    add('page', st.page > 1 && st.page); add('more', st.more);
    try { history.replaceState(history.state, '', location.pathname + (q.length ? '?' + q.join('&') : '') + location.hash); } catch (e) { /* opened as a file */ }
  }

  /* one category on show: its subcategories as a row of buttons above the products */
  function shopTypes() {
    var host = $('#shop-types');
    if (!host) { return; }
    var cat = shopState.categories.length === 1 ? shopState.categories[0] : '';
    var subs = cat ? C.subsOf(cat) : [];
    host.hidden = subs.length < 2;
    if (host.hidden) { host.innerHTML = ''; return; }
    function b(value, name, n) {
      var on = value ? shopState.subs.indexOf(value) !== -1 : !shopState.subs.length;
      return '<button type="button" data-type="' + esc(value) + '" aria-pressed="' + on + '">' + esc(name) + ' <span>' + n + '</span></button>';
    }
    var at = host.contains(document.activeElement) ? document.activeElement.getAttribute('data-type') : null, left = host.scrollLeft;
    host.setAttribute('aria-label', 'Types of ' + C.categoryWords(cat));
    host.innerHTML = b('', 'All ' + C.categoryWords(cat), C.countIn(cat)) +
      subs.map(function (x) { return b(cat + '|' + x.s, x.s, x.n); }).join('');
    host.scrollLeft = left;
    if (at !== null) {
      Array.prototype.forEach.call(host.children, function (x) { if (x.getAttribute('data-type') === at) { x.focus({ preventScroll: true }); } });
    }
  }

  function buildFilters() {
    var host = $('#filter-body');
    if (!host) { return; }

    /* every choice is a rounded chip with a round icon (category icon, or the brand's logo, or its
       initials) and a count bubble; the real checkbox stays inside for keyboards and screen readers.
       --c is the chip's colour in the dark theme, --cl in the light theme (styles.css 05d SHOP FILTERS) */
    var tones = [['240,217,153', '59,123,255'], ['224,120,90', '139,92,246'], ['178,107,255', '236,72,153'], ['255,123,172', '245,158,11']];
    var logos = typeof brandLogos !== 'undefined' ? brandLogos : {};
    var logosDark = typeof brandLogosDark !== 'undefined' ? brandLogosDark : {};
    var vt = function (u) { return u && window.assetV && !/^https?:/.test(u) ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + window.assetV : u; };
    var initials = function (b) { return esc(b.replace(/[^A-Za-z0-9 ]/g, '').split(' ').map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase() || b.charAt(0)); };
    function chip(kind, value, name, n, ico, style) {
      return '<label class="filter-opt' + (n ? '' : ' is-empty') + '"' + (style ? ' style="' + style + '"' : '') + '>' +
        '<input type="checkbox" data-filter="' + kind + '" value="' + esc(value) + '"' +
        ((kind === 'category' ? shopState.categories : kind === 'sub' ? shopState.subs : shopState.brands).indexOf(value) !== -1 ? ' checked' : '') + '>' +
        '<span class="fo-ico" aria-hidden="true">' + ico + '</span>' +
        '<span class="fo-name">' + esc(name) + '</span>' + (n ? '<span class="n">' + n + '</span>' : '') + '</label>';
    }

    var catList = categories.map(function (c, i) {
      var t = tones[i % tones.length], tone = '--c:' + t[0] + ';--cl:' + t[1], subs = C.subsOf(c.slug);
      return chip('category', c.slug, c.name, C.countIn(c.slug), icons[c.icon] || icons.box, tone) +
        /* its subcategories open under it when it is ticked */
        (subs.length > 1 ? '<div class="filter-subs" role="group" aria-label="Types of ' + esc(C.categoryWords(c.slug)) + '" data-subs="' + esc(c.slug) + '"' +
          (shopState.categories.indexOf(c.slug) === -1 ? ' hidden' : '') + '>' +
          subs.map(function (x) { return chip('sub', c.slug + '|' + x.s, x.s, x.n, '', tone); }).join('') + '</div>' : '');
    }).join('');

    var brandList = C.brandList().map(function (x) {
      var b = x.b, n = x.n, dark = logosDark[b];
      var ico = logos[b]
        ? '<img' + (dark ? ' class="logo-l"' : '') + ' src="' + esc(vt(logos[b])) + '" alt="" loading="lazy">' +
          (dark ? '<img class="logo-d" src="' + esc(vt(dark)) + '" alt="" loading="lazy">' : '')
        : '<b>' + initials(b) + '</b>';
      /* one long word in capitals (MAGICRAVEN) is set a little smaller, so it is not cut off */
      return chip('brand', b, b, n, ico, /[A-Z]{10}/.test(b) ? 'font-size:10.3px;gap:3px;padding-right:2px' : '');
    }).join('');

    function toggleSwitch(id, label, on) {
      return '<label class="filter-opt is-switch"><input type="checkbox" role="switch" id="' + id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="fo-name">' + label + '</span><span class="fo-switch" aria-hidden="true"></span></label>';
    }

    host.innerHTML =
      '<div class="filter-group"><h3>Category</h3><div class="filter-list">' + catList + '</div></div>' +
      '<div class="filter-group"><h3>Brand</h3><div class="filter-list is-brands">' + brandList + '</div></div>' +
      '<div class="filter-group"><h3>Price (' + esc(storeConfig.currency) + ')</h3>' +
        '<div class="price-inputs">' +
          '<label class="sr-only" for="price-min">Lowest price</label>' +
          '<input type="number" id="price-min" placeholder="Min" min="0" inputmode="numeric" value="' +
            (shopState.min != null ? shopState.min : '') + '">' +
          '<span aria-hidden="true">–</span>' +
          '<label class="sr-only" for="price-max">Highest price</label>' +
          '<input type="number" id="price-max" placeholder="Max" min="0" inputmode="numeric" value="' +
            (shopState.max != null ? shopState.max : '') + '">' +
        '</div>' +
        '<button class="btn btn-ghost btn-sm price-apply" type="button" id="price-apply">Apply price</button>' +
      '</div>' +
      '<div class="filter-group"><h3>Availability</h3>' +
        toggleSwitch('stock-only', 'In stock only', shopState.inStockOnly) +
        toggleSwitch('deals-only', 'On offer only', shopState.deals) +
      '</div>';
    showTicked();
  }

  /* the list of categories scrolls: bring the ticked one, and the types under it, into view */
  function showTicked() {
    var on = document.querySelector('#filter-body input[data-filter="category"]:checked');
    if (!on) { return; }
    var row = on.closest('.filter-opt'), list = row.parentNode;
    list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - 4;
  }

  /* "2 on" next to the Filters heading */
  function updateFilterCount(n) {
    var head = $('.filter-head h2');
    if (!head) { return; }
    var badge = $('#filter-on');
    if (!badge) {
      badge = document.createElement('span');
      badge.id = 'filter-on';
      badge.className = 'filter-on';
      head.appendChild(badge);
    }
    badge.textContent = n ? n + ' on' : '';
    badge.hidden = !n;
    var clear = $('#clear-filters');
    if (clear) { clear.disabled = !n; }
  }

  function wireShop() {
    var host = $('#filter-body');

    host.addEventListener('change', function (e) {
      var input = e.target;
      if (input.getAttribute('data-filter') === 'category') {
        toggleIn(shopState.categories, input.value, input.checked);
        if (!input.checked) { dropSubs(input.value); }
        syncSubs();
      } else if (input.getAttribute('data-filter') === 'sub') {
        toggleIn(shopState.subs, input.value, input.checked);
      } else if (input.getAttribute('data-filter') === 'brand') {
        toggleIn(shopState.brands, input.value, input.checked);
      } else if (input.id === 'stock-only') {
        shopState.inStockOnly = input.checked;
      } else if (input.id === 'deals-only') {
        shopState.deals = input.checked;
      }
      shopState.page = 1; shopState.more = 0;
      renderShop();
    });

    host.addEventListener('click', function (e) {
      if (!e.target.closest('#price-apply')) { return; }
      var min = parseInt($('#price-min').value, 10);
      var max = parseInt($('#price-max').value, 10);
      shopState.min = isNaN(min) ? null : min;
      shopState.max = isNaN(max) ? null : max;
      shopState.page = 1; shopState.more = 0;
      renderShop();
      if (window.innerWidth <= 1024) { closeFilters(); }
    });

    $('#sort-select').value = shopState.sort;
    $('#sort-select').addEventListener('change', function (e) {
      shopState.sort = e.target.value;
      shopState.page = 1; shopState.more = 0;
      renderShop();
    });

    $('#clear-filters').addEventListener('click', clearAll);

    var types = $('#shop-types');
    if (types) {
      types.addEventListener('click', function (e) {
        var b = e.target.closest('[data-type]');
        if (!b) { return; }
        var v = b.getAttribute('data-type');
        /* one type at a time here; several together can be ticked in the filters */
        shopState.subs = v && !(shopState.subs.length === 1 && shopState.subs[0] === v) ? [v] : [];
        shopState.page = 1; shopState.more = 0;
        syncSubs();
        renderShop();
      });
    }

    var toggle = $('#filter-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        $('#filters').classList.add('open');
        UI.showScrim(true);
      });
    }
    var fclose = $('#filter-close');
    if (fclose) { fclose.addEventListener('click', closeFilters); }
  }

  function closeFilters() {
    $('#filters').classList.remove('open');
    UI.showScrim(false);
  }

  /* a category that is no longer chosen takes its subcategories with it */
  function dropSubs(cat) { shopState.subs = shopState.subs.filter(function (s) { return s.split('|')[0] !== cat; }); }

  /* the ticks under each category follow what is chosen */
  function syncSubs() {
    Array.prototype.forEach.call(document.querySelectorAll('.filter-subs'), function (box) {
      box.hidden = shopState.categories.indexOf(box.getAttribute('data-subs')) === -1;
      Array.prototype.forEach.call(box.querySelectorAll('input'), function (x) { x.checked = shopState.subs.indexOf(x.value) !== -1; });
    });
  }

  function toggleIn(arr, value, on) {
    var i = arr.indexOf(value);
    if (on && i === -1) { arr.push(value); }
    if (!on && i !== -1) { arr.splice(i, 1); }
  }

  function clearAll() {
    shopState.categories = [];
    shopState.subs = [];
    shopState.brands = [];
    shopState.inStockOnly = false;
    shopState.deals = false;
    shopState.newOnly = false;
    shopState.saved = false;
    shopState.min = null;
    shopState.max = null;
    shopState.q = '';
    shopState.page = 1; shopState.more = 0;
    buildFilters();
    renderShop();
  }

  function filtered() {
    var list = shopState.q ? C.search(shopState.q) : C.all();

    if (shopState.saved) {
      var saved = A.Wishlist.ids();
      list = list.filter(function (p) { return saved.indexOf(p.id) !== -1; });
    }
    if (shopState.newOnly) { list = list.filter(function (p) { return p.newProduct; }); }
    if (shopState.deals) { list = list.filter(function (p) { return C.discountPct(p) > 0; }); }
    if (shopState.categories.length) {
      list = list.filter(function (p) { return shopState.categories.indexOf(p.category) !== -1; });
    }
    if (shopState.subs.length) {
      /* a category with no subcategory ticked keeps all its products */
      var narrowed = shopState.subs.map(function (s) { return s.split('|')[0]; });
      list = list.filter(function (p) {
        return narrowed.indexOf(p.category) === -1 || shopState.subs.indexOf(p.category + '|' + p.subcategory) !== -1;
      });
    }
    if (shopState.brands.length) {
      list = list.filter(function (p) { return shopState.brands.indexOf(p.brand) !== -1; });
    }
    if (shopState.inStockOnly) { list = list.filter(C.inStock); }
    if (shopState.min != null) { list = list.filter(function (p) { return C.price(p) >= shopState.min; }); }
    if (shopState.max != null) { list = list.filter(function (p) { return C.price(p) <= shopState.max; }); }

    /* every version was checked above; now each product once, as its cheapest version that fits
       (saved items stay as they are: the customer saved that very version) */
    if (!shopState.saved) { list = C.collapse(list); }

    var s = shopState.sort;
    list.sort(function (a, b) {
      if (s === 'price-asc') { return C.price(a) - C.price(b); }
      if (s === 'price-desc') { return C.price(b) - C.price(a); }
      if (s === 'name') { return C.face(a).name.localeCompare(C.face(b).name); }
      if (s === 'newest') { return (b.newProduct ? 1 : 0) - (a.newProduct ? 1 : 0); }
      if (s === 'discount') { return C.discountPct(b) - C.discountPct(a); }
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
    });
    return list;
  }

  /* adding: "Show more" was pressed and this many products come on top of those already drawn */
  function renderShop(adding) {
    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / shopState.perPage));
    if (shopState.page > pages) { shopState.page = pages; }
    shopState.more = Math.min(shopState.more, pages - shopState.page);
    var start = (shopState.page - 1) * shopState.perPage;
    var end = Math.min(start + shopState.perPage * (1 + shopState.more), list.length);
    var pageItems = list.slice(start, end);

    shopHead();
    shopAddress();
    shopTypes();
    set('#result-count', list.length === 1 ? '1 product' :
      list.length + ' products' + (pageItems.length < list.length ? ' · showing ' + (start + 1) + '–' + end : ''));

    /* active filter chips */
    var chips = [];
    shopState.categories.forEach(function (c) { chips.push({ t: C.categoryName(c), k: 'category', v: c }); });
    shopState.subs.forEach(function (x) { chips.push({ t: x.split('|')[1], k: 'sub', v: x }); });
    shopState.brands.forEach(function (b) { chips.push({ t: b, k: 'brand', v: b }); });
    if (shopState.inStockOnly) { chips.push({ t: 'In stock', k: 'stock' }); }
    if (shopState.deals) { chips.push({ t: 'On offer', k: 'deals' }); }
    if (shopState.newOnly) { chips.push({ t: 'New arrivals', k: 'new' }); }
    if (shopState.saved) { chips.push({ t: 'Saved items', k: 'saved' }); }
    if (shopState.q) { chips.push({ t: 'Search: ' + shopState.q, k: 'q' }); }
    if (shopState.min != null || shopState.max != null) {
      chips.push({ t: (shopState.min != null ? money(shopState.min) : 'Any') + ' – ' + (shopState.max != null ? money(shopState.max) : 'Any'), k: 'price' });
    }
    updateFilterCount(chips.length);
    set('#active-filters', chips.length
      ? chips.map(function (c) {
        return '<button class="chip" type="button" data-clear="' + esc(c.k) + '" data-val="' + esc(c.v || '') + '">' +
          esc(c.t) + ' ' + icons.close + '</button>';
      }).join('') + '<button class="chip" type="button" data-clear="all">Clear all</button>'
      : '');

    var af = $('#active-filters');
    if (af && !af._wired) {
      af._wired = true;
      af.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-clear]');
        if (!btn) { return; }
        var k = btn.getAttribute('data-clear');
        var v = btn.getAttribute('data-val');
        if (k === 'all') { clearAll(); return; }
        if (k === 'category') { toggleIn(shopState.categories, v, false); dropSubs(v); }
        if (k === 'sub') { toggleIn(shopState.subs, v, false); }
        if (k === 'brand') { toggleIn(shopState.brands, v, false); }
        if (k === 'stock') { shopState.inStockOnly = false; }
        if (k === 'deals') { shopState.deals = false; }
        if (k === 'new') { shopState.newOnly = false; }
        if (k === 'saved') { shopState.saved = false; }
        if (k === 'q') { shopState.q = ''; }
        if (k === 'price') { shopState.min = null; shopState.max = null; }
        shopState.page = 1; shopState.more = 0;
        buildFilters();
        renderShop();
      });
    }

    /* grid */
    if (!pageItems.length) {
      /* "Consoles" or "Sony" chosen, and nothing of it is listed yet: say so,
         rather than blaming the filters */
      var soon = shopState.saved ? '' :
        (shopState.categories.length === 1 && !C.countIn(shopState.categories[0]) ? C.categoryName(shopState.categories[0]) : '') ||
        (shopState.brands.length === 1 && !C.all().some(function (p) { return p.brand === shopState.brands[0]; }) ? shopState.brands[0] + ' products' : '');
      var emptyMsg = shopState.saved
        ? '<h3>No saved items yet</h3><p>Tap the heart on any product to keep it here for later.</p>'
        : soon
        ? '<h3>' + esc(soon) + ' are arriving soon</h3><p>None are listed online yet. Tell us the model you want and we will check stock and price for you.</p>'
        : '<h3>No products match these filters</h3><p>Try removing a filter, or ask us — we can often order items that are not listed.</p>';
      if (soon) { set('#result-count', 'Arriving soon'); }
      set('#shop-grid', '<div class="empty">' + emptyMsg +
        '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
        '<button class="btn btn-outline btn-sm" type="button" id="empty-clear">' + (soon ? 'See what is in stock' : 'Clear filters') + '</button>' +
        '<a class="btn btn-whatsapp btn-sm" href="' + A.WhatsApp.enquiry(soon || shopState.q || 'a product') + '" target="_blank" rel="noopener">' + icons.whatsapp + ' Ask on WhatsApp</a>' +
        '</div></div>');
      var ec = $('#empty-clear');
      if (ec) { ec.addEventListener('click', clearAll); }
    } else if (adding && $('#shop-grid').children.length) {
      /* "Show more": the new products join the ones already there */
      $('#shop-grid').insertAdjacentHTML('beforeend', list.slice(end - Math.min(adding, end - start), end).map(A.productCard).join(''));
    } else {
      var cards = pageItems.map(A.productCard);
      /* an ad row across the grid after the second row of cards */
      var gridAd = shopGridAd(pageItems.slice(0, shopState.perPage));
      if (gridAd && cards.length > 8) { cards.splice(8, 0, gridAd); }
      set('#shop-grid', cards.join(''));
    }

    /* "Show 24 more", with how far along the list is */
    var rest = list.length - end, more = $('#shop-more');
    if (more) {
      more.hidden = pages <= 1;
      more.innerHTML = pages <= 1 ? '' :
        '<p>' + (shopState.page > 1 ? 'Products ' + (start + 1) + ' to ' + end + ' of ' : 'You have seen ' + end + ' of ') + list.length + '</p>' +
        '<span class="shop-more-bar" aria-hidden="true"><i style="width:' + (100 * end / list.length).toFixed(1) + '%"></i></span>' +
        (rest ? '<button class="btn btn-outline" type="button" id="shop-more-btn">Show ' + Math.min(shopState.perPage, rest) + ' more</button>' : '');
      var mb = $('#shop-more-btn');
      if (mb) {
        mb.addEventListener('click', function () {
          var had = $('#shop-grid').children.length;
          shopState.more++;
          renderShop(Math.min(shopState.perPage, rest));
          /* carry on from the first new product with the keyboard */
          var next = $('#shop-grid').children[had], a = next && next.querySelector('h3 a');
          if (a) { a.focus({ preventScroll: true }); }
        });
      }
    }

    /* page numbers */
    if (pages <= 1) {
      set('#pagination', '');
    } else {
      var last = shopState.page + shopState.more;   /* with "Show more", several pages are on show */
      var html = '<button type="button" data-page="' + (shopState.page - 1) + '"' +
        (shopState.page === 1 ? ' disabled' : '') + ' aria-label="Previous page">‹</button>';
      /* first, last and the pages around the current one, with "…" between,
         so 24 pages don't fill four rows on a phone */
      var cur = last, prev = 0;
      for (var i = 1; i <= pages; i++) {
        var near = Math.abs(i - cur) <= 1 || (cur <= 3 && i <= 5) || (cur >= pages - 2 && i >= pages - 4);
        if (!(i === 1 || i === pages || near)) { continue; }
        if (i - prev > 1) { html += '<span class="pg-gap" aria-hidden="true">…</span>'; }
        html += '<button type="button" data-page="' + i + '" aria-label="Page ' + i + '"' +
          (i === cur ? ' aria-current="true"' : i >= shopState.page && i < cur ? ' class="is-shown"' : '') + '>' + i + '</button>';
        prev = i;
      }
      html += '<button type="button" data-page="' + (last + 1) + '"' +
        (last === pages ? ' disabled' : '') + ' aria-label="Next page">›</button>';
      set('#pagination', html);

      var pg = $('#pagination');
      if (!pg._wired) {
        pg._wired = true;
        pg.addEventListener('click', function (e) {
          var b = e.target.closest('[data-page]');
          if (!b || b.disabled) { return; }
          shopState.page = parseInt(b.getAttribute('data-page'), 10);
          shopState.more = 0;
          renderShop();
          window.scrollTo({ top: $('#shop-grid').getBoundingClientRect().top + window.pageYOffset - 120, behavior: 'smooth' });
        });
      }
    }
  }

  /* The banner row inside the shop grid (config.js -> shopGridAd): deals in
     the category being browsed, or across the shop, skipping the products
     already on the page. The colour changes from page to page. */
  function shopGridAd(onPage) {
    var cfg = storeConfig.shopGridAd;
    if (!cfg) { return ''; }
    var cat = shopState.categories.length === 1 ? shopState.categories[0] : null;
    var themes = cfg.themes && cfg.themes.length ? cfg.themes : ['violet'];
    var theme = themes[(shopState.page - 1) % themes.length];
    var ids = onPage.map(function (p) { return p.id; });
    var catName = cat ? C.categoryWords(cat) : '';
    var strip = cat ? A.Promo.strip({
      type: 'deals', theme: theme, kicker: 'PRICE DROPS · ' + C.categoryName(cat),
      title: 'Up to *{maxOff}% off* ' + catName, cta: 'All {deals} ' + catName + ' deals',
      points: cfg.points, href: 'shop.html?category=' + encodeURIComponent(cat) + '&deals=1',
      products: { category: cat, only: 'deals', sort: 'discount' }
    }, ids) : null;
    if (!strip && !shopState.deals) {
      strip = A.Promo.strip({ type: 'deals', theme: theme, points: cfg.points, href: 'shop.html?deals=1' }, ids);
    }
    if (!strip && !shopState.newOnly) {
      strip = A.Promo.strip({ type: 'new', theme: theme, points: cfg.points, href: 'shop.html?new=1' }, ids);
    }
    return strip ? '<div class="grid-ad">' + strip + '</div>' : '';
  }

  /* A designed ad strip at the end of a page (config.js -> pageAds[key]).
     Nothing shows when its products are all sold out. */
  function pageAd(key, exclude) {
    var ads = storeConfig.pageAds || {};
    var list = [].concat(ads[key] || []);
    var html = list.map(function (ad) { return ad ? A.Promo.strip(ad, exclude) : null; }).filter(Boolean)
      .map(function (h) { return '<div class="page-ad">' + h + '</div>'; }).join('');
    if (!html) { return; }
    var main = document.querySelector('main');
    if (!main) { return; }
    var sec = document.createElement('section');
    sec.className = 'section section--tight page-ads';
    sec.innerHTML = '<div class="wrap">' + html + '</div>';
    main.appendChild(sec);
  }

  /* =======================================================================
     PRODUCT DETAIL
     ===================================================================== */
  var pdpState = { product: null, qty: 1, image: 0 };

  function product() {
    A.init({ active: 'shop' });

    var slug = A.param('p');
    var p = slug ? C.bySlug(slug) : null;

    if (!p) {
      set('#pdp-root',
        '<div class="empty" style="margin:60px 0"><h3>Product not found</h3>' +
        '<p>That link may be out of date, or the item has been discontinued.</p>' +
        '<a class="btn btn-outline btn-sm" href="shop.html">Browse all products</a></div>');
      set('#pdp-crumbs', '<a href="index.html">Home</a><span>/</span><a href="shop.html">Shop</a>');
      UI.applyMeta({ title: 'Product not found' });
      return;
    }

    pdpState.product = p;
    pdpState.qty = 1;
    pdpState.image = 0;
    pdpHead();
    renderPdp();
    if (location.hash === '#notify') { goToNotify(); }
  }

  /* what belongs to the version on show: page title, search-engine data, breadcrumbs */
  function pdpHead() {
    var p = pdpState.product, name = C.title(p);
    A.Recent.push(p.id);

    UI.applyMeta({
      title: name,
      description: p.shortDescription || p.description,
      image: p.images[0],
      type: 'product',
      canonicalQuery: '?p=' + encodeURIComponent(p.slug)
    });

    UI.jsonLd({
      '@context': 'https://schema.org/',
      '@type': 'Product',
      name: name,
      image: p.images.map(function (u) { return /^https?:/i.test(u) ? u : String(storeConfig.siteUrl).replace(/\/$/, '') + '/' + u; }),
      description: p.shortDescription || p.description,
      sku: p.sku,
      brand: { '@type': 'Brand', name: p.brand },
      offers: {
        '@type': 'Offer',
        url: storeConfig.siteUrl + '/product.html?p=' + p.slug,
        priceCurrency: storeConfig.currency,
        price: C.price(p),
        availability: C.inStock(p) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        seller: { '@type': 'Organization', name: storeConfig.businessName }
      }
    }, 'pdp-ld');

    set('#pdp-crumbs',
      '<a href="index.html">Home</a><span>/</span>' +
      '<a href="shop.html">Shop</a><span>/</span>' +
      '<a href="shop.html?category=' + encodeURIComponent(p.category) + '">' + esc(C.categoryName(p.category)) + '</a>' +
      (p.subcategory ? '<span>/</span><a href="' + esc(C.subHref(p.category, p.subcategory)) + '">' + esc(p.subcategory) + '</a>' : '') +
      '<span>/</span><span aria-current="page">' + esc(C.family(p).length > 1 ? p.groupName : name) + '</span>');
  }

  /* ---- the versions of a product (variants.js) ---------------------------
     One row of choices for each thing that differs: storage, colour, RAM ...
     Every choice shows its price when prices differ, a photo for colours, and
     says so when it is sold out. A choice that does not exist together with
     the others is drawn dashed and leads to the closest version there is. */
  function pdpOptions(p) {
    var all = C.family(p);
    if (all.length < 2) { return ''; }
    return '<div class="opts" id="pdp-options">' + Variants.rows(all).map(function (r, i) {
      var now = String(p.options[r.name]);
      if (r.values.length < 2) { return '<p class="opt-one">' + esc(r.name) + ' <b>' + esc(now) + '</b></p>'; }
      var to = r.values.map(function (v) { return v === now ? { product: p, same: true } : Variants.choose(all, p, r.name, v); });
      var prices = to.map(function (t) { return C.price(t.product); });
      var priced = Math.max.apply(null, prices) > Math.min.apply(null, prices);
      var pics = to.map(function (t) { return (t.product.images || [])[0]; });
      var photos = /^colou?r$/i.test(r.name) && pics.every(function (src, k) { return src && pics.indexOf(src) === k; });
      return '<div class="opt" role="group" aria-labelledby="opt-k' + i + '">' +
        '<p class="opt-k" id="opt-k' + i + '">' + esc(r.name) + ' <b>' + esc(now) + '</b></p>' +
        '<div class="opt-list' + (photos ? ' has-pics' : '') + '">' + r.values.map(function (v, k) {
          var t = to[k], out = !C.inStock(t.product);
          var note = out ? 'Sold out' : (priced ? money(C.price(t.product)) : '');
          return '<button type="button" class="opt-b' + (v === now ? ' is-on' : '') + (t.same ? '' : ' is-far') + (out ? ' is-out' : '') + '"' +
            ' data-opt="' + esc(r.name) + '" data-val="' + esc(v) + '" aria-pressed="' + (v === now) + '"' +
            (t.same ? '' : ' title="Only as ' + esc(Variants.label(t.product)) + '"') + '>' +
            (photos ? '<span class="opt-pic">' + A.imgTag(pics[k], '') + '</span>' : '') +
            '<span class="opt-t"><b>' + esc(v) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') +
            (t.same ? '' : '<span class="sr-only">, only as ' + esc(Variants.label(t.product)) + '</span>') + '</span></button>';
        }).join('') + '</div></div>';
    }).join('') + '<p class="opt-note" id="opt-note" role="status"></p></div>';
  }

  /* show another version: its price, stock, photos and specifications, under its own address */
  function pickVersion(name, value) {
    var from = pdpState.product;
    if (String(from.options[name]) === value) { return; }
    var got = Variants.choose(C.family(from), from, name, value);
    if (!got) { return; }
    var p = got.product, wish = {};
    Object.keys(from.options).forEach(function (k) { wish[k] = from.options[k]; });
    wish[name] = value;

    pdpState.product = p;
    pdpState.image = 0;
    pdpState.qty = C.inStock(p) ? Math.min(pdpState.qty, Math.max(1, Number(p.stock) || 1)) : 1;
    try { history.replaceState(history.state, '', 'product.html?p=' + encodeURIComponent(p.slug)); } catch (e) { /* opened as a file */ }
    pdpHead();
    set('#pdp-top', pdpTop());
    set('#tab-desc', pdpText());
    set('#tab-specs', pdpSpecs());
    set('#pdp-inside', pdpInside());
    wirePdpTop();
    startInside();
    loadReviews(p, showReviews);

    var note = document.getElementById('opt-note');
    if (note) {
      note.textContent = got.same ? '' : 'There is no ' + Variants.label({ group: p.group, groupName: p.groupName, options: wish }) +
        ' version. This is the closest one: ' + Variants.label(p) + '.';
    }
    /* the buttons were drawn again: keep the keyboard where it was */
    Array.prototype.forEach.call(document.querySelectorAll('#pdp-options [data-opt]'), function (b) {
      if (b.getAttribute('data-opt') === name && b.getAttribute('data-val') === value) { b.focus({ preventScroll: true }); }
    });
  }

  function goToNotify() {
    var box = document.getElementById('notify');
    if (!box) { return; }
    box.scrollIntoView({ block: 'center' });
    var input = box.querySelector('input[name="to"]');
    if (input) { input.focus({ preventScroll: true }); }
  }

  /* photos, name, versions, price and the buy box */
  function pdpTop() {
    var p = pdpState.product, name = C.title(p);
    var title = C.family(p).length > 1 ? p.groupName : name;
    var onSale = C.discountPct(p) > 0;
    var out = !C.inStock(p);
    var saved = A.Wishlist.has(p.id);

    var stockChip = out
      ? '<span class="chip chip-out">Out of stock</span>'
      : (p.stock <= 5 ? '<span class="chip chip-low">Only ' + p.stock + ' left in stock</span>'
        : '<span class="chip chip-stock">In stock — ready to ship</span>');

    var many = p.images.length > 1;
    return '<div class="pdp">' +
        /* the photo sits in a framed box that never grows taller than the
           window: whole photo, zoom under the pointer, arrows and swipe */
        '<div class="pdp-gallery">' +
          '<div class="gallery-main" id="gallery-main" tabindex="0" aria-label="Product photos' + (many ? ', use the arrow keys for more' : '') + '">' +
            '<div class="gallery-zoom" id="gallery-zoom">' + A.imgTag(p.images[pdpState.image], name) + '</div>' +
            (C.discountPct(p) >= 5 ? '<span class="gallery-badge">−' + C.discountPct(p) + '%</span>' : '') +
            (many
              ? '<button class="gallery-nav prev" type="button" data-step="-1" aria-label="Previous photo">' + icons.chevronLeft + '</button>' +
                '<button class="gallery-nav next" type="button" data-step="1" aria-label="Next photo">' + icons.chevronRight + '</button>' +
                '<span class="gallery-count" id="gallery-count">' + (pdpState.image + 1) + ' / ' + p.images.length + '</span>'
              : '') +
          '</div>' +
          (many ? '<div class="gallery-thumbs" id="gallery-thumbs">' +
            p.images.map(function (src, i) {
              return '<button type="button" data-img="' + i + '" aria-current="' + (i === pdpState.image ? 'true' : 'false') +
                '" aria-label="View image ' + (i + 1) + '">' + A.imgTag(src, '') + '</button>';
            }).join('') +
          '</div>' : '') +
          (hasInside(p) ? '<a class="pdp-inside-link" href="#look-inside">' + icons.cpu + '<span><b>Look inside this laptop</b><small>See every part, labelled</small></span><span aria-hidden="true">↓</span></a>' : '') +
        '</div>' +

        '<div>' +
          '<p class="pdp-brand">' + esc(p.brand) + '</p>' +
          '<h1' + (title.length > 90 ? ' class="is-long"' : '') + '>' + esc(title) + '</h1>' +
          '<a class="pdp-rating" id="pdp-rating" href="#reviews" hidden></a>' +
          '<div class="pdp-meta">' + stockChip +
            '<span class="sku">SKU: ' + esc(p.sku) + '</span>' +
            '<span class="chip">' + esc(C.categoryName(p.category)) + '</span>' +
            (p.newProduct ? '<span class="chip chip-new">New</span>' : '') +
          '</div>' +
          '<div class="pdp-price"><span class="now">' + money(C.price(p)) + '</span>' +
            (onSale ? '<span class="was">' + money(p.price) + '</span><span class="off">Save ' + C.discountPct(p) + '%</span>' : '') +
          '</div>' +
          '<p class="pdp-vat">Price excludes 5% VAT (added at checkout)</p>' +
          pdpOptions(p) +
          (out ? '' : '<div class="pdp-eta" id="pdp-eta">' + pdpEta() + '</div>') +
          '<p class="pdp-short">' + esc(p.shortDescription || '') + '</p>' +

          '<div class="buybox">' +
            (out ? '<div class="nt-host" id="notify">' + A.Notify.html(p) + '</div>' +
              '<a class="btn btn-whatsapp btn-block" id="pdp-whatsapp" href="' + A.WhatsApp.product(p, 1) + '" target="_blank" rel="noopener">' +
                icons.whatsapp + ' Ask about it on WhatsApp</a>' :
            '<div class="buy-row">' +
              '<div class="qty">' +
                '<button type="button" id="qty-dec" aria-label="Decrease quantity">−</button>' +
                '<span id="qty-value">' + pdpState.qty + '</span>' +
                '<button type="button" id="qty-inc" aria-label="Increase quantity">+</button>' +
              '</div>' +
              '<button class="btn btn-primary" type="button" data-add="' + esc(p.id) + '" data-qty-source="qty-value">Add to cart</button>' +
            '</div>' +
            '<div class="buy-actions">' +
              '<button class="btn btn-gold" type="button" id="buy-now">Buy now</button>' +
              '<a class="btn btn-whatsapp" id="pdp-whatsapp" href="' + A.WhatsApp.product(p, pdpState.qty) + '" target="_blank" rel="noopener">' +
                icons.whatsapp + ' Order on WhatsApp</a>' +
            '</div>') +
            '<button class="btn btn-ghost btn-block" type="button" data-wish="' + esc(p.id) + '" aria-pressed="' + (saved ? 'true' : 'false') + '">' +
              (saved ? icons.heartFill : icons.heart) + ' ' + (saved ? 'Saved' : 'Save for later') + '</button>' +
            '<ul class="assurance">' +
              '<li>' + icons.check + '<span>Genuine product with manufacturer warranty</span></li>' +
              '<li>' + icons.check + '<span>Cash on delivery available across the UAE</span></li>' +
              '<li>' + icons.check + '<span><a href="returns.html">' + esc(storeConfig.returnWindowDays) + '-day returns</a> on unopened items</span></li>' +
              '<li>' + icons.check + '<span>Free Normal delivery on orders over ' + money(storeConfig.freeDeliveryOver) + '</span></li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function pdpText() {
    var p = pdpState.product;
    return '<p>' + esc(p.description || p.shortDescription || '') + '</p>' +
      ((p.tags || []).length ? '<div class="pcard-meta">' + p.tags.map(function (t) {
        return '<a class="chip" href="shop.html?q=' + encodeURIComponent(t) + '">' + esc(t) + '</a>';
      }).join('') + '</div>' : '');
  }

  function pdpSpecs() {
    var p = pdpState.product;
    return '<table class="spec-table"><tbody>' + Object.keys(p.specifications || {}).map(function (k) {
      return '<tr><th scope="row">' + esc(k) + '</th><td>' + esc(p.specifications[k]) + '</td></tr>';
    }).join('') + '</tbody></table>' +
      /* Icecat's free product data asks for this mention and link on every product that uses it */
      (p.specsFrom === 'Icecat' ? '<p class="spec-credit"><a href="https://icecat.biz" target="_blank" rel="noopener noreferrer">Specs Icecat</a>. ' +
        'Product details are supplied as they are and may contain mistakes. Ask us about anything important before you order.</p>' : '');
  }

  /* laptops: the machine that comes apart as you scroll (fx.js) */
  function hasInside(p) {
    return typeof Fx !== 'undefined' && storeConfig.insideOnProductPages !== false && C.inStock(p) && Fx.worthIt(p);
  }
  function pdpInside() {
    return !hasInside(pdpState.product) ? '' :
      '<section class="section section--tight pdp-inside" id="look-inside">' +
        '<div class="section-head"><div><div class="rule-gold"></div><h2>Look inside</h2>' +
        '<p>Scroll down and this laptop comes apart, every part labelled from its specifications.</p></div></div>' +
        '<div id="pdp-xv"></div>' +
      '</section>';
  }
  function startInside() {
    var p = pdpState.product;
    if (!hasInside(p)) { return; }
    var mine = (storeConfig.insideLaptops || []).filter(function (it) { return it.id === p.id; })[0];
    if (!Fx.inside('#pdp-xv', [{ id: p.id, theme: mine && mine.theme }], { single: true, kicker: 'Look inside' })) {
      var sec = document.getElementById('look-inside');
      if (sec) { sec.remove(); }
      var lnk = document.querySelector('.pdp-inside-link');
      if (lnk) { lnk.remove(); }
    }
  }

  function renderPdp() {
    var p = pdpState.product;
    set('#pdp-root',
      '<div id="pdp-top">' + pdpTop() + '</div>' +

      '<div class="tabs" role="tablist" id="reviews">' +
        '<button role="tab" type="button" data-tab="desc" aria-selected="true">Description</button>' +
        '<button role="tab" type="button" data-tab="specs" aria-selected="false">Specifications</button>' +
        '<button role="tab" type="button" data-tab="delivery" aria-selected="false">Delivery &amp; warranty</button>' +
        '<button role="tab" type="button" data-tab="reviews" aria-selected="false" hidden>Reviews <em class="tab-n" id="tab-n-reviews"></em></button>' +
      '</div>' +
      '<div class="tabpanel" id="tab-desc">' + pdpText() + '</div>' +
      '<div class="tabpanel" id="tab-specs" hidden>' + pdpSpecs() + '</div>' +
      '<div class="tabpanel" id="tab-delivery" hidden>' +
        deliveryTerms() +
        '<p>You can also collect from our shop in ' + esc(storeConfig.address.city) + ' during opening hours.</p>' +
        '<p>Every item carries the manufacturer warranty stated in the specifications. Unopened items can be returned within ' +
        esc(storeConfig.returnWindowDays) + ' days of delivery. If an item arrives damaged, faulty or wrong, tell us within 24 hours with photos, and we replace it. ' +
        'See our <a href="returns.html">Return &amp; refund policy</a>. Keep the box and accessories for any warranty claim.</p>' +
        '<p>For warranty help, message us on WhatsApp at ' + esc(storeConfig.phone) + ' with your order reference.</p>' +
      '</div>' +
      '<div class="tabpanel" id="tab-reviews" hidden></div>' +

      '<div id="pdp-inside">' + pdpInside() + '</div>' +

      '<section class="section section--tight" style="padding-bottom:0">' +
        '<div class="section-head"><div><div class="rule-gold"></div><h2>Related products</h2></div>' +
        '<a class="link-more" href="shop.html?category=' + encodeURIComponent(p.category) + '">All ' + esc(C.categoryName(p.category)) + '</a></div>' +
        '<div class="grid-products cols-4" id="related-grid">' + C.related(p, 4).map(A.productCard).join('') + '</div>' +
      '</section>' +

      '<div class="pdp-ad" id="pdp-ad"></div>' +
      recentlyViewedBlock(p));

    wirePdpTop();
    wirePdpTabs();
    startInside();
    loadReviews(p, showReviews);

    /* more deals in the same category, under the related products */
    var adHost = document.getElementById('pdp-ad');
    if (adHost) {
      var catName = C.categoryName(p.category);
      var shownIds = [p.id].concat(C.related(p, 4).map(function (r) { return r.id; }));
      var strip = A.Promo.strip({
        type: 'deals', theme: (storeConfig.productPageAd || {}).theme || 'violet',
        kicker: 'MORE DEALS · ' + catName, title: 'Up to *{maxOff}% off* ' + C.categoryWords(p.category),
        cta: 'See all {deals} deals', points: (storeConfig.productPageAd || {}).points,
        href: 'shop.html?category=' + encodeURIComponent(p.category) + '&deals=1',
        products: { category: p.category, only: 'deals', sort: 'discount' }
      }, shownIds) || A.Promo.strip({ type: 'deals', theme: 'violet', href: 'shop.html?deals=1' }, shownIds);
      if (strip && storeConfig.productPageAd !== null) { adHost.innerHTML = strip; } else { adHost.remove(); }
    }
  }

  function recentlyViewedBlock(p) {
    var own = C.family(p);
    var ids = A.Recent.list().filter(function (id) { return own.indexOf(C.byId(id)) === -1; }).slice(0, 4);
    if (!ids.length) { return ''; }
    return '<section class="section section--tight">' +
      '<div class="section-head"><div><div class="rule-gold"></div><h2>Recently viewed</h2></div></div>' +
      '<div class="grid-products cols-4">' + ids.map(function (id) { return A.productCard(C.byId(id)); }).join('') + '</div>' +
      '</section>';
  }

  /* the parts that are drawn again for every version */
  function wirePdpTop() {
    var p = pdpState.product;
    var opts = $('#pdp-options');
    if (opts) {
      opts.addEventListener('click', function (e) {
        var b = e.target.closest('[data-opt]');
        if (b) { pickVersion(b.getAttribute('data-opt'), b.getAttribute('data-val')); }
      });
    }
    var main = $('#gallery-main'), thumbs = $('#gallery-thumbs'), n = p.images.length;

    function showImage(i) {
      pdpState.image = (i + n) % n;
      set('#gallery-zoom', A.imgTag(p.images[pdpState.image], C.title(p)).replace('<img ', '<img class="is-new" '));
      var count = $('#gallery-count');
      if (count) { count.textContent = (pdpState.image + 1) + ' / ' + n; }
      if (thumbs) {
        Array.prototype.forEach.call(thumbs.children, function (node, k) {
          node.setAttribute('aria-current', k === pdpState.image ? 'true' : 'false');
          if (k === pdpState.image) {
            /* keep the picked thumbnail in view without moving the page */
            var left = node.offsetLeft - (thumbs.clientWidth - node.offsetWidth) / 2;
            if (thumbs.scrollTo) { thumbs.scrollTo({ left: left, behavior: 'smooth' }); } else { thumbs.scrollLeft = left; }
          }
        });
      }
    }
    if (thumbs) {
      thumbs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-img]');
        if (b) { showImage(parseInt(b.getAttribute('data-img'), 10)); }
      });
    }
    main.addEventListener('click', function (e) {
      var step = e.target.closest('[data-step]');
      if (step) { showImage(pdpState.image + parseInt(step.getAttribute('data-step'), 10)); }
    });
    main.addEventListener('keydown', function (e) {
      if (n < 2) { return; }
      if (e.key === 'ArrowRight') { showImage(pdpState.image + 1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { showImage(pdpState.image - 1); e.preventDefault(); }
    });
    /* swipe on touch screens */
    var sx = null, sy = null;
    main.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    main.addEventListener('touchend', function (e) {
      if (sx === null || n < 2) { return; }
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { showImage(pdpState.image + (dx < 0 ? 1 : -1)); }
      sx = null;
    });
    /* zoom under the pointer (mouse and trackpad only) */
    if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      main.addEventListener('pointermove', function (e) {
        if (e.target.closest('.gallery-nav')) { main.classList.remove('is-zoom'); return; }
        var r = main.getBoundingClientRect();
        main.style.setProperty('--zx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        main.style.setProperty('--zy', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
        main.classList.add('is-zoom');
      });
      main.addEventListener('pointerleave', function () { main.classList.remove('is-zoom'); });
    }

    function setQty(n) {
      var max = Math.max(1, Math.min(Number(p.stock) || 1, 99));
      pdpState.qty = Math.min(Math.max(1, n), max);
      $('#qty-value').textContent = pdpState.qty;
      $('#pdp-whatsapp').setAttribute('href', A.WhatsApp.product(p, pdpState.qty));
      if (n > max) { UI.toast('Only ' + max + ' available — message us for more'); }
    }
    if ($('#qty-inc')) { /* not there while it is out of stock */
      $('#qty-inc').addEventListener('click', function () { setQty(pdpState.qty + 1); });
      $('#qty-dec').addEventListener('click', function () { setQty(pdpState.qty - 1); });
    }

    var buyNow = $('#buy-now');
    if (buyNow) {
      buyNow.addEventListener('click', function () {
        if (Cart.add(p.id, pdpState.qty)) { window.location.href = 'checkout.html'; }
      });
    }

  }

  function wirePdpTabs() {
    var tabs = document.querySelectorAll('[data-tab]');
    Array.prototype.forEach.call(tabs, function (btn) {
      btn.addEventListener('click', function () {
        Array.prototype.forEach.call(tabs, function (b) {
          var on = b === btn;
          b.setAttribute('aria-selected', on ? 'true' : 'false');
          document.getElementById('tab-' + b.getAttribute('data-tab')).hidden = !on;
        });
      });
    });
  }

  /* ---- customer reviews ------------------------------------------------
     Customers rate what they bought from the tracking page once it is
     delivered; a review shows here after the shop approves it in the Orders
     desk. Fetched from the order server, kept for 5 minutes per tab. Until a
     product has a review, nothing about reviews shows. */
  var revCache = {};
  /* all versions of a product share their reviews: "id,id,id" */
  function reviewIds(p) { return C.family(p).map(function (v) { return v.id; }).join(','); }

  function loadReviews(p, done) {
    var ids = reviewIds(p);
    if (revCache[ids]) { done(revCache[ids]); return; }
    var key = 'aziz.reviews.' + ids;
    try {
      var c = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (c && c.d && Date.now() - c.t < 5 * 60 * 1000) { revCache[ids] = c.d; done(c.d); return; }
    } catch (e) { /* private mode */ }
    if (!window.fetch) { return; }
    var base = String(storeConfig.apiBase || '').replace(/\/+$/, '');
    fetch(base + '/api/reviews?product=' + encodeURIComponent(ids))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || typeof d.count !== 'number') { return; }
        revCache[ids] = d;
        try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) { /* full or private */ }
        done(d);
      })
      .catch(function () { /* no reviews shown when the server cannot be reached */ });
  }

  /* five stars, filled to the nearest tenth: 4.3 fills four and a third */
  function starRow(n) {
    var out = '';
    for (var i = 1; i <= 5; i++) {
      var fill = Math.max(0, Math.min(1, n - i + 1));
      out += '<span class="st"><i style="width:' + Math.round(fill * 100) + '%"></i></span>';
    }
    return '<span class="stars" aria-hidden="true">' + out + '</span>';
  }

  function reviewDate(at) {
    try { return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' }); }
    catch (e) { return new Date(at).toDateString(); }
  }

  function showReviews(d) {
    var p = pdpState.product;
    if (!p || !d || !d.count || d.product !== reviewIds(p)) { return; }
    var avg = Math.round(d.average * 10) / 10;
    var words = d.count + ' review' + (d.count === 1 ? '' : 's');
    var label = avg.toFixed(1) + ' out of 5 stars from ' + words;

    var top = document.getElementById('pdp-rating');
    if (top) {
      top.innerHTML = starRow(avg) + '<b>' + avg.toFixed(1) + '</b><span class="rc">' + words + '</span>';
      top.setAttribute('aria-label', label + '. Read the reviews');
      top.hidden = false;
      top.addEventListener('click', function (e) { e.preventDefault(); openReviews(true); });
    }
    var n = document.getElementById('tab-n-reviews');
    if (n) { n.textContent = d.count; }
    var tab = document.querySelector('[data-tab="reviews"]');
    if (tab) { tab.hidden = false; }

    var panel = document.getElementById('tab-reviews');
    if (panel) {
      var bars = [5, 4, 3, 2, 1].map(function (s) {
        var k = (d.bars && d.bars[s]) || 0;
        return '<li><span>' + s + '<span class="sr-only"> stars</span></span><i><b style="width:' + Math.round(k / d.count * 100) + '%"></b></i><span>' + k + '</span></li>';
      }).join('');
      var items = (d.reviews || []).map(function (r, i) {
        return '<li class="rev-item"' + (i >= 6 ? ' hidden' : '') + '>' +
          '<div class="rev-top"><span role="img" aria-label="' + r.stars + ' out of 5 stars">' + starRow(r.stars) + '</span>' +
            '<time datetime="' + esc(new Date(r.at).toISOString()) + '">' + esc(reviewDate(r.at)) + '</time></div>' +
          (r.text ? '<p class="rev-text">' + esc(r.text) + '</p>' : '') +
          '<p class="rev-by"><span><b>' + esc(r.name || 'A customer') + '</b>' + (r.city ? ', ' + esc(r.city) : '') + '</span>' +
            '<span class="rev-ok">' + icons.check + 'Bought from us</span></p>' +
        '</li>';
      }).join('');
      panel.innerHTML =
        '<div class="rev-wrap">' +
          '<div class="rev-sum">' +
            '<p class="rev-avg"><b>' + avg.toFixed(1) + '</b><span>out of 5</span></p>' +
            '<span role="img" aria-label="' + esc(label) + '">' + starRow(avg) + '</span>' +
            '<p class="rev-count">From ' + words + ' by people who bought it</p>' +
            '<ul class="rev-bars">' + bars + '</ul>' +
            '<p class="rev-how">Only customers who bought this from us can review it, once it has been delivered.</p>' +
          '</div>' +
          '<div><ol class="rev-items">' + items + '</ol>' +
            ((d.reviews || []).length > 6 ? '<button class="btn btn-outline btn-sm" type="button" id="rev-more">Show all ' + d.reviews.length + ' reviews</button>' : '') +
          '</div>' +
        '</div>';
      var more = document.getElementById('rev-more');
      if (more) {
        more.addEventListener('click', function () {
          Array.prototype.forEach.call(panel.querySelectorAll('.rev-item[hidden]'), function (li) { li.hidden = false; });
          more.remove();
        });
      }
    }

    reviewsLd(p, d, avg);
    if (location.hash === '#reviews') { openReviews(true); }
  }

  function openReviews(scroll) {
    var tab = document.querySelector('[data-tab="reviews"]');
    if (!tab || tab.hidden) { return; }
    tab.click();
    if (scroll) {
      var to = document.getElementById('reviews');
      var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (to) { to.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); }
    }
  }

  /* adds the rating to the product's structured data, for search results */
  function reviewsLd(p, d, avg) {
    var tags = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < tags.length; i++) {
      var obj;
      try { obj = JSON.parse(tags[i].textContent); } catch (e) { continue; }
      if (!obj || obj['@type'] !== 'Product') { continue; }
      obj.aggregateRating = { '@type': 'AggregateRating', ratingValue: avg, reviewCount: d.count, bestRating: 5, worstRating: 1 };
      obj.review = (d.reviews || []).slice(0, 5).map(function (r) {
        return {
          '@type': 'Review',
          author: { '@type': 'Person', name: r.name || 'Customer' },
          datePublished: new Date(r.at).toISOString().slice(0, 10),
          reviewRating: { '@type': 'Rating', ratingValue: r.stars, bestRating: 5, worstRating: 1 },
          reviewBody: r.text || undefined
        };
      });
      tags[i].textContent = JSON.stringify(obj);
      return;
    }
  }

  /* the delivery promise on a product page, for an order placed now: both
     speeds, or Normal only while Urgent is not offered */
  function pdpEta() {
    if (typeof Delivery === 'undefined') { return '<span>' + esc(storeConfig.deliveryTime) + '</span>'; }
    var ch = UI.deliveryChoices(0);
    return icons.truck + '<span>' +
      (ch.urgent ? '<span class="pdp-eta-row"><b>Urgent delivery:</b> arrives ' + esc(ch.urgent.when) +
        (ch.urgent.note ? ' <small>' + esc(ch.urgent.note) + '</small>' : '') + '</span>' : '') +
      '<span class="pdp-eta-row"><b>Normal delivery:</b> arrives ' + esc(ch.normal.when) +
        ' <small>free on orders over ' + esc(money(storeConfig.freeDeliveryOver)) + '</small></span></span>';
  }

  /* the delivery rules in words, from config.js (product page tab) */
  function deliveryTerms() {
    var c = storeConfig, free = money(c.freeDeliveryOver);
    if (typeof Delivery === 'undefined') { return '<p>' + esc(c.deliveryTime) + '.</p>'; }
    var off = Delivery.urgentOffText(c);
    return '<p><b>Normal delivery</b> arrives within ' + esc(c.normalDeliveryTime) + ' of your order: ' +
      money(c.deliveryFee) + ', free on orders over ' + free + '.</p>' +
      '<p><b>Urgent delivery</b> arrives within ' + esc(c.urgentDeliveryTime) + ' of your order: ' + money(c.urgentDeliveryFee) +
      ', or ' + money(c.urgentDeliveryFeeOver) + ' on orders over ' + free + '.' +
      (off ? ' It is not offered ' + esc(off) + '.' : '') + '</p>' +
      '<p>We deliver ' + esc(Delivery.workDaysText(c)) + ' to every emirate, and take orders every day. ' +
      'Times are Dubai time; public holidays may add a day.</p>';
  }

  /* =======================================================================
     CHECKOUT
     ===================================================================== */
  function checkout() {
    A.init({ active: 'checkout', meta: { title: 'Checkout', description: 'Complete your order — cash on delivery or WhatsApp confirmation.' } });
    renderCheckoutSummary();
    renderDeliveryOptions();
    renderPaymentOptions();
    wireCheckout();
  }

  /* Normal / Urgent delivery with live times and prices for an order placed
     now (rules: delivery.js, numbers: config.js). The choice changes the
     delivery charge everywhere, and the card payment server charges the same.
     On Saturday after the cut-off and on Sunday only Normal is offered. */
  function renderDeliveryOptions() {
    var host = $('#speed-options');
    if (!host) { return; }
    if (typeof Delivery === 'undefined') { host.closest('.panel').remove(); return; }
    var sub = Cart.subtotal(), ch = UI.deliveryChoices(sub), picked = Cart.speed();
    var free = storeConfig.freeDeliveryOver;
    function price(fee) { return fee === 0 ? 'Free' : money(fee); }
    function option(id, title, c, hint) {
      var on = picked === id;
      return '<label class="pay-option speed-option' + (on ? ' is-selected' : '') + '" data-speed="' + id + '">' +
        '<input type="radio" name="speed" value="' + id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="speed-body">' +
          '<span class="speed-head"><b>' + title + '</b><b class="speed-price">' + price(c.fee) + '</b></span>' +
          '<span class="speed-when">Arrives <strong>' + esc(c.when) + '</strong></span>' +
          (c.note ? '<span class="speed-note">' + esc(c.note) + '</span>' : '') +
          (hint ? '<span class="speed-note">' + esc(hint) + '</span>' : '') +
        '</span></label>';
    }
    var focused = document.activeElement && document.activeElement.name === 'speed' ? document.activeElement.value : null;
    var off = Delivery.urgentOffText(storeConfig);
    var urgentHint = [off ? 'Not offered ' + off : '',
      sub < free ? money(storeConfig.urgentDeliveryFeeOver) + ' on orders over ' + money(free) : ''].filter(Boolean).join(' · ');
    host.innerHTML =
      option('normal', 'Normal delivery', ch.normal, sub < free ? 'Free on orders over ' + money(free) : '') +
      (ch.urgent ? option('urgent', 'Urgent delivery', ch.urgent, urgentHint) : '');
    if (focused) { var back = host.querySelector('input[value="' + focused + '"]'); if (back) { back.focus(); } }
    var note = $('#speed-sub');
    if (note) {
      note.textContent = 'Dubai time. We deliver ' + Delivery.workDaysText(storeConfig) + ', to every emirate; orders are taken every day.' +
        (ch.urgent || !off ? '' : ' Urgent delivery is not offered ' + off + '.');
    }
    if (!host.dataset.wired) {
      host.dataset.wired = '1';
      host.addEventListener('change', function (e) {
        if (!e.target || e.target.name !== 'speed') { return; }
        Cart.speed(e.target.value);
        renderDeliveryOptions();
        UI.renderCart(); /* drawer, counts and (through onCartChange) the order summary */
      });
    }
  }

  function renderCheckoutSummary() {
    var items = Cart.detailed();
    var host = $('#order-summary');
    if (!host) { return; }

    if (!items.length) {
      host.innerHTML = '<h2>Order summary</h2><p class="panel-sub">Your cart is empty.</p>' +
        '<a class="btn btn-outline btn-block" href="shop.html">Browse products</a>';
      var form = $('#checkout-form');
      if (form) { form.classList.add('hide'); }
      var notice = $('#empty-notice');
      if (notice) { notice.classList.remove('hide'); }
      return;
    }

    host.innerHTML = '<h2>Order summary</h2><p class="panel-sub">' + items.length + ' product' + (items.length > 1 ? 's' : '') + ' · prices exclude VAT, added below</p>' +
      '<div class="summary-lines">' + items.map(function (it) {
        return '<div class="sline">' + A.imgTag(it.product.images[0], C.title(it.product)) +
          '<span><span class="sn">' + esc(C.title(it.product)) + '</span><br>' +
          '<span class="sq">' + it.qty + ' × ' + money(C.price(it.product)) + '</span></span>' +
          '<span style="font-weight:700">' + money(it.lineTotal) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="totals">' +
        '<div class="trow"><span>Subtotal</span><span>' + money(Cart.subtotal()) + '</span></div>' +
        (Cart.savings() > 0 ? '<div class="trow" style="color:var(--success)"><span>You save</span><span>' + money(Cart.savings()) + '</span></div>' : '') +
        '<div class="trow"><span>' + esc(Cart.speedName()) + '</span><span>' + (Cart.delivery() === 0 ? 'Free' : money(Cart.delivery())) + '</span></div>' +
        (Cart.arrival() ? '<div class="trow trow-note"><span>Arrives</span><span>' + esc(Cart.arrival()) + '</span></div>' : '') +
        (Cart.vatPortion() > 0 ? '<div class="trow"><span>' + Cart.vatLabel() + '</span><span>' + money(Cart.vatPortion()) + '</span></div>' : '') +
        '<div class="trow grand"><span>Total</span><span>' + money(Cart.total()) + '</span></div>' +
      '</div>' +
      '<a class="btn btn-ghost btn-block btn-sm" href="shop.html">Continue shopping</a>';
  }

  function renderPaymentOptions() {
    var host = $('#payment-options');
    if (!host) { return; }
    host.innerHTML = storeConfig.paymentMethods.map(function (m, i) {
      var disabled = !m.enabled;
      return '<label class="pay-option' + (disabled ? ' is-disabled' : '') + '" data-pay="' + esc(m.id) + '">' +
        '<input type="radio" name="payment" value="' + esc(m.label) + '"' +
        (disabled ? ' disabled' : '') + (i === 0 ? ' checked' : '') + '>' +
        '<span><b>' + esc(m.label) + '</b><span>' + esc(m.note) + '</span></span></label>';
    }).join('');

    host.addEventListener('change', function () {
      Array.prototype.forEach.call(host.querySelectorAll('.pay-option'), function (opt) {
        var input = opt.querySelector('input');
        opt.classList.toggle('is-selected', input.checked);
      });
    });
    var first = host.querySelector('input:checked');
    if (first) { first.closest('.pay-option').classList.add('is-selected'); }
  }

  function wireCheckout() {
    var form = $('#checkout-form');
    if (!form) { return; }

    ['f-name', 'f-phone', 'f-email', 'f-address', 'f-city'].forEach(function (id) {
      var field = document.getElementById(id);
      if (field) { field.addEventListener('input', function () { field.classList.remove('invalid'); }); }
    });

    $('#place-order').addEventListener('click', function () {
      if (!Cart.detailed().length) { UI.toast('Your cart is empty'); return; }

      var ok = true;
      function check(fieldId, valid) {
        var f = document.getElementById(fieldId);
        if (valid) { f.classList.remove('invalid'); } else { f.classList.add('invalid'); ok = false; }
      }
      var name = $('#i-name').value.trim();
      var phone = $('#i-phone').value.trim();
      var email = $('#i-email').value.trim();
      var address = $('#i-address').value.trim();
      var city = $('#i-city').value.trim();
      var notes = $('#i-notes').value.trim();

      check('f-name', name.length >= 2);
      check('f-phone', phone.replace(/\D/g, '').length >= 9);
      check('f-email', email === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
      check('f-address', address.length >= 8);
      check('f-city', city.length >= 2);

      if (!ok) {
        UI.toast('Please check the highlighted fields');
        var firstBad = form.querySelector('.field.invalid input, .field.invalid textarea, .field.invalid select');
        if (firstBad) { firstBad.focus(); }
        return;
      }

      var paymentInput = form.querySelector('input[name="payment"]:checked');
      var payment = paymentInput ? paymentInput.value : storeConfig.paymentMethods[0].label;
      var payOption = paymentInput ? paymentInput.closest('.pay-option') : null;
      var paymentId = payOption ? payOption.getAttribute('data-pay') : storeConfig.paymentMethods[0].id;
      var items = Cart.detailed().map(function (it) { return { id: it.product.id, qty: it.qty }; });
      var speed = Cart.speed();

      /* The order goes to the shop's server first, which gives it its number
         (AZ-AX001 ...); the confirmation then offers it on WhatsApp with that
         number. The message is written now, with a mark where the number goes,
         because the cart is emptied straight away. */
      var MARK = '\uE000';
      var draft = A.WhatsApp.orderText({
        name: name, phone: phone, email: email,
        address: address.replace(/\s*\n\s*/g, ', '),
        city: city, payment: payment, notes: notes
      }, MARK);
      var whatsappUrl = function (ref) {
        return A.WhatsApp.link(ref ? draft.replace(MARK, ref)
          : draft.split('\n').filter(function (line) { return line.indexOf(MARK) === -1; }).join('\n'));
      };

      set('#checkout-root',
        '<div class="panel order-done is-placing" id="order-done">' +
          '<div class="order-done-mark" aria-hidden="true">' + icons.check + '</div>' +
          '<h2 class="order-done-title" id="order-title" tabindex="-1">Placing your order…</h2>' +
          '<p class="order-number" id="order-number" hidden>Your order number<strong id="order-ref"></strong></p>' +
          '<div class="order-sync" id="order-sync" role="status" aria-live="polite"></div>' +
          '<div class="order-wa" id="order-wa"></div>' +
          '<div id="order-acts" class="order-acts">' +
            '<a class="btn btn-outline btn-sm" href="shop.html">Continue shopping</a>' +
            '<a class="btn btn-outline btn-sm" href="tel:' + esc(storeConfig.phoneDial) + '">Call the shop</a>' +
          '</div>' +
        '</div>');
      Cart.clear();
      document.getElementById('order-done').scrollIntoView({ block: 'start', behavior: 'smooth' });   // the number, not the page banner

      var done = false;
      function offerWhatsApp(ref, note) {
        var box = document.getElementById('order-wa');
        if (!box) { return; }
        box.innerHTML = (note ? '<p class="order-wa-note">' + note + '</p>' : '') +
          '<a class="btn btn-whatsapp" href="' + esc(whatsappUrl(ref)) + '" target="_blank" rel="noopener">' + icons.whatsapp +
          (ref ? ' Send on WhatsApp' : ' Send on WhatsApp now') + '</a>';
      }
      function title(text) {
        var t = document.getElementById('order-title');
        if (t) { t.textContent = text; }
      }

      sendOrderToShop({
        rid: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12),
        items: items, payment: paymentId, delivery: speed,
        customer: { name: name, phone: phone, email: email, address: address, city: city, notes: notes }
      }, document.getElementById('order-sync'), {
        /* the shop has it: its number, tracking, and WhatsApp with the number */
        done: function (d) {
          done = true;
          var root = document.getElementById('order-done');
          if (root) { root.className = 'panel order-done is-placed'; }
          title('Order placed');
          var num = document.getElementById('order-number');
          if (num && d.ref) { document.getElementById('order-ref').textContent = d.ref; num.hidden = false; }
          offerWhatsApp(d.ref, 'Send it to us on WhatsApp too, and we will confirm stock, delivery time and payment there.');
          var t = document.getElementById('order-title');
          if (t) { t.focus({ preventScroll: true }); }
        },
        /* the server is slow to wake up: the customer need not wait */
        slow: function () {
          if (done) { return; }
          offerWhatsApp('', 'You can send your order on WhatsApp now. Your order number will show here as soon as it is ready.');
        },
        /* it never reached the server: WhatsApp is how the shop gets it */
        failed: function () {
          var root = document.getElementById('order-done');
          if (root) { root.className = 'panel order-done is-failed'; }
          title('Send your order on WhatsApp');
          offerWhatsApp('', '');
        }
      });
    });
  }

  /* once the server has the order: a button to its live tracking page
     (track.html), which also remembers it so the page opens it next time */
  function offerTracking(ref, key) {
    var url = 'track.html?o=' + encodeURIComponent(ref) + '&k=' + encodeURIComponent(key);
    try { localStorage.setItem('aziz.track.last', JSON.stringify({ ref: ref, key: key })); } catch (e) { /* private mode */ }
    var row = document.getElementById('order-acts');
    if (row && !document.getElementById('order-track')) {
      row.insertAdjacentHTML('afterbegin', '<a class="btn btn-gold btn-sm" id="order-track" href="' + url + '">' + icons.truck + ' Track your order</a>');
    }
  }

  /* The order goes to the shop's server, which gives it its number, alerts
     the shop (email, WhatsApp) and lists it on the orders desk. Sent as
     text/plain with keepalive: no CORS pre-check, and the browser still
     delivers it if the tab is closed while the server (Render's free plan)
     wakes up. A retry is safe: the request id (rid) stays the same, so the
     server gives the same number and recognises the repeat.
     on.done(answer) once it is there, on.slow() after 15 seconds without an
     answer, on.failed() when it cannot get there. */
  function sendOrderToShop(payload, box, on) {
    var base = String(storeConfig.apiBase || '').replace(/\/+$/, '');
    var tries = 0;
    var waking = null, slow = null;
    function show(state, html) {
      if (!box) { return; }
      box.className = 'order-sync is-' + state;
      box.innerHTML = html;
    }
    function stop() { clearTimeout(waking); clearTimeout(slow); }
    function failed() {
      stop();
      show('warn', icons.whatsapp + '<span><b>Please press Send on WhatsApp</b> so we get your order — ' +
        'it could not reach the shop automatically. You can also call us on ' + esc(storeConfig.phone) + '.</span>');
      on.failed();
    }
    function attempt() {
      tries++;
      fetch(base + '/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(payload),
        keepalive: true
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; });
      }).then(function (x) {
        if (x.ok) {
          stop();
          if (x.d.track && x.d.ref) { offerTracking(x.d.ref, x.d.track); }
          show('done', icons.check + '<span><b>The shop has your order.</b> We will call or WhatsApp you to confirm' +
            (x.d.email ? ', and a confirmation is on its way to ' + esc(payload.customer.email) : '') + '.</span>');
          on.done(x.d);
          return;
        }
        if ((x.status >= 500 || x.status === 429) && tries < 3) { setTimeout(attempt, tries * 5000); return; }
        failed();
      }).catch(function () {
        if (tries < 3) { setTimeout(attempt, tries * 5000); } else { failed(); }
      });
    }
    show('sending', '<i class="order-sync-spin" aria-hidden="true"></i><span>Sending your order to the shop…</span>');
    waking = setTimeout(function () {
      if (box && box.classList.contains('is-sending')) {
        box.querySelector('span').textContent = 'Sending your order to the shop… the server is waking up, this can take up to a minute.';
      }
    }, 6000);
    slow = setTimeout(function () { on.slow(); }, 15000);
    attempt();
  }

  /* =======================================================================
     CONTACT
     ===================================================================== */
  function contact() {
    A.init({
      active: 'contact',
      meta: { title: 'Contact & Store Location', description: 'Call, WhatsApp or visit ' + storeConfig.businessName + ' in Dubai. Opening hours, address and directions.' }
    });
    pageAd('contact');

    var a = storeConfig.address;

    set('#contact-cards',
      '<div class="contact-card"><h3>PHONE</h3><a href="tel:' + esc(storeConfig.phoneDial) + '">' + esc(storeConfig.phone) + '</a></div>' +
      '<div class="contact-card"><h3>WHATSAPP</h3><a href="' + A.WhatsApp.enquiry('a product') + '" target="_blank" rel="noopener">' + esc(storeConfig.phone) + '</a></div>' +
      '<div class="contact-card"><h3>EMAIL</h3><a href="mailto:' + esc(storeConfig.email) + '">' + esc(storeConfig.email) + '</a></div>' +
      '<div class="contact-card"><h3>ADDRESS</h3><p style="font-weight:500;font-size:14px">' +
        esc(a.line1) + '<br>' + esc(a.line2) + '<br>' + esc(a.city) + ', ' + esc(a.country) + '</p></div>');

    set('#hours-table', storeConfig.hours.map(function (h) {
      return '<tr><td>' + esc(h.day) + '</td><td>' + esc(h.time) + '</td></tr>';
    }).join(''));

    set('#contact-map', '<iframe title="Store location map" src="' + esc(storeConfig.googleMapsEmbed) +
      '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>');

    var socialLinks = Object.keys(storeConfig.social || {}).filter(function (k) {
      return storeConfig.social[k] && icons[k];
    }).map(function (k) {
      return '<a href="' + esc(storeConfig.social[k]) + '" target="_blank" rel="noopener" aria-label="' + k + '" ' +
        'style="width:40px;height:40px;display:grid;place-items:center;border:1px solid var(--line);border-radius:3px">' + icons[k] + '</a>';
    }).join('');
    set('#contact-social', socialLinks);
    /* no profiles filled in (config.js -> social): hide the empty "Follow us" */
    if (!socialLinks) {
      ['#contact-social', '#contact-social-title'].forEach(function (s) { var el = $(s); if (el) { el.hidden = true; } });
    }

    /* contact form — sends through WhatsApp or email, no backend required */
    var btn = $('#contact-send');
    if (!btn) { return; }

    ['cf-name', 'cf-phone', 'cf-message'].forEach(function (id) {
      var f = document.getElementById(id);
      if (f) { f.addEventListener('input', function () { f.classList.remove('invalid'); }); }
    });

    btn.addEventListener('click', function () {
      var ok = true;
      function check(fid, valid) {
        var f = document.getElementById(fid);
        if (valid) { f.classList.remove('invalid'); } else { f.classList.add('invalid'); ok = false; }
      }
      var name = $('#ci-name').value.trim();
      var phone = $('#ci-phone').value.trim();
      var subject = $('#ci-subject').value;
      var message = $('#ci-message').value.trim();

      check('cf-name', name.length >= 2);
      check('cf-phone', phone.replace(/\D/g, '').length >= 9);
      check('cf-message', message.length >= 10);
      if (!ok) { UI.toast('Please complete the highlighted fields'); return; }

      var text = [
        'Hello ' + storeConfig.businessName + ',',
        '',
        'Subject: ' + subject,
        'Name: ' + name,
        'Phone: ' + phone,
        '',
        message
      ].join('\n');

      var channel = form_channel();
      if (channel === 'email') {
        window.location.href = 'mailto:' + storeConfig.email +
          '?subject=' + encodeURIComponent(subject + ' — ' + name) +
          '&body=' + encodeURIComponent(text);
      } else {
        window.open(A.WhatsApp.link(text), '_blank', 'noopener');
      }
      UI.toast('Opening your ' + (channel === 'email' ? 'email app' : 'WhatsApp') + '…');
    });

    function form_channel() {
      var checked = document.querySelector('input[name="channel"]:checked');
      return checked ? checked.value : 'whatsapp';
    }
  }

  /* =======================================================================
     ABOUT (static content page — just needs chrome + meta)
     ===================================================================== */
  function about() {
    A.init({
      active: 'about',
      meta: { title: 'About Us', description: 'Who we are: ' + storeConfig.legalName + ', computer hardware suppliers in Dubai.' }
    });
    set('#about-contact',
      '<a class="btn btn-whatsapp btn-sm" href="' + A.WhatsApp.enquiry('your services') + '" target="_blank" rel="noopener">' +
        icons.whatsapp + ' Message us</a>' +
      '<a class="btn btn-outline btn-sm" href="contact.html">Visit the store</a>');
    pageAd('about');
  }

  /* Plain content pages (privacy, terms, returns): header, footer, page title */
  function simple(title, description, adKey) {
    A.init({ meta: { title: title, description: description } });
    pageAd(adKey || ({ 'Privacy policy': 'privacy', 'Terms & conditions': 'terms', 'Returns & refunds': 'returns' }[title] || 'info'));
  }

  /* =======================================================================
     404
     ===================================================================== */
  function notFound() {
    A.init({ meta: { title: 'Page not found' } });
    /* something to do instead of leaving: what is popular right now */
    var main = document.querySelector('main');
    var picks = C.collapse(C.all().filter(function (p) { return p.featured && C.inStock(p); })).slice(0, 4);
    if (main && picks.length) {
      var sec = document.createElement('section');
      sec.className = 'section section--tight';
      sec.innerHTML = '<div class="wrap"><div class="section-head"><div><div class="rule-gold"></div><h2>Popular right now</h2>' +
        '<p>While you are here, these are flying off the shelf.</p></div><a class="link-more" href="shop.html">All products</a></div>' +
        '<div class="grid-products cols-4">' + picks.map(A.productCard).join('') + '</div></div>';
      main.appendChild(sec);
    }
    pageAd('notFound', picks.map(function (p) { return p.id; }));
  }

  /* called by App when the cart changes, so open pages stay in sync */
  function onCartChange() {
    if (document.getElementById('order-summary')) { renderCheckoutSummary(); }
    if (document.getElementById('speed-options')) { renderDeliveryOptions(); }
  }
  /* called by App every 30 s: dates and cut-offs move with the clock */
  function onClockTick() {
    if (document.getElementById('speed-options')) { renderDeliveryOptions(); }
    if (document.getElementById('order-summary') && Cart.detailed().length) { renderCheckoutSummary(); }
    var eta = document.getElementById('pdp-eta');
    if (eta) { eta.innerHTML = pdpEta(); }
  }
  function onWishChange() {
    if (shopState.saved && document.getElementById('shop-grid')) { renderShop(); }
  }

  return {
    home: home,
    shop: shop,
    product: product,
    checkout: checkout,
    contact: contact,
    about: about,
    simple: simple,
    notFound: notFound,
    onCartChange: onCartChange,
    onClockTick: onClockTick,
    onWishChange: onWishChange
  };
})();
