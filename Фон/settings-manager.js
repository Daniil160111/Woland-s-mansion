// Фон/settings-manager.js
// ============================================================================
// МЕНЕДЖЕР НАСТРОЕК Woland's Mansion
// ============================================================================

const DEFAULTS = Object.freeze({
  masterVolume:    100,       // 0..150
  effectsVolume:   115,       // 0..150 (повышенный уровень эффектов по умолчанию)
  audioMode:       'stereo',  // всегда stereo

  brightness:      100,       // 0..150
  minBrightness:   25,        // 0..50

  aspectRatio:     'auto',
  shadows:         'medium',
  realisticLight:  'medium',
  render3D:        'high',
  textureQuality:  'high',
  drawDistance:    'far',

  refreshRate:     60,        // 25..240
  renderHeight:    720,       // 240..2880
  flicker:         0          // 0..12
});

const ENUMS = Object.freeze({
  audioMode:      ['stereo'],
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
  brightness:     [0, 150],
  minBrightness:  [0, 50],
  refreshRate:    [25, 240],
  renderHeight:   [240, 2880],
  flicker:        [0, 12]
});

const CATEGORY_KEYS = Object.freeze({
  audio:      ['masterVolume', 'effectsVolume'],
  brightness: ['brightness', 'minBrightness'],
  graphics:   ['aspectRatio', 'shadows', 'realisticLight', 'render3D', 'textureQuality', 'drawDistance', 'refreshRate', 'renderHeight', 'flicker']
});

const STORAGE_KEY = 'woland_settings';
const POISON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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

function volumeToLinear(pct) {
  const p = clampNum(pct, 0, 150);
  if (p <= 100) return p / 100;
  const db = 0.12 * (p - 100);
  return Math.pow(10, db / 20);
}

function volumeToDb(pct) {
  const lin = volumeToLinear(pct);
  return lin > 0 ? +(20 * Math.log10(lin)).toFixed(2) : -Infinity;
}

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
    } else {
      out[key] = def;
    }
  }
  out.audioMode = 'stereo';
  return out;
}

export const Settings = {
  defaults: DEFAULTS,
  current: sanitize(null),

  init() {
    let raw = null;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        raw = JSON.parse(stored);
        L('init', 'настройки загружены из localStorage', ["localStorage.getItem('" + STORAGE_KEY + "')"]);
      } else {
        L('init-defaults', 'сохранённых настроек нет — используются defaults', ['localStorage.getItem → null']);
      }
    } catch (e) {
      raw = null;
      L('init-corrupt', 'localStorage повреждён — сброс к defaults', ['JSON.parse'], e, 'warn');
    }

    this.current = sanitize(raw);

    if (window.WDisplay) {
      try {
        const cl = WDisplay.clampSettings(this.current);
        this.current.refreshRate = cl.refreshRate;
        this.current.renderHeight = cl.renderHeight;
        this.current.flicker = cl.flicker;
      } catch (e) {}
    }

    this.apply();
    L('init', 'Settings.init() завершён: masterVol=' + this.current.masterVolume +
      ', effectsVol=' + this.current.effectsVolume + ', brightness=' + this.current.brightness,
      ['this.current = sanitize(raw)', 'this.apply()']);
  },

  set(key, value) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) return;
    if (POISON_KEYS.has(key)) return;

    const patch = Object.assign({}, this.current);
    patch[key] = value;
    this.current = sanitize(patch);

    if (window.WDisplay && ['refreshRate', 'renderHeight', 'flicker'].includes(key)) {
      try {
        const cl = WDisplay.clampSettings(this.current);
        this.current.refreshRate = cl.refreshRate;
        this.current.renderHeight = cl.renderHeight;
        this.current.flicker = cl.flicker;
      } catch (e) {}
    }

    this.apply();
    this.save();
  },

  save() {
    try {
      const clean = sanitize(this.current);
      this.current = clean;
      const json = JSON.stringify(clean);
      localStorage.setItem(STORAGE_KEY, json);
      L('save', 'настройки сохранены (' + json.length + ' байт)', ["localStorage.setItem('" + STORAGE_KEY + "', json)"]);
      return true;
    } catch (e) {
      L('save-fail', 'не удалось сохранить в localStorage', ['localStorage.setItem'], e, 'error');
      return false;
    }
  },

  reset() {
    this.current = sanitize(null);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current)); } catch (e) {}
    this.apply();
    L('reset', 'все настройки сброшены к рекомендуемым', ['this.current = sanitize(null)', 'save()', 'this.apply()']);
  },

  resetCategory(category) {
    const keys = CATEGORY_KEYS[category];
    if (!keys) return;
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
  },

  apply() {
    const minB = clampNum(this.current.minBrightness, 0, 50);
    const base = clampNum(this.current.brightness, 0, 150);
    const effective = minB + (base / 150) * (150 - minB);
    let bright = effective / 100;

    if (window.WDisplay && WDisplay.flickerFactor) {
      try { bright *= WDisplay.flickerFactor(this.current.flicker, this.current.refreshRate); } catch (e) {}
    }

    document.body.style.filter = 'brightness(' + bright.toFixed(4) + ')';

    if (window.SoundsEngine) {
      const BASE_MUSIC = 0.85;
      const BASE_EFFECTS = 1.25;
      const mBus = BASE_MUSIC * volumeToLinear(this.current.masterVolume);
      const eBus = BASE_EFFECTS * volumeToLinear(this.current.effectsVolume);

      window.SoundsEngine.setAudioMode('stereo');
      window.SoundsEngine.setMasterVolume('music', mBus);
      window.SoundsEngine.setMasterVolume('effects', eBus);
    }

    if (window.WDisplay && WDisplay.setTargets) {
      try { WDisplay.setTargets(this.current); } catch (e) {}
    }
  },

  volumeToLinear,
  volumeToDb,
  getCategoryKeys(category) { return CATEGORY_KEYS[category] || null; },
  getDefaults() { return Object.assign({}, DEFAULTS); },
  getCurrent() { return Object.assign({}, this.current); },

  stats() {
    return {
      current: Object.assign({}, this.current),
      defaults: Object.assign({}, DEFAULTS),
      dirty: false,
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
