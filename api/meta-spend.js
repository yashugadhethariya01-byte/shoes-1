// Vercel Serverless Function — Meta (Facebook) Ads spend for the orders dashboard.
//   POST {}  (admin)  → returns ad spend for today / 7d / 30d / lifetime from the Meta Marketing API.
// Reads the Ad Account ID + access token from store settings (config.meta). The token is stored
// server-side (settings.js strips it from GET) and is NEVER returned to the client here.
// Needs a Meta access token with ads_read permission and the numeric Ad Account ID.

import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || process.env.STORAGE_URL || process.env.STORAGE_REDIS_URL || process.env.KV_URL || process.env.REDIS_TLS_URL;
const GV = 'v21.0';

let _redis = null;
function redis() {
  if (!_redis && REDIS_URL) {
    _redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 1, enableReadyCheck: false, connectTimeout: 6000 });
    _redis.on('error', () => {});
  }
  return _redis;
}

async function getSettings() {
  const r = redis(); if (!r) return null;
  try { const v = await r.get('fc_settings'); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}

async function isAdmin(req, s) {
  const given = req.headers['x-admin-password'] || '';
  if (process.env.ADMIN_PASSWORD) return given === process.env.ADMIN_PASSWORD;
  const saved = s && s.config && s.config.adminPass;
  if (saved) return given === saved;
  return true;
}

async function fetchSpend(act, token, preset) {
  const url = 'https://graph.facebook.com/' + GV + '/act_' + act + '/insights'
    + '?fields=spend&date_preset=' + preset + '&access_token=' + encodeURIComponent(token);
  const r = await fetch(url);
  const j = await r.json();
  if (j && j.error) throw new Error(j.error.message || 'Meta API error');
  const row = (j && j.data && j.data[0]) || null;
  return row ? Number(row.spend || 0) : 0;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-password');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const r = redis();
  if (!r) return res.status(500).json({ error: 'No storage connected' });
  const s = await getSettings();
  if (!(await isAdmin(req, s))) return res.status(401).json({ error: 'Wrong admin password' });

  const meta = (s && s.config && s.config.meta) || {};
  const token = meta.token || '';
  const act = String(meta.adAccount || '').replace(/[^0-9]/g, '');
  if (!token || !act) return res.status(200).json({ ok: true, configured: false });

  try {
    const acctUrl = 'https://graph.facebook.com/' + GV + '/act_' + act
      + '?fields=currency,name&access_token=' + encodeURIComponent(token);
    const [acctR, today, last7, last30, lifetime] = await Promise.all([
      fetch(acctUrl).then((x) => x.json()),
      fetchSpend(act, token, 'today'),
      fetchSpend(act, token, 'last_7d'),
      fetchSpend(act, token, 'last_30d'),
      fetchSpend(act, token, 'maximum')
    ]);
    if (acctR && acctR.error) throw new Error(acctR.error.message || 'Meta API error');
    return res.status(200).json({
      ok: true, configured: true,
      currency: (acctR && acctR.currency) || 'INR',
      account: (acctR && acctR.name) || ('act_' + act),
      today, last7, last30, lifetime
    });
  } catch (e) {
    return res.status(200).json({ ok: false, configured: true, error: String(e.message || e).slice(0, 200) });
  }
}
