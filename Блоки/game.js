// ============================================================================
// game.js · Woland's Mansion · v3.0 «Full Mansion / 23 Rooms / Boss Fight»
// ============================================================================
'use strict';

/* ================= КОНСТАНТЫ И УТИЛИТЫ ================= */
const SAVE_KEY = 'wm_save_v30';
const CDN = [
  'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js',
  'https://unpkg.com/babylonjs@7.54.3/babylon.js'
];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TAU = Math.PI * 2;
const fmtTime = s => {
  s = Math.max(0, s | 0);
  const m = (s / 60) | 0, ss = s % 60;
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
};

function mulberry32(seed) {
  let x = (seed >>> 0) || 1;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return (x >>> 0) / 4294967296;
  };
}

/* ================= СОСТОЯНИЕ ИГРЫ ================= */
const G = {
  running: false,
  state: 'boot', // boot | intro | play | dialogue | boss | dying | win | results
  paused: false,
  timeScale: 1,
  time: 0,
  acc: 0,
  last: 0,
  hz: 60,
  lastRender: 0,
  shadowSize: 1024,
  maxZ: 180,
  renderH: 720,
  isMobile: false,

  // Babylon
  B: null,
  eng: null,
  scene: null,
  cam: null,
  canvas: null,
  root: null,
  pipe: null,
  glow: null,
  ssao: null,

  // Генерация
  seed: 0,
  rng: Math.random,
  diff: 'normal',
  D: { label: 'НОРМАЛЬНЫЙ', spd: 1.0, chase: 4.4, scare: 1.0, see: 24 },
  opts: {},

  // Мир
  walls: [],
  surfaces: [],
  doors: [],
  pickups: [],
  containers: [],
  mirrors: [],
  interact: [],
  shadowCasters: [],
  rooms: [],          // { id, x, z, w, d, type, locked, keyId, keyPlaced, hasKey }
  roomGrid: null,
  corridors: [],

  // Игрок
  pl: {
    x: 0, y: 0, z: 0, yaw: Math.PI, pitch: 0,
    vy: 0, hp: 100, maxHp: 100,
    pulse: 72, stam: 100, bat: 100,   // bat = т/с (0..180)
    crouch: false, flash: true,
    keys: 0, coins: 0, notes: 0, doors: 0,
    exitKey: false,
    heartDanger: 0,
    stepAcc: 0, bob: 0, land: 0,
    scaredT: 0,      // таймер испуга
    flashOnTime: 0,  // сколько фонарь горит подряд
    flashHeat: 0,    // нагрев 0..1
    flashTogglePenalty: 0
  },

  // Воланд
  vol: {
    x: 0, y: 0, z: 0, yaw: 0,
    state: 'idle', // idle | patrol | chase | search | scare | blind | boss
    target: null,
    lastSeen: null,
    wait: 0,
    scareT: 12,
    scareKind: null,
    scareLife: 0,
    blindT: 0,
    vanishCd: 5,
    root: null,
    sprite: null,
    stepAcc: 0,
    memoryCorner: null,
    bossHp: 100,
    bossPhase: 0
  },

  // Ввод
  input: {
    mx: 0, mz: 0, run: false,
    keys: {},
    stickId: null, lookId: null,
    lx: 0, ly: 0
  },

  listeners: [],
  timers: [],
  heartT: 0,
  ambT: 5,
  breathOn: false,
  chaseSrc: null,
  ambSrc: null,
  noiseSrc: null,
  loseSrc: null,
  halluc: [],
  spatial: [],
  saveT: 0,
  deathCause: '',
  resultsShown: false,
  deathT0: 0,

  // Свет / фонарь
  shadow: null,
  flashLight: null,
  flashCone: null,
  flashParent: null,
  flashMesh: null,
  dust: null,
  moon: null,
  hemi: null,

  // Текстуры / материалы
  tex: {},
  mat: {},

  // UI
  ui: {},

  // Загрузка
  db: null,
  manifest: null,
  loadedBytes: 0,
  totalBytes: 0,
  sndDone: 0,
  texDone: 0,

  // GBH (не используется, но оставлен для совместимости)
  gbh: null
};

/* ================= АУДИО ================= */
function snd(id, opts) {
  const e = window.SoundsEngine;
  if (!e) return null;
  try {
    return e.play(id, Object.assign({ type: 'effects', volume: 1 }, opts || {}));
  } catch (x) { return null; }
}
function music(id, opts) {
  const e = window.SoundsEngine;
  if (!e) return null;
  try {
    return e.play(id, Object.assign({ type: 'music', volume: .8, loop: true }, opts || {}));
  } catch (x) { return null; }
}
function stopSrc(s) {
  const e = window.SoundsEngine;
  if (s && e) try { e.stop(s); } catch (x) {}
}

/* ================= ЗАГРУЗКА BABYLON ================= */
function loadBabylon() {
  if (window.BABYLON && window.BABYLON.Engine) {
    G.B = window.BABYLON;
    return Promise.resolve(G.B);
  }
  return new Promise((res, rej) => {
    let i = 0;
    const next = () => {
      if (i >= CDN.length) return rej(new Error('BABYLON load failed'));
      const s = document.createElement('script');
      s.src = CDN[i++];
      s.onload = () => {
        if (window.BABYLON && window.BABYLON.Engine) {
          G.B = window.BABYLON;
          res(G.B);
        } else next();
      };
      s.onerror = next;
      document.head.appendChild(s);
    };
    next();
  });
}

/* ================= ИНИЦИАЛИЗАЦИЯ СЦЕНЫ ================= */
function buildEngine() {
  const B = G.B;
  G.eng = new B.Engine(G.canvas, true, {
    stencil: true,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false
  }, false);

  const sc = G.scene = new B.Scene(G.eng);
  sc.clearColor = new B.Color4(0.005, 0.005, 0.008, 1);
  sc.ambientColor = new B.Color3(0.04, 0.04, 0.05);
  sc.fogMode = B.Scene.FOGMODE_EXP2;
  sc.fogColor = new B.Color3(0.006, 0.006, 0.01);
  sc.fogDensity = 0.018;
  sc.blockMaterialDirtyMechanism = true;

  const cam = G.cam = new B.UniversalCamera('cam', new B.Vector3(G.pl.x, 1.7, G.pl.z), sc);
  cam.minZ = 0.05;
  cam.maxZ = G.maxZ;
  cam.fov = 0.95;
  cam.rotation.set(0, G.pl.yaw, 0);
  cam.inputs.clear();
  sc.activeCamera = cam;

  // Пост-обработка
  try {
    const p = G.pipe = new B.DefaultRenderingPipeline('pipe', true, sc, [cam]);
    p.samples = G.isMobile ? 1 : 2;
    p.fxaaEnabled = true;
    p.bloomEnabled = true;
    p.bloomThreshold = 0.7;
    p.bloomWeight = 0.25;
    p.bloomKernel = 48;
    p.bloomScale = 0.5;
    p.grainEnabled = true;
    if (p.grain) { p.grain.intensity = 6; p.grain.animated = true; }
    p.chromaticAberrationEnabled = !G.isMobile;
    if (p.chromaticAberration) p.chromaticAberration.aberrationAmount = 4;
    const ip = p.imageProcessing;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.05;
    ip.contrast = 1.25;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 3.0;
    ip.vignetteColor = new B.Color4(0, 0, 0, 0);
  } catch (x) { G.pipe = null; }

  try {
    G.glow = new B.GlowLayer('glow', sc, { blurKernelSize: 32 });
    G.glow.intensity = 0.5;
  } catch (x) {}

  try {
    if (!G.isMobile) {
      G.ssao = new B.SSAO2RenderingPipeline('ssao', sc, { ssaoRatio: 0.5, blurRatio: 0.5 }, [cam]);
      G.ssao.radius = 1.1;
      G.ssao.totalStrength = 0.7;
      G.ssao.base = 0.1;
    }
  } catch (x) { G.ssao = null; }
}

/* ================= ФИЗИКА (Oimo.js) ================= */
function buildPhysics() {
  if (!G.B || !G.scene) return;
  try {
    G.scene.enablePhysics(new G.B.Vector3(0, -9.81, 0), new G.B.OimoJSPlugin());
  } catch (x) {
    // если Oimo не загрузился — работаем без физики
  }
}

/* ================= ТЕКСТУРЫ И МАТЕРИАЛЫ ================= */
function dynTex(name, size, draw) {
  const t = new G.B.DynamicTexture(name, { width: size, height: size }, G.scene, true);
  const cx = t.getContext();
  draw(cx, size);
  t.update(false);
  t.wrapU = t.wrapV = G.B.Texture.WRAP_ADDRESSMODE;
  return t;
}

function normalFromHeight(heightCanvas, strength) {
  const s = heightCanvas.width;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, s, s).data;
  const t = new G.B.DynamicTexture('n', { width: s, height: s }, G.scene, true);
  const cx = t.getContext();
  const out = cx.createImageData(s, s);
  const o = out.data;
  const h = (x, y) => src[((y + s) % s * s + (x + s) % s) * 4] / 255;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (h(x - 1, y) - h(x + 1, y)) * strength;
      const dy = (h(x, y - 1) - h(x, y + 1)) * strength;
      const i = (y * s + x) * 4;
      o[i] = (dx * 0.5 + 0.5) * 255;
      o[i + 1] = (dy * 0.5 + 0.5) * 255;
      o[i + 2] = 255;
      o[i + 3] = 255;
    }
  }
  cx.putImageData(out, 0, 0);
  t.update(false);
  t.wrapU = t.wrapV = G.B.Texture.WRAP_ADDRESSMODE;
  return t;
}

function noise(cx, s, n, a) {
  for (let i = 0; i < n; i++) {
    cx.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (Math.random() * a) + ')';
    cx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

function buildTextures() {
  const height = document.createElement('canvas');
  height.width = height.height = 256;
  const hx = height.getContext('2d');

  // Кирпич
  G.tex.brick = dynTex('brick', 512, (x, s) => {
    x.fillStyle = '#3a2f28';
    x.fillRect(0, 0, s, s);
    const bh = 32, bw = 64;
    for (let r = 0; r < s / bh; r++) {
      for (let c = -1; c < s / bw + 1; c++) {
        const off = (r % 2) * bw / 2;
        const px = c * bw + off, py = r * bh;
        const v = 40 + Math.random() * 30;
        x.fillStyle = 'rgb(' + (v + 22) + ',' + v + ',' + (v - 8) + ')';
        x.fillRect(px + 2, py + 2, bw - 4, bh - 4);
        x.fillStyle = 'rgba(0,0,0,' + rnd(0.05, 0.25) + ')';
        x.fillRect(px + 2, py + 2, bw - 4, bh - 4);
      }
    }
    noise(x, s, 5000, 0.15);
  });

  hx.fillStyle = '#808080';
  hx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    for (let c = -1; c < 5; c++) {
      const off = (r % 2) * 16;
      hx.fillStyle = '#c0c0c0';
      hx.fillRect(c * 32 + off + 1, r * 32 + 1, 30, 30);
    }
  }
  G.tex.brickN = normalFromHeight(height, 2.2);

  // Штукатурка
  G.tex.plaster = dynTex('plaster', 512, (x, s) => {
    x.fillStyle = '#6b6257';
    x.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      const g = x.createRadialGradient(
        Math.random() * s, Math.random() * s, 0,
        Math.random() * s, Math.random() * s, 40 + Math.random() * 90
      );
      g.addColorStop(0, 'rgba(30,25,20,' + rnd(0.05, 0.2) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, s, s);
    }
    noise(x, s, 4000, 0.12);
  });

  hx.fillStyle = '#808080';
  hx.fillRect(0, 0, 256, 256);
  noise(hx, 256, 3000, 0.3);
  G.tex.plasterN = normalFromHeight(height, 1.2);

  // Дерево
  G.tex.wood = dynTex('wood', 512, (x, s) => {
    x.fillStyle = '#4a3524';
    x.fillRect(0, 0, s, s);
    const pw = 64;
    for (let p = 0; p < s / pw; p++) {
      const v = 50 + Math.random() * 25;
      x.fillStyle = 'rgb(' + (v + 20) + ',' + (v - 5) + ',' + (v - 25) + ')';
      x.fillRect(p * pw, 0, pw - 3, s);
    }
    noise(x, s, 3500, 0.12);
  });

  hx.fillStyle = '#808080';
  hx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    hx.fillStyle = '#a0a0a0';
    hx.fillRect(p * 32, 0, 30, 256);
  }
  G.tex.woodN = normalFromHeight(height, 1.6);

  // Пол
  G.tex.ground = dynTex('ground', 512, (x, s) => {
    x.fillStyle = '#2c2a22';
    x.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const v = 30 + Math.random() * 40;
      x.fillStyle = 'rgba(' + v + ',' + (v + 6) + ',' + (v - 8) + ',' + rnd(0.2, 0.6) + ')';
      x.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 4, 2 + Math.random() * 4);
    }
    noise(x, s, 3000, 0.1);
  });

  G.tex.beam = dynTex('beam', 256, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,244,214,1)');
    g.addColorStop(0.4, 'rgba(255,236,190,0.8)');
    g.addColorStop(0.75, 'rgba(200,180,140,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
    noise(x, s, 900, 0.1);
  });
}

function pbr(name, albedo, normal, rough, metal, u, v) {
  const m = new G.B.PBRMaterial(name, G.scene);
  m.albedoTexture = albedo;
  albedo.uScale = u || 1;
  albedo.vScale = v || 1;
  if (normal) {
    m.bumpTexture = normal;
    normal.uScale = u || 1;
    normal.vScale = v || 1;
    m.bumpTexture.level = 0.8;
  }
  m.roughness = rough;
  m.metallic = metal;
  m.environmentIntensity = 0.3;
  m.freeze();
  G.mat[name] = m;
  return m;
}

function buildMaterials() {
  pbr('brick', G.tex.brick, G.tex.brickN, 0.9, 0, 2, 1);
  pbr('plaster', G.tex.plaster, G.tex.plasterN, 0.85, 0, 2, 2);
  pbr('wood', G.tex.wood, G.tex.woodN, 0.7, 0, 1, 1);
  pbr('ground', G.tex.ground, null, 0.95, 0, 24, 24);

  // Металл
  const metalMat = new G.B.PBRMaterial('metal', G.scene);
  metalMat.albedoColor = new G.B.Color3(0.22, 0.24, 0.27);
  metalMat.roughness = 0.35;
  metalMat.metallic = 0.9;
  G.mat.metal = metalMat;

  // Коробка
  const crateMat = new G.B.PBRMaterial('crate', G.scene);
  crateMat.albedoColor = new G.B.Color3(0.35, 0.26, 0.15);
  crateMat.roughness = 0.8;
  G.mat.crate = crateMat;
}

/* ================= ГЕОМЕТРИЯ И КОЛЛИЗИИ ================= */
function addWall(x, z, hx, hz, y0, y1) {
  const w = { x, z, hx, hz, y0, y1, on: true };
  G.walls.push(w);
  return w;
}

function box(x, y, z, w, h, d, mat, cast) {
  const m = G.B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, G.scene);
  m.position.set(x, y, z);
  m.material = mat;
  m.freezeWorldMatrix();
  m.receiveShadows = true;
  if (cast) G.shadowCasters.push(m);
  return m;
}

function collide(px, pz, r, py) {
  for (let it = 0; it < 2; it++) {
    for (const w of G.walls) {
      if (!w.on) continue;
      if (py + 1.6 < w.y0 || py > w.y1) continue;
      const dx = px - w.x, dz = pz - w.z;
      const ox = w.hx + r - Math.abs(dx);
      const oz = w.hz + r - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) px = w.x + Math.sign(dx || 1) * (w.hx + r);
        else pz = w.z + Math.sign(dz || 1) * (w.hz + r);
      }
    }
  }
  return [px, pz];
}

function segWall(ax, az, bx, bz) {
  for (const w of G.walls) {
    if (!w.on || w.y1 < 1.2) continue;
    const dx = bx - ax, dz = bz - az;
    let t0 = 0, t1 = 1;
    const p = [-dx, dx, -dz, dz];
    const q = [
      ax - (w.x - w.hx), (w.x + w.hx) - ax,
      az - (w.z - w.hz), (w.z + w.hz) - az
    ];
    let ok = true;
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) {
        if (q[i] < 0) { ok = false; break; }
      } else {
        const t = q[i] / p[i];
        if (p[i] < 0) {
          if (t > t1) { ok = false; break; }
          if (t > t0) t0 = t;
        } else {
          if (t < t0) { ok = false; break; }
          if (t < t1) t1 = t;
        }
      }
    }
    if (ok && t0 < t1) return true;
  }
  return false;
}

const los = (a, b, c, d) => !segWall(a, b, c, d);

/* ================= ГЕНЕРАЦИЯ ОСОБНЯКА (23 КОМНАТЫ) ================= */
function generateMansion() {
  const rng = G.rng;
  const N = 11;          // сетка 11x11
  const CS = 5.5;        // размер клетки (увеличено в 1.5 раза)
  const WH = 4.8;        // высота потолков (увеличено)
  const WT = 0.35;
  const ox = -N * CS / 2;
  const oz = -N * CS / 2;

  // Клетки
  const cells = [];
  for (let i = 0; i < N * N; i++) {
    cells.push({ n: true, e: true, s: true, w: true, visited: false, room: null });
  }
  const idx = (c, r) => r * N + c;

  // Генерация лабиринта (DFS)
  const stack = [[0, N - 1]];
  cells[idx(0, N - 1)].visited = true;

  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const nb = [];
    if (r > 0 && !cells[idx(c, r - 1)].visited) nb.push([c, r - 1, 'n', 's']);
    if (c < N - 1 && !cells[idx(c + 1, r)].visited) nb.push([c + 1, r, 'e', 'w']);
    if (r < N - 1 && !cells[idx(c, r + 1)].visited) nb.push([c, r + 1, 's', 'n']);
    if (c > 0 && !cells[idx(c - 1, r)].visited) nb.push([c - 1, r, 'w', 'e']);

    if (!nb.length) { stack.pop(); continue; }

    const [nc, nr, d, o] = nb[Math.floor(rng() * nb.length)];
    cells[idx(c, r)][d] = false;
    cells[idx(nc, nr)][o] = false;
    cells[idx(nc, nr)].visited = true;
    stack.push([nc, nr]);
  }

  // Дополнительные проходы (для разнообразия)
  for (let i = 0; i < 18; i++) {
    const c = rndI(1, N - 2), r = rndI(1, N - 2);
    if (rng() < 0.5) {
      cells[idx(c, r)].e = false;
      cells[idx(c + 1, r)].w = false;
    } else {
      cells[idx(c, r)].s = false;
      cells[idx(c, r + 1)].n = false;
    }
  }

  // Строим стены
  const wallMeshes = [];
  const W = (x, z, hx, hz) => {
    const m = box(x, WH / 2, z, hx * 2, WH, hz * 2, G.mat.brick, true);
    wallMeshes.push(m);
    addWall(x, z, hx, hz, 0, WH);
  };

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = ox + c * CS + CS / 2;
      const z = oz + r * CS + CS / 2;
      const cell = cells[idx(c, r)];

      if (cell.n) W(x, z - CS / 2, CS / 2 + WT / 2, WT / 2);
      if (cell.w) W(x - CS / 2, z, WT / 2, CS / 2 + WT / 2);
      if (r === N - 1 && cell.s) W(x, z + CS / 2, CS / 2 + WT / 2, WT / 2);
      if (c === N - 1 && cell.e) W(x + CS / 2, z, WT / 2, CS / 2 + WT / 2);
    }
  }

  // Выбираем 23 комнаты (случайные клетки)
  const allCells = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      allCells.push({ c, r, x: ox + c * CS + CS / 2, z: oz + r * CS + CS / 2 });
    }
  }
  // Перемешиваем
  for (let i = allCells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [allCells[i], allCells[j]] = [allCells[j], allCells[i]];
  }

  const roomCells = allCells.slice(0, Math.min(23, allCells.length));

  // Создаём комнаты
  G.rooms = roomCells.map((cell, i) => {
    const room = {
      id: i + 1,
      x: cell.x,
      z: cell.z,
      w: CS,
      d: CS,
      type: 'normal',      // normal | toilet | restaurant | street | balcony
      locked: false,
      keyId: null,
      keyPlaced: false,
      hasKey: false,
      opened: false,
      door: null
    };
    // Типы комнат: 1 туалет, 1 ресторан, 1 улица, 1 балкон
    if (i === 0) room.type = 'toilet';
    if (i === 1) room.type = 'restaurant';
    if (i === 2) room.type = 'street';
    if (i === 3) room.type = 'balcony';

    return room;
  });

  // 15 комнат закрыты на ключ (исключая первые 4 открытые)
  const lockable = G.rooms.filter(r => r.type === 'normal');
  for (let i = 0; i < Math.min(15, lockable.length); i++) {
    lockable[i].locked = true;
    lockable[i].keyId = i + 1;
  }

  // 15-я дверь — выход (балкон / 4 этаж)
  const exitRoom = G.rooms.find(r => r.type === 'balcony') || G.rooms[3];
  exitRoom.locked = true;
  exitRoom.keyId = 999; // ключ от выхода
  exitRoom.isExit = true;

  // Остальные 7-8 комнат: либо открыты, либо наглухо закрыты
  const remaining = G.rooms.filter(r => r.type === 'normal' && !r.locked);
  for (let i = 0; i < remaining.length; i++) {
    if (rng() < 0.65) remaining[i].locked = true; // наглухо
    else remaining[i].locked = false; // открыта
  }

  // Размещаем двери
  G.rooms.forEach(room => {
    if (room.type === 'toilet' || room.type === 'restaurant' || room.type === 'street' || room.type === 'balcony') {
      // Эти комнаты всегда открыты (кроме балкона-выхода)
      if (room.type !== 'balcony') {
        makeDoor(room.x, room.z + CS / 2, 0, 0, false, room);
        room.opened = true;
      }
    } else if (room.locked) {
      makeDoor(room.x, room.z + CS / 2, 0, room.keyId, room.isExit, room);
    } else {
      // Открытая комната
      const d = makeDoor(room.x, room.z + CS / 2, 0, 0, false, room);
      d.open = true;
      d.target = 1.5;
      d.wall.on = false;
      d.pivot.rotation.y = d.rot + 1.5;
      room.opened = true;
    }
  });

  // Генерация ключей (гарантия проходимости)
  generateKeys(rng, N, CS, ox, oz, cells);

  // Лут (монеты, батарейки, записки)
  generateLoot(rng, N, CS, ox, oz);

  // Мебель
  generateFurniture(rng, N, CS, ox, oz);

  // Выход
  G.exitDoor = G.doors.find(d => d.isExit);

  return { N, CS, WH, ox, oz, cells };
}

function makeDoor(x, z, rot, keyId, isExit, room) {
  const pivot = new G.B.TransformNode('doorP', G.scene);
  pivot.position.set(x, 0, z);
  pivot.rotation.y = rot;

  const w = isExit ? 2.4 : 1.8;
  const h = 3.2;

  const leaf = G.B.MeshBuilder.CreateBox('door', { width: w, height: h, depth: 0.14 }, G.scene);
  leaf.position.set(w / 2, h / 2, 0);
  leaf.parent = pivot;
  leaf.material = G.mat.wood;
  G.shadowCasters.push(leaf);

  const handle = G.B.MeshBuilder.CreateSphere('dh', { diameter: 0.14 }, G.scene);
  handle.position.set(w - 0.25, 1.5, 0.12);
  handle.parent = pivot;
  handle.material = G.mat.metal;

  const wall = addWall(x, z, rot ? 0.12 : w / 2, rot ? w / 2 : 0.12, 0, h);

  const d = {
    x, z, rot, keyId, isExit, room,
    pivot, leaf, wall,
    open: false,
    unlocked: false,
    angle: 0,
    target: 0
  };

  if (isExit) {
    const sign = G.B.MeshBuilder.CreatePlane('exitSign', { width: 2, height: 0.7 }, G.scene);
    sign.position.set(x, 3.8, z - 0.15);
    const sm = new G.B.StandardMaterial('es', G.scene);
    sm.emissiveColor = new G.B.Color3(0.8, 0.06, 0.06);
    sm.disableLighting = true;
    sign.material = sm;
  }

  G.doors.push(d);
  G.interact.push({ mesh: leaf, kind: 'door', ref: d });

  if (room) room.door = d;
  return d;
}

function generateKeys(rng, N, CS, ox, oz, cells) {
  const lockedRooms = G.rooms.filter(r => r.locked && r.keyId);
  const usedCells = new Set();

  // Для каждого ключа ищем комнату, НЕ являющуюся целевой
  lockedRooms.forEach(room => {
    const candidates = G.rooms.filter(r =>
      r.id !== room.id &&
      r.type !== 'balcony' &&
      !usedCells.has(r.id)
    );
    if (!candidates.length) return;

    const target = candidates[Math.floor(rng() * candidates.length)];
    usedCells.add(target.id);
    room.keyPlaced = true;
    target.hasKey = true;

    makeKey(target.x + rnd(-1.2, 1.2), 0.55, target.z + rnd(-1.2, 1.2), room.keyId);
  });

  // Ключ от выхода (999) — в последней комнате перед выходом
  const exitRoom = G.rooms.find(r => r.isExit);
  const preExit = G.rooms.filter(r => r.id !== exitRoom.id && r.type === 'normal' && !usedCells.has(r.id));
  if (preExit.length) {
    const target = preExit[Math.floor(rng() * preExit.length)];
    target.hasKey = true;
    makeKey(target.x + rnd(-1.2, 1.2), 0.55, target.z + rnd(-1.2, 1.2), 999);
  }
}

function generateLoot(rng, N, CS, ox, oz) {
  // Монеты и батарейки
  for (const room of G.rooms) {
    const roll = rng();
    if (roll < 0.25) {
      // ничего
    } else if (roll < 0.65) {
      const n = rndI(10, 75);
      makeCoin(room.x + rnd(-1.5, 1.5), room.z + rnd(-1.5, 1.5), n);
    } else if (roll < 0.9) {
      const n = rndI(76, 150);
      makeCoin(room.x + rnd(-1.5, 1.5), room.z + rnd(-1.5, 1.5), n);
    } else {
      makeBattery(room.x + rnd(-1.5, 1.5), room.z + rnd(-1.5, 1.5));
    }
  }

  // 5 записок на столах
  const noteRooms = G.rooms.slice(0, 5);
  noteRooms.forEach((room, i) => {
    makeNote(room.x + rnd(-0.8, 0.8), 1.25, room.z + rnd(-0.8, 0.8), i + 1);
  });
}

function generateFurniture(rng, N, CS, ox, oz) {
  // Простая мебель: столы, стулья, шкафы
  for (const room of G.rooms) {
    if (rng() < 0.4) {
      // Стол
      box(room.x, 0.45, room.z, 1.6, 0.12, 0.9, G.mat.wood, true);
      addWall(room.x, room.z, 0.8, 0.45, 0, 0.5);
    }
    if (rng() < 0.3) {
      // Шкаф
      box(room.x + CS * 0.3, 1.0, room.z - CS * 0.3, 0.8, 2.0, 0.5, G.mat.wood, true);
      addWall(room.x + CS * 0.3, room.z - CS * 0.3, 0.4, 0.25, 0, 2.0);
    }
  }
}

/* ================= ПРЕДМЕТЫ ================= */
function emissiveMat(name, col) {
  const m = new G.B.StandardMaterial(name, G.scene);
  m.emissiveColor = col;
  m.diffuseColor = col.scale(0.6);
  return m;
}

function makeKey(x, y, z, kind) {
  const m = G.B.MeshBuilder.CreateBox('key', { width: 0.3, height: 0.1, depth: 0.12 }, G.scene);
  m.position.set(x, y, z);
  m.material = emissiveMat('keyM', kind === 999 ? new G.B.Color3(0.95, 0.55, 0.1) : new G.B.Color3(0.95, 0.85, 0.2));
  G.pickups.push({ x, y, z, mesh: m, kind: 'key', keyId: kind, taken: false, t: rnd(0, TAU) });
}

function makeCoin(x, z, amount) {
  const m = G.B.MeshBuilder.CreateCylinder('coin', { height: 0.06, diameter: 0.3 }, G.scene);
  m.position.set(x, 0.35, z);
  m.material = emissiveMat('coinM', new G.B.Color3(0.85, 0.75, 0.15));
  G.pickups.push({ x, y: 0.35, z, mesh: m, kind: 'coin', amount: amount || 1, taken: false, t: rnd(0, TAU) });
}

function makeBattery(x, z) {
  const m = G.B.MeshBuilder.CreateBox('bat', { width: 0.16, height: 0.3, depth: 0.16 }, G.scene);
  m.position.set(x, 0.3, z);
  m.material = emissiveMat('batM', new G.B.Color3(0.1, 0.8, 0.35));
  G.pickups.push({ x, y: 0.3, z, mesh: m, kind: 'battery', taken: false, t: rnd(0, TAU) });
}

function makeNote(x, y, z, index) {
  const m = G.B.MeshBuilder.CreatePlane('note', { width: 0.45, height: 0.55 }, G.scene);
  m.position.set(x, y, z);
  m.material = emissiveMat('noteM', new G.B.Color3(0.8, 0.78, 0.65));
  G.pickups.push({ x, y, z, mesh: m, kind: 'note', noteIndex: index, taken: false, t: rnd(0, TAU) });
}

/* ================= ФОНАРЬ (3D + ЛУЧ) ================= */
function buildFlashlight() {
  const B = G.B;

  // SpotLight с проекционной текстурой
  G.flashLight = new B.SpotLight(
    'flash',
    new B.Vector3(0, 1.7, 0),
    new B.Vector3(0, 0, 1),
    0.62,   // угол
    28,     // экспонента
    G.scene
  );
  G.flashLight.intensity = 0;
  G.flashLight.diffuse = new B.Color3(1, 0.94, 0.8);
  G.flashLight.projectionTexture = G.tex.beam;
  G.flashLight.range = 48;

  // 3D модель фонаря (видимая часть)
  const hand = new B.TransformNode('hand', G.scene);
  const body = B.MeshBuilder.CreateCylinder('flashBody', {
    height: 0.28,
    diameter: 0.06,
    tessellation: 12
  }, G.scene);
  body.parent = hand;
  body.position.set(0.28, -0.18, 0.35);
  body.rotation.x = Math.PI / 2;
  const bodyMat = new B.PBRMaterial('flashBodyMat', G.scene);
  bodyMat.albedoColor = new B.Color3(0.12, 0.12, 0.14);
  bodyMat.metallic = 0.8;
  bodyMat.roughness = 0.4;
  body.material = bodyMat;

  const lens = B.MeshBuilder.CreateCylinder('flashLens', {
    height: 0.02,
    diameter: 0.07,
    tessellation: 12
  }, G.scene);
  lens.parent = hand;
  lens.position.set(0.28, -0.18, 0.49);
  lens.rotation.x = Math.PI / 2;
  const lensMat = new B.StandardMaterial('lensMat', G.scene);
  lensMat.emissiveColor = new B.Color3(1, 0.95, 0.8);
  lensMat.disableLighting = true;
  lens.material = lensMat;

  G.flashMesh = { hand, body, lens, lensMat };

  // Объёмный конус
  const cone = B.MeshBuilder.CreateCylinder('cone', {
    height: 10,
    diameterTop: 0.15,
    diameterBottom: 5.2,
    tessellation: 24
  }, G.scene);
  const cm = new B.StandardMaterial('coneM', G.scene);
  cm.emissiveColor = new B.Color3(0.5, 0.45, 0.3);
  cm.alpha = 0.045;
  cm.disableLighting = true;
  cm.backFaceCulling = false;
  cone.material = cm;
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 5.0;

  const par = new B.TransformNode('coneP', G.scene);
  cone.parent = par;
  G.flashCone = cone;
  G.flashParent = par;

  // Пыль в луче
  try {
    const ps = G.dust = new B.ParticleSystem('dust', 400, G.scene);
    ps.particleTexture = G.tex.beam;
    ps.emitter = G.cam;
    ps.minEmitBox = new B.Vector3(-0.4, -0.3, 1.2);
    ps.maxEmitBox = new B.Vector3(0.4, 0.3, 8);
    ps.color1 = new B.Color4(1, 0.95, 0.8, 0.12);
    ps.color2 = new B.Color4(1, 0.9, 0.7, 0.06);
    ps.colorDead = new B.Color4(0, 0, 0, 0);
    ps.minSize = 0.02;
    ps.maxSize = 0.06;
    ps.minLifeTime = 1.2;
    ps.maxLifeTime = 3.5;
    ps.emitRate = 80;
    ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    ps.direction1 = new B.Vector3(-0.1, -0.05, 0.3);
    ps.direction2 = new B.Vector3(0.1, 0.05, 0.6);
    ps.minEmitPower = 0.1;
    ps.maxEmitPower = 0.3;
    ps.updateSpeed = 0.01;
    ps.start();
  } catch (x) { G.dust = null; }
}

/* ================= ВОЛАНД (2D СПРАЙТ) ================= */
function buildVoland() {
  const B = G.B;
  const root = new B.TransformNode('voland', G.scene);

  // 2D спрайт — плоскость с текстурой
  const face = B.MeshBuilder.CreatePlane('vface', { width: 0.9, height: 2.0 }, G.scene);
  face.position.y = 1.0;
  face.parent = root;

  const fm = new B.StandardMaterial('vfaceM', G.scene);
  const url = (window.GameAssets && window.GameAssets['voland_portrait']) ||
              './Текстуры/Воланд/Воланд.png';
  const ft = new B.Texture(url, G.scene, true, false);
  fm.diffuseTexture = ft;
  fm.emissiveTexture = ft;
  fm.emissiveColor = new B.Color3(0.6, 0.6, 0.6);
  fm.backFaceCulling = false;
  face.material = fm;

  // Y-billboard: спрайт всегда вертикален и повернут к игроку
  face.billboardMode = B.Mesh.BILLBOARDMODE_Y; // 2 = Y-axis billboard

  // Глаза (светящиеся точки)
  const eyeMat = emissiveMat('eye', new B.Color3(1, 0.1, 0.1));
  const e1 = B.MeshBuilder.CreateSphere('e1', { diameter: 0.06 }, G.scene);
  e1.position.set(-0.2, 1.55, 0.15);
  e1.parent = root;
  e1.material = eyeMat;
  const e2 = e1.clone('e2');
  e2.position.x = 0.2;
  e2.parent = root;

  root.position.set(G.vol.x, 0, G.vol.z);
  G.vol.root = root;
  G.vol.sprite = face;
  G.shadowCasters.push(face);
}

function placeVolandFar() {
  const pts = [
    { x: -60, z: -60 }, { x: -60, z: 60 },
    { x: 60, z: -60 }, { x: 60, z: 60 }
  ];
  let best = pts[0], bd = -1;
  for (const p of pts) {
    const d = Math.hypot(p.x - G.pl.x, p.z - G.pl.z);
    if (d > bd) { bd = d; best = p; }
  }
  G.vol.x = best.x;
  G.vol.z = best.z;
  G.vol.state = 'patrol';
  G.vol.target = null;
  G.vol.vanishCd = 6;
  if (G.vol.root) G.vol.root.position.set(G.vol.x, 0, G.vol.z);
}

function startChase() {
  if (G.vol.state === 'chase') return;
  G.vol.state = 'chase';
  G.vol.lastSeen = { x: G.pl.x, z: G.pl.z };
  G.vol.memoryCorner = null;
  if (!G.chaseSrc) G.chaseSrc = music('chase', { volume: 0.8 });
  snd('voland_scream', { volume: 0.7 });
  G.pl.pulse = Math.min(200, G.pl.pulse + 30);
}

function endChase() {
  G.vol.state = 'patrol';
  G.vol.target = null;
  G.vol.lastSeen = null;
  G.vol.memoryCorner = null;
  stopSrc(G.chaseSrc);
  G.chaseSrc = null;
}

function doScare() {
  const p = G.pl, v = G.vol;
  const kind = pick(['behind', 'corner', 'door', 'dash']);
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);

  if (kind === 'behind') {
    v.x = p.x - fx * 2.8;
    v.z = p.z - fz * 2.8;
    v.scareKind = 'behind';
    v.scareLife = 3.5;
  } else if (kind === 'corner') {
    v.x = p.x + fx * 9 + fz * 4;
    v.z = p.z + fz * 9 - fx * 4;
    v.scareKind = 'corner';
    v.scareLife = 1.6;
  } else if (kind === 'door') {
    v.x = p.x + fx * 5;
    v.z = p.z + fz * 5;
    v.scareKind = 'door';
    v.scareLife = 2.0;
  } else {
    v.x = p.x + fx * 8 - fz * 6;
    v.z = p.z + fz * 8 + fx * 6;
    v.scareKind = 'dash';
    v.scareLife = 0.9;
    v.dashX = fz;
    v.dashZ = -fx;
  }

  v.y = 0;
  v.root.position.set(v.x, v.y, v.z);

  snd(pick(['scream_1', 'scream_2', 'scream_3', 'scream_4']), { volume: 0.8 });
  snd('pain', { volume: 0.5 });
  p.pulse = Math.min(200, p.pulse + rnd(24, 42));
  p.hp -= 4;
  p.scaredT = 12; // испуг на 12 секунд

  // Галлюцинации при высоком пульсе
  if (p.pulse > 150 || p.stam < 25) spawnHalluc();
}

function updateScare(dt) {
  const v = G.vol, p = G.pl;
  if (!v.scareKind) return;

  v.scareLife -= dt;

  if (v.scareKind === 'dash') {
    v.x += v.dashX * 16 * dt;
    v.z += v.dashZ * 16 * dt;
    v.root.position.set(v.x, 0, v.z);
  }

  if (v.scareKind === 'behind') {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const dx = v.x - p.x, dz = v.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    // Если игрок повернулся к Воланду — он исчезает
    if (fx * dx / d + fz * dz / d > 0.45) {
      v.scareKind = null;
      placeVolandFar();
      return;
    }
  }

  if (v.scareLife <= 0) {
    v.scareKind = null;
    placeVolandFar();
  }
}

function spawnHalluc() {
  const m = G.B.MeshBuilder.CreatePlane('hal', { width: 0.7, height: 2.0 }, G.scene);
  const mm = new G.B.StandardMaterial('halM', G.scene);
  mm.emissiveColor = new G.B.Color3(0.3, 0.05, 0.05);
  mm.alpha = 0.45;
  mm.disableLighting = true;
  m.material = mm;

  const a = rnd(0, TAU);
  m.position.set(G.pl.x + Math.sin(a) * 7, 1.1, G.pl.z + Math.cos(a) * 7);
  m.billboardMode = G.B.Mesh.BILLBOARDMODE_Y;

  G.halluc.push({ m, life: 0.9 });
}

function updateVoland(dt) {
  const v = G.vol, p = G.pl;
  if (G.state !== 'play' && G.state !== 'boss') return;

  if (v.vanishCd > 0) v.vanishCd -= dt;

  const dist = Math.hypot(v.x - p.x, v.z - p.z);
  const see = dist < G.D.see && los(v.x, v.z, p.x, p.z);

  // === ФОНАРЬ: ослепление ===
  if (p.flash && p.bat > 0 && v.vanishCd <= 0 && dist < 22 && see) {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const dx = (v.x - p.x) / dist;
    const dz = (v.z - p.z) / dist;
    // Если фонарь направлен на Воланда
    if (fx * dx + fz * dz > 0.85) {
      v.blindT += dt;
      if (v.blindT > 0.45) {
        v.blindT = 0;
        p.bat = Math.max(0, p.bat - 10); // трата заряда
        // Ослепление: Воланд замирает и забывает игрока
        v.state = 'blind';
        v.blindTimer = rnd(2, 5);
        v.memoryCorner = null;
        v.lastSeen = null;
        stopSrc(G.chaseSrc);
        G.chaseSrc = null;
        if (v.root) v.root.setEnabled(false);
        setTimeout(() => {
          if (v.state === 'blind') {
            v.state = 'patrol';
            if (v.root) v.root.setEnabled(true);
            placeVolandFar();
          }
        }, v.blindTimer * 1000);
      }
    } else v.blindT = 0;
  } else v.blindT = 0;

  // === СОСТОЯНИЯ ===
  if (v.state === 'chase') {
    if (see) v.lastSeen = { x: p.x, z: p.z };

    const target = see ? { x: p.x, z: p.z } : v.lastSeen;
    if (target) {
      const dx = target.x - v.x;
      const dz = target.z - v.z;
      const d = Math.hypot(dx, dz) || 1;
      const spd = G.D.chase * (1 + 0.15 * (p.doors / 15));

      if (d > 0.4) {
        v.yaw = Math.atan2(dx, dz);
        const [nx, nz] = collide(
          v.x + dx / d * spd * dt,
          v.z + dz / d * spd * dt,
          0.45,
          v.y
        );
        v.x = nx;
        v.z = nz;
      } else if (!see) {
        v.wait += dt;
        if (v.wait > 1.6) {
          v.wait = 0;
          endChase();
        }
      }
    }

    // Если Воланд коснулся игрока — мгновенная смерть
    if (dist < 1.1) {
      return die('voland');
    }

    p.hp -= 2 * dt;
    p.pulse = Math.min(200, p.pulse + 18 * dt);
  } else if (v.state === 'patrol' || v.state === 'idle') {
    if (!v.target || Math.hypot(v.target.x - v.x, v.target.z - v.z) < 1.5) {
      // Выбираем случайную комнату
      const room = G.rooms[Math.floor(Math.random() * G.rooms.length)];
      v.target = { x: room.x + rnd(-1.5, 1.5), z: room.z + rnd(-1.5, 1.5) };
    }

    const dx = v.target.x - v.x;
    const dz = v.target.z - v.z;
    const d = Math.hypot(dx, dz) || 1;
    v.yaw = Math.atan2(dx, dz);

    const spd = 2.4 * G.D.spd;
    const [nx, nz] = collide(
      v.x + dx / d * spd * dt,
      v.z + dz / d * spd * dt,
      0.45,
      v.y
    );
    v.x = nx;
    v.z = nz;

    // Если увидел игрока — начинает погоню
    if (see && dist < G.D.see && v.vanishCd <= 0) {
      startChase();
    }

    // Скримеры
    v.scareT -= dt;
    if (v.scareT <= 0 && dist > 10 && v.vanishCd <= 0) {
      v.scareT = rnd(10, 18) / G.D.scare;
      doScare();
    }
  }

  // Позиционирование
  v.y = 0;
  if (v.root) {
    v.root.position.set(v.x, v.y, v.z);
    v.root.rotation.y = v.yaw;
  }

  // Анимация спрайта (лёгкое покачивание)
  if (v.sprite) {
    v.sprite.position.y = 1.0 + Math.sin(G.time * 4) * 0.03;
  }
}

/* ================= ИГРОК ================= */
function updatePlayer(dt) {
  const p = G.pl, inp = G.input;

  // === Движение ===
  let mx = inp.mx, mz = inp.mz;
  const mag = Math.hypot(mx, mz);
  if (mag > 1) { mx /= mag; mz /= mag; }

  const bad = p.stam < 25 || p.pulse > 150;
  const running = inp.run && !p.crouch && mag > 0.1 && p.stam > 2;

  let spd = p.crouch ? 1.7 : running ? 5.6 : 3.3;
  if (bad) spd *= 0.78;

  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
  const vx = (mx * cy + mz * sy) * spd;
  const vz = (-mx * sy + mz * cy) * spd;

  const [nx, nz] = collide(p.x + vx * dt, p.z + vz * dt, 0.4, p.y);
  p.x = nx;
  p.z = nz;

  // === Вертикаль (упрощённо, пол ровный) ===
  p.y = 0;

  // === Стамина и пульс ===
  if (running) {
    p.stam = Math.max(0, p.stam - (bad ? 26 : 18) * dt);
    p.pulse = Math.min(200, p.pulse + (bad ? 36 : 22) * dt);
  } else {
    const rec = mag > 0.1 ? 8 : 14;
    p.stam = Math.min(100, p.stam + rec * (bad ? 0.6 : 1) * dt);
    p.pulse = Math.max(70, p.pulse - (mag > 0.1 ? 10 : 18) * dt);
  }

  // === Здоровье ===
  if (p.scaredT > 0) {
    p.scaredT -= dt;
    // Во время испуга максимальное здоровье снижается до 50
    if (p.hp > 50) p.hp = Math.min(p.hp, 50);
  } else {
    // Восстановление: 1 хп/с, если не бежим и не в стрессе
    if (!running && p.stam > 20) {
      p.hp = Math.min(p.maxHp, p.hp + 1 * dt);
    }
  }

  // === Смерть от сердца ===
  if (p.pulse > 175) {
    p.heartDanger += dt;
  } else {
    p.heartDanger = Math.max(0, p.heartDanger - dt * 2);
  }

  if (p.heartDanger > 4 || p.hp <= 0) {
    return die('heart');
  }

  // === ФОНАРЬ ===
  if (p.flash) {
    // Расход батареи: 1 т/с, при нагреве больше
    let drain = 1.0;
    if (p.flashHeat > 0.1) {
      drain += 0.05 * p.flashHeat;
    }
    p.bat = Math.max(0, p.bat - drain * dt);
    p.flashOnTime += dt;

    // Нагрев: после 120 секунд
    if (p.flashOnTime > 120) {
      p.flashHeat = Math.min(1, (p.flashOnTime - 120) / 180);
    }

    if (p.bat <= 0) setFlash(false);
  } else {
    // Остывание
    p.flashHeat = Math.max(0, p.flashHeat - dt / 45);
    p.flashOnTime = Math.max(0, p.flashOnTime - dt * 2);
  }

  // === Шаги ===
  const moved = Math.hypot(vx, vz) * dt;
  p.stepAcc += moved;
  const stepLen = p.crouch ? 1.5 : running ? 1.2 : 1.7;
  if (p.stepAcc > stepLen && mag > 0.1) {
    p.stepAcc = 0;
    snd('step_' + rndI(1, 14), {
      volume: p.crouch ? 0.25 : running ? 0.85 : 0.5
    });
  }

  // === Дыхание ===
  if (p.stam < 30 && !G.breathOn) {
    G.breathOn = true;
    G.breathSrc = music('breath', { volume: 0.5 });
  } else if (p.stam >= 40 && G.breathOn) {
    G.breathOn = false;
    stopSrc(G.breathSrc);
    G.breathSrc = null;
  }

  // === Камера ===
  p.bob += dt * (running ? 11 : 7);
  const eye = p.crouch ? 1.05 : 1.72;

  G.cam.position.set(
    p.x,
    p.y + eye + Math.sin(p.bob) * (running ? 0.055 : 0.022),
    p.z
  );
  G.cam.rotation.y = p.yaw;
  G.cam.rotation.x = p.pitch;
  G.cam.rotation.z = bad ? Math.sin(G.time * 3.5) * 0.015 : (mx * 0.008);

  // === Фонарь (слежение за камерой) ===
  if (G.flashLight) {
    G.flashLight.position.copyFrom(G.cam.position);
    const yaw = p.yaw;
    const pitch = p.pitch;
    G.flashLight.direction = new G.B.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)
    );

    // Яркость: тускнеет при нагреве
    const heatDim = 1 - 0.3 * p.flashHeat;
    const flick = p.bat < 15 ? (Math.random() < 0.12 ? 0.3 : 1) : 1;
    G.flashLight.intensity = p.flash ? 2.8 * heatDim * flick : 0;
  }

  // 3D модель фонаря в руке
  if (G.flashMesh) {
    const hm = G.flashMesh.hand;
    hm.position.copyFrom(G.cam.position);
    hm.rotation.set(p.pitch, p.yaw, 0);
    // Покачивание руки
    hm.position.x += Math.sin(p.bob) * 0.02;
    hm.position.y += Math.sin(p.bob * 2) * 0.015;
  }

  // Конус
  if (G.flashParent) {
    G.flashParent.position.copyFrom(G.cam.position);
    G.flashParent.rotation.set(p.pitch, p.yaw, 0);
    G.flashCone.setEnabled(p.flash);
  }

  if (G.dust) {
    if (p.flash) G.dust.start();
    else G.dust.stop();
  }

  // === Подбор предметов ===
  for (const pk of G.pickups) {
    if (pk.taken) continue;
    pk.t += dt;
    pk.mesh.position.y = pk.y + Math.sin(pk.t * 2.2) * 0.06;
    pk.mesh.rotation.y += dt * 1.6;

    if (Math.hypot(pk.x - p.x, pk.z - p.z) < 1.2) {
      pk.taken = true;
      pk.mesh.dispose();

      if (pk.kind === 'coin') {
        p.coins += pk.amount;
        snd('coin');
        toast('+ ' + pk.amount + ' монет');
      } else if (pk.kind === 'battery') {
        p.bat = Math.min(180, p.bat + 90); // +50%
        snd('key_take_1');
        toast('Батарея +50%');
      } else if (pk.kind === 'note') {
        p.notes++;
        snd('keys_take');
        toast('Записка ' + pk.noteIndex + ' / 5', 3200);
      } else if (pk.kind === 'key') {
        if (pk.keyId === 999) {
          p.exitKey = true;
          snd('key_exit_take_1');
          toast('Ключ от выхода получен!');
        } else {
          p.keys++;
          snd('key_take_1');
          toast('Ключ от комнаты ' + pk.keyId);
        }
      }
    }
  }
}

function setFlash(on) {
  const p = G.pl;
  if (p.flash === on) return;

  // Штраф за частое переключение
  if (on) {
    p.flashTogglePenalty += 1.5;
  }

  p.flash = on;
  snd(on ? 'flashlight_on' : 'flashlight_off');
  if (G.ui.flashBtn) G.ui.flashBtn.classList.toggle('on', on);
}

/* ================= ВЗАИМОДЕЙСТВИЕ ================= */
function findInteract() {
  const ray = G.cam.getForwardRay(3.6);
  const hit = G.scene.pickWithRay(ray, m =>
    G.interact.some(i => i.mesh === m)
  );
  if (hit && hit.hit) {
    const it = G.interact.find(i => i.mesh === hit.pickedMesh);
    if (it) return it;
  }
  return null;
}

function interactState(it) {
  if (!it) return 'idle';

  if (it.kind === 'door') {
    const d = it.ref;
    if (d.isExit) return G.pl.exitKey ? 'ok' : 'locked';
    if (d.open) return 'idle';
    return (G.pl.keys > 0 || d.unlocked) ? 'ok' : 'locked';
  }
  return 'ok';
}

function doInteract() {
  if (G.state !== 'play') return;
  const it = findInteract();
  if (!it) return;

  const st = interactState(it);

  if (it.kind === 'door') {
    const d = it.ref;

    if (d.open) {
      d.target = 0;
      d.open = false;
      d.wall.on = true;
      snd('door_close_' + rndI(1, 2));
      return;
    }

    if (st === 'locked') {
      snd('door_locked_' + rndI(1, 4));
      toast(d.isExit ? 'Нужен ключ от выхода' : 'Заперто. Нужен ключ.');
      return;
    }

    if (d.isExit) {
      if (!G.pl.exitKey) return;
      snd('lock_open');
      win();
      return;
    }

    if (!d.unlocked) {
      if (G.pl.keys > 0) {
        G.pl.keys--;
        d.unlocked = true;
        snd('lock_open');
        if (d.room) d.room.opened = true;
      } else {
        snd('door_locked_' + rndI(1, 4));
        return;
      }
    }

    d.open = true;
    d.target = 1.5;
    d.wall.on = false;
    G.pl.doors++;
    snd('door_open_1');

    // Шанс скримера за дверью
    if (Math.random() < 0.3 * G.D.scare) {
      const v = G.vol;
      v.x = d.x + Math.sin(d.rot) * 1.4;
      v.z = d.z + Math.cos(d.rot) * 1.4;
      v.scareKind = 'door';
      v.scareLife = 1.0;
      snd(pick(['scream_1', 'scream_2']), { volume: 0.7 });
      G.pl.pulse += 25;
      G.pl.scaredT = 10;
      flashScreen();
    }
  }
}

/* ================= HUD ================= */
function buildHUD() {
  const r = G.root;
  const hud = document.createElement('div');
  hud.id = 'g-hud';
  hud.innerHTML = `
    <div id="g-health">
      <div id="g-health-bg"></div>
      <div id="g-health-fill"></div>
      <span id="g-health-text">100/100</span>
    </div>
    <div id="g-battery">
      <div id="g-bat-fill"></div>
      <span id="g-bat-text">180</span>
    </div>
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
    <div id="g-vign"></div>
    <div id="g-flashfx"></div>
    <div id="g-blur"></div>
  `;
  r.appendChild(hud);

  // Пауза
  const panel = document.createElement('div');
  panel.id = 'g-pausepanel';
  panel.innerHTML = `
    <div class="pp-box">
      <div class="pp-title">ПАУЗА</div>
      <div class="pp-info" id="pp-info"></div>
      <button class="pp-btn" id="pp-resume">Вернуться в игру</button>
      <button class="pp-btn ghost" id="pp-exit">Выйти в меню</button>
    </div>
  `;
  r.appendChild(panel);

  // Смерть
  const death = document.createElement('div');
  death.id = 'g-death';
  death.innerHTML = '<img id="g-goodnight" alt="">';
  r.appendChild(death);

  // Результаты
  const res = document.createElement('div');
  res.id = 'g-results';
  res.innerHTML = `
    <div class="pp-box">
      <div class="pp-title" id="res-title"></div>
      <div class="pp-info" id="res-info"></div>
      <button class="pp-btn" id="res-menu">В меню</button>
      <button class="pp-btn ghost" id="res-retry">Новая игра</button>
    </div>
  `;
  r.appendChild(res);

  G.ui.hud = hud;
  G.ui.health = hud.querySelector('#g-health-fill');
  G.ui.healthText = hud.querySelector('#g-health-text');
  G.ui.batFill = hud.querySelector('#g-bat-fill');
  G.ui.batText = hud.querySelector('#g-bat-text');
  G.ui.info = hud.querySelector('#g-info');
  G.ui.reticle = hud.querySelector('#g-reticle');
  G.ui.hint = hud.querySelector('#g-hint');
  G.ui.stick = hud.querySelector('#g-stick');
  G.ui.flashBtn = hud.querySelector('#g-flash');
  G.ui.crouchBtn = hud.querySelector('#g-crouch');
  G.ui.useBtn = hud.querySelector('#g-use');
  G.ui.toast = hud.querySelector('#g-toast');
  G.ui.pause = hud.querySelector('#g-pause');
  G.ui.panel = panel;
  G.ui.ppInfo = panel.querySelector('#pp-info');
  G.ui.death = death;
  G.ui.goodnight = death.querySelector('#g-goodnight');
  G.ui.results = res;
  G.ui.resTitle = res.querySelector('#res-title');
  G.ui.resInfo = res.querySelector('#res-info');
  G.ui.vign = hud.querySelector('#g-vign');
  G.ui.flashfx = hud.querySelector('#g-flashfx');
  G.ui.blur = hud.querySelector('#g-blur');

  // Текстуры сердца и батареи
  const healthBgUrl = (window.GameAssets && window.GameAssets['health_bg']) ||
    './Текстуры/Здоровье/Здоровье фон.png';
  const healthUrl = (window.GameAssets && window.GameAssets['health']) ||
    './Текстуры/Здоровье/Здоровье.png';
  const goodnightUrl = (window.GameAssets && window.GameAssets['good_night']) ||
    './Текстуры/Игра/Good night!.png';

  hud.querySelector('#g-health-bg').style.backgroundImage = 'url("' + healthBgUrl + '")';
  G.ui.health.style.backgroundImage = 'url("' + healthUrl + '")';
  G.ui.goodnight.src = goodnightUrl;

  // === События ===
  const on = (t, e, f, o) => {
    t.addEventListener(e, f, o);
    G.listeners.push([t, e, f, o]);
  };

  on(window, 'keydown', e => {
    if (e.repeat) return;
    G.input.keys[e.code] = true;
    if (e.code === 'Escape') togglePause();
    if (e.code === 'KeyF') setFlash(!G.pl.flash);
    if (e.code === 'KeyC' || e.code === 'ControlLeft') toggleCrouch();
    if (e.code === 'KeyE' || e.code === 'Space') {
      doInteract();
      e.preventDefault();
    }
    axis();
  });

  on(window, 'keyup', e => {
    G.input.keys[e.code] = false;
    axis();
  });

  on(G.canvas, 'pointerdown', e => {
    if (e.pointerType === 'mouse' && !document.pointerLockElement) {
      try { G.canvas.requestPointerLock(); } catch (x) {}
    }
  });

  on(window, 'pointermove', e => {
    if (document.pointerLockElement === G.canvas) {
      G.pl.yaw += e.movementX * 0.0022;
      G.pl.pitch = clamp(G.pl.pitch + e.movementY * 0.0022, -1.4, 1.4);
    }
  });

  // Джойстик
  const stick = G.ui.stick;
  const upd = e => {
    const rc = stick.getBoundingClientRect();
    let dx = (e.clientX - rc.left - rc.width / 2) / (rc.width / 2);
    let dy = (e.clientY - rc.top - rc.height / 2) / (rc.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    G.input.mx = dx;
    G.input.mz = -dy;
    stick.firstElementChild.style.transform =
      'translate(' + dx * 30 + 'px,' + dy * 30 + 'px)';
  };

  on(stick, 'pointerdown', e => {
    e.stopPropagation();
    e.preventDefault();
    G.input.stickId = e.pointerId;
    try { stick.setPointerCapture(e.pointerId); } catch (x) {}
    upd(e);
  });
  on(stick, 'pointermove', e => {
    if (G.input.stickId === e.pointerId) upd(e);
  });
  on(window, 'pointerup', e => {
    if (e.pointerId === G.input.stickId) {
      G.input.stickId = null;
      G.input.mx = 0;
      G.input.mz = 0;
      stick.firstElementChild.style.transform = '';
    }
  });

  on(G.ui.flashBtn, 'click', () => setFlash(!G.pl.flash));
  on(G.ui.crouchBtn, 'click', toggleCrouch);
  on(G.ui.useBtn, 'click', doInteract);
  on(G.ui.pause, 'click', togglePause);
  on(panel.querySelector('#pp-resume'), 'click', togglePause);
  on(panel.querySelector('#pp-exit'), 'click', () => {
    saveGame();
    exitToMenu();
  });
  on(res.querySelector('#res-menu'), 'click', exitToMenu);
  on(res.querySelector('#res-retry'), 'click', () => {
    try { localStorage.removeItem(SAVE_KEY); } catch (x) {}
    Game.start(Object.assign({}, G.opts, {
      seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      resume: false,
      eraseSave: true
    }));
  });

  on(window, 'resize', () => {
    if (G.eng) G.eng.resize();
    applyQuality();
  });

  on(document, 'visibilitychange', () => {
    if (document.hidden && G.state === 'play' && !G.paused) togglePause();
  });

  setFlash(true);
}

function axis() {
  const k = G.input.keys;
  if (G.input.stickId == null) {
    G.input.mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    G.input.mz = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
  }
  G.input.run = !!(k.ShiftLeft || k.ShiftRight);
}

function toggleCrouch() {
  G.pl.crouch = !G.pl.crouch;
  if (G.ui.crouchBtn) G.ui.crouchBtn.classList.toggle('on', G.pl.crouch);
}

let toastT = null;
function toast(t, ms) {
  const e = G.ui.toast;
  if (!e) return;
  e.textContent = t;
  e.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove('show'), ms || 2200);
}

function flashScreen() {
  const e = G.ui.flashfx;
  if (!e) return;
  e.style.opacity = 0.75;
  setTimeout(() => e.style.opacity = 0, 130);
}

function updateHUD() {
  const p = G.pl;

  // Здоровье
  const pct = clamp(p.hp / p.maxHp * 100, 0, 100);
  G.ui.health.style.width = pct + '%';
  G.ui.healthText.textContent = Math.round(p.hp) + '/' + p.maxHp;

  // Батарея
  const bpct = clamp(p.bat / 180 * 100, 0, 100);
  G.ui.batFill.style.width = bpct + '%';
  G.ui.batText.textContent = Math.round(p.bat) + ' т/с';

  // Информация
  G.ui.info.textContent =
    'КЛЮЧИ ' + p.keys +
    ' · ДВЕРИ ' + p.doors + '/15' +
    ' · МОНЕТЫ ' + p.coins +
    ' · ЗАПИСКИ ' + p.notes + '/5' +
    (p.exitKey ? ' · 🔑ВЫХОД' : '') +
    ' · ' + G.D.label;

  // Прицел
  const it = findInteract();
  const st = interactState(it);
  G.ui.reticle.className = st;
  G.ui.hint.textContent = it
    ? (it.kind === 'door'
        ? (st === 'locked' ? 'Заперто' : it.ref.open ? 'Закрыть' : 'Открыть')
        : '')
    : '';

  // Визуальные эффекты
  const bad = p.stam < 25 || p.pulse > 150;
  G.ui.blur.style.opacity = bad ? 0.45 : 0;
  G.ui.vign.style.opacity = clamp((p.pulse - 100) / 100, 0, 0.75);
}

/* ================= ПАУЗА / СМЕРТЬ / ПОБЕДА ================= */
function togglePause() {
  if (G.state !== 'play') return;
  G.paused = !G.paused;
  G.timeScale = G.paused ? 0.25 : 1;
  G.ui.hud.style.display = G.paused ? 'none' : '';
  G.ui.panel.classList.toggle('show', G.paused);

  if (G.paused) {
    G.ui.ppInfo.innerHTML =
      'Время: ' + fmtTime(G.time) + '<br>' +
      'Ключи: ' + G.pl.keys + ' · Двери: ' + G.pl.doors + '/15<br>' +
      'Монеты: ' + G.pl.coins + ' · Записки: ' + G.pl.notes + '/5<br>' +
      'Сложность: ' + G.D.label + '<br>' +
      'Пульс: ' + Math.round(G.pl.pulse) + ' · Батарея: ' + Math.round(G.pl.bat) + ' т/с';
    saveGame();
  } else {
    applyQuality();
  }
  snd('btn_click');
}

function die(cause) {
  if (G.state !== 'play' && G.state !== 'boss') return;
  G.state = 'dying';
  G.deathCause = cause;
  G.deathT0 = G.time;

  try { localStorage.removeItem(SAVE_KEY); } catch (x) {}

  stopSrc(G.chaseSrc);
  G.chaseSrc = null;
  stopSrc(G.breathSrc);
  G.breathSrc = null;

  G.ui.hud.style.display = 'none';
  snd('fall');
  snd('crash');

  const lose = music('lose_theme', { loop: false, volume: 0.9 });
  G.loseSrc = lose;

  // Чёрно-белый экран
  setTimeout(() => {
    G.ui.death.classList.add('show');
  }, 900);

  // Результаты через 6 секунд (по длительности аудио)
  setTimeout(() => showResults(false), 900 + 6000 + 400);
}

function win() {
  if (G.state !== 'play') return;
  G.state = 'win';
  try { localStorage.removeItem(SAVE_KEY); } catch (x) {}
  stopSrc(G.chaseSrc);
  G.chaseSrc = null;
  snd('key_exit_take_1');
  G.ui.hud.style.display = 'none';
  setTimeout(() => showResults(true), 1400);
}

function showResults(won) {
  if (G.resultsShown) return;
  G.resultsShown = true;
  G.ui.death.classList.remove('show');

  const p = G.pl;
  G.ui.resTitle.textContent = won
    ? 'ТЫ СВОБОДЕН'
    : (G.deathCause === 'heart' ? 'СЕРДЦЕ НЕ ВЫДЕРЖАЛО' : 'ВОЛАНД НАСТИГ ТЕБЯ');

  G.ui.resInfo.innerHTML =
    'Время: ' + fmtTime(G.time) + '<br>' +
    'Двери: ' + p.doors + '/15 · Ключи: ' + p.keys + '<br>' +
    'Монеты: ' + p.coins + ' · Записки: ' + p.notes + '/5<br>' +
    'Сложность: ' + G.D.label + '<br>' +
    'Итог: ' + (won ? 'ПОБЕГ' : 'ПОРАЖЕНИЕ');

  G.ui.results.classList.add('show');
}

function exitToMenu() {
  Game.stop();
  import('./menu.js').then(m => {
    if (m && m.Menu) m.Menu.start('title', { veil: 'black' });
  }).catch(() => location.reload());
}

/* ================= СОХРАНЕНИЕ ================= */
function saveGame() {
  if (G.state !== 'play') return;
  try {
    const p = G.pl;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 30,
      savedAt: Date.now(),
      time: G.time,
      seed: G.seed,
      diff: G.diff,
      keys: p.keys,
      notes: p.notes,
      coins: p.coins,
      doors: p.doors,
      exitKey: p.exitKey,
      pl: {
        x: p.x, y: p.y, z: p.z,
        yaw: p.yaw, pitch: p.pitch,
        hp: p.hp, maxHp: p.maxHp,
        stam: p.stam, bat: p.bat, pulse: p.pulse
      },
      doorsState: G.doors.map(d => ({
        open: d.open,
        unlocked: d.unlocked
      })),
      taken: G.pickups.map(pk => pk.taken)
    }));
  } catch (x) {}
}

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    return s && s.v === 30 ? s : null;
  } catch (x) { return null; }
}

/* ================= ПРИМЕНЕНИЕ СОХРАНЕНИЯ ================= */
function applySave(s) {
  const p = G.pl;
  G.time = s.time || 0;
  p.x = s.pl.x;
  p.y = s.pl.y;
  p.z = s.pl.z;
  p.yaw = s.pl.yaw;
  p.pitch = s.pl.pitch || 0;
  p.hp = s.pl.hp;
  p.maxHp = s.pl.maxHp;
  p.stam = s.pl.stam;
  p.bat = s.pl.bat;
  p.pulse = s.pl.pulse;
  p.keys = s.keys;
  p.notes = s.notes;
  p.coins = s.coins;
  p.doors = s.doors;
  p.exitKey = s.exitKey;

  (s.doorsState || []).forEach((ds, i) => {
    const d = G.doors[i];
    if (!d) return;
    d.open = ds.open;
    d.unlocked = ds.unlocked;
    d.wall.on = !ds.open;
    d.target = ds.open ? 1.5 : 0;
    d.angle = d.target;
    d.pivot.rotation.y = d.rot + d.angle;
  });

  (s.taken || []).forEach((t, i) => {
    const pk = G.pickups[i];
    if (pk && t) {
      pk.taken = true;
      pk.mesh.dispose();
    }
  });
}

/* ================= ЦИКЛ ================= */
function tick(dt) {
  G.time += dt;

  if (G.state === 'play') {
    updatePlayer(dt);
    updateVoland(dt);
    updateScare(dt);
  } else if (G.state === 'dying') {
    const k = clamp((G.time - G.deathT0) / 1.4, 0, 1);
    G.cam.position.y = lerp(G.pl.y + 1.7, 0.3, k);
    G.cam.rotation.z = lerp(0, 1.3, k);
    G.cam.rotation.x = lerp(G.pl.pitch, 0.5, k);
  }

  // Двери
  for (const d of G.doors) {
    d.angle = lerp(d.angle, d.target, clamp(dt * 6, 0, 1));
    d.pivot.rotation.y = d.rot + d.angle;
  }

  // Галлюцинации
  for (let i = G.halluc.length - 1; i >= 0; i--) {
    const h = G.halluc[i];
    h.life -= dt;
    h.m.material.alpha = h.life * 0.5;
    if (h.life <= 0) {
      h.m.dispose();
      G.halluc.splice(i, 1);
    }
  }

  // Сердцебиение
  G.heartT -= dt;
  if (G.heartT <= 0 && G.state === 'play') {
    const p = G.pl;
    G.heartT = 60 / clamp(p.pulse, 60, 200);
    if (p.pulse > 110) {
      snd(p.pulse > 160 ? 'heart_2' : 'heart_1', {
        volume: clamp((p.pulse - 100) / 100, 0.2, 0.9)
      });
    }
  }

  // Атмосферные звуки
  G.ambT -= dt;
  if (G.ambT <= 0) {
    G.ambT = rnd(18, 34);
    snd(pick(['scary_' + rndI(1, 16), 'storm_' + rndI(1, 9)]), {
      volume: rnd(0.2, 0.5)
    });
  }

  // Автосохранение
  G.saveT -= dt;
  if (G.saveT <= 0) {
    G.saveT = 8;
    saveGame();
  }

  updateHUD();
}

function loop() {
  const now = performance.now();
  let dt = (now - G.last) / 1000;
  G.last = now;
  if (!(dt > 0)) dt = 1 / 60;
  if (dt > 0.25) dt = 0.25;
  dt *= G.timeScale;

  G.acc += dt;
  const F = 1 / 60;
  let n = 0;
  while (G.acc >= F && n < 5) {
    tick(F);
    G.acc -= F;
    n++;
  }
  if (n >= 5) G.acc = 0;

  if (now - G.lastRender >= 1000 / G.hz - 1) {
    G.lastRender = now;
    try { G.scene.render(); } catch (x) {}
  }
}

/* ================= ЗАПУСК / ОСТАНОВКА ================= */
const Game = {
  async start(opts) {
    if (G.running) return;
    G.running = true;
    G.opts = opts || {};
    G.seed = opts.seed || ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    G.rng = mulberry32(G.seed);
    G.diff = opts.diff || 'normal';
    G.D = {
      easy:     { label: 'ЛЁГКИЙ',        spd: 0.72, chase: 3.4, scare: 0.55, see: 20 },
      normal:   { label: 'НОРМАЛЬНЫЙ',    spd: 1.0,  chase: 4.4, scare: 1.0,  see: 24 },
      hard:     { label: 'СЛОЖНЫЙ',       spd: 1.18, chase: 5.2, scare: 1.35, see: 28 },
      veryhard: { label: 'ОЧЕНЬ СЛОЖНЫЙ', spd: 1.35, chase: 6.0, scare: 1.7,  see: 32 }
    }[G.diff] || { label: 'НОРМАЛЬНЫЙ', spd: 1.0, chase: 4.4, scare: 1.0, see: 24 };

    G.canvas = document.getElementById('renderCanvas') || document.querySelector('canvas');
    if (!G.canvas) {
      G.canvas = document.createElement('canvas');
      G.canvas.id = 'renderCanvas';
      document.body.appendChild(G.canvas);
    }

    await loadBabylon();
    buildEngine();
    buildPhysics();
    buildTextures();
    buildMaterials();

    // Генерация карты
    const layout = generateMansion();

    // Игрок в холле (центр)
    G.pl.x = 0;
    G.pl.z = 0;
    G.pl.yaw = Math.PI;
    G.pl.hp = G.pl.maxHp = 100;
    G.pl.bat = 180;

    // Свет
    G.hemi = new G.B.HemisphericLight('hemi', new G.B.Vector3(0, 1, 0), G.scene);
    G.hemi.intensity = 0.1;
    G.hemi.diffuse = new G.B.Color3(0.5, 0.55, 0.7);

    G.moon = new G.B.DirectionalLight('moon', new G.B.Vector3(-0.4, -1, 0.3), G.scene);
    G.moon.intensity = 0.08;
    G.moon.diffuse = new G.B.Color3(0.5, 0.6, 0.9);

    buildFlashlight();
    buildVoland();
    buildHUD();

    // Воланд далеко
    placeVolandFar();

    // Запуск
    G.state = 'play';
    G.last = performance.now();
    G.lastRender = 0;
    requestAnimationFrame(loop);

    // Восстановление из сохранения
    if (opts.resume) {
      const s = loadSave();
      if (s) applySave(s);
    }

    // Интро-музыка
    music('menu_theme', { volume: 0.7, loop: true });
    setTimeout(() => {
      stopSrc(G.ambSrc);
      G.ambSrc = music('amb_noise', { volume: 0.5 });
      G.vol.scareT = 15;
    }, 60000);
  },

  stop() {
    G.running = false;
    G.state = 'boot';
    G.paused = false;
    cancelAnimationFrame(G.loopRaf);
    stopSrc(G.chaseSrc);
    stopSrc(G.ambSrc);
    stopSrc(G.breathSrc);
    stopSrc(G.loseSrc);
    G.chaseSrc = null;
    G.ambSrc = null;
    G.breathSrc = null;
    G.loseSrc = null;

    for (const [t, e, f, o] of G.listeners) {
      try { t.removeEventListener(e, f, o); } catch (x) {}
    }
    G.listeners.length = 0;

    if (G.scene) {
      try { G.scene.dispose(); } catch (x) {}
      G.scene = null;
    }
    if (G.eng) {
      try { G.eng.dispose(); } catch (x) {}
      G.eng = null;
    }
    G.walls.length = 0;
    G.doors.length = 0;
    G.pickups.length = 0;
    G.rooms.length = 0;
    G.interact.length = 0;
    G.shadowCasters.length = 0;
    G.halluc.length = 0;
    G.spatial.length = 0;
  },

  get state() { return G.state; },
  get paused() { return G.paused; }
};

window.Game = Game;

export { Game };
