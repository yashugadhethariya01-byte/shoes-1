/* ============================================================
   STOREFRONT APP — renders everything from the store state (S).
   All data is editable in Admin (#/admin) and saved via /api/settings.
   ============================================================ */
(function () {
  'use strict';

  // ---------- helpers ----------
  window.$ = function (s, el) { return (el || document).querySelector(s); };
  window.$$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  window.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  window.money = function (n) {
    n = Math.round(Number(n) || 0);
    return '₹' + n.toLocaleString('en-IN');
  };
  window.uid = function (p) { return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  window.deepCopy = function (o) { return JSON.parse(JSON.stringify(o)); };

  function deepMerge(base, over) {
    if (Array.isArray(over)) return deepCopy(over);
    if (over && typeof over === 'object') {
      var out = {};
      var keys = Object.keys(base || {}).concat(Object.keys(over));
      keys.forEach(function (k) {
        if (out.hasOwnProperty(k)) return;
        if (over[k] === undefined) { out[k] = deepCopy(base[k]); }
        else if (base && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && typeof over[k] === 'object' && !Array.isArray(over[k])) out[k] = deepMerge(base[k], over[k]);
        else out[k] = deepCopy(over[k]);
      });
      return out;
    }
    return over === undefined ? deepCopy(base) : over;
  }
  window.deepMerge = deepMerge;

  // ---------- state ----------
  window.S = deepCopy(window.DEFAULT_STORE);
  window.SERVER_OK = false; // true once /api/settings reachable

  var CART_KEY = 'st_cart', CACHE_KEY = 'st_published_cache', DRAFT_KEY = 'st_admin_draft';
  window.ST_KEYS = { CART: CART_KEY, CACHE: CACHE_KEY, DRAFT: DRAFT_KEY };

  // products added by file (js/extra-products.js): append any shoe whose slug
  // the store doesn't have yet — published/admin data always wins for same slug
  function mergeExtras() {
    (window.EXTRA_PRODUCTS || []).forEach(function (p) {
      if (!p || !p.slug) return;
      if (!S.products.some(function (x) { return x.slug === p.slug; })) S.products.push(deepCopy(p));
    });
  }
  window.mergeExtras = mergeExtras;
  mergeExtras();

  function fixImgUrls(o) {
    if (!o || typeof o !== 'object') return o;
    if (Array.isArray(o)) {
      for (var i = 0; i < o.length; i++) {
        if (typeof o[i] === 'string') o[i] = o[i].replace(/^https?:\/\/(?:www\.)?(?:nordden\.store|aurren\.store)\/images\//i, '/images/');
        else if (o[i] && typeof o[i] === 'object') fixImgUrls(o[i]);
      }
      return o;
    }
    Object.keys(o).forEach(function (k) {
      if (typeof o[k] === 'string') o[k] = o[k].replace(/^https?:\/\/(?:www\.)?(?:nordden\.store|aurren\.store)\/images\//i, '/images/');
      else if (o[k] && typeof o[k] === 'object') fixImgUrls(o[k]);
    });
    return o;
  }
  function loadCache() {
    try { var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (c) { window.S = deepMerge(window.DEFAULT_STORE, c); mergeExtras(); fixImgUrls(window.S); } } catch (e) {}
  }
  window.applyServerSettings = function (data) {
    if (data && data.config) {
      window.S = deepMerge(window.DEFAULT_STORE, data);
      mergeExtras();
      fixImgUrls(window.S);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (e) {}
    }
  };

  // ---------- pixels / tracking ----------
  var pixelsDone = { meta: '', ga: '', gads: '' };
  window.injectPixels = function () {
    var px = (S.config && S.config.pixels) || {};
    // Meta Pixel
    if (px.meta && pixelsDone.meta !== px.meta) {
      pixelsDone.meta = px.meta;
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', px.meta);
      window.fbq('track', 'PageView');
    }
    // gtag (GA4 and/or Google Ads)
    var gid = px.ga || px.gads;
    if (gid && pixelsDone.ga !== gid) {
      pixelsDone.ga = gid;
      var sc = document.createElement('script');
      sc.async = true; sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gid);
      document.head.appendChild(sc);
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      if (px.ga) window.gtag('config', px.ga);
      if (px.gads) window.gtag('config', px.gads);
    }
  };
  window.track = function (ev, data) {
    data = data || {};
    try {
      if (window.fbq) {
        var fbMap = { view_item: 'ViewContent', add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout', purchase: 'Purchase', page_view: 'PageView' };
        var fbEv = fbMap[ev] || ev;
        var fbData = { value: data.value, currency: 'INR', content_name: data.name, content_ids: data.ids, content_type: 'product' };
        if (ev === 'purchase') { if (data.contents && data.contents.length) fbData.contents = data.contents; if (data.num_items) fbData.num_items = data.num_items; }
        if (ev === 'page_view') window.fbq('track', 'PageView'); else window.fbq('track', fbEv, fbData);
      }
      if (window.gtag) {
        if (ev === 'page_view') { window.gtag('event', 'page_view'); }
        else {
          window.gtag('event', ev, { value: data.value, currency: 'INR', transaction_id: data.oid, items: (data.items || []) });
          if (ev === 'purchase' && S.config.pixels.gads && S.config.pixels.gadsLabel) {
            window.gtag('event', 'conversion', { send_to: S.config.pixels.gads + '/' + S.config.pixels.gadsLabel, value: data.value, currency: 'INR', transaction_id: data.oid });
          }
        }
      }
    } catch (e) {}
  };

  // ---------- cart ----------
  window.Cart = {
    get: function () { try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch (e) { return []; } },
    save: function (c) { localStorage.setItem(CART_KEY, JSON.stringify(c)); UI.cartBadge(); },
    add: function (pid, size, qty) {
      var c = Cart.get();
      var f = c.find(function (i) { return i.pid === pid && i.size === size; });
      if (f) f.qty += (qty || 1); else c.push({ pid: pid, size: size, qty: qty || 1 });
      Cart.save(c);
      var p = findProduct(pid);
      if (p) track('add_to_cart', { value: p.price * (qty || 1), name: p.name, ids: [p.slug], items: [{ item_id: p.slug, item_name: p.name, price: p.price, quantity: qty || 1 }] });
      UI.renderCart(); UI.cart(true);
      toast('Added to cart');
    },
    setQty: function (idx, q) { var c = Cart.get(); if (!c[idx]) return; c[idx].qty = Math.max(1, q); Cart.save(c); UI.renderCart(); },
    remove: function (idx) { var c = Cart.get(); c.splice(idx, 1); Cart.save(c); UI.renderCart(); },
    clear: function () { Cart.save([]); UI.renderCart(); },
    items: function () {
      return Cart.get().map(function (i) { var p = findProduct(i.pid); return p ? { p: p, size: i.size, qty: i.qty } : null; }).filter(Boolean);
    },
    subtotal: function () { return Cart.items().reduce(function (s, i) { return s + i.p.price * i.qty; }, 0); },
    count: function () { return Cart.get().reduce(function (s, i) { return s + i.qty; }, 0); }
  };

  function findProduct(idOrSlug) {
    return S.products.find(function (p) { return p.id === idOrSlug || p.slug === idOrSlug; });
  }
  window.findProduct = findProduct;
  function catName(slug) { var c = S.categories.find(function (x) { return x.slug === slug; }); return c ? c.name : slug; }

  function shippingFor(sub, pm) {
    var cfg = S.config;
    var ship = Number(cfg.shippingFee) || 0;
    if (cfg.freeAbove && sub >= Number(cfg.freeAbove)) ship = 0;
    var cod = pm === 'cod' ? (Number(cfg.codFee) || 0) : 0;
    return { ship: ship, cod: cod };
  }
  window.shippingFor = shippingFor;

  // ---------- toast ----------
  var toastT;
  window.toast = function (msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2400);
  };

  // ---------- reveal on scroll ----------
  var revObs = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); revObs.unobserve(e.target); } });
  }, { threshold: 0.12 }) : null;
  function observeReveals() {
    $$('.rv:not(.in)').forEach(function (el) { if (revObs) revObs.observe(el); else el.classList.add('in'); });
  }

  // ---------- UI chrome ----------
  var heroTimer = null;
  window.UI = {
    menu: function (open) { $('#mmenu').classList.toggle('open', !!open); },
    cart: function (open) { $('#cartDrawer').classList.toggle('open', !!open); if (open) UI.renderCart(); },
    cartBadge: function () {
      var n = Cart.count(), el = $('#cartN');
      if (!el) return;
      el.textContent = n; el.classList.toggle('hide', n === 0);
    },
    renderChrome: function () {
      var cfg = S.config;
      document.title = cfg.name + ' — ' + (cfg.tagline || 'Online Store');
      document.documentElement.style.setProperty('--accent', cfg.accent || '#111');
      document.documentElement.style.setProperty('--hl', cfg.highlight || '#d8ff3e');
      $('#annc').textContent = cfg.announcement || '';
      $('#annc').style.display = cfg.announcement ? '' : 'none';
      $('#loaderLogo').textContent = cfg.name;
      var logo = $('#logoEl');
      logo.innerHTML = cfg.logo ? '<img src="' + esc(cfg.logo) + '" alt="' + esc(cfg.name) + '">' : esc(cfg.name);
      // favicon from first letter
      if (!cfg.logo) {
        $('#favicon').href = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="' + (cfg.accent || '#111') + '"/><text x="32" y="45" font-family="Arial" font-size="36" font-weight="bold" fill="' + (cfg.highlight || '#d8ff3e') + '" text-anchor="middle">' + esc((cfg.name || 'S')[0]) + '</text></svg>');
      }
      var navHtml = '<a href="/collection/all">All</a>' + S.categories.map(function (c) { return '<a href="/collection/' + esc(c.slug) + '">' + esc(c.name) + '</a>'; }).join('');
      $('#mainNav').innerHTML = navHtml;
      $('#mmenuLinks').innerHTML =
        '<div style="display:flex;justify-content:flex-end"><button class="icbtn" onclick="UI.menu(false)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="width:22px;height:22px"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<a href="/collection/all" onclick="UI.menu(false)">All</a>' +
        S.categories.map(function (c) { return '<a href="/collection/' + esc(c.slug) + '" onclick="UI.menu(false)">' + esc(c.name) + '</a>'; }).join('') +
        '<div class="small-links">' + ['about|About Us', 'shipping|Shipping', 'returns|Returns', 'contact|Contact'].map(function (x) { var a = x.split('|'); return '<a href="/page/' + a[0] + '" onclick="UI.menu(false)">' + a[1] + '</a>'; }).join('') + '</div>';
      // footer
      $('#footer').innerHTML =
        '<div class="wrap"><div class="ftr-big">' + esc(cfg.name) + '</div>' +
        '<div class="ftr-grid">' +
        '<div><h4>' + esc(cfg.name) + '</h4><p class="tag">' + esc(cfg.tagline || '') + '</p>' +
        (cfg.instagram ? '<a href="' + esc(cfg.instagram) + '" target="_blank" rel="noopener" style="margin-top:12px">Instagram ↗</a>' : '') +
        (cfg.whatsapp ? '<a href="https://wa.me/' + esc(String(cfg.whatsapp).replace(/\D/g, '')) + '" target="_blank" rel="noopener">WhatsApp ↗</a>' : '') + '</div>' +
        '<div><h4>Shop</h4>' + S.categories.map(function (c) { return '<a href="/collection/' + esc(c.slug) + '">' + esc(c.name) + '</a>'; }).join('') + '</div>' +
        '<div><h4>Help</h4><a href="/page/shipping">Shipping</a><a href="/page/returns">Returns</a><a href="/page/care">Sneaker Care</a><a href="/page/contact">Contact</a>' +
        (S.customPages || []).map(function (c) { return '<a href="/page/' + esc(c.slug) + '">' + esc(c.title) + '</a>'; }).join('') + '</div>' +
        '<div><h4>Company</h4><a href="/page/about">About</a>' + (cfg.email ? '<a href="mailto:' + esc(cfg.email) + '">' + esc(cfg.email) + '</a>' : '') + '</div>' +
        '</div><div class="ftr-bot"><span>© ' + new Date().getFullYear() + ' ' + esc(cfg.name) + '. All rights reserved.</span><span>Secure payments • Made in India</span></div></div>';
    },
    renderCart: function () {
      var items = Cart.items();
      var box = $('#cartItems'), foot = $('#cartFoot');
      if (!items.length) {
        box.innerHTML = '<div class="empty"><div class="big">Your cart is empty</div><p>Good shoes take you good places.</p><br><a class="btn sm" href="/" onclick="UI.cart(false)">Start shopping</a></div>';
        foot.innerHTML = ''; return;
      }
      box.innerHTML = items.map(function (i, idx) {
        return '<div class="ci"><img src="' + esc(i.p.images[0] || '') + '" alt="">' +
          '<div class="inf"><div class="nm">' + esc(i.p.name) + '</div>' + (i.size ? '<div class="sz">Size: ' + esc(i.size) + '</div>' : '') +
          '<div class="qty"><button onclick="Cart.setQty(' + idx + ',' + (i.qty - 1) + ')">−</button><span>' + i.qty + '</span><button onclick="Cart.setQty(' + idx + ',' + (i.qty + 1) + ')">+</button></div></div>' +
          '<div class="pr"><b>' + money(i.p.price * i.qty) + '</b><button class="rm" onclick="Cart.remove(' + idx + ')">Remove</button></div></div>';
      }).join('');
      var sub = Cart.subtotal(), sh = shippingFor(sub, 'online');
      foot.innerHTML =
        '<div class="dr-row"><span>Subtotal</span><span>' + money(sub) + '</span></div>' +
        '<div class="dr-row"><span>Shipping</span><span>' + (sh.ship ? money(sh.ship) : 'FREE') + '</span></div>' +
        '<div class="dr-row tot"><span>Total</span><span>' + money(sub + sh.ship) + '</span></div>' +
        '<a class="btn" style="width:100%" href="/checkout" onclick="UI.cart(false)">Checkout →</a>';
    }
  };

  // ---------- building blocks ----------
  // per-card animated band (Nordden-style): a scrolling strip of brand icons,
  // tinted with each product's own accent / secondary colors.
  function bandIcon(brand) {
    if (brand === 'Comet') return '<path d="M0 -9 L2.4 -2.4 L9 0 L2.4 2.4 L0 9 L-2.4 2.4 L-9 0 L-2.4 -2.4 Z"/>';
    if (brand === 'Nike') return '<path d="M-9 4 Q-3 2 9 -6 Q-1 6 -9 6 Z"/>';
    if (brand === 'New Balance') return '<path d="M-9 6 L-3 -4 L1 2 L5 -6 L9 6"/>';
    if (brand === 'Adidas') return '<path d="M-9 7 L-3 -6 M-1 7 L5 -6 M3 7 L9 -6"/>';
    return '<circle cx="0" cy="0" r="7"/>';
  }
  function cardBand(p) {
    var ico = '<svg viewBox="-12 -12 24 24">' + bandIcon(p.brand) + '</svg>';
    return '<div class="pband" aria-hidden="true">' + ico + ico + ico + ico + '</div>';
  }
  function productCard(p, i) {
    var off = p.mrp && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    var img2 = p.images[1];
    var styleVars = ' style="--pacc:' + esc(p.accent || '#111') + ';--psec:' + esc(p.secondary || '#444') + '"';
    var edAttr = (p.brand === 'Comet') ? ' data-edition="' + esc(p.id) + '"' : '';
    return '<a class="pcard nd rv' + (i < 4 ? ' d' + (i % 4) : '') + '" href="/' + esc(p.slug) + '"' + styleVars + edAttr + '>' +
      '<div class="imgbox">' + ((p.mrp && p.mrp > p.price) ? '<span class="pbadge">SALE</span>' : (p.badge ? '<span class="pbadge">' + esc(p.badge) + '</span>' : '')) +
      '<img class="img1' + (img2 ? ' hasalt' : '') + '" src="' + esc(p.images[0] || '') + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' +
      (img2 ? '<img class="img2" src="' + esc(img2) + '" alt="" loading="lazy" decoding="async">' : '') +
      '<span class="quick">View Product</span></div>' +
      '<div class="pmeta"><div class="pname">' + esc(p.name) + '</div>' +
      '<div class="prow"><span class="pprice">' + money(p.price) + '</span>' +
      (p.mrp && p.mrp > p.price ? '<span class="pmrp">' + money(p.mrp) + '</span><span class="poff">-' + off + '%</span>' : '') +
      '</div></div><span class="addcart">Add to Cart</span></a>';
  }
  window.productCard = productCard;

  function sectionProducts(sec) {
    var list = [];
    if (sec.src === 'featured') list = S.products.filter(function (p) { return p.featured; });
    else if (sec.src === 'cat') list = S.products.filter(function (p) { return p.cat === sec.cat; });
    else if (sec.src === 'manual') list = (sec.ids || []).map(findProduct).filter(Boolean);
    else list = S.products.slice();
    if (sec.limit) list = list.slice(0, sec.limit);
    return list;
  }

  function starRow(n) { var s = ''; for (var i = 0; i < 5; i++) s += i < n ? '★' : '☆'; return s; }

  // reviews for a product: its own if any, else a deterministic set from a generic pool
  var GENERIC_REVIEWS = [
    { name: 'Aarav M.', rating: 5, text: 'Insane quality for the price. Fit is spot on and super comfy all day.' },
    { name: 'Priya S.', rating: 5, text: 'Looks even better in person. Got compliments on day one.' },
    { name: 'Rahul K.', rating: 4, text: 'Great build and finish. Delivery was quick too. Happy with it.' },
    { name: 'Sneha T.', rating: 5, text: 'True to size and premium feel. Easily my favourite pair now.' },
    { name: 'Vikram D.', rating: 5, text: 'Switched from the big brands for good. Fantastic value.' },
    { name: 'Ananya R.', rating: 5, text: 'Packaging was premium and the shoe is stunning. Worth every rupee.' },
    { name: 'Kabir N.', rating: 4, text: 'Comfortable right out of the box, no break-in needed. Recommend.' },
    { name: 'Zoya F.', rating: 5, text: 'Obsessed with these. Quality is top-notch and they go with everything.' },
    { name: 'Dev P.', rating: 5, text: 'Exactly as pictured. Clean look, solid grip, zero complaints.' },
    { name: 'Meera J.', rating: 5, text: 'Light, comfy and looks expensive. Ordering another colour soon.' },
    { name: 'Arjun S.', rating: 4, text: 'Good cushioning for long days on feet. Sizing was accurate.' },
    { name: 'Nisha V.', rating: 5, text: 'Fast shipping and the shoe feels so premium. Love it.' }
  ];
  var RV_FIRST = ['Aarav', 'Priya', 'Rahul', 'Sneha', 'Vikram', 'Ananya', 'Kabir', 'Zoya', 'Dev', 'Meera', 'Arjun', 'Nisha', 'Rohan', 'Isha', 'Karan', 'Tanvi', 'Aditya', 'Diya', 'Siddharth', 'Pooja', 'Manav', 'Ritu', 'Yash', 'Sakshi', 'Harsh', 'Neha', 'Varun', 'Simran', 'Aryan', 'Kavya', 'Nikhil', 'Anjali', 'Raj', 'Shreya', 'Aman', 'Divya', 'Farhan', 'Ira', 'Gaurav', 'Mitali', 'Omkar', 'Riya', 'Parth', 'Tara', 'Dhruv', 'Lakshmi', 'Imran', 'Sana', 'Vivek', 'Juhi'];
  var RV_LAST = ['M.', 'S.', 'K.', 'T.', 'D.', 'R.', 'N.', 'F.', 'P.', 'J.', 'V.', 'B.', 'C.', 'G.', 'H.', 'L.', 'A.', 'W.'];
  function reviewsFor(p) {
    var own = S.reviews.filter(function (r) { return r.product === p.slug; });
    var h = 0, sl = p.slug || p.id || '';
    for (var i = 0; i < sl.length; i++) h = (h * 31 + sl.charCodeAt(i)) >>> 0;
    var total = Math.max(own.length, 100 + (h % 21)); // a different count per product, 100–120
    if (own.length >= total) return own;
    var out = own.slice(); // keep any real reviews first, then top up to this product's count
    for (var k = 0; out.length < total; k++) {
      var seed = (h + k * 0x9e3779b1) >>> 0;
      var name = RV_FIRST[(seed >>> 3) % RV_FIRST.length] + ' ' + RV_LAST[(seed >>> 9) % RV_LAST.length];
      var text = GENERIC_REVIEWS[(seed >>> 13) % GENERIC_REVIEWS.length].text;
      var rating = ((seed >>> 6) % 6 === 0) ? 4 : 5; // ~1 in 6 are 4-star, rest 5
      out.push({ name: name, rating: rating, text: text });
    }
    return out;
  }
  window.reviewsFor = reviewsFor;

  // ---------- views ----------
  function viewHome() {
    var html = '';
    (S.home || []).forEach(function (sec) {
      if (!sec.on) return;
      if (sec.type === 'hero' && S.banners.length) {
        html += '<section class="hero" id="heroSec">' + S.banners.map(function (b, i) {
          return '<div class="hero-slide' + (i === 0 ? ' on' : '') + '" data-i="' + i + '"><img class="bimg-d" src="' + esc(b.img) + '" alt="">' +
            (b.imgMobile ? '<img class="bimg-m" src="' + esc(b.imgMobile) + '" alt="">' : '') +
            ((b.kicker || b.title || b.sub || b.cta) ? '<div class="hero-cnt">' +
            (b.kicker ? '<div class="kicker h-up d1">' + esc(b.kicker) + '</div>' : '') +
            (b.title ? '<h1 class="hero-title h-up d2">' + esc(b.title) + '</h1>' : '') +
            (b.sub ? '<p class="hero-sub h-up d3">' + esc(b.sub) + '</p>' : '') +
            (b.cta ? '<div class="h-up d3"><a class="btn hl" href="' + esc(fixLink(b.link)) + '">' + esc(b.cta) + '</a></div>' : '') +
            '</div>' : (b.link ? '<a class="cover-link" href="' + esc(b.link) + '" aria-label="Shop now"></a>' : '')) +
            '</div>';
        }).join('') +
          (S.banners.length > 1 ? '<div class="hero-dots">' + S.banners.map(function (b, i) { return '<button data-i="' + i + '"' + (i === 0 ? ' class="on"' : '') + ' aria-label="Slide ' + (i + 1) + '"></button>'; }).join('') + '</div>' : '') +
          '</section>';
      }
      if (sec.type === 'marquee') {
        var txt = sec.text || S.config.marquee || '';
        if (txt) {
          var span = '<span>' + esc(txt) + '</span>';
          html += '<div class="marq"><div class="marq-in">' + span + span + '</div></div>';
        }
      }
      if (sec.type === 'cats') {
        html += '<section class="sec"><div class="wrap">' + secHead(sec) +
          '<div class="cgrid">' + S.categories.map(function (c, i) {
            return '<a class="ctile rv d' + (i % 4) + '" href="/collection/' + esc(c.slug) + '"><img src="' + esc(c.img) + '" alt="' + esc(c.name) + '" loading="lazy"><span class="nm">' + esc(c.name) + ' <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></a>';
          }).join('') + '</div></div></section>';
      }
      if (sec.type === 'grid') {
        var list = sectionProducts(sec);
        if (list.length) {
          html += '<section class="sec" style="padding-top:0"><div class="wrap">' + secHead(sec) +
            '<div class="pgrid">' + list.map(productCard).join('') + '</div></div></section>';
        }
      }
      if (sec.type === 'banner') {
        html += '<section class="sec" style="padding-top:0"><div class="wrap"><div class="bigban rv">' +
          '<img class="bg" src="' + esc(sec.img) + '" alt="" loading="lazy">' +
          ((sec.kicker || sec.title || sec.text || sec.cta) ? '<div class="cnt">' +
          (sec.kicker ? '<div class="kicker">' + esc(sec.kicker) + '</div>' : '') +
          (sec.title ? '<div class="t">' + esc(sec.title) + '</div>' : '') +
          (sec.text ? '<p class="x">' + esc(sec.text) + '</p>' : '') +
          (sec.cta ? '<a class="btn lite" href="' + esc(fixLink(sec.link)) + '">' + esc(sec.cta) + '</a>' : '') +
          '</div>' : (sec.link ? '<a class="cover-link" href="' + esc(sec.link) + '" aria-label="Open"></a>' : '')) +
          '</div></div></section>';
      }
      if (sec.type === 'perks') {
        var perks = [
          ['M5 12l4 4L19 6', 'Free Shipping', 'On all prepaid orders, pan-India'],
          ['M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M12 7v5l3 3', '7-Day Returns', 'Easy returns & size exchanges'],
          ['M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z', '10,000+ Reviews', 'Rated 4.8/5 by real customers'],
          ['M4 7h16v10H4zM4 11h16', 'COD Available', 'Pay when it reaches your door']
        ];
        html += '<section class="sec" style="padding-top:0"><div class="wrap"><div class="perks">' + perks.map(function (pk, i) {
          return '<div class="perk rv d' + i + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + pk[0] + '"/></svg><b>' + pk[1] + '</b><span>' + pk[2] + '</span></div>';
        }).join('') + '</div></div></section>';
      }
      if (sec.type === 'reviews') {
        var rvs = S.reviews.slice(0, 6);
        if (rvs.length) {
          html += '<section class="sec" style="padding-top:0"><div class="wrap">' + secHead(sec) +
            '<div class="rvgrid">' + rvs.map(function (r, i) {
              var p = r.product ? findProduct(r.product) : null;
              return '<div class="rvcard rv d' + (i % 3) + '"><div class="stars">' + starRow(r.rating) + '</div><p class="rvtext">“' + esc(r.text) + '”</p><div class="rvby">' + esc(r.name) + (p ? ' • ' + esc(p.name) : '') + '</div></div>';
            }).join('') + '</div></div></section>';
        }
      }
      if (sec.type === 'reels') {
        var rl = sec.videos || [];
        if (rl.length) {
          html += '<section class="sec reels-sec" style="padding-top:0"><div class="wrap">' + secHead(sec) +
            '<div class="reels-wrap">' +
            '<button class="reel-nav prev off" type="button" data-reeldir="-1" aria-label="Previous"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
            '<div class="reels-row" id="reelsRow">' + rl.map(function (v, i) {
              var inner = '<video class="reel-vid" src="' + esc(v.src) + '" muted loop playsinline preload="none"' + (v.poster ? ' poster="' + esc(v.poster) + '"' : '') + '></video>' +
                '<span class="reel-brand">STRIDE</span>' +
                (v.views ? '<span class="reel-views"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>' + esc(v.views) + '</span>' : '') +
                '<span class="reel-shop">Shop this <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>';
              return '<a class="reel-card rv d' + (i % 4) + '" href="/collection/comet">' + inner + '</a>';
            }).join('') + '</div>' +
            '<button class="reel-nav next" type="button" data-reeldir="1" aria-label="Next"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>' +
            '</div></div></section>';
        }
      }
    });
    return html || '<div class="page"><h1 class="disp">Welcome</h1><p class="bd">Add sections to your homepage from the Admin panel.</p></div>';
  }
  function secHead(sec) {
    return '<div class="sec-head rv"><div><h2 class="sec-title">' + esc(sec.title || '') + '</h2>' + (sec.sub ? '<p class="sec-sub">' + esc(sec.sub) + '</p>' : '') + '</div></div>';
  }

  function viewCategory(slug) {
    var cat = S.categories.find(function (c) { return c.slug === slug; });
    var list = slug === 'all' ? S.products : S.products.filter(function (p) { return p.cat === slug; });
    return '<div class="wrap"><div class="cat-hero"><div class="kicker rv">COLLECTION</div><h1 class="disp sec-title rv d1" style="font-size:clamp(38px,8vw,84px)">' + esc(cat ? cat.name : 'All Products') + '</h1>' +
      '<div class="chips rv d2"><a class="chip' + (slug === 'all' ? ' on' : '') + '" href="/collection/all">All</a>' +
      S.categories.map(function (c) { return '<a class="chip' + (c.slug === slug ? ' on' : '') + '" href="/collection/' + esc(c.slug) + '">' + esc(c.name) + '</a>'; }).join('') +
      '</div></div>' +
      (list.length ? '<div class="pgrid" style="padding-bottom:90px">' + list.map(productCard).join('') + '</div>'
        : '<div class="empty" style="padding:80px 0"><div class="big">Nothing here yet</div><p>Check back soon — new drops are coming.</p></div>') +
      '</div>';
  }

  function viewProduct(slug) {
    var p = findProduct(slug);
    if (!p) return view404();
    var t = p.theme || {};
    var dark = !!t.dark;
    var acc = t.accent || (dark ? (S.config.highlight || '#d8ff3e') : (S.config.accent || '#111'));
    var accFg = dark && !t.accentFg ? '#111' : (t.accentFg || '#fff');
    var off = p.mrp && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    var rvs = reviewsFor(p);
    var related = S.products.filter(function (x) { return x.cat === p.cat && x.id !== p.id; }).slice(0, 4);
    var oos = [];        // every product is unlimited stock — no size ever out of stock
    var soldOut = false; // ...and never show Sold Out
    // Auto-select the size most people in India buy (UK 8 avg men's), so Add to Cart is one tap.
    var defSize = '';
    var sizePref = ['UK 8', 'UK 9', 'UK 7', 'UK 10', 'UK 6', 'UK 11'];
    for (var _dp = 0; _dp < sizePref.length && !defSize; _dp++) {
      if (p.sizes.indexOf(sizePref[_dp]) >= 0 && oos.indexOf(sizePref[_dp]) < 0) defSize = sizePref[_dp];
    }
    if (!defSize) for (var _mi = Math.floor(p.sizes.length / 2); _mi < p.sizes.length; _mi++) {
      if (oos.indexOf(p.sizes[_mi]) < 0) { defSize = p.sizes[_mi]; break; }
    }
    setTimeout(function () { track('view_item', { value: p.price, name: p.name, ids: [p.slug], items: [{ item_id: p.slug, item_name: p.name, price: p.price }] }); }, 50);

    // COLOR row: this product + its collab siblings (same collabGroup), like Comet's edition switcher
    var sibs = p.collabGroup ? S.products.filter(function (x) { return x.collabGroup === p.collabGroup; }) : [p];
    var colorRow = sibs.map(function (x) {
      var inner;
      if (x.colorIcon && /^(https?:|data:|\/)/.test(x.colorIcon)) inner = '<img src="' + esc(x.colorIcon) + '" alt="">';
      else if (x.colorIcon) inner = '<span class="em">' + esc(x.colorIcon) + '</span>';
      else inner = '<img src="' + esc(x.images[0] || '') + '" alt="">';
      return '<a class="csw' + (x.id === p.id ? ' on' : '') + '" href="/' + esc(x.slug) + '" title="' + esc(x.name) + '">' + inner + '</a>';
    }).join('');

    // gallery: SLIDER — one big image with prev/next + thumbnail filmstrip (Nordden-style),
    // and the Comet/Vault editions trail their themed sparkle motif over the stage.
    var edAttr = (p.brand === 'Comet') ? ' data-edition="' + esc(p.id) + '"' : '';
    var multi = p.images.length > 1;
    var gal = '<div class="cpd-stage"' + edAttr + ' data-cur="0"' + (t.galleryBg ? ' style="background:' + esc(t.galleryBg) + '"' : '') + '>' +
      (t.tag ? '<div class="cpd-tag"' + (t.tagBg ? ' style="background:' + esc(t.tagBg) + ';color:' + esc(t.tagFg || '#111') + '"' : '') + '>' + esc(t.tag) + '</div>' : '') +
      (t.watermark ? '<div class="cpd-wm" style="color:' + esc(acc) + '">' + esc(t.watermark) + '</div>' : '') +
      (multi ? '<button class="cpd-nav prev" type="button" aria-label="Previous image" onclick="PD.slide(-1)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></button>' : '') +
      p.images.map(function (im, i) {
        return '<img class="cpd-slide' + (i === 0 ? ' on' : '') + '" data-i="' + i + '" src="' + esc(im) + '" alt="' + esc(p.name) + '" loading="' + (i ? 'lazy' : 'eager') + '">';
      }).join('') +
      (multi ? '<button class="cpd-nav next" type="button" aria-label="Next image" onclick="PD.slide(1)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button><div class="cpd-pos"><span id="cpdPos">1</span> / ' + p.images.length + '</div>' : '') +
      '</div>' +
      (multi ? '<div class="cpd-film">' + p.images.map(function (im, i) {
        return '<button type="button" class="' + (i === 0 ? 'on' : '') + '" onclick="PD.goto(' + i + ')"><img src="' + esc(im) + '" alt="" loading="lazy"></button>';
      }).join('') + '</div>' : '');

    var perkLines = (p.perks && p.perks.length ? p.perks : [
      (shippingFor(p.price, 'online').ship ? 'Fast delivery in 5–7 days' : 'Free shipping • Delivery in 5–7 days'),
      'Easy 7-day returns & size exchanges',
      S.config.codEnabled ? 'COD available' : 'Secure prepaid checkout'
    ]);
    var tick = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5L20 6"/></svg>';

    var specsHtml = (p.specs && p.specs.length ? '<div class="cspecs">' + p.specs.map(function (s) { return '<div><b>' + esc(s.k) + ':</b> ' + esc(s.v) + '</div>'; }).join('') + '</div>' : '');

    var coll = p.collection || null;
    var pageStyle = (t.bg ? 'background:' + esc(t.bg) + ';' : '') + '--cacc:' + esc(acc) + ';--caccfg:' + esc(accFg);

    return '<div class="cpd' + (dark ? ' dark' : '') + '" style="' + pageStyle + '">' +
      (coll && coll.text ? '<div class="ccoll" style="background:' + esc(coll.bg || acc) + ';color:' + esc(coll.fg || accFg) + '"><div class="t">' + esc(coll.text) + '</div>' + (coll.linkText ? '<a href="' + esc(fixLink(coll.link)) + '">' + esc(coll.linkText) + '</a>' : '') + '</div>' : '') +
      '<div class="cpd-grid">' +
      '<div class="cpd-gal">' + gal + '</div>' +
      '<div class="cpd-side"><div class="cpd-info pd-info" data-pid="' + esc(p.id) + '">' +
      (p.limitedNote ? '<div class="climited">' + esc(p.limitedNote) + '</div>' : '') +
      '<div class="ctitlerow"><h1 class="cname">' + esc(p.name) + '</h1>' +
      '<div class="cpricebox"><div class="cpricerow"><span class="cprice">' + money(p.price) + '</span>' +
      (off ? '<span class="cmrp">' + money(p.mrp) + '</span><span class="coff">' + off + '% OFF</span>' : '') + '</div>' +
      '<div class="ctax">inclusive of taxes</div></div></div>' +
      '<hr class="cdivider">' +
      '<div class="pd-buybar">' +
      '<div class="clbl">Select Size</div>' +
      '<div id="sizeRow" class="sizes">' +
      p.sizes.map(function (s) {
        var dead = soldOut || oos.indexOf(s) >= 0;
        var sel = (!dead && s === defSize) ? ' on' : '';
        return '<button type="button" class="size' + (dead ? ' oos' : '') + sel + '" data-size="' + esc(s) + '"' + (dead ? '' : ' onclick="PD.size(this)"') + '>' + esc(s) + '</button>';
      }).join('') +
      '</div>' +
      '<div class="pd-buyrow">' +
      '<div class="pd-qty"><button type="button" class="qd" onclick="PD.qty(-1)" aria-label="Decrease quantity">&#8722;</button><span id="qtyVal">1</span><button type="button" class="qd" onclick="PD.qty(1)" aria-label="Increase quantity">+</button></div>' +
      (soldOut ? '<button class="cbtn sold">Sold Out</button>'
        : '<button class="cbtn" id="addBtn" onclick="PD.add(false)">Add to Cart</button>') +
      '</div>' +
      (soldOut ? '' : '<button class="cbtn ghostc cbtn-buy" id="buyBtn" onclick="PD.add(true)">Buy It Now</button>') +
      '</div>' +
      '<div class="cperks">' + perkLines.map(function (l) { return '<div>' + tick + esc(l) + '</div>'; }).join('') + '</div>' +
      '<div class="acc">' +
      accItem('Product Details', p.desc + (p.bullets && p.bullets.length ? '\n\n• ' + p.bullets.join('\n• ') : '')) +
      (specsHtml ? '<div class="acc-item"><button class="acc-h" onclick="PD.acc(this)">Specifications<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button><div class="acc-b"><div class="acc-b-in">' + specsHtml + '</div></div></div>' : '') +
      accItem('Shipping & Returns', (S.pages.shipping || '') + '\n\n' + (S.pages.returns || '')) +
      '</div>' +
      '</div></div></div>' +
      // this product's own unique sections (DETAILS IN PLAY / HOW TO STYLE / SHOE DETAILS ...)
      pageSections(p, dark, acc) +
      // FAQ strip (like Comet's bottom accordions)
      '<div class="wrap cfaq">' +
      faqItem('How do I take care of my sneakers?', S.pages.care || 'Wipe with a soft damp cloth. Air dry away from direct sunlight.') +
      faqItem('What is the Return and Exchange policy?', S.pages.returns || '') +
      (specsHtml ? faqItem('What are the product specifications?', null, specsHtml) : '') +
      '</div>' +
      (rvs.length && !(p.sections || []).some(function (x) { return x.type === 'ratings' && x.on !== false; }) ? '<section class="sec wrap" style="padding-top:30px"><div class="sec-head rv"><h2 class="sec-title" style="font-size:clamp(24px,4vw,40px)">Reviews (' + rvs.length + ')</h2></div><div class="rvgrid">' +
        rvs.map(function (r, i) { return '<div class="rvcard rv d' + (i % 3) + '"' + (dark ? ' style="background:rgba(255,255,255,.07)"' : '') + '><div class="stars">' + starRow(r.rating) + '</div><p class="rvtext">“' + esc(r.text) + '”</p><div class="rvby"' + (dark ? ' style="color:rgba(255,255,255,.6)"' : '') + '>' + esc(r.name) + '</div></div>'; }).join('') + '</div></section>' : '') +
      (related.length ? '<section class="sec wrap" style="padding-top:10px"><div class="sec-head rv"><h2 class="sec-title" style="font-size:clamp(24px,4vw,40px)">You may also like</h2></div><div class="pgrid" style="padding-bottom:50px">' + related.map(productCard).join('') + '</div></section>' : '') +
      // sticky quick add-to-cart bar (shows once the inline buy row scrolls out of view)
      '<div class="pd-sticky" id="pdSticky" aria-hidden="true">' +
      '<div class="pd-sticky-sizesel"><select id="stickySize" aria-label="Select size" onchange="PD.pickSize(this.value)"><option value="">Size</option>' +
      p.sizes.map(function (s) { return '<option value="' + esc(s) + '"' + (s === defSize ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
      '</select><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
      '<button type="button" class="cbtn" onclick="PD.add(false)">Add to Cart</button>' +
      '</div>' +
      '</div>';
  }
  // ---------- per-product unique sections (each page can look completely different) ----------
  function pageSections(p, dark, acc) {
    var out = '';
    (p.sections || []).forEach(function (s) {
      if (s.on === false) return;
      var bg = s.bg || '', fg = s.fg || '';
      var st = (bg ? 'background:' + esc(bg) + ';' : '') + (fg ? 'color:' + esc(fg) : '');
      if (s.type === 'cards') {
        // Exact Comet "DETAILS IN PLAY": cards with a back image FLIP in 3D on click,
        // and every flip cycles the section background through the colors list.
        var colors = (s.colors && s.colors.length ? s.colors : []);
        out += '<section class="ps-cards" style="' + st + '" data-colors="' + esc(colors.join(',')) + '" data-ci="0"><h2 class="ps-title rv">' + esc(s.title || '') + '</h2>' +
          (s.sub ? '<p class="ps-sub rv d1">' + esc(s.sub) + '</p>' : '') +
          '<div class="ps-cardrow">' + (s.items || []).map(function (it, i) {
            if (it.back) {
              return '<div class="ps-cardw rv d' + (i % 4) + '" onclick="PD.flip(this)"><div class="ps-card3d">' +
                '<div class="ps-cf"><img src="' + esc(it.img || '') + '" alt="" loading="lazy"></div>' +
                '<div class="ps-cf back"><img src="' + esc(it.back) + '" alt="" loading="lazy">' + (it.caption ? '<div class="cap">' + esc(it.caption) + '</div>' : '') + '</div>' +
                '</div></div>';
            }
            return '<div class="ps-card rv d' + (i % 4) + '"><img src="' + esc(it.img || '') + '" alt="" loading="lazy">' + (it.caption ? '<div class="cap">' + esc(it.caption) + '</div>' : '') + '</div>';
          }).join('') + '</div></section>';
      }
      if (s.type === 'peel') {
        // Exact Comet Orange "Slide through the bar to unpeel!": dots swap the photo stage by stage
        var pimgs = s.imgs || [];
        var knob = s.knob || '🍊';
        var segs = '';
        for (var pi = 0; pi < pimgs.length; pi++) {
          segs += '<button class="dot' + (pi === 0 ? ' onx' : '') + '" onclick="PD.peel(this,' + pi + ')" aria-label="Stage ' + (pi + 1) + '">' + (pi === 0 ? knob : '') + '</button>';
          if (pi < pimgs.length - 1) segs += '<div class="seg"><i></i></div>';
        }
        out += '<section class="ps-peel" style="' + st + (s.accent ? '--pacc:' + esc(s.accent) : '') + '" data-knob="' + esc(knob) + '">' +
          (s.title ? '<h2 class="ps-title rv">' + esc(s.title) + '</h2>' : '') +
          '<div class="stage rv">' + pimgs.map(function (im, j) { return '<img src="' + esc(im) + '" alt="" class="' + (j === 0 ? 'on' : '') + '" loading="lazy">'; }).join('') +
          (s.overlay !== '' ? '<div class="ovl">' + esc(s.overlay || 'Slide through the bar to unpeel! 👆') + '</div>' : '') + '</div>' +
          '<div class="bar">' + segs + '</div></section>';
      }
      if (s.type === 'video') {
        var vid = '';
        var m = String(s.url || '').match(/(?:youtube\.com\/.*[?&]v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{6,})/);
        if (m) vid = m[1];
        out += '<section class="ps-video" style="' + st + '">' +
          (s.title ? '<h2 class="ps-title rv"' + (s.accent ? ' style="color:' + esc(s.accent) + '"' : '') + '>' + esc(s.title) + '</h2>' : '') +
          '<div class="vwrap rv d1">' + (vid
            ? '<iframe src="https://www.youtube-nocookie.com/embed/' + esc(vid) + '" title="' + esc(s.title || 'Video') + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>'
            : '<div class="vph"><div class="tri">▶</div>Paste a YouTube link for this section in Admin</div>') +
          '</div></section>';
      }
      if (s.type === 'infoCards') {
        out += '<section class="ps-icards" style="' + st + '"><h2 class="ps-title rv">' + esc(s.title || '') + '</h2>' +
          (s.sub ? '<p class="ps-sub rv d1">' + esc(s.sub) + '</p>' : '') +
          '<div class="ps-icrow">' + (s.items || []).map(function (it, i) {
            return '<div class="ps-icard rv d' + (i % 5 % 3) + '"><img src="' + esc(it.img || '') + '" alt="" loading="lazy"><div class="tt">' + esc(it.title || '') + '</div><p>' + esc(it.text || '') + '</p></div>';
          }).join('') + '</div></section>';
      }
      if (s.type === 'press') {
        out += '<section class="ps-press" style="' + st + '"><h2 class="pt rv">' + esc(s.title || 'AS APPRECIATED ON') + '</h2>' +
          '<div class="row rv d1">' + (s.names || []).map(function (n) { return '<span class="lg">' + esc(n) + '</span>'; }).join('') + '</div></section>';
      }
      if (s.type === 'photoRow') {
        out += '<section class="ps-prow" style="' + st + '"><h2 class="ps-title rv">' + esc(s.title || '') + '</h2>' +
          (s.sub ? '<p class="ps-sub rv d1">' + esc(s.sub) + '</p>' : '') +
          '<div class="imgs">' + (s.imgs || []).map(function (im, i) { return '<div class="rv d' + (i % 3) + '" style="overflow:hidden"><img src="' + esc(im) + '" alt="" loading="lazy"></div>'; }).join('') + '</div></section>';
      }
      if (s.type === 'feature') {
        out += '<section class="ps-feature" style="' + st + '">' + (s.items || []).map(function (it, i) {
          return '<div class="ps-feat' + (i % 2 ? ' flip' : '') + '"><div class="im rv"><img src="' + esc(it.img || '') + '" alt="" loading="lazy"></div>' +
            '<div class="tx rv d1">' + (it.kicker ? '<div class="kick">' + esc(it.kicker) + '</div>' : '') +
            '<h3>' + esc(it.title || '') + '</h3><p>' + esc(it.text || '') + '</p></div></div>';
        }).join('') + '</section>';
      }
      if (s.type === 'details') {
        out += '<section class="ps-details gridpaper"' + (bg ? ' style="background-color:' + esc(bg) + '"' : '') + '><div class="in">' +
          '<div class="rv"><img src="' + esc(s.img || '') + '" alt="" loading="lazy"></div>' +
          '<div class="rv d1"><h2>' + esc(s.title || 'SHOE DETAILS') + '</h2><p>' + esc(s.text || '') + '</p></div></div></section>';
      }
      if (s.type === 'photoGrid') {
        out += '<section class="ps-pgrid gridpaper"><div class="in">' + (s.imgs || []).map(function (im, i) { return '<div class="rv d' + (i % 2) + '"><img src="' + esc(im) + '" alt="" loading="lazy"></div>'; }).join('') + '</div></section>';
      }
      if (s.type === 'darkBanner') {
        out += '<section class="ps-dban"><img src="' + esc(s.img || '') + '" alt=""><div class="cnt"><div class="t rv">' + esc(s.title || '') + '</div>' + (s.text ? '<p class="rv d1">' + esc(s.text) + '</p>' : '') + '</div></section>';
      }
      if (s.type === 'marqueeSec') {
        var span = '<span>' + esc(s.text || '') + '</span>';
        out += '<div class="ps-marq" style="' + (st || 'background:#111;color:#fff') + '"><div class="in">' + span + span + span + '</div></div>';
      }
      if (s.type === 'ratings') {
        out += ratingsBlock(p, s, dark);
      }
    });
    return out;
  }
  function ratingsBlock(p, s, dark) {
    var rvs = reviewsFor(p);
    if (!rvs.length) return '';
    var avg = rvs.reduce(function (a, r) { return a + Number(r.rating || 5); }, 0) / rvs.length;
    var counts = [0, 0, 0, 0, 0];
    rvs.forEach(function (r) { var n = Math.min(5, Math.max(1, Math.round(r.rating || 5))); counts[n - 1]++; });
    var bars = '';
    for (var n = 5; n >= 1; n--) {
      bars += '<div class="rt-bar"><span>' + n + ' ★</span><div class="tr"><div class="fl" style="width:' + Math.round(counts[n - 1] / rvs.length * 100) + '%"></div></div><span>' + counts[n - 1] + '</span></div>';
    }
    return '<section class="ps-ratings" data-rvslug="' + esc(p.slug) + '"><h2 class="rv">' + esc(s.title || 'Reviews') + '</h2><div class="rt-wrap">' +
      '<div class="rv"><div class="rt-score">' + avg.toFixed(1) + ' <span class="st">' + starRow(Math.round(avg)) + '</span></div>' +
      '<div class="rt-count"><span id="rvCountNum">' + rvs.length + '</span> review' + (rvs.length > 1 ? 's' : '') + '</div>' + bars +
      '<button class="btn rv-writebtn" type="button" onclick="RV.toggleForm()">Write a review</button>' +
      '<form id="rvForm" class="rv-form" onsubmit="return RV.submit(event)">' +
        '<div class="rv-fstars" id="rvStars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" class="rv-star on" data-n="' + n + '" onclick="RV.setStar(' + n + ')">★</button>'; }).join('') + '</div>' +
        '<input id="rvName" type="text" placeholder="Your name" maxlength="40" autocomplete="name">' +
        '<textarea id="rvText" placeholder="Share your experience with this pair…" maxlength="400" rows="3"></textarea>' +
        '<button class="btn" type="submit">Submit review</button>' +
      '</form>' +
      '</div>' +
      '<div><div id="rvList"></div><div id="rvPager" class="rv-pager"></div></div>' +
      '</div></section>';
  }
  function faqItem(q, body, html) {
    return '<div class="fq"><button onclick="PD.faq(this)"><span>' + esc(q) + '</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button><div class="bd"><div class="bd-in">' + (html || esc(body || '')) + '</div></div></div>';
  }
  function accItem(title, body) {
    return '<div class="acc-item"><button class="acc-h" onclick="PD.acc(this)">' + esc(title) + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button><div class="acc-b"><div class="acc-b-in">' + esc(body || '') + '</div></div></div>';
  }

  window.PD = {
    img: function (btn, i) {
      var p = findProduct($('.pd-info').dataset.pid);
      $('#pdMain').src = p.images[i];
      $$('.pd-thumbs button').forEach(function (b) { b.classList.remove('on'); });
      btn.classList.add('on');
    },
    // product-page image slider
    goto: function (i) {
      var stage = $('.cpd-stage'); if (!stage) return;
      var slides = $$('.cpd-slide', stage); if (!slides.length) return;
      i = (i + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.classList.toggle('on', k === i); });
      $$('.cpd-film button').forEach(function (b, k) { b.classList.toggle('on', k === i); });
      var pos = $('#cpdPos'); if (pos) pos.textContent = (i + 1);
      stage.dataset.cur = i;
    },
    slide: function (dir) {
      var stage = $('.cpd-stage'); var cur = stage ? (parseInt(stage.dataset.cur || '0', 10) || 0) : 0;
      PD.goto(cur + dir);
    },
    size: function (btn) {
      $$('#sizeRow .size').forEach(function (b) { b.classList.remove('on'); });
      btn.classList.add('on');
      var ss = $('#stickySize'); if (ss) ss.value = btn.dataset.size || btn.textContent.trim(); // keep sticky dropdown in sync
    },
    pickSize: function (val) { // sticky dropdown → light up the matching inline size chip
      $$('#sizeRow .size').forEach(function (b) { b.classList.toggle('on', (b.dataset.size || b.textContent.trim()) === val); });
    },
    qty: function (d) {
      var el = $('#qtyVal'); if (!el) return;
      var n = Math.max(1, Math.min(10, (parseInt(el.textContent, 10) || 1) + d));
      el.textContent = n;
    },
    add: function (buyNow) {
      var pid = $('.pd-info').dataset.pid;
      var on = $('#sizeRow .size.on');
      var size = on ? (on.dataset.size || on.textContent.trim()) : '';
      if (!size) { // must pick a size first
        toast('Please select a size first');
        var sr = $('#sizeRow');
        if (sr) { sr.classList.remove('shake'); void sr.offsetWidth; sr.classList.add('shake'); sr.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return;
      }
      var qEl = $('#qtyVal'); var q = qEl ? (parseInt(qEl.textContent, 10) || 1) : 1;
      Cart.add(pid, size, q);
      if (buyNow) { UI.cart(false); navigate('/checkout'); }
    },
    acc: function (btn) {
      var it = btn.parentElement, open = it.classList.contains('open');
      var b = it.querySelector('.acc-b');
      if (open) { it.classList.remove('open'); b.style.maxHeight = '0'; }
      else { it.classList.add('open'); b.style.maxHeight = b.scrollHeight + 'px'; }
    },
    faq: function (btn) {
      var it = btn.parentElement, open = it.classList.contains('open');
      var b = it.querySelector('.bd');
      if (open) { it.classList.remove('open'); b.style.maxHeight = '0'; }
      else { it.classList.add('open'); b.style.maxHeight = b.scrollHeight + 'px'; }
    },
    sizeGuide: function () { toast('UK sizing — true to size. Between sizes? Go half a size up.'); },
    // UNO card flip: flip the clicked card + cycle the section background color (like playing a card)
    flip: function (wrap) {
      var card = wrap.querySelector('.ps-card3d');
      card.classList.toggle('flipped');
      var sec = wrap.closest('.ps-cards');
      var colors = (sec.dataset.colors || '').split(',').filter(Boolean);
      if (colors.length) {
        var ci = (parseInt(sec.dataset.ci || '0', 10) + 1) % colors.length;
        sec.dataset.ci = ci;
        sec.style.backgroundColor = colors[ci];
      }
    },
    // Orange unpeel slider: show stage j, fill the track up to it, move the knob emoji
    peel: function (dot, j) {
      var sec = dot.closest('.ps-peel');
      sec.classList.add('used');
      var imgs = sec.querySelectorAll('.stage img');
      imgs.forEach(function (im, k) { im.classList.toggle('on', k === j); });
      var knob = sec.dataset.knob || '🍊';
      sec.querySelectorAll('.bar .dot').forEach(function (d, k) {
        d.classList.toggle('onx', k === j);
        d.classList.toggle('past', k < j);
        d.textContent = (k === j ? knob : '');
      });
      sec.querySelectorAll('.bar .seg').forEach(function (sg, k) { sg.classList.toggle('fill', k < j); });
    }
  };

  // ---------- full-page effects (match sparks, energy edges) — exact Comet feel ----------
  var FX = { raf: 0, canvas: null, onMove: null, parts: [] };
  function stopFx() {
    if (FX.raf) cancelAnimationFrame(FX.raf); FX.raf = 0;
    if (FX.onMove) { window.removeEventListener('pointermove', FX.onMove); FX.onMove = null; }
    if (FX.canvas) { FX.canvas.remove(); FX.canvas = null; }
    FX.parts = [];
  }
  function startFx(kind, color) {
    stopFx();
    if (!kind || kind === 'none') return;
    var c = document.createElement('canvas'); c.id = 'fxCanvas';
    document.body.appendChild(c); FX.canvas = c;
    var ctx = c.getContext('2d');
    function size() { c.width = window.innerWidth; c.height = window.innerHeight; }
    size(); window.addEventListener('resize', size);
    if (kind === 'sparks') {
      // Maachis: tiny match-strike sparks fall from the cursor as it moves
      var palette = [color || '#ff8a3d', '#ffb84d', '#ff5a2d', '#ffd27a'];
      FX.onMove = function (e) {
        for (var i = 0; i < 2; i++) {
          if (FX.parts.length > 160) FX.parts.shift();
          FX.parts.push({ x: e.clientX + (Math.random() * 10 - 5), y: e.clientY + (Math.random() * 10 - 5), vx: Math.random() * 2.2 - 1.1, vy: Math.random() * 1.2 - .2, life: 1, decay: .016 + Math.random() * .02, r: .8 + Math.random() * 1.8, col: palette[Math.floor(Math.random() * palette.length)] });
        }
      };
      window.addEventListener('pointermove', FX.onMove);
      (function loop() {
        ctx.clearRect(0, 0, c.width, c.height);
        FX.parts = FX.parts.filter(function (p) { return p.life > 0; });
        FX.parts.forEach(function (p) {
          p.x += p.vx; p.y += p.vy; p.vy += .07; p.life -= p.decay;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.col;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
        });
        ctx.globalAlpha = 1;
        FX.raf = requestAnimationFrame(loop);
      })();
    }
    if (kind === 'emoji') {
      // gentle festive fall of a single emoji glyph (🎄 Mistletoe / 🍬 Candy Cane)
      var glyph = color || '🎄';
      var flakes = [];
      var N = window.innerWidth < 640 ? 12 : 20;
      var mk = function (seed) {
        return { x: Math.random() * c.width, y: seed ? Math.random() * c.height : -40,
          vy: .5 + Math.random() * 1.2, vx: Math.random() * .5 - .25,
          sz: 20 + Math.random() * 22, rot: Math.random() * 6.28, vr: Math.random() * .03 - .015,
          sw: Math.random() * 6.28, sws: .01 + Math.random() * .02, a: .7 + Math.random() * .3 };
      };
      for (var ei = 0; ei < N; ei++) flakes.push(mk(true));
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var t0 = performance.now(), DUR = 3200, FADE = 700; // one ~3s pass, like the other product intros
      (function loop(now) {
        var el = (now || t0) - t0;
        if (el >= DUR) { stopFx(); return; }
        var fade = el > DUR - FADE ? Math.max(0, (DUR - el) / FADE) : 1;
        ctx.clearRect(0, 0, c.width, c.height);
        for (var k = 0; k < flakes.length; k++) {
          var f = flakes[k];
          f.y += f.vy; f.sw += f.sws; f.x += f.vx + Math.sin(f.sw) * .5; f.rot += f.vr;
          if (f.y > c.height + 40) { flakes[k] = mk(false); f = flakes[k]; }
          ctx.save(); ctx.globalAlpha = f.a * fade; ctx.translate(f.x, f.y); ctx.rotate(f.rot);
          ctx.font = f.sz + 'px serif'; ctx.fillText(glyph, 0, 0); ctx.restore();
        }
        ctx.globalAlpha = 1;
        FX.raf = requestAnimationFrame(loop);
      })(t0);
    }
    if (kind === 'edges') {
      // Vault collab pages — like Comet's Marvel pages: sparse WISPY FLAME PLUMES that hug
      // the page edges, flicker bright and dim, dissolve like smoke, re-ignite elsewhere,
      // drift slowly upward; plus a few tiny floating spark specks.
      var col = color || '#2fd651';
      var h2 = col.replace('#', ''); if (h2.length === 3) h2 = h2.replace(/(.)/g, '$1$1');
      var nC = parseInt(h2, 16), R = nC >> 16 & 255, G = nC >> 8 & 255, B = nC & 255;
      // pre-rendered soft glow sprite (fast to stamp thousands of times)
      function makeSprite(r2, g2, b2, size) {
        var sc = document.createElement('canvas'); sc.width = sc.height = size;
        var x2 = sc.getContext('2d');
        var g = x2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        g.addColorStop(0, 'rgba(' + r2 + ',' + g2 + ',' + b2 + ',1)');
        g.addColorStop(.35, 'rgba(' + r2 + ',' + g2 + ',' + b2 + ',.45)');
        g.addColorStop(1, 'rgba(' + r2 + ',' + g2 + ',' + b2 + ',0)');
        x2.fillStyle = g; x2.fillRect(0, 0, size, size);
        return sc;
      }
      var blob = makeSprite(R, G, B, 64);
      var core = makeSprite(Math.min(255, R + 130), Math.min(255, G + 130), Math.min(255, B + 130), 32);
      var plumes = [], sparks = [];
      function newPlume(seed) {
        var n = 12 + Math.floor(Math.random() * 12);
        var segs = [];
        for (var k = 0; k < n; k++) segs.push({ o: Math.random() * 12, r: 7 + Math.random() * 15, ph: Math.random() * 6.28, w: .5 + Math.random() });
        var p = { side: Math.random() < .5 ? 0 : 1, y: Math.random() * (c.height + 240) - 120, h: 140 + Math.random() * 280, life: 0, max: 400 + Math.random() * 500, segs: segs, amp: 7 + Math.random() * 16, ph: Math.random() * 6.28, sp: .1 + Math.random() * .22 };
        if (seed) p.life = Math.random() * p.max;
        return p;
      }
      for (var i = 0; i < 7; i++) plumes.push(newPlume(true));
      (function loop(ts) {
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.globalCompositeOperation = 'lighter';
        for (var i2 = 0; i2 < plumes.length; i2++) {
          var p = plumes[i2]; p.life++; p.y -= p.sp;
          if (p.life > p.max) { plumes[i2] = newPlume(false); continue; }
          var env = Math.sin(p.life / p.max * Math.PI);                       // fade in → out
          var flick = .55 + .45 * Math.sin(ts / 290 + p.ph) * Math.sin(ts / 143 + p.ph * 2); // flame flicker
          var a = Math.max(0, env * flick);
          if (a < .02) continue;
          var nseg = p.segs.length;
          for (var k2 = 0; k2 < nseg; k2++) {
            var sg = p.segs[k2], t2 = k2 / (nseg - 1);
            var sy = p.y + t2 * p.h;
            if (sy < -60 || sy > c.height + 60) continue;
            var wave = Math.sin(t2 * 5 + ts / 650 + sg.ph) * p.amp;
            var sx = sg.o + Math.abs(wave) * sg.w;                            // tongues lick inward
            var px = p.side ? c.width - sx : sx;
            var r2 = sg.r * (.55 + .85 * Math.sin(t2 * Math.PI));
            ctx.globalAlpha = a * .5 * (1 - t2 * .35);
            ctx.drawImage(blob, px - r2, sy - r2 * 1.7, r2 * 2, r2 * 3.4);    // tall = flame-like
            if (sx < 9) {                                                     // bright core at the very edge
              ctx.globalAlpha = a * .4;
              ctx.drawImage(core, px - r2 * .4, sy - r2 * .8, r2 * .8, r2 * 1.6);
            }
          }
        }
        // tiny drifting spark specks
        if (Math.random() < .05 && sparks.length < 22) sparks.push({ x: Math.random() < .5 ? Math.random() * 80 : c.width - Math.random() * 80, y: Math.random() * c.height, life: 1, dec: .003 + Math.random() * .008, r: .7 + Math.random() * 1.4, vy: -(.05 + Math.random() * .22), ph: Math.random() * 6.28 });
        for (var j2 = sparks.length - 1; j2 >= 0; j2--) {
          var sp2 = sparks[j2]; sp2.life -= sp2.dec; sp2.y += sp2.vy;
          if (sp2.life <= 0) { sparks.splice(j2, 1); continue; }
          ctx.globalAlpha = sp2.life * (.4 + .4 * Math.abs(Math.sin(ts / 400 + sp2.ph)));
          ctx.drawImage(core, sp2.x - sp2.r, sp2.y - sp2.r, sp2.r * 2, sp2.r * 2);
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        FX.raf = requestAnimationFrame(loop);
      })(0);
    }
  }

  function viewStory(slug) {
    var p = findProduct(slug);
    if (!p || !p.story || !p.story.enabled) return view404();
    var html = '';
    p.story.sections.forEach(function (s) {
      if (s.type === 'hero') {
        html += '<section class="st-hero"><img src="' + esc(s.img) + '" alt=""><div class="cnt">' +
          (s.kicker ? '<div class="kicker rv in" style="color:rgba(255,255,255,.7)">' + esc(s.kicker) + '</div>' : '') +
          '<div class="t">' + esc(s.title) + '</div>' +
          (s.sub ? '<p class="s">' + esc(s.sub) + '</p>' : '') + '</div></section>';
      }
      if (s.type === 'split') {
        html += '<section class="st-split' + (s.flip ? ' flip' : '') + '"><div class="im rv"><img src="' + esc(s.img) + '" alt="" loading="lazy"></div>' +
          '<div class="tx"><div class="kicker rv">' + esc(s.kicker || '') + '</div><div class="t rv d1">' + esc(s.title) + '</div><p class="rv d2">' + esc(s.text) + '</p></div></section>';
      }
      if (s.type === 'full') {
        html += '<section class="st-full"><img src="' + esc(s.img) + '" alt="" loading="lazy"><div class="cnt"><div class="t rv">' + esc(s.title || '') + '</div>' + (s.text ? '<p class="rv d1">' + esc(s.text) + '</p>' : '') + '</div></section>';
      }
      if (s.type === 'specs') {
        html += '<section class="st-specs"><div class="wrap"><div class="t disp rv">' + esc(s.title || 'SPECS') + '</div><div class="spec-grid">' +
          (s.items || []).map(function (it, i) { return '<div class="spec rv d' + (i % 3) + '"><div class="k">' + esc(it.k) + '</div><div class="v">' + esc(it.v) + '</div></div>'; }).join('') +
          '</div></div></section>';
      }
      if (s.type === 'quote') {
        html += '<section class="st-quote"><div class="wrap"><div class="q rv">“' + esc(s.text) + '”</div><div class="by rv d1">' + esc(s.by || '') + '</div></div></section>';
      }
      if (s.type === 'cta') {
        html += '<section class="st-cta"><div class="wrap"><div class="t disp rv">' + esc(s.title || 'GET YOURS') + '</div>' +
          (s.text ? '<p class="rv d1">' + esc(s.text) + '</p>' : '') +
          '<a class="btn rv d2" href="/' + esc(p.slug) + '">Shop the ' + esc(p.name) + ' — ' + money(p.price) + '</a></div></section>';
      }
    });
    return html;
  }

  var IN_STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'];
  var STATE_OPTS = IN_STATES.map(function (s) { return '<option value="' + s + '">'; }).join('');

  function viewCheckout() {
    CO.method = 'upi';
    var items = Cart.items();
    if (!items.length) return '<div class="succ"><h1 class="disp">Cart is empty</h1><p>Add something you love first.</p><br><a class="btn" href="/">Back to shop</a></div>';
    var sub = Cart.subtotal();
    setTimeout(function () { track('begin_checkout', { value: sub, items: items.map(function (i) { return { item_id: i.p.slug, item_name: i.p.name, price: i.p.price, quantity: i.qty }; }) }); }, 50);
    var cod = false; // Cash on Delivery removed — online payment only
    var cashfree = false; // Cashfree hidden for now — UPI Direct only
    return '<div class="wrap"><div class="co"><div>' +
      '<h1 class="disp">Checkout</h1>' +
      '<div id="coErr"></div>' +
      '<span class="lbl" style="margin-top:0">Delivery Details</span>' +
      '<div class="fgrid">' +
      fi('coName', 'Full Name', 'text', '', 'e.g. Aarav Sharma') +
      fi('coPhone', 'Mobile Number', 'tel', '', '10-digit mobile number', 'maxlength="10" inputmode="numeric" autocomplete="tel"') +
      fi('coAddr', 'Street Address & House / Flat No.', 'text', 'full', 'House / Flat no., Building, Street', 'autocomplete="street-address"') +
      fi('coPin', 'Pin Code', 'text', '', '6-digit PIN', 'maxlength="6" inputmode="numeric" autocomplete="postal-code" oninput="CO.pin(this)"') +
      '<div class="fi"><label>Area</label><div id="pinMsg" class="pinmsg">Enter PIN — city &amp; state fill in automatically</div></div>' +
      fi('coCity', 'City', 'text', '', 'e.g. Bengaluru', 'list="cityList" autocomplete="off"') +
      fi('coState', 'State', 'text', '', 'e.g. Karnataka', 'list="stateList" autocomplete="off"') +
      '<datalist id="stateList">' + STATE_OPTS + '</datalist><datalist id="cityList"></datalist>' +
      '</div>' +
      '<span class="lbl">Payment Method</span>' +
      (cashfree ? '<label class="payopt" id="poOnline"><input type="radio" name="pm" value="online" onchange="CO.pm(this)"><div><b>Pay Online (UPI / Cards / Netbanking)</b><span>Secured by Cashfree Payments' + (shippingFor(sub, 'online').ship === 0 ? ' • Free shipping' : '') + '</span></div></label>' : '') +
      '<label class="payopt on" id="poUpi"><input type="radio" name="pm" value="upi" checked onchange="CO.pm(this)"><div><b>UPI Direct — GPay / PhonePe / Paytm</b><span>Pay straight to our UPI ID, we confirm your order' + (shippingFor(sub, 'upi').ship === 0 ? ' • Free shipping' : '') + '</span></div></label>' +
      (cod ? '<label class="payopt" id="poCod"><input type="radio" name="pm" value="cod" onchange="CO.pm(this)"><div><b>Cash on Delivery</b><span>' + (Number(S.config.codFee) ? 'Extra ' + money(S.config.codFee) + ' COD handling fee' : 'Pay at your doorstep') + '</span></div></label>' : '') +
      '<div class="co-actions"><button class="btn" id="placeBtn" onclick="CO.place()">Open UPI App & Pay</button>' +
      '<button class="btn ghost" type="button" onclick="UI.cart(true)">Edit cart</button></div>' +
      '</div>' +
      '<div class="co-sum"><h3>Order Summary</h3>' +
      items.map(function (i) { return '<div class="co-mini"><img src="' + esc(i.p.images[0] || '') + '"><div style="flex:1"><b>' + esc(i.p.name) + '</b><div class="q">' + (i.size ? 'Size ' + esc(i.size) + ' × ' : '× ') + i.qty + '</div></div><b>' + money(i.p.price * i.qty) + '</b></div>'; }).join('') +
      '<div id="coTotals"></div>' +
      '</div></div></div>';
  }
  function fi(id, label, type, cls, ph, extra) {
    return '<div class="fi ' + (cls || '') + '"><label>' + label + '</label><input id="' + id + '" type="' + (type || 'text') + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (extra ? ' ' + extra : '') + '></div>';
  }

  window.CO = {
    method: 'upi',
    _lastPin: '',
    _applyPin: function (pin, dist, state, names) {
      if (CO._lastPin !== pin) return;
      var cityEl = $('#coCity'), stEl = $('#coState'), msg = $('#pinMsg');
      if (stEl && state) stEl.value = state;
      if (cityEl && dist && !cityEl.value.trim()) cityEl.value = dist;
      var dl = $('#cityList');
      if (dl) {
        var seen = {}, opts = '';
        if (dist) { seen[dist] = 1; opts += '<option value="' + esc(dist) + '">'; }
        (names || []).forEach(function (nm) { if (nm && !seen[nm]) { seen[nm] = 1; opts += '<option value="' + esc(nm) + '">'; } });
        dl.innerHTML = opts;
      }
      if (msg) {
        msg.textContent = dist ? ('✓ ' + dist + (state ? ', ' + state : '')) : ('✓ ' + state);
        msg.className = 'pinmsg ok';
      }
    },
    _pinFallback: function (pin) {
      var p2 = pin.slice(0, 2), p3 = pin.slice(0, 3);
      var S2 = {
        '11':'Delhi','12':'Haryana','13':'Haryana','14':'Punjab','15':'Punjab','16':'Chandigarh','17':'Himachal Pradesh',
        '18':'Jammu and Kashmir','19':'Jammu and Kashmir','20':'Uttar Pradesh','21':'Uttar Pradesh','22':'Uttar Pradesh',
        '23':'Uttar Pradesh','24':'Uttar Pradesh','25':'Uttar Pradesh','26':'Uttar Pradesh','27':'Uttar Pradesh','28':'Uttar Pradesh',
        '30':'Rajasthan','31':'Rajasthan','32':'Rajasthan','33':'Rajasthan','34':'Rajasthan','36':'Gujarat','37':'Gujarat',
        '38':'Gujarat','39':'Gujarat','40':'Maharashtra','41':'Maharashtra','42':'Maharashtra','43':'Maharashtra','44':'Maharashtra',
        '45':'Madhya Pradesh','46':'Madhya Pradesh','47':'Madhya Pradesh','48':'Madhya Pradesh','49':'Chhattisgarh',
        '50':'Telangana','51':'Andhra Pradesh','52':'Andhra Pradesh','53':'Andhra Pradesh','56':'Karnataka','57':'Karnataka',
        '58':'Karnataka','59':'Karnataka','60':'Tamil Nadu','61':'Tamil Nadu','62':'Tamil Nadu','63':'Tamil Nadu','64':'Tamil Nadu',
        '67':'Kerala','68':'Kerala','69':'Kerala','70':'West Bengal','71':'West Bengal','72':'West Bengal','73':'West Bengal',
        '74':'West Bengal','75':'Odisha','76':'Odisha','77':'Odisha','78':'Assam','79':'Arunachal Pradesh','80':'Bihar',
        '81':'Bihar','82':'Jharkhand','83':'Jharkhand','84':'Bihar','85':'Bihar'
      };
      var C3 = {
        '110':'New Delhi','122':'Gurugram','141':'Ludhiana','143':'Amritsar','160':'Chandigarh','201':'Noida','208':'Kanpur',
        '226':'Lucknow','282':'Agra','302':'Jaipur','313':'Udaipur','342':'Jodhpur','360':'Rajkot','361':'Jamnagar',
        '364':'Bhavnagar','380':'Ahmedabad','382':'Gandhinagar','390':'Vadodara','395':'Surat','396':'Valsad','400':'Mumbai',
        '401':'Thane','403':'Goa','411':'Pune','422':'Nashik','431':'Aurangabad','440':'Nagpur','452':'Indore','462':'Bhopal',
        '492':'Raipur','500':'Hyderabad','520':'Vijayawada','530':'Visakhapatnam','560':'Bengaluru','570':'Mysuru',
        '600':'Chennai','625':'Madurai','641':'Coimbatore','682':'Kochi','695':'Thiruvananthapuram','700':'Kolkata',
        '751':'Bhubaneswar','781':'Guwahati','800':'Patna','834':'Ranchi'
      };
      var state = S2[p2] || '', dist = C3[p3] || '';
      if (state || dist) { CO._applyPin(pin, dist, state, []); return true; }
      return false;
    },
    pin: function (inp) {
      var pin = (inp.value || '').replace(/\D/g, '').slice(0, 6);
      if (inp.value !== pin) inp.value = pin;
      var msg = $('#pinMsg');
      if (pin.length !== 6) {
        CO._lastPin = '';
        if (msg) { msg.textContent = 'Enter PIN — city & state fill in automatically'; msg.className = 'pinmsg'; }
        return;
      }
      if (CO._lastPin === pin) return;
      CO._lastPin = pin;
      if (msg) { msg.textContent = 'Finding your area…'; msg.className = 'pinmsg load'; }
      var fetchTimeout = function (url, ms) {
        var ac = window.AbortController ? new AbortController() : null;
        var tid = ac ? setTimeout(function () { ac.abort(); }, ms) : 0;
        return fetch(url, ac ? { signal: ac.signal } : {}).finally(function () { if (tid) clearTimeout(tid); });
      };
      fetchTimeout('https://api.postalpincode.in/pincode/' + pin, 4000)
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (CO._lastPin !== pin) return;
          var rec = d && d[0];
          if (!rec || rec.Status !== 'Success' || !rec.PostOffice || !rec.PostOffice.length) throw new Error('not_found');
          var pos = rec.PostOffice;
          CO._applyPin(pin, pos[0].District, pos[0].State, pos.map(function (p) { return p.Name; }));
        })
        .catch(function () {
          if (CO._lastPin !== pin) return;
          fetchTimeout('https://api.zippopotam.us/in/' + pin, 4000)
            .then(function (r) { if (!r.ok) throw new Error('zip_err'); return r.json(); })
            .then(function (z) {
              if (CO._lastPin !== pin) return;
              var pl = z && z.places && z.places[0];
              if (!pl) throw new Error('not_found');
              CO._applyPin(pin, pl['place name'] || '', pl.state || '', (z.places || []).map(function (p) { return p['place name']; }));
            })
            .catch(function () {
              if (CO._lastPin !== pin) return;
              if (!CO._pinFallback(pin) && msg) {
                msg.textContent = 'PIN not found — please type city & state.';
                msg.className = 'pinmsg warn';
              }
            });
        });
    },
    pm: function (inp) {
      CO.method = inp.value;
      if ($('#poOnline')) $('#poOnline').classList.toggle('on', inp.value === 'online');
      if ($('#poUpi')) $('#poUpi').classList.toggle('on', inp.value === 'upi');
      if ($('#poCod')) $('#poCod').classList.toggle('on', inp.value === 'cod');
      var btn = $('#placeBtn');
      if (btn) btn.textContent = inp.value === 'upi' ? 'Open UPI App & Pay' : (inp.value === 'cod' ? 'Place Order' : 'Continue to Confirm Order');
      CO.totals();
    },
    totals: function () {
      var sub = Cart.subtotal(), f = shippingFor(sub, CO.method);
      var el = $('#coTotals'); if (!el) return;
      el.innerHTML = '<div class="co-line" style="margin-top:10px"><span>Subtotal</span><span>' + money(sub) + '</span></div>' +
        '<div class="co-line"><span>Shipping</span><span>' + (f.ship ? money(f.ship) : 'FREE') + '</span></div>' +
        (f.cod ? '<div class="co-line"><span>COD Fee</span><span>' + money(f.cod) + '</span></div>' : '') +
        '<div class="co-line tot"><span>Total</span><span>' + money(sub + f.ship + f.cod) + '</span></div>';
    },
    err: function (msg) {
      $('#coErr').innerHTML = msg ? '<div class="err">' + esc(msg) + '</div>' : '';
      if (msg) window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    place: function () {
      CO.err('');
      var v = function (id) { return ($('#' + id).value || '').trim(); };
      var name = v('coName'), phone = v('coPhone').replace(/\D/g, ''),
        street = v('coAddr'), city = v('coCity'), state = v('coState'),
        pin = v('coPin').replace(/\D/g, ''), email = '';
      if (!name || !street || !city || !state) return CO.err('Please fill your name, street address, city and state.');
      if (phone.length < 10) return CO.err('Please enter a valid 10-digit mobile number.');
      if (pin.length !== 6) return CO.err('Please enter a valid 6-digit PIN code.');
      var addr = street + ', ' + city + ', ' + state + ' - ' + pin;
      var items = Cart.items();
      if (!items.length) return CO.err('Your cart is empty.');
      var sub = Cart.subtotal(), f = shippingFor(sub, CO.method);
      var total = sub + f.ship + f.cod;
      var order = {
        items: items.map(function (i) { return { slug: i.p.slug, name: i.p.name, size: i.size, qty: i.qty, price: i.p.price }; }),
        customer: { name: name, phone: phone, email: email, address: addr, city: city, state: state, pin: pin },
        subtotal: sub, shipping: f.ship, codFee: f.cod, total: total,
        payMethod: CO.method
      };
      var btn = $('#placeBtn'); btn.disabled = true; btn.textContent = 'Placing order…';
      // Generate the order id on the client so we can SAVE the order and START payment at the same time (parallel, not one-after-the-other).
      var oid = 'ST' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
      order.id = oid;
      try {
        localStorage.setItem('st_last_order', JSON.stringify({
          oid: oid, ts: Date.now(), total: total,
          items: items.map(function (i) { return { name: i.p.name, slug: i.p.slug, price: i.p.price, size: i.size, qty: i.qty, images: (i.p.images || []).slice(0, 6) }; })
        }));
      } catch (e) {}
      // Save order in the background — we don't block the payment redirect on it.
      var saveOrder = fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create', order: order }) })
        .then(function (r) { return r.json(); });

      if (CO.method === 'cod') {
        saveOrder.then(function (res) {
          if (!res || !res.id) throw new Error((res && res.error) || 'Could not create the order.');
          Cart.clear(); navigate('/success?oid=' + oid + '&pm=cod');
        }).catch(function (e) { CO.err(e.message || 'Something went wrong. Please try again.'); btn.disabled = false; btn.textContent = 'Place Order'; });
        return;
      }

      if (CO.method === 'upi') {
        btn.disabled = false;
        btn.textContent = 'Open UPI App & Pay';
        navigate('/upi-pay?oid=' + encodeURIComponent(oid) + '&am=' + encodeURIComponent(String(total)));
        return;
      }

      // Online: start Cashfree right away (runs alongside the order save above).
      fetch('/api/create-cashfree-order', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: total, customer_name: name, customer_phone: phone,
          mode: (S.config.pay && S.config.pay.mode === 'live') ? 'live' : 'test',
          return_url: location.origin + '/success?oid=' + oid
        })
      }).then(function (r) { return r.json(); }).then(function (cf) {
        if (cf && cf.payment_link) {
          try { sessionStorage.setItem('st_paying', oid); } catch (e) {}
          location.href = cf.payment_link;
        } else if (cf && cf.payment_session_id) {
          try { sessionStorage.setItem('st_paying', oid); } catch (e) {}
          var mode = (S.config.pay && S.config.pay.mode === 'live') ? 'production' : 'sandbox';
          loadScript('https://sdk.cashfree.com/js/v3/cashfree.js').then(function () {
            var cashfree = window.Cashfree({ mode: mode });
            cashfree.checkout({ paymentSessionId: cf.payment_session_id, redirectTarget: '_self' });
          });
        } else {
          throw new Error((cf && cf.message) || 'Payment could not be started. Check Cashfree keys in Admin → Payments.');
        }
      }).catch(function (e) {
        CO.err(e.message || 'Something went wrong. Please try again.');
        btn.disabled = false; btn.textContent = 'Place Order';
      });
    },
    upiId: function () {
      return ((S.config && S.config.pay && S.config.pay.upiId) || 'paytm.s3ynqwy@pty').trim();
    }
  };

  window.UpiPay = {
    oid: '',
    total: 0,
    qrOpen: false,
    _tm: null,
    deviceType: function () {
      var ua = navigator.userAgent || '';
      var isApple = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isApple) return 'ios';
      if (/Android/i.test(ua)) return 'android';
      return 'other';
    },
    waitSec: function () {
      var v = S.config && S.config.pay && S.config.pay.upiRedirectSec;
      return (v !== undefined && v !== '' && !isNaN(Number(v))) ? Math.max(0, Number(v)) : 45;
    },
    verifySec: function () {
      var v = S.config && S.config.pay && S.config.pay.upiVerifySec;
      return (v !== undefined && v !== '' && !isNaN(Number(v))) ? Math.max(0, Number(v)) : 15;
    },
    upiUrl: function (app) {
      var pa = CO.upiId(), pn = (S.config && S.config.name) || 'STRIDE', tn = 'Order ' + (UpiPay.oid || '');
      var am = String(UpiPay.total || 0);
      var q = 'pa=' + encodeURIComponent(pa) + '&pn=' + encodeURIComponent(pn) + '&am=' + encodeURIComponent(am) + '&cu=INR&tn=' + encodeURIComponent(tn);
      var dev = UpiPay.deviceType();
      if (app === 'upi') return 'upi://pay?' + q;
      if (dev === 'ios') {
        return 'phonepe:upi://pay?' + q;
      }
      if (dev === 'android') {
        if (app === 'phonepe') {
          var payload = {
            contact: { type: 'EXTERNAL_MERCHANT', name: pn, vpa: pa },
            p2pPaymentCheckoutParams: {
              checkoutType: 'COLLECT',
              initialAmount: Math.round(Number(am) * 100),
              note: { type: 'text', message: tn },
              supportedInstruments: -1
            }
          };
          var encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
          return 'phonepe://native?data=' + encodeURIComponent(encoded) + '&id=p2ppayment';
        }
        if (app === 'paytm') {
          return 'paytmmp://cash_wallet?' + q + '&featuretype=money_transfer';
        }
      }
      return 'upi://pay?' + q;
    },
    _saveFlow: function (stage, deadline) {
      try {
        localStorage.setItem('st_upi_flow', JSON.stringify({
          stage: stage, oid: UpiPay.oid, total: UpiPay.total, deadline: deadline
        }));
      } catch (e) {}
    },
    _getFlow: function () {
      try { return JSON.parse(localStorage.getItem('st_upi_flow') || 'null'); } catch (e) { return null; }
    },
    _clearFlow: function () {
      if (UpiPay._tm) { clearInterval(UpiPay._tm); UpiPay._tm = null; }
      try { localStorage.removeItem('st_upi_flow'); } catch (e) {}
    },
    syncFlow: function () {
      var fl = UpiPay._getFlow();
      if (!fl || !fl.deadline) return;
      var leftMs = Number(fl.deadline) - Date.now();
      var leftSec = Math.max(0, Math.ceil(leftMs / 1000));
      if (fl.stage === 'wait') {
        if (leftMs <= 0) {
          if (UpiPay._tm) { clearInterval(UpiPay._tm); UpiPay._tm = null; }
          var verifyDeadline = Date.now() + UpiPay.verifySec() * 1000;
          UpiPay.oid = fl.oid; UpiPay.total = fl.total;
          UpiPay._saveFlow('verify', verifyDeadline);
          navigate('/upi-verify?oid=' + encodeURIComponent(fl.oid || '') + '&am=' + encodeURIComponent(String(fl.total || 0)));
          return;
        }
        if (fl.app) UpiPay._markSelected(fl.app, true);
        var cbtn = $('#upiContBtn');
        if (cbtn) cbtn.style.display = 'block';
      } else if (fl.stage === 'verify') {
        var vtm = $('#upiVerifyTimer');
        if (leftMs <= 0) {
          UpiPay._clearFlow();
          Cart.clear();
          navigate('/success?oid=' + encodeURIComponent(fl.oid || '') + '&pm=upi');
          return;
        }
        if (vtm) vtm.textContent = 'Confirming in ' + leftSec + 's';
      }
    },
    _markSelected: function (app, spinning) {
      ['phonepe', 'paytm', 'qr'].forEach(function (k) {
        var el = $('#upiOpt_' + k), arr = $('#upiArr_' + k);
        var on = (k === app);
        if (el) el.classList.toggle('on', on);
        if (arr) arr.innerHTML = (on && spinning) ? '<span class="upi-mini-spin"></span>' : '\u203A';
      });
    },
    _startTicker: function () {
      if (UpiPay._tm) clearInterval(UpiPay._tm);
      UpiPay.syncFlow();
      UpiPay._tm = setInterval(UpiPay.syncFlow, 400);
    },
    pay: function (app) {
      if (!UpiPay.total) { toast('Order amount not found'); return; }
      UpiPay.qrOpen = false;
      var qrBox = $('#upiQrBox'); if (qrBox) qrBox.style.display = 'none';
      UpiPay._markSelected(app, true);
      var cbtn = $('#upiContBtn'); if (cbtn) cbtn.style.display = 'block';
      var url = UpiPay.upiUrl(app);
      var sec = UpiPay.waitSec();
      try {
        localStorage.setItem('st_upi_flow', JSON.stringify({
          stage: 'wait', app: app, oid: UpiPay.oid, total: UpiPay.total, deadline: Date.now() + sec * 1000
        }));
      } catch (e) {}
      UpiPay._startTicker();
      if (UpiPay.deviceType() === 'other') {
        toast('Select Continue after completing payment, or use Scan & Pay QR');
      } else {
        window.location.href = url;
      }
    },
    goContinue: function () {
      var oid = UpiPay.oid || '', total = UpiPay.total || 0;
      UpiPay._saveFlow('verify', Date.now() + UpiPay.verifySec() * 1000);
      navigate('/upi-verify?oid=' + encodeURIComponent(oid) + '&am=' + encodeURIComponent(String(total)));
    },
    toggleQr: function () {
      UpiPay.qrOpen = !UpiPay.qrOpen;
      var box = $('#upiQrBox');
      if (UpiPay.qrOpen) {
        UpiPay._markSelected('qr', true);
        var cbtn = $('#upiContBtn'); if (cbtn) cbtn.style.display = 'block';
      } else {
        UpiPay._markSelected('', false);
      }
      if (!box) return;
      if (!UpiPay.qrOpen) { box.style.display = 'none'; return; }
      var upiStr = UpiPay.upiUrl('upi');
      var pa = CO.upiId();
      box.innerHTML = '<div id="upiQrCanvas"></div>' +
        '<div class="upipay-qr-note">Scan with any UPI app to pay <b>' + money(UpiPay.total) + '</b></div>' +
        '<button type="button" class="upi-pill" onclick="UpiPay.copy()">' + esc(pa) + ' <span>Copy</span></button>';
      box.style.display = 'block';
      var qEl = $('#upiQrCanvas');
      if (qEl) {
        loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(function () {
          if (!qEl) return;
          qEl.innerHTML = '';
          new window.QRCode(qEl, { text: upiStr, width: 210, height: 210, correctLevel: window.QRCode.CorrectLevel.M });
        }).catch(function () {
          if (!qEl) return;
          var qrSrc = 'https://api.qrserver.com/v1/create-qr-code/?size=210x210&margin=6&data=' + encodeURIComponent(upiStr);
          qEl.innerHTML = '<img src="' + esc(qrSrc) + '" alt="UPI QR Code">';
        });
      }
    },
    copy: function () {
      var pa = CO.upiId();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(pa).then(function () { toast('UPI ID copied: ' + pa); }).catch(function () { toast(pa); });
      } else {
        toast('UPI ID: ' + pa);
      }
    }
  };

  function viewUpiPay(q) {
    var oid = q.oid || '';
    var total = Number(q.am || 0);
    if (!total) {
      try {
        var lo = JSON.parse(localStorage.getItem('st_last_order') || 'null');
        if (lo && (!oid || lo.oid === oid)) { oid = oid || lo.oid; total = Number(lo.total || 0); }
      } catch (e) {}
    }
    UpiPay.oid = oid;
    UpiPay.total = total;
    UpiPay.qrOpen = false;
    var _fl = UpiPay._getFlow();
    if (_fl && _fl.oid === oid) setTimeout(function () { UpiPay._startTicker(); }, 30);
    else if (_fl && oid && _fl.oid !== oid) UpiPay._clearFlow();
    if (!total && oid) {
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'get', id: oid }) })
        .then(function (r) { return r.json(); })
        .then(function (o) {
          if (o && o.total) {
            UpiPay.total = Number(o.total);
            var el = $('#upiPayAmt'); if (el) el.textContent = money(UpiPay.total);
          }
        }).catch(function () {});
    }
    var icPhonePe = '<svg viewBox="0 0 42 42" width="42" height="42"><rect width="42" height="42" rx="12" fill="#5f259f"/><text x="21" y="28.5" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="22" font-weight="700">\u092A\u0947</text></svg>';
    var icPaytm = '<svg viewBox="0 0 42 42" width="42" height="42"><rect width="42" height="42" rx="12" fill="#eef8ff"/><text x="21" y="25" text-anchor="middle" font-family="Arial,sans-serif" font-size="11.5" font-weight="800"><tspan fill="#002970">pay</tspan><tspan fill="#00baf2">tm</tspan></text></svg>';
    var icQr = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#111" stroke-width="1.9" stroke-linecap="square"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="5.5" y="5.5" width="2" height="2" fill="#111" stroke="none"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="16.5" y="5.5" width="2" height="2" fill="#111" stroke="none"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="5.5" y="16.5" width="2" height="2" fill="#111" stroke="none"/><path d="M14 14h2v2h-2zM18 14h3v2h-3zM14 18h3v3h-3zM19 18h2v3h-2z"/></svg>';
    var brandBadges = '<div class="upipay-brands">' +
      '<span class="upipay-b"><svg viewBox="0 0 16 16" width="12" height="12"><circle cx="8" cy="8" r="8" fill="#5f259f"/><text x="8" y="11" text-anchor="middle" fill="#fff" font-size="8" font-weight="700">\u092A\u0947</text></svg>PhonePe</span>' +
      '<span class="upipay-b"><svg viewBox="0 0 18 12" width="14" height="10"><text x="0" y="9" font-size="7" font-weight="800" fill="#002970">pay</text><text x="10" y="9" font-size="7" font-weight="800" fill="#00baf2">tm</text></svg>Paytm</span>' +
      '<span class="upipay-b"><svg viewBox="0 0 16 14" width="12" height="10"><text x="0" y="11" font-size="10" font-weight="800" fill="#4285F4">G</text></svg>GPay</span>' +
      '<span class="upipay-b">UPI</span>' +
      '</div>';
    return '<div class="upipay-wrap"><div class="upipay-card">' +
      '<div class="upipay-top">' +
        '<div>' +
          '<div class="upipay-brand">' + esc((S.config && S.config.name) || 'STRIDE') + ' • UPI</div>' +
          '<div class="upipay-amt" id="upiPayAmt">' + money(total) + '</div>' +
          (oid ? '<div class="upipay-oid">Order ID: ' + esc(oid) + '</div>' : '') +
        '</div>' +
        '<div class="upipay-lock"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Secure UPI</div>' +
      '</div>' +
      '<div class="upipay-body">' +
        '<div class="upipay-lbl">Choose UPI Payment Option</div>' +
        '<div class="upipay-list">' +
          '<button type="button" class="upipay-opt" id="upiOpt_phonepe" onclick="UpiPay.pay(\'phonepe\')">' +
            '<div class="upipay-opt-l"><span class="upipay-ic">' + icPhonePe + '</span><div><b>PhonePe</b><span>Pay directly via PhonePe UPI</span></div></div>' +
            '<span class="upipay-arr" id="upiArr_phonepe">\u203A</span>' +
          '</button>' +
          '<button type="button" class="upipay-opt" id="upiOpt_paytm" onclick="UpiPay.pay(\'paytm\')">' +
            '<div class="upipay-opt-l"><span class="upipay-ic">' + icPaytm + '</span><div><b>Paytm</b><span>Pay directly via Paytm UPI</span></div></div>' +
            '<span class="upipay-arr" id="upiArr_paytm">\u203A</span>' +
          '</button>' +
          '<button type="button" class="upipay-opt" id="upiOpt_qr" onclick="UpiPay.toggleQr()">' +
            '<div class="upipay-opt-l"><span class="upipay-ic">' + icQr + '</span><div><b>Scan &amp; Pay (UPI QR)</b><span>Scan QR only — any UPI app</span></div></div>' +
            '<span class="upipay-arr" id="upiArr_qr">\u203A</span>' +
          '</button>' +
        '</div>' +
        '<div id="upiQrBox" class="upipay-qr" style="display:none"></div>' +
        '<div class="upipay-foot">' +
          '<button type="button" class="btn upipay-cont" id="upiContBtn" style="display:none" onclick="UpiPay.goContinue()">Continue \u2192</button>' +
          '<div class="upipay-sec" style="margin-top:0">Select a payment method above, complete payment, then tap Continue.</div>' +
        '</div>' +
      '</div>' +
    '</div></div>';
  }

  function viewUpiVerify(q) {
    var oid = q.oid || '';
    var total = Number(q.am || 0);
    var fl = UpiPay._getFlow();
    if (!oid && fl && fl.oid) oid = fl.oid;
    if (!total && fl && fl.total) total = Number(fl.total);
    UpiPay.oid = oid;
    UpiPay.total = total;
    if (!fl || fl.stage !== 'verify') {
      UpiPay._saveFlow('verify', Date.now() + UpiPay.verifySec() * 1000);
    }
    setTimeout(function () { UpiPay._startTicker(); }, 30);
    return '<div class="upipay-wrap"><div class="upi-verify-card">' +
      '<div class="upi-spin"></div>' +
      '<div class="upi-wait-t">Verifying Payment…</div>' +
      '<div class="upi-wait-s">Please wait while we verify your UPI payment of <b>' + money(total) + '</b>. Do not press back or close this window.</div>' +
      (oid ? '<div class="upi-wait-tm" style="margin-right:6px">Order: ' + esc(oid) + '</div>' : '') +
      '<div class="upi-wait-tm" id="upiVerifyTimer">Confirming…</div>' +
    '</div></div>';
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  // ---------- Order PDF (all purchased products' photos in one PDF, auto-download) ----------
  window.OrderPDF = {
    snap: function () { try { return JSON.parse(localStorage.getItem('st_last_order') || 'null'); } catch (e) { return null; } },
    txt: function (s) { return String(s).replace(/₹/g, 'Rs.').replace(/[^\x20-\x7E]/g, '').replace(/[\\()]/g, '\\$&'); },
    imgJpeg: function (url) {
      return new Promise(function (res) {
        var im = new Image(); im.crossOrigin = 'anonymous';
        var done = false; var to = setTimeout(function () { if (!done) { done = true; res(null); } }, 9000);
        im.onload = function () {
          if (done) return; done = true; clearTimeout(to);
          try {
            var w = im.naturalWidth || 900, h = im.naturalHeight || 900, max = 1100, sc = Math.min(1, max / Math.max(w, h));
            w = Math.max(1, Math.round(w * sc)); h = Math.max(1, Math.round(h * sc));
            var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
            var cx = cv.getContext('2d'); cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
            var b64 = cv.toDataURL('image/jpeg', 0.85).split(',')[1];
            var bin = atob(b64), u = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
            res({ bytes: u, w: w, h: h });
          } catch (e) { res(null); } // cross-origin image without CORS — skip it
        };
        im.onerror = function () { if (!done) { done = true; clearTimeout(to); res(null); } };
        im.src = url;
      });
    },
    build: function (snap) {
      var P = S.config.pdf || {};
      var title = P.title || (S.config.name + ' — ORDER');
      var jobs = [];
      snap.items.forEach(function (it) {
        var imgs = (P.allImgs === false ? it.images.slice(0, 1) : it.images);
        imgs.forEach(function (u, k) { jobs.push(OrderPDF.imgJpeg(u).then(function (r) { return r ? { it: it, k: k, n: imgs.length, img: r } : null; })); });
      });
      return Promise.all(jobs).then(function (pages) {
        pages = pages.filter(Boolean);
        var W = 595, H = 842, enc = OrderPDF.txt;
        var bodies = [];                               // bodies[i] = object #(i+1)
        var FONT = 3, FONTB = 4;
        bodies.push(null); bodies.push(null);          // 1: Catalog, 2: Pages (filled later)
        bodies.push('<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>');
        bodies.push('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold>>');
        var kids = [];
        function addPage(contentStr, imgObjNum) {
          var cNum = bodies.length + 1;
          bodies.push({ stream: contentStr });
          var pNum = bodies.length + 1;
          bodies.push('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + W + ' ' + H + ']/Resources<</Font<</F1 ' + FONT + ' 0 R/F2 ' + FONTB + ' 0 R>>' +
            (imgObjNum ? '/XObject<</Im0 ' + imgObjNum + ' 0 R>>' : '') + '>>/Contents ' + cNum + ' 0 R>>');
          kids.push(pNum + ' 0 R');
        }
        // page 1 — order summary
        var c = 'BT /F2 22 Tf 40 780 Td (' + enc(title) + ') Tj ET\n' +
          'BT /F1 11 Tf 40 752 Td (Order ID: ' + enc(snap.oid) + '    Date: ' + enc(new Date(snap.ts).toLocaleDateString('en-GB')) + ') Tj ET\n';
        var y = 710;
        snap.items.forEach(function (it) {
          c += 'BT /F2 13 Tf 40 ' + y + ' Td (' + enc(it.name) + ') Tj ET\n';
          c += 'BT /F1 11 Tf 40 ' + (y - 16) + ' Td (' + (it.size ? 'Size ' + enc(it.size) + '   ' : '') + 'Qty ' + it.qty + '   Rs. ' + it.price + ') Tj ET\n';
          y -= 46;
        });
        c += 'BT /F2 12 Tf 40 ' + (y - 10) + ' Td (Total: Rs. ' + (snap.total || '') + ') Tj ET\n';
        if (P.note) c += 'BT /F1 11 Tf 40 ' + (y - 40) + ' Td (' + enc(P.note) + ') Tj ET\n';
        addPage(c, 0);
        // one page per product photo
        pages.forEach(function (pg) {
          var iNum = bodies.length + 1;
          bodies.push({ dict: '<</Type/XObject/Subtype/Image/Width ' + pg.img.w + '/Height ' + pg.img.h + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + pg.img.bytes.length + '>>', bin: pg.img.bytes });
          var boxW = 515, boxH = 710, s2 = Math.min(boxW / pg.img.w, boxH / pg.img.h);
          var dw = pg.img.w * s2, dh = pg.img.h * s2, dx = 40 + (boxW - dw) / 2, dy = 42 + (boxH - dh) / 2;
          var cap = pg.it.name + (pg.n > 1 ? '  (' + (pg.k + 1) + '/' + pg.n + ')' : '') + (pg.it.size ? '   Size ' + pg.it.size : '') + '   Qty ' + pg.it.qty;
          var cs = 'BT /F2 14 Tf 40 800 Td (' + enc(cap) + ') Tj ET\n' +
            'q ' + dw.toFixed(2) + ' 0 0 ' + dh.toFixed(2) + ' ' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ' cm /Im0 Do Q\n';
          addPage(cs, iNum);
        });
        bodies[0] = '<</Type/Catalog/Pages 2 0 R>>';
        bodies[1] = '<</Type/Pages/Kids[' + kids.join(' ') + ']/Count ' + kids.length + '>>';
        // ---- assemble bytes ----
        var parts = [], pos = 0, offs = [];
        function sb(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xff; return u; }
        function push(u) { parts.push(u); pos += u.length; }
        push(sb('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
        bodies.forEach(function (b, i) {
          offs[i + 1] = pos;
          push(sb((i + 1) + ' 0 obj\n'));
          if (typeof b === 'string') push(sb(b));
          else if (b.stream !== undefined) { push(sb('<</Length ' + b.stream.length + '>>\nstream\n')); push(sb(b.stream)); push(sb('\nendstream')); }
          else { push(sb(b.dict + '\nstream\n')); push(b.bin); push(sb('\nendstream')); }
          push(sb('\nendobj\n'));
        });
        var xref = pos, n = bodies.length;
        var x = 'xref\n0 ' + (n + 1) + '\n0000000000 65535 f \n';
        for (var i = 1; i <= n; i++) x += ('0000000000' + offs[i]).slice(-10) + ' 00000 n \n';
        x += 'trailer\n<</Size ' + (n + 1) + '/Root 1 0 R>>\nstartxref\n' + xref + '\n%%EOF';
        push(sb(x));
        return new Blob(parts, { type: 'application/pdf' });
      });
    },
    download: function () {
      var snap = OrderPDF.snap();
      if (!snap || !snap.items || !snap.items.length) { toast('No recent order found'); return; }
      toast('Preparing your order PDF…');
      OrderPDF.build(snap).then(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Order-' + snap.oid + '.pdf';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      }).catch(function () { toast('Could not build the PDF'); });
    }
  };
  function maybeOrderPdf(oid) {
    var P = S.config.pdf || {};
    if (P.enabled === false) return;
    var snap = OrderPDF.snap();
    if (!snap || snap.oid !== oid) return;
    var box = $('#succBox');
    if (box) {
      var d = document.createElement('div'); d.style.marginTop = '10px';
      d.innerHTML = '<button class="btn" style="background:#fff;color:#111;border:1.5px solid #111" onclick="OrderPDF.download()">Download Order PDF 🧾</button>';
      box.appendChild(d);
    }
    var key = 'st_pdfdl_' + oid;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) {}
    setTimeout(function () { OrderPDF.download(); }, 600); // auto-download once
  }

  function viewSuccess(q) {
    var oid = q.oid || '', pm = q.pm || '', cf = q.cf_order || '';
    var el = '<div class="succ" id="succBox"><h1 class="disp">Checking payment…</h1><p>Please wait a moment.</p></div>';
    setTimeout(function () { resolveSuccess(oid, pm, cf); }, 60);
    return el;
  }
  function resolveSuccess(oid, pm, cf) {
    function show(ok, title, sub) {
      var box = $('#succBox'); if (!box) return;
      box.innerHTML = (ok ? '<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5L20 6"/></svg></div>' : '') +
        '<h1 class="disp">' + esc(title) + '</h1><p>' + esc(sub) + '</p>' +
        (oid ? '<div class="oid">Order ID: ' + esc(oid) + '</div>' : '') +
        '<div><a class="btn" href="/">Continue Shopping</a></div>';
    }
    function firePurchase(total) {
      var key = 'st_tracked_' + oid;
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) {}
      // enrich the Purchase event with the ordered products (for Meta/Google ad optimisation)
      var ids = [], contents = [], items = [], numItems = 0;
      try {
        var lo = JSON.parse(localStorage.getItem('st_last_order') || 'null');
        if (lo && lo.oid === oid && lo.items && lo.items.length) {
          lo.items.forEach(function (it) {
            var q = it.qty || 1;
            ids.push(it.slug); numItems += q;
            contents.push({ id: it.slug, quantity: q, item_price: it.price });
            items.push({ item_id: it.slug, item_name: it.name, price: it.price, quantity: q });
          });
          if (!total && lo.total) total = lo.total;
        }
      } catch (e) {}
      track('purchase', { value: total || 0, oid: oid, ids: ids, contents: contents, num_items: numItems, items: items });
    }
    if (pm === 'cod') {
      show(true, 'Order Placed!', 'Pay on delivery. We’ll ship it within 24 hours — details on WhatsApp/SMS.');
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'get', id: oid }) })
        .then(function (r) { return r.json(); }).then(function (o) { firePurchase((o && o.total) || 0); }).catch(function () { firePurchase(0); });
      return;
    }
    if (pm === 'upi') {
      show(true, 'Order Placed!', 'We’ll confirm your UPI payment and ship your order within 24 hours.');
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'get', id: oid }) })
        .then(function (r) { return r.json(); }).then(function (o) { firePurchase((o && o.total) || 0); }).catch(function () { firePurchase(0); });
      return;
    }
    // online payment: verify with server
    fetch('/api/verify-order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oid: oid, cf_order: cf, mode: (S.config.pay && S.config.pay.mode === 'live') ? 'live' : 'test' }) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.status === 'PAID') {
          Cart.clear();
          show(true, 'Payment Successful!', 'Your order is confirmed. We’ll ship it within 24 hours.');
          firePurchase(res.total || 0);
        } else if (res && (res.status === 'ACTIVE' || res.status === 'PENDING')) {
          show(false, 'Payment Pending', 'Your payment hasn’t completed. If money was deducted it will auto-refund; otherwise try again from your cart.');
        } else {
          show(false, 'Payment Failed', 'The payment did not go through. Your cart is saved — you can try again.');
        }
      })
      .catch(function () {
        show(false, 'Could not verify payment', 'If money was deducted, your order will still be processed. Contact support with your Order ID.');
      });
  }

  function viewPage(key) {
    var titles = { about: 'About Us', shipping: 'Shipping', returns: 'Returns & Exchange', contact: 'Contact Us', care: 'Sneaker Care' };
    var custom = (S.customPages || []).find(function (c) { return c.slug === key; });
    var title = custom ? custom.title : titles[key];
    var body = custom ? custom.body : S.pages[key];
    if (body === undefined) return view404();
    return '<div class="page"><h1 class="disp rv in">' + esc(title || key) + '</h1><div class="bd rv in d1">' + esc(body) + '</div></div>';
  }

  function view404() {
    return '<div class="succ"><h1 class="disp">404</h1><p>This page walked off.</p><br><a class="btn" href="/">Back home</a></div>';
  }

  // ---------- hero slider ----------
  function startHero() {
    clearInterval(heroTimer);
    var sec = $('#heroSec'); if (!sec) return;
    var slides = $$('.hero-slide', sec), dots = $$('.hero-dots button', sec);
    if (slides.length < 2) return;
    var cur = 0;
    function go(i) {
      cur = (i + slides.length) % slides.length;
      slides.forEach(function (s, j) { s.classList.toggle('on', j === cur); });
      dots.forEach(function (d, j) { d.classList.toggle('on', j === cur); });
    }
    dots.forEach(function (d) { d.addEventListener('click', function () { go(Number(d.dataset.i)); restart(); }); });
    function restart() { clearInterval(heroTimer); heroTimer = setInterval(function () { go(cur + 1); }, 5200); }
    restart();
  }

  // ---------- router (clean paths: /collection/<slug> for collections, /<product> for a product) ----------
  function parseRoute() {
    var q = {};
    (location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
      if (!kv) return; var a = kv.split('='); q[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || '');
    });
    var raw = (location.pathname || '/').split('/').filter(Boolean);
    var parts;
    if (!raw.length) parts = [];
    else if (raw[0] === 'collection') parts = ['c', decodeURIComponent(raw[1] || 'all')];
    else if (raw[0] === 'checkout') parts = ['checkout'];
    else if (raw[0] === 'upi-pay') parts = ['upipay'];
    else if (raw[0] === 'upi-verify') parts = ['upiverify'];
    else if (raw[0] === 'success') parts = ['success'];
    else if (raw[0] === 'mahadev-admin') parts = ['admin']; // secret admin path
    else if (raw[0] === 'order-admin-mahadev') parts = ['oadmin']; // secret orders dashboard
    else if (raw[0] === 'page') parts = ['page', decodeURIComponent(raw[1] || '')];
    else parts = ['p', decodeURIComponent(raw[0])]; // any other single path segment = a product
    return { parts: parts, q: q };
  }
  // navigate within the SPA without a full page reload
  window.navigate = function (url) {
    if (!url) url = '/';
    if ((location.pathname + location.search) === url) { render(); return; }
    history.pushState({}, '', url);
    render();
  };
  // normalise an admin-entered link: old hash links ('/collection/x', '/x') → clean paths
  function fixLink(v) {
    v = (v == null ? '' : String(v));
    if (/^(https?:|mailto:|tel:)/i.test(v)) return v; // external links untouched
    if (v.indexOf('#') === 0) v = v.slice(1);
    v = v.replace(/^\/c\//, '/collection/').replace(/^\/p\//, '/');
    return v || '/';
  }

  window.render = function () {
    var r = parseRoute(), parts = r.parts;
    var route = parts[0] || '';
    if (route === 'admin') { if (window.Admin) Admin.open(); return; }
    else if (window.Admin && Admin.isOpen && !Admin.previewing) { /* keep admin open unless navigating out */ Admin.close(); }
    // dark page chrome (like Comet's collab pages): header goes dark too
    var darkPage = false, fxP = null;
    if (route === 'p') { var dp = findProduct(parts[1]); darkPage = !!(dp && dp.theme && dp.theme.dark); fxP = dp; }
    document.body.classList.toggle('theme-dark', darkPage);
    // per-product page effect (Maachis sparks / Vault energy edges)
    if (fxP && fxP.theme && fxP.theme.effect && fxP.theme.effect !== 'none') startFx(fxP.theme.effect, fxP.theme.effectColor || (fxP.theme.accent || ''));
    else stopFx();
    var html = '';
    if (!route) html = viewHome();
    else if (route === 'c') html = viewCategory(parts[1] || 'all');
    else if (route === 'p') html = viewProduct(parts[1]);
    else if (route === 'story') { navigate(parts[1] ? '/' + parts[1] : '/'); return; } // story pages removed
    else if (route === 'checkout') html = viewCheckout();
    else if (route === 'upipay') html = viewUpiPay(r.q);
    else if (route === 'upiverify') html = viewUpiVerify(r.q);
    else if (route === 'success') html = viewSuccess(r.q);
    else if (route === 'page') html = viewPage(parts[1]);
    else if (route === 'oadmin') html = viewOrdersAdmin();
    else html = view404();
    document.body.classList.toggle('oa-page', route === 'oadmin');
    $('#view').innerHTML = html;
    window.scrollTo(0, 0);
    observeReveals();
    startHero();
    initReels();
    if (route === 'oadmin' && window.OA) OA.init();
    if (route === 'p') { var _rvsec = $('.ps-ratings'); if (_rvsec && window.RV) RV.init(_rvsec.dataset.rvslug); }
    // themed sparkle: intro shower + gentle ambient rain on a Comet/Vault product page
    if (window.ndStopAmbient) window.ndStopAmbient();
    if (route === 'p' && window.ndShower) {
      var stg = $('.cpd-stage[data-edition]');
      var cinfo = $('.cpd-info');
      var sh = stg ? stg.dataset.edition : (cinfo ? cinfo.dataset.pid : '');
      if (sh) window.ndShower(sh); // one ~3s top-to-bottom sparkle pass on EVERY product page
      setupStickyBuy();
    }
    if (route === 'checkout') CO.totals();
    if (route !== '') track('page_view', {});
  };

  // reels: autoplay each video (muted) while it is on screen, pause when scrolled away
  function initReels() {
    // clean up listeners/observer from a previous render so nothing stacks across SPA navigations
    if (window._reelCleanup) { window._reelCleanup(); window._reelCleanup = null; }
    var row = $('#reelsRow');
    if (!row) return;
    var vids = $$('.reel-vid', row);
    if (!vids.length) return;
    var prevB = $('.reel-nav.prev'), nextB = $('.reel-nav.next');
    var stripVisible = false;
    // only the reels actually on screen (vertically in view AND inside the horizontal strip) load+play
    var update = function () {
      var rr = row.getBoundingClientRect();
      vids.forEach(function (v) {
        var r = v.getBoundingClientRect();
        var onScreen = stripVisible && r.right > rr.left + 24 && r.left < rr.right - 24;
        if (onScreen) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
        else if (!v.paused) { v.pause(); }
      });
      var max = row.scrollWidth - row.clientWidth - 2;
      if (prevB) prevB.classList.toggle('off', row.scrollLeft <= 2);
      if (nextB) nextB.classList.toggle('off', row.scrollLeft >= max || max <= 0);
    };
    if (window._reelObs) window._reelObs.disconnect();
    window._reelObs = new IntersectionObserver(function (entries) {
      stripVisible = entries[0].isIntersecting;
      update();
    }, { threshold: 0.08 });
    window._reelObs.observe(row);
    $$('.reel-nav').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var dir = +btn.getAttribute('data-reeldir') || 1;
        var card = row.querySelector('.reel-card');
        var step = card ? card.getBoundingClientRect().width + 16 : row.clientWidth * 0.8;
        row.scrollBy({ left: dir * step, behavior: 'smooth' });
      });
    });
    row.addEventListener('scroll', update, { passive: true });
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window._reelCleanup = function () {
      if (window._reelObs) { window._reelObs.disconnect(); window._reelObs = null; }
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
    setTimeout(update, 80);
  }

  // reviews: 5-per-page pagination + a customer "write a review" form (stored per-device)
  window.RV = {
    PER: 5, state: null, formRating: 5,
    load: function (slug) { try { return JSON.parse(localStorage.getItem('st_rv_' + slug) || '[]'); } catch (e) { return []; } },
    save: function (slug, arr) { try { localStorage.setItem('st_rv_' + slug, JSON.stringify(arr)); } catch (e) {} },
    init: function (slug) {
      var p = findProduct(slug); if (!p) return;
      RV.state = { slug: slug, list: RV.load(slug).concat(reviewsFor(p)), page: 1 };
      RV.formRating = 5; RV.render();
    },
    render: function () {
      var st = RV.state; if (!st) return;
      var list = $('#rvList'), pager = $('#rvPager'); if (!list) return;
      var pages = Math.max(1, Math.ceil(st.list.length / RV.PER));
      if (st.page > pages) st.page = pages;
      var start = (st.page - 1) * RV.PER;
      list.innerHTML = st.list.slice(start, start + RV.PER).map(function (r) {
        return '<div class="rt-item"><div class="st">' + starRow(r.rating) + '</div><div class="nm">' + esc(r.name) + '</div><div class="by">' + (r.mine ? 'Customer review' : 'Verified buyer') + '</div><p>' + esc(r.text) + '</p></div>';
      }).join('');
      if (pager) pager.innerHTML = RV.pager(st.page, pages);
      var cn = $('#rvCountNum'); if (cn) cn.textContent = st.list.length;
    },
    pager: function (cur, pages) {
      if (pages <= 1) return '';
      var h = '<button class="rv-pg" ' + (cur <= 1 ? 'disabled' : '') + ' onclick="RV.go(' + (cur - 1) + ')" aria-label="Previous">‹</button>';
      var a = Math.max(1, cur - 2), b = Math.min(pages, cur + 2), seq = [];
      if (a > 1) { seq.push(1); if (a > 2) seq.push('…'); }
      for (var i = a; i <= b; i++) seq.push(i);
      if (b < pages) { if (b < pages - 1) seq.push('…'); seq.push(pages); }
      seq.forEach(function (x) { h += (x === '…') ? '<span class="rv-dots">…</span>' : '<button class="rv-pg' + (x === cur ? ' on' : '') + '" onclick="RV.go(' + x + ')">' + x + '</button>'; });
      h += '<button class="rv-pg" ' + (cur >= pages ? 'disabled' : '') + ' onclick="RV.go(' + (cur + 1) + ')" aria-label="Next">›</button>';
      return h;
    },
    go: function (n) { if (!RV.state) return; RV.state.page = n; RV.render(); var sec = $('.ps-ratings'); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    toggleForm: function () { var f = $('#rvForm'); if (f) f.classList.toggle('open'); },
    setStar: function (n) { RV.formRating = n; $$('#rvStars .rv-star').forEach(function (b) { b.classList.toggle('on', (+b.dataset.n) <= n); }); },
    submit: function (e) {
      e.preventDefault();
      if (!RV.state) return false;
      var text = (($('#rvText') || {}).value || '').trim();
      if (!text) { toast('Please write your review first'); return false; }
      var name = (($('#rvName') || {}).value || '').trim() || 'Anonymous';
      var rev = { name: name, rating: RV.formRating || 5, text: text, mine: true };
      var mine = RV.load(RV.state.slug); mine.unshift(rev); RV.save(RV.state.slug, mine);
      RV.state.list.unshift(rev); RV.state.page = 1; RV.render();
      if ($('#rvName')) $('#rvName').value = ''; if ($('#rvText')) $('#rvText').value = '';
      RV.setStar(5); RV.toggleForm();
      toast('Thanks! Your review is posted.');
      return false;
    }
  };

  // ---------- Orders dashboard (secret: /order-admin-mahadev) ----------
  function viewOrdersAdmin() { return '<div class="oa" id="oaRoot"><div class="oa-load">Loading dashboard…</div></div>'; }
  var OA_CONFIRMED = { paid: 1, cod: 1, packed: 1, shipped: 1, delivered: 1 };
  window.OA = {
    orders: [], spend: null,
    pw: function () { try { return sessionStorage.getItem('st_admin_pw') || ''; } catch (e) { return ''; } },
    fmtCur: function (n, cur) { n = Number(n || 0); return (!cur || cur === 'INR') ? money(Math.round(n)) : (cur + ' ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })); },
    init: function () {
      if (sessionStorage.getItem('st_admin') !== '1' || !OA.pw()) { OA.gate(); return; }
      OA.load();
    },
    gate: function () {
      var root = $('#oaRoot'); if (!root) return;
      root.innerHTML = '<div class="oa-gate"><h1>Orders Dashboard</h1><p>Enter admin password to continue</p>' +
        '<input id="oaPw" type="password" placeholder="Admin password" onkeydown="if(event.key===\'Enter\')OA.auth()">' +
        '<button class="btn" onclick="OA.auth()">Enter →</button></div>';
      setTimeout(function () { var i = $('#oaPw'); if (i) i.focus(); }, 50);
    },
    auth: function () {
      var v = (($('#oaPw') || {}).value || '');
      if (!v) { toast('Enter password'); return; }
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': v }, body: JSON.stringify({ action: 'verify' }) })
        .then(function (r) { return r.json().then(function (j) { return r.ok && j && j.ok; }, function () { return false; }); })
        .then(function (ok) {
          if (ok) { try { sessionStorage.setItem('st_admin_pw', v); } catch (e) {} sessionStorage.setItem('st_admin', '1'); OA.load(); }
          else toast('Wrong password');
        })
        .catch(function () { toast('Could not verify — check your connection.'); });
    },
    load: function () {
      var root = $('#oaRoot'); if (root) root.innerHTML = '<div class="oa-load">Loading orders…</div>';
      fetch('/api/orders', { headers: { 'x-admin-password': OA.pw() } })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.error) { if (/password/i.test(res.error)) { sessionStorage.removeItem('st_admin'); OA.gate(); toast('Wrong password'); return; } }
          OA.orders = (res && res.orders) || [];
          OA.render(); OA.loadSpend();
        })
        .catch(function () { var rt = $('#oaRoot'); if (rt) rt.innerHTML = '<div class="oa-load">Could not load orders. (Orders live on the deployed Vercel site + Redis.)</div>'; });
    },
    loadSpend: function () {
      fetch('/api/meta-spend', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': OA.pw() }, body: '{}' })
        .then(function (r) { return r.json(); }).then(function (res) { OA.spend = res; OA.renderSpend(); }).catch(function () {});
    },
    stats: function () {
      var os = OA.orders, now = new Date(), sod = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      var d7 = sod - 6 * 864e5, d30 = sod - 29 * 864e5;
      var conf = os.filter(function (o) { return OA_CONFIRMED[o.status]; }); // only paid / confirmed orders
      var rev = function (list) { return list.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0); };
      var inRange = function (list, from) { return list.filter(function (o) { return (o.ts || 0) >= from; }); };
      return {
        confList: conf, total: conf.length, hidden: os.length - conf.length, revenue: rev(conf),
        todayC: inRange(conf, sod).length, todayR: rev(inRange(conf, sod)),
        wkC: inRange(conf, d7).length, wkR: rev(inRange(conf, d7)),
        moR: rev(inRange(conf, d30)),
        aov: conf.length ? Math.round(rev(conf) / conf.length) : 0
      };
    },
    daily: function () {
      var now = new Date(), days = [];
      for (var i = 13; i >= 0; i--) {
        var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        var from = d.getTime(), to = from + 864e5;
        var conf = OA.orders.filter(function (o) { return OA_CONFIRMED[o.status] && (o.ts || 0) >= from && (o.ts || 0) < to; });
        days.push({ label: d.getDate() + '/' + (d.getMonth() + 1), count: conf.length, rev: conf.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0) });
      }
      return days;
    },
    render: function () {
      var root = $('#oaRoot'); if (!root) return;
      var st = OA.stats(), dd = OA.daily(), maxR = Math.max(1, Math.max.apply(null, dd.map(function (d) { return d.rev; })));
      var card = function (n, l, sub) { return '<div class="oa-card"><div class="oa-n">' + n + '</div><div class="oa-l">' + l + '</div>' + (sub ? '<div class="oa-sub">' + sub + '</div>' : '') + '</div>'; };
      var badge = function (s) { var m = { paid: 'ok', delivered: 'ok', cod: 'cod', shipped: 'cod', packed: 'pend', pending: 'pend', cancelled: 'bad', failed: 'bad' }; return '<span class="oa-badge ' + (m[s] || 'pend') + '">' + esc(s) + '</span>'; };
      var html = '<div class="oa-top"><div><h1>Orders Dashboard</h1><div class="oa-top-sub">STRIDE · live orders &amp; revenue</div></div>' +
        '<div class="oa-top-act"><button class="oa-btn" onclick="OA.load();toast(\'Refreshing…\')">↻ Refresh</button>' +
        '<a class="oa-btn" href="/">← Store</a></div></div>';
      html += '<div class="oa-cards">' +
        card(st.total, 'Paid Orders', st.hidden ? st.hidden + ' incomplete hidden' : 'all confirmed') +
        card(money(st.revenue), 'Total Revenue', st.total + ' orders') +
        card(st.todayC, 'Today\'s Orders', money(st.todayR) + ' today') +
        card(money(st.wkR), 'Revenue · 7 days', st.wkC + ' orders') +
        card(money(st.aov), 'Avg Order Value') +
        card(money(st.moR), 'Revenue · 30 days') + '</div>';
      // daily chart
      html += '<div class="oa-panel"><div class="oa-ph"><h2>Daily revenue · last 14 days</h2></div><div class="oa-chart">' +
        dd.map(function (d) {
          return '<div class="oa-bar-wrap" title="' + d.label + ': ' + money(d.rev) + ' · ' + d.count + ' orders"><div class="oa-bar" style="height:' + Math.round(d.rev / maxR * 100) + '%"></div><div class="oa-bl">' + d.label + '</div></div>';
        }).join('') + '</div></div>';
      // meta ads card (filled by renderSpend)
      html += '<div class="oa-panel" id="oaMeta"><div class="oa-ph"><h2>Meta Ads spend</h2></div><div class="oa-load sm">Loading spend…</div></div>';
      // orders table — only PAID / confirmed orders (pending/abandoned are hidden)
      html += '<div class="oa-panel"><div class="oa-ph"><h2>Paid orders (' + st.confList.length + ')</h2>' + (st.hidden ? '<span class="oa-dim">' + st.hidden + ' incomplete/abandoned hidden</span>' : '') + '</div>';
      if (st.confList.length) {
        html += '<div class="oa-tscroll"><table class="oa-table"><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Pay</th><th>Status</th></tr>' +
          st.confList.map(function (o) {
            var c = o.customer || {};
            return '<tr><td><b>' + esc(o.id) + '</b><div class="oa-dim">' + new Date(o.ts).toLocaleString('en-IN') + '</div></td>' +
              '<td><b>' + esc(c.name || '—') + '</b><div><a href="tel:' + esc(c.phone || '') + '">' + esc(c.phone || '') + '</a></div><div class="oa-dim">' + esc([c.address, c.city, c.state, c.pin].filter(Boolean).join(', ')) + '</div></td>' +
              '<td class="oa-items">' + (o.items || []).map(function (i) { return esc(i.name) + ' <span class="oa-dim">(' + esc(i.size) + ') ×' + i.qty + '</span>'; }).join('<br>') + '</td>' +
              '<td><b>' + money(o.total) + '</b></td>' +
              '<td>' + esc(o.payMethod === 'cod' ? 'COD' : 'Online') + '</td>' +
              '<td>' + badge(o.status) + '<select class="oa-sel" onchange="OA.setStatus(\'' + esc(o.id) + '\',this.value)">' +
              ['pending', 'paid', 'cod', 'packed', 'shipped', 'delivered', 'cancelled', 'failed'].map(function (s) { return '<option' + (o.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
              '</select></td></tr>';
          }).join('') + '</table></div>';
      } else { html += '<p class="oa-empty">No paid orders yet.' + (st.hidden ? ' (' + st.hidden + ' incomplete/abandoned checkout' + (st.hidden > 1 ? 's' : '') + ' not shown.)' : ' They appear here the moment a payment succeeds.') + '</p>'; }
      html += '</div>';
      root.innerHTML = html;
      if (OA.spend) OA.renderSpend();
    },
    renderSpend: function () {
      var box = $('#oaMeta'); if (!box) return;
      var sp = OA.spend, st = OA.stats();
      var head = '<div class="oa-ph"><h2>Meta Ads spend</h2></div>';
      var form = '<form class="oa-metaform" onsubmit="return OA.saveMeta(event)">' +
        '<input id="oaAct" placeholder="Ad Account ID (numbers only)" value="' + esc((S.config.meta && S.config.meta.adAccount) || '') + '">' +
        '<input id="oaTok" type="password" placeholder="Access token (ads_read) — leave blank to keep">' +
        '<button class="oa-btn solid" type="submit">Save</button></form>' +
        '<div class="oa-metahint">Needs a Meta access token with <b>ads_read</b> + your numeric Ad Account ID (from Events/Ads Manager). The token is stored securely server-side and never shown again.</div>';
      var body;
      if (!sp || !sp.ok && !sp.configured) { body = '<div class="oa-metamsg">Add your Meta Ad Account + token below to see ad spend.</div>'; }
      else if (sp.configured === false) { body = '<div class="oa-metamsg">Not configured yet — add your Meta Ad Account + token below.</div>'; }
      else if (sp.error) { body = '<div class="oa-metamsg err">Meta error: ' + esc(sp.error) + '</div>'; }
      else {
        var cur = sp.currency || 'INR';
        var roas = sp.last30 > 0 ? (st.moR / sp.last30) : 0;
        var c = function (n, l) { return '<div class="oa-card sm"><div class="oa-n">' + n + '</div><div class="oa-l">' + l + '</div></div>'; };
        body = '<div class="oa-acct">Account: <b>' + esc(sp.account || '') + '</b></div><div class="oa-cards">' +
          c(OA.fmtCur(sp.today, cur), 'Spent today') +
          c(OA.fmtCur(sp.last7, cur), 'Spent · 7 days') +
          c(OA.fmtCur(sp.last30, cur), 'Spent · 30 days') +
          c(OA.fmtCur(sp.lifetime, cur), 'Spent · lifetime') +
          c((roas ? roas.toFixed(2) + '×' : '—'), 'ROAS · 30d (rev÷spend)') + '</div>';
      }
      box.innerHTML = head + body + form;
    },
    saveMeta: function (e) {
      e.preventDefault();
      var act = (($('#oaAct') || {}).value || '').replace(/[^0-9]/g, '');
      var tok = (($('#oaTok') || {}).value || '').trim();
      fetch('/api/settings').then(function (r) { return r.json(); }).then(function (obj) {
        obj = obj || {}; obj.config = obj.config || {}; obj.config.meta = obj.config.meta || {};
        obj.config.meta.adAccount = act;
        obj.config.meta.token = tok; // blank keeps the existing one (server preserves)
        delete obj._ts;
        return fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': OA.pw() }, body: JSON.stringify({ data: obj }) });
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (res && res.ok) { if (!S.config.meta) S.config.meta = {}; S.config.meta.adAccount = act; toast('Meta settings saved'); OA.loadSpend(); }
        else { toast((res && res.error) || 'Could not save'); }
      }).catch(function () { toast('Could not save'); });
      return false;
    },
    setStatus: function (id, status) {
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': OA.pw() }, body: JSON.stringify({ action: 'update', id: id, status: status }) })
        .then(function (r) { return r.json(); }).then(function (res) {
          if (res && res.ok) { var o = OA.orders.filter(function (x) { return x.id === id; })[0]; if (o) o.status = status; OA.render(); toast('Updated'); }
          else { toast((res && res.error) || 'Could not update'); }
        }).catch(function () { toast('Could not update'); });
    }
  };

  // sticky quick-buy bar: visible only once the inline Add-to-Cart row scrolls up out of view
  var stickyObserver = null;
  function setupStickyBuy() {
    var sticky = $('#pdSticky');
    var anchor = $('.cbtn-buy') || $('.pd-buyrow'); // bottom of the inline buy area (Buy It Now)
    if (stickyObserver) { stickyObserver.disconnect(); stickyObserver = null; }
    if (!sticky || !anchor) return;
    stickyObserver = new IntersectionObserver(function (entries) {
      var e = entries[0];
      // show sticky whenever the inline buy area isn't on screen — both at the top (not scrolled to yet) and after scrolling past it
      var show = !e.isIntersecting;
      sticky.classList.toggle('show', show);
      sticky.setAttribute('aria-hidden', show ? 'false' : 'true');
    }, { threshold: 0 });
    stickyObserver.observe(anchor);
  }

  window.rerender = function () { UI.renderChrome(); render(); };

  // ---------- images folder (images/...) — drop a correctly-named file and it's used automatically ----------
  // A file only replaces PLACEHOLDER art (or empty slots), never a photo you uploaded in Admin.
  function isPh(u) { return !u || String(u).indexOf('data:image/svg') === 0; }
  function fileImages() {
    if (location.protocol === 'file:') return;
    var tried = {}; try { tried = JSON.parse(sessionStorage.getItem('st_fileimg') || '{}'); } catch (e) {}
    var jobs = [], applied = false;
    function probe(u) {
      return new Promise(function (res) { var im = new Image(); im.onload = function () { res(true); }; im.onerror = function () { res(false); }; im.src = u; });
    }
    function cand(base, apply) {
      ['jpg', 'png', 'webp'].forEach(function (ext) {
        var u = base + '.' + ext;
        if (tried[u] === 0) return;
        if (tried[u] === 1) { apply(u); applied = true; return; }
        jobs.push(probe(u).then(function (ok) { tried[u] = ok ? 1 : 0; if (ok) { apply(u); applied = true; } }));
      });
    }
    if (isPh(S.config.logo)) cand('images/logo/logo', function (u) { S.config.logo = u; });
    S.banners.forEach(function (b, i) {
      if (isPh(b.img)) cand('images/banners/banner-' + (i + 1), function (u) { b.img = u; });
      if (isPh(b.imgMobile)) cand('images/banners/banner-' + (i + 1) + '-mobile', function (u) { b.imgMobile = u; });
    });
    S.categories.forEach(function (ct) { if (isPh(ct.img)) cand('images/categories/' + ct.slug, function (u) { ct.img = u; }); });
    S.products.forEach(function (p) {
      for (var k = 0; k < 6; k++) {
        (function (k2) {
          if (p.images[k2] !== undefined && !isPh(p.images[k2])) return;
          cand('images/products/' + p.slug + '-' + (k2 + 1), function (u) { p.images[k2] = u; });
        })(k);
      }
      p.images = p.images.filter(function (x) { return x !== undefined; });
    });
    Promise.all(jobs).then(function () {
      try { sessionStorage.setItem('st_fileimg', JSON.stringify(tried)); } catch (e) {}
      S.products.forEach(function (p) { p.images = p.images.filter(function (x) { return x !== undefined; }); });
      if (applied && jobs.length) rerender();
    });
  }
  window.fileImages = fileImages;

  // ---------- boot ----------
  function boot() {
    loadCache();
    UI.renderChrome();
    UI.cartBadge();
    render();
    injectPixels();
    $('#burgerBtn').addEventListener('click', function () { UI.menu(true); });
    var _cb = $('#cartBtn'); if (_cb) _cb.addEventListener('click', function () { UI.cart(true); });
    window.addEventListener('popstate', render);
    window.addEventListener('pageshow', function () { UpiPay.syncFlow(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') UpiPay.syncFlow(); });
    // intercept clicks on internal links so they use the SPA router (no full reload)
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) !== '/' || href.charAt(1) === '/') return; // only same-site root-relative links
      if (a.target && a.target !== '' && a.target !== '_self') return;
      if (a.hasAttribute('download')) return;
      e.preventDefault();
      navigate(href);
    });
    window.addEventListener('scroll', function () { $('#hdr').classList.toggle('scrolled', window.scrollY > 10); }, { passive: true });
    // secret admin: tap/click logo 7 times
    var taps = 0, tapT;
    $('#logoEl').addEventListener('click', function () {
      taps++; clearTimeout(tapT); tapT = setTimeout(function () { taps = 0; }, 1800);
      if (taps >= 7) { taps = 0; navigate('/mahadev-admin'); }
    });
    setTimeout(function () { $('#loader').classList.add('off'); }, 350);
    // live settings from server
    fetch('/api/settings', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        window.SERVER_OK = true;
        if (data && data.config) { applyServerSettings(data); rerender(); }
        injectPixels();
        fileImages();
      })
      .catch(function () { /* offline / local file — defaults + cache are used */ fileImages(); });
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
