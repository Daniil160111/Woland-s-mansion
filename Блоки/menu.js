// Блоки/menu.js · v24 «Compact Chalk + AutoFit»
// ============================================================================
// Меню: ГЛАВНОЕ / ИГРАТЬ / НАСТРОЙКИ. Шрифт: атлас Шрифт.jpg (авто-разбирение).
// Футер + версия: системный шрифт телефона. Фон: слайдшоу Фон1..20 (рандом,
// 1.5–2.5 c, без повторов ≥10 c), зерно/фликер/скан/виньетка.
// Музыка: одна, цикл, затухание 2 c. Авто-подгон масштаба: ничего не налезает.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const LOGO = './Текстуры/Меню/Название.png';
const FONT_URL = './Текстуры/Меню/Шрифт.jpg';
const BG_COUNT = 20;
const bgUrl = i => './Текстуры/Меню/Фон' + (i + 1) + '.jpg';

const T_FADE = 550;
const SLIDE_MIN = 1500;
const SLIDE_MAX = 2500;
const NO_REPEAT = 6;

const DIFFS = [
  { id: 'easy',     label: 'ЛЁГКИЙ' },
  { id: 'normal',   label: 'НОРМАЛЬНЫЙ' },
  { id: 'hard',     label: 'СЛОЖНЫЙ' },
  { id: 'veryhard', label: 'ОЧЕНЬ СЛОЖНЫЙ' },
  { id: 'secret',   label: '???', secret: true }
];
const SHADOWS_RU = { off: 'ВЫКЛ', simple: 'МИНИМУМ', low: 'НИЗКИЕ', medium: 'СРЕДНИЕ', high: 'ВЫСОКИЕ', ultra: 'УЛЬТРА' };
const DIST_RU = { close: 'БЛИЗКО', near: 'СРЕДНЕ', far: 'ДАЛЕКО', no_simplification: 'МАКСИМУМ' };
const SET_ROWS = [
  { key: 'masterVolume',  label: 'Громкость музыки',   type: 'range', min: 0, max: 150, step: 5, fmt: v => v + '%' },
  { key: 'effectsVolume', label: 'Громкость эффектов', type: 'range', min: 0, max: 150, step: 5, fmt: v => v + '%' },
  { key: 'brightness',    label: 'Яркость',            type: 'range', min: 25, max: 150, step: 5, fmt: v => v + '%' },
  { key: 'minBrightness', label: 'Мин. яркость',       type: 'range', min: 5, max: 25, step: 1, fmt: v => v + '%' },
  { key: 'shadows',       label: 'Тени',               type: 'cycle', opts: ['off', 'simple', 'low', 'medium', 'high', 'ultra'], fmt: v => SHADOWS_RU[v] || v },
  { key: 'drawDistance',  label: 'Дистанция',          type: 'cycle', opts: ['close', 'near', 'far', 'no_simplification'], fmt: v => DIST_RU[v] || v }
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ih = () => window.innerHeight || 720;
/* ★ размеры: главные кнопки −15%, остальные крупнее прежнего ★ */
const SZ = {
  main:  () => clamp(Math.round(ih() * 0.098), 26, 39),
  accent:() => clamp(Math.round(ih() * 0.115), 30, 46),
  back:  () => ih() < 520 ? 18 : 21,
  diff:  () => ih() < 520 ? 17 : 22,
  title: () => ih() < 520 ? 18 : 24,
  lab:   () => ih() < 520 ? 15 : 18,
  val:   () => ih() < 520 ? 16 : 19
};
const L = (a, m, c, e, lv) => {
  try {
    if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)('menu', a, m, c, e);
  } catch (x) {}
};

/* ============================================================================
   ★ МЕЛОВОЙ ШРИФТ из атласа
============================================================================ */
const CHALK = {
  ready: false, img: null, map: new Map(), cache: new Map(), medH: 40, brightBg: false,
  ROWS: ['АБВГДЕЁЖЗИЙК', 'ЛМНОПРСТУФХЦ', 'ЧШЩЪЫЬЭЮЯ', '0123456789', '.!?:;-_()"\u2019/+=*%№'],
  norm(s) {
    return String(s).toUpperCase()
      .replace(/,/g, '.').replace(/[–—]/g, '-').replace(/[«»]/g, '"').replace(/\u2018/g, '\u2019');
  },
  async init() {
    if (this.ready) return true;
    const url = (window.GameAssets && window.GameAssets.menu_font) || FONT_URL;
    const img = new Image();
    try { await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; }); }
    catch (e) { L('chalk-fail', 'атлас шрифта не загружен', [], e, 'warn'); return false; }
    const w = img.naturalWidth, h = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, w, h).data;
    const lumAt = (x, y) => { const i = (y * w + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 3; };
    const corner = (lumAt(2, 2) + lumAt(w - 3, 2) + lumAt(2, h - 3) + lumAt(w - 3, h - 3)) / 4;
    this.brightBg = corner > 128;
    const ink = (x, y) => { const l = lumAt(x, y); return this.brightBg ? l < 150 : l > 110; };

    const rowInk = new Array(h).fill(0);
    for (let y = 0; y < h; y++) { let c = 0; for (let x = 0; x < w; x += 2) if (ink(x, y)) c++; rowInk[y] = c; }
    const bands = []; let s = -1;
    for (let y = 0; y < h; y++) {
      const on = rowInk[y] > Math.max(2, w * 0.004);
      if (on && s < 0) s = y;
      if (!on && s >= 0) { bands.push([s, y]); s = -1; }
    }
    if (s >= 0) bands.push([s, h]);
    const merged = [];
    for (const b of bands) { if (merged.length && b[0] - merged[merged.length - 1][1] < 10) merged[merged.length - 1][1] = b[1]; else merged.push(b.slice()); }
    while (merged.length > 5) {
      let gi = 1, gd = 1e9;
      for (let i = 1; i < merged.length; i++) { const g = merged[i][0] - merged[i - 1][1]; if (g < gd) { gd = g; gi = i; } }
      merged[gi - 1][1] = merged[gi][1]; merged.splice(gi, 1);
    }

    const gapMerge = Math.max(6, Math.round(w * 0.012));
    merged.forEach((band, ri) => {
      const chars = this.ROWS[ri] || '';
      const colInk = new Array(w).fill(0);
      for (let x = 0; x < w; x++) { let c = 0; for (let y = band[0]; y < band[1]; y += 2) if (ink(x, y)) c++; colInk[x] = c; }
      let boxes = []; let bs = -1;
      for (let x = 0; x < w; x++) {
        const on = colInk[x] > 0;
        if (on && bs < 0) bs = x;
        if (!on && bs >= 0) { boxes.push([bs, x]); bs = -1; }
      }
      if (bs >= 0) boxes.push([bs, w]);
      boxes = boxes.filter(b => b[1] - b[0] > 3);
      const mg = [];
      for (const b of boxes) { if (mg.length && b[0] - mg[mg.length - 1][1] < gapMerge) mg[mg.length - 1][1] = b[1]; else mg.push(b.slice()); }
      while (mg.length > chars.length) {
        let gi = 1, gd = 1e9;
        for (let i = 1; i < mg.length; i++) { const g = mg[i][0] - mg[i - 1][1]; if (g < gd) { gd = g; gi = i; } }
        mg[gi - 1][1] = mg[gi][1]; mg.splice(gi, 1);
      }
      for (let i = 0; i < Math.min(mg.length, chars.length); i++) {
        this.map.set(chars[i], { x: mg[i][0], y: band[0], w: mg[i][1] - mg[i][0], h: band[1] - band[0] });
      }
    });
    const A = this.map.get('А'); this.medH = A ? A.h : 40;
    this.img = img; this.ready = this.map.size > 10;
    L('chalk-ready', 'атлас разбит: символов ' + this.map.size, ['CHALK.init()']);
    return this.ready;
  },
  charCanvas(ch, color) {
    const key = ch + '|' + color;
    if (this.cache.has(key)) return this.cache.get(key);
    const r = this.map.get(ch); if (!r) return null;
    const c = document.createElement('canvas'); c.width = Math.max(2, r.w); c.height = Math.max(2, r.h);
    const cx = c.getContext('2d');
    cx.drawImage(this.img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    const id = cx.getImageData(0, 0, r.w, r.h); const p = id.data;
    for (let i = 0; i < p.length; i += 4) {
      const l = (p[i] + p[i + 1] + p[i + 2]) / 3;
      const a = this.brightBg ? 255 - l : l;
      p[i] = p[i + 1] = p[i + 2] = 255;
      p[i + 3] = clamp(a * 1.7, 0, 255);
    }
    cx.putImageData(id, 0, 0);
    cx.globalCompositeOperation = 'source-in';
    cx.fillStyle = color; cx.fillRect(0, 0, r.w, r.h);
    this.cache.set(key, c); return c;
  },
  canvas(str, opt = {}) {
    if (!this.ready) return null;
    const size = opt.size || 24, color = opt.color || '#e8e8e8', tracking = opt.tracking != null ? opt.tracking : 0.14;
    str = this.norm(str);
    const scale = size / this.medH, sp = size * tracking;
    const chars = [...str];
    const widths = chars.map(ch => ch === ' ' ? size * 0.5 : (this.map.get(ch) ? this.map.get(ch).w * scale : 0));
    const total = widths.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1);
    const pad = size * 0.4;
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.ceil(total + pad * 2)); cv.height = Math.ceil(size * 1.45);
    const cx = cv.getContext('2d');
    const hsh = t => { let x = 0; for (const c of t) x = (x * 31 + c.charCodeAt(0)) | 0; return x; };
    let x = pad;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === ' ') { x += widths[i] + sp; continue; }
      const cc = this.charCanvas(ch, color);
      if (!cc) { x += widths[i] + sp; continue; }
      const ww = cc.width * scale, hh = cc.height * scale;
      const seed = hsh(ch + ':' + i);
      const jy = (((seed & 7) - 3.5) * size * 0.012), jr = ((((seed >> 3) & 7) - 3.5) * 0.012);
      cx.save();
      cx.translate(x + ww / 2, cv.height / 2 + jy);
      cx.rotate(jr);
      if (opt.glow) { cx.shadowColor = opt.glowColor || 'rgba(255,255,255,.5)'; cx.shadowBlur = opt.glow; }
      cx.drawImage(cc, -ww / 2, -hh / 2, ww, hh);
      cx.restore();
      x += ww + sp;
    }
    cv.classList.add('wm-chalk');
    cv.style.height = size + 'px'; cv.style.width = 'auto';
    return cv;
  }
};
function setChalk(el, str, opt) {
  el.textContent = ''; el.setAttribute('aria-label', str);
  el.classList.remove('wm-fallback');
  const cv = CHALK.canvas(str, opt);
  if (cv) el.appendChild(cv); else { el.textContent = str; el.classList.add('wm-fallback'); }
  return el;
}
function chalkArrow(dir, size = 15, color = '#cfcfcf') {
  const c = document.createElement('canvas');
  c.width = Math.ceil(size * 1.5); c.height = Math.ceil(size * 1.2);
  const x = c.getContext('2d');
  x.strokeStyle = color; x.lineWidth = Math.max(1.8, size * 0.18); x.lineCap = 'round'; x.lineJoin = 'round';
  x.translate(c.width / 2, c.height / 2); x.scale(dir > 0 ? 1 : -1, 1);
  x.beginPath();
  x.moveTo(-size * 0.3, -size * 0.44);
  x.lineTo(size * 0.32, -size * 0.02);
  x.lineTo(-size * 0.28, size * 0.44);
  x.stroke();
  c.classList.add('wm-chalk'); c.style.height = size + 'px'; c.style.width = 'auto';
  return c;
}

/* ================= рисованные текстуры скроллбара / зерно ================= */
function roughLineURL() {
  const c = document.createElement('canvas'); c.width = 12; c.height = 240;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2.6; x.lineCap = 'round';
  let px = 6;
  for (let y = 4; y < 232; y += 8) {
    const nx = 6 + Math.sin(y * 0.33) * 1.1 + (Math.random() * 1.6 - 0.8);
    x.beginPath(); x.moveTo(px, y); x.lineTo(nx, y + 8); x.stroke(); px = nx;
  }
  return c.toDataURL();
}
function roughThumbURL() {
  const c = document.createElement('canvas'); c.width = 24; c.height = 96;
  const x = c.getContext('2d');
  const j = () => (Math.random() * 2.2 - 1.1);
  x.fillStyle = 'rgba(255,255,255,.24)';
  x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2.8; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(4 + j(), 5 + j()); x.lineTo(20 + j(), 4 + j()); x.lineTo(19 + j(), 91 + j()); x.lineTo(5 + j(), 92 + j());
  x.closePath(); x.fill(); x.stroke();
  x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 1.5;
  for (let y = 14; y < 88; y += 9) { x.beginPath(); x.moveTo(7 + j(), y + j()); x.lineTo(17 + j(), y + 2 + j()); x.stroke(); }
  return c.toDataURL();
}
function noiseURL() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  const id = x.createImageData(128, 128); const p = id.data;
  for (let i = 0; i < p.length; i += 4) {
    const v = 110 + Math.random() * 145;
    p[i] = p[i + 1] = p[i + 2] = v;
    p[i + 3] = Math.random() < 0.55 ? 0 : 26 + Math.random() * 30;
  }
  x.putImageData(id, 0, 0);
  return c.toDataURL();
}

/* ================= МУЗЫКА: одна, цикл, затухание 2 c ================= */
const MM = { running: false, src: null, gain: null, buf: null };
const MM_FADE = 2.0;
function _mmVol() {
  try {
    const S = Settings.current || {};
    const mv = typeof S.masterVolume === 'number' ? S.masterVolume : 100;
    const lin = mv <= 100 ? mv / 100 : Math.pow(10, 0.12 * (mv - 100) / 20);
    const base = (Settings.bases && typeof Settings.bases.music === 'number') ? Settings.bases.music : 0.85;
    return Math.max(0.0001, base * lin);
  } catch (e) { return 0.8; }
}
async function startMenuMusic() {
  const eng = window.SoundsEngine; if (!eng || MM.running) return;
  try { if (eng.init && !eng.ctx) await eng.init(); if (eng.ctx && eng.ctx.state === 'suspended') await eng.ctx.resume(); } catch (e) {}
  if (!eng.ctx) return;
  let buf = (eng.loadedBuffers && eng.loadedBuffers['menu_theme']) || null;
  if (!buf) {
    try {
      const r = await fetch('./Звуки/Меню/Меню.mp3', { cache: 'default' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      buf = await eng.ctx.decodeAudioData(await r.arrayBuffer());
      eng.loadedBuffers = eng.loadedBuffers || {}; eng.loadedBuffers['menu_theme'] = buf;
    } catch (e) { L('menu-music-fail', 'Меню.mp3 не получена', [], e, 'warn'); return; }
  }
  MM.buf = buf; MM.running = true;
  const playOnce = () => {
    if (!MM.running || !eng.ctx) return;
    try {
      const ctx = eng.ctx, t0 = ctx.currentTime, dur = buf.duration;
      const src = ctx.createBufferSource(); src.buffer = buf;
      const g = ctx.createGain();
      const vol = _mmVol();
      const fadeIn = Math.min(0.4, dur * 0.2);
      const fadeAt = Math.max(fadeIn, dur - MM_FADE);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + fadeIn);
      g.gain.setValueAtTime(vol, t0 + fadeAt);
      g.gain.linearRampToValueAtTime(0.0001, t0 + dur - 0.02);
      const out = eng.masterMusic || eng.masterOut || ctx.destination;
      src.connect(g); g.connect(out);
      src.onended = () => { try { g.disconnect(); } catch (e) {} if (MM.running) playOnce(); };
      src.start(t0);
      MM.src = src; MM.gain = g;
    } catch (e) { L('menu-music-fail', 'круг не запущен', [], e, 'warn'); }
  };
  playOnce();
}
function stopMenuMusic(fade = 1.0) {
  if (!MM.running) return;
  MM.running = false;
  const eng = window.SoundsEngine;
  try {
    if (MM.gain && eng && eng.ctx) {
      const t = eng.ctx.currentTime;
      MM.gain.gain.cancelScheduledValues(t);
      MM.gain.gain.setValueAtTime(Math.max(0.0001, MM.gain.gain.value), t);
      MM.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    }
    const s = MM.src;
    if (s) setTimeout(() => { try { s.stop(); } catch (e) {} }, fade * 1000 + 80);
  } catch (e) {}
  MM.src = null; MM.gain = null;
}
function sfx(id) {
  const eng = window.SoundsEngine; if (!eng) return;
  try {
    const S = Settings.current || {};
    const ev = typeof S.effectsVolume === 'number' ? S.effectsVolume : 115;
    const lin = ev <= 100 ? ev / 100 : Math.pow(10, 0.12 * (ev - 100) / 20);
    const base = (Settings.bases && typeof Settings.bases.effects === 'number') ? Settings.bases.effects : 1.25;
    try { eng.setMasterVolume && eng.setMasterVolume('effects', base * lin); } catch (e) {}
    eng.play(id, { type: 'effects', volume: 1 });
  } catch (e) {}
}

export const Menu = {
  isMounted: false, screen: 'main', diffSel: 'normal',
  _timers: [], _bgT: null, _fxT: null, _animLock: 0, _leaving: false, _hist: [], _rzT: null,

  _later(fn, ms) { const t = setTimeout(() => { try { fn(); } catch (e) {} }, ms); this._timers.push(t); return t; },
  _clearTimers() { this._timers.forEach(t => clearTimeout(t)); this._timers = []; if (this._bgT) { clearTimeout(this._bgT); this._bgT = null; } if (this._fxT) { clearInterval(this._fxT); this._fxT = null; } },
  _vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} },

  /* ================= СТАРТ ================= */
  async start(mode = 'title', opts = {}) {
    this._clearTimers();
    this.isMounted = true; this._leaving = false; this.screen = 'main'; this._hist = [];
    try { this.diffSel = localStorage.getItem('wm_diff') || 'normal'; } catch (e) {}
    try { await Promise.race([CHALK.init(), sleep(4000)]); } catch (e) {}

    const host = document.getElementById('game-container') || document.body;
    host.classList.add('active');
    host.innerHTML = '';
    const root = document.createElement('div');
    root.id = 'wm-root';
    root.innerHTML = `
      <div class="wm-bg">
        <div class="wm-bg-stage" id="wm-bg-stage"></div>
        <div class="wm-bg-tint"></div>
        <div class="wm-bg-scan"></div>
        <div class="wm-bg-grain" id="wm-bg-grain"></div>
        <div class="wm-bg-flick" id="wm-bg-flick"></div>
        <div class="wm-bg-vign"></div>
      </div>
      <div class="wm-dim" id="wm-dim"></div>
      <div class="wm-stage">
        <div class="wm-logo-slot"><div class="wm-logo-unroll" id="wm-logo-unroll">
          <img class="wm-logo-img" src="${LOGO}" alt="Woland's Mansion" draggable="false">
        </div></div>
        <div class="wm-screen-wrap"><div class="wm-content" id="wm-content"></div></div>
      </div>
      <div class="wm-footer" id="wm-footer">
        <span id="wm-foot-line">HTML Gaming 2026</span>
      </div>
      <div class="wm-veil" id="wm-veil" style="background:${opts.veil === 'white' ? '#fff' : '#000'}"></div>
      <style>${CSS_TEXT}</style>`;
    host.appendChild(root);
    this.root = root;

    /* версия: первая строка /version.txt, системным шрифтом; нет файла — нет строки */
    fetch('./version.txt?t=' + Date.now(), { cache: 'no-store' })
      .then(r => (r.ok ? r.text() : ''))
      .then(t => {
        const line = (t || '').split(/\r?\n/)[0];
        const txt = line ? line.trim() : '';
        if (txt && this.isMounted) {
          const v = document.createElement('div');
          v.className = 'wm-ver'; v.textContent = txt;
          root.querySelector('#wm-footer').appendChild(v);
          L('menu-version', 'версия: ' + txt, ['fetch(version.txt)'], null, 'debug');
        }
      })
      .catch(() => {});

    requestAnimationFrame(() => requestAnimationFrame(() => {
      const v = root.querySelector('#wm-veil');
      if (v) { v.style.transition = 'opacity 1.5s cubic-bezier(.4,0,.2,1)'; v.style.opacity = '0'; }
    }));
    this._later(() => { const v = root.querySelector('#wm-veil'); if (v) v.remove(); }, 1700);

    this._startBg(root.querySelector('#wm-bg-stage'));
    this._startFx(root);
    this._later(() => { const u = root.querySelector('#wm-logo-unroll'); if (u) u.classList.add('in'); }, 400);
    startMenuMusic();
    this._later(() => this.renderScreen('main', true), 900);

    window.addEventListener('resize', this._onRz = () => {
      clearTimeout(this._rzT);
      this._rzT = setTimeout(() => {
        if (!this.isMounted) return;
        if (!this._leaving) this.renderScreen(this.screen, false);
        this._fit();
      }, 320);
    }, { passive: true });

    L('menu-start', 'меню v24 смонтировано', ['Menu.start()']);
  },

  /* ================= ФОН ================= */
  _pickIdx() {
    const cand = [];
    for (let i = 0; i < BG_COUNT; i++) if (!this._hist.includes(i)) cand.push(i);
    const pick = cand.length ? cand[Math.floor(Math.random() * cand.length)] : Math.floor(Math.random() * BG_COUNT);
    this._hist.push(pick);
    while (this._hist.length > NO_REPEAT) this._hist.shift();
    return pick;
  },
  _startBg(stage) {
    if (!stage) return;
    for (let i = 0; i < BG_COUNT; i++) { const im = new Image(); im.src = bgUrl(i); }
    const mk = () => { const d = document.createElement('div'); d.className = 'wm-bg-slide'; stage.appendChild(d); return d; };
    let cur = mk(), other = mk();
    const show = () => {
      if (!this.isMounted) return;
      const idx = this._pickIdx();
      const dur = rnd(SLIDE_MIN, SLIDE_MAX);
      const zoomEnd = rnd(1.14, 1.5);
      const pan = rnd(3, 10);
      const rot = rnd(-0.5, 0.5);
      const dx = (rnd(-1, 1) * pan).toFixed(2), dy = (rnd(-1, 1) * pan).toFixed(2);
      cur.style.backgroundImage = 'url("' + bgUrl(idx) + '")';
      cur.style.transition = 'none';
      cur.style.transform = 'scale(1.05) translate(0%,0%) rotate(0deg)';
      cur.style.opacity = '0';
      void cur.offsetWidth;
      cur.style.transition = 'opacity ' + T_FADE + 'ms ease, transform ' + (dur + T_FADE) + 'ms cubic-bezier(.35,.08,.65,.95)';
      cur.style.opacity = '1';
      cur.style.transform = 'scale(' + zoomEnd.toFixed(3) + ') translate(' + dx + '%,' + dy + '%) rotate(' + rot.toFixed(2) + 'deg)';
      other.style.opacity = '0';
      const t = cur; cur = other; other = t;
      stage.classList.add('glitch');
      setTimeout(() => stage.classList.remove('glitch'), 90);
      this._bgT = setTimeout(show, dur);
    };
    show();
  },
  _startFx(root) {
    const grain = root.querySelector('#wm-bg-grain');
    const flick = root.querySelector('#wm-bg-flick');
    if (grain) grain.style.backgroundImage = 'url(' + noiseURL() + ')';
    this._fxT = setInterval(() => {
      if (!this.isMounted) return;
      if (grain) grain.style.backgroundPosition = ((Math.random() * 128) | 0) + 'px ' + ((Math.random() * 128) | 0) + 'px';
      if (flick) {
        const spike = Math.random() < 0.06 ? 0.13 : 0;
        flick.style.opacity = String(Math.min(0.15, Math.random() * 0.06 + spike));
      }
    }, 110);
  },

  /* ★ авто-подгон: если контент выше доступной области — плавно масштабируем ★ */
  _fit() {
    if (!this.isMounted || !this.root) return;
    const wrap = this.root.querySelector('.wm-screen-wrap');
    const box = this.root.querySelector('#wm-content');
    if (!wrap || !box) return;
    box.style.transform = '';
    const avail = wrap.clientHeight;
    const need = box.scrollHeight;
    if (avail > 40 && need > avail) {
      const s = clamp(avail / need, 0.55, 1);
      box.style.transformOrigin = 'top center';
      box.style.transform = 'scale(' + s.toFixed(3) + ')';
      L('menu-fit', 'контент уменьшен до ' + s.toFixed(2) + ' (нужно ' + need + ' из ' + avail + ')', ['_fit()'], null, 'debug');
    }
  },

  /* ================= ЭКРАНЫ ================= */
  renderScreen(name, animateIn = true) {
    if (!this.isMounted) return;
    const root = this.root, box = root.querySelector('#wm-content');
    if (!box) return;
    root.classList.toggle('dim', name === 'play' || name === 'settings');
    const old = [...box.querySelectorAll('.wm-item')];
    const build = () => {
      box.innerHTML = '';
      box.className = 'wm-content wm-layout-' + name;
      if (name === 'play') {
        const title = document.createElement('div'); title.className = 'wm-title wm-item';
        setChalk(title, 'ВЫБОР СЛОЖНОСТИ', { size: SZ.title(), color: '#e6e6e6', tracking: 0.28, glow: 6 });
        box.appendChild(title);
        const row = document.createElement('div'); row.className = 'wm-diffrow wm-item';
        DIFFS.forEach(d => row.appendChild(this._diffBtn(d)));
        box.appendChild(row);
        const bar = document.createElement('div'); bar.className = 'wm-playbar wm-item';
        bar.appendChild(this._btn('ИГРАТЬ', 'start', { accent: true, size: SZ.accent() }));
        box.appendChild(bar);
        const corner = document.createElement('div'); corner.className = 'wm-corner wm-item';
        corner.appendChild(this._btn('НАЗАД', 'back-main', { small: true, size: SZ.back() }));
        box.appendChild(corner);
      } else if (name === 'settings') {
        const title = document.createElement('div'); title.className = 'wm-title wm-item';
        setChalk(title, 'НАСТРОЙКИ', { size: SZ.title(), color: '#e6e6e6', tracking: 0.28, glow: 6 });
        box.appendChild(title);
        /* ★ скролл-обёртка: трек ВНЕ скроллящегося слоя — полоса не уезжает ★ */
        const wrapEl = document.createElement('div'); wrapEl.className = 'wm-scrollwrap wm-item';
        const sc = document.createElement('div'); sc.className = 'wm-scroll';
        const inner = document.createElement('div'); inner.className = 'wm-scroll-inner';
        SET_ROWS.forEach(r => inner.appendChild(this._setRow(r)));
        sc.appendChild(inner);
        wrapEl.appendChild(sc);
        const track = document.createElement('div'); track.className = 'wm-sb-track';
        const thumb = document.createElement('div'); thumb.className = 'wm-sb-thumb';
        track.appendChild(thumb);
        wrapEl.appendChild(track);
        box.appendChild(wrapEl);
        this._bindScroll(sc, track, thumb);
        const corner = document.createElement('div'); corner.className = 'wm-corner wm-item';
        corner.appendChild(this._btn('НАЗАД', 'back-main', { small: true, size: SZ.back() }));
        box.appendChild(corner);
      } else {
        ['play:ИГРАТЬ', 'settings:НАСТРОЙКИ', 'about:ОБ ИГРЕ'].forEach(pair => {
          const act = pair.split(':')[0], text = pair.slice(pair.indexOf(':') + 1);
          const wrap = document.createElement('div'); wrap.className = 'wm-item';
          wrap.appendChild(this._btn(text, act, { size: SZ.main() }));
          box.appendChild(wrap);
        });
      }
      const items = [...box.querySelectorAll('.wm-item')];
      if (animateIn) {
        items.forEach((el, i) => { el.style.transitionDelay = (i * 60) + 'ms'; el.classList.add('pre'); });
        requestAnimationFrame(() => requestAnimationFrame(() => items.forEach(el => el.classList.remove('pre'))));
        this._later(() => items.forEach(el => { el.style.transitionDelay = '0ms'; }), items.length * 60 + 560);
        this._animLock = performance.now() + items.length * 60 + 520;
      }
      this.screen = name;
      requestAnimationFrame(() => this._fit());
      this._later(() => this._fit(), 420);
      L('menu-screen', 'экран: ' + name, ['renderScreen()'], null, 'debug');
    };
    if (old.length && animateIn) {
      this._animLock = performance.now() + old.length * 55 + 380;
      old.forEach((el, i) => { el.style.transitionDelay = ((old.length - 1 - i) * 55) + 'ms'; el.classList.add('out'); });
      this._later(() => { old.forEach(el => { el.style.transitionDelay = '0ms'; }); build(); }, old.length * 55 + 360);
    } else build();
  },

  _btn(text, act, opt = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wm-btn' + (opt.accent ? ' accent' : '') + (opt.small ? ' small' : '');
    setChalk(b, text, { size: opt.size || 20, color: opt.accent ? '#ffd9d9' : opt.small ? '#b9b9b9' : '#d6d6d6', glow: opt.accent ? 8 : 4 });
    b.onclick = () => { if (performance.now() < this._animLock || this._leaving) return; this._vibrate(8); sfx('btn_click'); this._action(act); };
    return b;
  },
  _diffBtn(d) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wm-btn diff' + (this.diffSel === d.id ? ' sel' : '') + (d.secret ? ' secret' : '');
    b.dataset.diff = d.id;
    setChalk(b, d.label, { size: SZ.diff(), color: this.diffSel === d.id ? '#ffffff' : d.secret ? '#a9a9b8' : '#c9c9c9', glow: this.diffSel === d.id ? 9 : 3 });
    b.onclick = () => {
      if (performance.now() < this._animLock) return;
      this._vibrate(8); sfx('btn_select');
      this.diffSel = d.id;
      try { localStorage.setItem('wm_diff', d.id); } catch (e) {}
      this.root.querySelectorAll('.wm-btn.diff').forEach(x => {
        const on = x.dataset.diff === d.id;
        x.classList.toggle('sel', on);
        const dd = DIFFS.find(q => q.id === x.dataset.diff);
        setChalk(x, dd.label, { size: SZ.diff(), color: on ? '#ffffff' : dd.secret ? '#a9a9b8' : '#c9c9c9', glow: on ? 9 : 3 });
      });
      this._fit();
    };
    return b;
  },
  _setRow(r) {
    const wrap = document.createElement('div'); wrap.className = 'wm-setrow';
    const lab = document.createElement('span'); lab.className = 'wm-setlab';
    setChalk(lab, r.label, { size: SZ.lab(), color: '#d2d2d2' });
    const ctl = document.createElement('span'); ctl.className = 'wm-setctl';
    const left = document.createElement('button'); left.type = 'button'; left.className = 'wm-arrow'; left.appendChild(chalkArrow(-1, SZ.lab() + 2));
    const val = document.createElement('span'); val.className = 'wm-setval';
    const right = document.createElement('button'); right.type = 'button'; right.className = 'wm-arrow'; right.appendChild(chalkArrow(1, SZ.lab() + 2));
    const cur = () => { const v = Settings.current[r.key]; return v == null ? (r.opts ? r.opts[0] : r.min) : v; };
    const paint = () => { setChalk(val, r.fmt(cur()), { size: SZ.val(), color: '#f2f2f2', glow: 5 }); };
    const bump = dir => {
      if (performance.now() < this._animLock) return;
      this._vibrate(5); sfx('btn_click');
      if (r.type === 'range') this._setKey(r.key, clamp((Number(cur()) || 0) + dir * r.step, r.min, r.max));
      else { const i = r.opts.indexOf(cur()); this._setKey(r.key, r.opts[(i + dir + r.opts.length) % r.opts.length]); }
      paint();
    };
    left.onclick = () => bump(-1); right.onclick = () => bump(1);
    paint();
    ctl.appendChild(left); ctl.appendChild(val); ctl.appendChild(right);
    wrap.appendChild(lab); wrap.appendChild(ctl);
    return wrap;
  },

  _bindScroll(sc, track, thumb) {
    const inner = sc.querySelector('.wm-scroll-inner');
    track.style.backgroundImage = 'url(' + (this._lineURL || (this._lineURL = roughLineURL())) + ')';
    thumb.style.backgroundImage = 'url(' + (this._thumbURL || (this._thumbURL = roughThumbURL())) + ')';
    const update = () => {
      const vh = sc.clientHeight, ch = inner.scrollHeight, th_h = track.clientHeight;
      if (ch <= vh + 4 || th_h < 10) { track.style.opacity = '0'; return; }
      track.style.opacity = '1';
      const th = Math.max(36, (vh / ch) * th_h);
      const max = th_h - th;
      const top = (sc.scrollTop / (ch - vh)) * max;
      thumb.style.height = th + 'px';
      thumb.style.top = top + 'px';
    };
    sc.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    [80, 300, 650, 1100].forEach(ms => this._later(update, ms));
    let drag = null;
    thumb.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      drag = { y: e.clientY, top: parseFloat(thumb.style.top) || 0 };
      try { thumb.setPointerCapture(e.pointerId); } catch (x) {}
    });
    thumb.addEventListener('pointermove', e => {
      if (!drag) return;
      const vh = sc.clientHeight, ch = inner.scrollHeight, th_h = track.clientHeight;
      const th = Math.max(36, (vh / ch) * th_h);
      const max = th_h - th;
      const nt = clamp(drag.top + (e.clientY - drag.y), 0, max);
      sc.scrollTop = (nt / max) * (ch - vh);
    });
    const end = () => { drag = null; };
    thumb.addEventListener('pointerup', end);
    thumb.addEventListener('pointercancel', end);
  },

  _setKey(key, value) {
    try {
      Settings.current[key] = value;
      if (key === 'minBrightness') Settings.current.minB = value;
      if (Settings.save) Settings.save();
      if (Settings.apply) Settings.apply();
      const eng = window.SoundsEngine;
      if (eng && eng.setMasterVolume) {
        const S = Settings.current;
        const lin = p => { p = clamp(Number(p) || 0, 0, 150); return p <= 100 ? p / 100 : Math.pow(10, 0.12 * (p - 100) / 20); };
        if (key === 'masterVolume') eng.setMasterVolume('music', (Settings.bases?.music ?? 0.85) * lin(S.masterVolume));
        if (key === 'effectsVolume') eng.setMasterVolume('effects', (Settings.bases?.effects ?? 1.25) * lin(S.effectsVolume));
      }
      L('menu-set', key + ' = ' + value, ['Settings.current[key] = value'], null, 'debug');
    } catch (e) { L('menu-set-fail', key, [], e, 'warn'); }
  },
  _toast(text) {
    let t = this.root.querySelector('.wm-toast');
    if (!t) { t = document.createElement('div'); t.className = 'wm-toast'; this.root.appendChild(t); }
    setChalk(t, text, { size: 13, color: '#ffd9d9' });
    t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('show'), 2400);
  },

  _action(act) {
    if (this._leaving) return;
    if (act === 'play') this.renderScreen('play');
    else if (act === 'settings') this.renderScreen('settings');
    else if (act === 'back-main') this.renderScreen('main');
    else if (act === 'about') this._openAbout();
    else if (act === 'start') this._startGame();
  },
  async _openAbout() {
    this._leaving = true; stopMenuMusic(0.8); this._fadeOutRoot();
    this._later(async () => {
      try {
        const mod = await import('./about.js');
        if (mod && mod.About) { this.isMounted = false; mod.About.start(); return; }
        throw new Error('no About');
      } catch (e) {
        L('about-missing', 'блок about.js ещё не создан', [], e, 'warn');
        this._leaving = false; this.root.style.opacity = '1'; startMenuMusic();
        this._toast('ОБ ИГРЕ — БЛОК ЕЩЁ В РАЗРАБОТКЕ');
      }
    }, 700);
  },
  async _startGame() {
    this._leaving = true; sfx('transition'); stopMenuMusic(1.0); this._fadeOutRoot();
    this._later(async () => {
      try {
        const mod = await import('./game1.js');
        if (mod && mod.Game1) {
          this.isMounted = false; this._clearTimers();
          try { window.removeEventListener('resize', this._onRz); } catch (e) {}
          await mod.Game1.start({ difficulty: this.diffSel, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, variant: 'classic' });
          L('menu-to-game', 'запуск game1.js: ' + this.diffSel, ["Game1.start()"]);
          return;
        }
        throw new Error('no Game1');
      } catch (e) {
        L('game-missing', 'game1.js не стартовал', [], e, 'error');
        this._leaving = false; this.root.style.opacity = '1'; startMenuMusic();
        if (window.WError && window.WError.blockLoad) WError.blockLoad('game1.js', e);
      }
    }, 700);
  },
  _fadeOutRoot() { if (!this.root) return; this.root.style.transition = 'opacity .7s cubic-bezier(.4,0,.2,1)'; this.root.style.opacity = '0'; }
};

/* ================= СТИЛИ ================= */
const CSS_TEXT = `
#wm-root{position:fixed;inset:0;overflow:hidden;background:#000;font-family:inherit;}
.wm-chalk{display:block;pointer-events:none;}
.wm-fallback{font-family:inherit;letter-spacing:.12em;font-weight:bold;}

.wm-bg,.wm-bg-stage{position:absolute;inset:0;}
.wm-bg-slide{position:absolute;inset:0;background-size:cover;background-position:center;opacity:0;will-change:transform,opacity;}
.wm-bg-stage.glitch{filter:contrast(1.18) saturate(1.2) brightness(1.08);}
.wm-bg-tint{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(64,0,44,.30),rgba(10,0,8,.60) 78%);mix-blend-mode:screen;pointer-events:none;}
.wm-bg-scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.04) 0 1px,transparent 1px 3px);opacity:.35;pointer-events:none;animation:wm-scan 7s linear infinite;}
@keyframes wm-scan{0%{transform:translateY(0);}100%{transform:translateY(3px);}}
.wm-bg-grain{position:absolute;inset:-64px;background-repeat:repeat;opacity:.09;pointer-events:none;mix-blend-mode:overlay;}
.wm-bg-flick{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;}
.wm-bg-vign{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 40%,rgba(0,0,0,.74) 100%);pointer-events:none;}
.wm-dim{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .6s ease;pointer-events:none;z-index:2;}
#wm-root.dim .wm-dim{opacity:.3;}

.wm-stage{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;padding:calc(env(safe-area-inset-top) + 2.5vh) 0 0;}
.wm-logo-slot{flex:0 0 auto;width:min(92vw,975px);display:flex;justify-content:center;min-height:0;}
.wm-logo-unroll{width:100%;transform:scaleY(0);transform-origin:bottom center;opacity:0;transition:transform 1.4s cubic-bezier(0,.5,.3,1),opacity .5s ease;}
.wm-logo-unroll.in{transform:scaleY(1);opacity:1;}
.wm-logo-img{display:block;width:100%;height:auto;max-height:44vh;object-fit:contain;filter:drop-shadow(0 0 6px rgba(255,255,255,.35)) drop-shadow(0 0 18px rgba(180,200,255,.22));}
.wm-screen-wrap{flex:1 1 auto;min-height:0;width:100%;position:relative;display:flex;justify-content:center;align-items:flex-start;padding-top:clamp(8px,2.2vh,20px);overflow:hidden;}
/* ★ компактная колонка: всё ближе друг к другу, не расползается по экрану ★ */
.wm-content{display:flex;flex-direction:column;align-items:center;gap:clamp(2px,0.9vh,8px);width:min(94vw,560px);position:relative;height:100%;}
.wm-title{margin-bottom:.4vh;animation:wm-flick 4s infinite;}
@keyframes wm-flick{0%,100%{opacity:1;}92%{opacity:1;}93%{opacity:.55;}94%{opacity:1;}97%{opacity:.7;}98%{opacity:1;}}

.wm-item{opacity:1;transform:none;transition:opacity .5s cubic-bezier(.22,.61,.36,1),transform .5s cubic-bezier(.22,.61,.36,1);}
.wm-item.pre{opacity:0;transform:translateY(12px) scale(.985);}
.wm-item.out{opacity:0;transform:translateY(10px) scale(.99);transition-duration:.34s,.34s;}

.wm-btn{position:relative;background:none;border:0;cursor:pointer;padding:2px 10px;transition:transform .22s cubic-bezier(.22,.61,.36,1),filter .22s ease;transform:rotate(-1deg);}
.wm-btn:nth-child(even){transform:rotate(.9deg);}
.wm-btn:hover{transform:rotate(0deg) scale(1.06);filter:brightness(1.6) drop-shadow(0 0 10px rgba(255,255,255,.45));}
.wm-btn:active{transform:scale(.97);}
.wm-btn.accent:hover{filter:brightness(1.4) drop-shadow(0 0 12px rgba(255,60,60,.6));}
.wm-btn.diff.sel{filter:brightness(1.5) drop-shadow(0 0 9px rgba(255,70,70,.55));}
.wm-btn.diff.sel::before{content:'»';position:absolute;left:-1.1em;top:50%;transform:translateY(-50%);color:#ff5555;font-weight:bold;text-shadow:0 0 8px rgba(255,0,0,.8);}
.wm-btn.diff.secret{animation:wm-secret 2.6s ease-in-out infinite;}
@keyframes wm-secret{0%,100%{opacity:1;}48%{opacity:1;}50%{opacity:.55;}52%{opacity:1;}70%{opacity:.75;}72%{opacity:1;}}

.wm-layout-play{justify-content:center;gap:clamp(10px,2.6vh,22px);padding-bottom:15vh;padding-top:1vh;}
.wm-diffrow{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;column-gap:clamp(10px,2.2vw,22px);row-gap:clamp(6px,1.4vh,12px);max-width:100%;}
.wm-playbar{position:absolute;bottom:calc(3.4vh + env(safe-area-inset-bottom));left:0;width:100%;display:flex;justify-content:center;}
.wm-corner{position:absolute;bottom:calc(3vh + env(safe-area-inset-bottom));left:2vw;}

/* НАСТРОЙКИ: компактно, крупно; скролл-обёртка держит полосу на месте */
.wm-layout-settings{justify-content:flex-start;gap:clamp(8px,1.6vh,14px);padding-bottom:12vh;}
.wm-scrollwrap{position:relative;width:100%;flex:1 1 auto;min-height:0;}
.wm-scroll{position:absolute;top:0;bottom:0;left:0;right:20px;overflow-y:auto;overflow-x:hidden;padding:4px 6px 4px 8px;scrollbar-width:none;-ms-overflow-style:none;}
.wm-scroll::-webkit-scrollbar{display:none;}
.wm-scroll-inner{display:flex;flex-direction:column;gap:clamp(10px,2.2vh,18px);padding:6px 0 10px;}
.wm-sb-track{position:absolute;top:2px;bottom:2px;right:0;width:14px;opacity:0;transition:opacity .3s;background-repeat:no-repeat;background-position:center;background-size:100% 100%;}
.wm-sb-thumb{position:absolute;right:0;width:14px;top:0;height:40px;background-repeat:no-repeat;background-size:100% 100%;transition:top .06s linear;cursor:grab;}
.wm-sb-thumb:active{cursor:grabbing;}
.wm-setrow{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;transform:rotate(-.4deg);}
.wm-setrow:nth-child(even){transform:rotate(.4deg);}
.wm-setctl{display:flex;align-items:center;gap:10px;}
.wm-arrow{background:none;border:0;cursor:pointer;padding:6px;transition:transform .18s cubic-bezier(.22,.61,.36,1),filter .18s;}
.wm-arrow:hover{transform:scale(1.25);filter:brightness(1.7) drop-shadow(0 0 6px rgba(255,255,255,.5));}
.wm-setval{min-width:7ch;display:flex;justify-content:center;}

/* ★ футер: ОБЕ строки системным шрифтом телефона ★ */
.wm-footer{position:absolute;bottom:calc(6px + env(safe-area-inset-bottom));left:0;width:100%;display:flex;flex-direction:column;align-items:center;gap:2px;z-index:6;pointer-events:none;}
#wm-foot-line{font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',sans-serif;font-size:12px;font-weight:600;color:#8f8f8f;letter-spacing:.06em;text-shadow:0 1px 3px rgba(0,0,0,.8);}
.wm-ver{font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',sans-serif;font-size:11px;line-height:1.2;color:#9a9a9a;letter-spacing:.02em;text-shadow:0 1px 3px rgba(0,0,0,.8);}
.wm-toast{position:absolute;left:50%;bottom:13vh;transform:translateX(-50%) translateY(10px);z-index:9;background:rgba(20,8,14,.9);border:1px solid #5a2020;padding:10px 18px;border-radius:8px;opacity:0;pointer-events:none;transition:opacity .3s,transform .3s;}
.wm-toast.show{opacity:1;transform:translateX(-50%) translateY(0);}
.wm-veil{position:absolute;inset:0;z-index:50;pointer-events:none;opacity:1;}

@media (prefers-reduced-motion:reduce){.wm-bg-slide,.wm-logo-unroll,.wm-btn,.wm-item,.wm-bg-grain,.wm-bg-scan,.wm-bg-flick{transition-duration:.001s!important;animation:none!important;}}
`;

window.Menu = Menu;
export default Menu;
