// Vercel Serverless Function — verifies a Cashfree payment server-side and
// updates the stored order. Called by the thank-you page after redirect.
//   POST { oid, cf_order, mode } → { status: 'PAID'|'ACTIVE'|'FAILED'|..., total }
// Keys priority: Vercel env vars → payment-config.js → keys saved in Admin (Redis).

import { CASHFREE_KEYS as KEYS } from '../payment-config.js';
import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || process.env.STORAGE_URL || process.env.STORAGE_REDIS_URL || process.env.KV_URL || process.env.REDIS_TLS_URL;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

  let body = req.body;
  if (!body || typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch { body = {}; } }
  const oid = String(body.oid || '');
  const cfOrder = String(body.cf_order || '');
  const mode = body.mode === 'live' ? 'live' : 'test';

  let r = null;
  if (REDIS_URL) {
    r = new Redis(REDIS_URL, { maxRetriesPerRequest: 3, enableReadyCheck: false });
    r.on('error', () => {});
  }

  // Load the stored order (for total + current status)
  let order = null;
  if (r && oid) {
    try { const v = await r.hget('fc_orders', oid); if (v) order = JSON.parse(v); } catch (e) {}
  }

  if (!cfOrder) {
    const st = order ? (order.status === 'paid' ? 'PAID' : order.status.toUpperCase()) : 'UNKNOWN';
    if (r) try { r.disconnect(); } catch (e) {}
    return res.status(200).json({ status: st, total: order ? order.total : 0 });
  }

  // Keys: env → payment-config.js → admin-saved (Redis)
  let kvPay = null;
  if (r) {
    try {
      const v = await r.get('fc_settings');
      const s = v ? JSON.parse(v) : null;
      if (s && s.config && s.config.pay) kvPay = s.config.pay;
    } catch (e) {}
  }
  const appId = (mode === 'live' ? process.env.CASHFREE_LIVE_APP_ID : process.env.CASHFREE_TEST_APP_ID) || (mode === 'live' ? KEYS.LIVE_APP_ID : KEYS.TEST_APP_ID) || (kvPay && kvPay.appId) || '';
  const secret = (mode === 'live' ? process.env.CASHFREE_LIVE_SECRET : process.env.CASHFREE_TEST_SECRET) || (mode === 'live' ? KEYS.LIVE_SECRET : KEYS.TEST_SECRET) || (kvPay && kvPay.secret) || '';
  if (!appId || !secret) {
    if (r) try { r.disconnect(); } catch (e) {}
    return res.status(500).json({ error: 'Missing Cashfree keys on the server' });
  }

  const apiBase = mode === 'live' ? 'https://api.cashfree.com' : 'https://sandbox.cashfree.com';
  let status = 'UNKNOWN';
  try {
    const cfRes = await fetch(apiBase + '/pg/orders/' + encodeURIComponent(cfOrder), {
      headers: { 'x-api-version': '2023-08-01', 'x-client-id': appId, 'x-client-secret': secret }
    });
    const data = await cfRes.json().catch(() => ({}));
    if (cfRes.ok && data && data.order_status) status = data.order_status; // PAID | ACTIVE | EXPIRED | TERMINATED ...
  } catch (e) {}

  // Update the stored order
  if (r && order) {
    try {
      order.cfOrder = cfOrder;
      if (status === 'PAID' && order.status !== 'delivered' && order.status !== 'shipped') order.status = 'paid';
      else if ((status === 'EXPIRED' || status === 'TERMINATED' || status === 'CANCELLED') && order.status === 'pending') order.status = 'failed';
      await r.hset('fc_orders', order.id, JSON.stringify(order));
    } catch (e) {}
  }
  if (r) try { r.disconnect(); } catch (e) {}
  return res.status(200).json({ status, total: order ? order.total : 0 });
}
