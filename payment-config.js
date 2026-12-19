// ============================================================
//  CASHFREE PAYMENT KEYS  --  fill these in, save, and push.
// ============================================================
//  Get them from: Cashfree Dashboard > Developers > API Keys.
//  Start with the TEST keys. Add the LIVE keys later for real money.
//
//  This file runs ONLY on the server (Vercel) -- it is never sent to
//  shoppers' browsers. Payments start as soon as these are filled.
//
//  SECURITY: putting your Secret Key here means it will be in your
//  GitHub repo. Only do this if your repo is PRIVATE. If your repo is
//  public, leave these blank and set them in Vercel > Settings >
//  Environment Variables instead, or enter them in the Admin panel.
// ============================================================

export const CASHFREE_KEYS = {
  TEST_APP_ID: '',   // <-- paste your Cashfree TEST App ID here
  TEST_SECRET: '',   // <-- paste your Cashfree TEST Secret Key here

  LIVE_APP_ID: '',   // <-- (later) your Cashfree LIVE App ID
  LIVE_SECRET: ''    // <-- (later) your Cashfree LIVE Secret Key
};
