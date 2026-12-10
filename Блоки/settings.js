// Блоки/settings.js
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
// Шайбы и капля: ζ=1 → вода / жидкое стекло, НОЛЬ колебаний.
// Страницы: отдельная пружина, ζ зависит от скорости перелистывания
//           (быстрее листал → сильнее пружинистая доводка при остановке).
// ============================================================================
const SPRING_RELEASE = { k: 170, c: 26.1 };   // ζ = 1.00
const SPRING_DRAG    = { k: 620, c: 52.3 };   // ζ = 1.05
const BRAKE_MS = 90, BRAKE_DAMP = 70;

// растяжение шайбы от скорости — заметное
const STRETCH_DIV = 1400, STRETCH_MAX = 0.34;
const SQUEEZE_Y = 0.45;
const SKEW_MAX = 5.0;
const VEL_SMOOTH = 22;
const DEAD_PX = 0.35;

// пружина страницы
const PAGE_K = 210;
const PAGE_Z_BASE = 0.92;
const PAGE_Z_MIN  = 0.42;
const PAGE_SPEED_REF = 2600;

const BREATH_AMP = 0.5;
const BREATH_HZ  = 0.22;

const LINE_PAD = 26;
const LINE_THUMB_TOP = 36;
const WALL_Y = 8;
const WALL_DEAD = 50;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('settings', a, m, c, e); } catch (x) {} };

// ============================================================================
// ★ КАДРОВЫЙ ЦИКЛ (свой — display.js в проекте отсутствует) ★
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

// ============================================================================
// ★ ПРУЖИНЫ ★
// springStep — для шайб/капли (ζ≈1 аналитически, без колебаний).
// springAny  — для страниц (любой ζ: аналитика при ζ<1 и ζ=1).
// Обе не зависят от частоты кадров: 60 и 120 Гц дают идентичный результат.
// ============================================================================
function springStep(x, v, target, k, c, dt) {
  const w = Math.sqrt(k);
  const z = c / (2 * w);
  if (Math.abs(z - 1) < 0.02) {
    const A = x - target, B = v + w * A;
    const e = Math.exp(-w * dt);
    const nx = target + (A + B * dt) * e;
    const nv = (B - w * (A + B * dt)) * e;
    if (Math.abs(nx - target) < DEAD_PX && Math.abs(nv) < 2.0) return [target, 0];
    return [nx, nv];
  }
  const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
  let px = x, pv = v;
  for (let i = 0; i < steps; i++) { const a = k * (target - px) - c * pv; pv += a * h; px += pv * h; }
  if (Math.abs(px - target) < DEAD_PX && Math.abs(pv) < 2.0) return [target, 0];
  return [px, pv];
}

function pageSpringParams(speed) {
  const z = Math.max(PAGE_Z_MIN, PAGE_Z_BASE - Math.min(Math.abs(speed) / PAGE_SPEED_REF, PAGE_Z_BASE - PAGE_Z_MIN));
  return { k: PAGE_K, c: 2 * z * Math.sqrt(PAGE_K), z };
}

function springAny(x, v, target, k, c, dt) {
  const w = Math.sqrt(k);
  const z = c / (2 * w);
  const A = x - target, B = v;
  if (Math.abs(z - 1) < 0.015) {
    const e = Math.exp(-w * dt);
    const Bb = B + w * A;
    const nx = target + (A + Bb * dt) * e;
    const nv = (Bb - w * (A + Bb * dt)) * e;
    if (Math.abs(nx - target) < 0.002 && Math.abs(nv) < 0.05) return [target, 0];
    return [nx, nv];
  }
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z);
    const e = Math.exp(-z * w * dt);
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

function smoothVel(st, dt) {
  const a = Math.min(1, dt * VEL_SMOOTH);
  st.vSmooth = (st.vSmooth || 0) + ((st.v || 0) - (st.vSmooth || 0)) * a;
  return st.vSmooth;
}

function hzOptionsSafe() {
  if (window.WDisplay && typeof WDisplay.hzOptions === 'function') {
    try { const r = WDisplay.hzOptions(); if (Array.isArray(r) && r.length) return r; } catch (e) {}
  }
  return [60];
}
function heightOptionsSafe() {
  if (window.WDisplay && typeof WDisplay.heightOptions === 'function') {
    try { const r = WDisplay.heightOptions(); if (Array.isArray(r) && r.length) return r; } catch (e) {}
  }
  return [360, 480, 720, 1080, 1440, 2160];
}
function flickerMaxSafe() {
  if (window.WDisplay && typeof WDisplay.flickerMax === 'function') {
    try { return WDisplay.flickerMax(); } catch (e) {}
  }
  return 2;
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
  refreshRate: 'Частота обновления интерфейса и рендера. Доступны только режимы, поддерживаемые экраном.',
  renderHeight: 'Высота рендера в пикселях. Ширина определяется автоматически по соотношению сторон. Меньше высота — быстрее кадр.',
  flicker: 'Микро-мерцание для сглаживания картинки. Максимум зависит от герцовки экрана.',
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
  _musicToken: 0, _musicStartedAt: 0, _musicLoading: null, _musicRetry: false,
  _busTimers: { music: null, effects: null },
  _visHandler: null, _ro: null, _reducedMotion: false, _tip: null,
  _tipHandler: null, _tipHost: null, _dialogOpen: false, _pendingDemo: null,
  _snapshot: null, _canVib: false, _leaving: false,
  _pageX: 0, _pageV: 0, _pageShown: -1, _viewW: 0, _breathT: 0, _trackCss: '',
  _idleFrames: 0, _idleFramesPrev: 0,
  _liq: new Map(),
  _ph: { x:0, y:0, v:0, vy:0, target:0, yT:0, dragging:false, pop:0, press:0, pressS:0, hold:0,
         pressX:0, brakeUntil:0, rawOver:0, wallY:0, hitX:0, vSmooth:0, _dt:0.016,
         vibAcc:0, lastVib:0, touchF:0,
         lastIdx:0, centers:[], segW:0, pad:5, downX:0, downY:0, downT:0, moved:false, downIdx:0,
         _lastCss:'', _po:-1, _sq:-1, _sqy:-1 },

  // ==================== ВИБРАЦИЯ ====================
  _buzz(ms, el) {
    if (this._canVib) { try { navigator.vibrate(ms); } catch (e) {} return; }
    if (el && el.classList) {
      el.classList.remove('hapt'); void el.offsetWidth; el.classList.add('hapt');
      setTimeout(() => el.classList.remove('hapt'), 120);
    }
  },
  _vibMove(st, dt, el) {
    const speed = Math.abs(st.vSmooth || 0);
    if (el) el.classList.toggle('mov', !this._canVib && (st.dragging || speed > 120));
    if (!this._canVib) return;
    if (!st.downT && speed < 120) return;
    st.vibAcc = (st.vibAcc || 0) + speed * dt;
    const now = performance.now();
    if (st.vibAcc > 24 && now - (st.lastVib || 0) > 55) {
      try { navigator.vibrate(Math.round(clamp(4 + (st.pressS ?? 0.5) * 6 + speed / 700, 4, 14))); } catch (e) {}
      st.lastVib = now; st.vibAcc = 0;
    }
  },
  _pressFrom(e, st) {
    if (e.pointerType === 'mouse') return 0.5;
    if (e.pressure > 0.01) return clamp((e.pressure - 0.2) / 0.8, 0, 1);
    const f = st?.touchF || 0;
    if (f > 0.01) return clamp(f * 1.4, 0, 1);
    return 0.35;
  },
  _playFree(name) {
    const eng = window.SoundsEngine;
    if (!eng) return;
    try { eng.play(name, { type: 'effects', dolby: false, volume: 1.0 }); } catch (e) {}
  },

  // ==================== ГРЯЗНО/ЧИСТО ====================
  _snapEq() {
    const a = this._snapshot || {}, b = Settings.current || {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return false;
    return true;
  },
  _syncDirty() {
    const dirty = !this._snapEq();
    this.hasUnsavedChanges = dirty;
    document.querySelector('#btn-settings-save')?.classList.toggle('show', dirty);
  },

  // ==================== ВХОД / ВЫХОД ====================
  start() {
    const container = document.getElementById('game-container');
    if (!container) throw new Error('game-container not found');
    Settings.init();
    if (window.SoundsEngine) window.SoundsEngine.init();

    this._active = true;
    this._leaving = false;
    this._uiLockUntil = 0;
    this._dialogOpen = false;
    this._musicRetry = false;
    this._canVib = typeof navigator !== 'undefined' && !!navigator.vibrate;
    this._liq.clear();
    this._pageX = 0; this._pageV = 0; this._pageShown = -1; this._breathT = 0; this._trackCss = '';
    this._idleFrames = 0; this._idleFramesPrev = 0;
    this._snapshot = JSON.parse(JSON.stringify(Settings.current));
    this.hasUnsavedChanges = false;
    this._reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.applyEngineVolumes(0);
    this._renderShell(container);
    this._initPill();
    this._bindWobble(container);
    this._bindSheen(container);
    this._startMusic();
    this._preloadDemo();
    this._bindTooltips(container);
    this._glassOn(container.querySelector('.settings-layout'));

    Ticker.add('settings-tick', (dt) => this._tick(dt));
    this._setWillChange(true);

    const layout = container.querySelector('.settings-layout');
    if (!this._reducedMotion && layout && layout.animate) {
      layout.animate([{ opacity: 0, transform: 'scale(.99)' }, { opacity: 1, transform: 'none' }],
        { duration: 260, easing: 'cubic-bezier(.22,.61,.36,1)' });
    }

    this._visHandler = () => {
      const eng = window.SoundsEngine;
      if (!this._active || !eng || !eng.ctx) return;
      if (document.hidden) { try { eng.ctx.suspend(); } catch (e) {} this._glassOff(); }
      else { try { eng.ctx.resume(); } catch (e) {} this._tryMusicRetry(); this._glassOn(document.querySelector('.settings-layout')); }
    };
    document.addEventListener('visibilitychange', this._visHandler);

    L('open', 'настройки открыты (вода, GPU-оптимизация)', ['SettingsMenu.start()', 'Ticker.add(settings-tick)']);
  },

  // ★ ВЫХОД: звук сразу + плавное затемнение 1.5 с ★
  async leave() {
    if (this._leaving) return;
    this._leaving = true;
    this._active = false;
    this._musicToken++;
    this._stopDemo();
    this._glassOff();
    Ticker.del('settings-tick');
    this._setWillChange(false);

    const wasClean = this._snapEq();
    if (!wasClean && this._snapshot) {
      Settings.current = JSON.parse(JSON.stringify(this._snapshot));
      Settings.apply();
    }

    const FADE = this._reducedMotion ? 200 : 1500;
    this._stopMusic(FADE);

    const layout = document.querySelector('.settings-layout');
    let veil = document.getElementById('settings-exit-veil');
    if (!veil) {
      veil = document.createElement('div');
      veil.id = 'settings-exit-veil';
      veil.style.cssText = 'position:absolute;inset:0;z-index:90;background:#050407;opacity:0;pointer-events:none;transition:opacity ' + FADE + 'ms cubic-bezier(.4,0,.2,1);';
      (layout || document.body).appendChild(veil);
    }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    veil.style.opacity = '1';

    if (layout && layout.animate && !this._reducedMotion) {
      layout.animate(
        [{ filter: 'brightness(1)', transform: 'scale(1)' },
         { filter: 'brightness(.55)', transform: 'scale(1.012)' }],
        { duration: FADE, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }
      );
    }
    await new Promise(r => setTimeout(r, FADE));
    this._cleanup();
    L('close', 'выход: затемнение ' + FADE + 'мс (откат=' + (!wasClean) + ')', ['leave()', 'veil.opacity=1']);
  },

  _cleanup() {
    this._glassOff();
    Ticker.del('settings-tick');
    this._unbindTooltips();
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._visHandler) { document.removeEventListener('visibilitychange', this._visHandler); this._visHandler = null; }
    clearInterval(this._busTimers.music); clearInterval(this._busTimers.effects);
    this._musicSource = null;
  },

  // ==================== GPU-СТЕКЛО (опционально) ====================
  _glassOn(layout) {
    if (!window.WShaders || !layout) return;
    let cv = layout.querySelector('.settings-glass-canvas');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'settings-glass-canvas';
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;opacity:.3;pointer-events:none;';
      layout.insertBefore(cv, layout.children[1] || null);
    }
    Ticker.add('settings-glass', () => {
      try { WShaders.apply(cv, 'glass', { time: performance.now() / 1000, renderHeight: Settings.current.renderHeight }); } catch (e) {}
    });
    L('shader-glass', 'GPU-стекло включено', ['Ticker.add(settings-glass)']);
  },
  _glassOff() { Ticker.del('settings-glass'); },

  // ==================== МУЗЫКА / ДЕМО ====================
  _ensureMusicBuffer(eng) {
    if (eng.loadedBuffers[MUSIC_ID] || this._musicLoading) return;
    this._musicLoading = (async () => {
      try {
        const res = await fetch(new URL(MUSIC_PATH, document.baseURI).href, { cache: 'force-cache' });
        if (!res.ok) throw new Error(res.status);
        const buf = await eng.ctx.decodeAudioData(await res.arrayBuffer());
        if (!eng.loadedBuffers[MUSIC_ID]) {
          eng.loadedBuffers[MUSIC_ID] = buf;
          eng.normGain[MUSIC_ID] = 1;
          if (!eng.normMeta) eng.normMeta = {};
          eng.normMeta[MUSIC_ID] = { normalized: false, reason: 'music-bus' };
        }
      } catch (e) { L('music-fetch', 'музыка не загружена', ['fetch(MUSIC_PATH)'], e, 'warn'); }
      finally { this._musicLoading = null; }
    })();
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
      this._musicStartedAt = eng.ctx.currentTime;
      eng.setMasterVolume('music', 0);
      this._musicSource = eng.play(MUSIC_ID, { type: 'music', loop: true, volume: 1.0, dolby: Settings.current.audioMode === 'dolby' });
      this._fadeBus('music', this._musicBusTarget(), 700);
      L('music-start', 'музыка настроек запущена', ['_startMusic()']);
    } catch (e) { L('music-start', 'ошибка запуска музыки', ['eng.play(MUSIC_ID)'], e, 'error'); }
  },
  _tryMusicRetry() {
    if (this._musicRetry && this._active && !this._musicSource) { this._musicRetry = false; this._startMusic(); }
  },
  _stopDemo() {
    if (this._demoSource && window.SoundsEngine) { try { window.SoundsEngine.stop(this._demoSource); } catch (e) {} }
    this._demoSource = null;
  },
  async _loadDemoBuffer() {
    const eng = window.SoundsEngine;
    if (!eng || eng.loadedBuffers[DEMO_ID]) return true;
    const url = new URL(DEMO_PATH, document.baseURI).href;
    for (const mode of ['default', 'no-store']) {
      try {
        const res = await fetch(url, mode === 'no-store' ? { cache: 'no-store' } : undefined);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const buf = await eng.ctx.decodeAudioData(await res.arrayBuffer());
        if (buf) { eng.loadedBuffers[DEMO_ID] = buf; return true; }
      } catch (e) { L('demo-fetch', 'демо fetch (' + mode + ')', ['fetch(DEMO_PATH)'], e, 'warn'); }
    }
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

  // ==================== ЗАМОК ====================
  isLocked() { return performance.now() < this._uiLockUntil; },
  playUI(name) {
    const now = performance.now();
    if (now < this._uiLockUntil) return Promise.resolve(false);
    const eng = window.SoundsEngine;
    let sec = eng?.loadedBuffers?.[name]?.duration ?? UI_FALLBACK[name] ?? 0.30;
    if (name === 'reset') sec = Math.min(sec, 0.5);
    this._uiLockUntil = now + Math.min(120, Math.ceil(sec * 1000) + 20);
    if (eng) { try { eng.play(name, { type: 'effects', dolby: false, volume: 1.0, cutTo: name === 'reset' ? 0.5 : 0 }); } catch (e) {} }
    L('ui-sound', name, ['playUI(name)']);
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
    if (!eng) return;
    clearInterval(this._busTimers[bus]);
    if (ms <= 0) { eng.setMasterVolume(bus, to); return; }
    const from = eng.volumes[bus] ?? to;
    const t0 = performance.now();
    this._busTimers[bus] = setInterval(() => {
      const k = clamp((performance.now() - t0) / ms, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      eng.setMasterVolume(bus, from + (to - from) * e);
      if (k >= 1) clearInterval(this._busTimers[bus]);
    }, 16);
  },
  _stopMusic(fadeMs = 180) {
    const eng = window.SoundsEngine;
    this._musicToken++;
    const src = this._musicSource; this._musicSource = null;
    if (!eng || !src) return Promise.resolve();
    this._fadeBus('music', 0, fadeMs);
    return new Promise(r => setTimeout(() => {
      try { eng.stop(src); } catch (e) {}
      try { eng.setMasterVolume('music', this._musicBusTarget()); } catch (e) {}
      r();
    }, fadeMs + 20));
  },
  _restartMusicWithMode() {
    const eng = window.SoundsEngine;
    if (!eng || !this._musicSource) return;
    const buf = eng.loadedBuffers[MUSIC_ID];
    const offset = buf ? (eng.ctx.currentTime - this._musicStartedAt) % buf.duration : 0;
    try { eng.stop(this._musicSource); } catch (e) {}
    this._musicStartedAt = eng.ctx.currentTime - offset;
    eng.setDolbyIntensity(100);
    this._musicSource = eng.play(MUSIC_ID, { type: 'music', loop: true, volume: 1.0, offset, dolby: Settings.current.audioMode === 'dolby' });
    L('music-restart', 'перезапуск с offset=' + offset.toFixed(2), ['_restartMusicWithMode()']);
  },

  // ==================== ВОЛНА НА КНОПКАХ ====================
  _bindWobble(host) {
    host.addEventListener('pointerdown', (e) => {
      this._tryMusicRetry();
      const el = e.target.closest('.g-btn');
      if (!el) return;
      const r = el.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 100;
      const py = ((e.clientY - r.top) / r.height) * 100;
      const press = e.pointerType === 'mouse' ? 0.5 : clamp(e.pressure || 0.5, 0, 1);
      el.style.transformOrigin = `${px}% ${py}%`;
      el.style.setProperty('--wamp', (0.35 + press * 0.8).toFixed(2));
      el.classList.remove('wob'); void el.offsetWidth; el.classList.add('wob');
      this._buzz(6, el);
    }, true);
  },

  _bindSheen(host) {
    const layout = host.querySelector('.settings-layout');
    if (!layout) return;
    let px = 50, py = 40, queued = false;
    const apply = () => { queued = false; layout.style.setProperty('--gx', px + '%'); layout.style.setProperty('--gy', py + '%'); };
    const upd = (e) => {
      const r = layout.getBoundingClientRect();
      px = clamp((e.clientX - r.left) / r.width * 100, 0, 100);
      py = clamp((e.clientY - r.top) / r.height * 100, 0, 100);
      if (!queued) { queued = true; requestAnimationFrame(apply); }
    };
    layout.addEventListener('pointermove', upd, { passive: true });
    layout.addEventListener('pointerdown', upd, { passive: true });
  },

  // ==================== ТУЛТИПЫ ====================
  _bindTooltips(host) {
    this._unbindTooltips();
    const handler = (e) => {
      const icon = e.target.closest('.tip-icon');
      if (e.type === 'pointerenter') { if (icon) this._showTip(icon); }
      else if (e.type === 'pointerleave') { if (icon) this._hideTip(); }
      else if (e.type === 'click') {
        if (icon) {
          e.preventDefault(); e.stopPropagation();
          this.playUI('btn_click');
          if (this._tip?.classList.contains('show')) this._hideTip(); else this._showTip(icon);
        } else if (this._tip && !this._tip.contains(e.target)) this._hideTip();
      }
    };
    host.addEventListener('pointerenter', handler, true);
    host.addEventListener('pointerleave', handler, true);
    host.addEventListener('click', handler, true);
    this._tipHandler = handler; this._tipHost = host;
  },
  _unbindTooltips() {
    if (this._tipHost && this._tipHandler) {
      this._tipHost.removeEventListener('pointerenter', this._tipHandler, true);
      this._tipHost.removeEventListener('pointerleave', this._tipHandler, true);
      this._tipHost.removeEventListener('click', this._tipHandler, true);
    }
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
      const r = icon.getBoundingClientRect(); const tr = tip.getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(window.innerWidth - tr.width - 8, r.left + r.width / 2 - tr.width / 2)) + 'px';
      tip.style.top  = Math.max(8, r.top - tr.height - 8) + 'px';
      tip.classList.add('show');
    });
    L('tooltip', text.slice(0, 40), ['_showTip(icon)']);
  },
  _hideTip() { if (this._tip) { this._tip.remove(); this._tip = null; } },

  // ==================== КАРКАС ====================
  _renderShell(container) {
    container.innerHTML = `
      <div class="settings-layout">
        <div class="wm-fog" aria-hidden="true"><i></i><i></i><i></i><i></i></div>

        <div class="settings-header">
          <button id="btn-settings-back" class="g-btn ghost">‹ Выйти</button>
          <div class="settings-title">Настройки</div>
          <button id="btn-settings-save" class="g-btn primary save-btn ${this.hasUnsavedChanges ? 'show' : ''}">Сохранить</button>
        </div>

        <div class="settings-pages" id="settings-pages">
          <div class="pages-track" id="pages-track"></div>
        </div>

        <div class="cat-bar-wrap">
          <div class="cat-bar" id="cat-bar" role="tablist" aria-label="Категории настроек">
            <div class="pill" id="cat-pill" aria-hidden="true">
              <span class="pill-press"></span><span class="pill-vspill"></span>
            </div>
            ${TABS.map(t => `
              <button class="cat-btn ${this.currentTab === t.id ? 'active' : ''}" role="tab"
                aria-selected="${this.currentTab === t.id}" tabindex="${this.currentTab === t.id ? 0 : -1}"
                data-cat="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
          </div>
        </div>

        <style>${this._css()}</style>
      </div>
    `;

    const track = container.querySelector('#pages-track');
    TABS.forEach((t, i) => {
      const pg = document.createElement('div');
      pg.className = 'settings-page'; pg.dataset.idx = i;
      this._fillPage(pg, t.id);
      track.appendChild(pg);
    });

    container.querySelector('#btn-settings-back').onclick = async () => {
      if (this._dialogOpen || this._leaving) return;
      this._syncDirty();
      this.playUI('btn_back');

      if (this.hasUnsavedChanges) {
        const r = await this.confirmDialog({
          title: 'Несохранённые изменения',
          text: 'Что сделать с изменениями перед выходом?',
          buttons: [
            { id: 'save',    label: 'Сохранить и выйти', cls: 'primary' },
            { id: 'discard', label: 'Выйти не сохраняя', cls: 'ghost' },
            { id: 'stay',    label: 'Отмена',            cls: 'ghost' }
          ]
        });
        if (r === 'stay') return;
        if (r === 'save') {
          Settings.save();
          this._snapshot = JSON.parse(JSON.stringify(Settings.current));
          this._syncDirty();
        }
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
      L('back', 'выход: затемнение 1.5с → меню проявилось', ['leave()', 'Menu.start(menu)']);
    };

    container.querySelector('#btn-settings-save').onclick = () => this.saveSettings();

    const bar = container.querySelector('#cat-bar');
    bar.addEventListener('pointerdown', (e) => this._pillDown(e));
    bar.addEventListener('pointermove', (e) => this._pillMove(e));
    bar.addEventListener('pointerup',   (e) => this._pillUp(e));
    bar.addEventListener('pointercancel', () => this._pillCancel());
    this._bindTouchForce(bar, this._ph);
    bar.querySelectorAll('.cat-btn').forEach(btn => {
      btn.onclick = (e) => { if (e.detail === 0) this._tapTo(btn.dataset.cat); };
    });
    bar.addEventListener('keydown', (e) => {
      const idx = TABS.findIndex(t => t.id === this.currentTab);
      let to = null;
      if (e.key === 'ArrowRight') to = clamp(idx + 1, 0, TABS.length - 1);
      if (e.key === 'ArrowLeft')  to = clamp(idx - 1, 0, TABS.length - 1);
      if (e.key === 'Home') to = 0;
      if (e.key === 'End')  to = TABS.length - 1;
      if (to !== null) { e.preventDefault(); bar.querySelectorAll('.cat-btn')[to].focus(); this._tapTo(TABS[to].id); }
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
    ph.lastIdx = idx;
    this._commit(idx);
  },
  _commit(idx) {
    const cat = TABS[idx].id;
    if (cat !== this.currentTab) {
      this.currentTab = cat; this.activeCategory = cat;
      this._updateTabsAria();
      this._buzz(10);
      L('tab-switch', 'вкладка: ' + cat, ['_commit(idx)']);
    }
  },
  _updateTabsAria() {
    document.querySelectorAll('#cat-bar .cat-btn').forEach(btn => {
      const on = btn.dataset.cat === this.currentTab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on);
      btn.tabIndex = on ? 0 : -1;
    });
  },
  _pruneLiq() { this._liq.forEach((st, el) => { if (!el.isConnected) this._liq.delete(el); }); },
  _rebuildPage(idx) {
    const track = document.getElementById('pages-track');
    const pg = track?.children[idx];
    if (!pg) return;
    pg.innerHTML = '';
    this._fillPage(pg, TABS[idx].id);
    this._pruneLiq();
    this._measureView();
  },

  // ==================== КОНТЕНТ ====================
  _fillPage(page, cat) {
    page.setAttribute('role', 'tabpanel');
    if (cat === 'audio')           this._pageAudio(page);
    else if (cat === 'brightness') this._pageBrightness(page);
    else if (cat === 'graphics')   this._pageGraphics(page);
    else if (cat === 'system')     this._pageSystem(page);
  },

  _sliderHTML(id, label, min, max, val, tipKey) {
    return `
      <div class="setting-group glass" ${tipKey ? `data-tooltip="${esc(TIPS[tipKey])}"` : ''}>
        <label><span>${esc(label)}: <b id="val-${esc(id)}">${esc(val)}</b></span>${tipKey ? '<span class="tip-icon" aria-label="Справка">?</span>' : ''}</label>
        <div class="liq-line" id="set-${esc(id)}" data-key="${esc(id)}" data-cont="1" data-min="${min}" data-max="${max}" data-val="${esc(val)}" tabindex="0">
          <span class="liq-track"></span>
          <span class="liq-fill"></span>
          <span class="liq-thumb"><span class="liq-shine"></span><span class="liq-vspill"></span><span class="liq-ripple"></span></span>
        </div>
      </div>`;
  },

  _lineHTML(id, label, options, current, tipKey) {
    const idx = Math.max(0, options.findIndex(o => o[0] === current));
    const n = options.length;
    return `
      <div class="setting-group glass" ${tipKey ? `data-tooltip="${esc(TIPS[tipKey])}"` : ''}>
        <label><span>${esc(label)}:</span>${tipKey ? '<span class="tip-icon" aria-label="Справка">?</span>' : ''}</label>
        <div class="liq-line wide-labels" id="set-${esc(id)}" data-key="${esc(id)}" data-idx="${idx}" tabindex="0">
          <span class="liq-track"></span>
          <span class="liq-fill"></span>
          <span class="liq-thumb"><span class="liq-shine"></span><span class="liq-vspill"></span><span class="liq-ripple"></span></span>
          ${options.map(([v, t], i) => `
            <button type="button" class="liq-stop ${i === idx ? 'on' : ''}" data-i="${i}" data-val="${esc(v)}"
              style="--t:${n > 1 ? i / (n - 1) : 0.5}" role="radio" aria-checked="${i === idx}">
              <span class="liq-label">${esc(t)}</span><span class="liq-dot"></span>
            </button>`).join('')}
        </div>
      </div>`;
  },

  _syncLabel(st, v) {
    const group = st.el.closest('.setting-group');
    const lab = group?.querySelector('#val-' + st.key) || document.getElementById('val-' + st.key);
    if (lab && lab.textContent !== String(v)) lab.textContent = v;
  },

  // ==================== ФИЗИКА ШАЙБ ====================
  _bindLine(page, id, key, opts = {}) {
    const line = page.querySelector('#set-' + id);
    if (!line) return;
    const stops = [...line.querySelectorAll('.liq-stop')];
    const n = stops.length;
    const cont = line.dataset.cont === '1';
    const st = {
      el: line, n, cont, key,
      thumb: line.querySelector('.liq-thumb'),
      fill: line.querySelector('.liq-fill'),
      cMin: cont ? parseFloat(line.dataset.min) : 0,
      cMax: cont ? parseFloat(line.dataset.max) : 150,
      idx: parseInt(line.dataset.idx, 10) || 0,
      x: 0, v: 0, target: 0, y: 0, vy: 0, yT: 0, vSmooth: 0, _dt: 0.016,
      dragging: false, grab: false, brakeUntil: 0,
      press: 0, pressS: 0, hold: 0, pressX: 0,
      downT: 0, downX: 0, downY: 0, moved: false, pop: 0, lastStop: -1,
      rawOver: 0, wallY: 0, hitX: 0,
      vibAcc: 0, lastVib: 0, touchF: 0, touched: false,
      startVal: null, changed: false, lastV: null,
      min: 0, max: 0, pos: [], width: 0, measured: false, visible: true,
      _css: '', _fillW: -1, _po: -1, _sq: -1, _sqy: -1,
      onLive: opts.onLive, onRelease: opts.onRelease
    };
    this._liq.set(line, st);
    st.valueAt = (x) => Math.round(st.cMin + (clamp(x, st.min, st.max) - st.min) / ((st.max - st.min) || 1) * (st.cMax - st.cMin));
    st.measure = () => {
      const r = line.getBoundingClientRect();
      st.min = LINE_PAD; st.max = Math.max(st.min + 10, r.width - LINE_PAD); st.width = r.width;
      if (!cont) st.pos = stops.map((_, i) => st.min + (st.max - st.min) * (n > 1 ? i / (n - 1) : 0.5));
      if (!st.measured) {
        if (cont) {
          const v0 = parseFloat(line.dataset.val) || st.cMin;
          st.lastV = v0;
          st.x = st.target = st.min + (st.max - st.min) * ((v0 - st.cMin) / ((st.cMax - st.cMin) || 1));
          this._syncLabel(st, v0);
        } else st.x = st.target = st.pos[st.idx];
        st.measured = true;
      }
    };
    st.measure();
    this._bindTouchForce(line, st);

    line.addEventListener('pointerdown', (e) => {
      if (!this._active) return;
      this._tryMusicRetry();
      try { line.setPointerCapture(e.pointerId); } catch (err) {}
      const r = line.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      st.measure();
      st.touched = true;
      st.downT = performance.now(); st.downX = x; st.downY = y; st.moved = false; st.changed = false;
      st.press = this._pressFrom(e, st); st.pressX = x;
      st.startVal = cont ? st.lastV : st.idx;
      st.grab = Math.abs(x - st.x) < 32 && Math.abs(y - LINE_THUMB_TOP) < 32;
      if (Math.abs(st.v) > 40) st.brakeUntil = performance.now() + BRAKE_MS;
      if (st.thumb) {
        st.thumb.style.setProperty('--rx', clamp(x - st.x + 14, 0, 28) + 'px');
        st.thumb.classList.remove('rip'); void st.thumb.offsetWidth; st.thumb.classList.add('rip');
      }
      if (!st.grab) {
        if (cont) { st.target = clamp(x, st.min, st.max); this._syncLabel(st, st.valueAt(st.target)); }
        else {
          const i = clamp(Math.round((x - st.min) / ((st.max - st.min) / (n - 1 || 1))), 0, n - 1);
          st.target = st.pos[i];
          this._liqCommit(st, i);
        }
      }
    });

    line.addEventListener('pointermove', (e) => {
      if (!st.downT) return;
      const r = line.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      st.press = this._pressFrom(e, st); st.pressX = x;
      if (!st.moved && (Math.abs(x - st.downX) > 5 || Math.abs(y - st.downY) > 5)) st.moved = true;
      if (!st.moved || !st.grab) return;
      st.dragging = true; st.brakeUntil = 0;
      st.target = clamp(x, st.min, st.max);
      st.rawOver = Math.max(0, x - st.max, st.min - x);
      const dy = y - st.downY;
      st.yT = clamp(dy * 0.10, -WALL_Y, WALL_Y);
      st.wallY = Math.max(0, Math.abs(dy) - WALL_DEAD);
      if (cont) this._syncLabel(st, st.valueAt(st.target));
      else {
        const i = clamp(Math.round((st.target - st.min) / ((st.max - st.min) / (n - 1 || 1))), 0, n - 1);
        if (st.lastStop === -1) st.lastStop = i;
        if (i !== st.lastStop) { st.lastStop = i; st.pop = 0.6; }
      }
    });

    const up = (e) => {
      if (!st.downT) return;
      const wasDrag = st.moved && st.grab;
      st.downT = 0; st.dragging = false; st.lastStop = -1;
      st.rawOver = 0; st.wallY = 0; st.yT = 0;
      try { line.releasePointerCapture(e.pointerId); } catch (err) {}
      if (wasDrag) {
        if (cont) { st.target = clamp(st.x, st.min, st.max); this._syncLabel(st, st.valueAt(st.target)); }
        else {
          const i = clamp(Math.round((st.x - st.min) / ((st.max - st.min) / (n - 1 || 1))), 0, n - 1);
          st.target = st.pos[i];
          this._liqCommit(st, i);
        }
      }
      this._liqRelease(st);
    };
    line.addEventListener('pointerup', up);
    line.addEventListener('pointercancel', up);

    stops.forEach((btn, i) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        st.touched = true;
        if (Math.abs(st.v) > 40) st.brakeUntil = performance.now() + BRAKE_MS;
        st.target = st.pos[i];
        if (st.thumb) { st.thumb.classList.remove('rip'); void st.thumb.offsetWidth; st.thumb.classList.add('rip'); }
        this._liqCommit(st, i);
        this._liqRelease(st);
      };
    });

    line.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 1;
      let handled = true;
      st.touched = true;
      if (cont) {
        const px = (st.max - st.min) / ((st.cMax - st.cMin) || 1) * step;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') st.target = clamp(st.target + px, st.min, st.max);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') st.target = clamp(st.target - px, st.min, st.max);
        else handled = false;
        if (handled) { st.changed = true; this._syncLabel(st, st.valueAt(st.target)); this._liqRelease(st); }
      } else {
        let i = st.idx;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') i = clamp(i + 1, 0, n - 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') i = clamp(i - 1, 0, n - 1);
        else handled = false;
        if (handled) { st.target = st.pos[i]; this._liqCommit(st, i); this._liqRelease(st); }
      }
      if (handled) e.preventDefault();
    });

    this._renderLiq(st, true);
  },

  _liqCommit(st, i) {
    const el = st.el.querySelectorAll('.liq-stop')[i];
    const val = el ? el.dataset.val : null;
    if (!val) return;
    st.el.querySelectorAll('.liq-stop').forEach((b, j) => {
      b.classList.toggle('on', j === i); b.setAttribute('aria-checked', j === i);
    });
    if (st.idx !== i) { st.idx = i; st.changed = true; }
  },

  _liqRelease(st) {
    if (st.key === 'audioMode') {
      const el = st.el.querySelectorAll('.liq-stop')[st.idx];
      const val = el ? el.dataset.val : null;
      if (!val) return;
      this._playDemoForMode(val);
      this._buzz(this._canVib ? [10, 30, 14] : 10, st.thumb);
      if (st.changed && Settings.current[st.key] !== val) {
        Settings.set(st.key, val);
        this._syncDirty();
        if (st.onRelease) st.onRelease(val);
      }
      st.changed = false;
      L('audio-mode', 'режим: ' + val, ['_liqRelease(st)']);
      return;
    }
    if (!st.changed) return;
    if (!st.cont) {
      const el = st.el.querySelectorAll('.liq-stop')[st.idx];
      const val = el ? el.dataset.val : null;
      if (val && Settings.current[st.key] !== val) {
        Settings.set(st.key, val);
        this._syncDirty();
        if (st.onRelease) st.onRelease(val);
      }
    } else this._syncDirty();
    this._playFree('btn_select');
    this._buzz(this._canVib ? [8, 24, 10] : 8, st.thumb);
    L('value-change', st.key + ' = ' + st.lastV, ['_liqRelease(st)']);
    st.changed = false;
  },

  // ==================== ЕДИНЫЙ ТИК ====================
  _measureView() {
    const pages = document.getElementById('settings-pages');
    if (pages) this._viewW = pages.clientWidth || innerWidth;
  },

  _setWillChange(on) {
    const v = on ? 'transform' : 'auto';
    const pill = document.getElementById('cat-pill');
    if (pill) pill.style.willChange = v;
    const track = document.getElementById('pages-track');
    if (track) track.style.willChange = v;
    this._liq.forEach(st => { if (st.thumb) st.thumb.style.willChange = v; });
  },

  _tick(dt) {
    if (!this._active) return;
    const now = performance.now();
    this._breathT += dt;

    const activeIdx = TABS.findIndex(t => t.id === this.currentTab);
    let moving = false;

    // физика ТОЛЬКО видимой страницы
    this._liq.forEach(st => {
      if (!st.el.isConnected) return;
      const pg = st.el.closest('.settings-page');
      const pi = pg ? parseInt(pg.dataset.idx, 10) : -1;
      if (pi !== activeIdx) { st.visible = false; return; }
      st.visible = true;
      if (!st.measured) st.measure();
      st._dt = dt;

      const braking = !st.dragging && now < st.brakeUntil;
      const s = st.dragging ? SPRING_DRAG : SPRING_RELEASE;
      const k = braking ? 60 : s.k, c = braking ? BRAKE_DAMP : s.c;
      const tgt = braking ? st.x : st.target;
      const [nx, nv] = springStep(st.x, st.v, tgt, k, c, dt);
      const [ny, nvy] = springStep(st.y, st.vy, st.yT || 0, s.k, s.c, dt);
      st.x = nx; st.v = nv; st.y = ny; st.vy = nvy;
      const atWallX = (st.x <= st.min + 0.5 && st.v < 0) || (st.x >= st.max - 0.5 && st.v > 0);
      st.hitX = Math.max(st.hitX * Math.exp(-8 * dt), atWallX ? Math.abs(st.v) / 1200 : 0);
      st.x = clamp(st.x, st.min, st.max);
      st.pop *= Math.exp(-14 * dt);
      st.pressS += (st.press - (st.pressS || 0)) * Math.min(1, dt * 11);
      st.hold += ((st.downT ? 1 : 0) - (st.hold || 0)) * Math.min(1, dt * 10);
      if (Math.abs(st.v) > 1 || st.downT || st.hold > 0.01 || st.hitX > 0.005) moving = true;
      this._vibMove(st, dt, st.thumb);
      this._renderLiq(st);
    });

    const ph = this._ph;
    if (ph.centers.length) {
      ph._dt = dt;
      const braking = !ph.dragging && now < ph.brakeUntil;
      const s = ph.dragging ? SPRING_DRAG : SPRING_RELEASE;
      const k = braking ? 60 : s.k, c = braking ? BRAKE_DAMP : s.c;
      const tgt = braking ? ph.x : ph.target;
      const [nx, nv] = springStep(ph.x, ph.v, tgt, k, c, dt);
      const [ny, nvy] = springStep(ph.y, ph.vy, ph.yT || 0, s.k, s.c, dt);
      ph.x = nx; ph.v = nv; ph.y = ny; ph.vy = nvy;
      const c0 = ph.centers[0], cN = ph.centers[TABS.length - 1];
      const atWallX = (ph.x <= c0 + 0.5 && ph.v < 0) || (ph.x >= cN - 0.5 && ph.v > 0);
      ph.hitX = Math.max((ph.hitX || 0) * Math.exp(-8 * dt), atWallX ? Math.abs(ph.v) / 1200 : 0);
      ph.pop *= Math.exp(-14 * dt);
      ph.pressS += (ph.press - (ph.pressS || 0)) * Math.min(1, dt * 11);
      ph.hold += ((ph.downT ? 1 : 0) - (ph.hold || 0)) * Math.min(1, dt * 10);
      if (Math.abs(ph.v) > 1 || ph.downT || ph.hold > 0.01) moving = true;
      this._vibMove(ph, dt, document.getElementById('cat-pill'));
      this._renderPill();
      if (Math.abs(this._pageV) > 0.01) moving = true;
    }

    // will-change только при движении
    this._idleFrames = moving ? 0 : this._idleFrames + 1;
    if (this._idleFrames === 12) this._setWillChange(false);
    else if (moving && this._idleFramesPrev >= 12) this._setWillChange(true);
    this._idleFramesPrev = this._idleFrames;
  },

  // ★ РАСТЯЖЕНИЕ ОТ СКОРОСТИ: чем быстрее — тем сильнее ★
  _renderLiq(st, force) {
    const thumb = st.thumb, fill = st.fill;
    if (!thumb) return;
    const vs = smoothVel(st, st._dt || 0.016);
    const speed = Math.abs(vs);

    const sqX = Math.min((st.rawOver || 0) / 80 + (st.hitX || 0) * 0.6, 0.26);
    const sqY = Math.min((st.wallY || 0) / 130 + Math.abs(st.y || 0) / WALL_Y * 0.07, 0.22);
    const s = this._reducedMotion ? 0 : Math.min(speed / STRETCH_DIV, STRETCH_MAX);
    const bulge = (st.hold || 0) * (0.06 + (st.pressS || 0) * 0.15);

    const sx = 1 + s + bulge + sqY * 0.35 - sqX * 0.30;
    const sy = 1 - s * SQUEEZE_Y + bulge * 0.7 + sqX * 0.35 - sqY * 0.30;
    const skew = this._reducedMotion ? 0 : clamp(-vs / 620, -SKEW_MAX, SKEW_MAX);

    const css = `translate(-50%,-50%) translate(${st.x.toFixed(2)}px,${(LINE_THUMB_TOP + (st.y || 0)).toFixed(2)}px) skewX(${skew.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (force || css !== st._css) { thumb.style.transform = css; st._css = css; }

    const po = ((st.downT ? 1 : 0) * (st.pressS || 0));
    if (force || Math.abs((st._po ?? -1) - po) > 0.015) {
      thumb.style.setProperty('--pressop', po.toFixed(2));
      thumb.style.setProperty('--pressx', (st.pressX - st.x + 14).toFixed(1) + 'px');
      st._po = po;
    }
    if (force || Math.abs((st._sq ?? -1) - sqX) > 0.012 || Math.abs((st._sqy ?? -1) - sqY) > 0.012) {
      thumb.style.setProperty('--spill', sqX.toFixed(3));
      thumb.style.setProperty('--spilly', sqY.toFixed(3));
      thumb.style.setProperty('--spilldir', (st.rawOver && st.x >= st.max - 0.5) ? 1 : (st.rawOver ? -1 : (st.hitX ? (st.v > 0 ? 1 : -1) : 0)));
      thumb.style.setProperty('--spilldiry', (st.y || 0) < 0 ? -1 : 1);
      st._sq = sqX; st._sqy = sqY;
    }
    const fw = Math.max(0, st.x - st.min);
    if (fill && (force || Math.abs(fw - st._fillW) > 0.5)) { fill.style.width = fw.toFixed(1) + 'px'; st._fillW = fw; }

    if (st.cont) {
      const v = st.valueAt(st.x);
      if (v !== st.lastV) {
        st.lastV = v;
        this._syncLabel(st, v);
        if (st.touched) {
          if (v !== st.startVal) st.changed = true;
          if (st.onLive) st.onLive(v);
          this._syncDirty();
        }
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
      <button id="btn-recommended" class="g-btn ghost wide">Рекомендуемые значения</button>
    `;
    this._bindLine(page, 'audioMode', 'audioMode', { onRelease: () => this._restartMusicWithMode() });
    this._bindLine(page, 'masterVol', 'masterVolume', { onLive: (v) => { Settings.set('masterVolume', v); this._fadeBus('music', this._musicBusTarget(), 60); } });
    this._bindLine(page, 'effectsVol', 'effectsVolume', { onLive: (v) => { Settings.set('effectsVolume', v); this._fadeBus('effects', this._fxBusTarget(), 60); } });
    this._bindRecommended(page, 'audio', 'Сброс звука', 'Вернуть рекомендуемые настройки звука?');
  },

  _pageBrightness(page) {
    const c = Settings.current;
    page.innerHTML = `
      ${this._sliderHTML('brightness', 'Яркость', 0, 150, c.brightness, 'brightness')}
      ${this._sliderHTML('minBrightness', 'Минимальная яркость', 0, 50, c.minBrightness, 'minBrightness')}
      <button id="btn-recommended" class="g-btn ghost wide">Рекомендуемые значения</button>
    `;
    this._bindLine(page, 'brightness', 'brightness', { onLive: (v) => Settings.set('brightness', v) });
    this._bindLine(page, 'minBrightness', 'minBrightness', { onLive: (v) => Settings.set('minBrightness', v) });
    this._bindRecommended(page, 'brightness', 'Сброс яркости', 'Вернуть рекомендуемые настройки яркости?');
  },

  _pageGraphics(page) {
    const hzOpts = hzOptionsSafe().map(h => [String(h), h + ' Гц']);
    const hOpts  = heightOptionsSafe().map(h => [String(h), h >= 2160 ? (h === 2160 ? '4K' : h + 'p') : h + 'p']);
    const fm = flickerMaxSafe();
    const flOpts = []; for (let i = 0; i <= fm; i++) flOpts.push([String(i), i === 0 ? 'Выкл' : String(i)]);

    const defs = [
      { id: 'shadows',        label: 'Тени',                 tip: 'shadows',        options: [['ultra','Ультра'],['high','Высокие'],['medium','Средние'],['low','Низкие'],['simple','Простые'],['off','Выкл']] },
      { id: 'realisticLight', label: 'Реалистичный свет',    tip: 'realisticLight', options: [['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']] },
      { id: 'render3D',       label: '3D-рендер',            tip: 'render3D',       options: [['no_distortion','Без искажений'],['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']] },
      { id: 'textureQuality', label: 'Качество текстур',     tip: 'textureQuality', options: [['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']] },
      { id: 'drawDistance',   label: 'Дальность прорисовки', tip: 'drawDistance',   options: [['no_simplification','Без упрощений'],['far','Дальний'],['near','Недалёкий'],['close','Ближний']] },
      { id: 'refreshRate',    label: 'Частота обновления',   tip: 'refreshRate',    options: hzOpts },
      { id: 'renderHeight',   label: 'Разрешение (высота)',  tip: 'renderHeight',   options: hOpts },
      { id: 'flicker',        label: 'Мерцание',             tip: 'flicker',        options: flOpts }
    ];
    page.innerHTML = defs.map(d => this._lineHTML(d.id, d.label, d.options, String(Settings.current[d.id]), d.tip)).join('') +
      `<button id="btn-recommended" class="g-btn ghost wide">Рекомендуемые значения</button>`;

    defs.forEach(d => {
      const numeric = ['refreshRate', 'renderHeight', 'flicker'].includes(d.id);
      this._bindLine(page, d.id, d.id, {
        onRelease: (v) => {
          Settings.set(d.id, numeric ? Number(v) : v);
          if (numeric && window.WDisplay && WDisplay.setTargets) {
            try { WDisplay.setTargets(Settings.current); } catch (e) {}
            this._applyRenderTargets();
          }
        }
      });
    });
    this._bindRecommended(page, 'graphics', 'Сброс графики', 'Вернуть рекомендуемые настройки графики?');
    this._applyRenderTargets();
  },

  _applyRenderTargets() {
    if (!window.WDisplay || !WDisplay.applyRender) return;
    document.querySelectorAll('.settings-glass-canvas').forEach(cv => {
      try { WDisplay.applyRender(cv, { renderHeight: Settings.current.renderHeight }); } catch (e) {}
    });
    L('render-applied', 'renderHeight=' + Settings.current.renderHeight, ['WDisplay.applyRender']);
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
      if (category === 'audio') { this.applyEngineVolumes(150); this._restartMusicWithMode(); }
      TABS.forEach((t, i) => this._rebuildPage(i));
      this._syncDirty();
      L('reset-category', 'категория: ' + category, ['Settings.resetCategory(cat)']);
    };
  },

  _pageSystem(page) {
    page.innerHTML = `
      <div class="system-actions">
        <button id="btn-reset-settings" class="g-btn danger wide" data-tooltip="${esc(TIPS.resetAll)}">
          <span class="tip-icon btn-tip" aria-label="Справка">?</span>Сбросить все настройки
        </button>
        <button id="btn-clear-cache" class="g-btn danger wide" data-tooltip="${esc(TIPS.clearCache)}">
          <span class="tip-icon btn-tip" aria-label="Справка">?</span>Сбросить кэш медиа и кода
        </button>
        <button id="btn-clear-shaders" class="g-btn ghost wide" data-tooltip="${esc(TIPS.clearShaders)}">
          <span class="tip-icon btn-tip" aria-label="Справка">?</span>Очистить шейдеры
        </button>
        <button id="btn-save-logs" class="g-btn ghost wide" data-tooltip="${esc(TIPS.saveLogs)}">
          <span class="tip-icon btn-tip" aria-label="Справка">?</span>Сохранить логи
        </button>
      </div>
    `;

    page.querySelector('#btn-reset-settings').onclick = async () => {
      if (this._dialogOpen) return;
      const ok = await this.confirmDialog({
        title: 'Сброс всех настроек', text: 'Вернуть ВСЕ настройки к заводским? Игра перезапустится.',
        okText: 'Сбросить всё', cancelText: 'Отмена', danger: true
      });
      if (!ok) return;
      this.playUI('reset');
      Settings.reset();
      this._snapshot = JSON.parse(JSON.stringify(Settings.current));
      this._syncDirty();
      L('reset-all', 'сброс → перезагрузка', ['Settings.reset()']);
      setTimeout(() => location.reload(), 350);
    };

    page.querySelector('#btn-clear-cache').onclick = async () => {
      if (this._dialogOpen) return;
      const ok = await this.confirmDialog({
        title: 'Очистка кэша', text: 'Очистить кэш медиа и кода? Игра перезапустится.',
        okText: 'Очистить', cancelText: 'Отмена', danger: true
      });
      if (!ok) return;
      this.playUI('reset');
      this._stopMusic(150);
      this._cleanup();
      const reload = () => { try { localStorage.removeItem('woland_version'); } catch (e) {} location.reload(); };
      setTimeout(reload, 1200);
      try {
        if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }
        const reg = await navigator.serviceWorker?.getRegistration();
        await reg?.update?.();
      } catch (e) { L('clear-cache', 'caches/SW purge', ['caches.delete(k)'], e, 'warn'); }
      try { const req = indexedDB.deleteDatabase('woland_db'); req.onsuccess = req.onerror = req.onblocked = reload; }
      catch (e) { reload(); }
      L('clear-cache', 'кэш очищен → перезагрузка', ['caches.delete(k)']);
    };

    page.querySelector('#btn-clear-shaders').onclick = async () => {
      if (this._dialogOpen) return;
      const ok = await this.confirmDialog({
        title: 'Очистить шейдеры', text: 'Удалить кэш GPU-шейдеров? Они пересоберутся автоматически.',
        okText: 'Очистить', cancelText: 'Отмена'
      });
      if (!ok) return;
      this.playUI('reset');
      if (window.WShaders && WShaders.clearCache) {
        try { if (WShaders.stats) await WShaders.stats(); } catch (e) {}
        try { await WShaders.clearCache(); } catch (e) {}
        this._glassOff();
        this._glassOn(document.querySelector('.settings-layout'));
        L('clear-shaders', 'кэш шейдеров очищен', ['WShaders.clearCache()']);
      } else {
        await this.confirmDialog({ title: 'Шейдеры', text: 'Модуль шейдеров не установлен — очищать нечего.', okText: 'OK' });
        L('clear-shaders', 'WShaders недоступен', [], null, 'warn');
      }
    };

    page.querySelector('#btn-save-logs').onclick = async () => {
      if (this._dialogOpen) return;
      this.playUI('btn_click');
      await this._openLogsDialog();
    };
  },

  // ==================== ДИАЛОГ ЛОГОВ ====================
  async _openLogsDialog() {
    if (!window.WLogs) { await this.confirmDialog({ title: 'Логи', text: 'Блок логов не загружен.', okText: 'OK' }); return; }
    const today = new Date().toISOString().slice(0, 10);
    const overlay = document.createElement('div');
    overlay.className = 'wm-overlay';
    overlay.innerHTML = `
      <div class="wm-dialog glass" role="alertdialog" aria-modal="true" aria-label="Сохранить логи">
        <div class="wm-dialog-title">Сохранить логи</div>
        <div class="wm-dialog-text">
          <div style="display:flex;gap:8px;margin-bottom:8px;">
            <label style="flex:1;font-size:12px;color:#aaa;">От:
              <input type="date" id="lg-from" value="${today}" style="width:100%;padding:4px;background:#1a1226;color:#fff;border:1px solid #444;border-radius:6px;">
            </label>
            <label style="flex:1;font-size:12px;color:#aaa;">До:
              <input type="date" id="lg-to" value="${today}" style="width:100%;padding:4px;background:#1a1226;color:#fff;border:1px solid #444;border-radius:6px;">
            </label>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#ccc;margin-bottom:6px;">
            <input type="checkbox" id="lg-all" checked> За всё время
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#ccc;margin-bottom:8px;">
            <input type="checkbox" id="lg-err"> Только ошибки
          </label>
          <div style="font-size:11px;color:#888;">Записей: <span id="lg-n">…</span></div>
        </div>
        <div class="wm-dialog-buttons col">
          <button type="button" class="g-btn primary wm-b" id="lg-dl">Скачать wm.logs.txt</button>
          <button type="button" class="g-btn ghost wm-b" id="lg-json">Скачать .json</button>
          <button type="button" class="g-btn ghost wm-b" id="lg-no">Отмена</button>
        </div>
      </div>`;
    const host = document.querySelector('.settings-layout') || document.body;
    host.appendChild(overlay);
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('show')));

    const opts = () => {
      const o = {};
      if (!overlay.querySelector('#lg-all').checked) {
        const f = overlay.querySelector('#lg-from').value;
        const t = overlay.querySelector('#lg-to').value;
        if (f) o.from = f + 'T00:00:00';
        if (t) o.to = t + 'T23:59:59';
      }
      if (overlay.querySelector('#lg-err').checked) o.errorsOnly = true;
      return o;
    };
    const upd = async () => {
      try { const rows = await WLogs.queryAsync(opts()); const el = overlay.querySelector('#lg-n'); if (el) el.textContent = rows.length; } catch (e) {}
    };
    ['#lg-from', '#lg-to', '#lg-all', '#lg-err'].forEach(s => overlay.querySelector(s).addEventListener('change', upd));
    upd();

    const close = (sound) => {
      if (sound) this.playUI(sound);
      overlay.classList.remove('show');
      setTimeout(() => overlay.remove(), 130);
    };
    overlay.querySelector('#lg-dl').onclick = async () => {
      const o = opts(); const name = o.errorsOnly ? 'wm.errors.txt' : 'wm.logs.txt';
      this.playUI('transition');
      const ok = await WLogs.saveAsAsync(o, name);
      L('save-logs-download', name + ': ' + ok, ['WLogs.saveAsAsync']);
      close(null);
    };
    overlay.querySelector('#lg-json').onclick = async () => {
      const o = opts(); const name = o.errorsOnly ? 'wm.errors.json' : 'wm.logs.json';
      this.playUI('transition');
      if (WLogs.saveJSONAsync) { await WLogs.saveJSONAsync(o, name); L('save-logs-json', name, ['WLogs.saveJSONAsync']); }
      close(null);
    };
    overlay.querySelector('#lg-no').onclick = () => close('btn_back');
    overlay.onclick = (e) => { if (e.target === overlay) close('btn_back'); };
  },

  // ==================== СОХРАНЕНИЕ / МОДАЛКА ====================
  markChanged() { this._syncDirty(); },
  async saveSettings() {
    this.playUI('transition');
    Settings.save();
    this._snapshot = JSON.parse(JSON.stringify(Settings.current));
    this._syncDirty();
    this._buzz(this._canVib ? [12, 30, 18] : 14);
    L('save', 'настройки сохранены', ['Settings.save()']);
  },

  confirmDialog({ title = 'Подтверждение', text = '', okText = 'Да', cancelText = 'Нет', danger = false, buttons = null } = {}) {
    if (this._dialogOpen) return Promise.resolve(false);
    this._dialogOpen = true;
    this._buzz(10);
    const btns = buttons || [
      { id: false, label: cancelText, cls: 'ghost' },
      { id: true,  label: okText,     cls: danger ? 'danger' : 'primary' }
    ];
    const enterId = buttons ? buttons[0].id : true;
    return new Promise(resolve => {
      const host = document.querySelector('.settings-layout') || document.body;
      const overlay = document.createElement('div');
      overlay.className = 'wm-overlay';
      overlay.innerHTML = `
        <div class="wm-dialog glass" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
          <div class="wm-dialog-title">${esc(title)}</div>
          <div class="wm-dialog-text">${esc(text)}</div>
          <div class="wm-dialog-buttons ${btns.length > 2 ? 'col' : ''}">
            ${btns.map((b, i) => `<button type="button" data-i="${i}" class="g-btn ${esc(b.cls)} wm-b">${esc(b.label)}</button>`).join('')}
          </div>
        </div>`;
      host.appendChild(overlay);
      requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('show')));
      let closing = false;
      const close = (result, sound) => {
        if (closing) return;
        closing = true;
        document.removeEventListener('keydown', onKey);
        if (sound) this.playUI(sound);
        overlay.classList.remove('show');
        this._dialogOpen = false;
        setTimeout(() => { overlay.remove(); resolve(result); }, 130);
      };
      const onKey = (e) => {
        if (!overlay.isConnected) { document.removeEventListener('keydown', onKey); return; }
        if (e.key === 'Escape') { e.preventDefault(); close(btns.length > 2 ? 'stay' : false, 'btn_back'); }
        if (e.key === 'Enter')  { e.preventDefault(); close(enterId, 'btn_select'); }
        if (e.key === 'Tab') {
          e.preventDefault();
          const all = [...overlay.querySelectorAll('.wm-b')];
          const i = all.indexOf(document.activeElement);
          all[(i + 1) % all.length].focus();
        }
      };
      document.addEventListener('keydown', onKey);
      overlay.querySelectorAll('.wm-b').forEach(b => {
        b.onclick = () => {
          const def = btns[parseInt(b.dataset.i, 10)];
          close(def.id, (def.id === 'discard' || def.id === false) ? 'btn_back' : 'btn_select');
        };
      });
      overlay.onclick = (e) => { if (e.target === overlay) close(btns.length > 2 ? 'stay' : false, 'btn_back'); };
      const first = overlay.querySelector('.wm-b');
      if (first) first.focus();
    });
  },

  // ==================== КАПЛЯ КАТЕГОРИЙ ====================
  _initPill() {
    const bar = document.getElementById('cat-bar');
    if (!bar) return;
    this._measureView();
    this._measurePill();
    const idx = TABS.findIndex(t => t.id === this.currentTab);
    this._ph.x = this._ph.target = this._ph.centers[idx];
    this._ph.lastIdx = idx;
    this._pageX = idx; this._pageV = 0; this._pageShown = idx;
    this._renderPill();
    const onResize = () => {
      this._measureView();
      this._measurePill();
      const i = TABS.findIndex(t => t.id === this.currentTab);
      this._ph.x = this._ph.target = this._ph.centers[i];
      this._ph.v = 0; this._ph._lastCss = '';
      this._renderPill();
      this._liq.forEach(st => {
        if (!st.el.isConnected) return;
        st.measured = false; st.measure();
        if (!st.cont) st.x = st.target = st.pos[st.idx];
        else { st.x = st.target = st.min + (st.max - st.min) * (((st.lastV ?? st.cMin) - st.cMin) / ((st.cMax - st.cMin) || 1)); this._syncLabel(st, st.lastV ?? st.cMin); }
        st._css = ''; st._fillW = -1;
        this._renderLiq(st, true);
      });
      this._applyRenderTargets();
    };
    if ('ResizeObserver' in window) { this._ro = new ResizeObserver(onResize); this._ro.observe(bar); }
    else window.addEventListener('resize', onResize);
  },
  _measurePill() {
    const bar = document.getElementById('cat-bar');
    const pill = document.getElementById('cat-pill');
    if (!bar || !pill) return;
    const r = bar.getBoundingClientRect();
    const pad = this._ph.pad;
    this._ph.segW = (r.width - pad * 2) / TABS.length;
    this._ph.centers = TABS.map((_, i) => pad + this._ph.segW * (i + 0.5));
    pill.style.width  = (this._ph.segW - 8) + 'px';
    pill.style.height = (r.height - 10) + 'px';
  },
  _pillDown(e) {
    if (!this._active) return;
    this._tryMusicRetry();
    const bar = document.getElementById('cat-bar');
    try { bar.setPointerCapture(e.pointerId); } catch (err) {}
    const rect = bar.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const ph = this._ph;
    ph.dragging = false; ph.moved = false;
    ph.downX = x; ph.downY = y; ph.downT = performance.now();
    ph.downIdx = clamp(Math.floor((x - ph.pad) / ph.segW), 0, TABS.length - 1);
    ph.press = this._pressFrom(e, ph); ph.pressX = x;
    if (Math.abs(ph.v) > 40) ph.brakeUntil = performance.now() + BRAKE_MS;
    ph.target = ph.centers[ph.downIdx];
    ph.lastIdx = ph.downIdx;
  },
  _pillMove(e) {
    const ph = this._ph;
    if (ph.downT === 0) return;
    const bar = document.getElementById('cat-bar');
    const rect = bar.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    ph.press = this._pressFrom(e, ph); ph.pressX = x;
    if (!ph.moved && (Math.abs(x - ph.downX) > 7 || Math.abs(y - ph.downY) > 7)) ph.moved = true;
    if (!ph.moved) return;
    ph.dragging = true; ph.brakeUntil = 0;
    ph.target = clamp(x, ph.centers[0], ph.centers[TABS.length - 1]);
    ph.rawOver = Math.max(0, x - ph.centers[TABS.length - 1], ph.centers[0] - x);
    const dy = y - ph.downY;
    ph.yT = clamp(dy * 0.10, -WALL_Y, WALL_Y);
    ph.wallY = Math.max(0, Math.abs(dy) - WALL_DEAD);
  },
  _pillUp(e) {
    const ph = this._ph;
    if (ph.downT === 0) return;
    const wasDrag = ph.moved;
    const downIdx = ph.downIdx;
    ph.downT = 0; ph.dragging = false;
    ph.rawOver = 0; ph.wallY = 0; ph.yT = 0;
    try { document.getElementById('cat-bar').releasePointerCapture(e.pointerId); } catch (err) {}
    if (!wasDrag) { this._commit(downIdx); return; }
    const idx = clamp(Math.round((ph.x - ph.pad) / ph.segW - 0.5), 0, TABS.length - 1);
    ph.target = ph.centers[idx];
    this._commit(idx);
  },
  _pillCancel() {
    const ph = this._ph;
    ph.downT = 0; ph.dragging = false; ph.rawOver = 0; ph.wallY = 0; ph.yT = 0;
    const i = TABS.findIndex(t => t.id === this.currentTab);
    ph.target = ph.centers[i];
  },

  _renderPill() {
    const pill = document.getElementById('cat-pill');
    const track = document.getElementById('pages-track');
    if (!pill) return;
    const ph = this._ph;
    const c0 = ph.centers[0], cN = ph.centers[TABS.length - 1];
    const vs = smoothVel(ph, ph._dt || 0.016);
    const speed = Math.abs(vs);

    const sqX = Math.min((ph.rawOver || 0) / 85 + (ph.hitX || 0) * 0.6, 0.26);
    const sqY = Math.min((ph.wallY || 0) / 130 + Math.abs(ph.y || 0) / WALL_Y * 0.07, 0.22);
    let sx = 1, sy = 1, skew = 0;
    if (!this._reducedMotion) {
      const s = Math.min(speed / STRETCH_DIV, STRETCH_MAX);
      const bulge = (ph.hold || 0) * (0.06 + (ph.pressS || 0) * 0.15);
      sx = 1 + s + bulge + sqY * 0.35 - sqX * 0.30;
      sy = 1 - s * SQUEEZE_Y + bulge * 0.7 + sqX * 0.35 - sqY * 0.30;
      skew = clamp(-vs / 620, -SKEW_MAX, SKEW_MAX);
    } else { ph.x = ph.target; ph.v = 0; ph.y = 0; }

    const css = `translate3d(${ph.x.toFixed(2)}px, ${(ph.y || 0).toFixed(2)}px, 0) translate(-50%,-50%) skewX(${skew.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (css !== ph._lastCss) { pill.style.transform = css; ph._lastCss = css; }

    const po = ((ph.downT ? 1 : 0) * (ph.pressS || 0));
    if (Math.abs((ph._po ?? -1) - po) > 0.015) {
      pill.style.setProperty('--pressop', po.toFixed(2));
      pill.style.setProperty('--pressx', (ph.pressX - ph.x + pill.offsetWidth * sx / 2).toFixed(1) + 'px');
      ph._po = po;
    }
    if (Math.abs((ph._sq ?? -1) - sqX) > 0.012 || Math.abs((ph._sqy ?? -1) - sqY) > 0.012) {
      pill.style.setProperty('--spill', sqX.toFixed(3));
      pill.style.setProperty('--spilly', sqY.toFixed(3));
      pill.style.setProperty('--spilldir', (ph.rawOver && ph.x >= cN - 0.5) ? 1 : (ph.rawOver ? -1 : (ph.hitX ? (ph.v > 0 ? 1 : -1) : 0)));
      pill.style.setProperty('--spilldiry', (ph.y || 0) < 0 ? -1 : 1);
      ph._sq = sqX; ph._sqy = sqY;
    }

    // ★ СТРАНИЦЫ: пружина, ζ зависит от скорости перелистывания ★
    if (track) {
      const raw = clamp((ph.x - c0) / ph.segW, 0, TABS.length - 1);
      const p = pageSpringParams(ph.vSmooth || 0);
      const [nx, nv] = springAny(this._pageX, this._pageV, raw, p.k, p.c, ph._dt || 0.016);
      this._pageX = nx; this._pageV = nv;

      const breath = this._reducedMotion ? 0 : Math.sin(this._breathT * 2 * Math.PI * BREATH_HZ) * BREATH_AMP;
      const w = this._viewW || track.parentElement.clientWidth || innerWidth;
      const px = -(this._pageX * w) + breath;
      const tcss = `translate3d(${px.toFixed(2)}px,0,0)`;
      if (tcss !== this._trackCss) { track.style.transform = tcss; this._trackCss = tcss; }

      const shown = Math.round(this._pageX);
      if (shown !== this._pageShown) {
        this._pageShown = shown;
        const kids = track.children;
        for (let i = 0; i < kids.length; i++) {
          kids[i].style.visibility = Math.abs(i - this._pageX) < 1.15 ? 'visible' : 'hidden';
        }
      }
    }
  },

  // ==================== СТИЛИ ====================
  _css() { return `
    .settings-layout {
      --gx: 50%; --gy: 40%;
      position: absolute; inset: 0; display: flex; flex-direction: column;
      background: #050308; color: #fff; overflow: hidden;
      font-family: 'WolandFont', 'Courier New', monospace;
    }
    .wm-fog { position: absolute; inset: -20%; pointer-events: none; opacity: .85; z-index: 0; }
    .wm-fog i { position: absolute; display: block; border-radius: 50%; }
    .wm-fog i:nth-child(1) { width: 62%; height: 58%; left: -2%; top: 2%;
      background: radial-gradient(closest-side, rgba(30,64,168,.55), transparent 70%);
      animation: fog1 26s ease-in-out infinite alternate; }
    .wm-fog i:nth-child(2) { width: 56%; height: 52%; right: -2%; top: 26%;
      background: radial-gradient(closest-side, rgba(12,22,74,.6), transparent 70%);
      animation: fog2 31s ease-in-out infinite alternate; }
    .wm-fog i:nth-child(3) { width: 70%; height: 58%; left: 8%; bottom: -8%;
      background: radial-gradient(closest-side, rgba(84,32,148,.5), transparent 72%);
      animation: fog3 23s ease-in-out infinite alternate; }
    .wm-fog i:nth-child(4) { width: 46%; height: 46%; left: 36%; top: 34%;
      background: radial-gradient(closest-side, rgba(20,12,46,.65), transparent 72%);
      animation: fog4 19s ease-in-out infinite alternate; }
    @keyframes fog1 { 0%{opacity:.7;transform:translate3d(0,0,0) scale(1)} 100%{opacity:.95;transform:translate3d(6%,4%,0) scale(1.12)} }
    @keyframes fog2 { 0%{opacity:.85;transform:translate3d(0,0,0) scale(1)} 100%{opacity:.6;transform:translate3d(-7%,5%,0) scale(1.08)} }
    @keyframes fog3 { 0%{opacity:.65;transform:translate3d(0,0,0) scale(1)} 100%{opacity:.95;transform:translate3d(4%,-5%,0) scale(1.15)} }
    @keyframes fog4 { 0%{opacity:.5;transform:translate3d(0,0,0) scale(1)} 100%{opacity:.85;transform:translate3d(-5%,6%,0) scale(1.1)} }
    .settings-layout > *:not(.wm-fog):not(.wm-overlay):not(.settings-glass-canvas):not(#settings-exit-veil) { position: relative; z-index: 1; }

    /* ★ backdrop-filter ТОЛЬКО на статичных элементах ★ */
    .glass, .g-btn, .cat-bar, .wm-dialog, .liq-track {
      background: rgba(255,255,255,.07);
      border: 1px solid rgba(255,255,255,.18);
      -webkit-backdrop-filter: blur(16px) saturate(1.6);
      backdrop-filter: blur(16px) saturate(1.6);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(255,255,255,.06), 0 10px 30px rgba(0,0,0,.45);
    }
    @supports not ((backdrop-filter: blur(2px)) or (-webkit-backdrop-filter: blur(2px))) {
      .glass, .g-btn, .cat-bar, .wm-dialog, .liq-track { background: rgba(30,24,42,.82); }
    }
    .setting-group::before, .cat-bar::before {
      content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0;
      background: radial-gradient(220px 160px at var(--gx) var(--gy), rgba(255,255,255,.10), transparent 70%);
    }
    .setting-group > *, .cat-bar > * { position: relative; z-index: 1; }

    .wob { animation: wm-wob .5s cubic-bezier(.22,.61,.36,1); }
    @keyframes wm-wob {
      0%   { transform: scale(1,1); }
      22%  { transform: scale(calc(1 + .028*var(--wamp,1)), calc(1 - .022*var(--wamp,1))); }
      55%  { transform: scale(calc(1 - .012*var(--wamp,1)), calc(1 + .010*var(--wamp,1))); }
      100% { transform: none; }
    }
    .hapt { animation: wm-hapt .12s ease; }
    @keyframes wm-hapt { 35%{transform:scale(1.04)} 70%{transform:scale(.99)} 100%{transform:scale(1)} }
    .liq-thumb.mov, .pill.mov { filter: brightness(1.08); }

    .settings-header { display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 14px; padding-top: calc(10px + env(safe-area-inset-top)); flex-shrink: 0; }
    .settings-title { font-size: 16px; font-weight: 700; letter-spacing: .3px; opacity: .92; }

    .g-btn { position: relative; padding: 9px 18px; font-size: 15px; color: #fff; cursor: pointer;
      border-radius: 999px; overflow: hidden; font-family: inherit;
      transition: transform .12s cubic-bezier(.22,.61,.36,1), background .14s ease, border-color .14s ease, opacity .14s ease; }
    .g-btn::before { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
      background: linear-gradient(180deg, rgba(255,255,255,.25), transparent 45%); }
    .g-btn:hover { background: rgba(255,255,255,.12); border-color: rgba(255,255,255,.35); }
    .g-btn:active { transform: scale(.97); }
    .g-btn.primary { background: rgba(255,20,20,.22); border-color: rgba(255,70,70,.55); }
    .g-btn.danger { background: rgba(120,0,0,.45); border-color: rgba(255,0,0,.6); }
    .g-btn.wide { width: 100%; padding: 11px 34px 11px 14px; text-align: left; font-size: 13px; }

    .save-btn {
      opacity: .35; pointer-events: none; filter: saturate(.35) brightness(.8);
      transition: opacity .25s ease, filter .25s ease, background .25s ease,
                  border-color .25s ease, box-shadow .25s ease, transform .25s ease;
    }
    .save-btn.show {
      opacity: 1; pointer-events: auto; filter: none;
      background: rgba(255,20,20,.28); border-color: rgba(255,80,80,.75);
      box-shadow: 0 0 18px rgba(255,0,0,.28), inset 0 1px 0 rgba(255,255,255,.25);
    }

    /* ★ СТРАНИЦЫ: жёсткий клип — никогда не видно две сразу ★ */
    .settings-pages { position: relative; flex: 1; overflow: hidden; contain: layout paint; }
    .pages-track { display: flex; height: 100%; width: 100%; }
    .settings-page {
      flex: 0 0 100%; width: 100%; height: 100%; overflow-y: auto; overflow-x: hidden;
      padding: 10px 0 18px; box-sizing: border-box;
      display: flex; flex-direction: column; align-items: center; gap: 9px;
      scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.28) transparent;
      contain: layout paint;
    }
    .settings-page::-webkit-scrollbar { width: 6px; }
    .settings-page::-webkit-scrollbar-thumb { background: rgba(255,255,255,.22); border-radius: 3px; }
    .settings-page > * { flex: 0 0 auto; animation: wm-rise .22s cubic-bezier(.22,.61,.36,1) both; }
    @keyframes wm-rise { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:none} }

    .setting-group { width: 86%; max-width: 620px; padding: 9px 13px; border-radius: 16px;
      display: flex; flex-direction: column; gap: 6px; box-sizing: border-box;
      contain: layout paint style; }
    .setting-group label { font-size: 13px; color: #d8d8dc; display: flex; justify-content: space-between; align-items: center; }
    .setting-group label b { color: #fff; font-weight: 600; font-variant-numeric: tabular-nums; }

    .tip-icon { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px;
      border-radius: 50%; font-size: 10px; font-weight: 700; background: rgba(255,255,255,.07);
      border: 1px solid rgba(255,255,255,.22); color: rgba(255,255,255,.8); cursor: help; flex-shrink: 0;
      transition: background .14s ease, border-color .14s ease; }
    .tip-icon:hover { background: rgba(255,255,255,.16); border-color: rgba(255,255,255,.5); }
    .tip-icon.btn-tip { position: absolute; right: 9px; top: 50%; transform: translateY(-50%); z-index: 2; }

    .liq-line { position: relative; height: 50px; touch-action: none; user-select: none; -webkit-user-select: none; outline: none;
      contain: layout paint; }
    .liq-line.wide-labels { height: 60px; }
    .liq-line:focus-visible .liq-track { box-shadow: 0 0 0 3px rgba(255,255,255,.25), inset 0 1px 2px rgba(0,0,0,.55); }
    .liq-track { position: absolute; left: 26px; right: 26px; top: 34px; height: 4px; border-radius: 999px;
      background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.14);
      box-shadow: inset 0 1px 2px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.12); }
    .liq-fill { position: absolute; left: 27px; top: 35px; height: 3px; border-radius: 999px;
      background: rgba(255,255,255,.7); box-shadow: 0 0 8px rgba(255,255,255,.35); pointer-events: none; }

    /* ★ ШАЙБА: БЕЗ backdrop-filter и БЕЗ filter:blur — стекло готовым градиентом ★
       Тот же вид преломления и блика, но 0 re-blur фона за кадр. */
    .liq-thumb { position: absolute; top: 0; left: 0; width: 28px; height: 28px; border-radius: 50%;
      overflow: hidden; pointer-events: none; z-index: 2;
      background:
        radial-gradient(circle at 34% 26%, rgba(255,255,255,.62), rgba(255,255,255,.16) 42%, rgba(255,255,255,.05) 62%),
        linear-gradient(160deg, rgba(190,205,235,.34), rgba(120,130,170,.20) 55%, rgba(230,235,255,.30));
      border: 1px solid rgba(255,255,255,.45);
      box-shadow: inset 0 2px 2px rgba(255,255,255,.6), inset 0 -2px 3px rgba(255,255,255,.14), 0 6px 14px rgba(0,0,0,.45); }
    .liq-thumb::before { content: ''; position: absolute; inset: 0; border-radius: inherit; z-index: 2;
      background: linear-gradient(180deg, rgba(255,255,255,.55), transparent 46%, rgba(255,255,255,.10)); }
    .liq-thumb::after { content: ''; position: absolute; top: 16%; bottom: 16%; width: calc(var(--spill,0) * 20px);
      border-radius: 50%; z-index: 1;
      background: radial-gradient(closest-side, rgba(255,255,255,.34), rgba(255,255,255,0) 78%);
      left: calc(var(--spilldir,0) * -1 * var(--spill,0) * 18px); opacity: var(--spill,0); }
    .liq-vspill { position: absolute; left: 16%; right: 16%; height: calc(var(--spilly,0) * 18px);
      border-radius: 50%; z-index: 1; pointer-events: none;
      background: radial-gradient(closest-side, rgba(255,255,255,.32), rgba(255,255,255,0) 78%);
      top: calc(50% - var(--spilldiry,1) * (50% + var(--spilly,0) * 8px)); opacity: var(--spilly,0); }
    .liq-shine { position: absolute; top: 50%; left: var(--pressx,50%); width: 30px; height: 30px; z-index: 3;
      transform: translate(-50%,-50%); border-radius: 50%;
      background: radial-gradient(circle, rgba(255,255,255,.5), transparent 65%);
      opacity: var(--pressop,0); }
    .liq-ripple { position: absolute; top: 50%; left: var(--rx,50%); width: 8px; height: 8px; z-index: 4;
      transform: translate(-50%,-50%); border-radius: 50%; pointer-events: none;
      border: 1.5px solid rgba(255,255,255,.55); opacity: 0; }
    .liq-thumb.rip .liq-ripple { animation: wm-ripple .5s cubic-bezier(.22,.61,.36,1); }
    @keyframes wm-ripple { 0%{width:6px;height:6px;opacity:.7} 100%{width:34px;height:34px;opacity:0} }

    .liq-stop { position: absolute; top: 36px; left: calc(26px + (100% - 52px) * var(--t));
      transform: translate(-50%,-50%); background: none; border: none; cursor: pointer;
      color: rgba(255,255,255,.5); padding: 5px; font-family: inherit;
      transition: color .16s ease, transform .14s cubic-bezier(.22,.61,.36,1); }
    .liq-stop:active { transform: translate(-50%,-50%) scale(.94); }
    .liq-stop.on { color: #fff; }
    .liq-label { position: absolute; bottom: calc(100% + 3px); left: 50%; transform: translateX(-50%);
      font-size: 9.5px; font-weight: 600; text-align: center; line-height: 1.15;
      white-space: normal; width: max-content; max-width: 92px;
      padding: 1px 5px; border-radius: 5px; background: rgba(10,8,16,.6);
      overflow: visible; text-overflow: clip; }
    .liq-stop.on .liq-label { background: rgba(255,255,255,.16); color: #fff; }
    .liq-dot { display: block; width: 8px; height: 8px; border-radius: 50%; border: 2px solid currentColor; opacity: .85;
      transition: background .16s ease, box-shadow .16s ease; }
    .liq-stop.on .liq-dot { background: currentColor; box-shadow: 0 0 8px rgba(255,255,255,.5); }

    .system-actions { display: flex; flex-direction: column; gap: 12px; width: 86%; max-width: 620px; align-items: stretch; }

    .cat-bar-wrap { padding: 8px 12px; padding-bottom: calc(8px + env(safe-area-inset-bottom)); flex-shrink: 0; }
    .cat-bar { position: relative; display: flex; height: 52px; border-radius: 999px;
      touch-action: none; user-select: none; -webkit-user-select: none; max-width: 560px; margin: 0 auto;
      contain: layout paint style;
      box-shadow: inset 0 2px 6px rgba(0,0,0,.5), inset 0 -1px 0 rgba(255,255,255,.12), 0 10px 30px rgba(0,0,0,.45); }
    .cat-btn { flex: 1; position: relative; z-index: 2; background: none; border: none; cursor: pointer;
      color: rgba(255,255,255,.55); font-size: 14px; font-weight: 600; border-radius: 999px; font-family: inherit;
      transition: color .18s ease, transform .14s cubic-bezier(.22,.61,.36,1); }
    .cat-btn:active { transform: scale(.97); }
    .cat-btn.active { color: #fff; text-shadow: 0 0 12px rgba(255,255,255,.45); }
    .cat-btn:focus-visible { outline: 2px solid rgba(255,255,255,.6); outline-offset: -4px; }

    /* ★ КАПЛЯ: тоже без backdrop-filter ★ */
    .pill { position: absolute; left: 0; top: 50%; z-index: 1; border-radius: 999px; overflow: hidden;
      pointer-events: none;
      background:
        radial-gradient(120% 160% at 30% 18%, rgba(255,255,255,.42), rgba(255,255,255,.12) 46%, rgba(255,255,255,.05) 70%),
        linear-gradient(165deg, rgba(200,212,240,.30), rgba(130,140,180,.18) 58%, rgba(235,240,255,.26));
      border: 1px solid rgba(255,255,255,.36);
      box-shadow: inset 0 2px 2px rgba(255,255,255,.55), inset 0 -2px 3px rgba(255,255,255,.14), 0 6px 16px rgba(0,0,0,.4); }
    .pill::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
      background: linear-gradient(180deg, rgba(255,255,255,.38), transparent 42%, rgba(255,255,255,.07)); }
    .pill::before { content: ''; position: absolute; top: 12%; bottom: 12%; width: calc(var(--spill,0) * 38px);
      border-radius: 50%; z-index: 3;
      background: radial-gradient(closest-side, rgba(255,255,255,.32), rgba(255,255,255,0) 78%);
      left: calc(var(--spilldir,0) * -1 * var(--spill,0) * 34px); opacity: var(--spill,0); }
    .pill-vspill { position: absolute; left: 6%; right: 6%; height: calc(var(--spilly,0) * 24px);
      border-radius: 50%; z-index: 3; pointer-events: none;
      background: radial-gradient(closest-side, rgba(255,255,255,.30), rgba(255,255,255,0) 78%);
      top: calc(50% - var(--spilldiry,1) * (50% + var(--spilly,0) * 11px)); opacity: var(--spilly,0); }
    .pill-press { position: absolute; top: 50%; left: var(--pressx,50%); width: 46px; height: 46px;
      transform: translate(-50%,-50%); border-radius: 50%; pointer-events: none;
      background: radial-gradient(circle, rgba(255,255,255,.5), transparent 65%);
      opacity: var(--pressop,0); }

    .settings-layout.sound-locked { cursor: default; }

    .wm-overlay { position: absolute; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center;
      background: rgba(0,0,0,0);
      transition: background .14s ease; }
    .wm-overlay.show { background: rgba(5,2,10,.62); }
    .wm-dialog { width: min(92%, 380px); padding: 18px; border-radius: 24px; background: rgba(26,18,34,.92);
      transform: translateY(8px) scale(.98); opacity: 0;
      transition: transform .16s cubic-bezier(.22,.61,.36,1), opacity .14s ease; }
    .wm-overlay.show .wm-dialog { transform: none; opacity: 1; }
    .wm-dialog-title { font-size: 18px; font-weight: 700; margin-bottom: 8px; }
    .wm-dialog-text { font-size: 14px; color: #cfcfd6; line-height: 1.45; margin-bottom: 14px; }
    .wm-dialog-buttons { display: flex; gap: 10px; }
    .wm-dialog-buttons.col { flex-direction: column; }
    .wm-dialog-buttons .g-btn { flex: 1; padding: 12px 10px; text-align: center; }

    .wm-tooltip { position: fixed; z-index: 120; padding: 10px 14px; max-width: 280px;
      background: rgba(32,22,44,.96); color: #fff; font-size: 13px; line-height: 1.4;
      border: 1px solid rgba(255,255,255,.18); border-radius: 12px;
      box-shadow: 0 8px 24px rgba(0,0,0,.6); opacity: 0; transform: translateY(4px);
      transition: opacity .12s ease, transform .12s ease; pointer-events: none; }
    .wm-tooltip.show { opacity: 1; transform: none; }

    @media (prefers-reduced-motion: reduce) {
      .settings-page > * { animation: none; }
      .wm-fog i { animation: none; }
      .g-btn, .cat-btn, .wm-dialog, .wm-tooltip, .wob, .hapt, .liq-ripple { transition: none; animation: none; }
    }
  `; }
};
