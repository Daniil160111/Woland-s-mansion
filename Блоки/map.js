// Блоки/map.js
// ============================================================================
// Woland's Mansion — КАРТА ОСОБНЯКА. Полная структура, генерация мира,
// лоты с физикой, цепочка ключей, БУ, коллизии, сохранение состояния.
// ============================================================================

// ==================== КОНСТАНТЫ ====================
const ROOM_TYPES = {
  hall: 'hall', room: 'room', lux: 'lux', toilet: 'toilet',
  stairs: 'stairs', attic: 'attic', balcony: 'balcony', street: 'street'
};

const FURNITURE = {
  bed: { w: 2.1, d: 1.3, h: 0.6, collides: true },
  bed2: { w: 2.4, d: 1.7, h: 0.6, collides: true },
  wardrobe: { w: 1.1, d: 0.6, h: 2.2, collides: true, lootable: true, lootChance: 0.8 },
  chest: { w: 0.9, d: 0.55, h: 0.6, collides: true, lootable: true, lootChance: 1.0 },
  table: { w: 1.2, d: 0.8, h: 0.8, collides: true },
  chair: { w: 0.5, d: 0.5, h: 0.9, collides: true },
  lamp: { w: 0.4, d: 0.4, h: 1.7, collides: false, light: true },
  gramophone: { w: 0.7, d: 0.55, h: 0.9, collides: true, interactive: true },
  radio: { w: 0.6, d: 0.3, h: 0.5, collides: true, interactive: true },
  counter: { w: 2.2, d: 0.6, h: 1.1, collides: true },
  sink: { w: 0.7, d: 0.5, h: 1.0, collides: true },
  toilet: { w: 0.5, d: 0.7, h: 0.8, collides: true },
  bookshelf: { w: 1.4, d: 0.4, h: 2.0, collides: true },
  painting: { w: 0.9, d: 0.1, h: 0.7, collides: false },
  mirror: { w: 0.8, d: 0.1, h: 1.2, collides: false },
  rug: { w: 2.0, d: 1.4, h: 0.03, collides: false },
  plant: { w: 0.5, d: 0.5, h: 1.0, collides: false },
  tv: { w: 1.4, d: 0.3, h: 1.2, collides: true, interactive: true },
  fireplace: { w: 1.6, d: 0.6, h: 1.5, collides: true, light: true },
  drawer: { w: 0.6, d: 0.5, h: 0.8, collides: true, lootable: true, lootChance: 0.2 },
  vase: { w: 0.3, d: 0.3, h: 0.5, collides: true, lootable: true, lootChance: 0.15 },
  box: { w: 0.8, d: 0.6, h: 0.7, collides: true, lootable: true, lootChance: 0.25 }
};

const LOOT_TYPES = {
  heart: { chance: 0.3, amount: [10, 50] },
  coin: { chance: 0.5, amount: [20, 100] },
  key: { chance: 0.15, amount: [1, 1] },
  nothing: { chance: 0.05, amount: [0, 0] }
};

// ==================== КАРТА ОСОБНЯКА ====================
export const MapData = {
  floors: {
    1: {
      name: 'Улица / Ресторан',
      rooms: [
        { id: '1-zal', name: 'ЗАЛ', x: 0, z: 0, w: 5, d: 24, type: ROOM_TYPES.hall,
          furniture: ['counter', 'table', 'chair', 'chair', 'lamp', 'rug', 'painting'],
          windows: ['w'], doors: [
            { to: '1-101', side: 'e', pos: 0.79, locked: false, key: null, desc: 'Дверь в номер 101' },
            { to: '1-105', side: 'e', pos: 0.46, locked: false, key: null, desc: 'Дверь в люкс 105' },
            { to: '1-107', side: 'e', pos: 0.13, locked: false, key: null, desc: 'Дверь в номер 107' }
          ] },
        { id: '1-107', name: 'Номер 107', x: 5, z: 0, w: 8, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'table', 'chair', 'lamp', 'chest', 'painting', 'rug'],
          windows: ['n'], doors: [
            { to: '1-zal', side: 'w', pos: 0.37, locked: true, key: 'k1', desc: 'Заперто. Нужен ключ.' },
            { to: '1-108', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Дверь в номер 108' },
            { to: '1-st', side: 's', pos: 0.62, locked: false, key: null, desc: 'Лестница на 2 этаж' }
          ] },
        { id: '1-108', name: 'Номер 108', x: 17, z: 0, w: 8, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf', 'painting'],
          windows: ['n'], doors: [
            { to: '1-107', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Дверь в номер 107' },
            { to: '1-st', side: 's', pos: 0.37, locked: false, key: null, desc: 'Лестница на 2 этаж' },
            { to: '1-106', side: 's', pos: 0.62, locked: true, key: 'k2', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '1-105', name: 'Люкс 105', x: 5, z: 8, w: 8, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'wardrobe', 'table', 'chair', 'lamp', 'gramophone', 'chest', 'rug', 'mirror'],
          windows: ['s'], doors: [
            { to: '1-zal', side: 'w', pos: 0.46, locked: false, key: null, desc: 'Дверь в зал' },
            { to: '1-t2', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Дверь в туалет' }
          ] },
        { id: '1-t2', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: ROOM_TYPES.toilet,
          furniture: ['sink', 'toilet', 'mirror'],
          windows: [], doors: [
            { to: '1-105', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Дверь в люкс 105' },
            { to: '1-106', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Дверь в люкс 106' },
            { to: '1-st', side: 'n', pos: 0.5, locked: false, key: null, desc: 'Лестница на 2 этаж' }
          ] },
        { id: '1-106', name: 'Люкс 106', x: 17, z: 8, w: 8, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'table', 'lamp', 'radio', 'chest', 'rug', 'painting'],
          windows: ['s'], doors: [
            { to: '1-t2', side: 'w', pos: 0.5, locked: true, key: 'k2', desc: 'Заперто. Нужен ключ.' },
            { to: '1-108', side: 'n', pos: 0.62, locked: false, key: null, desc: 'Дверь в номер 108' },
            { to: '1-102', side: 's', pos: 0.5, locked: true, key: 'k3', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '1-101', name: 'Номер 101', x: 5, z: 16, w: 8, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'chair', 'lamp', 'chest', 'plant'],
          windows: ['s'], doors: [
            { to: '1-zal', side: 'w', pos: 0.66, locked: true, key: 'k1', desc: 'Заперто. Нужен ключ.' },
            { to: '1-102', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Дверь в номер 102' }
          ] },
        { id: '1-102', name: 'Номер 102', x: 17, z: 16, w: 8, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf'],
          windows: ['s'], doors: [
            { to: '1-101', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Дверь в номер 101' },
            { to: '1-106', side: 'n', pos: 0.5, locked: true, key: 'k3', desc: 'Заперто. Нужен ключ.' },
            { to: '1-103', side: 'e', pos: 0.5, locked: true, key: 'k4', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '1-t1', name: 'Туалет', x: 25, z: 0, w: 5, d: 7, type: ROOM_TYPES.toilet,
          furniture: ['sink', 'toilet', 'mirror'],
          windows: ['e'], doors: [
            { to: '1-104', side: 's', pos: 0.4, locked: false, key: null, desc: 'Дверь в люкс 104' }
          ] },
        { id: '1-104', name: 'Люкс 104', x: 25, z: 7, w: 5, d: 9, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'lamp', 'radio', 'chest'],
          windows: ['e'], doors: [
            { to: '1-t1', side: 'n', pos: 0.4, locked: false, key: null, desc: 'Дверь в туалет' },
            { to: '1-103', side: 's', pos: 0.5, locked: true, key: 'k4', desc: 'Заперто. Нужен ключ.' },
            { to: '1-108', side: 'w', pos: 0.44, locked: false, key: null, desc: 'Дверь в номер 108' }
          ] },
        { id: '1-103', name: 'Номер 103', x: 25, z: 16, w: 5, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'lamp', 'chest'],
          windows: ['e'], doors: [
            { to: '1-104', side: 'n', pos: 0.5, locked: true, key: 'k4', desc: 'Заперто. Нужен ключ.' },
            { to: '1-102', side: 'w', pos: 0.5, locked: true, key: 'k4', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '1-st', name: 'Лестница', x: 13, z: 0, w: 4, d: 8, type: ROOM_TYPES.stairs,
          furniture: ['lamp', 'plant'],
          windows: [], doors: [
            { to: '1-107', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Номер 107' },
            { to: '1-108', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Номер 108' },
            { to: '1-t2', side: 's', pos: 0.5, locked: false, key: null, desc: 'Туалет' }
          ], up: '2-st' }
      ]
    },
    2: {
      name: 'Этаж 2',
      rooms: [
        { id: '2-t1', name: 'Туалет', x: 0, z: 0, w: 5, d: 7, type: ROOM_TYPES.toilet,
          furniture: ['sink', 'toilet', 'mirror'],
          windows: ['w'], doors: [
            { to: '2-202', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Дверь в люкс 202' },
            { to: '2-203', side: 's', pos: 0.4, locked: false, key: null, desc: 'Дверь в номер 203' }
          ] },
        { id: '2-203', name: 'Номер 203', x: 0, z: 7, w: 5, d: 9, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'lamp', 'chest'],
          windows: ['w'], doors: [
            { to: '2-t1', side: 'n', pos: 0.4, locked: false, key: null, desc: 'Дверь в туалет' },
            { to: '2-204', side: 'e', pos: 0.5, locked: true, key: 'k5', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-202', name: 'Люкс 202', x: 5, z: 0, w: 8, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'wardrobe', 'table', 'chair', 'lamp', 'gramophone', 'rug', 'painting'],
          windows: ['n'], doors: [
            { to: '2-t1', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Дверь в туалет' },
            { to: '2-st', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Лестница на 3 этаж' }
          ] },
        { id: '2-st', name: 'Лестница', x: 13, z: 0, w: 4, d: 8, type: ROOM_TYPES.stairs,
          furniture: ['lamp', 'plant'],
          windows: [], doors: [
            { to: '2-202', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Люкс 202' },
            { to: '2-201', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Люкс 201' },
            { to: '2-t2', side: 's', pos: 0.5, locked: false, key: null, desc: 'Туалет' }
          ], up: '3-st', down: '1-st' },
        { id: '2-201', name: 'Люкс 201', x: 17, z: 0, w: 8, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'table', 'lamp', 'radio', 'chest', 'rug', 'mirror'],
          windows: ['n'], doors: [
            { to: '2-st', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Лестница' },
            { to: '2-206', side: 's', pos: 0.5, locked: true, key: 'k6', desc: 'Заперто. Нужен ключ.' },
            { to: '2-209', side: 'e', pos: 0.5, locked: true, key: 'k7', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-t2', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: ROOM_TYPES.toilet,
          furniture: ['sink', 'toilet', 'mirror'],
          windows: [], doors: [
            { to: '2-st', side: 'n', pos: 0.5, locked: false, key: null, desc: 'Лестница' },
            { to: '2-205', side: 's', pos: 0.5, locked: false, key: null, desc: 'Люкс 205' },
            { to: '2-206', side: 'e', pos: 0.5, locked: true, key: 'k6', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-206', name: 'Номер 206', x: 17, z: 8, w: 8, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'table', 'lamp', 'bookshelf'],
          windows: ['s'], doors: [
            { to: '2-201', side: 'n', pos: 0.5, locked: true, key: 'k6', desc: 'Заперто. Нужен ключ.' },
            { to: '2-t2', side: 'w', pos: 0.5, locked: true, key: 'k6', desc: 'Заперто. Нужен ключ.' },
            { to: '2-207', side: 's', pos: 0.5, locked: true, key: 'k8', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-209', name: 'Номер 209', x: 25, z: 0, w: 5, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'lamp', 'chest'],
          windows: ['e'], doors: [
            { to: '2-201', side: 'w', pos: 0.5, locked: true, key: 'k7', desc: 'Заперто. Нужен ключ.' },
            { to: '2-208', side: 's', pos: 0.5, locked: true, key: 'k9', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-204', name: 'Номер 204', x: 5, z: 16, w: 8, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'chair', 'lamp', 'plant'],
          windows: ['s'], doors: [
            { to: '2-203', side: 'w', pos: 0.5, locked: true, key: 'k5', desc: 'Заперто. Нужен ключ.' },
            { to: '2-205', side: 'e', pos: 0.5, locked: true, key: 'k10', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-205', name: 'Люкс 205', x: 13, z: 16, w: 4, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'lamp'],
          windows: [], doors: [
            { to: '2-204', side: 'w', pos: 0.5, locked: true, key: 'k10', desc: 'Заперто. Нужен ключ.' },
            { to: '2-t2', side: 'n', pos: 0.5, locked: false, key: null, desc: 'Туалет' },
            { to: '2-207', side: 'e', pos: 0.5, locked: true, key: 'k8', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-207', name: 'Номер 207', x: 17, z: 16, w: 8, d: 8, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'table', 'lamp', 'chest'],
          windows: ['s'], doors: [
            { to: '2-206', side: 'n', pos: 0.5, locked: true, key: 'k8', desc: 'Заперто. Нужен ключ.' },
            { to: '2-205', side: 'w', pos: 0.5, locked: true, key: 'k8', desc: 'Заперто. Нужен ключ.' },
            { to: '2-208', side: 'e', pos: 0.5, locked: true, key: 'k9', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '2-208', name: 'Люкс 208', x: 25, z: 16, w: 5, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'lamp', 'radio'],
          windows: ['e'], doors: [
            { to: '2-209', side: 'n', pos: 0.5, locked: true, key: 'k9', desc: 'Заперто. Нужен ключ.' },
            { to: '2-207', side: 'w', pos: 0.5, locked: true, key: 'k9', desc: 'Заперто. Нужен ключ.' }
          ] }
      ]
    },
    3: {
      name: 'Этаж 3',
      rooms: [
        { id: '3-303', name: 'Номер 303', x: 0, z: 0, w: 5, d: 9, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'lamp', 'chest'],
          windows: ['w'], doors: [
            { to: '3-304', side: 's', pos: 0.4, locked: true, key: 'k11', desc: 'Заперто. Нужен ключ.' },
            { to: '3-lux301', side: 'e', pos: 0.44, locked: true, key: 'k12', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '3-304', name: 'Номер 304', x: 0, z: 9, w: 5, d: 7, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'lamp'],
          windows: ['w'], doors: [
            { to: '3-303', side: 'n', pos: 0.4, locked: true, key: 'k11', desc: 'Заперто. Нужен ключ.' },
            { to: '3-rest', side: 'e', pos: 0.42, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '3-lux301', name: 'Люкс 301', x: 5, z: 0, w: 8, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'wardrobe', 'table', 'chair', 'lamp', 'gramophone', 'chest', 'rug', 'mirror'],
          windows: ['n'], doors: [
            { to: '3-303', side: 'w', pos: 0.44, locked: true, key: 'k12', desc: 'Заперто. Нужен ключ.' },
            { to: '3-st', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Лестница' },
            { to: '3-rest', side: 's', pos: 0.5, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '3-st', name: 'Лестница', x: 13, z: 0, w: 4, d: 8, type: ROOM_TYPES.stairs,
          furniture: ['lamp', 'plant'],
          windows: [], doors: [
            { to: '3-lux301', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Люкс 301' },
            { to: '3-lux302', side: 'e', pos: 0.5, locked: false, key: null, desc: 'Люкс 302' },
            { to: '3-t', side: 's', pos: 0.5, locked: false, key: null, desc: 'Туалет' },
            { to: '3-attic', side: 'n', pos: 0.5, locked: true, key: 'kExit', desc: 'Чердак. Нужен ключ от выхода.' }
          ], down: '2-st' },
        { id: '3-t', name: 'Туалет', x: 13, z: 8, w: 4, d: 8, type: ROOM_TYPES.toilet,
          furniture: ['sink', 'toilet', 'mirror'],
          windows: [], doors: [
            { to: '3-st', side: 'n', pos: 0.5, locked: false, key: null, desc: 'Лестница' },
            { to: '3-rest', side: 's', pos: 0.5, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '3-attic', name: 'Чердак', x: 13, z: -3, w: 4, d: 3, type: ROOM_TYPES.attic,
          furniture: ['chest', 'chest', 'lamp'],
          windows: [], doors: [
            { to: '3-st', side: 's', pos: 0.5, locked: true, key: 'kExit', desc: 'Лестница вниз' }
          ] },
        { id: '3-lux302', name: 'Люкс 302', x: 17, z: 0, w: 8, d: 8, type: ROOM_TYPES.lux,
          furniture: ['bed2', 'wardrobe', 'table', 'lamp', 'radio', 'chest', 'rug', 'painting'],
          windows: ['n'], doors: [
            { to: '3-st', side: 'w', pos: 0.5, locked: false, key: null, desc: 'Лестница' },
            { to: '3-305', side: 'e', pos: 0.44, locked: true, key: 'k14', desc: 'Заперто. Нужен ключ.' },
            { to: '3-rest', side: 's', pos: 0.5, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '3-305', name: 'Номер 305', x: 25, z: 0, w: 5, d: 9, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'lamp'],
          windows: ['e'], doors: [
            { to: '3-lux302', side: 'w', pos: 0.44, locked: true, key: 'k14', desc: 'Заперто. Нужен ключ.' },
            { to: '3-306', side: 's', pos: 0.5, locked: true, key: 'k15', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '3-306', name: 'Номер 306', x: 25, z: 9, w: 5, d: 7, type: ROOM_TYPES.room,
          furniture: ['bed', 'wardrobe', 'lamp', 'chest'],
          windows: ['e'], doors: [
            { to: '3-305', side: 'n', pos: 0.5, locked: true, key: 'k15', desc: 'Заперто. Нужен ключ.' },
            { to: '3-rest', side: 'w', pos: 0.42, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' }
          ] },
        { id: '3-rest', name: 'Ресторан / Зал', x: 5, z: 16, w: 20, d: 8, type: ROOM_TYPES.hall,
          furniture: ['table', 'table', 'table', 'table', 'chair', 'chair', 'chair', 'chair', 'chair', 'counter', 'gramophone', 'lamp', 'lamp', 'rug', 'painting'],
          windows: ['s'], doors: [
            { to: '3-304', side: 'w', pos: 0.37, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' },
            { to: '3-t', side: 'n', pos: 0.5, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' },
            { to: '3-lux301', side: 'n', pos: 0.2, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' },
            { to: '3-lux302', side: 'n', pos: 0.8, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' },
            { to: '3-306', side: 'e', pos: 0.37, locked: true, key: 'k13', desc: 'Заперто. Нужен ключ.' },
            { to: '3-balc', side: 'n', pos: 0.5, locked: false, key: null, desc: 'Балкон' }
          ] },
        { id: '3-balc', name: 'Общий балкон', x: 9, z: -6, w: 12, d: 6, type: ROOM_TYPES.balcony,
          furniture: ['chair', 'chair', 'lamp', 'plant'],
          windows: ['n', 'e', 'w'], doors: [
            { to: '3-rest', side: 's', pos: 0.5, locked: false, key: null, desc: 'Ресторан' }
          ] }
      ]
    },
    4: {
      name: 'Чердак / Выход',
      rooms: [
        { id: '4-attic', name: 'Чердак', x: 13, z: -3, w: 4, d: 3, type: ROOM_TYPES.attic,
          furniture: ['chest', 'chest', 'lamp', 'box', 'box'],
          windows: [], doors: [
            { to: '3-st', side: 's', pos: 0.5, locked: false, key: null, desc: 'Лестница вниз' }
          ] },
        { id: '4-street', name: 'Улица', x: 0, z: -20, w: 30, d: 10, type: ROOM_TYPES.street,
          furniture: ['lamp', 'lamp', 'plant', 'plant'],
          windows: [], doors: [
            { to: '1-zal', side: 's', pos: 0.5, locked: false, key: null, desc: 'Вход в особняк' }
          ] }
      ]
    }
  },
  spawn: { room: '1-zal', x: 2.5, z: 21, yaw: Math.PI },
  exit: { room: '4-street', x: 15, z: -15 }
};

// ==================== ГЕНЕРАЦИЯ МИРА ====================
export function buildWorld(B, scene, ctx) {
  const mats = buildMaterials(B, scene);
  const interactables = [];
  const lights = [];
  const doors = new Map();
  const windows = [];
  const lootSlots = [];
  const coins = [];
  const keys = [];

  // Генерация этажей
  for (const fk of Object.keys(MapData.floors)) {
    const floor = MapData.floors[fk];
    const yBase = (parseInt(fk) - 1) * 4;
    for (const r of floor.rooms) {
      buildRoom(B, scene, r, yBase, mats, interactables, lights, doors, windows, lootSlots);
    }
  }

  // Генерация ключей (цепочка)
  generateKeyChain(keys, lootSlots);

  // Генерация БУ
  const boos = generateBoos(B, scene, mats);

  return { mats, interactables, lights, doors, windows, lootSlots, coins, keys, boos };
}

function buildMaterials(B, scene) {
  const m = {};
  const std = (name, hex, opts = {}) => {
    const mm = new B.StandardMaterial(name, scene);
    mm.diffuseColor = B.Color3.FromHexString(hex);
    mm.specularColor = new B.Color3(opts.spec ?? 0.1, opts.spec ?? 0.1, opts.spec ?? 0.12);
    if (opts.emis) mm.emissiveColor = B.Color3.FromHexString(opts.emis);
    if (opts.alpha != null) mm.alpha = opts.alpha;
    return mm;
  };
  m.wall = std('wall', '#4a3a2e');
  m.wall2 = std('wall2', '#5a4636');
  m.floorW = std('floorW', '#5a4632');
  m.floorC = std('floorC', '#6b1f2a');
  m.floorS = std('floorS', '#2e2e33');
  m.wood = std('wood', '#4a2f1d');
  m.woodD = std('woodD', '#2e1c10');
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
  m.rug = std('rug', '#5a2030');
  m.book = std('book', '#7a5a3a');
  m.plant = std('plant', '#2a5a2a');
  m.frame = std('frame', '#3a2a1a');
  m.paint = std('paint', '#5a4a6a', { emis: '#1a1420' });
  m.mirror = std('mirror', '#cfe0e8', { spec: 0.9, emis: '#222233' });
  m.heart = std('heart', '#e02434', { emis: '#ff4a52' });
  m.coin = std('coin', '#d9a441', { spec: 0.8, emis: '#8a6a1a' });
  return m;
}

function buildRoom(B, scene, r, yBase, mats, interactables, lights, doors, windows, lootSlots) {
  const root = new B.TransformNode('room' + r.id, scene);
  root.position.y = yBase;

  // Пол
  const floor = B.MeshBuilder.CreateBox('fl', { width: r.w, height: 0.2, depth: r.d }, scene);
  floor.material = r.type === 'lux' ? mats.floorC : (r.type === 'toilet' || r.type === 'balcony' || r.type === 'attic' || r.type === 'stairs') ? mats.floorS : mats.floorW;
  floor.position.set(r.x + r.w / 2, -0.1, r.z + r.d / 2);
  floor.parent = root;
  floor.checkCollisions = true;

  // Потолок
  if (r.type !== 'balcony') {
    const ceil = B.MeshBuilder.CreateBox('cl', { width: r.w, height: 0.15, depth: r.d }, scene);
    ceil.material = mats.wall2;
    ceil.position.set(r.x + r.w / 2, 3.27, r.z + r.d / 2);
    ceil.parent = root;
  }

  // Стены с проёмами
  const WALL_H = 3.2;
  const wm = r.type === 'hall' ? mats.wall2 : mats.wall;
  const openings = (r.doors || []).map(d => ({ side: d.side, pos: d.pos, id: r.id + '|' + d.to }));

  const segs = (fixed, a, b, side) => {
    const os = openings.filter(o => o.side === side).map(o => o.pos).sort((p, q) => p - q);
    let cur = a;
    for (const o of os) {
      const op = a + o.pos * (b - a);
      if (op - 0.6 > cur) {
        if (side === 'n' || side === 's') {
          const w = B.MeshBuilder.CreateBox('w', { width: op - cur, height: WALL_H, depth: 0.25 }, scene);
          w.material = wm; w.position.set((cur + op) / 2, WALL_H / 2, fixed); w.parent = root; w.checkCollisions = true;
        } else {
          const w = B.MeshBuilder.CreateBox('w', { width: 0.25, height: WALL_H, depth: op - cur }, scene);
          w.material = wm; w.position.set(fixed, WALL_H / 2, (cur + op) / 2); w.parent = root; w.checkCollisions = true;
        }
      }
      cur = op + 0.6;
    }
    if (b > cur) {
      if (side === 'n' || side === 's') {
        const w = B.MeshBuilder.CreateBox('w', { width: b - cur, height: WALL_H, depth: 0.25 }, scene);
        w.material = wm; w.position.set((cur + b) / 2, WALL_H / 2, fixed); w.parent = root; w.checkCollisions = true;
      } else {
        const w = B.MeshBuilder.CreateBox('w', { width: 0.25, height: WALL_H, depth: b - cur }, scene);
        w.material = wm; w.position.set(fixed, WALL_H / 2, (cur + b) / 2); w.parent = root; w.checkCollisions = true;
      }
    }
  };

  if (r.type !== 'balcony') {
    segs(r.x, r.z, r.z + r.d, 'w');
    segs(r.x + r.w, r.z, r.z + r.d, 'e');
    segs(r.z, r.x, r.x + r.w, 'n');
    segs(r.z + r.d, r.x, r.x + r.w, 's');
  } else {
    // Перила балкона
    const rail = B.MeshBuilder.CreateBox('rn', { width: r.w, height: 0.9, depth: 0.12 }, scene);
    rail.material = mats.woodD; rail.position.set(r.x + r.w / 2, 0.45, r.z); rail.parent = root;
  }

  // Окна
  for (const wn of (r.windows || [])) {
    const wx = wn === 'w' ? r.x : wn === 'e' ? r.x + r.w : r.x + r.w / 2;
    const wz = wn === 'n' ? r.z : wn === 's' ? r.z + r.d : r.z + r.d / 2;
    const horiz = wn === 'n' || wn === 's';
    const wf = B.MeshBuilder.CreateBox('wf', { width: horiz ? 1.4 : 0.16, height: 1.2, depth: horiz ? 0.16 : 1.4 }, scene);
    wf.material = mats.woodD; wf.position.set(wx, 1.7, wz); wf.parent = root;
    const wg = B.MeshBuilder.CreateBox('wg', { width: horiz ? 1.3 : 0.06, height: 1.1, depth: horiz ? 0.06 : 1.3 }, scene);
    wg.material = mats.glass; wg.position.set(wx, 1.7, wz); wg.parent = root;
    const sky = B.MeshBuilder.CreateBox('sky', { width: horiz ? 3 : 0.2, height: 2.4, depth: horiz ? 0.2 : 3 }, scene);
    sky.material = mats.sky;
    sky.position.set(wx + (wn === 'w' ? -1.6 : wn === 'e' ? 1.6 : 0), 1.7, wz + (wn === 'n' ? -1.6 : wn === 's' ? 1.6 : 0));
    sky.parent = root;
    windows.push({ x: wx, z: wz, floor: parseInt(fk), side: wn, mesh: sky });
  }

  // Мебель
  const spots = generateFurnitureSpots(r);
  (r.furniture || []).forEach((f, i) => {
    const sp = spots[i % spots.length];
    if (!sp || !FURNITURE[f]) return;
    buildFurniture(B, scene, f, r, root, sp.x, sp.z, sp.ry, mats, interactables, lights, lootSlots);
  });

  // Двери
  for (const d of (r.doors || [])) {
    const key = r.id + '|' + d.to;
    if (doors.has(key)) continue;
    const horiz = d.side === 'n' || d.side === 's';
    const dx = horiz ? r.x + d.pos * r.w : (d.side === 'w' ? r.x : r.x + r.w);
    const dz = horiz ? (d.side === 'n' ? r.z : r.z + r.d) : r.z + d.pos * r.d;
    const dg = new B.TransformNode('door' + key, scene);
    dg.parent = root;
    dg.position.set(dx, 0, dz);
    const panel = B.MeshBuilder.CreateBox('dp', { width: horiz ? 1.2 : 0.1, height: 2.8, depth: horiz ? 0.1 : 1.2 }, scene);
    panel.material = mats.woodD;
    panel.position.set(0, 1.4, 0);
    panel.parent = dg;
    panel.setPivotPoint(new B.Vector3(horiz ? -0.6 : 0, 0, horiz ? 0 : -0.6));
    panel.isPickable = true;
    panel.metadata = { type: 'door', key, door: d };
    const knob = B.MeshBuilder.CreateBox('dk', { width: 0.07, height: 0.07, depth: 0.07 }, scene);
    knob.material = mats.gold;
    knob.position.set(horiz ? 0.5 : 0.08, 1.1, horiz ? 0.08 : 0.5);
    knob.parent = dg;
    doors.set(key, { closed: d.locked, locked: d.locked, mesh: panel, node: dg, angle: 0, target: d.locked ? 0 : -Math.PI / 2, room: r.id, to: d.to, horiz, key: d.key, desc: d.desc });
  }
}

function generateFurnitureSpots(r) {
  const spots = [];
  if (r.type === 'room' || r.type === 'lux') {
    spots.push(
      { x: r.x + r.w - 1.4, z: r.z + 1.2, ry: 0 },
      { x: r.x + r.w - 1.4, z: r.z + r.d - 1.2, ry: Math.PI },
      { x: r.x + 1.2, z: r.z + 1.0, ry: Math.PI / 2 },
      { x: r.x + 1.2, z: r.z + r.d - 1.0, ry: -Math.PI / 2 },
      { x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 },
      { x: r.x + r.w / 2 + 1.2, z: r.z + r.d / 2, ry: 0 },
      { x: r.x + r.w / 2 - 1.2, z: r.z + 0.6, ry: 0 },
      { x: r.x + 0.6, z: r.z + r.d / 2, ry: Math.PI / 2 }
    );
  } else if (r.type === 'hall') {
    for (let i = 0; i < 6; i++) spots.push({ x: r.x + 1 + (i % 3) * 3.4, z: r.z + 2 + Math.floor(i / 3) * 4, ry: 0 });
    for (let i = 0; i < 5; i++) spots.push({ x: r.x + 2 + i * 4.2, z: r.z + r.d - 2, ry: Math.PI });
    spots.push({ x: r.x + r.w / 2, z: r.z + r.d / 2, ry: 0 }, { x: r.x + 1, z: r.z + 1, ry: 0 });
  } else if (r.type === 'toilet') {
    spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 }, { x: r.x + r.w / 2, z: r.z + r.d - 1, ry: Math.PI }, { x: r.x + 0.6, z: r.z + r.d / 2, ry: Math.PI / 2 });
  } else if (r.type === 'attic') {
    spots.push({ x: r.x + 1, z: r.z + 1, ry: 0 }, { x: r.x + 3, z: r.z + 1, ry: Math.PI }, { x: r.x + 2, z: r.z + 2, ry: 0 });
  } else if (r.type === 'balcony') {
    spots.push({ x: r.x + 2, z: r.z + 2, ry: 0 }, { x: r.x + r.w - 2, z: r.z + 2, ry: Math.PI }, { x: r.x + r.w / 2, z: r.z + 1, ry: 0 });
  } else if (r.type === 'stairs') {
    spots.push({ x: r.x + r.w / 2, z: r.z + 1, ry: 0 }, { x: r.x + 0.6, z: r.z + r.d - 1, ry: Math.PI / 2 });
  }
  return spots;
}

function buildFurniture(B, scene, type, r, parent, x, z, ry, mats, interactables, lights, lootSlots) {
  const g = new B.TransformNode('furn_' + type + '_' + Math.random(), scene);
  g.parent = parent;
  g.position.set(x, 0, z);
  g.rotation.y = ry;

  const f = FURNITURE[type];
  if (!f) return;

  // Создание меша мебели
  const mesh = B.MeshBuilder.CreateBox(type, { width: f.w, height: f.h, depth: f.d }, scene);
  mesh.material = type.includes('wood') ? mats.wood : type.includes('metal') ? mats.metal : mats.woodD;
  mesh.position.set(0, f.h / 2, 0);
  mesh.parent = g;
  if (f.collides) mesh.checkCollisions = true;

  // Лоты (шкафы, сундуки, ящики, вазы)
  if (f.lootable) {
    const locked = Math.random() < 0.2; // 20% закрытые
    const contents = generateLoot();
    lootSlots.push({
      type, x, z, room: r.id, floor: parseInt(r.id[0]),
      mesh, locked, contents, opened: false,
      interact: () => openLoot(lootSlots[lootSlots.length - 1], B, scene, mats)
    });
    mesh.isPickable = true;
    mesh.metadata = { type: 'loot', slot: lootSlots[lootSlots.length - 1] };
    interactables.push(mesh);
  }

  // Освещение (лампы)
  if (f.light) {
    const li = new B.PointLight('lamp_' + Math.random(), new B.Vector3(x, 1.5, z), scene);
    li.diffuse = new B.Color3(1, 0.82, 0.55);
    li.intensity = 1.1;
    li.range = 9;
    lights.push(li);
  }

  // Интерактивные объекты (граммофон, радио, TV)
  if (f.interactive) {
    mesh.isPickable = true;
    mesh.metadata = { type: 'interactive', kind: type };
    interactables.push(mesh);
  }
}

function generateLoot() {
  const roll = Math.random();
  if (roll < LOOT_TYPES.heart.chance) {
    return { type: 'heart', amount: Math.floor(Math.random() * (LOOT_TYPES.heart.amount[1] - LOOT_TYPES.heart.amount[0])) + LOOT_TYPES.heart.amount[0] };
  } else if (roll < LOOT_TYPES.heart.chance + LOOT_TYPES.coin.chance) {
    return { type: 'coin', amount: Math.floor(Math.random() * (LOOT_TYPES.coin.amount[1] - LOOT_TYPES.coin.amount[0])) + LOOT_TYPES.coin.amount[0] };
  } else if (roll < LOOT_TYPES.heart.chance + LOOT_TYPES.coin.chance + LOOT_TYPES.key.chance) {
    return { type: 'key', amount: 1 };
  } else {
    return { type: 'nothing', amount: 0 };
  }
}

function openLoot(slot, B, scene, mats) {
  if (slot.opened) return;
  slot.opened = true;

  // Анимация открытия
  const anim = new B.Animation('open', 'rotation.x', 30, B.Animation.ANIMATIONTYPE_FLOAT, B.Animation.ANIMATIONLOOPMODE_CONSTANT);
  anim.setKeys([{ frame: 0, value: 0 }, { frame: 30, value: -Math.PI / 2 }]);
  slot.mesh.animations = [anim];
  scene.beginAnimation(slot.mesh, 0, 30, false);

  // Выпадение предмета
  if (slot.contents.type !== 'nothing') {
    spawnLootItem(B, scene, mats, slot);
  }
}

function spawnLootItem(B, scene, mats, slot) {
  const { type, amount } = slot.contents;
  const x = slot.x + (Math.random() - 0.5) * 0.6;
  const z = slot.z + (Math.random() - 0.5) * 0.6;
  const y = 2.5;

  if (type === 'heart') {
    const heart = B.MeshBuilder.CreateSphere('heart', { diameter: 0.3, segments: 8 }, scene);
    heart.material = mats.heart;
    heart.position.set(x, y, z);
    heart.physics = { vy: 0, bounces: 0 };
    // Анимация выпадения и отскоков
    animateDrop(heart, B, scene, 3 + Math.random() * 2);
  } else if (type === 'coin') {
    for (let i = 0; i < Math.min(amount, 10); i++) {
      setTimeout(() => {
        const coin = B.MeshBuilder.CreateCylinder('coin', { diameter: 0.22, height: 0.04, tessellation: 14 }, scene);
        coin.material = mats.coin;
        coin.position.set(x + (Math.random() - 0.5) * 0.4, y + i * 0.3, z + (Math.random() - 0.5) * 0.4);
        coin.rotation.x = Math.PI / 2;
        coin.physics = { vy: 0, bounces: 0 };
        animateDrop(coin, B, scene, 0.5);
      }, i * 100);
    }
  } else if (type === 'key') {
    const key = B.MeshBuilder.CreateBox('key', { width: 0.32, height: 0.05, depth: 0.12 }, scene);
    key.material = mats.gold;
    key.position.set(x, y, z);
    key.physics = { vy: 0, bounces: 0 };
    animateDrop(key, B, scene, 1.5);
  }
}

function animateDrop(mesh, B, scene, mass) {
  let vy = 0;
  let bounces = 0;
  const gravity = -9.8;
  const floorY = 0.15;
  const interval = setInterval(() => {
    vy += gravity * 0.016;
    mesh.position.y += vy * 0.016;
    if (mesh.position.y <= floorY) {
      mesh.position.y = floorY;
      vy = -vy * 0.45; // Отскок
      bounces++;
      if (bounces >= 3 + Math.floor(Math.random() * 3)) {
        clearInterval(interval);
        // Вращение
        const spin = setInterval(() => {
          mesh.rotation.y += 0.1;
        }, 16);
        setTimeout(() => clearInterval(spin), 2000);
      }
    }
  }, 16);
}

function generateKeyChain(keys, lootSlots) {
  // Цепочка из 10 ключей
  const keyIds = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10'];
  const rooms = Object.values(MapData.floors).flatMap(f => f.rooms).filter(r => r.type !== 'toilet' && r.type !== 'stairs' && r.type !== 'attic' && r.type !== 'balcony' && r.type !== 'street');
  const shuffled = rooms.sort(() => Math.random() - 0.5).slice(0, 10);

  for (let i = 0; i < 10; i++) {
    const room = shuffled[i];
    const keyId = keyIds[i];
    // Размещаем ключ в случайном лоте комнаты
    const slot = lootSlots.find(s => s.room === room.id && s.contents.type === 'nothing');
    if (slot) {
      slot.contents = { type: 'key', amount: 1, keyId };
      keys.push({ id: keyId, room: room.id, slot });
    }
  }
}

function generateBoos(B, scene, mats) {
  const boos = [];
  const rooms = Object.values(MapData.floors).flatMap(f => f.rooms).filter(r => r.type !== 'toilet' && r.type !== 'stairs' && r.type !== 'attic' && r.type !== 'balcony' && r.type !== 'street');
  const shuffled = rooms.sort(() => Math.random() - 0.5).slice(0, 10);

  for (let i = 0; i < 10; i++) {
    const room = shuffled[i];
    const x = room.x + Math.random() * (room.w - 2) + 1;
    const z = room.z + Math.random() * (room.d - 2) + 1;
    const floor = parseInt(room.id[0]);
    boos.push({ x, z, floor, room: room.id, mesh: null, hp: 50 + Math.random() * 200, state: 'idle' });
  }

  return boos;
}

// ==================== КОЛЛИЗИИ ====================
export function roomAt(x, z, f) {
  const floor = MapData.floors[f];
  if (!floor) return null;
  return floor.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
}

export function collide(x, z, f, doors, lootSlots) {
  const room = roomAt(x, z, f);
  if (!room) return { x, z, hit: true };

  // Проверка дверей
  for (const [, d] of doors) {
    if (d.closed && Math.hypot(d.node.position.x - x, d.node.position.z - z) < 0.95) {
      const r = roomAt(d.node.position.x, d.node.position.z, f);
      if (r) return { x, z, hit: true };
    }
  }

  // Проверка лотов
  for (const slot of lootSlots) {
    if (slot.room !== room.id) continue;
    if (Math.hypot(slot.x - x, slot.z - z) < 0.8) return { x, z, hit: true };
  }

  return { x, z, hit: false };
}

// ==================== СОХРАНЕНИЕ СОСТОЯНИЯ ====================
export class GameState {
  constructor() {
    this.openedLoots = new Set();
    this.collectedCoins = new Set();
    this.collectedKeys = new Set();
    this.collectedHearts = new Set();
    this.capturedBoos = new Set();
    this.openedDoors = new Set();
  }

  save() {
    return {
      openedLoots: [...this.openedLoots],
      collectedCoins: [...this.collectedCoins],
      collectedKeys: [...this.collectedKeys],
      collectedHearts: [...this.collectedHearts],
      capturedBoos: [...this.capturedBoos],
      openedDoors: [...this.openedDoors]
    };
  }

  load(data) {
    this.openedLoots = new Set(data.openedLoots || []);
    this.collectedCoins = new Set(data.collectedCoins || []);
    this.collectedKeys = new Set(data.collectedKeys || []);
    this.collectedHearts = new Set(data.collectedHearts || []);
    this.capturedBoos = new Set(data.capturedBoos || []);
    this.openedDoors = new Set(data.openedDoors || []);
  }
}
