// Блоки/menu.js
// ============================================================================
// Woland's Mansion — Главное меню. ПОЛНАЯ ВЕРСИЯ.
// ----------------------------------------------------------------------------
// ПЕРЕХОДЫ:
//   • Из index → вуаль БЕЛАЯ (opts.veil === 'white'), плавно уходит за 1.5 c.
//   • Из блоков (Настройки/Игра/Об игре) → вуаль ЧЁРНАЯ (по умолчанию).
//   • Контент меню отрисовывается СРАЗУ (opacity:1), вуаль лежит ПОВЕРХ.
//     Поэтому «чёрного экрана» между index и меню больше нет.
// ЛОГОТИП (три независимых слоя):
//   1) СЛОТ (.wm-logo-slot)        — только езда титул ↔ меню.
//   2) МАСШТАБ (.wm-logo-scale)    — равномерный scale (×1 → ×1.4).
//   3) РАСТЯЖЕНИЕ (.wm-logo-unroll) — scaleY(0)→(1) от нижней кромки,
//      элемент стоит на месте (transform-origin: bottom center).
//   • Базовый размер +10%: 346 px / 52.8 vh.
//   • Свечение ×2 (1.2 / 2.4 / 4.8 px).
//   • Обратный переход НЕ перезапускает растяжение — логотип остаётся
//     развёрнутым, только едет и уменьшается.
// ВВОД:
//   • Кнопки заблокированы на время анимаций (native disabled + _animLock).
//   • Титул нельзя прервать до «Нажмите на экран!» (_titleReady).
//   • Вибрация 3D-кнопок: 8 мс нажатие, 10 мс выбор.
//   • Двойная вибрация [45, 90, 45] при готовности титула.
// ЗВУК:
//   • Единый профиль stereo.
//   • Множитель громкости живёт в шине (Settings.bases: music 0.85 / effects 1.25).
//   • Гром в фоне: storm_1..9 (основной + случайное эхо).
//   • Музыка меню перезапускается при смене источника/режима/после stopAll.
// ОШИБКИ:
//   • Несуществующий блок → WError.blockLoad, меню НЕ восстанавливается.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const MENU_BG = './Текстуры/Меню/Фон.jpg';
const MENU_LIGHTNING = './Текстуры/Меню/Фон-молния.jpg';
const MENU_LOGO = './Текстуры/Меню/Название.jpg';

const T_INTRO = 1500;    // проявление фона/подвала и уход вуали
const T_LOGO = 700;      // старт растяжения логотипа + музыки
const T_READY = 1500;    // вибрация + «Нажмите на экран» + разблокировка ввода
const T_TRAVEL = 1500;   // езда логотипа титул ↔ меню

const BTN_IN_MS = 500;
const BTN_IN_STEP = 100;
const BTN_OUT_MS = 400;
const BTN_OUT_STEP = 50;

// thunder/lightning_fx удалены из load.json — гром берём из Гроза1..9
const THUNDER_SOUNDS = [
    'storm_1', 'storm_2', 'storm_3', 'storm_4', 'storm_5',
    'storm_6', 'storm_7', 'storm_8', 'storm_9'
];

// свечение ×2 (1.2 / 2.4 / 4.8 px)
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

    buttonsConfig: {
        main: [
            { id: 'btn-play',     text: 'Играть',                   action: 'goto-mode',        sound: 'btn_click' },
            { id: 'btn-settings', text: 'Настройки',                action: 'module-settings',  sound: 'btn_click' },
            { id: 'btn-about',    text: 'Об игре',                  action: 'module-about',     sound: 'btn_click' }
        ],
        mode: [
            { id: 'btn-single',   text: 'Одиночная игра',           action: 'goto-type', mode: 'one', sound: 'btn_click' },
            { id: 'btn-multi',    text: 'Мультиплеер',              action: 'goto-type', mode: 'two', sound: 'btn_click' },
            { id: 'btn-back-mode',text: 'Назад',                    action: 'back-main',              sound: 'btn_back' }
        ],
        type: [
            { id: 'btn-story',    text: 'Сюжет',                    action: 'start-story',            sound: 'transition' },
            { id: 'btn-endless',  text: "Woland's Mansion ENDLESS", action: 'start-endless',          sound: 'transition' },
            { id: 'btn-back-type',text: 'Назад',                    action: 'back-mode',              sound: 'btn_back' }
        ]
    },

    // ---------- кривая громкости (как в settings-manager) ----------
    _lin(pct) {
        if (Settings.volumeToLinear) return Settings.volumeToLinear(pct);
        const p = clamp(Number(pct) || 0, 0, 150);
        return p <= 100 ? p / 100 : Math.pow(10, 0.12 * (p - 100) / 20);
    },
    _baseMusic() {
        const b = Settings.bases && Settings.bases.music;
        return typeof b === 'number' ? b : 0.85;
    },
    _baseEffects() {
        const b = Settings.bases && Settings.bases.effects;
        return typeof b === 'number' ? b : 1.25;
    },
    getMusicVolume(base = 1.0)  { return base * this._lin(Settings.current.masterVolume  ?? 100); },
    getEffectsVolume(base = 1.0){ return base * this._lin(Settings.current.effectsVolume ?? 115); },
    // целевые уровни шин с учётом duck
    _busMusic()   { return this._baseMusic()   * this._lin(Settings.current.masterVolume  ?? 100) * (this.duck ?? 1); },
    _busEffects() { return this._baseEffects() * this._lin(Settings.current.effectsVolume ?? 115); },

    _vibrate(ms) {
        try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {}
    },
    _later(fn, ms) {
        const t = setTimeout(() => { try { fn(); } catch (e) {} }, ms);
        this._timers.push(t);
        return t;
    },
    _clearTimers() {
        this._timers.forEach(t => { clearTimeout(t); clearInterval(t); });
        this._timers = [];
        if (this.lightningTimeout) { clearTimeout(this.lightningTimeout); this.lightningTimeout = null; }
        if (this._musicFade)       { clearInterval(this._musicFade); this._musicFade = null; }
        if (this._vis) { document.removeEventListener('visibilitychange', this._vis); this._vis = null; }
        if (this._key) { document.removeEventListener('keydown', this._key); this._key = null; }
    },

    _engine() {
        const e = window.SoundsEngine;
        if (!e) return null;
        try { e.init(); } catch (x) {}
        return e;
    },

    // UI-звук: шина эффектов всегда на полном уровне (без duck)
    _sfx(id, opts = {}) {
        const e = window.SoundsEngine;
        if (!e || !id) return null;
        try { e.setMasterVolume('effects', this._busEffects()); } catch (x) {}
        try { return e.play(id, Object.assign({ type: 'effects', volume: 1 }, opts)); }
        catch (x) { return null; }
    },

    // плавный фейд обеих шин
    _fadeBuses(mTo, eTo, steps = 14) {
        const e = window.SoundsEngine;
        if (!e) return;
        const mFrom = e.volumes?.music   ?? mTo;
        const eFrom = e.volumes?.effects ?? eTo;
        let k = 0;
        const id = setInterval(() => {
            k = Math.min(1, k + 1 / steps);
            const q = 1 - Math.pow(1 - k, 3);
            try {
                e.setMasterVolume('music',   mFrom + (mTo - mFrom) * q);
                e.setMasterVolume('effects', eFrom + (eTo - eFrom) * q);
            } catch (x) {}
            if (k >= 1) clearInterval(id);
        }, 50);
        this._timers.push(id);
    },

    // остановка чужой музыки (из настроек/игры) при входе в меню
    _stopOtherMusic() {
        const e = window.SoundsEngine;
        if (!e?.activeSounds) return;
        let n = 0;
        e.activeSounds.forEach(s => {
            try {
                const rec = e._chains?.get?.(s);
                if (rec && rec.type === 'music' && rec.id !== 'menu_theme') {
                    e.stop(s);
                    n++;
                }
            } catch (x) {}
        });
        if (n) L('stop-other-music', 'чужих источников остановлено: ' + n, ['_stopOtherMusic()']);
    },

    // ---------- музыка меню: перезапуск при смене режима / после stopAll ----------
    _ensureMusic(delayMs = 0) {
        const run = () => {
            if (!this.isMounted) return;
            const e = this._engine();
            if (!e) { this._later(run, 150); return; }
            if (!e.loadedBuffers || !e.loadedBuffers['menu_theme']) { this._later(run, 120); return; }
            const mode = Settings.current.audioMode || 'stereo';
            // уже играет в актуальном режиме — ничего не делаем
            if (this._musicSource && this._musicMode === mode) return;
            // старый источник — гасим
            if (this._musicSource) {
                try { e.stop(this._musicSource); } catch (x) {}
                this._musicSource = null;
            }
            try { e.setMasterVolume('music', 0); } catch (x) {}
            // volume = 1: множитель ползунка живёт в шине
            const src = e.play('menu_theme', {
                loop: true, type: 'music', loopEndOffset: 0.41, volume: 1
            });
            if (!src) { this._later(run, 200); return; }
            this._musicSource = src;
            this._musicMode = mode;
            e.currentMusicTrack = 'menu_theme';
            try {
                src.addEventListener('ended', () => {
                    if (this._musicSource === src) this._musicSource = null;
                });
            } catch (x) {}
            const target = this._busMusic();
            let vol = 0;
            const step = Math.max(target, 0.0001) / 20;
            if (this._musicFade) clearInterval(this._musicFade);
            this._musicFade = setInterval(() => {
                vol += step;
                if (vol >= target) {
                    vol = target;
                    clearInterval(this._musicFade);
                    this._musicFade = null;
                }
                try { e.setMasterVolume('music', vol); } catch (x) {}
            }, 50);
            try { e.setMasterVolume('effects', this._busEffects()); } catch (x) {}
            L('music-start', 'музыка меню: шина=' + target.toFixed(3) + ', профиль=' + mode,
                ["SoundsEngine.play('menu_theme')", 'fadeIn setInterval']);
        };
        if (delayMs > 0) this._later(run, delayMs);
        else run();
    },

    // ---------- определение цвета вуали: белая из index, чёрная из блока ----------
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

    // ---------- определение подложки логотипа (чёрная JPG / альфа PNG / светлая) ----------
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
    // ★ ВХОД В МЕНЮ ★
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

        // ★ вуаль: белая из index, чёрная из блока ★
        const veil = this._introColor(opts);

        container.innerHTML = `
      <section class="woland-menu" aria-label="Главное меню">
        <div class="woland-menu__bg-wrapper">
          <div class="woland-menu__bg" style="background-image:url('${bg}')"></div>
          <div class="woland-menu__lightning" style="background-image:url('${lightning}')"></div>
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
              <img class="wm-logo-img" src="${logo}" alt="Woland's Mansion" draggable="false" onerror="this.style.display='none'">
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
        <filter id="wm-logo-key" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix"
            values="1 0 0 0 0
                    0 1 0 0 0
                    0 0 1 0 0
                    0.95 0.95 0.95 0 -0.05" result="k"/>
          <feComponentTransfer in="k">
            <feFuncA type="linear" slope="5" intercept="-1.35"/>
          </feComponentTransfer>
        </filter>
      </svg>

      <style>
        .wm-defs{position:absolute;width:0;height:0;overflow:hidden;}

        /* ★ контент меню СРАЗУ opacity:1 — вуаль intro лежит поверх и плавно уходит ★ */
        .woland-menu{position:absolute;inset:0;overflow:hidden;background:#000;opacity:1;}

        .woland-menu__intro{position:absolute;inset:0;z-index:100000;pointer-events:none;opacity:1;
          transition:opacity ${T_INTRO}ms cubic-bezier(.4,0,.2,1);}
        .woland-menu__intro.gone{opacity:0;}

        .woland-menu__bg-wrapper{position:absolute;inset:0;z-index:0;transform:scale(1.5);
          transition:transform 1.8s cubic-bezier(.25,1,.5,1);}
        .woland-menu.menu-mode .woland-menu__bg-wrapper{transform:scale(1);}
        .woland-menu__bg,.woland-menu__lightning{position:absolute;inset:0;background-size:cover;background-position:center;}
        .woland-menu__lightning{opacity:0;pointer-events:none;mix-blend-mode:screen;}
        .woland-menu__shade{position:absolute;inset:0;z-index:1;background:rgba(0,0,0,.3);transition:background 1.5s ease;}
        .woland-menu.menu-mode .woland-menu__shade{background:rgba(0,0,0,.7);}

        /* ---------- три независимых слоя логотипа ---------- */

        /* 1) СЛОТ — только езда при титул ↔ меню */
        .wm-logo-slot{position:absolute;top:45%;left:50%;transform:translate(-50%,-50%);z-index:9999;width:100%;
          display:flex;justify-content:center;pointer-events:none;
          transition:top ${T_TRAVEL}ms cubic-bezier(.25,1,.5,1),transform ${T_TRAVEL}ms cubic-bezier(.25,1,.5,1);}
        .woland-menu.menu-mode .wm-logo-slot{top:-9vh;transform:translate(-50%,0);}

        /* 2) МАСШТАБ — только равномерный размер, одновременно с ездой */
        .wm-logo-scale{transform:scale(1);transform-origin:center center;
          transition:transform ${T_TRAVEL}ms cubic-bezier(.25,1,.5,1);will-change:transform;}
        .woland-menu.menu-mode .wm-logo-scale{transform:scale(1.4);}

        /* 3) РАСТЯЖЕНИЕ — стоит на месте, тянется от нижней кромки вверх */
        .wm-logo-unroll{position:relative;width:min(97.5vw,346px);opacity:0;transform:scaleY(0);
          transform-origin:bottom center;
          transition:transform 1.5s cubic-bezier(0,.5,.3,1),opacity .55s ease;will-change:transform,opacity;}
        .wm-logo-unroll.in{opacity:1;transform:scaleY(1);}
        .wm-logo-img{display:block;width:100%;height:auto;max-height:52.8vh;object-fit:contain;
          user-select:none;-webkit-user-drag:none;}

        /* свечение ×2 + ключ для тёмной подложки */
        .wm-logo-unroll[data-kind="dark"] .wm-logo-img{filter:url(#wm-logo-key) ${GLOW};}
        .wm-logo-unroll[data-kind="alpha"] .wm-logo-img{filter:${GLOW};}
        .wm-logo-unroll[data-kind="light"] .wm-logo-img{
          filter:invert(1) hue-rotate(180deg) saturate(1.08) url(#wm-logo-key) ${GLOW};}

        .woland-menu__title-screen{position:absolute;inset:0;z-index:5;display:flex;align-items:flex-end;
          justify-content:center;padding-bottom:12vh;transition:opacity .6s ease,visibility .6s;}
        .woland-menu.menu-mode .woland-menu__title-screen{opacity:0;visibility:hidden;pointer-events:none;}
        .woland-menu__press-to-continue{font-size:clamp(24px,4.5vh,48px);color:#ff3333;letter-spacing:2px;font-weight:bold;
          text-shadow:0 0 5px rgba(255,100,100,.8),0 0 15px rgba(255,0,0,.5);transition:opacity .7s ease;}
        .woland-menu__press-to-continue.show{animation:pulse-text 3s infinite ease-in-out;}
        @keyframes pulse-text{0%{opacity:0}50%{opacity:1}100%{opacity:0}}

        .woland-menu__buttons-screen{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;
          align-items:center;justify-content:center;opacity:0;visibility:hidden;pointer-events:none;
          transition:opacity 1.5s ease,visibility 1.5s;}
        .woland-menu.menu-mode .woland-menu__buttons-screen{opacity:1;visibility:visible;pointer-events:auto;}
        .woland-menu__content{display:flex;flex-direction:column;gap:clamp(10px,2vh,16px);width:100%;max-width:350px;
          margin-top:34vh;position:relative;transition:margin-top 1.2s cubic-bezier(.25,1,.5,1);}

        .btn-folder{position:relative;background:linear-gradient(180deg,#4a1a20 0%,#2a0c10 40%,#110406 100%);
          border:2px solid #b33333;color:#ffdddd;font-size:clamp(14px,2.1vh,18px);
          padding:clamp(10px,1.5vh,14px) 20px;cursor:pointer;text-align:center;letter-spacing:2px;
          text-shadow:0 1px 3px #000;transform:scale(1);
          clip-path:polygon(15px 0%,100% 0%,calc(100% - 15px) 100%,0% 100%);
          box-shadow:0 6px 20px rgba(0,0,0,.9),inset 0 2px 4px rgba(255,150,150,.3),inset 0 -2px 4px rgba(0,0,0,.8);
          transition:background .4s,border .4s,box-shadow .4s,transform .15s cubic-bezier(.2,.8,.2,1),opacity .4s;}
        .btn-folder::before{content:'';position:absolute;top:-10px;left:18px;width:40%;height:10px;background:#4a1a20;
          border:2px solid #b33333;border-bottom:none;
          clip-path:polygon(6px 0%,100% 0%,calc(100% - 6px) 100%,0% 100%);
          box-shadow:inset 0 2px 2px rgba(255,150,150,.3);transition:background .4s,border .4s;}
        .btn-folder::after{content:'';position:absolute;inset:2px;border:1px solid rgba(255,100,100,.2);
          clip-path:polygon(13px 0%,100% 0%,calc(100% - 13px) 100%,0% 100%);pointer-events:none;}
        .btn-folder:not(:disabled):hover,.btn-folder.hovered:not(:disabled){
          background:linear-gradient(180deg,#70252e 0%,#421218 40%,#1a0609 100%);border-color:#ff5555;color:#fff;
          box-shadow:0 0 30px rgba(255,30,30,.6),inset 0 2px 6px rgba(255,200,200,.4);transform:scale(1.05);}
        .btn-folder:not(:disabled):hover::before,.btn-folder.hovered:not(:disabled)::before{background:#70252e;border-color:#ff5555;}
        .btn-folder:not(:disabled):active{transform:scale(.96);
          box-shadow:0 2px 10px rgba(0,0,0,.8),inset 0 2px 5px rgba(0,0,0,.5);}
        .btn-folder:disabled{cursor:default;pointer-events:none;opacity:.55;}
        .btn-folder:focus-visible{outline:2px solid #ff8a8a;outline-offset:3px;}
        @keyframes drop-in{0%{opacity:0;transform:translateY(-100px)}60%{opacity:1;transform:translateY(5px)}
          80%{transform:translateY(-2px)}100%{opacity:1;transform:translateY(0)}}
        @keyframes fall-down{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(100px)}}

        .woland-menu__bottom{position:absolute;bottom:10px;left:0;width:100%;display:flex;flex-direction:column;
          align-items:center;gap:5px;z-index:10;}
        .btn-link{background:transparent;border:none;color:#999;font-size:clamp(11px,1.6vh,13px);cursor:pointer;
          text-decoration:underline;text-underline-offset:5px;margin-bottom:5px;letter-spacing:1px;opacity:0;
          transition:color .3s,opacity 1s ease;}
        .btn-link:not(:disabled):hover{color:#ff4d4d;}
        .btn-link:disabled{cursor:default;pointer-events:none;}
        .btn-link:focus-visible{outline:2px solid #ff8a8a;outline-offset:3px;}
        .woland-menu__footer{color:#666;font-size:11px;letter-spacing:1px;transition:opacity ${T_INTRO}ms ease;}

        @media (max-width:600px){
          .wm-logo-unroll{width:min(92vw,320px);}
          .woland-menu.menu-mode .wm-logo-scale{transform:scale(1.08);}
          .woland-menu.menu-mode .wm-logo-slot{top:1vh;}
          .woland-menu__content{margin-top:26vh;}
        }
        @media (prefers-reduced-motion:reduce){
          .woland-menu__intro,.woland-menu__bg-wrapper,.wm-logo-slot,.wm-logo-scale,.wm-logo-unroll,
          .woland-menu__shade,.woland-menu__buttons-screen,.woland-menu__content,.btn-folder,.btn-link,
          .woland-menu__footer{transition-duration:.001s;}
          .woland-menu__press-to-continue.show{animation:none;opacity:1;}
        }
      </style>`;

        this.isMounted = true;
        const menuEl      = container.querySelector('.woland-menu');
        const introEl     = container.querySelector('#wm-intro');
        const unrollEl    = container.querySelector('.wm-logo-unroll');
        const logoEl      = container.querySelector('.wm-logo-img');
        const backBtn     = container.querySelector('#btn-title-screen');
        const pressText   = container.querySelector('.woland-menu__press-to-continue');
        const footerEl    = container.querySelector('.woland-menu__footer');
        const titleScreen = container.querySelector('.woland-menu__title-screen');

        this._adaptLogo(logoEl);

        L('start', 'меню отрисовано, mode=' + mode +
            ', вуаль=' + (veil === '#ffffff' ? 'белая (index)' : 'чёрная (блок)'),
            ['container.innerHTML = ...', 'this.isMounted = true']);

        this._stopOtherMusic();
        this._engine();

        // ★ контент СРАЗУ видим (opacity:1), вуаль intro лежит поверх и плавно уходит ★
        footerEl.style.opacity = '1';

        // вуаль уходит через двойной rAF (гарантия что DOM отрисован)
        requestAnimationFrame(() => requestAnimationFrame(() => {
            introEl.classList.add('gone');
        }));
        this._later(() => { if (introEl.isConnected) introEl.remove(); }, T_INTRO + 120);

        // 0.70 c — растяжение логотипа + музыка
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
            L('title-ready', 'титул готов к клику (1.5 c)',
                ["pressText.classList.add('show')", 'titleScreen.style.pointerEvents = auto', 'vibrate [45,90,45]']);
        }, T_READY);

        // ---------- молнии + гром ----------
        const playThunder = () => {
            const e = window.SoundsEngine;
            if (!e || !this.isMounted) return;
            const mainSound = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
            const mainPan   = Math.random() * 2 - 1;
            const mainVol   = Math.random() * 0.5 + 0.5;
            e.play(mainSound, { type: 'effects', pan: mainPan, volume: mainVol, reverb: true });
            if (Math.random() > 0.4) {
                this._later(() => {
                    if (!this.isMounted) return;
                    const echoSound = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
                    e.play(echoSound, {
                        type: 'effects',
                        pan: mainPan > 0 ? -0.9 : 0.9,
                        volume: mainVol * 0.4,
                        reverb: true
                    });
                }, Math.random() * 600 + 200);
            }
            L('thunder', 'гром: ' + mainSound + ' vol=' + mainVol.toFixed(3), ['playThunder()']);
        };

        const triggerLightning = () => {
            const lightningEl = container.querySelector('.woland-menu__lightning');
            if (!lightningEl || !lightningEl.isConnected) return;
            const flashSteps = [
                { opacity: 0.95, duration: 50  },
                { opacity: 0.15, duration: 70  },
                { opacity: 0.80, duration: 40  },
                { opacity: 0.30, duration: 100 },
                { opacity: 1.00, duration: 60  },
                { opacity: 0.00, duration: 500 }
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

        // ---------- экраны кнопок ----------
        this.renderScreen = (screenName, containerEl, animateIn = true) => {
            const config       = this.buttonsConfig[screenName];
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
                    btn.innerHTML = `<span>${btnInfo.text}</span>`;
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
                L('render-screen', 'экран: ' + screenName,
                    ['renderScreen()', 'disabled на время анимации']);
            });
        };

        // ---------- обработка клика по кнопке ----------
        this.handleButtonClick = (btnInfo, containerEl) => {
            if (this.isTransitioning) return;
            if (performance.now() < this._animLock) return;
            this.isTransitioning = true;
            this._vibrate(10);
            L('button-click', 'кнопка: ' + btnInfo.id + ' → ' + btnInfo.action, ['handleButtonClick(btnInfo)']);

            const isModuleAction = [
                'start-story', 'start-endless',
                'module-settings', 'module-about'
            ].includes(btnInfo.action);

            if (btnInfo.sound && !isModuleAction) this._sfx(btnInfo.sound);

            if (btnInfo.action === 'goto-mode') {
                this.renderScreen('mode', containerEl);
                this.isTransitioning = false;
            } else if (btnInfo.action === 'goto-type') {
                this.gameMode = btnInfo.mode;
                this.renderScreen('type', containerEl);
                this.isTransitioning = false;
            } else if (btnInfo.action === 'back-main') {
                this.renderScreen('main', containerEl);
                this.isTransitioning = false;
            } else if (btnInfo.action === 'back-mode') {
                this.renderScreen('mode', containerEl);
                this.isTransitioning = false;
            } else {
                // переход в модуль
                if (isModuleAction) this._sfx('transition', { tailFade: 1.5 });
                this._fadeBuses(0, 0);
                const mEl = containerEl.querySelector('.woland-menu');
                mEl.style.transition = 'opacity 1.5s ease';
                mEl.style.opacity = '0';
                this._later(async () => {
                    if (window.SoundsEngine) {
                        try { window.SoundsEngine.stopAll(); } catch (x) {}
                    }
                    this._musicSource = null;
                    this._musicMode = null;
                    this.isMounted = false;

                    const modFile = (btnInfo.action === 'start-story'      ? 'select.js'
                                   : btnInfo.action === 'start-endless'   ? 'endless.js'
                                   : btnInfo.action === 'module-settings' ? 'settings.js'
                                   : btnInfo.action === 'module-about'    ? 'about.js'
                                   : btnInfo.action + '.js');

                    try {
                        let mod = null;
                        if (btnInfo.action === 'start-story') {
                            mod = await import('./select.js');
                            if (this.gameMode === 'two') { if (mod?.Select)  mod.Select.start('two_players'); }
                            else                         { if (mod?.Select)  mod.Select.start('one_player'); }
                        } else if (btnInfo.action === 'start-endless') {
                            mod = await import('./endless.js');
                            if (this.gameMode === 'two') { if (mod?.Endless) mod.Endless.start('two_players_endless'); }
                            else                         { if (mod?.Endless) mod.Endless.start('one_player_endless'); }
                        } else if (btnInfo.action === 'module-settings') {
                            mod = await import('./settings.js');
                            if (mod?.SettingsMenu) mod.SettingsMenu.start();
                        } else if (btnInfo.action === 'module-about') {
                            mod = await import('./about.js');
                            if (mod?.About) mod.About.start();
                        }
                        L('module-transition', 'переход в модуль: ' + btnInfo.action,
                            ["import('./" + modFile + "')"]);
                    } catch (err) {
                        // ★ НЕСУЩЕСТВУЮЩИЙ БЛОК: экран Error.js, меню НЕ восстанавливаем ★
                        L('module-missing', 'блок не найден: ' + modFile,
                            ["import('./" + modFile + "')"], err, 'error');
                        this.isTransitioning = false;
                        if (window.WError?.blockLoad)      WError.blockLoad(modFile, err);
                        else if (window.WError?.runtime)   WError.runtime('missing module: ' + modFile, err);
                        else console.error('missing module:', modFile, err);
                    }
                }, 1500);
            }
        };

        // ---------- титул → меню: езда + одновременный рост ----------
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
                L('go-to-menu', 'переход в меню: езда + рост ×1.4, duck=0.5', ['goToMenu()']);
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

        // ---------- меню → титул: обратная езда + уменьшение, растяжение НЕ перезапускается ----------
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
                L('back-to-title',
                    'возврат на титул: езда + уменьшение, без повторного растяжения',
                    ['backBtn.onclick']);
            }, T_TRAVEL);
        };

        // ---------- visibilitychange: ставим/снимаем паузу ----------
        this._vis = () => {
            const e = window.SoundsEngine;
            if (!this.isMounted || !e?.ctx) return;
            if (document.hidden) {
                try { e.ctx.suspend(); } catch (x) {}
            } else {
                try { e.ctx.resume(); } catch (x) {}
                this._ensureMusic(0);
            }
        };
        document.addEventListener('visibilitychange', this._vis);
    }
};

window.Menu = Menu;
