// Фон/settings-manager.js
// ============================================================================
// МЕНЕДЖЕР НАСТРОЕК Woland's Mansion — ПОЛНАЯ ВЕРСИЯ (единый звук STEREO).
// ----------------------------------------------------------------------------
// • Звуковой профиль ОДИН: audioMode = 'stereo' (оригинальный звук).
//   Профилей mono/dolby нет: ключ сохранён для совместимости и всегда
//   принудительно нормализуется в 'stereo' (старые сохранения мигрируют).
// • bases: music 0.85 / effects 1.25 — ТЕ ЖЕ значения используют
//   Блоки/menu.js и Блоки/settings.js (Settings.bases), чтобы шины совпадали.
// • effectsVolume по умолчанию 115 (новый уровень эффектов).
// ----------------------------------------------------------------------------
// СЕССИОННАЯ СЕМАНТИКА (главное исправление):
//   set()  = живое превью БЕЗ записи в localStorage;
//   save() = фиксация (кнопка «Сохранить»);
//   restore(snapshot) / snapshot() = откат изменений сеанса;
//   reset()/resetCategory() = явные действия пользователя → сразу сохраняют.
//   Раньше set() вызывал save() — настройки фиксировались мгновенно, и выход
//   «без сохранения» уже не мог откатить изменения.
// ----------------------------------------------------------------------------
// • Громкость: 0..100% линейно (100% = 0 dB), 101..150% — усиление +0.12 dB/%
//   (150% = +6 dB ≈ ×1.995). Множитель ползунка живёт ТОЛЬКО в шине.
// • Яркость: minBrightness — нижний порог; base 0..150 → minB..150;
//   сверху применяется мерцание WDisplay.flickerFactor.
// • Sanitize: whitelist ключей, enum-списки, числовые диапазоны, защита от
//   __proto__/constructor/prototype, лог каждого отклонения.
// • apply() полностью защищён try/catch: отсутствие/падение SoundsEngine или
//   WDisplay больше не роняет загрузку и не оставляет белый экран.
// Публичный API: export const Settings (+ window.Settings)
// ============================================================================

const DEFAULTS = Object.freeze({
    masterVolume:    100,       // 0..150
    effectsVolume:   115,       // 0..150 — повышенный уровень эффектов
    audioMode:       'stereo',  // единый профиль (всегда stereo)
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
    flicker:         0          // 0..12 (ограничивается WDisplay)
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
    audio:      ['masterVolume', 'effectsVolume', 'audioMode'],
    brightness: ['brightness', 'minBrightness'],
    graphics:   ['aspectRatio', 'shadows', 'realisticLight', 'render3D', 'textureQuality', 'drawDistance', 'refreshRate', 'renderHeight', 'flicker']
});

const DISPLAY_KEYS = Object.freeze(['refreshRate', 'renderHeight', 'flicker']);

const BASE_MUSIC = 0.85;
const BASE_EFFECTS = 1.25;
const STORAGE_KEY = 'woland_settings';
const POISON_KEYS = new Set(['__proto__', 'proto', 'constructor', 'prototype']);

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
            : level === 'warn' ? WLogs.warn
            : level === 'debug' ? WLogs.debug
            : WLogs.info;
        fn.call(WLogs, 'settings-manager', action, message, code, error, data);
    } catch (e) {}
}

// ---------------------------------------------------------------- кривая громкости
function volumeToLinear(pct) {
    const p = clampNum(pct, 0, 150);
    if (p <= 100) return p / 100;
    const db = 0.12 * (p - 100);          // 150% → +6 dB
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
        const has = src && Object.prototype.hasOwnProperty.call(src, key);
        const v = has ? src[key] : def;

        if (ENUMS[key]) {
            out[key] = ENUMS[key].includes(v) ? v : def;
            if (has && out[key] !== v) {
                L('sanitize-enum', key + ': ' + JSON.stringify(v) + ' → ' + JSON.stringify(out[key]),
                    ['ENUMS[key].includes(v)'], null, 'debug');
            }
        } else if (NUMS[key]) {
            out[key] = clampNum(v, NUMS[key][0], NUMS[key][1]);
            if (has && out[key] !== v) {
                L('set-clamp', key + ': ' + JSON.stringify(v) + ' → ' + out[key] +
                    ' (диапазон ' + NUMS[key][0] + '..' + NUMS[key][1] + ')',
                    ['clampNum(v, lo, hi)'], null, 'debug');
            }
        } else {
            out[key] = def;
        }
    }

    // единый звуковой профиль: любые старые значения ('mono'/'dolby') → 'stereo'
    if (out.audioMode !== 'stereo') {
        L('sanitize-mode', 'audioMode ' + JSON.stringify(out.audioMode) + ' → "stereo" (единый профиль)',
            ['out.audioMode = stereo'], null, 'debug');
    }
    out.audioMode = 'stereo';

    for (const bad of POISON_KEYS) {
        if (Object.prototype.hasOwnProperty.call(out, bad)) {
            delete out[bad];
            L('sanitize-proto', 'ключ "' + bad + '" удалён из настроек', ['delete out[bad]'], null, 'warn');
        }
    }

    if (src) {
        for (const k of Object.keys(src)) {
            if (!Object.prototype.hasOwnProperty.call(DEFAULTS, k) && !POISON_KEYS.has(k)) {
                L('sanitize', 'неизвестный ключ "' + k + '" проигнорирован',
                    ['!DEFAULTS.hasOwnProperty(k)'], null, 'debug');
            }
        }
    }
    return out;
}

function clampDisplay(obj) {
    if (!window.WDisplay || !WDisplay.clampSettings) return obj;
    try {
        const cl = WDisplay.clampSettings(obj);
        obj.refreshRate = cl.refreshRate;
        obj.renderHeight = cl.renderHeight;
        obj.flicker = cl.flicker;
    } catch (e) {
        L('display-clamp', 'WDisplay.clampSettings недоступен', ['WDisplay.clampSettings(current)'], e, 'warn');
    }
    return obj;
}

// ============================================================================
export const Settings = {
    defaults: DEFAULTS,
    current: sanitize(null),
    bases: Object.freeze({ music: BASE_MUSIC, effects: BASE_EFFECTS }),

    // ---------------------------------------------------------------- init
    init() {
        let raw = null;
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                raw = JSON.parse(stored);
                L('init', 'настройки загружены из localStorage',
                    ["localStorage.getItem('" + STORAGE_KEY + "')", 'JSON.parse(stored)']);
            } else {
                L('init-defaults', 'сохранённых настроек нет — используются defaults',
                    ['localStorage.getItem → null']);
            }
        } catch (e) {
            raw = null;
            L('init-corrupt', 'localStorage повреждён — сброс к defaults',
                ['JSON.parse(localStorage.getItem(...))'], e, 'warn');
        }

        this.current = clampDisplay(sanitize(raw));
        this.apply();

        L('init', 'Settings.init() завершён: masterVol=' + this.current.masterVolume +
            ', effectsVol=' + this.current.effectsVolume + ', audioMode=stereo' +
            ', brightness=' + this.current.brightness + ', minB=' + this.current.minBrightness +
            ', renderH=' + this.current.renderHeight + ', hz=' + this.current.refreshRate,
            ['this.current = sanitize(raw)', 'clampDisplay()', 'this.apply()']);
    },

    // ---------------------------------------------------------------- set
    // ★ ЖИВОЕ ПРЕВЬЮ БЕЗ АВТОСОХРАНЕНИЯ ★
    set(key, value) {
        if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) {
            L('set-reject', 'неизвестный ключ "' + key + '" отклонён',
                ['DEFAULTS.hasOwnProperty(key)'], null, 'warn');
            return;
        }
        if (POISON_KEYS.has(key)) {
            L('set-reject', 'ядовитый ключ "' + key + '" отклонён',
                ['POISON_KEYS.has(key)'], null, 'error');
            return;
        }

        const prev = this.current[key];
        const patch = Object.assign({}, this.current);
        patch[key] = value;
        this.current = sanitize(patch);
        if (DISPLAY_KEYS.includes(key)) this.current = clampDisplay(this.current);

        this.apply();
        L('set', key + ': ' + JSON.stringify(prev) + ' → ' + JSON.stringify(this.current[key]) + ' (превью, не сохранено)',
            ['patch[key] = value', 'this.current = sanitize(patch)', 'this.apply()']);
    },

    // ---------------------------------------------------------------- save
    save() {
        try {
            const clean = sanitize(this.current);
            this.current = clean;
            const json = JSON.stringify(clean);
            localStorage.setItem(STORAGE_KEY, json);
            L('save', 'настройки сохранены (' + json.length + ' байт)',
                ["localStorage.setItem('" + STORAGE_KEY + "', json)"]);
            return true;
        } catch (e) {
            L('save-fail', 'не удалось сохранить в localStorage', ['localStorage.setItem(...)'], e, 'error');
            if (window.WError?.runtime) WError.runtime('localStorage save failed', e);
            return false;
        }
    },

    // ---------------------------------------------------------------- снимок сеанса
    snapshot() { return Object.assign({}, this.current); },

    restore(snap) {
        this.current = clampDisplay(sanitize(snap || null));
        this.apply();
        L('restore', 'изменения сеанса отменены (откат к снимку)',
            ['this.current = sanitize(snap)', 'this.apply()']);
    },

    isDirty(snap) {
        const a = snap || {}, b = this.current || {};
        for (const k in b) if (a[k] !== b[k]) return true;
        for (const k in a) if (a[k] !== b[k]) return true;
        return false;
    },

    // ---------------------------------------------------------------- reset
    reset() {
        this.current = clampDisplay(sanitize(null));
        this.apply();
        this.save();
        L('reset', 'все настройки сброшены к рекомендуемым',
            ['this.current = sanitize(null)', 'apply()', 'save()']);
    },

    resetCategory(category) {
        const keys = CATEGORY_KEYS[category];
        if (!keys) {
            L('reset-category', 'неизвестная категория "' + category + '"',
                ['CATEGORY_KEYS[category]'], null, 'warn');
            return;
        }
        const patch = Object.assign({}, this.current);
        keys.forEach(k => { patch[k] = DEFAULTS[k]; });
        this.current = sanitize(patch);
        if (category === 'graphics') this.current = clampDisplay(this.current);
        this.apply();
        this.save();
        L('reset-category', 'категория "' + category + '" сброшена (' + keys.length + ' ключей: ' + keys.join(', ') + ')',
            ['CATEGORY_KEYS[category].forEach(k => patch[k] = DEFAULTS[k])', 'sanitize(patch)', 'apply()', 'save()']);
    },

    // ---------------------------------------------------------------- apply
    apply() {
        // 1) Яркость
        const minB = clampNum(this.current.minBrightness, 0, 50);
        const base = clampNum(this.current.brightness, 0, 150);
        const effective = minB + (base / 150) * (150 - minB);
        let bright = effective / 100;
        if (window.WDisplay && WDisplay.flickerFactor) {
            try { bright *= WDisplay.flickerFactor(this.current.flicker, this.current.refreshRate); } catch (e) {}
        }
        try {
            if (document.body) document.body.style.filter = 'brightness(' + bright.toFixed(4) + ')';
        } catch (e) {}
        L('apply-brightness', 'filter=brightness(' + bright.toFixed(4) + ') [base=' + base + ', min=' + minB + ', eff=' + effective.toFixed(1) + ']',
            ['effective = minB + (base/150)*(150-minB)', 'document.body.style.filter'], null, 'debug');

        // 2) Звук — единый профиль stereo, множитель только в шине
        const e = window.SoundsEngine;
        if (e) {
            const mL = volumeToLinear(this.current.masterVolume);
            const eL = volumeToLinear(this.current.effectsVolume);
            const mBus = BASE_MUSIC * mL;
            const eBus = BASE_EFFECTS * eL;
            try {
                if (e.setAudioMode) e.setAudioMode('stereo');
                e.setMasterVolume('music', mBus);
                e.setMasterVolume('effects', eBus);
                if (e.setDolbyIntensity) e.setDolbyIntensity(100);   // совместимая заглушка
            } catch (err) {
                L('apply-volume', 'SoundsEngine недоступен/ошибка', ['setMasterVolume'], err, 'warn');
            }
            L('apply-volume', 'music bus=' + mBus.toFixed(4) + ' (slider ' + this.current.masterVolume + '% → ×' + mL.toFixed(4) +
                ', ' + volumeToDb(this.current.masterVolume) + ' dB), effects bus=' + eBus.toFixed(4) +
                ' (slider ' + this.current.effectsVolume + '% → ×' + eL.toFixed(4) + ', ' + volumeToDb(this.current.effectsVolume) + ' dB)',
                ['volumeToLinear(...)', 'SoundsEngine.setMasterVolume(bus, BASE*linear)'], null, 'debug',
                { musicBus: +mBus.toFixed(4), effectsBus: +eBus.toFixed(4), musicLin: +mL.toFixed(4), effectsLin: +eL.toFixed(4) });
            L('apply-mode', 'аудио-профиль: stereo (единый)', ["SoundsEngine.setAudioMode('stereo')"], null, 'debug');
        }

        // 3) Дисплей
        if (window.WDisplay && WDisplay.setTargets) {
            try {
                WDisplay.setTargets(this.current);
                L('apply-display', 'WDisplay.setTargets: hz=' + this.current.refreshRate +
                    ', renderH=' + this.current.renderHeight + ', flicker=' + this.current.flicker,
                    ['WDisplay.setTargets(current)'], null, 'debug');
            } catch (err) {
                L('apply-display', 'WDisplay.setTargets ошибка', ['WDisplay.setTargets(current)'], err, 'warn');
            }
        }
        L('apply', 'Settings.apply() завершён', ['apply()']);
    },

    // ---------------------------------------------------------------- геттеры
    volumeToLinear,
    volumeToDb,
    getCategoryKeys(category) { return CATEGORY_KEYS[category] || null; },
    getDefaults() { return Object.assign({}, DEFAULTS); },
    getCurrent() { return Object.assign({}, this.current); },
    getBases() { return { music: BASE_MUSIC, effects: BASE_EFFECTS }; },

    stats() {
        return {
            current: Object.assign({}, this.current),
            defaults: Object.assign({}, DEFAULTS),
            bases: { music: BASE_MUSIC, effects: BASE_EFFECTS },
            audioProfile: 'stereo',
            volumeCurve: {
                at0: volumeToLinear(0),
                at50: volumeToLinear(50),
                at100: volumeToLinear(100),
                at115: volumeToLinear(115),
                at125: volumeToLinear(125),
                at150: volumeToLinear(150)
            }
        };
    }
};

window.Settings = Settings;
