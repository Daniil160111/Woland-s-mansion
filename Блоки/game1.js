// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ. Всё внутри одного блока:
// загрузчик-туннель (как index), генератор текстур, генератор мира,
// пространственный звук, игрок, ИИ призраков, HUD, победа/поражение.
// ----------------------------------------------------------------------------
// ЗАГРУЗКА: туннель из кубов и рамок + прогресс по разделам в байтах, ETA.
//   Во время неё мир реально распаковывается и генерируется: текстуры
//   (albedo + normal/height + ORM), геометрия особняка, свет, обитатели, звук.
// УПРАВЛЕНИЕ:
//   Телефон — джойстик слева, зона обзора справа, кнопки фонарь/всасывание/
//   действие; всё мультитач, нажимается одновременно.
//   ПК — WASD/стрелки, мышь обзор (pointer lock), ЛКМ действие, F фонарь,
//   E всасывание, Esc пауза. Кнопки на ПК скрыты.
// HUD: здоровье слева (фон неизменен, полоса убывает), Game Boy Horror справа
//   частично за кадром, курсор-точка по центру, кольцо ○• при наведении.
//   Раскладка пересчитывается под любое соотношение сторон (21:9 → HUD к краям).
// ============================================================================

const CDN = [
  'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js',
  'https://unpkg.com/babylonjs@7.54.3/babylon.js'
];

const GB_SRC = './Текстуры/gameboy/gameboy.png';
// нормализованные координаты экрана внутри картинки Game Boy Horror
const GB_SCREEN = { x: 0.196, y: 0.243, w: 0.604, h: 0.352 };

const DIFF = {
  easy:      { dmg: 6,  gSpeed: 1.35, gHp: 58,  kingHp: 170, regen: 1.6, label: 'Свеча' },
  normal:    { dmg: 10, gSpeed: 1.85, gHp: 88,  kingHp: 240, regen: 0.9, label: 'Особняк' },
  nightmare: { dmg: 16, gSpeed: 2.45, gHp: 120, kingHp: 330, regen: 0.0, label: 'Бал' }
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const L = (a, m, c, e, lv) => { try { if (window.WLogs) (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('game1', a, m, c, e); } catch (x) {} };

function loadScript(url) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = url; s.async = true;
    s.onload = () => res(true);
    s.onerror = () => { s.remove(); rej(new Error('script ' + url)); };
    document.head.appendChild(s);
  });
}
async function ensureBabylon() {
  if (window.BABYLON) return window.BABYLON;
  for (const u of CDN) {
    try { await loadScript(u); if (window.BABYLON) return window.BABYLON; } catch (e) {}
  }
  throw new Error('Babylon.js недоступен');
}

// ============================================================================
// ★ ТЕКСТУРЫ: albedo + normal(RGB)/height(A) + ORM ★
// ============================================================================
function hash2(x, y, s) { let n = (x * 374761393 + y * 668265263 + s * 362437) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const w = (a, b) => ((a % b) + b) % b, sm = t => t * t * (3 - 2 * t);
  const x0 = w(xi, per), x1 = w(xi + 1, per), y0 = w(yi, per), y1 = w(yi + 1, per);
  const u = sm(xf), v = sm(yf);
  return lerp(lerp(hash2(x0, y0, s), hash2(x1, y0, s), u), lerp(hash2(x0, y1, s), hash2(x1, y1, s), u), v);
}
function fbm(u, v, base, oct, seed) {
  let a = .5, f = base, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) { sum += a * vnoise(u * f, v * f, Math.max(2, Math.round(f)), seed + i * 97); n += a; a *= .5; f *= 2; }
  return sum / n;
}

const TEX_PRESETS = {
  plaster: { rep: 3, rough: .86, metal: 0, seed: 11,
    h: (u, v, o) => .45 + fbm(u, v, 9, o, 11) * .34 + fbm(u, v, 40, 2, 71) * .18,
    c: (h) => [lerp(58, 104, h), lerp(52, 96, h), lerp(48, 88, h)] },
  wallpaper: { rep: 2.4, rough: .78, metal: 0, seed: 23,
    h: (u, v, o) => { const stripe = Math.pow(Math.abs(Math.sin(u * Math.PI * 12)), 6) * .3; const dam = Math.pow(Math.max(0, Math.sin(u * Math.PI * 6) * Math.sin(v * Math.PI * 6)), 3) * .34; return .38 + stripe + dam + fbm(u, v, 26, o, 23) * .16; },
    c: (h, u, v) => { const g = Math.pow(Math.max(0, Math.sin(u * Math.PI * 6) * Math.sin(v * Math.PI * 6)), 3); return [lerp(46, 92, h) + g * 46, lerp(20, 44, h) + g * 30, lerp(28, 52, h) + g * 12]; } },
  wood: { rep: 4, rough: .58, metal: 0, seed: 37,
    h: (u, v, o) => { const plank = Math.abs(((v * 6) % 1) - .5) < .46 ? 1 : 0; const grain = Math.abs(Math.sin((u * 34) + fbm(u, v, 7, 3, 37) * 7)) * .3; return .34 + plank * .22 + grain + fbm(u, v, 44, 2, 91) * .12; },
    c: (h, u, v) => { const plank = Math.abs(((v * 6) % 1) - .5) < .46 ? 1 : .55; return [lerp(40, 116, h) * plank, lerp(24, 74, h) * plank, lerp(14, 42, h) * plank]; } },
  carpet: { rep: 3.2, rough: .95, metal: 0, seed: 53,
    h: (u, v, o) => { const weave = (Math.sin(u * Math.PI * 120) * Math.sin(v * Math.PI * 120)) * .5 + .5; const pat = Math.pow(Math.max(0, Math.sin(u * Math.PI * 4) * Math.sin(v * Math.PI * 4)), 2); return .3 + weave * .2 + pat * .3 + fbm(u, v, 30, o, 53) * .16; },
    c: (h, u, v) => { const pat = Math.pow(Math.max(0, Math.sin(u * Math.PI * 4) * Math.sin(v * Math.PI * 4)), 2); return [lerp(52, 122, h) + pat * 40, lerp(12, 30, h) + pat * 12, lerp(18, 36, h) + pat * 8]; } },
  stone: { rep: 3, rough: .8, metal: 0, seed: 67,
    h: (u, v, o) => { const bx = Math.abs(((u * 4) % 1) - .5) < .44 ? 1 : 0, by = Math.abs(((v * 8) % 1) - .5) < .44 ? 1 : 0; return .3 + bx * by * .3 + fbm(u, v, 22, o, 67) * .26; },
    c: (h) => [lerp(44, 108, h), lerp(44, 104, h), lerp(46, 106, h)] },
  ceiling: { rep: 2.6, rough: .9, metal: 0, seed: 83,
    h: (u, v, o) => .5 + fbm(u, v, 12, o, 83) * .3 + Math.pow(Math.abs(Math.sin(u * Math.PI * 8)), 8) * .16,
    c: (h) => [lerp(30, 62, h), lerp(26, 56, h), lerp(28, 58, h)] },
  doorwood: { rep: 1.6, rough: .5, metal: .05, seed: 97,
    h: (u, v, o) => { const panel = (Math.abs(u - .5) < .3 && Math.abs(v - .3) < .2) || (Math.abs(u - .5) < .3 && Math.abs(v - .72) < .18) ? .34 : 0; const grain = Math.abs(Math.sin(v * 40 + fbm(u, v, 6, 3, 97) * 6)) * .2; return .38 + panel + grain + fbm(u, v, 38, 2, 13) * .1; },
    c: (h) => [lerp(38, 104, h), lerp(20, 58, h), lerp(12, 32, h)] },
  metal: { rep: 2, rough: .32, metal: .92, seed: 101,
    h: (u, v, o) => .46 + Math.pow(Math.abs(Math.sin(u * Math.PI * 20)), 3) * .2 + fbm(u, v, 34, o, 101) * .2,
    c: (h) => [lerp(66, 176, h), lerp(58, 152, h), lerp(40, 104, h)] }
};

async function forgeTexture(B, scene, key, size, onRow) {
  const P = TEX_PRESETS[key], N = size * size;
  const H = new Float32Array(N);
  const alb = document.createElement('canvas'); alb.width = alb.height = size;
  const nrm = document.createElement('canvas'); nrm.width = nrm.height = size;
  const orm = document.createElement('canvas'); orm.width = orm.height = size;
  const ac = alb.getContext('2d'), nc = nrm.getContext('2d'), oc = orm.getContext('2d');
  const aD = ac.createImageData(size, size), nD = nc.createImageData(size, size), oD = oc.createImageData(size, size);
  const oct = size >= 512 ? 4 : 3;
  const chunk = Math.max(8, size >> 4);

  for (let y0 = 0; y0 < size; y0 += chunk) {
    const y1 = Math.min(size, y0 + chunk);
    for (let y = y0; y < y1; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size, i = y * size + x, o = i * 4;
        const h = clamp(P.h(u, v, oct), 0, 1); H[i] = h;
        const c = P.c(h, u, v);
        aD.data[o] = clamp(c[0], 0, 255); aD.data[o + 1] = clamp(c[1], 0, 255); aD.data[o + 2] = clamp(c[2], 0, 255); aD.data[o + 3] = 255;
        oD.data[o + 1] = Math.round(clamp(P.rough + (1 - h) * .14, .04, 1) * 255);
        oD.data[o + 2] = Math.round(clamp(P.metal, 0, 1) * 255);
        oD.data[o + 3] = 255;
      }
    }
    onRow && onRow(y1 / size * .6);
    await nextFrame();
  }
  const W = (a, b) => ((a % b) + b) % b, sc = 6.5;
  for (let y0 = 0; y0 < size; y0 += chunk) {
    const y1 = Math.min(size, y0 + chunk);
    for (let y = y0; y < y1; y++) {
      const ym = W(y - 1, size) * size, yp = W(y + 1, size) * size, yc = y * size;
      for (let x = 0; x < size; x++) {
        const xm = W(x - 1, size), xp = W(x + 1, size), i = yc + x, o = i * 4;
        const tl = H[ym + xm], t = H[ym + x], tr = H[ym + xp], l = H[yc + xm], r = H[yc + xp], bl = H[yp + xm], b = H[yp + x], br = H[yp + xp];
        let nx = ((tl + 2 * l + bl) - (tr + 2 * r + br)) * sc, ny = ((tl + 2 * t + tr) - (bl + 2 * b + br)) * sc, nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        nD.data[o] = Math.round((nx / len * .5 + .5) * 255);
        nD.data[o + 1] = Math.round((ny / len * .5 + .5) * 255);
        nD.data[o + 2] = Math.round((nz / len * .5 + .5) * 255);
        nD.data[o + 3] = Math.round(H[i] * 255);
        const cav = Math.max(0, (t + b + l + r) * .25 - H[i]);
        oD.data[o] = Math.round(clamp(1 - cav * 5.2, .16, 1) * 255);
      }
    }
    onRow && onRow(.6 + y1 / size * .4);
    await nextFrame();
  }
  ac.putImageData(aD, 0, 0); nc.putImageData(nD, 0, 0); oc.putImageData(oD, 0, 0);

  const mk = (cv, gamma, name) => {
    const t = new B.DynamicTexture(name, { width: size, height: size }, scene, true);
    t.getContext().drawImage(cv, 0, 0); t.update();
    t.gammaSpace = gamma; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 4;
    return t;
  };
  const a = mk(alb, true, key + '_a'), n = mk(nrm, false, key + '_n'), o = mk(orm, false, key + '_o');
  n.hasAlpha = true;
  [a, n, o].forEach(t => { t.uScale = t.vScale = P.rep; });
  return { a, n, o, bytes: size * size * 4 * 3 };
}

function makeMat(B, scene, name, set) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoTexture = set.a; m.bumpTexture = set.n; m.metallicTexture = set.o;
  m.useRoughnessFromMetallicTextureGreen = true;
  m.useMetallnessFromMetallicTextureBlue = true;
  m.useAmbientOcclusionFromMetallicTextureRed = true;
  m.useRoughnessFromMetallicTextureAlpha = false;
  m.metallic = 1; m.roughness = 1;
  m.environmentIntensity = .32;
  m.maxSimultaneousLights = 6;
  return m;
}

// ============================================================================
// ★ ПРОСТРАНСТВЕННЫЙ ЗВУК (внутри движка) ★
// ============================================================================
const Audio3 = {
  ctx: null, master: null, musicBus: null, sfxBus: null, listener: null,
  muted: false, buffers: {}, nodes: new Set(), vacuum: null, amb: null, musicSrc: null,
  init() {
    if (this.ctx) return this.ctx;
    const shared = window.SoundsEngine;
    try { shared?.init?.(); } catch (e) {}
    this.ctx = shared?.ctx || null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { this.ctx = new AC(); } catch (e2) { return null; } }
    }
    this.master = this.ctx.createGain(); this.master.gain.value = 1; this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = .55; this.musicBus.connect(this.master);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 1; this.sfxBus.connect(this.master);
    this.listener = this.ctx.listener;
    if (shared?.loadedBuffers) this.buffers = shared.loadedBuffers;
    return this.ctx;
  },
  resume() { try { if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {}); } catch (e) {} },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .05); },
  orient(px, py, pz, fx, fy, fz) {
    if (!this.listener) return;
    const t = this.ctx.currentTime;
    try {
      if (this.listener.positionX) {
        this.listener.positionX.setTargetAtTime(px, t, .02);
        this.listener.positionY.setTargetAtTime(py, t, .02);
        this.listener.positionZ.setTargetAtTime(pz, t, .02);
        this.listener.forwardX.setTargetAtTime(fx, t, .02);
        this.listener.forwardY.setTargetAtTime(fy, t, .02);
        this.listener.forwardZ.setTargetAtTime(fz, t, .02);
        this.listener.upX.value = 0; this.listener.upY.value = 1; this.listener.upZ.value = 0;
      } else {
        this.listener.setPosition(px, py, pz);
        this.listener.setOrientation(fx, fy, fz, 0, 1, 0);
      }
    } catch (e) {}
  },
  panner(x, y, z, ref, max) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = ref || 1.6; p.maxDistance = max || 34; p.rolloffFactor = 1.25;
    try { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    catch (e) { try { p.setPosition(x, y, z); } catch (e2) {} }
    return p;
  },
  movePan(p, x, y, z) {
    if (!p) return;
    try {
      if (p.positionX) { const t = this.ctx.currentTime; p.positionX.setTargetAtTime(x, t, .04); p.positionY.setTargetAtTime(y, t, .04); p.positionZ.setTargetAtTime(z, t, .04); }
      else p.setPosition(x, y, z);
    } catch (e) {}
  },
  // буфер из кэша, если он есть и цел
  buf(id, pos, vol, rate) {
    const b = this.buffers[id];
    if (!this.ctx || !b) return null;
    const s = this.ctx.createBufferSource(); s.buffer = b;
    if (rate) s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol ?? 1;
    s.connect(g);
    let out = g;
    if (pos) { const p = this.panner(pos.x, pos.y, pos.z); out.connect(p); out = p; }
    out.connect(this.sfxBus);
    s.start(); this.nodes.add(s);
    s.onended = () => { this.nodes.delete(s); try { s.disconnect(); g.disconnect(); } catch (e) {} };
    return s;
  },
  noiseBuf(dur) {
    const n = Math.floor(this.ctx.sampleRate * dur), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  },
  // процедурный шаг (в кэше step_* помечены битыми — синтезируем)
  step(kind, pos, vol) {
    if (!this.ctx) return;
    if (this.buf(kind === 'carpet' ? 'step_carpet_1' : kind === 'stone' ? 'step_floor_1' : 'step_wood_1', pos, vol * .9, rnd(.92, 1.08))) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf(.16);
    const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = kind === 'carpet' ? 'lowpass' : 'bandpass';
    f.frequency.value = kind === 'carpet' ? 420 : kind === 'stone' ? 1500 : 780;
    f.Q.value = kind === 'carpet' ? .7 : 2.4;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * (kind === 'carpet' ? .28 : .5), t + .006);
    g.gain.exponentialRampToValueAtTime(.0001, t + (kind === 'carpet' ? .1 : .15));
    s.connect(f); f.connect(g);
    const p = this.panner(pos.x, pos.y - 1.5, pos.z, 1.2, 18);
    g.connect(p); p.connect(this.sfxBus);
    s.start(t); s.stop(t + .2);
    if (kind !== 'carpet') {
      const o = this.ctx.createOscillator(), og = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(kind === 'stone' ? 150 : 96, t);
      o.frequency.exponentialRampToValueAtTime(48, t + .09);
      og.gain.setValueAtTime(vol * .3, t); og.gain.exponentialRampToValueAtTime(.0001, t + .11);
      o.connect(og); og.connect(p); o.start(t); o.stop(t + .13);
    }
  },
  click(hi) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(hi ? 900 : 520, t);
    o.frequency.exponentialRampToValueAtTime(hi ? 1500 : 300, t + .05);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.16, t + .004);
    g.gain.exponentialRampToValueAtTime(.0001, t + .1);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + .12);
  },
  door(pos, opening) {
    if (this.buf(opening ? 'door_open_1' : 'door_close_1', pos, .9)) return;
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf(1.1);
    const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'bandpass'; f.Q.value = 7;
    f.frequency.setValueAtTime(opening ? 260 : 520, t);
    f.frequency.exponentialRampToValueAtTime(opening ? 700 : 190, t + .85);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.34, t + .1);
    g.gain.exponentialRampToValueAtTime(.0001, t + 1);
    s.connect(f); f.connect(g);
    const p = this.panner(pos.x, pos.y, pos.z, 2, 26); g.connect(p); p.connect(this.sfxBus);
    s.start(t); s.stop(t + 1.1);
    if (!opening) {
      const o = this.ctx.createOscillator(), og = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(120, t + .82); o.frequency.exponentialRampToValueAtTime(46, t + 1);
      og.gain.setValueAtTime(.0001, t + .82); og.gain.linearRampToValueAtTime(.3, t + .84);
      og.gain.exponentialRampToValueAtTime(.0001, t + 1.1);
      o.connect(og); og.connect(p); o.start(t + .82); o.stop(t + 1.15);
    }
  },
  locked(pos) {
    if (this.buf('door_locked_1', pos, .8)) return;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.value = 190 + i * 60;
      g.gain.setValueAtTime(.0001, t + i * .12); g.gain.linearRampToValueAtTime(.2, t + i * .12 + .005);
      g.gain.exponentialRampToValueAtTime(.0001, t + i * .12 + .09);
      o.connect(g); const p = this.panner(pos.x, pos.y, pos.z, 1.6, 20); g.connect(p); p.connect(this.sfxBus);
      o.start(t + i * .12); o.stop(t + i * .12 + .1);
    }
  },
  vacuumOn() {
    if (!this.ctx || this.vacuum) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf(2); s.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 1.1;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const g = this.ctx.createGain(); g.gain.value = .0001;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 74;
    const og = this.ctx.createGain(); og.gain.value = .05;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 7.5;
    const lg = this.ctx.createGain(); lg.gain.value = 180;
    lfo.connect(lg); lg.connect(bp.frequency);
    s.connect(bp); bp.connect(lp); lp.connect(g); o.connect(og); og.connect(g);
    g.connect(this.sfxBus);
    g.gain.setTargetAtTime(.3, this.ctx.currentTime, .07);
    s.start(); o.start(); lfo.start();
    this.vacuum = { s, o, lfo, g };
  },
  vacuumOff() {
    const v = this.vacuum; if (!v) return; this.vacuum = null;
    const t = this.ctx.currentTime;
    try { v.g.gain.setTargetAtTime(.0001, t, .07); } catch (e) {}
    setTimeout(() => { try { v.s.stop(); v.o.stop(); v.lfo.stop(); v.s.disconnect(); v.o.disconnect(); v.lfo.disconnect(); v.g.disconnect(); } catch (e) {} }, 260);
  },
  capture(pos) {
    this.buf('keys_take', pos, .7);
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(180, t + .45);
    g.gain.setValueAtTime(.24, t); g.gain.exponentialRampToValueAtTime(.0001, t + .5);
    o.connect(g); const p = this.panner(pos.x, pos.y, pos.z, 2, 30); g.connect(p); p.connect(this.sfxBus);
    o.start(t); o.stop(t + .52);
  },
  hurt() {
    if (this.buf('damage', null, .9)) return;
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(60, t + .3);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.0001, t + .34);
    o.connect(f); f.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + .36);
  },
  heart() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [0, .17].forEach((d, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(64, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + .13);
      g.gain.setValueAtTime(.0001, t + d); g.gain.linearRampToValueAtTime(i ? .16 : .26, t + d + .01);
      g.gain.exponentialRampToValueAtTime(.0001, t + d + .16);
      o.connect(g); g.connect(this.sfxBus); o.start(t + d); o.stop(t + d + .18);
    });
  },
  ambient() {
    if (!this.ctx || this.amb) return;
    const b = this.buffers['noise'];
    let src;
    if (b) { src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true; }
    else { src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf(3); src.loop = true; }
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    const g = this.ctx.createGain(); g.gain.value = .1;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = .07;
    const lg = this.ctx.createGain(); lg.gain.value = .05;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(this.musicBus);
    src.start(); lfo.start();
    this.amb = { src, lfo, g };
  },
  music(id, vol) {
    if (!this.ctx) return;
    const b = this.buffers[id]; if (!b) return;
    this.stopMusic();
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0;
    s.connect(g); g.connect(this.musicBus); s.start();
    g.gain.setTargetAtTime(vol ?? .5, this.ctx.currentTime, .8);
    this.musicSrc = { s, g };
  },
  stopMusic() {
    const m = this.musicSrc; if (!m) return; this.musicSrc = null;
    try { m.g.gain.setTargetAtTime(.0001, this.ctx.currentTime, .4); } catch (e) {}
    setTimeout(() => { try { m.s.stop(); m.s.disconnect(); m.g.disconnect(); } catch (e) {} }, 900);
  },
  stopAll() {
    this.vacuumOff(); this.stopMusic();
    if (this.amb) { try { this.amb.src.stop(); this.amb.lfo.stop(); } catch (e) {} this.amb = null; }
    for (const n of [...this.nodes]) { try { n.stop(); } catch (e) {} }
    this.nodes.clear();
  }
};

// ============================================================================
export const Game1 = {
  payload: null, B: null, engine: null, canvas: null, scene: null, cam: null,
  running: false, paused: false, over: false, _raf: 0, _bound: false,
  mats: {}, meshes: [], ghosts: [], doors: [], interact: [], disposables: [],
  state: null, look: { yaw: 0, pitch: 0 }, move: { x: 0, z: 0 },
  keys: {}, touch: { joyId: null, lookId: null, joyVec: { x: 0, y: 0 } },
  flags: { flash: false, vacuum: false, action: false },
  hover: null, hud: null, lastStep: 0, lastHurt: 0, lastHeart: 0, shake: 0,

  // -------------------------------------------------------------- ЗАПУСК
  async start(payload = {}) {
    this.payload = payload || {};
    const box = document.getElementById('game-container');
    if (!box) throw new Error('game-container not found');
    this.box = box;
    this.diff = DIFF[this.payload.difficulty] || DIFF.normal;
    this.quality = this.payload.quality || 'mid';
    this.mobile = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && innerWidth < 1100);

    box.innerHTML = `<div class="g1-root"><canvas id="g1-cv"></canvas><div id="g1-ui"></div></div><style>${this._css()}</style>`;
    this.canvas = box.querySelector('#g1-cv');
    this.ui = box.querySelector('#g1-ui');

    try { this.B = await ensureBabylon(); }
    catch (e) {
      L('babylon', 'движок не загружен', ['ensureBabylon()'], e, 'error');
      if (window.WError?.blockLoad) WError.blockLoad('babylon.js', e);
      return;
    }
    const B = this.B;
    this.engine = new B.Engine(this.canvas, true, { stencil: true, antialias: true, powerPreference: 'high-performance' }, true);
    this._applyScaling();
    Audio3.init(); Audio3.resume();
    try { window.SoundsEngine?.stopAll?.(); } catch (e) {}

    this._buildLoader();
    this.engine.runRenderLoop(() => {
      const sc = this.scene;
      if (sc && sc.activeCamera) { try { sc.render(); } catch (e) {} }
    });
    this._onResize = () => { this._applyScaling(); this._layout(); if (this.cam) this.cam.fov = this._fov(); };
    addEventListener('resize', this._onResize);
    addEventListener('orientationchange', this._onResize);

    await this._generate();
    await this._enterWorld();
  },

  _applyScaling() {
    const cap = this.quality === 'low' ? 1 : this.quality === 'high' ? 2 : 1.5;
    this.engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio || 1, cap));
  },
  _fov() {
    const a = innerWidth / Math.max(1, innerHeight);
    return a > 2.1 ? 1.02 : a > 1.7 ? 1.12 : a > 1.2 ? 1.2 : 1.32;
  },

  // -------------------------------------------------------------- ЗАГРУЗЧИК
  _buildLoader() {
    const B = this.B;
    const sc = new B.Scene(this.engine);
    this.scene = sc;
    sc.clearColor = new B.Color4(.02, .015, .035, 1);
    sc.fogMode = B.Scene.FOGMODE_EXP2; sc.fogDensity = .052; sc.fogColor = new B.Color3(.05, .03, .09);
    const cam = new B.UniversalCamera('lcam', new B.Vector3(0, 0, 0), sc);
    cam.fov = 1.15; cam.minZ = .1; cam.maxZ = 60;
    sc.activeCamera = cam;
    new B.HemisphericLight('lh', new B.Vector3(0, 1, 0), sc).intensity = .35;

    const wire = new B.StandardMaterial('lw', sc);
    wire.emissiveColor = new B.Color3(.55, .22, .95); wire.diffuseColor = new B.Color3(0, 0, 0);
    wire.wireframe = true; wire.disableLighting = true;
    const solid = new B.StandardMaterial('ls', sc);
    solid.emissiveColor = new B.Color3(.95, .28, .34); solid.diffuseColor = new B.Color3(0, 0, 0);
    solid.disableLighting = true; solid.alpha = .8;

    this._tunnel = [];
    for (let i = 0; i < 14; i++) {
      const cube = B.MeshBuilder.CreateBox('lc' + i, { size: 1.5 + Math.random() * 1.1 }, sc);
      cube.material = wire;
      cube.position.set(rnd(-3.4, 3.4), rnd(-2.2, 2.2), 3 + i * 2.1);
      cube.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
      this._tunnel.push({ m: cube, spin: rnd(.2, .8), kind: 0 });
    }
    for (let i = 0; i < 9; i++) {
      const fr = B.MeshBuilder.CreateTorus('lf' + i, { diameter: 7.4, thickness: .1, tessellation: 4 }, sc);
      fr.material = solid; fr.rotation.z = Math.PI / 4;
      fr.position.z = 2 + i * 3.3;
      this._tunnel.push({ m: fr, spin: rnd(-.25, .25), kind: 1 });
    }
    const glow = new B.GlowLayer('lg', sc); glow.intensity = .9;
    this._lglow = glow;
    this._loaderTick = sc.onBeforeRenderObservable.add(() => {
      const dt = Math.min(this.engine.getDeltaTime() / 1000, .05);
      for (const t of this._tunnel) {
        t.m.position.z -= dt * 8.5;
        if (t.kind === 0) { t.m.rotation.x += dt * t.spin; t.m.rotation.y += dt * t.spin * .7; }
        else t.m.rotation.z += dt * t.spin;
        if (t.m.position.z < -2) t.m.position.z += t.kind === 0 ? 29.4 : 29.7;
      }
    });

    this.ui.innerHTML = `
      <div class="g1-load" id="g1-load">
        <div class="g1-load__grain"></div>
        <div class="g1-load__box">
          <div class="g1-load__title">WOLAND'S MANSION</div>
          <div class="g1-load__sub">Классический режим · распаковка особняка</div>
          <div class="g1-load__stage" id="g1-stage">Инициализация</div>
          <div class="g1-load__bar"><i id="g1-fill"></i></div>
          <div class="g1-load__meta">
            <span id="g1-pct">0%</span>
            <span id="g1-bytes">0.0 / 0.0 МБ</span>
            <span id="g1-eta">—:—</span>
          </div>
          <div class="g1-load__hint" id="g1-hint">Фонарь отпугивает БУ, но не останавливает их.</div>
        </div>
      </div>`;
    this._loadEls = {
      stage: this.ui.querySelector('#g1-stage'), fill: this.ui.querySelector('#g1-fill'),
      pct: this.ui.querySelector('#g1-pct'), bytes: this.ui.querySelector('#g1-bytes'),
      eta: this.ui.querySelector('#g1-eta'), hint: this.ui.querySelector('#g1-hint'), root: this.ui.querySelector('#g1-load')
    };
    this._hints = [
      'Фонарь отпугивает БУ, но не останавливает их.',
      'Всасывание держи зажатым — призрак сопротивляется.',
      'Ключ лежит на верхней площадке лестницы.',
      'Game Boy Horror показывает время и цель.',
      'Красная вспышка по краям — тебя касаются.'
    ];
    this._hintI = 0;
    this._hintTimer = setInterval(() => {
      this._hintI = (this._hintI + 1) % this._hints.length;
      if (this._loadEls?.hint) this._loadEls.hint.textContent = this._hints[this._hintI];
    }, 3200);
  },

  _progress(done, total, stage) {
    const e = this._loadEls; if (!e) return;
    const p = clamp(done / Math.max(1, total), 0, 1);
    e.fill.style.width = (p * 100).toFixed(1) + '%';
    e.pct.textContent = Math.round(p * 100) + '%';
    e.bytes.textContent = (done / 1048576).toFixed(1) + ' / ' + (total / 1048576).toFixed(1) + ' МБ';
    if (stage) e.stage.textContent = stage;
    if (!this._t0) this._t0 = performance.now();
    const el = (performance.now() - this._t0) / 1000;
    if (p > .02) {
      const left = Math.max(0, el / p - el);
      e.eta.textContent = Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0');
    }
  },

  // -------------------------------------------------------------- ГЕНЕРАЦИЯ
  async _generate() {
    const B = this.B;
    const texSize = this.quality === 'low' ? 256 : this.quality === 'high' ? 512 : 384;
    const keys = Object.keys(TEX_PRESETS);
    const texBytes = keys.length * texSize * texSize * 4 * 3;
    const geoBytes = 5_400_000, lightBytes = 1_200_000, aiBytes = 900_000, sndBytes = 2_600_000, uiBytes = 400_000;
    const total = texBytes + geoBytes + lightBytes + aiBytes + sndBytes + uiBytes;
    let done = 0;
    this._progress(0, total, 'Подготовка движка');
    await nextFrame();

    // 1) текстуры
    const world = new B.Scene(this.engine);
    this._world = world;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      this._progress(done, total, 'Текстуры · ' + k);
      const base = done;
      const set = await forgeTexture(B, world, k, texSize, f => this._progress(base + texBytes / keys.length * f, total));
      this.mats[k] = makeMat(B, world, 'm_' + k, set);
      done = base + texBytes / keys.length;
      this._progress(done, total);
    }

    // 2) геометрия
    this._progress(done, total, 'Геометрия особняка');
    this._buildWorld(world);
    done += geoBytes; this._progress(done, total); await nextFrame();

    // 3) свет
    this._progress(done, total, 'Свет и тени');
    this._buildLights(world);
    done += lightBytes; this._progress(done, total); await nextFrame();

    // 4) обитатели
    this._progress(done, total, 'Обитатели');
    this._spawnGhosts(world);
    done += aiBytes; this._progress(done, total); await nextFrame();

    // 5) звук
    this._progress(done, total, 'Звуковая сцена');
    Audio3.init();
    done += sndBytes; this._progress(done, total); await nextFrame();

    // 6) интерфейс
    this._progress(done, total, 'Интерфейс');
    this._buildHUD();
    done += uiBytes; this._progress(done, total, 'Готово'); await nextFrame();
  },

  // -------------------------------------------------------------- МИР
  _add(mesh, mat, collide, pick) {
    mesh.material = mat;
    mesh.checkCollisions = !!collide;
    mesh.isPickable = !!pick;
    mesh.receiveShadows = true;
    this.meshes.push(mesh);
    return mesh;
  },
  _box(name, w, h, d, x, y, z, mat, collide = true) {
    const m = this.B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this._world);
    m.position.set(x, y, z);
    return this._add(m, mat, collide, false);
  },

  _buildWorld(sc) {
    const B = this.B, M = this.mats;
    sc.clearColor = new B.Color4(.012, .010, .020, 1);
    sc.fogMode = B.Scene.FOGMODE_EXP2;
    sc.fogDensity = .055; sc.fogColor = new B.Color3(.035, .028, .055);
    sc.collisionsEnabled = true;
    sc.gravity = new B.Vector3(0, -0.9, 0);
    sc.ambientColor = new B.Color3(.06, .05, .09);

    // тестовая плоскость
    const ground = B.MeshBuilder.CreateGround('plane', { width: 70, height: 70, subdivisions: 2 }, sc);
    this._add(ground, M.stone, true, false);
    ground.material = M.stone;

    const H = 3.4, T = .3;
    // холл 14×12
    const floor = B.MeshBuilder.CreateGround('hallFloor', { width: 14, height: 12 }, sc);
    floor.position.set(0, .02, 0); this._add(floor, M.wood, true, false);
    const ceil = B.MeshBuilder.CreateGround('hallCeil', { width: 14, height: 12 }, sc);
    ceil.position.set(0, H, 0); ceil.rotation.x = Math.PI; this._add(ceil, M.ceiling, false, false);

    this._box('wN', 14, H, T, 0, H / 2, -6, M.wallpaper);
    this._box('wS', 14, H, T, 0, H / 2, 6, M.wallpaper);
    this._box('wW', T, H, 12, -7, H / 2, 0, M.plaster);
    // восточная стена с проёмом под коридор
    this._box('wE1', T, H, 4.4, 7, H / 2, -3.8, M.plaster);
    this._box('wE2', T, H, 4.4, 7, H / 2, 3.8, M.plaster);
    this._box('wEtop', T, H - 2.4, 3.2, 7, H - (H - 2.4) / 2, 0, M.plaster);

    // коридор на восток 16×4
    const cf = B.MeshBuilder.CreateGround('corrFloor', { width: 16, height: 4 }, sc);
    cf.position.set(15, .02, 0); this._add(cf, M.carpet, true, false);
    const cc = B.MeshBuilder.CreateGround('corrCeil', { width: 16, height: 4 }, sc);
    cc.position.set(15, H, 0); cc.rotation.x = Math.PI; this._add(cc, M.ceiling, false, false);
    this._box('cN', 16, H, T, 15, H / 2, -2, M.wallpaper);
    this._box('cS', 16, H, T, 15, H / 2, 2, M.wallpaper);

    // тронный зал за дверью
    const tf = B.MeshBuilder.CreateGround('thrFloor', { width: 12, height: 12 }, sc);
    tf.position.set(29, .02, 0); this._add(tf, M.carpet, true, false);
    const tc = B.MeshBuilder.CreateGround('thrCeil', { width: 12, height: 12 }, sc);
    tc.position.set(29, H + 1.4, 0); tc.rotation.x = Math.PI; this._add(tc, M.ceiling, false, false);
    this._box('tN', 12, H + 1.4, T, 29, (H + 1.4) / 2, -6, M.wallpaper);
    this._box('tS', 12, H + 1.4, T, 29, (H + 1.4) / 2, 6, M.wallpaper);
    this._box('tE', T, H + 1.4, 12, 35, (H + 1.4) / 2, 0, M.plaster);
    this._box('tW1', T, H + 1.4, 4.4, 23, (H + 1.4) / 2, -3.8, M.plaster);
    this._box('tW2', T, H + 1.4, 4.4, 23, (H + 1.4) / 2, 3.8, M.plaster);
    this._box('tWtop', T, H + 1.4 - 2.4, 3.2, 23, (H + 1.4) - (H + 1.4 - 2.4) / 2, 0, M.plaster);
    this._box('cE1', T, H, 1.0, 23, H / 2, -1.5, M.plaster);
    this._box('cE2', T, H, 1.0, 23, H / 2, 1.5, M.plaster);

    // лестница на площадку (визуальные ступени + невидимый пандус)
    const steps = 10, sw = 3.2, sd = .42, sh = .26;
    for (let i = 0; i < steps; i++) {
      const s = this._box('step' + i, sw, sh, sd, -4.6, sh / 2 + i * sh, -4.4 + i * sd, M.stone, false);
      s.receiveShadows = true;
    }
    const ramp = this._box('ramp', sw, .2, Math.hypot(steps * sd, steps * sh) + .4, -4.6, steps * sh / 2, -4.4 + steps * sd / 2 - .1, M.stone, true);
    ramp.rotation.x = -Math.atan2(steps * sh, steps * sd);
    ramp.isVisible = false;
    const landing = this._box('landing', 4.2, .3, 3.4, -4.6, steps * sh + .15, 1.1, M.wood, true);
    this._box('lRail', 4.2, 1.0, .16, -4.6, steps * sh + .8, 2.7, M.metal, true);
    this._box('lRail2', .16, 1.0, 3.4, -6.6, steps * sh + .8, 1.1, M.metal, true);
    this._box('lBack', 4.2, H, .3, -4.6, H / 2 + steps * sh, -.7, M.plaster, true);

    // двери
    this.doors = [];
    this._door('d1', 7, 0, -Math.PI / 2, false, 'Дверь в коридор');
    this._door('d2', 15, -2, 0, false, 'Дверь кладовой');
    this._door('d3', 23, 0, -Math.PI / 2, true, 'Дверь тронного зала');

    // ключ на площадке
    const keyRoot = new B.TransformNode('keyRoot', sc);
    keyRoot.position.set(-4.6, steps * sh + .55, 1.1);
    const kb = B.MeshBuilder.CreateTorus('keyBow', { diameter: .3, thickness: .06, tessellation: 14 }, sc);
    kb.parent = keyRoot; kb.rotation.x = Math.PI / 2;
    const ks = B.MeshBuilder.CreateBox('keyShaft', { width: .06, height: .06, depth: .42 }, sc);
    ks.parent = keyRoot; ks.position.z = .3;
    const kt = B.MeshBuilder.CreateBox('keyTooth', { width: .06, height: .16, depth: .07 }, sc);
    kt.parent = keyRoot; kt.position.set(0, -.08, .46);
    const km = new B.PBRMaterial('keyMat', sc);
    km.albedoColor = new B.Color3(.95, .76, .28); km.metallic = 1; km.roughness = .22;
    km.emissiveColor = new B.Color3(.34, .24, .05);
    [kb, ks, kt].forEach(m => { m.material = km; m.isPickable = true; m.metadata = { interact: 'key', label: 'Взять ключ', root: keyRoot }; this.interact.push(m); });
    this.keyRoot = keyRoot; this.keyTaken = false;
    this._keyLight = new B.PointLight('keyL', new B.Vector3(-4.6, steps * sh + .9, 1.1), sc);
    this._keyLight.diffuse = new B.Color3(1, .78, .3); this._keyLight.intensity = .8; this._keyLight.range = 4;

    // граммофон
    const gr = new B.TransformNode('gram', sc); gr.position.set(4.6, 0, -4.2);
    const gb = B.MeshBuilder.CreateBox('gramBase', { width: .8, height: .5, depth: .8 }, sc);
    gb.parent = gr; gb.position.y = .25; gb.material = M.doorwood;
    const gh = B.MeshBuilder.CreateCylinder('gramHorn', { height: .9, diameterTop: .95, diameterBottom: .16, tessellation: 18 }, sc);
    gh.parent = gr; gh.position.set(0, .95, .1); gh.rotation.x = -.5; gh.material = M.metal;
    [gb, gh].forEach(m => { m.isPickable = true; m.metadata = { interact: 'gram', label: 'Граммофон', root: gr }; this.interact.push(m); m.checkCollisions = true; });
    this.gram = gr; this.gramOn = false;

    // подсвечники
    this._candles = [];
    [[-6.2, -5.2], [6.2, -5.2], [-6.2, 5.2], [6.2, 5.2], [11, -1.6], [19, 1.6], [26, -5], [32, 5]].forEach((p, i) => {
      const st = B.MeshBuilder.CreateCylinder('cst' + i, { height: 1.5, diameterTop: .1, diameterBottom: .22, tessellation: 10 }, sc);
      st.position.set(p[0], .75, p[1]); st.material = M.metal; st.checkCollisions = false;
      const fl = B.MeshBuilder.CreateSphere('cfl' + i, { diameterX: .13, diameterY: .26, diameterZ: .13, segments: 8 }, sc);
      fl.position.set(p[0], 1.62, p[1]);
      const fm = new B.StandardMaterial('cfm' + i, sc);
      fm.emissiveColor = new B.Color3(1, .62, .22); fm.diffuseColor = new B.Color3(0, 0, 0); fm.disableLighting = true;
      fl.material = fm; fl.isPickable = false;
      const pl = new B.PointLight('cpl' + i, new B.Vector3(p[0], 1.7, p[1]), sc);
      pl.diffuse = new B.Color3(1, .62, .28); pl.intensity = .9; pl.range = 7.5;
      this._candles.push({ fl, pl, ph: Math.random() * 9 });
      this.meshes.push(st, fl);
    });

    // колонны тронного зала
    for (let i = 0; i < 4; i++) {
      const x = 25.5 + (i % 2) * 7, z = i < 2 ? -4 : 4;
      const col = B.MeshBuilder.CreateCylinder('col' + i, { height: H + 1.4, diameter: .9, tessellation: 12 }, sc);
      col.position.set(x, (H + 1.4) / 2, z); this._add(col, M.stone, true, false);
    }

    this.meshes.forEach(m => { if (m.checkCollisions || m.name.startsWith('w') || m.name.startsWith('step')) { try { m.freezeWorldMatrix(); } catch (e) {} } });
    Object.values(this.mats).forEach(m => { try { m.freeze(); } catch (e) {} });
  },

  _door(id, x, z, rotY, locked, label) {
    const B = this.B, sc = this._world;
    const hinge = new B.TransformNode(id + '_h', sc);
    hinge.position.set(x, 0, z); hinge.rotation.y = rotY;
    const panel = B.MeshBuilder.CreateBox(id, { width: 2.0, height: 2.4, depth: .12 }, sc);
    panel.parent = hinge; panel.position.set(1.0, 1.2, 0);
    panel.material = this.mats.doorwood; panel.checkCollisions = true; panel.isPickable = true;
    const knob = B.MeshBuilder.CreateSphere(id + '_k', { diameter: .14, segments: 10 }, sc);
    knob.parent = hinge; knob.position.set(1.78, 1.15, .1); knob.material = this.mats.metal;
    knob.isPickable = true;
    const frame = B.MeshBuilder.CreateBox(id + '_f', { width: 2.3, height: 2.7, depth: .34 }, sc);
    frame.parent = hinge; frame.position.set(1.0, 1.35, 0);
    frame.material = this.mats.stone; frame.isVisible = false; frame.checkCollisions = false;
    const d = { id, hinge, panel, knob, locked, label, open: false, ang: 0, target: 0, x, z, rotY };
    panel.metadata = { interact: 'door', door: d, label };
    knob.metadata = { interact: 'door', door: d, label };
    this.interact.push(panel, knob);
    this.doors.push(d);
    this.meshes.push(panel, knob);
    return d;
  },

  _buildLights(sc) {
    const B = this.B;
    const hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), sc);
    hemi.intensity = .17; hemi.diffuse = new B.Color3(.42, .40, .62); hemi.groundColor = new B.Color3(.05, .04, .09);
    this._hemi = hemi;

    this._flash = new B.SpotLight('flash', new B.Vector3(0, 0, 0), new B.Vector3(0, 0, 1), 1.05, 14, sc);
    this._flash.diffuse = new B.Color3(1, .95, .82);
    this._flash.specular = new B.Color3(1, .96, .86);
    this._flash.intensity = 0; this._flash.range = 26;

    const sg = new B.ShadowGenerator(this.quality === 'low' ? 512 : 1024, this._flash);
    sg.useBlurExponentialShadowMap = true; sg.blurKernel = this.quality === 'low' ? 12 : 24;
    sg.darkness = .28; sg.bias = .002;
    this._shadow = sg;

    const glow = new B.GlowLayer('glow', sc, { mainTextureFixedSize: 512, blurKernelSize: 40 });
    glow.intensity = .85; this._glow = glow;

    // пыль
    const dt = new B.DynamicTexture('dust', { width: 32, height: 32 }, sc, false);
    const dc = dt.getContext(); const rg = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    dc.fillStyle = rg; dc.fillRect(0, 0, 32, 32); dt.update(); dt.hasAlpha = true;
    const ps = new B.ParticleSystem('dust', 420, sc);
    ps.particleTexture = dt; ps.emitter = new B.Vector3(0, 1.6, 0);
    ps.minEmitBox = new B.Vector3(-12, -1.4, -8); ps.maxEmitBox = new B.Vector3(34, 3.2, 8);
    ps.color1 = new B.Color4(1, .86, .6, .28); ps.color2 = new B.Color4(.6, .7, 1, .18);
    ps.colorDead = new B.Color4(0, 0, 0, 0);
    ps.minSize = .012; ps.maxSize = .05; ps.minLifeTime = 6; ps.maxLifeTime = 13;
    ps.emitRate = this.quality === 'low' ? 30 : 70;
    ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    ps.gravity = new B.Vector3(0, .02, 0);
    ps.direction1 = new B.Vector3(-.05, .04, -.05); ps.direction2 = new B.Vector3(.05, .1, .05);
    ps.start(); this._dust = ps;

    // поток всасывания
    const vs = new B.ParticleSystem('vac', 320, sc);
    vs.particleTexture = dt; vs.emitter = new B.Vector3(0, 1.4, 0);
    vs.minEmitBox = new B.Vector3(-.1, -.1, 0); vs.maxEmitBox = new B.Vector3(.1, .1, .2);
    vs.color1 = new B.Color4(.4, 1, .7, .7); vs.color2 = new B.Color4(.3, .8, 1, .5);
    vs.colorDead = new B.Color4(0, 0, 0, 0);
    vs.minSize = .03; vs.maxSize = .12; vs.minLifeTime = .18; vs.maxLifeTime = .38;
    vs.emitRate = 0; vs.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    vs.direction1 = new B.Vector3(-.4, -.4, -4); vs.direction2 = new B.Vector3(.4, .4, -8);
    vs.start(); this._vac = vs;
  },

  // -------------------------------------------------------------- ПРИЗРАКИ
  _makeBoo(king) {
    const B = this.B, sc = this._world;
    const root = new B.TransformNode('boo', sc);
    const body = B.MeshBuilder.CreateSphere('bb', { diameterX: 1.25, diameterY: 1.18, diameterZ: 1.2, segments: 14 }, sc);
    body.parent = root;
    const bm = new B.PBRMaterial('bm', sc);
    bm.albedoColor = king ? new B.Color3(.72, .86, .76) : new B.Color3(.92, .95, .94);
    bm.emissiveColor = king ? new B.Color3(.10, .16, .12) : new B.Color3(.14, .17, .17);
    bm.metallic = 0; bm.roughness = .62; bm.alpha = .93;
    body.material = bm;
    [-1, 1].forEach(s => {
      const a = B.MeshBuilder.CreateSphere('ba', { diameterX: .55, diameterY: .3, diameterZ: .34, segments: 10 }, sc);
      a.parent = root; a.position.set(s * .66, -.02, 0); a.rotation.z = s * .22; a.material = bm;
    });
    const em = new B.StandardMaterial('be', sc);
    em.emissiveColor = king ? new B.Color3(1, .18, .18) : new B.Color3(.06, .07, .12);
    em.diffuseColor = new B.Color3(0, 0, 0); em.disableLighting = true;
    [-1, 1].forEach(s => {
      const e = B.MeshBuilder.CreateSphere('beye', { diameterX: .17, diameterY: .24, diameterZ: .1, segments: 10 }, sc);
      e.parent = root; e.position.set(s * .22, .17, .56); e.material = em;
    });
    const mm = new B.StandardMaterial('bmo', sc);
    mm.emissiveColor = king ? new B.Color3(.35, .04, .06) : new B.Color3(.5, .07, .1);
    mm.diffuseColor = new B.Color3(0, 0, 0); mm.disableLighting = true;
    const mo = B.MeshBuilder.CreateSphere('bmouth', { diameterX: .52, diameterY: .46, diameterZ: .2, segments: 12 }, sc);
    mo.parent = root; mo.position.set(0, -.2, .52); mo.material = mm;
    [-1, 1].forEach(s => {
      const f = B.MeshBuilder.CreateCylinder('bf', { height: .18, diameterTop: 0, diameterBottom: .1, tessellation: 6 }, sc);
      f.parent = root; f.position.set(s * .14, -.07, .6); f.rotation.x = Math.PI;
      const fm = new B.StandardMaterial('bfm', sc); fm.emissiveColor = new B.Color3(.9, .9, .86);
      fm.diffuseColor = new B.Color3(0, 0, 0); fm.disableLighting = true; f.material = fm;
    });
    if (king) {
      const cm = new B.PBRMaterial('crm', sc);
      cm.albedoColor = new B.Color3(.86, .12, .16); cm.metallic = .3; cm.roughness = .45;
      cm.emissiveColor = new B.Color3(.14, .01, .02);
      const cap = B.MeshBuilder.CreateSphere('crc', { diameterX: 1.0, diameterY: .5, diameterZ: .95, segments: 12 }, sc);
      cap.parent = root; cap.position.y = .74; cap.material = cm;
      const gm = new B.PBRMaterial('crg', sc);
      gm.albedoColor = new B.Color3(1, .8, .28); gm.metallic = 1; gm.roughness = .2;
      gm.emissiveColor = new B.Color3(.22, .16, .03);
      const band = B.MeshBuilder.CreateCylinder('crb', { height: .18, diameter: .95, tessellation: 14 }, sc);
      band.parent = root; band.position.y = .56; band.material = gm;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const sp = B.MeshBuilder.CreateCylinder('crs', { height: .26, diameterTop: 0, diameterBottom: .14, tessellation: 6 }, sc);
        sp.parent = root; sp.position.set(Math.cos(a) * .44, .70, Math.sin(a) * .44); sp.material = gm;
      }
      root.scaling.setAll(1.75);
    }
    root.getChildMeshes().forEach(m => { m.isPickable = false; this._shadow?.addShadowCaster(m); });
    return { root, body, mat: bm };
  },

  _spawnGhosts() {
    this.ghosts = [];
    const spots = [[3, 1.4, 3], [-3, 1.4, -2], [11, 1.4, 1], [18, 1.4, -1], [5, 1.4, -4]];
    spots.forEach(p => this._addGhost(p, false));
    this.king = null;
  },
  _addGhost(p, king) {
    const m = this._makeBoo(king);
    m.root.position.set(p[0], p[1], p[2]);
    const g = {
      ...m, king, hp: king ? this.diff.kingHp : this.diff.gHp,
      max: king ? this.diff.kingHp : this.diff.gHp,
      home: new this.B.Vector3(p[0], p[1], p[2]),
      vel: new this.B.Vector3(0, 0, 0), ph: Math.random() * 9,
      captured: false, capT: 0, hitT: 0
    };
    this.ghosts.push(g);
    return g;
  },

  // -------------------------------------------------------------- HUD
  _buildHUD() {
    const A = window.GameAssets || {};
    const hb = A.health_bg || './Текстуры/Игра/health_bg.png';
    const hi = A.health || './Текстуры/Игра/health.png';
    this.ui.insertAdjacentHTML('beforeend', `
<div class="g1-hud" id="g1-hud">
  <div class="g1-dmg" id="g1-dmg"></div>
  <div class="g1-vig"></div>

  <div class="g1-top">
    <button class="g1-icon" id="g1-pause" type="button" aria-label="Пауза">❚❚</button>
    <div class="g1-obj"><b id="g1-obj-t">Найди ключ</b><span id="g1-obj-s">Верхняя площадка лестницы</span></div>
    <button class="g1-icon g1-mute" id="g1-mute" type="button" aria-pressed="true">♪</button>
  </div>

  <div class="g1-health" id="g1-health">
    <img class="g1-health__bg" src="${esc(hb)}" alt="" onerror="this.style.display='none'">
    <div class="g1-health__clip" id="g1-hclip"><img class="g1-health__fg" src="${esc(hi)}" alt="" onerror="this.parentNode.classList.add('noimg')"></div>
    <span class="g1-health__num" id="g1-hnum">100</span>
  </div>

  <div class="g1-gb" id="g1-gb">
    <img class="g1-gb__img" id="g1-gbimg" src="${esc(A.gameboy || GB_SRC)}" alt="" onerror="this.style.display='none';document.getElementById('g1-gbfb').style.display='block'">
    <canvas class="g1-gb__fb" id="g1-gbfb"></canvas>
    <canvas class="g1-gb__screen" id="g1-gbscreen"></canvas>
    <div class="g1-gb__glow"></div>
  </div>

  <div class="g1-cross" id="g1-cross">
    <span class="g1-cross__ring"></span><span class="g1-cross__dot"></span>
    <span class="g1-cross__lbl" id="g1-crosslbl"></span>
  </div>

  <div class="g1-touch" id="g1-touch">
    <div class="g1-look" id="g1-look"></div>
    <div class="g1-joy" id="g1-joy"><i class="g1-joy__base"></i><i class="g1-joy__knob" id="g1-knob"></i></div>
    <button class="g1-btn g1-btn--flash" id="g1-bflash" type="button"><span>🔦</span><i>F</i></button>
    <button class="g1-btn g1-btn--vac" id="g1-bvac" type="button"><span>🌀</span><i>E</i></button>
    <button class="g1-btn g1-btn--act" id="g1-bact" type="button"><span>✋</span><i>Действие</i></button>
  </div>

  <div class="g1-toast" id="g1-toast"></div>
</div>
<div class="g1-modal" id="g1-modal"><div class="g1-modal__card" id="g1-mcard"></div></div>`);

    this.hud = {
      root: this.ui.querySelector('#g1-hud'),
      dmg: this.ui.querySelector('#g1-dmg'),
      objT: this.ui.querySelector('#g1-obj-t'), objS: this.ui.querySelector('#g1-obj-s'),
      hclip: this.ui.querySelector('#g1-hclip'), hnum: this.ui.querySelector('#g1-hnum'),
      cross: this.ui.querySelector('#g1-cross'), crossLbl: this.ui.querySelector('#g1-crosslbl'),
      gb: this.ui.querySelector('#g1-gb'), gbScreen: this.ui.querySelector('#g1-gbscreen'),
      gbFb: this.ui.querySelector('#g1-gbfb'), gbImg: this.ui.querySelector('#g1-gbimg'),
      joy: this.ui.querySelector('#g1-joy'), knob: this.ui.querySelector('#g1-knob'),
      look: this.ui.querySelector('#g1-look'),
      bFlash: this.ui.querySelector('#g1-bflash'), bVac: this.ui.querySelector('#g1-bvac'), bAct: this.ui.querySelector('#g1-bact'),
      toast: this.ui.querySelector('#g1-toast'),
      modal: this.ui.querySelector('#g1-modal'), mcard: this.ui.querySelector('#g1-mcard'),
      mute: this.ui.querySelector('#g1-mute'), pause: this.ui.querySelector('#g1-pause')
    };
    this.hud.root.classList.toggle('is-mobile', this.mobile);
    this._drawGbFallback();
    this._layout();
    this._bindInput();
  },

  _drawGbFallback() {
    const c = this.hud.gbFb, W = 420, H = 620;
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#3a1420'); g.addColorStop(.5, '#24101a'); g.addColorStop(1, '#140a10');
    x.fillStyle = g; this._rr(x, 8, 8, W - 16, H - 16, 34); x.fill();
    x.strokeStyle = 'rgba(255,180,120,.28)'; x.lineWidth = 3; x.stroke();
    x.fillStyle = '#0a0f0c'; this._rr(x, W * .12, H * .17, W * .76, H * .46, 18); x.fill();
    x.fillStyle = '#0d1a12'; this._rr(x, W * GB_SCREEN.x, H * GB_SCREEN.y, W * GB_SCREEN.w, H * GB_SCREEN.h, 8); x.fill();
    x.fillStyle = '#c81f2e'; x.beginPath(); x.arc(W * .5, H * .115, 12, 0, 7); x.fill();
    x.fillStyle = '#2a1a22';
    x.beginPath(); x.arc(W * .24, H * .76, 46, 0, 7); x.fill();
    x.fillStyle = '#4a2a34';
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(d => { this._rr(x, W * .24 - 13 + d[0] * 26, H * .76 - 13 + d[1] * 26, 26, 26, 6); x.fill(); });
    [[.72, .72], [.84, .78]].forEach(p => { x.fillStyle = '#7a1f2a'; x.beginPath(); x.arc(W * p[0], H * p[1], 24, 0, 7); x.fill(); });
    x.fillStyle = 'rgba(255,220,180,.5)'; x.font = '700 20px system-ui'; x.textAlign = 'center';
    x.fillText('GAME BOY HORROR', W * .5, H * .92);
    for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(0,0,0,.4)'; this._rr(x, W * .62 + i * 12, H * .86, 6, 34, 3); x.fill(); }
  },
  _rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); },

  _layout() {
    if (!this.hud) return;
    const w = innerWidth, h = innerHeight, a = w / Math.max(1, h);
    const vmin = Math.min(w, h);
    // на широких экранах HUD прижимается к краям, а не к центру
    const insetX = Math.round(clamp(h * .034, 10, 46));
    const insetY = Math.round(clamp(h * .030, 10, 40));
    const gbW = Math.round(clamp(vmin * (a > 2 ? .40 : a > 1.5 ? .44 : .52), 150, 400));
    const btn = Math.round(clamp(vmin * .115, 52, 92));
    const joy = Math.round(clamp(vmin * .24, 100, 176));
    const r = this.hud.root.style;
    r.setProperty('--ix', insetX + 'px');
    r.setProperty('--iy', insetY + 'px');
    r.setProperty('--gbw', gbW + 'px');
    r.setProperty('--gbout', Math.round(gbW * (a > 2 ? .30 : a > 1.5 ? .24 : .18)) + 'px');
    r.setProperty('--gbouty', Math.round(gbW * .22) + 'px');
    r.setProperty('--btn', btn + 'px');
    r.setProperty('--joy', joy + 'px');
    r.setProperty('--hbw', Math.round(clamp(vmin * .30, 130, 300)) + 'px');
    const sc = this.hud.gbScreen, fb = this.hud.gbFb;
    [sc, fb].forEach(c => { c.style.left = (GB_SCREEN.x * 100) + '%'; c.style.top = (GB_SCREEN.y * 100) + '%'; c.style.width = (GB_SCREEN.w * 100) + '%'; c.style.height = (GB_SCREEN.h * 100) + '%'; });
    sc.width = Math.max(64, Math.round(gbW * GB_SCREEN.w * 2));
    sc.height = Math.max(48, Math.round(gbW * GB_SCREEN.w * GB_SCREEN.h / GB_SCREEN.w * 2));
  },

  // -------------------------------------------------------------- ВВОД
  _bindInput() {
    if (this._bound) return; this._bound = true;
    const H = this.hud, cv = this.canvas;

    this._kd = e => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === 'escape') { e.preventDefault(); this._togglePause(); }
      if (this.paused || this.over) return;
      if (k === 'f') { this._flashToggle(); e.preventDefault(); }
      if (k === 'e') { this._vacSet(true); e.preventDefault(); }
      if (k === ' ') { this._action(); e.preventDefault(); }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    this._ku = e => { const k = e.key.toLowerCase(); this.keys[k] = false; if (k === 'e') this._vacSet(false); };
    addEventListener('keydown', this._kd); addEventListener('keyup', this._ku);

    this._mm = e => {
      if (this.mobile || this.paused || this.over) return;
      if (document.pointerLockElement === cv) {
        this.look.yaw += e.movementX * .0022;
        this.look.pitch = clamp(this.look.pitch + e.movementY * .0020, -1.35, 1.35);
      }
    };
    addEventListener('mousemove', this._mm);
    this._md = e => {
      if (this.mobile || this.paused || this.over) return;
      if (document.pointerLockElement !== cv) { try { cv.requestPointerLock(); } catch (x) {} return; }
      if (e.button === 0) this._action();
      if (e.button === 2) this._vacSet(true);
    };
    cv.addEventListener('mousedown', this._md);
    this._mu = e => { if (!this.mobile && e.button === 2) this._vacSet(false); };
    addEventListener('mouseup', this._mu);
    cv.addEventListener('contextmenu', e => e.preventDefault());

    // джойстик
    const joy = H.joy, knob = H.knob;
    const joyStart = e => {
      if (this.touch.joyId !== null) return;
      this.touch.joyId = e.pointerId;
      try { joy.setPointerCapture(e.pointerId); } catch (x) {}
      joy.classList.add('on'); joyMove(e); e.preventDefault();
    };
    const joyMove = e => {
      if (e.pointerId !== this.touch.joyId) return;
      const r = joy.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      this.touch.joyVec.x = dx; this.touch.joyVec.y = dy;
      knob.style.transform = `translate(calc(-50% + ${dx * r.width * .28}px), calc(-50% + ${dy * r.height * .28}px))`;
    };
    const joyEnd = e => {
      if (e.pointerId !== this.touch.joyId) return;
      this.touch.joyId = null; this.touch.joyVec.x = 0; this.touch.joyVec.y = 0;
      joy.classList.remove('on'); knob.style.transform = 'translate(-50%,-50%)';
    };
    joy.addEventListener('pointerdown', joyStart);
    joy.addEventListener('pointermove', joyMove);
    joy.addEventListener('pointerup', joyEnd);
    joy.addEventListener('pointercancel', joyEnd);

    // зона обзора
    const look = H.look;
    let lx = 0, ly = 0;
    look.addEventListener('pointerdown', e => {
      if (this.touch.lookId !== null) return;
      this.touch.lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
      try { look.setPointerCapture(e.pointerId); } catch (x) {}
      e.preventDefault();
    });
    look.addEventListener('pointermove', e => {
      if (e.pointerId !== this.touch.lookId || this.paused || this.over) return;
      this.look.yaw += (e.clientX - lx) * .0042;
      this.look.pitch = clamp(this.look.pitch + (e.clientY - ly) * .0038, -1.35, 1.35);
      lx = e.clientX; ly = e.clientY;
    });
    const lookEnd = e => { if (e.pointerId === this.touch.lookId) this.touch.lookId = null; };
    look.addEventListener('pointerup', lookEnd);
    look.addEventListener('pointercancel', lookEnd);

    // кнопки — независимые pointerId, работают одновременно с джойстиком и обзором
    const hold = (el, on, off) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (x) {} on(); });
      const up = e => { e.stopPropagation(); el.classList.remove('down'); off && off(); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    };
    hold(H.bFlash, () => this._flashToggle());
    hold(H.bVac, () => this._vacSet(true), () => this._vacSet(false));
    hold(H.bAct, () => this._action());

    H.mute.onclick = () => {
      const m = !Audio3.muted; Audio3.setMuted(m);
      H.mute.classList.toggle('off', m); H.mute.textContent = m ? '✕' : '♪';
      H.mute.setAttribute('aria-pressed', String(!m));
    };
    H.pause.onclick = () => this._togglePause();

    this._vis = () => { if (document.hidden && this.running && !this.over) this._pause(true); else Audio3.resume(); };
    document.addEventListener('visibilitychange', this._vis);
  },

  // -------------------------------------------------------------- ДЕЙСТВИЯ
  _flashToggle() {
    if (this.paused || this.over) return;
    this.flags.flash = !this.flags.flash;
    this.hud.bFlash.classList.toggle('on', this.flags.flash);
    Audio3.click(this.flags.flash);
    this._vibe(8);
    this._toast(this.flags.flash ? 'Фонарь включён' : 'Фонарь выключен');
  },
  _vacSet(on) {
    if (this.paused || this.over) { this.flags.vacuum = false; Audio3.vacuumOff(); return; }
    if (this.flags.vacuum === on) return;
    this.flags.vacuum = on;
    this.hud.bVac.classList.toggle('on', on);
    if (on) { Audio3.vacuumOn(); this._vibe(12); } else Audio3.vacuumOff();
  },
  _vibe(ms) { try { navigator.vibrate?.(ms); } catch (e) {} },
  _toast(t) {
    const el = this.hud.toast; el.textContent = t; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 1700);
  },
  _action() {
    if (this.paused || this.over) return;
    const h = this.hover;
    if (!h) { Audio3.click(false); return; }
    const md = h.metadata;
    if (md.interact === 'door') {
      const d = md.door;
      if (d.locked && !this.state.hasKey) { Audio3.locked(d.hinge.position); this._toast('Заперто — нужен ключ'); this._vibe([10, 40, 10]); return; }
      if (d.locked && this.state.hasKey) { d.locked = false; this._toast('Дверь отперта ключом'); Audio3.buf('key_exit_take_2', d.hinge.position, .8); }
      d.open = !d.open; d.target = d.open ? -Math.PI / 2.05 : 0;
      Audio3.door(d.hinge.position, d.open);
      this._vibe(14);
      if (d.id === 'd3' && d.open && !this.king) this._spawnKing();
    } else if (md.interact === 'key') {
      this.state.hasKey = true; this.keyTaken = true;
      Audio3.buf('keys_take', this.keyRoot.position, 1);
      this.keyRoot.setEnabled(false); this._keyLight.intensity = 0;
      this.interact = this.interact.filter(m => m.metadata?.interact !== 'key');
      this._objective('Открой тронный зал', 'Дверь в конце коридора');
      this._gbPing('КЛЮЧ ПОЛУЧЕН');
      this._vibe([12, 40, 16]);
    } else if (md.interact === 'gram') {
      this.gramOn = !this.gramOn;
      if (this.gramOn) { Audio3.buf('gramophone', this.gram.position, .8); this._toast('Граммофон играет — призраки идут на звук'); this._lure = 6; }
      else this._toast('Граммофон остановлен');
      Audio3.click(true);
    }
  },

  _spawnKing() {
    this.king = this._addGhost([29, 1.9, 0], true);
    Audio3.buf('boss_start', null, 1);
    Audio3.music('boss_battle', .42);
    this._objective('Всоси Короля БУ', 'Держи E / 🌀 и не подпускай его');
    this._gbPing('КОРОЛЬ БУ');
    this._vibe([30, 60, 30, 60, 60]);
    this.shake = .8;
  },

  _objective(t, s) {
    this.hud.objT.textContent = t; this.hud.objS.textContent = s;
    this.state.obj = t; this.state.objSub = s;
    this._gbPing(t.toUpperCase());
  },
  _gbPing(text) {
    this._gbMsg = text; this._gbMsgT = 2.6;
    Audio3.buf('gameboy_message', null, .7);
  },

  // -------------------------------------------------------------- ВХОД В МИР
  async _enterWorld() {
    const B = this.B;
    clearInterval(this._hintTimer);
    const load = this._loadEls.root;
    load.classList.add('gone');
    await new Promise(r => setTimeout(r, 620));
    load.remove();

    if (this._loaderTick) { this.scene.onBeforeRenderObservable.remove(this._loaderTick); this._loaderTick = null; }
    this._tunnel.forEach(t => t.m.dispose());
    this._lglow?.dispose();
    this.scene.dispose();

    this.scene = this._world;
    const cam = new B.UniversalCamera('cam', new B.Vector3(0, 1.7, 4.2), this.scene);
    cam.minZ = .05; cam.maxZ = 110; cam.fov = this._fov();
    cam.applyGravity = true; cam.checkCollisions = true;
    cam.ellipsoid = new B.Vector3(.42, .85, .42);
    cam.ellipsoidOffset = new B.Vector3(0, -.85, 0);
    cam.inertia = 0; cam.speed = 0; cam.angularSensibility = 1e9;
    cam.inputs.clear();
    const self = this;
    cam.inputs.add({
      getClassName() { return 'WMInput'; }, getSimpleName() { return 'wm'; },
      attachControl() {}, detachControl() {},
      checkInputs() { self._camInput(this.camera); }
    });
    cam.attachControl(this.canvas, true);
    this.scene.activeCamera = cam;
    this.cam = cam;
    this._flash.parent = cam;
    this._flash.position.set(.18, -.12, .1);
    this._flash.direction = new B.Vector3(0, 0, 1);

    const pipe = new B.DefaultRenderingPipeline('pp', true, this.scene, [cam]);
    pipe.fxaaEnabled = true;
    pipe.samples = this.quality === 'high' ? 4 : 1;
    pipe.bloomEnabled = this.quality !== 'low';
    pipe.bloomThreshold = .62; pipe.bloomWeight = .55; pipe.bloomKernel = 48; pipe.bloomScale = .5;
    pipe.grainEnabled = this.quality !== 'low';
    if (pipe.grain) { pipe.grain.intensity = 7; pipe.grain.animated = true; }
    pipe.chromaticAberrationEnabled = this.quality === 'high';
    if (pipe.chromaticAberration) pipe.chromaticAberration.aberrationAmount = 8;
    pipe.imageProcessing.contrast = 1.32;
    pipe.imageProcessing.exposure = 1.06;
    pipe.imageProcessing.toneMappingEnabled = true;
    pipe.imageProcessing.vignetteEnabled = true;
    pipe.imageProcessing.vignetteWeight = 3.4;
    pipe.imageProcessing.vignetteColor = new B.Color4(.02, .01, .04, 1);
    this._pipe = pipe;

    this.state = {
      hp: 100, max: 100, hasKey: false, captures: 0, t: 0,
      obj: 'Найди ключ', objSub: 'Верхняя площадка лестницы', floor: 'wood'
    };
    this.look.yaw = Math.PI; this.look.pitch = 0;
    this.running = true; this.paused = false; this.over = false;
    this._last = performance.now();
    this._loopObs = this.scene.onBeforeRenderObservable.add(() => this._tick());
    Audio3.ambient();
    this._objective('Найди ключ', 'Верхняя площадка лестницы');
    this._gbPing('СИГНАЛ: БУ × 5');
    L('start', 'мир сгенерирован, игра запущена', ['Game1.start()']);
    if (!this.mobile) this._toast('Клик — захват мыши · WASD · F фонарь · E всасывание');
    else this._toast('Джойстик — ходьба, правая зона — обзор');
  },

  _camInput(cam) {
    if (this.paused || this.over) { cam.cameraDirection.setAll(0); return; }
    cam.rotation.x = this.look.pitch; cam.rotation.y = this.look.yaw; cam.rotation.z = 0;
    let mx = 0, mz = 0;
    const k = this.keys;
    if (k['w'] || k['arrowup'] || k['ц']) mz += 1;
    if (k['s'] || k['arrowdown'] || k['ы']) mz -= 1;
    if (k['a'] || k['arrowleft'] || k['ф']) mx -= 1;
    if (k['d'] || k['arrowright'] || k['в']) mx += 1;
    mx += this.touch.joyVec.x; mz -= this.touch.joyVec.y;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    this._moveLen = Math.min(1, len);
    if (len < .04) return;
    const y = this.look.yaw;
    const fx = Math.sin(y), fz = Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y);
    const dt = Math.min(this.engine.getDeltaTime() / 1000, .05);
    const sp = (this.flags.vacuum ? 2.5 : 3.6) * dt;
    cam.cameraDirection.addInPlace(new this.B.Vector3((fx * mz + rx * mx) * sp, 0, (fz * mz + rz * mx) * sp));
  },

  // -------------------------------------------------------------- ЦИКЛ
  _tick() {
    if (!this.running || !this.cam) return;
    const now = performance.now();
    const dt = Math.min((now - this._last) / 1000, .05);
    this._last = now;
    if (this.paused || this.over) { this._renderGb(dt, true); return; }
    const S = this.state, B = this.B, cam = this.cam;
    S.t += dt;

    // фонарь
    const fTarget = this.flags.flash ? 3.2 : 0;
    this._flash.intensity = lerp(this._flash.intensity, fTarget, 1 - Math.exp(-dt * 12));
    if (this.flags.flash) this._flash.intensity *= 1 + Math.sin(now * .021) * .02;

    // свечи
    for (const c of this._candles) {
      const f = 1 + Math.sin(now * .006 + c.ph) * .12 + Math.sin(now * .017 + c.ph * 2) * .07;
      c.pl.intensity = .9 * f; c.fl.scaling.y = f;
    }
    if (this.keyRoot && !this.keyTaken) { this.keyRoot.rotation.y += dt * 1.1; this.keyRoot.position.y = 2.86 + Math.sin(now * .002) * .07; }

    // двери
    for (const d of this.doors) {
      d.ang = lerp(d.ang, d.target, 1 - Math.exp(-dt * 6));
      d.hinge.rotation.y = d.rotY + d.ang;
      d.panel.checkCollisions = Math.abs(d.ang) < .35;
    }

    // шаги
    const moving = this._moveLen > .12 && Math.abs(cam.cameraDirection.y) < .4;
    if (moving) {
      const period = this.flags.vacuum ? .52 : .40;
      if (S.t - this.lastStep > period) {
        this.lastStep = S.t;
        const p = cam.position;
        const kind = p.x > 8 ? 'carpet' : (p.x < -3 && p.z < 2.5 && p.y > 1.2) ? 'stone' : 'wood';
        S.floor = kind;
        Audio3.step(kind, { x: p.x, y: p.y, z: p.z }, .55);
      }
    }

    // наведение
    const ray = cam.getForwardRay(4.8);
    const hit = this.scene.pickWithRay(ray, m => m.isPickable && m.metadata && m.metadata.interact);
    const h = hit?.hit ? hit.pickedMesh : null;
    if (h !== this.hover) {
      this.hover = h;
      this.hud.cross.classList.toggle('hot', !!h);
      this.hud.bAct.classList.toggle('ready', !!h);
      this.hud.crossLbl.textContent = h ? (h.metadata.label || 'Действие') : '';
      if (h) Audio3.click(true);
    }

    // всасывание / ИИ
    const fwd = ray.direction;
    const vacOrigin = cam.position;
    if (this.flags.vacuum) {
      this._vac.emitter = new B.Vector3(vacOrigin.x + fwd.x * .6, vacOrigin.y - .25 + fwd.y * .6, vacOrigin.z + fwd.z * .6);
      this._vac.direction1 = new B.Vector3(-fwd.x * 6 - .5, -fwd.y * 6 - .5, -fwd.z * 6 - .5);
      this._vac.direction2 = new B.Vector3(-fwd.x * 10 + .5, -fwd.y * 10 + .5, -fwd.z * 10 + .5);
      this._vac.emitRate = 180;
    } else this._vac.emitRate = 0;

    let nearest = 99;
    for (const g of this.ghosts) {
      if (g.captured) {
        g.capT += dt;
        const k = clamp(g.capT / .5, 0, 1);
        g.root.position = B.Vector3.Lerp(g.capFrom, new B.Vector3(vacOrigin.x + fwd.x * .5, vacOrigin.y - .3, vacOrigin.z + fwd.z * .5), k);
        g.root.scaling.setAll((g.king ? 1.75 : 1) * (1 - k));
        g.root.rotation.y += dt * 14;
        if (k >= 1) { g.root.dispose(); g.dead = true; }
        continue;
      }
      if (g.dead) continue;
      const p = g.root.position;
      const to = new B.Vector3(vacOrigin.x - p.x, vacOrigin.y - .3 - p.y, vacOrigin.z - p.z);
      const dist = to.length();
      nearest = Math.min(nearest, dist);
      const dir = dist > .001 ? to.scale(1 / dist) : new B.Vector3(0, 0, 1);
      const dot = dir.x * fwd.x + dir.y * fwd.y + dir.z * fwd.z;
      const inCone = dot > .84 && dist < (g.king ? 8.5 : 7.2);

      if (this.flags.vacuum && inCone) {
        g.hp -= (g.king ? 30 : 34) * dt;
        g.vel.addInPlace(dir.scale(dt * (g.king ? 2.0 : 3.4)));
        g.mat.emissiveColor = new B.Color3(.2 + Math.sin(now * .03) * .1, .5, .35);
        g.root.scaling.setAll((g.king ? 1.75 : 1) * (1 - .12 * Math.sin(now * .02)));
        if (g.hp <= 0) {
          g.captured = true; g.capFrom = p.clone(); g.capT = 0;
          S.captures++; Audio3.capture(p); this._vibe([14, 30, 20]);
          this._toast(g.king ? 'Король БУ пойман!' : 'БУ пойман · ' + S.captures);
          if (g.king) { this._win(); return; }
          this._gbPing('ПОЙМАН: ' + S.captures);
          continue;
        }
      } else {
        g.mat.emissiveColor = g.king ? new B.Color3(.12, .17, .13) : new B.Color3(.14, .17, .17);
        const speed = this.diff.gSpeed * (g.king ? .82 : 1);
        const hunt = dist < (g.king ? 22 : 12) || this._lure > 0;
        const target = hunt ? new B.Vector3(vacOrigin.x, vacOrigin.y - .35, vacOrigin.z)
          : new B.Vector3(g.home.x + Math.sin(S.t * .35 + g.ph) * 3.2, g.home.y, g.home.z + Math.cos(S.t * .28 + g.ph) * 3.2);
        const td = target.subtract(p); const tl = td.length();
        if (tl > .05) g.vel.addInPlace(td.scale(1 / tl).scale(dt * speed * (hunt ? 1.5 : .7)));
        if (this.flags.flash && inCone && !g.king) g.vel.addInPlace(dir.scale(-dt * 2.6));
      }
      g.vel.scaleInPlace(Math.exp(-dt * 2.6));
      const step = g.vel.scale(dt);
      if (step.length() > .12) step.normalize().scaleInPlace(.12);
      p.addInPlace(step);
      p.x = clamp(p.x, -6.4, 34.2); p.z = clamp(p.z, -5.4, 5.4);
      p.y = (g.king ? 1.9 : 1.4) + Math.sin(S.t * 1.6 + g.ph) * .16;
      g.root.rotation.y = Math.atan2(vacOrigin.x - p.x, vacOrigin.z - p.z);
      g.body.scaling.set(1 + Math.sin(S.t * 2.2 + g.ph) * .04, 1 - Math.sin(S.t * 2.2 + g.ph) * .04, 1);

      if (dist < (g.king ? 1.9 : 1.15) && S.t - g.hitT > .55) {
        g.hitT = S.t; this._damage(this.diff.dmg * (g.king ? 1.7 : 1));
      }
      if (!g.ambT || S.t - g.ambT > rnd(7, 15)) {
        g.ambT = S.t;
        if (dist < 16) Audio3.buf('scary_' + (1 + Math.floor(Math.random() * 11)), p, .35);
      }
    }
    this.ghosts = this.ghosts.filter(g => !g.dead);
    if (this._lure > 0) this._lure -= dt;

    // респавн мелких
    if (!this.king && this.ghosts.length < 3 && (!this._respT || S.t - this._respT > 9)) {
      this._respT = S.t;
      this._addGhost([rnd(10, 20), 1.4, rnd(-1.5, 1.5)], false);
    }

    // регенерация
    if (this.diff.regen > 0 && S.t - this.lastHurt > 6 && S.hp < S.max) S.hp = Math.min(S.max, S.hp + this.diff.regen * dt);
    if (S.hp < 32 && S.t - this.lastHeart > (S.hp < 16 ? .62 : .95)) { this.lastHeart = S.t; Audio3.heart(); }

    // тряска
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      cam.rotation.z = Math.sin(now * .05) * .012 * this.shake;
    } else cam.rotation.z = 0;

    // HUD
    const pct = clamp(S.hp / S.max, 0, 1);
    this.hud.hclip.style.clipPath = `inset(0 ${((1 - pct) * 100).toFixed(1)}% 0 0)`;
    this.hud.hnum.textContent = Math.max(0, Math.round(S.hp));
    this.hud.root.classList.toggle('low', pct < .32);
    this.hud.dmg.style.opacity = String(clamp(this._dmgFlash || 0, 0, .85));
    this._dmgFlash = Math.max(0, (this._dmgFlash || 0) - dt * 1.6);

    Audio3.orient(cam.position.x, cam.position.y, cam.position.z, fwd.x, fwd.y, fwd.z);
    this._renderGb(dt, false);
  },

  _renderGb(dt, frozen) {
    const c = this.hud.gbScreen; if (!c) return;
    const x = c.getContext('2d'), W = c.width, H = c.height;
    x.clearRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b2417'); g.addColorStop(1, '#05130c');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(91,229,132,.10)'; x.lineWidth = 1;
    for (let i = 0; i < H; i += 4) { x.beginPath(); x.moveTo(0, i + .5); x.lineTo(W, i + .5); x.stroke(); }
    const S = this.state; if (!S) return;
    const pad = W * .07;
    x.fillStyle = '#5BE584'; x.textBaseline = 'top';
    x.font = `700 ${Math.round(H * .15)}px ui-monospace, monospace`;
    const mm = Math.floor(S.t / 60), ss = Math.floor(S.t % 60);
    x.fillText(`${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, pad, pad * .7);
    x.font = `700 ${Math.round(H * .12)}px ui-monospace, monospace`;
    x.textAlign = 'right';
    x.fillText(`БУ ${S.captures}`, W - pad, pad * .8);
    x.textAlign = 'left';
    x.fillStyle = 'rgba(91,229,132,.72)';
    x.font = `600 ${Math.round(H * .105)}px ui-monospace, monospace`;
    const obj = (S.obj || '').toUpperCase().slice(0, 22);
    x.fillText(obj, pad, H * .38);
    x.fillStyle = 'rgba(91,229,132,.45)';
    x.font = `500 ${Math.round(H * .09)}px ui-monospace, monospace`;
    x.fillText(S.hasKey ? 'КЛЮЧ ✓' : 'КЛЮЧ —', pad, H * .55);
    x.fillText(this.flags.flash ? 'ФОНАРЬ ✓' : 'ФОНАРЬ —', W * .52, H * .55);

    // радар
    const rx = W * .5, ry = H * .82, rr = Math.min(W, H) * .16;
    x.strokeStyle = 'rgba(91,229,132,.35)'; x.beginPath(); x.arc(rx, ry, rr, 0, 7); x.stroke();
    x.beginPath(); x.arc(rx, ry, rr * .55, 0, 7); x.stroke();
    const sweep = (performance.now() * .0016) % (Math.PI * 2);
    const sg = x.createLinearGradient(rx, ry, rx + Math.cos(sweep) * rr, ry + Math.sin(sweep) * rr);
    sg.addColorStop(0, 'rgba(91,229,132,.55)'); sg.addColorStop(1, 'rgba(91,229,132,0)');
    x.strokeStyle = sg; x.lineWidth = 2; x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx + Math.cos(sweep) * rr, ry + Math.sin(sweep) * rr); x.stroke();
    if (this.cam) {
      const yaw = this.look.yaw;
      for (const gh of this.ghosts) {
        if (gh.captured || gh.dead) continue;
        const dx = gh.root.position.x - this.cam.position.x, dz = gh.root.position.z - this.cam.position.z;
        const lx = dx * Math.cos(-yaw) - dz * Math.sin(-yaw), lz = dx * Math.sin(-yaw) + dz * Math.cos(-yaw);
        const d = Math.hypot(lx, lz); if (d > 22) continue;
        const px = rx + (lx / 22) * rr, py = ry - (lz / 22) * rr;
        x.fillStyle = gh.king ? '#ff4a52' : '#5BE584';
        x.beginPath(); x.arc(px, py, gh.king ? 3.4 : 2.2, 0, 7); x.fill();
      }
      x.fillStyle = '#f0e7d5'; x.beginPath(); x.arc(rx, ry, 2.4, 0, 7); x.fill();
    }
    if (this._gbMsgT > 0) {
      if (!frozen) this._gbMsgT -= dt;
      const a = clamp(this._gbMsgT / .6, 0, 1);
      x.fillStyle = `rgba(5,19,12,${.85 * a})`; x.fillRect(0, H * .30, W, H * .22);
      x.fillStyle = `rgba(255,201,77,${a})`;
      x.font = `800 ${Math.round(H * .11)}px ui-monospace, monospace`;
      x.textAlign = 'center'; x.fillText((this._gbMsg || '').slice(0, 20), W * .5, H * .36); x.textAlign = 'left';
    }
    x.fillStyle = 'rgba(0,0,0,.18)';
    for (let i = 0; i < H; i += 3) x.fillRect(0, i, W, 1);
  },

  _damage(v) {
    const S = this.state;
    S.hp -= v; this.lastHurt = S.t; this._dmgFlash = .75; this.shake = .5;
    Audio3.hurt(); this._vibe([18, 30, 18]);
    if (S.hp <= 0) { S.hp = 0; this._lose(); }
  },

  // -------------------------------------------------------------- ПАУЗА / ФИНАЛ
  _togglePause() { if (this.over) return; this._pause(!this.paused); },
  _pause(on) {
    this.paused = on;
    if (on) { this._vacSet(false); try { document.exitPointerLock?.(); } catch (e) {} }
    const m = this.hud.modal;
    if (!on) { m.classList.remove('on'); return; }
    this.hud.mcard.innerHTML = `
      <h2>Пауза</h2>
      <p class="g1-sub">Особняк ждёт. Время остановлено.</p>
      <div class="g1-stats"><span>Время<b>${this._fmt(this.state.t)}</b></span><span>Поймано<b>${this.state.captures}</b></span><span>Здоровье<b>${Math.round(this.state.hp)}</b></span></div>
      <div class="g1-mbtns">
        <button class="g1-mb primary" id="g1-resume">Продолжить</button>
        <button class="g1-mb" id="g1-restart">Заново</button>
        <button class="g1-mb ghost" id="g1-exit">В меню</button>
      </div>`;
    m.classList.add('on');
    this.hud.mcard.querySelector('#g1-resume').onclick = () => this._pause(false);
    this.hud.mcard.querySelector('#g1-restart').onclick = () => this._restart();
    this.hud.mcard.querySelector('#g1-exit').onclick = () => this._exit();
  },
  _fmt(t) { return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0'); },
  _win() {
    if (this.over) return; this.over = true;
    this._vacSet(false); Audio3.stopMusic(); Audio3.buf('win', null, 1); Audio3.buf('boss_defeated', null, .9);
    try { document.exitPointerLock?.(); } catch (e) {}
    this._vibe([40, 60, 40, 60, 120]);
    this.hud.mcard.innerHTML = `
      <div class="g1-seal win">ОСОБНЯК ОЧИЩЕН</div>
      <h2>Король БУ пойман</h2>
      <p class="g1-sub">Свет вернулся в залы. Воланд доволен… пока.</p>
      <div class="g1-stats"><span>Время<b>${this._fmt(this.state.t)}</b></span><span>Поймано БУ<b>${this.state.captures}</b></span><span>Сложность<b>${this.diff.label}</b></span></div>
      <div class="g1-mbtns"><button class="g1-mb primary" id="g1-again">Ещё раз</button><button class="g1-mb ghost" id="g1-exit">В меню</button></div>`;
    this.hud.modal.classList.add('on');
    this.hud.mcard.querySelector('#g1-again').onclick = () => this._restart();
    this.hud.mcard.querySelector('#g1-exit').onclick = () => this._exit();
  },
  _lose() {
    if (this.over) return; this.over = true;
    this._vacSet(false); Audio3.stopMusic(); Audio3.buf('lose', null, 1);
    try { document.exitPointerLock?.(); } catch (e) {}
    this._vibe([120, 80, 200]);
    this.hud.mcard.innerHTML = `
      <div class="g1-seal lose">ТЬМА ПОБЕДИЛА</div>
      <h2>Ты растворился в особняке</h2>
      <p class="g1-sub">Призраки забрали последнее. Попробуй снова — фонарь и дистанция спасают.</p>
      <div class="g1-stats"><span>Время<b>${this._fmt(this.state.t)}</b></span><span>Поймано БУ<b>${this.state.captures}</b></span><span>Ключ<b>${this.state.hasKey ? 'да' : 'нет'}</b></span></div>
      <div class="g1-mbtns"><button class="g1-mb primary" id="g1-again">Заново</button><button class="g1-mb ghost" id="g1-exit">В меню</button></div>`;
    this.hud.modal.classList.add('on');
    this.hud.mcard.querySelector('#g1-again').onclick = () => this._restart();
    this.hud.mcard.querySelector('#g1-exit').onclick = () => this._exit();
  },

  _restart() {
    const B = this.B;
    this.hud.modal.classList.remove('on');
    this.over = false; this.paused = false;
    Audio3.stopAll(); Audio3.ambient();
    for (const g of this.ghosts) { try { g.root.dispose(); } catch (e) {} }
    this.ghosts = []; this.king = null;
    this._spawnGhosts();
    for (const d of this.doors) { d.open = false; d.target = 0; d.ang = 0; d.hinge.rotation.y = d.rotY; d.panel.checkCollisions = true; if (d.id === 'd3') d.locked = true; }
    if (this.keyTaken) {
      this.keyTaken = false; this.keyRoot.setEnabled(true); this._keyLight.intensity = .8;
      this.keyRoot.getChildMeshes().forEach(m => { m.metadata = { interact: 'key', label: 'Взять ключ', root: this.keyRoot }; this.interact.push(m); });
    }
    this.state = { hp: 100, max: 100, hasKey: false, captures: 0, t: 0, obj: 'Найди ключ', objSub: 'Верхняя площадка лестницы', floor: 'wood' };
    this.cam.position.set(0, 1.7, 4.2); this.cam.cameraDirection.setAll(0);
    this.look.yaw = Math.PI; this.look.pitch = 0;
    this.flags.flash = false; this.hud.bFlash.classList.remove('on');
    this._flash.intensity = 0; this.shake = 0; this._dmgFlash = 0; this.lastStep = 0; this.lastHurt = 0;
    this._objective('Найди ключ', 'Верхняя площадка лестницы');
    this._last = performance.now();
    this._toast('Заново');
  },

  async _exit() {
    const mp = import('./menu.js').catch(e => { L('exit', 'menu.js не загружен', ["import('./menu.js')"], e, 'error'); if (window.WError?.blockLoad) WError.blockLoad('menu.js', e); return null; });
    await this.leave();
    const mod = await mp;
    if (mod?.Menu) await mod.Menu.start('title');
  },

  async leave() {
    this.running = false; this.over = true;
    Audio3.stopAll();
    try { document.exitPointerLock?.(); } catch (e) {}
    clearInterval(this._hintTimer);
    if (this._loopObs && this.scene) this.scene.onBeforeRenderObservable.remove(this._loopObs);
    if (this._onResize) { removeEventListener('resize', this._onResize); removeEventListener('orientationchange', this._onResize); }
    if (this._kd) removeEventListener('keydown', this._kd);
    if (this._ku) removeEventListener('keyup', this._ku);
    if (this._mm) removeEventListener('mousemove', this._mm);
    if (this._mu) removeEventListener('mouseup', this._mu);
    if (this._vis) document.removeEventListener('visibilitychange', this._vis);
    this._bound = false;
    try { this._pipe?.dispose(); } catch (e) {}
    try { this._glow?.dispose(); } catch (e) {}
    try { this._shadow?.dispose(); } catch (e) {}
    try { this._dust?.dispose(); this._vac?.dispose(); } catch (e) {}
    try { this.scene?.dispose(); } catch (e) {}
    try { this.engine?.stopRenderLoop(); this.engine?.dispose(); } catch (e) {}
    this.engine = null; this.scene = null; this.cam = null; this.hud = null;
    this.mats = {}; this.meshes = []; this.interact = []; this.doors = []; this.ghosts = [];
    if (this.box) this.box.innerHTML = '';
    L('leave', 'игра выгружена', ['Game1.leave()']);
  },

  // -------------------------------------------------------------- СТИЛИ
  _css() { return `
.g1-root{position:absolute;inset:0;background:#05040a;overflow:hidden;
  --blood:#c81f2e;--blood2:#ff4a52;--gold:#d9a441;--gold2:#f4d488;--ecto:#5BE584;
  --spec:#5aa8ff;--violet:#8a5cf0;--bone:#f0e7d5;--ash:#a2937c;--void:#07060c;
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,sans-serif;color:var(--bone);}
#g1-cv{position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none;}
#g1-ui{position:absolute;inset:0;pointer-events:none;}
#g1-ui button{pointer-events:auto;font-family:inherit;}

/* ---------- загрузчик ---------- */
.g1-load{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;
  pointer-events:auto;background:radial-gradient(ellipse at 50% 45%,rgba(20,10,32,.55),rgba(5,4,10,.92) 72%);
  transition:opacity .6s ease;}
.g1-load.gone{opacity:0;pointer-events:none;}
.g1-load__grain{position:absolute;inset:0;opacity:.14;mix-blend-mode:overlay;
  background-image:repeating-conic-gradient(rgba(255,255,255,.07) 0% 25%,rgba(0,0,0,.07) 0% 50%);background-size:3px 3px;}
.g1-load__box{position:relative;width:min(92vw,560px);padding:26px 26px 22px;border-radius:20px;text-align:center;
  background:linear-gradient(160deg,rgba(30,20,44,.86),rgba(12,9,18,.92));
  border:1px solid rgba(217,164,65,.34);
  box-shadow:0 30px 80px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.08);}
.g1-load__title{font-size:clamp(20px,4.4vw,32px);font-weight:900;letter-spacing:.06em;
  background:linear-gradient(96deg,var(--bone),var(--gold2) 42%,var(--blood2));
  -webkit-background-clip:text;background-clip:text;color:transparent;}
.g1-load__sub{font-size:10.5px;letter-spacing:.22em;text-transform:uppercase;color:var(--ash);margin-top:6px;}
.g1-load__stage{margin-top:18px;font-size:12.5px;font-weight:700;color:var(--gold2);min-height:18px;}
.g1-load__bar{margin-top:10px;height:8px;border-radius:8px;background:rgba(255,255,255,.07);overflow:hidden;
  border:1px solid rgba(255,255,255,.08);}
.g1-load__bar i{display:block;height:100%;width:0%;border-radius:8px;
  background:linear-gradient(90deg,var(--blood),var(--gold) 60%,var(--ecto));transition:width .18s ease;
  box-shadow:0 0 16px rgba(217,164,65,.5);}
.g1-load__meta{display:flex;justify-content:space-between;margin-top:9px;font-size:11px;color:var(--ash);
  font-variant-numeric:tabular-nums;}
.g1-load__hint{margin-top:16px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);
  font-size:11.5px;color:rgba(240,231,213,.62);line-height:1.5;min-height:34px;}

/* ---------- HUD ---------- */
.g1-hud{position:absolute;inset:0;pointer-events:none;--ix:16px;--iy:14px;--btn:64px;--joy:130px;--gbw:240px;--gbout:50px;--gbouty:50px;--hbw:200px;}
.g1-vig{position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse at 50% 50%,transparent 46%,rgba(4,2,8,.62) 100%);}
.g1-dmg{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .12s linear;
  background:radial-gradient(ellipse at 50% 50%,transparent 34%,rgba(200,31,46,.72) 100%);}
.g1-hud.low .g1-vig{background:radial-gradient(ellipse at 50% 50%,transparent 30%,rgba(120,10,20,.72) 100%);
  animation:g1-pulse 1.1s ease-in-out infinite;}
@keyframes g1-pulse{0%,100%{opacity:.75}50%{opacity:1}}

.g1-top{position:absolute;left:var(--ix);right:var(--ix);top:calc(var(--iy) + env(safe-area-inset-top));
  display:flex;align-items:center;gap:10px;}
.g1-icon{width:38px;height:38px;flex:0 0 auto;border-radius:11px;cursor:pointer;font-size:14px;font-weight:800;
  background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.36);color:var(--gold2);
  backdrop-filter:blur(8px);transition:.16s;}
.g1-icon:hover{border-color:var(--gold);filter:brightness(1.2);}
.g1-icon:active{transform:scale(.92);}
.g1-mute{color:var(--ecto);border-color:rgba(91,229,132,.45);}
.g1-mute.off{color:var(--blood2);border-color:rgba(255,74,82,.5);}
.g1-obj{flex:1;min-width:0;text-align:center;line-height:1.25;}
.g1-obj b{display:block;font-size:clamp(12px,2.4vmin,16px);font-weight:800;color:var(--bone);
  text-shadow:0 2px 10px rgba(0,0,0,.9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.g1-obj span{display:block;font-size:clamp(9px,1.7vmin,11.5px);color:var(--ash);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}

.g1-health{position:absolute;left:var(--ix);bottom:calc(var(--iy) + env(safe-area-inset-bottom));
  width:var(--hbw);aspect-ratio:3.4/1;pointer-events:none;
  filter:drop-shadow(0 6px 18px rgba(0,0,0,.75));}
.g1-health__bg,.g1-health__fg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;}
.g1-health__clip{position:absolute;inset:0;clip-path:inset(0 0% 0 0);transition:clip-path .22s cubic-bezier(.22,.9,.24,1);}
.g1-health__clip.noimg{background:linear-gradient(90deg,var(--blood),var(--blood2));border-radius:8px;
  border:2px solid rgba(255,200,180,.5);}
.g1-health::before{content:'';position:absolute;inset:0;border-radius:10px;
  background:linear-gradient(160deg,rgba(40,16,24,.55),rgba(12,6,10,.6));
  border:1px solid rgba(217,164,65,.3);}
.g1-health__num{position:absolute;right:6px;bottom:-2px;font-size:clamp(11px,2vmin,15px);font-weight:900;
  color:var(--bone);text-shadow:0 2px 8px #000;font-variant-numeric:tabular-nums;}
.g1-hud.low .g1-health__num{color:var(--blood2);}

.g1-gb{position:absolute;right:calc(-1 * var(--gbout));bottom:calc(-1 * var(--gbouty));
  width:var(--gbw);aspect-ratio:420/620;pointer-events:none;transform:rotate(-7deg);
  filter:drop-shadow(-10px -6px 26px rgba(0,0,0,.8));}
.g1-gb__img,.g1-gb__fb{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;}
.g1-gb__fb{display:none;}
.g1-gb__screen{position:absolute;display:block;border-radius:4px;
  box-shadow:0 0 18px rgba(91,229,132,.4),inset 0 0 12px rgba(0,0,0,.6);}
.g1-gb__glow{position:absolute;left:18%;top:22%;width:62%;height:38%;pointer-events:none;
  background:radial-gradient(ellipse at 50% 50%,rgba(91,229,132,.22),transparent 70%);filter:blur(10px);}

.g1-cross{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:56px;height:56px;pointer-events:none;}
.g1-cross__dot{position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;
  background:var(--bone);box-shadow:0 0 6px rgba(0,0,0,.9);transition:.2s;}
.g1-cross__ring{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;
  border:2px solid rgba(240,231,213,.34);opacity:0;transform:scale(.55);transition:.24s cubic-bezier(.22,.9,.24,1);}
.g1-cross.hot .g1-cross__ring{opacity:1;transform:scale(1);border-color:var(--ecto);
  box-shadow:0 0 14px rgba(91,229,132,.6),inset 0 0 8px rgba(91,229,132,.3);animation:g1-ring 1.5s ease-in-out infinite;}
.g1-cross.hot .g1-cross__dot{background:var(--ecto);width:7px;height:7px;margin:-3.5px 0 0 -3.5px;
  box-shadow:0 0 10px rgba(91,229,132,.9);}
@keyframes g1-ring{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
.g1-cross__lbl{position:absolute;left:50%;top:calc(50% + 26px);transform:translateX(-50%);
  font-size:11.5px;font-weight:700;color:var(--ecto);white-space:nowrap;text-shadow:0 2px 8px #000;opacity:0;transition:.2s;}
.g1-cross.hot .g1-cross__lbl{opacity:1;}

/* ---------- сенсорное управление ---------- */
.g1-touch{display:none;}
.g1-hud.is-mobile .g1-touch{display:block;}
.g1-look{position:absolute;right:0;top:0;width:62%;height:100%;pointer-events:auto;touch-action:none;}
.g1-joy{position:absolute;left:var(--ix);bottom:calc(var(--iy) + var(--hbw) * .34 + 14px);
  width:var(--joy);height:var(--joy);pointer-events:auto;touch-action:none;}
.g1-joy__base{position:absolute;inset:0;border-radius:50%;
  background:radial-gradient(circle at 50% 45%,rgba(240,231,213,.10),rgba(10,7,16,.42) 70%);
  border:2px solid rgba(217,164,65,.34);box-shadow:inset 0 0 22px rgba(0,0,0,.6);transition:.2s;}
.g1-joy.on .g1-joy__base{border-color:var(--ecto);box-shadow:inset 0 0 22px rgba(0,0,0,.6),0 0 20px rgba(91,229,132,.3);}
.g1-joy__knob{position:absolute;left:50%;top:50%;width:42%;height:42%;border-radius:50%;
  transform:translate(-50%,-50%);
  background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.5),rgba(217,164,65,.32) 60%,rgba(20,14,26,.7));
  border:1.5px solid rgba(240,231,213,.6);box-shadow:0 4px 14px rgba(0,0,0,.6);}
.g1-btn{position:absolute;width:var(--btn);height:var(--btn);border-radius:50%;cursor:pointer;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
  background:radial-gradient(circle at 42% 34%,rgba(255,255,255,.14),rgba(14,10,22,.5) 72%);
  border:2px solid rgba(240,231,213,.3);color:var(--bone);backdrop-filter:blur(8px);
  transition:transform .14s,border-color .2s,box-shadow .2s,opacity .25s;touch-action:none;}
.g1-btn span{font-size:calc(var(--btn) * .34);line-height:1;}
.g1-btn i{font-style:normal;font-size:calc(var(--btn) * .15);font-weight:800;letter-spacing:.06em;color:var(--ash);}
.g1-btn.down{transform:scale(.9);}
.g1-btn--flash{left:var(--ix);top:calc(var(--iy) + 52px);}
.g1-btn--flash.on{border-color:var(--gold);box-shadow:0 0 22px rgba(217,164,65,.6);color:var(--gold2);}
.g1-btn--vac{right:var(--ix);bottom:calc(var(--iy) + var(--gbw) * .52 + 16px);}
.g1-btn--vac.on{border-color:var(--ecto);box-shadow:0 0 26px rgba(91,229,132,.65);color:var(--ecto);
  animation:g1-vac .5s linear infinite;}
@keyframes g1-vac{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
.g1-btn--act{right:var(--ix);bottom:calc(var(--iy) + var(--gbw) * .52 + var(--btn) + 30px);opacity:.22;}
.g1-btn--act.ready{opacity:1;border-color:var(--ecto);box-shadow:0 0 22px rgba(91,229,132,.5);color:var(--ecto);}

.g1-toast{position:absolute;left:50%;top:calc(var(--iy) + 56px);transform:translate(-50%,-8px);
  padding:8px 16px;border-radius:999px;font-size:12px;font-weight:700;opacity:0;transition:.26s;
  background:rgba(12,9,18,.86);border:1px solid rgba(217,164,65,.5);color:var(--gold2);
  backdrop-filter:blur(8px);max-width:80vw;text-align:center;}
.g1-toast.on{opacity:1;transform:translate(-50%,0);}

/* ---------- модалка ---------- */
.g1-modal{position:absolute;inset:0;z-index:60;display:none;align-items:center;justify-content:center;padding:20px;
  background:rgba(4,3,9,.82);backdrop-filter:blur(9px);pointer-events:auto;}
.g1-modal.on{display:flex;}
.g1-modal__card{width:min(94vw,440px);max-height:88vh;overflow-y:auto;padding:24px;border-radius:20px;text-align:center;
  background:linear-gradient(160deg,rgba(34,22,48,.96),rgba(13,10,20,.98));
  border:1px solid rgba(217,164,65,.4);box-shadow:0 30px 80px rgba(0,0,0,.75);
  scrollbar-width:thin;scrollbar-color:var(--gold) rgba(255,255,255,.06);}
.g1-modal__card::-webkit-scrollbar{width:8px}
.g1-modal__card::-webkit-scrollbar-track{background:rgba(255,255,255,.05);border-radius:8px}
.g1-modal__card::-webkit-scrollbar-thumb{background:linear-gradient(180deg,var(--gold),var(--blood));border-radius:8px}
.g1-modal__card h2{font-size:22px;font-weight:900;margin-bottom:8px;}
.g1-sub{font-size:12.5px;color:var(--ash);line-height:1.55;margin-bottom:16px;}
.g1-seal{display:inline-block;margin-bottom:12px;padding:6px 14px;border-radius:8px;font-size:11px;font-weight:900;
  letter-spacing:.18em;transform:rotate(-3deg);}
.g1-seal.win{border:2px solid var(--ecto);color:var(--ecto);background:rgba(91,229,132,.1);}
.g1-seal.lose{border:2px solid var(--blood2);color:var(--blood2);background:rgba(200,31,46,.12);}
.g1-stats{display:flex;gap:8px;justify-content:center;margin-bottom:18px;flex-wrap:wrap;}
.g1-stats span{flex:1;min-width:88px;padding:9px 6px;border-radius:11px;background:rgba(255,255,255,.05);
  border:1px solid rgba(255,255,255,.09);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--ash);}
.g1-stats b{display:block;margin-top:4px;font-size:16px;color:var(--bone);letter-spacing:0;text-transform:none;
  font-variant-numeric:tabular-nums;}
.g1-mbtns{display:flex;flex-direction:column;gap:8px;}
.g1-mb{height:46px;border-radius:12px;cursor:pointer;font-size:14px;font-weight:800;color:var(--bone);
  background:linear-gradient(160deg,rgba(255,255,255,.1),rgba(255,255,255,.03));
  border:1px solid rgba(240,231,213,.28);transition:.16s;}
.g1-mb:hover{filter:brightness(1.2);border-color:var(--gold);}
.g1-mb:active{transform:scale(.97);}
.g1-mb.primary{background:linear-gradient(160deg,var(--blood2),var(--blood) 55%,#7a0f18);border-color:rgba(255,150,150,.6);}
.g1-mb.ghost{background:transparent;color:var(--ash);}

@media (max-width:560px){
  .g1-obj span{display:none;}
  .g1-btn--act i{display:none;}
}
@media (prefers-reduced-motion:reduce){
  .g1-cross.hot .g1-cross__ring,.g1-btn--vac.on,.g1-hud.low .g1-vig{animation:none;}
}
`; }
};

window.Game1 = Game1;
export default Game1;
