// Vercel Serverless Function — order storage (Redis).
//   POST {action:'create', order:{...}}  → saves a new order, returns {ok,id}   (public: checkout)
//   POST {action:'get', id}              → returns {id,total,status}            (public: thank-you page)
//   POST {action:'update', id, status}   → changes status                       (admin)
//   GET                                  → lists all orders                     (admin)
// Admin check: x-admin-password must match the ADMIN_PASSWORD env var if set,
// otherwise the adminPass saved in store settings (fc_settings.config.adminPass).

import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || process.env.STORAGE_URL || process.env.STORAGE_REDIS_URL || process.env.KV_URL || process.env.REDIS_TLS_URL;
const HKEY = 'fc_orders';

let _redis = null;
function redis() {
  if (!_redis && REDIS_URL) {
    _redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 1, enableReadyCheck: false, connectTimeout: 6000 });
    _redis.on('error', () => {});
  }
  return _redis;
}

async function isAdmin(req) {
  const given = req.headers['x-admin-password'] || '';
  if (process.env.ADMIN_PASSWORD) return given === process.env.ADMIN_PASSWORD;
  const r = redis();
  if (r) {
    try {
      const v = await r.get('fc_settings');
      const s = v ? JSON.parse(v) : null;
      const saved = s && s.config && s.config.adminPass;
      if (saved) return given === saved;
    } catch (e) {}
  }
  return true; // nothing configured yet — open (same policy as settings.js)
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-password');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'POST') {
    let body = req.body;
    if (!body || typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch { body = {}; } }

    if (body.action === 'verify') {
      // admin login check — works even before Redis is connected
      const ok = await isAdmin(req);
      return res.status(ok ? 200 : 401).json({ ok });
    }
  }

  const r = redis();
  if (!r) return res.status(500).json({ error: 'No storage connected. In Vercel: Storage → create a Redis database → Connect to this project, then redeploy.' });

  if (req.method === 'GET') {
    if (!(await isAdmin(req))) return res.status(401).json({ error: 'Wrong admin password' });
    try {
      const all = await r.hgetall(HKEY);
      const orders = Object.values(all || {})
        .map((v) => { try { return JSON.parse(v); } catch (e) { return null; } })
        .filter(Boolean)
        .sort((a, b) => (b.ts || 0) - (a.ts || 0))
        .slice(0, 500);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ orders });
    } catch (e) {
      return res.status(500).json({ error: 'Could not read orders' });
    }
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (!body || typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch { body = {}; } }

    if (body.action === 'create') {
      const o = body.order || {};
      const items = Array.isArray(o.items) ? o.items.slice(0, 40) : [];
      if (!items.length) return res.status(400).json({ error: 'Cart is empty' });
      const givenId = (typeof o.id === 'string' && /^ST[A-Z0-9]{4,30}$/.test(o.id)) ? o.id : null; // let the client set the id so checkout can save + start payment in parallel
      const order = {
        id: givenId || ('ST' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase()),
        ts: Date.now(),
        items: items.map((i) => ({
          slug: String(i.slug || '').slice(0, 80), name: String(i.name || '').slice(0, 120),
          size: String(i.size || '').slice(0, 20), qty: Math.max(1, Math.min(20, Number(i.qty) || 1)),
          price: Number(i.price) || 0
        })),
        customer: {
          name: String((o.customer || {}).name || '').slice(0, 100),
          phone: String((o.customer || {}).phone || '').replace(/\D/g, '').slice(0, 15),
          email: String((o.customer || {}).email || '').slice(0, 120),
          address: String((o.customer || {}).address || '').slice(0, 300),
          city: String((o.customer || {}).city || '').slice(0, 80),
          state: String((o.customer || {}).state || '').slice(0, 80),
          pin: String((o.customer || {}).pin || '').slice(0, 10)
        },
        subtotal: Number(o.subtotal) || 0,
        shipping: Number(o.shipping) || 0,
        codFee: Number(o.codFee) || 0,
        total: Number(o.total) || 0,
        payMethod: o.payMethod === 'cod' ? 'cod' : 'online',
        status: o.payMethod === 'cod' ? 'cod' : 'pending'
      };
      try {
        await r.hset(HKEY, order.id, JSON.stringify(order));
        return res.status(200).json({ ok: true, id: order.id });
      } catch (e) {
        return res.status(500).json({ error: 'Could not save the order' });
      }
    }

    if (body.action === 'get') {
      try {
        const v = await r.hget(HKEY, String(body.id || ''));
        if (!v) return res.status(404).json({ error: 'Not found' });
        const o = JSON.parse(v);
        return res.status(200).json({ id: o.id, total: o.total, status: o.status });
      } catch (e) {
        return res.status(500).json({ error: 'Could not read the order' });
      }
    }

    if (body.action === 'update') {
      if (!(await isAdmin(req))) return res.status(401).json({ error: 'Wrong admin password' });
      const allowed = ['pending', 'paid', 'cod', 'packed', 'shipped', 'delivered', 'cancelled', 'failed'];
      if (!allowed.includes(body.status)) return res.status(400).json({ error: 'Bad status' });
      try {
        const v = await r.hget(HKEY, String(body.id || ''));
        if (!v) return res.status(404).json({ error: 'Not found' });
        const o = JSON.parse(v);
        o.status = body.status;
        await r.hset(HKEY, o.id, JSON.stringify(o));
        return res.status(200).json({ ok: true });
      } catch (e) {
        return res.status(500).json({ error: 'Could not update the order' });
      }
    }

    return res.status(400).json({ error: 'Unknown action' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
