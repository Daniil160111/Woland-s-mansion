// Блоки/menu.js
// ============================================================================
// Woland's Mansion — Главное меню. ПОЛНАЯ ВЕРСИЯ.
// ----------------------------------------------------------------------------
// ЛОГОТИП (как в рабочем старом menu):
//   • Появление «гармошкой»: transform-origin: BOTTOM CENTER, scaleY(0)→(1).
//     Нижняя кромка стоит, наверх едет только верхняя. Без выездов/масок.
//   • Титул ↔ меню: езда слота (top 45% → -9vh) + равномерный scale 1→1.4.
//   • Растяжение НЕ перезапускается при возврате — логотип остаётся развёрнутым.
//   • Свечение ×2 (1.2 / 2.4 / 4.8 px) + альфа-ключ для тёмной подложки.
// ----------------------------------------------------------------------------
// ТАЙМИНГИ (как в рабочем старом menu):
//   0.00 c — вуаль уходит (БЕЛАЯ из index / ЧЁРНАЯ из блока), фон+подвал;
//   0.70 c — гармошка снизу вверх + музыка меню;
//   1.50 c — «Нажмите на экран!» + вибрация [45, 90, 45] + разблокировка сенсора.
// ----------------------------------------------------------------------------
// КНОПКИ (Luigi's Mansion 2 HD):
//   • Покой: тёмно-фиолетовая плашка 90% прозрачности, светло-фиолетовая обводка.
//   • Наведение/выбор: белый фон, тёмный текст, прозрачно-белая обводка 40%,
//     жёлтые L-скобки [ ] по углам.
//   • Наклон в шахматном порядке: у нечётных правая сторона выше, у чётных — левая.
//   • Мультиплеера нет: «Играть» → сразу «История / ENDLESS».
//   • Кнопки подняты (margin-top 20vh) — не впритык к «Титульному экрану».
// ----------------------------------------------------------------------------
// • Кнопки не нажимаются во время анимаций (disabled + _animLock).
// • Шина эффектов не приглушается duck'ом — громкость кнопок оригинальная.
// • Несуществующий блок → WError.blockLoad, меню не восстанавливается.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const MENU_BG = './Текстуры/Меню/Фон.jpg';
const MENU_LIGHTNING = './Текстуры/Меню/Фон-молния.jpg';
const MENU_LOGO = './Текстуры/Меню/Название.jpg';

const T_INTRO = 1500;
const T_LOGO = 700;
const T_READY = 1500;
const T_TRAVEL = 1500;

const BTN_IN_MS = 500;
const BTN_IN_STEP = 100;
const BTN_OUT_MS = 400;
const BTN_OUT_STEP = 50;

// thunder / lightning_fx удалены из репозитория — гром из Гроза1..9
const THUNDER_SOUNDS = [
    'storm_1', 'storm_2', 'storm_3', 'storm_4', 'storm_5',
    'storm_6', 'storm_7', 'storm_8', 'storm_9'
];

// свечение ×2: 1.2 / 2.4 / 4.8 px
const GLOW = [
    'drop-shadow(0 0 1.2px rgba(255,255,255,1))',
    'drop-shadow(0 0 2.4px rgba(255,255,255,.75))',
    'drop-shadow(0 0 4.8px rgba(226,244,255,.45))'
].join(' ');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const L = (a, m, c, e, lv) => {
    try {
        if (!window.WLogs) return;
        (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)('menu', a, m, c, e);
    } catch (x) {}
};

export const Menu = {
    isMounted: false,
    lightningTimeout: null,
    currentState: 'title',
    isTransitioning: false,
    currentScreen: 'main',
    gameMode: null,
    duck: 1,
    _titleReady: false,
    _animLock: 0,
    _musicSource: null,
    _musicMode: null,
    _musicFade: null,
    _timers: [],
    _vis: null,
    _key: null,

    // ★ мультиплеера нет: play → сразу экран type ★
    buttonsConfig: {
        main: [
            { id: 'btn-play', text: 'Играть', action: 'goto-type', sound: 'btn_click' },
            { id: 'btn-settings', text: 'Настройки', action: 'module-settings', sound: 'btn_click' },
            { id: 'btn-about', text: 'Об игре', action: 'module-about', sound: 'btn_click' }
        ],
        type: [
            { id: 'btn-story', text: 'История', action: 'start-story', sound: 'transition' },
            { id: 'btn-endless', text: "Woland's Mansion ENDLESS", action: 'start-endless', sound: 'transition' },
            { id: 'btn-back-type', text: 'Назад', action: 'back-main', sound: 'btn_back' }
        ]
    },

    // ---------- громкость: кривая менеджера, базы шин ----------
    _lin(pct) {
        if (Settings.volumeToLinear) return Settings.volumeToLinear(pct);
        const p = Math.max(0, Math.min(150, Number(pct) || 0));
        return p <= 100 ? p / 100 : Math.pow(10, 0.12 * (p - 100) / 20);
    },
    _baseMusic() { const b = Settings.bases && Settings.bases.music; return typeof b === 'number' ? b : 0.85; },
    _baseEffects() { const b = Settings.bases && Settings.bases.effects; return typeof b === 'number' ? b : 1.25; },
    getMusicVolume(base = 1.0) { return base * this._lin(Settings.current.masterVolume ?? 100); },
    getEffectsVolume(base = 1.0) { return base * this._lin(Settings.current.effectsVolume ?? 115); },
    _busMusic() { return this._baseMusic() * this._lin(Settings.current.masterVolume ?? 100) * (this.duck ?? 1); },
    _busEffects() { return this._baseEffects() * this._lin(Settings.current.effectsVolume ?? 115); },

    _vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} },

    _later(fn, ms) {
        const t = setTimeout(() => { try { fn(); } catch (e) {} }, ms);
        this._timers.push(t);
        return t;
    },
    _clearTimers() {
        this._timers.forEach(t => { clearTimeout(t); clearInterval(t); });
        this._timers = [];
        if (this.lightningTimeout) { clearTimeout(this.lightningTimeout); this.lightningTimeout = null; }
        if (this._musicFade) { clearInterval(this._musicFade); this._musicFade = null; }
        if (this._vis) { document.removeEventListener('visibilitychange', this._vis); this._vis = null; }
        if (this._key) { document.removeEventListener('keydown', this._key); this._key = null; }
    },

    _engine() {
        const e = window.SoundsEngine;
        if (!e) return null;
        try { e.init(); } catch (x) {}
        return e;
    },

    // UI-звук: полная шина эффектов (без duck)
    _sfx(id, opts = {}) {
        const e = window.SoundsEngine;
        if (!e || !id) return null;
        try { e.setMasterVolume('effects', this._busEffects()); } catch (x) {}
        try { return e.play(id, Object.assign({ type: 'effects', volume: 1 }, opts)); } catch (x) { return null; }
    },

    _fadeBuses(mTo, eTo, steps = 14) {
        const e = window.SoundsEngine;
        if (!e) return;
        const mFrom = e.volumes?.music ?? mTo;
        const eFrom = e.volumes?.effects ?? eTo;
        let k = 0;
        const id = setInterval(() => {
            k = Math.min(1, k + 1 / steps);
            const q = 1 - Math.pow(1 - k, 3);
            try {
                e.setMasterVolume('music', mFrom + (mTo - mFrom) * q);
                e.setMasterVolume('effects', eFrom + (eTo - eFrom) * q);
            } catch (x) {}
            if (k >= 1) clearInterval(id);
        }, 50);
        this._timers.push(id);
    },

    _stopOtherMusic() {
        const e = window.SoundsEngine;
        if (!e?.activeSounds) return;
        let n = 0;
        e.activeSounds.forEach(s => {
            try {
                const rec = e._chains?.get?.(s);
                if (rec && rec.type === 'music' && rec.id !== 'menu_theme') { e.stop(s); n++; }
            } catch (x) {}
        });
        if (n) L('stop-other-music', 'чужих источников остановлено: ' + n, ['_stopOtherMusic()']);
    },

    // ---------- музыка меню: перезапуск после stopAll / смены режима ----------
    _ensureMusic(delayMs = 0) {
        const run = () => {
            if (!this.isMounted) return;
            const e = this._engine();
            if (!e) { this._later(run, 150); return; }
            if (!e.loadedBuffers || !e.loadedBuffers['menu_theme']) { this._later(run, 120); return; }
            const mode = Settings.current.audioMode || 'stereo';
            if (this._musicSource && this._musicMode === mode) return;
            if (this._musicSource) { try { e.stop(this._musicSource); } catch (x) {} this._musicSource = null; }
            try { e.setMasterVolume('music', 0); } catch (x) {}
            const src = e.play('menu_theme', { loop: true, type: 'music', loopEndOffset: 0.41, volume: 1 });
            if (!src) { this._later(run, 200); return; }
            this._musicSource = src;
            this._musicMode = mode;
            e.currentMusicTrack = 'menu_theme';
            try { src.addEventListener('ended', () => { if (this._musicSource === src) this._musicSource = null; }); } catch (x) {}
            const target = this._busMusic();
            let vol = 0;
            const step = Math.max(target, 0.0001) / 20;
            if (this._musicFade) clearInterval(this._musicFade);
            this._musicFade = setInterval(() => {
                vol += step;
                if (vol >= target) { vol = target; clearInterval(this._musicFade); this._musicFade = null; }
                try { e.setMasterVolume('music', vol); } catch (x) {}
            }, 50);
            try { e.setMasterVolume('effects', this._busEffects()); } catch (x) {}
            L('music-start', 'музыка меню: шина=' + target.toFixed(3) + ', эффекты=' + this._busEffects().toFixed(3),
                ["SoundsEngine.play('menu_theme')", 'duck только на музыку']);
        };
        if (delayMs > 0) this._later(run, delayMs); else run();
    },

    // ---------- вуаль: белая из index, чёрная из блока ----------
    _introColor(opts) {
        if (opts && (opts.veil === 'white' || opts.veil === 'black')) {
            return opts.veil === 'white' ? '#ffffff' : '#000000';
        }
        try {
            const wo = document.getElementById('white-overlay');
            if (wo && parseFloat(getComputedStyle(wo).opacity) > 0.35) return '#ffffff';
        } catch (e) {}
        return '#000000';
    },

    // ---------- тип подложки логотипа ----------
    _adaptLogo(img) {
        if (!img) return;
        const wrap = img.closest('.wm-logo-unroll');
        const apply = () => {
            let kind = 'dark';
            try {
                const c = document.createElement('canvas');
                c.width = 8; c.height = 8;
                const g = c.getContext('2d', { willReadFrequently: true });
                g.drawImage(img, 0, 0, 8, 8);
                const d = g.getImageData(0, 0, 1, 1).data;
                const a = d[3] / 255;
                const lum = (0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]) / 255;
                if (a < 0.6) kind = 'alpha';
                else if (lum < 0.2) kind = 'dark';
                else kind = 'light';
            } catch (e) { kind = 'dark'; }
            if (wrap) wrap.dataset.kind = kind;
        };
        if (img.complete && img.naturalWidth) apply();
        else img.addEventListener('load', apply, { once: true });
        img.addEventListener('error', () => {
            const slot = img.closest('.wm-logo-slot');
            if (slot) slot.style.display = 'none';
        }, { once: true });
    },

    // ============================================================================
    start(mode = 'title', opts = {}) {
        if (mode !== 'title' && mode !== 'menu') mode = 'title';
        this._clearTimers();
        this.currentState = 'title';
        this.isTransitioning = false;
        this.currentScreen = 'main';
        this.duck = 1;
        this._titleReady = false;
        this._animLock = 0;
        this._musicSource = null;
        this._musicMode = null;

        const container = document.getElementById('game-container');
        if (!container) throw new Error('game-container was not found');

        const bg = (window.GameAssets && window.GameAssets.menu_bg) || MENU_BG;
        const lightning = (window.GameAssets && window.GameAssets.menu_lightning) || MENU_LIGHTNING;
        const logo = (window.GameAssets && window.GameAssets.menu_logo) || MENU_LOGO;
        const veil = this._introColor(opts);

        container.innerHTML = `
      <section class="woland-menu" aria-label="Главное меню">
        <div class="woland-menu__bg-wrapper">
          <div class="woland-menu__bg" style="background-image: url('${bg}')"></div>
          <div class="woland-menu__lightning" style="background-image: url('${lightning}')"></div>
        </div>
        <div class="woland-menu__shade"></div>

        <div class="woland-menu__title-screen" style="pointer-events:none;">
          <div class="woland-menu__press-to-continue" style="opacity:0;">Нажмите на экран!</div>
        </div>

        <div class="woland-menu__buttons-screen">
          <div class="woland-menu__content" id="menu-buttons-container"></div>
        </div>

        <div class="wm-logo-slot">
          <div class="wm-logo-scale">
            <div class="wm-logo-unroll" data-kind="dark">
              <img class="wm-logo-img" src="${logo}" alt="Woland's Mansion" draggable="false">
            </div>
          </div>
        </div>

        <div class="woland-menu__bottom">
          <button class="btn-link" id="btn-title-screen" type="button" style="opacity:0;" disabled>Титульный экран</button>
          <div class="woland-menu__footer" style="opacity:0;">HTML Gaming 2026</div>
        </div>
      </section>

      <div class="woland-menu__intro" id="wm-intro" style="background:${veil};"></div>

      <svg class="wm-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="wm-logo-key" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix"
            values="1 0 0 0 0
                    0 1 0 0 0
                    0 0 1 0 0
                    0.95 0.95 0.95 0 -0.05" result="k"/>
          <feComponentTransfer in="k">
            <feFuncA type="linear" slope="4" intercept="-1"/>
          </feComponentTransfer>
        </filter>
      </svg>

      <style>
        .wm-defs { position: absolute; width: 0; height: 0; overflow: hidden; }

        /* контент сразу видим, вуаль intro поверх */
        .woland-menu { position: absolute; inset: 0; overflow: hidden; background: #000; opacity: 1; }

        .woland-menu__intro { position: absolute; inset: 0; z-index: 100000; pointer-events: none; opacity: 1; transition: opacity ${T_INTRO}ms cubic-bezier(.4,0,.2,1); }
        .woland-menu__intro.gone { opacity: 0; }

        .woland-menu__bg-wrapper { position: absolute; inset: 0; z-index: 0; transform: scale(1.50); transition: transform 1.8s cubic-bezier(0.25, 1, 0.5, 1); }
        .woland-menu.menu-mode .woland-menu__bg-wrapper { transform: scale(1.00); }
        .woland-menu__bg, .woland-menu__lightning { position: absolute; inset: 0; background-size: cover; background-position: center; }
        .woland-menu__lightning { opacity: 0; pointer-events: none; mix-blend-mode: screen; }
        .woland-menu__shade { position: absolute; inset: 0; z-index: 1; background: rgba(0,0,0,0.3); transition: background 1.5s ease; }
        .woland-menu.menu-mode .woland-menu__shade { background: rgba(0,0,0,0.7); }

        /* 1) СЛОТ — только езда при титул ↔ меню */
        .wm-logo-slot {
          position: absolute; top: 45%; left: 50%; transform: translate(-50%, -50%);
          z-index: 9999; width: 100%; display: flex; justify-content: center;
          pointer-events: none;
          transition: top ${T_TRAVEL}ms cubic-bezier(0.25,1,0.5,1), transform ${T_TRAVEL}ms cubic-bezier(0.25,1,0.5,1);
        }
        .woland-menu.menu-mode .wm-logo-slot { top: -9vh; transform: translate(-50%, 0); }

        /* 2) МАСШТАБ — равномерный размер одновременно с ездой */
        .wm-logo-scale {
          transform: scale(1); transform-origin: center center;
          transition: transform ${T_TRAVEL}ms cubic-bezier(0.25,1,0.5,1);
          will-change: transform;
        }
        .woland-menu.menu-mode .wm-logo-scale { transform: scale(1.4); }

        /* 3) ГАРМОШКА — низ стоит, наверх едет только верхняя кромка */
        .wm-logo-unroll {
          position: relative;
          width: min(97.5vw, 346px);
          opacity: 0;
          transform: scaleY(0);
          transform-origin: bottom center;
          transition: transform 1.5s cubic-bezier(0, 0.5, 0.3, 1), opacity .5s ease;
          will-change: transform, opacity;
        }
        .wm-logo-unroll.in { opacity: 1; transform: scaleY(1); }

        .wm-logo-img {
          display: block; width: 100%; height: auto;
          max-height: 52.8vh; object-fit: contain;
          user-select: none; -webkit-user-drag: none;
        }

        /* свечение ×2 + ключ для тёмной подложки */
        .wm-logo-unroll[data-kind="dark"] .wm-logo-img { filter: url(#wm-logo-key) ${GLOW}; }
        .wm-logo-unroll[data-kind="alpha"] .wm-logo-img { filter: ${GLOW}; }
        .wm-logo-unroll[data-kind="light"] .wm-logo-img {
          filter: invert(1) hue-rotate(180deg) saturate(1.08) url(#wm-logo-key) ${GLOW};
        }

        .woland-menu__title-screen { position: absolute; inset: 0; z-index: 5; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 12vh; transition: opacity 0.6s ease, visibility 0.6s; }
        .woland-menu.menu-mode .woland-menu__title-screen { opacity: 0; visibility: hidden; pointer-events: none; }
        .woland-menu__press-to-continue { font-size: clamp(24px, 4.5vh, 48px); color: #ff3333; letter-spacing: 2px; text-shadow: 0 0 5px rgba(255,100,100,.8), 0 0 15px rgba(255,0,0,.5); transition: opacity 0.7s ease; font-weight: bold; }
        .woland-menu__press-to-continue.show { animation: pulse-text 3s infinite ease-in-out; }
        @keyframes pulse-text { 0%{opacity:0;}50%{opacity:1;}100%{opacity:0;} }

        .woland-menu__buttons-screen { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 1.5s ease, visibility 1.5s; }
        .woland-menu.menu-mode .woland-menu__buttons-screen { opacity: 1; visibility: visible; pointer-events: auto; }
        /* ★ кнопки подняты: 20vh вместо 34vh ★ */
        .woland-menu__content { display: flex; flex-direction: column; gap: clamp(12px, 2.4vh, 18px); width: 100%; max-width: 400px; margin-top: 20vh; position: relative; transition: margin-top 1.2s cubic-bezier(.25,1,.5,1); }

        /* ============ КНОПКИ LM2 HD ============ */
        .btn-folder {
          position: relative; display: block; width: 100%;
          min-height: 52px; padding: 13px 30px;
          background: transparent; border: 0; cursor: pointer;
          font-family: inherit; font-size: clamp(15px, 2.3vh, 18px); font-weight: 800;
          letter-spacing: .05em; text-align: center;
          transform: translateZ(0);
          transition: transform .18s cubic-bezier(.2,.8,.2,1), opacity .3s ease;
        }
        /* фоновая плашка с наклоном (нечётные: правый край выше) */
        .btn-folder .bf-bg {
          position: absolute; inset: 0; z-index: 0;
          background: rgba(42, 20, 68, .90);
          box-shadow: inset 0 0 0 2px rgba(180, 140, 255, .55), 0 6px 18px rgba(0,0,0,.55);
          transition: background .22s ease, box-shadow .22s ease;
        }
        .btn-folder:nth-child(odd) .bf-bg { clip-path: polygon(0 7px, 100% 0, 100% calc(100% - 7px), 0 100%); }
        .btn-folder:nth-child(even) .bf-bg { clip-path: polygon(0 0, 100% 7px, 100% 100%, 0 calc(100% - 7px)); }
        /* надпись поверх фона */
        .btn-folder .bf-label {
          position: relative; z-index: 2; display: inline-block;
          color: #e8d4ff; text-shadow: 0 1px 2px rgba(0,0,0,.6);
          transition: color .22s ease;
        }
        /* жёлтые L-скобки по углам (скрыты) */
        .btn-folder .bf-br {
          position: absolute; z-index: 3; width: 11px; height: 11px;
          border: 3px solid #f4d488; opacity: 0; pointer-events: none;
          transition: opacity .22s ease, transform .22s ease;
        }
        .btn-folder .bf-br.tl { left: -1px; border-right: 0; border-bottom: 0; }
        .btn-folder .bf-br.tr { right: -1px; border-left: 0; border-bottom: 0; }
        .btn-folder .bf-br.bl { left: -1px; border-right: 0; border-top: 0; }
        .btn-folder .bf-br.br { right: -1px; border-left: 0; border-top: 0; }
        /* наклон скобок под край плашки: нечётные — правый верх выше */
        .btn-folder:nth-child(odd) .bf-br.tl { top: 5px; }
        .btn-folder:nth-child(odd) .bf-br.tr { top: -1px; }
        .btn-folder:nth-child(odd) .bf-br.bl { bottom: -1px; }
        .btn-folder:nth-child(odd) .bf-br.br { bottom: 5px; }
        .btn-folder:nth-child(even) .bf-br.tl { top: -1px; }
        .btn-folder:nth-child(even) .bf-br.tr { top: 5px; }
        .btn-folder:nth-child(even) .bf-br.bl { bottom: 5px; }
        .btn-folder:nth-child(even) .bf-br.br { bottom: -1px; }

        /* ВЫБОР/НАВЕДЕНИЕ: белый фон, белая обводка 40%, скобки, тёмный текст */
        .btn-folder:not(:disabled):hover .bf-bg,
        .btn-folder.hovered:not(:disabled) .bf-bg {
          background: rgba(255, 255, 255, .94);
          box-shadow: inset 0 0 0 2px rgba(255, 255, 255, .40), 0 8px 22px rgba(0,0,0,.6), 0 0 16px rgba(255,255,255,.15);
        }
        .btn-folder:not(:disabled):hover .bf-label,
        .btn-folder.hovered:not(:disabled) .bf-label { color: #1a1028; text-shadow: none; }
        .btn-folder:not(:disabled):hover .bf-br,
        .btn-folder.hovered:not(:disabled) .bf-br { opacity: 1; }
        .btn-folder:not(:disabled):hover,
        .btn-folder.hovered:not(:disabled) { transform: translateY(-2px) scale(1.02); }
        .btn-folder:not(:disabled):active { transform: translateY(1px) scale(.96); }
        .btn-folder:disabled { cursor: default; pointer-events: none; opacity: .5; }
        .btn-folder:focus-visible { outline: 2px solid #f4d488; outline-offset: 4px; }

        @keyframes drop-in { 0%{opacity:0;transform:translateY(22px) scale(.94);} 60%{opacity:1;transform:translateY(-2px) scale(1.02);} 100%{opacity:1;transform:translateY(0) scale(1);} }
        @keyframes fall-down { 0%{opacity:1;transform:translateY(0);} 100%{opacity:0;transform:translateY(28px) scale(.94);} }

        .woland-menu__bottom { position: absolute; bottom: 10px; left: 0; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 5px; z-index: 10; }
        .btn-link { background: transparent; border: none; color: #999; font-size: clamp(11px, 1.6vh, 13px); cursor: pointer; text-decoration: underline; text-underline-offset: 5px; margin-bottom: 5px; transition: color 0.3s, opacity 1s ease; letter-spacing: 1px; opacity: 0; }
        .btn-link:not(:disabled):hover { color: #ff4d4d; }
        .btn-link:disabled { cursor: default; pointer-events: none; }
        .btn-link:focus-visible { outline: 2px solid #ff8a8a; outline-offset: 3px; }
        .woland-menu__footer { color: #666; font-size: 11px; letter-spacing: 1px; transition: opacity ${T_INTRO}ms ease; }

        @media (max-width: 600px) {
          .wm-logo-unroll { width: min(92vw, 320px); }
          .woland-menu.menu-mode .wm-logo-scale { transform: scale(1.08); }
          .woland-menu.menu-mode .wm-logo-slot { top: 1vh; }
          .woland-menu__content { margin-top: 24vh; max-width: 340px; }
          .btn-folder { min-height: 46px; padding: 11px 22px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .woland-menu__intro, .woland-menu__bg-wrapper,
          .wm-logo-slot, .wm-logo-scale, .wm-logo-unroll,
          .woland-menu__shade, .woland-menu__buttons-screen, .woland-menu__content,
          .btn-folder, .btn-link, .woland-menu__footer { transition-duration: .001s; }
          .woland-menu__press-to-continue.show { animation: none; opacity: 1; }
        }
      </style>`;

        this.isMounted = true;

        const menuEl = container.querySelector('.woland-menu');
        const introEl = container.querySelector('#wm-intro');
        const unrollEl = container.querySelector('.wm-logo-unroll');
        const logoEl = container.querySelector('.wm-logo-img');
        const backBtn = container.querySelector('#btn-title-screen');
        const pressText = container.querySelector('.woland-menu__press-to-continue');
        const footerEl = container.querySelector('.woland-menu__footer');
        const titleScreen = container.querySelector('.woland-menu__title-screen');

        this._adaptLogo(logoEl);

        L('start', 'меню отрисовано, mode=' + mode + ', вуаль=' + (veil === '#ffffff' ? 'белая (index)' : 'чёрная (блок)'),
            ['container.innerHTML = ...', 'this.isMounted = true']);

        this._stopOtherMusic();
        this._engine();

        // 0.00 c — контент виден, вуаль уходит
        requestAnimationFrame(() => requestAnimationFrame(() => {
            footerEl.style.opacity = '1';
            introEl.classList.add('gone');
        }));
        this._later(() => { if (introEl.isConnected) introEl.remove(); }, T_INTRO + 120);

        // 0.70 c — гармошка: низ стоит, верх едет наверх
        this._later(() => {
            if (!unrollEl.isConnected) return;
            unrollEl.classList.add('in');
            this._ensureMusic(0);
        }, T_LOGO);

        // 1.50 c — вибрация, надпись, разблокировка сенсора
        this._later(() => {
            if (!pressText.isConnected) return;
            pressText.style.opacity = '1';
            pressText.classList.add('show');
            titleScreen.style.pointerEvents = 'auto';
            this._titleReady = true;
            this._vibrate([45, 90, 45]);
            L('title-ready', 'титульный экран готов к клику (1.5 c)',
                ["pressText.classList.add('show')", 'titleScreen.style.pointerEvents = auto', 'vibrate [45,90,45]']);
        }, T_READY);

        // ---------- молнии + гром ----------
        const playThunder = () => {
            const e = window.SoundsEngine;
            if (!e || !this.isMounted) return;
            const mainSound = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
            const mainPan = Math.random() * 2 - 1;
            const mainVol = (Math.random() * 0.5 + 0.5) * (this.duck ?? 1);
            e.play(mainSound, { type: 'effects', pan: mainPan, volume: mainVol, reverb: true });
            if (Math.random() > 0.4) {
                this._later(() => {
                    if (!this.isMounted) return;
                    const echoSound = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
                    e.play(echoSound, { type: 'effects', pan: mainPan > 0 ? -0.9 : 0.9, volume: mainVol * 0.4, reverb: true });
                }, Math.random() * 600 + 200);
            }
            L('thunder', 'гром: ' + mainSound + ' vol=' + mainVol.toFixed(3), ['playThunder()']);
        };

        const triggerLightning = () => {
            const lightningEl = container.querySelector('.woland-menu__lightning');
            if (!lightningEl || !lightningEl.isConnected) return;
            const flashSteps = [
                { opacity: 0.95, duration: 50 }, { opacity: 0.15, duration: 70 },
                { opacity: 0.80, duration: 40 }, { opacity: 0.30, duration: 100 },
                { opacity: 1.00, duration: 60 }, { opacity: 0.00, duration: 500 }
            ];
            playThunder();
            let currentStep = 0;
            const runFlash = () => {
                if (!lightningEl.isConnected) return;
                if (currentStep >= flashSteps.length) { lightningEl.style.opacity = '0'; return; }
                const s = flashSteps[currentStep];
                lightningEl.style.transition = `opacity ${s.duration / 1000}s ease`;
                lightningEl.style.opacity = s.opacity;
                currentStep++;
                this._later(runFlash, s.duration);
            };
            runFlash();
            L('lightning', 'вспышка молнии', ['triggerLightning()']);
        };

        const scheduleLightning = () => {
            const delay = Math.random() * 9000 + 6000;
            this.lightningTimeout = setTimeout(() => {
                if (!this.isMounted) return;
                triggerLightning();
                scheduleLightning();
            }, delay);
        };
        scheduleLightning();

        // ---------- экраны кнопок: ввод запрещён на время анимации ----------
        this.renderScreen = (screenName, containerEl, animateIn = true) => {
            const config = this.buttonsConfig[screenName];
            const btnContainer = containerEl.querySelector('#menu-buttons-container');
            if (!config || !btnContainer) return;
            const oldButtons = [...btnContainer.querySelectorAll('.btn-folder')];

            const hideOld = () => new Promise(resolve => {
                if (oldButtons.length === 0) return resolve();
                const total = BTN_OUT_MS + (oldButtons.length - 1) * BTN_OUT_STEP + 60;
                this._animLock = Math.max(this._animLock, performance.now() + total);
                oldButtons.forEach((btn, index) => {
                    btn.disabled = true;
                    btn.classList.remove('hovered');
                    btn.style.animation = 'none';
                    void btn.offsetWidth;
                    const delay = (oldButtons.length - 1 - index) * BTN_OUT_STEP;
                    btn.style.animation = `fall-down ${BTN_OUT_MS}ms cubic-bezier(0.4, 0, 1, 1) ${delay}ms forwards`;
                });
                this._later(resolve, total);
            });

            const renderNew = () => {
                if (!btnContainer.isConnected) return;
                btnContainer.innerHTML = '';
                const total = animateIn ? BTN_IN_MS + (config.length - 1) * BTN_IN_STEP + 60 : 0;
                if (animateIn) this._animLock = Math.max(this._animLock, performance.now() + total);

                config.forEach((btnInfo, index) => {
                    const btn = document.createElement('button');
                    btn.className = 'btn-folder';
                    btn.id = btnInfo.id;
                    btn.type = 'button';
                    btn.innerHTML = `<span class="bf-bg" aria-hidden="true"></span>` +
                        `<i class="bf-br tl" aria-hidden="true"></i><i class="bf-br tr" aria-hidden="true"></i>` +
                        `<i class="bf-br bl" aria-hidden="true"></i><i class="bf-br br" aria-hidden="true"></i>` +
                        `<span class="bf-label">${btnInfo.text}</span>`;
                    btnContainer.appendChild(btn);

                    const unlock = () => {
                        if (!btn.isConnected || !btn.disabled) return;
                        btn.disabled = false;
                    };

                    if (animateIn) {
                        btn.disabled = true;
                        btn.style.opacity = '0';
                        const delay = index * BTN_IN_STEP;
                        btn.style.animation = `drop-in ${BTN_IN_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) ${delay}ms forwards`;
                        btn.addEventListener('animationend', unlock, { once: true });
                        this._later(unlock, BTN_IN_MS + delay + 80);
                    } else {
                        btn.style.opacity = '1';
                        btn.disabled = false;
                    }

                    btn.addEventListener('pointerenter', () => { if (!btn.disabled) btn.classList.add('hovered'); });
                    btn.addEventListener('pointerleave', () => btn.classList.remove('hovered'));
                    btn.addEventListener('pointerdown', () => {
                        if (btn.disabled) return;
                        btn.classList.add('hovered');
                        this._vibrate(8);
                    });
                    btn.addEventListener('pointerup', () => btn.classList.remove('hovered'));
                    btn.addEventListener('pointercancel', () => btn.classList.remove('hovered'));
                    btn.onclick = () => {
                        if (btn.disabled) return;
                        if (this.isTransitioning) return;
                        if (performance.now() < this._animLock) return;
                        this.handleButtonClick(btnInfo, containerEl);
                    };
                });
            };

            hideOld().then(() => {
                if (!btnContainer.isConnected) return;
                renderNew();
                this.currentScreen = screenName;
                L('render-screen', 'экран: ' + screenName, ['renderScreen()', 'disabled на время анимации']);
            });
        };

        this.handleButtonClick = (btnInfo, containerEl) => {
            if (this.isTransitioning) return;
            if (performance.now() < this._animLock) return;
            this.isTransitioning = true;
            this._vibrate(10);
            L('button-click', 'кнопка: ' + btnInfo.id + ' → ' + btnInfo.action, ['handleButtonClick(btnInfo)']);

            const isModuleAction = ['start-story', 'start-endless', 'module-settings', 'module-about'].includes(btnInfo.action);
            if (btnInfo.sound && !isModuleAction) this._sfx(btnInfo.sound);

            if (btnInfo.action === 'goto-type') {
                this.gameMode = btnInfo.mode || 'one';
                this.renderScreen('type', containerEl);
                this.isTransitioning = false;
            }
            else if (btnInfo.action === 'back-main') { this.renderScreen('main', containerEl); this.isTransitioning = false; }
            else {
                if (isModuleAction) this._sfx('transition', { tailFade: 1.5 });
                this._fadeBuses(0, 0);
                const mEl = containerEl.querySelector('.woland-menu');
                mEl.style.transition = 'opacity 1.5s ease';
                mEl.style.opacity = '0';
                this._later(async () => {
                    if (window.SoundsEngine) { try { window.SoundsEngine.stopAll(); } catch (x) {} }
                    this._musicSource = null;
                    this._musicMode = null;
                    this.isMounted = false;
                    const modFile = (btnInfo.action === 'start-story' ? 'select.js'
                        : btnInfo.action === 'start-endless' ? 'endless.js'
                        : btnInfo.action === 'module-settings' ? 'settings.js'
                        : btnInfo.action === 'module-about' ? 'about.js'
                        : btnInfo.action + '.js');
                    try {
                        let mod = null;
                        if (btnInfo.action === 'start-story') {
                            mod = await import('./select.js');
                            if (this.gameMode === 'two') { if (mod?.Select) mod.Select.start('two_players'); }
                            else { if (mod?.Select) mod.Select.start('one_player'); }
                        } else if (btnInfo.action === 'start-endless') {
                            mod = await import('./endless.js');
                            if (this.gameMode === 'two') { if (mod?.Endless) mod.Endless.start('two_players_endless'); }
                            else { if (mod?.Endless) mod.Endless.start('one_player_endless'); }
                        } else if (btnInfo.action === 'module-settings') {
                            mod = await import('./settings.js');
                            if (mod?.SettingsMenu) mod.SettingsMenu.start();
                        } else if (btnInfo.action === 'module-about') {
                            mod = await import('./about.js');
                            if (mod?.About) mod.About.start();
                        }
                        L('module-transition', 'переход в модуль: ' + btnInfo.action, ["import('./" + modFile + "')"]);
                    } catch (err) {
                        L('module-missing', 'блок не найден: ' + modFile, ["import('./" + modFile + "')"], err, 'error');
                        this.isTransitioning = false;
                        if (window.WError?.blockLoad) WError.blockLoad(modFile, err);
                        else if (window.WError?.runtime) WError.runtime('missing module: ' + modFile, err);
                        else console.error('missing module:', modFile, err);
                    }
                }, 1500);
            }
        };

        // титул → меню: только езда + рост, растяжение не трогаем
        const goToMenu = () => {
            if (!this._titleReady) return;
            if (this.isTransitioning || this.currentState === 'menu') return;
            if (performance.now() < this._animLock) return;
            this.isTransitioning = true;
            this.currentState = 'menu';
            this.duck = 0.5;
            menuEl.classList.add('menu-mode', 'dark-shade');
            this._sfx('transition');
            this._fadeBuses(this._busMusic(), this._busEffects());
            this._later(() => { this.renderScreen('main', container, true); }, 100);
            this._later(() => {
                backBtn.style.transition = 'opacity 1s ease';
                backBtn.style.opacity = '1';
                backBtn.disabled = false;
                this.isTransitioning = false;
                L('go-to-menu', 'переход в меню: езда + рост ×1.4, duck=0.5', ['goToMenu()', 'this.duck = 0.5']);
            }, T_TRAVEL);
        };
        titleScreen.onclick = () => goToMenu();

        this._key = ev => {
            if (!this.isMounted) return;
            if ((ev.key === 'Enter' || ev.key === ' ') && this._titleReady && this.currentState === 'title') {
                ev.preventDefault();
                goToMenu();
            }
        };
        document.addEventListener('keydown', this._key);

        // меню → титул: только обратная езда + уменьшение.
        // Гармошка НЕ перезапускается — логотип остаётся развёрнутым.
        backBtn.onclick = () => {
            if (this.isTransitioning) return;
            if (performance.now() < this._animLock) return;
            this.isTransitioning = true;
            this.currentState = 'title';
            this.duck = 1;
            this._vibrate(8);
            this._sfx('btn_back');
            backBtn.style.opacity = '0';
            backBtn.disabled = true;
            this.currentScreen = 'main';

            const btnContainer = container.querySelector('#menu-buttons-container');
            if (btnContainer) {
                [...btnContainer.querySelectorAll('.btn-folder')].forEach(b => { b.disabled = true; });
            }
            this._animLock = performance.now() + T_TRAVEL;

            menuEl.classList.remove('menu-mode', 'dark-shade');
            this._titleReady = false;
            titleScreen.style.pointerEvents = 'none';
            pressText.classList.remove('show');
            pressText.style.opacity = '0';
            this._fadeBuses(this._busMusic(), this._busEffects());

            this._later(() => {
                if (btnContainer && btnContainer.isConnected) btnContainer.innerHTML = '';
            }, 650);

            this._later(() => {
                if (!pressText.isConnected) return;
                pressText.style.opacity = '1';
                pressText.classList.add('show');
                titleScreen.style.pointerEvents = 'auto';
                this._titleReady = true;
                this.isTransitioning = false;
                this._vibrate([45, 90, 45]);
                L('back-to-title', 'возврат на титул: только езда + уменьшение, без повторной гармошки', ['backBtn.onclick']);
            }, T_TRAVEL);
        };

        // ---------- вкладка вернулась: поднимаем контекст и музыку ----------
        this._vis = () => {
            const e = window.SoundsEngine;
            if (!this.isMounted || !e?.ctx) return;
            if (document.hidden) { try { e.ctx.suspend(); } catch (x) {} }
            else { try { e.ctx.resume(); } catch (x) {} this._ensureMusic(0); }
        };
        document.addEventListener('visibilitychange', this._vis);
    }
};

window.Menu = Menu;
