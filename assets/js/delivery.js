/* ==========================================================================
   AZIZ COMPUTERS — DELIVERY RULES
   --------------------------------------------------------------------------
   One copy of the rules, used by the website (cart, checkout, top bar,
   product page, order confirmation) AND by server.js (the card-payment
   server), so the price and the delivery time always agree everywhere.
   The numbers live in config.js, section 5 — change them there, not here.

     Customers are told a time, not a day:
     Normal  "within 48–72 hours" (normalDeliveryTime). Free from
             freeDeliveryOver, else deliveryFee.
     Urgent  "within 24 hours" (urgentDeliveryTime): the same day when
             ordered on a working day before the cut-off (urgentCutoffHour,
             Saturday urgentCutoffByDay), else the next working day. NOT
             offered when a day off is in the way — on Saturday after the
             cut-off and on Sunday — as it could not beat Normal delivery.
             urgentDeliveryFee, or urgentDeliveryFeeOver from freeDeliveryOver.
     Working days are deliveryWeekdays. On other days (Sunday) orders are
     still taken, with Normal delivery.

   All times are UAE time (UTC+4 all year — the UAE has no daylight saving).
   Public holidays are not known here; the order pages say so.
   ========================================================================== */
var Delivery = (function () {
  'use strict';

  var DAY = 864e5, UAE = 4 * 36e5;
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function speed(s) { return s === 'urgent' ? 'urgent' : 'normal'; }

  /* the delivery charge in AED, before VAT, for a goods subtotal in AED */
  function fee(cfg, s, subtotal) {
    var free = Number(subtotal) >= Number(cfg.freeDeliveryOver);
    if (speed(s) === 'urgent') { return Number(free ? cfg.urgentDeliveryFeeOver : cfg.urgentDeliveryFee) || 0; }
    return free ? 0 : (Number(cfg.deliveryFee) || 0);
  }

  /* ---- days ------------------------------------------------------------ */
  function dayOf(ms) { return Math.floor((ms + UAE) / DAY); }            // day number, counted in UAE time
  function weekday(n) { return new Date(n * DAY).getUTCDay(); }          // 0 Sunday ... 6 Saturday
  function workDays(cfg) { return (cfg.deliveryWeekdays && cfg.deliveryWeekdays.length) ? cfg.deliveryWeekdays : [1, 2, 3, 4, 5, 6]; }
  function works(cfg, n) { return workDays(cfg).indexOf(weekday(n)) !== -1; }
  function later(cfg, n, count) {                                        // the count-th working day after day n
    var k = n, c = 0, guard = 0;
    while (c < count && guard++ < 60) { k++; if (works(cfg, k)) { c++; } }
    return k;
  }
  function cutoff(cfg, n) {                                              // Urgent same-day cut-off on day n, in hours
    var by = cfg.urgentCutoffByDay || {}, h = by[weekday(n)];
    h = Number(h != null ? h : cfg.urgentCutoffHour);
    return isFinite(h) ? h : 14;
  }

  /* Urgent delivery for an order placed at time "at" (ms): is it offered,
     and on which day (a day number) does it arrive. */
  function plan(cfg, at) {
    var d0 = dayOf(at), t = new Date(at + UAE), h = t.getUTCHours() + t.getUTCMinutes() / 60;
    var open = works(cfg, d0), cut = cutoff(cfg, d0);
    var same = open && h < cut;
    var dayOffNext = !works(cfg, d0 + 1);
    return {
      day: d0,
      open: open,                                  // false on a day off (Sunday)
      cutoff: cut,                                 // today's Urgent cut-off hour
      urgent: {
        /* not offered with a day off in the way: on the day off itself, or
           after the last cut-off before it (Saturday after 1 PM) */
        offered: same || (open && !dayOffNext),
        day: same ? d0 : later(cfg, d0, 1),
        sameDay: same,
        /* minutes left to order Urgent, when it is about to stop being
           offered (Saturday before 1 PM) */
        closesIn: same && dayOffNext ? Math.max(1, Math.floor((cut - h) * 60)) : 0
      }
    };
  }

  /* What the customer is told: Urgent "within 24 hours", Normal "within
     48–72 hours". The times are set in config.js. */
  function promise(cfg, p, s) {
    return 'within ' + (speed(s) === 'urgent' ? cfg.urgentDeliveryTime || '24 hours' : cfg.normalDeliveryTime || '48–72 hours');
  }

  /* ---- words ------------------------------------------------------------ */
  function hour(h) {
    var whole = Math.floor(h), m = Math.round((h - whole) * 60);
    return (whole % 12 || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (whole < 12 ? ' AM' : ' PM');
  }
  function date(n) { var d = new Date(n * DAY); return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; }
  function short(n) { var d = new Date(n * DAY); return DAYS[d.getUTCDay()].slice(0, 3) + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; }
  function dayName(n) { return DAYS[weekday(n)]; }
  /* "today", "tomorrow" or "Tuesday 8 Dec", seen from time "now" */
  function relative(n, now) {
    var t = dayOf(now);
    if (n === t) { return 'today'; }
    if (n === t + 1) { return 'tomorrow'; }
    return date(n);
  }
  /* "2 h 15 min", "40 min" */
  function left(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min';
  }
  /* "2 PM (Saturday 1 PM)" */
  function cutoffText(cfg) {
    var base = Number(cfg.urgentCutoffHour), by = cfg.urgentCutoffByDay || {};
    if (!isFinite(base)) { base = 14; }
    var extra = Object.keys(by).filter(function (k) { return workDays(cfg).indexOf(Number(k)) !== -1 && Number(by[k]) !== base; })
      .map(function (k) { return DAYS[k] + ' ' + hour(Number(by[k])); });
    return hour(base) + (extra.length ? ' (' + extra.join(', ') + ')' : '');
  }
  /* the days without deliveries: [0] / "Sunday" */
  function offWeekdays(cfg) {
    var on = workDays(cfg);
    return [0, 1, 2, 3, 4, 5, 6].filter(function (i) { return on.indexOf(i) === -1; });
  }
  function offDays(cfg) { return offWeekdays(cfg).map(function (i) { return DAYS[i]; }).join(' and '); }

  /* when Urgent is not offered: "on Saturday after 1 PM or on Sunday" ('' if never) */
  function urgentOffText(cfg) {
    var on = workDays(cfg), by = cfg.urgentCutoffByDay || {}, parts = [];
    [1, 2, 3, 4, 5, 6, 0].forEach(function (wd) {
      var off = on.indexOf(wd) === -1, last = !off && on.indexOf((wd + 1) % 7) === -1;
      if (!off && !last) { return; }
      var cut = Number(by[wd] != null ? by[wd] : cfg.urgentCutoffHour);
      parts.push('on ' + DAYS[wd] + (off ? '' : ' after ' + hour(isFinite(cut) ? cut : 14)));
    });
    return parts.join(' or ');
  }
  /* "Monday to Saturday" */
  function workDaysText(cfg) {
    var on = workDays(cfg).slice().sort(function (a, b) { return a - b; });
    var run = on.every(function (d, i) { return i === 0 || d === on[i - 1] + 1; });
    return run && on.length > 2 ? DAYS[on[0]] + ' to ' + DAYS[on[on.length - 1]] : on.map(function (d) { return DAYS[d]; }).join(', ');
  }

  return {
    speed: speed, fee: fee, plan: plan,
    promise: promise, urgentOffText: urgentOffText,
    dayOf: dayOf, date: date, short: short, dayName: dayName, relative: relative,
    hour: hour, left: left, cutoffText: cutoffText, offDays: offDays, offWeekdays: offWeekdays,
    workDaysText: workDaysText
  };
})();
