// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ. Babylon.js + Web Audio (Realitic
// Atmosphere). Полный особняк по 3 планам, процедурная мебель/текстуры,
// двери+замки, БУ (Luigi-style), Воланд с тактиками, физика звука, сердце/
// пульс, GameBoy Horror (верхняя половина), показ особняка, загрузка звуков
// fallback, смерть/победа/результаты. ★ scene.render() в loop — фикс чёрного.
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
const d2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ==================== BABYLON (fallback источники) ====================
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
  INVULN: 1.5, WALK: 3.2,
  WALL_ATT: 0.15, DOOR_ATT: 0.25, FLOOR_ATT: 0.05,
  BOO_HP: [50, 250], BOO_CHASE_ESC: [30, 60], BOO_BREAK: [5, 10], BOO_VOICE: [5, 15],
  SUCK_DMG: [0, 10], SUCK_PLAYER_DPS: 10, BOO_STUN: 2.5,
  LIGHTNING: [40, 60], SCARY: [30, 45], SCARY_STREAM: 0.4,
  VOLAND_DELAY: 60, VOLAND_BREAK_CH: 0.2, VOLAND_FLANK_CH: 0.2, VOLAND_SEE: 16,
  SHOWCASE: [0, 2.2, 4.5, 6.5, 8.7, 11.0],
  DOORS_TOTAL: 15, BOO_TOTAL: 10, COIN_TOTAL: 25, KEY_TOTAL: 5,
  ECHO_MIN: 14, ECHO_GAIN: 0.32, ECHO_MS: 120,
  SLEEP_V: 0.06, SLEEP_T: 0.5,
  DEATH: { fall: 0.7, goodnight: 1.5, fadeStart: 6.8, fadeDur: 1.5 },
  WIN: { fadeStart: 3.0, fadeDur: 1.5 },
  ROOM_NAME: { appear: 0.75, hold: 1.5, fade: 1.5 }
};

// ==================== FALLBACK ЗВУКИ (не зависим от load.json) ====================
// В load.json ключи с пробелами → m.sounds undefined → loadedBuffers пуст.
// Грузаем нужные буферы напрямую по путям.
const SOUND_URL = {
  menu_loading:'./Звуки/Меню/Загрузка.opus', menu_theme:'./Звуки/Меню/Меню.opus',
  mansion_show:'./Звуки/Игра/Показ особняка.mp3', start_theme:'./Звуки/Игра/Начало.opus',
  end_theme:'./Звуки/Игра/Конец.mp3', danger:'./Звуки/Игра/Опасность.mp3',
  chase:'./Звуки/Воланд/Погоня.opus', suck_loop:'./Звуки/Игра/Всасывание.mp3',
  gramophone:'./Звуки/Игра/Грамафон.opus', star:'./Звуки/Игра/Звезда.opus',
  lose_theme:'./Звуки/Игра/Проигрыш.mp3', win_theme:'./Звуки/Игра/Победа.opus',
  lose_results:'./Звуки/Игра/Проигрыш результаты.opus', win_results:'./Звуки/Игра/Победа результаты.opus',
  boss_talk:'./Звуки/Игра/Разговор с боссом.opus', boss_portal:'./Звуки/Игра/Босс портал.opus',
  boss_defeated:'./Звуки/Игра эффекты/Босс побеждён.mp3',
  btn_click:'./Звуки/Эффекты/Кнопка.wav', btn_back:'./Звуки/Эффекты/Назад.wav',
  transition:'./Звуки/Эффекты/Переход.wav', money:'./Звуки/Эффекты/Деньги.wav',
  message:'./Звуки/Эффекты/Сообщение.wav', reset:'./Звуки/Эффекты/Сброс.mp3',
  gameboy_message:'./Звуки/GameBoy Horror/Сообщение.opus',
  boo_suck:'./Звуки/БУ/БУ всасывание.wav', boo_vanish:'./Звуки/БУ/БУ исчез.wav',
  boo_1:'./Звуки/БУ/БУ1.wav', boo_2:'./Звуки/БУ/БУ2.wav', boo_3:'./Звуки/БУ/БУ3.wav',
  boo_4:'./Звуки/БУ/БУ4.wav', boo_5:'./Звуки/БУ/БУ5.wav', boo_6:'./Звуки/БУ/БУ6.wav', boo_7:'./Звуки/БУ/БУ7.wav',
  voland_hit_1:'./Звуки/Воланд/Воланд урон1.wav', voland_hit_2:'./Звуки/Воланд/Воланд урон2.wav',
  flashlight_on:'./Звуки/Игра эффекты/Фонарик вкл.wav', flashlight_off:'./Звуки/Игра эффекты/Фонарик выкл.wav',
  damage:'./Звуки/Игра эффекты/Урон.wav', heal:'./Звуки/Игра эффекты/Восстановление здоровья.wav',
  heart_1:'./Звуки/Игра эффекты/Сердце1.wav', heart_2:'./Звуки/Игра эффекты/Сердце2.wav',
  heart_jump:'./Звуки/Игра эффекты/Сердце подпрыгивает.wav', heart_appear:'./Звуки/Игра эффекты/Появление сердца.wav',
  coin:'./Звуки/Игра эффекты/Монета.wav', lock_open:'./Звуки/Игра эффекты/Открытие замка.wav',
  key_take_1:'./Звуки/Игра эффекты/Подобрали ключ.wav', key_take_2:'./Звуки/Игра эффекты/Подобрали ключ2.mp3',
  key_exit_take_1:'./Звуки/Игра эффекты/Подобрали ключ от выхода1.wav', key_exit_take_2:'./Звуки/Игра эффекты/Подобрали ключ от выхода2.mp3',
  key_appear:'./Звуки/Игра эффекты/Появление ключа от выхода.wav', key_drop_1:'./Звуки/Игра эффекты/Ключ выпадает1.wav',
  key_drop_2:'./Звуки/Игра эффекты/Ключ выпадает2.wav', keys_take:'./Звуки/Игра эффекты/Достаёт ключи.wav',
  key_show:'./Звуки/Игра эффекты/Достает ключ от выхода.wav',
  door_open_1:'./Звуки/Игра эффекты/Дверь открылась1.wav', door_close_1:'./Звуки/Игра эффекты/Дверь закрылась1.wav',
  door_close_2:'./Звуки/Игра эффекты/Дверь закрылась2.wav', door_locked_1:'./Звуки/Игра эффекты/Дверь заперта1.wav',
  door_locked_2:'./Звуки/Игра эффекты/Дверь заперта2.wav', door_locked_3:'./Звуки/Игра эффекты/Дверь заперта3.wav',
  door_locked_4:'./Звуки/Игра эффекты/Дверь заперта4.wav', door_unlock_1:'./Звуки/Игра эффекты/Разблокировка двери1.wav',
  door_unlock_2:'./Звуки/Игра эффекты/Разблокировка двери2.wav', door_unlock_3:'./Звуки/Игра эффекты/Разблокировка двери3.wav',
  wind_hall_1:'./Звуки/Игра эффекты/Ветер холл1.wav', wind_hall_2:'./Звуки/Игра эффекты/Ветер холл2.wav',
  wind_hall_3:'./Звуки/Игра эффекты/Ветер холл3.wav', wind_hall_4:'./Звуки/Игра эффекты/Ветер холл4.wav',
  wind_1:'./Звуки/Игра эффекты/Ветер1.wav', wind_2:'./Звуки/Игра эффекты/Ветер2.wav',
  wind_3:'./Звуки/Игра эффекты/Ветер3.wav', wind_4:'./Звуки/Игра эффекты/Ветер4.wav',
  noise:'./Звуки/Игра эффекты/Шум.mp3',
  storm_1:'./Звуки/Игра эффекты/Гроза1.mp3', storm_2:'./Звуки/Игра эффекты/Гроза2.mp3', storm_3:'./Звуки/Игра эффекты/Гроза3.mp3',
  storm_4:'./Звуки/Игра эффекты/Гроза4.mp3', storm_5:'./Звуки/Игра эффекты/Гроза5.mp3', storm_6:'./Звуки/Игра эффекты/Гроза6.mp3',
  storm_7:'./Звуки/Игра эффекты/Гроза7.mp3', storm_8:'./Звуки/Игра эффекты/Гроза8.mp3', storm_9:'./Звуки/Игра эффекты/Гроза9.mp3',
  break_1:'./Звуки/Игра эффекты/Что-то разбилось1.wav', crash:'./Звуки/Игра эффекты/Что-то рухнуло.wav', fall:'./Звуки/Игра эффекты/Что-то упало.wav',
  step_wood_1:'./Звуки/Игра эффекты/Шаг дерево1.wav', step_wood_2:'./Звуки/Игра эффекты/Шаг дерево2.wav',
  step_carpet_1:'./Звуки/Игра эффекты/Шаг ковер1.wav', step_carpet_2:'./Звуки/Игра эффекты/Шаг ковер2.wav',
  step_floor_1:'./Звуки/Игра эффекты/Шаг пол1.wav', step_floor_2:'./Звуки/Игра эффекты/Шаг пол2.wav', step_floor_3:'./Звуки/Игра эффекты/Шаг пол3.wav',
  floor_sink_1:'./Звуки/Игра эффекты/Пол просел1.wav', floor_sink_2:'./Звуки/Игра эффекты/Пол просел2.wav',
  item_fly:'./Звуки/Игра эффекты/Предмет летит.wav', throw:'./Звуки/Игра эффекты/Кидает.wav',
  puzzle_solved:'./Звуки/Игра эффекты/Секрет разгадан.mp3',
  radio_1:'./Звуки/Радио/Радио1.opus', radio_2:'./Звуки/Радио/Радио2.opus', radio_3:'./Звуки/Радио/Радио3.opus',
  radio_4:'./Звуки/Радио/Радио4.opus', radio_5:'./Звуки/Радио/Радио5.opus',
  scary_1:'./Звуки/Страшные звуки/1.mp3', scary_2:'./Звуки/Страшные звуки/2.mp3', scary_3:'./Звуки/Страшные звуки/3.mp3',
  scary_4:'./Звуки/Страшные звуки/4.mp3', scary_5:'./Звуки/Страшные звуки/5.mp3', scary_6:'./Звуки/Страшные звуки/6.mp3',
  scary_7:'./Звуки/Страшные звуки/7.mp3', scary_8:'./Звуки/Страшные звуки/8.mp3', scary_9:'./Звуки/Страшные звуки/9.mp3',
  scary_10:'./Звуки/Страшные звуки/10.mp3', scary_11:'./Звуки/Страшные звуки/11.mp3',
  king_dialog_1:'./Звуки/Король БУ/Король БУ диалог1.wav', king_dialog_2:'./Звуки/Король БУ/Король БУ диалог2.wav',
  king_dialog_3:'./Звуки/Король БУ/Король Бу диалог3.wav', king_banish:'./Звуки/Король БУ/Король БУ прогоняет.mp3',
  king_laugh_1:'./Звуки/Король БУ/Король БУ смеётся1.wav', king_laugh_2:'./Звуки/Король БУ/Король БУ смеётся2.wav',
  king_not_all:'./Звуки/Король БУ/Не все БУ собраны.mp3'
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
function roomById(id) { return ALL_ROOMS.find(o => o.r.id === id); }

// ==================== ФИЗИКА ЗВУКА ====================
class Atmosphere {
  constructor() { this.loops = new Map(); }
  roomAt(x, z, floor) {
    const fl = MAP.floors[floor]; if (!fl) return null;
    return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
  }
  occlusion(from, to) {
    const eng = window.SoundsEngine;
    if (!eng || !eng.ctx) return { att: 1, oc: 0 };
    const dd = d2(from.x, from.z, to.x, to.z);
    let att = 1 / (1 + dd * 0.085);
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
    let src = null;
    try { src = eng.play(id, { type: opts.type || 'effects', volume: vol, pan, reverb: oc > 0.4, loop: !!opts.loop, tailFade: opts.tailFade }); } catch (e) {}
    const dd = d2(pos.x, pos.z, lis.x, lis.z);
    if (dd > C.ECHO_MIN && !opts.noEcho && !opts.loop) {
      setTimeout(() => {
        try { eng.play(id, { type: 'effects', volume: vol * C.ECHO_GAIN * 0.7, pan: -pan * 0.6, reverb: true }); } catch (e) {}
      }, C.ECHO_MS + dd * 4);
    }
    return src;
  }
  loop(id, pos, baseVol = 1) {
    const key = id + '@' + (pos.room || 'x');
    if (this.loops.has(key)) return;
    let src = null;
    try { src = window.SoundsEngine?.play(id, { type: 'effects', loop: true, volume: 0.0001 }); } catch (e) {}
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

// ==================== ЗДОРОВЬЕ / ПУЛЬС ====================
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
        if (Math.floor(this.hp) > Math.floor(before) && Math.random() < 0.4) { try { window.SoundsEngine?.play('heal', { type: 'effects', volume: 0.25 }); } catch (e) {} }
      }
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running && this.hp > 0) { this.stamina = Math.max(0, this.stamina - 22 * dt); if (this.stamina <= 0) this.running = false; }
    else this.stamina = Math.min(100, this.stamina + 16 * dt);
    const bps = this.pulse / 60;
    this.beatPhase += dt * bps;
    if (this.beatPhase >= 1) {
      this.beatPhase -= 1;
      const vol = clamp(0.12 + (this.pulse - C.PULSE.normal) / (C.PULSE.heavy - C.PULSE.normal) * 0.85, 0.08, 0.95);
      try { window.SoundsEngine?.play(Math.random() < 0.5 ? 'heart_1' : 'heart_2', { type: 'effects', volume: vol }); } catch (e) {}
    }
  }
  takeDamage(amount) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - amount); this.invuln = C.INVULN; return true; }
  applyFear(level) {
    this.fear = level; this.fearTimer = C.REGEN_DELAY;
    this.targetPulse = level === 2 ? C.PULSE.heavy : C.PULSE.light;
    this.cap = level === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP;
    this.hp = Math.min(this.hp, this.cap);
    this.speedMul = C.SPEED.fearBoost; this.speedTimer = 0;
    try { window.SoundsEngine?.play('heart_jump', { type: 'effects', volume: 0.8 }); } catch (e) {}
  }
  getSpeed() { return this.speedMul * (this.running && this.stamina > 0 ? C.SPEED.run : 1); }
}

// ==================== ПРОЦЕДУРНЫЕ ТЕКСТУРЫ ====================
function makeTex(scene, key, size, draw) {
  const t = new B.DynamicTexture(key, { width: size, height: size }, scene, true);
  const c = t.getContext();
  draw(c, size);
  t.update();
  t.uScale = 4; t.vScale = 4;
  return t;
}
function buildMaterials(scene) {
  const m = {};
  const std = (name, hex, opts = {}) => {
    const mm = new B.StandardMaterial(name, scene);
    mm.diffuseColor = B.Color3.FromHexString(hex);
    mm.specularColor = new B.Color3(opts.spec ?? 0.06, opts.spec ?? 0.06, opts.spec ?? 0.08);
    if (opts.emis) mm.emissiveColor = B.Color3.FromHexString(opts.emis);
    if (opts.alpha != null) mm.alpha = opts.alpha;
    if (opts.tex) { mm.diffuseTexture = opts.tex; mm.emissiveTexture = opts.tex; }
    return mm;
  };
  // обои
  const wallTex = makeTex(scene, 'wallTex', 256, (c, s) => {
    c.fillStyle = '#4a3a2e'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(120,90,70,.35)'; c.lineWidth = 2;
    for (let i = 0; i < s; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, s); c.stroke(); }
    c.fillStyle = 'rgba(90,70,55,.25)';
    for (let y = 0; y < s; y += 64) for (let x = 0; x < s; x += 64) { c.beginPath(); c.arc(x + 32, y + 32, 8, 0, 7); c.fill(); }
  });
  const wall2Tex = makeTex(scene, 'wall2Tex', 256, (c, s) => {
    c.fillStyle = '#5a4636'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(140,110,85,.3)'; c.lineWidth = 3;
    for (let i = 0; i < s; i += 48) { c.beginPath(); c.moveTo(0, i); c.lineTo(s, i); c.stroke(); }
  });
  const floorTex = makeTex(scene, 'floorTex', 256, (c, s) => {
    c.fillStyle = '#5a4632'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(30,20,12,.5)'; c.lineWidth = 2;
    for (let i = 0; i < s; i += 42) { c.beginPath(); c.moveTo(0, i); c.lineTo(s, i); c.stroke(); }
    c.fillStyle = 'rgba(80,60,40,.18)';
    for (let i = 0; i < 200; i++) c.fillRect(Math.random() * s, Math.random() * s, 2, 6);
  });
  const carpetTex = makeTex(scene, 'carpetTex', 256, (c, s) => {
    c.fillStyle = '#6b1f2a'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(180,140,90,.4)'; c.lineWidth = 4;
    c.strokeRect(12, 12, s - 24, s - 24); c.strokeRect(28, 28, s - 56, s - 56);
    c.fillStyle = 'rgba(120,30,40,.5)';
    for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(Math.random() * s, Math.random() * s, 4, 0, 7); c.fill(); }
  });
  const stoneTex = makeTex(scene, 'stoneTex', 256, (c, s) => {
    c.fillStyle = '#2e2e33'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(10,10,14,.6)'; c.lineWidth = 2;
    for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 48) { c.strokeRect(x + (y / 32 % 2 ? 24 : 0), y, 48, 32); }
  });
  const woodTex = makeTex(scene, 'woodTex', 256, (c, s) => {
    c.fillStyle = '#4a2f1d'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(30,18,10,.4)'; c.lineWidth = 1;
    for (let i = 0; i < s; i += 6) { c.beginPath(); c.moveTo(0, i + Math.sin(i) * 2); c.lineTo(s, i + Math.cos(i) * 2); c.stroke(); }
  });
  const woodDTex = makeTex(scene, 'woodDTex', 256, (c, s) => {
    c.fillStyle = '#2e1c10'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(15,9,5,.5)'; c.lineWidth = 1;
    for (let i = 0; i < s; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, s); c.stroke(); }
  });
  m.wall = std('wall', '#4a3a2e', { tex: wallTex });
  m.wall2 = std('wall2', '#5a4636', { tex: wall2Tex });
  m.floorW = std('floorW', '#5a4632', { tex: floorTex });
  m.floorC = std('floorC', '#6b1f2a', { tex: carpetTex });
  m.floorS = std('floorS', '#2e2e33', { tex: stoneTex });
  m.wood = std('wood', '#4a2f1d', { tex: woodTex });
  m.woodD = std('woodD', '#2e1c10', { tex: woodDTex });
  m.gold = std('gold', '#caa24a', { spec: 0.6, emis: '#3a2c10' });
  m.cloth = std('cloth', '#7a1f24');
  m.sheet = std('sheet', '#d8cdb8');
  m.metal = std('metal', '#88888f', { spec: 0.7 });
  m.dark = std('dark', '#15121a');
  m.lamp = std('lamp', '#ffe6b0', { emis: '#ff9a40' });
  m.boo = std('boo', '#eef6ff', { emis: '#bfe8ff', alpha: 0.82 });
  m.vol = std('vol', '#0a0a0e', { emis: '#050508' });
  m.volEye = std('volEye', '#000', { emis: '#ff1010' });
  m.glass = std('glass', '#9fc4d8', { alpha: 0.32, spec: 0.8 });
  m.sky = std('sky', '#0a0c18', { emis: '#10142a' });
  m.tv = std('tv', '#111', { emis: '#223' });
  m.rug = std('rug', '#5a2030', { tex: carpetTex });
  m.book = std('book', '#7a5a3a');
  m.plant = std('plant', '#2a5a2a');
  m.frame = std('frame', '#3a2a1a');
  m.paint = std('paint', '#5a4a6a', { emis: '#1a1420' });
  m.mirror = std('mirror', '#cfe0e8', { spec: 0.9, emis: '#223' });
  return m;
}

// ==================== МЕБЕЛЬ (детально) ====================
function furnitureFactories(B, scene, m, interactables, lights) {
  const box = (nm, w, h, d, mat, x, y, z, p, ry) => {
    const b = B.MeshBuilder.CreateBox(nm, { width: w, height: h, depth: d }, scene);
    b.material = mat; b.position.set(x, y, z); if (p) b.parent = p; if (ry) b.rotation.y = ry;
    b.receiveShadows = true; return b;
  };
  const cyl = (nm, dt, dh, h, mat, x, y, z, p, t = 12) => {
    const c = B.MeshBuilder.CreateCylinder(nm, { diameterTop: dt, diameterBottom: dh, height: h, tessellation: t }, scene);
    c.material = mat; c.position.set(x, y, z); if (p) c.parent = p; return c;
  };
  const sph = (nm, d, mat, x, y, z, p) => {
    const s = B.MeshBuilder.CreateSphere(nm, { diameter: d, segments: 10 }, scene);
    s.material = mat; s.position.set(x, y, z); if (p) s.parent = p; return s;
  };
  const grp = (nm, p, x, z, ry) => { const g = new B.TransformNode(nm, scene); g.parent = p; g.position.set(x, 0, z); g.rotation.y = ry || 0; return g; };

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
      dl.setPivotPoint(new B.Vector3(0.26, 0, 0)); dr.setPivotPoint(new B.Vector3(-0.26, 0, 0));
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
      lid.setPivotPoint(new B.Vector3(0, -0.08, -0.29));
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
      const sh = cyl('ls', 0.3, 0.6, 0.4, m.lamp, 0, 1.65, 0, g, 14);
      sh.material = m.lamp;
      const li = new B.PointLight('lampL' + Math.random(), new B.Vector3(x, 1.55, z), scene);
      li.diffuse = new B.Color3(1, 0.78, 0.5); li.intensity = 0.9; li.range = 8; lights.push(li);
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
    },
    fireplace(r, p, x, z, ry) {
      const g = grp('fire', p, x, z, ry);
      box('fm', 1.6, 1.4, 0.5, m.stone || m.woodD, 0, 0.7, 0, g);
      box('fh', 1.2, 0.8, 0.4, m.dark, 0, 0.5, 0.1, g);
      box('fman', 1.8, 0.12, 0.6, m.wood, 0, 1.45, 0, g);
      const li = new B.PointLight('fireL' + Math.random(), new B.Vector3(x, 0.6, z + 0.2), scene);
      li.diffuse = new B.Color3(1, 0.5, 0.2); li.intensity = 0.6; li.range = 6; lights.push(li);
    }
  };
}

// ==================== СБОРКА МИРА ====================
function buildWorld(B, scene, mats, quality) {
  const root = new B.TransformNode('world', scene);
  const interactables = [];
  const lights = [];
  const doors = new Map();
  const windows = [];
  const F = furnitureFactories(B, scene, mats, interactables, lights);
  const BUILD = {
    bed: F.bed, bed2: F.bed2, wardrobe: F.wardrobe, chest: F.chest, table: F.table, chair: F.chair,
    lamp: F.lamp, gramophone: F.gramophone, radio: F.radio, counter: F.counter, sink: F.sink,
    toilet: F.toilet, bookshelf: F.bookshelf, painting: F.painting, mirror: F.mirror, rug: F.rug,
    plant: F.plant, tv: F.tv, fireplace: F.fireplace
  };
  const box = (nm, w, h, d, mat, x, y, z, p, ry) => {
    const b = B.MeshBuilder.CreateBox(nm, { width: w, height: h, depth: d }, scene);
    b.material = mat; b.position.set(x, y, z); if (p) b.parent = p; if (ry) b.rotation.y = ry;
    b.receiveShadows = true; b.checkCollisions = true; return b;
  };
  const WALL_H = 3.2;
  for (const fk of Object.keys(MAP.floors)) {
    const floor = MAP.floors[fk];
    const yBase = (parseInt(fk) - 1) * 4;
    for (const r of floor.rooms) {
      const g = new B.TransformNode('room' + r.id, scene); g.parent = root; g.position.y = yBase;
      const fm = r.type === 'lux' ? mats.floorC : (r.type === 'toilet' || r.type === 'balcony' || r.type === 'attic' || r.type === 'stairs') ? mats.floorS : mats.floorW;
      const fl = box('fl', r.w, 0.2, r.d, fm, r.x + r.w / 2, -0.1, r.z + r.d / 2, g);
      fl.checkCollisions = true;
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
      // расстановка мебели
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
    // двери
    for (const r of floor.rooms) {
      for (const d of (r.doors || [])) {
        const key = r.id + '|' + d.to;
        if (doors.has(key)) continue;
        const horiz = d.side === 'n' || d.side === 's';
        const dx = horiz ? r.x + d.pos * r.w : (d.side === 'w' ? r.x : r.x + r.w);
        const dz = horiz ? (d.side === 'n' ? r.z : r.z + r.d) : r.z + d.pos * r.d;
        const dg = new B.TransformNode('door' + key, scene); dg.parent = root; dg.position.set(dx, yBase, dz);
        const panel = box('dp', horiz ? 1.2 : 0.1, WALL_H - 0.4, horiz ? 0.1 : 1.2, mats.woodD, 0, (WALL_H - 0.4) / 2, 0, dg);
        panel.setPivotPoint(new B.Vector3(horiz ? -0.6 : 0, 0, horiz ? 0 : -0.6));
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
  constructor(B, scene, x, z, floor, mat) {
    this.floor = floor; this.collected = false; this.sleep = false; this.sleepT = 0;
    this.x = x; this.y = 0.7; this.z = z;
    this.vx = rnd(-1.6, 1.6); this.vy = rnd(2.4, 4.4); this.vz = rnd(-1.6, 1.6);
    this.mesh = B.MeshBuilder.CreateCylinder('coin', { diameter: 0.22, height: 0.04, tessellation: 14 }, scene);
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
  constructor(B, scene, x, z, floor, mat) {
    this.floor = floor; this.collected = false; this.x = x; this.z = z; this.y = 0.15;
    this.mesh = B.MeshBuilder.CreateBox('key', { width: 0.32, height: 0.05, depth: 0.12 }, scene);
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

// ==================== БУ ====================
class Boo {
  constructor(B, scene, mats, id, room, floor) {
    this.id = id; this.room = room; this.floor = floor;
    const r = MAP.floors[floor].rooms.find(x => x.id === room);
    this.x = r.x + r.w / 2; this.z = r.z + r.d / 2; this.y = 1.4;
    this.hp = rnd(...C.BOO_HP); this.maxHp = this.hp;
    this.state = 'idle'; this.chaseT = 0; this.voiceT = rnd(...C.BOO_VOICE);
    this.suckT = 0; this.stunT = 0; this.wobble = rnd(0, 6.28); this.spin = 0;
    const g = new B.TransformNode('boo' + id, scene);
    const head = B.MeshBuilder.CreateSphere('bh', { diameter: 0.7, segments: 12 }, scene); head.material = mats.boo; head.position.y = 0.3; head.parent = g;
    const body = B.MeshBuilder.CreateCylinder('bb', { diameterTop: 0.6, diameterBottom: 0.04, height: 0.95, tessellation: 12 }, scene); body.material = mats.boo; body.position.y = -0.28; body.parent = g;
    const e1 = B.MeshBuilder.CreateSphere('be1', { diameter: 0.13 }, scene); e1.material = mats.dark; e1.position.set(-0.16, 0.4, 0.28); e1.parent = g;
    const e2 = B.MeshBuilder.CreateSphere('be2', { diameter: 0.13 }, scene); e2.material = mats.dark; e2.position.set(0.16, 0.4, 0.28); e2.parent = g;
    const mouth = B.MeshBuilder.CreateSphere('bm', { diameter: 0.18 }, scene); mouth.material = mats.dark; mouth.position.set(0, 0.18, 0.3); mouth.parent = g;
    this.mesh = g;
  }
  update(dt, p, game) {
    if (this.state === 'captured') { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    this.wobble += dt * 3;
    const dd = d2(this.x, this.z, p.x, p.z);
    const sameFloor = p.floor === this.floor;
    if (this.mesh) {
      this.mesh.position.set(this.x, this.y + Math.sin(this.wobble) * 0.15, this.z);
      this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
    }
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.mesh) this.mesh.rotation.z = Math.sin(this.stunT * 20) * 0.2;
      if (this.stunT <= 0 && this.state === 'stunned') { this.state = 'chase'; if (this.mesh) this.mesh.rotation.z = 0; }
    }
    switch (this.state) {
      case 'idle':
        if (sameFloor && dd < 12 && p.flashlightOn) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); }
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
        if (this.voiceT <= 0) { this.voiceT = rnd(...C.BOO_VOICE); game.atm.playAt('boo_' + rndi(1, 7), { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        if (this.chaseT > rnd(...C.BOO_CHASE_ESC) && dd > 6) { this.escape(game); break; }
        if (sameFloor && dd < 2.8 && p.vacuumOn && this.stunT > 0) { this.state = 'suck'; this.suckT = 0; game.atm.playAt('boo_suck', { x: this.x, z: this.z, floor: this.floor }, { volume: 1 }); }
        if (sameFloor && dd < 1.4 && p.health.invuln <= 0) { if (p.health.takeDamage(15)) { game.onDamage(); p.health.applyFear(1); } }
        break;
      case 'stunned':
        if (sameFloor && dd < 2.8 && p.vacuumOn) { this.state = 'suck'; this.suckT = 0; game.atm.playAt('boo_suck', { x: this.x, z: this.z, floor: this.floor }, { volume: 1 }); }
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
  escape(game) { this.state = 'idle'; this.suckT = 0; if (this.mesh) this.mesh.scaling.setScalar(1); game.stopDanger(); game.atm.playAt('boo_vanish', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.8 }); }
  stun() { if (this.state === 'chase') { this.state = 'stunned'; this.stunT = C.BOO_STUN; } }
}

// ==================== ВОЛАНД ====================
class Voland {
  constructor(B, scene, mats) {
    this.floor = 3; this.x = 12; this.z = 12; this.state = 'patrol';
    this.target = null; this.lastSeen = null; this.memT = 0; this.chaseT = 0;
    this.doorT = 0; this.spawned = false; this.flankT = 0; this.curRoom = '3-st';
    const g = new B.TransformNode('voland', scene);
    const body = B.MeshBuilder.CreateCylinder('vb', { diameterTop: 0.6, diameterBottom: 1.0, height: 1.9, tessellation: 14 }, scene); body.material = mats.vol; body.position.y = 0.95; body.parent = g;
    const head = B.MeshBuilder.CreateSphere('vh', { diameter: 0.5, segments: 12 }, scene); head.material = mats.vol; head.position.y = 2.1; head.parent = g;
    const hat = B.MeshBuilder.CreateCylinder('vht', { diameter: 0.55, height: 0.5, tessellation: 12 }, scene); hat.material = mats.vol; hat.position.y = 2.5; hat.parent = g;
    const brim = B.MeshBuilder.CreateCylinder('vbr', { diameter: 0.9, height: 0.06, tessellation: 14 }, scene); brim.material = mats.vol; brim.position.y = 2.3; brim.parent = g;
    const e1 = B.MeshBuilder.CreateSphere('ve1', { diameter: 0.1 }, scene); e1.material = mats.volEye; e1.position.set(-0.12, 2.15, 0.22); e1.parent = g;
    const e2 = B.MeshBuilder.CreateSphere('ve2', { diameter: 0.1 }, scene); e2.material = mats.volEye; e2.position.set(0.12, 2.15, 0.22); e2.parent = g;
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
              if (d.closed && !d.locked) { d.closed = false; d.target = 1; game.atm.playAt('door_open_1', { x: dn.x, z: dn.z, floor: this.floor }, { volume: 0.8 }); }
            } else if (!d.closed && d2(dn.x, dn.z, this.x, this.z) < 4.5) {
              d.closed = true; d.target = 0; game.atm.playAt('door_close_' + rndi(1, 2), { x: dn.x, z: dn.z, floor: this.floor }, { volume: 0.7 }); }
          } }
        if (same && Math.random() < C.VOLAND_BREAK_CH * dt) game.atm.playAt(pick(['break_1', 'fall', 'crash']), { x: this.x + rnd(-6, 6), z: this.z + rnd(-6, 6), floor: this.floor }, { volume: 0.8 });
        if (same && dd < C.VOLAND_SEE) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; this.chaseT = 0; game.startDanger(); game.atm.playAt('voland_hit_1', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        break;
      case 'chase':
        this.chaseT += dt; this.memT += dt;
        if (same && dd < 14) { this.lastSeen = { x: p.x, z: p.z }; this.memT = 0;
          const a = Math.atan2(p.z - this.z, p.x - this.x);
          this.x += Math.cos(a) * 2.7 * dt; this.z += Math.sin(a) * 2.7 * dt;
          if (dd < 1.6 && p.health.invuln <= 0) { if (p.health.takeDamage(25)) { game.onDamage(); p.health.applyFear(2); } this.x -= Math.cos(a) * 2; this.z -= Math.sin(a) * 2; }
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

// ==================== GAMEBOY HORROR (верхняя половина) ====================
class GameBoyHorror {
  constructor() { this.canvas = null; this.ctx = null; }
  build(host) {
    const wrap = document.createElement('div'); wrap.id = 'wm-gb';
    // полная высота корпуса ~ width*1.37; показываем верхнюю половину (низ за экраном)
    wrap.style.cssText = 'position:absolute;right:12px;bottom:-96px;width:172px;height:236px;pointer-events:auto;cursor:pointer;filter:drop-shadow(0 6px 16px rgba(0,0,0,.85));';
    wrap.innerHTML = `<img src="${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}" style="width:100%;height:100%;object-fit:contain;pointer-events:none;" alt="">
      <canvas id="wm-gb-screen" width="128" height="80" style="position:absolute;left:27px;top:21px;width:118px;height:74px;background:#9bbc0f;border:2px solid #0f380f;border-radius:3px;image-rendering:pixelated;"></canvas>`;
    host.appendChild(wrap);
    this.canvas = wrap.querySelector('#wm-gb-screen');
    this.ctx = this.canvas.getContext('2d');
    this.wrap = wrap;
  }
  render(stats) {
    const c = this.ctx; if (!c) return;
    c.fillStyle = '#9bbc0f'; c.fillRect(0, 0, 128, 80);
    c.fillStyle = '#0f380f'; c.font = 'bold 11px monospace'; c.textAlign = 'left';
    const t = Math.floor(stats.time);
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    c.fillText('TIME ' + mm + ':' + ss, 4, 13);
    c.fillText('COINS ' + stats.coins, 4, 27);
    c.fillText('BOOS  ' + stats.boos + '/' + C.BOO_TOTAL, 4, 41);
    c.fillText('KEYS  ' + stats.keys + '/' + C.KEY_TOTAL, 4, 55);
    c.fillText('DOORS ' + stats.doors + '/' + C.DOORS_TOTAL, 4, 69);
  }
}

// ==================== ГЛАВНЫЙ ОБЪЕКТ ====================
export const Game1 = {
  B: null, engine: null, scene: null, camera: null, canvas: null, container: null,
  player: null, atm: null, boos: [], voland: null, coins: [], keys: [],
  doors: new Map(), interactables: [], windows: [], mats: null, lights: [],
  hud: null, gb: null, state: 'loading', running: false,
  suckPull: 0, dangerSrc: null, noiseSrc: null, startMusicSrc: null,
  stats: { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false },
  timers: { lightning: rnd(...C.LIGHTNING), scary: rnd(...C.SCARY), voland: C.VOLAND_DELAY },
  volandSpawned: false, showcaseT: 0, deathT: 0, deathPhase: 0,
  lastRoom: '', roomNameT: 0, roomNameState: 'hidden',
  lastT: 0, _flashPrev: false, _listeners: [], _jv: { x: 0, y: 0 }, _keys: {},
  flash: null, flashCone: null, hemi: null, amb: null, dirLight: null, shadowGen: null,
  heartFill: null, hpEl: null, stamFill: null, roomEl: null, useEl: null, stuckEl: null, stuckFill: null, dmgEl: null,

  async start(payload = {}) {
    L('start', 'запуск классического режима', ['Game1.start()']);
    this.container = $('game-container');
    if (!this.container) { L('no-container', 'game-container не найден', [], null, 'error'); return; }
    this.container.innerHTML = '';
    this.container.style.filter = '';
    const loader = this.createLoader();
    try {
      // полностью глушим музыку select-экрана
      try { window.SoundsEngine?.stopAll(); } catch (e) {}
      try { Settings.init(); if (Settings.apply) Settings.apply(); } catch (e) {}
      try { window.SoundsEngine?.init(); } catch (e) {}
      updateLoader(this, 5, 'Загрузка звуков...', 0, 1);
      await ensureSounds(GAME_SOUNDS);
      updateLoader(this, 20, 'Загрузка движка...', 0, 1);
      this.B = window.BABYLON; B = window.BABYLON;
      await ensureBabylon();
      this.B = window.BABYLON; B = window.BABYLON;
      updateLoader(this, 35, 'Создание сцены...', 0, 1);
      await this.initScene();
      updateLoader(this, 55, 'Генерация особняка...', 0, 1);
      await sleep(60);
      const m = buildMaterials(this.scene);
      this.mats = m;
      const w = buildWorld(this.B, this.scene, m, Settings.current);
      this.interactables = w.interactables; this.doors = w.doors; this.windows = w.windows; this.lights = w.lights;
      updateLoader(this, 75, 'Расселение призраков...', 0, 1);
      await sleep(60);
      this.spawnBoos();
      this.voland = new Voland(this.B, this.scene, m);
      // стартовые монеты/ключи в случайных комнатах
      const roomPool = ALL_ROOMS.filter(o => o.r.type !== 'stairs' && o.r.type !== 'attic');
      for (let i = 0; i < 8; i++) { const o = pick(roomPool); this.coins.push(new Coin(this.B, this.scene, o.r.x + rnd(1, o.r.w - 1), o.r.z + rnd(1, o.r.d - 1), o.floor, m.gold)); }
      for (let i = 0; i < 3; i++) { const o = pick(roomPool); this.keys.push(new KeyItem(this.B, this.scene, o.r.x + rnd(1, o.r.w - 1), o.r.z + rnd(1, o.r.d - 1), o.floor, m.gold)); }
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
        <div id="wm-ld-bytes" style="font-size:11px;margin-top:8px;color:#999;"></div></div>`;
    this.container.appendChild(el);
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
    this.scene.clearColor = new BB.Color4(0.02, 0.015, 0.035, 1);
    this.scene.fogMode = BB.Scene.FOGMODE_EXP2;
    this.scene.fogColor = new BB.Color3(0.05, 0.04, 0.08);
    this.scene.fogDensity = 0.02;
    this.camera = new BB.FreeCamera('cam', new BB.Vector3(0, 1.6, 0), this.scene);
    this.camera.minZ = 0.05; this.camera.maxZ = 140; this.camera.fov = 1.15;
    this.camera.inertia = 0; this.camera.angularSensibility = 1e9; this.camera.speed = 0;
    this.camera.inputs.clear();
    this.scene.activeCamera = this.camera;
    // ОСВЕЩЕНИЕ — чтобы мир был виден без фонарика
    this.amb = new BB.HemisphericLight('amb', new BB.Vector3(0, 1, 0), this.scene);
    this.amb.intensity = 0.55; this.amb.diffuse = new BB.Color3(0.5, 0.48, 0.62);
    this.amb.groundColor = new BB.Color3(0.12, 0.1, 0.16);
    this.hemi = this.amb;
    this.dirLight = new BB.DirectionalLight('dir', new BB.Vector3(-0.4, -1, -0.3), this.scene);
    this.dirLight.intensity = 0.35; this.dirLight.diffuse = new BB.Color3(0.6, 0.6, 0.8);
    this.dirLight.position = new BB.Vector3(20, 30, 20);
    try {
      this.shadowGen = new BB.ShadowGenerator(1024, this.dirLight);
      this.shadowGen.useBlurExponentialShadowMap = true; this.shadowGen.blurKernel = 16;
    } catch (e) {}
    this.flash = new BB.SpotLight('flash', new BB.Vector3(0, 0, 0), new BB.Vector3(0, 0, 1), 0.95, 18, this.scene);
    this.flash.diffuse = new BB.Color3(1, 0.96, 0.84); this.flash.specular = new BB.Color3(1, 0.97, 0.88);
    this.flash.intensity = 0; this.flash.range = 24;
    // видимый конус луча фонарика
    this.flashCone = BB.MeshBuilder.CreateCylinder('cone', { diameterTop: 0.1, diameterBottom: 3.2, height: 9, tessellation: 16 }, this.scene);
    const coneM = new BB.StandardMaterial('coneM', this.scene);
    coneM.emissiveColor = new BB.Color3(1, 0.92, 0.7); coneM.alpha = 0.06; coneM.disableLighting = true; coneM.backFaceCulling = false;
    this.flashCone.material = coneM; this.flashCone.isPickable = false; this.flashCone.setEnabled(false);
    this.applyGraphics();
  },

  applyGraphics() {
    const s = Settings.current, BB = this.B;
    const scale = { no_distortion: 1, ultra: 1, high: 1.15, medium: 1.4, low: 1.8 }[s.render3D] || 1;
    try { this.engine.setHardwareScalingLevel(scale / Math.min(devicePixelRatio || 1, 2)); } catch (e) {}
    const dd = { no_simplification: 160, far: 90, near: 55, close: 32 }[s.drawDistance] || 90;
    this.scene.fogDensity = 1 / dd;
    const maxL = { ultra: 999, high: 28, medium: 16, low: 8 }[s.realisticLight] || 16;
    this.lights.forEach((li, i) => li.setEnabled(i < maxL));
    this.amb.intensity = s.realisticLight === 'ultra' ? 0.6 : 0.5;
    if (this.shadowGen) this.shadowGen.getShadowMap().refreshRate = s.shadows === 'off' ? 0 : s.shadows === 'simple' ? 2 : 1;
    this.dirLight.intensity = s.shadows === 'off' ? 0.1 : 0.35;
  },

  spawnBoos() {
    const pool = ALL_ROOMS.filter(o => o.r.type !== 'stairs' && o.r.type !== 'attic' && o.r.type !== 'balcony');
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, C.BOO_TOTAL);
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
      #wm-hp{position:absolute;left:18px;bottom:2px;color:#fff;font-size:12px;text-shadow:0 1px 3px #000;}
      #wm-stamina{position:absolute;left:18px;bottom:-12px;width:84px;height:6px;background:rgba(0,0,0,.5);border-radius:3px;overflow:hidden;}
      #wm-stamina-fill{height:100%;width:100%;background:linear-gradient(90deg,#3a8,#5BE584);}
      #wm-cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#fff;border-radius:50%;box-shadow:0 0 4px #000;}
      #wm-use{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border:2px solid #5BE584;border-radius:50%;opacity:0;transition:opacity .2s;}
      #wm-stuck{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;height:14px;background:rgba(0,0,0,.6);border:2px solid #f55;border-radius:8px;display:none;}
      #wm-stuck-fill{height:100%;width:0;background:linear-gradient(90deg,#f55,#fa0);}
      #wm-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s ease;}
      #wm-controls.on{opacity:1;}
      .wm-btn{position:absolute;pointer-events:auto;width:64px;height:64px;border-radius:50%;background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center;-webkit-user-select:none;user-select:none;}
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
        <div class="wm-btn" id="wm-b-run" style="right:20px;bottom:196px;">БЕГ</div>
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

  showRoomName(name) { if (!this.roomEl) return; this.roomEl.textContent = name; this.roomNameState = 'appear'; this.roomNameT = 0; },
  updateRoomName(dt) {
    if (this.roomNameState === 'hidden' || !this.roomEl) return;
    this.roomNameT += dt; let a = 1;
    if (this.roomNameState === 'appear') { a = this.roomNameT / C.ROOM_NAME.appear; if (a >= 1) { a = 1; this.roomNameState = 'hold'; this.roomNameT = 0; } }
    else if (this.roomNameState === 'hold') { if (this.roomNameT >= C.ROOM_NAME.hold) { this.roomNameState = 'fade'; this.roomNameT = 0; } }
    else if (this.roomNameState === 'fade') { a = 1 - this.roomNameT / C.ROOM_NAME.fade; if (a <= 0) { a = 0; this.roomNameState = 'hidden'; } }
    this.roomEl.style.opacity = a.toFixed(3);
  },

  // ==================== ВВОД ====================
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
    const mm = e => { if (document.pointerLockElement === this.canvas && this.state === 'play') {
      this.player.yaw -= e.movementX * 0.0022; this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022, -1.5, 1.5); } };
    document.addEventListener('mousemove', mm); this._listeners.push(['mousemove', mm]);
    const md = e => { if (this.state !== 'play') return;
      if (!document.pointerLockElement) { try { this.canvas.requestPointerLock(); } catch (x) {} }
      else if (e.button === 0) this.interact(); else if (e.button === 2) this.toggleVac(); };
    this.canvas.addEventListener('mousedown', md); this._listeners.push(['mousedown', md]);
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
    try { window.SoundsEngine?.play(this.player.flashlightOn ? 'flashlight_on' : 'flashlight_off', { type: 'effects', volume: 0.6 }); } catch (e) {}
    if (this.player.flashlightOn && !this._flashPrev) {
      for (const b of this.boos) if (b.state === 'chase' && b.floor === this.player.floor && d2(b.x, b.z, this.player.x, this.player.z) < 9) b.stun();
    }
    this._flashPrev = this.player.flashlightOn;
  },
  toggleVac() {
    this.player.vacuumOn = !this.player.vacuumOn;
    try { window.SoundsEngine?.play(this.player.vacuumOn ? 'flashlight_on' : 'flashlight_off', { type: 'effects', volume: 0.6 }); } catch (e) {}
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
        const sid = r && r.type === 'lux' ? 'step_carpet_' + rndi(1, 2) : r && (r.type === 'toilet' || r.type === 'stairs' || r.type === 'balcony') ? 'step_floor_' + rndi(1, 3) : 'step_wood_' + rndi(1, 2);
        try { window.SoundsEngine?.play(sid, { type: 'effects', volume: 0.45 }); } catch (e) {} }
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
      for (const [k, d] of this.doors) {
        const dd = d2(d.node.position.x, d.node.position.z, p.x, p.z);
        if (dd < bd) { bd = dd; target = { kind: 'door', ref: d }; }
      }
      for (const ky of this.keys) {
        if (ky.collected || ky.floor !== p.floor) continue;
        const dd = d2(ky.x, ky.z, p.x, p.z); if (dd < 1.2) { ky.collected = true; ky.mesh.setEnabled(false); this.stats.keys++; try { window.SoundsEngine?.play('key_take_1', { type: 'effects', volume: 0.8 }); } catch (e) {} return; }
      }
    }
    if (!target) return;
    if (target.kind === 'door' || target.type === 'door') {
      const d = target.ref || this.doors.get(target.key); if (!d) return;
      if (d.locked) {
        try { window.SoundsEngine?.play('door_locked_' + rndi(1, 4), { type: 'effects', volume: 0.8 }); } catch (e) {}
        if (this.stats.keys > 0) { d.locked = false; this.stats.keys--;
          try { window.SoundsEngine?.play('door_unlock_' + rndi(1, 3), { type: 'effects', volume: 0.9 }); } catch (e) {}
          d.closed = false; d.target = 1; this.stats.doors++; }
      } else {
        d.closed = !d.closed; d.target = d.closed ? 0 : 1;
        try { window.SoundsEngine?.play(d.closed ? 'door_close_' + rndi(1, 2) : 'door_open_1', { type: 'effects', volume: 0.8 }); } catch (e) {}
        if (!d.closed) this.stats.doors++;
      }
    } else if (target.kind === 'wardrobe' || target.kind === 'chest') {
      const it = target.ref || target;
      it.open = it.open > 0.5 ? 0 : 1; it.target = it.open;
      try { window.SoundsEngine?.play(it.open ? 'door_open_1' : 'door_close_1', { type: 'effects', volume: 0.7 }); } catch (e) {}
      if (it.open && !it.looted) { it.looted = true;
        for (let i = 0; i < (it.coins || 2); i++) this.coins.push(new Coin(this.B, this.scene, it.x + rnd(-0.3, 0.3), it.z + rnd(-0.3, 0.3), p.floor, this.mats.gold)); }
    } else if (target.kind === 'gramophone' || target.kind === 'radio') {
      const it = target.ref || target;
      it.playing = !it.playing;
      if (it.playing) { try { it.src = window.SoundsEngine?.play(it.kind === 'gramophone' ? 'gramophone' : 'radio_' + rndi(1, 5), { type: 'effects', loop: true, volume: 0.6 }); } catch (e) {} }
      else if (it.src) { try { window.SoundsEngine?.stop(it.src); } catch (e) {} it.src = null; }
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

  // ==================== ПОКАЗ ОСОБНЯКА (плавные камеры) ====================
  showcaseViews() {
    return [
      { x: 7, z: 3, y: 2.2, ry: 0.6, rx: 0.1 },     // 0 сек — комната 107
      { x: 20, z: 4, y: 2.2, ry: -0.8, rx: 0.1 },   // 2.2 — комната 108
      { x: 2.5, z: 20, y: 3.5, ry: 1.2, rx: 0.25 }, // 4.5 — холл ракурс 1
      { x: 2.5, z: 8, y: 4.5, ry: 0.4, rx: 0.5 },   // 6.5 — холл ракурс 2
      { x: this.player.x, z: this.player.z, y: 1.6, ry: this.player.yaw, rx: 0 } // 8.7 — персонаж
    ];
  },
  updateShowcase(dt) {
    this.showcaseT += dt;
    const T = C.SHOWCASE, views = this.showcaseViews(), cam = this.camera;
    let idx = 0;
    for (let i = T.length - 1; i >= 0; i--) if (this.showcaseT >= T[i]) { idx = i; break; }
    if (idx >= views.length) idx = views.length - 1;
    const v = views[idx];
    const segStart = T[idx], segEnd = T[idx + 1] != null ? T[idx + 1] : T[idx] + 2.3;
    const k = clamp((this.showcaseT - segStart) / Math.max(0.1, segEnd - segStart), 0, 1);
    const ease = k * k * (3 - 2 * k);
    const prev = idx > 0 ? views[idx - 1] : v;
    cam.position.set(lerp(prev.x, v.x, ease), lerp(prev.y, v.y, ease), lerp(prev.z, v.z, ease));
    cam.rotation.set(lerp(prev.rx, v.rx, ease), lerp(prev.ry, v.ry, ease), 0);
    if (idx >= 4 && !this._ctrlOn) {
      this._ctrlOn = true;
      $('wm-controls')?.classList.add('on');
      if (this.hud) this.hud.style.opacity = '1';
      this.startAmbient();
    }
    if (this.showcaseT >= T[5]) {
      this.state = 'play'; this.stats.time = 0;
      this.player.x = MAP.spawn.x; this.player.z = MAP.spawn.z; this.player.yaw = MAP.spawn.yaw;
      const r = this.roomAt(this.player.x, this.player.z, 1);
      this.showRoomName(r ? r.name : 'ЗАЛ'); this.lastRoom = r ? r.id : '';
      // скрытый таймер 1 мин + музыка «Начало»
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
      if (this.gb) this.gb.render(this.stats);
      this.updateRoomName(dt);
    } catch (e) { L('loop-err', 'ошибка цикла', ['loop()'], e, 'error'); }
    // ★ ГЛАВНЫЙ ФИКС: рендер сцены каждый кадр ★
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
    this.flash.intensity = p.flashlightOn ? 2.2 : 0;
    if (this.flashCone) {
      this.flashCone.setEnabled(p.flashlightOn);
      if (p.flashlightOn) {
        this.flashCone.position.copyFrom(this.camera.position);
        this.flashCone.rotation.copyFrom(this.camera.rotation);
        this.flashCone.rotate(this.B.Axis.X, Math.PI / 2, this.B.Space.LOCAL);
        this.flashCone.translate(this.B.Axis.Z, 4.5, this.B.Space.LOCAL);
      }
    }
  },
  updatePlay(dt) {
    this.stats.time += dt;
    this.movePlayer(dt);
    this.player.health.update(dt);
    for (const [, d] of this.doors) {
      d.angle = lerp(d.angle, d.target, dt * 5);
      d.mesh.rotation.y = d.horiz ? d.angle * 1.6 : 0;
      d.mesh.rotation.z = d.horiz ? 0 : d.angle * 1.6;
    }
    for (const c of this.coins) {
      c.update(dt, this);
      if (!c.collected && c.floor === this.player.floor && d2(c.x, c.z, this.player.x, this.player.z) < 0.9) {
        c.collected = true; c.mesh.setEnabled(false); this.stats.coins++;
        try { window.SoundsEngine?.play('money', { type: 'effects', volume: 0.8 }); } catch (e) {}
      }
    }
    for (const k of this.keys) k.update(dt);
    for (const b of this.boos) b.update(dt, this.player, this);
    const kk = this._keys;
    const pulling = (kk.KeyS || kk.ArrowDown || (this._jv && this._jv.y > 0.5)) && this.player.pitch > 0.25;
    this.suckPull = lerp(this.suckPull, pulling ? clamp(this.player.pitch / 1.2, 0, 1) : 0, dt * 6);
    if (this.stuckEl) this.stuckEl.style.display = this.suckPull > 0.01 ? 'block' : 'none';
    if (this.stuckFill) this.stuckFill.style.width = (this.suckPull * 100) + '%';
    // таймер Воланда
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
      for (const b of this.boos) if (b.floor === this.player.floor && b.room !== r.id && (b.state === 'chase' || b.state === 'suck' || b.state === 'stunned')) { b.state = 'idle'; b.suckT = 0; if (b.mesh) b.mesh.scaling.setScalar(1); this.stopDanger(); }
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
    try { window.SoundsEngine?.play('damage', { type: 'effects', volume: 0.9 }); } catch (e) {}
  },
  onDamageSoft() { if (this.dmgEl && Math.random() < 0.3) this.dmgEl.style.boxShadow = 'inset 0 0 60px rgba(200,0,0,.4)'; },
  showStreamer() {
    const el = $('wm-streamer'); if (!el) return;
    el.style.display = 'flex'; el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => { el.style.display = 'none'; }, 400); }, 2600);
  },
  lightning() {
    for (const w of this.windows) if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.9, 0.95, 1);
    if (this.amb) this.amb.intensity = 1.4;
    setTimeout(() => {
      for (const w of this.windows) if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new this.B.Color3(0.06, 0.08, 0.16);
      if (this.amb) this.amb.intensity = 0.55;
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
    try { window.SoundsEngine?.play('message', { type: 'effects', volume: 0.8 }); } catch (e) {}
    if (Math.random() < 0.5) {
      this.keys.push(new KeyItem(this.B, this.scene, b.x, b.z, b.floor, this.mats.gold));
      try { window.SoundsEngine?.play('key_appear', { type: 'effects', volume: 0.7 }); } catch (e) {}
    }
  },

  // ==================== СМЕРТЬ / ПОБЕДА ====================
  die() {
    if (this.state === 'dead') return;
    this.player.alive = false; this.state = 'dead'; this.deathT = 0; this.deathPhase = 0;
    this.stopDanger();
    const ctrl = $('wm-controls'); if (ctrl) ctrl.classList.remove('on');
    if (this.hud) this.hud.style.opacity = '0';
    // effects -70%, музыка проигрыша 100%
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
    this.stopDanger();
    if (this.noiseSrc) { try { window.SoundsEngine?.stop(this.noiseSrc); } catch (e) {} this.noiseSrc = null; }
    if (this.startMusicSrc) { try { window.SoundsEngine?.stop(this.startMusicSrc); } catch (e) {} this.startMusicSrc = null; }
    if (this.atm) this.atm.stopAllLoops();
    for (const [ev, fn] of this._listeners) { try { document.removeEventListener(ev, fn); } catch (e) {} }
    this._listeners = [];
    try { this.scene && this.scene.dispose(); } catch (e) {}
    try { this.engine && this.engine.dispose(); } catch (e) {}
    if (this.container) { this.container.innerHTML = ''; this.container.style.filter = ''; }
    this.doors.clear(); this.coins = []; this.keys = []; this.boos = [];
    L('stop', 'игра остановлена', ['Game1.stop()']);
  }
};
function updateLoader(g, pct, status, bytes, total) {
  const b = $('wm-ld-bar'), s = $('wm-ld-status'), by = $('wm-ld-bytes');
  if (b) b.style.width = pct + '%';
  if (s && status) s.textContent = status;
  if (by) by.textContent = bytes ? (bytes).toLocaleString('ru') + ' / ' + (total).toLocaleString('ru') + ' байт' : '';
}
window.Game1 = Game1;
export default Game1;
