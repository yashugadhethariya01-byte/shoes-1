/* ============================================================
   ADMIN PANEL — open with #/admin (or tap the logo 7 times).
   Edits the live store state (S); Publish saves it to the server
   so every visitor sees it (/api/settings + Vercel Redis).
   ============================================================ */
(function () {
  'use strict';
  var DRAFT_KEY = ST_KEYS.DRAFT;

  // The admin password is never shipped to the browser. The password the admin types at
  // login is verified server-side and kept only for this tab (sessionStorage), then sent
  // as the x-admin-password header on admin API calls.
  function admPW() { try { return sessionStorage.getItem('st_admin_pw') || ''; } catch (e) { return ''; } }

  window.Admin = {
    isOpen: false, previewing: false, tab: 'orders', cur: null, orders: [], logged: false,

    // ---------- open / auth ----------
    open: function () {
      Admin.isOpen = true; Admin.previewing = false;
      Admin.logged = sessionStorage.getItem('st_admin') === '1' && !!admPW();
      if (!Admin.logged) return Admin.renderLogin();
      Admin.restoreDraft();
      Admin.render();
      Admin.loadOrders();
    },
    close: function () {
      Admin.isOpen = false;
      $('#adminRoot').innerHTML = '';
    },
    exit: function () { Admin.close(); navigate('/'); rerender(); },
    logout: function () { sessionStorage.removeItem('st_admin'); try { sessionStorage.removeItem('st_admin_pw'); } catch (e) {} Admin.exit(); },
    renderLogin: function () {
      $('#adminRoot').innerHTML =
        '<div class="adm"><div class="adm-login"><div class="card">' +
        '<h1>Admin</h1><p>Enter your admin password to manage the store.</p>' +
        '<div class="af"><label>Password</label><input type="password" id="admPass" onkeydown="if(event.key===\'Enter\')Admin.login()"></div>' +
        '<div id="admLoginErr"></div>' +
        '<button class="abtn" style="width:100%;justify-content:center" onclick="Admin.login()">Login</button>' +
        '<p style="font-size:11.5px;color:#999;margin-top:14px">Password is verified securely on the server.</p>' +
        '<br><button class="abtn ghost" style="width:100%;justify-content:center" onclick="Admin.exit()">\u2190 Back to store</button>' +
        '</div></div></div>';
      setTimeout(function () { var el = $('#admPass'); if (el) el.focus(); }, 50);
    },
    login: function () {
      var p = ($('#admPass').value || '');
      var showErr = function (m) { var e = $('#admLoginErr'); if (e) e.innerHTML = '<div class="err">' + m + '</div>'; };
      showErr('');
      if (!p) { showErr('Enter password.'); return; }
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': p }, body: JSON.stringify({ action: 'verify' }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok && j && j.ok, err: j && j.error }; }, function () { return { ok: false }; }); })
        .then(function (res) {
          if (res.ok) {
            try { sessionStorage.setItem('st_admin_pw', p); } catch (e) {}
            sessionStorage.setItem('st_admin', '1'); Admin.logged = true;
            Admin.restoreDraft(); Admin.render(); Admin.loadOrders();
          } else { showErr(res.err || 'Wrong password.'); }
        })
        .catch(function () { showErr('Could not verify — check your connection.'); });
    },

    // ---------- draft ----------
    draft: function () {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(S)); } catch (e) {}
      var st = $('#saveStatus');
      if (st) st.innerHTML = 'Draft saved on this device \u2022 <b class="warn">Not published yet</b>';
    },
    restoreDraft: function () {
      try {
        var d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
        if (d && d.config) { window.S = deepMerge(window.DEFAULT_STORE, d); }
      } catch (e) {}
    },
    discardDraft: function () {
      if (!confirm('Discard unsaved changes and reload the published version?')) return;
      localStorage.removeItem(DRAFT_KEY);
      location.reload();
    },

    // ---------- generic state setters ----------
    set: function (path, val) {
      var toks = path.split('.'), o = S;
      for (var i = 0; i < toks.length - 1; i++) o = o[toks[i]];
      o[toks[toks.length - 1]] = val;
      Admin.draft();
    },
    setN: function (path, val) { Admin.set(path, Number(val) || 0); },
    setB: function (path, el) { Admin.set(path, !!el.checked); },
    setCur: function (key, val) { Admin.cur[key] = val; Admin.draft(); },
    setCurN: function (key, val) { Admin.cur[key] = Number(val) || 0; Admin.draft(); },
    setSub: function (obj, key, val) { (Admin.cur[obj] = Admin.cur[obj] || {})[key] = val; Admin.draft(); },

    // ---------- images ----------
    imgFile: function (input, done) {
      var f = input.files && input.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var src = rd.result;
        var img = new Image();
        img.onload = function () {
          var max = 1400, w = img.width, h = img.height;
          if (w > max || h > max) { var sc = max / Math.max(w, h); w = Math.round(w * sc); h = Math.round(h * sc); }
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          var isPng = /png/i.test(f.type) && f.size < 300000;
          var data = isPng ? src : cv.toDataURL('image/jpeg', 0.82);
          Admin.storeImg(data, done);
        };
        img.src = src;
      };
      rd.readAsDataURL(f);
      input.value = '';
    },
    storeImg: function (dataUrl, done) {
      toast('Uploading image\u2026');
      if (!window.SERVER_OK) { done(dataUrl); toast('Image added (stored inside settings \u2014 publish from the live site to use server storage)'); return; }
      fetch('/api/image', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': admPW() }, body: JSON.stringify({ data: dataUrl }) })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.url) { done(res.url); toast('Image uploaded'); }
          else { done(dataUrl); toast('Server storage unavailable \u2014 image embedded'); }
        })
        .catch(function () { done(dataUrl); toast('Server storage unavailable \u2014 image embedded'); });
    },
    imgToPath: function (input, path) { Admin.imgFile(input, function (url) { Admin.set(path, url); Admin.render(); }); },
    imgToCur: function (input, key) { Admin.imgFile(input, function (url) { Admin.cur[key] = url; Admin.draft(); Admin.render(); }); },
    imgToCurArr: function (input, key, idx) {
      Admin.imgFile(input, function (url) {
        if (idx == null) Admin.cur[key].push(url); else Admin.cur[key][idx] = url;
        Admin.draft(); Admin.render();
      });
    },

    // ---------- arrays ----------
    move: function (arrPath, idx, dir) {
      var arr = Admin.resolve(arrPath);
      var j = idx + dir; if (j < 0 || j >= arr.length) return;
      var t = arr[idx]; arr[idx] = arr[j]; arr[j] = t;
      Admin.draft(); Admin.render();
    },
    del: function (arrPath, idx, label) {
      if (!confirm('Delete this ' + (label || 'item') + '?')) return;
      Admin.resolve(arrPath).splice(idx, 1);
      Admin.draft(); Admin.render();
    },
    resolve: function (path) {
      var toks = path.split('.'), o = S;
      toks.forEach(function (t) { o = o[t]; });
      return o;
    },

    // ---------- publish ----------
    publish: function () {
      var btn = $('#pubBtn'); btn.disabled = true; btn.textContent = 'Publishing\u2026';
      var payload = JSON.stringify({ data: S });
      var kb = Math.round(payload.length / 1024);
      fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': admPW() }, body: payload })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          btn.disabled = false; btn.textContent = 'Publish to Live Site';
          if (res.ok && res.j && res.j.ok) {
            localStorage.removeItem(DRAFT_KEY);
            try { var pub = deepCopy(S); if (pub.config && pub.config.pay) pub.config.pay.secret = ''; localStorage.setItem(ST_KEYS.CACHE, JSON.stringify(pub)); } catch (e) {}
            $('#saveStatus').innerHTML = '<b style="color:#0a7d33">\u2713 Published!</b> Every visitor now sees this version. (' + kb + ' KB)';
            toast('Published to live site');
            UI.renderChrome(); // reflect name/logo/announcement changes behind the panel
          } else {
            var msg = (res.j && res.j.error) || 'Could not publish.';
            $('#saveStatus').innerHTML = '<b class="warn">' + esc(msg) + '</b>';
            alert('Publish failed: ' + msg + (kb > 900 ? '\n\nYour settings are ' + kb + ' KB — if the limit is the problem, use fewer embedded images (upload images on the live site so they use server storage, or use image URLs).' : ''));
          }
        })
        .catch(function () {
          btn.disabled = false; btn.textContent = 'Publish to Live Site';
          var msg = window.SERVER_OK ? 'Network error.' : 'No server found. Publishing works on your deployed Vercel site (with Redis storage connected).';
          $('#saveStatus').innerHTML = '<b class="warn">' + esc(msg) + '</b>';
          alert(msg);
        });
    },
    preview: function () {
      Admin.previewing = true;
      $('#adminRoot').innerHTML = '<button class="abtn hl" style="position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:600;box-shadow:0 10px 30px rgba(0,0,0,.25)" onclick="navigate(\'/mahadev-admin\');Admin.open()">\u2190 Back to Admin</button>';
      navigate('/');
      rerender();
    },

    // ---------- orders ----------
    loadOrders: function () {
      fetch('/api/orders', { headers: { 'x-admin-password': admPW() } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (res) { if (res && res.orders) { Admin.orders = res.orders; if (Admin.tab === 'orders') Admin.render(); } })
        .catch(function () {});
    },
    setOrderStatus: function (id, status) {
      fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-password': admPW() }, body: JSON.stringify({ action: 'update', id: id, status: status }) })
        .then(function () { toast('Order updated'); Admin.loadOrders(); });
    },

    // ---------- navigation ----------
    go: function (tab) { Admin.tab = tab; Admin.cur = null; Admin.render(); if (tab === 'orders') Admin.loadOrders(); },

    // ======================================================
    // RENDER
    // ======================================================
    render: function () {
      var tabs = [
        ['orders', 'Orders'], ['products', 'Products'], ['categories', 'Categories'],
        ['banners', 'Hero Banners'], ['home', 'Homepage Layout'], ['reviews', 'Reviews'],
        ['brand', 'Brand & Logo'], ['pages', 'Pages'], ['pay', 'Payments (Cashfree)'],
        ['marketing', 'Meta & Google Pixels'], ['shipping', 'Shipping & Account']
      ];
      var nav = tabs.map(function (t) {
        return '<button class="' + (Admin.tab === t[0] ? 'on' : '') + '" onclick="Admin.go(\'' + t[0] + '\')">' + t[1] + '</button>';
      }).join('');
      var body = '';
      try { body = Admin['tab_' + Admin.tab](); } catch (e) { body = '<div class="acard">Error: ' + esc(e.message) + '</div>'; }
      $('#adminRoot').innerHTML =
        '<div class="adm"><div class="adm-shell">' +
        '<aside class="adm-side"><div class="lg">' + esc(S.config.name) + ' <span>/ admin</span></div><nav class="adm-nav">' + nav + '</nav>' +
        '<div class="out"><button class="abtn ghost sm" style="width:100%;justify-content:center;margin-bottom:6px" onclick="Admin.preview()">\uD83D\uDC41 Preview Store</button>' +
        '<button class="abtn ghost sm" style="width:100%;justify-content:center" onclick="Admin.logout()">Logout</button></div></aside>' +
        '<div class="adm-main">' +
        '<div class="adm-mobile-nav">' + nav + '</div>' +
        '<div class="adm-topbar"><h2>' + (tabs.find(function (t) { return t[0] === Admin.tab; }) || ['', Admin.tab])[1] + '</h2>' +
        '<div style="display:flex;gap:8px"><button class="abtn ghost sm" onclick="Admin.preview()">Preview</button><button class="abtn ghost sm" onclick="Admin.exit()">Exit</button></div></div>' +
        body +
        '</div></div>' +
        '<div class="adm-savebar"><div class="st" id="saveStatus">' + (localStorage.getItem(DRAFT_KEY) ? 'You have unpublished changes.' : 'All changes published.') + '</div>' +
        '<div style="display:flex;gap:8px"><button class="abtn ghost sm" onclick="Admin.discardDraft()">Discard changes</button>' +
        '<button class="abtn hl" id="pubBtn" onclick="Admin.publish()">Publish to Live Site</button></div></div>' +
        '</div>';
    },

    // ---------- field helpers ----------
    F: function (label, path, opts) {
      opts = opts || {};
      var val = Admin.resolve(path);
      if (opts.type === 'textarea') return '<div class="af"><label>' + label + '</label><textarea oninput="Admin.set(\'' + path + '\',this.value)">' + esc(val) + '</textarea>' + (opts.note ? '<div class="note">' + opts.note + '</div>' : '') + '</div>';
      if (opts.type === 'number') return '<div class="af"><label>' + label + '</label><input type="number" value="' + esc(val) + '" oninput="Admin.setN(\'' + path + '\',this.value)">' + (opts.note ? '<div class="note">' + opts.note + '</div>' : '') + '</div>';
      if (opts.type === 'select') return '<div class="af"><label>' + label + '</label><select onchange="Admin.set(\'' + path + '\',this.value)">' + opts.options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (val === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
      if (opts.type === 'check') return '<div class="af" style="display:flex;align-items:center;gap:10px"><label class="switch"><input type="checkbox" ' + (val ? 'checked' : '') + ' onchange="Admin.setB(\'' + path + '\',this)"><span class="tr"></span></label><label style="margin:0">' + label + '</label></div>';
      return '<div class="af"><label>' + label + '</label><input type="' + (opts.type || 'text') + '" value="' + esc(val) + '" placeholder="' + esc(opts.ph || '') + '"' + (opts.disabled ? ' disabled style="opacity:.55;cursor:not-allowed"' : ' oninput="Admin.set(\'' + path + '\',this.value)"') + '>' + (opts.note ? '<div class="note">' + opts.note + '</div>' : '') + '</div>';
    },
    IMG: function (label, path) {
      var val = Admin.resolve(path);
      var id = 'if_' + path.replace(/\./g, '_');
      return '<div class="af"><label>' + label + '</label><div class="imgpick">' +
        (val ? '<img class="pv" src="' + esc(val) + '">' : '<div class="pvph">none</div>') +
        '<label class="abtn ghost sm" style="cursor:pointer">Upload<input type="file" accept="image/*" style="display:none" onchange="Admin.imgToPath(this,\'' + path + '\')"></label>' +
        (val ? '<button class="abtn ghost sm" onclick="Admin.set(\'' + path + '\',\'\');Admin.render()">Remove</button>' : '') +
        '<input id="' + id + '" type="text" placeholder="\u2026or paste an image URL" style="flex:1;min-width:160px;padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px" value="' + (val && val.length < 500 ? esc(val) : '') + '" onchange="Admin.set(\'' + path + '\',this.value);Admin.render()">' +
        '</div></div>';
    },
    FC: function (label, key, opts) { // field bound to Admin.cur
      opts = opts || {};
      var val = Admin.cur[key];
      if (opts.type === 'textarea') return '<div class="af"><label>' + label + '</label><textarea oninput="Admin.setCur(\'' + key + '\',this.value)">' + esc(val) + '</textarea></div>';
      if (opts.type === 'number') return '<div class="af"><label>' + label + '</label><input type="number" value="' + esc(val) + '" oninput="Admin.setCurN(\'' + key + '\',this.value)"></div>';
      if (opts.type === 'select') return '<div class="af"><label>' + label + '</label><select onchange="Admin.setCur(\'' + key + '\',this.value)">' + opts.options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (val === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
      if (opts.type === 'check') return '<div class="af" style="display:flex;align-items:center;gap:10px"><label class="switch"><input type="checkbox" ' + (val ? 'checked' : '') + ' onchange="Admin.cur[\'' + key + '\']=this.checked;Admin.draft()"><span class="tr"></span></label><label style="margin:0">' + label + '</label></div>';
      return '<div class="af"><label>' + label + '</label><input type="text" value="' + esc(val) + '" placeholder="' + esc(opts.ph || '') + '" oninput="Admin.setCur(\'' + key + '\',this.value)">' + (opts.note ? '<div class="note">' + opts.note + '</div>' : '') + '</div>';
    },

    // ======================================================
    // TABS
    // ======================================================
    tab_orders: function () {
      var os = Admin.orders || [];
      var paid = os.filter(function (o) { return o.status === 'paid' || o.status === 'cod' || o.status === 'shipped' || o.status === 'delivered' || o.status === 'packed'; });
      var rev = paid.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0);
      var stat = function (n, l) { return '<div class="acard" style="flex:1;min-width:140px;margin:0"><div style="font-size:26px;font-weight:800">' + n + '</div><div style="font-size:12px;color:#888;text-transform:uppercase;letter-spacing:.08em">' + l + '</div></div>'; };
      var badge = function (st) {
        var m = { paid: 'ok', delivered: 'ok', pending: 'pend', packed: 'pend', shipped: 'cod', cod: 'cod', cancelled: 'bad', failed: 'bad' };
        return '<span class="badge-st ' + (m[st] || 'pend') + '">' + esc(st) + '</span>';
      };
      var pendingN = os.filter(function (o) { return !(o.status === 'paid' || o.status === 'cod' || o.status === 'shipped' || o.status === 'delivered' || o.status === 'packed'); }).length;
      return '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px">' + stat(paid.length, 'Paid Orders') + stat(money(rev), 'Confirmed Revenue') + stat(pendingN, 'Pending / Abandoned') + '</div>' +
        '<div class="acard"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3>Paid Orders' + (pendingN ? ' <span style="font-weight:500;font-size:12px;color:#999">(' + pendingN + ' pending/abandoned hidden)</span>' : '') + '</h3><button class="abtn ghost sm" onclick="Admin.loadOrders();toast(\'Refreshing\u2026\')">\u21BB Refresh</button></div>' +
        (!window.SERVER_OK ? '<div class="adm-note">Orders are stored on your deployed site (Vercel + Redis). Open the live site\u2019s admin to see real orders.</div>' : '') +
        (paid.length ?
          '<div style="overflow-x:auto"><table class="otable"><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr>' +
          paid.map(function (o) {
            var c = o.customer || {};
            return '<tr><td><b>' + esc(o.id) + '</b><br><span style="color:#999">' + new Date(o.ts).toLocaleString('en-IN') + '</span></td>' +
              '<td><b>' + esc(c.name || '') + '</b><br>' + esc(c.phone || '') + '<br><span style="color:#888">' + esc((c.address || '') + ', ' + (c.city || '') + ' ' + (c.pin || '')) + '</span></td>' +
              '<td>' + (o.items || []).map(function (i) { return esc(i.name) + ' (' + esc(i.size) + ') \u00D7' + i.qty; }).join('<br>') + '</td>' +
              '<td><b>' + money(o.total) + '</b>' + (o.codFee ? '<br><span style="color:#888">incl COD fee</span>' : '') + '</td>' +
              '<td>' + esc(o.payMethod === 'cod' ? 'COD' : 'Online') + '<br>' + badge(o.status) + '</td>' +
              '<td><select onchange="Admin.setOrderStatus(\'' + esc(o.id) + '\',this.value)">' +
              ['pending', 'paid', 'cod', 'packed', 'shipped', 'delivered', 'cancelled', 'failed'].map(function (s) { return '<option' + (o.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
              '</select></td></tr>';
          }).join('') + '</table></div>'
          : '<p style="color:#999;padding:20px 0">No paid orders yet.' + (pendingN ? ' (' + pendingN + ' pending/abandoned checkout' + (pendingN > 1 ? 's' : '') + ' hidden.)' : ' They\u2019ll appear here the moment a payment succeeds.') + '</p>') +
        '</div>';
    },

    tab_products: function () {
      if (Admin.cur) return Admin.productEditor();
      return '<div class="acard"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h3>Products (' + S.products.length + ')</h3>' +
        '<button class="abtn sm" onclick="Admin.addProduct()">+ Add Product</button></div>' +
        S.products.map(function (p, i) {
          return '<div class="alist-item"><img src="' + esc(p.images[0] || '') + '"><div class="inf"><b>' + esc(p.name) + (p.featured ? ' \u2B50' : '') + (p.story && p.story.enabled ? ' \uD83D\uDCD6' : '') + '</b><span>' + esc(p.cat) + ' \u2022 ' + money(p.price) + '</span></div>' +
            '<div class="acts"><button class="ibtn" onclick="Admin.move(\'products\',' + i + ',-1)">\u2191</button><button class="ibtn" onclick="Admin.move(\'products\',' + i + ',1)">\u2193</button>' +
            '<button class="abtn ghost sm" onclick="Admin.editProduct(' + i + ')">Edit</button>' +
            '<button class="ibtn danger" onclick="Admin.del(\'products\',' + i + ',\'product\')">\u2715</button></div></div>';
        }).join('') + '</div>';
    },
    addProduct: function () {
      var p = { id: uid('p'), name: 'New Product', slug: 'new-product-' + Date.now().toString(36), cat: (S.categories[0] || {}).slug || '', price: 999, mrp: 1499, badge: '', featured: false, desc: '', bullets: [], sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'], images: [], limitedNote: '', colorIcon: '', collabGroup: '', soldOut: false, oosSizes: [], perks: [], specs: [], theme: {}, collection: {}, sections: [], story: { enabled: false, sections: [] } };
      S.products.unshift(p); Admin.cur = p; Admin.draft(); Admin.render();
    },
    editProduct: function (i) { Admin.cur = S.products[i]; Admin.render(); },
    productEditor: function () {
      var p = Admin.cur;
      var imgs = p.images.map(function (im, i) {
        return '<div style="position:relative;display:inline-block;margin:0 8px 8px 0"><img class="pv" src="' + esc(im) + '" style="width:90px;height:90px">' +
          '<button class="ibtn danger" style="position:absolute;top:-8px;right:-8px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.15)" onclick="Admin.cur.images.splice(' + i + ',1);Admin.draft();Admin.render()">\u2715</button></div>';
      }).join('');
      return '<button class="abtn ghost sm" onclick="Admin.cur=null;Admin.render()" style="margin-bottom:14px">\u2190 All products</button>' +
        '<div class="acard"><h3>Basics</h3><div class="hint">Name, pricing and category.</div>' +
        '<div class="arow">' + Admin.FC('Name', 'name') + Admin.FC('URL slug (letters-and-dashes)', 'slug') + '</div>' +
        '<div class="arow3">' + Admin.FC('Selling Price (\u20B9)', 'price', { type: 'number' }) + Admin.FC('MRP / strike price (\u20B9)', 'mrp', { type: 'number' }) +
        Admin.FC('Category', 'cat', { type: 'select', options: S.categories.map(function (c) { return [c.slug, c.name]; }) }) + '</div>' +
        '<div class="arow">' + Admin.FC('Badge (e.g. BESTSELLER, NEW)', 'badge') + Admin.FC('Show in \u201CFeatured / Bestsellers\u201D sections', 'featured', { type: 'check' }) + '</div>' +
        Admin.FC('Description', 'desc', { type: 'textarea' }) +
        '<div class="af"><label>Highlight bullets (one per line)</label><textarea oninput="Admin.cur.bullets=this.value.split(\'\\n\').filter(Boolean);Admin.draft()">' + esc((p.bullets || []).join('\n')) + '</textarea></div>' +
        '<div class="af"><label>Sizes (comma separated)</label><input type="text" value="' + esc(p.sizes.join(', ')) + '" oninput="Admin.cur.sizes=this.value.split(\',\').map(function(s){return s.trim()}).filter(Boolean);Admin.draft()"></div>' +
        '</div>' +
        '<div class="acard"><h3>Images</h3><div class="hint">First image is the main one; second shows on hover. Up to 6.</div>' +
        '<div>' + imgs + '</div>' +
        (p.images.length < 6 ? '<label class="abtn ghost sm" style="cursor:pointer">+ Upload image<input type="file" accept="image/*" style="display:none" onchange="Admin.imgToCurArr(this,\'images\',null)"></label> ' +
          '<input type="text" placeholder="\u2026or paste image URL and press Enter" style="padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px;min-width:260px" onkeydown="if(event.key===\'Enter\'&&this.value){Admin.cur.images.push(this.value);Admin.draft();Admin.render()}">' : '') +
        '</div>' +
        Admin.specialEditor(p) +
        Admin.pageSecEditor(p) +
        Admin.storyEditor(p) +
        '<button class="abtn" onclick="Admin.cur=null;Admin.render()">Done \u2014 back to products</button>';
    },

    // ---------- Comet-style special page (theme, limited edition, collab group) ----------
    specialEditor: function (p) {
      var t = p.theme || {};
      var coll = p.collection || {};
      var SB = function (label, key, ph, note) {
        return '<div class="af"><label>' + label + '</label><input type="text" value="' + esc(t[key] == null ? '' : t[key]) + '" placeholder="' + esc(ph || '') + '" oninput="Admin.setSub(\'theme\',\'' + key + '\',this.value)">' + (note ? '<div class="note">' + note + '</div>' : '') + '</div>';
      };
      var CB = function (label, key, ph) {
        return '<div class="af"><label>' + label + '</label><input type="text" value="' + esc(coll[key] == null ? '' : coll[key]) + '" placeholder="' + esc(ph || '') + '" oninput="Admin.setSub(\'collection\',\'' + key + '\',this.value)"></div>';
      };
      return '<div class="acard"><h3>Special Page \u2728 (Comet-style product page)</h3>' +
        '<div class="hint">Every product page uses the split layout: scrolling photo reel on the left, sticky buy box on the right. These settings give it its own theme \u2014 like the Mango \uD83E\uDD6D, Maachis \uD83D\uDD25 or dark Vault collab pages.</div>' +
        '<div class="arow">' + Admin.FC('Limited-edition note (above the name)', 'limitedNote', { ph: 'LIMITED EDITION. ONLY 300 PAIRS. NO RE-STOCKS.' }) +
        Admin.FC('Color icon (emoji or image URL)', 'colorIcon', { ph: '\uD83E\uDD6D', note: 'Shown in the COLOR row. Empty = first product photo.' }) + '</div>' +
        '<div class="arow">' + Admin.FC('Collab group', 'collabGroup', { ph: 'comic-pack', note: 'Products with the same group show each other in the COLOR row \u2014 like Comet\u2019s character editions.' }) +
        '<div class="af"><label>Sold-out sizes (comma separated)</label><input type="text" value="' + esc((p.oosSizes || []).join(', ')) + '" placeholder="UK 6, UK 7" oninput="Admin.cur.oosSizes=this.value.split(\',\').map(function(s){return s.trim()}).filter(Boolean);Admin.draft()"><div class="note">These show struck-through, like Comet.</div></div></div>' +
        Admin.FC('Whole product SOLD OUT (button + all sizes)', 'soldOut', { type: 'check' }) +
        '<div class="af"><label>Perk lines under the button (one per line)</label><textarea placeholder="Free shipping\nEasy 7-day returns" oninput="Admin.cur.perks=this.value.split(\'\\n\').filter(Boolean);Admin.draft()">' + esc((p.perks || []).join('\n')) + '</textarea><div class="note">Empty = store defaults.</div></div>' +
        '<div class="af"><label>Specifications \u2014 one per line as LABEL | value</label><textarea placeholder="Style Name | X Lows\nProduct Colour | Mango Multi" oninput="Admin.cur.specs=this.value.split(\'\\n\').filter(Boolean).map(function(l){var a=l.split(\'|\');return{k:(a[0]||\'\').trim(),v:(a[1]||\'\').trim()}});Admin.draft()">' + esc((p.specs || []).map(function (s) { return s.k + ' | ' + s.v; }).join('\n')) + '</textarea></div>' +
        '<hr style="border:0;border-top:1px dashed #ddd;margin:16px 0">' +
        '<div class="af" style="display:flex;align-items:center;gap:10px"><label class="switch"><input type="checkbox" ' + (t.dark ? 'checked' : '') + ' onchange="Admin.setSub(\'theme\',\'dark\',this.checked);Admin.render()"><span class="tr"></span></label><label style="margin:0"><b>Dark page</b> (whole page + header go dark, like the Vault collab pages)</label></div>' +
        '<div class="arow3">' + SB('Page background color', 'bg', t.dark ? '#120c0b' : '#ffffff') + SB('Photo background color', 'galleryBg', '#fff6e3') + SB('Accent color (buttons, watermark)', 'accent', '#e0670d') + '</div>' +
        SB('Giant watermark text over the first photo', 'watermark', 'MANGO / SOLD OUT.', 'Big faded display text, like Comet\u2019s pages.') +
        '<div class="arow3">' + SB('Corner tag on first photo', 'tag', 'LIMITED EDITION') + SB('Tag background color', 'tagBg', '#ffd400') + SB('Tag text color', 'tagFg', '#111111') + '</div>' +
        '<div class="af"><label>Black label chips on the photos \u2014 one per line, in photo order (leave a line empty to skip that photo)</label><textarea placeholder="\nEXTRA LACING PROVIDED\nAAM-RED GRIP SOLE" oninput="Admin.cur.theme=Admin.cur.theme||{};Admin.cur.theme.galleryCaps=this.value.split(\'\\n\').map(function(x){return x.trim()});Admin.draft()">' + esc((t.galleryCaps || []).join('\n')) + '</textarea><div class="note">Like Comet\u2019s \u201CEXTRA LACING PROVIDED\u201D chip on the Mango photos.</div></div>' +
        '<div class="arow">' +
        '<div class="af"><label>Page-wide effect \uD83C\uDF86</label><select onchange="Admin.setSub(\'theme\',\'effect\',this.value)">' +
        [['', 'None'], ['sparks', 'Match sparks follow the cursor (like Maachis)'], ['edges', 'Glowing energy page edges (like the Vault collabs)']].map(function (o) { return '<option value="' + o[0] + '"' + ((t.effect || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
        '</select></div>' + SB('Effect color', 'effectColor', '#ff8a3d') + '</div>' +
        '<hr style="border:0;border-top:1px dashed #ddd;margin:16px 0">' +
        '<div class="hint"><b>Collection banner</b> \u2014 the strip above the page, like \u201CTHE AVENGERS DOOMSDAY COLLECTION IS SOLD OUT!\u201D (leave text empty for none)</div>' +
        '<div class="arow">' + CB('Banner text', 'text', 'THE COMIC PACK IS LIVE') + CB('Banner link text', 'linkText', 'Explore all editions') + '</div>' +
        '<div class="arow3">' + CB('Banner link', 'link', '/collection/the-vault') + CB('Banner background color', 'bg', '#1f0f0d') + CB('Banner text color', 'fg', '#ff6a4d') + '</div>' +
        '</div>';
    },

    // ---------- unique page sections editor (DETAILS IN PLAY / HOW TO STYLE / ...) ----------
    curSecsPath: function () { return 'products.' + S.products.indexOf(Admin.cur) + '.sections'; },
    pageSecEditor: function (p) {
      p.sections = p.sections || [];
      var types = [['cards', 'Flip-Card Row (like “DETAILS IN PLAY” — cards flip + colors change)'], ['peel', 'Unpeel Slider (like Orange — slide to change the photo)'], ['video', 'YouTube Video (like “HOW TO PEEL THIS ORANGE?”)'], ['infoCards', 'Bordered Info Cards (like the Vault collab detail row)'], ['press', 'Press Logos strip (“AS APPRECIATED ON”)'], ['photoRow', 'Photo Row + Title (like “HOW TO STYLE”)'], ['feature', 'Image + Text blocks (like Mango’s “Gotta love both”)'], ['details', 'Shoe Details on graph paper'], ['photoGrid', '2-Photo Grid on graph paper'], ['darkBanner', 'Dark Full Banner (like “THE VAULT”)'], ['marqueeSec', 'Scrolling Marquee strip'], ['ratings', 'Reviews block (stars + bars)']];
      var path = Admin.curSecsPath();
      var html = p.sections.map(function (s, i) {
        var P = 'Admin.cur.sections[' + i + ']';
        var T = function (label, key, ta) {
          var val = s[key] == null ? '' : s[key];
          if (ta) return '<div class="af"><label>' + label + '</label><textarea oninput="' + P + '.' + key + '=this.value;Admin.draft()">' + esc(val) + '</textarea></div>';
          return '<div class="af"><label>' + label + '</label><input type="text" value="' + esc(val) + '" oninput="' + P + '.' + key + '=this.value;Admin.draft()"></div>';
        };
        var IMG1 = function (key, label) {
          return '<div class="af"><label>' + (label || 'Image') + '</label><div class="imgpick">' +
            (s[key] ? '<img class="pv" src="' + esc(s[key]) + '">' : '<div class="pvph">none</div>') +
            '<label class="abtn ghost sm" style="cursor:pointer">Upload<input type="file" accept="image/*" style="display:none" onchange="Admin.imgFile(this,function(u){' + P + '.' + key + '=u;Admin.draft();Admin.render()})"></label>' +
            '<input type="text" placeholder="…or image URL" style="flex:1;min-width:140px;padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px" value="' + (s[key] && s[key].length < 500 ? esc(s[key]) : '') + '" onchange="' + P + '.' + key + '=this.value;Admin.draft();Admin.render()"></div></div>';
        };
        var IMGLIST = function (key) {
          var arr = s[key] = s[key] || [];
          return '<div class="af"><label>Photos</label><div>' + arr.map(function (im, j) {
            return '<span style="position:relative;display:inline-block;margin:0 8px 8px 0"><img class="pv" src="' + esc(im) + '"><button class="ibtn danger" style="position:absolute;top:-8px;right:-8px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.15)" onclick="' + P + '.' + key + '.splice(' + j + ',1);Admin.draft();Admin.render()">✕</button></span>';
          }).join('') + '</div>' +
            '<label class="abtn ghost sm" style="cursor:pointer">+ Upload photo<input type="file" accept="image/*" style="display:none" onchange="Admin.imgFile(this,function(u){' + P + '.' + key + '.push(u);Admin.draft();Admin.render()})"></label> ' +
            '<input type="text" placeholder="…or paste URL + Enter" style="padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px;min-width:200px" onkeydown="if(event.key===\'Enter\'&&this.value){' + P + '.' + key + '.push(this.value);Admin.draft();Admin.render()}"></div>';
        };
        var COLORS = '<div class="arow">' + T('Background color', 'bg') + T('Text color', 'fg') + '</div>';
        var fields = '';
        if (s.type === 'cards') {
          var items = s.items = s.items || [];
          fields = COLORS + '<div class="arow">' + T('Big title', 'title') + T('Subtitle', 'sub') + '</div>' +
            '<div class="af"><label>Flip colors — background cycles through these each time a card is flipped (comma separated)</label><input type="text" placeholder="#ffd400, #0962b8, #e01e26, #309d39" value="' + esc((s.colors || []).join(', ')) + '" oninput="' + P + '.colors=this.value.split(\',\').map(function(x){return x.trim()}).filter(Boolean);Admin.draft()"><div class="note">Leave empty = color never changes.</div></div>' +
            '<div class="af"><label>Cards — give a card a FLIP-SIDE photo and it becomes a 3D flip card (tap to flip, like Comet’s UNO cards)</label>' + items.map(function (it, j) {
              var IP = P + '.items[' + j + ']';
              return '<div style="display:flex;gap:10px;align-items:center;margin-bottom:8px;flex-wrap:wrap">' +
                (it.img ? '<img class="pv" src="' + esc(it.img) + '">' : '<div class="pvph">front</div>') +
                '<label class="abtn ghost sm" style="cursor:pointer">Front<input type="file" accept="image/*" style="display:none" onchange="Admin.imgFile(this,function(u){' + IP + '.img=u;Admin.draft();Admin.render()})"></label>' +
                (it.back ? '<img class="pv" src="' + esc(it.back) + '">' : '<div class="pvph">flip</div>') +
                '<label class="abtn ghost sm" style="cursor:pointer">Flip-side<input type="file" accept="image/*" style="display:none" onchange="Admin.imgFile(this,function(u){' + IP + '.back=u;Admin.draft();Admin.render()})"></label>' +
                (it.back ? '<button class="ibtn" title="Remove flip-side (card becomes static)" onclick="delete ' + IP + '.back;Admin.draft();Admin.render()">↩</button>' : '') +
                '<input type="text" placeholder="Caption (optional)" style="flex:1;min-width:150px;padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px" value="' + esc(it.caption || '') + '" oninput="' + IP + '.caption=this.value;Admin.draft()">' +
                '<button class="ibtn danger" onclick="' + P + '.items.splice(' + j + ',1);Admin.draft();Admin.render()">✕</button></div>';
            }).join('') +
            '<button class="abtn ghost sm" onclick="' + P + '.items.push({img:\'\',caption:\'\'});Admin.draft();Admin.render()">+ Add card</button></div>';
        }
        if (s.type === 'peel') {
          fields = COLORS + '<div class="arow">' + T('Title above (optional)', 'title') + T('Overlay prompt on the photo', 'overlay') + '</div>' +
            '<div class="arow">' + T('Slider knob emoji', 'knob') + T('Slider fill color', 'accent') + '</div>' +
            '<div class="hint">Add the photo STAGES in order (e.g. shoe → half peeled → fully peeled). Visitors slide through the dots to swap them — exactly like Comet’s Orange page.</div>' +
            IMGLIST('imgs');
        }
        if (s.type === 'video') {
          fields = COLORS + '<div class="arow">' + T('Title (e.g. HOW TO PEEL THIS ORANGE?)', 'title') + T('Title color (optional)', 'accent') + '</div>' +
            T('YouTube link (watch / share / Shorts URL)', 'url');
        }
        if (s.type === 'infoCards') {
          var iits = s.items = s.items || [];
          fields = COLORS + '<div class="arow">' + T('Big title', 'title') + T('Subtitle', 'sub') + '</div>' +
            '<div class="af"><label>Cards (photo + heading + text)</label>' + iits.map(function (it, j) {
              var IP = P + '.items[' + j + ']';
              return '<div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:8px;flex-wrap:wrap">' +
                (it.img ? '<img class="pv" src="' + esc(it.img) + '">' : '<div class="pvph">img</div>') +
                '<label class="abtn ghost sm" style="cursor:pointer">Upload<input type="file" accept="image/*" style="display:none" onchange="Admin.imgFile(this,function(u){' + IP + '.img=u;Admin.draft();Admin.render()})"></label>' +
                '<div style="flex:1;min-width:190px"><input type="text" placeholder="Heading (e.g. SHOOTING STAR)" style="width:100%;padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px;margin-bottom:6px" value="' + esc(it.title || '') + '" oninput="' + IP + '.title=this.value;Admin.draft()">' +
                '<input type="text" placeholder="Short text" style="width:100%;padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px" value="' + esc(it.text || '') + '" oninput="' + IP + '.text=this.value;Admin.draft()"></div>' +
                '<button class="ibtn danger" onclick="' + P + '.items.splice(' + j + ',1);Admin.draft();Admin.render()">✕</button></div>';
            }).join('') +
            '<button class="abtn ghost sm" onclick="' + P + '.items.push({img:\'\',title:\'\',text:\'\'});Admin.draft();Admin.render()">+ Add card</button></div>';
        }
        if (s.type === 'press') {
          fields = COLORS + T('Title', 'title') +
            '<div class="af"><label>Publication names (one per line)</label><textarea placeholder="The Daily Edit\nSNEAKER DIGEST" oninput="' + P + '.names=this.value.split(\'\\n\').map(function(x){return x.trim()}).filter(Boolean);Admin.draft()">' + esc((s.names || []).join('\n')) + '</textarea></div>';
        }
        if (s.type === 'photoRow') fields = COLORS + '<div class="arow">' + T('Big title', 'title') + T('Subtitle', 'sub') + '</div>' + IMGLIST('imgs');
        if (s.type === 'feature') {
          var fits = s.items = s.items || [];
          fields = COLORS + fits.map(function (it, j) {
            var IP = P + '.items[' + j + ']';
            return '<div class="sec-editor"><div class="se-h"><b>Block ' + (j + 1) + '</b><button class="ibtn danger" style="margin-left:auto" onclick="' + P + '.items.splice(' + j + ',1);Admin.draft();Admin.render()">✕</button></div><div class="se-body">' +
              '<div class="imgpick" style="margin-bottom:10px">' + (it.img ? '<img class="pv" src="' + esc(it.img) + '">' : '<div class="pvph">img</div>') +
              '<label class="abtn ghost sm" style="cursor:pointer">Upload<input type="file" accept="image/*" style="display:none" onchange="Admin.imgFile(this,function(u){' + IP + '.img=u;Admin.draft();Admin.render()})"></label></div>' +
              '<div class="arow"><div class="af"><label>Small kicker</label><input type="text" value="' + esc(it.kicker || '') + '" oninput="' + IP + '.kicker=this.value;Admin.draft()"></div>' +
              '<div class="af"><label>Heading</label><input type="text" value="' + esc(it.title || '') + '" oninput="' + IP + '.title=this.value;Admin.draft()"></div></div>' +
              '<div class="af"><label>Text</label><textarea oninput="' + IP + '.text=this.value;Admin.draft()">' + esc(it.text || '') + '</textarea></div>' +
              '</div></div>';
          }).join('') +
            '<button class="abtn ghost sm" onclick="' + P + '.items.push({kicker:\'\',title:\'\',text:\'\',img:\'\'});Admin.draft();Admin.render()">+ Add block</button>';
        }
        if (s.type === 'details') fields = T('Title', 'title') + T('Text', 'text', true) + IMG1('img') + '<div class="arow">' + T('Background color (optional)', 'bg') + '<div></div></div>';
        if (s.type === 'photoGrid') fields = IMGLIST('imgs');
        if (s.type === 'darkBanner') fields = T('Big title', 'title') + T('Text', 'text', true) + IMG1('img', 'Background image');
        if (s.type === 'marqueeSec') fields = T('Marquee text', 'text') + COLORS;
        if (s.type === 'ratings') fields = T('Title', 'title') + '<div class="af"><label>Chips (comma separated)</label><input type="text" value="' + esc((s.chips || []).join(', ')) + '" oninput="' + P + '.chips=this.value.split(\',\').map(function(x){return x.trim()}).filter(Boolean);Admin.draft()"><div class="note">e.g. Comfort 👍, Fit 👍. Shows this product’s reviews with star bars.</div></div>';
        var tname = (types.find(function (t) { return t[0] === s.type; }) || [s.type, s.type])[1];
        return '<div class="sec-editor"><div class="se-h">' +
          '<label class="switch"><input type="checkbox" ' + (s.on !== false ? 'checked' : '') + ' onchange="' + P + '.on=this.checked;Admin.draft()"><span class="tr"></span></label>' +
          '<span class="tag">' + esc(tname) + '</span><b>' + esc(s.title || '') + '</b>' +
          '<span style="margin-left:auto;display:flex;gap:4px">' +
          '<button class="ibtn" onclick="Admin.move(\'' + path + '\',' + i + ',-1)">↑</button>' +
          '<button class="ibtn" onclick="Admin.move(\'' + path + '\',' + i + ',1)">↓</button>' +
          '<button class="ibtn danger" onclick="Admin.del(\'' + path + '\',' + i + ',\'section\')">✕</button></span></div>' +
          '<div class="se-body">' + fields + '</div></div>';
      }).join('');
      return '<div class="acard"><h3>Unique Page Sections 🎨</h3>' +
        '<div class="hint">These appear below the buy box and make each product page look completely different — like Comet’s “DETAILS IN PLAY”, “HOW TO STYLE”, “SHOE DETAILS”. Reorder, recolor, retitle — everything is yours.</div>' +
        html +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><select id="newPageSecType">' + types.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select>' +
        '<button class="abtn ghost sm" onclick="Admin.addPageSec()">+ Add section</button></div></div>';
    },
    addPageSec: function () {
      var t = $('#newPageSecType').value;
      var s = { id: uid('s'), type: t, on: true };
      if (t === 'cards') { s.bg = '#ffd400'; s.fg = '#ffffff'; s.title = 'DETAILS IN PLAY'; s.colors = ['#ffd400', '#0962b8', '#e01e26', '#309d39']; s.items = [{ img: '', back: '', caption: '' }]; }
      if (t === 'peel') { s.bg = '#ffffff'; s.title = ''; s.overlay = 'Slide through the bar to unpeel! 👆'; s.knob = '🍊'; s.accent = '#f97316'; s.imgs = []; }
      if (t === 'video') { s.title = 'WATCH THE FILM'; s.url = ''; }
      if (t === 'infoCards') { s.bg = '#101014'; s.fg = '#ffffff'; s.title = 'FORGED IN DETAIL'; s.items = [{ img: '', title: '', text: '' }]; }
      if (t === 'press') { s.title = 'AS APPRECIATED ON'; s.names = []; }
      if (t === 'photoRow') { s.bg = '#0b0b0b'; s.fg = '#ffffff'; s.title = 'HOW TO STYLE'; s.sub = ''; s.imgs = []; }
      if (t === 'feature') { s.items = [{ kicker: '', title: '', text: '', img: '' }]; }
      if (t === 'details') { s.title = 'SHOE DETAILS'; s.text = ''; s.img = ''; }
      if (t === 'photoGrid') { s.imgs = []; }
      if (t === 'darkBanner') { s.title = 'THE VAULT'; s.text = ''; s.img = ''; }
      if (t === 'marqueeSec') { s.text = 'LIMITED EDITION • NO RE-STOCKS • '; s.bg = '#111111'; s.fg = '#ffffff'; }
      if (t === 'ratings') { s.title = 'Reviews'; s.chips = []; }
      Admin.cur.sections = Admin.cur.sections || [];
      Admin.cur.sections.push(s); Admin.draft(); Admin.render();
    },

    // ---------- story (Uno-style page) editor ----------
    storyEditor: function (p) {
      var st = p.story || (p.story = { enabled: false, sections: [] });
      var types = [['hero', 'Big Hero (full screen)'], ['split', 'Image + Text (side by side)'], ['full', 'Full-width Image'], ['specs', 'Specs Grid'], ['quote', 'Customer Quote'], ['cta', 'Buy Now Strip']];
      var secHtml = st.sections.map(function (s, i) {
        var fields = '';
        var B = function (label, key, type) {
          var val = s[key] == null ? '' : s[key];
          if (type === 'textarea') return '<div class="af"><label>' + label + '</label><textarea oninput="Admin.cur.story.sections[' + i + '].' + key + '=this.value;Admin.draft()">' + esc(val) + '</textarea></div>';
          return '<div class="af"><label>' + label + '</label><input type="text" value="' + esc(val) + '" oninput="Admin.cur.story.sections[' + i + '].' + key + '=this.value;Admin.draft()"></div>';
        };
        var IMGB = function () {
          return '<div class="af"><label>Image</label><div class="imgpick">' +
            (s.img ? '<img class="pv" src="' + esc(s.img) + '">' : '<div class="pvph">none</div>') +
            '<label class="abtn ghost sm" style="cursor:pointer">Upload<input type="file" accept="image/*" style="display:none" onchange="Admin.imgFile(this,function(u){Admin.cur.story.sections[' + i + '].img=u;Admin.draft();Admin.render()})"></label>' +
            '<input type="text" placeholder="\u2026or image URL" style="flex:1;min-width:140px;padding:9px 12px;border:1.5px solid #e2e2de;border-radius:10px" value="' + (s.img && s.img.length < 500 ? esc(s.img) : '') + '" onchange="Admin.cur.story.sections[' + i + '].img=this.value;Admin.draft();Admin.render()"></div></div>';
        };
        if (s.type === 'hero') fields = IMGB() + '<div class="arow">' + B('Small top text (kicker)', 'kicker') + B('Big Title', 'title') + '</div>' + B('Subtitle', 'sub');
        if (s.type === 'split') fields = IMGB() + '<div class="arow">' + B('Kicker (e.g. 01 \u2014 THE UPPER)', 'kicker') + B('Title', 'title') + '</div>' + B('Text', 'text', 'textarea') +
          '<div class="af" style="display:flex;align-items:center;gap:10px"><label class="switch"><input type="checkbox" ' + (s.flip ? 'checked' : '') + ' onchange="Admin.cur.story.sections[' + i + '].flip=this.checked;Admin.draft()"><span class="tr"></span></label><label style="margin:0">Image on the right</label></div>';
        if (s.type === 'full') fields = IMGB() + B('Title', 'title') + B('Text', 'text', 'textarea');
        if (s.type === 'specs') fields = B('Title', 'title') +
          '<div class="af"><label>Specs \u2014 one per line as LABEL | value</label><textarea oninput="Admin.cur.story.sections[' + i + '].items=this.value.split(\'\\n\').filter(Boolean).map(function(l){var a=l.split(\'|\');return{k:(a[0]||\'\').trim(),v:(a[1]||\'\').trim()}});Admin.draft()">' + esc((s.items || []).map(function (it) { return it.k + ' | ' + it.v; }).join('\n')) + '</textarea></div>';
        if (s.type === 'quote') fields = B('Quote text', 'text', 'textarea') + B('Who said it', 'by');
        if (s.type === 'cta') fields = B('Title', 'title') + B('Text', 'text');
        var tname = (types.find(function (t) { return t[0] === s.type; }) || [s.type, s.type])[1];
        return '<div class="sec-editor"><div class="se-h"><span class="tag">' + esc(tname) + '</span><b>' + esc(s.title || s.text || '') + '</b>' +
          '<span style="margin-left:auto;display:flex;gap:4px">' +
          '<button class="ibtn" onclick="Admin.move(\'' + Admin.curStoryPath() + '\',' + i + ',-1)">\u2191</button>' +
          '<button class="ibtn" onclick="Admin.move(\'' + Admin.curStoryPath() + '\',' + i + ',1)">\u2193</button>' +
          '<button class="ibtn danger" onclick="Admin.del(\'' + Admin.curStoryPath() + '\',' + i + ',\'section\')">\u2715</button></span></div>' +
          '<div class="se-body">' + fields + '</div></div>';
      }).join('');
      return '<div class="acard"><h3>Story Page \uD83D\uDCD6</h3><div class="hint">A long scrolling \u201Cproduct story\u201D page (like a lookbook/PDF) at <b>/' + esc(p.slug) + '</b>. Great for your hero product.</div>' +
        '<div class="af" style="display:flex;align-items:center;gap:10px"><label class="switch"><input type="checkbox" ' + (st.enabled ? 'checked' : '') + ' onchange="Admin.cur.story.enabled=this.checked;Admin.draft();Admin.render()"><span class="tr"></span></label><label style="margin:0">Enable story page for this product</label></div>' +
        (st.enabled ? secHtml +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><select id="newSecType">' + types.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select>' +
          '<button class="abtn ghost sm" onclick="Admin.addStorySec()">+ Add section</button>' +
          '<button class="abtn sm" onclick="Admin.genStory()">\u26a1 Auto-generate like the Uno</button>' +
          '<a class="abtn ghost sm" href="/' + esc(p.slug) + '" onclick="Admin.preview()">Open story page \u2192</a></div>' : '') +
        '</div>';
    },
    genStory: function () {
      if (Admin.cur.story.sections.length && !confirm('Replace the current story sections with a fresh auto-generated template (built from this product\u2019s name, photos and bullets)?')) return;
      Admin.cur.story = window.autoStory(Admin.cur);
      Admin.draft(); Admin.render();
      toast('Story page generated \u2014 edit any section below');
    },
    curStoryPath: function () {
      var idx = S.products.indexOf(Admin.cur);
      return 'products.' + idx + '.story.sections';
    },
    addStorySec: function () {
      var t = $('#newSecType').value;
      var s = { type: t };
      if (t === 'hero') s = { type: 'hero', img: '', kicker: 'THE STORY OF', title: Admin.cur.name.toUpperCase(), sub: '' };
      if (t === 'split') s = { type: 'split', img: '', kicker: '01', title: 'HEADLINE', text: '', flip: false };
      if (t === 'full') s = { type: 'full', img: '', title: '', text: '' };
      if (t === 'specs') s = { type: 'specs', title: 'THE SPECS', items: [] };
      if (t === 'quote') s = { type: 'quote', text: '', by: '' };
      if (t === 'cta') s = { type: 'cta', title: 'GET YOURS', text: '' };
      Admin.cur.story.sections.push(s); Admin.draft(); Admin.render();
    },

    tab_categories: function () {
      return '<div class="acard"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h3>Categories</h3>' +
        '<button class="abtn sm" onclick="S.categories.push({id:uid(\'c\'),name:\'New Category\',slug:\'new-\'+Date.now().toString(36),img:\'\'});Admin.draft();Admin.render()">+ Add</button></div>' +
        S.categories.map(function (c, i) {
          return '<div class="sec-editor"><div class="se-h"><b>' + esc(c.name) + '</b><span style="margin-left:auto;display:flex;gap:4px">' +
            '<button class="ibtn" onclick="Admin.move(\'categories\',' + i + ',-1)">\u2191</button><button class="ibtn" onclick="Admin.move(\'categories\',' + i + ',1)">\u2193</button>' +
            '<button class="ibtn danger" onclick="Admin.del(\'categories\',' + i + ',\'category\')">\u2715</button></span></div>' +
            '<div class="se-body"><div class="arow">' + Admin.F('Name', 'categories.' + i + '.name') + Admin.F('Slug (in URL)', 'categories.' + i + '.slug') + '</div>' +
            Admin.IMG('Tile image', 'categories.' + i + '.img') + '</div></div>';
        }).join('') + '</div>';
    },

    tab_banners: function () {
      return '<div class="acard"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h3>Hero Banners (homepage slider)</h3>' +
        '<button class="abtn sm" onclick="S.banners.push({id:uid(\'b\'),img:\'\',kicker:\'\',title:\'NEW BANNER\',sub:\'\',cta:\'SHOP NOW\',link:\'/collection/all\'});Admin.draft();Admin.render()">+ Add</button></div>' +
        '<div class="hint">Comet-size images \u2014 Desktop: 2400\u00D7938. Mobile: 1242\u00D72688 (full-screen portrait) \u2014 phones show it instead of the desktop one (leave empty to reuse the desktop image). First banner shows first.</div>' +
        S.banners.map(function (b, i) {
          return '<div class="sec-editor"><div class="se-h"><b>' + esc(b.title) + '</b><span style="margin-left:auto;display:flex;gap:4px">' +
            '<button class="ibtn" onclick="Admin.move(\'banners\',' + i + ',-1)">\u2191</button><button class="ibtn" onclick="Admin.move(\'banners\',' + i + ',1)">\u2193</button>' +
            '<button class="ibtn danger" onclick="Admin.del(\'banners\',' + i + ',\'banner\')">\u2715</button></span></div>' +
            '<div class="se-body">' + Admin.IMG('Banner image — desktop (2400×938)', 'banners.' + i + '.img') +
            Admin.IMG('Banner image — mobile (1242×2688, optional)', 'banners.' + i + '.imgMobile') +
            '<div class="arow">' + Admin.F('Small top text', 'banners.' + i + '.kicker') + Admin.F('Big title', 'banners.' + i + '.title') + '</div>' +
            Admin.F('Subtitle', 'banners.' + i + '.sub') +
            '<div class="arow">' + Admin.F('Button text', 'banners.' + i + '.cta') + Admin.F('Button link', 'banners.' + i + '.link', { note: 'e.g. /collection/lows or #/p/uno or /uno' }) + '</div>' +
            '</div></div>';
        }).join('') + '</div>';
    },

    tab_home: function () {
      var typeNames = { hero: 'Hero Slider', marquee: 'Scrolling Marquee', cats: 'Category Tiles', grid: 'Product Grid', banner: 'Big Promo Banner', perks: 'Perks Row', reviews: 'Reviews' };
      return '<div class="adm-note">This is your homepage, top to bottom. Reorder with \u2191\u2193, toggle on/off, and edit each block. Product grids control which products show on the home page and in what order (use \u201CHand-picked\u201D).</div>' +
        '<div class="acard">' +
        S.home.map(function (sec, i) {
          var fields = '';
          var P = 'home.' + i + '.';
          if (sec.type === 'marquee') fields = Admin.F('Marquee text (leave empty to use Brand \u2192 marquee text)', P + 'text');
          if (sec.type === 'cats' || sec.type === 'reviews') fields = '<div class="arow">' + Admin.F('Title', P + 'title') + Admin.F('Subtitle', P + 'sub') + '</div>';
          if (sec.type === 'grid') {
            fields = '<div class="arow">' + Admin.F('Title', P + 'title') + Admin.F('Subtitle', P + 'sub') + '</div>' +
              '<div class="arow3">' +
              Admin.F('Which products?', P + 'src', { type: 'select', options: [['featured', '\u2B50 Featured products'], ['cat', 'A category'], ['manual', 'Hand-picked list'], ['all', 'All products']] }) +
              (sec.src === 'cat' ? Admin.F('Category', P + 'cat', { type: 'select', options: S.categories.map(function (c) { return [c.slug, c.name]; }) }) : '<div></div>') +
              Admin.F('Max products', P + 'limit', { type: 'number' }) + '</div>' +
              (sec.src === 'manual' ? Admin.manualPicker(i) : '');
          }
          if (sec.type === 'banner') {
            fields = Admin.IMG('Background image', P + 'img') +
              '<div class="arow">' + Admin.F('Kicker', P + 'kicker') + Admin.F('Title', P + 'title') + '</div>' +
              Admin.F('Text', P + 'text') +
              '<div class="arow">' + Admin.F('Button text', P + 'cta') + Admin.F('Button link', P + 'link', { note: 'e.g. /uno' }) + '</div>';
          }
          return '<div class="sec-editor"><div class="se-h">' +
            '<label class="switch"><input type="checkbox" ' + (sec.on ? 'checked' : '') + ' onchange="Admin.set(\'' + P + 'on\',this.checked)"><span class="tr"></span></label>' +
            '<span class="tag">' + (typeNames[sec.type] || sec.type) + '</span><b>' + esc(sec.title || '') + '</b>' +
            '<span style="margin-left:auto;display:flex;gap:4px">' +
            '<button class="ibtn" onclick="Admin.move(\'home\',' + i + ',-1)">\u2191</button><button class="ibtn" onclick="Admin.move(\'home\',' + i + ',1)">\u2193</button>' +
            '<button class="ibtn danger" onclick="Admin.del(\'home\',' + i + ',\'section\')">\u2715</button></span></div>' +
            (fields ? '<div class="se-body">' + fields + '</div>' : '') +
            '</div>';
        }).join('') +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px"><select id="newHomeType">' +
        Object.keys(typeNames).map(function (t) { return '<option value="' + t + '">' + typeNames[t] + '</option>'; }).join('') +
        '</select><button class="abtn ghost sm" onclick="Admin.addHomeSec()">+ Add section</button></div>' +
        '</div>';
    },
    manualPicker: function (i) {
      var sec = S.home[i];
      sec.ids = sec.ids || [];
      return '<div class="af"><label>Pick products in order (click to add / remove)</label><div style="display:flex;flex-wrap:wrap;gap:6px">' +
        S.products.map(function (p) {
          var on = sec.ids.indexOf(p.id) >= 0;
          var pos = sec.ids.indexOf(p.id);
          return '<button class="abtn sm ' + (on ? '' : 'ghost') + '" onclick="Admin.togglePick(' + i + ',\'' + esc(p.id) + '\')">' + (on ? (pos + 1) + '. ' : '') + esc(p.name) + '</button>';
        }).join('') + '</div></div>';
    },
    togglePick: function (i, pid) {
      var ids = S.home[i].ids = S.home[i].ids || [];
      var at = ids.indexOf(pid);
      if (at >= 0) ids.splice(at, 1); else ids.push(pid);
      Admin.draft(); Admin.render();
    },
    addHomeSec: function () {
      var t = $('#newHomeType').value;
      var s = { id: uid('h'), type: t, on: true };
      if (t === 'grid') { s.title = 'NEW SECTION'; s.sub = ''; s.src = 'featured'; s.cat = ''; s.ids = []; s.limit = 8; }
      if (t === 'banner') { s.img = ''; s.kicker = ''; s.title = 'BIG BANNER'; s.text = ''; s.cta = 'SHOP NOW'; s.link = '/collection/all'; }
      if (t === 'cats') { s.title = 'SHOP BY CATEGORY'; s.sub = ''; }
      if (t === 'reviews') { s.title = 'WORD ON THE STREET'; s.sub = ''; }
      if (t === 'marquee') { s.text = ''; }
      S.home.push(s); Admin.draft(); Admin.render();
    },

    tab_reviews: function () {
      return '<div class="acard"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h3>Customer Reviews</h3>' +
        '<button class="abtn sm" onclick="S.reviews.unshift({id:uid(\'r\'),name:\'\',rating:5,text:\'\',product:\'\'});Admin.draft();Admin.render()">+ Add</button></div>' +
        '<div class="hint">Shown on the homepage and on each product\u2019s page.</div>' +
        S.reviews.map(function (r, i) {
          return '<div class="sec-editor"><div class="se-h"><b>' + esc(r.name || 'New review') + '</b><span style="margin-left:auto;display:flex;gap:4px">' +
            '<button class="ibtn" onclick="Admin.move(\'reviews\',' + i + ',-1)">\u2191</button><button class="ibtn" onclick="Admin.move(\'reviews\',' + i + ',1)">\u2193</button>' +
            '<button class="ibtn danger" onclick="Admin.del(\'reviews\',' + i + ',\'review\')">\u2715</button></span></div>' +
            '<div class="se-body"><div class="arow3">' + Admin.F('Name', 'reviews.' + i + '.name') +
            Admin.F('Stars', 'reviews.' + i + '.rating', { type: 'select', options: [['5', '\u2605\u2605\u2605\u2605\u2605'], ['4', '\u2605\u2605\u2605\u2605'], ['3', '\u2605\u2605\u2605']] }) +
            Admin.F('For product', 'reviews.' + i + '.product', { type: 'select', options: [['', '\u2014 none (store review)']].concat(S.products.map(function (p) { return [p.slug, p.name]; })) }) + '</div>' +
            Admin.F('Review text', 'reviews.' + i + '.text', { type: 'textarea' }) + '</div></div>';
        }).join('') + '</div>';
    },

    tab_brand: function () {
      return '<div class="acard"><h3>Store Identity</h3><div class="hint">Changes apply everywhere \u2014 header, footer, browser tab, loader.</div>' +
        '<div class="arow">' + Admin.F('Store name', 'config.name') + Admin.F('Tagline', 'config.tagline') + '</div>' +
        Admin.IMG('Logo image (optional \u2014 otherwise the name is shown)', 'config.logo') +
        '<div class="arow">' + Admin.F('Accent color (buttons, header text)', 'config.accent', { ph: '#111111', note: 'Any CSS color, e.g. #111111' }) +
        Admin.F('Highlight color (marquee, tags)', 'config.highlight', { ph: '#d8ff3e' }) + '</div></div>' +
        '<div class="acard"><h3>Top Bars</h3>' +
        Admin.F('Announcement bar (top of every page)', 'config.announcement') +
        Admin.F('Marquee text (scrolling strip)', 'config.marquee', { note: 'Tip: separate phrases with \u2022' }) + '</div>' +
        '<div class="acard"><h3>Contact & Social</h3>' +
        '<div class="arow">' + Admin.F('Support email', 'config.email') + Admin.F('WhatsApp number (with country code)', 'config.whatsapp', { ph: '919999999999' }) + '</div>' +
        Admin.F('Instagram URL', 'config.instagram', { ph: 'https://instagram.com/yourbrand' }) + '</div>';
    },

    tab_pages: function () {
      S.customPages = S.customPages || [];
      return '<div class="acard"><h3>Text Pages</h3><div class="hint">Shown in the footer, mobile menu and product-page accordions.</div>' +
        Admin.F('About Us', 'pages.about', { type: 'textarea' }) +
        Admin.F('Shipping & Delivery', 'pages.shipping', { type: 'textarea' }) +
        Admin.F('Returns & Exchange', 'pages.returns', { type: 'textarea' }) +
        Admin.F('Sneaker Care (also the first FAQ on product pages)', 'pages.care', { type: 'textarea' }) +
        Admin.F('Contact', 'pages.contact', { type: 'textarea' }) + '</div>' +
        '<div class="acard"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h3>Your Own Pages</h3>' +
        '<button class="abtn sm" onclick="S.customPages.push({id:uid(\'pg\'),title:\'New Page\',slug:\'new-page-\'+Date.now().toString(36),body:\'\'});Admin.draft();Admin.render()">+ Add page</button></div>' +
        '<div class="hint">Add any extra page (Size Guide, Track Order, FAQs…). Each appears in the footer under Help, at /page/its-slug.</div>' +
        S.customPages.map(function (c, i) {
          return '<div class="sec-editor"><div class="se-h"><b>' + esc(c.title) + '</b><span style="margin-left:auto;display:flex;gap:4px">' +
            '<button class="ibtn" onclick="Admin.move(\'customPages\',' + i + ',-1)">↑</button><button class="ibtn" onclick="Admin.move(\'customPages\',' + i + ',1)">↓</button>' +
            '<button class="ibtn danger" onclick="Admin.del(\'customPages\',' + i + ',\'page\')">✕</button></span></div>' +
            '<div class="se-body"><div class="arow">' + Admin.F('Page title', 'customPages.' + i + '.title') + Admin.F('Slug (in URL: /page/…)', 'customPages.' + i + '.slug') + '</div>' +
            Admin.F('Page text', 'customPages.' + i + '.body', { type: 'textarea' }) + '</div></div>';
        }).join('') + '</div>';
    },

    tab_pay: function () {
      var saved = window.SERVER_OK ? ' A Secret Key saved earlier stays saved on the server even though it\u2019s hidden here.' : '';
      return '<div class="acard"><h3>Cashfree Payments</h3>' +
        '<div class="hint">Get keys from <b>Cashfree Dashboard \u2192 Developers \u2192 API Keys</b>. Start in TEST mode, switch to LIVE when ready.' + saved + '</div>' +
        Admin.F('Mode', 'config.pay.mode', { type: 'select', options: [['test', 'TEST (sandbox \u2014 no real money)'], ['live', 'LIVE (real payments)']] }) +
        '<div class="arow">' + Admin.F('App ID (Client ID)', 'config.pay.appId') +
        Admin.F('Secret Key', 'config.pay.secret', { type: 'password', note: 'Sent once on Publish, stored only on the server, never shown to shoppers.' }) + '</div>' +
        '<div class="adm-note">After entering keys, press <b>Publish to Live Site</b> below. The Secret Key is kept server-side only \u2014 shoppers\u2019 browsers never see it. You can also set keys as Vercel environment variables instead (CASHFREE_TEST_APP_ID, CASHFREE_TEST_SECRET, CASHFREE_LIVE_APP_ID, CASHFREE_LIVE_SECRET) \u2014 env vars win over these fields.</div>' +
        '</div>' +
        '<div class="acard"><h3>UPI Direct (GPay / PhonePe / Paytm)</h3>' +
        '<div class="hint">Shoppers who pick <b>UPI Direct</b> at checkout can pay straight to this UPI ID using PhonePe, Paytm, Google Pay, or any UPI app.</div>' +
        Admin.F('UPI ID (VPA)', 'config.pay.upiId', { ph: 'e.g. paytm.s3ynqwy@pty' }) +
        '</div>' +
        '<div class="acard"><h3>How money flows</h3><div class="hint">Shopper pays on Cashfree\u2019s secure page \u2192 money settles to the bank account linked to your Cashfree account \u2192 order shows as PAID in Orders.</div></div>';
    },

    tab_marketing: function () {
      return '<div class="acard"><h3>Meta (Facebook/Instagram) Pixel</h3>' +
        '<div class="hint">Events Manager \u2192 your Pixel \u2192 copy the <b>Pixel ID</b> (numbers only). Tracks PageView, ViewContent, AddToCart, InitiateCheckout and Purchase automatically \u2014 so you can optimise ads for purchases.</div>' +
        Admin.F('Meta Pixel ID', 'config.pixels.meta', { ph: 'e.g. 1234567890123456' }) + '</div>' +
        '<div class="acard"><h3>Google Analytics 4</h3>' +
        '<div class="hint">GA4 \u2192 Admin \u2192 Data streams \u2192 your web stream \u2192 <b>Measurement ID</b>.</div>' +
        Admin.F('GA4 Measurement ID', 'config.pixels.ga', { ph: 'G-XXXXXXXXXX' }) + '</div>' +
        '<div class="acard"><h3>Google Ads Conversion</h3>' +
        '<div class="hint">Google Ads \u2192 Goals \u2192 Conversions \u2192 your Purchase conversion \u2192 \u201CUse Google tag\u201D shows the ID and Label. A purchase conversion fires with the order value and transaction ID.</div>' +
        '<div class="arow">' + Admin.F('Conversion ID', 'config.pixels.gads', { ph: 'AW-XXXXXXXXX' }) +
        Admin.F('Conversion Label', 'config.pixels.gadsLabel', { ph: 'AbCdEfGhIj' }) + '</div></div>' +
        '<div class="adm-note">After publishing, test with Meta Pixel Helper / Google Tag Assistant browser extensions on your live site.</div>';
    },

    tab_shipping: function () {
      return '<div class="acard"><h3>Shipping</h3>' +
        '<div class="arow3">' + Admin.F('Shipping fee (\u20B9)', 'config.shippingFee', { type: 'number', note: '0 = free shipping' }) +
        Admin.F('Free shipping above (\u20B9)', 'config.freeAbove', { type: 'number', note: '0 = always use the fee' }) +
        Admin.F('COD extra fee (\u20B9)', 'config.codFee', { type: 'number' }) + '</div>' +
        Admin.F('Allow Cash on Delivery', 'config.codEnabled', { type: 'check' }) + '</div>' +
        '<div class="acard"><h3>Order PDF 🧾</h3>' +
        '<div class="hint">After a successful order (COD or paid), a PDF with ALL purchased products’ photos auto-downloads for the customer — bought 2 shoes? Both are in one PDF. A “Download Order PDF” button also shows on the success page.</div>' +
        Admin.F('Auto-download order PDF', 'config.pdf.enabled', { type: 'check' }) +
        '<div class="arow">' + Admin.F('PDF title (empty = store name + ORDER)', 'config.pdf.title') +
        Admin.F('Include ALL photos of each product (off = first photo only)', 'config.pdf.allImgs', { type: 'check' }) + '</div>' +
        Admin.F('Thank-you note on page 1', 'config.pdf.note') + '</div>' +
        '<div class="acard"><h3>Admin Password</h3>' +
        '<div class="hint">Your password is set by the <b>ADMIN_PASSWORD</b> environment variable in Vercel and is verified securely on the server — it is never shown here or sent to the browser. To change it, update that variable in Vercel (Settings → Environment Variables) and redeploy. The box below is disabled.</div>' +
        Admin.F('Admin password', 'config.adminPass', { disabled: true }) + '</div>' +
        '<div class="acard"><h3>Danger Zone</h3>' +
        '<button class="abtn danger" onclick="if(confirm(\'Reset EVERYTHING to the default demo store? Your current draft will be lost.\')){localStorage.removeItem(ST_KEYS.DRAFT);localStorage.removeItem(ST_KEYS.CACHE);window.S=deepCopy(window.DEFAULT_STORE);Admin.draft();Admin.render();toast(\'Reset to defaults \u2014 publish to apply\')}">Reset store to demo defaults</button></div>';
    }
  };
})();
