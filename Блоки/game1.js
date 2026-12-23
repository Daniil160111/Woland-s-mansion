// Блоки/game1.js — Woland's Mansion · CLASSIC · v5
// Полный цикл: спавн → 60 c «Начало» → Воланд → 15 дверей → ключ 4F → диалог →
// картина → запечатанный особняк → босс-фазы по HP → ключ выхода → 3 этапа цепей →
// белый свет → результаты. Смерть: падение, ч/б, Good night, фейд по длительности аудио.
// Пространственный звук: окклюзия стенами/дверями/этажами + реверб по площади комнаты.
// Проходимость доказана симуляцией VERIFY до старта. Сейв продолжается после меню.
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
const withTimeout = (p, ms, tag) => Promise.race([p, sleep(ms).then(() => { throw new Error('timeout: ' + tag); })]);

// ================= КОНСТАНТЫ =================
const S = 1.5, H = 3.2 * S, FLOORH = 4.0 * S, EYE = 1.75, EYE_CROUCH = 1.0;
const WALL_T = .3, DOOR_H = 3.05, ARCH_H = 3.35;
const DW = 1.5 * S, AW = 1.9 * S, EXITW = 2.7 * S;
const C = {
  WALK: 4.4, RUN: 6.8, CROUCH: 2.1, START_TIMER: 60,
  SCARY: [8, 15], THUNDER: [30, 50], FLASH_MAX: 10, FLASH_CD: 20, BLIND: [2, 5],
  FEAR_T: [10, 15], PULSE: { calm: 65, light: 120, heavy: 150 }, HEAVY_CAP: 50,
  REGEN_DELAY: 20, INVULN: 1.2, RADIUS: .42,
  LOOT: { none: .20, coinLo: .25, coinHi: .15, heartSm: .25, heartBig: .15 },
  PUBLIC_KEY: { dining: .30, toilet: .10 },
  BOSS: { hp: 100, seeRange: 17, fireCd: [2.6, 4.2] },
  DEATH: { fall: .9, musicAt: .8, gray: 1.5, fade: 1.5 },
  HEAR: { walk: 5.5, run: 9.5, door: 12, loot: 8.5, throw: 11, break: 14 },
  ATT: { wall: .15, door: .25, floor: .06 },
  FLYBY: .20, STAM: { drain: 20, regen: 14 }, AUTOSAVE: 4, GB: { W: 160, H: 144 },
  INTERACT: 3.6, SLOW: .25, GBH_OUT: .75, GBH_IN: .6, GBH_AWAY: .3, SCARE_CD: [10, 22]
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
// Звуки БУ / Короля БУ НЕ используются.
const SND = {
  menu_loading: './Звуки/Меню/Загрузка.opus', menu_titles: './Звуки/Меню/Титры.opus', menu_theme: './Звуки/Меню/Меню.opus',
  start_theme: './Звуки/Игра/Начало.opus',
  boss_talk: './Звуки/Игра/Разговор с боссом.opus', boss_search: './Звуки/Игра/Босс поиски.mp3',
  boss_phase_1: './Звуки/Игра/Босс0-39.mp3', boss_phase_2: './Звуки/Игра/Босс40-69.mp3', boss_phase_3: './Звуки/Игра/Босс100-70.mp3',
  boss_portal: './Звуки/Игра/Босс портал.opus', suck_loop: './Звуки/Игра/Всасывание.mp3',
  chase: './Звуки/Воланд/Погоня.opus', danger: './Звуки/Игра/Опасность.mp3',
  noise: './Звуки/Игра эффекты/Шум.mp3', gramophone: './Звуки/Игра/Грамафон.opus', star: './Звуки/Игра/Звезда.opus',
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
  floor_sink_1: './Звуки/Игра эффекты/Пол просел1.wav', floor_sink_2: './Звуки/Игра эффекты/Пол просел2.wav',
  step_wood_1: './Звуки/Игра эффекты/Шаг дерево1.wav', step_wood_2: './Звуки/Игра эффекты/Шаг дерево2.wav',
  step_carpet_1: './Звуки/Игра эффекты/Шаг ковер1.wav', step_carpet_2: './Звуки/Игра эффекты/Шаг ковер2.wav',
  step_floor_1: './Звуки/Игра эффекты/Шаг пол1.wav', step_floor_2: './Звуки/Игра эффекты/Шаг пол2.wav', step_floor_3: './Звуки/Игра эффекты/Шаг пол3.wav',
  radio_1: './Звуки/Радио/Радио1.opus', radio_2: './Звуки/Радио/Радио2.opus', radio_3: './Звуки/Радио/Радио3.opus',
  gameboy_message: './Звуки/GameBoy Horror/Сообщение.opus', message: './Звуки/Эффекты/Сообщение.wav',
  btn_click: './Звуки/Эффекты/Кнопка.wav', btn_select: './Звуки/Эффекты/Выбор.wav', btn_back: './Звуки/Эффекты/Назад.wav', transition: './Звуки/Эффекты/Переход.wav'
};
const SND_CRITICAL = ['start_theme', 'scary_1', 'noise', 'step_floor_1', 'step_floor_2', 'step_floor_3', 'step_wood_1', 'step_wood_2', 'step_carpet_1', 'step_carpet_2', 'door_open_1', 'door_close_1', 'door_close_2', 'door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4', 'keys_take', 'key_take_1', 'key_take_2', 'key_drop_1', 'key_drop_2', 'coin', 'money', 'heart_appear', 'heart_jump', 'heart_1', 'heart_2', 'heal', 'damage', 'flashlight_on', 'flashlight_off', 'fall', 'crash', 'break_1', 'wind_hall_1', 'wind_1', 'storm_1', 'gameboy_message', 'message', 'btn_click', 'btn_select', 'btn_back'];

const RT = {
  eng: null, scene: null, cam: null, canvas: null, container: null, payload: null,
  diff: DIFF.normal, diffId: 'normal', seed: 0, scen: null, plan: null, world: null, nav: null,
  player: null, voland: null, quest: null, hud: null, save: null, isMobile: false,
  camPos: { x: 0, y: EYE, z: 0, f: 1 }, yaw: Math.PI, pitch: 0,
  mode: 'boot', paused: false, gbhOpen: false, over: false, running: false, time: 0,
  timeScale: 1, targetScale: 1, stats: null, quality: 'high', shake: 0,
  listeners: [], timers: [],
  on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); this.listeners.push([t, ev, fn, opt]); },
  later(fn, ms) { const id = setTimeout(fn, ms); this.timers.push(id); return id; },
  noise(x, z, f, r, type) { if (this.voland) this.voland.hear(x, z, f, r, type); },
  setSlow(on) { this.targetScale = on ? C.SLOW : 1; if (this.canvas) { this.canvas.style.transition = 'filter .45s ease'; this.canvas.style.filter = on ? 'grayscale(1) brightness(.75)' : ''; } }
};

// ================= AU: пространственный звук + реверб по площади комнаты =================
const AU = {
  eng: null, handles: new Set(), loops: new Map(), frozen: [], mus: null, musId: null, _lastMus: null, paused: false, _fc: null, _stepI: 0, _fail: new Set(), _loading: new Map(), _coinT: 0,
  init() {
    const e = window.SoundsEngine; if (!e) return null;
    try { e.init(); e.unlock(); e.stopAll(); } catch (x) {}
    this.eng = e; this.handles.clear(); this.loops.clear(); this.mus = null; this.musId = null; this.frozen = [];
    const St = window.Settings;
    const mL = St?.volumeToLinear?.(St.current?.masterVolume ?? 100) ?? 1;
    const eL = St?.volumeToLinear?.(St.current?.effectsVolume ?? 115) ?? 1.15;
    const mT = (St?.bases?.music ?? .85) * mL, eT = (St?.bases?.effects ?? 1.25) * eL;
    try {
      e.setMasterVolume('music', .0001); e.setMasterVolume('effects', .0001);
      const t = e.ctx.currentTime;
      for (const [n, v] of [[e.masterMusic, mT], [e.masterEffects, eT]]) { n.gain.cancelScheduledValues(t); n.gain.setValueAtTime(.0001, t); n.gain.linearRampToValueAtTime(Math.max(.0001, v), t + 1.2); }
      e.volumes.music = mT; e.volumes.effects = eT;
    } catch (x) { try { St?.apply?.(); } catch (y) {} }
    L('au-init', 'select-звук остановлен, шины восстановлены', ['stopAll()']);
    return e;
  },
  ctx() { return this.eng?.ctx || null; },
  buf(id) { return this.eng?.loadedBuffers?.[id] || null; },
  has(id) { return !!this.buf(id); },
  dur(id) { return this.buf(id)?.duration || 0; },
  load(id) {
    if (this.buf(id) || this._fail.has(id)) return Promise.resolve(this.buf(id));
    if (this._loading.has(id)) return this._loading.get(id);
    const url = SND[id], ctx = this.ctx();
    if (!url || !ctx) { this._fail.add(id); return Promise.resolve(null); }
    const p = (async () => {
      const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 9000);
      try { const r = await fetch(url, { cache: 'force-cache', signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); const b = await ctx.decodeAudioData(await r.arrayBuffer()); this.eng.loadedBuffers[id] = b; (this.eng.normGain ||= {})[id] = 1; return b; }
      catch (e) { this._fail.add(id); L('au-load', id, [], e, 'warn'); return null; }
      finally { clearTimeout(to); this._loading.delete(id); }
    })();
    this._loading.set(id, p); return p;
  },
  async loadCritical(cb) {
    const todo = SND_CRITICAL.filter(id => !this.has(id)); let done = SND_CRITICAL.length - todo.length;
    cb?.(done, SND_CRITICAL.length);
    await Promise.race([(async () => { for (const id of todo) { await this.load(id); cb?.(++done, SND_CRITICAL.length); await nextFrame(); } })(), sleep(20000)]);
  },
  // Акустика помещения: площадь → сила эха; преграды → приглушение высоких.
  spaceAt(pos) {
    const r = RT.nav?.roomAt?.(pos.x, pos.z, pos.f);
    const area = r ? r.w * r.d * S * S : 26;
    const send = clamp(.1 + area / 240, .1, .8);
    const occ = RT.nav?.wallsBetween?.(pos, RT.camPos) || { w: 0, d: 0 };
    const lp = occ.w ? 850 : occ.d ? 1500 : 7200;
    return { send, lp, area, occ };
  },
  spatial(pos, range = 26) {
    const p = RT.camPos; if (!pos || !p) return { vol: 1, pan: 0, occl: false };
    const dx = pos.x - p.x, dz = pos.z - p.z, dist = Math.hypot(dx, dz);
    let vol = clamp(1 - dist / range, .05, 1); vol *= vol; let occl = false;
    if (pos.f !== undefined && pos.f !== p.f) { vol *= C.ATT.floor; occl = true; }
    const n = RT.nav?.wallsBetween?.(pos, p) || { w: 0, d: 0 };
    if (n.w) { vol *= Math.pow(C.ATT.wall, n.w); occl = true; }
    if (n.d) { vol *= Math.pow(C.ATT.door, n.d); occl = true; }
    const pan = clamp(Math.sin(Math.atan2(dx, dz) - RT.yaw), -1, 1) * clamp(dist / 3, 0, 1);
    return { vol: clamp(vol, .0001, 1), pan, occl };
  },
  play(id, o = {}) {
    const e = this.eng; if (!e) return null;
    if (!this.buf(id)) { if (o.retry !== false) this.load(id).then(b => { if (b) this.play(id, Object.assign({}, o, { retry: false })); }); return null; }
    let vol = o.vol ?? 1, pan = o.pan, reverb = !!o.reverb;
    if (o.pos) { const sp = this.spatial(o.pos, o.range ?? 26); vol *= sp.vol; pan = sp.pan; reverb = reverb || sp.occl; }
    if (vol <= .001 && o.pos) return null;
    const src = e.play(id, { type: o.bus === 'music' ? 'music' : 'effects', volume: vol, loop: !!o.loop, loopEndOffset: 0, offset: o.offset || 0, pan: pan ?? 0, reverb, cutTo: o.cutTo, tailFade: o.tailFade });
    if (!src) return null;
    // Физика пространства:的低pass по преградам + send эха по площади комнаты.
    if (o.bus !== 'music' && o.space !== false) {
      try {
        const rec = e._chains.get(src);
        if (rec) {
          const sp = o.pos ? this.spaceAt(o.pos) : this.spaceAt(RT.camPos);
          const ctx = e.ctx;
          const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp || sp.lp; f.Q.value = .4;
          const send = ctx.createGain(); send.gain.value = (o.echo ?? sp.send) * (reverb ? 1.15 : .8);
          rec.node.disconnect();
          rec.node.connect(f);
          f.connect(rec.type === 'music' ? e.masterMusic : e.masterEffects);
          f.connect(send); send.connect(e.reverbIn);
          rec.chain.push(f, send);
        }
      } catch (x) {}
    }
    const h = { src, id, vol, loop: !!o.loop, bus: o.bus || 'effects', tag: o.tag || null, pos: o.pos || null, range: o.range ?? 26, t0: e.ctx.currentTime, offset: o.offset || 0, dead: false, onEnd: o.onEnd || null };
    this.handles.add(h); if (h.loop && h.tag) this.loops.set(h.tag, h);
    src.addEventListener('ended', () => { h.dead = true; this.handles.delete(h); if (h.tag && this.loops.get(h.tag) === h) this.loops.delete(h.tag); if (h.onEnd && !h._sil) { try { h.onEnd(); } catch (x) {} } });
    return h;
  },
  update3D(h) { if (!h || h.dead || !h.pos) return; const sp = this.spatial(h.pos, h.range), rec = this.eng?._chains?.get?.(h.src); if (!rec) return; try { const p = rec.chain.find(n => n && n.pan !== undefined); if (p) p.pan.value = sp.pan; this.eng.fadeSrcGain(h.src, Math.max(.0001, h.vol * sp.vol), .09); } catch (x) {} },
  stop(h, fade = .25) { if (!h || h.dead) return; h.dead = true; try { this.eng.fadeSrcGain(h.src, .0001, fade); h.src.loop = false; h.src.stop(this.ctx().currentTime + fade + .03); } catch (x) {} this.handles.delete(h); if (h.tag && this.loops.get(h.tag) === h) this.loops.delete(h.tag); },
  loop(id, tag, o = {}) { if (this.loops.has(tag)) return this.loops.get(tag); return this.play(id, Object.assign({}, o, { loop: true, tag })); },
  stopLoop(tag, f = .5) { const h = this.loops.get(tag); if (h) this.stop(h, f); },
  stopLoopsExcept(keep, f = .6) { for (const [t, h] of [...this.loops]) if (!keep.includes(t)) this.stop(h, f); },
  music(id, vol = 1, fade = .8) { if (this.musId === id && this.mus && !this.mus.dead) return; this.stopMusic(fade); this.mus = this.play(id, { bus: 'music', loop: true, vol, space: false }); this.musId = id; this._lastMus = id; },
  stopMusic(f = .8) { if (this.mus) { this.stop(this.mus, f); this.mus = null; this.musId = null; } },
  echoPause() {
    const h = this.mus; if (!h || h.dead) { this.mus = null; return; }
    this._lastMus = h.id;
    try {
      const rec = this.eng._chains.get(h.src);
      const send = this.ctx().createGain(); send.gain.value = .7;
      rec.g.connect(send); send.connect(this.eng.reverbIn);
      this.eng.fadeSrcGain(h.src, .0001, .18); h.src.loop = false;
      RT.later(() => { try { send.disconnect(); h.src.stop(); } catch (x) {} }, 2300);
    } catch (x) {}
    h.dead = true; this.handles.delete(h); this.mus = null; this.musId = null;
  },
  echoResume() { if (this._lastMus) this.music(this._lastMus, .85, 1.2); },
  setPaused(on) {
    const ctx = this.ctx(); if (!ctx || this.paused === on) return; this.paused = on;
    if (on) {
      for (const h of [...this.handles]) {
        if (h.loop) { try { this.eng.fadeSrcGain(h.src, Math.max(.0001, h.vol * .3), .25); } catch (x) {} }
        else { const el = h.offset + (ctx.currentTime - h.t0), dur = this.dur(h.id) || 1; h._sil = true; try { h.src.stop(); } catch (x) {} h.dead = true; this.handles.delete(h); this.frozen.push({ id: h.id, offset: el % dur, vol: h.vol, bus: h.bus, pos: h.pos, range: h.range, onEnd: h.onEnd }); }
      }
    } else {
      for (const h of this.handles) { try { this.eng.fadeSrcGain(h.src, Math.max(.0001, h.vol), .25); } catch (x) {} }
      for (const f of this.frozen) this.play(f.id, { vol: f.vol, bus: f.bus, offset: f.offset, pos: f.pos, range: f.range, onEnd: f.onEnd, retry: false });
      this.frozen = [];
    }
  },
  step(kind, pos, vol) { const ids = { wood: ['step_wood_1', 'step_wood_2'], carpet: ['step_carpet_1', 'step_carpet_2'], floor: ['step_floor_1', 'step_floor_2', 'step_floor_3'], stone: ['step_floor_1', 'step_floor_3'] }[kind] || ['step_floor_1', 'step_floor_2']; this._stepI = (this._stepI + 1) % ids.length; this.play(ids[this._stepI], { pos, vol, range: 15 }); },
  coinTick(pos) { const t = performance.now(); if (t - this._coinT < 70) return; this._coinT = t; this.play('coin', { pos, vol: .55, range: 12 }); },
  heart(strong, vol) { this.play(strong ? 'heart_2' : 'heart_1', { vol, space: false }); },
  blip() { this.play('message', { vol: .5, cutTo: .12, space: false }); },
  laugh() { this.play('scary_9', { vol: .55, reverb: true, cutTo: 1.1 }); },
  vanish(pos) { this.play('transition', { pos, vol: .5, cutTo: .4 }); },
  thunder() { this.play('storm_' + rndI(1, 9), { vol: rnd(.7, 1), reverb: true, pan: rnd(-.6, .6), space: false }); },
  scary(pos, vol = .8) { this.play('scary_' + rndI(2, 11), { pos, vol, range: 34, reverb: true }); },
  chargeStart() { const c = this.ctx(); if (!c || this._fc) return; try { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, c.currentTime); o.frequency.linearRampToValueAtTime(980, c.currentTime + C.FLASH_MAX); g.gain.setValueAtTime(.0001, c.currentTime); g.gain.linearRampToValueAtTime(.06, c.currentTime + .5); o.connect(g); g.connect(this.eng.masterEffects); o.start(); this._fc = { o, g }; } catch (x) {} },
  chargeStop() { if (!this._fc) return; const c = this.ctx(); try { this._fc.g.gain.setTargetAtTime(.0001, c.currentTime, .05); this._fc.o.stop(c.currentTime + .25); } catch (x) {} this._fc = null; },
  flashBurst(p) { const c = this.ctx(); if (!c) return; try { const n = Math.floor(c.sampleRate * .5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 700; const g = c.createGain(); g.gain.setValueAtTime(.12 + p * .3, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .5); s.connect(f); f.connect(g); g.connect(this.eng.masterEffects); s.start(); } catch (x) {} this.play('flashlight_on', { vol: .7, pos: RT.camPos }); },
  stopAll() { this.chargeStop(); this.stopMusic(.2); for (const h of [...this.handles]) this.stop(h, .1); this.loops.clear(); this.frozen = []; this.mus = null; this.musId = null; this.paused = false; }
};

// ================= HAP / SAVE =================
const HAP = {
  ok: !!navigator.vibrate, enabled: true,
  buzz(p, g = 1) { if (!this.ok || !this.enabled) return; try { const s = v => Math.max(1, Math.round(v * clamp(g, 0, 1))); navigator.vibrate(Array.isArray(p) ? p.map(s) : s(p)); } catch (x) {} },
  spatial(pos, base, range = 18) { if (!pos) return this.buzz(base); const p = RT.camPos, dist = d2(pos.x, pos.z, p.x, p.z), near = clamp(1 - dist / range, 0, 1), front = .6 + .4 * Math.cos(Math.atan2(pos.x - p.x, pos.z - p.z) - RT.yaw); this.buzz(base, near * front); },
  tap() { this.buzz(8, .7); }, action() { this.buzz([10, 30, 12], .8); }, door() { this.buzz([14, 40, 20], .9); },
  damage(k = 1) { this.buzz([30, 40, 60], clamp(k, .3, 1)); }, scare(l) { this.buzz(l === 2 ? [60, 50, 120, 60, 200] : [40, 40, 90], 1); },
  heartbeat(i) { this.buzz([12, 60, 18], clamp(i, 0, 1) * .8); }, thunder() { this.buzz([20, 60, 40, 80, 30], .5); },
  bossHit() { this.buzz([16, 30, 24], .9); }, death() { this.buzz([80, 100, 200, 120, 400], 1); }, win() { this.buzz([20, 60, 20, 60, 60], .9); }
};
const SAVE = {
  KEY: 'wm_classic_v5', BANK: 'wm_bank_v1', _t: null,
  load() { try { const s = JSON.parse(localStorage.getItem(this.KEY) || 'null'); return (s?.v === 5 && s.seed) ? s : null; } catch (e) { return null; } },
  write(st) { clearTimeout(this._t); this._t = setTimeout(() => this.flush(st), 300); },
  flush(st) { clearTimeout(this._t); try { localStorage.setItem(this.KEY, JSON.stringify(st)); } catch (e) { L('save', 'write fail', [], e, 'warn'); } },
  clear() { clearTimeout(this._t); try { localStorage.removeItem(this.KEY); } catch (x) {} },
  bankGet() { try { return Math.max(0, parseInt(localStorage.getItem(this.BANK) || '0', 10) || 0); } catch (x) { return 0; } },
  bankAdd(n) { try { const v = this.bankGet() + Math.max(0, Math.round(n)); localStorage.setItem(this.BANK, String(v)); return v; } catch (x) { return this.bankGet(); } }
};

// ================= MAP: план особняка (4 этажа, связные коридоры) =================
const MAP = {
  spawn: { x: 16, z: 27.5, f: 1, yaw: Math.PI },
  floors: {
    1: [
      { id: 'street', name: 'Улица', f: 1, x: 0, z: -15, w: 32, d: 7, type: 'stone', always: true, outdoor: true, win: ['n', 'e', 'w'], furn: ['plant', 'plant', 'lampPost', 'box', 'bench'] },
      { id: 'rest1', name: 'Ресторан', f: 1, x: 0, z: -8, w: 32, d: 8, type: 'dining', always: true, win: ['n', 'e', 'w'], furn: ['table', 'table', 'table', 'table', 'table', 'table', 'chair', 'chair', 'chair', 'chair', 'chair', 'chair', 'counter', 'chandelier', 'lamp', 'plant', 'chest', 'box', 'rug', 'painting', 'vaseOnTable', 'sconce', 'sconce'] },
      { id: 'zal', name: 'ЗАЛ', f: 1, x: 0, z: 0, w: 5, d: 30, type: 'hall', always: true, win: ['w'], furn: ['counter', 'table', 'chair', 'chair', 'chandelier', 'lamp', 'rug', 'painting', 'painting', 'plant', 'plant', 'column', 'column', 'sconce', 'sconce', 'bench'] },
      { id: 'corN1', name: 'Коридор', f: 1, x: 5, z: 0, w: 22, d: 2.4, type: 'corridor', always: true, furn: ['sconce', 'painting', 'plant', 'runner'] },
      { id: 'r107', name: 'Номер 107', f: 1, x: 5, z: 2.4, w: 8, d: 7.6, type: 'room', door: { side: 'n', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'chair', 'lamp', 'chest', 'painting', 'rug', 'vaseOnTable', 'sconce'] },
      { id: 'st1', name: 'Лестница', f: 1, x: 13, z: 2.4, w: 4, d: 7.6, type: 'stairs', always: true, up: 'st2', furn: ['sconce', 'plant'] },
      { id: 'r108', name: 'Номер 108', f: 1, x: 17, z: 2.4, w: 8, d: 7.6, type: 'room', door: { side: 'n', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'painting', 'box', 'sconce'] },
      { id: 'corM1', name: 'Коридор', f: 1, x: 5, z: 10, w: 22, d: 2.4, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
      { id: 'r105', name: 'Люкс 105', f: 1, x: 5, z: 12.4, w: 8, d: 7.6, type: 'lux', door: { side: 's', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'gramophone', 'chest', 'rug', 'mirror', 'vaseOnTable', 'sconce'] },
      { id: 't1', name: 'Туалет', f: 1, x: 13, z: 12.4, w: 4, d: 7.6, type: 'toilet', always: true, arch: ['s'], furn: ['sink', 'toilet', 'mirror', 'drawer', 'sconce'] },
      { id: 'r106', name: 'Люкс 106', f: 1, x: 17, z: 12.4, w: 8, d: 7.6, type: 'lux', door: { side: 's', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug', 'box', 'sconce'] },
      { id: 'corS1', name: 'Коридор', f: 1, x: 5, z: 20, w: 22, d: 2.4, type: 'corridor', always: true, furn: ['sconce', 'painting', 'plant', 'runner'] },
      { id: 'r101', name: 'Номер 101', f: 1, x: 5, z: 22.4, w: 6, d: 7.6, type: 'room', door: { side: 'n', at: .5 }, win: ['s'], furn: ['bed', 'wardrobe', 'chair', 'lamp', 'chest', 'plant', 'vase', 'sconce'] },
      { id: 'stA', name: 'Лестница ↑', f: 1, x: 11, z: 22.4, w: 3, d: 7.6, type: 'stairs', always: true, up: 'f2south', furn: ['sconce'] },
      { id: 'foyer', name: 'Фойе', f: 1, x: 14, z: 22.4, w: 4, d: 7.6, type: 'hall', always: true, exit: true, furn: ['chandelier', 'rug', 'plant', 'painting', 'bench', 'sconce'] },
      { id: 'stB', name: 'Лестница ↑', f: 1, x: 18, z: 22.4, w: 3, d: 7.6, type: 'stairs', always: true, up: 'f2south', furn: ['sconce'] },
      { id: 'r102', name: 'Номер 102', f: 1, x: 21, z: 22.4, w: 4, d: 7.6, type: 'room', door: { side: 'n', at: .5 }, win: ['s'], furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box', 'sconce'] },
      { id: 'corE1', name: 'Коридор', f: 1, x: 25, z: 0, w: 2, d: 30, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
      { id: 't2', name: 'Туалет', f: 1, x: 27, z: 0, w: 5, d: 8, type: 'toilet', always: true, arch: ['w'], win: ['e'], furn: ['sink', 'toilet', 'mirror', 'drawer', 'sconce'] },
      { id: 'r104', name: 'Люкс 104', f: 1, x: 27, z: 8, w: 5, d: 10, type: 'lux', door: { side: 'w', at: .5 }, win: ['e'], furn: ['bed2', 'wardrobe', 'drawer', 'lamp', 'radio', 'chest', 'vase', 'sconce'] },
      { id: 'r103', name: 'Номер 103', f: 1, x: 27, z: 18, w: 5, d: 12, type: 'room', door: { side: 'w', at: .4 }, win: ['e', 's'], furn: ['bed', 'wardrobe', 'lamp', 'chest', 'box', 'sconce'] }
    ],
    2: [
      { id: 'corW2', name: 'Коридор', f: 2, x: 5, z: 0, w: 2, d: 30, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
      { id: 'corN2', name: 'Коридор', f: 2, x: 5, z: 0, w: 22, d: 2.4, type: 'corridor', always: true, furn: ['sconce', 'plant', 'runner'] },
      { id: 'r202', name: 'Люкс 202', f: 2, x: 7, z: 2.4, w: 6, d: 9.6, type: 'lux', door: { side: 'n', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'gramophone', 'rug', 'mirror', 'vaseOnTable', 'sconce'] },
      { id: 'st2', name: 'Лестница', f: 2, x: 13, z: 2.4, w: 4, d: 7.6, type: 'stairs', always: true, up: 'st3', down: 'st1', furn: ['sconce', 'plant'] },
      { id: 'r201', name: 'Люкс 201', f: 2, x: 17, z: 2.4, w: 8, d: 7.6, type: 'lux', door: { side: 'n', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug', 'box', 'sconce'] },
      { id: 't4', name: 'Туалет', f: 2, x: 13, z: 10, w: 4, d: 8, type: 'toilet', always: true, arch: ['w', 's'], furn: ['sink', 'toilet', 'mirror', 'drawer', 'sconce'] },
      { id: 'r206', name: 'Номер 206', f: 2, x: 17, z: 10, w: 8, d: 8, type: 'room', door: { side: 's', at: .5 }, furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'vase', 'sconce'] },
      { id: 'pocket2', name: 'Коридор', f: 2, x: 7, z: 12, w: 6, d: 6, type: 'corridor', always: true, furn: ['sconce'] },
      { id: 'corM2', name: 'Коридор', f: 2, x: 5, z: 18, w: 22, d: 2.4, type: 'corridor', always: true, downPads: [{ x: 12.5, z: 19.2, to: 'stA' }, { x: 19.5, z: 19.2, to: 'stB' }], furn: ['sconce', 'painting', 'plant', 'runner'] },
      { id: 'corE2', name: 'Коридор', f: 2, x: 25, z: 0, w: 2, d: 30, type: 'corridor', always: true, furn: ['sconce', 'runner'] },
      { id: 'r209', name: 'Номер 209', f: 2, x: 27, z: 0, w: 5, d: 10, type: 'room', door: { side: 'w', at: .5 }, win: ['e', 'n'], furn: ['bed', 'wardrobe', 'lamp', 'chest', 'sconce'] },
      { id: 't3', name: 'Туалет', f: 2, x: 0, z: 0, w: 5, d: 8, type: 'toilet', always: true, arch: ['e'], win: ['w', 'n'], furn: ['sink', 'toilet', 'mirror', 'drawer', 'sconce'] },
      { id: 'r203', name: 'Номер 203', f: 2, x: 0, z: 8, w: 5, d: 12.4, type: 'room', door: { side: 'e', at: .5 }, win: ['w'], furn: ['bed', 'wardrobe', 'lamp', 'chest', 'vase', 'sconce'] },
      { id: 'r204', name: 'Номер 204', f: 2, x: 0, z: 20.4, w: 11, d: 9.6, type: 'room', door: { side: 'n', at: .6 }, win: ['s', 'w'], furn: ['bed', 'wardrobe', 'chair', 'lamp', 'plant', 'box', 'rug', 'sconce'] },
      { id: 'r205', name: 'Люкс 205', f: 2, x: 11, z: 20.4, w: 6, d: 9.6, type: 'lux', door: { side: 'n', at: .5 }, win: ['s'], furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'chest', 'rug', 'vaseOnTable', 'sconce'] },
      { id: 'r207', name: 'Номер 207', f: 2, x: 17, z: 20.4, w: 8, d: 9.6, type: 'room', door: { side: 'n', at: .5 }, win: ['s'], furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box', 'sconce'] },
      { id: 'r208', name: 'Люкс 208', f: 2, x: 25, z: 20.4, w: 7, d: 9.6, type: 'lux', door: { side: 'n', at: .4 }, win: ['s', 'e'], furn: ['bed2', 'wardrobe', 'drawer', 'lamp', 'radio', 'chest', 'mirror', 'sconce'] }
    ],
    3: [
      { id: 'balcony', name: 'Общий балкон', f: 3, x: 10, z: -6, w: 12, d: 6, type: 'balcony', always: true, outdoor: true, win: ['n', 'e', 'w'], furn: ['plant', 'plant', 'lampPost', 'chair', 'bench'] },
      { id: 'corN3', name: 'Коридор', f: 3, x: 5, z: 0, w: 22, d: 2.4, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
      { id: 'corW3', name: 'Коридор', f: 3, x: 5, z: 0, w: 2, d: 20.4, type: 'corridor', always: true, furn: ['sconce', 'runner'] },
      { id: 'r301', name: 'Люкс 301', f: 3, x: 7, z: 2.4, w: 6, d: 9.6, type: 'lux', door: { side: 'n', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'gramophone', 'rug', 'mirror', 'vaseOnTable', 'sconce'] },
      { id: 'st3', name: 'Чердак ↑', f: 3, x: 13, z: 2.4, w: 4, d: 7.6, type: 'stairs', always: true, up: 'st4', upGate: 'k4f', down: 'st2', furn: ['sconce', 'plant'] },
      { id: 't5', name: 'Туалет', f: 3, x: 13, z: 10, w: 4, d: 8, type: 'toilet', always: true, arch: ['w', 's'], furn: ['sink', 'toilet', 'mirror', 'drawer', 'sconce'] },
      { id: 'r302', name: 'Люкс 302', f: 3, x: 17, z: 2.4, w: 6, d: 9.6, type: 'lux', door: { side: 'n', at: .5 }, furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug', 'box', 'sconce'] },
      { id: 'corE3', name: 'Коридор', f: 3, x: 23, z: 0, w: 4, d: 20.4, type: 'corridor', always: true, furn: ['sconce', 'painting', 'plant', 'runner'] },
      { id: 'r305', name: 'Номер 305', f: 3, x: 27, z: 0, w: 5, d: 10, type: 'room', door: { side: 'w', at: .5 }, win: ['e', 'n'], furn: ['bed', 'wardrobe', 'table', 'lamp', 'chest', 'vase', 'sconce'] },
      { id: 'r306', name: 'Номер 306', f: 3, x: 27, z: 10, w: 5, d: 10.4, type: 'room', door: { side: 'w', at: .5 }, win: ['e'], furn: ['bed', 'wardrobe', 'lamp', 'bookshelf', 'box', 'sconce'] },
      { id: 'r303', name: 'Номер 303', f: 3, x: 0, z: 0, w: 5, d: 10, type: 'room', door: { side: 'e', at: .5 }, win: ['w', 'n'], furn: ['bed', 'wardrobe', 'lamp', 'chest', 'vase', 'sconce'] },
      { id: 'r304', name: 'Номер 304', f: 3, x: 0, z: 10, w: 5, d: 10.4, type: 'room', door: { side: 'e', at: .5 }, win: ['w'], furn: ['bed', 'wardrobe', 'chair', 'lamp', 'box', 'sconce'] },
      { id: 'pocket3', name: 'Коридор', f: 3, x: 7, z: 12, w: 6, d: 6, type: 'corridor', always: true, furn: ['sconce'] },
      { id: 'corM3', name: 'Коридор', f: 3, x: 5, z: 18, w: 22, d: 2.4, type: 'corridor', always: true, furn: ['sconce', 'painting', 'runner'] },
      { id: 'hall3', name: 'Ресторан / Зал', f: 3, x: 0, z: 20.4, w: 32, d: 9.6, type: 'dining', always: true, win: ['s', 'e', 'w'], furn: ['table', 'table', 'table', 'table', 'table', 'table', 'table', 'table', 'chair', 'chair', 'chair', 'chair', 'chair', 'chair', 'chair', 'chair', 'counter', 'chandelier', 'chandelier', 'lamp', 'plant', 'plant', 'chest', 'box', 'rug', 'painting', 'painting', 'vaseOnTable', 'column', 'column', 'sconce', 'sconce'] }
    ],
    4: [
      { id: 'st4', name: 'Чердак', f: 4, x: 13, z: 2.4, w: 4, d: 7.6, type: 'stairs', always: true, down: 'st3', noWalls: true, furn: ['sconce'] },
      { id: 'boss', name: 'Мастерская', f: 4, x: 5, z: 2.4, w: 22, d: 17.6, type: 'attic', always: true, win: ['n', 'e', 'w'], furn: ['paintingBig', 'easel', 'chair', 'chair', 'box', 'box', 'crate', 'lamp', 'mirror', 'rug', 'candles', 'beams', 'cobweb', 'cobweb'] }
    ]
  },
  allRooms() { const o = []; for (const f of [1, 2, 3, 4]) o.push(...this.floors[f]); return o; },
  room(id) { return this.allRooms().find(r => r.id === id) || null; },
  doorRooms() { return this.allRooms().filter(r => r.door); },
  containersFor(r) { const k = ['wardrobe', 'drawer', 'chest', 'box', 'vase', 'vaseOnTable'], o = []; let i = 0; for (const f of (r.furn || [])) if (k.includes(f)) o.push({ cid: r.id + ':' + f + ':' + (i++), room: r.id, f: r.f, kind: f === 'vaseOnTable' ? 'vase' : f, onTable: f === 'vaseOnTable' }); return o; },
  allContainers() { return this.allRooms().flatMap(r => this.containersFor(r)); },
  toilets() { return this.allRooms().filter(r => r.type === 'toilet'); },
  dining() { return this.allRooms().filter(r => r.type === 'dining' || r.id === 'street'); }
};

// ================= ADJ: граф связности =================
const ADJ = {
  links: [],
  build() {
    this.links = [];
    const rooms = MAP.allRooms();
    const rect = r => ({ x0: r.x * S, z0: r.z * S, x1: (r.x + r.w) * S, z1: (r.z + r.d) * S });
    const opp = { n: 's', s: 'n', w: 'e', e: 'w' };
    const interior = (rc, x, z) => x > rc.x0 + .05 && x < rc.x1 - .05 && z > rc.z0 + .05 && z < rc.z1 - .05;
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i], b = rooms[j]; if (a.f !== b.f) continue;
      const ra = rect(a), rb = rect(b);
      // Пересечение площадями (перпендикулярные коридоры) → сквозной проход.
      const ox = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0), oz = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
      if (ox > .3 && oz > .3 && a.always && b.always && a.type !== 'toilet' && b.type !== 'toilet') { this.links.push({ a: a.id, b: b.id, kind: 'open', f: a.f }); continue; }
      for (const side of ['n', 's', 'w', 'e']) {
        let ov = 0;
        if (side === 'n' && Math.abs(rb.z1 - ra.z0) < .01) ov = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0);
        if (side === 's' && Math.abs(rb.z0 - ra.z1) < .01) ov = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0);
        if (side === 'w' && Math.abs(rb.x1 - ra.x0) < .01) ov = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
        if (side === 'e' && Math.abs(rb.x0 - ra.x1) < .01) ov = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
        if (ov <= .2) continue;
        const o = opp[side];
        const exitEdge = (a.exit && side === 's') || (b.exit && o === 's');
        let kind = null, door = null;
        if (a.door && a.door.side === side) { kind = 'door'; door = a.id; }
        else if (b.door && b.door.side === o) { kind = 'door'; door = b.id; }
        else if ((a.arch || []).includes(side) || (b.arch || []).includes(o)) kind = 'arch';
        else if (a.always && b.always && a.type !== 'toilet' && b.type !== 'toilet' && !exitEdge) kind = 'open';
        if (kind) this.links.push({ a: a.id, b: b.id, kind, door, f: a.f });
      }
    }
    for (const r of rooms) {
      if (r.up) this.links.push({ a: r.id, b: r.up === 'f2south' ? 'corM2' : r.up, kind: 'stairs', gate: r.upGate, f: r.f });
      if (r.down) this.links.push({ a: r.id, b: r.down, kind: 'stairs', f: r.f });
      if (r.downPads) for (const p of r.downPads) this.links.push({ a: r.id, b: p.to, kind: 'stairs', f: r.f });
    }
  },
  neighbors(id, passDoor, k4f) {
    const out = [];
    for (const l of this.links) {
      if (l.a !== id && l.b !== id) continue;
      const to = l.a === id ? l.b : l.a;
      if (l.kind === 'door' && !passDoor(l.door)) continue;
      if (l.kind === 'stairs' && l.gate === 'k4f' && !k4f) continue;
      out.push({ to, link: l });
    }
    return out;
  },
  reachable(start, passDoor, k4f) { const seen = new Set([start]), q = [start]; while (q.length) { const cur = q.shift(); for (const n of this.neighbors(cur, passDoor, k4f)) if (!seen.has(n.to)) { seen.add(n.to); q.push(n.to); } } return seen; },
  path(from, to, passDoor, k4f) {
    if (from === to) return [from];
    const prev = new Map([[from, null]]), q = [from];
    while (q.length) { const cur = q.shift(); for (const n of this.neighbors(cur, passDoor, k4f)) { if (prev.has(n.to)) continue; prev.set(n.to, cur); if (n.to === to) { const p = [to]; let c = to; while (prev.get(c)) { c = prev.get(c); p.unshift(c); } return p; } q.push(n.to); } }
    return null;
  }
};

// ================= SCEN + VERIFY =================
const SCEN = {
  generate(seed) {
    const rng = mulberry32(seed), ids = sshuffle(rng, MAP.doorRooms().map(r => r.id)), roles = {};
    // Первая открытая дверь — рядом со спавном (этаж 1, южный коридор).
    const nearSpawn = ids.filter(id => ['r101', 'r102'].includes(id));
    const firstOpen = nearSpawn.length ? spick(rng, nearSpawn) : ids[0];
    roles[firstOpen] = 'open';
    const rest = ids.filter(id => id !== firstOpen);
    rest.slice(0, 15).forEach(id => roles[id] = 'key');
    const hard = rest.slice(15); hard.forEach(id => roles[id] = 'hard');
    const hardOpenCount = srndI(rng, 1, 4);
    const hardOpenPick = sshuffle(rng, hard).slice(0, hardOpenCount);
    hardOpenPick.forEach(id => roles[id] = 'open');
    const cbr = {}; for (const r of MAP.allRooms()) cbr[r.id] = MAP.containersFor(r);
    const keyIn = {}, loot = {}; let pub = 0;
    // Первый ключ гарантированно в публичной зоне (ресторан/улица) — сразу доступен.
    const pubPool = MAP.dining().flatMap(r => cbr[r.id] || []);
    if (pubPool.length) { keyIn[spick(rng, pubPool).cid] = true; pub++; }
    else if (rng() < C.PUBLIC_KEY.dining) { const p2 = MAP.dining().flatMap(r => cbr[r.id] || []); if (p2.length) { keyIn[spick(rng, p2).cid] = true; pub++; } }
    for (const t of MAP.toilets()) if (rng() < C.PUBLIC_KEY.toilet) { const p = cbr[t.id] || []; if (p.length && !keyIn[p[0].cid]) { keyIn[spick(rng, p).cid] = true; pub++; } }
    const reach = new Set(); for (const r of MAP.allRooms()) if (r.always || roles[r.id] === 'open') reach.add(r.id);
    const left = ids.filter(id => roles[id] === 'key'); let need = Math.max(0, 15 - pub), last = null; const chain = [];
    while (need > 0 && left.length) {
      let pool = last && reach.has(last) ? (cbr[last] || []) : [];
      if (!pool.length) { const rr = [...reach].filter(id => (cbr[id] || []).length); pool = cbr[spick(rng, rr)] || []; }
      const free = pool.filter(c => !keyIn[c.cid]); const c = free.length ? spick(rng, free) : spick(rng, pool);
      keyIn[c.cid] = true; const nx = left.shift(); reach.add(nx); last = nx; need--; chain.push({ key: c.cid, door: nx });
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
    return { seed, roles, keyIn, loot, chain, solvable: false };
  }
};
const VERIFY = {
  run(scen) {
    const cbr = {}; for (const r of MAP.allRooms()) cbr[r.id] = MAP.containersFor(r);
    const opened = new Set(Object.keys(scen.roles).filter(id => scen.roles[id] === 'open'));
    const pass = id => opened.has(id) || scen.roles[id] === 'open';
    let reach = ADJ.reachable('foyer', pass, false);
    if (!reach.has('corS1') || !reach.has('corE1') || !reach.has('corN1') || !reach.has('rest1') || !reach.has('street') || !reach.has('zal')) return { ok: false, why: 'spawn network blocked' };
    const taken = new Set(); let keys = 0; const plan = [];
    const collect = () => { for (const rid of reach) for (const c of (cbr[rid] || [])) if (scen.keyIn[c.cid] && !taken.has(c.cid)) { taken.add(c.cid); keys++; plan.push('key@' + c.cid); } };
    collect();
    if (keys < 1) return { ok: false, why: 'no first key reachable' };
    for (let guard = 0; guard < 40; guard++) {
      let prog = false;
      for (const l of ADJ.links) {
        if (l.kind !== 'door' || scen.roles[l.door] !== 'key' || opened.has(l.door)) continue;
        if ((reach.has(l.a) || reach.has(l.b)) && keys > 0) { keys--; opened.add(l.door); plan.push('open ' + l.door); reach = ADJ.reachable('foyer', pass, false); collect(); prog = true; }
      }
      if ([...opened].filter(id => scen.roles[id] === 'key').length >= 15) break;
      if (!prog) break;
    }
    const doorsOpened = [...opened].filter(id => scen.roles[id] === 'key').length;
    if (doorsOpened < 15) return { ok: false, why: 'chain broken at ' + doorsOpened };
    const reach4 = ADJ.reachable('foyer', pass, true);
    if (!reach4.has('boss')) return { ok: false, why: '4F unreachable' };
    if (!reach4.has('st3') || !reach4.has('st2')) return { ok: false, why: 'stairs chain broken' };
    return { ok: true, plan, doorsOpened };
  },
  make(seedStart) {
    ADJ.build();
    for (let i = 0; i < 24; i++) {
      const seed = (seedStart + i * 7919) >>> 0;
      const scen = SCEN.generate(seed);
      const v = this.run(scen);
      if (v.ok) { scen.solvable = true; L('verify', 'ПРОХОЖДЕНИЕ ДОКАЗАНО seed=' + seed + ' дверей=' + v.doorsOpened, v.plan.slice(0, 48)); return { scen, plan: v.plan }; }
      L('verify', 'seed ' + seed + ' отклонён: ' + v.why, [], null, 'debug');
    }
    const scen = SCEN.generate(seedStart >>> 0);
    const pub = MAP.dining().concat(MAP.toilets()).flatMap(r => MAP.containersFor(r));
    const keyDoors = Object.keys(scen.roles).filter(id => scen.roles[id] === 'key');
    for (const k of Object.keys(scen.keyIn)) delete scen.keyIn[k];
    keyDoors.forEach((d, i) => { const c = pub[i % pub.length]; scen.keyIn[c.cid] = true; scen.loot[c.cid] = { kind: 'key' }; });
    scen.solvable = true;
    L('verify', 'fallback-раскладка', [], null, 'warn');
    return { scen, plan: ['fallback'] };
  }
};

// ================= MAT: процедурные PBR + мировые UV =================
const MAT = {
  cache: {}, size: 512, W: null,
  tex(name, painter, bump) {
    const key = name + (bump ? '_b' : ''); if (this.cache[key]) return this.cache[key];
    const sz = this.size, t = new B.DynamicTexture('t_' + key, { width: sz, height: sz }, RT.scene, true);
    const c = t.getContext(); painter(c, sz, mulberry32(name.length * 7919 + (bump ? 13 : 1))); t.update();
    t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8;
    this.cache[key] = t; return t;
  },
  noise(c, sz, r, base, amp, scale = 6) { c.fillStyle = base; c.fillRect(0, 0, sz, sz); for (let i = 0; i < sz * scale; i++) { const g = Math.floor(r() * amp) - amp / 2; c.fillStyle = `rgba(${128 + g},${120 + g},${110 + g},.07)`; c.fillRect(r() * sz, r() * sz, 1 + r() * 3, 1 + r() * 3); } },
  pbr(name, painter, rough = .8, metal = 0, bumpPainter) {
    const m = new B.PBRMaterial('m_' + name, RT.scene);
    m.albedoTexture = this.tex(name, painter); m.roughness = rough; m.metallic = metal;
    if (bumpPainter) { m.bumpTexture = this.tex(name, bumpPainter, true); m.bumpTexture.level = .65; }
    m.maxSimultaneousLights = 6; return m;
  },
  build() {
    const W = {};
    W.wood = this.pbr('wood', (c, s, r) => {
      this.noise(c, s, r, '#4a3220', 34, 4);
      const planks = 6; for (let p = 0; p < planks; p++) {
        const y0 = p * s / planks; c.fillStyle = 'rgba(20,12,6,.55)'; c.fillRect(0, y0, s, 3);
        c.strokeStyle = 'rgba(60,40,22,.35)'; for (let i = 0; i < 10; i++) { c.lineWidth = 1; c.beginPath(); const yy = y0 + r() * s / planks; c.moveTo(0, yy); c.bezierCurveTo(s * .3, yy + r() * 5 - 2, s * .6, yy + r() * 5 - 2, s, yy); c.stroke(); }
        c.fillStyle = 'rgba(15,9,4,.5)'; c.fillRect(r() * s, y0 + s / planks * .5, 4, 4);
      }
    }, .7, 0, (c, s, r) => { this.noise(c, s, r, '#808080', 50, 5); c.fillStyle = '#4a4a4a'; for (let p = 0; p < 6; p++) c.fillRect(0, p * s / 6, s, 3); });
    W.carpet = this.pbr('carpet', (c, s, r) => {
      this.noise(c, s, r, '#4a1a20', 26, 12);
      c.strokeStyle = 'rgba(150,90,70,.28)'; c.lineWidth = 4; c.strokeRect(s * .06, s * .06, s * .88, s * .88);
      c.strokeStyle = 'rgba(150,90,70,.18)'; c.lineWidth = 2; c.strokeRect(s * .14, s * .14, s * .72, s * .72);
      c.fillStyle = 'rgba(160,100,80,.14)'; for (let i = 0; i < 24; i++) { c.beginPath(); c.arc(s * .5 + Math.cos(i / 24 * 6.28) * s * .3, s * .5 + Math.sin(i / 24 * 6.28) * s * .3, 5, 0, 7); c.fill(); }
    }, .96);
    W.wall = this.pbr('wall', (c, s, r) => {
      this.noise(c, s, r, '#3b362c', 22, 5);
      c.fillStyle = 'rgba(72,64,48,.4)'; for (let x = 0; x < s; x += s / 8) c.fillRect(x, 0, s / 20, s);
      c.fillStyle = 'rgba(30,26,18,.3)'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(r() * s, r() * s, 2 + r() * 7, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(20,16,10,.35)'; c.lineWidth = 1; for (let i = 0; i < 6; i++) { c.beginPath(); let x = r() * s, y = r() * s; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += r() * 30 - 15; y += r() * 26; c.lineTo(x, y); } c.stroke(); }
    }, .9, 0, (c, s, r) => this.noise(c, s, r, '#808080', 44, 6));
    W.wallLux = this.pbr('wallLux', (c, s, r) => {
      this.noise(c, s, r, '#432c3c', 20, 5);
      c.strokeStyle = 'rgba(160,110,100,.3)'; c.lineWidth = 2;
      for (let x = 0; x < s; x += s / 4) for (let y = 0; y < s; y += s / 4) { c.beginPath(); c.arc(x + s / 8, y + s / 8, s / 14, 0, 7); c.stroke(); c.beginPath(); c.arc(x + s / 8, y + s / 8, s / 26, 0, 7); c.stroke(); }
    }, .85);
    W.plaster = this.pbr('plaster', (c, s, r) => { this.noise(c, s, r, '#2c2925', 18, 6); c.strokeStyle = 'rgba(15,13,10,.4)'; for (let i = 0; i < 8; i++) { c.beginPath(); let x = r() * s, y = r() * s; c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += r() * 40 - 20; y += r() * 30; c.lineTo(x, y); } c.stroke(); } }, .95);
    W.tile = this.pbr('tile', (c, s, r) => {
      this.noise(c, s, r, '#4c5254', 14, 4);
      const n = 8; c.strokeStyle = 'rgba(18,20,22,.8)'; c.lineWidth = 3;
      for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s / n, 0); c.lineTo(i * s / n, s); c.stroke(); c.beginPath(); c.moveTo(0, i * s / n); c.lineTo(s, i * s / n); c.stroke(); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if ((i + j) % 2) { c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(i * s / n + 2, j * s / n + 2, s / n - 4, s / n - 4); } }
    }, .32, .05);
    W.stone = this.pbr('stone', (c, s, r) => {
      this.noise(c, s, r, '#38383c', 30, 7);
      c.strokeStyle = 'rgba(14,14,17,.7)'; c.lineWidth = 3;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const x = i * s / 5 + (j % 2) * s / 10, y = j * s / 5; c.strokeRect(x, y, s / 5, s / 5); }
    }, .9);
    W.door = this.pbr('door', (c, s, r) => {
      this.noise(c, s, r, '#3a2414', 26, 4);
      c.strokeStyle = 'rgba(20,10,4,.75)'; c.lineWidth = 5; c.strokeRect(s * .12, s * .06, s * .76, s * .4); c.strokeRect(s * .12, s * .54, s * .76, s * .4);
      c.strokeStyle = 'rgba(90,60,30,.3)'; c.lineWidth = 2; c.strokeRect(s * .18, s * .12, s * .64, s * .28); c.strokeRect(s * .18, s * .6, s * .64, s * .28);
    }, .62);
    W.metal = this.pbr('metal', (c, s, r) => this.noise(c, s, r, '#4e4a42', 24, 5), .38, .85);
    W.fabric = this.pbr('fabric', (c, s, r) => this.noise(c, s, r, '#463a50', 20, 9), .95);
    W.fabricRed = this.pbr('fabricRed', (c, s, r) => this.noise(c, s, r, '#54202a', 20, 9), .95);
    W.paper = this.pbr('paper', (c, s, r) => this.noise(c, s, r, '#84745a', 18, 4), .9);
    W.mirror = new B.PBRMaterial('m_mirror', RT.scene); W.mirror.albedoColor = new B.Color3(.42, .46, .5); W.mirror.metallic = 1; W.mirror.roughness = .08;
    W.dark = new B.StandardMaterial('m_dark', RT.scene); W.dark.diffuseColor = new B.Color3(.05, .04, .06); W.dark.specularColor = B.Color3.Black();
    W.gold = new B.PBRMaterial('m_gold', RT.scene); W.gold.albedoColor = new B.Color3(.85, .66, .2); W.gold.metallic = 1; W.gold.roughness = .28; W.gold.emissiveColor = new B.Color3(.1, .07, .02);
    W.heart = new B.PBRMaterial('m_heart', RT.scene); W.heart.albedoColor = new B.Color3(.85, .1, .15); W.heart.emissiveColor = new B.Color3(.3, .02, .05); W.heart.roughness = .4;
    W.key = new B.PBRMaterial('m_key', RT.scene); W.key.albedoColor = new B.Color3(.95, .8, .3); W.key.emissiveColor = new B.Color3(.35, .28, .07); W.key.metallic = 1; W.key.roughness = .2;
    W.flame = new B.StandardMaterial('m_flame', RT.scene); W.flame.emissiveColor = new B.Color3(1, .62, .22); W.flame.disableLighting = true;
    W.eye = new B.StandardMaterial('m_eye', RT.scene); W.eye.emissiveColor = new B.Color3(.9, .2, .1); W.eye.disableLighting = true;
    W.night = new B.StandardMaterial('m_night', RT.scene); W.night.emissiveColor = new B.Color3(.04, .06, .12); W.night.disableLighting = true;
    W.paint = new B.StandardMaterial('m_paint', RT.scene); W.paint.diffuseColor = new B.Color3(.16, .13, .17); W.paint.emissiveColor = new B.Color3(.03, .02, .04);
    W.cone = new B.StandardMaterial('m_cone', RT.scene); W.cone.emissiveColor = new B.Color3(.9, .82, .62); W.cone.alpha = .014; W.cone.disableLighting = true; W.cone.backFaceCulling = false;
    W.trim = new B.PBRMaterial('m_trim', RT.scene); W.trim.albedoColor = new B.Color3(.2, .15, .1); W.trim.roughness = .6;
    this.W = W; return W;
  },
  applyNet() {
    const base = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/';
    const sets = [
      { m: 'wood', d: 'hardwood2_diffuse.jpg', n: 'hardwood2_bump.jpg', r: 'hardwood2_roughness.jpg' },
      { m: 'door', d: 'hardwood2_diffuse.jpg', n: 'hardwood2_bump.jpg' },
      { m: 'wall', d: 'brick_diffuse.jpg', n: 'brick_bump.jpg', tint: [.42, .38, .33] },
      { m: 'stone', d: 'terrain/grasslight-big.jpg', n: 'terrain/grasslight-big-nm.jpg', tint: [.3, .32, .3] }
    ];
    for (const s of sets) {
      const m = this.W[s.m]; if (!m) continue;
      try {
        const dt = new B.Texture(base + s.d, RT.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE, () => { dt.wrapU = dt.wrapV = B.Texture.WRAP_ADDRESSMODE; dt.uScale = dt.vScale = 1; dt.anisotropicFilteringLevel = 8; m.albedoTexture = dt; if (s.tint) m.albedoColor = new B.Color3(...s.tint); }, () => L('nettex', s.m + ' fallback', [], null, 'warn'));
        if (s.n) new B.Texture(base + s.n, RT.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE, function () { this.wrapU = this.wrapV = B.Texture.WRAP_ADDRESSMODE; this.uScale = this.vScale = 1; this.level = .9; m.bumpTexture = this; }, () => {});
        if (s.r) new B.Texture(base + s.r, RT.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE, function () { this.wrapU = this.wrapV = B.Texture.WRAP_ADDRESSMODE; this.uScale = this.vScale = 1; m.metallicTexture = this; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true; }, () => {});
      } catch (e) { L('nettex', s.m, [], e, 'warn'); }
    }
  }
};

// ================= WORLD =================
const WORLD = {
  rooms: [], doors: new Map(), containers: [], pickups: [], movables: [], windows: [], stairs: [], candles: [], shards: [], projectiles: [], scorches: [], coinStreams: [],
  exitDoor: null, painting: null, flash: null, flashModel: null, cone: null, dust: null, pipeline: null, glow: null, shadow: null, hemi: null, moon: null, porch: null, facade: null, ground: null,
  _visT: 0, _dipT: 0, _dipNext: 6, sway: { x: 0, y: 0, vx: 0, vy: 0 },
  box(n, w, h, d, mat, x, y, z, p, tile) { const m = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, RT.scene); m.material = mat; m.position.set(x, y, z); if (p) m.parent = p; if (tile) this.worldUV(m, w, h, d, tile); return m; },
  cyl(n, h, dt, db, mat, x, y, z, p, t = 12) { const m = B.MeshBuilder.CreateCylinder(n, { height: h, diameterTop: dt, diameterBottom: db, tessellation: t }, RT.scene); m.material = mat; m.position.set(x, y, z); if (p) m.parent = p; return m; },
  sph(n, d, mat, x, y, z, p) { const m = B.MeshBuilder.CreateSphere(n, { diameter: d, segments: 10 }, RT.scene); m.material = mat; m.position.set(x, y, z); if (p) m.parent = p; return m; },
  // Мировые UV: текстура тайлится в метрах, а не растягивается на грань.
  worldUV(mesh, w, h, d, tile) {
    try {
      const uv = mesh.getVerticesData(B.VertexBuffer.UVKind); if (!uv) return;
      const pos = mesh.getVerticesData(B.VertexBuffer.PositionKind), nor = mesh.getVerticesData(B.VertexBuffer.NormalKind);
      for (let i = 0; i < uv.length / 2; i++) {
        const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2];
        const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
        let u, v;
        if (Math.abs(nx) > .5) { u = pz / tile; v = py / tile; }
        else if (Math.abs(ny) > .5) { u = px / tile; v = pz / tile; }
        else { u = px / tile; v = py / tile; }
        uv[i * 2] = u; uv[i * 2 + 1] = v;
      }
      mesh.updateVerticesData(B.VertexBuffer.UVKind, uv);
    } catch (e) {}
  },
  fy(f) { return (f - 1) * FLOORH; },
  rect(r) { return { x0: r.x * S, z0: r.z * S, x1: (r.x + r.w) * S, z1: (r.z + r.d) * S, f: r.f }; },
  center(r) { return { x: (r.x + r.w / 2) * S, z: (r.z + r.d / 2) * S, f: r.f }; },
  async build(progress) {
    const sc = RT.scene, W = MAT.W;
    this.hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), sc); this.hemi.intensity = .11; this.hemi.diffuse = new B.Color3(.32, .35, .48); this.hemi.groundColor = new B.Color3(.02, .02, .03);
    this.moon = new B.DirectionalLight('moon', new B.Vector3(-.4, -1, .3), sc); this.moon.intensity = .07; this.moon.diffuse = new B.Color3(.4, .45, .7);
    this.flash = new B.SpotLight('flash', RT.cam.position.clone(), new B.Vector3(0, 0, 1), .82, 3.2, sc); this.flash.intensity = 0; this.flash.range = 22; this.flash.diffuse = new B.Color3(1, .9, .72);
    this.porch = { id: 'porch', name: '', f: 1, x: 14, z: 30, w: 4, d: 3, type: 'void', always: true, furn: [] };
    for (let fi = 0; fi < 4; fi++) {
      const f = fi + 1;
      for (const r of MAP.floors[f]) { try { this.buildRoom(r, W); } catch (e) { L('room', r.id, [], e, 'error'); } }
      progress?.('Этаж ' + f, (fi + 1) / 6); await nextFrame();
    }
    try { this.buildRoom(this.porch, W); } catch (e) { L('porch', '', [], e, 'warn'); }
    try { this.buildExit(W); } catch (e) { L('exit', '', [], e, 'error'); }
    try { this.buildExterior(W); } catch (e) { L('exterior', '', [], e, 'warn'); }
    progress?.('Свет и тени', .8); await nextFrame();
    try { this.buildFlashModel(W); } catch (e) { L('flashmodel', '', [], e, 'warn'); }
    try { this.buildDust(); } catch (e) { L('dust', '', [], e, 'warn'); }
    try { this.buildPipeline(); } catch (e) { L('pipeline', '', [], e, 'warn'); }
    try { this.glow = new B.GlowLayer('glow', sc, { blurKernelSize: 32 }); this.glow.intensity = .35; if (this.cone) this.glow.addExcludedMesh(this.cone); } catch (e) { L('glow', '', [], e, 'warn'); }
    try { this.setupShadows(); } catch (e) { L('shadows', '', [], e, 'warn'); }
    progress?.('Текстуры', .92); await nextFrame();
    try { MAT.applyNet(); } catch (e) { L('nettex', '', [], e, 'warn'); }
    return this;
  },
  buildRoom(r, W) {
    const rc = this.rect(r), y = this.fy(r.f);
    const root = new B.TransformNode('root_' + r.id, RT.scene);
    const rt = { def: r, ...rc, cx: (rc.x0 + rc.x1) / 2, cz: (rc.z0 + rc.z1) / 2, root };
    this.rooms.push(rt);
    const w = rc.x1 - rc.x0, d = rc.z1 - rc.z0;
    const floorMat = r.type === 'lux' ? W.carpet : r.type === 'toilet' ? W.tile : (r.type === 'stone' || r.type === 'balcony') ? W.stone : r.type === 'corridor' ? W.carpet : r.type === 'attic' ? W.stone : W.wood;
    const fl = this.box('fl_' + r.id, w, .3, d, floorMat, rt.cx, y - .15, rt.cz, root, 2.2); fl.receiveShadows = true;
    if (!r.outdoor) {
      this.box('ce_' + r.id, w, .3, d, W.plaster, rt.cx, y + H + .15, rt.cz, root, 3);
      this.box('mold_' + r.id, w - .06, .14, d - .06, W.trim, rt.cx, y + H - .07, rt.cz, root);
    }
    const wallMat = r.type === 'lux' ? W.wallLux : r.type === 'toilet' ? W.tile : W.wall;
    if (!r.noWalls) this.buildWalls(r, rt, wallMat, root, W);
    if (r.door) this.buildDoor(r, rt, W, root);
    this.buildWindows(r, rt, W, root);
    if (r.type === 'stairs') this.buildStairs(r, rt, W, root);
    if (r.type === 'hall' || r.type === 'corridor') this.wainscot(r, rt, W, root);
    this.furnish(r, rt, W, root);
  },
  wainscot(r, rt, W, root) {
    const y = this.fy(r.f);
    for (const side of ['n', 's', 'w', 'e']) {
      const horiz = side === 'n' || side === 's';
      const len = horiz ? rt.x1 - rt.x0 : rt.z1 - rt.z0;
      if (len < 4) continue;
      const px = horiz ? rt.cx : (side === 'w' ? rt.x0 + .17 : rt.x1 - .17);
      const pz = horiz ? (side === 'n' ? rt.z0 + .17 : rt.z1 - .17) : rt.cz;
      this.box('wain_' + r.id + side, horiz ? len - .4 : .06, .1, horiz ? .06 : len - .4, W.trim, px, y + 1.15, pz, root);
    }
  },
  gapsFor(r, side) {
    const gaps = [], opp = { n: 's', s: 'n', w: 'e', e: 'w' }[side], rc = this.rect(r);
    const horiz = side === 'n' || side === 's';
    const edgeLen = horiz ? rc.x1 - rc.x0 : rc.z1 - rc.z0;
    const base = horiz ? rc.x0 : rc.z0;
    if (r.door && r.door.side === side) { const c = r.door.at * edgeLen; gaps.push([c - DW / 2, c + DW / 2, 'door', r.id]); }
    if (r.arch && r.arch.includes(side)) gaps.push([edgeLen / 2 - AW / 2, edgeLen / 2 + AW / 2, 'arch', null]);
    if (r.exit && side === 's') gaps.push([edgeLen / 2 - EXITW / 2, edgeLen / 2 + EXITW / 2, 'exit', null]);
    const all = MAP.allRooms().concat([this.porch]);
    for (const o of all) {
      if (o.id === r.id || o.f !== r.f) continue;
      const oc = this.rect(o); let a = -1, b = -1;
      if (side === 'n' && Math.abs(oc.z1 - rc.z0) < .01) { a = Math.max(rc.x0, oc.x0) - base; b = Math.min(rc.x1, oc.x1) - base; }
      if (side === 's' && Math.abs(oc.z0 - rc.z1) < .01) { a = Math.max(rc.x0, oc.x0) - base; b = Math.min(rc.x1, oc.x1) - base; }
      if (side === 'w' && Math.abs(oc.x1 - rc.x0) < .01) { a = Math.max(rc.z0, oc.z0) - base; b = Math.min(rc.z1, oc.z1) - base; }
      if (side === 'e' && Math.abs(oc.x0 - rc.x1) < .01) { a = Math.max(rc.z0, oc.z0) - base; b = Math.min(rc.z1, oc.z1) - base; }
      if (b > a) {
        const oHoriz = opp === 'n' || opp === 's';
        if (o.door && o.door.side === opp) { const oLen = oHoriz ? oc.x1 - oc.x0 : oc.z1 - oc.z0; const gc = (oHoriz ? oc.x0 : oc.z0) + o.door.at * oLen - base; gaps.push([gc - DW / 2, gc + DW / 2, 'door', o.id]); }
        else if (o.arch && o.arch.includes(opp)) { const gc = (oHoriz ? (oc.x0 + oc.x1) / 2 : (oc.z0 + oc.z1) / 2) - base; gaps.push([gc - AW / 2, gc + AW / 2, 'arch', null]); }
        else {
          const exitEdge = (r.exit && side === 's') || (o.exit && opp === 's');
          if (r.always && o.always && !r.door && !o.door && r.type !== 'toilet' && o.type !== 'toilet' && !exitEdge) gaps.push([a, b, 'open', null]);
        }
      }
      // Перпендикулярные/перекрывающиеся коридоры: участки ребра внутри другой
      // всегда-открытой комнаты остаются сквозными (без стены).
      if (r.always && o.always && r.type !== 'toilet' && o.type !== 'toilet') {
        const eps = .06;
        let ia = -1, ib = -1;
        if (horiz) { const z = side === 'n' ? rc.z0 : rc.z1; if (z > oc.z0 + eps && z < oc.z1 - eps) { ia = Math.max(rc.x0, oc.x0 + eps) - base; ib = Math.min(rc.x1, oc.x1 - eps) - base; } }
        else { const x = side === 'w' ? rc.x0 : rc.x1; if (x > oc.x0 + eps && x < oc.x1 - eps) { ia = Math.max(rc.z0, oc.z0 + eps) - base; ib = Math.min(rc.z1, oc.z1 - eps) - base; } }
        if (ib > ia) gaps.push([ia, ib, 'open', null]);
      }
    }
    return gaps.sort((x, y2) => x[0] - y2[0]);
  },
  buildWalls(r, rt, mat, root, W) {
    const y = this.fy(r.f);
    for (const side of ['n', 's', 'w', 'e']) {
      const horiz = side === 'n' || side === 's';
      const len = horiz ? rt.x1 - rt.x0 : rt.z1 - rt.z0;
      const gaps = this.gapsFor(r, side);
      let cur = 0; const segs = [];
      for (const g of gaps) { if (g[0] > cur) segs.push([cur, Math.min(g[0], len), 'wall']); cur = Math.max(cur, g[1]); if (g[2] !== 'open') segs.push([g[0], g[1], g[2], g[3]]); }
      if (cur < len) segs.push([cur, len, 'wall']);
      for (const sg of segs) {
        const [a, b, kind] = sg;
        if (b - a < .04) continue;
        const mid = (a + b) / 2, sl = b - a;
        const px = horiz ? rt.x0 + mid : (side === 'w' ? rt.x0 : rt.x1);
        const pz = horiz ? (side === 'n' ? rt.z0 : rt.z1) : rt.z0 + mid;
        const w = horiz ? sl : WALL_T, d = horiz ? WALL_T : sl;
        if (kind === 'wall') {
          const m = this.box('w_' + r.id + side + a.toFixed(1), w, H, d, mat, px, y + H / 2, pz, root, 2.4); m.receiveShadows = true;
          this.box('bb_' + r.id + side + a.toFixed(1), w + .02, .22, d + .08, W.trim, px, y + .11, pz, root);
          NAV.segs.push({ x1: px - w / 2, z1: pz - d / 2, x2: px + w / 2, z2: pz + d / 2, f: r.f, kind: 'wall', cx: px, cz: pz, horiz });
        } else {
          const gh = kind === 'door' ? DOOR_H : kind === 'exit' ? DOOR_H + .5 : ARCH_H;
          const hh = H - gh;
          if (hh > .05) { const hd = this.box('hdr_' + r.id + side + a.toFixed(1), w, hh, d, mat, px, y + gh + hh / 2, pz, root, 2.4); hd.receiveShadows = true; }
          const fw = horiz ? .18 : WALL_T + .16, fd = horiz ? WALL_T + .16 : .18;
          this.box('j1_' + r.id + side + a.toFixed(1), fw, gh, fd, W.trim, horiz ? rt.x0 + a : px, y + gh / 2, horiz ? pz : rt.z0 + a, root);
          this.box('j2_' + r.id + side + a.toFixed(1), fw, gh, fd, W.trim, horiz ? rt.x0 + b : px, y + gh / 2, horiz ? pz : rt.z0 + b, root);
          this.box('lin_' + r.id + side + a.toFixed(1), horiz ? sl + .36 : WALL_T + .2, .2, horiz ? WALL_T + .2 : sl + .36, W.trim, px, y + gh + .1, pz, root);
          this.box('thr_' + r.id + side + a.toFixed(1), horiz ? sl : WALL_T + .12, .05, horiz ? WALL_T + .12 : sl, W.trim, px, y + .025, pz, root);
        }
      }
    }
  },
  buildDoor(r, rt, W, root) {
    const side = r.door.side, y = this.fy(r.f), horiz = side === 'n' || side === 's';
    const len = horiz ? rt.x1 - rt.x0 : rt.z1 - rt.z0, c = r.door.at * len;
    const gapA = c - DW / 2;
    let hx, hz, baseRot, sign;
    if (side === 'n') { hx = rt.x0 + gapA; hz = rt.z0; baseRot = 0; sign = -1; }
    if (side === 's') { hx = rt.x0 + gapA; hz = rt.z1; baseRot = 0; sign = 1; }
    if (side === 'w') { hx = rt.x0; hz = rt.z0 + gapA; baseRot = -Math.PI / 2; sign = 1; }
    if (side === 'e') { hx = rt.x1; hz = rt.z0 + gapA; baseRot = -Math.PI / 2; sign = -1; }
    const pivot = new B.TransformNode('dp_' + r.id, RT.scene); pivot.position.set(hx, y, hz); pivot.parent = root;
    const leafW = DW - .2, leafH = DOOR_H - .1;
    const leaf = this.box('d_' + r.id, leafW, leafH, .14, W.door, leafW / 2 + .08, leafH / 2 + .03, 0, pivot, 1.2);
    this.box('dp1_' + r.id, leafW * .6, leafH * .28, .17, W.door, leafW / 2 + .08, leafH * .72, 0, pivot);
    this.box('dp2_' + r.id, leafW * .6, leafH * .32, .17, W.door, leafW / 2 + .08, leafH * .3, 0, pivot);
    const knob = this.sph('dk_' + r.id, .15, W.metal, leafW - .16, 1.5, .11, pivot);
    this.sph('dk2_' + r.id, .15, W.metal, leafW - .16, 1.5, -.11, pivot);
    this.box('dpl_' + r.id, .22, .36, .03, W.metal, leafW - .16, 1.5, .08, pivot);
    this.box('dpl2_' + r.id, .22, .36, .03, W.metal, leafW - .16, 1.5, -.08, pivot);
    const plate = this.box('dnum_' + r.id, .52, .3, .03, W.gold, leafW / 2 + .08, 2.4, .09, pivot);
    try {
      const nt = new B.DynamicTexture('dn_' + r.id, { width: 128, height: 64 }, RT.scene, false);
      const nc = nt.getContext(); nc.fillStyle = '#241a08'; nc.fillRect(0, 0, 128, 64); nc.fillStyle = '#e8c86a'; nc.font = 'bold 40px monospace'; nc.textAlign = 'center'; nc.fillText(r.name.replace(/\D/g, '') || '•', 64, 46); nt.update();
      const pm = new B.StandardMaterial('dnm_' + r.id, RT.scene); pm.diffuseTexture = nt; pm.emissiveColor = new B.Color3(.1, .08, .03); plate.material = pm;
    } catch (e) {}
    leaf.metadata = { interact: 'door', id: r.id }; knob.metadata = { interact: 'door', id: r.id };
    const role = RT.scen.roles[r.id] || 'hard';
    const state = role === 'open' ? 'open' : role === 'key' ? 'locked' : 'hard';
    const door = { id: r.id, roomId: r.id, f: r.f, pivot, leaf, state, role, angle: state === 'open' ? 1.85 : 0, target: state === 'open' ? 1.85 : 0, baseRot, sign, horiz, rattle: 0, cx: hx + (horiz ? DW / 2 : 0), cz: hz + (horiz ? 0 : DW / 2) };
    pivot.rotation.y = baseRot + door.angle * sign;
    this.doors.set(r.id, door);
  },
  buildWindows(r, rt, W, root) {
    if (!r.win) return; const y = this.fy(r.f);
    for (const side of r.win) {
      const horiz = side === 'n' || side === 's';
      const len = horiz ? rt.x1 - rt.x0 : rt.z1 - rt.z0;
      const n = Math.max(1, Math.floor(len / 7));
      for (let i = 0; i < n; i++) {
        const c = (i + .5) / n * len;
        let x, z, w, d;
        if (side === 'n') { x = rt.x0 + c; z = rt.z0 + .17; w = 2.2; d = .06; }
        if (side === 's') { x = rt.x0 + c; z = rt.z1 - .17; w = 2.2; d = .06; }
        if (side === 'w') { x = rt.x0 + .17; z = rt.z0 + c; w = .06; d = 2.2; }
        if (side === 'e') { x = rt.x1 - .17; z = rt.z0 + c; w = .06; d = 2.2; }
        const wm = W.night.clone('wm_' + r.id + i);
        this.box('win_' + r.id + i, w, 2.4, d, wm, x, y + 2.6, z, root);
        this.box('wf_' + r.id + i, w + .34, 2.74, d + .14, W.trim, x, y + 2.6, z, root);
        this.box('wmull_' + r.id + i, horiz ? .08 : w, 2.4, horiz ? d + .02 : .08, W.trim, x, y + 2.6, z, root);
        this.box('wmul2_' + r.id + i, horiz ? w : .08, .08, horiz ? .08 : d, W.trim, x, y + 2.6, z, root);
        this.box('wsill_' + r.id + i, horiz ? w + .5 : .5, .1, horiz ? .5 : d + .5, W.trim, x, y + 1.32, z, root);
        this.box('cur1_' + r.id + i, horiz ? .5 : .12, 2.9, horiz ? .12 : .5, W.fabricRed, x - (horiz ? w / 2 + .2 : 0), y + 2.7, z - (horiz ? 0 : d / 2 + .2), root);
        this.box('cur2_' + r.id + i, horiz ? .5 : .12, 2.9, horiz ? .12 : .5, W.fabricRed, x + (horiz ? w / 2 + .2 : 0), y + 2.7, z + (horiz ? 0 : d / 2 + .2), root);
        this.windows.push({ f: r.f, x, z, mat: wm, room: r.id });
      }
    }
  },
  buildStairs(r, rt, W, root) {
    const y = this.fy(r.f), n = 9, sw = (rt.x1 - rt.x0) * .82, sd = (rt.z1 - rt.z0) / n;
    for (let i = 0; i < n; i++) {
      this.box('st_' + r.id + i, sw, .3, sd, W.wood, rt.cx, y + .15 + i * .27, rt.z0 + (i + .5) * sd, root, 1.4);
      this.box('stn_' + r.id + i, sw, .06, .1, W.trim, rt.cx, y + .32 + i * .27, rt.z0 + i * sd + .05, root);
      for (const sx of [-1, 1]) this.box('bal_' + r.id + sx + i, .07, .95, .07, W.trim, rt.cx + sx * (sw / 2 + .08), y + .5 + i * .27, rt.z0 + (i + .5) * sd, root);
    }
    for (const sx of [-1, 1]) for (let i = 0; i < n; i++) this.box('rail_' + r.id + sx + i, .1, .1, sd + .02, W.trim, rt.cx + sx * (sw / 2 + .08), y + 1.05 + i * .27, rt.z0 + (i + .5) * sd, root);
    if (r.up) this.stairs.push({ f: r.f, x: rt.cx, z: rt.cz, r: 1.5 * S, to: r.up, gate: r.upGate, label: r.upGate ? 'Чердак' : 'Вверх' });
    if (r.down) this.stairs.push({ f: r.f, x: rt.cx, z: rt.cz + 1.5, r: 1.1 * S, to: r.down, label: 'Вниз' });
    if (r.downPads) for (const p of r.downPads) this.stairs.push({ f: r.f, x: p.x * S, z: p.z * S, r: 1.1 * S, to: p.to, label: 'Вниз' });
  },
  furnish(r, rt, W, root) {
    const rng = mulberry32(RT.seed + r.id.length * 31 + r.f * 7), y = this.fy(r.f);
    const slots = [], margin = 1.3;
    for (let i = 0; i < 4; i++) {
      const t = (i + .5) / 4;
      slots.push({ x: rt.x0 + t * (rt.x1 - rt.x0), z: rt.z0 + margin, rot: 0 });
      slots.push({ x: rt.x0 + t * (rt.x1 - rt.x0), z: rt.z1 - margin, rot: Math.PI });
      slots.push({ x: rt.x0 + margin, z: rt.z0 + t * (rt.z1 - rt.z0), rot: Math.PI / 2 });
      slots.push({ x: rt.x1 - margin, z: rt.z0 + t * (rt.z1 - rt.z0), rot: -Math.PI / 2 });
    }
    const shuffled = sshuffle(rng, slots); let si = 0;
    const contDefs = MAP.containersFor(r), contIdx = {};
    for (const kind of (r.furn || [])) {
      const slot = shuffled[si++ % shuffled.length];
      const x = clamp(slot.x + srndI(rng, -1, 1) * .3, rt.x0 + .9, rt.x1 - .9);
      const z = clamp(slot.z + srndI(rng, -1, 1) * .3, rt.z0 + .9, rt.z1 - .9);
      try { this.spawnFurniture(kind, r, x, y, z, slot.rot, W, contDefs, contIdx, rng, root); } catch (e) { L('furn', r.id + ':' + kind, [], e, 'warn'); }
    }
  },
  solid(x, z, hw, hd, f) { NAV.solids.push({ x0: x - hw, z0: z - hd, x1: x + hw, z1: z + hd, f }); },
  spawnFurniture(kind, r, x, y, z, rot, W, contDefs, contIdx, rng, root) {
    const g = new B.TransformNode('f_' + kind + '_' + this.movables.length + '_' + Math.round(x * 10), RT.scene);
    g.position.set(x, y, z); g.rotation.y = rot; if (root) g.parent = root;
    const addMov = (mass, size, throwable, hw, hd) => { const mv = { id: 'mv' + this.movables.length, kind, x, z, f: r.f, y: g.position.y, restY: g.position.y, vx: 0, vz: 0, vy: 0, mass, size, hw, hd, mesh: g, fallen: false, fallT: 0, held: false, throwable: !!throwable, flying: false, pushCd: 0 }; g.metadata = { interact: 'movable', mvid: mv.id }; this.movables.push(mv); return mv; };
    const cont = (mesh, lid, lidType) => {
      const idx = contIdx[kind] = (contIdx[kind] || 0); contIdx[kind]++;
      const def = contDefs.find(c => (c.kind === kind || (kind === 'vaseOnTable' && c.kind === 'vase' && c.onTable)) && c.cid.endsWith(':' + idx));
      if (!def) return;
      const c = { ...def, x, z, y: def.onTable ? y + 1.12 : y, mesh: g, lid, lidType, opened: false, spawned: false, anim: null, animT: 0, roll: RT.scen.loot[def.cid] || { kind: 'none' } };
      if (def.onTable) g.position.y = y + 1.12;
      mesh.metadata = { interact: 'container', cid: def.cid }; if (lid && lid.metadata !== undefined) lid.metadata = { interact: 'container', cid: def.cid };
      this.containers.push(c);
    };
    switch (kind) {
      case 'bed': case 'bed2': { const w = kind === 'bed2' ? 3.2 : 2.2; this.box('bed', w, .5, 4, W.wood, 0, .25, 0, g, 1.5); this.box('mat', w - .2, .35, 3.8, W.fabric, 0, .65, 0, g); this.box('head', w, 1.6, .25, W.wood, 0, .8, -2, g); this.box('pillow', w * .6, .25, .8, W.paper, 0, .95, -1.4, g); this.solid(x, z, w / 2 + .1, 2.1, r.f); break; }
      case 'wardrobe': { const body = this.box('wd', 2.2, 3.4, 1, W.wood, 0, 1.7, 0, g, 1.4); const piv = new B.TransformNode('wdp', RT.scene); piv.parent = g; piv.position.set(-1.1, 0, .55); const lid = this.box('wdDoor', 1.05, 3.2, .08, W.door, .55, 1.7, 0, piv, 1.2); this.box('wdDoor2', 1.05, 3.2, .08, W.door, .55, 1.7, .55, g, 1.2); this.box('wdTop', 2.3, .14, 1.1, W.trim, 0, 3.45, 0, g); cont(body, piv, 'swing'); this.solid(x, z, 1.2, .6, r.f); break; }
      case 'drawer': { const m = this.box('dr', 1.2, 1.1, .9, W.wood, 0, .55, 0, g, 1); const lid = this.box('drD', 1.1, .3, .8, W.door, 0, .8, 0, g); this.sph('drK', .08, W.metal, 0, .8, .42, g); cont(m, lid, 'slide'); this.solid(x, z, .65, .5, r.f); break; }
      case 'chest': { const m = this.box('ch', 1.6, .9, 1, W.wood, 0, .45, 0, g, 1); const piv = new B.TransformNode('chp', RT.scene); piv.parent = g; piv.position.set(0, .9, -.5); const lid = this.box('chL', 1.6, .2, 1, W.door, 0, .1, .5, piv); this.box('chB', 1.62, .12, .12, W.metal, 0, .5, .5, g); cont(m, piv, 'lid'); this.solid(x, z, .85, .55, r.f); break; }
      case 'box': { const m = this.box('bx', .9, .7, .9, W.paper, 0, .35, 0, g); const lid = this.box('bxL', .95, .1, .95, W.paper, 0, .75, 0, g); cont(m, lid, 'pop'); addMov(4, .5, true, .48, .48); break; }
      case 'vase': case 'vaseOnTable': { const m = this.cyl('vs', 1, .3, .55, W.tile, 0, .5, 0, g); this.cyl('vsN', .3, .18, .3, W.tile, 0, 1.05, 0, g); cont(m, null, 'break'); addMov(2, .3, true, .3, .3); break; }
      case 'table': { this.box('tb', 2.2, .12, 1.4, W.wood, 0, 1.05, 0, g, 1.2); for (const [lx, lz] of [[-1, -.6], [1, -.6], [-1, .6], [1, .6]]) this.box('tl', .12, 1, .12, W.wood, lx, .5, lz, g); this.solid(x, z, 1.15, .75, r.f); break; }
      case 'chair': { this.box('cs', .8, .1, .8, W.wood, 0, .6, 0, g); this.box('cb', .8, 1, .1, W.wood, 0, 1.1, -.4, g); for (const [lx, lz] of [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]) this.box('cl', .08, .6, .08, W.wood, lx, .3, lz, g); addMov(6, .45, true, .42, .42); break; }
      case 'lamp': { this.cyl('lp', 1.8, .08, .12, W.metal, 0, .9, 0, g); this.cyl('ls', .5, .5, .7, W.fabricRed, 0, 1.9, 0, g); const flame = this.sph('lf', .16, W.flame, 0, 1.85, 0, g); const pl = new B.PointLight('pl' + this.candles.length, new B.Vector3(x, y + 2, z), RT.scene); pl.intensity = .5; pl.range = 10; pl.diffuse = new B.Color3(1, .65, .3); this.candles.push({ pl, flame, ph: rng() * 7, x, z, f: r.f }); this.solid(x, z, .3, .3, r.f); break; }
      case 'sconce': { this.box('sc', .16, .4, .12, W.metal, 0, 2.3, 0, g); const flame = this.sph('scf', .12, W.flame, 0, 2.55, .08, g); const pl = new B.PointLight('sc' + this.candles.length, new B.Vector3(x, y + 2.5, z), RT.scene); pl.intensity = .3; pl.range = 7; pl.diffuse = new B.Color3(1, .6, .28); this.candles.push({ pl, flame, ph: rng() * 7, x, z, f: r.f }); break; }
      case 'chandelier': { this.cyl('chR', .8, .05, .05, W.metal, 0, H - .5, 0, g); this.cyl('chB', .3, 1.4, 1.0, W.metal, 0, H - 1, 0, g, 8); const flames = []; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; flames.push(this.sph('chf' + i, .12, W.flame, Math.cos(a) * .6, H - .95, Math.sin(a) * .6, g)); } const pl = new B.PointLight('ch' + this.candles.length, new B.Vector3(x, y + H - 1.1, z), RT.scene); pl.intensity = .7; pl.range = 15; pl.diffuse = new B.Color3(1, .7, .35); this.candles.push({ pl, flame: flames[0], ph: rng() * 7, x, z, f: r.f, multi: flames }); this.box('rose_' + this.candles.length, 1.2, .08, 1.2, W.trim, 0, H - .04, 0, g); break; }
      case 'lampPost': { this.cyl('lpp', 3.4, .1, .14, W.metal, 0, 1.7, 0, g); this.sph('lph', .4, W.flame, 0, 3.5, 0, g); const pl = new B.PointLight('lp' + this.candles.length, new B.Vector3(x, y + 3.5, z), RT.scene); pl.intensity = .6; pl.range = 14; pl.diffuse = new B.Color3(1, .75, .4); this.candles.push({ pl, flame: null, ph: rng() * 7, x, z, f: r.f }); this.solid(x, z, .2, .2, r.f); break; }
      case 'bookshelf': { this.box('bs', 2, 3, .6, W.wood, 0, 1.5, 0, g, 1.4); for (let i = 0; i < 4; i++) this.box('bk' + i, 1.8, .5, .4, W.fabricRed, 0, .5 + i * .7, .1, g); this.solid(x, z, 1.05, .35, r.f); break; }
      case 'rug': this.box('rug', 3.5, .04, 2.5, W.carpet, 0, .02, 0, g, 1.6); break;
      case 'runner': { const horiz = (rt.x1 - rt.x0) > (rt.z1 - rt.z0); this.box('run', horiz ? (rt.x1 - rt.x0) - 1.2 : 1.6, .03, horiz ? 1.6 : (rt.z1 - rt.z0) - 1.2, W.carpet, 0, .02, 0, g, 1.6); break; }
      case 'mirror': this.box('mr', 1.2, 2.2, .1, W.mirror, 0, 1.8, 0, g); this.box('mrf', 1.4, 2.4, .08, W.gold, 0, 1.8, -.03, g); break;
      case 'painting': { this.box('pt', 1.6, 1.2, .08, W.paint, 0, 2.4, 0, g); this.box('ptf', 1.8, 1.4, .06, W.gold, 0, 2.4, -.02, g); break; }
      case 'paintingBig': { const m = this.box('ptb', 4, 3.4, .1, W.paint, 0, 2.6, 0, g); this.box('ptbf', 4.4, 3.8, .08, W.gold, 0, 2.6, -.03, g); m.metadata = { interact: 'painting' }; this.painting = { mesh: m, x, y: y + 2.6, z, f: r.f }; break; }
      case 'gramophone': { const m = this.box('gr', .8, .6, .8, W.wood, 0, .3, 0, g); this.cyl('grh', .8, .9, .2, W.metal, 0, 1, 0, g); m.metadata = { interact: 'gramophone' }; this.solid(x, z, .45, .45, r.f); break; }
      case 'radio': { const m = this.box('rd', .9, .6, .5, W.wood, 0, .9, 0, g); this.box('rdt', .8, .5, .4, W.wood, 0, .35, 0, g); m.metadata = { interact: 'radio' }; break; }
      case 'plant': this.cyl('pp', .6, .5, .4, W.tile, 0, .3, 0, g); this.sph('pl', 1.1, W.fabric, 0, 1.1, 0, g); addMov(8, .5, false, .5, .5); break;
      case 'column': { this.cyl('col', H, .7, .8, W.plaster, 0, H / 2, 0, g, 14); this.box('colB', 1.1, .3, 1.1, W.trim, 0, .15, 0, g); this.box('colT', 1.1, .3, 1.1, W.trim, 0, H - .15, 0, g); this.solid(x, z, .5, .5, r.f); break; }
      case 'bench': { this.box('bn', 2.2, .14, .6, W.wood, 0, .55, 0, g); this.box('bnl1', .12, .55, .5, W.wood, -.95, .27, 0, g); this.box('bnl2', .12, .55, .5, W.wood, .95, .27, 0, g); this.solid(x, z, 1.15, .35, r.f); break; }
      case 'sink': this.box('sk', 1, .9, .7, W.tile, 0, .45, 0, g); this.cyl('skb', .2, .7, .7, W.tile, 0, 1, 0, g); this.solid(x, z, .55, .4, r.f); break;
      case 'toilet': this.box('tt', .7, .8, .9, W.tile, 0, .4, 0, g); this.box('ttt', .7, .8, .25, W.tile, 0, 1, -.4, g); this.solid(x, z, .4, .5, r.f); break;
      case 'counter': this.box('ct', 4, 1.2, 1, W.wood, 0, .6, 0, g, 1.4); this.box('ctT', 4.2, .1, 1.2, W.trim, 0, 1.25, 0, g); this.solid(x, z, 2.1, .6, r.f); break;
      case 'easel': this.box('ea', 1.4, 2, .1, W.paper, 0, 1.4, 0, g); this.box('eal', .1, 2.4, .1, W.wood, -.6, 1.2, .2, g); this.box('ear', .1, 2.4, .1, W.wood, .6, 1.2, .2, g); this.solid(x, z, .75, .3, r.f); break;
      case 'crate': this.box('cr', 1.1, 1.1, 1.1, W.wood, 0, .55, 0, g, 1.1); addMov(14, .6, true, .56, .56); break;
      case 'candles': { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, cx2 = Math.cos(a) * 3, cz2 = Math.sin(a) * 3; this.cyl('cd' + i, .5, .1, .12, W.paper, cx2, .25, cz2, g); const fl = this.sph('cdf' + i, .1, W.flame, cx2, .55, cz2, g); this.candles.push({ pl: null, flame: fl, ph: rng() * 7, x: x + cx2, z: z + cz2, f: r.f }); } break; }
      case 'beams': { for (let i = 0; i < 4; i++) this.box('beam' + i, rt.x1 - rt.x0, .3, .4, W.wood, 0, H - .2, (i - 1.5) * 4, g, 2); break; }
      case 'cobweb': { const m = this.box('web', 1.4, .02, 1.4, W.paper, 0, H - .3, 0, g); m.rotation.z = .5; m.visibility = .25; m.isPickable = false; break; }
    }
  },
  buildExit(W) {
    const f = MAP.room('foyer'), rc = this.rect(f), y = this.fy(1);
    const cx = (rc.x0 + rc.x1) / 2, z = rc.z1;
    const pivot = new B.TransformNode('exitP', RT.scene); pivot.position.set(cx - EXITW / 2, y, z);
    const leaf = this.box('exitD', EXITW, DOOR_H + .4, .22, W.door, EXITW / 2, (DOOR_H + .4) / 2, 0, pivot, 1.3); leaf.metadata = { interact: 'exit' };
    this.box('exitP1', EXITW * .6, 1.2, .26, W.door, EXITW / 2, 2.4, 0, pivot);
    this.box('exitP2', EXITW * .6, 1.4, .26, W.door, EXITW / 2, 1.1, 0, pivot);
    const chains = [];
    for (let i = 0; i < 3; i++) { const ch = this.box('chain' + i, EXITW + .4, .16, .3, W.metal, EXITW / 2, 1 + i * 1.15, .2, pivot); ch.metadata = { interact: 'exit' }; chains.push(ch); for (let k = 0; k < 6; k++) { const l = this.cyl('chl' + i + k, .2, .12, .12, W.metal, (k + .5) * (EXITW + .4) / 6 - (EXITW + .4) / 2 + EXITW / 2, 1 + i * 1.15, .2, pivot); l.rotation.z = Math.PI / 2; l.metadata = { interact: 'exit' }; } }
    const lock = this.box('exitLock', .42, .55, .32, W.metal, EXITW - .5, 1.6, .26, pivot); lock.metadata = { interact: 'exit' };
    const light = new B.PointLight('exitLight', new B.Vector3(cx, y + 2, z + 2), RT.scene); light.intensity = 0; light.range = 22; light.diffuse = new B.Color3(1, 1, .95);
    const glowPlane = this.box('exitGlow', EXITW, DOOR_H + .4, .05, W.flame, EXITW / 2, (DOOR_H + .4) / 2, .32, pivot); glowPlane.visibility = 0; glowPlane.isPickable = false;
    this.exitDoor = { pivot, leaf, chains, lock, light, glowPlane, state: 'chained', stage: 0, x: cx, z, f: 1, angle: 0 };
  },
  buildExterior(W) {
    this.ground = this.box('ground', 220, .5, 220, W.stone, 16 * S, -.4, 10 * S, null, 3); this.ground.receiveShadows = true;
    const facade = new B.TransformNode('facade', RT.scene); this.facade = facade;
    const bw = 32 * S, bd = 45 * S, bh = FLOORH * 3 + 4;
    this.box('fac', bw + 2, bh, bd + 2, W.wall, 16 * S, bh / 2, 7.5 * S, facade, 3);
    const roof = this.cyl('roof', 6, 0, bw * 1.1, W.dark, 16 * S, bh + 3, 7.5 * S, facade, 4); roof.rotation.y = Math.PI / 4;
    for (let fl = 0; fl < 3; fl++) for (let i = 0; i < 6; i++) this.box('fw' + fl + i, 2, 2.6, .3, Math.random() < .3 ? W.flame : W.night, (4 + i * 5) * S, 2.5 + fl * FLOORH, 7.5 * S - bd / 2 - 1.2, facade);
    facade.setEnabled(false);
  },
  buildFlashModel(W) {
    const g = new B.TransformNode('flashModel', RT.scene); g.parent = RT.cam; g.position.set(.34, -.32, .62); g.rotation.set(.1, -.1, 0);
    this.cyl('fmBody', .4, .085, .095, W.metal, 0, 0, 0, g).rotation.x = Math.PI / 2;
    this.cyl('fmHead', .15, .15, .09, W.metal, 0, 0, .26, g).rotation.x = Math.PI / 2;
    this.cyl('fmBezel', .03, .155, .155, W.dark, 0, 0, .33, g).rotation.x = Math.PI / 2;
    const lens = this.cyl('fmLens', .02, .12, .12, W.flame, 0, 0, .345, g); lens.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) this.cyl('fmRing' + i, .018, .1, .1, W.dark, 0, 0, -.12 + i * .07, g).rotation.x = Math.PI / 2;
    this.box('fmClip', .02, .05, .2, W.metal, .09, .02, -.05, g);
    this.cyl('fmTail', .05, .08, .08, W.dark, 0, 0, -.22, g).rotation.x = Math.PI / 2;
    this.flashModel = g; this.flashLens = lens;
    const cone = this.cyl('flashCone', 11, .2, 4.6, W.cone, 0, 0, 5.6, RT.cam, 20); cone.rotation.x = Math.PI / 2; cone.isPickable = false;
    this.cone = cone;
  },
  buildDust() {
    const ps = new B.ParticleSystem('dust', 450, RT.scene);
    const t = new B.DynamicTexture('dustT', 32, RT.scene, false); const c = t.getContext();
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,240,220,.8)'); g.addColorStop(1, 'rgba(255,240,220,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); t.update();
    ps.particleTexture = t; ps.emitter = RT.cam.position;
    ps.minEmitBox = new B.Vector3(-8, -2, -8); ps.maxEmitBox = new B.Vector3(8, 3, 8);
    ps.color1 = new B.Color4(.8, .75, .65, .09); ps.color2 = new B.Color4(.6, .6, .55, .05); ps.colorDead = new B.Color4(0, 0, 0, 0);
    ps.minSize = .02; ps.maxSize = .06; ps.minLifeTime = 4; ps.maxLifeTime = 9; ps.emitRate = 55;
    ps.direction1 = new B.Vector3(-.05, -.02, -.05); ps.direction2 = new B.Vector3(.05, .02, .05);
    ps.minEmitPower = .02; ps.maxEmitPower = .08; ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    ps.start(); this.dust = ps;
  },
  buildPipeline() {
    const p = new B.DefaultRenderingPipeline('pipe', true, RT.scene, [RT.cam]);
    p.fxaaEnabled = true; p.bloomEnabled = true; p.bloomThreshold = .86; p.bloomWeight = .18; p.bloomKernel = 64;
    p.grainEnabled = RT.quality !== 'low'; p.grain.intensity = 8; p.grain.animated = true;
    p.chromaticAberrationEnabled = RT.quality === 'high'; p.chromaticAberration.aberrationAmount = 4;
    p.imageProcessing.vignetteEnabled = true; p.imageProcessing.vignetteWeight = 1.9;
    p.imageProcessing.contrast = 1.1; p.imageProcessing.exposure = .92;
    this.pipeline = p;
  },
  setupShadows() {
    const st = window.Settings?.current?.shadows || 'medium';
    if (st === 'off' || st === 'simple' || RT.quality === 'low') return;
    const size = Math.min(st === 'ultra' ? 2048 : st === 'high' ? 1024 : 512, RT.isMobile ? 1024 : 2048);
    const sg = new B.ShadowGenerator(size, this.flash);
    sg.useBlurExponentialShadowMap = true; sg.blurKernel = 16; sg.bias = .002; sg.normalBias = .02;
    for (const d of this.doors.values()) sg.addShadowCaster(d.leaf);
    for (const m of this.movables) for (const mm of m.mesh.getChildMeshes()) sg.addShadowCaster(mm);
    this.shadow = sg;
  },
  spawnPickup(kind, n, x, y, z, f, scatter = true, vx = 0, vz = 0) {
    const W = MAT.W; let mesh;
    if (kind === 'coin') mesh = this.cyl('coin', .05, .34, .34, W.gold, x, y, z, null, 14);
    else if (kind === 'heart') mesh = this.sph('heart', .5, W.heart, x, y, z);
    else mesh = this.box('key', .5, .12, .2, W.key, x, y, z);
    const p = { id: 'pk' + this.pickups.length + '_' + Math.round(x * 97 + z * 31 + this.pickups.length * 7), kind, n, x, y, z, f, vx: scatter ? (vx || rnd(-1.6, 1.6)) : 0, vy: scatter ? rnd(1.6, 3.2) : 0, vz: scatter ? (vz || rnd(-1.6, 1.6)) : 0, mesh, rest: !scatter, taken: false, spin: rnd(0, 6) };
    mesh.metadata = { interact: 'pickup', pid: p.id };
    if (kind === 'key' || kind === 'exitkey') { const gl = this.sph('keyGlow', .6, W.flame, 0, 0, 0, mesh); gl.visibility = .18; gl.isPickable = false; }
    this.pickups.push(p); return p;
  },
  spawnThrowables() {
    const cors = this.rooms.filter(r => r.def.type === 'corridor');
    const rng = mulberry32(RT.seed + 999);
    for (let i = 0; i < 14; i++) {
      const r = spick(rng, cors), x = srndI(rng, r.x0 + 1, r.x1 - 1), z = srndI(rng, r.z0 + 1, r.z1 - 1);
      this.spawnFurniture(spick(rng, ['vase', 'box', 'chair', 'crate']), r.def, x, this.fy(r.f), z, 0, MAT.W, [], {}, rng, r.root);
    }
  },
  spawnShards(x, y, z, f) { for (let i = 0; i < 5; i++) { const m = this.box('shard', .12, .05, .12, MAT.W.tile, x, y + .4, z); this.shards.push({ mesh: m, x, y: y + .4, z, f, vx: rnd(-2, 2), vy: rnd(1, 3), vz: rnd(-2, 2), t: 0 }); } },
  scorch(x, y, z, f) { const m = this.box('scorch', 1.4, .02, 1.4, MAT.W.dark, x, y + .02, z); m.isPickable = false; this.scorches.push({ mesh: m, t: 0 }); },
  updateLights(dt) {
    const p = RT.camPos;
    for (const c of this.candles) {
      const near = c.f === p.f && d2(c.x, c.z, p.x, p.z) < 24;
      if (c.pl) c.pl.setEnabled(near);
      if (near) { const fl = 1 + Math.sin(performance.now() * .006 + c.ph) * .13 + Math.sin(performance.now() * .017 + c.ph * 2) * .07; if (c.pl) c.pl.intensity = (c.multi ? .7 : c.pl.range > 12 ? .6 : .35) * fl; if (c.flame) c.flame.scaling.setAll(fl); if (c.multi) for (const f2 of c.multi) f2.scaling.setAll(fl); }
    }
  },
  updateFlash(dt) {
    const P = RT.player; if (!P) return;
    this._dipNext -= dt;
    if (this._dipNext <= 0) { this._dipNext = rnd(7, 16); this._dipT = .2; }
    let mul = 1;
    if (this._dipT > 0) { this._dipT -= dt; mul = this._dipT > .11 ? .62 : this._dipT > .06 ? 1 : .78; }
    const on = P.flashOn && RT.mode !== 'dead';
    const sway = this.sway;
    const lookVX = P._lookVX || 0, lookVY = P._lookVY || 0;
    sway.vx += (-sway.x * 60 - sway.vx * 9 + lookVX * 1.8 + (P._mvx || 0) * .4) * dt;
    sway.vy += (-sway.y * 60 - sway.vy * 9 + lookVY * 1.8 + Math.sin(P.bob * 2) * (P._moving ? 1.1 : 0)) * dt;
    sway.x = clamp(sway.x + sway.vx * dt, -.1, .1); sway.y = clamp(sway.y + sway.vy * dt, -.08, .08);
    if (this.flashModel) {
      this.flashModel.position.set(.34 + sway.x, -.32 + sway.y + Math.sin(P.bob * 2) * .01 * (P._moving ? 1 : 0), .62);
      this.flashModel.rotation.set(.1 + sway.y * .8, -.1 + sway.x * .8, sway.x * .5);
      this.flashModel.setEnabled(on);
      if (this.flashLens) this.flashLens.visibility = on ? 1 : .2;
    }
    this.flash.intensity = on ? (1.15 + (P.bursting ? P.flashCharge * .07 : 0)) * mul : 0;
    if (this.cone) { this.cone.setEnabled(on); this.cone.material.alpha = .012 * mul; }
    const fwd = RT.cam.getDirection(B.Axis.Z), right = RT.cam.getDirection(B.Axis.X);
    this.flash.position.copyFrom(RT.cam.position).addInPlace(fwd.scale(.4)).addInPlace(right.scale(.24 + sway.x)).addInPlace(new B.Vector3(0, -.2 + sway.y, 0));
    this.flash.direction = fwd.add(right.scale(sway.x * 1.4)).add(new B.Vector3(0, sway.y * 1.4, 0)).normalize();
  },
  updateVisibility(dt) {
    this._visT -= dt; if (this._visT > 0) return; this._visT = .35;
    const f = RT.player?.floor ?? 1;
    for (const r of this.rooms) r.root.setEnabled(r.f === f);
    if (this.facade) this.facade.setEnabled(false);
    if (this.ground) this.ground.setEnabled(f === 1);
    for (const m of this.movables) m.mesh.setEnabled(m.held || m.f === f);
    for (const p of this.pickups) if (!p.taken) p.mesh.setEnabled(p.f === f);
    for (const s of this.shards) s.mesh.setEnabled(s.f === f && s.t < 6);
  },
  lightning() {
    for (const w of this.windows) w.mat.emissiveColor = new B.Color3(.6, .65, .9);
    this.moon.intensity = .9;
    RT.later(() => { for (const w of this.windows) w.mat.emissiveColor = new B.Color3(.04, .06, .12); this.moon.intensity = .07; }, 180);
    RT.later(() => { this.moon.intensity = .45; RT.later(() => this.moon.intensity = .07, 120); }, 350);
  }
};

// ================= NAV: коллизии стен, мебели, предметов =================
const NAV = {
  segs: [], solids: [],
  init() { this.segs = []; this.solids = []; },
  dynSegs(f) {
    const out = [];
    for (const d of WORLD.doors.values()) {
      if (d.f !== f || d.state === 'open') continue;
      if (d.horiz) out.push({ x1: d.cx - DW / 2, z1: d.cz - .16, x2: d.cx + DW / 2, z2: d.cz + .16, f, kind: 'door', cx: d.cx, cz: d.cz, horiz: true });
      else out.push({ x1: d.cx - .16, z1: d.cz - DW / 2, x2: d.cx + .16, z2: d.cz + DW / 2, f, kind: 'door', cx: d.cx, cz: d.cz, horiz: false });
    }
    const e = WORLD.exitDoor;
    if (e && f === 1 && e.state !== 'open') out.push({ x1: e.x - EXITW / 2, z1: e.z - .16, x2: e.x + EXITW / 2, z2: e.z + .16, f: 1, kind: 'door', cx: e.x, cz: e.z, horiz: true });
    return out;
  },
  inRoom(x, z, f) { return WORLD.rooms.find(r => r.f === f && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) || null; },
  roomAt(x, z, f) { const r = this.inRoom(x, z, f); return r ? r.def : null; },
  distSeg(px, pz, s) {
    const x1 = s.horiz ? s.x1 : s.cx, x2 = s.horiz ? s.x2 : s.cx, z1 = s.horiz ? s.cz : s.z1, z2 = s.horiz ? s.cz : s.z2;
    const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
    const t = clamp(((px - x1) * dx + (pz - z1) * dz) / l2, 0, 1);
    return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
  },
  hitSolid(x, z, f, r) { for (const s of this.solids) if (s.f === f && x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return true; return false; },
  movExtents(m) { const c = Math.abs(Math.cos(m.mesh.rotation.y)), s = Math.abs(Math.sin(m.mesh.rotation.y)); return { hw: m.hw * c + m.hd * s, hd: m.hw * s + m.hd * c }; },
  hitMovable(x, z, f, r, ignore) {
    for (const m of WORLD.movables) {
      if (m.f !== f || m.held || m.flying || m === ignore) continue;
      const e = this.movExtents(m);
      if (x > m.x - e.hw - r && x < m.x + e.hw + r && z > m.z - e.hd - r && z < m.z + e.hd + r) return m;
    }
    return null;
  },
  canStand(x, z, f, r = C.RADIUS, ignore) {
    if (!this.inRoom(x, z, f)) return false;
    for (const s of this.segs) if (s.f === f && this.distSeg(x, z, s) < r + .1) return false;
    for (const s of this.dynSegs(f)) if (this.distSeg(x, z, s) < r + .1) return false;
    if (this.hitSolid(x, z, f, r)) return false;
    if (this.hitMovable(x, z, f, r * .8, ignore)) return false;
    return true;
  },
  segCross(ax, az, bx, bz, s) {
    const x1 = s.horiz ? s.x1 : s.cx, x2 = s.horiz ? s.x2 : s.cx, z1 = s.horiz ? s.cz : s.z1, z2 = s.horiz ? s.cz : s.z2;
    const d = (bx - ax) * (z2 - z1) - (bz - az) * (x2 - x1); if (Math.abs(d) < 1e-9) return false;
    const t = ((x1 - ax) * (z2 - z1) - (z1 - az) * (x2 - x1)) / d;
    const u = ((x1 - ax) * (bz - az) - (z1 - az) * (bx - ax)) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  },
  wallsBetween(a, b) {
    if (a.f !== b.f) return { w: Math.abs(a.f - b.f), d: 0 };
    let w = 0, d = 0;
    for (const s of this.segs) if (s.f === a.f && this.segCross(a.x, a.z, b.x, b.z, s)) w++;
    for (const s of this.dynSegs(a.f)) if (this.segCross(a.x, a.z, b.x, b.z, s)) d++;
    return { w: Math.min(w, 4), d: Math.min(d, 3) };
  },
  los(a, b) { if (a.f !== b.f) return false; const n = this.wallsBetween(a, b); return n.w === 0 && n.d === 0; },
  farthest(from) { let best = null, bd = -1; for (const r of WORLD.rooms) { if (!r.def.always || r.def.type === 'void') continue; const d = Math.abs(r.f - from.f) * 40 + d2(r.cx, r.cz, from.x, from.z); if (d > bd) { bd = d; best = { x: r.cx, z: r.cz, f: r.f }; } } return best; },
  randomWalkable(f) { const rs = WORLD.rooms.filter(r => r.f === f && r.def.always && r.def.type !== 'void'); const r = pick(rs); for (let i = 0; i < 12; i++) { const x = rnd(r.x0 + 1, r.x1 - 1), z = rnd(r.z0 + 1, r.z1 - 1); if (this.canStand(x, z, f, .5)) return { x, z, f }; } return { x: r.cx, z: r.cz, f }; },
  update(dt) {
    const p = RT.player;
    // струя монет
    for (const st of [...WORLD.coinStreams]) {
      st.t += dt;
      while (st.t >= st.next && st.left > 0) {
        st.next += .055; st.left--;
        const a = rnd(0, 6.28);
        WORLD.spawnPickup('coin', st.value, st.x + Math.cos(a) * .2, st.y + .5, st.z + Math.sin(a) * .2, st.f, true, Math.cos(a) * rnd(.6, 1.8), Math.sin(a) * rnd(.6, 1.8));
      }
      if (st.left <= 0) WORLD.coinStreams.splice(WORLD.coinStreams.indexOf(st), 1);
    }
    // анимации контейнеров
    for (const c of WORLD.containers) {
      if (!c.anim) continue;
      c.animT += dt; const t = c.animT;
      if (c.anim === 'wobble') { c.mesh.rotation.z = Math.sin(t * 30) * .05 * (1 - t / .3); if (t >= .3) { c.mesh.rotation.z = 0; c.anim = 'open'; c.animT = 0; } }
      else if (c.anim === 'open') {
        const k = easeOut(clamp(t / .5, 0, 1));
        if (c.lidType === 'swing') c.lid.rotation.y = -1.7 * k;
        else if (c.lidType === 'slide') c.lid.position.z = .5 * k;
        else if (c.lidType === 'lid') c.lid.rotation.x = -1.15 * k;
        else if (c.lidType === 'pop') { c.lid.position.y = .75 + .5 * k; c.lid.rotation.z = .8 * k; }
        else if (c.lidType === 'break') { c.mesh.rotation.z = 1.4 * k; if (k >= 1 && !c._broke) { c._broke = true; c.mesh.setEnabled(false); WORLD.spawnShards(c.x, c.y, c.z, c.f); AU.play('break_1', { pos: { x: c.x, z: c.z, f: c.f }, vol: .8 }); } }
        if (t >= .55 && !c.spawned) QUEST.spawnLoot(c);
      }
    }
    for (const s of [...WORLD.shards]) {
      s.t += dt; s.vy -= 16 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y <= WORLD.fy(s.f) + .03) { s.y = WORLD.fy(s.f) + .03; s.vy = 0; s.vx *= .8; s.vz *= .8; }
      s.mesh.position.set(s.x, s.y, s.z); s.mesh.rotation.x += dt * 6;
      if (s.t > 6) s.mesh.setEnabled(false);
    }
    for (const s of [...WORLD.scorches]) { s.t += dt; if (s.t > 20) { s.mesh.dispose(); WORLD.scorches.splice(WORLD.scorches.indexOf(s), 1); } }
    // предметы: масса, трение, опрокидывание, покой на полу/столе
    for (const m of WORLD.movables) {
      if (m.pushCd > 0) m.pushCd -= dt;
      if (m.held || m.flying) continue;
      const nx = m.x + m.vx * dt, nz = m.z + m.vz * dt;
      const fr = Math.exp(-dt * (m.fallen ? 5 : 3.2));
      m.vx *= fr; m.vz *= fr;
      if (this.canStand(nx, m.z, m.f, m.size, m)) m.x = nx; else m.vx *= -.35;
      if (this.canStand(m.x, nz, m.f, m.size, m)) m.z = nz; else m.vz *= -.35;
      if (m.f === p.floor && !m.fallen && m.pushCd <= 0 && p._moving) {
        const dd = d2(m.x, m.z, p.x, p.z);
        if (dd < m.size + .5) {
          const dirx = (m.x - p.x) / (dd || 1), dirz = (m.z - p.z) / (dd || 1);
          const toward = dirx * (p._mvx || 0) + dirz * (p._mvz || 0);
          if (toward > .4) {
            const push = (p.running ? 4.2 : 2.2) / m.mass;
            m.vx += dirx * push; m.vz += dirz * push; m.pushCd = .3;
            if (push * m.mass > 2.6 && m.mass < 12) this.knock(m);
          }
        }
      }
      const rest = m.fallen ? WORLD.fy(m.f) + m.size * .5 : m.restY;
      if (m.vy !== 0 || m.y > rest + .001) { m.vy -= 18 * dt; m.y += m.vy * dt; if (m.y <= rest) { m.y = rest; m.vy = 0; } }
      else m.y = rest;
      m.mesh.position.set(m.x, m.y, m.z);
      if (m.fallen) { m.fallT += dt; m.mesh.rotation.z = lerp(m.mesh.rotation.z, Math.PI / 2, Math.min(1, dt * 8)); }
    }
    // пикапы: физика, покой, авто-сбор
    for (const pk of WORLD.pickups) {
      if (pk.taken) continue;
      const restY = WORLD.fy(pk.f) + (pk.kind === 'coin' ? .05 : .18);
      if (!pk.rest) {
        pk.vy -= 16 * dt; pk.x += pk.vx * dt; pk.y += pk.vy * dt; pk.z += pk.vz * dt;
        if (pk.y <= restY) { pk.y = restY; pk.vy *= -.32; pk.vx *= .55; pk.vz *= .55; if (Math.abs(pk.vy) < .5) { pk.rest = true; pk.vy = 0; } }
        if (!this.canStand(pk.x, pk.z, pk.f, .08)) { pk.x -= pk.vx * dt * 2; pk.z -= pk.vz * dt * 2; pk.vx *= -.4; pk.vz *= -.4; }
      } else pk.spin += dt * 2;
      pk.mesh.position.set(pk.x, pk.y + (pk.rest && pk.kind !== 'coin' ? Math.sin(pk.spin) * .05 : 0), pk.z);
      pk.mesh.rotation.y = pk.spin;
      if (pk.kind === 'coin' && pk.rest) pk.mesh.rotation.x = Math.PI / 2;
      if (pk.rest && pk.f === p.floor && d2(pk.x, pk.z, p.x, p.z) < 1.1) QUEST.collect(pk);
    }
    for (const pr of [...WORLD.projectiles]) {
      pr.t += dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      if (pr.snd) { pr.snd.pos = { x: pr.x, z: pr.z, f: pr.f }; AU.update3D(pr.snd); }
      const hitP = pr.f === p.floor && d2(pr.x, pr.z, p.x, p.z) < .9 && Math.abs(pr.y - (WORLD.fy(p.floor) + 1)) < 1.6;
      const hitW = !this.canStand(pr.x, pr.z, pr.f, .2) || pr.t > 4;
      if (hitP || hitW) {
        AU.play(pick(['projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4']), { pos: { x: pr.x, z: pr.z, f: pr.f }, vol: 1, reverb: true });
        WORLD.scorch(pr.x, WORLD.fy(pr.f), pr.z, pr.f);
        if (hitP) { p.health.damage(Math.round(C.BOSS.fire * RT.diff.dmg)); RT.shake = 1; HAP.damage(1); }
        if (pr.snd) AU.stop(pr.snd, .1);
        pr.mesh.dispose(); WORLD.projectiles.splice(WORLD.projectiles.indexOf(pr), 1);
      }
    }
    for (const m of WORLD.movables) {
      if (!m.flying) continue;
      m.vy -= 16 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.x += dt * 8;
      if (m.flySnd) { m.flySnd.pos = { x: m.x, z: m.z, f: m.f }; AU.update3D(m.flySnd); }
      const V = RT.voland;
      if (V.spawned && V.mode === 'boss' && m.f === V.f && d2(m.x, m.z, V.x, V.z) < 1.4 && Math.abs(m.y - WORLD.fy(V.f)) < 3) {
        V.hit(RT.diff.throw); m.flying = false; m.vx = m.vz = m.vy = 0; m.restY = WORLD.fy(m.f); m.y = m.restY;
        if (m.flySnd) { AU.stop(m.flySnd, .1); m.flySnd = null; }
        this.knock(m); continue;
      }
      if (m.y <= WORLD.fy(m.f) + m.size * .4 || !this.canStand(m.x, m.z, m.f, .2, m)) {
        m.flying = false; m.restY = WORLD.fy(m.f); m.y = Math.max(m.y, WORLD.fy(m.f)); m.vy = 0; m.vx *= .3; m.vz *= .3;
        if (m.flySnd) { AU.stop(m.flySnd, .1); m.flySnd = null; }
        AU.play(m.mass > 8 ? 'crash' : 'fall', { pos: { x: m.x, z: m.z, f: m.f }, vol: .85 });
        RT.noise(m.x, m.z, m.f, C.HEAR.break, 'break'); this.knock(m);
      }
    }
  },
  knock(m) {
    if (m.fallen) return; m.fallen = true; m.fallT = 0; m.restY = WORLD.fy(m.f);
    AU.play(m.kind === 'vase' || m.kind === 'vaseOnTable' ? 'break_1' : m.mass > 10 ? 'floor_sink_1' : 'fall', { pos: { x: m.x, z: m.z, f: m.f }, vol: .85 });
    RT.noise(m.x, m.z, m.f, C.HEAR.break, 'break'); HAP.spatial({ x: m.x, z: m.z, f: m.f }, [20, 40, 30]);
    if (m.kind === 'vase' || m.kind === 'vaseOnTable') { const c = WORLD.containers.find(c => c.mesh === m.mesh && !c.opened); if (c) QUEST.openContainer(c, true); WORLD.spawnShards(m.x, m.y, m.z, m.f); m.mesh.setEnabled(false); }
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
    AU.play('damage', { vol: .9, pos: RT.camPos }); RT.hud?.flashDamage(); HAP.damage(a / 20); RT.shake = Math.max(RT.shake, .6);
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
  x: 0, z: 0, floor: 1, health: null, running: false, crouch: false, crouchK: 0, flashOn: true,
  bob: 0, breath: 0, distAcc: 0, keys: {}, joy: { x: 0, y: 0, id: null }, look: { id: null, lx: 0, ly: 0 },
  held: null, bursting: false, flashCharge: 0, flashCd: 0, aimTarget: null, stairCd: 0, stairLock: false,
  _room: null, _moving: false, _mvx: 0, _mvz: 0, _lookVX: 0, _lookVY: 0, _pyaw: 0, _ppitch: 0,
  init() {
    this.health = new Health();
    const sp = MAP.spawn; this.x = sp.x * S; this.z = sp.z * S; this.floor = sp.f; RT.yaw = sp.yaw; RT.pitch = 0; this._pyaw = RT.yaw; this._ppitch = 0;
    const kb = (e, down) => {
      const k = e.key.toLowerCase(); this.keys[k] = down;
      if (!down) return;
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
    };
    RT.on(document, 'keydown', e => kb(e, true));
    RT.on(document, 'keyup', e => { const k = e.key.toLowerCase(); this.keys[k] = false; if (k === 'shift') this.running = false; if (k === 'q') this.releaseBurst(); });
    RT.on(RT.canvas, 'click', () => { if (!RT.isMobile && !RT.paused && !RT.gbhOpen && !RT.over && RT.mode === 'play') RT.canvas.requestPointerLock?.(); });
    RT.on(document, 'mousemove', e => { if (document.pointerLockElement !== RT.canvas || RT.paused || RT.gbhOpen) return; RT.yaw += e.movementX * .0022; RT.pitch = clamp(RT.pitch + e.movementY * .0022, -1.35, 1.35); });
    RT.on(document, 'mousedown', e => { if (document.pointerLockElement === RT.canvas && e.button === 0 && RT.mode === 'play') this.action(); });
    this.bindTouch();
  },
  bindTouch() {
    const joy = RT.hud.el.joy, knob = RT.hud.el.joyKnob;
    const setJoy = e => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } this.joy.x = dx; this.joy.y = dy; knob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`; };
    RT.on(joy, 'pointerdown', e => { this.joy.id = e.pointerId; joy.setPointerCapture(e.pointerId); setJoy(e); e.preventDefault(); e.stopPropagation(); });
    RT.on(joy, 'pointermove', e => { if (e.pointerId === this.joy.id) setJoy(e); });
    const endJoy = e => { if (e.pointerId === this.joy.id) { this.joy.id = null; this.joy.x = this.joy.y = 0; knob.style.transform = 'translate(-50%,-50%)'; } };
    RT.on(joy, 'pointerup', endJoy); RT.on(joy, 'pointercancel', endJoy);
    // Обзор — вся поверхность экрана (и слева, и справа), мультитач.
    const look = RT.hud.el.look;
    RT.on(look, 'pointerdown', e => { if (this.look.id !== null) return; this.look.id = e.pointerId; this.look.lx = e.clientX; this.look.ly = e.clientY; look.setPointerCapture(e.pointerId); e.preventDefault(); });
    RT.on(look, 'pointermove', e => { if (e.pointerId !== this.look.id || RT.paused || RT.gbhOpen) return; RT.yaw += (e.clientX - this.look.lx) * .005; RT.pitch = clamp(RT.pitch + (e.clientY - this.look.ly) * .005, -1.35, 1.35); this.look.lx = e.clientX; this.look.ly = e.clientY; });
    const endLook = e => { if (e.pointerId === this.look.id) this.look.id = null; };
    RT.on(look, 'pointerup', endLook); RT.on(look, 'pointercancel', endLook);
    // Кнопки: pointerdown → мгновенно и одновременно с джойстиком/обзором.
    const bind = (el, fn) => RT.on(el, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); });
    bind(RT.hud.el.act, () => this.action());
    bind(RT.hud.el.dlg, () => QUEST.advanceDialogue());
    bind(RT.hud.el.flash, () => this.toggleFlash());
    bind(RT.hud.el.crouch, () => this.toggleCrouch());
    bind(RT.hud.el.run, () => this.toggleRun());
    RT.on(RT.hud.el.burst, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.startBurst(); });
    RT.on(RT.hud.el.burst, 'pointerup', e => { e.stopPropagation(); this.releaseBurst(); });
    RT.on(RT.hud.el.burst, 'pointercancel', () => this.releaseBurst());
    RT.on(RT.hud.el.pause, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); Game1.togglePause(); });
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
    if (V.spawned && V.f === this.floor) {
      const d = d2(V.x, V.z, this.x, this.z), ang = Math.atan2(V.x - this.x, V.z - this.z) - RT.yaw;
      if (d < 14 * p + 4 && Math.cos(ang) > .2 && NAV.los({ x: this.x, z: this.z, f: this.floor }, { x: V.x, z: V.z, f: V.f })) V.blind(rnd(C.BLIND[0], C.BLIND[1]) * p + C.BLIND[0] * (1 - p));
    }
    this.flashCharge = 0;
  },
  aim() {
    const ray = RT.cam.getForwardRay(C.INTERACT);
    const hit = RT.scene.pickWithRay(ray, m => m.metadata && m.metadata.interact && m.isEnabled());
    if (hit?.hit && hit.pickedMesh) {
      const md = hit.pickedMesh.metadata;
      if (md.interact === 'door') { const d = WORLD.doors.get(md.id); return { type: 'door', obj: d, allowed: d.state !== 'hard' && d.state !== 'sealed' && (d.state !== 'locked' || RT.stats.keys > 0), label: d.state === 'locked' ? (RT.stats.keys > 0 ? 'Открыть ключом' : 'Нужен ключ') : d.state === 'hard' || d.state === 'sealed' ? 'Заперто' : d.state === 'open' ? 'Закрыть' : 'Открыть' }; }
      if (md.interact === 'container') { const c = WORLD.containers.find(c => c.cid === md.cid); if (c && !c.opened) return { type: 'container', obj: c, allowed: true, label: 'Осмотреть' }; }
      if (md.interact === 'pickup') { const pk = WORLD.pickups.find(p => p.id === md.pid); if (pk && !pk.taken) return { type: 'pickup', obj: pk, allowed: true, label: 'Взять' }; }
      if (md.interact === 'movable') { const m = WORLD.movables.find(m => m.id === md.mvid); if (m) return { type: 'movable', obj: m, allowed: true, label: this.held ? 'Бросить' : RT.voland?.mode === 'boss' ? 'Взять' : 'Толкнуть' }; }
      if (md.interact === 'exit') return { type: 'exit', obj: WORLD.exitDoor, allowed: WORLD.exitDoor.state === 'ready' || (RT.stats.exitKey && WORLD.exitDoor.state === 'chained'), label: WORLD.exitDoor.state === 'ready' ? 'Открыть' : RT.stats.exitKey ? 'Снять цепи' : 'Заперто' };
      if (md.interact === 'radio') return { type: 'radio', obj: md, allowed: true, label: 'Радио' };
      if (md.interact === 'gramophone') return { type: 'gramophone', obj: md, allowed: true, label: 'Граммофон' };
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
    switch (t.type) {
      case 'door': QUEST.useDoor(t.obj); break;
      case 'container': QUEST.openContainer(t.obj); break;
      case 'pickup': QUEST.collect(t.obj); break;
      case 'movable': if (this.held) this.throwHeld(); else if (RT.voland?.mode === 'boss' && t.obj.throwable) this.grab(t.obj); else this.push(t.obj); break;
      case 'throw': this.throwHeld(); break;
      case 'exit': QUEST.useExit(); break;
      case 'radio': AU.play(pick(['radio_1', 'radio_2', 'radio_3']), { vol: .6, pos: { x: this.x, z: this.z, f: this.floor } }); RT.noise(this.x, this.z, this.floor, C.HEAR.loot, 'loot'); break;
      case 'gramophone': AU.loop('gramophone', 'gramo', { vol: .45, pos: { x: this.x, z: this.z, f: this.floor } }); RT.noise(this.x, this.z, this.floor, C.HEAR.loot, 'loot'); break;
    }
  },
  grab(m) { this.held = m; m.held = true; AU.play('throw', { vol: .4, pos: RT.camPos }); },
  throwHeld() {
    const m = this.held; if (!m) return; this.held = null; m.held = false; m.flying = true; RT.stats.throws++;
    const dir = RT.cam.getDirection(B.Axis.Z);
    m.x = this.x + dir.x; m.z = this.z + dir.z; m.y = RT.camPos.y;
    m.vx = dir.x * 15; m.vz = dir.z * 15; m.vy = 3 - RT.pitch * 8;
    m.flySnd = AU.play('item_fly', { vol: .6, pos: { x: m.x, z: m.z, f: m.f }, loop: true, tag: 'fly' + m.id });
    AU.play('throw', { vol: .8, pos: RT.camPos }); RT.noise(m.x, m.z, m.f, C.HEAR.throw, 'throw');
  },
  push(m) {
    const dir = RT.cam.getDirection(B.Axis.Z);
    m.vx += dir.x * 7 / m.mass; m.vz += dir.z * 7 / m.mass; m.pushCd = .3;
    m.mesh.rotation.z = .05; RT.later(() => { if (!m.fallen) m.mesh.rotation.z = 0; }, 200);
    AU.play('fall', { vol: .3, pos: { x: m.x, z: m.z, f: m.f } });
    RT.noise(m.x, m.z, m.f, C.HEAR.loot, 'loot');
    if (m.mass < 4) NAV.knock(m);
  },
  update(dt) {
    const k = this.keys;
    let f = 0, s = 0;
    if (k['w'] || k['arrowup'] || k['ц']) f += 1; if (k['s'] || k['arrowdown'] || k['ы']) f -= 1;
    if (k['d'] || k['arrowright'] || k['в']) s += 1; if (k['a'] || k['arrowleft'] || k['ф']) s -= 1;
    if (Math.abs(this.joy.y) > .15) f -= this.joy.y; if (Math.abs(this.joy.x) > .15) s += this.joy.x;
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    this.crouchK = lerp(this.crouchK, this.crouch ? 1 : 0, Math.min(1, dt * 8));
    const speed = lerp(this.running && this.health.stamina > 0 ? C.RUN : C.WALK, C.CROUCH, this.crouchK);
    const spd = speed * dt;
    const fx = Math.sin(RT.yaw), fz = Math.cos(RT.yaw), rx = Math.cos(RT.yaw), rz = -Math.sin(RT.yaw);
    const vx = (fx * f + rx * s) * spd, vz = (fz * f + rz * s) * spd;
    const ox = this.x, oz = this.z;
    if (NAV.canStand(this.x + vx, this.z, this.floor)) this.x += vx;
    if (NAV.canStand(this.x, this.z + vz, this.floor)) this.z += vz;
    const moved = Math.hypot(this.x - ox, this.z - oz);
    this._moving = moved > .0004;
    this._mvx = (this.x - ox) / Math.max(dt, .001); this._mvz = (this.z - oz) / Math.max(dt, .001);
    if (this._moving) {
      this.distAcc += moved;
      const stride = this.running ? 2.1 : 1.6;
      if (this.distAcc >= stride) {
        this.distAcc = 0;
        const r = NAV.roomAt(this.x, this.z, this.floor);
        const kind = r ? (r.type === 'lux' ? 'carpet' : r.type === 'toilet' || r.type === 'stone' ? 'stone' : r.type === 'balcony' ? 'wood' : r.type === 'corridor' ? 'carpet' : 'floor') : 'wood';
        AU.step(kind, { x: this.x, z: this.z, f: this.floor }, this.crouchK > .5 ? .1 : this.running ? .55 : .38);
        if (this.crouchK < .5) RT.noise(this.x, this.z, this.floor, this.running ? C.HEAR.run : C.HEAR.walk, 'step');
      }
      this.bob += dt * (this.running ? 13 : 8.5) * (1 - this.crouchK * .5);
    }
    this.breath += dt * 1.3;
    this._lookVX = (RT.yaw - this._pyaw) / Math.max(dt, .001); this._lookVY = (RT.pitch - this._ppitch) / Math.max(dt, .001);
    this._pyaw = RT.yaw; this._ppitch = RT.pitch;
    if (this.stairCd > 0) this.stairCd -= dt;
    let inZone = false;
    for (const st of WORLD.stairs) {
      if (st.f !== this.floor || d2(this.x, this.z, st.x, st.z) > st.r) continue;
      inZone = true;
      if (this.stairLock || this.stairCd > 0) continue;
      if (st.gate === 'k4f' && !RT.stats.k4f) { AU.play('door_locked_1', { vol: .5, pos: { x: st.x, z: st.z, f: st.f } }); this.stairCd = 1.2; continue; }
      let dest = null;
      if (st.to === 'f2south') dest = { x: 16 * S, z: 19.2 * S, f: 2 };
      else { const tr = MAP.room(st.to); if (tr) dest = { x: (tr.x + tr.w / 2) * S, z: (tr.z + tr.d / 2) * S + (tr.down && tr.up ? 1.5 : 0), f: tr.f }; }
      if (dest && dest.f !== this.floor) {
        this.floor = dest.f; this.x = dest.x; this.z = dest.z;
        this.stairCd = 1.0; this.stairLock = true;
        AU.step('wood', { x: this.x, z: this.z, f: this.floor }, .5);
        RT.hud.blink();
        if (dest.f === 4 && QUEST.phase === 'k4f') QUEST.enterBossRoom();
      }
      break;
    }
    if (!inZone) this.stairLock = false;
    const room = NAV.roomAt(this.x, this.z, this.floor);
    if (room && room.id !== this._room) {
      const prev = this._room; this._room = room.id;
      RT.hud.roomName(room.name); QUEST.ambience(room);
      if (prev && MAP.room(prev)?.door && room.type === 'corridor' && Math.random() < C.FLYBY) RT.voland.flyby();
    }
    if (this.bursting) this.flashCharge = Math.min(C.FLASH_MAX, this.flashCharge + dt);
    if (this.flashCd > 0) this.flashCd = Math.max(0, this.flashCd - dt);
    if (this.held) { const dir = RT.cam.getDirection(B.Axis.Z); this.held.x = this.x + dir.x * 1.6; this.held.z = this.z + dir.z * 1.6; this.held.y = RT.camPos.y - .3; this.held.mesh.position.set(this.held.x, this.held.y, this.held.z); }
    this.health.update(dt);
    this.aimTarget = this.aim();
    if (WORLD.exitDoor.state === 'open' && this.floor === 1 && this.z > 31.5 * S && Math.abs(this.x - WORLD.exitDoor.x) < EXITW) QUEST.win();
  },
  camera(dt) {
    const eye = lerp(EYE, EYE_CROUCH, this.crouchK);
    const bobAmp = this._moving ? (this.running ? .05 : .032) * (1 - this.crouchK * .5) : 0;
    const y = WORLD.fy(this.floor) + eye + Math.sin(this.bob * 2) * bobAmp + Math.sin(this.breath) * .01;
    if (RT.mode === 'dead') {
      const k = clamp(QUEST.deathT / C.DEATH.fall, 0, 1);
      RT.cam.position.set(this.x, lerp(y, WORLD.fy(this.floor) + .4, easeIn(k)), this.z);
      RT.cam.rotation.set(RT.pitch * (1 - k), RT.yaw, k * Math.PI / 2);
    } else if (RT.mode === 'portal') {
      const p = WORLD.painting, k = easeIn(clamp(QUEST.portalT / 2.5, 0, 1));
      RT.cam.position.set(lerp(this.x, p.x, k), lerp(y, p.y, k), lerp(this.z, p.z + .5, k));
      RT.cam.rotation.set(0, Math.atan2(p.x - this.x, p.z - this.z), k * 2);
      RT.cam.fov = lerp(.9, 1.6, k);
    } else {
      const roll = this._moving ? Math.sin(this.bob) * .008 * (this.running ? 1.6 : 1) : 0;
      RT.cam.position.set(this.x, y, this.z);
      RT.cam.rotation.set(RT.pitch, RT.yaw, roll + (RT.shake > 0 ? Math.sin(performance.now() * .05) * .012 * RT.shake : 0));
      RT.cam.fov = lerp(RT.cam.fov, this.running && this._moving ? 1.0 : .9, dt * 4);
    }
    RT.camPos = { x: RT.cam.position.x, y: RT.cam.position.y, z: RT.cam.position.z, f: this.floor };
    if (RT.shake > 0) RT.shake = Math.max(0, RT.shake - dt * 1.8);
  }
};

// ================= VOLAND =================
const VOLAND = {
  spawned: false, mode: 'dormant', x: 0, z: 0, f: 1, hp: C.BOSS.hp, mesh: null,
  target: null, path: null, pathI: 0, stateT: 0, blindT: 0, scareCd: 8, losT: 0, corner: null, stuckT: 0, fireCd: 3, dashCd: 0, flybyEnt: null, peekEnt: null, _pathTo: null,
  init() {
    const W = MAT.W, g = new B.TransformNode('voland', RT.scene);
    WORLD.cyl('vCloak', 2.6, .7, 1.6, W.dark, 0, 1.3, 0, g, 14);
    WORLD.sph('vHead', .75, W.paper, 0, 2.75, 0, g);
    WORLD.cyl('vHat', .5, .55, .6, W.dark, 0, 3.2, 0, g, 14);
    WORLD.sph('vE1', .12, W.eye, -.16, 2.8, .32, g); WORLD.sph('vE2', .12, W.eye, .16, 2.8, .32, g);
    g.setEnabled(false); this.mesh = g;
  },
  spawn() {
    const far = NAV.farthest({ x: PLAYER.x, z: PLAYER.z, f: PLAYER.floor });
    this.x = far.x; this.z = far.z; this.f = far.f; this.spawned = true; this.mode = 'roam';
    this.mesh.setEnabled(true); this.syncMesh();
    AU.play('scary_1', { vol: 1, reverb: true }); HAP.scare(1);
    RT.hud.gbPing('СИГНАЛ: ДВИЖЕНИЕ');
  },
  despawn() { this.spawned = false; this.mode = 'dormant'; this.mesh.setEnabled(false); AU.stopLoop('chase', 1); AU.vanish({ x: this.x, z: this.z, f: this.f }); },
  syncMesh() { this.mesh.position.set(this.x, WORLD.fy(this.f) + Math.sin(performance.now() * .002) * .08, this.z); this.mesh.rotation.y = Math.atan2(PLAYER.x - this.x, PLAYER.z - this.z); this.mesh.setEnabled(this.spawned && this.f === PLAYER.floor); },
  hear(x, z, f, r, type) {
    if (!this.spawned || this.mode === 'boss' || this.blindT > 0 || this.mode === 'chase') return;
    const d = d2(x, z, this.x, this.z) + Math.abs(f - this.f) * 8;
    if (d > r * RT.diff.hear) return;
    this.target = { x, z, f }; this.mode = 'investigate'; this.stateT = 0; this.path = null;
  },
  blind(t) { if (!this.spawned) return; this.blindT = t; this.mode = 'blind'; this.corner = null; this.target = null; this.path = null; AU.stopLoop('chase', .5); AU.play(pick(['voland_hit_1', 'voland_hit_2']), { pos: { x: this.x, z: this.z, f: this.f }, vol: .9 }); HAP.bossHit(); },
  hit(dmg) {
    this.hp = Math.max(0, this.hp - dmg);
    AU.play(pick(['voland_hit_1', 'voland_hit_2']), { pos: { x: this.x, z: this.z, f: this.f }, vol: 1 });
    HAP.bossHit(); RT.shake = Math.max(RT.shake, .4); RT.stats.hits++;
    this.x += rnd(-1.5, 1.5); this.z += rnd(-1.5, 1.5);
    if (this.hp <= 0) QUEST.bossDefeated(); else QUEST.bossMusic();
  },
  roomHere() { return NAV.roomAt(this.x, this.z, this.f)?.id || 'foyer'; },
  passForAI(id) { const d = WORLD.doors.get(id); return d && (d.state === 'open' || d.state === 'closed'); },
  goTo(tx, tz, tf, speed, dt) {
    const from = this.roomHere();
    const targetRoom = NAV.roomAt(tx, tz, tf)?.id;
    if (!this.path || this._pathTo !== targetRoom + tf) { this._pathTo = targetRoom + tf; this.path = targetRoom ? ADJ.path(from, targetRoom, id => this.passForAI(id), true) : null; this.pathI = 0; }
    let wx = tx, wz = tz;
    if (this.path && this.pathI < this.path.length) {
      const rid = this.path[this.pathI], rr = MAP.room(rid);
      if (rr) { const c = WORLD.center(rr); wx = c.x; wz = c.z; }
      if (d2(this.x, this.z, wx, wz) < 1.6 || (rr && rr.f !== this.f)) { if (rr && rr.f !== this.f) { this.f = rr.f; const c = WORLD.center(rr); this.x = c.x; this.z = c.z; } this.pathI++; }
    }
    const dx = wx - this.x, dz = wz - this.z, d = Math.hypot(dx, dz);
    if (d < .35) return true;
    const vx = dx / d * speed * dt, vz = dz / d * speed * dt;
    let moved = false;
    if (NAV.canStand(this.x + vx, this.z, this.f, .45)) { this.x += vx; moved = true; }
    if (NAV.canStand(this.x, this.z + vz, this.f, .45)) { this.z += vz; moved = true; }
    if (!moved) {
      for (const dr of WORLD.doors.values()) if (dr.f === this.f && dr.state === 'closed' && d2(this.x, this.z, dr.cx, dr.cz) < 2.4) { QUEST.setDoor(dr, 'open', true); this.path = null; break; }
      this.stuckT += dt; if (this.stuckT > 2) { this.path = null; this.stuckT = 0; }
    } else this.stuckT = 0;
    return false;
  },
  update(dt) {
    if (this.flybyEnt) this.updateFlyby(dt);
    if (this.peekEnt) this.updatePeek(dt);
    if (!this.spawned) return;
    this.stateT += dt;
    const p = { x: PLAYER.x, z: PLAYER.z, f: PLAYER.floor }, me = { x: this.x, z: this.z, f: this.f };
    const dist = d2(this.x, this.z, PLAYER.x, PLAYER.z) + Math.abs(this.f - PLAYER.floor) * 10;
    const see = NAV.los(me, p) && dist < (this.mode === 'boss' ? C.BOSS.seeRange : 13);
    if (this.blindT > 0) { this.blindT -= dt; this.syncMesh(); if (this.blindT <= 0) { this.mode = QUEST.phase === 'boss' ? 'boss' : 'roam'; this.target = null; } return; }
    if (this.mode === 'boss') { this.updateBoss(dt, see, dist); this.syncMesh(); return; }
    this.scareCd -= dt;
    if (this.scareCd <= 0 && RT.mode === 'play') { this.scareCd = rnd(C.SCARE_CD[0], C.SCARE_CD[1]); this.scare(p, dist); }
    switch (this.mode) {
      case 'roam':
        if (!this.target || this.stateT > 14) { this.target = NAV.randomWalkable(rndI(1, 3)); this.stateT = 0; this.path = null; }
        if (see && dist < 12 && PLAYER.crouchK < .5) { this.mode = 'chase'; this.stateT = 0; this.path = null; AU.loop('chase', 'chase', { vol: .75, bus: 'music' }); PLAYER.health.scare(1); break; }
        if (this.goTo(this.target.x, this.target.z, this.target.f, 2.2 * RT.diff.spd, dt)) this.target = null;
        break;
      case 'investigate':
        if (see && dist < 12) { this.mode = 'chase'; this.stateT = 0; this.path = null; AU.loop('chase', 'chase', { vol: .75, bus: 'music' }); PLAYER.health.scare(1); break; }
        if (!this.target || this.goTo(this.target.x, this.target.z, this.target.f, 3.2 * RT.diff.spd, dt) || this.stateT > 12) { this.mode = 'roam'; this.target = null; }
        break;
      case 'chase':
        if (see) { this.corner = { x: PLAYER.x, z: PLAYER.z, f: PLAYER.floor }; this.losT = 0; this.goTo(PLAYER.x, PLAYER.z, PLAYER.floor, 4.6 * RT.diff.spd, dt); }
        else {
          this.losT += dt;
          if (this.corner) { if (this.goTo(this.corner.x, this.corner.z, this.corner.f, 4.2 * RT.diff.spd, dt)) { this.corner = null; this.mode = 'investigate'; this.target = NAV.randomWalkable(this.f); AU.stopLoop('chase', 1); } }
          else { this.mode = 'investigate'; AU.stopLoop('chase', 1); }
          if (this.losT > 8) { this.mode = 'roam'; this.corner = null; AU.stopLoop('chase', 1); }
        }
        if (dist < 1.8 && this.f === PLAYER.floor && this.dashCd <= 0) { this.dashCd = 2; PLAYER.health.damage(Math.round(12 * RT.diff.dmg)); PLAYER.health.scare(2); RT.shake = 1; }
        break;
    }
    if (this.dashCd > 0) this.dashCd -= dt;
    if (Math.random() < dt * .2) { const near = WORLD.movables.find(m => !m.fallen && m.f === this.f && d2(m.x, m.z, this.x, this.z) < 2.5); if (near) NAV.knock(near); }
    this.syncMesh();
  },
  updateBoss(dt, see, dist) {
    if (see) { QUEST.bossMusic(); this.goTo(PLAYER.x, PLAYER.z, PLAYER.floor, 3.4 * RT.diff.spd, dt); }
    else { if (AU.musId !== 'boss_search') AU.music('boss_search', .8, 1.2); if (!this.target || this.stateT > 8) { this.target = { x: PLAYER.x + rnd(-6, 6), z: PLAYER.z + rnd(-6, 6), f: PLAYER.floor }; this.stateT = 0; this.path = null; } this.goTo(this.target.x, this.target.z, this.target.f, 2.6 * RT.diff.spd, dt); }
    this.fireCd -= dt;
    if (see && this.fireCd <= 0 && dist > 3) { this.fireCd = rnd(C.BOSS.fireCd[0], C.BOSS.fireCd[1]); this.fireball(); }
    if (dist < 2 && this.dashCd <= 0) { this.dashCd = 2.2; PLAYER.health.damage(Math.round(14 * RT.diff.dmg)); PLAYER.health.scare(2); RT.shake = 1; }
    if (this.dashCd > 0) this.dashCd -= dt;
  },
  fireball() {
    const W = MAT.W, y = WORLD.fy(this.f) + 2.2;
    const m = WORLD.sph('fireball', .5, W.flame, this.x, y, this.z);
    const dx = PLAYER.x - this.x, dz = PLAYER.z - this.z, d = Math.hypot(dx, dz) || 1;
    const pr = { x: this.x, y, z: this.z, f: this.f, vx: dx / d * 11, vz: dz / d * 11, vy: (RT.camPos.y - y) / (d / 11), t: 0, mesh: m, snd: null };
    pr.snd = AU.play(pick(['projectile_fly_1', 'projectile_fly_2', 'projectile_fly_3']), { vol: .7, pos: { x: this.x, z: this.z, f: this.f }, loop: true, tag: 'proj' + WORLD.projectiles.length });
    WORLD.projectiles.push(pr);
    AU.play('throw', { vol: .5, pos: { x: this.x, z: this.z, f: this.f } });
  },
  scare(p, dist) {
    const roll = Math.random();
    if (roll < .3 && dist > 5) {
      const bx = p.x - Math.sin(RT.yaw) * 2.2, bz = p.z - Math.cos(RT.yaw) * 2.2;
      if (NAV.canStand(bx, bz, p.f, .4)) { this.peekEnt = { type: 'back', x: bx, z: bz, f: p.f, t: 0 }; AU.scary({ x: bx, z: bz, f: p.f }, .5); }
    } else if (roll < .5) { const t = NAV.randomWalkable(p.f); this.peekEnt = { type: 'peek', x: t.x, z: t.z, f: t.f, t: 0 }; }
    else if (roll < .78) AU.play(pick(['fall', 'crash', 'break_1']), { pos: { x: p.x + rnd(-8, 8), z: p.z + rnd(-8, 8), f: p.f }, vol: .7, reverb: true });
    else if (dist < 11) { PLAYER.health.scare(2); AU.scary({ x: p.x, z: p.z, f: p.f }, 1); AU.laugh(); }
  },
  doorPeek(door) {
    if (!this.spawned || Math.random() > .35) return;
    this.peekEnt = { type: 'door', x: door.cx, z: door.cz, f: door.f, t: 0 };
    RT.later(() => { if (this.peekEnt?.type === 'door') { this.peekEnt = null; AU.vanish({ x: door.cx, z: door.cz, f: door.f }); PLAYER.health.scare(1); this.syncMesh(); } }, 450);
  },
  flyby() {
    if (!this.spawned || this.mode === 'boss') return;
    const dir = Math.random() < .5 ? 1 : -1;
    this.flybyEnt = { x: PLAYER.x + Math.sin(RT.yaw) * 2, z: PLAYER.z + Math.cos(RT.yaw) * 2, f: PLAYER.floor, dx: Math.cos(RT.yaw) * dir, dz: -Math.sin(RT.yaw) * dir, t: 0 };
    AU.play('suck_loop', { vol: .35, pos: { x: PLAYER.x, z: PLAYER.z, f: PLAYER.floor }, cutTo: .6 });
  },
  updateFlyby(dt) {
    const f = this.flybyEnt; f.t += dt; f.x += f.dx * 26 * dt; f.z += f.dz * 26 * dt;
    this.mesh.setEnabled(true); this.mesh.position.set(f.x, WORLD.fy(f.f), f.z);
    if (f.t > .7 || !NAV.canStand(f.x, f.z, f.f, .3)) { this.flybyEnt = null; this.syncMesh(); }
  },
  updatePeek(dt) {
    const pk = this.peekEnt; pk.t += dt;
    if (pk.type === 'back') {
      const ang = Math.atan2(pk.x - PLAYER.x, pk.z - PLAYER.z) - RT.yaw;
      if (Math.cos(ang) > .3) { this.peekEnt = null; AU.vanish(pk); PLAYER.health.scare(1); this.syncMesh(); return; }
      this.mesh.setEnabled(pk.f === PLAYER.floor); this.mesh.position.set(pk.x, WORLD.fy(pk.f), pk.z);
      if (pk.t > 4) { this.peekEnt = null; this.syncMesh(); }
    } else if (pk.type === 'peek') {
      this.mesh.setEnabled(pk.f === PLAYER.floor); this.mesh.position.set(pk.x, WORLD.fy(pk.f), pk.z);
      if (pk.t > 2.5) { this.peekEnt = null; AU.vanish(pk); this.syncMesh(); }
    } else if (pk.type === 'door') { this.mesh.setEnabled(pk.f === PLAYER.floor); this.mesh.position.set(pk.x, WORLD.fy(pk.f), pk.z); }
  }
};

// ================= QUEST =================
const QUEST = {
  phase: 'explore', startT: C.START_TIMER, scaryT: 8, thunderT: 35, deathT: 0, winT: 0, portalT: 0,
  dlgIdx: 0, dlgChar: 0, dlgT: 0, unlockStage: 0, unlockT: 0, _fd: false, _rs: false, _fadeWarn: false, _portalDone: false,
  init(resume) {
    if (resume) { this.phase = RT.save.phase || 'hunt'; this.startT = RT.save.startT ?? 0; }
    else { this.phase = 'explore'; this.startT = C.START_TIMER; }
    this.scaryT = rnd(C.SCARY[0], C.SCARY[1]); this.thunderT = rnd(C.THUNDER[0], C.THUNDER[1]);
  },
  update(dt) {
    if (RT.mode === 'dead') { this.updateDeath(dt); return; }
    if (RT.mode === 'won') { this.updateWin(dt); return; }
    if (RT.mode === 'portal') { this.updatePortal(dt); return; }
    if (RT.mode === 'dialogue') { this.updateDialogue(dt); return; }
    if (RT.mode !== 'play') return;
    if (this.phase === 'explore' && !VOLAND.spawned) {
      this.startT -= dt;
      if (this.startT <= 3 && !this._fadeWarn) { this._fadeWarn = true; AU.stopMusic(2.5); }
      if (this.startT <= 0) { this.phase = 'hunt'; VOLAND.spawn(); }
    }
    this.scaryT -= dt;
    if (this.scaryT <= 0) { this.scaryT = rnd(C.SCARY[0], C.SCARY[1]); AU.scary({ x: PLAYER.x + rnd(-10, 10), z: PLAYER.z + rnd(-10, 10), f: PLAYER.floor }, rnd(.5, .85)); }
    this.thunderT -= dt;
    if (this.thunderT <= 0) { this.thunderT = rnd(C.THUNDER[0], C.THUNDER[1]); AU.thunder(); WORLD.lightning(); HAP.thunder(); }
    if (WORLD.exitDoor.state === 'unlocking') this.updateUnlock(dt);
  },
  ambience(room) {
    AU.stopLoopsExcept(['chase', 'gramo'], .8);
    const pos = { x: (room.x + room.w / 2) * S, z: (room.z + room.d / 2) * S, f: room.f };
    if (room.type === 'hall' || room.type === 'corridor') AU.loop('wind_hall_' + rndI(1, 4), 'amb', { vol: .28, pos, range: 30 });
    else if (room.outdoor || room.win?.length) AU.loop('wind_' + rndI(1, 4), 'amb', { vol: .32, pos, range: 30 });
    else if (room.type === 'dining') AU.loop('noise', 'amb', { vol: .22, pos, range: 30 });
  },
  setDoor(d, state, byAI = false) {
    d.state = state; d.target = state === 'open' ? 1.85 : 0;
    AU.play(state === 'open' ? 'door_open_1' : pick(['door_close_1', 'door_close_2']), { pos: { x: d.cx, z: d.cz, f: d.f }, vol: byAI ? .6 : .85 });
    if (!byAI) { RT.noise(d.cx, d.cz, d.f, C.HEAR.door, 'door'); HAP.door(); }
  },
  useDoor(d) {
    if (d.state === 'open') { this.setDoor(d, 'closed'); return; }
    if (d.state === 'closed') { this.setDoor(d, 'open'); VOLAND.doorPeek(d); return; }
    if (d.state === 'locked') {
      if (RT.stats.keys > 0) { RT.stats.keys--; AU.play('keys_take', { vol: .85, pos: { x: d.cx, z: d.cz, f: d.f } }); RT.later(() => { this.setDoor(d, 'open'); RT.stats.doors++; RT.hud.gbPing('ДВЕРЬ ' + RT.stats.doors + '/15'); this.checkDoors(); }, 400); }
      else { d.rattle = .22; AU.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: { x: d.cx, z: d.cz, f: d.f }, vol: .85 }); HAP.buzz([15, 30, 15], .6); }
      return;
    }
    if (d.state === 'hard' || d.state === 'sealed') { d.rattle = .22; AU.play('door_locked_2', { pos: { x: d.cx, z: d.cz, f: d.f }, vol: .85 }); HAP.buzz([15, 30, 15], .5); }
  },
  checkDoors() {
    if (RT.stats.doors >= 15 && !RT.stats.k4f) {
      RT.stats.k4f = true; this.phase = 'k4f';
      AU.play('puzzle_solved', { vol: 1 }); RT.later(() => AU.play('key_show', { vol: 1 }), 600);
      VOLAND.despawn();
      RT.hud.gbPing('КЛЮЧ 4F ПОЛУЧЕН'); HAP.win(); SAVE.write(Game1.snapshot());
    }
  },
  openContainer(c, silent = false) {
    if (c.opened) return; c.opened = true;
    c.anim = silent ? 'open' : 'wobble'; c.animT = 0;
    if (!silent) { AU.play('door_open_1', { pos: { x: c.x, z: c.z, f: c.f }, vol: .4 }); RT.noise(c.x, c.z, c.f, C.HEAR.loot, 'loot'); HAP.tap(); }
    SAVE.write(Game1.snapshot());
  },
  spawnLoot(c) {
    c.spawned = true;
    const roll = c.roll;
    if (roll.kind === 'none') return;
    const y = c.y + .5;
    if (roll.kind === 'coin') {
      const count = clamp(Math.round(roll.n / 6), 5, 18);
      const value = Math.ceil(roll.n / count);
      WORLD.coinStreams.push({ x: c.x, y, z: c.z, f: c.f, left: count, value, t: 0, next: 0 });
      AU.play('coin', { pos: { x: c.x, z: c.z, f: c.f }, vol: .6 });
    }
    else if (roll.kind === 'heart') { WORLD.spawnPickup('heart', roll.n, c.x, y, c.z, c.f); AU.play('heart_appear', { pos: { x: c.x, z: c.z, f: c.f }, vol: .75 }); }
    else if (roll.kind === 'key') { WORLD.spawnPickup('key', 1, c.x, y, c.z, c.f); AU.play(pick(['key_drop_1', 'key_drop_2']), { pos: { x: c.x, z: c.z, f: c.f }, vol: .85 }); RT.hud.gbPing('КЛЮЧ ОБНАРУЖЕН'); }
    SAVE.write(Game1.snapshot());
  },
  collect(pk) {
    if (pk.taken) return; pk.taken = true; pk.mesh.setEnabled(false);
    if (pk.kind === 'coin') { RT.stats.coins += pk.n; AU.coinTick({ x: pk.x, z: pk.z, f: pk.f }); HAP.tap(); }
    else if (pk.kind === 'heart') { PLAYER.health.heal(pk.n); }
    else if (pk.kind === 'key') { RT.stats.keys++; AU.play(pick(['key_take_1', 'key_take_2']), { vol: .9, pos: RT.camPos }); RT.hud.gbPing('КЛЮЧ +1'); HAP.action(); }
    else if (pk.kind === 'exitkey') { RT.stats.exitKey = true; AU.play(pick(['key_exit_take_1', 'key_exit_take_2']), { vol: 1, pos: RT.camPos }); RT.hud.gbPing('КЛЮЧ ВЫХОДА'); HAP.win(); }
    SAVE.write(Game1.snapshot());
  },
  enterBossRoom() {
    if (this.phase !== 'k4f') return;
    this.phase = 'dialogue'; RT.mode = 'dialogue';
    const b = MAP.room('boss'), c = WORLD.center(b);
    VOLAND.spawned = true; VOLAND.mode = 'boss'; VOLAND.x = c.x; VOLAND.z = c.z - 4; VOLAND.f = 4;
    VOLAND.mesh.setEnabled(true); VOLAND.syncMesh();
    AU.music('boss_talk', .8, 1);
    this.dlgIdx = 0; this.dlgChar = 0; this.dlgT = 0;
    RT.hud.showDialogue(DIALOGUE[0].who, ''); AU.laugh();
  },
  updateDialogue(dt) {
    const line = DIALOGUE[this.dlgIdx]; if (!line) return;
    this.dlgT += dt;
    if (this.dlgChar < line.text.length && this.dlgT > .035) { this.dlgT = 0; this.dlgChar++; if (this.dlgChar % 3 === 0) AU.blip(); RT.hud.setDialogueText(line.text.slice(0, this.dlgChar)); }
    VOLAND.syncMesh();
  },
  advanceDialogue() {
    const line = DIALOGUE[this.dlgIdx];
    if (this.dlgChar < line.text.length) { this.dlgChar = line.text.length; RT.hud.setDialogueText(line.text); return; }
    this.dlgIdx++;
    if (this.dlgIdx >= DIALOGUE.length) { this.startPortal(); return; }
    this.dlgChar = 0; this.dlgT = 0;
    RT.hud.showDialogue(DIALOGUE[this.dlgIdx].who, ''); AU.blip();
  },
  startPortal() { RT.mode = 'portal'; this.portalT = 0; this.phase = 'portal'; RT.hud.hideDialogue(); AU.stopMusic(1); AU.loop('suck_loop', 'suck', { vol: .85 }); },
  updatePortal(dt) {
    this.portalT += dt;
    if (this.portalT >= 2.5 && !this._portalDone) {
      this._portalDone = true;
      AU.stopLoop('suck', .3); AU.play('boss_portal', { vol: 1 });
      RT.hud.white(1, .4);
      RT.later(() => {
        for (const d of WORLD.doors.values()) { d.state = 'sealed'; d.target = 0; }
        WORLD.exitDoor.state = 'chained';
        PLAYER.floor = 1; PLAYER.x = MAP.spawn.x * S; PLAYER.z = MAP.spawn.z * S; RT.yaw = Math.PI; PLAYER._room = null;
        WORLD.spawnThrowables();
        const far = NAV.farthest({ x: PLAYER.x, z: PLAYER.z, f: 1 });
        VOLAND.x = far.x; VOLAND.z = far.z; VOLAND.f = far.f; VOLAND.mode = 'boss'; VOLAND.hp = C.BOSS.hp; VOLAND.spawned = true;
        this.phase = 'boss'; RT.mode = 'play';
        AU.music('boss_search', .85, 1.5);
        RT.hud.white(0, 1.2); RT.hud.gbPing('УГРОЗА: ВОЛАНД');
        SAVE.write(Game1.snapshot());
      }, 500);
    }
  },
  bossMusic() { const id = VOLAND.hp >= 70 ? 'boss_phase_3' : VOLAND.hp >= 40 ? 'boss_phase_2' : 'boss_phase_1'; AU.music(id, .85, 1.2); },
  bossDefeated() {
    this.phase = 'exit';
    AU.stopMusic(1); AU.play('boss_defeated', { vol: 1, reverb: true });
    VOLAND.mesh.setEnabled(false); VOLAND.spawned = false; VOLAND.mode = 'dormant';
    RT.stats.boss = true; HAP.win();
    RT.later(() => { AU.play('key_appear', { vol: 1, reverb: true }); WORLD.spawnPickup('exitkey', 1, VOLAND.x, WORLD.fy(VOLAND.f) + 1, VOLAND.z, VOLAND.f, false); RT.hud.gbPing('КЛЮЧ ВЫХОДА'); }, 1200);
    SAVE.write(Game1.snapshot());
  },
  useExit() {
    const e = WORLD.exitDoor;
    if (e.state === 'ready') { e.state = 'open'; AU.play('door_open_1', { vol: 1, pos: { x: e.x, z: e.z, f: 1 } }); AU.play('lock_open', { vol: .8, pos: { x: e.x, z: e.z, f: 1 } }); e.light.intensity = 3; e.glowPlane.visibility = .7; RT.hud.white(.4, 1.5); return; }
    if (e.state === 'chained' && RT.stats.exitKey) { e.state = 'unlocking'; this.unlockStage = 0; this.unlockT = 0; AU.play('key_show', { vol: 1, pos: { x: e.x, z: e.z, f: 1 } }); return; }
    if (e.state === 'chained') { AU.play('door_locked_3', { vol: .85, pos: { x: e.x, z: e.z, f: 1 } }); }
  },
  updateUnlock(dt) {
    const e = WORLD.exitDoor; this.unlockT += dt;
    const durs = [AU.dur('door_unlock_1') || 2.5, AU.dur('door_unlock_2') || 2, AU.dur('door_unlock_3') || .6];
    if (this.unlockStage === 0) {
      if (this.unlockT === dt) AU.play('door_unlock_1', { vol: 1, pos: { x: e.x, z: e.z, f: 1 } });
      e.chains[0].position.x = EXITW / 2 + Math.sin(performance.now() * .04) * .1;
      if (this.unlockT >= durs[0]) { this.unlockStage = 1; this.unlockT = 0; e.chains[0].setEnabled(false); AU.play('door_unlock_2', { vol: 1, pos: { x: e.x, z: e.z, f: 1 } }); HAP.door(); }
    } else if (this.unlockStage === 1) {
      for (let i = 1; i < 3; i++) e.chains[i].scaling.setAll(Math.max(.01, 1 - this.unlockT / durs[1]));
      if (this.unlockT >= durs[1]) { this.unlockStage = 2; this.unlockT = 0; e.chains.forEach(c => c.setEnabled(false)); AU.play('door_unlock_3', { vol: 1, pos: { x: e.x, z: e.z, f: 1 } }); }
    } else if (this.unlockStage === 2) {
      e.lock.rotation.z = Math.min(1.2, this.unlockT * 3);
      if (this.unlockT >= durs[2]) { e.state = 'ready'; e.lock.setEnabled(false); RT.hud.gbPing('ВЫХОД ГОТОВ'); HAP.action(); }
    }
  },
  die() {
    if (RT.over) return; RT.over = true; RT.mode = 'dead'; this.deathT = 0; this._fd = false; this._rs = false;
    AU.stopMusic(.5); AU.stopLoopsExcept([], .5); HAP.death();
    RT.later(() => { AU.music('lose_theme', 1, .3); RT.hud.showDeath(); RT.container.style.transition = `filter ${C.DEATH.gray}s ease`; RT.container.style.filter = 'grayscale(1) brightness(.55) contrast(1.1)'; }, C.DEATH.musicAt * 1000);
  },
  updateDeath(dt) {
    this.deathT += dt;
    const dur = AU.dur('lose_theme') || 3;
    const fadeAt = C.DEATH.musicAt + Math.max(1.5, dur - C.DEATH.fade);
    if (!this._fd && this.deathT >= fadeAt) { this._fd = true; RT.hud.fade(1, C.DEATH.fade); }
    if (!this._rs && this.deathT >= fadeAt + C.DEATH.fade) { this._rs = true; this.results(false); }
  },
  win() {
    if (RT.over) return; RT.over = true; RT.mode = 'won'; this.winT = 0; this._fd = false; this._rs = false;
    AU.stopMusic(.5); AU.stopLoopsExcept([], .5); AU.music('win_theme', 1, .5); HAP.win(); RT.hud.white(1, 1.5);
  },
  updateWin(dt) {
    this.winT += dt;
    if (!this._fd && this.winT >= 4) { this._fd = true; RT.hud.fade(1, 2); }
    if (!this._rs && this.winT >= 6) { this._rs = true; this.results(true); }
  },
  results(won) { SAVE.bankAdd(RT.stats.coins); SAVE.clear(); AU.stopMusic(.5); AU.music(won ? 'win_results' : 'lose_results', .85, .8); RT.hud.showResults(won); }
};

// ================= ТУННЕЛЬ ЗАГРУЗКИ (стиль index.html) =================
function createTunnel(canvasId) {
  const cv = $id(canvasId); if (!cv) return null;
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 uv;uniform vec2 R;uniform float T;uniform float B;uniform float E;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
void main(){vec2 q=(uv-.5);q.x*=R.x/max(R.y,1.);float r=length(q);float a=atan(q.y,q.x);
float sp=T*(1.2+B*3.0);float tun=fract(1.0/max(r,.06)*.35-sp*.25);
float rings=smoothstep(.0,.5,tun)*smoothstep(1.,.5,tun);
float spokes=pow(abs(sin(a*6.0+sp*.4)),8.0);
vec3 col=mix(vec3(.05,.02,.08),vec3(.35,.06,.10),rings*.7+spokes*.25);
col+=vec3(.6,.12,.14)*pow(max(0.,1.-r*1.6),3.0)*.6;
col*=smoothstep(1.1,.25,r);col+=hs(uv*R+T)*.03;
col=mix(col,vec3(.45,.02,.02),E*.6);
gl_FragColor=vec4(col,1.);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { gl.deleteShader(o); return null; } return o; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(pr, 'R'), uT = gl.getUniformLocation(pr, 'T'), uB = gl.getUniformLocation(pr, 'B'), uE = gl.getUniformLocation(pr, 'E');
  let on = false, raf = 0, t0 = performance.now(), last = 0, boost = 0, err = 0;
  const size = () => { const w = Math.max(240, innerWidth), h = Math.max(160, innerHeight); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } };
  const loop = now => { if (!on) return; raf = requestAnimationFrame(loop); if (now - last < 33) return; last = now; size(); gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, (now - t0) / 1000); gl.uniform1f(uB, boost); gl.uniform1f(uE, err); gl.drawArrays(gl.TRIANGLES, 0, 6); };
  return {
    start() { on = true; t0 = performance.now(); raf = requestAnimationFrame(loop); },
    stop() { on = false; cancelAnimationFrame(raf); try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {} },
    boost() { boost = 1; }, setError(v) { err = v ? 1 : 0; }, recover() { err = 0; }
  };
}

// ================= HUD =================
const HUD = {
  el: {}, gb: { mode: 'boot', menuIdx: 0, floor: 1, t: 0, msg: '', msgT: 0 }, tunnel: null,
  build() {
    const box = RT.container;
    box.innerHTML = `
<div class="g1-hud" id="g1-hud">
  <div class="g1-look" id="g1-look"></div>
  <div class="g1-vig"></div><div class="g1-dmg" id="g1-dmg"></div>
  <div class="g1-room" id="g1-room"></div>
  <div class="g1-obj" id="g1-obj"></div>
  <button class="g1-icon g1-pausebtn" id="g1-pause">⏸</button>
  <div class="g1-health" id="g1-health">
    <img class="g1-health__bg" src="${window.GameAssets?.health_bg || './Текстуры/Здоровье/Здоровье фон.png'}" alt="">
    <div class="g1-health__fgwrap" id="g1-hwrap"><img class="g1-health__fg" src="${window.GameAssets?.health || './Текстуры/Здоровье/Здоровье.png'}" alt=""></div>
    <div class="g1-health__num" id="g1-hnum">100</div>
  </div>
  <div class="g1-joy" id="g1-joy"><div class="g1-joy__base"></div><div class="g1-joy__knob" id="g1-joyknob"></div></div>
  <div class="g1-peek" id="g1-peek"><img src="${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}" alt=""><canvas id="g1-pkscreen" width="160" height="144"></canvas></div>
  <div class="g1-gbback" id="g1-gbback"></div>
  <div class="g1-gbfull" id="g1-gbfull">
    <img class="g1-gb__img" src="${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}" alt="GBH">
    <canvas class="g1-gb__screen" id="g1-gbscreen" width="160" height="144"></canvas>
    <div class="g1-gb__btn" data-gb="up" style="left:21%;top:56.5%;width:14%;height:8%"></div>
    <div class="g1-gb__btn" data-gb="down" style="left:21%;top:70%;width:14%;height:8%"></div>
    <div class="g1-gb__btn" data-gb="left" style="left:13%;top:62%;width:10%;height:9%"></div>
    <div class="g1-gb__btn" data-gb="right" style="left:33%;top:62%;width:10%;height:9%"></div>
    <div class="g1-gb__btn" data-gb="a" style="left:70%;top:58%;width:12%;height:8.5%;border-radius:50%"></div>
    <div class="g1-gb__btn" data-gb="b" style="left:57%;top:61%;width:12%;height:8.5%;border-radius:50%"></div>
    <div class="g1-gb__btn" data-gb="select" style="left:41%;top:77.5%;width:10%;height:4.5%"></div>
    <div class="g1-gb__btn" data-gb="start" style="left:52%;top:77.5%;width:10%;height:4.5%"></div>
  </div>
  <div class="g1-cross" id="g1-cross"><div class="g1-cross__ring" id="g1-ring"></div><div class="g1-cross__dot"></div><div class="g1-cross__lbl" id="g1-lbl"></div></div>
  <button class="g1-btn g1-btn--act" id="g1-act"><span>✋</span></button>
  <button class="g1-btn g1-btn--dlg" id="g1-dlg"><span>💬</span></button>
  <button class="g1-btn g1-btn--flash on" id="g1-flash"><span>🔦</span></button>
  <button class="g1-btn g1-btn--crouch" id="g1-crouch"><span>🧎</span></button>
  <button class="g1-btn g1-btn--run" id="g1-run"><span>🏃</span></button>
  <button class="g1-btn g1-btn--burst" id="g1-burst"><span>⚡</span><div class="g1-cd" id="g1-bcd"></div></button>
  <div class="g1-charge" id="g1-charge"><i id="g1-chargebar"></i></div>
  <div class="g1-dlgbox" id="g1-dlgbox"><div class="who" id="g1-dwho"></div><div class="txt" id="g1-dtxt"></div></div>
  <div class="g1-lose" id="g1-lose"></div>
  <div class="g1-fade" id="g1-fade"></div>
  <div class="g1-white" id="g1-white"></div>
  <div class="g1-blink" id="g1-blink"></div>
  <div class="g1-modal" id="g1-modal"><div class="g1-modal__card" id="g1-mcard"></div></div>
  <div class="g1-res" id="g1-res"></div>
</div><style>${this.css()}</style>`;
    const ids = ['hud', 'dmg', 'room', 'obj', 'pause', 'health', 'hwrap', 'hnum', 'peek', 'pkscreen', 'gbback', 'gbfull', 'gbscreen', 'cross', 'ring', 'lbl', 'look', 'joy', 'joyknob', 'act', 'dlg', 'flash', 'crouch', 'run', 'burst', 'bcd', 'charge', 'chargebar', 'dlgbox', 'dwho', 'dtxt', 'lose', 'fade', 'white', 'blink', 'modal', 'mcard', 'res'];
    for (const id of ids) this.el[id] = $id('g1-' + id);
    this.el.joyKnob = this.el.joyknob;
    this.gb.ctx = this.el.gbscreen.getContext('2d');
    this.gb.pctx = this.el.pkscreen.getContext('2d');
    this.el.hud.classList.toggle('is-mobile', RT.isMobile);
    RT.on(this.el.peek, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.gbOpen(); });
    RT.on(this.el.gbback, 'pointerdown', e => { e.stopPropagation(); this.gbClose(); });
    this.el.gbfull.querySelectorAll('.g1-gb__btn').forEach(b => RT.on(b, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.gbPress(b.dataset.gb); }));
    RT.later(() => { this.gb.mode = 'menu'; }, 2200);
  },
  loadBegin() {
    const ls = $id('loading-screen'); if (ls) { ls.classList.add('active'); ls.classList.remove('err'); }
    const l1 = $id('load-line1'), l2 = $id('load-line2'), l3 = $id('load-line3');
    if (l1) l1.textContent = 'Подготовка...'; if (l2) l2.textContent = ''; if (l3) l3.textContent = '';
    this.tunnel = createTunnel('load-gl'); this.tunnel?.start();
    const id = ['menu_loading', 'menu_titles', 'menu_theme'].find(i => AU.has(i)) || 'menu_titles';
    AU.load(id).then(() => AU.music(id, .8, .9));
  },
  loadStage(t, p) { const l1 = $id('load-line1'), l2 = $id('load-line2'); if (l1) l1.textContent = t; if (l2) l2.textContent = Math.round(p * 100) + '%'; },
  async loadFinish() {
    AU.stopMusic(1.5);
    this.tunnel?.boost();
    const wo = $id('white-overlay');
    if (wo) { wo.style.transition = 'opacity 1.5s cubic-bezier(.4,0,.2,1)'; wo.style.opacity = '1'; }
    await sleep(1500);
    this.tunnel?.stop(); this.tunnel = null;
    $id('loading-screen')?.classList.remove('active');
    if (wo) { wo.style.transition = 'none'; wo.style.opacity = '0'; }
  },
  loadError(msg) {
    const ls = $id('loading-screen'); ls?.classList.add('active'); ls?.classList.add('err');
    this.tunnel?.setError(true);
    const l3 = $id('load-line3'); if (l3) l3.textContent = msg;
    AU.stopMusic(1);
    L('load-error', msg, [], null, 'error');
  },
  gbOpen() {
    if (RT.gbhOpen || RT.over || RT.mode !== 'play') return;
    RT.gbhOpen = true;
    AU.play('btn_select', { vol: .6, space: false }); HAP.tap();
    this.el.peek.classList.add('away');
    RT.setSlow(true);
    RT.later(() => { this.el.gbback.classList.add('on'); this.el.gbfull.classList.remove('out'); this.el.gbfull.classList.add('in'); }, C.GBH_AWAY * 1000);
    try { document.exitPointerLock?.(); } catch (e) {}
  },
  gbClose() {
    if (!RT.gbhOpen) return;
    RT.gbhOpen = false;
    AU.play('btn_back', { vol: .6, space: false }); HAP.tap();
    this.el.gbfull.classList.remove('in'); this.el.gbfull.classList.add('out');
    this.el.gbback.classList.remove('on');
    RT.setSlow(false);
    RT.later(() => { this.el.peek.classList.remove('away'); }, C.GBH_OUT * 1000);
  },
  gbPress(btn) {
    AU.play('btn_select', { vol: .5, space: false }); HAP.tap();
    const g = this.gb;
    if (btn === 'start') { this.gbClose(); return; }
    if (btn === 'select') { g.mode = g.mode === 'map' ? 'stats' : 'map'; g.floor = PLAYER.floor; return; }
    if (g.mode === 'menu') {
      if (btn === 'up') g.menuIdx = (g.menuIdx + 2) % 3;
      if (btn === 'down') g.menuIdx = (g.menuIdx + 1) % 3;
      if (btn === 'a') { g.mode = ['map', 'stats', 'help'][g.menuIdx]; g.floor = PLAYER.floor; }
    } else if (g.mode === 'map') {
      if (btn === 'up') g.floor = clamp(g.floor + 1, 1, 4);
      if (btn === 'down') g.floor = clamp(g.floor - 1, 1, 4);
      if (btn === 'b') { g.mode = 'menu'; AU.play('btn_back', { vol: .5, space: false }); }
    } else if (btn === 'b') { g.mode = 'menu'; AU.play('btn_back', { vol: .5, space: false }); }
  },
  gbPing(t) { this.gb.msg = t; this.gb.msgT = 3; AU.play('gameboy_message', { vol: .6, space: false }); },
  renderGb(dt) {
    const c = this.gb.ctx, W = C.GB.W, Hh = C.GB.H, g = this.gb;
    g.t += dt;
    c.fillStyle = '#9bbc0f'; c.fillRect(0, 0, W, Hh);
    c.fillStyle = '#0f380f'; c.font = 'bold 9px monospace';
    if (g.mode === 'boot') { c.font = 'bold 12px monospace'; c.fillText('GAME BOY', 42, 60); c.fillText('HORROR', 52, 76); if (Math.floor(g.t * 2) % 2) c.fillText('▶', 76, 100); }
    else if (g.mode === 'menu') {
      c.fillText('≡ МЕНЮ GBH', 8, 14);
      ['КАРТА', 'СТАТУС', 'ПОМОЩЬ'].forEach((it, i) => { c.fillStyle = i === g.menuIdx ? '#0f380f' : '#306230'; c.fillText((i === g.menuIdx ? '▶ ' : '  ') + it, 12, 40 + i * 18); });
      c.fillStyle = '#306230'; c.fillText('A-выбор START-выход', 8, 132);
    } else if (g.mode === 'map') {
      c.fillText('КАРТА  ЭТАЖ ' + g.floor, 8, 12);
      const rooms = WORLD.rooms.filter(r => r.f === g.floor && r.def.type !== 'void');
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const r of rooms) { x0 = Math.min(x0, r.x0); z0 = Math.min(z0, r.z0); x1 = Math.max(x1, r.x1); z1 = Math.max(z1, r.z1); }
      const sc = Math.min((W - 16) / (x1 - x0), (Hh - 30) / (z1 - z0));
      const ox = 8 - x0 * sc, oz = 20 - z0 * sc;
      c.strokeStyle = '#306230'; c.lineWidth = 1;
      for (const r of rooms) { c.fillStyle = r.def.always ? '#8bac0f' : '#9bbc0f'; c.fillRect(r.x0 * sc + ox, r.z0 * sc + oz, (r.x1 - r.x0) * sc, (r.z1 - r.z0) * sc); c.strokeRect(r.x0 * sc + ox, r.z0 * sc + oz, (r.x1 - r.x0) * sc, (r.z1 - r.z0) * sc); }
      for (const d of WORLD.doors.values()) if (d.f === g.floor) { c.fillStyle = d.state === 'open' ? '#9bbc0f' : '#0f380f'; c.fillRect(d.cx * sc + ox - 1.5, d.cz * sc + oz - 1.5, 3, 3); }
      if (PLAYER.floor === g.floor) { c.fillStyle = Math.floor(g.t * 3) % 2 ? '#0f380f' : '#306230'; c.beginPath(); c.arc(PLAYER.x * sc + ox, PLAYER.z * sc + oz, 3, 0, 7); c.fill(); }
      if (VOLAND.spawned && VOLAND.f === g.floor && d2(VOLAND.x, VOLAND.z, PLAYER.x, PLAYER.z) < 24) { c.fillStyle = '#0f380f'; c.fillRect(VOLAND.x * sc + ox - 2, VOLAND.z * sc + oz - 2, 4, 4); }
      c.fillStyle = '#306230'; c.fillText('↑↓ этаж  B-назад', 8, 138);
    } else if (g.mode === 'stats') {
      c.fillText('СТАТУС', 8, 14);
      c.fillText('ВРЕМЯ  ' + fmtTime(RT.time), 8, 34); c.fillText('ДВЕРИ  ' + RT.stats.doors + '/15', 8, 50);
      c.fillText('МОНЕТЫ ' + RT.stats.coins, 8, 66); c.fillText('КЛЮЧИ  ' + RT.stats.keys, 8, 82);
      c.fillText('HP     ' + Math.round(PLAYER.health.hp), 8, 98); c.fillText('БАНК   ' + SAVE.bankGet(), 8, 114);
      c.fillStyle = '#306230'; c.fillText('B-назад', 8, 138);
    } else {
      c.fillText('ПОМОЩЬ', 8, 14); c.font = '8px monospace';
      c.fillText('E/✋ действие', 8, 34); c.fillText('F/🔦 фонарь', 8, 48); c.fillText('C/🧎 присед тихо', 8, 62);
      c.fillText('SHIFT/🏃 бег шум', 8, 76); c.fillText('Q/⚡ вспышка зажать', 8, 90); c.fillText('TAB GBH', 8, 104); c.fillText('B-назад', 8, 138);
    }
    if (g.msgT > 0) { g.msgT -= dt; c.fillStyle = '#0f380f'; c.fillRect(0, Hh - 16, W, 16); c.fillStyle = '#9bbc0f'; c.font = 'bold 8px monospace'; c.fillText(g.msg.slice(0, 24), 4, Hh - 5); }
    c.fillStyle = 'rgba(15,56,15,.08)'; for (let y = 0; y < Hh; y += 2) c.fillRect(0, y, W, 1);
    this.gb.pctx.drawImage(this.el.gbscreen, 0, 0);
  },
  objective() {
    const p = QUEST.phase;
    if (p === 'explore' || p === 'hunt') return 'Двери ' + RT.stats.doors + '/15 · Ключи ' + RT.stats.keys;
    if (p === 'k4f') return 'Ключ 4 этажа получен — поднимайся на чердак';
    if (p === 'dialogue' || p === 'portal') return '';
    if (p === 'boss') return 'Уничтожь Воланда · HP ' + VOLAND.hp;
    if (p === 'exit') return RT.stats.exitKey ? 'Ключ от выхода — к двери фойе' : 'Найди ключ от выхода';
    return '';
  },
  update(dt) {
    const h = PLAYER.health, hp = h.hp;
    const beat = 1 + Math.max(0, Math.sin(h.beat * Math.PI * 2)) * (.04 + .1 * h.heartGain);
    const sc = (.3 + .7 * clamp(hp / 100, 0, 1)) * beat;
    this.el.hwrap.style.transform = `scale(${sc.toFixed(3)})`;
    this.el.hnum.textContent = Math.max(0, Math.round(hp));
    this.el.hud.classList.toggle('low', hp < 32);
    this.el.dmg.style.opacity = String(clamp(this._dmg || 0, 0, .85)); this._dmg = Math.max(0, (this._dmg || 0) - dt * 1.6);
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
  roomName(n) { const e = this.el.room; e.textContent = n; e.style.transition = 'none'; e.style.opacity = '0'; requestAnimationFrame(() => { e.style.transition = 'opacity .6s'; e.style.opacity = '1'; clearTimeout(this._rt); this._rt = RT.later(() => e.style.opacity = '0', 2200); }); },
  flashDamage() { this._dmg = .85; },
  flashWhite(p) { this.white(.3 + p * .3, .1); RT.later(() => this.white(0, .5), 120); },
  white(v, s) { this.el.white.style.transition = `opacity ${s}s ease`; this.el.white.style.opacity = String(v); },
  fade(v, s) { this.el.fade.style.transition = `opacity ${s}s ease`; this.el.fade.style.opacity = String(v); },
  blink() { this.el.blink.style.opacity = '1'; RT.later(() => this.el.blink.style.opacity = '0', 180); },
  showDialogue(who, txt) { this.el.dlgbox.style.display = 'block'; this.el.dwho.textContent = who; this.el.dtxt.textContent = txt; },
  setDialogueText(t) { this.el.dtxt.textContent = t; },
  hideDialogue() { this.el.dlgbox.style.display = 'none'; },
  showDeath() { this.el.lose.style.backgroundImage = `url('${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}')`; this.el.lose.style.display = 'block'; requestAnimationFrame(() => this.el.lose.style.opacity = '1'); },
  showResults(won) {
    const t = Math.floor(RT.time);
    const rank = won ? (t < 600 && RT.stats.coins > 800 ? 'S' : t < 900 ? 'A' : t < 1400 ? 'B' : 'C') : '—';
    this.el.res.style.display = 'flex';
    this.el.res.innerHTML = `
      <h2 style="color:${won ? '#5BE584' : '#c81f2e'}">${won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'}</h2>
      <div class="g1-rank">РАНГ ${rank}</div>
      <div class="rs">Время: <b>${fmtTime(t)}</b></div>
      <div class="rs">Двери: <b>${RT.stats.doors}/15</b></div>
      <div class="rs">Монеты: <b>${RT.stats.coins}</b> · Банк: <b>${SAVE.bankGet()}</b></div>
      <div class="rs">Броски/попадания: <b>${RT.stats.throws}/${RT.stats.hits}</b></div>
      <div class="rs">Воланд: <b>${RT.stats.boss ? 'побеждён' : 'жив'}</b></div>
      <div class="g1-mbtns"><button class="g1-mb primary" id="g1-again">Ещё раз</button><button class="g1-mb ghost" id="g1-tomenu">В меню</button></div>`;
    $id('g1-again').onclick = () => { SAVE.clear(); location.reload(); };
    $id('g1-tomenu').onclick = () => Game1.exitToMenu();
  },
  css() { return `
.g1-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',system-ui,sans-serif;color:#f0e7d5;--ix:14px;--iy:12px;--btn:60px;--joy:128px;--gbw:min(36vmin,280px);--hbw:min(20vmin,120px);opacity:0;transition:opacity .8s;touch-action:none;-webkit-user-select:none;user-select:none}
.g1-hud.playing{opacity:1}
.g1-hud button{pointer-events:auto;font-family:inherit}
.g1-look{position:absolute;inset:0;pointer-events:auto;touch-action:none;z-index:1;display:none}
.g1-hud.is-mobile .g1-look{display:block}
.g1-vig{position:absolute;inset:0;z-index:2;background:radial-gradient(ellipse at 50% 50%,transparent 44%,rgba(4,2,8,.66) 100%)}
.g1-dmg{position:absolute;inset:0;z-index:2;opacity:0;background:radial-gradient(ellipse at 50% 50%,transparent 32%,rgba(200,31,46,.75) 100%)}
.g1-hud.low .g1-vig{background:radial-gradient(ellipse at 50% 50%,transparent 28%,rgba(120,10,20,.75) 100%);animation:g1p 1.1s ease-in-out infinite}
@keyframes g1p{0%,100%{opacity:.7}50%{opacity:1}}
.g1-room{position:absolute;z-index:8;top:calc(var(--iy) + env(safe-area-inset-top));left:var(--ix);font-size:clamp(14px,3vmin,22px);font-weight:900;opacity:0;text-shadow:0 2px 10px #000,0 0 18px rgba(217,164,65,.4)}
.g1-obj{position:absolute;z-index:8;top:calc(var(--iy) + 40px + env(safe-area-inset-top));left:var(--ix);font-size:clamp(10px,1.8vmin,13px);letter-spacing:.06em;color:#d9c9a8;text-shadow:0 2px 8px #000;opacity:.85}
.g1-pausebtn{position:absolute;z-index:9;top:calc(var(--iy) + env(safe-area-inset-top));left:50%;transform:translateX(-50%)}
.g1-icon{width:42px;height:42px;border-radius:11px;cursor:pointer;font-size:15px;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.36);color:#f4d488;backdrop-filter:blur(8px)}
.g1-health{position:absolute;z-index:8;left:var(--ix);bottom:calc(var(--iy) + env(safe-area-inset-bottom));width:var(--hbw);aspect-ratio:1/1;filter:drop-shadow(0 6px 18px rgba(0,0,0,.75))}
.g1-health__bg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.g1-health__fgwrap{position:absolute;inset:0;transform-origin:50% 52%;transition:transform .12s linear}
.g1-health__fg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.g1-health__num{position:absolute;left:105%;bottom:18%;font-size:clamp(15px,3vmin,24px);font-weight:900;color:#e8c86a;text-shadow:0 2px 6px #000,0 0 10px rgba(200,60,40,.6)}
.g1-joy{position:absolute;z-index:6;left:var(--ix);bottom:calc(var(--iy) + var(--hbw) + 22px);width:var(--joy);height:var(--joy);pointer-events:auto;touch-action:none;display:none}
.g1-hud.is-mobile .g1-joy{display:block}
.g1-joy__base{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 50% 45%,rgba(240,231,213,.1),rgba(10,7,16,.42) 70%);border:2px solid rgba(217,164,65,.34)}
.g1-joy__knob{position:absolute;left:50%;top:50%;width:42%;height:42%;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.5),rgba(217,164,65,.32) 60%,rgba(20,14,26,.7));border:1.5px solid rgba(240,231,213,.6)}
.g1-peek{position:absolute;z-index:7;right:6px;bottom:0;width:var(--gbw);aspect-ratio:840/1200;transform:translateY(56%);transition:transform .3s cubic-bezier(.4,0,.6,1);pointer-events:auto;cursor:pointer;filter:drop-shadow(-6px -4px 16px rgba(0,0,0,.8))}
.g1-peek.away{transform:translateY(56%) translateX(160%)}
.g1-peek img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
.g1-peek canvas{position:absolute;left:29.3%;top:12.8%;width:41.2%;height:26.2%;image-rendering:pixelated;pointer-events:none;box-shadow:0 0 12px rgba(155,188,15,.3)}
.g1-gbback{position:absolute;inset:0;z-index:40;background:rgba(0,0,0,.25);opacity:0;pointer-events:none;transition:opacity .45s}
.g1-gbback.on{opacity:1;pointer-events:auto}
.g1-gbfull{position:absolute;z-index:41;left:50%;bottom:0;height:min(94vh,820px);aspect-ratio:840/1200;transform:translate(-50%,115%);transition:transform .6s cubic-bezier(.2,.8,.2,1);pointer-events:none;filter:drop-shadow(0 10px 40px rgba(0,0,0,.9))}
.g1-gbfull.in{transform:translate(-50%,1.5vh);pointer-events:auto}
.g1-gbfull.out{transition:transform .75s cubic-bezier(.5,0,.8,.4);transform:translate(-50%,115%);pointer-events:none}
.g1-gb__img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
.g1-gb__screen{position:absolute;left:29.3%;top:12.8%;width:41.2%;height:26.2%;border-radius:3px;image-rendering:pixelated;box-shadow:0 0 16px rgba(155,188,15,.4),inset 0 0 10px rgba(0,0,0,.5);pointer-events:none}
.g1-gb__btn{position:absolute;cursor:pointer;pointer-events:auto;border-radius:8px}
.g1-gb__btn:active{background:rgba(255,255,255,.2)}
.g1-cross{position:absolute;z-index:5;left:50%;top:50%;transform:translate(-50%,-50%);width:56px;height:56px}
.g1-cross__dot{position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:#f0e7d5;box-shadow:0 0 6px rgba(0,0,0,.9)}
.g1-cross__ring{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px;border-radius:50%;border:2px solid rgba(240,231,213,.9);opacity:0;transform:scale(.5);transition:.22s cubic-bezier(.22,.9,.24,1)}
.g1-cross.hot .g1-cross__ring{opacity:1;transform:scale(1);animation:g1r 1.4s ease-in-out infinite}
.g1-cross.hot.blocked .g1-cross__ring{border-color:#ff3b3b;box-shadow:0 0 12px rgba(255,40,40,.7)}
.g1-cross.hot:not(.blocked) .g1-cross__ring{border-color:#fff;box-shadow:0 0 12px rgba(255,255,255,.5)}
@keyframes g1r{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}
.g1-cross__lbl{position:absolute;left:50%;top:calc(50% + 26px);transform:translateX(-50%);font-size:11.5px;font-weight:700;color:#fff;white-space:nowrap;text-shadow:0 2px 8px #000;opacity:0;transition:.2s}
.g1-cross.hot .g1-cross__lbl{opacity:1}
.g1-cross.hot.blocked .g1-cross__lbl{color:#ff6b6b}
.g1-btn{position:absolute;z-index:6;width:var(--btn);height:var(--btn);border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 42% 34%,rgba(255,255,255,.14),rgba(14,10,22,.5) 72%);border:2px solid rgba(240,231,213,.3);color:#f0e7d5;backdrop-filter:blur(8px);transition:transform .14s,border-color .2s,box-shadow .2s,opacity .3s;touch-action:none;overflow:hidden}
.g1-btn span{font-size:calc(var(--btn)*.4);line-height:1}
.g1-btn:active{transform:scale(.9)}
.g1-btn.on{border-color:#d9a441;box-shadow:0 0 20px rgba(217,164,65,.6)}
.g1-btn.cool{opacity:.45}
.g1-btn--act{right:calc(var(--ix) + var(--gbw) + 14px);bottom:calc(var(--iy) + var(--btn)*2 + 26px);opacity:.15}
.g1-btn--act.ready{opacity:1;border-color:#fff;box-shadow:0 0 20px rgba(255,255,255,.4)}
.g1-btn--dlg{right:calc(var(--ix) + var(--gbw) + 14px);bottom:calc(var(--iy) + var(--btn)*3 + 40px);display:none;border-color:#d9a441}
.g1-btn--flash{right:calc(var(--ix) + var(--gbw) + 14px);bottom:calc(var(--iy) + var(--btn) + 12px)}
.g1-btn--crouch{right:calc(var(--ix) + var(--gbw) + var(--btn) + 26px);bottom:calc(var(--iy) + var(--btn) + 12px)}
.g1-btn--run{right:calc(var(--ix) + var(--gbw) + var(--btn) + 26px);bottom:var(--iy)}
.g1-btn--burst{right:calc(var(--ix) + var(--gbw) + 14px);bottom:var(--iy)}
.g1-cd{position:absolute;left:0;bottom:0;width:100%;height:0;background:rgba(0,0,0,.6);pointer-events:none}
.g1-charge{position:absolute;z-index:6;left:50%;top:58%;transform:translateX(-50%);width:180px;height:10px;border-radius:6px;background:rgba(0,0,0,.55);border:1px solid #d9a441;display:none}
.g1-charge i{display:block;height:100%;width:0;background:linear-gradient(90deg,#f4d488,#fff);border-radius:6px}
.g1-dlgbox{position:absolute;z-index:30;left:50%;bottom:16px;transform:translateX(-50%);width:min(92%,620px);background:rgba(10,7,16,.92);border:2px solid #d9a441;border-radius:12px;padding:14px 18px;display:none}
.g1-dlgbox .who{color:#f4d488;font-weight:900;font-size:14px;margin-bottom:6px}
.g1-dlgbox .txt{font-size:15px;line-height:1.45;min-height:44px}
.g1-lose{position:absolute;inset:0;z-index:71;display:none;background:#000 center/contain no-repeat;opacity:0;transition:opacity .8s}
.g1-fade{position:absolute;inset:0;z-index:72;background:#000;opacity:0;pointer-events:none}
.g1-white{position:absolute;inset:0;z-index:73;background:#fff;opacity:0;pointer-events:none}
.g1-blink{position:absolute;inset:0;z-index:74;background:#000;opacity:0;pointer-events:none;transition:opacity .18s}
.g1-modal{position:absolute;inset:0;z-index:80;display:none;align-items:center;justify-content:center;background:rgba(4,3,9,.25);pointer-events:auto}
.g1-modal.on{display:flex}
.g1-modal__card{width:min(94vw,440px);padding:24px;border-radius:20px;text-align:center;background:linear-gradient(160deg,rgba(34,22,48,.96),rgba(13,10,20,.98));border:1px solid rgba(217,164,65,.4)}
.g1-modal__card h2{font-size:22px;font-weight:900;margin:0 0 8px}
.g1-sub{font-size:12.5px;color:#a2937c;margin-bottom:16px}
.g1-stats{display:flex;gap:8px;justify-content:center;margin-bottom:18px;flex-wrap:wrap}
.g1-stats span{flex:1;min-width:88px;padding:9px 6px;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:#a2937c}
.g1-stats b{display:block;margin-top:4px;font-size:16px;color:#f0e7d5}
.g1-mbtns{display:flex;gap:10px;margin-top:12px;justify-content:center}
.g1-mb{height:46px;padding:0 26px;border-radius:12px;cursor:pointer;font-size:14px;font-weight:800;color:#f0e7d5;background:linear-gradient(160deg,rgba(255,255,255,.1),rgba(255,255,255,.03));border:1px solid rgba(240,231,213,.28)}
.g1-mb.primary{background:linear-gradient(160deg,#ff4a52,#c81f2e 55%,#7a0f18)}
.g1-mb.ghost{background:transparent;color:#a2937c}
.g1-res{position:absolute;inset:0;z-index:85;display:none;align-items:center;justify-content:center;flex-direction:column;gap:10px;background:rgba(5,4,7,.97);pointer-events:auto}
.g1-res h2{font-size:38px;letter-spacing:3px;margin:0}
.g1-rank{font-size:26px;color:#f4d488;font-weight:900}
.g1-res .rs{font-size:16px;color:#ccc}
@media (max-height:430px){.g1-hud{--btn:52px;--joy:104px;--gbw:min(30vmin,220px)}}
`; }
};

// ================= GAME1 =================
const CDN = ['https://cdn.babylonjs.com/babylon.js', 'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js', 'https://unpkg.com/babylonjs@7.54.3/babylon.js'];
function loadScript(u) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = u; s.async = true; s.onload = () => res(true); s.onerror = () => { s.remove(); rej(new Error(u)); }; document.head.appendChild(s); }); }
async function ensureBabylon() { if (window.BABYLON) return window.BABYLON; for (const u of CDN) { try { await withTimeout(loadScript(u), 12000, u); if (window.BABYLON) return window.BABYLON; } catch (e) { L('cdn', u, [], e, 'warn'); } } throw new Error('Babylon.js недоступен'); }

const Game1 = {
  async start(payload) {
    try { await this._start(payload); }
    catch (e) {
      L('start-fatal', 'game1: ' + (e.message || e), ['Game1.start()'], e, 'error');
      try { window.WError?.runtime?.('game1 start failed', e); } catch (x) {}
      HUD.loadError?.('Ошибка запуска: ' + (e.message || e));
    }
  },
  async _start(payload) {
    RT.payload = payload || {};
    RT.container = $id('game-container');
    RT.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
    RT.diffId = DIFF[payload?.difficulty] ? payload.difficulty : 'normal';
    RT.diff = DIFF[RT.diffId];
    RT.stats = { doors: 0, coins: 0, keys: 0, k4f: false, exitKey: false, boss: false, throws: 0, hits: 0 };
    RT.save = SAVE.load();
    const baseSeed = RT.save?.seed || (Date.now() % 2147483647);
    const made = VERIFY.make(baseSeed);
    RT.seed = made.scen.seed; RT.scen = made.scen; RT.plan = made.plan;
    RT.time = RT.save?.time || 0;
    const st = window.Settings?.current || {};
    RT.quality = RT.isMobile ? 'medium' : (st.render3D === 'low' ? 'low' : st.render3D === 'medium' ? 'medium' : 'high');
    MAT.size = st.textureQuality === 'low' ? 256 : st.textureQuality === 'ultra' ? 1024 : 512;
    HUD.build(); RT.hud = HUD;
    HUD.loadBegin();
    HUD.loadStage('Движок...', .04);
    B = await ensureBabylon();
    AU.init();
    HUD.loadStage('Звук...', .08);
    await AU.loadCritical((d, t) => HUD.loadStage('Звук ' + d + '/' + t, .08 + .25 * d / t));
    RT.canvas = document.createElement('canvas');
    RT.canvas.id = 'g1-canvas'; RT.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;outline:none;touch-action:none;z-index:0';
    RT.container.prepend(RT.canvas);
    RT.eng = new B.Engine(RT.canvas, true, { adaptToDeviceRatio: true, antialias: true, stencil: true });
    RT.eng.setHardwareScalingLevel(clamp(window.innerHeight / (st.renderHeight || 720), .6, 2));
    RT.scene = new B.Scene(RT.eng);
    RT.scene.clearColor = new B.Color4(.01, .008, .02, 1);
    RT.scene.fogMode = B.Scene.FOGMODE_EXP2;
    RT.scene.fogDensity = st.drawDistance === 'close' ? .055 : st.drawDistance === 'near' ? .045 : .034;
    RT.scene.fogColor = new B.Color3(.01, .008, .02);
    RT.scene.ambientColor = new B.Color3(.05, .05, .07);
    RT.cam = new B.UniversalCamera('cam', new B.Vector3(MAP.spawn.x * S, EYE, MAP.spawn.z * S), RT.scene);
    RT.cam.minZ = .1; RT.cam.maxZ = 130; RT.cam.fov = .9; RT.cam.inertia = 0;
    NAV.init(); RT.nav = NAV;
    MAT.build();
    HUD.loadStage('Особняк...', .38);
    await WORLD.build((t, p) => HUD.loadStage(t, .38 + p * .55));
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
    // Сразу в игре, без показа особняка.
    RT.mode = 'play';
    if (RT.save) {
      QUEST.phase = ['boss', 'exit'].includes(RT.save.phase) ? RT.save.phase : (RT.stats.k4f ? 'k4f' : (RT.save.phase === 'explore' ? 'explore' : 'hunt'));
      if (RT.save.voland?.spawned && QUEST.phase !== 'k4f') { VOLAND.spawned = true; VOLAND.mode = RT.save.voland.mode || 'roam'; VOLAND.x = RT.save.voland.x; VOLAND.z = RT.save.voland.z; VOLAND.f = RT.save.voland.f; VOLAND.hp = RT.save.voland.hp ?? 100; VOLAND.mesh.setEnabled(true); }
      if (QUEST.phase === 'boss') AU.music('boss_search', .8, 1);
      else if (QUEST.phase === 'hunt') AU.music('start_theme', .6, 1);
      else if (QUEST.phase === 'explore') AU.music('start_theme', .85, 1.5);
      PLAYER.camera(0);
    } else {
      QUEST.phase = 'explore'; QUEST.startT = C.START_TIMER;
      AU.music('start_theme', .85, 1.5);
      PLAYER.camera(0);
    }
    RT.running = true; RT._last = performance.now(); RT._saveT = 0;
    RT.eng.runRenderLoop(() => this.tick());
    L('start', 'game1 v5 seed=' + RT.seed + ' diff=' + RT.diffId + ' resume=' + !!RT.save, ['Game1.start()']);
  },
  bindGlobal() {
    RT.on(window, 'resize', () => RT.eng?.resize());
    RT.on(document, 'visibilitychange', () => { if (document.hidden && !RT.paused && !RT.over && RT.mode === 'play' && !RT.gbhOpen) this.togglePause(); });
    RT.on(window, 'pagehide', () => { if (!RT.over && RT.player) SAVE.flush(this.snapshot()); });
  },
  tick() {
    const now = performance.now();
    const rawDt = Math.min(.05, (now - RT._last) / 1000); RT._last = now;
    RT.timeScale = lerp(RT.timeScale, RT.targetScale, Math.min(1, rawDt * 4));
    const dt = rawDt * RT.timeScale;
    RT.time += dt;
    const canControl = !RT.paused && !RT.gbhOpen && !RT.over;
    if (RT.mode === 'play' && canControl) PLAYER.update(dt);
    else if (RT.mode === 'play') { PLAYER.health.update(dt); PLAYER.aimTarget = null; PLAYER._moving = false; }
    if (RT.mode === 'play' || RT.mode === 'dialogue') VOLAND.update(dt);
    QUEST.update(dt);
    NAV.update(dt);
    WORLD.updateLights(dt);
    WORLD.updateFlash(rawDt);
    WORLD.updateVisibility(rawDt);
    for (const d of WORLD.doors.values()) {
      d.angle = lerp(d.angle, d.target, Math.min(1, dt * 6));
      let rattle = 0;
      if (d.rattle > 0) { d.rattle -= dt; rattle = Math.sin(performance.now() * .06) * .04 * (d.rattle / .22); }
      d.pivot.rotation.y = d.baseRot + d.angle * d.sign + rattle;
    }
    const e = WORLD.exitDoor; if (e.state === 'open') { e.angle = lerp(e.angle, 1.85, dt * 3); e.pivot.rotation.y = e.angle; }
    PLAYER.camera(dt);
    HUD.update(rawDt);
    RT._saveT += rawDt;
    if (RT._saveT > C.AUTOSAVE && !RT.over && RT.mode === 'play') { RT._saveT = 0; SAVE.write(this.snapshot()); }
    RT.scene.render();
  },
  snapshot() {
    const doors = {}; for (const [id, d] of WORLD.doors) doors[id] = d.state;
    const cont = {}; for (const c of WORLD.containers) if (c.opened) cont[c.cid] = { opened: true, spawned: c.spawned };
    return {
      v: 5, seed: RT.seed, diff: RT.diffId, time: RT.time, phase: QUEST.phase, startT: QUEST.startT,
      stats: { ...RT.stats }, doors, cont,
      pickups: WORLD.pickups.filter(p => !p.taken).map(p => ({ kind: p.kind, n: p.n, x: p.x, y: p.y, z: p.z, f: p.f })),
      movables: WORLD.movables.map(m => ({ id: m.id, x: m.x, z: m.z, y: m.y, f: m.f, fallen: m.fallen, rot: m.mesh.rotation.z, restY: m.restY })),
      player: { x: PLAYER.x, z: PLAYER.z, f: PLAYER.floor, hp: PLAYER.health.hp, cap: PLAYER.health.cap },
      voland: { spawned: VOLAND.spawned, mode: VOLAND.mode, x: VOLAND.x, z: VOLAND.z, f: VOLAND.f, hp: VOLAND.hp },
      exit: { state: WORLD.exitDoor.state === 'unlocking' ? 'chained' : WORLD.exitDoor.state }
    };
  },
  restore(s) {
    RT.stats = { ...RT.stats, ...s.stats };
    for (const [id, st] of Object.entries(s.doors || {})) { const d = WORLD.doors.get(id); if (d) { d.state = st; d.target = st === 'open' ? 1.85 : 0; d.angle = d.target; } }
    for (const c of WORLD.containers) { const cs = s.cont?.[c.cid]; if (cs) { c.opened = true; c.spawned = cs.spawned; if (c.lid) { if (c.lidType === 'swing') c.lid.rotation.y = -1.7; else if (c.lidType === 'slide') c.lid.position.z = .5; else if (c.lidType === 'lid') c.lid.rotation.x = -1.15; else if (c.lidType === 'pop') { c.lid.position.y = 1.25; c.lid.rotation.z = .8; } else if (c.lidType === 'break') c.mesh.setEnabled(false); } } }
    for (const p of (s.pickups || [])) WORLD.spawnPickup(p.kind, p.n, p.x, p.y, p.z, p.f, false);
    for (const ms of (s.movables || [])) { const m = WORLD.movables.find(m => m.id === ms.id); if (m) { m.x = ms.x; m.z = ms.z; m.y = ms.y; m.restY = ms.restY ?? ms.y; m.fallen = ms.fallen; m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.z = ms.rot || 0; } }
    PLAYER.x = s.player.x; PLAYER.z = s.player.z; PLAYER.floor = s.player.f;
    PLAYER.health.hp = s.player.hp; PLAYER.health.cap = s.player.cap;
    if (s.exit?.state === 'ready' || s.exit?.state === 'open') { WORLD.exitDoor.state = s.exit.state; WORLD.exitDoor.chains.forEach(c => c.setEnabled(false)); WORLD.exitDoor.lock.setEnabled(false); if (s.exit.state === 'open') { WORLD.exitDoor.light.intensity = 3; WORLD.exitDoor.glowPlane.visibility = .7; } }
    if (['boss', 'exit'].includes(s.phase)) { for (const d of WORLD.doors.values()) if (d.state !== 'sealed') { d.state = 'sealed'; d.target = 0; } WORLD.spawnThrowables(); }
    L('restore', 'сейв восстановлен phase=' + s.phase, ['restore()']);
  },
  togglePause() {
    if (RT.over || RT.gbhOpen || RT.mode !== 'play') return;
    RT.paused = !RT.paused;
    const m = HUD.el.modal;
    if (!RT.paused) { m.classList.remove('on'); RT.setSlow(false); AU.setPaused(false); AU.echoResume(); RT._last = performance.now(); return; }
    try { document.exitPointerLock?.(); } catch (e) {}
    RT.setSlow(true); AU.echoPause(); AU.setPaused(true);
    HUD.el.mcard.innerHTML = `<h2>Пауза</h2><p class="g1-sub">Особняк замедлен. Эхо ещё звучит...</p>
      <div class="g1-stats"><span>Время<b>${fmtTime(RT.time)}</b></span><span>Двери<b>${RT.stats.doors}/15</b></span><span>HP<b>${Math.round(PLAYER.health.hp)}</b></span></div>
      <div class="g1-mbtns"><button class="g1-mb primary" id="g1-resume">Продолжить</button><button class="g1-mb ghost" id="g1-exit">В меню</button></div>`;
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
    if (mod?.Menu) await mod.Menu.start('title');
  },
  async leave() {
    RT.running = false; RT.over = true;
    AU.stopAll();
    try { document.exitPointerLock?.(); } catch (e) {}
    for (const id of RT.timers) clearTimeout(id); RT.timers = [];
    for (const [t, ev, fn, opt] of RT.listeners) { try { t.removeEventListener(ev, fn, opt); } catch (e) {} }
    RT.listeners = [];
    try { HUD.tunnel?.stop(); WORLD.dust?.dispose(); WORLD.pipeline?.dispose(); WORLD.glow?.dispose(); WORLD.shadow?.dispose(); RT.scene?.dispose(); RT.eng?.stopRenderLoop(); RT.eng?.dispose(); } catch (e) {}
    RT.eng = null; RT.scene = null; RT.cam = null;
    // Полный сброс кэшей, чтобы повторный вход был чистым и продолжал сейв.
    MAT.cache = {}; MAT.W = null;
    WORLD.doors.clear(); WORLD.pickups = []; WORLD.movables = []; WORLD.containers = []; WORLD.rooms = []; WORLD.projectiles = []; WORLD.shards = []; WORLD.scorches = []; WORLD.coinStreams = []; WORLD.windows = []; WORLD.stairs = []; WORLD.candles = [];
    WORLD.exitDoor = null; WORLD.painting = null; WORLD.flash = null; WORLD.flashModel = null; WORLD.cone = null; WORLD.dust = null; WORLD.pipeline = null; WORLD.glow = null; WORLD.shadow = null; WORLD.facade = null; WORLD.ground = null;
    NAV.segs = []; NAV.solids = [];
    AU.handles.clear(); AU.loops.clear(); AU.frozen = []; AU.mus = null; AU.musId = null; AU._fail.clear(); AU._loading.clear();
    HUD.gb = { mode: 'boot', menuIdx: 0, floor: 1, t: 0, msg: '', msgT: 0 };
    RT.paused = false; RT.gbhOpen = false; RT.timeScale = 1; RT.targetScale = 1; RT.shake = 0;
    if (RT.container) { RT.container.innerHTML = ''; RT.container.style.filter = ''; }
    L('leave', 'game1 выгружен, сейв сохранён', ['Game1.leave()']);
  }
};
window.Game1 = Game1;
export { Game1 };
export default Game1;
