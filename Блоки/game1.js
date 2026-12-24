// Блоки/game1.js — Woland's Mansion · CLASSIC · v7 (полная сборка)
// Один огромный связный этаж, настоящие дверные проёмы, фонарик-луч реально светит,
// мебель с коллизиями и физикой, струя монет, активный Воланд и скримеры,
// звук привязан к источнику и площади комнаты, GBH, пауза-замедление, сейв-продолжение.

let B = null;
const $id = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const d2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIn = t => t * t * t;
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmtTime = t => { t = Math.max(0, Math.floor(t)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const L = (a, m, c, e, lv) => { try { if (window.WLogs) (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)('game1', a, m, c, e); } catch (x) {} };
function mulberry32(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return (x >>> 0) / 4294967296; }; }
const srndI = (r, a, b) => Math.floor(a + r() * (b - a + 1));
const spick = (r, a) => a[Math.floor(r() * a.length)];
const sshuffle = (r, arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const guard = (fn, tag) => { try { return fn(); } catch (e) { L('guard', tag, [], e, 'warn'); return null; } };

const S = 1.5, H = 3.4 * S, EYE = 1.75, EYE_CROUCH = 1.0;
const WALL_T = .32, DOOR_H = 3.1, ARCH_H = 3.4;
const DW = 1.6 * S, AW = 2.0 * S, EXITW = 2.8 * S;
const C = {
  WALK: 4.4, RUN: 6.9, CROUCH: 2.1, START_TIMER: 3600,
  SCARY: [8, 15], THUNDER: [30, 50], FLASH_MAX: 10, FLASH_CD: 20, BLIND: [2, 5],
  FEAR_T: [10, 15], PULSE: { calm: 65, light: 120, heavy: 150 }, HEAVY_CAP: 50,
  REGEN_DELAY: 20, INVULN: 1.2, RADIUS: .42,
  PUBLIC_KEY: { dining: .30, toilet: .10 },
  BOSS: { hp: 100, seeRange: 18, fireCd: [2.4, 4.0] },
  DEATH: { fall: .9, musicAt: .8, gray: 1.5, fade: 1.5 },
  HEAR: { walk: 6, run: 10, door: 13, loot: 9, throw: 11, break: 15 },
  ATT: { wall: .16, door: .28 },
  FLYBY: .20, STAM: { drain: 20, regen: 14 }, AUTOSAVE: 4, GB: { W: 160, H: 144 },
  INTERACT: 3.9, SLOW: .25, GBH_OUT: .75, GBH_IN: .6, GBH_AWAY: .3, SCARE_CD: [9, 18]
};
const DIFF = {
  easy: { spd: .82, dmg: .7, hear: .8, throw: 15, fire: 12 },
  normal: { spd: 1, dmg: 1, hear: 1, throw: 12, fire: 18 },
  nightmare: { spd: 1.15, dmg: 1.3, hear: 1.25, throw: 9, fire: 24 }
};
const DIALOGUE = [
  { who: 'ВОЛАНД', text: 'Ты открыл все пятнадцать дверей... Впечатляет, смертный.' },
  { who: 'ВОЛАНД', text: 'Но этот особняк — не дом. Это картина. И я в ней художник.' },
  { who: 'ВОЛАНД', text: 'Загляни в полотно. Оно уже смотрит на тебя.' },
  { who: 'ВОЛАНД', text: 'Добро пожаловать внутрь. Теперь мы поменяемся местами.' }
];
const SND = {
  menu_loading: './Звуки/Меню/Загрузка.opus', menu_titles: './Звуки/Меню/Титры.opus', menu_theme: './Звуки/Меню/Меню.opus',
  start_theme: './Звуки/Игра/Начало.opus',
  boss_talk: './Звуки/Игра/Разговор с боссом.opus', boss_search: './Звуки/Игра/Босс поиски.mp3',
  boss_phase_1: './Звуки/Игра/Босс0-39.mp3', boss_phase_2: './Звуки/Игра/Босс40-69.mp3', boss_phase_3: './Звуки/Игра/Босс100-70.mp3',
  boss_portal: './Звуки/Игра/Босс портал.opus', suck_loop: './Звуки/Игра/Всасывание.mp3',
  chase: './Звуки/Воланд/Погоня.opus', danger: './Звуки/Игра/Опасность.mp3',
  noise: './Звуки/Игра эффекты/Шум.mp3', gramophone: './Звуки/Игра/Грамафон.opus',
  win_theme: './Звуки/Игра/Победа.opus', win_results: './Звуки/Игра/Победа результаты.opus',
  lose_theme: './Звуки/Игра/Проигрыш.mp3', lose_results: './Звуки/Игра/Проигрыш результаты.opus',
  boss_defeated: './Звуки/Игра эффекты/Босс побеждён.mp3',
  voland_hit_1: './Звуки/Воланд/Воланд урон1.wav', voland_hit_2: './Звуки/Воланд/Воланд урон2.wav',
  wind_1: './Звуки/Игра эффекты/Ветер1.wav', wind_2: './Звуки/Игра эффекты/Ветер2.wav', wind_3: './Звуки/Игра эффекты/Ветер3.wav', wind_4: './Звуки/Игра эффекты/Ветер4.wav',
  wind_hall_1: './Звуки/Игра эффекты/Ветер холл1.wav', wind_hall_2: './Звуки/Игра эффекты/Ветер холл2.wav', wind_hall_3: './Звуки/Игра эффекты/Ветер холл3.wav', wind_hall_4: './Звуки/Игра эффекты/Ветер холл4.wav',
  storm_1: './Звуки/Игра эффекты/Гроза1.mp3', storm_2: './Звуки/Игра эффекты/Гроза2.mp3', storm_3: './Звуки/Игра эффекты/Гроза3.mp3', storm_4: './Звуки/Игра эффекты/Гроза4.mp3', storm_5: './Звуки/Игра эффекты/Гроза5.mp3', storm_6: './Звуки/Игра эффекты/Гроза6.mp3', storm_7: './Звуки/Игра эффекты/Гроза7.mp3', storm_8: './Звуки/Игра эффекты/Гроза8.mp3', storm_9: './Звуки/Игра эффекты/Гроза9.mp3',
  scary_1: './Звуки/Страшные звуки/1.mp3', scary_2: './Звуки/Страшные звуки/2.mp3', scary_3: './Звуки/Страшные звуки/3.mp3', scary_4: './Звуки/Страшные звуки/4.mp3', scary_5: './Звуки/Страшные звуки/5.mp3', scary_6: './Звуки/Страшные звуки/6.mp3', scary_7: './Звуки/Страшные звуки/7.mp3', scary_8: './Звуки/Страшные звуки/8.mp3', scary_9: './Звуки/Страшные звуки/9.mp3', scary_10: './Звуки/Страшные звуки/10.mp3', scary_11: './Звуки/Страшные звуки/11.mp3',
  door_open_1: './Звуки/Игра эффекты/Дверь открылась1.wav', door_close_1: './Звуки/Игра эффекты/Дверь закрылась1.wav', door_close_2: './Звуки/Игра эффекты/Дверь закрылась2.wav',
  door_locked_1: './Звуки/Игра эффекты/Дверь заперта1.wav', door_locked_2: './Звуки/Игра эффекты/Дверь заперта2.wav', door_locked_3: './Звуки/Игра эффекты/Дверь заперта3.wav', door_locked_4: './Звуки/Игра эффекты/Дверь заперта4.wav',
  door_unlock_1: './Звуки/Игра эффекты/Разблокировка двери1.wav', door_unlock_2: './Звуки/Игра эффекты/Разблокировка двери2.wav', door_unlock_3: './Звуки/Игра эффекты/Разблокировка двери3.wav',
  lock_open: './Звуки/Игра эффекты/Открытие замка.wav', puzzle_solved: './Звуки/Игра эффекты/Секрет разгадан.mp3',
  key_take_1: './Звуки/Игра эффекты/Подобрали ключ.wav', key_take_2: './Звуки/Игра эффекты/Подобрали ключ2.mp3',
  key_exit_take_1: './Звуки/Игра эффекты/Подобрали ключ от выхода1.wav', key_exit_take_2: './Звуки/Игра эффекты/Подобрали ключ от выхода2.wav',
  key_appear: './Звуки/Игра эффекты/Появление ключа от выхода.wav', key_show: './Звуки/Игра эффекты/Достает ключ от выхода.wav',
  keys_take: './Звуки/Игра эффекты/Достаёт ключи.wav', key_drop_1: './Звуки/Игра эффекты/Ключ выпадает1.wav', key_drop_2: './Звуки/Игра эффекты/Ключ выпадает2.wav',
  coin: './Звуки/Игра эффекты/Монета.wav', money: './Звуки/Эффекты/Деньги.wav',
  heart_appear: './Звуки/Игра эффекты/Появление сердца.wav', heart_jump: './Звуки/Игра эффекты/Сердце подпрыгивает.wav',
  heart_1: './Звуки/Игра эффекты/Сердце1.wav', heart_2: './Звуки/Игра эффекты/Сердце2.wav', heal: './Звуки/Игра эффекты/Восстановление здоровья.wav',
  damage: './Звуки/Игра эффекты/Урон.wav', flashlight_on: './Звуки/Игра эффекты/Фонарик вкл.wav', flashlight_off: './Звуки/Игра эффекты/Фонарик выкл.wav',
  throw: './Звуки/Игра эффекты/Кидает.wav', item_fly: './Звуки/Игра эффекты/Предмет летит.wav',
  projectile_fly_1: './Звуки/Игра эффекты/Снаряд летит1.wav', projectile_fly_2: './Звуки/Игра эффекты/Снаряд летит2.wav', projectile_fly_3: './Звуки/Игра эффекты/Снаряд летит3.wav',
  projectile_explode_1: './Звуки/Игра эффекты/Снаряд взорвался1.wav', projectile_explode_2: './Звуки/Игра эффекты/Снаряд взорвался2.wav', projectile_explode_3: './Звуки/Игра эффекты/Снаряд взорвался3.wav', projectile_explode_4: './Звуки/Игра эффекты/Снаряд взорвался4.wav',
  break_1: './Звуки/Игра эффекты/Что-то разбилось1.wav', crash: './Звуки/Игра эффекты/Что-то рухнуло.wav', fall: './Звуки/Игра эффекты/Что-то упало.wav',
  floor_sink_1: './Звуки/Игра эффекты/Пол просел1.wav',
  step_wood_1: './Звуки/Игра эффекты/Шаг дерево1.wav', step_wood_2: './Звуки/Игра эффекты/Шаг дерево2.wav',
  step_carpet_1: './Звуки/Игра эффекты/Шаг ковер1.wav', step_carpet_2: './Звуки/Игра эффекты/Шаг ковер2.wav',
  step_floor_1: './Звуки/Игра эффекты/Шаг пол1.wav', step_floor_2: './Звуки/Игра эффекты/Шаг пол2.wav', step_floor_3: './Звуки/Игра эффекты/Шаг пол3.wav',
  radio_1: './Звуки/Радио/Радио1.opus', radio_2: './Звуки/Радио/Радио2.opus', radio_3: './Звуки/Радио/Радио3.opus',
  gameboy_message: './Звуки/GameBoy Horror/Сообщение.opus', message: './Звуки/Эффекты/Сообщение.wav',
  btn_click: './Звуки/Эффекты/Кнопка.wav', btn_select: './Звуки/Эффекты/Выбор.wav', btn_back: './Звуки/Эффекты/Назад.wav', transition: './Звуки/Эффекты/Переход.wav'
};
const SND_CRITICAL = ['start_theme', 'scary_1', 'step_floor_1', 'step_floor_2', 'step_floor_3', 'step_wood_1', 'step_wood_2', 'step_carpet_1', 'step_carpet_2', 'door_open_1', 'door_close_1', 'door_close_2', 'door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4', 'keys_take', 'key_take_1', 'key_take_2', 'key_drop_1', 'key_drop_2', 'coin', 'money', 'heart_appear', 'heart_jump', 'heart_1', 'heart_2', 'heal', 'damage', 'flashlight_on', 'flashlight_off', 'fall', 'crash', 'break_1', 'wind_hall_1', 'wind_1', 'storm_1', 'gameboy_message', 'message', 'btn_select', 'btn_back'];

const RT = {
  eng: null, scene: null, cam: null, canvas: null, container: null,
  diff: DIFF.normal, diffId: 'normal', seed: 0, scen: null, world: null, nav: null,
  player: null, voland: null, quest: null, hud: null, save: null, isMobile: false,
  camPos: { x: 0, y: EYE, z: 0 }, yaw: Math.PI, pitch: 0,
  mode: 'boot', paused: false, gbhOpen: false, over: false, running: false, time: 0,
  timeScale: 1, targetScale: 1, stats: null, quality: 'high', shake: 0,
  listeners: [], timers: [], flashLight: null,
  on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); this.listeners.push([t, ev, fn, opt]); },
  later(fn, ms) { const id = setTimeout(fn, ms); this.timers.push(id); return id; },
  noise(x, z, r) { if (this.voland) this.voland.hear(x, z, r); },
  setSlow(on) { this.targetScale = on ? C.SLOW : 1; if (this.canvas) { this.canvas.style.transition = 'filter .45s ease'; this.canvas.style.filter = on ? 'grayscale(1) brightness(.75)' : ''; } }
};

// ================= AU: звук через SoundsEngine =================
const AU = {
  eng: null, handles: new Set(), loops: new Map(), frozen: [], mus: null, musId: null, _lastMus: null,
  paused: false, _fc: null, _stepI: 0, _fail: new Set(), _loading: new Map(), _coinT: 0,
  init() {
    const e = window.SoundsEngine; if (!e) return null;
    guard(() => { e.init(); e.unlock(); e.stopAll(); }, 'au.stopAll');
    this.eng = e; this.handles.clear(); this.loops.clear(); this.mus = null; this.musId = null; this.frozen = []; this._fail.clear();
    const St = window.Settings;
    const mL = St?.volumeToLinear?.(St.current?.masterVolume ?? 100) ?? 1;
    const eL = St?.volumeToLinear?.(St.current?.effectsVolume ?? 115) ?? 1.15;
    const mT = (St?.bases?.music ?? .85) * mL, eT = (St?.bases?.effects ?? 1.25) * eL;
    guard(() => {
      e.setMasterVolume('music', .0001); e.setMasterVolume('effects', .0001);
      const t = e.ctx.currentTime;
      for (const [n, v] of [[e.masterMusic, mT], [e.masterEffects, eT]]) { n.gain.cancelScheduledValues(t); n.gain.setValueAtTime(.0001, t); n.gain.linearRampToValueAtTime(Math.max(.0001, v), t + 1.2); }
      e.volumes.music = mT; e.volumes.effects = eT;
    }, 'au.buses');
    return e;
  },
  ctx() { return this.eng?.ctx || null; },
  buf(id) { return this.eng?.loadedBuffers?.[id] || null; },
  has(id) { return !!this.buf(id); },
  dur(id) { return this.buf(id)?.duration || 0; },
  load(id) {
    if (this.buf(id)) return Promise.resolve(this.buf(id));
    if (this._fail.has(id)) return Promise.resolve(null);
    if (this._loading.has(id)) return this._loading.get(id);
    const url = SND[id], ctx = this.ctx();
    if (!url || !ctx) { this._fail.add(id); return Promise.resolve(null); }
    const p = (async () => {
      const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 8000);
      try {
        const r = await fetch(url, { cache: 'force-cache', signal: ac.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = await ctx.decodeAudioData(await r.arrayBuffer());
        this.eng.loadedBuffers[id] = b; (this.eng.normGain ||= {})[id] = 1; return b;
      } catch (e) { this._fail.add(id); return null; }
      finally { clearTimeout(to); this._loading.delete(id); }
    })();
    this._loading.set(id, p); return p;
  },
  async loadCritical(cb) {
    const todo = SND_CRITICAL.filter(id => !this.has(id));
    let done = SND_CRITICAL.length - todo.length;
    cb?.(done, SND_CRITICAL.length);
    await Promise.race([
      (async () => { for (const id of todo) { await this.load(id); cb?.(++done, SND_CRITICAL.length); await nextFrame(); } })(),
      sleep(18000)
    ]);
  },
  spaceAt(pos) {
    const r = RT.nav?.roomAt?.(pos.x, pos.z);
    const area = r ? r.w * r.d * S * S : 30;
    const occ = RT.nav?.wallsBetween?.(pos, RT.camPos) || { w: 0, d: 0 };
    return { send: clamp(.1 + area / 260, .1, .8), lp: occ.w ? 900 : occ.d ? 1600 : 7600, occ };
  },
  spatial(pos, range = 28) {
    const p = RT.camPos; if (!pos || !p) return { vol: 1, pan: 0, occl: false };
    const dx = pos.x - p.x, dz = pos.z - p.z, dist = Math.hypot(dx, dz);
    let vol = clamp(1 - dist / range, .05, 1); vol *= vol;
    const n = RT.nav?.wallsBetween?.(pos, p) || { w: 0, d: 0 };
    if (n.w) vol *= Math.pow(C.ATT.wall, n.w);
    if (n.d) vol *= Math.pow(C.ATT.door, n.d);
    const pan = clamp(Math.sin(Math.atan2(dx, dz) - RT.yaw), -1, 1) * clamp(dist / 3, 0, 1);
    return { vol: clamp(vol, .0001, 1), pan, occl: n.w > 0 || n.d > 0 };
  },
  play(id, o = {}) {
    const e = this.eng; if (!e) return null;
    if (!this.buf(id)) { if (o.retry !== false) this.load(id).then(b => { if (b) this.play(id, Object.assign({}, o, { retry: false })); }); return null; }
    let vol = o.vol ?? 1, pan = o.pan, reverb = !!o.reverb;
    if (o.pos) { const sp = this.spatial(o.pos, o.range ?? 28); vol *= sp.vol; pan = sp.pan; reverb = reverb || sp.occl; }
    if (vol <= .002 && o.pos) return null;
    const src = guard(() => e.play(id, { type: o.bus === 'music' ? 'music' : 'effects', volume: vol, loop: !!o.loop, loopEndOffset: 0, offset: o.offset || 0, pan: pan ?? 0, reverb, cutTo: o.cutTo, tailFade: o.tailFade }), 'play ' + id);
    if (!src) return null;
    if (o.bus !== 'music' && o.space !== false) guard(() => {
      const rec = e._chains.get(src); if (!rec) return;
      const sp = o.pos ? this.spaceAt(o.pos) : this.spaceAt(RT.camPos);
      const ctx = e.ctx;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = sp.lp; f.Q.value = .4;
      const send = ctx.createGain(); send.gain.value = sp.send * (reverb ? 1.2 : .85);
      rec.node.disconnect(); rec.node.connect(f);
      f.connect(rec.type === 'music' ? e.masterMusic : e.masterEffects);
      f.connect(send); send.connect(e.reverbIn);
      rec.chain.push(f, send);
    }, 'space');
    const h = { src, id, vol, loop: !!o.loop, bus: o.bus || 'effects', tag: o.tag || null, pos: o.pos || null, range: o.range ?? 28, t0: e.ctx.currentTime, offset: o.offset || 0, dead: false, onEnd: o.onEnd || null };
    this.handles.add(h); if (h.loop && h.tag) this.loops.set(h.tag, h);
    src.addEventListener('ended', () => { h.dead = true; this.handles.delete(h); if (h.tag && this.loops.get(h.tag) === h) this.loops.delete(h.tag); if (h.onEnd && !h._sil) guard(h.onEnd, 'onEnd'); });
    return h;
  },
  stop(h, fade = .25) { if (!h || h.dead) return; h.dead = true; guard(() => { this.eng.fadeSrcGain(h.src, .0001, fade); h.src.loop = false; h.src.stop(this.ctx().currentTime + fade + .03); }, 'stop'); this.handles.delete(h); if (h.tag && this.loops.get(h.tag) === h) this.loops.delete(h.tag); },
  loop(id, tag, o = {}) { if (this.loops.has(tag)) return this.loops.get(tag); return this.play(id, Object.assign({}, o, { loop: true, tag })); },
  stopLoop(tag, f = .5) { const h = this.loops.get(tag); if (h) this.stop(h, f); },
  stopLoopsExcept(keep, f = .6) { for (const [t, h] of [...this.loops]) if (!keep.includes(t)) this.stop(h, f); },
  music(id, vol = 1, fade = .8) { if (this.musId === id && this.mus && !this.mus.dead) return; this.stopMusic(fade); this.mus = this.play(id, { bus: 'music', loop: true, vol, space: false }); this.musId = id; this._lastMus = id; },
  stopMusic(f = .8) { if (this.mus) { this.stop(this.mus, f); this.mus = null; this.musId = null; } },
  setPaused(on) {
    const ctx = this.ctx(); if (!ctx || this.paused === on) return; this.paused = on;
    if (on) {
      for (const h of [...this.handles]) {
        if (h.loop) guard(() => this.eng.fadeSrcGain(h.src, Math.max(.0001, h.vol * .3), .25), 'duck');
        else {
          const el = h.offset + (ctx.currentTime - h.t0), dur = this.dur(h.id) || 1;
          h._sil = true; guard(() => h.src.stop(), 'freeze'); h.dead = true; this.handles.delete(h);
          this.frozen.push({ id: h.id, offset: el % dur, vol: h.vol, bus: h.bus, pos: h.pos, range: h.range });
        }
      }
    } else {
      for (const h of this.handles) guard(() => this.eng.fadeSrcGain(h.src, Math.max(.0001, h.vol), .25), 'unduck');
      for (const f of this.frozen) this.play(f.id, { vol: f.vol, bus: f.bus, offset: f.offset, pos: f.pos, range: f.range, retry: false });
      this.frozen = [];
    }
  },
  step(kind, pos, vol) {
    const ids = { wood: ['step_wood_1', 'step_wood_2'], carpet: ['step_carpet_1', 'step_carpet_2'], floor: ['step_floor_1', 'step_floor_2', 'step_floor_3'], stone: ['step_floor_1', 'step_floor_3'] }[kind] || ['step_floor_1', 'step_floor_2'];
    this._stepI = (this._stepI + 1) % ids.length;
    this.play(ids[this._stepI], { pos, vol, range: 16 });
  },
  coinTick(pos) { const t = performance.now(); if (t - this._coinT < 70) return; this._coinT = t; this.play('coin', { pos, vol: .55, range: 12 }); },
  heart(strong, vol) { this.play(strong ? 'heart_2' : 'heart_1', { vol, space: false }); },
  blip() { this.play('message', { vol: .45, cutTo: .12, space: false }); },
  vanish(pos) { this.play('transition', { pos, vol: .45, cutTo: .4 }); },
  thunder() { this.play('storm_' + rndI(1, 9), { vol: rnd(.7, 1), reverb: true, pan: rnd(-.6, .6), space: false }); },
  scary(pos, vol = .8) { this.play('scary_' + rndI(2, 11), { pos, vol, range: 36, reverb: true }); },
  chargeStart() {
    const c = this.ctx(); if (!c || this._fc) return;
    guard(() => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, c.currentTime); o.frequency.linearRampToValueAtTime(980, c.currentTime + C.FLASH_MAX); g.gain.setValueAtTime(.0001, c.currentTime); g.gain.linearRampToValueAtTime(.055, c.currentTime + .5); o.connect(g); g.connect(this.eng.masterEffects); o.start(); this._fc = { o, g }; }, 'charge');
  },
  chargeStop() { if (!this._fc) return; const c = this.ctx(); guard(() => { this._fc.g.gain.setTargetAtTime(.0001, c.currentTime, .05); this._fc.o.stop(c.currentTime + .25); }, 'chargeStop'); this._fc = null; },
  flashBurst(p) {
    const c = this.ctx(); if (!c) return;
    guard(() => {
      const n = Math.floor(c.sampleRate * .5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = c.createBufferSource(); s.buffer = b;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 700;
      const g = c.createGain(); g.gain.setValueAtTime(.12 + p * .3, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .5);
      s.connect(f); f.connect(g); g.connect(this.eng.masterEffects); s.start();
    }, 'burst');
    this.play('flashlight_on', { vol: .7, pos: RT.camPos });
  },
  stopAll() { this.chargeStop(); this.stopMusic(.2); for (const h of [...this.handles]) this.stop(h, .1); this.loops.clear(); this.frozen = []; this.mus = null; this.musId = null; this.paused = false; }
};

const HAP = {
  ok: !!navigator.vibrate,
  buzz(p, g = 1) { if (!this.ok) return; guard(() => { const s = v => Math.max(1, Math.round(v * clamp(g, 0, 1))); navigator.vibrate(Array.isArray(p) ? p.map(s) : s(p)); }, 'vib'); },
  spatial(pos, base, range = 18) { if (!pos) return this.buzz(base); const p = RT.camPos, dist = d2(pos.x, pos.z, p.x, p.z), near = clamp(1 - dist / range, 0, 1), front = .6 + .4 * Math.cos(Math.atan2(pos.x - p.x, pos.z - p.z) - RT.yaw); this.buzz(base, near * front); },
  tap() { this.buzz(8, .7); }, action() { this.buzz([10, 30, 12], .8); }, door() { this.buzz([14, 40, 20], .9); },
  damage(k = 1) { this.buzz([30, 40, 60], clamp(k, .3, 1)); }, scare(l) { this.buzz(l === 2 ? [60, 50, 120, 60, 200] : [40, 40, 90], 1); },
  heartbeat(i) { this.buzz([12, 60, 18], clamp(i, 0, 1) * .8); }, thunder() { this.buzz([20, 60, 40, 80, 30], .5); },
  bossHit() { this.buzz([16, 30, 24], .9); }, death() { this.buzz([80, 100, 200, 120, 400], 1); }, win() { this.buzz([20, 60, 20, 60, 60], .9); }
};

const SAVE = {
  KEY: 'wm_classic_v7', BANK: 'wm_bank_v1', _t: null,
  load() { try { const s = JSON.parse(localStorage.getItem(this.KEY) || 'null'); return (s && s.v === 7 && s.seed) ? s : null; } catch (e) { return null; } },
  write(st) { clearTimeout(this._t); this._t = setTimeout(() => this.flush(st), 300); },
  flush(st) { clearTimeout(this._t); try { localStorage.setItem(this.KEY, JSON.stringify(st)); } catch (e) { L('save', 'write fail', [], e, 'warn'); } },
  clear() { clearTimeout(this._t); try { localStorage.removeItem(this.KEY); } catch (x) {} },
  bankGet() { try { return Math.max(0, parseInt(localStorage.getItem(this.BANK) || '0', 10) || 0); } catch (x) { return 0; } },
  bankAdd(n) { try { const v = this.bankGet() + Math.max(0, Math.round(n)); localStorage.setItem(this.BANK, String(v)); return v; } catch (x) { return this.bankGet(); } }
};

// ================= MAP =================
const MAP = {
  spawn: { x: 32, z: 45, yaw: Math.PI },
  rooms: [
    { id: 'corN', name: 'Коридор', x: 6, z: 6, w: 52, d: 3, type: 'corridor', always: true, furn: ['sconce', 'sconce', 'painting', 'runner', 'plant'] },
    { id: 'corS', name: 'Коридор', x: 6, z: 39, w: 52, d: 3, type: 'corridor', always: true, furn: ['sconce', 'sconce', 'painting', 'runner', 'plant'] },
    { id: 'corW', name: 'Коридор', x: 6, z: 6, w: 3, d: 36, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
    { id: 'corE', name: 'Коридор', x: 55, z: 6, w: 3, d: 36, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
    { id: 'corM', name: 'Коридор', x: 9, z: 22, w: 46, d: 3, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
    { id: 'corV', name: 'Коридор', x: 30, z: 9, w: 3, d: 30, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
    { id: 'hall', name: 'ЗАЛ', x: 24, z: 18, w: 16, d: 12, type: 'hall', always: true, furn: ['chandelier', 'column', 'column', 'column', 'column', 'rug', 'painting', 'painting', 'bench', 'bench', 'plant', 'plant', 'sconce', 'sconce'] },
    { id: 'rest', name: 'Ресторан', x: 40, z: 27, w: 15, d: 8, type: 'dining', always: true, furn: ['table', 'table', 'table', 'table', 'chair', 'chair', 'chair', 'chair', 'chair', 'chair', 'counter', 'chandelier', 'chest', 'box', 'rug', 'painting', 'vaseOnTable', 'sconce'] },
    { id: 'balcony', name: 'Терраса', x: 40, z: 35, w: 15, d: 4, type: 'balcony', always: true, outdoor: true, furn: ['plant', 'plant', 'bench', 'lampPost'] },
    { id: 'street', name: 'Двор', x: 9, z: 25, w: 15, d: 14, type: 'stone', always: true, outdoor: true, furn: ['lampPost', 'plant', 'plant', 'bench', 'box', 'crate'] },
    { id: 't1', name: 'Туалет', x: 9, z: 9, w: 4, d: 4, type: 'toilet', always: true, arch: ['w'], furn: ['sink', 'toilet', 'mirror', 'drawer'] },
    { id: 't2', name: 'Туалет', x: 51, z: 35, w: 4, d: 4, type: 'toilet', always: true, arch: ['e'], furn: ['sink', 'toilet', 'mirror', 'drawer'] },
    { id: 'foyer', name: 'Фойе', x: 28, z: 42, w: 8, d: 6, type: 'hall', always: true, exit: true, furn: ['chandelier', 'rug', 'plant', 'painting', 'bench', 'sconce'] },
    { id: 'porch', name: '', x: 28, z: 48, w: 8, d: 5, type: 'void', always: true, noWalls: true, furn: [] },
    { id: 'n1', name: 'Номер 101', x: 6, z: 0, w: 8, d: 6, type: 'room', door: { side: 's', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'chair', 'lamp', 'chest', 'painting', 'rug', 'vaseOnTable'] },
    { id: 'n2', name: 'Номер 102', x: 14, z: 0, w: 8, d: 6, type: 'room', door: { side: 's', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'painting', 'box'] },
    { id: 'n3', name: 'Люкс 103', x: 22, z: 0, w: 8, d: 6, type: 'lux', door: { side: 's', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'gramophone', 'chest', 'rug', 'mirror', 'vaseOnTable'] },
    { id: 'n4', name: 'Номер 104', x: 30, z: 0, w: 8, d: 6, type: 'room', door: { side: 's', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box', 'painting'] },
    { id: 'n5', name: 'Люкс 105', x: 38, z: 0, w: 8, d: 6, type: 'lux', door: { side: 's', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug', 'box'] },
    { id: 'n6', name: 'Номер 106', x: 46, z: 0, w: 8, d: 6, type: 'room', door: { side: 's', at: .5 }, furn: ['bed', 'wardrobe', 'chair', 'lamp', 'chest', 'plant', 'vase'] },
    { id: 's1', name: 'Номер 107', x: 6, z: 42, w: 8, d: 6, type: 'room', door: { side: 'n', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'chair', 'lamp', 'chest', 'painting', 'rug'] },
    { id: 's2', name: 'Номер 108', x: 14, z: 42, w: 8, d: 6, type: 'room', door: { side: 'n', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box'] },
    { id: 's3', name: 'Люкс 109', x: 22, z: 42, w: 6, d: 6, type: 'lux', door: { side: 'n', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'chest', 'rug', 'vaseOnTable'] },
    { id: 's4', name: 'Номер 110', x: 36, z: 42, w: 6, d: 6, type: 'room', door: { side: 'n', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box'] },
    { id: 's5', name: 'Люкс 111', x: 42, z: 42, w: 6, d: 6, type: 'lux', door: { side: 'n', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'lamp', 'radio', 'chest', 'mirror'] },
    { id: 's6', name: 'Номер 112', x: 48, z: 42, w: 6, d: 6, type: 'room', door: { side: 'n', at: .5 }, furn: ['bed', 'wardrobe', 'chair', 'lamp', 'chest', 'vase'] },
    { id: 'w1', name: 'Номер 201', x: 0, z: 9, w: 6, d: 8, type: 'room', door: { side: 'e', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'chest', 'painting'] },
    { id: 'w2', name: 'Люкс 202', x: 0, z: 17, w: 6, d: 8, type: 'lux', door: { side: 'e', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'chest', 'rug', 'vaseOnTable'] },
    { id: 'w3', name: 'Номер 203', x: 0, z: 25, w: 6, d: 8, type: 'room', door: { side: 'e', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box'] },
    { id: 'w4', name: 'Номер 204', x: 0, z: 33, w: 6, d: 9, type: 'room', door: { side: 'e', at: .5 }, furn: ['bed', 'wardrobe', 'chair', 'lamp', 'chest', 'vase'] },
    { id: 'e1', name: 'Номер 205', x: 58, z: 9, w: 6, d: 8, type: 'room', door: { side: 'w', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'chest', 'painting'] },
    { id: 'e2', name: 'Люкс 206', x: 58, z: 17, w: 6, d: 8, type: 'lux', door: { side: 'w', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug'] },
    { id: 'e3', name: 'Номер 207', x: 58, z: 25, w: 6, d: 8, type: 'room', door: { side: 'w', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box'] },
    { id: 'e4', name: 'Номер 208', x: 58, z: 33, w: 6, d: 9, type: 'room', door: { side: 'w', at: .5 }, furn: ['bed', 'wardrobe', 'chair', 'lamp', 'chest', 'vase'] },
    { id: 'i1', name: 'Кабинет', x: 12, z: 14, w: 8, d: 8, type: 'lux', door: { side: 's', at: .5 }, furn: ['table', 'chair', 'chair', 'bookshelf', 'bookshelf', 'lamp', 'chest', 'rug', 'painting', 'vaseOnTable'] },
    { id: 'i2', name: 'Библиотека', x: 44, z: 14, w: 8, d: 8, type: 'lux', door: { side: 's', at: .5 }, furn: ['bookshelf', 'bookshelf', 'bookshelf', 'table', 'chair', 'lamp', 'chest', 'rug', 'mirror'] },
    { id: 'i3', name: 'Гостиная', x: 33, z: 12, w: 8, d: 6, type: 'lux', door: { side: 'w', at: .5 }, furn: ['bench', 'table', 'chair', 'lamp', 'chest', 'rug', 'painting', 'vaseOnTable'] },
    { id: 'study', name: 'Мастерская', x: 24, z: 30, w: 6, d: 6, type: 'attic', boss: true, door: { side: 'e', at: .5, gate: 'k4f' }, furn: ['paintingBig', 'easel', 'chair', 'chair', 'box', 'crate', 'lamp', 'mirror', 'rug', 'candles'] }
  ],
  allRooms() { return this.rooms; },
  room(id) { return this.rooms.find(r => r.id === id) || null; },
  doorRooms() { return this.rooms.filter(r => r.door && !r.boss); },
  containersFor(r) {
    const k = ['wardrobe', 'drawer', 'chest', 'box', 'vase', 'vaseOnTable'], o = []; let i = 0;
    for (const f of (r.furn || [])) if (k.includes(f)) o.push({ cid: r.id + ':' + f + ':' + (i++), room: r.id, kind: f === 'vaseOnTable' ? 'vase' : f, onTable: f === 'vaseOnTable' });
    return o;
  },
  allContainers() { return this.rooms.flatMap(r => this.containersFor(r)); },
  toilets() { return this.rooms.filter(r => r.type === 'toilet'); },
  dining() { return this.rooms.filter(r => r.type === 'dining' || r.id === 'street'); }
};

// ================= ADJ =================
const ADJ = {
  links: [],
  build() {
    this.links = [];
    const rooms = MAP.allRooms();
    const rect = r => ({ x0: r.x * S, z0: r.z * S, x1: (r.x + r.w) * S, z1: (r.z + r.d) * S });
    const opp = { n: 's', s: 'n', w: 'e', e: 'w' };
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i], b = rooms[j], ra = rect(a), rb = rect(b);
      const ox = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0), oz = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
      if (ox > .3 && oz > .3 && a.always && b.always && a.type !== 'toilet' && b.type !== 'toilet') { this.links.push({ a: a.id, b: b.id, kind: 'open' }); continue; }
      for (const side of ['n', 's', 'w', 'e']) {
        let ov = 0;
        if (side === 'n' && Math.abs(rb.z1 - ra.z0) < .02) ov = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0);
        if (side === 's' && Math.abs(rb.z0 - ra.z1) < .02) ov = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0);
        if (side === 'w' && Math.abs(rb.x1 - ra.x0) < .02) ov = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
        if (side === 'e' && Math.abs(rb.x0 - ra.x1) < .02) ov = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
        if (ov <= .2) continue;
        const o = opp[side];
        const exitEdge = (a.exit && side === 's') || (b.exit && o === 's');
        let kind = null, door = null;
        if (a.door && a.door.side === side) { kind = 'door'; door = a.id; }
        else if (b.door && b.door.side === o) { kind = 'door'; door = b.id; }
        else if ((a.arch || []).includes(side) || (b.arch || []).includes(o)) kind = 'arch';
        else if (a.always && b.always && !a.door && !b.door && a.type !== 'toilet' && b.type !== 'toilet' && !exitEdge) kind = 'open';
        if (kind) this.links.push({ a: a.id, b: b.id, kind, door });
      }
    }
  },
  neighbors(id, passDoor, k4f) {
    const out = [];
    for (const l of this.links) {
      if (l.a !== id && l.b !== id) continue;
      const to = l.a === id ? l.b : l.a;
      if (l.kind === 'door') { const dr = MAP.room(l.door); if (dr && dr.boss && !k4f) continue; if (!passDoor(l.door)) continue; }
      out.push(to);
    }
    return out;
  },
  reachable(start, passDoor, k4f) { const seen = new Set([start]), q = [start]; while (q.length) { const cur = q.shift(); for (const to of this.neighbors(cur, passDoor, k4f)) if (!seen.has(to)) { seen.add(to); q.push(to); } } return seen; },
  path(from, to, passDoor, k4f) {
    if (from === to) return [from];
    const prev = new Map([[from, null]]), q = [from];
    while (q.length) {
      const cur = q.shift();
      for (const n of this.neighbors(cur, passDoor, k4f)) {
        if (prev.has(n)) continue;
        prev.set(n, cur);
        if (n === to) { const p = [to]; let c = to; while (prev.get(c)) { c = prev.get(c); p.unshift(c); } return p; }
        q.push(n);
      }
    }
    return null;
  }
};

// ================= SCEN + VERIFY =================
const SCEN = {
  generate(seed) {
    const rng = mulberry32(seed), ids = sshuffle(rng, MAP.doorRooms().map(r => r.id)), roles = {};
    roles[ids[0]] = 'open';
    const rest = ids.slice(1);
    rest.slice(0, 15).forEach(id => roles[id] = 'key');
    const hard = rest.slice(15); hard.forEach(id => roles[id] = 'hard');
    sshuffle(rng, hard).slice(0, srndI(rng, 1, 4)).forEach(id => roles[id] = 'open');
    const cbr = {}; for (const r of MAP.allRooms()) cbr[r.id] = MAP.containersFor(r);
    const keyIn = {}, loot = {}; let pub = 0;
    const pubPool = MAP.dining().flatMap(r => cbr[r.id] || []);
    if (pubPool.length) { keyIn[spick(rng, pubPool).cid] = true; pub++; }
    for (const t of MAP.toilets()) if (rng() < C.PUBLIC_KEY.toilet) { const p = cbr[t.id] || []; if (p.length) { keyIn[spick(rng, p).cid] = true; pub++; } }
    const reach = new Set(); for (const r of MAP.allRooms()) if (r.always || roles[r.id] === 'open') reach.add(r.id);
    const left = ids.filter(id => roles[id] === 'key');
    let need = Math.max(0, 15 - pub), last = null;
    while (need > 0 && left.length) {
      let pool = last && reach.has(last) ? (cbr[last] || []) : [];
      if (!pool.length) { const rr = [...reach].filter(id => (cbr[id] || []).length); pool = cbr[spick(rng, rr)] || []; }
      if (!pool.length) break;
      const free = pool.filter(c => !keyIn[c.cid]);
      const c = free.length ? spick(rng, free) : spick(rng, pool);
      keyIn[c.cid] = true;
      const nx = left.shift(); reach.add(nx); last = nx; need--;
    }
    for (const c of MAP.allContainers()) {
      if (keyIn[c.cid]) { loot[c.cid] = { kind: 'key' }; continue; }
      const r = rng(); let a = 0;
      if (r < (a += .20)) loot[c.cid] = { kind: 'none' };
      else if (r < (a += .25)) loot[c.cid] = { kind: 'coin', n: srndI(rng, 10, 75) };
      else if (r < (a += .15)) loot[c.cid] = { kind: 'coin', n: srndI(rng, 76, 150) };
      else if (r < (a += .25)) loot[c.cid] = { kind: 'heart', n: spick(rng, [10, 20]) };
      else loot[c.cid] = { kind: 'heart', n: 50 };
    }
    return { seed, roles, keyIn, loot };
  }
};
const VERIFY = {
  run(scen) {
    const cbr = {}; for (const r of MAP.allRooms()) cbr[r.id] = MAP.containersFor(r);
    const opened = new Set(Object.keys(scen.roles).filter(id => scen.roles[id] === 'open'));
    const pass = id => opened.has(id) || scen.roles[id] === 'open';
    let reach = ADJ.reachable('foyer', pass, false);
    for (const need of ['corS', 'corN', 'corE', 'corW', 'corM', 'corV', 'hall', 'rest', 'street']) if (!reach.has(need)) return { ok: false, why: 'blocked ' + need };
    const taken = new Set(); let keys = 0; const plan = [];
    const collect = () => { for (const rid of reach) for (const c of (cbr[rid] || [])) if (scen.keyIn[c.cid] && !taken.has(c.cid)) { taken.add(c.cid); keys++; plan.push('key@' + c.cid); } };
    collect();
    if (keys < 1) return { ok: false, why: 'no first key' };
    for (let g = 0; g < 40; g++) {
      let prog = false;
      for (const l of ADJ.links) {
        if (l.kind !== 'door' || scen.roles[l.door] !== 'key' || opened.has(l.door)) continue;
        if ((reach.has(l.a) || reach.has(l.b)) && keys > 0) { keys--; opened.add(l.door); plan.push('open ' + l.door); reach = ADJ.reachable('foyer', pass, false); collect(); prog = true; }
      }
      if ([...opened].filter(id => scen.roles[id] === 'key').length >= 15) break;
      if (!prog) break;
    }
    const n = [...opened].filter(id => scen.roles[id] === 'key').length;
    if (n < 15) return { ok: false, why: 'chain ' + n };
    if (!ADJ.reachable('foyer', pass, true).has('study')) return { ok: false, why: 'boss unreachable' };
    return { ok: true, plan, n };
  },
  make(seedStart) {
    ADJ.build();
    for (let i = 0; i < 32; i++) {
      const seed = (seedStart + i * 7919) >>> 0;
      const scen = SCEN.generate(seed);
      const v = this.run(scen);
      if (v.ok) { L('verify', 'проходимость доказана seed=' + seed + ' дверей=' + v.n, v.plan.slice(0, 40)); return scen; }
    }
    const scen = SCEN.generate(seedStart >>> 0);
    const pub = MAP.dining().concat(MAP.toilets()).flatMap(r => MAP.containersFor(r));
    const keyDoors = Object.keys(scen.roles).filter(id => scen.roles[id] === 'key');
    for (const k of Object.keys(scen.keyIn)) delete scen.keyIn[k];
    keyDoors.forEach((d, i) => { const c = pub[i % pub.length]; scen.keyIn[c.cid] = true; scen.loot[c.cid] = { kind: 'key' }; });
    L('verify', 'fallback раскладка', [], null, 'warn');
    return scen;
  }
};

// ================= MAT =================
const MAT = {
  cache: {}, size: 512, W: null,
  tex(name, painter) {
    if (this.cache[name]) return this.cache[name];
    const sz = this.size;
    const t = new B.DynamicTexture('t_' + name, { width: sz, height: sz }, RT.scene, true);
    const c = t.getContext(); painter(c, sz, mulberry32(name.length * 7919 + 17)); t.update();
    t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8;
    this.cache[name] = t; return t;
  },
  base(c, sz, r, col, amp, n) {
    c.fillStyle = col; c.fillRect(0, 0, sz, sz);
    for (let i = 0; i < n; i++) { const g = Math.floor(r() * amp) - amp / 2; c.fillStyle = 'rgba(' + (128 + g) + ',' + (122 + g) + ',' + (112 + g) + ',.06)'; c.fillRect(r() * sz, r() * sz, 1 + r() * 3, 1 + r() * 3); }
  },
  std(name, painter, spec = .05, tile) {
    const m = new B.StandardMaterial('m_' + name, RT.scene);
    if (painter) m.diffuseTexture = this.tex(name, painter);
    m.specularColor = new B.Color3(spec, spec, spec); m.specularPower = 48;
    m.maxSimultaneousLights = 8; m.ambientColor = new B.Color3(.35, .35, .38);
    if (tile) m._tile = tile;
    return m;
  },
  build() {
    const W = {};
    W.wood = this.std('wood', (c, s, r) => {
      MAT.base(c, s, r, '#4b3524', 30, s * 3);
      for (let p = 0; p < 6; p++) {
        const y0 = p * s / 6;
        c.fillStyle = 'rgba(18,11,5,.6)'; c.fillRect(0, y0, s, 3);
        c.strokeStyle = 'rgba(70,48,28,.35)';
        for (let i = 0; i < 9; i++) { c.lineWidth = 1; c.beginPath(); const yy = y0 + r() * s / 6; c.moveTo(0, yy); c.bezierCurveTo(s * .3, yy + r() * 6 - 3, s * .6, yy + r() * 6 - 3, s, yy); c.stroke(); }
        c.fillStyle = 'rgba(12,7,3,.5)'; c.fillRect(r() * s, y0 + s / 12, 3, 3);
      }
    }, .07, 2.2);
    W.carpet = this.std('carpet', (c, s, r) => {
      MAT.base(c, s, r, '#4d1c22', 22, s * 8);
      c.strokeStyle = 'rgba(158,96,74,.26)'; c.lineWidth = 5; c.strokeRect(s * .07, s * .07, s * .86, s * .86);
      c.strokeStyle = 'rgba(158,96,74,.16)'; c.lineWidth = 2; c.strokeRect(s * .16, s * .16, s * .68, s * .68);
      c.fillStyle = 'rgba(170,110,86,.12)';
      for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; c.beginPath(); c.arc(s * .5 + Math.cos(a) * s * .28, s * .5 + Math.sin(a) * s * .28, 5, 0, 7); c.fill(); }
    }, .02, 2.4);
    W.wall = this.std('wall', (c, s, r) => {
      MAT.base(c, s, r, '#3a352c', 20, s * 3);
      c.fillStyle = 'rgba(74,66,50,.35)'; for (let x = 0; x < s; x += s / 8) c.fillRect(x, 0, s / 22, s);
      c.strokeStyle = 'rgba(120,104,74,.16)'; c.lineWidth = 2;
      for (let x = 0; x < s; x += s / 4) for (let y = 0; y < s; y += s / 4) { c.beginPath(); c.arc(x + s / 8, y + s / 8, s / 20, 0, 7); c.stroke(); }
      c.strokeStyle = 'rgba(16,12,8,.4)'; c.lineWidth = 1;
      for (let i = 0; i < 7; i++) { c.beginPath(); let x = r() * s, y = r() * s; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += r() * 30 - 15; y += r() * 26; c.lineTo(x, y); } c.stroke(); }
    }, .03, 2.6);
    W.wallLux = this.std('wallLux', (c, s, r) => {
      MAT.base(c, s, r, '#452e3e', 18, s * 3);
      c.strokeStyle = 'rgba(170,120,104,.26)'; c.lineWidth = 2;
      for (let x = 0; x < s; x += s / 4) for (let y = 0; y < s; y += s / 4) { c.beginPath(); c.arc(x + s / 8, y + s / 8, s / 15, 0, 7); c.stroke(); c.beginPath(); c.arc(x + s / 8, y + s / 8, s / 30, 0, 7); c.stroke(); }
    }, .04, 2.6);
    W.plaster = this.std('plaster', (c, s, r) => { MAT.base(c, s, r, '#2b2823', 16, s * 4); c.strokeStyle = 'rgba(14,12,9,.35)'; for (let i = 0; i < 8; i++) { c.beginPath(); let x = r() * s, y = r() * s; c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += r() * 40 - 20; y += r() * 30; c.lineTo(x, y); } c.stroke(); } }, .02, 3);
    W.tile = this.std('tile', (c, s, r) => {
      MAT.base(c, s, r, '#4a5052', 12, s * 2);
      const n = 8; c.strokeStyle = 'rgba(16,18,20,.85)'; c.lineWidth = 3;
      for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s / n, 0); c.lineTo(i * s / n, s); c.stroke(); c.beginPath(); c.moveTo(0, i * s / n); c.lineTo(s, i * s / n); c.stroke(); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) { c.fillStyle = 'rgba(255,255,255,.045)'; c.fillRect(i * s / n + 2, j * s / n + 2, s / n - 4, s / n - 4); }
    }, .18, 1.8);
    W.stone = this.std('stone', (c, s, r) => {
      MAT.base(c, s, r, '#36363a', 26, s * 4);
      c.strokeStyle = 'rgba(12,12,15,.75)'; c.lineWidth = 3;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) c.strokeRect(i * s / 5 + (j % 2) * s / 10, j * s / 5, s / 5, s / 5);
    }, .05, 2.4);
    W.door = this.std('door', (c, s, r) => {
      MAT.base(c, s, r, '#3d2716', 22, s * 3);
      c.strokeStyle = 'rgba(18,10,4,.8)'; c.lineWidth = 6; c.strokeRect(s * .13, s * .07, s * .74, s * .38); c.strokeRect(s * .13, s * .55, s * .74, s * .38);
      c.strokeStyle = 'rgba(96,66,36,.3)'; c.lineWidth = 2; c.strokeRect(s * .2, s * .13, s * .6, s * .26); c.strokeRect(s * .2, s * .61, s * .6, s * .26);
    }, .09, 1.4);
    W.trim = this.std('trim', (c, s, r) => MAT.base(c, s, r, '#241a12', 14, s * 2), .08, 1.5);
    W.metal = this.std('metal', (c, s, r) => MAT.base(c, s, r, '#55503f', 20, s * 3), .5, 1);
    W.fabric = this.std('fabric', (c, s, r) => MAT.base(c, s, r, '#453a50', 18, s * 7), .02, 1.2);
    W.fabricRed = this.std('fabricRed', (c, s, r) => MAT.base(c, s, r, '#56222c', 18, s * 7), .02, 1.2);
    W.paper = this.std('paper', (c, s, r) => MAT.base(c, s, r, '#8a7a5e', 16, s * 2), .03, 1);
    W.leaf = this.std('leaf', (c, s, r) => MAT.base(c, s, r, '#2f4030', 20, s * 6), .04, 1);
    W.mirror = new B.StandardMaterial('m_mirror', RT.scene); W.mirror.diffuseColor = new B.Color3(.3, .34, .38); W.mirror.specularColor = new B.Color3(.9, .9, .95); W.mirror.specularPower = 128; W.mirror.maxSimultaneousLights = 8;
    W.dark = new B.StandardMaterial('m_dark', RT.scene); W.dark.diffuseColor = new B.Color3(.07, .06, .08); W.dark.specularColor = B.Color3.Black(); W.dark.maxSimultaneousLights = 8;
    W.gold = new B.StandardMaterial('m_gold', RT.scene); W.gold.diffuseColor = new B.Color3(.55, .44, .18); W.gold.specularColor = new B.Color3(.8, .7, .4); W.gold.specularPower = 96; W.gold.maxSimultaneousLights = 8;
    W.paint = new B.StandardMaterial('m_paint', RT.scene); W.paint.diffuseColor = new B.Color3(.17, .14, .19); W.paint.specularColor = new B.Color3(.05, .05, .05); W.paint.maxSimultaneousLights = 8;
    W.heart = new B.StandardMaterial('m_heart', RT.scene); W.heart.diffuseColor = new B.Color3(.8, .1, .16); W.heart.emissiveColor = new B.Color3(.32, .02, .05); W.heart.specularColor = new B.Color3(.4, .2, .2);
    W.keyM = new B.StandardMaterial('m_key', RT.scene); W.keyM.diffuseColor = new B.Color3(.9, .76, .3); W.keyM.emissiveColor = new B.Color3(.3, .24, .06); W.keyM.specularColor = new B.Color3(.9, .8, .5);
    W.flame = new B.StandardMaterial('m_flame', RT.scene); W.flame.emissiveColor = new B.Color3(1, .66, .26); W.flame.diffuseColor = B.Color3.Black(); W.flame.disableLighting = true;
    W.eye = new B.StandardMaterial('m_eye', RT.scene); W.eye.emissiveColor = new B.Color3(1, .22, .1); W.eye.diffuseColor = B.Color3.Black(); W.eye.disableLighting = true;
    W.night = new B.StandardMaterial('m_night', RT.scene); W.night.emissiveColor = new B.Color3(.03, .045, .08); W.night.diffuseColor = B.Color3.Black(); W.night.disableLighting = true;
    W.cone = new B.StandardMaterial('m_cone', RT.scene); W.cone.emissiveColor = new B.Color3(1, .92, .72); W.cone.diffuseColor = B.Color3.Black(); W.cone.alpha = .055; W.cone.disableLighting = true; W.cone.backFaceCulling = false;
    this.W = W; return W;
  }
};

// ================= WORLD =================
const WORLD = {
  rooms: [], doors: new Map(), containers: [], pickups: [], movables: [], windows: [], candles: [],
  shards: [], projectiles: [], scorches: [], coinStreams: [],
  exitDoor: null, painting: null, flash: null, flashModel: null, cone: null, dust: null, pipeline: null, glow: null, shadow: null, hemi: null, moon: null,
  _dipT: 0, _dipNext: 6, _lightT: 0, sway: { x: 0, y: 0, vx: 0, vy: 0 },
  box(n, w, h, d, mat, x, y, z, p) { const m = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, RT.scene); m.material = mat; m.position.set(x, y, z); if (p) m.parent = p; if (mat && mat._tile) this.uv(m, w, h, d, mat._tile); return m; },
  cyl(n, h, dt, db, mat, x, y, z, p, t) { const m = B.MeshBuilder.CreateCylinder(n, { height: h, diameterTop: dt, diameterBottom: db, tessellation: t || 12 }, RT.scene); m.material = mat; m.position.set(x, y, z); if (p) m.parent = p; return m; },
  sph(n, d, mat, x, y, z, p) { const m = B.MeshBuilder.CreateSphere(n, { diameter: d, segments: 8 }, RT.scene); m.material = mat; m.position.set(x, y, z); if (p) m.parent = p; return m; },
  uv(mesh, w, h, d, tile) {
    guard(() => {
      const uv = mesh.getVerticesData(B.VertexBuffer.UVKind); if (!uv) return;
      const pos = mesh.getVerticesData(B.VertexBuffer.PositionKind), nor = mesh.getVerticesData(B.VertexBuffer.NormalKind);
      if (!pos || !nor) return;
      for (let i = 0; i < uv.length / 2; i++) {
        const nx = nor[i * 3], ny = nor[i * 3 + 1];
        const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
        let u, v;
        if (Math.abs(nx) > .5) { u = pz / tile; v = py / tile; }
        else if (Math.abs(ny) > .5) { u = px / tile; v = pz / tile; }
        else { u = px / tile; v = py / tile; }
        uv[i * 2] = u; uv[i * 2 + 1] = v;
      }
      mesh.updateVerticesData(B.VertexBuffer.UVKind, uv);
    }, 'uv');
  },
  rect(r) { return { x0: r.x * S, z0: r.z * S, x1: (r.x + r.w) * S, z1: (r.z + r.d) * S }; },
  center(r) { return { x: (r.x + r.w / 2) * S, z: (r.z + r.d / 2) * S }; },
  async build(progress) {
    const sc = RT.scene, W = MAT.W;
    this.hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), sc);
    this.hemi.intensity = .16; this.hemi.diffuse = new B.Color3(.34, .37, .5); this.hemi.groundColor = new B.Color3(.04, .04, .06);
    this.moon = new B.DirectionalLight('moon', new B.Vector3(-.4, -1, .3), sc);
    this.moon.intensity = .07; this.moon.diffuse = new B.Color3(.42, .48, .72);
    this.flash = new B.SpotLight('flash', RT.cam.position.clone(), new B.Vector3(0, 0, 1), .86, 2.4, sc);
    this.flash.intensity = 0; this.flash.range = 32; this.flash.diffuse = new B.Color3(1, .94, .8); this.flash.specular = new B.Color3(.5, .45, .35);
    RT.flashLight = this.flash;
    const list = MAP.allRooms();
    for (let i = 0; i < list.length; i++) {
      guard(() => this.buildRoom(list[i], W), 'room ' + list[i].id);
      if (i % 8 === 0) { progress?.('Особняк ' + Math.round(i / list.length * 100) + '%', .4 + .4 * i / list.length); await nextFrame(); }
    }
    guard(() => this.buildExit(W), 'exit');
    progress?.('Свет и тени', .84); await nextFrame();
    guard(() => this.buildFlashModel(W), 'flashModel');
    guard(() => this.buildDust(), 'dust');
    guard(() => this.buildPipeline(), 'pipeline');
    guard(() => {
      this.glow = new B.GlowLayer('glow', sc, { blurKernelSize: 32 }); this.glow.intensity = .45;
      for (const m of sc.meshes) if (m.material === W.flame || m.material === W.eye || m.material === W.keyM || m.material === W.heart) this.glow.addIncludedOnlyMesh(m);
    }, 'glow');
    guard(() => this.setupShadows(), 'shadows');
    guard(() => this.spawnThrowables(), 'throwables');
    progress?.('Готово', .96); await nextFrame();
    return this;
  },
  buildRoom(r, W) {
    const rc = this.rect(r);
    const root = new B.TransformNode('root_' + r.id, RT.scene);
    const rt = { def: r, x0: rc.x0, z0: rc.z0, x1: rc.x1, z1: rc.z1, cx: (rc.x0 + rc.x1) / 2, cz: (rc.z0 + rc.z1) / 2, root };
    this.rooms.push(rt);
    const w = rc.x1 - rc.x0, d = rc.z1 - rc.z0;
    const fm = r.type === 'lux' ? W.carpet : r.type === 'toilet' ? W.tile : (r.type === 'stone' || r.type === 'balcony') ? W.stone : r.type === 'corridor' ? W.carpet : r.type === 'attic' ? W.stone : r.type === 'void' ? W.stone : W.wood;
    const fl = this.box('fl_' + r.id, w, .3, d, fm, rt.cx, -.15, rt.cz, root); fl.receiveShadows = true;
    if (!r.outdoor && r.type !== 'void') this.box('ce_' + r.id, w, .3, d, W.plaster, rt.cx, H + .15, rt.cz, root);
    const wm = r.type === 'lux' ? W.wallLux : r.type === 'toilet' ? W.tile : W.wall;
    if (!r.noWalls) this.buildWalls(r, rt, wm, root, W);
    if (r.door) this.buildDoor(r, rt, W, root);
    this.buildWindows(r, rt, W, root);
    this.furnish(r, rt, W, root);
  },
  gapsFor(r, side) {
    const gaps = [], opp = { n: 's', s: 'n', w: 'e', e: 'w' }[side], rc = this.rect(r);
    const horiz = side === 'n' || side === 's';
    const edgeLen = horiz ? rc.x1 - rc.x0 : rc.z1 - rc.z0;
    const base = horiz ? rc.x0 : rc.z0;
    if (r.door && r.door.side === side) { const c = r.door.at * edgeLen; gaps.push([c - DW / 2, c + DW / 2, 'door']); }
    if (r.arch && r.arch.includes(side)) gaps.push([edgeLen / 2 - AW / 2, edgeLen / 2 + AW / 2, 'arch']);
    if (r.exit && side === 's') gaps.push([edgeLen / 2 - EXITW / 2, edgeLen / 2 + EXITW / 2, 'exit']);
    for (const o of MAP.allRooms()) {
      if (o.id === r.id) continue;
      const oc = this.rect(o); let a = -1, b = -1;
      if (side === 'n' && Math.abs(oc.z1 - rc.z0) < .02) { a = Math.max(rc.x0, oc.x0) - base; b = Math.min(rc.x1, oc.x1) - base; }
      if (side === 's' && Math.abs(oc.z0 - rc.z1) < .02) { a = Math.max(rc.x0, oc.x0) - base; b = Math.min(rc.x1, oc.x1) - base; }
      if (side === 'w' && Math.abs(oc.x1 - rc.x0) < .02) { a = Math.max(rc.z0, oc.z0) - base; b = Math.min(rc.z1, oc.z1) - base; }
      if (side === 'e' && Math.abs(oc.x0 - rc.x1) < .02) { a = Math.max(rc.z0, oc.z0) - base; b = Math.min(rc.z1, oc.z1) - base; }
      if (b > a) {
        const oH = opp === 'n' || opp === 's';
        if (o.door && o.door.side === opp) { const oLen = oH ? oc.x1 - oc.x0 : oc.z1 - oc.z0; const gc = (oH ? oc.x0 : oc.z0) + o.door.at * oLen - base; gaps.push([gc - DW / 2, gc + DW / 2, 'door']); }
        else if (o.arch && o.arch.includes(opp)) { const gc = (oH ? (oc.x0 + oc.x1) / 2 : (oc.z0 + oc.z1) / 2) - base; gaps.push([gc - AW / 2, gc + AW / 2, 'arch']); }
        else {
          const exitEdge = (r.exit && side === 's') || (o.exit && opp === 's');
          if (r.always && o.always && !r.door && !o.door && r.type !== 'toilet' && o.type !== 'toilet' && !exitEdge) gaps.push([a, b, 'open']);
        }
      }
      if (r.always && o.always && r.type !== 'toilet' && o.type !== 'toilet') {
        const eps = .06; let ia = -1, ib = -1;
        if (horiz) { const z = side === 'n' ? rc.z0 : rc.z1; if (z > oc.z0 + eps && z < oc.z1 - eps) { ia = Math.max(rc.x0, oc.x0 + eps) - base; ib = Math.min(rc.x1, oc.x1 - eps) - base; } }
        else { const x = side === 'w' ? rc.x0 : rc.x1; if (x > oc.x0 + eps && x < oc.x1 - eps) { ia = Math.max(rc.z0, oc.z0 + eps) - base; ib = Math.min(rc.z1, oc.z1 - eps) - base; } }
        if (ib > ia) gaps.push([ia, ib, 'open']);
      }
    }
    return gaps.sort((p, q) => p[0] - q[0]);
  },
  buildWalls(r, rt, mat, root, W) {
    for (const side of ['n', 's', 'w', 'e']) {
      const horiz = side === 'n' || side === 's';
      const len = horiz ? rt.x1 - rt.x0 : rt.z1 - rt.z0;
      const gaps = this.gapsFor(r, side);
      let cur = 0; const segs = [];
      for (const g of gaps) { if (g[0] > cur) segs.push([cur, Math.min(g[0], len), 'wall']); cur = Math.max(cur, g[1]); if (g[2] !== 'open') segs.push([g[0], g[1], g[2]]); }
      if (cur < len) segs.push([cur, len, 'wall']);
      for (const sg of segs) {
        const a = sg[0], b = sg[1], kind = sg[2];
        if (b - a < .05) continue;
        const mid = (a + b) / 2, sl = b - a;
        const px = horiz ? rt.x0 + mid : (side === 'w' ? rt.x0 : rt.x1);
        const pz = horiz ? (side === 'n' ? rt.z0 : rt.z1) : rt.z0 + mid;
        const w = horiz ? sl : WALL_T, d = horiz ? WALL_T : sl;
        const tag = r.id + side + a.toFixed(1);
        if (kind === 'wall') {
          const m = this.box('w_' + tag, w, H, d, mat, px, H / 2, pz, root); m.receiveShadows = true;
          this.box('bb_' + tag, w + .02, .22, d + .09, W.trim, px, .11, pz, root);
          NAV.segs.push({ x1: px - w / 2, z1: pz - d / 2, x2: px + w / 2, z2: pz + d / 2, cx: px, cz: pz, horiz });
        } else {
          const gh = kind === 'door' ? DOOR_H : kind === 'exit' ? DOOR_H + .5 : ARCH_H;
          const hh = H - gh;
          if (hh > .06) this.box('hdr_' + tag, w, hh, d, mat, px, gh + hh / 2, pz, root);
          const fw = horiz ? .2 : WALL_T + .18, fd = horiz ? WALL_T + .18 : .2;
          this.box('j1_' + tag, fw, gh, fd, W.trim, horiz ? rt.x0 + a : px, gh / 2, horiz ? pz : rt.z0 + a, root);
          this.box('j2_' + tag, fw, gh, fd, W.trim, horiz ? rt.x0 + b : px, gh / 2, horiz ? pz : rt.z0 + b, root);
          this.box('lin_' + tag, horiz ? sl + .4 : WALL_T + .22, .22, horiz ? WALL_T + .22 : sl + .4, W.trim, px, gh + .11, pz, root);
          this.box('thr_' + tag, horiz ? sl : WALL_T + .14, .05, horiz ? WALL_T + .14 : sl, W.trim, px, .026, pz, root);
        }
      }
    }
  },
  buildDoor(r, rt, W, root) {
    const side = r.door.side, horiz = side === 'n' || side === 's';
    const len = horiz ? rt.x1 - rt.x0 : rt.z1 - rt.z0, gapA = r.door.at * len - DW / 2;
    let hx, hz, baseRot, sign;
    if (side === 'n') { hx = rt.x0 + gapA; hz = rt.z0; baseRot = 0; sign = -1; }
    else if (side === 's') { hx = rt.x0 + gapA; hz = rt.z1; baseRot = 0; sign = 1; }
    else if (side === 'w') { hx = rt.x0; hz = rt.z0 + gapA; baseRot = -Math.PI / 2; sign = 1; }
    else { hx = rt.x1; hz = rt.z0 + gapA; baseRot = -Math.PI / 2; sign = -1; }
    const pivot = new B.TransformNode('dp_' + r.id, RT.scene); pivot.position.set(hx, 0, hz); pivot.parent = root;
    const lw = DW - .22, lh = DOOR_H - .1;
    const leaf = this.box('d_' + r.id, lw, lh, .15, W.door, lw / 2 + .09, lh / 2 + .03, 0, pivot);
    this.box('dp1_' + r.id, lw * .58, lh * .26, .19, W.door, lw / 2 + .09, lh * .72, 0, pivot);
    this.box('dp2_' + r.id, lw * .58, lh * .3, .19, W.door, lw / 2 + .09, lh * .3, 0, pivot);
    const knob = this.sph('dk_' + r.id, .16, W.metal, lw - .14, 1.5, .12, pivot);
    this.sph('dk2_' + r.id, .16, W.metal, lw - .14, 1.5, -.12, pivot);
    this.box('dpl_' + r.id, .24, .4, .03, W.metal, lw - .14, 1.5, .09, pivot);
    leaf.metadata = { interact: 'door', id: r.id }; knob.metadata = { interact: 'door', id: r.id };
    const role = r.boss ? 'boss' : (RT.scen.roles[r.id] || 'hard');
    const state = role === 'open' ? 'open' : role === 'key' ? 'locked' : role === 'boss' ? 'boss' : 'hard';
    const d = { id: r.id, roomId: r.id, pivot, leaf, state, role, gate: r.door.gate, angle: state === 'open' ? 1.85 : 0, target: state === 'open' ? 1.85 : 0, baseRot, sign, horiz, rattle: 0, cx: hx + (horiz ? DW / 2 : 0), cz: hz + (horiz ? 0 : DW / 2) };
    pivot.rotation.y = baseRot + d.angle * sign;
    this.doors.set(r.id, d);
  },
  buildWindows(r, rt, W, root) {
    if (r.type === 'corridor' || r.type === 'void') return;
    for (const side of ['n', 's', 'w', 'e']) {
      const horiz = side === 'n' || side === 's';
      const len = horiz ? rt.x1 - rt.x0 : rt.z1 - rt.z0;
      if (len < 6) continue;
      const outer = (side === 'n' && r.z <= 0) || (side === 's' && r.z + r.d >= 48) || (side === 'w' && r.x <= 0) || (side === 'e' && r.x + r.w >= 64);
      if (!outer) continue;
      const n = Math.max(1, Math.floor(len / 8));
      for (let i = 0; i < n; i++) {
        const c = (i + .5) / n * len;
        let x, z, w, d;
        if (side === 'n') { x = rt.x0 + c; z = rt.z0 + .18; w = 2.2; d = .07; }
        else if (side === 's') { x = rt.x0 + c; z = rt.z1 - .18; w = 2.2; d = .07; }
        else if (side === 'w') { x = rt.x0 + .18; z = rt.z0 + c; w = .07; d = 2.2; }
        else { x = rt.x1 - .18; z = rt.z0 + c; w = .07; d = 2.2; }
        const wm = W.night.clone('wm_' + r.id + i);
        this.box('win_' + r.id + i, w, 2.3, d, wm, x, 2.6, z, root);
        this.box('wf_' + r.id + i, w + .36, 2.66, d + .16, W.trim, x, 2.6, z, root);
        this.box('wmu_' + r.id + i, horiz ? .09 : w, 2.3, horiz ? d + .02 : .09, W.trim, x, 2.6, z, root);
        this.box('wsi_' + r.id + i, horiz ? w + .5 : .5, .1, horiz ? .5 : d + .5, W.trim, x, 1.36, z, root);
        this.windows.push({ mat: wm });
      }
    }
  },
  furnish(r, rt, W, root) {
    const rng = mulberry32(RT.seed + r.id.length * 131 + r.x * 7);
    const slots = [], m = 1.4;
    for (let i = 0; i < 4; i++) {
      const t = (i + .5) / 4;
      slots.push({ x: rt.x0 + t * (rt.x1 - rt.x0), z: rt.z0 + m, rot: 0 });
      slots.push({ x: rt.x0 + t * (rt.x1 - rt.x0), z: rt.z1 - m, rot: Math.PI });
      slots.push({ x: rt.x0 + m, z: rt.z0 + t * (rt.z1 - rt.z0), rot: Math.PI / 2 });
      slots.push({ x: rt.x1 - m, z: rt.z0 + t * (rt.z1 - rt.z0), rot: -Math.PI / 2 });
    }
    const sh = sshuffle(rng, slots); let si = 0;
    const defs = MAP.containersFor(r), idx = {};
    for (const kind of (r.furn || [])) {
      const s = sh[si++ % sh.length];
      const x = clamp(s.x + srndI(rng, -1, 1) * .25, rt.x0 + .85, rt.x1 - .85);
      const z = clamp(s.z + srndI(rng, -1, 1) * .25, rt.z0 + .85, rt.z1 - .85);
      guard(() => this.furn(kind, r, x, z, s.rot, W, defs, idx, rng, root), 'furn ' + r.id + ':' + kind);
    }
  },
  solid(x, z, hw, hd) { NAV.solids.push({ x0: x - hw, z0: z - hd, x1: x + hw, z1: z + hd }); },
  furn(kind, r, x, z, rot, W, defs, idx, rng, root) {
    const g = new B.TransformNode('f_' + kind + '_' + this.movables.length + '_' + Math.round(x * 9), RT.scene);
    g.position.set(x, 0, z); g.rotation.y = rot; g.parent = root;
    const mov = (mass, size, throwable, hw, hd, label) => {
      const mv = { id: 'mv' + this.movables.length, kind, label, x, z, y: g.position.y, restY: g.position.y, vx: 0, vz: 0, vy: 0, mass, size, hw, hd, mesh: g, fallen: false, held: false, throwable: !!throwable, flying: false, pushCd: 0, destroyed: false };
      g.metadata = { interact: 'movable', mvid: mv.id }; this.movables.push(mv); return mv;
    };
    const cont = (mesh, lid, lidType, label) => {
      const i = idx[kind] = (idx[kind] || 0); idx[kind]++;
      const def = defs.find(c => (c.kind === kind || (kind === 'vaseOnTable' && c.kind === 'vase' && c.onTable)) && c.cid.endsWith(':' + i));
      if (!def) return;
      const c = { cid: def.cid, room: def.room, kind: def.kind, onTable: def.onTable, x, z, y: def.onTable ? 1.14 : 0, mesh: g, lid, lidType, label, opened: false, spawned: false, anim: null, animT: 0, roll: RT.scen.loot[def.cid] || { kind: 'none' } };
      if (def.onTable) g.position.y = 1.14;
      mesh.metadata = { interact: 'container', cid: def.cid };
      if (lid) lid.metadata = { interact: 'container', cid: def.cid };
      this.containers.push(c);
    };
    switch (kind) {
      case 'bed': case 'bed2': { const w = kind === 'bed2' ? 3.2 : 2.2; this.box('bed', w, .5, 4, W.wood, 0, .25, 0, g); this.box('mat', w - .2, .34, 3.8, W.fabric, 0, .66, 0, g); this.box('head', w, 1.6, .26, W.wood, 0, .8, -2, g); this.box('pil', w * .6, .24, .8, W.paper, 0, .95, -1.4, g); this.solid(x, z, w / 2 + .1, 2.1); break; }
      case 'wardrobe': { const body = this.box('wd', 2.2, 3.4, 1, W.wood, 0, 1.7, 0, g); const piv = new B.TransformNode('wdp', RT.scene); piv.parent = g; piv.position.set(-1.1, 0, .55); const lid = this.box('wdD', 1.05, 3.2, .09, W.door, .55, 1.7, 0, piv); this.box('wdD2', 1.05, 3.2, .09, W.door, .55, 1.7, .55, g); this.box('wdT', 2.3, .16, 1.1, W.trim, 0, 3.46, 0, g); cont(body, piv, 'swing', 'Шкаф'); this.solid(x, z, 1.2, .6); break; }
      case 'drawer': { const m = this.box('dr', 1.2, 1.1, .9, W.wood, 0, .55, 0, g); const lid = this.box('drD', 1.1, .3, .8, W.door, 0, .8, 0, g); this.sph('drK', .09, W.metal, 0, .8, .44, g); cont(m, lid, 'slide', 'Комод'); this.solid(x, z, .65, .5); break; }
      case 'chest': { const m = this.box('ch', 1.6, .9, 1, W.wood, 0, .45, 0, g); const piv = new B.TransformNode('chp', RT.scene); piv.parent = g; piv.position.set(0, .9, -.5); const lid = this.box('chL', 1.6, .2, 1, W.door, 0, .1, .5, piv); this.box('chB', 1.64, .12, .12, W.metal, 0, .5, .5, g); cont(m, lid, 'lid', 'Сундук'); this.solid(x, z, .85, .55); break; }
      case 'box': { const m = this.box('bx', .9, .7, .9, W.paper, 0, .35, 0, g); const lid = this.box('bxL', .95, .1, .95, W.paper, 0, .75, 0, g); cont(m, lid, 'pop', 'Коробка'); mov(4, .5, true, .48, .48, 'Коробка'); break; }
      case 'vase': case 'vaseOnTable': { const m = this.cyl('vs', .9, .3, .55, W.tile, 0, .45, 0, g); this.cyl('vsN', .28, .18, .3, W.tile, 0, .98, 0, g); cont(m, null, 'break', 'Ваза'); const mv = mov(2, .3, true, .3, .3, 'Ваза'); mv.y = g.position.y; mv.restY = g.position.y; break; }
      case 'table': { this.box('tb', 2.2, .14, 1.4, W.wood, 0, 1.05, 0, g); for (const p of [[-1, -.6], [1, -.6], [-1, .6], [1, .6]]) this.box('tl', .13, 1, .13, W.wood, p[0], .5, p[1], g); this.solid(x, z, 1.15, .75); break; }
      case 'chair': { this.box('cs', .8, .12, .8, W.wood, 0, .6, 0, g); this.box('cb', .8, 1, .12, W.wood, 0, 1.1, -.4, g); for (const p of [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]) this.box('cl', .09, .6, .09, W.wood, p[0], .3, p[1], g); mov(6, .45, true, .42, .42, 'Стул'); break; }
      case 'lamp': { this.cyl('lp', 1.8, .08, .13, W.metal, 0, .9, 0, g); this.cyl('ls', .5, .5, .7, W.fabricRed, 0, 1.9, 0, g); const fl = this.sph('lf', .16, W.flame, 0, 1.86, 0, g); const pl = new B.PointLight('pl' + this.candles.length, new B.Vector3(x, 2, z), RT.scene); pl.intensity = .55; pl.range = 11; pl.diffuse = new B.Color3(1, .68, .34); this.candles.push({ pl, flame: fl, ph: rng() * 7, x, z, base: .55 }); this.solid(x, z, .3, .3); break; }
      case 'sconce': { this.box('sc', .18, .42, .14, W.metal, 0, 2.3, 0, g); const fl = this.sph('scf', .13, W.flame, 0, 2.56, .09, g); const pl = new B.PointLight('sc' + this.candles.length, new B.Vector3(x, 2.55, z), RT.scene); pl.intensity = .38; pl.range = 8; pl.diffuse = new B.Color3(1, .62, .3); this.candles.push({ pl, flame: fl, ph: rng() * 7, x, z, base: .38 }); break; }
      case 'chandelier': { this.cyl('chR', .8, .06, .06, W.metal, 0, H - .5, 0, g); this.cyl('chB', .3, 1.4, 1, W.metal, 0, H - 1, 0, g, 8); const fs = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; fs.push(this.sph('chf' + i, .13, W.flame, Math.cos(a) * .6, H - .95, Math.sin(a) * .6, g)); } const pl = new B.PointLight('ch' + this.candles.length, new B.Vector3(x, H - 1.1, z), RT.scene); pl.intensity = .85; pl.range = 17; pl.diffuse = new B.Color3(1, .72, .38); this.candles.push({ pl, flame: fs[0], multi: fs, ph: rng() * 7, x, z, base: .85 }); break; }
      case 'lampPost': { this.cyl('lpp', 3.4, .1, .15, W.metal, 0, 1.7, 0, g); this.sph('lph', .42, W.flame, 0, 3.5, 0, g); const pl = new B.PointLight('lp' + this.candles.length, new B.Vector3(x, 3.5, z), RT.scene); pl.intensity = .75; pl.range = 16; pl.diffuse = new B.Color3(1, .76, .42); this.candles.push({ ph: rng() * 7, x, z, base: .75 }); this.solid(x, z, .22, .22); break; }
      case 'bookshelf': { this.box('bs', 2, 3, .6, W.wood, 0, 1.5, 0, g); for (let i = 0; i < 4; i++) this.box('bk' + i, 1.8, .5, .42, i % 2 ? W.fabricRed : W.fabric, 0, .5 + i * .7, .1, g); this.solid(x, z, 1.05, .35); break; }
      case 'rug': this.box('rug', 3.6, .04, 2.6, W.carpet, 0, .022, 0, g); break;
      case 'runner': { const hz = (rt.x1 - rt.x0) > (rt.z1 - rt.z0); this.box('run', hz ? (rt.x1 - rt.x0) - 1.2 : 1.7, .035, hz ? 1.7 : (rt.z1 - rt.z0) - 1.2, W.carpet, 0, .024, 0, g); break; }
      case 'mirror': this.box('mr', 1.2, 2.2, .1, W.mirror, 0, 1.8, 0, g); this.box('mrf', 1.42, 2.42, .08, W.gold, 0, 1.8, -.04, g); break;
      case 'painting': this.box('pt', 1.6, 1.2, .08, W.paint, 0, 2.4, 0, g); this.box('ptf', 1.82, 1.42, .06, W.gold, 0, 2.4, -.03, g); break;
      case 'paintingBig': { const m = this.box('ptb', 4, 3.4, .12, W.paint, 0, 2.6, 0, g); this.box('ptbf', 4.4, 3.8, .09, W.gold, 0, 2.6, -.04, g); m.metadata = { interact: 'painting' }; this.painting = { mesh: m, x, y: 2.6, z }; break; }
      case 'gramophone': { const m = this.box('gr', .8, .6, .8, W.wood, 0, .3, 0, g); this.cyl('grh', .8, .9, .2, W.metal, 0, 1, 0, g); m.metadata = { interact: 'gramophone' }; this.solid(x, z, .45, .45); break; }
      case 'radio': { const m = this.box('rd', .9, .6, .5, W.wood, 0, .9, 0, g); this.box('rdt', .8, .5, .4, W.wood, 0, .35, 0, g); m.metadata = { interact: 'radio' }; break; }
      case 'plant': this.cyl('pp', .6, .5, .42, W.tile, 0, .3, 0, g); this.sph('pl', 1.15, W.leaf, 0, 1.1, 0, g); mov(9, .5, false, .5, .5, 'Кадка'); break;
      case 'column': { this.cyl('col', H, .7, .82, W.plaster, 0, H / 2, 0, g, 14); this.box('colB', 1.15, .3, 1.15, W.trim, 0, .15, 0, g); this.box('colT', 1.15, .3, 1.15, W.trim, 0, H - .15, 0, g); this.solid(x, z, .52, .52); break; }
      case 'bench': { this.box('bn', 2.2, .16, .62, W.wood, 0, .55, 0, g); this.box('bn1', .14, .55, .5, W.wood, -.95, .27, 0, g); this.box('bn2', .14, .55, .5, W.wood, .95, .27, 0, g); this.solid(x, z, 1.15, .35); break; }
      case 'sink': this.box('sk', 1, .9, .7, W.tile, 0, .45, 0, g); this.cyl('skb', .22, .72, .72, W.tile, 0, 1, 0, g); this.solid(x, z, .55, .4); break;
      case 'toilet': this.box('tt', .7, .8, .9, W.tile, 0, .4, 0, g); this.box('ttt', .7, .8, .26, W.tile, 0, 1, -.4, g); this.solid(x, z, .4, .5); break;
      case 'counter': this.box('ct', 4, 1.2, 1, W.wood, 0, .6, 0, g); this.box('ctT', 4.2, .12, 1.2, W.trim, 0, 1.26, 0, g); this.solid(x, z, 2.1, .6); break;
      case 'easel': this.box('ea', 1.4, 2, .1, W.paint, 0, 1.4, 0, g); this.box('eal', .1, 2.4, .1, W.wood, -.6, 1.2, .2, g); this.box('ear', .1, 2.4, .1, W.wood, .6, 1.2, .2, g); this.solid(x, z, .75, .3); break;
      case 'crate': this.box('cr', 1.1, 1.1, 1.1, W.wood, 0, .55, 0, g); mov(14, .6, true, .56, .56, 'Ящик'); break;
      case 'candles': for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, cx = Math.cos(a) * 2.2, cz = Math.sin(a) * 2.2; this.cyl('cd' + i, .5, .1, .12, W.paper, cx, .25, cz, g); const fl = this.sph('cdf' + i, .11, W.flame, cx, .56, cz, g); this.candles.push({ flame: fl, ph: rng() * 7, x: x + cx, z: z + cz, base: 0 }); } break;
    }
  },
  buildExit(W) {
    const f = MAP.room('foyer'), rc = this.rect(f);
    const cx = (rc.x0 + rc.x1) / 2, z = rc.z1;
    const pivot = new B.TransformNode('exitP', RT.scene); pivot.position.set(cx - EXITW / 2, 0, z);
    const leaf = this.box('exitD', EXITW, DOOR_H + .4, .24, W.door, EXITW / 2, (DOOR_H + .4) / 2, 0, pivot);
    leaf.metadata = { interact: 'exit' };
    this.box('exP1', EXITW * .6, 1.2, .28, W.door, EXITW / 2, 2.4, 0, pivot);
    this.box('exP2', EXITW * .6, 1.4, .28, W.door, EXITW / 2, 1.1, 0, pivot);
    const chains = [];
    for (let i = 0; i < 3; i++) { const ch = this.box('chain' + i, EXITW + .5, .18, .32, W.metal, EXITW / 2, 1 + i * 1.15, .22, pivot); ch.metadata = { interact: 'exit' }; chains.push(ch); }
    const lock = this.box('exitLock', .44, .58, .34, W.metal, EXITW - .5, 1.6, .28, pivot); lock.metadata = { interact: 'exit' };
    const light = new B.PointLight('exitLight', new B.Vector3(cx, 2, z + 2.5), RT.scene); light.intensity = 0; light.range = 24; light.diffuse = new B.Color3(1, 1, .95);
    const gp = this.box('exitGlow', EXITW, DOOR_H + .4, .06, W.flame, EXITW / 2, (DOOR_H + .4) / 2, .34, pivot); gp.visibility = 0; gp.isPickable = false;
    this.exitDoor = { pivot, leaf, chains, lock, light, glowPlane: gp, state: 'chained', x: cx, z, angle: 0 };
  },
  buildFlashModel(W) {
    const g = new B.TransformNode('flashModel', RT.scene); g.parent = RT.cam; g.position.set(.34, -.32, .62); g.rotation.set(.1, -.1, 0);
    this.cyl('fmB', .4, .085, .095, W.metal, 0, 0, 0, g).rotation.x = Math.PI / 2;
    this.cyl('fmH', .15, .15, .09, W.metal, 0, 0, .26, g).rotation.x = Math.PI / 2;
    this.cyl('fmZ', .03, .155, .155, W.dark, 0, 0, .33, g).rotation.x = Math.PI / 2;
    const lens = this.cyl('fmL', .02, .12, .12, W.flame, 0, 0, .345, g); lens.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) this.cyl('fmR' + i, .018, .1, .1, W.dark, 0, 0, -.12 + i * .07, g).rotation.x = Math.PI / 2;
    this.flashModel = g; this.flashLens = lens;
    const cone = this.cyl('flashCone', 13, .22, 5.4, W.cone, 0, 0, 6.6, RT.cam, 18);
    cone.rotation.x = Math.PI / 2; cone.isPickable = false;
    this.cone = cone;
  },
  buildDust() {
    const ps = new B.ParticleSystem('dust', 400, RT.scene);
    const t = new B.DynamicTexture('dustT', 32, RT.scene, false); const c = t.getContext();
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,240,220,.85)'); g.addColorStop(1, 'rgba(255,240,220,0)');
    c.fillStyle = g; c.fillRect(0, 0, 32, 32); t.update();
    ps.particleTexture = t; ps.emitter = RT.cam.position;
    ps.minEmitBox = new B.Vector3(-7, -2, -7); ps.maxEmitBox = new B.Vector3(7, 3, 7);
    ps.color1 = new B.Color4(.85, .8, .7, .1); ps.color2 = new B.Color4(.6, .6, .55, .05); ps.colorDead = new B.Color4(0, 0, 0, 0);
    ps.minSize = .02; ps.maxSize = .06; ps.minLifeTime = 4; ps.maxLifeTime = 9; ps.emitRate = 50;
    ps.direction1 = new B.Vector3(-.05, -.02, -.05); ps.direction2 = new B.Vector3(.05, .02, .05);
    ps.minEmitPower = .02; ps.maxEmitPower = .08; ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    ps.start(); this.dust = ps;
  },
  buildPipeline() {
    const p = new B.DefaultRenderingPipeline('pipe', true, RT.scene, [RT.cam]);
    p.fxaaEnabled = true;
    p.bloomEnabled = true; p.bloomThreshold = .9; p.bloomWeight = .16; p.bloomKernel = 48;
    p.grainEnabled = RT.quality !== 'low'; if (p.grain) { p.grain.intensity = 7; p.grain.animated = true; }
    if (p.imageProcessing) { p.imageProcessing.vignetteEnabled = true; p.imageProcessing.vignetteWeight = 1.8; p.imageProcessing.contrast = 1.12; p.imageProcessing.exposure = 1.05; }
    this.pipeline = p;
  },
  setupShadows() {
    const st = window.Settings?.current?.shadows || 'medium';
    if (st === 'off' || st === 'simple' || RT.quality === 'low') return;
    const size = Math.min(st === 'ultra' ? 2048 : st === 'high' ? 1024 : 512, RT.isMobile ? 1024 : 2048);
    const sg = new B.ShadowGenerator(size, this.flash);
    sg.useBlurExponentialShadowMap = true; sg.blurKernel = 16; sg.bias = .003; sg.normalBias = .02;
    for (const d of this.doors.values()) sg.addShadowCaster(d.leaf);
    for (const m of this.movables) for (const mm of m.mesh.getChildMeshes()) sg.addShadowCaster(mm);
    this.shadow = sg;
  },
  spawnPickup(kind, n, x, y, z, scatter, vx, vz) {
    const W = MAT.W; let mesh;
    if (kind === 'coin') mesh = this.cyl('coin', .05, .34, .34, W.gold, x, y, z, null, 12);
    else if (kind === 'heart') mesh = this.sph('heart', .5, W.heart, x, y, z);
    else mesh = this.box('key', .5, .13, .22, W.keyM, x, y, z);
    const p = { id: 'pk' + this.pickups.length + '_' + Math.round(x * 91 + z * 37), kind, n, x, y, z, vx: scatter ? (vx || rnd(-1.6, 1.6)) : 0, vy: scatter ? rnd(1.6, 3.2) : 0, vz: scatter ? (vz || rnd(-1.6, 1.6)) : 0, mesh, rest: !scatter, taken: false, spin: rnd(0, 6) };
    mesh.metadata = { interact: 'pickup', pid: p.id };
    if (kind === 'key' || kind === 'exitkey') { const gl = this.sph('kg', .62, W.flame, 0, 0, 0, mesh); gl.visibility = .2; gl.isPickable = false; if (this.glow) this.glow.addIncludedOnlyMesh(gl); }
    if (this.glow && (kind === 'key' || kind === 'exitkey' || kind === 'heart')) this.glow.addIncludedOnlyMesh(mesh);
    this.pickups.push(p); return p;
  },
  spawnThrowables() {
    const cors = this.rooms.filter(r => r.def.type === 'corridor');
    const rng = mulberry32(RT.seed + 999);
    for (let i = 0; i < 12; i++) {
      const r = spick(rng, cors), x = srndI(rng, r.x0 + 1, r.x1 - 1), z = srndI(rng, r.z0 + 1, r.z1 - 1);
      guard(() => this.furn(spick(rng, ['vase', 'box', 'chair', 'crate']), r.def, x, z, 0, MAT.W, [], {}, rng, r.root), 'throwable');
    }
  },
  spawnShards(x, y, z) { for (let i = 0; i < 5; i++) { const m = this.box('shard', .13, .05, .13, MAT.W.tile, x, y + .4, z); this.shards.push({ mesh: m, x, y: y + .4, z, vx: rnd(-2, 2), vy: rnd(1, 3), vz: rnd(-2, 2), t: 0 }); } },
  scorch(x, z) { const m = this.box('scorch', 1.5, .02, 1.5, MAT.W.dark, x, .03, z); m.isPickable = false; this.scorches.push({ mesh: m, t: 0 }); },
  updateLights(dt) {
    this._lightT -= dt; if (this._lightT > 0) return; this._lightT = .3;
    const p = RT.camPos;
    const near = this.candles.filter(c => d2(c.x, c.z, p.x, p.z) < 26);
    for (const c of this.candles) if (c.pl) c.pl.setEnabled(false);
    near.sort((a, b) => d2(a.x, a.z, p.x, p.z) - d2(b.x, b.z, p.x, p.z));
    let count = 0;
    for (const c of near) { if (c.pl && count < 6) { c.pl.setEnabled(true); count++; } }
    const t = performance.now();
    for (const c of near) {
      const fl = 1 + Math.sin(t * .006 + c.ph) * .13 + Math.sin(t * .017 + c.ph * 2) * .07;
      if (c.pl && c.pl.isEnabled()) c.pl.intensity = c.base * fl;
      if (c.flame) c.flame.scaling.setAll(fl);
      if (c.multi) for (const f of c.multi) f.scaling.setAll(fl);
    }
  },
  updateFlash(dt) {
    const P = RT.player; if (!P) return;
    this._dipNext -= dt;
    if (this._dipNext <= 0) { this._dipNext = rnd(8, 18); this._dipT = .18; }
    let mul = 1;
    if (this._dipT > 0) { this._dipT -= dt; mul = this._dipT > .1 ? .68 : this._dipT > .05 ? 1 : .82; }
    const on = P.flashOn && RT.mode !== 'dead';
    const s = this.sway;
    s.vx += (-s.x * 60 - s.vx * 9 + (P._lookVX || 0) * 1.6 + (P._mvx || 0) * .35) * dt;
    s.vy += (-s.y * 60 - s.vy * 9 + (P._lookVY || 0) * 1.6 + Math.sin(P.bob * 2) * (P._moving ? 1 : 0)) * dt;
    s.x = clamp(s.x + s.vx * dt, -.1, .1); s.y = clamp(s.y + s.vy * dt, -.08, .08);
    if (this.flashModel) {
      this.flashModel.position.set(.34 + s.x, -.32 + s.y + Math.sin(P.bob * 2) * .01 * (P._moving ? 1 : 0), .62);
      this.flashModel.rotation.set(.1 + s.y * .8, -.1 + s.x * .8, s.x * .5);
      this.flashModel.setEnabled(on);
      if (this.flashLens) this.flashLens.visibility = on ? 1 : .15;
    }
    this.flash.intensity = on ? (4.2 + (P.bursting ? P.flashCharge * .18 : 0)) * mul : 0;
    if (this.cone) { this.cone.setEnabled(on); this.cone.material.alpha = .05 * mul; }
    const fwd = RT.cam.getDirection(B.Axis.Z), right = RT.cam.getDirection(B.Axis.X);
    this.flash.position.copyFrom(RT.cam.position);
    this.flash.position.addInPlace(fwd.scale(.4)).addInPlace(right.scale(.22 + s.x));
    this.flash.position.y -= .18 - s.y;
    this.flash.direction = fwd.add(right.scale(s.x * 1.3)).add(new B.Vector3(0, s.y * 1.3, 0)).normalize();
    // decay look velocities
    P._lookVX *= Math.exp(-dt * 10); P._lookVY *= Math.exp(-dt * 10);
  },
  lightning() {
    for (const w of this.windows) w.mat.emissiveColor = new B.Color3(.55, .6, .85);
    this.moon.intensity = .9;
    RT.later(() => { for (const w of this.windows) w.mat.emissiveColor = new B.Color3(.03, .045, .08); this.moon.intensity = .07; }, 170);
    RT.later(() => { this.moon.intensity = .45; RT.later(() => { this.moon.intensity = .07; }, 110); }, 340);
  },
  updateMovables(dt) {
    for (const m of this.movables) {
      if (m.destroyed) continue;
      if (m.held) {
        const P = RT.player;
        m.x = P.x + Math.sin(P.yaw) * 1.3;
        m.z = P.z + Math.cos(P.yaw) * 1.3;
        m.y = P.crouching ? 1.0 : 1.35;
        m.mesh.position.set(m.x, m.y, m.z);
        m.mesh.rotation.set(0, P.yaw, 0);
        continue;
      }
      if (m.flying) {
        m.vy -= 14 * dt;
        m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
        m.mesh.position.set(m.x, m.y, m.z);
        m.mesh.rotation.x += dt * 8; m.mesh.rotation.z += dt * 6;
        // Hit floor
        if (m.y <= m.restY) {
          m.y = m.restY; m.flying = false;
          m.mesh.position.y = m.restY;
          m.vx = 0; m.vy = 0; m.vz = 0;
          AU.play(m.kind === 'vase' ? 'break_1' : 'fall', { pos: { x: m.x, z: m.z }, vol: .7 });
          if (m.kind === 'vase') { this.spawnShards(m.x, m.y, m.z); m.destroyed = true; m.mesh.dispose(); }
          continue;
        }
        // Hit Voland
        const V = RT.voland;
        if (V && V.hp > 0 && d2(m.x, m.z, V.x, V.z) < 1.3 && m.y > 0.5 && m.y < 3) {
          V.hit(Math.round(m.mass * 2.2 + rndI(4, 9)), m);
          m.flying = false; m.vy = 0;
          AU.play(pick(['voland_hit_1', 'voland_hit_2']), { vol: .9 });
          if (RT.isMobile) HAP.bossHit();
          continue;
        }
        // Wall collision
        if (!NAV.canStand(m.x, m.z, 0.15, null)) {
          m.x -= m.vx * dt * 1.5; m.z -= m.vz * dt * 1.5;
          m.vx *= -0.35; m.vz *= -0.35;
        }
      }
    }
  },
  updatePickups(dt) {
    const P = RT.player;
    for (const p of this.pickups) {
      if (p.taken) continue;
      if (!p.rest) {
        p.vy -= 12 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y <= .15) { p.y = .15; p.vy = 0; p.vx *= .5; p.vz *= .5; if (Math.abs(p.vx) < .1 && Math.abs(p.vz) < .1) p.rest = true; }
        p.mesh.position.set(p.x, p.y, p.z);
      }
      // spin coins/keys
      p.spin += dt * 2;
      if (p.kind === 'coin') p.mesh.rotation.y = p.spin;
      else if (p.kind === 'key' || p.kind === 'exitkey') p.mesh.rotation.y = p.spin * .6;
      // auto pickup coins near player
      if (P && !P.dead) {
        const d = d2(p.x, p.z, P.x, P.z);
        if (p.kind === 'coin' && d < 1.6) {
          P.coins += p.n; p.taken = true; p.mesh.dispose();
          AU.coinTick({ x: p.x, z: p.z });
          if (RT.isMobile) HAP.tap();
          continue;
        }
        if ((p.kind === 'heart' || p.kind === 'key' || p.kind === 'exitkey') && d < 2.2) {
          WORLD.takePickup(p);
        }
      }
    }
  },
  takePickup(p) {
    const P = RT.player; if (!P || p.taken) return;
    p.taken = true;
    if (p.kind === 'coin') { P.coins += p.n; AU.play('money', { vol: .7 }); }
    else if (p.kind === 'heart') {
      P.hearts.push(p.n);
      AU.play('heart_appear', { vol: .6 });
      AU.play('heart_jump', { vol: .4 });
      HUD.toast('+ Сердце (' + p.n + ')');
    } else if (p.kind === 'key') {
      P.keys.push('k' + P.keys.length);
      AU.play(pick(['key_take_1', 'key_take_2']), { vol: .8 });
      HUD.toast('Ключ подобран');
    } else if (p.kind === 'exitkey') {
      P.hasExitKey = true;
      AU.play(pick(['key_exit_take_1', 'key_exit_take_2']), { vol: .9 });
      HUD.toast('Ключ от выхода!');
    }
    if (p.mesh) p.mesh.dispose();
  },
  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt; p.z += p.vz * dt; p.t += dt;
      if (p.mesh) p.mesh.position.set(p.x, p.y, p.z);
      const P = RT.player;
      // Hit player
      if (P && !P.dead && d2(p.x, p.z, P.x, P.z) < .9) {
        P.damage(12 * RT.diff.dmg, { x: p.x, z: p.z });
        AU.play('projectile_explode_' + rndI(1, 4), { pos: { x: p.x, z: p.z }, vol: .8 });
        if (p.mesh) p.mesh.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }
      // Hit wall
      if (!NAV.inRoom(p.x, p.z) || !NAV.canStand(p.x, p.z, .1, null) || p.t > p.life) {
        if (p.t < p.life) {
          this.spawnShards(p.x, 1, p.z);
          AU.play('projectile_explode_' + rndI(1, 4), { pos: { x: p.x, z: p.z }, vol: .7 });
          this.scorch(p.x, p.z);
        }
        if (p.mesh) p.mesh.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  },
  updateShards(dt) {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.vy -= 12 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.t += dt;
      s.mesh.position.set(s.x, s.y, s.z);
      if (s.t > 2.5 || s.y < 0.05) { s.mesh.dispose(); this.shards.splice(i, 1); }
    }
  },
  updateContainerAnim(dt) {
    for (const c of this.containers) {
      if (!c.anim) continue;
      c.animT = Math.min(1, c.animT + dt * 2.8);
      const t = easeOut(c.animT);
      if (c.lidType === 'swing') c.lid.rotation.y = -t * 1.7;
      else if (c.lidType === 'lid') c.lid.rotation.x = -t * 1.2;
      else if (c.lidType === 'slide') c.lid.position.z = t * .65;
      else if (c.lidType === 'pop') c.lid.position.y = .75 + t * .5;
      if (c.animT >= 1) c.anim = null;
    }
  }
};

// ================= NAV =================
const NAV = {
  segs: [], solids: [],
  init() { this.segs = []; this.solids = []; },
  dynSegs() {
    const out = [];
    for (const d of WORLD.doors.values()) {
      if (d.state === 'open') continue;
      if (d.horiz) out.push({ x1: d.cx - DW / 2, z1: d.cz - .18, x2: d.cx + DW / 2, z2: d.cz + .18, cx: d.cx, cz: d.cz, horiz: true });
      else out.push({ x1: d.cx - .18, z1: d.cz - DW / 2, x2: d.cx + .18, z2: d.cz + DW / 2, cx: d.cx, cz: d.cz, horiz: false });
    }
    const e = WORLD.exitDoor;
    if (e && e.state !== 'open') out.push({ x1: e.x - EXITW / 2, z1: e.z - .18, x2: e.x + EXITW / 2, z2: e.z + .18, cx: e.x, cz: e.z, horiz: true });
    return out;
  },
  inRoom(x, z) { for (const r of WORLD.rooms) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r; return null; },
  roomAt(x, z) { const r = this.inRoom(x, z); return r ? r.def : null; },
  distSeg(px, pz, s) {
    const x1 = s.horiz ? s.x1 : s.cx, x2 = s.horiz ? s.x2 : s.cx, z1 = s.horiz ? s.cz : s.z1, z2 = s.horiz ? s.cz : s.z2;
    const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
    const t = clamp(((px - x1) * dx + (pz - z1) * dz) / l2, 0, 1);
    return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
  },
  hitSolid(x, z, r) { for (const s of this.solids) if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return true; return false; },
  ext(m) { const c = Math.abs(Math.cos(m.mesh.rotation.y)), s = Math.abs(Math.sin(m.mesh.rotation.y)); return { hw: m.hw * c + m.hd * s, hd: m.hw * s + m.hd * c }; },
  hitMov(x, z, r, ignore) { for (const m of WORLD.movables) { if (m.held || m.flying || m === ignore || m.destroyed) continue; const e = this.ext(m); if (x > m.x - e.hw - r && x < m.x + e.hw + r && z > m.z - e.hd - r && z < m.z + e.hd + r) return m; } return null; },
  canStand(x, z, r, ignore) {
    r = r === undefined ? C.RADIUS : r;
    if (!this.inRoom(x, z)) return false;
    for (const s of this.segs) if (this.distSeg(x, z, s) < r + .1) return false;
    for (const s of this.dynSegs()) if (this.distSeg(x, z, s) < r + .1) return false;
    if (this.hitSolid(x, z, r)) return false;
    if (this.hitMov(x, z, r * .8, ignore)) return false;
    return true;
  },
  cross(ax, az, bx, bz, s) {
    const x1 = s.horiz ? s.x1 : s.cx, x2 = s.horiz ? s.x2 : s.cx, z1 = s.horiz ? s.cz : s.z1, z2 = s.horiz ? s.cz : s.z2;
    const d = (bx - ax) * (z2 - z1) - (bz - az) * (x2 - x1); if (Math.abs(d) < 1e-9) return false;
    const t = ((x1 - ax) * (z2 - z1) - (z1 - az) * (x2 - x1)) / d;
    const u = ((x1 - ax) * (bz - az) - (z1 - az) * (bx - ax)) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  },
  wallsBetween(a, b) {
    let w = 0, d = 0;
    for (const s of this.segs) if (this.cross(a.x, a.z, b.x, b.z, s)) w++;
    for (const s of this.dynSegs()) if (this.cross(a.x, a.z, b.x, b.z, s)) d++;
    return { w: Math.min(w, 4), d: Math.min(d, 3) };
  },
  los(a, b) { const n = this.wallsBetween(a, b); return n.w === 0 && n.d === 0; },
  farthest(from) {
    let best = null, bestD = -1;
    for (const r of WORLD.rooms) {
      if (!r.def.door || r.def.boss) continue;
      const d = d2(from.x, from.z, r.cx, r.cz);
      if (d > bestD) { bestD = d; best = r; }
    }
    return best;
  },
  waypoints(fromX, fromZ, toX, toZ) {
    const ra = this.inRoom(fromX, fromZ), rb = this.inRoom(toX, toZ);
    if (!ra || !rb) return null;
    if (ra === rb) return [{ x: toX, z: toZ }];
    const pass = id => { const d = WORLD.doors.get(id); return d && d.state === 'open'; };
    const path = ADJ.path(ra.def.id, rb.def.id, pass, QUEST.bossAccess());
    if (!path) return null;
    const pts = [];
    for (let i = 1; i < path.length; i++) {
      const rr = WORLD.rooms.find(r => r.def.id === path[i]);
      if (rr) pts.push({ x: rr.cx, z: rr.cz });
    }
    pts.push({ x: toX, z: toZ });
    return pts;
  }
};

// ================= PLAYER =================
const PLAYER = {
  init() {
    RT.player = {
      x: MAP.spawn.x * S, z: MAP.spawn.z * S,
      yaw: MAP.spawn.yaw, pitch: 0,
      bob: 0, bobT: 0,
      flashOn: false, flashCharge: 0, flashCd: 0, bursting: false, burstT: 0,
      stamina: 100, health: 100, maxHealth: 100,
      fear: 0, fearT: 0,
      coins: 0, hearts: [], keys: [], hasExitKey: false,
      crouching: false, sprinting: false, moving: false,
      holding: null,
      invuln: 0, regenT: 0, stepT: 0,
      _moving: false, _mvx: 0, _mvz: 0,
      _lookVX: 0, _lookVY: 0,
      dead: false,
      lastNoiseT: 0,
    };
    RT.player.x = MAP.spawn.x * S;
    RT.player.z = MAP.spawn.z * S;
    RT.camPos = { x: RT.player.x, y: EYE, z: RT.player.z };
  },
  update(dt) {
    const P = RT.player; if (!P || P.dead) return;
    // Movement input
    let dx = 0, dz = 0;
    if (INPUT.keys.w) dz += 1;
    if (INPUT.keys.s) dz -= 1;
    if (INPUT.keys.a) dx -= 1;
    if (INPUT.keys.d) dx += 1;
    const inLen = Math.hypot(dx, dz);
    if (inLen > 0) { dx /= inLen; dz /= inLen; }

    P.sprinting = (INPUT.keys.shift || INPUT.touchSprint) && inLen > 0 && P.stamina > 3 && !P.crouching;
    P.crouching = (INPUT.keys.ctrl || INPUT.touchCrouch) && !P.sprinting;

    let speed = C.WALK;
    if (P.sprinting) speed = C.RUN;
    if (P.crouching) speed = C.CROUCH;
    // Fear slows slightly
    speed *= (1 - clamp(P.fear, 0, 100) * 0.0008);

    const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
    const fwdX = Math.sin(P.yaw), fwdZ = Math.cos(P.yaw);
    const rgtX = Math.cos(P.yaw), rgtZ = -Math.sin(P.yaw);
    let mvx = 0, mvz = 0;
    if (inLen > 0) {
      if (INPUT.keys.w) { mvx += fwdX; mvz += fwdZ; }
      if (INPUT.keys.s) { mvx -= fwdX; mvz -= fwdZ; }
      if (INPUT.keys.a) { mvx -= rgtX; mvz -= rgtZ; }
      if (INPUT.keys.d) { mvx += rgtX; mvz += rgtZ; }
      const mlen = Math.hypot(mvx, mvz) || 1;
      mvx = mvx / mlen * speed;
      mvz = mvz / mlen * speed;
    }

    // Collision
    const nx = P.x + mvx * dt, nz = P.z + mvz * dt;
    if (NAV.canStand(nx, P.z, C.RADIUS, null)) P.x = nx;
    if (NAV.canStand(P.x, nz, C.RADIUS, null)) P.z = nz;

    P._moving = inLen > 0;
    P._mvx = mvx; P._mvz = mvz;
    P.moving = P._moving;

    // Bob + steps
    if (P._moving) {
      P.bobT += dt * (P.sprinting ? 12 : P.crouching ? 4 : 8);
      P.bob = Math.sin(P.bobT) * 0.045 * (P.sprinting ? 1.6 : 1);
      P.stepT -= dt;
      if (P.stepT <= 0) {
        P.stepT = P.sprinting ? 0.28 : P.crouching ? 0.62 : 0.44;
        const room = NAV.inRoom(P.x, P.z);
        let mat = 'wood';
        if (room) {
          const t = room.def.type;
          if (t === 'toilet' || t === 'stone' || t === 'balcony') mat = 'stone';
          else if (t === 'corridor' || t === 'hall') mat = 'carpet';
          else if (room.def.outdoor) mat = 'stone';
        }
        AU.step(mat, { x: P.x, z: P.z }, P.sprinting ? 0.9 : P.crouching ? 0.35 : 0.6);
        RT.noise(P.x, P.z, P.sprinting ? C.HEAR.run : C.HEAR.walk);
        if (RT.isMobile) HAP.tap();
      }
    } else {
      P.bob = lerp(P.bob, 0, dt * 6);
    }

    // Stamina
    if (P.sprinting) P.stamina = Math.max(0, P.stamina - C.STAM.drain * dt);
    else P.stamina = Math.min(100, P.stamina + C.STAM.regen * dt);

    // Flashlight charging
    if (P.bursting) {
      P.flashCharge += dt;
      if (P.flashCharge >= C.FLASH_MAX) PLAYER.fireBurst();
    }
    if (P.flashCd > 0) P.flashCd -= dt;

    // Invuln + regen
    if (P.invuln > 0) P.invuln -= dt;
    if (P.regenT > 0) P.regenT -= dt;
    else if (P.health < P.maxHealth && P.health > 0) P.health = Math.min(P.maxHealth, P.health + dt * 2.5);

    // Fear
    PLAYER.updateFear(dt);

    // Camera
    const eyeH = P.crouching ? EYE_CROUCH : EYE;
    const targetY = eyeH + P.bob;
    RT.camPos.x = P.x; RT.camPos.y = targetY; RT.camPos.z = P.z;
    RT.cam.position.set(P.x, targetY, P.z);
    RT.cam.rotation.x = P.pitch;
    RT.cam.rotation.y = P.yaw;
    RT.cam.rotation.z = 0;
    RT.yaw = P.yaw; RT.pitch = P.pitch;
  },
  updateFear(dt) {
    const P = RT.player, V = RT.voland;
    let fear = 0;
    // Proximity to Voland
    if (V && V.hp > 0) {
      const d = d2(P.x, P.z, V.x, V.z);
      if (d < 14) fear += (1 - d / 14) * 55;
      if (V.state === 'chase' || V.state === 'attack') fear += 30;
      if (d < 5) fear += 25;
    }
    // Darkness
    if (!P.flashOn) {
      let lit = false;
      for (const c of WORLD.candles) if (d2(c.x, c.z, P.x, P.z) < 6) { lit = true; break; }
      if (!lit) fear += 22;
    }
    // Low health
    if (P.health < 40) fear += (40 - P.health) * 0.6;
    // Time pressure
    if (RT.quest && RT.quest.timeLeft < 300) fear += 15;
    P.fear = clamp(lerp(P.fear, clamp(fear, 0, 100), dt * 1.2), 0, 100);
    // Heartbeat
    P.fearT -= dt;
    if (P.fearT <= 0) {
      P.fearT = lerp(C.PULSE.heavy, C.PULSE.calm, 1 - P.fear / 100) / 1000;
      if (P.fear > 15) {
        AU.heart(P.fear > 55, clamp(P.fear / 100, .1, .9));
        if (RT.isMobile && P.fear > 40) HAP.heartbeat(P.fear / 100);
      }
    }
  },
  fireBurst() {
    const P = RT.player;
    if (P.flashCharge < 2 || P.flashCd > 0) { P.bursting = false; P.flashCharge = 0; AU.chargeStop(); return; }
    const power = P.flashCharge / C.FLASH_MAX;
    AU.flashBurst(power);
    AU.chargeStop();
    P.flashCd = C.FLASH_CD;
    P.flashCharge = 0;
    P.bursting = false;
    // Blind Voland
    const V = RT.voland;
    if (V && V.hp > 0) {
      const d = d2(P.x, P.z, V.x, V.z);
      if (d < 14 && NAV.los({ x: P.x, z: P.z }, { x: V.x, z: V.z })) {
        V.blind = rnd(C.BLIND[0], C.BLIND[1]);
        V.stun = Math.max(V.stun, .6);
        HUD.toast('Ослеплён!');
      }
    }
  },
  damage(amount, fromPos) {
    const P = RT.player;
    if (!P || P.dead || P.invuln > 0) return;
    amount *= RT.diff.dmg;
    P.health -= amount;
    P.invuln = C.INVULN;
    P.regenT = C.REGEN_DELAY;
    P.fear = clamp(P.fear + 35, 0, 100);
    AU.play('damage', { vol: .85 });
    if (RT.isMobile) HAP.damage(clamp(amount / 25, .3, 1));
    RT.shake = Math.max(RT.shake, .35);
    if (P.health <= 0) { P.health = 0; GAME.die(); }
  },
  heal(amount) {
    const P = RT.player; if (!P) return;
    P.health = Math.min(P.maxHealth, P.health + amount);
    AU.play('heal', { vol: .7 });
    HUD.toast('+' + amount + ' HP');
  },
  useHeart() {
    const P = RT.player;
    if (!P.hearts.length) { HUD.toast('Нет сердец'); return; }
    const n = P.hearts.pop();
    PLAYER.heal(n);
  }
};

// ================= VOLAND =================
const VOLAND = {
  init() {
    const P = RT.player;
    const far = NAV.farthest({ x: P.x, z: P.z });
    const sx = far ? far.cx : MAP.spawn.x * S;
    const sz = far ? far.cz : MAP.spawn.z * S;
    RT.voland = {
      x: sx, z: sz, y: 0,
      state: 'idle', stateT: 0,
      hp: C.BOSS.hp, maxHp: C.BOSS.hp,
      fireCd: rnd(1, 3), moveCd: 0,
      targetX: sx, targetZ: sz,
      path: null, pathI: 0,
      lastHeard: null, heardT: 0,
      blind: 0, stun: 0,
      speed: 3.2 * RT.diff.spd,
      mesh: null, eyeL: null, eyeR: null,
      defeatT: 0, talkT: 0,
      playerSeen: false,
      _stepT: 0,
    };
    VOLAND.buildMesh();
  },
  buildMesh() {
    const W = MAT.W, V = RT.voland;
    const g = new B.TransformNode('voland', RT.scene);
    const body = WORLD.cyl('vBody', 2.4, .55, .95, W.dark, 0, 1.2, 0, g);
    const head = WORLD.sph('vHead', .68, W.dark, 0, 2.65, 0, g);
    const eyeL = WORLD.sph('vEyeL', .14, W.eye, -.15, 2.72, .28, g);
    const eyeR = WORLD.sph('vEyeR', .14, W.eye, .15, 2.72, .28, g);
    WORLD.cyl('vArmL', 1.7, .16, .22, W.dark, -.5, 1.9, 0, g);
    WORLD.cyl('vArmR', 1.7, .16, .22, W.dark, .5, 1.9, 0, g);
    WORLD.cyl('vCloak', 2.1, .45, 1.15, W.dark, 0, 1, 0, g);
    // Hat
    WORLD.cyl('vHatB', .06, 1.1, 1.1, W.dark, 0, 3.15, 0, g);
    WORLD.cyl('vHatT', .85, .55, .6, W.dark, 0, 3.55, 0, g);
    g.position.set(V.x, 0, V.z);
    g.metadata = { interact: 'voland' };
    V.mesh = g; V.eyeL = eyeL; V.eyeR = eyeR;
    if (WORLD.glow) { WORLD.glow.addIncludedOnlyMesh(eyeL); WORLD.glow.addIncludedOnlyMesh(eyeR); }
  },
  hear(x, z, radius) {
    const V = RT.voland; if (!V || V.hp <= 0) return;
    radius *= RT.diff.hear;
    const d = d2(V.x, V.z, x, z);
    if (d > radius) return;
    if (d > radius * .5 && !NAV.los({ x: V.x, z: V.z }, { x, z })) return;
    V.lastHeard = { x, z };
    V.heardT = 6;
    if (V.state === 'idle' || V.state === 'patrol') {
      V.state = 'search';
      V.stateT = 0;
      V.targetX = x; V.targetZ = z;
      V.path = NAV.waypoints(V.x, V.z, x, z);
      V.pathI = 0;
    }
  },
  update(dt) {
    const V = RT.voland; if (!V) return;
    const P = RT.player;
    if (V.blind > 0) V.blind -= dt;
    if (V.stun > 0) V.stun -= dt;
    if (V.fireCd > 0) V.fireCd -= dt;
    if (V.heardT > 0) V.heardT -= dt;
    V.stateT += dt;

    // Death animation
    if (V.hp <= 0) {
      V.defeatT += dt;
      if (V.defeatT < 4) {
        V.mesh.position.y = -V.defeatT * 0.8;
        V.mesh.rotation.x = V.defeatT * .6;
        if (V.eyeL) V.eyeL.scaling.setAll(Math.max(0, 1 - V.defeatT * .5));
        if (V.eyeR) V.eyeR.scaling.setAll(Math.max(0, 1 - V.defeatT * .5));
      }
      return;
    }

    // Position mesh
    V.mesh.position.x = V.x;
    V.mesh.position.z = V.z;

    // Blind/stun: flail
    if (V.blind > 0 || V.stun > 0) {
      V.mesh.rotation.z = Math.sin(RT.time * 20) * .12;
      return;
    }
    V.mesh.rotation.z = 0;

    const dToP = d2(V.x, V.z, P.x, P.z);
    const seeP = dToP < C.BOSS.seeRange && NAV.los({ x: V.x, z: V.z }, { x: P.x, z: P.z });
    V.playerSeen = seeP;

    // Face player when alerted
    if (V.state === 'chase' || V.state === 'attack' || seeP) {
      const ang = Math.atan2(P.x - V.x, P.z - V.z);
      V.mesh.rotation.y = lerp(V.mesh.rotation.y, ang, dt * 5);
    }

    // State transitions
    if (seeP && (V.state === 'idle' || V.state === 'patrol' || V.state === 'search')) {
      V.state = 'chase';
      V.stateT = 0;
      V.path = null;
      AU.play('scary_1', { pos: { x: V.x, z: V.z }, vol: .9 });
      if (RT.isMobile) HAP.scare(2);
      // Boss music
      VOLAND.updateMusic();
    }

    switch (V.state) {
      case 'idle':
        if (V.stateT > 4) { V.state = 'patrol'; V.stateT = 0; VOLAND.pickPatrol(); }
        break;
      case 'patrol':
        if (VOLAND.followPath(dt)) {
          V.state = 'idle'; V.stateT = 0;
          V.path = null;
        }
        break;
      case 'search':
        VOLAND.followPath(dt);
        if (d2(V.x, V.z, V.targetX, V.targetZ) < 1.8 || V.stateT > 14) {
          V.state = 'idle'; V.stateT = 0; V.path = null;
        }
        break;
      case 'chase':
        if (!seeP && dToP > 16 && V.heardT <= 0) {
          V.state = 'search'; V.stateT = 0;
          V.targetX = P.x; V.targetZ = P.z;
          V.path = NAV.waypoints(V.x, V.z, P.x, P.z);
          V.pathI = 0;
        } else {
          VOLAND.moveToward(P.x, P.z, dt);
          if (dToP < 4.2 && V.fireCd <= 0) {
            VOLAND.melee();
          } else if (dToP > 4.2 && dToP < C.BOSS.seeRange && V.fireCd <= 0) {
            VOLAND.fireProjectile();
          }
        }
        break;
    }

    // Footstep sounds for Voland
    V._stepT -= dt;
    if (V._stepT <= 0 && V.state !== 'idle') {
      V._stepT = 0.5;
      AU.step('stone', { x: V.x, z: V.z }, 0.5);
    }
  },
  pickPatrol() {
    const V = RT.voland;
    const rooms = WORLD.rooms.filter(r => r.def.door && !r.def.boss);
    const target = pick(rooms);
    V.targetX = target.cx; V.targetZ = target.cz;
    V.path = NAV.waypoints(V.x, V.z, V.targetX, V.targetZ);
    V.pathI = 0;
  },
  followPath(dt) {
    const V = RT.voland;
    if (!V.path || V.pathI >= V.path.length) return true;
    const wp = V.path[V.pathI];
    VOLAND.moveToward(wp.x, wp.z, dt);
    if (d2(V.x, V.z, wp.x, wp.z) < 1.2) {
      V.pathI++;
      if (V.pathI >= V.path.length) return true;
    }
    return false;
  },
  moveToward(tx, tz, dt) {
    const V = RT.voland;
    const dx = tx - V.x, dz = tz - V.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) return;
    const nx = dx / d, nz = dz / d;
    const spd = V.speed;
    const nX = V.x + nx * spd * dt, nZ = V.z + nz * spd * dt;
    if (NAV.canStand(nX, V.z, 0.42, null)) V.x = nX;
    if (NAV.canStand(V.x, nZ, 0.42, null)) V.z = nZ;
  },
  melee() {
    const V = RT.voland, P = RT.player;
    V.fireCd = rnd(C.BOSS.fireCd[0], C.BOSS.fireCd[1]) * (RT.diff.fire / 18);
    AU.play('scary_1', { pos: { x: V.x, z: V.z }, vol: 1.0 });
    P.damage(26, { x: V.x, z: V.z });
    if (RT.isMobile) HAP.damage(0.9);
  },
  fireProjectile() {
    const V = RT.voland, P = RT.player;
    V.fireCd = rnd(C.BOSS.fireCd[0], C.BOSS.fireCd[1]) * (RT.diff.fire / 18);
    const dx = P.x - V.x, dz = P.z - V.z;
    const d = Math.hypot(dx, dz) || 1;
    const spd = 13;
    const proj = {
      x: V.x, y: 1.9, z: V.z,
      vx: dx / d * spd, vz: dz / d * spd,
      t: 0, life: 3.5,
      mesh: WORLD.sph('proj', .42, MAT.W.heart, V.x, 1.9, V.z),
    };
    WORLD.projectiles.push(proj);
    AU.play('projectile_fly_' + rndI(1, 3), { pos: { x: V.x, z: V.z }, vol: .7 });
  },
  hit(damage, from) {
    const V = RT.voland; if (!V || V.hp <= 0) return;
    V.hp = Math.max(0, V.hp - damage);
    V.stun = 0.5;
    if (V.state === 'idle' || V.state === 'patrol') { V.state = 'chase'; V.stateT = 0; }
    VOLAND.updateMusic();
    if (V.hp <= 0) {
      V.state = 'dead'; V.defeatT = 0;
      AU.stopMusic(0.4);
      AU.play('boss_defeated', { vol: .9 });
      if (RT.isMobile) HAP.win();
      QUEST.onBossDefeated();
    }
  },
  updateMusic() {
    const V = RT.voland; if (!V) return;
    if (V.hp > 70) AU.music('boss_phase_1', .7, .5);
    else if (V.hp > 40) AU.music('boss_phase_2', .8, .5);
    else AU.music('boss_phase_3', .9, .5);
  }
};

// ================= QUEST =================
const QUEST = {
  init() {
    RT.quest = {
      doorsOpened: 0, keysFound: 0,
      bossDefeated: false, exitKeySpawned: false,
      timeLeft: C.START_TIMER,
      scaryT: rnd(C.SCARY[0], C.SCARY[1]),
      thunderT: rnd(C.THUNDER[0], C.THUNDER[1]),
      scareCd: rnd(C.SCARE_CD[0], C.SCARE_CD[1]),
      winT: 0,
    };
  },
  bossAccess() { return RT.quest && RT.quest.doorsOpened >= 15; },
  openDoor(d) {
    const Q = RT.quest;
    if (d.role === 'key') {
      d.state = 'open'; d.target = 1.85;
      Q.doorsOpened++;
      AU.play('door_unlock_' + rndI(1, 3), { pos: { x: d.cx, z: d.cz }, vol: .8 });
      AU.play('door_open_1', { pos: { x: d.cx, z: d.cz }, vol: .7 });
      if (Q.doorsOpened >= 15) {
        HUD.toast('Все 15 дверей открыты. Мастерская доступна.');
        AU.play('puzzle_solved', { vol: .7 });
        if (RT.voland && RT.voland.hp > 0) {
          AU.play('boss_talk', { vol: .7 });
          HUD.dialogue(DIALOGUE[0]);
          RT.later(() => HUD.dialogue(DIALOGUE[1]), 3200);
          RT.later(() => HUD.dialogue(DIALOGUE[2]), 6400);
        }
      }
    } else if (d.role === 'hard') {
      const P = RT.player;
      if (P.hasExitKey) {
        d.state = 'open'; d.target = 1.85;
        AU.play('door_unlock_' + rndI(1, 3), { pos: { x: d.cx, z: d.cz }, vol: .8 });
        AU.play('door_open_1', { pos: { x: d.cx, z: d.cz }, vol: .7 });
      } else {
        AU.play('door_locked_' + rndI(1, 4), { pos: { x: d.cx, z: d.cz }, vol: .7 });
        d.rattle = .5;
        HUD.toast('Заперто намертво. Нужен ключ от выхода.');
      }
    } else if (d.role === 'boss') {
      if (QUEST.bossAccess()) {
        d.state = 'open'; d.target = 1.85;
        AU.play('door_unlock_' + rndI(1, 3), { pos: { x: d.cx, z: d.cz }, vol: .8 });
        AU.play('door_open_1', { pos: { x: d.cx, z: d.cz }, vol: .7 });
        HUD.toast('Мастерская открыта');
      } else {
        AU.play('door_locked_' + rndI(1, 4), { pos: { x: d.cx, z: d.cz }, vol: .7 });
        d.rattle = .5;
        HUD.toast('Заперто. Нужно открыть 15 дверей.');
      }
    }
    RT.noise(d.cx, d.cz, C.HEAR.door);
    if (RT.isMobile) HAP.door();
  },
  onBossDefeated() {
    const Q = RT.quest;
    Q.bossDefeated = true;
    HUD.toast('Воланд повержен!');
    AU.play('boss_defeated', { vol: .9 });
    // Spawn exit key in foyer
    if (!Q.exitKeySpawned) {
      Q.exitKeySpawned = true;
      RT.later(() => {
        const foyer = WORLD.containers.filter(c => c.room === 'foyer' && !c.spawned && !c.opened);
        if (foyer.length) {
          const c = pick(foyer);
          c.roll = { kind: 'exitkey' };
          c.opened = false; c.spawned = false;
        } else {
          const r = MAP.room('foyer');
          const cx = (r.x + r.w / 2) * S, cz = (r.z + r.d / 2) * S;
          WORLD.spawnPickup('exitkey', 1, cx, 1, cz, false);
        }
        AU.play('key_appear', { vol: .8 });
        HUD.toast('Ключ от выхода появился в фойе');
      }, 3000);
    }
    // Stop chase music
    AU.stopMusic(1.0);
    RT.later(() => AU.music('danger', .3, 1.5), 1500);
  },
  update(dt) {
    const Q = RT.quest; if (!Q) return;
    Q.timeLeft = Math.max(0, Q.timeLeft - dt);

    // Random scares
    Q.scaryT -= dt;
    if (Q.scaryT <= 0) {
      Q.scaryT = rnd(C.SCARY[0], C.SCARY[1]);
      const P = RT.player;
      if (P && !P.dead) {
        const nearRoom = NAV.inRoom(P.x, P.z);
        const pos = nearRoom ? { x: nearRoom.cx + rnd(-3, 3), z: nearRoom.cz + rnd(-3, 3) } : null;
        AU.scary(pos, rnd(.5, .9));
        P.fear = clamp(P.fear + rnd(6, 14), 0, 100);
        if (RT.isMobile) HAP.scare(1);
        RT.shake = Math.max(RT.shake, .08);
      }
    }
    // Thunder
    Q.thunderT -= dt;
    if (Q.thunderT <= 0) {
      Q.thunderT = rnd(C.THUNDER[0], C.THUNDER[1]);
      AU.thunder();
      WORLD.lightning();
      if (RT.isMobile) HAP.thunder();
      if (RT.player) RT.player.fear = clamp(RT.player.fear + 8, 0, 100);
    }
    // Autosave
    Q._saveT = (Q._saveT || 0) - dt;
    if (Q._saveT <= 0) { Q._saveT = C.AUTOSAVE; GAME.save(); }
    // Win check
    const e = WORLD.exitDoor;
    if (e && e.state === 'open') {
      const P = RT.player;
      if (P && d2(P.x, P.z, e.x, e.z) < 3) GAME.win();
    }
  },
  interactExit(e) {
    const P = RT.player;
    if (e.state === 'open') return;
    if (e.state === 'chained') {
      if (QUEST.bossDefeated) {
        e.state = 'locked';
        AU.play('lock_open', { pos: { x: e.x, z: e.z }, vol: .8 });
        HUD.toast('Цепи сняты. Нужен ключ от выхода.');
      } else {
        AU.play('door_locked_' + rndI(1, 4), { pos: { x: e.x, z: e.z }, vol: .7 });
        HUD.toast('Цепи. Сначала разберись с Воландом.');
      }
      return;
    }
    if (e.state === 'locked') {
      if (P.hasExitKey) {
        e.state = 'open'; e.angle = 0; e.target = 1.9;
        AU.play('keys_take', { vol: .8 });
        AU.play('door_unlock_' + rndI(1, 3), { pos: { x: e.x, z: e.z }, vol: .9 });
        AU.play('door_open_1', { pos: { x: e.x, z: e.z }, vol: .9 });
        e.light.intensity = 1.2;
        HUD.toast('Выход открыт! Беги!');
        for (const c of e.chains) c.visibility = 0;
        e.lock.visibility = 0;
      } else {
        AU.play('door_locked_' + rndI(1, 4), { pos: { x: e.x, z: e.z }, vol: .7 });
        HUD.toast('Нужен ключ от выхода');
      }
    }
  }
};

// ================= HUD =================
const HUD = {
  root: null, el: {},
  init() {
    const d = document.createElement('div');
    d.id = 'wm_hud';
    d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:50;font-family:monospace;color:#ddd;text-shadow:0 0 6px #000;';
    d.innerHTML = `
      <div id="wm_health" style="position:absolute;left:18px;bottom:26px;width:180px;">
        <div style="font-size:11px;color:#a88;margin-bottom:2px;">ЗДОРОВЬЕ</div>
        <div style="height:8px;background:#221;border:1px solid #553;"><div id="wm_healthbar" style="height:100%;background:#c33;width:100%;transition:width .2s;"></div></div>
        <div style="font-size:11px;color:#88a;margin-top:6px;margin-bottom:2px;">ВЫНОСЛИВОСТЬ</div>
        <div style="height:5px;background:#221;border:1px solid #335;"><div id="wm_stambr" style="height:100%;background:#48a;width:100%;transition:width .1s;"></div></div>
        <div style="font-size:11px;color:#aa8;margin-top:6px;margin-bottom:2px;">СТРАХ</div>
        <div style="height:5px;background:#221;border:1px solid #553;"><div id="wm_fearbar" style="height:100%;background:#a44;width:0%;transition:width .3s;"></div></div>
      </div>
      <div id="wm_top" style="position:absolute;top:14px;left:50%;transform:translateX(-50%);text-align:center;">
        <div id="wm_timer" style="font-size:22px;letter-spacing:2px;color:#ccb;">60:00</div>
        <div id="wm_doors" style="font-size:12px;color:#aaa;margin-top:2px;"></div>
      </div>
      <div id="wm_inv" style="position:absolute;right:18px;bottom:26px;text-align:right;font-size:13px;line-height:1.6;">
        <div id="wm_coins">🪙 0</div>
        <div id="wm_hearts">❤ 0</div>
        <div id="wm_keys">🔑 0</div>
        <div id="wm_exitkey" style="color:#fc6;display:none;">🗝 ВЫХОД</div>
      </div>
      <div id="wm_prompt" style="position:absolute;left:50%;top:58%;transform:translateX(-50%);font-size:14px;color:#eee;opacity:0;transition:opacity .15s;"></div>
      <div id="wm_toast" style="position:absolute;left:50%;bottom:110px;transform:translateX(-50%);font-size:14px;color:#ffd;opacity:0;transition:opacity .3s;text-align:center;"></div>
      <div id="wm_dialog" style="position:absolute;left:50%;bottom:140px;transform:translateX(-50%);max-width:70%;text-align:center;font-size:15px;color:#ffb;opacity:0;transition:opacity .4s;"></div>
      <div id="wm_cross" style="position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:rgba(255,255,255,.35);"></div>
    `;
    document.body.appendChild(d);
    this.root = d;
    for (const id of ['wm_healthbar','wm_stambr','wm_fearbar','wm_timer','wm_doors','wm_coins','wm_hearts','wm_keys','wm_exitkey','wm_prompt','wm_toast','wm_dialog','wm_cross']) this.el[id] = d.querySelector('#' + id);
    // Apply fear vignette as CSS filter on canvas
    this._toastT = 0; this._dialogT = 0;
  },
  update(dt) {
    const P = RT.player, Q = RT.quest; if (!P || !Q) return;
    if (this.el.wm_healthbar) this.el.wm_healthbar.style.width = clamp(P.health, 0, 100) + '%';
    if (this.el.wm_stambr) this.el.wm_stambr.style.width = clamp(P.stamina, 0, 100) + '%';
    if (this.el.wm_fearbar) this.el.wm_fearbar.style.width = clamp(P.fear, 0, 100) + '%';
    if (this.el.wm_timer) this.el.wm_timer.textContent = fmtTime(Q.timeLeft);
    if (this.el.wm_doors) this.el.wm_doors.textContent = 'Двери: ' + Q.doorsOpened + ' / 15';
    if (this.el.wm_coins) this.el.wm_coins.textContent = '🪙 ' + P.coins;
    if (this.el.wm_hearts) this.el.wm_hearts.textContent = '❤ ' + P.hearts.length;
    if (this.el.wm_keys) this.el.wm_keys.textContent = '🔑 ' + P.keys.length;
    if (this.el.wm_exitkey) this.el.wm_exitkey.style.display = P.hasExitKey ? 'block' : 'none';
    // Prompt
    const it = INPUT.currentInteract;
    if (it) {
      let txt = '';
      if (it.type === 'door') {
        const d = it.d;
        if (d.role === 'key') txt = '[E] Открыть дверь (нужен ключ)';
        else if (d.role === 'hard') txt = P.hasExitKey ? '[E] Открыть дверь' : '[E] Заперто';
        else if (d.role === 'boss') txt = QUEST.bossAccess() ? '[E] Войти в мастерскую' : '[E] Заперто (нужно 15 дверей)';
      } else if (it.type === 'container') txt = '[E] ' + it.c.label;
      else if (it.type === 'pickup') txt = '[E] Подобрать';
      else if (it.type === 'exit') txt = P.hasExitKey ? '[E] Открыть выход' : '[E] Выход';
      else if (it.type === 'movable') txt = P.holding ? '[E] Бросить' : '[E] Взять';
      else if (it.type === 'gramophone') txt = '[E] Завести граммофон';
      else if (it.type === 'radio') txt = '[E] Включить радио';
      if (this.el.wm_prompt) { this.el.wm_prompt.textContent = txt; this.el.wm_prompt.style.opacity = txt ? 1 : 0; }
    } else {
      if (this.el.wm_prompt) this.el.wm_prompt.style.opacity = 0;
    }
    // Toast decay
    if (this._toastT > 0) {
      this._toastT -= dt;
      if (this._toastT <= 0 && this.el.wm_toast) this.el.wm_toast.style.opacity = 0;
    }
    if (this._dialogT > 0) {
      this._dialogT -= dt;
      if (this._dialogT <= 0 && this.el.wm_dialog) this.el.wm_dialog.style.opacity = 0;
    }
    // Fear vignette
    if (RT.canvas) {
      const fear = P.fear / 100;
      RT.canvas.style.filter = fear > .3 ? `contrast(${1 + fear * .15}) brightness(${1 - fear * .1})` : '';
    }
  },
  toast(msg) {
    if (!this.el.wm_toast) return;
    this.el.wm_toast.textContent = msg;
    this.el.wm_toast.style.opacity = 1;
    this._toastT = 3.2;
  },
  dialogue(d) {
    if (!this.el.wm_dialog) return;
    this.el.wm_dialog.innerHTML = `<b style="color:#f88;">${d.who}:</b> ${d.text}`;
    this.el.wm_dialog.style.opacity = 1;
    this._dialogT = 5.5;
    AU.blip();
  },
  showGbh() { /* реализовано как сообщение */ }
};

// ================= INPUT =================
const INPUT = {
  keys: {}, touchSprint: false, touchCrouch: false, touchFwd: 0, touchSide: 0,
  currentInteract: null,
  init() {
    const canvas = RT.canvas;
    // Keyboard
    const kd = e => {
      const k = e.key.toLowerCase();
      if (['w','a','s','d','shift','control','e','f','r',' ','tab','escape'].includes(k) || e.code === 'Space') e.preventDefault();
      this.keys[k] = true;
      if (k === 'f') {
        const P = RT.player;
        if (P && !P.dead) {
          if (P.bursting) {
            // Release charge
            PLAYER.fireBurst();
          } else {
            P.flashOn = !P.flashOn;
            AU.play(P.flashOn ? 'flashlight_on' : 'flashlight_off', { vol: .5 });
            if (P.flashOn) { P.bursting = true; P.flashCharge = 0; AU.chargeStart(); }
          }
        }
      }
      if (k === 'e' && RT.mode === 'play') this.doInteract();
      if (k === 'r') { const P = RT.player; if (P) PLAYER.useHeart(); }
      if (k === 'escape') GAME.togglePause();
      if (k === 'tab') { e.preventDefault(); /* GBH — упрощённо */ AU.play('gameboy_message', { vol: .5 }); }
    };
    const ku = e => {
      const k = e.key.toLowerCase();
      this.keys[k] = false;
      if (k === 'f') {
        const P = RT.player;
        if (P && P.bursting) PLAYER.fireBurst();
      }
    };
    document.addEventListener('keydown', kd);
    document.addEventListener('keyup', ku);
    // Mouse look
    document.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== canvas) return;
      const P = RT.player; if (!P || RT.paused) return;
      P.yaw += e.movementX * 0.002;
      P.pitch = clamp(P.pitch - e.movementY * 0.002, -1.4, 1.4);
      P._lookVX = clamp(e.movementX * 0.35, -12, 12);
      P._lookVY = clamp(e.movementY * 0.35, -12, 12);
    });
    // Pointer lock
    canvas.addEventListener('click', () => {
      if (RT.mode === 'play' && !RT.paused && document.pointerLockElement !== canvas) {
        canvas.requestPointerLock();
      }
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== canvas && RT.mode === 'play' && !RT.paused) {
        GAME.togglePause();
      }
    });
    // Mobile
    RT.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || 'ontouchstart' in window;
    if (RT.isMobile) this.initMobile();
  },
  initMobile() {
    // Simple touch look + buttons
    const c = RT.canvas;
    let lookId = null, lookX = 0, lookY = 0;
    c.addEventListener('touchstart', e => {
      if (RT.mode !== 'play') return;
      for (const t of e.changedTouches) {
        if (t.clientX < window.innerWidth / 2) {
          // movement joystick — простое управление
          lookId = t.identifier; lookX = t.clientX; lookY = t.clientY;
        } else {
          // look — правый палец
          this._touchLookId = t.identifier;
          this._touchLX = t.clientX; this._touchLY = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    c.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._touchLookId) {
          const P = RT.player; if (!P) continue;
          const dx = t.clientX - this._touchLX, dy = t.clientY - this._touchLY;
          this._touchLX = t.clientX; this._touchLY = t.clientY;
          P.yaw += dx * 0.004;
          P.pitch = clamp(P.pitch - dy * 0.004, -1.4, 1.4);
        }
      }
      e.preventDefault();
    }, { passive: false });
    c.addEventListener('touchend', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._touchLookId) this._touchLookId = null;
      }
      e.preventDefault();
    }, { passive: false });
    // Buttons
    const addBtn = (label, cb, x, y) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = `position:fixed;width:64px;height:64px;border-radius:50%;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);color:#fff;font-size:18px;z-index:60;left:${x}px;bottom:${y}px;`;
      b.addEventListener('touchstart', e => { e.preventDefault(); cb(true); }, { passive: false });
      b.addEventListener('touchend', e => { e.preventDefault(); cb(false); }, { passive: false });
      document.body.appendChild(b);
      return b;
    };
    addBtn('E', () => this.doInteract(), window.innerWidth - 84, 100);
    addBtn('⚡', () => { const P = RT.player; if (P) { if (P.bursting) PLAYER.fireBurst(); else { P.flashOn = !P.flashOn; P.bursting = P.flashOn; P.flashCharge = 0; if (P.flashOn) AU.chargeStart(); } } }, window.innerWidth - 84, 180);
  },
  findInteract() {
    const P = RT.player; if (!P) return null;
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    let best = null, bestScore = 0.65;
    const consider = (type, x, z, obj, scoreMul) => {
      const dx = x - P.x, dz = z - P.z;
      const dist = Math.hypot(dx, dz);
      if (dist > C.INTERACT) return;
      const dot = (dx * fx + dz * fz) / (dist || 1);
      if (dot < 0.45) return;
      const score = dot / (dist + 0.8) * (scoreMul || 1);
      if (score > bestScore) { bestScore = score; best = { type, obj, dist, x, z }; }
    };
    // Doors
    for (const d of WORLD.doors.values()) {
      if (d.state === 'open') continue;
      consider('door', d.cx, d.cz, d);
    }
    // Exit
    const e = WORLD.exitDoor;
    if (e && e.state !== 'open') consider('exit', e.x, e.z, e);
    // Containers
    for (const c of WORLD.containers) {
      if (c.opened) continue;
      consider('container', c.x, c.z, c);
    }
    // Pickups
    for (const p of WORLD.pickups) {
      if (p.taken) continue;
      if (p.kind === 'coin') continue;
      consider('pickup', p.x, p.z, p);
    }
    // Movables (throwables)
    for (const m of WORLD.movables) {
      if (!m.throwable || m.held || m.flying || m.destroyed) continue;
      consider('movable', m.x, m.z, m);
    }
    // Special (painting, gramophone, radio)
    if (WORLD.painting) consider('painting', WORLD.painting.x, WORLD.painting.z, WORLD.painting);
    return best;
  },
  doInteract() {
    const P = RT.player; if (!P || P.dead) return;
    const it = this.findInteract();
    if (!it) {
      // Drop held
      if (P.holding) {
        const m = P.holding;
        m.held = false; P.holding = null;
        m.flying = true;
        m.vx = Math.sin(P.yaw) * RT.diff.throw;
        m.vz = Math.cos(P.yaw) * RT.diff.throw;
        m.vy = 2;
        m.y = 1.35;
        AU.play('throw', { vol: .7 });
        AU.play('item_fly', { vol: .5 });
        RT.noise(P.x, P.z, C.HEAR.throw);
      }
      return;
    }
    if (it.type === 'door') QUEST.openDoor(it.obj);
    else if (it.type === 'exit') QUEST.interactExit(it.obj);
    else if (it.type === 'container') WORLD.openContainer(it.obj);
    else if (it.type === 'pickup') WORLD.takePickup(it.obj);
    else if (it.type === 'movable') {
      if (P.holding) {
        // Drop
        const m = P.holding;
        m.held = false; P.holding = null;
        m.flying = true;
        m.vx = Math.sin(P.yaw) * RT.diff.throw;
        m.vz = Math.cos(P.yaw) * RT.diff.throw;
        m.vy = 2;
        m.y = 1.35;
        AU.play('throw', { vol: .7 });
        RT.noise(P.x, P.z, C.HEAR.throw);
      } else {
        // Pick up
        const m = it.obj;
        m.held = true; P.holding = m;
        AU.play('item_fly', { vol: .5 });
      }
    } else if (it.type === 'gramophone') {
      AU.play('gramophone', { pos: { x: it.x, z: it.z }, vol: .7 });
    } else if (it.type === 'radio') {
      AU.play('radio_' + rndI(1, 3), { pos: { x: it.x, z: it.z }, vol: .7 });
    }
    if (RT.isMobile) HAP.action();
  }
};

// WORLD.openContainer — добавляем метод
WORLD.openContainer = function(c) {
  if (c.opened) return;
  c.opened = true;
  c.anim = true; c.animT = 0;
  const soundKind = c.kind === 'chest' ? 'door_open_1' : c.kind === 'wardrobe' ? 'door_open_1' : c.kind === 'drawer' ? 'door_close_1' : c.kind === 'vase' ? 'break_1' : 'fall';
  AU.play(soundKind, { pos: { x: c.x, z: c.z }, vol: .7 });
  RT.noise(c.x, c.z, C.HEAR.loot);
  if (RT.isMobile) HAP.tap();
  const roll = c.roll;
  const scx = c.x, scz = c.z, sy = c.y + 0.9;
  if (roll.kind === 'coin') {
    for (let i = 0; i < Math.min(5, Math.ceil(roll.n / 20)); i++) {
      WORLD.spawnPickup('coin', Math.max(1, Math.floor(roll.n / 5)), scx, sy, scz, true);
    }
    AU.play('money', { pos: { x: scx, z: scz }, vol: .5 });
  } else if (roll.kind === 'heart') {
    WORLD.spawnPickup('heart', roll.n, scx, sy, scz, true);
    AU.play('heart_appear', { pos: { x: scx, z: scz }, vol: .6 });
  } else if (roll.kind === 'key') {
    WORLD.spawnPickup('key', 1, scx, sy, scz, true);
    AU.play('key_appear', { pos: { x: scx, z: scz }, vol: .6 });
  } else if (roll.kind === 'exitkey') {
    WORLD.spawnPickup('exitkey', 1, scx, sy, scz, true);
    AU.play('key_appear', { pos: { x: scx, z: scz }, vol: .8 });
  } else {
    HUD.toast('Пусто...');
  }
};

// ================= GAME =================
const GAME = {
  start(diffId, scen) {
    RT.diffId = diffId || 'normal';
    RT.diff = DIFF[RT.diffId] || DIFF.normal;
    RT.seed = scen.seed;
    RT.scen = scen;
    RT.mode = 'play';
    RT.paused = false;
    RT.over = false;
    RT.running = true;
    RT.time = 0;
    RT.timeScale = 1; RT.targetScale = 1;
    RT.stats = { time: 0, coins: 0, hearts: 0, scared: 0, doors: 0 };
    NAV.init();
    // Собираем стены/мебель (NAV.segs/solids уже заполнены при build)
    PLAYER.init();
    VOLAND.init();
    QUEST.init();
    HUD.init();
    INPUT.init();
    AU.music('start_theme', .7, 1.2);
    RT.later(() => { if (RT.mode === 'play') AU.music('danger', .22, 1.5); }, 4000);
    HUD.toast('Найди 15 ключей и открой все двери');
    GAME.loop();
  },
  die() {
    if (RT.over) return;
    RT.over = true;
    RT.mode = 'dead';
    RT.player.dead = true;
    AU.stopMusic(.4);
    AU.play('lose_theme', { vol: .8 });
    AU.play('scare_' + rndI(2, 11), { vol: .9 });
    if (RT.isMobile) HAP.death();
    RT.setSlow(true);
    RT.later(() => GAME.showResult(false), 2600);
  },
  win() {
    if (RT.over) return;
    RT.over = true;
    RT.mode = 'win';
    AU.stopMusic(.5);
    AU.play('win_theme', { vol: .8 });
    if (RT.isMobile) HAP.win();
    RT.later(() => GAME.showResult(true), 2000);
  },
  showResult(win) {
    RT.running = false;
    RT.stats.time = C.START_TIMER - (RT.quest ? RT.quest.timeLeft : 0);
    RT.stats.coins = RT.player ? RT.player.coins : 0;
    RT.stats.doors = RT.quest ? RT.quest.doorsOpened : 0;
    if (win) {
      AU.play('win_results', { vol: .7 });
      SAVE.clear();
      SAVE.bankAdd(RT.stats.coins);
    } else {
      AU.play('lose_results', { vol: .7 });
    }
    // Показываем оверлей
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:#000d;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:200;color:#ddd;font-family:monospace;text-align:center;padding:20px;';
    ov.innerHTML = `
      <h1 style="font-size:34px;color:${win ? '#c9c' : '#c33'};margin-bottom:20px;">${win ? 'ПОБЕДА' : 'ТЫ УМЕР'}</h1>
      <div style="font-size:16px;line-height:2;">
        Время: ${fmtTime(RT.stats.time)}<br>
        Монеты: ${RT.stats.coins}<br>
        Двери: ${RT.stats.doors} / 15
      </div>
      <div style="margin-top:30px;display:flex;gap:14px;">
        <button id="wm_restart" style="padding:12px 28px;font-size:15px;background:#222;color:#eee;border:1px solid #555;cursor:pointer;font-family:monospace;">ЗАНОВО</button>
        <button id="wm_menu" style="padding:12px 28px;font-size:15px;background:#222;color:#eee;border:1px solid #555;cursor:pointer;font-family:monospace;">В МЕНЮ</button>
      </div>
    `;
    document.body.appendChild(ov);
    ov.querySelector('#wm_restart').onclick = () => { ov.remove(); GAME.restart(); };
    ov.querySelector('#wm_menu').onclick = () => { ov.remove(); location.reload(); };
  },
  restart() {
    // Перезагрузка страницы — простой и надёжный путь
    location.reload();
  },
  togglePause() {
    if (RT.mode !== 'play') return;
    RT.paused = !RT.paused;
    if (RT.paused) {
      document.exitPointerLock?.();
      AU.setPaused(true);
      this.showPauseOverlay();
    } else {
      AU.setPaused(false);
      this.hidePauseOverlay();
    }
  },
  showPauseOverlay() {
    if (this._pauseEl) return;
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:#000a;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:150;color:#ddd;font-family:monospace;';
    ov.innerHTML = `
      <h2 style="margin-bottom:24px;color:#aa8;">ПАУЗА</h2>
      <button id="wm_resume" style="padding:10px 30px;font-size:16px;background:#222;color:#eee;border:1px solid #555;cursor:pointer;font-family:monospace;margin-bottom:10px;">ПРОДОЛЖИТЬ</button>
      <button id="wm_restart2" style="padding:10px 30px;font-size:16px;background:#222;color:#eee;border:1px solid #555;cursor:pointer;font-family:monospace;margin-bottom:10px;">ЗАНОВО</button>
      <button id="wm_menu2" style="padding:10px 30px;font-size:16px;background:#222;color:#eee;border:1px solid #555;cursor:pointer;font-family:monospace;">В МЕНЮ</button>
    `;
    document.body.appendChild(ov);
    this._pauseEl = ov;
    ov.querySelector('#wm_resume').onclick = () => GAME.togglePause();
    ov.querySelector('#wm_restart2').onclick = () => location.reload();
    ov.querySelector('#wm_menu2').onclick = () => location.reload();
  },
  hidePauseOverlay() {
    if (this._pauseEl) { this._pauseEl.remove(); this._pauseEl = null; }
  },
  save() {
    if (!RT.player || !RT.quest) return;
    const P = RT.player;
    SAVE.write({
      v: 7, seed: RT.seed, diff: RT.diffId,
      px: P.x, pz: P.z, yaw: P.yaw,
      hp: P.health, st: P.stamina, coins: P.coins, fear: P.fear,
      hearts: P.hearts, keys: P.keys, hasExitKey: P.hasExitKey, flashOn: P.flashOn,
      doorsOpened: RT.quest.doorsOpened,
      timeLeft: RT.quest.timeLeft,
      doors: [...WORLD.doors.values()].filter(d => d.state === 'open').map(d => d.id),
      bossDefeated: RT.quest.bossDefeated,
      exitKeySpawned: RT.quest.exitKeySpawned,
      opened: WORLD.containers.filter(c => c.opened).map(c => c.cid),
      taken: WORLD.pickups.filter(p => p.taken).map(p => p.id),
    });
  },
  loop() {
    let last = performance.now();
    const tick = () => {
      if (!RT.running) return;
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      RT.time += dt;
      if (!RT.paused && RT.mode === 'play') {
        RT.timeScale = lerp(RT.timeScale, RT.targetScale, dt * 6);
        const sdt = dt * RT.timeScale;
        guard(() => PLAYER.update(sdt), 'player');
        guard(() => VOLAND.update(sdt), 'voland');
        guard(() => WORLD.updateFlash(sdt), 'flash');
        guard(() => WORLD.updateLights(sdt), 'lights');
        guard(() => WORLD.updateMovables(sdt), 'movables');
        guard(() => WORLD.updatePickups(sdt), 'pickups');
        guard(() => WORLD.updateProjectiles(sdt), 'projectiles');
        guard(() => WORLD.updateShards(sdt), 'shards');
        guard(() => WORLD.updateContainerAnim(sdt), 'contAnim');
        guard(() => {
          // Двери — анимация
          for (const d of WORLD.doors.values()) {
            d.angle = lerp(d.angle, d.target, sdt * 4);
            d.pivot.rotation.y = d.baseRot + d.angle * d.sign;
            if (d.rattle > 0) { d.rattle -= sdt; d.pivot.rotation.z = Math.sin(RT.time * 40) * .04 * d.rattle; }
            else d.pivot.rotation.z = 0;
          }
          // Выход
          const e = WORLD.exitDoor;
          if (e && e.target !== undefined) {
            e.angle = lerp(e.angle, e.target, sdt * 3);
            e.pivot.rotation.y = e.angle;
          }
        }, 'doors');
        guard(() => QUEST.update(sdt), 'quest');
        guard(() => { INPUT.currentInteract = INPUT.findInteract(); }, 'interact');
        guard(() => HUD.update(sdt), 'hud');
      }
      guard(() => RT.scene.render(), 'render');
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
};

// ================= BOOT =================
const BOOT = {
  async run() {
    // Найти canvas
    let canvas = $id('game') || $id('gameCanvas') || $id('renderCanvas') || document.querySelector('canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'gameCanvas';
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;background:#000;';
      document.body.appendChild(canvas);
    }
    RT.canvas = canvas;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    RT.container = canvas.parentElement || document.body;

    // Babylon
    B = window.BABYLON;
    if (!B) { console.error('BABYLON не загружен'); return; }

    // Loading screen
    const loadEl = document.createElement('div');
    loadEl.id = 'wm_loading';
    loadEl.style.cssText = 'position:fixed;inset:0;background:#0a0a0c;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:300;color:#ddd;font-family:monospace;';
    loadEl.innerHTML = `
      <h1 style="font-size:28px;letter-spacing:6px;color:#a88;margin-bottom:30px;">WOLAND'S MANSION</h1>
      <div id="wm_loadbar_wrap" style="width:320px;height:6px;background:#222;border:1px solid #444;margin-bottom:14px;"><div id="wm_loadbar" style="height:100%;width:0%;background:#a55;transition:width .2s;"></div></div>
      <div id="wm_loadtxt" style="font-size:13px;color:#888;">Загрузка...</div>
    `;
    document.body.appendChild(loadEl);
    const setLoad = (txt, pct) => {
      const t = loadEl.querySelector('#wm_loadtxt'), b = loadEl.querySelector('#wm_loadbar');
      if (t) t.textContent = txt;
      if (b) b.style.width = Math.round(clamp(pct, 0, 1) * 100) + '%';
    };

    // Engine
    RT.eng = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    RT.scene = new B.Scene(RT.eng);
    RT.scene.clearColor = new B.Color4(0, 0, 0, 1);
    RT.scene.ambientColor = new B.Color3(.05, .05, .06);

    // Camera
    RT.cam = new B.UniversalCamera('cam', new B.Vector3(0, EYE, 0), RT.scene);
    RT.cam.inputs.clear();
    RT.cam.minZ = 0.08;
    RT.cam.maxZ = 140;
    RT.cam.fov = 0.92;
    RT.scene.activeCamera = RT.cam;

    // Quality
    RT.quality = window.Settings?.current?.quality || 'high';
    if (RT.isMobile) RT.quality = 'medium';

    // Audio
    AU.init();
    setLoad('Звуки...', .08);
    await AU.loadCritical((d, t) => setLoad('Звуки ' + d + '/' + t, .08 + .3 * (d / t)));

    // Scenario
    setLoad('Генерация особняка...', .4);
    const seedStart = Date.now();
    const scen = VERIFY.make(seedStart);
    RT.seed = scen.seed;
    RT.scen = scen;

    // Materials
    setLoad('Материалы...', .45);
    await nextFrame();
    MAT.build();

    // World
    setLoad('Постройка...', .5);
    NAV.init();
    await WORLD.build((txt, pct) => setLoad(txt, pct));

    // Hide loader
    loadEl.style.opacity = '0';
    loadEl.style.transition = 'opacity .6s';
    setTimeout(() => loadEl.remove(), 700);

    // Start game
    GAME.start('normal', scen);

    // Resize
    window.addEventListener('resize', () => { RT.eng.resize(); });
  }
};

// Авто-старт
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => BOOT.run());
} else {
  BOOT.run();
}

// Экспорт для отладки
window.WM = { RT, WORLD, NAV, PLAYER, VOLAND, QUEST, HUD, INPUT, GAME, AU, MAP, ADJ, MAT, SAVE };
