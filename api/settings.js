// Vercel Serverless Function — the live "backend" for store settings.
//   GET  /api/settings   → returns saved settings (banners, logo, name, products,
//                          pages, prices, Cashfree App ID…) WITHOUT the Secret Key.
//   POST /api/settings   → saves settings (admin). If ADMIN_PASSWORD is set in Vercel
//                          it is required (header x-admin-password); otherwise open.
//
// Storage: a Redis database connected in Vercel (Storage → Redis → Connect), which
// injects REDIS_URL. The Cashfree Secret Key is stored here server-side and is NEVER
// returned by GET, so it stays in the backend and is used only by create-cashfree-order.js.

import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || process.env.STORAGE_URL || process.env.STORAGE_REDIS_URL || process.env.KV_URL || process.env.REDIS_TLS_URL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const KEY = 'fc_settings';

let _redis = null;
function redis() {
  if (!_redis && REDIS_URL) {
    _redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 3, enableReadyCheck: false, lazyConnect: false });
    _redis.on('error', () => {}); // avoid unhandled error crashing the function
  }
  return _redis;
}
async function kvGet() {
  const r = redis(); if (!r) return null;
  try { const v = await r.get(KEY); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
async function kvSet(val) {
  const r = redis(); if (!r) return false;
  try { await r.set(KEY, JSON.stringify(val)); return true; } catch (e) { return false; }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-password');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET') {
    const s = (await kvGet()) || {};
    if (s.config) {
      s.config = JSON.parse(JSON.stringify(s.config));
      if (s.config.pay) delete s.config.pay.secret;   // never expose the Cashfree Secret Key
      if (s.config.meta) delete s.config.meta.token;  // never expose the Meta access token
      delete s.config.adminPass;                       // never expose the admin password
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(s);
  }

  if (req.method === 'POST') {
    if (!REDIS_URL) return res.status(500).json({ error: 'No storage connected. In Vercel: Storage → create a Redis database → Connect to this project, then redeploy.' });
    // Admin password is OPTIONAL: enforced only if ADMIN_PASSWORD is set in Vercel.
    if (ADMIN_PASSWORD) {
      const pass = req.headers['x-admin-password'] || (req.body && req.body.password);
      if (pass !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong admin password' });
    }

    let body = req.body;
    if (!body || typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch { body = {}; } }
    const incoming = body.data || {};

    // Keep the previously saved Secret Key / Meta token unless a new non-empty one is supplied.
    const prev = (await kvGet()) || {};
    const prevSecret = (prev.config && prev.config.pay && prev.config.pay.secret) || '';
    if (incoming.config && incoming.config.pay) {
      const given = incoming.config.pay.secret;
      incoming.config.pay.secret = (given != null && given !== '') ? given : prevSecret;
    }
    const prevMeta = (prev.config && prev.config.meta) || {};
    if (incoming.config) {
      incoming.config.meta = incoming.config.meta || {};
      const gt = incoming.config.meta.token;
      incoming.config.meta.token = (gt != null && gt !== '') ? gt : (prevMeta.token || '');
      if ((incoming.config.meta.adAccount == null || incoming.config.meta.adAccount === '') && prevMeta.adAccount) {
        incoming.config.meta.adAccount = prevMeta.adAccount;
      }
      // Keep the saved admin password unless a new non-empty one is supplied (it is stripped from GET).
      const prevAP = (prev.config && prev.config.adminPass) || '';
      const givenAP = incoming.config.adminPass;
      incoming.config.adminPass = (givenAP != null && givenAP !== '') ? givenAP : prevAP;
    }
    incoming._ts = Date.now();
    const ok = await kvSet(incoming);
    if (!ok) return res.status(500).json({ error: 'Could not save to storage' });
    return res.status(200).json({ ok: true, _ts: incoming._ts });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
