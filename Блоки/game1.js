// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ (game1). Babylon.js + Web Audio.
// Особняк по плану (3 этажа), мебель, двери, БУ, Воланд, физика звука,
// сердце/пульс, GameBoy Horror, показ особняка, смерть/победа/результаты.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const L = (a, m, c, e, lv) => {
  try { if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)
      ('game1', a, m, c, e); } catch (x) {}
};

// ==================== КОНСТАНТЫ ====================
const C = {
  HP_MAX: 100, REGEN_RATE: 0.5, REGEN_DELAY: 10, FEAR_LIGHT_CAP: 80, FEAR_HEAVY_CAP: 50,
  PULSE: { normal: 65, light: 120, heavy: 150 },
  SPEED: { normal: 1, fearBoost: 1.25, fearDecay: 0.03, fearMin: 0.8, run: 1.5 },
  INVULN: 1.5,
  WALL_ATT: 0.15, DOOR_ATT: 0.25, FLOOR_ATT: 0.05,
  BOO_HP: [50, 250], BOO_CHASE_ESC: [30, 60], BOO_BREAK: [5, 10], BOO_VOICE: [5, 15],
  SUCK_DMG: [0, 10], SUCK_PLAYER_DPS: 10, // 1 хп / 0.1 сек
  LIGHTNING: [40, 60], SCARY: [30, 45], SCARY_STREAM: 0.4,
  VOLAND_DELAY: 60, VOLAND_BREAK_CH: 0.2, VOLAND_FLANK_CH: 0.2,
  SHOWCASE: [0, 2.2, 4.5, 6.5, 8.7, 11.0],
  DOORS_TOTAL: 15, BOO_TOTAL: 10, COIN_TOTAL: 25, KEY_TOTAL: 5,
  ECHO_MIN: 14, ECHO_GAIN: 0.32, ECHO_MS: 120,
  FREEZE_DIST: 26, SLEEP_V: 0.05, SLEEP_T: 0.6
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ==================== КАРТА (по трём планам) ====================
// x→ восток, z→ юг. y — этаж. w/d — размеры. doors: [{to, x, z, side, locked}]
// furn: тип мебели для генератора. windows: стороны с окнами.
const M = {
  floors: {
    1: { name: 'Улица / Ресторан', rooms: [
      { id:'1-zal',   name:'ЗАЛ',            x:0,  z:0,  w:5,  d:24, type:'hall',  furn:['counter','table','chair','chair','lamp'], windows:['west'],
        doors:[{to:'1-101',x:5,z:19,side:'e'},{to:'1-105',x:5,z:11,side:'e'},{to:'1-107',x:5,z:3,side:'e'}] },
      { id:'1-107',   name:'Номер 107',      x:5,  z:0,  w:8,  d:8,  type:'room',  furn:['bed','wardrobe','table','chair','lamp','chest'], windows:['north'],
        doors:[{to:'1-zal',x:5,z:3,side:'w'},{to:'1-108',x:13,z:4,side:'e'},{to:'1-st',x:10,z:8,side:'s'}] },
      { id:'1-108',   name:'Номер 108',      x:17, z:0,  w:8,  d:8,  type:'room',  furn:['bed','wardrobe','table','lamp'], windows:['north'],
        doors:[{to:'1-107',x:17,z:4,side:'w'},{to:'1-st',x:19,z:8,side:'s'},{to:'1-106',x:21,z:8,side:'s'}] },
      { id:'1-105',   name:'Люкс 105',       x:5,  z:8,  w:8,  d:8,  type:'lux',   furn:['bed2','wardrobe','wardrobe','table','chair','lamp','gramophone','chest'], windows:['south'],
        doors:[{to:'1-zal',x:5,z:11,side:'w'},{to:'1-t2',x:13,z:12,side:'e'}] },
      { id:'1-t2',    name:'Туалет',         x:13, z:8,  w:4,  d:8,  type:'toilet',furn:['sink','toilet'], windows:[],
        doors:[{to:'1-105',x:13,z:12,side:'w'},{to:'1-106',x:17,z:12,side:'e'},{to:'1-st',x:15,z:8,side:'n'}] },
      { id:'1-106',   name:'Люкс 106',       x:17, z:8,  w:8,  d:8,  type:'lux',   furn:['bed2','wardrobe','table','lamp','radio','chest'], windows:['south'],
        doors:[{to:'1-t2',x:17,z:12,side:'w'},{to:'1-108',x:21,z:8,side:'n'},{to:'1-102',x:21,z:16,side:'s'}] },
      { id:'1-101',   name:'Номер 101',      x:5,  z:16, w:8,  d:8,  type:'room',  furn:['bed','wardrobe','chair','lamp','chest'], windows:['south'],
        doors:[{to:'1-zal',x:5,z:19,side:'w'},{to:'1-102',x:13,z:20,side:'e'}] },
      { id:'1-102',   name:'Номер 102',      x:17, z:16, w:8,  d:8,  type:'room',  furn:['bed','wardrobe','table','lamp'], windows:['south'],
        doors:[{to:'1-101',x:17,z:20,side:'w'},{to:'1-106',x:21,z:16,side:'n'},{to:'1-103',x:25,z:20,side:'e'}] },
      { id:'1-t1',    name:'Туалет',         x:25, z:0,  w:5,  d:7,  type:'toilet',furn:['sink','toilet'], windows:['east'],
        doors:[{to:'1-104',x:27,z:7,side:'s'}] },
      { id:'1-104',   name:'Люкс 104',       x:25, z:7,  w:5,  d:9,  type:'lux',   furn:['bed2','wardrobe','lamp','radio'], windows:['east'],
        doors:[{to:'1-t1',x:27,z:7,side:'n'},{to:'1-103',x:27,z:16,side:'s'},{to:'1-108',x:25,z:11,side:'w'}] },
      { id:'1-103',   name:'Номер 103',      x:25, z:16, w:5,  d:8,  type:'room',  furn:['bed','wardrobe','lamp','chest'], windows:['east'],
        doors:[{to:'1-104',x:27,z:16,side:'n'},{to:'1-102',x:25,z:20,side:'w'}] },
      { id:'1-st',    name:'Лестница',       x:13, z:0,  w:4,  d:8,  type:'stairs',furn:[], windows:[],
        doors:[{to:'1-107',x:13,z:4,side:'w'},{to:'1-108',x:17,z:4,side:'e'},{to:'1-t2',x:15,z:8,side:'s'}], up:'2-st', down:null }
    ]},
    2: { name: 'Этаж 2', rooms: [
      { id:'2-t1',    name:'Туалет',         x:0,  z:0,  w:5,  d:7,  type:'toilet',furn:['sink','toilet'], windows:['west'],
        doors:[{to:'2-202',x:5,z:4,side:'e'},{to:'2-203',x:2,z:7,side:'s'}] },
      { id:'2-203',   name:'Номер 203',      x:0,  z:7,  w:5,  d:9,  type:'room',  furn:['bed','wardrobe','lamp','chest'], windows:['west'],
        doors:[{to:'2-t1',x:2,z:7,side:'n'},{to:'2-204',x:5,z:12,side:'e'}] },
      { id:'2-202',   name:'Люкс 202',       x:5,  z:0,  w:8,  d:8,  type:'lux',   furn:['bed2','wardrobe','wardrobe','table','chair','lamp','gramophone'], windows:['north'],
        doors:[{to:'2-t1',x:5,z:4,side:'w'},{to:'2-st',x:13,z:4,side:'e'},{to:'2-201',x:17,z:4,side:'e'}] },
      { id:'2-st',    name:'Лестница',       x:13, z:0,  w:4,  d:8,  type:'stairs',furn:[], windows:[],
        doors:[{to:'2-202',x:13,z:4,side:'w'},{to:'2-201',x:17,z:4,side:'e'},{to:'2-t2',x:15,z:8,side:'s'}], up:'3-st', down:'1-st' },
      { id:'2-201',   name:'Люкс 201',       x:17, z:0,  w:8,  d:8,  type:'lux',   furn:['bed2','wardrobe','table','lamp','radio','chest'], windows:['north'],
        doors:[{to:'2-st',x:17,z:4,side:'w'},{to:'2-202',x:17,z:4,side:'w'},{to:'2-206',x:21,z:8,side:'s'},{to:'2-209',x:25,z:4,side:'e'}] },
      { id:'2-t2',    name:'Туалет',         x:13, z:8,  w:4,  d:8,  type:'toilet',furn:['sink','toilet'], windows:[],
        doors:[{to:'2-st',x:15,z:8,side:'n'},{to:'2-205',x:15,z:16,side:'s'},{to:'2-206',x:17,z:12,side:'e'}] },
      { id:'2-206',   name:'Номер 206',      x:17, z:8,  w:8,  d:8,  type:'room',  furn:['bed','wardrobe','table','lamp'], windows:['south'],
        doors:[{to:'2-201',x:21,z:8,side:'n'},{to:'2-t2',x:17,z:12,side:'w'},{to:'2-207',x:21,z:16,side:'s'}] },
      { id:'2-209',   name:'Номер 209',      x:25, z:0,  w:5,  d:8,  type:'room',  furn:['bed','wardrobe','lamp','chest'], windows:['east'],
        doors:[{to:'2-201',x:25,z:4,side:'w'},{to:'2-208',x:27,z:8,side:'s'}] },
      { id:'2-204',   name:'Номер 204',      x:5,  z:16, w:8,  d:8,  type:'room',  furn:['bed','wardrobe','chair','lamp'], windows:['south'],
        doors:[{to:'2-203',x:5,z:20,side:'w'},{to:'2-205',x:13,z:20,side:'e'}] },
      { id:'2-205',   name:'Люкс 205',       x:13, z:16, w:4,  d:8,  type:'lux',   furn:['bed2','wardrobe','lamp'], windows:[],
        doors:[{to:'2-204',x:13,z:20,side:'w'},{to:'2-t2',x:15,z:16,side:'n'},{to:'2-207',x:17,z:20,side:'e'}] },
      { id:'2-207',   name:'Номер 207',      x:17, z:16, w:8,  d:8,  type:'room',  furn:['bed','wardrobe','table','lamp','chest'], windows:['south'],
        doors:[{to:'2-206',x:21,z:16,side:'n'},{to:'2-205',x:17,z:20,side:'w'},{to:'2-208',x:25,z:20,side:'e'}] },
      { id:'2-208',   name:'Люкс 208',       x:25, z:16, w:5,  d:8,  type:'lux',   furn:['bed2','wardrobe','lamp','radio'], windows:['east'],
        doors:[{to:'2-209',x:27,z:8,side:'n'},{to:'2-207',x:25,z:20,side:'w'}] }
    ]},
    3: { name: 'Этаж 3', rooms: [
      { id:'3-303',   name:'Номер 303',      x:0,  z:0,  w:5,  d:9,  type:'room',  furn:['bed','wardrobe','lamp','chest'], windows:['west'],
        doors:[{to:'3-304',x:2,z:9,side:'s'},{to:'3-lux301',x:5,z:4,side:'e'}] },
      { id:'3-304',   name:'Номер 304',      x:0,  z:9,  w:5,  d:7,  type:'room',  furn:['bed','wardrobe','lamp'], windows:['west'],
        doors:[{to:'3-303',x:2,z:9,side:'n'},{to:'3-rest',x:5,z:12,side:'e'}] },
      { id:'3-lux301',name:'Люкс 301',       x:5,  z:0,  w:8,  d:8,  type:'lux',   furn:['bed2','wardrobe','wardrobe','table','chair','lamp','gramophone','chest'], windows:['north'],
        doors:[{to:'3-303',x:5,z:4,side:'w'},{to:'3-st',x:13,z:4,side:'e'},{to:'3-rest',x:9,z:8,side:'s'}] },
      { id:'3-st',    name:'Лестница',       x:13, z:0,  w:4,  d:8,  type:'stairs',furn:[], windows:[],
        doors:[{to:'3-lux301',x:13,z:4,side:'w'},{to:'3-lux302',x:17,z:4,side:'e'},{to:'3-t',x:15,z:8,side:'s'},{to:'3-attic',x:15,z:0,side:'n'}], up:'3-attic', down:'2-st' },
      { id:'3-t',     name:'Туалет',         x:13, z:8,  w:4,  d:8,  type:'toilet',furn:['sink','toilet'], windows:[],
        doors:[{to:'3-st',x:15,z:8,side:'n'},{to:'3-rest',x:15,z:16,side:'s'}] },
      { id:'3-attic', name:'Чердак',         x:13, z:-3, w:4,  d:3,  type:'attic', furn:['chest','chest','lamp'], windows:[],
        doors:[{to:'3-st',x:15,z:0,side:'s'}] },
      { id:'3-lux302',name:'Люкс 302',       x:17, z:0,  w:8,  d:8,  type:'lux',   furn:['bed2','wardrobe','table','lamp','radio','chest'], windows:['north'],
        doors:[{to:'3-st',x:17,z:4,side:'w'},{to:'3-305',x:25,z:4,side:'e'},{to:'3-rest',x:21,z:8,side:'s'}] },
      { id:'3-305',   name:'Номер 305',      x:25, z:0,  w:5,  d:9,  type:'room',  furn:['bed','wardrobe','lamp'], windows:['east'],
        doors:[{to:'3-lux302',x:25,z:4,side:'w'},{to:'3-306',x:27,z:9,side:'s'}] },
      { id:'3-306',   name:'Номер 306',      x:25, z:9,  w:5,  d:7,  type:'room',  furn:['bed','wardrobe','lamp','chest'], windows:['east'],
        doors:[{to:'3-305',x:27,z:9,side:'n'},{to:'3-rest',x:25,z:12,side:'w'}] },
      { id:'3-rest',  name:'Ресторан / Зал', x:5,  z:16, w:20, d:8,  type:'hall',  furn:['table','table','table','chair','chair','chair','chair','counter','gramophone','lamp','lamp'], windows:['south'],
        doors:[{to:'3-304',x:5,z:19,side:'w'},{to:'3-t',x:15,z:16,side:'n'},{to:'3-lux301',x:9,z:16,side:'n'},{to:'3-lux302',x:21,z:16,side:'n'},{to:'3-306',x:25,z:19,side:'e'},{to:'3-balc',x:15,z:16,side:'n'}] },
      { id:'3-balc',  name:'Общий балкон',   x:9,  z:-6, w:12, d:6,  type:'balcony',furn:['chair','chair','lamp'], windows:['north','east','west'],
        doors:[{to:'3-rest',x:15,z:0,side:'s'}] }
    ]}
  },
  // глобальные точки: выход (дверь на улицу), стартовая позиция
  exit: { room:'1-zal', x:2.5, z:23 },
  spawn: { room:'1-zal', x:2.5, z:21, yaw: Math.PI }
};

// ==================== BABYLON LOADER ====================
let B = null;
function loadBabylon() {
  return new Promise((res, rej) => {
    if (window.BABYLON) return res(window.BABYLON);
    const s = document.createElement('script');
    s.src = 'https://cdn.babylonjs.com/babylon.js';
    s.onload = () => res(window.BABYLON);
    s.onerror = () => rej(new Error('Babylon CDN недоступен'));
    document.head.appendChild(s);
  });
}

// ============================================================================
// ★ ФИЗИКА ЗВУКА (Realitic Atmosphere): окклюзия + эхо + дистанция ★
// ============================================================================
class Atmosphere {
  constructor(scene) { this.scene = scene; this.loops = new Map(); }
  // пересечение отрезка (источник→слушатель) с AABB стен комнат
  occlusion(from, to) {
    const eng = window.SoundsEngine;
    if (!eng?.ctx) return { att: 1, oc: 0 };
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    let att = 1 / (1 + d * 0.09);
    let oc = 0; // 0 = чисто, 1 = глухо
    if (from.floor !== to.floor) return { att: att * C.FLOOR_ATT, oc: 1 };
    const rooms = M.floors[to.floor]?.rooms || [];
    const rFrom = rooms.find(r => this.inRoom(from, r));
    const rTo = rooms.find(r => this.inRoom(to, r));
    if (!rFrom || !rTo) return { att, oc };
    if (rFrom.id !== rTo.id) {
      // через стену: ищем дверь на пути
      const door = (rFrom.doors || []).find(dd => dd.to === rTo.id);
      if (door && !this.doorClosed(door)) { att *= C.DOOR_ATT; oc = 0.5; }
      else { att *= C.WALL_ATT; oc = 1; }
    }
    return { att, oc };
  }
  doorClosed(door) { return doorsState[door.key] ? doorsState[door.key].closed : false; }
  inRoom(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.z >= r.z && p.z <= r.z + r.d; }
  // однократный звук с окклюзией и эхом
  playAt(id, pos, opts = {}) {
    const eng = window.SoundsEngine;
    if (!eng?.ctx || !eng.loadedBuffers[id]) return null;
    const listener = { x: player.x, z: player.z, floor: player.floor };
    const { att, oc } = this.occlusion(pos, listener);
    const vol = clamp((opts.volume ?? 1) * att, 0.001, 1.5);
    const pan = clamp((pos.x - listener.x) / 12, -1, 1);
    eng.play(id, { type: opts.type || 'effects', volume: vol, pan, reverb: oc > 0.4, tailFade: opts.tailFade });
    // эхо для дальних
    const d = Math.hypot(pos.x - listener.x, pos.z - listener.z);
    if (d > C.ECHO_MIN && !opts.noEcho) {
      setTimeout(() => {
        if (!player || this.dead) return;
        eng.play(id, { type: 'effects', volume: vol * C.ECHO_GAIN * 0.7, pan: -pan * 0.6, reverb: true });
      }, C.ECHO_MS + d * 4);
    }
    return id;
  }
  // цикличный эмбиент с окклюзией, обновляется каждый кадр
  loop(id, pos, baseVol = 1) {
    const key = id + '@' + (pos.room || '');
    if (!this.loops.has(key)) {
      const src = window.SoundsEngine?.play(id, { type: 'effects', loop: true, volume: 0.0001 });
      this.loops.set(key, { src, pos, baseVol });
    }
  }
  stopLoop(id, room) {
    const key = id + '@' + (room || '');
    const rec = this.loops.get(key);
    if (rec?.src) { try { window.SoundsEngine.stop(rec.src); } catch (e) {} this.loops.delete(key); }
  }
  tick() {
    const eng = window.SoundsEngine;
    if (!eng?.ctx) return;
    for (const [key, rec] of this.loops) {
      const { att } = this.occlusion(rec.pos, { x: player.x, z: player.z, floor: player.floor });
      const target = clamp(rec.baseVol * att, 0.0001, 1);
      const chain = eng._chains?.get?.(rec.src);
      if (chain?.g?.gain) {
        const t = eng.ctx.currentTime;
        chain.g.gain.setTargetAtTime(target, t, 0.4);
      }
    }
  }
}

// ==================== СОСТОЯНИЕ ДВЕРЕЙ ====================
let doorsState = {}; // key -> {closed, locked, mesh, anim}

// ============================================================================
// ★ ГЕНЕРАТОР ИНТЕРЬЕРА ★
// ============================================================================
function buildWorld(scene, B, quality) {
  const mats = {};
  const mat = (name, hex, opts = {}) => {
    if (mats[name]) return mats[name];
    const m = new B.StandardMaterial(name, scene);
    m.diffuseColor = B.Color3.FromHexString(hex);
    m.specularColor = new B.Color3(opts.spec ?? 0.08, opts.spec ?? 0.08, opts.spec ?? 0.1);
    if (opts.emis) m.emissiveColor = B.Color3.FromHexString(opts.emis);
    mats[name] = m; return m;
  };
  const wallM   = mat('wall',  '#3a2f2a');
  const wallM2  = mat('wall2', '#4a3a2e');
  const floorW  = mat('floorW','#5a4632');
  const floorC  = mat('floorC','#6b1f2a');
  const floorS  = mat('floorS','#2e2e33');
  const woodM   = mat('wood',  '#4a2f1d');
  const woodD   = mat('woodD', '#2e1c10');
  const goldM   = mat('gold',  '#8a6a2a', { spec: 0.5 });
  const clothM  = mat('cloth', '#7a1f24');
  const sheetM  = mat('sheet', '#cfc4b0');
  const metalM  = mat('metal', '#77777d', { spec: 0.6 });
  const darkM   = mat('dark',  '#15121a');
  const glassM  = mat('glass', '#9fc4d8', { spec: 0.8 });
  glassM.alpha = 0.35;
  const lampM   = mat('lamp',  '#ffd9a0', { emis: '#ff9a40' });
  const booM    = mat('boo',   '#e8f4ff', { emis: '#bfe8ff' });
  booM.alpha = 0.85;
  const volM    = mat('vol',   '#0a0a0e');
  const volEye  = mat('volEye','#ff2020', { emis: '#ff0000' });

  const root = new B.TransformNode('world', scene);
  const interactables = [];
  const lights = [];

  const box = (name, w, h, d, m, x, y, z, parent, rot = null) => {
    const p = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    p.material = m; p.position.set(x, y, z); p.parent = parent || root;
    if (rot) p.rotation.set(rot.x || 0, rot.y || 0, rot.z || 0);
    p.receiveShadows = true;
    return p;
  };
  const cyl = (name, d, h, m, x, y, z, parent, tess = 12) => {
    const p = B.MeshBuilder.CreateCylinder(name, { diameter: d, height: h, tessellation: tess }, scene);
    p.material = m; p.position.set(x, y, z); p.parent = parent || root;
    return p;
  };
  const sph = (name, d, m, x, y, z, parent) => {
    const p = B.MeshBuilder.CreateSphere(name, { diameter: d, segments: 10 }, scene);
    p.material = m; p.position.set(x, y, z); p.parent = parent || root;
    return p;
  };

  // ---- мебельные фабрики (детальные из примитивов) ----
  const F = {
    bed(r, x, z, ry) {
      const g = new B.TransformNode('bed', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('bedFrame', 2.1, 0.35, 1.3, woodD, 0, 0.18, 0, g);
      box('bedMatt', 2.0, 0.22, 1.2, sheetM, 0, 0.45, 0, g);
      box('bedBlank', 1.4, 0.10, 1.24, clothM, -0.25, 0.58, 0, g);
      box('bedPillow', 0.45, 0.14, 0.9, sheetM, 0.75, 0.62, 0, g);
      box('bedHead', 0.12, 0.9, 1.3, woodM, 1.05, 0.5, 0, g);
      for (const [lx, lz] of [[-0.95,-0.55],[-0.95,0.55],[0.95,-0.55],[0.95,0.55]])
        cyl('bedLeg', 0.1, 0.2, woodD, lx, 0.05, lz, g, 8);
      return g;
    },
    bed2(r, x, z, ry) { const g = F.bed(r, x, z, ry); g.getChildMeshes().forEach(m=>m.scale.x*=1.25); return g; },
    wardrobe(r, x, z, ry) {
      const g = new B.TransformNode('ward', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('wBody', 1.1, 2.2, 0.6, woodM, 0, 1.1, 0, g);
      const dl = box('wDoorL', 0.52, 2.0, 0.06, woodD, -0.27, 1.1, 0.33, g);
      const dr = box('wDoorR', 0.52, 2.0, 0.06, woodD, 0.27, 1.1, 0.33, g);
      dl.setPivotPoint(new B.Vector3(0.26, 0, 0)); dr.setPivotPoint(new B.Vector3(-0.26, 0, 0));
      cyl('wH1', 0.05, 0.18, goldM, -0.08, 1.1, 0.38, g, 6); cyl('wH2', 0.05, 0.18, goldM, 0.08, 1.1, 0.38, g, 6);
      box('wTop', 1.2, 0.12, 0.7, woodD, 0, 2.26, 0, g);
      box('wCrown', 1.3, 0.08, 0.8, goldM, 0, 2.36, 0, g);
      const obj = { kind:'wardrobe', node:g, doors:[dl,dr], open:0, target:0, x, z, room:r.id, coins: [rnd(0,3)|0, rnd(1,4)|0][Math.random()<0.5?0:1] };
      interactables.push(obj); return g;
    },
    chest(r, x, z, ry) {
      const g = new B.TransformNode('chest', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('cBody', 0.9, 0.45, 0.55, woodD, 0, 0.24, 0, g);
      const lid = box('cLid', 0.94, 0.16, 0.58, woodM, 0, 0.55, 0, g);
      lid.setPivotPoint(new B.Vector3(0, -0.08, -0.29));
      box('cBand1', 0.95, 0.06, 0.56, metalM, 0, 0.3, 0, g);
      box('cBand2', 0.95, 0.06, 0.56, metalM, 0, 0.12, 0, g);
      box('cLock', 0.12, 0.14, 0.06, goldM, 0, 0.42, 0.29, g);
      const obj = { kind:'chest', node:g, lid, open:0, target:0, x, z, room:r.id, coins: rndi(1,4) };
      interactables.push(obj); return g;
    },
    table(r, x, z, ry) {
      const g = new B.TransformNode('table', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('tTop', 1.2, 0.08, 0.8, woodM, 0, 0.76, 0, g);
      for (const [lx,lz] of [[-0.5,-0.3],[-0.5,0.3],[0.5,-0.3],[0.5,0.3]])
        box('tLeg', 0.09, 0.74, 0.09, woodD, lx, 0.37, lz, g);
      return g;
    },
    chair(r, x, z, ry) {
      const g = new B.TransformNode('chair', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('cSeat', 0.45, 0.06, 0.45, woodM, 0, 0.45, 0, g);
      box('cBack', 0.45, 0.6, 0.06, woodM, 0, 0.78, -0.2, g);
      for (const [lx,lz] of [[-0.18,-0.18],[-0.18,0.18],[0.18,-0.18],[0.18,0.18]])
        box('cLeg', 0.06, 0.44, 0.06, woodD, lx, 0.22, lz, g);
      return g;
    },
    lamp(r, x, z, ry) {
      const g = new B.TransformNode('lamp', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      cyl('lBase', 0.3, 0.06, metalM, 0, 0.03, 0, g, 10);
      cyl('lPole', 0.06, 1.5, metalM, 0, 0.78, 0, g, 8);
      const shade = B.MeshBuilder.CreateCylinder('lShade', { diameterTop: 0.3, diameterBottom: 0.6, height: 0.4 }, scene);
      shade.material = lampM; shade.position.set(0, 1.65, 0); shade.parent = g;
      const li = new B.PointLight('l' + Math.random(), new B.Vector3(x, 1.55, z), scene);
      li.diffuse = new B.Color3(1, 0.75, 0.45); li.intensity = 0.7; li.range = 7;
      lights.push(li);
      return g;
    },
    gramophone(r, x, z, ry) {
      const g = new B.TransformNode('gram', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('grBox', 0.7, 0.35, 0.55, woodD, 0, 0.18, 0, g);
      const horn = B.MeshBuilder.CreateCylinder('grHorn', { diameterTop: 0.7, diameterBottom: 0.12, height: 0.7, tessellation: 14 }, scene);
      horn.material = goldM; horn.position.set(0.1, 0.7, 0); horn.rotation.z = -0.5; horn.parent = g;
      cyl('grDisc', 0.4, 0.03, darkM, -0.1, 0.38, 0, g, 16);
      const obj = { kind:'gramophone', node:g, x, z, room:r.id, playing:false };
      interactables.push(obj); return g;
    },
    radio(r, x, z, ry) {
      const g = new B.TransformNode('radio', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('raBody', 0.6, 0.4, 0.3, woodM, 0, 0.2, 0, g);
      box('raFace', 0.5, 0.28, 0.02, darkM, 0, 0.22, 0.16, g);
      cyl('raKnob', 0.08, 0.05, goldM, 0.15, 0.22, 0.18, g, 8);
      const obj = { kind:'radio', node:g, x, z, room:r.id, playing:false };
      interactables.push(obj); return g;
    },
    counter(r, x, z, ry) {
      const g = new B.TransformNode('counter', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('coBody', 2.2, 1.0, 0.6, woodD, 0, 0.5, 0, g);
      box('coTop', 2.4, 0.08, 0.8, woodM, 0, 1.04, 0, g);
      return g;
    },
    sink(r, x, z, ry) {
      const g = new B.TransformNode('sink', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('sBasin', 0.7, 0.2, 0.5, glassM, 0, 0.85, 0, g);
      box('sCab', 0.7, 0.8, 0.5, woodM, 0, 0.4, 0, g);
      cyl('sTap', 0.05, 0.25, metalM, 0, 1.05, -0.15, g, 8);
      return g;
    },
    toilet(r, x, z, ry) {
      const g = new B.TransformNode('toilet', scene); g.parent = root; g.position.set(x, 0, z); g.rotation.y = ry;
      box('tBowl', 0.45, 0.4, 0.6, sheetM, 0, 0.2, 0.1, g);
      box('tTank', 0.45, 0.5, 0.25, sheetM, 0, 0.45, -0.3, g);
      return g;
    }
  };
  const BUILD = { bed:F.bed, bed2:F.bed2, wardrobe:F.wardrobe, chest:F.chest, table:F.table,
    chair:F.chair, lamp:F.lamp, gramophone:F.gramophone, radio:F.radio, counter:F.counter, sink:F.sink, toilet:F.toilet };

  // ---- стены комнат ----
  const WALL_H = 3.2;
  for (const fl of Object.values(M.floors)) {
    for (const r of fl.rooms) {
      const g = new B.TransformNode('room' + r.id, scene); g.parent = root; g.position.y = (fl === M.floors[2]) ? 6.4 : (fl === M.floors[3]) ? 12.8 : 0;
      const floorMat = r.type === 'lux' ? floorC : (r.type === 'toilet' || r.type === 'balcony' || r.type === 'attic' || r.type === 'stairs') ? floorS : floorW;
      box('floor', r.w, 0.2, r.d, floorMat, r.x + r.w/2, -0.1, r.z + r.d/2, g);
      if (r.type === 'balcony') { // перила
        box('railN', r.w, 0.9, 0.1, woodD, r.x + r.w/2, 0.45, r.z, g);
        box('railE', 0.1, 0.9, r.d, woodD, r.x + r.w, 0.45, r.z + r.d/2, g);
        box('railW', 0.1, 0.9, r.d, woodD, r.x, 0.45, r.z + r.d/2, g);
      } else {
        // стены с проёмами под двери
        const seg = (x1,z1,x2,z2) => {
          const len = Math.hypot(x2-x1, z2-z1);
          box('wall', len, WALL_H, 0.25, (r.type==='hall'?wallM2:wallM), (x1+x2)/2, WALL_H/2, (z1+z2)/2, g, { y: Math.atan2(z2-z1, x2-x1) });
        };
        const openings = (r.doors||[]).map(d => ({ side:d.side, pos: d.side==='e'||d.side==='w' ? d.z : d.x }));
        const sideSegs = (fixed, a, b, side) => {
          const os = openings.filter(o=>o.side===side).map(o=>o.pos).sort((p,q)=>p-q);
          let cur = a;
          for (const o of os) { if (o - 0.6 > cur) seg(side==='n'||side==='s'?cur:fixed, side==='n'||side==='s'?fixed:cur, side==='n'||side==='s'?o-0.6:fixed, side==='n'||side==='s'?fixed:o-0.6); cur = o + 0.6; }
          if (b > cur) seg(side==='n'||side==='s'?cur:fixed, side==='n'||side==='s'?fixed:cur, side==='n'||side==='s'?b:fixed, side==='n'||side==='s'?fixed:b);
        };
        sideSegs(r.x, r.z, r.z + r.d, 'w'); sideSegs(r.x + r.w, r.z, r.z + r.d, 'e');
        sideSegs(r.z, r.x, r.x + r.w, 'n'); sideSegs(r.z + r.d, r.x, r.x + r.w, 's');
        // окна
        for (const wn of (r.windows||[])) {
          const wx = wn==='w'?r.x: wn==='e'?r.x+r.w : r.x+r.w/2;
          const wz = wn==='n'?r.z: wn==='s'?r.z+r.d : r.z+r.d/2;
          box('winFrame', wn==='n'||wn==='s'?1.4:0.15, 1.2, wn==='n'||wn==='s'?0.15:1.4, woodD, wx, 1.7, wz, g);
          box('winGlass', wn==='n'||wn==='s'?1.3:0.06, 1.1, wn==='n'||wn==='s'?0.06:1.3, glassM, wx, 1.7, wz, g);
          r._win = { x: wx, z: wz, side: wn };
        }
      }
      // мебель по типу комнаты
      const spots = [];
      const addSpot = (dx,dz,ry) => spots.push({ x:r.x+dx, z:r.z+dz, ry });
      if (r.type==='room'||r.type==='lux') {
        addSpot(r.w-1.4, 1.2, 0); addSpot(r.w-1.4, r.d-1.2, Math.PI);
        addSpot(1.2, 1.0, Math.PI/2); addSpot(1.2, r.d-1.0, -Math.PI/2);
        addSpot(r.w/2, r.d/2, 0); addSpot(r.w/2+1, r.d/2, 0);
      } else if (r.type==='hall') {
        for (let i=0;i<4;i++) addSpot(1+i*3, 2, 0);
        for (let i=0;i<3;i++) addSpot(2+i*4, r.d-2, Math.PI);
        addSpot(r.w/2, r.d/2, 0);
      } else if (r.type==='toilet') { addSpot(r.w/2, 1, 0); addSpot(r.w/2, r.d-1, Math.PI); }
      const used = new Set();
      (r.furn||[]).forEach((f, i) => {
        const sp = spots[i % spots.length];
        if (BUILD[f]) BUILD[f](r, sp.x, sp.z, sp.ry);
      });
    }
  }

  // ---- двери ----
  for (const fl of Object.values(M.floors)) {
    for (const r of fl.rooms) {
      for (const d of (r.doors||[])) {
        const key = r.id + '|' + d.to;
        if (doorsState[key]) continue;
        const y = (fl === M.floors[2]) ? 6.4 : (fl === M.floors[3]) ? 12.8 : 0;
        const g = new B.TransformNode('door' + key, scene); g.parent = root; g.position.set(d.x, y, d.z);
        const horiz = d.side==='n'||d.side==='s';
        const door = box('doorPanel', horiz?1.2:0.1, WALL_H-0.4, horiz?0.1:1.2, woodD, 0, (WALL_H-0.4)/2, 0, g);
        door.setPivotPoint(new B.Vector3(horiz?-0.6:0, 0, horiz?0:-0.6));
        box('doorKnob', 0.07, 0.07, 0.07, goldM, horiz?0.5:0.08, 1.1, horiz?0.08:0.5, g);
        doorsState[key] = { closed:true, locked:false, mesh:door, node:g, angle:0, target:0, room:r.id, to:d.to, key };
      }
    }
  }
  return { root, mats, interactables, lights };
}

// ============================================================================
// ★ ИГРОК ★
// ============================================================================
const player = {
  x:0, z:0, floor:1, yaw:0, pitch:0,
  eye:1.6, radius:0.35, speed:3.2,
  flashlightOn:false, vacuumOn:false,
  health: C.HP_MAX, cap:C.HP_MAX, pulse:C.PULSE.normal, pulseT:0, beatPhase:0,
  fear:0, fearTimer:0, speedMul:1, speedTimer:0,
  invuln:0, stamina:100, running:false,
  bob:0, stepAcc:0, lastRoom:'', alive:true, deathT:0
};

// ============================================================================
// ★ БУ ★
// ============================================================================
class Boo {
  constructor(id, room, floor) {
    this.id=id; this.room=room; this.floor=floor;
    const r = M.floors[floor].rooms.find(x=>x.id===room);
    this.x=r.x+r.w/2; this.z=r.z+r.d/2; this.y=1.2;
    this.hp=rnd(...C.BOO_HP); this.maxHp=this.hp;
    this.state='idle'; this.chaseT=0; this.voiceT=rnd(...C.BOO_VOICE);
    this.suckT=0; this.frozen=false; this.mesh=null; this.dir={x:0,z:0};
    this.wobble=rnd(0,6.28);
  }
  attach(scene,B,mats){
    const g=new B.TransformNode('boo'+this.id,scene);
    sph('booHead',0.7,mats.boo,0,0.35,0,g);
    const body=B.MeshBuilder.CreateCylinder('booBody',{diameterTop:0.6,diameterBottom:0.05,height:0.9,tessellation:10},scene);
    body.material=mats.boo; body.position.set(0,-0.25,0); body.parent=g;
    sph('booE1',0.1,darkM,-0.15,0.4,0.28,g); sph('booE2',0.1,darkM,0.15,0.4,0.28,g);
    this.mesh=g;
  }
  update(dt, p, game){
    if (this.state==='captured'||this.frozen) { if(this.mesh)this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    this.wobble+=dt*3;
    const d = Math.hypot(p.x-this.x, p.z-this.z);
    const sameFloor = p.floor===this.floor;
    if (this.mesh) {
      this.mesh.position.set(this.x, this.y+Math.sin(this.wobble)*0.15, this.z);
      this.mesh.rotation.y = Math.atan2(p.x-this.x, p.z-this.z);
    }
    switch(this.state){
      case 'idle':
        if (sameFloor && d<12 && p.flashlightOn && !game.booStunLock) {
          this.state='chase'; this.chaseT=0;
          game.atm.playAt('danger',{x:this.x,z:this.z,floor:this.floor},{volume:0.8});
          game.startDangerMusic();
        }
        break;
      case 'chase':
        this.chaseT+=dt;
        // хаотичное сближение с обходом
        const ang=Math.atan2(p.z-this.z,p.x-this.x)+rnd(-0.7,0.7);
        const sp=2.2*dt;
        const nx=this.x+Math.cos(ang)*sp, nz=this.z+Math.sin(ang)*sp;
        if (game.roomAt(nx,nz,this.floor)) { this.x=nx; this.z=nz; }
        else { const ang2=Math.atan2(p.z-this.z,p.x-this.x)+Math.PI/2*rnd(-1,1);
          this.x+=Math.cos(ang2)*sp; this.z+=Math.sin(ang2)*sp; }
        this.voiceT-=dt;
        if (this.voiceT<=0){ this.voiceT=rnd(...C.BOO_VOICE);
          game.atm.playAt('boo_'+rndi(1,7),{x:this.x,z:this.z,floor:this.floor},{volume:0.9}); }
        if (this.chaseT>rnd(...C.BOO_CHASE_ESC) && d>6){ this.escape(game); break; }
        if (sameFloor && d<2.6 && p.vacuumOn && game.stunned===this){ this.state='suck'; this.suckT=0;
          game.atm.playAt('suck_loop',{x:this.x,z:this.z,floor:this.floor},{volume:1}); }
        if (sameFloor && d<1.5 && !p.invuln) { p.takeDamage(15,game); }
        break;
      case 'suck': this.updateSuck(dt,p,game); break;
    }
  }
  updateSuck(dt,p,game){
    const pull = game.suckPull; // 0..1 сила тяги игрока
    if (pull>0.15){
      const dmg=lerp(...C.SUCK_DMG,pull)*dt;
      this.hp-=dmg; game.suckFx(pull);
    } else {
      // БУ тянет игрока к себе
      const ang=Math.atan2(this.z-p.z,this.x-p.x);
      p.x+=Math.cos(ang)*0.8*dt; p.z+=Math.sin(ang)*0.8*dt;
      p.health-=C.SUCK_PLAYER_DPS*dt;
      this.suckT+=dt;
      if (this.suckT>rnd(...C.BOO_BREAK)){
        if(Math.random()<0.5){ this.state='idle'; game.stopDangerMusic(); game.atm.playAt('boo_vanish',{x:this.x,z:this.z,floor:this.floor}); }
        else { this.state='chase'; this.chaseT=0; }
        this.suckT=0; game.suckPull=0;
      }
    }
    if (this.hp<=0){
      this.state='captured'; game.booCaptured(this);
      game.atm.playAt('boo_suck',{x:this.x,z:this.z,floor:this.floor},{volume:1});
    }
  }
  escape(game){ this.state='idle'; this.frozen=true; game.stopDangerMusic();
    game.atm.playAt('boo_vanish',{x:this.x,z:this.z,floor:this.floor}); }
}

// ============================================================================
// ★ ВОЛАНД ★
// ============================================================================
class Voland {
  constructor(){ this.x=10; this.z=10; this.floor=3; this.state='patrol';
    this.target=null; this.lastSeen=null; this.memT=0; this.chaseT=0; this.mesh=null; this.doorT=0; }
  attach(scene,B,mats){
    const g=new B.TransformNode('voland',scene);
    cyl('vBody',0.9,1.9,mats.vol,0,0.95,0,g,10);
    sph('vHead',0.5,mats.vol,0,2.1,0,g);
    cyl('vHat',0.55,0.5,mats.vol,0,2.5,0,g,10);
    sph('vE1',0.08,mats.volEye,-0.12,2.15,0.2,g); sph('vE2',0.08,mats.volEye,0.12,2.15,0.2,g);
    this.mesh=g;
  }
  pickTarget(game){
    const fls=Object.keys(M.floors).map(Number);
    this.floor=pick(fls);
    const rooms=M.floors[this.floor].rooms;
    const r=pick(rooms);
    this.target={x:r.x+r.w/2,z:r.z+r.d/2,room:r.id};
  }
  update(dt,p,game){
    if(!this.spawned) return;
    const d=Math.hypot(p.x-this.x,p.z-this.z), same=p.floor===this.floor;
    if(this.mesh) this.mesh.position.set(this.x,(this.floor===2?6.4:this.floor===3?12.8:0)+0.05,this.z);
    switch(this.state){
      case 'patrol':
        if(!this.target||Math.hypot(this.target.x-this.x,this.target.z-this.z)<1) this.pickTarget(game);
        { const a=Math.atan2(this.target.z-this.z,this.target.x-this.x);
          this.x+=Math.cos(a)*1.3*dt; this.z+=Math.sin(a)*1.3*dt;
          if(this.target.room) this.room=this.target.room; }
        // открывает/закрывает двери на пути
        this.doorT-=dt;
        if(this.doorT<=0){ this.doorT=3;
          for(const k in doorsState){ const dd=doorsState[k];
            if(dd.room===this.room&&Math.hypot(dd.node.position.x-this.x,dd.node.position.z-this.z)<2.5){
              if(dd.closed&&!dd.locked){ dd.target=1; game.atm.playAt('door_open_1',{x:dd.node.position.x,z:dd.node.position.z,floor:this.floor},{volume:0.8}); }
            } else if(!dd.closed&&Math.hypot(dd.node.position.x-this.x,dd.node.position.z-this.z)<4){ dd.target=0;
              game.atm.playAt('door_close_'+rndi(1,2),{x:dd.node.position.x,z:dd.node.position.z,floor:this.floor},{volume:0.7}); }
          } }
        if(same&&Math.random()<C.VOLAND_BREAK_CH*dt*0.2){
          game.atm.playAt(pick(['break_1','fall','crash']),{x:this.x+rnd(-6,6),z:this.z+rnd(-6,6),floor:this.floor},{volume:0.8}); }
        if(same&&d<16){ this.state='chase'; this.lastSeen={x:p.x,z:p.z}; this.memT=0;
          game.startDangerMusic(); game.atm.playAt('voland_hit_1',{x:this.x,z:this.z,floor:this.floor}); }
        break;
      case 'chase':
        if(same&&d<14){ this.lastSeen={x:p.x,z:p.z}; this.memT=0;
          const a=Math.atan2(p.z-this.z,p.x-this.x);
          this.x+=Math.cos(a)*2.6*dt; this.z+=Math.sin(a)*2.6*dt;
          if(d<1.6&&!p.invuln){ p.takeDamage(25,game); this.x-=Math.cos(a)*2; this.z-=Math.sin(a)*2; }
        } else {
          this.memT+=dt;
          if(this.lastSeen){ const a=Math.atan2(this.lastSeen.z-this.z,this.lastSeen.x-this.x);
            this.x+=Math.cos(a)*2.2*dt; this.z+=Math.sin(a)*2.2*dt; }
          if(this.memT>10){ this.state='patrol'; this.target=null; game.stopDangerMusic();
            if(Math.random()<C.VOLAND_FLANK_CH){ this.state='flank'; this.flankT=0; } }
        }
        break;
      case 'flank': // зашёл за поворот — обошёл с другой стороны
        this.flankT+=dt;
        { const a=Math.atan2(p.z-this.z,p.x-this.x)+Math.PI/2;
          this.x+=Math.cos(a)*2.8*dt; this.z+=Math.sin(a)*2.8*dt;
          if(this.flankT>6){ this.state='chase'; } }
        break;
    }
  }
}

// ============================================================================
// ★ ФИЗИКА ПРЕДМЕТОВ (монеты) ★
// ============================================================================
class Coin {
  constructor(x,z,floor,vx,vy,vz){ this.x=x;this.y=0.6;this.z=z;this.floor=floor;
    this.vx=vx;this.vy=vy;this.vz=vz;this.sleep=false;this.sleepT=0;this.mesh=null;this.collected=false; }
  update(dt,game){
    if(this.sleep||this.collected) return;
    this.vy-=9.8*dt;
    this.x+=this.vx*dt; this.z+=this.vz*dt; this.y+=this.vy*dt;
    const fl=M.floors[this.floor];
    const room=fl.rooms.find(r=>game.inRoom(this.x,this.z,r));
    if(this.y<=0.06){ this.y=0.06; this.vy*=-0.45; this.vx*=0.7; this.vz*=0.7;
      if(Math.abs(this.vy)<0.3) this.vy=0;
      if(Math.hypot(this.vx,this.vy,this.vz)<C.SLEEP_V){ this.sleepT+=dt; if(this.sleepT>C.SLEEP_T){ this.sleep=true; game.atm.playAt('coin',{x:this.x,z:this.z,floor:this.floor},{volume:0.4}); } } }
    if(!room){ this.x-=this.vx*dt; this.z-=this.vz*dt; this.vx*=-0.5; this.vz*=-0.5; }
  }
  wake(){ this.sleep=false; this.sleepT=0; }
}

// ============================================================================
// ★ ГЛАВНЫЙ ОБЪЕКТ ★
// ============================================================================
export const Game1 = {
  engine:null, scene:null, cam:null, atm:null, boos:[], voland:null,
  coins:[], interactables:[], doors:null, running:false, state:'showcase',
  suckPull:0, stunned:null, dangerSrc:null, noiseSrc:null,
  stats:{doors:0,coins:0,boos:0,keys:0,time:0},
  timers:{lightning:rnd(...C.LIGHTNING),scary:rnd(...C.SCARY)},
  volandSpawned:false, roomNameEl:null, hud:null, gb:null,
  touch:{}, raf:null, lastT:0,

  async start(payload={}){
    L('start','запуск классического режима',['Game1.start()']);
    try { B = await loadBabylon(); } catch(e){ L('babylon-fail','Babylon не загружен',['loadBabylon()'],e,'error');
      if(window.WError?.blockLoad) WError.blockLoad('babylon.js',e); return; }
    const gc=document.getElementById('game-container');
    if(!gc) return;
    gc.innerHTML='<canvas id="wm-canvas" style="position:absolute;inset:0;width:100%;height:100%;touch-action:none;"></canvas>';
    const canvas=gc.querySelector('#wm-canvas');
    this.engine=new B.Engine(canvas,true,{antialias:true,powerPreference:'high-performance'});
    this.engine.setHardwareScalingLevel(1/(window.devicePixelRatio||1));
    this.scene=new B.Scene(this.engine);
    this.scene.clearColor=new B.Color4(0.02,0.01,0.04,1);
    this.scene.fogMode=B.Scene.FOGMODE_EXP2; this.scene.fogColor=new B.Color3(0.02,0.01,0.04);
    this.cam=new B.FreeCamera('cam',new B.Vector3(0,1.6,0),this.scene);
    this.cam.inputs.clear();
    this.scene.activeCamera=this.cam;
    this.applyGraphics();
    const w=buildWorld(this.scene,B,Settings.current);
    this.interactables=w.interactables; this.doors=w;
    this.atm=new Atmosphere(this.scene);
    // свет
    this.hemi=new B.HemisphericLight('hemi',new B.Vector3(0,1,0),this.scene);
    this.hemi.intensity=0.12; this.hemi.diffuse=new B.Color3(0.5,0.55,0.8);
    this.flash=new B.SpotLight('flash',new B.Vector3(0,1.6,0),new B.Vector3(0,0,1),Math.PI/4,8,this.scene);
    this.flash.intensity=0; this.flash.range=18;
    // звёзды/небо за окнами
    const sky=new B.MeshBuilder.CreateBox('sky',{width:120,height:40,depth:120},this.scene);
    const skyM=new B.StandardMaterial('skyM',this.scene);
    skyM.emissiveColor=new B.Color3(0.03,0.02,0.06); skyM.disableLighting=true; skyM.backFaceCulling=false;
    sky.material=skyM; sky.position.y=10; this.skyMesh=sky; this.skyMat=skyM;
    // сущности
    const rooms=Object.values(M.floors).flatMap(f=>f.rooms);
    const booRooms=[...rooms].sort(()=>Math.random()-0.5).slice(0,C.BOO_TOTAL);
    this.boos=booRooms.map((r,i)=>{ const b=new Boo(i,r.id,parseInt(r.id[0])); b.attach(this.scene,B,w.mats); return b; });
    this.voland=new Voland(); this.voland.attach(this.scene,B,w.mats);
    // игрок
    Object.assign(player,{x:M.spawn.x,z:M.spawn.z,floor:1,yaw:M.spawn.yaw,pitch:0,health:C.HP_MAX,cap:C.HP_MAX,alive:true});
    this.buildHUD(gc);
    this.bindInput();
    this.state='showcase'; this.showcaseT=0;
    window.SoundsEngine?.play('mansion_show',{type:'music',volume:0.7});
    this.lastT=performance.now();
    this.loop();
    L('started','игра запущена',['buildWorld','loop()']);
  },

  applyGraphics(){
    const s=Settings.current;
    if(!this.scene) return;
    // render3D → масштаб рендера
    const scale={no_distortion:1,ultra:1,high:1.15,medium:1.4,low:1.8}[s.render3D]||1;
    this.engine.setHardwareScalingLevel(scale/(window.devicePixelRatio||1));
    // drawDistance → туман
    const dd={no_simplification:120,far:70,near:45,close:28}[s.drawDistance]||70;
    this.scene.fogDensity=1/dd;
    // shadows → включаем shadow generator на directional
    if(!this.dirLight){ this.dirLight=new B.DirectionalLight('dir',new B.Vector3(-0.4,-1,-0.3),this.scene);
      this.dirLight.intensity=0.15; this.shadowGen=new B.ShadowGenerator(512,this.dirLight);
      this.shadowGen.useBlurExponentialShadowMap=true; }
    this.shadowGen.getShadowMap().refreshRate = s.shadows==='off'?0 : s.shadows==='simple'?B.RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYTWOFRAMES : B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    this.dirLight.intensity = s.shadows==='off'?0.05:0.15;
    // realisticLight → количество точечных
    const maxL={ultra:999,high:24,medium:14,low:8}[s.realisticLight]||14;
    (this.doors?.lights||[]).forEach((li,i)=>li.setEnabled(i<maxL));
    // textureQuality → sampling
    this.scene.textures.forEach(t=>{ t.useMipMaps=s.textureQuality!=='low';
      t.samplingMode = s.textureQuality==='ultra'?2:1; });
  },

  // ==================== HUD ====================
  buildHUD(gc){
    const st=document.createElement('style');
    st.textContent=`
    #wm-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;}
    #wm-room{position:absolute;top:14px;left:14px;font-size:22px;color:#fff;opacity:0;
      text-shadow:0 2px 8px #000;transition:opacity .75s ease;letter-spacing:1px;}
    #wm-heart{position:absolute;left:18px;bottom:18px;width:84px;height:84px;pointer-events:none;}
    #wm-heart-bg{position:absolute;inset:0;background:url('${window.GameAssets?.health_bg||''}') center/contain no-repeat;opacity:.85;}
    #wm-heart-fill{position:absolute;inset:0;background:url('${window.GameAssets?.health||''}') center/contain no-repeat;
      transform-origin:center center;transition:none;}
    #wm-hp{position:absolute;left:18px;bottom:6px;color:#fff;font-size:12px;text-shadow:0 1px 3px #000;}
    #wm-gb{position:absolute;right:14px;bottom:14px;width:190px;height:240px;pointer-events:auto;
      background:url('${window.GameAssets?.gameboy||''}') center/contain no-repeat;cursor:pointer;}
    #wm-gb-screen{position:absolute;left:18%;top:12%;width:64%;height:34%;background:#9bbc0f;
      border:2px solid #0f380f;color:#0f380f;font-size:10px;padding:3px 5px;line-height:1.25;font-family:monospace;}
    #wm-stuck{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;height:14px;
      background:rgba(0,0,0,.6);border:2px solid #f55;border-radius:8px;display:none;}
    #wm-stuck-fill{height:100%;width:0;background:linear-gradient(90deg,#f55,#fa0);}
    #wm-controls{position:absolute;inset:0;pointer-events:none;display:none;}
    #wm-controls.on{display:block;}
    .wm-btn{position:absolute;pointer-events:auto;width:64px;height:64px;border-radius:50%;
      background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:11px;
      display:flex;align-items:center;justify-content:center;-webkit-user-select:none;user-select:none;}
    .wm-btn:active{background:rgba(120,30,30,.7);}
    #wm-joy{position:absolute;left:20px;bottom:120px;width:120px;height:120px;border-radius:50%;
      background:rgba(30,20,25,.4);border:2px solid #644;pointer-events:auto;}
    #wm-joy-n{position:absolute;left:50%;top:50%;width:52px;height:52px;border-radius:50%;
      background:rgba(160,60,60,.7);transform:translate(-50%,-50%);pointer-events:none;}
    #wm-streamer{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:60;}
    #wm-streamer img{width:100vw;height:auto;max-height:100vh;}
    #wm-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity 1.5s ease;z-index:70;}
    #wm-lose{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000;z-index:71;}
    #wm-lose img{width:100vw;height:auto;}
    #wm-results{position:absolute;inset:0;background:rgba(5,4,7,.97);display:none;flex-direction:column;
      align-items:center;justify-content:center;gap:14px;z-index:80;color:#fff;pointer-events:auto;}
    #wm-results h2{font-size:42px;letter-spacing:3px;}
    #wm-results .rs{font-size:18px;color:#ccc;}
    #wm-results button{padding:12px 34px;background:linear-gradient(135deg,#800000,#400000);
      border:2px solid #f00;color:#fff;border-radius:10px;font-family:inherit;font-size:16px;cursor:pointer;}
    #wm-dmg{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px rgba(200,0,0,0);transition:box-shadow .3s;}
    `;
    document.head.appendChild(st);
    const hud=document.createElement('div'); hud.id='wm-hud';
    hud.innerHTML=`
      <div id="wm-room"></div>
      <div id="wm-heart"><div id="wm-heart-bg"></div><div id="wm-heart-fill"></div></div>
      <div id="wm-hp">100</div>
      <div id="wm-gb"><div id="wm-gb-screen"></div></div>
      <div id="wm-stuck"><div id="wm-stuck-fill"></div></div>
      <div id="wm-dmg"></div>
      <div id="wm-controls">
        <div id="wm-joy"><div id="wm-joy-n"></div></div>
        <div class="wm-btn" id="wm-b-flash" style="right:20px;bottom:120px;">ФОН</div>
        <div class="wm-btn" id="wm-b-vac" style="right:100px;bottom:150px;">ПУЛ</div>
        <div class="wm-btn" id="wm-b-run" style="right:20px;bottom:190px;">БЕГ</div>
        <div class="wm-btn" id="wm-b-use" style="right:100px;bottom:70px;">ИСП</div>
      </div>
      <div id="wm-streamer"><img src="${window.GameAssets?.voland_portrait||''}" alt=""></div>
      <div id="wm-fade"></div>
      <div id="wm-lose"><img src="${window.GameAssets?.good_night||window.GameAssets?.voland_portrait||''}" alt=""></div>
      <div id="wm-results"><h2></h2><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><button id="wm-res-btn">В меню</button></div>
    `;
    gc.appendChild(hud);
    this.hud=hud; this.roomNameEl=hud.querySelector('#wm-room');
    this.heartFill=hud.querySelector('#wm-heart-fill');
    this.hpEl=hud.querySelector('#wm-hp');
    this.gbScreen=hud.querySelector('#wm-gb-screen');
    this.stuckEl=hud.querySelector('#wm-stuck');
    this.stuckFill=hud.querySelector('#wm-stuck-fill');
    this.dmgEl=hud.querySelector('#wm-dmg');
  },

  showRoomName(name){
    const el=this.roomNameEl; if(!el)return;
    el.textContent=name; el.style.opacity='1';
    clearTimeout(this._rnT);
    this._rnT=setTimeout(()=>{ el.style.opacity='0'; },2250);
  },

  // ==================== ВВОД ====================
  bindInput(){
    const keys={};
    const kd=e=>{ keys[e.code]=true;
      if(e.code==='KeyF'){ this.toggleFlash(); }
      if(e.code==='KeyV'){ this.toggleVac(); }
      if(e.code==='KeyE'){ this.interact(); }
      if(e.code==='ShiftLeft') player.running=true;
    };
    const ku=e=>{ keys[e.code]=false; if(e.code==='ShiftLeft') player.running=false; };
    document.addEventListener('keydown',kd); document.addEventListener('keyup',ku);
    this._keys=keys;
    // мышь
    document.addEventListener('mousemove',e=>{
      if(document.pointerLockElement&&this.state==='play'){ player.yaw-=e.movementX*0.0022; player.pitch=clamp(player.pitch-e.movementY*0.0022,-1.5,1.5); }
    });
    this.hud.addEventListener('click',e=>{
      if(e.target.closest('.wm-btn')||e.target.closest('#wm-joy')||e.target.closest('#wm-gb')||e.target.closest('#wm-results')) return;
      if(this.state==='play') document.getElementById('wm-canvas').requestPointerLock?.();
    });
    // тач: джойстик
    const joy=document.getElementById('wm-joy'), knob=joy.querySelector('#wm-joy-n');
    let jv={x:0,y:0},jid=null;
    joy.addEventListener('touchstart',e=>{ jid=e.changedTouches[0].identifier; },{passive:true});
    joy.addEventListener('touchmove',e=>{
      for(const t of e.changedTouches) if(t.identifier===jid){
        const r=joy.getBoundingClientRect();
        jv.x=clamp((t.clientX-r.left-r.width/2)/(r.width/2),-1,1);
        jv.y=clamp((t.clientY-r.top-r.height/2)/(r.height/2),-1,1);
        knob.style.transform=`translate(calc(-50% + ${jv.x*30}px), calc(-50% + ${jv.y*30}px))`;
      } },{passive:true});
    joy.addEventListener('touchend',()=>{ jid=null; jv={x:0,y:0}; knob.style.transform='translate(-50%,-50%)'; });
    this._jv=jv;
    // тач: камера (свип по правой части)
    let cid=null,cx=0,cy=0;
    const cv=document.getElementById('wm-canvas');
    cv.addEventListener('touchstart',e=>{ if(cid===null){ const t=e.changedTouches[0]; cid=t.identifier; cx=t.clientX; cy=t.clientY; } },{passive:true});
    cv.addEventListener('touchmove',e=>{ for(const t of e.changedTouches) if(t.identifier===cid&&this.state==='play'){
      player.yaw-=(t.clientX-cx)*0.004; player.pitch=clamp(player.pitch-(t.clientY-cy)*0.004,-1.5,1.5);
      cx=t.clientX; cy=t.clientY; } },{passive:true});
    cv.addEventListener('touchend',()=>{ cid=null; });
    // кнопки
    const bind=(id,fn)=>{ const el=document.getElementById(id);
      el.addEventListener('touchstart',e=>{e.preventDefault();fn();},{passive:false});
      el.addEventListener('click',fn); };
    bind('wm-b-flash',()=>this.toggleFlash());
    bind('wm-b-vac',()=>this.toggleVac());
    bind('wm-b-use',()=>this.interact());
    const runB=document.getElementById('wm-b-run');
    runB.addEventListener('touchstart',()=>player.running=true,{passive:true});
    runB.addEventListener('touchend',()=>player.running=false,{passive:true});
    document.getElementById('wm-gb').addEventListener('click',()=>{
      this.gbOpen=!this.gbOpen; window.SoundsEngine?.play('gameboy_message',{type:'effects',volume:0.8}); });
    document.getElementById('wm-res-btn').addEventListener('click',async()=>{
      this.stop(); const m=await import('./menu.js'); m?.Menu?.start('title'); });
  },
  toggleFlash(){ player.flashlightOn=!player.flashlightOn;
    window.SoundsEngine?.play(player.flashlightOn?'flashlight_on':'flashlight_off',{type:'effects',volume:0.6}); },
  toggleVac(){ player.vacuumOn=!player.vacuumOn;
    window.SoundsEngine?.play(player.vacuumOn?'flashlight_on':'flashlight_off',{type:'effects',volume:0.6}); },

  // ==================== КОЛЛИЗИИ ====================
  roomAt(x,z,floor){ const fl=M.floors[floor]; if(!fl)return false;
    return fl.rooms.some(r=>this.inRoom(x,z,r)); },
  inRoom(x,z,r){ return x>=r.x&&x<=r.x+r.w&&z>=r.z&&z<=r.z+r.d; },
  canStand(x,z,floor){
    if(!this.roomAt(x,z,floor)) return false;
    // закрытые двери блокируют проём
    for(const k in doorsState){ const d=doorsState[k];
      if(d.closed&&Math.hypot(d.node.position.x-x,d.node.position.z-z)<0.9) {
        const fl=M.floors[floor]; if(!fl) continue;
        const r=fl.rooms.find(r=>this.inRoom(d.node.position.x,d.node.position.z,r));
        if(r) return false; } }
    return true;
  },
  movePlayer(dt){
    const k=this._keys, j=this._jv;
    let f=0,s=0;
    if(k.KeyW||k.ArrowUp) f+=1; if(k.KeyS||k.ArrowDown) f-=1;
    if(k.KeyD||k.ArrowRight) s+=1; if(k.KeyA||k.ArrowLeft) s-=1;
    if(Math.abs(j.y)>0.15) f-=j.y; if(Math.abs(j.x)>0.15) s+=j.x;
    player.running = k.ShiftLeft || player.running;
    let sp=player.speed*player.speedMul;
    if(player.running&&player.stamina>0) sp*=C.SPEED.run;
    const fx=Math.sin(player.yaw), fz=Math.cos(player.yaw);
    const rx=Math.cos(player.yaw), rz=-Math.sin(player.yaw);
    let vx=(fx*f+rx*s), vz=(fz*f+rz*s);
    const len=Math.hypot(vx,vz); if(len>0){vx=vx/len*sp*dt; vz=vz/len*sp*dt;}
    if(this.canStand(player.x+vx,player.z,player.floor)) player.x+=vx;
    if(this.canStand(player.x,player.z+vz,player.floor)) player.z+=vz;
    if(len>0){ player.bob+=dt*(player.running?14:9);
      player.stepAcc+=dt*(player.running?2.4:1.6);
      if(player.stepAcc>1){ player.stepAcc=0;
        const r=this.currentRoom();
        const sid=r&&r.type==='lux'?'step_carpet_'+rndi(1,2): r&&r.type==='toilet'?'step_floor_'+rndi(1,3):'step_wood_'+rndi(1,2);
        window.SoundsEngine?.play(sid,{type:'effects',volume:0.5}); } }
    if(player.running&&len>0) player.stamina=Math.max(0,player.stamina-18*dt);
    else player.stamina=Math.min(100,player.stamina+14*dt);
    if(player.stamina<=0) player.running=false;
  },
  currentRoom(){ const fl=M.floors[player.floor]; return fl?.rooms.find(r=>this.inRoom(player.x,player.z,r)); },

  // ==================== ВЗАИМОДЕЙСТВИЕ ====================
  interact(){
    const p={x:player.x,z:player.z};
    let best=null,bd=2.2;
    for(const it of this.interactables){
      if(it.room!==player.currentRoom()?.id&&Math.hypot(it.x-p.x,it.z-p.z)>3) continue;
      const d=Math.hypot(it.x-p.x,it.z-p.z);
      if(d<bd){bd=d;best=it;}
    }
    // двери
    for(const k in doorsState){ const d=doorsState[k];
      const dd=Math.hypot(d.node.position.x-p.x,d.node.position.z-p.z);
      if(dd<1.8&&dd<bd){bd=dd;best={kind:'door',ref:d};} }
    if(!best) return;
    if(best.kind==='door'){ const d=best.ref;
      if(d.locked){ window.SoundsEngine?.play('door_locked_'+rndi(1,4),{type:'effects',volume:0.8});
        if(this.stats.keys>0){ d.locked=false; this.stats.keys--;
          window.SoundsEngine?.play('door_unlock_'+rndi(1,3),{type:'effects',volume:0.9});
          this.stats.doors++; } }
      else { d.closed=!d.closed; d.target=d.closed?0:1;
        window.SoundsEngine?.play(d.closed?'door_close_'+rndi(1,2):'door_open_1',{type:'effects',volume:0.8});
        if(!d.closed) this.stats.doors++; } }
    else if(best.kind==='wardrobe'||best.kind==='chest'){
      best.open=best.open>0.5?0:1;
      window.SoundsEngine?.play(best.open?'door_open_1':'door_close_1',{type:'effects',volume:0.7});
      if(best.open&&!best.looted){ best.looted=true;
        for(let i=0;i<(best.coins||2);i++){
          const c=new Coin(best.x+rnd(-0.3,0.3),best.z+rnd(-0.3,0.3),player.floor,rnd(-1.5,1.5),rnd(2,4),rnd(-1.5,1.5));
          const m=B.MeshBuilder.CreateCylinder('coin',{diameter:0.18,height:0.03,tessellation:12},this.scene);
          m.material=this.doors.mats.gold; c.mesh=m; this.coins.push(c); } } }
    else if(best.kind==='gramophone'){ best.playing=!best.playing;
      if(best.playing){ best.src=window.SoundsEngine?.play('gramophone',{type:'effects',loop:true,volume:0.6}); }
      else if(best.src) window.SoundsEngine.stop(best.src); }
    else if(best.kind==='radio'){ best.playing=!best.playing;
      if(best.playing){ best.src=window.SoundsEngine?.play('radio_'+rndi(1,5),{type:'effects',loop:true,volume:0.5}); }
      else if(best.src) window.SoundsEngine.stop(best.src); }
  },

  // ==================== ЗДОРОВЬЕ / СТРАХ ====================
  applyFear(level){
    player.fear=level; player.fearTimer=C.REGEN_DELAY;
    player.cap=level===2?C.FEAR_HEAVY_CAP:C.FEAR_LIGHT_CAP;
    player.pulse=level===2?C.PULSE.heavy:C.PULSE.light;
    player.speedMul=C.SPEED.fearBoost; player.speedTimer=0;
    player.health=Math.min(player.health,player.cap);
    this.showStreamer();
  },
  showStreamer(){
    const el=document.getElementById('wm-streamer');
    el.style.display='flex'; el.style.opacity='1';
    setTimeout(()=>{ el.style.opacity='0'; setTimeout(()=>el.style.display='none',400); },2600);
  },
  updateHealth(dt){
    // пульс → скорость
    if(player.fear>0){ player.fearTimer-=dt;
      player.speedTimer+=dt;
      player.speedMul=Math.max(C.SPEED.fearMin, C.SPEED.fearBoost - C.SPEED.fearDecay*player.speedTimer);
      if(player.fearTimer<=0){ player.fear=0; player.cap=C.HP_MAX; player.pulse=C.PULSE.normal; } }
    else { player.speedMul=lerp(player.speedMul,1,dt*2);
      if(player.health<player.cap) player.health=Math.min(player.cap,player.health+C.REGEN_RATE*dt); }
    // сердцебиение
    const bps=player.pulse/60;
    player.beatPhase+=dt*bps;
    if(player.beatPhase>=1){ player.beatPhase-=1;
      const vol=clamp(0.15+(player.pulse-C.PULSE.normal)/(C.PULSE.heavy-C.PULSE.normal)*0.8,0.1,0.95);
      window.SoundsEngine?.play('heart_'+(Math.random()<0.5?1:2),{type:'effects',volume:vol}); }
    if(player.invuln>0) player.invuln-=dt;
    if(player.health<=0&&player.alive) this.die();
  },
  takeDamage(amount,game){ // вызывается из player через game
    if(player.invuln>0) return;
    player.health=Math.max(0,player.health-amount);
    player.invuln=C.INVULN;
    window.SoundsEngine?.play('damage',{type:'effects',volume:0.9});
    const el=document.getElementById('wm-dmg');
    el.style.boxShadow='inset 0 0 90px rgba(200,0,0,.8)';
    setTimeout(()=>el.style.boxShadow='inset 0 0 90px rgba(200,0,0,0)',400);
  },

  // ==================== ЦИКЛ ====================
  loop(){
    this.raf=requestAnimationFrame(()=>this.loop());
    const now=performance.now(); let dt=(now-this.lastT)/1000; this.lastT=now;
    dt=Math.min(dt,0.05);
    try{
      if(this.state==='showcase') this.updateShowcase(dt);
      else if(this.state==='play') this.updatePlay(dt);
      else if(this.state==='dead'||this.state==='won') this.updateEnd(dt);
      this.render();
    }catch(e){ L('loop-err','ошибка цикла',['loop()'],e,'error'); }
  },
  updateShowcase(dt){
    this.showcaseT+=dt;
    const T=C.SHOWCASE;
    // ракурсы: 0-комната1, 2.2-комната2, 4.5-холл1, 6.5-холл2, 8.7-персонаж, 11-старт
    const cam=this.cam;
    const setCam=(x,z,y,ry,rx)=>{ cam.position.set(x,y,z); cam.rotation.set(rx,ry,0); };
    if(this.showcaseT<T[1]) setCam(7,2,2.2,0.6,0.1);
    else if(this.showcaseT<T[2]) setCam(20,3,2.2,-0.8,0.1);
    else if(this.showcaseT<T[3]) setCam(2.5,20,3.5,1.2,0.25);
    else if(this.showcaseT<T[4]) setCam(2.5,8,4.5,0.4,0.5);
    else if(this.showcaseT<T[5]){ setCam(player.x,player.z,1.6,player.yaw,0);
      if(!this._ctrlOn){ this._ctrlOn=true; document.getElementById('wm-controls').classList.add('on');
        this.startAmbient(); } }
    else { this.state='play'; this.stats.time=0;
      this.showRoomName(M.floors[1].rooms.find(r=>this.inRoom(player.x,player.z,r))?.name||'ЗАЛ'); }
  },
  startAmbient(){
    this.noiseSrc=window.SoundsEngine?.play('noise',{type:'effects',loop:true,volume:0.35});
    // ветер у выхода и окон — через atm
    const zal=M.floors[1].rooms[0];
    this.atm.loop('wind_hall_'+rndi(1,4),{x:zal.x+2,z:zal.z+23,floor:1},0.5);
  },
  updatePlay(dt){
    this.stats.time+=dt;
    this.movePlayer(dt);
    this.updateHealth(dt);
    // двери анимация
    for(const k in doorsState){ const d=doorsState[k];
      d.angle=lerp(d.angle,d.target,dt*5);
      d.mesh.rotation.y=(d.node.rotation.y||0)+d.angle*1.6*(d.mesh.name.includes('Panel')?1:0);
      d.mesh.rotation.z=d.angle*1.6; }
    // монеты
    for(const c of this.coins){ c.update(dt,this);
      if(c.mesh){ c.mesh.position.set(c.x,c.y+0.06,c.z); c.mesh.rotation.y+=dt*4;
        if(!c.collected&&Math.hypot(c.x-player.x,c.z-player.z)<0.8&&c.floor===player.floor){
          c.collected=true; c.mesh.setEnabled(false); this.stats.coins++;
          window.SoundsEngine?.play('money',{type:'effects',volume:0.8}); } } }
    // БУ
    for(const b of this.boos) b.update(dt,player,this);
    // всасывание: тяга = игрок идёт назад + смотрит вверх
    const k=this._keys;
    const pulling=(k.KeyS||k.ArrowDown||this._jv.y>0.5)&&(player.pitch>0.25);
    this.suckPull=lerp(this.suckPull,pulling?clamp(player.pitch/1.2,0,1):0,dt*6);
    document.getElementById('wm-stuck').style.display=this.suckPull>0.01?'block':'none';
    this.stuckFill.style.width=(this.suckPull*100)+'%';
    // оглушение фонариком: выкл→вкл
    if(this._flashPrev!==undefined&&player.flashlightOn&&!this._flashPrev){
      const near=this.boos.find(b=>b.state==='chase'&&b.floor===player.floor&&Math.hypot(b.x-player.x,b.z-player.z)<8);
      if(near){ this.stunned=near; near.state='idle'; this.atm.playAt('boo_vanish',{x:near.x,z:near.z,floor:near.floor},{volume:0.6});
        setTimeout(()=>{ if(this.stunned===near){near.state='chase';this.stunned=null;} },2500); } }
    this._flashPrev=player.flashlightOn;
    // Воланд
    if(!this.volandSpawned&&this.stats.time>C.VOLAND_DELAY){ this.volandSpawned=true; this.voland.spawned=true;
      this.voland.floor=player.floor===3?1:3; this.voland.pickTarget(this);
      this.atm.playAt('scary_1',{x:this.voland.x,z:this.voland.z,floor:this.voland.floor},{volume:0.9}); }
    this.voland.update(dt,player,this);
    // окружение
    this.timers.lightning-=dt;
    if(this.timers.lightning<=0){ this.timers.lightning=rnd(...C.LIGHTNING); this.lightning(); }
    this.timers.scary-=dt;
    if(this.timers.scary<=0){ this.timers.scary=rnd(...C.SCARY);
      if(Math.random()<C.SCARY_STREAM){ this.applyFear(2); }
      else this.atm.playAt('scary_'+rndi(2,11),{x:player.x+rnd(-8,8),z:player.z+rnd(-8,8),floor:player.floor},{volume:0.7}); }
    // смена комнаты
    const r=this.currentRoom();
    if(r&&r.id!==player.lastRoom){ player.lastRoom=r.id; this.showRoomName(r.name);
      // заморозка БУ вне комнаты
      for(const b of this.boos) if(b.floor===player.floor&&b.room!==r.id&&b.state!=='idle'){ b.frozen=true; b.state='idle'; this.stopDangerMusic(); }
      // ветер окон
      if(r.windows&&r.windows.length){ const w=r._win; if(w) this.atm.loop('wind_'+rndi(1,4),{x:w.x,z:w.z,floor:player.floor},0.45); } }
    this.atm.tick();
    // ключи/победа
    if(this.stats.keys>=C.KEY_TOTAL&&this.stats.boos>=C.BOO_TOTAL) this.win();
  },
  lightning(){
    this.skyMat.emissiveColor=new B.Color3(0.9,0.95,1);
    this.hemi.intensity=1.2;
    setTimeout(()=>{ this.skyMat.emissiveColor=new B.Color3(0.03,0.02,0.06); this.hemi.intensity=0.12; },180);
    const r=this.currentRoom();
    const near=r&&r.windows&&r.windows.length;
    this.atm.playAt('storm_'+rndi(1,9),{x:player.x,z:player.z-5,floor:player.floor},
      {volume:near?1:0.5});
  },
  startDangerMusic(){ if(this.dangerSrc) return;
    this.dangerSrc=window.SoundsEngine?.play('danger',{type:'music',loop:true,volume:0.7}); },
  stopDangerMusic(){ if(this.dangerSrc){ window.SoundsEngine.stop(this.dangerSrc); this.dangerSrc=null; } },
  booCaptured(b){ this.stats.boos++; this.stopDangerMusic();
    b.mesh?.setEnabled(false);
    window.SoundsEngine?.play('message',{type:'effects',volume:0.8});
    if(Math.random()<0.5){ // выпадает ключ
      const m=B.MeshBuilder.CreateBox('key',{width:0.3,height:0.05,depth:0.1},this.scene);
      m.material=this.doors.mats.gold; m.position.set(b.x,0.1,b.z);
      this.keysMesh=this.keysMesh||[]; this.keysMesh.push(m);
      this._keyT=(this._keyT||0)+1; }
  },
  suckFx(p){ /* тряска камеры при перетягивании */
    this.cam.position.x+=rnd(-1,1)*p*0.02; this.cam.position.z+=rnd(-1,1)*p*0.02; },

  // ==================== СМЕРТЬ / ПОБЕДА ====================
  die(){
    player.alive=false; this.state='dead'; this.deathT=0;
    this.stopDangerMusic();
    window.SoundsEngine?.play('lose_theme',{type:'music',volume:0.9,cutTo:0.8});
    document.getElementById('wm-controls').classList.remove('on');
    document.getElementById('wm-lose').style.display='flex';
    document.getElementById('wm-lose').style.opacity='1';
  },
  updateEnd(dt){
    this.deathT+=dt;
    // падение тела/камеры
    if(this.state==='dead'){
      this.cam.rotation.x=lerp(this.cam.rotation.x,Math.PI/2,dt*2);
      this.cam.position.y=lerp(this.cam.position.y,0.35,dt*2);
    }
    if(this.deathT>6.8&&this._fadeT===undefined){ this._fadeT=1;
      document.getElementById('wm-fade').style.opacity='1'; }
    if(this.deathT>8.3&&!this._resShown){ this._resShown=true;
      this.showResults(this.state==='won'); }
  },
  win(){ this.state='won'; this.deathT=0;
    window.SoundsEngine?.play('win_theme',{type:'music',volume:0.9}); },
  showResults(won){
    const el=document.getElementById('wm-results'); el.style.display='flex';
    el.querySelector('h2').textContent=won?'ПОБЕДА!':'ПОРАЖЕНИЕ';
    el.querySelector('h2').style.color=won?'#5BE584':'#c81f2e';
    const rs=el.querySelectorAll('.rs');
    rs[0].textContent=`Двери: ${this.stats.doors}/${C.DOORS_TOTAL}`;
    rs[1].textContent=`Монеты: ${this.stats.coins}`;
    rs[2].textContent=`БУ: ${this.stats.boos}/${C.BOO_TOTAL}`;
    rs[3].textContent=`Время: ${Math.floor(this.stats.time/60)}:${String(Math.floor(this.stats.time%60)).padStart(2,'0')}`;
    rs[4].textContent=`Босс побеждён: ${won?'Да':'Нет'}`;
    window.SoundsEngine?.play(won?'win_results':'lose_results',{type:'music',volume:0.7});
  },

  // ==================== РЕНДЕР ====================
  render(){
    if(!this.scene) return;
    const y=(player.floor===2?6.4:player.floor===3?12.8:0);
    this.cam.position.set(player.x, y+player.eye+Math.sin(player.bob)*0.03, player.z);
    this.cam.rotation.set(player.pitch,player.yaw,0);
    this.flash.position.copyFrom(this.cam.position);
    this.flash.direction.set(Math.sin(player.yaw)*Math.cos(player.pitch), -Math.sin(player.pitch), Math.cos(player.yaw)*Math.cos(player.pitch));
    this.flash.intensity=player.flashlightOn?1.4:0;
    // сердце
    const hp=clamp(player.health/C.HP_MAX,0,1);
    const beat=1+Math.max(0,Math.sin(player.beatPhase*Math.PI*2))*0.12*(player.pulse/100);
    this.heartFill.style.transform=`scale(${(hp*beat).toFixed(3)})`;
    this.hpEl.textContent=Math.round(player.health)+' HP';
    // gameboy
    this.gbScreen.innerHTML=`TIME ${String(Math.floor(this.stats.time/60)).padStart(2,'0')}:${String(Math.floor(this.stats.time%60)).padStart(2,'0')}<br>COINS ${this.stats.coins}<br>BOOS ${this.stats.boos}/${C.BOO_TOTAL}<br>KEYS ${this.stats.keys}/${C.KEY_TOTAL}`;
    this.engine.render();
  },

  stop(){
    this.running=false; cancelAnimationFrame(this.raf);
    this.stopDangerMusic();
    if(this.noiseSrc) window.SoundsEngine?.stop(this.noiseSrc);
    document.getElementById('wm-hud')?.remove();
    this.engine?.dispose(); this.scene?.dispose();
    document.getElementById('game-container').innerHTML='';
    doorsState={};
    L('stop','игра остановлена',['Game1.stop()']);
  }
};
window.Game1=Game1;
export default Game1;
