// Блоки/game1.js — Woland's Mansion · CLASSIC · v7 (стабильная сборка)
// Один огромный связный этаж, настоящие дверные проёмы, фонарик-луч реально светит,
// мебель с коллизиями и физикой, струя монет, активный Воланд и скримеры,
// звук привязан к источнику и площади комнаты, GBH, пауза-замедление, сейв-продолжение.
// Загрузка использует экран из index.html; при любой ошибке показывает понятный статус.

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
  WALK: 4.4, RUN: 6.9, CROUCH: 2.1, START_TIMER: 60,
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
  key_exit_take_1: './Звуки/Игра эффекты/Подобрали ключ от выхода1.wav', key_exit_take_2: './Звуки/Игра эффекты/Подобрали ключ от выхода2.mp3',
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
  listeners: [], timers: [],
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
  update3D(h) {
    if (!h || h.dead || !h.pos) return;
    guard(() => { const sp = this.spatial(h.pos, h.range), rec = this.eng._chains.get(h.src); if (!rec) return; const p = rec.chain.find(n => n && n.pan !== undefined); if (p) p.pan.value = sp.pan; this.eng.fadeSrcGain(h.src, Math.max(.0001, h.vol * sp.vol), .09); }, 'upd3d');
  },
  stop(h, fade = .25) { if (!h || h.dead) return; h.dead = true; guard(() => { this.eng.fadeSrcGain(h.src, .0001, fade); h.src.loop = false; h.src.stop(this.ctx().currentTime + fade + .03); }, 'stop'); this.handles.delete(h); if (h.tag && this.loops.get(h.tag) === h) this.loops.delete(h.tag); },
  loop(id, tag, o = {}) { if (this.loops.has(tag)) return this.loops.get(tag); return this.play(id, Object.assign({}, o, { loop: true, tag })); },
  stopLoop(tag, f = .5) { const h = this.loops.get(tag); if (h) this.stop(h, f); },
  stopLoopsExcept(keep, f = .6) { for (const [t, h] of [...this.loops]) if (!keep.includes(t)) this.stop(h, f); },
  music(id, vol = 1, fade = .8) { if (this.musId === id && this.mus && !this.mus.dead) return; this.stopMusic(fade); this.mus = this.play(id, { bus: 'music', loop: true, vol, space: false }); this.musId = id; this._lastMus = id; },
  stopMusic(f = .8) { if (this.mus) { this.stop(this.mus, f); this.mus = null; this.musId = null; } },
  echoPause() {
    const h = this.mus; if (!h || h.dead) { this.mus = null; return; }
    this._lastMus = h.id;
    guard(() => {
      const rec = this.eng._chains.get(h.src);
      const send = this.ctx().createGain(); send.gain.value = .7;
      rec.g.connect(send); send.connect(this.eng.reverbIn);
      this.eng.fadeSrcGain(h.src, .0001, .18); h.src.loop = false;
      RT.later(() => guard(() => { send.disconnect(); h.src.stop(); }, 'echoEnd'), 2300);
    }, 'echoPause');
    h.dead = true; this.handles.delete(h); this.mus = null; this.musId = null;
  },
  echoResume() { if (this._lastMus) this.music(this._lastMus, .85, 1.2); },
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
  laugh() { this.play('scary_9', { vol: .5, reverb: true, cutTo: 1.1 }); },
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

// ================= MAP: один огромный этаж, кольцевые + крестовые коридоры =================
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

// ================= ADJ: граф проходов =================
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

// ================= MAT: процедурные материалы (Standard — предсказуемый свет) =================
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
      const mv = { id: 'mv' + this.movables.length, kind, label, x, z, y: g.position.y, restY: g.position.y, vx: 0, vz: 0, vy: 0, mass, size, hw, hd, mesh: g, fallen: false, held: false, throwable: !!throwable, flying: false, pushCd: 0 };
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
      case 'chest': { const m = this.box('ch', 1.6, .9, 1, W.wood, 0, .45, 0, g); const piv = new B.TransformNode('chp', RT.scene); piv.parent = g; piv.position.set(0, .9, -.5); const lid = this.box('chL', 1.6, .2, 1, W.door, 0, .1, .5, piv); this.box('chB', 1.64, .12, .12, W.metal, 0, .5, .5, g); cont(m, piv, 'lid', 'Сундук'); this.solid(x, z, .85, .55); break; }
      case 'box': { const m = this.box('bx', .9, .7, .9, W.paper, 0, .35, 0, g); const lid = this.box('bxL', .95, .1, .95, W.paper, 0, .75, 0, g); cont(m, lid, 'pop', 'Коробка'); mov(4, .5, true, .48, .48, 'Коробка'); break; }
      case 'vase': case 'vaseOnTable': { const m = this.cyl('vs', .9, .3, .55, W.tile, 0, .45, 0, g); this.cyl('vsN', .28, .18, .3, W.tile, 0, .98, 0, g); cont(m, null, 'break', 'Ваза'); const mv = mov(2, .3, true, .3, .3, 'Ваза'); mv.y = g.position.y; mv.restY = g.position.y; break; }
      case 'table': { this.box('tb', 2.2, .14, 1.4, W.wood, 0, 1.05, 0, g); for (const p of [[-1, -.6], [1, -.6], [-1, .6], [1, .6]]) this.box('tl', .13, 1, .13, W.wood, p[0], .5, p[1], g); this.solid(x, z, 1.15, .75); break; }
      case 'chair': { this.box('cs', .8, .12, .8, W.wood, 0, .6, 0, g); this.box('cb', .8, 1, .12, W.wood, 0, 1.1, -.4, g); for (const p of [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]) this.box('cl', .09, .6, .09, W.wood, p[0], .3, p[1], g); mov(6, .45, true, .42, .42, 'Стул'); break; }
      case 'lamp': { this.cyl('lp', 1.8, .08, .13, W.metal, 0, .9, 0, g); this.cyl('ls', .5, .5, .7, W.fabricRed, 0, 1.9, 0, g); const fl = this.sph('lf', .16, W.flame, 0, 1.86, 0, g); const pl = new B.PointLight('pl' + this.candles.length, new B.Vector3(x, 2, z), RT.scene); pl.intensity = .55; pl.range = 11; pl.diffuse = new B.Color3(1, .68, .34); this.candles.push({ pl, flame: fl, ph: rng() * 7, x, z, base: .55 }); this.solid(x, z, .3, .3); break; }
      case 'sconce': { this.box('sc', .18, .42, .14, W.metal, 0, 2.3, 0, g); const fl = this.sph('scf', .13, W.flame, 0, 2.56, .09, g); const pl = new B.PointLight('sc' + this.candles.length, new B.Vector3(x, 2.55, z), RT.scene); pl.intensity = .38; pl.range = 8; pl.diffuse = new B.Color3(1, .62, .3); this.candles.push({ pl, flame: fl, ph: rng() * 7, x, z, base: .38 }); break; }
      case 'chandelier': { this.cyl('chR', .8, .06, .06, W.metal, 0, H - .5, 0, g); this.cyl('chB', .3, 1.4, 1, W.metal, 0, H - 1, 0, g, 8); const fs = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; fs.push(this.sph('chf' + i, .13, W.flame, Math.cos(a) * .6, H - .95, Math.sin(a) * .6, g)); } const pl = new B.PointLight('ch' + this.candles.length, new B.Vector3(x, H - 1.1, z), RT.scene); pl.intensity = .85; pl.range = 17; pl.diffuse = new B.Color3(1, .72, .38); this.candles.push({ pl, flame: fs[0], multi: fs, ph: rng() * 7, x, z, base: .85 }); break; }
      case 'lampPost': { this.cyl('lpp', 3.4, .1, .15, W.metal, 0, 1.7, 0, g); this.sph('lph', .42, W.flame, 0, 3.5, 0, g); const pl = new B.PointLight('lp' + this.candles.length, new B.Vector3(x, 3.5, z), RT.scene); pl.intensity = .75; pl.range = 16; pl.diffuse = new B.Color3(1, .76, .42); this.candles.push({ pl, ph: rng() * 7, x, z, base: .75 }); this.solid(x, z, .22, .22); break; }
      case 'bookshelf': { this.box('bs', 2, 3, .6, W.wood, 0, 1.5, 0, g); for (let i = 0; i < 4; i++) this.box('bk' + i, 1.8, .5, .42, i % 2 ? W.fabricRed : W.fabric, 0, .5 + i * .7, .1, g); this.solid(x, z, 1.05, .35); break; }
      case 'rug': this.box('rug', 3.6, .04, 2.6, W.carpet, 0, .022, 0, g); break;
      case 'runner': { const hz = (rt.x1 - rt.x0) > (rt.z1 - rt.z0); this.box('run', hz ? (rt.x1 - rt.x0) - 1.2 : 1.7, .035, hz ? 1.7 : (rt.z1 - rt.z0) - 1.2, W.carpet, 0, .024, 0, g); break; }
      case 'mirror': this.box('mr', 1.2, 2.2, .1, W.mirror, 0, 1.8, 0, g); this.box('mrf', 1.42, 2.42, .08, W.gold, 0, 1.8, -.04, g); break;
      case 'painting': this.box('pt', 1.6, 1.2, .08, W.paint, 0, 2.4, 0, g); this.box('ptf', 1.82, 1.42, .06, W.gold, 0, 2.4, -.03, g); break;
      case 'paintingBig': { const m = this.box('ptb', 4, 3.4, .12, W.paint, 0, 2.6, 0, g); this.box('ptbf', 4.4, 3.8, .09, W.gold, 0, 2.6, -.04, g); m.metadata = { interact: 'painting' }; this.painting = { mesh: m, x, y: 2.6, z }; break; }
      case 'gramophone': { const m = this.box('gr', .8, .6, .8, W.wood, 0, .3, 0, g); this.cyl('grh', .8, .9, .2, W.metal, 0, 1, 0, g); m.metadata = { interact: 'gramophone' }; this.solid(x, z, .45, .45); break; }
      case 'radio': { const m = this.box('rd', .9, .6, .5, W.wood, 0, .9, 0, g); this.box('rdt', .8, .5, .4, W.wood, 0, .35, 0, g); m.metadata = { interact: 'radio' }; break; }
      case 'plant': this.cyl('pp', .6, .5, .42, W.tile, 0, .3, 0, g); this.sph('pl', 1.15, W.leaf, 0, 1.1, 0, g); mov(9, .5, false, .5, .5, 'Кадка'); break; }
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
  },
  lightning() {
    for (const w of this.windows) w.mat.emissiveColor = new B.Color3(.55, .6, .85);
    this.moon.intensity = .9;
    RT.later(() => { for (const w of this.windows) w.mat.emissiveColor = new B.Color3(.03, .045, .08); this.moon.intensity = .07; }, 170);
    RT.later(() => { this.moon.intensity = .45; RT.later(() => { this.moon.intensity = .07; }, 110); }, 340);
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
  hitMov(x, z, r, ignore) { for (const m of WORLD.movables) { if (m.held || m.flying || m === ignore) continue; const e = this.ext(m); if (x > m.x - e.hw - r && x < m.x + e.hw + r && z > m.z - e.hd - r && z < m.z + e.hd + r) return m; } return null; },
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
  farthest(from) { let best = null, bd = -1; for (const r of WORLD.rooms) { if (!r.def.always || r.def.type === 'void') continue; const d = d2(r.cx, r.cz, from.x, from.z); if (d > bd) { bd = d; best = { x: r.cx, z: r.cz }; } } return best || { x: 32 * S, z: 20 * S }; },
  randomWalkable() { const rs = WORLD.rooms.filter(r => r.def.always && r.def.type !== 'void'); const r = pick(rs); for (let i = 0; i < 14; i++) { const x = rnd(r.x0 + 1, r.x1 - 1), z = rnd(r.z0 + 1, r.z1 - 1); if (this.canStand(x, z, .5)) return { x, z }; } return { x: r.cx, z: r.cz }; },
  update(dt) {
    const p = RT.player;
    for (const st of [...WORLD.coinStreams]) {
      st.t += dt;
      while (st.t >= st.next && st.left > 0) { st.next += .055; st.left--; const a = rnd(0, 6.283); WORLD.spawnPickup('coin', st.value, st.x + Math.cos(a) * .2, st.y + .5, st.z + Math.sin(a) * .2, true, Math.cos(a) * rnd(.6, 1.8), Math.sin(a) * rnd(.6, 1.8)); }
      if (st.left <= 0) WORLD.coinStreams.splice(WORLD.coinStreams.indexOf(st), 1);
    }
    for (const c of WORLD.containers) {
      if (!c.anim) continue;
      c.animT += dt; const t = c.animT;
      if (c.anim === 'wobble') { c.mesh.rotation.z = Math.sin(t * 30) * .05 * (1 - t / .3); if (t >= .3) { c.mesh.rotation.z = 0; c.anim = 'open'; c.animT = 0; } }
      else {
        const k = easeOut(clamp(t / .5, 0, 1));
        if (c.lidType === 'swing') c.lid.rotation.y = -1.7 * k;
        else if (c.lidType === 'slide') c.lid.position.z = .5 * k;
        else if (c.lidType === 'lid') c.lid.rotation.x = -1.15 * k;
        else if (c.lidType === 'pop') { c.lid.position.y = .75 + .5 * k; c.lid.rotation.z = .8 * k; }
        else if (c.lidType === 'break') { c.mesh.rotation.z = 1.4 * k; if (k >= 1 && !c._broke) { c._broke = true; c.mesh.setEnabled(false); WORLD.spawnShards(c.x, c.y, c.z); AU.play('break_1', { pos: { x: c.x, z: c.z }, vol: .8 }); } }
        if (t >= .55 && !c.spawned) QUEST.spawnLoot(c);
      }
    }
    for (const s of [...WORLD.shards]) { s.t += dt; s.vy -= 16 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y <= .03) { s.y = .03; s.vy = 0; s.vx *= .8; s.vz *= .8; } s.mesh.position.set(s.x, s.y, s.z); s.mesh.rotation.x += dt * 6; if (s.t > 6) { s.mesh.dispose(); WORLD.shards.splice(WORLD.shards.indexOf(s), 1); } }
    for (const s of [...WORLD.scorches]) { s.t += dt; if (s.t > 25) { s.mesh.dispose(); WORLD.scorches.splice(WORLD.scorches.indexOf(s), 1); } }
    for (const m of WORLD.movables) {
      if (m.pushCd > 0) m.pushCd -= dt;
      if (m.held || m.flying) continue;
      const fr = Math.exp(-dt * (m.fallen ? 5 : 3.2)); m.vx *= fr; m.vz *= fr;
      const nx = m.x + m.vx * dt, nz = m.z + m.vz * dt;
      if (this.canStand(nx, m.z, m.size, m)) m.x = nx; else m.vx *= -.35;
      if (this.canStand(m.x, nz, m.size, m)) m.z = nz; else m.vz *= -.35;
      if (!m.fallen && m.pushCd <= 0 && p._moving) {
        const dd = d2(m.x, m.z, p.x, p.z);
        if (dd < m.size + .5) {
          const dx = (m.x - p.x) / (dd || 1), dz = (m.z - p.z) / (dd || 1);
          if (dx * (p._mvx || 0) + dz * (p._mvz || 0) > .4) { const push = (p.running ? 4.2 : 2.2) / m.mass; m.vx += dx * push; m.vz += dz * push; m.pushCd = .3; if (push * m.mass > 2.6 && m.mass < 12) this.knock(m); }
        }
      }
      const rest = m.fallen ? m.size * .5 : m.restY;
      if (m.vy !== 0 || m.y > rest + .002) { m.vy -= 18 * dt; m.y += m.vy * dt; if (m.y <= rest) { m.y = rest; m.vy = 0; } } else m.y = rest;
      m.mesh.position.set(m.x, m.y, m.z);
      if (m.fallen) m.mesh.rotation.z = lerp(m.mesh.rotation.z, Math.PI / 2, Math.min(1, dt * 8));
    }
    for (const pk of WORLD.pickups) {
      if (pk.taken) continue;
      const restY = pk.kind === 'coin' ? .06 : .2;
      if (!pk.rest) {
        pk.vy -= 16 * dt; pk.x += pk.vx * dt; pk.y += pk.vy * dt; pk.z += pk.vz * dt;
        if (pk.y <= restY) { pk.y = restY; pk.vy *= -.32; pk.vx *= .55; pk.vz *= .55; if (Math.abs(pk.vy) < .5) { pk.rest = true; pk.vy = 0; } }
        if (!this.canStand(pk.x, pk.z, .08)) { pk.x -= pk.vx * dt * 2; pk.z -= pk.vz * dt * 2; pk.vx *= -.4; pk.vz *= -.4; }
      } else pk.spin += dt * 2;
      pk.mesh.position.set(pk.x, pk.y + (pk.rest && pk.kind !== 'coin' ? Math.sin(pk.spin) * .05 : 0), pk.z);
      pk.mesh.rotation.y = pk.spin;
      if (pk.kind === 'coin' && pk.rest) pk.mesh.rotation.x = Math.PI / 2;
      if (pk.rest && d2(pk.x, pk.z, p.x, p.z) < 1.15) QUEST.collect(pk);
    }
    for (const pr of [...WORLD.projectiles]) {
      pr.t += dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      if (pr.snd) { pr.snd.pos = { x: pr.x, z: pr.z }; AU.update3D(pr.snd); }
      const hitP = d2(pr.x, pr.z, p.x, p.z) < .95 && Math.abs(pr.y - 1.2) < 1.6;
      const hitW = !this.canStand(pr.x, pr.z, .2) || pr.t > 4;
      if (hitP || hitW) {
        AU.play(pick(['projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4']), { pos: { x: pr.x, z: pr.z }, vol: 1, reverb: true });
        WORLD.scorch(pr.x, pr.z);
        if (hitP) { p.health.damage(Math.round(C.BOSS.fire * RT.diff.dmg)); RT.shake = 1; HAP.damage(1); }
        if (pr.snd) AU.stop(pr.snd, .1);
        pr.mesh.dispose(); WORLD.projectiles.splice(WORLD.projectiles.indexOf(pr), 1);
      }
    }
    for (const m of WORLD.movables) {
      if (!m.flying) continue;
      m.vy -= 16 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.x += dt * 8;
      if (m.flySnd) { m.flySnd.pos = { x: m.x, z: m.z }; AU.update3D(m.flySnd); }
      const V = RT.voland;
      if (V.spawned && V.mode === 'boss' && d2(m.x, m.z, V.x, V.z) < 1.5 && m.y < 3) {
        V.hit(RT.diff.throw); m.flying = false; m.vx = m.vz = m.vy = 0; m.restY = 0; m.y = 0;
        if (m.flySnd) { AU.stop(m.flySnd, .1); m.flySnd = null; }
        this.knock(m); continue;
      }
      if (m.y <= m.size * .4 || !this.canStand(m.x, m.z, .2, m)) {
        m.flying = false; m.restY = 0; m.y = Math.max(m.y, 0); m.vy = 0; m.vx *= .3; m.vz *= .3;
        if (m.flySnd) { AU.stop(m.flySnd, .1); m.flySnd = null; }
        AU.play(m.mass > 8 ? 'crash' : 'fall', { pos: { x: m.x, z: m.z }, vol: .85 });
        RT.noise(m.x, m.z, C.HEAR.break); this.knock(m);
      }
    }
  },
  knock(m) {
    if (m.fallen) return; m.fallen = true; m.restY = 0;
    AU.play(m.kind === 'vase' || m.kind === 'vaseOnTable' ? 'break_1' : m.mass > 10 ? 'floor_sink_1' : 'fall', { pos: { x: m.x, z: m.z }, vol: .85 });
    RT.noise(m.x, m.z, C.HEAR.break); HAP.spatial({ x: m.x, z: m.z }, [20, 40, 30]);
    if (m.kind === 'vase' || m.kind === 'vaseOnTable') { const c = WORLD.containers.find(c => c.mesh === m.mesh && !c.opened); if (c) QUEST.openContainer(c, true); WORLD.spawnShards(m.x, m.y, m.z); m.mesh.setEnabled(false); }
  }
};

// ================= HEALTH =================
class Health {
  constructor() { this.hp = 100; this.cap = 100; this.pulse = C.PULSE.calm; this.target = C.PULSE.calm; this.fear = 0; this.fearT = 0; this.lastDmg = -99; this.regenAcc = 0; this.beat = 0; this.invuln = 0; this.stamina = 100; this.heartGain = 0; }
  update(dt) {
    this.pulse = lerp(this.pulse, this.target, dt * 1.6);
    if (this.fear > 0) { this.fearT -= dt; if (this.fearT <= 0) { this.fear = 0; this.target = C.PULSE.calm; this.cap = 100; } }
    if (this.invuln > 0) this.invuln -= dt;
    if (RT.time - this.lastDmg > C.REGEN_DELAY && this.hp < this.cap && this.fear === 0) { this.regenAcc += dt; if (this.regenAcc >= 1) { this.regenAcc = 0; this.hp = Math.min(this.cap, this.hp + 1); } }
    if (RT.player.running) { this.stamina = Math.max(0, this.stamina - C.STAM.drain * dt); if (this.stamina <= 0) RT.player.running = false; }
    else this.stamina = Math.min(100, this.stamina + C.STAM.regen * dt);
    this.heartGain = lerp(this.heartGain, this.fear > 0 ? clamp((this.pulse - 80) / 60, 0, 1) : 0, dt * 1.4);
    this.beat += dt * this.pulse / 60;
    if (this.beat >= 1) { this.beat -= 1; if (this.heartGain > .05) { AU.heart(this.pulse > 110, .2 + .6 * this.heartGain); HAP.heartbeat(this.heartGain); } }
  }
  damage(a) {
    if (this.invuln > 0 || RT.over) return false;
    this.hp = Math.max(0, this.hp - a); this.invuln = C.INVULN; this.lastDmg = RT.time; this.regenAcc = 0;
    AU.play('damage', { vol: .9, pos: RT.camPos }); if (RT.hud) RT.hud.flashDamage(); HAP.damage(a / 20); RT.shake = Math.max(RT.shake, .6);
    if (this.hp <= 0) QUEST.die();
    return true;
  }
  heal(n) { this.hp = Math.min(this.cap, this.hp + n); AU.play('heal', { vol: .7, pos: RT.camPos }); }
  scare(level) {
    this.fear = level; this.fearT = rnd(C.FEAR_T[0], C.FEAR_T[1]);
    this.target = level === 2 ? C.PULSE.heavy : C.PULSE.light;
    if (level === 2) { this.cap = C.HEAVY_CAP; this.hp = Math.min(this.hp, this.cap); }
    AU.play('heart_jump', { vol: .9, space: false }); HAP.scare(level); RT.shake = Math.max(RT.shake, level === 2 ? 1 : .5);
  }
}

// ================= PLAYER =================
const PLAYER = {
  x: 0, z: 0, health: null, running: false, crouch: false, crouchK: 0, flashOn: true,
  bob: 0, breath: 0, distAcc: 0, keys: {}, joy: { x: 0, y: 0, id: null }, look: { id: null, lx: 0, ly: 0 },
  held: null, bursting: false, flashCharge: 0, flashCd: 0, aimTarget: null,
  _room: null, _moving: false, _mvx: 0, _mvz: 0, _lookVX: 0, _lookVY: 0, _pyaw: 0, _ppitch: 0,
  init() {
    this.health = new Health();
    const sp = MAP.spawn; this.x = sp.x * S; this.z = sp.z * S; RT.yaw = sp.yaw; RT.pitch = 0; this._pyaw = RT.yaw;
    RT.on(document, 'keydown', e => this.key(e, true));
    RT.on(document, 'keyup', e => this.key(e, false));
    RT.on(RT.canvas, 'click', () => { if (!RT.isMobile && !RT.paused && !RT.gbhOpen && !RT.over && RT.mode === 'play') guard(() => RT.canvas.requestPointerLock(), 'lock'); });
    RT.on(document, 'mousemove', e => { if (document.pointerLockElement !== RT.canvas || RT.paused || RT.gbhOpen) return; RT.yaw += e.movementX * .0022; RT.pitch = clamp(RT.pitch + e.movementY * .0022, -1.35, 1.35); });
    RT.on(document, 'mousedown', e => { if (document.pointerLockElement === RT.canvas && e.button === 0 && RT.mode === 'play') this.action(); });
    this.bindTouch();
  },
  key(e, down) {
    const k = e.key.toLowerCase(); this.keys[k] = down;
    if (!down) { if (k === 'shift') this.running = false; if (k === 'q') this.releaseBurst(); return; }
    if (k === 'escape') { if (RT.gbhOpen) HUD.gbClose(); else Game1.togglePause(); e.preventDefault(); return; }
    if (RT.gbhOpen) return;
    if (RT.mode === 'dialogue' && (k === ' ' || k === 'e' || k === 'enter')) { QUEST.advanceDialogue(); e.preventDefault(); return; }
    if (RT.paused || RT.over) return;
    if (k === 'e') this.action();
    if (k === 'f') this.toggleFlash();
    if (k === 'c') this.toggleCrouch();
    if (k === 'shift') this.running = true;
    if (k === 'q') this.startBurst();
    if (k === 'tab') { HUD.gbOpen(); e.preventDefault(); }
  },
  bindTouch() {
    const joy = RT.hud.el.joy, knob = RT.hud.el.joyKnob;
    const set = e => { const r = joy.getBoundingClientRect(); let dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } this.joy.x = dx; this.joy.y = dy; knob.style.transform = 'translate(calc(-50% + ' + dx * 34 + 'px), calc(-50% + ' + dy * 34 + 'px))'; };
    RT.on(joy, 'pointerdown', e => { this.joy.id = e.pointerId; guard(() => joy.setPointerCapture(e.pointerId), 'cap'); set(e); e.preventDefault(); e.stopPropagation(); });
    RT.on(joy, 'pointermove', e => { if (e.pointerId === this.joy.id) set(e); });
    const end = e => { if (e.pointerId === this.joy.id) { this.joy.id = null; this.joy.x = this.joy.y = 0; knob.style.transform = 'translate(-50%,-50%)'; } };
    RT.on(joy, 'pointerup', end); RT.on(joy, 'pointercancel', end);
    const look = RT.hud.el.look;
    RT.on(look, 'pointerdown', e => { if (this.look.id !== null) return; this.look.id = e.pointerId; this.look.lx = e.clientX; this.look.ly = e.clientY; guard(() => look.setPointerCapture(e.pointerId), 'cap2'); e.preventDefault(); });
    RT.on(look, 'pointermove', e => { if (e.pointerId !== this.look.id || RT.paused || RT.gbhOpen) return; RT.yaw += (e.clientX - this.look.lx) * .005; RT.pitch = clamp(RT.pitch + (e.clientY - this.look.ly) * .005, -1.35, 1.35); this.look.lx = e.clientX; this.look.ly = e.clientY; });
    const endL = e => { if (e.pointerId === this.look.id) this.look.id = null; };
    RT.on(look, 'pointerup', endL); RT.on(look, 'pointercancel', endL);
    const bind = (el, fn) => RT.on(el, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); });
    bind(RT.hud.el.act, () => this.action());
    bind(RT.hud.el.dlg, () => QUEST.advanceDialogue());
    bind(RT.hud.el.flash, () => this.toggleFlash());
    bind(RT.hud.el.crouch, () => this.toggleCrouch());
    bind(RT.hud.el.run, () => this.toggleRun());
    bind(RT.hud.el.pause, () => Game1.togglePause());
    RT.on(RT.hud.el.burst, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.startBurst(); });
    RT.on(RT.hud.el.burst, 'pointerup', e => { e.stopPropagation(); this.releaseBurst(); });
    RT.on(RT.hud.el.burst, 'pointercancel', () => this.releaseBurst());
  },
  toggleFlash() { this.flashOn = !this.flashOn; AU.play(this.flashOn ? 'flashlight_on' : 'flashlight_off', { vol: .7, pos: RT.camPos }); HAP.tap(); RT.hud.el.flash.classList.toggle('on', this.flashOn); },
  toggleCrouch() { this.crouch = !this.crouch; if (this.crouch) this.running = false; HAP.tap(); RT.hud.el.crouch.classList.toggle('on', this.crouch); },
  toggleRun() { if (this.crouch) return; this.running = !this.running && this.health.stamina > 15; RT.hud.el.run.classList.toggle('on', this.running); HAP.tap(); },
  startBurst() { if (this.flashCd > 0 || this.bursting || RT.mode !== 'play' || RT.gbhOpen || RT.paused) return; this.bursting = true; this.flashCharge = 0; AU.chargeStart(); },
  releaseBurst() {
    if (!this.bursting) return; this.bursting = false; AU.chargeStop();
    const p = clamp(this.flashCharge / C.FLASH_MAX, .15, 1);
    AU.flashBurst(p); this.flashCd = C.FLASH_CD; RT.hud.flashWhite(p);
    const V = RT.voland;
    if (V.spawned) { const d = d2(V.x, V.z, this.x, this.z), ang = Math.atan2(V.x - this.x, V.z - this.z) - RT.yaw; if (d < 14 * p + 4 && Math.cos(ang) > .2 && NAV.los({ x: this.x, z: this.z }, { x: V.x, z: V.z })) V.blind(rnd(C.BLIND[0], C.BLIND[1]) * p + C.BLIND[0] * (1 - p)); }
    this.flashCharge = 0;
  },
  aim() {
    const hit = guard(() => RT.scene.pickWithRay(RT.cam.getForwardRay(C.INTERACT), m => m.metadata && m.metadata.interact && m.isEnabled()), 'pick');
    if (hit && hit.hit && hit.pickedMesh) {
      const md = hit.pickedMesh.metadata;
      if (md.interact === 'door') {
        const d = WORLD.doors.get(md.id);
        if (d) { const gated = d.gate === 'k4f' && !RT.stats.k4f; return { type: 'door', obj: d, allowed: !gated && d.state !== 'hard' && d.state !== 'sealed' && (d.state !== 'locked' || RT.stats.keys > 0), label: gated ? 'Заперто' : d.state === 'locked' ? (RT.stats.keys > 0 ? 'Открыть ключом' : 'Нужен ключ') : (d.state === 'hard' || d.state === 'sealed' || d.state === 'boss') ? 'Заперто' : d.state === 'open' ? 'Закрыть' : 'Открыть' }; }
      }
      if (md.interact === 'container') { const c = WORLD.containers.find(c => c.cid === md.cid); if (c && !c.opened) return { type: 'container', obj: c, allowed: true, label: c.label || 'Осмотреть' }; }
      if (md.interact === 'pickup') { const pk = WORLD.pickups.find(p => p.id === md.pid); if (pk && !pk.taken) return { type: 'pickup', obj: pk, allowed: true, label: 'Взять' }; }
      if (md.interact === 'movable') { const m = WORLD.movables.find(m => m.id === md.mvid); if (m) return { type: 'movable', obj: m, allowed: true, label: this.held ? 'Бросить' : (RT.voland && RT.voland.mode === 'boss' && m.throwable) ? 'Взять' : (m.label || 'Толкнуть') }; }
      if (md.interact === 'exit') { const e = WORLD.exitDoor; return { type: 'exit', obj: e, allowed: e.state === 'ready' || (RT.stats.exitKey && e.state === 'chained'), label: e.state === 'ready' ? 'Открыть' : RT.stats.exitKey ? 'Снять цепи' : 'Заперто' }; }
      if (md.interact === 'radio') return { type: 'radio', allowed: true, label: 'Радио' };
      if (md.interact === 'gramophone') return { type: 'gramophone', allowed: true, label: 'Граммофон' };
    }
    if (this.held) return { type: 'throw', obj: this.held, allowed: true, label: 'Бросить' };
    return null;
  },
  action() {
    if (RT.paused || RT.over || RT.gbhOpen) return;
    if (RT.mode === 'dialogue') { QUEST.advanceDialogue(); return; }
    if (RT.mode !== 'play') return;
    const t = this.aim(); HAP.action();
    if (!t) { if (this.held) this.throwHeld(); return; }
    if (t.type === 'door') QUEST.useDoor(t.obj);
    else if (t.type === 'container') QUEST.openContainer(t.obj);
    else if (t.type === 'pickup') QUEST.collect(t.obj);
    else if (t.type === 'movable') { if (this.held) this.throwHeld(); else if (RT.voland && RT.voland.mode === 'boss' && t.obj.throwable) this.grab(t.obj); else this.push(t.obj); }
    else if (t.type === 'throw') this.throwHeld();
    else if (t.type === 'exit') QUEST.useExit();
    else if (t.type === 'radio') { AU.play(pick(['radio_1', 'radio_2', 'radio_3']), { vol: .6, pos: { x: this.x, z: this.z } }); RT.noise(this.x, this.z, C.HEAR.loot); }
    else if (t.type === 'gramophone') { AU.loop('gramophone', 'gramo', { vol: .45, pos: { x: this.x, z: this.z } }); RT.noise(this.x, this.z, C.HEAR.loot); }
  },
  grab(m) { this.held = m; m.held = true; AU.play('throw', { vol: .4, pos: RT.camPos }); },
  throwHeld() {
    const m = this.held; if (!m) return;
    this.held = null; m.held = false; m.flying = true; RT.stats.throws++;
    const dir = RT.cam.getDirection(B.Axis.Z);
    m.x = this.x + dir.x; m.z = this.z + dir.z; m.y = RT.camPos.y;
    m.vx = dir.x * 15; m.vz = dir.z * 15; m.vy = 3 - RT.pitch * 8;
    m.flySnd = AU.play('item_fly', { vol: .6, pos: { x: m.x, z: m.z }, loop: true, tag: 'fly' + m.id });
    AU.play('throw', { vol: .8, pos: RT.camPos }); RT.noise(m.x, m.z, C.HEAR.throw);
  },
  push(m) {
    const dir = RT.cam.getDirection(B.Axis.Z);
    m.vx += dir.x * 7 / m.mass; m.vz += dir.z * 7 / m.mass; m.pushCd = .3;
    m.mesh.rotation.z = .05; RT.later(() => { if (!m.fallen) m.mesh.rotation.z = 0; }, 200);
    AU.play('fall', { vol: .3, pos: { x: m.x, z: m.z } }); RT.noise(m.x, m.z, C.HEAR.loot);
    if (m.mass < 4) NAV.knock(m);
  },
  update(dt) {
    const k = this.keys;
    let f = 0, s = 0;
    if (k['w'] || k['arrowup'] || k['ц']) f += 1;
    if (k['s'] || k['arrowdown'] || k['ы']) f -= 1;
    if (k['d'] || k['arrowright'] || k['в']) s += 1;
    if (k['a'] || k['arrowleft'] || k['ф']) s -= 1;
    if (Math.abs(this.joy.y) > .15) f -= this.joy.y;
    if (Math.abs(this.joy.x) > .15) s += this.joy.x;
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    this.crouchK = lerp(this.crouchK, this.crouch ? 1 : 0, Math.min(1, dt * 8));
    const speed = lerp(this.running && this.health.stamina > 0 ? C.RUN : C.WALK, C.CROUCH, this.crouchK);
    const spd = speed * dt;
    const fx = Math.sin(RT.yaw), fz = Math.cos(RT.yaw), rx = Math.cos(RT.yaw), rz = -Math.sin(RT.yaw);
    const vx = (fx * f + rx * s) * spd, vz = (fz * f + rz * s) * spd;
    const ox = this.x, oz = this.z;
    if (NAV.canStand(this.x + vx, this.z)) this.x += vx;
    if (NAV.canStand(this.x, this.z + vz)) this.z += vz;
    const moved = Math.hypot(this.x - ox, this.z - oz);
    this._moving = moved > .0004;
    this._mvx = (this.x - ox) / Math.max(dt, .001); this._mvz = (this.z - oz) / Math.max(dt, .001);
    if (this._moving) {
      this.distAcc += moved;
      if (this.distAcc >= (this.running ? 2.1 : 1.6)) {
        this.distAcc = 0;
        const r = NAV.roomAt(this.x, this.z);
        const kind = r ? (r.type === 'lux' || r.type === 'corridor' ? 'carpet' : r.type === 'toilet' || r.type === 'stone' ? 'stone' : r.type === 'balcony' ? 'wood' : 'floor') : 'wood';
        AU.step(kind, { x: this.x, z: this.z }, this.crouchK > .5 ? .1 : this.running ? .55 : .38);
        if (this.crouchK < .5) RT.noise(this.x, this.z, this.running ? C.HEAR.run : C.HEAR.walk);
      }
      this.bob += dt * (this.running ? 13 : 8.5) * (1 - this.crouchK * .5);
    }
    this.breath += dt * 1.3;
    this._lookVX = (RT.yaw - this._pyaw) / Math.max(dt, .001);
    this._lookVY = (RT.pitch - this._ppitch) / Math.max(dt, .001);
    this._pyaw = RT.yaw; this._ppitch = RT.pitch;
    const room = NAV.roomAt(this.x, this.z);
    if (room && room.id !== this._room) {
      const prev = this._room; this._room = room.id;
      RT.hud.roomName(room.name); QUEST.ambience(room);
      if (room.id === 'study' && QUEST.phase === 'k4f') QUEST.enterBossRoom();
      if (prev && MAP.room(prev) && MAP.room(prev).door && room.type === 'corridor' && Math.random() < C.FLYBY) RT.voland.flyby();
    }
    if (this.bursting) this.flashCharge = Math.min(C.FLASH_MAX, this.flashCharge + dt);
    if (this.flashCd > 0) this.flashCd = Math.max(0, this.flashCd - dt);
    if (this.held) { const dir = RT.cam.getDirection(B.Axis.Z); this.held.x = this.x + dir.x * 1.6; this.held.z = this.z + dir.z * 1.6; this.held.y = RT.camPos.y - .3; this.held.mesh.position.set(this.held.x, this.held.y, this.held.z); }
    this.health.update(dt);
    this.aimTarget = this.aim();
    const f2 = MAP.room('foyer');
    if (WORLD.exitDoor.state === 'open' && this.z > (f2.z + f2.d) * S + .8 && Math.abs(this.x - WORLD.exitDoor.x) < EXITW) QUEST.win();
  },
  camera(dt) {
    const eye = lerp(EYE, EYE_CROUCH, this.crouchK);
    const amp = this._moving ? (this.running ? .05 : .032) * (1 - this.crouchK * .5) : 0;
    const y = eye + Math.sin(this.bob * 2) * amp + Math.sin(this.breath) * .01;
    if (RT.mode === 'dead') { const k = clamp(QUEST.deathT / C.DEATH.fall, 0, 1); RT.cam.position.set(this.x, lerp(y, .4, easeIn(k)), this.z); RT.cam.rotation.set(RT.pitch * (1 - k), RT.yaw, k * Math.PI / 2); }
    else if (RT.mode === 'portal' && WORLD.painting) { const p = WORLD.painting, k = easeIn(clamp(QUEST.portalT / 2.5, 0, 1)); RT.cam.position.set(lerp(this.x, p.x, k), lerp(y, p.y, k), lerp(this.z, p.z + .6, k)); RT.cam.rotation.set(0, Math.atan2(p.x - this.x, p.z - this.z), k * 2); RT.cam.fov = lerp(.9, 1.6, k); }
    else {
      const roll = this._moving ? Math.sin(this.bob) * .008 * (this.running ? 1.6 : 1) : 0;
      RT.cam.position.set(this.x, y, this.z);
      RT.cam.rotation.set(RT.pitch, RT.yaw, roll + (RT.shake > 0 ? Math.sin(performance.now() * .05) * .012 * RT.shake : 0));
      RT.cam.fov = lerp(RT.cam.fov, this.running && this._moving ? 1.0 : .9, dt * 4);
    }
    RT.camPos = { x: RT.cam.position.x, y: RT.cam.position.y, z: RT.cam.position.z };
    if (RT.shake > 0) RT.shake = Math.max(0, RT.shake - dt * 1.8);
  }
};

// ================= VOLAND =================
const VOLAND = {
  spawned: false, mode: 'dormant', x: 0, z: 0, hp: C.BOSS.hp, mesh: null,
  target: null, path: null, pathI: 0, stateT: 0, blindT: 0, scareCd: 6, losT: 0, corner: null, stuckT: 0, fireCd: 3, dashCd: 0, flybyEnt: null, peekEnt: null, _pathTo: null,
  init() {
    const W = MAT.W, g = new B.TransformNode('voland', RT.scene);
    WORLD.cyl('vC', 2.6, .7, 1.6, W.dark, 0, 1.3, 0, g, 14);
    WORLD.sph('vH', .76, W.paper, 0, 2.75, 0, g);
    WORLD.cyl('vT', .5, .55, .6, W.dark, 0, 3.2, 0, g, 14);
    WORLD.sph('vE1', .13, W.eye, -.16, 2.8, .33, g);
    WORLD.sph('vE2', .13, W.eye, .16, 2.8, .33, g);
    g.setEnabled(false); this.mesh = g;
    if (WORLD.glow) for (const m of g.getChildMeshes()) if (m.material === W.eye) WORLD.glow.addIncludedOnlyMesh(m);
  },
  spawn() { const f = NAV.farthest({ x: PLAYER.x, z: PLAYER.z }); this.x = f.x; this.z = f.z; this.spawned = true; this.mode = 'roam'; this.mesh.setEnabled(true); this.sync(); AU.play('scary_1', { vol: 1, reverb: true }); HAP.scare(1); RT.hud.gbPing('СИГНАЛ: ДВИЖЕНИЕ'); },
  despawn() { this.spawned = false; this.mode = 'dormant'; this.mesh.setEnabled(false); AU.stopLoop('chase', 1); AU.vanish({ x: this.x, z: this.z }); },
  sync() { this.mesh.position.set(this.x, Math.sin(performance.now() * .002) * .08, this.z); this.mesh.rotation.y = Math.atan2(PLAYER.x - this.x, PLAYER.z - this.z); this.mesh.setEnabled(this.spawned); },
  hear(x, z, r) {
    if (!this.spawned || this.mode === 'boss' || this.blindT > 0 || this.mode === 'chase') return;
    if (d2(x, z, this.x, this.z) > r * RT.diff.hear) return;
    this.target = { x, z }; this.mode = 'investigate'; this.stateT = 0; this.path = null;
  },
  blind(t) { if (!this.spawned) return; this.blindT = t; this.mode = 'blind'; this.corner = null; this.target = null; this.path = null; AU.stopLoop('chase', .5); AU.play(pick(['voland_hit_1', 'voland_hit_2']), { pos: { x: this.x, z: this.z }, vol: .9 }); HAP.bossHit(); },
  hit(dmg) {
    this.hp = Math.max(0, this.hp - dmg);
    AU.play(pick(['voland_hit_1', 'voland_hit_2']), { pos: { x: this.x, z: this.z }, vol: 1 });
    HAP.bossHit(); RT.shake = Math.max(RT.shake, .4); RT.stats.hits++;
    this.x += rnd(-1.5, 1.5); this.z += rnd(-1.5, 1.5);
    if (this.hp <= 0) QUEST.bossDefeated(); else QUEST.bossMusic();
  },
  here() { const r = NAV.roomAt(this.x, this.z); return r ? r.id : 'corS'; },
  passAI(id) { const d = WORLD.doors.get(id); return !!d && (d.state === 'open' || d.state === 'closed'); },
  goTo(tx, tz, speed, dt) {
    const from = this.here(), tr = NAV.roomAt(tx, tz);
    const targetRoom = tr ? tr.id : null;
    if (!this.path || this._pathTo !== targetRoom) { this._pathTo = targetRoom; this.path = targetRoom ? ADJ.path(from, targetRoom, id => this.passAI(id), true) : null; this.pathI = 0; }
    let wx = tx, wz = tz;
    if (this.path && this.pathI < this.path.length) {
      const rr = MAP.room(this.path[this.pathI]);
      if (rr) { const c = WORLD.center(rr); wx = c.x; wz = c.z; }
      if (d2(this.x, this.z, wx, wz) < 1.7) this.pathI++;
    }
    const dx = wx - this.x, dz = wz - this.z, d = Math.hypot(dx, dz);
    if (d < .4) return true;
    const vx = dx / d * speed * dt, vz = dz / d * speed * dt;
    let moved = false;
    if (NAV.canStand(this.x + vx, this.z, .45)) { this.x += vx; moved = true; }
    if (NAV.canStand(this.x, this.z + vz, .45)) { this.z += vz; moved = true; }
    if (!moved) {
      for (const dr of WORLD.doors.values()) if (dr.state === 'closed' && d2(this.x, this.z, dr.cx, dr.cz) < 2.6) { QUEST.setDoor(dr, 'open', true); this.path = null; break; }
      this.stuckT += dt; if (this.stuckT > 2) { this.path = null; this.stuckT = 0; this.target = NAV.randomWalkable(); }
    } else this.stuckT = 0;
    return false;
  },
  update(dt) {
    if (this.flybyEnt) this.updFlyby(dt);
    if (this.peekEnt) this.updPeek(dt);
    if (!this.spawned) return;
    this.stateT += dt;
    const p = { x: PLAYER.x, z: PLAYER.z }, me = { x: this.x, z: this.z };
    const dist = d2(this.x, this.z, PLAYER.x, PLAYER.z);
    const see = NAV.los(me, p) && dist < (this.mode === 'boss' ? C.BOSS.seeRange : 14);
    if (this.blindT > 0) { this.blindT -= dt; this.sync(); if (this.blindT <= 0) { this.mode = QUEST.phase === 'boss' ? 'boss' : 'roam'; this.target = null; } return; }
    if (this.mode === 'boss') { this.updBoss(dt, see, dist); this.sync(); return; }
    this.scareCd -= dt;
    if (this.scareCd <= 0 && RT.mode === 'play') { this.scareCd = rnd(C.SCARE_CD[0], C.SCARE_CD[1]); this.scare(p, dist); }
    if (this.mode === 'roam') {
      if (!this.target || this.stateT > 12) { this.target = Math.random() < .55 ? { x: PLAYER.x + rnd(-9, 9), z: PLAYER.z + rnd(-9, 9) } : NAV.randomWalkable(); this.stateT = 0; this.path = null; }
      if (see && dist < 13 && PLAYER.crouchK < .5) { this.mode = 'chase'; this.stateT = 0; this.path = null; AU.loop('chase', 'chase', { vol: .75, bus: 'music' }); PLAYER.health.scare(1); }
      else if (this.goTo(this.target.x, this.target.z, 2.4 * RT.diff.spd, dt)) this.target = null;
    } else if (this.mode === 'investigate') {
      if (see && dist < 13) { this.mode = 'chase'; this.stateT = 0; this.path = null; AU.loop('chase', 'chase', { vol: .75, bus: 'music' }); PLAYER.health.scare(1); }
      else if (!this.target || this.goTo(this.target.x, this.target.z, 3.2 * RT.diff.spd, dt) || this.stateT > 12) { this.mode = 'roam'; this.target = null; }
    } else if (this.mode === 'chase') {
      if (see) { this.corner = { x: PLAYER.x, z: PLAYER.z }; this.losT = 0; this.goTo(PLAYER.x, PLAYER.z, 4.6 * RT.diff.spd, dt); }
      else {
        this.losT += dt;
        if (this.corner) { if (this.goTo(this.corner.x, this.corner.z, 4.2 * RT.diff.spd, dt)) { this.corner = null; this.mode = 'investigate'; this.target = NAV.randomWalkable(); AU.stopLoop('chase', 1); } }
        else { this.mode = 'investigate'; AU.stopLoop('chase', 1); }
        if (this.losT > 8) { this.mode = 'roam'; this.corner = null; AU.stopLoop('chase', 1); }
      }
      if (dist < 1.9 && this.dashCd <= 0) { this.dashCd = 2; PLAYER.health.damage(Math.round(12 * RT.diff.dmg)); PLAYER.health.scare(2); RT.shake = 1; }
    }
    if (this.dashCd > 0) this.dashCd -= dt;
    if (Math.random() < dt * .2) { const near = WORLD.movables.find(m => !m.fallen && d2(m.x, m.z, this.x, this.z) < 2.5); if (near) NAV.knock(near); }
    this.sync();
  },
  updBoss(dt, see, dist) {
    if (see) { QUEST.bossMusic(); this.goTo(PLAYER.x, PLAYER.z, 3.4 * RT.diff.spd, dt); }
    else {
      if (AU.musId !== 'boss_search') AU.music('boss_search', .8, 1.2);
      if (!this.target || this.stateT > 8) { this.target = { x: PLAYER.x + rnd(-6, 6), z: PLAYER.z + rnd(-6, 6) }; this.stateT = 0; this.path = null; }
      this.goTo(this.target.x, this.target.z, 2.6 * RT.diff.spd, dt);
    }
    this.fireCd -= dt;
    if (see && this.fireCd <= 0 && dist > 3) { this.fireCd = rnd(C.BOSS.fireCd[0], C.BOSS.fireCd[1]); this.fireball(); }
    if (dist < 2.1 && this.dashCd <= 0) { this.dashCd = 2.2; PLAYER.health.damage(Math.round(14 * RT.diff.dmg)); PLAYER.health.scare(2); RT.shake = 1; }
    if (this.dashCd > 0) this.dashCd -= dt;
  },
  fireball() {
    const m = WORLD.sph('fireball', .55, MAT.W.flame, this.x, 2.2, this.z);
    if (WORLD.glow) WORLD.glow.addIncludedOnlyMesh(m);
    const dx = PLAYER.x - this.x, dz = PLAYER.z - this.z, d = Math.hypot(dx, dz) || 1;
    const pr = { x: this.x, y: 2.2, z: this.z, vx: dx / d * 11, vz: dz / d * 11, vy: (RT.camPos.y - 2.2) / (d / 11), t: 0, mesh: m, snd: null };
    pr.snd = AU.play(pick(['projectile_fly_1', 'projectile_fly_2', 'projectile_fly_3']), { vol: .7, pos: { x: this.x, z: this.z }, loop: true, tag: 'proj' + WORLD.projectiles.length });
    WORLD.projectiles.push(pr);
    AU.play('throw', { vol: .5, pos: { x: this.x, z: this.z } });
  },
  scare(p, dist) {
    const roll = Math.random();
    if (roll < .3 && dist > 5) { const bx = p.x - Math.sin(RT.yaw) * 2.2, bz = p.z - Math.cos(RT.yaw) * 2.2; if (NAV.canStand(bx, bz, .4)) { this.peekEnt = { type: 'back', x: bx, z: bz, t: 0 }; AU.scary({ x: bx, z: bz }, .5); } }
    else if (roll < .5) { const t = NAV.randomWalkable(); this.peekEnt = { type: 'peek', x: t.x, z: t.z, t: 0 }; }
    else if (roll < .78) AU.play(pick(['fall', 'crash', 'break_1']), { pos: { x: p.x + rnd(-8, 8), z: p.z + rnd(-8, 8) }, vol: .7, reverb: true });
    else if (dist < 12) { PLAYER.health.scare(2); AU.scary({ x: p.x, z: p.z }, 1); AU.laugh(); }
  },
  doorPeek(d) {
    if (!this.spawned || Math.random() > .35) return;
    this.peekEnt = { type: 'door', x: d.cx, z: d.cz, t: 0 };
    RT.later(() => { if (this.peekEnt && this.peekEnt.type === 'door') { this.peekEnt = null; AU.vanish({ x: d.cx, z: d.cz }); PLAYER.health.scare(1); this.sync(); } }, 450);
  },
  flyby() {
    if (!this.spawned || this.mode === 'boss') return;
    const dir = Math.random() < .5 ? 1 : -1;
    this.flybyEnt = { x: PLAYER.x + Math.sin(RT.yaw) * 2, z: PLAYER.z + Math.cos(RT.yaw) * 2, dx: Math.cos(RT.yaw) * dir, dz: -Math.sin(RT.yaw) * dir, t: 0 };
    AU.play('suck_loop', { vol: .35, pos: { x: PLAYER.x, z: PLAYER.z }, cutTo: .6 });
  },
  updFlyby(dt) { const f = this.flybyEnt; f.t += dt; f.x += f.dx * 26 * dt; f.z += f.dz * 26 * dt; this.mesh.setEnabled(true); this.mesh.position.set(f.x, 0, f.z); if (f.t > .7 || !NAV.canStand(f.x, f.z, .3)) { this.flybyEnt = null; this.sync(); } },
  updPeek(dt) {
    const pk = this.peekEnt; pk.t += dt;
    if (pk.type === 'back') {
      const ang = Math.atan2(pk.x - PLAYER.x, pk.z - PLAYER.z) - RT.yaw;
      if (Math.cos(ang) > .3) { this.peekEnt = null; AU.vanish(pk); PLAYER.health.scare(1); this.sync(); return; }
      this.mesh.setEnabled(true); this.mesh.position.set(pk.x, 0, pk.z);
      if (pk.t > 4) { this.peekEnt = null; this.sync(); }
    } else if (pk.type === 'peek') {
      this.mesh.setEnabled(true); this.mesh.position.set(pk.x, 0, pk.z);
      if (pk.t > 2.5) { this.peekEnt = null; AU.vanish(pk); this.sync(); }
    } else { this.mesh.setEnabled(true); this.mesh.position.set(pk.x, 0, pk.z); }
  }
};

// ================= QUEST =================
const QUEST = {
  phase: 'explore', startT: C.START_TIMER, scaryT: 8, thunderT: 35, deathT: 0, winT: 0, portalT: 0,
  dlgIdx: 0, dlgChar: 0, dlgT: 0, unlockStage: 0, unlockT: 0, _fd: false, _rs: false, _warn: false, _portalDone: false,
  init(resume) {
    if (resume) { this.phase = RT.save.phase || 'hunt'; this.startT = RT.save.startT || 0; }
    else { this.phase = 'explore'; this.startT = C.START_TIMER; }
    this.scaryT = rnd(C.SCARY[0], C.SCARY[1]); this.thunderT = rnd(C.THUNDER[0], C.THUNDER[1]);
  },
  update(dt) {
    if (RT.mode === 'dead') { this.updDeath(dt); return; }
    if (RT.mode === 'won') { this.updWin(dt); return; }
    if (RT.mode === 'portal') { this.updPortal(dt); return; }
    if (RT.mode === 'dialogue') { this.updDialogue(dt); return; }
    if (RT.mode !== 'play') return;
    if (this.phase === 'explore' && !VOLAND.spawned) {
      this.startT -= dt;
      if (this.startT <= 3 && !this._warn) { this._warn = true; AU.stopMusic(2.5); }
      if (this.startT <= 0) { this.phase = 'hunt'; VOLAND.spawn(); }
    }
    this.scaryT -= dt;
    if (this.scaryT <= 0) { this.scaryT = rnd(C.SCARY[0], C.SCARY[1]); AU.scary({ x: PLAYER.x + rnd(-10, 10), z: PLAYER.z + rnd(-10, 10) }, rnd(.5, .85)); }
    this.thunderT -= dt;
    if (this.thunderT <= 0) { this.thunderT = rnd(C.THUNDER[0], C.THUNDER[1]); AU.thunder(); WORLD.lightning(); HAP.thunder(); }
    if (WORLD.exitDoor.state === 'unlocking') this.updUnlock(dt);
  },
  ambience(room) {
    AU.stopLoopsExcept(['chase', 'gramo'], .8);
    const pos = { x: (room.x + room.w / 2) * S, z: (room.z + room.d / 2) * S };
    if (room.type === 'hall' || room.type === 'corridor') AU.loop('wind_hall_' + rndI(1, 4), 'amb', { vol: .26, pos, range: 32 });
    else if (room.outdoor) AU.loop('wind_' + rndI(1, 4), 'amb', { vol: .3, pos, range: 32 });
    else if (room.type === 'dining') AU.loop('noise', 'amb', { vol: .2, pos, range: 32 });
  },
  setDoor(d, state, byAI) {
    d.state = state; d.target = state === 'open' ? 1.85 : 0;
    AU.play(state === 'open' ? 'door_open_1' : pick(['door_close_1', 'door_close_2']), { pos: { x: d.cx, z: d.cz }, vol: byAI ? .6 : .85 });
    if (!byAI) { RT.noise(d.cx, d.cz, C.HEAR.door); HAP.door(); }
  },
  useDoor(d) {
    if (d.gate === 'k4f' && !RT.stats.k4f) { d.rattle = .22; AU.play('door_locked_2', { pos: { x: d.cx, z: d.cz }, vol: .85 }); HAP.buzz([15, 30, 15], .5); return; }
    if (d.state === 'open') { this.setDoor(d, 'closed'); return; }
    if (d.state === 'closed' || d.state === 'boss') { this.setDoor(d, 'open'); VOLAND.doorPeek(d); return; }
    if (d.state === 'locked') {
      if (RT.stats.keys > 0) {
        RT.stats.keys--; AU.play('keys_take', { vol: .85, pos: { x: d.cx, z: d.cz } });
        RT.later(() => { this.setDoor(d, 'open'); RT.stats.doors++; RT.hud.gbPing('ДВЕРЬ ' + RT.stats.doors + '/15'); this.checkDoors(); }, 400);
      } else { d.rattle = .22; AU.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: { x: d.cx, z: d.cz }, vol: .85 }); HAP.buzz([15, 30, 15], .6); }
      return;
    }
    d.rattle = .22; AU.play('door_locked_2', { pos: { x: d.cx, z: d.cz }, vol: .85 }); HAP.buzz([15, 30, 15], .5);
  },
  checkDoors() {
    if (RT.stats.doors >= 15 && !RT.stats.k4f) {
      RT.stats.k4f = true; this.phase = 'k4f';
      AU.play('puzzle_solved', { vol: 1 }); RT.later(() => AU.play('key_show', { vol: 1 }), 600);
      VOLAND.despawn(); RT.hud.gbPing('КЛЮЧ МАСТЕРСКОЙ'); HAP.win(); SAVE.write(Game1.snapshot());
    }
  },
  openContainer(c, silent) {
    if (c.opened) return; c.opened = true; c.anim = silent ? 'open' : 'wobble'; c.animT = 0;
    if (!silent) { AU.play('door_open_1', { pos: { x: c.x, z: c.z }, vol: .4 }); RT.noise(c.x, c.z, C.HEAR.loot); HAP.tap(); }
    SAVE.write(Game1.snapshot());
  },
  spawnLoot(c) {
    c.spawned = true; const roll = c.roll; if (!roll || roll.kind === 'none') return;
    const y = c.y + .5;
    if (roll.kind === 'coin') { const count = clamp(Math.round(roll.n / 6), 5, 18); WORLD.coinStreams.push({ x: c.x, y, z: c.z, left: count, value: Math.ceil(roll.n / count), t: 0, next: 0 }); AU.play('coin', { pos: { x: c.x, z: c.z }, vol: .6 }); }
    else if (roll.kind === 'heart') { WORLD.spawnPickup('heart', roll.n, c.x, y, c.z, true); AU.play('heart_appear', { pos: { x: c.x, z: c.z }, vol: .75 }); }
    else if (roll.kind === 'key') { WORLD.spawnPickup('key', 1, c.x, y, c.z, true); AU.play(pick(['key_drop_1', 'key_drop_2']), { pos: { x: c.x, z: c.z }, vol: .85 }); RT.hud.gbPing('КЛЮЧ ОБНАРУЖЕН'); }
    SAVE.write(Game1.snapshot());
  },
  collect(pk) {
    if (pk.taken) return; pk.taken = true; pk.mesh.setEnabled(false);
    if (pk.kind === 'coin') { RT.stats.coins += pk.n; AU.coinTick({ x: pk.x, z: pk.z }); HAP.tap(); }
    else if (pk.kind === 'heart') PLAYER.health.heal(pk.n);
    else if (pk.kind === 'key') { RT.stats.keys++; AU.play(pick(['key_take_1', 'key_take_2']), { vol: .9, pos: RT.camPos }); RT.hud.gbPing('КЛЮЧ +1'); HAP.action(); }
    else if (pk.kind === 'exitkey') { RT.stats.exitKey = true; AU.play(pick(['key_exit_take_1', 'key_exit_take_2']), { vol: 1, pos: RT.camPos }); RT.hud.gbPing('КЛЮЧ ВЫХОДА'); HAP.win(); }
    SAVE.write(Game1.snapshot());
  },
  enterBossRoom() {
    if (this.phase !== 'k4f') return;
    this.phase = 'dialogue'; RT.mode = 'dialogue';
    const c = WORLD.center(MAP.room('study'));
    VOLAND.spawned = true; VOLAND.mode = 'boss'; VOLAND.x = c.x; VOLAND.z = c.z - 2;
    VOLAND.mesh.setEnabled(true); VOLAND.sync();
    AU.music('boss_talk', .8, 1);
    this.dlgIdx = 0; this.dlgChar = 0; this.dlgT = 0;
    RT.hud.showDialogue(DIALOGUE[0].who, ''); AU.laugh();
  },
  updDialogue(dt) {
    const line = DIALOGUE[this.dlgIdx]; if (!line) return;
    this.dlgT += dt;
    if (this.dlgChar < line.text.length && this.dlgT > .035) { this.dlgT = 0; this.dlgChar++; if (this.dlgChar % 3 === 0) AU.blip(); RT.hud.setDialogueText(line.text.slice(0, this.dlgChar)); }
    VOLAND.sync();
  },
  advanceDialogue() {
    const line = DIALOGUE[this.dlgIdx]; if (!line) return;
    if (this.dlgChar < line.text.length) { this.dlgChar = line.text.length; RT.hud.setDialogueText(line.text); return; }
    this.dlgIdx++;
    if (this.dlgIdx >= DIALOGUE.length) { this.startPortal(); return; }
    this.dlgChar = 0; this.dlgT = 0;
    RT.hud.showDialogue(DIALOGUE[this.dlgIdx].who, ''); AU.blip();
  },
  startPortal() { RT.mode = 'portal'; this.portalT = 0; this.phase = 'portal'; RT.hud.hideDialogue(); AU.stopMusic(1); AU.loop('suck_loop', 'suck', { vol: .85 }); },
  updPortal(dt) {
    this.portalT += dt;
    if (this.portalT >= 2.5 && !this._portalDone) {
      this._portalDone = true;
      AU.stopLoop('suck', .3); AU.play('boss_portal', { vol: 1 });
      RT.hud.white(1, .4);
      RT.later(() => {
        for (const d of WORLD.doors.values()) if (d.role !== 'boss') { d.state = 'sealed'; d.target = 0; }
        WORLD.exitDoor.state = 'chained';
        PLAYER.x = MAP.spawn.x * S; PLAYER.z = MAP.spawn.z * S; RT.yaw = Math.PI; PLAYER._room = null;
        WORLD.spawnThrowables();
        const f = NAV.farthest({ x: PLAYER.x, z: PLAYER.z });
        VOLAND.x = f.x; VOLAND.z = f.z; VOLAND.mode = 'boss'; VOLAND.hp = C.BOSS.hp; VOLAND.spawned = true;
        this.phase = 'boss'; RT.mode = 'play';
        AU.music('boss_search', .85, 1.5);
        RT.hud.white(0, 1.2); RT.hud.gbPing('УГРОЗА: ВОЛАНД');
        SAVE.write(Game1.snapshot());
      }, 500);
    }
  },
  bossMusic() { AU.music(VOLAND.hp >= 70 ? 'boss_phase_3' : VOLAND.hp >= 40 ? 'boss_phase_2' : 'boss_phase_1', .85, 1.2); },
  bossDefeated() {
    this.phase = 'exit';
    AU.stopMusic(1); AU.play('boss_defeated', { vol: 1, reverb: true });
    VOLAND.mesh.setEnabled(false); VOLAND.spawned = false; VOLAND.mode = 'dormant';
    RT.stats.boss = true; HAP.win();
    RT.later(() => { AU.play('key_appear', { vol: 1, reverb: true }); WORLD.spawnPickup('exitkey', 1, VOLAND.x, 1, VOLAND.z, false); RT.hud.gbPing('КЛЮЧ ВЫХОДА'); }, 1200);
    SAVE.write(Game1.snapshot());
  },
  useExit() {
    const e = WORLD.exitDoor;
    if (e.state === 'ready') { e.state = 'open'; AU.play('door_open_1', { vol: 1, pos: { x: e.x, z: e.z } }); AU.play('lock_open', { vol: .8, pos: { x: e.x, z: e.z } }); e.light.intensity = 3.5; e.glowPlane.visibility = .75; RT.hud.white(.4, 1.5); return; }
    if (e.state === 'chained' && RT.stats.exitKey) { e.state = 'unlocking'; this.unlockStage = 0; this.unlockT = 0; AU.play('key_show', { vol: 1, pos: { x: e.x, z: e.z } }); return; }
    if (e.state === 'chained') AU.play('door_locked_3', { vol: .85, pos: { x: e.x, z: e.z } });
  },
  updUnlock(dt) {
    const e = WORLD.exitDoor; this.unlockT += dt;
    const d1 = AU.dur('door_unlock_1') || 2.5, d2v = AU.dur('door_unlock_2') || 2, d3 = AU.dur('door_unlock_3') || .6;
    if (this.unlockStage === 0) {
      if (this.unlockT <= dt * 1.5) AU.play('door_unlock_1', { vol: 1, pos: { x: e.x, z: e.z } });
      e.chains[0].position.x = EXITW / 2 + Math.sin(performance.now() * .04) * .1;
      if (this.unlockT >= d1) { this.unlockStage = 1; this.unlockT = 0; e.chains[0].setEnabled(false); AU.play('door_unlock_2', { vol: 1, pos: { x: e.x, z: e.z } }); HAP.door(); }
    } else if (this.unlockStage === 1) {
      for (let i = 1; i < 3; i++) e.chains[i].scaling.setAll(Math.max(.01, 1 - this.unlockT / d2v));
      if (this.unlockT >= d2v) { this.unlockStage = 2; this.unlockT = 0; e.chains.forEach(c => c.setEnabled(false)); AU.play('door_unlock_3', { vol: 1, pos: { x: e.x, z: e.z } }); }
    } else {
      e.lock.rotation.z = Math.min(1.2, this.unlockT * 3);
      if (this.unlockT >= d3) { e.state = 'ready'; e.lock.setEnabled(false); RT.hud.gbPing('ВЫХОД ГОТОВ'); HAP.action(); }
    }
  },
  die() {
    if (RT.over) return; RT.over = true; RT.mode = 'dead'; this.deathT = 0; this._fd = false; this._rs = false;
    AU.stopMusic(.5); AU.stopLoopsExcept([], .5); HAP.death();
    RT.later(() => { AU.music('lose_theme', 1, .3); RT.hud.showDeath(); RT.container.style.transition = 'filter ' + C.DEATH.gray + 's ease'; RT.container.style.filter = 'grayscale(1) brightness(.55) contrast(1.1)'; }, C.DEATH.musicAt * 1000);
  },
  updDeath(dt) {
    this.deathT += dt;
    const dur = AU.dur('lose_theme') || 3;
    const fadeAt = C.DEATH.musicAt + Math.max(1.5, dur - C.DEATH.fade);
    if (!this._fd && this.deathT >= fadeAt) { this._fd = true; RT.hud.fade(1, C.DEATH.fade); }
    if (!this._rs && this.deathT >= fadeAt + C.DEATH.fade) { this._rs = true; this.results(false); }
  },
  win() { if (RT.over) return; RT.over = true; RT.mode = 'won'; this.winT = 0; this._fd = false; this._rs = false; AU.stopMusic(.5); AU.stopLoopsExcept([], .5); AU.music('win_theme', 1, .5); HAP.win(); RT.hud.white(1, 1.5); },
  updWin(dt) { this.winT += dt; if (!this._fd && this.winT >= 4) { this._fd = true; RT.hud.fade(1, 2); } if (!this._rs && this.winT >= 6) { this._rs = true; this.results(true); } },
  results(won) { SAVE.bankAdd(RT.stats.coins); SAVE.clear(); AU.stopMusic(.5); AU.music(won ? 'win_results' : 'lose_results', .85, .8); RT.hud.showResults(won); }
};

// ================= ТУННЕЛЬ ЗАГРУЗКИ =================
function createTunnel(cv) {
  const gl = guard(() => cv.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' }), 'gl');
  if (!gl) return null;
  const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const FS = 'precision highp float;varying vec2 uv;uniform vec2 R;uniform float T;uniform float B;uniform float E;' +
    'float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}' +
    'void main(){vec2 q=(uv-.5);q.x*=R.x/max(R.y,1.);float r=length(q);float a=atan(q.y,q.x);' +
    'float sp=T*(1.2+B*3.0);float tun=fract(1.0/max(r,.06)*.35-sp*.25);' +
    'float rings=smoothstep(.0,.5,tun)*smoothstep(1.,.5,tun);' +
    'float spokes=pow(abs(sin(a*6.0+sp*.4)),8.0);' +
    'vec3 col=mix(vec3(.05,.02,.08),vec3(.35,.06,.10),rings*.7+spokes*.25);' +
    'col+=vec3(.6,.12,.14)*pow(max(0.,1.-r*1.6),3.0)*.6;' +
    'col*=smoothstep(1.1,.25,r);col+=hs(uv*R+T)*.03;' +
    'col=mix(col,vec3(.45,.02,.02),E*.6);gl_FragColor=vec4(col,1.);}';
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { gl.deleteShader(o); return null; } return o; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(pr, 'R'), uT = gl.getUniformLocation(pr, 'T'), uB = gl.getUniformLocation(pr, 'B'), uE = gl.getUniformLocation(pr, 'E');
  let on = false, raf = 0, t0 = performance.now(), last = 0, boost = 0, err = 0;
  const loop = now => {
    if (!on) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 33) return; last = now;
    const w = Math.max(240, innerWidth), h = Math.max(160, innerHeight);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, (now - t0) / 1000); gl.uniform1f(uB, boost); gl.uniform1f(uE, err);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };
  return {
    start() { on = true; t0 = performance.now(); raf = requestAnimationFrame(loop); },
    stop() { on = false; cancelAnimationFrame(raf); guard(() => { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }, 'lose'); },
    boost() { boost = 1; }, setError(v) { err = v ? 1 : 0; }
  };
}

// ================= HUD =================
const HUD = {
  el: {}, gb: { mode: 'boot', menuIdx: 0, t: 0, msg: '', msgT: 0 }, tunnel: null, tunnelCv: null,
  build() {
    const gbSrc = (window.GameAssets && window.GameAssets.gameboy) || './Текстуры/gameboy/gameboy.png';
    const hbSrc = (window.GameAssets && window.GameAssets.health_bg) || './Текстуры/Здоровье/Здоровье фон.png';
    const hfSrc = (window.GameAssets && window.GameAssets.health) || './Текстуры/Здоровье/Здоровье.png';
    RT.container.innerHTML =
'<div class="g1-hud" id="g1-hud">' +
  '<div class="g1-look" id="g1-look"></div>' +
  '<div class="g1-vig"></div><div class="g1-dmg" id="g1-dmg"></div>' +
  '<div class="g1-room" id="g1-room"></div><div class="g1-obj" id="g1-obj"></div>' +
  '<button class="g1-icon g1-pausebtn" id="g1-pause">II</button>' +
  '<div class="g1-health"><img class="g1-health__bg" src="' + hbSrc + '" alt="">' +
    '<div class="g1-health__fgwrap" id="g1-hwrap"><img class="g1-health__fg" src="' + hfSrc + '" alt=""></div>' +
    '<div class="g1-health__num" id="g1-hnum">100</div></div>' +
  '<div class="g1-joy" id="g1-joy"><div class="g1-joy__base"></div><div class="g1-joy__knob" id="g1-joyknob"></div></div>' +
  '<div class="g1-peek" id="g1-peek"><img src="' + gbSrc + '" alt=""><canvas id="g1-pkscreen" width="160" height="144"></canvas></div>' +
  '<div class="g1-gbback" id="g1-gbback"></div>' +
  '<div class="g1-gbfull" id="g1-gbfull"><img class="g1-gb__img" src="' + gbSrc + '" alt="">' +
    '<canvas class="g1-gb__screen" id="g1-gbscreen" width="160" height="144"></canvas>' +
    '<div class="g1-gb__btn" data-gb="up" style="left:21%;top:56.5%;width:14%;height:8%"></div>' +
    '<div class="g1-gb__btn" data-gb="down" style="left:21%;top:70%;width:14%;height:8%"></div>' +
    '<div class="g1-gb__btn" data-gb="left" style="left:13%;top:62%;width:10%;height:9%"></div>' +
    '<div class="g1-gb__btn" data-gb="right" style="left:33%;top:62%;width:10%;height:9%"></div>' +
    '<div class="g1-gb__btn" data-gb="a" style="left:70%;top:58%;width:12%;height:8.5%;border-radius:50%"></div>' +
    '<div class="g1-gb__btn" data-gb="b" style="left:57%;top:61%;width:12%;height:8.5%;border-radius:50%"></div>' +
    '<div class="g1-gb__btn" data-gb="select" style="left:41%;top:77.5%;width:10%;height:4.5%"></div>' +
    '<div class="g1-gb__btn" data-gb="start" style="left:52%;top:77.5%;width:10%;height:4.5%"></div></div>' +
  '<div class="g1-cross" id="g1-cross"><div class="g1-cross__ring"></div><div class="g1-cross__dot"></div><div class="g1-cross__lbl" id="g1-lbl"></div></div>' +
  '<button class="g1-btn g1-btn--act" id="g1-act"><span>✋</span></button>' +
  '<button class="g1-btn g1-btn--dlg" id="g1-dlg"><span>💬</span></button>' +
  '<button class="g1-btn g1-btn--flash on" id="g1-flash"><span>🔦</span></button>' +
  '<button class="g1-btn g1-btn--crouch" id="g1-crouch"><span>🧎</span></button>' +
  '<button class="g1-btn g1-btn--run" id="g1-run"><span>🏃</span></button>' +
  '<button class="g1-btn g1-btn--burst" id="g1-burst"><span>⚡</span><div class="g1-cd" id="g1-bcd"></div></button>' +
  '<div class="g1-charge" id="g1-charge"><i id="g1-chargebar"></i></div>' +
  '<div class="g1-dlgbox" id="g1-dlgbox"><div class="who" id="g1-dwho"></div><div class="txt" id="g1-dtxt"></div></div>' +
  '<div class="g1-lose" id="g1-lose"></div><div class="g1-fade" id="g1-fade"></div><div class="g1-white" id="g1-white"></div>' +
  '<div class="g1-modal" id="g1-modal"><div class="g1-modal__card" id="g1-mcard"></div></div>' +
  '<div class="g1-res" id="g1-res"></div>' +
'</div><style>' + this.css() + '</style>';
    const ids = ['hud', 'dmg', 'room', 'obj', 'pause', 'hwrap', 'hnum', 'peek', 'pkscreen', 'gbback', 'gbfull', 'gbscreen', 'cross', 'lbl', 'look', 'joy', 'joyknob', 'act', 'dlg', 'flash', 'crouch', 'run', 'burst', 'bcd', 'charge', 'chargebar', 'dlgbox', 'dwho', 'dtxt', 'lose', 'fade', 'white', 'modal', 'mcard', 'res'];
    for (const id of ids) this.el[id] = $id('g1-' + id);
    this.el.joyKnob = this.el.joyknob;
    this.gb.ctx = this.el.gbscreen.getContext('2d');
    this.gb.pctx = this.el.pkscreen.getContext('2d');
    this.el.hud.classList.toggle('is-mobile', RT.isMobile);
    RT.on(this.el.peek, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.gbOpen(); });
    RT.on(this.el.gbback, 'pointerdown', e => { e.stopPropagation(); this.gbClose(); });
    const btns = this.el.gbfull.querySelectorAll('.g1-gb__btn');
    for (const b of btns) RT.on(b, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.gbPress(b.dataset.gb); });
    RT.later(() => { this.gb.mode = 'menu'; }, 2200);
  },
  loadBegin() {
    const ls = $id('loading-screen');
    if (ls) { ls.classList.add('active'); ls.classList.remove('err'); }
    const old = $id('load-gl'); if (old) old.style.display = 'none';
    const l1 = $id('load-line1'), l2 = $id('load-line2'), l3 = $id('load-line3');
    if (l1) l1.textContent = 'Подготовка...'; if (l2) l2.textContent = ''; if (l3) l3.textContent = '';
    const host = ls || RT.container;
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block';
    host.insertBefore(cv, host.firstChild);
    this.tunnelCv = cv;
    this.tunnel = createTunnel(cv);
    if (this.tunnel) this.tunnel.start();
    const id = ['menu_loading', 'menu_titles', 'menu_theme'].find(i => AU.has(i)) || 'menu_titles';
    AU.load(id).then(() => { if (AU.has(id)) AU.music(id, .8, .9); });
  },
  loadStage(t, p) { const l1 = $id('load-line1'), l2 = $id('load-line2'); if (l1) l1.textContent = t; if (l2) l2.textContent = Math.round(p * 100) + '%'; },
  async loadFinish() {
    AU.stopMusic(1.5);
    if (this.tunnel) this.tunnel.boost();
    const wo = $id('white-overlay');
    if (wo) { wo.style.transition = 'opacity 1.5s cubic-bezier(.4,0,.2,1)'; wo.style.opacity = '1'; }
    else this.white(1, 1.5);
    await sleep(1500);
    if (this.tunnel) { this.tunnel.stop(); this.tunnel = null; }
    if (this.tunnelCv) { this.tunnelCv.remove(); this.tunnelCv = null; }
    const ls = $id('loading-screen'); if (ls) ls.classList.remove('active');
    if (wo) { wo.style.transition = 'none'; wo.style.opacity = '0'; } else this.white(0, .8);
  },
  loadError(msg) {
    const ls = $id('loading-screen');
    if (ls) { ls.classList.add('active'); ls.classList.add('err'); }
    if (this.tunnel) this.tunnel.setError(true);
    const l1 = $id('load-line1'), l3 = $id('load-line3');
    if (l1) l1.textContent = 'Ошибка запуска';
    if (l3) l3.textContent = msg;
    AU.stopMusic(1);
    L('load-error', msg, [], null, 'error');
  },
  gbOpen() {
    if (RT.gbhOpen || RT.over || RT.mode !== 'play') return;
    RT.gbhOpen = true; AU.play('btn_select', { vol: .6, space: false }); HAP.tap();
    this.el.peek.classList.add('away'); RT.setSlow(true);
    RT.later(() => { this.el.gbback.classList.add('on'); this.el.gbfull.classList.remove('out'); this.el.gbfull.classList.add('in'); }, C.GBH_AWAY * 1000);
    guard(() => document.exitPointerLock(), 'unlock');
  },
  gbClose() {
    if (!RT.gbhOpen) return;
    RT.gbhOpen = false; AU.play('btn_back', { vol: .6, space: false }); HAP.tap();
    this.el.gbfull.classList.remove('in'); this.el.gbfull.classList.add('out');
    this.el.gbback.classList.remove('on'); RT.setSlow(false);
    RT.later(() => this.el.peek.classList.remove('away'), C.GBH_OUT * 1000);
  },
  gbPress(btn) {
    AU.play('btn_select', { vol: .5, space: false }); HAP.tap();
    const g = this.gb;
    if (btn === 'start') { this.gbClose(); return; }
    if (btn === 'select') { g.mode = g.mode === 'map' ? 'stats' : 'map'; return; }
    if (g.mode === 'menu') {
      if (btn === 'up') g.menuIdx = (g.menuIdx + 2) % 3;
      if (btn === 'down') g.menuIdx = (g.menuIdx + 1) % 3;
      if (btn === 'a') g.mode = ['map', 'stats', 'help'][g.menuIdx];
    } else if (btn === 'b') { g.mode = 'menu'; AU.play('btn_back', { vol: .5, space: false }); }
  },
  gbPing(t) { this.gb.msg = t; this.gb.msgT = 3; AU.play('gameboy_message', { vol: .6, space: false }); },
  renderGb(dt) {
    const c = this.gb.ctx, W = C.GB.W, Hh = C.GB.H, g = this.gb;
    g.t += dt;
    c.fillStyle = '#9bbc0f'; c.fillRect(0, 0, W, Hh);
    c.fillStyle = '#0f380f'; c.font = 'bold 9px monospace';
    if (g.mode === 'boot') { c.font = 'bold 12px monospace'; c.fillText('GAME BOY', 42, 60); c.fillText('HORROR', 52, 76); if (Math.floor(g.t * 2) % 2) c.fillText('>', 76, 100); }
    else if (g.mode === 'menu') {
      c.fillText('= МЕНЮ GBH', 8, 14);
      const items = ['КАРТА', 'СТАТУС', 'ПОМОЩЬ'];
      for (let i = 0; i < 3; i++) { c.fillStyle = i === g.menuIdx ? '#0f380f' : '#306230'; c.fillText((i === g.menuIdx ? '> ' : '  ') + items[i], 12, 40 + i * 18); }
      c.fillStyle = '#306230'; c.fillText('A-выбор START-выход', 8, 132);
    } else if (g.mode === 'map') {
      c.fillText('КАРТА ОСОБНЯКА', 8, 12);
      const rooms = WORLD.rooms;
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const r of rooms) { x0 = Math.min(x0, r.x0); z0 = Math.min(z0, r.z0); x1 = Math.max(x1, r.x1); z1 = Math.max(z1, r.z1); }
      const sc = Math.min((W - 16) / (x1 - x0), (Hh - 32) / (z1 - z0));
      const ox = 8 - x0 * sc, oz = 20 - z0 * sc;
      for (const r of rooms) {
        const d = WORLD.doors.get(r.def.id);
        c.fillStyle = r.def.always ? '#8bac0f' : (d && d.state === 'open' ? '#9bbc0f' : '#306230');
        c.fillRect(r.x0 * sc + ox, r.z0 * sc + oz, (r.x1 - r.x0) * sc, (r.z1 - r.z0) * sc);
      }
      c.strokeStyle = '#0f380f'; c.lineWidth = 1;
      for (const r of rooms) c.strokeRect(r.x0 * sc + ox, r.z0 * sc + oz, (r.x1 - r.x0) * sc, (r.z1 - r.z0) * sc);
      c.fillStyle = Math.floor(g.t * 3) % 2 ? '#0f380f' : '#306230';
      c.beginPath(); c.arc(PLAYER.x * sc + ox, PLAYER.z * sc + oz, 3, 0, 7); c.fill();
      if (VOLAND.spawned && d2(VOLAND.x, VOLAND.z, PLAYER.x, PLAYER.z) < 26) { c.fillStyle = '#0f380f'; c.fillRect(VOLAND.x * sc + ox - 2, VOLAND.z * sc + oz - 2, 4, 4); }
      c.fillStyle = '#306230'; c.fillText('B-назад', 8, 138);
    } else if (g.mode === 'stats') {
      c.fillText('СТАТУС', 8, 14);
      c.fillText('ВРЕМЯ  ' + fmtTime(RT.time), 8, 34);
      c.fillText('ДВЕРИ  ' + RT.stats.doors + '/15', 8, 50);
      c.fillText('МОНЕТЫ ' + RT.stats.coins, 8, 66);
      c.fillText('КЛЮЧИ  ' + RT.stats.keys, 8, 82);
      c.fillText('HP     ' + Math.round(PLAYER.health.hp), 8, 98);
      c.fillText('БАНК   ' + SAVE.bankGet(), 8, 114);
      c.fillStyle = '#306230'; c.fillText('B-назад', 8, 138);
    } else {
      c.fillText('ПОМОЩЬ', 8, 14); c.font = '8px monospace';
      c.fillText('E/рука действие', 8, 34); c.fillText('F фонарь', 8, 48);
      c.fillText('C присед тихо', 8, 62); c.fillText('SHIFT бег шум', 8, 76);
      c.fillText('Q вспышка зажать', 8, 90); c.fillText('TAB GBH', 8, 104);
      c.fillText('B-назад', 8, 138);
    }
    if (g.msgT > 0) { g.msgT -= dt; c.fillStyle = '#0f380f'; c.fillRect(0, Hh - 16, W, 16); c.fillStyle = '#9bbc0f'; c.font = 'bold 8px monospace'; c.fillText(g.msg.slice(0, 24), 4, Hh - 5); }
    c.fillStyle = 'rgba(15,56,15,.08)'; for (let y = 0; y < Hh; y += 2) c.fillRect(0, y, W, 1);
    this.gb.pctx.drawImage(this.el.gbscreen, 0, 0);
  },
  objective() {
    const p = QUEST.phase;
    if (p === 'explore' || p === 'hunt') return 'Двери ' + RT.stats.doors + '/15 · Ключи ' + RT.stats.keys;
    if (p === 'k4f') return 'Ключ мастерской получен — найди мастерскую';
    if (p === 'boss') return 'Уничтожь Воланда · HP ' + VOLAND.hp;
    if (p === 'exit') return RT.stats.exitKey ? 'Ключ от выхода — к двери фойе' : 'Найди ключ от выхода';
    return '';
  },
  update(dt) {
    const h = PLAYER.health;
    const beat = 1 + Math.max(0, Math.sin(h.beat * Math.PI * 2)) * (.04 + .1 * h.heartGain);
    this.el.hwrap.style.transform = 'scale(' + ((.3 + .7 * clamp(h.hp / 100, 0, 1)) * beat).toFixed(3) + ')';
    this.el.hnum.textContent = Math.max(0, Math.round(h.hp));
    this.el.hud.classList.toggle('low', h.hp < 32);
    this.el.dmg.style.opacity = String(clamp(this._dmg || 0, 0, .85));
    this._dmg = Math.max(0, (this._dmg || 0) - dt * 1.6);
    const t = PLAYER.aimTarget;
    this.el.cross.classList.toggle('hot', !!t && !RT.gbhOpen);
    this.el.cross.classList.toggle('blocked', !!t && !t.allowed);
    this.el.lbl.textContent = t ? t.label : '';
    this.el.act.classList.toggle('ready', !!t && t.allowed);
    this.el.act.style.opacity = t && !RT.gbhOpen ? '1' : '.15';
    this.el.dlg.style.display = RT.mode === 'dialogue' ? 'flex' : 'none';
    this.el.charge.style.display = PLAYER.bursting ? 'block' : 'none';
    this.el.chargebar.style.width = (PLAYER.flashCharge / C.FLASH_MAX * 100) + '%';
    this.el.burst.classList.toggle('cool', PLAYER.flashCd > 0);
    this.el.bcd.style.height = (PLAYER.flashCd / C.FLASH_CD * 100) + '%';
    this.el.obj.textContent = this.objective();
    this.renderGb(dt);
  },
  roomName(n) {
    if (!n) return;
    const e = this.el.room; e.textContent = n; e.style.transition = 'none'; e.style.opacity = '0';
    requestAnimationFrame(() => { e.style.transition = 'opacity .6s'; e.style.opacity = '1'; clearTimeout(this._rt); this._rt = RT.later(() => { e.style.opacity = '0'; }, 2200); });
  },
  flashDamage() { this._dmg = .85; },
  flashWhite(p) { this.white(.3 + p * .3, .1); RT.later(() => this.white(0, .5), 120); },
  white(v, s) { this.el.white.style.transition = 'opacity ' + s + 's ease'; this.el.white.style.opacity = String(v); },
  fade(v, s) { this.el.fade.style.transition = 'opacity ' + s + 's ease'; this.el.fade.style.opacity = String(v); },
  showDialogue(who, txt) { this.el.dlgbox.style.display = 'block'; this.el.dwho.textContent = who; this.el.dtxt.textContent = txt; },
  setDialogueText(t) { this.el.dtxt.textContent = t; },
  hideDialogue() { this.el.dlgbox.style.display = 'none'; },
  showDeath() {
    const src = (window.GameAssets && window.GameAssets.good_night) || './Текстуры/Игра/Good night!.png';
    this.el.lose.style.backgroundImage = "url('" + src + "')";
    this.el.lose.style.display = 'block';
    requestAnimationFrame(() => { this.el.lose.style.opacity = '1'; });
  },
  showResults(won) {
    const t = Math.floor(RT.time);
    const rank = won ? (t < 600 && RT.stats.coins > 800 ? 'S' : t < 900 ? 'A' : t < 1400 ? 'B' : 'C') : '—';
    this.el.res.style.display = 'flex';
    this.el.res.innerHTML =
      '<h2 style="color:' + (won ? '#5BE584' : '#c81f2e') + '">' + (won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ') + '</h2>' +
      '<div class="g1-rank">РАНГ ' + rank + '</div>' +
      '<div class="rs">Время: <b>' + fmtTime(t) + '</b></div>' +
      '<div class="rs">Двери: <b>' + RT.stats.doors + '/15</b></div>' +
      '<div class="rs">Монеты: <b>' + RT.stats.coins + '</b> · Банк: <b>' + SAVE.bankGet() + '</b></div>' +
      '<div class="rs">Броски/попадания: <b>' + RT.stats.throws + '/' + RT.stats.hits + '</b></div>' +
      '<div class="rs">Воланд: <b>' + (RT.stats.boss ? 'побеждён' : 'жив') + '</b></div>' +
      '<div class="g1-mbtns"><button class="g1-mb primary" id="g1-again">Ещё раз</button><button class="g1-mb ghost" id="g1-tomenu">В меню</button></div>';
    $id('g1-again').onclick = () => { SAVE.clear(); location.reload(); };
    $id('g1-tomenu').onclick = () => Game1.exitToMenu();
  },
  css() {
    return ".g1-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',system-ui,sans-serif;color:#f0e7d5;--ix:14px;--iy:12px;--btn:60px;--joy:128px;--gbw:min(36vmin,280px);--hbw:min(20vmin,120px);opacity:0;transition:opacity .8s;touch-action:none;-webkit-user-select:none;user-select:none}" +
".g1-hud.playing{opacity:1}.g1-hud button{pointer-events:auto;font-family:inherit}" +
".g1-look{position:absolute;inset:0;pointer-events:auto;touch-action:none;z-index:1;display:none}.g1-hud.is-mobile .g1-look{display:block}" +
".g1-vig{position:absolute;inset:0;z-index:2;background:radial-gradient(ellipse at 50% 50%,transparent 44%,rgba(4,2,8,.66) 100%)}" +
".g1-dmg{position:absolute;inset:0;z-index:2;opacity:0;background:radial-gradient(ellipse at 50% 50%,transparent 32%,rgba(200,31,46,.75) 100%)}" +
".g1-hud.low .g1-vig{animation:g1p 1.1s ease-in-out infinite}@keyframes g1p{0%,100%{opacity:.7}50%{opacity:1}}" +
".g1-room{position:absolute;z-index:8;top:calc(var(--iy) + env(safe-area-inset-top));left:var(--ix);font-size:clamp(14px,3vmin,22px);font-weight:900;opacity:0;text-shadow:0 2px 10px #000}" +
".g1-obj{position:absolute;z-index:8;top:calc(var(--iy) + 40px + env(safe-area-inset-top));left:var(--ix);font-size:clamp(10px,1.8vmin,13px);color:#d9c9a8;text-shadow:0 2px 8px #000;opacity:.85}" +
".g1-pausebtn{position:absolute;z-index:9;top:calc(var(--iy) + env(safe-area-inset-top));left:50%;transform:translateX(-50%)}" +
".g1-icon{width:42px;height:42px;border-radius:11px;cursor:pointer;font-size:15px;font-weight:900;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.36);color:#f4d488}" +
".g1-health{position:absolute;z-index:8;left:var(--ix);bottom:calc(var(--iy) + env(safe-area-inset-bottom));width:var(--hbw);aspect-ratio:1/1;filter:drop-shadow(0 6px 18px rgba(0,0,0,.75))}" +
".g1-health__bg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}" +
".g1-health__fgwrap{position:absolute;inset:0;transform-origin:50% 52%;transition:transform .12s linear}" +
".g1-health__fg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}" +
".g1-health__num{position:absolute;left:105%;bottom:18%;font-size:clamp(15px,3vmin,24px);font-weight:900;color:#e8c86a;text-shadow:0 2px 6px #000}" +
".g1-joy{position:absolute;z-index:6;left:var(--ix);bottom:calc(var(--iy) + var(--hbw) + 22px);width:var(--joy);height:var(--joy);pointer-events:auto;touch-action:none;display:none}" +
".g1-hud.is-mobile .g1-joy{display:block}" +
".g1-joy__base{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 50% 45%,rgba(240,231,213,.1),rgba(10,7,16,.42) 70%);border:2px solid rgba(217,164,65,.34)}" +
".g1-joy__knob{position:absolute;left:50%;top:50%;width:42%;height:42%;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.5),rgba(217,164,65,.32) 60%,rgba(20,14,26,.7));border:1.5px solid rgba(240,231,213,.6)}" +
".g1-peek{position:absolute;z-index:7;right:6px;bottom:0;width:var(--gbw);aspect-ratio:840/1200;transform:translateY(56%);transition:transform .3s cubic-bezier(.4,0,.6,1);pointer-events:auto;cursor:pointer;filter:drop-shadow(-6px -4px 16px rgba(0,0,0,.8))}" +
".g1-peek.away{transform:translateY(56%) translateX(160%)}" +
".g1-peek img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}" +
".g1-peek canvas{position:absolute;left:29.3%;top:12.8%;width:41.2%;height:26.2%;image-rendering:pixelated;pointer-events:none}" +
".g1-gbback{position:absolute;inset:0;z-index:40;background:rgba(0,0,0,.25);opacity:0;pointer-events:none;transition:opacity .45s}" +
".g1-gbback.on{opacity:1;pointer-events:auto}" +
".g1-gbfull{position:absolute;z-index:41;left:50%;bottom:0;height:min(94vh,820px);aspect-ratio:840/1200;transform:translate(-50%,115%);transition:transform .6s cubic-bezier(.2,.8,.2,1);pointer-events:none;filter:drop-shadow(0 10px 40px rgba(0,0,0,.9))}" +
".g1-gbfull.in{transform:translate(-50%,1.5vh);pointer-events:auto}" +
".g1-gbfull.out{transition:transform .75s cubic-bezier(.5,0,.8,.4);transform:translate(-50%,115%);pointer-events:none}" +
".g1-gb__img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}" +
".g1-gb__screen{position:absolute;left:29.3%;top:12.8%;width:41.2%;height:26.2%;border-radius:3px;image-rendering:pixelated;pointer-events:none;box-shadow:0 0 16px rgba(155,188,15,.4)}" +
".g1-gb__btn{position:absolute;cursor:pointer;pointer-events:auto;border-radius:8px}.g1-gb__btn:active{background:rgba(255,255,255,.2)}" +
".g1-cross{position:absolute;z-index:5;left:50%;top:50%;transform:translate(-50%,-50%);width:56px;height:56px}" +
".g1-cross__dot{position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:#f0e7d5;box-shadow:0 0 6px rgba(0,0,0,.9)}" +
".g1-cross__ring{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px;border-radius:50%;border:2px solid rgba(240,231,213,.9);opacity:0;transform:scale(.5);transition:.22s cubic-bezier(.22,.9,.24,1)}" +
".g1-cross.hot .g1-cross__ring{opacity:1;transform:scale(1);animation:g1r 1.4s ease-in-out infinite}" +
".g1-cross.hot.blocked .g1-cross__ring{border-color:#ff3b3b;box-shadow:0 0 12px rgba(255,40,40,.7)}" +
".g1-cross.hot:not(.blocked) .g1-cross__ring{border-color:#fff;box-shadow:0 0 12px rgba(255,255,255,.5)}" +
"@keyframes g1r{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}" +
".g1-cross__lbl{position:absolute;left:50%;top:calc(50% + 26px);transform:translateX(-50%);font-size:11.5px;font-weight:700;color:#fff;white-space:nowrap;text-shadow:0 2px 8px #000;opacity:0;transition:.2s}" +
".g1-cross.hot .g1-cross__lbl{opacity:1}.g1-cross.hot.blocked .g1-cross__lbl{color:#ff6b6b}" +
".g1-btn{position:absolute;z-index:6;width:var(--btn);height:var(--btn);border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 42% 34%,rgba(255,255,255,.14),rgba(14,10,22,.5) 72%);border:2px solid rgba(240,231,213,.3);color:#f0e7d5;transition:transform .14s,border-color .2s,box-shadow .2s,opacity .3s;touch-action:none;overflow:hidden}" +
".g1-btn span{font-size:calc(var(--btn)*.4);line-height:1}.g1-btn:active{transform:scale(.9)}" +
".g1-btn.on{border-color:#d9a441;box-shadow:0 0 20px rgba(217,164,65,.6)}.g1-btn.cool{opacity:.45}" +
".g1-btn--act{right:calc(var(--ix) + var(--gbw) + 14px);bottom:calc(var(--iy) + var(--btn)*2 + 26px);opacity:.15}" +
".g1-btn--act.ready{opacity:1;border-color:#fff;box-shadow:0 0 20px rgba(255,255,255,.4)}" +
".g1-btn--dlg{right:calc(var(--ix) + var(--gbw) + 14px);bottom:calc(var(--iy) + var(--btn)*3 + 40px);display:none;border-color:#d9a441}" +
".g1-btn--flash{right:calc(var(--ix) + var(--gbw) + 14px);bottom:calc(var(--iy) + var(--btn) + 12px)}" +
".g1-btn--crouch{right:calc(var(--ix) + var(--gbw) + var(--btn) + 26px);bottom:calc(var(--iy) + var(--btn) + 12px)}" +
".g1-btn--run{right:calc(var(--ix) + var(--gbw) + var(--btn) + 26px);bottom:var(--iy)}" +
".g1-btn--burst{right:calc(var(--ix) + var(--gbw) + 14px);bottom:var(--iy)}" +
".g1-cd{position:absolute;left:0;bottom:0;width:100%;height:0;background:rgba(0,0,0,.6);pointer-events:none}" +
".g1-charge{position:absolute;z-index:6;left:50%;top:58%;transform:translateX(-50%);width:180px;height:10px;border-radius:6px;background:rgba(0,0,0,.55);border:1px solid #d9a441;display:none}" +
".g1-charge i{display:block;height:100%;width:0;background:linear-gradient(90deg,#f4d488,#fff);border-radius:6px}" +
".g1-dlgbox{position:absolute;z-index:30;left:50%;bottom:16px;transform:translateX(-50%);width:min(92%,620px);background:rgba(10,7,16,.92);border:2px solid #d9a441;border-radius:12px;padding:14px 18px;display:none}" +
".g1-dlgbox .who{color:#f4d488;font-weight:900;font-size:14px;margin-bottom:6px}.g1-dlgbox .txt{font-size:15px;line-height:1.45;min-height:44px}" +
".g1-lose{position:absolute;inset:0;z-index:71;display:none;background:#000 center/contain no-repeat;opacity:0;transition:opacity .8s}" +
".g1-fade{position:absolute;inset:0;z-index:72;background:#000;opacity:0;pointer-events:none}" +
".g1-white{position:absolute;inset:0;z-index:73;background:#fff;opacity:0;pointer-events:none}" +
".g1-modal{position:absolute;inset:0;z-index:80;display:none;align-items:center;justify-content:center;background:rgba(4,3,9,.25);pointer-events:auto}.g1-modal.on{display:flex}" +
".g1-modal__card{width:min(94vw,440px);padding:24px;border-radius:20px;text-align:center;background:linear-gradient(160deg,rgba(34,22,48,.96),rgba(13,10,20,.98));border:1px solid rgba(217,164,65,.4)}" +
".g1-modal__card h2{font-size:22px;font-weight:900;margin:0 0 8px}.g1-sub{font-size:12.5px;color:#a2937c;margin-bottom:16px}" +
".g1-stats{display:flex;gap:8px;justify-content:center;margin-bottom:18px;flex-wrap:wrap}" +
".g1-stats span{flex:1;min-width:88px;padding:9px 6px;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:#a2937c}" +
".g1-stats b{display:block;margin-top:4px;font-size:16px;color:#f0e7d5}" +
".g1-mbtns{display:flex;gap:10px;margin-top:12px;justify-content:center}" +
".g1-mb{height:46px;padding:0 26px;border-radius:12px;cursor:pointer;font-size:14px;font-weight:800;color:#f0e7d5;background:linear-gradient(160deg,rgba(255,255,255,.1),rgba(255,255,255,.03));border:1px solid rgba(240,231,213,.28)}" +
".g1-mb.primary{background:linear-gradient(160deg,#ff4a52,#c81f2e 55%,#7a0f18)}.g1-mb.ghost{background:transparent;color:#a2937c}" +
".g1-res{position:absolute;inset:0;z-index:85;display:none;align-items:center;justify-content:center;flex-direction:column;gap:10px;background:rgba(5,4,7,.97);pointer-events:auto}" +
".g1-res h2{font-size:38px;letter-spacing:3px;margin:0}.g1-rank{font-size:26px;color:#f4d488;font-weight:900}.g1-res .rs{font-size:16px;color:#ccc}" +
"@media (max-height:430px){.g1-hud{--btn:52px;--joy:104px;--gbw:min(30vmin,220px)}}";
  }
};

// ================= GAME1 =================
const CDN = ['https://cdn.babylonjs.com/babylon.js', 'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js', 'https://unpkg.com/babylonjs@7.54.3/babylon.js'];
function loadScript(u, ms) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    const to = setTimeout(() => { s.remove(); rej(new Error('timeout ' + u)); }, ms || 12000);
    s.src = u; s.async = true;
    s.onload = () => { clearTimeout(to); res(true); };
    s.onerror = () => { clearTimeout(to); s.remove(); rej(new Error(u)); };
    document.head.appendChild(s);
  });
}
async function ensureBabylon() {
  if (window.BABYLON) return window.BABYLON;
  for (const u of CDN) {
    try { await loadScript(u, 12000); if (window.BABYLON) return window.BABYLON; }
    catch (e) { L('cdn', u, [], e, 'warn'); }
  }
  throw new Error('Не удалось загрузить 3D-движок');
}

const Game1 = {
  async start(payload) {
    try { await this._start(payload); }
    catch (e) {
      L('start-fatal', String(e && e.message || e), ['Game1.start()'], e, 'error');
      guard(() => window.WError && window.WError.runtime && window.WError.runtime('game1 start failed', e), 'WError');
      guard(() => HUD.loadError(String(e && e.message || e)), 'loadError');
    }
  },
  async _start(payload) {
    RT.container = $id('game-container');
    if (!RT.container) throw new Error('Нет контейнера игры');
    RT.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
    RT.diffId = DIFF[payload && payload.difficulty] ? payload.difficulty : 'normal';
    RT.diff = DIFF[RT.diffId];
    RT.stats = { doors: 0, coins: 0, keys: 0, k4f: false, exitKey: false, boss: false, throws: 0, hits: 0 };
    RT.save = SAVE.load();
    RT.seed = RT.save ? RT.save.seed : (Date.now() % 2147483647);
    RT.scen = VERIFY.make(RT.seed);
    RT.seed = RT.scen.seed;
    RT.time = (RT.save && RT.save.time) || 0;
    const st = (window.Settings && window.Settings.current) || {};
    RT.quality = RT.isMobile ? 'medium' : (st.render3D === 'low' ? 'low' : st.render3D === 'medium' ? 'medium' : 'high');
    MAT.size = st.textureQuality === 'low' ? 256 : st.textureQuality === 'ultra' ? 1024 : 512;

    HUD.build(); RT.hud = HUD;
    AU.init();
    HUD.loadBegin();
    HUD.loadStage('Движок...', .05);
    B = await ensureBabylon();
    HUD.loadStage('Звук...', .1);
    await AU.loadCritical((d, t) => HUD.loadStage('Звук ' + d + '/' + t, .1 + .25 * d / t));

    RT.canvas = document.createElement('canvas');
    RT.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;outline:none;touch-action:none;z-index:0';
    RT.container.insertBefore(RT.canvas, RT.container.firstChild);
    RT.eng = new B.Engine(RT.canvas, true, { adaptToDeviceRatio: true, antialias: true, stencil: true, preserveDrawingBuffer: false });
    RT.eng.setHardwareScalingLevel(clamp(window.innerHeight / (st.renderHeight || 720), .6, 2));
    RT.scene = new B.Scene(RT.eng);
    RT.scene.clearColor = new B.Color4(.012, .01, .022, 1);
    RT.scene.ambientColor = new B.Color3(.12, .12, .15);
    RT.scene.fogMode = B.Scene.FOGMODE_EXP2;
    RT.scene.fogDensity = st.drawDistance === 'close' ? .045 : st.drawDistance === 'near' ? .036 : .028;
    RT.scene.fogColor = new B.Color3(.012, .01, .022);
    RT.cam = new B.UniversalCamera('cam', new B.Vector3(MAP.spawn.x * S, EYE, MAP.spawn.z * S), RT.scene);
    RT.cam.minZ = .08; RT.cam.maxZ = 150; RT.cam.fov = .9; RT.cam.inertia = 0;
    RT.scene.activeCamera = RT.cam;

    NAV.init(); RT.nav = NAV;
    MAT.build();
    HUD.loadStage('Особняк...', .38);
    await WORLD.build((t, p) => HUD.loadStage(t, p));
    RT.world = WORLD;
    VOLAND.init(); RT.voland = VOLAND;
    PLAYER.init(); RT.player = PLAYER;
    RT.quest = QUEST;
    if (RT.save) this.restore(RT.save);
    QUEST.init(!!RT.save);
    this.bindGlobal();

    HUD.loadStage('Готово!', 1);
    await HUD.loadFinish();
    HUD.el.hud.classList.add('playing');

    RT.mode = 'play';
    if (RT.save) {
      QUEST.phase = ['boss', 'exit'].indexOf(RT.save.phase) >= 0 ? RT.save.phase : (RT.stats.k4f ? 'k4f' : (RT.save.phase === 'explore' ? 'explore' : 'hunt'));
      if (RT.save.voland && RT.save.voland.spawned && QUEST.phase !== 'k4f') {
        VOLAND.spawned = true; VOLAND.mode = RT.save.voland.mode || 'roam';
        VOLAND.x = RT.save.voland.x; VOLAND.z = RT.save.voland.z; VOLAND.hp = RT.save.voland.hp || 100;
        VOLAND.mesh.setEnabled(true);
      }
      if (QUEST.phase === 'boss') AU.music('boss_search', .8, 1);
      else if (QUEST.phase === 'hunt') AU.music('start_theme', .6, 1);
      else if (QUEST.phase === 'explore') AU.music('start_theme', .85, 1.5);
    } else {
      QUEST.phase = 'explore'; QUEST.startT = C.START_TIMER;
      AU.music('start_theme', .85, 1.5);
    }
    PLAYER.camera(0);
    const r0 = NAV.roomAt(PLAYER.x, PLAYER.z);
    if (r0) { HUD.roomName(r0.name); QUEST.ambience(r0); PLAYER._room = r0.id; }

    RT.running = true; RT._last = performance.now(); RT._saveT = 0;
    RT.eng.runRenderLoop(() => this.tick());
    L('start', 'game1 v7 запущен seed=' + RT.seed + ' resume=' + !!RT.save, ['Game1.start()']);
  },
  bindGlobal() {
    RT.on(window, 'resize', () => guard(() => RT.eng && RT.eng.resize(), 'resize'));
    RT.on(document, 'visibilitychange', () => { if (document.hidden && !RT.paused && !RT.over && RT.mode === 'play' && !RT.gbhOpen) this.togglePause(); });
    RT.on(window, 'pagehide', () => { if (!RT.over && RT.player) SAVE.flush(this.snapshot()); });
  },
  tick() {
    if (!RT.running || !RT.scene) return;
    const now = performance.now();
    const raw = Math.min(.05, (now - RT._last) / 1000); RT._last = now;
    RT.timeScale = lerp(RT.timeScale, RT.targetScale, Math.min(1, raw * 4));
    const dt = raw * RT.timeScale;
    RT.time += dt;
    const can = !RT.paused && !RT.gbhOpen && !RT.over;
    if (RT.mode === 'play' && can) PLAYER.update(dt);
    else if (RT.mode === 'play') { PLAYER.health.update(dt); PLAYER.aimTarget = null; PLAYER._moving = false; }
    if (RT.mode === 'play' || RT.mode === 'dialogue') VOLAND.update(dt);
    QUEST.update(dt);
    NAV.update(dt);
    WORLD.updateLights(raw);
    WORLD.updateFlash(raw);
    for (const d of WORLD.doors.values()) {
      d.angle = lerp(d.angle, d.target, Math.min(1, dt * 6));
      let rt = 0;
      if (d.rattle > 0) { d.rattle -= dt; rt = Math.sin(performance.now() * .06) * .04 * (d.rattle / .22); }
      d.pivot.rotation.y = d.baseRot + d.angle * d.sign + rt;
    }
    const e = WORLD.exitDoor;
    if (e && e.state === 'open') { e.angle = lerp(e.angle, 1.85, dt * 3); e.pivot.rotation.y = e.angle; }
    PLAYER.camera(dt);
    HUD.update(raw);
    RT._saveT += raw;
    if (RT._saveT > C.AUTOSAVE && !RT.over && RT.mode === 'play') { RT._saveT = 0; SAVE.write(this.snapshot()); }
    RT.scene.render();
  },
  snapshot() {
    const doors = {}; for (const [id, d] of WORLD.doors) doors[id] = d.state;
    const cont = {}; for (const c of WORLD.containers) if (c.opened) cont[c.cid] = { spawned: c.spawned };
    return {
      v: 7, seed: RT.seed, diff: RT.diffId, time: RT.time, phase: QUEST.phase, startT: QUEST.startT,
      stats: Object.assign({}, RT.stats), doors, cont,
      pickups: WORLD.pickups.filter(p => !p.taken).map(p => ({ kind: p.kind, n: p.n, x: p.x, y: p.y, z: p.z })),
      movables: WORLD.movables.map(m => ({ id: m.id, x: m.x, z: m.z, y: m.y, fallen: m.fallen, rot: m.mesh.rotation.z, restY: m.restY })),
      player: { x: PLAYER.x, z: PLAYER.z, hp: PLAYER.health.hp, cap: PLAYER.health.cap },
      voland: { spawned: VOLAND.spawned, mode: VOLAND.mode, x: VOLAND.x, z: VOLAND.z, hp: VOLAND.hp },
      exit: { state: WORLD.exitDoor.state === 'unlocking' ? 'chained' : WORLD.exitDoor.state }
    };
  },
  restore(s) {
    RT.stats = Object.assign({}, RT.stats, s.stats || {});
    for (const id in (s.doors || {})) { const d = WORLD.doors.get(id); if (d) { d.state = s.doors[id]; d.target = d.state === 'open' ? 1.85 : 0; d.angle = d.target; } }
    for (const c of WORLD.containers) {
      const cs = s.cont && s.cont[c.cid];
      if (!cs) continue;
      c.opened = true; c.spawned = cs.spawned;
      if (c.lid) {
        if (c.lidType === 'swing') c.lid.rotation.y = -1.7;
        else if (c.lidType === 'slide') c.lid.position.z = .5;
        else if (c.lidType === 'lid') c.lid.rotation.x = -1.15;
        else if (c.lidType === 'pop') { c.lid.position.y = 1.25; c.lid.rotation.z = .8; }
      }
      if (c.lidType === 'break') { c._broke = true; c.mesh.setEnabled(false); }
    }
    for (const p of (s.pickups || [])) WORLD.spawnPickup(p.kind, p.n, p.x, p.y, p.z, false);
    for (const ms of (s.movables || [])) {
      const m = WORLD.movables.find(v => v.id === ms.id);
      if (!m) continue;
      m.x = ms.x; m.z = ms.z; m.y = ms.y; m.restY = ms.restY || 0; m.fallen = ms.fallen;
      m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.z = ms.rot || 0;
    }
    PLAYER.x = s.player.x; PLAYER.z = s.player.z;
    PLAYER.health.hp = s.player.hp; PLAYER.health.cap = s.player.cap;
    if (s.exit && (s.exit.state === 'ready' || s.exit.state === 'open')) {
      WORLD.exitDoor.state = s.exit.state;
      WORLD.exitDoor.chains.forEach(c => c.setEnabled(false));
      WORLD.exitDoor.lock.setEnabled(false);
      if (s.exit.state === 'open') { WORLD.exitDoor.light.intensity = 3.5; WORLD.exitDoor.glowPlane.visibility = .75; }
    }
    if (['boss', 'exit'].indexOf(s.phase) >= 0) {
      for (const d of WORLD.doors.values()) if (d.role !== 'boss' && d.state !== 'sealed') { d.state = 'sealed'; d.target = 0; }
      WORLD.spawnThrowables();
    }
    L('restore', 'сейв восстановлен phase=' + s.phase, ['restore()']);
  },
  togglePause() {
    if (RT.over || RT.gbhOpen || RT.mode !== 'play') return;
    RT.paused = !RT.paused;
    const m = HUD.el.modal;
    if (!RT.paused) {
      m.classList.remove('on'); RT.setSlow(false); AU.setPaused(false); AU.echoResume(); RT._last = performance.now();
      return;
    }
    guard(() => document.exitPointerLock(), 'unlock');
    RT.setSlow(true); AU.echoPause(); AU.setPaused(true);
    HUD.el.mcard.innerHTML =
      '<h2>Пауза</h2><p class="g1-sub">Особняк замедлен. Эхо ещё звучит...</p>' +
      '<div class="g1-stats"><span>Время<b>' + fmtTime(RT.time) + '</b></span><span>Двери<b>' + RT.stats.doors + '/15</b></span><span>HP<b>' + Math.round(PLAYER.health.hp) + '</b></span></div>' +
      '<div class="g1-mbtns"><button class="g1-mb primary" id="g1-resume">Продолжить</button><button class="g1-mb ghost" id="g1-exit">В меню</button></div>';
    m.classList.add('on');
    $id('g1-resume').onclick = () => this.togglePause();
    $id('g1-exit').onclick = () => this.exitToMenu();
    SAVE.flush(this.snapshot());
  },
  async exitToMenu() {
    SAVE.flush(this.snapshot());
    const mp = import('./menu.js').catch(() => null);
    await this.leave();
    const mod = await mp;
    if (mod && mod.Menu) await mod.Menu.start('title');
  },
  async leave() {
    SAVE.flush(this.snapshot());
    RT.running = false; RT.over = true;
    AU.stopAll();
    guard(() => document.exitPointerLock(), 'unlock');
    for (const id of RT.timers) clearTimeout(id);
    RT.timers = [];
    for (const l of RT.listeners) guard(() => l[0].removeEventListener(l[1], l[2], l[3]), 'off');
    RT.listeners = [];
    guard(() => { if (HUD.tunnel) HUD.tunnel.stop(); }, 'tunnel');
    guard(() => { if (HUD.tunnelCv) HUD.tunnelCv.remove(); }, 'tunnelCv');
    guard(() => { WORLD.dust && WORLD.dust.dispose(); WORLD.pipeline && WORLD.pipeline.dispose(); WORLD.glow && WORLD.glow.dispose(); WORLD.shadow && WORLD.shadow.dispose(); RT.scene && RT.scene.dispose(); RT.eng && RT.eng.stopRenderLoop(); RT.eng && RT.eng.dispose(); }, 'dispose');
    RT.eng = null; RT.scene = null; RT.cam = null;
    MAT.cache = {}; MAT.W = null;
    WORLD.doors.clear();
    WORLD.pickups = []; WORLD.movables = []; WORLD.containers = []; WORLD.rooms = [];
    WORLD.projectiles = []; WORLD.shards = []; WORLD.scorches = []; WORLD.coinStreams = [];
    WORLD.windows = []; WORLD.candles = [];
    WORLD.exitDoor = null; WORLD.painting = null; WORLD.flash = null; WORLD.flashModel = null;
    WORLD.cone = null; WORLD.dust = null; WORLD.pipeline = null; WORLD.glow = null; WORLD.shadow = null;
    NAV.segs = []; NAV.solids = [];
    AU.handles.clear(); AU.loops.clear(); AU.frozen = []; AU.mus = null; AU.musId = null; AU._fail.clear(); AU._loading.clear();
    HUD.gb = { mode: 'boot', menuIdx: 0, t: 0, msg: '', msgT: 0 };
    HUD.tunnel = null; HUD.tunnelCv = null;
    RT.paused = false; RT.gbhOpen = false; RT.timeScale = 1; RT.targetScale = 1; RT.shake = 0;
    if (RT.container) { RT.container.innerHTML = ''; RT.container.style.filter = ''; }
    L('leave', 'game1 выгружен, сейв сохранён', ['Game1.leave()']);
  }
};
window.Game1 = Game1;
export { Game1 };
export default Game1;
