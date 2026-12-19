// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ (полный сюжетный цикл).
// Сюжет: показ особняка → 1 мин «Начало» → Воланд в дальней точке → цепь из
// 16 дверей (1 открыта, 15 заперты, ключи цепочкой) + 8 доп. дверей (1-4
// открыты, остальные глухие без ключа) → ключ 4 этажа после 15-й двери →
// 4 этаж: диалог (boss_talk + king_dialog_1..3) → засасывание в картину
// (suck_loop + boss_portal) → особняк глухо заперт, boss_search → Воланд-босс
// (фазы boss_phase_3/2/1 по HP, огненные шары projectile_*, броски throw/
// item_fly/voland_hit) → boss_defeated + key_appear → выход: 3 этапа
// door_unlock_1(цепь рвётся)→2(цепь исчезает)→3(короткий щелчок) по длительности
// аудио → door_open_1 → белый свет → результаты (win_results).
// Смерть: падение камеры на пол (90°, не сквозь), grayscale 1.5с, lose_theme,
// Good night 4:3 по горизонтали, фейд = длительность lose_theme − 1.5с →
// lose_results.
// Интерфейс: ✋ действие и 💬 диалог (появляются плавно по контексту), 🔦 фонарь,
// 🧎 присед, 🏃 бег, ⚡ вспышка (зажать до 10с, перезарядка 20с). Пылесоса НЕТ.
// Воланд: слух (шаги/бег/двери/лут/броски; присед бесшумен), ослепление вспышкой
// (2-5с забывает), память угла погони с проверкой за углом, проверка комнат,
// открывает/закрывает двери, скримеры, роняет предметы.
// Предметы: физика (вес, трение, опрокидывание, толкание), монеты/сердца/ключи
// НЕ исчезают и сохраняются до конца сессии.
// ============================================================================

let B = null; // ★ глобальный Babylon (фикс ReferenceError)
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
function loadScript(u) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = u; s.async = true; s.onload = () => res(u); s.onerror = () => { s.remove(); rej(new Error('fail ' + u)); }; document.head.appendChild(s); }); }
async function ensureBabylon() { if (window.BABYLON) return window.BABYLON; let last = null; for (const u of CDN) { try { await loadScript(u); if (window.BABYLON) return window.BABYLON; } catch (e) { last = e; } } throw new Error('Babylon.js недоступен: ' + (last && last.message)); }

// ==================== ЗВУКИ (id → url, фолбэк-загрузка, fail-кэш) ============
const SND = {
  mansion_show: './Звуки/Игра/Показ особняка.mp3', start_theme: './Звуки/Игра/Начало.opus',
  boss_search: './Звуки/Игра/Босс поиски.mp3', boss_portal: './Звуки/Игра/Босс портал.opus',
  boss_phase_1: './Звуки/Игра/Босс0-39.mp3', boss_phase_2: './Звуки/Игра/Босс40-69.mp3', boss_phase_3: './Звуки/Игра/Босс100-70.mp3',
  boss_talk: './Звуки/Игра/Разговор с боссом.opus', boss_defeated: './Звуки/Игра эффекты/Босс побеждён.mp3',
  suck_loop: './Звуки/Игра/Всасывание.mp3', danger: './Звуки/Игра/Опасность.mp3',
  chase: './Звуки/Воланд/Погоня.opus', voland_hit_1: './Звуки/Воланд/Воланд урон1.wav', voland_hit_2: './Звуки/Воланд/Воланд урон2.wav',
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
  floor_sink_1: './Звуки/Игра эффекты/Пол просел1.wav', floor_sink_2: './Звуки/Игра эффекты/Пол просел2.wav',
  king_dialog_1: './Звуки/Король БУ/Король БУ диалог1.wav', king_dialog_2: './Звуки/Король БУ/Король БУ диалог2.wav', king_dialog_3: './Звуки/Король БУ/Король Бу диалог3.wav',
  scary_1: './Звуки/Страшные звуки/1.mp3', scary_2: './Звуки/Страшные звуки/2.mp3', scary_3: './Звуки/Страшные звуки/3.mp3', scary_4: './Звуки/Страшные звуки/4.mp3', scary_5: './Звуки/Страшные звуки/5.mp3', scary_6: './Звуки/Страшные звуки/6.mp3', scary_7: './Звуки/Страшные звуки/7.mp3', scary_8: './Звуки/Страшные звуки/8.mp3', scary_9: './Звуки/Страшные звуки/9.mp3', scary_10: './Звуки/Страшные звуки/10.mp3', scary_11: './Звуки/Страшные звуки/11.mp3',
  gramophone: './Звуки/Игра/Грамафон.opus', radio_1: './Звуки/Радио/Радио1.opus', radio_2: './Звуки/Радио/Радио2.opus', radio_3: './Звуки/Радио/Радио3.opus', radio_4: './Звуки/Радио/Радио4.opus', radio_5: './Звуки/Радио/Радио5.opus',
  gameboy_message: './Звуки/GameBoy Horror/Сообщение.opus', message: './Звуки/Эффекты/Сообщение.wav',
  star: './Звуки/Игра/Звезда.opus'
};

const Sfx = {
  dec: new Map(), fail: new Set(),
  E: () => window.SoundsEngine,
  ctx() { const e = this.E(); return e?.ctx || null; },
  buf(id) { return this.E()?.loadedBuffers?.[id] || this.dec.get(id) || null; },
  async load(id) {
    if (this.buf(id) || this.fail.has(id)) return this.buf(id);
    const url = SND[id]; const c = this.ctx();
    if (!url || !c) { this.fail.add(id); return null; }
    try {
      const r = await fetch(url, { cache: 'force-cache' });
      if (!r.ok) { this.fail.add(id); return null; }
      const d = await c.decodeAudioData(await (await r.blob()).arrayBuffer());
      this.dec.set(id, d); return d;
    } catch (e) { this.fail.add(id); return null; }
  },
  dur(id) { const b = this.buf(id); return b ? b.duration : 0; },
  play(id, o = {}) {
    const e = this.E(); const c = this.ctx(); if (!c) return null;
    const b = this.buf(id);
    if (!b) { this.load(id).then(d => { if (d && o.retry !== false) this.play(id, Object.assign({}, o, { retry: false })); }); return null; }
    let vol = o.vol ?? 1;
    if (o.pos && Game1.player) {
      const p = Game1.player;
      const dd = d2(o.pos.x, o.pos.z, p.x, p.z) + ((o.pos.f ?? p.floor) !== p.floor ? 8 : 0);
      vol *= clamp(1 - dd / 22, 0.06, 1);
      const walls = Game1.wallsBetween ? Game1.wallsBetween(o.pos, p) : 0;
      for (let i = 0; i < walls; i++) vol *= 0.4;
    }
    const t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = b; src.loop = !!o.loop;
    if (o.rate) src.playbackRate.value = o.rate;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.fadeIn ?? 0.03));
    src.connect(g); g.connect(o.bus === 'music' ? e.masterMusic : e.masterEffects);
    try { src.start(); } catch (x) { return null; }
    const h = { src, g, id };
    if (o.onEnd) src.onended = () => { try { o.onEnd(); } catch (x) {} };
    return h;
  },
  stop(h, f = 0.3) {
    if (!h) return; const c = this.ctx(); if (!c) return;
    try {
      const t = c.currentTime;
      h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(Math.max(0.0001, h.g.gain.value), t);
      h.g.gain.linearRampToValueAtTime(0.0001, t + f); h.src.stop(t + f + 0.02);
    } catch (x) {}
  },
  heart(strong) {
    const c = this.ctx(); if (!c) return; const t = c.currentTime;
    [0, .17].forEach((d, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(62, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + .13);
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime((i ? .16 : .26) * (strong ? 1.4 : 1), t + d + .01);
      g.gain.exponentialRampToValueAtTime(.001, t + d + .16);
      o.connect(g); g.connect(this.E().masterEffects); o.start(t + d); o.stop(t + d + .2);
    });
  },
  step(kind, vol) {
    const ids = { wood: ['step_wood_1', 'step_wood_2'], carpet: ['step_carpet_1', 'step_carpet_2'], floor: ['step_floor_1', 'step_floor_2', 'step_floor_3'], stone: ['step_floor_1', 'step_floor_3'] }[kind] || ['step_wood_1', 'step_wood_2'];
    this._si = (this._si || 0) + 1;
    if (!this.play(ids[this._si % ids.length], { vol })) {
      const c = this.ctx(); if (!c) return; const t = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = kind === 'carpet' ? 140 : 220;
      g.gain.setValueAtTime(vol * .5, t); g.gain.exponentialRampToValueAtTime(.001, t + .08);
      o.connect(g); g.connect(this.E().masterEffects); o.start(t); o.stop(t + .09);
    }
  },
  flashCharge(level) { // нарастающий заряд вспышки
    const c = this.ctx(); if (!c || this._fc) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(120, c.currentTime);
    o.frequency.linearRampToValueAtTime(900, c.currentTime + 10);
    g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(0.12, c.currentTime + 0.4);
    o.connect(g); g.connect(this.E().masterEffects); o.start();
    this._fc = { o, g };
  },
  flashStop() { if (this._fc) { const c = this.ctx(); try { this._fc.g.gain.setTargetAtTime(0.0001, c.currentTime, .05); this._fc.o.stop(c.currentTime + .2); } catch (e) {} this._fc = null; } },
  flashBurst(power) {
    const c = this.ctx(); if (!c) return; const t = c.currentTime;
    const s = c.createBufferSource(); const n = Math.floor(c.sampleRate * .5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    s.buffer = b;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 800;
    const g = c.createGain(); g.gain.setValueAtTime(.2 + power * .5, t); g.gain.exponentialRampToValueAtTime(.001, t + .45);
    s.connect(f); f.connect(g); g.connect(this.E().masterEffects); s.start(t);
    this.play('flashlight_on', { vol: .8 });
  }
};

// ==================== МУЗЫКА (приоритеты) ====================
const Mu = {
  h: null, id: null, prio: 0,
  play(id, prio, vol = 1) {
    if (this.id === id && this.h) return true;
    if (prio < this.prio && this.id) return false;
    if (this.id && this.id !== id) this.stop(0.4);
    const h = Sfx.play(id, { loop: true, vol, bus: 'music', fadeIn: 0.6 });
    if (!h) { Sfx.load(id).then(d => { if (d && !this.id && Game1.state === 'play') this.play(id, prio, vol); }); return false; }
    this.h = h; this.id = id; this.prio = prio; return true;
  },
  stop(f = 0.4) { if (!this.h) return; Sfx.stop(this.h, f); this.h = null; this.id = null; this.prio = 0; }
};

// ==================== ЗДОРОВЬЕ / ПУЛЬС ====================
class Health {
  constructor() { this.hp = 100; this.cap = 100; this.pulse = 65; this.target = 65; this.fear = 0; this.fearT = 0; this.regenAcc = 0; this.beat = 0; this.invuln = 0; this.speedMul = 1; this.speedT = 0; this.stamina = 100; this.running = false; this.heartGain = 0; }
  update(dt) {
    this.pulse = lerp(this.pulse, this.target, dt * 1.6);
    if (this.fear > 0) { this.fearT -= dt; this.speedT += dt; this.speedMul = Math.max(.8, 1.25 - .03 * this.speedT); if (this.fearT <= 0) { this.fear = 0; this.target = 65; this.cap = 100; this.regenAcc = -10; } }
    else { this.speedMul = lerp(this.speedMul, 1, dt * 2.5); this.regenAcc += dt; if (this.pulse < 80 && this.regenAcc >= 2 && this.hp < this.cap) { this.regenAcc = 0; this.hp = Math.min(this.cap, this.hp + 1); Sfx.play('heal', { vol: .25 }); } }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running) { this.stamina = Math.max(0, this.stamina - 22 * dt); if (this.stamina <= 0) this.running = false; } else this.stamina = Math.min(100, this.stamina + 16 * dt);
    this.heartGain = lerp(this.heartGain, clamp((this.pulse - 80) / 60, 0, 1), dt * 1.4);
    this.beat += dt * this.pulse / 60;
    if (this.beat >= 1) { this.beat -= 1; if (this.heartGain > .05) Sfx.heart(this.pulse > 100); }
  }
  damage(a) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - a); this.invuln = 1.5; return true; }
  scare(l) { this.fear = l; this.fearT = 10; this.target = l === 2 ? 150 : 120; this.cap = l === 2 ? 50 : 80; this.hp = Math.min(this.hp, this.cap); this.speedMul = 1.25; this.speedT = 0; Sfx.play('heart_jump', { vol: .9 }); }
  speed() { return this.speedMul * (this.running && this.stamina > 0 ? 1.5 : 1); }
}

// ==================== КАРТА (по планам) ====================
const H = 3.2;
const ROOMS = {
  1: [
    { id: 'hall1', name: 'Главный холл', x: -6, z: -5, w: 12, d: 10, type: 'floor', win: ['n'] },
    { id: 'street', name: 'Улица', x: -6, z: -13, w: 12, d: 8, type: 'stone', win: ['n', 'w', 'e'], always: true },
    { id: 'r107', name: 'Номер 107', x: -14, z: -5, w: 8, d: 6, type: 'carpet', win: ['w'] },
    { id: 'r108', name: 'Номер 108', x: 6, z: -5, w: 8, d: 6, type: 'carpet', win: ['e'] },
    { id: 'r105', name: 'Люкс 105', x: -14, z: 1, w: 8, d: 4, type: 'carpet', win: ['w'] },
    { id: 'r106', name: 'Люкс 106', x: 6, z: 1, w: 8, d: 4, type: 'carpet', win: ['e'] },
    { id: 'r101', name: 'Номер 101', x: -14, z: 5, w: 8, d: 6, type: 'floor', win: ['s'] },
    { id: 'r102', name: 'Номер 102', x: 6, z: 5, w: 8, d: 6, type: 'floor', win: ['s'] },
    { id: 'r103', name: 'Номер 103', x: -6, z: 5, w: 6, d: 6, type: 'floor', win: ['s'] },
    { id: 'r104', name: 'Люкс 104', x: 0, z: 5, w: 6, d: 6, type: 'carpet', win: ['s'] },
    { id: 't1', name: 'Туалет 1', x: -6, z: -1, w: 3, d: 2, type: 'stone', always: true },
    { id: 't2', name: 'Туалет 2', x: 3, z: -1, w: 3, d: 2, type: 'stone', always: true },
    { id: 'st1', name: 'Лестница 1', x: 14, z: -2, w: 4, d: 6, type: 'wood', always: true, up: 'st2' }
  ],
  2: [
    { id: 'hall2', name: 'Холл 2 этажа', x: -6, z: -5, w: 12, d: 10, type: 'floor', win: ['n'] },
    { id: 'r202', name: 'Люкс 202', x: -14, z: -5, w: 8, d: 5, type: 'carpet', win: ['w'] },
    { id: 'r201', name: 'Люкс 201', x: 6, z: -5, w: 8, d: 5, type: 'carpet', win: ['e'] },
    { id: 'r203', name: 'Номер 203', x: -14, z: 0, w: 8, d: 5, type: 'floor', win: ['w'] },
    { id: 'r206', name: 'Номер 206', x: 6, z: 0, w: 8, d: 5, type: 'floor', win: ['e'] },
    { id: 'r204', name: 'Номер 204', x: -14, z: 5, w: 8, d: 6, type: 'floor', win: ['s'] },
    { id: 'r205', name: 'Люкс 205', x: -6, z: 5, w: 6, d: 6, type: 'carpet', win: ['s'] },
    { id: 'r207', name: 'Номер 207', x: 0, z: 5, w: 6, d: 6, type: 'floor', win: ['s'] },
    { id: 'r208', name: 'Люкс 208', x: 6, z: 5, w: 8, d: 6, type: 'carpet', win: ['s'] },
    { id: 'r209', name: 'Номер 209', x: 14, z: -5, w: 6, d: 8, type: 'floor', win: ['e'] },
    { id: 't3', name: 'Туалет 3', x: -6, z: -1, w: 3, d: 2, type: 'stone', always: true },
    { id: 'st2', name: 'Лестница 2', x: 14, z: 3, w: 4, d: 6, type: 'wood', always: true, up: 'st3', down: 'st1' }
  ],
  3: [
    { id: 'hall3', name: 'Холл 3 этажа', x: -6, z: -5, w: 12, d: 10, type: 'floor', win: ['n'] },
    { id: 'r301', name: 'Люкс 301', x: -14, z: -5, w: 8, d: 6, type: 'carpet', win: ['w'] },
    { id: 'r302', name: 'Люкс 302', x: 6, z: -5, w: 8, d: 6, type: 'carpet', win: ['e'] },
    { id: 'r303', name: 'Номер 303', x: -14, z: 1, w: 8, d: 5, type: 'floor', win: ['w'] },
    { id: 'r305', name: 'Номер 305', x: 6, z: 1, w: 8, d: 5, type: 'floor', win: ['e'] },
    { id: 'r304', name: 'Номер 304', x: -14, z: 6, w: 8, d: 5, type: 'floor', win: ['s'] },
    { id: 'r306', name: 'Номер 306', x: 6, z: 6, w: 8, d: 5, type: 'floor', win: ['s'] },
    { id: 'rest', name: 'Ресторан / Зал', x: -6, z: 5, w: 12, d: 6, type: 'floor', win: ['s'], always: true },
    { id: 'balc', name: 'Общий балкон', x: -6, z: -11, w: 12, d: 6, type: 'wood', win: ['n', 'w', 'e'], always: true },
    { id: 't4', name: 'Туалет 4', x: -3, z: -1, w: 3, d: 2, type: 'stone', always: true },
    { id: 'st3', name: 'Лестница 3', x: 14, z: -2, w: 4, d: 6, type: 'wood', always: true, down: 'st2' },
    { id: 'attic', name: 'Чердак', x: -3, z: -9, w: 6, d: 4, type: 'attic', always: true }
  ],
  4: [
    { id: 'boss', name: 'Зал картины', x: -8, z: -8, w: 16, d: 16, type: 'carpet', win: [] }
  ]
};
// Соединения: kind = main(цепь 16) | extra(8) | always | exit | floor4
const LINKS = [
  { a: 'hall1', b: 'r107', kind: 'main' }, { a: 'r107', b: 'r108', kind: 'main' }, { a: 'r108', b: 'r106', kind: 'main' },
  { a: 'r106', b: 'r102', kind: 'main' }, { a: 'r102', b: 'r101', kind: 'main' }, { a: 'r101', b: 'r105', kind: 'main' },
  { a: 'hall1', b: 'st1', kind: 'always' }, { a: 'st1', b: 'st2', kind: 'always' },
  { a: 'st2', b: 'r201', kind: 'main' }, { a: 'r201', b: 'r206', kind: 'main' }, { a: 'r206', b: 'r207', kind: 'main' },
  { a: 'r207', b: 'r205', kind: 'main' }, { a: 'r205', b: 'r204', kind: 'main' }, { a: 'r204', b: 'r203', kind: 'main' },
  { a: 'r203', b: 'r202', kind: 'main' }, { a: 'st2', b: 'st3', kind: 'always' },
  { a: 'st3', b: 'r301', kind: 'main' }, { a: 'r301', b: 'r303', kind: 'main' }, { a: 'r303', b: 'r304', kind: 'main' },
  { a: 'hall1', b: 'r105', kind: 'extra' }, { a: 'r103', b: 'r102', kind: 'extra' }, { a: 'r104', b: 'r103', kind: 'extra' },
  { a: 'r104', b: 'r108', kind: 'extra' }, { a: 'r209', b: 'r208', kind: 'extra' }, { a: 'r208', b: 'r207', kind: 'extra' },
  { a: 'r302', b: 'r305', kind: 'extra' }, { a: 'r305', b: 'r306', kind: 'extra' },
  { a: 'hall1', b: 't1', kind: 'always' }, { a: 'hall1', b: 't2', kind: 'always' }, { a: 'hall2', b: 't3', kind: 'always' },
  { a: 'hall3', b: 't4', kind: 'always' }, { a: 'hall3', b: 'rest', kind: 'always' }, { a: 'hall3', b: 'balc', kind: 'always' },
  { a: 'hall3', b: 'st3', kind: 'always' }, { a: 'hall3', b: 'attic', kind: 'always' },
  { a: 'street', b: 'hall1', kind: 'exit' }, { a: 'attic', b: 'boss', kind: 'floor4' }
];

// ==================== ГЕНЕРАТОР СЦЕНАРИЯ (солвабельность) ====================
function genScenario() {
  const main = LINKS.filter(l => l.kind === 'main');      // 19 → берём 16
  const chain = main.slice(0, 16);
  const extras = LINKS.filter(l => l.kind === 'extra');
  const initiallyOpen = rndI(0, chain.length - 1);        // 1 дверь открыта изначально
  const doors = {};
  chain.forEach((l, i) => { doors[l.a + '|' + l.b] = { kind: 'main', idx: i, locked: i !== initiallyOpen, open: i === initiallyOpen, openable: true, key: i === initiallyOpen ? null : 'k' + i }; });
  const extraOpenCount = rndI(1, 4);
  const extraOpenIdx = new Set();
  while (extraOpenIdx.size < extraOpenCount) extraOpenIdx.add(rndI(0, extras.length - 1));
  extras.forEach((l, i) => { doors[l.a + '|' + l.b] = { kind: 'extra', idx: i, locked: !extraOpenIdx.has(i), open: extraOpenIdx.has(i), openable: true, key: extraOpenIdx.has(i) ? null : 'x' + i }; });
  // ключи цепи: ключ двери i гарантированно в комнате ДО неё (roomA цепи i-1 / стартовая)
  const keyRooms = {};
  for (let i = 0; i < chain.length; i++) {
    if (i === initiallyOpen) continue;
    const prevRoom = i === 0 ? 'hall1' : (chain[i - 1].b === chain[i].a ? chain[i - 1].b : chain[i - 1].a);
    keyRooms['k' + i] = prevRoom;
  }
  // бонус-ключи доп. дверей: столовая(r105? ресторан rest)/улица 30%, туалет 10%
  const bonusRooms = [];
  if (Math.random() < .3) bonusRooms.push('rest');
  if (Math.random() < .3) bonusRooms.push('street');
  if (Math.random() < .1) bonusRooms.push(pick(['t1', 't2', 't3', 't4']));
  extras.forEach((l, i) => { if (doors[l.a + '|' + l.b].locked) { const br = bonusRooms.pop(); if (br) keyRooms['x' + i] = br; else { doors[l.a + '|' + l.b].openable = false; doors[l.a + '|' + l.b].key = null; } } });
  // контейнеры и лут
  const containers = [];
  const lootRoll = () => {
    const r = Math.random();
    if (r < .20) return { type: 'none' };
    if (r < .45) return { type: 'coins', amount: rndI(10, 75) };
    if (r < .60) return { type: 'coins', amount: rndI(76, 150) };
    if (r < .85) return { type: 'heart', amount: pick([10, 20]) };
    return { type: 'heart', amount: 50 };
  };
  const roomById = id => { for (const f of Object.keys(ROOMS)) { const r = ROOMS[f].find(r => r.id === id); if (r) return { r, f: +f }; } return null; };
  const keyRoomSet = {};
  Object.entries(keyRooms).forEach(([kid, rid]) => { (keyRoomSet[rid] = keyRoomSet[rid] || []).push(kid); });
  for (const f of Object.keys(ROOMS)) for (const r of ROOMS[f]) {
    if (r.always && !['rest', 'street', 't1', 't2', 't3', 't4'].includes(r.id)) continue;
    const n = rndI(2, 4);
    for (let i = 0; i < n; i++) {
      const c = { room: r.id, floor: +f, type: pick(['wardrobe', 'drawer', 'vase', 'box', 'chest']), x: r.x + rnd(1, r.w - 1), z: r.z + rnd(1, r.d - 1), loot: lootRoll(), opened: false, key: null };
      containers.push(c);
    }
    if (keyRoomSet[r.id]) { const c = pick(containers.filter(c => c.room === r.id)); c.key = keyRoomSet[r.id].shift(); c.loot = { type: 'key' }; }
  }
  return { doors, chain, extras, initiallyOpen, keyRooms, containers, roomById };
}

// ==================== GAME1 ====================
export const Game1 = {
  state: 'off', player: null, scen: null, doors: new Map(), containers: [], pickups: [], movables: [], projectiles: [],
  voland: null, stats: { doors: 0, coins: 0, keys: 0, time: 0, bossDefeated: false },
  engine: null, scene: null, cam: null, canvas: null, container: null, mats: {},
  dialogue: null, exitStage: 0, exitUnlocked: false, holding: null,
  flashCharge: 0, flashCooldown: 0, noiseEvents: [],
  _listeners: [], _keys: {}, _jv: { x: 0, y: 0 }, _last: 0, _introT: 0, _deathT: 0, _winT: 0,
  _spawnTimer: 60, _volandGone: false, _sealAll: false, _started: false,

  async start(payload = {}) {
    if (this._started) return; this._started = true;
    this.profile = Object.assign({ difficulty: 'normal', quality: 'high', shake: .6, hints: true }, payload);
    this.container = $('game-container');
    if (!this.container) { this._started = false; return; }
    this.container.innerHTML = '';
    this.stats = { doors: 0, coins: 0, keys: 0, time: 0, bossDefeated: false };
    try {
      B = await ensureBabylon();
      window.SoundsEngine?.stopAll?.();
      Sfx.E()?.init?.();
      await this._preload();
      this._initScene();
      this.scen = genScenario();
      this._buildWorld();
      this._buildHUD();
      this._bindInput();
      this.player = { x: 0, z: 0, floor: 1, yaw: 0, pitch: 0, crouch: false, health: new Health(), alive: true, bob: 0, distAcc: 0 };
      this.voland = this._makeVoland();
      this.state = 'intro'; this._introT = 0;
      Mu.play('mansion_show', 1, 1);
      this._last = performance.now();
      this.engine.runRenderLoop(() => this._tick());
      L('start', 'игра запущена (сюжетный цикл)', ['Game1.start()']);
    } catch (e) {
      L('start-fail', 'ошибка запуска', ['Game1.start()'], e, 'error');
      this._fatal(e);
    }
  },
  async _preload() {
    const ids = Object.keys(SND);
    for (const id of ids) { if (!Sfx.buf(id)) await Sfx.load(id); }
  },
  _fatal(e) {
    if (!this.container) return;
    this.container.innerHTML = `<div style="position:absolute;inset:0;background:#0a0508;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:monospace;padding:20px;text-align:center;"><div style="font-size:20px;color:#c81f2e;margin-bottom:12px;">Не удалось запустить игру</div><div style="font-size:12px;color:#aaa;max-width:560px;">${(e && e.message) || e}</div><button id="g1-retry" style="margin-top:18px;padding:10px 24px;background:#800;border:2px solid #f00;color:#fff;border-radius:8px;cursor:pointer;">Повторить</button></div>`;
    $('g1-retry').onclick = () => { this.stop(); this.start(this.profile); };
  },

  _initScene() {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;background:#000;';
    this.container.appendChild(this.canvas);
    this.engine = new B.Engine(this.canvas, true, { stencil: true }, false);
    this.engine.setHardwareScalingLevel(this.profile.quality === 'low' ? 1.6 : this.profile.quality === 'high' ? .95 : 1.2);
    this.scene = new B.Scene(this.engine);
    this.scene.clearColor = new B.Color4(.02, .015, .035, 1);
    this.scene.fogMode = B.Scene.FOGMODE_EXP2; this.scene.fogDensity = .02; this.scene.fogColor = new B.Color3(.06, .05, .1);
    this.cam = new B.FreeCamera('cam', new B.Vector3(0, 1.6, 0), this.scene);
    this.cam.minZ = .05; this.cam.maxZ = 160; this.cam.fov = 1.15; this.cam.inputs.clear();
    this.scene.activeCamera = this.cam;
    this.amb = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), this.scene);
    this.amb.intensity = .7; this.amb.diffuse = new B.Color3(.62, .6, .78); this.amb.groundColor = new B.Color3(.2, .17, .26);
    this.flash = new B.SpotLight('flash', new B.Vector3(0, 0, 0), new B.Vector3(0, 0, 1), Math.PI / 3.4, 8, this.scene);
    this.flash.diffuse = new B.Color3(1, .96, .85); this.flash.intensity = 0; this.flash.range = 26;
    try { this.glow = new B.GlowLayer('gl', this.scene); this.glow.intensity = .7; } catch (e) {}
    const M = this.mats;
    const std = (n, hex, o = {}) => { const m = new B.StandardMaterial(n, this.scene); m.diffuseColor = B.Color3.FromHexString(hex); m.specularColor = new B.Color3(.1, .1, .12); if (o.emis) m.emissiveColor = B.Color3.FromHexString(o.emis); if (o.alpha != null) m.alpha = o.alpha; return m; };
    M.wall = std('wall', '#4a3a2e'); M.wall2 = std('wall2', '#5a4636'); M.floorW = std('fw', '#5a4632'); M.floorC = std('fc', '#6b1f2a'); M.floorS = std('fs', '#2e2e33');
    M.wood = std('wood', '#4a2f1d'); M.woodD = std('woodD', '#2e1c10'); M.gold = std('gold', '#caa24a', { emis: '#3a2c10', spec: .6 });
    M.cloth = std('cloth', '#7a1f24'); M.sheet = std('sheet', '#d8cdb8'); M.metal = std('metal', '#88888f', { spec: .7 });
    M.dark = std('dark', '#15121a'); M.lamp = std('lamp', '#ffe6b0', { emis: '#ff9a40' });
    M.vol = std('vol', '#141018', { emis: '#0a0810' }); M.volEye = std('ve', '#000', { emis: '#ff1414' });
    M.glass = std('glass', '#bcd8e8', { alpha: .34 }); M.sky = std('sky', '#1a2038', { emis: '#2a3458' });
    M.coin = std('coin', '#d9a441', { emis: '#8a6a1a', spec: .8 }); M.heart = std('heart', '#e02434', { emis: '#7a0e14' });
    M.fire = std('fire', '#ff6a00', { emis: '#ff3300' }); M.paint = std('paint', '#3a2a4a', { emis: '#140a1a' });
  },

  _box(n, w, h, d, x, y, z, m, coll = true, parent) {
    const b = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, this.scene);
    b.position.set(x, y, z); b.material = m; b.checkCollisions = coll; if (parent) b.parent = parent;
    return b;
  },
  _buildWorld() {
    const M = this.mats;
    this.walls = [];
    for (const f of Object.keys(ROOMS)) {
      const y = (f - 1) * 4;
      for (const r of ROOMS[f]) {
        const fm = r.type === 'carpet' ? M.floorC : r.type === 'stone' || r.type === 'attic' ? M.floorS : M.floorW;
        this._box('fl', r.w, .2, r.d, r.x + r.w / 2, y - .1, r.z + r.d / 2, fm, true);
        this._box('cl', r.w, .15, r.d, r.x + r.w / 2, y + H + .07, r.z + r.d / 2, M.wall2, false);
        // стены с проёмами под соединения
        const gaps = [];
        for (const l of LINKS) {
          if (l.a !== r.id && l.b !== r.id) continue;
          const o = ROOMS[+f].find(x => x.id === (l.a === r.id ? l.b : l.a)); if (!o) continue;
          const cx = clamp((Math.max(r.x, o.x) + Math.min(r.x + r.w, o.x + o.w)) / 2, r.x, r.x + r.w);
          const cz = clamp((Math.max(r.z, o.z) + Math.min(r.z + r.d, o.z + o.d)) / 2, r.z, r.z + r.d);
          const horiz = Math.abs(cx - r.x) < .01 || Math.abs(cx - (r.x + r.w)) < .01;
          gaps.push({ horiz, at: horiz ? cz : cx, w: 1.3, link: l });
        }
        const buildSide = (side) => {
          const horiz = side === 'n' || side === 's';
          const fixed = side === 'n' ? r.z : side === 's' ? r.z + r.d : side === 'w' ? r.x : r.x + r.w;
          const a0 = horiz ? r.x : r.z, a1 = horiz ? r.x + r.w : r.z + r.d;
          const gs = gaps.filter(g => g.horiz === horiz && Math.abs((horiz ? (side === 'n' || side === 's' ? fixed : 0) : fixed) - fixed) < .01).map(g => g.at).sort((p, q) => p - q);
          let cur = a0;
          const seg = (s0, s1) => {
            if (s1 - s0 < .05) return;
            const len = s1 - s0, c = (s0 + s1) / 2;
            this._box('w', horiz ? len : .25, H, horiz ? .25 : len, horiz ? c : fixed, y + H / 2, horiz ? fixed : c, r.type === 'hall' || r.type === 'floor' ? M.wall : M.wall2, true);
            this.walls.push(horiz ? { x0: s0, x1: s1, z: fixed, f: +f } : { x: fixed, z0: s0, z1: s1, f: +f });
          };
          for (const g of gs) { seg(cur, g - .65); cur = g + .65; }
          seg(cur, a1);
        };
        buildSide('n'); buildSide('s'); buildSide('w'); buildSide('e');
        for (const wn of (r.win || [])) {
          const wx = wn === 'w' ? r.x : wn === 'e' ? r.x + r.w : r.x + r.w / 2;
          const wz = wn === 'n' ? r.z : wn === 's' ? r.z + r.d : r.z + r.d / 2;
          const horiz = wn === 'n' || wn === 's';
          this._box('wf', horiz ? 1.4 : .16, 1.2, horiz ? .16 : 1.4, wx, y + 1.7, wz, M.woodD, false);
          const gl = this._box('wg', horiz ? 1.3 : .06, 1.1, horiz ? .06 : 1.3, wx, y + 1.7, wz, M.glass, false);
          const sky = this._box('sky', horiz ? 3 : .2, 2.4, horiz ? .2 : 3, wx + (wn === 'w' ? -1.6 : wn === 'e' ? 1.6 : 0), y + 1.7, wz + (wn === 'n' ? -1.6 : wn === 's' ? 1.6 : 0), M.sky, false);
          sky.isPickable = false;
          (this.windows = this.windows || []).push({ x: wx, z: wz, f: +f, mesh: sky, glass: gl });
        }
        // лампы
        const li = new B.PointLight('l' + r.id, new B.Vector3(r.x + r.w / 2, y + 2.6, r.z + r.d / 2), this.scene);
        li.diffuse = new B.Color3(1, .8, .55); li.intensity = .8; li.range = Math.max(r.w, r.d) * 1.2;
      }
    }
    // двери
    for (const l of LINKS) {
      if (l.kind === 'always') continue;
      const A = this.scen.roomById(l.a), Bb = this.scen.roomById(l.b);
      const cx = (Math.max(A.r.x, Bb.r.x) + Math.min(A.r.x + A.r.w, Bb.r.x + Bb.r.w)) / 2;
      const cz = (Math.max(A.r.z, Bb.r.z) + Math.min(A.r.z + A.r.d, Bb.r.z + Bb.r.d)) / 2;
      const horiz = Math.abs(A.r.x - Bb.r.x) > Math.abs(A.r.z - Bb.r.z);
      const st = this.scen.doors[l.a + '|' + l.b] || { locked: false, open: true, openable: true, key: null, kind: l.kind };
      const y = (A.f - 1) * 4;
      const hinge = new B.TransformNode('h' + l.a + l.b, this.scene); hinge.position.set(cx, y, cz);
      const panel = this._box('dp', horiz ? 1.2 : .1, 2.6, horiz ? .1 : 1.2, 0, 1.3, 0, M.woodD, true, hinge);
      panel.setPivotPoint(new B.Vector3(horiz ? -.6 : 0, 0, horiz ? 0 : -.6));
      panel.isPickable = true;
      const knob = this._box('dk', .07, .07, .07, horiz ? .5 : .08, 1.1, horiz ? .08 : .5, M.gold, false, hinge);
      knob.isPickable = true;
      const door = { id: l.a + '|' + l.b, kind: l.kind, horiz, x: cx, z: cz, f: A.f, hinge, panel, locked: st.locked, open: st.open, openable: st.openable !== false, key: st.key, angle: st.open ? -1.5 : 0, target: st.open ? -1.5 : 0, label: (l.kind === 'exit' ? 'Главная дверь' : l.kind === 'floor4' ? 'Дверь на 4 этаж' : 'Дверь: ' + Bb.r.name) };
      panel.metadata = { door }; knob.metadata = { door };
      this.doors.set(door.id, door);
    }
    // контейнеры
    for (const c of this.scen.containers) {
      const rr = this.scen.roomById(c.room); const y = (rr.f - 1) * 4;
      const g = new B.TransformNode('c' + Math.random(), this.scene); g.position.set(c.x, y, c.z);
      let mesh;
      if (c.type === 'wardrobe' || c.type === 'chest') { mesh = this._box('cb', 1.0, c.type === 'wardrobe' ? 2.0 : .6, .6, 0, c.type === 'wardrobe' ? 1 : .3, 0, M.wood, true, g); }
      else if (c.type === 'drawer') { mesh = this._box('cd', .6, .8, .5, 0, .4, 0, M.woodD, true, g); }
      else if (c.type === 'vase') { mesh = B.MeshBuilder.CreateCylinder('cv', { diameterTop: .25, diameterBottom: .4, height: .7, tessellation: 10 }, this.scene); mesh.material = M.cloth; mesh.position.y = .35; mesh.parent = g; }
      else { mesh = this._box('cx', .7, .5, .5, 0, .25, 0, M.woodD, true, g); }
      mesh.isPickable = true; mesh.metadata = { container: c };
      c.mesh = mesh; c.node = g; c.openAngle = 0;
      this.containers.push(c);
    }
    // подвижные предметы
    for (const f of Object.keys(ROOMS)) for (const r of ROOMS[f]) {
      const n = rndI(2, 4);
      for (let i = 0; i < n; i++) {
        const kind = pick(['chair', 'bottle', 'book', 'vase']);
        const y = (f - 1) * 4;
        const size = kind === 'chair' ? .5 : kind === 'vase' ? .35 : .25;
        const mesh = kind === 'bottle' ? B.MeshBuilder.CreateCylinder('mb', { diameter: .12, height: .35, tessellation: 8 }, this.scene)
          : kind === 'vase' ? B.MeshBuilder.CreateCylinder('mv', { diameterTop: .2, diameterBottom: .35, height: .5, tessellation: 10 }, this.scene)
            : this._box('mm', size, kind === 'chair' ? .9 : .12, size, 0, 0, 0, kind === 'book' ? M.cloth : M.wood, false);
        if (kind === 'bottle' || kind === 'vase') { mesh.material = kind === 'bottle' ? M.glass : M.cloth; }
        mesh.position.set(r.x + rnd(1, r.w - 1), y + (kind === 'chair' ? .45 : kind === 'vase' ? .25 : .18), r.z + rnd(1, r.d - 1));
        this.movables.push({ kind, mesh, x: mesh.position.x, z: mesh.position.z, y: mesh.position.y, vx: 0, vz: 0, vy: 0, mass: kind === 'chair' ? 8 : kind === 'vase' ? 3 : 1, fallen: false, floor: +f, size });
      }
    }
  },
  wallsBetween(a, b) {
    let n = 0;
    if (a.f !== b.f) return 2;
    for (const w of this.walls) {
      if (w.f !== a.f) continue;
      if (this._segCross(a.x, a.z, b.x, b.z, w)) n++;
    }
    return Math.min(n, 3);
  },
  _segCross(x1, z1, x2, z2, w) {
    const wx1 = w.x0 ?? w.x, wz1 = w.z0 ?? w.z, wx2 = w.x1 ?? w.x, wz2 = w.z1 ?? w.z;
    const d = (x2 - x1) * (wz2 - wz1) - (z2 - z1) * (wx2 - wx1); if (!d) return false;
    const t = ((wx1 - x1) * (wz2 - wz1) - (wz1 - z1) * (wx2 - wx1)) / d;
    const u = ((wx1 - x1) * (z2 - z1) - (wz1 - z1) * (x2 - x1)) / d;
    return t > 0 && t < 1 && u > 0 && u < 1;
  },
  roomAt(x, z, f) { const rs = ROOMS[f]; if (!rs) return null; return rs.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null; },
  canStand(x, z, f) {
    if (!this.roomAt(x, z, f)) return false;
    for (const [, d] of this.doors) {
      if (d.f !== f || d.open) continue;
      if (d2(d.x, d.z, x, z) < .8) return false;
    }
    return true;
  },

  // ==================== ВОЛАНД ====================
  _makeVoland() {
    const g = new B.TransformNode('voland', this.scene);
    const body = B.MeshBuilder.CreateCylinder('vb', { diameterTop: .6, diameterBottom: 1, height: 1.9, tessellation: 14 }, this.scene); body.material = this.mats.vol; body.position.y = .95; body.parent = g;
    const head = B.MeshBuilder.CreateSphere('vh', { diameter: .5, segments: 12 }, this.scene); head.material = this.mats.vol; head.position.y = 2.1; head.parent = g;
    const hat = B.MeshBuilder.CreateCylinder('vht', { diameter: .55, height: .5, tessellation: 12 }, this.scene); hat.material = this.mats.vol; hat.position.y = 2.5; hat.parent = g;
    const e1 = B.MeshBuilder.CreateSphere('ve1', { diameter: .1 }, this.scene); e1.material = this.mats.volEye; e1.position.set(-.12, 2.15, .22); e1.parent = g;
    const e2 = B.MeshBuilder.CreateSphere('ve2', { diameter: .1 }, this.scene); e2.material = this.mats.volEye; e2.position.set(.12, 2.15, .22); e2.parent = g;
    g.setEnabled(false);
    return { mesh: g, x: 0, z: 0, floor: 3, spawned: false, state: 'patrol', target: null, lastSeen: null, memT: 0, blindT: 0, hp: 100, mode: 'roam', fireT: 0, scareT: rnd(20, 40), dropT: rnd(8, 20), hearT: 0 };
  },
  _volandUpdate(dt) {
    const V = this.voland, p = this.player; if (!V.spawned) return;
    const y = (V.floor - 1) * 4;
    V.mesh.position.set(V.x, y + .05, V.z);
    V.mesh.rotation.y = Math.atan2(p.x - V.x, p.z - V.z);
    if (V.blindT > 0) { V.blindT -= dt; if (V.blindT <= 0 && V.state === 'blind') { V.state = 'patrol'; V.lastSeen = null; } return; }
    const dd = d2(V.x, V.z, p.x, p.z);
    const same = V.floor === p.floor;
    const sees = same && dd < 18 && this.wallsBetween({ x: V.x, z: V.z, f: V.floor }, p) === 0;
    if (V.mode === 'boss') { this._bossUpdate(dt, V, p, dd, sees); return; }
    switch (V.state) {
      case 'patrol': {
        if (!V.target || d2(V.x, V.z, V.target.x, V.target.z) < 1.2) {
          const r = pick(Object.values(ROOMS).flat().filter(r => !r.always));
          V.target = { x: r.x + r.w / 2, z: r.z + r.d / 2, f: +Object.keys(ROOMS).find(f => ROOMS[f].includes(r)) };
        }
        if (V.target.f !== V.floor) { V.floor = V.target.f; V.x = V.target.x; V.z = V.target.z; }
        const a = Math.atan2(V.target.z - V.z, V.target.x - V.x);
        V.x += Math.cos(a) * 1.4 * dt; V.z += Math.sin(a) * 1.4;
        // открывает/закрывает двери по пути
        V.hearT -= dt;
        for (const [, d] of this.doors) if (d.f === V.floor && d2(d.x, d.z, V.x, V.z) < 2 && d.openable) { d.open = !d.open; d.target = d.open ? -1.5 : 0; Sfx.play(d.open ? 'door_open_1' : 'door_close_1', { pos: { x: d.x, z: d.z, f: d.f }, vol: .6 }); }
        // слух: шум игрока
        for (let i = this.noiseEvents.length - 1; i >= 0; i--) {
          const n = this.noiseEvents[i];
          if (n.f === V.floor && d2(n.x, n.z, V.x, V.z) < n.r) { V.state = 'investigate'; V.target = { x: n.x, z: n.z, f: n.f }; this.noiseEvents.splice(i, 1); break; }
        }
        if (sees) { V.state = 'chase'; V.lastSeen = { x: p.x, z: p.z, f: p.floor }; Mu.play('chase', 3, .8); }
        break;
      }
      case 'investigate': {
        const a = Math.atan2(V.target.z - V.z, V.target.x - V.x);
        V.x += Math.cos(a) * 2 * dt; V.z += Math.sin(a) * 2 * dt;
        if (d2(V.x, V.z, V.target.x, V.target.z) < 1) { V.state = sees ? 'chase' : 'patrol'; if (sees) { V.lastSeen = { x: p.x, z: p.z, f: p.floor }; Mu.play('chase', 3, .8); } }
        if (sees) { V.state = 'chase'; V.lastSeen = { x: p.x, z: p.z, f: p.floor }; Mu.play('chase', 3, .8); }
        break;
      }
      case 'chase': {
        if (sees) { V.lastSeen = { x: p.x, z: p.z, f: p.floor }; V.memT = 0; }
        else V.memT += dt;
        const t = V.lastSeen || p;
        const a = Math.atan2(t.z - V.z, t.x - V.x);
        V.x += Math.cos(a) * 2.8 * dt; V.z += Math.sin(a) * 2.8 * dt;
        if (dd < 1.6 && p.health.invuln <= 0 && same) { if (p.health.damage(20)) { this._onDamage(); p.health.scare(2); Sfx.play(pick(['voland_hit_1', 'voland_hit_2']), { vol: 1 }); } }
        // дошёл до угла/последней точки — проверяет, нет ли игрока
        if (!sees && V.memT > 0 && d2(V.x, V.z, V.lastSeen.x, V.lastSeen.z) < 1.2) {
          V.memT += dt;
          if (V.memT > 3) { V.state = 'patrol'; V.lastSeen = null; Mu.stop(.6); }
        }
        // скримеры и роняние предметов
        V.scareT -= dt; if (V.scareT <= 0) { V.scareT = rnd(25, 45); if (dd < 10) this._screamer(); }
        V.dropT -= dt; if (V.dropT <= 0) { V.dropT = rnd(10, 20); this._volandDrop(V); }
        break;
      }
      case 'blind': break;
    }
  },
  _volandDrop(V) {
    const near = this.movables.filter(m => m.floor === V.floor && d2(m.x, m.z, V.x, V.z) < 3);
    if (near.length) { const m = pick(near); this._knock(m, rnd(-2, 2), rnd(-2, 2)); }
  },
  _knock(m, ix, iz) {
    m.vx += ix; m.vz += iz;
    if (!m.fallen && Math.hypot(ix, iz) > 1.5) { m.fallen = true; m.mesh.rotation.z = Math.PI / 2; m.mesh.position.y -= .2; Sfx.play(m.kind === 'vase' || m.kind === 'bottle' ? 'break_1' : pick(['crash', 'fall']), { pos: { x: m.x, z: m.z, f: m.floor }, vol: .8 }); }
    else Sfx.play('fall', { pos: { x: m.x, z: m.z, f: m.floor }, vol: .5 });
  },
  _screamer() {
    const el = $('g1-stream'); if (!el) return;
    el.style.display = 'flex'; Sfx.play(pick(['scary_2', 'scary_5', 'scary_9']), { vol: 1 });
    this.player.health.scare(2);
    setTimeout(() => { el.style.display = 'none'; }, 600);
  },
  blindVoland(power) {
    const V = this.voland, p = this.player;
    if (!V.spawned || V.mode === 'boss') return;
    if (V.floor === p.floor && d2(V.x, V.z, p.x, p.z) < 6 + power * 8) {
      V.state = 'blind'; V.blindT = rnd(2, 5); V.lastSeen = null;
      Mu.stop(.5);
      Sfx.play('storm_1', { vol: .6 });
      this._toast('Воланд ослеплён вспышкой!');
    }
  },

  // ==================== БОСС ====================
  _bossUpdate(dt, V, p, dd, sees) {
    if (V.hp <= 0) return;
    const phase = V.hp >= 70 ? 3 : V.hp >= 40 ? 2 : 1;
    if (V.phase !== phase) { V.phase = phase; Mu.play('boss_phase_' + phase, 4, .8); }
    V.fireT -= dt;
    if (sees && V.fireT <= 0) {
      V.fireT = phase === 3 ? 3.5 : phase === 2 ? 2.6 : 1.8;
      this._fireball(V, p);
    }
    const a = Math.atan2(p.z - V.z, p.x - V.x);
    const sp = phase === 3 ? 1.6 : phase === 2 ? 2.2 : 2.8;
    if (dd > 4) { V.x += Math.cos(a) * sp * dt; V.z += Math.sin(a) * sp * dt; }
    if (dd < 1.8 && p.health.invuln <= 0) { if (p.health.damage(18)) { this._onDamage(); p.health.scare(2); } }
  },
  _fireball(V, p) {
    const y = (V.floor - 1) * 4 + 1.6;
    const m = B.MeshBuilder.CreateSphere('fb', { diameter: .4, segments: 8 }, this.scene);
    m.material = this.mats.fire;
    m.position.set(V.x, y, V.z);
    const a = Math.atan2(p.z - V.z, p.x - V.x) + rnd(-.15, .15);
    const fly = Sfx.play(pick(['projectile_fly_1', 'projectile_fly_2', 'projectile_fly_3']), { pos: { x: V.x, z: V.z, f: V.floor }, vol: .9, loop: true });
    this.projectiles.push({ kind: 'fire', mesh: m, x: V.x, z: V.z, y, vx: Math.cos(a) * 9, vz: Math.sin(a) * 9, life: 4, fly, f: V.floor });
  },
  _throwAtVoland() {
    if (!this.holding) return;
    const p = this.player, V = this.voland;
    const h = this.holding; this.holding = null; h.mesh.setEnabled(false);
    Sfx.play('throw', { vol: .9 });
    const fly = Sfx.play('item_fly', { vol: .6, loop: true });
    const a = p.yaw;
    this.projectiles.push({ kind: 'throw', mesh: h.mesh, x: p.x, z: p.z, y: (p.floor - 1) * 4 + 1.4, vx: Math.sin(a) * 12, vz: Math.cos(a) * 12, life: 3, fly, f: p.floor, dmg: 12 });
    this.noise(p.x, p.z, 12, p.floor);
  },
  _projUpdate(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt; pr.z += pr.vz * dt; pr.life -= dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      const V = this.voland;
      if (pr.kind === 'throw' && V.mode === 'boss' && V.floor === pr.f && d2(pr.x, pr.z, V.x, V.z) < 1.4) {
        V.hp = Math.max(0, V.hp - pr.dmg);
        Sfx.play(pick(['voland_hit_1', 'voland_hit_2']), { pos: { x: V.x, z: V.z, f: V.floor }, vol: 1 });
        Sfx.stop(pr.fly, .2); pr.mesh.setEnabled(false); this.projectiles.splice(i, 1);
        if (V.hp <= 0) this._bossDefeated();
        continue;
      }
      if (pr.kind === 'fire' && pr.f === this.player.floor && d2(pr.x, pr.z, this.player.x, this.player.z) < 1.2) {
        if (this.player.health.damage(15)) { this._onDamage(); this.player.health.scare(1); }
        Sfx.play(pick(['projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4']), { pos: { x: pr.x, z: pr.z, f: pr.f }, vol: 1 });
        pr.mesh.setEnabled(false); Sfx.stop(pr.fly, .1); this.projectiles.splice(i, 1); continue;
      }
      if (pr.life <= 0 || !this.roomAt(pr.x, pr.z, pr.f)) {
        if (pr.kind === 'fire') Sfx.play(pick(['projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4']), { pos: { x: pr.x, z: pr.z, f: pr.f }, vol: .9 });
        Sfx.stop(pr.fly, .15); pr.mesh.setEnabled(false); this.projectiles.splice(i, 1);
      }
    }
  },
  _bossDefeated() {
    const V = this.voland;
    V.mode = 'dead'; Mu.stop(.8);
    Sfx.play('boss_defeated', { vol: 1 });
    let s = 1; const spin = setInterval(() => { s -= .05; V.mesh.scaling.setAll(Math.max(.01, s)); V.mesh.rotation.y += .5; if (s <= .05) { clearInterval(spin); V.mesh.setEnabled(false); } }, 50);
    this.stats.bossDefeated = true;
    setTimeout(() => {
      Sfx.play('key_appear', { vol: 1 });
      const k = { type: 'exitKey', x: V.x, z: V.z, floor: V.floor, y: (V.floor - 1) * 4 + .3, vy: 2, bounces: 0, mesh: null };
      const m = this._box('ek', .3, .05, .12, k.x, k.y, k.z, this.mats.gold, false);
      m.isPickable = true; m.metadata = { pickup: k }; k.mesh = m;
      this.pickups.push(k);
      this._toast('Ключ от выхода появился!');
    }, 1200);
  },

  // ==================== HUD ====================
  _buildHUD() {
    const st = document.createElement('style');
    st.textContent = `
#g1-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;transition:opacity .5s}
#g1-hud button{pointer-events:auto}
#g1-room{position:absolute;top:8px;left:14px;font-size:18px;font-weight:900;color:#fff;opacity:0;text-shadow:0 2px 8px #000}
#g1-pause{position:absolute;top:8px;left:50%;transform:translateX(-50%);width:42px;height:34px;border-radius:10px;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.4);color:#f4d488;font-size:15px}
#g1-heart{position:absolute;left:14px;top:38px;width:84px;height:84px}
#g1-heart svg{width:100%;height:100%}
#g1-heart .hbg{fill:#3a3a42}#g1-heart .hfl{fill:#e02434;transform-origin:50% 52%}
#g1-hp{position:absolute;left:16px;top:124px;color:#fff;font-size:12px;font-weight:800;text-shadow:0 1px 3px #000}
#g1-cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#fff;border-radius:50%;box-shadow:0 0 4px #000}
#g1-use{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border:2px solid #5BE584;border-radius:50%;opacity:0;transition:opacity .25s}
#g1-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s}
#g1-controls.on{opacity:1}
.gb1{position:absolute;width:62px;height:62px;border-radius:50%;background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:26px;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;transition:opacity .3s,transform .15s}
.gb1.held{background:rgba(150,40,40,.8);border-color:#f55}
.gb1.cool{opacity:.4}
#g1-joy{position:absolute;left:16px;bottom:16px;width:122px;height:122px;border-radius:50%;background:rgba(255,255,255,.05);border:2px solid rgba(255,120,120,.45);pointer-events:auto}
#g1-jn{position:absolute;left:50%;top:50%;width:52px;height:52px;border-radius:50%;background:rgba(200,40,50,.75);transform:translate(-50%,-50%)}
#g1-gb{position:absolute;right:8px;bottom:-92px;width:168px;height:230px;filter:drop-shadow(0 6px 16px rgba(0,0,0,.85))}
#g1-gb img{width:100%;height:100%;object-fit:contain}
#g1-gbc{position:absolute;left:12%;top:9%;width:76%;height:44%;background:#9bbc0f;border:2px solid #0f380f;border-radius:3px;image-rendering:pixelated}
#g1-dlg{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);width:min(92%,640px);background:rgba(10,7,16,.92);border:2px solid #d9a441;border-radius:12px;padding:14px 18px;display:none;z-index:60}
#g1-dlg .who{color:#f4d488;font-weight:900;font-size:14px;margin-bottom:6px}
#g1-dlg .txt{color:#f0e7d5;font-size:15px;line-height:1.45;min-height:42px}
#g1-bdlg{position:absolute;right:14px;bottom:14px;width:56px;height:56px;border-radius:50%;background:rgba(40,10,15,.7);border:2px solid #d9a441;color:#fff;font-size:24px;display:none;align-items:center;justify-content:center;pointer-events:auto;z-index:61}
#g1-stream{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:70}
#g1-stream img{width:100vw;height:auto}
#g1-lose{position:absolute;inset:0;display:none;z-index:71;background:#000 center/100% auto no-repeat;opacity:0;transition:opacity .6s}
#g1-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:72;transition:opacity 1.5s}
#g1-white{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:73;transition:opacity 2s}
#g1-res{position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:10px;background:rgba(5,4,7,.97);z-index:80;color:#fff;pointer-events:auto}
#g1-res h2{font-size:38px;letter-spacing:3px}#g1-res .rs{font-size:16px;color:#ccc}
#g1-res button{margin-top:12px;padding:12px 32px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font-family:inherit;font-size:15px;cursor:pointer}
#g1-dmg{position:absolute;inset:0;box-shadow:inset 0 0 90px rgba(200,0,0,0);transition:box-shadow .3s}
#g1-vig{position:absolute;inset:0;box-shadow:inset 0 0 140px rgba(0,0,0,.72)}
#g1-toast{position:absolute;left:50%;top:60px;transform:translateX(-50%);color:#f4d488;font-size:13px;font-weight:800;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .5s}
#g1-flashbar{position:absolute;left:50%;top:56%;transform:translateX(-50%);width:160px;height:8px;border-radius:6px;background:rgba(0,0,0,.55);border:1px solid #d9a441;display:none}
#g1-flashbar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#f4d488,#fff)}`;
    document.head.appendChild(st);
    const hud = document.createElement('div'); hud.id = 'g1-hud';
    hud.innerHTML = `
<div id="g1-room"></div><div id="g1-pause">❚❚</div>
<div id="g1-heart"><svg viewBox="0 0 100 92"><path class="hbg" d="M50 88C20 66 6 50 6 32 6 17 17 6 31 6c8 0 15 4 19 10 4-6 11-10 19-10 14 0 25 11 25 26 0 18-14 34-44 56z"/><path class="hfl" d="M50 88C20 66 6 50 6 32 6 17 17 6 31 6c8 0 15 4 19 10 4-6 11-10 19-10 14 0 25 11 25 26 0 18-14 34-44 56z"/></svg></div>
<div id="g1-hp">100 HP</div>
<div id="g1-cross"></div><div id="g1-use"></div><div id="g1-flashbar"><i></i></div>
<div id="g1-vig"></div><div id="g1-dmg"></div><div id="g1-toast"></div>
<div id="g1-controls">
  <div id="g1-joy"><div id="g1-jn"></div></div>
  <div class="gb1" id="b-act" style="right:96px;bottom:64px;opacity:.25">✋</div>
  <div class="gb1" id="b-fl" style="right:16px;bottom:150px">🔦</div>
  <div class="gb1" id="b-cr" style="right:16px;bottom:226px">🧎</div>
  <div class="gb1" id="b-run" style="right:96px;bottom:150px">🏃</div>
  <div class="gb1" id="b-flash" style="right:176px;bottom:150px">⚡</div>
</div>
<div id="g1-gb"><img src="${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}" onerror="this.style.display='none'"><canvas id="g1-gbc" width="140" height="88"></canvas></div>
<div id="g1-dlg"><div class="who">Воланд</div><div class="txt"></div></div>
<div id="g1-bdlg">💬</div>
<div id="g1-stream"><img src="${window.GameAssets?.voland_portrait || './Текстуры/Воланд/Воланд.png'}" onerror="this.style.display='none'"></div>
<div id="g1-lose"></div><div id="g1-fade"></div><div id="g1-white"></div>
<div id="g1-res"><h2></h2><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><button id="g1-resbtn">В меню</button></div>`;
    this.container.appendChild(hud);
    this.hud = hud;
    this.hfl = hud.querySelector('.hfl'); this.hpEl = $('g1-hp'); this.roomEl = $('g1-room');
    this.useEl = $('g1-use'); this.dmgEl = $('g1-dmg'); this.toastEl = $('g1-toast');
    this.dlgEl = $('g1-dlg'); this.dlgTxt = hud.querySelector('#g1-dlg .txt'); this.bdlg = $('g1-bdlg');
    this.flashbar = $('g1-flashbar'); this.flashfill = hud.querySelector('#g1-flashbar i');
    $('g1-pause').onclick = () => this._pause();
    $('g1-resbtn').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
  },
  _toast(t) { if (!this.toastEl) return; this.toastEl.textContent = t; this.toastEl.style.opacity = '1'; clearTimeout(this._tt); this._tt = setTimeout(() => this.toastEl.style.opacity = '0', 2600); },
  _showRoom(name) { const el = this.roomEl; if (!el) return; el.textContent = name; el.style.transition = 'opacity .75s'; el.style.opacity = '1'; clearTimeout(this._rnT); this._rnT = setTimeout(() => { el.style.transition = 'opacity 1.5s'; el.style.opacity = '0'; }, 2250); },

  // ==================== ВВОД ====================
  _bindInput() {
    const k = this._keys;
    const kd = e => { k[e.code] = true; if (this.state !== 'play' && this.state !== 'dialogue') return;
      if (e.code === 'KeyF') this._toggleFlash();
      if (e.code === 'KeyE' || e.code === 'Space') this._action();
      if (e.code === 'KeyQ') this._advanceDialogue();
      if (e.code === 'ShiftLeft') this.player.health.running = true;
      if (e.code === 'KeyC') this.player.crouch = !this.player.crouch;
    };
    const ku = e => { k[e.code] = false; if (e.code === 'ShiftLeft') this.player.health.running = false; };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    this._listeners.push(['keydown', kd], ['keyup', ku]);
    let drag = false, lx = 0, ly = 0;
    const mm = e => { if (this.state !== 'play') return;
      if (document.pointerLockElement === this.canvas) { this.player.yaw -= e.movementX * .0022; this.player.pitch = clamp(this.player.pitch - e.movementY * .0022, -1.45, 1.45); }
      else if (drag) { this.player.yaw -= (e.clientX - lx) * .004; this.player.pitch = clamp(this.player.pitch - (e.clientY - ly) * .004, -1.45, 1.45); lx = e.clientX; ly = e.clientY; } };
    const md = e => { if (this.state !== 'play') return; Sfx.E()?.ctx?.resume?.(); drag = true; lx = e.clientX; ly = e.clientY; if (!document.pointerLockElement) { try { this.canvas.requestPointerLock(); } catch (x) {} } };
    const mu = () => { drag = false; };
    document.addEventListener('mousemove', mm); document.addEventListener('mousedown', md); document.addEventListener('mouseup', mu);
    this._listeners.push(['mousemove', mm], ['mousedown', md], ['mouseup', mu]);
    const joy = $('g1-joy'), knob = $('g1-jn'); const jv = this._jv; let jid = null;
    joy.addEventListener('touchstart', e => { jid = e.changedTouches[0].identifier; }, { passive: true });
    joy.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) { const r = joy.getBoundingClientRect(); jv.x = clamp((t.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1); jv.y = clamp((t.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1); knob.style.transform = `translate(calc(-50% + ${jv.x * 30}px),calc(-50% + ${jv.y * 30}px))`; } }, { passive: true });
    joy.addEventListener('touchend', () => { jid = null; jv.x = jv.y = 0; knob.style.transform = 'translate(-50%,-50%)'; });
    let cid = null, cx = 0, cy = 0;
    this.canvas.addEventListener('touchstart', e => { Sfx.E()?.ctx?.resume?.(); if (cid === null) { const t = e.changedTouches[0]; cid = t.identifier; cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === cid && this.state === 'play') { this.player.yaw -= (t.clientX - cx) * .0045; this.player.pitch = clamp(this.player.pitch - (t.clientY - cy) * .0045, -1.45, 1.45); cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchend', () => { cid = null; });
    const bind = (id, down, up) => { const el = $(id); if (!el) return;
      el.addEventListener('touchstart', e => { e.preventDefault(); down(); }, { passive: false });
      el.addEventListener('mousedown', e => { e.preventDefault(); down(); });
      if (up) { el.addEventListener('touchend', up); el.addEventListener('mouseup', up); el.addEventListener('mouseleave', up); }
      else el.addEventListener('click', down);
    };
    bind('b-act', () => this._action());
    bind('b-fl', () => this._toggleFlash());
    bind('b-cr', () => { this.player.crouch = true; $('b-cr').classList.add('held'); }, () => { this.player.crouch = false; $('b-cr').classList.remove('held'); });
    bind('b-run', () => { this.player.health.running = true; $('b-run').classList.add('held'); }, () => { this.player.health.running = false; $('b-run').classList.remove('held'); });
    bind('b-flash', () => this._flashStart(), () => this._flashRelease());
    bind('bdlg', () => this._advanceDialogue());
  },
  _toggleFlash() { const p = this.player; p.flash = !p.flash; Sfx.play(p.flash ? 'flashlight_on' : 'flashlight_off', { vol: .7 }); },
  _flashStart() { if (this.flashCooldown > 0) return; this.flashCharging = true; this.flashCharge = 0; Sfx.flashCharge(); },
  _flashRelease() { if (!this.flashCharging) return; this.flashCharging = false; Sfx.flashStop();
    const power = clamp(this.flashCharge / 10, 0, 1);
    if (power > .1) { Sfx.flashBurst(power); this._whiteFlash(power); this.blindVoland(power); this.noise(this.player.x, this.player.z, 15, this.player.floor); }
    this.flashCharge = 0; this.flashCooldown = 20;
    if (this.flashbar) this.flashbar.style.display = 'none';
  },
  _whiteFlash(power) { const el = $('g1-white'); if (!el) return; el.style.transition = 'none'; el.style.opacity = String(.3 + power * .7); setTimeout(() => { el.style.transition = 'opacity 1s'; el.style.opacity = '0'; }, 60); },

  noise(x, z, r, f) { this.noiseEvents.push({ x, z, r, f, t: 0 }); if (this.noiseEvents.length > 24) this.noiseEvents.shift(); },

  // ==================== ДЕЙСТВИЕ ====================
  _action() {
    if (this.state !== 'play') return;
    const p = this.player;
    const tgt = this._aimTarget();
    if (!tgt) return;
    if (tgt.door) {
      const d = tgt.door;
      if (d.kind === 'exit') { this._exitInteract(d); return; }
      if (d.kind === 'floor4') {
        if (!this.stats.hasFloor4Key) { Sfx.play('door_locked_1', { pos: d, vol: .8 }); this._toast('Нужен ключ от 4 этажа'); return; }
        d.open = true; d.target = -1.5; Sfx.play('door_open_1', { pos: d, vol: .9 });
        setTimeout(() => this._enterFloor4(), 900);
        return;
      }
      if (!d.openable) { Sfx.play('door_locked_2', { pos: d, vol: .8 }); this._toast('Заперто наглухо'); return; }
      if (d.locked) {
        if (d.key && p.inv?.[d.key]) { d.locked = false; Sfx.play('door_unlock_1', { pos: d, vol: .9 }); Sfx.play('lock_open', { pos: d, vol: .8 }); this._toast('Отперто'); }
        else { Sfx.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: d, vol: .8 }); this._toast('Заперто. Нужен ключ'); this.noise(p.x, p.z, 8, p.floor); return; }
      }
      d.open = !d.open; d.target = d.open ? -1.5 : 0;
      Sfx.play(d.open ? 'door_open_1' : pick(['door_close_1', 'door_close_2']), { pos: d, vol: .8 });
      this.noise(p.x, p.z, 10, p.floor);
      if (d.open && d.kind === 'main' && !d.counted) { d.counted = true; this.stats.doors++; this._gbPing('ДВЕРИ ' + this.stats.doors + '/15');
        if (this.stats.doors >= 15) { this.stats.hasFloor4Key = true; Sfx.play('key_appear', { vol: 1 }); this._toast('Получен ключ от 4 этажа! Воланд исчез...'); this.voland.spawned = false; this.voland.mesh.setEnabled(false); Mu.stop(1); } }
      return;
    }
    if (tgt.container) { const c = tgt.container; if (!c.opened) { c.opened = true; c.openAngle = 0; Sfx.play('door_open_1', { pos: c, vol: .6 }); this.noise(p.x, p.z, 6, p.floor); this._spawnLoot(c); } else { Sfx.play('door_close_1', { pos: c, vol: .4 }); } return; }
    if (tgt.pickup) { const pk = tgt.pickup; this._collect(pk); return; }
    if (tgt.movable) { const m = tgt.movable;
      if (m.kind === 'chair' || m.kind === 'vase' || m.kind === 'bottle' || m.kind === 'book') {
        if (this.voland.mode === 'boss' && !this.holding) { this.holding = m; m.mesh.setParent(this.cam); m.mesh.position.set(.3, -.3, .8); this._toast('Поднято: ' + m.kind); return; }
        this._knock(m, Math.sin(p.yaw) * 2, Math.cos(p.yaw) * 2); this.noise(p.x, p.z, 8, p.floor);
      } return; }
  },
  _aimTarget() {
    const p = this.player; let best = null, bd = 2.4;
    for (const [, d] of this.doors) { if (d.f !== p.floor) continue; const dd = d2(d.x, d.z, p.x, p.z); if (dd < bd) { best = { door: d }; bd = dd; } }
    for (const c of this.containers) { if (c.floor !== p.floor) continue; const dd = d2(c.x, c.z, p.x, p.z); if (dd < bd) { best = { container: c }; bd = dd; } }
    for (const pk of this.pickups) { if (pk.collected || pk.floor !== p.floor) continue; const dd = d2(pk.x, pk.z, p.x, p.z); if (dd < Math.min(bd, 1.4)) { best = { pickup: pk }; bd = dd; } }
    for (const m of this.movables) { if (m.floor !== p.floor || m === this.holding) continue; const dd = d2(m.x, m.z, p.x, p.z); if (dd < Math.min(bd, 1.6)) { best = { movable: m }; bd = dd; } }
    return best;
  },
  _spawnLoot(c) {
    const y = (c.floor - 1) * 4;
    const spawnPickup = (type, amount) => {
      const m = type === 'coins' ? B.MeshBuilder.CreateCylinder('pk', { diameter: .22, height: .04, tessellation: 12 }, this.scene)
        : type === 'heart' ? B.MeshBuilder.CreateSphere('pk', { diameter: .3, segments: 8 }, this.scene)
          : this._box('pk', .3, .05, .12, 0, 0, 0, this.mats.gold, false);
      m.material = type === 'coins' ? this.mats.coin : type === 'heart' ? this.mats.heart : this.mats.gold;
      m.isPickable = true;
      const pk = { type, amount, x: c.x + rnd(-.3, .3), z: c.z + rnd(-.3, .3), floor: c.floor, y: y + .8, vy: 0, bounces: 0, rest: false, spin: 0, mesh: m, collected: false };
      m.metadata = { pickup: pk };
      this.pickups.push(pk);
      if (type === 'heart') Sfx.play('heart_jump', { pos: pk, vol: .7 });
      if (type === 'coins') Sfx.play('coin', { pos: pk, vol: .6 });
      if (type === 'key' || type === 'exitKey') Sfx.play('key_drop_1', { pos: pk, vol: .8 });
    };
    if (c.key) { spawnPickup(c.key === 'exitKey' ? 'exitKey' : 'key', c.key); this._toast('В контейнере ключ!'); }
    else if (c.loot.type === 'coins') spawnPickup('coins', c.loot.amount);
    else if (c.loot.type === 'heart') spawnPickup('heart', c.loot.amount);
    else this._toast('Пусто...');
  },
  _collect(pk) {
    pk.collected = true; pk.mesh.setEnabled(false);
    if (pk.type === 'coins') { this.stats.coins += pk.amount; Sfx.play('money', { vol: .8 }); this._gbPing('+' + pk.amount + ' МОНЕТ'); }
    else if (pk.type === 'heart') { this.player.health.hp = Math.min(this.player.health.cap, this.player.health.hp + pk.amount); Sfx.play('heal', { vol: .8 }); Sfx.play('heart_jump', { vol: .6 }); }
    else if (pk.type === 'key') { this.player.inv = this.player.inv || {}; this.player.inv[pk.amount] = true; this.stats.keys++; Sfx.play('key_take_1', { vol: .9 }); Sfx.play('keys_take', { vol: .7 }); this._gbPing('КЛЮЧ'); }
    else if (pk.type === 'exitKey') { this.player.inv = this.player.inv || {}; this.player.inv.exitKey = true; Sfx.play('key_exit_take_1', { vol: .9 }); Sfx.play('key_exit_take_2', { vol: .8 }); this._toast('Ключ от выхода! Беги к главной двери'); }
  },

  // ==================== ВЫХОД: 3 ЭТАПА ПО ДЛИТЕЛЬНОСТИ АУДИО ====================
  _exitInteract(d) {
    const p = this.player;
    if (!p.inv?.exitKey) { Sfx.play('door_locked_3', { pos: d, vol: .9 }); this._toast('Главная дверь заперта. Нужен ключ выхода'); return; }
    if (this.exitStage === 0 && !this._exitBusy) {
      this._exitBusy = true; this.exitStage = 1;
      const h1 = Sfx.play('door_unlock_1', { pos: d, vol: 1, onEnd: () => { // цепь рвётся
        this.exitStage = 2;
        Sfx.play('door_unlock_2', { pos: d, vol: 1, onEnd: () => { // цепь исчезает
          this.exitStage = 3;
          Sfx.play('door_unlock_3', { pos: d, vol: 1, onEnd: () => { this.exitUnlocked = true; this._exitBusy = false; this._toast('Дверь разблокирована — нажми ещё раз'); } });
        } });
      } });
      if (!h1) { this.exitStage = 3; this.exitUnlocked = true; this._exitBusy = false; }
      return;
    }
    if (this.exitUnlocked) {
      d.open = true; d.target = -1.5; Sfx.play('door_open_1', { pos: d, vol: 1 });
      const w = $('g1-white'); if (w) w.style.opacity = '1';
      Mu.stop(1);
      setTimeout(() => this._win(), 2200);
    }
  },

  // ==================== 4 ЭТАЖ / ДИАЛОГ / КАРТИНА ====================
  _enterFloor4() {
    const p = this.player;
    p.floor = 4; p.x = 0; p.z = 6;
    this._showRoom('Зал картины');
    Mu.stop(.5);
    const V = this.voland;
    V.mode = 'dialogue'; V.spawned = true; V.mesh.setEnabled(true); V.x = 0; V.z = -4; V.floor = 4;
    this.state = 'dialogue';
    Mu.play('boss_talk', 5, .9);
    this.dialogue = { i: 0, lines: [
      'Ты открыл все двери... Впечатляет, смертный.',
      'Но за этой картиной — мой настоящий дом.',
      'Загляни в неё. Если осмелишься.',
      'Ха-ха-ха... Добро пожаловать в ловушку!'
    ] };
    this._showDialogueLine();
  },
  _showDialogueLine() {
    const d = this.dialogue; if (!d) return;
    this.dlgEl.style.display = 'block'; this.bdlg.style.display = 'flex';
    this.dlgTxt.textContent = d.lines[d.i];
    Sfx.play('king_dialog_' + ((d.i % 3) + 1), { vol: .9 });
  },
  _advanceDialogue() {
    const d = this.dialogue; if (!d || this.state !== 'dialogue') return;
    d.i++;
    if (d.i >= d.lines.length) {
      this.dlgEl.style.display = 'none'; this.bdlg.style.display = 'none';
      Mu.stop(.6); this.dialogue = null;
      this._suckIntoPainting();
    } else this._showDialogueLine();
  },
  _suckIntoPainting() {
    this.state = 'cutscene';
    Mu.play('suck_loop', 4, 1);
    Sfx.play('boss_portal', { vol: 1 });
    let t = 0;
    const iv = setInterval(() => {
      t += .05;
      this.cam.fov = 1.15 - t * .3;
      this.cam.rotation.z = t * 2;
      if (t > 1.6) {
        clearInterval(iv);
        this.cam.fov = 1.15; this.cam.rotation.z = 0;
        Mu.stop(.8);
        this._afterPainting();
      }
    }, 50);
  },
  _afterPainting() {
    const p = this.player;
    p.floor = 1; p.x = 0; p.z = 0;
    this._sealAll = true;
    for (const [, d] of this.doors) { if (d.kind === 'main' || d.kind === 'extra') { d.openable = false; d.open = false; d.target = 0; d.locked = true; } }
    const V = this.voland;
    V.mode = 'boss'; V.spawned = true; V.mesh.setEnabled(true); V.hp = 100; V.phase = 0;
    V.floor = 1; V.x = 20; V.z = 20;
    this.state = 'play';
    Mu.play('boss_search', 2, .8);
    this._showRoom('Главный холл');
    this._toast('Воланд ждёт тебя. Бросай предметы (✋)!');
    // бросаемые предметы на дорожках
    for (let i = 0; i < 10; i++) {
      const m = this._box('th' + i, .25, .25, .25, rnd(-5, 5), .2, rnd(-4, 4), this.mats.wood, false);
      m.isPickable = true;
      const mv = { kind: 'book', mesh: m, x: m.position.x, z: m.position.z, y: .2, vx: 0, vz: 0, vy: 0, mass: 1, fallen: false, floor: 1, size: .25 };
      m.metadata = { movable: mv };
      this.movables.push(mv);
    }
  },

  // ==================== СМЕРТЬ / ПОБЕДА ====================
  _onDamage() { if (this.dmgEl) { this.dmgEl.style.boxShadow = 'inset 0 0 110px rgba(220,0,0,.85)'; setTimeout(() => this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)', 350); } Sfx.play('damage', { vol: .9 }); },
  _die() {
    if (this.state === 'dead') return;
    this.player.alive = false; this.state = 'dead'; this._deathT = 0;
    Mu.stop(.4);
    const lose = $('g1-lose'); if (lose) lose.style.backgroundImage = `url('${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}')`;
    setTimeout(() => {
      Mu.play('lose_theme', 6, 1);
      if (lose) { lose.style.display = 'block'; requestAnimationFrame(() => lose.style.opacity = '1'); }
      if (this.container) { this.container.style.transition = 'filter 1.5s ease'; this.container.style.filter = 'grayscale(1) brightness(.55)'; }
    }, 800);
    const dur = Sfx.dur('lose_theme') || 3;
    const fadeAt = 0.8 + Math.max(1.5, dur - 1.5);
    setTimeout(() => { const f = $('g1-fade'); if (f) f.style.opacity = '1'; }, fadeAt * 1000);
    setTimeout(() => this._results(false), (fadeAt + 1.5) * 1000);
  },
  _win() {
    if (this.state === 'won') return;
    this.state = 'won'; this._winT = 0;
    Mu.play('win_theme', 6, 1);
    setTimeout(() => { const f = $('g1-fade'); if (f) f.style.opacity = '1'; }, 3000);
    setTimeout(() => this._results(true), 4500);
  },
  _results(won) {
    const el = $('g1-res'); if (!el) return; el.style.display = 'flex';
    const h = el.querySelector('h2'); h.textContent = won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'; h.style.color = won ? '#5BE584' : '#c81f2e';
    const rs = el.querySelectorAll('.rs'), t = Math.floor(this.stats.time);
    rs[0].textContent = 'Двери открыты: ' + this.stats.doors + '/15';
    rs[1].textContent = 'Монеты: ' + this.stats.coins;
    rs[2].textContent = 'Ключи: ' + this.stats.keys;
    rs[3].textContent = 'Время: ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    rs[4].textContent = 'Воланд побеждён: ' + (this.stats.bossDefeated ? 'Да' : 'Нет');
    Mu.play(won ? 'win_results' : 'lose_results', 6, .8);
  },

  _pause(force) {
    if (this.state === 'paused') { this.state = this._prevState || 'play'; try { Sfx.E()?.ctx?.resume(); } catch (e) {} const m = $('g1-pov'); if (m) m.style.display = 'none'; return; }
    if (this.state !== 'play' && !force) return;
    this._prevState = this.state; this.state = 'paused';
    try { Sfx.E()?.ctx?.suspend(); } catch (e) {}
  },

  // ==================== ЦИКЛ ====================
  _tick() {
    const now = performance.now(); const dt = Math.min(.05, (now - this._last) / 1000); this._last = now;
    try {
      if (this.state === 'intro') this._intro(dt);
      else if (this.state === 'play') this._play(dt);
      else if (this.state === 'dead') this._deathCam(dt);
      this._doorsAnim(dt);
      this._physics(dt);
      this._projUpdate(dt);
      if (this.state === 'play') { this._volandUpdate(dt); }
      this._camera(dt);
      this._hud(dt);
      this.scene.render();
    } catch (e) { L('tick', 'ошибка кадра', ['_tick()'], e, 'error'); }
  },
  _intro(dt) {
    this._introT += dt; const t = this._introT;
    const pts = [
      { t: 0, x: -10, z: -2, y: 2.2, lx: -10, lz: -2 }, { t: 2.2, x: 10, z: -2, y: 2.2, lx: 10, lz: -2 },
      { t: 4.5, x: -5, z: 4, y: 3.4, lx: 0, lz: 0 }, { t: 6.5, x: 5, z: -4, y: 3.6, lx: 0, lz: 0 },
      { t: 8.7, x: 0, z: 0, y: 1.6, lx: 0, lz: 2 }
    ];
    let i = 0; while (i < pts.length - 1 && t >= pts[i + 1].t) i++;
    const a = pts[i];
    this.cam.position.set(a.x, a.y, a.z);
    this.cam.rotation.set(0, Math.atan2(a.lx - a.x, a.lz - a.z), 0);
    if (i === 0 && t < .1) this._showRoom('Номер 107');
    if (Math.abs(t - 2.2) < dt) this._showRoom('Номер 108');
    if (Math.abs(t - 4.5) < dt) this._showRoom('Главный холл');
    if (Math.abs(t - 6.5) < dt) this._showRoom('Главный холл');
    if (t >= 11) {
      this.state = 'play';
      $('g1-controls')?.classList.add('on');
      Mu.stop(.8);
      Mu.play('start_theme', 1, .9);
      this._spawnTimer = 60;
      Sfx.play('noise', { loop: true, vol: .3, bus: 'effects' });
      this._toast(this.profile.hints ? '1 минута тишины... Потом придёт ОН' : '');
    }
  },
  _play(dt) {
    const p = this.player; this.stats.time += dt;
    p.health.update(dt);
    // движение
    const k = this._keys, j = this._jv;
    let f = 0, s = 0;
    if (k.KeyW || k.ArrowUp) f += 1; if (k.KeyS || k.ArrowDown) f -= 1;
    if (k.KeyD || k.ArrowRight) s += 1; if (k.KeyA || k.ArrowLeft) s -= 1;
    if (Math.abs(j.y) > .15) f -= j.y; if (Math.abs(j.x) > .15) s += j.x;
    const crouchMul = p.crouch ? .45 : 1;
    const sp = 3.4 * p.health.speed() * crouchMul * dt;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let vx = fx * f + rx * s, vz = fz * f + rz * s;
    const len = Math.hypot(vx, vz);
    if (len > 0) { vx = vx / len * sp; vz = vz / len * sp; }
    if (this.canStand(p.x + vx, p.z, p.floor)) p.x += vx;
    if (this.canStand(p.x, p.z + vz, p.floor)) p.z += vz;
    const moved = Math.hypot(vx, vz);
    if (moved > .0001) {
      p.distAcc += moved;
      const stride = p.health.running ? 1.35 : p.crouch ? 1.2 : 1.05;
      if (p.distAcc >= stride) { p.distAcc = 0;
        const r = this.roomAt(p.x, p.z, p.floor);
        const kind = r ? (r.type === 'carpet' ? 'carpet' : r.type === 'stone' || r.type === 'attic' ? 'stone' : r.type === 'wood' ? 'wood' : 'floor') : 'wood';
        const vol = p.crouch ? .18 : p.health.running ? .6 : .45;
        Sfx.step(kind, vol);
        if (!p.crouch) this.noise(p.x, p.z, p.health.running ? 8 : 4, p.floor);
      }
      p.bob += dt * (p.health.running ? 14 : p.crouch ? 5 : 9);
    }
    // лестницы
    for (const fkey of Object.keys(ROOMS)) for (const r of ROOMS[fkey]) {
      if (!r.up && !r.down) continue;
      if (+fkey === p.floor && d2(p.x, p.z, r.x + r.w / 2, r.z + r.d / 2) < 1.6) {
        const to = r.up || r.down; const tr = this.scen.roomById(to);
        if (tr) { p.floor = tr.f; const rr = tr.r; p.x = rr.x + rr.w / 2; p.z = rr.z + rr.d / 2; this._showRoom(rr.name); Sfx.play('step_wood_1', { vol: .5 }); }
      }
    }
    // таймер спавна Воланда
    if (!this.voland.spawned && this.voland.mode !== 'boss' && !this._volandGone) {
      this._spawnTimer -= dt;
      if (this._spawnTimer <= 3 && this._spawnTimer > 0 && !this._fadeWarn) { this._fadeWarn = true; Mu.stop(1); }
      if (this._spawnTimer <= 0) {
        Sfx.play('scary_1', { vol: 1 });
        let far = null, fd = -1;
        for (const fkey of Object.keys(ROOMS)) for (const r of ROOMS[fkey]) { const dd = d2(r.x + r.w / 2, r.z + r.d / 2, p.x, p.z) + (fkey != p.floor ? 30 : 0); if (dd > fd) { fd = dd; far = { r, f: +fkey }; } }
        const V = this.voland; V.spawned = true; V.mesh.setEnabled(true); V.floor = far.f; V.x = far.r.x + far.r.w / 2; V.z = far.r.z + far.r.d / 2; V.state = 'patrol';
        this._toast('Что-то вошло в особняк...');
      }
    }
    // вспышка заряд
    if (this.flashCharging) { this.flashCharge = Math.min(10, this.flashCharge + dt); if (this.flashbar) { this.flashbar.style.display = 'block'; this.flashfill.style.width = (this.flashCharge / 10 * 100) + '%'; } }
    if (this.flashCooldown > 0) { this.flashCooldown -= dt; $('b-flash')?.classList.toggle('cool', this.flashCooldown > 0); }
    // комната
    const r = this.roomAt(p.x, p.z, p.floor);
    if (r && r.id !== this._lastRoom) { this._lastRoom = r.id; this._showRoom(r.name); }
    // прицел-цель
    const tgt = this._aimTarget();
    if (this.useEl) this.useEl.style.opacity = tgt ? '1' : '0';
    if (this.actBtn) this.actBtn.style.opacity = tgt ? '1' : '.25';
    // смерть
    if (p.health.hp <= 0 && p.alive) this._die();
  },
  _doorsAnim(dt) { for (const [, d] of this.doors) { d.angle = lerp(d.angle, d.target, dt * 5); d.hinge.rotation.y = d.angle; d.panel.checkCollisions = Math.abs(d.angle) < .35; } for (const c of this.containers) if (c.opened && c.openAngle < 1) { c.openAngle = Math.min(1, c.openAngle + dt * 3); if (c.mesh) c.mesh.rotation.y = c.openAngle * 1.2; } },
  _physics(dt) {
    // пикапы: падение, отскок, покой, вращение — НЕ исчезают
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      if (!pk.rest) {
        pk.vy -= 9.8 * dt; pk.y += pk.vy * dt;
        const fy = (pk.floor - 1) * 4 + .12;
        if (pk.y <= fy) { pk.y = fy; pk.vy *= -0.45; pk.bounces++;
          if (pk.bounces === 1 && (pk.type === 'key' || pk.type === 'exitKey')) Sfx.play('key_drop_1', { pos: pk, vol: .8 });
          if (pk.bounces === 2 && (pk.type === 'key' || pk.type === 'exitKey')) Sfx.play('key_drop_2', { pos: pk, vol: .7 });
          if (Math.abs(pk.vy) < .4) { pk.rest = true; pk.vy = 0; } }
      } else pk.spin += dt * 2;
      pk.mesh.position.set(pk.x, pk.y, pk.z);
      pk.mesh.rotation.y = pk.spin || pk.mesh.rotation.y + dt * (pk.rest ? 1.5 : 0);
    }
    // подвижные предметы: трение, стены, опрокидывание
    for (const m of this.movables) {
      if (m === this.holding) continue;
      m.x += m.vx * dt; m.z += m.vz * dt;
      m.vx *= Math.exp(-dt * 3); m.vz *= Math.exp(-dt * 3);
      if (!this.roomAt(m.x, m.z, m.floor)) { m.x -= m.vx * dt * 2; m.z -= m.vz * dt * 2; m.vx *= -.4; m.vz *= -.4; }
      // толкают игрока и Воланда
      const p = this.player;
      if (p.floor === m.floor && d2(m.x, m.z, p.x, p.z) < m.size + .4) { m.vx += (m.x - p.x) * dt * 4 / m.mass; m.vz += (m.z - p.z) * dt * 4 / m.mass; }
      m.mesh.position.x = m.x; m.mesh.position.z = m.z;
    }
  },
  _camera(dt) {
    const p = this.player; if (!p) return;
    const y = (p.floor - 1) * 4 + (p.crouch ? 1.1 : 1.6) + Math.sin(p.bob) * .03;
    if (this.state === 'dead') { this._deathT += dt; const k = clamp(this._deathT / .7, 0, 1);
      this.cam.position.set(p.x, lerp(y, (p.floor - 1) * 4 + .35, k * k), p.z);
      this.cam.rotation.set(0, p.yaw, k * Math.PI / 2); return; }
    this.cam.position.set(p.x, y, p.z);
    this.cam.rotation.set(p.pitch, p.yaw, 0);
    this.flash.position.copyFrom(this.cam.position);
    const dir = new B.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
    this.flash.direction.copyFrom(dir);
    this.flash.intensity = p.flash ? 2.6 + (this.flashCharging ? this.flashCharge * .4 : 0) : 0;
  },
  _deathCam(dt) { /* позиция обновляется в _camera */ },
  _hud(dt) {
    const p = this.player; if (!p) return;
    const hp = clamp(p.health.hp / (p.health.cap || 100), 0, 1);
    const beat = 1 + Math.max(0, Math.sin(p.health.beat * Math.PI * 2)) * .1 * (p.health.pulse / 120);
    if (this.hfl) this.hfl.style.transform = `scale(${(0.25 + 0.75 * hp) * beat})`;
    if (this.hpEl) this.hpEl.textContent = Math.round(p.health.hp) + ' HP';
    // GameBoy
    const c = $('g1-gbc'); if (c) { const x = c.getContext('2d'); const W = c.width, Hh = c.height;
      x.fillStyle = '#9bbc0f'; x.fillRect(0, 0, W, Hh); x.fillStyle = '#0f380f'; x.font = 'bold 10px monospace';
      const t = Math.floor(this.stats.time);
      x.fillText('TIME ' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'), 4, 12);
      x.fillText('DOORS ' + this.stats.doors + '/15', 4, 26);
      x.fillText('COINS ' + this.stats.coins, 4, 40);
      x.fillText('KEYS ' + this.stats.keys, 4, 54);
      x.fillText('FLOOR ' + p.floor, 4, 68);
      if (this.voland.spawned && this.voland.floor === p.floor) { x.fillStyle = '#7a0e14'; x.fillText('!ОН РЯДОМ!', 70, 68); } }
  },
  _gbPing(t) { this._toast(t); Sfx.play('gameboy_message', { vol: .6 }); },

  stop() {
    this._started = false; this.state = 'off';
    Mu.stop(.2);
    for (const [ev, fn] of this._listeners) { try { document.removeEventListener(ev, fn); } catch (e) {} }
    this._listeners = [];
    try { this.engine?.stopRenderLoop(); this.scene?.dispose(); this.engine?.dispose(); } catch (e) {}
    if (this.container) { this.container.innerHTML = ''; this.container.style.filter = ''; }
    this.doors.clear(); this.pickups = []; this.movables = []; this.projectiles = []; this.containers = [];
    L('stop', 'игра остановлена', ['Game1.stop()']);
  }
};
window.Game1 = Game1;
export default Game1;
