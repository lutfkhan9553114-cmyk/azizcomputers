/* ==========================================================================
   AZIZ COMPUTERS — ORDER ALERTS (used by server.js)
   --------------------------------------------------------------------------
   When an order comes in, the shop is told through every channel that is set
   up on Render (Environment), and the customer gets a confirmation email.
   Later the customer is emailed again when the order goes out (with the
   courier and tracking number) and when it is delivered (asking for a review).
   Customers who pressed "Notify me" on a sold-out product are emailed once
   when it is back in stock.

     RESEND_API_KEY + NOTIFY_EMAIL     email to the shop        (resend.com)
     CALLMEBOT_PHONE + CALLMEBOT_APIKEY WhatsApp to your phone  (callmebot.com)
     NOTIFY_WEBHOOK_URL                Slack / Discord / Zapier
     NOTIFY_FROM (a verified domain)   confirmation email to the customer

   README section 5 explains each one step by step.
   ========================================================================== */
'use strict';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const num = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* a UAE number as WhatsApp wants it: 0501234567 -> 971501234567 */
function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.indexOf('00') === 0) { d = d.slice(2); }
  if (d.length === 10 && d[0] === '0') { d = '971' + d.slice(1); }
  if (d.length === 9 && d[0] === '5') { d = '971' + d; }
  return d;
}

function createNotifier(options) {
  const env = options.env || {};
  const fetchImpl = options.fetch;
  const log = options.log || console;
  const site = options.site;                   // () => storeConfig from config.js

  const from = () => String(env.NOTIFY_FROM || '').trim();
  const resendOk = () => !!(fetchImpl && env.RESEND_API_KEY);

  function channels() {
    return {
      email: !!(resendOk() && env.NOTIFY_EMAIL),
      whatsapp: !!(fetchImpl && env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY),
      webhook: !!(fetchImpl && env.NOTIFY_WEBHOOK_URL),
      /* Resend only delivers to other people from a domain you verified, so
         customer emails need NOTIFY_FROM on that domain */
      customer: !!(resendOk() && from() && !/resend\.dev/i.test(from()) && String(env.CUSTOMER_EMAILS || 'on').toLowerCase() !== 'off')
    };
  }

  function cfg() { try { return site() || {}; } catch (e) { return {}; } }
  function siteUrl() { return String(cfg().siteUrl || 'https://www.azizcomputers.com').replace(/\/+$/, ''); }
  function money(o, n) { return (o.currency || cfg().currency || 'AED') + ' ' + num(n); }
  function absolute(src) {
    src = String(src || '');
    if (!src) { return ''; }
    return /^https?:\/\//.test(src) ? src : siteUrl() + '/' + src.replace(/^\/+/, '');
  }
  const urgent = (o) => o.speed === 'urgent';
  const pickup = (o) => !!(o.payment && o.payment.id === 'store');
  const firstName = (o) => String(o.name || '').trim().split(/\s+/)[0] || 'there';

  /* the customer's own page for this order (track.html). The key in the link
     opens it without typing; without one they enter the last phone digits */
  function trackLink(o, extra) {
    return siteUrl() + '/track.html?o=' + encodeURIComponent(o.ref) + (o.trackKey ? '&k=' + encodeURIComponent(o.trackKey) : '') + (extra || '');
  }

  /* the courier an order went out with, from the list in config.js:
     { id, name, number, url, own } or null */
  function courierOf(o) {
    const c = o && o.courier;
    if (!c || !c.id) { return null; }
    const known = (cfg().couriers || []).find((x) => x && x.id === c.id) || null;
    const number = String(c.number || '').trim();
    const name = String(c.name || (known && known.name) || 'Courier');
    let url = '';
    if (/^https:\/\//i.test(String(c.link || ''))) { url = String(c.link); }
    else if (known && known.track) {
      url = String(known.track);
      url = url.indexOf('{number}') !== -1 ? (number ? url.replace('{number}', encodeURIComponent(number)) : url.replace(/[?&][^?&]*\{number\}.*$/, '')) : url;
    }
    return { id: c.id, name, number, url, own: !!(known && known.own) || c.id === 'own' };
  }
  const mapLink = (o) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([o.address, o.city].filter(Boolean).join(', '));

  /* ---------------------------------------------------- plain text (shop) */

  /* Used for the email's text part and Slack / Discord */
  function orderText(o) {
    const paid = o.payment && o.payment.paid;
    const items = (o.items || []).map((it) => (it.sku || it.name) + ' x' + it.qty).join('; ');
    return [
      (paid ? 'NEW PAID ORDER ' : 'NEW ORDER ') + o.ref + (paid ? '' : ' — ' + String((o.payment && o.payment.label) || '').toUpperCase() + ' (not paid yet)'),
      'Amount: ' + num(o.total) + ' ' + String(o.currency || 'AED').toUpperCase() +
        ' (' + (paid ? 'paid by card, ' : '') + 'incl. VAT ' + num(o.vat) + ')',
      'Items: ' + (items || '—'),
      'Subtotal ' + num(o.subtotal) + ' · Delivery ' + num(o.delivery),
      urgent(o)
        ? 'DELIVERY: URGENT — must arrive ' + (o.eta || 'within 24 hours')
        : 'Delivery: Normal — arrives ' + (o.eta || 'within 48–72 hours'),
      '',
      'Customer: ' + (o.name || '—'),
      'Phone / WhatsApp: ' + (o.phone || '—'),
      'Email: ' + (o.email || '—'),
      'Address: ' + (o.address || '—') + ', ' + (o.city || ''),
      'Notes: ' + (o.notes || '—'),
      (o.warnings && o.warnings.length) ? '\nCHECK: ' + o.warnings.join(' · ') : '',
      '',
      o.stripe ? 'Stripe payment: ' + o.stripe : 'Orders desk: ' + siteUrl() + '/orders.html'
    ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
  }

  /* --------------------------------------------------- WhatsApp (shop) */

  function whatsappText(o) {
    const lines = [
      '🛒 *New order ' + o.ref + '*',
      '💰 *' + money(o, o.total) + '* · ' + ((o.payment && o.payment.paid) ? '✅ Paid by card' : ((o.payment && o.payment.label) || '')),
      urgent(o) ? '⚡ *URGENT — ' + (o.eta || 'within 24 hours') + '*' : '🚚 Normal — ' + (o.eta || 'within 48–72 hours'),
      '',
      '👤 ' + clip(o.name, 60) + ' · ' + clip(o.phone, 30),
      '📍 ' + clip([o.address, o.city].filter(Boolean).join(', '), 160)
    ];
    lines.push('');
    (o.items || []).slice(0, 8).forEach((it) => lines.push('• ' + it.qty + ' × ' + clip(it.name, 70)));
    if ((o.items || []).length > 8) { lines.push('• … and ' + (o.items.length - 8) + ' more'); }
    if (o.notes) { lines.push('', '📝 ' + clip(o.notes, 200)); }
    if (o.warnings && o.warnings.length) { lines.push('', '⚠️ ' + clip(o.warnings.join(' · '), 200)); }
    lines.push('', 'Open: ' + siteUrl() + '/orders.html');
    return lines.join('\n');
  }

  /* -------------------------------------------------------- email pieces */

  const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const GOLD = '#D9B463';

  function shell(title, preheader, body) {
    const c = cfg();
    const addr = c.address ? [c.address.line1, c.address.city].filter(Boolean).join(', ') : '';
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(title) + '</title></head>' +
      '<body style="margin:0;padding:0;background:#EEF0F3;font-family:' + FONT + ';color:#14161A">' +
      '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' + esc(preheader) + '</div>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF0F3"><tr><td align="center" style="padding:26px 12px">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:18px;overflow:hidden">' +
      '<tr><td style="background:#0B0C0F;padding:22px 26px;border-bottom:3px solid ' + GOLD + '">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
        '<td width="44" style="vertical-align:middle;width:44px"><img src="' + esc(absolute(c.logo || 'assets/images/logo.png')) + '" width="44" height="44" alt="" style="display:block;border-radius:10px"></td>' +
        '<td style="vertical-align:middle;padding-left:12px;color:#FFFFFF;font-size:17px;font-weight:700;letter-spacing:.2px">' + esc(c.businessName || 'Aziz Computers') +
          '<div style="font-size:12px;font-weight:500;color:' + GOLD + ';letter-spacing:.6px;text-transform:uppercase;margin-top:2px">' + esc(title) + '</div></td>' +
        '</tr></table></td></tr>' +
      body +
      '<tr><td style="padding:18px 26px 24px;background:#F7F8FA;color:#6B7280;font-size:12px;line-height:1.6">' +
        esc(c.legalName || c.businessName || '') + (addr ? '<br>' + esc(addr) : '') +
        (c.phone ? '<br>' + esc(c.phone) : '') + (c.email ? ' · ' + esc(c.email) : '') +
      '</td></tr></table></td></tr></table></body></html>';
  }

  function itemRows(o) {
    return (o.items || []).map((it) => {
      const img = absolute(it.image);
      const link = it.slug ? siteUrl() + '/product.html?p=' + encodeURIComponent(it.slug) : '';
      const name = esc(clip(it.name, 110));
      return '<tr>' +
        '<td width="64" style="padding:10px 0;border-bottom:1px solid #EEF0F3;vertical-align:top">' +
          (img ? '<img src="' + esc(img) + '" width="56" height="56" alt="" style="display:block;width:56px;height:56px;object-fit:contain;border-radius:10px;background:#F4F5F7;border:1px solid #EEF0F3">' : '') + '</td>' +
        '<td style="padding:10px 10px;border-bottom:1px solid #EEF0F3;vertical-align:top;font-size:14px;line-height:1.4">' +
          (link ? '<a href="' + esc(link) + '" style="color:#14161A;text-decoration:none;font-weight:600">' + name + '</a>' : '<b>' + name + '</b>') +
          '<div style="color:#6B7280;font-size:12px;margin-top:3px">' + (it.sku ? 'SKU ' + esc(it.sku) + ' · ' : '') + 'Qty ' + esc(it.qty) +
          (it.unit != null ? ' × ' + esc(money(o, it.unit)) : '') + '</div></td>' +
        '<td align="right" style="padding:10px 0;border-bottom:1px solid #EEF0F3;vertical-align:top;font-size:14px;font-weight:700;white-space:nowrap">' +
          (it.total != null ? esc(money(o, it.total)) : '') + '</td></tr>';
    }).join('');
  }

  function totalsRows(o) {
    const row = (label, value, strong) => '<tr><td style="padding:4px 0;font-size:' + (strong ? '16' : '14') + 'px;color:' + (strong ? '#14161A' : '#4B5563') + ';' + (strong ? 'font-weight:800' : '') + '">' + label + '</td>' +
      '<td align="right" style="padding:4px 0;font-size:' + (strong ? '16' : '14') + 'px;' + (strong ? 'font-weight:800' : 'color:#14161A') + '">' + value + '</td></tr>';
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px">' +
      row('Subtotal', esc(money(o, o.subtotal))) +
      row(urgent(o) ? 'Urgent delivery' : 'Delivery', o.delivery ? esc(money(o, o.delivery)) : 'Free') +
      (o.vat ? row('VAT', esc(money(o, o.vat))) : '') +
      '<tr><td colspan="2" style="border-top:1px solid #E5E7EB;padding-top:4px"></td></tr>' +
      row('Total' + (o.vat ? ' (incl. VAT)' : ''), esc(money(o, o.total)), true) +
      '</table>';
  }

  const button = (href, text, bg, fg) => '<a href="' + esc(href) + '" style="display:inline-block;margin:0 8px 8px 0;padding:11px 18px;border-radius:999px;background:' + bg + ';color:' + fg + ';font-size:14px;font-weight:700;text-decoration:none">' + text + '</a>';
  const section = (inner) => '<tr><td style="padding:22px 26px 6px">' + inner + '</td></tr>';
  const label = (t) => '<div style="font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#9CA3AF;margin-bottom:8px">' + t + '</div>';

  /* --------------------------------------------------------- shop email */

  function shopEmail(o) {
    const paid = o.payment && o.payment.paid;
    const wa = waNumber(o.phone);
    const subject = (urgent(o) ? '⚡ URGENT · ' : '') + '🛒 New order ' + o.ref + ' · ' + money(o, o.total) + ' · ' + (paid ? 'Paid by card' : ((o.payment && o.payment.label) || ''));
    const body =
      (urgent(o) ? '<tr><td style="background:#FEF2F2;color:#B91C1C;padding:12px 26px;font-size:14px;font-weight:800;border-bottom:1px solid #FECACA">⚡ URGENT DELIVERY — must arrive ' + esc(o.eta || 'within 24 hours') + '</td></tr>' : '') +
      section(
        '<div style="font-size:13px;color:#6B7280">Order <b style="font-family:Menlo,Consolas,monospace;color:#14161A">' + esc(o.ref) + '</b></div>' +
        '<div style="font-size:30px;font-weight:800;margin:6px 0 4px">' + esc(money(o, o.total)) + '</div>' +
        '<div style="display:inline-block;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:800;' +
          (paid ? 'background:#ECFDF5;color:#047857">✓ PAID BY CARD' : 'background:#FFF7E6;color:#92600A">' + esc(String((o.payment && o.payment.label) || '').toUpperCase()) + ' · NOT PAID YET') + '</div>' +
        (o.warnings && o.warnings.length ? '<div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#FFFBEB;color:#92400E;font-size:13px">⚠️ ' + esc(o.warnings.join(' · ')) + '</div>' : '')) +
      section(label('Customer') +
        '<div style="font-size:16px;font-weight:700">' + esc(o.name) + '</div>' +
        '<div style="font-size:14px;color:#374151;line-height:1.6;margin-top:4px">' + esc(o.phone) + (o.email ? ' · ' + esc(o.email) : '') + '<br>' +
          esc(o.address) + ', ' + esc(o.city) + '</div>' +
        (o.notes ? '<div style="margin-top:8px;font-size:13px;color:#4B5563"><b>Notes:</b> ' + esc(o.notes) + '</div>' : '') +
        '<div style="margin-top:14px">' +
          (wa ? button('https://wa.me/' + wa + '?text=' + encodeURIComponent('Hello ' + o.name + ', this is ' + (cfg().businessName || 'Aziz Computers') + ' about your order ' + o.ref + '.'), 'WhatsApp customer', '#22C55E', '#FFFFFF') : '') +
          (o.phone ? button('tel:' + String(o.phone).replace(/[^\d+]/g, ''), 'Call', '#111827', '#FFFFFF') : '') +
          button(mapLink(o), 'Map', '#F3F4F6', '#111827') +
        '</div>') +
      section(label('Items') +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + itemRows(o) + '</table>' + totalsRows(o) +
        '<div style="margin-top:8px;font-size:13px;color:#4B5563">' + (urgent(o) ? 'Urgent' : 'Normal') + ' delivery · arrives ' + esc(o.eta || '') + '</div>') +
      section('<div style="padding-bottom:16px">' + button(siteUrl() + '/orders.html', 'Open the orders desk →', GOLD, '#0B0C0F') + '</div>');
    return { subject, html: shell('New order', money(o, o.total) + ' from ' + o.name + ' — ' + o.city, body), text: orderText(o) };
  }

  /* ----------------------------------------------------- customer email */

  /* the four steps along the top of a customer email; reached = 0..3 */
  function tracker(o, reached) {
    const names = ['Order received', 'Confirmed', pickup(o) ? 'Ready to collect' : 'On the way', pickup(o) ? 'Collected' : 'Delivered'];
    const step = (n, text, on) => '<td align="center" style="width:25%;padding:0 4px;vertical-align:top">' +
      '<div style="width:30px;height:30px;line-height:30px;border-radius:50%;margin:0 auto 6px;font-size:13px;font-weight:800;' +
      (on ? 'background:' + GOLD + ';color:#0B0C0F' : 'background:#EEF0F3;color:#9CA3AF') + '">' + (on && n - 1 < reached ? '✓' : n) + '</div>' +
      '<div style="font-size:11.5px;line-height:1.3;color:' + (on ? '#14161A' : '#9CA3AF') + ';font-weight:' + (on ? '700' : '500') + '">' + text + '</div></td>';
    return section('<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
      names.map((t, i) => step(i + 1, t, i <= reached)).join('') + '</tr></table>');
  }

  function customerEmail(o) {
    const c = cfg();
    const paid = o.payment && o.payment.paid;
    const first = firstName(o);
    const shopWa = String(c.whatsapp || '').replace(/\D/g, '');
    const payId = (o.payment && o.payment.id) || '';
    const how = paid ? 'Paid by card — thank you.'
      : payId === 'cod' ? 'Pay the driver in cash when your order arrives.'
        : payId === 'transfer' ? 'We will send our bank details on WhatsApp. Your order ships once the transfer arrives.'
          : payId === 'store' ? 'Pay when you collect it from our shop in Bur Dubai.'
            : payId === 'con' ? 'Pay by card on delivery (card machine with the driver).'
              : ((o.payment && o.payment.label) || '');
    const subject = (paid ? 'Payment received — order ' : 'We have your order ') + o.ref + ' · ' + (c.businessName || 'Aziz Computers');
    const body =
      section(
        '<div style="font-size:24px;font-weight:800;line-height:1.25">Thank you, ' + esc(clip(first, 40)) + '!</div>' +
        '<div style="font-size:15px;color:#4B5563;line-height:1.6;margin-top:8px">' +
          (paid ? 'Your payment went through and your order is with our team.' : 'Your order is with our team.') +
          ' We will call or WhatsApp you shortly to confirm the delivery time.</div>' +
        '<div style="margin-top:14px;font-size:13px;color:#6B7280">Order reference <b style="font-family:Menlo,Consolas,monospace;color:#14161A;font-size:15px">' + esc(o.ref) + '</b></div>' +
        '<div style="margin-top:14px">' + button(trackLink(o), 'Track your order', '#0B0C0F', '#FFFFFF') + '</div>') +
      tracker(o, 0) +
      section(label('Your order') +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + itemRows(o) + '</table>' + totalsRows(o)) +
      section('<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
        '<td style="vertical-align:top;padding-right:10px;width:50%">' + label('Delivery') +
          '<div style="font-size:14px;line-height:1.6;color:#374151">' + esc(o.name) + '<br>' + esc(o.address) + '<br>' + esc(o.city) + '</div>' +
          '<div style="margin-top:6px;font-size:13px;color:' + (urgent(o) ? '#B91C1C' : '#4B5563') + ';font-weight:' + (urgent(o) ? '700' : '500') + '">' +
            (urgent(o) ? '⚡ Urgent — ' : 'Arrives ') + esc(o.eta || '') + '</div></td>' +
        '<td style="vertical-align:top;width:50%">' + label('Payment') +
          '<div style="font-size:14px;font-weight:700">' + esc(paid ? 'Card online' : (o.payment && o.payment.label) || '') + '</div>' +
          '<div style="font-size:13px;line-height:1.5;color:#4B5563;margin-top:3px">' + esc(how) + '</div></td>' +
        '</tr></table>') +
      section('<div style="padding:4px 0 18px">' +
        (shopWa ? button('https://wa.me/' + shopWa + '?text=' + encodeURIComponent('Hello, about my order ' + o.ref), 'Chat with us on WhatsApp', '#22C55E', '#FFFFFF') : '') +
        button(siteUrl() + '/shop.html', 'Keep shopping', '#0B0C0F', '#FFFFFF') +
        '<div style="font-size:12px;color:#9CA3AF;margin-top:6px">Questions? Just reply to this email.</div></div>');
    const text = [
      'Thank you, ' + first + '!',
      (paid ? 'Your payment went through. ' : '') + 'Your order ' + o.ref + ' is with our team. We will call or WhatsApp you shortly to confirm the delivery time.',
      '',
      (o.items || []).map((it) => it.qty + ' × ' + it.name + (it.total != null ? ' — ' + money(o, it.total) : '')).join('\n'),
      '',
      'Total: ' + money(o, o.total) + (o.vat ? ' (incl. VAT ' + money(o, o.vat) + ')' : ''),
      'Payment: ' + how,
      'Delivery to: ' + o.address + ', ' + o.city + ' — ' + (urgent(o) ? 'Urgent, ' : '') + (o.eta || ''),
      '',
      'Track your order: ' + trackLink(o),
      '',
      (c.businessName || 'Aziz Computers') + ' · ' + (c.phone || '') + ' · ' + siteUrl()
    ].join('\n');
    return { subject, html: shell(paid ? 'Payment received' : 'Order received', 'Order ' + o.ref + ' · ' + money(o, o.total), body), text };
  }

  /* ------------------------------------------- customer: order updates */

  /* kind 'out' (handed to the courier or our driver), 'ready' (to collect
     from the shop) or 'delivered' (asks for a review) */
  function updateEmail(o, kind) {
    const c = cfg();
    const first = esc(clip(firstName(o), 40));
    const shopWa = String(c.whatsapp || '').replace(/\D/g, '');
    const ref = '<b style="font-family:Menlo,Consolas,monospace;color:#14161A">' + esc(o.ref) + '</b>';
    const help = section('<div style="padding:4px 0 18px">' +
      (shopWa ? button('https://wa.me/' + shopWa + '?text=' + encodeURIComponent('Hello, about my order ' + o.ref), 'WhatsApp us', '#22C55E', '#FFFFFF') : '') +
      '<div style="font-size:12px;color:#9CA3AF;margin-top:6px">Questions? Just reply to this email.</div></div>');
    const items = section(label('Your order') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + itemRows(o) + '</table>');
    let subject, title, pre, body, text;

    if (kind === 'out') {
      const k = courierOf(o);
      subject = 'On its way: order ' + o.ref + ' · ' + (c.businessName || 'Aziz Computers');
      title = 'On the way';
      pre = k && !k.own ? 'With ' + k.name + (k.number ? ', tracking number ' + k.number : '') : 'Our driver is bringing it to you';
      const courierBox = k && !k.own
        ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border:1px solid #E5E7EB;border-radius:14px">' +
            '<tr><td style="padding:16px 18px">' + label('Courier') +
              '<div style="font-size:18px;font-weight:800">' + esc(k.name) + '</div>' +
              (k.number ? '<div style="margin-top:12px">' + label('Tracking number') +
                '<div style="font-family:Menlo,Consolas,monospace;font-size:20px;font-weight:700;letter-spacing:1px;color:#14161A">' + esc(k.number) + '</div></div>' : '') +
              '<div style="margin-top:14px">' + (k.url ? button(k.url, 'Track with ' + esc(k.name), GOLD, '#0B0C0F') : '') +
                button(trackLink(o), 'See your order', '#0B0C0F', '#FFFFFF') + '</div>' +
              (k.url && k.number ? '<div style="font-size:12px;color:#6B7280;margin-top:4px">If the courier\'s page opens empty, paste the tracking number into its search box.</div>' : '') +
            '</td></tr></table>'
        : '<div style="margin-top:14px">' + button(trackLink(o), 'See your order', '#0B0C0F', '#FFFFFF') + '</div>';
      body = section('<div style="font-size:24px;font-weight:800;line-height:1.25">It\'s on its way, ' + first + '!</div>' +
          '<div style="font-size:15px;color:#4B5563;line-height:1.6;margin-top:8px">Your order ' + ref + ' has left our shop' +
            (k && !k.own ? ' with <b>' + esc(k.name) + '</b>.' : '. Our own driver is bringing it and will call you before arriving.') +
            '</div>' + courierBox) +
        tracker(o, 2) + items + help;
      text = ['It\'s on its way, ' + firstName(o) + '!', 'Your order ' + o.ref + ' has left our shop' +
        (k && !k.own ? ' with ' + k.name + '.' : '. Our driver will call you before arriving.'),
        k && !k.own && k.number ? 'Tracking number: ' + k.number : '', k && k.url ? 'Track with ' + k.name + ': ' + k.url : '',
        '', 'Your order: ' + trackLink(o)].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
    } else if (kind === 'ready') {
      const a = c.address || {};
      const where = [a.line1, a.line2, a.city].filter(Boolean).join(', ');
      subject = 'Ready to collect: order ' + o.ref + ' · ' + (c.businessName || 'Aziz Computers');
      title = 'Ready to collect';
      pre = 'Come by our shop with your order number ' + o.ref;
      body = section('<div style="font-size:24px;font-weight:800;line-height:1.25">It\'s ready, ' + first + '!</div>' +
          '<div style="font-size:15px;color:#4B5563;line-height:1.6;margin-top:8px">Your order ' + ref + ' is packed and waiting for you at our shop. Bring your order number when you come.</div>' +
          '<div style="margin-top:14px;padding:14px 16px;border:1px solid #E5E7EB;border-radius:14px;font-size:14px;line-height:1.6;color:#374151">' +
            esc(where) + ((c.hours && c.hours[0]) ? '<br><span style="color:#6B7280">' + esc(c.hours[0].day + ': ' + c.hours[0].time) + '</span>' : '') + '</div>' +
          '<div style="margin-top:14px">' + (c.googleMapsUrl ? button(c.googleMapsUrl, 'Open in Maps', GOLD, '#0B0C0F') : '') +
            button(trackLink(o), 'See your order', '#0B0C0F', '#FFFFFF') + '</div>') +
        tracker(o, 2) + items + help;
      text = ['It\'s ready, ' + firstName(o) + '!', 'Your order ' + o.ref + ' is waiting for you at our shop: ' + where, '', 'Your order: ' + trackLink(o)].join('\n');
    } else {
      const star = (n) => '<a href="' + esc(trackLink(o, '&rate=' + n + '#review')) + '" style="display:inline-block;padding:0 3px;font-size:34px;line-height:1;color:' + GOLD + ';text-decoration:none" title="' + n + ' star' + (n > 1 ? 's' : '') + '">★</a>';
      subject = (pickup(o) ? 'Collected' : 'Delivered') + ': how did we do? · order ' + o.ref;
      title = pickup(o) ? 'Collected' : 'Delivered';
      pre = 'Tap a star to review what you bought';
      body = section('<div style="font-size:24px;font-weight:800;line-height:1.25">Enjoy it, ' + first + '!</div>' +
          '<div style="font-size:15px;color:#4B5563;line-height:1.6;margin-top:8px">Your order ' + ref + ' was ' + (pickup(o) ? 'collected' : 'delivered') +
            '. Thank you for shopping with us. How was it? Your review helps other shoppers choose.</div>' +
          '<div style="margin-top:16px;text-align:center;padding:16px 10px;border:1px solid #E5E7EB;border-radius:14px">' +
            '<div style="font-size:13px;color:#6B7280;margin-bottom:6px">Tap a star to rate it</div>' + [1, 2, 3, 4, 5].map(star).join('') + '</div>') +
        tracker(o, 3) + items + help;
      text = ['Enjoy it, ' + firstName(o) + '!', 'Your order ' + o.ref + ' was ' + (pickup(o) ? 'collected' : 'delivered') + '. How was it? Leave a review: ' + trackLink(o, '#review')].join('\n');
    }
    return { subject, html: shell(title, pre, body), text };
  }

  /* --------------------------------------------- shop: a new review */

  function reviewEmail(r) {
    const stars = '★★★★★'.slice(0, r.stars) + '☆☆☆☆☆'.slice(0, 5 - r.stars);
    const subject = '⭐ New ' + r.stars + '-star review waiting · ' + clip(r.productName, 60);
    const body = section(label('New review, waiting for you to approve it') +
        '<div style="font-size:26px;letter-spacing:2px;color:' + GOLD + '">' + stars + '</div>' +
        '<div style="font-size:16px;font-weight:700;margin-top:6px">' + esc(r.productName) + '</div>' +
        (r.text ? '<div style="margin-top:10px;padding:12px 14px;border-left:3px solid ' + GOLD + ';background:#F7F8FA;font-size:14px;line-height:1.6;color:#374151">' + esc(r.text) + '</div>' : '') +
        '<div style="font-size:13px;color:#6B7280;margin-top:10px">' + esc(r.name) + (r.city ? ', ' + esc(r.city) : '') + ' · order ' + esc(r.ref) + '</div>') +
      section('<div style="padding-bottom:16px">' + button(siteUrl() + '/orders.html', 'Approve on the orders desk', GOLD, '#0B0C0F') +
        '<div style="font-size:12px;color:#9CA3AF;margin-top:6px">It shows on the product page once you approve it.</div></div>');
    return { subject, html: shell('New review', stars + ' ' + r.productName, body),
      text: 'New ' + r.stars + '-star review for ' + r.productName + ' from ' + r.name + ' (order ' + r.ref + '):\n' + (r.text || '(no text)') + '\n\nApprove it on the orders desk: ' + siteUrl() + '/orders.html' };
  }

  /* ------------------------------------------- "Notify me": back in stock */

  /* item: { name, price, was, link, image } of the product, from server.js */
  function restockEmail(a, item) {
    const c = cfg();
    const shop = c.businessName || 'Aziz Computers';
    const shopWa = String(c.whatsapp || '').replace(/\D/g, '');
    const subject = 'Back in stock: ' + clip(item.name, 90);
    const body =
      section('<div style="font-size:24px;font-weight:800;line-height:1.25">It is back in stock</div>' +
        '<div style="font-size:15px;color:#4B5563;line-height:1.6;margin-top:8px">You asked us to tell you when this is back. It is now, so you can order it.</div>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;border:1px solid #E5E7EB;border-radius:14px"><tr>' +
          (item.image ? '<td width="128" style="padding:14px 0 14px 14px;vertical-align:top"><a href="' + esc(item.link) + '"><img src="' + esc(absolute(item.image)) + '" width="112" height="112" alt="" style="display:block;width:112px;height:112px;object-fit:contain;border-radius:10px;background:#FFFFFF"></a></td>' : '') +
          '<td style="padding:16px;vertical-align:top">' +
            '<a href="' + esc(item.link) + '" style="font-size:16px;font-weight:700;line-height:1.4;color:#14161A;text-decoration:none">' + esc(clip(item.name, 160)) + '</a>' +
            '<div style="font-size:20px;font-weight:800;margin-top:8px">' + esc(item.price) +
              (item.was ? ' <span style="font-size:14px;font-weight:500;color:#9CA3AF;text-decoration:line-through">' + esc(item.was) + '</span>' : '') + '</div>' +
            '<div style="font-size:12px;color:#6B7280;margin-top:2px">Price excludes VAT</div></td></tr></table>' +
        '<div style="margin-top:18px">' + button(item.link, 'Buy it now', '#0B0C0F', '#FFFFFF') +
          (shopWa ? button('https://wa.me/' + shopWa + '?text=' + encodeURIComponent('Hello, I would like to order: ' + item.name), 'Order on WhatsApp', '#22C55E', '#FFFFFF') : '') + '</div>') +
      section('<div style="padding-bottom:16px;font-size:12px;line-height:1.6;color:#9CA3AF">Stock is limited and we cannot hold it for you. You get this one message because you pressed "Notify me" on our website. We will not write to you about it again.</div>');
    const text = ['It is back in stock', '', item.name, item.price + ' (excludes VAT)', '', 'Buy it: ' + item.link, '',
      'You get this one message because you pressed "Notify me" on our website.', shop + ' · ' + (c.phone || '') + ' · ' + siteUrl()].join('\n');
    return { subject, html: shell('Back in stock', item.name + ' · ' + item.price, body), text };
  }

  /* what the shop types to a customer who left a WhatsApp number */
  function restockText(item) {
    return 'Hello, this is ' + (cfg().businessName || 'Aziz Computers') + '. ' + item.name + ' is back in stock at ' + item.price +
      ' (excluding VAT). You can order it here: ' + item.link;
  }

  const contactOf = (a) => (a.via === 'email' ? a.email : a.phone);

  /* a short message to the shop through every channel that is set up */
  async function tellShop(m) {
    const on = channels();
    const jobs = [];
    log.log('\n' + m.text + '\n');
    if (on.email) {
      jobs.push(resend({ to: String(env.NOTIFY_EMAIL).split(',').map((s) => s.trim()).filter(Boolean), subject: m.subject, html: m.html, text: m.text }));
    }
    if (on.whatsapp) { jobs.push(callmebot(m.text)); }
    if (on.webhook) { jobs.push(webhook(m.text)); }
    (await Promise.allSettled(jobs)).forEach((s) => { if (s.status === 'rejected') { log.error('Stock alert failed:', s.reason && s.reason.message); } });
    return jobs.length;
  }

  /* shop: a customer wants something that is sold out. waiting: how many
     people now wait for it. saved: false = no database, so this message is
     the only copy that survives a restart. */
  function notifyWaiting(a, item, waiting, saved) {
    const subject = '🔔 ' + (waiting > 1 ? waiting + ' customers want' : 'A customer wants') + ' ' + clip(item.name, 70) + ' · sold out';
    const wa = a.via === 'whatsapp' ? waNumber(a.phone) : '';
    const keepNote = saved ? '' : 'Keep this message: without the Upstash database the waiting list is empty after the server restarts.';
    const body = section(label('Waiting for stock') +
        '<div style="font-size:18px;font-weight:700;line-height:1.4">' + esc(item.name) + '</div>' +
        '<div style="font-size:14px;color:#374151;line-height:1.6;margin-top:8px">' + (a.via === 'email' ? 'Email' : 'WhatsApp') + ': <b>' + esc(contactOf(a)) + '</b>' +
          (waiting > 1 ? '<br>' + waiting + ' people are waiting for it.' : '') + '</div>' +
        '<div style="margin-top:14px">' + (wa ? button('https://wa.me/' + wa, 'WhatsApp customer', '#22C55E', '#FFFFFF') : '') +
          button(siteUrl() + '/orders.html', 'Open the orders desk', GOLD, '#0B0C0F') + '</div>' +
        (keepNote ? '<div style="margin:12px 0 0;padding:10px 12px;border-radius:10px;background:#FFFBEB;color:#92400E;font-size:13px">' + keepNote + '</div>' : '')) +
      section('<div style="padding-bottom:16px;font-size:13px;color:#6B7280">Set its stock above 0 in products.js when it arrives, and they will be told.</div>');
    const text = ['🔔 Wanted, but sold out: ' + item.name, (a.via === 'email' ? 'Email: ' : 'WhatsApp: ') + contactOf(a),
      waiting > 1 ? waiting + ' people are waiting for it.' : '', keepNote, 'Open: ' + siteUrl() + '/orders.html'].filter(Boolean).join('\n');
    return tellShop({ subject, html: shell('Waiting for stock', contactOf(a) + ' wants ' + item.name, body), text });
  }

  /* shop: something is back. list: [{ name, emailed, toTell }] */
  function notifyRestocked(list) {
    const toTell = list.reduce((n, x) => n + x.toTell, 0);
    const line = (x) => x.name + ': ' + [x.emailed ? x.emailed + ' emailed' : '', x.toTell ? x.toTell + ' to message' : ''].filter(Boolean).join(', ');
    const subject = toTell ? '📣 Back in stock: ' + toTell + (toTell === 1 ? ' customer' : ' customers') + ' to message' : '📣 Back in stock: waiting customers were emailed';
    const body = section(label('Back in stock') +
        list.map((x) => '<div style="font-size:15px;line-height:1.6;padding:6px 0;border-bottom:1px solid #EEF0F3">' + esc(line(x)) + '</div>').join('') +
        (toTell ? '<div style="font-size:14px;color:#374151;line-height:1.6;margin-top:12px">Open the orders desk, go to Waiting for stock, and press WhatsApp next to each name. The message is already written.</div>' : '')) +
      section('<div style="padding-bottom:16px">' + button(siteUrl() + '/orders.html', 'Open the orders desk', GOLD, '#0B0C0F') + '</div>');
    const text = ['📣 Back in stock'].concat(list.map((x) => '• ' + line(x)), 'Open: ' + siteUrl() + '/orders.html').join('\n');
    return tellShop({ subject, html: shell('Back in stock', list.map(line).join(' · '), body), text });
  }

  /* ------------------------------------------------------------- senders */

  async function resend(message) {
    const r = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ from: from() || ((cfg().businessName || 'Aziz Computers') + ' <onboarding@resend.dev>') }, message))
    });
    if (!r.ok) {
      let why = '';
      try { const d = await r.json(); why = d && (d.message || d.error) ? ': ' + (d.message || d.error) : ''; } catch (e) { /* ignore */ }
      throw new Error('Resend answered ' + r.status + why);
    }
  }

  async function callmebot(text) {
    const phone = '+' + String(env.CALLMEBOT_PHONE).replace(/\D/g, '');
    const r = await fetchImpl('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) +
      '&text=' + encodeURIComponent(clip(text, 1500)) + '&apikey=' + encodeURIComponent(String(env.CALLMEBOT_APIKEY).trim()));
    let body = '';
    try { body = await r.text(); } catch (e) { /* ignore */ }
    if (!r.ok || /APIKey is invalid|invalid phone|\berror\b/i.test(body)) {
      throw new Error('CallMeBot answered ' + r.status + (body ? ': ' + clip(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), 140) : ''));
    }
  }

  async function webhook(text) {
    const r = await fetchImpl(env.NOTIFY_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, content: clip(text, 1900) })
    });
    if (!r.ok) { throw new Error('Webhook answered ' + r.status); }
  }

  /* Tell the shop through every channel that is set up.
     -> { configured, ok, results: { email: 'sent' | 'error ...', ... } } */
  async function notifyShop(o) {
    const on = channels();
    const jobs = {};
    log.log('\n' + orderText(o) + '\n');
    if (on.email) {
      const m = shopEmail(o);
      jobs.email = resend({
        to: String(env.NOTIFY_EMAIL).split(',').map((s) => s.trim()).filter(Boolean),
        subject: m.subject, html: m.html, text: m.text,
        reply_to: o.email || undefined
      });
    }
    if (on.whatsapp) { jobs.whatsapp = callmebot(whatsappText(o)); }
    if (on.webhook) { jobs.webhook = webhook(orderText(o)); }
    const names = Object.keys(jobs);
    const settled = await Promise.allSettled(names.map((k) => jobs[k]));
    const results = {};
    settled.forEach((s, i) => {
      results[names[i]] = s.status === 'fulfilled' ? 'sent' : 'error: ' + (s.reason && s.reason.message);
      if (s.status === 'rejected') { log.error('Order alert (' + names[i] + ') failed:', s.reason && s.reason.message); }
    });
    return { configured: names.length, ok: settled.filter((s) => s.status === 'fulfilled').length, results };
  }

  /* Emails to the customer: kind 'placed' (the confirmation), 'out', 'ready'
     or 'delivered'. A cap per hour and per address keeps the order form from
     being used to send mail to strangers. */
  const sentTo = new Map();
  let hour = { start: 0, count: 0 };
  async function emailCustomer(o, now, test, kind) {
    const t = now || Date.now();
    kind = kind || 'placed';
    if (!channels().customer) { return 'off'; }
    const to = String(o.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { return 'no email'; }
    if (t - hour.start > 3600 * 1000) { hour = { start: t, count: 0 }; }
    const last = sentTo.get(to + '|' + kind) || 0;
    if (hour.count >= Number(env.CUSTOMER_EMAILS_PER_HOUR || 40) || (!test && t - last < 5 * 60 * 1000)) { return 'skipped (limit)'; }
    hour.count++;
    sentTo.set(to + '|' + kind, t);
    if (sentTo.size > 2000) { sentTo.delete(sentTo.keys().next().value); }
    const m = kind === 'placed' ? customerEmail(o) : updateEmail(o, kind);
    try {
      await resend({ to: [to], subject: m.subject, html: m.html, text: m.text, reply_to: cfg().email || undefined });
      return 'sent';
    } catch (e) {
      log.error('Customer email for ' + o.ref + ' failed:', e.message);
      return 'error: ' + e.message;
    }
  }

  /* "Back in stock" to one customer. Its own limit per hour, so a big
     restock never uses up the emails that orders need; whoever is over the
     limit is emailed at the next check. */
  let restockHour = { start: 0, count: 0 };
  async function emailRestock(a, item, now) {
    const t = now || Date.now();
    if (!channels().customer) { return 'off'; }
    if (t - restockHour.start > 3600 * 1000) { restockHour = { start: t, count: 0 }; }
    if (restockHour.count >= Number(env.RESTOCK_EMAILS_PER_HOUR || 30)) { return 'later'; }
    restockHour.count++;
    const m = restockEmail(a, item);
    try {
      await resend({ to: [a.email], subject: m.subject, html: m.html, text: m.text, reply_to: cfg().email || undefined });
      return 'sent';
    } catch (e) {
      log.error('Back-in-stock email failed:', e.message);
      return 'error: ' + e.message;
    }
  }

  /* a new review waiting for approval: an email to the shop, if set up */
  async function notifyReview(r) {
    if (!channels().email) { return 'off'; }
    const m = reviewEmail(r);
    try {
      await resend({ to: String(env.NOTIFY_EMAIL).split(',').map((s) => s.trim()).filter(Boolean), subject: m.subject, html: m.html, text: m.text });
      return 'sent';
    } catch (e) {
      log.error('Review alert failed:', e.message);
      return 'error: ' + e.message;
    }
  }

  return { channels, notifyShop, emailCustomer, notifyReview, emailRestock, notifyWaiting, notifyRestocked, restockEmail, restockText, orderText, whatsappText, shopEmail, customerEmail, updateEmail, reviewEmail, trackLink, courierOf };
}

module.exports = { createNotifier, waNumber };
