// Vercel Serverless Function — creates a Cashfree order securely (server-side).
// Deploy: put this file at /api/create-cashfree-order.js in a Vercel project,
// with index.html at the project root. Your storefront endpoint URL becomes:
//   https://<your-project>.vercel.app/api/create-cashfree-order
//
// Your SECRET KEY never goes in the website. Set it in Vercel:
//   Project → Settings → Environment Variables:
//     CASHFREE_TEST_APP_ID      = your Test App ID
//     CASHFREE_TEST_SECRET      = your Test Secret Key
//     CASHFREE_LIVE_APP_ID      = your Live App ID   (when going live)
//     CASHFREE_LIVE_SECRET      = your Live Secret Key
//     CASHFREE_RETURN_URL       = (optional) URL Cashfree returns the buyer to
//
// The frontend calls this with JSON { amount, customer_name, customer_phone, mode }.

// Your Cashfree keys live in ../payment-config.js (fill them in there).
import Redis from 'ioredis';
import { CASHFREE_KEYS as KEYS } from '../payment-config.js';
// Priority used below: Vercel env var  →  payment-config.js  →  keys saved in Admin.

// Reuse one Redis connection across warm invocations (a fresh connect per request was slow).
const REDIS_URL = process.env.REDIS_URL || process.env.STORAGE_URL || process.env.STORAGE_REDIS_URL || process.env.KV_URL || process.env.REDIS_TLS_URL;
let _redis = null;
function redis() {
  if (!_redis && REDIS_URL) {
    _redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 1, enableReadyCheck: false, connectTimeout: 6000 });
    _redis.on('error', () => {});
  }
  return _redis;
}

export default async function handler(req, res) {
  // CORS (harmless; lets the page call this even if hosted on another domain)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ message: 'Use POST' });

  try {
    // Body may arrive parsed (object) or raw (string)
    let body = req.body;
    if (!body || typeof body === 'string') {
      try { body = JSON.parse(body || '{}'); } catch { body = {}; }
    }
    const amount = Number(body.amount);
    const name = (body.customer_name || 'Customer').toString().slice(0, 100);
    const phone = (body.customer_phone || '9999999999').toString().replace(/\D/g, '').slice(0, 15) || '9999999999';
    const mode = body.mode === 'live' ? 'live' : 'test';

    if (!amount || amount <= 0) return res.status(400).json({ message: 'Invalid amount' });

    // Keys entered in the admin panel are stored server-side in Redis (fc_settings.config.pay).
    // (Set CASHFREE_*_APP_ID / CASHFREE_*_SECRET as Vercel env vars to skip this Redis read entirely → fastest.)
    let kvPay = null;
    const r = redis();
    if (r) {
      try {
        const v = await r.get('fc_settings');
        const s = v ? JSON.parse(v) : null;
        if (s && s.config && s.config.pay) kvPay = s.config.pay;
      } catch (e) {}
    }
    const appId  = (mode === 'live' ? process.env.CASHFREE_LIVE_APP_ID : process.env.CASHFREE_TEST_APP_ID) || (mode === 'live' ? KEYS.LIVE_APP_ID : KEYS.TEST_APP_ID) || (kvPay && kvPay.appId) || '';
    const secret = (mode === 'live' ? process.env.CASHFREE_LIVE_SECRET : process.env.CASHFREE_TEST_SECRET) || (mode === 'live' ? KEYS.LIVE_SECRET : KEYS.TEST_SECRET) || (kvPay && kvPay.secret) || '';
    if (!appId || !secret) {
      return res.status(500).json({ message: `Missing Cashfree ${mode} keys. Set them in Vercel → Settings → Environment Variables.` });
    }

    const apiBase = mode === 'live' ? 'https://api.cashfree.com' : 'https://sandbox.cashfree.com';
    const orderId = 'order_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

    // Where Cashfree sends the buyer back after the hosted payment page.
    const host = req.headers['x-forwarded-host'] || req.headers.host || '';
    const origin = (body.return_url && /^https:\/\//.test(body.return_url)) ? body.return_url
                 : (host ? 'https://' + host + '/' : '');

    const payload = {
      order_id: orderId,
      order_amount: amount,
      order_currency: 'INR',
      customer_details: {
        customer_id: 'cust_' + Date.now(),
        customer_name: name,
        customer_phone: phone,
        customer_email: 'orders@example.com'
      }
    };
    const returnUrl = process.env.CASHFREE_RETURN_URL || origin;
    if (returnUrl) {
      payload.order_meta = { return_url: returnUrl + (returnUrl.includes('?') ? '&' : '?') + 'cf_order={order_id}' };
    }

    // ---- Primary: hosted payment_link (Orders API 2022-01-01) ----
    // This returns a full https://payments.cashfree.com/... URL. The buyer is
    // REDIRECTED to Cashfree's own page, so YOUR domain does not need to be
    // whitelisted (the "whitelist your domain" error only comes from the
    // embedded JS SDK checkout). Money goes to the account that owns these keys.
    let cfRes = await fetch(apiBase + '/pg/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': '2022-01-01',
        'x-client-id': appId,
        'x-client-secret': secret
      },
      body: JSON.stringify(payload)
    });
    let data = await cfRes.json().catch(() => ({}));

    const link = (data && typeof data.payment_link === 'string') ? data.payment_link.trim() : '';
    let linkHost = '';
    try { linkHost = new URL(link).host.toLowerCase(); } catch (e) {}
    const validLink = link.startsWith('https://') && (linkHost === 'cashfree.com' || linkHost.endsWith('.cashfree.com'));

    if (cfRes.ok && validLink) {
      return res.status(200).json({ payment_link: link, order_id: data.order_id || orderId });
    }

    // ---- Fallback: payment_session_id (Orders API 2023-08-01) for the JS SDK ----
    cfRes = await fetch(apiBase + '/pg/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': '2023-08-01',
        'x-client-id': appId,
        'x-client-secret': secret
      },
      body: JSON.stringify(payload)
    });
    data = await cfRes.json().catch(() => ({}));
    if (!cfRes.ok) {
      return res.status(cfRes.status).json({ message: data.message || ('Cashfree error ' + cfRes.status), cashfree: data });
    }
    return res.status(200).json({
      payment_session_id: data.payment_session_id,
      order_id: data.order_id || orderId
    });
  } catch (e) {
    return res.status(500).json({ message: 'Server error: ' + (e && e.message ? e.message : String(e)) });
  }
}
