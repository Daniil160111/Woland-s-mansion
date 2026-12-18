// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ. Полный исправленный файл.
// Исправлено: setScalar→setAll, убран 404 heart_appear, модель БУ по референсу,
// анимации, всасывание, пауза, смерть, интро-телепорт, таймер Воланда.
// ============================================================================

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const $ = id => document.getElementById(id);
const L = (a, m, c, e, lv) => {
  try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('game1', a, m, c, e); } catch (x) {}
};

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
  ROOM_NAME: { appear: 0.75, hold: 1.5, fade: 1.5 },
  PAUSE_MUTE: 0.3
};

// Звуки (heart_appear убран — 404 в репо)
const SND_URL = {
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
  key_take_1: './Звуки/Игра эффекты/Подобрали ключ.wav', key_take_2: './Звуки/Игра эффекты/Подобрали ключ2.mp3',
  key_exit_take_1: './Звуки/Игра эффекты/Подобрали ключ от выхода1.wav', key_exit_take_2: './Звуки/Игра эффекты/Подобрали ключ от выхода2.mp3',
  key_appear: './Звуки/Игра эффекты/Появление ключа от выхода.wav',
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
  scary_10: './Звуки/Страшные звуки/10.mp3', scary_11: './Звуки/Страшные звуки/11.mp3',
  king_banish: './Звуки/Король БУ/Король БУ прогоняет.mp3', king_not_all: './Звуки/Король БУ/Не все БУ собраны.mp3',
  puzzle_solved: './Звуки/Игра эффекты/Секрет разгадан.mp3',
  floor_sink_1: './Звуки/Игра эффекты/Пол просел1.wav', floor_sink_2: './Звуки/Игра эффекты/Пол просел2.wav',
  throw: './Звуки/Игра эффекты/Кидает.wav', lock_open: './Звуки/Игра эффекты/Открытие замка.wav',
  key_show: './Звуки/Игра эффекты/Достает ключ от выхода.wav', keys_take: './Звуки/Игра эффекты/Достаёт ключи.wav',
  key_drop_1: './Звуки/Игра эффекты/Ключ выпадает1.wav', key_drop_2: './Звуки/Игра эффекты/Ключ выпадает2.wav',
  item_fly: './Звуки/Игра эффекты/Предмет летит.wav'
};

// Карта
const MAP = {
  spawn: { room: '1-zal', x: 2.5, z: 21, yaw: Math.PI },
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

// Babylon
const BABYLON_SRCS = ['./vendor/babylon.js', 'https://cdn.babylonjs.com/babylon.js', 'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js'];
function loadScript(url) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = url; s.async = true; s.onload = () => res(url); s.onerror = () => { s.remove(); rej(new Error('fail ' + url)); }; document.head.appendChild(s); }); }
async function ensureBabylon() { if (window.BABYLON) return window.BABYLON; let last = null; for (const u of BABYLON_SRCS) { try { await loadScript(u); if (window.BABYLON) return window.BABYLON; } catch (e) { last = e; } } throw new Error('Babylon.js не загрузился: ' + (last && last.message)); }

// Sfx
const Sfx = { dec: new Map(), fail: new Set(), urls: null, E: () => window.SoundsEngine, buf(id) { return this.E()?.loadedBuffers?.[id] || this.dec.get(id) || null; },
  async load(id) { if (this.buf(id) || this.fail.has(id)) return this.buf(id); const url = this.urls?.[id]; const e = this.E(); if (!url || !e?.ctx) { this.fail.add(id); return null; } try { const r = await fetch(url, { cache: 'force-cache' }); if (!r.ok) { this.fail.add(id); return null; } const d = await e.ctx.decodeAudioData(await (await r.blob()).arrayBuffer()); this.dec.set(id, d); return d; } catch (x) { this.fail.add(id); return null; } },
  play(id, o = {}) { const e = this.E(); if (!e?.ctx) return null; const b = this.buf(id); if (!b) { this.load(id).then(d => { if (d && o.retry !== false) this.play(id, Object.assign({}, o, { retry: false })); }); return null; } let vol = o.vol ?? 1, lp = 20000; if (o.pos && Game1.ctx?.Physics?.occlude && Game1.ctx?.state?.player) { const p = Game1.ctx.state.player; const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z) + ((o.pos.f ?? p.f) !== p.f ? 6 : 0); vol *= clamp(1 - d / 20, 0.08, 1); const oc = Game1.ctx.Physics.occlude({ x: p.x, z: p.z, f: p.f }, o.pos); vol *= oc.gain; lp = Math.min(lp, oc.lp); } const ctx = e.ctx, t = ctx.currentTime; const src = ctx.createBufferSource(); src.buffer = b; src.loop = !!o.loop; if (o.rate) src.playbackRate.value = o.rate; const g = ctx.createGain(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.fadeIn ?? 0.03)); src.connect(g); g.connect(f); f.connect(o.bus === 'music' ? e.masterMusic : e.masterEffects); try { src.start(); } catch (x) { return null; } return { src, g, id }; },
  stop(h, f = 0.25) { if (!h) return; const e = this.E(); if (!e?.ctx) return; try { const t = e.ctx.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(Math.max(0.0001, h.g.gain.value), t); h.g.gain.linearRampToValueAtTime(0.0001, t + f); h.src.stop(t + f + 0.02); } catch (x) {} },
  heart(strong) { if (this.play(strong ? 'heart_2' : 'heart_1', { vol: strong ? 0.5 : 0.3 })) return; const e = this.E(); if (!e?.ctx) return; const t = e.ctx.currentTime; [0, 0.17].forEach((d, i) => { const o = e.ctx.createOscillator(), g = e.ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(62, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + 0.13); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime((i ? 0.16 : 0.26) * (strong ? 1.4 : 1), t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.16); o.connect(g); g.connect(e.masterEffects); o.start(t + d); o.stop(t + d + 0.2); }); },
  step(kind) { const ids = { wood: ['step_wood_1', 'step_wood_2'], carpet: ['step_carpet_1', 'step_carpet_2'], floor: ['step_floor_1', 'step_floor_2', 'step_floor_3'], stone: ['step_floor_1', 'step_floor_3'] }[kind] || ['step_wood_1', 'step_wood_2']; this._si = (this._si || 0) + 1; if (!this.play(ids[this._si % ids.length], { vol: 0.55 })) { const e = this.E(); if (!e?.ctx) return; const t = e.ctx.currentTime; const o = e.ctx.createOscillator(), g = e.ctx.createGain(); o.type = 'triangle'; o.frequency.value = kind === 'carpet' ? 140 : 220; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); o.connect(g); g.connect(e.masterEffects); o.start(t); o.stop(t + 0.08); } },
  vacuumOn() { const e = this.E(); if (!e?.ctx || this._vac) return; const n = Math.floor(e.ctx.sampleRate * 2), b = e.ctx.createBuffer(1, n, e.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = e.ctx.createBufferSource(); s.buffer = b; s.loop = true; const bp = e.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 1.1; const lp = e.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; const g = e.ctx.createGain(); g.gain.value = 0.0001; const o = e.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 74; const og = e.ctx.createGain(); og.gain.value = 0.05; s.connect(bp); bp.connect(lp); lp.connect(g); o.connect(og); og.connect(g); g.connect(e.masterEffects); g.gain.setTargetAtTime(0.3, e.ctx.currentTime, 0.07); s.start(); o.start(); this._vac = { s, o, g }; },
  vacuumOff() { const v = this._vac; if (!v) return; this._vac = null; const e = this.E(); const t = e.ctx.currentTime; try { v.g.gain.setTargetAtTime(0.0001, t, 0.07); } catch (x) {} setTimeout(() => { try { v.s.stop(); v.o.stop(); } catch (x) {} }, 260); }
};

// Mu
const Mu = { h: null, id: null, prio: 0, play(id, prio, vol = 1) { if (this.id === id && this.h) return true; if (prio < this.prio && this.id) return false; if (this.id && this.id !== id) this.stop(0.35); const h = Sfx.play(id, { loop: true, vol, bus: 'music', fadeIn: 0.5 }); if (!h) { Sfx.load(id).then(d => { if (d && !this.id && Game1.state === 'play') this.play(id, prio, vol); }); return false; } this.h = h; this.id = id; this.prio = prio; return true; }, stop(f = 0.35) { if (!this.h) return; Sfx.stop(this.h, f); this.h = null; this.id = null; this.prio = 0; } };

// Health
class HealthSystem {
  constructor() { this.hp = C.HP_MAX; this.cap = C.HP_MAX; this.pulse = C.PULSE.normal; this.targetPulse = C.PULSE.normal; this.fear = 0; this.fearTimer = 0; this.regenTimer = 0; this.beatPhase = 0; this.invuln = 0; this.speedMul = 1; this.speedTimer = 0; this.stamina = 100; this.running = false; this.heartGain = 0; }
  update(dt) { this.pulse = lerp(this.pulse, this.targetPulse, dt * 2.2); if (this.fear > 0) { this.fearTimer -= dt; this.speedTimer += dt; this.speedMul = Math.max(C.SPEED.fearMin, C.SPEED.fearBoost - C.SPEED.fearDecay * this.speedTimer); if (this.fearTimer <= 0) { this.fear = 0; this.targetPulse = C.PULSE.normal; this.cap = C.HP_MAX; this.regenTimer = C.REGEN_DELAY; } } else { this.speedMul = lerp(this.speedMul, C.SPEED.normal, dt * 2); if (this.regenTimer > 0) this.regenTimer -= dt; else if (this.hp < this.cap) { const before = this.hp; this.hp = Math.min(this.cap, this.hp + C.REGEN_RATE * dt); if (Math.floor(this.hp) > Math.floor(before) && Math.random() < 0.4) Sfx.play('heal', { vol: 0.25 }); } } if (this.invuln > 0) this.invuln -= dt; if (this.running && this.hp > 0) { this.stamina = Math.max(0, this.stamina - 22 * dt); if (this.stamina <= 0) this.running = false; } else this.stamina = Math.min(100, this.stamina + 16 * dt); const bps = this.pulse / 60; this.beatPhase += dt * bps; if (this.beatPhase >= 1) { this.beatPhase -= 1; const wantGain = clamp((this.pulse - 80) / 60, 0, 1); this.heartGain = lerp(this.heartGain, wantGain, dt * 1.4); if (this.heartGain > 0.05) Sfx.heart(this.pulse > 100); } }
  takeDamage(amount) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - amount); this.invuln = C.INVULN; return true; }
  applyFear(level) { this.fear = level; this.fearTimer = C.REGEN_DELAY; this.targetPulse = level === 2 ? C.PULSE.heavy : C.PULSE.light; this.cap = level === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP; this.hp = Math.min(this.hp, this.cap); this.speedMul = C.SPEED.fearBoost; this.speedTimer = 0; Sfx.play('heart_jump', { vol: 0.9 }); }
  getSpeed() { return this.speedMul * (this.running && this.stamina > 0 ? C.SPEED.run : 1); }
}

// Boo (модель по референсу Spriters Resource)
class Boo {
  constructor(B, scene, mats, id, room, floor) {
    this.id = id; this.room = room; this.floor = floor;
    const r = MAP.floors[floor].rooms.find(x => x.id === room);
    this.cx = r.x + r.w / 2; this.cz = r.z + r.d / 2; this.bounds = r;
    this.x = this.cx; this.z = this.cz; this.y = 1.4;
    this.hp = rnd(...C.BOO_HP); this.maxHp = this.hp;
    this.state = 'idle'; this.chaseT = 0; this.voiceT = rnd(...C.BOO_VOICE);
    this.suckT = 0; this.stunT = 0; this.wobble = rnd(0, 6.28); this.spin = 0;
    this.driftA = rnd(0, 6.28); this.driftR = rnd(0.8, Math.min(r.w, r.d) / 2 - 0.6);
    this._pull = 0; this.latch = false; this.idleT = 0;
    this.meshData = this._createMesh(B, scene, mats);
    this.mesh = this.meshData.root;
  }
  _createMesh(B, scene, mats) {
    const g = new B.TransformNode('boo' + this.id, scene);
    const body = B.MeshBuilder.CreateSphere('bb', { diameterX: 1.0, diameterY: 0.95, diameterZ: 0.95, segments: 16 }, scene);
    body.material = mats.boo; body.parent = g;
    const skirt = B.MeshBuilder.CreateCylinder('bsk', { diameterTop: 0.9, diameterBottom: 0.3, height: 0.5, tessellation: 16 }, scene);
    skirt.material = mats.boo; skirt.position.y = -0.55; skirt.parent = g;
    [-1, 1].forEach(s => { const arm = B.MeshBuilder.CreateSphere('ba' + s, { diameterX: 0.4, diameterY: 0.22, diameterZ: 0.26, segments: 10 }, scene); arm.material = mats.boo; arm.position.set(s * 0.55, -0.05, 0); arm.rotation.z = s * 0.3; arm.parent = g; });
    [-1, 1].forEach(s => { const brow = B.MeshBuilder.CreateBox('brw' + s, { width: 0.3, height: 0.05, depth: 0.06 }, scene); brow.material = mats.booBrow; brow.position.set(s * 0.18, 0.28, 0.42); brow.rotation.z = s * 0.5; brow.parent = g; });
    [-1, 1].forEach(s => { const eye = B.MeshBuilder.CreateSphere('eye' + s, { diameterX: 0.12, diameterY: 0.2, diameterZ: 0.1, segments: 10 }, scene); eye.material = mats.dark; eye.position.set(s * 0.18, 0.12, 0.44); eye.parent = g; const shine = B.MeshBuilder.CreateSphere('esh' + s, { diameter: 0.04 }, scene); shine.material = mats.mirror; shine.position.set(s * 0.15, 0.16, 0.5); shine.parent = g; });
    const mouth = B.MeshBuilder.CreateSphere('mo', { diameterX: 0.5, diameterY: 0.42, diameterZ: 0.2, segments: 12 }, scene);
    mouth.material = mats.booMouth; mouth.position.set(0, -0.18, 0.4); mouth.parent = g;
    [-1, 1].forEach(s => { const fang = B.MeshBuilder.CreateCylinder('fang' + s, { height: 0.16, diameterTop: 0, diameterBottom: 0.09, tessellation: 6 }, scene); fang.material = mats.booFang; fang.position.set(s * 0.12, -0.02, 0.46); fang.rotation.x = Math.PI; fang.parent = g; });
    const tongue = B.MeshBuilder.CreateSphere('tg', { diameterX: 0.26, diameterY: 0.12, diameterZ: 0.16, segments: 8 }, scene);
    tongue.material = mats.booTongue; tongue.position.set(0, -0.34, 0.44); tongue.parent = g;
    return { root: g, body, skirt, mouth, tongue };
  }
  inRoom(x, z) { const r = this.bounds; return x >= r.x + 0.3 && x <= r.x + r.w - 0.3 && z >= r.z + 0.3 && z <= r.z + r.d - 0.3; }
  update(dt, p, game) {
    if (this.state === 'captured') { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    this.wobble += dt * 3;
    const dd = Math.hypot(this.x - p.x, this.z - p.z);
    const sameFloor = p.floor === this.floor;
    const sameRoom = sameFloor && game.roomAt(p.x, p.z, p.floor)?.id === this.room;
    let lit = false;
    if (p.flashlightOn && sameFloor && sameRoom) { const ang = Math.atan2(this.x - p.x, this.z - p.z); let diff = Math.abs(((ang - p.yaw) + Math.PI * 3) % (Math.PI * 2) - Math.PI); lit = diff < 0.6 && dd < C.BOO_FREEZE_D; }
    this._animate(dt);
    if (this.stunT > 0) { this.stunT -= dt; if (this.stunT <= 0 && this.state === 'stunned') { this.state = sameRoom ? 'chase' : 'idle'; } }
    switch (this.state) {
      case 'idle': this.driftA += dt * 0.6; const tx = this.cx + Math.cos(this.driftA) * this.driftR, tz = this.cz + Math.sin(this.driftA * 0.8) * this.driftR; if (this.inRoom(tx, tz)) { this.x = lerp(this.x, tx, dt * 1.5); this.z = lerp(this.z, tz, dt * 1.5); } if (lit) { this.state = 'stunned'; this.stunT = C.BOO_STUN; } else if (sameRoom && dd < C.BOO_AGRO && !p.flashlightOn) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); } break;
      case 'chase': this.chaseT += dt; if (lit) { this.state = 'stunned'; this.stunT = C.BOO_STUN; break; } if (!sameRoom) { this.state = 'frozen'; game.stopDanger(); break; } const ang = Math.atan2(p.z - this.z, p.x - this.x) + rnd(-0.8, 0.8); const sp = 2.5 * dt; const nx = this.x + Math.cos(ang) * sp, nz = this.z + Math.sin(ang) * sp; if (this.inRoom(nx, nz)) { this.x = nx; this.z = nz; } else { const a2 = ang + (Math.random() < 0.5 ? 1.3 : -1.3); const tx2 = this.x + Math.cos(a2) * sp, tz2 = this.z + Math.sin(a2) * sp; if (this.inRoom(tx2, tz2)) { this.x = tx2; this.z = tz2; } } this.voiceT -= dt; if (this.voiceT <= 0) { this.voiceT = rnd(...C.BOO_VOICE); Sfx.play('boo_' + rndI(1, 7), { pos: { x: this.x, y: (this.floor - 1) * 4 + 1.4, z: this.z, f: this.floor }, vol: 0.9 }); } if (this.chaseT > rnd(...C.BOO_CHASE_ESC) && dd > 6) { this.escape(game); break; } if (dd < 2.8 && p.vacuumOn && this.stunT > 0) { this.state = 'suck'; this.suckT = 0; this.latch = true; Sfx.play('boo_suck', { vol: 1 }); } if (dd < 1.4 && p.health.invuln <= 0) { if (p.health.takeDamage(C.BOO_HIT)) { game.onDamage(); p.health.applyFear(1); } } break;
      case 'stunned': if (!sameRoom) { this.state = 'frozen'; game.stopDanger(); break; } if (dd < 2.8 && p.vacuumOn) { this.state = 'suck'; this.suckT = 0; this.latch = true; Sfx.play('boo_suck', { vol: 1 }); } break;
      case 'frozen': if (sameRoom && !lit && dd < C.BOO_AGRO) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); } break;
      case 'suck': this._updateSuck(dt, p, game); break;
    }
  }
  _animate(dt) {
    const m = this.mesh; if (!m) return;
    switch (this.state) {
      case 'idle': m.position.set(this.x, this.y + Math.sin(this.wobble) * 0.12, this.z); m.rotation.z = Math.sin(this.wobble * 0.5) * 0.05; m.scaling.setAll(1); break;
      case 'chase': m.position.set(this.x, this.y + Math.sin(this.wobble * 2) * 0.18, this.z); m.rotation.z = Math.sin(this.wobble) * 0.08; m.rotation.x = 0.15; m.scaling.setAll(1); break;
      case 'stunned': m.rotation.z = Math.sin(this.stunT * 26) * 0.18; m.position.y = this.y + Math.sin(this.wobble * 4) * 0.05; m.scaling.setAll(1); break;
      case 'suck': this.spin += dt * (4 + this._pull * 8); m.rotation.y = this.spin; const s = Math.max(0.12, this.hp / this.maxHp); m.scaling.setAll(s); m.position.set(this.x, this.y, this.z); break;
      case 'frozen': m.rotation.z = 0; m.rotation.x = 0; m.scaling.setAll(1); break;
      case 'captured': m.setEnabled(false); break;
    }
  }
  _updateSuck(dt, p, game) {
    this._pull = game.suckPull;
    this._animate(dt);
    if (this._pull > 0.12) { this.hp -= lerp(C.SUCK_DMG[0], C.SUCK_DMG[1], this._pull) * dt; this.x = lerp(this.x, p.x, dt * 1.4); this.z = lerp(this.z, p.z, dt * 1.4); if (this.hp <= 0) { this.state = 'captured'; game.booCaptured(this); return; } }
    else { const ang = Math.atan2(this.z - p.z, this.x - p.x); p.x += Math.cos(ang) * 0.9 * dt; p.z += Math.sin(ang) * 0.9 * dt; p.health.hp = Math.max(0, p.health.hp - C.SUCK_PLAYER_DPS * dt); game.onDamageSoft(); this.suckT += dt; const nearWall = !this.inRoom(this.x + Math.cos(ang) * 0.6, this.z + Math.sin(ang) * 0.6); if (this.suckT > rnd(...C.BOO_BREAK) || nearWall) { if (Math.random() < 0.5) this.escape(game); else { this.state = 'chase'; this.chaseT = 0; } this.suckT = 0; game.suckPull = 0; this.latch = false; Sfx.play('boo_vanish', { pos: { x: this.x, y: (this.floor - 1) * 4 + 1.4, z: this.z, f: this.floor }, vol: 0.7 }); } }
    if (!p.vacuumOn) { game.suckPull = 0; this.latch = false; if (Math.random() < 0.5) this.escape(game); else { this.state = 'chase'; this.chaseT = 0; } }
  }
  escape(game) { this.state = 'idle'; this.suckT = 0; this.latch = false; if (this.mesh) this.mesh.scaling.setAll(1); game.stopDanger(); Sfx.play('boo_vanish', { pos: { x: this.x, y: (this.floor - 1) * 4 + 1.4, z: this.z, f: this.floor }, vol: 0.8 }); }
}

// Voland
class Voland {
  constructor(B, scene, mats) { this.floor = 3; this.x = 12; this.z = 12; this.state = 'patrol'; this.target = null; this.lastSeen = null; this.memT = 0; this.chaseT = 0; this.doorT = 0; this.spawned = false; this.flankT = 0; this.curRoom = '3-st'; this.mesh = this._buildMesh(B, scene, mats); this.mesh.setEnabled(false); }
  _buildMesh(B, scene, mats) { const g = new B.TransformNode('voland', scene); const body = B.MeshBuilder.CreateCylinder('vb', { diameterTop: 0.6, diameterBottom: 1.0, height: 1.9, tessellation: 14 }, scene); body.material = mats.vol; body.position.y = 0.95; body.parent = g; const head = B.MeshBuilder.CreateSphere('vh', { diameter: 0.5, segments: 12 }, scene); head.material = mats.vol; head.position.y = 2.1; head.parent = g; const hat = B.MeshBuilder.CreateCylinder('vht', { diameter: 0.55, height: 0.5, tessellation: 12 }, scene); hat.material = mats.vol; hat.position.y = 2.5; hat.parent = g; const brim = B.MeshBuilder.CreateCylinder('vbr', { diameter: 0.9, height: 0.06, tessellation: 14 }, scene); brim.material = mats.vol; brim.position.y = 2.3; brim.parent = g; const e1 = B.MeshBuilder.CreateSphere('ve1', { diameter: 0.1 }, scene); e1.material = mats.volEye; e1.position.set(-0.12, 2.15, 0.22); e1.parent = g; const e2 = B.MeshBuilder.CreateSphere('ve2', { diameter: 0.1 }, scene); e2.material = mats.volEye; e2.position.set(0.12, 2.15, 0.22); e2.parent = g; return g; }
  pickTarget(game) { const fls = Object.keys(MAP.floors).map(Number); this.floor = pick(fls); const rooms = MAP.floors[this.floor].rooms; const r = pick(rooms); this.target = { x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.id }; this.curRoom = r.id; this.x = this.target.x; this.z = this.target.z; }
  update(dt, p, game) { if (!this.spawned) { if (this.mesh) this.mesh.setEnabled(false); return; } if (this.mesh) this.mesh.setEnabled(true); const dd = Math.hypot(this.x - p.x, this.z - p.z); const same = p.floor === this.floor; const sameRoom = same && game.roomAt(p.x, p.z, p.floor)?.id === this.curRoom; const yBase = (this.floor - 1) * 4; if (this.mesh) this.mesh.position.set(this.x, yBase + 0.05, this.z); switch (this.state) { case 'patrol': if (!this.target || Math.hypot(this.x - this.target.x, this.z - this.target.z) < 1.2) this.pickTarget(game); { const a = Math.atan2(this.target.z - this.z, this.target.x - this.x); this.x += Math.cos(a) * 1.4 * dt; this.z += Math.sin(a) * 1.4 * dt; this.curRoom = this.target.room; } this.doorT -= dt; if (this.doorT <= 0) { this.doorT = 3; for (const [, d] of game.doors) { const dn = d.node.position; if (d.room === this.curRoom && Math.hypot(dn.x - this.x, dn.z - this.z) < 2.6) { if (d.closed && !d.locked) { d.closed = false; d.target = 1; Sfx.play('door_open_1', { pos: { x: dn.x, y: yBase + 1.4, z: dn.z, f: this.floor }, vol: 0.8 }); } } else if (!d.closed && Math.hypot(dn.x - this.x, dn.z - this.z) < 4.5) { d.closed = true; d.target = 0; Sfx.play('door_close_' + rndI(1, 2), { pos: { x: dn.x, y: yBase + 1.4, z: dn.z, f: this.floor }, vol: 0.7 }); } } } if (same && Math.random() < C.VOLAND_BREAK_CH * dt) Sfx.play(pick(['break_1', 'fall', 'crash']), { pos: { x: this.x + rnd(-6, 6), z: this.z + rnd(-6, 6), f: this.floor, y: yBase + 1.4 }, vol: 0.8 }); if (sameRoom && dd < C.VOLAND_SEE) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; this.chaseT = 0; game.startDanger(); Sfx.play('voland_hit_1', { pos: { x: this.x, y: yBase + 1.4, z: this.z, f: this.floor }, vol: 0.9 }); } break; case 'chase': this.chaseT += dt; this.memT += dt; if (sameRoom && dd < 14) { this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; const a = Math.atan2(p.z - this.z, p.x - this.x); this.x += Math.cos(a) * 2.7 * dt; this.z += Math.sin(a) * 2.7 * dt; if (dd < 1.6 && p.health.invuln <= 0) { if (p.health.takeDamage(C.VOLAND_HIT)) { game.onDamage(); p.health.applyFear(2); } this.x -= Math.cos(a) * 2; this.z -= Math.sin(a) * 2; } } else { if (this.lastSeen) { const a = Math.atan2(this.lastSeen.z - this.z, this.lastSeen.x - this.x); this.x += Math.cos(a) * 2.2 * dt; this.z += Math.sin(a) * 2.2 * dt; } if (this.memT > 10) { game.stopDanger(); if (Math.random() < C.VOLAND_FLANK_CH) { this.state = 'flank'; this.flankT = 0; } else { this.state = 'patrol'; this.target = null; } } } break; case 'flank': this.flankT += dt; { const a = Math.atan2(p.z - this.z, p.x - this.x) + Math.PI / 2; this.x += Math.cos(a) * 2.9 * dt; this.z += Math.sin(a) * 2.9 * dt; if (this.flankT > 6) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; } } break; } if (this.mesh) this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z); }
}

// Game1
export const Game1 = {
  state: 'off', ctx: null, B: null, engine: null, scene: null, camera: null, canvas: null, container: null,
  player: null, boos: [], voland: null, coins: [], keys: [], doors: new Map(), interactables: [], windows: [], mats: null, lights: [],
  hud: null, gb: null, stats: { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false },
  timers: { lightning: rnd(...C.LIGHTNING), scary: rnd(...C.SCARY), voland: C.VOLAND_DELAY },
  volandSpawned: false, showcaseT: 0, deathT: 0, deathPhase: 0,
  lastRoom: '', roomNameT: 0, roomNameState: 'hidden',
  lastT: 0, _flashPrev: false, _listeners: [], _jv: { x: 0, y: 0 }, _keys: {}, _ldT0: 0, _ctrlOn: false,
  _drag: false, _dragX: 0, _dragY: 0, _moved: 0,
  flash: null, flashCone: null, amb: null, dirLight: null, shadowGen: null,
  heartFill: null, hpEl: null, stamFill: null, roomEl: null, useEl: null, stuckEl: null, stuckFill: null, dmgEl: null,
  suckPull: 0, dangerSrc: null, noiseSrc: null, startMusicSrc: null,
  _started: false, _paused: false, _frozenSources: [],

  async start(payload = {}) {
    if (this._started) return; this._started = true;
    L('start', 'запуск классического режима', ['Game1.start()']);
    this.container = $('game-container');
    if (!this.container) { L('no-container', 'game-container не найден', [], null, 'error'); this._started = false; return; }
    this.container.innerHTML = ''; this.container.style.filter = '';
    this.stats = { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false };
    const ld = this._buildLoader();
    try {
      try { window.SoundsEngine?.stopAll(); } catch (e) {}
      try { window.Settings?.init?.(); window.Settings?.apply?.(); } catch (e) {}
      try { window.SoundsEngine?.init(); } catch (e) {}
      Sfx.urls = await this._soundUrls();
      await this._load(ld);
      ld.done();
      this._initScene();
      this._buildWorld();
      this._buildHUD();
      this._bindInput();
      this.player = { x: MAP.spawn.x, z: MAP.spawn.z, floor: 1, yaw: MAP.spawn.yaw, pitch: 0, flashlightOn: false, vacuumOn: false, health: new HealthSystem(), bob: 0, stepAcc: 0, alive: true };
      this.state = 'intro'; this.showcaseT = 0;
      Mu.play('mansion_show', 1, 1);
      this.lastT = performance.now();
      this.engine.runRenderLoop(() => this._tick());
      this._onResize = () => { try { this.engine.resize(); } catch (e) {} };
      addEventListener('resize', this._onResize);
      L('started', 'игра запущена', ['runRenderLoop()']);
    } catch (err) { L('start-fail', 'ошибка запуска', ['Game1.start()'], err, 'error'); ld.fail((err && err.message) || String(err)); }
  },

  _soundUrls() { try { return Promise.resolve(SND_URL); } catch (e) { return Promise.resolve({}); } },

  _buildLoader() {
    const st = document.createElement('style');
    st.textContent = `#g1-load{position:absolute;inset:0;background:#000;z-index:2000;overflow:hidden;opacity:1;transition:opacity .5s ease;}#g1-load-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;}#g1-load-redveil{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(150,0,0,.5) 0%,rgba(75,0,0,.72) 60%,rgba(28,0,0,.9) 100%);transition:opacity 1.5s cubic-bezier(.4,0,.2,1);}#g1-load.err #g1-load-redveil{opacity:1;}#g1-load-status{position:absolute;bottom:22px;right:22px;z-index:3;text-align:right;font-size:13px;line-height:1.7;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.95);max-width:min(62vw,360px);font-family:'WolandFont',monospace;}#g1-load-line1,#g1-load-line2{display:block;font-weight:bold;}#g1-load-line3{display:none;color:#ff5555;font-weight:bold;}#g1-load-line4{display:none;color:#88ccff;font-size:11px;margin-top:4px;}#g1-load-eta{display:none;color:#aaa;font-size:10px;margin-top:2px;font-style:italic;}#g1-load-retry-wrap{display:none;margin-top:10px;}#g1-load-retry{background:rgba(120,0,0,.8);border:2px solid #ff3333;color:#fff;padding:8px 20px;border-radius:6px;cursor:pointer;font-family:inherit;font-size:13px;font-weight:bold;letter-spacing:1px;transition:background .2s,transform .1s;}#g1-load-retry:hover{background:rgba(180,0,0,.9);}#g1-load-retry:active{transform:scale(.96);}#g1-load.err #g1-load-line1,#g1-load.err #g1-load-line2{color:#ff6b6b;}#g1-load.err #g1-load-line3{display:block;}#g1-load.err #g1-load-retry-wrap{display:block;}`;
    document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'g1-load';
    root.innerHTML = `<canvas id="g1-load-gl"></canvas><div id="g1-load-redveil"></div><div id="g1-load-status"><span id="g1-load-line1">Проверка...</span><span id="g1-load-line2"></span><span id="g1-load-line3"></span><span id="g1-load-line4"></span><span id="g1-load-eta"></span><span id="g1-load-retry-wrap"><button id="g1-load-retry" type="button">Повторить</button></span></div>`;
    this.container.appendChild(root);
    const tunnel = this._startTunnel(root.querySelector('#g1-load-gl'));
    let loadMus = null;
    Sfx.load('menu_loading').then(() => { loadMus = Sfx.play('menu_loading', { loop: true, vol: 0.85, bus: 'music', fadeIn: 0.4 }); });
    const eta = { samples: [], speed: null, timer: null, loaded: 0, total: 0, last: '' };
    const el = { root, tunnel, loadMusHolder: () => loadMus, l1: root.querySelector('#g1-load-line1'), l2: root.querySelector('#g1-load-line2'), l3: root.querySelector('#g1-load-line3'), l4: root.querySelector('#g1-load-line4'), etaEl: root.querySelector('#g1-load-eta'), retry: root.querySelector('#g1-load-retry-wrap') };
    const fmt = sec => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60; return m + ':' + String(s).padStart(2, '0'); };
    eta.timer = setInterval(() => { const t = performance.now() / 1000; const rem = Math.max(0, eta.total - eta.loaded); if (rem <= 0) { if (eta.last !== '0:00') { el.etaEl.classList.add('on'); el.etaEl.textContent = 'Осталось: ~0:00'; eta.last = '0:00'; } return; } if (!eta.speed || eta.speed < 1000) { el.etaEl.classList.add('on'); el.etaEl.textContent = 'Осталось: расчёт...'; return; } const txt = 'Осталось: ~' + fmt(rem / eta.speed); if (txt !== eta.last) { el.etaEl.classList.add('on'); el.etaEl.textContent = txt; eta.last = txt; } }, 1000);
    const api = { set(done, total, stage) { eta.loaded = done; eta.total = total; el.l2.textContent = (done / 1048576).toFixed(1) + ' / ' + (total / 1048576).toFixed(1) + ' МБ'; if (stage) el.l1.textContent = stage; const t = performance.now() / 1000; eta.samples.push([t, done]); while (eta.samples.length > 2 && t - eta.samples[0][0] > 3) eta.samples.shift(); if (eta.samples.length >= 2) { const a = eta.samples[0], b = eta.samples[eta.samples.length - 1]; const dt = b[0] - a[0], db = b[1] - a[1]; if (dt >= 0.4 && db >= 0) eta.speed = eta.speed === null ? db / dt : eta.speed * 0.7 + (db / dt) * 0.3; } }, line4(txt) { if (txt) { el.l4.classList.add('on'); el.l4.textContent = txt; } else { el.l4.classList.remove('on'); el.l4.textContent = ''; } }, fail(msg) { if (tunnel) tunnel.setError(true); root.classList.add('err'); el.l3.textContent = msg; Sfx.stop(loadMus, 0.8); clearInterval(eta.timer); }, done() { clearInterval(eta.timer); el.l1.textContent = 'Готово!'; el.etaEl.classList.add('on'); el.etaEl.textContent = 'Осталось: ~0:00'; if (tunnel) tunnel.boost(); Sfx.stop(loadMus, 1.2); setTimeout(() => { if (tunnel) tunnel.stop(); root.style.opacity = '0'; setTimeout(() => root.remove(), 520); }, 600); }, retry(fn) { el.retry.querySelector('button').onclick = fn; } };
    api.retry(() => { this.stop(); this.start(this.profile); });
    return api;
  },

  _startTunnel(canvas) {
    try {
      const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: true }) || canvas.getContext('experimental-webgl', { antialias: false, alpha: false });
      if (!gl) return null;
      const TUNNEL_VS = `attribute vec2 a_pos;varying vec2 v_uv;void main(){v_uv=a_pos*0.5+0.5;gl_Position=vec4(a_pos,0.0,1.0);}`;
      const TUNNEL_FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 v_uv;uniform float u_time;uniform vec2 u_res;uniform float u_err;uniform float u_speed;float h11(float p){return fract(sin(p*127.1)*43758.5453123);}vec3 bloodify(vec3 c,float e){float lum=dot(c,vec3(0.299,0.587,0.114));vec3 red=vec3(min(1.0,lum*1.7+0.03),lum*0.05,lum*0.03);return mix(c,red,e);}vec2 rot2(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}vec3 drawCube3D(vec2 uv,vec2 ctr,float size,vec3 rot,vec3 base,float fade){vec2 d0=uv-ctr;float bound=size*1.95;if(abs(d0.x)>bound||abs(d0.y)>bound)return vec3(0.0);vec2 p=d0/size;float cx=cos(rot.x),sx=sin(rot.x);float cy=cos(rot.y),sy=sin(rot.y);float cz=cos(rot.z),sz=sin(rot.z);mat3 Rx=mat3(1.0,0.0,0.0,0.0,cx,-sx,0.0,sx,cx);mat3 Ry=mat3(cy,0.0,sy,0.0,1.0,0.0,-sy,0.0,cy);mat3 Rz=mat3(cz,-sz,0.0,sz,cz,0.0,0.0,0.0,1.0);mat3 R=Rz*Ry*Rx;float bestZ=-10.0;vec3 bestCol=vec3(0.0);float found=0.0;for(int i=0;i<6;i++){vec3 n;vec3 v0,v1,v2,v3;if(i==0){n=vec3(1.0,0.0,0.0);v0=vec3(1,-1,-1);v1=vec3(1,1,-1);v2=vec3(1,1,1);v3=vec3(1,-1,1);}else if(i==1){n=vec3(-1.0,0.0,0.0);v0=vec3(-1,-1,-1);v1=vec3(-1,-1,1);v2=vec3(-1,1,1);v3=vec3(-1,1,-1);}else if(i==2){n=vec3(0.0,1.0,0.0);v0=vec3(-1,1,-1);v1=vec3(-1,1,1);v2=vec3(1,1,1);v3=vec3(1,1,-1);}else if(i==3){n=vec3(0.0,-1.0,0.0);v0=vec3(-1,-1,-1);v1=vec3(1,-1,-1);v2=vec3(1,-1,1);v3=vec3(-1,-1,1);}else if(i==4){n=vec3(0.0,0.0,1.0);v0=vec3(-1,-1,1);v1=vec3(1,-1,1);v2=vec3(1,1,1);v3=vec3(-1,1,1);}else{n=vec3(0.0,0.0,-1.0);v0=vec3(1,-1,-1);v1=vec3(-1,-1,-1);v2=vec3(-1,1,-1);v3=vec3(1,1,-1);}vec3 rn=R*n;if(rn.z<-0.05)continue;vec3 rv0=R*v0,rv1=R*v1,rv2=R*v2,rv3=R*v3;vec2 s0=rv0.xy,s1=rv1.xy,s2=rv2.xy,s3=rv3.xy;float d1=sign((s1.x-s0.x)*(p.y-s0.y)-(s1.y-s0.y)*(p.x-s0.x));float d2=sign((s2.x-s1.x)*(p.y-s1.y)-(s2.y-s1.y)*(p.x-s1.x));float d3=sign((s0.x-s2.x)*(p.y-s2.y)-(s0.y-s2.y)*(p.x-s2.x));float inside1=(d1==d2&&d2==d3)?1.0:0.0;float e1=sign((s2.x-s0.x)*(p.y-s0.y)-(s2.y-s0.y)*(p.x-s0.x));float e2=sign((s3.x-s2.x)*(p.y-s2.y)-(s3.y-s2.y)*(p.x-s2.x));float e3=sign((s0.x-s3.x)*(p.y-s3.y)-(s0.y-s3.y)*(p.x-s3.x));float inside2=(e1==e2&&e2==e3)?1.0:0.0;float inside=max(inside1,inside2);if(inside>0.5){vec3 Ld=normalize(vec3(-0.4,-0.6,0.7));float lam=max(0.0,dot(rn,Ld))*0.7+0.3;vec3 c=base*lam;c+=vec3(0.15,0.15,0.15)*pow(max(0.0,dot(rn,vec3(0.0,0.0,1.0))),4.0);float zAvg=(rv0.z+rv1.z+rv2.z+rv3.z)*0.25;if(zAvg>bestZ){bestZ=zAvg;bestCol=c;}found=1.0;}}return bestCol*found*fade;}float frameBox(vec2 p,vec2 c,float s,float w,float rot){vec2 q=rot2(p-c,-rot);float outer=max(abs(q.x),abs(q.y));return smoothstep(w,w*0.30,abs(outer-s));}void main(){vec2 uv=(v_uv-0.5)*2.0;uv.x*=u_res.x/max(u_res.y,1.0);float t=u_time;float r=length(uv);float ang=atan(uv.y,uv.x);float rr=max(r,0.0009);float depth=0.26/rr;float star=1.0+0.22*sin((ang+depth*0.55)*6.0);float dmod=depth*star;float phase=fract(dmod*1.15-t*0.75);float band=clamp(1.0-min(1.0,abs(phase-0.5)*2.0/0.62),0.0,1.0);band=pow(band,1.25);float steps=fract(dmod*2.3-t*1.5);float stepEdge=smoothstep(0.0,0.12,steps)*smoothstep(1.0,0.88,steps);band*=0.65+0.35*stepEdge;float nearFade=smoothstep(2.1,0.30,r);float coreHole=smoothstep(0.015,0.16,r);vec3 col=mix(vec3(0.012,0.085,0.028),vec3(0.06,0.60,0.16),band);col=mix(col,vec3(0.50,1.0,0.45),pow(band,3.0)*0.9);col*=nearFade*coreHole;col+=vec3(0.80,1.0,0.99)*exp(-r*8.5)*1.5;col+=vec3(0.28,0.90,0.48)*exp(-r*2.6)*0.42;for(int i=0;i<13;i++){float fi=float(i);float sd=fi*7.13+1.7;float sp=(0.1875+h11(sd)*0.125)*u_speed;float z=fract(t*sp+h11(sd+3.1))*28.0-27.9;float z_eye=z+28.0;if(z_eye<0.1)continue;float size=0.0312*(1.0/z_eye);float px_size=size*u_res.y;if(px_size<1.0)continue;float baseR=0.3+h11(sd+9.0)*0.2;float ang2=h11(sd+5.5)*6.2831;vec2 cp=vec2(cos(ang2),sin(ang2))*baseR*(1.0/z_eye);if(abs(cp.x)>3.0||abs(cp.y)>3.0)continue;float bnd=size*2.0;if(abs(uv.x-cp.x)>bnd||abs(uv.y-cp.y)>bnd)continue;vec3 rot=vec3(t*(0.4+h11(sd+13.0)*0.8)*u_speed+fi*1.7,t*(0.3+h11(sd+19.0)*0.6)*u_speed+fi*2.3,t*(0.2+h11(sd+23.0)*0.5)*u_speed+fi*0.9);vec3 cc;float pk=h11(sd+17.0);if(pk<0.16)cc=vec3(0.86,0.10,0.10);else if(pk<0.32)cc=vec3(0.12,0.32,0.88);else if(pk<0.56)cc=vec3(0.10,0.74,0.22);else if(pk<0.70)cc=vec3(0.86,0.70,0.12);else if(pk<0.84)cc=vec3(0.64,0.64,0.68);else if(pk<0.94)cc=vec3(0.56,0.36,0.18);else cc=vec3(0.30,0.70,0.86);float fade=smoothstep(0.1,0.2,z_eye);vec3 cube=drawCube3D(uv,cp,size,rot,cc,fade);float lum=max(max(cube.r,cube.g),cube.b);col=mix(col,cube,clamp(lum*3.0,0.0,1.0));}for(int j=0;j<8;j++){float fj=float(j);float sd=fj*13.77+4.2;float sp=(0.15+h11(sd)*0.10)*u_speed;float z=fract(t*sp+h11(sd+2.0))*28.0-27.9;float z_eye=z+28.0;if(z_eye<0.1)continue;float size=0.0234*(1.0/z_eye);float px_size=size*u_res.y;if(px_size<1.0)continue;float baseR=0.3+h11(sd+9.0)*0.2;float ang2=h11(sd+5.5)*6.2831;vec2 cp=vec2(cos(ang2),sin(ang2))*baseR*(1.0/z_eye);if(abs(cp.x)>3.0||abs(cp.y)>3.0)continue;float bnd=size*1.6;if(abs(uv.x-cp.x)>bnd||abs(uv.y-cp.y)>bnd)continue;float f=frameBox(uv,cp,size,size*0.22,t*0.3+fj);float fade=smoothstep(0.1,0.2,z_eye);col+=vec3(0.96,1.0,0.98)*f*fade*0.95;}col*=0.92+0.08*sin(t*1.6);col=bloodify(col,u_err);col=mix(col,vec3(0.15,0.0,0.0),u_err*0.32);gl_FragColor=vec4(col,1.0);}`;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { gl.deleteShader(o); return null; } return o; };
      const vs = sh(gl.VERTEX_SHADER, TUNNEL_VS), fs = sh(gl.FRAGMENT_SHADER, TUNNEL_FS);
      if (!vs || !fs) return null;
      const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, 'a_pos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      const uTime = gl.getUniformLocation(prog, 'u_time'), uRes = gl.getUniformLocation(prog, 'u_res'), uErr = gl.getUniformLocation(prog, 'u_err'), uSpeed = gl.getUniformLocation(prog, 'u_speed');
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      let needResize = true;
      const onWinResize = () => { needResize = true; };
      window.addEventListener('resize', onWinResize);
      window.addEventListener('orientationchange', onWinResize);
      return { running: false, raf: null, t0: performance.now(), errTarget: 0, errCurrent: 0, errStart: 0, errFrom: 0, speedCurrent: 1.0, speedTarget: 1.0, speedStart: 0, speedFrom: 1.0, _boundFrame: null, resize() { if (!needResize) return; needResize = false; const hh = 480; const ratio = innerWidth / Math.max(innerHeight, 1); const ww = Math.max(320, Math.round(hh * ratio / 2) * 2); if (canvas.width !== ww || canvas.height !== hh) { canvas.width = ww; canvas.height = hh; canvas.style.width = '100%'; canvas.style.height = '100%'; canvas.style.imageRendering = 'auto'; gl.viewport(0, 0, ww, hh); } }, setError(on) { this.errFrom = this.errCurrent; this.errTarget = on ? 1 : 0; this.errStart = performance.now(); this.speedFrom = this.speedCurrent; this.speedTarget = on ? 0.6 : 1.0; this.speedStart = performance.now(); }, boost() { this.speedFrom = this.speedCurrent; this.speedTarget = 3.5; this.speedStart = performance.now(); }, recover() { this.errFrom = this.errCurrent; this.errTarget = 0; this.errStart = performance.now(); this.speedFrom = this.speedCurrent; this.speedTarget = 1.5; this.speedStart = performance.now(); }, frame(now) { if (!this.running) return; this.raf = requestAnimationFrame(this._boundFrame); this.resize(); if (this.errCurrent !== this.errTarget) { const k = Math.min(1, (now - this.errStart) / 1500), e = k * k * (3 - 2 * k); this.errCurrent = this.errFrom + (this.errTarget - this.errFrom) * e; if (k >= 1) this.errCurrent = this.errTarget; } if (this.speedCurrent !== this.speedTarget) { const k = Math.min(1, (now - this.speedStart) / 1200), e = k * k * (3 - 2 * k); this.speedCurrent = this.speedFrom + (this.speedTarget - this.speedFrom) * e; if (k >= 1) this.speedCurrent = this.speedTarget; } gl.uniform1f(uTime, (now - this.t0) / 1000); gl.uniform2f(uRes, canvas.width, canvas.height); gl.uniform1f(uErr, this.errCurrent); gl.uniform1f(uSpeed, this.speedCurrent); gl.drawArrays(gl.TRIANGLES, 0, 6); }, start() { if (this.running) return; this.running = true; this.t0 = performance.now(); this._boundFrame = this.frame.bind(this); needResize = true; this.resize(); this.raf = requestAnimationFrame(this._boundFrame); }, stop() { this.running = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = null; window.removeEventListener('resize', onWinResize); window.removeEventListener('orientationchange', onWinResize); } };
    } catch (e) { L('tunnel', 'туннель недоступен', [], e, 'warn'); return null; }
  },

  async _load(ld) {
    ld.set(0, 1, 'Проверка...');
    const modSizes = {}; let total = 0;
    for (const m of [{ url: './map.js' }, { url: './physics.js' }, { url: './logic.js' }]) { try { const r = await fetch(m.url, { cache: 'force-cache' }); const b = await r.blob(); modSizes[m.url] = b.size; total += b.size; } catch (e) { modSizes[m.url] = 40000; total += 40000; } }
    const texIds = ['game_bg', 'health', 'health_bg', 'gameboy', 'voland_portrait', 'lmtv', 'good_night'];
    const sizes = { game_bg: 352256, health: 2278298, health_bg: 864256, gameboy: 1443840, voland_portrait: 1363149, lmtv: 4645458, good_night: 900000 };
    texIds.forEach(id => total += sizes[id] || 200000);
    Object.keys(SND_URL).forEach(() => total += 150000);
    let done = 0;
    for (const id of Object.keys(SND_URL)) { if (n % 6 === 0) ld.set(done, total, 'Звуки: ' + n + '/' + Object.keys(SND_URL).length); if (!Sfx.buf(id)) await Sfx.load(id); done += 150000; }
    ld.line4('');
    ld.set(total, total, 'Проверка целостности...');
    await new Promise(r => setTimeout(r, 300));
  },

  _initScene() {
    const B = this.B = window.BABYLON;
    this.canvas = document.createElement('canvas'); this.canvas.id = 'g1-cv';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none;background:#000;';
    this.container.appendChild(this.canvas);
    this.engine = new B.Engine(this.canvas, true, { stencil: true }, false);
    this.engine.setHardwareScalingLevel(1.1);
    this.scene = new B.Scene(this.engine);
    this.scene.clearColor = new B.Color4(0.02, 0.015, 0.035, 1);
    this.scene.fogMode = B.Scene.FOGMODE_EXP2; this.scene.fogDensity = 0.02;
    this.scene.fogColor = new B.Color3(0.06, 0.05, 0.1);
    this.camera = new B.FreeCamera('cam', new B.Vector3(0, 1.6, 0), this.scene);
    this.camera.minZ = 0.05; this.camera.maxZ = 160; this.camera.fov = 1.15;
    this.camera.inputs.clear(); this.scene.activeCamera = this.camera;
    this.amb = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), this.scene);
    this.amb.intensity = 0.72; this.amb.diffuse = new B.Color3(0.62, 0.6, 0.78);
    this.amb.groundColor = new B.Color3(0.2, 0.17, 0.26);
    this.dirLight = new B.DirectionalLight('dir', new B.Vector3(-0.4, -1, -0.3), this.scene);
    this.dirLight.intensity = 0.45; this.dirLight.diffuse = new B.Color3(0.7, 0.7, 0.9);
    this.dirLight.position = new B.Vector3(20, 30, 20);
    try { this.shadowGen = new B.ShadowGenerator(1024, this.dirLight); this.shadowGen.useBlurExponentialShadowMap = true; this.shadowGen.blurKernel = 16; } catch (e) {}
    this.flash = new B.SpotLight('flash', new B.Vector3(0, 0, 0), new B.Vector3(0, 0, 1), Math.PI / 3.4, 8, this.scene);
    this.flash.diffuse = new B.Color3(1, 0.96, 0.85); this.flash.intensity = 0; this.flash.range = 26;
    this.flashCone = B.MeshBuilder.CreateCylinder('cone', { diameterTop: 3.4, diameterBottom: 0.12, height: 10, tessellation: 16 }, this.scene);
    const coneM = new B.StandardMaterial('coneM', this.scene);
    coneM.emissiveColor = new B.Color3(1, 0.92, 0.7); coneM.alpha = 0.07; coneM.disableLighting = true; coneM.backFaceCulling = false;
    this.flashCone.material = coneM; this.flashCone.isPickable = false; this.flashCone.setEnabled(false);
    try { this.glow = new B.GlowLayer('gl', this.scene); this.glow.intensity = 0.7; } catch (e) {}
    try { this.pipe = new B.DefaultRenderingPipeline('pp', true, this.scene, [this.camera]); this.pipe.fxaaEnabled = true; this.pipe.bloomEnabled = true; this.pipe.bloomThreshold = 0.6; this.pipe.bloomWeight = 0.5; this.pipe.bloomKernel = 48; this.pipe.grainEnabled = true; if (this.pipe.grain) { this.pipe.grain.intensity = 6; this.pipe.grain.animated = true; } this.pipe.imageProcessing.contrast = 1.25; this.pipe.imageProcessing.exposure = 1.05; this.pipe.imageProcessing.toneMappingEnabled = true; this.pipe.imageProcessing.vignetteEnabled = true; this.pipe.imageProcessing.vignetteWeight = 3.2; } catch (e) {}
  },

  _buildWorld() {
    const B = this.B, scene = this.scene;
    this.mats = {};
    const std = (name, hex, opts = {}) => { const mm = new B.StandardMaterial(name, scene); mm.diffuseColor = B.Color3.FromHexString(hex); mm.specularColor = new B.Color3(opts.spec ?? 0.1, opts.spec ?? 0.1, opts.spec ?? 0.12); if (opts.emis) mm.emissiveColor = B.Color3.FromHexString(opts.emis); if (opts.alpha != null) mm.alpha = opts.alpha; return mm; };
    this.mats.wall = std('wall', '#4a3a2e'); this.mats.wall2 = std('wall2', '#5a4636'); this.mats.floorW = std('floorW', '#5a4632'); this.mats.floorC = std('floorC', '#6b1f2a'); this.mats.floorS = std('floorS', '#2e2e33');
    this.mats.wood = std('wood', '#4a2f1d'); this.mats.woodD = std('woodD', '#2e1c10'); this.mats.gold = std('gold', '#caa24a', { spec: 0.6, emis: '#3a2c10' });
    this.mats.cloth = std('cloth', '#7a1f24'); this.mats.sheet = std('sheet', '#d8cdb8'); this.mats.metal = std('metal', '#88888f', { spec: 0.7 });
    this.mats.dark = std('dark', '#15121a'); this.mats.lamp = std('lamp', '#ffe6b0', { emis: '#ff9a40' });
    this.mats.boo = std('boo', '#f4faff', { emis: '#cdeaff', alpha: 0.9 });
    this.mats.booMouth = std('booMouth', '#c0202a', { emis: '#7a0e14' });
    this.mats.booTongue = std('booTongue', '#e07a86', { emis: '#5a2028' });
    this.mats.booFang = std('booFang', '#ffffff', { emis: '#888' });
    this.mats.booBrow = std('booBrow', '#3a3a5a', { emis: '#101020' });
    this.mats.vol = std('vol', '#141018', { emis: '#0a0810' }); this.mats.volEye = std('volEye', '#000000', { emis: '#ff1414' });
    this.mats.glass = std('glass', '#bcd8e8', { alpha: 0.34, spec: 0.9 }); this.mats.sky = std('sky', '#1a2038', { emis: '#2a3458' });
    this.mats.tv = std('tv', '#1a1a22', { emis: '#334' }); this.mats.rug = std('rug', '#7a2c3c');
    this.mats.book = std('book', '#9a7248'); this.mats.plant = std('plant', '#3a7a3a');
    this.mats.frame = std('frame', '#5a4228'); this.mats.paint = std('paint', '#7a6488', { emis: '#241a30' });
    this.mats.mirror = std('mirror', '#dceaf2', { spec: 0.95, emis: '#334' });

    this.interactables = []; this.lights = []; this.doors = new Map(); this.windows = [];
    const box = (nm, w, h, d, mat, x, y, z, p, ry) => { const b = B.MeshBuilder.CreateBox(nm, { width: w, height: h, depth: d }, scene); b.material = mat; b.position.set(x, y, z); if (p) b.parent = p; if (ry) b.rotation.y = ry; b.receiveShadows = true; b.checkCollisions = true; return b; };
    const WALL_H = 3.2;
    for (const fk of Object.keys(MAP.floors)) { const floor = MAP.floors[fk]; const yBase = (parseInt(fk) - 1) * 4; for (const r of floor.rooms) { const g = new B.TransformNode('room' + r.id, scene); g.parent = scene; g.position.y = yBase; const fm = r.type === 'lux' ? this.mats.floorC : (r.type === 'toilet' || r.type === 'balcony' || r.type === 'attic' || r.type === 'stairs') ? this.mats.floorS : this.mats.floorW; box('fl', r.w, 0.2, r.d, fm, r.x + r.w / 2, -0.1, r.z + r.d / 2, g); if (r.type !== 'balcony') box('cl', r.w, 0.15, r.d, this.mats.wall2, r.x + r.w / 2, WALL_H + 0.07, r.z + r.d / 2, g); const wm = r.type === 'hall' ? this.mats.wall2 : this.mats.wall; const openings = (r.doors || []).map(d => ({ side: d.side, pos: d.pos })); const segs = (fixed, a, b, side) => { const os = openings.filter(o => o.side === side).map(o => o.pos).sort((p, q) => p - q); let cur = a; for (const o of os) { const op = a + o.pos * (b - a); if (op - 0.6 > cur) { if (side === 'n' || side === 's') box('w', op - cur, WALL_H, 0.25, wm, (cur + op) / 2, WALL_H / 2, fixed, g); else box('w', 0.25, WALL_H, op - cur, wm, fixed, WALL_H / 2, (cur + op) / 2, g); } cur = op + 0.6; } if (b > cur) { if (side === 'n' || side === 's') box('w', b - cur, WALL_H, 0.25, wm, (cur + b) / 2, WALL_H / 2, fixed, g); else box('w', 0.25, WALL_H, b - cur, wm, fixed, WALL_H / 2, (cur + b) / 2, g); } }; if (r.type !== 'balcony') { segs(r.x, r.z, r.z + r.d, 'w'); segs(r.x + r.w, r.z, r.z + r.d, 'e'); segs(r.z, r.x, r.x + r.w, 'n'); segs(r.z + r.d, r.x, r.x + r.w, 's'); } else { box('rn', r.w, 0.9, 0.12, this.mats.woodD, r.x + r.w / 2, 0.45, r.z, g); box('re', 0.12, 0.9, r.d, this.mats.woodD, r.x + r.w, 0.45, r.z + r.d / 2, g); box('rw', 0.12, 0.9, r.d, this.mats.woodD, r.x, 0.45, r.z + r.d / 2, g); } for (const wn of (r.windows || [])) { const wx = wn === 'w' ? r.x : wn === 'e' ? r.x + r.w : r.x + r.w / 2; const wz = wn === 'n' ? r.z : wn === 's' ? r.z + r.d : r.z + r.d / 2; const horiz = wn === 'n' || wn === 's'; box('wf', horiz ? 1.4 : 0.16, 1.2, horiz ? 0.16 : 1.4, this.mats.woodD, wx, 1.7, wz, g); box('wg', horiz ? 1.3 : 0.06, 1.1, horiz ? 0.06 : 1.3, this.mats.glass, wx, 1.7, wz, g); const sky = box('sky', horiz ? 3 : 0.2, 2.4, horiz ? 0.2 : 3, this.mats.sky, wx + (wn === 'w' ? -1.6 : wn === 'e' ? 1.6 : 0), 1.7, wz + (wn === 'n' ? -1.6 : wn === 's' ? 1.6 : 0), g); sky.checkCollisions = false; sky.isPickable = false; this.windows.push({ x: wx, z: wz, floor: parseInt(fk), side: wn, mesh: sky }); } const spots = []; if (r.type === 'room' || r.type === 'lux') { spots.push({ x: r.x + r.w - 1.4, z: r.z + 1.2, ry: 0 }, { x: r.x + r.w - 1.4, z: r.z + r.d - 1.2, ry: Math.PI }, { x: r.x + 1.2, z: r.z + 1.0, ry: Math.PI / 2 }, { x: r.x + 1.2, z: r.z + r.d - 1.0, ry: -Math.PI / 2 }, { x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + r.w / 2 + 1.2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + r.w / 2 - 1.2, z: r.z + 0.6, ry: 0 }, { x: r.x + 0.6, z: r.z + r.d / 2, ry: Math.PI / 2 }); } else if (r.type === 'hall') { for (let i = 0; i < 6; i++) spots.push({ x: r.x + 1 + (i % 3) * 3.4, z: r.z + 2 + Math.floor(i / 3) * 4, ry: 0 }); for (let i = 0; i < 5; i++) spots.push({ x: r.x + 2 + i * 4.2, z: r.z + r.d - 2, ry: Math.PI }); spots.push({ x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + 1, z: r.z + 1, ry: 0 }); } else if (r.type === 'toilet') spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 }, { x: r.x + r.w / 2, z: r.z + r.d - 1, ry: Math.PI }, { x: r.x + 0.6, z: r.z + r.d / 2, ry: Math.PI / 2 }); else if (r.type === 'attic') spots.push({ x: r.x + 1, z: r.z + 1, ry: 0 }, { x: r.x + 3, z: r.z + 1, ry: Math.PI }, { x: r.x + 2, z: r.z + 2, ry: 0 }); else if (r.type === 'balcony') spots.push({ x: r.x + 2, z: r.z + 2, ry: 0 }, { x: r.x + r.w - 2, z: r.z + 2, ry: Math.PI }, { x: r.x + r.w / 2, z: r.z + 1, ry: 0 }); else if (r.type === 'stairs') spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 }, { x: r.x + 0.6, z: r.z + r.d - 1, ry: Math.PI / 2 }); (r.furn || []).forEach((f, i) => { const sp = spots[i % spots.length]; if (!sp) return; if (f === 'bed') { const bg = new B.TransformNode('bed', scene); bg.parent = g; bg.position.set(sp.x, 0, sp.z); bg.rotation.y = sp.ry; box('bf', 2.1, 0.35, 1.3, this.mats.woodD, 0, 0.18, 0, bg); box('bm', 2.0, 0.22, 1.2, this.mats.sheet, 0, 0.45, 0, bg); box('bb', 1.4, 0.1, 1.24, this.mats.cloth, -0.25, 0.58, 0, bg); box('bp', 0.45, 0.14, 0.9, this.mats.sheet, 0.75, 0.62, 0, bg); box('bh', 0.12, 0.9, 1.3, this.mats.wood, 1.05, 0.5, 0, bg); } else if (f === 'bed2') { const bg = new B.TransformNode('bed2', scene); bg.parent = g; bg.position.set(sp.x, 0, sp.z); bg.rotation.y = sp.ry; box('bf', 2.4, 0.35, 1.7, this.mats.woodD, 0, 0.18, 0, bg); box('bm', 2.3, 0.22, 1.6, this.mats.sheet, 0, 0.45, 0, bg); box('bb', 1.6, 0.1, 1.64, this.mats.cloth, -0.3, 0.58, 0, bg); box('bp1', 0.45, 0.14, 0.7, this.mats.sheet, 0.85, 0.62, -0.4, bg); box('bp2', 0.45, 0.14, 0.7, this.mats.sheet, 0.85, 0.62, 0.4, bg); box('bh', 0.14, 1.1, 1.7, this.mats.wood, 1.2, 0.6, 0, bg); box('hcap', 0.2, 0.1, 1.8, this.mats.gold, 1.2, 1.18, 0, bg); } else if (f === 'wardrobe') { const wg = new B.TransformNode('ward', scene); wg.parent = g; wg.position.set(sp.x, 0, sp.z); wg.rotation.y = sp.ry; box('wb', 1.1, 2.2, 0.6, this.mats.wood, 0, 1.1, 0, wg); const dl = box('wdl', 0.52, 2.0, 0.06, this.mats.woodD, -0.27, 1.1, 0.33, wg); const dr = box('wdr', 0.52, 2.0, 0.06, this.mats.woodD, 0.27, 1.1, 0.33, wg); dl.setPivotPoint(new B.Vector3(0.26, 0, 0)); dr.setPivotPoint(new B.Vector3(-0.26, 0, 0)); box('wc', 1.3, 0.1, 0.8, this.mats.gold, 0, 2.35, 0, wg); box('wsh', 1.0, 0.05, 0.5, this.mats.woodD, 0, 1.4, 0, wg); this.interactables.push({ kind: 'wardrobe', node: wg, doors: [dl, dr], open: 0, target: 0, x: sp.x, z: sp.z, room: r.id, coins: rndI(1, 3), looted: false }); } else if (f === 'chest') { const cg = new B.TransformNode('chest', scene); cg.parent = g; cg.position.set(sp.x, 0, sp.z); cg.rotation.y = sp.ry; box('cb', 0.9, 0.45, 0.55, this.mats.woodD, 0, 0.24, 0, cg); const lid = box('cl', 0.94, 0.16, 0.58, this.mats.wood, 0, 0.55, 0, cg); lid.setPivotPoint(new B.Vector3(0, -0.08, -0.29)); box('cb1', 0.95, 0.06, 0.56, this.mats.metal, 0, 0.3, 0, cg); box('cb2', 0.95, 0.06, 0.56, this.mats.metal, 0, 0.12, 0, cg); box('clk', 0.12, 0.14, 0.06, this.mats.gold, 0, 0.42, 0.29, cg); this.interactables.push({ kind: 'chest', node: cg, lid, open: 0, target: 0, x: sp.x, z: sp.z, room: r.id, coins: rndI(1, 4), looted: false }); } else if (f === 'table') { const tg = new B.TransformNode('table', scene); tg.parent = g; tg.position.set(sp.x, 0, sp.z); tg.rotation.y = sp.ry; box('tt', 1.2, 0.08, 0.8, this.mats.wood, 0, 0.76, 0, tg); box('tsk', 1.0, 0.04, 0.6, this.mats.woodD, 0, 0.7, 0, tg); for (const [lx, lz] of [[-0.5, -0.3], [-0.5, 0.3], [0.5, -0.3], [0.5, 0.3]]) box('tl', 0.09, 0.74, 0.09, this.mats.woodD, lx, 0.37, lz, tg); } else if (f === 'chair') { const cg = new B.TransformNode('chair', scene); cg.parent = g; cg.position.set(sp.x, 0, sp.z); cg.rotation.y = sp.ry; box('cs', 0.45, 0.06, 0.45, this.mats.wood, 0, 0.45, 0, cg); box('cu', 0.42, 0.08, 0.42, this.mats.cloth, 0, 0.5, 0, cg); box('cbk', 0.45, 0.6, 0.06, this.mats.wood, 0, 0.78, -0.2, cg); for (const [lx, lz] of [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]]) box('clg', 0.06, 0.44, 0.06, this.mats.woodD, lx, 0.22, lz, cg); } else if (f === 'lamp') { const lg = new B.TransformNode('lamp', scene); lg.parent = g; lg.position.set(sp.x, 0, sp.z); lg.rotation.y = sp.ry; box('lb', 0.3, 0.06, 0.3, this.mats.metal, 0, 0.03, 0, lg); box('lp', 0.06, 1.5, 0.06, this.mats.metal, 0, 0.78, 0, lg); box('ls', 0.3, 0.4, 0.3, this.mats.lamp, 0, 1.65, 0, lg); const li = new B.PointLight('lampL' + Math.random(), new B.Vector3(sp.x, 1.55, sp.z), scene); li.diffuse = new B.Color3(1, 0.82, 0.55); li.intensity = 1.1; li.range = 9; this.lights.push(li); } else if (f === 'gramophone') { const gg = new B.TransformNode('gram', scene); gg.parent = g; gg.position.set(sp.x, 0, sp.z); gg.rotation.y = sp.ry; box('gb', 0.7, 0.35, 0.55, this.mats.woodD, 0, 0.18, 0, gg); const horn = box('gh', 0.7, 0.7, 0.12, this.mats.gold, 0.1, 0.7, 0, gg); horn.rotation.z = -0.5; box('gd', 0.4, 0.03, 0.4, this.mats.dark, -0.1, 0.38, 0, gg); box('gar', 0.04, 0.3, 0.04, this.mats.metal, 0.05, 0.5, 0.1, gg); this.interactables.push({ kind: 'gramophone', node: gg, x: sp.x, z: sp.z, room: r.id, playing: false, src: null }); } else if (f === 'radio') { const rg = new B.TransformNode('radio', scene); rg.parent = g; rg.position.set(sp.x, 0, sp.z); rg.rotation.y = sp.ry; box('rb', 0.6, 0.4, 0.3, this.mats.wood, 0, 0.2, 0, rg); box('rf', 0.5, 0.02, 0.28, this.mats.dark, 0, 0.22, 0.16, rg); box('rk', 0.08, 0.05, 0.08, this.mats.gold, 0.15, 0.22, 0.18, rg); box('rk2', 0.08, 0.05, 0.08, this.mats.gold, -0.15, 0.22, 0.18, rg); box('rg', 0.4, 0.02, 0.02, this.mats.metal, 0, 0.36, 0.16, rg); this.interactables.push({ kind: 'radio', node: rg, x: sp.x, z: sp.z, room: r.id, playing: false, src: null }); } else if (f === 'counter') { const cg = new B.TransformNode('counter', scene); cg.parent = g; cg.position.set(sp.x, 0, sp.z); cg.rotation.y = sp.ry; box('cb1', 2.2, 1.0, 0.6, this.mats.woodD, 0, 0.5, 0, cg); box('ct', 2.4, 0.08, 0.8, this.mats.wood, 0, 1.04, 0, cg); box('cf', 2.2, 0.6, 0.05, this.mats.wood, 0, 0.5, 0.31, cg); } else if (f === 'sink') { const sg = new B.TransformNode('sink', scene); sg.parent = g; sg.position.set(sp.x, 0, sp.z); sg.rotation.y = sp.ry; box('sc', 0.7, 0.8, 0.5, this.mats.wood, 0, 0.4, 0, sg); box('sb', 0.7, 0.2, 0.5, this.mats.glass, 0, 0.85, 0, sg); box('st', 0.05, 0.25, 0.05, this.mats.metal, 0, 1.05, -0.15, sg); } else if (f === 'toilet') { const tg = new B.TransformNode('toilet', scene); tg.parent = g; tg.position.set(sp.x, 0, sp.z); tg.rotation.y = sp.ry; box('tb', 0.45, 0.4, 0.6, this.mats.sheet, 0, 0.2, 0.1, tg); box('tt', 0.45, 0.5, 0.25, this.mats.sheet, 0, 0.45, -0.3, tg); box('tl', 0.06, 0.1, 0.06, this.mats.metal, 0, 0.72, -0.3, tg); } else if (f === 'bookshelf') { const bg = new B.TransformNode('shelf', scene); bg.parent = g; bg.position.set(sp.x, 0, sp.z); bg.rotation.y = sp.ry; box('sbk', 1.4, 2.0, 0.4, this.mats.woodD, 0, 1.0, 0, bg); for (let y = 0.4; y < 1.9; y += 0.5) { box('sh', 1.3, 0.04, 0.38, this.mats.wood, 0, y, 0, bg); for (let bx = -0.55; bx < 0.55; bx += 0.12) { const h = rnd(0.25, 0.4); box('bk', 0.1, h, 0.3, Math.random() < 0.5 ? this.mats.book : this.mats.cloth, bx, y + h / 2 + 0.02, 0, bg); } } } else if (f === 'painting') { const pg = new B.TransformNode('paint', scene); pg.parent = g; pg.position.set(sp.x, 0, sp.z); pg.rotation.y = sp.ry; box('pf', 0.9, 0.7, 0.06, this.mats.frame, 0, 1.7, 0, pg); box('pc', 0.78, 0.58, 0.02, this.mats.paint, 0, 1.7, 0.04, pg); } else if (f === 'mirror') { const mg = new B.TransformNode('mirror', scene); mg.parent = g; mg.position.set(sp.x, 0, sp.z); mg.rotation.y = sp.ry; box('mf', 0.8, 1.2, 0.06, this.mats.frame, 0, 1.5, 0, mg); box('mg', 0.68, 1.08, 0.02, this.mats.mirror, 0, 1.5, 0.04, mg); } else if (f === 'rug') { const rg = new B.TransformNode('rug', scene); rg.parent = g; rg.position.set(sp.x, 0, sp.z); rg.rotation.y = sp.ry; box('rg', 2.0, 0.03, 1.4, this.mats.rug, 0, 0.02, 0, rg); } else if (f === 'plant') { const pg = new B.TransformNode('plant', scene); pg.parent = g; pg.position.set(sp.x, 0, sp.z); pg.rotation.y = sp.ry; box('pot', 0.3, 0.4, 0.4, this.mats.woodD, 0, 0.2, 0, pg); box('leaf', 0.5, 0.5, 0.5, this.mats.plant, 0, 0.7, 0, pg); box('leaf2', 0.35, 0.35, 0.35, this.mats.plant, 0.15, 0.9, 0.1, pg); box('leaf3', 0.3, 0.3, 0.3, this.mats.plant, -0.15, 0.85, -0.1, pg); } else if (f === 'tv') { const tg = new B.TransformNode('tv', scene); tg.parent = g; tg.position.set(sp.x, 0, sp.z); tg.rotation.y = sp.ry; box('tvb', 1.4, 1.1, 0.25, this.mats.woodD, 0, 0.7, 0, tg); const scr = box('tvs', 1.2, 0.85, 0.03, this.mats.tv, 0, 0.75, 0.14, tg); box('tvd', 1.5, 0.1, 0.4, this.mats.woodD, 0, 0.1, 0, tg); this.interactables.push({ kind: 'tv', node: tg, screen: scr, x: sp.x, z: sp.z, room: r.id, video: null }); } }); } for (const r of floor.rooms) { for (const d of (r.doors || [])) { const key = r.id + '|' + d.to; if (this.doors.has(key)) continue; const horiz = d.side === 'n' || d.side === 's'; const dx = horiz ? r.x + d.pos * r.w : (d.side === 'w' ? r.x : r.x + r.w); const dz = horiz ? (d.side === 'n' ? r.z : r.z + r.d) : r.z + d.pos * r.d; const dg = new B.TransformNode('door' + key, scene); dg.parent = scene; dg.position.set(dx, yBase, dz); const panel = box('dp', horiz ? 1.2 : 0.1, WALL_H - 0.4, horiz ? 0.1 : 1.2, this.mats.woodD, 0, (WALL_H - 0.4) / 2, 0, dg); panel.setPivotPoint(new B.Vector3(horiz ? -0.6 : 0, 0, horiz ? 0 : -0.6)); box('dk', 0.07, 0.07, 0.07, this.mats.gold, horiz ? 0.5 : 0.08, 1.1, horiz ? 0.08 : 0.5, dg); box('dpl', horiz ? 1.0 : 0.06, 1.2, horiz ? 0.06 : 1.0, this.mats.wood, 0, 1.0, horiz ? 0.06 : 0, dg); panel.isPickable = true; panel.metadata = { type: 'door', key }; this.doors.set(key, { closed: true, locked: Math.random() < 0.22, mesh: panel, node: dg, angle: 0, target: 0, room: r.id, to: d.to, horiz }); } } }
    const pool = ALL_ROOMS.filter(o => o.r.type !== 'stairs' && o.r.type !== 'attic' && o.r.type !== 'balcony');
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, C.BOO_TOTAL);
    this.boos = shuffled.map((o, i) => new Boo(this.B, this.scene, this.mats, i, o.r.id, o.floor));
    this.voland = new Voland(this.B, this.scene, this.mats);
    const coinMat = this.mats.gold;
    for (let i = 0; i < 8; i++) { const o = pick(pool); const c = this.B.MeshBuilder.CreateCylinder('coin' + i, { diameter: 0.22, height: 0.04, tessellation: 14 }, this.scene); c.material = coinMat; c.position.set(o.r.x + rnd(1, o.r.w - 1), (o.floor - 1) * 4 + 0.4, o.r.z + rnd(1, o.r.d - 1)); c.rotation.x = Math.PI / 2; this.coins.push({ mesh: c, x: o.r.x + rnd(1, o.r.w - 1), z: o.r.z + rnd(1, o.r.d - 1), floor: o.floor, collected: false }); }
    for (let i = 0; i < 3; i++) { const o = pick(pool); const k = this.B.MeshBuilder.CreateBox('key' + i, { width: 0.32, height: 0.05, depth: 0.12 }, this.scene); k.material = coinMat; k.position.set(o.r.x + rnd(1, o.r.w - 1), (o.floor - 1) * 4 + 0.15, o.r.z + rnd(1, o.r.d - 1)); this.keys.push({ mesh: k, x: o.r.x + rnd(1, o.r.w - 1), z: o.r.z + rnd(1, o.r.d - 1), floor: o.floor, collected: false, bob: rnd(0, 6) }); }
  },

  _buildHUD() {
    const st = document.createElement('style');
    st.textContent = `#g1-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;transition:opacity .5s;}#g1-hud button,#g1-joy{pointer-events:auto;}#g1-room{position:absolute;top:10px;left:14px;font-size:18px;color:#fff;opacity:0;text-shadow:0 2px 8px #000;letter-spacing:1px;}#g1-pause{position:absolute;top:8px;left:50%;transform:translateX(-50%);width:42px;height:34px;border-radius:10px;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.4);color:#f4d488;font-size:15px;display:flex;align-items:center;justify-content:center;cursor:pointer;}#g1-health{position:absolute;left:14px;top:34px;width:80px;height:80px;}#g1-heart-bg{position:absolute;inset:0;background:url('${window.GameAssets?.health_bg || './Текстуры/Здоровье/Здоровье фон.png'}') center/contain no-repeat;opacity:.85;}#g1-heart-fill{position:absolute;inset:0;background:url('${window.GameAssets?.health || './Текстуры/Здоровье/Здоровье.png'}') center/contain no-repeat;transform-origin:center center;}#g1-hp{position:absolute;left:14px;top:116px;color:#fff;font-size:12px;text-shadow:0 1px 3px #000;}#g1-stamina{position:absolute;left:14px;top:130px;width:80px;height:6px;background:rgba(0,0,0,.5);border-radius:3px;overflow:hidden;}#g1-stamina-fill{height:100%;width:100%;background:linear-gradient(90deg,#3a8,#5BE584);}#g1-cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#fff;border-radius:50%;box-shadow:0 0 4px #000;}#g1-use{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border:2px solid #5BE584;border-radius:50%;opacity:0;transition:opacity .2s;}#g1-stuck{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;height:14px;background:rgba(0,0,0,.6);border:2px solid #f55;border-radius:8px;display:none;}#g1-stuck-fill{height:100%;width:0;background:linear-gradient(90deg,#f55,#fa0);}#g1-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s ease;}#g1-controls.on{opacity:1;}.g1-btn{position:absolute;pointer-events:auto;width:64px;height:64px;border-radius:50%;background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:26px;display:flex;align-items:center;justify-content:center;-webkit-user-select:none;user-select:none;}.g1-btn:active{background:rgba(120,30,30,.75);}.g1-btn.held{background:rgba(150,40,40,.8);border-color:#f55;}#g1-joy{position:absolute;left:20px;bottom:120px;width:124px;height:124px;border-radius:50%;background:rgba(30,20,25,.4);border:2px solid #644;pointer-events:auto;}#g1-joy-n{position:absolute;left:50%;top:50%;width:54px;height:54px;border-radius:50%;background:rgba(160,60,60,.7);transform:translate(-50%,-50%);pointer-events:none;}#g1-streamer{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:60;}#g1-streamer img{width:100vw;height:auto;}#g1-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity 1.5s ease;z-index:70;}#g1-lose{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000;z-index:71;}#g1-lose img{width:100vw;height:auto;}#g1-results{position:absolute;inset:0;background:rgba(5,4,7,.97);display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;z-index:80;color:#fff;pointer-events:auto;}#g1-results h2{font-size:40px;letter-spacing:3px;}#g1-results .rs{font-size:17px;color:#ccc;}#g1-results button{margin-top:14px;padding:12px 34px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font-family:inherit;font-size:15px;cursor:pointer;}#g1-dmg{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px rgba(200,0,0,0);transition:box-shadow .3s;}#g1-vign{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 140px rgba(0,0,0,.7);}#g1-tip{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#f4d488;font-size:14px;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .5s;pointer-events:none;}`;
    document.head.appendChild(st);
    const hud = document.createElement('div'); hud.id = 'g1-hud';
    hud.innerHTML = `<div id="g1-room"></div><div id="g1-pause" title="Пауза">❚❚</div><div id="g1-health"><div id="g1-heart-bg"></div><div id="g1-heart-fill"></div></div><div id="g1-hp">100</div><div id="g1-stamina"><div id="g1-stamina-fill"></div></div><div id="g1-cross"></div><div id="g1-use"></div><div id="g1-stuck"><div id="g1-stuck-fill"></div></div><div id="g1-vign"></div><div id="g1-dmg"></div><div id="g1-tip">Клик/перетаскивание — обзор · WASD — ходьба</div><div id="g1-controls"><div id="g1-joy"><div id="g1-joy-n"></div></div><div class="g1-btn" id="g1-b-flash" style="right:20px;bottom:120px;">🔦</div><div class="g1-btn" id="g1-b-vac" style="right:96px;bottom:150px;">🌀</div><div class="g1-btn" id="g1-b-run" style="right:20px;bottom:196px;">🏃</div><div class="g1-btn" id="g1-b-use" style="right:96px;bottom:64px;">✋</div></div><div id="g1-streamer"><img src="${window.GameAssets?.voland_portrait || './Текстуры/Воланд/Воланд.png'}" alt="" onerror="this.style.display='none'"></div><div id="g1-fade"></div><div id="g1-lose"><img src="${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}" alt="" onerror="this.style.display='none'"></div><div id="g1-results"><h2></h2><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><button id="g1-res-btn">В меню</button></div>`;
    this.container.appendChild(hud);
    this.hud = hud;
    this.heartFill = hud.querySelector('#g1-heart-fill'); this.hpEl = hud.querySelector('#g1-hp'); this.stamFill = hud.querySelector('#g1-stamina-fill');
    this.roomEl = hud.querySelector('#g1-room'); this.useEl = hud.querySelector('#g1-use'); this.stuckEl = hud.querySelector('#g1-stuck'); this.stuckFill = hud.querySelector('#g1-stuck-fill');
    this.dmgEl = hud.querySelector('#g1-dmg'); this.tipEl = hud.querySelector('#g1-tip');
    hud.querySelector('#g1-pause').onclick = () => this._pause();
    $('g1-res-btn').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
  },

  _bindInput() {
    const keys = {}; this._keys = keys;
    const kd = e => { keys[e.code] = true; if (this.state !== 'play') return; if (e.code === 'KeyF') this.toggleFlash(); if (e.code === 'KeyV') this.toggleVac(); if (e.code === 'KeyE' || e.code === 'Space') this.interact(); if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.player.health.running = true; $('g1-b-run')?.classList.add('held'); } };
    const ku = e => { keys[e.code] = false; if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.player.health.running = false; $('g1-b-run')?.classList.remove('held'); } };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    this._listeners.push(['keydown', kd], ['keyup', ku]);
    let drag = false, lx = 0, ly = 0;
    const mm = e => { if (this.state !== 'play') return; if (document.pointerLockElement === this.canvas) { this.player.yaw -= e.movementX * 0.0022; this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022, -1.45, 1.45); } else if (drag) { this.player.yaw -= (e.clientX - lx) * 0.004; this.player.pitch = clamp(this.player.pitch - (e.clientY - ly) * 0.004, -1.45, 1.45); lx = e.clientX; ly = e.clientY; } };
    const md = e => { if (this.state !== 'play') return; Sfx.E()?.ctx?.resume?.(); if (e.button === 2) { this.toggleVac(); return; } drag = true; lx = e.clientX; ly = e.clientY; if (!document.pointerLockElement) { try { this.canvas.requestPointerLock(); } catch (x) {} } };
    const mu = () => { drag = false; };
    document.addEventListener('mousemove', mm); document.addEventListener('mousedown', md); document.addEventListener('mouseup', mu);
    this._listeners.push(['mousemove', mm], ['mousedown', md], ['mouseup', mu]);
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    const joy = $('g1-joy'), knob = $('g1-joy-n'); const jv = { x: 0, y: 0 }; let jid = null;
    joy?.addEventListener('touchstart', e => { jid = e.changedTouches[0].identifier; }, { passive: true });
    joy?.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) { const r = joy.getBoundingClientRect(); jv.x = clamp((t.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1); jv.y = clamp((t.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1); knob.style.transform = `translate(calc(-50% + ${jv.x * 32}px), calc(-50% + ${jv.y * 32}px))`; } }, { passive: true });
    joy?.addEventListener('touchend', () => { jid = null; jv.x = jv.y = 0; knob.style.transform = 'translate(-50%,-50%)'; });
    this._jv = jv;
    let cid = null, cx = 0, cy = 0;
    this.canvas.addEventListener('touchstart', e => { Sfx.E()?.ctx?.resume?.(); if (cid === null) { const t = e.changedTouches[0]; cid = t.identifier; cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === cid && this.state === 'play') { this.player.yaw -= (t.clientX - cx) * 0.0045; this.player.pitch = clamp(this.player.pitch - (t.clientY - cy) * 0.0045, -1.45, 1.45); cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchend', () => { cid = null; });
    const bind = (id, fn) => { const el = $(id); if (!el) return; el.addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false }); el.addEventListener('click', fn); };
    bind('g1-b-flash', () => this.toggleFlash()); bind('g1-b-vac', () => this.toggleVac()); bind('g1-b-use', () => this.interact());
    const rn = $('g1-b-run');
    if (rn) { const on = e => { e?.preventDefault?.(); this.player.health.running = true; rn.classList.add('held'); }; const off = () => { this.player.health.running = false; rn.classList.remove('held'); }; rn.addEventListener('touchstart', on, { passive: false }); rn.addEventListener('touchend', off); rn.addEventListener('touchcancel', off); rn.addEventListener('mousedown', on); rn.addEventListener('mouseup', off); }
  },

  toggleFlash() { if (this.state !== 'play') return; this.player.flashlightOn = !this.player.flashlightOn; Sfx.play(this.player.flashlightOn ? 'flashlight_on' : 'flashlight_off', { vol: 0.7 }); if (this.player.flashlightOn) { for (const b of this.boos) if (b.state === 'chase' && b.floor === this.player.floor && Math.hypot(b.x - this.player.x, b.z - this.player.z) < 9) b.stun(); } },
  toggleVac() { if (this.state !== 'play') return; this.player.vacuumOn = !this.player.vacuumOn; if (this.player.vacuumOn) Sfx.vacuumOn(); else Sfx.vacuumOff(); Sfx.play('message', { vol: 0.3 }); },

  interact() { if (this.state !== 'play') return; const p = this.player; const fwd = new this.B.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)); const ray = new this.B.Ray(new this.B.Vector3(p.x, 1.4, p.z), fwd, 2.6); const hit = this.scene.pickWithRay(ray, mt => mt.isPickable && mt.metadata); let target = null; if (hit && hit.hit && hit.pickedMesh && hit.pickedMesh.metadata) target = hit.pickedMesh.metadata; if (!target) { let bd = 2.0; const cur = this.roomAt(p.x, p.z, p.floor); for (const it of this.interactables) { if (cur && it.room !== cur.id) continue; const dd = Math.hypot(it.x - p.x, it.z - p.z); if (dd < bd) { bd = dd; target = { kind: it.kind, ref: it }; } } for (const [, d] of this.doors) { const dd = Math.hypot(d.node.position.x - p.x, d.node.position.z - p.z); if (dd < bd) { bd = dd; target = { kind: 'door', ref: d }; } } for (const ky of this.keys) { if (ky.collected || ky.floor !== p.floor) continue; const dd = Math.hypot(ky.x - p.x, ky.z - p.z); if (dd < 1.2) { ky.collected = true; ky.mesh.setEnabled(false); this.stats.keys++; Sfx.play('key_take_1', { vol: 0.8 }); return; } } } if (!target) return; const yB = (p.floor - 1) * 4; if (target.kind === 'door' || target.type === 'door') { const d = target.ref || this.doors.get(target.key); if (!d) return; const dp = { x: d.node.position.x, y: yB + 1.4, z: d.node.position.z }; if (d.locked) { Sfx.play('door_locked_1', { pos: dp, vol: 0.8 }); if (this.stats.keys > 0) { d.locked = false; this.stats.keys--; Sfx.play('door_unlock_1', { pos: dp, vol: 0.9 }); d.closed = false; d.target = 1; this.stats.doors++; } } else { d.closed = !d.closed; d.target = d.closed ? 0 : 1; Sfx.play(d.closed ? 'door_close_1' : 'door_open_1', { pos: dp, vol: 0.8 }); if (!d.closed) this.stats.doors++; } } else if (target.kind === 'wardrobe' || target.kind === 'chest') { const it = target.ref || target; it.open = it.open > 0.5 ? 0 : 1; it.target = it.open; Sfx.play(it.open ? 'door_open_1' : 'door_close_1', { pos: { x: it.x, y: yB + 1.4, z: it.z }, vol: 0.7 }); if (it.open && !it.looted) { it.looted = true; for (let i = 0; i < (it.coins || 2); i++) { const c = this.B.MeshBuilder.CreateCylinder('coin' + this.coins.length, { diameter: 0.22, height: 0.04, tessellation: 14 }, this.scene); c.material = this.mats.gold; c.position.set(it.x + rnd(-0.3, 0.3), yB + 0.4, it.z + rnd(-0.3, 0.3)); c.rotation.x = Math.PI / 2; this.coins.push({ mesh: c, x: it.x + rnd(-0.3, 0.3), z: it.z + rnd(-0.3, 0.3), floor: p.floor, collected: false }); } } } else if (target.kind === 'gramophone' || target.kind === 'radio') { const it = target.ref || target; it.playing = !it.playing; const eng = window.SoundsEngine; if (it.playing) { try { it.src = eng?.play(it.kind === 'gramophone' ? 'gramophone' : 'radio_' + rndI(1, 5), { type: 'effects', loop: true, volume: 0.6 }); } catch (e) {} } else if (it.src) { try { eng?.stop(it.src); } catch (e) {} it.src = null; } } else if (target.kind === 'tv') { const it = target.ref || target; if (!it.video) { try { const vt = new this.B.VideoTexture('tvv', window.GameAssets?.lmtv || './Текстуры/Игра/LMtv.mp4', this.scene, this.B.Engine.TEXTUREMODE_WRAP, { autoPlay: true, loop: true, muted: false }); const tm = new this.B.StandardMaterial('tvm', this.scene); tm.emissiveTexture = vt; tm.diffuseColor = new this.B.Color3(0, 0, 0); tm.disableLighting = true; it.screen.material = tm; it.video = vt; } catch (e) {} } } },

  roomAt(x, z, floor) { const fl = MAP.floors[floor]; if (!fl) return null; return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null; },
  canStand(x, z, floor) { if (!this.roomAt(x, z, floor)) return false; for (const [, d] of this.doors) { if (d.closed && Math.hypot(d.node.position.x - x, d.node.position.z - z) < 0.95) { const r = this.roomAt(d.node.position.x, d.node.position.z, floor); if (r) return false; } } return true; },

  _tick() {
    const now = performance.now(); let dt = Math.min(0.05, (now - this.lastT) / 1000); this.lastT = now;
    try {
      if (this.state === 'intro') this._intro(dt);
      else if (this.state === 'play') this._play(dt);
      else if (this.state === 'dead') this._death(dt);
      else if (this.state === 'won') this._win(dt);
      this._syncCamera();
      if (this.gb) this.gb.render(this.stats, this, dt);
      this._updateRoomName(dt);
    } catch (e) { L('tick-err', 'ошибка цикла', ['_tick()'], e, 'error'); }
    try { this.scene.render(); } catch (e) { L('render-err', 'scene.render', [], e, 'error'); }
  },

  _intro(dt) {
    this.showcaseT += dt; const t = this.showcaseT, cam = this.camera;
    const rooms = MAP.floors[1].rooms;
    const r1 = rooms.find(r => r.type === 'room') || rooms[0];
    const r2 = rooms.filter(r => r.type === 'room')[1] || rooms[1];
    const hall = rooms.find(r => r.type === 'hall') || rooms[0];
    const ctr = r => ({ x: r.x + r.w / 2, z: r.z + r.d / 2 });
    const keys = [
      { t: C.SHOWCASE[0], p: ctr(r1), look: ctr(r1), y: 2.2, orb: 0.9 },
      { t: C.SHOWCASE[1], p: ctr(r2), look: ctr(r2), y: 2.2, orb: -0.9 },
      { t: C.SHOWCASE[2], p: { x: hall.x + 1, z: hall.z + hall.d - 1 }, look: ctr(hall), y: 3.5, orb: 0.5 },
      { t: C.SHOWCASE[3], p: { x: hall.x + hall.w - 1, z: hall.z + 1 }, look: ctr(hall), y: 4.5, orb: -0.5 },
      { t: C.SHOWCASE[4], p: null, look: null, y: 1.6, orb: 0 }
    ];
    let idx = 0; for (let i = keys.length - 1; i >= 0; i--) if (t >= keys[i].t) { idx = i; break; }
    if (idx >= keys.length) idx = keys.length - 1;
    const a = keys[idx], b = keys[Math.min(idx + 1, keys.length - 1)];
    const segStart = a.t, segEnd = b.t != null ? b.t : a.t + 2.3;
    const k = clamp((t - segStart) / Math.max(0.1, segEnd - segStart), 0, 1);
    const ease = k * k * (3 - 2 * k);
    if (idx >= 4) { const sp = MAP.spawn; cam.position.set(sp.x, 1.6, sp.z); cam.rotation.set(0, sp.yaw ?? 0, 0); if (!this._ctrlOn && t >= C.SHOWCASE[5]) { this._ctrlOn = true; this.state = 'play'; $('g1-controls')?.classList.add('on'); if (this.hud) this.hud.style.opacity = '1'; if (this.tipEl) { this.tipEl.style.opacity = '1'; setTimeout(() => { if (this.tipEl) this.tipEl.style.opacity = '0'; }, 3500); } Mu.stop(0.8); this.startAmbient(); } return; }
    const ang = (a.orb || 0) * ease;
    const px = a.p.x + Math.cos(ang + 1.2) * 2.2, pz = a.p.z + Math.sin(ang + 1.2) * 2.2;
    const bx = b.p ? b.p.x + Math.cos(b.orb || 0) * 2.2 : px, bz = b.p ? b.p.z + Math.sin(b.orb || 0) * 2.2 : pz;
    cam.position.set(lerp(px, bx, ease), lerp(a.y, b.y, ease), lerp(pz, bz, ease));
    const lk = a.look || a.p;
    const dir = new this.B.Vector3(lk.x - cam.position.x, lk.y - cam.position.y, lk.z - cam.position.z);
    const yaw = Math.atan2(dir.x, dir.z);
    const pit = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    cam.rotation.set(-pit, yaw, 0);
    if (idx === 0 && t < 0.1) this._showRoomName(r1.name);
    if (Math.abs(t - keys[1].t) < dt) this._showRoomName(r2.name);
    if (Math.abs(t - keys[2].t) < dt) this._showRoomName(hall.name);
  },

  _showRoomName(name) { if (!this.roomEl) return; this.roomEl.textContent = name; this.roomNameState = 'appear'; this.roomNameT = 0; },
  _updateRoomName(dt) { if (this.roomNameState === 'hidden' || !this.roomEl) return; this.roomNameT += dt; let a = 1; if (this.roomNameState === 'appear') { a = this.roomNameT / C.ROOM_NAME.appear; if (a >= 1) { a = 1; this.roomNameState = 'hold'; this.roomNameT = 0; } } else if (this.roomNameState === 'hold') { if (this.roomNameT >= C.ROOM_NAME.hold) { this.roomNameState = 'fade'; this.roomNameT = 0; } } else if (this.roomNameState === 'fade') { a = 1 - this.roomNameT / C.ROOM_NAME.fade; if (a <= 0) { a = 0; this.roomNameState = 'hidden'; } } this.roomEl.style.opacity = a.toFixed(3); },

  _play(dt) {
    this.stats.time += dt;
    const p = this.player;
    const k = this._keys, j = this._jv;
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
    const moved = Math.hypot(p.x - (p._lx || p.x), p.z - (p._lz || p.z));
    p._lx = p.x; p._lz = p.z;
    if (moved > 0.001) { p.distAcc = (p.distAcc || 0) + moved; const stride = p.health.running ? 1.35 : 1.05; if (p.distAcc >= stride) { p.distAcc = 0; const r = this.roomAt(p.x, p.z, p.floor); const kind = r && r.type === 'lux' ? 'carpet' : r && (r.type === 'toilet' || r.type === 'stairs' || r.type === 'balcony') ? 'stone' : 'wood'; Sfx.step(kind); } p.bob += dt * (p.health.running ? 14 : 9); }
    p.health.update(dt);
    for (const [, d] of this.doors) { d.angle = lerp(d.angle, d.target, dt * 5); if (d.horiz) d.mesh.rotation.y = d.angle * 1.6; else d.mesh.rotation.z = d.angle * 1.6; }
    for (const c of this.coins) { if (c.collected) continue; if (c.floor === p.floor && Math.hypot(c.x - p.x, c.z - p.z) < 0.9) { c.collected = true; c.mesh.setEnabled(false); this.stats.coins++; Sfx.play('money', { vol: 0.8 }); } }
    for (const k of this.keys) { if (k.collected) continue; k.bob += dt * 3; k.mesh.position.y = (k.floor - 1) * 4 + 0.15 + Math.sin(k.bob) * 0.05; k.mesh.rotation.y += dt * 2; if (k.floor === p.floor && Math.hypot(k.x - p.x, k.z - p.z) < 1.2) { k.collected = true; k.mesh.setEnabled(false); this.stats.keys++; Sfx.play('key_take_1', { vol: 0.8 }); } }
    for (const b of this.boos) b.update(dt, p, this);
    const kk = this._keys;
    const pulling = (kk.KeyS || kk.ArrowDown || (this._jv && this._jv.y > 0.5)) && p.pitch > 0.25;
    this.suckPull = lerp(this.suckPull, pulling ? clamp(p.pitch / 1.2, 0, 1) : 0, dt * 6);
    if (this.stuckEl) this.stuckEl.style.display = this.suckPull > 0.01 ? 'block' : 'none';
    if (this.stuckFill) this.stuckFill.style.width = (this.suckPull * 100) + '%';
    if (!this.volandSpawned) { this.timers.voland -= dt; if (this.timers.voland <= 0) { this.volandSpawned = true; this.voland.spawned = true; this.voland.floor = p.floor === 3 ? 1 : 3; this.voland.pickTarget(this); if (this.startMusicSrc) { try { window.SoundsEngine?.stop(this.startMusicSrc); } catch (e) {} this.startMusicSrc = null; } Sfx.play('scary_1', { pos: { x: this.voland.x, z: this.voland.z, f: this.voland.floor, y: (this.voland.floor - 1) * 4 + 1.4 }, vol: 1 }); } }
    this.voland.update(dt, p, this);
    this.timers.lightning -= dt;
    if (this.timers.lightning <= 0) { this.timers.lightning = rnd(...C.LIGHTNING); this._lightning(); }
    this.timers.scary -= dt;
    if (this.timers.scary <= 0) { this.timers.scary = rnd(...C.SCARY); if (Math.random() < C.SCARY_STREAM) { p.health.applyFear(2); this._showStreamer(); } else Sfx.play('scary_' + rndI(2, 11), { pos: { x: p.x + rnd(-8, 8), z: p.z + rnd(-8, 8), f: p.floor, y: (p.floor - 1) * 4 + 1.4 }, vol: 0.7 }); }
    const r = this.roomAt(p.x, p.z, p.floor);
    if (r && r.id !== this.lastRoom) { this.lastRoom = r.id; this._showRoomName(r.name); for (const b of this.boos) if (b.floor === p.floor && b.room !== r.id && (b.state === 'chase' || b.state === 'suck' || b.state === 'stunned')) { b.state = 'frozen'; b.suckT = 0; if (b.mesh) b.mesh.scaling.setAll(1); this.stopDanger(); } if (r.windows && r.windows.length) { const w = this.windows.find(ww => ww.floor === p.floor); if (w) Sfx.play('wind_' + rndI(1, 4), { pos: { x: w.x, z: w.z, f: w.floor, y: (w.floor - 1) * 4 + 1.4 }, loop: true, vol: 0.45 }); } }
    if (p.health.hp <= 0 && p.alive) this._die();
    const cap = p.health.cap || C.HP_MAX;
    const hp = clamp(p.health.hp / cap, 0, 1);
    const beat = 1 + Math.max(0, Math.sin(p.health.beatPhase * Math.PI * 2)) * 0.10 * (p.health.pulse / 120);
    if (this.heartFill) this.heartFill.style.transform = `scale(${(hp * beat).toFixed(3)})`;
    if (this.hpEl) this.hpEl.textContent = Math.round(p.health.hp) + ' HP';
    if (this.stamFill) this.stamFill.style.width = p.health.stamina + '%';
  },

  _syncCamera() {
    const p = this.player; if (!p) return;
    const yBase = (p.floor - 1) * 4;
    if (this.state === 'dead' && this.deathPhase >= 1) { this.camera.position.set(p.x, yBase + 0.35, p.z); this.camera.rotation.set(Math.PI / 2, p.yaw, 0); return; }
    if (this.state !== 'intro') { this.camera.position.set(p.x, yBase + 1.6 + Math.sin(p.bob) * 0.03, p.z); this.camera.rotation.set(p.pitch, p.yaw, 0); }
    this.flash.position.copyFrom(this.camera.position);
    const dir = new this.B.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
    this.flash.direction.copyFrom(dir);
    this.flash.intensity = p.flashlightOn ? 2.6 : 0;
    if (this.flashCone) { this.flashCone.setEnabled(p.flashlightOn); if (p.flashlightOn) { this.flashCone.position.copyFrom(this.camera.position); this.flashCone.rotation.copyFrom(this.camera.rotation); this.flashCone.rotate(this.B.Axis.X, Math.PI / 2, this.B.Space.LOCAL); this.flashCone.translate(this.B.Axis.Z, 5, this.B.Space.LOCAL); } }
  },

  _lightning() { for (const w of this.windows) if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.95, 0.97, 1); if (this.amb) this.amb.intensity = 1.6; if (this.pipe) this.pipe.imageProcessing.exposure = 1.8; setTimeout(() => { for (const w of this.windows) if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.16, 0.2, 0.34); if (this.amb) this.amb.intensity = 0.72; if (this.pipe) this.pipe.imageProcessing.exposure = 1.05; }, 180); const near = this.roomAt(this.player.x, this.player.z, this.player.floor); const vol = near && near.windows && near.windows.length ? 1 : 0.5; Sfx.play('storm_' + rndI(1, 9), { pos: { x: this.player.x, z: this.player.z - 6, f: this.player.floor, y: (this.player.floor - 1) * 4 + 1.4 }, vol }); },
  startDanger() { if (this.dangerSrc) return; try { this.dangerSrc = Sfx.play('danger', { loop: true, vol: 0.7, bus: 'music' }); } catch (e) {} },
  stopDanger() { if (this.dangerSrc) { Sfx.stop(this.dangerSrc, 0.5); this.dangerSrc = null; } },
  booCaptured(b) { this.stats.boos++; this.stopDanger(); if (b.mesh) b.mesh.setEnabled(false); Sfx.play('boo_suck', { vol: 1 }); Sfx.play('message', { vol: 0.8 }); if (Math.random() < 0.5) { const k = this.B.MeshBuilder.CreateBox('key' + this.keys.length, { width: 0.32, height: 0.05, depth: 0.12 }, this.scene); k.material = this.mats.gold; k.position.set(b.x, (b.floor - 1) * 4 + 0.15, b.z); this.keys.push({ mesh: k, x: b.x, z: b.z, floor: b.floor, collected: false, bob: rnd(0, 6) }); Sfx.play('key_appear', { vol: 0.7 }); } },
  onDamage() { if (this.dmgEl) { this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,.8)'; setTimeout(() => { if (this.dmgEl) this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)'; }, 400); } Sfx.play('damage', { vol: 0.9 }); },
  onDamageSoft() { if (this.dmgEl && Math.random() < 0.3) this.dmgEl.style.boxShadow = 'inset 0 0 60px rgba(200,0,0,.4)'; },
  _showStreamer() { const el = $('g1-streamer'); if (!el) return; el.style.display = 'flex'; el.style.opacity = '1'; setTimeout(() => { el.style.opacity = '0'; setTimeout(() => { el.style.display = 'none'; }, 400); }, 2600); },
  startAmbient() { try { this.noiseSrc = Sfx.play('noise', { loop: true, vol: 0.35, bus: 'effects' }); } catch (e) {} const hall = MAP.floors[1].rooms[0]; Sfx.play('wind_hall_' + rndI(1, 4), { pos: { x: hall.x + 2, z: hall.z + 23, f: 1, y: 1.4 }, loop: true, vol: 0.5, bus: 'effects' }); },

  _die() { if (this.state === 'dead') return; this.player.alive = false; this.state = 'dead'; this.deathT = 0; this.deathPhase = 0; this.stopDanger(); Sfx.vacuumOff(); $('g1-controls')?.classList.remove('on'); if (this.hud) this.hud.style.opacity = '0.25'; try { const eng = window.SoundsEngine; if (eng) { eng.setMasterVolume('effects', (eng.volumes?.effects || 1) * 0.3); eng.setMasterVolume('music', 1.0); } } catch (e) {} Mu.play('lose_theme', 3, 1.0); },
  _death(dt) { this.deathT += dt; const t = this.deathT; if (t >= C.DEATH.fall) this.deathPhase = 1; if (!this._dn && t >= C.DEATH.goodnight) { this._dn = 1; const lose = $('g1-lose'); if (lose) { lose.style.display = 'flex'; lose.style.opacity = '1'; } if (this.container) { this.container.style.transition = 'filter 1.5s ease'; this.container.style.filter = 'grayscale(1) brightness(0.5) contrast(1.1)'; } } if (!this._fd && t >= C.DEATH.fadeStart) { this._fd = 1; const f = $('g1-fade'); if (f) f.style.opacity = '1'; } if (!this._rs && t >= C.DEATH.fadeStart + C.DEATH.fadeDur) { this._rs = 1; Mu.play('lose_results', 3, 0.9); this._results(false); } },
  _win() { if (this.state === 'won') return; this.state = 'won'; this.deathT = 0; this.stats.bossDefeated = true; $('g1-controls')?.classList.remove('on'); Mu.play('win_theme', 3, 1.0); },
  _wint(dt) { this.deathT += dt; const t = this.deathT; if (!this._fd && t >= C.WIN.fadeStart) { this._fd = 1; const f = $('g1-fade'); if (f) f.style.opacity = '1'; } if (!this._rs && t >= C.WIN.fadeStart + C.WIN.fadeDur) { this._rs = 1; Mu.play('win_results', 3, 0.9); this._results(true); } },
  _results(won) { const el = $('g1-results'); if (!el) return; el.style.display = 'flex'; const h = el.querySelector('h2'); h.textContent = won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'; h.style.color = won ? '#5BE584' : '#c81f2e'; const rs = el.querySelectorAll('.rs'); const t = Math.floor(this.stats.time); rs[0].textContent = 'Двери открыты: ' + this.stats.doors + '/' + C.DOORS_TOTAL; rs[1].textContent = 'Монеты собраны: ' + this.stats.coins; rs[2].textContent = 'БУ поймано: ' + this.stats.boos + '/' + C.BOO_TOTAL; rs[3].textContent = 'Время: ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); rs[4].textContent = 'Босс побеждён: ' + (this.stats.bossDefeated ? 'Да' : 'Нет'); },

  _pause(force) { if (this.state === 'paused') { this.state = 'play'; this._paused = false; for (const s of this._frozenSources) { try { s.play(); } catch (e) {} } this._frozenSources = []; const eng = window.SoundsEngine; if (eng) { for (const [id, src] of eng._chains || []) { if (src.loop && src.g?.gain) { try { src.g.gain.setTargetAtTime(src._origVol || 1, eng.ctx.currentTime, 0.3); } catch (e) {} } } } } else if (this.state === 'play' || force) { this.state = 'paused'; this._paused = true; const eng = window.SoundsEngine; if (eng) { for (const [id, src] of eng._chains || []) { if (src.loop) { src._origVol = eng.volumes?.[src.bus === 'music' ? 'music' : 'effects'] || 1; try { src.g.gain.setTargetAtTime(src._origVol * C.PAUSE_MUTE, eng.ctx.currentTime, 0.3); } catch (e) {} } else { try { src.src.pause(); this._frozenSources.push(src.src); } catch (e) {} } } } } },

  stop() { this._started = false; this.state = 'off'; Mu.stop(0.2); Sfx.vacuumOff(); for (const [ev, fn] of this._listeners) { try { document.removeEventListener(ev, fn); } catch (e) {} } this._listeners = []; if (this._onResize) removeEventListener('resize', this._onResize); try { this.engine?.stopRenderLoop(); this.scene?.dispose(); this.engine?.dispose(); } catch (e) {} if (this.container) { this.container.innerHTML = ''; this.container.style.filter = ''; } this.doors.clear(); this.coins = []; this.keys = []; this.boos = []; L('stop', 'игра остановлена', ['Game1.stop()']); }
};
window.Game1 = Game1;
export default Game1;
