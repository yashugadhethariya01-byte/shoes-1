/* ============================================================
   EXTRA PRODUCTS â€” add new shoes by FILE (no admin needed).

   HOW IT WORKS
   ------------
   Each block you push into EXTRA_PRODUCTS below becomes a live
   product with its own designed page, as soon as the site deploys.
   â€¢ If a slug already exists in the store (defaults or published
     from Admin), the file version is skipped â€” so nothing you
     edited in Admin ever gets overwritten.
   â€¢ After deploy, the new shoe shows up in Admin â†’ Products too,
     where you can keep editing it and Publish like any other.

   WORKFLOW (GitHub or Vercel CLI)
   -------------------------------
   1. Ask Claude: "make a product file for my new shoe <name>,
      page style like <uno / mango / vault / ...>" â€” it writes the
      block below (photos can be URLs or uploaded later in Admin).
   2. Commit + push this ONE file to GitHub (or run `vercel --prod`).
   3. Done â€” the shoe + its unique page are live.

   The product object supports everything the demo shoes use:
   theme (dark, colors, watermark, tag, effect 'sparks'/'edges',
   galleryCaps), sections (cards/flip cards, peel, video, infoCards,
   press, photoRow, feature, details, photoGrid, darkBanner,
   marqueeSec, ratings), collabGroup, collection banner, story page,
   specs, perks, soldOut, oosSizes â€¦ copy any demo shoe in
   js/defaults.js as a reference.
   ============================================================ */

window.EXTRA_PRODUCTS = window.EXTRA_PRODUCTS || [];

/* ---- TEMPLATE â€” copy, un-comment and edit ----
window.EXTRA_PRODUCTS.push({
  id: 'x-my-new-shoe',                  // unique id (never reuse)
  name: 'My New Shoe',
  slug: 'my-new-shoe',                  // page: #/p/my-new-shoe
  cat: 'lows',                          // lows | highs | slip-ons | slides | the-vault
  price: 4299, mrp: 5999,
  badge: 'NEW', featured: true,
  limitedNote: 'LIMITED EDITION. 500 PAIRS ONLY.',
  colorIcon: 'ðŸ‘Ÿ',
  desc: 'Describe the shoe here.',
  bullets: ['Point one', 'Point two', 'Point three'],
  sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'],
  images: ['https://your-image-1.jpg', 'https://your-image-2.jpg'],
  theme: {
    galleryBg: '#f2f0ec', accent: '#111111',
    watermark: 'MY SHOE', tag: 'LIMITED EDITION', tagBg: '#ffd400'
    // dark: true,  effect: 'sparks' | 'edges',  effectColor: '#ff8a3d',
    // galleryCaps: ['', 'LABEL ON PHOTO 2']
  },
  sections: [
    // see js/defaults.js (Uno / Mango / Orange / Maachis / Inferno) for every section type
    { id: 's1', type: 'ratings', on: true, title: 'Reviews' }
  ],
  specs: [{ k: 'Style Name', v: 'X Lows' }],
  story: { enabled: false, sections: [] }
});
---- END TEMPLATE ---- */
