/* ==========================================================================
   AZIZ COMPUTERS — ORDER AND REVIEW STORE (used by server.js)
   --------------------------------------------------------------------------
   Every order (card, cash on delivery, bank transfer ...) is kept here so the
   orders desk (orders.html) can list it and the customer can follow it on
   track.html. Product reviews customers leave after delivery are kept the
   same way, in a second store (createReviewStore), and so are the customers
   who asked to be told when something is back in stock (createAlertStore).

   - While the server runs, orders live in memory.
   - When UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set (a free
     Upstash Redis database, see README section 5) every order is also saved
     there, so nothing is lost when Render restarts or redeploys the server.
     Without them, orders disappear on a restart (the email / WhatsApp alerts
     you already received are not affected).
   ========================================================================== */
'use strict';

const crypto = require('crypto');

function createStore(options) {
  const env = options.env || {};
  const fetchImpl = options.fetch;
  const log = options.log || console;
  const keep = options.keep || 500;            // records held in memory
  const kind = options.kind || 'order';        // keys: aziz:order:AZ-1A2B3C ...
  const listName = options.list || 'orders';   // ... and the sorted list aziz:orders
  const idKey = options.idKey || 'ref';        // the field that names a record
  const what = kind + 's';
  const url = String(env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = String(env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  const remote = !!(url && token && fetchImpl);
  const prefix = String(env.ORDERS_KEY_PREFIX || 'aziz:');

  let orders = [];                             // newest first
  const byRef = new Map();                     // id -> record
  const boot = crypto.randomBytes(3).toString('hex');
  let changes = 0;
  let loading = null;
  let loaded = !remote;
  let lastError = '';
  const given = new Map();                     // order numbers handed out: id -> Promise<ref>

  const key = (ref) => prefix + kind + ':' + ref;
  const idOf = (o) => o && o[idKey];

  /* a customer waits for some of these, so a database that does not answer
     within 5 seconds counts as failed (each caller carries on without it) */
  const patience = options.timeout || 5000;
  async function redis(command) {
    let timer = null;
    const late = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Upstash did not answer within ' + patience / 1000 + ' s')), patience);
    });
    try { return await Promise.race([ask(command), late]); } finally { clearTimeout(timer); }
  }
  async function ask(command) {
    const r = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(command)
    });
    let data = null;
    try { data = await r.json(); } catch (e) { /* not JSON */ }
    if (!r.ok || !data || data.error) {
      throw new Error('Upstash answered ' + r.status + (data && data.error ? ': ' + data.error : ''));
    }
    return data.result;
  }

  function remember(o) {
    if (!idOf(o) || byRef.has(idOf(o))) { return false; }
    byRef.set(idOf(o), o);
    orders.push(o);
    return true;
  }
  function sortAndTrim() {
    orders.sort((a, b) => (b.at || 0) - (a.at || 0));
    if (orders.length > keep) {
      orders.slice(keep).forEach((o) => byRef.delete(idOf(o)));
      orders = orders.slice(0, keep);
    }
  }

  /* first use: read the latest records back from the database */
  function ready() {
    if (loaded) { return Promise.resolve(); }
    if (!loading) {
      loading = (async () => {
        const refs = await redis(['ZREVRANGE', prefix + listName, 0, keep - 1]);
        if (Array.isArray(refs) && refs.length) {
          const values = await redis(['MGET'].concat(refs.map(key)));
          (values || []).forEach((v) => { try { if (v) { remember(JSON.parse(v)); } } catch (e) { /* skip a broken record */ } });
          sortAndTrim();
        }
        loaded = true;
        lastError = '';
        changes++;
      })().catch((e) => {
        lastError = e.message;
        log.error('Could not load saved ' + what + ':', e.message);
        loading = null;                        // try again on the next request
      });
    }
    return loading;
  }

  async function save(o, onlyIfNew) {
    if (!remote) { return true; }
    try {
      const result = await redis(['SET', key(idOf(o)), JSON.stringify(o)].concat(onlyIfNew ? ['NX'] : []));
      if (onlyIfNew && result !== 'OK') { return false; }
      if (onlyIfNew) { await redis(['ZADD', prefix + listName, o.at || Date.now(), idOf(o)]); }
      lastError = '';
      return true;
    } catch (e) {
      lastError = e.message;
      log.error('Could not save ' + kind + ' ' + idOf(o) + ':', e.message);
      return true;                             // keep it in memory; the alert still goes out
    }
  }

  return {
    remote,

    /* "a1b2c3:17": changes whenever a record is added or updated, so the
       orders desk can ask "anything new?" without downloading the list */
    version() { return boot + ':' + changes; },

    /* counting: order numbers count up (AZ-AX001 …); they need the database */
    status() { return { saved: remote, counting: remote, loaded, error: lastError, count: orders.length }; },

    /* The number for a new order: AZ-AX001, AZ-AX002 … AZ-AX999, AZ-AX1000.
       `id` names one order across retries ('rid:…' sent by the checkout,
       'pi:…' for a card payment), so asking again gives the same number;
       null always gives a new one. The count lives in the database: without
       it the count would start again after every restart and hand out
       numbers twice, so `fallback()` (a random number) is used instead, as it
       is when the database fails at that moment: the order is still taken. */
    refFor(id, fallback) {
      if (id && given.has(id)) { return given.get(id); }
      const job = (async () => {
        if (!remote) { return fallback(); }
        const tag = id ? prefix + 'refkey:' + id : '';
        try {
          if (tag) {
            const had = await redis(['GET', tag]);
            if (had) { return had; }
          }
          const n = Number(await redis(['INCR', prefix + 'counter:' + kind]));
          if (!(n > 0)) { throw new Error('the counter answered ' + n); }
          const ref = 'AZ-AX' + String(n).padStart(3, '0');
          if (tag && await redis(['SET', tag, ref, 'NX', 'EX', 30 * 24 * 3600]) !== 'OK') {
            return (await redis(['GET', tag])) || ref;   // asked twice at once: the first answer wins
          }
          return ref;
        } catch (e) {
          lastError = e.message;
          log.error('Could not count the order number, a random one is used:', e.message);
          return fallback();
        }
      })();
      if (id) {
        given.set(id, job);
        if (given.size > 2000) { given.delete(given.keys().next().value); }
      }
      return job;
    },

    async get(ref) { await ready(); return byRef.get(ref) || null; },

    async list(limit) { await ready(); return orders.slice(0, limit || keep); },

    /* { added: true } for a new record; { added: false, order } when one
       with that id already exists (a retried request) */
    async add(order) {
      await ready();
      if (byRef.has(idOf(order))) { return { added: false, order: byRef.get(idOf(order)) }; }
      remember(order);
      sortAndTrim();
      changes++;
      const fresh = await save(order, true);
      if (!fresh) {
        /* the database already had it (saved before a restart that lost the
           memory copy): use the saved one */
        try {
          const saved = JSON.parse(await redis(['GET', key(idOf(order))]));
          if (saved) { Object.keys(order).forEach((k) => delete order[k]); Object.assign(order, saved); }
        } catch (e) { /* keep ours */ }
        return { added: false, order };
      }
      return { added: true, order };
    },

    /* change fields of a record (status, notified ...) and save it */
    async update(ref, patch) {
      await ready();
      const o = byRef.get(ref);
      if (!o) { return null; }
      Object.assign(o, patch);
      changes++;
      await save(o, false);
      return o;
    }
  };
}

/* orders: newest 500 in memory */
function createOrderStore(options) {
  return createStore(Object.assign({ kind: 'order', list: 'orders', idKey: 'ref', keep: 500 }, options));
}

/* product reviews: one per product per order, id "AZ-1A2B3C~product-id" */
function createReviewStore(options) {
  return createStore(Object.assign({ kind: 'review', list: 'reviews', idKey: 'id', keep: 3000 }, options));
}

/* "Notify me": one per product per customer, id "product-id~a1b2c3d4e5" */
function createAlertStore(options) {
  return createStore(Object.assign({ kind: 'alert', list: 'alerts', idKey: 'id', keep: 3000 }, options));
}

module.exports = { createOrderStore, createReviewStore, createAlertStore };
