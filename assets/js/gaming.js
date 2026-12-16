/* ==========================================================================
   GAMING PAGE (gaming.html)
   --------------------------------------------------------------------------
   Shows every product with "gaming: true" in products.js, and nothing else.
   Tick or untick "Gaming" in the product importer, or add / remove the line
   by hand, and the whole page follows: the light rack, the counts, the
   filters and the grid.

   THE LIGHT RACK. Every graphics chip in stock is one light tube. Taller
   means stronger; a tube lights up when the visitor's budget reaches the
   lowest price of that chip. Beside it: the strongest product the budget
   buys. Prices and stock are read from products.js, so it is never out of
   date. The budget it starts on is set in config.js -> gamingPage.

   Nothing to set up for new chips: "RTX 6070 Ti" or "RX 9080 XT" in a
   product's name is read and placed on the rack by itself.
   ========================================================================== */

var Gaming = (function () {
  'use strict';

  /* ------------------------------------------------- reading the catalogue */

  /* The graphics chip of a product: { name: 'RTX 5070 Ti', power: 83 } or
     null. The name is searched first, then the specifications. "power" only
     puts the chips in order: the class (50, 60, 70 ...) counts most, a newer
     generation and Ti / Super / XT a little. Workstation cards (RTX PRO,
     RTX A400, RTX 4000 Ada) are not gaming chips and stay off the rack. */
  function chip(p) {
    var specs = p.specifications || {};
    return chipIn(p.name) || chipIn(Object.keys(specs).map(function (k) { return specs[k]; }).join(' | '));
  }

  function chipIn(text) {
    var t = String(text || '').replace(/[®™]/g, ' '), m, power;
    m = /\bRTX[\s-]*([2-9])0([5-9])0(?!\d)[\s-]*(Ti[\s-]*Super|Ti|Super)?(?![a-z])/i.exec(t);
    if (m) {
      var plus = (m[3] || '').replace(/[\s-]+/g, '').toLowerCase(); /* 'Ti Super', 'Ti-SUPER' and 'TiSUPER' alike */
      power = Number(m[2]) * 10 + (Number(m[1]) - 3) * 4 + (plus ? (plus === 'tisuper' ? 7 : 5) : 0);
      return {
        name: 'RTX ' + m[1] + '0' + m[2] + '0' + (plus ? ' ' + { ti: 'Ti', 'super': 'Super', tisuper: 'Ti Super' }[plus] : ''),
        power: power
      };
    }
    m = /\bRX[\s-]*(\d)(\d)(\d)0(?!\d)[\s-]*(XTX|XT|GRE)?(?![a-z])/i.exec(t);
    if (m) {
      var gen = Number(m[1]), plusA = (m[4] || '').toUpperCase();
      /* RX 9070: the class is the third digit. RX 6600 / 7900: the second. */
      power = m[2] === '0'
        ? Number(m[3]) * 10 + (gen - 9) * 4 + 8
        : ({ 5: 50, 6: 56, 7: 64, 8: 70, 9: 74 }[m[2]] || 50) + (gen - 6) * 4;
      power += plusA === 'XTX' ? 8 : plusA === 'XT' ? 4 : 0;
      return { name: 'RX ' + m[1] + m[2] + m[3] + '0' + (plusA ? ' ' + plusA : ''), power: power };
    }
    return null;
  }

  /* what a chip of this strength is made for, and the colour of its light.
     A laptop chip runs cooler than the desktop card with the same name. */
  function tier(power, category) {
    var n = power - (category === 'laptops' ? 8 : 0);
    if (n < 62) { return { c: '61,220,151', plays: 'Made for Full HD' }; }
    if (n < 74) { return { c: '56,182,255', plays: 'Made for Full HD and 1440p' }; }
    if (n < 86) { return { c: '182,112,255', plays: 'Made for 1440p and 4K' }; }
    return { c: '255,128,66', plays: 'Made for 4K' };
  }

  /* one tube per chip, cheapest first:
     [{ name, power, from, items: [products, dearest first] }] */
  function rack(list, priceOf) {
    var by = {};
    list.forEach(function (p) {
      var c = chip(p);
      if (!c || !(Number(p.stock) > 0)) { return; }
      var t = by[c.name] || (by[c.name] = { name: c.name, power: c.power, from: Infinity, items: [] });
      t.items.push(p);
      t.from = Math.min(t.from, priceOf(p));
    });
    return Object.keys(by).map(function (k) {
      by[k].items.sort(function (a, b) { return priceOf(b) - priceOf(a); });
      return by[k];
    }).sort(function (a, b) { return (a.from - b.from) || (a.power - b.power); });
  }

  function up50(n) { return Math.ceil(n / 50) * 50; }

  /* The slider runs under the tubes: position 0 is the first tube, 1 the
     second, 2.5 halfway between the third and fourth. Returns the budget at
     that position; at the last tube there is no upper limit. */
  function budgetAt(tubes, pos) {
    if (pos >= tubes.length - 1) { return Infinity; }
    var i = Math.max(0, Math.floor(pos));
    var a = up50(tubes[i].from), b = up50(tubes[i + 1].from);
    return Math.floor((a + (b - a) * (pos - i)) / 50) * 50;
  }
  function positionOf(tubes, budget) {
    for (var i = 0; i < tubes.length - 1; i++) {
      var a = up50(tubes[i].from), b = up50(tubes[i + 1].from);
      if (budget < b) { return Math.max(0, i + (b > a ? (budget - a) / (b - a) : 0)); }
    }
    return tubes.length - 1;
  }

  /* the strongest chip the budget reaches, and the best-equipped (dearest)
     product with that chip that still fits */
  function pick(tubes, budget, priceOf) {
    var best = null;
    tubes.forEach(function (t) {
      if (t.from <= budget && (!best || t.power > best.power)) { best = t; }
    });
    if (!best) { return null; }
    var fits = best.items.filter(function (p) { return priceOf(p) <= budget; });
    return { tube: best, product: fits[0] };
  }

  /* a graphics card in short: ['16 GB GDDR7', '256-bit'], only what its name states */
  function cardSpecs(p) {
    var n = String(p.name || ''), kind = /\bGDDR\dX?\b/i.exec(n), gb = /\b(\d{1,2})\s*GB\b/i.exec(n), bus = /\b\d{2,3}-bit\b/i.exec(n);
    return [gb ? gb[1] + ' GB' + (kind ? ' ' + kind[0].toUpperCase() : '') : '', bus ? bus[0] : ''].filter(Boolean);
  }

  /* --------------------------------------------------------------- the page */

  var STEP = 100; /* slider steps between two tubes */

  function page() {
    var A = App, C = A.Catalog, esc = A.esc, money = A.money, icons = A.icons, cfg = storeConfig.gamingPage || {};
    var $ = function (s, root) { return (root || document).querySelector(s); };
    var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var gear = C.all().filter(function (p) { return p.gaming; });

    /* versions of one product (variants.js) count once */
    var models = C.collapse(gear);
    var counts = {};
    models.forEach(function (p) { counts[p.category] = (counts[p.category] || 0) + 1; });
    var types = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    var list = function (words) {
      return words.length > 1 ? words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1] : words.join('');
    };
    var typeWords = types.map(function (t) { return C.categoryName(t).toLowerCase(); });

    A.init({
      active: 'gaming',
      meta: {
        title: 'Gaming laptops, graphics cards and gear',
        description: models.length + ' gaming products in stock in Dubai: ' + list(typeWords) +
          '. Set your budget and see the strongest graphics it buys.'
      }
    });

    if (!gear.length) {
      $('#gx-stage').hidden = true;
      $('#gx-gear').innerHTML = '<div class="wrap"><div class="empty"><h3>Gaming stock is on its way</h3>' +
        '<p>Nothing is listed here right now. Tell us what you play and your budget, and we will find it for you.</p>' +
        '<a class="btn btn-whatsapp btn-sm" href="' + A.WhatsApp.enquiry('gaming products') + '" target="_blank" rel="noopener">' +
        icons.whatsapp + ' Ask on WhatsApp</a></div></div>';
      return;
    }

    /* the filters, kept in the address so a link or a refresh shows the same list */
    var MORE = 24;   /* products shown at first, and added by "Show more" */
    var state = {
      type: counts[A.param('type')] ? A.param('type') : '',
      chip: A.param('chip') || '', brand: A.param('brand') || '',
      sort: A.param('sort') || 'featured', fits: false, shown: MORE
    };

    /* ---------------------------------------------------- the light rack */
    var racks = {};
    types.forEach(function (t) {
      var tubes = rack(gear.filter(function (p) { return p.category === t; }), C.price);
      if (tubes.length > 1) { racks[t] = { tubes: tubes }; }
    });
    var rackTypes = Object.keys(racks).sort(function (a, b) {
      return (b === 'laptops') - (a === 'laptops') || racks[b].tubes.length - racks[a].tubes.length;
    });
    var now = { type: racks[state.type] ? state.type : rackTypes[0], pos: 0, budget: 0, pick: null };

    function wantedPosition(type) {
      var tubes = racks[type].tubes;
      var start = (cfg.startBudget || {})[type];
      return start ? positionOf(tubes, start) : (tubes.length - 1) * 0.6;
    }

    function drawStage() {
      var host = $('#gx-stage');
      if (!rackTypes.length) { host.classList.add('is-plain'); }
      $('#gx-lead').textContent = rackTypes.length
        ? 'Slide to your budget. Every graphics chip it reaches lights up, and you see the strongest one it buys.'
        : list(typeWords).replace(/^./, function (c) { return c.toUpperCase(); }) + ', in stock in Dubai.';
      if (!rackTypes.length) { $('#gx-panel').remove(); $('#gx-rack').remove(); $('#gx-pick').remove(); return; }

      $('#gx-switch').innerHTML = rackTypes.length < 2 ? '' : rackTypes.map(function (t) {
        return '<button type="button" data-rack="' + esc(t) + '" aria-pressed="' + (t === now.type) + '">' +
          (icons[(C.category(t) || {}).icon] || icons.box) + '<span>' + esc(C.categoryName(t)) + '</span></button>';
      }).join('');
      $('#gx-switch').addEventListener('click', function (e) {
        var b = e.target.closest('[data-rack]');
        if (!b || b.getAttribute('data-rack') === now.type) { return; }
        now.type = b.getAttribute('data-rack');
        Array.prototype.forEach.call(this.children, function (x) { x.setAttribute('aria-pressed', x === b); });
        drawRack();
        powerOn(wantedPosition(now.type), 700);
      });

      var range = $('#gx-range'), tubesHost = $('#gx-tubes');
      range.addEventListener('input', function () { stopPower(); moveTo(range.value / STEP); });

      /* the tubes themselves can be tapped or dragged along */
      var drag = null;
      function posAt(x) {
        var r = tubesHost.getBoundingClientRect(), n = racks[now.type].tubes.length;
        return Math.max(0, Math.min(n - 1, (x - r.left) / r.width * n - 0.5));
      }
      var surface = $('#gx-touch');
      surface.addEventListener('pointerdown', function (e) {
        if (e.button) { return; }
        drag = { x: e.clientX, moved: false };
        try { surface.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
      });
      surface.addEventListener('pointermove', function (e) {
        if (!drag) { return; }
        if (Math.abs(e.clientX - drag.x) > 6) { drag.moved = true; }
        if (drag.moved) { stopPower(); moveTo(posAt(e.clientX)); }
      });
      surface.addEventListener('pointerup', function (e) {
        if (drag && !drag.moved) { powerOn(Math.round(posAt(e.clientX)), 350); }
        drag = null;
      });
      surface.addEventListener('pointercancel', function () { drag = null; });

      $('#gx-pick').addEventListener('click', function (e) {
        var b = e.target.closest('[data-see]');
        if (!b) { return; }
        state.type = now.type; state.chip = now.pick.tube.name; state.brand = ''; state.fits = false; state.shown = MORE;
        drawGear();
        var head = $('#gx-gear-title');
        head.focus({ preventScroll: true });
        head.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      });

      drawRack();
      powerOn(wantedPosition(now.type), 1300);
    }

    function drawRack() {
      var tubes = racks[now.type].tubes, n = tubes.length;
      var weakest = Math.min.apply(null, tubes.map(function (t) { return t.power; }));
      var strongest = Math.max.apply(null, tubes.map(function (t) { return t.power; }));
      var host = $('#gx-rack');
      host.style.setProperty('--n', n);
      host.classList.toggle('is-many', n > 10);
      $('#gx-tubes').innerHTML = tubes.map(function (t, i) {
        var h = 40 + 60 * (strongest > weakest ? (t.power - weakest) / (strongest - weakest) : 1);
        return '<div class="gx-tube" style="--h:' + h.toFixed(1) + '%;--c:' + tier(t.power, now.type).c + ';--i:' + i + '"><i></i></div>';
      }).join('');
      $('#gx-names').innerHTML = tubes.map(function (t) {
        var m = /^(\S+)\s(.*)$/.exec(t.name);
        return '<span><b><small>' + esc(m[1]) + '</small> ' + esc(m[2]) + '</b><em>' + esc(money(t.from).replace(/^\D+/, '')) + '</em></span>';
      }).join('');
      var range = $('#gx-range');
      range.max = (n - 1) * STEP;
      now.pos = 0; now.pick = null;
    }

    function moveTo(pos) {
      var tubes = racks[now.type].tubes;
      now.pos = pos;
      now.budget = budgetAt(tubes, pos);
      var got = pick(tubes, now.budget, C.price);
      var top = now.budget === Infinity, text = money(top ? up50(tubes[tubes.length - 1].from) : now.budget);

      var range = $('#gx-range');
      if (document.activeElement !== range || Math.abs(range.value / STEP - pos) > 0.02) { range.value = Math.round(pos * STEP); }
      range.style.setProperty('--at', (tubes.length > 1 ? pos / (tubes.length - 1) * 100 : 100) + '%');
      range.setAttribute('aria-valuetext', text + (top ? ' and up' : '') + (got ? ', strongest: ' + got.tube.name : ''));
      $('#gx-budget').textContent = text + (top ? '+' : '');

      Array.prototype.forEach.call($('#gx-tubes').children, function (el, i) {
        el.classList.toggle('on', tubes[i].from <= now.budget);
        el.classList.toggle('is-best', !!got && tubes[i] === got.tube);
        $('#gx-names').children[i].classList.toggle('on', tubes[i].from <= now.budget);
      });
      if (got) { $('#gx-stage').style.setProperty('--gx', 'rgb(' + tier(got.tube.power, now.type).c + ')'); }
      showPick(got);
      if (state.fits) { later(drawGear); }
      else { fitsLabel(); }
    }

    /* the tubes come on one after the other (a tap or a switch does it faster) */
    var power = 0;
    function stopPower() { cancelAnimationFrame(power); power = 0; }
    function powerOn(to, ms) {
      stopPower();
      if (still || document.hidden) { moveTo(to); return; }
      var from = now.pos, t0 = 0;
      (function frame(t) {
        if (t && !t0) { t0 = t; }
        var k = t ? Math.min(1, (t - t0) / ms) : 0;
        moveTo(from + (to - from) * (1 - Math.pow(1 - k, 3)));
        power = k < 1 ? requestAnimationFrame(frame) : 0;
      })(0);
    }

    var timer = 0;
    function later(fn) { clearTimeout(timer); timer = setTimeout(fn, 140); }

    /* the strongest product within the budget. The words change at once, the
       photo a moment later, so a quick slide doesn't download ten of them */
    var photo = 0;
    function showPick(got) {
      var host = $('#gx-pick');
      if (!got || (now.pick && now.pick.product.id === got.product.id && now.pick.tube === got.tube)) { now.pick = got || now.pick; return; }
      now.pick = got;
      var p = got.product, tr = tier(got.tube.power, now.type), off = C.discountPct(p);
      var href = 'product.html?p=' + encodeURIComponent(p.slug);
      var specs = now.type === 'graphics-cards' ? cardSpecs(p)
        : C.keySpecs(p).filter(function (s) { return s.indexOf(got.tube.name) === -1; });
      var many = C.collapse(got.tube.items).length, noun = C.categoryName(now.type).toLowerCase();
      $('.gx-pick-chip', host).textContent = got.tube.name;
      $('.gx-pick-plays', host).textContent = tr.plays;
      $('.gx-pick-name', host).innerHTML = '<a href="' + href + '">' + esc(A.Promo.shortName(p)) + '</a>';
      $('.gx-pick-specs', host).innerHTML = specs.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
      $('.gx-pick-price', host).innerHTML = '<b>' + esc(money(C.price(p))) + '</b>' + (off ? '<s>' + esc(money(p.price)) + '</s>' : '');
      $('.gx-pick-do', host).innerHTML =
        '<button class="btn gx-add" type="button" data-add="' + esc(p.id) + '" aria-label="Add ' + esc(C.title(p)) + ' to cart">' + icons.cart + ' Add to cart</button>' +
        (many > 1 ? '<button class="gx-see" type="button" data-see>See all ' + many + '<span>&nbsp;' + esc(got.tube.name) + ' ' + esc(noun) + '</span></button>'
                  : '<a class="gx-see" href="' + href + '">See the details</a>');
      clearTimeout(photo);
      photo = setTimeout(function () {
        var a = $('.gx-pick-img', host);
        a.href = href;
        a.innerHTML = A.imgTag(p.images && p.images[0], '').replace(' loading="lazy"', '');
        if (!still && a.animate) { a.firstChild.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' }); }
      }, $('.gx-pick-img img', host) || power ? 160 : 0);
    }

    /* ------------------------------------------------------- all the gear */
    function inType(p) { return !state.type || p.category === state.type; }
    function chipName(p) { var c = chip(p); return c ? c.name : ''; }

    function chosen() {
      var out = gear.filter(function (p) {
        return inType(p) && (!state.chip || chipName(p) === state.chip) && (!state.brand || p.brand === state.brand) &&
          (!state.fits || C.price(p) <= now.budget);
      });
      var strength = function (p) { var c = chip(p); return c ? c.power : 0; };
      var first = { featured: function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || C.discountPct(b) - C.discountPct(a); },
        power: function (a, b) { return strength(b) - strength(a) || C.price(a) - C.price(b); },
        'price-asc': function (a, b) { return C.price(a) - C.price(b); },
        'price-desc': function (a, b) { return C.price(b) - C.price(a); },
        discount: function (a, b) { return C.discountPct(b) - C.discountPct(a); } };
      return C.collapse(out).sort(function (a, b) {
        return (C.inStock(b) ? 1 : 0) - (C.inStock(a) ? 1 : 0) || (first[state.sort] || first.featured)(a, b);
      });
    }

    /* <option>s with how many there are, most first (chips: strongest first) */
    function options(sel, any, items, value) {
      sel.innerHTML = '<option value="">' + any + '</option>' + items.map(function (x) {
        return '<option value="' + esc(x.v) + '"' + (x.v === value ? ' selected' : '') + '>' + esc(x.v) + ' (' + x.n + ')</option>';
      }).join('');
    }
    function tally(items, of) {
      var by = {};
      items.forEach(function (p) { var v = of(p); if (v) { (by[v] = by[v] || []).push(p); } });
      return Object.keys(by).map(function (v) { return { v: v, n: C.collapse(by[v]).length }; });
    }

    function fitsLabel() {
      var label = $('#gx-fits');
      if (!label) { return; }
      label.hidden = !rackTypes.length || (now.budget === Infinity && !state.fits);
      $('span', label).textContent = now.budget === Infinity ? 'Any budget' : 'Up to ' + money(now.budget);
    }

    function drawGear() {
      var pool = gear.filter(inType);
      /* a chip or brand that this type doesn't have is dropped rather than showing an empty page */
      if (state.chip && !pool.some(function (p) { return chipName(p) === state.chip; })) { state.chip = ''; }
      if (state.brand && !pool.some(function (p) { return p.brand === state.brand; })) { state.brand = ''; }

      $('#gx-types').innerHTML = [''].concat(types).map(function (t) {
        return '<button type="button" data-type="' + esc(t) + '" aria-pressed="' + (t === state.type) + '">' +
          (t ? (icons[(C.category(t) || {}).icon] || icons.box) : '') +
          '<span>' + esc(t ? C.categoryName(t) : 'Everything') + '</span><b>' + (t ? counts[t] : models.length) + '</b></button>';
      }).join('');

      var power = {};
      pool.forEach(function (p) { var c = chip(p); if (c) { power[c.name] = c.power; } });
      var chips = tally(pool.filter(function (p) { return !state.brand || p.brand === state.brand; }), chipName)
        .sort(function (a, b) { return power[b.v] - power[a.v]; });
      options($('#gx-chip'), 'Any graphics', chips, state.chip);
      $('#gx-chip').parentNode.hidden = !Object.keys(power).length;
      options($('#gx-brand'), 'Any brand', tally(pool.filter(function (p) { return !state.chip || chipName(p) === state.chip; }), function (p) { return p.brand; })
        .sort(function (a, b) { return b.n - a.n; }), state.brand);
      $('#gx-sort').value = state.sort;
      if (!$('#gx-sort').value) { $('#gx-sort').value = state.sort = 'featured'; }
      $('#gx-fits input').checked = state.fits;
      fitsLabel();

      var out = chosen(), shown = out.slice(0, state.shown), left = out.length - shown.length;
      var filtersOn = state.chip || state.brand || state.fits;
      $('#gx-count').innerHTML = (out.length === 1 ? '1 product' : out.length + ' products') +
        (filtersOn ? ' <button type="button" id="gx-clear">Clear filters</button>' : '');
      $('#gx-grid').innerHTML = shown.length ? shown.map(A.productCard).join('')
        : '<div class="empty"><h3>Nothing fits those filters</h3><p>Raise the budget or clear the filters. We can also order what you are looking for.</p>' +
          '<a class="btn btn-whatsapp btn-sm" href="' + A.WhatsApp.enquiry([state.brand, state.chip, 'gaming gear'].filter(Boolean).join(' ')) +
          '" target="_blank" rel="noopener">' + icons.whatsapp + ' Ask on WhatsApp</a></div>';
      var more = $('#gx-more');
      more.hidden = !left;
      more.textContent = 'Show ' + Math.min(MORE, left) + ' more';

      var q = ['type', 'chip', 'brand'].filter(function (k) { return state[k]; }).map(function (k) { return k + '=' + encodeURIComponent(state[k]); });
      if (state.sort !== 'featured') { q.push('sort=' + state.sort); }
      try { history.replaceState(null, '', location.pathname + (q.length ? '?' + q.join('&') : '') + location.hash); } catch (e) { /* opened as a file */ }
    }

    function wireGear() {
      $('#gx-types').addEventListener('click', function (e) {
        var b = e.target.closest('[data-type]');
        if (!b) { return; }
        state.type = b.getAttribute('data-type'); state.shown = MORE;
        drawGear();
        $('[aria-pressed="true"]', this).focus({ preventScroll: true });
      });
      [['#gx-chip', 'chip'], ['#gx-brand', 'brand'], ['#gx-sort', 'sort']].forEach(function (s) {
        $(s[0]).addEventListener('change', function () { state[s[1]] = this.value; state.shown = MORE; drawGear(); });
      });
      $('#gx-fits input').addEventListener('change', function () { state.fits = this.checked; state.shown = MORE; drawGear(); });
      $('#gx-count').addEventListener('click', function (e) {
        if (e.target.id !== 'gx-clear') { return; }
        state.chip = state.brand = ''; state.fits = false; state.shown = MORE;
        drawGear();
        $('#gx-gear-title').focus({ preventScroll: true });
      });
      $('#gx-more').addEventListener('click', function () {
        var had = state.shown;
        state.shown += MORE;
        drawGear();
        /* carry on from the first new product with the keyboard */
        var next = $('#gx-grid').children[had];
        if (next) { var a = $('h3 a', next); if (a) { a.focus({ preventScroll: true }); } }
      });
    }

    drawStage();
    wireGear();
    drawGear();
  }

  return { chip: chip, tier: tier, rack: rack, budgetAt: budgetAt, positionOf: positionOf, pick: pick, page: page };
})();
