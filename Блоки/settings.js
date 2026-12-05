// Блоки/settings.js
import { Settings } from '../Фон/settings-manager.js';

const MUSIC_ID   = 'menu_settings_theme';
const MUSIC_PATH = './Звуки/Меню/Настройки.opus';
const DEMO_ID    = 'audio_demo';
const DEMO_PATH  = './Звуки/Эффекты/Звук.wav';
const MUSIC_BASE = 0.32;
const FX_BASE    = 0.8;

const TABS = [
  { id: 'audio',      label: 'Звук' },
  { id: 'brightness', label: 'Яркость' },
  { id: 'graphics',   label: 'Графика' },
  { id: 'system',     label: 'Система' }
];

const UI_FALLBACK = { btn_click: 0.30, btn_select: 0.30, btn_back: 0.35, transition: 0.50, reset: 0.50 };
const SPRING_RELEASE = { k: 300, c: 24 };
const SPRING_DRAG    = { k: 900, c: 50 };
const BRAKE_MS = 80, BRAKE_DAMP = 55;
const STRETCH_DIV = 2200, STRETCH_MAX = 0.42;
const LINE_PAD = 18;
const LINE_THUMB_TOP = 34;
const WALL_Y = 8;
const WALL_DEAD = 50;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const TIPS = {
  masterVol: 'Громкость музыки настроек и всего, кроме звуков эффектов.',
  effectsVol: 'Громкость игровых эффектов: шаги, двери, предметы, демо-звук.',
  audioMode: 'Режим воспроизведения. При смене играет демо-звук в новом режиме.',
  brightness: 'Общая яркость: 0–150 пунктов, нижняя граница задаётся порогом ниже.',
  minBrightness: 'Нижний порог яркости: при 0% основной яркости видно именно его.',
  shadows: 'Качество теней. Выше — реалистичнее, но тяжелее для устройства.',
  realisticLight: 'Качество и реалистичность освещения сцен.',
  render3D: 'Качество 3D-рендеринга объектов и окружения.',
  textureQuality: 'Детализация текстур поверхностей.',
  drawDistance: 'Как далеко видны объекты. Влияет на производительность.',
  resetAll: 'Вернуть все настройки к заводским. Игра перезапустится.',
  clearCache: 'Очистить кэш медиа и кода. Игра перезапустится.'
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
  _snapshot: null, _canVib: false,
  _liq: new Map(), _liqRaf: null,
  _ph: { x:0, y:0, v:0, vy:0, target:0, yT:0, dragging:false, pop:0, press:0, pressS:0, hold:0,
         pressX:0, brakeUntil:0, rawOver:0, wallY:0, hitX:0,
         vibAcc:0, lastVib:0, touchF:0,
         lastIdx:0, raf:null, lastT:0, centers:[], segW:0, pad:5, downX:0, downY:0, downT:0, moved:false, downIdx:0 },

  _buzz(ms, el) {
    if (this._canVib) { try { navigator.vibrate(ms); } catch (e) {} return; }
    if (el && el.classList) {
      el.classList.remove('hapt'); void el.offsetWidth; el.classList.add('hapt');
      setTimeout(() => el.classList.remove('hapt'), 110);
    }
  },
  _vibMove(st, dt, el) {
    const speed = Math.abs(st.v) + Math.abs(st.vy || 0);
    if (el) el.classList.toggle('mov', !this._canVib && (st.dragging || speed > 60));
    if (!this._canVib) return;
    if (!st.downT && speed < 60) return;
    st.vibAcc = (st.vibAcc || 0) + speed * dt;
    const now = performance.now();
    if (st.vibAcc > 16 && now - (st.lastVib || 0) > 45) {
      try { navigator.vibrate(Math.round(clamp(4 + (st.pressS ?? 0.5) * 6 + speed / 500, 4, 16))); } catch (e) {}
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
  // ★ UI-звуки: normalize:true ★
  _playFree(name) {
    const eng = window.SoundsEngine;
    if (!eng) return;
    eng.play(name, { type: 'effects', dolby: false, normalize: true });
  },

  // ==================== ЛИНЗОВАЯ КАРТА (преломление + увеличение) ====================
  _buildLensMap() {
    const S = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const img = g.createImageData(S, S);
    const vec = new Float32Array(S * S * 2);
    let maxMag = 0.0001;
    const K = 1.18;
    const inner = 1 - 1 / K;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const nx = (x + 0.5) / S * 2 - 1;
        const ny = (y + 0.5) / S * 2 - 1;
        const r = Math.hypot(nx, ny);
        const i = (y * S + x) * 2;
        if (r >= 1 || r === 0) { vec[i] = 0; vec[i + 1] = 0; continue; }
        const bezel = Math.pow(Math.max(0, (r - 0.55) / 0.45), 1.6);
        const mag = inner + bezel * 0.55;
        const dx = -nx / r * mag * r;
        const dy = -ny / r * mag * r;
        vec[i] = dx; vec[i + 1] = dy;
        maxMag = Math.max(maxMag, Math.hypot(dx, dy));
      }
    }
    for (let p = 0; p < S * S; p++) {
      const dx = vec[p * 2] / maxMag, dy = vec[p * 2 + 1] / maxMag;
      img.data[p * 4]     = Math.round(128 + dx * 127);
      img.data[p * 4 + 1] = Math.round(128 + dy * 127);
      img.data[p * 4 + 2] = 128;
      img.data[p * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  },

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
    this._uiLockUntil = 0;
    this._dialogOpen = false;
    this._musicRetry = false;
    this._canVib = typeof navigator !== 'undefined' && !!navigator.vibrate;
    this._liq.clear();
    this._snapshot = JSON.parse(JSON.stringify(Settings.current));
    this.hasUnsavedChanges = false;
    this._reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.applyEngineVolumes(0);
    this._renderShell(container);
    const lensImg = container.querySelector('#wm-lens-img');
    if (lensImg) lensImg.setAttribute('href', this._buildLensMap());
    this._initPill();
    this._bindWobble(container);
    this._bindSheen(container);
    this._startMusic();
    this._preloadDemo();
    this._bindTooltips(container);

    const layout = container.querySelector('.settings-layout');
    if (!this._reducedMotion && layout.animate) {
      layout.animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }],
        { duration: 160, easing: 'cubic-bezier(.32,.72,0,1)' });
    }

    this._visHandler = () => {
      const eng = window.SoundsEngine;
      if (!this._active || !eng || !eng.ctx) return;
      if (document.hidden) { eng.ctx.suspend(); this._sleepPill(); this._sleepLiq(); }
      else { eng.ctx.resume(); this._wakePill(); this._tryMusicRetry(); }
    };
    document.addEventListener('visibilitychange', this._visHandler);
  },

  async leave() {
    this._active = false;
    this._musicToken++;
    this._stopDemo();
    if (!this._snapEq() && this._snapshot) {
      Settings.current = JSON.parse(JSON.stringify(this._snapshot));
      Settings.apply();
    }
    const layout = document.querySelector('.settings-layout');
    const anim = (layout && layout.animate && !this._reducedMotion)
      ? layout.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})
      : Promise.resolve();
    await Promise.all([anim, this._stopMusic(280)]);
    this._cleanup();
  },

  _cleanup() {
    this._sleepPill(); this._sleepLiq();
    this._unbindTooltips();
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._visHandler) { document.removeEventListener('visibilitychange', this._visHandler); this._visHandler = null; }
    clearInterval(this._busTimers.music); clearInterval(this._busTimers.effects);
    this._musicSource = null;
  },

  // ==================== МУЗЫКА (normalize:false) / ДЕМО (normalize:true) ====================
  _ensureMusicBuffer(eng) {
    if (eng.loadedBuffers[MUSIC_ID] || this._musicLoading) return;
    this._musicLoading = (async () => {
      try {
        const res = await fetch(new URL(MUSIC_PATH, document.baseURI).href, { cache: 'force-cache' });
        if (!res.ok) throw new Error(res.status);
        const buf = await eng.ctx.decodeAudioData(await res.arrayBuffer());
        if (!eng.loadedBuffers[MUSIC_ID]) {
          eng.loadedBuffers[MUSIC_ID] = buf;
          eng.normGain[MUSIC_ID + '|0'] = 1;   // музыка — по %, gain 1
        }
      } catch (e) {}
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
      this._musicSource = eng.play(MUSIC_ID, {
        type: 'music', loop: true, volume: this._musicTrackVolume(),
        dolby: Settings.current.audioMode === 'dolby', normalize: false
      });
      this._fadeBus('music', this._musicBusTarget(), 700);
    } catch (e) { console.warn('[Settings] музыка:', e); }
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
      } catch (e) { console.warn('[Settings] демо fetch (' + mode + '):', e); }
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
        const m = this._pendingDemo;
        this._pendingDemo = null;
        if (ok && m) this._playDemoForMode(m);
        else if (!ok) this._playFree('btn_select');
      });
      return;
    }
    this._stopDemo();
    const opts = { type: 'effects', modeOverride: mode, volume: 1, normalize: true };
    if (mode === 'stereo') opts.channelGains = [0.4, 0.6];
    if (mode === 'dolby')  opts.panSweep = true;
    const src = eng.play(DEMO_ID, opts);
    if (src) {
      this._demoSource = src;
      src.addEventListener('ended', () => { if (this._demoSource === src) this._demoSource = null; });
    }
  },

  // ==================== ЗАМОК ====================
  isLocked() { return performance.now() < this._uiLockUntil; },
  playUI(name) {
    const now = performance.now();
    if (now < this._uiLockUntil) return Promise.resolve(false);
    const eng = window.SoundsEngine;
    let sec = eng?.loadedBuffers?.[name]?.duration ?? UI_FALLBACK[name] ?? 0.30;
    if (name === 'reset') sec = Math.min(sec, 0.5);
    const ms = Math.ceil(sec * 1000) + 40;
    this._uiLockUntil = now + ms;
    const layout = document.querySelector('.settings-layout');
    layout?.classList.add('sound-locked');
    setTimeout(() => { if (!this.isLocked()) document.querySelector('.settings-layout')?.classList.remove('sound-locked'); }, ms);
    if (eng) eng.play(name, { type: 'effects', dolby: false, cutTo: name === 'reset' ? 0.5 : 0, normalize: true });
    return new Promise(res => setTimeout(() => res(true), ms));
  },

  // ==================== ГРОМКОСТЬ ====================
  _musicBusTarget() { return clamp(Settings.current.masterVolume ?? 100, 0, 150) / 100 * MUSIC_BASE; },
  _fxBusTarget()    { return clamp(Settings.current.effectsVolume ?? 100, 0, 150) / 100 * FX_BASE; },
  _musicTrackVolume() { return MUSIC_BASE * clamp(Settings.current.masterVolume ?? 100, 0, 150) / 100; },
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
  async _stopMusic(fadeMs = 280) {
    const eng = window.SoundsEngine;
    this._musicToken++;
    const src = this._musicSource; this._musicSource = null;
    if (!eng || !src) return;
    this._fadeBus('music', 0, fadeMs);
    await new Promise(r => setTimeout(r, fadeMs + 30));
    eng.stop(src);
    eng.setMasterVolume('music', this._musicBusTarget());
  },
  _restartMusicWithMode() {
    const eng = window.SoundsEngine;
    if (!eng || !this._musicSource) return;
    const buf = eng.loadedBuffers[MUSIC_ID];
    const offset = buf ? (eng.ctx.currentTime - this._musicStartedAt) % buf.duration : 0;
    eng.stop(this._musicSource);
    this._musicStartedAt = eng.ctx.currentTime - offset;
    eng.setDolbyIntensity(100);
    this._musicSource = eng.play(MUSIC_ID, {
      type: 'music', loop: true, volume: this._musicTrackVolume(), offset,
      dolby: Settings.current.audioMode === 'dolby', normalize: false
    });
  },

  // ==================== ВОЛНА: ТОЛЬКО КНОПКИ ====================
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
      el.style.setProperty('--wamp', (0.4 + press * 1.2).toFixed(2));
      el.classList.remove('wob'); void el.offsetWidth; el.classList.add('wob');
      this._buzz(6, el);
    }, true);
  },

  // блик на панелях следует за пальцем/курсором
  _bindSheen(host) {
    const layout = host.querySelector('.settings-layout');
    if (!layout) return;
    let px = 50, py = 40, queued = false;
    const apply = () => {
      queued = false;
      layout.style.setProperty('--gx', px + '%');
      layout.style.setProperty('--gy', py + '%');
    };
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
      const r = icon.getBoundingClientRect(); const tr = tip.getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(window.innerWidth - tr.width - 8, r.left + r.width / 2 - tr.width / 2)) + 'px';
      tip.style.top  = Math.max(8, r.top - tr.height - 8) + 'px';
      tip.classList.add('show');
    });
  },
  _hideTip() { if (this._tip) { this._tip.remove(); this._tip = null; } },

  // ==================== КАРКАС ====================
  _renderShell(container) {
    container.innerHTML = `
      <div class="settings-layout">
        <div class="wm-fog" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <svg width="0" height="0" style="position:absolute" aria-hidden="true">
          <filter id="wm-lens" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
            <feImage id="wm-lens-img" href="" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map"/>
            <feDisplacementMap in="SourceGraphic" in2="map" scale="34" xChannelSelector="R" yChannelSelector="G" result="disp"/>
            <feGaussianBlur in="disp" stdDeviation="0.4"/>
          </filter>
        </svg>

        <div class="settings-header">
          <button id="btn-settings-back" class="g-btn ghost">‹ Выйти</button>
          <div class="settings-title">Настройки</div>
          <button id="btn-settings-save" class="g-btn primary save-btn ${this.hasUnsavedChanges ? 'show' : ''}">Сохранить</button>
        </div>

        <div class="settings-pages" id="settings-pages"></div>

        <div class="cat-bar-wrap">
          <div class="cat-bar" id="cat-bar" role="tablist" aria-label="Категории настроек">
            <div class="pill" id="cat-pill" aria-hidden="true">
              <div class="pill-lens"></div><span class="pill-press"></span><span class="pill-vspill"></span>
            </div>
            ${TABS.map(t => `
              <button class="cat-btn ${this.currentTab === t.id ? 'active' : ''}" role="tab"
                aria-selected="${this.currentTab === t.id}" tabindex="${this.currentTab === t.id ? 0 : -1}"
                data-cat="${t.id}">${t.label}</button>`).join('')}
          </div>
        </div>

        <style>${this._css()}</style>
      </div>
    `;

    const pages = container.querySelector('#settings-pages');
    pages.innerHTML = '<div class="pages-track" id="pages-track"></div>';
    const track = pages.firstElementChild;
    TABS.forEach((t, i) => {
      const pg = document.createElement('div');
      pg.className = 'settings-page'; pg.dataset.idx = i;
      this._fillPage(pg, t.id);
      track.appendChild(pg);
    });

    container.querySelector('#btn-settings-back').onclick = async () => {
      if (this.isLocked() || this._dialogOpen) return;
      this._syncDirty();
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
        if (r === 'save') await this.saveSettings();
      }
      if (!(await this.playUI('btn_back'))) return;
      await this.leave();
      const mod = await import('./menu.js');
      if (mod?.Menu) mod.Menu.start('menu');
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
    this._wakePill();
    this._commit(idx);
  },
  _commit(idx) {
    const cat = TABS[idx].id;
    if (cat !== this.currentTab) {
      this.currentTab = cat; this.activeCategory = cat;
      this._updateTabsAria();
      this._buzz(10);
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
  },

  // ==================== КОНТЕНТ ====================
  _fillPage(page, cat) {
    page.setAttribute('role', 'tabpanel');
    if (cat === 'audio')      this._pageAudio(page);
    if (cat === 'brightness') this._pageBrightness(page);
    if (cat === 'graphics')   this._pageGraphics(page);
    if (cat === 'system')     this._pageSystem(page);
  },

  _sliderHTML(id, label, min, max, val, tipKey) {
    return `
      <div class="setting-group glass" ${tipKey ? `data-tooltip="${TIPS[tipKey]}"` : ''}>
        <label><span>${label}: <b id="val-${id}">${val}</b></span>${tipKey ? '<span class="tip-icon" aria-label="Справка">?</span>' : ''}</label>
        <div class="liq-line" id="set-${id}" data-key="${id}" data-cont="1" data-min="${min}" data-max="${max}" data-val="${val}" tabindex="0">
          <span class="liq-track"></span>
          <span class="liq-fill"></span>
          <span class="liq-thumb"><span class="liq-lens"></span><span class="liq-shine"></span><span class="liq-vspill"></span></span>
        </div>
      </div>`;
  },

  _lineHTML(id, label, options, current, tipKey) {
    const idx = Math.max(0, options.findIndex(o => o[0] === current));
    const n = options.length;
    return `
      <div class="setting-group glass" ${tipKey ? `data-tooltip="${TIPS[tipKey]}"` : ''}>
        <label><span>${label}:</span>${tipKey ? '<span class="tip-icon" aria-label="Справка">?</span>' : ''}</label>
        <div class="liq-line" id="set-${id}" data-key="${id}" data-idx="${idx}" tabindex="0">
          <span class="liq-track"></span>
          <span class="liq-fill"></span>
          <span class="liq-thumb"><span class="liq-lens"></span><span class="liq-shine"></span><span class="liq-vspill"></span></span>
          ${options.map(([v, t], i) => `
            <button type="button" class="liq-stop ${i === idx ? 'on' : ''}" data-i="${i}" data-val="${v}"
              style="--t:${n > 1 ? i / (n - 1) : 0.5}" role="radio" aria-checked="${i === idx}">
              <span class="liq-label">${t}</span><span class="liq-dot"></span>
            </button>`).join('')}
        </div>
      </div>`;
  },

  _syncLabel(st, v) {
    const group = st.el.closest('.setting-group');
    const lab = group?.querySelector('#val-' + st.key) || document.getElementById('val-' + st.key);
    if (lab && lab.textContent !== String(v)) lab.textContent = v;
  },

  // ==================== ФИЗИКА ШАЙБ: 360° + стены ====================
  _bindLine(page, id, key, opts = {}) {
    const line = page.querySelector('#set-' + id);
    if (!line) return;
    const stops = [...line.querySelectorAll('.liq-stop')];
    const n = stops.length;
    const cont = line.dataset.cont === '1';
    const st = {
      el: line, n, cont, key,
      cMin: cont ? parseFloat(line.dataset.min) : 0,
      cMax: cont ? parseFloat(line.dataset.max) : 150,
      idx: parseInt(line.dataset.idx, 10) || 0,
      x: 0, v: 0, target: 0, y: 0, vy: 0, yT: 0,
      dragging: false, grab: false, brakeUntil: 0,
      press: 0, pressS: 0, hold: 0, pressX: 0,
      downT: 0, downX: 0, downY: 0, moved: false, pop: 0, lastStop: -1,
      rawOver: 0, wallY: 0, hitX: 0,
      vibAcc: 0, lastVib: 0, touchF: 0, touched: false,
      startVal: null, changed: false, lastV: null,
      min: 0, max: 0, pos: [], width: 0, measured: false,
      onLive: opts.onLive, onRelease: opts.onRelease
    };
    this._liq.set(line, st);
    const valueAt = (x) => Math.round(st.cMin + (clamp(x, st.min, st.max) - st.min) / ((st.max - st.min) || 1) * (st.cMax - st.cMin));
    st.valueAt = valueAt;
    const measure = () => {
      const r = line.getBoundingClientRect();
      st.min = LINE_PAD; st.max = r.width - LINE_PAD; st.width = r.width;
      if (!cont) st.pos = stops.map((_, i) => st.min + (st.max - st.min) * (n > 1 ? i / (n - 1) : 0.5
