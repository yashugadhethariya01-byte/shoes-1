==================================================================
 IMAGES FOLDER — drop a file with the right name and it just works
==================================================================

HOW IT WORKS
------------
Put an image here with the exact name below (.jpg, .png or .webp),
deploy (vercel --prod or push to GitHub), and the site uses it
automatically — no admin needed.

RULE: a file only replaces the DEMO/placeholder art. If you already
uploaded a photo for that spot in Admin, the Admin photo wins (so
nothing you did in Admin ever breaks). You can also paste any path
like  images/banners/diwali.jpg  into any image box in Admin.

REPLACED A FILE BUT THE SITE STILL SHOWS THE OLD IMAGE?
That is the browser's cache. Press Ctrl+Shift+R (hard refresh) —
on the live Vercel site it updates for visitors after the deploy.

NOTE: banners are now IMAGE-ONLY (no text written on top by the
site) — design your text inside the banner image itself. Want the
site to write text on top again? Fill the Title/Subtitle/Button
fields in Admin → Hero Banners / Homepage Layout.

FOLDER + NAMING GUIDE
---------------------
images/logo/logo.png
    Your store logo. Transparent PNG, about 400 x 120 px.

images/banners/banner-1.jpg   banner-2.jpg   banner-3.jpg ...
    Homepage hero banner(s), in order (1 = first).
    SIZE: 2400 x 938 px  (COMET's exact desktop banner size).
    Keep under ~450 KB.

images/banners/banner-1-mobile.jpg   banner-2-mobile.jpg ...
    PHONE version of the same banner (recommended) — phones
    automatically show this instead of the desktop one.
    SIZE: 1242 x 2688 px  (COMET's exact mobile banner size —
    a full-screen phone portrait). Keep under ~400 KB.
    No -mobile file = phones reuse the desktop image (sides crop).

images/categories/lows.jpg  highs.jpg  slip-ons.jpg  slides.jpg  the-vault.jpg
    Category tiles — name = the category's slug.
    SIZE: 1000 x 1417 px (same portrait ratio as Comet's tiles).

images/products/<slug>-1.jpg  <slug>-2.jpg ... up to -6
    Product gallery photos, in order. Examples:
       uno-1.jpg, uno-2.jpg, uno-3.jpg
       mango-1.jpg, maachis-1.jpg, inferno-edition-1.jpg
    SIZE: 1440 x 1952 px  (COMET's exact product-photo size;
    for extra-sharp use their master size 2400 x 3254).
    -1 is the main photo, -2 shows on card hover.

images/sections/   (every unique-page section image lives here!)
    These exact files are ALREADY used by the pages — replace the
    file (keep the name) and the page changes:

    UNO page:
       uno-card-front.png            (card back design, shown before flip)
       uno-card-back-1.png ... -4.png (what each of the 4 cards reveals)
       uno-style-1.png ... -3.png     (HOW TO STYLE row)
       uno-story-hero.png, uno-story-1.png ... -3.png  (story page)
    MANGO page:
       mango-feature-1.png, mango-feature-2.png, mango-details.png
    ORANGE page:
       orange-feature-1.png, orange-feature-2.png
       orange-peel-1.png ... -5.png   (unpeel slider stages, in order)
       orange-grid-1.png, orange-grid-2.png
    MAACHIS page:
       maachis-grid-1.png, maachis-grid-2.png
       maachis-feature-1.png, maachis-vault.png
    VAULT pages:
       inferno-detail-1.png ... -5.png  (FORGED IN DETAIL cards)
       inferno-style-1.png ... -3.png   (HOW TO STYLE)
       shadow-style-1.png ... -3.png
       cosmic-style-1.png ... -3.png
    HOME page promo banner:
       ../banners/promo-uno-story.png  (1800 x 760)

    You can also add NEW files here with any name and paste the
    path in Admin, e.g. images/sections/my-new-card.jpg
    Useful sizes:
       Flip cards / card row : 1080 x 1671  (Comet's 316:489 card ratio)
       Photo row (HOW TO STYLE): 900 x 900 (square)
       Feature / details blocks: 1000 x 800
       Peel slider stages      : 1200 x 900 (all stages same size!)
       Dark banner / promo     : 1800 x 760
       Story hero              : 1800 x 1100

QUICK SIZE CHEAT-SHEET
----------------------
  (Comet-exact sizes)
  Hero banner      2400 x 938    Hero MOBILE     1242 x 2688
  Product photo    1440 x 1952   Category tile   1000 x 1417
  Flip card        1080 x 1671   Photo row        900 x 900
  Peel stage       1200 x 900    Promo banner    1800 x 760
  Logo (PNG)        400 x 120

TIP: JPG under 400 KB loads fastest = better ads performance.
