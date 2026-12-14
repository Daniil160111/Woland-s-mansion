// Блоки/settings.js
// ============================================================================
// Woland's Mansion — Настройки. Жидкое стекло + 3D-физика + Force Touch.
// ----------------------------------------------------------------------------
// • ГЛАВНОЕ ИСПРАВЛЕНИЕ: _remeasureAll() после layout → шайбы изначально
//   правильно центрированы (не ждут нажатия).
// • СТЕКЛО: реальная библиотека `liquidglass` (ybouane) для неподвижных
//   кнопок шапки и sys-кнопок; CSS-стекло для шайб (blur + rim + specular
//   + хроматическая аберрация через цветные inset-тени).
// • ФИЗИКА: нелинейная инерция, растяжение, 3D-вибрация, Force Touch.
// • СКРОЛЛ: сброс инерции при скролле страницы.
// • МУЗЫКА: без modeOverride → mono/stereo/dolby слышен живьём.
// • Возврат в меню: Menu.start('title') → полная анимация титула.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const MUSIC_ID = 'menu_settings_theme';
const MUSIC_PATH = './Звуки/Меню/Настройки.opus';
const DEMO_ID = 'audio_demo';
const DEMO_PATH = './Звуки/Эффекты/Выбор.wav';
const BASE = 0.8;

const ICONS = {
  audio: '<path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none"/><path d="M18 6a8.5 8.5 0 0 1 0 12" fill="none"/>',
  brightness: '<circle cx="12" cy="12" r="4.2"/><g fill="none"><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M19.1 4.9l-1.9 1.9M6.8 17.2l-1.9 1.9"/></g>',
  graphics: '<path d="M12 2.6l2.5 5.6 6.1.7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 8.9l6.1-.7z"/>',
  system: '<circle cx="12" cy="12" r="3.3"/><path d="M19.6 12c0-.5 0-1-.1-1.4l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-2.4-1.4L14.4 2h-4l-.4 2.3c-.9.3-1.7.8-2.4 1.4l-2.3-1-2 3.4 2 1.5c-.1.4-.1.9-.1 1.4s0 1 .1 1.4l-2 1.5 2 3.4 2.3-1c.7.6 1.5 1.1 2.4 1.4l.4 2.3h4l.4-2.3c.9-.3 1.7-.8 2.4-1.4l2.3 1 2-3.4-2-1.5c.1-.4.1-.9.1-1.4z" opacity=".5"/>'
};
const TABS = [
  { id: 'audio', label: 'Звук', icon: 'audio' },
  { id: 'brightness', label: 'Яркость', icon: 'brightness' },
  { id: 'graphics', label: 'Графика', icon: 'graphics' },
  { id: 'system', label: 'Система', icon: 'system' }
];

const SND = { click: 'btn_click', select: 'btn_select', back: 'btn_back', save: 'transition', wipe: 'reset' };
const SND_LEN = { btn_click: .30, btn_select: .30, btn_back: .35, transition: .50, reset: 1.30 };
const WIPE_CUT = 1.3;

const LINE_H = 44, LINE_CY = 22, LINE_PAD = 30;
const CAP_H = 48, CAP_CY = 24, CAP_PAD = 4;
const KN_W = 56, KN_HL = 30, KN_HC = 40;
const GREEN = '#5BE584';

const GO_ACC = 5200, GO_VMIN = 480, GO_VMAX = 2100;
const GO_PROP = 26, GO_PROP_K = 12, GO_SET_D = 0.25, GO_VSM = 26;
const IDLE_FREEZE = 0.35;
const DRAG_K = 520, DRAG_C = 46.4;

const ST_DIV = 1200, ST_MAX = .38, VOL_P = .55, SKEW = 2.4, VSM = 30, DEAD = .2;
const P_SOFT = 52, C_MAX = .22, W_PUSH = 5, C_SM = 22;
const DEP = .08, LIFT = 8, F_SM = 22;
const PRESS_GROW = 0.16;
const FORCE_PRESS_MAX = 0.26;

const OSC_TAU = 0.24;
const OSC_FREQ = 21;
const OSC_MAX = 14;

const VIB_ROT_K = 0.010;
const VIB_ROT_MAX = 3.5;
const VIB_JIT_X_K = 0.006;
const VIB_JIT_X_MAX = 1.1;

const KN_PAD = 34;

const HPX = 12;
const TIP_SPR = { k: 170, c: 24 };
const TIP_MEMB = 0.9;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('settings', a, m, c, e); } catch (x) {} };

// ============================================================================
// ТУМАН
// ============================================================================
const Fog = {
  _cv: null, _gl: null, _u: null, _raf: null, _t0: 0, _last: 0, _on: false, _onR: null,
  VS: 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}',
  FS: `precision highp float;
varying vec2 uv;uniform vec2 R;uniform float T;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(hs(i),hs(i+vec2(1,0)),u.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*nz(p);p=p*2.09+vec2(1.7,-2.3);a*=.5;}return s;}
float stars(vec2 p,float d){vec2 g=floor(p*d),f=fract(p*d);float h=hs(g);
 if(h<.972)return 0.;vec2 c=vec2(hs(g+3.1),hs(g+7.7));float r=length(f-c);
 return smoothstep(.09,0.,r)*(.55+.45*sin(T*1.7+h*40.));}
void main(){
 vec2 q=(uv-.5);q.x*=R.x/max(R.y,1.);
 float t=T*.045;
 vec2 p=q*2.15+vec2(0.,-t*.5);
 vec2 w=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t*.85));
 vec2 w2=vec2(fbm(p*1.7+2.1*w+vec2(1.7,9.2)+t*.4),fbm(p*1.7+2.1*w+vec2(8.3,2.8)-t*.3));
 float base=fbm(p+2.4*w2);
 float mid=fbm(p*2.6-w2*.8+vec2(t*.6,-t*.25));
 float fil=fbm(p*6.2+w2*2.6+vec2(-t*.9,t*.5));
 float d=smoothstep(.20,.86,base*.66+mid*.34);
 float ridge=pow(1.-abs(fil*2.-1.),7.);
 float ridge2=pow(1.-abs(mid*2.-1.),9.);
 vec3 col=mix(vec3(.010,.012,.030),vec3(.055,.042,.135),d);
 col=mix(col,vec3(.170,.110,.330),pow(d,2.4)*.9);
 col+=vec3(.46,.40,.72)*ridge*d*.62;
 col+=vec3(.30,.44,.80)*ridge2*d*.34;
 col+=vec3(.20,.26,.52)*pow(max(0.,1.-abs(q.x*.75+q.y*.62+.30)*1.35),9.)*(.35+.35*d);
 col+=vec3(.10,.20,.46)*pow(max(0.,1.-length(q-vec2(-.52,.40))*1.10),3.2)*.75;
 col+=vec3(.24,.07,.32)*pow(max(0.,1.-length(q-vec2(.60,-.34))*1.22),3.4)*.60;
 col+=vec3(.72,.78,1.)*stars(q+vec2(t*.02,0.),26.)*.55;
 col+=vec3(.60,.66,.95)*stars(q*1.7+vec2(-t*.03,t*.01),15.)*.30;
 col*=.74+.26*sin(T*.10+base*3.4);
 col*=clamp(1.-dot(q,q)*.40,.26,1.);
 col+=hs(uv*R+T)*.014-.007;
 gl_FragColor=vec4(max(col,0.),1.);
}`,
  mount(host) {
    try {
      const cv = document.createElement('canvas');
      cv.className = 'fog-gl'; cv.setAttribute('aria-hidden', 'true');
      host.insertBefore(cv, host.firstChild);
      const gl = cv.getContext('webgl', {
        antialias: false, alpha: false, depth: false, stencil: false,
        powerPreference: 'low-power', preserveDrawingBuffer: true
      });
      if (!gl) { cv.remove(); return false; }
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { gl.deleteShader(o); return null; } return o; };
      const vs = sh(gl.VERTEX_SHADER, this.VS), fs = sh(gl.FRAGMENT_SHADER, this.FS);
      if (!vs || !fs) { cv.remove(); return false; }
      const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
      gl.deleteShader(vs); gl.deleteShader(fs);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return false; }
      gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this._cv = cv; this._gl = gl;
      this._u = { R: gl.getUniformLocation(pr, 'R'), T: gl.getUniformLocation(pr, 'T') };
      this._t0 = performance.now(); this._last = 0; this._on = true;
      this._size();
      this._onR = () => this._size();
      window.addEventListener('resize', this._onR);
      const loop = now => { if (!this._on) return; this._raf = requestAnimationFrame(loop);
        if (now - this._last < 41) return;
        this._last = now; this._size();
        gl.uniform2f(this._u.R, cv.width, cv.height);
        gl.uniform1f(this._u.T, (now - this._t0) / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 6); };
      this._raf = requestAnimationFrame(loop);
      return true;
    } catch (e) { L('fog', 'фолбэк CSS', ['Fog.mount()'], e, 'warn'); return false; }
  },
  _size() { const cv = this._cv, gl = this._gl; if (!cv || !gl) return;
    const h = Math.min(360, Math.max(200, Math.round(innerHeight * .42)));
    const w = Math.max(240, Math.round(h * (innerWidth / Math.max(innerHeight, 1)) / 2) * 2);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } },
  unmount() { this._on = false; if (this._raf) cancelAnimationFrame(this._raf); this._raf = null;
    if (this._onR) window.removeEventListener('resize', this._onR);
    try { this._gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {}
    if (this._cv) this._cv.remove();
    this._cv = null; this._gl = null; }
};

const Ticker = {
  _fn: null, _raf: null, _last: 0,
  start(fn) { if (this._raf !== null) return; this._fn = fn; this._last = performance.now();
    const loop = now => { this._raf = requestAnimationFrame(loop);
      let dt = (now - this._last) / 1000; this._last = now;
      if (dt > .05) dt = .05; if (dt <= 0) return; try { this._fn(dt, now); } catch (e) {} };
    this._raf = requestAnimationFrame(loop); },
  stop() { if (this._raf !== null) cancelAnimationFrame(this._raf); this._raf = null; this._fn = null; }
};

function spr(x, v, t, k, c, dt) {
  const w = Math.sqrt(k), z = c / (2 * w);
  if (Math.abs(z - 1) < .03) { const A = x - t, B = v + w * A, e = Math.exp(-w * dt);
    const nx = t + (A + B * dt) * e, nv = (B - w * (A + B * dt)) * e;
    if (Math.abs(nx - t) < DEAD && Math.abs(nv) < 2) return [t, 0]; return [nx, nv]; }
  const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n; let px = x, pv = v;
  for (let i = 0; i < n; i++) { const a = k * (t - px) - c * pv; pv += a * h; px += pv * h; }
  if (Math.abs(px - t) < DEAD && Math.abs(pv) < 2) return [t, 0]; return [px, pv];
}
const sm = (c, t, dt, r) => c + (t - c) * Math.min(1, dt * r);
const fp = o => { const x = Math.min(.95, Math.max(0, o) / P_SOFT); return x / (1 - x); };
const fc = p => C_MAX * (1 - Math.exp(-p * .9));
const fwp = p => W_PUSH * (1 - Math.exp(-p * .55));

function cruise(c, dt) {
  const d = c.target - c.x;
  const ad = Math.abs(d);
  if (ad < GO_SET_D) { c.x = c.target; c.v = 0; c.mode = 'idle'; c._idleT = 0; return; }
  let vDes;
  if (ad < GO_PROP) vDes = d * GO_PROP_K;
  else vDes = Math.sign(d) * Math.min(c.goV, Math.sqrt(2 * GO_ACC * (ad - GO_PROP * 0.5)));
  const alpha = 1 - Math.exp(-dt * GO_VSM);
  c.v += (vDes - c.v) * alpha;
  const step = c.v * dt;
  if (Math.abs(step) >= ad) {
    const lv = Math.abs(c.v);
    c._oscAmp = Math.min(Math.pow(lv / 450, 1.35) * 7, OSC_MAX);
    c._oscT = 0;
    c.x = c.target; c.v = 0; c.mode = 'idle'; c._idleT = 0;
    return;
  }
  c.x += step;
}
function go(c, target) {
  const d0 = Math.abs(target - c.x);
  c.goV = clamp(d0 * 7, GO_VMIN, GO_VMAX);
  c.target = target;
  c.mode = d0 < .5 ? 'idle' : 'go';
  c._set = false;
  c._idleT = 0;
  c._oscAmp = 0;
  c._oscT = 0;
}

const TIPS = {
  masterVol: 'Громкость музыки и всего, кроме эффектов. 100% = уровень устройства, 101–150% — усиление (+0.12 дБ/%).',
  effectsVol: 'Громкость игровых эффектов: шаги, двери, предметы, демо-звук.',
  audioMode: 'Режим звука: моно, стерео или Dolby. Применяется и к музыке, и к эффектам.',
  brightness: 'Общая яркость: 0–150. Нижняя граница задаётся порогом ниже.',
  minBrightness: 'Нижний порог яркости: при 0% основной видно именно его.',
  shadows: 'Качество теней. Выше — реалистичнее, но тяжелее.',
  realisticLight: 'Качество и реалистичность освещения сцен.',
  render3D: 'Качество 3D-рендеринга объектов и окружения.',
  textureQuality: 'Детализация текстур поверхностей.',
  drawDistance: 'Как далеко видны объекты. Влияет на производительность.',
  resetAll: 'Полностью стереть данные игры: кэш, сохранения, настройки и логи. Игра перезапустится.',
  recommended: 'Вернуть все настройки к рекомендуемым значениям.',
  logs: 'Сохранить логи работы приложения в файл.',
  clearLogs: 'Удалить записи журнала: все, только ошибки или старше указанного срока.'
};

export const SettingsMenu = {
  currentTab: 'audio', activeCategory: 'audio', hasUnsavedChanges: false,

  _on: false, _leaving: false, _lock: 0, _vib: false, _rm: false,
  _mus: null, _demo: null, _mt: 0, _mload: null, _mretry: false, _mwatch: null,
  _vis: null, _ro: null, _ro2: null, _dlg: false, _pend: null,
  _snap: null, _dT: null, _saveBtn: null, _backBtn: null, _lay: null, _lv: null,
  _track: null, _pagesEl: null, _px: 0, _tcss: '', _shown: -1,
  _ctl: new Map(), _pages: [],
  _tip: null,

  _glassLg: null, _glassTop: null, _glassReady: false,

  _scrollBound: false,
  _pageScrollHandler: null,

  _tab: { x: 0, v: 0, target: 0, vS: 0, f: 0, fS: 0, hold: 0, mode: 'idle', goV: 0, _idleT: 0,
          downT: 0, downX: 0, moved: false, downIdx: 0, drag: false,
          centers: [], segW: 0, pad: 8, halfW: 0, rect: null,
          lb: [], ib: [], tabs: [],
          touchF: 0, _lastX: null,
          _oscAmp: 0, _oscT: 0,
          _css: '', _f: -1, _c: -1, _t: -99, _set: false },

  _snd(kind) { const id = SND[kind]; if (!id) return;
    const e = window.SoundsEngine; if (!e) return;
    const now = performance.now(); if (now < this._lock) return;
    let sec = e.loadedBuffers?.[id]?.duration ?? SND_LEN[id] ?? .3;
    if (kind === 'wipe') sec = Math.min(sec, WIPE_CUT);
    this._lock = now + Math.min(160, Math.ceil(sec * 1000) + 20);
    try { e.play(id, { type: 'effects', dolby: false, volume: 1, cutTo: kind === 'wipe' ? WIPE_CUT : 0 }); } catch (x) {} },
  _sndF(kind) { this._lock = 0; this._snd(kind); },

  _stopOtherMusic() {
    const e = window.SoundsEngine; if (!e?.activeSounds) return;
    let n = 0;
    e.activeSounds.forEach(s => { try {
      const rec = e._chains?.get?.(s);
      if (rec && rec.type === 'music' && rec.id !== MUSIC_ID) { e.stop(s); n++; } } catch (x) {} });
    if (n) L('stop-other-music', 'чужих источников остановлено: ' + n, ['_stopOtherMusic()']);
  },

  _buzz(ms, el) { if (this._vib) { try { navigator.vibrate(ms); } catch (e) {} return; }
    if (el?.classList) { el.classList.remove('hapt'); void el.offsetWidth; el.classList.add('hapt');
      setTimeout(() => el.classList.remove('hapt'), 120); } },

  _force(e, c) {
    if (e.pointerType === 'mouse') return .5;
    if (typeof e.pressure === 'number' && e.pressure > .01 && e.pressure !== .5) {
      return clamp((e.pressure - .15) / .85, 0, 1);
    }
    const f = c?.touchF || 0;
    if (f > .01) return clamp(f * 1.35, 0, 1);
    if (e.width > 0 && e.height > 0) {
      return clamp((e.width * e.height - 100) / 700, .15, 1);
    }
    return .4;
  },

  _eq() { const a = this._snap || {}, b = Settings.current || {};
    for (const k in b) if (a[k] !== b[k]) return false;
    for (const k in a) if (a[k] !== b[k]) return false; return true; },
  _dirty() { if (this._dT) return;
    this._dT = setTimeout(() => { this._dT = null; const d = !this._eq();
      this.hasUnsavedChanges = d; this._saveBtn?.classList.toggle('show', d); }, 140); },
  _dirtyNow() { if (this._dT) { clearTimeout(this._dT); this._dT = null; }
    const d = !this._eq(); this.hasUnsavedChanges = d; this._saveBtn?.classList.toggle('show', d); },

  _hlAll(c, x, half) {
    if (!c.lb) return;
    for (let i = 0; i < c.lb.length; i++) {
      const b = c.lb[i];
      const kl = clamp((x - half) - b.left, 0, b.w);
      const kr = clamp((x + half) - b.left, 0, b.w);
      const on = kr - kl > .4;
      const K = on ? kl : 0, R = on ? kr : 0;
      if (Math.abs(K - (b._kl ?? -1)) > .2 || Math.abs(R - (b._kr ?? -1)) > .2) {
        b.el.style.setProperty('--kl', K.toFixed(1) + 'px');
        b.el.style.setProperty('--kr', R.toFixed(1) + 'px');
        b._kl = K; b._kr = R;
      }
    }
  },

  // ---------- СТЕКЛО: настоящий liquidglass (ybouane) для неподвижных кнопок ----------
  async _initGlass() {
    const lay = this._lay;
    if (!lay) return;

    try {
      const mod = await import('https://cdn.jsdelivr.net/npm/liquidglass/+esm');
      const LiquidGlass = mod.LiquidGlass || mod.default?.LiquidGlass || mod.default;
      if (!LiquidGlass || typeof LiquidGlass.init !== 'function') {
        throw new Error('LiquidGlass.init not found');
      }

      // Кнопки шапки (прямые дети .top)
      const top = lay.querySelector('.top');
      if (top) {
        const btns = [...top.querySelectorAll('.g-btn')];
        if (btns.length) {
          try {
            this._glassTop = await LiquidGlass.init({
              root: top,
              glassElements: btns,
              defaults: {
                cornerRadius: 999, zRadius: 999,
                floating: false, button: true,
                saturation: 0.20, brightness: 0.06, tintStrength: 0.06,
                refraction: 0.65, chromAberration: 0.04,
                edgeHighlight: 0.10, specular: 0.45, fresnel: 0.9,
                shadowOpacity: 0.30
              }
            });
            btns.forEach(b => b.classList.add('glass-active'));
            L('glass', 'liquidglass: кнопки шапки', ['LiquidGlass.init']);
          } catch (e) {
            L('glass-btn', 'liquidglass btns fail', ['LiquidGlass.init'], e, 'warn');
          }
        }
      }

      this._glassLg = LiquidGlass;
      this._glassReady = true;
    } catch (e) {
      L('glass', 'liquidglass недоступен — CSS-стекло', ['import liquidglass'], e, 'warn');
      this._glassReady = false;
    }
  },

  _tryAddGlass(el, opts = {}) {
    if (!el || !this._glassReady || !this._glassTop) return;
    if (el.classList?.contains('glass-active')) return;
    // Библиотека работает только с прямыми детьми root (.top), поэтому
    // шайбы/модалки/тултипы — через CSS-фолбэк. Сюда попадают только
    // кнопки, которые действительно прямые дети .top.
    const top = this._lay?.querySelector('.top');
    if (top && el.parentElement === top && typeof this._glassTop.add === 'function') {
      try {
        this._glassTop.add(el, opts);
        el.classList.add('glass-active');
      } catch (e) {
        L('glass-add', 'add fail', [el.className], e, 'warn');
      }
    }
  },

  // ---------- СКРОЛЛ ----------
  _bindScroll() {
    if (this._scrollBound) return;
    this._pageScrollHandler = e => {
      const pg = e.target?.closest?.('.page');
      if (!pg) return;
      const idx = +pg.dataset.idx;
      if (idx !== TABS.findIndex(t => t.id === this.currentTab)) return;
      this._onPageScroll(idx);
    };
    this._lay?.addEventListener('scroll', this._pageScrollHandler, { passive: true, capture: true });
    this._scrollBound = true;
  },

  _onPageScroll(idx) {
    this._ctl.forEach(c => {
      if (c.pageIdx !== idx) return;
      if (c.mode === 'drag' || c.downT) return;
      if (c._oscAmp || c.v || c.vS) {
        c._oscAmp = 0; c._oscT = 0;
        c.v = 0; c.vS = 0;
        c.x = c.target;
        this._draw(c, true);
      }
    });
    requestAnimationFrame(() => {
      this._ctl.forEach(c => {
        if (c.pageIdx !== idx) return;
        try { c.rectL = c.el.getBoundingClientRect().left; } catch (e) {}
      });
    });
  },

  // ★ ГЛАВНОЕ ИСПРАВЛЕНИЕ: пересчёт всех шайб после layout ★
  _remeasureAll() {
    if (!this._on) return;
    this._ctl.forEach(c => {
      if (!c.el.isConnected) return;
      c.measured = false;
      c.measure();
      if (c.isCap) {
        c.x = c.target = c.pos[c.idx];
        c.kwCur = c.optKW[c.idx] || c.kw;
        c._kwW = c.kwCur;
        if (c.knob) c.knob.style.width = c.kwCur.toFixed(1) + 'px';
      } else {
        const v = c.lastV ?? c.cMin;
        c.x = c.target = c.min + (c.max - c.min) * ((v - c.cMin) / ((c.cMax - c.cMin) || 1));
      }
      c.mode = 'idle';
      c._css = '';
      c._oscAmp = 0; c._oscT = 0;
      c.v = 0; c.vS = 0; c._set = false;
      this._draw(c, true);
    });
    // шрифты могут загрузиться позже — пересчитать lb ещё раз
    requestAnimationFrame(() => {
      if (!this._on) return;
      this._ctl.forEach(c => { if (c.el.isConnected) c.measureLb(); });
    });
  },

  // ---------- вход / выход ----------
  start() {
    try { this._stopOtherMusic(); } catch (e) {}
    try { this._startImpl(); }
    catch (err) {
      L('start-fatal', 'КРИТИЧЕСКАЯ ошибка открытия настроек', ['SettingsMenu.start()'], err, 'error');
      if (window.WError?.runtime) WError.runtime('settings start failed', err);
      throw err;
    }
  },
  _startImpl() {
    const box = document.getElementById('game-container');
    if (!box) throw new Error('game-container not found');
    Settings.init(); window.SoundsEngine?.init();

    this._on = true; this._leaving = false; this._lock = 0; this._dlg = false; this._mretry = false;
    this._vib = !!navigator.vibrate;
    this._rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._ctl.clear(); this._pages = []; this._tip = null;
    this._px = 0; this._tcss = ''; this._shown = -1;
    this._scrollBound = false;
    this._lv = { brightness: Settings.current.brightness, minBrightness: Settings.current.minBrightness };
    this._snap = Object.assign({}, Settings.current);
    this.hasUnsavedChanges = false;

    this._glassLg = null; this._glassTop = null; this._glassReady = false;

    this.applyEngineVolumes(0);
    this._shell(box);
    this._lay = box.querySelector('.settings-layout');
    this._track = box.querySelector('#track');
    this._pagesEl = box.querySelector('#pages');
    this._saveBtn = box.querySelector('#btn-save');
    this._backBtn = box.querySelector('#btn-back');

    try { Fog.mount(this._lay); } catch (e) { L('fog', 'mount fail', ['Fog.mount()'], e, 'warn'); }

    this._initTab();
    this._startMusic();
    this._preloadDemo();
    Ticker.start((dt, now) => this._tick(dt, now));

    // ★★★ КРИТИЧНО: пересчёт после layout ★★★
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!this._on) return;
        this._remeasureAll();
        this._initTab();
      });
    });

    requestAnimationFrame(() => this._initGlass());
    requestAnimationFrame(() => this._bindScroll());

    // ResizeObserver на #pages — пересчёт при любом изменении размеров
    if ('ResizeObserver' in window && this._pagesEl) {
      this._ro2 = new ResizeObserver(() => {
        if (!this._on) return;
        this._remeasureAll();
      });
      this._ro2.observe(this._pagesEl);
    }

    if (!this._rm && this._lay?.animate)
      this._lay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });

    this._vis = () => { const e = window.SoundsEngine; if (!this._on || !e?.ctx) return;
      if (document.hidden) { try { e.ctx.suspend(); } catch (x) {} }
      else { try { e.ctx.resume(); } catch (x) {} this._retryMusic(); this._ensureLoop(); } };
    document.addEventListener('visibilitychange', this._vis);
    L('open', 'настройки: жидкое стекло + Force Touch + правильная инициализация', ['start()', '_remeasureAll ×2 rAF']);
  },

  async leave() {
    if (this._leaving) return;
    this._leaving = true; this._on = false; this._mt++;
    this._stopDemo(); this._tipClose(true); Ticker.stop();
    const clean = this._eq();
    if (!clean && this._snap) {
      Settings.current = Object.assign({}, this._snap);
      Settings.apply();
      try { this._audioMode(); } catch (x) {}
    }
    const F = this._rm ? 200 : 1500;
    this._stopMusic(F);
    let v = document.getElementById('settings-exit-veil');
    if (!v) { v = document.createElement('div'); v.id = 'settings-exit-veil';
      v.style.cssText = 'position:absolute;inset:0;z-index:95;background:#05040a;opacity:0;pointer-events:none;transition:opacity ' + F + 'ms cubic-bezier(.4,0,.2,1);';
      (this._lay || document.body).appendChild(v); }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    v.style.opacity = '1';
    await new Promise(r => setTimeout(r, F));
    this._cleanup();
    L('close', 'выход: затемнение ' + F + 'мс', ['leave()']);
  },

  _cleanup() {
    Ticker.stop(); Fog.unmount();
    if (this._glassTop) { try { this._glassTop.destroy?.(); } catch (e) {} this._glassTop = null; }
    this._glassLg = null; this._glassReady = false;
    if (this._ro2) { try { this._ro2.disconnect(); } catch (e) {} this._ro2 = null; }
    if (this._scrollBound && this._pageScrollHandler && this._lay) {
      try { this._lay.removeEventListener('scroll', this._pageScrollHandler, { capture: true }); } catch (e) {}
    }
    this._scrollBound = false; this._pageScrollHandler = null;
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._vis) { document.removeEventListener('visibilitychange', this._vis); this._vis = null; }
    if (this._dT) { clearTimeout(this._dT); this._dT = null; }
    if (this._mwatch) { clearInterval(this._mwatch); this._mwatch = null; }
    this._mus = null; this._saveBtn = null; this._backBtn = null; this._lay = null;
    this._track = null; this._pagesEl = null;
  },

  // ---------- музыка ----------
  _ensureBuf(e) { if (e.loadedBuffers[MUSIC_ID] || this._mload) return;
    this._mload = (async () => { try {
      const r = await fetch(new URL(MUSIC_PATH, document.baseURI).href, { cache: 'force-cache' });
      if (!r.ok) throw new Error(r.status);
      const b = await e.ctx.decodeAudioData(await r.arrayBuffer());
      if (!e.loadedBuffers[MUSIC_ID]) { e.loadedBuffers[MUSIC_ID] = b; e.normGain[MUSIC_ID] = 1; }
    } catch (x) { L('music-fetch', 'музыка не загружена', ['fetch()'], x, 'warn'); }
    finally { this._mload = null; } })(); },
  _forceLoop(s) { const e = window.SoundsEngine, b = e?.loadedBuffers?.[MUSIC_ID];
    if (!s || !b) return;
    try { s.loop = true; s.loopStart = 0; s.loopEnd = b.duration; } catch (x) {}
    try { s.addEventListener('ended', () => { if (!this._on || this._leaving) return;
      if (this._mus === s) { this._mus = null; this._again(0); } }); } catch (x) {} },
  _again(off) { const e = window.SoundsEngine; if (!e || !this._on || this._leaving) return;
    if (!e.loadedBuffers[MUSIC_ID]) { this._mretry = true; return; }
    try {
      const s = e.play(MUSIC_ID, { type: 'music', loop: true, loopEndOffset: 0, volume: 1,
        offset: off || 0, dolby: false });
      if (!s) { this._mretry = true; return; }
      this._mus = s; this._forceLoop(s); this._mretry = false;
    } catch (x) { this._mretry = true; } },
  _ensureLoop() { const e = window.SoundsEngine; if (!e || !this._on || this._leaving) return;
    if (!this._mus) { this._again(0); return; }
    if (this._mus.loop !== true) this._forceLoop(this._mus); },
  async _startMusic() {
    const e = window.SoundsEngine; if (!e) return;
    this._stopOtherMusic();
    if (this._mus) return;
    const tok = ++this._mt; this._ensureBuf(e);
    for (let i = 0; i < 600 && this._on; i++) { if (e.loadedBuffers[MUSIC_ID]) break; await new Promise(r => setTimeout(r, 80)); }
    if (tok !== this._mt || !this._on) return;
    if (!e.loadedBuffers[MUSIC_ID]) { this._mretry = true; return; }
    try { e.setDolbyIntensity(100); e.setMasterVolume('music', 0);
      this._again(0); this._fade('music', this._mT(), 700);
      if (this._mwatch) clearInterval(this._mwatch);
      this._mwatch = setInterval(() => this._ensureLoop(), 1200);
      L('music-start', 'музыка: следует audioMode', ['_forceLoop()']);
    } catch (x) { L('music-start', 'ошибка музыки', ['_startMusic()'], x, 'error'); } },
  _retryMusic() { if (this._mretry && this._on && !this._mus) { this._mretry = false; this._again(0); } },
  _stopDemo() { if (this._demo && window.SoundsEngine) { try { window.SoundsEngine.stop(this._demo); } catch (x) {} } this._demo = null; },
  async _loadDemo() { const e = window.SoundsEngine; if (!e || e.loadedBuffers[DEMO_ID]) return true;
    try { const r = await fetch(new URL(DEMO_PATH, document.baseURI).href);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await e.ctx.decodeAudioData(await r.arrayBuffer());
      if (b) { e.loadedBuffers[DEMO_ID] = b; return true; } } catch (x) {}
    return false; },
  async _preloadDemo() { if (await this._loadDemo()) { if (this._pend) { const m = this._pend; this._pend = null; this._demoMode(m); } } },
  _demoMode(mode) { const e = window.SoundsEngine; if (!e) return;
    if (!e.loadedBuffers[DEMO_ID]) { this._pend = mode;
      this._loadDemo().then(ok => { const m = this._pend; this._pend = null; if (ok && m) this._demoMode(m); }); return; }
    this._stopDemo();
    const o = { type: 'effects', modeOverride: mode, volume: 1 };
    if (mode === 'stereo') o.channelGains = [.4, .6];
    if (mode === 'dolby') o.panSweep = true;
    const s = e.play(DEMO_ID, o);
    if (s) { this._demo = s; s.addEventListener('ended', () => { if (this._demo === s) this._demo = null; }); } },

  _lin(p) { if (Settings.volumeToLinear) return Settings.volumeToLinear(p);
    const v = clamp(p ?? 100, 0, 150); return v <= 100 ? v / 100 : Math.pow(10, .12 * (v - 100) / 20); },
  _mT() { return BASE * this._lin(Settings.current.masterVolume); },
  _eT() { return BASE * this._lin(Settings.current.effectsVolume); },
  applyEngineVolumes(ms = 120) { this._fade('music', this._mT(), ms); this._fade('effects', this._eT(), ms); },
  _fade(bus, to, ms) { const e = window.SoundsEngine; if (!e?.ctx) return;
    const n = bus === 'music' ? e.masterMusic : e.masterEffects;
    if (!n?.gain) { e.setMasterVolume(bus, to); return; }
    const t = e.ctx.currentTime;
    try { n.gain.cancelScheduledValues(t); n.gain.setValueAtTime(Math.max(1e-4, n.gain.value), t);
      n.gain.linearRampToValueAtTime(Math.max(1e-4, to), t + Math.max(.001, ms / 1000)); e.volumes[bus] = to; }
    catch (x) { e.setMasterVolume(bus, to); } },
  _stopMusic(f = 180) { const e = window.SoundsEngine; this._mt++;
    if (this._mwatch) { clearInterval(this._mwatch); this._mwatch = null; }
    const s = this._mus; this._mus = null;
    if (!e || !s) return Promise.resolve();
    this._fade('music', 0, f);
    return new Promise(r => setTimeout(() => { try { s.loop = false; e.stop(s); } catch (x) {}
      try { e.setMasterVolume('music', this._mT()); } catch (x) {} r(); }, f + 20)); },

  _audioMode() { const e = window.SoundsEngine; if (!e) return;
    const m = Settings.current.audioMode;
    try { e.setAudioMode(m); } catch (x) {} },

  _bright() { const v = this._lv; const eff = v.minBrightness + (v.brightness / 150) * (150 - v.minBrightness);
    document.body.style.filter = 'brightness(' + (eff / 100).toFixed(4) + ')'; },

  _pressFX(host) {
    host.addEventListener('pointerdown', e => {
      this._retryMusic();
      const el = e.target.closest('.g-btn'); if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = (e.clientX - r.left) / r.width;
      const cy = (e.clientY - r.top) / r.height;
      const force = this._force(e, null);
      el.style.setProperty('--gx', (cx * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (cy * 100).toFixed(1) + '%');
      el.style.setProperty('--px', ((cx - 0.5) * 2).toFixed(3));
      el.style.setProperty('--py', ((cy - 0.5) * 2).toFixed(3));
      el.style.setProperty('--force', force.toFixed(3));
      el.classList.add('pressed');
      el.classList.remove('rip'); void el.offsetWidth; el.classList.add('rip');
      this._buzz(6 + Math.round(force * 8), el);
    }, true);
    host.addEventListener('pointermove', e => {
      const el = e.target?.closest?.('.g-btn.pressed'); if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = (e.clientX - r.left) / r.width;
      const cy = (e.clientY - r.top) / r.height;
      const force = this._force(e, null);
      el.style.setProperty('--px', ((cx - 0.5) * 2).toFixed(3));
      el.style.setProperty('--py', ((cy - 0.5) * 2).toFixed(3));
      el.style.setProperty('--force', force.toFixed(3));
    }, { passive: true });
    const up = e => { const el = e.target?.closest?.('.g-btn'); if (el) el.classList.remove('pressed'); };
    host.addEventListener('pointerup', up, true);
    host.addEventListener('pointercancel', up, true);
    host.addEventListener('pointerleave', up, true);
  },

  _shell(box) {
    box.innerHTML = `
      <div class="settings-layout">
        <div class="veil" aria-hidden="true"></div>
        <header class="top">
          <button id="btn-back" class="g-btn ghost"><span class="g-face">Назад</span><span class="b-rip"></span></button>
          <div class="top-title">Настройки</div>
          <button id="btn-save" class="g-btn primary save"><span class="g-face">Сохранить</span><span class="b-rip"></span></button>
        </header>
        <div class="pages" id="pages"><div class="track" id="track"></div></div>
        <nav class="tabbar-wrap">
          <div class="tabbar" id="tabbar" role="tablist">
            ${TABS.map(t => `<button class="tab ${this.currentTab === t.id ? 'on' : ''}" role="tab"
              aria-selected="${this.currentTab === t.id}" tabindex="${this.currentTab === t.id ? 0 : -1}" data-cat="${esc(t.id)}">
              <span class="ico-w"><svg class="tab-ico base" viewBox="0 0 24 24" aria-hidden="true">${ICONS[t.icon]}</svg></span>
              <span class="tab-lbl hl-t">${esc(t.label)}</span></button>`).join('')}
            <div class="tabpill" id="tabpill" aria-hidden="true"><span class="rim"></span><span class="spec"></span></div>
          </div>
        </nav>
        <style>${this._css()}</style>
      </div>`;

    box.querySelectorAll('.ico-w').forEach(w => {
      const svg = w.querySelector('svg.tab-ico');
      if (!svg) return;
      const g = svg.cloneNode(true);
      g.setAttribute('class', 'tab-ico gnd-ico');
      g.setAttribute('aria-hidden', 'true');
      w.appendChild(g);
    });

    const track = box.querySelector('#track');
    TABS.forEach((t, i) => {
      const p = document.createElement('div');
      p.className = 'page'; p.dataset.idx = i;
      this._fill(p, t.id);
      track.appendChild(p); this._pages.push(p);
    });

    const backBtn = box.querySelector('#btn-back');
    const saveBtn = box.querySelector('#btn-save');
    this._backBtn = backBtn; this._saveBtn = saveBtn;
    this._pressFX(box);

    backBtn.onclick = async () => {
      if (this._dlg || this._leaving) return;
      this._tipClose(true);
      this._dirtyNow();
      if (!this.hasUnsavedChanges) { this._snd('back'); await this._exit(); return; }
      this._snd('click');
      const r = await this._menu({ title: 'Несохранённые изменения', text: 'Что сделать с изменениями?',
        anchor: backBtn, items: [
          { id: 'save', label: 'Выйти сохраняя', cls: 'primary', snd: 'back' },
          { id: 'discard', label: 'Выйти не сохраняя', cls: 'ghost', snd: 'back' },
          { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r === 'stay' || r == null) return;
      if (r === 'save') { Settings.save(); this._snap = Object.assign({}, Settings.current); this._dirtyNow(); }
      await this._exit();
    };

    saveBtn.onclick = async () => {
      if (this._dlg || this._leaving) return;
      this._tipClose(true);
      this._dirtyNow();
      if (!this.hasUnsavedChanges) { this._snd('save'); Settings.save();
        this._snap = Object.assign({}, Settings.current); this._dirtyNow(); return; }
      this._snd('click');
      const r = await this._menu({ title: 'Сохранить изменения?', text: 'Настройки будут применены.',
        anchor: saveBtn, items: [
          { id: 'save', label: 'Сохранить', cls: 'primary', snd: 'save' },
          { id: 'reset', label: 'Сбросить', cls: 'danger', snd: 'wipe' },
          { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r === 'save') { Settings.save(); this._snap = Object.assign({}, Settings.current); this._dirtyNow();
        L('save', 'настройки сохранены', ['Settings.save()']); }
      else if (r === 'reset') { Settings.reset(); this._snap = Object.assign({}, Settings.current);
        TABS.forEach((t, i) => this._rebuild(i)); this._dirtyNow();
        this.applyEngineVolumes(160); this._audioMode();
        this._lv.brightness = Settings.current.brightness; this._lv.minBrightness = Settings.current.minBrightness;
        this._bright(); requestAnimationFrame(() => this._remeasureAll()); }
    };

    const bar = box.querySelector('#tabbar');
    bar.addEventListener('pointerdown', e => this._tDown(e));
    bar.addEventListener('pointermove', e => this._tMove(e), { passive: true });
    bar.addEventListener('pointerup', e => this._tUp(e));
    bar.addEventListener('pointercancel', () => this._tCancel());
    this._tf(bar, this._tab);
    bar.querySelectorAll('.tab').forEach(b => { b.onclick = () => this._tap(b.dataset.cat); });
    bar.addEventListener('keydown', e => {
      const i = TABS.findIndex(t => t.id === this.currentTab); let to = null;
      if (e.key === 'ArrowRight') to = clamp(i + 1, 0, TABS.length - 1);
      if (e.key === 'ArrowLeft') to = clamp(i - 1, 0, TABS.length - 1);
      if (e.key === 'Home') to = 0; if (e.key === 'End') to = TABS.length - 1;
      if (to !== null) { e.preventDefault(); this._tap(TABS[to].id); } });

    box.addEventListener('click', e => {
      const ic = e.target.closest('.tip-icon');
      if (!ic) return;
      e.preventDefault(); e.stopPropagation();
      this._snd('click');
      this._tipOpen(ic);
    }, true);
  },

  async _exit() {
    const mp = import('./menu.js').catch(e => { L('back', 'menu.js не загружен', ["import('./menu.js')"], e, 'error');
      if (window.WError) WError.blockLoad('menu.js', e); return null; });
    await this.leave();
    const mod = await mp;
    if (mod?.Menu) await mod.Menu.start('title');
    const gc = document.getElementById('game-container');
    if (gc && !this._rm) { gc.style.transition = 'none'; gc.style.opacity = '0';
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      gc.style.transition = 'opacity .6s cubic-bezier(.4,0,.2,1)'; gc.style.opacity = '1';
      setTimeout(() => { gc.style.transition = ''; gc.style.opacity = ''; }, 700); }
  },

  _tf(el, c) { const rd = e => { const t = e.touches?.[0]; if (!t) return;
      const f = t.force || t.webkitForce || 0; if (f > 0) c.touchF = clamp(f, 0, 1); };
    el.addEventListener('touchstart', rd, { passive: true });
    el.addEventListener('touchmove', rd, { passive: true });
    el.addEventListener('touchend', () => { c.touchF = 0; }, { passive: true }); },

  // ---------- МОРФ-МЕНЮ ----------
  _menu({ title = '', text = '', items = [], anchor = null }) {
    if (this._dlg) return Promise.resolve(null);
    this._dlg = true; this._buzz(10);
    return new Promise(res => {
      const lay = this._lay || document.body;
      const ov = document.createElement('div'); ov.className = 'm-ov';
      const pn = document.createElement('div'); pn.className = 'm-pn';
      pn.innerHTML = `<div class="m-in">
        ${title ? `<div class="mn-title">${esc(title)}</div>` : ''}
        ${text ? `<div class="mn-text">${esc(text)}</div>` : ''}
        <div class="mn-items">${items.map((b, i) =>
          `<button class="g-btn ${esc(b.cls || 'ghost')} mn-b" data-i="${i}"><span class="g-face">${esc(b.label)}</span><span class="b-rip"></span></button>`).join('')}</div>
      </div>`;
      ov.appendChild(pn); lay.appendChild(ov);

      let anchorHidden = false;
      if (anchor) { anchor.style.visibility = 'hidden'; anchorHidden = true; }

      const fr = pn.getBoundingClientRect();
      const ar = anchor ? anchor.getBoundingClientRect()
        : { left: fr.left + fr.width / 2 - 48, top: fr.top + fr.height / 2 - 21, width: 96, height: 42 };
      const dx = (ar.left + ar.width / 2) - (fr.left + fr.width / 2);
      const dy = (ar.top + ar.height / 2) - (fr.top + fr.height / 2);
      const sx = clamp(ar.width / fr.width, .12, 1), sy = clamp(ar.height / fr.height, .12, 1);
      const T0 = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;

      const inner = pn.firstElementChild;
      const btns = [...pn.querySelectorAll('.mn-b')];
      pn.style.transform = T0; pn.style.opacity = '.85'; pn.style.borderRadius = '999px';
      inner.style.opacity = '0';
      const anims = [];
      requestAnimationFrame(() => {
        ov.classList.add('show');
        anims.push(pn.animate(
          [{ transform: T0, opacity: .85, borderRadius: '999px' },
           { transform: 'none', opacity: 1, borderRadius: '30px' }],
          { duration: this._rm ? 120 : 440, easing: 'cubic-bezier(.22,.9,.24,1)', fill: 'forwards' }));
        anims.push(inner.animate([{ opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1 }],
          { duration: this._rm ? 120 : 440, easing: 'ease-out', fill: 'forwards' }));
        btns.forEach((b, i) => anims.push(b.animate(
          [{ opacity: 0, transform: 'translateY(12px) scale(.94)' }, { opacity: 1, transform: 'none' }],
          { duration: this._rm ? 100 : 340, delay: (this._rm ? 40 : 170) + i * 55,
            easing: 'cubic-bezier(.22,.9,.24,1)', fill: 'backwards' })));
        setTimeout(() => pn.classList.add('ready'), this._rm ? 130 : 470);
      });

      let closing = false;
      const close = (id, snd) => {
        if (closing) return; closing = true;
        document.removeEventListener('keydown', onKey);
        if (snd) this._sndF(snd);
        ov.classList.remove('show'); ov.classList.add('out');
        pn.classList.remove('ready');
        const cur = getComputedStyle(pn).transform;
        anims.forEach(a => { try { a.cancel(); } catch (e) {} });
        pn.style.transition = 'none';
        pn.style.transform = (cur && cur !== 'none') ? cur : 'none';
        pn.style.borderRadius = '30px';
        void pn.offsetWidth;
        btns.forEach(b => { b.style.transition = 'opacity .1s'; b.style.opacity = '0'; });
        inner.style.transition = 'opacity .12s'; inner.style.opacity = '0';
        if (anchorHidden && anchor.isConnected) anchor.style.visibility = '';
        pn.style.transition = 'transform .34s cubic-bezier(.32,.72,0,1),opacity .34s ease,border-radius .34s';
        pn.style.transform = T0; pn.style.opacity = '0'; pn.style.borderRadius = '999px';
        this._dlg = false;
        setTimeout(() => { ov.remove(); res(id); }, this._rm ? 110 : 350);
      };
      const onKey = e => {
        if (!ov.isConnected) { document.removeEventListener('keydown', onKey); return; }
        if (e.key === 'Escape') { e.preventDefault(); const c = items.find(x => x.id === 'stay') || items[items.length - 1]; close(c.id, c.snd || 'back'); }
        if (e.key === 'Enter') { e.preventDefault(); if (pn.classList.contains('ready')) { const f = items[0]; close(f.id, f.snd || 'select'); } }
        if (e.key === 'Tab') { e.preventDefault();
          const a = [...pn.querySelectorAll('.mn-b')];
          a[(a.indexOf(document.activeElement) + 1) % a.length].focus(); } };
      document.addEventListener('keydown', onKey);
      btns.forEach(b => { b.onclick = () => { if (!pn.classList.contains('ready')) return;
        const it = items[+b.dataset.i]; close(it.id, it.snd || 'select'); }; });
      ov.onclick = e => { if (e.target === ov && pn.classList.contains('ready')) {
        const c = items.find(x => x.id === 'stay') || items[items.length - 1]; close(c.id, 'back'); } };
      setTimeout(() => { if (!closing) btns[0]?.focus(); }, this._rm ? 130 : 480);
    });
  },

  // ---------- ОКНО (?) ----------
  _tipOpen(icon) {
    const text = icon.closest('[data-tooltip]')?.dataset.tooltip;
    if (!text) return;
    if (this._tip && this._tip.icon === icon) { this._tipClose(); return; }
    this._tipClose(true);

    const lay = this._lay || document.body;
    const catch_ = document.createElement('div'); catch_.className = 'tip-catch';
    const pn = document.createElement('div'); pn.className = 'tip-pn';
    pn.innerHTML = `<div class="tip-in">${esc(text)}</div>`;
    lay.appendChild(catch_); lay.appendChild(pn);

    const ir = icon.getBoundingClientRect();
    const lr = lay.getBoundingClientRect();
    pn.style.width = Math.min(260, lr.width - 24) + 'px';
    pn.style.left = '0px'; pn.style.top = '0px';
    const pr0 = pn.getBoundingClientRect();
    const left = clamp(ir.right - lr.left + 8, 8, lr.width - pr0.width - 8);
    const top = clamp(ir.top - lr.top - 4, 8, lr.height - pr0.height - 8);
    pn.style.left = left + 'px'; pn.style.top = top + 'px';

    const dx = (ir.left - lr.left + ir.width / 2) - (left + pr0.width / 2);
    const dy = (ir.top - lr.top + ir.height / 2) - (top + pr0.height / 2);
    const sx = clamp(ir.width / pr0.width, .1, 1), sy = clamp(ir.height / pr0.height, .1, 1);
    const T0 = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;

    const st = { icon, pn, catch: catch_, ox: 0, oy: 0, vx: 0, vy: 0, tx: 0, ty: 0,
                 down: false, px: 0, py: 0, moved: false, T0, closing: false, anims: [], _z: false };
    this._tip = st;

    pn.style.transform = T0; pn.style.opacity = '.7'; pn.style.borderRadius = '50%';
    requestAnimationFrame(() => {
      st.anims.push(pn.animate(
        [{ transform: T0, opacity: .7, borderRadius: '50%' }, { transform: 'none', opacity: 1, borderRadius: '20px' }],
        { duration: this._rm ? 100 : 340, easing: 'cubic-bezier(.22,.9,.24,1)', fill: 'forwards' }));
      pn.querySelector('.tip-in').animate([{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }],
        { duration: this._rm ? 100 : 340, easing: 'ease-out', fill: 'forwards' });
    });

    catch_.addEventListener('pointerdown', () => this._tipClose());
    pn.addEventListener('pointerdown', e => {
      if (st.closing) return;
      st.down = true; st.moved = false;
      st.px = e.clientX; st.py = e.clientY;
      st.tx = st.ox; st.ty = st.oy;
      pn.classList.add('grab');
      try { pn.setPointerCapture(e.pointerId); } catch (x) {}
      this._buzz(5);
    });
    pn.addEventListener('pointermove', e => {
      if (!st.down) return;
      const ddx = e.clientX - st.px, ddy = e.clientY - st.py;
      if (!st.moved && Math.hypot(ddx, ddy) > 5) st.moved = true;
      if (!st.moved) return;
      st.tx = st.ox + ddx * TIP_MEMB;
      st.ty = st.oy + ddy * TIP_MEMB;
    }, { passive: true });
    const up = () => { if (!st.down) return; st.down = false; pn.classList.remove('grab');
      if (st.moved) this._tipClose(); };
    pn.addEventListener('pointerup', up);
    pn.addEventListener('pointercancel', up);
    L('tip-open', 'окно справки: ' + text.slice(0, 30), ['_tipOpen(icon)']);
  },

  _tipClose(instant) {
    const st = this._tip; if (!st || st.closing) return;
    st.closing = true; this._tip = null;
    const pn = st.pn;
    const cur = getComputedStyle(pn).transform;
    st.anims.forEach(a => { try { a.cancel(); } catch (e) {} });
    pn.style.transition = 'none';
    pn.style.transform = (cur && cur !== 'none') ? cur : 'none';
    void pn.offsetWidth;
    pn.querySelector('.tip-in').style.transition = 'opacity .1s';
    pn.querySelector('.tip-in').style.opacity = '0';
    pn.style.transition = 'transform .3s cubic-bezier(.4,0,.7,1),opacity .3s ease,border-radius .3s';
    pn.style.transform = st.T0; pn.style.opacity = '0'; pn.style.borderRadius = '50%';
    st.catch.remove();
    setTimeout(() => pn.remove(), instant ? 70 : 310);
  },

  _tipTick(dt) {
    const st = this._tip; if (!st || st.closing) return;
    const [nx, nv] = spr(st.ox, st.vx, st.down ? st.tx : 0, TIP_SPR.k, TIP_SPR.c, dt);
    const [ny, nvy] = spr(st.oy, st.vy, st.down ? st.ty : 0, TIP_SPR.k, TIP_SPR.c, dt);
    st.ox = nx; st.vx = nv; st.oy = ny; st.vy = nvy;
    if (!st.down && Math.abs(st.ox) < .3 && Math.abs(st.oy) < .3 && Math.abs(st.vx) < 2 && Math.abs(st.vy) < 2) {
      st.ox = st.oy = st.vx = st.vy = 0;
      if (st._z) { st.pn.style.transform = ''; st._z = false; }
      return;
    }
    const sp = Math.hypot(st.vx, st.vy);
    const stretch = Math.min(sp / 2200, .22);
    const grab = st.down ? .05 : 0;
    const sk = clamp(-st.vx / 900, -7, 7);
    st.pn.style.transform =
      `translate(${st.ox.toFixed(2)}px,${st.oy.toFixed(2)}px) skewX(${sk.toFixed(2)}deg) ` +
      `scale(${(1 + stretch).toFixed(4)},${(1 - stretch * .5 + grab).toFixed(4)})`;
    st._z = true;
  },

  // ---------- ЛОГИ ----------
  async _clearLogs(filter) {
    try {
      if (window.WLogs?.clearAsync) {
        const n = await WLogs.clearAsync(filter === 'all' ? {} :
          filter === 'errors' ? { errorsOnly: true } : { olderThanDays: filter === 'd7' ? 7 : 30 });
        if (typeof n === 'number') return n;
      }
    } catch (e) {}
    return this._idbClearLogs(filter);
  },
  _idbClearLogs(filter) {
    return new Promise(res => {
      try {
        const cutoff = filter === 'd7' ? Date.now() - 7 * 864e5
          : filter === 'd30' ? Date.now() - 30 * 864e5 : 0;
        const rq = indexedDB.open('woland_logs');
        rq.onerror = () => res(0); rq.onblocked = () => res(0);
        rq.onsuccess = () => {
          const db = rq.result;
          const names = [...db.objectStoreNames];
          if (!names.length) { db.close(); return res(0); }
          let removed = 0, pending = names.length;
          const fin = () => { db.close(); res(removed); };
          for (const name of names) {
            let tx;
            try { tx = db.transaction(name, 'readwrite'); } catch (e) { if (--pending === 0) fin(); continue; }
            const st = tx.objectStore(name);
            const cur = st.openCursor();
            cur.onsuccess = () => {
              const c = cur.result; if (!c) return;
              const v = c.value || {};
              const ts = Number(v.ts ?? v.time ?? v.date ?? v.t ?? 0) || 0;
              const lvl = String(v.level ?? v.type ?? v.lvl ?? '');
              let del = false;
              if (filter === 'all') del = true;
              else if (filter === 'errors') del = /err/i.test(lvl);
              else del = ts > 0 && ts < cutoff;
              if (del) { removed++; try { c.delete(); } catch (e) {} }
              c.continue();
            };
            cur.onerror = () => { if (--pending === 0) fin(); };
            tx.oncomplete = () => { if (--pending === 0) fin(); };
            tx.onerror = () => { if (--pending === 0) fin(); };
            tx.onabort = () => { if (--pending === 0) fin(); };
          }
        };
      } catch (e) { res(0); }
    });
  },

  _tap(cat) { const i = TABS.findIndex(t => t.id === cat); if (i < 0) return;
    const tb = this._tab;
    go(tb, tb.centers[i]);
    this._commit(i); this._buzz(this._vib ? 8 : 6); },
  _commit(i) { const cat = TABS[i].id; if (cat === this.currentTab) return;
    this.currentTab = cat; this.activeCategory = cat;
    this._lay?.querySelectorAll('.tab').forEach(b => { const on = b.dataset.cat === cat;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); },
  _rebuild(i) { const p = this._pages[i]; if (!p) return;
    p.querySelectorAll('.g-btn').forEach(el => el.classList.remove('glass-active'));
    p.innerHTML = ''; this._fill(p, TABS[i].id);
    this._ctl.forEach((c, el) => { if (!el.isConnected) this._ctl.delete(el); });
    requestAnimationFrame(() => requestAnimationFrame(() => this._remeasureAll())); },
  _fill(p, cat) { p.setAttribute('role', 'tabpanel');
    if (cat === 'audio') this._pAudio(p);
    else if (cat === 'brightness') this._pBright(p);
    else if (cat === 'graphics') this._pGraph(p);
    else this._pSys(p); },

  _head(label, valId, val, tip) {
    return `<div class="row-head"><span class="row-title">${esc(label)}</span>
      <span class="row-right">${valId ? `<b id="val-${esc(valId)}">${esc(val)}</b>` : ''}${tip ? '<span class="tip-icon">?</span>' : ''}</span></div>`;
  },
  _lineHTML(id, label, min, max, val, tip) {
    return `<section class="card" ${tip ? `data-tooltip="${esc(TIPS[tip])}"` : ''}>
      ${this._head(label, id, val, tip)}
      <div class="line" id="set-${esc(id)}" data-key="${esc(id)}" data-kind="line"
           data-min="${min}" data-max="${max}" data-val="${esc(val)}" tabindex="0">
        <span class="rail"></span><span class="fill"></span>
        <span class="knob kl"><span class="rim"></span><span class="spec"></span><span class="ripple"></span></span>
      </div></section>`;
  },
  _capHTML(id, label, opts, cur, tip) {
    const idx = Math.max(0, opts.findIndex(o => o[0] === String(cur))), n = opts.length;
    return `<section class="card" ${tip ? `data-tooltip="${esc(TIPS[tip])}"` : ''}>
      ${this._head(label, null, null, tip)}
      <div class="cap" id="set-${esc(id)}" data-key="${esc(id)}" data-kind="cap" data-idx="${idx}" tabindex="0">
        ${opts.map(([v, t], i) => `<button type="button" class="opt hl-t ${i === idx ? 'on' : ''}" data-i="${i}" data-val="${esc(v)}"
          style="--t:${(i + .5) / n}" role="radio" aria-checked="${i === idx}">${esc(t)}</button>`).join('')}
        <span class="knob kc"><span class="rim"></span><span class="spec"></span><span class="ripple"></span></span>
      </div></section>`;
  },
  _recBtn() { return `<div class="rec-wrap"><button id="btn-rec" class="g-btn ghost recbtn"><span class="g-face">Рекомендуемые настройки</span><span class="b-rip"></span></button></div>`; },

  _bind(page, id, key, o = {}) {
    const el = page.querySelector('#set-' + id); if (!el) return;
    const kind = el.dataset.kind;
    const isCap = kind === 'cap';
    const opts = [...el.querySelectorAll('.opt')], n = opts.length;
    const lab = page.querySelector('#val-' + id);
    const pg = el.closest('.page');
    const cy = isCap ? CAP_CY : LINE_CY;
    const c = { el, kind, isCap, n, key, lab, opts, cy, pageIdx: pg ? +pg.dataset.idx : -1,
      knob: el.querySelector('.knob'), fill: el.querySelector('.fill'), lb: [],
      cMin: +el.dataset.min || 0, cMax: +el.dataset.max || 150,
      idx: +el.dataset.idx || 0,
      x: 0, v: 0, target: 0, vS: 0, mode: 'idle', goV: 0, _idleT: 0,
      f: 0, fS: 0, hold: 0, over: 0, comp: 0, side: 0,
      drag: false, grab: false, moved: false, downT: 0, downX: 0, lastOpt: -1,
      kw: KN_W, segW: 0,
      kwCur: 0, _kwW: 0, optKW: null,
      _oscAmp: 0, _oscT: 0,
      touchF: 0, touched: false,
      startV: null, changed: false, lastV: null, _set: false,
      min: 0, max: 0, pos: [], rectL: 0, measured: false,
      _css: '', _fw: -1, _f: -1, _c: -1, _w: -1, _t: -99,
      onLive: o.onLive, onRelease: o.onRelease };
    this._ctl.set(el, c);

    c.valAt = x => Math.round(c.cMin + (clamp(x, c.min, c.max) - c.min) / ((c.max - c.min) || 1) * (c.cMax - c.cMin));
    c.measureLb = () => { const r = el.getBoundingClientRect();
      c.lb = opts.map(t => { const b = t.getBoundingClientRect();
        return { el: t, left: b.left - r.left, w: b.width }; }); };
    c.measure = () => { const r = el.getBoundingClientRect();
      c.rectL = r.left;
      if (isCap) {
        c.segW = (r.width - CAP_PAD * 2) / n;
        c.pos = opts.map((_, i) => CAP_PAD + c.segW * (i + .5));
        c.min = c.pos[0]; c.max = c.pos[n - 1];
        opts.forEach(t => { t.style.maxWidth = 'none'; });
        c.optKW = opts.map(t => {
          const range = document.createRange();
          range.selectNodeContents(t);
          const tr = range.getBoundingClientRect();
          return Math.max(56, Math.min(c.segW - 6, Math.ceil(tr.width) + KN_PAD));
        });
        opts.forEach(t => { t.style.maxWidth = Math.floor(c.segW - 10) + 'px'; });
        c.kw = c.optKW[c.idx] || Math.max(40, c.segW - 6);
        c.kwCur = c.kw;
        c._kwW = c.kw;
        if (c.knob) c.knob.style.width = c.kw + 'px';
      } else {
        c.min = LINE_PAD; c.max = Math.max(c.min + 10, r.width - LINE_PAD);
        c.kw = KN_W;
        if (c.knob) c.knob.style.width = KN_W + 'px';
      }
      if (!c.measured) {
        if (isCap) c.x = c.target = c.pos[c.idx];
        else { const v0 = +el.dataset.val || c.cMin; c.lastV = v0;
          c.x = c.target = c.min + (c.max - c.min) * ((v0 - c.cMin) / ((c.cMax - c.cMin) || 1));
          if (lab) lab.textContent = v0; }
        c.measured = true;
        requestAnimationFrame(() => c.measureLb());
      }
      c._set = false; };
    c.measure(); this._tf(el, c);

    el.addEventListener('pointerdown', e => {
      if (!this._on) return; this._retryMusic();
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      c.measure();
      const x = e.clientX - c.rectL;
      c.touched = true; c._set = false; c._idleT = 0; c.downT = performance.now(); c.downX = x; c.moved = false; c.changed = false;
      c._oscAmp = 0; c._oscT = 0;
      c.f = this._force(e, c); c.startV = isCap ? c.idx : c.lastV;
      c.grab = Math.abs(x - c.x) < c.kw / 2 + 10;
      c.mode = 'drag';
      if (c.knob) { c.knob.style.setProperty('--rx', clamp(x - c.x + c.kw / 2, 0, c.kw) + 'px');
        c.knob.classList.remove('rip'); void c.knob.offsetWidth; c.knob.classList.add('rip'); }
      this._buzz(this._vib ? Math.round(4 + c.f * 10) : 5, c.knob);
      if (!c.grab) {
        if (isCap) { const i = clamp(Math.round((x - CAP_PAD) / c.segW - .5), 0, n - 1);
          go(c, c.pos[i]); this._setOpt(c, i); }
        else { go(c, clamp(x, c.min, c.max)); c.over = 0; c.changed = true; this._live(c); }
      } else c.target = c.x;
    });
    el.addEventListener('pointermove', e => {
      if (!c.downT) return;
      const x = e.clientX - c.rectL;
      c.f = this._force(e, c);
      if (!c.moved && Math.abs(x - c.downX) > 4) c.moved = true;
      if (!c.moved || !c.grab) return;
      c.drag = true; c._set = false; c._idleT = 0;
      if (x < c.min) { c.over = c.min - x; c.side = -1; c.target = c.min - fwp(fp(c.over)); }
      else if (x > c.max) { c.over = x - c.max; c.side = 1; c.target = c.max + fwp(fp(c.over)); }
      else { c.over = 0; c.side = 0; c.target = x; }
      if (!isCap) this._live(c);
      else { const i = clamp(Math.round((clamp(x, c.min, c.max) - CAP_PAD) / c.segW - .5), 0, n - 1);
        if (c.lastOpt === -1) c.lastOpt = i;
        if (i !== c.lastOpt) { c.lastOpt = i; this._buzz(4); } }
    }, { passive: true });
    const up = e => { if (!c.downT) return;
      const wasDrag = c.moved && c.grab;
      c.downT = 0; c.drag = false; c.lastOpt = -1; c.f = 0; c.over = 0; c.side = 0; c._set = false;
      try { el.releasePointerCapture(e.pointerId); } catch (x) {}
      if (wasDrag) {
        if (isCap) { const i = clamp(Math.round((clamp(c.x, c.min, c.max) - CAP_PAD) / c.segW - .5), 0, n - 1);
          go(c, c.pos[i]); this._setOpt(c, i); }
        else go(c, clamp(c.x, c.min, c.max));
      }
      this._release(c); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    opts.forEach((b, i) => { b.onclick = e => { e.stopPropagation();
      c.touched = true; c._set = false;
      go(c, c.pos[i]);
      if (c.knob) { c.knob.classList.remove('rip'); void c.knob.offsetWidth; c.knob.classList.add('rip'); }
      this._setOpt(c, i); this._release(c); }; });
    el.addEventListener('keydown', e => { const st = e.shiftKey ? 10 : 1; let ok = true; c.touched = true; c._set = false;
      if (!isCap) { const px = (c.max - c.min) / ((c.cMax - c.cMin) || 1) * st;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') go(c, clamp(c.target + px, c.min, c.max));
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') go(c, clamp(c.target - px, c.min, c.max));
        else ok = false;
        if (ok) { c.changed = true; this._live(c); this._release(c); } }
      else { let i = c.idx;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') i = clamp(i + 1, 0, n - 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') i = clamp(i - 1, 0, n - 1);
        else ok = false;
        if (ok) { go(c, c.pos[i]); this._setOpt(c, i); this._release(c); } }
      if (ok) e.preventDefault(); });
    this._draw(c, true);
  },
  _live(c) { const v = c.valAt(c.target); if (v === c.lastV) return;
    c.lastV = v; if (c.lab) c.lab.textContent = v;
    if (c.touched) { if (v !== c.startV) c.changed = true; c.onLive?.(v); this._dirty(); } },
  _setOpt(c, i) { if (!c.opts[i]) return;
    for (let j = 0; j < c.n; j++) { const on = j === i;
      c.opts[j].classList.toggle('on', on); c.opts[j].setAttribute('aria-checked', on); }
    if (c.idx !== i) { c.idx = i; c.changed = true; } },
  _release(c) {
    if (c.key === 'audioMode') { const val = c.opts[c.idx]?.dataset.val; if (!val) return;
      this._demoMode(val); this._buzz(this._vib ? [10, 26, 12] : 10, c.knob);
      if (Settings.current[c.key] !== val) { Settings.set(c.key, val); this._audioMode(); this._dirtyNow(); }
      c.changed = false; return; }
    if (!c.changed) { this._dirty(); return; }
    if (c.isCap) { const val = c.opts[c.idx]?.dataset.val;
      if (val && Settings.current[c.key] !== val) { Settings.set(c.key, val); c.onRelease?.(val); } }
    else { const v = c.valAt(c.target); c.lastV = v;
      if (Settings.current[c.key] !== v) Settings.set(c.key, v); }
    this._dirtyNow();
    this._snd('select');
    this._buzz(this._vib ? [7, 20, 9] : 7, c.knob);
    L('value-change', c.key + ' = ' + Settings.current[c.key], ['Settings.set на release']);
    c.changed = false;
  },

  _tick(dt, now) {
    if (!this._on) { Ticker.stop(); return; }
    this._tipTick(dt);
    const act = TABS.findIndex(t => t.id === this.currentTab);

    this._ctl.forEach(c => {
      if (!c.el.isConnected || c.pageIdx !== act) return;
      if (!c.measured) c.measure();
      if (c._set) return;

      if (c.mode === 'drag') {
        const [nx, nv] = spr(c.x, c.v, c.target, DRAG_K, DRAG_C, dt);
        c.x = nx; c.v = nv;
      } else if (c.mode === 'go') cruise(c, dt);
      else c.v = 0;

      c.vS = sm(c.vS, c.v, dt, VSM);
      const p = fp(c.over);
      c.comp = sm(c.comp, fc(p), dt, C_SM);
      c.fS = sm(c.fS, c.f, dt, F_SM);
      const holdTarget = c.downT ? (0.4 + c.f * 0.6) : 0;
      c.hold = sm(c.hold, holdTarget, dt, 13);
      c.x = clamp(c.x, c.min - W_PUSH, c.max + W_PUSH);

      this._draw(c);

      if (c.mode === 'idle' && !c.downT) {
        if (c._oscAmp > 0.05) {
          c._oscT += dt;
          const decay = Math.exp(-c._oscT / OSC_TAU);
          if (decay < 0.03) { c._oscAmp = 0; c._oscT = 0; c.x = c.target; }
          else c.x = c.target + Math.sin(c._oscT * OSC_FREQ) * c._oscAmp * decay;
          c._idleT = 0;
        } else {
          c._idleT = (c._idleT || 0) + dt;
          if ((Math.abs(c.v) < .02 && c.comp < .002 && c.fS < .002) || c._idleT > IDLE_FREEZE) {
            c.x = c.target; c.v = 0; c.vS = 0;
            c.comp = 0; c.fS = 0; c.hold = 0;
            this._draw(c, true); c._set = true; }
        }
      } else c._idleT = 0;
    });

    const tb = this._tab;
    if (tb.centers.length && !tb._set) {
      if (tb.mode === 'drag') {
        const [nx, nv] = spr(tb.x, tb.v, tb.target, DRAG_K, DRAG_C, dt);
        tb.x = nx; tb.v = nv;
      } else if (tb.mode === 'go') cruise(tb, dt);
      else tb.v = 0;
      tb.vS = sm(tb.vS, tb.v, dt, VSM);
      tb.fS = sm(tb.fS, tb.f, dt, F_SM);
      const holdTarget = tb.downT ? (0.4 + tb.f * 0.6) : 0;
      tb.hold = sm(tb.hold, holdTarget, dt, 13);
      tb.x = clamp(tb.x, tb.centers[0] - W_PUSH, tb.centers[TABS.length - 1] + W_PUSH);
      this._drawTab();
      if (tb.mode === 'idle' && !tb.downT) {
        if (tb._oscAmp > 0.05) {
          tb._oscT += dt;
          const decay = Math.exp(-tb._oscT / OSC_TAU);
          if (decay < 0.03) { tb._oscAmp = 0; tb._oscT = 0; tb.x = tb.target; }
          else tb.x = tb.target + Math.sin(tb._oscT * OSC_FREQ) * tb._oscAmp * decay;
          tb._idleT = 0;
        } else {
          tb._idleT = (tb._idleT || 0) + dt;
          if ((Math.abs(tb.v) < .02 && tb.fS < .002 && tb.hold < .002) || tb._idleT > IDLE_FREEZE) {
            tb.x = tb.target; tb.v = 0; tb.vS = 0; tb.fS = 0; tb.hold = 0;
            this._drawTab(true); tb._set = true; }
        }
      } else tb._idleT = 0;
    }
  },

  _draw(c, force) {
    const k = c.knob; if (!k) return;
    const sp = Math.abs(c.vS);

    let kwNow = c.kw;
    if (c.isCap && c.optKW && c.n > 0) {
      const f = clamp((c.x - c.min) / ((c.max - c.min) || 1), 0, 1) * (c.n - 1);
      const i0 = Math.floor(f), i1 = Math.min(c.n - 1, Math.ceil(f)), t = f - i0;
      const kwT = c.optKW[i0] * (1 - t) + c.optKW[i1] * t;
      c.kwCur = c.kwCur == null ? kwT : c.kwCur + (kwT - c.kwCur) * 0.25;
      kwNow = c.kwCur;
      if (Math.abs(kwNow - (c._kwW || 0)) > 0.6) {
        k.style.width = kwNow.toFixed(1) + 'px';
        c._kwW = kwNow;
      }
    }

    const st = this._rm ? 0 : Math.min(Math.pow(sp / ST_DIV, 1.2), ST_MAX);
    const press = 1 + PRESS_GROW * c.hold;
    const forceY = 1 - c.fS * FORCE_PRESS_MAX;
    const forceX = 1 + c.fS * 0.06;
    const d = c.fS * DEP;
    let sx = (1 + st) * press * forceX * (1 - c.comp * .75) * (1 - d * .2);
    let sy = (1 / Math.pow(Math.max(.5, 1 + st), VOL_P)) * press * forceY * (1 + c.comp * .55) * (1 - d * .7);
    const sk = this._rm ? 0 : clamp(-c.vS / 1000, -SKEW, SKEW);

    const nowS = performance.now() / 1000;
    const vibAmp = this._rm ? 0 : Math.min(sp * VIB_ROT_K, VIB_ROT_MAX);
    const vibX = vibAmp > 0.05 ? Math.sin(nowS * 55) * vibAmp : 0;
    const vibY = vibAmp > 0.05 ? Math.cos(nowS * 63) * vibAmp : 0;
    const jAmp = this._rm ? 0 : Math.min(sp * VIB_JIT_X_K, VIB_JIT_X_MAX);
    const jX = jAmp > 0.05 ? Math.sin(nowS * 71) * jAmp : 0;

    const css = `translate3d(${(c.x + jX).toFixed(2)}px,${c.cy.toFixed(2)}px,0) ` +
      `translate(-50%,-50%) ` +
      `rotateX(${vibX.toFixed(2)}deg) rotateY(${vibY.toFixed(2)}deg) ` +
      `skewX(${sk.toFixed(2)}deg) ` +
      `scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (force || css !== c._css) { k.style.transform = css; c._css = css; }

    if (force || Math.abs(c._f - c.fS) > .02) {
      k.style.setProperty('--depth', c.fS.toFixed(3));
      k.style.setProperty('--lift', ((1 - c.fS) * LIFT).toFixed(2) + 'px');
      k.style.setProperty('--force', c.fS.toFixed(3));
      c._f = c.fS;
    }
    if (force || Math.abs(c._c - c.comp) > .015) {
      k.style.setProperty('--comp', c.comp.toFixed(3));
      k.style.setProperty('--compdir', c.side || 1);
      c._c = c.comp;
    }
    const tilt = this._rm ? 0 : clamp(-c.vS * .05, -5, 5);
    if (force || Math.abs(c._t - tilt) > .1) {
      k.style.setProperty('--tilt', tilt.toFixed(2) + 'px');
      c._t = tilt;
    }

    if (!c.isCap && c.fill) {
      const w = Math.max(0, clamp(c.x, c.min, c.max) - c.min);
      if (force || Math.abs(w - c._fw) > .6) { c.fill.style.width = w.toFixed(1) + 'px'; c._fw = w; }
    }

    if (c.isCap) this._hlAll(c, c.x, (kwNow * sx) / 2);

    if (!c.isCap && c.mode === 'drag') {
      const v = c.valAt(c.x);
      if (v !== c.lastV) {
        c.lastV = v;
        if (c.lab) c.lab.textContent = v;
        if (c.touched) {
          if (v !== c.startV) c.changed = true;
          c.onLive?.(v);
        }
      }
    }
  },

  _initTab() { const bar = document.getElementById('tabbar'); if (!bar) return;
    this._measureTab();
    const i = TABS.findIndex(t => t.id === this.currentTab);
    this._tab.x = this._tab.target = this._tab.centers[i] || 0;
    this._tab.mode = 'idle';
    this._px = i;
    this._drawTab(true);
    const onR = () => { this._tab.rect = null;
      this._measureTab();
      const j = TABS.findIndex(t => t.id === this.currentTab);
      this._tab.x = this._tab.target = this._tab.centers[j] || 0;
      this._tab.v = 0; this._tab._css = ''; this._tab._set = false; this._tab.mode = 'idle';
      this._tab._oscAmp = 0; this._tab._oscT = 0;
      this._px = j;
      this._drawTab(true);
      this._ctl.forEach(c => { if (!c.el.isConnected) return;
        c.measured = false; c.measure();
        if (c.isCap) { c.x = c.target = c.pos[c.idx]; c.kwCur = c.optKW[c.idx] || c.kw; }
        else c.x = c.target = c.min + (c.max - c.min) * (((c.lastV ?? c.cMin) - c.cMin) / ((c.cMax - c.cMin) || 1));
        c.mode = 'idle'; c._css = ''; c._fw = -1; c._oscAmp = 0; c._oscT = 0; this._draw(c, true); }); };
    if ('ResizeObserver' in window) { this._ro = new ResizeObserver(onR); this._ro.observe(bar); }
    else window.addEventListener('resize', onR); },
  _measureTab() { const bar = document.getElementById('tabbar'), pill = document.getElementById('tabpill');
    if (!bar || !pill) return;
    const r = bar.getBoundingClientRect(), tb = this._tab;
    tb.rect = r; tb.segW = (r.width - tb.pad * 2) / TABS.length;
    tb.centers = TABS.map((_, i) => tb.pad + tb.segW * (i + .5));
    const w = tb.segW - 8, h = r.height - 12;
    pill.style.width = w + 'px'; pill.style.height = h + 'px'; tb.halfW = w / 2;
    tb.tabs = [...bar.querySelectorAll('.tab')];
    tb.lb = [...bar.querySelectorAll('.tab-lbl')].map(el => { const b = el.getBoundingClientRect();
      return { el, left: b.left - r.left, w: b.width }; });
    tb.ib = [...bar.querySelectorAll('.ico-w')].map(el => { const b = el.getBoundingClientRect();
      return { el, left: b.left - r.left, w: b.width }; }); },
  _tDown(e) { if (!this._on) return; this._retryMusic();
    const bar = document.getElementById('tabbar');
    try { bar.setPointerCapture(e.pointerId); } catch (x) {}
    this._tab.rect = null; this._measureTab();
    const x = e.clientX - this._tab.rect.left, tb = this._tab;
    tb.drag = false; tb.moved = false; tb.downX = x; tb.downT = performance.now(); tb._set = false; tb._idleT = 0;
    tb._oscAmp = 0; tb._oscT = 0;
    tb.downIdx = clamp(Math.floor((x - tb.pad) / tb.segW), 0, TABS.length - 1);
    tb.f = this._force(e, tb);
    tb.mode = 'drag'; tb.target = tb.x;
    this._buzz(this._vib ? Math.round(4 + tb.f * 9) : 5); },
  _tMove(e) { const tb = this._tab; if (!tb.downT || !tb.rect) return;
    const x = e.clientX - tb.rect.left;
    tb.f = this._force(e, tb);
    if (!tb.moved && Math.abs(x - tb.downX) > 6) tb.moved = true;
    if (!tb.moved) return;
    tb.drag = true; tb._set = false; tb._idleT = 0;
    const a = tb.centers[0], b = tb.centers[TABS.length - 1];
    if (x < a) { tb.over = a - x; tb.target = a - fwp(fp(tb.over)); }
    else if (x > b) { tb.over = x - b; tb.target = b + fwp(fp(tb.over)); }
    else { tb.over = 0; tb.target = x; }
    const i = clamp(Math.round((clamp(x, a, b) - tb.pad) / tb.segW - .5), 0, TABS.length - 1);
    if (TABS[i].id !== this.currentTab) this._commit(i); },
  _tUp(e) { const tb = this._tab; if (!tb.downT) return;
    const wasDrag = tb.moved, di = tb.downIdx;
    tb.downT = 0; tb.drag = false; tb.f = 0; tb._lastX = null; tb.over = 0; tb._set = false;
    try { document.getElementById('tabbar').releasePointerCapture(e.pointerId); } catch (x) {}
    const a = tb.centers[0], b = tb.centers[TABS.length - 1];
    const i = wasDrag ? clamp(Math.round((clamp(tb.x, a, b) - tb.pad) / tb.segW - .5), 0, TABS.length - 1) : di;
    go(tb, tb.centers[i]); this._commit(i); },
  _tCancel() { const tb = this._tab; tb.downT = 0; tb.drag = false; tb.f = 0; tb._lastX = null; tb.over = 0; tb._set = false;
    go(tb, tb.centers[TABS.findIndex(t => t.id === this.currentTab)]); },

  _drawTab(force) {
    const pill = document.getElementById('tabpill'); if (!pill) return;
    const tb = this._tab, sp = Math.abs(tb.vS);

    const st = this._rm ? 0 : Math.min(Math.pow(sp / ST_DIV, 1.2), ST_MAX * .85);
    const press = 1 + PRESS_GROW * tb.hold;
    const forceY = 1 - tb.fS * FORCE_PRESS_MAX * 0.7;
    const forceX = 1 + tb.fS * 0.04;
    let sx = (1 + st) * press * forceX, sy = (1 / Math.pow(Math.max(.5, 1 + st), VOL_P)) * press * forceY;
    sx *= (1 - tb.fS * DEP * .2); sy *= (1 - tb.fS * DEP * .7);
    const sk = this._rm ? 0 : clamp(-tb.vS / 1200, -SKEW * .6, SKEW * .6);

    const nowS = performance.now() / 1000;
    const vibAmp = this._rm ? 0 : Math.min(sp * VIB_ROT_K, VIB_ROT_MAX * 0.7);
    const vibX = vibAmp > 0.05 ? Math.sin(nowS * 55) * vibAmp : 0;
    const vibY = vibAmp > 0.05 ? Math.cos(nowS * 63) * vibAmp : 0;
    const jAmp = this._rm ? 0 : Math.min(sp * VIB_JIT_X_K, VIB_JIT_X_MAX * 0.7);
    const jX = jAmp > 0.05 ? Math.sin(nowS * 71) * jAmp : 0;

    const css = `translate3d(${(tb.x + jX).toFixed(2)}px,0,0) ` +
      `translate(-50%,-50%) ` +
      `rotateX(${vibX.toFixed(2)}deg) rotateY(${vibY.toFixed(2)}deg) ` +
      `skewX(${sk.toFixed(2)}deg) ` +
      `scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (force || css !== tb._css) { pill.style.transform = css; tb._css = css; }
    if (force || Math.abs(tb._f - tb.fS) > .02) {
      pill.style.setProperty('--depth', tb.fS.toFixed(3));
      pill.style.setProperty('--force', tb.fS.toFixed(3));
      tb._f = tb.fS;
    }
    const tilt = this._rm ? 0 : clamp(-tb.vS * .05, -5, 5);
    if (force || Math.abs(tb._t - tilt) > .1) { pill.style.setProperty('--tilt', tilt.toFixed(2) + 'px'); tb._t = tilt; }

    const half = tb.halfW * sx;
    this._hlAll(tb, tb.x, half);
    if (tb.ib) for (let i = 0; i < tb.ib.length; i++) {
      const b = tb.ib[i];
      const kl = clamp((tb.x - half) - b.left, 0, b.w);
      const kr = clamp((tb.x + half) - b.left, 0, b.w);
      const on = kr - kl > .4;
      const K = on ? kl : 0, R = on ? kr : 0;
      if (Math.abs(K - (b._kl ?? -1)) > .2 || Math.abs(R - (b._kr ?? -1)) > .2) {
        b.el.style.setProperty('--kl', K.toFixed(1) + 'px');
        b.el.style.setProperty('--kr', R.toFixed(1) + 'px');
        b._kl = K; b._kr = R; }
    }

    if (this._track && this._pagesEl) {
      const vw = this._pagesEl.clientWidth || innerWidth;
      const off = clamp((tb.x - tb.centers[0]) / tb.segW, 0, TABS.length - 1);
      this._px = off;
      const t = `translate3d(${(-off * vw).toFixed(2)}px,0,0)`;
      if (force || t !== this._tcss) { this._track.style.transform = t; this._tcss = t; }
      const sh = Math.round(off);
      if (sh !== this._shown) {
        this._shown = sh;
        for (let i = 0; i < this._pages.length; i++) {
          const vis = Math.abs(i - off) < 1.02;
          const vv = vis ? 'visible' : 'hidden';
          if (this._pages[i].style.visibility !== vv) this._pages[i].style.visibility = vv;
        }
      }
    }
  },

  _pAudio(p) { const c = Settings.current;
    p.insertAdjacentHTML('beforeend', `<div class="hint">Режим и громкость</div>
      ${this._capHTML('audioMode', 'Режим звука', [['mono', 'Моно'], ['stereo', 'Стерео'], ['dolby', 'Dolby']], c.audioMode, 'audioMode')}
      ${this._lineHTML('masterVol', 'Общая громкость', 0, 150, c.masterVolume, 'masterVol')}
      ${this._lineHTML('effectsVol', 'Громкость эффектов', 0, 150, c.effectsVolume, 'effectsVol')}
      ${this._recBtn()}`);
    this._bind(p, 'audioMode', 'audioMode');
    this._bind(p, 'masterVol', 'masterVolume', { onLive: v => this._fade('music', BASE * this._lin(v), 40) });
    this._bind(p, 'effectsVol', 'effectsVolume', { onLive: v => this._fade('effects', BASE * this._lin(v), 40) });
    this._rec(p, 'audio', 'Сброс звука', 'Вернуть рекомендуемые настройки звука?'); },

  _pBright(p) { const c = Settings.current;
    this._lv.brightness = c.brightness; this._lv.minBrightness = c.minBrightness;
    p.insertAdjacentHTML('beforeend', `<div class="hint">Экран и видимость</div>
      ${this._lineHTML('brightness', 'Яркость', 0, 150, c.brightness, 'brightness')}
      ${this._lineHTML('minBrightness', 'Минимальная яркость', 0, 50, c.minBrightness, 'minBrightness')}
      ${this._recBtn()}`);
    this._bind(p, 'brightness', 'brightness', { onLive: v => { this._lv.brightness = v; this._bright(); } });
    this._bind(p, 'minBrightness', 'minBrightness', { onLive: v => { this._lv.minBrightness = v; this._bright(); } });
    this._rec(p, 'brightness', 'Сброс яркости', 'Вернуть рекомендуемые настройки яркости?'); },

  _pGraph(p) { const c = Settings.current;
    p.insertAdjacentHTML('beforeend', `<div class="hint">Качество картинки</div>
      ${this._capHTML('shadows', 'Тени', [['ultra', 'Ультра'], ['high', 'Высокие'], ['medium', 'Средние'], ['low', 'Низкие'], ['simple', 'Простые'], ['off', 'Выкл']], c.shadows, 'shadows')}
      ${this._capHTML('realisticLight', 'Реалистичный свет', [['ultra', 'Ультра'], ['high', 'Высокий'], ['medium', 'Средний'], ['low', 'Низкий']], c.realisticLight, 'realisticLight')}
      ${this._capHTML('render3D', '3D-рендер', [['no_distortion', 'Без искаж.'], ['ultra', 'Ультра'], ['high', 'Высокий'], ['medium', 'Средний'], ['low', 'Низкий']], c.render3D, 'render3D')}
      ${this._capHTML('textureQuality', 'Качество текстур', [['ultra', 'Ультра'], ['high', 'Высокий'], ['medium', 'Средний'], ['low', 'Низкий']], c.textureQuality, 'textureQuality')}
      ${this._capHTML('drawDistance', 'Дальность прорисовки', [['no_simplification', 'Без упрощ.'], ['far', 'Дальний'], ['near', 'Близкий'], ['close', 'Вплотную']], c.drawDistance, 'drawDistance')}
      ${this._recBtn()}`);
    this._bind(p, 'shadows', 'shadows');
    this._bind(p, 'realisticLight', 'realisticLight');
    this._bind(p, 'render3D', 'render3D');
    this._bind(p, 'textureQuality', 'textureQuality');
    this._bind(p, 'drawDistance', 'drawDistance');
    this._rec(p, 'graphics', 'Сброс графики', 'Вернуть рекомендуемые настройки графики?'); },

  _rec(p, cat, title, text) { const b = p.querySelector('#btn-rec'); if (!b) return;
    b.onclick = async () => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title, text, anchor: b, items: [
        { id: 'ok', label: 'Сбросить', cls: 'danger', snd: 'wipe' },
        { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r !== 'ok') return;
      Settings.resetCategory(cat);
      if (cat === 'audio') { this.applyEngineVolumes(160); this._audioMode(); }
      if (cat === 'brightness') { this._lv.brightness = Settings.current.brightness;
        this._lv.minBrightness = Settings.current.minBrightness; this._bright(); }
      TABS.forEach((t, i) => this._rebuild(i)); this._dirtyNow();
      requestAnimationFrame(() => this._remeasureAll());
      L('reset-category', 'категория: ' + cat, ['Settings.resetCategory()']); }; },

  _pSys(p) {
    p.insertAdjacentHTML('beforeend', `<div class="hint">Данные и обслуживание</div>
      <section class="card sys">
        <button id="s-wipe" class="g-btn danger wide" data-tooltip="${esc(TIPS.resetAll)}"><span class="g-face">Стереть все данные</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
        <button id="s-rec" class="g-btn ghost wide" data-tooltip="${esc(TIPS.recommended)}"><span class="g-face">Рекомендуемые настройки</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
      </section>
      <section class="card sys">
        <button id="s-logs" class="g-btn ghost wide" data-tooltip="${esc(TIPS.logs)}"><span class="g-face">Логи</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
        <button id="s-clearlogs" class="g-btn ghost wide" data-tooltip="${esc(TIPS.clearLogs)}"><span class="g-face">Очистить логи</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
      </section>`);

    p.querySelector('#s-wipe').onclick = async e => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title: 'Стереть все данные',
        text: 'Кэш, сохранения, настройки и логи будут удалены. Игра перезапустится.',
        anchor: e.currentTarget, items: [
          { id: 'ok', label: 'Стереть всё', cls: 'danger', snd: 'wipe' },
          { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r !== 'ok') return;
      this._stopMusic(150); this._cleanup();
      const rl = () => { try { localStorage.clear(); sessionStorage.clear(); } catch (x) {} location.reload(); };
      setTimeout(rl, 1400);
      try { if (window.caches) { const k = await caches.keys(); await Promise.all(k.map(x => caches.delete(x))); } } catch (x) {}
      try { await new Promise(res => { const q = indexedDB.deleteDatabase('woland_db');
        q.onsuccess = q.onerror = q.onblocked = res; setTimeout(res, 2000); }); } catch (x) {}
      try { await new Promise(res => { const q = indexedDB.deleteDatabase('woland_logs');
        q.onsuccess = q.onerror = q.onblocked = res; setTimeout(res, 2000); }); } catch (x) {}
      L('wipe-all', 'все данные стёрты → перезагрузка', ['deleteDatabase x2', 'localStorage.clear()']); };

    p.querySelector('#s-rec').onclick = async e => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title: 'Рекомендуемые настройки',
        text: 'Все категории вернутся к рекомендуемым значениям.',
        anchor: e.currentTarget, items: [
          { id: 'ok', label: 'Применить', cls: 'primary', snd: 'select' },
          { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r !== 'ok') return;
      Settings.reset();
      this._snap = Object.assign({}, Settings.current);
      this._lv.brightness = Settings.current.brightness; this._lv.minBrightness = Settings.current.minBrightness;
      this._bright(); this.applyEngineVolumes(160); this._audioMode();
      TABS.forEach((t, i) => this._rebuild(i)); this._dirtyNow();
      requestAnimationFrame(() => this._remeasureAll());
      L('recommended-all', 'применены рекомендуемые настройки', ['Settings.reset()']); };

    p.querySelector('#s-logs').onclick = async e => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title: 'Логи', text: 'Что сохранить?', anchor: e.currentTarget, items: [
        { id: 'txt', label: 'Всю историю (.txt)', cls: 'primary', snd: 'click' },
        { id: 'json', label: 'Всю историю (.json)', cls: 'ghost', snd: 'click' },
        { id: 'err', label: 'Только ошибки (.txt)', cls: 'ghost', snd: 'click' },
        { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (!r || r === 'stay') return;
      if (!window.WLogs) return;
      if (r === 'txt') await WLogs.saveAsAsync({}, 'wm.logs.all.txt');
      else if (r === 'json' && WLogs.saveJSONAsync) await WLogs.saveJSONAsync({}, 'wm.logs.all.json');
      else if (r === 'err') await WLogs.saveAsAsync({ errorsOnly: true }, 'wm.errors.all.txt'); };

    p.querySelector('#s-clearlogs').onclick = async e => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title: 'Очистить логи', text: 'Какие записи удалить?',
        anchor: e.currentTarget, items: [
          { id: 'all', label: 'Все записи', cls: 'danger', snd: 'wipe' },
          { id: 'errors', label: 'Только ошибки', cls: 'ghost', snd: 'wipe' },
          { id: 'd7', label: 'Старше 7 дней', cls: 'ghost', snd: 'wipe' },
          { id: 'd30', label: 'Старше 30 дней', cls: 'ghost', snd: 'wipe' },
          { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (!r || r === 'stay') return;
      const n = await this._clearLogs(r);
      L('logs-cleared', 'удалено записей: ' + n + ' (фильтр: ' + r + ')', ['_clearLogs(filter)']);
      await this._menu({ title: 'Логи очищены', text: 'Удалено записей: ' + n,
        items: [{ id: 'ok', label: 'OK', cls: 'primary', snd: 'back' }] }); };
  },

  markChanged() { this._dirty(); },
  async saveSettings() { Settings.save(); this._snap = Object.assign({}, Settings.current); this._dirtyNow(); },

  _css() { return `
.settings-layout{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;
  background:#06050b;color:#fff;
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
  -webkit-font-smoothing:antialiased;isolation:isolate;}
.fog-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;}
.veil{position:absolute;inset:0;z-index:1;pointer-events:none;
  background:radial-gradient(ellipse 130% 85% at 50% -5%,rgba(0,0,0,0) 42%,rgba(4,3,10,.5) 100%),
             linear-gradient(180deg,rgba(6,5,14,.42),rgba(6,5,14,0) 20%,rgba(6,5,14,0) 70%,rgba(6,5,14,.55));}
.settings-layout>*:not(.fog-gl):not(.veil):not(.m-ov):not(.tip-pn):not(.tip-catch):not(#settings-exit-veil){position:relative;z-index:2;}

.glass-active{background:transparent !important;border-color:transparent !important;
  box-shadow:none !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important;}
.glass-active::before,.glass-active::after{display:none !important;}

.top{display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:10px 16px 6px;padding-top:calc(10px + env(safe-area-inset-top));flex-shrink:0;}
.top-title{font-size:19px;font-weight:680;letter-spacing:-.4px;text-shadow:0 2px 16px rgba(0,0,0,.7);}

.g-btn{position:relative;padding:0;height:40px;min-width:96px;border:none;cursor:pointer;
  font-family:inherit;color:#fff;border-radius:999px;overflow:hidden;--gx:50%;--gy:50%;
  --px:0;--py:0;--force:.5;
  background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.30);
  -webkit-backdrop-filter:blur(16px) saturate(180%) brightness(1.08);
  backdrop-filter:blur(16px) saturate(180%) brightness(1.08);
  box-shadow:
    inset 0 1.5px 1px rgba(255,255,255,.68),
    inset 0 -1px 2px rgba(255,255,255,.16),
    inset 1px 0 1px rgba(255,200,140,.18),
    inset -1px 0 1px rgba(140,200,255,.18),
    0 6px 24px rgba(0,0,0,.48),
    0 0 0 1px rgba(255,255,255,.06);
  transition:transform .3s cubic-bezier(.22,.9,.24,1),filter .2s ease,opacity .32s ease,box-shadow .24s ease,border-color .24s ease;
  transform-style:preserve-3d;perspective:600px;}
.g-btn:not(.glass-active)::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:1;
  background:linear-gradient(158deg,rgba(255,255,255,.50),rgba(255,255,255,.08) 34%,rgba(255,255,255,0) 58%,rgba(255,255,255,.24));
  -webkit-mask-image:radial-gradient(ellipse at 50% 50%,transparent 62%,#000 94%);
  mask-image:radial-gradient(ellipse at 50% 50%,transparent 62%,#000 94%);}
.g-btn::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:1;
  background:radial-gradient(130px 84px at var(--gx) var(--gy),rgba(255,255,255,.40),transparent 70%);
  opacity:0;transition:opacity .24s ease;}
.g-btn.pressed::after{opacity:1;}
.b-rip{position:absolute;top:var(--gy,50%);left:var(--gx,50%);width:10px;height:10px;z-index:2;
  transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;
  border:1.5px solid rgba(255,255,255,.6);opacity:0;}
.g-btn.rip .b-rip{animation:brip .6s cubic-bezier(.22,.9,.24,1);}
@keyframes brip{0%{width:10px;height:10px;opacity:.75}100%{width:220px;height:120px;opacity:0}}
.g-face{position:relative;z-index:3;display:flex;align-items:center;justify-content:center;
  height:100%;padding:0 22px;font-size:15px;font-weight:620;letter-spacing:-.1px;white-space:nowrap;
  text-shadow:0 1px 4px rgba(0,0,0,.55);}

.g-btn.pressed,.g-btn:active{
  transform:scale(calc(.94 - var(--force,.5) * .05))
            rotateX(calc(var(--py,0) * -6deg))
            rotateY(calc(var(--px,0) * 6deg));
  filter:brightness(calc(1.15 + var(--force,.5) * .15));
  box-shadow:
    inset 0 1px 1px rgba(255,255,255,.7),
    inset 0 -3px 8px rgba(0,0,0,calc(var(--force,.5) * .35)),
    0 3px 12px rgba(0,0,0,.5);}

.g-btn.primary{background:rgba(255,52,52,.24);border-color:rgba(255,130,130,.6);}
.g-btn.danger{background:rgba(158,16,16,.38);border-color:rgba(255,80,80,.55);}
.g-btn.wide{width:100%;height:48px;}
.g-btn.wide .g-face{justify-content:flex-start;padding:0 50px 0 22px;font-size:14px;font-weight:580;}
.recbtn{min-width:280px;height:44px;}
.rec-wrap{display:flex;justify-content:center;width:90%;max-width:660px;}
.save{opacity:0;transform:scale(.8);pointer-events:none;}
.save.show{opacity:1;transform:none;pointer-events:auto;}
.hapt{animation:hapt .13s ease;}
@keyframes hapt{35%{transform:scale(1.03)}70%{transform:scale(.99)}100%{transform:scale(1)}}

.pages{position:relative;flex:1;overflow:hidden;}
.track{display:flex;height:100%;width:100%;will-change:transform;}
.page{flex:0 0 100%;width:100%;height:100%;overflow-y:auto;overflow-x:hidden;
  padding:2px 0 18px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:11px;
  scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.20) transparent;touch-action:pan-y;
  overscroll-behavior:contain;-webkit-overflow-scrolling:touch;}
.page::-webkit-scrollbar{width:5px;}
.page::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:3px;}
.page>*{flex:0 0 auto;animation:rise .44s cubic-bezier(.22,.9,.24,1) backwards;}
.page>*:nth-child(2){animation-delay:.04s}.page>*:nth-child(3){animation-delay:.08s}
.page>*:nth-child(4){animation-delay:.12s}.page>*:nth-child(5){animation-delay:.16s}
.page>*:nth-child(6){animation-delay:.20s}.page>*:nth-child(7){animation-delay:.24s}
@keyframes rise{from{opacity:0;transform:translateY(14px) scale(.975)}to{opacity:1;transform:none}}
.hint{width:90%;max-width:660px;font-size:11.5px;font-weight:640;letter-spacing:.10em;
  text-transform:uppercase;color:rgba(255,255,255,.38);padding:0 6px;}

.card{width:90%;max-width:660px;padding:10px 16px 9px;border-radius:24px;box-sizing:border-box;
  overflow:visible;position:relative;
  background:linear-gradient(165deg,rgba(255,255,255,.095),rgba(255,255,255,.03) 55%,rgba(255,255,255,.06));
  border:1px solid rgba(255,255,255,.17);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.45),
    inset 0 -1px 0 rgba(255,255,255,.05),
    inset 0 0 40px rgba(255,255,255,.015),
    0 12px 36px rgba(0,0,0,.48),
    0 0 0 1px rgba(255,255,255,.04);}
.card.sys{display:flex;flex-direction:column;gap:10px;padding:12px;}
.row-head{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:20px;margin-bottom:2px;}
.row-title{font-size:14px;font-weight:600;color:rgba(255,255,255,.95);letter-spacing:-.1px;}
.row-right{display:flex;align-items:center;gap:9px;flex-shrink:0;}
.row-right b{font-size:14.5px;font-weight:660;color:#fff;font-variant-numeric:tabular-nums;
  text-shadow:0 0 16px rgba(255,255,255,.35);}
.tip-icon{display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:50%;
  font-size:11px;font-weight:700;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.22);
  color:rgba(255,255,255,.8);cursor:pointer;flex-shrink:0;transition:background .2s,transform .2s;}
.tip-icon:active{transform:scale(.9);background:rgba(255,255,255,.22);}
.tip-icon.btn-tip{position:absolute;right:14px;top:50%;transform:translateY(-50%);z-index:4;}

.line{position:relative;height:${LINE_H}px;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;overflow:visible;
  perspective:600px;}
.rail{position:absolute;left:${LINE_PAD}px;right:${LINE_PAD}px;top:${LINE_CY - 3}px;height:6px;border-radius:999px;z-index:0;
  background:rgba(255,255,255,.18);box-shadow:inset 0 1px 3px rgba(0,0,0,.55);}
.fill{position:absolute;left:${LINE_PAD}px;top:${LINE_CY - 3}px;height:6px;border-radius:999px;z-index:0;
  background:linear-gradient(90deg,rgba(255,255,255,.85),#fff);
  box-shadow:0 0 16px rgba(255,255,255,.45);pointer-events:none;}

.cap{position:relative;height:${CAP_H}px;border-radius:999px;touch-action:none;
  user-select:none;-webkit-user-select:none;outline:none;overflow:visible;
  perspective:600px;
  background:rgba(0,0,0,.30);border:1px solid rgba(255,255,255,.12);
  box-shadow:inset 0 2px 7px rgba(0,0,0,.5);}
.opt{position:absolute;top:50%;left:calc(${CAP_PAD}px + (100% - ${CAP_PAD * 2}px)*var(--t));
  transform:translate(-50%,-50%);
  z-index:1;background-color:transparent;border:0;cursor:pointer;padding:2px 4px;margin:0;
  font-family:inherit;font-size:10.5px;font-weight:640;letter-spacing:-.05px;
  white-space:normal;text-align:center;line-height:1.15;
  color:rgba(255,255,255,.55);
  transition:transform .2s cubic-bezier(.22,.9,.24,1);}
.opt:active{transform:translate(-50%,-50%) scale(.92);}

.knob{position:absolute;top:0;left:0;width:${KN_W}px;border-radius:999px;z-index:3;pointer-events:none;
  will-change:transform;
  background:rgba(255,255,255,.05);
  border:1px solid rgba(255,255,255,.58);
  box-shadow:
    inset 0 1.5px 2px rgba(255,255,255,.92),
    inset 0 -1.5px 2px rgba(255,120,220,.24),
    inset 1px 0 2px rgba(120,220,255,.22),
    inset -1px 0 2px rgba(255,180,120,.20),
    inset 0 0 18px rgba(255,255,255,.10),
    inset 0 0 14px rgba(255,255,255,calc(var(--comp,0)*.36)),
    0 var(--lift,8px) 22px rgba(0,0,0,.50),
    0 0 0 1px rgba(255,255,255,.10);
  transform-style:preserve-3d;}
.knob.kl{height:${KN_HL}px;}
.knob.kc{height:${KN_HC}px;}

/* CSS-стекло на шайбе: blur + чистый центр (82% прозрачен) + яркий rim */
.knob:not(.glass-active)::before{content:'';position:absolute;inset:-1px;border-radius:inherit;pointer-events:none;z-index:0;
  -webkit-backdrop-filter:blur(14px) saturate(190%) brightness(1.10);
  backdrop-filter:blur(14px) saturate(190%) brightness(1.10);
  -webkit-mask-image:radial-gradient(ellipse 100% 100% at 50% 50%,transparent 82%,rgba(0,0,0,.45) 92%,#000 100%);
  mask-image:radial-gradient(ellipse 100% 100% at 50% 50%,transparent 82%,rgba(0,0,0,.45) 92%,#000 100%);}

.knob:not(.glass-active) .rim{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:3;
  background:linear-gradient(156deg,rgba(255,255,255,.96),rgba(255,255,255,.20) 30%,rgba(255,255,255,0) 56%,rgba(255,255,255,.55));
  -webkit-mask-image:radial-gradient(ellipse at 50% 50%,transparent 70%,#000 96%);
  mask-image:radial-gradient(ellipse at 50% 50%,transparent 70%,#000 96%);}
.knob:not(.glass-active) .spec{position:absolute;left:10%;right:10%;top:8%;height:34%;border-radius:999px;pointer-events:none;z-index:3;
  background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.05) 75%,rgba(255,255,255,0));
  filter:blur(1.5px);opacity:.88;
  transform:translateX(var(--tilt,0px));
  mix-blend-mode:screen;}

.ripple{position:absolute;top:50%;left:var(--rx,50%);width:8px;height:8px;z-index:5;pointer-events:none;
  transform:translate(-50%,-50%);border-radius:50%;border:1.5px solid rgba(255,255,255,.6);opacity:0;}
.knob.rip .ripple{animation:rip .58s cubic-bezier(.22,.9,.24,1);}
@keyframes rip{0%{width:8px;height:8px;opacity:.75}100%{width:54px;height:34px;opacity:0}}
.knob::after{content:'';position:absolute;top:10%;bottom:10%;z-index:2;pointer-events:none;
  width:calc(var(--comp,0)*22px);
  left:calc(50% + var(--compdir,1)*(-22px - var(--comp,0)*5px));
  transform:translateX(-50%);border-radius:50%;
  background:radial-gradient(closest-side,rgba(255,255,255,.5),transparent 76%);opacity:var(--comp,0);}

.tabbar-wrap{padding:8px 14px;padding-bottom:calc(8px + env(safe-area-inset-bottom));flex-shrink:0;}
.tabbar{position:relative;display:flex;height:64px;border-radius:999px;max-width:600px;margin:0 auto;
  touch-action:none;user-select:none;-webkit-user-select:none;
  perspective:600px;
  background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.14);
  -webkit-backdrop-filter:blur(26px) saturate(1.9);backdrop-filter:blur(26px) saturate(1.9);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.30),
    inset 0 -1px 0 rgba(255,255,255,.06),
    0 14px 44px rgba(0,0,0,.58),
    0 0 0 1px rgba(255,255,255,.05);}
.tab{flex:1;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  background-color:transparent;border:0;cursor:pointer;font-family:inherit;border-radius:999px;
  transition:transform .24s cubic-bezier(.22,.9,.24,1);}
.tab:active{transform:scale(.93);}
.ico-w{position:relative;width:22px;height:22px;display:block;--kl:0px;--kr:0px;}
.tab-ico{position:absolute;inset:0;width:22px;height:22px;fill:currentColor;stroke:currentColor;stroke-width:1.7;
  stroke-linecap:round;stroke-linejoin:round;}
.tab-ico.base{color:rgba(255,255,255,.5);transition:color .2s ease,transform .34s cubic-bezier(.22,.9,.24,1);
  filter:drop-shadow(0 1px 4px rgba(0,0,0,.6));}
.tab.on .tab-ico.base{color:#fff;transform:scale(1.14) translateY(-1px);}
.tab-ico.gnd-ico{color:${GREEN};
  -webkit-mask-image:linear-gradient(90deg,transparent 0 var(--kl,0px),#000 var(--kl,0px) var(--kr,0px),transparent var(--kr,0px) 100%);
  mask-image:linear-gradient(90deg,transparent 0 var(--kl,0px),#000 var(--kl,0px) var(--kr,0px),transparent var(--kr,0px) 100%);}
.tab-lbl{font-size:10.5px;font-weight:640;letter-spacing:-.05px;}
.tabpill{position:absolute;left:0;top:50%;z-index:2;border-radius:999px;pointer-events:none;
  will-change:transform;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.44);
  box-shadow:
    inset 0 1.5px 2px rgba(255,255,255,.85),
    inset 0 -1px 2px rgba(255,255,255,.22),
    inset 1px 0 1px rgba(255,200,140,.18),
    inset -1px 0 1px rgba(140,200,255,.18),
    0 6px 20px rgba(0,0,0,.42);
  transform-style:preserve-3d;}
.tabpill:not(.glass-active)::before{content:'';position:absolute;inset:-1px;border-radius:inherit;pointer-events:none;z-index:0;
  -webkit-backdrop-filter:blur(14px) saturate(190%) brightness(1.10);
  backdrop-filter:blur(14px) saturate(190%) brightness(1.10);
  -webkit-mask-image:radial-gradient(ellipse 100% 100% at 50% 50%,transparent 82%,rgba(0,0,0,.45) 92%,#000 100%);
  mask-image:radial-gradient(ellipse 100% 100% at 50% 50%,transparent 82%,rgba(0,0,0,.45) 92%,#000 100%);}
.tabpill .rim{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:3;
  background:linear-gradient(156deg,rgba(255,255,255,.96),rgba(255,255,255,.20) 30%,rgba(255,255,255,0) 56%,rgba(255,255,255,.55));
  -webkit-mask-image:radial-gradient(ellipse at 50% 50%,transparent 70%,#000 96%);
  mask-image:radial-gradient(ellipse at 50% 50%,transparent 70%,#000 96%);}
.tabpill .spec{position:absolute;left:10%;right:10%;top:8%;height:34%;border-radius:999px;pointer-events:none;z-index:3;
  background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.05) 75%,rgba(255,255,255,0));
  filter:blur(1.5px);opacity:.88;transform:translateX(var(--tilt,0px));mix-blend-mode:screen;}

.m-ov{position:absolute;inset:0;z-index:80;background:rgba(0,0,0,0);transition:background .3s ease;}
.m-ov.show{background:rgba(3,2,8,.18);}
.m-pn{position:absolute;left:50%;top:50%;translate:-50% -50%;z-index:81;
  width:min(90%,362px);box-sizing:border-box;padding:20px;border-radius:30px;
  background:rgba(30,26,46,.42);
  -webkit-backdrop-filter:blur(34px) saturate(1.9) brightness(1.10);
  backdrop-filter:blur(34px) saturate(1.9) brightness(1.10);
  border:1px solid rgba(255,255,255,.28);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.50),
    inset 0 -1px 0 rgba(255,255,255,.05),
    inset 1px 0 2px rgba(255,200,140,.14),
    inset -1px 0 2px rgba(140,200,255,.14),
    0 30px 72px rgba(0,0,0,.62),
    0 0 0 1px rgba(255,255,255,.05);
  overflow:hidden;transform-origin:center;
  transform-style:preserve-3d;}
.m-in{display:flex;flex-direction:column;position:relative;z-index:1;}
.mn-title{font-size:18px;font-weight:680;letter-spacing:-.3px;margin-bottom:6px;text-align:center;
  text-shadow:0 2px 12px rgba(0,0,0,.6);}
.mn-text{font-size:13px;color:rgba(255,255,255,.76);line-height:1.45;margin-bottom:14px;text-align:center;}
.mn-items{display:flex;flex-direction:column;gap:9px;}
.mn-b{width:100%;height:46px;pointer-events:none;}
.m-pn.ready .mn-b{pointer-events:auto;}
.m-ov.out .mn-b{opacity:0;}

.tip-catch{position:absolute;inset:0;z-index:88;background:transparent;}
.tip-pn{position:absolute;z-index:89;box-sizing:border-box;padding:14px 16px;border-radius:20px;
  max-width:260px;touch-action:none;cursor:grab;will-change:transform;
  background:rgba(28,24,44,.45);
  -webkit-backdrop-filter:blur(26px) saturate(1.8) brightness(1.08);
  backdrop-filter:blur(26px) saturate(1.8) brightness(1.08);
  border:1px solid rgba(255,255,255,.28);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.45),
    inset 0 -1px 0 rgba(255,255,255,.05),
    inset 1px 0 2px rgba(255,200,140,.14),
    inset -1px 0 2px rgba(140,200,255,.14),
    0 18px 46px rgba(0,0,0,.58),
    0 0 0 1px rgba(255,255,255,.05);
  transform-origin:center;
  transform-style:preserve-3d;}
.tip-pn.grab{cursor:grabbing;}
.tip-in{font-size:12.5px;line-height:1.5;color:rgba(255,255,255,.92);
  text-shadow:0 1px 3px rgba(0,0,0,.5);}

.hl-t{--kl:0px;--kr:0px;color:transparent;
  -webkit-background-clip:text;background-clip:text;
  background-image:linear-gradient(90deg,#fff 0 var(--kl),${GREEN} var(--kl) var(--kr),#fff var(--kr) 100%);}

@media (prefers-reduced-motion:reduce){
  .page>*{animation:none;}
  .g-btn,.tab,.opt,.m-pn,.mn-b,.tip-pn,.hapt,.ripple,.b-rip,.tab-ico{transition:none;animation:none;}}
`; }
};
