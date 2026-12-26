// Блоки/game.js · v2 «Real Loader · Hyperreal Test Map»
// ============================================================================
// Полноценный тестовый блок: загрузка 1:1 как в index (проверка кэша → скачивание
// → декодирование → генерация карты → материалы → свет/тени → физика → UI →
// финальная проверка), полная остановка музыки меню, пространственный ветер от
// источников, постоянный шум, звуки игрока, погоня Воланда, гиперреалистичный
// фонарь (cookie+тени+объёмный луч+пыль), PBR-материалы, физика/коллизии,
// сердце/стамина, двери/ключи с гарантией проходимости, зеркала, пауза 75%,
// смерть (падение+Good night+итоги), победа, сохранение (при смерти стирается).
// ============================================================================

const CDN = [
  'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js',
  'https://unpkg.com/babylonjs@7.54.3/babylon.js'
];
let B = null;
const SAVE_KEY = 'wm_save_v20';
const DB_NAME = 'woland_assets', DB_VER = 2, STORE = 'files';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TAU = Math.PI * 2;
function mulberry32(s) { let x = (s >>> 0) || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return (x >>> 0) / 4294967296; }; }
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)('game', a, m, c, e); } catch (x) {} };
const fmtTime = s => { s = Math.max(0, s | 0); const m = (s / 60) | 0, ss = s % 60, h = (m / 60) | 0; return (h ? h + ':' + String(m % 60).padStart(2, '0') : String(m)) + ':' + String(ss).padStart(2, '0'); };
const plural = (n, f) => { const a = Math.abs(n) % 100, b = a % 10; if (a > 10 && a < 20) return f[2]; if (b > 1 && b < 5) return f[1]; if (b === 1) return f[0]; return f[2]; };
const fmtMB = b => (b / 1048576).toFixed(1);

const DIFFS = {
  easy:     { label: 'ЛЁГКИЙ',        spd: .72, chase: 3.4, scare: .55, hp: 130, dark: .55, see: 20 },
  normal:   { label: 'НОРМАЛЬНЫЙ',    spd: 1.0, chase: 4.4, scare: 1.0, hp: 100, dark: .75, see: 24 },
  hard:     { label: 'СЛОЖНЫЙ',       spd: 1.18, chase: 5.2, scare: 1.35, hp: 85, dark: .9, see: 28 },
  veryhard: { label: 'ОЧЕНЬ СЛОЖНЫЙ', spd: 1.35, chase: 6.0, scare: 1.7, hp: 70, dark: 1.05, see: 32 },
  secret:   { label: '???',           spd: 1.55, chase: 6.8, scare: 2.1, hp: 55, dark: 1.25, see: 36 }
};

const NEED_SOUNDS = ['menu_theme','chase','lose_theme','amb_noise','wind_loop','wind_1','wind_2','wind_3','wind_4',
  'wind_hall_1','wind_hall_2','wind_hall_3','wind_hall_4','storm_1','storm_2','storm_3','storm_4','storm_5','storm_6','storm_7','storm_8','storm_9',
  'scary_1','scary_2','scary_3','scary_4','scary_5','scary_6','scary_7','scary_8','scary_9','scary_10','scary_11','scary_12','scary_13','scary_14','scary_15','scary_16',
  'scream_1','scream_2','scream_3','scream_4','voland_scream','hiss','pain','breath','heart_1','heart_2',
  'step_1','step_2','step_3','step_4','step_5','step_6','step_7','step_8','step_9','step_10','step_11','step_12','step_13','step_14',
  'flashlight_on','flashlight_off','door_open_1','door_close_1','door_close_2','door_locked_1','door_locked_2','door_locked_3','door_locked_4',
  'lock_open','key_take_1','keys_take','key_show','key_exit_take_1','coin','break_1','crash','fall','btn_click'];
const NEED_TEX = ['health','health_bg','good_night','voland_portrait','game_bg','menu_font'];

const G = {
  running: false, state: 'boot', paused: false, timeScale: 1,
  eng: null, scene: null, cam: null, canvas: null, root: null, pipe: null, glow: null, ssao: null,
  seed: 0, rng: Math.random, diff: 'normal', D: DIFFS.normal, opts: {},
  time: 0, acc: 0, last: 0, hz: 60, lastRender: 0, shadowSize: 1024, maxZ: 140, renderH: 720, isMobile: false,
  walls: [], surfaces: [], doors: [], pickups: [], containers: [], mirrors: [], interact: [], shadowCasters: [],
  maze: null, gates: [], exitDoor: null, exitKeyPickup: null,
  pl: { x: 20, y: 0, z: 40, yaw: Math.PI, pitch: 0, vy: 0, hp: 100, maxHp: 100, pulse: 72, stam: 100, bat: 100, crouch: false, flash: true, keys: 0, coins: 0, notes: 0, doors: 0, exitKey: false, heartDanger: 0, stepAcc: 0, bob: 0, land: 0 },
  vol: { x: -50, y: 0, z: -50, yaw: 0, state: 'patrol', target: null, lastSeen: null, wait: 0, scareT: 9, scareKind: null, scareLife: 0, blindT: 0, vanishCd: 5, root: null, parts: null, dashX: 0, dashZ: 0 },
  input: { mx: 0, mz: 0, run: false, keys: {}, stickId: null, lookId: null, lx: 0, ly: 0 },
  listeners: [], timers: [], heartT: 0, ambT: 5, breathOn: false, chaseSrc: null, ambSrc: null, noiseSrc: null, loseSrc: null,
  halluc: [], spatial: [], saveT: 0, deathCause: '', resultsShown: false, deathT0: 0,
  shadow: null, flashLight: null, flashCone: null, flashParent: null, dust: null, moon: null, hemi: null,
  tex: {}, mat: {}, ui: {}, db: null, manifest: null, loadedBytes: 0, totalBytes: 0, sndDone: 0, texDone: 0,
  flashSway: { x: 0, y: 0 }, tearRaf: 0
};

/* ================= АУДИО ================= */
function eng() { return window.SoundsEngine || null; }
function snd(id, o) { const e = eng(); if (!e) return null; o = o || {}; try { return e.play(id, Object.assign({ type: 'effects', volume: 1 }, o)); } catch (x) { return null; } }
function music(id, o) { const e = eng(); if (!e) return null; o = o || {}; try { return e.play(id, Object.assign({ type: 'music', volume: .8, loop: true }, o)); } catch (x) { return null; } }
function stopSrc(s) { try { const e = eng(); if (s && e) e.stop(s); } catch (x) {} }
function stopMenuMusicHard() {
  const e = eng(); if (!e) return;
  try {
    if (e.activeSounds) for (const s of [...e.activeSounds]) {
      const rec = e._chains && e._chains.get ? e._chains.get(s) : null;
      if (rec && rec.type === 'music') { try { e.stop(s); } catch (x) {} }
    }
    e.currentMusicTrack = null;
  } catch (x) {}
  try { if (window.Menu && window.Menu._mmStop) window.Menu._mmStop(); } catch (x) {}
}
/* пространственный ветер */
function spatialStart(id, x, y, z, vol, ref, max) {
  const e = eng(); if (!e || !e.ctx || !e.loadedBuffers || !e.loadedBuffers[id]) return null;
  try {
    const ctx = e.ctx;
    const src = ctx.createBufferSource(); src.buffer = e.loadedBuffers[id]; src.loop = true;
    const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = ref || 5; p.maxDistance = max || 45; p.rolloffFactor = 1.4;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.linearRampToValueAtTime(vol || .5, ctx.currentTime + 1.2);
    src.connect(p); p.connect(g); g.connect(e.masterEffects || e.masterOut || ctx.destination);
    src.start();
    const rec = { src, p, g, x, y, z };
    G.spatial.push(rec); return rec;
  } catch (x) { return null; }
}
function spatialStopAll() { for (const s of G.spatial) { try { s.g.gain.linearRampToValueAtTime(0, eng().ctx.currentTime + .4); setTimeout(() => { try { s.src.stop(); } catch (x) {} }, 500); } catch (x) {} } G.spatial.length = 0; }
function spatialListener() {
  const e = eng(); if (!e || !e.ctx || !G.cam) return;
  const l = e.ctx.listener, p = G.cam.position, f = G.cam.getForwardRay(1).direction;
  try {
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  } catch (x) {}
}

/* ================= IndexedDB ================= */
function openDB() {
  return new Promise(res => {
    if (G.db) return res(G.db);
    try {
      const rq = indexedDB.open(DB_NAME, DB_VER);
      rq.onupgradeneeded = e => { const d = e.target.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' }); };
      rq.onsuccess = () => { G.db = rq.result; res(G.db); };
      rq.onerror = () => res(null); rq.onblocked = () => res(null);
    } catch (x) { res(null); }
  });
}
function dbGet(id) { return new Promise(res => { if (!G.db) return res(null); try { const q = G.db.transaction(STORE, 'readonly').objectStore(STORE).get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (x) { res(null); } }); }
function dbPut(rec) { return new Promise(res => { if (!G.db) return res(false); try { const tx = G.db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(rec); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch (x) { res(false); } }); }
async function fetchManifest() {
  if (G.manifest) return G.manifest;
  try { const r = await fetch('./load.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { G.manifest = await r.json(); return G.manifest; } } catch (x) {}
  G.manifest = { sounds: {}, textures: {} }; return G.manifest;
}
function urlOf(id) { const m = G.manifest; const s = m.sounds[id] || m.textures[id]; return s ? s.url : null; }
function sizeOf(id) { const m = G.manifest; const s = m.sounds[id] || m.textures[id]; return s ? (s.size || 0) : 0; }
async function ensureBuffer(id) {
  const e = eng(); if (!e || !e.ctx) return null;
  if (e.loadedBuffers && e.loadedBuffers[id]) return e.loadedBuffers[id];
  const rec = await dbGet(id); if (!rec || !rec.blob) return null;
  try { const buf = await e.ctx.decodeAudioData(await rec.blob.arrayBuffer()); e.loadedBuffers = e.loadedBuffers || {}; e.loadedBuffers[id] = buf; return buf; } catch (x) { return null; }
}
function assetURL(id, fb) { return (window.GameAssets && window.GameAssets[id]) || fb; }

/* ================= МЕЛОВОЙ ШРИФТ (для загрузчика) ================= */
const CHALK = {
  ready: false, img: null, map: new Map(), cache: new Map(), medH: 40, brightBg: false,
  ROWS: ['АБВГДЕЁЖЗИЙК', 'ЛМНОПРСТУФХЦ', 'ЧШЩЪЫЬЭЮЯ', '0123456789', '.!?:;-_()"\u2019/+=*%№'],
  norm(s) { return String(s).toUpperCase().replace(/,/g, '.').replace(/[–—]/g, '-').replace(/[«»]/g, '"'); },
  async init() {
    if (this.ready) return true;
    const url = assetURL('menu_font', './Текстуры/Меню/Шрифт.jpg');
    const img = new Image();
    try { await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; }); } catch (x) { return false; }
    const w = img.naturalWidth, h = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, w, h).data;
    const lum = (x, y) => { const i = (y * w + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 3; };
    this.brightBg = (lum(2, 2) + lum(w - 3, 2) + lum(2, h - 3) + lum(w - 3, h - 3)) / 4 > 128;
    const ink = (x, y) => { const l = lum(x, y); return this.brightBg ? l < 150 : l > 110; };
    const rowInk = new Array(h).fill(0);
    for (let y = 0; y < h; y++) { let c = 0; for (let x = 0; x < w; x += 2) if (ink(x, y)) c++; rowInk[y] = c; }
    const bands = []; let s = -1;
    for (let y = 0; y < h; y++) { const on = rowInk[y] > Math.max(2, w * .004); if (on && s < 0) s = y; if (!on && s >= 0) { bands.push([s, y]); s = -1; } }
    if (s >= 0) bands.push([s, h]);
    const mg = [];
    for (const b of bands) { if (mg.length && b[0] - mg[mg.length - 1][1] < 10) mg[mg.length - 1][1] = b[1]; else mg.push(b.slice()); }
    while (mg.length > 5) { let gi = 1, gd = 1e9; for (let i = 1; i < mg.length; i++) { const g = mg[i][0] - mg[i - 1][1]; if (g < gd) { gd = g; gi = i; } } mg[gi - 1][1] = mg[gi][1]; mg.splice(gi, 1); }
    const gap = Math.max(6, Math.round(w * .012));
    mg.forEach((band, ri) => {
      const chars = this.ROWS[ri] || '';
      const col = new Array(w).fill(0);
      for (let x = 0; x < w; x++) { let c = 0; for (let y = band[0]; y < band[1]; y += 2) if (ink(x, y)) c++; col[x] = c; }
      let bx = []; let bs = -1;
      for (let x = 0; x < w; x++) { const on = col[x] > 0; if (on && bs < 0) bs = x; if (!on && bs >= 0) { bx.push([bs, x]); bs = -1; } }
      if (bs >= 0) bx.push([bs, w]);
      bx = bx.filter(b => b[1] - b[0] > 3);
      const m2 = [];
      for (const b of bx) { if (m2.length && b[0] - m2[m2.length - 1][1] < gap) m2[m2.length - 1][1] = b[1]; else m2.push(b.slice()); }
      while (m2.length > chars.length) { let gi = 1, gd = 1e9; for (let i = 1; i < m2.length; i++) { const g = m2[i][0] - m2[i - 1][1]; if (g < gd) { gd = g; gi = i; } } m2[gi - 1][1] = m2[gi][1]; m2.splice(gi, 1); }
      for (let i = 0; i < Math.min(m2.length, chars.length); i++) this.map.set(chars[i], { x: m2[i][0], y: band[0], w: m2[i][1] - m2[i][0], h: band[1] - band[0] });
    });
    const A = this.map.get('А'); this.medH = A ? A.h : 40;
    this.img = img; this.ready = this.map.size > 10; return this.ready;
  },
  charC(ch, color) {
    const k = ch + '|' + color; if (this.cache.has(k)) return this.cache.get(k);
    const r = this.map.get(ch); if (!r) return null;
    const c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
    const cx = c.getContext('2d'); cx.drawImage(this.img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    const id = cx.getImageData(0, 0, r.w, r.h); const p = id.data;
    for (let i = 0; i < p.length; i += 4) { const l = (p[i] + p[i + 1] + p[i + 2]) / 3; const a = this.brightBg ? 255 - l : l; p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = clamp(a * 1.7, 0, 255); }
    cx.putImageData(id, 0, 0); cx.globalCompositeOperation = 'source-in'; cx.fillStyle = color; cx.fillRect(0, 0, r.w, r.h);
    this.cache.set(k, c); return c;
  },
  canvas(str, size, color) {
    if (!this.ready) return null;
    str = this.norm(str); const scale = size / this.medH, sp = size * .12;
    const chars = [...str];
    const widths = chars.map(ch => ch === ' ' ? size * .5 : (this.map.get(ch) ? this.map.get(ch).w * scale : 0));
    const total = widths.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1);
    const cv = document.createElement('canvas'); cv.width = Math.ceil(total + 2); cv.height = Math.ceil(size * 1.45);
    const cx = cv.getContext('2d'); let x = 1;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]; if (ch === ' ') { x += widths[i] + sp; continue; }
      const cc = this.charC(ch, color); if (!cc) { x += widths[i] + sp; continue; }
      const ww = cc.width * scale, hh = cc.height * scale;
      cx.drawImage(cc, x, (cv.height - hh) / 2, ww, hh); x += ww + sp;
    }
    cv.style.height = size + 'px'; cv.style.width = 'auto'; cv.style.display = 'block'; return cv;
  }
};
function chalkLine(el, str, size, color) {
  el.textContent = '';
  const cv = CHALK.canvas(str, size, color);
  if (cv) el.appendChild(cv); else { el.textContent = str; el.style.color = color; el.style.fontSize = size + 'px'; }
}

/* ================= ЗАГРУЗЧИК (1:1 index) ================= */
const PENT = { angle: 0, v: 0, target: 95, raf: 0, last: 0, mode: 'idle' };
function pentLoop(now) {
  const el = G.root && G.root.querySelector('#gl-pent-svg'); if (!el) { PENT.raf = 0; return; }
  const dt = Math.min(.05, (now - PENT.last) / 1000 || 0); PENT.last = now;
  if (PENT.mode === 'spin') PENT.v += (PENT.target - PENT.v) * Math.min(1, dt * 2.5);
  else { PENT.v *= Math.exp(-dt * 2.6); if (PENT.v < 1.5) PENT.v = 0; }
  PENT.angle = (PENT.angle + PENT.v * dt) % 360;
  el.style.transform = 'rotate(' + PENT.angle.toFixed(2) + 'deg)';
  if (PENT.mode === 'spin' || PENT.v > 0) PENT.raf = requestAnimationFrame(pentLoop); else PENT.raf = 0;
}
function pentStart() { PENT.mode = 'spin'; PENT.last = performance.now(); if (!PENT.raf) PENT.raf = requestAnimationFrame(pentLoop); }
function pentStop() { PENT.mode = 'stop'; PENT.last = performance.now(); if (!PENT.raf) PENT.raf = requestAnimationFrame(pentLoop); }
function buildLoader() {
  const d = document.createElement('div'); d.id = 'gl-load';
  d.innerHTML = `
    <div id="gl-veil"></div>
    <div id="gl-panel">
      <div id="gl-pent"><svg id="gl-pent-svg" viewBox="0 0 100 100"><defs><filter id="glcr" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter></defs>
        <g filter="url(#glcr)" fill="none" stroke="#a40000" stroke-linecap="round" stroke-linejoin="round">
          <path stroke-width="4.4" d="M50 9 C71 6,92 25,91 48 C90 72,73 92,49 91 C26 90,8 73,9 49 C10 26,29 12,50 9 Z"/>
          <path stroke-width="2.2" opacity=".55" d="M52 11 C70 9,90 27,89 49 C88 71,71 90,50 89 C28 88,10 71,11 50 C12 28,31 13,52 11 Z"/>
          <g stroke-width="4.2"><path d="M51 3 Q58 44 78 89"/><path d="M78 89 Q42 63 5 38"/><path d="M5 38 Q50 40 95 36"/><path d="M95 36 Q60 62 23 90"/><path d="M23 90 Q37 46 51 3"/></g>
          <g stroke-width="2" opacity=".5"><path d="M52 5 Q59 45 77 87"/><path d="M77 87 Q43 64 7 39"/><path d="M7 37 Q50 41 93 37"/><path d="M93 37 Q61 61 25 88"/><path d="M25 88 Q38 47 52 5"/></g>
        </g></svg></div>
      <span id="gl-l1"></span><span id="gl-l2"></span><span id="gl-l3"></span>
    </div>`;
  G.root.appendChild(d);
  G.ui.load = d; G.ui.l1 = d.querySelector('#gl-l1'); G.ui.l2 = d.querySelector('#gl-l2'); G.ui.l3 = d.querySelector('#gl-l3');
  chalkLine(G.ui.l1, 'Проверка...', 14, '#ffffff');
}
function loadStatus(t) { chalkLine(G.ui.l1, t, 14, '#ffffff'); }
function loadCounts() { chalkLine(G.ui.l2, 'Звуки ' + G.sndDone + '/' + NEED_SOUNDS.length + ' · Текстуры ' + G.texDone + '/' + NEED_TEX.length, 11, '#cbb6dd'); }
function loadMB(cur, tot) { const e = G.ui.l3; if (tot <= 0) { e.style.display = 'none'; return; } e.style.display = 'flex'; chalkLine(e, 'Скачано ' + fmtMB(cur) + ' МБ / ' + fmtMB(tot) + ' МБ', 11, '#88ccff'); }

async function runLoad() {
  buildLoader(); pentStart(); loadCounts();
  await openDB(); await fetchManifest();
  const e = eng();
  // 1 проверка
  loadStatus('Проверка кэша...');
  const need = [];
  for (const id of NEED_SOUNDS) { const r = await dbGet(id); if (r && r.blob) { G.sndDone++; } else need.push({ id, kind: 'audio' }); }
  for (const id of NEED_TEX) { const r = await dbGet(id); if (r && r.blob) { G.texDone++; } else need.push({ id, kind: 'image' }); }
  loadCounts();
  // 2 скачивание
  if (need.length) {
    loadStatus('Скачивание...');
    G.totalBytes = need.reduce((s, n) => s + sizeOf(n.id), 0); G.loadedBytes = 0;
    for (const n of need) {
      const u = urlOf(n.id); if (!u) continue;
      try {
        const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) continue;
        let blob;
        if (r.body) { const rd = r.body.getReader(); const ch = []; let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); got += value.length; G.loadedBytes += value.length; loadMB(G.loadedBytes, G.totalBytes); } blob = new Blob(ch); }
        else { blob = await r.blob(); G.loadedBytes += blob.size; loadMB(G.loadedBytes, G.totalBytes); }
        await dbPut({ id: n.id, url: u, kind: n.kind, srcSize: blob.size, blob, blobIsWav: n.kind === 'image', t: Date.now() });
        if (n.kind === 'audio') G.sndDone++; else G.texDone++;
        loadCounts();
      } catch (x) {}
    }
    loadMB(0, 0);
  }
  // 3 декодирование
  loadStatus('Декодирование звука...');
  for (const id of NEED_SOUNDS) { await ensureBuffer(id); await sleep(0); }
  // текстуры в GameAssets
  for (const id of NEED_TEX) {
    if (window.GameAssets && window.GameAssets[id]) continue;
    const r = await dbGet(id); if (r && r.blob) { window.GameAssets = window.GameAssets || {}; window.GameAssets[id] = URL.createObjectURL(r.blob); }
  }
  await CHALK.init();
  // 4 генерация карты
  loadStatus('Генерация карты...'); await sleep(30); buildMap();
  // 5 материалы
  loadStatus('Материалы и текстуры...'); await sleep(30); buildTextures(); buildMaterials();
  // 6 свет
  loadStatus('Свет и тени...'); await sleep(30); buildLights(); applyQuality();
  // 7 физика
  loadStatus('Физика и коллизии...'); await sleep(30); buildVoland(); buildFlash();
  // 8 UI
  loadStatus('Интерфейс...'); await sleep(30); buildHUD();
  // 9 финал
  loadStatus('Финальная проверка...'); await sleep(60);
  const ok = G.scene && G.cam && G.scene.meshes.length > 10;
  if (!ok) { loadStatus('Ошибка сцены'); return false; }
  loadStatus('Готово!'); await sleep(300);
  pentStop(); await sleep(700);
  const v = G.ui.load.querySelector('#gl-veil'); v.style.opacity = '1'; await sleep(700);
  G.ui.load.remove();
  return true;
}

/* ================= ДВИЖОК ================= */
function loadBabylon() {
  if (window.BABYLON && window.BABYLON.Engine) { B = window.BABYLON; return Promise.resolve(B); }
  return new Promise((res, rej) => {
    let i = 0;
    const next = () => {
      if (i >= CDN.length) return rej(new Error('BABYLON'));
      const s = document.createElement('script'); s.src = CDN[i++];
      s.onload = () => { if (window.BABYLON && window.BABYLON.Engine) { B = window.BABYLON; res(B); } else next(); };
      s.onerror = next; document.head.appendChild(s);
    }; next();
  });
}
function readSettings() {
  const S = (window.Settings && window.Settings.current) || {};
  G.hz = clamp(Number(S.refreshRate) || 60, 24, 144);
  const sh = { off: 0, simple: 256, low: 512, medium: 1024, high: 1536, ultra: 2048 };
  G.shadowSize = sh[S.shadows] != null ? sh[S.shadows] : 1024;
  const dz = { close: 60, near: 90, far: 140, no_simplification: 220 };
  G.maxZ = dz[S.drawDistance] || 140;
  G.renderH = clamp(Number(S.renderHeight) || 720, 240, 2160);
  G.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints || 0) > 1;
}
function buildEngine() {
  G.eng = new B.Engine(G.canvas, true, { stencil: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }, false);
  const sc = G.scene = new B.Scene(G.eng);
  sc.clearColor = new B.Color4(.008, .008, .012, 1);
  sc.ambientColor = new B.Color3(.05, .05, .06);
  sc.fogMode = B.Scene.FOGMODE_EXP2; sc.fogColor = new B.Color3(.01, .01, .014); sc.fogDensity = .02;
  sc.blockMaterialDirtyMechanism = true;
  const cam = G.cam = new B.UniversalCamera('cam', new B.Vector3(G.pl.x, 1.7, G.pl.z), sc);
  cam.minZ = .05; cam.maxZ = G.maxZ; cam.fov = .95; cam.rotation.set(0, G.pl.yaw, 0); cam.inputs.clear();
  sc.activeCamera = cam;
  try {
    const p = G.pipe = new B.DefaultRenderingPipeline('pipe', true, sc, [cam]);
    p.samples = G.isMobile ? 1 : 2; p.fxaaEnabled = true;
    p.bloomEnabled = true; p.bloomThreshold = .68; p.bloomWeight = .3; p.bloomKernel = 48; p.bloomScale = .5;
    p.grainEnabled = true; if (p.grain) { p.grain.intensity = 8; p.grain.animated = true; }
    p.chromaticAberrationEnabled = !G.isMobile; if (p.chromaticAberration) p.chromaticAberration.aberrationAmount = 6;
    p.depthOfFieldEnabled = !G.isMobile; if (p.depthOfField) { p.depthOfField.focusDistance = 6000; p.depthOfField.fStop = 2.8; p.depthOfField.focalLength = 35; }
    const ip = p.imageProcessing; ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.1; ip.contrast = 1.3; ip.vignetteEnabled = true; ip.vignetteWeight = 3.4; ip.vignetteColor = new B.Color4(0, 0, 0, 0);
  } catch (x) { G.pipe = null; }
  try { G.glow = new B.GlowLayer('glow', sc, { blurKernelSize: 32 }); G.glow.intensity = .55; } catch (x) {}
  try { if (!G.isMobile) { G.ssao = new B.SSAO2RenderingPipeline('ssao', sc, { ssaoRatio: .5, blurRatio: .5 }, [cam]); G.ssao.radius = 1.2; G.ssao.totalStrength = .8; G.ssao.base = .1; } } catch (x) { G.ssao = null; }
}
function applyQuality() {
  if (!G.eng) return;
  const dpr = window.devicePixelRatio || 1;
  const cssH = Math.max(1, G.canvas.clientHeight || innerHeight);
  G.eng.setHardwareScalingLevel(clamp((cssH * dpr) / G.renderH, .5, 4));
  if (G.cam) G.cam.maxZ = G.maxZ;
  if (G.scene) G.scene.fogDensity = .02 * (140 / G.maxZ) * G.D.dark;
  if (G.shadow) { G.shadow.dispose(); G.shadow = null; }
  if (G.shadowSize > 0 && G.flashLight) {
    G.shadow = new B.ShadowGenerator(G.shadowSize, G.flashLight);
    G.shadow.useBlurExponentialShadowMap = true; G.shadow.blurKernel = 24; G.shadow.darkness = .3;
    for (const m of G.shadowCasters) { try { G.shadow.addShadowCaster(m); } catch (x) {} }
  }
}

/* ================= ТЕКСТУРЫ / МАТЕРИАЛЫ ================= */
function dynTex(name, size, draw) {
  const t = new B.DynamicTexture(name, { width: size, height: size }, G.scene, true);
  const cx = t.getContext(); draw(cx, size); t.update(false);
  t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; return t;
}
function normalFromHeight(heightCanvas, strength) {
  const s = heightCanvas.width;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, s, s).data;
  const t = new B.DynamicTexture('n', { width: s, height: s }, G.scene, true);
  const cx = t.getContext(); const out = cx.createImageData(s, s); const o = out.data;
  const h = (x, y) => src[((y + s) % s * s + (x + s) % s) * 4] / 255;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (h(x - 1, y) - h(x + 1, y)) * strength;
    const dy = (h(x, y - 1) - h(x, y + 1)) * strength;
    const i = (y * s + x) * 4;
    o[i] = (dx * .5 + .5) * 255; o[i + 1] = (dy * .5 + .5) * 255; o[i + 2] = 255; o[i + 3] = 255;
  }
  cx.putImageData(out, 0, 0); t.update(false); t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; return t;
}
function noise(cx, s, n, a) { for (let i = 0; i < n; i++) { cx.fillStyle = 'rgba(' + (Math.random() < .5 ? '0,0,0' : '255,255,255') + ',' + (Math.random() * a) + ')'; cx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
function buildTextures() {
  const height = document.createElement('canvas'); height.width = height.height = 256;
  const hx = height.getContext('2d');
  // brick
  G.tex.brick = dynTex('brick', 512, (x, s) => {
    x.fillStyle = '#3a2f28'; x.fillRect(0, 0, s, s);
    const bh = 32, bw = 64;
    for (let r = 0; r < s / bh; r++) for (let c = -1; c < s / bw + 1; c++) {
      const off = (r % 2) * bw / 2, px = c * bw + off, py = r * bh, v = 40 + Math.random() * 30;
      x.fillStyle = 'rgb(' + (v + 22) + ',' + v + ',' + (v - 8) + ')'; x.fillRect(px + 2, py + 2, bw - 4, bh - 4);
      x.fillStyle = 'rgba(0,0,0,' + rnd(.05, .25) + ')'; x.fillRect(px + 2, py + 2, bw - 4, bh - 4);
    }
    noise(x, s, 5000, .15);
  });
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) { const off = (r % 2) * 16; hx.fillStyle = '#c0c0c0'; hx.fillRect(c * 32 + off + 1, r * 32 + 1, 30, 30); }
  G.tex.brickN = normalFromHeight(height, 2.2);
  // plaster
  G.tex.plaster = dynTex('plaster', 512, (x, s) => {
    x.fillStyle = '#6b6257'; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(Math.random() * s, Math.random() * s, 0, Math.random() * s, Math.random() * s, 40 + Math.random() * 90); g.addColorStop(0, 'rgba(30,25,20,' + rnd(.05, .2) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }
    x.strokeStyle = 'rgba(20,16,12,.5)'; x.lineWidth = 1;
    for (let i = 0; i < 14; i++) { x.beginPath(); let px = Math.random() * s, py = Math.random() * s; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += rnd(-30, 30); py += rnd(10, 40); x.lineTo(px, py); } x.stroke(); }
    noise(x, s, 4000, .12);
  });
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, 256, 256); noise(hx, 256, 3000, .3);
  G.tex.plasterN = normalFromHeight(height, 1.2);
  // wood
  G.tex.wood = dynTex('wood', 512, (x, s) => {
    x.fillStyle = '#4a3524'; x.fillRect(0, 0, s, s);
    const pw = 64;
    for (let p = 0; p < s / pw; p++) { const v = 50 + Math.random() * 25; x.fillStyle = 'rgb(' + (v + 20) + ',' + (v - 5) + ',' + (v - 25) + ')'; x.fillRect(p * pw, 0, pw - 3, s); x.strokeStyle = 'rgba(20,12,6,.5)'; for (let i = 0; i < 10; i++) { x.beginPath(); const gx = p * pw + rnd(4, pw - 6); x.moveTo(gx, 0); for (let y = 0; y < s; y += 32) x.lineTo(gx + rnd(-4, 4), y); x.stroke(); } }
    noise(x, s, 3500, .12);
  });
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) { hx.fillStyle = '#a0a0a0'; hx.fillRect(p * 32, 0, 30, 256); }
  G.tex.woodN = normalFromHeight(height, 1.6);
  // ground
  G.tex.ground = dynTex('ground', 512, (x, s) => {
    x.fillStyle = '#2c2a22'; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { const v = 30 + Math.random() * 40; x.fillStyle = 'rgba(' + v + ',' + (v + 6) + ',' + (v - 8) + ',' + rnd(.2, .6) + ')'; x.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 4, 2 + Math.random() * 4); }
    noise(x, s, 3000, .1);
  });
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, 256, 256); noise(hx, 256, 4000, .4);
  G.tex.groundN = normalFromHeight(height, 1.4);
  // metal / crate
  G.tex.metal = dynTex('metal', 256, (x, s) => { x.fillStyle = '#3d4045'; x.fillRect(0, 0, s, s); for (let i = 0; i < 200; i++) { x.strokeStyle = 'rgba(255,255,255,' + rnd(.02, .08) + ')'; x.beginPath(); const y = Math.random() * s; x.moveTo(0, y); x.lineTo(s, y + rnd(-2, 2)); x.stroke(); } for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(120,70,30,' + rnd(.1, .3) + ')'; x.beginPath(); x.arc(Math.random() * s, Math.random() * s, rnd(2, 10), 0, TAU); x.fill(); } noise(x, s, 1500, .12); });
  G.tex.crate = dynTex('crate', 256, (x, s) => { x.fillStyle = '#5a4326'; x.fillRect(0, 0, s, s); x.strokeStyle = 'rgba(25,15,5,.7)'; x.lineWidth = 6; x.strokeRect(4, 4, s - 8, s - 8); x.beginPath(); x.moveTo(0, 0); x.lineTo(s, s); x.moveTo(s, 0); x.lineTo(0, s); x.stroke(); noise(x, s, 1200, .12); });
  // flashlight cookie
  G.tex.beam = dynTex('beam', 256, (x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,244,214,1)'); g.addColorStop(.4, 'rgba(255,236,190,.8)'); g.addColorStop(.75, 'rgba(200,180,140,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); noise(x, s, 900, .1); });
}
function pbr(name, albedo, normal, rough, metal, u, v) {
  const m = new B.PBRMaterial(name, G.scene);
  m.albedoTexture = albedo; albedo.uScale = u || 1; albedo.vScale = v || 1;
  if (normal) { m.bumpTexture = normal; normal.uScale = u || 1; normal.vScale = v || 1; m.bumpTexture.level = .8; }
  m.roughness = rough; m.metallic = metal;
  m.environmentIntensity = .35;
  m.freeze(); G.mat[name] = m; return m;
}
function buildMaterials() {
  pbr('brick', G.tex.brick, G.tex.brickN, .9, 0, 2, 1);
  pbr('plaster', G.tex.plaster, G.tex.plasterN, .85, 0, 2, 2);
  pbr('wood', G.tex.wood, G.tex.woodN, .7, 0, 1, 1);
  pbr('ground', G.tex.ground, G.tex.groundN, .95, 0, 24, 24);
  pbr('metal', G.tex.metal, null, .4, .8, 1, 1);
  pbr('crate', G.tex.crate, null, .8, 0, 1, 1);
}

/* ================= ГЕОМЕТРИЯ / КОЛЛИЗИИ ================= */
function addWall(x, z, hx, hz, y0, y1) { const w = { x, z, hx, hz, y0, y1, on: true }; G.walls.push(w); return w; }
function box(x, y, z, w, h, d, mat, cast) { const m = B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, G.scene); m.position.set(x, y, z); m.material = mat; m.freezeWorldMatrix(); m.receiveShadows = true; if (cast) G.shadowCasters.push(m); return m; }
function addSurface(s) { G.surfaces.push(s); return s; }
function groundAt(x, z) {
  let h = 0;
  for (const s of G.surfaces) {
    if (Math.abs(x - s.x) > s.hx || Math.abs(z - s.z) > s.hz) continue;
    let t = s.top;
    if (s.type === 'ramp') { const k = clamp(((s.axis === 'x' ? (x - s.x) : (z - s.z)) / (s.axis === 'x' ? s.hx : s.hz) + 1) / 2, 0, 1); t = lerp(s.from, s.to, k); }
    if (t > h) h = t;
  }
  return h;
}
function collide(px, pz, r, py) {
  for (let it = 0; it < 2; it++) for (const w of G.walls) {
    if (!w.on) continue;
    if (py + 1.6 < w.y0 || py > w.y1) continue;
    const dx = px - w.x, dz = pz - w.z;
    const ox = w.hx + r - Math.abs(dx), oz = w.hz + r - Math.abs(dz);
    if (ox > 0 && oz > 0) { if (ox < oz) px = w.x + Math.sign(dx || 1) * (w.hx + r); else pz = w.z + Math.sign(dz || 1) * (w.hz + r); }
  }
  return [px, pz];
}
function segWall(ax, az, bx, bz) {
  for (const w of G.walls) {
    if (!w.on || w.y1 < 1.2) continue;
    const dx = bx - ax, dz = bz - az; let t0 = 0, t1 = 1;
    const p = [-dx, dx, -dz, dz], q = [ax - (w.x - w.hx), (w.x + w.hx) - ax, az - (w.z - w.hz), (w.z + w.hz) - az];
    let ok = true;
    for (let i = 0; i < 4; i++) { if (p[i] === 0) { if (q[i] < 0) { ok = false; break; } } else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; } } }
    if (ok && t0 < t1) return true;
  }
  return false;
}
const los = (a, b, c, d) => !segWall(a, b, c, d);

function buildMap() {
  const rng = G.rng;
  const ground = B.MeshBuilder.CreateGround('ground', { width: 130, height: 130, subdivisions: 2 }, G.scene);
  ground.material = G.mat.ground; ground.receiveShadows = true;
  const N = 13, CS = 4, WH = 3.4, WT = .3, ox = -56, oz = -56;
  const cells = []; for (let i = 0; i < N * N; i++) cells.push({ n: true, e: true, s: true, w: true, v: false });
  const idx = (c, r) => r * N + c;
  const stack = [[0, N - 1]]; cells[idx(0, N - 1)].v = true;
  while (stack.length) {
    const [c, r] = stack[stack.length - 1]; const nb = [];
    if (r > 0 && !cells[idx(c, r - 1)].v) nb.push([c, r - 1, 'n', 's']);
    if (c < N - 1 && !cells[idx(c + 1, r)].v) nb.push([c + 1, r, 'e', 'w']);
    if (r < N - 1 && !cells[idx(c, r + 1)].v) nb.push([c, r + 1, 's', 'n']);
    if (c > 0 && !cells[idx(c - 1, r)].v) nb.push([c - 1, r, 'w', 'e']);
    if (!nb.length) { stack.pop(); continue; }
    const [nc, nr, d, o] = nb[Math.floor(rng() * nb.length)];
    cells[idx(c, r)][d] = false; cells[idx(nc, nr)][o] = false; cells[idx(nc, nr)].v = true; stack.push([nc, nr]);
  }
  for (let i = 0; i < 14; i++) { const c = rndI(1, N - 2), r = rndI(1, N - 2); if (rng() < .5) { cells[idx(c, r)].e = false; cells[idx(c + 1, r)].w = false; } else { cells[idx(c, r)].s = false; cells[idx(c, r + 1)].n = false; } }
  cells[idx(0, N - 1)].e = false;
  const wallMeshes = [];
  const W = (x, z, hx, hz) => { const m = box(x, WH / 2, z, hx * 2, WH, hz * 2, G.mat.brick, true); wallMeshes.push(m); addWall(x, z, hx, hz, 0, WH); };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = ox + c * CS + CS / 2, z = oz + r * CS + CS / 2, cell = cells[idx(c, r)];
    if (cell.n) W(x, z - CS / 2, CS / 2 + WT / 2, WT / 2);
    if (cell.w) W(x - CS / 2, z, WT / 2, CS / 2 + WT / 2);
    if (r === N - 1 && cell.s) W(x, z + CS / 2, CS / 2 + WT / 2, WT / 2);
    if (c === N - 1 && cell.e) W(x + CS / 2, z, WT / 2, CS / 2 + WT / 2);
  }
  // BFS + ворота
  const gateEdges = []; const seen = new Set([idx(0, N - 1)]); const q = [[0, N - 1]];
  while (q.length) { const [c, r] = q.shift(); const cell = cells[idx(c, r)]; const tr = (nc, nr, d) => { if (nc < 0 || nr < 0 || nc >= N || nr >= N) return; if (cell[d]) return; const k = idx(nc, nr); if (seen.has(k)) return; seen.add(k); q.push([nc, nr]); gateEdges.push([c, r, d, nc, nr]); }; tr(c, r - 1, 'n'); tr(c + 1, r, 'e'); tr(c, r + 1, 's'); tr(c - 1, r, 'w'); }
  const chosen = []; for (let i = 6; i < gateEdges.length && chosen.length < 7; i += Math.max(3, Math.floor(gateEdges.length / 9))) chosen.push(gateEdges[i]);
  G.gates = [];
  chosen.forEach((ed, i) => {
    const [c, r, d, nc, nr] = ed; const x = ox + c * CS + CS / 2, z = oz + r * CS + CS / 2;
    let dx = x, dz = z, hx = CS / 2 - .2, hz = WT / 2, rot = 0;
    if (d === 'e') { dx = x + CS / 2; hx = WT / 2; hz = CS / 2 - .2; rot = Math.PI / 2; }
    if (d === 's') dz = z + CS / 2;
    if (d === 'w') { dx = x - CS / 2; hx = WT / 2; hz = CS / 2 - .2; rot = Math.PI / 2; }
    const door = makeDoor(dx, dz, rot, i + 1, false);
    G.gates.push({ door, cell: [c, r], child: [nc, nr], dir: d, index: i });
  });
  // ключи с гарантией проходимости
  const reachable = (openCount) => {
    const blocked = new Set();
    for (let i = openCount; i < G.gates.length; i++) { const g = G.gates[i]; blocked.add(g.cell.join(',') + '|' + g.dir); }
    const vis = new Set([idx(0, N - 1)]); const qq = [[0, N - 1]];
    while (qq.length) { const [c, r] = qq.shift(); const cell = cells[idx(c, r)]; const tr = (nc, nr, d) => { if (nc < 0 || nr < 0 || nc >= N || nr >= N) return; if (cell[d]) return; if (blocked.has([c, r].join(',') + '|' + d)) return; const k = idx(nc, nr); if (vis.has(k)) return; vis.add(k); qq.push([nc, nr]); }; tr(c, r - 1, 'n'); tr(c + 1, r, 'e'); tr(c, r + 1, 's'); tr(c - 1, r, 'w'); }
    return vis;
  };
  G.gates.forEach((g, i) => {
    const vis = reachable(i);
    const cand = [...vis].filter(k => { const c = k % N, r = (k / N) | 0; return !(c === g.child[0] && r === g.child[1]); });
    const k = cand.length ? cand[Math.floor(rng() * cand.length)] : idx(0, N - 1);
    const c = k % N, r = (k / N) | 0;
    makeKey(ox + c * CS + CS / 2, .5, oz + r * CS + CS / 2, i + 1);
  });
  // ключ выхода за последними воротами
  const last = G.gates[G.gates.length - 1];
  const ex = ox + last.child[0] * CS + CS / 2, ez = oz + last.child[1] * CS + CS / 2;
  box(ex, .5, ez, 1, 1, 1, G.mat.metal, true);
  G.exitKeyPickup = makeKey(ex, 1.3, ez, 'exit');
  // поле
  const cratePos = [[8, -8], [12, -14], [30, -20], [40, 8], [14, 20], [36, 30], [24, -34], [46, -34]];
  cratePos.forEach((p, i) => { const h = 1 + (i % 3) * .5; box(p[0], h / 2, p[1], 1.6, h, 1.6, G.mat.crate, true); addWall(p[0], p[1], .8, .8, 0, h); addSurface({ type: 'box', x: p[0], z: p[1], hx: .8, hz: .8, top: h }); if (i < 5) makeContainer(p[0] + 1.8, p[1], i); });
  for (let i = 0; i < 6; i++) { const px = rnd(6, 50), pz = rnd(-50, 50); const m = B.MeshBuilder.CreateCylinder('pil', { height: 4, diameter: 1 }, G.scene); m.position.set(px, 2, pz); m.material = G.mat.plaster; G.shadowCasters.push(m); addWall(px, pz, .5, .5, 0, 4); }
  for (let i = 0; i < 4; i++) { const px = rnd(6, 50), pz = rnd(-50, 50); const m = B.MeshBuilder.CreateSphere('sph', { diameter: 1.4 }, G.scene); m.position.set(px, .7, pz); m.material = G.mat.metal; G.shadowCasters.push(m); addWall(px, pz, .7, .7, 0, 1.4); }
  const sx = 44, sz = -44;
  for (let i = 0; i < 10; i++) { const top = (i + 1) * .3; box(sx, top / 2, sz + i * .8, 3, top, .8, G.mat.wood, true); addSurface({ type: 'box', x: sx, z: sz + i * .8, hx: 1.5, hz: .4, top }); addWall(sx, sz + i * .8, 1.5, .4, 0, top); }
  box(sx, 3.1, sz + 9.5, 6, .2, 4, G.mat.wood, true); addSurface({ type: 'box', x: sx, z: sz + 9.5, hx: 3, hz: 2, top: 3.2 }); addWall(sx, sz + 9.5, 3, 2, 0, 3.2);
  for (let i = 0; i < 4; i++) { box(sx - 3 + i * 2, 3.7, sz + 9.5, .15, 1, 4, G.mat.metal, true); addWall(sx - 3 + i * 2, sz + 9.5, .1, 2, 3.2, 4.2); }
  const ramp = B.MeshBuilder.CreateBox('ramp', { width: 3, height: .2, depth: 8 }, G.scene);
  ramp.position.set(sx - 6, 1.6, sz + 6); ramp.rotation.x = Math.atan2(3.2, 8); ramp.material = G.mat.wood; G.shadowCasters.push(ramp);
  addSurface({ type: 'ramp', x: sx - 6, z: sz + 6, hx: 1.5, hz: 4, from: 0, to: 3.2, axis: 'z' });
  makeMirror(20, -20, 0); makeMirror(-30, 20, Math.PI / 2);
  for (let i = 0; i < 12; i++) makeCoin(rnd(6, 50), rnd(-50, 50));
  for (let i = 0; i < 4; i++) makeBattery(rnd(6, 50), rnd(-50, 50));
  makeNote(10, 6, 'Записка I: «Он слышит бег. Иди медленно.»');
  makeNote(34, -8, 'Записка II: «Свет в глаза — и он отступит. Но батарея не вечна.»');
  makeNote(-46, 40, 'Записка III: «В зеркале он видит себя и исчезает. Не злоупотребляй.»');
  G.exitDoor = makeDoor(20, 56, 0, 99, true);
  try { const merged = B.Mesh.MergeMeshes(wallMeshes, true, true, undefined, false, true); if (merged) { merged.material = G.mat.brick; merged.freezeWorldMatrix(); merged.receiveShadows = true; G.shadowCasters.push(merged); } } catch (x) {}
  G.maze = { N, CS, ox, oz, cells };
}
function makeDoor(x, z, rot, keyId, isExit) {
  const pivot = new B.TransformNode('doorP', G.scene); pivot.position.set(x, 0, z); pivot.rotation.y = rot;
  const w = isExit ? 2.4 : 1.8, h = 3;
  const leaf = B.MeshBuilder.CreateBox('door', { width: w, height: h, depth: .12 }, G.scene);
  leaf.position.set(w / 2, h / 2, 0); leaf.parent = pivot; leaf.material = G.mat.wood; G.shadowCasters.push(leaf);
  const handle = B.MeshBuilder.CreateSphere('dh', { diameter: .12 }, G.scene); handle.position.set(w - .2, 1.4, .1); handle.parent = pivot; handle.material = G.mat.metal;
  const wall = addWall(x, z, rot ? .1 : w / 2, rot ? w / 2 : .1, 0, h);
  const d = { x, z, rot, keyId, isExit, pivot, leaf, wall, open: false, unlocked: false, angle: 0, target: 0 };
  if (isExit) { const sign = B.MeshBuilder.CreatePlane('exitSign', { width: 2, height: .6 }, G.scene); sign.position.set(x, 3.4, z - .1); const sm = new B.StandardMaterial('es', G.scene); sm.emissiveColor = new B.Color3(.7, .05, .05); sm.disableLighting = true; sign.material = sm; }
  G.doors.push(d); G.interact.push({ mesh: leaf, kind: 'door', ref: d });
  return d;
}
function makeContainer(x, z, i) { const m = box(x, .5, z, 1.2, 1, 1.2, G.mat.crate, true); const c = { x, z, mesh: m, opened: false, content: i % 2 === 0 ? 'coin' : 'battery' }; G.containers.push(c); G.interact.push({ mesh: m, kind: 'container', ref: c }); addWall(x, z, .6, .6, 0, 1); }
function makeMirror(x, z, rot) {
  box(x, 1.5, z, rot ? .1 : 1.6, 3, rot ? 1.6 : .1, G.mat.wood, true);
  const glass = B.MeshBuilder.CreatePlane('mirror', { width: 1.4, height: 2.6 }, G.scene);
  glass.position.set(x + (rot ? .06 : 0), 1.5, z + (rot ? 0 : .06)); glass.rotation.y = rot ? Math.PI / 2 : 0;
  const gm = new B.PBRMaterial('mir', G.scene); gm.albedoColor = new B.Color3(.6, .7, .8); gm.metallic = 1; gm.roughness = .05; gm.environmentIntensity = 1; glass.material = gm;
  const m = { x, z, rot, glass, uses: 0, broken: false };
  G.mirrors.push(m); G.interact.push({ mesh: glass, kind: 'mirror', ref: m });
  addWall(x, z, rot ? .1 : .8, rot ? .8 : .1, 0, 3);
}
function emissiveMat(name, col) { const m = new B.StandardMaterial(name, G.scene); m.emissiveColor = col; m.diffuseColor = col.scale(.6); m.disableLighting = false; return m; }
function makeKey(x, y, z, kind) { const m = B.MeshBuilder.CreateBox('key', { width: .3, height: .1, depth: .12 }, G.scene); m.position.set(x, y, z); m.material = emissiveMat('keyM', kind === 'exit' ? new B.Color3(.9, .5, .1) : new B.Color3(.9, .8, .2)); const p = { x, y, z, mesh: m, kind, taken: false, t: rnd(0, TAU) }; G.pickups.push(p); return p; }
function makeCoin(x, z) { const m = B.MeshBuilder.CreateCylinder('coin', { height: .05, diameter: .3 }, G.scene); m.position.set(x, .4, z); m.material = emissiveMat('coinM', new B.Color3(.8, .7, .1)); G.pickups.push({ x, y: .4, z, mesh: m, kind: 'coin', taken: false, t: rnd(0, TAU) }); }
function makeBattery(x, z) { const m = B.MeshBuilder.CreateBox('bat', { width: .15, height: .3, depth: .15 }, G.scene); m.position.set(x, .3, z); m.material = emissiveMat('batM', new B.Color3(.1, .7, .3)); G.pickups.push({ x, y: .3, z, mesh: m, kind: 'battery', taken: false, t: rnd(0, TAU) }); }
function makeNote(x, z, text) { const m = B.MeshBuilder.CreatePlane('note', { width: .4, height: .5 }, G.scene); m.position.set(x, 1.2, z); m.material = emissiveMat('noteM', new B.Color3(.7, .7, .6)); G.pickups.push({ x, y: 1.2, z, mesh: m, kind: 'note', text, taken: false, t: rnd(0, TAU) }); }

/* ================= ВОЛАНД / ФОНАРЬ ================= */
function buildVoland() {
  const root = new B.TransformNode('voland', G.scene);
  const coat = new B.PBRMaterial('coat', G.scene); coat.albedoColor = new B.Color3(.04, .04, .06); coat.roughness = .8; coat.metallic = 0;
  const body = B.MeshBuilder.CreateCylinder('vbody', { height: 1.5, diameterTop: .5, diameterBottom: .8 }, G.scene); body.position.y = 1; body.parent = root; body.material = coat;
  const head = B.MeshBuilder.CreateSphere('vhead', { diameter: .42 }, G.scene); head.position.y = 1.95; head.parent = root; head.material = coat;
  const face = B.MeshBuilder.CreatePlane('vface', { width: .34, height: .4 }, G.scene); face.position.set(0, 1.95, .2); face.parent = root;
  const fm = new B.StandardMaterial('vfaceM', G.scene);
  const ft = new B.Texture(assetURL('voland_portrait', './Текстуры/Воланд/Воланд.png'), G.scene, true, false);
  fm.diffuseTexture = ft; fm.emissiveTexture = ft; fm.emissiveColor = new B.Color3(.5, .5, .5); face.material = fm;
  const eye = emissiveMat('eye', new B.Color3(1, .1, .1));
  const e1 = B.MeshBuilder.CreateSphere('e1', { diameter: .06 }, G.scene); e1.position.set(-.09, 2, .2); e1.parent = root; e1.material = eye;
  const e2 = e1.clone('e2'); e2.position.x = .09; e2.parent = root;
  const a1 = B.MeshBuilder.CreateCylinder('a1', { height: .9, diameter: .12 }, G.scene); a1.position.set(-.35, 1.2, 0); a1.parent = root; a1.material = coat;
  const a2 = a1.clone('a2'); a2.position.x = .35; a2.parent = root;
  root.position.set(G.vol.x, 0, G.vol.z);
  G.vol.root = root; G.vol.parts = { body, head, face, e1, e2, a1, a2 };
  G.shadowCasters.push(body, head);
}
function buildFlash() {
  G.flashLight = new B.SpotLight('flash', new B.Vector3(0, 1.7, 0), new B.Vector3(0, 0, 1), .62, 24, G.scene);
  G.flashLight.intensity = 0; G.flashLight.diffuse = new B.Color3(1, .93, .78);
  G.flashLight.projectionTexture = G.tex.beam;
  G.flashLight.range = 40;
  const cone = B.MeshBuilder.CreateCylinder('cone', { height: 9, diameterTop: .12, diameterBottom: 4.4, tessellation: 24 }, G.scene);
  const cm = new B.StandardMaterial('coneM', G.scene); cm.emissiveColor = new B.Color3(.5, .45, .3); cm.alpha = .05; cm.disableLighting = true; cm.backFaceCulling = false; cone.material = cm;
  cone.rotation.x = Math.PI / 2; cone.position.z = 4.5;
  const par = new B.TransformNode('coneP', G.scene); cone.parent = par;
  G.flashCone = cone; G.flashParent = par;
  // пыль в луче
  try {
    const ps = G.dust = new B.ParticleSystem('dust', 300, G.scene);
    ps.particleTexture = G.tex.beam;
    ps.emitter = G.cam;
    ps.minEmitBox = new B.Vector3(-.3, -.2, 1); ps.maxEmitBox = new B.Vector3(.3, .2, 6);
    ps.color1 = new B.Color4(1, .95, .8, .12); ps.color2 = new B.Color4(1, .9, .7, .06); ps.colorDead = new B.Color4(0, 0, 0, 0);
    ps.minSize = .02; ps.maxSize = .06; ps.minLifeTime = 1; ps.maxLifeTime = 3;
    ps.emitRate = 60; ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    ps.direction1 = new B.Vector3(-.1, -.05, .3); ps.direction2 = new B.Vector3(.1, .05, .6);
    ps.minEmitPower = .1; ps.maxEmitPower = .3; ps.updateSpeed = .01;
    ps.start();
  } catch (x) { G.dust = null; }
}
function buildLights() {
  G.hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), G.scene);
  G.hemi.intensity = .12; G.hemi.diffuse = new B.Color3(.5, .55, .7); G.hemi.groundColor = new B.Color3(.05, .05, .06);
  G.moon = new B.DirectionalLight('moon', new B.Vector3(-.4, -1, .3), G.scene);
  G.moon.intensity = .1; G.moon.diffuse = new B.Color3(.5, .6, .9);
  // точечные лампы-акценты
  const lampPts = [[20, 3, 40], [-30, 3, -30], [44, 4, -34]];
  lampPts.forEach((p, i) => { const l = new B.PointLight('lamp' + i, new B.Vector3(p[0], p[1], p[2]), G.scene); l.intensity = .5; l.diffuse = new B.Color3(1, .6, .3); l.range = 14; const bulb = B.MeshBuilder.CreateSphere('bulb' + i, { diameter: .2 }, G.scene); bulb.position.set(p[0], p[1], p[2]); bulb.material = emissiveMat('bulbM' + i, new B.Color3(1, .7, .4)); });
}

/* ================= ВОЛАНД ИИ ================= */
function volPlaceFar() {
  const pts = [[-50, -50], [-50, 40], [46, -46], [-20, -50]];
  let best = pts[0], bd = -1;
  for (const p of pts) { const d = Math.hypot(p[0] - G.pl.x, p[1] - G.pl.z); if (d > bd) { bd = d; best = p; } }
  G.vol.x = best[0]; G.vol.z = best[1]; G.vol.state = 'patrol'; G.vol.target = null; G.vol.vanishCd = 6;
}
function volVanish(scream) { if (scream) snd('voland_scream', { volume: .9 }); volPlaceFar(); G.vol.scareT = rnd(9, 16) / G.D.scare; }
function startChase() { if (G.vol.state === 'chase') return; G.vol.state = 'chase'; G.vol.lastSeen = { x: G.pl.x, z: G.pl.z }; if (!G.chaseSrc) G.chaseSrc = music('chase', { volume: .8 }); snd('voland_scream', { volume: .7 }); G.pl.pulse = Math.min(200, G.pl.pulse + 30); }
function endChase() { G.vol.state = 'patrol'; G.vol.target = null; stopSrc(G.chaseSrc); G.chaseSrc = null; }
function doScare() {
  const p = G.pl, v = G.vol;
  const kind = pick(['behind', 'corner', 'dash']);
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  if (kind === 'behind') { v.x = p.x - fx * 2.4; v.z = p.z - fz * 2.4; v.scareKind = 'behind'; v.scareLife = 3; }
  else if (kind === 'corner') { v.x = p.x + fx * 8 + fz * 3; v.z = p.z + fz * 8 - fx * 3; v.scareKind = 'corner'; v.scareLife = 1.3; }
  else { v.x = p.x + fx * 7 - fz * 5; v.z = p.z + fz * 7 + fx * 5; v.scareKind = 'dash'; v.scareLife = .7; v.dashX = fz; v.dashZ = -fx; }
  v.y = groundAt(v.x, v.z); v.root.position.set(v.x, v.y, v.z);
  snd(pick(['scream_1', 'scream_2', 'scream_3', 'scream_4']), { volume: .8 });
  snd('pain', { volume: .6 });
  p.pulse = Math.min(200, p.pulse + rnd(24, 40)); p.hp -= 6;
  flashScreen();
  if (p.pulse > 150 || p.stam < 25) spawnHalluc();
}
function updateScare(dt) {
  const v = G.vol, p = G.pl; if (!v.scareKind) return;
  v.scareLife -= dt;
  if (v.scareKind === 'dash') { v.x += v.dashX * 14 * dt; v.z += v.dashZ * 14 * dt; v.root.position.set(v.x, groundAt(v.x, v.z), v.z); }
  if (v.scareKind === 'behind') { const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); const dx = v.x - p.x, dz = v.z - p.z, d = Math.hypot(dx, dz) || 1; if (fx * dx / d + fz * dz / d > .4) { v.scareKind = null; volVanish(true); return; } }
  if (v.scareLife <= 0) { v.scareKind = null; volVanish(false); }
}
function spawnHalluc() {
  const m = B.MeshBuilder.CreatePlane('hal', { width: .6, height: 1.9 }, G.scene);
  const mm = new B.StandardMaterial('halM', G.scene); mm.emissiveColor = new B.Color3(.3, .05, .05); mm.alpha = .5; mm.disableLighting = true; m.material = mm;
  const a = rnd(0, TAU); m.position.set(G.pl.x + Math.sin(a) * 6, 1, G.pl.z + Math.cos(a) * 6);
  m.billboardMode = B.Mesh.BILLBOARDMODE_Y;
  G.halluc.push({ m, life: .8 });
}
function updateVoland(dt) {
  const v = G.vol, p = G.pl;
  if (v.vanishCd > 0) v.vanishCd -= dt;
  const dist = Math.hypot(v.x - p.x, v.z - p.z);
  const see = dist < G.D.see && los(v.x, v.z, p.x, p.z);
  if (p.flash && p.bat > 0 && v.vanishCd <= 0 && dist < 20 && see) {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const dx = (v.x - p.x) / dist, dz = (v.z - p.z) / dist;
    if (fx * dx + fz * dz > .82) { v.blindT += dt; if (v.blindT > .5) { v.blindT = 0; p.bat = Math.max(0, p.bat - 12); volVanish(true); toast('Воланд ослеплён и отступил'); } }
    else v.blindT = 0;
  } else v.blindT = 0;
  if (v.state === 'chase') {
    if (see) v.lastSeen = { x: p.x, z: p.z };
    const t = see ? { x: p.x, z: p.z } : v.lastSeen;
    if (t) {
      const dx = t.x - v.x, dz = t.z - v.z, d = Math.hypot(dx, dz);
      const spd = G.D.chase * (1 + .3 * (p.doors / 8));
      if (d > .4) { v.yaw = Math.atan2(dx, dz); const [nx, nz] = collide(v.x + dx / d * spd * dt, v.z + dz / d * spd * dt, .4, v.y); v.x = nx; v.z = nz; }
      else if (!see) { v.wait += dt; if (v.wait > 1.4) { v.wait = 0; endChase(); } }
    }
    if (dist < 1.0) return die('voland');
    p.hp -= 2 * dt; p.pulse = Math.min(200, p.pulse + 20 * dt);
  } else {
    if (!v.target || Math.hypot(v.target.x - v.x, v.target.z - v.z) < 1.5) {
      const m = G.maze; const c = rndI(0, m.N - 1), r = rndI(0, m.N - 1);
      v.target = Math.random() < .6 ? { x: m.ox + c * m.CS + 2, z: m.oz + r * m.CS + 2 } : { x: rnd(6, 50), z: rnd(-50, 50) };
    }
    const dx = v.target.x - v.x, dz = v.target.z - v.z, d = Math.hypot(dx, dz) || 1;
    v.yaw = Math.atan2(dx, dz);
    const spd = 2.2 * G.D.spd * (1 + .3 * (p.doors / 8));
    const [nx, nz] = collide(v.x + dx / d * spd * dt, v.z + dz / d * spd * dt, .4, v.y); v.x = nx; v.z = nz;
    if (see && dist < G.D.see && v.vanishCd <= 0) startChase();
    v.scareT -= dt;
    if (v.scareT <= 0 && dist > 10 && v.vanishCd <= 0) { v.scareT = rnd(11, 20) / G.D.scare; doScare(); }
  }
  v.y = groundAt(v.x, v.z);
  v.root.position.set(v.x, v.y, v.z); v.root.rotation.y = v.yaw;
  const t = G.time;
  v.parts.body.position.y = 1 + Math.sin(t * 6) * .04;
  v.parts.a1.rotation.x = Math.sin(t * 6) * .4; v.parts.a2.rotation.x = -Math.sin(t * 6) * .4;
  v.parts.head.rotation.y = Math.sin(t * 1.3) * .2;
}

/* ================= ИГРОК ================= */
function updatePlayer(dt) {
  const p = G.pl, inp = G.input;
  const bad = p.stam < 25 || p.pulse > 150;
  let mx = inp.mx, mz = inp.mz; const mag = Math.hypot(mx, mz); if (mag > 1) { mx /= mag; mz /= mag; }
  const running = inp.run && !p.crouch && mag > .1 && p.stam > 2;
  let spd = p.crouch ? 1.6 : running ? 5.4 : 3.2; if (bad) spd *= .8;
  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
  const vx = (mx * cy + mz * sy) * spd, vz = (-mx * sy + mz * cy) * spd;
  const [nx, nz] = collide(p.x + vx * dt, p.z + vz * dt, .4, p.y);
  p.x = nx; p.z = nz;
  const g = groundAt(p.x, p.z);
  if (p.y > g + .02) { p.vy -= 18 * dt; p.y += p.vy * dt; if (p.y <= g) { if (p.vy < -6) { snd('fall', { volume: .5 }); p.land = 1; } p.y = g; p.vy = 0; } }
  else { p.y = g; p.vy = 0; }
  if (running) { p.stam = Math.max(0, p.stam - (bad ? 24 : 18) * dt); p.pulse = Math.min(200, p.pulse + (bad ? 34 : 22) * dt); }
  else { const rec = mag > .1 ? 8 : 14; p.stam = Math.min(100, p.stam + rec * (bad ? .6 : 1) * dt); p.pulse = Math.max(70, p.pulse - (mag > .1 ? 10 : 18) * dt); }
  if (G.vol.state !== 'chase') p.hp = Math.min(p.maxHp, p.hp + 1 * dt);
  if (p.pulse > 175) p.heartDanger += dt; else p.heartDanger = Math.max(0, p.heartDanger - dt * 2);
  if (p.heartDanger > 4 || p.hp <= 0) return die('heart');
  if (p.flash) { p.bat = Math.max(0, p.bat - 1.6 * dt); if (p.bat <= 0) setFlash(false); }
  // шаги
  const moved = Math.hypot(vx, vz) * dt; p.stepAcc += moved;
  const stepLen = p.crouch ? 1.4 : running ? 1.1 : 1.5;
  if (p.stepAcc > stepLen && mag > .1) { p.stepAcc = 0; snd('step_' + rndI(1, 14), { volume: p.crouch ? .3 : running ? .8 : .5 }); }
  // дыхание
  if (p.stam < 30 && !G.breathOn) { G.breathOn = true; G.breathSrc = music('breath', { volume: .5 }); }
  else if (p.stam >= 40 && G.breathOn) { G.breathOn = false; stopSrc(G.breathSrc); G.breathSrc = null; }
  // камера
  p.bob += dt * (running ? 11 : 7);
  const eye = p.crouch ? 1.05 : 1.7;
  p.land = Math.max(0, p.land - dt * 3);
  G.cam.position.set(p.x, p.y + eye + Math.sin(p.bob) * (running ? .05 : .02) - p.land * .12, p.z);
  G.cam.rotation.y = p.yaw; G.cam.rotation.x = p.pitch + p.land * .1;
  G.cam.rotation.z = bad ? Math.sin(G.time * 3) * .012 : (mx * .01);
  // фонарь со sway
  G.flashSway.x = lerp(G.flashSway.x, inp.mx * .06, dt * 6);
  G.flashSway.y = lerp(G.flashSway.y, inp.mz * .04, dt * 6);
  if (G.flashLight) {
    G.flashLight.position.copyFrom(G.cam.position);
    const yaw = p.yaw + G.flashSway.x, pitch = p.pitch + G.flashSway.y;
    G.flashLight.direction = new B.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const flick = p.bat < 20 ? (Math.random() < .1 ? .4 : 1) : 1;
    G.flashLight.intensity = p.flash ? 2.6 * flick : 0;
  }
  if (G.flashParent) { G.flashParent.position.copyFrom(G.cam.position); G.flashParent.rotation.set(p.pitch + G.flashSway.y, p.yaw + G.flashSway.x, 0); G.flashCone.setEnabled(p.flash); }
  if (G.dust) { if (p.flash) G.dust.start(); else G.dust.stop(); }
  // подбор
  for (const pk of G.pickups) {
    if (pk.taken) continue;
    pk.t += dt; pk.mesh.position.y = pk.y + Math.sin(pk.t * 2) * .06; pk.mesh.rotation.y += dt * 1.5;
    if (Math.hypot(pk.x - p.x, pk.z - p.z) < 1.1 && Math.abs(pk.y - p.y) < 2) {
      pk.taken = true; pk.mesh.dispose();
      if (pk.kind === 'coin') { p.coins++; snd('coin'); toast('+1 монета'); }
      else if (pk.kind === 'battery') { p.bat = Math.min(100, p.bat + 40); snd('key_take_1'); toast('Батарея +40%'); }
      else if (pk.kind === 'note') { p.notes++; snd('keys_take'); toast(pk.text, 4200); }
      else if (pk.kind === 'exit') { p.exitKey = true; snd('key_exit_take_1'); toast('Ключ от выхода получен! Найди дверь EXIT.'); }
      else { p.keys++; snd('key_take_1'); toast('Ключ ' + pk.kind); }
    }
  }
}
function setFlash(on) { G.pl.flash = on; snd(on ? 'flashlight_on' : 'flashlight_off'); if (G.ui.flashBtn) G.ui.flashBtn.classList.toggle('on', on); }

/* ================= ВЗАИМОДЕЙСТВИЕ ================= */
function findInteract() {
  const ray = G.cam.getForwardRay(3.4);
  const hit = G.scene.pickWithRay(ray, m => G.interact.some(i => i.mesh === m));
  if (hit && hit.hit) { const it = G.interact.find(i => i.mesh === hit.pickedMesh); if (it) return it; }
  return null;
}
function interactState(it) {
  if (!it) return 'idle';
  if (it.kind === 'door') { const d = it.ref; if (d.isExit) return G.pl.exitKey ? 'ok' : 'locked'; if (d.open) return 'idle'; return (G.pl.keys > 0 || d.unlocked) ? 'ok' : 'locked'; }
  if (it.kind === 'container') return it.ref.opened ? 'idle' : 'ok';
  if (it.kind === 'mirror') return it.ref.broken ? 'locked' : 'ok';
  return 'ok';
}
function doInteract() {
  const it = findInteract(); if (!it) return;
  const st = interactState(it);
  if (it.kind === 'door') {
    const d = it.ref;
    if (d.open) { d.target = 0; d.open = false; d.wall.on = true; snd('door_close_' + rndI(1, 2)); return; }
    if (st === 'locked') { snd('door_locked_' + rndI(1, 4)); toast(d.isExit ? 'Нужен ключ от выхода' : 'Заперто. Нужен ключ.'); return; }
    if (d.isExit) { if (!G.pl.exitKey) return; snd('lock_open'); win(); return; }
    if (!d.unlocked) { if (G.pl.keys > 0) { G.pl.keys--; d.unlocked = true; snd('lock_open'); } else { snd('door_locked_' + rndI(1, 4)); return; } }
    d.open = true; d.target = 1.5; d.wall.on = false; G.pl.doors++; snd('door_open_1');
    if (Math.random() < .3 * G.D.scare) { const v = G.vol; v.x = d.x + Math.sin(d.rot) * 1.2; v.z = d.z + Math.cos(d.rot) * 1.2; v.scareKind = 'corner'; v.scareLife = .8; snd(pick(['scream_1', 'scream_2']), { volume: .7 }); G.pl.pulse += 25; flashScreen(); }
  } else if (it.kind === 'container') {
    const c = it.ref; if (c.opened) return; c.opened = true; snd('keys_take');
    if (c.content === 'coin') { G.pl.coins++; snd('coin'); toast('+1 монета'); } else { G.pl.bat = Math.min(100, G.pl.bat + 30); toast('Батарея +30%'); }
  } else if (it.kind === 'mirror') {
    const m = it.ref; if (m.broken) return;
    const v = G.vol; const d = Math.hypot(v.x - m.x, v.z - m.z);
    if (d < 22 && los(m.x, m.z, v.x, v.z)) { volVanish(true); toast('Воланд увидел себя и исчез'); m.uses++; if (m.uses >= 3) { m.broken = true; m.glass.material.roughness = .6; snd('break_1'); toast('Зеркало разбилось'); } }
    else { toast('В зеркале никого нет'); snd('btn_click'); }
  }
}

/* ================= HUD ================= */
function buildHUD() {
  const r = G.root;
  const hud = document.createElement('div'); hud.id = 'g-hud';
  hud.innerHTML = `
    <div id="g-health"><div id="g-health-bg"></div><div id="g-health-fill"></div></div>
    <div id="g-info"></div>
    <button id="g-pause" type="button">❚❚</button>
    <div id="g-reticle"><i></i></div>
    <div id="g-hint"></div>
    <div id="g-stick"><i></i></div>
    <div id="g-btns">
      <button id="g-flash" type="button">🔦</button>
      <button id="g-crouch" type="button">⬇</button>
      <button id="g-use" type="button">✋</button>
    </div>
    <div id="g-toast"></div>
    <div id="g-vign"></div><div id="g-flashfx"></div><div id="g-blur"></div>`;
  r.appendChild(hud);
  const panel = document.createElement('div'); panel.id = 'g-pausepanel';
  panel.innerHTML = `<div class="pp-box"><div class="pp-title">ПАУЗА</div><div class="pp-info" id="pp-info"></div><button class="pp-btn" id="pp-resume">Вернуться в игру</button><button class="pp-btn ghost" id="pp-exit">Выйти в меню</button></div>`;
  r.appendChild(panel);
  const death = document.createElement('div'); death.id = 'g-death'; death.innerHTML = '<img id="g-goodnight" alt="">'; r.appendChild(death);
  const res = document.createElement('div'); res.id = 'g-results';
  res.innerHTML = `<div class="pp-box"><div class="pp-title" id="res-title"></div><div class="pp-info" id="res-info"></div><button class="pp-btn" id="res-menu">В меню</button><button class="pp-btn ghost" id="res-retry">Новая игра</button></div>`;
  r.appendChild(res);
  G.ui.hud = hud; G.ui.health = hud.querySelector('#g-health-fill'); G.ui.info = hud.querySelector('#g-info');
  G.ui.reticle = hud.querySelector('#g-reticle'); G.ui.hint = hud.querySelector('#g-hint'); G.ui.stick = hud.querySelector('#g-stick');
  G.ui.flashBtn = hud.querySelector('#g-flash'); G.ui.crouchBtn = hud.querySelector('#g-crouch'); G.ui.useBtn = hud.querySelector('#g-use');
  G.ui.toast = hud.querySelector('#g-toast'); G.ui.pause = hud.querySelector('#g-pause'); G.ui.panel = panel; G.ui.ppInfo = panel.querySelector('#pp-info');
  G.ui.death = death; G.ui.goodnight = death.querySelector('#g-goodnight'); G.ui.results = res; G.ui.resTitle = res.querySelector('#res-title'); G.ui.resInfo = res.querySelector('#res-info');
  G.ui.vign = hud.querySelector('#g-vign'); G.ui.flashfx = hud.querySelector('#g-flashfx'); G.ui.blur = hud.querySelector('#g-blur'); G.ui.stage = r.querySelector('#g-stage');
  hud.querySelector('#g-health-bg').style.backgroundImage = 'url("' + assetURL('health_bg', './Текстуры/Здоровье/Здоровье фон.png') + '")';
  G.ui.health.style.backgroundImage = 'url("' + assetURL('health', './Текстуры/Здоровье/Здоровье.png') + '")';
  G.ui.goodnight.src = assetURL('good_night', './Текстуры/Игра/Good night!.png');
  const on = (t, e, f, o) => { t.addEventListener(e, f, o); G.listeners.push([t, e, f, o]); };
  on(window, 'keydown', e => { if (e.repeat) return; G.input.keys[e.code] = true; if (e.code === 'Escape') togglePause(); if (e.code === 'KeyF') setFlash(!G.pl.flash); if (e.code === 'KeyC' || e.code === 'ControlLeft') toggleCrouch(); if (e.code === 'KeyE' || e.code === 'Space') { doInteract(); e.preventDefault(); } axis(); });
  on(window, 'keyup', e => { G.input.keys[e.code] = false; axis(); });
  on(G.canvas, 'pointerdown', e => { if (e.pointerType === 'mouse' && !document.pointerLockElement) { try { G.canvas.requestPointerLock(); } catch (x) {} } });
  on(window, 'pointermove', e => {
    if (document.pointerLockElement === G.canvas) { G.pl.yaw += e.movementX * .0022; G.pl.pitch = clamp(G.pl.pitch + e.movementY * .0022, -1.4, 1.4); }
    else if (e.pointerId === G.input.lookId) { const dx = e.clientX - G.input.lx, dy = e.clientY - G.input.ly; G.input.lx = e.clientX; G.input.ly = e.clientY; G.pl.yaw += dx * .005; G.pl.pitch = clamp(G.pl.pitch + dy * .005, -1.4, 1.4); }
  });
  on(window, 'pointerdown', e => { if (e.pointerType !== 'mouse' && e.clientX > innerWidth * .4 && !G.paused && G.state === 'play') { G.input.lookId = e.pointerId; G.input.lx = e.clientX; G.input.ly = e.clientY; } });
  on(window, 'pointerup', e => { if (e.pointerId === G.input.lookId) G.input.lookId = null; if (e.pointerId === G.input.stickId) { G.input.stickId = null; G.input.mx = 0; G.input.mz = 0; G.ui.stick.firstElementChild.style.transform = ''; } });
  const stick = G.ui.stick;
  const upd = e => { const rc = stick.getBoundingClientRect(); let dx = (e.clientX - rc.left - rc.width / 2) / (rc.width / 2), dy = (e.clientY - rc.top - rc.height / 2) / (rc.height / 2); const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } G.input.mx = dx; G.input.mz = -dy; stick.firstElementChild.style.transform = 'translate(' + dx * 30 + 'px,' + dy * 30 + 'px)'; };
  on(stick, 'pointerdown', e => { e.stopPropagation(); e.preventDefault(); G.input.stickId = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (x) {} upd(e); });
  on(stick, 'pointermove', e => { if (G.input.stickId === e.pointerId) upd(e); });
  on(G.ui.flashBtn, 'click', () => setFlash(!G.pl.flash));
  on(G.ui.crouchBtn, 'click', toggleCrouch);
  on(G.ui.useBtn, 'click', doInteract);
  on(G.ui.pause, 'click', togglePause);
  on(panel.querySelector('#pp-resume'), 'click', togglePause);
  on(panel.querySelector('#pp-exit'), 'click', () => { saveGame(); exitToMenu(); });
  on(res.querySelector('#res-menu'), 'click', exitToMenu);
  on(res.querySelector('#res-retry'), 'click', () => { try { localStorage.removeItem(SAVE_KEY); } catch (x) {} Game.start(Object.assign({}, G.opts, { seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, resume: false, eraseSave: true })); });
  on(window, 'resize', () => { if (G.eng) G.eng.resize(); applyQuality(); });
  on(document, 'visibilitychange', () => { if (document.hidden && G.state === 'play' && !G.paused) togglePause(); });
  setFlash(true);
}
function axis() { const k = G.input.keys; if (G.input.stickId == null) { G.input.mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0); G.input.mz = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0); } G.input.run = !!(k.ShiftLeft || k.ShiftRight); }
function toggleCrouch() { G.pl.crouch = !G.pl.crouch; G.ui.crouchBtn.classList.toggle('on', G.pl.crouch); }
let toastT = null;
function toast(t, ms) { const e = G.ui.toast; e.textContent = t; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), ms || 2200); }
function flashScreen() { const e = G.ui.flashfx; e.style.opacity = .8; setTimeout(() => e.style.opacity = 0, 120); }
function updateHUD() {
  const p = G.pl;
  G.ui.health.style.width = clamp(p.hp / p.maxHp * 100, 0, 100) + '%';
  G.ui.info.textContent = 'АКТ 1 · КЛЮЧИ ' + p.keys + ' · ДВЕРИ ' + p.doors + '/8 · ' + G.D.label + (p.exitKey ? ' · 🔑ВЫХОД' : '');
  const it = findInteract(); const st = interactState(it);
  G.ui.reticle.className = st;
  G.ui.hint.textContent = it ? (it.kind === 'door' ? (st === 'locked' ? 'Заперто' : it.ref.open ? 'Закрыть' : 'Открыть') : it.kind === 'container' ? (it.ref.opened ? 'Пусто' : 'Обыскать') : it.kind === 'mirror' ? (it.ref.broken ? 'Разбито' : 'Зеркало') : '') : '';
  const bad = p.stam < 25 || p.pulse > 150;
  G.ui.blur.style.opacity = bad ? .5 : 0;
  G.ui.vign.style.opacity = clamp((p.pulse - 100) / 100, 0, .8);
}

/* ================= ПАУЗА / СМЕРТЬ / ПОБЕДА / СОХРАНЕНИЕ ================= */
function togglePause() {
  if (G.state !== 'play') return;
  G.paused = !G.paused; G.timeScale = G.paused ? .25 : 1;
  G.ui.stage.classList.toggle('gray', G.paused);
  G.ui.hud.style.display = G.paused ? 'none' : '';
  G.ui.panel.classList.toggle('show', G.paused);
  const e = eng();
  if (G.paused) {
    G.ui.ppInfo.innerHTML = 'Время: ' + fmtTime(G.time) + '<br>Ключи: ' + G.pl.keys + ' · Двери: ' + G.pl.doors + '/8<br>Монеты: ' + G.pl.coins + ' · Записки: ' + G.pl.notes + '<br>Сложность: ' + G.D.label + '<br>Пульс: ' + Math.round(G.pl.pulse) + ' · Батарея: ' + Math.round(G.pl.bat) + '%';
    if (e) { try { e.setMasterVolume('music', .25); e.setMasterVolume('effects', .4); } catch (x) {} }
    saveGame();
  } else { if (e) { try { e.setMasterVolume('music', .85); e.setMasterVolume('effects', 1.25); } catch (x) {} } applyQuality(); }
  snd('btn_click');
}
function die(cause) {
  if (G.state !== 'play') return;
  G.state = 'dying'; G.deathCause = cause; G.deathT0 = G.time;
  try { localStorage.removeItem(SAVE_KEY); } catch (x) {}
  stopSrc(G.chaseSrc); G.chaseSrc = null; stopSrc(G.breathSrc); G.breathSrc = null;
  G.ui.hud.style.display = 'none'; G.ui.stage.classList.add('gray');
  snd('fall'); snd('crash');
  const lose = music('lose_theme', { loop: false, volume: .9 }); G.loseSrc = lose;
  const dur = 6;
  setTimeout(() => G.ui.death.classList.add('show'), 900);
  setTimeout(() => showResults(false), 900 + dur * 1000 + 400);
}
function win() {
  if (G.state !== 'play') return;
  G.state = 'win';
  try { localStorage.removeItem(SAVE_KEY); } catch (x) {}
  stopSrc(G.chaseSrc); G.chaseSrc = null;
  snd('key_exit_take_1');
  G.ui.hud.style.display = 'none'; G.ui.stage.classList.add('gray');
  setTimeout(() => showResults(true), 1200);
}
function showResults(won) {
  if (G.resultsShown) return; G.resultsShown = true;
  G.ui.death.classList.remove('show');
  const p = G.pl;
  G.ui.resTitle.textContent = won ? 'ТЫ СВОБОДЕН' : (G.deathCause === 'heart' ? 'СЕРДЦЕ НЕ ВЫДЕРЖАЛО' : 'ВОЛАНД НАСТИГ ТЕБЯ');
  G.ui.resInfo.innerHTML = 'Время: ' + fmtTime(G.time) + '<br>Двери: ' + p.doors + '/8 · Ключи: ' + p.keys + '<br>Монеты: ' + p.coins + ' · Записки: ' + p.notes + '/3<br>Сложность: ' + G.D.label + '<br>Итог: ' + (won ? 'ПОБЕГ' : 'ПОРАЖЕНИЕ');
  G.ui.results.classList.add('show');
}
function exitToMenu() { Game.stop(); import('./menu.js').then(m => { if (m && m.Menu) m.Menu.start('title', { veil: 'black' }); }).catch(() => location.reload()); }
function saveGame() {
  if (G.state !== 'play') return;
  try {
    const p = G.pl;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 20, savedAt: Date.now(), date: Date.now(), act: 1, time: G.time, seed: G.seed, diff: G.diff,
      keys: p.keys, notes: p.notes, coins: p.coins, doors: p.doors, exitKey: p.exitKey,
      pl: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, hp: p.hp, maxHp: p.maxHp, stam: p.stam, bat: p.bat, pulse: p.pulse, keys: p.keys, notes: p.notes },
      doorsState: G.doors.map(d => ({ open: d.open, unlocked: d.unlocked })),
      taken: G.pickups.map(pk => pk.taken),
      containers: G.containers.map(c => c.opened),
      mirrors: G.mirrors.map(m => ({ uses: m.uses, broken: m.broken }))
    }));
  } catch (x) {}
}
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 20 ? s : null; } catch (x) { return null; } }
function applySave(s) {
  const p = G.pl;
  G.time = s.time || 0; p.x = s.pl.x; p.y = s.pl.y; p.z = s.pl.z; p.yaw = s.pl.yaw; p.pitch = s.pl.pitch || 0;
  p.hp = s.pl.hp; p.maxHp = s.pl.maxHp; p.stam = s.pl.stam; p.bat = s.pl.bat; p.pulse = s.pl.pulse;
  p.keys = s.keys; p.notes = s.notes; p.coins = s.coins; p.doors = s.doors; p.exitKey = s.exitKey;
  (s.doorsState || []).forEach((ds, i) => { const d = G.doors[i]; if (!d) return; d.open = ds.open; d.unlocked = ds.unlocked; d.wall.on = !ds.open; d.target = ds.open ? 1.5 : 0; d.angle = d.target; d.pivot.rotation.y = d.rot + d.angle; });
  (s.taken || []).forEach((t, i) => { const pk = G.pickups[i]; if (pk && t) { pk.taken = true; pk.mesh.dispose(); } });
  (s.containers || []).forEach((c, i) => { if (G.containers[i]) G.containers[i].opened = c; });
  (s.mirrors || []).forEach((m, i) => { if (G.mirrors[i]) { G.mirrors[i].uses = m.uses; G.mirrors[i].broken = m.broken; } });
}

/* ================= ЦИКЛ ================= */
function tick(dt) {
  G.time += dt;
  if (G.state === 'play') { updatePlayer(dt); updateVoland(dt); updateScare(dt); }
  else if (G.state === 'dying') { const k = clamp((G.time - G.deathT0) / 1.2, 0, 1); G.cam.position.y = lerp(G.pl.y + 1.7, .3, k); G.cam.rotation.z = lerp(0, 1.2, k); G.cam.rotation.x = lerp(G.pl.pitch, .5, k); }
  for (const d of G.doors) { d.angle = lerp(d.angle, d.target, clamp(dt * 6, 0, 1)); d.pivot.rotation.y = d.rot + d.angle; }
  for (let i = G.halluc.length - 1; i >= 0; i--) { const h = G.halluc[i]; h.life -= dt; h.m.material.alpha = h.life * .5; if (h.life <= 0) { h.m.dispose(); G.halluc.splice(i, 1); } }
  G.heartT -= dt;
  if (G.heartT <= 0 && G.state === 'play') { const p = G.pl; G.heartT = 60 / clamp(p.pulse, 60, 200); if (p.pulse > 110) snd(p.pulse > 160 ? 'heart_2' : 'heart_1', { volume: clamp((p.pulse - 100) / 100, .2, .9) }); }
  G.ambT -= dt;
  if (G.ambT <= 0) { G.ambT = rnd(18, 34); snd(pick(['scary_' + rndI(1, 16), 'storm_' + rndI(1, 9)]), { volume: rnd(.2, .5) }); }
  G.saveT -= dt; if (G.saveT <= 0) { G.saveT = 6; saveGame(); }
  spatialListener();
  updateHUD();
}
function loop() {
  const now = performance.now();
  let dt = (now - G.last) / 1000; G.last = now;
  if (!(dt > 0)) dt = 1 / 60; if (dt > .25) dt = .25;
  dt *= G.timeScale;
  G.acc += dt; const F = 1 / 60; let n = 0;
  while (G.acc >= F && n < 5) { tick(F); G.acc -= F; n++; }
  if (n >= 5) G.acc = 0;
  if (now - G.lastRender >= 1000 / G.hz - 1) { G.lastRender = now; try { G.scene.render(); } catch (x) {} }
}

/* ================= СТАРТ / СТОП ================= */
async function start(opts) {
  if (G.running) await stop();
  G.opts = opts || {};
  G.running = true; G.state = 'boot'; G.paused = false; G.timeScale = 1; G.resultsShown = false;
  G.diff = DIFFS[G.opts.difficulty] ? G.opts.difficulty : 'normal'; G.D = DIFFS[G.diff];
  G.seed = (Number(G.opts.seed) || Date.now()) >>> 0; G.rng = mulberry32(G.seed);
  readSettings();
  stopMenuMusicHard();
  const host = document.getElementById('game-container') || document.body;
  host.classList.add('active'); host.innerHTML = '';
  G.root = document.createElement('div'); G.root.id = 'g-root';
  G.root.innerHTML = '<div id="g-stage"><canvas id="g-canvas"></canvas></div><style>' + CSS_TEXT + '</style>';
  host.appendChild(G.root);
  G.canvas = G.root.querySelector('#g-canvas');
  await loadBabylon();
  buildEngine();
  const ok = await runLoad();
  if (!ok) { L('game-load-fail', 'загрузка не завершена', [], null, 'error'); return; }
  const sv = (G.opts.resume || G.opts.continue) ? loadSave() : null;
  if (G.opts.eraseSave) { try { localStorage.removeItem(SAVE_KEY); } catch (x) {} }
  if (sv) applySave(sv); else { G.pl.maxHp = G.D.hp; G.pl.hp = G.D.hp; volPlaceFar(); }
  // атмосфера
  G.noiseSrc = music('amb_noise', { volume: .16 });
  G.ambSrc = music('wind_loop', { volume: .28 });
  spatialStart('wind_hall_1', -30, 2, -30, .5, 6, 40);
  spatialStart('wind_1', 20, 2, 40, .4, 6, 40);
  spatialStart('wind_2', 44, 4, -34, .45, 6, 40);
  spatialStart('wind_3', -50, 2, -50, .4, 6, 40);
  spatialStart('wind_hall_2', 20, 3, 56, .45, 6, 40);
  G.last = performance.now(); G.lastRender = 0;
  G.eng.runRenderLoop(loop);
  G.state = 'play';
  toast('Найди 7 ключей, открой двери, забери ключ выхода и уйди через EXIT.', 5000);
  L('game-start', 'карта запущена: ' + G.diff + ' seed=' + G.seed, ['Game.start()']);
}
async function stop() {
  G.running = false;
  try { if (G.eng) G.eng.stopRenderLoop(); } catch (x) {}
  stopSrc(G.chaseSrc); stopSrc(G.ambSrc); stopSrc(G.noiseSrc); stopSrc(G.loseSrc); stopSrc(G.breathSrc);
  spatialStopAll();
  for (const [t, e, f, o] of G.listeners) { try { t.removeEventListener(e, f, o); } catch (x) {} }
  G.listeners.length = 0;
  for (const t of G.timers) { clearTimeout(t); clearInterval(t); } G.timers.length = 0;
  if (PENT.raf) cancelAnimationFrame(PENT.raf); PENT.raf = 0;
  try { if (G.scene) G.scene.dispose(); } catch (x) {}
  try { if (G.eng) G.eng.dispose(); } catch (x) {}
  if (G.root) { try { G.root.remove(); } catch (x) {} }
  G.walls.length = 0; G.surfaces.length = 0; G.doors.length = 0; G.pickups.length = 0; G.containers.length = 0; G.mirrors.length = 0; G.interact.length = 0; G.halluc.length = 0; G.shadowCasters.length = 0; G.spatial.length = 0;
  G.scene = null; G.eng = null; G.cam = null; G.shadow = null; G.flashLight = null; G.dust = null;
}

export const Game = { start, stop, get state() { return { running: G.running, state: G.state, time: G.time, doors: G.pl.doors }; } };
window.Game = Game;
export default Game;

/* ================= СТИЛИ ================= */
const CSS_TEXT = `
#g-root{position:fixed;inset:0;background:#000;overflow:hidden;font-family:inherit;}
#g-stage{position:absolute;inset:0;}
#g-stage.gray{filter:grayscale(1) brightness(.85);}
#g-canvas{width:100%;height:100%;display:block;outline:none;touch-action:none;}
#gl-load{position:absolute;inset:0;background:#000;z-index:50;}
#gl-veil{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .7s ease;}
#gl-panel{position:absolute;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:6px;text-align:right;}
#gl-pent{width:38px;height:38px;filter:drop-shadow(0 0 7px rgba(160,0,0,.55));}
#gl-pent-svg{width:100%;height:100%;transform-origin:50% 50%;display:block;}
#gl-l1,#gl-l2,#gl-l3{display:flex;justify-content:flex-end;min-height:1em;}
#gl-l3{display:none;}
#g-hud{position:absolute;inset:0;pointer-events:none;z-index:10;}
#g-health{position:absolute;left:14px;bottom:calc(14px + env(safe-area-inset-bottom));width:180px;height:26px;}
#g-health-bg,#g-health-fill{position:absolute;inset:0;background-size:100% 100%;background-repeat:no-repeat;}
#g-health-fill{width:100%;transition:width .2s ease;}
#g-info{position:absolute;left:14px;top:calc(12px + env(safe-area-inset-top));font-size:11px;color:#cbb6dd;letter-spacing:.06em;text-shadow:0 1px 3px #000;}
#g-pause{position:absolute;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);pointer-events:auto;background:rgba(20,8,14,.6);border:1px solid #5a2020;color:#ffd9d9;width:40px;height:32px;border-radius:8px;cursor:pointer;}
#g-reticle{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:26px;height:26px;}
#g-reticle i{position:absolute;inset:0;border:2px solid rgba(255,255,255,.35);border-radius:50%;transition:border-color .15s,transform .15s;}
#g-reticle.ok i{border-color:#fff;animation:ret-pulse 1s ease-in-out infinite;}
#g-reticle.locked i{border-color:#ff3333;animation:ret-pulse .6s ease-in-out infinite;}
@keyframes ret-pulse{0%,100%{transform:scale(1);}50%{transform:scale(1.25);}}
#g-hint{position:absolute;left:50%;top:calc(50% + 26px);transform:translateX(-50%);font-size:12px;color:#ffd9d9;text-shadow:0 1px 3px #000;}
#g-stick{position:absolute;left:20px;bottom:calc(60px + env(safe-area-inset-bottom));width:110px;height:110px;border-radius:50%;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);pointer-events:auto;touch-action:none;}
#g-stick i{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:50%;background:rgba(255,255,255,.25);}
#g-btns{position:absolute;right:16px;bottom:calc(60px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px;pointer-events:auto;}
#g-btns button{width:56px;height:56px;border-radius:50%;background:rgba(20,8,14,.6);border:1px solid #5a2020;color:#ffd9d9;font-size:22px;cursor:pointer;}
#g-btns button.on{background:rgba(255,200,120,.3);border-color:#ffd9d9;}
#g-toast{position:absolute;left:50%;bottom:calc(150px + env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(20,8,14,.85);border:1px solid #5a2020;color:#ffd9d9;padding:8px 16px;border-radius:8px;font-size:13px;opacity:0;transition:opacity .3s;max-width:80vw;text-align:center;}
#g-toast.show{opacity:1;}
#g-vign{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 40%,rgba(120,0,0,.6) 100%);opacity:0;}
#g-flashfx{position:absolute;inset:0;pointer-events:none;background:rgba(255,0,0,.35);opacity:0;transition:opacity .12s;}
#g-blur{position:absolute;inset:0;pointer-events:none;backdrop-filter:blur(3px);opacity:0;transition:opacity .3s;}
#g-pausepanel,#g-results{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.5);z-index:20;}
#g-pausepanel.show,#g-results.show{display:flex;}
.pp-box{background:rgba(20,8,14,.92);border:1px solid #5a2020;border-radius:12px;padding:24px;max-width:340px;width:86%;text-align:center;color:#ffd9d9;}
.pp-title{font-size:20px;letter-spacing:.2em;margin-bottom:14px;color:#ff6b6b;}
.pp-info{font-size:13px;line-height:1.7;margin-bottom:18px;color:#cbb6dd;}
.pp-btn{display:block;width:100%;margin:8px 0;padding:12px;background:rgba(255,40,40,.15);border:1px solid #a03030;color:#fff;border-radius:8px;cursor:pointer;font-family:inherit;}
.pp-btn.ghost{background:transparent;border-color:#555;color:#bbb;}
#g-death{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000;z-index:30;}
#g-death.show{display:flex;}
#g-goodnight{width:100%;height:100%;object-fit:cover;}
`;
