// Блоки/settings.js
// ============================================================================
// Woland's Mansion — Настройки. ЖИДКОЕ СТЕКЛО.
// ----------------------------------------------------------------------------
// • НАСТОЯЩЕЕ преломление: feDisplacementMap по карте нормалей (canvas → SVG),
//   применяется через backdrop-filter: url() к РЕАЛЬНЫМ пикселям фона.
//   Никаких клонов текста.
// • ВСЕ шайбы настроек — голая линия, строго горизонтально.
// • ТОЛЬКО капля категорий имеет фон-капсулу → меняет высоту внутри контура.
// • Несжимаемая жидкость: давление p=x/(1−x), стенка держит, капля сжимается.
// • Перелистывание: чем дальше — тем быстрее (время ≈ одинаковое), быстро.
// • Музыка: принудительный native loop + watchdog.
// • Оптимизация: фильтр только на движущейся шайбе, сон в покое,
//   0 layout-чтений в кадре, FPS-watchdog с авто-деградацией.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const MUSIC_ID   = 'menu_settings_theme';
const MUSIC_PATH = './Звуки/Меню/Настройки.opus';
const DEMO_ID    = 'audio_demo';
const DEMO_PATH  = './Звуки/Эффекты/Выбор.wav';
const BASE       = 0.8;

const TABS = [
  { id: 'audio',      label: 'Звук' },
  { id: 'brightness', label: 'Яркость' },
  { id: 'graphics',   label: 'Графика' },
  { id: 'system',     label: 'Система' }
];

const UI_FALLBACK = { btn_click: 0.30, btn_select: 0.30, btn_back: 0.35, transition: 0.50, reset: 0.50 };

// ============================================================================
// ★ ФИЗИКА ★
// ============================================================================
const SPRING_RELEASE = { k: 210, c: 29.0 };   // ζ ≈ 1.00 — вода, без колебаний
const SPRING_DRAG    = { k: 760, c: 57.9 };   // ζ ≈ 1.05
const BRAKE_MS = 70, BRAKE_DAMP = 78;

const STRETCH_DIV = 1150, STRETCH_MAX = 0.42;
const VOLUME_POW = 0.55;
const SKEW_MAX = 4.5;
const VEL_SMOOTH = 28;
const DEAD_PX = 0.3;

const TRACK_PAD = 18;                          // линия ближе к краям карточки
const LINE_THUMB_TOP = 36;
const THUMB_R = 14;

// несжимаемая жидкость
const PRESS_SOFT    = 56;
const COMPRESS_MAX  = 0.34;
const WALL_PUSH_MAX = 6;
const COMP_SMOOTH   = 20;

// капля категорий — единственная с фоном
const PILL_Y_LIMIT = 5;
const PILL_Y_WALL  = 0.30;
const TENSION_K    = 26;

// 3D-нажатие
const PRESS_DEPTH  = 0.17;
const PRESS_SHADOW = 6;
const FORCE_SMOOTH = 18;

// ★ перелистывание: адаптивная скорость по расстоянию ★
const PILL_K_BASE = 400;                       // ω≈20 → оседание ~0.20 с
const PILL_ZETA   = 1.0;
const PILL_DIST_REF = 240;                     // px, при которых ускорение ×2
const PILL_BOOST_MAX = 1.15;

const PAGE_K_BASE = 340;
const PAGE_Z_BASE = 0.92, PAGE_Z_MIN = 0.44, PAGE_SPEED_REF = 2200;
const PAGE_DIST_REF = 1.6;                     // в «страницах»

const BREATH_AMP = 0.35, BREATH_HZ = 0.2;
const HAPTIC_STEP_PX = 13;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('settings', a, m, c, e); } catch (x) {} };

// ============================================================================
// ★ КАРТЫ НОРМАЛЕЙ ДЛЯ НАСТОЯЩЕГО ПРЕЛОМЛЕНИЯ ★
// Генерируются ОДИН раз на canvas → data-URL → feImage → feDisplacementMap.
// R = смещение по X, G = смещение по Y, 128 = нейтраль.
// Центр линзы плоский (искажений нет), кромка — сильный изгиб (t³).
// ============================================================================
const LensMaps = {
  _circle: null, _cap: null, _host: null, ready: false, supported: false,

  _makeCircle(N = 72) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(N, N);
    const d = img.data;
    for (let y = 0; y < N; y++) {
      const ny = (y + 0.5) / N * 2 - 1;
      for (let x = 0; x < N; x++) {
        const nx = (x + 0.5) / N * 2 - 1;
        const r = Math.sqrt(nx * nx + ny * ny);
        let R = 128, G = 128;
        if (r < 1 && r > 1e-5) {
          // профиль выпуклой линзы: плоско в центре, резко у кромки
          const t = r;
          const s = t * t * t * (0.55 + 0.45 * t);
          const ux = nx / r, uy = ny / r;
          R = 128 + ux * s * 127;
          G = 128 + uy * s * 127;
        }
        const i = (y * N + x) * 4;
        d[i] = clamp(R, 0, 255); d[i + 1] = clamp(G, 0, 255); d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  },

  // капсула: плоская середина → изгиб только по вертикали у верхней/нижней кромки,
  // скруглённые концы → сильный изгиб по нормали (как настоящее стекло-пилюля)
  _makeCapsule(W = 192, H = 56) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const cx = W / 2, cy = H / 2, rad = H / 2;
    const halfLen = Math.max(0, cx - rad);
    for (let y = 0; y < H; y++) {
      const py = (y + 0.5) - cy;
      for (let x = 0; x < W; x++) {
        const px = (x + 0.5) - cx;
        const dx = Math.max(0, Math.abs(px) - halfLen) * (px < 0 ? -1 : 1);
        const len = Math.sqrt(dx * dx + py * py);
        const t = len / rad;
        let R = 128, G = 128;
        if (t < 1 && len > 1e-5) {
          const s = t * t * t * (0.5 + 0.5 * t);
          const ux = dx / len, uy = py / len;
          R = 128 + ux * s * 127;
          G = 128 + uy * s * 127;
        }
        const i = (y * W + x) * 4;
        d[i] = clamp(R, 0, 255); d[i + 1] = clamp(G, 0, 255); d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  },

  init() {
    if (this.ready) return this.supported;
    this.ready = true;
    // backdrop-filter: url() — Chromium. Safari/FF → мягкий фолбэк без клонов.
    const ua = navigator.userAgent || '';
    const isChromium = /Chrome\/|Chromium\/|Edg\//.test(ua) && !/OPR\//.test(ua);
    const hasBF = CSS?.supports?.('backdrop-filter', 'blur(2px)') || CSS?.supports?.('-webkit-backdrop-filter', 'blur(2px)');
    if (!isChromium || !hasBF) { this.supported = false; return false; }
    try {
      this._circle = this._makeCircle();
      this._cap = this._makeCapsule();
      const host = document.createElement('div');
      host.id = 'wm-lens-defs';
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;opacity:0;';
      host.innerHTML = `
        <svg width="0" height="0" style="position:absolute">
          <defs>
            <filter id="wm-lens-thumb" x="0%" y="0%" width="100%" height="100%"
                    filterUnits="objectBoundingBox" color-interpolation-filters="sRGB">
              <feImage result="map" x="0" y="0" width="100%" height="100%"
                       preserveAspectRatio="none" href="${this._circle}"/>
              <feDisplacementMap in="SourceGraphic" in2="map" scale="15"
                                 xChannelSelector="R" yChannelSelector="G"/>
            </filter>
            <filter id="wm-lens-pill" x="0%" y="0%" width="100%" height="100%"
                    filterUnits="objectBoundingBox" color-interpolation-filters="sRGB">
              <feImage result="map" x="0" y="0" width="100%" height="100%"
                       preserveAspectRatio="none" href="${this._cap}"/>
              <feDisplacementMap in="SourceGraphic" in2="map" scale="26"
                                 xChannelSelector="R" yChannelSelector="G"/>
            </filter>
          </defs>
        </svg>`;
      document.body.appendChild(host);
      this._host = host;
      this.supported = true;
      L('lens-maps', 'карты нормалей готовы: настоящее преломление включено', ['feDisplacementMap', 'backdrop-filter: url()']);
      return true;
    } catch (e) {
      this.supported = false;
      L('lens-maps', 'карты недоступны — фолбэк', ['LensMaps.init()'], e, 'warn');
      return false;
    }
  },

  destroy() {
    if (this._host) { this._host.remove(); this._host = null; }
    this.ready = false; this.supported = false;
    this._circle = this._cap = null;
  }
};

// ============================================================================
// ★ КАДРОВЫЙ ЦИКЛ ★
// ============================================================================
const Ticker = {
  _subs: new Map(), _raf: null, _last: 0,
  add(id, fn) { this._subs.set(id, fn); this._start(); },
  del(id) { this._subs.delete(id); if (!this._subs.size) this._stop(); },
  _start() {
    if (this._raf !== null) return;
    this._last = performance.now();
    const loop = (now) => {
      this._raf = requestAnimationFrame(loop);
      let dt = (now - this._last) / 1000;
      this._last = now;
      if (dt > 0.05) dt = 0.05;
      if (dt <= 0) return;
      this._subs.forEach(fn => { try { fn(dt); } catch (e) {} });
    };
    this._raf = requestAnimationFrame(loop);
  },
  _stop() { if (this._raf !== null) { cancelAnimationFrame(this._raf); this._raf = null; } }
};

// аналитическая пружина ζ≈1 (вода, без колебаний)
function springStep(x, v, target, k, c, dt) {
  const w = Math.sqrt(k), z = c / (2 * w);
  if (Math.abs(z - 1) < 0.025) {
    const A = x - target, B = v + w * A, e = Math.exp(-w * dt);
    const nx = target + (A + B * dt) * e;
    const nv = (B - w * (A + B * dt)) * e;
    if (Math.abs(nx - target) < DEAD_PX && Math.abs(nv) < 2) return [target, 0];
    return [nx, nv];
  }
  const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
  let px = x, pv = v;
  for (let i = 0; i < steps; i++) { const a = k * (target - px) - c * pv; pv += a * h; px += pv * h; }
  if (Math.abs(px - target) < DEAD_PX && Math.abs(pv) < 2) return [target, 0];
  return [px, pv];
}

// пружина с любым ζ — для страниц (быстрый флик = заметная доводка)
function springAny(x, v, target, k, c, dt) {
  const w = Math.sqrt(k), z = c / (2 * w), A = x - target, B = v;
  if (Math.abs(z - 1) < 0.02) {
    const e = Math.exp(-w * dt), Bb = B + w * A;
    const nx = target + (A + Bb * dt) * e, nv = (Bb - w * (A + Bb * dt)) * e;
    if (Math.abs(nx - target) < 0.002 && Math.abs(nv) < 0.05) return [target, 0];
    return [nx, nv];
  }
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt);
    const cs = Math.cos(wd * dt), sn = Math.sin(wd * dt);
    const C1 = A, C2 = (B + z * w * A) / wd;
    const nx = target + e * (C1 * cs + C2 * sn);
    const nv = e * ((-z * w) * (C1 * cs + C2 * sn) + wd * (-C1 * sn + C2 * cs));
    if (Math.abs(nx - target) < 0.002 && Math.abs(nv) < 0.05) return [target, 0];
    return [nx, nv];
  }
  const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
  let px = x, pv = v;
  for (let i = 0; i < steps; i++) { const a = k * (target - px) - c * pv; pv += a * h; px += pv * h; }
  if (Math.abs(px - target) < 0.002 && Math.abs(pv) < 0.05) return [target, 0];
  return [px, pv];
}

function smoothTo(cur, target, dt, rate) { return cur + (target - cur) * Math.min(1, dt * rate); }

// ★ несжимаемая жидкость ★
function fluidPressure(over) { const x = Math.min(0.95, Math.max(0, over) / PRESS_SOFT); return x / (1 - x); }
function fluidCompress(p) { return COMPRESS_MAX * (1 - Math.exp(-p * 0.9)); }
function wallPush(p) { return WALL_PUSH_MAX * (1 - Math.exp(-p * 0.55)); }

// ★ адаптивная жёсткость: дальше цель → быстрее едем, время ≈ то же ★
function adaptiveSpring(baseK, zeta, dist, ref, boostMax) {
  const boost = 1 + Math.min(boostMax, Math.abs(dist) / ref);
  const k = baseK * boost * boost;
  return { k, c: 2 * zeta * Math.sqrt(k) };
}

const TIPS = {
  masterVol: 'Громкость музыки настроек и всего, кроме звуков эффектов. 100% = уровень устройства, 101–150% — усиление (+0.12 дБ/%).',
  effectsVol: 'Громкость игровых эффектов: шаги, двери, предметы, демо-звук. Та же кривая дБ.',
  audioMode: 'Режим воспроизведения. При смене играет демо-звук в новом режиме.',
  brightness: 'Общая яркость: 0–150 пунктов, нижняя граница задаётся порогом ниже.',
  minBrightness: 'Нижний порог яркости: при 0% основной яркости видно именно его.',
  shadows: 'Качество теней. Выше — реалистичнее, но тяжелее для устройства.',
  realisticLight: 'Качество и реалистичность освещения сцен.',
  render3D: 'Качество 3D-рендеринга объектов и окружения.',
  textureQuality: 'Детализация текстур поверхностей.',
  drawDistance: 'Как далеко видны объекты. Влияет на производительность.',
  resetAll: 'Вернуть все настройки к заводским. Игра перезапустится.',
  clearCache: 'Очистить кэш медиа и кода. Игра перезапустится.',
  clearShaders: 'Очистить кэш GPU-шейдеров. Они пересоберутся автоматически.',
  saveLogs: 'Сохранить логи работы приложения в файл wm.logs.txt.'
};

export const SettingsMenu = {
  activeCategory: 'audio',
  hasUnsavedChanges: false,
  currentTab: 'audio',

  _active: false, _uiLockUntil: 0, _musicSource: null, _demoSource: null,
  _musicToken: 0, _musicLoading: null, _musicRetry: false, _musicWatch: null,
  _visHandler: null, _ro: null, _reducedMotion: false, _tip: null,
  _tipHandler: null, _tipHost: null, _dialogOpen: false, _pendingDemo: null,
  _snapshot: null, _canVib: false, _leaving: false,
  _pageX: 0, _pageV: 0, _pageShown: -1, _viewW: 0, _breathT: 0, _trackCss: '',
  _dirtyTimer: null, _saveBtn: null, _liveVals: null, _layerIdx: -1,
  _layout: null, _refract: false, _dtAvg: 0.016, _slowFrames: 0, _perfLow: false,
  _liq: new Map(),
  _ph: {
    x:0, v:0, target:0, y:0, vy:0, yT:0, vSmooth:0, _dt:0.016,
    dragging:false, force:0, forceS:0, hold:0, pressX:0, brakeUntil:0,
    over:0, comp:0, wallSide:0,
    pathAcc:0, lastVib:0, touchF:0, _lastX:null, _rect:null, _wallVib:false,
    centers:[], segW:0, pad:5, halfW:0, capR:21, downX:0, downT:0, moved:false, downIdx:0,
    _css:'', _f:-1, _c:-1
  },

  // ==================== ВИБРАЦИЯ ====================
  _buzz(ms, el) {
    if (this._canVib) { try { navigator.vibrate(ms); } catch (e) {} return; }
    if (el && el.classList) {
      el.classList.remove('hapt'); void el.offsetWidth; el.classList.add('hapt');
      setTimeout(() => el.classList.remove('hapt'), 120);
    }
  },
  _hapticMove(st, dt) {
    if (!this._canVib) return;
    const speed = Math.abs(st.vSmooth);
    if (st.downT && speed > 25) {
      st.pathAcc += speed * dt;
      if (st.pathAcc >= HAPTIC_STEP_PX) {
        st.pathAcc = 0;
        const now = performance.now();
        if (now - st.lastVib > 25) {
          try { navigator.vibrate(Math.round(clamp(3 + st.forceS * 5 + speed / 900, 3, 9))); } catch (e) {}
          st.lastVib = now;
        }
      }
    }
    if (st.comp > 0.10 && !st._wallVib) {
      st._wallVib = true;
      const q = Math.round(clamp(8 + st.comp * 44, 8, 22));
      try { navigator.vibrate([q, 12, Math.round(q * 0.7)]); } catch (e) {}
    } else if (st.comp < 0.04) st._wallVib = false;
  },
  _pressFrom(e, st) {
    if (e.pointerType === 'mouse') return 0.5;
    if (e.pressure > 0.01 && e.pressure !== 0.5) return clamp((e.pressure - 0.15) / 0.85, 0, 1);
    const f = st?.touchF || 0;
    if (f > 0.01) return clamp(f * 1.35, 0, 1);
    if (e.width > 0 && e.height > 0) return clamp((e.width * e.height - 100) / 700, 0.15, 1);
    return 0.4;
  },
  _playFree(name) {
    const eng = window.SoundsEngine;
    if (!eng) return;
    try { eng.play(name, { type: 'effects', dolby: false, volume: 1.0 }); } catch (e) {}
  },

  // ==================== ГРЯЗНО/ЧИСТО ====================
  _snapEq() {
    const a = this._snapshot || {}, b = Settings.current || {};
    for (const k in b) if (a[k] !== b[k]) return false;
    for (const k in a) if (a[k] !== b[k]) return false;
    return true;
  },
  _syncDirty() {
    if (this._dirtyTimer) return;
    this._dirtyTimer = setTimeout(() => {
      this._dirtyTimer = null;
      const d = !this._snapEq();
      this.hasUnsavedChanges = d;
      if (this._saveBtn) this._saveBtn.classList.toggle('show', d);
    }, 160);
  },
  _syncDirtyNow() {
    if (this._dirtyTimer) { clearTimeout(this._dirtyTimer); this._dirtyTimer = null; }
    const d = !this._snapEq();
    this.hasUnsavedChanges = d;
    if (this._saveBtn) this._saveBtn.classList.toggle('show', d);
  },

  // ==================== ВХОД / ВЫХОД ====================
  start() {
    const container = document.getElementById('game-container');
    if (!container) throw new Error('game-container not found');
    Settings.init();
    if (window.SoundsEngine) window.SoundsEngine.init();

    this._active = true; this._leaving = false;
    this._uiLockUntil = 0; this._dialogOpen = false; this._musicRetry = false;
    this._canVib = typeof navigator !== 'undefined' && !!navigator.vibrate;
    this._liq.clear();
    this._pageX = 0; this._pageV = 0; this._pageShown = -1; this._breathT = 0; this._trackCss = '';
    this._layerIdx = -1; this._dtAvg = 0.016; this._slowFrames = 0; this._perfLow = false;
    this._liveVals = { brightness: Settings.current.brightness, minBrightness: Settings.current.minBrightness };
    this._snapshot = Object.assign({}, Settings.current);
    this.hasUnsavedChanges = false;
    this._reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._refract = LensMaps.init();

    this.applyEngineVolumes(0);
    this._renderShell(container);
    this._layout = container.querySelector('.settings-layout');
    if (this._refract) this._layout.classList.add('refract');
    this._saveBtn = container.querySelector('#btn-settings-save');
    this._initPill();
    this._bindWobble(container);
    this._startMusic();
    this._preloadDemo();
    this._bindTooltips(container);

    Ticker.add('settings-tick', (dt) => this._tick(dt));
    this._applyLayerHints(TABS.findIndex(t => t.id === this.currentTab));

    if (!this._reducedMotion && this._layout.animate) {
      this._layout.animate([{ opacity: 0, transform: 'scale(.99)' }, { opacity: 1, transform: 'none' }],
        { duration: 240, easing: 'cubic-bezier(.22,.61,.36,1)' });
    }

    this._visHandler = () => {
      const eng = window.SoundsEngine;
      if (!this._active || !eng || !eng.ctx) return;
      if (document.hidden) { try { eng.ctx.suspend(); } catch (e) {} }
      else { try { eng.ctx.resume(); } catch (e) {} this._tryMusicRetry(); this._ensureLoop(); }
    };
    document.addEventListener('visibilitychange', this._visHandler);

    L('open', 'настройки: настоящее преломление=' + this._refract, ['SettingsMenu.start()', 'LensMaps.init()']);
  },

  async leave() {
    if (this._leaving) return;
    this._leaving = true;
    this._active = false;
    this._musicToken++;
    this._stopDemo();
    Ticker.del('settings-tick');
    this._applyLayerHints(-1);

    const wasClean = this._snapEq();
    if (!wasClean && this._snapshot) {
      Settings.current = Object.assign({}, this._snapshot);
      Settings.apply();
    }

    const FADE = this._reducedMotion ? 200 : 1500;
    this._stopMusic(FADE);

    let veil = document.getElementById('settings-exit-veil');
    if (!veil) {
      veil = document.createElement('div');
      veil.id = 'settings-exit-veil';
      veil.style.cssText = 'position:absolute;inset:0;z-index:90;background:#050407;opacity:0;pointer-events:none;transition:opacity ' + FADE + 'ms cubic-bezier(.4,0,.2,1);';
      (this._layout || document.body).appendChild(veil);
    }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    veil.style.opacity = '1';
    if (this._layout && this._layout.animate && !this._reducedMotion) {
      this._layout.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(.55)' }],
        { duration: FADE, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    }
    await new Promise(r => setTimeout(r, FADE));
    this._cleanup();
    L('close', 'выход: затемнение ' + FADE + 'мс', ['leave()']);
  },

  _cleanup() {
    Ticker.del('settings-tick');
    this._unbindTooltips();
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._visHandler) { document.removeEventListener('visibilitychange', this._visHandler); this._visHandler = null; }
    if (this._dirtyTimer) { clearTimeout(this._dirtyTimer); this._dirtyTimer = null; }
    if (this._musicWatch) { clearInterval(this._musicWatch); this._musicWatch = null; }
    this._musicSource = null; this._saveBtn = null; this._layout = null;
    LensMaps.destroy();
  },

  // ==================== МУЗЫКА: ГАРАНТИРОВАННЫЙ БЕСКОНЕЧНЫЙ ЦИКЛ ====================
  _ensureMusicBuffer(eng) {
    if (eng.loadedBuffers[MUSIC_ID] || this._musicLoading) return;
    this._musicLoading = (async () => {
      try {
        const res = await fetch(new URL(MUSIC_PATH, document.baseURI).href, { cache: 'force-cache' });
        if (!res.ok) throw new Error(res.status);
        const buf = await eng.ctx.decodeAudioData(await res.arrayBuffer());
        if (!eng.loadedBuffers[MUSIC_ID]) { eng.loadedBuffers[MUSIC_ID] = buf; eng.normGain[MUSIC_ID] = 1; }
      } catch (e) { L('music-fetch', 'музыка не загружена', ['fetch(MUSIC_PATH)'], e, 'warn'); }
      finally { this._musicLoading = null; }
    })();
  },

  // ★ принудительно включаем native loop на возвращённом источнике ★
  _forceLoop(src) {
    const eng = window.SoundsEngine;
    const buf = eng?.loadedBuffers?.[MUSIC_ID];
    if (!src || !buf) return;
    try {
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = buf.duration;
    } catch (e) {}
    // страховка: если движок всё равно остановит — мгновенный перезапуск
    try {
      src.addEventListener('ended', () => {
        if (!this._active || this._leaving) return;
        if (this._musicSource === src) { this._musicSource = null; this._restartLoop(0); }
      });
    } catch (e) {}
  },
  _restartLoop(offset) {
    const eng = window.SoundsEngine;
    if (!eng || !this._active || this._leaving) return;
    if (!eng.loadedBuffers[MUSIC_ID]) { this._musicRetry = true; return; }
    try {
      const src = eng.play(MUSIC_ID, {
        type: 'music', loop: true, loopEndOffset: 0, volume: 1.0,
        offset: offset || 0, dolby: Settings.current.audioMode === 'dolby'
      });
      if (!src) { this._musicRetry = true; return; }
      this._musicSource = src;
      this._forceLoop(src);
      this._musicRetry = false;
    } catch (e) { this._musicRetry = true; }
  },
  // периодический надзор: цикл жив? громкость шины на месте?
  _ensureLoop() {
    const eng = window.SoundsEngine;
    if (!eng || !this._active || this._leaving) return;
    if (!this._musicSource) { this._restartLoop(0); return; }
    if (this._musicSource.loop !== true) this._forceLoop(this._musicSource);
  },
  async _startMusic() {
    const eng = window.SoundsEngine;
    if (!eng || this._musicSource) return;
    const token = ++this._musicToken;
    this._ensureMusicBuffer(eng);
    for (let i = 0; i < 600 && this._active; i++) {
      if (eng.loadedBuffers[MUSIC_ID]) break;
      await new Promise(r => setTimeout(r, 80));
    }
    if (token !== this._musicToken || !this._active) return;
    if (!eng.loadedBuffers[MUSIC_ID]) { this._musicRetry = true; return; }
    try {
      eng.setDolbyIntensity(100);
      eng.setMasterVolume('music', 0);
      this._restartLoop(0);
      this._fadeBus('music', this._musicBusTarget(), 700);
      if (this._musicWatch) clearInterval(this._musicWatch);
      this._musicWatch = setInterval(() => this._ensureLoop(), 1200);
      L('music-start', 'музыка настроек: бесконечный цикл + надзор', ['_forceLoop(src)', 'setInterval(_ensureLoop,1200)']);
    } catch (e) { L('music-start', 'ошибка запуска музыки', ['_startMusic()'], e, 'error'); }
  },
  _tryMusicRetry() {
    if (this._musicRetry && this._active && !this._musicSource) { this._musicRetry = false; this._restartLoop(0); }
  },
  _stopDemo() {
    if (this._demoSource && window.SoundsEngine) { try { window.SoundsEngine.stop(this._demoSource); } catch (e) {} }
    this._demoSource = null;
  },
  async _loadDemoBuffer() {
    const eng = window.SoundsEngine;
    if (!eng || eng.loadedBuffers[DEMO_ID]) return true;
    try {
      const res = await fetch(new URL(DEMO_PATH, document.baseURI).href);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = await eng.ctx.decodeAudioData(await res.arrayBuffer());
      if (buf) { eng.loadedBuffers[DEMO_ID] = buf; return true; }
    } catch (e) { L('demo-fetch', 'демо не загружено', ['fetch(DEMO_PATH)'], e, 'warn'); }
    return false;
  },
  async _preloadDemo() {
    if (await this._loadDemoBuffer()) {
      if (this._pendingDemo) { const m = this._pendingDemo; this._pendingDemo = null; this._playDemoForMode(m); }
    }
  },
  _playDemoForMode(mode) {
    const eng = window.SoundsEngine;
    if (!eng) return;
    if (!eng.loadedBuffers[DEMO_ID]) {
      this._pendingDemo = mode;
      this._loadDemoBuffer().then(ok => {
        const m = this._pendingDemo; this._pendingDemo = null;
        if (ok && m) this._playDemoForMode(m); else if (!ok) this._playFree('btn_select');
      });
      return;
    }
    this._stopDemo();
    const opts = { type: 'effects', modeOverride: mode, volume: 1.0 };
    if (mode === 'stereo') opts.channelGains = [0.4, 0.6];
    if (mode === 'dolby')  opts.panSweep = true;
    const src = eng.play(DEMO_ID, opts);
    if (src) {
      this._demoSource = src;
      src.addEventListener('ended', () => { if (this._demoSource === src) this._demoSource = null; });
    }
    L('demo-play', 'демо режима: ' + mode, ['_playDemoForMode(mode)']);
  },

  isLocked() { return performance.now() < this._uiLockUntil; },
  playUI(name) {
    const now = performance.now();
    if (now < this._uiLockUntil) return Promise.resolve(false);
    const eng = window.SoundsEngine;
    let sec = eng?.loadedBuffers?.[name]?.duration ?? UI_FALLBACK[name] ?? 0.30;
    if (name === 'reset') sec = Math.min(sec, 0.5);
    this._uiLockUntil = now + Math.min(120, Math.ceil(sec * 1000) + 20);
    if (eng) { try { eng.play(name, { type: 'effects', dolby: false, volume: 1.0, cutTo: name === 'reset' ? 0.5 : 0 }); } catch (e) {} }
    return Promise.resolve(true);
  },

  // ==================== ГРОМКОСТЬ ====================
  _volLin(pct) {
    if (Settings.volumeToLinear) return Settings.volumeToLinear(pct);
    const p = clamp(pct ?? 100, 0, 150);
    return p <= 100 ? p / 100 : Math.pow(10, 0.12 * (p - 100) / 20);
  },
  _musicBusTarget() { return BASE * this._volLin(Settings.current.masterVolume); },
  _fxBusTarget()    { return BASE * this._volLin(Settings.current.effectsVolume); },
  applyEngineVolumes(ms = 120) {
    this._fadeBus('music', this._musicBusTarget(), ms);
    this._fadeBus('effects', this._fxBusTarget(), ms);
  },
  _fadeBus(bus, to, ms) {
    const eng = window.SoundsEngine;
    if (!eng || !eng.ctx) return;
    const node = bus === 'music' ? eng.masterMusic : eng.masterEffects;
    if (!node || !node.gain) { eng.setMasterVolume(bus, to); return; }
    const t = eng.ctx.currentTime;
    try {
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), t);
      node.gain.linearRampToValueAtTime(Math.max(0.0001, to), t + Math.max(0.001, ms / 1000));
      eng.volumes[bus] = to;
    } catch (e) { eng.setMasterVolume(bus, to); }
  },
  _stopMusic(fadeMs = 180) {
    const eng = window.SoundsEngine;
    this._musicToken++;
    if (this._musicWatch) { clearInterval(this._musicWatch); this._musicWatch = null; }
    const src = this._musicSource; this._musicSource = null;
    if (!eng || !src) return Promise.resolve();
    this._fadeBus('music', 0, fadeMs);
    return new Promise(r => setTimeout(() => {
      try { src.loop = false; eng.stop(src); } catch (e) {}
      try { eng.setMasterVolume('music', this._musicBusTarget()); } catch (e) {}
      r();
    }, fadeMs + 20));
  },
  _applyAudioMode() {
    const eng = window.SoundsEngine;
    if (!eng) return;
    const m = Settings.current.audioMode;
    try { eng.setAudioMode(m === 'dolby' ? 'surround' : m); } catch (e) {}
  },
  _applyLiveBrightness() {
    const v = this._liveVals;
    const eff = v.minBrightness + (v.brightness / 150) * (150 - v.minBrightness);
    document.body.style.filter = 'brightness(' + (eff / 100).toFixed(4) + ')';
  },

  // ==================== КНОПКИ ====================
  _bindWobble(host) {
    host.addEventListener('pointerdown', (e) => {
      this._tryMusicRetry();
      const el = e.target.closest('.g-btn');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
      const press = e.pointerType === 'mouse' ? 0.5 : clamp(e.pressure || 0.5, 0, 1);
      el.style.setProperty('--wamp', (0.35 + press * 0.8).toFixed(2));
      el.classList.remove('wob'); void el.offsetWidth; el.classList.add('wob');
      this._buzz(6, el);
    }, true);
  },

  // ==================== ТУЛТИПЫ ====================
  _bindTooltips(host) {
    this._unbindTooltips();
    const handler = (e) => {
      const icon = e.target.closest('.tip-icon');
      if (e.type !== 'click') return;
      if (icon) {
        e.preventDefault(); e.stopPropagation();
        this.playUI('btn_click');
        if (this._tip?.classList.contains('show')) this._hideTip(); else this._showTip(icon);
      } else if (this._tip && !this._tip.contains(e.target)) this._hideTip();
    };
    host.addEventListener('click', handler, true);
    this._tipHandler = handler; this._tipHost = host;
  },
  _unbindTooltips() {
    if (this._tipHost && this._tipHandler) this._tipHost.removeEventListener('click', this._tipHandler, true);
    this._hideTip(); this._tipHandler = null; this._tipHost = null;
  },
  _showTip(icon) {
    const text = icon.closest('[data-tooltip]')?.dataset.tooltip;
    if (!text) return;
    this._hideTip();
    const tip = document.createElement('div');
    tip.className = 'wm-tooltip'; tip.textContent = text;
    document.body.appendChild(tip); this._tip = tip;
    requestAnimationFrame(() => {
      if (!tip.isConnected) return;
      const r = icon.getBoundingClientRect(), tr = tip.getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(innerWidth - tr.width - 8, r.left + r.width / 2 - tr.width / 2)) + 'px';
      tip.style.top  = Math.max(8, r.top - tr.height - 8) + 'px';
      tip.classList.add('show');
    });
  },
  _hideTip() { if (this._tip) { this._tip.remove(); this._tip = null; } },

  // ==================== КАРКАС ====================
  _renderShell(container) {
    container.innerHTML = `
      <div class="settings-layout">
        <div class="wm-fog" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="settings-header">
          <button id="btn-settings-back" class="g-btn ghost">‹ Выйти</button>
          <div class="settings-title">Настройки</div>
          <button id="btn-settings-save" class="g-btn primary save-btn">Сохранить</button>
        </div>
        <div class="settings-pages" id="settings-pages"><div class="pages-track" id="pages-track"></div></div>
        <div class="cat-bar-wrap">
          <div class="cat-bar" id="cat-bar" role="tablist">
            <div class="pill" id="cat-pill" aria-hidden="true">
              <span class="pill-spec"></span><span class="pill-press"></span>
            </div>
            ${TABS.map(t => `<button class="cat-btn ${this.currentTab === t.id ? 'active' : ''}" role="tab"
              aria-selected="${this.currentTab === t.id}" tabindex="${this.currentTab === t.id ? 0 : -1}"
              data-cat="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
          </div>
        </div>
        <style>${this._css()}</style>
      </div>`;

    const track = container.querySelector('#pages-track');
    TABS.forEach((t, i) => {
      const pg = document.createElement('div');
      pg.className = 'settings-page'; pg.dataset.idx = i;
      this._fillPage(pg, t.id);
      track.appendChild(pg);
    });

    container.querySelector('#btn-settings-back').onclick = async () => {
      if (this._dialogOpen || this._leaving) return;
      this._syncDirtyNow();
      this.playUI('btn_back');
      if (this.hasUnsavedChanges) {
        const r = await this.confirmDialog({
          title: 'Несохранённые изменения', text: 'Что сделать с изменениями перед выходом?',
          buttons: [
            { id: 'save', label: 'Сохранить и выйти', cls: 'primary' },
            { id: 'discard', label: 'Выйти не сохраняя', cls: 'ghost' },
            { id: 'stay', label: 'Отмена', cls: 'ghost' }
          ]
        });
        if (r === 'stay') return;
        if (r === 'save') { Settings.save(); this._snapshot = Object.assign({}, Settings.current); this._syncDirtyNow(); }
        this.playUI('btn_back');
      }
      const menuPromise = import('./menu.js').catch(e => {
        L('back', 'menu.js не загружен', ["import('./menu.js')"], e, 'error');
        if (window.WError) WError.blockLoad('menu.js', e);
        return null;
      });
      await this.leave();
      const mod = await menuPromise;
      if (mod?.Menu) await mod.Menu.start('menu');
      const gc = document.getElementById('game-container');
      if (gc && !this._reducedMotion) {
        gc.style.transition = 'none'; gc.style.opacity = '0';
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        gc.style.transition = 'opacity .6s cubic-bezier(.4,0,.2,1)';
        gc.style.opacity = '1';
        setTimeout(() => { gc.style.transition = ''; gc.style.opacity = ''; }, 700);
      }
    };

    container.querySelector('#btn-settings-save').onclick = () => this.saveSettings();

    const bar = container.querySelector('#cat-bar');
    bar.addEventListener('pointerdown', (e) => this._pillDown(e));
    bar.addEventListener('pointermove', (e) => this._pillMove(e), { passive: true });
    bar.addEventListener('pointerup',   (e) => this._pillUp(e));
    bar.addEventListener('pointercancel', () => this._pillCancel());
    this._bindTouchForce(bar, this._ph);
    bar.querySelectorAll('.cat-btn').forEach(btn => {
      btn.onclick = () => this._tapTo(btn.dataset.cat);
    });
    bar.addEventListener('keydown', (e) => {
      const idx = TABS.findIndex(t => t.id === this.currentTab);
      let to = null;
      if (e.key === 'ArrowRight') to = clamp(idx + 1, 0, TABS.length - 1);
      if (e.key === 'ArrowLeft')  to = clamp(idx - 1, 0, TABS.length - 1);
      if (e.key === 'Home') to = 0;
      if (e.key === 'End')  to = TABS.length - 1;
      if (to !== null) { e.preventDefault(); this._tapTo(TABS[to].id); }
    });
  },

  _bindTouchForce(el, st) {
    const read = (e) => {
      const t = e.touches && e.touches[0];
      if (!t) return;
      const f = t.force || t.webkitForce || 0;
      if (f > 0) st.touchF = clamp(f, 0, 1);
    };
    el.addEventListener('touchstart', read, { passive: true });
    el.addEventListener('touchmove', read, { passive: true });
    el.addEventListener('touchend', () => { st.touchF = 0; }, { passive: true });
  },

  _tapTo(cat) {
    const idx = TABS.findIndex(t => t.id === cat);
    if (idx < 0) return;
    const ph = this._ph;
    if (Math.abs(ph.v) > 40) ph.brakeUntil = performance.now() + BRAKE_MS;
    ph.target = ph.centers[idx];
    this._commit(idx);
    this._buzz(this._canVib ? 8 : 6);
  },
  _commit(idx) {
    const cat = TABS[idx].id;
    if (cat === this.currentTab) return;
    this.currentTab = cat; this.activeCategory = cat;
    document.querySelectorAll('#cat-bar .cat-btn').forEach(btn => {
      const on = btn.dataset.cat === cat;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on);
      btn.tabIndex = on ? 0 : -1;
    });
    this._applyLayerHints(idx);
  },
  _rebuildPage(idx) {
    const track = document.getElementById('pages-track');
    const pg = track?.children[idx];
    if (!pg) return;
    pg.innerHTML = '';
    this._fillPage(pg, TABS[idx].id);
    this._liq.forEach((st, el) => { if (!el.isConnected) this._liq.delete(el); });
    this._measureView();
    this._layerIdx = -1;
    this._applyLayerHints(TABS.findIndex(t => t.id === this.currentTab));
  },

  _fillPage(page, cat) {
    page.setAttribute('role', 'tabpanel');
    if (cat === 'audio')           this._pageAudio(page);
    else if (cat === 'brightness') this._pageBrightness(page);
    else if (cat === 'graphics')   this._pageGraphics(page);
    else if (cat === 'system')     this._pageSystem(page);
  },

  // ★ голая линия, никаких клонов текста ★
  _sliderHTML(id, label, min, max, val, tipKey) {
    return `
      <div class="setting-group glass" ${tipKey ? `data-tooltip="${esc(TIPS[tipKey])}"` : ''}>
        <label><span>${esc(label)}: <b id="val-${esc(id)}">${esc(val)}</b></span>${tipKey ? '<span class="tip-icon">?</span>' : ''}</label>
        <div class="liq-line" id="set-${esc(id)}" data-key="${esc(id)}" data-cont="1" data-min="${min}" data-max="${max}" data-val="${esc(val)}" tabindex="0">
          <span class="liq-track"></span><span class="liq-fill"></span>
          <span class="liq-thumb"><span class="liq-spec"></span><span class="liq-shine"></span><span class="liq-ripple"></span></span>
        </div>
      </div>`;
  },
  _lineHTML(id, label, options, current, tipKey) {
    const idx = Math.max(0, options.findIndex(o => o[0] === current));
    const n = options.length;
    return `
      <div class="setting-group glass" ${tipKey ? `data-tooltip="${esc(TIPS[tipKey])}"` : ''}>
        <label><span>${esc(label)}:</span>${tipKey ? '<span class="tip-icon">?</span>' : ''}</label>
        <div class="liq-line wide-labels" id="set-${esc(id)}" data-key="${esc(id)}" data-idx="${idx}" tabindex="0">
          <span class="liq-track"></span><span class="liq-fill"></span>
          <span class="liq-thumb"><span class="liq-spec"></span><span class="liq-shine"></span><span class="liq-ripple"></span></span>
          ${options.map(([v, t], i) => `
            <button type="button" class="liq-stop ${i === idx ? 'on' : ''}" data-i="${i}" data-val="${esc(v)}"
              style="--t:${n > 1 ? i / (n - 1) : 0.5}" role="radio" aria-checked="${i === idx}">
              <span class="liq-label">${esc(t)}</span><span class="liq-dot"></span>
            </button>`).join('')}
        </div>
      </div>`;
  },

  // ==================== ШАЙБЫ ====================
  _bindLine(page, id, key, opts = {}) {
    const line = page.querySelector('#set-' + id);
    if (!line) return;
    const stopEls = [...line.querySelectorAll('.liq-stop')];
    const n = stopEls.length;
    const cont = line.dataset.cont === '1';
    const lab = page.querySelector('#val-' + id);
    const pg = line.closest('.settings-page');

    const st = {
      el: line, n, cont, key, lab, stopEls,
      pageIdx: pg ? parseInt(pg.dataset.idx, 10) : -1,
      thumb: line.querySelector('.liq-thumb'),
      fill: line.querySelector('.liq-fill'),
      cMin: cont ? parseFloat(line.dataset.min) : 0,
      cMax: cont ? parseFloat(line.dataset.max) : 150,
      idx: parseInt(line.dataset.idx, 10) || 0,
      x: 0, v: 0, target: 0, vSmooth: 0, _dt: 0.016,
      force: 0, forceS: 0, hold: 0, pressX: 0,
      over: 0, comp: 0, wallSide: 0,
      dragging: false, grab: false, brakeUntil: 0,
      downT: 0, downX: 0, moved: false, lastStop: -1,
      pathAcc: 0, lastVib: 0, touchF: 0, touched: false, _wallVib: false,
      startVal: null, changed: false, lastV: null,
      min: 0, max: 0, pos: [], rectL: 0, measured: false, _sleep: false, _lensing: false,
      _css: '', _fillW: -1, _f: -1, _c: -1,
      onLive: opts.onLive, onRelease: opts.onRelease
    };
    this._liq.set(line, st);
    st.valueAt = x => Math.round(st.cMin + (clamp(x, st.min, st.max) - st.min) / ((st.max - st.min) || 1) * (st.cMax - st.cMin));

    st.measure = () => {
      const r = line.getBoundingClientRect();
      st.rectL = r.left;
      st.min = TRACK_PAD;
      st.max = Math.max(st.min + 10, r.width - TRACK_PAD);
      if (!cont) st.pos = stopEls.map((_, i) => st.min + (st.max - st.min) * (n > 1 ? i / (n - 1) : 0.5));
      if (!st.measured) {
        if (cont) {
          const v0 = parseFloat(line.dataset.val) || st.cMin;
          st.lastV = v0;
          st.x = st.target = st.min + (st.max - st.min) * ((v0 - st.cMin) / ((st.cMax - st.cMin) || 1));
          if (lab) lab.textContent = v0;
        } else st.x = st.target = st.pos[st.idx];
        st.measured = true;
      }
      st._sleep = false;
    };
    st.measure();
    this._bindTouchForce(line, st);

    line.addEventListener('pointerdown', (e) => {
      if (!this._active) return;
      this._tryMusicRetry();
      try { line.setPointerCapture(e.pointerId); } catch (err) {}
      st.measure();
      const x = e.clientX - st.rectL;
      st.touched = true; st._sleep = false;
      st.downT = performance.now(); st.downX = x; st.moved = false; st.changed = false;
      st.force = this._pressFrom(e, st); st.pressX = x;
      st.startVal = cont ? st.lastV : st.idx;
      st.grab = Math.abs(x - st.x) < 34;
      if (Math.abs(st.v) > 40) st.brakeUntil = performance.now() + BRAKE_MS;
      if (st.thumb) {
        st.thumb.style.setProperty('--rx', clamp(x - st.x + 14, 0, 28) + 'px');
        st.thumb.classList.remove('rip'); void st.thumb.offsetWidth; st.thumb.classList.add('rip');
      }
      this._buzz(this._canVib ? Math.round(4 + st.force * 8) : 5, st.thumb);
      if (!st.grab) {
        if (cont) { st.target = clamp(x, st.min, st.max); st.over = 0; this._liveLabel(st); }
        else {
          const i = clamp(Math.round((x - st.min) / ((st.max - st.min) / (n - 1 || 1))), 0, n - 1);
          st.target = st.pos[i]; this._liqCommit(st, i);
        }
      }
    });

    line.addEventListener('pointermove', (e) => {
      if (!st.downT) return;
      const x = e.clientX - st.rectL;
      st.force = this._pressFrom(e, st); st.pressX = x;
      if (!st.moved && Math.abs(x - st.downX) > 4) st.moved = true;
      if (!st.moved || !st.grab) return;
      st.dragging = true; st.brakeUntil = 0; st._sleep = false;

      if (x < st.min) {
        st.over = st.min - x; st.wallSide = -1;
        st.target = st.min - wallPush(fluidPressure(st.over));
      } else if (x > st.max) {
        st.over = x - st.max; st.wallSide = 1;
        st.target = st.max + wallPush(fluidPressure(st.over));
      } else { st.over = 0; st.wallSide = 0; st.target = x; }

      if (cont) this._liveLabel(st);
      else {
        const i = clamp(Math.round((clamp(x, st.min, st.max) - st.min) / ((st.max - st.min) / (n - 1 || 1))), 0, n - 1);
        if (st.lastStop === -1) st.lastStop = i;
        if (i !== st.lastStop) { st.lastStop = i; this._buzz(4); }
      }
    }, { passive: true });

    const up = (e) => {
      if (!st.downT) return;
      const wasDrag = st.moved && st.grab;
      st.downT = 0; st.dragging = false; st.lastStop = -1;
      st.force = 0; st.over = 0; st.wallSide = 0; st._sleep = false;
      try { line.releasePointerCapture(e.pointerId); } catch (err) {}
      st.target = clamp(st.target, st.min, st.max);
      if (wasDrag && !cont) {
        const i = clamp(Math.round((clamp(st.x, st.min, st.max) - st.min) / ((st.max - st.min) / (n - 1 || 1))), 0, n - 1);
        st.target = st.pos[i]; this._liqCommit(st, i);
      }
      this._liqRelease(st);
    };
    line.addEventListener('pointerup', up);
    line.addEventListener('pointercancel', up);

    stopEls.forEach((btn, i) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        st.touched = true; st._sleep = false;
        if (Math.abs(st.v) > 40) st.brakeUntil = performance.now() + BRAKE_MS;
        st.target = st.pos[i]; st.over = 0;
        if (st.thumb) { st.thumb.classList.remove('rip'); void st.thumb.offsetWidth; st.thumb.classList.add('rip'); }
        this._liqCommit(st, i);
        this._liqRelease(st);
      };
    });

    line.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 1;
      let ok = true; st.touched = true; st._sleep = false;
      if (cont) {
        const px = (st.max - st.min) / ((st.cMax - st.cMin) || 1) * step;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') st.target = clamp(st.target + px, st.min, st.max);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') st.target = clamp(st.target - px, st.min, st.max);
        else ok = false;
        if (ok) { st.changed = true; this._liveLabel(st); this._liqRelease(st); }
      } else {
        let i = st.idx;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') i = clamp(i + 1, 0, n - 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') i = clamp(i - 1, 0, n - 1);
        else ok = false;
        if (ok) { st.target = st.pos[i]; this._liqCommit(st, i); this._liqRelease(st); }
      }
      if (ok) e.preventDefault();
    });

    this._renderLiq(st, true);
  },

  _liveLabel(st) {
    const v = st.valueAt(st.target);
    if (v === st.lastV) return;
    st.lastV = v;
    if (st.lab) st.lab.textContent = v;
    if (st.touched) {
      if (v !== st.startVal) st.changed = true;
      if (st.onLive) st.onLive(v);
      this._syncDirty();
    }
  },

  _liqCommit(st, i) {
    if (!st.stopEls[i]) return;
    for (let j = 0; j < st.n; j++) {
      const on = j === i;
      st.stopEls[j].classList.toggle('on', on);
      st.stopEls[j].setAttribute('aria-checked', on);
    }
    if (st.idx !== i) { st.idx = i; st.changed = true; }
  },

  _liqRelease(st) {
    if (st.key === 'audioMode') {
      const el = st.stopEls[st.idx];
      const val = el ? el.dataset.val : null;
      if (!val) return;
      this._playDemoForMode(val);
      this._buzz(this._canVib ? [10, 26, 12] : 10, st.thumb);
      if (Settings.current[st.key] !== val) {
        Settings.set(st.key, val);
        this._applyAudioMode();
        this._syncDirtyNow();
      }
      st.changed = false;
      L('audio-mode', 'режим: ' + val, ['_liqRelease(st)']);
      return;
    }
    if (!st.changed) { this._syncDirty(); return; }
    if (st.cont) {
      const v = st.valueAt(st.target);
      st.lastV = v;
      if (Settings.current[st.key] !== v) Settings.set(st.key, v);
    } else {
      const el = st.stopEls[st.idx];
      const val = el ? el.dataset.val : null;
      if (val && Settings.current[st.key] !== val) {
        Settings.set(st.key, val);
        if (st.onRelease) st.onRelease(val);
      }
    }
    this._syncDirtyNow();
    this._playFree('btn_select');
    this._buzz(this._canVib ? [7, 20, 9] : 7, st.thumb);
    L('value-change', st.key + ' = ' + Settings.current[st.key], ['Settings.set на release']);
    st.changed = false;
  },

  // ==================== СЛОИ / ПРОИЗВОДИТЕЛЬНОСТЬ ====================
  _measureView() {
    const pages = document.getElementById('settings-pages');
    if (pages) this._viewW = pages.clientWidth || innerWidth;
  },
  _applyLayerHints(activeIdx) {
    if (this._layerIdx === activeIdx) return;
    this._layerIdx = activeIdx;
    this._liq.forEach(st => {
      if (!st.thumb) return;
      const on = st.pageIdx === activeIdx;
      st.thumb.style.willChange = on ? 'transform' : 'auto';
      if (!on && st._lensing) { st.thumb.classList.remove('lensing'); st._lensing = false; }
    });
    const pill = document.getElementById('cat-pill');
    if (pill) pill.style.willChange = activeIdx >= 0 ? 'transform' : 'auto';
    const track = document.getElementById('pages-track');
    if (track) track.style.willChange = activeIdx >= 0 ? 'transform' : 'auto';
  },
  // ★ FPS-watchdog: если тянет плохо — снимаем преломление, остаётся плавность ★
  _perfWatch(dt) {
    this._dtAvg = this._dtAvg * 0.9 + dt * 0.1;
    if (this._perfLow || !this._refract) return;
    if (this._dtAvg > 0.026) {
      this._slowFrames++;
      if (this._slowFrames > 40) {
        this._perfLow = true;
        if (this._layout) this._layout.classList.add('perf-low');
        L('perf-low', 'преломление отключено для плавности (dt=' + (this._dtAvg * 1000).toFixed(1) + 'мс)', ['_perfWatch'], null, 'warn');
      }
    } else if (this._slowFrames > 0) this._slowFrames--;
  },

  // ==================== ЕДИНЫЙ ТИК ====================
  _tick(dt) {
    if (!this._active) return;
    this._perfWatch(dt);
    const now = performance.now();
    this._breathT += dt;
    const activeIdx = TABS.findIndex(t => t.id === this.currentTab);
    const useRefract = this._refract && !this._perfLow;

    this._liq.forEach(st => {
      if (!st.el.isConnected || st.pageIdx !== activeIdx) return;
      if (!st.measured) st.measure();
      if (st._sleep) return;
      st._dt = dt;

      const braking = !st.dragging && now < st.brakeUntil;
      const s = st.dragging ? SPRING_DRAG : SPRING_RELEASE;
      const k = braking ? 78 : s.k, c = braking ? BRAKE_DAMP : s.c;
      const tgt = braking ? st.x : st.target;
      const [nx, nv] = springStep(st.x, st.v, tgt, k, c, dt);
      st.x = nx; st.v = nv;
      st.vSmooth = smoothTo(st.vSmooth, st.v, dt, VEL_SMOOTH);

      const p = fluidPressure(st.over);
      st.comp   = smoothTo(st.comp, fluidCompress(p), dt, COMP_SMOOTH);
      st.forceS = smoothTo(st.forceS, st.force, dt, FORCE_SMOOTH);
      st.hold   = smoothTo(st.hold, st.downT ? 1 : 0, dt, 11);
      st.x = clamp(st.x, st.min - WALL_PUSH_MAX, st.max + WALL_PUSH_MAX);

      // ★ фильтр преломления — ТОЛЬКО на движущейся шайбе ★
      const want = useRefract && (st.dragging || Math.abs(st.vSmooth) > 55 || st.comp > 0.02);
      if (want !== st._lensing) { st.thumb.classList.toggle('lensing', want); st._lensing = want; }

      this._hapticMove(st, dt);
      this._renderLiq(st);

      if (!st.downT && Math.abs(st.v) < 0.4 && Math.abs(st.x - st.target) < 0.25 &&
          st.comp < 0.002 && st.forceS < 0.002 && st.hold < 0.002) {
        st.x = st.target; st.v = 0; st.vSmooth = 0;
        st.comp = 0; st.forceS = 0; st.hold = 0;
        this._renderLiq(st);
        if (st._lensing) { st.thumb.classList.remove('lensing'); st._lensing = false; }
        st._sleep = true;
      }
    });

    const ph = this._ph;
    if (ph.centers.length) {
      ph._dt = dt;
      const braking = !ph.dragging && now < ph.brakeUntil;
      // ★ чем дальше цель — тем быстрее едем: время переключения ≈ одинаковое ★
      const ad = adaptiveSpring(PILL_K_BASE, PILL_ZETA, ph.target - ph.x, PILL_DIST_REF, PILL_BOOST_MAX);
      const k = braking ? 90 : (ph.dragging ? SPRING_DRAG.k : ad.k);
      const c = braking ? BRAKE_DAMP : (ph.dragging ? SPRING_DRAG.c : ad.c);
      const tgt = braking ? ph.x : ph.target;
      const [nx, nv] = springStep(ph.x, ph.v, tgt, k, c, dt);
      ph.x = nx; ph.v = nv;
      ph.vSmooth = smoothTo(ph.vSmooth, ph.v, dt, VEL_SMOOTH);

      // высота — только у капли с фоном-капсулой
      const tgtY = ph.dragging ? ph.yT : 0;
      if (!ph.dragging && ph.y) {
        const t = Math.min(1, Math.abs(ph.y) / PILL_Y_LIMIT);
        ph.vy += -Math.sign(ph.y) * t * t * TENSION_K * dt;
      }
      const [ny, nvy] = springStep(ph.y, ph.vy, tgtY, SPRING_RELEASE.k, SPRING_RELEASE.c, dt);
      ph.y = clamp(ny, -PILL_Y_LIMIT * 1.6, PILL_Y_LIMIT * 1.6); ph.vy = nvy;

      const p = fluidPressure(ph.over);
      ph.comp   = smoothTo(ph.comp, fluidCompress(p), dt, COMP_SMOOTH);
      ph.forceS = smoothTo(ph.forceS, ph.force, dt, FORCE_SMOOTH);
      ph.hold   = smoothTo(ph.hold, ph.downT ? 1 : 0, dt, 11);

      this._renderPill(useRefract);
    }
  },

  // ==================== РЕНДЕР ШАЙБЫ ====================
  _renderLiq(st, force) {
    const th = st.thumb;
    if (!th) return;
    const speed = Math.abs(st.vSmooth);
    const stretch = this._reducedMotion ? 0 : Math.min(speed / STRETCH_DIV, STRETCH_MAX);
    const f = st.forceS, comp = st.comp;

    let sx = 1 + stretch;
    let sy = 1 / Math.pow(Math.max(0.5, sx), VOLUME_POW);
    sx *= (1 - comp);
    sy *= (1 + comp * 0.88);
    const depth = f * PRESS_DEPTH;
    sx *= (1 - depth * 0.35);
    sy *= (1 - depth);

    const skew = this._reducedMotion ? 0 : clamp(-st.vSmooth / 680, -SKEW_MAX, SKEW_MAX);
    const css = `translate3d(${st.x.toFixed(2)}px,${LINE_THUMB_TOP}px,0) translate(-50%,-50%) skewX(${skew.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (force || css !== st._css) { th.style.transform = css; st._css = css; }

    if (force || Math.abs(st._f - f) > 0.02) {
      th.style.setProperty('--depth', f.toFixed(3));
      th.style.setProperty('--lift', ((1 - f) * PRESS_SHADOW).toFixed(2) + 'px');
      th.style.setProperty('--pressx', (st.pressX - st.x + 14).toFixed(1) + 'px');
      st._f = f;
    }
    if (force || Math.abs(st._c - comp) > 0.015) {
      th.style.setProperty('--comp', comp.toFixed(3));
      th.style.setProperty('--compdir', st.wallSide || 1);
      st._c = comp;
    }
    const fw = Math.max(0, clamp(st.x, st.min, st.max) - st.min);
    if (st.fill && (force || Math.abs(fw - st._fillW) > 0.6)) { st.fill.style.width = fw.toFixed(1) + 'px'; st._fillW = fw; }

    if (st.cont && st.dragging) {
      const v = st.valueAt(st.x);
      if (v !== st.lastV) {
        st.lastV = v;
        if (st.lab) st.lab.textContent = v;
        if (st.touched) { if (v !== st.startVal) st.changed = true; if (st.onLive) st.onLive(v); }
      }
    }
  },

  // ==================== СТРАНИЦЫ ====================
  _pageAudio(page) {
    const c = Settings.current;
    page.innerHTML = `
      ${this._lineHTML('audioMode', 'Режим звука', [['mono','Моно'],['stereo','Стерео'],['dolby','Dolby Vertical']], c.audioMode, 'audioMode')}
      ${this._sliderHTML('masterVol', 'Общая громкость', 0, 150, c.masterVolume, 'masterVol')}
      ${this._sliderHTML('effectsVol', 'Громкость эффектов', 0, 150, c.effectsVolume, 'effectsVol')}
      <button id="btn-recommended" class="g-btn ghost wide">Рекомендуемые значения</button>`;
    this._bindLine(page, 'audioMode', 'audioMode', {});
    this._bindLine(page, 'masterVol', 'masterVolume', { onLive: v => this._fadeBus('music', BASE * this._volLin(v), 40) });
    this._bindLine(page, 'effectsVol', 'effectsVolume', { onLive: v => this._fadeBus('effects', BASE * this._volLin(v), 40) });
    this._bindRecommended(page, 'audio', 'Сброс звука', 'Вернуть рекомендуемые настройки звука?');
  },

  _pageBrightness(page) {
    const c = Settings.current;
    this._liveVals.brightness = c.brightness;
    this._liveVals.minBrightness = c.minBrightness;
    page.innerHTML = `
      ${this._sliderHTML('brightness', 'Яркость', 0, 150, c.brightness, 'brightness')}
      ${this._sliderHTML('minBrightness', 'Минимальная яркость', 0, 50, c.minBrightness, 'minBrightness')}
      <button id="btn-recommended" class="g-btn ghost wide">Рекомендуемые значения</button>`;
    this._bindLine(page, 'brightness', 'brightness', { onLive: v => { this._liveVals.brightness = v; this._applyLiveBrightness(); } });
    this._bindLine(page, 'minBrightness', 'minBrightness', { onLive: v => { this._liveVals.minBrightness = v; this._applyLiveBrightness(); } });
    this._bindRecommended(page, 'brightness', 'Сброс яркости', 'Вернуть рекомендуемые настройки яркости?');
  },

  _pageGraphics(page) {
    const defs = [
      { id: 'shadows',        label: 'Тени',                 tip: 'shadows',        options: [['ultra','Ультра'],['high','Высокие'],['medium','Средние'],['low','Низкие'],['simple','Простые'],['off','Выкл']] },
      { id: 'realisticLight', label: 'Реалистичный свет',    tip: 'realisticLight', options: [['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']] },
      { id: 'render3D',       label: '3D-рендер',            tip: 'render3D',       options: [['no_distortion','Без искажений'],['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']] },
      { id: 'textureQuality', label: 'Качество текстур',     tip: 'textureQuality', options: [['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']] },
      { id: 'drawDistance',   label: 'Дальность прорисовки', tip: 'drawDistance',   options: [['no_simplification','Без упрощений'],['far','Дальний'],['near','Недалёкий'],['close','Ближний']] }
    ];
    page.innerHTML = defs.map(d => this._lineHTML(d.id, d.label, d.options, String(Settings.current[d.id]), d.tip)).join('') +
      `<button id="btn-recommended" class="g-btn ghost wide">Рекомендуемые значения</button>`;
    defs.forEach(d => this._bindLine(page, d.id, d.id, {}));
    this._bindRecommended(page, 'graphics', 'Сброс графики', 'Вернуть рекомендуемые настройки графики?');
  },

  _bindRecommended(page, category, title, text) {
    const btn = page.querySelector('#btn-recommended');
    if (!btn) return;
    btn.onclick = async () => {
      if (this._dialogOpen) return;
      const ok = await this.confirmDialog({ title, text, okText: 'Сбросить', cancelText: 'Отмена' });
      if (!ok) return;
      this.playUI('reset');
      Settings.resetCategory(category);
      if (category === 'audio') { this.applyEngineVolumes(150); this._applyAudioMode(); }
      if (category === 'brightness') {
        this._liveVals.brightness = Settings.current.brightness;
        this._liveVals.minBrightness = Settings.current.minBrightness;
      }
      TABS.forEach((t, i) => this._rebuildPage(i));
      this._syncDirtyNow();
      L('reset-category', 'категория: ' + category, ['Settings.resetCategory(cat)']);
    };
  },

  _pageSystem(page) {
    page.innerHTML = `
      <div class="system-actions">
        <button id="btn-reset-settings" class="g-btn danger wide" data-tooltip="${esc(TIPS.resetAll)}"><span class="tip-icon btn-tip">?</span>Сбросить все настройки</button>
        <button id="btn-clear-cache" class="g-btn danger wide" data-tooltip="${esc(TIPS.clearCache)}"><span class="tip-icon btn-tip">?</span>Сбросить кэш медиа и кода</button>
        <button id="btn-clear-shaders" class="g-btn ghost wide" data-tooltip="${esc(TIPS.clearShaders)}"><span class="tip-icon btn-tip">?</span>Очистить шейдеры</button>
        <button id="btn-save-logs" class="g-btn ghost wide" data-tooltip="${esc(TIPS.saveLogs)}"><span class="tip-icon btn-tip">?</span>Сохранить логи</button>
      </div>`;

    page.querySelector('#btn-reset-settings').onclick = async () => {
      if (this._dialogOpen) return;
      const ok = await this.confirmDialog({ title: 'Сброс всех настроек', text: 'Вернуть ВСЕ настройки к заводским? Игра перезапустится.', okText: 'Сбросить всё', cancelText: 'Отмена', danger: true });
      if (!ok) return;
      this.playUI('reset');
      Settings.reset();
      this._snapshot = Object.assign({}, Settings.current);
      this._syncDirtyNow();
      setTimeout(() => location.reload(), 350);
    };

    page.querySelector('#btn-clear-cache').onclick = async () => {
      if (this._dialogOpen) return;
      const ok = await this.confirmDialog({ title: 'Очистка кэша', text: 'Очистить кэш медиа и кода? Игра перезапустится.', okText: 'Очистить', cancelText: 'Отмена', danger: true });
      if (!ok) return;
      this.playUI('reset');
      this._stopMusic(150); this._cleanup();
      const reload = () => { try { localStorage.removeItem('woland_version'); } catch (e) {} location.reload(); };
      setTimeout(reload, 1200);
      try {
        if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }
        const reg = await navigator.serviceWorker?.getRegistration();
        await reg?.update?.();
      } catch (e) {}
      try { const rq = indexedDB.deleteDatabase('woland_db'); rq.onsuccess = rq.onerror = rq.onblocked = reload; } catch (e) { reload(); }
    };

    page.querySelector('#btn-clear-shaders').onclick = async () => {
      if (this._dialogOpen) return;
      const ok = await this.confirmDialog({ title: 'Очистить шейдеры', text: 'Удалить кэш GPU-шейдеров? Они пересоберутся автоматически.', okText: 'Очистить', cancelText: 'Отмена' });
      if (!ok) return;
      this.playUI('reset');
      if (window.WShaders && WShaders.clearCache) { try { await WShaders.clearCache(); } catch (e) {} }
      else await this.confirmDialog({ title: 'Шейдеры', text: 'Модуль шейдеров не установлен — очищать нечего.', okText: 'OK' });
    };

    page.querySelector('#btn-save-logs').onclick = async () => {
      if (this._dialogOpen) return;
      this.playUI('btn_click');
      await this._openLogsDialog();
    };
  },

  async _openLogsDialog() {
    if (!window.WLogs) { await this.confirmDialog({ title: 'Логи', text: 'Блок логов не загружен.', okText: 'OK' }); return; }
    const today = new Date().toISOString().slice(0, 10);
    const overlay = document.createElement('div');
    overlay.className = 'wm-overlay';
    overlay.innerHTML = `
      <div class="wm-dialog glass" role="alertdialog" aria-modal="true">
        <div class="wm-dialog-title">Сохранить логи</div>
        <div class="wm-dialog-text">
          <div style="display:flex;gap:8px;margin-bottom:8px;">
            <label style="flex:1;font-size:12px;color:#aaa;">От:<input type="date" id="lg-from" value="${today}" style="width:100%;padding:4px;background:#1a1226;color:#fff;border:1px solid #444;border-radius:6px;"></label>
            <label style="flex:1;font-size:12px;color:#aaa;">До:<input type="date" id="lg-to" value="${today}" style="width:100%;padding:4px;background:#1a1226;color:#fff;border:1px solid #444;border-radius:6px;"></label>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#ccc;margin-bottom:6px;"><input type="checkbox" id="lg-all" checked> За всё время</label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#ccc;margin-bottom:8px;"><input type="checkbox" id="lg-err"> Только ошибки</label>
          <div style="font-size:11px;color:#888;">Записей: <span id="lg-n">…</span></div>
        </div>
        <div class="wm-dialog-buttons col">
          <button type="button" class="g-btn primary wm-b" id="lg-dl">Скачать wm.logs.txt</button>
          <button type="button" class="g-btn ghost wm-b" id="lg-json">Скачать .json</button>
          <button type="button" class="g-btn ghost wm-b" id="lg-no">Отмена</button>
        </div>
      </div>`;
    (this._layout || document.body).appendChild(overlay);
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('show')));
    const opts = () => {
      const o = {};
      if (!overlay.querySelector('#lg-all').checked) {
        const f = overlay.querySelector('#lg-from').value, t = overlay.querySelector('#lg-to').value;
        if (f) o.from = f + 'T00:00:00';
        if (t) o.to = t + 'T23:59:59';
      }
      if (overlay.querySelector('#lg-err').checked) o.errorsOnly = true;
      return o;
    };
    const upd = async () => { try { const r = await WLogs.queryAsync(opts()); const e = overlay.querySelector('#lg-n'); if (e) e.textContent = r.length; } catch (e) {} };
    ['#lg-from','#lg-to','#lg-all','#lg-err'].forEach(s => overlay.querySelector(s).addEventListener('change', upd));
    upd();
    const close = (snd) => { if (snd) this.playUI(snd); overlay.classList.remove('show'); setTimeout(() => overlay.remove(), 130); };
    overlay.querySelector('#lg-dl').onclick = async () => { const o = opts(); this.playUI('transition'); await WLogs.saveAsAsync(o, o.errorsOnly ? 'wm.errors.txt' : 'wm.logs.txt'); close(null); };
    overlay.querySelector('#lg-json').onclick = async () => { const o = opts(); this.playUI('transition'); if (WLogs.saveJSONAsync) await WLogs.saveJSONAsync(o, o.errorsOnly ? 'wm.errors.json' : 'wm.logs.json'); close(null); };
    overlay.querySelector('#lg-no').onclick = () => close('btn_back');
    overlay.onclick = (e) => { if (e.target === overlay) close('btn_back'); };
  },

  markChanged() { this._syncDirty(); },
  async saveSettings() {
    this.playUI('transition');
    Settings.save();
    this._snapshot = Object.assign({}, Settings.current);
    this._syncDirtyNow();
    this._buzz(this._canVib ? [12, 28, 16] : 14);
    L('save', 'настройки сохранены', ['Settings.save()']);
  },

  confirmDialog({ title = 'Подтверждение', text = '', okText = 'Да', cancelText = 'Нет', danger = false, buttons = null } = {}) {
    if (this._dialogOpen) return Promise.resolve(false);
    this._dialogOpen = true;
    this._buzz(10);
    const btns = buttons || [{ id: false, label: cancelText, cls: 'ghost' }, { id: true, label: okText, cls: danger ? 'danger' : 'primary' }];
    const enterId = buttons ? buttons[0].id : true;
    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.className = 'wm-overlay';
      overlay.innerHTML = `
        <div class="wm-dialog glass" role="alertdialog" aria-modal="true">
          <div class="wm-dialog-title">${esc(title)}</div>
          <div class="wm-dialog-text">${esc(text)}</div>
          <div class="wm-dialog-buttons ${btns.length > 2 ? 'col' : ''}">
            ${btns.map((b, i) => `<button type="button" data-i="${i}" class="g-btn ${esc(b.cls)} wm-b">${esc(b.label)}</button>`).join('')}
          </div>
        </div>`;
      (this._layout || document.body).appendChild(overlay);
      requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('show')));
      let closing = false;
      const close = (res, snd) => {
        if (closing) return; closing = true;
        document.removeEventListener('keydown', onKey);
        if (snd) this.playUI(snd);
        overlay.classList.remove('show');
        this._dialogOpen = false;
        setTimeout(() => { overlay.remove(); resolve(res); }, 130);
      };
      const onKey = (e) => {
        if (!overlay.isConnected) { document.removeEventListener('keydown', onKey); return; }
        if (e.key === 'Escape') { e.preventDefault(); close(btns.length > 2 ? 'stay' : false, 'btn_back'); }
        if (e.key === 'Enter')  { e.preventDefault(); close(enterId, 'btn_select'); }
        if (e.key === 'Tab') { e.preventDefault(); const all = [...overlay.querySelectorAll('.wm-b')]; all[(all.indexOf(document.activeElement) + 1) % all.length].focus(); }
      };
      document.addEventListener('keydown', onKey);
      overlay.querySelectorAll('.wm-b').forEach(b => {
        b.onclick = () => { const d = btns[parseInt(b.dataset.i, 10)]; close(d.id, (d.id === 'discard' || d.id === false) ? 'btn_back' : 'btn_select'); };
      });
      overlay.onclick = (e) => { if (e.target === overlay) close(btns.length > 2 ? 'stay' : false, 'btn_back'); };
      overlay.querySelector('.wm-b')?.focus();
    });
  },

  // ==================== КАПЛЯ КАТЕГОРИЙ ====================
  _initPill() {
    const bar = document.getElementById('cat-bar');
    if (!bar) return;
    this._measureView(); this._measurePill();
    const idx = TABS.findIndex(t => t.id === this.currentTab);
    this._ph.x = this._ph.target = this._ph.centers[idx];
    this._ph.y = this._ph.yT = 0;
    this._pageX = idx; this._pageV = 0; this._pageShown = idx;
    this._renderPill(this._refract);
    const onResize = () => {
      this._ph._rect = null;
      this._measureView(); this._measurePill();
      const i = TABS.findIndex(t => t.id === this.currentTab);
      this._ph.x = this._ph.target = this._ph.centers[i];
      this._ph.v = 0; this._ph.y = 0; this._ph._css = '';
      this._renderPill(this._refract);
      this._liq.forEach(st => {
        if (!st.el.isConnected) return;
        st.measured = false; st.measure();
        if (!st.cont) st.x = st.target = st.pos[st.idx];
        else st.x = st.target = st.min + (st.max - st.min) * (((st.lastV ?? st.cMin) - st.cMin) / ((st.cMax - st.cMin) || 1));
        st._css = ''; st._fillW = -1;
        this._renderLiq(st, true);
      });
    };
    if ('ResizeObserver' in window) { this._ro = new ResizeObserver(onResize); this._ro.observe(bar); }
    else window.addEventListener('resize', onResize);
  },
  _measurePill() {
    const bar = document.getElementById('cat-bar'), pill = document.getElementById('cat-pill');
    if (!bar || !pill) return;
    const r = bar.getBoundingClientRect();
    const ph = this._ph;
    ph._rect = r;
    const pad = ph.pad;
    ph.segW = (r.width - pad * 2) / TABS.length;
    ph.centers = TABS.map((_, i) => pad + ph.segW * (i + 0.5));
    const w = ph.segW - 8, h = r.height - 10;
    pill.style.width = w + 'px';
    pill.style.height = h + 'px';
    ph.halfW = w / 2; ph.capR = h / 2;
  },
  _pillDown(e) {
    if (!this._active) return;
    this._tryMusicRetry();
    const bar = document.getElementById('cat-bar');
    try { bar.setPointerCapture(e.pointerId); } catch (err) {}
    this._ph._rect = null;
    this._measurePill();
    const x = e.clientX - this._ph._rect.left;
    const ph = this._ph;
    ph.dragging = false; ph.moved = false;
    ph.downX = x; ph.downT = performance.now();
    ph.downIdx = clamp(Math.floor((x - ph.pad) / ph.segW), 0, TABS.length - 1);
    ph.force = this._pressFrom(e, ph); ph.pressX = x;
    if (Math.abs(ph.v) > 40) ph.brakeUntil = performance.now() + BRAKE_MS;
    ph.target = ph.centers[ph.downIdx];
    this._buzz(this._canVib ? Math.round(4 + ph.force * 7) : 5);
  },
  _pillMove(e) {
    const ph = this._ph;
    if (!ph.downT || !ph._rect) return;
    const r = ph._rect;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top - r.height / 2;
    ph.force = this._pressFrom(e, ph); ph.pressX = x;
    if (!ph.moved && (Math.abs(x - ph.downX) > 6 || Math.abs(y) > 4)) ph.moved = true;
    if (!ph.moved) return;
    ph.dragging = true; ph.brakeUntil = 0;

    const c0 = ph.centers[0], cN = ph.centers[TABS.length - 1];
    if (x < c0)      { ph.over = c0 - x; ph.wallSide = -1; ph.target = c0 - wallPush(fluidPressure(ph.over)); }
    else if (x > cN) { ph.over = x - cN; ph.wallSide = 1;  ph.target = cN + wallPush(fluidPressure(ph.over)); }
    else             { ph.over = 0; ph.wallSide = 0; ph.target = x; }

    if (y < -PILL_Y_LIMIT)     ph.yT = -PILL_Y_LIMIT - Math.min(PILL_Y_LIMIT, (-PILL_Y_LIMIT - y) * PILL_Y_WALL);
    else if (y > PILL_Y_LIMIT) ph.yT =  PILL_Y_LIMIT + Math.min(PILL_Y_LIMIT, (y - PILL_Y_LIMIT) * PILL_Y_WALL);
    else                       ph.yT = y;

    if (this._canVib) {
      ph.pathAcc += Math.abs(x - (ph._lastX ?? x));
      ph._lastX = x;
      if (ph.pathAcc > HAPTIC_STEP_PX * 1.4) {
        ph.pathAcc = 0;
        const t = performance.now();
        if (t - ph.lastVib > 28) { try { navigator.vibrate(Math.round(3 + ph.force * 5)); } catch (er) {} ph.lastVib = t; }
      }
      if (ph.comp > 0.10 && !ph._wallVib) {
        ph._wallVib = true;
        const q = Math.round(clamp(8 + ph.comp * 44, 8, 22));
        try { navigator.vibrate([q, 12, Math.round(q * 0.7)]); } catch (er) {}
      } else if (ph.comp < 0.04) ph._wallVib = false;
    }
  },
  _pillUp(e) {
    const ph = this._ph;
    if (!ph.downT) return;
    const wasDrag = ph.moved, downIdx = ph.downIdx;
    ph.downT = 0; ph.dragging = false; ph.force = 0; ph._lastX = null;
    ph.over = 0; ph.yT = 0; ph.wallSide = 0;
    try { document.getElementById('cat-bar').releasePointerCapture(e.pointerId); } catch (err) {}
    const c0 = ph.centers[0], cN = ph.centers[TABS.length - 1];
    ph.target = clamp(ph.target, c0, cN);
    if (!wasDrag) { this._commit(downIdx); return; }
    const idx = clamp(Math.round((clamp(ph.x, c0, cN) - ph.pad) / ph.segW - 0.5), 0, TABS.length - 1);
    ph.target = ph.centers[idx];
    this._commit(idx);
  },
  _pillCancel() {
    const ph = this._ph;
    ph.downT = 0; ph.dragging = false; ph.force = 0;
    ph.over = 0; ph.yT = 0; ph._lastX = null;
    ph.target = ph.centers[TABS.findIndex(t => t.id === this.currentTab)];
  },

  _renderPill(useRefract) {
    const pill = document.getElementById('cat-pill'), track = document.getElementById('pages-track');
    if (!pill) return;
    const ph = this._ph;
    const c0 = ph.centers[0], cN = ph.centers[TABS.length - 1];
    const speed = Math.abs(ph.vSmooth);
    const stretch = this._reducedMotion ? 0 : Math.min(speed / STRETCH_DIV, STRETCH_MAX * 0.85);
    const f = ph.forceS, comp = ph.comp;

    let sx = (1 + stretch) * (1 - comp);
    let sy = (1 / Math.pow(Math.max(0.5, 1 + stretch), VOLUME_POW)) * (1 + comp * 0.88);
    sx *= (1 - f * PRESS_DEPTH * 0.30);
    sy *= (1 - f * PRESS_DEPTH * 0.80);
    const wy = Math.min(1, Math.max(0, Math.abs(ph.y) - PILL_Y_LIMIT) / PILL_Y_LIMIT);
    sy *= (1 - wy * 0.18); sx *= (1 + wy * 0.10);

    const skew = this._reducedMotion ? 0 : clamp(-ph.vSmooth / 780, -SKEW_MAX * 0.7, SKEW_MAX * 0.7);
    if (this._reducedMotion) { ph.x = ph.target; ph.v = 0; ph.y = 0; }

    const css = `translate3d(${ph.x.toFixed(2)}px,${ph.y.toFixed(2)}px,0) translate(-50%,-50%) skewX(${skew.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (css !== ph._css) { pill.style.transform = css; ph._css = css; }

    if (Math.abs(ph._f - f) > 0.02) {
      pill.style.setProperty('--depth', f.toFixed(3));
      pill.style.setProperty('--pressx', (ph.pressX - ph.x + ph.halfW).toFixed(1) + 'px');
      ph._f = f;
    }
    if (Math.abs(ph._c - comp) > 0.015) {
      pill.style.setProperty('--comp', comp.toFixed(3));
      pill.style.setProperty('--compdir', ph.wallSide || 1);
      ph._c = comp;
    }
    const wantRefr = !!useRefract && !this._perfLow;
    if (wantRefr !== ph._lensing) { pill.classList.toggle('lensing', wantRefr); ph._lensing = wantRefr; }

    if (track) {
      const raw = clamp((ph.x - c0) / ph.segW, 0, TABS.length - 1);
      // адаптивная жёсткость + ζ от скорости флика
      const ad = adaptiveSpring(PAGE_K_BASE, 1, raw - this._pageX, PAGE_DIST_REF, 0.9);
      const z = Math.max(PAGE_Z_MIN, PAGE_Z_BASE - Math.min(Math.abs(ph.vSmooth) / PAGE_SPEED_REF, PAGE_Z_BASE - PAGE_Z_MIN));
      const k = ad.k, c = 2 * z * Math.sqrt(k);
      const [nx, nv] = springAny(this._pageX, this._pageV, raw, k, c, ph._dt);
      this._pageX = nx; this._pageV = nv;
      const breath = this._reducedMotion ? 0 : Math.sin(this._breathT * 2 * Math.PI * BREATH_HZ) * BREATH_AMP;
      const w = this._viewW || track.parentElement.clientWidth || innerWidth;
      const tcss = `translate3d(${(-(this._pageX * w) + breath).toFixed(2)}px,0,0)`;
      if (tcss !== this._trackCss) { track.style.transform = tcss; this._trackCss = tcss; }
      const shown = Math.round(this._pageX);
      if (shown !== this._pageShown) {
        this._pageShown = shown;
        const kids = track.children;
        for (let i = 0; i < kids.length; i++) kids[i].style.visibility = Math.abs(i - this._pageX) < 1.15 ? 'visible' : 'hidden';
      }
    }
  },

  // ==================== СТИЛИ ====================
  _css() { return `
    .settings-layout{position:absolute;inset:0;display:flex;flex-direction:column;
      background:#050308;color:#fff;overflow:hidden;font-family:'WolandFont','Courier New',monospace;}

    .wm-fog{position:absolute;inset:-20%;pointer-events:none;opacity:.85;z-index:0;}
    .wm-fog i{position:absolute;display:block;border-radius:50%;}
    .wm-fog i:nth-child(1){width:64%;height:60%;left:-2%;top:2%;background:radial-gradient(closest-side,rgba(30,64,168,.55),transparent 70%);animation:fog1 28s ease-in-out infinite alternate;}
    .wm-fog i:nth-child(2){width:58%;height:54%;right:-2%;top:28%;background:radial-gradient(closest-side,rgba(12,22,74,.6),transparent 70%);animation:fog2 33s ease-in-out infinite alternate;}
    .wm-fog i:nth-child(3){width:72%;height:60%;left:8%;bottom:-8%;background:radial-gradient(closest-side,rgba(84,32,148,.5),transparent 72%);animation:fog3 25s ease-in-out infinite alternate;}
    @keyframes fog1{0%{opacity:.7;transform:translate3d(0,0,0) scale(1)}100%{opacity:.95;transform:translate3d(6%,4%,0) scale(1.1)}}
    @keyframes fog2{0%{opacity:.85;transform:translate3d(0,0,0) scale(1)}100%{opacity:.6;transform:translate3d(-7%,5%,0) scale(1.07)}}
    @keyframes fog3{0%{opacity:.65;transform:translate3d(0,0,0) scale(1)}100%{opacity:.95;transform:translate3d(4%,-5%,0) scale(1.12)}}
    .settings-layout>*:not(.wm-fog):not(.wm-overlay):not(#settings-exit-veil){position:relative;z-index:1;}

    .glass,.g-btn,.cat-bar,.wm-dialog{
      background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);
      -webkit-backdrop-filter:blur(14px) saturate(1.5);backdrop-filter:blur(14px) saturate(1.5);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 8px 24px rgba(0,0,0,.4);}
    @supports not ((backdrop-filter:blur(2px)) or (-webkit-backdrop-filter:blur(2px))){
      .glass,.g-btn,.cat-bar,.wm-dialog{background:rgba(28,22,40,.86);}}

    .wob{animation:wm-wob .5s cubic-bezier(.22,.61,.36,1);}
    @keyframes wm-wob{0%{transform:scale(1,1)}22%{transform:scale(calc(1 + .026*var(--wamp,1)),calc(1 - .02*var(--wamp,1)))}55%{transform:scale(calc(1 - .01*var(--wamp,1)),calc(1 + .008*var(--wamp,1)))}100%{transform:none}}
    .hapt{animation:wm-hapt .12s ease;}
    @keyframes wm-hapt{35%{transform:scale(1.035)}70%{transform:scale(.99)}100%{transform:scale(1)}}

    .settings-header{display:flex;align-items:center;justify-content:space-between;gap:10px;
      padding:10px 14px;padding-top:calc(10px + env(safe-area-inset-top));flex-shrink:0;}
    .settings-title{font-size:16px;font-weight:700;opacity:.92;}
    .g-btn{position:relative;padding:9px 18px;font-size:15px;color:#fff;cursor:pointer;border-radius:999px;
      overflow:hidden;font-family:inherit;transition:transform .12s cubic-bezier(.22,.61,.36,1),background .14s,border-color .14s,opacity .14s;}
    .g-btn::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(180deg,rgba(255,255,255,.22),transparent 45%);}
    .g-btn:active{transform:scale(.97);}
    .g-btn.primary{background:rgba(255,20,20,.2);border-color:rgba(255,70,70,.5);}
    .g-btn.danger{background:rgba(120,0,0,.42);border-color:rgba(255,0,0,.55);}
    .g-btn.wide{width:100%;padding:11px 34px 11px 14px;text-align:left;font-size:13px;}
    .save-btn{opacity:.35;pointer-events:none;filter:saturate(.35) brightness(.8);transition:opacity .25s,filter .25s,background .25s,border-color .25s;}
    .save-btn.show{opacity:1;pointer-events:auto;filter:none;background:rgba(255,20,20,.26);border-color:rgba(255,80,80,.7);}

    .settings-pages{position:relative;flex:1;overflow:hidden;contain:layout paint;}
    .pages-track{display:flex;height:100%;width:100%;}
    .settings-page{flex:0 0 100%;width:100%;height:100%;overflow-y:auto;overflow-x:hidden;
      padding:10px 0 18px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:9px;
      scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent;contain:layout paint;}
    .settings-page::-webkit-scrollbar{width:6px;}
    .settings-page::-webkit-scrollbar-thumb{background:rgba(255,255,255,.2);border-radius:3px;}
    .settings-page>*{flex:0 0 auto;animation:wm-rise .2s cubic-bezier(.22,.61,.36,1) both;}
    @keyframes wm-rise{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}

    .setting-group{width:88%;max-width:640px;padding:9px 13px;border-radius:16px;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;contain:layout paint style;}
    .setting-group label{font-size:13px;color:#d8d8dc;display:flex;justify-content:space-between;align-items:center;}
    .setting-group label b{color:#fff;font-weight:600;font-variant-numeric:tabular-nums;}
    .tip-icon{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;
      font-size:10px;font-weight:700;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.2);
      color:rgba(255,255,255,.8);cursor:help;flex-shrink:0;}
    .tip-icon.btn-tip{position:absolute;right:9px;top:50%;transform:translateY(-50%);z-index:2;}

    /* ★ шайбы настроек: ГОЛАЯ ЛИНИЯ, строго горизонтально ★ */
    .liq-line{position:relative;height:50px;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;contain:layout paint;}
    .liq-line.wide-labels{height:60px;}
    .liq-track{position:absolute;left:18px;right:18px;top:34px;height:4px;border-radius:999px;
      background:rgba(255,255,255,.11);border:1px solid rgba(255,255,255,.13);
      box-shadow:inset 0 1px 2px rgba(0,0,0,.5);}
    .liq-fill{position:absolute;left:19px;top:35px;height:3px;border-radius:999px;
      background:rgba(255,255,255,.68);box-shadow:0 0 7px rgba(255,255,255,.3);pointer-events:none;}

    /* ★ КРУГЛАЯ капля. Преломление ВКЛЮЧАЕТСЯ только при движении ★ */
    .liq-thumb{position:absolute;top:0;left:0;width:28px;height:28px;border-radius:50%;
      pointer-events:none;z-index:2;
      background:
        radial-gradient(circle at 36% 24%,rgba(255,255,255,calc(.40 + .28*var(--depth,0))),rgba(255,255,255,.10) 44%,rgba(255,255,255,.03) 64%),
        linear-gradient(158deg,rgba(196,210,240,.22),rgba(112,124,166,.14) 56%,rgba(232,238,255,.20));
      border:1px solid rgba(255,255,255,calc(.34 + .26*var(--depth,0)));
      box-shadow:
        inset 0 calc(2px - 1px*var(--depth,0)) 2px rgba(255,255,255,.5),
        inset 0 -2px 3px rgba(255,255,255,.10),
        inset 0 0 6px rgba(255,255,255,calc(var(--comp,0)*.35)),
        0 var(--lift,6px) calc(10px - 5px*var(--depth,0)) rgba(0,0,0,calc(.42 + .18*var(--depth,0)));}
    /* настоящее преломление реальных пикселей фона */
    .refract .liq-thumb.lensing{
      -webkit-backdrop-filter:url(#wm-lens-thumb) saturate(1.35) brightness(1.04);
      backdrop-filter:url(#wm-lens-thumb) saturate(1.35) brightness(1.04);}
    /* Френель-кромка + блик = отражение, не дубликат */
    .liq-spec{position:absolute;inset:0;border-radius:50%;pointer-events:none;z-index:3;
      background:
        linear-gradient(180deg,rgba(255,255,255,.46),transparent 44%,rgba(255,255,255,.07)),
        conic-gradient(from 210deg,rgba(190,215,255,.30),transparent 28%,transparent 72%,rgba(255,205,225,.24));
      -webkit-mask-image:radial-gradient(circle,transparent 58%,#000 88%);
      mask-image:radial-gradient(circle,transparent 58%,#000 88%);}
    .liq-thumb::after{content:'';position:absolute;top:6%;bottom:6%;z-index:2;pointer-events:none;
      width:calc(var(--comp,0)*18px);
      left:calc(50% + var(--compdir,1)*(-13px - var(--comp,0)*5px));
      transform:translateX(-50%);border-radius:50%;
      background:radial-gradient(closest-side,rgba(255,255,255,.44),transparent 76%);
      opacity:var(--comp,0);}
    .liq-shine{position:absolute;top:50%;left:var(--pressx,50%);width:30px;height:30px;z-index:4;pointer-events:none;
      transform:translate(-50%,-50%);border-radius:50%;
      background:radial-gradient(circle,rgba(255,255,255,calc(.3 + .4*var(--depth,0))),transparent 66%);
      opacity:var(--depth,0);}
    .liq-ripple{position:absolute;top:50%;left:var(--rx,50%);width:8px;height:8px;z-index:5;
      transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;
      border:1.5px solid rgba(255,255,255,.5);opacity:0;}
    .liq-thumb.rip .liq-ripple{animation:wm-ripple .5s cubic-bezier(.22,.61,.36,1);}
    @keyframes wm-ripple{0%{width:6px;height:6px;opacity:.7}100%{width:34px;height:34px;opacity:0}}

    .liq-stop{position:absolute;top:36px;left:calc(18px + (100% - 36px)*var(--t));
      transform:translate(-50%,-50%);background:none;border:none;cursor:pointer;
      color:rgba(255,255,255,.5);padding:5px;font-family:inherit;transition:color .16s,transform .14s cubic-bezier(.22,.61,.36,1);}
    .liq-stop:active{transform:translate(-50%,-50%) scale(.94);}
    .liq-stop.on{color:#fff;}
    .liq-label{position:absolute;bottom:calc(100% + 3px);left:50%;transform:translateX(-50%);
      font-size:9.5px;font-weight:600;text-align:center;line-height:1.15;white-space:normal;
      width:max-content;max-width:92px;padding:1px 5px;border-radius:5px;background:rgba(10,8,16,.6);}
    .liq-stop.on .liq-label{background:rgba(255,255,255,.16);color:#fff;}
    .liq-dot{display:block;width:8px;height:8px;border-radius:50%;border:2px solid currentColor;opacity:.85;transition:background .16s,box-shadow .16s;}
    .liq-stop.on .liq-dot{background:currentColor;box-shadow:0 0 8px rgba(255,255,255,.5);}

    .system-actions{display:flex;flex-direction:column;gap:12px;width:88%;max-width:640px;align-items:stretch;}

    /* ★ КАПЛЯ КАТЕГОРИЙ — единственная с фоном-капсулой ★ */
    .cat-bar-wrap{padding:8px 12px;padding-bottom:calc(8px + env(safe-area-inset-bottom));flex-shrink:0;}
    .cat-bar{position:relative;display:flex;height:52px;border-radius:999px;touch-action:none;
      user-select:none;-webkit-user-select:none;max-width:560px;margin:0 auto;contain:layout paint style;
      box-shadow:inset 0 2px 6px rgba(0,0,0,.5),0 8px 24px rgba(0,0,0,.4);}
    .cat-btn{flex:1;position:relative;z-index:2;background:none;border:none;cursor:pointer;
      color:rgba(255,255,255,.62);font-size:14px;font-weight:600;border-radius:999px;font-family:inherit;
      transition:color .16s,transform .14s cubic-bezier(.22,.61,.36,1);}
    .cat-btn:active{transform:scale(.97);}
    .cat-btn.active{color:#fff;text-shadow:0 0 10px rgba(0,0,0,.6);}
    .pill{position:absolute;left:0;top:50%;z-index:1;border-radius:999px;pointer-events:none;
      background:
        radial-gradient(120% 160% at 30% 18%,rgba(255,255,255,calc(.26 + .2*var(--depth,0))),rgba(255,255,255,.08) 46%,rgba(255,255,255,.03) 70%),
        linear-gradient(165deg,rgba(200,212,240,.18),rgba(128,138,178,.12) 58%,rgba(235,240,255,.16));
      border:1px solid rgba(255,255,255,.30);
      box-shadow:inset 0 2px 2px rgba(255,255,255,.44),inset 0 -2px 3px rgba(255,255,255,.10),
        inset 0 0 10px rgba(255,255,255,calc(var(--comp,0)*.3)),
        0 calc(6px - 3px*var(--depth,0)) 14px rgba(0,0,0,.4);}
    .refract .pill.lensing{
      -webkit-backdrop-filter:url(#wm-lens-pill) saturate(1.4) brightness(1.05);
      backdrop-filter:url(#wm-lens-pill) saturate(1.4) brightness(1.05);}
    .pill-spec{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:3;
      background:
        linear-gradient(180deg,rgba(255,255,255,.34),transparent 40%,rgba(255,255,255,.05)),
        linear-gradient(90deg,rgba(190,215,255,.26),transparent 18%,transparent 82%,rgba(255,205,225,.22));
      -webkit-mask-image:linear-gradient(90deg,#000,transparent 16%,transparent 84%,#000),linear-gradient(180deg,#000,transparent 30%,transparent 70%,#000);
      -webkit-mask-composite:source-over;
      mask-image:linear-gradient(90deg,#000,transparent 16%,transparent 84%,#000),linear-gradient(180deg,#000,transparent 30%,transparent 70%,#000);}
    .pill::before{content:'';position:absolute;top:8%;bottom:8%;z-index:2;pointer-events:none;
      width:calc(var(--comp,0)*30px);
      left:calc(50% + var(--compdir,1)*(-50% + var(--comp,0)*8px));
      transform:translateX(-50%);border-radius:50%;
      background:radial-gradient(closest-side,rgba(255,255,255,.36),transparent 78%);
      opacity:var(--comp,0);}
    .pill-press{position:absolute;top:50%;left:var(--pressx,50%);width:46px;height:46px;z-index:4;
      transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;
      background:radial-gradient(circle,rgba(255,255,255,.4),transparent 66%);opacity:var(--depth,0);}

    /* деградация ради плавности */
    .perf-low .liq-thumb.lensing,.perf-low .pill.lensing{
      -webkit-backdrop-filter:blur(3px) saturate(1.4);backdrop-filter:blur(3px) saturate(1.4);}

    .wm-overlay{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
      background:rgba(0,0,0,0);transition:background .14s;}
    .wm-overlay.show{background:rgba(5,2,10,.62);}
    .wm-dialog{width:min(92%,380px);padding:18px;border-radius:24px;background:rgba(26,18,34,.92);
      transform:translateY(8px) scale(.98);opacity:0;transition:transform .16s cubic-bezier(.22,.61,.36,1),opacity .14s;}
    .wm-overlay.show .wm-dialog{transform:none;opacity:1;}
    .wm-dialog-title{font-size:18px;font-weight:700;margin-bottom:8px;}
    .wm-dialog-text{font-size:14px;color:#cfcfd6;line-height:1.45;margin-bottom:14px;}
    .wm-dialog-buttons{display:flex;gap:10px;}
    .wm-dialog-buttons.col{flex-direction:column;}
    .wm-dialog-buttons .g-btn{flex:1;padding:12px 10px;text-align:center;}
    .wm-tooltip{position:fixed;z-index:120;padding:10px 14px;max-width:280px;background:rgba(32,22,44,.96);
      color:#fff;font-size:13px;line-height:1.4;border:1px solid rgba(255,255,255,.18);border-radius:12px;
      box-shadow:0 8px 24px rgba(0,0,0,.6);opacity:0;transform:translateY(4px);
      transition:opacity .12s,transform .12s;pointer-events:none;}
    .wm-tooltip.show{opacity:1;transform:none;}

    @media (prefers-reduced-motion:reduce){
      .settings-page>*,.wm-fog i{animation:none;}
      .g-btn,.cat-btn,.wm-dialog,.wm-tooltip,.wob,.hapt,.liq-ripple{transition:none;animation:none;}}
  `; }
};
