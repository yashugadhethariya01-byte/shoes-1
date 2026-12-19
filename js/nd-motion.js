/* ============================================================
   NORDDEN MOTION — cursor-trailing sparkle motifs.
   Hover a Comet/Vault product (card or product page) and its own
   themed motif (playing cards, lightning, mango, sparks…) trails the
   cursor in that edition's colours. Adapted to the storefront SPA.
   ============================================================ */
(function () {
  'use strict';

  // handle -> [mode, palette, markPath|'card'|'spark']
  var editions = {
    magneto: ['orbit', '#ef5350 #8748ad', 'M-8 -6 V1 A8 8 0 0 0 8 1 V-6 M-8 -2 H-5 M5 -2 H8'],
    loki: ['drift', '#dbc066 #28834a', 'M-9 -9 Q-9 2 -2 5 L0 8 L2 5 Q9 2 9 -9 M-5 3 Q0 -1 5 3'],
    thor: ['burst', '#f9d06c #a9d9ff', 'M2 -11 L-7 2 H-1 L-3 11 L8 -4 H1 Z'],
    'fantastic-four': ['orbit', '#52c9ff #fd873f', 'M3 9 V-9 L-7 3 H8 M-10 0 A10 10 0 1 0 0 -10'],
    'black-panther': ['streak', '#c994ff #e0ceff', 'M-7 7 Q-4 0 -3 -8 M-1 9 Q2 1 3 -8 M5 7 Q8 0 9 -6'],
    'doctor-doom': ['orbit', '#8bc68a #b6bcc2', 'M0 -10 L8 -6 V2 L0 10 L-8 2 V-6 Z M-5 -2 L-2 0 M5 -2 L2 0'],
    rocketman: ['streak', '#ffb357 #79c4ff', 'M-8 7 L2 -4 Q5 -9 10 -10 Q10 -3 5 1 L-4 8 M-6 4 L-10 10'],
    'uno-x-comet': ['deal', '#ef393b #3e82dc #f2b934 #2eac72', 'card'],
    'aeres-maachis': ['ignite', '#fff2ae #ffad39 #f1632b', 'spark'],
    'x-lows-get-duckd': ['float', '#ffce43 #e88925', 'M-9 1 Q-3 5 0 0 Q-2 -6 3 -7 Q7 -7 7 -3 L10 -1 L7 0 Q6 8 -2 7 Q-7 7 -9 1 Z'],
    'comet-x-veronicas': ['float', '#e55b35 #e9b04b', 'M-9 1 Q-8 -6 -3 -5 Q1 -10 6 -6 Q10 -3 9 1 Z M-8 5 L7 5'],
    orange: ['spin', '#ed842d #91a756', 'M-8 0 A8 8 0 1 0 8 0 Z M0 0 V7 M0 0 L5 5 M0 0 L-5 5'],
    'comet-x-oddnoteven-nm': ['spin', '#dd4d90 #e7bada', 'M-9 -6 H2 V3 H-6 Z M0 -3 H9 V7 H0 Z'],
    'comet-x-farak-alter-zameen': ['drift', '#bc824c #d5b18b', 'M-10 5 L-5 1 L0 5 L5 1 L10 5 M-10 0 L-5 -4 L0 0 L5 -4 L10 0'],
    'comet-x-farak-alter-asmaan': ['float', '#70a9d6 #cbd9f7', 'M-10 4 Q-6 -2 -2 1 Q1 -9 6 -3 Q12 -3 10 4 Z'],
    'monopoly-fnf': ['deal', '#56a77a #eed38c', 'M-10 -6 H10 V6 H-10 Z M0 -3 A3 3 0 1 1 -0.1 -3 M-7 0 H-5 M5 0 H7'],
    'monopoly-standard': ['spin', '#70ac83 #edc77f', 'M-7 0 A7 7 0 1 0 7 0 A7 7 0 1 0 -7 0 M-2 -3 L0 -4 V4 M-3 4 H3'],
    'comet-x-naru': ['float', '#db805f #cab493', 'M-9 0 H9 Q7 8 0 8 Q-7 8 -9 0 Z M-3 -3 Q-6 -6 -2 -9 M2 -2 L9 -9'],
    radioactive: ['orbit', '#bbef43 #69bb37', 'M0 -2 L-3 -9 A9 9 0 0 1 3 -9 Z M2 1 L9 2 L6 8 Z M-2 1 L-6 8 L-9 2 Z'],
    'fut-shik-up': ['burst', '#e56a36 #d6bca4', 'M-9 4 L-5 1 L-3 4 L1 -6 L3 -1 L9 -5'],
    'extra-toppings-only': ['float', '#e9b74d #72c2d2 #f299b0', 'M-8 0 L-4 -3 M0 4 L3 8 M4 -4 L8 -6'],
    decibel: ['pulse', '#647384 #d2dce5', 'M-9 2 V-2 M-5 5 V-5 M0 9 V-9 M5 6 V-6 M9 2 V-2'],
    spacebound: ['streak', '#72dce1 #9984e2', 'M-10 6 L3 -2 M-7 9 L4 2 M7 -6 L8 -3 L11 -2 L8 -1 L7 2 L6 -1 L3 -2 L6 -3 Z'],
    galactis: ['orbit', '#b3a0ed #7082d3', 'M-5 0 A5 5 0 1 1 5 0 A5 5 0 1 1 -5 0 M-10 5 Q-8 -1 8 -5 Q14 -4 4 2 Q-7 8 -10 5 Z'],
    pataka: ['burst', '#ff7150 #efbb42', 'M0 -3 V-10 M2 -2 L8 -8 M3 0 H10 M2 2 L7 7 M-2 -2 L-8 -8 M-3 0 H-10'],
    'crater-black': ['orbit', '#777d92 #bac1d2', 'M4 -8 A9 9 0 1 0 6 7 Q-3 5 4 -8 Z'],
    'crater-white': ['spin', '#96a0b0 #697280', 'M-4 -8 A9 9 0 1 1 -6 7 Q3 5 -4 -8 Z'],
    tarantula: ['drift', '#796e89 #a99eae', 'M0 0 L-9 -6 M0 0 L3 -10 M0 0 L10 5 M0 0 L-5 9 M-5 -3 Q-2 -2 2 -6 Q3 -2 6 3 Q1 2 -3 5'],
    ludo: ['spin', '#f7b338 #469eac #ed5f55', 'M-7 -7 H7 V7 H-7 Z M-4 -4 H-3 M0 0 H1 M3 4 H4'],
    skribble: ['drift', '#67b9d1 #ecad3c', 'M-10 4 Q8 -14 4 -5 L-3 4 Q12 -4 7 2 L2 8'],
    'comet-x-santanu': ['streak', '#dc4559 #9a94ab', 'M-9 8 Q-5 -2 7 -8 L3 -3 L9 -5 Q1 3 -9 8 Z'],
    tuxedo: ['float', '#746c8b #bec3d2', 'M-8 -5 L0 0 L8 -5 V5 L0 0 L-8 5 Z'],
    jugnu: ['float', '#d1ed77 #93c94e', 'M0 -5 Q-4 -10 -6 -5 Q-7 0 -1 1 Q-4 6 0 8 Q5 5 2 1 Q8 1 7 -4 Q5 -8 0 -5 Z'],
    mango: ['drift', '#f89b40 #e67e70', 'M-6 5 Q-8 -1 -2 -4 Q0 -5 1 -8 Q8 -6 7 1 Q4 11 -6 5 Z M1 -8 Q5 -11 8 -9'],
    splatter: ['burst', '#e87e7c #8ca9c9', 'M-7 0 Q-4 -1 -4 -5 Q0 -2 2 -8 Q2 -1 8 -3 Q5 1 8 5 Q1 3 0 9 Q-1 4 -6 5 Z'],
    crater: ['pulse', '#708099 #a6b4c9', 'M-9 1 Q-7 -6 1 -6 Q9 -5 9 1 Q7 6 0 6 Q-8 6 -9 1 Z M-4 0 Q0 -3 4 0'],
    'x-lows-madagascar': ['drift', '#759550 #de8f53', 'M-8 7 Q-9 -4 8 -8 Q7 5 -8 7 Z M-7 6 L6 -6'],
    'x-lows-frostbite': ['spin', '#79a9cc #c3e7fa', 'M0 -9 V9 M-8 -5 L8 5 M-8 5 L8 -5 M-3 -7 L0 -4 L3 -7'],
    'apex-vienna': ['float', '#a08c70 #bcaa86', 'M-9 6 V-1 Q-9 -9 0 -9 Q9 -9 9 -1 V6 M-5 6 V-1 Q-5 -5 0 -5 Q5 -5 5 -1 V6'],
    'x-lows-moonshadow': ['orbit', '#757eaa #a8aeca', 'M5 -9 A9 9 0 1 0 9 4 Q-2 7 5 -9 Z M8 -6 H11 M9.5 -7.5 V-4.5']
  };
  window.ND_EDITIONS = editions;

  var motionPreference = matchMedia('(prefers-reduced-motion: reduce)');

  var sparkleThemes = {};
  Object.keys(editions).forEach(function (handle) {
    var theme = editions[handle];
    sparkleThemes[handle] = {
      mark: theme[2],
      mode: (['aeres-maachis', 'pataka'].indexOf(handle) >= 0) ? 'ignite' : theme[0] === 'ignite' ? 'float' : theme[0],
      gravity: theme[0] === 'ignite' ? 240 : theme[0] === 'float' ? -12 : theme[0] === 'deal' ? 55 : 20,
      drag: theme[0] === 'streak' ? 0.7 : 2.5,
      lifetime: theme[0] === 'ignite' ? 0.5 : theme[0] === 'orbit' ? 1.1 : 0.8
    };
  });
  var sparklePaths = new Map();

  var canvas = document.createElement('canvas');
  canvas.className = 'nd-trail'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');
  var sparks = [], frame = 0, last = 0, previous = null, lastEmission = 0, strike = null;

  var heatColours = ['#ffffef', '#fff4bf', '#ffdb76', '#ffb348', '#ff832f', '#df501b', '#a72c10', '#801907'];
  var glowTextures;
  function glowTexture(index) {
    if (!glowTextures) glowTextures = heatColours.map(function (colour) {
      var tile = document.createElement('canvas'); tile.width = tile.height = 32;
      var brush = tile.getContext('2d');
      var glow = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
      glow.addColorStop(0, colour); glow.addColorStop(.12, colour);
      glow.addColorStop(.16, colour + '60'); glow.addColorStop(.55, colour + '20'); glow.addColorStop(1, colour + '00');
      brush.fillStyle = glow; brush.fillRect(0, 0, 32, 32);
      return tile;
    });
    return glowTextures[index];
  }
  function resize() {
    var ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * ratio); canvas.height = Math.round(innerHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  resize(); window.addEventListener('resize', resize);

  function draw(now) {
    var dt = Math.min((now - last) / 1000 || 1 / 60, .035); last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    if (strike && now - strike.time < 60) { ctx.globalAlpha = .38; ctx.drawImage(glowTexture(2), strike.x - 26, strike.y - 26, 52, 52); ctx.globalAlpha = 1; }
    sparks = sparks.filter(function (p) { return p.age < p.life; });
    for (var si = 0; si < sparks.length; si++) {
      var p = sparks[si];
      p.age += dt; var t = p.age / p.life;
      var oldX = p.x, oldY = p.y;
      p.vx *= Math.exp(-dt * p.theme.drag); p.vy = p.vy * Math.exp(-dt * p.theme.drag) + (p.shower ? 70 : p.theme.gravity) * dt;
      if (!p.shower && p.theme.mode === 'orbit') { var turn = dt * 2, vx = p.vx; p.vx = vx * Math.cos(turn) - p.vy * Math.sin(turn); p.vy = vx * Math.sin(turn) + p.vy * Math.cos(turn); }
      p.x += p.vx * dt; p.y += (p.shower ? p.fallSpeed : p.vy) * dt;
      if (p.shower) p.x += Math.sin(p.phase + p.age * 1.6) * 30 * dt;
      var alpha = Math.pow(Math.sin(Math.PI * Math.min(1, t)), .7);
      if (p.matchstick) {
        var heat = Math.min(7, Math.floor(t * 8));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = p.shower ? alpha : Math.min(1, (1 - t) / .3);
        if (p.fast || p.shower) { ctx.strokeStyle = heatColours[heat]; ctx.lineWidth = p.size * .7; ctx.beginPath(); ctx.moveTo(oldX, oldY); ctx.lineTo(p.x, p.y); ctx.stroke(); }
        var radius = p.size * (p.fast ? 5 : 7) * (1 - .3 * t);
        ctx.drawImage(glowTexture(heat), p.x - radius, p.y - radius, 2 * radius, 2 * radius);
        ctx.globalAlpha = 1; continue;
      }
      var colour = p.colour.join(',');
      var ember = p.theme.mode === 'ignite';
      ctx.globalCompositeOperation = ember ? 'lighter' : 'source-over';
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(p.big, p.big); ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgb(' + colour + ')'; ctx.fillStyle = 'rgb(' + colour + ')';
      ctx.rotate(p.phase + t * (p.theme.mode === 'spin' ? 1.5 : .4));
      if (ember) {
        ctx.shadowBlur = 5; ctx.shadowColor = 'rgb(' + colour + ')'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(oldX - p.x, oldY - p.y); ctx.stroke();
      } else if (p.theme.mark === 'card') {
        var w = 12, h = 18;
        ctx.scale(.45 + .55 * Math.abs(Math.cos(t * 3)), 1);
        ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 0, 2.8, 6, .4, 0, Math.PI * 2); ctx.stroke();
      } else {
        if (!sparklePaths.has(p.theme.mark)) sparklePaths.set(p.theme.mark, new Path2D(p.theme.mark));
        ctx.scale(.72, .72); ctx.lineWidth = 1.5; ctx.stroke(sparklePaths.get(p.theme.mark));
      }
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    frame = sparks.length ? requestAnimationFrame(draw) : 0;
  }

  function handleAt(e) {
    if (e.editionHandle) return e.editionHandle;
    var el = e.target && e.target.closest ? e.target.closest('[data-edition]') : null;
    return el ? el.dataset.edition : null;
  }

  function emit(e) {
    if (motionPreference.matches || (e.pointerType === 'touch' && e.type === 'pointermove' && !e.pressure)) return;
    var handle = handleAt(e);
    if (!handle) return;                 // only sparkle over an edition (card / product stage)
    var now = performance.now();
    var matchstick = handle === 'aeres-maachis';
    if (!e.shower) { if (now - lastEmission < (matchstick ? 14 : 40)) return; lastEmission = now; }
    var theme = sparkleThemes[handle] || { mark: 'M-6 0 H6 M0 -6 V6', mode: 'float', gravity: 0, drag: 2, lifetime: .7 };
    var palette = (editions[handle] ? editions[handle][1].split(' ') : ['#ffb76a', '#f3cc93']);
    var hex = palette[Math.floor(Math.random() * palette.length)];
    var colour = [1, 3, 5].map(function (offset) { return parseInt(hex.slice(offset, offset + 2), 16); });
    var speed = (previous && now - previous.time < 120) ? Math.hypot(e.clientX - previous.x, e.clientY - previous.y) : 0;
    if (!e.shower) strike = matchstick ? { x: e.clientX, y: e.clientY, time: now } : null;
    if (!e.shower) previous = { x: e.clientX, y: e.clientY, time: now };
    var isCard = theme.mark === 'card';
    var count = e.shower ? 1
      : matchstick ? Math.min(20, 5 + Math.floor(speed * .9))
      : theme.mode === 'ignite' ? Math.min(10, 3 + Math.floor(speed * .2))
      : theme.mode === 'deal' ? 3 : 2;
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2, fast = Math.random() < .35;
      var v = matchstick ? (fast ? 180 + Math.random() * 300 : 24 + Math.random() * 120) : theme.mode === 'ignite' ? 90 + Math.random() * 200 : 30 + Math.random() * 85;
      var big = (isCard ? 2.5 : 2.1) * (e.shower ? 1.25 : 1) * (.85 + Math.random() * .5);
      sparks.push({ matchstick: matchstick, fast: fast, shower: !!e.shower, big: big, fallSpeed: e.shower ? innerHeight * (.34 + Math.random() * .18) : 0, theme: theme, phase: Math.random() * Math.PI * 2, colour: colour, x: e.clientX, y: e.clientY, vx: Math.cos(a) * v, vy: e.shower ? 65 + Math.random() * 65 : Math.sin(a) * v, age: 0, life: e.shower ? 2 + Math.random() * .6 : matchstick ? (fast ? .3 + Math.random() * .37 : .14 + Math.random() * .23) : theme.lifetime + .25 + Math.random() * .3, size: fast ? .4 + Math.random() * .8 : .8 + Math.random() * 1.3 });
    }
    sparks = sparks.slice(-320); if (!frame) frame = requestAnimationFrame(draw);
  }

  document.addEventListener('pointermove', emit, { passive: true });
  document.addEventListener('pointerdown', emit, { passive: true });
  document.addEventListener('pointerleave', function () { previous = null; });

  function clearTrail() { cancelAnimationFrame(frame); frame = 0; last = 0; previous = null; strike = null; sparks = []; ctx.clearRect(0, 0, canvas.width, canvas.height); }
  motionPreference.addEventListener('change', function () { if (motionPreference.matches) clearTrail(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) clearTrail(); });

  // Intro "shower" when a themed product page opens (called by the app after render).
  window.ndShower = function (handle) {
    if (!handle || motionPreference.matches) return;   // every product page, themed if it's an edition else default sparkle
    var start = performance.now(), duration = 1600;    // spread emission over the window → steady fall (not one burst), brisk ~2-3s
    var count = Math.max(60, Math.min(120, Math.round(innerWidth / 13))), emitted = 0;
    function shower(now) {
      if (motionPreference.matches || document.hidden) return;
      var progress = Math.min(1, (now - start) / duration);
      var target = Math.round(count * progress);       // linear = steady trickle, not a front-loaded dump
      while (emitted < target) {
        var lane = (emitted * .618034 + Math.random() * .08) % 1;
        emit({ editionHandle: handle, clientX: innerWidth * (.015 + .97 * lane), clientY: innerHeight * (Math.random() * .22 - .06), shower: true });
        emitted++;
      }
      if (progress < 1) requestAnimationFrame(shower);
    }
    requestAnimationFrame(shower);
  };

  // Continuous gentle rain while a themed product page is open (keeps it alive, like Nordden).
  var ambientTimer = null;
  window.ndAmbient = function (handle) {
    window.ndStopAmbient();
    if (!handle || !editions[handle] || motionPreference.matches) return;
    var started = performance.now();
    ambientTimer = setInterval(function () {
      if (performance.now() - started > 3000) { window.ndStopAmbient(); return; } // run only ~3s then stop
      if (document.hidden || motionPreference.matches) return;
      var n = 3 + Math.floor(Math.random() * 3);
      for (var i = 0; i < n; i++) {
        emit({ editionHandle: handle, clientX: innerWidth * (.015 + .97 * Math.random()), clientY: innerHeight * (Math.random() * .16 - .06), shower: true });
      }
    }, 300);
  };
  window.ndStopAmbient = function () { if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; } };
})();
