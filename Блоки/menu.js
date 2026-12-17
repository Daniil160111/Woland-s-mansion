// Блоки/menu.js
// ============================================================================
// Woland's Mansion — Главное меню. ПОЛНАЯ ВЕРСИЯ.
// ----------------------------------------------------------------------------
// ★ МУЛЬТИПЛЕЕР УБРАН: «Играть» ведёт сразу на экран «Сюжет / ENDLESS».
// ★ КНОПКИ ПЕРЕРАБОТАНЫ: лакированная готическая плашка со скошенными
//   углами, золотая внутренняя рамка, гранёный самоцвет слева, стрелка
//   справа, световой проход по hover, объёмная тень и свечение — никаких
//   «плоских папок из символов».
// ★ КНОПКИ ПОДНЯТЫ: контент меню начинается выше (margin-top 20vh), до
//   ссылки «Титульный экран» остаётся воздушный зазор.
// ★ ЛОГОТИП: стоит НА МЕСТЕ с первой до последней кадры — появление идёт
//   клип-маской снизу вверх (clip-path inset), без scaleY и без «выезда
//   снизу». Позиция и размер меняются ТОЛЬКО при переходе титул ↔ меню
//   (езда слота + равномерный scale).
// ----------------------------------------------------------------------------
// ПЕРЕХОДЫ: из index вуаль БЕЛАЯ, из блоков ЧЁРНАЯ, обе 1.5 c.
// ПОСЛЕДОВАТЕЛЬНОСТЬ: 0 c вуаль уходит и фон виден; 0.7 c маска логотипа +
//   музыка; 1.5 c вибрация [45,90,45] + «Нажмите на экран!».
// ВВОД: кнопки заблокированы на время анимаций (disabled + _animLock).
// ЗВУК: stereo; гром = storm_1..9 + эхо; множители живут в шинах.
// ОШИБКИ: несуществующий блок → WError.blockLoad, меню не восстанавливается.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const MENU_BG = './Текстуры/Меню/Фон.jpg';
const MENU_LIGHTNING = './Текстуры/Меню/Фон-молния.jpg';
const MENU_LOGO = './Текстуры/Меню/Название.jpg';

const T_INTRO = 1500;
const T_LOGO = 700;
const T_READY = 1500;
const T_TRAVEL = 1500;

const BTN_IN_MS = 500, BTN_IN_STEP = 110;
const BTN_OUT_MS = 400, BTN_OUT_STEP = 50;

const THUNDER_SOUNDS = [
  'storm_1', 'storm_2', 'storm_3', 'storm_4', 'storm_5',
  'storm_6', 'storm_7', 'storm_8', 'storm_9'
];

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
  gameMode: 'one',
  duck: 1,
  _titleReady: false,
  _animLock: 0,
  _musicSource: null,
  _musicMode: null,
  _musicFade: null,
  _timers: [],
  _vis: null,
  _key: null,

  // ★ мультиплеера больше нет: play → сразу type ★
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

  _lin(pct) {
    if (Settings.volumeToLinear) return Settings.volumeToLinear(pct);
    const p = clamp(Number(pct) || 0, 0, 150);
    return p <= 100 ? p / 100 : Math.pow(10, 0.12 * (p - 100) / 20);
  },
  _baseMusic() { const b = Settings.bases && Settings.bases.music; return typeof b === 'number' ? b : 0.85; },
  _baseEffects() { const b = Settings.bases && Settings.bases.effects; return typeof b === 'number' ? b : 1.25; },
  getMusicVolume(base = 1.0) { return base * this._lin(Settings.current.masterVolume ?? 100); },
  getEffectsVolume(base = 1.0) { return base * this._lin(Settings.current.effectsVolume ?? 115); },
  _busMusic() { return this._baseMusic() * this._lin(Settings.current.masterVolume ?? 100) * (this.duck ?? 1); },
  _busEffects() { return this._baseEffects() * this._lin(Settings.current.effectsVolume ?? 115); },

  _vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} },
  _later(fn, ms) { const t = setTimeout(() => { try { fn(); } catch (e) {} }, ms); this._timers.push(t); return t; },
  _clearTimers() {
    this._timers.forEach(t => { clearTimeout(t); clearInterval(t); });
    this._timers = [];
    if (this.lightningTimeout) { clearTimeout(this.lightningTimeout); this.lightningTimeout = null; }
    if (this._musicFade) { clearInterval(this._musicFade); this._musicFade = null; }
    if (this._vis) { document.removeEventListener('visibilitychange', this._vis); this._vis = null; }
    if (this._key) { document.removeEventListener('keydown', this._key); this._key = null; }
  },

  _engine() { const e = window.SoundsEngine; if (!e) return null; try { e.init(); } catch (x) {} return e; },
  _sfx(id, opts = {}) {
    const e = window.SoundsEngine; if (!e || !id) return null;
    try { e.setMasterVolume('effects', this._busEffects()); } catch (x) {}
    try { return e.play(id, Object.assign({ type: 'effects', volume: 1 }, opts)); } catch (x) { return null; }
  },
  _fadeBuses(mTo, eTo, steps = 14) {
    const e = window.SoundsEngine; if (!e) return;
    const mF = e.volumes?.music ?? mTo, eF = e.volumes?.effects ?? eTo;
    let k = 0;
    const id = setInterval(() => {
      k = Math.min(1, k + 1 / steps);
      const q = 1 - Math.pow(1 - k, 3);
      try {
        e.setMasterVolume('music', mF + (mTo - mF) * q);
        e.setMasterVolume('effects', eF + (eTo - eF) * q);
      } catch (x) {}
      if (k >= 1) clearInterval(id);
    }, 50);
    this._timers.push(id);
  },

  _stopOtherMusic() {
    const e = window.SoundsEngine; if (!e?.activeSounds) return;
    let n = 0;
    e.activeSounds.forEach(s => {
      try {
        const rec = e._chains?.get?.(s);
        if (rec && rec.type === 'music' && rec.id !== 'menu_theme') { e.stop(s); n++; }
      } catch (x) {}
    });
    if (n) L('stop-other-music', 'чужих источников остановлено: ' + n, ['_stopOtherMusic()']);
  },

  _ensureMusic(delayMs = 0) {
    const run = () => {
      if (!this.isMounted) return;
      const e = this._engine();
      if (!e) { this._later(run, 150); return; }
      if (!e.loadedBuffers || !e.loadedBuffers['menu_theme']) { this._later(run, 120); return; }
      const mode = 'stereo';
      if (this._musicSource && this._musicMode === mode) return;
      if (this._musicSource) { try { e.stop(this._musicSource); } catch (x) {} this._musicSource = null; }
      try { e.setMasterVolume('music', 0); } catch (x) {}
      const src = e.play('menu_theme', { loop: true, type: 'music', loopEndOffset: 0.41, volume: 1 });
      if (!src) { this._later(run, 200); return; }
      this._musicSource = src; this._musicMode = mode;
      e.currentMusicTrack = 'menu_theme';
      try { src.addEventListener('ended', () => { if (this._musicSource === src) this._musicSource = null; }); } catch (x) {}
      const target = this._busMusic();
      let vol = 0; const step = Math.max(target, 0.0001) / 20;
      if (this._musicFade) clearInterval(this._musicFade);
      this._musicFade = setInterval(() => {
        vol += step;
        if (vol >= target) { vol = target; clearInterval(this._musicFade); this._musicFade = null; }
        try { e.setMasterVolume('music', vol); } catch (x) {}
      }, 50);
      try { e.setMasterVolume('effects', this._busEffects()); } catch (x) {}
      L('music-start', 'музыка меню: шина=' + target.toFixed(3) + ', stereo', ["SoundsEngine.play('menu_theme')", 'fadeIn setInterval']);
    };
    if (delayMs > 0) this._later(run, delayMs); else run();
  },

  _introColor(opts) {
    if (opts && (opts.veil === 'white' || opts.veil === 'black')) return opts.veil === 'white' ? '#ffffff' : '#000000';
    try {
      const wo = document.getElementById('white-overlay');
      if (wo && parseFloat(getComputedStyle(wo).opacity) > 0.35) return '#ffffff';
    } catch (e) {}
    return '#000000';
  },

  _adaptLogo(img) {
    if (!img) return;
    const wrap = img.closest('.wm-logo-unroll');
    const apply = () => {
      let kind = 'dark';
      try {
        const c = document.createElement('canvas'); c.width = 8; c.height = 8;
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
    this.gameMode = 'one';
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

        /* 1) СЛОТ — только езда */
        .wm-logo-slot{position:absolute;top:45%;left:50%;transform:translate(-50%,-50%);z-index:9999;width:100%;
          display:flex;justify-content:center;pointer-events:none;
          transition:top ${T_TRAVEL}ms cubic-bezier(.25,1,.5,1),transform ${T_TRAVEL}ms cubic-bezier(.25,1,.5,1);}
        .woland-menu.menu-mode .wm-logo-slot{top:-14vh;transform:translate(-50%,0);}
        /* 2) МАСШТАБ — только размер */
        .wm-logo-scale{transform:scale(1);transform-origin:center center;
          transition:transform ${T_TRAVEL}ms cubic-bezier(.25,1,.5,1);will-change:transform;}
        .woland-menu.menu-mode .wm-logo-scale{transform:scale(1.35);}
        /* 3) ПОЯВЛЕНИЕ: логотип УЖЕ стоит на месте, открывается клип-маской
              снизу вверх — без scaleY и без выездов */
        .wm-logo-unroll{position:relative;width:min(97.5vw,346px);
          clip-path:inset(100% -14% -14% -14%);opacity:0;
          transition:clip-path 1.5s cubic-bezier(.22,.9,.24,1),opacity .35s ease;will-change:clip-path;}
        .wm-logo-unroll.in{clip-path:inset(-14% -14% -14% -14%);opacity:1;}
        .wm-logo-img{display:block;width:100%;height:auto;max-height:52.8vh;object-fit:contain;
          user-select:none;-webkit-user-drag:none;}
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
        /* ★ кнопки подняты: 20vh вместо 34vh — вдали от «Титульный экран» ★ */
        .woland-menu__content{display:flex;flex-direction:column;gap:12px;width:100%;max-width:380px;
          margin-top:20vh;position:relative;transition:margin-top 1.2s cubic-bezier(.25,1,.5,1);}

        /* ============ НОВЫЕ КНОПКИ: готическая лакированная плашка ============ */
        .btn-folder{
          position:relative;display:flex;align-items:center;gap:14px;
          min-height:52px;padding:11px 22px 11px 16px;
          border:0;cursor:pointer;text-align:left;
          background:
            radial-gradient(120% 90% at 50% -20%, rgba(255,120,60,.18), transparent 55%),
            linear-gradient(180deg,#4a1219 0%,#2a0a10 38%,#16050a 62%,#2b0c12 100%);
          clip-path:polygon(16px 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%,0 16px);
          filter:drop-shadow(0 8px 18px rgba(0,0,0,.85)) drop-shadow(0 0 12px rgba(200,31,46,.16));
          transition:transform .18s cubic-bezier(.2,.8,.2,1),filter .25s ease,background .3s ease,opacity .4s ease;
          transform:translateZ(0);
        }
        /* золотая внутренняя рамка */
        .btn-folder::before{
          content:'';position:absolute;inset:3px;pointer-events:none;
          border:1px solid rgba(244,212,136,.40);
          clip-path:polygon(13px 0,100% 0,100% calc(100% - 13px),calc(100% - 13px) 100%,0 100%,0 13px);
          transition:border-color .25s ease;
        }
        /* световой проход */
        .btn-folder::after{
          content:'';position:absolute;inset:0;pointer-events:none;
          background:linear-gradient(115deg,transparent 32%,rgba(255,236,200,.20) 48%,rgba(255,255,255,.32) 52%,transparent 68%);
          transform:translateX(-130%);
          transition:transform .65s cubic-bezier(.3,.7,.2,1);
        }
        .btn-folder:not(:disabled):hover::after,
        .btn-folder.hovered:not(:disabled)::after{transform:translateX(130%);}
        .btn-folder:not(:disabled):hover,
        .btn-folder.hovered:not(:disabled){
          background:
            radial-gradient(120% 90% at 50% -20%, rgba(255,150,70,.34), transparent 60%),
            linear-gradient(180deg,#6d1a24 0%,#3d0e16 40%,#200710 65%,#3d1016 100%);
          transform:translateY(-2px) scale(1.02);
          filter:drop-shadow(0 12px 22px rgba(0,0,0,.9)) drop-shadow(0 0 18px rgba(255,74,82,.35));
        }
        .btn-folder:not(:disabled):hover::before,
        .btn-folder.hovered:not(:disabled)::before{border-color:rgba(255,236,180,.8);}
        .btn-folder:not(:disabled):active{
          transform:translateY(1px) scale(.985);
          filter:drop-shadow(0 5px 12px rgba(0,0,0,.85)) drop-shadow(0 0 10px rgba(255,74,82,.25));
        }
        .btn-folder:disabled{cursor:default;pointer-events:none;opacity:.5;filter:grayscale(.4);}
        .btn-folder:focus-visible{outline:2px solid #f4d488;outline-offset:4px;}
        /* гранёный самоцвет */
        .bf-gem{flex:0 0 auto;width:14px;height:14px;transform:rotate(45deg);
          background:radial-gradient(circle at 35% 30%,#ffe9b0,#d9a441 45%,#7a4d12 75%,#3a2408 100%);
          border:1px solid rgba(255,236,180,.65);
          box-shadow:0 0 10px rgba(217,164,65,.55),inset 0 0 4px rgba(255,240,200,.8);
          transition:box-shadow .25s ease,transform .25s ease;}
        .btn-folder:not(:disabled):hover .bf-gem,
        .btn-folder.hovered:not(:disabled) .bf-gem{
          box-shadow:0 0 16px rgba(255,196,77,.9),inset 0 0 6px rgba(255,246,220,.95);
          transform:rotate(45deg) scale(1.15);}
        /* надпись с тиснением */
        .bf-label{flex:1 1 auto;font-size:clamp(14px,2.2vh,18px);font-weight:700;
          letter-spacing:.14em;text-transform:uppercase;color:#f4e3c8;
          text-shadow:0 1px 0 #1a0508,0 2px 6px rgba(0,0,0,.9),0 0 14px rgba(255,150,80,.18);}
        /* стрелка */
        .bf-arrow{flex:0 0 auto;width:9px;height:9px;
          border-top:2px solid rgba(244,212,136,.75);border-right:2px solid rgba(244,212,136,.75);
          transform:rotate(45deg);opacity:.5;transition:opacity .25s ease,transform .25s ease,border-color .25s ease;}
        .btn-folder:not(:disabled):hover .bf-arrow,
        .btn-folder.hovered:not(:disabled) .bf-arrow{
          opacity:1;transform:rotate(45deg) translate(3px,-3px);border-color:#ffe9b0;}

        @keyframes drop-in{0%{opacity:0;transform:translateY(-70px)}60%{opacity:1;transform:translateY(4px)}
          80%{transform:translateY(-2px)}100%{opacity:1;transform:translateY(0)}}
        @keyframes fall-down{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(90px)}}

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
          .woland-menu.menu-mode .wm-logo-scale{transform:scale(1.05);}
          .woland-menu.menu-mode .wm-logo-slot{top:0vh;}
          .woland-menu__content{margin-top:24vh;max-width:320px;}
          .btn-folder{min-height:48px;padding:9px 16px 9px 13px;gap:11px;}
        }
        @media (prefers-reduced-motion:reduce){
          .woland-menu__intro,.woland-menu__bg-wrapper,.wm-logo-slot,.wm-logo-scale,.wm-logo-unroll,
          .woland-menu__shade,.woland-menu__buttons-screen,.woland-menu__content,.btn-folder,.btn-link,
          .woland-menu__footer,.btn-folder::after{transition-duration:.001s;}
          .woland-menu__press-to-continue.show{animation:none;opacity:1;}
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
    L('start', 'меню отрисовано, mode=' + mode +
      ', вуаль=' + (veil === '#ffffff' ? 'БЕЛАЯ (index)' : 'ЧЁРНАЯ (блок)'),
      ['container.innerHTML = ...', 'this.isMounted = true']);

    this._stopOtherMusic();
    this._engine();

    footerEl.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => { introEl.classList.add('gone'); }));
    this._later(() => { if (introEl.isConnected) introEl.remove(); }, T_INTRO + 120);

    // 0.7 c — маска логотипа открывается снизу вверх (логотип стоит на месте) + музыка
    this._later(() => {
      if (!unrollEl.isConnected) return;
      unrollEl.classList.add('in');
      this._ensureMusic(0);
    }, T_LOGO);

    // 1.5 c — вибрация, надпись, разблокировка
    this._later(() => {
      if (!pressText.isConnected) return;
      pressText.style.opacity = '1';
      pressText.classList.add('show');
      titleScreen.style.pointerEvents = 'auto';
      this._titleReady = true;
      this._vibrate([45, 90, 45]);
      L('title-ready', 'титул готов к клику (1.5 c)', ["pressText.classList.add('show')", 'vibrate [45,90,45]']);
    }, T_READY);

    // ---------- молнии + гром ----------
    const playThunder = () => {
      const e = window.SoundsEngine;
      if (!e || !this.isMounted) return;
      const s = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
      const pan = Math.random() * 2 - 1;
      const vol = Math.random() * 0.5 + 0.5;
      e.play(s, { type: 'effects', pan, volume: vol, reverb: true });
      if (Math.random() > 0.4) {
        this._later(() => {
          if (!this.isMounted) return;
          const s2 = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
          e.play(s2, { type: 'effects', pan: pan > 0 ? -0.9 : 0.9, volume: vol * 0.4, reverb: true });
        }, Math.random() * 600 + 200);
      }
      L('thunder', 'гром: ' + s + ' vol=' + vol.toFixed(3), ['playThunder()']);
    };
    const triggerLightning = () => {
      const el = container.querySelector('.woland-menu__lightning');
      if (!el || !el.isConnected) return;
      const steps = [
        { o: 0.95, d: 50 }, { o: 0.15, d: 70 }, { o: 0.80, d: 40 },
        { o: 0.30, d: 100 }, { o: 1.00, d: 60 }, { o: 0.00, d: 500 }
      ];
      playThunder();
      let i = 0;
      const run = () => {
        if (!el.isConnected) return;
        if (i >= steps.length) { el.style.opacity = '0'; return; }
        el.style.transition = `opacity ${steps[i].d / 1000}s ease`;
        el.style.opacity = steps[i].o;
        i++;
        this._later(run, steps[i - 1].d);
      };
      run();
      L('lightning', 'вспышка молнии', ['triggerLightning()']);
    };
    const scheduleLightning = () => {
      this.lightningTimeout = setTimeout(() => {
        if (!this.isMounted) return;
        triggerLightning();
        scheduleLightning();
      }, Math.random() * 9000 + 6000);
    };
    scheduleLightning();

    // ---------- экраны кнопок ----------
    this.renderScreen = (screenName, containerEl, animateIn = true) => {
      const config = this.buttonsConfig[screenName];
      const box = containerEl.querySelector('#menu-buttons-container');
      if (!config || !box) return;
      const old = [...box.querySelectorAll('.btn-folder')];

      const hideOld = () => new Promise(resolve => {
        if (!old.length) return resolve();
        const total = BTN_OUT_MS + (old.length - 1) * BTN_OUT_STEP + 60;
        this._animLock = Math.max(this._animLock, performance.now() + total);
        old.forEach((btn, index) => {
          btn.disabled = true;
          btn.classList.remove('hovered');
          btn.style.animation = 'none'; void btn.offsetWidth;
          btn.style.animation = `fall-down ${BTN_OUT_MS}ms cubic-bezier(.4,0,1,1) ${(old.length - 1 - index) * BTN_OUT_STEP}ms forwards`;
        });
        this._later(resolve, total);
      });

      const renderNew = () => {
        if (!box.isConnected) return;
        box.innerHTML = '';
        const total = animateIn ? BTN_IN_MS + (config.length - 1) * BTN_IN_STEP + 60 : 0;
        if (animateIn) this._animLock = Math.max(this._animLock, performance.now() + total);

        config.forEach((info, index) => {
          const btn = document.createElement('button');
          btn.className = 'btn-folder';
          btn.id = info.id;
          btn.type = 'button';
          btn.innerHTML = `<i class="bf-gem" aria-hidden="true"></i><span class="bf-label">${info.text}</span><i class="bf-arrow" aria-hidden="true"></i>`;
          box.appendChild(btn);

          const unlock = () => { if (btn.isConnected && btn.disabled) btn.disabled = false; };
          if (animateIn) {
            btn.disabled = true;
            btn.style.opacity = '0';
            const d = index * BTN_IN_STEP;
            btn.style.animation = `drop-in ${BTN_IN_MS}ms cubic-bezier(.2,.8,.2,1) ${d}ms forwards`;
            btn.addEventListener('animationend', unlock, { once: true });
            this._later(unlock, BTN_IN_MS + d + 80);
          } else { btn.style.opacity = '1'; btn.disabled = false; }

          btn.addEventListener('pointerenter', () => { if (!btn.disabled) btn.classList.add('hovered'); });
          btn.addEventListener('pointerleave', () => btn.classList.remove('hovered'));
          btn.addEventListener('pointerdown', () => { if (btn.disabled) return; btn.classList.add('hovered'); this._vibrate(8); });
          btn.addEventListener('pointerup', () => btn.classList.remove('hovered'));
          btn.addEventListener('pointercancel', () => btn.classList.remove('hovered'));
          btn.onclick = () => {
            if (btn.disabled || this.isTransitioning) return;
            if (performance.now() < this._animLock) return;
            this.handleButtonClick(info, containerEl);
          };
        });
      };

      hideOld().then(() => {
        if (!box.isConnected) return;
        renderNew();
        this.currentScreen = screenName;
        L('render-screen', 'экран: ' + screenName, ['renderScreen()', 'disabled на время анимации']);
      });
    };

    // ---------- клик ----------
    this.handleButtonClick = (btnInfo, containerEl) => {
      if (this.isTransitioning || performance.now() < this._animLock) return;
      this.isTransitioning = true;
      this._vibrate(10);
      L('button-click', 'кнопка: ' + btnInfo.id + ' → ' + btnInfo.action, ['handleButtonClick(btnInfo)']);

      const isModuleAction = ['start-story', 'start-endless', 'module-settings', 'module-about'].includes(btnInfo.action);
      if (btnInfo.sound && !isModuleAction) this._sfx(btnInfo.sound);

      if (btnInfo.action === 'goto-type') {
        this.gameMode = 'one';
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
          this._musicSource = null; this._musicMode = null; this.isMounted = false;

          const modFile = (btnInfo.action === 'start-story' ? 'select.js'
            : btnInfo.action === 'start-endless' ? 'endless.js'
            : btnInfo.action === 'module-settings' ? 'settings.js'
            : btnInfo.action === 'module-about' ? 'about.js'
            : btnInfo.action + '.js');
          try {
            let mod = null;
            if (btnInfo.action === 'start-story') {
              mod = await import('./select.js');
              if (mod?.Select) mod.Select.start('one_player');
            } else if (btnInfo.action === 'start-endless') {
              mod = await import('./endless.js');
              if (mod?.Endless) mod.Endless.start('one_player_endless');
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

    // ---------- титул → меню ----------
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
      this._later(() => this.renderScreen('main', container, true), 100);
      this._later(() => {
        backBtn.style.transition = 'opacity 1s ease';
        backBtn.style.opacity = '1';
        backBtn.disabled = false;
        this.isTransitioning = false;
        L('go-to-menu', 'переход в меню: езда + рост ×1.35, duck=0.5', ['goToMenu()']);
      }, T_TRAVEL);
    };
    titleScreen.onclick = () => goToMenu();

    this._key = ev => {
      if (!this.isMounted) return;
      if ((ev.key === 'Enter' || ev.key === ' ') && this._titleReady && this.currentState === 'title') {
        ev.preventDefault(); goToMenu();
      }
    };
    document.addEventListener('keydown', this._key);

    // ---------- меню → титул (маска НЕ перезапускается) ----------
    backBtn.onclick = () => {
      if (this.isTransitioning || performance.now() < this._animLock) return;
      this.isTransitioning = true;
      this.currentState = 'title';
      this.duck = 1;
      this._vibrate(8);
      this._sfx('btn_back');
      backBtn.style.opacity = '0';
      backBtn.disabled = true;
      this.currentScreen = 'main';
      const box = container.querySelector('#menu-buttons-container');
      if (box) [...box.querySelectorAll('.btn-folder')].forEach(b => { b.disabled = true; });
      this._animLock = performance.now() + T_TRAVEL;
      menuEl.classList.remove('menu-mode', 'dark-shade');
      this._titleReady = false;
      titleScreen.style.pointerEvents = 'none';
      pressText.classList.remove('show');
      pressText.style.opacity = '0';
      this._fadeBuses(this._busMusic(), this._busEffects());
      this._later(() => { if (box && box.isConnected) box.innerHTML = ''; }, 650);
      this._later(() => {
        if (!pressText.isConnected) return;
        pressText.style.opacity = '1';
        pressText.classList.add('show');
        titleScreen.style.pointerEvents = 'auto';
        this._titleReady = true;
        this.isTransitioning = false;
        this._vibrate([45, 90, 45]);
        L('back-to-title', 'возврат на титул: езда + уменьшение, маска не перезапускается', ['backBtn.onclick']);
      }, T_TRAVEL);
    };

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
