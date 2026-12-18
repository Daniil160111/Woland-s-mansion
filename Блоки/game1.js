// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ (полный передел по скринам).
// Babylon.js + Web Audio (Realitic Atmosphere) + процедурный Sfx-слой.
// ----------------------------------------------------------------------------
// ★ Починено по твоим скринам/претензиям:
//   • БУ — модель по референсу (круг + брови + глаза + рот с клыками/языком +
//     крылышки), свечение; ИИ: idle-дрейф, ФОНАРЬ=заморозка, тьма=погоня,
//     замер при выходе игрока из комнаты, всасывание с перетягиванием.
//   • Мир ярче (ambient 0.72, светлее diffuse, эмиссия ламп) + GlowLayer +
//     DefaultRenderingPipeline (bloom/grain/vignette/хроматика).
//   • Партиклы: пыль в луче фонаря + поток всасывания из камеры.
//   • Звуки: процедурный Sfx (шаги/двери/вакуум-гул/сердце/клик/урон/замок)
//     работает ВСЕГДА; буферы из load.json/ensureSounds если есть; ctx.resume().
//   • GameBoy Horror: радар со свипом + точки БУ/Воланда + статистика.
//   • Показ особняка: орбитальные облёты комнат с плавными перелётами камеры.
//   • Обзор: pointer-lock И drag мышью (больше не «застрял/не двигает голову»).
//   • Кнопки — смайлы; здоровье наверх слева; пауза по центру сверху;
//     название комнаты сверху слева (0.75/1.5/1.5 с).
//   • Смерть: падение на пол (90°, не сквозь) + Good night 4:3 по горизонтали +
//     grayscale 1.5с + effects -70% + lose_theme 100% -> затемнение 6.8/1.5с ->
//     результаты. Победа наоборот.
//   • Физика звука 15/25/5% + эхо; молнии-трассировка из окон; ветер шум/холл/
//     окна циклично; таймер 1 мин -> Воланд + scary_1; стример Воланда 40%.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

let B = null; // ★ глобальный Babylon (источник прошлого краша — теперь объявлен)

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
const d2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const smooth = t => t * t * (3 - 2 * t);

// ==================== BABYLON (fallback источники) ====================
const BABYLON_SRCS = [
  './vendor/babylon.js',
  'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js',
  'https://unpkg.com/babylonjs@7.54.3/babylon.js'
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
  let last = null;
  for (const u of BABYLON_SRCS) {
    try { await loadScript(u); if (window.BABYLON) return window.BABYLON; }
    catch (e) { last = e; }
  }
  throw new Error('Babylon.js не загрузился: ' + (last && last.message));
}

// ==================== КОНСТАНТЫ ====================
const C = {
  HP_MAX: 100, REGEN_RATE: 0.5, REGEN_DELAY: 10, FEAR_LIGHT_CAP: 80, FEAR_HEAVY_CAP: 50,
  PULSE: { normal: 65, light: 120, heavy: 150 },
  SPEED: { normal: 1, fearBoost: 1.25, fearDecay: 0.03, fearMin: 0.8, run: 1.5 },
  INVULN: 1.5, WALK: 3.4,
  WALL_ATT: 0.15, DOOR_ATT: 0.25, FLOOR_ATT: 0.05,
  BOO_HP: [50, 250], BOO_CHASE_ESC: [30, 60], BOO_BREAK: [5, 10], BOO_VOICE: [5, 15],
  BOO_STUN: 3.0, BOO_HIT: 15, BOO_AGRO: 14, BOO_FREEZE_D: 10,
  SUCK_DMG: [0, 10], SUCK_PLAYER_DPS: 10,
  LIGHTNING: [40, 60], SCARY: [30, 45], SCARY_STREAM: 0.4,
  VOLAND_DELAY: 60, VOLAND_BREAK_CH: 0.2, VOLAND_FLANK_CH: 0.2, VOLAND_SEE: 16, VOLAND_HIT: 25,
  SHOWCASE: [0, 2.2, 4.5, 6.5, 8.7, 11.0],
  DOORS_TOTAL: 15, BOO_TOTAL: 10, COIN_TOTAL: 25, KEY_TOTAL: 5,
  ECHO_MIN: 14, ECHO_GAIN: 0.32, ECHO_MS: 120,
  SLEEP_V: 0.06, SLEEP_T: 0.5,
  DEATH: { fall: 0.7, goodnight: 1.5, fadeStart: 6.8, fadeDur: 1.5 },
  WIN: { fadeStart: 3.0, fadeDur: 1.5 },
  ROOM_NAME: { appear: 0.75, hold: 1.5, fade: 1.5 }
};

// ==================== FALLBACK ЗВУКИ (не зависим от пробелов в load.json) ====
const SOUND_URL = {
  mansion_show: './Звуки/Игра/Показ особняка.mp3', start_theme: './Звуки/Игра/Начало.opus',
  danger: './Звуки/Игра/Опасность.mp3', suck_loop: './Звуки/Игра/Всасывание.mp3',
  gramophone: './Звуки/Игра/Грамафон.opus', star: './Звуки/Игра/Звезда.opus',
  lose_theme: './Звуки/Игра/Проигрыш.mp3', win_theme: './Звуки/Игра/Победа.opus',
  lose_results: './Звуки/Игра/Проигрыш результаты.opus', win_results: './Звуки/Игра/Победа результаты.opus',
  gameboy_message: './Звуки/GameBoy Horror/Сообщение.opus',
  boo_suck: './Звуки/БУ/БУ всасывание.wav', boo_vanish: './Звуки/БУ/БУ исчез.wav',
  boo_1: './Звуки/БУ/БУ1.wav', boo_2: './Звуки/БУ/БУ2.wav', boo_3: './Звуки/БУ/БУ3.wav',
  boo_4: './Звуки/БУ/БУ4.wav', boo_5: './Звуки/БУ/БУ5.wav', boo_6: './Звуки/БУ/БУ6.wav', boo_7: './Звуки/БУ/БУ7.wav',
  voland_hit_1: './Звуки/Воланд/Воланд урон1.wav', voland_hit_2: './Звуки/Воланд/Воланд урон2.wav',
  chase: './Звуки/Воланд/Погоня.opus',
  flashlight_on: './Звуки/Игра эффекты/Фонарик вкл.wav', flashlight_off: './Звуки/Игра эффекты/Фонарик выкл.wav',
  damage: './Звуки/Игра эффекты/Урон.wav', heal: './Звуки/Игра эффекты/Восстановление здоровья.wav',
  heart_1: './Звуки/Игра эффекты/Сердце1.wav', heart_2: './Звуки/Игра эффекты/Сердце2.wav',
  heart_jump: './Звуки/Игра эффекты/Сердце подпрыгивает.wav',
  coin: './Звуки/Игра эффекты/Монета.wav', money: './Звуки/Эффекты/Деньги.wav',
  message: './Звуки/Эффекты/Сообщение.wav',
  key_take_1: './Звуки/Игра эффекты/Подобрали ключ.wav', key_appear: './Звуки/Игра эффекты/Появление ключа от выхода.wav',
  door_open_1: './Звуки/Игра эффекты/Дверь открылась1.wav', door_close_1: './Звуки/Игра эффекты/Дверь закрылась1.wav',
  door_close_2: './Звуки/Игра эффекты/Дверь закрылась2.wav',
  door_locked_1: './Звуки/Игра эффекты/Дверь заперта1.wav', door_locked_2: './Звуки/Игра эффекты/Дверь заперта2.wav',
  door_locked_3: './Звуки/Игра эффекты/Дверь заперта3.wav', door_locked_4: './Звуки/Игра эффекты/Дверь заперта4.wav',
  door_unlock_1: './Звуки/Игра эффекты/Разблокировка двери1.wav', door_unlock_2: './Звуки/Игра эффекты/Разблокировка двери2.wav', door_unlock_3: './Звуки/Игра эффекты/Разблокировка двери3.wav',
  wind_hall_1: './Звуки/Игра эффекты/Ветер холл1.wav', wind_hall_2: './Звуки/Игра эффекты/Ветер холл2.wav',
  wind_hall_3: './Звуки/Игра эффекты/Ветер холл3.wav', wind_hall_4: './Звуки/Игра эффекты/Ветер холл4.wav',
  wind_1: './Звуки/Игра эффекты/Ветер1.wav', wind_2: './Звуки/Игра эффекты/Ветер2.wav',
  wind_3: './Звуки/Игра эффекты/Ветер3.wav', wind_4: './Звуки/Игра эффекты/Ветер4.wav',
  noise: './Звуки/Игра эффекты/Шум.mp3',
  storm_1: './Звуки/Игра эффекты/Гроза1.mp3', storm_2: './Звуки/Игра эффекты/Гроза2.mp3', storm_3: './Звуки/Игра эффекты/Гроза3.mp3',
  storm_4: './Звуки/Игра эффекты/Гроза4.mp3', storm_5: './Звуки/Игра эффекты/Гроза5.mp3', storm_6: './Звуки/Игра эффекты/Гроза6.mp3',
  storm_7: './Звуки/Игра эффекты/Гроза7.mp3', storm_8: './Звуки/Игра эффекты/Гроза8.mp3', storm_9: './Звуки/Игра эффекты/Гроза9.mp3',
  break_1: './Звуки/Игра эффекты/Что-то разбилось1.wav', crash: './Звуки/Игра эффекты/Что-то рухнуло.wav', fall: './Звуки/Игра эффекты/Что-то упало.wav',
  step_wood_1: './Звуки/Игра эффекты/Шаг дерево1.wav', step_wood_2: './Звуки/Игра эффекты/Шаг дерево2.wav',
  step_carpet_1: './Звуки/Игра эффекты/Шаг ковер1.wav', step_carpet_2: './Звуки/Игра эффекты/Шаг ковер2.wav',
  step_floor_1: './Звуки/Игра эффекты/Шаг пол1.wav', step_floor_2: './Звуки/Игра эффекты/Шаг пол2.wav', step_floor_3: './Звуки/Игра эффекты/Шаг пол3.wav',
  radio_1: './Звуки/Радио/Радио1.opus', radio_2: './Звуки/Радио/Радио2.opus', radio_3: './Звуки/Радио/Радио3.opus',
  radio_4: './Звуки/Радио/Радио4.opus', radio_5: './Звуки/Радио/Радио5.opus',
  scary_1: './Звуки/Страшные звуки/1.mp3', scary_2: './Звуки/Страшные звуки/2.mp3', scary_3: './Звуки/Страшные звуки/3.mp3',
  scary_4: './Звуки/Страшные звуки/4.mp3', scary_5: './Звуки/Страшные звуки/5.mp3', scary_6: './Звуки/Страшные звуки/6.mp3',
  scary_7: './Звуки/Страшные звуки/7.mp3', scary_8: './Звуки/Страшные звуки/8.mp3', scary_9: './Звуки/Страшные звуки/9.mp3',
  scary_10: './Звуки/Страшные звуки/10.mp3', scary_11: './Звуки/Страшные звуки/11.mp3'
};
async function ensureSounds(ids) {
  const eng = window.SoundsEngine;
  if (!eng) return;
  if (!eng.loadedBuffers) eng.loadedBuffers = {};
  if (!eng.normGain) eng.normGain = {};
  const need = ids.filter(id => !eng.loadedBuffers[id] && SOUND_URL[id]);
  if (!need.length) return;
  L('sound-fallback', 'догружаем буферов: ' + need.length, ['ensureSounds()']);
  for (const id of need) {
    try {
      const r = await fetch(SOUND_URL[id]);
      if (!r.ok) continue;
      const ab = await r.arrayBuffer();
      const buf = await eng.ctx.decodeAudioData(ab);
      eng.loadedBuffers[id] = buf; eng.normGain[id] = 1;
    } catch (e) { L('sound-fail', id, ['decodeAudioData'], e, 'warn'); }
  }
}
const GAME_SOUNDS = Object.keys(SOUND_URL);

// ==================== ПРОЦЕДУРНЫЙ ЗВУК (Sfx) — работает всегда ===============
// Синтезирует шаги/двери/вакуум-гул/сердце/клик/урон/замок напрямую, не зависит
// от load.json. Буферные звуки (бу_*, scary_*, storm_*, музыка) идут через
// SoundsEngine/atm. Контекст переиспользуется у SoundsEngine (лимит ~6).
const Sfx = {
  ctx: null, master: null, sfx: null, music: null, vacuum: null, nodes: new Set(),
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
    try { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); } catch (e) {}
    this.master = this.ctx.createGain(); this.master.gain.value = 1; this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = 1; this.sfx.connect(this.master);
    this.music = this.ctx.createGain(); this.music.gain.value = 0.55; this.music.connect(this.master);
    return this.ctx;
  },
  resume() { try { if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {}); } catch (e) {} },
  setMuted(m) { if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .05); },
  pan(x, y, z, ref, max) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = ref || 1.6; p.maxDistance = max || 34; p.rolloffFactor = 1.25;
    try { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    catch (e) { try { p.setPosition(x, y, z); } catch (e2) {} }
    return p;
  },
  noise(dur) {
    const n = Math.floor(this.ctx.sampleRate * dur), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  },
  // буфер из кэша если есть
  buf(id, pos, vol, rate) {
    const eng = window.SoundsEngine;
    const b = eng?.loadedBuffers?.[id];
    if (!this.ctx || !b) return false;
    const s = this.ctx.createBufferSource(); s.buffer = b;
    if (rate) s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol ?? 1;
    s.connect(g);
    let out = g;
    if (pos) { const p = this.pan(pos.x, pos.y ?? 1.4, pos.z); out.connect(p); out = p; }
    out.connect(this.sfx); s.start(); this.nodes.add(s);
    s.onended = () => { this.nodes.delete(s); try { s.disconnect(); g.disconnect(); } catch (e) {} };
    return true;
  },
  step(kind, pos, vol) {
    if (!this.ctx) return;
    const bk = kind === 'carpet' ? 'step_carpet_1' : kind === 'stone' ? 'step_floor_1' : 'step_wood_1';
    if (this.buf(bk, pos, vol * .9, rnd(.92, 1.08))) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise(.16);
    const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = kind === 'carpet' ? 'lowpass' : 'bandpass';
    f.frequency.value = kind === 'carpet' ? 420 : kind === 'stone' ? 1500 : 780;
    f.Q.value = kind === 'carpet' ? .7 : 2.4;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * (kind === 'carpet' ? .28 : .5), t + .006);
    g.gain.exponentialRampToValueAtTime(.0001, t + (kind === 'carpet' ? .1 : .15));
    s.connect(f); f.connect(g);
    const p = this.pan(pos.x, (pos.y ?? 1.4) - 1.5, pos.z, 1.2, 18);
    g.connect(p); p.connect(this.sfx);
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
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + .12);
  },
  door(pos, opening) {
    if (this.buf(opening ? 'door_open_1' : 'door_close_1', pos, .9)) return;
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource();
    s.buffer = this.noise(1.1);
    const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'bandpass'; f.Q.value = 7;
    f.frequency.setValueAtTime(opening ? 260 : 520, t);
    f.frequency.exponentialRampToValueAtTime(opening ? 700 : 190, t + .85);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.34, t + .1);
    g.gain.exponentialRampToValueAtTime(.0001, t + 1);
    s.connect(f); f.connect(g);
    const p = this.pan(pos.x, pos.y ?? 1.4, pos.z, 2, 26); g.connect(p); p.connect(this.sfx);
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
      o.connect(g); const p = this.pan(pos.x, pos.y ?? 1.4, pos.z, 1.6, 20); g.connect(p); p.connect(this.sfx);
      o.start(t + i * .12); o.stop(t + i * .12 + .1);
    }
  },
  vacuumOn() {
    if (!this.ctx || this.vacuum) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise(2); s.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 1.1;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const g = this.ctx.createGain(); g.gain.value = .0001;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 74;
    const og = this.ctx.createGain(); og.gain.value = .05;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 7.5;
    const lg = this.ctx.createGain(); lg.gain.value = 180;
    lfo.connect(lg); lg.connect(bp.frequency);
    s.connect(bp); bp.connect(lp); lp.connect(g); o.connect(og); og.connect(g);
    g.connect(this.sfx);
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
    this.buf('key_take_1', pos, .7);
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(180, t + .45);
    g.gain.setValueAtTime(.24, t); g.gain.exponentialRampToValueAtTime(.0001, t + .5);
    o.connect(g); const p = this.pan(pos.x, pos.y ?? 1.4, pos.z, 2, 30); g.connect(p); p.connect(this.sfx);
    o.start(t); o.stop(t + .52);
  },
  hurt() {
    if (this.buf('damage', null, .9)) return;
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(60, t + .3);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.0001, t + .34);
    o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + .36);
  },
  heart(strong) {
    if (!this.ctx) return;
    if (this.buf(strong ? 'heart_2' : 'heart_1', null, strong ? .5 : .3)) return;
    const t = this.ctx.currentTime;
    [0, .17].forEach((d, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(64, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + .13);
      g.gain.setValueAtTime(.0001, t + d); g.gain.linearRampToValueAtTime((i ? .16 : .26) * (strong ? 1.4 : 1), t + d + .01);
      g.gain.exponentialRampToValueAtTime(.0001, t + d + .16);
      o.connect(g); g.connect(this.sfx); o.start(t + d); o.stop(t + d + .18);
    });
  },
  stopAll() {
    this.vacuumOff();
    for (const n of [...this.nodes]) { try { n.stop(); } catch (e) {} }
    this.nodes.clear();
  }
};

// ==================== КАРТА (по 3 планам) ====================
const MAP = {
  spawn: { room: '1-zal', x: 2.5, z: 21, yaw: Math.PI },
  exit: { room: '1-zal', x: 2.5, z: 23.5 },
  floors: {
    1: { name: 'Улица / Ресторан', rooms: [
      { id:'1-zal', name:'ЗАЛ', x:0, z:0, w:5, d:24, type:'hall', windows:['w'],
        furn:['counter','table','chair','chair','lamp','rug','painting'],
        doors:[{to:'1-101',side:'e',pos:0.79},{to:'1-105',side:'e',pos:0.46},{to:'1-107',side:'e',pos:0.13}] },
      { id:'1-107', name:'Номер 107', x:5, z:0, w:8, d:8, type:'room', windows:['n'],
        furn:['bed','wardrobe','table','chair','lamp','chest','painting','rug'],
        doors:[{to:'1-zal',side:'w',pos:0.37},{to:'1-108',side:'e',pos:0.5},{to:'1-st',side:'s',pos:0.62}] },
      { id:'1-108', name:'Номер 108', x:17, z:0, w:8, d:8, type:'room', windows:['n'],
        furn:['bed','wardrobe','table','lamp','bookshelf','painting'],
        doors:[{to:'1-107',side:'w',pos:0.5},{to:'1-st',side:'s',pos:0.37},{to:'1-106',side:'s',pos:0.62}] },
      { id:'1-105', name:'Люкс 105', x:5, z:8, w:8, d:8, type:'lux', windows:['s'],
        furn:['bed2','wardrobe','wardrobe','table','chair','lamp','gramophone','chest','rug','mirror'],
        doors:[{to:'1-zal',side:'w',pos:0.46},{to:'1-t2',side:'e',pos:0.5}] },
      { id:'1-t2', name:'Туалет', x:13, z:8, w:4, d:8, type:'toilet', windows:[],
        furn:['sink','toilet','mirror'],
        doors:[{to:'1-105',side:'w',pos:0.5},{to:'1-106',side:'e',pos:0.5},{to:'1-st',side:'n',pos:0.5}] },
      { id:'1-106', name:'Люкс 106', x:17, z:8, w:8, d:8, type:'lux', windows:['s'],
        furn:['bed2','wardrobe','table','lamp','radio','chest','rug','painting'],
        doors:[{to:'1-t2',side:'w',pos:0.5},{to:'1-108',side:'n',pos:0.62},{to:'1-102',side:'s',pos:0.5}] },
      { id:'1-101', name:'Номер 101', x:5, z:16, w:8, d:8, type:'room', windows:['s'],
        furn:['bed','wardrobe','chair','lamp','chest','plant'],
        doors:[{to:'1-zal',side:'w',pos:0.66},{to:'1-102',side:'e',pos:0.5}] },
      { id:'1-102', name:'Номер 102', x:17, z:16, w:8, d:8, type:'room', windows:['s'],
        furn:['bed','wardrobe','table','lamp','bookshelf'],
        doors:[{to:'1-101',side:'w',pos:0.5},{to:'1-106',side:'n',pos:0.5},{to:'1-103',side:'e',pos:0.5}] },
      { id:'1-t1', name:'Туалет', x:25, z:0, w:5, d:7, type:'toilet', windows:['e'],
        furn:['sink','toilet','mirror'],
        doors:[{to:'1-104',side:'s',pos:0.4}] },
      { id:'1-104', name:'Люкс 104', x:25, z:7, w:5, d:9, type:'lux', windows:['e'],
        furn:['bed2','wardrobe','lamp','radio','chest'],
        doors:[{to:'1-t1',side:'n',pos:0.4},{to:'1-103',side:'s',pos:0.5},{to:'1-108',side:'w',pos:0.44}] },
      { id:'1-103', name:'Номер 103', x:25, z:16, w:5, d:8, type:'room', windows:['e'],
        furn:['bed','wardrobe','lamp','chest'],
        doors:[{to:'1-104',side:'n',pos:0.5},{to:'1-102',side:'w',pos:0.5}] },
      { id:'1-st', name:'Лестница', x:13, z:0, w:4, d:8, type:'stairs', windows:[],
        furn:['lamp','plant'],
        doors:[{to:'1-107',side:'w',pos:0.5},{to:'1-108',side:'e',pos:0.5},{to:'1-t2',side:'s',pos:0.5}], up:'2-st' }
    ] },
    2: { name: 'Этаж 2', rooms: [
      { id:'2-t1', name:'Туалет', x:0, z:0, w:5, d:7, type:'toilet', windows:['w'],
        furn:['sink','toilet','mirror'],
        doors:[{to:'2-202',side:'e',pos:0.5},{to:'2-203',side:'s',pos:0.4}] },
      { id:'2-203', name:'Номер 203', x:0, z:7, w:5, d:9, type:'room', windows:['w'],
        furn:['bed','wardrobe','lamp','chest'],
        doors:[{to:'2-t1',side:'n',pos:0.4},{to:'2-204',side:'e',pos:0.5}] },
      { id:'2-202', name:'Люкс 202', x:5, z:0, w:8, d:8, type:'lux', windows:['n'],
        furn:['bed2','wardrobe','wardrobe','table','chair','lamp','gramophone','rug','painting'],
        doors:[{to:'2-t1',side:'w',pos:0.5},{to:'2-st',side:'e',pos:0.5}] },
      { id:'2-st', name:'Лестница', x:13, z:0, w:4, d:8, type:'stairs', windows:[],
        furn:['lamp','plant'],
        doors:[{to:'2-202',side:'w',pos:0.5},{to:'2-201',side:'e',pos:0.5},{to:'2-t2',side:'s',pos:0.5}], up:'3-st', down:'1-st' },
      { id:'2-201', name:'Люкс 201', x:17, z:0, w:8, d:8, type:'lux', windows:['n'],
        furn:['bed2','wardrobe','table','lamp','radio','chest','rug','mirror'],
        doors:[{to:'2-st',side:'w',pos:0.5},{to:'2-206',side:'s',pos:0.5},{to:'2-209',side:'e',pos:0.5}] },
      { id:'2-t2', name:'Туалет', x:13, z:8, w:4, d:8, type:'toilet', windows:[],
        furn:['sink','toilet','mirror'],
        doors:[{to:'2-st',side:'n',pos:0.5},{to:'2-205',side:'s',pos:0.5},{to:'2-206',side:'e',pos:0.5}] },
      { id:'2-206', name:'Номер 206', x:17, z:8, w:8, d:8, type:'room', windows:['s'],
        furn:['bed','wardrobe','table','lamp','bookshelf'],
        doors:[{to:'2-201',side:'n',pos:0.5},{to:'2-t2',side:'w',pos:0.5},{to:'2-207',side:'s',pos:0.5}] },
      { id:'2-209', name:'Номер 209', x:25, z:0, w:5, d:8, type:'room', windows:['e'],
        furn:['bed','wardrobe','lamp','chest'],
        doors:[{to:'2-201',side:'w',pos:0.5},{to:'2-208',side:'s',pos:0.5}] },
      { id:'2-204', name:'Номер 204', x:5, z:16, w:8, d:8, type:'room', windows:['s'],
        furn:['bed','wardrobe','chair','lamp','plant'],
        doors:[{to:'2-203',side:'w',pos:0.5},{to:'2-205',side:'e',pos:0.5}] },
      { id:'2-205', name:'Люкс 205', x:13, z:16, w:4, d:8, type:'lux', windows:[],
        furn:['bed2','wardrobe','lamp'],
        doors:[{to:'2-204',side:'w',pos:0.5},{to:'2-t2',side:'n',pos:0.5},{to:'2-207',side:'e',pos:0.5}] },
      { id:'2-207', name:'Номер 207', x:17, z:16, w:8, d:8, type:'room', windows:['s'],
        furn:['bed','wardrobe','table','lamp','chest'],
        doors:[{to:'2-206',side:'n',pos:0.5},{to:'2-205',side:'w',pos:0.5},{to:'2-208',side:'e',pos:0.5}] },
      { id:'2-208', name:'Люкс 208', x:25, z:16, w:5, d:8, type:'lux', windows:['e'],
        furn:['bed2','wardrobe','lamp','radio'],
        doors:[{to:'2-209',side:'n',pos:0.5},{to:'2-207',side:'w',pos:0.5}] }
    ] },
    3: { name: 'Этаж 3', rooms: [
      { id:'3-303', name:'Номер 303', x:0, z:0, w:5, d:9, type:'room', windows:['w'],
        furn:['bed','wardrobe','lamp','chest'],
        doors:[{to:'3-304',side:'s',pos:0.4},{to:'3-lux301',side:'e',pos:0.44}] },
      { id:'3-304', name:'Номер 304', x:0, z:9, w:5, d:7, type:'room', windows:['w'],
        furn:['bed','wardrobe','lamp'],
        doors:[{to:'3-303',side:'n',pos:0.4},{to:'3-rest',side:'e',pos:0.42}] },
      { id:'3-lux301', name:'Люкс 301', x:5, z:0, w:8, d:8, type:'lux', windows:['n'],
        furn:['bed2','wardrobe','wardrobe','table','chair','lamp','gramophone','chest','rug','mirror'],
        doors:[{to:'3-303',side:'w',pos:0.44},{to:'3-st',side:'e',pos:0.5},{to:'3-rest',side:'s',pos:0.5}] },
      { id:'3-st', name:'Лестница', x:13, z:0, w:4, d:8, type:'stairs', windows:[],
        furn:['lamp','plant'],
        doors:[{to:'3-lux301',side:'w',pos:0.5},{to:'3-lux302',side:'e',pos:0.5},{to:'3-t',side:'s',pos:0.5},{to:'3-attic',side:'n',pos:0.5}], down:'2-st' },
      { id:'3-t', name:'Туалет', x:13, z:8, w:4, d:8, type:'toilet', windows:[],
        furn:['sink','toilet','mirror'],
        doors:[{to:'3-st',side:'n',pos:0.5},{to:'3-rest',side:'s',pos:0.5}] },
      { id:'3-attic', name:'Чердак', x:13, z:-3, w:4, d:3, type:'attic', windows:[],
        furn:['chest','chest','lamp'],
        doors:[{to:'3-st',side:'s',pos:0.5}] },
      { id:'3-lux302', name:'Люкс 302', x:17, z:0, w:8, d:8, type:'lux', windows:['n'],
        furn:['bed2','wardrobe','table','lamp','radio','chest','rug','painting'],
        doors:[{to:'3-st',side:'w',pos:0.5},{to:'3-305',side:'e',pos:0.44},{to:'3-rest',side:'s',pos:0.5}] },
      { id:'3-305', name:'Номер 305', x:25, z:0, w:5, d:9, type:'room', windows:['e'],
        furn:['bed','wardrobe','lamp'],
        doors:[{to:'3-lux302',side:'w',pos:0.44},{to:'3-306',side:'s',pos:0.5}] },
      { id:'3-306', name:'Номер 306', x:25, z:9, w:5, d:7, type:'room', windows:['e'],
        furn:['bed','wardrobe','lamp','chest'],
        doors:[{to:'3-305',side:'n',pos:0.5},{to:'3-rest',side:'w',pos:0.42}] },
      { id:'3-rest', name:'Ресторан / Зал', x:5, z:16, w:20, d:8, type:'hall', windows:['s'],
        furn:['table','table','table','table','chair','chair','chair','chair','chair','counter','gramophone','lamp','lamp','rug','painting'],
        doors:[{to:'3-304',side:'w',pos:0.37},{to:'3-t',side:'n',pos:0.5},{to:'3-lux301',side:'n',pos:0.2},{to:'3-lux302',side:'n',pos:0.8},{to:'3-306',side:'e',pos:0.37},{to:'3-balc',side:'n',pos:0.5}] },
      { id:'3-balc', name:'Общий балкон', x:9, z:-6, w:12, d:6, type:'balcony', windows:['n','e','w'],
        furn:['chair','chair','lamp','plant'],
        doors:[{to:'3-rest',side:'s',pos:0.5}] }
    ] }
  }
};
const ALL_ROOMS = [];
for (const fk of Object.keys(MAP.floors)) for (const r of MAP.floors[fk].rooms) ALL_ROOMS.push({ r, floor: parseInt(fk) });

// ==================== ФИЗИКА ЗВУКА (Realitic Atmosphere) ====================
class Atmosphere {
  constructor() { this.loops = new Map(); }
  roomAt(x, z, floor) {
    const fl = MAP.floors[floor]; if (!fl) return null;
    return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
  }
  occlusion(from, to) {
    if (!Sfx.ctx) return { att: 1, oc: 0 };
    const dd = d2(from.x, from.z, to.x, to.z);
    let att = 1 / (1 + dd * 0.085);
    let oc = 0;
    if (from.floor !== to.floor) return { att: att * C.FLOOR_ATT, oc: 1 };
    const rF = this.roomAt(from.x, from.z, from.floor);
    const rT = this.roomAt(to.x, to.z, to.floor);
    if (rF && rT && rF.id !== rT.id) {
      const door = (rF.doors || []).find(x => x.to === rT.id);
      const st = door && Game1.doors.get(rF.id + '|' + rT.id);
      if (st && !st.closed) { att *= C.DOOR_ATT; oc = 0.5; }
      else { att *= C.WALL_ATT; oc = 1; }
    }
    return { att: clamp(att, 0.02, 1.2), oc };
  }
  playAt(id, pos, opts = {}) {
    if (!Sfx.ctx) return null;
    const lis = { x: Game1.player.x, z: Game1.player.z, floor: Game1.player.floor };
    const { att, oc } = this.occlusion(pos, lis);
    const vol = clamp((opts.volume ?? 1) * att, 0.001, 1.4);
    // буфер если есть, иначе тишина (процедурные звуки вызываются напрямую в Sfx)
    const ok = Sfx.buf(id, { x: pos.x, y: (pos.floor - 1) * 4 + 1.4, z: pos.z }, vol);
    const dd = d2(pos.x, pos.z, lis.x, lis.z);
    if (ok && dd > C.ECHO_MIN && !opts.noEcho && !opts.loop) {
      setTimeout(() => { try { Sfx.buf(id, { x: pos.x, y: (pos.floor - 1) * 4 + 1.4, z: pos.z }, vol * C.ECHO_GAIN * 0.7); } catch (e) {} }, C.ECHO_MS + dd * 4);
    }
    return ok ? true : null;
  }
  loop(id, pos, baseVol = 1) {
    const key = id + '@' + (pos.room || 'x');
    if (this.loops.has(key)) return;
    const eng = window.SoundsEngine;
    let src = null;
    try { if (eng?.loadedBuffers?.[id]) src = eng.play(id, { type: 'effects', loop: true, volume: 0.0001 }); } catch (e) {}
    if (src) this.loops.set(key, { src, pos, baseVol });
  }
  stopAllLoops() {
    const eng = window.SoundsEngine;
    for (const [, rec] of this.loops) { try { eng?.stop(rec.src); } catch (e) {} }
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
    this.fear = 0; this.fearTimer = 0; this.regenTimer = 0;
    this.beatPhase = 0; this.invuln = 0; this.speedMul = 1; this.speedTimer = 0;
    this.stamina = 100; this.running = false;
  }
  update(dt) {
    this.pulse = lerp(this.pulse, this.targetPulse, dt * 2.2);
    if (this.fear > 0) {
      this.fearTimer -= dt; this.speedTimer += dt;
      this.speedMul = Math.max(C.SPEED.fearMin, C.SPEED.fearBoost - C.SPEED.fearDecay * this.speedTimer);
      if (this.fearTimer <= 0) { this.fear = 0; this.targetPulse = C.PULSE.normal; this.cap = C.HP_MAX; this.regenTimer = C.REGEN_DELAY; }
    } else {
      this.speedMul = lerp(this.speedMul, C.SPEED.normal, dt * 2);
      if (this.regenTimer > 0) this.regenTimer -= dt;
      else if (this.hp < this.cap) {
        const before = this.hp;
        this.hp = Math.min(this.cap, this.hp + C.REGEN_RATE * dt);
        if (Math.floor(this.hp) > Math.floor(before) && Math.random() < 0.4) Sfx.buf('heal', null, 0.25);
      }
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running && this.hp > 0) { this.stamina = Math.max(0, this.stamina - 22 * dt); if (this.stamina <= 0) this.running = false; }
    else this.stamina = Math.min(100, this.stamina + 16 * dt);
    const bps = this.pulse / 60;
    this.beatPhase += dt * bps;
    if (this.beatPhase >= 1) {
      this.beatPhase -= 1;
      Sfx.heart(this.pulse > 100);
    }
  }
  takeDamage(amount) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - amount); this.invuln = C.INVULN; return true; }
  applyFear(level) {
    this.fear = level; this.fearTimer = C.REGEN_DELAY;
    this.targetPulse = level === 2 ? C.PULSE.heavy : C.PULSE.light;
    this.cap = level === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP;
    this.hp = Math.min(this.hp, this.cap);
    this.speedMul = C.SPEED.fearBoost; this.speedTimer = 0;
    Sfx.buf('heart_jump', null, 0.8);
  }
  getSpeed() { return this.speedMul * (this.running && this.stamina > 0 ? C.SPEED.run : 1); }
}

// ==================== ПРОЦЕДУРНЫЕ ТЕКСТУРЫ (ярче) ====================
function makeTex(scene, key, size, draw) {
  const t = new B.DynamicTexture(key, { width: size, height: size }, scene, true);
  const c = t.getContext();
  draw(c, size);
  t.update();
  t.uScale = 4; t.vScale = 4;
  t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
  return t;
}
function buildMaterials(scene) {
  const m = {};
  const std = (name, hex, opts = {}) => {
    const mm = new B.StandardMaterial(name, scene);
    mm.diffuseColor = B.Color3.FromHexString(hex);
    mm.specularColor = new B.Color3(opts.spec ?? 0.1, opts.spec ?? 0.1, opts.spec ?? 0.12);
    mm.specularPower = opts.power ?? 32;
    if (opts.emis) mm.emissiveColor = B.Color3.FromHexString(opts.emis);
    if (opts.alpha != null) mm.alpha = opts.alpha;
    if (opts.tex) mm.diffuseTexture = opts.tex;
    return mm;
  };
  const wallTex = makeTex(scene, 'wallTex', 256, (c, s) => {
    c.fillStyle = '#6a5544'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(150,118,92,.4)'; c.lineWidth = 2;
    for (let i = 0; i < s; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, s); c.stroke(); }
    c.fillStyle = 'rgba(120,95,72,.3)';
    for (let y = 0; y < s; y += 64) for (let x = 0; x < s; x += 64) { c.beginPath(); c.arc(x + 32, y + 32, 8, 0, 7); c.fill(); }
  });
  const wall2Tex = makeTex(scene, 'wall2Tex', 256, (c, s) => {
    c.fillStyle = '#7a6350'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(170,135,105,.35)'; c.lineWidth = 3;
    for (let i = 0; i < s; i += 48) { c.beginPath(); c.moveTo(0, i); c.lineTo(s, i); c.stroke(); }
  });
  const floorTex = makeTex(scene, 'floorTex', 256, (c, s) => {
    c.fillStyle = '#7a5c40'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(40,26,16,.5)'; c.lineWidth = 2;
    for (let i = 0; i < s; i += 42) { c.beginPath(); c.moveTo(0, i); c.lineTo(s, i); c.stroke(); }
    c.fillStyle = 'rgba(110,82,56,.22)';
    for (let i = 0; i < 200; i++) c.fillRect(Math.random() * s, Math.random() * s, 2, 6);
  });
  const carpetTex = makeTex(scene, 'carpetTex', 256, (c, s) => {
    c.fillStyle = '#8a2a38'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(210,170,110,.45)'; c.lineWidth = 4;
    c.strokeRect(12, 12, s - 24, s - 24); c.strokeRect(28, 28, s - 56, s - 56);
    c.fillStyle = 'rgba(150,40,52,.5)';
    for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(Math.random() * s, Math.random() * s, 4, 0, 7); c.fill(); }
  });
  const stoneTex = makeTex(scene, 'stoneTex', 256, (c, s) => {
    c.fillStyle = '#4a4a52'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(20,20,26,.6)'; c.lineWidth = 2;
    for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 48) c.strokeRect(x + (Math.floor(y / 32) % 2 ? 24 : 0), y, 48, 32);
  });
  const woodTex = makeTex(scene, 'woodTex', 256, (c, s) => {
    c.fillStyle = '#6a4528'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(40,24,12,.4)'; c.lineWidth = 1;
    for (let i = 0; i < s; i += 6) { c.beginPath(); c.moveTo(0, i + Math.sin(i) * 2); c.lineTo(s, i + Math.cos(i) * 2); c.stroke(); }
  });
  const woodDTex = makeTex(scene, 'woodDTex', 256, (c, s) => {
    c.fillStyle = '#46291a'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(22,13,7,.5)'; c.lineWidth = 1;
    for (let i = 0; i < s; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, s); c.stroke(); }
  });
  m.wall = std('wall', '#6a5544', { tex: wallTex });
  m.wall2 = std('wall2', '#7a6350', { tex: wall2Tex });
  m.floorW = std('floorW', '#7a5c40', { tex: floorTex });
  m.floorC = std('floorC', '#8a2a38', { tex: carpetTex });
  m.floorS = std('floorS', '#4a4a52', { tex: stoneTex });
  m.wood = std('wood', '#6a4528', { tex: woodTex });
  m.woodD = std('woodD', '#46291a', { tex: woodDTex });
  m.gold = std('gold', '#e0b85a', { spec: 0.8, emis: '#5a4418', power: 64 });
  m.cloth = std('cloth', '#9a2f38');
  m.sheet = std('sheet', '#e8dcc4');
  m.metal = std('metal', '#9a9aa2', { spec: 0.85, power: 96 });
  m.dark = std('dark', '#1a1620');
  m.lamp = std('lamp', '#fff0c8', { emis: '#ffb060' });
  m.boo = std('boo', '#f4faff', { emis: '#cdeaff', alpha: 0.9 });
  m.booMouth = std('booMouth', '#c0202a', { emis: '#7a0e14' });
  m.booTongue = std('booTongue', '#e07a86', { emis: '#5a2028' });
  m.booFang = std('booFang', '#ffffff', { emis: '#888' });
  m.booBrow = std('booBrow', '#3a3a5a', { emis: '#101020' });
  m.vol = std('vol', '#141018', { emis: '#0a0810' });
  m.volEye = std('volEye', '#000000', { emis: '#ff1414' });
  m.glass = std('glass', '#bcd8e8', { alpha: 0.34, spec: 0.9, power: 128 });
  m.sky = std('sky', '#1a2038', { emis: '#2a3458' });
  m.tv = std('tv', '#1a1a22', { emis: '#334' });
  m.rug = std('rug', '#7a2c3c', { tex: carpetTex });
  m.book = std('book', '#9a7248');
  m.plant = std('plant', '#3a7a3a');
  m.frame = std('frame', '#5a4228');
  m.paint = std('paint', '#7a6488', { emis: '#241a30' });
  m.mirror = std('mirror', '#dceaf2', { spec: 0.95, emis: '#334', power: 128 });
  return m;
}

// ==================== МЕБЕЛЬ (детально, ярче) ====================
function furnitureFactories(Bb, scene, m, interactables, lights) {
  const box = (nm, w, h, d, mat, x, y, z, p, ry) => {
    const b = Bb.MeshBuilder.CreateBox(nm, { width: w, height: h, depth: d }, scene);
    b.material = mat; b.position.set(x, y, z); if (p) b.parent = p; if (ry) b.rotation.y = ry;
    b.receiveShadows = true; return b;
  };
  const cyl = (nm, dt, dh, h, mat, x, y, z, p, t = 12) => {
    const c = Bb.MeshBuilder.CreateCylinder(nm, { diameterTop: dt, diameterBottom: dh, height: h, tessellation: t }, scene);
    c.material = mat; c.position.set(x, y, z); if (p) c.parent = p; return c;
  };
  const sph = (nm, d, mat, x, y, z, p) => {
    const s = Bb.MeshBuilder.CreateSphere(nm, { diameter: d, segments: 10 }, scene);
    s.material = mat; s.position.set(x, y, z); if (p) s.parent = p; return s;
  };
  const grp = (nm, p, x, z, ry) => { const g = new Bb.TransformNode(nm, scene); g.parent = p; g.position.set(x, 0, z); g.rotation.y = ry || 0; return g; };
  return {
    bed(r, p, x, z, ry) {
      const g = grp('bed', p, x, z, ry);
      box('bf', 2.1, 0.35, 1.3, m.woodD, 0, 0.18, 0, g);
      box('bm', 2.0, 0.22, 1.2, m.sheet, 0, 0.45, 0, g);
      box('bb', 1.4, 0.1, 1.24, m.cloth, -0.25, 0.58, 0, g);
      box('bp', 0.45, 0.14, 0.9, m.sheet, 0.75, 0.62, 0, g);
      box('bh', 0.12, 0.9, 1.3, m.wood, 1.05, 0.5, 0, g);
      for (const [lx, lz] of [[-0.95, -0.55], [-0.95, 0.55], [0.95, -0.55], [0.95, 0.55]]) cyl('bl', 0.1, 0.1, 0.2, m.woodD, lx, 0.05, lz, g, 8);
    },
    bed2(r, p, x, z, ry) {
      const g = grp('bed2', p, x, z, ry);
      box('bf', 2.4, 0.35, 1.7, m.woodD, 0, 0.18, 0, g);
      box('bm', 2.3, 0.22, 1.6, m.sheet, 0, 0.45, 0, g);
      box('bb', 1.6, 0.1, 1.64, m.cloth, -0.3, 0.58, 0, g);
      box('bp1', 0.45, 0.14, 0.7, m.sheet, 0.85, 0.62, -0.4, g);
      box('bp2', 0.45, 0.14, 0.7, m.sheet, 0.85, 0.62, 0.4, g);
      box('bh', 0.14, 1.1, 1.7, m.wood, 1.2, 0.6, 0, g);
      box('hcap', 0.2, 0.1, 1.8, m.gold, 1.2, 1.18, 0, g);
    },
    wardrobe(r, p, x, z, ry) {
      const g = grp('ward', p, x, z, ry);
      box('wb', 1.1, 2.2, 0.6, m.wood, 0, 1.1, 0, g);
      const dl = box('wdl', 0.52, 2.0, 0.06, m.woodD, -0.27, 1.1, 0.33, g);
      const dr = box('wdr', 0.52, 2.0, 0.06, m.woodD, 0.27, 1.1, 0.33, g);
      dl.setPivotPoint(new Bb.Vector3(0.26, 0, 0)); dr.setPivotPoint(new Bb.Vector3(-0.26, 0, 0));
      cyl('wh1', 0.05, 0.05, 0.18, m.gold, -0.08, 1.1, 0.38, g, 6);
      cyl('wh2', 0.05, 0.05, 0.18, m.gold, 0.08, 1.1, 0.38, g, 6);
      box('wc', 1.3, 0.1, 0.8, m.gold, 0, 2.35, 0, g);
      box('wsh', 1.0, 0.05, 0.5, m.woodD, 0, 1.4, 0, g);
      interactables.push({ kind: 'wardrobe', node: g, doors: [dl, dr], open: 0, target: 0, x, z, room: r.id, coins: rndi(1, 3), looted: false });
    },
    chest(r, p, x, z, ry) {
      const g = grp('chest', p, x, z, ry);
      box('cb', 0.9, 0.45, 0.55, m.woodD, 0, 0.24, 0, g);
      const lid = box('cl', 0.94, 0.16, 0.58, m.wood, 0, 0.55, 0, g);
      lid.setPivotPoint(new Bb.Vector3(0, -0.08, -0.29));
      box('cb1', 0.95, 0.06, 0.56, m.metal, 0, 0.3, 0, g);
      box('cb2', 0.95, 0.06, 0.56, m.metal, 0, 0.12, 0, g);
      box('clk', 0.12, 0.14, 0.06, m.gold, 0, 0.42, 0.29, g);
      interactables.push({ kind: 'chest', node: g, lid, open: 0, target: 0, x, z, room: r.id, coins: rndi(1, 4), looted: false });
    },
    table(r, p, x, z, ry) {
      const g = grp('table', p, x, z, ry);
      box('tt', 1.2, 0.08, 0.8, m.wood, 0, 0.76, 0, g);
      box('tsk', 1.0, 0.04, 0.6, m.woodD, 0, 0.7, 0, g);
      for (const [lx, lz] of [[-0.5, -0.3], [-0.5, 0.3], [0.5, -0.3], [0.5, 0.3]]) box('tl', 0.09, 0.74, 0.09, m.woodD, lx, 0.37, lz, g);
    },
    chair(r, p, x, z, ry) {
      const g = grp('chair', p, x, z, ry);
      box('cs', 0.45, 0.06, 0.45, m.wood, 0, 0.45, 0, g);
      box('cu', 0.42, 0.08, 0.42, m.cloth, 0, 0.5, 0, g);
      box('cbk', 0.45, 0.6, 0.06, m.wood, 0, 0.78, -0.2, g);
      for (const [lx, lz] of [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]]) box('clg', 0.06, 0.44, 0.06, m.woodD, lx, 0.22, lz, g);
    },
    lamp(r, p, x, z, ry) {
      const g = grp('lamp', p, x, z, ry);
      cyl('lb', 0.3, 0.34, 0.06, m.metal, 0, 0.03, 0, g, 10);
      cyl('lp', 0.06, 0.06, 1.5, m.metal, 0, 0.78, 0, g, 8);
      cyl('ls', 0.3, 0.6, 0.4, m.lamp, 0, 1.65, 0, g, 14);
      const li = new Bb.PointLight('lampL' + Math.random(), new Bb.Vector3(x, 1.55, z), scene);
      li.diffuse = new Bb.Color3(1, 0.82, 0.55); li.intensity = 1.1; li.range = 9; lights.push(li);
    },
    gramophone(r, p, x, z, ry) {
      const g = grp('gram', p, x, z, ry);
      box('gb', 0.7, 0.35, 0.55, m.woodD, 0, 0.18, 0, g);
      const horn = cyl('gh', 0.7, 0.12, 0.7, m.gold, 0.1, 0.7, 0, g, 14);
      horn.rotation.z = -0.5;
      cyl('gd', 0.4, 0.4, 0.03, m.dark, -0.1, 0.38, 0, g, 16);
      box('gar', 0.04, 0.3, 0.04, m.metal, 0.05, 0.5, 0.1, g);
      interactables.push({ kind: 'gramophone', node: g, x, z, room: r.id, playing: false, src: null });
    },
    radio(r, p, x, z, ry) {
      const g = grp('radio', p, x, z, ry);
      box('rb', 0.6, 0.4, 0.3, m.wood, 0, 0.2, 0, g);
      box('rf', 0.5, 0.28, 0.02, m.dark, 0, 0.22, 0.16, g);
      cyl('rk', 0.08, 0.08, 0.05, m.gold, 0.15, 0.22, 0.18, g, 8);
      cyl('rk2', 0.08, 0.08, 0.05, m.gold, -0.15, 0.22, 0.18, g, 8);
      box('rg', 0.4, 0.02, 0.02, m.metal, 0, 0.36, 0.16, g);
      interactables.push({ kind: 'radio', node: g, x, z, room: r.id, playing: false, src: null });
    },
    counter(r, p, x, z, ry) {
      const g = grp('counter', p, x, z, ry);
      box('cb1', 2.2, 1.0, 0.6, m.woodD, 0, 0.5, 0, g);
      box('ct', 2.4, 0.08, 0.8, m.wood, 0, 1.04, 0, g);
      box('cf', 2.2, 0.6, 0.05, m.wood, 0, 0.5, 0.31, g);
    },
    sink(r, p, x, z, ry) {
      const g = grp('sink', p, x, z, ry);
      box('sc', 0.7, 0.8, 0.5, m.wood, 0, 0.4, 0, g);
      box('sb', 0.7, 0.2, 0.5, m.glass, 0, 0.85, 0, g);
      cyl('st', 0.05, 0.05, 0.25, m.metal, 0, 1.05, -0.15, g, 8);
    },
    toilet(r, p, x, z, ry) {
      const g = grp('toilet', p, x, z, ry);
      box('tb', 0.45, 0.4, 0.6, m.sheet, 0, 0.2, 0.1, g);
      box('tt', 0.45, 0.5, 0.25, m.sheet, 0, 0.45, -0.3, g);
      cyl('tl', 0.06, 0.06, 0.1, m.metal, 0, 0.72, -0.3, g, 6);
    },
    bookshelf(r, p, x, z, ry) {
      const g = grp('shelf', p, x, z, ry);
      box('sbk', 1.4, 2.0, 0.4, m.woodD, 0, 1.0, 0, g);
      for (let y = 0.4; y < 1.9; y += 0.5) {
        box('sh', 1.3, 0.04, 0.38, m.wood, 0, y, 0, g);
        for (let bx = -0.55; bx < 0.55; bx += 0.12) {
          const h = rnd(0.25, 0.4);
          box('bk', 0.1, h, 0.3, Math.random() < 0.5 ? m.book : m.cloth, bx, y + h / 2 + 0.02, 0, g);
        }
      }
    },
    painting(r, p, x, z, ry) {
      const g = grp('paint', p, x, z, ry);
      box('pf', 0.9, 0.7, 0.06, m.frame, 0, 1.7, 0, g);
      box('pc', 0.78, 0.58, 0.02, m.paint, 0, 1.7, 0.04, g);
    },
    mirror(r, p, x, z, ry) {
      const g = grp('mirror', p, x, z, ry);
      box('mf', 0.8, 1.2, 0.06, m.frame, 0, 1.5, 0, g);
      box('mg', 0.68, 1.08, 0.02, m.mirror, 0, 1.5, 0.04, g);
    },
    rug(r, p, x, z, ry) {
      const g = grp('rug', p, x, z, ry);
      box('rg', 2.0, 0.03, 1.4, m.rug, 0, 0.02, 0, g);
    },
    plant(r, p, x, z, ry) {
      const g = grp('plant', p, x, z, ry);
      cyl('pot', 0.3, 0.4, 0.4, m.woodD, 0, 0.2, 0, g, 10);
      sph('leaf', 0.5, m.plant, 0, 0.7, 0, g);
      sph('leaf2', 0.35, m.plant, 0.15, 0.9, 0.1, g);
      sph('leaf3', 0.3, m.plant, -0.15, 0.85, -0.1, g);
    },
    tv(r, p, x, z, ry) {
      const g = grp('tv', p, x, z, ry);
      box('tvb', 1.4, 1.1, 0.25, m.woodD, 0, 0.7, 0, g);
      const scr = box('tvs', 1.2, 0.85, 0.03, m.tv, 0, 0.75, 0.14, g);
      box('tvd', 1.5, 0.1, 0.4, m.woodD, 0, 0.1, 0, g);
      interactables.push({ kind: 'tv', node: g, screen: scr, x, z, room: r.id, video: null });
    }
  };
}

// ==================== СБОРКА МИРА ====================
function buildWorld(Bb, scene, mats, quality) {
  const root = new Bb.TransformNode('world', scene);
  const interactables = [];
  const lights = [];
  const doors = new Map();
  const windows = [];
  const F = furnitureFactories(Bb, scene, mats, interactables, lights);
  const BUILD = {
    bed: F.bed, bed2: F.bed2, wardrobe: F.wardrobe, chest: F.chest, table: F.table, chair: F.chair,
    lamp: F.lamp, gramophone: F.gramophone, radio: F.radio, counter: F.counter, sink: F.sink,
    toilet: F.toilet, bookshelf: F.bookshelf, painting: F.painting, mirror: F.mirror, rug: F.rug,
    plant: F.plant, tv: F.tv
  };
  const box = (nm, w, h, d, mat, x, y, z, p, ry) => {
    const b = Bb.MeshBuilder.CreateBox(nm, { width: w, height: h, depth: d }, scene);
    b.material = mat; b.position.set(x, y, z); if (p) b.parent = p; if (ry) b.rotation.y = ry;
    b.receiveShadows = true; b.checkCollisions = true; return b;
  };
  const WALL_H = 3.2;
  for (const fk of Object.keys(MAP.floors)) {
    const floor = MAP.floors[fk];
    const yBase = (parseInt(fk) - 1) * 4;
    for (const r of floor.rooms) {
      const g = new Bb.TransformNode('room' + r.id, scene); g.parent = root; g.position.y = yBase;
      const fm = r.type === 'lux' ? mats.floorC : (r.type === 'toilet' || r.type === 'balcony' || r.type === 'attic' || r.type === 'stairs') ? mats.floorS : mats.floorW;
      box('fl', r.w, 0.2, r.d, fm, r.x + r.w / 2, -0.1, r.z + r.d / 2, g);
      if (r.type !== 'balcony') box('cl', r.w, 0.15, r.d, mats.wall2, r.x + r.w / 2, WALL_H + 0.07, r.z + r.d / 2, g);
      const wm = r.type === 'hall' ? mats.wall2 : mats.wall;
      const openings = (r.doors || []).map(d => ({ side: d.side, pos: d.pos }));
      const segs = (fixed, a, b, side) => {
        const os = openings.filter(o => o.side === side).map(o => o.pos).sort((p, q) => p - q);
        let cur = a;
        for (const o of os) {
          const op = a + o.pos * (b - a);
          if (op - 0.6 > cur) {
            if (side === 'n' || side === 's') box('w', op - cur, WALL_H, 0.25, wm, (cur + op) / 2, WALL_H / 2, fixed, g);
            else box('w', 0.25, WALL_H, op - cur, wm, fixed, WALL_H / 2, (cur + op) / 2, g);
          }
          cur = op + 0.6;
        }
        if (b > cur) {
          if (side === 'n' || side === 's') box('w', b - cur, WALL_H, 0.25, wm, (cur + b) / 2, WALL_H / 2, fixed, g);
          else box('w', 0.25, WALL_H, b - cur, wm, fixed, WALL_H / 2, (cur + b) / 2, g);
        }
      };
      if (r.type !== 'balcony') {
        segs(r.x, r.z, r.z + r.d, 'w'); segs(r.x + r.w, r.z, r.z + r.d, 'e');
        segs(r.z, r.x, r.x + r.w, 'n'); segs(r.z + r.d, r.x, r.x + r.w, 's');
      } else {
        box('rn', r.w, 0.9, 0.12, mats.woodD, r.x + r.w / 2, 0.45, r.z, g);
        box('re', 0.12, 0.9, r.d, mats.woodD, r.x + r.w, 0.45, r.z + r.d / 2, g);
        box('rw', 0.12, 0.9, r.d, mats.woodD, r.x, 0.45, r.z + r.d / 2, g);
      }
      for (const wn of (r.windows || [])) {
        const wx = wn === 'w' ? r.x : wn === 'e' ? r.x + r.w : r.x + r.w / 2;
        const wz = wn === 'n' ? r.z : wn === 's' ? r.z + r.d : r.z + r.d / 2;
        const horiz = wn === 'n' || wn === 's';
        box('wf', horiz ? 1.4 : 0.16, 1.2, horiz ? 0.16 : 1.4, mats.woodD, wx, 1.7, wz, g);
        box('wg', horiz ? 1.3 : 0.06, 1.1, horiz ? 0.06 : 1.3, mats.glass, wx, 1.7, wz, g);
        const sky = box('sky', horiz ? 3 : 0.2, 2.4, horiz ? 0.2 : 3, mats.sky,
          wx + (wn === 'w' ? -1.6 : wn === 'e' ? 1.6 : 0), 1.7,
          wz + (wn === 'n' ? -1.6 : wn === 's' ? 1.6 : 0), g);
        sky.checkCollisions = false; sky.isPickable = false;
        windows.push({ x: wx, z: wz, floor: parseInt(fk), side: wn, mesh: sky });
      }
      const spots = [];
      if (r.type === 'room' || r.type === 'lux') {
        spots.push({ x: r.x + r.w - 1.4, z: r.z + 1.2, ry: 0 }, { x: r.x + r.w - 1.4, z: r.z + r.d - 1.2, ry: Math.PI },
          { x: r.x + 1.2, z: r.z + 1.0, ry: Math.PI / 2 }, { x: r.x + 1.2, z: r.z + r.d - 1.0, ry: -Math.PI / 2 },
          { x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + r.w / 2 + 1.2, z: r.z + r.d / 2, ry: 0 },
          { x: r.x + r.w / 2 - 1.2, z: r.z + 0.6, ry: 0 }, { x: r.x + 0.6, z: r.z + r.d / 2, ry: Math.PI / 2 });
      } else if (r.type === 'hall') {
        for (let i = 0; i < 6; i++) spots.push({ x: r.x + 1 + (i % 3) * 3.4, z: r.z + 2 + Math.floor(i / 3) * 4, ry: 0 });
        for (let i = 0; i < 5; i++) spots.push({ x: r.x + 2 + i * 4.2, z: r.z + r.d - 2, ry: Math.PI });
        spots.push({ x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + 1, z: r.z + 1, ry: 0 });
      } else if (r.type === 'toilet') spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 }, { x: r.x + r.w / 2, z: r.z + r.d - 1, ry: Math.PI }, { x: r.x + 0.6, z: r.z + r.d / 2, ry: Math.PI / 2 });
      else if (r.type === 'attic') spots.push({ x: r.x + 1, z: r.z + 1, ry: 0 }, { x: r.x + 3, z: r.z + 1, ry: Math.PI }, { x: r.x + 2, z: r.z + 2, ry: 0 });
      else if (r.type === 'balcony') spots.push({ x: r.x + 2, z: r.z + 2, ry: 0 }, { x: r.x + r.w - 2, z: r.z + 2, ry: Math.PI }, { x: r.x + r.w / 2, z: r.z + 1, ry: 0 });
      else if (r.type === 'stairs') spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 }, { x: r.x + 0.6, z: r.z + r.d - 1, ry: Math.PI / 2 });
      (r.furn || []).forEach((f, i) => {
        const sp = spots[i % spots.length]; if (!sp || !BUILD[f]) return;
        BUILD[f](r, g, sp.x, sp.z, sp.ry);
      });
    }
    for (const r of floor.rooms) {
      for (const d of (r.doors || [])) {
        const key = r.id + '|' + d.to;
        if (doors.has(key)) continue;
        const horiz = d.side === 'n' || d.side === 's';
        const dx = horiz ? r.x + d.pos * r.w : (d.side === 'w' ? r.x : r.x + r.w);
        const dz = horiz ? (d.side === 'n' ? r.z : r.z + r.d) : r.z + d.pos * r.d;
        const dg = new Bb.TransformNode('door' + key, scene); dg.parent = root; dg.position.set(dx, yBase, dz);
        const panel = box('dp', horiz ? 1.2 : 0.1, WALL_H - 0.4, horiz ? 0.1 : 1.2, mats.woodD, 0, (WALL_H - 0.4) / 2, 0, dg);
        panel.setPivotPoint(new Bb.Vector3(horiz ? -0.6 : 0, 0, horiz ? 0 : -0.6));
        box('dk', 0.07, 0.07, 0.07, mats.gold, horiz ? 0.5 : 0.08, 1.1, horiz ? 0.08 : 0.5, dg);
        box('dpl', horiz ? 1.0 : 0.06, 1.2, horiz ? 0.06 : 1.0, mats.wood, 0, 1.0, horiz ? 0.06 : 0, dg);
        panel.isPickable = true; panel.metadata = { type: 'door', key };
        doors.set(key, { closed: true, locked: Math.random() < 0.22, mesh: panel, node: dg, angle: 0, target: 0, room: r.id, to: d.to, horiz });
      }
    }
  }
  return { root, interactables, lights, doors, windows };
}

// ==================== МОНЕТЫ / КЛЮЧИ ====================
class Coin {
  constructor(Bb, scene, x, z, floor, mat) {
    this.floor = floor; this.collected = false; this.sleep = false; this.sleepT = 0;
    this.x = x; this.y = 0.7; this.z = z;
    this.vx = rnd(-1.6, 1.6); this.vy = rnd(2.4, 4.4); this.vz = rnd(-1.6, 1.6);
    this.mesh = Bb.MeshBuilder.CreateCylinder('coin', { diameter: 0.22, height: 0.04, tessellation: 14 }, scene);
    this.mesh.material = mat; this.mesh.isPickable = false;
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
        if (this.sleepT > C.SLEEP_T) { this.sleep = true; game.atm.playAt('coin', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.35, noEcho: true }); }
      } else this.sleepT = 0;
    }
    if (this.mesh) { this.mesh.position.set(this.x, this.y + 0.02, this.z); this.mesh.rotation.y += dt * 3; }
  }
}
class KeyItem {
  constructor(Bb, scene, x, z, floor, mat) {
    this.floor = floor; this.collected = false; this.x = x; this.z = z;
    this.mesh = Bb.MeshBuilder.CreateBox('key', { width: 0.32, height: 0.05, depth: 0.12 }, scene);
    this.mesh.material = mat; this.mesh.isPickable = true; this.mesh.metadata = { type: 'key', ref: this };
    this.mesh.position.set(x, (floor - 1) * 4 + 0.15, z);
    this.bob = rnd(0, 6);
  }
  update(dt) {
    if (this.collected || !this.mesh) return;
    this.bob += dt * 3;
    this.mesh.position.y = (this.floor - 1) * 4 + 0.15 + Math.sin(this.bob) * 0.05;
    this.mesh.rotation.y += dt * 2;
  }
}

// ==================== БУ — модель по референсу + ИИ =========================
// Круглое тело, брови-дуги, миндалевидные глаза, красный рот с клыками и языком,
// руки-крылышки. ИИ: idle-дрейф; фонарь в конусе взгляда = stun (заморозка);
// тьма/не смотрим = chase; выход игрока из комнаты = frozen; всасывание.
class Boo {
  constructor(Bb, scene, mats, id, room, floor) {
    this.id = id; this.room = room; this.floor = floor;
    const r = MAP.floors[floor].rooms.find(x => x.id === room);
    this.cx = r.x + r.w / 2; this.cz = r.z + r.d / 2; this.bounds = r;
    this.x = this.cx; this.z = this.cz; this.y = 1.4;
    this.hp = rnd(...C.BOO_HP); this.maxHp = this.hp;
    this.state = 'idle'; this.chaseT = 0; this.voiceT = rnd(...C.BOO_VOICE);
    this.suckT = 0; this.stunT = 0; this.wobble = rnd(0, 6.28); this.spin = 0;
    this.driftA = rnd(0, 6.28); this.driftR = rnd(0.8, Math.min(r.w, r.d) / 2 - 0.6);
    const g = new Bb.TransformNode('boo' + id, scene);
    // тело — приплюснутая сфера
    const body = Bb.MeshBuilder.CreateSphere('bb', { diameterX: 1.0, diameterY: 0.95, diameterZ: 0.95, segments: 16 }, scene);
    body.material = mats.boo; body.parent = g;
    // юбка снизу (мягкий конус, НЕ капля — короткий и широкий)
    const skirt = Bb.MeshBuilder.CreateCylinder('bsk', { diameterTop: 0.9, diameterBottom: 0.3, height: 0.5, tessellation: 16 }, scene);
    skirt.material = mats.boo; skirt.position.y = -0.55; skirt.parent = g;
    // руки-крылышки
    [-1, 1].forEach(s => {
      const arm = Bb.MeshBuilder.CreateSphere('ba' + s, { diameterX: 0.4, diameterY: 0.22, diameterZ: 0.26, segments: 10 }, scene);
      arm.material = mats.boo; arm.position.set(s * 0.55, -0.05, 0); arm.rotation.z = s * 0.3; arm.parent = g;
    });
    // брови-дуги (нависают, злые)
    [-1, 1].forEach(s => {
      const brow = Bb.MeshBuilder.CreateBox('brw' + s, { width: 0.3, height: 0.05, depth: 0.06 }, scene);
      brow.material = mats.booBrow; brow.position.set(s * 0.18, 0.28, 0.42); brow.rotation.z = s * 0.5; brow.parent = g;
    });
    // глаза — чёрные миндалевидные
    [-1, 1].forEach(s => {
      const eye = Bb.MeshBuilder.CreateSphere('eye' + s, { diameterX: 0.12, diameterY: 0.2, diameterZ: 0.1, segments: 10 }, scene);
      eye.material = mats.dark; eye.position.set(s * 0.18, 0.12, 0.44); eye.parent = g;
    });
    // рот — красный открытый
    const mouth = Bb.MeshBuilder.CreateSphere('mo', { diameterX: 0.5, diameterY: 0.42, diameterZ: 0.2, segments: 12 }, scene);
    mouth.material = mats.booMouth; mouth.position.set(0, -0.18, 0.4); mouth.parent = g;
    // клыки
    [-1, 1].forEach(s => {
      const fang = Bb.MeshBuilder.CreateCylinder('fang' + s, { height: 0.16, diameterTop: 0, diameterBottom: 0.09, tessellation: 6 }, scene);
      fang.material = mats.booFang; fang.position.set(s * 0.12, -0.02, 0.46); fang.rotation.x = Math.PI; fang.parent = g;
    });
    // язык
    const tongue = Bb.MeshBuilder.CreateSphere('tg', { diameterX: 0.26, diameterY: 0.12, diameterZ: 0.16, segments: 8 }, scene);
    tongue.material = mats.booTongue; tongue.position.set(0, -0.34, 0.44); tongue.parent = g;
    this.mesh = g;
    this.parts = { body, skirt, mouth };
  }
  inRoom(x, z) { const r = this.bounds; return x >= r.x + 0.3 && x <= r.x + r.w - 0.3 && z >= r.z + 0.3 && z <= r.z + r.d - 0.3; }
  update(dt, p, game) {
    if (this.state === 'captured') { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    this.wobble += dt * 3;
    const dd = d2(this.x, this.z, p.x, p.z);
    const sameFloor = p.floor === this.floor;
    const sameRoom = sameFloor && game.roomAt(p.x, p.z, p.floor)?.id === this.room;
    // смотрит ли фонарь на Бу (конус взгляда)
    let lit = false;
    if (p.flashlightOn && sameFloor) {
      const ang = Math.atan2(this.x - p.x, this.z - p.z);
      let diff = Math.abs(((ang - p.yaw) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      lit = diff < 0.6 && dd < C.BOO_FREEZE_D && sameRoom;
    }
    if (this.mesh) {
      this.mesh.position.set(this.x, this.y + Math.sin(this.wobble) * 0.12, this.z);
      this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
    }
    // тряска при stun
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.mesh) this.mesh.rotation.z = Math.sin(this.stunT * 26) * 0.18;
      if (this.stunT <= 0 && this.state === 'stunned') { this.state = sameRoom ? 'chase' : 'idle'; if (this.mesh) this.mesh.rotation.z = 0; }
    }
    switch (this.state) {
      case 'idle':
        // дрейф по комнате
        this.driftA += dt * 0.6;
        const tx = this.cx + Math.cos(this.driftA) * this.driftR;
        const tz = this.cz + Math.sin(this.driftA * 0.8) * this.driftR;
        if (this.inRoom(tx, tz)) { this.x = lerp(this.x, tx, dt * 1.5); this.z = lerp(this.z, tz, dt * 1.5); }
        if (lit) { this.state = 'stunned'; this.stunT = C.BOO_STUN; game.atm.playAt('boo_' + rndi(1, 7), { x: this.x, z: this.z, floor: this.floor }, { volume: 0.7 }); }
        else if (sameRoom && dd < C.BOO_AGRO && !p.flashlightOn) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); }
        break;
      case 'chase':
        this.chaseT += dt;
        if (lit) { this.state = 'stunned'; this.stunT = C.BOO_STUN; break; }
        if (!sameRoom) { this.state = 'frozen'; game.stopDanger(); break; }
        const ang = Math.atan2(p.z - this.z, p.x - this.x) + rnd(-0.8, 0.8);
        const sp = 2.5 * dt;
        const nx = this.x + Math.cos(ang) * sp, nz = this.z + Math.sin(ang) * sp;
        if (this.inRoom(nx, nz)) { this.x = nx; this.z = nz; }
        else { const a2 = ang + (Math.random() < 0.5 ? 1.3 : -1.3);
          const tx2 = this.x + Math.cos(a2) * sp, tz2 = this.z + Math.sin(a2) * sp;
          if (this.inRoom(tx2, tz2)) { this.x = tx2; this.z = tz2; } }
        this.voiceT -= dt;
        if (this.voiceT <= 0) { this.voiceT = rnd(...C.BOO_VOICE); game.atm.playAt('boo_' + rndi(1, 7), { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        if (this.chaseT > rnd(...C.BOO_CHASE_ESC) && dd > 6) { this.escape(game); break; }
        if (dd < 2.8 && p.vacuumOn && this.stunT > 0) { this.state = 'suck'; this.suckT = 0; game.atm.playAt('boo_suck', { x: this.x, z: this.z, floor: this.floor }, { volume: 1 }); }
        if (dd < 1.4 && p.health.invuln <= 0) { if (p.health.takeDamage(C.BOO_HIT)) { game.onDamage(); p.health.applyFear(1); } }
        break;
      case 'stunned':
        if (!sameRoom) { this.state = 'frozen'; game.stopDanger(); break; }
        if (dd < 2.8 && p.vacuumOn) { this.state = 'suck'; this.suckT = 0; game.atm.playAt('boo_suck', { x: this.x, z: this.z, floor: this.floor }, { volume: 1 }); }
        break;
      case 'frozen':
        // замёрз на месте (игрок вышел из комнаты) — не двигается, ждёт
        if (sameRoom && !lit && dd < C.BOO_AGRO) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); }
        break;
      case 'suck': this.updateSuck(dt, p, game); break;
    }
  }
  updateSuck(dt, p, game) {
    const pull = game.suckPull;
    this.spin += dt * (4 + pull * 8);
    if (this.mesh) { this.mesh.rotation.y = this.spin; this.mesh.scaling.setScalar(Math.max(0.12, this.hp / this.maxHp)); }
    if (pull > 0.12) {
      this.hp -= lerp(C.SUCK_DMG[0], C.SUCK_DMG[1], pull) * dt;
      this.x = lerp(this.x, p.x, dt * 1.4); this.z = lerp(this.z, p.z, dt * 1.4);
      if (this.hp <= 0) { this.state = 'captured'; game.booCaptured(this); return; }
    } else {
      const ang = Math.atan2(this.z - p.z, this.x - p.x);
      p.x += Math.cos(ang) * 0.9 * dt; p.z += Math.sin(ang) * 0.9 * dt;
      p.health.hp = Math.max(0, p.health.hp - C.SUCK_PLAYER_DPS * dt);
      game.onDamageSoft();
      this.suckT += dt;
      const nearWall = !this.inRoom(this.x + Math.cos(ang) * 0.6, this.z + Math.sin(ang) * 0.6);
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
  escape(game) { this.state = 'idle'; this.suckT = 0; if (this.mesh) this.mesh.scaling.setScalar(1); game.stopDanger(); game.atm.playAt('boo_vanish', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.8 }); }
}

// ==================== ВОЛАНД ====================
class Voland {
  constructor(Bb, scene, mats) {
    this.floor = 3; this.x = 12; this.z = 12; this.state = 'patrol';
    this.target = null; this.lastSeen = null; this.memT = 0; this.chaseT = 0;
    this.doorT = 0; this.spawned = false; this.flankT = 0; this.curRoom = '3-st';
    const g = new Bb.TransformNode('voland', scene);
    const body = Bb.MeshBuilder.CreateCylinder('vb', { diameterTop: 0.6, diameterBottom: 1.0, height: 1.9, tessellation: 14 }, scene); body.material = mats.vol; body.position.y = 0.95; body.parent = g;
    const head = Bb.MeshBuilder.CreateSphere('vh', { diameter: 0.5, segments: 12 }, scene); head.material = mats.vol; head.position.y = 2.1; head.parent = g;
    const hat = Bb.MeshBuilder.CreateCylinder('vht', { diameter: 0.55, height: 0.5, tessellation: 12 }, scene); hat.material = mats.vol; hat.position.y = 2.5; hat.parent = g;
    const brim = Bb.MeshBuilder.CreateCylinder('vbr', { diameter: 0.9, height: 0.06, tessellation: 14 }, scene); brim.material = mats.vol; brim.position.y = 2.3; brim.parent = g;
    const e1 = Bb.MeshBuilder.CreateSphere('ve1', { diameter: 0.1 }, scene); e1.material = mats.volEye; e1.position.set(-0.12, 2.15, 0.22); e1.parent = g;
    const e2 = Bb.MeshBuilder.CreateSphere('ve2', { diameter: 0.1 }, scene); e2.material = mats.volEye; e2.position.set(0.12, 2.15, 0.22); e2.parent = g;
    this.mesh = g; this.mesh.setEnabled(false);
  }
  pickTarget(game) {
    const fls = Object.keys(MAP.floors).map(Number);
    this.floor = pick(fls);
    const rooms = MAP.floors[this.floor].rooms;
    const r = pick(rooms);
    this.target = { x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.id };
    this.curRoom = r.id;
    this.x = this.target.x; this.z = this.target.z;
  }
  update(dt, p, game) {
    if (!this.spawned) { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    const dd = d2(this.x, this.z, p.x, p.z);
    const same = p.floor === this.floor;
    const sameRoom = same && game.roomAt(p.x, p.z, p.floor)?.id === this.curRoom;
    const yBase = (this.floor - 1) * 4;
    if (this.mesh) this.mesh.position.set(this.x, yBase + 0.05, this.z);
    switch (this.state) {
      case 'patrol':
        if (!this.target || d2(this.x, this.z, this.target.x, this.target.z) < 1.2) this.pickTarget(game);
        { const a = Math.atan2(this.target.z - this.z, this.target.x - this.x);
          this.x += Math.cos(a) * 1.4 * dt; this.z += Math.sin(a) * 1.4 * dt; this.curRoom = this.target.room; }
        this.doorT -= dt;
        if (this.doorT <= 0) { this.doorT = 3;
          for (const [, d] of game.doors) {
            const dn = d.node.position;
            if (d.room === this.curRoom && d2(dn.x, dn.z, this.x, this.z) < 2.6) {
              if (d.closed && !d.locked) { d.closed = false; d.target = 1; Sfx.door({ x: dn.x, y: yBase + 1.4, z: dn.z }, true); }
            } else if (!d.closed && d2(dn.x, dn.z, this.x, this.z) < 4.5) {
              d.closed = true; d.target = 0; Sfx.door({ x: dn.x, y: yBase + 1.4, z: dn.z }, false); }
          } }
        if (same && Math.random() < C.VOLAND_BREAK_CH * dt) game.atm.playAt(pick(['break_1', 'fall', 'crash']), { x: this.x + rnd(-6, 6), z: this.z + rnd(-6, 6), floor: this.floor }, { volume: 0.8 });
        if (sameRoom && dd < C.VOLAND_SEE) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; this.chaseT = 0; game.startDanger(); game.atm.playAt('voland_hit_1', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        break;
      case 'chase':
        this.chaseT += dt; this.memT += dt;
        if (sameRoom && dd < 14) { this.lastSeen = { x: p.x, z: p.z }; this.memT = 0;
          const a = Math.atan2(p.z - this.z, p.x - this.x);
          this.x += Math.cos(a) * 2.7 * dt; this.z += Math.sin(a) * 2.7 * dt;
          if (dd < 1.6 && p.health.invuln <= 0) { if (p.health.takeDamage(C.VOLAND_HIT)) { game.onDamage(); p.health.applyFear(2); } this.x -= Math.cos(a) * 2; this.z -= Math.sin(a) * 2; }
        } else {
          if (this.lastSeen) { const a = Math.atan2(this.lastSeen.z - this.z, this.lastSeen.x - this.x);
            this.x += Math.cos(a) * 2.2 * dt; this.z += Math.sin(a) * 2.2 * dt; }
          if (this.memT > 10) { game.stopDanger();
            if (Math.random() < C.VOLAND_FLANK_CH) { this.state = 'flank'; this.flankT = 0; }
            else { this.state = 'patrol'; this.target = null; } }
        }
        break;
      case 'flank':
        this.flankT += dt;
        { const a = Math.atan2(p.z - this.z, p.x - this.x) + Math.PI / 2;
          this.x += Math.cos(a) * 2.9 * dt; this.z += Math.sin(a) * 2.9 * dt;
          if (this.flankT > 6) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; } }
        break;
    }
    if (this.mesh) this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
  }
}

// ==================== ЧАСТИЦЫ (пыль в луче + поток всасывания) ==============
function makeParticleTex(Bb, scene) {
  const dt = new Bb.DynamicTexture('ptex', { width: 32, height: 32 }, scene, false);
  const c = dt.getContext(); const rg = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = rg; c.fillRect(0, 0, 32, 32); dt.update(); dt.hasAlpha = true;
  return dt;
}
function buildParticles(Bb, scene, quality) {
  const tex = makeParticleTex(Bb, scene);
  const dust = new Bb.ParticleSystem('dust', 500, scene);
  dust.particleTexture = tex; dust.emitter = new Bb.Vector3(0, 1.6, 0);
  dust.minEmitBox = new Bb.Vector3(-14, -1.4, -12); dust.maxEmitBox = new Bb.Vector3(34, 3.2, 12);
  dust.color1 = new Bb.Color4(1, .86, .6, .26); dust.color2 = new Bb.Color4(.6, .7, 1, .16);
  dust.colorDead = new Bb.Color4(0, 0, 0, 0);
  dust.minSize = .012; dust.maxSize = .05; dust.minLifeTime = 6; dust.maxLifeTime = 13;
  dust.emitRate = quality === 'low' ? 30 : 80;
  dust.blendMode = Bb.ParticleSystem.BLENDMODE_ADD;
  dust.gravity = new Bb.Vector3(0, .02, 0);
  dust.direction1 = new Bb.Vector3(-.05, .04, -.05); dust.direction2 = new Bb.Vector3(.05, .1, .05);
  dust.start();
  const vac = new Bb.ParticleSystem('vac', 360, scene);
  vac.particleTexture = tex; vac.emitter = new Bb.Vector3(0, 1.4, 0);
  vac.minEmitBox = new Bb.Vector3(-.1, -.1, 0); vac.maxEmitBox = new Bb.Vector3(.1, .1, .2);
  vac.color1 = new Bb.Color4(.4, 1, .7, .7); vac.color2 = new Bb.Color4(.3, .8, 1, .5);
  vac.colorDead = new Bb.Color4(0, 0, 0, 0);
  vac.minSize = .03; vac.maxSize = .12; vac.minLifeTime = .18; vac.maxLifeTime = .38;
  vac.emitRate = 0; vac.blendMode = Bb.ParticleSystem.BLENDMODE_ADD;
  vac.direction1 = new Bb.Vector3(-.4, -.4, -4); vac.direction2 = new Bb.Vector3(.4, .4, -8);
  vac.start();
  return { dust, vac };
}

// ==================== GAMEBOY HORROR (верхняя половина + радар) =============
class GameBoyHorror {
  constructor() { this.canvas = null; this.ctx = null; this.sweep = 0; }
  build(host) {
    const wrap = document.createElement('div'); wrap.id = 'wm-gb';
    wrap.style.cssText = 'position:absolute;right:10px;bottom:-92px;width:168px;height:230px;pointer-events:auto;cursor:pointer;filter:drop-shadow(0 6px 16px rgba(0,0,0,.85));';
    wrap.innerHTML = `<img src="${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}" style="width:100%;height:100%;object-fit:contain;pointer-events:none;" alt="" onerror="this.style.display='none'">
      <canvas id="wm-gb-screen" width="140" height="88" style="position:absolute;left:24px;top:18px;width:120px;height:76px;background:#9bbc0f;border:2px solid #0f380f;border-radius:3px;image-rendering:pixelated;"></canvas>`;
    host.appendChild(wrap);
    this.canvas = wrap.querySelector('#wm-gb-screen');
    this.ctx = this.canvas.getContext('2d');
    this.wrap = wrap;
  }
  render(stats, game, dt) {
    const c = this.ctx; if (!c) return;
    const W = c.width, H = c.height;
    c.fillStyle = '#9bbc0f'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0f380f'; c.font = 'bold 10px monospace'; c.textAlign = 'left';
    const t = Math.floor(stats.time);
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    c.fillText('TIME ' + mm + ':' + ss, 3, 11);
    c.fillText('COINS ' + stats.coins, 3, 22);
    c.fillText('BOOS  ' + stats.boos + '/' + C.BOO_TOTAL, 3, 33);
    c.fillText('KEYS  ' + stats.keys + '/' + C.KEY_TOTAL, 3, 44);
    c.fillText('DOORS ' + stats.doors + '/' + C.DOORS_TOTAL, 3, 55);
    // радар
    this.sweep += dt * 1.6;
    const rx = W * 0.5, ry = H * 0.82, rr = Math.min(W, H) * 0.16;
    c.strokeStyle = 'rgba(15,56,15,.5)'; c.lineWidth = 1;
    c.beginPath(); c.arc(rx, ry, rr, 0, 7); c.stroke();
    c.beginPath(); c.arc(rx, ry, rr * 0.55, 0, 7); c.stroke();
    const sa = this.sweep % (Math.PI * 2);
    c.strokeStyle = 'rgba(15,56,15,.7)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(sa) * rr, ry + Math.sin(sa) * rr); c.stroke();
    const p = game.player;
    for (const b of game.boos) {
      if (b.state === 'captured' || b.floor !== p.floor) continue;
      const dx = b.x - p.x, dz = b.z - p.z; const d = Math.hypot(dx, dz); if (d > 22) continue;
      const lx = dx * Math.cos(-p.yaw) - dz * Math.sin(-p.yaw), lz = dx * Math.sin(-p.yaw) + dz * Math.cos(-p.yaw);
      c.fillStyle = b.state === 'chase' || b.state === 'suck' ? '#7a0e14' : '#0f380f';
      c.beginPath(); c.arc(rx + (lx / 22) * rr, ry - (lz / 22) * rr, 2, 0, 7); c.fill();
    }
    if (game.voland && game.voland.spawned && game.voland.floor === p.floor) {
      const dx = game.voland.x - p.x, dz = game.voland.z - p.z; const d = Math.hypot(dx, dz);
      if (d < 22) { const lx = dx * Math.cos(-p.yaw) - dz * Math.sin(-p.yaw), lz = dx * Math.sin(-p.yaw) + dz * Math.cos(-p.yaw);
        c.fillStyle = '#7a0e14'; c.beginPath(); c.arc(rx + (lx / 22) * rr, ry - (lz / 22) * rr, 3, 0, 7); c.fill(); }
    }
    c.fillStyle = '#0f380f'; c.beginPath(); c.arc(rx, ry, 2, 0, 7); c.fill();
  }
}

// ==================== ЗАГРУЗЧИК (байтовый прогресс + ETA, как index) =========
function updateLoader(g, pct, status, bytes, total) {
  const b = $('wm-ld-bar'), s = $('wm-ld-status'), by = $('wm-ld-bytes'), et = $('wm-ld-eta');
  if (b) b.style.width = pct + '%';
  if (s && status) s.textContent = status;
  if (by) by.textContent = (bytes || 0).toLocaleString('ru') + ' / ' + (total || 0).toLocaleString('ru') + ' байт';
  if (et) {
    if (!g._ldT0) g._ldT0 = performance.now();
    const el = (performance.now() - g._ldT0) / 1000;
    if (pct > 2) { const left = Math.max(0, el / (pct / 100) - el); et.textContent = 'Осталось ~' + Math.ceil(left) + ' с'; }
    else et.textContent = '';
  }
}

// ==================== ГЛАВНЫЙ ОБЪЕКТ ====================
export const Game1 = {
  B: null, engine: null, scene: null, camera: null, canvas: null, container: null,
  player: null, atm: null, boos: [], voland: null, coins: [], keys: [],
  doors: new Map(), interactables: [], windows: [], mats: null, lights: [],
  hud: null, gb: null, parts: null, glow: null, pipe: null,
  state: 'loading', running: false,
  suckPull: 0, dangerSrc: null, noiseSrc: null, startMusicSrc: null,
  stats: { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false },
  timers: { lightning: rnd(...C.LIGHTNING), scary: rnd(...C.SCARY), voland: C.VOLAND_DELAY },
  volandSpawned: false, showcaseT: 0, deathT: 0, deathPhase: 0,
  lastRoom: '', roomNameT: 0, roomNameState: 'hidden',
  lastT: 0, _flashPrev: false, _listeners: [], _jv: { x: 0, y: 0 }, _keys: {}, _ldT0: 0, _ctrlOn: false,
  _drag: false, _dragX: 0, _dragY: 0, _moved: 0,
  flash: null, flashCone: null, amb: null, dirLight: null, shadowGen: null,
  heartFill: null, hpEl: null, stamFill: null, roomEl: null, useEl: null, stuckEl: null, stuckFill: null, dmgEl: null,

  async start(payload = {}) {
    L('start', 'запуск классического режима', ['Game1.start()']);
    this.container = $('game-container');
    if (!this.container) { L('no-container', 'game-container не найден', [], null, 'error'); return; }
    this.container.innerHTML = '';
    this.container.style.filter = '';
    const loader = this.createLoader();
    try {
      try { window.SoundsEngine?.stopAll(); } catch (e) {}
      try { Settings.init(); if (Settings.apply) Settings.apply(); } catch (e) {}
      try { window.SoundsEngine?.init(); } catch (e) {}
      Sfx.init(); Sfx.resume();
      updateLoader(this, 5, 'Загрузка звуков...', 0, 1);
      await ensureSounds(GAME_SOUNDS);
      updateLoader(this, 20, 'Загрузка движка...', 0, 1);
      B = await ensureBabylon();   // ★ ЕДИНСТВЕННОЕ присваивание глобального B
      this.B = B;
      updateLoader(this, 35, 'Создание сцены...', 0, 1);
      await this.initScene();
      updateLoader(this, 55, 'Генерация особняка...', 0, 1);
      await sleep(60);
      const m = buildMaterials(this.scene);
      this.mats = m;
      const w = buildWorld(B, this.scene, m, Settings.current);
      this.interactables = w.interactables; this.doors = w.doors; this.windows = w.windows; this.lights = w.lights;
      this.parts = buildParticles(B, this.scene, Settings.current.render3D || 'high');
      this.applyGraphics();
      updateLoader(this, 75, 'Расселение призраков...', 0, 1);
      await sleep(60);
      this.spawnBoos();
      this.voland = new Voland(B, this.scene, m);
      const roomPool = ALL_ROOMS.filter(o => o.r.type !== 'stairs' && o.r.type !== 'attic');
      for (let i = 0; i < 8; i++) { const o = pick(roomPool); this.coins.push(new Coin(B, this.scene, o.r.x + rnd(1, o.r.w - 1), o.r.z + rnd(1, o.r.d - 1), o.floor, m.gold)); }
      for (let i = 0; i < 3; i++) { const o = pick(roomPool); this.keys.push(new KeyItem(B, this.scene, o.r.x + rnd(1, o.r.w - 1), o.r.z + rnd(1, o.r.d - 1), o.floor, m.gold)); }
      updateLoader(this, 90, 'Появление Воланда...', 0, 1);
      await sleep(60);
      this.player = { x: MAP.spawn.x, z: MAP.spawn.z, floor: 1, yaw: MAP.spawn.yaw, pitch: 0,
        flashlightOn: false, vacuumOn: false, health: new HealthSystem(), bob: 0, stepAcc: 0, alive: true };
      this.atm = new Atmosphere();
      this.gb = new GameBoyHorror();
      this.buildHUD();
      this.bindInput();
      updateLoader(this, 100, 'Готово!', 1, 1);
      await sleep(400);
      try { loader.remove(); } catch (e) {}
      this.state = 'showcase'; this.showcaseT = 0;
      try { window.SoundsEngine?.play('mansion_show', { type: 'music', volume: 1 }); } catch (e) {}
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

  createLoader() {
    const el = document.createElement('div'); el.id = 'wm-loader';
    el.style.cssText = 'position:absolute;inset:0;background:#000 url("' + (window.GameAssets?.game_bg || './Текстуры/Игра/Фон.png') + '") center/cover no-repeat;z-index:2000;display:flex;align-items:center;justify-content:center;';
    el.innerHTML = `<div style="position:absolute;inset:0;background:rgba(0,0,0,.62);"></div>
      <div style="position:relative;text-align:center;color:#fff;font-family:'WolandFont',monospace;">
        <div style="font-size:26px;letter-spacing:2px;margin-bottom:16px;text-shadow:0 0 12px #c81f2e;">Woland's Mansion</div>
        <div id="wm-ld-status" style="font-size:13px;margin-bottom:10px;color:#f4d488;">Инициализация...</div>
        <div style="width:300px;height:16px;background:rgba(40,10,15,.6);border:1px solid #a33;border-radius:8px;overflow:hidden;margin:0 auto;">
          <div id="wm-ld-bar" style="width:0%;height:100%;background:linear-gradient(90deg,#800000,#d9a441);transition:width .25s;"></div></div>
        <div id="wm-ld-bytes" style="font-size:11px;margin-top:8px;color:#999;"></div>
        <div id="wm-ld-eta" style="font-size:11px;margin-top:4px;color:#777;"></div></div>`;
    this.container.appendChild(el);
    this._ldT0 = performance.now();
    return el;
  },

  showError(e) {
    if (!this.container) return;
    this.container.innerHTML = `<div style="position:absolute;inset:0;background:#0a0508;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:monospace;padding:20px;text-align:center;">
      <div style="font-size:20px;color:#c81f2e;margin-bottom:12px;">Не удалось запустить игру</div>
      <div style="font-size:12px;color:#aaa;max-width:520px;word-break:break-word;">${(e && e.message) || e}</div>
      <button id="wm-retry" style="margin-top:18px;padding:10px 24px;background:#800;border:2px solid #f00;color:#fff;border-radius:8px;cursor:pointer;font-family:inherit;">Повторить</button>
      <button id="wm-back" style="margin-top:10px;padding:8px 20px;background:transparent;border:1px solid #555;color:#999;border-radius:8px;cursor:pointer;font-family:inherit;">В меню</button></div>`;
    $('wm-retry').onclick = () => this.start();
    $('wm-back').onclick = async () => { this.stop(); const mo = await import('./menu.js'); mo?.Menu?.start('title'); };
  },

  async initScene() {
    const BB = this.B;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'wm-canvas';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none;background:#000;';
    this.container.appendChild(this.canvas);
    this.engine = new BB.Engine(this.canvas, true, { antialias: true, powerPreference: 'high-performance' });
    this.scene = new BB.Scene(this.engine);
    this.scene.clearColor = new BB.Color4(0.03, 0.025, 0.05, 1);
    this.scene.fogMode = BB.Scene.FOGMODE_EXP2;
    this.scene.fogColor = new BB.Color3(0.07, 0.06, 0.11);
    this.scene.fogDensity = 0.018;
    this.camera = new BB.FreeCamera('cam', new BB.Vector3(0, 1.6, 0), this.scene);
    this.camera.minZ = 0.05; this.camera.maxZ = 160; this.camera.fov = 1.15;
    this.camera.inertia = 0; this.camera.angularSensibility = 1e9; this.camera.speed = 0;
    this.camera.inputs.clear();
    this.scene.activeCamera = this.camera;
    // ЯРКИЙ свет — мир виден без фонарика (fix «пусто/темно»)
    this.amb = new BB.HemisphericLight('amb', new BB.Vector3(0, 1, 0), this.scene);
    this.amb.intensity = 0.72; this.amb.diffuse = new BB.Color3(0.62, 0.6, 0.78);
    this.amb.groundColor = new BB.Color3(0.2, 0.17, 0.26);
    this.dirLight = new BB.DirectionalLight('dir', new BB.Vector3(-0.4, -1, -0.3), this.scene);
    this.dirLight.intensity = 0.45; this.dirLight.diffuse = new BB.Color3(0.7, 0.7, 0.9);
    this.dirLight.position = new BB.Vector3(20, 30, 20);
    try {
      this.shadowGen = new BB.ShadowGenerator(1024, this.dirLight);
      this.shadowGen.useBlurExponentialShadowMap = true; this.shadowGen.blurKernel = 16;
    } catch (e) {}
    this.flash = new BB.SpotLight('flash', new BB.Vector3(0, 0, 0), new BB.Vector3(0, 0, 1), 0.95, 18, this.scene);
    this.flash.diffuse = new BB.Color3(1, 0.96, 0.84); this.flash.specular = new BB.Color3(1, 0.97, 0.88);
    this.flash.intensity = 0; this.flash.range = 26;
    // видимый конус луча (широкий конец впереди)
    this.flashCone = BB.MeshBuilder.CreateCylinder('cone', { diameterTop: 3.4, diameterBottom: 0.12, height: 10, tessellation: 16 }, this.scene);
    const coneM = new BB.StandardMaterial('coneM', this.scene);
    coneM.emissiveColor = new BB.Color3(1, 0.92, 0.7); coneM.alpha = 0.07; coneM.disableLighting = true; coneM.backFaceCulling = false;
    this.flashCone.material = coneM; this.flashCone.isPickable = false; this.flashCone.setEnabled(false);
    // Glow + пайплайн (bloom/grain/vignette/хроматика)
    try { this.glow = new BB.GlowLayer('glow', this.scene); this.glow.intensity = 0.7; } catch (e) {}
    try {
      this.pipe = new BB.DefaultRenderingPipeline('pp', true, this.scene, [this.camera]);
      this.pipe.fxaaEnabled = true; this.pipe.bloomEnabled = true;
      this.pipe.bloomThreshold = 0.6; this.pipe.bloomWeight = 0.5; this.pipe.bloomKernel = 48; this.pipe.bloomScale = 0.5;
      this.pipe.grainEnabled = true; if (this.pipe.grain) { this.pipe.grain.intensity = 6; this.pipe.grain.animated = true; }
      this.pipe.imageProcessing.contrast = 1.25; this.pipe.imageProcessing.exposure = 1.05;
      this.pipe.imageProcessing.toneMappingEnabled = true;
      this.pipe.imageProcessing.vignetteEnabled = true; this.pipe.imageProcessing.vignetteWeight = 3.2;
      this.pipe.imageProcessing.vignetteColor = new BB.Color4(0.02, 0.01, 0.04, 1);
    } catch (e) { L('pipe', 'пайплайн не создан', [], e, 'warn'); }
    this.applyGraphics();
  },

  applyGraphics() {
    const s = Settings.current, BB = this.B;
    const scale = { no_distortion: 1, ultra: 1, high: 1.15, medium: 1.4, low: 1.8 }[s.render3D] || 1;
    try { this.engine.setHardwareScalingLevel(scale / Math.min(devicePixelRatio || 1, 2)); } catch (e) {}
    const dd = { no_simplification: 180, far: 100, near: 60, close: 34 }[s.drawDistance] || 100;
    this.scene.fogDensity = 1 / dd;
    const maxL = { ultra: 999, high: 32, medium: 18, low: 8 }[s.realisticLight] || 18;
    this.lights.forEach((li, i) => li.setEnabled(i < maxL));
    this.amb.intensity = s.realisticLight === 'ultra' ? 0.8 : 0.72;
    if (this.shadowGen) this.shadowGen.getShadowMap().refreshRate = s.shadows === 'off' ? 0 : s.shadows === 'simple' ? 2 : 1;
    this.dirLight.intensity = s.shadows === 'off' ? 0.15 : 0.45;
    if (this.pipe) {
      this.pipe.samples = s.render3D === 'ultra' || s.render3D === 'high' ? 2 : 1;
      this.pipe.chromaticAberrationEnabled = s.render3D === 'ultra';
      if (this.pipe.chromaticAberration) this.pipe.chromaticAberration.aberrationAmount = 8;
      this.pipe.grainEnabled = s.render3D !== 'low';
    }
    if (this.parts) this.parts.dust.emitRate = s.render3D === 'low' ? 30 : 80;
  },

  spawnBoos() {
    const pool = ALL_ROOMS.filter(o => o.r.type !== 'stairs' && o.r.type !== 'attic' && o.r.type !== 'balcony');
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, C.BOO_TOTAL);
    this.boos = shuffled.map((o, i) => new Boo(this.B, this.scene, this.mats, i, o.r.id, o.floor));
  },

  // ==================== HUD (здоровье наверх, пауза центр, смайлы) ==========
  buildHUD() {
    const st = document.createElement('style');
    st.textContent = `
      #wm-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;transition:opacity .5s;}
      #wm-room{position:absolute;top:10px;left:14px;font-size:18px;color:#fff;opacity:0;text-shadow:0 2px 8px #000;letter-spacing:1px;}
      #wm-pause{position:absolute;top:8px;left:50%;transform:translateX(-50%);pointer-events:auto;width:42px;height:34px;border-radius:10px;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.4);color:#f4d488;font-size:15px;display:flex;align-items:center;justify-content:center;cursor:pointer;}
      #wm-health{position:absolute;left:14px;top:34px;width:80px;height:80px;}
      #wm-heart-bg{position:absolute;inset:0;background:url('${window.GameAssets?.health_bg || './Текстуры/Здоровье/Здоровье фон.png'}') center/contain no-repeat;opacity:.85;}
      #wm-heart-fill{position:absolute;inset:0;background:url('${window.GameAssets?.health || './Текстуры/Здоровье/Здоровье.png'}') center/contain no-repeat;transform-origin:center center;}
      #wm-hp{position:absolute;left:14px;top:116px;color:#fff;font-size:12px;text-shadow:0 1px 3px #000;}
      #wm-stamina{position:absolute;left:14px;top:130px;width:80px;height:6px;background:rgba(0,0,0,.5);border-radius:3px;overflow:hidden;}
      #wm-stamina-fill{height:100%;width:100%;background:linear-gradient(90deg,#3a8,#5BE584);}
      #wm-cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#fff;border-radius:50%;box-shadow:0 0 4px #000;}
      #wm-use{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border:2px solid #5BE584;border-radius:50%;opacity:0;transition:opacity .2s;}
      #wm-stuck{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;height:14px;background:rgba(0,0,0,.6);border:2px solid #f55;border-radius:8px;display:none;}
      #wm-stuck-fill{height:100%;width:0;background:linear-gradient(90deg,#f55,#fa0);}
      #wm-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s ease;}
      #wm-controls.on{opacity:1;}
      .wm-btn{position:absolute;pointer-events:auto;width:64px;height:64px;border-radius:50%;background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:26px;display:flex;align-items:center;justify-content:center;-webkit-user-select:none;user-select:none;}
      .wm-btn:active{background:rgba(120,30,30,.75);}
      .wm-btn.held{background:rgba(150,40,40,.8);border-color:#f55;}
      #wm-joy{position:absolute;left:20px;bottom:120px;width:124px;height:124px;border-radius:50%;background:rgba(30,20,25,.4);border:2px solid #644;pointer-events:auto;}
      #wm-joy-n{position:absolute;left:50%;top:50%;width:54px;height:54px;border-radius:50%;background:rgba(160,60,60,.7);transform:translate(-50%,-50%);pointer-events:none;}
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
      #wm-tip{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#f4d488;font-size:14px;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .5s;pointer-events:none;}
    `;
    document.head.appendChild(st);
    const hud = document.createElement('div'); hud.id = 'wm-hud';
    hud.innerHTML = `
      <div id="wm-room"></div>
      <div id="wm-pause" title="Пауза">❚❚</div>
      <div id="wm-health"><div id="wm-heart-bg"></div><div id="wm-heart-fill"></div></div>
      <div id="wm-hp">100</div>
      <div id="wm-stamina"><div id="wm-stamina-fill"></div></div>
      <div id="wm-cross"></div><div id="wm-use"></div>
      <div id="wm-stuck"><div id="wm-stuck-fill"></div></div>
      <div id="wm-vign"></div><div id="wm-dmg"></div>
      <div id="wm-tip">Клик/перетаскивание — обзор · WASD — ходьба</div>
      <div id="wm-controls">
        <div id="wm-joy"><div id="wm-joy-n"></div></div>
        <div class="wm-btn" id="wm-b-flash" style="right:20px;bottom:120px;">🔦</div>
        <div class="wm-btn" id="wm-b-vac" style="right:96px;bottom:150px;">🌀</div>
        <div class="wm-btn" id="wm-b-run" style="right:20px;bottom:196px;">🏃</div>
        <div class="wm-btn" id="wm-b-use" style="right:96px;bottom:64px;">✋</div>
      </div>
      <div id="wm-streamer"><img src="${window.GameAssets?.voland_portrait || './Текстуры/Воланд/Воланд.png'}" alt="" onerror="this.style.display='none'"></div>
      <div id="wm-fade"></div>
      <div id="wm-lose"><img src="${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}" alt="" onerror="this.style.display='none'"></div>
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
    this.tipEl = hud.querySelector('#wm-tip');
    this.gb.build(hud);
    hud.querySelector('#wm-pause').onclick = () => this._pause();
  },
  _pause() { /* заглушка паузы — следующий точечный шаг */ },

  showRoomName(name) { if (!this.roomEl) return; this.roomEl.textContent = name; this.roomNameState = 'appear'; this.roomNameT = 0; },
  updateRoomName(dt) {
    if (this.roomNameState === 'hidden' || !this.roomEl) return;
    this.roomNameT += dt; let a = 1;
    if (this.roomNameState === 'appear') { a = this.roomNameT / C.ROOM_NAME.appear; if (a >= 1) { a = 1; this.roomNameState = 'hold'; this.roomNameT = 0; } }
    else if (this.roomNameState === 'hold') { if (this.roomNameT >= C.ROOM_NAME.hold) { this.roomNameState = 'fade'; this.roomNameT = 0; } }
    else if (this.roomNameState === 'fade') { a = 1 - this.roomNameT / C.ROOM_NAME.fade; if (a <= 0) { a = 0; this.roomNameState = 'hidden'; } }
    this.roomEl.style.opacity = a.toFixed(3);
  },

  // ==================== ВВОД (pointer-lock + drag, не «застрял») ============
  bindInput() {
    const keys = {};
    const kd = e => {
      keys[e.code] = true;
      if (e.code === 'KeyF') this.toggleFlash();
      if (e.code === 'KeyV') this.toggleVac();
      if (e.code === 'KeyE' || e.code === 'Space') this.interact();
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.player.health.running = true; $('wm-b-run')?.classList.add('held'); }
    };
    const ku = e => {
      keys[e.code] = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.player.health.running = false; $('wm-b-run')?.classList.remove('held'); }
    };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    this._listeners.push(['keydown', kd], ['keyup', ku]); this._keys = keys;
    // обзор: pointer-lock ИЛИ drag мышью
    const mm = e => {
      if (this.state !== 'play') return;
      if (document.pointerLockElement === this.canvas) {
        this.player.yaw -= e.movementX * 0.0022; this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022, -1.5, 1.5);
      } else if (this._drag) {
        this.player.yaw -= (e.clientX - this._dragX) * 0.004; this.player.pitch = clamp(this.player.pitch - (e.clientY - this._dragY) * 0.004, -1.5, 1.5);
        this._moved += Math.abs(e.clientX - this._dragX) + Math.abs(e.clientY - this._dragY);
        this._dragX = e.clientX; this._dragY = e.clientY;
      }
    };
    document.addEventListener('mousemove', mm); this._listeners.push(['mousemove', mm]);
    const md = e => {
      if (this.state !== 'play') return;
      Sfx.resume();
      if (e.button === 2) { this.toggleVac(); return; }
      if (e.button === 0) {
        if (!document.pointerLockElement) { this._drag = true; this._dragX = e.clientX; this._dragY = e.clientY; this._moved = 0; try { this.canvas.requestPointerLock(); } catch (x) {} }
        else { this._drag = true; this._dragX = e.clientX; this._dragY = e.clientY; this._moved = 0; }
      }
    };
    const mu = e => {
      if (e.button === 0 && this._drag) { this._drag = false; if (this._moved < 6 && this.state === 'play') this.interact(); }
    };
    this.canvas.addEventListener('mousedown', md); this._listeners.push(['mousedown', md]);
    document.addEventListener('mouseup', mu); this._listeners.push(['mouseup', mu]);
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    // тач
    const joy = $('wm-joy'), knob = $('wm-joy-n');
    const jv = { x: 0, y: 0 }; let jid = null;
    joy.addEventListener('touchstart', e => { jid = e.changedTouches[0].identifier; }, { passive: true });
    joy.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) {
      const r = joy.getBoundingClientRect();
      jv.x = clamp((t.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1);
      jv.y = clamp((t.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1);
      knob.style.transform = `translate(calc(-50% + ${jv.x * 32}px), calc(-50% + ${jv.y * 32}px))`; } }, { passive: true });
    joy.addEventListener('touchend', () => { jid = null; jv.x = jv.y = 0; knob.style.transform = 'translate(-50%,-50%)'; });
    this._jv = jv;
    let cid = null, cx = 0, cy = 0;
    this.canvas.addEventListener('touchstart', e => { Sfx.resume(); if (cid === null) { const t = e.changedTouches[0]; cid = t.identifier; cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === cid && this.state === 'play') {
      this.player.yaw -= (t.clientX - cx) * 0.004; this.player.pitch = clamp(this.player.pitch - (t.clientY - cy) * 0.004, -1.5, 1.5); cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchend', () => { cid = null; });
    const bind = (id, fn) => { const el = $(id); if (!el) return;
      el.addEventListener('touchstart', e => { e.preventDefault(); Sfx.resume(); fn(); }, { passive: false }); el.addEventListener('click', fn); };
    bind('wm-b-flash', () => this.toggleFlash());
    bind('wm-b-vac', () => this.toggleVac());
    bind('wm-b-use', () => this.interact());
    const rb = $('wm-b-run');
    if (rb) {
      const on = () => { this.player.health.running = true; rb.classList.add('held'); };
      const off = () => { this.player.health.running = false; rb.classList.remove('held'); };
      rb.addEventListener('touchstart', on, { passive: true }); rb.addEventListener('touchend', off); rb.addEventListener('touchcancel', off);
      rb.addEventListener('mousedown', on); rb.addEventListener('mouseup', off); rb.addEventListener('mouseleave', off);
    }
    $('wm-res-btn')?.addEventListener('click', async () => { this.stop(); const mo = await import('./menu.js'); mo?.Menu?.start('title'); });
  },
  toggleFlash() {
    this.player.flashlightOn = !this.player.flashlightOn;
    Sfx.buf(this.player.flashlightOn ? 'flashlight_on' : 'flashlight_off', null, 0.6);
    if (this.player.flashlightOn && !this._flashPrev) {
      // фонарь замораживает Бу в конусе взгляда (обрабатывается в Boo.update через lit)
    }
    this._flashPrev = this.player.flashlightOn;
  },
  toggleVac() {
    this.player.vacuumOn = !this.player.vacuumOn;
    if (this.player.vacuumOn) Sfx.vacuumOn(); else Sfx.vacuumOff();
    Sfx.click(true);
  },

  // ==================== КОЛЛИЗИИ ====================
  roomAt(x, z, floor) {
    const fl = MAP.floors[floor]; if (!fl) return null;
    return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
  },
  canStand(x, z, floor) {
    if (!this.roomAt(x, z, floor)) return false;
    for (const [, d] of this.doors) {
      if (d.closed && d2(d.node.position.x, d.node.position.z, x, z) < 0.95) {
        const r = this.roomAt(d.node.position.x, d.node.position.z, floor);
        if (r) return false;
      }
    }
    return true;
  },
  movePlayer(dt) {
    const p = this.player, k = this._keys, j = this._jv;
    let f = 0, s = 0;
    if (k.KeyW || k.ArrowUp) f += 1; if (k.KeyS || k.ArrowDown) f -= 1;
    if (k.KeyD || k.ArrowRight) s += 1; if (k.KeyA || k.ArrowLeft) s -= 1;
    if (Math.abs(j.y) > 0.15) f -= j.y; if (Math.abs(j.x) > 0.15) s += j.x;
    const sp = C.WALK * p.health.getSpeed() * dt;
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
        const kind = r && r.type === 'lux' ? 'carpet' : r && (r.type === 'toilet' || r.type === 'stairs' || r.type === 'balcony') ? 'stone' : 'wood';
        Sfx.step(kind, { x: p.x, y: (p.floor - 1) * 4 + 1.6, z: p.z }, 0.5); }
    }
  },

  // ==================== ВЗАИМОДЕЙСТВИЕ ====================
  interact() {
    if (this.state !== 'play') return;
    const p = this.player, BB = this.B;
    const fwd = new BB.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const ray = new BB.Ray(new BB.Vector3(p.x, 1.4, p.z), fwd, 2.6);
    const hit = this.scene.pickWithRay(ray, mt => mt.isPickable && mt.metadata);
    let target = null;
    if (hit && hit.hit && hit.pickedMesh && hit.pickedMesh.metadata) target = hit.pickedMesh.metadata;
    if (!target) {
      let bd = 2.0;
      const cur = this.roomAt(p.x, p.z, p.floor);
      for (const it of this.interactables) {
        if (cur && it.room !== cur.id) continue;
        const dd = d2(it.x, it.z, p.x, p.z); if (dd < bd) { bd = dd; target = { kind: it.kind, ref: it }; }
      }
      for (const [, d] of this.doors) {
        const dd = d2(d.node.position.x, d.node.position.z, p.x, p.z);
        if (dd < bd) { bd = dd; target = { kind: 'door', ref: d }; }
      }
      for (const ky of this.keys) {
        if (ky.collected || ky.floor !== p.floor) continue;
        const dd = d2(ky.x, ky.z, p.x, p.z); if (dd < 1.2) { ky.collected = true; ky.mesh.setEnabled(false); this.stats.keys++; Sfx.buf('key_take_1', null, 0.8); return; }
      }
    }
    if (!target) return;
    const yB = (p.floor - 1) * 4;
    if (target.kind === 'door' || target.type === 'door') {
      const d = target.ref || this.doors.get(target.key); if (!d) return;
      const dp = { x: d.node.position.x, y: yB + 1.4, z: d.node.position.z };
      if (d.locked) {
        Sfx.locked(dp);
        if (this.stats.keys > 0) { d.locked = false; this.stats.keys--; Sfx.buf('door_unlock_1', dp, 0.9); d.closed = false; d.target = 1; this.stats.doors++; }
      } else {
        d.closed = !d.closed; d.target = d.closed ? 0 : 1; Sfx.door(dp, !d.closed);
        if (!d.closed) this.stats.doors++;
      }
    } else if (target.kind === 'wardrobe' || target.kind === 'chest') {
      const it = target.ref || target;
      it.open = it.open > 0.5 ? 0 : 1; it.target = it.open;
      Sfx.door({ x: it.x, y: yB + 1.4, z: it.z }, it.open);
      if (it.open && !it.looted) { it.looted = true;
        for (let i = 0; i < (it.coins || 2); i++) this.coins.push(new Coin(this.B, this.scene, it.x + rnd(-0.3, 0.3), it.z + rnd(-0.3, 0.3), p.floor, this.mats.gold)); }
    } else if (target.kind === 'gramophone' || target.kind === 'radio') {
      const it = target.ref || target;
      it.playing = !it.playing;
      const eng = window.SoundsEngine;
      if (it.playing) { try { it.src = eng?.play(it.kind === 'gramophone' ? 'gramophone' : 'radio_' + rndi(1, 5), { type: 'effects', loop: true, volume: 0.6 }); } catch (e) {} }
      else if (it.src) { try { eng?.stop(it.src); } catch (e) {} it.src = null; }
    } else if (target.kind === 'tv') {
      const it = target.ref || target;
      if (!it.video) {
        try {
          const vt = new this.B.VideoTexture('tvv', window.GameAssets?.lmtv || './Текстуры/Игра/LMtv.mp4', this.scene, this.B.Engine.TEXTUREMODE_WRAP, { autoPlay: true, loop: true, muted: false });
          const tm = new this.B.StandardMaterial('tvm', this.scene);
          tm.emissiveTexture = vt; tm.diffuseColor = new this.B.Color3(0, 0, 0); tm.disableLighting = true;
          it.screen.material = tm; it.video = vt;
        } catch (e) {}
      }
    }
  },

  // ==================== ПОКАЗ ОСОБНЯКА (орбита + плавные перелёты) ==========
  showcaseOrbits() {
    // {cx,cz,cy,r,a0,a1,lookY} — камера орбитирует вокруг центра комнаты
    return [
      { cx: 9, cz: 4, cy: 2.2, r: 5, a0: -0.4, a1: 1.6, lookY: 1.4 },     // 0с комната 107
      { cx: 21, cz: 4, cy: 2.2, r: 5, a0: 2.4, a1: 4.4, lookY: 1.4 },     // 2.2с комната 108
      { cx: 2.5, cz: 20, cy: 3.5, r: 6, a0: 0.2, a1: 2.2, lookY: 1.6 },   // 4.5с холл ракурс1
      { cx: 2.5, cz: 8, cy: 4.5, r: 6, a0: 3.4, a1: 5.2, lookY: 1.6 },    // 6.5с холл ракурс2
      { cx: this.player.x, cz: this.player.z, cy: 1.6, r: 0.01, a0: this.player.yaw, a1: this.player.yaw, lookY: 1.6 } // 8.7с персонаж
    ];
  },
  updateShowcase(dt) {
    this.showcaseT += dt;
    const T = C.SHOWCASE, orb = this.showcaseOrbits(), cam = this.camera;
    let idx = 0;
    for (let i = T.length - 1; i >= 0; i--) if (this.showcaseT >= T[i]) { idx = i; break; }
    if (idx >= orb.length) idx = orb.length - 1;
    const o = orb[idx];
    const segStart = T[idx], segEnd = T[idx + 1] != null ? T[idx + 1] : T[idx] + 2.3;
    const k = clamp((this.showcaseT - segStart) / Math.max(0.1, segEnd - segStart), 0, 1);
    // орбитальная позиция + взгляд на центр
    const ang = lerp(o.a0, o.a1, smooth(k));
    let px = o.cx + Math.cos(ang) * o.r, pz = o.cz + Math.sin(ang) * o.r, py = o.cy;
    let lx = o.cx, lz = o.cz, ly = o.lookY;
    // плавный перелёт от конца предыдущей орбиты в первые 35% сегмента
    if (idx > 0 && k < 0.35) {
      const po = orb[idx - 1];
      const pk = 1; // конец предыдущей
      const pang = lerp(po.a0, po.a1, pk);
      const ppx = po.cx + Math.cos(pang) * po.r, ppz = po.cz + Math.sin(pang) * po.r, ppy = po.cy;
      const e = smooth(k / 0.35);
      px = lerp(ppx, px, e); pz = lerp(ppz, pz, e); py = lerp(ppy, py, e);
      lx = lerp(po.cx, lx, e); lz = lerp(po.cz, lz, e); ly = lerp(po.lookY, ly, e);
    }
    cam.position.set(px, py, pz);
    const dir = new this.B.Vector3(lx - px, ly - py, lz - pz);
    const yaw = Math.atan2(dir.x, dir.z);
    const pit = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    cam.rotation.set(-pit, yaw, 0);
    if (idx >= 4 && !this._ctrlOn) {
      this._ctrlOn = true;
      $('wm-controls')?.classList.add('on');
      if (this.hud) this.hud.style.opacity = '1';
      if (this.tipEl) { this.tipEl.style.opacity = '1'; setTimeout(() => { if (this.tipEl) this.tipEl.style.opacity = '0'; }, 3500); }
      this.startAmbient();
    }
    if (this.showcaseT >= T[5]) {
      this.state = 'play'; this.stats.time = 0;
      this.player.x = MAP.spawn.x; this.player.z = MAP.spawn.z; this.player.yaw = MAP.spawn.yaw; this.player.pitch = 0;
      const r = this.roomAt(this.player.x, this.player.z, 1);
      this.showRoomName(r ? r.name : 'ЗАЛ'); this.lastRoom = r ? r.id : '';
      try { this.startMusicSrc = window.SoundsEngine?.play('start_theme', { type: 'music', volume: 0.9 }); } catch (e) {}
      this.timers.voland = C.VOLAND_DELAY;
    }
  },
  startAmbient() {
    try { this.noiseSrc = window.SoundsEngine?.play('noise', { type: 'effects', loop: true, volume: 0.35 }); } catch (e) {}
    const hall = MAP.floors[1].rooms[0];
    this.atm.loop('wind_hall_' + rndi(1, 4), { x: hall.x + 2, z: hall.z + 23, floor: 1, room: hall.id }, 0.5);
  },

  // ==================== ЦИКЛ ====================
  loop() {
    const now = performance.now(); let dt = (now - this.lastT) / 1000; this.lastT = now;
    dt = Math.min(dt, 0.05);
    try {
      if (this.state === 'showcase') this.updateShowcase(dt);
      else if (this.state === 'play') this.updatePlay(dt);
      else if (this.state === 'dead' || this.state === 'won') this.updateEnd(dt);
      this.syncCamera();
      if (this.gb) this.gb.render(this.stats, this, dt);
      this.updateRoomName(dt);
    } catch (e) { L('loop-err', 'ошибка цикла', ['loop()'], e, 'error'); }
    try { this.scene.render(); } catch (e) { L('render-err', 'scene.render', [], e, 'error'); }
  },
  syncCamera() {
    const p = this.player, BB = this.B;
    const yBase = (p.floor - 1) * 4;
    if (this.state === 'dead' && this.deathPhase >= 1) {
      this.camera.position.set(p.x, yBase + 0.35, p.z);
      this.camera.rotation.set(Math.PI / 2, p.yaw, 0);
    } else if (this.state !== 'showcase') {
      this.camera.position.set(p.x, yBase + 1.6 + Math.sin(p.bob) * 0.03, p.z);
      this.camera.rotation.set(p.pitch, p.yaw, 0);
    }
    this.flash.position.copyFrom(this.camera.position);
    const dir = new BB.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
    this.flash.direction.copyFrom(dir);
    this.flash.intensity = p.flashlightOn ? 2.6 : 0;
    if (this.flashCone) {
      this.flashCone.setEnabled(p.flashlightOn);
      if (p.flashlightOn) {
        this.flashCone.position.copyFrom(this.camera.position);
        this.flashCone.rotation.copyFrom(this.camera.rotation);
        this.flashCone.rotate(BB.Axis.X, Math.PI / 2, BB.Space.LOCAL);
        this.flashCone.translate(BB.Axis.Z, 5, BB.Space.LOCAL);
      }
    }
    // пыль в луче фонаря
    if (this.parts && this.parts.dust) {
      if (p.flashlightOn) {
        this.parts.dust.emitter = this.camera.position;
        this.parts.dust.minEmitBox = new BB.Vector3(-0.4, -0.4, 0.5);
        this.parts.dust.maxEmitBox = new BB.Vector3(0.4, 0.4, 6);
        this.parts.dust.direction1 = dir.scale(-1); this.parts.dust.direction2 = dir.scale(-1);
      } else {
        this.parts.dust.emitter = new BB.Vector3(p.x, yBase + 1.6, p.z);
        this.parts.dust.minEmitBox = new BB.Vector3(-6, -1.4, -6);
        this.parts.dust.maxEmitBox = new BB.Vector3(6, 1.6, 6);
      }
    }
    // поток всасывания
    if (this.parts && this.parts.vac) {
      if (p.vacuumOn) {
        this.parts.vac.emitter = new BB.Vector3(p.x + dir.x * 0.6, yBase + 1.3 + dir.y * 0.6, p.z + dir.z * 0.6);
        this.parts.vac.direction1 = new BB.Vector3(-dir.x * 6 - .5, -dir.y * 6 - .5, -dir.z * 6 - .5);
        this.parts.vac.direction2 = new BB.Vector3(-dir.x * 10 + .5, -dir.y * 10 + .5, -dir.z * 10 + .5);
        this.parts.vac.emitRate = 200;
      } else this.parts.vac.emitRate = 0;
    }
  },
  updatePlay(dt) {
    this.stats.time += dt;
    this.movePlayer(dt);
    this.player.health.update(dt);
    for (const [, d] of this.doors) {
      d.angle = lerp(d.angle, d.target, dt * 5);
      if (d.horiz) d.mesh.rotation.y = d.angle * 1.6; else d.mesh.rotation.z = d.angle * 1.6;
    }
    for (const c of this.coins) {
      c.update(dt, this);
      if (!c.collected && c.floor === this.player.floor && d2(c.x, c.z, this.player.x, this.player.z) < 0.9) {
        c.collected = true; c.mesh.setEnabled(false); this.stats.coins++; Sfx.buf('money', null, 0.8);
      }
    }
    for (const k of this.keys) k.update(dt);
    for (const b of this.boos) b.update(dt, this.player, this);
    const kk = this._keys;
    const pulling = (kk.KeyS || kk.ArrowDown || (this._jv && this._jv.y > 0.5)) && this.player.pitch > 0.25;
    this.suckPull = lerp(this.suckPull, pulling ? clamp(this.player.pitch / 1.2, 0, 1) : 0, dt * 6);
    if (this.stuckEl) this.stuckEl.style.display = this.suckPull > 0.01 ? 'block' : 'none';
    if (this.stuckFill) this.stuckFill.style.width = (this.suckPull * 100) + '%';
    if (!this.volandSpawned) {
      this.timers.voland -= dt;
      if (this.timers.voland <= 0) {
        this.volandSpawned = true; this.voland.spawned = true;
        this.voland.floor = this.player.floor === 3 ? 1 : 3; this.voland.pickTarget(this);
        if (this.startMusicSrc) { try { window.SoundsEngine?.stop(this.startMusicSrc); } catch (e) {} this.startMusicSrc = null; }
        this.atm.playAt('scary_1', { x: this.voland.x, z: this.voland.z, floor: this.voland.floor }, { volume: 1 });
      }
    }
    this.voland.update(dt, this.player, this);
    this.timers.lightning -= dt;
    if (this.timers.lightning <= 0) { this.timers.lightning = rnd(...C.LIGHTNING); this.lightning(); }
    this.timers.scary -= dt;
    if (this.timers.scary <= 0) { this.timers.scary = rnd(...C.SCARY);
      if (Math.random() < C.SCARY_STREAM) { this.player.health.applyFear(2); this.showStreamer(); }
      else this.atm.playAt('scary_' + rndi(2, 11), { x: this.player.x + rnd(-8, 8), z: this.player.z + rnd(-8, 8), floor: this.player.floor }, { volume: 0.7 }); }
    const r = this.roomAt(this.player.x, this.player.z, this.player.floor);
    if (r && r.id !== this.lastRoom) {
      this.lastRoom = r.id; this.showRoomName(r.name);
      for (const b of this.boos) if (b.floor === this.player.floor && b.room !== r.id && (b.state === 'chase' || b.state === 'suck' || b.state === 'stunned')) { b.state = 'frozen'; b.suckT = 0; if (b.mesh) b.mesh.scaling.setScalar(1); this.stopDanger(); }
      if (r.windows && r.windows.length) { const w = this.windows.find(ww => ww.floor === this.player.floor); if (w) this.atm.loop('wind_' + rndi(1, 4), { x: w.x, z: w.z, floor: w.floor, room: r.id }, 0.45); }
    }
    this.atm.tick();
    if (this.stats.boos >= C.BOO_TOTAL && this.stats.keys >= C.KEY_TOTAL) this.win();
    if (this.player.health.hp <= 0 && this.player.alive) this.die();
    if (this.useEl) {
      const fwd = new this.B.Vector3(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw));
      const ray = new this.B.Ray(new this.B.Vector3(this.player.x, 1.4, this.player.z), fwd, 2.6);
      const hit = this.scene.pickWithRay(ray, mt => mt.isPickable && mt.metadata);
      this.useEl.style.opacity = hit && hit.hit ? '1' : '0';
    }
    if (this.stamFill) this.stamFill.style.width = this.player.health.stamina + '%';
    const hp = clamp(this.player.health.hp / C.HP_MAX, 0, 1);
    const beat = 1 + Math.max(0, Math.sin(this.player.health.beatPhase * Math.PI * 2)) * 0.12 * (this.player.health.pulse / 100);
    if (this.heartFill) this.heartFill.style.transform = `scale(${(hp * beat).toFixed(3)})`;
    if (this.hpEl) this.hpEl.textContent = Math.round(this.player.health.hp) + ' HP';
  },
  onDamage() {
    if (this.dmgEl) { this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,.8)';
      setTimeout(() => { if (this.dmgEl) this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)'; }, 400); }
    Sfx.hurt();
  },
  onDamageSoft() { if (this.dmgEl && Math.random() < 0.3) this.dmgEl.style.boxShadow = 'inset 0 0 60px rgba(200,0,0,.4)'; },
  showStreamer() {
    const el = $('wm-streamer'); if (!el) return;
    el.style.display = 'flex'; el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => { el.style.display = 'none'; }, 400); }, 2600);
  },
  lightning() {
    for (const w of this.windows) if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.95, 0.97, 1);
    if (this.amb) this.amb.intensity = 1.6;
    if (this.pipe) this.pipe.imageProcessing.exposure = 1.8;
    setTimeout(() => {
      for (const w of this.windows) if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.16, 0.2, 0.34);
      if (this.amb) this.amb.intensity = 0.72;
      if (this.pipe) this.pipe.imageProcessing.exposure = 1.05;
    }, 180);
    const near = this.roomAt(this.player.x, this.player.z, this.player.floor);
    const vol = near && near.windows && near.windows.length ? 1 : 0.5;
    this.atm.playAt('storm_' + rndi(1, 9), { x: this.player.x, z: this.player.z - 6, floor: this.player.floor }, { volume: vol });
  },
  startDanger() { if (this.dangerSrc) return; try { this.dangerSrc = window.SoundsEngine?.play('danger', { type: 'music', loop: true, volume: 0.7 }); } catch (e) {} },
  stopDanger() { if (this.dangerSrc) { try { window.SoundsEngine?.stop(this.dangerSrc); } catch (e) {} this.dangerSrc = null; } },
  booCaptured(b) {
    this.stats.boos++; this.stopDanger();
    if (b.mesh) b.mesh.setEnabled(false);
    Sfx.capture({ x: b.x, y: (b.floor - 1) * 4 + 1.4, z: b.z });
    Sfx.buf('message', null, 0.8);
    if (Math.random() < 0.5) {
      this.keys.push(new KeyItem(this.B, this.scene, b.x, b.z, b.floor, this.mats.gold));
      Sfx.buf('key_appear', null, 0.7);
    }
  },

  // ==================== СМЕРТЬ / ПОБЕДА ====================
  die() {
    if (this.state === 'dead') return;
    this.player.alive = false; this.state = 'dead'; this.deathT = 0; this.deathPhase = 0;
    this.stopDanger(); Sfx.vacuumOff();
    const ctrl = $('wm-controls'); if (ctrl) ctrl.classList.remove('on');
    if (this.hud) this.hud.style.opacity = '0';
    try {
      const eng = window.SoundsEngine;
      if (eng) { eng.setMasterVolume('effects', (eng.volumes?.effects || 1) * 0.3); eng.setMasterVolume('music', 1.0); }
    } catch (e) {}
    try { window.SoundsEngine?.play('lose_theme', { type: 'music', volume: 1.0 }); } catch (e) {}
    setTimeout(() => {
      this.deathPhase = 1;
      const lose = $('wm-lose'); if (lose) { lose.style.display = 'flex'; lose.style.opacity = '1'; }
      if (this.container) { this.container.style.transition = 'filter 1.5s ease'; this.container.style.filter = 'grayscale(1) brightness(0.5) contrast(1.1)'; }
    }, C.DEATH.fall * 1000);
  },
  updateEnd(dt) {
    this.deathT += dt;
    if (this.state === 'dead') {
      if (this.deathT > C.DEATH.fadeStart && this._fadeT === undefined) { this._fadeT = 1; const f = $('wm-fade'); if (f) f.style.opacity = '1'; }
      if (this.deathT > C.DEATH.fadeStart + C.DEATH.fadeDur && !this._resShown) { this._resShown = true; this.showResults(false); }
    } else if (this.state === 'won') {
      if (this.deathT > C.WIN.fadeStart && this._fadeT === undefined) { this._fadeT = 1; const f = $('wm-fade'); if (f) f.style.opacity = '1'; }
      if (this.deathT > C.WIN.fadeStart + C.WIN.fadeDur && !this._resShown) { this._resShown = true; this.showResults(true); }
    }
  },
  win() {
    if (this.state === 'won') return;
    this.state = 'won'; this.deathT = 0; this.stats.bossDefeated = true;
    const ctrl = $('wm-controls'); if (ctrl) ctrl.classList.remove('on');
    try { window.SoundsEngine?.play('win_theme', { type: 'music', volume: 1.0 }); } catch (e) {}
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
    try { window.SoundsEngine?.play(won ? 'win_results' : 'lose_results', { type: 'music', volume: 0.7 }); } catch (e) {}
  },

  // ==================== ОСТАНОВКА ====================
  stop() {
    this.running = false;
    try { this.engine && this.engine.stopRenderLoop(); } catch (e) {}
    this.stopDanger(); Sfx.vacuumOff(); Sfx.stopAll();
    if (this.noiseSrc) { try { window.SoundsEngine?.stop(this.noiseSrc); } catch (e) {} this.noiseSrc = null; }
    if (this.startMusicSrc) { try { window.SoundsEngine?.stop(this.startMusicSrc); } catch (e) {} this.startMusicSrc = null; }
    if (this.atm) this.atm.stopAllLoops();
    for (const [ev, fn] of this._listeners) { try { document.removeEventListener(ev, fn); } catch (e) {} }
    this._listeners = [];
    try { this.pipe?.dispose(); } catch (e) {}
    try { this.glow?.dispose(); } catch (e) {}
    try { this.parts?.dust?.dispose(); this.parts?.vac?.dispose(); } catch (e) {}
    try { this.scene && this.scene.dispose(); } catch (e) {}
    try { this.engine && this.engine.dispose(); } catch (e) {}
    if (this.container) { this.container.innerHTML = ''; this.container.style.filter = ''; }
    this.doors.clear(); this.coins = []; this.keys = []; this.boos = [];
    L('stop', 'игра остановлена', ['Game1.stop()']);
  }
};
window.Game1 = Game1;
export default Game1;
