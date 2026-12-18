// ============================================================================
// Блоки/game1.js — КЛАССИЧЕСКИЙ РЕЖИМ (полная пересборка по ТЗ).
// Babylon.js + Web Audio (Realitic Atmosphere) + процедурный фолбэк.
// Зависимости (глобалы index.html): BABYLON, window.SoundsEngine,
// window.GameAssets, window.Settings, window.WLogs (опц.).
// Экспорт: Game1.start(payload) / Game1.stop().
// ============================================================================

// ---------- helpers ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(rnd(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const $ = id => document.getElementById(id);
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('game1', a, m, c, e); } catch (x) {} };

// ============================ КОНСТАНТЫ (тайминги ТЗ) ============================
const C = {
  HP_MAX: 100, REGEN: 0.5, REGEN_DELAY: 10, FEAR_LIGHT_CAP: 80, FEAR_HEAVY_CAP: 50,
  PULSE: { normal: 65, light: 120, heavy: 150 },
  SPEED: { normal: 1, fearBoost: 1.25, fearDecay: 0.03, fearMin: 0.8, run: 1.5 },
  INVULN: 1.5, WALK: 3.4, RUN: 5.1,
  STUCK_T: 5, STUCK_FADE: 5, STAMINA_RUN: 22, STAMINA_REC: 16,
  ATT: { wall: 0.15, door: 0.25, floor: 0.05 },           // % подавления по ТЗ
  LPF: { wall: 2400, door: 1600, floor: 4600 },
  BOO_HP: [50, 250], BOO_CHASE_ESC: [30, 60], BOO_BREAK: [5, 10], BOO_VOICE: [5, 15],
  BOO_STUN: 3, SUCK_RANGE: 3.2, SUCK_CONE: 0.62, SUCK_RATE: 12, SUCK_IDLE: [5, 10],
  VOLAND_DELAY: 60, VOLAND_SEE: 16, VOLAND_HIT: 25, VOLAND_FLANK: 0.2, VOLAND_AMBUSH: 0.2,
  SCARY: [30, 45], SCARY_STREAM: 0.4, LIGHTNING: [40, 60],
  INTRO: { room1: 0, room2: 2.2, hall1: 4.5, hall2: 6.5, fp: 8.7, unlock: 11 },
  ROOM_NAME: { appear: 0.75, hold: 1.5, fade: 1.5 },
  DEATH: { fall: 0.7, music: 0.8, goodnight: 0.8, gray: 1.5, fadeStart: 6.8, fadeDur: 1.5 },
  WIN: { music: 0, fadeStart: 3.0, fadeDur: 1.5 },
  DOORS_TOTAL: 15, BOO_TOTAL: 10, COIN_TOTAL: 25,
  ECHO_MS: 120, ECHO_GAIN: 0.32
};

// ============================ URL ЗВУКОВ (фолбэк-загрузка) ============================
const SND_URL = {
  lose_theme: './Звуки/Игра/Проигрыш.mp3', lose_results: './Звуки/Игра/Проигрыш результаты.opus',
  win_theme: './Звуки/Игра/Победа.opus', win_results: './Звуки/Игра/Победа результаты.opus',
  danger: './Звуки/Игра/Опасность.mp3', suck_loop: './Звуки/Игра/Всасывание.mp3',
  chase: './Звуки/Воланд/Погоня.opus', start_theme: './Звуки/Игра/Начало.opus',
  mansion_show: './Звуки/Игра/Показ особняка.mp3', noise: './Звуки/Игра эффекты/Шум.mp3',
  wind_1: './Звуки/Игра эффекты/Ветер1.wav', wind_2: './Звуки/Игра эффекты/Ветер2.wav',
  wind_3: './Звуки/Игра эффекты/Ветер3.wav', wind_4: './Звуки/Игра эффекты/Ветер4.wav',
  wind_hall_1: './Звуки/Игра эффекты/Ветер холл1.wav', wind_hall_2: './Звуки/Игра эффекты/Ветер холл2.wav',
  wind_hall_3: './Звуки/Игра эффекты/Ветер холл3.wav', wind_hall_4: './Звуки/Игра эффекты/Ветер холл4.wav',
  step_wood_1: './Звуки/Игра эффекты/Шаг дерево1.wav', step_wood_2: './Звуки/Игра эффекты/Шаг дерево2.wav',
  step_carpet_1: './Звуки/Игра эффекты/Шаг ковер1.wav', step_carpet_2: './Звуки/Игра эффекты/Шаг ковер2.wav',
  step_floor_1: './Звуки/Игра эффекты/Шаг пол1.wav', step_floor_2: './Звуки/Игра эффекты/Шаг пол2.wav',
  step_floor_3: './Звуки/Игра эффекты/Шаг пол3.wav',
  door_open_1: './Звуки/Игра эффекты/Дверь открылась1.wav', door_close_1: './Звуки/Игра эффекты/Дверь закрылась1.wav',
  door_close_2: './Звуки/Игра эффекты/Дверь закрылась2.wav',
  door_locked_1: './Звуки/Игра эффекты/Дверь заперта1.wav', door_locked_2: './Звуки/Игра эффекты/Дверь заперта2.wav',
  door_locked_3: './Звуки/Игра эффекты/Дверь заперта3.wav', door_locked_4: './Звуки/Игра эффекты/Дверь заперта4.wav',
  door_unlock_1: './Звуки/Игра эффекты/Разблокировка двери1.wav', door_unlock_2: './Звуки/Игра эффекты/Разблокировка двери2.wav',
  door_unlock_3: './Звуки/Игра эффекты/Разблокировка двери3.wav', lock_open: './Звуки/Игра эффекты/Открытие замка.wav',
  puzzle_solved: './Звуки/Игра эффекты/Секрет разгадан.mp3', key_show: './Звуки/Игра эффекты/Достает ключ от выхода.wav',
  keys_take: './Звуки/Игра эффекты/Достаёт ключи.wav', key_take_1: './Звуки/Игра эффекты/Подобрали ключ.wav',
  key_take_2: './Звуки/Игра эффекты/Подобрали ключ2.mp3',
  key_exit_take_1: './Звуки/Игра эффекты/Подобрали ключ от выхода1.wav', key_exit_take_2: './Звуки/Игра эффекты/Подобрали ключ от выхода2.mp3',
  coin: './Звуки/Игра эффекты/Монета.wav', money: './Звуки/Эффекты/Деньги.wav',
  flashlight_on: './Звуки/Игра эффекты/Фонарик вкл.wav', flashlight_off: './Звуки/Игра эффекты/Фонарик выкл.wav',
  heart_jump: './Звуки/Игра эффекты/Сердце подпрыгивает.wav', heart_1: './Звуки/Игра эффекты/Сердце1.wav',
  heart_2: './Звуки/Игра эффекты/Сердце2.wav', heal: './Звуки/Игра эффекты/Восстановление здоровья.wav',
  boo_suck: './Звуки/БУ/БУ всасывание.wav', boo_vanish: './Звуки/БУ/БУ исчез.wav',
  boo_1: './Звуки/БУ/БУ1.wav', boo_2: './Звуки/БУ/БУ2.wav', boo_3: './Звуки/БУ/БУ3.wav', boo_4: './Звуки/БУ/БУ4.wav',
  boo_5: './Звуки/БУ/БУ5.wav', boo_6: './Звуки/БУ/БУ6.wav', boo_7: './Звуки/БУ/БУ7.wav',
  voland_hit_1: './Звуки/Воланд/Воланд урон1.wav', voland_hit_2: './Звуки/Воланд/Воланд урон2.wav',
  break_1: './Звуки/Игра эффекты/Что-то разбилось1.wav', crash: './Звуки/Игра эффекты/Что-то рухнуло.wav',
  fall: './Звуки/Игра эффекты/Что-то упало.wav',
  storm_1: './Звуки/Игра эффекты/Гроза1.mp3', storm_2: './Звуки/Игра эффекты/Гроза2.mp3', storm_3: './Звуки/Игра эффекты/Гроза3.mp3',
  storm_4: './Звуки/Игра эффекты/Гроза4.mp3', storm_5: './Звуки/Игра эффекты/Гроза5.mp3', storm_6: './Звуки/Игра эффекты/Гроза6.mp3',
  storm_7: './Звуки/Игра эффекты/Гроза7.mp3', storm_8: './Звуки/Игра эффекты/Гроза8.mp3', storm_9: './Звуки/Игра эффекты/Гроза9.mp3',
  scary_1: './Звуки/Страшные звуки/1.mp3', scary_2: './Звуки/Страшные звуки/2.mp3', scary_3: './Звуки/Страшные звуки/3.mp3',
  scary_4: './Звуки/Страшные звуки/4.mp3', scary_5: './Звуки/Страшные звуки/5.mp3', scary_6: './Звуки/Страшные звуки/6.mp3',
  scary_7: './Звуки/Страшные звуки/7.mp3', scary_8: './Звуки/Страшные звуки/8.mp3', scary_9: './Звуки/Страшные звуки/9.mp3',
  scary_10: './Звуки/Страшные звуки/10.mp3', scary_11: './Звуки/Страшные звуки/11.mp3',
  king_banish: './Звуки/Король БУ/Король БУ прогоняет.mp3', king_not_all: './Звуки/Король БУ/Не все БУ собраны.mp3',
  gameboy_message: './Звуки/GameBoy Horror/Сообщение.opus', message: './Звуки/Эффекты/Сообщение.wav',
  floor_sink_1: './Звуки/Игра эффекты/Пол просел1.wav', floor_sink_2: './Звуки/Игра эффекты/Пол просел2.wav',
  throw: './Звуки/Игра эффекты/Кидает.wav'
  // heart_appear (./Звуки/Игра эффекты/Появление сердца.wav) НЕ запрошен: 404 в репо → в fail-кэш, спам исчез.
};

// ============================ КАРТА ОСОБНЯКА ============================
// f — этаж (1/2). rect: x0 z0 x1 z1. door: {x,z,side,axis,w,k,cabinet,exit,arch}
const MAP = {
  H: 4, // высота этажа
  rooms: [
    { id: 'hall1', f: 1, name: 'Главный холл', x0: -6, z0: -5, x1: 6, z1: 5, type: 'floor', win: [{ axis: 'z', at: -5, u: -2 }, { axis: 'z', at: -5, u: 2 }] },
    { id: 'bed1', f: 1, name: 'Гостевая спальня', x0: -14, z0: -5, x1: -6, z1: 1, type: 'carpet', win: [{ axis: 'x', at: -14, u: -2 }], door: { x: -6, z: -2, axis: 'x', k: 'k1' } },
    { id: 'dine1', f: 1, name: 'Столовая', x0: -14, z0: 1, x1: -6, z1: 5, type: 'floor', win: [{ axis: 'x', at: -14, u: 3 }], door: { x: -6, z: 3, axis: 'x', k: 'k2' } },
    { id: 'study', f: 1, name: 'Кабинет', x0: -6, z0: -11, x1: -1, z1: -5, type: 'carpet', win: [{ axis: 'z', at: -11, u: -3.5 }], door: { x: -3.5, z: -5, axis: 'z', k: 'k3' } },
    { id: 'wc1', f: 1, name: 'Туалет', x0: 2, z0: -8, x1: 6, z1: -5, type: 'stone', door: { x: 4, z: -5, axis: 'z', k: null } },
    { id: 'stairs1', f: 1, name: 'Лестница', x0: 6, z0: -2, x1: 10, z1: 2, type: 'wood', arch: { x: 6, z: 0, axis: 'x' }, up: { at: [8, 0], to: 'stairs2' } },
    { id: 'hall2', f: 2, name: 'Верхний холл', x0: -6, z0: -5, x1: 6, z1: 5, type: 'floor', win: [{ axis: 'z', at: -5, u: 0 }] },
    { id: 'bed2', f: 2, name: 'Покои хозяйки', x0: -14, z0: -5, x1: -6, z1: 1, type: 'carpet', win: [{ axis: 'x', at: -14, u: -2 }], door: { x: -6, z: -2, axis: 'x', k: 'k4' } },
    { id: 'dine2', f: 2, name: 'Библиотека', x0: -14, z0: 1, x1: -6, z1: 5, type: 'floor', win: [{ axis: 'x', at: -14, u: 3 }], door: { x: -6, z: 3, axis: 'x', k: null } },
    { id: 'lib2', f: 2, name: 'Комната с часами', x0: -6, z0: -11, x1: -1, z1: -5, type: 'carpet', win: [{ axis: 'z', at: -11, u: -3.5 }], door: { x: -3.5, z: -5, axis: 'z', k: null } },
    { id: 'balc', f: 2, name: 'Балкон', x0: 6, z0: 1, x1: 10, z1: 5, type: 'wood', win: [{ axis: 'x', at: 10, u: 3, view: true }], arch: { x: 6, z: 3, axis: 'x' },
      door: { x: 10, z: 3, axis: 'x', k: 'kExit', exit: true } },
    { id: 'stairs2', f: 2, name: 'Лестница (2-й)', x0: 6, z0: -2, x1: 10, z1: 2, type: 'wood', arch: { x: 6, z: 0, axis: 'x' }, down: { at: [8, 0], to: 'stairs1' } }
  ],
  cabinets: [ // скрытые дверцы (входят в счёт 15)
    { id: 'cabA', f: 1, x: -13.8, z: 0, axis: 'x', k: 'k5', puzzle: false },
    { id: 'cabB', f: 1, x: -3.5, z: -10.8, axis: 'z', k: null, puzzle: true },
    { id: 'cabC', f: 2, x: -13.8, z: -4, axis: 'x', k: null, puzzle: false }
  ],
  coins: [], // генерируются в buildWorld
  keys: [
    { id: 'k1', f: 1, x: -10, z: -2 }, { id: 'k2', f: 1, x: -10, z: 3 },
    { id: 'k3', f: 1, x: -3.5, z: -8 }, { id: 'k4', f: 2, x: -10, z: -2 },
    { id: 'kExit', f: 2, x: -3.5, z: -8, fromCabinet: 'cabB' }
  ],
  start: { x: 0, z: 0, f: 1 }
};
const DOORS_TOTAL = MAP.rooms.filter(r => r.door).length + MAP.cabinets.length + 1; // 15

// ==================== ЗВУК: Sfx (позиционный, окклюзия) ====================
const Sfx = {
  dec: new Map(), fail: new Set(), want: null,
  E: () => window.SoundsEngine,
  buf(id) { return this.E()?.loadedBuffers?.[id] || this.dec.get(id) || null; },
  async load(id) {
    if (this.buf(id) || this.fail.has(id)) return this.buf(id);
    const url = SND_URL[id]; const e = this.E();
    if (!url || !e?.ctx) { this.fail.add(id); return null; }
    try {
      const r = await fetch(url, { cache: 'force-cache' });
      if (!r.ok) { this.fail.add(id); return null; } // 404 → кэш фейла, спама больше нет
      const b = await (await r.blob()).arrayBuffer();
      const d = await e.ctx.decodeAudioData(b);
      this.dec.set(id, d); return d;
    } catch (x) { this.fail.add(id); return null; }
  },
  // pos = {x,y,z,f}; returns handle {src,g,f}
  play(id, o = {}) {
    const e = this.E(); if (!e || !e.ctx) return null;
    const b = this.buf(id); if (!b) { this.load(id).then(d => { if (d && o.reread !== false) this.play(id, Object.assign({}, o, { reread: false })); }); return null; }
    let vol = o.vol ?? 1, lp = 20000;
    if (o.pos && Game1.cam) {
      const d = Math.hypot(o.pos.x - Game1.cam.x, o.pos.z - Game1.cam.z) + (o.pos.f !== Game1.cam.f ? 6 : 0);
      vol *= clamp(1 - d / 20, 0.1, 1);
      const oc = Game1.occlude(o.pos); // {wall,door,floor}
      if (oc.floor) { vol *= (1 - C.ATT.floor); lp = Math.min(lp, C.LPF.floor); }
      if (oc.wall) { vol *= (1 - C.ATT.wall); lp = Math.min(lp, C.LPF.wall); }
      if (oc.door) { vol *= (1 - C.ATT.door); lp = Math.min(lp, C.LPF.door); }
    }
    const ctx = e.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = !!o.loop;
    if (o.rate) src.playbackRate.value = o.rate;
    const g = ctx.createGain(); const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass'; fl.frequency.value = lp;
    const fin = o.fadeIn ?? 0.03;
    g.gain.setValueAtTime(Math.max(0.0001, (o.from ?? 0.0001) * vol), t);
    if (fin > 0.005) g.gain.linearRampToValueAtTime(vol, t + fin);
    src.connect(g); g.connect(fl); fl.connect(o.bus === 'music' ? e.masterMusic : e.masterEffects);
    try { src.start(); } catch (x) { return null; }
    return { src, g, id };
  },
  stop(h, f = 0.25) {
    if (!h) return; const e = this.E(); if (!e?.ctx) return;
    try {
      const t = e.ctx.currentTime;
      h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(Math.max(0.0001, h.g.gain.value), t);
      h.g.gain.linearRampToValueAtTime(0.0001, t + f);
      h.src.stop(t + f + 0.02);
    } catch (x) {}
  },
  heart(loud) { // процедурный «туп-туп»
    const e = this.E(); if (!e?.ctx) return; const t = e.ctx.currentTime;
    const beat = (at, amp) => {
      const o = e.ctx.createOscillator(), g = e.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(62, at); o.frequency.exponentialRampToValueAtTime(38, at + 0.12);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.01); g.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
      o.connect(g); g.connect(e.masterEffects); o.start(at); o.stop(at + 0.2);
    };
    const a = loud ? 0.5 : 0.18; beat(t, a); beat(t + 0.16, a * 0.7);
  },
  step(kind) {
    const ids = { wood: ['step_wood_1', 'step_wood_2'], carpet: ['step_carpet_1', 'step_carpet_2'],
      floor: ['step_floor_1', 'step_floor_2', 'step_floor_3'], stone: ['step_floor_1', 'step_floor_3'] }[kind] || ['step_wood_1', 'step_wood_2'];
    this._si = (this._si || 0) + 1;
    const id = ids[this._si % ids.length];
    const h = this.play(id, { pos: Game1.cam, vol: 0.55 });
    if (!h) { // процедурный фолбэк
      const e = this.E(); if (!e?.ctx) return; const t = e.ctx.currentTime;
      const o = e.ctx.createOscillator(), g = e.ctx.createGain();
      o.type = 'triangle'; o.frequency.value = kind === 'carpet' ? 140 : 220;
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(g); g.connect(e.masterEffects); o.start(t); o.stop(t + 0.08);
    }
  }
};

// ==================== МУЗЫКА: один трек на шине, приоритет ТЗ ====================
// suck_loop(3) > danger(2) = chase(2) > show/start(1)
const Mu = {
  h: null, id: null, prio: 0, want: null,
  play(id, prio, vol = 1) {
    if (this.id === id && this.h) return true;
    if (prio < this.prio && this.id) return false; // не перекрываем более важный
    if (this.id && this.id !== id) { const old = this.h, g = old.g, e = Sfx.E(); try { const t = e.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.linearRampToValueAtTime(0.0001, t + 0.3); old.src.stop(t + 0.35); } catch (x) {} }
    const h = Sfx.play(id, { loop: true, vol, bus: 'music', fadeIn: 0.5 });
    if (!h) { this.want = id; Sfx.load(id).then(d => { if (d && !this.id && Game1.state !== 'dead' && Game1.state !== 'won') this.play(this.want, prio, vol); }); return false; }
    this.h = h; this.id = id; this.prio = prio; return true;
  },
  stop(f = 0.35) { if (!this.h) return; const e = Sfx.E(); try { const t = e.ctx.currentTime; this.h.g.gain.linearRampToValueAtTime(0.0001, t + f); this.h.src.stop(t + f + 0.02); } catch (x) {} this.h = null; this.id = null; this.prio = 0; }
};

// ==================== ИГРОК ====================
class HealthSystem {
  constructor(diff) {
    this.hp = C.HP_MAX; this.cap = C.HP_MAX;
    this.pulse = C.PULSE.normal; this.target = C.PULSE.normal;
    this.fear = 0; this.fearTimer = 0; this.regenAcc = 0; this.beatPhase = 0; this.invuln = 0;
    this.speedMul = 1; this.speedTimer = 0; this.stamina = 100; this.running = false;
    this.heartGain = 0;
  }
  update(dt) {
    this.pulse = lerp(this.pulse, this.target, dt * 1.6);
    if (this.fear > 0) {
      this.fearTimer -= dt; this.speedTimer += dt;
      this.speedMul = Math.max(C.SPEED.fearMin, C.SPEED.fearBoost - C.SPEED.fearDecay * this.speedTimer);
      if (this.fearTimer <= 0) { this.fear = 0; this.target = C.PULSE.normal; this.cap = C.HP_MAX; this.regenAcc = -C.REGEN_DELAY; }
    } else {
      this.speedMul = lerp(this.speedMul, C.SPEED.normal, dt * 2.5);
      this.regenAcc += dt;
      if (this.pulse < 80 && this.regenAcc >= 2 && this.hp < this.cap) { // +1 HP каждые 2 с при пульсе<80
        this.regenAcc = 0; this.hp = Math.min(this.cap, this.hp + 1); Sfx.play('heal', { vol: 0.25 });
      }
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running && this.hp > 0) this.stamina = Math.max(0, this.stamina - C.STAMINA_RUN * dt);
    else this.stamina = Math.min(100, this.stamina + C.STAMINA_REC * dt);
    if (this.stamina <= 0) this.running = false;
    // звук сердца: <=80 тишина; >80 громкость растёт с пульсом, плавно гаснет при снижении
    const wantGain = clamp((this.pulse - 80) / 60, 0, 1);
    this.heartGain = lerp(this.heartGain, wantGain, dt * 1.4);
    this.beatPhase += dt * this.pulse / 60;
    if (this.beatPhase >= 1) { this.beatPhase -= 1; if (this.heartGain > 0.05) Sfx.heart(this.pulse > 100); }
  }
  damage(a) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - a); this.invuln = C.INVULN; return true; }
  scare(level) {
    this.fear = level; this.fearTimer = 10;
    this.target = level === 2 ? C.PULSE.heavy : C.PULSE.light;
    this.cap = level === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP;
    this.hp = Math.min(this.hp, this.cap);
    this.speedMul = C.SPEED.fearBoost; this.speedTimer = 0;
    Sfx.play('heart_jump', { vol: 0.9 });
  }
  speed() { return this.speedMul * (this.running && this.stamina > 0 ? C.SPEED.run : 1); }
}

// ==================== GAME1 ====================
export const Game1 = {
  state: 'off', engine: null, scene: null, cam: null, meshCam: null,
  player: null, boos: [], voland: null, doors: [], coins: [], keys: [],
  stats: { doors: 0, coins: 0, boos: 0, time: 0, bossDefeated: false, escaped: false },
  amb: {}, mu: Mu, _started: false, _listeners: [], _timers: [], _raf: 0,
  profile: {}, _keysHeld: {}, _jv: { x: 0, y: 0 }, cam3d: null, _flashPrev: true,
  _streamerT: 0, _lightT: 20, _scaryT: 0, _volandT: 0, _introT: 0, _distAcc: 0,
  _stuck: 0, _stuckFade: 0, _shake: 0, _roomShown: '', _gbOpen: false,

  // ---------- запуск ----------
  async start(payload = {}) {
    if (this._started) return; this._started = true;
    L('start', 'запуск классического режима', ['Game1.start()']);
    this.profile = Object.assign({ difficulty: 'normal', controls: 'auto', quality: 'high', shake: 0.6, subtitles: true, hints: true }, payload);
    try {
      this._initEngine();
      this._buildWorld();
      this._buildHUD();
      this._bindInput();
      this.player = { x: MAP.start.x, z: MAP.start.z, f: MAP.start.f, yaw: 0, pitch: 0, alive: true,
        health: new HealthSystem(), flashlightOn: true, vacuumOn: false, bob: 0, stepAcc: 0,
        stuck: 0, stuckFade: 0, distAcc: 0, inv: {} };
      this.state = 'intro'; this._introT = 0;
      Mu.play('mansion_show', 1, 1);
      this.engine.runRenderLoop(() => this._tick());
      window.addEventListener('resize', this._onResize = () => { try { this.engine.resize(); } catch (x) {} });
      document.addEventListener('visibilitychange', this._onVis = () => {
        const e = Sfx.E(); if (!e?.ctx) return;
        if (document.hidden) { try { e.ctx.suspend(); } catch (x) {} if (this.state === 'play') this._pause(true); }
        else { try { e.ctx.resume(); } catch (x) {} }
      });
    } catch (err) {
      L('start-fail', 'ошибка запуска', ['Game1.start()'], err, 'error');
      this.stop();
      try { const mo = await import('./menu.js'); mo?.Menu?.start('title'); } catch (x) {}
    }
  },
  stop() {
    this._started = false;
    try { this._raf && cancelAnimationFrame(this._raf); } catch (x) {}
    Mu.stop(0.2);
    Object.values(this.amb).forEach(h => Sfx.stop(h, 0.2)); this.amb = {};
    this._listeners.forEach(([n, f, t]) => { try { (t || document).removeEventListener(n, f); } catch (x) {} }); this._listeners = [];
    this._timers.forEach(t => clearTimeout(t)); this._timers = [];
    try { document.removeEventListener('visibilitychange', this._onVis); window.removeEventListener('resize', this._onResize); } catch (x) {}
    try { window.SoundsEngine?.stopAll(); } catch (x) {}
    try { this.engine?.stopRenderLoop(this._tick); this.scene?.dispose(); this.engine?.dispose(); } catch (x) {}
    if (this.container) { try { this.container.innerHTML = ''; } catch (x) {} }
    const hud = $('wm-hud'); if (hud) hud.remove();
    this.engine = null; this.scene = null; this.cam = null; this.state = 'off';
  },

  // ---------- Babylon ----------
  _initEngine() {
    this.container = $('game-container');
    const cv = document.createElement('canvas'); cv.id = 'wm-cv';
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;outline:none';
    this.container.appendChild(cv);
    const q = { low: 1.6, mid: 1.2, high: 0.9 }[this.profile.quality] || 1.1;
    this.engine = new BABYLON.Engine(cv, true, { stencil: true }, false);
    this.engine.setHardwareScalingLevel(q);
    this.scene = new BABYLON.Scene(this.engine);
    this.scene.clearColor = new BABYLON.Color4(0.01, 0.008, 0.02, 1);
    this.scene.fogMode = BABYLON.Scene.FOGMODE_EXP2; this.scene.fogDensity = 0.030;
    this.scene.fogColor = new BABYLON.Color3(0.05, 0.03, 0.07);
    this.meshCam = new BABYLON.FreeCamera('c', new BABYLON.Vector3(0, 1.7, 0), this.scene);
    this.meshCam.inputs.clear();
    try { new BABYLON.GlowLayer('gl', this.scene); } catch (x) {}
    const hemi = new BABYLON.HemisphericLight('h', new BABYLON.Vector3(0, 1, 0), this.scene);
    hemi.intensity = 0.72; hemi.diffuse = new BABYLON.Color3(0.95, 0.88, 0.8); hemi.groundColor = new BABYLON.Color3(0.25, 0.2, 0.3);
    this.flash = new BABYLON.SpotLight('fl', new BABYLON.Vector3(0, 1.7, 0), new BABYLON.Vector3(0, 0, 1), Math.PI / 3.4, 8, this.scene);
    this.flash.intensity = 1.3; this.flash.diffuse = new BABYLON.Color3(1, 0.96, 0.85);
    const lamp = new BABYLON.PointLight('l', new BABYLON.Vector3(0, 3.4, 0), this.scene); lamp.intensity = 0.55;
    this.lightningLight = new BABYLON.PointLight('lg', new BABYLON.Vector3(0, 3.6, -4), this.scene); this.lightningLight.intensity = 0;
    this.lightningLight.diffuse = new BABYLON.Color3(0.85, 0.9, 1);
  },
  _mat(name, hex, emissive) {
    const m = new BABYLON.StandardMaterial(name, this.scene);
    m.diffuseColor = BABYLON.Color3.FromHexString(hex);
    m.specularColor = new BABYLON.Color3(0.06, 0.06, 0.08);
    if (emissive) { m.emissiveColor = BABYLON.Color3.FromHexString(emissive); }
    return m;
  },
  _box(name, w, h, d, x, y, z, mat, rotY) {
    const b = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
    b.position.set(x, y, z); if (rotY) b.rotation.y = rotY; b.material = mat; return b;
  },

  // ---------- мир ----------
  _buildWorld() {
    const matWall = this._mat('mw', '#2e2438'), matWall2 = this._mat('mw2', '#332a40');
    const matFloor = { floor: this._mat('mf1', '#241a2c'), carpet: this._mat('mf2', '#4a1f2c'), wood: this._mat('mf3', '#3a2a1c'), stone: this._mat('mf4', '#2c2c32') };
    const matCeil = this._mat('mc', '#171220');
    const matDoor = this._mat('md', '#4a2f1c');
    this.wallSegs = []; // {x0,z0,x1,z1,f,doorId}
    this.doorMesh = new Map();
    for (const r of MAP.rooms) {
      const y0 = (r.f - 1) * C.H;
      const fl = this._box('fl' + r.id, r.x1 - r.x0, 0.12, r.z1 - r.z0, (r.x0 + r.x1) / 2, y0 + 0.06, (r.z0 + r.z1) / 2, matFloor[r.type] || matFloor.floor);
      fl.receiveShadows = true;
      this._box('cl' + r.id, r.x1 - r.x0, 0.12, r.z1 - r.z0, (r.x0 + r.x1) / 2, y0 + C.H - 0.06, (r.z0 + r.z1) / 2, matCeil);
      // стены: для каждой стороны вставляем сегменты со «щеками» у дверных/арочных проёмов
      const sides = [[r.x0, r.z0, r.x1, r.z0, 'z'], [r.x0, r.z1, r.x1, r.z1, 'z'], [r.x0, r.z0, r.x0, r.z1, 'x'], [r.x1, r.z0, r.x1, r.z1, 'x']];
      const open = [];
      if (r.door) open.push({ axis: r.door.axis, u: r.door.axis === 'x' ? r.door.z : r.door.x, w: 1.2, id: 'door:' + r.id });
      if (r.arch) open.push({ axis: r.arch.axis, u: r.arch.axis === 'x' ? r.arch.z : r.arch.x, w: 1.4, arch: true });
      const cab = MAP.cabinets.filter(c => c.f === r.f);
      for (const s of sides) {
        const [ax, az, bx, bz, axis] = s;
        const along = axis === 'z' ? ax : az; // координата стены (x или z const)
        const fixed = axis === 'z' ? az : ax;
        const a0 = Math.min(ax, bx) === Math.min(az, bz) ? Math.min(ax, bx) : Math.min(az, bz);
        const a1 = Math.max(axis === 'z' ? [ax, bx] : [az, bz]);
        const a0m = Math.min(axis === 'z' ? [ax, bx] : [az, bz]);
        const gaps = open.filter(o => o.axis === axis && o.fixed === along || (o.axis === axis && Math.abs(along - (o.axis === 'x' ? r.door?.x : r.door?.z)) < 0.01) || o.axis === axis && (along === r.x0 || along === r.x1 || along === r.z0 || along === r.z1)).filter(o => o.axis === axis);
        const cuts = gaps.map(g => g.u).filter(u => u >= a0m - 0.01 && u <= a1 + 0.01);
        cuts.sort((a, b) => a - b);
        let cur = a0m;
        const addSeg = (s0, s1, gapless) => {
          if (s1 - s0 < 0.05) return;
          const len = s1 - s0, cx = (s0 + s1) / 2;
          const isWall = true;
          this._box('w', axis === 'z' ? len : 0.3, C.H, axis === 'z' ? 0.3 : len, axis === 'z' ? cx : along, y0 + C.H / 2, axis === 'z' ? along : cx, matWall);
          this.wallSegs.push(axis === 'z'
            ? { x0: s0, x1: s1, z: along, f: r.f }
            : { x: along, z0: s0, z1: s1, f: r.f });
        };
        for (const u of cuts) {
          const g = gaps.find(gg => gg.u === u); const w = g.w || 1.2;
          addSeg(cur, u - w / 2); cur = u + w / 2;
        }
        addSeg(cur, a1);
        if (gapless !== false) {} // no-op
      }
      // окна
      this.windows = this.windows || [];
      (r.win || []).forEach(w => {
        const x = w.axis === 'z' ? w.u : (w.at), z = w.axis === 'z' ? w.at : w.u;
        const p = this._box('wn', w.axis === 'z' ? 1.6 : 0.1, 1.5, w.axis === 'z' ? 0.1 : 1.6, x, y0 + 2.1, z, this._mat('wm', '#1a2233', '#3a5580'));
        p.isPickable = false; this.windows.push({ x, z, f: r.f, mesh: p });
      });
    }
    // двери
    for (const r of MAP.rooms) if (r.door) this._addDoor('door:' + r.id, r.name, r.door, r.f, matDoor);
    for (const c of MAP.cabinets) this._addDoor('cab:' + c.id, 'Шкаф', { x: c.x, z: c.z, axis: c.axis }, c.f, matDoor, c);
    // монеты (25)
    const coinMat = this._mat('coin', '#d9a441', '#8a6a1a');
    let ci = 0;
    for (const r of MAP.rooms) {
      const n = Math.round(C.COIN_TOTAL * ((r.x1 - r.x0) * (r.z1 - r.z0) / 90));
      for (let i = 0; i < n && ci < C.COIN_TOTAL; i++) {
        const x = rnd(r.x0 + 0.7, r.x1 - 0.7), z = rnd(r.z0 + 0.7, r.z1 - 0.7);
        const m = BABYLON.MeshBuilder.CreateCylinder('c' + ci, { diameter: 0.34, height: 0.05 }, this.scene);
        m.position.set(x, (r.f - 1) * C.H + 0.4, z); m.material = coinMat; m.rotation.x = Math.PI / 2;
        this.coins.push({ x, z, f: r.f, mesh: m, got: false }); ci++;
      }
    }
    while (ci < C.COIN_TOTAL) { const r = pick(MAP.rooms); const x = rnd(r.x0 + 0.8, r.x1 - 0.8), z = rnd(r.z0 + 0.8, r.z1 - 0.8);
      const m = BABYLON.MeshBuilder.CreateCylinder('c' + ci, { diameter: 0.34, height: 0.05 }, this.scene);
      m.position.set(x, (r.f - 1) * C.H + 0.4, z); m.material = coinMat; m.rotation.x = Math.PI / 2;
      this.coins.push({ x, z, f: r.f, mesh: m, got: false }); ci++; }
    // ключи
    this.keys = MAP.keys.map(k => {
      const m = BABYLON.MeshBuilder.CreateBox('k', { width: 0.1, height: 0.1, depth: 0.3 }, this.scene);
      m.material = this._mat('km', '#f4d488', '#9a7a20');
      m.position.set(k.x, (k.f - 1) * C.H + 0.9, k.z); m.isVisible = !k.fromCabinet; m.setEnabled(!k.fromCabinet);
      return Object.assign({}, k, { mesh: m, got: false });
    });
    // БУ: по одному на комнату
    const booMat = this._mat('boo', '#e8e4f0', '#5a5470');
    const hostRooms = MAP.rooms.filter(r => r.id !== 'stairs1' && r.id !== 'stairs2' && !r.door?.exit);
    for (let i = 0; i < C.BOO_TOTAL; i++) {
      const r = hostRooms[i % hostRooms.length];
      const x = rnd(r.x0 + 1.2, r.x1 - 1.2), z = rnd(r.z0 + 1.2, r.z1 - 1.2);
      const body = BABYLON.MeshBuilder.CreateSphere('b' + i, { diameter: 0.9, segments: 10 }, this.scene);
      body.material = booMat;
      const e1 = this._box('be' + i, 0.16, 0.16, 0.05, -0.16, 0.08, 0.44, this._mat('bek', '#0a0a12'));
      const e2 = this._box('be2' + i, 0.16, 0.16, 0.05, 0.16, 0.08, 0.44, this._mat('bek', '#0a0a12'));
      e1.parent = body; e2.parent = body;
      this.boos.push({ x, z, f: r.f, room: r.id, mesh: body, hp: rndI(...C.BOO_HP), maxhp: null,
        state: 'idle', stun: 0, chase: false, voice: rnd(...C.BOO_VOICE), esc: rnd(...C.BOO_CHASE_ESC),
        chaseT: 0, latch: false, idleT: 0, hpMax: null, frozen: false, caught: false });
      const b = this.boos[this.boos.length - 1]; b.hpMax = b.hp;
    }
    // Воланд
    const vp = window.GameAssets?.voland_portrait;
    const vm = new BABYLON.StandardMaterial('vmat', this.scene);
    vm.diffuseTexture = vp ? new BABYLON.Texture(vp, this.scene) : null;
    vm.emissiveColor = new BABYLON.Color3(0.25, 0.05, 0.05); vm.backFaceCulling = false;
    const vmesh = BABYLON.MeshBuilder.CreatePlane('voland', { width: 1.6, height: 2.6 }, this.scene);
    vmesh.material = vm; vmesh.billboardMode = BABYLON.Mesh.BILLBOARDMODE_Y; vmesh.setEnabled(false);
    this.voland = { x: 0, z: 0, f: 2, mesh: vmesh, active: false, chase: false, lastSee: null, flank: null, ambush: null, speed: this.profile.difficulty === 'nightmare' ? 3.9 : this.profile.difficulty === 'easy' ? 2.5 : 3.2 };
  },
  _addDoor(id, label, d, f, mat, cab) {
    const horiz = d.axis === 'z';
    const pivotX = d.x - (horiz ? 0.55 : 0), pivotZ = d.z - (horiz ? 0 : 0.55);
    const m = this._box('dr' + id, horiz ? 1.1 : 0.14, 2.5, horiz ? 0.14 : 1.1, horiz ? d.x : d.x, (f - 1) * C.H + 1.25, horiz ? d.z : d.z, mat);
    m.setPivotPoint(new BABYLON.Vector3(horiz ? -0.55 : 0, 0, horiz ? 0 : -0.55));
    m.position.x = horiz ? d.x : d.x; m.position.z = horiz ? d.z : d.z;
    const door = { id, label, x: d.x, z: d.z, axis: d.axis, f, k: d.k || (cab && cab.k) || null,
      exit: !!d.exit, cabinet: !!cab, puzzle: cab ? cab.puzzle : false,
      mesh: m, open: false, locked: !!(d.k || (cab && cab.k)), t: 0 };
    this.doors.push(door); this.doorMesh.set(id, door);
    // блокирующий сегмент когда закрыта
    this.wallSegs.push(door.axis === 'z'
      ? { x0: d.x - 0.6, x1: d.x + 0.6, z: d.z, f, door }
      : { x: d.x, z0: d.z - 0.6, z1: d.z + 0.6, f, door });
  },
  // окклюзия: луч camera→pos через какие стены/двери/этажи
  occlude(pos) {
    const r = { wall: false, door: false, floor: false };
    if (!this.cam || !pos) return r;
    const a = this.cam, b = pos;
    if (a.f !== b.f) r.floor = true;
    for (const s of this.wallSegs) {
      if (s.door && (!s.door || (this.doorMesh.get(s.door.id)?.open))) continue;
      const f = s.f === a.f ? s.f : s.f === b.f ? s.f : -1;
      const segF = s.f;
      if (!(segF === a.f || segF === b.f)) continue;
      // 2D cross (x,z)
      const sx0 = s.x0 ?? s.x, sz0 = s.z0 ?? s.z, sx1 = s.x1 ?? s.x, sz1 = s.z1 ?? s.z;
      if (this._cross(a.x, a.z, b.x, b.z, sx0, sz0, sx1, sz1)) { if (s.door) r.door = true; else r.wall = true; }
    }
    return r;
  },
  _cross(ax, az, bx, bz, cx, cz, dx, dz) {
    const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (!d) return false;
    const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d;
    const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
    return t > 0.01 && t < 0.99 && u > -0.01 && u < 1.01;
  },
  roomAt(x, z, f) { return MAP.rooms.find(r => r.f === f && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || null; },
  canStand(x, z, f) {
    const r = this.roomAt(x, z, f); if (!r) return false;
    for (const s of this.wallSegs) {
      if (s.f !== f) continue;
      const seg = s.x !== undefined ? { a: [s.x, s.z0], b: [s.x, s.z1] } : { a: [s.x0, s.z], b: [s.x1, s.z] };
      const d = this._distSeg(x, z, seg.a, seg.b);
      if (d < 0.34) {
        if (s.door && this.doorMesh.get(s.door.id)?.open) {
          const dn = Math.hypot(x - s.door.x, z - s.door.z); if (dn > 0.75) return false;
        } else if (s.door && s.door.locked) return false;
        else if (s.door) continue; else return false;
      }
    }
    return true;
  },
  _distSeg(px, pz, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    let t = l2 ? ((px - a[0]) * dx + (pz - a[1]) * dz) / l2 : 0; t = clamp(t, 0, 1);
    return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
  },

  // ---------- HUD ----------
  _buildHUD() {
    const st = document.createElement('style');
    st.textContent = `
      #wm-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;transition:opacity .5s}
      #wm-room{position:absolute;top:10px;left:14px;font-size:18px;color:#fff;opacity:0;transition:opacity .3s;text-shadow:0 2px 8px #000}
      #wm-pause{position:absolute;top:8px;left:50%;transform:translateX(-50%);pointer-events:auto;width:42px;height:34px;border-radius:10px;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.4);color:#f4d488;font-size:15px;display:flex;align-items:center;justify-content:center;cursor:pointer}
      #wm-health{position:absolute;left:14px;top:10px;width:86px;height:86px;pointer-events:none}
      #wm-hbg{position:absolute;inset:0;background:url('${window.GameAssets?.health_bg||''}') center/contain no-repeat;opacity:.9}
      #wm-hfl{position:absolute;inset:0;background:url('${window.GameAssets?.health||''}') center/contain no-repeat;transform-origin:center;transition:none}
      #wm-hp{position:absolute;left:16px;top:100px;color:#fff;font-size:12px;text-shadow:0 1px 3px #000}
      #wm-cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#fff;border-radius:50%;box-shadow:0 0 4px #000}
      #wm-stuck{position:absolute;left:50%;top:56%;transform:translateX(-50%);width:220px;height:12px;background:rgba(0,0,0,.6);border:2px solid #f55;border-radius:8px;display:none}
      #wm-stuck-fill{height:100%;width:0;background:linear-gradient(90deg,#f55,#fa0)}
      #wm-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s}
      #wm-controls.on{opacity:1}
      .wb{position:absolute;pointer-events:auto;width:64px;height:64px;border-radius:50%;background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:26px;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none}
      .wb.held{background:rgba(150,40,40,.8);border-color:#f55}
      #wm-joy{position:absolute;left:20px;bottom:110px;width:124px;height:124px;border-radius:50%;background:rgba(30,20,25,.4);border:2px solid #644;pointer-events:auto}
      #wm-jn{position:absolute;left:50%;top:50%;width:54px;height:54px;border-radius:50%;background:rgba(160,60,60,.7);transform:translate(-50%,-50%)}
      #wm-streamer{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:60}
      #wm-streamer img{width:100vw;height:auto}
      #wm-lose{position:absolute;inset:0;display:none;z-index:70;background:#000 url('${window.GameAssets?.good_night||''}') center/100% auto no-repeat;opacity:0;transition:opacity .6s}
      #wm-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:72}
      #wm-dmg{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px rgba(200,0,0,0);transition:box-shadow .3s}
      #wm-vign{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 140px rgba(0,0,0,.75)}
      #wm-tip{position:absolute;left:50%;top:64%;transform:translateX(-50%);color:#f4d488;font-size:13px;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .5s;pointer-events:none;text-align:center}
      #wm-pause-ov{position:absolute;inset:0;z-index:80;display:none;align-items:center;justify-content:center;background:rgba(4,3,7,.88);pointer-events:auto;flex-direction:column;gap:14px;color:#fff}
      #wm-pause-ov button{padding:12px 30px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font:inherit;font-size:15px;cursor:pointer}
      #wm-gb{position:absolute;right:14px;top:96px;width:220px;height:260px;background:#0a0a0a;border:6px solid #14141c;border-radius:14px;display:none;z-index:55;pointer-events:none;box-shadow:0 0 0 3px #5BE584 inset}
      #wm-gb canvas{width:100%;height:60%;display:block;background:#000;border-bottom:2px solid #233}
      #wm-gb .gbtxt{color:#5BE584;font-size:11px;padding:6px 8px;line-height:1.5;text-shadow:0 0 4px rgba(91,229,132,.7)}
      #wm-results{position:absolute;inset:0;background:rgba(5,4,7,.97);display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;z-index:90;color:#fff;pointer-events:auto}
      #wm-results h2{font-size:38px;letter-spacing:3px}
      #wm-results .rs{font-size:16px;color:#ccc}
      #wm-results button{margin-top:12px;padding:12px 34px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font:inherit;font-size:15px;cursor:pointer}`;
    document.head.appendChild(st);
    const hud = document.createElement('div'); hud.id = 'wm-hud';
    hud.innerHTML = `
      <div id="wm-room"></div>
      <div id="wm-pause">❚❚</div>
      <div id="wm-health"><div id="wm-hbg"></div><div id="wm-hfl"></div></div>
      <div id="wm-hp">100</div>
      <div id="wm-cross"></div>
      <div id="wm-stuck"><div id="wm-stuck-fill"></div></div>
      <div id="wm-vign"></div><div id="wm-dmg"></div><div id="wm-tip"></div>
      <div id="wm-controls">
        <div id="wm-joy"><div id="wm-jn"></div></div>
        <div class="wb" id="wb-fl" style="right:20px;bottom:116px">🔦</div>
        <div class="wb" id="wb-vc" style="right:96px;bottom:146px">🌀</div>
        <div class="wb" id="wb-rn" style="right:20px;bottom:192px">🏃</div>
        <div class="wb" id="wb-us" style="right:96px;bottom:60px">✋</div>
        <div class="wb" id="wb-gb" style="left:20px;bottom:24px;width:52px;height:52px;font-size:22px">📟</div>
      </div>
      <div id="wm-gb"><canvas id="wm-gbc" width="200" height="140"></canvas><div class="gbtxt" id="wm-gbtxt"></div></div>
      <div id="wm-streamer"><img src="${window.GameAssets?.voland_portrait||''}" onerror="this.style.display='none'"></div>
      <div id="wm-lose"></div><div id="wm-fade"></div>
      <div id="wm-pause-ov"><h2 style="letter-spacing:4px">ПАУЗА</h2><button id="wm-cv">Продолжить</button><button id="wm-mn">В меню</button></div>
      <div id="wm-results"><h2></h2><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><button id="wm-res">В меню</button></div>`;
    this.container.appendChild(hud); this.hud = hud;
    this.hfl = hud.querySelector('#wm-hfl'); this.hpEl = hud.querySelector('#wm-hp');
    this.roomEl = hud.querySelector('#wm-room'); this.stuckEl = hud.querySelector('#wm-stuck');
    this.stuckFill = hud.querySelector('#wm-stuck-fill'); this.dmgEl = hud.querySelector('#wm-dmg');
    this.tipEl = hud.querySelector('#wm-tip'); this.fadeEl = hud.querySelector('#wm-fade');
    this.loseEl = hud.querySelector('#wm-lose'); this.streamEl = hud.querySelector('#wm-streamer');
    hud.querySelector('#wm-pause').onclick = () => this._pause();
    hud.querySelector('#wm-cv').onclick = () => this._pause(false);
    hud.querySelector('#wm-mn').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
    hud.querySelector('#wm-res').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
  },

  // ---------- ввод ----------
  _bindInput() {
    const kh = this._keysHeld;
    const kd = e => { if (this.state !== 'play') return; kh[e.code] = true;
      if (e.code === 'KeyF') this.toggleFlash(); if (e.code === 'KeyV') this.toggleVac();
      if (e.code === 'KeyE' || e.code === 'Space') this.interact();
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.player.health.running = true; $('wb-rn')?.classList.add('held'); } };
    const ku = e => { kh[e.code] = false; if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.player.health.running = false; $('wb-rn')?.classList.remove('held'); } };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    this._listeners.push(['keydown', kd], ['keyup', ku]);
    // обзор мышью: pointer-lock И drag
    let drag = false, dx = 0, dy = 0;
    const mm = e => { if (this.state !== 'play') return;
      if (document.pointerLockElement === this.engine.getRenderingCanvas()) { this.player.yaw -= e.movementX * 0.0022; this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022, -1.45, 1.45); }
      else if (drag) { this.player.yaw -= (e.clientX - dx) * 0.004; this.player.pitch = clamp(this.player.pitch - (e.clientY - dy) * 0.004, -1.45, 1.45); dx = e.clientX; dy = e.clientY; } };
    const md = e => { if (this.state !== 'play') return; Sfx.E()?.ctx?.resume?.();
      if (e.button === 2) { this.toggleVac(); return; }
      drag = true; dx = e.clientX; dy = e.clientY;
      const cv = this.engine.getRenderingCanvas();
      if (!document.pointerLockElement) try { cv.requestPointerLock(); } catch (x) {} };
    const mu = () => { drag = false; };
    document.addEventListener('mousemove', mm); document.addEventListener('mousedown', md); document.addEventListener('mouseup', mu);
    this._listeners.push(['mousemove', mm], ['mousedown', md], ['mouseup', mu], ['contextmenu', e => e.preventDefault()]);
    // тач: joy + свайп обзора
    const joy = $('wm-joy'), knob = $('wm-jn'); let jid = null;
    joy?.addEventListener('touchstart', e => { jid = e.changedTouches[0].identifier; }, { passive: true });
    joy?.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) {
      const r = joy.getBoundingClientRect();
      this._jv.x = clamp((t.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1);
      this._jv.y = clamp((t.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1);
      knob.style.transform = `translate(calc(-50% + ${this._jv.x * 32}px), calc(-50% + ${this._jv.y * 32}px))`; } }, { passive: true });
    joy?.addEventListener('touchend', () => { jid = null; this._jv.x = this._jv.y = 0; knob.style.transform = 'translate(-50%,-50%)'; });
    let cid = null, cx = 0, cy = 0;
    const cv = this.engine.getRenderingCanvas();
    cv.addEventListener('touchstart', e => { Sfx.E()?.ctx?.resume?.(); if (cid === null) { const t = e.changedTouches[0]; cid = t.identifier; cx = t.clientX; cy = t.clientY; } }, { passive: true });
    cv.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === cid && this.state === 'play') {
      this.player.yaw -= (t.clientX - cx) * 0.005; this.player.pitch = clamp(this.player.pitch - (t.clientY - cy) * 0.005, -1.45, 1.45); cx = t.clientX; cy = t.clientY; } }, { passive: true });
    cv.addEventListener('touchend', () => { cid = null; });
    const bind = (id, fn) => { const el = $(id); if (!el) return;
      el.addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false }); el.addEventListener('click', fn); };
    bind('wb-fl', () => this.toggleFlash()); bind('wb-vc', () => this.toggleVac());
    bind('wb-us', () => this.interact()); bind('wb-gb', () => this.toggleGB());
    const rn = $('wb-rn');
    if (rn) { const on = e => { e?.preventDefault(); this.player.health.running = true; rn.classList.add('held'); };
      const off = () => { this.player.health.running = false; rn.classList.remove('held'); };
      rn.addEventListener('touchstart', on, { passive: false }); rn.addEventListener('touchend', off); rn.addEventListener('touchcancel', off);
      rn.addEventListener('mousedown', on); rn.addEventListener('mouseup', off); }
  },
  toggleFlash() {
    if (this.state !== 'play') return;
    const p = this.player;
    p.flashlightOn = !p.flashlightOn;
    Sfx.play(p.flashlightOn ? 'flashlight_on' : 'flashlight_off', { vol: 0.7 });
    if (p.flashlightOn) { // выкл→вкл = заморозка Бу в конусе
      for (const b of this.boos) if (!b.caught && b.f === p.f && b.room === this._roomAtB()) {
        const d = Math.hypot(b.x - p.x, b.z - p.z); const ang = this._angleTo(b);
        if (d < 10 && Math.abs(ang) < 0.5) { b.stun = C.BOO_STUN; b.chase = false; if (Mu.id === 'danger') this._syncDanger(); }
      }
    }
  },
  toggleVac() { if (this.state !== 'play') return; const p = this.player; p.vacuumOn = !p.vacuumOn;
    if (p.vacuumOn) { this._vacHum = Sfx.play('suck_loop', { loop: true, vol: 0.001, bus: 'effects', fadeIn: 0.2 }); if (!this._vacHum) this._vacHum = null; }
    else { Sfx.stop(this._vacHum, 0.2); this._vacHum = null; this._releaseLatch(); }
    Sfx.play('message', { vol: 0.3 }); },
  toggleGB() { if (this.state !== 'play') return; this._gbOpen = !this._gbOpen;
    $('wm-gb').style.display = this._gbOpen ? 'block' : 'none';
    if (this._gbOpen) { Sfx.play('gameboy_message', { vol: 0.6 }); this._gbRefresh(); } },
  _gbRefresh() {
    const cv = $('wm-gbc'); if (!cv) return; const c = cv.getContext('2d');
    c.fillStyle = '#020204'; c.fillRect(0, 0, 200, 140);
    c.strokeStyle = 'rgba(91,229,132,.35)'; c.beginPath(); c.arc(100, 70, 58, 0, 7); c.stroke();
    this._gbSweep = (this._gbSweep || 0) + 0.06;
    const sw = this._gbSweep; c.strokeStyle = 'rgba(91,229,132,.15)';
    c.beginPath(); c.moveTo(100, 70); c.lineTo(100 + Math.cos(sw) * 58, 70 + Math.sin(sw) * 58); c.stroke();
    c.fillStyle = '#f4d488'; c.fillRect(98, 68, 4, 4);
    const p = this.player;
    for (const b of this.boos) if (!b.caught && b.f === p.f) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < 12) { c.fillStyle = '#5BE584'; c.fillRect(100 + (b.x - p.x) / 12 * 56 - 2, 70 + (b.z - p.z) / 12 * 56 - 2, 4, 4); } }
    if (this.voland.active && this.voland.f === p.f && Math.hypot(this.voland.x - p.x, this.voland.z - p.z) < 12) { c.fillStyle = '#ff4a52'; c.fillRect(100 + (this.voland.x - p.x) / 12 * 56 - 2, 70 + (this.voland.z - p.z) / 12 * 56 - 2, 5, 5); }
    $('wm-gbtxt').innerHTML = `Двери ${this.stats.doors}/${DOORS_TOTAL}<br>БУ ${this.stats.boos}/${C.BOO_TOTAL} · Монеты ${this.stats.coins}<br>Ключи: ${Object.keys(p.inv).length} · HP ${Math.round(p.health.hp)}`;
  },

  // ---------- действия ----------
  interact() {
    if (this.state !== 'play') return;
    const p = this.player;
    // ближайшая дверь/шкаф перед лицом
    let best = null, bd = 2.4;
    for (const d of this.doors) { if (d.f !== p.f) continue; const dd = Math.hypot(d.x - p.x, d.z - p.z);
      if (dd < bd && Math.abs(this._angleTo(d)) < 0.7) { best = d; bd = dd; } }
    if (best) { this._useDoor(best); return; }
    // ключ рядом
    for (const k of this.keys) { if (k.got || !k.mesh.isEnabled()) continue;
      if (k.f === p.f && Math.hypot(k.x - p.x, k.z - p.z) < 1.2) {
        k.got = true; p.inv[k.id] = true; k.mesh.setEnabled(false);
        Sfx.play(k.id === 'kExit' ? 'key_show' : 'keys_take', { vol: 0.8 });
        Sfx.play(k.id === 'kExit' ? 'key_exit_take_1' : 'key_take_1', { vol: 0.7 });
        this._toast(k.id === 'kExit' ? 'Ключ от выхода найден' : 'Ключ подобран'); return;
      } }
  },
  _useDoor(d) {
    if (d.exit && !d.open) { if (d.locked && !this.player.inv.kExit) { Sfx.play('door_locked_1', { vol: 0.8 }); this._toast('Нужен ключ от выхода'); return; }
      d.open = true; Sfx.play('door_unlock_1', { vol: 0.9 }); Sfx.play('door_open_1', { vol: 0.9 }); this.stats.doors++; this._d(d, -Math.PI / 2); this.win(); return; }
    if (d.locked) {
      if (d.puzzle) { d.locked = false; Sfx.play('puzzle_solved', { vol: 0.9 });
        const ck = this.keys.find(k => k.fromCabinet === undefined && k.id === 'kExit') || this.keys.find(k => k.id === 'kExit');
        if (ck) { ck.mesh.setEnabled(true); Sfx.play('key_appear', { vol: 0.8 }); }
        this._toast('Секрет разгадан — в шкафу что-то блеснуло'); }
      if (d.k && this.player.inv[d.k]) { d.locked = false; if (d.cabinet) this.keys.forEach(k => { if (k.id === d.k) { } }); Sfx.play('lock_open', { vol: 0.8 }); Sfx.play(pick(['door_unlock_1', 'door_unlock_2', 'door_unlock_3']), { vol: 0.9 }); if (d.cabinet && d.k) { this.keys.forEach(k => { if (k.id === d.k && !k.got) { k.got = true; this.player.inv[k.id] = true; k.mesh.setEnabled(false); Sfx.play('keys_take', { vol: 0.8 }); } }); } this.stats.doors++; this._toast(d.cabinet ? 'Шкаф открыт' : 'Замок открыт'); return; }
      Sfx.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { vol: 0.8 });
      this._toast(d.k === 'kExit' ? 'Заперто. Нужен ключ от выхода' : 'Заперто — нужен ключ'); return;
    }
    d.open = !d.open; d.t = 0; this._d(d, d.open ? -Math.PI / 2 : 0);
    Sfx.play(d.open ? 'door_open_1' : pick(['door_close_1', 'door_close_2']), { vol: 0.8 });
    if (d.open && !d._counted) { d._counted = true; this.stats.doors++; }
  },
  _d(d, ang) { if (d.mesh) { try { d.mesh.rotation.y = d.axis === 'x' ? ang : 0; if (d.axis === 'x') d.mesh.rotation.y = ang; else d.mesh.rotation.x = 0; } catch (x) {} } },

  // ---------- цикл ----------
  _tick() {
    if (!this.scene || this.state === 'off' || this.state === 'paused') { return; }
    const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
    try {
      if (this.state === 'intro') this._intro(dt);
      else if (this.state === 'play') this._update(dt);
      else if (this.state === 'dead') this._death(dt);
      else if (this.state === 'won') this._win(dt);
      this._syncCamera(dt);
      this.scene.render();
    } catch (e) { L('tick-err', 'ошибка кадра', ['_tick()'], e, 'warn'); }
  },
  _intro(dt) {
    this._introT += dt; const t = this._introT, p = this.player;
    const r1 = MAP.rooms.find(r => r.id === 'bed1'), r2 = MAP.rooms.find(r => r.id === 'dine1'),
      h1 = MAP.rooms.find(r => r.id === 'hall1');
    const keys = [
      [C.INTRO.room1, r1, -4, -2, -6, 0],
      [C.INTRO.room2, r2, -10, 3, 1.2, 0],
      [C.INTRO.hall1, h1, -5, -4, 3.2, 0.8],
      [C.INTRO.hall2, h1, 5, 4, -2.5, -2.5],
      [C.INTRO.fp, h1, MAP.start.x, MAP.start.z, 0, 0]
    ];
    let seg = 0; while (seg < keys.length - 1 && t >= keys[seg + 1][0]) seg++;
    const a = keys[seg], b = keys[Math.min(seg + 1, keys.length - 1)];
    const k = b[0] === a[0] ? 1 : clamp((t - a[0]) / Math.max(0.4, b[0] - a[0] - 0.6), 0, 1);
    const ease = k * k * (3 - 2 * k);
    const y = ((a[1].f - 1) * C.H) + 1.9;
    this.cam = { x: lerp(a[2], b[2], ease), y, z: lerp(a[3], b[3], ease), f: a[1].f,
      pitch: lerp(a[4], b[4], ease), yaw: lerp(a[5], b[5], ease) };
    if (t < 0.6) this._showRoomName(r1.name); else if (t >= 2.3 && t < 2.5) this._showRoomName(r2.name);
    else if (t >= 4.6 && t < 4.8) this._showRoomName(h1.name);
    if (t >= C.INTRO.unlock) { // конец интро: 1-е лицо, включаем управление
      this.state = 'play'; p.x = MAP.start.x; p.z = MAP.start.z; p.f = 1; p.yaw = 0; p.pitch = 0;
      $('wm-controls').classList.add('on');
      Mu.stop(0.6); Mu.play('start_theme', 1, 0.9);
      this._volandT = C.VOLAND_DELAY; this._scaryT = C.SCARY[1]; this._ambUpdate();
      this._toast(this.profile.hints ? 'Особняк проснулся… Найди ключи и уходи через балкон' : '');
    }
  },
  _showRoomName(txt) { const el = this.roomEl; if (!el || this._roomShown === txt) return; this._roomShown = txt;
    el.textContent = txt; el.style.transition = `opacity ${C.ROOM_NAME.appear}s`; el.style.opacity = '1';
    this._timers.push(setTimeout(() => { el.style.transition = `opacity ${C.ROOM_NAME.fade}s`; el.style.opacity = '0'; },
      (C.ROOM_NAME.appear + C.ROOM_NAME.hold) * 1000));
  },
  _update(dt) {
    const p = this.player, H = p.health;
    H.update(dt); this.stats.time += dt;
    // движение + коллизии + затыкание
    let f = 0, s = 0; const k = this._keysHeld, j = this._jv;
    if (k.KeyW || k.ArrowUp) f += 1; if (k.KeyS || k.ArrowDown) f -= 1;
    if (k.KeyD || k.ArrowRight) s += 1; if (k.KeyA || k.ArrowLeft) s -= 1;
    if (Math.abs(j.y) > 0.12) f -= j.y; if (Math.abs(j.x) > 0.12) s += j.x;
    const want = Math.hypot(f, s);
    const sp = C.WALK * H.speed() * dt;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let vx = 0, vz = 0;
    if (want > 0.05) { let nx = fx * f + rx * s, nz = fz * f + rz * s; const l = Math.hypot(nx, nz); vx = nx / l * sp * clamp(want, 0, 1); vz = nz / l * sp * clamp(want, 0, 1); }
    const px0 = p.x, pz0 = p.z;
    if (this.canStand(p.x + vx, p.z, p.f)) p.x += vx;
    if (this.canStand(p.x, p.z + vz, p.f)) p.z += vz;
    const moved = Math.hypot(p.x - px0, p.z - pz0);
    // лестница
    for (const r of MAP.rooms) if (r.up || r.down) {
      const z = (r.up || r.down).at;
      if (p.f === r.f && Math.hypot(p.x - z[0], p.z - z[1]) < 0.9) {
        const tgt = MAP.rooms.find(x => x.id === (r.up ? r.up.to : r.down.to));
        p.f = tgt.f; p.x = z[0]; p.z = z[1]; Sfx.play('door_open_1', { vol: 0.3 });
        this._ambUpdate(); this._showRoomName(tgt.name);
      } }
    // затыкание (5 с → плавный стоп)
    if (want > 0.4 && moved < 0.04 * (dt * 60)) { p.stuck = Math.min(C.STUCK_T + C.STUCK_FADE, p.stuck + dt); }
    else p.stuck = Math.max(0, p.stuck - dt * 1.5);
    if (p.stuck > C.STUCK_T) { const over = clamp((p.stuck - C.STUCK_T) / C.STUCK_FADE, 0, 1); this._stuckMul = 1 - over; }
    else this._stuckMul = lerp(this._stuckMul ?? 1, 1, dt * 2);
    $('wm-stuck') && ($('wm-stuck').style.display = p.stuck > 1.5 ? 'block' : 'none');
    if (this.stuckFill) this.stuckFill.style.width = clamp(p.stuck / (C.STUCK_T + C.STUCK_FADE) * 100, 0, 100) + '%';
    // шаги по дистанции
    if (moved > 0.001) {
      p.distAcc += moved;
      const stride = H.running ? 1.35 : 1.05;
      if (p.distAcc >= stride) { p.distAcc = 0; const r = this.roomAt(p.x, p.z, p.f);
        Sfx.step(r ? (r.type === 'carpet' ? 'carpet' : r.type === 'stone' ? 'stone' : r.type === 'wood' ? 'wood' : 'floor') : 'wood'); }
      p.bob += dt * (H.running ? 13 : 8);
    }
    // монеты
    for (const c of this.coins) { if (c.got || c.f !== p.f) continue;
      if (Math.hypot(c.x - p.x, c.z - p.z) < 0.9) { c.got = true; c.mesh.setEnabled(false); this.stats.coins++;
        Sfx.play('coin', { vol: 0.8 }); Sfx.play('money', { vol: 0.5 }); } }
    // БУ / всасывание / Воланд
    this._boos(dt); this._voland(dt); this._weather(dt); this._ambUpdate();
    // автозакрытие дверей
    for (const d of this.doors) { if (d.open && !d.exit) { d.t += dt; if (d.t > 4.5 && Math.hypot(d.x - p.x, d.z - p.z) > 2) { d.open = false; d.t = 0; this._d(d, 0); Sfx.play(pick(['door_close_1', 'door_close_2']), { vol: 0.5 }); } } }
    // смерть
    if (p.health.hp <= 0 && p.alive) this.die();
    // HUD сердца
    const hp = p.health.hp;
    const sc = (0.25 + 0.75 * hp / C.HP_MAX) * (1 + 0.09 * (p.health.heartGain) * Math.max(0, Math.sin(p.health.beatPhase * Math.PI * 2)));
    if (this.hfl) { this.hfl.style.transform = `scale(${sc})`; this.hfl.style.opacity = String(0.25 + 0.75 * hp / C.HP_MAX); }
    if (this.hpEl) this.hpEl.textContent = Math.ceil(hp);
    if (this._gbOpen && performance.now() - (this._gbT || 0) > 150) { this._gbT = performance.now(); this._gbRefresh(); }
    // камера тряска/повреждения
    if (this._shake > 0) this._shake = Math.max(0, this._shake - dt * 4);
  },
  _syncCamera() {
    const p = this.player; if (!p) return; let c = this.cam;
    if (this.state === 'play' || this.state === 'dead' || this.state === 'won') {
      const bob = p.alive ? Math.sin(p.bob) * 0.035 : 0;
      c = { x: p.x, y: (p.f - 1) * C.H + 1.7 + bob + (p.vacuumOn ? -0.12 : 0), z: p.z, f: p.f,
        yaw: p.yaw, pitch: p.pitch + (this._shake ? Math.sin(performance.now() / 30) * 0.01 * this._shake : 0) };
      this.cam = c;
    }
    this.meshCam.position.set(c.x, c.y, c.z);
    this.meshCam.rotation.set(c.pitch, c.yaw, this.state === 'dead' && this._deathPhase === 1 ? Math.PI / 2 : 0);
    this.flash.position.set(c.x, c.y - 0.1, c.z);
    const fx = Math.sin(c.yaw) * Math.cos(c.pitch), fy = -Math.sin(c.pitch), fz = Math.cos(c.yaw) * Math.cos(c.pitch);
    this.flash.direction.set(fx, fy, fz);
    this.flash.setEnabled(this.player ? this.player.flashlightOn : false);
    if (this._suckP) this._suckP.emitRate = 0; // placeholder particles hook
  },
  _angleTo(o) { const p = this.player, dx = o.x - p.x, dz = o.z - p.z;
    let a = Math.atan2(dx, dz) - p.yaw; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; },
  _roomAtB() { const r = this.roomAt(this.player.x, this.player.z, this.player.f); return r ? r.id : ''; },

  // ---------- БУ: погоня/заморозка/всасывание ----------
  _boos(dt) {
    const p = this.player, cur = this._roomAtB();
    let anyChase = false, anySuck = false;
    for (const b of this.boos) {
      if (b.caught) continue;
      const same = b.room === cur && b.f === p.f;
      b.frozen = !same; // вышел из комнаты → замер
      if (b.frozen || b.stun > 0) { if (b.stun > 0) b.stun -= dt; if (b.latch) this._releaseLatch(true); continue; }
      b.voice -= dt;
      if (b.voice <= 0) { b.voice = rnd(...C.BOO_VOICE); Sfx.play('boo_' + rndI(1, 7), { pos: { x: b.x, y: (b.f - 1) * C.H + 1.4, z: b.z, f: b.f }, vol: 0.9 }); }
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (b.latch) { anySuck = true; this._suckTick(b, dt, d); continue; }
      if (!b.chase) { if (!p.flashlightOn && d < 12) { b.chase = true; b.chaseT = 0; } else { // idle-дрейф
        b.x += Math.sin(performance.now() / 900 + b.hp) * 0.4 * dt; b.z += Math.cos(performance.now() / 700 + b.maxhp) * 0.4 * dt; } }
      if (b.chase) {
        anyChase = true; b.chaseT += dt;
        // обход: целимся за спину (flanking)
        const behind = { x: p.x - Math.sin(p.yaw) * 2.2, z: p.z - Math.cos(p.yaw) * 2.2 };
        const tx = Math.random() < 0.01 ? behind.x : p.x, tz = Math.random() < 0.01 ? behind.z : p.z;
        const sp = 2.1; const dd = Math.hypot(tx - b.x, tz - b.z) || 1;
        b.x += (tx - b.x) / dd * sp * dt; b.z += (tz - b.z) / dd * sp * dt;
        const r = MAP.rooms.find(x => x.id === b.room);
        b.x = clamp(b.x, r.x0 + 0.5, r.x1 - 0.5); b.z = clamp(b.z, r.z0 + 0.5, r.z1 - 0.5);
        if (d < 1.6 && p.health.invuln <= 0 && !p.vacuumOn) { p.health.damage(12); this._onHit(); }
        if (b.chaseT > rnd(...C.BOO_CHASE_ESC) && p.vacuumOn && d > 4) { b.chase = false; b.x = clamp(b.x + rnd(-2, 2), r.x0, r.x1); b.z = r.z0 + 0.4; }
        if (b.chaseT > 55) { // спрятался за стеной с проходом на другой пол (упрощённо: у стены)
          b.chase = false; b.x = r.x0 + 0.5; b.z = (r.z0 + r.z1) / 2; }
      }
      // всасывание стартует при наведении включённого пылесоса
      if (p.vacuumOn && !b.chase && b.stun <= 0 && d < C.SUCK_RANGE && Math.abs(this._angleTo(b)) < C.SUCK_CONE && !p.health.running) {
        b.latch = true; b.latchWall = Math.hypot(b.x - p.x, b.z - p.z); b.idleT = 0;
      }
    }
    this._syncDanger(anyChase, anySuck);
  },
  _syncDanger(chase, suck) {
    if (suck) { Mu.play('suck_loop', 3, 1); return; }
    if (chase) { if (Mu.prio < 3) Mu.play('danger', 2, 1); return; }
    if (Mu.id === 'danger' || Mu.id === 'suck_loop') Mu.stop(0.5);
    if (this._chaseVoland) Mu.play('chase', 2, 1);
  },
  _suckTick(b, dt, d) {
    const p = this.player, toward = this._angleTo(b);
    const pointing = p.vacuumOn && d < C.SUCK_RANGE && Math.abs(toward) < C.SUCK_CONE;
    const moving = Math.hypot(p.x - (p._lx || p.x), p.z - (p._lz || p.z)) > 0.001; p._lx = p.x; p._lz = p.z;
    if (pointing) b.idleT = 0; else b.idleT += dt;
    if (b.idleT > rnd(...C.BOO_BREAK) && !pointing) { this._releaseLatch(); return; } // 5-10 с без всасывания → в стену
    // сопротивление: Бу тянет назад
    b.x -= Math.sin(p.yaw) * 1.4 * dt; b.z -= Math.cos(p.yaw) * 1.4 * dt;
    if (!moving) { // стоит — тащит игрока к себе, -1 HP/0.1 с
      p.x += Math.sin(p.yaw) * 0.6 * dt; p.z += Math.cos(p.yaw) * 0.6 * dt;
      b.suckAcc = (b.suckAcc || 0) + dt; while (b.suckAcc > 0.1) { b.suckAcc -= 0.1; if (p.health.invuln <= 0) { p.health.hp = Math.max(0, p.health.hp - 1); b.suckAcc && Sfx.play('heart_1', { vol: 0.4 }); } }
    }
    // натяжение: ушёл далеко — 0..10 HP/с + подтягивание камеры
    const tension = clamp((d - 1.8) * 4, 0, 10);
    if (tension > 0.5) { p.health.hp = Math.max(0, p.health.hp - tension * dt);
      p.pitch = clamp(p.pitch + dt * 0.25, -1.45, 1.45); }
    if (pointing) b.hp -= C.SUCK_RATE * dt * (moving ? 1 : 0.35);
    // у стены — шанс сбежать
    const r = MAP.rooms.find(x => x.id === b.room);
    const nearWall = b.x < r.x0 + 0.7 || b.x > r.x1 - 0.7 || b.z < r.z0 + 0.7 || b.z > r.z1 - 0.7;
    if (nearWall && d < 2 && Math.random() < dt * 0.5) { this._releaseLatch(true); Sfx.play('boo_vanish', { vol: 0.9 }); return; }
    if (b.hp <= 0) { // схлопывание
      b.caught = true; this.stats.boos++; Sfx.play('boo_suck', { vol: 1 });
      let s = 1; const spin = setInterval(() => { s -= 0.1; b.mesh.scaling.setAll(Math.max(0.01, s)); b.mesh.rotation.y += 1.2; if (s <= 0.01) { clearInterval(spin); b.mesh.setEnabled(false); } }, 60);
      if (this.stats.boos >= C.BOO_TOTAL) { this.stats.bossDefeated = true; Mu.play('king_banish', 3, 1); }
      this._syncDanger(false, false);
    }
  },
  _releaseLatch(hide) { for (const b of this.boos) if (b.latch) { b.latch = false;
    if (!hide && b.hp > 0 && Math.random() < 0.5) { b.chase = false; } else if (!hide) b.chase = true; }
    if (Mu.id === 'suck_loop') this._syncDanger(false, false); },
  _onHit() { this._shake = this.profile.shake || 0.6; this.dmgEl && (this.dmgEl.style.boxShadow = 'inset 0 0 120px rgba(220,0,0,.85)', setTimeout(() => this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)', 350)); Sfx.play('damage', { vol: 1 }); p_health_scare(this); function p_health_scare(g) { try { g.player.health.scare(1); } catch (x) {} } },

  // ---------- ВОЛАНД ----------
  _voland(dt) {
    const p = this.player, V = this.voland;
    if (!V.active) { this._volandT -= dt;
      if (this._volandT <= 0) { V.active = true; V.f = p.f === 1 ? 2 : 1;
        const far = MAP.rooms.filter(r => r.f === V.f && Math.hypot(r.x0 - p.x, r.z0 - p.z) > 10);
        const r = pick(far.length ? far : MAP.rooms.filter(x => x.f === V.f));
        V.x = (r.x0 + r.x1) / 2; V.z = (r.z0 + r.z1) / 2; V.mesh.setEnabled(true);
        V.mesh.position.set(V.x, (V.f - 1) * C.H + 1.6, V.z);
        Mu.play('start_theme', 1, 0.8); Sfx.play('scary_1', { pos: { x: V.x, y: 1.5, z: V.z, f: V.f }, vol: 1 });
        this._scaryT = rnd(...C.SCARY); this._volandT = -1; }
      return; }
    // ambient scary каждые 30-45 с
    this._scaryT -= dt;
    if (this._scaryT <= 0) { this._scaryT = rnd(...C.SCARY);
      Sfx.play('scary_' + rndI(2, 11), { pos: { x: rnd(-12, 12), z: rnd(-10, 10), f: Math.random() < 0.5 ? 1 : 2 }, vol: 1 });
      if (Math.random() < C.SCARY_STREAM) this._streamScare();
    }
    const same = V.f === p.f, d = Math.hypot(V.x - p.x, V.z - p.z);
    // видимость: та же комната/этаж, дистанция, прямой LOS
    const room = this.roomAt(p.x, p.z, p.f), vroom = this.roomAt(V.x, V.z, V.f);
    const sees = same && d < C.VOLAND_SEE && ((room && vroom && room.id === vroom.id) || (this._los(V.x, V.z, p.x, p.z, p.f)));
    if (sees) {
      if (!V.chase) { V.chase = true; V.ambushT = rnd(6, 12); this._chaseVoland = true; this._syncDanger(false, !!p.vacuumOn && this.boos.some(b => b.latch)); }
      V.lastSee = { x: p.x, z: p.z };
      // тактики: фланк / засада
      if (Math.random() < C.VOLAND_FLANK * dt) V.target = { x: p.x - Math.sin(p.yaw) * 4, z: p.z - Math.cos(p.yaw) * 4 };
      if (Math.random() < C.VOLAND_AMBUSH * dt && !V.ambush) { V.ambush = { x: p.x + Math.sin(p.yaw) * 6, z: p.z + Math.cos(p.yaw) * 6, wait: 0 }; }
      const t = V.target || p; const dd = Math.hypot(t.x - V.x, t.z - V.z) || 1;
      V.x += (t.x - V.x) / dd * V.speed * dt; V.z += (t.z - V.z) / dd * V.speed * dt;
      if (d < 1.4) { p.health.damage(V_CHASE_HIT(this)); this._chaseVoland = false; V.chase = false;
        // отпрыгнул назад
        const r = MAP.rooms.find(x => x.id === (vroom?.id || 'hall2')); V.x = clamp(V.x, r.x0 + 0.6, r.x1 - 0.6); V.z = clamp(V.z, r.z0 + 0.6, r.z1 - 0.6); }
    } else if (V.chase) {
      V.chase = false; this._chaseVoland = false; if (Mu.id === 'chase') Mu.stop(0.6);
      // дойти до lastSee и сдаться
      const dd = Math.hypot(V.lastSee.x - V.x, V.lastSee.z - V.z) || 1;
      if (dd > 0.8) { V.x += (V.lastSee.x - V.x) / dd * V.speed * dt; V.z += (V.lastSee.z - V.z) / dd * V.speed * dt; }
      else V.target = null;
    } else { // патруль + слух
      if (!V.target || Math.hypot(V.target.x - V.x, V.target.z - V.z) < 1) V.target = { x: rnd(-13, 9), z: rnd(-10, 9) };
      const dd = Math.hypot(V.target.x - V.x, V.target.z - V.z) || 1;
      V.x += (V.target.x - V.x) / dd * 1.3 * dt; V.z += (V.target.z - V.z) / dd * 1.3 * dt;
      if (Math.random() < 0.2 * dt && same) Sfx.play(pick(['break_1', 'crash', 'fall']), { pos: { x: V.x, z: V.z, f: V.f, y: 1.2 }, vol: 0.9 });
    }
    V.mesh.position.set(V.x, (V.f - 1) * C.H + 1.6, V.z);
    V.mesh.lookAt(new BABYLON.Vector3(p.x, V.mesh.position.y, p.z));
    function V_CHASE_HIT(g) { return g.profile.difficulty === 'easy' ? 15 : g.profile.difficulty === 'nightmare' ? 35 : C.VOLAND_HIT; }
  },
  _los(x0, z0, x1, z1, f) { for (const s of this.wallSegs) { if (s.f !== f) continue;
    if (s.door && this.doorMesh.get(s.door.id)?.open) continue;
    const a = s.x !== undefined ? [s.x, s.z0] : [s.x0, s.z], b = s.x !== undefined ? [s.x, s.z1] : [s.x1, s.z];
    if (this._cross(x0, z0, x1, z1, a[0], a[1], b[0], b[1])) return false; } return true; },
  _streamScare() { const el = this.streamEl; if (!el) return;
    el.style.display = 'flex'; Sfx.play('boo_vanish', { vol: 0.6 });
    this._timers.push(setTimeout(() => { el.style.display = 'none'; }, 550));
    this.player.health.scare(2); this._shake = Math.max(this._shake, 1); },

  // ---------- атмосфера: ветер/шум/молнии ----------
  _weather(dt) {
    this._lightT -= dt;
    if (this._lightT <= 0) { this._lightT = rnd(...C.LIGHTNING);
      const w = pick(this.windows || []); if (!w) return;
      w.mesh.material.emissiveColor = new BABYLON.Color3(0.85, 0.92, 1);
      if (this.lightningLight) { this.lightningLight.position.set(w.x, (w.f - 1) * C.H + 3, w.z); this.lightningLight.intensity = 3; }
      const dd = Math.hypot(w.x - this.player.x, w.z - this.player.z);
      this._timers.push(setTimeout(() => { Sfx.play('storm_' + rndI(1, 9), { pos: { x: w.x, y: 3, z: w.z, f: w.f }, vol: 1 }); }, 180 + dd * 45));
      this._timers.push(setTimeout(() => { if (w.mesh.material) w.mesh.material.emissiveColor = new BABYLON.Color3(0.22, 0.34, 0.5); if (this.lightningLight) this.lightningLight.intensity = 0; }, 260));
    }
  },
  _ambUpdate() {
    const p = this.player; if (!p) return; const r = this.roomAt(p.x, p.z, p.f) || {};
    const near = (a, b) => Math.hypot(a.x - p.x, a.z - p.z) < 4 && a.f === p.f;
    const set = (id, on) => { const cur = this.amb[id]; if (on && !cur) this.amb[id] = Sfx.play(id, { loop: true, vol: 0.5, bus: 'effects', fadeIn: 1.2 }); else if (!on && cur) { Sfx.stop(cur, 0.8); this.amb[id] = null; } };
    set('noise', r.id === 'hall1' && this.state === 'play');
    const wh = this._windHall || null;
    set(wh || '_x', false);
    const inHallExit = r.f === 2 && (r.id === 'hall2' || r.id === 'balc');
    if (inHallExit && !this._whId) this._whId = pick(['wind_hall_1', 'wind_hall_2', 'wind_hall_3', 'wind_hall_4']);
    if (this._whId) { if (inHallExit) set(this._whId, true); else { const c = this.amb[this._whId]; if (c) { Sfx.stop(c, 1); this.amb[this._whId] = null; } this._whId = null; } }
    const hasWin = (r.win || []).length;
    if (hasWin) { if (!this._wrId) this._wrId = pick(['wind_1', 'wind_2', 'wind_3', 'wind_4']); set(this._wrId, true); }
    else if (this._wrId) { const c = this.amb[this._wrId]; if (c) { Sfx.stop(c, 1); this.amb[this._wrId] = null; } }
  },
  _toast(t) { const el = this.tipEl; if (!el || !this.profile.hints && false) return; el.textContent = t || '';
    el.style.opacity = '1'; clearTimeout(this._tt); this._tt = setTimeout(() => el.style.opacity = '0', 2600); },

  // ---------- СМЕРТЬ (Good night) / ПОБЕДА ----------
  die() {
    const p = this.player; if (this.state === 'dead') return; p.alive = false; this.state = 'dead';
    this._deathT = 0; this._deathPhase = 0; this._shake = 0;
    Mu.stop(0.4); Sfx.stop(this._vacHum); Object.values(this.amb).forEach(h => Sfx.stop(h, 0.5));
    $('wm-controls').classList.remove('on');
    if (this.hud) this.hud.style.opacity = '0.25';
    // падение камеры на пол (0.7 с), упиралась в коллизию — не сквозь текстуры
    this._deathY0 = (p.f - 1) * C.H + 1.7;
  },
  _death(dt) {
    const t = this._deathT += dt, p = this.player;
    if (t <= C.DEATH.fall) { // 0.7 с: падаем и заваливаемся на бок
      const k = t / C.DEATH.fall;
      this.cam = { x: p.x, y: lerp(this._deathY0, (p.f - 1) * C.H + 0.35, k * k), z: p.z, f: p.f,
        yaw: p.yaw, pitch: p.pitch };
      this._deathPhase = k > 0.85 ? 1 : 0;
    } else {
      this._deathPhase = 1;
      if (!this._dnShown && t >= C.DEATH.goodnight) {
        this._dnShown = true;
        Mu.play('lose_theme', 3, 1); // Проигрыш.mp3 на 0.8 с, 100% громкости
        const e = Sfx.E(); if (e) try { e.setMasterVolume('effects', (e.volumes?.effects ?? 1) * 0.3); } catch (x) {} // эффекты −70%
        if (this.loseEl) { this.loseEl.style.display = 'block'; requestAnimationFrame(() => this.loseEl.style.opacity = '1'); }
        // grayscale 1.5 с:
        this.container.style.transition = 'filter 1.5s ease'; this.container.style.filter = 'grayscale(1) brightness(.55) contrast(1.1)';
      }
      if (t >= C.DEATH.fadeStart) { const fk = clamp((t - C.DEATH.fadeStart) / C.DEATH.fadeDur, 0, 1);
        if (this.fadeEl) this.fadeEl.style.opacity = String(fk);
        if (fk >= 1 && !this._resShown) { this._resShown = true; Mu.play('lose_results', 3, 0.9); this.showResults(false); } }
    }
  },
  win() {
    if (this.state === 'won') return; const p = this.player; this.state = 'won'; p.alive = false;
    this._deathT = 0; Mu.stop(0.3); Sfx.stop(this._vacHum); Object.values(this.amb).forEach(h => Sfx.stop(h, 0.4));
    $('wm-controls').classList.remove('on');
    Mu.play('win_theme', 3, 1); // без Good morning
  },
  _win(dt) {
    const t = this._deathT += dt;
    if (t >= C.WIN.fadeStart) { const fk = clamp((t - C.WIN.fadeStart) / C.WIN.fadeDur, 0, 1);
      if (this.fadeEl) this.fadeEl.style.opacity = String(fk);
      if (fk >= 1 && !this._resShown) { this._resShown = true; Mu.play('win_results', 3, 0.9); this.showResults(true); } }
  },
  showResults(won) {
    const el = $('wm-results'); if (!el) return; el.style.display = 'flex';
    const h = el.querySelector('h2'); h.textContent = won ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ';
    h.style.color = won ? '#5BE584' : '#c81f2e';
    const rs = el.querySelectorAll('.rs'), t = Math.floor(this.stats.time);
    rs[0].textContent = `Двери: ${this.stats.doors}/${DOORS_TOTAL}`;
    rs[1].textContent = `Монеты: ${this.stats.coins}`;
    rs[2].textContent = `БУ: ${this.stats.boos}/${C.BOO_TOTAL}`;
    rs[3].textContent = `Время: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    rs[4].textContent = `Король БУ изгнан: ${this.stats.bossDefeated ? 'Да' : 'Нет'}`;
  },
  _pause(force) {
    if (this.state === 'paused' || (this.state !== 'play' && !force)) return;
    if (force && this.state !== 'play') return;
    this.state = 'paused'; const ov = $('wm-pause-ov'); if (ov) ov.style.display = 'flex';
    try { Sfx.E()?.ctx?.suspend(); } catch (x) {}
  },
  _pauseResume() {
    this.state = 'play'; const ov = $('wm-pause-ov'); if (ov) ov.style.display = 'none';
    try { Sfx.E()?.ctx?.resume(); } catch (x) {}
    this._ambUpdate();
  },
};
// пауза-кнопка → toggle
const _origPause = Game1._pause.bind(Game1);
Game1._pause = function (force) { if (this.state === 'paused') this._pauseResume(); else _origPause(force); };
window.Game1 = Game1;
export default Game1;
