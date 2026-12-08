/* ==========================================================================
   AZIZ COMPUTERS — ORDER STORE (used by server.js)
   --------------------------------------------------------------------------
   Every order (card, cash on delivery, bank transfer ...) is kept here so the
   orders desk (orders.html) can list it.

   - While the server runs, orders live in memory.
   - When UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set (a free
     Upstash Redis database, see README section 5) every order is also saved
     there, so nothing is lost when Render restarts or redeploys the server.
     Without them, orders disappear on a restart (the email / WhatsApp alerts
     you already received are not affected).
   ========================================================================== */
'use strict';

const crypto = require('crypto');

function createOrderStore(options) {
  const env = options.env || {};
  const fetchImpl = options.fetch;
  const log = options.log || console;
  const keep = options.keep || 500;            // orders held in memory
  const url = String(env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = String(env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  const remote = !!(url && token && fetchImpl);
  const prefix = String(env.ORDERS_KEY_PREFIX || 'aziz:');

  let orders = [];                             // newest first
  const byRef = new Map();
  const boot = crypto.randomBytes(3).toString('hex');
  let changes = 0;
  let loading = null;
  let loaded = !remote;
  let lastError = '';

  const key = (ref) => prefix + 'order:' + ref;

  async function redis(command) {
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
    if (!o || !o.ref || byRef.has(o.ref)) { return false; }
    byRef.set(o.ref, o);
    orders.push(o);
    return true;
  }
  function sortAndTrim() {
    orders.sort((a, b) => (b.at || 0) - (a.at || 0));
    if (orders.length > keep) {
      orders.slice(keep).forEach((o) => byRef.delete(o.ref));
      orders = orders.slice(0, keep);
    }
  }

  /* first use: read the latest orders back from the database */
  function ready() {
    if (loaded) { return Promise.resolve(); }
    if (!loading) {
      loading = (async () => {
        const refs = await redis(['ZREVRANGE', prefix + 'orders', 0, keep - 1]);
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
        log.error('Could not load saved orders:', e.message);
        loading = null;                        // try again on the next request
      });
    }
    return loading;
  }

  async function save(o, onlyIfNew) {
    if (!remote) { return true; }
    try {
      const result = await redis(['SET', key(o.ref), JSON.stringify(o)].concat(onlyIfNew ? ['NX'] : []));
      if (onlyIfNew && result !== 'OK') { return false; }
      if (onlyIfNew) { await redis(['ZADD', prefix + 'orders', o.at || Date.now(), o.ref]); }
      lastError = '';
      return true;
    } catch (e) {
      lastError = e.message;
      log.error('Could not save order ' + o.ref + ':', e.message);
      return true;                             // keep it in memory; the alert still goes out
    }
  }

  return {
    remote,

    /* "a1b2c3:17": changes whenever an order is added or updated, so the
       orders desk can ask "anything new?" without downloading the list */
    version() { return boot + ':' + changes; },

    status() { return { saved: remote, loaded, error: lastError, count: orders.length }; },

    async get(ref) { await ready(); return byRef.get(ref) || null; },

    async list(limit) { await ready(); return orders.slice(0, limit || keep); },

    /* { added: true } for a new order; { added: false, order } when an order
       with that ref already exists (a retried request) */
    async add(order) {
      await ready();
      if (byRef.has(order.ref)) { return { added: false, order: byRef.get(order.ref) }; }
      remember(order);
      sortAndTrim();
      changes++;
      const fresh = await save(order, true);
      if (!fresh) {
        /* the database already had it (saved before a restart that lost the
           memory copy): use the saved one */
        try {
          const saved = JSON.parse(await redis(['GET', key(order.ref)]));
          if (saved) { Object.keys(order).forEach((k) => delete order[k]); Object.assign(order, saved); }
        } catch (e) { /* keep ours */ }
        return { added: false, order };
      }
      return { added: true, order };
    },

    /* change fields of an order (status, notified ...) and save it */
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

module.exports = { createOrderStore };
