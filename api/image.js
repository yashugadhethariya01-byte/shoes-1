// Vercel Serverless Function — image storage in Redis.
// Lets the Admin upload product/banner/logo images without any extra service,
// and keeps the main settings JSON small.
//   POST {data:'data:image/jpeg;base64,...'} → {id, url:'/api/image?id=...'}  (admin)
//   GET  ?id=...                             → the image bytes (long cache)

import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || process.env.STORAGE_URL || process.env.STORAGE_REDIS_URL || process.env.KV_URL || process.env.REDIS_TLS_URL;

let _redis = null;
function redis() {
  if (!_redis && REDIS_URL) {
    _redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 3, enableReadyCheck: false });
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
  return true;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-password');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const r = redis();
  if (!r) return res.status(500).json({ error: 'No storage connected (Vercel → Storage → Redis → Connect, then redeploy).' });

  if (req.method === 'GET') {
    const id = String((req.query && req.query.id) || '').replace(/[^a-z0-9_]/gi, '');
    if (!id) return res.status(400).json({ error: 'Missing id' });
    try {
      const v = await r.get('fc_img_' + id);
      if (!v) return res.status(404).json({ error: 'Not found' });
      const m = /^data:([a-z0-9/+.-]+);base64,(.*)$/i.exec(v);
      if (!m) return res.status(500).json({ error: 'Bad image data' });
      res.setHeader('Content-Type', m[1]);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(200).send(Buffer.from(m[2], 'base64'));
    } catch (e) {
      return res.status(500).json({ error: 'Could not read image' });
    }
  }

  if (req.method === 'POST') {
    if (!(await isAdmin(req))) return res.status(401).json({ error: 'Wrong admin password' });
    let body = req.body;
    if (!body || typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch { body = {}; } }
    const data = String(body.data || '');
    if (!/^data:image\/[a-z0-9+.-]+;base64,/i.test(data)) return res.status(400).json({ error: 'Send {data: dataURL}' });
    if (data.length > 2500000) return res.status(413).json({ error: 'Image too large — use a smaller image' });
    const id = 'img' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try {
      await r.set('fc_img_' + id, data);
      return res.status(200).json({ id, url: '/api/image?id=' + id });
    } catch (e) {
      return res.status(500).json({ error: 'Could not store image' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
