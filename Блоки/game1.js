// Блоки/game1.js
// ============================================================================
// Woland's Mansion — Classic Mode.
// Полная переделка под промт:
// • Загрузка 1:1 как в index-1.html (WebGL-туннель, статусы, ETA, финальный белый переход).
// • Показ особняка: 0с – комната 1, 2.2с – комната 2, 4.5с – холл (ракурс 1),
//   6.5с – холл (ракурс 2), 8.7с – камера персонажа, 11с – разблокировка UI/сенсора.
// • HUD: здоровье сверху, сердце уменьшается к центру, пульс 65→120/150,
//   испуг (лёгкий 80 HP / сильный 50 HP), восстановление с 80 пульса (1 HP / 2 с),
//   скорость 125% → 80% → 100%, стамина и бег.
// • Кнопки-смайлы: 🔦 🌀 🏃 ✋; пауза ⏸️ по центру сверху.
// • Комнаты по карте (1–3 этажи), лестницы между этажами, название комнаты
//   появляется 0.75с, держится 1.5с, исчезает 1.5с.
// • Физика звука: стены 15%, двери 25%, пол/потолок 5%, эхо, панорама.
// • БУ: 10 штук по одному в случайных комнатах, погоня (Опасность.mp3),
//   звуки БУ1–7 раз в 5–15с, побег сквозь стену через 30–60с, заморозка за стеной,
//   оглушение фонариком, всасывание (Всасывание.mp3), здоровье 50–250,
//   перетягивание (стоять = -1 HP / 0.1с, тянуть = 0–10 HP/с), вырывание 5–10с,
//   шанс 50% исчезнуть при выключении пылесоса, заморозка при выходе из комнаты.
// • Воланд: спавн через 60с (Начало.opus), патруль по этажам, открывает двери,
//   иногда звук разбитого (20%), погоня (Погоня.opus / Опасность.mp3),
//   память, фланкирование, амбу́ш (20%), урон 25, испуг 2 уровня.
// • Молнии каждые 40–60с: звук Гроза1–9 с физикой, вспышка неба/света из окон.
// • Страшные звуки каждые 30–45с (40% шанс), стример с Воландом на весь экран.
// • Смерть: падение тела, камера 90°, Good night! 4:3 на весь экран,
//   Проигрыш.mp3 (0.8с), затемнение на 6.8с + 1.5с, результаты + Проигрыш результаты.
// • Победа: Победа.opus, затемнение, результаты + Победа результаты.
// • GameBoy Horror: обновляется в цикле, не перекрывает управление.
// • Урон: 1.5с бессмертия, одновременно только от одного существа.
// ============================================================================

import { Settings } from '../Фон/settings-manager.js';

let B = null;

const L = (a, m, c, e, lv) => {
  try {
    if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)('game1', a, m, c, e);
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

// ==================== КОНСТАНТЫ ====================
const C = {
  HP_MAX: 100,
  PULSE_NORMAL: 65,
  PULSE_LIGHT: 120,
  PULSE_HEAVY: 150,
  REGEN_RATE: 0.5,          // 1 HP в 2 сек
  REGEN_PULSE_MAX: 80,
  FEAR_LIGHT_CAP: 80,
  FEAR_HEAVY_CAP: 50,
  FEAR_DURATION: 10,
  SPEED_FEAR: 1.25,
  SPEED_DECAY: 0.03,
  SPEED_MIN: 0.8,
  SPEED_RECOVER: 0.05,
  SPEED_RUN: 1.5,
  STAMINA_DRAIN: 22,
  STAMINA_RECOVER: 16,
  INVULN: 1.5,
  WALK: 3.2,
  WALL_ATT: 0.15,
  DOOR_ATT: 0.25,
  FLOOR_ATT: 0.05,
  BOO_HP: [50, 250],
  BOO_CHASE_ESC: [30, 60],
  BOO_BREAK: [5, 10],
  BOO_VOICE: [5, 15],
  BOO_SUCK_DMG: [0, 10],
  BOO_PLAYER_DPS: 10,       // 1 HP в 0.1 сек
  BOO_STUN: 2.5,
  BOO_HIT: 15,
  BOO_SPEED: 2.3,
  LIGHTNING: [40, 60],
  SCARY: [30, 45],
  SCARY_CHANCE: 0.4,
  VOLAND_DELAY: 60,
  VOLAND_BREAK_CH: 0.2,
  VOLAND_FLANK_CH: 0.2,
  VOLAND_AMBUSH_CH: 0.2,
  VOLAND_SEE: 16,
  VOLAND_HIT: 25,
  SHOWCASE_T: [0, 2.2, 4.5, 6.5, 8.7, 11.0],
  SHOWCASE_BLEND: 0.45,
  DOORS_TOTAL: 15,
  BOO_TOTAL: 10,
  COIN_TOTAL: 25,
  KEY_TOTAL: 5,
  ECHO_MIN: 14,
  ECHO_GAIN: 0.32,
  ECHO_MS: 120,
  SLEEP_V: 0.06,
  SLEEP_T: 0.5,
  DEATH_FALL: 0.7,
  DEATH_GOODNIGHT_DELAY: 0.8,
  DEATH_FADE_START: 6.8,
  DEATH_FADE_DUR: 1.5,
  WIN_FADE_START: 3.0,
  WIN_FADE_DUR: 1.5,
  ROOM_APPEAR: 0.75,
  ROOM_HOLD: 1.5,
  ROOM_FADE: 1.5,
  PLAYER_RADIUS: 0.38,
  PLAYER_EYE: 1.6,
  FLOOR_H: 4,
  STAIRS_RADIUS: 1.1
};

// ==================== КАРТА (по 3 планам) ====================
const MAP = {
  spawn: { room: '1-zal', x: 2.5, z: 21, yaw: 0 },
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

// ==================== ЗВУКИ (ID из load.json) ====================
const SOUND_IDS = [
  'menu_loading','menu_theme','btn_click','btn_select','btn_back','transition','money','message','reset',
  'boo_suck','boo_vanish','boo_1','boo_2','boo_3','boo_4','boo_5','boo_6','boo_7',
  'voland_hit_1','voland_hit_2','chase','boss_search','boss_portal','boss_phase_1','boss_phase_2','boss_phase_3',
  'suck_loop','gramophone','star','end_theme','start_theme','danger','win_results','win_theme','mansion_show',
  'lose_results','lose_theme','boss_talk','boss_defeated',
  'wind_hall_1','wind_hall_2','wind_hall_3','wind_hall_4','wind_1','wind_2','wind_3','wind_4',
  'heal','storm_1','storm_2','storm_3','storm_4','storm_5','storm_6','storm_7','storm_8','storm_9',
  'door_close_1','door_close_2','door_locked_1','door_locked_2','door_locked_3','door_locked_4','door_open_1',
  'key_show','keys_take','throw','key_drop_1','key_drop_2','coin','lock_open','key_exit_take_1','key_exit_take_2',
  'key_take_1','key_take_2','floor_sink_1','floor_sink_2','heart_appear','key_appear','item_fly',
  'door_unlock_1','door_unlock_2','door_unlock_3','puzzle_solved','heart_jump','heart_1','heart_2',
  'projectile_explode_1','projectile_explode_2','projectile_explode_3','projectile_explode_4',
  'projectile_fly_1','projectile_fly_2','projectile_fly_3','damage','flashlight_on','flashlight_off',
  'break_1','crash','fall','step_wood_1','step_wood_2','step_carpet_1','step_carpet_2',
  'step_floor_1','step_floor_2','step_floor_3','noise',
  'king_dialog_1','king_dialog_2','king_dialog_3','king_banish','king_laugh_1','king_laugh_2','king_not_all',
  'radio_1','radio_2','radio_3','radio_4','radio_5',
  'scary_1','scary_2','scary_3','scary_4','scary_5','scary_6','scary_7','scary_8','scary_9','scary_10','scary_11',
  'gameboy_message'
];

// ==================== BABYLON ====================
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

// ==================== WEBGL ТУННЕЛЬ ЗАГРУЗКИ (как в index) ====================
const TUNNEL_VS = `attribute vec2 a_pos;varying vec2 v_uv;void main(){v_uv=a_pos*0.5+0.5;gl_Position=vec4(a_pos,0.0,1.0);}`;
const TUNNEL_FS = `precision mediump float;varying vec2 v_uv;uniform float u_time;uniform vec2 u_res;uniform float u_err;uniform float u_speed;
float h11(float p){return fract(sin(p*127.1)*43758.5453);}
vec2 rot2(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
void main(){vec2 uv=(v_uv-0.5)*2.0;uv.x*=u_res.x/max(u_res.y,1.0);float t=u_time;
float r=length(uv);float ang=atan(uv.y,uv.x);float rr=max(r,0.0009);float depth=0.26/rr;
float star=1.0+0.22*sin((ang+depth*0.55)*6.0);float dmod=depth*star;
float phase=fract(dmod*1.15-t*0.75);float band=clamp(1.0-min(1.0,abs(phase-0.5)*2.0/0.62),0.0,1.0);band=pow(band,1.25);
float steps=fract(dmod*2.3-t*1.5);float stepEdge=smoothstep(0.0,0.12,steps)*smoothstep(1.0,0.88,steps);band*=0.65+0.35*stepEdge;
float nearFade=smoothstep(2.1,0.30,r);float coreHole=smoothstep(0.015,0.16,r);
vec3 gDark=vec3(0.012,0.085,0.028);vec3 gMid=vec3(0.06,0.60,0.16);vec3 gHot=vec3(0.50,1.0,0.45);
vec3 col=mix(gDark,gMid,band);col=mix(col,gHot,pow(band,3.0)*0.9);col*=nearFade*coreHole;
col+=vec3(0.80,1.0,0.99)*exp(-r*8.5)*1.5;col+=vec3(0.28,0.90,0.48)*exp(-r*2.6)*0.42;
float lum=dot(col,vec3(0.299,0.587,0.114));vec3 red=vec3(min(1.0,lum*1.7+0.03),lum*0.05,lum*0.03);
col=mix(col,red,u_err);col=mix(col,vec3(0.15,0.0,0.0),u_err*0.32);
gl_FragColor=vec4(col,1.0);}`;

function createTunnel(canvas) {
  if (!canvas) return null;
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false }) || canvas.getContext('experimental-webgl');
  if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
  const vs = sh(gl.VERTEX_SHADER, TUNNEL_VS), fs = sh(gl.FRAGMENT_SHADER, TUNNEL_FS);
  if (!vs || !fs) return null;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'a_pos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const uT = gl.getUniformLocation(prog, 'u_time'), uR = gl.getUniformLocation(prog, 'u_res');
  const uE = gl.getUniformLocation(prog, 'u_err'), uS = gl.getUniformLocation(prog, 'u_speed');
  let run = false, raf = null, t0 = performance.now(), err = 0, spd = 1;
  const frame = now => {
    if (!run) return;
    raf = requestAnimationFrame(frame);
    const w = canvas.width, h = canvas.height;
    gl.viewport(0, 0, w, h);
    gl.uniform1f(uT, (now - t0) / 1000); gl.uniform2f(uR, w, h); gl.uniform1f(uE, err); gl.uniform1f(uS, spd);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };
  return {
    resize() { const w = innerWidth, h = innerHeight; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } },
    start() { if (run) return; run = true; t0 = performance.now(); this.resize(); raf = requestAnimationFrame(frame); },
    stop() { run = false; if (raf) cancelAnimationFrame(raf); raf = null; },
    setErr(v) { err = v ? 1 : 0; },
    boost() { spd = 3.5; }
  };
}

// ==================== ЗВУКОВАЯ СИСТЕМА ====================
const Sound = {
  ctx: null, buffers: {}, fallbackAudio: new Map(),
  async init() {
    const eng = window.SoundsEngine;
    if (eng) {
      try { if (eng.init) await eng.init(); } catch (e) {}
      if (eng.ctx && eng.ctx.state === 'suspended') { try { await eng.ctx.resume(); } catch (e) {} }
      if (eng.ctx) this.ctx = eng.ctx;
    }
    if (!this.ctx) { const Ctx = window.AudioContext || window.webkitAudioContext; if (Ctx) this.ctx = new Ctx(); }
    if (this.ctx && this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) {} }
  },
  async load(id) {
    if (this.buffers[id]) return true;
    const eng = window.SoundsEngine;
    if (eng?.loadedBuffers?.[id]) { this.buffers[id] = eng.loadedBuffers[id]; return true; }
    const url = this.getUrl(id);
    if (!url || !this.ctx) return false;
    try {
      const r = await fetch(url); if (!r.ok) return false;
      const ab = await r.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(ab);
      this.buffers[id] = buf;
      if (eng) { eng.loadedBuffers = eng.loadedBuffers || {}; eng.loadedBuffers[id] = buf; eng.normGain = eng.normGain || {}; eng.normGain[id] = 1; }
      return true;
    } catch (e) { return false; }
  },
  async loadAll(ids) {
    for (const id of ids) await this.load(id);
  },
  getUrl(id) {
    const m = window.__LOAD_JSON__;
    if (m?.sounds?.[id]?.url) return m.sounds[id].url;
    // fallback таблица
    const F = {
      mansion_show:'./Звуки/Игра/Показ особняка.mp3',
      start_theme:'./Звуки/Игра/Начало.opus',
      danger:'./Звуки/Игра/Опасность.mp3',
      suck_loop:'./Звуки/Игра/Всасывание.mp3',
      gramophone:'./Звуки/Игра/Грамафон.opus',
      lose_theme:'./Звуки/Игра/Проигрыш.mp3',
      win_theme:'./Звуки/Игра/Победа.opus',
      lose_results:'./Звуки/Игра/Проигрыш результаты.opus',
      win_results:'./Звуки/Игра/Победа результаты.opus',
      chase:'./Звуки/Воланд/Погоня.opus',
      boo_suck:'./Звуки/БУ/БУ всасывание.wav',
      boo_vanish:'./Звуки/БУ/БУ исчез.wav',
      heart_1:'./Звуки/Игра эффекты/Сердце1.wav',
      heart_2:'./Звуки/Игра эффекты/Сердце2.wav',
      heart_jump:'./Звуки/Игра эффекты/Сердце подпрыгивает.wav',
      heal:'./Звуки/Игра эффекты/Восстановление здоровья.wav',
      damage:'./Звуки/Игра эффекты/Урон.wav',
      coin:'./Звуки/Игра эффекты/Монета.wav',
      flash_on:'./Звуки/Игра эффекты/Фонарик вкл.wav',
      flash_off:'./Звуки/Игра эффекты/Фонарик выкл.wav',
      noise:'./Звуки/Игра эффекты/Шум.mp3',
      wind_hall_1:'./Звуки/Игра эффекты/Ветер холл1.wav',
      wind_hall_2:'./Звуки/Игра эффекты/Ветер холл2.wav',
      wind_hall_3:'./Звуки/Игра эффекты/Ветер холл3.wav',
      wind_hall_4:'./Звуки/Игра эффекты/Ветер холл4.wav',
      wind_1:'./Звуки/Игра эффекты/Ветер1.wav',
      wind_2:'./Звуки/Игра эффекты/Ветер2.wav',
      wind_3:'./Звуки/Игра эффекты/Ветер3.wav',
      wind_4:'./Звуки/Игра эффекты/Ветер4.wav'
    };
    for (let i = 1; i <= 7; i++) F['boo_' + i] = './Звуки/БУ/БУ' + i + '.wav';
    for (let i = 1; i <= 9; i++) F['storm_' + i] = './Звуки/Игра эффекты/Гроза' + i + '.mp3';
    for (let i = 1; i <= 4; i++) F['door_locked_' + i] = './Звуки/Игра эффекты/Дверь заперта' + i + '.wav';
    for (let i = 1; i <= 11; i++) F['scary_' + i] = './Звуки/Страшные звуки/' + i + '.mp3';
    for (let i = 1; i <= 5; i++) F['radio_' + i] = './Звуки/Радио/Радио' + i + '.opus';
    return F[id] || null;
  },
  play(id, opts = {}) {
    const buf = this.buffers[id];
    if (buf && this.ctx) {
      try {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        const src = this.ctx.createBufferSource(); src.buffer = buf;
        const g = this.ctx.createGain(); g.gain.value = clamp(opts.volume ?? 1, 0, 2);
        src.connect(g);
        let out = g;
        if (opts.pan && this.ctx.createStereoPanner) {
          const p = this.ctx.createStereoPanner(); p.pan.value = clamp(opts.pan, -1, 1);
          g.connect(p); out = p;
        }
        out.connect(this.ctx.destination);
        src.loop = !!opts.loop;
        src.start();
        return { src, g, id, stop() { try { src.stop(); } catch (e) {} } };
      } catch (e) {}
    }
    // fallback HTMLAudio
    const url = this.getUrl(id);
    if (url) {
      try {
        const a = new Audio(url);
        a.volume = clamp(opts.volume ?? 1, 0, 1);
        if (opts.loop) a.loop = true;
        a.play().catch(() => {});
        return { audio: a, id };
      } catch (e) {}
    }
    return null;
  },
  stop(h) {
    if (!h) return;
    try { if (h.src) h.src.stop(); if (h.audio) { h.audio.pause(); h.audio.src = ''; } } catch (e) {}
  },
  fadeOut(h, ms = 500) {
    if (!h) return;
    if (h.g && this.ctx) {
      const t = this.ctx.currentTime;
      try { h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0.0001, t + ms / 1000); } catch (e) {}
      setTimeout(() => this.stop(h), ms + 80);
    } else if (h.audio) {
      const start = h.audio.volume;
      const step = () => { h.audio.volume = Math.max(0, h.audio.volume - start / (ms / 50)); if (h.audio.volume <= 0) this.stop(h); else setTimeout(step, 50); };
      step();
    } else this.stop(h);
  }
};

// ==================== ФИЗИКА ЗВУКА ====================
class Atmosphere {
  constructor() { this.loops = new Map(); }
  roomAt(x, z, floor) {
    const fl = MAP.floors[floor]; if (!fl) return null;
    return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
  }
  occlusion(from, to) {
    const dd = d2(from.x, from.z, to.x, to.z);
    let att = 1 / (1 + dd * 0.085), oc = 0;
    if (from.floor !== to.floor) return { att: att * C.FLOOR_ATT, oc: 1 };
    const rF = this.roomAt(from.x, from.z, from.floor), rT = this.roomAt(to.x, to.z, to.floor);
    if (rF && rT && rF.id !== rT.id) {
      const doorF = (rF.doors || []).find(x => x.to === rT.id);
      const doorT = (rT.doors || []).find(x => x.to === rF.id);
      const st = (doorF && Game1.doors.get(rF.id + '|' + rT.id)) || (doorT && Game1.doors.get(rT.id + '|' + rF.id));
      if (st && !st.closed) { att *= C.DOOR_ATT; oc = 0.5; } else { att *= C.WALL_ATT; oc = 1; }
    }
    return { att: clamp(att, 0.02, 1.2), oc };
  }
  playAt(id, pos, opts = {}) {
    const lis = { x: Game1.player.x, z: Game1.player.z, floor: Game1.player.floor };
    const { att, oc } = this.occlusion(pos, lis);
    const vol = clamp((opts.volume ?? 1) * att, 0.001, 1.4);
    const pan = clamp((pos.x - lis.x) / 14, -1, 1);
    const src = Sound.play(id, { volume: vol, pan, loop: !!opts.loop });
    const dd = d2(pos.x, pos.z, lis.x, lis.z);
    if (dd > C.ECHO_MIN && !opts.noEcho && !opts.loop) {
      setTimeout(() => { Sound.play(id, { volume: vol * C.ECHO_GAIN * 0.7, pan: -pan * 0.6 }); }, C.ECHO_MS + dd * 4);
    }
    return src;
  }
  loop(id, pos, baseVol = 1) {
    const key = id + '@' + (pos.x | 0) + ',' + (pos.z | 0) + ',' + pos.floor;
    if (this.loops.has(key)) return;
    const h = Sound.play(id, { loop: true, volume: 0.0001 });
    if (h) this.loops.set(key, { h, pos, baseVol });
  }
  stopLoop(key) { const r = this.loops.get(key); if (r) { Sound.stop(r.h); this.loops.delete(key); } }
  stopAllLoops() { for (const [, r] of this.loops) Sound.stop(r.h); this.loops.clear(); }
  tick() {
    const lis = { x: Game1.player.x, z: Game1.player.z, floor: Game1.player.floor };
    for (const [, rec] of this.loops) {
      const { att } = this.occlusion(rec.pos, lis);
      const target = clamp(rec.baseVol * att, 0.0001, 1);
      if (rec.h && rec.h.g && Sound.ctx) {
        try { rec.h.g.gain.setTargetAtTime(target, Sound.ctx.currentTime, 0.4); } catch (e) {}
      } else if (rec.h && rec.h.audio) {
        try { rec.h.audio.volume = target; } catch (e) {}
      }
    }
  }
}

// ==================== ЗДОРОВЬЕ / ПУЛЬС / СКОРОСТЬ ====================
class HealthSystem {
  constructor() {
    this.hp = C.HP_MAX; this.cap = C.HP_MAX;
    this.pulse = C.PULSE_NORMAL; this.targetPulse = C.PULSE_NORMAL;
    this.fear = 0; this.fearTimer = 0;
    this.invuln = 0; this.speedMul = 1;
    this.stamina = 100; this.running = false;
    this.beatPhase = 0; this.beatPulse = 0;
    this._lastDamageFrom = null;
  }
  update(dt) {
    if (this.invuln > 0) this.invuln -= dt;
    if (this.fearTimer > 0) {
      this.fearTimer -= dt;
      this.speedMul = Math.max(C.SPEED_MIN, this.speedMul - C.SPEED_DECAY * dt);
      if (this.fearTimer <= 0) { this.fear = 0; this.cap = C.HP_MAX; this.targetPulse = C.PULSE_NORMAL; }
    } else {
      if (this.speedMul < 1) this.speedMul = Math.min(1, this.speedMul + C.SPEED_RECOVER * dt);
      if (this.pulse <= C.REGEN_PULSE_MAX && this.hp < this.cap) {
        const before = this.hp;
        this.hp = Math.min(this.cap, this.hp + C.REGEN_RATE * dt);
        if (Math.floor(this.hp) > Math.floor(before) && Math.random() < 0.3) Sound.play('heal', { volume: 0.2 });
      }
    }
    this.pulse = lerp(this.pulse, this.targetPulse, dt * 2);
    const bps = this.pulse / 60;
    this.beatPhase += dt * bps;
    if (this.beatPhase >= 1) {
      this.beatPhase -= 1;
      this.beatPulse = 1;
      const vol = clamp((this.pulse - 65) / 85, 0, 1) * 0.85 + 0.05;
      if (vol > 0.08) Sound.play(Math.random() < 0.5 ? 'heart_1' : 'heart_2', { volume: vol });
    }
    if (this.beatPulse > 0) this.beatPulse = Math.max(0, this.beatPulse - dt / 0.18);
    if (this.running && this.hp > 0) {
      this.stamina = Math.max(0, this.stamina - C.STAMINA_DRAIN * dt);
      if (this.stamina <= 0) this.running = false;
    } else {
      this.stamina = Math.min(100, this.stamina + C.STAMINA_RECOVER * dt);
    }
  }
  takeDamage(amount, from = null) {
    if (this.invuln > 0 || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = C.INVULN;
    this._lastDamageFrom = from;
    return true;
  }
  applyFear(level) {
    this.fear = level; this.fearTimer = C.FEAR_DURATION;
    this.targetPulse = level === 2 ? C.PULSE_HEAVY : C.PULSE_LIGHT;
    this.cap = level === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP;
    this.hp = Math.min(this.hp, this.cap);
    this.speedMul = C.SPEED_FEAR;
    Sound.play('heart_jump', { volume: 0.8 });
  }
  getSpeed() { return this.speedMul * (this.running && this.stamina > 0 ? C.SPEED_RUN : 1); }
}

// ==================== ТЕКСТУРЫ / МАТЕРИАЛЫ ====================
function makeTex(scene, key, size, draw) {
  const t = new B.DynamicTexture(key, { width: size, height: size }, scene, true);
  draw(t.getContext(), size); t.update();
  t.uScale = 4; t.vScale = 4; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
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
    if (opts.tex) mm.diffuseTexture = opts.tex;
    return mm;
  };
  const wallTex = makeTex(scene, 'wallTex', 256, (c, s) => {
    c.fillStyle = '#4a3a2e'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(120,90,70,.35)'; c.lineWidth = 2;
    for (let i = 0; i < s; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, s); c.stroke(); }
  });
  const floorTex = makeTex(scene, 'floorTex', 256, (c, s) => {
    c.fillStyle = '#5a4632'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(30,20,12,.5)'; c.lineWidth = 2;
    for (let i = 0; i < s; i += 42) { c.beginPath(); c.moveTo(0, i); c.lineTo(s, i); c.stroke(); }
  });
  const carpetTex = makeTex(scene, 'carpetTex', 256, (c, s) => {
    c.fillStyle = '#6b1f2a'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(180,140,90,.4)'; c.lineWidth = 4;
    c.strokeRect(12, 12, s - 24, s - 24);
  });
  const stoneTex = makeTex(scene, 'stoneTex', 256, (c, s) => {
    c.fillStyle = '#2e2e33'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(10,10,14,.6)'; c.lineWidth = 2;
    for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 48) c.strokeRect(x, y, 48, 32);
  });
  const woodTex = makeTex(scene, 'woodTex', 256, (c, s) => {
    c.fillStyle = '#4a2f1d'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(30,18,10,.4)'; c.lineWidth = 1;
    for (let i = 0; i < s; i += 6) { c.beginPath(); c.moveTo(0, i); c.lineTo(s, i); c.stroke(); }
  });
  const woodDTex = makeTex(scene, 'woodDTex', 256, (c, s) => {
    c.fillStyle = '#2e1c10'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(15,9,5,.5)'; c.lineWidth = 1;
    for (let i = 0; i < s; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, s); c.stroke(); }
  });
  m.wall = std('wall', '#4a3a2e', { tex: wallTex });
  m.wall2 = std('wall2', '#5a4636', { tex: woodTex });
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
  m.volEye = std('volEye', '#000000', { emis: '#ff1010' });
  m.glass = std('glass', '#9fc4d8', { alpha: 0.32, spec: 0.8 });
  m.sky = std('sky', '#0a0c18', { emis: '#10142a' });
  m.tv = std('tv', '#111111', { emis: '#222244' });
  m.rug = std('rug', '#5a2030', { tex: carpetTex });
  m.book = std('book', '#7a5a3a');
  m.plant = std('plant', '#2a5a2a');
  m.frame = std('frame', '#3a2a1a');
  m.paint = std('paint', '#5a4a6a', { emis: '#1a1420' });
  m.mirror = std('mirror', '#cfe0e8', { spec: 0.9, emis: '#222233' });
  return m;
}

// ==================== МЕБЕЛЬ ====================
function furnitureFactories(Bb, scene, m, interactables, lights) {
  const box = (nm, w, h, d, mat, x, y, z, p, ry) => {
    const b = Bb.MeshBuilder.CreateBox(nm, { width: w, height: h, depth: d }, scene);
    b.material = mat; b.position.set(x, y, z); if (p) b.parent = p; if (ry) b.rotation.y = ry;
    return b;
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
    bed(r, p, x, z, ry) { const g = grp('bed', p, x, z, ry); box('bf', 2.1, 0.35, 1.3, m.woodD, 0, 0.18, 0, g); box('bm', 2.0, 0.22, 1.2, m.sheet, 0, 0.45, 0, g); box('bb', 1.4, 0.1, 1.24, m.cloth, -0.25, 0.58, 0, g); box('bp', 0.45, 0.14, 0.9, m.sheet, 0.75, 0.62, 0, g); box('bh', 0.12, 0.9, 1.3, m.wood, 1.05, 0.5, 0, g); },
    bed2(r, p, x, z, ry) { const g = grp('bed2', p, x, z, ry); box('bf', 2.4, 0.35, 1.7, m.woodD, 0, 0.18, 0, g); box('bm', 2.3, 0.22, 1.6, m.sheet, 0, 0.45, 0, g); box('bb', 1.6, 0.1, 1.64, m.cloth, -0.3, 0.58, 0, g); box('bp1', 0.45, 0.14, 0.7, m.sheet, 0.85, 0.62, -0.4, g); box('bp2', 0.45, 0.14, 0.7, m.sheet, 0.85, 0.62, 0.4, g); box('bh', 0.14, 1.1, 1.7, m.wood, 1.2, 0.6, 0, g); box('hcap', 0.2, 0.1, 1.8, m.gold, 1.2, 1.18, 0, g); },
    wardrobe(r, p, x, z, ry) { const g = grp('ward', p, x, z, ry); box('wb', 1.1, 2.2, 0.6, m.wood, 0, 1.1, 0, g); box('wdl', 0.52, 2.0, 0.06, m.woodD, -0.27, 1.1, 0.33, g); box('wdr', 0.52, 2.0, 0.06, m.woodD, 0.27, 1.1, 0.33, g); box('wc', 1.3, 0.1, 0.8, m.gold, 0, 2.35, 0, g); },
    chest(r, p, x, z, ry) { const g = grp('chest', p, x, z, ry); box('cb', 0.9, 0.45, 0.55, m.woodD, 0, 0.24, 0, g); box('cl', 0.94, 0.16, 0.58, m.wood, 0, 0.55, 0, g); box('cb1', 0.95, 0.06, 0.56, m.metal, 0, 0.3, 0, g); box('clk', 0.12, 0.14, 0.06, m.gold, 0, 0.42, 0.29, g); interactables.push({ kind: 'chest', node: g, x, z, room: r.id, coins: rndi(1, 4), looted: false }); },
    table(r, p, x, z, ry) { const g = grp('table', p, x, z, ry); box('tt', 1.2, 0.08, 0.8, m.wood, 0, 0.76, 0, g); for (const [lx, lz] of [[-0.5, -0.3], [-0.5, 0.3], [0.5, -0.3], [0.5, 0.3]]) box('tl', 0.09, 0.74, 0.09, m.woodD, lx, 0.37, lz, g); },
    chair(r, p, x, z, ry) { const g = grp('chair', p, x, z, ry); box('cs', 0.45, 0.06, 0.45, m.wood, 0, 0.45, 0, g); box('cu', 0.42, 0.08, 0.42, m.cloth, 0, 0.5, 0, g); box('cbk', 0.45, 0.6, 0.06, m.wood, 0, 0.78, -0.2, g); },
    lamp(r, p, x, z, ry) { const g = grp('lamp', p, x, z, ry); cyl('lb', 0.3, 0.34, 0.06, m.metal, 0, 0.03, 0, g, 10); cyl('lp', 0.06, 0.06, 1.5, m.metal, 0, 0.78, 0, g, 8); cyl('ls', 0.3, 0.6, 0.4, m.lamp, 0, 1.65, 0, g, 14); const li = new Bb.PointLight('lampL' + Math.random(), new Bb.Vector3(x, 1.55, z), scene); li.diffuse = new Bb.Color3(1, 0.78, 0.5); li.intensity = 0.9; li.range = 8; lights.push(li); },
    gramophone(r, p, x, z, ry) { const g = grp('gram', p, x, z, ry); box('gb', 0.7, 0.35, 0.55, m.woodD, 0, 0.18, 0, g); const horn = cyl('gh', 0.7, 0.12, 0.7, m.gold, 0.1, 0.7, 0, g, 14); horn.rotation.z = -0.5; cyl('gd', 0.4, 0.4, 0.03, m.dark, -0.1, 0.38, 0, g, 16); interactables.push({ kind: 'gramophone', node: g, x, z, room: r.id, playing: false, src: null }); },
    radio(r, p, x, z, ry) { const g = grp('radio', p, x, z, ry); box('rb', 0.6, 0.4, 0.3, m.wood, 0, 0.2, 0, g); box('rf', 0.5, 0.28, 0.02, m.dark, 0, 0.22, 0.16, g); interactables.push({ kind: 'radio', node: g, x, z, room: r.id, playing: false, src: null }); },
    counter(r, p, x, z, ry) { const g = grp('counter', p, x, z, ry); box('cb1', 2.2, 1.0, 0.6, m.woodD, 0, 0.5, 0, g); box('ct', 2.4, 0.08, 0.8, m.wood, 0, 1.04, 0, g); },
    sink(r, p, x, z, ry) { const g = grp('sink', p, x, z, ry); box('sc', 0.7, 0.8, 0.5, m.wood, 0, 0.4, 0, g); box('sb', 0.7, 0.2, 0.5, m.glass, 0, 0.85, 0, g); },
    toilet(r, p, x, z, ry) { const g = grp('toilet', p, x, z, ry); box('tb', 0.45, 0.4, 0.6, m.sheet, 0, 0.2, 0.1, g); box('tt', 0.45, 0.5, 0.25, m.sheet, 0, 0.45, -0.3, g); },
    bookshelf(r, p, x, z, ry) { const g = grp('shelf', p, x, z, ry); box('sbk', 1.4, 2.0, 0.4, m.woodD, 0, 1.0, 0, g); for (let y = 0.4; y < 1.9; y += 0.5) { box('sh', 1.3, 0.04, 0.38, m.wood, 0, y, 0, g); for (let bx = -0.55; bx < 0.55; bx += 0.12) { const h = rnd(0.25, 0.4); box('bk', 0.1, h, 0.3, Math.random() < 0.5 ? m.book : m.cloth, bx, y + h / 2 + 0.02, 0, g); } } },
    painting(r, p, x, z, ry) { const g = grp('paint', p, x, z, ry); box('pf', 0.9, 0.7, 0.06, m.frame, 0, 1.7, 0, g); box('pc', 0.78, 0.58, 0.02, m.paint, 0, 1.7, 0.04, g); },
    mirror(r, p, x, z, ry) { const g = grp('mirror', p, x, z, ry); box('mf', 0.8, 1.2, 0.06, m.frame, 0, 1.5, 0, g); box('mg', 0.68, 1.08, 0.02, m.mirror, 0, 1.5, 0.04, g); },
    rug(r, p, x, z, ry) { const g = grp('rug', p, x, z, ry); box('rg', 2.0, 0.03, 1.4, m.rug, 0, 0.02, 0, g); },
    plant(r, p, x, z, ry) { const g = grp('plant', p, x, z, ry); cyl('pot', 0.3, 0.4, 0.4, m.woodD, 0, 0.2, 0, g, 10); sph('leaf', 0.5, m.plant, 0, 0.7, 0, g); },
    tv(r, p, x, z, ry) { const g = grp('tv', p, x, z, ry); box('tvb', 1.4, 1.1, 0.25, m.woodD, 0, 0.7, 0, g); box('tvs', 1.2, 0.85, 0.03, m.tv, 0, 0.75, 0.14, g); interactables.push({ kind: 'tv', node: g, x, z, room: r.id }); }
  };
}

// ==================== МИР ====================
function buildWorld(Bb, scene, mats, quality) {
  const root = new Bb.TransformNode('world', scene);
  const interactables = [], lights = [], doors = new Map(), windows = [];
  const F = furnitureFactories(Bb, scene, mats, interactables, lights);
  const box = (nm, w, h, d, mat, x, y, z, p, ry) => {
    const b = Bb.MeshBuilder.CreateBox(nm, { width: w, height: h, depth: d }, scene);
    b.material = mat; b.position.set(x, y, z); if (p) b.parent = p; if (ry) b.rotation.y = ry;
    return b;
  };
  const WALL_H = 3.2;
  for (const fk of Object.keys(MAP.floors)) {
    const floor = MAP.floors[fk], yBase = (parseInt(fk) - 1) * C.FLOOR_H;
    for (const r of floor.rooms) {
      const g = new Bb.TransformNode('room' + r.id, scene); g.parent = root; g.position.y = yBase;
      const fm = r.type === 'lux' ? mats.floorC : (['toilet', 'balcony', 'attic', 'stairs'].includes(r.type)) ? mats.floorS : mats.floorW;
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
        windows.push({ x: wx, z: wz, floor: parseInt(fk), side: wn, mesh: sky });
      }
      const spots = [];
      if (['room', 'lux'].includes(r.type)) spots.push({ x: r.x + r.w - 1.4, z: r.z + 1.2, ry: 0 }, { x: r.x + r.w - 1.4, z: r.z + r.d - 1.2, ry: Math.PI }, { x: r.x + 1.2, z: r.z + 1.0, ry: Math.PI / 2 }, { x: r.x + 1.2, z: r.z + r.d - 1.0, ry: -Math.PI / 2 }, { x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 });
      else if (r.type === 'hall') for (let i = 0; i < 6; i++) spots.push({ x: r.x + 1 + (i % 3) * 3.4, z: r.z + 2 + Math.floor(i / 3) * 4, ry: 0 });
      else if (r.type === 'toilet') spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 });
      else if (r.type === 'attic') spots.push({ x: r.x + 1, z: r.z + 1, ry: 0 });
      else if (r.type === 'balcony') spots.push({ x: r.x + 2, z: r.z + 2, ry: 0 });
      else if (r.type === 'stairs') spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 });
      (r.furn || []).forEach((f, i) => {
        const sp = spots[i % spots.length]; if (!sp || !F[f]) return;
        F[f](r, g, sp.x, sp.z, sp.ry);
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
        doors.set(key, { closed: true, locked: Math.random() < 0.22, mesh: panel, node: dg, angle: 0, target: 0, room: r.id, to: d.to, horiz, x: dx, z: dz, floor: parseInt(fk), openDir: 1 });
      }
    }
  }
  return { root, interactables, lights, doors, windows };
}

// ==================== МОНЕТЫ И КЛЮЧИ ====================
class Coin {
  constructor(Bb, scene, x, z, floor, mat) {
    this.floor = floor; this.collected = false; this.sleep = false; this.sleepT = 0;
    this.x = x; this.y = 0.7; this.z = z;
    this.vx = rnd(-1.6, 1.6); this.vy = rnd(2.4, 4.4); this.vz = rnd(-1.6, 1.6);
    this.mesh = Bb.MeshBuilder.CreateCylinder('coin', { diameter: 0.22, height: 0.04, tessellation: 14 }, scene);
    this.mesh.material = mat;
  }
  update(dt, game) {
    if (this.sleep || this.collected) return;
    this.vy -= 9.8 * dt;
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    if (game.canWalk(nx, this.z, this.floor)) this.x = nx; else this.vx *= -0.5;
    if (game.canWalk(this.x, nz, this.floor)) this.z = nz; else this.vz *= -0.5;
    this.y += this.vy * dt;
    if (this.y <= 0.06) {
      this.y = 0.06; this.vy *= -0.45; this.vx *= 0.72; this.vz *= 0.72;
      if (Math.abs(this.vy) < 0.3) this.vy = 0;
      if (Math.hypot(this.vx, this.vy, this.vz) < C.SLEEP_V) {
        this.sleepT += dt;
        if (this.sleepT > C.SLEEP_T) { this.sleep = true; game.atm.playAt('coin', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.35, noEcho: true }); }
      } else this.sleepT = 0;
    }
    if (this.mesh) { this.mesh.position.set(this.x, this.y + 0.02 + (this.floor - 1) * C.FLOOR_H, this.z); this.mesh.rotation.y += dt * 3; }
  }
}
class KeyItem {
  constructor(Bb, scene, x, z, floor, mat, isExit = false) {
    this.floor = floor; this.collected = false; this.x = x; this.z = z; this.isExit = isExit;
    this.mesh = Bb.MeshBuilder.CreateBox('key', { width: 0.32, height: 0.05, depth: 0.12 }, scene);
    this.mesh.material = mat;
    this.mesh.position.set(x, (floor - 1) * C.FLOOR_H + 0.15, z);
    this.bob = rnd(0, 6);
  }
  update(dt) {
    if (this.collected || !this.mesh) return;
    this.bob += dt * 3;
    this.mesh.position.y = (this.floor - 1) * C.FLOOR_H + 0.15 + Math.sin(this.bob) * 0.05;
    this.mesh.rotation.y += dt * 2;
  }
}

// ==================== БУ ====================
class Boo {
  constructor(Bb, scene, mats, id, room, floor) {
    this.id = id; this.room = room; this.floor = floor;
    const r = MAP.floors[floor].rooms.find(x => x.id === room);
    this.x = r.x + r.w / 2; this.z = r.z + r.d / 2; this.y = 1.4;
    this.hp = rnd(...C.BOO_HP); this.maxHp = this.hp;
    this.state = 'idle'; this.chaseT = 0; this.voiceT = rnd(...C.BOO_VOICE);
    this.suckT = 0; this.stunT = 0; this.wobble = rnd(0, 6.28); this.spin = 0;
    this.escapeAt = rnd(...C.BOO_CHASE_ESC);
    this.frozenPos = null;
    const g = new Bb.TransformNode('boo' + id, scene);
    const head = Bb.MeshBuilder.CreateSphere('bh', { diameter: 0.7, segments: 12 }, scene); head.material = mats.boo; head.position.y = 0.3; head.parent = g;
    const body = Bb.MeshBuilder.CreateCylinder('bb', { diameterTop: 0.6, diameterBottom: 0.04, height: 0.95, tessellation: 12 }, scene); body.material = mats.boo; body.position.y = -0.28; body.parent = g;
    const e1 = Bb.MeshBuilder.CreateSphere('be1', { diameter: 0.13 }, scene); e1.material = mats.dark; e1.position.set(-0.16, 0.4, 0.28); e1.parent = g;
    const e2 = Bb.MeshBuilder.CreateSphere('be2', { diameter: 0.13 }, scene); e2.material = mats.dark; e2.position.set(0.16, 0.4, 0.28); e2.parent = g;
    const mouth = Bb.MeshBuilder.CreateSphere('bm', { diameter: 0.18 }, scene); mouth.material = mats.dark; mouth.position.set(0, 0.18, 0.3); mouth.parent = g;
    this.mesh = g;
  }
  update(dt, p, game) {
    if (this.state === 'captured') { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    this.wobble += dt * 3;
    const dd = d2(this.x, this.z, p.x, p.z);
    const same = p.floor === this.floor;
    const playerRoom = game.roomAt(p.x, p.z, p.floor);
    const inBooRoom = playerRoom && playerRoom.id === this.room;
    const yBase = (this.floor - 1) * C.FLOOR_H;
    if (this.mesh) {
      this.mesh.position.set(this.x, yBase + this.y + Math.sin(this.wobble) * 0.15, this.z);
      this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
    }
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.mesh) this.mesh.rotation.z = Math.sin(this.stunT * 20) * 0.2;
      if (this.stunT <= 0 && this.state === 'stunned') { this.state = 'chase'; if (this.mesh) this.mesh.rotation.z = 0; }
    }
    switch (this.state) {
      case 'idle':
        if (same && inBooRoom) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); }
        break;
      case 'frozen':
        if (same && inBooRoom) { this.state = 'chase'; this.chaseT = 0; this.escapeAt = rnd(...C.BOO_CHASE_ESC); game.startDanger(); }
        break;
      case 'chase':
        if (!same || !inBooRoom) { this.state = 'frozen'; this.frozenPos = { x: this.x, z: this.z }; game.stopDanger(); break; }
        this.chaseT += dt;
        { const baseA = Math.atan2(p.z - this.z, p.x - this.x);
          const a = baseA + rnd(-0.7, 0.7);
          const sp = C.BOO_SPEED * dt;
          const nx = this.x + Math.cos(a) * sp, nz = this.z + Math.sin(a) * sp;
          if (game.canWalkBoo(nx, nz, this.floor)) { this.x = nx; this.z = nz; }
          else { const a2 = baseA + (Math.random() < 0.5 ? 1.2 : -1.2);
            const tx = this.x + Math.cos(a2) * sp, tz = this.z + Math.sin(a2) * sp;
            if (game.canWalkBoo(tx, tz, this.floor)) { this.x = tx; this.z = tz; } }
        }
        this.voiceT -= dt;
        if (this.voiceT <= 0) { this.voiceT = rnd(...C.BOO_VOICE); game.atm.playAt('boo_' + rndi(1, 7), { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        if (this.chaseT > this.escapeAt) { this.escapeThroughWall(game); break; }
        if (dd < 2.8 && p.vacuumOn && (p.flashlightOn || this.stunT > 0)) this.stun();
        if (dd < 1.4 && p.health.invuln <= 0) {
          if (p.health.takeDamage(C.BOO_HIT, this)) { game.onDamage(); p.health.applyFear(1); }
        }
        break;
      case 'stunned':
        if (dd < 3.0 && p.vacuumOn) {
          this.state = 'suck'; this.suckT = 0;
          game.atm.playAt('boo_suck', { x: this.x, z: this.z, floor: this.floor }, { volume: 1 });
          game.startSuckMusic();
        }
        break;
      case 'suck': this.updateSuck(dt, p, game); break;
    }
  }
  escapeThroughWall(game) {
    const r = MAP.floors[this.floor].rooms.find(x => x.id === this.room);
    if (!r) { this.state = 'frozen'; game.stopDanger(); return; }
    let tx = this.x, tz = this.z;
    const cands = [];
    if (this.x - r.x < 2) cands.push({ x: r.x - 0.5, z: this.z });
    if (r.x + r.w - this.x < 2) cands.push({ x: r.x + r.w + 0.5, z: this.z });
    if (this.z - r.z < 2) cands.push({ x: this.x, z: r.z - 0.5 });
    if (r.z + r.d - this.z < 2) cands.push({ x: this.x, z: r.z + r.d + 0.5 });
    if (cands.length) {
      const c = pick(cands);
      if (game.canWalkBoo(c.x, c.z, this.floor)) { tx = c.x; tz = c.z; }
    }
    this.x = tx; this.z = tz;
    this.state = 'frozen';
    this.frozenPos = { x: tx, z: tz };
    game.stopDanger();
    game.atm.playAt('boo_vanish', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.8 });
  }
  updateSuck(dt, p, game) {
    const pull = game.suckPull;
    this.spin += dt * (4 + pull * 8);
    if (this.mesh) {
      this.mesh.rotation.y = this.spin;
      this.mesh.scaling.setScalar(Math.max(0.12, this.hp / this.maxHp));
    }
    if (pull > 0.12) {
      this.hp -= lerp(C.BOO_SUCK_DMG[0], C.BOO_SUCK_DMG[1], pull) * dt;
      this.x = lerp(this.x, p.x, dt * 1.4); this.z = lerp(this.z, p.z, dt * 1.4);
      if (this.hp <= 0) { this.state = 'captured'; game.booCaptured(this); return; }
      this.suckT += dt;
      if (this.suckT > rnd(...C.BOO_BREAK) * 1.5) { this.breakFree(game); return; }
    } else {
      const ang = Math.atan2(this.z - p.z, this.x - p.x);
      p.x += Math.cos(ang) * 0.9 * dt; p.z += Math.sin(ang) * 0.9 * dt;
      p.health.hp = Math.max(0, p.health.hp - C.BOO_PLAYER_DPS * dt);
      game.onDamageSoft();
      this.suckT += dt;
      const nearWall = !game.canWalkBoo(this.x + Math.cos(ang) * 0.6, this.z + Math.sin(ang) * 0.6, this.floor);
      if (this.suckT > rnd(...C.BOO_BREAK) || nearWall) this.breakFree(game);
    }
    if (!p.vacuumOn) this.breakFree(game);
  }
  breakFree(game) {
    game.suckPull = 0;
    game.stopSuckMusic();
    if (Math.random() < 0.5) {
      this.state = 'frozen';
      const ang = Math.atan2(this.z - game.player.z, this.x - game.player.x);
      const nx = this.x + Math.cos(ang) * 2, nz = this.z + Math.sin(ang) * 2;
      if (game.canWalkBoo(nx, nz, this.floor)) { this.x = nx; this.z = nz; }
      this.frozenPos = { x: this.x, z: this.z };
      game.atm.playAt('boo_vanish', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.7 });
      game.stopDanger();
    } else {
      this.state = 'chase'; this.chaseT = 0; this.suckT = 0;
      if (this.mesh) this.mesh.scaling.setScalar(1);
    }
  }
  stun() { if (this.state === 'chase') { this.state = 'stunned'; this.stunT = C.BOO_STUN; } }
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
  pickTarget() {
    const fls = Object.keys(MAP.floors).map(Number);
    this.floor = pick(fls);
    const r = pick(MAP.floors[this.floor].rooms);
    this.target = { x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.id };
    this.curRoom = r.id;
    this.x = this.target.x; this.z = this.target.z;
  }
  update(dt, p, game) {
    if (!this.spawned) { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    const dd = d2(this.x, this.z, p.x, p.z);
    const same = p.floor === this.floor;
    const yBase = (this.floor - 1) * C.FLOOR_H;
    if (this.mesh) this.mesh.position.set(this.x, yBase + 0.05, this.z);
    switch (this.state) {
      case 'patrol':
        if (!this.target || d2(this.x, this.z, this.target.x, this.target.z) < 1.2) this.pickTarget();
        { const a = Math.atan2(this.target.z - this.z, this.target.x - this.x);
          this.x += Math.cos(a) * 1.4 * dt; this.z += Math.sin(a) * 1.4 * dt; this.curRoom = this.target.room; }
        this.doorT -= dt;
        if (this.doorT <= 0) {
          this.doorT = 3;
          for (const [, d] of game.doors) {
            if (d.room === this.curRoom && d2(d.x, d.z, this.x, this.z) < 2.6) {
              if (d.closed && !d.locked) { d.closed = false; d.target = 1; game.atm.playAt('door_open_1', { x: d.x, z: d.z, floor: this.floor }, { volume: 0.8 }); }
            } else if (!d.closed && d2(d.x, d.z, this.x, this.z) < 4.5) {
              d.closed = true; d.target = 0; game.atm.playAt('door_close_' + rndi(1, 2), { x: d.x, z: d.z, floor: this.floor }, { volume: 0.7 });
            }
          }
        }
        if (same && Math.random() < C.VOLAND_BREAK_CH * dt) game.atm.playAt(pick(['break_1', 'fall', 'crash']), { x: this.x + rnd(-6, 6), z: this.z + rnd(-6, 6), floor: this.floor }, { volume: 0.8 });
        if (same && dd < C.VOLAND_SEE) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; this.chaseT = 0; game.startDanger(); game.atm.playAt('voland_hit_1', { x: this.x, z: this.z, floor: this.floor }, { volume: 0.9 }); }
        break;
      case 'chase':
        this.chaseT += dt; this.memT += dt;
        if (same && dd < 14) {
          this.lastSeen = { x: p.x, z: p.z }; this.memT = 0;
          const a = Math.atan2(p.z - this.z, p.x - this.x);
          this.x += Math.cos(a) * 2.7 * dt; this.z += Math.sin(a) * 2.7 * dt;
          if (dd < 1.6 && p.health.invuln <= 0) {
            if (p.health.takeDamage(C.VOLAND_HIT, this)) { game.onDamage(); p.health.applyFear(2); }
            this.x -= Math.cos(a) * 2; this.z -= Math.sin(a) * 2;
          }
        } else {
          if (this.lastSeen) { const a = Math.atan2(this.lastSeen.z - this.z, this.lastSeen.x - this.x); this.x += Math.cos(a) * 2.2 * dt; this.z += Math.sin(a) * 2.2 * dt; }
          if (this.memT > 10) {
            game.stopDanger();
            if (Math.random() < C.VOLAND_AMBUSH_CH) { this.state = 'ambush'; this.flankT = 0; }
            else if (Math.random() < C.VOLAND_FLANK_CH) { this.state = 'flank'; this.flankT = 0; }
            else { this.state = 'patrol'; this.target = null; }
          }
        }
        break;
      case 'flank':
        this.flankT += dt;
        { const a = Math.atan2(p.z - this.z, p.x - this.x) + Math.PI / 2;
          this.x += Math.cos(a) * 2.9 * dt; this.z += Math.sin(a) * 2.9 * dt;
          if (this.flankT > 6) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; game.startDanger(); } }
        break;
      case 'ambush':
        this.flankT += dt;
        { const a = Math.atan2(p.z - this.z, p.x - this.x) - Math.PI / 2;
          this.x += Math.cos(a) * 3.2 * dt; this.z += Math.sin(a) * 3.2 * dt;
          if (this.flankT > 5) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; game.startDanger(); } }
        break;
    }
    if (this.mesh) this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
  }
}

// ==================== GAMEBOY HORROR ====================
class GameBoyHorror {
  constructor() { this.canvas = null; this.ctx = null; }
  build(host) {
    const wrap = document.createElement('div'); wrap.id = 'wm-gb';
    wrap.style.cssText = 'position:absolute;right:8px;bottom:8px;width:108px;height:148px;pointer-events:none;filter:drop-shadow(0 4px 12px rgba(0,0,0,.85));z-index:55;';
    wrap.innerHTML = `<img src="${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}" style="width:100%;height:100%;object-fit:contain;pointer-events:none;" alt="" onerror="this.style.display='none'">
      <canvas id="wm-gb-screen" width="128" height="80" style="position:absolute;left:17px;top:14px;width:74px;height:46px;background:#9bbc0f;border:2px solid #0f380f;border-radius:3px;image-rendering:pixelated;"></canvas>`;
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
  suckPull: 0, dangerHandle: null, suckMusicHandle: null,
  noiseHandle: null, windHandles: new Map(),
  stats: { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false },
  timers: { lightning: rnd(...C.LIGHTNING), scary: rnd(...C.SCARY), voland: C.VOLAND_DELAY },
  volandSpawned: false, showcaseT: 0, deathT: 0, deathPhase: 0,
  lastRoom: '', roomNameState: 'hidden', roomNameT: 0,
  lastT: 0, _keys: {}, _jv: { x: 0, y: 0 }, _touchLook: { active: false, id: null, lastX: 0, lastY: 0 },
  flash: null, flashCone: null, amb: null, dirLight: null, shadowGen: null,
  vacParticles: null, vacEmitterNode: null,
  heartImg: null, hpEl: null, stamFill: null, roomEl: null, dmgEl: null,
  _showShots: null, _paused: false, _pauseEl: null, _tunnel: null,
  _lastYaw: 0, _turnBuffer: 0,
  _lightningFlash: 0, _lightningLight: null,
  _streamerEl: null, _streamerT: 0,
  _invulnFlash: 0,
  _stairCd: 0,
  _exitKeySpawned: false,

  // ==================== СТАРТ ====================
  async start(payload = {}) {
    L('start', 'запуск классического режима', ['Game1.start()']);
    this.container = $('game-container');
    if (!this.container) { L('no-container', 'game-container не найден', [], null, 'error'); return; }
    this.container.innerHTML = '';
    this.container.style.filter = '';
    this._tunnel = null;
    const loader = this.createLoader();
    try {
      try { window.SoundsEngine?.stopAll?.(); } catch (e) {}
      try { Settings.init(); if (Settings.apply) Settings.apply(); } catch (e) {}
      await Sound.init();
      this.updateLoader(5, 'Загрузка звуков...');
      // Загружаем реальный load.json чтобы знать URL
      try {
        const r = await fetch('./load.json?t=' + Date.now(), { cache: 'no-store' });
        if (r.ok) window.__LOAD_JSON__ = await r.json();
      } catch (e) {}
      await Sound.loadAll(SOUND_IDS);
      this.updateLoader(20, 'Загрузка движка...');
      B = await ensureBabylon();
      this.B = B;
      this.updateLoader(35, 'Создание сцены...');
      await this.initScene();
      this.updateLoader(55, 'Генерация особняка...');
      await sleep(60);
      this.mats = buildMaterials(this.scene);
      const w = buildWorld(B, this.scene, this.mats, Settings.current);
      this.interactables = w.interactables; this.doors = w.doors; this.windows = w.windows; this.lights = w.lights;
      this.applyGraphics();
      this.updateLoader(70, 'Расселение призраков...');
      await sleep(60);
      this.spawnBoos();
      this.voland = new Voland(B, this.scene, this.mats);
      const roomPool = ALL_ROOMS.filter(o => !['stairs', 'attic'].includes(o.r.type));
      for (let i = 0; i < 8; i++) { const o = pick(roomPool); this.coins.push(new Coin(B, this.scene, o.r.x + rnd(1, o.r.w - 1), o.r.z + rnd(1, o.r.d - 1), o.floor, this.mats.gold)); }
      for (let i = 0; i < 3; i++) { const o = pick(roomPool); this.keys.push(new KeyItem(B, this.scene, o.r.x + rnd(1, o.r.w - 1), o.r.z + rnd(1, o.r.d - 1), o.floor, this.mats.gold)); }
      // Ключ от выхода на 3 этаже
      this.keys.push(new KeyItem(B, this.scene, 2.5, 18, 3, this.mats.gold, true));
      this.updateLoader(85, 'Появление Воланда...');
      await sleep(60);
      this.player = { x: MAP.spawn.x, z: MAP.spawn.z, floor: 1, yaw: MAP.spawn.yaw, pitch: 0,
        flashlightOn: false, vacuumOn: false, health: new HealthSystem(), bob: 0, stepAcc: 0, alive: true };
      this.atm = new Atmosphere();
      this.gb = new GameBoyHorror();
      this.buildHUD();
      this.bindInput();
      this._showShots = this.buildShowcaseShots();
      this.updateLoader(100, 'Готово!');
      await sleep(400);
      if (this._tunnel) this._tunnel.stop();
      try { loader.remove(); } catch (e) {}
      // Показ особняка
      this.state = 'showcase'; this.showcaseT = 0;
      Sound.play('mansion_show', { volume: 0.9 });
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

  // ==================== ЗАГРУЗЧИК (туннель как в index) ====================
  createLoader() {
    const el = document.createElement('div'); el.id = 'wm-loader';
    el.style.cssText = 'position:absolute;inset:0;background:#000;z-index:2000;overflow:hidden;';
    el.innerHTML = `<canvas id="wm-ld-gl" style="position:absolute;inset:0;width:100%;height:100%;display:block;"></canvas>
      <div style="position:absolute;bottom:22px;right:22px;text-align:right;font-family:'WolandFont',monospace;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.95);max-width:min(62vw,360px);z-index:3;">
        <div id="wm-ld-status" style="font-size:13px;font-weight:bold;line-height:1.7;">Проверка...</div>
        <div id="wm-ld-bytes" style="font-size:11px;color:#aaa;"></div>
      </div>`;
    this.container.appendChild(el);
    const canvas = el.querySelector('#wm-ld-gl');
    this._tunnel = createTunnel(canvas);
    if (this._tunnel) this._tunnel.start();
    return el;
  },
  updateLoader(pct, status) {
    const s = $('wm-ld-status'), b = $('wm-ld-bytes');
    if (s && status) s.textContent = status;
    if (b) b.textContent = pct + '%';
  },

  showError(e) {
    if (!this.container) return;
    this.container.innerHTML = `<div style="position:absolute;inset:0;background:#0a0508;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:monospace;padding:20px;text-align:center;z-index:3000;">
      <div style="font-size:20px;color:#c81f2e;margin-bottom:12px;">Не удалось запустить игру</div>
      <div style="font-size:12px;color:#aaa;max-width:520px;word-break:break-word;">${(e && e.message) || e}</div>
      <button id="wm-retry" style="margin-top:18px;padding:10px 24px;background:#800;border:2px solid #f00;color:#fff;border-radius:8px;cursor:pointer;font-family:inherit;">Повторить</button>
    </div>`;
    $('wm-retry').onclick = () => this.start();
  },

  // ==================== СЦЕНА ====================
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
    this.amb = new BB.HemisphericLight('amb', new BB.Vector3(0, 1, 0), this.scene);
    this.amb.intensity = 0.5; this.amb.diffuse = new BB.Color3(0.5, 0.48, 0.62);
    this.amb.groundColor = new BB.Color3(0.12, 0.1, 0.16);
    this.dirLight = new BB.DirectionalLight('dir', new BB.Vector3(-0.4, -1, -0.3), this.scene);
    this.dirLight.intensity = 0.35; this.dirLight.diffuse = new BB.Color3(0.6, 0.6, 0.8);
    this.dirLight.position = new BB.Vector3(20, 30, 20);
    try { this.shadowGen = new BB.ShadowGenerator(1024, this.dirLight); this.shadowGen.useBlurExponentialShadowMap = true; this.shadowGen.blurKernel = 16; } catch (e) {}
    this.flash = new BB.SpotLight('flash', new BB.Vector3(0, 0, 0), new BB.Vector3(0, 0, 1), 0.95, 18, this.scene);
    this.flash.diffuse = new BB.Color3(1, 0.96, 0.84); this.flash.specular = new BB.Color3(1, 0.97, 0.88);
    this.flash.intensity = 0; this.flash.range = 24;
    // Конус фонарика
    this.flashCone = BB.MeshBuilder.CreateCylinder('cone', { diameterTop: 3.2, diameterBottom: 0.12, height: 9, tessellation: 16 }, this.scene);
    const coneM = new BB.StandardMaterial('coneM', this.scene);
    coneM.emissiveColor = new BB.Color3(1, 0.92, 0.7); coneM.alpha = 0.06; coneM.disableLighting = true; coneM.backFaceCulling = false;
    this.flashCone.material = coneM; this.flashCone.isPickable = false; this.flashCone.setEnabled(false);
    // Частицы пылесоса
    const pt = new BB.DynamicTexture('pt', { width: 32, height: 32 }, this.scene, false);
    const pc = pt.getContext();
    pc.fillStyle = 'rgba(255,255,255,0)'; pc.fillRect(0, 0, 32, 32);
    pc.beginPath(); pc.arc(16, 16, 12, 0, 7); pc.fillStyle = '#cce8ff'; pc.fill();
    pt.update();
    this.vacParticles = new BB.ParticleSystem('vac', 180, this.scene);
    this.vacParticles.particleTexture = pt;
    this.vacParticles.minSize = 0.06; this.vacParticles.maxSize = 0.16;
    this.vacParticles.color1 = new BB.Color4(0.85, 0.95, 1, 0.85);
    this.vacParticles.color2 = new BB.Color4(0.7, 0.85, 1, 0.7);
    this.vacParticles.colorDead = new BB.Color4(0.6, 0.8, 1, 0);
    this.vacParticles.minLifeTime = 0.3; this.vacParticles.maxLifeTime = 0.6;
    this.vacParticles.emitRate = 0;
    this.vacParticles.gravity = new BB.Vector3(0, 0, 0);
    this.vacParticles.direction1 = new BB.Vector3(-2, 0, -2);
    this.vacParticles.direction2 = new BB.Vector3(2, 0.5, 2);
    this.vacParticles.minEmitBox = new BB.Vector3(-0.4, -0.2, -0.4);
    this.vacParticles.maxEmitBox = new BB.Vector3(0.4, 0.4, 0.4);
    this.vacParticles.emitter = new BB.Vector3(0, 0, 0);
    this.vacParticles.start();
    // Свет молнии
    this._lightningLight = new BB.DirectionalLight('lightning', new BB.Vector3(0.5, -1, 0.5), this.scene);
    this._lightningLight.intensity = 0; this._lightningLight.diffuse = new BB.Color3(0.85, 0.9, 1);
    this.applyGraphics();
  },

  applyGraphics() {
    const s = Settings.current || {};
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
    const pool = ALL_ROOMS.filter(o => !['stairs', 'attic', 'balcony'].includes(o.r.type));
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, C.BOO_TOTAL);
    this.boos = shuffled.map((o, i) => new Boo(this.B, this.scene, this.mats, i, o.r.id, o.floor));
  },

  // ==================== HUD ====================
  buildHUD() {
    const st = document.createElement('style');
    st.textContent = `
      #wm-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;transition:opacity .5s;opacity:0;}
      #wm-hud.on{opacity:1;}
      #wm-room{position:absolute;top:8px;left:12px;font-size:20px;color:#fff;opacity:0;text-shadow:0 2px 8px #000;letter-spacing:1px;pointer-events:none;}
      #wm-health{position:absolute;top:44px;left:12px;display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;}
      #wm-heart-wrap{width:60px;height:60px;position:relative;}
      #wm-heart{width:100%;height:100%;object-fit:contain;transform-origin:center;transition:transform 0.05s;filter:drop-shadow(0 2px 6px rgba(0,0,0,.8));}
      #wm-hp-text{color:#fff;font-size:11px;text-shadow:0 1px 3px #000;}
      #wm-stamina{width:60px;height:4px;background:rgba(0,0,0,.5);border-radius:2px;overflow:hidden;}
      #wm-stamina-fill{height:100%;width:100%;background:linear-gradient(90deg,#3a8,#5BE584);}
      #wm-pause{position:absolute;top:10px;left:50%;transform:translateX(-50%);pointer-events:auto;width:44px;height:44px;border-radius:50%;background:rgba(40,10,15,.65);border:2px solid #a33;color:#fff;font-size:20px;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:60;}
      #wm-pause:active{background:rgba(120,30,30,.8);}
      #wm-cross{position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;background:#fff;border-radius:50%;box-shadow:0 0 3px #000;opacity:.5;}
      #wm-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s ease;}
      #wm-controls.on{opacity:1;pointer-events:none;}
      .wm-btn{position:absolute;pointer-events:auto;width:56px;height:56px;border-radius:50%;background:rgba(40,10,15,.6);border:2px solid #a33;color:#fff;font-size:24px;display:flex;align-items:center;justify-content:center;-webkit-user-select:none;user-select:none;cursor:pointer;}
      .wm-btn:active,.wm-btn.held{background:rgba(150,40,40,.85);border-color:#f55;}
      #wm-joy{position:absolute;left:16px;bottom:30px;width:120px;height:120px;border-radius:50%;background:rgba(30,20,25,.45);border:2px solid #644;pointer-events:auto;z-index:55;}
      #wm-joy-n{position:absolute;left:50%;top:50%;width:52px;height:52px;border-radius:50%;background:rgba(160,60,60,.75);transform:translate(-50%,-50%);pointer-events:none;}
      #wm-b-flash{right:10px;bottom:162px;}
      #wm-b-vac{right:74px;bottom:162px;}
      #wm-b-run{right:10px;bottom:226px;}
      #wm-b-use{right:74px;bottom:226px;}
      #wm-streamer{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:65;}
      #wm-streamer img{width:100vw;height:100vh;object-fit:cover;}
      #wm-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity 1.5s ease;z-index:70;}
      #wm-lose{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000;z-index:71;overflow:hidden;}
      #wm-lose img{width:100vw;height:auto;position:absolute;top:50%;transform:translateY(-50%);left:0;}
      #wm-win{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000;z-index:71;overflow:hidden;}
      #wm-win img{width:100vw;height:auto;position:absolute;top:50%;transform:translateY(-50%);left:0;}
      #wm-results{position:absolute;inset:0;background:rgba(5,4,7,.97);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:80;color:#fff;pointer-events:auto;padding:20px;}
      #wm-results h2{font-size:34px;letter-spacing:3px;margin-bottom:8px;}
      #wm-results .rs{font-size:15px;color:#ccc;}
      #wm-results button{margin-top:14px;padding:12px 34px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font-family:inherit;font-size:15px;cursor:pointer;}
      #wm-dmg{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px rgba(200,0,0,0);transition:box-shadow .3s;z-index:52;}
      #wm-vign{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 140px rgba(0,0,0,.7);z-index:51;}
      #wm-pause-menu{position:absolute;inset:0;background:rgba(5,4,7,.9);display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;z-index:90;color:#fff;pointer-events:auto;}
      #wm-pause-menu h2{font-size:28px;letter-spacing:3px;color:#ff7777;}
      #wm-pause-menu button{min-width:220px;padding:12px 24px;background:rgba(255,40,40,.14);border:1px solid #a03030;color:#fff;border-radius:10px;cursor:pointer;font-family:inherit;font-size:15px;}
      #wm-pause-menu button:hover{background:rgba(255,40,40,.3);}
    `;
    document.head.appendChild(st);
    const hud = document.createElement('div'); hud.id = 'wm-hud';
    hud.innerHTML = `
      <div id="wm-room"></div>
      <div id="wm-health">
        <div id="wm-heart-wrap"><img id="wm-heart" src="${window.GameAssets?.health || './Текстуры/Здоровье/Здоровье.png'}" alt=""></div>
        <div id="wm-hp-text">100</div>
        <div id="wm-stamina"><div id="wm-stamina-fill"></div></div>
      </div>
      <button id="wm-pause" type="button">⏸️</button>
      <div id="wm-cross"></div>
      <div id="wm-vign"></div><div id="wm-dmg"></div>
      <div id="wm-controls">
        <div id="wm-joy"><div id="wm-joy-n"></div></div>
        <div class="wm-btn" id="wm-b-flash" title="Фонарик">🔦</div>
        <div class="wm-btn" id="wm-b-vac" title="Пылесос">🌀</div>
        <div class="wm-btn" id="wm-b-run" title="Бег">🏃</div>
        <div class="wm-btn" id="wm-b-use" title="Действие">✋</div>
      </div>
      <div id="wm-streamer"><img src="${window.GameAssets?.voland_portrait || './Текстуры/Воланд/Воланд.png'}" alt="" onerror="this.style.display='none'"></div>
      <div id="wm-fade"></div>
      <div id="wm-lose"><img src="${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}" alt="" onerror="this.style.display='none'"></div>
      <div id="wm-win"><img src="${window.GameAssets?.win_screen || './Текстуры/Игра/Победа.png'}" alt="" onerror="this.style.display='none'"></div>
      <div id="wm-results"><h2 id="wm-res-title"></h2>
        <div class="rs" id="wm-res-doors"></div>
        <div class="rs" id="wm-res-coins"></div>
        <div class="rs" id="wm-res-boos"></div>
        <div class="rs" id="wm-res-time"></div>
        <div class="rs" id="wm-res-boss"></div>
        <button id="wm-res-btn">В меню</button>
      </div>
      <div id="wm-pause-menu"><h2>ПАУЗА</h2>
        <button id="wm-pause-resume">▶️ Продолжить</button>
        <button id="wm-pause-menu-btn">🏠 В меню</button>
      </div>`;
    this.container.appendChild(hud);
    this.hud = hud;
    this.heartImg = hud.querySelector('#wm-heart');
    this.hpEl = hud.querySelector('#wm-hp-text');
    this.stamFill = hud.querySelector('#wm-stamina-fill');
    this.roomEl = hud.querySelector('#wm-room');
    this.dmgEl = hud.querySelector('#wm-dmg');
    this._streamerEl = hud.querySelector('#wm-streamer');
    this._pauseEl = hud.querySelector('#wm-pause-menu');
    this.gb.build(hud);
    hud.querySelector('#wm-pause').addEventListener('click', () => this.togglePause());
    hud.querySelector('#wm-pause-resume').addEventListener('click', () => this.togglePause());
    hud.querySelector('#wm-pause-menu-btn').addEventListener('click', async () => {
      this.stop();
      try { const mo = await import('./menu.js'); mo?.Menu?.start('title'); } catch (e) {}
    });
    hud.querySelector('#wm-res-btn').addEventListener('click', async () => {
      this.stop();
      try { const mo = await import('./menu.js'); mo?.Menu?.start('title'); } catch (e) {}
    });
  },

  togglePause() {
    if (this.state !== 'play') return;
    this._paused = !this._paused;
    this._pauseEl.style.display = this._paused ? 'flex' : 'none';
    if (this._paused) {
      try { Sound.ctx?.suspend?.(); } catch (e) {}
    } else {
      try { Sound.ctx?.resume?.(); } catch (e) {}
    }
  },

  // ==================== ВВОД ====================
  bindInput() {
    const keys = {};
    const kd = e => {
      keys[e.code] = true;
      if (e.code === 'KeyF') this.toggleFlash();
      if (e.code === 'KeyV') this.toggleVac();
      if (e.code === 'KeyE' || e.code === 'Space') this.interact();
      if (e.code === 'Escape') this.togglePause();
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (this.player) { this.player.health.running = true; $('wm-b-run')?.classList.add('held'); } }
    };
    const ku = e => {
      keys[e.code] = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (this.player) { this.player.health.running = false; $('wm-b-run')?.classList.remove('held'); } }
    };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    this._keys = keys;
    const mm = e => {
      if (this.state !== 'play' || this._paused) return;
      if (document.pointerLockElement === this.canvas) {
        this.player.yaw -= e.movementX * 0.0022;
        this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022, -1.5, 1.5);
      }
    };
    document.addEventListener('mousemove', mm);
    const md = e => {
      if (this.state !== 'play' || this._paused) return;
      if (!document.pointerLockElement) { try { this.canvas.requestPointerLock(); } catch (x) {} }
      else if (e.button === 0) this.interact(); else if (e.button === 2) this.toggleVac();
    };
    this.canvas.addEventListener('mousedown', md);
    // Джойстик
    const joy = $('wm-joy'), knob = $('wm-joy-n');
    let jid = null;
    const jStart = e => { if (jid === null) jid = e.changedTouches[0].identifier; e.preventDefault(); };
    const jMove = e => {
      for (const t of e.changedTouches) if (t.identifier === jid) {
        const r = joy.getBoundingClientRect();
        this._jv.x = clamp((t.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1);
        this._jv.y = clamp((t.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1);
        knob.style.transform = `translate(calc(-50% + ${this._jv.x * 28}px), calc(-50% + ${this._jv.y * 28}px))`;
      }
      e.preventDefault();
    };
    const jEnd = e => {
      for (const t of e.changedTouches) if (t.identifier === jid) {
        jid = null; this._jv.x = 0; this._jv.y = 0;
        knob.style.transform = 'translate(-50%, -50%)';
      }
    };
    if (joy) {
      joy.addEventListener('touchstart', jStart, { passive: false });
      joy.addEventListener('touchmove', jMove, { passive: false });
      joy.addEventListener('touchend', jEnd); joy.addEventListener('touchcancel', jEnd);
      let mdown = false;
      joy.addEventListener('mousedown', e => { mdown = true; e.preventDefault(); });
      window.addEventListener('mousemove', e => {
        if (!mdown) return;
        const r = joy.getBoundingClientRect();
        this._jv.x = clamp((e.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1);
        this._jv.y = clamp((e.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1);
        knob.style.transform = `translate(calc(-50% + ${this._jv.x * 28}px), calc(-50% + ${this._jv.y * 28}px))`;
      });
      window.addEventListener('mouseup', () => { if (mdown) { mdown = false; this._jv.x = 0; this._jv.y = 0; knob.style.transform = 'translate(-50%, -50%)'; } });
    }
    const bindBtn = (id, onDown, onUp) => {
      const b = $(id); if (!b) return;
      b.addEventListener('touchstart', e => { e.preventDefault(); b.classList.add('held'); onDown && onDown(); }, { passive: false });
      b.addEventListener('touchend', e => { e.preventDefault(); b.classList.remove('held'); onUp && onUp(); }, { passive: false });
      b.addEventListener('mousedown', e => { e.preventDefault(); b.classList.add('held'); onDown && onDown(); });
      b.addEventListener('mouseup', e => { e.preventDefault(); b.classList.remove('held'); onUp && onUp(); });
    };
    bindBtn('wm-b-flash', () => this.toggleFlash());
    bindBtn('wm-b-vac', () => this.toggleVac());
    bindBtn('wm-b-run', () => { if (this.player) this.player.health.running = true; }, () => { if (this.player) this.player.health.running = false; });
    bindBtn('wm-b-use', () => this.interact());
    // Touch look
    const isUI = t => {
      let el = t.target;
      while (el && el !== this.container) {
        if (el.id === 'wm-joy' || el.classList?.contains('wm-btn') || el.id === 'wm-pause' || el.id === 'wm-gb') return true;
        el = el.parentElement;
      }
      return false;
    };
    let lid = null, lx = 0, ly = 0;
    this.canvas.addEventListener('touchstart', e => {
      if (this.state !== 'play' || this._paused) return;
      for (const t of e.changedTouches) {
        if (isUI(t)) continue;
        if (lid === null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; }
      }
    }, { passive: true });
    this.canvas.addEventListener('touchmove', e => {
      if (this.state !== 'play' || this._paused) return;
      for (const t of e.changedTouches) if (t.identifier === lid) {
        const dx = t.clientX - lx, dy = t.clientY - ly;
        lx = t.clientX; ly = t.clientY;
        this.player.yaw -= dx * 0.004;
        this.player.pitch = clamp(this.player.pitch - dy * 0.004, -1.5, 1.5);
      }
    }, { passive: true });
    const tend = e => { for (const t of e.changedTouches) if (t.identifier === lid) lid = null; };
    this.canvas.addEventListener('touchend', tend); this.canvas.addEventListener('touchcancel', tend);
  },

  // ==================== ДЕЙСТВИЯ ====================
  toggleFlash() {
    if (this.state !== 'play' || this._paused) return;
    this.player.flashlightOn = !this.player.flashlightOn;
    Sound.play(this.player.flashlightOn ? 'flashlight_on' : 'flashlight_off', { volume: 0.6 });
    this.flash.intensity = this.player.flashlightOn ? 2.5 : 0;
    this.flashCone.setEnabled(this.player.flashlightOn);
  },
  toggleVac() {
    if (this.state !== 'play' || this._paused) return;
    this.player.vacuumOn = !this.player.vacuumOn;
    Sound.play('flashlight_on', { volume: 0.5 });
    if (this.vacParticles) this.vacParticles.emitRate = this.player.vacuumOn ? 80 : 0;
  },
  interact() {
    if (this.state !== 'play' || this._paused) return;
    const p = this.player;
    let best = null, bd = 2.0;
    for (const [, d] of this.doors) {
      if (d.floor !== p.floor) continue;
      const dd = d2(d.x, d.z, p.x, p.z);
      if (dd < bd) { bd = dd; best = d; }
    }
    if (best) {
      if (best.locked && this.stats.keys > 0) {
        best.locked = false; this.stats.keys--;
        Sound.play('lock_open', { volume: 0.8 });
        this.atm.playAt('door_unlock_' + rndi(1, 3), { x: best.x, z: best.z, floor: best.floor }, { volume: 0.8 });
      }
      if (!best.locked) {
        best.closed = !best.closed; best.target = best.closed ? 0 : 1;
        Sound.play(best.closed ? 'door_close_' + rndi(1, 2) : 'door_open_1', { volume: 0.8 });
        if (!best.closed) this.stats.doors++;
      } else Sound.play('door_locked_' + rndi(1, 4), { volume: 0.7 });
    }
    for (const k of this.keys) {
      if (k.collected || k.floor !== p.floor) continue;
      if (d2(k.x, k.z, p.x, p.z) < 1.5) {
        k.collected = true; if (k.mesh) k.mesh.setEnabled(false);
        Sound.play(k.isExit ? 'key_exit_take_' + rndi(1, 2) : 'key_take_' + rndi(1, 2), { volume: 0.8 });
        if (k.isExit) { this._exitKeySpawned = true; this.stats.keys++; }
        else this.stats.keys++;
        try { this.gb.render(this.stats); } catch (e) {}
      }
    }
    for (const c of this.coins) {
      if (c.collected || c.floor !== p.floor) continue;
      if (d2(c.x, c.z, p.x, p.z) < 1.0) {
        c.collected = true; this.stats.coins++;
        if (c.mesh) c.mesh.setEnabled(false);
        Sound.play('coin', { volume: 0.8 });
        try { this.gb.render(this.stats); } catch (e) {}
      }
    }
  },

  // ==================== КОЛЛИЗИЯ ====================
  roomAt(x, z, floor) {
    const fl = MAP.floors[floor]; if (!fl) return null;
    return fl.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
  },
  canWalk(x, z, floor) {
    const margin = C.PLAYER_RADIUS;
    for (const r of MAP.floors[floor].rooms) {
      if (x >= r.x + margin && x <= r.x + r.w - margin && z >= r.z + margin && z <= r.z + r.d - margin) return true;
    }
    for (const r of MAP.floors[floor].rooms) {
      for (const d of (r.doors || [])) {
        const key = r.id + '|' + d.to;
        const dk = this.doors.get(key) || this.doors.get(d.to + '|' + r.id);
        if (!dk || dk.closed) continue;
        const horiz = d.side === 'n' || d.side === 's';
        const dx = horiz ? r.x + d.pos * r.w : (d.side === 'w' ? r.x : r.x + r.w);
        const dz = horiz ? (d.side === 'n' ? r.z : r.z + r.d) : r.z + d.pos * r.d;
        const hw = horiz ? 0.65 : 0.35, hd = horiz ? 0.35 : 0.65;
        if (Math.abs(x - dx) < hw && Math.abs(z - dz) < hd) return true;
      }
    }
    return false;
  },
  canWalkBoo(x, z, floor) {
    const room = this.roomAt(x, z, floor);
    return !!room;
  },

  // ==================== ПОКАЗ ОСОБНЯКА ====================
  buildShowcaseShots() {
    const F = C.FLOOR_H;
    return [
      { start: 0, pos: new B.Vector3(6, 1 * F + 1.5, 1.5), target: new B.Vector3(9, 1 * F + 1.0, 4) },
      { start: 2.2, pos: new B.Vector3(6, 2 * F + 1.5, 1.5), target: new B.Vector3(9, 2 * F + 1.0, 4) },
      { start: 4.5, pos: new B.Vector3(2.5, 2.0, 2), target: new B.Vector3(2.5, 1.5, 12) },
      { start: 6.5, pos: new B.Vector3(1, 2.2, 18), target: new B.Vector3(3, 1.6, 8) }
    ];
  },
  updateShowcase(dt) {
    this.showcaseT += dt;
    const t = this.showcaseT;
    const F = C.FLOOR_H;
    if (t >= C.SHOWCASE_T[4]) {
      const p = this.player;
      const yBase = (p.floor - 1) * F;
      this.camera.position.set(p.x, yBase + C.PLAYER_EYE, p.z);
      const fwd = new B.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
      this.camera.setTarget(new B.Vector3(this.camera.position.x + fwd.x, this.camera.position.y + fwd.y, this.camera.position.z + fwd.z));
      if (t >= C.SHOWCASE_T[5]) {
        this.state = 'play';
        if (this.hud) this.hud.classList.add('on');
        if (this.hud) this.hud.querySelector('#wm-controls').classList.add('on');
        this.startAmbientSounds();
      }
      return;
    }
    const shots = this._showShots;
    let idx = 0;
    for (let i = 0; i < shots.length; i++) if (t >= shots[i].start) idx = i;
    const cur = shots[idx], prev = idx > 0 ? shots[idx - 1] : null;
    let pos = cur.pos.clone(), tgt = cur.target.clone();
    if (prev && t - cur.start < C.SHOWCASE_BLEND) {
      const k = (t - cur.start) / C.SHOWCASE_BLEND;
      const e = k * k * (3 - 2 * k);
      pos = B.Vector3.Lerp(prev.pos, cur.pos, e);
      tgt = B.Vector3.Lerp(prev.target, cur.target, e);
    }
    const drift = 0.4;
    pos.x += Math.sin(t * 0.5) * drift * 0.4;
    pos.z += Math.cos(t * 0.4) * drift * 0.4;
    this.camera.position.copyFrom(pos);
    this.camera.setTarget(tgt);
  },

  // ==================== АМБИЕНТ ====================
  startAmbientSounds() {
    if (!this.noiseHandle) this.noiseHandle = Sound.play('noise', { loop: true, volume: 0.35 });
    if (!this.windHandles.has('exit')) {
      const h = Sound.play('wind_hall_' + rndi(1, 4), { loop: true, volume: 0.3 });
      this.windHandles.set('exit', h);
    }
    for (const w of this.windows) {
      if (Math.random() < 0.3) this.atm.loop('wind_' + rndi(1, 4), { x: w.x, z: w.z, floor: w.floor }, 0.3);
    }
  },

  // ==================== ОПАСНОСТЬ / ВСАСЫВАНИЕ ====================
  startDanger() {
    if (this.dangerHandle) return;
    this.dangerHandle = Sound.play('danger', { loop: true, volume: 0.7 });
  },
  stopDanger() {
    if (this.dangerHandle) { Sound.fadeOut(this.dangerHandle, 400); this.dangerHandle = null; }
  },
  startSuckMusic() {
    if (this.suckMusicHandle) return;
    this.suckMusicHandle = Sound.play('suck_loop', { loop: true, volume: 0.8 });
  },
  stopSuckMusic() {
    if (this.suckMusicHandle) { Sound.fadeOut(this.suckMusicHandle, 300); this.suckMusicHandle = null; }
  },

  // ==================== УРОН ====================
  onDamage() {
    Sound.play('damage', { volume: 0.8 });
    if (this.dmgEl) {
      this.dmgEl.style.boxShadow = 'inset 0 0 120px rgba(220,0,0,0.75)';
      setTimeout(() => { if (this.dmgEl) this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)'; }, 350);
    }
    if (this.player.health.hp <= 0) this.startDeath();
  },
  onDamageSoft() {
    if (this.dmgEl) this.dmgEl.style.boxShadow = 'inset 0 0 60px rgba(160,0,0,0.35)';
    if (this.player.health.hp <= 0) this.startDeath();
  },
  booCaptured(boo) {
    this.stats.boos++;
    this.stopSuckMusic();
    this.stopDanger();
    this.suckPull = 0;
    boo.state = 'captured';
    this.atm.playAt('boo_suck', { x: boo.x, z: boo.z, floor: boo.floor }, { volume: 1 });
    try { this.gb.render(this.stats); } catch (e) {}
  },

  // ==================== СМЕРТЬ ====================
  startDeath() {
    if (this.state === 'dead' || this.state === 'win') return;
    this.state = 'dead'; this.deathT = 0; this.deathPhase = 0;
    this.player.alive = false;
    this.stopDanger(); this.stopSuckMusic();
    this.atm.stopAllLoops();
    if (this.noiseHandle) { Sound.fadeOut(this.noiseHandle, 400); this.noiseHandle = null; }
    for (const [, h] of this.windHandles) Sound.fadeOut(h, 400);
    this.windHandles.clear();
    Sound.play('lose_theme', { volume: 0.9 });
    L('death', 'игрок умер', ['startDeath()']);
  },
  updateDeath(dt) {
    this.deathT += dt;
    const F = C.FLOOR_H, p = this.player;
    const yBase = (p.floor - 1) * F;
    const fallT = Math.min(1, this.deathT / C.DEATH_FALL);
    const ef = fallT * fallT * (3 - 2 * fallT);
    const camY = lerp(yBase + C.PLAYER_EYE, yBase + 0.35, ef);
    this.camera.position.set(p.x, camY, p.z);
    const roll = ef * (Math.PI / 2);
    this.camera.rotation.z = roll;
    this.camera.rotation.x = 0; this.camera.rotation.y = p.yaw;
    if (this.deathT > C.DEATH_FALL && this.deathPhase === 0) {
      this.deathPhase = 1;
      const loseEl = this.hud.querySelector('#wm-lose');
      if (loseEl) loseEl.style.display = 'flex';
    }
    if (this.deathT >= C.DEATH_FADE_START && this.deathPhase === 1) {
      this.deathPhase = 2;
      const fade = $('wm-fade');
      if (fade) { fade.style.transition = `opacity ${C.DEATH_FADE_DUR} ease`; fade.style.opacity = '1'; }
      setTimeout(() => { Sound.play('lose_results', { volume: 0.9 }); }, 300);
    }
    if (this.deathT >= C.DEATH_FADE_START + C.DEATH_FADE_DUR && this.deathPhase === 2) {
      this.deathPhase = 3;
      const loseEl = this.hud.querySelector('#wm-lose');
      if (loseEl) loseEl.style.display = 'none';
      const res = this.hud.querySelector('#wm-results');
      if (res) res.style.display = 'flex';
      this.fillResults('ПОРАЖЕНИЕ');
    }
  },

  // ==================== ПОБЕДА ====================
  startWin() {
    if (this.state === 'dead' || this.state === 'win') return;
    this.state = 'win'; this.deathT = 0; this.deathPhase = 0;
    this.stats.bossDefeated = true;
    this.stopDanger(); this.stopSuckMusic();
    this.atm.stopAllLoops();
    if (this.noiseHandle) { Sound.fadeOut(this.noiseHandle, 400); this.noiseHandle = null; }
    for (const [, h] of this.windHandles) Sound.fadeOut(h, 400);
    this.windHandles.clear();
    Sound.play('win_theme', { volume: 0.9 });
    L('win', 'победа', ['startWin()']);
  },
  updateWin(dt) {
    this.deathT += dt;
    if (this.deathT > 0.8 && this.deathPhase === 0) {
      this.deathPhase = 1;
      const winEl = this.hud.querySelector('#wm-win');
      if (winEl) winEl.style.display = 'flex';
    }
    if (this.deathT >= C.WIN_FADE_START && this.deathPhase === 1) {
      this.deathPhase = 2;
      const fade = $('wm-fade');
      if (fade) { fade.style.transition = `opacity ${C.WIN_FADE_DUR} ease`; fade.style.opacity = '1'; }
      setTimeout(() => { Sound.play('win_results', { volume: 0.9 }); }, 300);
    }
    if (this.deathT >= C.WIN_FADE_START + C.WIN_FADE_DUR && this.deathPhase === 2) {
      this.deathPhase = 3;
      const winEl = this.hud.querySelector('#wm-win');
      if (winEl) winEl.style.display = 'none';
      const res = this.hud.querySelector('#wm-results');
      if (res) res.style.display = 'flex';
      this.fillResults('ПОБЕДА');
    }
  },

  fillResults(title) {
    const t = Math.floor(this.stats.time);
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    this.hud.querySelector('#wm-res-title').textContent = title;
    this.hud.querySelector('#wm-res-doors').textContent = `🚪 Двери: ${this.stats.doors}/${C.DOORS_TOTAL}`;
    this.hud.querySelector('#wm-res-coins').textContent = `🪙 Монеты: ${this.stats.coins}`;
    this.hud.querySelector('#wm-res-boos').textContent = `👻 БУ: ${this.stats.boos}/${C.BOO_TOTAL}`;
    this.hud.querySelector('#wm-res-time').textContent = `⏱️ Время: ${mm}:${ss}`;
    this.hud.querySelector('#wm-res-boss').textContent = `👑 Босс: ${this.stats.bossDefeated ? 'побеждён' : 'нет'}`;
  },

  // ==================== ЦИКЛ ====================
  loop() {
    const now = performance.now();
    let dt = (now - this.lastT) / 1000;
    this.lastT = now;
    if (dt > 0.1) dt = 0.1;
    if (this._paused) { this.scene.render(); return; }
    if (this.state === 'showcase') { this.updateShowcase(dt); this.scene.render(); return; }
    if (this.state === 'dead') { this.updateDeath(dt); this.scene.render(); return; }
    if (this.state === 'win') { this.updateWin(dt); this.scene.render(); return; }
    if (this.state !== 'play') { this.scene.render(); return; }
    this.updatePlayer(dt);
    this.updateHealthUI(dt);
    this.updateBoos(dt);
    this.updateVoland(dt);
    this.updateCoinsKeys(dt);
    this.updateTimers(dt);
    this.updateLightning(dt);
    this.updateRoomName(dt);
    this.updateVacParticles(dt);
    this.updateSuckPull(dt);
    this.updateDoors(dt);
    this.updateStairs(dt);
    this.updateGameBoy();
    this.atm.tick();
    this.scene.render();
  },

  updatePlayer(dt) {
    const p = this.player, h = p.health;
    h.update(dt);
    this.stats.time += dt;
    let mx = this._jv.x, my = this._jv.y;
    if (this._keys['KeyW'] || this._keys['ArrowUp']) my = -1;
    if (this._keys['KeyS'] || this._keys['ArrowDown']) my = 1;
    if (this._keys['KeyA'] || this._keys['ArrowLeft']) mx = -1;
    if (this._keys['KeyD'] || this._keys['ArrowRight']) mx = 1;
    const mag = Math.hypot(mx, my);
    if (mag > 0.1) {
      const nx = mx / Math.max(1, mag), ny = my / Math.max(1, mag);
      const sp = C.WALK * h.getSpeed() * dt;
      const fwd = new B.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      const right = new B.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      const dx = (fwd.x * (-ny) + right.x * nx) * sp;
      const dz = (fwd.z * (-ny) + right.z * nx) * sp;
      const tx = p.x + dx, tz = p.z + dz;
      if (this.canWalk(tx, p.z, p.floor)) p.x = tx;
      if (this.canWalk(p.x, tz, p.floor)) p.z = tz;
      p.stepAcc += mag * dt * h.getSpeed();
      if (p.stepAcc > 0.55) {
        p.stepAcc = 0;
        const room = this.roomAt(p.x, p.z, p.floor);
        const stepId = room && ['lux', 'hall'].includes(room.type) ? 'step_carpet_' + rndi(1, 2) : 'step_wood_' + rndi(1, 2);
        Sound.play(stepId, { volume: 0.25 });
      }
    }
    const yBase = (p.floor - 1) * C.FLOOR_H;
    p.bob += dt * (mag > 0.1 ? 6 : 0);
    const bobY = mag > 0.1 ? Math.sin(p.bob) * 0.03 : 0;
    this.camera.position.set(p.x, yBase + C.PLAYER_EYE + bobY, p.z);
    const fwd = new B.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
    this.camera.setTarget(new B.Vector3(this.camera.position.x + fwd.x, this.camera.position.y + fwd.y, this.camera.position.z + fwd.z));
    if (p.flashlightOn) {
      this.flash.position.set(p.x, yBase + 1.4, p.z);
      this.flash.direction.copyFrom(fwd);
      this.flashCone.position.set(p.x + fwd.x * 4.5, yBase + 1.4 + fwd.y * 4.5, p.z + fwd.z * 4.5);
      this.flashCone.rotation.y = p.yaw;
      this.flashCone.rotation.x = -p.pitch + Math.PI / 2;
    }
    const room = this.roomAt(p.x, p.z, p.floor);
    if (room && room.id !== this.lastRoom) {
      this.lastRoom = room.id;
      this.showRoomName(room.name);
    }
    if (this.stats.time >= C.VOLAND_DELAY && !this.volandSpawned) {
      this.volandSpawned = true;
      this.voland.spawned = true;
      this.voland.pickTarget();
      if (this.voland.floor === p.floor) this.voland.pickTarget();
      Sound.play('start_theme', { volume: 0.9 });
      L('voland-spawn', 'Воланд появился', ['volandSpawned=true']);
    }
    if (d2(p.x, p.z, MAP.exit.x, MAP.exit.z) < 1.5 && this.stats.keys >= 4) {
      this.startWin();
    }
  },

  updateHealthUI(dt) {
    const h = this.player.health;
    const hpScale = 0.35 + 0.65 * (h.hp / C.HP_MAX);
    const pulseScale = 1 + h.beatPulse * 0.18;
    if (this.heartImg) this.heartImg.style.transform = `scale(${(hpScale * pulseScale).toFixed(3)})`;
    if (this.hpEl) this.hpEl.textContent = Math.round(h.hp);
    if (this.stamFill) this.stamFill.style.width = h.stamina + '%';
  },

  updateBoos(dt) {
    for (const b of this.boos) b.update(dt, this.player, this);
  },

  updateVoland(dt) {
    if (this.voland) this.voland.update(dt, this.player, this);
  },

  updateCoinsKeys(dt) {
    for (const c of this.coins) c.update(dt, this);
    for (const k of this.keys) k.update(dt);
  },

  updateTimers(dt) {
    this.timers.scary -= dt;
    if (this.timers.scary <= 0) {
      this.timers.scary = rnd(...C.SCARY);
      if (Math.random() < C.SCARY_CHANCE) {
        const id = 'scary_' + rndi(2, 11);
        Sound.play(id, { volume: 0.8 });
        if (this._streamerEl) {
          this._streamerEl.style.display = 'flex';
          this.player.health.applyFear(2);
          this._streamerT = 1.2;
          setTimeout(() => { if (this._streamerEl) this._streamerEl.style.display = 'none'; }, 1200);
        }
      }
    }
    this.timers.lightning -= dt;
    if (this.timers.lightning <= 0) {
      this.timers.lightning = rnd(...C.LIGHTNING);
      this.triggerLightning();
    }
  },

  triggerLightning() {
    const p = this.player;
    let nearest = 999, nd = null;
    for (const w of this.windows) {
      const dd = d2(w.x, w.z, p.x, p.z) + Math.abs(w.floor - p.floor) * 10;
      if (dd < nearest) { nearest = dd; nd = w; }
    }
    const vol = clamp(1 - nearest / 40, 0.1, 1);
    this.atm.playAt('storm_' + rndi(1, 9), nd ? { x: nd.x, z: nd.z, floor: nd.floor } : { x: p.x, z: p.z, floor: p.floor }, { volume: vol });
    this._lightningFlash = 1;
    for (const w of this.windows) {
      if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new B.Color3(0.9, 0.95, 1);
    }
    if (this._lightningLight) {
      this._lightningLight.intensity = 2.5;
      if (nd) this._lightningLight.direction = new B.Vector3(-0.3, -1, -0.3);
    }
    setTimeout(() => {
      for (const w of this.windows) {
        if (w.mesh && w.mesh.material) w.mesh.material.emissiveColor = new B.Color3(0.06, 0.08, 0.16);
      }
      if (this._lightningLight) this._lightningLight.intensity = 0;
    }, 180);
  },

  updateLightning(dt) {
    if (this._lightningFlash > 0) this._lightningFlash = Math.max(0, this._lightningFlash - dt * 3);
  },

  showRoomName(name) {
    if (!this.roomEl) return;
    this.roomEl.textContent = name;
    this.roomNameState = 'appear';
    this.roomNameT = 0;
  },
  updateRoomName(dt) {
    if (this.roomNameState === 'hidden' || !this.roomEl) return;
    this.roomNameT += dt;
    let a = 1;
    if (this.roomNameState === 'appear') {
      a = this.roomNameT / C.ROOM_APPEAR;
      if (a >= 1) { a = 1; this.roomNameState = 'hold'; this.roomNameT = 0; }
    } else if (this.roomNameState === 'hold') {
      if (this.roomNameT >= C.ROOM_HOLD) { this.roomNameState = 'fade'; this.roomNameT = 0; }
    } else if (this.roomNameState === 'fade') {
      a = 1 - this.roomNameT / C.ROOM_FADE;
      if (a <= 0) { a = 0; this.roomNameState = 'hidden'; }
    }
    this.roomEl.style.opacity = a.toFixed(3);
  },

  updateVacParticles(dt) {
    if (!this.vacParticles || !this.player.vacuumOn) return;
    const p = this.player, yBase = (p.floor - 1) * C.FLOOR_H;
    const fwd = new B.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const ex = p.x + fwd.x * 1.2, ez = p.z + fwd.z * 1.2;
    this.vacParticles.emitter = new B.Vector3(ex, yBase + 1.0, ez);
    this.vacParticles.direction1 = new B.Vector3(-fwd.x * 2.5, 0.2, -fwd.z * 2.5);
    this.vacParticles.direction2 = new B.Vector3(-fwd.x * 2.5, 0.6, -fwd.z * 2.5);
  },

  updateSuckPull(dt) {
    let anySuck = false, targetBoo = null;
    for (const b of this.boos) if (b.state === 'suck') { anySuck = true; targetBoo = b; break; }
    if (!anySuck) { this.suckPull = 0; return; }
    const p = this.player;
    let pull = 0;
    if (targetBoo) {
      const ang = Math.atan2(targetBoo.z - p.z, targetBoo.x - p.x);
      const mx = this._jv.x, my = this._jv.y;
      const fwd = new B.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      const right = new B.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      const moveX = fwd.x * (-my) + right.x * mx;
      const moveZ = fwd.z * (-my) + right.z * mx;
      const dot = moveX * (-Math.cos(ang)) + moveZ * (-Math.sin(ang));
      pull += clamp(dot, 0, 1) * 0.5;
      pull += clamp(p.pitch / 0.8, 0, 1) * 0.5;
    }
    this.suckPull = clamp(pull, 0, 1);
  },

  // ==================== ДВЕРИ (анимация) ====================
  updateDoors(dt) {
    for (const [, d] of this.doors) {
      const tgt = d.closed ? 0 : 1;
      if (d.angle !== tgt) {
        d.angle = lerp(d.angle, tgt, dt * 6);
        if (Math.abs(d.angle - tgt) < 0.01) d.angle = tgt;
        if (d.mesh) d.mesh.rotation.y = d.angle * (Math.PI / 2) * (d.horiz ? 1 : -1);
      }
    }
  },

  // ==================== ЛЕСТНИЦЫ ====================
  updateStairs(dt) {
    const p = this.player;
    this._stairCd = Math.max(0, this._stairCd - dt);
    if (this._stairCd > 0) return;
    for (const o of ALL_ROOMS) {
      const r = o.r;
      if (r.type !== 'stairs' || o.floor !== p.floor) continue;
      const cx = r.x + r.w / 2, cz = r.z + r.d / 2;
      if (d2(p.x, p.z, cx, cz) < C.STAIRS_RADIUS) {
        let targetFloor = null;
        if (r.up && this._keys['KeyW']) targetFloor = o.floor + 1;
        if (r.down && this._keys['KeyS']) targetFloor = o.floor - 1;
        if (targetFloor) {
          const targetId = targetFloor > o.floor ? r.up : r.down;
          const targetRoom = MAP.floors[targetFloor].rooms.find(x => x.id === targetId);
          if (targetRoom) {
            p.floor = targetFloor;
            p.x = targetRoom.x + targetRoom.w / 2;
            p.z = targetRoom.z + targetRoom.d / 2;
            this._stairCd = 1.2;
            Sound.play('floor_sink_' + rndi(1, 2), { volume: 0.6 });
            this.lastRoom = targetId;
            this.showRoomName(targetRoom.name);
          }
        }
      }
    }
  },

  // ==================== GAMEBOY ====================
  updateGameBoy() {
    try {
      this.gb.render({
        time: this.stats.time,
        coins: this.stats.coins,
        boos: this.stats.boos,
        keys: this.stats.keys,
        doors: this.stats.doors
      });
    } catch (e) {}
  },

  // ==================== СТОП ====================
  stop() {
    this.running = false;
    try { this.engine?.stopRenderLoop(); } catch (e) {}
    this.stopDanger(); this.stopSuckMusic();
    this.atm?.stopAllLoops();
    if (this.noiseHandle) { Sound.stop(this.noiseHandle); this.noiseHandle = null; }
    for (const [, h] of this.windHandles) Sound.stop(h);
    this.windHandles.clear();
    try { window.SoundsEngine?.stopAll?.(); } catch (e) {}
    if (this._tunnel) { this._tunnel.stop(); this._tunnel = null; }
    if (this.container) { this.container.innerHTML = ''; this.container.classList.remove('active'); }
    this.state = 'loading';
  }
};

export default Game1;
