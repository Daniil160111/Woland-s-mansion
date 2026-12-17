// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ (game1). Babylon.js + Web Audio.
// 3 этажа по планам, мебель, двери/замки, БУ (Luigi-style), Воланд с тактиками,
// физика звука (стена15/дверь25/пол5 + эхо), сердце/пульс, GameBoy Horror,
// показ особняка, загрузка как в index, смерть/победа/результаты.
// ★ Исправлено: runRenderLoop (без ручного render), createPickingRayToRef,
//   SoundsEngine.stop(NODE), восстановление громкостей после stopAll из menu.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const L = (a, m, c, e, lv) => {
  try {
    if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)
      ('game1', a, m, c, e);
  } catch (x) {}
};
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const hyp = (a, b) => Math.hypot(a - b.x !== undefined ? 0 : 0, 0); // placeholder unused
const dist2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ==================== ЗАГРУЗКА BABYLON (несколько источников) ====================
const BABYLON_SRCS = [
  './vendor/babylon.js',
  'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@6.49.0/babylon.js',
  'https://unpkg.com/babylonjs@6.49.0/babylon.js'
];
function loadScript(url) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = url; s.async = true;
    s.onload = () => res(url);
    s.onerror = () => { s.remove(); rej(new Error('fail ' + url)); };
    document.head.appendChild(s);
  });
}
async function ensureBabylon() {
  if (window.BABYLON) return window.BABYLON;
  let lastErr = null;
  for (const u of BABYLON_SRCS) {
    try { await loadScript(u); if (window.BABYLON) return window.BABYLON; }
    catch (e) { lastErr = e; }
  }
  throw new Error('Babylon.js не загрузился: ' + (lastErr && lastErr.message));
}

// ==================== КОНСТАНТЫ ====================
const C = {
  HP_MAX: 100, REGEN_RATE: 0.5, REGEN_DELAY: 10, FEAR_LIGHT_CAP: 80, FEAR_HEAVY_CAP: 50,
  PULSE: { normal: 65, light: 120, heavy: 150 },
  SPEED: { normal: 1, fearBoost: 1.25, fearDecay: 0.03, fearMin: 0.8, run: 1.5 },
  INVULN: 1.5,
  WALL_ATT: 0.15, DOOR_ATT: 0.25, FLOOR_ATT: 0.05,
  BOO_HP: [50, 250], BOO_CHASE_ESC: [30, 60], BOO_BREAK: [5, 10], BOO_VOICE: [5, 15],
  SUCK_DMG: [0, 10], SUCK_PLAYER_DPS: 10,
  LIGHTNING: [40, 60], SCARY: [30, 45], SCARY_STREAM: 0.4,
  VOLAND_DELAY: 60, VOLAND_BREAK_CH: 0.2, VOLAND_FLANK_CH: 0.2,
  SHOWCASE: [0, 2.2, 4.5, 6.5, 8.7, 11.0],
  DOORS_TOTAL: 15, BOO_TOTAL: 10, COIN_TOTAL: 25, KEY_TOTAL: 5,
  ECHO_MIN: 14, ECHO_GAIN: 0.32, ECHO_MS: 120,
  SLEEP_V: 0.06, SLEEP_T: 0.5,
  DEATH: { fall: 0.7, goodnight: 1.5, fadeStart: 6.8, fadeDur: 1.5 },
  WIN: { fadeStart: 3.0, fadeDur: 1.5 }
};

// ==================== КАРТА (по трём планам) ====================
// x→восток, z→юг. side: n/s/e/w — сторона стены с проёмом. pos: 0..1 вдоль стены.
const MAP = {
  spawn: { room: '1-hall', x: 2, z: 3, yaw: 0 },
  exit: { room: '1-hall', x: 2, z: 0.4 },
  floors: {
    1: { name: 'Улица / Ресторан', rooms: [
      { id: '1-hall', name: 'ЗАЛ', x: 0, z: 0, w: 5, d: 24, type: 'hall', windows: ['w'],
        doors: [{ to: '1-101', side: 'e', pos: 0.78 }, { to: '1-105', side: 'e', pos: 0.45 }, { to: '1-107', side: 'e', pos: 0.12 }] },
      { id: '1-107', name: 'Номер 107', x: 5, z: 0, w: 8, d: 8, type: 'room', windows: ['n'],
        doors: [{ to: '1-hall', side: 'w', pos: 0.37 }, { to: '1-108', side: 'e', pos: 0.5 }, { to: '1-st', side: 's', pos: 0.62 }] },
      { id: '1-108', name: 'Номер 108', x: 17, z: 0, w: 8, d: 8, type: 'room', windows: ['n'],
        doors: [{ to: '1-107', side: 'w', pos: 0.5 }, { to: '1-st', side: 's', pos: 0.37 }, { to: '1-106', side: 's', pos: 0.62 }] },
      { id: '1-105', name: 'Люкс 105', x: 5, z: 8, w: 8, d: 8, type: 'lux', windows: ['s'],
        doors: [{ to: '1-hall', side: 'w', pos: 0.45 }, { to: '1-t2', side: 'e', pos: 0.5 }] },
      { id: '1-t2', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: 'toilet', windows: [],
        doors: [{ to: '1-105', side: 'w', pos: 0.5 }, { to: '1-106', side: 'e', pos: 0.5 }, { to: '1-st', side: 'n', pos: 0.5 }] },
      { id: '1-106', name: 'Люкс 106', x: 17, z: 8, w: 8, d: 8, type: 'lux', windows: ['s'],
        doors: [{ to: '1-t2', side: 'w', pos: 0.5 }, { to: '1-108', side: 'n', pos: 0.62 }, { to: '1-102', side: 's', pos: 0.5 }] },
      { id: '1-101', name: 'Номер 101', x: 5, z: 16, w: 8, d: 8, type: 'room', windows: ['s'],
        doors: [{ to: '1-hall', side: 'w', pos: 0.66 }, { to: '1-102', side: 'e', pos: 0.5 }] },
      { id: '1-102', name: 'Номер 102', x: 17, z: 16, w: 8, d: 8, type: 'room', windows: ['s'],
        doors: [{ to: '1-101', side: 'w', pos: 0.5 }, { to: '1-106', side: 'n', pos: 0.5 }, { to: '1-103', side: 'e', pos: 0.5 }] },
      { id: '1-t1', name: 'Туалет', x: 25, z: 0, w: 5, d: 7, type: 'toilet', windows: ['e'],
        doors: [{ to: '1-104', side: 's', pos: 0.4 }] },
      { id: '1-104', name: 'Люкс 104', x: 25, z: 7, w: 5, d: 9, type: 'lux', windows: ['e'],
        doors: [{ to: '1-t1', side: 'n', pos: 0.4 }, { to: '1-103', side: 's', pos: 0.5 }, { to: '1-108', side: 'w', pos: 0.44 }] },
      { id: '1-103', name: 'Номер 103', x: 25, z: 16, w: 5, d: 8, type: 'room', windows: ['e'],
        doors: [{ to: '1-104', side: 'n', pos: 0.5 }, { to: '1-102', side: 'w', pos: 0.5 }] },
      { id: '1-st', name: 'Лестница', x: 13, z: 0, w: 4, d: 8, type: 'stairs', windows: [],
        doors: [{ to: '1-107', side: 'w', pos: 0.5 }, { to: '1-108', side: 'e', pos: 0.5 }, { to: '1-t2', side: 's', pos: 0.5 }], up: '2-st' }
    ] },
    2: { name: 'Этаж 2', rooms: [
      { id: '2-t1', name: 'Туалет', x: 0, z: 0, w: 5, d: 7, type: 'toilet', windows: ['w'],
        doors: [{ to: '2-202', side: 'e', pos: 0.5 }, { to: '2-203', side: 's', pos: 0.4 }] },
      { id: '2-203', name: 'Номер 203', x: 0, z: 7, w: 5, d: 9, type: 'room', windows: ['w'],
        doors: [{ to: '2-t1', side: 'n', pos: 0.4 }, { to: '2-204', side: 'e', pos: 0.5 }] },
      { id: '2-202', name: 'Люкс 202', x: 5, z: 0, w: 8, d: 8, type: 'lux', windows: ['n'],
        doors: [{ to: '2-t1', side: 'w', pos: 0.5 }, { to: '2-st', side: 'e', pos: 0.5 }, { to: '2-201', side: 'e', pos: 0.5 }] },
      { id: '2-st', name: 'Лестница', x: 13, z: 0, w: 4, d: 8, type: 'stairs', windows: [],
        doors: [{ to: '2-202', side: 'w', pos: 0.5 }, { to: '2-201', side: 'e', pos: 0.5 }, { to: '2-t2', side: 's', pos: 0.5 }], up: '3-st', down: '1-st' },
      { id: '2-201', name: 'Люкс 201', x: 17, z: 0, w: 8, d: 8, type: 'lux', windows: ['n'],
        doors: [{ to: '2-st', side: 'w', pos: 0.5 }, { to: '2-206', side: 's', pos: 0.5 }, { to: '2-209', side: 'e', pos: 0.5 }] },
      { id: '2-t2', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: 'toilet', windows: [],
        doors: [{ to: '2-st', side: 'n', pos: 0.5 }, { to: '2-205', side: 's', pos: 0.5 }, { to: '2-206', side: 'e', pos: 0.5 }] },
      { id: '2-206', name: 'Номер 206', x: 17, z: 8, w: 8, d: 8, type: 'room', windows: ['s'],
        doors: [{ to: '2-201', side: 'n', pos: 0.5 }, { to: '2-t2', side: 'w', pos: 0.5 }, { to: '2-207', side: 's', pos: 0.5 }] },
      { id: '2-209', name: 'Номер 209', x: 25, z: 0, w: 5, d: 8, type: 'room', windows: ['e'],
        doors: [{ to: '2-201', side: 'w', pos: 0.5 }, { to: '2-208', side: 's', pos: 0.5 }] },
      { id: '2-204', name: 'Номер 204', x: 5, z: 16, w: 8, d: 8, type: 'room', windows: ['s'],
        doors: [{ to: '2-203', side: 'w', pos: 0.5 }, { to: '2-205', side: 'e', pos: 0.5 }] },
      { id: '2-205', name: 'Люкс 205', x: 13, z: 16, w: 4, d: 8, type: 'lux', windows: [],
        doors: [{ to: '2-204', side: 'w', pos: 0.5 }, { to: '2-t2', side: 'n', pos: 0.5 }, { to: '2-207', side: 'e', pos: 0.5 }] },
      { id: '2-207', name: 'Номер 207', x: 17, z: 16, w: 8, d: 8, type: 'room', windows: ['s'],
        doors: [{ to: '2-206', side: 'n', pos: 0.5 }, { to: '2-205', side: 'w', pos: 0.5 }, { to: '2-208', side: 'e', pos: 0.5 }] },
      { id: '2-208', name: 'Люкс 208', x: 25, z: 16, w: 5, d: 8, type: 'lux', windows: ['e'],
        doors: [{ to: '2-209', side: 'n', pos: 0.5 }, { to: '2-207', side: 'w', pos: 0.5 }] }
    ] },
    3: { name: 'Этаж 3', rooms: [
      { id: '3-303', name: 'Номер 303', x: 0, z: 0, w: 5, d: 9, type: 'room', windows: ['w'],
        doors: [{ to: '3-304', side: 's', pos: 0.4 }, { to: '3-lux301', side: 'e', pos: 0.44 }] },
      { id: '3-304', name: 'Номер 304', x: 0, z: 9, w: 5, d: 7, type: 'room', windows: ['w'],
        doors: [{ to: '3-303', side: 'n', pos: 0.4 }, { to: '3-rest', side: 'e', pos: 0.42 }] },
      { id: '3-lux301', name: 'Люкс 301', x: 5, z: 0, w: 8, d: 8, type: 'lux', windows: ['n'],
        doors: [{ to: '3-303', side: 'w', pos: 0.44 }, { to: '3-st', side: 'e', pos: 0.5 }, { to: '3-rest', side: 's', pos: 0.5 }] },
      { id: '3-st', name: 'Лестница', x: 13, z: 0, w: 4, d: 8, type: 'stairs', windows: [],
        doors: [{ to: '3-lux301', side: 'w', pos: 0.5 }, { to: '3-lux302', side: 'e', pos: 0.5 }, { to: '3-t', side: 's', pos: 0.5 }, { to: '3-attic', side: 'n', pos: 0.5 }], down: '2-st' },
      { id: '3-t', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: 'toilet', windows: [],
        doors: [{ to: '3-st', side: 'n', pos: 0.5 }, { to: '3-rest', side: 's', pos: 0.5 }] },
      { id: '3-attic', name: 'Чердак', x: 13, z: -3, w: 4, d: 3, type: 'attic', windows: [],
        doors: [{ to: '3-st', side: 's', pos: 0.5 }] },
      { id: '3-lux302', name: 'Люкс 302', x: 17, z: 0, w: 8, d: 8, type: 'lux', windows: ['n'],
        doors: [{ to: '3-st', side: 'w', pos: 0.5 }, { to: '3-305', side: 'e', pos: 0.44 }, { to: '3-rest', side: 's', pos: 0.5 }] },
      { id: '3-305', name: 'Номер 305', x: 25, z: 0, w: 5, d: 9, type: 'room', windows: ['e'],
        doors: [{ to: '3-lux302', side: 'w', pos: 0.44 }, { to: '3-306', side: 's', pos: 0.5 }] },
      { id: '3-306', name: 'Номер 306', x: 25, z: 9, w: 5, d: 7, type: 'room', windows: ['e'],
        doors: [{ to: '3-305', side: 'n', pos: 0.5 }, { to: '3-rest', side: 'w', pos: 0.42 }] },
      { id: '3-rest', name: 'Ресторан / Зал', x: 5, z: 16, w: 20, d: 8, type: 'hall', windows: ['s'],
        doors: [{ to: '3-304', side: 'w', pos: 0.37 }, { to: '3-t', side: 'n', pos: 0.5 }, { to: '3-lux301', side: 'n', pos: 0.2 }, { to: '3-lux302', side: 'n', pos: 0.8 }, { to: '3-306', side: 'e', pos: 0.37 }, { to: '3-balc', side: 'n', pos: 0.5 }] },
      { id: '3-balc', name: 'Общий балкон', x: 9, z: -6, w: 12, d: 6, type: 'balcony', windows: ['n', 'e', 'w'],
        doors: [{ to: '3-rest', side: 's', pos: 0.5 }] }
    ] }
  }
};

// ==================== ФИЗИКА ЗВУКА (Realitic Atmosphere) ====================
class Atmosphere {
  constructor() { this.loops = new Map(); }
  roomAt(x, z, floor) {
    const fl = MAP.floors[floor]; if (!fl) return null;
    return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
  }
  occlusion(from, to) {
    const eng = window.SoundsEngine;
    if (!eng || !eng.ctx) return { att: 1, oc: 0 };
    const d = dist2(from.x, from.z, to.x, to.z);
    let att = 1 / (1 + d * 0.085);
    let oc = 0;
    if (from.floor !== to.floor) return { att: att * C.FLOOR_ATT, oc: 1 };
    const rF = this.roomAt(from.x, from.z, from.floor);
    const rT = this.roomAt(to.x, to.z, to.floor);
    if (rF && rT && rF.id !== rT.id) {
      const door = (rF.doors || []).find(dd => dd.to === rT.id);
      const st = door && Game1.doors.get(rF.id + '|' + rT.id);
      if (st && !st.closed) { att *= C.DOOR_ATT; oc = 0.5; }
      else { att *= C.WALL_ATT; oc = 1; }
    }
    return { att: clamp(att, 0.02, 1.2), oc };
  }
  playAt(id, pos, opts = {}) {
    const eng = window.SoundsEngine;
    if (!eng || !eng.loadedBuffers || !eng.loadedBuffers[id]) return null;
    const lis = { x: Game1.player.x, z: Game1.player.z, floor: Game1.player.floor };
    const { att, oc } = this.occlusion(pos, lis);
    const vol = clamp((opts.volume ?? 1) * att, 0.001, 1.4);
    const pan = clamp((pos.x - lis.x) / 14, -1, 1);
    const src = eng.play(id, {
      type: opts.type || 'effects', volume: vol, pan,
      reverb: oc > 0.4, loop: !!opts.loop, tailFade: opts.tailFade
    });
    const d = dist2(pos.x, pos.z, lis.x, lis.z);
    if (d > C.ECHO_MIN && !opts.noEcho && !opts.loop) {
      setTimeout(() => {
        try { eng.play(id, { type: 'effects', volume: vol * C.ECHO_GAIN * 0.7, pan: -pan * 0.6, reverb: true }); } catch (e) {}
      }, C.ECHO_MS + d * 4);
    }
    return src;
  }
  loop(id, pos, baseVol = 1) {
    const key = id + '@' + (pos.room || 'x');
    if (this.loops.has(key)) return;
    const src = window.SoundsEngine?.play(id, { type: 'effects', loop: true, volume: 0.0001 });
    if (src) this.loops.set(key, { src, pos, baseVol });
  }
  stopLoop(id, room) {
    const key = id + '@' + (room || 'x');
    const rec = this.loops.get(key);
    if (rec) { try { window.SoundsEngine?.stop(rec.src); } catch (e) {} this.loops.delete(key); }
  }
  stopAllLoops() {
    for (const [, rec] of this.loops) { try { window.SoundsEngine?.stop(rec.src); } catch (e) {} }
    this.loops.clear();
  }
  tick() {
    const eng = window.SoundsEngine;
    if (!eng || !eng.ctx) return;
    const lis = { x: Game1.player.x, z: Game1.player.z, floor: Game1.player.floor };
    for (const [, rec] of this.loops) {
      const { att } = this.occlusion(rec.pos, lis);
      const target = clamp(rec.baseVol * att, 0.0001, 1);
      const chain = eng._chains && eng._chains.get(rec.src);
      if (chain && chain.g && chain.g.gain) {
        try { chain.g.gain.setTargetAtTime(target, eng.ctx.currentTime, 0.4); } catch (e) {}
      }
    }
  }
}

// ==================== ЗДОРОВЬЕ / ПУЛЬС / СКОРОСТЬ / СТАМИНА ====================
class HealthSystem {
  constructor() {
    this.hp = C.HP_MAX; this.cap = C.HP_MAX;
    this.pulse = C.PULSE.normal; this.targetPulse = C.PULSE.normal;
    this.fear = 0; this.fearTimer = 0;
    this.regenTimer = 0; this.beatPhase = 0; this.lastBeat = 0;
    this.invuln = 0; this.speedMul = 1; this.speedTimer = 0;
    this.stamina = 100; this.running = false;
  }
  update(dt) {
    this.pulse = lerp(this.pulse, this.targetPulse, dt * 2.2);
    if (this.fear > 0) {
      this.fearTimer -= dt;
      this.speedTimer += dt;
      this.speedMul = Math.max(C.SPEED.fearMin, C.SPEED.fearBoost - C.SPEED.fearDecay * this.speedTimer);
      if (this.fearTimer <= 0) {
        this.fear = 0; this.targetPulse = C.PULSE.normal; this.cap = C.HP_MAX;
        this.regenTimer = C.REGEN_DELAY;
      }
    } else {
      this.speedMul = lerp(this.speedMul, C.SPEED.normal, dt * 2);
      if (this.regenTimer > 0) this.regenTimer -= dt;
      else if (this.hp < this.cap) {
        const before = this.hp;
        this.hp = Math.min(this.cap, this.hp + C.REGEN_RATE * dt);
        if (Math.floor(this.hp) > Math.floor(before) && Math.random() < 0.4) {
          window.SoundsEngine?.play('heal', { type: 'effects', volume: 0.25 });
        }
      }
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running && this.hp > 0) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
      if (this.stamina <= 0) this.running = false;
    } else {
      this.stamina = Math.min(100, this.stamina + 16 * dt);
    }
    const bps = this.pulse / 60;
    this.beatPhase += dt * bps;
    if (this.beatPhase >= 1) {
      this.beatPhase -= 1;
      const vol = clamp(0.12 + (this.pulse - C.PULSE.normal) / (C.PULSE.heavy - C.PULSE.normal) * 0.85, 0.08, 0.95);
      window.SoundsEngine?.play(Math.random() < 0.5 ? 'heart_1' : 'heart_2', { type: 'effects', volume: vol });
    }
  }
  takeDamage(amount) {
    if (this.invuln > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = C.INVULN;
    return true;
  }
  applyFear(level) {
    this.fear = level; this.fearTimer = C.REGEN_DELAY;
    this.targetPulse = level === 2 ? C.PULSE.heavy : C.PULSE.light;
    this.cap = level === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP;
    this.hp = Math.min(this.hp, this.cap);
    this.speedMul = C.SPEED.fearBoost; this.speedTimer = 0;
    window.SoundsEngine?.play('heart_jump', { type: 'effects', volume: 0.8 });
  }
  getSpeed() { return this.speedMul * (this.running && this.stamina > 0 ? C.SPEED.run : 1); }
}

// ==================== МОНЕТА (физика + сон) ====================
class Coin {
  constructor(B, scene, x, z, floor, mats) {
    this.floor = floor; this.collected = false; this.sleep = false; this.sleepT = 0;
    this.x = x; this.y = 0.6; this.z = z;
    this.vx = rnd(-1.6, 1.6); this.vy = rnd(2.2, 4.2); this.vz = rnd(-1.6, 1.6);
    this.mesh = B.MeshBuilder.CreateCylinder('coin', { diameter: 0.2, height: 0.04, tessellation: 14 }, scene);
    this.mesh.material = mats.gold;
    this.mesh.isPickable = false;
  }
  update(dt, game) {
    if (this.sleep || this.collected) return;
    this.vy -= 9.8 * dt;
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    if (game.roomAt(nx, this.z, this.floor)) this.x = nx; else this.vx *= -0.5;
    if (game.roomAt(this.x, nz, this.floor)) this.z = nz; else this.vz *= -0.5;
    this.y += this.vy * dt;
    if (this.y <= 0.06) {
      this.y = 0.06; this.vy *= -0.45; this.vx *= 0.72; this.vz *= 0.72;
      if (Math.abs(this.vy) < 0.3) this.vy = 0;
      if (Math.hypot(this.vx, this.vy, this.vz) < C.SLEEP_V) {
        this.sleepT += dt;
        if (this.sleepT > C.SLEEP_T) {
          this.sleep = true;
          game.atm.playAt('coin', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.35, noEcho: true });
        }
      } else this.sleepT = 0;
    }
    if (this.mesh) { this.mesh.position.set(this.x, this.y + 0.02, this.z); this.mesh.rotation.y += dt * 3; }
  }
  wake() { this.sleep = false; this.sleepT = 0; }
}

// ==================== БУ (Luigi's Mansion style) ====================
class Boo {
  constructor(B, scene, mats, id, room, floor) {
    this.id = id; this.room = room; this.floor = floor;
    const r = MAP.floors[floor].rooms.find(x => x.id === room);
    this.x = r.x + r.w / 2; this.z = r.z + r.d / 2; this.y = 1.4;
    this.hp = rnd(...C.BOO_HP); this.maxHp = this.hp;
    this.state = 'idle'; this.chaseT = 0; this.voiceT = rnd(...C.BOO_VOICE);
    this.suckT = 0; this.stunT = 0; this.wobble = rnd(0, 6.28);
    this.dir = { x: 0, z: 0 };
    const g = new B.TransformNode('boo' + id, scene);
    const head = B.MeshBuilder.CreateSphere('bh', { diameter: 0.7, segments: 10 }, scene); head.material = mats.boo; head.position.y = 0.3; head.parent = g;
    const body = B.MeshBuilder.CreateCylinder('bb', { diameterTop: 0.6, diameterBottom: 0.04, height: 0.9, tessellation: 10 }, scene); body.material = mats.boo; body.position.y = -0.25; body.parent = g;
    const e1 = B.MeshBuilder.CreateSphere('be1', { diameter: 0.12 }, scene); e1.material = mats.dark; e1.position.set(-0.16, 0.4, 0.28); e1.parent = g;
    const e2 = B.MeshBuilder.CreateSphere('be2', { diameter: 0.12 }, scene); e2.material = mats.dark; e2.position.set(0.16, 0.4, 0.28); e2.parent = g;
    this.mesh = g;
  }
  update(dt, p, game) {
    if (this.state === 'captured') { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    this.wobble += dt * 3;
    const d = dist2(this.x, this.z, p.x, p.z);
    const sameFloor = p.floor === this.floor;
    if (this.mesh) {
      this.mesh.position.set(this.x, this.y + Math.sin(this.wobble) * 0.15, this.z);
      this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
      this.mesh.scaling.set(1, 1, 1);
    }
    if (this.stunT > 0) { this.stunT -= dt; if (this.stunT <= 0 && this.state === 'stunned') this.state = 'chase'; }
    switch (this.state) {
      case 'idle':
        if (sameFloor && d < 12 && p.flashlightOn) {
          this.state = 'chase'; this.chaseT = 0;
          game.startDanger();
        }
        break;
      case 'chase':
        this.chaseT += dt;
        const ang = Math.atan2(p.z - this.z, p.x - this.x) + rnd(-0.7, 0.7);
        const sp = 2.3 * dt;
        const nx = this.x + Math.cos(ang) * sp, nz = this.z + Math.sin(ang) * sp;
        if (game.roomAt(nx, nz, this.floor)) { this.x = nx; this.z = nz; }
        else { const a2 = Math.atan2(p.z - this.z, p.x - this.x) + (Math.random() < 0.5 ? 1.2 : -1.2);
          const tx = this.x + Math.cos(a2) * sp, tz = this.z + Math.sin(a2) * sp;
          if (game.roomAt(tx, tz, this.floor)) { this.x = tx; this.z = tz; } }
        this.voiceT -= dt;
        if (this.voiceT <= 0) { this.voiceT = rnd(...C.BOO_VOICE);
          game.atm.playAt('boo_' + rndi(1, 7), { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        if (this.chaseT > rnd(...C.BOO_CHASE_ESC) && d > 6) { this.escape(game); break; }
        if (sameFloor && d < 2.8 && p.vacuumOn && this.stunT > 0) { this.state = 'suck'; this.suckT = 0;
          game.atm.playAt('boo_suck', { x: this.x, z: this.z, floor: this.floor }, { volume: 1 }); }
        if (sameFloor && d < 1.4 && p.health.invuln <= 0) {
          if (p.health.takeDamage(15)) { game.onDamage(15); p.health.applyFear(1); }
        }
        break;
      case 'stunned':
        if (sameFloor && d < 2.8 && p.vacuumOn) { this.state = 'suck'; this.suckT = 0;
          game.atm.playAt('boo_suck', { x: this.x, z: this.z, floor: this.floor }, { volume: 1 }); }
        break;
      case 'suck': this.updateSuck(dt, p, game); break;
    }
  }
  updateSuck(dt, p, game) {
    const pull = game.suckPull;
    if (pull > 0.12) {
      this.hp -= lerp(...C.SUCK_DMG, pull) * dt;
      this.x = lerp(this.x, p.x, dt * 1.4); this.z = lerp(this.z, p.z, dt * 1.4);
      if (this.mesh) this.mesh.scaling.setScalar(Math.max(0.1, this.hp / this.maxHp));
      if (this.hp <= 0) { this.state = 'captured'; game.booCaptured(this); return; }
    } else {
      const ang = Math.atan2(this.z - p.z, this.x - p.x);
      p.x += Math.cos(ang) * 0.9 * dt; p.z += Math.sin(ang) * 0.9 * dt;
      p.health.hp = Math.max(0, p.health.hp - C.SUCK_PLAYER_DPS * dt);
      game.onDamage(C.SUCK_PLAYER_DPS * dt);
      this.suckT += dt;
      const nearWall = !game.roomAt(this.x + Math.cos(ang) * 0.6, this.z + Math.sin(ang) * 0.6, this.floor);
      if (this.suckT > rnd(...C.BOO_BREAK) || nearWall) {
        if (Math.random() < 0.5) this.escape(game);
        else { this.state = 'chase'; this.chaseT = 0; }
        this.suckT = 0; game.suckPull = 0;
        game.atm.playAt('boo_vanish', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.7 });
      }
    }
    if (!p.vacuumOn) {
      game.suckPull = 0;
      if (Math.random() < 0.5) this.escape(game);
      else { this.state = 'chase'; this.chaseT = 0; }
    }
  }
  escape(game) { this.state = 'idle'; game.stopDanger();
    game.atm.playAt('boo_vanish', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.8 }); }
  stun() { if (this.state === 'chase') { this.state = 'stunned'; this.stunT = 2.5; } }
}

// ==================== ВОЛАНД ====================
class Voland {
  constructor(B, scene, mats) {
    this.floor = 3; this.x = 12; this.z = 12; this.state = 'patrol';
    this.target = null; this.lastSeen = null; this.memT = 0; this.chaseT = 0;
    this.doorT = 0; this.spawned = false; this.flankT = 0;
    const g = new B.TransformNode('voland', scene);
    const body = B.MeshBuilder.CreateCylinder('vb', { diameterTop: 0.6, diameterBottom: 1.0, height: 1.9, tessellation: 12 }, scene);
    body.material = mats.vol; body.position.y = 0.95; body.parent = g;
    const head = B.MeshBuilder.CreateSphere('vh', { diameter: 0.5, segments: 10 }, scene); head.material = mats.vol; head.position.y = 2.1; head.parent = g;
    const hat = B.MeshBuilder.CreateCylinder('vht', { diameter: 0.55, height: 0.5, tessellation: 10 }, scene); hat.material = mats.vol; hat.position.y = 2.5; hat.parent = g;
    const e1 = B.MeshBuilder.CreateSphere('ve1', { diameter: 0.09 }, scene); e1.material = mats.volEye; e1.position.set(-0.12, 2.15, 0.22); e1.parent = g;
    const e2 = B.MeshBuilder.CreateSphere('ve2', { diameter: 0.09 }, scene); e2.material = mats.volEye; e2.position.set(0.12, 2.15, 0.22); e2.parent = g;
    this.mesh = g;
  }
  pickTarget(game) {
    const fls = Object.keys(MAP.floors).map(Number);
    this.floor = pick(fls);
    const rooms = MAP.floors[this.floor].rooms;
    const r = pick(rooms);
    this.target = { x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.id };
    this.x = this.target.x; this.z = this.target.z;
  }
  update(dt, p, game) {
    if (!this.spawned) { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    const d = dist2(this.x, this.z, p.x, p.z);
    const same = p.floor === this.floor;
    const yBase = (this.floor - 1) * 4;
    if (this.mesh) this.mesh.position.set(this.x, yBase + 0.05, this.z);
    switch (this.state) {
      case 'patrol':
        if (!this.target || dist2(this.x, this.z, this.target.x, this.target.z) < 1.2) this.pickTarget(game);
        { const a = Math.atan2(this.target.z - this.z, this.target.x - this.x);
          this.x += Math.cos(a) * 1.4 * dt; this.z += Math.sin(a) * 1.4 * dt; }
        this.doorT -= dt;
        if (this.doorT <= 0) { this.doorT = 3;
          for (const [k, dd] of game.doors) {
            if (dd.room === (this.target && this.target.room) && dist2(dd.node.position.x, dd.node.position.z, this.x, this.z) < 2.6) {
              if (dd.closed && !dd.locked) { dd.closed = false; dd.target = 1;
                game.atm.playAt('door_open_1', { x: dd.node.position.x, z: dd.node.position.z, floor: this.floor }, { volume: 0.8 }); }
            } else if (!dd.closed && dist2(dd.node.position.x, dd.node.position.z, this.x, this.z) < 4.5) {
              dd.closed = true; dd.target = 0;
              game.atm.playAt('door_close_' + rndi(1, 2), { x: dd.node.position.x, z: dd.node.position.z, floor: this.floor }, { volume: 0.7 }); }
          } }
        if (same && Math.random() < C.VOLAND_BREAK_CH * dt) {
          game.atm.playAt(pick(['break_1', 'fall', 'crash']), { x: this.x + rnd(-6, 6), z: this.z + rnd(-6, 6), floor: this.floor }, { volume: 0.8 }); }
        if (same && d < 16) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; this.chaseT = 0;
          game.startDanger(); game.atm.playAt('voland_hit_1', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        break;
      case 'chase':
        this.chaseT += dt; this.memT += dt;
        if (same && d < 14) { this.lastSeen = { x: p.x, z: p.z }; this.memT = 0;
          const a = Math.atan2(p.z - this.z, p.x - this.x);
          this.x += Math.cos(a) * 2.7 * dt; this.z += Math.sin(a) * 2.7 * dt;
          if (d < 1.6 && p.health.invuln <= 0) {
            if (p.health.takeDamage(25)) { game.onDamage(25); p.health.applyFear(2); }
            this.x -= Math.cos(a) * 2; this.z -= Math.sin(a) * 2; }
        } else {
          if (this.lastSeen) { const a = Math.atan2(this.lastSeen.z - this.z, this.lastSeen.x - this.x);
            this.x += Math.cos(a) * 2.2 * dt; this.z += Math.sin(a) * 2.2 * dt; }
          if (this.memT > 10) { this.stopChase(game);
            if (Math.random() < C.VOLAND_FLANK_CH) { this.state = 'flank'; this.flankT = 0; }
            else this.state = 'patrol'; }
        }
        break;
      case 'flank':
        this.flankT += dt;
        { const a = Math.atan2(p.z - this.z, p.x - this.x) + Math.PI / 2;
          this.x += Math.cos(a) * 2.9 * dt; this.z += Math.sin(a) * 2.9 * dt;
          if (this.flankT > 6) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; } }
        break;
    }
    if (this.mesh) this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
  }
  stopChase(game) { game.stopDanger(); }
}

// ==================== ГЕНЕРАТОР МИРА ====================
function buildWorld(B, scene, quality) {
  const mats = {};
  const mk = (name, hex, emis, spec) => {
    const m = new B.StandardMaterial(name, scene);
    m.diffuseColor = B.Color3.FromHexString(hex);
    m.specularColor = new B.Color3(spec || 0.1, spec || 0.1, spec || 0.12);
    if (emis) m.emissiveColor = B.Color3.FromHexString(emis);
    return m;
  };
  mats.wall = mk('wall', '#3a2f2a');
  mats.wall2 = mk('wall2', '#4a3a2e');
  mats.floorW = mk('floorW', '#5a4632');
  mats.floorC = mk('floorC', '#6b1f2a');
  mats.floorS = mk('floorS', '#2e2e33');
  mats.wood = mk('wood', '#4a2f1d');
  mats.woodD = mk('woodD', '#2e1c10');
  mats.gold = mk('gold', '#8a6a2a', null, 0.5);
  mats.cloth = mk('cloth', '#7a1f24');
  mats.sheet = mk('sheet', '#cfc4b0');
  mats.metal = mk('metal', '#77777d', null, 0.6);
  mats.dark = mk('dark', '#15121a');
  mats.lamp = mk('lamp', '#ffd9a0', '#ff9a40');
  mats.boo = mk('boo', '#e8f4ff', '#bfe8ff'); mats.boo.alpha = 0.85;
  mats.vol = mk('vol', '#0a0a0e');
  mats.volEye = mk('volEye', '#000000', '#ff0000');
  mats.glass = mk('glass', '#9fc4d8'); mats.glass.alpha = 0.3;
  mats.sky = mk('sky', '#05060f', '#0a0c18');
  mats.tv = mk('tv', '#111111', '#222244');

  const root = new B.TransformNode('world', scene);
  const interactables = [];
  const lights = [];
  const doors = new Map();
  const boxes = []; // AABB стен для коллизий
  const windows = []; // {x,z,floor,side}

  const box = (name, w, h, d, m, x, y, z, parent, rotY) => {
    const p = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    p.material = m; p.position.set(x, y, z); p.parent = parent || root;
    if (rotY) p.rotation.y = rotY;
    p.receiveShadows = true;
    return p;
  };
  const cyl = (name, d, h, m, x, y, z, parent, t = 10) => {
    const p = B.MeshBuilder.CreateCylinder(name, { diameter: d, height: h, tessellation: t }, scene);
    p.material = m; p.position.set(x, y, z); p.parent = parent || root; return p;
  };
  const sph = (name, d, m, x, y, z, parent) => {
    const p = B.MeshBuilder.CreateSphere(name, { diameter: d, segments: 8 }, scene);
    p.material = m; p.position.set(x, y, z); p.parent = parent || root; return p;
  };
  const addBox = (x, z, w, d, floor) => boxes.push({ x, z, w, d, floor });

  // ---- мебель ----
  const F = {
    bed(r, x, z, ry, g) {
      box('bf', 2.1, 0.35, 1.3, mats.woodD, 0, 0.18, 0, g);
      box('bm', 2.0, 0.22, 1.2, mats.sheet, 0, 0.45, 0, g);
      box('bb', 1.4, 0.1, 1.24, mats.cloth, -0.25, 0.58, 0, g);
      box('bp', 0.45, 0.14, 0.9, mats.sheet, 0.75, 0.62, 0, g);
      box('bh', 0.12, 0.9, 1.3, mats.wood, 1.05, 0.5, 0, g);
    },
    wardrobe(r, x, z, ry, g) {
      box('wb', 1.1, 2.2, 0.6, mats.wood, 0, 1.1, 0, g);
      const dl = box('wdl', 0.52, 2.0, 0.06, mats.woodD, -0.27, 1.1, 0.33, g);
      const dr = box('wdr', 0.52, 2.0, 0.06, mats.woodD, 0.27, 1.1, 0.33, g);
      dl.setPivotPoint(new B.Vector3(0.26, 0, 0)); dr.setPivotPoint(new B.Vector3(-0.26, 0, 0));
      cyl('wh', 0.05, 0.18, mats.gold, -0.08, 1.1, 0.38, g, 6); cyl('wh2', 0.05, 0.18, mats.gold, 0.08, 1.1, 0.38, g, 6);
      box('wc', 1.3, 0.08, 0.8, mats.gold, 0, 2.36, 0, g);
      interactables.push({ kind: 'wardrobe', node: g, doors: [dl, dr], open: 0, target: 0, x, z, room: r.id, coins: rndi(1, 3), looted: false });
    },
    chest(r, x, z, ry, g) {
      box('cb', 0.9, 0.45, 0.55, mats.woodD, 0, 0.24, 0, g);
      const lid = box('cl', 0.94, 0.16, 0.58, mats.wood, 0, 0.55, 0, g);
      lid.setPivotPoint(new B.Vector3(0, -0.08, -0.29));
      box('cb1', 0.95, 0.06, 0.56, mats.metal, 0, 0.3, 0, g);
      box('cl2', 0.12, 0.14, 0.06, mats.gold, 0, 0.42, 0.29, g);
      interactables.push({ kind: 'chest', node: g, lid, open: 0, target: 0, x, z, room: r.id, coins: rndi(1, 4), looted: false });
    },
    table(r, x, z, ry, g) {
      box('tt', 1.2, 0.08, 0.8, mats.wood, 0, 0.76, 0, g);
      for (const [lx, lz] of [[-0.5, -0.3], [-0.5, 0.3], [0.5, -0.3], [0.5, 0.3]]) box('tl', 0.09, 0.74, 0.09, mats.woodD, lx, 0.37, lz, g);
    },
    chair(r, x, z, ry, g) {
      box('cs', 0.45, 0.06, 0.45, mats.wood, 0, 0.45, 0, g);
      box('cbk', 0.45, 0.6, 0.06, mats.wood, 0, 0.78, -0.2, g);
      for (const [lx, lz] of [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]]) box('clg', 0.06, 0.44, 0.06, mats.woodD, lx, 0.22, lz, g);
    },
    lamp(r, x, z, ry, g) {
      cyl('lb', 0.3, 0.06, mats.metal, 0, 0.03, 0, g, 10);
      cyl('lp', 0.06, 1.5, mats.metal, 0, 0.78, 0, g, 8);
      const sh = B.MeshBuilder.CreateCylinder('ls', { diameterTop: 0.3, diameterBottom: 0.6, height: 0.4 }, scene);
      sh.material = mats.lamp; sh.position.set(0, 1.65, 0); sh.parent = g;
      const li = new B.PointLight('l' + Math.random(), new B.Vector3(x, 1.55, z), scene);
      li.diffuse = new B.Color3(1, 0.75, 0.45); li.intensity = 0.7; li.range = 7; lights.push(li);
    },
    gramophone(r, x, z, ry, g) {
      box('gb', 0.7, 0.35, 0.55, mats.woodD, 0, 0.18, 0, g);
      const horn = B.MeshBuilder.CreateCylinder('gh', { diameterTop: 0.7, diameterBottom: 0.12, height: 0.7, tessellation: 14 }, scene);
      horn.material = mats.gold; horn.position.set(0.1, 0.7, 0); horn.rotation.z = -0.5; horn.parent = g;
      cyl('gd', 0.4, 0.03, mats.dark, -0.1, 0.38, 0, g, 16);
      interactables.push({ kind: 'gramophone', node: g, x, z, room: r.id, playing: false, src: null });
    },
    radio(r, x, z, ry, g) {
      box('rb', 0.6, 0.4, 0.3, mats.wood, 0, 0.2, 0, g);
      box('rf', 0.5, 0.28, 0.02, mats.dark, 0, 0.22, 0.16, g);
      cyl('rk', 0.08, 0.05, mats.gold, 0.15, 0.22, 0.18, g, 8);
      interactables.push({ kind: 'radio', node: g, x, z, room: r.id, playing: false, src: null });
    },
    counter(r, x, z, ry, g) {
      box('cb1', 2.2, 1.0, 0.6, mats.woodD, 0, 0.5, 0, g);
      box('ct', 2.4, 0.08, 0.8, mats.wood, 0, 1.04, 0, g);
    },
    sink(r, x, z, ry, g) {
      box('sb', 0.7, 0.2, 0.5, mats.glass, 0, 0.85, 0, g);
      box('sc', 0.7, 0.8, 0.5, mats.wood, 0, 0.4, 0, g);
      cyl('st', 0.05, 0.25, mats.metal, 0, 1.05, -0.15, g, 8);
    },
    toilet(r, x, z, ry, g) {
      box('tb', 0.45, 0.4, 0.6, mats.sheet, 0, 0.2, 0.1, g);
      box('tt', 0.45, 0.5, 0.25, mats.sheet, 0, 0.45, -0.3, g);
    },
    tv(r, x, z, ry, g) {
      box('tvb', 1.4, 1.0, 0.2, mats.woodD, 0, 0.6, 0, g);
      const scr = box('tvs', 1.2, 0.8, 0.02, mats.tv, 0, 0.6, 0.12, g);
      interactables.push({ kind: 'tv', node: g, screen: scr, x, z, room: r.id });
    }
  };
  const BUILD = { bed: F.bed, bed2: F.bed, wardrobe: F.wardrobe, chest: F.chest, table: F.table,
    chair: F.chair, lamp: F.lamp, gramophone: F.gramophone, radio: F.radio, counter: F.counter,
    sink: F.sink, toilet: F.toilet, tv: F.tv };

  const WALL_H = 3.2;
  for (const fk of Object.keys(MAP.floors)) {
    const floor = MAP.floors[fk];
    const yBase = (parseInt(fk) - 1) * 4;
    for (const r of floor.rooms) {
      const g = new B.TransformNode('room' + r.id, scene); g.parent = root; g.position.y = yBase;
      const fm = r.type === 'lux' ? mats.floorC : (r.type === 'toilet' || r.type === 'balcony' || r.type === 'attic' || r.type === 'stairs') ? mats.floorS : mats.floorW;
      box('fl', r.w, 0.2, r.d, fm, r.x + r.w / 2, -0.1, r.z + r.d / 2, g);
      if (r.type !== 'balcony') box('cl', r.w, 0.15, r.d, mats.wall, r.x + r.w / 2, WALL_H + 0.07, r.z + r.d / 2, g);
      addBox(r.x, r.z, r.w, r.d, parseInt(fk));

      // стены с проёмами
      const openings = (r.doors || []).map(d => ({ side: d.side, pos: d.pos }));
      const segs = (fixed, a, b, side) => {
        const os = openings.filter(o => o.side === side).map(o => o.pos).sort((p, q) => p - q);
        let cur = a;
        for (const o of os) {
          const op = a + o.pos * (b - a);
          if (op - 0.6 > cur) {
            if (side === 'n' || side === 's') { box('w', op - cur, WALL_H, 0.25, r.type === 'hall' ? mats.wall2 : mats.wall, (cur + op) / 2, WALL_H / 2, fixed, g); }
            else { box('w', 0.25, WALL_H, op - cur, r.type === 'hall' ? mats.wall2 : mats.wall, fixed, WALL_H / 2, (cur + op) / 2, g); }
          }
          cur = op + 0.6;
        }
        if (b > cur) {
          if (side === 'n' || side === 's') box('w', b - cur, WALL_H, 0.25, r.type === 'hall' ? mats.wall2 : mats.wall, (cur + b) / 2, WALL_H / 2, fixed, g);
          else box('w', 0.25, WALL_H, b - cur, r.type === 'hall' ? mats.wall2 : mats.wall, fixed, WALL_H / 2, (cur + b) / 2, g);
        }
      };
      if (r.type !== 'balcony') {
        segs(r.x, r.z, r.z + r.d, 'w'); segs(r.x + r.w, r.z, r.z + r.d, 'e');
        segs(r.z, r.x, r.x + r.w, 'n'); segs(r.z + r.d, r.x, r.x + r.w, 's');
      } else {
        box('rn', r.w, 0.9, 0.1, mats.woodD, r.x + r.w / 2, 0.45, r.z, g);
        box('re', 0.1, 0.9, r.d, mats.woodD, r.x + r.w, 0.45, r.z + r.d / 2, g);
        box('rw', 0.1, 0.9, r.d, mats.woodD, r.x, 0.45, r.z + r.d / 2, g);
      }
      // окна + небо за ними
      for (const wn of (r.windows || [])) {
        const wx = wn === 'w' ? r.x : wn === 'e' ? r.x + r.w : r.x + r.w / 2;
        const wz = wn === 'n' ? r.z : wn === 's' ? r.z + r.d : r.z + r.d / 2;
        if (wn === 'n' || wn === 's') { box('wf', 1.4, 1.2, 0.15, mats.woodD, wx, 1.7, wz, g); box('wg', 1.3, 1.1, 0.06, mats.glass, wx, 1.7, wz, g); }
        else { box('wf', 0.15, 1.2, 1.4, mats.woodD, wx, 1.7, wz, g); box('wg', 0.06, 1.1, 1.3, mats.glass, wx, 1.7, wz, g); }
        const sky = box('sky', wn === 'n' || wn === 's' ? 3 : 0.2, 2.4, wn === 'n' || wn === 's' ? 0.2 : 3, mats.sky, wx + (wn === 'w' ? -1.5 : wn === 'e' ? 1.5 : 0), 1.7, wz + (wn === 'n' ? -1.5 : wn === 's' ? 1.5 : 0), g);
        sky.isPickable = false;
        windows.push({ x: wx, z: wz, floor: parseInt(fk), side: wn, mesh: sky });
      }
      // мебель
      const spots = [];
      if (r.type === 'room' || r.type === 'lux') {
        spots.push({ x: r.x + r.w - 1.4, z: r.z + 1.2, ry: 0 }, { x: r.x + r.w - 1.4, z: r.z + r.d - 1.2, ry: Math.PI },
          { x: r.x + 1.2, z: r.z + 1.0, ry: Math.PI / 2 }, { x: r.x + 1.2, z: r.z + r.d - 1.0, ry: -Math.PI / 2 },
          { x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + r.w / 2 + 1, z: r.z + r.d / 2, ry: 0 });
      } else if (r.type === 'hall') {
        for (let i = 0; i < 5; i++) spots.push({ x: r.x + 1 + i * 3.4, z: r.z + 2, ry: 0 });
        for (let i = 0; i < 4; i++) spots.push({ x: r.x + 2 + i * 4.4, z: r.z + r.d - 2, ry: Math.PI });
        spots.push({ x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 });
      } else if (r.type === 'toilet') spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 }, { x: r.x + r.w / 2, z: r.z + r.d - 1, ry: Math.PI });
      else if (r.type === 'attic') spots.push({ x: r.x + 1, z: r.z + 1, ry: 0 }, { x: r.x + 3, z: r.z + 1, ry: Math.PI });
      else if (r.type === 'balcony') spots.push({ x: r.x + 2, z: r.z + 2, ry: 0 }, { x: r.x + r.w - 2, z: r.z + 2, ry: Math.PI });
      (r.furn || []).forEach((f, i) => {
        const sp = spots[i % spots.length]; if (!sp || !BUILD[f]) return;
        const fg = new B.TransformNode('f' + f + i, scene); fg.parent = g; fg.position.set(sp.x, 0, sp.z); fg.rotation.y = sp.ry;
        BUILD[f](r, sp.x, sp.z, sp.ry, fg);
      });
    }
    // двери
    for (const r of floor.rooms) {
      for (const d of (r.doors || [])) {
        const key = r.id + '|' + d.to;
        if (doors.has(key)) continue;
        const horiz = d.side === 'n' || d.side === 's';
        const len = horiz ? r.w : r.d;
        const dx = horiz ? r.x + d.pos * r.w : (d.side === 'w' ? r.x : r.x + r.w);
        const dz = horiz ? (d.side === 'n' ? r.z : r.z + r.d) : r.z + d.pos * r.d;
        const dg = new B.TransformNode('door' + key, scene); dg.parent = root; dg.position.set(dx, yBase, dz);
        const panel = box('dp', horiz ? 1.2 : 0.1, WALL_H - 0.4, horiz ? 0.1 : 1.2, mats.woodD, 0, (WALL_H - 0.4) / 2, 0, dg);
        panel.setPivotPoint(new B.Vector3(horiz ? -0.6 : 0, 0, horiz ? 0 : -0.6));
        box('dk', 0.07, 0.07, 0.07, mats.gold, horiz ? 0.5 : 0.08, 1.1, horiz ? 0.08 : 0.5, dg);
        panel.isPickable = true; panel.metadata = { type: 'door', key };
        doors.set(key, { closed: true, locked: Math.random() < 0.25, mesh: panel, node: dg, angle: 0, target: 0, room: r.id, to: d.to });
      }
    }
  }
  return { root, mats, interactables, lights, doors, boxes, windows };
}

// ==================== GAMEBOY HORROR (правильный интерфейс) ====================
class GameBoyHorror {
  constructor() { this.canvas = null; this.ctx = null; this.open = false; }
  build(host) {
    const wrap = document.createElement('div'); wrap.id = 'wm-gb';
    wrap.style.cssText = 'position:absolute;right:14px;bottom:14px;width:180px;height:230px;pointer-events:auto;cursor:pointer;';
    wrap.innerHTML = `<div style="width:100%;height:100%;background:url('${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}') center/contain no-repeat;filter:drop-shadow(0 6px 14px rgba(0,0,0,.8));">
      <canvas id="wm-gb-screen" width="120" height="70" style="position:absolute;left:30px;top:24px;width:120px;height:70px;background:#9bbc0f;border:2px solid #0f380f;border-radius:4px;"></canvas></div>`;
    host.appendChild(wrap);
    wrap.onclick = () => { this.open = !this.open; window.SoundsEngine?.play('gameboy_message', { type: 'effects', volume: 0.8 }); };
    this.canvas = wrap.querySelector('#wm-gb-screen');
    this.ctx = this.canvas.getContext('2d');
    this.wrap = wrap;
  }
  render(stats) {
    const c = this.ctx; if (!c) return;
    c.fillStyle = '#9bbc0f'; c.fillRect(0, 0, 120, 70);
    c.fillStyle = '#0f380f'; c.font = '10px monospace'; c.textAlign = 'left';
    const t = Math.floor(stats.time);
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    c.fillText('TIME ' + mm + ':' + ss, 4, 12);
    c.fillText('COINS ' + stats.coins, 4, 26);
    c.fillText('BOOS  ' + stats.boos + '/' + C.BOO_TOTAL, 4, 40);
    c.fillText('KEYS  ' + stats.keys + '/' + C.KEY_TOTAL, 4, 54);
    c.fillText('DRS   ' + stats.doors + '/' + C.DOORS_TOTAL, 4, 66);
  }
}

// ==================== ЗАГРУЗЧИК (как в index: байтовый прогресс) ====================
function createLoader(container) {
  const el = document.createElement('div'); el.id = 'wm-loader';
  el.style.cssText = 'position:absolute;inset:0;background:#000 url("' + (window.GameAssets?.game_bg || './Текстуры/Игра/Фон.png') + '") center/cover no-repeat;z-index:2000;display:flex;align-items:center;justify-content:center;';
  el.innerHTML = `<div style="position:absolute;inset:0;background:rgba(0,0,0,.6);"></div>
    <div style="position:relative;text-align:center;color:#fff;font-family:'WolandFont',monospace;">
      <div style="font-size:28px;letter-spacing:2px;margin-bottom:18px;text-shadow:0 0 12px #c81f2e;">Woland's Mansion</div>
      <div id="wm-ld-status" style="font-size:14px;margin-bottom:10px;color:#f4d488;">Инициализация...</div>
      <div style="width:320px;height:18px;background:rgba(40,10,15,.6);border:1px solid #a33;border-radius:9px;overflow:hidden;margin:0 auto;">
        <div id="wm-ld-bar" style="width:0%;height:100%;background:linear-gradient(90deg,#800000,#d9a441);transition:width .25s;"></div></div>
      <div id="wm-ld-bytes" style="font-size:12px;margin-top:8px;color:#999;">0 / 0 байт</div>
    </div>`;
  container.appendChild(el);
  return el;
}
function updateLoader(pct, status, bytes, total) {
  const b = $('wm-ld-bar'), s = $('wm-ld-status'), by = $('wm-ld-bytes');
  if (b) b.style.width = pct + '%';
  if (s && status) s.textContent = status;
  if (by) by.textContent = (bytes || 0).toLocaleString('ru') + ' / ' + (total || 0).toLocaleString('ru') + ' байт';
}

// ==================== ГЛАВНЫЙ ОБЪЕКТ ====================
export const Game1 = {
  B: null, engine: null, scene: null, camera: null, canvas: null, container: null,
  player: null, health: null, atm: null, boos: [], voland: null, coins: [],
  doors: new Map(), interactables: [], windows: [], boxes: [], mats: null,
  hud: null, gb: null, state: 'loading', running: false,
  suckPull: 0, dangerSrc: null, noiseSrc: null,
  stats: { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false },
  timers: { lightning: rnd(...C.LIGHTNING), scary: rnd(...C.SCARY) },
  volandSpawned: false, showcaseT: 0, deathT: 0, deathPhase: 0,
  lastRoom: '', roomNameT: 0, roomNameState: 'hidden',
  raf: null, lastT: 0, _flashPrev: false, _listeners: [],
  flash: null, hemi: null, skyMats: [],

  async start(payload = {}) {
    L('start', 'запуск классического режима', ['Game1.start()']);
    this.container = $('game-container');
    if (!this.container) { L('no-container', 'game-container не найден', [], null, 'error'); return; }
    this.container.innerHTML = '';
    const loader = createLoader(this.container);
    try {
      // восстановление громкостей после stopAll из menu.js
      Settings.init(); Settings.apply();
      window.SoundsEngine?.init();
      updateLoader(5, 'Загрузка движка...', 0, 1);
      this.B = await ensureBabylon();
      updateLoader(15, 'Создание сцены...', 0, 1);
      await this.initScene();
      updateLoader(30, 'Генерация особняка...', 0, 1);
      await sleep(60);
      const w = buildWorld(this.B, this.scene, Settings.current);
      this.mats = w.mats; this.interactables = w.interactables; this.doors = w.doors;
      this.boxes = w.boxes; this.windows = w.windows;
      updateLoader(55, 'Расселение призраков...', 0, 1);
      await sleep(60);
      this.spawnBoos();
      this.voland = new Voland(this.B, this.scene, w.mats);
      updateLoader(75, 'Появление Воланда...', 0, 1);
      await sleep(60);
      this.player = { x: MAP.spawn.x, z: MAP.spawn.z, floor: 1, yaw: MAP.spawn.yaw, pitch: 0,
        flashlightOn: false, vacuumOn: false, health: new HealthSystem(), bob: 0, stepAcc: 0, alive: true };
      this.health = this.player.health;
      this.atm = new Atmosphere();
      this.gb = new GameBoyHorror();
      this.buildHUD();
      this.bindInput();
      updateLoader(100, 'Готово!', 1, 1);
      await sleep(400);
      loader.remove();
      this.state = 'showcase'; this.showcaseT = 0;
      window.SoundsEngine?.play('mansion_show', { type: 'music', volume: 1 });
      this.lastT = performance.now();
      this.running = true;
      this.engine.runRenderLoop(() => this.loop());
      L('started', 'игра запущена', ['runRenderLoop()']);
    } catch (e) {
      L('start-fail', 'ошибка запуска', ['Game1.start()'], e, 'error');
      this.showError(e);
      try { loader.remove(); } catch (x) {}
    }
  },

  showError(e) {
    if (!this.container) return;
    this.container.innerHTML = `<div style="position:absolute;inset:0;background:#0a0508;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:monospace;padding:20px;text-align:center;">
      <div style="font-size:22px;color:#c81f2e;margin-bottom:12px;">Не удалось запустить игру</div>
      <div style="font-size:13px;color:#aaa;max-width:520px;word-break:break-word;">${(e && e.message) || e}</div>
      <button id="wm-retry" style="margin-top:20px;padding:10px 24px;background:#800;border:2px solid #f00;color:#fff;border-radius:8px;cursor:pointer;">Повторить</button>
      <button id="wm-back" style="margin-top:10px;padding:8px 20px;background:transparent;border:1px solid #555;color:#999;border-radius:8px;cursor:pointer;">В меню</button></div>`;
    $('wm-retry').onclick = () => this.start();
    $('wm-back').onclick = async () => { this.stop(); const m = await import('./menu.js'); m?.Menu?.start('title'); };
  },

  async initScene() {
    const B = this.B;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'wm-canvas';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none;';
    this.container.appendChild(this.canvas);
    this.engine = new B.Engine(this.canvas, true, { antialias: true, powerPreference: 'high-performance' });
    this.scene = new B.Scene(this.engine);
    this.scene.clearColor = new B.Color4(0.02, 0.015, 0.035, 1);
    this.scene.fogMode = B.Scene.FOGMODE_EXP2;
    this.scene.fogColor = new B.Color3(0.04, 0.03, 0.07);
    this.scene.fogDensity = 0.03;
    this.camera = new B.FreeCamera('cam', new B.Vector3(0, 1.6, 0), this.scene);
    this.camera.minZ = 0.05; this.camera.maxZ = 120; this.camera.fov = 1.15;
    this.camera.inertia = 0; this.camera.angularSensibility = 1e9; this.camera.speed = 0;
    this.camera.inputs.clear();
    this.scene.activeCamera = this.camera;
    this.hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), this.scene);
    this.hemi.intensity = 0.12; this.hemi.diffuse = new B.Color3(0.45, 0.42, 0.62);
    this.flash = new B.SpotLight('flash', new B.Vector3(0, 0, 0), new B.Vector3(0, 0, 1), 1.0, 16, this.scene);
    this.flash.diffuse = new B.Color3(1, 0.95, 0.82); this.flash.intensity = 0; this.flash.range = 22;
    this.applyGraphics();
  },

  applyGraphics() {
    const s = Settings.current, B = this.B;
    const scale = { no_distortion: 1, ultra: 1, high: 1.15, medium: 1.4, low: 1.8 }[s.render3D] || 1;
    try { this.engine.setHardwareScalingLevel(scale / Math.min(devicePixelRatio || 1, 2)); } catch (e) {}
    const dd = { no_simplification: 140, far: 80, near: 50, close: 30 }[s.drawDistance] || 80;
    this.scene.fogDensity = 1 / dd;
    const maxL = { ultra: 999, high: 24, medium: 14, low: 8 }[s.realisticLight] || 14;
    (this.lights || []).forEach((li, i) => li.setEnabled(i < maxL));
    this.hemi.intensity = s.realisticLight === 'ultra' ? 0.16 : 0.1;
  },

  spawnBoos() {
    const rooms = [];
    for (const fk of Object.keys(MAP.floors)) for (const r of MAP.floors[fk].rooms) if (r.type !== 'stairs' && r.type !== 'attic') rooms.push({ r, floor: parseInt(fk) });
    const shuffled = rooms.sort(() => Math.random() - 0.5).slice(0, C.BOO_TOTAL);
    this.boos = shuffled.map((o, i) => new Boo(this.B, this.scene, this.mats, i, o.r.id, o.floor));
  },

  // ==================== HUD ====================
  buildHUD() {
    const st = document.createElement('style');
    st.textContent = `
      #wm-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;}
      #wm-room{position:absolute;top:14px;left:14px;font-size:22px;color:#fff;opacity:0;text-shadow:0 2px 8px #000;letter-spacing:1px;}
      #wm-heart{position:absolute;left:18px;bottom:18px;width:84px;height:84px;}
      #wm-heart-bg{position:absolute;inset:0;background:url('${window.GameAssets?.health_bg || './Текстуры/Здоровье/Здоровье фон.png'}') center/contain no-repeat;opacity:.85;}
      #wm-heart-fill{position:absolute;inset:0;background:url('${window.GameAssets?.health || './Текстуры/Здоровье/Здоровье.png'}') center/contain no-repeat;transform-origin:center center;}
      #wm-hp{position:absolute;left:18px;bottom:4px;color:#fff;font-size:12px;text-shadow:0 1px 3px #000;}
      #wm-stamina{position:absolute;left:18px;bottom:-14px;width:84px;height:6px;background:rgba(0,0,0,.5);border-radius:3px;overflow:hidden;}
      #wm-stamina-fill{height:100%;width:100%;background:linear-gradient(90deg,#3a8,#5BE584);}
      #wm-cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#fff;border-radius:50%;box-shadow:0 0 4px #000;}
      #wm-use{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border:2px solid #5BE584;border-radius:50%;opacity:0;transition:opacity .2s;}
      #wm-stuck{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;height:14px;background:rgba(0,0,0,.6);border:2px solid #f55;border-radius:8px;display:none;}
      #wm-stuck-fill{height:100%;width:0;background:linear-gradient(90deg,#f55,#fa0);}
      #wm-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .5s;}
      #wm-controls.on{opacity:1;}
      .wm-btn{position:absolute;pointer-events:auto;width:62px;height:62px;border-radius:50%;background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center;-webkit-user-select:none;user-select:none;}
      .wm-btn:active{background:rgba(120,30,30,.7);}
      #wm-joy{position:absolute;left:20px;bottom:120px;width:120px;height:120px;border-radius:50%;background:rgba(30,20,25,.4);border:2px solid #644;pointer-events:auto;}
      #wm-joy-n{position:absolute;left:50%;top:50%;width:52px;height:52px;border-radius:50%;background:rgba(160,60,60,.7);transform:translate(-50%,-50%);pointer-events:none;}
      #wm-streamer{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:60;}
      #wm-streamer img{width:100vw;height:auto;}
      #wm-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity 1.5s ease;z-index:70;}
      #wm-lose{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000;z-index:71;}
      #wm-lose img{width:100vw;height:auto;}
      #wm-results{position:absolute;inset:0;background:rgba(5,4,7,.97);display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;z-index:80;color:#fff;pointer-events:auto;}
      #wm-results h2{font-size:40px;letter-spacing:3px;}
      #wm-results .rs{font-size:17px;color:#ccc;}
      #wm-results button{margin-top:14px;padding:12px 34px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font-family:inherit;font-size:15px;cursor:pointer;}
      #wm-dmg{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px rgba(200,0,0,0);transition:box-shadow .3s;}
      #wm-vign{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 140px rgba(0,0,0,.7);}
    `;
    document.head.appendChild(st);
    const hud = document.createElement('div'); hud.id = 'wm-hud';
    hud.innerHTML = `
      <div id="wm-room"></div>
      <div id="wm-heart"><div id="wm-heart-bg"></div><div id="wm-heart-fill"></div></div>
      <div id="wm-hp">100</div>
      <div id="wm-stamina"><div id="wm-stamina-fill"></div></div>
      <div id="wm-cross"></div><div id="wm-use"></div>
      <div id="wm-stuck"><div id="wm-stuck-fill"></div></div>
      <div id="wm-vign"></div><div id="wm-dmg"></div>
      <div id="wm-controls">
        <div id="wm-joy"><div id="wm-joy-n"></div></div>
        <div class="wm-btn" id="wm-b-flash" style="right:20px;bottom:120px;">ФОН</div>
        <div class="wm-btn" id="wm-b-vac" style="right:96px;bottom:150px;">ПУЛ</div>
        <div class="wm-btn" id="wm-b-run" style="right:20px;bottom:190px;">БЕГ</div>
        <div class="wm-btn" id="wm-b-use" style="right:96px;bottom:64px;">ИСП</div>
      </div>
      <div id="wm-streamer"><img src="${window.GameAssets?.voland_portrait || './Текстуры/Воланд/Воланд.png'}" alt=""></div>
      <div id="wm-fade"></div>
      <div id="wm-lose"><img src="${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}" alt=""></div>
      <div id="wm-results"><h2></h2><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><button id="wm-res-btn">В меню</button></div>`;
    this.container.appendChild(hud);
    this.hud = hud;
    this.heartFill = hud.querySelector('#wm-heart-fill');
    this.hpEl = hud.querySelector('#wm-hp');
    this.stamFill = hud.querySelector('#wm-stamina-fill');
    this.roomEl = hud.querySelector('#wm-room');
    this.useEl = hud.querySelector('#wm-use');
    this.stuckEl = hud.querySelector('#wm-stuck');
    this.stuckFill = hud.querySelector('#wm-stuck-fill');
    this.dmgEl = hud.querySelector('#wm-dmg');
    this.gb.build(hud);
  },

  showRoomName(name) {
    if (!this.roomEl) return;
    this.roomEl.textContent = name;
    this.roomNameState = 'appear'; this.roomNameT = 0;
  },
  updateRoomName(dt) {
    if (this.roomNameState === 'hidden' || !this.roomEl) return;
    this.roomNameT += dt;
    let a = 1;
    if (this.roomNameState === 'appear') { a = this.roomNameT / 0.75; if (a >= 1) { a = 1; this.roomNameState = 'hold'; this.roomNameT = 0; } }
    else if (this.roomNameState === 'hold') { if (this.roomNameT >= 1.5) { this.roomNameState = 'fade'; this.roomNameT = 0; } }
    else if (this.roomNameState === 'fade') { a = 1 - this.roomNameT / 1.5; if (a <= 0) { a = 0; this.roomNameState = 'hidden'; } }
    this.roomEl.style.opacity = a.toFixed(3);
  },

  // ==================== ВВОД ====================
  bindInput() {
    const keys = {};
    const kd = e => {
      keys[e.code] = true;
      if (e.code === 'KeyF') this.toggleFlash();
      if (e.code === 'KeyV') this.toggleVac();
      if (e.code === 'KeyE') this.interact();
      if (e.code === 'ShiftLeft') this.player.health.running = true;
    };
    const ku = e => { keys[e.code] = false; if (e.code === 'ShiftLeft') this.player.health.running = false; };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    this._listeners.push(['keydown', kd], ['keyup', ku]);
    this._keys = keys;
    const mm = e => { if (document.pointerLockElement === this.canvas && this.state === 'play') {
      this.player.yaw -= e.movementX * 0.0022; this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022, -1.5, 1.5); } };
    document.addEventListener('mousemove', mm); this._listeners.push(['mousemove', mm]);
    const md = e => { if (this.state !== 'play') return;
      if (!document.pointerLockElement) { try { this.canvas.requestPointerLock(); } catch (x) {} }
      else if (e.button === 0) this.interact(); else if (e.button === 2) this.toggleVac(); };
    this.canvas.addEventListener('mousedown', md); this._listeners.push(['mousedown', md]);
    // тач
    const joy = $('wm-joy'), knob = $('wm-joy-n');
    const jv = { x: 0, y: 0 }; let jid = null;
    joy.addEventListener('touchstart', e => { jid = e.changedTouches[0].identifier; }, { passive: true });
    joy.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) {
      const r = joy.getBoundingClientRect();
      jv.x = clamp((t.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1);
      jv.y = clamp((t.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1);
      knob.style.transform = `translate(calc(-50% + ${jv.x * 30}px), calc(-50% + ${jv.y * 30}px))`; } }, { passive: true });
    joy.addEventListener('touchend', () => { jid = null; jv.x = jv.y = 0; knob.style.transform = 'translate(-50%,-50%)'; });
    this._jv = jv;
    let cid = null, cx = 0, cy = 0;
    this.canvas.addEventListener('touchstart', e => { if (cid === null) { const t = e.changedTouches[0]; cid = t.identifier; cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === cid && this.state === 'play') {
      this.player.yaw -= (t.clientX - cx) * 0.004; this.player.pitch = clamp(this.player.pitch - (t.clientY - cy) * 0.004, -1.5, 1.5); cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchend', () => { cid = null; });
    const bind = (id, fn) => { const el = $(id); if (!el) return;
      el.addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false }); el.addEventListener('click', fn); };
    bind('wm-b-flash', () => this.toggleFlash());
    bind('wm-b-vac', () => this.toggleVac());
    bind('wm-b-use', () => this.interact());
    const rb = $('wm-b-run');
    if (rb) { rb.addEventListener('touchstart', () => this.player.health.running = true, { passive: true });
      rb.addEventListener('touchend', () => this.player.health.running = false, { passive: true }); }
    $('wm-res-btn')?.addEventListener('click', async () => { this.stop(); const m = await import('./menu.js'); m?.Menu?.start('title'); });
  },
  toggleFlash() {
    this.player.flashlightOn = !this.player.flashlightOn;
    window.SoundsEngine?.play(this.player.flashlightOn ? 'flashlight_on' : 'flashlight_off', { type: 'effects', volume: 0.6 });
    if (this.player.flashlightOn && !this._flashPrev) {
      for (const b of this.boos) if (b.state === 'chase' && b.floor === this.player.floor && dist2(b.x, b.z, this.player.x, this.player.z) < 9) b.stun();
    }
    this._flashPrev = this.player.flashlightOn;
  },
  toggleVac() {
    this.player.vacuumOn = !this.player.vacuumOn;
    window.SoundsEngine?.play(this.player.vacuumOn ? 'flashlight_on' : 'flashlight_off', { type: 'effects', volume: 0.6 });
  },

  // ==================== КОЛЛИЗИИ ====================
  roomAt(x, z, floor) {
    const fl = MAP.floors[floor]; if (!fl) return null;
    return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
  },
  canStand(x, z, floor) {
    if (!this.roomAt(x, z, floor)) return false;
    for (const [, d] of this.doors) {
      if (d.closed && dist2(d.node.position.x, d.node.position.z, x, z) < 0.95) {
        const r = this.roomAt(d.node.position.x, d.node.position.z, floor);
        if (r) return false;
      }
    }
    return true;
  },
  movePlayer(dt) {
    const p = this.player, k = this._keys, j = this._jv || { x: 0, y: 0 };
    let f = 0, s = 0;
    if (k.KeyW || k.ArrowUp) f += 1; if (k.KeyS || k.ArrowDown) f -= 1;
    if (k.KeyD || k.ArrowRight) s += 1; if (k.KeyA || k.ArrowLeft) s -= 1;
    if (Math.abs(j.y) > 0.15) f -= j.y; if (Math.abs(j.x) > 0.15) s += j.x;
    const sp = 3.2 * p.health.getSpeed() * dt;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let vx = fx * f + rx * s, vz = fz * f + rz * s;
    const len = Math.hypot(vx, vz);
    if (len > 0) { vx = vx / len * sp; vz = vz / len * sp; }
    if (this.canStand(p.x + vx, p.z, p.floor)) p.x += vx;
    if (this.canStand(p.x, p.z + vz, p.floor)) p.z += vz;
    if (len > 0) {
      p.bob += dt * (p.health.running ? 14 : 9);
      p.stepAcc += dt * (p.health.running ? 2.4 : 1.6);
      if (p.stepAcc > 1) { p.stepAcc = 0;
        const r = this.roomAt(p.x, p.z, p.floor);
        const sid = r && r.type === 'lux' ? 'step_carpet_' + rndi(1, 2) : r && (r.type === 'toilet' || r.type === 'stairs') ? 'step_floor_' + rndi(1, 3) : 'step_wood_' + rndi(1, 2);
        window.SoundsEngine?.play(sid, { type: 'effects', volume: 0.45 }); }
    }
  },

  // ==================== ВЗАИМОДЕЙСТВИЕ ====================
  interact() {
    if (this.state !== 'play') return;
    const p = this.player;
    // raycast вперёд
    const fwd = new this.B.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const origin = new this.B.Vector3(p.x, 1.4, p.z);
    const ray = new this.B.Ray(origin, fwd, 2.4);
    const hit = this.scene.pickWithRay(ray, m => m.isPickable && m.metadata);
    let target = null;
    if (hit && hit.hit && hit.pickedMesh && hit.pickedMesh.metadata) target = hit.pickedMesh.metadata;
    // иначе ближайший интерактив
    if (!target) {
      let bd = 2.0;
      for (const it of this.interactables) {
        if (it.room !== this.roomAt(p.x, p.z, p.floor)?.id) continue;
        const d = dist2(it.x, it.z, p.x, p.z); if (d < bd) { bd = d; target = { kind: it.kind, ref: it }; }
      }
      for (const [k, d] of this.doors) {
        const dd = dist2(d.node.position.x, d.node.position.z, p.x, p.z);
        if (dd < bd) { bd = dd; target = { kind: 'door', ref: d }; }
      }
    }
    if (!target) return;
    if (target.kind === 'door' || (target.type === 'door')) {
      const d = target.ref || this.doors.get(target.key); if (!d) return;
      if (d.locked) {
        window.SoundsEngine?.play('door_locked_' + rndi(1, 4), { type: 'effects', volume: 0.8 });
        if (this.stats.keys > 0) { d.locked = false; this.stats.keys--;
          window.SoundsEngine?.play('door_unlock_' + rndi(1, 3), { type: 'effects', volume: 0.9 });
          d.closed = false; d.target = 1; this.stats.doors++; }
      } else {
        d.closed = !d.closed; d.target = d.closed ? 0 : 1;
        window.SoundsEngine?.play(d.closed ? 'door_close_' + rndi(1, 2) : 'door_open_1', { type: 'effects', volume: 0.8 });
        if (!d.closed) this.stats.doors++;
      }
    } else if (target.kind === 'wardrobe' || target.kind === 'chest') {
      const it = target.ref || target;
      it.open = it.open > 0.5 ? 0 : 1; it.target = it.open;
      window.SoundsEngine?.play(it.open ? 'door_open_1' : 'door_close_1', { type: 'effects', volume: 0.7 });
      if (it.open && !it.looted) { it.looted = true;
        for (let i = 0; i < (it.coins || 2); i++) this.coins.push(new Coin(this.B, this.scene, it.x + rnd(-0.3, 0.3), it.z + rnd(-0.3, 0.3), p.floor, this.mats)); }
    } else if (target.kind === 'gramophone' || target.kind === 'radio') {
      const it = target.ref || target;
      it.playing = !it.playing;
      if (it.playing) it.src = window.SoundsEngine?.play(it.kind === 'gramophone' ? 'gramophone' : 'radio_' + rndi(1, 5), { type: 'effects', loop: true, volume: 0.6 });
      else if (it.src) { window.SoundsEngine?.stop(it.src); it.src = null; }
    } else if (target.kind === 'tv') {
      const it = target.ref || target;
      if (!it.video) {
        try {
          const vt = new this.B.VideoTexture('tvv', window.GameAssets?.lmtv || './Текстуры/Игра/LMtv.mp4', this.scene, this.B.Engine.TEXTUREMODE_WRAP, { autoPlay: true, loop: true, muted: true });
          it.screen.material = new this.B.StandardMaterial('tvm', this.scene);
          it.screen.material.emissiveTexture = vt; it.screen.material.diffuseColor = new this.B.Color3(0, 0, 0);
          it.video = vt;
        } catch (e) {}
      }
    }
  },

  // ==================== ПОКАЗ ОСОБНЯКА ====================
  updateShowcase(dt) {
    this.showcaseT += dt;
    const T = C.SHOWCASE, cam = this.camera;
    const set = (x, z, y, ry, rx) => { cam.position.set(x, y, z); cam.rotation.set(rx, ry, 0); };
    if (this.showcaseT < T[1]) set(7, 3, 2.2, 0.6, 0.1);
    else if (this.showcaseT < T[2]) set(20, 4, 2.2, -0.8, 0.1);
    else if (this.showcaseT < T[3]) set(2.5, 20, 3.5, 1.2, 0.25);
    else if (this.showcaseT < T[4]) set(2.5, 8, 4.5, 0.4, 0.5);
    else if (this.showcaseT < T[5]) { set(this.player.x, this.player.z, 1.6, this.player.yaw, 0);
      if (!this._ctrlOn) { this._ctrlOn = true; $('wm-controls')?.classList.add('on'); this.startAmbient(); } }
    else { this.state = 'play'; this.stats.time = 0;
      const r = this.roomAt(this.player.x, this.player.z, 1);
      this.showRoomName(r ? r.name : 'ЗАЛ'); this.lastRoom = r ? r.id : ''; }
  },
  startAmbient() {
    this.noiseSrc = window.SoundsEngine?.play('noise', { type: 'effects', loop: true, volume: 0.35 });
    const hall = MAP.floors[1].rooms[0];
    this.atm.loop('wind_hall_' + rndi(1, 4), { x: hall.x + 2, z: hall.z + 23, floor: 1 }, 0.5);
  },

  // ==================== ОСНОВНОЙ ЦИКЛ ====================
  loop() {
    const now = performance.now(); let dt = (now - this.lastT) / 1000; this.lastT = now;
    dt = Math.min(dt, 0.05);
    try {
      if (this.state === 'showcase') this.updateShowcase(dt);
      else if (this.state === 'play') this.updatePlay(dt);
      else if (this.state === 'dead' || this.state === 'won') this.updateEnd(dt);
      this.syncCamera();
      if (this.gb) this.gb.render(this.stats);
      this.updateRoomName(dt);
    } catch (e) { L('loop-err', 'ошибка цикла', ['loop()'], e, 'error'); }
    // render делает движок через runRenderLoop — НЕ вызываем engine.render() вручную
  },
  syncCamera() {
    const p = this.player, B = this.B;
    const yBase = (p.floor - 1) * 4;
    if (this.state === 'dead' && this.deathPhase >= 1) {
      // камера лежит на полу
      this.camera.position.set(p.x, yBase + 0.35, p.z);
      this.camera.rotation.set(Math.PI / 2, p.yaw, 0);
    } else {
      this.camera.position.set(p.x, yBase + 1.6 + Math.sin(p.bob) * 0.03, p.z);
      this.camera.rotation.set(p.pitch, p.yaw, 0);
    }
    this.flash.position.copyFrom(this.camera.position);
    this.flash.direction.set(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
    this.flash.intensity = p.flashlightOn ? 1.5 : 0;
  },
  updatePlay(dt) {
    this.stats.time += dt;
    this.movePlayer(dt);
    this.player.health.update(dt);
    // двери анимация
    for (const [, d] of this.doors) {
      d.angle = lerp(d.angle, d.target, dt * 5);
      const horiz = Math.abs(d.node.position.x - (MAP.floors[d.room[0]]?.rooms.find(r => r.id === d.room)?.x || 0)) < 0.01 ? false : true;
      d.mesh.rotation.y = d.angle * 1.6;
    }
    // монеты
    for (const c of this.coins) {
      c.update(dt, this);
      if (!c.collected && c.floor === this.player.floor && dist2(c.x, c.z, this.player.x, this.player.z) < 0.9) {
        c.collected = true; c.mesh.setEnabled(false); this.stats.coins++;
        window.SoundsEngine?.play('money', { type: 'effects', volume: 0.8 });
      }
    }
    // БУ
    for (const b of this.boos) b.update(dt, this.player, this);
    // всасывание: тяга = шаг назад + взгляд вверх
    const k = this._keys;
    const pulling = (k.KeyS || k.ArrowDown || (this._jv && this._jv.y > 0.5)) && this.player.pitch > 0.25;
    this.suckPull = lerp(this.suckPull, pulling ? clamp(this.player.pitch / 1.2, 0, 1) : 0, dt * 6);
    if (this.stuckEl) this.stuckEl.style.display = this.suckPull > 0.01 ? 'block' : 'none';
    if (this.stuckFill) this.stuckFill.style.width = (this.suckPull * 100) + '%';
    // Воланд
    if (!this.volandSpawned && this.stats.time > C.VOLAND_DELAY) {
      this.volandSpawned = true; this.voland.spawned = true;
      this.voland.floor = this.player.floor === 3 ? 1 : 3; this.voland.pickTarget(this);
      window.SoundsEngine?.play('start_theme', { type: 'effects', volume: 0.9 });
    }
    this.voland.update(dt, this.player, this);
    // окружение
    this.timers.lightning -= dt;
    if (this.timers.lightning <= 0) { this.timers.lightning = rnd(...C.LIGHTNING); this.lightning(); }
    this.timers.scary -= dt;
    if (this.timers.scary <= 0) { this.timers.scary = rnd(...C.SCARY);
      if (Math.random() < C.SCARY_STREAM) { this.applyFear(2); this.showStreamer(); }
      else this.atm.playAt('scary_' + rndi(2, 11), { x: this.player.x + rnd(-8, 8), z: this.player.z + rnd(-8, 8), floor: this.player.floor }, { volume: 0.7 }); }
    // смена комнаты
    const r = this.roomAt(this.player.x, this.player.z, this.player.floor);
    if (r && r.id !== this.lastRoom) {
      this.lastRoom = r.id; this.showRoomName(r.name);
      for (const b of this.boos) if (b.floor === this.player.floor && b.room !== r.id && (b.state === 'chase' || b.state === 'suck')) { b.state = 'idle'; this.stopDanger(); }
      if (r.windows && r.windows.length) { const w = this.windows.find(ww => ww.floor === this.player.floor && (ww.x === r.x || ww.z === r.z || ww.x === r.x + r.w || ww.z === r.z + r.d)); if (w) this.atm.loop('wind_' + rndi(1, 4), { x: w.x, z: w.z, floor: w.floor }, 0.45); }
    }
    this.atm.tick();
    // победа
    if (this.stats.boos >= C.BOO_TOTAL && this.stats.keys >= C.KEY_TOTAL) this.win();
    // смерть
    if (this.player.health.hp <= 0 && this.player.alive) this.die();
    // индикатор взаимодействия
    if (this.useEl) {
      const fwd = new this.B.Vector3(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw));
      const ray = new this.B.Ray(new this.B.Vector3(this.player.x, 1.4, this.player.z), fwd, 2.4);
      const hit = this.scene.pickWithRay(ray, m => m.isPickable && m.metadata);
      this.useEl.style.opacity = hit && hit.hit ? '1' : '0';
    }
    // стамина
    if (this.stamFill) this.stamFill.style.width = this.player.health.stamina + '%';
    // сердце
    const hp = clamp(this.player.health.hp / C.HP_MAX, 0, 1);
    const beat = 1 + Math.max(0, Math.sin(this.player.health.beatPhase * Math.PI * 2)) * 0.12 * (this.player.health.pulse / 100);
    if (this.heartFill) this.heartFill.style.transform = `scale(${(hp * beat).toFixed(3)})`;
    if (this.hpEl) this.hpEl.textContent = Math.round(this.player.health.hp) + ' HP';
  },
  onDamage(amount) {
    if (this.dmgEl) { this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,.8)';
      setTimeout(() => { if (this.dmgEl) this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)'; }, 400); }
    window.SoundsEngine?.play('damage', { type: 'effects', volume: 0.9 });
  },
  applyFear(level) { this.player.health.applyFear(level); },
  showStreamer() {
    const el = $('wm-streamer'); if (!el) return;
    el.style.display = 'flex'; el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => { el.style.display = 'none'; }, 400); }, 2600);
  },
  lightning() {
    // трассировка света из окон
    for (const w of this.windows) if (w.floor === this.player.floor) {
      if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.9, 0.95, 1);
    }
    if (this.hemi) this.hemi.intensity = 1.3;
    setTimeout(() => {
      for (const w of this.windows) if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.04, 0.05, 0.09);
      if (this.hemi) this.hemi.intensity = 0.12;
    }, 180);
    const near = this.roomAt(this.player.x, this.player.z, this.player.floor);
    const vol = near && near.windows && near.windows.length ? 1 : 0.5;
    this.atm.playAt('storm_' + rndi(1, 9), { x: this.player.x, z: this.player.z - 6, floor: this.player.floor }, { volume: vol });
  },
  startDanger() { if (this.dangerSrc) return; this.dangerSrc = window.SoundsEngine?.play('danger', { type: 'music', loop: true, volume: 0.7 }); },
  stopDanger() { if (this.dangerSrc) { try { window.SoundsEngine?.stop(this.dangerSrc); } catch (e) {} this.dangerSrc = null; } },
  booCaptured(b) {
    this.stats.boos++; this.stopDanger();
    if (b.mesh) b.mesh.setEnabled(false);
    window.SoundsEngine?.play('message', { type: 'effects', volume: 0.8 });
    if (Math.random() < 0.5) { // ключ от выхода
      const m = this.B.MeshBuilder.CreateBox('key', { width: 0.3, height: 0.05, depth: 0.1 }, this.scene);
      m.material = this.mats.gold; m.position.set(b.x, (b.floor - 1) * 4 + 0.1, b.z); m.isPickable = true; m.metadata = { type: 'key' };
      this.keyMesh = this.keyMesh || []; this.keyMesh.push(m);
      window.SoundsEngine?.play('key_appear', { type: 'effects', volume: 0.7 });
    }
  },

  // ==================== СМЕРТЬ ====================
  die() {
    if (this.state === 'dead') return;
    this.player.alive = false; this.state = 'dead'; this.deathT = 0; this.deathPhase = 0;
    this.stopDanger();
    // интерфейс и элементы управления исчезают
    const ctrl = $('wm-controls'); if (ctrl) ctrl.classList.remove('on');
    const hud = $('wm-hud'); if (hud) hud.style.opacity = '0';
    // effects -70%, музыка проигрыша 100%
    try {
      window.SoundsEngine?.setMasterVolume('effects', (window.SoundsEngine.volumes.effects || 1) * 0.3);
      window.SoundsEngine?.setMasterVolume('music', 1.0);
    } catch (e) {}
    window.SoundsEngine?.play('lose_theme', { type: 'music', volume: 1.0 });
    // падение тела/камеры
    setTimeout(() => {
      this.deathPhase = 1;
      const lose = $('wm-lose'); if (lose) { lose.style.display = 'flex'; lose.style.opacity = '1'; }
      // серо-чёрно-белый одновременно 1.5с
      if (this.container) this.container.style.transition = 'filter 1.5s ease';
      if (this.container) this.container.style.filter = 'grayscale(1) brightness(0.55)';
    }, C.DEATH.fall * 1000);
  },
  updateEnd(dt) {
    this.deathT += dt;
    if (this.state === 'dead') {
      if (this.deathT > C.DEATH.fadeStart && this._fadeT === undefined) {
        this._fadeT = 1; const f = $('wm-fade'); if (f) f.style.opacity = '1';
      }
      if (this.deathT > C.DEATH.fadeStart + C.DEATH.fadeDur && !this._resShown) {
        this._resShown = true; this.showResults(false);
      }
    } else if (this.state === 'won') {
      if (this.deathT > C.WIN.fadeStart && this._fadeT === undefined) {
        this._fadeT = 1; const f = $('wm-fade'); if (f) f.style.opacity = '1';
      }
      if (this.deathT > C.WIN.fadeStart + C.WIN.fadeDur && !this._resShown) {
        this._resShown = true; this.showResults(true);
      }
    }
  },
  win() {
    if (this.state === 'won') return;
    this.state = 'won'; this.deathT = 0; this.stats.bossDefeated = true;
    const ctrl = $('wm-controls'); if (ctrl) ctrl.classList.remove('on');
    window.SoundsEngine?.play('win_theme', { type: 'music', volume: 1.0 });
  },
  showResults(won) {
    const el = $('wm-results'); if (!el) return;
    el.style.display = 'flex';
    const h = el.querySelector('h2'); if (h) { h.textContent = won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'; h.style.color = won ? '#5BE584' : '#c81f2e'; }
    const rs = el.querySelectorAll('.rs');
    const t = Math.floor(this.stats.time);
    rs[0].textContent = 'Двери открыты: ' + this.stats.doors + '/' + C.DOORS_TOTAL;
    rs[1].textContent = 'Монеты собраны: ' + this.stats.coins;
    rs[2].textContent = 'БУ поймано: ' + this.stats.boos + '/' + C.BOO_TOTAL;
    rs[3].textContent = 'Время: ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    rs[4].textContent = 'Босс побеждён: ' + (this.stats.bossDefeated ? 'Да' : 'Нет');
    window.SoundsEngine?.play(won ? 'win_results' : 'lose_results', { type: 'music', volume: 0.7 });
  },

  // ==================== ОСТАНОВКА ====================
  stop() {
    this.running = false;
    try { this.engine && this.engine.stopRenderLoop(); } catch (e) {}
    this.stopDanger();
    if (this.noiseSrc) { try { window.SoundsEngine?.stop(this.noiseSrc); } catch (e) {} this.noiseSrc = null; }
    if (this.atm) this.atm.stopAllLoops();
    for (const [ev, fn] of this._listeners) { try { document.removeEventListener(ev, fn); } catch (e) {} }
    this._listeners = [];
    try { this.scene && this.scene.dispose(); } catch (e) {}
    try { this.engine && this.engine.dispose(); } catch (e) {}
    if (this.container) this.container.innerHTML = '';
    if (this.container) this.container.style.filter = '';
    this.doors.clear(); this.coins = []; this.boos = [];
    L('stop', 'игра остановлена', ['Game1.stop()']);
  }
};
window.Game1 = Game1;
export default Game1;
