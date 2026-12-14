/* ==========================================================================
   AZIZ COMPUTERS — VARIANTS
   --------------------------------------------------------------------------
   One product, several versions of it: the same phone in 256GB or 512GB, the
   same laptop with 16GB or 32GB RAM, the same tablet in silver or grey.

   In products.js every version stays a product of its own, with its own
   price, stock, photos, SKU and page. Three extra lines tie them together:

     group:     'iphone-18-pro-max',          the same for every version
     groupName: 'iPhone 18 Pro Max',          the name customers see
     options:   { Storage: '256GB', Colour: 'Burgundy' },   what differs

   The shop then shows them as ONE card, and the product page lets the
   customer choose. The Product Importer fills these lines in for you.

   Used by the website AND by server.js, so an order always says exactly
   which version was bought.
   ========================================================================== */
var Variants = (function () {
  'use strict';

  var CAPACITY = /^(\d+(?:\.\d+)?)\s*(GB|TB)\b/i;

  function has(p) { return !!(p && p.group && p.groupName && p.options); }

  function price(p) { return (p.salePrice != null && p.salePrice < p.price) ? p.salePrice : p.price; }
  function inStock(p) { return Number(p.stock) > 0; }

  /* 'RAM', '16GB' -> '16GB RAM' · 'SSD', '512GB (8-core GPU)' -> '512GB SSD (8-core GPU)' */
  function words(name, value) {
    var v = String(value == null ? '' : value).trim();
    if (!v) { return ''; }
    if (/^(ram|ssd|hdd)$/i.test(name) && v.toLowerCase().indexOf(name.toLowerCase()) === -1) {
      return CAPACITY.test(v) ? v.replace(CAPACITY, '$& ' + name.toUpperCase()) : v + ' ' + name.toUpperCase();
    }
    if (/^edition$/i.test(name) && v.length < 10 && !/edition/i.test(v)) { return v + ' edition'; }
    if (/^comes with$/i.test(name)) { return 'with ' + v.charAt(0).toLowerCase() + v.slice(1); }
    return v;
  }

  /* '512GB, Burgundy' */
  function label(p) {
    return has(p) ? Object.keys(p.options).map(function (k) { return words(k, p.options[k]); }).filter(Boolean).join(', ') : '';
  }

  /* 'iPhone 18 Pro Max — 512GB, Burgundy'; a product without versions keeps its own name */
  function fullName(p) {
    if (!has(p)) { return String((p && p.name) || ''); }
    var l = label(p);
    return p.groupName + (l ? ' — ' + l : '');
  }

  /* { group: [its versions, cheapest first] }, only where there are two or more */
  function families(products) {
    var by = {};
    products.forEach(function (p) { if (has(p)) { (by[p.group] = by[p.group] || []).push(p); } });
    Object.keys(by).forEach(function (k) {
      if (by[k].length < 2) { delete by[k]; return; }
      by[k].sort(function (a, b) { return price(a) - price(b); });
    });
    return by;
  }

  /* the version a card shows: the cheapest one in stock, else the cheapest */
  function lead(list) {
    var best = null;
    list.forEach(function (p) {
      if (!best || (inStock(p) && !inStock(best)) || (inStock(p) === inStock(best) && price(p) < price(best))) { best = p; }
    });
    return best;
  }

  /* what a customer can choose: [{ name: 'Storage', values: ['256GB', '512GB'] }, ...].
     Sizes go from small to large, everything else by price. */
  function rows(list) {
    var names = [], by = {};
    list.forEach(function (p) {
      Object.keys(p.options || {}).forEach(function (k) {
        var v = String(p.options[k]);
        if (!by[k]) { by[k] = []; names.push(k); }
        if (by[k].indexOf(v) === -1) { by[k].push(v); }
      });
    });
    return names.map(function (k) {
      var values = by[k];
      var sized = values.map(function (v, i) {
        var c = CAPACITY.exec(v), d = c ? null : /^(\d+(?:\.\d+)?)/.exec(v);
        return { v: v, i: i, n: c ? Number(c[1]) * (/tb/i.test(c[2]) ? 1024 : 1) : (d ? Number(d[1]) : NaN) };
      });
      if (sized.every(function (x) { return !isNaN(x.n); })) { sized.sort(function (a, b) { return (a.n - b.n) || (a.i - b.i); }); }
      return { name: k, values: sized.map(function (x) { return x.v; }) };
    });
  }

  /* The version to show when `name` is changed to `value` while looking at
     `from`: everything else stays the same when that version exists, and
     otherwise the closest one (most choices kept, then in stock, then
     cheapest). `same` says whether nothing else had to change. */
  function choose(list, from, name, value) {
    var others = Object.keys(from.options || {}).filter(function (k) { return k !== name; });
    var best = null, score = -1;
    list.forEach(function (p) {
      if (String((p.options || {})[name]) !== String(value)) { return; }
      var kept = others.filter(function (k) { return String(p.options[k]) === String(from.options[k]); }).length;
      var better = kept > score || (kept === score && ((inStock(p) && !inStock(best)) ||
        (inStock(p) === inStock(best) && price(p) < price(best))));
      if (better) { best = p; score = kept; }
    });
    return best ? { product: best, same: score === others.length } : null;
  }

  /* what differs, in a few words for a card: ['256GB – 2TB', '2 colours'] */
  function summary(list) {
    return rows(list).filter(function (r) { return r.values.length > 1; }).map(function (r) {
      var plain = r.values.map(function (v) { return v.replace(/\s*\([^)]*\)/g, ''); });
      var unit = /^(ram|ssd|hdd)$/i.test(r.name) ? ' ' + r.name.toUpperCase() : '';
      if (plain.every(function (v) { return CAPACITY.test(v) && v.replace(CAPACITY, '').trim() === ''; })) {
        return plain[0] + (plain.length > 2 ? ' – ' : ' or ') + plain[plain.length - 1] + unit;
      }
      if (plain.length === 2 && (plain[0] + plain[1]).length <= 22 && !/^edition$/i.test(r.name)) { return plain.join(' or '); }
      var n = r.name.toLowerCase();
      if (/^comes with$/.test(n)) { n = 'version'; }
      if (/ and /.test(n)) { n = 'configuration'; }
      return plain.length + ' ' + (/s$/.test(n) ? n + ' options' : n.replace(/y$/, 'ie') + 's');
    });
  }

  return {
    has: has, words: words, label: label, fullName: fullName, families: families,
    lead: lead, rows: rows, choose: choose, summary: summary
  };
})();
