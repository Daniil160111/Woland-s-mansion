// Фон/settings-manager.js
// ============================================================================
// МЕНЕДЖЕР НАСТРОЕК Woland's Mansion
// ----------------------------------------------------------------------------
// • Громкость: кривая volumeToLinear(pct):
//     0..100%   — линейный уровень (100% = 0 dB = «100% телефона»);
//     101..150% — аппаратное усиление +0.12 dB/% (150% = +6 dB ≈ ×2).
//   Множитель ползунка применяется ТОЛЬКО здесь (в шине), а не в каждом play().
//   Базовый уровень обеих шин = 0.8 → при 100% итог 0.8, при 150% итог 1.596.
// • Яркость: minBrightness — нижний порог; base 0..150 линейно → minB..150.
// • Sanitize: только ключи из defaults, enum-whitelist, числовые диапазоны,
//   защита от __proto__/constructor pollution.
// • На каждое действие — свой лог через window.WLogs.
// Публичный API: export const Settings (ES-модуль)
// ============================================================================

const DEFAULTS = Object.freeze({
  masterVolume:    100,       // 0..150
  effectsVolume:   100,       // 0..150
  audioMode:       'dolby',   // 'mono' | 'stereo' | 'dolby'
  dolbyIntensity:  100,       // всегда 100 (зафиксировано)

  brightness:      100,       // 0..150
  minBrightness:   25,        // 0..50

  aspectRatio:     'auto',
  shadows:         'medium',
  realisticLight:  'medium',
  render3D:        'high',
  textureQuality:  'high',
  drawDistance:    'far',

  refreshRate:     60,        // 25..240 (ограничивается WDisplay)
  renderHeight:    720,       // 240..2880 (ограничивается WDisplay)
  flicker:         0          // 0..⌊Гц/25⌋ (ограничивается WDisplay)
});

const ENUMS = Object.freeze({
  audioMode:      ['mono', 'stereo', 'dolby'],
  aspectRatio:    ['auto'],
  shadows:        ['ultra', 'high', 'medium', 'low', 'simple', 'off'],
  realisticLight: ['ultra', 'high', 'medium', 'low'],
  render3D:       ['no_distortion', 'ultra', 'high', 'medium', 'low'],
  textureQuality: ['ultra', 'high', 'medium', 'low'],
  drawDistance:   ['no_simplification', 'far', 'near', 'close']
});

const NUMS = Object.freeze({
  masterVolume:   [0, 150],
  effectsVolume:  [0, 150],
  dolbyIntensity: [100, 100],
  brightness:     [0, 150],
  minBrightness:  [0, 50],
  refreshRate:    [25, 240],
  renderHeight:   [240, 2880],
  flicker:        [0, 12]
});

const CATEGORY_KEYS = Object.freeze({
  audio:      ['masterVolume', 'effectsVolume', 'audioMode', 'dolbyIntensity'],
  brightness: ['brightness', 'minBrightness'],
  graphics:   ['aspectRatio', 'shadows', 'realisticLight', 'render3D', 'textureQuality', 'drawDistance', 'refreshRate', 'renderHeight', 'flicker']
});

const STORAGE_KEY = 'woland_settings';
const POISON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// ---------------------------------------------------------------- утилиты
function clampNum(v, lo, hi) {
  const n = Number(v);
  if (!isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function L(action, message, code, error, level, data) {
  try {
    if (!window.WLogs) return;
    const fn = level === 'error' ? WLogs.error
             : level === 'warn'  ? WLogs.warn
             : level === 'debug' ? WLogs.debug
             : WLogs.info;
    fn.call(WLogs, 'settings-manager', action, message, code, error, data);
  } catch (e) {}
}

// ---------------------------------------------------------------- кривая громкости
function volumeToLinear(pct) {
  const p = clampNum(pct, 0, 150);
  if (p <= 100) return p / 100;
  const db = 0.12 * (p - 100);   // 150% → +6 dB
  return Math.pow(10, db / 20);
}

function volumeToDb(pct) {
  const lin = volumeToLinear(pct);
  return lin > 0 ? +(20 * Math.log10(lin)).toFixed(2) : -Infinity;
}

// ---------------------------------------------------------------- sanitize
function sanitize(raw) {
  const out = {};
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;

  for (const key of Object.keys(DEFAULTS)) {
    if (POISON_KEYS.has(key)) continue;
    const def = DEFAULTS[key];
    const v = src && Object.prototype.hasOwnProperty.call(src, key) ? src[key] : def;

    if (ENUMS[key]) {
      out[key] = ENUMS[key].includes(v) ? v : def;
    } else if (NUMS[key]) {
      out[key] = clampNum(v, NUMS[key][0], NUMS[key][1]);
      if (out[key] !== v && src) {
        L('set-clamp', key + ': ' + JSON.stringify(v) + ' → ' + out[key] + ' (диапазон ' + NUMS[key][0] + '..' + NUMS[key][1] + ')',
          ['clampNum(v, lo, hi)'], null, 'debug');
      }
    } else {
      out[key] = def;
    }
  }

  // удаляем ядовитые ключи если просочились
  for (const bad of POISON_KEYS) {
    if (Object.prototype.hasOwnProperty.call(out, bad)) {
      delete out[bad];
      L('sanitize-proto', 'ключ "' + bad + '" удалён из настроек', ['POISON_KEYS.has(key)', 'delete out[bad]'], null, 'warn');
    }
  }

  // проверяем неизвестные ключи во входных данных
  if (src) {
    for (const k of Object.keys(src)) {
      if (!Object.prototype.hasOwnProperty.call(DEFAULTS, k) && !POISON_KEYS.has(k)) {
        L('sanitize', 'неизвестный ключ "' + k + '" проигнорирован', ['!DEFAULTS.hasOwnProperty(k)'], null, 'debug');
      }
    }
  }

  return out;
}

// ============================================================================
export const Settings = {
  defaults: DEFAULTS,
  current: {},

  // ---------------------------------------------------------------- init
  init() {
    let raw = null;
    let corrupted = false;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        raw = JSON.parse(stored);
        L('init', 'настройки загружены из localStorage', ["localStorage.getItem('" + STORAGE_KEY + "')", 'JSON.parse(stored)']);
      } else {
        L('init-defaults', 'сохранённых настроек нет — используются defaults', ["localStorage.getItem → null"]);
      }
    } catch (e) {
      corrupted = true;
      raw = null;
      L('init-corrupt', 'localStorage повреждён — сброс к defaults', ["JSON.parse(localStorage.getItem(...))"], e, 'warn');
    }

    this.current = sanitize(raw);

    // применяем ограничения дисплея если доступен WDisplay
    if (window.WDisplay) {
      try {
        const cl = WDisplay.clampSettings(this.current);
        this.current.refreshRate = cl.refreshRate;
        this.current.renderHeight = cl.renderHeight;
        this.current.flicker = cl.flicker;
        L('init', 'параметры дисплея ограничены железом: ' + cl.refreshRate + ' Гц / ' + cl.renderHeight + 'p / мерцание ' + cl.flicker,
          ['WDisplay.clampSettings(current)']);
      } catch (e) {
        L('init', 'WDisplay.clampSettings недоступен — значения по умолчанию', ['WDisplay.clampSettings'], e, 'warn');
      }
    }

    this.apply();
    L('init', 'Settings.init() завершён: masterVol=' + this.current.masterVolume +
      ', effectsVol=' + this.current.effectsVolume + ', audioMode=' + this.current.audioMode +
      ', brightness=' + this.current.brightness + ', renderH=' + this.current.renderHeight +
      ', hz=' + this.current.refreshRate,
      ['this.current = sanitize(raw)', 'this.apply()']);
  },

  // ---------------------------------------------------------------- set
  set(key, value) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) {
      L('set-reject', 'неизвестный ключ "' + key + '" отклонён', ['DEFAULTS.hasOwnProperty(key)'], null, 'warn');
      return;
    }
    if (POISON_KEYS.has(key)) {
      L('set-reject', 'ядовитый ключ "' + key + '" отклонён', ['POISON_KEYS.has(key)'], null, 'error');
      return;
    }

    const patch = Object.assign({}, this.current);
    patch[key] = value;
    const prev = this.current[key];
    this.current = sanitize(patch);

    // доп. ограничение дисплеем для графических ключей
    if (window.WDisplay && ['refreshRate', 'renderHeight', 'flicker'].includes(key)) {
      try {
        const cl = WDisplay.clampSettings(this.current);
        this.current.refreshRate = cl.refreshRate;
        this.current.renderHeight = cl.renderHeight;
        this.current.flicker = cl.flicker;
      } catch (e) {}
    }

    this.apply();
    L('set', key + ': ' + JSON.stringify(prev) + ' → ' + JSON.stringify(this.current[key]),
      ['patch[key] = value', 'this.current = sanitize(patch)', 'this.apply()']);
  },

  // ---------------------------------------------------------------- save
  save() {
    try {
      const json = JSON.stringify(this.current);
      localStorage.setItem(STORAGE_KEY, json);
      L('save', 'настройки сохранены (' + json.length + ' байт)', ["localStorage.setItem('" + STORAGE_KEY + "', json)"]);
    } catch (e) {
      L('save-fail', 'не удалось сохранить в localStorage', ["localStorage.setItem(...)"], e, 'error');
      if (window.WError) WError.runtime('localStorage save failed', e);
    }
  },

  // ---------------------------------------------------------------- reset
  reset() {
    this.current = sanitize(null);
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    this.apply();
    L('reset', 'все настройки сброшены к заводским', ['this.current = sanitize(null)', "localStorage.removeItem('" + STORAGE_KEY + "')", 'this.apply()']);
  },

  // ---------------------------------------------------------------- resetCategory
  resetCategory(category) {
    const keys = CATEGORY_KEYS[category];
    if (!keys) {
      L('reset-category', 'неизвестная категория "' + category + '"', ['CATEGORY_KEYS[category]'], null, 'warn');
      return;
    }
    const patch = Object.assign({}, this.current);
    keys.forEach(k => { patch[k] = DEFAULTS[k]; });
    this.current = sanitize(patch);

    if (window.WDisplay && category === 'graphics') {
      try {
        const cl = WDisplay.clampSettings(this.current);
        this.current.refreshRate = cl.refreshRate;
        this.current.renderHeight = cl.renderHeight;
        this.current.flicker = cl.flicker;
      } catch (e) {}
    }

    this.save();
    this.apply();
    L('reset-category', 'категория "' + category + '" сброшена (' + keys.length + ' ключей: ' + keys.join(', ') + ')',
      ['CATEGORY_KEYS[category].forEach(k => patch[k] = DEFAULTS[k])', 'sanitize(patch)', 'save()', 'apply()']);
  },

  // ---------------------------------------------------------------- apply
  apply() {
    // 1) Яркость
    const minB = clampNum(this.current.minBrightness, 0, 50);
    const base = clampNum(this.current.brightness, 0, 150);
    const effective = minB + (base / 150) * (150 - minB);
    let bright = effective / 100;

    // мерцание (если WDisplay доступен)
    if (window.WDisplay && WDisplay.flickerFactor) {
      try { bright *= WDisplay.flickerFactor(this.current.flicker, this.current.refreshRate); } catch (e) {}
    }

    document.body.style.filter = 'brightness(' + bright.toFixed(4) + ')';
    L('apply-brightness', 'filter=brightness(' + bright.toFixed(4) + ') [base=' + base + ', min=' + minB + ', eff=' + effective.toFixed(1) + ']',
      ['effective = minB + (base/150)*(150-minB)', 'document.body.style.filter = brightness(...)'], null, 'debug');

    // 2) Звук
    if (window.SoundsEngine) {
      const BASE_MUSIC = 0.8;
      const BASE_EFFECTS = 0.8;
      const mL = volumeToLinear(this.current.masterVolume);
      const eL = volumeToLinear(this.current.effectsVolume);
      const mBus = BASE_MUSIC * mL;
      const eBus = BASE_EFFECTS * eL;

      window.SoundsEngine.setMasterVolume('music', mBus);
      window.SoundsEngine.setMasterVolume('effects', eBus);

      L('apply-volume', 'music bus=' + mBus.toFixed(4) + ' (slider ' + this.current.masterVolume + '% → ×' + mL.toFixed(4) +
        ', ' + volumeToDb(this.current.masterVolume) + ' dB), effects bus=' + eBus.toFixed(4) +
        ' (slider ' + this.current.effectsVolume + '% → ×' + eL.toFixed(4) + ', ' + volumeToDb(this.current.effectsVolume) + ' dB)',
        ['volumeToLinear(masterVolume)', 'volumeToLinear(effectsVolume)', 'SoundsEngine.setMasterVolume(bus, BASE*linear)'],
        null, 'debug', { musicBus: +mBus.toFixed(4), effectsBus: +eBus.toFixed(4), musicLin: +mL.toFixed(4), effectsLin: +eL.toFixed(4) });

      // аудио-режим
      const mode = this.current.audioMode;
      if (mode === 'dolby') window.SoundsEngine.setAudioMode('surround');
      else if (mode === 'mono') window.SoundsEngine.setAudioMode('mono');
      else window.SoundsEngine.setAudioMode('stereo');
      L('apply-mode', 'аудио-режим: ' + mode + ' → SoundsEngine.' + (mode === 'dolby' ? 'surround' : mode),
        ['SoundsEngine.setAudioMode(mode)'], null, 'debug');

      // dolby intensity
      if (window.SoundsEngine.setDolbyIntensity) {
        window.SoundsEngine.setDolbyIntensity(this.current.dolbyIntensity);
        L('apply-dolby', 'Dolby intensity = ' + this.current.dolbyIntensity,
          ['SoundsEngine.setDolbyIntensity(100)'], null, 'debug');
      }
    }

    // 3) Дисплей
    if (window.WDisplay && WDisplay.setTargets) {
      try {
        WDisplay.setTargets(this.current);
        L('apply-display', 'WDisplay.setTargets: hz=' + this.current.refreshRate +
          ', renderH=' + this.current.renderHeight + ', flicker=' + this.current.flicker,
          ['WDisplay.setTargets(current)'], null, 'debug');
      } catch (e) {
        L('apply-display', 'WDisplay.setTargets ошибка', ['WDisplay.setTargets(current)'], e, 'warn');
      }
    }

    L('apply', 'Settings.apply() завершён', ['apply()']);
  },

  // ---------------------------------------------------------------- геттеры кривой (для блоков)
  volumeToLinear: volumeToLinear,
  volumeToDb: volumeToDb,

  // ---------------------------------------------------------------- сервис
  getCategoryKeys(category) { return CATEGORY_KEYS[category] || null; },
  getDefaults() { return Object.assign({}, DEFAULTS); },
  getCurrent() { return Object.assign({}, this.current); },

  stats() {
    return {
      current: Object.assign({}, this.current),
      defaults: Object.assign({}, DEFAULTS),
      dirty: false,  // вычисляется в settings.js через _snapEq
      volumeCurve: {
        at0:   volumeToLinear(0),
        at50:  volumeToLinear(50),
        at100: volumeToLinear(100),
        at125: volumeToLinear(125),
        at150: volumeToLinear(150)
      }
    };
  }
};
