// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ · полная реализация ТЗ.
// Масштаб особняка ×1.5 (потолки 4.8, пролёты 6.0). Без Бу и пылесоса.
// Сюжет: показ особняка → 1 мин «Начало» → Воланд в дальней точке → цепь 15
// дверей (ключи цепочкой, сценарий проверяется генератором) → ключ 4 этажа →
// диалог с Воландом (boss_talk + king_dialog_*) → засасывание в картину
// (suck_loop + boss_portal) → особняк запечатан, boss_search → фазы босса по
// HP (boss_phase_3/2/1) + огненные шары (projectile_*) + броски предметов
// (throw/item_fly/voland_hit_*) → boss_defeated + key_appear → выход: 3 этапа
// (door_unlock_1 цепь рвётся → door_unlock_2 цепь исчезает → door_unlock_3
// щелчок) по длительности аудио → door_open_1 → белый свет → результаты.
// Смерть: падение камеры на пол (90°, не сквозь), grayscale 1.5с, Good night
// 4:3 по горизонтали, lose_theme с 0.8с, фейд = 0.8+max(1.5,dur-1.5) → результаты.
// Кнопки: ✋ действие, 💬 диалог (появляются плавно), 🔦 фонарь, 🧎 присед,
// 🏃 бег, ⚡ вспышка (зажать до 10с, перезарядка 20с). Пылесоса НЕТ.
// Воланд: слух (шаги/бег/двери/лут/броски; присед бесшумен), ослепление
// вспышкой 2-5с с потерей цели, память угла погони с проверкой за углом,
// проверка комнат, открывает/закрывает двери, скримеры, роняет предметы.
// Пауза: цикличные звуки ×0.3, короткие замораживаются (offset) и возобновляются.
// Графика: процедурные PBR (albedo+normal/height+ORM) 512px, aniso 8, Glow,
// DefaultRenderingPipeline (bloom/grain/vignette/chromatic), пыль, мерцание.
// ============================================================================

let B = null;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const d2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const L = (a, m, c, e, lv) => { try { if (window.WLogs) (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('game1', a, m, c, e); } catch (x) {} };

const CDN = ['https://cdn.babylonjs.com/babylon.js', 'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js', 'https://unpkg.com/babylonjs@7.54.3/babylon.js'];
function loadScript(u) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = u; s.async = true; s.onload = () => res(true); s.onerror = () => { s.remove(); rej(new Error('script ' + u)); }; document.head.appendChild(s); }); }
async function ensureBabylon() { if (window.BABYLON) return window.BABYLON; let last = null; for (const u of CDN) { try { await loadScript(u); if (window.BABYLON) return window.BABYLON; } catch (e) { last = e; } } throw new Error('Babylon.js недоступен: ' + (last && last.message)); }

// ==================== КОНСТАНТЫ ТЗ ====================
const S = 1.5;                 // масштаб особняка
const H = 3.2 * S;             // высота потолка 4.8
const FLOORH = 4.0 * S;        // пролёт этажа 6.0
const EYE = 1.8, EYE_CROUCH = 1.05;
const C = {
  WALK: 4.6, RUN: 6.9, CROUCH: 2.2,
  PULSE: { normal: 65, light: 120, heavy: 150 }, FEAR_LIGHT_CAP: 80, FEAR_HEAVY_CAP: 50,
  REGEN_DELAY: 10, INVULN: 1.5,
  ATT: { wall: .15, door: .25, floor: .05 }, LPF: { wall: 2400, door: 1600, floor: 4600 },
  SHOWCASE: [0, 2.2, 4.5, 6.5, 8.7, 11.0],
  ROOM_NAME: { appear: .75, hold: 1.5, fade: 1.5 },
  START_TIMER: 60,
  FLASH_MAX: 10, FLASH_CD: 20,
  BLIND: [2, 5],
  DOORS_GOAL: 15,
  DEATH: { fall: .7, music: .8, gray: 1.5, fadeDur: 1.5 },
  WIN: { fadeStart: 2.0, fadeDur: 2.0 },
  LOOT: { none: .20, coinLo: .25, coinHi: .15, heartSm: .25, heartBig: .15 },
  BOSS_HP: 100, THROW_DMG: 12, FIRE_DMG: 18
};
const DIALOGUE = [
  'Ты открыл все пятнадцать дверей... Впечатляет, смертный.',
  'Но этот особняк — не дом. Это картина, и я в ней художник.',
  'Загляни в полотно. Оно уже смотрит на тебя.',
  'Добро пожаловать внутрь. Теперь мы поменяемся местами.'
];

// ==================== ЗВУКИ ====================
const SND = {
  mansion_show: './Звуки/Игра/Показ особняка.mp3', start_theme: './Звуки/Игра/Начало.opus',
  boss_search: './Звуки/Игра/Босс поиски.mp3', boss_portal: './Звуки/Игра/Босс портал.opus',
  boss_phase_1: './Звуки/Игра/Босс0-39.mp3', boss_phase_2: './Звуки/Игра/Босс40-69.mp3', boss_phase_3: './Звуки/Игра/Босс100-70.mp3',
  boss_talk: './Звуки/Игра/Разговор с боссом.opus', boss_defeated: './Звуки/Игра эффекты/Босс побеждён.mp3',
  suck_loop: './Звуки/Игра/Всасывание.mp3', chase: './Звуки/Воланд/Погоня.opus',
  voland_hit_1: './Звуки/Воланд/Воланд урон1.wav', voland_hit_2: './Звуки/Воланд/Воланд урон2.wav',
  lose_theme: './Звуки/Игра/Проигрыш.mp3', lose_results: './Звуки/Игра/Проигрыш результаты.opus',
  win_theme: './Звуки/Игра/Победа.opus', win_results: './Звуки/Игра/Победа результаты.opus',
  noise: './Звуки/Игра эффекты/Шум.mp3',
  wind_1: './Звуки/Игра эффекты/Ветер1.wav', wind_2: './Звуки/Игра эффекты/Ветер2.wav', wind_3: './Звуки/Игра эффекты/Ветер3.wav', wind_4: './Звуки/Игра эффекты/Ветер4.wav',
  wind_hall_1: './Звуки/Игра эффекты/Ветер холл1.wav', wind_hall_2: './Звуки/Игра эффекты/Ветер холл2.wav', wind_hall_3: './Звуки/Игра эффекты/Ветер холл3.wav', wind_hall_4: './Звуки/Игра эффекты/Ветер холл4.wav',
  storm_1: './Звуки/Игра эффекты/Гроза1.mp3', storm_2: './Звуки/Игра эффекты/Гроза2.mp3', storm_3: './Звуки/Игра эффекты/Гроза3.mp3', storm_4: './Звуки/Игра эффекты/Гроза4.mp3', storm_5: './Звуки/Игра эффекты/Гроза5.mp3', storm_6: './Звуки/Игра эффекты/Гроза6.mp3', storm_7: './Звуки/Игра эффекты/Гроза7.mp3', storm_8: './Звуки/Игра эффекты/Гроза8.mp3', storm_9: './Звуки/Игра эффекты/Гроза9.mp3',
  break_1: './Звуки/Игра эффекты/Что-то разбилось1.wav', crash: './Звуки/Игра эффекты/Что-то рухнуло.wav', fall: './Звуки/Игра эффекты/Что-то упало.wav',
  step_wood_1: './Звуки/Игра эффекты/Шаг дерево1.wav', step_wood_2: './Звуки/Игра эффекты/Шаг дерево2.wav',
  step_carpet_1: './Звуки/Игра эффекты/Шаг ковер1.wav', step_carpet_2: './Звуки/Игра эффекты/Шаг ковер2.wav',
  step_floor_1: './Звуки/Игра эффекты/Шаг пол1.wav', step_floor_2: './Звуки/Игра эффекты/Шаг пол2.wav', step_floor_3: './Звуки/Игра эффекты/Шаг пол3.wav',
  door_open_1: './Звуки/Игра эффекты/Дверь открылась1.wav', door_close_1: './Звуки/Игра эффекты/Дверь закрылась1.wav', door_close_2: './Звуки/Игра эффекты/Дверь закрылась2.wav',
  door_locked_1: './Звуки/Игра эффекты/Дверь заперта1.wav', door_locked_2: './Звуки/Игра эффекты/Дверь заперта2.wav', door_locked_3: './Звуки/Игра эффекты/Дверь заперта3.wav', door_locked_4: './Звуки/Игра эффекты/Дверь заперта4.wav',
  door_unlock_1: './Звуки/Игра эффекты/Разблокировка двери1.wav', door_unlock_2: './Звуки/Игра эффекты/Разблокировка двери2.wav', door_unlock_3: './Звуки/Игра эффекты/Разблокировка двери3.wav',
  lock_open: './Звуки/Игра эффекты/Открытие замка.wav', puzzle_solved: './Звуки/Игра эффекты/Секрет разгадан.mp3',
  key_take_1: './Звуки/Игра эффекты/Подобрали ключ.wav', key_take_2: './Звуки/Игра эффекты/Подобрали ключ2.mp3',
  key_exit_take_1: './Звуки/Игра эффекты/Подобрали ключ от выхода1.wav', key_exit_take_2: './Звуки/Игра эффекты/Подобрали ключ от выхода2.mp3',
  key_appear: './Звуки/Игра эффекты/Появление ключа от выхода.wav', key_show: './Звуки/Игра эффекты/Достает ключ от выхода.wav', keys_take: './Звуки/Игра эффекты/Достаёт ключи.wav',
  key_drop_1: './Звуки/Игра эффекты/Ключ выпадает1.wav', key_drop_2: './Звуки/Игра эффекты/Ключ выпадает2.wav',
  coin: './Звуки/Игра эффекты/Монета.wav', money: './Звуки/Эффекты/Деньги.wav',
  heart_1: './Звуки/Игра эффекты/Сердце1.wav', heart_2: './Звуки/Игра эффекты/Сердце2.wav', heart_jump: './Звуки/Игра эффекты/Сердце подпрыгивает.wav', heal: './Звуки/Игра эффекты/Восстановление здоровья.wav',
  damage: './Звуки/Игра эффекты/Урон.wav', flashlight_on: './Звуки/Игра эффекты/Фонарик вкл.wav', flashlight_off: './Звуки/Игра эффекты/Фонарик выкл.wav',
  throw: './Звуки/Игра эффекты/Кидает.wav', item_fly: './Звуки/Игра эффекты/Предмет летит.wav',
  projectile_fly_1: './Звуки/Игра эффекты/Снаряд летит1.wav', projectile_fly_2: './Звуки/Игра эффекты/Снаряд летит2.wav', projectile_fly_3: './Звуки/Игра эффекты/Снаряд летит3.wav',
  projectile_explode_1: './Звуки/Игра эффекты/Снаряд взорвался1.wav', projectile_explode_2: './Звуки/Игра эффекты/Снаряд взорвался2.wav', projectile_explode_3: './Звуки/Игра эффекты/Снаряд взорвался3.wav', projectile_explode_4: './Звуки/Игра эффекты/Снаряд взорвался4.wav',
  king_dialog_1: './Звуки/Король БУ/Король БУ диалог1.wav', king_dialog_2: './Звуки/Король БУ/Король БУ диалог2.wav', king_dialog_3: './Звуки/Король БУ/Король Бу диалог3.wav',
  scary_1: './Звуки/Страшные звуки/1.mp3', scary_2: './Звуки/Страшные звуки/2.mp3', scary_3: './Звуки/Страшные звуки/3.mp3', scary_4: './Звуки/Страшные звуки/4.mp3', scary_5: './Звуки/Страшные звуки/5.mp3', scary_6: './Звуки/Страшные звуки/6.mp3', scary_7: './Звуки/Страшные звуки/7.mp3', scary_8: './Звуки/Страшные звуки/8.mp3', scary_9: './Звуки/Страшные звуки/9.mp3', scary_10: './Звуки/Страшные звуки/10.mp3', scary_11: './Звуки/Страшные звуки/11.mp3',
  gramophone: './Звуки/Игра/Грамафон.opus', radio_1: './Звуки/Радио/Радио1.opus', radio_2: './Звуки/Радио/Радио2.opus', radio_3: './Звуки/Радио/Радио3.opus', radio_4: './Звуки/Радио/Радио4.opus', radio_5: './Звуки/Радио/Радио5.opus',
  gameboy_message: './Звуки/GameBoy Horror/Сообщение.opus', message: './Звуки/Эффекты/Сообщение.wav', star: './Звуки/Игра/Звезда.opus'
};

// ==================== AUDIO3: шины, окклюзия, циклы, заморозка коротких ======
const Audio3 = {
  ctx: null, master: null, musicBus: null, sfxBus: null, muted: false,
  buffers: {}, loops: {}, shorts: new Set(), paused: false,
  init() { if (this.ctx) return this.ctx; const sh = window.SoundsEngine; try { sh?.init?.(); } catch (e) {} this.ctx = sh?.ctx || null; if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return null; } } this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = .6; this.musicBus.connect(this.master); this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master); if (sh?.loadedBuffers) this.buffers = sh.loadedBuffers; return this.ctx; },
  resume() { try { if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {}); } catch (e) {} },
  dur(id) { const b = this.buffers[id]; return b ? b.duration : 0; },
  buf(id) { return this.buffers[id] || this._dec.get(id) || null; },
  _dec: new Map(), _fail: new Set(),
  async load(id) { if (this.buf(id) || this._fail.has(id)) return this.buf(id); const url = SND[id]; const c = this.ctx; if (!url || !c) { this._fail.add(id); return null; } try { const r = await fetch(url, { cache: 'force-cache' }); if (!r.ok) { this._fail.add(id); return null; } const d = await c.decodeAudioData(await (await r.blob()).arrayBuffer()); this._dec.set(id, d); return d; } catch (e) { this._fail.add(id); return null; } },
  occl(pos) { const p = Game1.camPos; if (!p || !pos) return { v: 1, lp: 20000 }; let v = 1, lp = 20000; if (pos.f !== p.f) { v *= C.ATT.floor; lp = Math.min(lp, C.LPF.floor); } const n = Game1.wallsBetween ? Game1.wallsBetween(pos, p) : { w: 0, d: 0 }; for (let i = 0; i < n.w; i++) { v *= C.ATT.wall; lp = Math.min(lp, C.LPF.wall); } for (let i = 0; i < n.d; i++) { v *= C.ATT.door; lp = Math.min(lp, C.LPF.door); } return { v, lp }; },
  play(id, o = {}) {
    const c = this.ctx; if (!c) return null; const b = this.buf(id);
    if (!b) { this.load(id).then(d => { if (d && o.retry !== false) this.play(id, Object.assign({}, o, { retry: false })); }); return null; }
    let vol = o.vol ?? 1, lp = 20000;
    if (o.pos) { const dd = d2(o.pos.x, o.pos.z, Game1.camPos.x, Game1.camPos.z); vol *= clamp(1 - dd / 26, .06, 1); const oc = this.occl(o.pos); vol *= oc.v; lp = oc.lp; }
    const t = c.currentTime, src = c.createBufferSource(); src.buffer = b; if (o.rate) src.playbackRate.value = o.rate;
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.fadeIn ?? .03));
    src.connect(g); let out = g;
    if (lp < 20000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); out = f; }
    out.connect(o.bus === 'music' ? this.musicBus : this.sfxBus);
    const off = o.offset || 0; src.start(t, off);
    const h = { src, g, id, start: t, offset: off, vol, bus: o.bus, loop: !!o.loop, onEnd: o.onEnd };
    if (o.loop) this.loops[id + (o.tag || '')] = h; else this.shorts.add(h);
    src.onended = () => { this.shorts.delete(h); if (!o.loop && h.onEnd) { try { h.onEnd(); } catch (e) {} } };
    return h;
  },
  stop(h, f = .3) { if (!h) return; const c = this.ctx; try { const t = c.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(Math.max(.0001, h.g.gain.value), t); h.g.gain.linearRampToValueAtTime(.0001, t + f); h.src.stop(t + f + .02); } catch (e) {} Object.keys(this.loops).forEach(k => { if (this.loops[k] === h) delete this.loops[k]; }); this.shorts.delete(h); },
  stopLoop(id) { const h = this.loops[id]; if (h) this.stop(h, .4); },
  loop(id, pos, vol, tag) { const key = id + (tag || ''); if (this.loops[key]) return; this.play(id, { loop: true, pos, vol, tag }); },
  music(id, vol) { if (this._mus?.id === id) return; this.stopMusic(.5); const h = this.play(id, { loop: true, vol, bus: 'music' }); this._mus = { h, id }; },
  stopMusic(f = .5) { if (this._mus) { this.stop(this._mus.h, f); this._mus = null; } },
  step(kind, pos, vol) { const ids = { wood: ['step_wood_1', 'step_wood_2'], carpet: ['step_carpet_1', 'step_carpet_2'], floor: ['step_floor_1', 'step_floor_2', 'step_floor_3'], stone: ['step_floor_1', 'step_floor_3'] }[kind] || ['step_wood_1', 'step_wood_2']; this._si = (this._si || 0) + 1; if (!this.play(ids[this._si % ids.length], { pos, vol })) { const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = kind === 'carpet' ? 140 : 220; g.gain.setValueAtTime(vol * .5, t); g.gain.exponentialRampToValueAtTime(.001, t + .08); o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + .09); } },
  heart(strong) { if (this.play(strong ? 'heart_2' : 'heart_1', { vol: strong ? .5 : .3 })) return; const c = this.ctx; if (!c) return; const t = c.currentTime; [0, .17].forEach((d, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(62, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + .13); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime((i ? .16 : .26) * (strong ? 1.4 : 1), t + d + .01); g.gain.exponentialRampToValueAtTime(.001, t + d + .16); o.connect(g); g.connect(this.sfxBus); o.start(t + d); o.stop(t + d + .2); }); },
  click(hi) { const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.setValueAtTime(hi ? 900 : 520, t); o.frequency.exponentialRampToValueAtTime(hi ? 1500 : 300, t + .05); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.14, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .1); o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + .12); },
  flashCharge() { const c = this.ctx; if (!c || this._fc) return; const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, c.currentTime); o.frequency.linearRampToValueAtTime(980, c.currentTime + C.FLASH_MAX); g.gain.setValueAtTime(.0001, c.currentTime); g.gain.linearRampToValueAtTime(.1, c.currentTime + .5); o.connect(g); g.connect(this.sfxBus); o.start(); this._fc = { o, g }; },
  flashChargeStop() { if (this._fc) { const c = this.ctx; try { this._fc.g.gain.setTargetAtTime(.0001, c.currentTime, .05); this._fc.o.stop(c.currentTime + .25); } catch (e) {} this._fc = null; } },
  flashBurst(p) { const c = this.ctx; if (!c) return; const t = c.currentTime, s = c.createBufferSource(), n = Math.floor(c.sampleRate * .5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 700; const g = c.createGain(); g.gain.setValueAtTime(.2 + p * .55, t); g.gain.exponentialRampToValueAtTime(.001, t + .5); s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start(t); this.play('flashlight_on', { vol: .8 }); },
  // пауза: цикличные ×0.3, короткие замораживаются с запоминанием offset
  setPaused(on) {
    const c = this.ctx; if (!c) return; this.paused = on;
    if (on) {
      for (const k of Object.keys(this.loops)) { const h = this.loops[k]; try { h.g.gain.setTargetAtTime(h.vol * .3, c.currentTime, .2); } catch (e) {} }
      if (this._mus) { try { this._mus.h.g.gain.setTargetAtTime(this._mus.h.vol * .3, c.currentTime, .2); } catch (e) {} }
      for (const h of [...this.shorts]) { try { h.offset = h.offset + (c.currentTime - h.start); h.src.onended = null; h.src.stop(); } catch (e) {} this.shorts.delete(h); (this._frozen = this._frozen || []).push(h); }
    } else {
      for (const k of Object.keys(this.loops)) { const h = this.loops[k]; try { h.g.gain.setTargetAtTime(h.vol, c.currentTime, .2); } catch (e) {} }
      if (this._mus) { try { this._mus.h.g.gain.setTargetAtTime(this._mus.h.vol, c.currentTime, .2); } catch (e) {} }
      for (const h of (this._frozen || [])) { const src = c.createBufferSource(); src.buffer = this.buf(h.id); const g = c.createGain(); g.gain.value = h.vol; src.connect(g); g.connect(h.bus === 'music' ? this.musicBus : this.sfxBus); const nh = { src, g, id: h.id, start: c.currentTime, offset: h.offset, vol: h.vol, bus: h.bus, loop: false }; this.shorts.add(nh); src.onended = () => this.shorts.delete(nh); src.start(c.currentTime, h.offset % (this.buf(h.id)?.duration || 1)); }
      this._frozen = [];
    }
  },
  stopAll() { this.flashChargeStop(); this.stopMusic(.2); Object.keys(this.loops).forEach(k => this.stop(this.loops[k], .2)); for (const h of [...this.shorts]) this.stop(h, .1); this._frozen = []; }
};
const Mu = { play: (id, vol) => Audio3.music(id, vol), stop: f => Audio3.stopMusic(f) };

// ==================== ЗДОРОВЬЕ / ПУЛЬС / СТРАХ / СТАМИНА ====================
class Health {
  constructor() { this.hp = 100; this.cap = 100; this.pulse = C.PULSE.normal; this.target = C.PULSE.normal; this.fear = 0; this.fearT = 0; this.regenAcc = 0; this.beat = 0; this.invuln = 0; this.speedMul = 1; this.speedT = 0; this.stamina = 100; this.running = false; this.heartGain = 0; }
  update(dt) {
    this.pulse = lerp(this.pulse, this.target, dt * 1.6);
    if (this.fear > 0) { this.fearT -= dt; this.speedT += dt; this.speedMul = Math.max(.8, 1.25 - .03 * this.speedT); if (this.fearT <= 0) { this.fear = 0; this.target = C.PULSE.normal; this.cap = 100; this.regenAcc = -C.REGEN_DELAY; } }
    else { this.speedMul = lerp(this.speedMul, 1, dt * 2.5); this.regenAcc += dt; if (this.pulse < 80 && this.regenAcc >= 2 && this.hp < this.cap) { this.regenAcc = 0; this.hp = Math.min(this.cap, this.hp + 1); Audio3.play('heal', { vol: .25 }); } }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running) { this.stamina = Math.max(0, this.stamina - 22 * dt); if (this.stamina <= 0) this.running = false; } else this.stamina = Math.min(100, this.stamina + 16 * dt);
    this.heartGain = lerp(this.heartGain, clamp((this.pulse - 80) / 60, 0, 1), dt * 1.4);
    this.beat += dt * this.pulse / 60;
    if (this.beat >= 1) { this.beat -= 1; if (this.heartGain > .05) Audio3.heart(this.pulse > 100); }
  }
  damage(a) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - a); this.invuln = C.INVULN; return true; }
  scare(l) { this.fear = l; this.fearT = 10; this.target = l === 2 ? C.PULSE.heavy : C.PULSE.light; this.cap = l === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP; this.hp = Math.min(this.hp, this.cap); this.speedMul = 1.25; this.speedT = 0; Audio3.play('heart_jump', { vol: .9 }); }
  speed(crouch) { return this.speedMul * (crouch ? .48 : 1) * (this.running && !crouch && this.stamina > 0 ? 1.5 : 1); }
}

// ==================== КАРТА (базовые координаты, ×S при сборке) ==============
const ROOMS = {
  1: [
    { id: 'zal', name: 'ЗАЛ', x: 0, z: 0, w: 5, d: 24, type: 'hall', win: ['w'], furn: ['counter', 'table', 'chair', 'chair', 'lamp', 'rug', 'painting', 'plant'] },
    { id: 'street', name: 'Улица', x: 0, z: -9, w: 5, d: 9, type: 'stone', win: ['n', 'w', 'e'], furn: ['plant', 'plant', 'lamp'], always: true, exit: true },
    { id: 'r107', name: 'Номер 107', x: 5, z: 0, w: 8, d: 8, type: 'room', win: ['n'], furn: ['bed', 'wardrobe', 'table', 'chair', 'lamp', 'chest', 'painting', 'rug', 'vase'] },
    { id: 'r108', name: 'Номер 108', x: 17, z: 0, w: 8, d: 8, type: 'room', win: ['n'], furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'painting', 'box'] },
    { id: 'r105', name: 'Люкс 105', x: 5, z: 8, w: 8, d: 8, type: 'lux', win: ['s'], furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'gramophone', 'chest', 'rug', 'mirror', 'vase'] },
    { id: 't2', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: 'toilet', furn: ['sink', 'toilet', 'mirror'], always: true },
    { id: 'r106', name: 'Люкс 106', x: 17, z: 8, w: 8, d: 8, type: 'lux', win: ['s'], furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug', 'box'] },
    { id: 'r101', name: 'Номер 101', x: 5, z: 16, w: 8, d: 8, type: 'room', win: ['s'], furn: ['bed', 'wardrobe', 'chair', 'lamp', 'chest', 'plant', 'vase'] },
    { id: 'r102', name: 'Номер 102', x: 17, z: 16, w: 8, d: 8, type: 'room', win: ['s'], furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'box'] },
    { id: 't1', name: 'Туалет', x: 25, z: 0, w: 5, d: 7, type: 'toilet', win: ['e'], furn: ['sink', 'toilet', 'mirror'], always: true },
    { id: 'r104', name: 'Люкс 104', x: 25, z: 7, w: 5, d: 9, type: 'lux', win: ['e'], furn: ['bed2', 'wardrobe', 'drawer', 'lamp', 'radio', 'chest', 'vase'] },
    { id: 'r103', name: 'Номер 103', x: 25, z: 16, w: 5, d: 8, type: 'room', win: ['e'], furn: ['bed', 'wardrobe', 'lamp', 'chest', 'box'] },
    { id: 'st1', name: 'Лестница 1', x: 13, z: 0, w: 4, d: 8, type: 'stairs', furn: ['lamp', 'plant'], always: true, up: 'st2' }
  ],
  2: [
    { id: 't3', name: 'Туалет', x: 0, z: 0, w: 5, d: 7, type: 'toilet', win: ['w'], furn: ['sink', 'toilet', 'mirror'], always: true },
    { id: 'r203', name: 'Номер 203', x: 0, z: 7, w: 5, d: 9, type: 'room', win: ['w'], furn: ['bed', 'wardrobe', 'lamp', 'chest', 'vase'] },
    { id: 'r202', name: 'Люкс 202', x: 5, z: 0, w: 8, d: 8, type: 'lux', win: ['n'], furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'gramophone', 'rug', 'mirror'] },
    { id: 'st2', name: 'Лестница 2', x: 13, z: 0, w: 4, d: 8, type: 'stairs', furn: ['lamp', 'plant'], always: true, up: 'st3', down: 'st1' },
    { id: 'r201', name: 'Люкс 201', x: 17, z: 0, w: 8, d: 8, type: 'lux', win: ['n'], furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug', 'box'] },
    { id: 't4', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: 'toilet', furn: ['sink', 'toilet', 'mirror'], always: true },
    { id: 'r206', name: 'Номер 206', x: 17, z: 8, w: 8, d: 8, type: 'room', win: ['s'], furn: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'vase'] },
    { id: 'r209', name: 'Номер 209', x: 25, z: 0, w: 5, d: 8, type: 'room', win: ['e'], furn: ['bed', 'wardrobe', 'lamp', 'chest'] },
    { id: 'r204', name: 'Номер 204', x: 5, z: 16, w: 8, d: 8, type: 'room', win: ['s'], furn: ['bed', 'wardrobe', 'chair', 'lamp', 'plant', 'box'] },
    { id: 'r205', name: 'Люкс 205', x: 13, z: 16, w: 4, d: 8, type: 'lux', furn: ['bed2', 'wardrobe', 'lamp', 'drawer'] },
    { id: 'r207', name: 'Номер 207', x: 17, z: 16, w: 8, d: 8, type: 'room', win: ['s'], furn: ['bed', 'wardrobe', 'table', 'lamp', 'chest', 'vase'] },
    { id: 'r208', name: 'Люкс 208', x: 25, z: 16, w: 5, d: 8, type: 'lux', win: ['e'], furn: ['bed2', 'wardrobe', 'lamp', 'radio', 'box'] }
  ],
  3: [
    { id: 'r303', name: 'Номер 303', x: 0, z: 0, w: 5, d: 9, type: 'room', win: ['w'], furn: ['bed', 'wardrobe', 'lamp', 'chest', 'vase'] },
    { id: 'r304', name: 'Номер 304', x: 0, z: 9, w: 5, d: 7, type: 'room', win: ['w'], furn: ['bed', 'wardrobe', 'lamp', 'box'] },
    { id: 'r301', name: 'Люкс 301', x: 5, z: 0, w: 8, d: 8, type: 'lux', win: ['n'], furn: ['bed2', 'wardrobe', 'drawer', 'table', 'chair', 'lamp', 'gramophone', 'chest', 'rug', 'mirror'] },
    { id: 'st3', name: 'Лестница 3', x: 13, z: 0, w: 4, d: 8, type: 'stairs', furn: ['lamp', 'plant'], always: true, down: 'st2', up: 'attic' },
    { id: 't5', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: 'toilet', furn: ['sink', 'toilet', 'mirror'], always: true },
    { id: 'attic', name: 'Чердак', x: 13, z: -4, w: 4, d: 4, type: 'attic', furn: ['chest', 'chest', 'lamp', 'box'], always: true },
    { id: 'r302', name: 'Люкс 302', x: 17, z: 0, w: 8, d: 8, type: 'lux', win: ['n'], furn: ['bed2', 'wardrobe', 'drawer', 'table', 'lamp', 'radio', 'chest', 'rug'] },
    { id: 'r305', name: 'Номер 305', x: 25, z: 0, w: 5, d: 9, type: 'room', win: ['e'], furn: ['bed', 'wardrobe', 'lamp', 'vase'] },
    { id: 'r306', name: 'Номер 306', x: 25, z: 9, w: 5, d: 7, type: 'room', win: ['e'], furn: ['bed', 'wardrobe', 'lamp', 'chest'] },
    { id: 'rest', name: 'Ресторан / Зал', x: 5, z: 16, w: 20, d: 8, type: 'hall', win: ['s'], furn: ['table', 'table', 'table', 'table', 'chair', 'chair', 'chair', 'chair', 'chair', 'counter', 'gramophone', 'lamp', 'lamp', 'rug', 'painting'], always: true },
    { id: 'balc', name: 'Общий балкон', x: 9, z: -7, w: 12, d: 6, type: 'balcony', win: ['n', 'e', 'w'], furn: ['chair', 'chair', 'lamp', 'plant'], always: true }
  ],
  4: [
    { id: 'boss', name: 'Зал картины', x: -6, z: -22, w: 20, d: 16, type: 'carpet', win: [], furn: ['painting', 'lamp', 'lamp', 'rug', 'chair', 'table'] }
  ]
};
// соединения: kind main(цепь 15) | extra | always | floor4 | exit
const LINKS = [
  { a: 'zal', b: 'r107', kind: 'main' }, { a: 'r107', b: 'r108', kind: 'main' }, { a: 'r108', b: 'r106', kind: 'main' },
  { a: 'r106', b: 'r102', kind: 'main' }, { a: 'r102', b: 'r101', kind: 'main' }, { a: 'r101', b: 'zal', kind: 'main' },
  { a: 'st2', b: 'r201', kind: 'main' }, { a: 'r201', b: 'r206', kind: 'main' }, { a: 'r206', b: 'r207', kind: 'main' },
  { a: 'r207', b: 'r205', kind: 'main' }, { a: 'r205', b: 'r204', kind: 'main' }, { a: 'r204', b: 'r203', kind: 'main' },
  { a: 'st3', b: 'r301', kind: 'main' }, { a: 'r301', b: 'r303', kind: 'main' }, { a: 'r303', b: 'r304', kind: 'main' },
  { a: 'zal', b: 'r105', kind: 'openroom' }, { a: 'zal', b: 'r101', kind: 'openroom' },
  { a: 'r102', b: 'r103', kind: 'extra' }, { a: 'r103', b: 'r104', kind: 'extra' }, { a: 'r104', b: 'r108', kind: 'extra' },
  { a: 'r201', b: 'r209', kind: 'extra' }, { a: 'r209', b: 'r208', kind: 'extra' }, { a: 'r208', b: 'r207', kind: 'extra' },
  { a: 'r302', b: 'r305', kind: 'extra' }, { a: 'r305', b: 'r306', kind: 'extra' },
  { a: 'zal', b: 't2', kind: 'always' }, { a: 'r105', b: 't2', kind: 'always' }, { a: 'r106', b: 't2', kind: 'always' },
  { a: 'r104', b: 't1', kind: 'always' }, { a: 'r202', b: 't3', kind: 'always' }, { a: 'r203', b: 't3', kind: 'always' },
  { a: 'r201', b: 't4', kind: 'always' }, { a: 'r205', b: 't4', kind: 'always' }, { a: 'r206', b: 't4', kind: 'always' },
  { a: 'r301', b: 't5', kind: 'always' }, { a: 'rest', b: 't5', kind: 'always' },
  { a: 'zal', b: 'st1', kind: 'always' }, { a: 'r107', b: 'st1', kind: 'always' }, { a: 'r108', b: 'st1', kind: 'always' },
  { a: 'r202', b: 'st2', kind: 'always' }, { a: 'r302', b: 'st3', kind: 'always' }, { a: 'rest', b: 'st3', kind: 'always' },
  { a: 'r304', b: 'rest', kind: 'always' }, { a: 'r301', b: 'rest', kind: 'always' }, { a: 'r302', b: 'rest', kind: 'always' }, { a: 'r306', b: 'rest', kind: 'always' },
  { a: 'rest', b: 'balc', kind: 'always' }, { a: 'st3', b: 'attic', kind: 'always' },
  { a: 'attic', b: 'boss', kind: 'floor4' }, { a: 'street', b: 'zal', kind: 'always' }, { a: 'street', b: 'OUT', kind: 'exit' }
];

// ==================== ГЕНЕРАТОР СЦЕНАРИЯ (с проверкой солвабельности) =======
function roomById(id) { for (const f of Object.keys(ROOMS)) { const r = ROOMS[f].find(x => x.id === id); if (r) return Object.assign({ f: +f }, r); } return null; }
function lootRoll() {
  const r = Math.random(); let a = 0;
  a += C.LOOT.none; if (r < a) return { type: 'none' };
  a += C.LOOT.coinLo; if (r < a) return { type: 'coins', amount: rndI(10, 75) };
  a += C.LOOT.coinHi; if (r < a) return { type: 'coins', amount: rndI(76, 150) };
  a += C.LOOT.heartSm; if (r < a) return { type: 'heart', amount: pick([10, 20]) };
  return { type: 'heart', amount: 50 };
}
function genScenario() {
  const chain = LINKS.filter(l => l.kind === 'main');           // 15
  const openCandidates = LINKS.filter(l => l.kind === 'openroom'); // 2 (выберем 1)
  const extras = LINKS.filter(l => l.kind === 'extra');          // 8
  const openPick = pick(openCandidates);
  const openRoom = openPick.b;
  const doors = {};
  chain.forEach((l, i) => { doors[l.a + '|' + l.b] = { kind: 'main', idx: i + 1, locked: true, open: false, openable: true, key: 'k' + (i + 1) }; });
  doors[openPick.a + '|' + openPick.b] = { kind: 'openroom', locked: false, open: true, openable: true, key: null };
  const otherOpen = openCandidates.find(l => l !== openPick);
  extras.push(otherOpen); // 9 доп дверей: 1-4 открыты
  const openCount = rndI(1, 4);
  const openSet = new Set(); while (openSet.size < openCount) openSet.add(rndI(0, extras.length - 1));
  extras.forEach((l, i) => { const id = l.a + '|' + l.b; doors[id] = { kind: 'extra', locked: !openSet.has(i), open: openSet.has(i), openable: true, key: openSet.has(i) ? null : 'x' + i }; });
  doors['attic|boss'] = { kind: 'floor4', locked: true, open: false, openable: true, key: 'k4f' };
  doors['street|OUT'] = { kind: 'exit', locked: true, open: false, openable: true, key: 'kExit' };
  // ключи цепи: k1 в openRoom, k(i+1) в комнате за дверью i
  const keyRoom = { k1: openRoom };
  chain.forEach((l, i) => { if (i < chain.length - 1) keyRoom['k' + (i + 2)] = l.b; });
  // бонус-ключи для extra: столовая/улица 30%, туалеты 10%
  const bonus = [];
  if (Math.random() < .3) bonus.push('rest');
  if (Math.random() < .3) bonus.push('street');
  ['t1', 't2', 't3', 't4', 't5'].forEach(t => { if (Math.random() < .1) bonus.push(t); });
  const lockedExtras = extras.map((l, i) => ({ id: l.a + '|' + l.b, i })).filter(e => doors[e.id].locked);
  const shuf = lockedExtras.sort(() => Math.random() - .5);
  shuf.forEach((e, n) => { if (n < bonus.length) { doors[e.id].key = 'b' + n; keyRoom['b' + n] = bonus[n]; } else { doors[e.id].openable = false; doors[e.id].key = null; } });
  // контейнеры + лут + гарантия ключа
  const containers = [];
  for (const f of Object.keys(ROOMS)) for (const r of ROOMS[f]) {
    if (r.type === 'stairs') continue;
    const n = rndI(2, 4);
    for (let i = 0; i < n; i++) containers.push({ room: r.id, floor: +f, type: pick(['wardrobe', 'drawer', 'vase', 'box', 'chest']), x: r.x + rnd(1, r.w - 1), z: r.z + rnd(1, r.d - 1), loot: lootRoll(), key: null, opened: false });
  }
  Object.entries(keyRoom).forEach(([kid, rid]) => { const cs = containers.filter(c => c.room === rid); if (cs.length) { const c = pick(cs); c.key = kid; c.loot = { type: 'key' }; } });
  // симуляция солвабельности
  const reach = new Set(['zal', openRoom]); const have = new Set(['k1']);
  for (let i = 0; i < chain.length; i++) { const d = doors[chain[i].a + '|' + chain[i].b]; if (!have.has(d.key)) return genScenario(); have.add('k' + (i + 2)); reach.add(chain[i].b); }
  return { doors, keyRoom, containers, openRoom, chain, reach };
}

// ==================== ТЕКСТУРЫ (гипер: 512, aniso 8) ====================
function hash2(x, y, s) { let n = (x * 374761393 + y * 668265263 + s * 362437) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, per, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const w = (a, b) => ((a % b) + b) % b, sm = t => t * t * (3 - 2 * t); const x0 = w(xi, per), x1 = w(xi + 1, per), y0 = w(yi, per), y1 = w(yi + 1, per); return lerp(lerp(hash2(x0, y0, s), hash2(x1, y0, s), sm(xf)), lerp(hash2(x0, y1, s), hash2(x1, y1, s), sm(xf)), sm(yf)); }
function fbm(u, v, base, oct, seed) { let a = .5, f = base, sum = 0, n = 0; for (let i = 0; i < oct; i++) { sum += a * vnoise(u * f, v * f, Math.max(2, Math.round(f)), seed + i * 97); n += a; a *= .5; f *= 2; } return sum / n; }
const TEX = {
  plaster: { rep: 3, rough: .86, metal: 0, h: (u, v, o) => .45 + fbm(u, v, 9, o, 11) * .34 + fbm(u, v, 40, 2, 71) * .18, c: h => [lerp(58, 104, h), lerp(52, 96, h), lerp(48, 88, h)] },
  wallpaper: { rep: 2.4, rough: .78, metal: 0, h: (u, v, o) => { const st = Math.pow(Math.abs(Math.sin(u * Math.PI * 12)), 6) * .3; const dm = Math.pow(Math.max(0, Math.sin(u * Math.PI * 6) * Math.sin(v * Math.PI * 6)), 3) * .34; return .38 + st + dm + fbm(u, v, 26, o, 23) * .16; }, c: (h, u, v) => { const g = Math.pow(Math.max(0, Math.sin(u * Math.PI * 6) * Math.sin(v * Math.PI * 6)), 3); return [lerp(46, 92, h) + g * 46, lerp(20, 44, h) + g * 30, lerp(28, 52, h) + g * 12]; } },
  wood: { rep: 4, rough: .58, metal: 0, h: (u, v, o) => { const pl = Math.abs(((v * 6) % 1) - .5) < .46 ? 1 : 0; const gr = Math.abs(Math.sin(u * 34 + fbm(u, v, 7, 3, 37) * 7)) * .3; return .34 + pl * .22 + gr + fbm(u, v, 44, 2, 91) * .12; }, c: (h, u, v) => { const pl = Math.abs(((v * 6) % 1) - .5) < .46 ? 1 : .55; return [lerp(40, 116, h) * pl, lerp(24, 74, h) * pl, lerp(14, 42, h) * pl]; } },
  carpet: { rep: 3.2, rough: .95, metal: 0, h: (u, v, o) => { const wv = (Math.sin(u * Math.PI * 120) * Math.sin(v * Math.PI * 120)) * .5 + .5; const pt = Math.pow(Math.max(0, Math.sin(u * Math.PI * 4) * Math.sin(v * Math.PI * 4)), 2); return .3 + wv * .2 + pt * .3 + fbm(u, v, 30, o, 53) * .16; }, c: (h, u, v) => { const pt = Math.pow(Math.max(0, Math.sin(u * Math.PI * 4) * Math.sin(v * Math.PI * 4)), 2); return [lerp(52, 122, h) + pt * 40, lerp(12, 30, h) + pt * 12, lerp(18, 36, h) + pt * 8]; } },
  stone: { rep: 3, rough: .8, metal: 0, h: (u, v, o) => { const bx = Math.abs(((u * 4) % 1) - .5) < .44 ? 1 : 0, by = Math.abs(((v * 8) % 1) - .5) < .44 ? 1 : 0; return .3 + bx * by * .3 + fbm(u, v, 22, o, 67) * .26; }, c: h => [lerp(44, 108, h), lerp(44, 104, h), lerp(46, 106, h)] },
  ceiling: { rep: 2.6, rough: .9, metal: 0, h: (u, v, o) => .5 + fbm(u, v, 12, o, 83) * .3 + Math.pow(Math.abs(Math.sin(u * Math.PI * 8)), 8) * .16, c: h => [lerp(30, 62, h), lerp(26, 56, h), lerp(28, 58, h)] },
  doorwood: { rep: 1.6, rough: .5, metal: .05, h: (u, v, o) => { const pn = (Math.abs(u - .5) < .3 && Math.abs(v - .3) < .2) || (Math.abs(u - .5) < .3 && Math.abs(v - .72) < .18) ? .34 : 0; const gr = Math.abs(Math.sin(v * 40 + fbm(u, v, 6, 3, 97) * 6)) * .2; return .38 + pn + gr + fbm(u, v, 38, 2, 13) * .1; }, c: h => [lerp(38, 104, h), lerp(20, 58, h), lerp(12, 32, h)] },
  metal: { rep: 2, rough: .32, metal: .92, h: (u, v, o) => .46 + Math.pow(Math.abs(Math.sin(u * Math.PI * 20)), 3) * .2 + fbm(u, v, 34, o, 101) * .2, c: h => [lerp(66, 176, h), lerp(58, 152, h), lerp(40, 104, h)] }
};
async function forgeTexture(B, scene, key, size, onRow) {
  const P = TEX[key], N = size * size, Hm = new Float32Array(N);
  const alb = document.createElement('canvas'); alb.width = alb.height = size;
  const nrm = document.createElement('canvas'); nrm.width = nrm.height = size;
  const orm = document.createElement('canvas'); orm.width = orm.height = size;
  const ac = alb.getContext('2d'), nc = nrm.getContext('2d'), oc = orm.getContext('2d');
  const aD = ac.createImageData(size, size), nD = nc.createImageData(size, size), oD = oc.createImageData(size, size);
  const oct = size >= 512 ? 5 : 3, chunk = Math.max(8, size >> 4);
  for (let y0 = 0; y0 < size; y0 += chunk) { const y1 = Math.min(size, y0 + chunk); for (let y = y0; y < y1; y++) { const v = y / size; for (let x = 0; x < size; x++) { const u = x / size, i = y * size + x, o = i * 4; const h = clamp(P.h(u, v, oct), 0, 1); Hm[i] = h; const c = P.c(h, u, v); aD.data[o] = clamp(c[0], 0, 255); aD.data[o + 1] = clamp(c[1], 0, 255); aD.data[o + 2] = clamp(c[2], 0, 255); aD.data[o + 3] = 255; oD.data[o + 1] = Math.round(clamp(P.rough + (1 - h) * .14, .04, 1) * 255); oD.data[o + 2] = Math.round(clamp(P.metal, 0, 1) * 255); oD.data[o + 3] = 255; } } onRow && onRow(y1 / size * .6); await nextFrame(); }
  const W = (a, b) => ((a % b) + b) % b, sc = 6.5;
  for (let y0 = 0; y0 < size; y0 += chunk) { const y1 = Math.min(size, y0 + chunk); for (let y = y0; y < y1; y++) { const ym = W(y - 1, size) * size, yp = W(y + 1, size) * size, yc = y * size; for (let x = 0; x < size; x++) { const xm = W(x - 1, size), xp = W(x + 1, size), i = yc + x, o = i * 4; const tl = Hm[ym + xm], t = Hm[ym + x], tr = Hm[ym + xp], l = Hm[yc + xm], r = Hm[yc + xp], bl = Hm[yp + xm], b = Hm[yp + x], br = Hm[yp + xp]; let nx = ((tl + 2 * l + bl) - (tr + 2 * r + br)) * sc, ny = ((tl + 2 * t + tr) - (bl + 2 * b + br)) * sc, nz = 1; const len = Math.hypot(nx, ny, nz) || 1; nD.data[o] = Math.round((nx / len * .5 + .5) * 255); nD.data[o + 1] = Math.round((ny / len * .5 + .5) * 255); nD.data[o + 2] = Math.round((nz / len * .5 + .5) * 255); nD.data[o + 3] = Math.round(Hm[i] * 255); const cav = Math.max(0, (t + b + l + r) * .25 - Hm[i]); oD.data[o] = Math.round(clamp(1 - cav * 5.2, .16, 1) * 255); } } onRow && onRow(.6 + y1 / size * .4); await nextFrame(); }
  ac.putImageData(aD, 0, 0); nc.putImageData(nD, 0, 0); oc.putImageData(oD, 0, 0);
  const mk = (cv, gamma, name) => { const t = new B.DynamicTexture(name, { width: size, height: size }, scene, true); t.getContext().drawImage(cv, 0, 0); t.update(); t.gammaSpace = gamma; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t; };
  const a = mk(alb, true, key + '_a'), n = mk(nrm, false, key + '_n'), o = mk(orm, false, key + '_o');
  n.hasAlpha = true; [a, n, o].forEach(t => { t.uScale = t.vScale = P.rep; });
  return { a, n, o };
}
function makeMat(B, scene, name, set) { const m = new B.PBRMaterial(name, scene); m.albedoTexture = set.a; m.bumpTexture = set.n; m.metallicTexture = set.o; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true; m.useAmbientOcclusionFromMetallicTextureRed = true; m.metallic = 1; m.roughness = 1; m.environmentIntensity = .45; m.maxSimultaneousLights = 6; return m; }

// ==================== GAME1 ====================
export const Game1 = {
  state: 'off', mode: 'load', player: null, scen: null,
  doors: new Map(), containers: [], pickups: [], movables: [], projectiles: [], windows: [], walls: [],
  voland: null, mats: {}, extra: {},
  stats: { doors: 0, coins: 0, keys: 0, time: 0, boss: false },
  camPos: { x: 0, y: EYE, z: 0, f: 1 }, noiseEv: [],
  engine: null, scene: null, cam: null, canvas: null, container: null, hud: null,
  look: { yaw: Math.PI, pitch: 0 }, keys: {}, touch: { joyId: null, lookId: null, joyVec: { x: 0, y: 0 } },
  flags: { flash: false, crouch: false }, holding: null,
  flashCharge: 0, flashCd: 0, bursting: false,
  _introT: 0, _deathT: 0, _winT: 0, _startT: 60, _lightT: 45, _scaryT: 35, _room: '', _last: 0, _bound: false, _listeners: [],

  async start(payload = {}) {
    if (this._started) return; this._started = true;
    this.payload = Object.assign({ difficulty: 'normal', quality: 'high', shake: .6, hints: true }, payload);
    this.container = $('game-container'); if (!this.container) { this._started = false; return; }
    this.container.innerHTML = '';
    this.stats = { doors: 0, coins: 0, keys: 0, time: 0, boss: false };
    try {
      B = await ensureBabylon();
      try { window.SoundsEngine?.stopAll?.(); } catch (e) {}
      Audio3.init(); Audio3.resume();
      this._initScene();
      this.scen = genScenario();
      this._buildLoader();
      this.engine.runRenderLoop(() => { if (this.scene?.activeCamera) { try { this.scene.render(); } catch (e) {} } });
      await this._generate();
      await this._enterWorld();
      L('start', 'игра запущена', ['Game1.start()']);
    } catch (e) { L('start-fail', 'ошибка запуска', ['Game1.start()'], e, 'error'); this._fatal(e); }
  },
  _fatal(e) { if (!this.container) return; this.container.innerHTML = `<div style="position:absolute;inset:0;background:#0a0508;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:monospace;padding:20px;text-align:center"><div style="font-size:20px;color:#c81f2e;margin-bottom:12px">Не удалось запустить игру</div><div style="font-size:12px;color:#aaa;max-width:560px">${(e && e.message) || e}</div><button id="g1-retry" style="margin-top:18px;padding:10px 24px;background:#800;border:2px solid #f00;color:#fff;border-radius:8px;cursor:pointer">Повторить</button></div>`; $('g1-retry').onclick = () => { this.stop(); this.start(this.payload); }; },

  _initScene() {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;background:#000';
    this.container.appendChild(this.canvas);
    this.engine = new B.Engine(this.canvas, true, { stencil: true, antialias: true }, false);
    this.engine.setHardwareScalingLevel(this.payload.quality === 'low' ? 1.5 : this.payload.quality === 'high' ? .9 : 1.15);
    this.scene = new B.Scene(this.engine);
    this.scene.clearColor = new B.Color4(.015, .012, .03, 1);
    this.scene.fogMode = B.Scene.FOGMODE_EXP2; this.scene.fogDensity = .028; this.scene.fogColor = new B.Color3(.05, .04, .09);
    this.cam = new B.FreeCamera('cam', new B.Vector3(0, EYE, 0), this.scene);
    this.cam.minZ = .05; this.cam.maxZ = 220; this.cam.fov = 1.12; this.cam.inputs.clear();
    this.scene.activeCamera = this.cam;
    this.amb = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), this.scene);
    this.amb.intensity = .5; this.amb.diffuse = new B.Color3(.55, .53, .7); this.amb.groundColor = new B.Color3(.14, .12, .2);
    this.flash = new B.SpotLight('flash', new B.Vector3(0, 0, 0), new B.Vector3(0, 0, 1), Math.PI / 3.2, 9, this.scene);
    this.flash.diffuse = new B.Color3(1, .96, .85); this.flash.intensity = 0; this.flash.range = 30;
    this._onResize = () => { try { this.engine.resize(); } catch (e) {} };
    addEventListener('resize', this._onResize);
  },

  // ---------- загрузчик-туннель 1:1 index ----------
  _buildLoader() {
    const sc = new B.Scene(this.engine); this._loadScene = sc;
    sc.clearColor = new B.Color4(.02, .015, .035, 1);
    const cam = new B.UniversalCamera('lcam', new B.Vector3(0, 0, 0), sc); cam.fov = 1.15; sc.activeCamera = cam;
    new B.HemisphericLight('lh', new B.Vector3(0, 1, 0), sc).intensity = .35;
    const wire = new B.StandardMaterial('lw', sc); wire.emissiveColor = new B.Color3(.55, .22, .95); wire.diffuseColor = new B.Color3(0, 0, 0); wire.wireframe = true; wire.disableLighting = true;
    const solid = new B.StandardMaterial('ls', sc); solid.emissiveColor = new B.Color3(.95, .28, .34); solid.diffuseColor = new B.Color3(0, 0, 0); solid.disableLighting = true; solid.alpha = .8;
    this._tunnel = [];
    for (let i = 0; i < 14; i++) { const c = B.MeshBuilder.CreateBox('lc' + i, { size: 1.5 + Math.random() * 1.1 }, sc); c.material = wire; c.position.set(rnd(-3.4, 3.4), rnd(-2.2, 2.2), 3 + i * 2.1); c.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); this._tunnel.push({ m: c, spin: rnd(.2, .8), kind: 0 }); }
    for (let i = 0; i < 9; i++) { const f = B.MeshBuilder.CreateTorus('lf' + i, { diameter: 7.4, thickness: .1, tessellation: 4 }, sc); f.material = solid; f.rotation.z = Math.PI / 4; f.position.z = 2 + i * 3.3; this._tunnel.push({ m: f, spin: rnd(-.25, .25), kind: 1 }); }
    this._lglow = new B.GlowLayer('lg', sc); this._lglow.intensity = .9;
    this._loaderTick = sc.onBeforeRenderObservable.add(() => { const dt = Math.min(this.engine.getDeltaTime() / 1000, .05); for (const t of this._tunnel) { t.m.position.z -= dt * 8.5; if (t.kind === 0) { t.m.rotation.x += dt * t.spin; t.m.rotation.y += dt * t.spin * .7; } else t.m.rotation.z += dt * t.spin; if (t.m.position.z < -2) t.m.position.z += t.kind === 0 ? 29.4 : 29.7; } });
    const ui = document.createElement('div'); ui.id = 'g1-ui'; this.container.appendChild(ui); this.ui = ui;
    ui.innerHTML = `<style>${this._css()}</style><div class="g1-load" id="g1-load"><div class="g1-load__grain"></div><div class="g1-load__box"><div class="g1-load__title">WOLAND'S MANSION</div><div class="g1-load__sub">Классический режим · распаковка особняка</div><div class="g1-load__stage" id="g1-stage">Инициализация</div><div class="g1-load__bar"><i id="g1-fill"></i></div><div class="g1-load__meta"><span id="g1-pct">0%</span><span id="g1-bytes">0.0 / 0.0 МБ</span><span id="g1-eta">—:—</span></div><div class="g1-load__hint" id="g1-hint">Присед гасит шаги — Воланд слышит только громкое.</div></div></div>`;
    this._loadEls = { stage: $('g1-stage'), fill: $('g1-fill'), pct: $('g1-pct'), bytes: $('g1-bytes'), eta: $('g1-eta'), hint: $('g1-hint'), root: $('g1-load') };
    this._hints = ['Присед гасит шаги — Воланд слышит только громкое.', 'Вспышка ⚡ ослепляет Воланда на 2-5 секунд.', 'Ключи лежат цепочкой: комната за дверью хранит следующий.', 'Монеты и сердца не исчезают — особняк помнит всё.', 'Двери открываются и закрываются сами, когда он рядом.'];
    this._hintI = 0; this._hintTimer = setInterval(() => { this._hintI = (this._hintI + 1) % this._hints.length; if (this._loadEls?.hint) this._loadEls.hint.textContent = this._hints[this._hintI]; }, 3200);
  },
  _progress(done, total, stage) { const e = this._loadEls; if (!e) return; const p = clamp(done / Math.max(1, total), 0, 1); e.fill.style.width = (p * 100).toFixed(1) + '%'; e.pct.textContent = Math.round(p * 100) + '%'; e.bytes.textContent = (done / 1048576).toFixed(1) + ' / ' + (total / 1048576).toFixed(1) + ' МБ'; if (stage) e.stage.textContent = stage; if (!this._t0) this._t0 = performance.now(); const el = (performance.now() - this._t0) / 1000; if (p > .02) { const left = Math.max(0, el / p - el); e.eta.textContent = Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0'); } },

  async _generate() {
    const texSize = this.payload.quality === 'low' ? 256 : this.payload.quality === 'high' ? 512 : 384;
    const keys = Object.keys(TEX);
    const texBytes = keys.length * texSize * texSize * 4 * 3;
    const geoBytes = 12_000_000, lightBytes = 1_600_000, aiBytes = 1_200_000, sndBytes = 3_200_000, uiBytes = 500_000;
    const total = texBytes + geoBytes + lightBytes + aiBytes + sndBytes + uiBytes;
    let done = 0; this._progress(0, total, 'Подготовка движка'); await nextFrame();
    for (let i = 0; i < keys.length; i++) { const k = keys[i]; this._progress(done, total, 'Текстуры · ' + k); const base = done; const set = await forgeTexture(B, this.scene, k, texSize, f => this._progress(base + texBytes / keys.length * f, total)); this.mats[k] = makeMat(B, this.scene, 'm_' + k, set); done = base + texBytes / keys.length; this._progress(done, total); }
    this._progress(done, total, 'Геометрия особняка ×1.5'); this._buildWorld(); done += geoBytes; this._progress(done, total); await nextFrame();
    this._progress(done, total, 'Свет, тени, атмосфера'); this._buildLights(); done += lightBytes; this._progress(done, total); await nextFrame();
    this._progress(done, total, 'Воланд'); this._spawnVoland(); done += aiBytes; this._progress(done, total); await nextFrame();
    this._progress(done, total, 'Звуковая сцена'); Audio3.init(); for (const id of Object.keys(SND)) if (!Audio3.buf(id)) await Audio3.load(id); done += sndBytes; this._progress(done, total); await nextFrame();
    this._progress(done, total, 'Интерфейс'); this._buildHUD(); done += uiBytes; this._progress(done, total, 'Готово'); await nextFrame();
  },

  // ---------- мир ----------
  _box(n, w, h, d, x, y, z, m, coll = true, parent) { const b = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, this.scene); b.position.set(x, y, z); b.material = m; b.checkCollisions = coll; b.receiveShadows = true; if (parent) b.parent = parent; return b; },
  _linkGeom(l) {
    const ra = roomById(l.a), rb = l.b === 'OUT' ? { x: ra.x, z: ra.z - 6, w: ra.w, d: 2, f: ra.f } : roomById(l.b);
    const ox0 = Math.max(ra.x, rb.x), ox1 = Math.min(ra.x + ra.w, rb.x + rb.w);
    const oz0 = Math.max(ra.z, rb.z), oz1 = Math.min(ra.z + ra.d, rb.z + rb.d);
    const horiz = (ox1 - ox0) < (oz1 - oz0); // стена вдоль x (проём по x) если перекрытие по x мало
    const x = (ox0 + ox1) / 2, z = (oz0 + oz1) / 2;
    return { x: horiz ? x : (ra.x + ra.w > rb.x + rb.w ? Math.max(ra.x, rb.x) : Math.min(ra.x + ra.w, rb.x + rb.w)), z: horiz ? (ra.z + ra.d > rb.z + rb.d ? Math.max(ra.z, rb.z) : Math.min(ra.z + ra.d, rb.z + rb.d)) : z, horiz, f: ra.f };
  },
  _buildWorld() {
    const M = this.mats, X = this.extra;
    const pbr = (n, r, g, b, e, opts = {}) => { const m = new B.PBRMaterial(n, this.scene); m.albedoColor = new B.Color3(r, g, b); m.metallic = opts.metal ?? .08; m.roughness = opts.rough ?? .7; if (e) m.emissiveColor = new B.Color3(e[0], e[1], e[2]); if (opts.alpha != null) m.alpha = opts.alpha; return m; };
    X.gold = pbr('gold', .85, .65, .25, [.3, .2, .05], { metal: 1, rough: .25 });
    X.cloth = pbr('cloth', .45, .12, .16); X.sheet = pbr('sheet', .82, .78, .7);
    X.glass = pbr('glass', .6, .75, .85, null, { alpha: .35, rough: .1, metal: .3 });
    X.dark = pbr('dark', .06, .05, .09); X.sky = pbr('sky', .08, .11, .2, [.1, .14, .3]);
    X.lamp = pbr('lamp', 1, .9, .7, [1, .62, .28]); X.mirror = pbr('mirror', .8, .88, .92, null, { metal: .95, rough: .08 });
    X.plant = pbr('plant', .18, .42, .18); X.book = pbr('book', .5, .35, .2);
    X.fire = pbr('fire', 1, .35, .05, [1, .25, .05]); X.vol = pbr('vol', .08, .06, .1, [.03, .02, .05]);
    X.volEye = pbr('veye', 0, 0, 0, [1, .08, .08]); X.chain = pbr('chain', .35, .35, .4, null, { metal: 1, rough: .4 });
    const floorMat = t => t === 'lux' ? M.carpet : (t === 'toilet' || t === 'stairs' || t === 'attic' || t === 'stone') ? M.stone : t === 'balcony' ? M.wood : M.wood;
    // комнаты ×S
    for (const f of Object.keys(ROOMS)) for (const r0 of ROOMS[f]) {
      const r = { id: r0.id, name: r0.name, type: r0.type, win: r0.win, furn: r0.furn, always: r0.always, up: r0.up, down: r0.down, f: +f, x: r0.x * S, z: r0.z * S, w: r0.w * S, d: r0.d * S };
      (this.R = this.R || {})[r.id] = r;
      const y = (f - 1) * FLOORH;
      const fl = B.MeshBuilder.CreateGround('fl' + r.id, { width: r.w, height: r.d }, this.scene); fl.position.set(r.x + r.w / 2, y + .02, r.z + r.d / 2); fl.material = floorMat(r.type); fl.checkCollisions = true;
      if (r.type !== 'balcony' && r.type !== 'stone') { const cl = B.MeshBuilder.CreateGround('cl' + r.id, { width: r.w, height: r.d }, this.scene); cl.position.set(r.x + r.w / 2, y + H, r.z + r.d / 2); cl.rotation.x = Math.PI; cl.material = M.ceiling; }
      // проёмы
      const gaps = { n: [], s: [], w: [], e: [] };
      for (const l of LINKS) { if (l.a !== r.id && l.b !== r.id) continue; const g = this._linkGeom(l); const side = Math.abs(g.z - r.z) < .01 ? 'n' : Math.abs(g.z - (r.z + r.d)) < .01 ? 's' : Math.abs(g.x - r.x) < .01 ? 'w' : 'e'; const u = side === 'n' || side === 's' ? g.x : g.z; gaps[side].push(u); }
      const seg = (side, fixed, a0, a1) => { const gs = gaps[side].slice().sort((p, q) => p - q); let cur = a0; const put = (s0, s1) => { if (s1 - s0 < .05) return; const len = s1 - s0, c = (s0 + s1) / 2; const hz = side === 'n' || side === 's'; this._box('w', hz ? len : .3, H, hz ? .3 : len, hz ? c : fixed, y + H / 2, hz ? fixed : c, M.wallpaper, true); this.walls.push(hz ? { x0: s0, x1: s1, z: fixed, f: +f } : { x: fixed, z0: s0, z1: s1, f: +f }); }; const gw = 1.3 * S; for (const u of gs) { put(cur, u - gw / 2); cur = u + gw / 2; } put(cur, a1); };
      if (r.type !== 'balcony' && r.type !== 'stone') { seg('n', r.z, r.x, r.x + r.w); seg('s', r.z + r.d, r.x, r.x + r.w); seg('w', r.x, r.z, r.z + r.d); seg('e', r.x + r.w, r.z, r.z + r.d); }
      else if (r.type === 'balcony') { this._box('rail', r.w, 1.2, .15, r.x + r.w / 2, y + .6, r.z, M.doorwood, true); this._box('rail2', .15, 1.2, r.d, r.x, y + .6, r.z + r.d / 2, M.doorwood, true); this._box('rail3', .15, 1.2, r.d, r.x + r.w, y + .6, r.z + r.d / 2, M.doorwood, true); }
      for (const wn of (r.win || [])) { const wx = wn === 'w' ? r.x : wn === 'e' ? r.x + r.w : r.x + r.w / 2; const wz = wn === 'n' ? r.z : wn === 's' ? r.z + r.d : r.z + r.d / 2; const hz = wn === 'n' || wn === 's'; this._box('wf', hz ? 2.2 : .2, 1.9, hz ? .2 : 2.2, wx, y + 2.4, wz, M.doorwood, false); this._box('wg', hz ? 2 : .08, 1.7, hz ? .08 : 2, wx, y + 2.4, wz, X.glass, false); const sky = this._box('sky', hz ? 4.5 : .25, 3.4, hz ? .25 : 4.5, wx + (wn === 'w' ? -2.4 : wn === 'e' ? 2.4 : 0), y + 2.4, wz + (wn === 'n' ? -2.4 : wn === 's' ? 2.4 : 0), X.sky, false); sky.isPickable = false; this.windows.push({ x: wx, z: wz, f: +f, mesh: sky }); }
      // мебель + контейнеры + подвижные
      const spots = this._spots(r);
      (r.furn || []).forEach((fn, i) => { const sp = spots[i % spots.length]; if (sp) this._furn(fn, r, sp.x, y, sp.z, sp.ry, M, X); });
      for (let i = 0; i < rndI(1, 3); i++) this._movable(r, y, X);
      // лампы
      const li = new B.PointLight('L' + r.id, new B.Vector3(r.x + r.w / 2, y + H - .8, r.z + r.d / 2), this.scene);
      li.diffuse = new B.Color3(1, .8, .55); li.intensity = .7; li.range = Math.max(r.w, r.d) * 1.1;
      (this.lights = this.lights || []).push(li);
    }
    // двери
    for (const l of LINKS) {
      const st = this.scen.doors[l.a + '|' + l.b]; if (!st) continue;
      const g = this._linkGeom(l); const y = (g.f - 1) * FLOORH;
      if (l.kind === 'always') continue;
      const hinge = new B.TransformNode('h' + l.a + l.b, this.scene); hinge.position.set(g.x, y, g.z); hinge.rotation.y = g.horiz ? 0 : Math.PI / 2;
      const panel = this._box('dp', 1.2 * S, 2.6 * S, .12, .6 * S, 1.3 * S, 0, M.doorwood, true, hinge);
      panel.setPivotPoint(new B.Vector3(-.6 * S, 0, 0));
      const knob = B.MeshBuilder.CreateSphere('dk', { diameter: .16, segments: 10 }, this.scene); knob.material = X.gold; knob.position.set(1.05 * S, 1.15 * S, .12); knob.parent = hinge; knob.isPickable = true;
      const chain1 = this._box('ch1', .08, .08, 1.4 * S, .6 * S, 1.2 * S, .2, X.chain, false, hinge);
      const chain2 = this._box('ch2', .08, .08, 1.4 * S, .6 * S, 1.6 * S, .2, X.chain, false, hinge);
      chain1.isVisible = chain2.isVisible = (l.kind === 'exit');
      panel.isPickable = true;
      const door = { id: l.a + '|' + l.b, kind: l.kind, horiz: g.horiz, x: g.x, z: g.z, f: g.f, hinge, panel, chains: [chain1, chain2], locked: st.locked, open: st.open, openable: st.openable, key: st.key, angle: st.open ? -1.5 : 0, target: st.open ? -1.5 : 0, idx: st.idx || 0, label: l.kind === 'exit' ? 'Главная дверь · выход' : l.kind === 'floor4' ? 'Дверь на 4 этаж' : 'Дверь ' + (st.idx || '') };
      panel.metadata = { door }; knob.metadata = { door };
      this.doors.set(door.id, door);
      this.walls.push(g.horiz ? { x0: g.x - .65 * S, x1: g.x + .65 * S, z: g.z, f: g.f, door } : { x: g.x, z0: g.z - .65 * S, z1: g.z + .65 * S, f: g.f, door });
    }
    // контейнеры
    for (const c of this.scen.containers) { const r = this.R[c.room]; if (!r) continue; const y = (r.f - 1) * FLOORH; this._container(c, r, c.x * S, y, c.z * S, M, X); }
    // стартовые монеты на полу
    for (let i = 0; i < 10; i++) { const r = pick(Object.values(this.R)); this._coin(r.x + rnd(1, r.w - 1), (r.f - 1) * FLOORH + .6, r.z + rnd(1, r.d - 1), r.f, X); }
  },
  _spots(r) { const s = []; if (r.type === 'room' || r.type === 'lux') { s.push({ x: r.x + r.w - 1.8, z: r.z + 1.6, ry: 0 }, { x: r.x + r.w - 1.8, z: r.z + r.d - 1.8, ry: Math.PI }, { x: r.x + 1.6, z: r.z + 1.4, ry: Math.PI / 2 }, { x: r.x + 1.6, z: r.z + r.d - 1.4, ry: -Math.PI / 2 }, { x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + r.w / 2 + 1.6, z: r.z + r.d / 2, ry: 0 }); } else if (r.type === 'hall') { for (let i = 0; i < 6; i++) s.push({ x: r.x + 1.5 + (i % 3) * (r.w / 3.2), z: r.z + 2.5 + Math.floor(i / 3) * (r.d - 5), ry: 0 }); } else if (r.type === 'toilet') s.push({ x: r.x + r.w / 2, z: r.z + 1.2, ry: 0 }, { x: r.x + r.w / 2, z: r.z + r.d - 1.2, ry: Math.PI }); else s.push({ x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + 1.4, z: r.z + 1.4, ry: 0 }); return s; },
  _furn(fn, r, x, y, z, ry, M, X) {
    const g = new B.TransformNode('f' + fn + Math.random(), this.scene); g.position.set(x, y, z); g.rotation.y = ry;
    const bx = (n, w, h, d, m, px, py, pz, coll = true) => { const b = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, this.scene); b.material = m; b.position.set(px, py, pz); b.parent = g; b.checkCollisions = coll; b.receiveShadows = true; return b; };
    const k = 1.25 * S / 1.5; // мебель чуть крупнее
    if (fn === 'bed' || fn === 'bed2') { const w = (fn === 'bed2' ? 2.4 : 2.1) * k, d = (fn === 'bed2' ? 1.7 : 1.3) * k; bx('bf', w, .4, d, M.doorwood, 0, .2, 0); bx('bm', w - .1, .25, d - .1, X.sheet, 0, .52, 0); bx('bb', w * .6, .12, d - .06, X.cloth, -w * .12, .66, 0); bx('bp', .5, .16, d - .5, X.sheet, w * .36, .7, 0); bx('bh', .14, 1.1, d, M.wood, w / 2 - .07, .6, 0); }
    else if (fn === 'wardrobe' || fn === 'chest' || fn === 'drawer' || fn === 'box') { const isW = fn === 'wardrobe'; const h = isW ? 2.6 : fn === 'drawer' ? 1.0 : .7; const b = bx('cb', isW ? 1.3 : .95, h, isW ? .7 : .6, M.wood, 0, h / 2, 0); const lid = bx('cl', isW ? .6 : 1.0, isW ? 2.4 : .18, .07, M.doorwood, isW ? -.32 : 0, isW ? 1.3 : h + .09, isW ? .38 : 0); lid.setPivotPoint(new B.Vector3(isW ? .3 : 0, isW ? 0 : -.09, isW ? 0 : -.3)); bx('ch', .06, .2, .06, X.gold, -.1, isW ? 1.3 : h - .1, .36, false); b.isPickable = false; }
    else if (fn === 'table') { bx('tt', 1.5, .1, 1.0, M.wood, 0, .95, 0); for (const [lx, lz] of [[-.6, -.4], [-.6, .4], [.6, -.4], [.6, .4]]) bx('tl', .1, .95, .1, M.doorwood, lx, .48, lz); }
    else if (fn === 'chair') { bx('cs', .55, .07, .55, M.wood, 0, .55, 0); bx('cu', .5, .1, .5, X.cloth, 0, .62, 0, false); bx('cb', .55, .8, .07, M.wood, 0, 1.0, -.26, false); for (const [lx, lz] of [[-.22, -.22], [-.22, .22], [.22, -.22], [.22, .22]]) bx('cl', .07, .55, .07, M.doorwood, lx, .28, lz, false); }
    else if (fn === 'lamp') { bx('lb', .4, .08, .4, M.metal, 0, .04, 0, false); bx('lp', .08, 1.9, .08, M.metal, 0, 1.0, 0, false); const sh = bx('ls', .5, .5, .5, X.lamp, 0, 2.1, 0, false); const li = new B.PointLight('fl' + Math.random(), new B.Vector3(x, y + 2.0, z), this.scene); li.diffuse = new B.Color3(1, .78, .5); li.intensity = .9; li.range = 9; (this._candles = this._candles || []).push({ fl: sh, pl: li, ph: Math.random() * 9 }); }
    else if (fn === 'gramophone' || fn === 'radio') { const b = bx('gb', fn === 'gramophone' ? .9 : .7, fn === 'gramophone' ? .45 : .5, fn === 'gramophone' ? .7 : .35, M.doorwood, 0, .25, 0); if (fn === 'gramophone') { const h = B.MeshBuilder.CreateCylinder('gh', { height: 1.1, diameterTop: 1.2, diameterBottom: .2, tessellation: 18 }, this.scene); h.material = M.metal; h.position.set(0, 1.2, .1); h.rotation.x = -.5; h.parent = g; } b.isPickable = true; b.metadata = { snd: fn, x, z }; }
    else if (fn === 'counter') { bx('cb', 2.8, 1.2, .7, M.doorwood, 0, .6, 0); bx('ct', 3.0, .1, .9, M.wood, 0, 1.25, 0); }
    else if (fn === 'sink') { bx('sc', .8, .9, .6, M.wood, 0, .45, 0); bx('sb', .8, .22, .6, X.glass, 0, .95, 0, false); bx('st', .06, .3, .06, M.metal, 0, 1.2, -.18, false); }
    else if (fn === 'toilet') { bx('tb', .5, .45, .7, X.sheet, 0, .22, .1); bx('tt', .5, .6, .3, X.sheet, 0, .5, -.35); }
    else if (fn === 'bookshelf') { bx('sb', 1.7, 2.4, .45, M.doorwood, 0, 1.2, 0); for (let yy = .5; yy < 2.2; yy += .55) { bx('sh', 1.6, .05, .42, M.wood, 0, yy, 0, false); for (let bxx = -.65; bxx < .65; bxx += .16) bx('bk', .12, rnd(.3, .48), .34, Math.random() < .5 ? X.book : X.cloth, bxx, yy + .25, 0, false); } }
    else if (fn === 'painting') { bx('pf', 1.2, .95, .08, M.doorwood, 0, 2.1, 0, false); bx('pc', 1.0, .78, .03, X.dark, 0, 2.1, .05, false); }
    else if (fn === 'mirror') { bx('mf', 1.0, 1.5, .08, M.doorwood, 0, 1.8, 0, false); bx('mg', .85, 1.35, .03, X.mirror, 0, 1.8, .05, false); }
    else if (fn === 'rug') bx('rg', 2.6, .04, 1.8, X.cloth, 0, .03, 0, false);
    else if (fn === 'plant') { bx('pt', .4, .5, .4, M.doorwood, 0, .25, 0, false); const l = B.MeshBuilder.CreateSphere('pl', { diameter: .7, segments: 8 }, this.scene); l.material = X.plant; l.position.set(0, .9, 0); l.parent = g; }
    else if (fn === 'vase') { const v = B.MeshBuilder.CreateCylinder('vz', { diameterTop: .3, diameterBottom: .5, height: .8, tessellation: 12 }, this.scene); v.material = X.cloth; v.position.set(0, .4, 0); v.parent = g; }
  },
  _container(c, r, x, y, z, M, X) {
    const g = new B.TransformNode('ct' + Math.random(), this.scene); g.position.set(x, y, z); g.rotation.y = rnd(0, 3);
    const isW = c.type === 'wardrobe'; const h = isW ? 2.6 : c.type === 'drawer' ? 1.0 : c.type === 'vase' ? .8 : .7;
    const body = isW || c.type === 'drawer' || c.type === 'box' || c.type === 'chest' ? this._box('cb', isW ? 1.3 : .95, h, isW ? .7 : .6, M.wood, 0, h / 2, 0, M.wood, true, g) : B.MeshBuilder.CreateCylinder('cv', { diameterTop: .35, diameterBottom: .55, height: .8, tessellation: 12 }, this.scene);
    if (c.type === 'vase') { body.material = X.cloth; body.position.y = .4; body.parent = g; body.checkCollisions = true; }
    const lid = isW ? this._box('cl', .6, 2.4, .07, M.doorwood, -.32, 1.3, .38, M.doorwood, false, g) : this._box('cl', 1.0, .18, .07, M.wood, 0, h + .09, 0, M.wood, false, g);
    lid.setPivotPoint(new B.Vector3(isW ? .3 : 0, isW ? 0 : -.09, isW ? 0 : -.3));
    body.isPickable = true; body.metadata = { container: c, lid };
    c.node = g; c.lid = lid; c.mesh = body; c.x = x; c.z = z; c.f = r.f; c.openAngle = 0;
    this.containers.push(c);
  },
  _movable(r, y, X) {
    const kind = pick(['chair', 'bottle', 'book', 'crate']);
    const x = r.x + rnd(1.2, r.w - 1.2), z = r.z + rnd(1.2, r.d - 1.2);
    let mesh;
    if (kind === 'chair') { mesh = this._box('mv', .55, .95, .55, this.mats.wood, x, y + .48, z, this.mats.wood, true); }
    else if (kind === 'bottle') { mesh = B.MeshBuilder.CreateCylinder('mv', { diameter: .14, height: .4, tessellation: 8 }, this.scene); mesh.material = X.glass; mesh.position.set(x, y + .2, z); }
    else if (kind === 'book') { mesh = this._box('mv', .3, .08, .22, X.book, x, y + .04, z, X.book, false); }
    else { mesh = this._box('mv', .6, .5, .5, this.mats.woodD || this.mats.doorwood, x, y + .25, z, this.mats.doorwood, true); }
    mesh.checkCollisions = false;
    this.movables.push({ kind, mesh, x, z, y: mesh.position.y, vx: 0, vz: 0, mass: kind === 'chair' ? 9 : kind === 'crate' ? 6 : kind === 'bottle' ? 1.5 : 1, fallen: false, f: r.f, size: kind === 'chair' ? .5 : .3 });
  },
  _coin(x, y, z, f, X) {
    const m = B.MeshBuilder.CreateCylinder('pk', { diameter: .26, height: .05, tessellation: 12 }, this.scene);
    m.material = X.gold; m.position.set(x, y, z); m.rotation.x = Math.PI / 2; m.isPickable = true;
    const pk = { type: 'coins', amount: 1, x, z, f, y, vy: 0, bounces: 0, rest: false, spin: 0, mesh: m, got: false };
    m.metadata = { pickup: pk }; this.pickups.push(pk); return pk;
  },
  _buildLights() {
    this._glow = new B.GlowLayer('glow', this.scene, { mainTextureFixedSize: 512, blurKernelSize: 40 }); this._glow.intensity = .8;
    const sg = new B.ShadowGenerator(this.payload.quality === 'low' ? 512 : 1024, this.flash); sg.useBlurExponentialShadowMap = true; sg.blurKernel = 16; sg.darkness = .3; this._shadow = sg;
    const dt = new B.DynamicTexture('dust', { width: 32, height: 32 }, this.scene, false); const dc = dt.getContext(); const rg = dc.createRadialGradient(16, 16, 0, 16, 16, 16); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); dc.fillStyle = rg; dc.fillRect(0, 0, 32, 32); dt.update(); dt.hasAlpha = true;
    const ps = new B.ParticleSystem('dust', 500, this.scene); ps.particleTexture = dt; ps.emitter = new B.Vector3(0, 1.6, 0); ps.minEmitBox = new B.Vector3(-16, -1.6, -16); ps.maxEmitBox = new B.Vector3(16, 2, 16); ps.color1 = new B.Color4(1, .86, .6, .25); ps.color2 = new B.Color4(.6, .7, 1, .16); ps.colorDead = new B.Color4(0, 0, 0, 0); ps.minSize = .012; ps.maxSize = .05; ps.minLifeTime = 6; ps.maxLifeTime = 13; ps.emitRate = this.payload.quality === 'low' ? 30 : 80; ps.blendMode = B.ParticleSystem.BLENDMODE_ADD; ps.start(); this._dust = ps;
    try {
      const pipe = new B.DefaultRenderingPipeline('pp', true, this.scene, [this.cam]);
      pipe.fxaaEnabled = true; pipe.samples = this.payload.quality === 'high' ? 4 : 1;
      pipe.bloomEnabled = true; pipe.bloomThreshold = .6; pipe.bloomWeight = .5; pipe.bloomKernel = 48;
      pipe.grainEnabled = true; if (pipe.grain) { pipe.grain.intensity = 6; pipe.grain.animated = true; }
      pipe.chromaticAberrationEnabled = this.payload.quality === 'high';
      pipe.imageProcessing.contrast = 1.35; pipe.imageProcessing.exposure = 1.08; pipe.imageProcessing.toneMappingEnabled = true;
      pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 3.4;
      this._pipe = pipe;
    } catch (e) {}
  },
  _spawnVoland() {
    const g = new B.TransformNode('voland', this.scene);
    const body = B.MeshBuilder.CreateCylinder('vb', { diameterTop: .8, diameterBottom: 1.4, height: 2.8, tessellation: 14 }, this.scene); body.material = this.extra.vol; body.position.y = 1.4; body.parent = g;
    const head = B.MeshBuilder.CreateSphere('vh', { diameter: .7, segments: 12 }, this.scene); head.material = this.extra.vol; head.position.y = 3.1; head.parent = g;
    const hat = B.MeshBuilder.CreateCylinder('vht', { diameter: .8, height: .7, tessellation: 12 }, this.scene); hat.material = this.extra.vol; hat.position.y = 3.7; hat.parent = g;
    const brim = B.MeshBuilder.CreateCylinder('vbr', { diameter: 1.3, height: .08, tessellation: 14 }, this.scene); brim.material = this.extra.vol; brim.position.y = 3.4; brim.parent = g;
    [-1, 1].forEach(s => { const e = B.MeshBuilder.CreateSphere('ve' + s, { diameter: .13 }, this.scene); e.material = this.extra.volEye; e.position.set(s * .17, 3.15, .3); e.parent = g; });
    g.setEnabled(false);
    this.voland = { mesh: g, x: 0, z: 0, f: 3, spawned: false, mode: 'roam', state: 'patrol', target: null, lastSeen: null, memT: 0, blindT: 0, hp: C.BOSS_HP, phase: 0, fireT: 3, scareT: rnd(20, 40), dropT: rnd(8, 18), doorT: 0, checkT: 0, throwT: 5 };
  },

  // ---------- HUD ----------
  _buildHUD() {
    const A = window.GameAssets || {};
    this.ui.insertAdjacentHTML('beforeend', `
<div class="g1-hud" id="g1-hud">
  <div class="g1-dmg" id="g1-dmg"></div><div class="g1-vig"></div>
  <div class="g1-room" id="g1-room"></div>
  <button class="g1-icon g1-pausebtn" id="g1-pause" type="button">❚❚</button>
  <button class="g1-icon g1-mute" id="g1-mute" type="button" aria-pressed="true">♪</button>
  <div class="g1-health"><img class="g1-health__bg" src="${esc(A.health_bg || './Текстуры/Здоровье/Здоровье фон.png')}" alt="" onerror="this.style.display='none'"><div class="g1-health__fgwrap" id="g1-hwrap"><img class="g1-health__fg" src="${esc(A.health || './Текстуры/Здоровье/Здоровье.png')}" alt="" onerror="this.parentNode.classList.add('noimg')"></div><span class="g1-health__num" id="g1-hnum">100</span></div>
  <div class="g1-gb" id="g1-gb"><img class="g1-gb__img" src="${esc(A.gameboy || './Текстуры/gameboy/gameboy.png')}" alt="" onerror="this.style.display='none'"><canvas class="g1-gb__screen" id="g1-gbscreen"></canvas></div>
  <div class="g1-cross" id="g1-cross"><span class="g1-cross__ring"></span><span class="g1-cross__dot"></span><span class="g1-cross__lbl" id="g1-crosslbl"></span></div>
  <div class="g1-touch" id="g1-touch">
    <div class="g1-look" id="g1-look"></div>
    <div class="g1-joy" id="g1-joy"><i class="g1-joy__base"></i><i class="g1-joy__knob" id="g1-knob"></i></div>
    <button class="g1-btn g1-btn--act" id="b-act" type="button"><span>✋</span></button>
    <button class="g1-btn g1-btn--dlg" id="b-dlg" type="button"><span>💬</span></button>
    <button class="g1-btn g1-btn--flash" id="b-fl" type="button"><span>🔦</span></button>
    <button class="g1-btn g1-btn--crouch" id="b-cr" type="button"><span>🧎</span></button>
    <button class="g1-btn g1-btn--run" id="b-run" type="button"><span>🏃</span></button>
    <button class="g1-btn g1-btn--burst" id="b-burst" type="button"><span>⚡</span><i class="g1-cd"></i></button>
  </div>
  <div class="g1-charge" id="g1-charge"><i></i></div>
  <div class="g1-dlgbox" id="g1-dlgbox"><div class="who">Воланд</div><div class="txt" id="g1-dlgtxt"></div></div>
  <div class="g1-toast" id="g1-toast"></div>
  <div class="g1-stream" id="g1-stream"><img src="${esc(A.voland_portrait || './Текстуры/Воланд/Воланд.png')}" alt=""></div>
  <div class="g1-lose" id="g1-lose"></div><div class="g1-fade" id="g1-fade"></div><div class="g1-white" id="g1-white"></div>
  <div class="g1-res" id="g1-res"><h2></h2><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="g1-mbtns"><button class="g1-mb primary" id="g1-again">Ещё раз</button><button class="g1-mb ghost" id="g1-tomenu">В меню</button></div></div>
</div>
<div class="g1-modal" id="g1-modal"><div class="g1-modal__card" id="g1-mcard"></div></div>`);
    this.hud = { root: $('g1-hud'), dmg: $('g1-dmg'), room: $('g1-room'), hwrap: $('g1-hwrap'), hnum: $('g1-hnum'), cross: $('g1-cross'), crossLbl: $('g1-crosslbl'), gbScreen: $('g1-gbscreen'), joy: $('g1-joy'), knob: $('g1-knob'), look: $('g1-look'), bAct: $('b-act'), bDlg: $('b-dlg'), bFlash: $('b-fl'), bCrouch: $('b-cr'), bRun: $('b-run'), bBurst: $('b-burst'), charge: $('g1-charge'), dlg: $('g1-dlgbox'), dlgTxt: $('g1-dlgtxt'), toast: $('g1-toast'), stream: $('g1-stream'), lose: $('g1-lose'), fade: $('g1-fade'), white: $('g1-white'), res: $('g1-res'), modal: $('g1-modal'), mcard: $('g1-mcard'), mute: $('g1-mute'), pause: $('g1-pause') };
    this.mobile = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && innerWidth < 1100);
    this.hud.root.classList.toggle('is-mobile', this.mobile);
    this._layout(); this._bindInput();
    this.hud.pause.onclick = () => this._togglePause();
    this.hud.mute.onclick = () => { Audio3.muted = !Audio3.muted; if (Audio3.master) Audio3.master.gain.setTargetAtTime(Audio3.muted ? 0 : 1, Audio3.ctx.currentTime, .05); this.hud.mute.classList.toggle('off', Audio3.muted); this.hud.mute.textContent = Audio3.muted ? '✕' : '♪'; };
    this.hud.res.querySelector('#g1-again').onclick = () => location.reload();
    this.hud.res.querySelector('#g1-tomenu').onclick = () => this._exit();
    const gb = this.hud.gbScreen; gb.style.left = (GB_SCREEN.x * 100) + '%'; gb.style.top = (GB_SCREEN.y * 100) + '%'; gb.style.width = (GB_SCREEN.w * 100) + '%'; gb.style.height = (GB_SCREEN.h * 100) + '%';
  },
  _layout() { const w = innerWidth, h = innerHeight, a = w / Math.max(1, h); const vmin = Math.min(w, h); const r = this.hud.root.style; r.setProperty('--ix', Math.round(clamp(h * .034, 10, 46)) + 'px'); r.setProperty('--iy', Math.round(clamp(h * .03, 10, 40)) + 'px'); r.setProperty('--gbw', Math.round(clamp(vmin * (a > 2 ? .40 : a > 1.5 ? .44 : .52), 150, 400)) + 'px'); r.setProperty('--gbout', Math.round(clamp(vmin * (a > 2 ? .40 : a > 1.5 ? .44 : .52), 150, 400) * (a > 2 ? .30 : a > 1.5 ? .24 : .18)) + 'px'); r.setProperty('--gbouty', Math.round(clamp(vmin * (a > 2 ? .40 : a > 1.5 ? .44 : .52), 150, 400) * .22) + 'px'); r.setProperty('--btn', Math.round(clamp(vmin * .115, 52, 92)) + 'px'); r.setProperty('--joy', Math.round(clamp(vmin * .24, 100, 176)) + 'px'); r.setProperty('--hbw', Math.round(clamp(vmin * .2, 84, 150)) + 'px'); const gb = this.hud.gbScreen; gb.width = 140; gb.height = 88; },
  _bindInput() {
    if (this._bound) return; this._bound = true;
    const H = this.hud, cv = this.canvas;
    const kd = e => { const k = e.key.toLowerCase(); this.keys[k] = true;
      if (k === 'escape') { e.preventDefault(); this._togglePause(); return; }
      if (this.mode !== 'play' && this.mode !== 'dialogue') return;
      if (k === 'f') this._toggleFlash();
      if (k === 'c') this._setCrouch(!this.flags.crouch);
      if (k === 'shift') this.player.health.running = true;
      if (k === 'e' || k === ' ') { e.preventDefault(); this.mode === 'dialogue' ? this._advanceDialogue() : this._action(); }
    };
    const ku = e => { const k = e.key.toLowerCase(); this.keys[k] = false; if (k === 'shift') this.player.health.running = false; };
    addEventListener('keydown', kd); addEventListener('keyup', ku); this._listeners.push(['keydown', kd], ['keyup', ku]);
    let drag = false, lx = 0, ly = 0;
    const mm = e => { if (this.mobile || this.mode !== 'play') return; if (document.pointerLockElement === cv) { this.look.yaw += e.movementX * .0022; this.look.pitch = clamp(this.look.pitch + e.movementY * .002, -1.4, 1.4); } else if (drag) { this.look.yaw += (e.clientX - lx) * .004; this.look.pitch = clamp(this.look.pitch + (e.clientY - ly) * .004, -1.4, 1.4); lx = e.clientX; ly = e.clientY; } };
    const md = e => { if (this.mobile || this.mode !== 'play') return; Audio3.resume(); if (document.pointerLockElement !== cv) { try { cv.requestPointerLock(); } catch (x) {} return; } if (e.button === 0) this._action(); if (e.button === 2) this._burstStart(); };
    const mu = e => { if (e.button === 2) this._burstRelease(); drag = false; };
    addEventListener('mousemove', mm); cv.addEventListener('mousedown', md); addEventListener('mouseup', mu);
    this._listeners.push(['mousemove', mm], ['mouseup', mu]); cv.addEventListener('contextmenu', e => e.preventDefault());
    const joy = H.joy, knob = H.knob, jv = this.touch.joyVec; let jid = null;
    const js = e => { if (jid !== null) return; jid = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch (x) {} joy.classList.add('on'); jm(e); e.preventDefault(); };
    const jm = e => { if (e.pointerId !== jid) return; const r = joy.getBoundingClientRect(); let dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } jv.x = dx; jv.y = dy; knob.style.transform = `translate(calc(-50% + ${dx * r.width * .28}px),calc(-50% + ${dy * r.height * .28}px))`; };
    const je = e => { if (e.pointerId !== jid) return; jid = null; jv.x = jv.y = 0; joy.classList.remove('on'); knob.style.transform = 'translate(-50%,-50%)'; };
    joy.addEventListener('pointerdown', js); joy.addEventListener('pointermove', jm); joy.addEventListener('pointerup', je); joy.addEventListener('pointercancel', je);
    const look = H.look; let cid = null, cx = 0, cy = 0;
    look.addEventListener('pointerdown', e => { if (cid !== null) return; cid = e.pointerId; cx = e.clientX; cy = e.clientY; try { look.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); });
    look.addEventListener('pointermove', e => { if (e.pointerId !== cid || this.mode !== 'play') return; this.look.yaw += (e.clientX - cx) * .0042; this.look.pitch = clamp(this.look.pitch + (e.clientY - cy) * .0038, -1.4, 1.4); cx = e.clientX; cy = e.clientY; });
    const le = e => { if (e.pointerId === cid) cid = null; };
    look.addEventListener('pointerup', le); look.addEventListener('pointercancel', le);
    const hold = (el, on, off) => { el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (x) {} on(); }); const up = e => { e.stopPropagation(); el.classList.remove('down'); off && off(); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); };
    hold(H.bAct, () => this.mode === 'dialogue' ? this._advanceDialogue() : this._action());
    hold(H.bDlg, () => this._advanceDialogue());
    hold(H.bFlash, () => this._toggleFlash());
    hold(H.bCrouch, () => this._setCrouch(true), () => this._setCrouch(false));
    hold(H.bRun, () => { this.player.health.running = true; }, () => { this.player.health.running = false; });
    hold(H.bBurst, () => this._burstStart(), () => this._burstRelease());
    this._vis = () => { if (document.hidden && this.running && !this.over) this._pause(true); else Audio3.resume(); };
    document.addEventListener('visibilitychange', this._vis); this._listeners.push(['visibilitychange', this._vis, document]);
  },
  _toggleFlash() { if (this.mode !== 'play') return; this.flags.flash = !this.flags.flash; this.hud.bFlash.classList.toggle('on', this.flags.flash); Audio3.play(this.flags.flash ? 'flashlight_on' : 'flashlight_off', { vol: .7 }); },
  _setCrouch(on) { if (this.mode !== 'play') return; this.flags.crouch = on; this.hud.bCrouch.classList.toggle('on', on); },
  _burstStart() { if (this.flashCd > 0 || this.mode !== 'play') return; this.bursting = true; this.flashCharge = 0; Audio3.flashCharge(); this.hud.charge.style.display = 'block'; },
  _burstRelease() { if (!this.bursting) return; this.bursting = false; Audio3.flashChargeStop(); const p = clamp(this.flashCharge / C.FLASH_MAX, .1, 1); this.flashCd = C.FLASH_CD; this.hud.charge.style.display = 'none'; this.hud.bBurst.classList.add('cool'); Audio3.flashBurst(p); this._whiteFlash(p); this.noise(this.camPos.x, this.camPos.z, 16, this.camPos.f); const V = this.voland; if (V.spawned && V.mode === 'roam' && V.f === this.camPos.f && d2(V.x, V.z, this.camPos.x, this.camPos.z) < 7 + p * 9) { V.blindT = rnd(...C.BLIND); V.state = 'patrol'; V.lastSeen = null; V.chasing = false; if (Audio3._mus?.id === 'chase') Mu.stop(.6); this._toast('Воланд ослеплён вспышкой!'); } this.flashCharge = 0; },
  _whiteFlash(p) { const el = this.hud.white; el.style.transition = 'none'; el.style.opacity = String(.25 + p * .75); setTimeout(() => { el.style.transition = 'opacity 1s'; el.style.opacity = '0'; }, 60); },
  noise(x, z, r, f) { this.noiseEv.push({ x, z, r, f }); if (this.noiseEv.length > 24) this.noiseEv.shift(); },
  _toast(t) { const el = this.hud.toast; el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2400); },
  _roomName(name) { const el = this.hud.room; el.textContent = name; el.style.transition = `opacity ${C.ROOM_NAME.appear}s`; el.style.opacity = '1'; clearTimeout(this._rnT); this._rnT = setTimeout(() => { el.style.transition = `opacity ${C.ROOM_NAME.fade}s`; el.style.opacity = '0'; }, (C.ROOM_NAME.appear + C.ROOM_NAME.hold) * 1000); },

  roomAt(x, z, f) { const rs = []; for (const k of Object.keys(this.R || {})) rs.push(this.R[k]); return rs.find(r => r.f === f && x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null; },
  wallsBetween(a, b) { let w = 0, d = 0; if (a.f !== b.f) return { w: 0, d: 1 }; for (const s of this.walls) { if (s.f !== a.f) continue; if (this._cross(a.x, a.z, b.x, b.z, s)) { if (s.door && !s.door.locked && s.door.open) d++; else w++; } } return { w: Math.min(w, 2), d: Math.min(d, 1) }; },
  _cross(x1, z1, x2, z2, s) { const ax = s.x0 ?? s.x, az = s.z0 ?? s.z, bx = s.x1 ?? s.x, bz = s.z1 ?? s.z; const d = (x2 - x1) * (bz - az) - (z2 - z1) * (bx - ax); if (!d) return false; const t = ((ax - x1) * (bz - az) - (az - z1) * (bx - ax)) / d; const u = ((ax - x1) * (z2 - z1) - (az - z1) * (x2 - x1)) / d; return t > 0 && t < 1 && u > 0 && u < 1; },
  canStand(x, z, f) { if (!this.roomAt(x, z, f)) return false; for (const [, d] of this.doors) { if (d.f !== f || d.open || !d.openable) continue; if (d2(d.x, d.z, x, z) < .9 * S) return false; } return true; },

  // ---------- действие ----------
  _aim() {
    const p = this.camPos; let best = null, bd = 2.6 * S / 1.5;
    for (const [, d] of this.doors) { if (d.f !== p.f) continue; const dd = d2(d.x, d.z, p.x, p.z); if (dd < bd) { best = { door: d }; bd = dd; } }
    for (const c of this.containers) { if (c.f !== p.f || c.opened) continue; const dd = d2(c.x, c.z, p.x, p.z); if (dd < bd) { best = { container: c }; bd = dd; } }
    for (const pk of this.pickups) { if (pk.got || pk.f !== p.f || !pk.rest) continue; const dd = d2(pk.x, pk.z, p.x, p.z); if (dd < Math.min(bd, 1.5)) { best = { pickup: pk }; bd = dd; } }
    for (const m of this.movables) { if (m.f !== p.f || m.held) continue; const dd = d2(m.x, m.z, p.x, p.z); if (dd < Math.min(bd, 1.7)) { best = { movable: m }; bd = dd; } }
    return best;
  },
  _action() {
    if (this.mode !== 'play') return;
    const t = this._aim(); if (!t) { Audio3.click(false); return; }
    const p = this.camPos;
    if (t.door) { const d = t.door;
      if (d.kind === 'exit') { this._exitInteract(d); return; }
      if (d.kind === 'floor4') { if (!this.player.inv?.k4f) { Audio3.play('door_locked_1', { pos: d, vol: .9 }); this._toast('Нужен ключ от 4 этажа'); return; } d.open = true; d.target = -1.5; Audio3.play('door_open_1', { pos: d, vol: .9 }); setTimeout(() => this._enterFloor4(), 900); return; }
      if (!d.openable) { Audio3.play('door_locked_2', { pos: d, vol: .8 }); this._toast('Заперто наглухо'); return; }
      if (d.locked) { if (!this.player.inv?.[d.key]) { Audio3.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: d, vol: .8 }); this._toast('Заперто — нужен ключ'); this.noise(p.x, p.z, 8, p.f); return; } d.locked = false; Audio3.play(pick(['door_unlock_1', 'door_unlock_2', 'door_unlock_3']), { pos: d, vol: .9 }); Audio3.play('lock_open', { pos: d, vol: .8 }); this._toast('Отперто'); }
      d.open = !d.open; d.target = d.open ? -1.5 : 0;
      Audio3.play(d.open ? 'door_open_1' : pick(['door_close_1', 'door_close_2']), { pos: d, vol: .85 });
      this.noise(p.x, p.z, 10, p.f);
      if (d.open && d.kind === 'main' && !d.counted) { d.counted = true; this.stats.doors++; this._gbPing('ДВЕРИ ' + this.stats.doors + '/15'); if (this.stats.doors >= C.DOORS_GOAL) { this.player.inv = this.player.inv || {}; this.player.inv.k4f = true; Audio3.play('key_appear', { vol: 1 }); this._toast('15 дверей! Ключ от 4 этажа получен. Воланд исчез...'); this.voland.spawned = false; this.voland.mesh.setEnabled(false); Mu.stop(1.2); } }
      return; }
    if (t.container) { const c = t.container; c.opened = true; Audio3.play('door_open_1', { pos: c, vol: .6 }); this.noise(p.x, p.z, 6, p.f); this._loot(c); return; }
    if (t.pickup) { this._collect(t.pickup); return; }
    if (t.movable) { const m = t.movable;
      if (this.voland.mode === 'boss') { if (!this.holding) { this.holding = m; m.held = true; m.mesh.setParent(this.cam); m.mesh.position.set(.4, -.4, .9); this._toast('Поднято. ✋ — бросить'); } else { this._throwHeld(); } return; }
      m.vx += Math.sin(this.look.yaw) * 2.2 / m.mass; m.vz += Math.cos(this.look.yaw) * 2.2 / m.mass;
      if (!m.fallen && Math.hypot(m.vx, m.vz) > 1.2 / m.mass * 2) this._knock(m);
      this.noise(p.x, p.z, 6, p.f); return; }
  },
  _throwHeld() { const m = this.holding; this.holding = null; m.held = false; m.mesh.setParent(null); Audio3.play('throw', { vol: .9 }); const fly = Audio3.play('item_fly', { vol: .5, loop: true }); const f = Math.sin(this.look.yaw), fz = Math.cos(this.look.yaw); this.projectiles.push({ kind: 'throw', mesh: m.mesh, x: this.camPos.x, y: this.camPos.y - .2, z: this.camPos.z, vx: f * 16, vy: 2.5, vz: fz * 16, life: 3, fly, f: this.camPos.f, mov: m }); this.noise(this.camPos.x, this.camPos.z, 12, this.camPos.f); },
  _knock(m) { m.fallen = true; m.mesh.rotation.z = Math.PI / 2; m.mesh.position.y -= .2; Audio3.play(m.kind === 'bottle' ? 'break_1' : pick(['crash', 'fall']), { pos: { x: m.x, y: m.y, z: m.z, f: m.f }, vol: .8 }); },
  _loot(c) {
    const X = this.extra, y = (c.f - 1) * FLOORH;
    const spawn = (type, amount, keyId) => {
      if (type === 'coins') { let n = Math.min(amount, 24); for (let i = 0; i < n; i++) setTimeout(() => { const m = B.MeshBuilder.CreateCylinder('pk', { diameter: .26, height: .05, tessellation: 12 }, this.scene); m.material = X.gold; m.position.set(c.x + rnd(-.4, .4), y + 1.2 + i * .12, c.z + rnd(-.4, .4)); m.rotation.x = Math.PI / 2; m.isPickable = true; const pk = { type: 'coins', amount: Math.max(1, Math.round(amount / n)), x: m.position.x, z: m.position.z, f: c.f, y: m.position.y, vy: 0, bounces: 0, rest: false, spin: 0, mesh: m, got: false }; m.metadata = { pickup: pk }; this.pickups.push(pk); Audio3.play('coin', { pos: pk, vol: .35 }); }, i * 100); }
      else if (type === 'heart') { const m = B.MeshBuilder.CreateSphere('pk', { diameter: .34, segments: 10 }, this.scene); m.material = X.cloth; m.position.set(c.x, y + 1.2, c.z); m.isPickable = true; const pk = { type: 'heart', amount, x: c.x, z: c.z, f: c.f, y: y + 1.2, vy: 0, bounces: 0, rest: false, spin: 0, mesh: m, got: false, heart: true }; m.metadata = { pickup: pk }; this.pickups.push(pk); Audio3.play('heart_jump', { pos: pk, vol: .7 }); }
      else if (type === 'key') { const m = this._box('pk', .34, .06, .14, 0, 0, 0, X.gold, false); m.position.set(c.x, y + 1.2, c.z); m.isPickable = true; const pk = { type: 'key', amount: keyId, x: c.x, z: c.z, f: c.f, y: y + 1.2, vy: 0, bounces: 0, rest: false, spin: 0, mesh: m, got: false, keyId }; m.metadata = { pickup: pk }; this.pickups.push(pk); }
    };
    if (c.key) spawn('key', 1, c.key);
    else if (c.loot.type === 'coins') spawn('coins', c.loot.amount);
    else if (c.loot.type === 'heart') spawn('heart', c.loot.amount);
    else this._toast('Пусто...');
    if (c.lid) { const a = new B.Animation('op', 'rotation.x', 30, B.Animation.ANIMATIONTYPE_FLOAT, B.Animation.ANIMATIONLOOPMODE_CONSTANT); a.setKeys([{ frame: 0, value: 0 }, { frame: 22, value: -1.25 }]); c.lid.animations = [a]; this.scene.beginAnimation(c.lid, 0, 22, false); }
  },
  _collect(pk) {
    pk.got = true; pk.mesh.setEnabled(false);
    if (pk.type === 'coins') { this.stats.coins += pk.amount; Audio3.play('money', { vol: .8 }); }
    else if (pk.type === 'heart') { this.player.health.hp = Math.min(this.player.health.cap, this.player.health.hp + pk.amount); Audio3.play('heal', { vol: .8 }); Audio3.play('heart_jump', { vol: .6 }); }
    else if (pk.type === 'key') { this.player.inv = this.player.inv || {}; this.player.inv[pk.keyId] = true; this.stats.keys++; Audio3.play('key_take_1', { vol: .9 }); Audio3.play('keys_take', { vol: .7 }); this._gbPing('КЛЮЧ'); }
    else if (pk.type === 'exitKey') { this.player.inv = this.player.inv || {}; this.player.inv.kExit = true; Audio3.play('key_exit_take_1', { vol: .9 }); Audio3.play('key_exit_take_2', { vol: .8 }); this._toast('Ключ от выхода! Беги на улицу'); }
  },
  _exitInteract(d) {
    if (!this.player.inv?.kExit) { Audio3.play('door_locked_3', { pos: d, vol: .9 }); this._toast('Нужен ключ от выхода'); return; }
    if (this.exitStage === 0 && !this._exitBusy) {
      this._exitBusy = true; this.exitStage = 1; d.chains.forEach(c => c.isVisible = true);
      const h1 = Audio3.play('door_unlock_1', { pos: d, vol: 1, onEnd: () => { this.exitStage = 2; d.chains[0].isVisible = false; Audio3.play('door_unlock_2', { pos: d, vol: 1, onEnd: () => { this.exitStage = 3; d.chains.forEach(c => c.isVisible = false); Audio3.play('door_unlock_3', { pos: d, vol: 1, onEnd: () => { this.exitUnlocked = true; this._exitBusy = false; this._toast('Разблокировано — нажми ещё раз'); } }); } }); } });
      if (!h1) { this.exitStage = 3; this.exitUnlocked = true; this._exitBusy = false; }
      return;
    }
    if (this.exitUnlocked && !this._exitOpen) { this._exitOpen = true; d.open = true; d.target = -1.5; Audio3.play('door_open_1', { pos: d, vol: 1 }); this.hud.white.style.transition = 'opacity 2.5s'; setTimeout(() => this.hud.white.style.opacity = '1', 400); Mu.stop(1); setTimeout(() => this._win(), 2600); }
  },

  // ---------- 4 этаж / диалог / картина / босс ----------
  _enterFloor4() {
    const p = this.player; p.floor = 4; const r = this.R['boss']; p.x = r.x + r.w / 2; p.z = r.z + r.d - 2;
    this.cam.position.set(p.x, 3 * FLOORH + EYE, p.z);
    this._roomName(r.name);
    const V = this.voland; V.mode = 'dialogue'; V.spawned = true; V.mesh.setEnabled(true); V.x = r.x + r.w / 2; V.z = r.z + 3; V.f = 4;
    this.mode = 'dialogue'; this.dlg = { i: 0, t: 0 };
    Mu.play('boss_talk', .9);
    this.hud.dlg.style.display = 'block'; this.hud.bDlg.style.display = 'flex';
    this._dlgLine();
  },
  _dlgLine() { this.hud.dlgTxt.textContent = ''; const line = DIALOGUE[this.dlg.i]; let i = 0; Audio3.play('king_dialog_' + ((this.dlg.i % 3) + 1), { vol: .9 }); this._dlgType = setInterval(() => { i++; this.hud.dlgTxt.textContent = line.slice(0, i); if (i >= line.length) clearInterval(this._dlgType); }, 28); },
  _advanceDialogue() { if (this.mode !== 'dialogue') return; clearInterval(this._dlgType); this.dlg.i++; if (this.dlg.i >= DIALOGUE.length) { this.hud.dlg.style.display = 'none'; this.hud.bDlg.style.display = 'none'; Mu.stop(.6); this._suckIntoPainting(); } else this._dlgLine(); },
  _suckIntoPainting() {
    this.mode = 'cutscene'; Mu.play('suck_loop', 1); Audio3.play('boss_portal', { vol: 1 });
    let t = 0; const iv = setInterval(() => { t += .05; this.cam.fov = 1.12 - t * .28; this.cam.rotation.z = t * 2.2; if (t > 1.6) { clearInterval(iv); this.cam.fov = 1.12; this.cam.rotation.z = 0; Mu.stop(.8); this._afterPainting(); } }, 50);
  },
  _afterPainting() {
    const p = this.player; p.floor = 1; const r = this.R['zal']; p.x = r.x + r.w / 2; p.z = r.z + r.d / 2;
    this.cam.position.set(p.x, EYE, p.z);
    for (const [, d] of this.doors) { if (d.kind === 'main' || d.kind === 'extra' || d.kind === 'openroom') { d.openable = false; d.open = false; d.target = 0; d.locked = true; } }
    const V = this.voland; V.mode = 'boss'; V.spawned = true; V.mesh.setEnabled(true); V.hp = C.BOSS_HP; V.phase = 0; V.f = 1;
    const far = this._farthest(1); V.x = far.x; V.z = far.z;
    this.mode = 'play'; Mu.play('boss_search', .8);
    this._roomName(r.name); this._toast('Особняк запечатан. Найди Воланда. Бросай предметы (✋)!');
    this._bossThrowSpawn = 0;
  },
  _farthest(f) { let best = null, bd = -1; for (const k of Object.keys(this.R)) { const r = this.R[k]; if (r.type === 'stairs' || r.type === 'stone') continue; const dd = d2(r.x + r.w / 2, r.z + r.d / 2, this.camPos.x, this.camPos.z) + (r.f !== f ? 60 : 0); if (dd > bd) { bd = dd; best = { x: r.x + r.w / 2, z: r.z + r.d / 2, f: r.f }; } } return best; },

  // ---------- Воланд ----------
  _volandUpdate(dt) {
    const V = this.voland, p = this.camPos; if (!V.spawned || this.over) return;
    const y = (V.f - 1) * FLOORH;
    V.mesh.position.set(V.x, y + .05, V.z);
    V.mesh.rotation.y = Math.atan2(p.x - V.x, p.z - V.z);
    if (V.blindT > 0) { V.blindT -= dt; V.mesh.rotation.z = Math.sin(performance.now() * .02) * .12; if (V.blindT <= 0) V.mesh.rotation.z = 0; return; }
    V.mesh.rotation.z = 0;
    const dd = d2(V.x, V.z, p.x, p.z); const same = V.f === p.f;
    const sees = same && dd < 20 * S / 1.5 && this.wallsBetween({ x: V.x, z: V.z, f: V.f }, p).w === 0;
    if (V.mode === 'boss') { this._bossUpdate(dt, V, p, dd, sees); return; }
    // слух
    for (let i = this.noiseEv.length - 1; i >= 0; i--) { const n = this.noiseEv[i]; if (n.f === V.f && d2(n.x, n.z, V.x, V.z) < n.r * S / 1.5) { if (V.state !== 'chase') { V.state = 'investigate'; V.target = { x: n.x, z: n.z }; } this.noiseEv.splice(i, 1); } }
    switch (V.state) {
      case 'patrol': {
        if (!V.target || d2(V.x, V.z, V.target.x, V.target.z) < 1.5) { const r = pick(Object.values(this.R).filter(r => r.type !== 'stone' && r.type !== 'stairs')); V.target = { x: r.x + r.w / 2, z: r.z + r.d / 2, f: r.f }; V.f = r.f; }
        const a = Math.atan2(V.target.z - V.z, V.target.x - V.x); V.x += Math.cos(a) * 2.0 * dt; V.z += Math.sin(a) * 2.0 * dt;
        V.doorT -= dt; if (V.doorT <= 0) { V.doorT = 3; for (const [, d] of this.doors) { if (d.f === V.f && d.openable && !d.locked && d2(d.x, d.z, V.x, V.z) < 3) { d.open = !d.open; d.target = d.open ? -1.5 : 0; Audio3.play(d.open ? 'door_open_1' : 'door_close_1', { pos: d, vol: .6 }); } } }
        V.scareT -= dt; if (V.scareT <= 0) { V.scareT = rnd(25, 45); if (dd < 12 && same) this._screamer(); }
        V.dropT -= dt; if (V.dropT <= 0) { V.dropT = rnd(10, 20); const m = this.movables.find(m => m.f === V.f && d2(m.x, m.z, V.x, V.z) < 4 && !m.fallen); if (m) this._knock(m); }
        if (sees) { V.state = 'chase'; V.lastSeen = { x: p.x, z: p.z }; V.memT = 0; V.chasing = true; Mu.play('chase', .75); Audio3.play('voland_hit_1', { pos: V, vol: .9 }); }
        break; }
      case 'investigate': { const a = Math.atan2(V.target.z - V.z, V.target.x - V.x); V.x += Math.cos(a) * 3.0 * dt; V.z += Math.sin(a) * 3.0 * dt; if (d2(V.x, V.z, V.target.x, V.target.z) < 1.5) { V.state = sees ? 'chase' : 'patrol'; if (sees) { V.chasing = true; Mu.play('chase', .75); } } if (sees) { V.state = 'chase'; V.chasing = true; Mu.play('chase', .75); } break; }
      case 'chase': {
        V.chasing = true;
        if (sees) { V.lastSeen = { x: p.x, z: p.z }; V.memT = 0; V.checkT = 0; const a = Math.atan2(p.z - V.z, p.x - V.x); V.x += Math.cos(a) * 4.2 * dt; V.z += Math.sin(a) * 4.2 * dt; if (dd < 2.2 && this.player.health.damage(20)) { this._dmgFlash(); this.player.health.scare(2); Audio3.play(pick(['voland_hit_1', 'voland_hit_2']), { vol: 1 }); this.shake = .8; } }
        else { V.memT += dt; if (V.lastSeen) { const a = Math.atan2(V.lastSeen.z - V.z, V.lastSeen.x - V.x); V.x += Math.cos(a) * 3.4 * dt; V.z += Math.sin(a) * 3.4 * dt; } if (V.lastSeen && d2(V.x, V.z, V.lastSeen.x, V.lastSeen.z) < 1.5) { V.checkT += dt; if (V.checkT > 2.5) { V.state = 'patrol'; V.chasing = false; V.lastSeen = null; Mu.stop(.8); } } }
        break; }
    }
  },
  _bossUpdate(dt, V, p, dd, sees) {
    const phase = V.hp >= 70 ? 3 : V.hp >= 40 ? 2 : 1;
    if (sees && !V.seenOnce) { V.seenOnce = true; }
    if (V.seenOnce && V.phase !== phase) { V.phase = phase; Mu.play('boss_phase_' + phase, .85); }
    else if (V.seenOnce && !Audio3._mus?.id?.startsWith('boss_phase')) Mu.play('boss_phase_' + phase, .85);
    V.fireT -= dt;
    if (sees && V.fireT <= 0) { V.fireT = phase === 3 ? 3.6 : phase === 2 ? 2.6 : 1.8; this._fireball(V, p); }
    const a = Math.atan2(p.z - V.z, p.x - V.x); const sp = phase === 3 ? 2.4 : phase === 2 ? 3.2 : 4.0;
    if (dd > 5) { V.x += Math.cos(a) * sp * dt; V.z += Math.sin(a) * sp * dt; }
    if (dd < 2.6 && this.player.health.damage(C.FIRE_DMG)) { this._dmgFlash(); this.player.health.scare(2); Audio3.play(pick(['voland_hit_1', 'voland_hit_2']), { vol: 1 }); }
    // бросаемые предметы на дорожках
    this._bossThrowSpawn = (this._bossThrowSpawn || 0) - dt;
    if (this._bossThrowSpawn <= 0 && this.movables.filter(m => m.throwable && !m.held).length < 6) { this._bossThrowSpawn = rnd(5, 9); const r = pick(Object.values(this.R).filter(r => r.type === 'hall' || r.type === 'room')); const m = { kind: 'book', throwable: true, mesh: this._box('th', .3, .3, .3, 0, 0, 0, this.extra.book, false), x: r.x + rnd(1, r.w - 1), z: r.z + rnd(1, r.d - 1), y: (r.f - 1) * FLOORH + .2, vx: 0, vz: 0, mass: 1, fallen: false, f: r.f, size: .3 }; m.mesh.position.set(m.x, m.y, m.z); m.mesh.isPickable = true; m.mesh.metadata = { movable: m }; this.movables.push(m); Audio3.play('item_fly', { pos: m, vol: .4 }); }
  },
  _fireball(V, p) {
    const y = (V.f - 1) * FLOORH + 2.2;
    const m = B.MeshBuilder.CreateSphere('fb', { diameter: .5, segments: 10 }, this.scene); m.material = this.extra.fire; m.position.set(V.x, y, V.z);
    const a = Math.atan2(p.z - V.z, p.x - V.x) + rnd(-.12, .12);
    const fly = Audio3.play(pick(['projectile_fly_1', 'projectile_fly_2', 'projectile_fly_3']), { pos: { x: V.x, y, z: V.z, f: V.f }, vol: .9, loop: true });
    this.projectiles.push({ kind: 'fire', mesh: m, x: V.x, y, z: V.z, vx: Math.cos(a) * 12, vy: 0, vz: Math.sin(a) * 12, life: 4, fly, f: V.f });
  },
  _projUpdate(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) { const pr = this.projectiles[i];
      pr.x += pr.vx * dt; pr.z += pr.vz * dt; pr.life -= dt;
      if (pr.kind === 'throw') { pr.vy -= 9.8 * dt; pr.y += pr.vy * dt; const fy = (pr.f - 1) * FLOORH + .2; if (pr.y <= fy) { pr.y = fy; pr.vy = 0; pr.vx *= .4; pr.vz *= .4; if (Math.hypot(pr.vx, pr.vz) < .3) { Audio3.stop(pr.fly, .2); if (pr.mov) { pr.mov.x = pr.x; pr.mov.z = pr.z; pr.mov.mesh.position.set(pr.x, pr.y, pr.z); } this.projectiles.splice(i, 1); continue; } } }
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      const V = this.voland;
      if (pr.kind === 'throw' && V.mode === 'boss' && V.f === pr.f && d2(pr.x, pr.z, V.x, V.z) < 2.2) { V.hp = Math.max(0, V.hp - C.THROW_DMG); Audio3.play(pick(['voland_hit_1', 'voland_hit_2']), { pos: V, vol: 1 }); Audio3.stop(pr.fly, .2); pr.mesh.setEnabled(false); if (pr.mov) pr.mov.held = false; this.projectiles.splice(i, 1); if (V.hp <= 0) this._bossDefeated(); continue; }
      if (pr.kind === 'fire' && pr.f === this.camPos.f && d2(pr.x, pr.z, this.camPos.x, this.camPos.z) < 1.8) { if (this.player.health.damage(C.FIRE_DMG)) { this._dmgFlash(); this.player.health.scare(1); } Audio3.play(pick(['projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4']), { pos: pr, vol: 1 }); pr.mesh.setEnabled(false); Audio3.stop(pr.fly, .1); this.projectiles.splice(i, 1); continue; }
      if (pr.life <= 0 || !this.roomAt(pr.x, pr.z, pr.f)) { if (pr.kind === 'fire') Audio3.play(pick(['projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4']), { pos: pr, vol: .9 }); Audio3.stop(pr.fly, .15); pr.mesh.setEnabled(false); this.projectiles.splice(i, 1); }
    }
  },
  _bossDefeated() {
    const V = this.voland; V.mode = 'dead'; Mu.stop(.8);
    Audio3.play('boss_defeated', { vol: 1 });
    let s = 1; const spin = setInterval(() => { s -= .05; V.mesh.scaling.setAll(Math.max(.01, s)); V.mesh.rotation.y += .5; if (s <= .05) { clearInterval(spin); V.mesh.setEnabled(false); } }, 50);
    this.stats.boss = true;
    setTimeout(() => { Audio3.play('key_appear', { vol: 1 }); const X = this.extra; const m = this._box('ek', .34, .06, .14, 0, 0, 0, X.gold, false); m.position.set(V.x, (V.f - 1) * FLOORH + .3, V.z); m.isPickable = true; const pk = { type: 'exitKey', x: V.x, z: V.z, f: V.f, y: (V.f - 1) * FLOORH + .8, vy: 0, bounces: 0, rest: false, spin: 0, mesh: m, got: false }; m.metadata = { pickup: pk }; this.pickups.push(pk); this._toast('Ключ от выхода появился!'); }, 1200);
  },
  _screamer() { const el = this.hud.stream; el.style.display = 'flex'; el.style.opacity = '1'; Audio3.play(pick(['scary_2', 'scary_6', 'scary_9']), { vol: 1 }); this.player.health.scare(2); this.shake = 1; setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.style.display = 'none', 400); }, 600); },
  _dmgFlash() { this._dmgF = .85; },
  _lightning() { const ws = this.windows.filter(w => w.f === this.camPos.f); const w = ws.length ? pick(ws) : pick(this.windows); if (!w) return; w.mesh.material.emissiveColor = new B.Color3(.95, .97, 1); this.amb.intensity = 1.4; if (this._pipe) this._pipe.imageProcessing.exposure = 1.8; setTimeout(() => { w.mesh.material.emissiveColor = new B.Color3(.1, .14, .3); this.amb.intensity = .5; if (this._pipe) this._pipe.imageProcessing.exposure = 1.08; }, 180); setTimeout(() => Audio3.play('storm_' + rndI(1, 9), { pos: { x: w.x, y: (w.f - 1) * FLOORH + 2.4, z: w.z, f: w.f }, vol: 1 }), 200 + d2(w.x, w.z, this.camPos.x, this.camPos.z) * 40); },

  // ---------- вход / показ ----------
  async _enterWorld() {
    clearInterval(this._hintTimer);
    const load = this._loadEls.root; load.classList.add('gone'); await new Promise(r => setTimeout(r, 620)); load.remove();
    if (this._loaderTick) { this._loadScene.onBeforeRenderObservable.remove(this._loaderTick); this._loaderTick = null; }
    this._tunnel.forEach(t => t.m.dispose()); this._lglow?.dispose(); this._loadScene.dispose();
    this.player = { x: this.R['zal'].x + this.R['zal'].w / 2, z: this.R['zal'].z + this.R['zal'].d - 3, floor: 1, health: new Health(), inv: {}, alive: true, bob: 0, distAcc: 0 };
    this.cam.position.set(this.player.x, EYE, this.player.z);
    this.cam.rotation.set(0, Math.PI, 0);
    this.state = 'on'; this.mode = 'intro'; this._introT = 0; this.running = true;
    this._last = performance.now();
    this._loopObs = this.scene.onBeforeRenderObservable.add(() => this._tick());
    Mu.play('mansion_show', .85);
    this._toast(this.mobile ? 'Показ особняка...' : 'Показ особняка...');
  },
  _intro(dt) {
    this._introT += dt; const t = this._introT, cam = this.cam;
    const r1 = this.R['r107'], r2 = this.R['r108'], hall = this.R['zal'];
    const views = [
      { t: 0, r: r1, orbit: .9 }, { t: 2.2, r: r2, orbit: -.9 },
      { t: 4.5, r: hall, orbit: .6, hi: 1.4 }, { t: 6.5, r: hall, orbit: -.6, hi: 1.8 },
      { t: 8.7, fp: true }, { t: 11, unlock: true }
    ];
    let i = 0; while (i < views.length - 1 && t >= views[i + 1].t) i++;
    const v = views[i];
    if (v.fp || v.unlock) { const p = this.player; cam.position.set(p.x, EYE, p.z); cam.rotation.set(0, Math.PI, 0); }
    else { const seg = views[i + 1].t - v.t; const k = clamp((t - v.t) / seg, 0, 1); const ang = v.orbit * k; const cx = v.r.x + v.r.w / 2, cz = v.r.z + v.r.d / 2; cam.position.set(cx + Math.cos(ang) * v.r.w * .3, (v.r.f - 1) * FLOORH + 2.2 + (v.hi || 0), cz + Math.sin(ang) * v.r.d * .3); cam.rotation.set(.12, Math.atan2(cx - cam.position.x, cz - cam.position.z) + Math.PI, 0); }
    if (i === 0 && t < .05) this._roomName(r1.name);
    if (Math.abs(t - 2.2) < dt) this._roomName(r2.name);
    if (Math.abs(t - 4.5) < dt) this._roomName(hall.name);
    if (Math.abs(t - 6.5) < dt) this._roomName(hall.name);
    if (v.unlock && !this._unlocked) { this._unlocked = true; this.mode = 'play'; this.hud.root.classList.add('playing'); Mu.stop(.8); Mu.play('start_theme', .85); Audio3.loop('noise', { x: this.player.x, y: EYE, z: this.player.z, f: 1 }, .3, 'amb'); this._startT = C.START_TIMER; this._toast('1 минута тишины... Потом придёт ОН'); }
  },

  // ---------- цикл ----------
  _tick() {
    if (!this.running || !this.cam) return;
    const now = performance.now(); const dt = Math.min(.05, (now - this._last) / 1000); this._last = now;
    if (this.paused) return;
    try {
      if (this.mode === 'intro') this._intro(dt);
      else if (this.mode === 'play') this._play(dt);
      else if (this.mode === 'dead') this._deathTick(dt);
      else if (this.mode === 'won') this._winTick(dt);
      this._doorsAnim(dt); this._pickupsPhys(dt); this._movPhys(dt); this._projUpdate(dt);
      if (this.mode === 'play') this._volandUpdate(dt);
      this._camera(dt); this._hud(dt);
    } catch (e) { L('tick', 'ошибка кадра', ['_tick()'], e, 'error'); }
  },
  _doorsAnim(dt) { for (const [, d] of this.doors) { d.angle = lerp(d.angle, d.target, dt * 5); d.panel.rotation.y = d.angle; d.panel.checkCollisions = Math.abs(d.angle) < .35 && !d.open; } for (const c of this.containers) if (c.opened && c.openAngle < 1) c.openAngle = Math.min(1, c.openAngle + dt * 3); },
  _pickupsPhys(dt) {
    for (const pk of this.pickups) { if (pk.got) continue;
      if (!pk.rest) { pk.vy -= 9.8 * dt; pk.y += pk.vy * dt; const fy = (pk.f - 1) * FLOORH + .12; if (pk.y <= fy) { pk.y = fy; pk.vy *= -.45; pk.bounces++; if (pk.keyId) { if (pk.bounces === 1) Audio3.play('key_drop_1', { pos: pk, vol: .8 }); if (pk.bounces === 2) Audio3.play('key_drop_2', { pos: pk, vol: .7 }); } if (pk.heart && pk.bounces >= 3 + rndI(0, 2)) { pk.rest = true; pk.vy = 0; } if (!pk.heart && pk.bounces >= 2) { pk.rest = true; pk.vy = 0; } if (Math.abs(pk.vy) < .5) { pk.rest = true; pk.vy = 0; } } }
      else pk.spin += dt * 2;
      pk.mesh.position.set(pk.x, pk.y, pk.z); pk.mesh.rotation.y = pk.spin;
      if (pk.rest && !pk.got && pk.f === this.camPos.f && d2(pk.x, pk.z, this.camPos.x, this.camPos.z) < 1.1) this._collect(pk);
    }
  },
  _movPhys(dt) {
    for (const m of this.movables) { if (m.held) continue;
      m.x += m.vx * dt; m.z += m.vz * dt; m.vx *= Math.exp(-dt * 3.2); m.vz *= Math.exp(-dt * 3.2);
      const r = this.roomAt(m.x, m.z, m.f); if (!r) { m.x -= m.vx * dt * 2; m.z -= m.vz * dt * 2; m.vx *= -.4; m.vz *= -.4; }
      if (m.f === this.camPos.f) { const dd = d2(m.x, m.z, this.camPos.x, this.camPos.z); if (dd < m.size + .5 && !m.fallen) { const push = (this.player.health.running ? 3.4 : 1.8) / m.mass; m.vx += (m.x - this.camPos.x) / (dd || 1) * push; m.vz += (m.z - this.camPos.z) / (dd || 1) * push; if (push > 1.2 / m.mass * 2) this._knock(m); } }
      m.mesh.position.x = m.x; m.mesh.position.z = m.z;
    }
  },
  _camera(dt) {
    const p = this.player; if (!p) return;
    const y = (p.floor - 1) * FLOORH + (this.flags.crouch ? EYE_CROUCH : EYE) + Math.sin(p.bob) * .035;
    if (this.mode === 'dead') { this._deathT += dt; const k = clamp(this._deathT / C.DEATH.fall, 0, 1); this.cam.position.set(p.x, lerp(y, (p.floor - 1) * FLOORH + .4, k * k), p.z); this.cam.rotation.set(0, this.look.yaw, k * Math.PI / 2); this.camPos = { x: p.x, y: this.cam.position.y, z: p.z, f: p.floor }; return; }
    if (this.mode !== 'intro') { this.cam.position.set(p.x, y, p.z); this.cam.rotation.set(this.look.pitch, this.look.yaw, this._shakeRot || 0); }
    this.camPos = { x: this.cam.position.x, y: this.cam.position.y, z: this.cam.position.z, f: p.floor };
    this.flash.position.copyFrom(this.cam.position);
    const dir = new B.Vector3(Math.sin(this.look.yaw) * Math.cos(this.look.pitch), -Math.sin(this.look.pitch), Math.cos(this.look.yaw) * Math.cos(this.look.pitch));
    this.flash.direction.copyFrom(dir);
    this.flash.intensity = this.flags.flash ? 3.4 + (this.bursting ? this.flashCharge * .5 : 0) : 0;
  },
  _play(dt) {
    const p = this.player, S = this.stats; S.time += dt;
    p.health.update(dt);
    // движение
    const k = this.keys, jv = this.touch.joyVec;
    let f = 0, s = 0;
    if (k['w'] || k['arrowup'] || k['ц']) f += 1; if (k['s'] || k['arrowdown'] || k['ы']) f -= 1;
    if (k['d'] || k['arrowright'] || k['в']) s += 1; if (k['a'] || k['arrowleft'] || k['ф']) s -= 1;
    if (Math.abs(jv.y) > .15) f -= jv.y; if (Math.abs(jv.x) > .15) s += jv.x;
    const len0 = Math.hypot(f, s); if (len0 > 1) { f /= len0; s /= len0; }
    const sp = C.WALK * p.health.speed(this.flags.crouch) * dt;
    const fx = Math.sin(this.look.yaw), fz = Math.cos(this.look.yaw), rx = Math.cos(this.look.yaw), rz = -Math.sin(this.look.yaw);
    const vx = (fx * f + rx * s) * sp, vz = (fz * f + rz * s) * sp;
    if (this.canStand(p.x + vx, p.z, p.floor)) p.x += vx;
    if (this.canStand(p.x, p.z + vz, p.floor)) p.z += vz;
    const moved = Math.hypot(vx, vz);
    if (moved > .0001) { p.distAcc += moved; const stride = p.health.running ? 1.9 : this.flags.crouch ? 1.5 : 1.5; if (p.distAcc >= stride) { p.distAcc = 0; const r = this.roomAt(p.x, p.z, p.floor); const kind = r ? (r.type === 'lux' ? 'carpet' : (r.type === 'toilet' || r.type === 'stairs' || r.type === 'attic' || r.type === 'stone') ? 'stone' : r.type === 'balcony' ? 'wood' : 'floor') : 'wood'; Audio3.step(kind, { x: p.x, y: this.camPos.y, z: p.z, f: p.floor }, this.flags.crouch ? .12 : p.health.running ? .6 : .42); if (!this.flags.crouch) this.noise(p.x, p.z, p.health.running ? 8 : 4, p.floor); } p.bob += dt * (p.health.running ? 14 : this.flags.crouch ? 5 : 9); }
    // лестницы
    const room = this.roomAt(p.x, p.z, p.floor);
    if (room && (room.up || room.down)) { const c = { x: room.x + room.w / 2, z: room.z + room.d / 2 }; if (d2(p.x, p.z, c.x, c.z) < 1.6 * S) { const to = room.up || room.down; const tr = this.R[to]; if (tr && tr.f !== p.floor && !(to === 'boss' && !p.inv?.k4f)) { p.floor = tr.f; p.x = tr.x + tr.w / 2; p.z = tr.z + tr.d / 2; this.cam.position.y = (tr.f - 1) * FLOORH + EYE; Audio3.step('wood', { x: p.x, y: this.camPos.y, z: p.z, f: p.floor }, .5); } } }
    // комната → баннер + амбиент
    if (room && room.id !== this._room) { this._room = room.id; this._roomName(room.name); this._ambience(room); }
    // таймер старта
    if (this._startT > 0 && !this.voland.spawned) { this._startT -= dt; if (this._startT <= 3 && !this._fadeWarn) { this._fadeWarn = true; Mu.stop(1.0); } if (this._startT <= 0) { Audio3.play('scary_1', { vol: 1 }); const far = this._farthest(p.floor); const V = this.voland; V.spawned = true; V.mesh.setEnabled(true); V.f = far.f; V.x = far.x; V.z = far.z; this._toast('Что-то вошло в особняк...'); } }
    // вспышка заряд / кулдаун
    if (this.bursting) { this.flashCharge = Math.min(C.FLASH_MAX, this.flashCharge + dt); this.hud.charge.querySelector('i').style.width = (this.flashCharge / C.FLASH_MAX * 100) + '%'; }
    if (this.flashCd > 0) { this.flashCd -= dt; this.hud.bBurst.classList.toggle('cool', this.flashCd > 0); this.hud.bBurst.querySelector('.g1-cd').style.height = (this.flashCd / C.FLASH_CD * 100) + '%'; if (this.flashCd <= 0) this.hud.bBurst.querySelector('.g1-cd').style.height = '0'; }
    // молнии / страшные
    this._lightT -= dt; if (this._lightT <= 0) { this._lightT = rnd(40, 60); this._lightning(); }
    this._scaryT -= dt; if (this._scaryT <= 0) { this._scaryT = rnd(30, 45); if (Math.random() < .4) this._screamer(); else Audio3.play('scary_' + rndI(2, 11), { pos: { x: p.x + rnd(-10, 10), y: this.camPos.y, z: p.z + rnd(-10, 10), f: p.floor }, vol: .7 }); }
    // мерцание ламп
    for (const c of (this._candles || [])) { const fl = 1 + Math.sin(performance.now() * .006 + c.ph) * .12 + Math.sin(performance.now() * .017 + c.ph * 2) * .07; c.pl.intensity = .9 * fl; c.fl.scaling.y = fl; }
    // цель
    const t = this._aim();
    this.hud.cross.classList.toggle('hot', !!t);
    this.hud.bAct.classList.toggle('ready', !!t);
    this.hud.bAct.style.opacity = t ? '1' : '.18';
    this.hud.crossLbl.textContent = t ? (t.door ? t.door.label : t.container ? 'Открыть' : t.pickup ? 'Поднять' : this.voland.mode === 'boss' ? (this.holding ? 'Бросить' : 'Взять') : 'Двинуть') : '';
    // тряска
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.8); this._shakeRot = Math.sin(performance.now() * .05) * .012 * this.shake; } else this._shakeRot = 0;
    // смерть
    if (p.health.hp <= 0 && p.alive) this._die();
  },
  _ambience(room) {
    Object.keys(Audio3.loops).forEach(key => { if (!key.endsWith('amb')) Audio3.stopLoop(key.split('@')[0] === key ? key : key); });
    if (room.type === 'hall') Audio3.loop('noise', { x: room.x + room.w / 2, y: (room.f - 1) * FLOORH + 1.5, z: room.z + room.d / 2, f: room.f }, .32, 'hall');
    if (room.id === 'zal') Audio3.loop('wind_hall_' + rndI(1, 4), { x: room.x + room.w / 2, y: (room.f - 1) * FLOORH + 2, z: room.z, f: room.f }, .4, 'wh');
    if ((room.win || []).length) { const w = this.windows.find(w => w.f === room.f && this.roomAt(w.x, w.z, room.f)?.id === room.id); if (w) Audio3.loop('wind_' + rndI(1, 4), { x: w.x, y: (room.f - 1) * FLOORH + 2.4, z: w.z, f: room.f }, .4, 'wr'); }
  },
  _hud(dt) {
    const p = this.player; if (!p) return;
    const hp = p.health.hp;
    const sc = (0.25 + 0.75 * clamp(hp / 100, 0, 1)) * (1 + Math.max(0, Math.sin(p.health.beat * Math.PI * 2)) * .1 * (p.health.pulse / 120));
    this.hud.hwrap.style.transform = `scale(${sc.toFixed(3)})`;
    this.hud.hnum.textContent = Math.max(0, Math.round(hp)) + ' HP';
    this.hud.root.classList.toggle('low', hp < 32);
    this.hud.dmg.style.opacity = String(clamp(this._dmgF || 0, 0, .85)); this._dmgF = Math.max(0, (this._dmgF || 0) - dt * 1.6);
    this.hud.bDlg.style.display = this.mode === 'dialogue' ? 'flex' : 'none';
    this._renderGb(dt);
  },
  _renderGb(dt) { const c = this.hud.gbScreen; if (!c) return; const x = c.getContext('2d'), W = c.width, H = c.height; x.clearRect(0, 0, W, H); x.fillStyle = '#9bbc0f'; x.fillRect(0, 0, W, H); x.fillStyle = '#0f380f'; x.font = 'bold 10px monospace'; const t = Math.floor(this.stats.time); x.fillText('TIME ' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'), 4, 12); x.fillText('DOORS ' + this.stats.doors + '/15', 4, 26); x.fillText('COINS ' + this.stats.coins, 4, 40); x.fillText('KEYS ' + this.stats.keys, 4, 54); x.fillText('FLOOR ' + this.camPos.f, 4, 68); const V = this.voland; if (V.spawned && V.f === this.camPos.f) { const rx = W - 24, ry = H - 24; x.strokeStyle = 'rgba(15,56,15,.5)'; x.beginPath(); x.arc(rx, ry, 18, 0, 7); x.stroke(); const dx = V.x - this.camPos.x, dz = V.z - this.camPos.z; const d = Math.hypot(dx, dz); if (d < 26) { x.fillStyle = '#7a0e14'; x.beginPath(); x.arc(rx + dx / 26 * 16, ry + dz / 26 * 16, 3, 0, 7); x.fill(); } x.fillStyle = '#0f380f'; x.beginPath(); x.arc(rx, ry, 2, 0, 7); x.fill(); } if (this._gbMsgT > 0) { this._gbMsgT -= dt; const a = clamp(this._gbMsgT / .6, 0, 1); x.fillStyle = `rgba(5,19,12,${.85 * a})`; x.fillRect(0, H - 16, W, 16); x.fillStyle = `rgba(255,201,77,${a})`; x.font = '800 9px monospace'; x.fillText((this._gbMsg || '').slice(0, 24), 4, H - 5); } },
  _gbPing(t) { this._gbMsg = t; this._gbMsgT = 2.6; Audio3.play('gameboy_message', { vol: .6 }); },

  // ---------- смерть / победа ----------
  _die() { if (this.over || this.mode === 'dead') return; this.over = true; this.mode = 'dead'; this._deathT = 0; this.player.alive = false; Mu.stop(.4); Audio3.setEffectsMul?.(.3); if (Audio3.sfxBus) Audio3.sfxBus.gain.setTargetAtTime(.3, Audio3.ctx.currentTime, .3); setTimeout(() => { Mu.play('lose_theme', 1); this.hud.lose.style.backgroundImage = `url('${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}')`; this.hud.lose.style.display = 'block'; requestAnimationFrame(() => this.hud.lose.style.opacity = '1'); this.container.style.transition = `filter ${C.DEATH.gray}s ease`; this.container.style.filter = 'grayscale(1) brightness(.55) contrast(1.1)'; }, C.DEATH.music * 1000); },
  _deathTick(dt) { const t = this._deathT; const dur = Audio3.dur('lose_theme') || 3; const fadeAt = C.DEATH.music + Math.max(1.5, dur - C.DEATH.fadeDur); if (!this._fd && t >= fadeAt) { this._fd = 1; this.hud.fade.style.opacity = '1'; } if (!this._rs && t >= fadeAt + C.DEATH.fadeDur) { this._rs = 1; this._results(false); } },
  _win() { if (this.over || this.mode === 'won') return; this.over = true; this.mode = 'won'; this._winT = 0; Mu.play('win_theme', 1); },
  _winTick(dt) { this._winT += dt; if (!this._fd2 && this._winT >= C.WIN.fadeStart) { this._fd2 = 1; this.hud.fade.style.opacity = '1'; } if (!this._rs && this._winT >= C.WIN.fadeStart + C.WIN.fadeDur) { this._rs = 1; this._results(true); } },
  _results(won) { const el = this.hud.res; el.style.display = 'flex'; const h = el.querySelector('h2'); h.textContent = won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'; h.style.color = won ? '#5BE584' : '#c81f2e'; const rs = el.querySelectorAll('.rs'); const t = Math.floor(this.stats.time); rs[0].textContent = 'Двери открыты: ' + this.stats.doors + '/15'; rs[1].textContent = 'Монеты: ' + this.stats.coins; rs[2].textContent = 'Ключи: ' + this.stats.keys; rs[3].textContent = 'Время: ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); rs[4].textContent = 'Воланд побеждён: ' + (this.stats.boss ? 'Да' : 'Нет'); Mu.stop(.5); Mu.play(won ? 'win_results' : 'lose_results', .85); },
  _togglePause() { if (this.over) return; this._pause(!this.paused); },
  _pause(on) { this.paused = on; Audio3.setPaused(on); const m = this.hud.modal; if (!on) { m.classList.remove('on'); this._last = performance.now(); return; } try { document.exitPointerLock?.(); } catch (e) {} this.hud.mcard.innerHTML = `<h2>Пауза</h2><p class="g1-sub">Цикличные звуки тише, короткие — заморожены.</p><div class="g1-stats"><span>Время<b>${this._fmt(this.stats.time)}</b></span><span>Двери<b>${this.stats.doors}/15</b></span><span>HP<b>${Math.round(this.player.health.hp)}</b></span></div><div class="g1-mbtns"><button class="g1-mb primary" id="g1-resume">Продолжить</button><button class="g1-mb ghost" id="g1-exit">В меню</button></div>`; m.classList.add('on'); this.hud.mcard.querySelector('#g1-resume').onclick = () => this._pause(false); this.hud.mcard.querySelector('#g1-exit').onclick = () => this._exit(); },
  _fmt(t) { return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0'); },
  async _exit() { const mp = import('./menu.js').catch(e => { L('exit', 'menu.js не загружен', [], e, 'error'); return null; }); await this.leave(); const mod = await mp; if (mod?.Menu) await mod.Menu.start('title'); },
  async leave() { this.running = false; this.over = true; Audio3.stopAll(); try { document.exitPointerLock?.(); } catch (e) {} clearInterval(this._hintTimer); if (this._loopObs && this.scene) this.scene.onBeforeRenderObservable.remove(this._loopObs); if (this._onResize) removeEventListener('resize', this._onResize); for (const [ev, fn, t] of this._listeners) { try { (t || document).removeEventListener(ev, fn); } catch (e) {} } this._listeners = []; this._bound = false; try { this._pipe?.dispose(); this._glow?.dispose(); this._shadow?.dispose(); this._dust?.dispose(); this.scene?.dispose(); this.engine?.stopRenderLoop(); this.engine?.dispose(); } catch (e) {} this.engine = null; this.scene = null; this.cam = null; this.hud = null; this.mats = {}; this.doors.clear(); this.pickups = []; this.movables = []; this.projectiles = []; this.containers = []; this.walls = []; if (this.container) { this.container.innerHTML = ''; this.container.style.filter = ''; } L('leave', 'игра выгружена', ['Game1.leave()']); },

  _css() { return `
.g1-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',system-ui,sans-serif;color:#f0e7d5;--ix:16px;--iy:14px;--btn:64px;--joy:130px;--gbw:240px;--gbout:50px;--gbouty:50px;--hbw:120px;transition:opacity .5s}
.g1-hud button{pointer-events:auto;font-family:inherit}
.g1-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,transparent 46%,rgba(4,2,8,.62) 100%)}
.g1-dmg{position:absolute;inset:0;opacity:0;transition:opacity .12s;background:radial-gradient(ellipse at 50% 50%,transparent 34%,rgba(200,31,46,.72) 100%)}
.g1-hud.low .g1-vig{background:radial-gradient(ellipse at 50% 50%,transparent 30%,rgba(120,10,20,.72) 100%);animation:g1p 1.1s ease-in-out infinite}
@keyframes g1p{0%,100%{opacity:.75}50%{opacity:1}}
.g1-room{position:absolute;top:calc(var(--iy) + env(safe-area-inset-top));left:var(--ix);font-size:clamp(14px,3vmin,22px);font-weight:900;opacity:0;text-shadow:0 2px 10px #000,0 0 18px rgba(217,164,65,.4)}
.g1-pausebtn{position:absolute;top:calc(var(--iy) + env(safe-area-inset-top));left:50%;transform:translateX(-50%)}
.g1-mute{position:absolute;top:calc(var(--iy) + env(safe-area-inset-top));right:var(--ix)}
.g1-icon{width:38px;height:38px;border-radius:11px;cursor:pointer;font-size:14px;font-weight:800;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.36);color:#f4d488;backdrop-filter:blur(8px)}
.g1-mute.off{color:#ff4a52;border-color:rgba(255,74,82,.5)}
.g1-health{position:absolute;left:var(--ix);top:calc(var(--iy) + 44px + env(safe-area-inset-top));width:var(--hbw);aspect-ratio:1/1;filter:drop-shadow(0 6px 18px rgba(0,0,0,.75))}
.g1-health__bg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.g1-health__fgwrap{position:absolute;inset:0;transform-origin:50% 52%}
.g1-health__fg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.g1-health__fgwrap.noimg{background:linear-gradient(160deg,#ff4a52,#c81f2e);border-radius:50%}
.g1-health__num{position:absolute;left:50%;bottom:-18px;transform:translateX(-50%);font-size:clamp(11px,2vmin,15px);font-weight:900;text-shadow:0 2px 8px #000;white-space:nowrap}
.g1-gb{position:absolute;right:calc(-1 * var(--gbout));bottom:calc(-1 * var(--gbouty));width:var(--gbw);aspect-ratio:420/620;transform:rotate(-7deg);filter:drop-shadow(-10px -6px 26px rgba(0,0,0,.8))}
.g1-gb__img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.g1-gb__screen{position:absolute;border-radius:4px;box-shadow:0 0 18px rgba(91,229,132,.4),inset 0 0 12px rgba(0,0,0,.6);image-rendering:pixelated}
.g1-cross{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:56px;height:56px}
.g1-cross__dot{position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:#f0e7d5;box-shadow:0 0 6px rgba(0,0,0,.9);transition:.2s}
.g1-cross__ring{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px;border-radius:50%;border:2px solid rgba(240,231,213,.34);opacity:0;transform:scale(.55);transition:.24s cubic-bezier(.22,.9,.24,1)}
.g1-cross.hot .g1-cross__ring{opacity:1;transform:scale(1);border-color:#5BE584;box-shadow:0 0 14px rgba(91,229,132,.6);animation:g1r 1.5s ease-in-out infinite}
.g1-cross.hot .g1-cross__dot{background:#5BE584;width:7px;height:7px;margin:-3.5px;box-shadow:0 0 10px rgba(91,229,132,.9)}
@keyframes g1r{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
.g1-cross__lbl{position:absolute;left:50%;top:calc(50% + 26px);transform:translateX(-50%);font-size:11.5px;font-weight:700;color:#5BE584;white-space:nowrap;text-shadow:0 2px 8px #000;opacity:0;transition:.2s}
.g1-cross.hot .g1-cross__lbl{opacity:1}
.g1-touch{display:none}
.g1-hud.is-mobile .g1-touch{display:block}
.g1-hud:not(.playing) .g1-touch{opacity:0;pointer-events:none}
.g1-look{position:absolute;right:0;top:0;width:62%;height:100%;pointer-events:auto;touch-action:none}
.g1-joy{position:absolute;left:var(--ix);bottom:calc(var(--iy) + 14px);width:var(--joy);height:var(--joy);pointer-events:auto;touch-action:none}
.g1-joy__base{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 50% 45%,rgba(240,231,213,.1),rgba(10,7,16,.42) 70%);border:2px solid rgba(217,164,65,.34)}
.g1-joy__knob{position:absolute;left:50%;top:50%;width:42%;height:42%;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.5),rgba(217,164,65,.32) 60%,rgba(20,14,26,.7));border:1.5px solid rgba(240,231,213,.6)}
.g1-btn{position:absolute;width:var(--btn);height:var(--btn);border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 42% 34%,rgba(255,255,255,.14),rgba(14,10,22,.5) 72%);border:2px solid rgba(240,231,213,.3);color:#f0e7d5;backdrop-filter:blur(8px);transition:transform .14s,border-color .2s,box-shadow .2s,opacity .3s;touch-action:none;overflow:hidden}
.g1-btn span{font-size:calc(var(--btn) * .4);line-height:1}
.g1-btn.down{transform:scale(.9)}
.g1-btn.on{border-color:#d9a441;box-shadow:0 0 22px rgba(217,164,65,.6)}
.g1-btn.cool{opacity:.45}
.g1-btn--act{right:calc(var(--ix) + var(--btn) + 14px);bottom:calc(var(--iy) + var(--gbw) * .55 + 12px);opacity:.18}
.g1-btn--act.ready{opacity:1;border-color:#5BE584;box-shadow:0 0 22px rgba(91,229,132,.5)}
.g1-btn--dlg{right:var(--ix);bottom:calc(var(--iy) + var(--gbw) * .55 + var(--btn) * 2 + 40px);display:none}
.g1-btn--flash{right:var(--ix);bottom:calc(var(--iy) + var(--gbw) * .55 + var(--btn) + 26px)}
.g1-btn--crouch{right:calc(var(--ix) + var(--btn) + 14px);bottom:calc(var(--iy) + var(--gbw) * .55 + var(--btn) + 26px)}
.g1-btn--run{right:var(--ix);bottom:calc(var(--iy) + var(--gbw) * .55 + 12px)}
.g1-btn--burst{right:calc(var(--ix) + var(--btn) * 2 + 28px);bottom:calc(var(--iy) + var(--gbw) * .55 + 12px)}
.g1-cd{position:absolute;left:0;bottom:0;width:100%;height:0;background:rgba(0,0,0,.55);pointer-events:none}
.g1-charge{position:absolute;left:50%;top:58%;transform:translateX(-50%);width:180px;height:10px;border-radius:6px;background:rgba(0,0,0,.55);border:1px solid #d9a441;display:none}
.g1-charge i{display:block;height:100%;width:0;background:linear-gradient(90deg,#f4d488,#fff);border-radius:6px}
.g1-dlgbox{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);width:min(92%,640px);background:rgba(10,7,16,.92);border:2px solid #d9a441;border-radius:12px;padding:14px 18px;display:none;z-index:60}
.g1-dlgbox .who{color:#f4d488;font-weight:900;font-size:14px;margin-bottom:6px}
.g1-dlgbox .txt{font-size:15px;line-height:1.45;min-height:44px}
.g1-toast{position:absolute;left:50%;top:calc(var(--iy) + 52px);transform:translate(-50%,-8px);padding:8px 16px;border-radius:999px;font-size:12px;font-weight:700;opacity:0;transition:.26s;background:rgba(12,9,18,.86);border:1px solid rgba(217,164,65,.5);color:#f4d488;backdrop-filter:blur(8px);max-width:80vw;text-align:center}
.g1-toast.on{opacity:1;transform:translate(-50%,0)}
.g1-stream{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:70;opacity:0;transition:opacity .3s}
.g1-stream img{width:100vw;height:auto}
.g1-lose{position:absolute;inset:0;display:none;z-index:71;background:#000 center/100% auto no-repeat;opacity:0;transition:opacity .6s}
.g1-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:72;transition:opacity 1.5s}
.g1-white{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:73}
.g1-res{position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:10px;background:rgba(5,4,7,.97);z-index:80;pointer-events:auto}
.g1-res h2{font-size:38px;letter-spacing:3px;margin:0}
.g1-res .rs{font-size:16px;color:#ccc}
.g1-mbtns{display:flex;gap:10px;margin-top:12px}
.g1-mb{height:46px;padding:0 26px;border-radius:12px;cursor:pointer;font-size:14px;font-weight:800;color:#f0e7d5;background:linear-gradient(160deg,rgba(255,255,255,.1),rgba(255,255,255,.03));border:1px solid rgba(240,231,213,.28)}
.g1-mb.primary{background:linear-gradient(160deg,#ff4a52,#c81f2e 55%,#7a0f18)}
.g1-mb.ghost{background:transparent;color:#a2937c}
.g1-modal{position:absolute;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(4,3,9,.82);backdrop-filter:blur(9px);pointer-events:auto}
.g1-modal.on{display:flex}
.g1-modal__card{width:min(94vw,440px);padding:24px;border-radius:20px;text-align:center;background:linear-gradient(160deg,rgba(34,22,48,.96),rgba(13,10,20,.98));border:1px solid rgba(217,164,65,.4)}
.g1-modal__card h2{font-size:22px;font-weight:900;margin:0 0 8px}
.g1-sub{font-size:12.5px;color:#a2937c;margin-bottom:16px}
.g1-stats{display:flex;gap:8px;justify-content:center;margin-bottom:18px;flex-wrap:wrap}
.g1-stats span{flex:1;min-width:88px;padding:9px 6px;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:#a2937c}
.g1-stats b{display:block;margin-top:4px;font-size:16px;color:#f0e7d5;text-transform:none}
.g1-load{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;pointer-events:auto;background:radial-gradient(ellipse at 50% 45%,rgba(20,10,32,.55),rgba(5,4,10,.92) 72%);transition:opacity .6s}
.g1-load.gone{opacity:0;pointer-events:none}
.g1-load__grain{position:absolute;inset:0;opacity:.14;mix-blend-mode:overlay;background-image:repeating-conic-gradient(rgba(255,255,255,.07) 0% 25%,rgba(0,0,0,.07) 0% 50%);background-size:3px 3px}
.g1-load__box{position:relative;width:min(92vw,560px);padding:26px;border-radius:20px;text-align:center;background:linear-gradient(160deg,rgba(30,20,44,.86),rgba(12,9,18,.92));border:1px solid rgba(217,164,65,.34);box-shadow:0 30px 80px rgba(0,0,0,.7)}
.g1-load__title{font-size:clamp(20px,4.4vw,32px);font-weight:900;letter-spacing:.06em;background:linear-gradient(96deg,#f0e7d5,#f4d488 42%,#ff4a52);-webkit-background-clip:text;background-clip:text;color:transparent}
.g1-load__sub{font-size:10.5px;letter-spacing:.22em;text-transform:uppercase;color:#a2937c;margin-top:6px}
.g1-load__stage{margin-top:18px;font-size:12.5px;font-weight:700;color:#f4d488;min-height:18px}
.g1-load__bar{margin-top:10px;height:8px;border-radius:8px;background:rgba(255,255,255,.07);overflow:hidden;border:1px solid rgba(255,255,255,.08)}
.g1-load__bar i{display:block;height:100%;width:0%;border-radius:8px;background:linear-gradient(90deg,#c81f2e,#d9a441 60%,#5BE584);transition:width .18s;box-shadow:0 0 16px rgba(217,164,65,.5)}
.g1-load__meta{display:flex;justify-content:space-between;margin-top:9px;font-size:11px;color:#a2937c;font-variant-numeric:tabular-nums}
.g1-load__hint{margin-top:16px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);font-size:11.5px;color:rgba(240,231,213,.62);line-height:1.5;min-height:34px}
@media (prefers-reduced-motion:reduce){.g1-cross.hot .g1-cross__ring,.g1-hud.low .g1-vig{animation:none}}
`; }
};
const GB_SCREEN = { x: 0.196, y: 0.243, w: 0.604, h: 0.352 };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
window.Game1 = Game1;
export default Game1;
