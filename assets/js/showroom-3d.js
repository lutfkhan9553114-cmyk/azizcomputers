/* ==========================================================================
   THE SHOWROOM'S 3D SHOWCASE (fetched by showroom.js when the visitor gets
   close to the end of the laptop wall)
   --------------------------------------------------------------------------
   Everything here is drawn in code with three.js (assets/vendor/three, a copy trimmed to the parts used
   here: read its README before using another THREE class):
   no 3D model files and no copied artwork. The box art, the wallpaper and
   the circuit board are painted on canvases; the laptop is modelled on the
   18-inch ROG Strix (body, lit keyboard, light bar, tri-fan cooling...).

   The whole scene follows one number, t (0 to 1), which showroom.js takes
   from the scroll position, so scrolling back plays it backwards:

     0.00  the emblem glows in the dark
     0.06  it settles onto the box as the box appears
     0.16  the box leans back            0.26  its lid opens, red light
     0.36  the laptop rises out          0.50  its screen opens, lights up
     0.60  a full turn                   0.76  it comes apart, parts labelled

   Behind it, a wall of pointed black blocks that push out and glow red
   under the pointer (on touch screens a slow light wanders over it).
   ========================================================================== */

import * as THREE from '../vendor/three/three-r187.min.js';

const { RoundedBoxGeometry, RoomEnvironment, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = THREE;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const mix = (a, b, k) => a + (b - a) * k;
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const out3 = (x) => 1 - Math.pow(1 - x, 3);
const in2 = (x) => x * x;
const outBack = (x) => { const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const RED = new THREE.Color('#ff2238');

/* ------------------------------------------------------------------ paint */
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) { t.colorSpace = THREE.SRGBColorSpace; }
  t.anisotropy = 8;
  return t;
}
function spaced(g, text, x, y, spacing, align) {
  /* letter-spaced text that works everywhere (ctx.letterSpacing is not in every browser) */
  const widths = [...text].map((ch) => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let at = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const keep = g.textAlign;
  g.textAlign = 'left';
  [...text].forEach((ch, i) => { g.fillText(ch, at, y); at += widths[i] + spacing; });
  g.textAlign = keep;
  return total;
}
const SANS = '"Public Sans", system-ui, sans-serif';

/* the "ROG STRIX" emblem: slanted heavy letters with a red light in them */
function drawEmblem(g, cx, cy, s, glow) {
  g.save();
  g.translate(cx, cy);
  g.transform(1, 0, -0.24, 1, 0, 0);
  const grad = g.createLinearGradient(0, -110 * s, 0, 40 * s);
  grad.addColorStop(0, '#ff8f9a');
  grad.addColorStop(0.45, '#ff2a40');
  grad.addColorStop(1, '#9d0016');
  g.fillStyle = grad;
  g.shadowColor = 'rgba(255,30,55,' + glow + ')';
  g.shadowBlur = 40 * s;
  g.font = '800 ' + Math.round(168 * s) + 'px ' + SANS;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText('ROG', 0, 20 * s);
  g.shadowBlur = 18 * s;
  g.fillStyle = '#fff';
  g.font = '600 ' + Math.round(40 * s) + 'px ' + SANS;
  spaced(g, 'STRIX', 6 * s, 82 * s, 26 * s, 'center');
  /* two blades under the letters */
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-150 * s, 38 * s); g.lineTo(-20 * s, 38 * s); g.lineTo(-30 * s, 46 * s); g.lineTo(-160 * s, 46 * s); g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(30 * s, 38 * s); g.lineTo(160 * s, 38 * s); g.lineTo(150 * s, 46 * s); g.lineTo(20 * s, 46 * s); g.closePath(); g.fill();
  g.restore();
}

function shards(g, w, h, light) {
  /* the angular red graphic across the box */
  const a = g.createLinearGradient(0, h, w, 0);
  a.addColorStop(0, light ? '#ff3349' : '#c4001c');
  a.addColorStop(0.55, light ? '#ff1f3a' : '#6d0010');
  a.addColorStop(1, light ? '#40000a' : '#14000a');
  g.fillStyle = a;
  g.beginPath();
  g.moveTo(0, h * 0.78); g.lineTo(w * 0.62, h * 0.36); g.lineTo(w * 0.7, h * 0.4); g.lineTo(w * 0.12, h); g.lineTo(0, h); g.closePath();
  g.fill();
  g.globalAlpha = 0.55;
  g.beginPath();
  g.moveTo(w * 0.52, h); g.lineTo(w, h * 0.55); g.lineTo(w, h * 0.66); g.lineTo(w * 0.66, h); g.closePath();
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = light ? '#ffd1d6' : '#ff4a5e';
  g.lineWidth = light ? 3 : 2;
  g.shadowColor = '#ff2238';
  g.shadowBlur = light ? 24 : 0;
  g.beginPath(); g.moveTo(0, h * 0.78); g.lineTo(w * 0.62, h * 0.36); g.stroke();
  g.beginPath(); g.moveTo(w * 0.52, h); g.lineTo(w, h * 0.55); g.stroke();
  g.shadowBlur = 0;
}

function boxArt(o, logo) {
  const W = 1024, H = 784, p = o.parts || {};
  const name = o.name || 'STRIX';
  const model = (/\bG\d{2}\b/.exec(name) || [''])[0];
  const draw = (g, light) => {
    g.fillStyle = light ? '#000' : '#0a0a0c';
    g.fillRect(0, 0, W, H);
    if (!light) {
      g.strokeStyle = 'rgba(255,255,255,0.035)';
      g.lineWidth = 1;
      for (let x = -H; x < W; x += 7) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
    }
    shards(g, W, H, light);
    drawEmblem(g, 300, 330, 1.05, light ? 0.9 : 0.4);
    if (model) {
      g.save();
      g.font = '800 250px ' + SANS;
      g.textAlign = 'right';
      g.lineWidth = light ? 3 : 2.5;
      g.strokeStyle = light ? 'rgba(255,60,80,0.9)' : 'rgba(255,255,255,0.85)';
      g.transform(1, 0, -0.18, 1, 0, 0);
      g.strokeText(model, W - 20, 420);
      g.restore();
    }
    if (!light) {
      if (logo) { const lh = 30, lw = logo.width * lh / logo.height; g.drawImage(logo, 56, 52, lw, lh); }
      g.fillStyle = 'rgba(255,255,255,0.72)';
      g.font = '600 19px ' + SANS;
      const specs = [p.cpu, p.gpu].filter(Boolean).join('   |   ').toUpperCase();
      if (specs) { spaced(g, specs, 58, H - 58, 3.4, 'left'); }
      if (p.display) {
        g.textAlign = 'right';
        g.font = '700 22px ' + SANS;
        g.fillText(p.display.replace(/ · /g, '  '), W - 56, 82);
        g.textAlign = 'left';
      }
    }
  };
  const [c1, g1] = canvas(W, H); draw(g1, false);
  const [c2, g2] = canvas(W, H); draw(g2, true);
  /* glossy print on matte board */
  const [c3, g3] = canvas(W, H);
  g3.drawImage(c2, 0, 0);
  const px = g3.getImageData(0, 0, W, H), d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] + d[i + 1] + d[i + 2] > 60 ? 46 : 178;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  g3.putImageData(px, 0, 0);
  return { map: tex(c1), emissive: tex(c2), rough: tex(c3, false) };
}

function sideArt(o, logo, flip) {
  const [c, g] = canvas(1024, 192);
  g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, 1024, 192);
  g.fillStyle = '#d0142c'; g.fillRect(0, 170, 1024, 22);
  g.fillStyle = '#fff';
  g.font = '700 62px ' + SANS;
  g.save();
  g.transform(1, 0, -0.2, 1, 0, 0);
  spaced(g, 'ROG STRIX', 90, 118, 14, 'left');
  g.restore();
  if (o.model) { g.fillStyle = '#ff3349'; g.font = '800 62px ' + SANS; g.fillText(o.model, 560, 118); }
  if (logo && !flip) { const lh = 34, lw = logo.width * lh / logo.height; g.drawImage(logo, 1024 - lw - 70, 72, lw, lh); }
  return tex(c);
}

function innerArt() {
  const [c, g] = canvas(1024, 784);
  const r = g.createRadialGradient(512, 400, 40, 512, 400, 620);
  r.addColorStop(0, '#5a0410'); r.addColorStop(0.55, '#1c0106'); r.addColorStop(1, '#050102');
  g.fillStyle = r; g.fillRect(0, 0, 1024, 784);
  g.strokeStyle = 'rgba(255,60,80,0.12)';
  g.lineWidth = 2;
  for (let i = -8; i < 14; i++) { g.beginPath(); g.moveTo(i * 90, 0); g.lineTo(i * 90 + 520, 784); g.stroke(); }
  /* the emblem, printed faintly inside the lid */
  g.globalAlpha = 0.5;
  drawEmblem(g, 512, 400, 1.5, 0.6);
  g.globalAlpha = 1;
  return tex(c);
}

function wallpaper(o) {
  const W = 1280, H = 800;
  const [c, g] = canvas(W, H);
  const r = g.createRadialGradient(W * 0.36, H * 0.6, 30, W * 0.42, H * 0.55, W * 0.8);
  r.addColorStop(0, '#5c0815'); r.addColorStop(0.35, '#1e0207'); r.addColorStop(1, '#030102');
  g.fillStyle = r; g.fillRect(0, 0, W, H);
  /* neon ribbons */
  const ribbon = (y0, y1, col, wdt, blur) => {
    g.strokeStyle = col; g.lineWidth = wdt; g.shadowColor = col; g.shadowBlur = blur;
    g.beginPath(); g.moveTo(-40, y0);
    g.bezierCurveTo(W * 0.3, y0 - 260, W * 0.55, y1 + 220, W + 40, y1); g.stroke();
  };
  ribbon(700, 220, 'rgba(255,40,70,0.95)', 5, 40);
  ribbon(740, 280, 'rgba(255,90,40,0.7)', 2.5, 24);
  ribbon(660, 180, 'rgba(230,40,255,0.55)', 2, 30);
  g.shadowBlur = 0;
  g.save();
  g.globalAlpha = 0.9;
  g.translate(W * 0.68, H * 0.5);
  g.transform(1, 0, -0.24, 1, 0, 0);
  g.font = '800 230px ' + SANS;
  g.textAlign = 'center';
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.strokeText('STRIX', 0, 70);
  g.restore();
  drawEmblem(g, W * 0.27, H * 0.42, 0.62, 0.9);
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.font = '600 20px ' + SANS;
  spaced(g, (o.name || '').toUpperCase(), W - 60, H - 46, 4, 'right');
  return tex(c);
}

function lidArt() {
  const W = 1024, H = 724;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#202227'; g.fillRect(0, 0, W, H);
  /* the diagonal split of the lid, with a fine texture on one side */
  g.fillStyle = '#1a1c20';
  g.beginPath(); g.moveTo(W * 0.42, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(W * 0.18, H); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.045)'; g.lineWidth = 1;
  for (let x = 0; x < W * 2; x += 5) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x - H * 0.4, H); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.fillRect(0, 0, W, 2);
  /* the two slashes of the logo, printed dark and glossy (they light up red when the laptop is on) */
  g.save(); g.translate(W * 0.73, H * 0.36); g.transform(1, 0, -0.24, 1, 0, 0);
  g.fillStyle = '#0c0d10';
  g.beginPath(); g.moveTo(-70, -10); g.lineTo(70, -38); g.lineTo(70, -26); g.lineTo(-70, 2); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-70, 14); g.lineTo(70, -14); g.lineTo(70, -6); g.lineTo(-70, 22); g.closePath(); g.fill();
  g.restore();
  const [c2, g2] = canvas(W, H);
  g2.fillStyle = '#9a9a9a'; g2.fillRect(0, 0, W, H);
  g2.fillStyle = '#c8c8c8';
  g2.beginPath(); g2.moveTo(W * 0.42, 0); g2.lineTo(W, 0); g2.lineTo(W, H); g2.lineTo(W * 0.18, H); g2.closePath(); g2.fill();
  /* glossy slanted emblem */
  const [c3, g3] = canvas(W, H);
  g3.fillStyle = '#000'; g3.fillRect(0, 0, W, H);
  g3.save(); g3.translate(W * 0.73, H * 0.36); g3.transform(1, 0, -0.24, 1, 0, 0);
  g3.fillStyle = '#ff2238'; g3.shadowColor = '#ff2238'; g3.shadowBlur = 16;
  g3.beginPath(); g3.moveTo(-70, -10); g3.lineTo(70, -38); g3.lineTo(70, -26); g3.lineTo(-70, 2); g3.closePath(); g3.fill();
  g3.beginPath(); g3.moveTo(-70, 14); g3.lineTo(70, -14); g3.lineTo(70, -6); g3.lineTo(-70, 22); g3.closePath(); g3.fill();
  g3.restore();
  return { map: tex(c), rough: tex(c2, false), emissive: tex(c3) };
}

function deckArt() {
  const W = 1024, H = 754;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#25282c'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) { g.fillStyle = 'rgba(255,255,255,' + (0.012 + Math.random() * 0.012) + ')'; g.fillRect(0, y, W, 1); }
  /* the keyboard well (keys sit on it) */
  const kx = (W - 2.98 / 3.99 * W) / 2, ky = (1.47 - 1.17) / 2.94 * H, kw = 2.98 / 3.99 * W, kh = 1.16 / 2.94 * H;
  g.fillStyle = '#141619';
  g.beginPath();
  if (g.roundRect) { g.roundRect(kx, ky, kw, kh, 10); } else { g.rect(kx, ky, kw, kh); }
  g.fill();
  /* grille above the keys */
  g.fillStyle = 'rgba(0,0,0,0.55)';
  for (let x = kx + 10; x < kx + kw - 10; x += 9) { for (let y = 10; y < ky - 12; y += 9) { g.beginPath(); g.arc(x, y + 6, 2.2, 0, 6.3); g.fill(); } }
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.font = '600 13px ' + SANS;
  spaced(g, 'REPUBLIC  OF  STRIX', W - 40, H - 22, 3, 'right');
  return tex(c);
}

function pcbArt() {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#0d1311'; g.fillRect(0, 0, W, H);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = 'rgba(196,150,62,' + (0.25 + rnd() * 0.35) + ')';
    g.lineWidth = rnd() < 0.2 ? 3 : 1.2;
    let x = rnd() * W, y = rnd() * H;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      const d = rnd() * 120 + 20, dir = Math.floor(rnd() * 4);
      if (dir === 0) { x += d; } else if (dir === 1) { y += d; } else if (dir === 2) { x += d * 0.7; y += d * 0.7; } else { x -= d * 0.7; y += d * 0.7; }
      g.lineTo(x, y);
    }
    g.stroke();
    g.fillStyle = 'rgba(214,170,80,0.8)'; g.beginPath(); g.arc(x, y, 2.6, 0, 6.3); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '600 11px ' + SANS;
  for (let i = 0; i < 40; i++) { g.fillText(['C', 'R', 'U', 'L', 'Q'][i % 5] + Math.floor(rnd() * 400), rnd() * W, rnd() * H); }
  for (const [x, y] of [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24], [W * 0.5, H * 0.5]]) {
    g.strokeStyle = '#c9a24e'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 11, 0, 6.3); g.stroke();
    g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 7, 0, 6.3); g.fill();
  }
  return tex(c);
}

function labelArt(lines, w = 512, h = 160, bg = '#121315', fg = '#e9e9e9') {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  lines.forEach((l, i) => { g.font = (i ? '500 ' : '700 ') + (i ? 22 : 30) + 'px ' + SANS; g.fillText(l, 24, 48 + i * 36); });
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.strokeRect(10, 10, w - 20, h - 20);
  return tex(c);
}

function stripArt() {
  const [c, g] = canvas(512, 8);
  const gr = g.createLinearGradient(0, 0, 512, 0);
  ['#ff0040', '#ff7a00', '#ffe600', '#00ff7a', '#00c8ff', '#7a3cff', '#ff00d4', '#ff0040'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
  g.fillStyle = gr; g.fillRect(0, 0, 512, 8);
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function grilleArt() {
  const [c, g] = canvas(256, 64);
  g.fillStyle = '#16181b'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#050506';
  for (let x = 6; x < 256; x += 9) { g.fillRect(x, 8, 5, 48); }
  return tex(c);
}

function softSpot(inner, outer) {
  const [c, g] = canvas(256, 256);
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, inner); r.addColorStop(1, outer);
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return tex(c);
}

function loadImage(src) {
  return new Promise((ok) => {
    if (!src) { ok(null); return; }
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  });
}

/* ======================================================================= */
export function createShowcase(o) {
  const host = o.host, cv = o.canvas, small = !!o.small;
  const S = {
    target: 0, t: 0, shown: -1, active: false, still: !!o.still, built: false,
    pointer: null, raf: 0, last: 0, time: 0, w: 1, h: 1, disposed: false
  };
  const api = {
    setProgress(t, now) {
      const v = clamp01(t);
      const moved = v !== S.target;
      S.target = v;
      if (now) { S.t = v; }
      if (S.built && S.still && (moved || now)) { frame(performance.now(), true); }
    },
    setActive(on) {
      if (on === S.active) { return; }
      S.active = on;
      Q.prev = 0;
      if (on && S.built && !S.raf && !S.still) { S.last = 0; S.raf = requestAnimationFrame(loop); }
    },
    setPointer(x, y) { S.pointer = x == null ? null : { x, y }; },
    dispose() { S.disposed = true; cancelAnimationFrame(S.raf); renderer && renderer.dispose(); }
  };

  let renderer = null;
  const fonts = document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load('800 100px "Public Sans"'), document.fonts.load('600 100px "Public Sans"')]).catch(() => null)
    : Promise.resolve();
  Promise.all([fonts, loadImage(o.logo && o.logo.src)]).then(([, logo]) => {
    if (S.disposed) { return; }
    try { build(logo); } catch (e) { console.warn('Showroom 3D:', e); host.classList.add('is-flat'); }
  });

  /* ------------------------------------------------------------- build */
  let envTex, scene, camera, composer, bloom, wall, lights = {}, box, emblem, lap, labels = [], spot;
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4();

  function build(logo) {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !small;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color('#050203');
    scene.fog = new THREE.Fog('#050203', 24, 44);
    const pm = new THREE.PMREMGenerator(renderer);
    envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.3;
    pm.dispose();

    camera = new THREE.PerspectiveCamera(28, 1, 0.1, 120);

    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.55, 0.8);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const name = (o.product && o.product.name) || '';
    const model = (/\bG\d{2}\b/.exec(name) || [''])[0];
    const short = 'ROG Strix ' + model;

    makeLights();
    makeStage();
    makeWall();
    makeBox({ parts: o.parts, name: short, model }, logo);
    makeEmblem();
    makeLaptop({ name: short });
    makeLabels();

    resize();
    if (window.ResizeObserver) { new ResizeObserver(resize).observe(host); } else { window.addEventListener('resize', resize); }
    S.built = true;
    frame(performance.now(), true);
    if (o.onReady) { o.onReady(); }
    if (S.active && !S.still) { S.raf = requestAnimationFrame(loop); }
  }

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    if (w === S.w && h === S.h) { return; }
    S.w = w; S.h = h;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 38 : 28;
    camera.updateProjectionMatrix();
    if (S.built) { frame(performance.now(), true); }
  }

  /* --------------------------------------------------------------- lights */
  function makeLights() {
    scene.add(new THREE.HemisphereLight('#3a2a2e', '#000000', 0.6));
    const key = new THREE.DirectionalLight('#fff1ea', 1.6);
    key.position.set(3.5, 8, 6);
    key.castShadow = !small;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
    key.shadow.bias = -0.0004;
    key.shadow.radius = 6;
    scene.add(key);
    const rimL = new THREE.SpotLight('#ff1c34', 260, 30, 0.55, 0.9, 1.6);
    rimL.position.set(-7, 4.5, -3.5);
    const rimR = new THREE.SpotLight('#ff3a4e', 220, 30, 0.55, 0.9, 1.6);
    rimR.position.set(7, 3.2, -2.5);
    const top = new THREE.SpotLight('#ffe2dc', 140, 30, 0.42, 1, 1.5);
    top.position.set(0, 11, 2.5);
    [rimL, rimR, top].forEach((l) => { l.target.position.set(0, 1.2, 0); scene.add(l, l.target); });
    const inside = new THREE.PointLight('#ff1a30', 0, 6, 2);
    const glow = new THREE.PointLight('#ff2a40', 0, 9, 2);
    glow.position.set(0, 0.25, 0.6);
    const cursor = new THREE.PointLight('#ff2238', 18, 7, 1.6);
    scene.add(inside, glow, cursor);
    lights = { key, rimL, rimR, top, inside, glow, cursor, hemi: null };
  }

  /* -------------------------------------------------------- floor & glow */
  function makeStage() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 30),
      /* its own, much dimmer copy of the room light: at this low angle the full one turns the floor grey */
      new THREE.MeshStandardMaterial({ color: '#070405', roughness: 0.56, metalness: 0.3, envMap: envTex, envMapIntensity: 0.035 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 4);
    floor.receiveShadow = !small;
    scene.add(floor);
    /* a red pool of light on the floor under the showpiece */
    spot = new THREE.Mesh(
      new THREE.PlaneGeometry(7.5, 7.5),
      new THREE.MeshBasicMaterial({ map: softSpot('rgba(255,40,60,0.45)', 'rgba(255,40,60,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    );
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(0, 0.01, 0.4);
    scene.add(spot);
  }

  /* --------------------------------------- the wall of pointed blocks */
  const WALL_Z = -7.5;
  function makeWall() {
    const cell = 0.46, cols = 76, rows = 50;
    const geo = new THREE.ConeGeometry(cell * 0.71, cell * 0.62, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.36, metalness: 0.6, flatShading: true });
    const n = cols * rows;
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const glow = new Float32Array(n);
    const glowAttr = new THREE.InstancedBufferAttribute(glow, 1);
    glowAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGlow', glowAttr);
    /* the blocks stand still on the CPU side: the push towards the viewer and the slow wave are worked out
       on the graphics chip from each block's glow and place, so a frame only sends 3,800 numbers */
    const uTime = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aGlow;\nuniform float uTime;\nvarying float vGlow;\nvarying float vTip;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvTip = clamp(position.z / ' + (cell * 0.62).toFixed(3) + ' + 0.5, 0.0, 1.0);\n' +
          'vec2 at = instanceMatrix[3].xy;\n' +
          'transformed.z += aGlow * 0.42 + 0.04 * sin(at.x * 0.9 + uTime * 0.8) * cos(at.y * 0.7 + uTime * 0.6);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow;\nvarying float vTip;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.07, 0.12) * vGlow * (0.25 + 1.6 * vTip * vTip);');
    };
    const pos = [], col = new THREE.Color();
    const dark = new THREE.Color('#0d0c0e'), deep = new THREE.Color('#4a0611'), hot = new THREE.Color('#8a0c1c');
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = (c - cols / 2 + 0.5) * cell;
        const y = r * cell + cell / 2 - 1.2;
        pos.push(x, y);
        tmpM.makeTranslation(x, y, 0);
        mesh.setMatrixAt(i, tmpM);
        /* red rising from the floor and from the sides, dark behind the showpiece */
        const nx = x / 14, ny = (y - 1.5) / 8;
        const side = Math.min(1, Math.abs(nx) * 1.1);
        const floorGlow = Math.max(0, 1 - (y + 1.2) / 4);
        const centre = Math.exp(-(nx * nx * 7 + ny * ny * 3));
        const k = clamp01(0.15 + side * 0.55 + floorGlow * 0.55 - centre * 0.45 + (Math.sin(x * 1.7 + y * 2.3) * 0.5 + 0.5) * 0.12);
        col.copy(dark).lerp(deep, k);
        if (k > 0.75) { col.lerp(hot, (k - 0.75) * 2); }
        mesh.setColorAt(i, col);
      }
    }
    mesh.instanceColor.needsUpdate = true;
    mesh.position.z = WALL_Z;
    mesh.frustumCulled = false;
    scene.add(mesh);
    mesh.instanceMatrix.needsUpdate = true;
    wall = { mesh, pos, glow, glowAttr, n, uTime, hit: new THREE.Vector3() };
    updateWall(0, 0, true);
  }

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -WALL_Z), ndc = new THREE.Vector2();
  function updateWall(dt, time, force) {
    const W = wall;
    let px, py, live = false;
    if (S.pointer) {
      ndc.set(S.pointer.x, S.pointer.y);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, W.hit)) { px = W.hit.x; py = W.hit.y; live = true; }
    }
    if (!live) {
      /* a slow light wandering over the wall */
      px = Math.sin(time * 0.23) * 7 + Math.sin(time * 0.61) * 2;
      py = 2.2 + Math.sin(time * 0.31 + 1) * 2.4;
    }
    lights.cursor.position.set(px, py, WALL_Z + 1.6);
    lights.cursor.intensity = mix(lights.cursor.intensity, live ? 26 : 12, 0.08);
    const sig = live ? 1.25 : 1.6, amp = live ? 1 : 0.55;
    const k = force ? 1 : 1 - Math.pow(0.9, dt * 60);
    const decay = force ? 1 : 1 - Math.pow(0.965, dt * 60);
    const reach = sig * sig * 9;
    for (let i = 0; i < W.n; i++) {
      const dx = W.pos[i * 2] - px, dy = W.pos[i * 2 + 1] - py, d2 = dx * dx + dy * dy;
      const cur = W.glow[i];
      if (d2 > reach && cur < 0.001) { W.glow[i] = 0; continue; }
      const g = d2 > reach ? 0 : Math.exp(-d2 / (sig * sig)) * amp;
      /* glow rises fast and fades slowly, leaving a trail */
      W.glow[i] = g > cur ? cur + (g - cur) * k : cur + (g - cur) * decay;
    }
    W.uTime.value = time;
    W.glowAttr.needsUpdate = true;
  }

  /* --------------------------------------------------------------- the box */
  const BW = 4.75, BH = 0.86, BD = 3.62, BT = 0.05;
  function makeBox(info, logo) {
    const art = boxArt(info, logo);
    const black = new THREE.MeshStandardMaterial({ color: '#0d0d10', roughness: 0.6, metalness: 0.05 });
    const pivot = new THREE.Group();            /* the box's front-bottom edge */
    const body = new THREE.Group();
    body.position.z = -BD / 2;                   /* box centred behind the pivot edge */
    pivot.add(body);
    const part = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !small; body.add(m); return m; };
    /* the tray: floor and four walls */
    part(new THREE.BoxGeometry(BW, BT, BD), black, 0, BT / 2, 0);
    const sideFront = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, map: sideArt(info, logo) });
    const sideBack = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, map: sideArt(info, logo, true) });
    const wallMats = (face) => [black, black, black, black, face, black];
    const wf = part(new THREE.BoxGeometry(BW, BH - BT, BT), wallMats(sideFront), 0, BH / 2, BD / 2 - BT / 2);
    const wb = part(new THREE.BoxGeometry(BW, BH - BT, BT), wallMats(sideBack), 0, BH / 2, -BD / 2 + BT / 2);
    wb.rotation.y = Math.PI;
    const sideL = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, map: sideArt(info, null, true) });
    const wl = part(new THREE.BoxGeometry(BD - BT * 2, BH - BT, BT), wallMats(sideL), -BW / 2 + BT / 2, BH / 2, 0);
    wl.rotation.y = -Math.PI / 2;
    const wr = part(new THREE.BoxGeometry(BD - BT * 2, BH - BT, BT), wallMats(sideL), BW / 2 - BT / 2, BH / 2, 0);
    wr.rotation.y = Math.PI / 2;
    /* red foam bed inside */
    const foam = part(new THREE.BoxGeometry(BW - BT * 2, 0.12, BD - BT * 2),
      new THREE.MeshStandardMaterial({ color: '#2a0409', roughness: 0.9, emissive: '#ff1830', emissiveIntensity: 0 }), 0, BT + 0.06, 0);
    /* the lid, hinged at the back top edge */
    const hinge = new THREE.Group();
    hinge.position.set(0, BH, -BD / 2);
    body.add(hinge);
    const lidMats = [black, black,
      new THREE.MeshStandardMaterial({ color: '#ffffff', map: art.map, emissiveMap: art.emissive, emissive: '#ffffff', emissiveIntensity: 0, roughnessMap: art.rough, roughness: 1, metalness: 0.1 }),
      (() => { const t = innerArt(); return new THREE.MeshStandardMaterial({ color: '#ffffff', map: t, emissiveMap: t, roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0 }); })(),
      black, black];
    const lid = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.02, BT, BD + 0.02), lidMats);
    lid.position.set(0, -BT / 2 + 0.002, BD / 2 + 0.01);
    lid.castShadow = !small;
    hinge.add(lid);
    /* the edges of the lid hang over the walls a little */
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.04, 0.16, BT * 0.6), black);
    skirt.position.set(0, -0.08, BD + 0.02);
    hinge.add(skirt);
    scene.add(pivot);
    const mats = [];
    pivot.traverse((m) => { if (m.material) { [].concat(m.material).forEach((x) => { if (mats.indexOf(x) < 0) { mats.push(x); } }); } });
    mats.forEach((x) => { x.transparent = true; x.userData.op = 1; });
    box = { pivot, body, hinge, lidFace: lidMats[2], inner: lidMats[3], foam, mats };
  }
  function boxOpacity(a) {
    box.mats.forEach((x) => { x.opacity = a; x.depthWrite = a > 0.98; });
    box.pivot.visible = a > 0.005;
  }

  /* ----------------------------------------------------------- the emblem */
  function makeEmblem() {
    const [c, g] = canvas(1024, 512);
    drawEmblem(g, 512, 250, 1.6, 1);
    const t = tex(c);
    emblem = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.6),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    );
    scene.add(emblem);
  }

  /* ------------------------------------------------------------- the laptop */
  const LW = 3.99, LD = 2.94, LH = 0.268;
  function makeLaptop(info) {
    const shell = new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.46, metalness: 0.55 });
    const shellDark = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.55, metalness: 0.4 });
    const plastic = new THREE.MeshStandardMaterial({ color: '#101113', roughness: 0.7, metalness: 0.1 });
    const copper = new THREE.MeshStandardMaterial({ color: '#c77b45', roughness: 0.22, metalness: 1 });
    const alu = new THREE.MeshStandardMaterial({ color: '#b8bdc4', roughness: 0.3, metalness: 1 });
    const silver = new THREE.MeshStandardMaterial({ color: '#d7d9dc', roughness: 0.18, metalness: 1 });
    const chip = new THREE.MeshStandardMaterial({ color: '#0c0d0f', roughness: 0.35, metalness: 0.2 });
    const gold = new THREE.MeshStandardMaterial({ color: '#d4a74a', roughness: 0.25, metalness: 1 });

    const root = new THREE.Group();
    const L = { root, parts: [], anchors: {}, fans: [] };
    const add = (parent, geo, mat, x, y, z, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (shadow && !small) { m.castShadow = true; m.receiveShadow = true; }
      parent.add(m);
      return m;
    };
    const group = (name, off, delay = 0, rot) => {
      const g = new THREE.Group();
      g.name = name;
      root.add(g);
      L.parts.push({ g, off: new THREE.Vector3(...off), delay, rot: rot || null });
      return g;
    };
    const anchor = (key, parent, x, y, z) => { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); L.anchors[key] = a; };
    const deco = (parent, w, d, map, x, y, z, extra) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial(Object.assign({ map, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }, extra || {})));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      if (!small) { m.receiveShadow = true; }
      parent.add(m);
      return m;
    };

    /* bottom cover, with the light bar along its front edge */
    const bottom = group('bottom', [0, -0.95, 0], 0);
    add(bottom, new RoundedBoxGeometry(LW, 0.07, LD, 4, 0.03), shellDark, 0, 0.035, 0);
    const ribs = new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.6, metalness: 0.3 });
    for (let i = 0; i < 7; i++) { add(bottom, new THREE.BoxGeometry(LW * 0.9, 0.012, 0.02), ribs, 0, 0.076, -1.1 + i * 0.36); }
    const strip = stripArt();
    const barMat = new THREE.MeshBasicMaterial({ map: strip, toneMapped: false, color: new THREE.Color(0, 0, 0) });
    add(bottom, new THREE.BoxGeometry(LW * 0.92, 0.014, 0.012), barMat, 0, 0.022, LD / 2 + 0.004, false);
    add(bottom, new THREE.BoxGeometry(0.012, 0.014, LD * 0.5), barMat, -LW / 2 - 0.004, 0.022, LD * 0.2, false);
    add(bottom, new THREE.BoxGeometry(0.012, 0.014, LD * 0.5), barMat, LW / 2 + 0.004, 0.022, LD * 0.2, false);
    L.bar = barMat;

    /* main board */
    const board = group('board', [0, -0.36, 0], 0.08);
    const pcb = new THREE.MeshStandardMaterial({ map: pcbArt(), roughness: 0.55, metalness: 0.25 });
    add(board, new THREE.BoxGeometry(3.62, 0.018, 1.62), [chip, chip, pcb, chip, chip, chip], 0, 0.086, -0.48);
    /* processor and graphics chip */
    add(board, new THREE.BoxGeometry(0.42, 0.012, 0.3), new THREE.MeshStandardMaterial({ color: '#1d5f3c', roughness: 0.5 }), 0.52, 0.1, -0.45);
    add(board, new THREE.BoxGeometry(0.3, 0.012, 0.2), silver, 0.52, 0.11, -0.45);
    add(board, new THREE.BoxGeometry(0.56, 0.012, 0.52), chip, -0.5, 0.1, -0.5);
    add(board, new THREE.BoxGeometry(0.26, 0.01, 0.22), new THREE.MeshStandardMaterial({ color: '#2a2b30', roughness: 0.12, metalness: 0.6 }), -0.5, 0.11, -0.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(board, new THREE.BoxGeometry(0.12, 0.012, 0.1), chip, -0.5 + Math.cos(a) * 0.42, 0.102, -0.5 + Math.sin(a) * 0.4);
    }
    for (let i = 0; i < 6; i++) { add(board, new THREE.BoxGeometry(0.1, 0.07, 0.1), new THREE.MeshStandardMaterial({ color: '#3a3c40', roughness: 0.4, metalness: 0.7 }), 0.18 + i * 0.13, 0.13, -0.08); }
    anchor('cpu', board, 0.52, 0.12, -0.45);
    anchor('gpu', board, -0.5, 0.12, -0.5);

    /* cooling: copper plates, heat pipes, fin stacks */
    const cool = group('cool', [0, 0.42, 0], 0.16);
    add(cool, new THREE.BoxGeometry(0.5, 0.025, 0.4), copper, 0.52, 0.13, -0.45);
    add(cool, new THREE.BoxGeometry(0.62, 0.025, 0.56), copper, -0.5, 0.13, -0.5);
    const pipe = (pts) => add(cool, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, 0.03, 10), copper, 0, 0, 0);
    pipe([[-1.9, 0.15, -1.15], [-1.45, 0.15, -1.05], [-0.8, 0.155, -0.62], [0.6, 0.155, -0.5], [1.4, 0.15, -1.05], [1.9, 0.15, -1.15]]);
    pipe([[-1.85, 0.15, -1.25], [-1.2, 0.15, -1.2], [-0.5, 0.155, -0.42], [0.45, 0.155, -0.38], [1.2, 0.15, -1.2], [1.85, 0.15, -1.25]]);
    pipe([[-1.7, 0.15, -1.33], [-0.9, 0.15, -1.1], [-0.4, 0.155, -0.6], [0.3, 0.155, -0.58], [0.9, 0.15, -1.1], [1.7, 0.15, -1.33]]);
    pipe([[-1.96, 0.15, -0.4], [-1.6, 0.15, -0.5], [-0.75, 0.155, -0.45], [-0.3, 0.155, -0.52]]);
    pipe([[1.96, 0.15, -0.4], [1.6, 0.15, -0.5], [0.85, 0.155, -0.42], [0.62, 0.155, -0.45]]);
    const finGeo = new THREE.BoxGeometry(0.006, 0.15, 0.2);
    const fins = (x0, x1, z, along) => {
      const n = Math.round(Math.abs(x1 - x0) / 0.022);
      const m = new THREE.InstancedMesh(finGeo, alu, n);
      for (let i = 0; i < n; i++) {
        const a = x0 + (x1 - x0) * (i / (n - 1));
        tmpM.makeRotationY(along ? Math.PI / 2 : 0).setPosition(along ? z : a, 0.15, along ? a : z);
        m.setMatrixAt(i, tmpM);
      }
      cool.add(m);
    };
    fins(-1.85, -0.85, -1.33, false);
    fins(0.85, 1.85, -1.33, false);
    fins(-1.2, -0.25, -1.86, true);
    fins(-1.2, -0.25, 1.86, true);
    anchor('cooling', cool, 1.3, 0.16, -1.2);

    /* three fans */
    const fanMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide });
    const fan = (x, z, r, delay) => {
      const g = group('fan', [0, 0.82, 0], delay);
      const spin = new THREE.Group();
      spin.position.set(x, 0.15, z);
      g.add(spin);
      add(g, new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.11, 48, 1, true), fanMat, x, 0.15, z);
      add(spin, new THREE.CylinderGeometry(r * 0.32, r * 0.32, 0.08, 32), plastic, 0, 0, 0);
      const cap = add(spin, new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.082, 32), new THREE.MeshStandardMaterial({ color: '#2a0a0e', roughness: 0.3, metalness: 0.4, emissive: '#ff1a30', emissiveIntensity: 0.4 }), 0, 0.001, 0);
      cap.castShadow = false;
      const N = 46, blade = new THREE.BoxGeometry(r * 0.66, 0.075, 0.008);
      blade.translate(r * 0.33 + r * 0.3, 0, 0);
      const bl = new THREE.InstancedMesh(blade, fanMat, N);
      const e = new THREE.Euler();
      for (let i = 0; i < N; i++) {
        e.set(0.42, (i / N) * Math.PI * 2, 0, 'YXZ');
        tmpM.makeRotationFromEuler(e);
        bl.setMatrixAt(i, tmpM);
      }
      spin.add(bl);
      L.fans.push(spin);
      return g;
    };
    fan(-1.3, -0.78, 0.44, 0.24);
    fan(1.3, -0.78, 0.44, 0.28);
    fan(0.02, -1.0, 0.3, 0.26);
    anchor('fan', L.fans[0], 0, 0.06, 0);

    /* memory and storage */
    const mem = group('memory', [-0.2, 0.62, 0.35], 0.12);
    const ramPcb = new THREE.MeshStandardMaterial({ color: '#0f2a1c', roughness: 0.5 });
    for (let k = 0; k < 2; k++) {
      const zz = 0.06 + k * 0.33;
      add(mem, new THREE.BoxGeometry(0.69, 0.012, 0.3), ramPcb, -0.62, 0.1 + k * 0.03, zz);
      for (let i = 0; i < 4; i++) { add(mem, new THREE.BoxGeometry(0.12, 0.012, 0.11), chip, -0.86 + i * 0.16, 0.112 + k * 0.03, zz - 0.04); }
      add(mem, new THREE.BoxGeometry(0.62, 0.013, 0.04), gold, -0.62, 0.1 + k * 0.03, zz + 0.13);
    }
    anchor('ram', mem, -0.62, 0.15, 0.2);
    const ssdG = group('ssd', [0.3, 0.75, 0.3], 0.14);
    add(ssdG, new THREE.BoxGeometry(0.8, 0.01, 0.22), new THREE.MeshStandardMaterial({ color: '#0c0d0f', roughness: 0.5 }), 0.85, 0.1, 0.16);
    deco(ssdG, 0.62, 0.18, labelArt(['NVMe SSD', (o.parts && o.parts.ssd) || 'PCIe M.2'], 512, 150, '#15161a'), 0.85, 0.106, 0.16);
    add(ssdG, new THREE.BoxGeometry(0.06, 0.011, 0.2), gold, 1.23, 0.1, 0.16);
    anchor('ssd', ssdG, 0.85, 0.11, 0.16);

    /* battery and speakers */
    const bat = group('battery', [0, 0.18, 0.55], 0.1);
    add(bat, new RoundedBoxGeometry(2.9, 0.075, 0.92, 2, 0.02), new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.5, metalness: 0.2 }), 0, 0.115, 0.82);
    deco(bat, 2.6, 0.72, labelArt(['Li-ion polymer battery', 'Rechargeable  ·  Do not puncture'], 1024, 220, '#191a1d', '#cfcfcf'), 0, 0.1535, 0.82);
    anchor('battery', bat, -0.9, 0.16, 0.82);
    const grille = grilleArt();
    for (const sx of [-1, 1]) {
      const sp = group('speaker', [sx * 0.55, 0.3, 0.2], 0.18);
      add(sp, new THREE.BoxGeometry(0.46, 0.07, 0.42), plastic, sx * 1.72, 0.115, 0.95);
      deco(sp, 0.38, 0.34, grille, sx * 1.72, 0.151, 0.95, { roughness: 0.8 });
    }

    /* top case: palm rest and keyboard deck, with the side walls and ports */
    const top = group('top', [0, 1.42, 0], 0.32);
    add(top, new THREE.BoxGeometry(LW - 0.04, 0.17, 0.04), shell, 0, 0.155, LD / 2 - 0.03);
    const back = add(top, new THREE.BoxGeometry(LW - 0.04, 0.17, 0.05), [shell, shell, shell, shell, shell, new THREE.MeshStandardMaterial({ map: grille, roughness: 0.6, color: '#777' })], 0, 0.155, -LD / 2 + 0.035);
    back.rotation.y = Math.PI;
    for (const sx of [-1, 1]) {
      add(top, new THREE.BoxGeometry(0.04, 0.17, LD - 0.06), shell, sx * (LW / 2 - 0.02), 0.155, 0);
      for (let i = 0; i < 3; i++) { add(top, new THREE.BoxGeometry(0.012, 0.05, 0.14 - i * 0.03), chip, sx * (LW / 2 + 0.002), 0.15, -0.6 + i * 0.32, false); }
    }
    const deckTex = deckArt();
    add(top, new RoundedBoxGeometry(LW, 0.045, LD, 4, 0.03), [shell, shell, new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.5, metalness: 0.45 }), shell, shell, shell], 0, LH - 0.0225, 0);
    add(top, new RoundedBoxGeometry(1.36, 0.006, 0.86, 2, 0.003), new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.25, metalness: 0.3 }), 0, LH + 0.001, 0.72);
    /* keys */
    const keys = new THREE.Group();
    top.add(keys);
    L.parts.push({ g: keys, off: new THREE.Vector3(0, 0.28, 0), delay: 0.5 });
    const ROWS = [
      [0.7, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
      [1, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]],
      [1, [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5]],
      [1, [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25]],
      [1, [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75, 1]],
      [1, [1.25, 1, 1, 1, 5.5, 1, 1.25, 1, 1, 1]]
    ];
    const P = 0.19, gap = 0.032, kh = 0.03;
    const list = [];
    let zz = -1.13;
    ROWS.forEach(([rh, ks]) => {
      let xx = -15 * P / 2;
      ks.forEach((kw) => { list.push([xx + kw * P / 2, zz + rh * P / 2, kw * P - gap, rh * P - gap]); xx += kw * P; });
      zz += rh * P;
    });
    const keyGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.16);
    const keyMat = new THREE.MeshStandardMaterial({ color: '#0e0f11', roughness: 0.42, metalness: 0.15 });
    const keyGlow = { value: 0 };
    keyMat.onBeforeCompile = (sh) => {
      sh.uniforms.uKeyGlow = keyGlow;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vTop;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTop = step(0.42, position.y);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTop;\nuniform float uKeyGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance += vColor.rgb * uKeyGlow * (1.0 - 0.8 * vTop);\n#endif');
    };
    const keyMesh = new THREE.InstancedMesh(keyGeo, keyMat, list.length);
    const white = new THREE.Color(1, 1, 1);
    list.forEach(([x, z, w, d], i) => {
      tmpM.compose(tmpV.set(x, LH + kh / 2, z), tmpQ.identity(), new THREE.Vector3(w, kh, d));
      keyMesh.setMatrixAt(i, tmpM);
      keyMesh.setColorAt(i, white);
    });
    keyMesh.castShadow = !small;
    keys.add(keyMesh);
    L.keys = { mesh: keyMesh, list, glow: keyGlow };
    anchor('keyboard', keys, -0.9, LH + 0.04, -0.6);

    /* the lid */
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, LH + 0.004, -LD / 2 + 0.1);
    root.add(lidPivot);
    L.parts.push({ g: lidPivot, off: new THREE.Vector3(0, 1.0, -1.15), delay: 0.4 });
    const LDL = 2.82;
    const la = lidArt();
    add(lidPivot, new RoundedBoxGeometry(LW, 0.05, LDL, 4, 0.024), [shell, shell, shell, plastic, shell, shell], 0, 0.025, LDL / 2 - 0.08);
    const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.06, LDL - 0.06),
      new THREE.MeshStandardMaterial({ map: la.map, roughnessMap: la.rough, roughness: 1, metalness: 0.6, emissiveMap: la.emissive, emissive: '#ffffff', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2 }));
    backPlane.geometry.rotateX(-Math.PI / 2);
    backPlane.geometry.rotateY(Math.PI);
    backPlane.position.set(0, 0.0505, LDL / 2 - 0.08);
    lidPivot.add(backPlane);
    L.lidGlow = backPlane.material;
    const screenMat = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.08, metalness: 0.2, emissiveMap: wallpaper(info), emissive: '#ffffff', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.78, 2.36), screenMat);
    screen.geometry.rotateX(Math.PI / 2);
    screen.position.set(0, -0.0015, 1.42);
    lidPivot.add(screen);
    add(lidPivot, new THREE.CylinderGeometry(0.018, 0.018, 0.004, 16), new THREE.MeshStandardMaterial({ color: '#000', roughness: 0.1 }), 0, -0.002, 2.67, false);
    add(lidPivot, new THREE.CylinderGeometry(0.05, 0.05, LW * 0.72, 20), shellDark, 0, -0.01, -0.03).rotation.z = Math.PI / 2;
    anchor('display', lidPivot, 0.9, -0.01, 1.6);
    L.lidPivot = lidPivot;
    L.screen = screenMat;

    L.parts.forEach((p) => { p.base = p.g.position.clone(); });
    root.traverse((m) => { if (m.isMesh) { m.frustumCulled = true; } });
    scene.add(root);
    lap = L;
  }

  /* ------------------------------------------------------------- labels */
  function makeLabels() {
    const box = o.labels;
    if (!box) { return; }
    const p = o.parts || {};
    const want = [
      ['cpu', 'Processor', p.cpu, -1],
      ['gpu', 'Graphics', p.gpu, -1],
      ['ram', 'Memory', p.ram, -1],
      ['display', 'Display', p.display, 1],
      ['ssd', 'Storage', p.ssd, 1],
      ['keyboard', 'Keyboard', p.keyboard, -1],
      ['fan', 'Cooling', 'Fans and copper heat pipes', 1],
      ['battery', 'Battery', null, 1]
    ].filter((x) => x[2] || x[0] === 'battery');
    const list = small ? want.filter((x) => ['cpu', 'gpu', 'ram', 'ssd'].indexOf(x[0]) > -1) : want;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    box.appendChild(svg);
    labels = list.map(([key, title, value, side], i) => {
      const el = document.createElement('div');
      el.className = 'sr-label';
      el.innerHTML = '<b></b><span></span>';
      el.firstChild.textContent = title;
      el.lastChild.textContent = value || 'Inside, under the palm rest';
      if (!value) { el.lastChild.textContent = 'Under the palm rest'; }
      box.appendChild(el);
      const line = document.createElementNS(NS, 'line');
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', '3.5');
      svg.appendChild(line);
      svg.appendChild(dot);
      return { key, el, line, dot, side, i, w: 0, h: 0, on: false };
    });
  }
  function placeLabels(show) {
    if (!labels.length) { return; }
    const W = S.w, H = S.h, cols = { '-1': [], '1': [] };
    labels.forEach((L) => {
      const a = lap.anchors[L.key];
      const vis = show > 0.02 + L.i * 0.06;
      if (vis !== L.on) { L.on = vis; L.el.classList.toggle('is-on', vis); }
      L.line.style.opacity = L.dot.style.opacity = vis ? 1 : 0;
      if (!a) { return; }
      a.getWorldPosition(tmpV);
      tmpV.project(camera);
      L.ax = (tmpV.x * 0.5 + 0.5) * W;
      L.ay = (-tmpV.y * 0.5 + 0.5) * H;
      if (!L.w) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
      cols[L.side].push(L);
    });
    const pad = 14, gap = 10;
    [-1, 1].forEach((side) => {
      const col = cols[side].sort((a, b) => a.ay - b.ay);
      let floor = small ? H * 0.42 : H * 0.18;
      col.forEach((L) => {
        let y = Math.max(L.ay - L.h / 2, floor);
        y = Math.min(y, H - L.h - (small ? 120 : 90));
        floor = y + L.h + gap;
        let x = side < 0 ? L.ax - 90 - L.w : L.ax + 90;
        if (small) { x = side < 0 ? pad : W - L.w - pad; }
        x = Math.max(pad, Math.min(W - L.w - pad, x));
        L.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        const ex = side < 0 ? x + L.w : x, ey = y + L.h / 2;
        L.line.setAttribute('x1', L.ax.toFixed(1)); L.line.setAttribute('y1', L.ay.toFixed(1));
        L.line.setAttribute('x2', ex.toFixed(1)); L.line.setAttribute('y2', ey.toFixed(1));
        L.dot.setAttribute('cx', L.ax.toFixed(1)); L.dot.setAttribute('cy', L.ay.toFixed(1));
      });
    });
  }

  /* ----------------------------------------------------------- the story */
  const camFrom = new THREE.Vector3(), camTo = new THREE.Vector3(), look = new THREE.Vector3(), par = new THREE.Vector2();
  const KEYS = [
    // t,    camera position,      looking at
    [0.0, [0, 2.6, 14.6], [0, 1.95, 0]],
    [0.16, [0, 2.8, 14.2], [0, 1.8, 0]],
    [0.32, [0, 7.2, 12.2], [0, 0.6, -0.8]],
    [0.4, [0, 6.6, 12.6], [0, 1.0, -0.4]],
    [0.52, [0, 3.9, 14.0], [0, 1.95, 0]],
    [0.76, [0, 3.9, 14.0], [0, 1.95, 0]],
    [0.92, [8.4, 9.0, 15.2], [0, 2.8, 0]],
    [1.0, [8.4, 9.0, 15.2], [0, 2.8, 0]]
  ];
  function cameraAt(t) {
    let i = 0;
    while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) { i++; }
    const a = KEYS[i], b = KEYS[i + 1];
    const k = inOut(seg(t, a[0], b[0]));
    camFrom.fromArray(a[1]).lerp(camTo.fromArray(b[1]), k);
    look.fromArray(a[2]).lerp(tmpV.fromArray(b[2]), k);
    /* fit: narrow screens step back, wide ones leave room for the words on the left */
    const aspect = S.w / S.h;
    const fit = aspect >= 1.25 ? 1 : aspect >= 1 ? 1.25 / aspect : Math.max(1, Math.min(1.9, 0.56 / aspect));
    camFrom.sub(look).multiplyScalar(fit).add(look);
    if (aspect > 1.15) { const sh = Math.min(1.4, (aspect - 1.15) * 1.7); camFrom.x -= sh; look.x -= sh; }
    camFrom.x += par.x * 0.45;
    camFrom.y += par.y * 0.3;
    camera.position.copy(camFrom);
    camera.lookAt(look);
  }

  const heroPos = new THREE.Vector3(0, 1.15, 0.4), inBox = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
  const colour = new THREE.Color();
  function story(t, time) {
    /* 1. emblem */
    const eIn = 1, eMove = inOut(seg(t, 0.04, 0.14));
    const boxIn = inOut(seg(t, 0.08, 0.17));
    const lean = inOut(seg(t, 0.17, 0.29));
    const open = inOut(seg(t, 0.26, 0.37));
    const rise = seg(t, 0.36, 0.52);
    const away = inOut(seg(t, 0.42, 0.53));
    const lidUp = inOut(seg(t, 0.5, 0.6));
    const power = seg(t, 0.55, 0.62);
    const turn = inOut(seg(t, 0.6, 0.76));
    const ex = seg(t, 0.76, 0.92);

    /* box: stands facing the camera, leans back, opens, then sinks away */
    box.pivot.position.set(0, 0, 1.6 - away * 4.5);
    box.pivot.rotation.x = mix(Math.PI / 2, 0.24, lean) * (1 - away * 0.6);
    box.pivot.scale.setScalar(mix(0.92, 1, boxIn));
    box.hinge.rotation.x = -open * 1.95;
    boxOpacity(boxIn * (1 - seg(t, 0.44, 0.52)));
    const landed = (t - 0.145) / 0.03;
    box.lidFace.emissiveIntensity = (0.35 + 1.5 * Math.exp(-landed * landed)) * boxIn;
    box.inner.emissiveIntensity = open * 1.1 * (1 - away);
    box.foam.material.emissiveIntensity = open * 0.5 * (1 - away);

    /* emblem: floats in front, then goes back onto the box's face */
    box.pivot.updateMatrixWorld(true);
    const face = tmpV.set(-0.98, BH + 0.03, -0.3);                  /* where the emblem is printed */
    box.body.localToWorld(face);
    const front = new THREE.Vector3(0, 2.25, 5.2 + (1 - eIn) * 1.2);
    emblem.position.copy(front).lerp(face, eMove);
    emblem.quaternion.identity();
    emblem.scale.setScalar(mix(1.1, 0.97, eMove));
    emblem.material.opacity = eIn * (1 - seg(t, 0.12, 0.16));
    emblem.material.color.setScalar(1.6 + Math.sin(time * 2.4) * 0.25);
    emblem.visible = emblem.material.opacity > 0.01;

    /* lights come up with the box */
    lights.rimL.intensity = mix(40, 260, boxIn);
    lights.rimR.intensity = mix(30, 220, boxIn);
    lights.top.intensity = mix(10, 140, boxIn);
    lights.key.intensity = mix(0.2, 1.6, boxIn);
    lights.inside.intensity = open * 16 * (1 - away);
    box.body.localToWorld(lights.inside.position.set(0, BH * 0.7, 0));
    spot.material.opacity = 0.3 + boxIn * 0.3 + rise * 0.15;

    /* laptop: lying in the box, rises to the middle, opens, turns, comes apart */
    box.body.updateMatrixWorld(true);
    inBox.set(0, BT + 0.13, 0.15);
    box.body.localToWorld(inBox);
    box.body.getWorldQuaternion(q0);
    const r = inOut(rise);
    const lift = Math.sin(r * Math.PI) * 1.3;
    lap.root.position.copy(inBox).lerp(heroPos, r);
    lap.root.position.y += lift * (1 - r * 0.6) + Math.sin(time * 1.1) * 0.03 * r + inOut(ex) * 0.9;
    e1.set(0.08 * (1 - ex), turn * Math.PI * 2 - 0.62 * inOut(ex), 0);
    q1.setFromEuler(e1);
    lap.root.quaternion.copy(q0).slerp(q1, r);
    lap.root.visible = t > 0.25;
    lap.root.scale.setScalar(mix(0.96, 1, r));

    lap.lidPivot.rotation.x = -lidUp * 2.0;
    /* the parts spread, one after another */
    lap.parts.forEach((p) => {
      const k = outBack(seg(ex, p.delay * 0.6, p.delay * 0.6 + 0.5));
      p.g.position.copy(p.base).addScaledVector(p.off, k);
    });
    lap.fans.forEach((f, i) => { f.rotation.y = time * (6 + i) * (0.25 + power * 0.75 + ex * 1.5); });

    /* screen, keys and light bar switch on */
    const flash = power > 0 && power < 0.25 ? 1.8 : 1;
    lap.screen.emissiveIntensity = power * 1.15 * flash;
    lap.keys.glow.value = power * 1.6;
    lap.lidGlow.emissiveIntensity = power * 2;
    lap.bar.color.setScalar(power * 2.2);
    lap.bar.map.offset.x = (time * 0.06) % 1;
    if (power > 0) {
      lap.keys.list.forEach((k, i) => {
        colour.setHSL(((k[0] + 1.5) / 3.4 * 0.85 + time * 0.07) % 1, 1, 0.5);
        lap.keys.mesh.setColorAt(i, colour);
      });
      lap.keys.mesh.instanceColor.needsUpdate = true;
    }
    lights.glow.intensity = rise * 6 + power * 8;
    lights.glow.position.set(lap.root.position.x, lap.root.position.y - 0.6, lap.root.position.z + 0.6);
  }

  /* ------------------------------------------------------------- frames */
  function frame(now, force) {
    const dt = S.last ? Math.min(0.05, (now - S.last) / 1000) : 1 / 60;
    S.last = now;
    S.time += S.still ? 0 : dt;
    if (S.still) { S.t = S.target; } else { S.t += (S.target - S.t) * (1 - Math.pow(0.86, dt * 60)); }
    if (Math.abs(S.target - S.t) < 0.0004) { S.t = S.target; }
    if (S.pointer && !S.still) { par.x += (S.pointer.x - par.x) * 0.05; par.y += (S.pointer.y - par.y) * 0.05; }
    else { par.multiplyScalar(0.95); }
    cameraAt(S.t);
    story(S.t, S.time + (S.still ? 2 : 0));
    updateWall(dt, S.time, force);
    placeLabels(seg(S.t, 0.84, 0.97));
    composer.render();
  }
  /* slower graphics chips: if frames keep taking too long, step the quality down (sharpness first, then
     edge smoothing and shadows, then the glow), never back up, so it does not flicker between levels */
  const Q = { level: 0, ema: 16.7, n: 0, since: 0, prev: 0, cpu: 0 };
  function adapt(now, cpu) {
    const gap = Q.prev ? now - Q.prev : 0;
    Q.prev = now;
    if (!gap || gap > 250) { return; }
    Q.n++; Q.since++;
    Q.ema += (gap - Q.ema) * 0.08;
    Q.cpu += (cpu - Q.cpu) * 0.08;
    if (Q.n < 45 || Q.since < 60 || Q.level >= 3 || Q.ema < 26) { return; }
    Q.level++;
    Q.since = 0;
    const base = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
    if (Q.level === 1) {
      setRatio(base > 1 ? 1 : base * 0.8);
    } else if (Q.level === 2) {
      [composer.renderTarget1, composer.renderTarget2].forEach((t) => { t.samples = 0; t.dispose(); });
      lights.key.castShadow = false;
      setRatio(renderer.getPixelRatio() * 0.85);
    } else {
      bloom.enabled = false;
      setRatio(renderer.getPixelRatio() * 0.8);
    }
  }
  function setRatio(r) {
    renderer.setPixelRatio(r);
    composer.setPixelRatio(r);
    S.w = 0;
    resize();
  }
  function loop(now) {
    S.raf = 0;
    if (!S.active || S.disposed) { return; }
    const t0 = performance.now();
    frame(now);
    adapt(now, performance.now() - t0);
    S.raf = requestAnimationFrame(loop);
  }
  if (/[?&]sr3d=debug\b/.test(location.search)) { window.__sr3d = { S, Q, get renderer() { return renderer; }, render(t) { S.target = S.t = t; frame(performance.now(), true); } }; }

  return api;
}
