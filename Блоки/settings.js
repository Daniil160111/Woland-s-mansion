// Блоки/settings.js
// ============================================================================
// Woland's Mansion — Настройки. iOS 26 Liquid Glass. ФИНАЛ (исправлено).
// ----------------------------------------------------------------------------
// ИСПРАВЛЕНО:
//  • TypeError в _shell (this._backBtn был null) → меню полностью работало;
//    теперь кнопки привязываются локально внутри _shell.
//  • Порядок start(): сначала привязка UI + тикер, потом опциональные
//    Fog/Lens/стекло в try/catch — падение опционального не убивает меню.
//  • Музыка обычного меню глушится при входе в настройки (_stopOtherMusic).
//  • Срез тумана для зеркал страниц берётся от .pages (не трансформируется),
//    а не от rect страницы → исчезло «раздвоение» фона.
// ----------------------------------------------------------------------------
// • Линза = полный купол (zRadius 100): рельс, точки и подписи ПОД стеклом
//   увеличиваются и гнутся; центр плоский → текст читаем.
// • Пилюля таб-бара ВЫШЕ подписей → подписи преломляются.
// • Морф-меню: панель = rect кнопки → растёт до меню; Отмена → схлопывается.
// • Покой = 0 DOM-записей. Туман 24 к/с + зеркала страниц.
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
const SND_LEN = { btn_click: .30, btn_select: .30, btn_back: .35, transition: .50, reset: .80 };
const WIPE_CUT = 0.8;

// ---------- геометрия ----------
const KN_W = 46, KN_H = 30, KN_HW = 23;
const PAD = 30, GROW = 1.22;
const CY_SL = 28, CY_TK = 46;

// ---------- физика ----------
const SPR = { k: 250, c: 31.6 }, SPR_D = { k: 880, c: 62.4 };
const BRAKE_MS = 65, BRAKE_C = 86;
const ST_DIV = 1600, ST_MAX = .20, VOL_P = .46, SKEW = 2.0, VSM = 32, DEAD = .22;
const P_SOFT = 52, C_MAX = .24, W_PUSH = 5, C_SM = 22;
const DEP = .11, LIFT = 8, F_SM = 22;
const SY = 4, TENS = 28;
const TK_K = 460, TK_Z = .96, TK_REF = 220, TK_BOOST = 1.2;
const PG_K = 380, PG_Z0 = .9, PG_ZM = .5, PG_VREF = 2200;
const HPX = 12;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('settings', a, m, c, e); } catch (x) {} };

// ============================================================================
// ★ ТУМАН: WebGL 24 к/с + зеркала-срезы для страниц ★
// ============================================================================
const Fog = {
  _cv: null, _gl: null, _u: null, _raf: null, _t0: 0, _last: 0, _on: false, _onR: null,
  mirrors: [], box: null, _pagesEl: null,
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
  mount(host, pagesEl) {
    try {
      const cv = document.createElement('canvas');
      cv.className = 'fog-gl'; cv.setAttribute('aria-hidden', 'true');
      host.insertBefore(cv, host.firstChild);
      const gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' });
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
      this._cv = cv; this._gl = gl; this._pagesEl = pagesEl || null;
      this._u = { R: gl.getUniformLocation(pr, 'R'), T: gl.getUniformLocation(pr, 'T') };
      this._t0 = performance.now(); this._last = 0; this._on = true;
      this._size();
      this._onR = () => { this._size(); this.box = null; };
      window.addEventListener('resize', this._onR);
      const loop = now => { if (!this._on) return; this._raf = requestAnimationFrame(loop);
        if (now - this._last < 41) return;                 // 24 к/с
        this._last = now; this._size();
        gl.uniform2f(this._u.R, cv.width, cv.height);
        gl.uniform1f(this._u.T, (now - this._t0) / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        this._blit();
      };
      this._raf = requestAnimationFrame(loop);
      L('fog', 'туман 24 к/с + зеркала страниц', ['Fog.mount()']);
      return true;
    } catch (e) { L('fog', 'фолбэк CSS', ['Fog.mount()'], e, 'warn'); return false; }
  },
  _size() { const cv = this._cv, gl = this._gl; if (!cv || !gl) return;
    const h = Math.min(360, Math.max(200, Math.round(innerHeight * .42)));
    const w = Math.max(240, Math.round(h * (innerWidth / Math.max(innerHeight, 1)) / 2) * 2);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); this.box = null; } },
  // ★ срез считаем от .pages (никогда не трансформируется), не от страницы ★
  _blit() {
    if (!this.mirrors.length || !this._cv) return;
    const lay = this._cv.parentElement;
    const pg = this._pagesEl || lay?.querySelector('.pages');
    if (!lay || !pg) return;
    if (!this.box) {
      const lr = lay.getBoundingClientRect(), pr = pg.getBoundingClientRect();
      if (pr.width < 4 || lr.width < 4) return;
      this.box = { lx: lr.left, ly: lr.top, lw: lr.width, lh: lr.height,
                   px: pr.left, py: pr.top, pw: pr.width, ph: pr.height };
    }
    const B = this.box, cv = this._cv;
    const sx = clamp((B.px - B.lx) / B.lw, 0, 1) * cv.width;
    const sy = clamp((B.py - B.ly) / B.lh, 0, 1) * cv.height;
    const sw = clamp(B.pw / B.lw, 0, 1) * cv.width;
    const sh = clamp(B.ph / B.lh, 0, 1) * cv.height;
    for (const m of this.mirrors) {
      if (!m.cv.isConnected || !m.vis) continue;
      const cw = Math.max(64, Math.round(m.cv.clientWidth * .5));
      const ch = Math.max(48, Math.round(m.cv.clientHeight * .5));
      if (m.cv.width !== cw || m.cv.height !== ch) { m.cv.width = cw; m.cv.height = ch; }
      m.ctx.drawImage(cv, sx, sy, sw, sh, 0, 0, cw, ch);
    }
  },
  unmount() { this._on = false; if (this._raf) cancelAnimationFrame(this._raf); this._raf = null;
    if (this._onR) window.removeEventListener('resize', this._onR);
    try { this._gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {}
    if (this._cv) this._cv.remove();
    this._cv = null; this._gl = null; this.mirrors = []; this.box = null; this._pagesEl = null; }
};

// ============================================================================
// ★ ЛИНЗА: полный купол → увеличение содержимого под стеклом ★
// ============================================================================
const Lens = {
  ok: false, _host: null, _cache: new Map(),
  init() {
    if (this._host) return this.ok;
    try {
      const bf = window.CSS?.supports ? (CSS.supports('backdrop-filter', 'blur(2px)') || CSS.supports('-webkit-backdrop-filter', 'blur(2px)')) : false;
      if (!bf) { this.ok = false; return false; }
      const host = document.createElement('div');
      host.id = 'wm-gl-defs'; host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;';
      host.innerHTML = '<svg width="0" height="0" style="position:absolute" xmlns="http://www.w3.org/2000/svg"><defs></defs></svg>';
      document.body.appendChild(host); this._host = host; this.ok = true;
      L('lens', 'купольная линза активна', ['Lens.init()']);
      return true;
    } catch (e) { this.ok = false; L('lens', 'линза недоступна', ['Lens.init()'], e, 'warn'); return false; }
  },
  _map(w, h) {
    const S = 2, W = Math.max(16, Math.round(w * S)), H = Math.max(16, Math.round(h * S));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d'), im = cx.createImageData(W, H), d = im.data;
    const hw = W / 2, hh = H / 2, R = hh, bx = Math.max(0, hw - R);
    for (let y = 0; y < H; y++) { const py = (y + .5) - hh;
      for (let x = 0; x < W; x++) { const px = (x + .5) - hw;
        const qx = Math.max(0, Math.abs(px) - bx) * (px < 0 ? -1 : 1);
        const len = Math.hypot(qx, py);
        let r8 = 128, g8 = 128;
        if (len < R && len > 1e-4) {
          const t = clamp(len / R, 0, 1);
          const m = Math.pow(t, 1.5);
          r8 = 128 - (qx / len) * m * 127;
          g8 = 128 - (py / len) * m * 127;
        }
        const i = (y * W + x) * 4;
        d[i] = clamp(r8, 0, 255); d[i + 1] = clamp(g8, 0, 255); d[i + 2] = 128; d[i + 3] = 255; } }
    cx.putImageData(im, 0, 0); return cv.toDataURL('image/png');
  },
  css(w, h, o = {}) {
    const W = Math.round(w), H = Math.round(h);
    const fb = o.fallback || 'blur(16px) saturate(1.7) brightness(1.1)';
    if (!this.ok || W < 8 || H < 8) return fb;
    const sc = o.scale ?? 20, key = `${W}x${H}_${sc}`;
    let id = this._cache.get(key);
    if (!id) { id = 'wgl' + this._cache.size;
      const f = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
      f.setAttribute('id', id); f.setAttribute('x', '0%'); f.setAttribute('y', '0%');
      f.setAttribute('width', '100%'); f.setAttribute('height', '100%');
      f.setAttribute('filterUnits', 'objectBoundingBox');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      f.innerHTML = `<feImage result="m" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" href="${this._map(W, H)}"/>
        <feDisplacementMap in="SourceGraphic" in2="m" scale="${sc}" xChannelSelector="R" yChannelSelector="G"/>`;
      this._host.querySelector('defs').appendChild(f); this._cache.set(key, id); }
    return `url(#${id}) saturate(${o.sat ?? 1.28}) brightness(${o.br ?? 1.15})`;
  },
  apply(el, w, h, o) { if (!el) return; const v = this.css(w, h, o);
    el.style.backdropFilter = v; el.style.webkitBackdropFilter = v; },
  destroy() { if (this._host) this._host.remove(); this._host = null; this._cache.clear(); this.ok = false; }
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
function sprZ(x, v, t, k, c, dt) {
  const w = Math.sqrt(k), z = c / (2 * w), A = x - t, B = v;
  if (Math.abs(z - 1) < .02) { const e = Math.exp(-w * dt), Bb = B + w * A;
    const nx = t + (A + Bb * dt) * e, nv = (Bb - w * (A + Bb * dt)) * e;
    if (Math.abs(nx - t) < .002 && Math.abs(nv) < .05) return [t, 0]; return [nx, nv]; }
  if (z < 1) { const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt);
    const cs = Math.cos(wd * dt), sn = Math.sin(wd * dt), C1 = A, C2 = (B + z * w * A) / wd;
    const nx = t + e * (C1 * cs + C2 * sn), nv = e * ((-z * w) * (C1 * cs + C2 * sn) + wd * (-C1 * sn + C2 * cs));
    if (Math.abs(nx - t) < .002 && Math.abs(nv) < .05) return [t, 0]; return [nx, nv]; }
  const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n; let px = x, pv = v;
  for (let i = 0; i < n; i++) { const a = k * (t - px) - c * pv; pv += a * h; px += pv * h; }
  if (Math.abs(px - t) < .002 && Math.abs(pv) < .05) return [t, 0]; return [px, pv];
}
const sm = (c, t, dt, r) => c + (t - c) * Math.min(1, dt * r);
const fp = o => { const x = Math.min(.95, Math.max(0, o) / P_SOFT); return x / (1 - x); };
const fc = p => C_MAX * (1 - Math.exp(-p * .9));
const fwp = p => W_PUSH * (1 - Math.exp(-p * .55));
const adapt = (k0, z, d, ref, bm) => { const b = 1 + Math.min(bm, Math.abs(d) / ref); const k = k0 * b * b; return { k, c: 2 * z * Math.sqrt(k) }; };

const TIPS = {
  masterVol: 'Громкость музыки и всего, кроме эффектов. 100% = уровень устройства, 101–150% — усиление (+0.12 дБ/%).',
  effectsVol: 'Громкость игровых эффектов: шаги, двери, предметы, демо-звук.',
  audioMode: 'Режим воспроизведения. При смене играет демо-звук в новом режиме.',
  brightness: 'Общая яркость: 0–150. Нижняя граница задаётся порогом ниже.',
  minBrightness: 'Нижний порог яркости: при 0% основной видно именно его.',
  shadows: 'Качество теней. Выше — реалистичнее, но тяжелее.',
  realisticLight: 'Качество и реалистичность освещения сцен.',
  render3D: 'Качество 3D-рендеринга объектов и окружения.',
  textureQuality: 'Детализация текстур поверхностей.',
  drawDistance: 'Как далеко видны объекты. Влияет на производительность.',
  resetAll: 'Вернуть все настройки к заводским. Игра перезапустится.',
  clearCache: 'Очистить кэш медиа и кода. Игра перезапустится.',
  clearShaders: 'Очистить кэш GPU-шейдеров. Пересоберутся автоматически.',
  saveLogs: 'Сохранить логи работы приложения в файл.'
};

export const SettingsMenu = {
  currentTab: 'audio', activeCategory: 'audio', hasUnsavedChanges: false,

  _on: false, _leaving: false, _lock: 0, _vib: false, _rm: false,
  _mus: null, _demo: null, _mt: 0, _mload: null, _mretry: false, _mwatch: null,
  _vis: null, _ro: null, _tip: null, _tipH: null, _tipHost: null, _dlg: false, _pend: null,
  _snap: null, _dT: null, _saveBtn: null, _backBtn: null, _lay: null, _lv: null,
  _px: 0, _pv: 0, _shown: -1, _vw: 0,
  _refr: false, _ctl: new Map(), _seg: new Map(), _pages: [],
  _tab: { x: 0, v: 0, target: 0, vS: 0, f: 0, fS: 0, hold: 0, brake: 0,
          downT: 0, downX: 0, moved: false, downIdx: 0, drag: false,
          centers: [], segW: 0, pad: 8, halfW: 0, rect: null,
          pathAcc: 0, lastVib: 0, touchF: 0, _lastX: null, _css: '', _f: -1, _set: false },

  // ---------- звук ----------
  _snd(kind) { const id = SND[kind]; if (!id) return;
    const e = window.SoundsEngine; if (!e) return;
    const now = performance.now(); if (now < this._lock) return;
    let sec = e.loadedBuffers?.[id]?.duration ?? SND_LEN[id] ?? .3, cut = 0;
    if (kind === 'wipe') { cut = WIPE_CUT; sec = Math.min(sec, WIPE_CUT); }
    this._lock = now + Math.min(140, Math.ceil(sec * 1000) + 20);
    try { e.play(id, { type: 'effects', dolby: false, volume: 1, cutTo: cut }); } catch (x) {} },
  _sndF(kind) { this._lock = 0; this._snd(kind); },

  // ★ глушим чужую музыку (меню) при входе в настройки ★
  _stopOtherMusic() {
    const e = window.SoundsEngine; if (!e?.activeSounds) return;
    let n = 0;
    e.activeSounds.forEach(s => {
      try {
        const rec = e._chains?.get?.(s);
        if (rec && rec.type === 'music' && rec.id !== MUSIC_ID) { e.stop(s); n++; }
      } catch (x) {}
    });
    if (n) L('stop-other-music', 'остановлено чужих музыкальных источников: ' + n, ['_stopOtherMusic()']);
  },

  _buzz(ms, el) { if (this._vib) { try { navigator.vibrate(ms); } catch (e) {} return; }
    if (el?.classList) { el.classList.remove('hapt'); void el.offsetWidth; el.classList.add('hapt');
      setTimeout(() => el.classList.remove('hapt'), 120); } },
  _hapt(c, dt) { if (!this._vib) return;
    const sp = Math.abs(c.vS);
    if (c.downT && sp > 24) { c.pathAcc += sp * dt;
      if (c.pathAcc >= HPX) { c.pathAcc = 0; const n = performance.now();
        if (n - c.lastVib > 24) { try { navigator.vibrate(Math.round(clamp(3 + c.fS * 5 + sp / 900, 3, 9))); } catch (e) {} c.lastVib = n; } } }
    if (c.comp > .09 && !c._wv) { c._wv = true; const q = Math.round(clamp(8 + c.comp * 44, 8, 22));
      try { navigator.vibrate([q, 12, Math.round(q * .7)]); } catch (e) {} }
    else if (c.comp < .035) c._wv = false; },
  _force(e, c) { if (e.pointerType === 'mouse') return .5;
    if (e.pressure > .01 && e.pressure !== .5) return clamp((e.pressure - .15) / .85, 0, 1);
    const f = c?.touchF || 0; if (f > .01) return clamp(f * 1.35, 0, 1);
    if (e.width > 0 && e.height > 0) return clamp((e.width * e.height - 100) / 700, .15, 1);
    return .4; },

  _eq() { const a = this._snap || {}, b = Settings.current || {};
    for (const k in b) if (a[k] !== b[k]) return false;
    for (const k in a) if (a[k] !== b[k]) return false; return true; },
  _dirty() { if (this._dT) return;
    this._dT = setTimeout(() => { this._dT = null; const d = !this._eq();
      this.hasUnsavedChanges = d; this._saveBtn?.classList.toggle('show', d); }, 140); },
  _dirtyNow() { if (this._dT) { clearTimeout(this._dT); this._dT = null; }
    const d = !this._eq(); this.hasUnsavedChanges = d; this._saveBtn?.classList.toggle('show', d); },

  // ---------- вход / выход ----------
  start() {
    const box = document.getElementById('game-container');
    if (!box) throw new Error('game-container not found');
    Settings.init(); window.SoundsEngine?.init();

    this._on = true; this._leaving = false; this._lock = 0; this._dlg = false; this._mretry = false;
    this._vib = !!navigator.vibrate;
    this._rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._ctl.clear(); this._seg.clear(); this._pages = [];
    this._px = 0; this._pv = 0; this._shown = -1;
    this._lv = { brightness: Settings.current.brightness, minBrightness: Settings.current.minBrightness };
    this._snap = Object.assign({}, Settings.current);
    this.hasUnsavedChanges = false;

    this.applyEngineVolumes(0);
    this._shell(box);                                   // ★ вся привязка UI здесь ★
    this._lay = box.querySelector('.settings-layout');
    this._saveBtn = box.querySelector('#btn-save');
    this._backBtn = box.querySelector('#btn-back');

    // опциональное — не может уронить меню
    try { this._refr = Lens.init(); if (this._refr) this._lay?.classList.add('refract'); } catch (e) { this._refr = false; }
    try { Fog.mount(this._lay, box.querySelector('#pages')); } catch (e) { L('fog', 'mount fail', ['Fog.mount()'], e, 'warn'); }

    this._initTab();
    this._startMusic();
    this._preloadDemo();
    this._tooltips(box);
    Ticker.start((dt, now) => this._tick(dt, now));
    requestAnimationFrame(() => this._glassAll());

    if (!this._rm && this._lay?.animate)
      this._lay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });

    this._vis = () => { const e = window.SoundsEngine; if (!this._on || !e?.ctx) return;
      if (document.hidden) { try { e.ctx.suspend(); } catch (x) {} }
      else { try { e.ctx.resume(); } catch (x) {} this._retryMusic(); this._ensureLoop(); } };
    document.addEventListener('visibilitychange', this._vis);
    L('open', 'настройки открыты (исправлено: привязка, музыка, зеркала)', ['start()']);
  },

  async leave() {
    if (this._leaving) return;
    this._leaving = true; this._on = false; this._mt++;
    this._stopDemo(); Ticker.stop();
    const clean = this._eq();
    if (!clean && this._snap) { Settings.current = Object.assign({}, this._snap); Settings.apply(); }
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
  _cleanup() { Ticker.stop(); Fog.unmount(); this._unTips();
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._vis) { document.removeEventListener('visibilitychange', this._vis); this._vis = null; }
    if (this._dT) { clearTimeout(this._dT); this._dT = null; }
    if (this._mwatch) { clearInterval(this._mwatch); this._mwatch = null; }
    this._mus = null; this._saveBtn = null; this._backBtn = null; this._lay = null;
    Lens.destroy(); },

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
    try { const s = e.play(MUSIC_ID, { type: 'music', loop: true, loopEndOffset: 0, volume: 1,
        offset: off || 0, dolby: Settings.current.audioMode === 'dolby' });
      if (!s) { this._mretry = true; return; }
      this._mus = s; this._forceLoop(s); this._mretry = false; } catch (x) { this._mretry = true; } },
  _ensureLoop() { const e = window.SoundsEngine; if (!e || !this._on || !this._leaving && this._on) {} 
    if (!e || !this._on || this._leaving) return;
    if (!this._mus) { this._again(0); return; }
    if (this._mus.loop !== true) this._forceLoop(this._mus); },
  async _startMusic() {
    const e = window.SoundsEngine; if (!e) return;
    this._stopOtherMusic();                              // ★ меню молчит ★
    if (this._mus) return;
    const tok = ++this._mt; this._ensureBuf(e);
    for (let i = 0; i < 600 && this._on; i++) { if (e.loadedBuffers[MUSIC_ID]) break; await new Promise(r => setTimeout(r, 80)); }
    if (tok !== this._mt || !this._on) return;
    if (!e.loadedBuffers[MUSIC_ID]) { this._mretry = true; return; }
    try { e.setDolbyIntensity(100); e.setMasterVolume('music', 0);
      this._again(0); this._fade('music', this._mT(), 700);
      if (this._mwatch) clearInterval(this._mwatch);
      this._mwatch = setInterval(() => this._ensureLoop(), 1200);
      L('music-start', 'музыка настроек: бесконечный цикл', ['_forceLoop()']);
    } catch (x) { L('music-start', 'ошибка музыки', ['_startMusic()'], x, 'error'); }
  },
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
    const m = Settings.current.audioMode; try { e.setAudioMode(m === 'dolby' ? 'surround' : m); } catch (x) {} },
  _bright() { const v = this._lv; const eff = v.minBrightness + (v.brightness / 150) * (150 - v.minBrightness);
    document.body.style.filter = 'brightness(' + (eff / 100).toFixed(4) + ')'; },

  _pressFX(host) {
    host.addEventListener('pointerdown', e => {
      this._retryMusic();
      const el = e.target.closest('.g-btn'); if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--gx', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
      el.classList.add('pressed');
      el.classList.remove('rip'); void el.offsetWidth; el.classList.add('rip');
      this._buzz(6, el);
    }, true);
    const up = e => { const el = e.target?.closest?.('.g-btn'); if (el) el.classList.remove('pressed'); };
    host.addEventListener('pointerup', up, true);
    host.addEventListener('pointercancel', up, true);
    host.addEventListener('pointerleave', up, true);
  },
  _glassAll() {
    if (!this._lay) return;
    try {
      this._lay.querySelectorAll('.g-btn').forEach(b => {
        const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return;
        if (r.width > 280) { const v = 'blur(18px) saturate(1.7) brightness(1.1)';
          b.style.backdropFilter = v; b.style.webkitBackdropFilter = v; return; }
        Lens.apply(b, r.width, r.height, { scale: 16, sat: 1.3, br: 1.16 });
      });
      this._lay.querySelectorAll('.knob').forEach(k =>
        Lens.apply(k, KN_W * GROW, KN_H * GROW, { scale: 22, sat: 1.32, br: 1.18 }));
      this._lay.querySelectorAll('.seg-thumb').forEach(t => { const r = t.getBoundingClientRect();
        if (r.width > 8) Lens.apply(t, r.width, r.height, { scale: 18, sat: 1.28, br: 1.15 }); });
      const pill = document.getElementById('tabpill');
      if (pill) { const r = pill.getBoundingClientRect();
        if (r.width > 8) Lens.apply(pill, r.width, r.height, { scale: 26, sat: 1.32, br: 1.16 }); }
    } catch (e) { L('glass-all', 'ошибка навешивания стекла', ['_glassAll()'], e, 'warn'); }
  },

  _tooltips(host) { this._unTips();
    const h = e => { const i = e.target.closest('.tip-icon'); if (e.type !== 'click') return;
      if (i) { e.preventDefault(); e.stopPropagation(); this._snd('click');
        if (this._tip?.classList.contains('show')) this._hideTip(); else this._showTip(i); }
      else if (this._tip && !this._tip.contains(e.target)) this._hideTip(); };
    host.addEventListener('click', h, true); this._tipH = h; this._tipHost = host; },
  _unTips() { if (this._tipHost && this._tipH) this._tipHost.removeEventListener('click', this._tipH, true);
    this._hideTip(); this._tipH = null; this._tipHost = null; },
  _showTip(i) { const t = i.closest('[data-tooltip]')?.dataset.tooltip; if (!t) return;
    this._hideTip();
    const el = document.createElement('div'); el.className = 'wm-tooltip'; el.textContent = t;
    document.body.appendChild(el); this._tip = el;
    requestAnimationFrame(() => { if (!el.isConnected) return;
      const r = i.getBoundingClientRect(), b = el.getBoundingClientRect();
      el.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)) + 'px';
      el.style.top = Math.max(8, r.top - b.height - 8) + 'px'; el.classList.add('show'); }); },
  _hideTip() { if (this._tip) { this._tip.remove(); this._tip = null; } },

  // ---------- каркас ----------
  _shell(box) {
    box.innerHTML = `
      <div class="settings-layout">
        <div class="veil" aria-hidden="true"></div>
        <header class="top">
          <button id="btn-back" class="g-btn ghost"><span class="g-face">Назад</span><span class="b-rip"></span></button>
          <div class="top-title">Настройки</div>
          <button id="btn-save" class="g-btn primary save"><span class="g-face">Сохранить</span><span class="b-rip"></span></button>
        </header>
        <div class="pages" id="pages"></div>
        <nav class="tabbar-wrap">
          <div class="tabbar" id="tabbar" role="tablist">
            ${TABS.map(t => `<button class="tab ${this.currentTab === t.id ? 'on' : ''}" role="tab"
              aria-selected="${this.currentTab === t.id}" tabindex="${this.currentTab === t.id ? 0 : -1}" data-cat="${esc(t.id)}">
              <svg class="tab-ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[t.icon]}</svg>
              <span class="tab-lbl">${esc(t.label)}</span></button>`).join('')}
            <div class="tabpill" id="tabpill" aria-hidden="true"><span class="rim"></span><span class="spec"></span></div>
          </div>
        </nav>
        <style>${this._css()}</style>
      </div>`;

    const pages = box.querySelector('#pages');
    TABS.forEach((t, i) => {
      const p = document.createElement('div');
      p.className = 'page'; p.dataset.idx = i;
      const mir = document.createElement('canvas');
      mir.className = 'page-fog'; mir.setAttribute('aria-hidden', 'true');
      p.appendChild(mir);
      this._fill(p, t.id);
      pages.appendChild(p); this._pages.push(p);
      const m = { cv: mir, ctx: mir.getContext('2d'), vis: i === 0 };
      mir._m = m; Fog.mirrors.push(m);
    });

    // ★ ЛОКАЛЬНЫЕ ссылки — больше никакого null ★
    const backBtn = box.querySelector('#btn-back');
    const saveBtn = box.querySelector('#btn-save');
    this._backBtn = backBtn; this._saveBtn = saveBtn;

    this._pressFX(box);

    backBtn.onclick = async () => {
      if (this._dlg || this._leaving) return;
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
        this._bright(); }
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
  },
  async _exit() {
    const mp = import('./menu.js').catch(e => { L('back', 'menu.js не загружен', ["import('./menu.js')"], e, 'error');
      if (window.WError) WError.blockLoad('menu.js', e); return null; });
    await this.leave();
    const mod = await mp; if (mod?.Menu) await mod.Menu.start('menu');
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
      this._hideTip();

      pn.style.visibility = 'hidden';
      pn.style.left = '50%'; pn.style.top = '50%';
      pn.style.transform = 'translate(-50%,-50%)';
      const fr = pn.getBoundingClientRect();
      pn.style.transform = 'none'; pn.style.visibility = '';

      const ar = anchor ? anchor.getBoundingClientRect()
        : { left: fr.left + fr.width / 2 - 48, top: fr.top + fr.height / 2 - 21, width: 96, height: 42 };
      pn.style.left = ar.left + 'px'; pn.style.top = ar.top + 'px';
      pn.style.width = ar.width + 'px'; pn.style.height = ar.height + 'px';
      pn.style.borderRadius = '999px';
      const inner = pn.firstElementChild;
      inner.style.opacity = '0';

      requestAnimationFrame(() => {
        ov.classList.add('show');
        pn.style.transition = 'left .46s cubic-bezier(.22,.9,.24,1),top .46s cubic-bezier(.22,.9,.24,1),' +
          'width .46s cubic-bezier(.22,.9,.24,1),height .46s cubic-bezier(.22,.9,.24,1),border-radius .46s cubic-bezier(.22,.9,.24,1)';
        pn.style.left = fr.left + 'px'; pn.style.top = fr.top + 'px';
        pn.style.width = fr.width + 'px'; pn.style.height = fr.height + 'px';
        pn.style.borderRadius = '30px';
        inner.style.transition = 'opacity .26s ease .18s';
        inner.style.opacity = '1';
        inner.querySelectorAll('.mn-b').forEach((b, i) => {
          b.style.transitionDelay = (180 + i * 50) + 'ms'; b.classList.add('in'); });
        setTimeout(() => this._glassIn(pn), 60);
      });

      let closing = false;
      const close = (id, snd) => {
        if (closing) return; closing = true;
        document.removeEventListener('keydown', onKey);
        if (snd) this._sndF(snd);
        ov.classList.remove('show'); ov.classList.add('out');
        inner.style.transition = 'opacity .12s ease';
        inner.style.opacity = '0';
        inner.querySelectorAll('.mn-b').forEach(b => { b.style.transitionDelay = '0ms'; b.classList.remove('in'); });
        setTimeout(() => {
          pn.style.transition = 'left .32s cubic-bezier(.4,0,.6,1),top .32s cubic-bezier(.4,0,.6,1),' +
            'width .32s cubic-bezier(.4,0,.6,1),height .32s cubic-bezier(.4,0,.6,1),border-radius .32s';
          pn.style.left = ar.left + 'px'; pn.style.top = ar.top + 'px';
          pn.style.width = ar.width + 'px'; pn.style.height = ar.height + 'px';
          pn.style.borderRadius = '999px';
        }, 90);
        this._dlg = false;
        setTimeout(() => { ov.remove(); res(id); }, this._rm ? 120 : 430);
      };
      const onKey = e => {
        if (!ov.isConnected) { document.removeEventListener('keydown', onKey); return; }
        if (e.key === 'Escape') { e.preventDefault(); const c = items.find(x => x.id === 'stay') || items[items.length - 1]; close(c.id, c.snd || 'back'); }
        if (e.key === 'Enter') { e.preventDefault(); const f = items[0]; close(f.id, f.snd || 'select'); }
        if (e.key === 'Tab') { e.preventDefault(); const a = [...pn.querySelectorAll('.mn-b')];
          a[(a.indexOf(document.activeElement) + 1) % a.length].focus(); } };
      document.addEventListener('keydown', onKey);
      pn.querySelectorAll('.mn-b').forEach(b => { b.onclick = () => {
        const it = items[+b.dataset.i]; close(it.id, it.snd || 'select'); }; });
      ov.onclick = e => { if (e.target === ov) { const c = items.find(x => x.id === 'stay') || items[items.length - 1]; close(c.id, 'back'); } };
      requestAnimationFrame(() => pn.querySelector('.mn-b')?.focus());
    });
  },
  _glassIn(root) { try { root.querySelectorAll('.g-btn').forEach(b => { const r = b.getBoundingClientRect();
    if (r.width > 8) Lens.apply(b, r.width, r.height, { scale: 15, sat: 1.28, br: 1.15 }); }); } catch (e) {} },

  _tap(cat) { const i = TABS.findIndex(t => t.id === cat); if (i < 0) return;
    const tb = this._tab;
    if (Math.abs(tb.v) > 40) tb.brake = performance.now() + BRAKE_MS;
    tb.target = tb.centers[i]; tb._set = false;
    this._commit(i); this._buzz(this._vib ? 8 : 6); },
  _commit(i) { const cat = TABS[i].id; if (cat === this.currentTab) return;
    this.currentTab = cat; this.activeCategory = cat;
    this._lay?.querySelectorAll('.tab').forEach(b => { const on = b.dataset.cat === cat;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    requestAnimationFrame(() => this._glassAll()); },
  _rebuild(i) { const p = this._pages[i]; if (!p) return;
    const mir = p.querySelector('.page-fog');
    p.innerHTML = ''; if (mir) p.appendChild(mir);
    this._fill(p, TABS[i].id);
    this._ctl.forEach((c, el) => { if (!el.isConnected) this._ctl.delete(el); });
    this._seg.forEach((c, el) => { if (!el.isConnected) this._seg.delete(el); });
    this._vw = document.getElementById('pages')?.clientWidth || innerWidth;
    requestAnimationFrame(() => this._glassAll()); },
  _fill(p, cat) { p.setAttribute('role', 'tabpanel');
    if (cat === 'audio') this._pAudio(p);
    else if (cat === 'brightness') this._pBright(p);
    else if (cat === 'graphics') this._pGraph(p);
    else this._pSys(p); },

  _head(label, valId, val, tip) {
    return `<div class="row-head"><span class="row-title">${esc(label)}</span>
      <span class="row-right">${valId ? `<b id="val-${esc(valId)}">${esc(val)}</b>` : ''}${tip ? '<span class="tip-icon">?</span>' : ''}</span></div>`;
  },
  _slider(id, label, min, max, val, tip) {
    return `<section class="card" ${tip ? `data-tooltip="${esc(TIPS[tip])}"` : ''}>
      ${this._head(label, id, val, tip)}
      <div class="line" id="set-${esc(id)}" data-key="${esc(id)}" data-cont="1" data-min="${min}" data-max="${max}" data-val="${esc(val)}" tabindex="0">
        <span class="rail"></span><span class="fill"></span>
        <span class="knob"><span class="rim"></span><span class="spec"></span><span class="ripple"></span></span>
      </div></section>`;
  },
  _ticks(id, label, opts, cur, tip) {
    const idx = Math.max(0, opts.findIndex(o => o[0] === cur)), n = opts.length;
    return `<section class="card" ${tip ? `data-tooltip="${esc(TIPS[tip])}"` : ''}>
      ${this._head(label, null, null, tip)}
      <div class="line ticks" id="set-${esc(id)}" data-key="${esc(id)}" data-idx="${idx}" tabindex="0">
        <span class="rail"></span><span class="fill"></span>
        ${opts.map(([v, t], i) => `<button type="button" class="tick ${i === idx ? 'on' : ''}" data-i="${i}" data-val="${esc(v)}"
          style="--t:${n > 1 ? i / (n - 1) : .5}" role="radio" aria-checked="${i === idx}">
          <span class="tick-lbl">${esc(t)}</span><span class="tick-dot"></span></button>`).join('')}
        <span class="knob"><span class="rim"></span><span class="spec"></span><span class="ripple"></span></span>
      </div></section>`;
  },
  _segment(id, label, opts, cur, tip) {
    const idx = Math.max(0, opts.findIndex(o => o[0] === cur)), n = opts.length;
    return `<section class="card" ${tip ? `data-tooltip="${esc(TIPS[tip])}"` : ''}>
      ${this._head(label, null, null, tip)}
      <div class="seg" id="seg-${esc(id)}" data-key="${esc(id)}" data-idx="${idx}" role="radiogroup" tabindex="0">
        <span class="seg-thumb" aria-hidden="true"><span class="rim"></span><span class="spec"></span></span>
        ${opts.map(([v, t], i) => `<button type="button" class="seg-item ${i === idx ? 'on' : ''}" data-i="${i}" data-val="${esc(v)}"
          role="radio" aria-checked="${i === idx}">${esc(t)}</button>`).join('')}
      </div></section>`;
  },
  _recBtn() { return `<div class="rec-wrap"><button id="btn-rec" class="g-btn ghost recbtn"><span class="g-face">Рекомендуемые значения</span><span class="b-rip"></span></button></div>`; },

  _bindLine(page, id, key, o = {}) {
    const line = page.querySelector('#set-' + id); if (!line) return;
    const ticks = [...line.querySelectorAll('.tick')], n = ticks.length;
    const cont = line.dataset.cont === '1';
    const lab = page.querySelector('#val-' + id);
    const pg = line.closest('.page');
    const cy = cont ? CY_SL : CY_TK;
    const c = { el: line, n, cont, key, lab, ticks, cy, pageIdx: pg ? +pg.dataset.idx : -1,
      knob: line.querySelector('.knob'), fill: line.querySelector('.fill'),
      cMin: cont ? +line.dataset.min : 0, cMax: cont ? +line.dataset.max : 150,
      idx: +line.dataset.idx || 0,
      x: 0, v: 0, target: 0, vS: 0, f: 0, fS: 0, hold: 0, brake: 0,
      over: 0, comp: 0, side: 0, drag: false, grab: false, moved: false,
      downT: 0, downX: 0, lastTick: -1, pathAcc: 0, lastVib: 0, touchF: 0, touched: false, _wv: false,
      startV: null, changed: false, lastV: null, _set: false,
      min: 0, max: 0, pos: [], rectL: 0, measured: false,
      _css: '', _fw: -1, _f: -1, _c: -1, onLive: o.onLive, onRelease: o.onRelease };
    this._ctl.set(line, c);
    c.valAt = x => Math.round(c.cMin + (clamp(x, c.min, c.max) - c.min) / ((c.max - c.min) || 1) * (c.cMax - c.cMin));
    c.measure = () => { const r = line.getBoundingClientRect();
      c.rectL = r.left; c.min = PAD; c.max = Math.max(c.min + 10, r.width - PAD);
      if (!cont) c.pos = ticks.map((_, i) => c.min + (c.max - c.min) * (n > 1 ? i / (n - 1) : .5));
      if (!c.measured) { if (cont) { const v0 = +line.dataset.val || c.cMin; c.lastV = v0;
          c.x = c.target = c.min + (c.max - c.min) * ((v0 - c.cMin) / ((c.cMax - c.cMin) || 1));
          if (lab) lab.textContent = v0; } else c.x = c.target = c.pos[c.idx];
        c.measured = true; }
      c._set = false; };
    c.measure(); this._tf(line, c);

    line.addEventListener('pointerdown', e => {
      if (!this._on) return; this._retryMusic();
      try { line.setPointerCapture(e.pointerId); } catch (x) {}
      c.measure();
      const x = e.clientX - c.rectL;
      c.touched = true; c._set = false; c.downT = performance.now(); c.downX = x; c.moved = false; c.changed = false;
      c.f = this._force(e, c); c.startV = cont ? c.lastV : c.idx;
      c.grab = Math.abs(x - c.x) < KN_HW * GROW + 8;
      if (Math.abs(c.v) > 40) c.brake = performance.now() + BRAKE_MS;
      if (c.knob) { c.knob.style.setProperty('--rx', clamp(x - c.x + KN_HW, 0, KN_W) + 'px');
        c.knob.classList.remove('rip'); void c.knob.offsetWidth; c.knob.classList.add('rip'); }
      this._buzz(this._vib ? Math.round(4 + c.f * 8) : 5, c.knob);
      if (!c.grab) { if (cont) { c.target = clamp(x, c.min, c.max); c.over = 0; this._live(c); }
        else { const i = clamp(Math.round((x - c.min) / ((c.max - c.min) / (n - 1 || 1))), 0, n - 1);
          c.target = c.pos[i]; this._setTick(c, i); } }
    });
    line.addEventListener('pointermove', e => {
      if (!c.downT) return;
      const x = e.clientX - c.rectL;
      c.f = this._force(e, c);
      if (!c.moved && Math.abs(x - c.downX) > 4) c.moved = true;
      if (!c.moved || !c.grab) return;
      c.drag = true; c.brake = 0; c._set = false;
      if (x < c.min) { c.over = c.min - x; c.side = -1; c.target = c.min - fwp(fp(c.over)); }
      else if (x > c.max) { c.over = x - c.max; c.side = 1; c.target = c.max + fwp(fp(c.over)); }
      else { c.over = 0; c.side = 0; c.target = x; }
      if (cont) this._live(c);
      else { const i = clamp(Math.round((clamp(x, c.min, c.max) - c.min) / ((c.max - c.min) / (n - 1 || 1))), 0, n - 1);
        if (c.lastTick === -1) c.lastTick = i;
        if (i !== c.lastTick) { c.lastTick = i; this._buzz(4); } }
    }, { passive: true });
    const up = e => { if (!c.downT) return;
      const wasDrag = c.moved && c.grab;
      c.downT = 0; c.drag = false; c.lastTick = -1; c.f = 0; c.over = 0; c.side = 0; c._set = false;
      try { line.releasePointerCapture(e.pointerId); } catch (x) {}
      c.target = clamp(c.target, c.min, c.max);
      if (wasDrag && !cont) { const i = clamp(Math.round((clamp(c.x, c.min, c.max) - c.min) / ((c.max - c.min) / (n - 1 || 1))), 0, n - 1);
        c.target = c.pos[i]; this._setTick(c, i); }
      this._release(c); };
    line.addEventListener('pointerup', up); line.addEventListener('pointercancel', up);
    ticks.forEach((b, i) => { b.onclick = e => { e.stopPropagation();
      c.touched = true; c._set = false;
      if (Math.abs(c.v) > 40) c.brake = performance.now() + BRAKE_MS;
      c.target = c.pos[i]; c.over = 0;
      if (c.knob) { c.knob.classList.remove('rip'); void c.knob.offsetWidth; c.knob.classList.add('rip'); }
      this._setTick(c, i); this._release(c); }; });
    line.addEventListener('keydown', e => { const st = e.shiftKey ? 10 : 1; let ok = true; c.touched = true; c._set = false;
      if (cont) { const px = (c.max - c.min) / ((c.cMax - c.cMin) || 1) * st;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') c.target = clamp(c.target + px, c.min, c.max);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') c.target = clamp(c.target - px, c.min, c.max);
        else ok = false;
        if (ok) { c.changed = true; this._live(c); this._release(c); } }
      else { let i = c.idx;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') i = clamp(i + 1, 0, n - 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') i = clamp(i - 1, 0, n - 1);
        else ok = false;
        if (ok) { c.target = c.pos[i]; this._setTick(c, i); this._release(c); } }
      if (ok) e.preventDefault(); });
    this._draw(c, true);
  },
  _live(c) { const v = c.valAt(c.target); if (v === c.lastV) return;
    c.lastV = v; if (c.lab) c.lab.textContent = v;
    if (c.touched) { if (v !== c.startV) c.changed = true; c.onLive?.(v); this._dirty(); } },
  _setTick(c, i) { if (!c.ticks[i]) return;
    for (let j = 0; j < c.n; j++) { const on = j === i;
      c.ticks[j].classList.toggle('on', on); c.ticks[j].setAttribute('aria-checked', on); }
    if (c.idx !== i) { c.idx = i; c.changed = true; } },
  _release(c) {
    if (c.key === 'audioMode') { const val = c.ticks[c.idx]?.dataset.val; if (!val) return;
      this._demoMode(val); this._buzz(this._vib ? [10, 26, 12] : 10, c.knob);
      if (Settings.current[c.key] !== val) { Settings.set(c.key, val); this._audioMode(); this._dirtyNow(); }
      c.changed = false; return; }
    if (!c.changed) { this._dirty(); return; }
    if (c.cont) { const v = c.valAt(c.target); c.lastV = v;
      if (Settings.current[c.key] !== v) Settings.set(c.key, v); }
    else { const val = c.ticks[c.idx]?.dataset.val;
      if (val && Settings.current[c.key] !== val) { Settings.set(c.key, val); c.onRelease?.(val); } }
    this._dirtyNow();
    this._snd('select');
    this._buzz(this._vib ? [7, 20, 9] : 7, c.knob);
    L('value-change', c.key + ' = ' + Settings.current[c.key], ['Settings.set на release']);
    c.changed = false;
  },

  _bindSeg(page, id, key, o = {}) {
    const seg = page.querySelector('#seg-' + id); if (!seg) return;
    const items = [...seg.querySelectorAll('.seg-item')], n = items.length;
    const pg = seg.closest('.page');
    const c = { el: seg, n, key, items, pageIdx: pg ? +pg.dataset.idx : -1,
      thumb: seg.querySelector('.seg-thumb'), idx: +seg.dataset.idx || 0,
      x: 0, v: 0, target: 0, vS: 0, y: 0, vy: 0, yT: 0,
      f: 0, fS: 0, hold: 0, brake: 0, comp: 0, over: 0, side: 0,
      drag: false, moved: false, downT: 0, downX: 0, downIdx: 0,
      pathAcc: 0, lastVib: 0, touchF: 0, _wv: false, _set: false,
      centers: [], segW: 0, w: 0, h: 0, rect: null, measured: false,
      _css: '', _f: -1, _c: -1, onRelease: o.onRelease };
    this._seg.set(seg, c);
    c.measure = () => { const r = seg.getBoundingClientRect();
      c.rect = r; c.w = r.width / n - 6; c.h = r.height - 6; c.segW = r.width / n;
      c.centers = items.map((_, i) => c.segW * (i + .5));
      if (c.thumb) { c.thumb.style.width = c.w + 'px'; c.thumb.style.height = c.h + 'px';
        Lens.apply(c.thumb, c.w, c.h, { scale: 18, sat: 1.28, br: 1.15 }); }
      if (!c.measured) { c.x = c.target = c.centers[c.idx]; c.measured = true; }
      c._set = false; };
    c.measure(); this._tf(seg, c);
    seg.addEventListener('pointerdown', e => { if (!this._on) return; this._retryMusic();
      try { seg.setPointerCapture(e.pointerId); } catch (x) {}
      c.measure();
      const x = e.clientX - c.rect.left;
      c.downT = performance.now(); c.downX = x; c.moved = false; c.drag = false; c._set = false;
      c.downIdx = clamp(Math.floor(x / c.segW), 0, n - 1);
      c.f = this._force(e, c);
      if (Math.abs(c.v) > 40) c.brake = performance.now() + BRAKE_MS;
      c.target = c.centers[c.downIdx];
      this._buzz(this._vib ? 6 : 5, c.thumb); });
    seg.addEventListener('pointermove', e => { if (!c.downT || !c.rect) return;
      const x = e.clientX - c.rect.left, y = e.clientY - c.rect.top - c.rect.height / 2;
      c.f = this._force(e, c);
      if (!c.moved && Math.abs(x - c.downX) > 6) c.moved = true;
      if (!c.moved) return;
      c.drag = true; c.brake = 0; c._set = false;
      const a = c.centers[0], b = c.centers[n - 1];
      if (x < a) { c.over = a - x; c.side = -1; c.target = a - fwp(fp(c.over)); }
      else if (x > b) { c.over = x - b; c.side = 1; c.target = b + fwp(fp(c.over)); }
      else { c.over = 0; c.side = 0; c.target = x; }
      c.yT = clamp(y * .12, -SY, SY);
      const i = clamp(Math.floor(clamp(x, 0, c.rect.width - 1) / c.segW), 0, n - 1);
      if (i !== c.idx) { this._setSeg(c, i); this._buzz(4); } }, { passive: true });
    const up = e => { if (!c.downT) return;
      const wasDrag = c.moved, di = c.downIdx;
      c.downT = 0; c.drag = false; c.f = 0; c.over = 0; c.yT = 0; c.side = 0; c._set = false;
      try { seg.releasePointerCapture(e.pointerId); } catch (x) {}
      const i = wasDrag ? clamp(Math.round(clamp(c.x, c.centers[0], c.centers[n - 1]) / c.segW - .5), 0, n - 1) : di;
      c.target = c.centers[i]; this._setSeg(c, i); this._segRelease(c); };
    seg.addEventListener('pointerup', up); seg.addEventListener('pointercancel', up);
    items.forEach((b, i) => { b.onclick = e => { e.stopPropagation();
      if (Math.abs(c.v) > 40) c.brake = performance.now() + BRAKE_MS;
      c.target = c.centers[i]; c._set = false; this._setSeg(c, i); this._segRelease(c); }; });
    seg.addEventListener('keydown', e => { let i = c.idx, ok = true;
      if (e.key === 'ArrowRight') i = clamp(i + 1, 0, n - 1);
      else if (e.key === 'ArrowLeft') i = clamp(i - 1, 0, n - 1); else ok = false;
      if (ok) { e.preventDefault(); c.target = c.centers[i]; c._set = false; this._setSeg(c, i); this._segRelease(c); } });
    this._drawSeg(c, true);
  },
  _setSeg(c, i) { for (let j = 0; j < c.n; j++) { const on = j === i;
      c.items[j].classList.toggle('on', on); c.items[j].setAttribute('aria-checked', on); } c.idx = i; },
  _segRelease(c) { const val = c.items[c.idx]?.dataset.val; if (!val) return;
    if (c.key === 'audioMode') this._demoMode(val);
    this._buzz(this._vib ? [8, 22, 10] : 8, c.thumb);
    if (Settings.current[c.key] !== val) {
      Settings.set(c.key, val);
      if (c.key === 'audioMode') this._audioMode();
      c.onRelease?.(val); this._dirtyNow();
      this._snd('select');
      L('segment', c.key + ' = ' + val, ['_segRelease()']); } },

  // ---------- тик ----------
  _tick(dt, now) {
    if (!this._on) { Ticker.stop(); return; }
    const act = TABS.findIndex(t => t.id === this.currentTab);
    this._ctl.forEach(c => {
      if (!c.el.isConnected || c.pageIdx !== act) return;
      if (!c.measured) c.measure();
      if (c._set) return;
      const brk = !c.drag && now < c.brake, s = c.drag ? SPR_D : SPR;
      const [nx, nv] = spr(c.x, c.v, brk ? c.x : c.target, brk ? 86 : s.k, brk ? BRAKE_C : s.c, dt);
      c.x = nx; c.v = nv; c.vS = sm(c.vS, c.v, dt, VSM);
      const p = fp(c.over);
      c.comp = sm(c.comp, fc(p), dt, C_SM); c.fS = sm(c.fS, c.f, dt, F_SM);
      c.hold = sm(c.hold, c.downT ? 1 : 0, dt, 13);
      c.x = clamp(c.x, c.min - W_PUSH, c.max + W_PUSH);
      this._hapt(c, dt); this._draw(c);
      if (!c.downT && Math.abs(c.v) < .05 && Math.abs(c.x - c.target) < .05 && c.comp < .002 && c.fS < .002) {
        c.x = c.target; c.v = 0; c.vS = 0; c.comp = 0; c.fS = 0; c.hold = 0;
        this._draw(c, true); c._set = true; }
    });
    this._seg.forEach(c => {
      if (!c.el.isConnected || c.pageIdx !== act) return;
      if (!c.measured) c.measure();
      if (c._set) return;
      const brk = !c.drag && now < c.brake;
      const ad = adapt(TK_K, 1, c.target - c.x, TK_REF, .9);
      const [nx, nv] = spr(c.x, c.v, brk ? c.x : c.target, brk ? 90 : (c.drag ? SPR_D.k : ad.k),
        brk ? BRAKE_C : (c.drag ? SPR_D.c : ad.c), dt);
      c.x = nx; c.v = nv; c.vS = sm(c.vS, c.v, dt, VSM);
      if (!c.drag && c.y) { const t = Math.min(1, Math.abs(c.y) / SY); c.vy += -Math.sign(c.y) * t * t * TENS * dt; }
      const [ny, nvy] = spr(c.y, c.vy, c.drag ? c.yT : 0, SPR.k, SPR.c, dt);
      c.y = clamp(ny, -SY * 1.6, SY * 1.6); c.vy = nvy;
      const p = fp(c.over);
      c.comp = sm(c.comp, fc(p), dt, C_SM); c.fS = sm(c.fS, c.f, dt, F_SM);
      c.hold = sm(c.hold, c.downT ? 1 : 0, dt, 13);
      this._hapt(c, dt); this._drawSeg(c);
      if (!c.downT && Math.abs(c.v) < .05 && Math.abs(c.x - c.target) < .05 && Math.abs(c.y) < .1 && c.comp < .002 && c.fS < .002) {
        c.x = c.target; c.y = 0; c.v = 0; c.vy = 0; c.comp = 0; c.fS = 0; c.hold = 0;
        this._drawSeg(c, true); c._set = true; }
    });
    const tb = this._tab;
    if (tb.centers.length && !tb._set) {
      const brk = !tb.drag && now < tb.brake;
      const ad = adapt(TK_K, TK_Z, tb.target - tb.x, TK_REF, TK_BOOST);
      const [nx, nv] = spr(tb.x, tb.v, brk ? tb.x : tb.target, brk ? 92 : (tb.drag ? SPR_D.k : ad.k),
        brk ? BRAKE_C : (tb.drag ? SPR_D.c : ad.c), dt);
      tb.x = nx; tb.v = nv; tb.vS = sm(tb.vS, tb.v, dt, VSM);
      tb.fS = sm(tb.fS, tb.f, dt, F_SM); tb.hold = sm(tb.hold, tb.downT ? 1 : 0, dt, 13);
      const raw = clamp((tb.x - tb.centers[0]) / tb.segW, 0, TABS.length - 1);
      const pa = adapt(PG_K, 1, raw - this._px, 1.6, .9);
      const z = Math.max(PG_ZM, PG_Z0 - Math.min(Math.abs(tb.vS) / PG_VREF, PG_Z0 - PG_ZM));
      const [px, pv] = sprZ(this._px, this._pv, raw, pa.k, 2 * z * Math.sqrt(pa.k), dt);
      this._px = px; this._pv = pv;
      this._drawTab();
      const settled = !tb.downT && Math.abs(tb.v) < .05 && Math.abs(tb.x - tb.target) < .05 &&
        Math.abs(this._pv) < .005 && Math.abs(this._px - raw) < .002 && tb.fS < .002 && tb.hold < .002;
      if (settled) { tb.x = tb.target; tb.v = 0; tb.vS = 0; tb.fS = 0; tb.hold = 0;
        this._px = Math.round(this._px); this._pv = 0;
        this._drawTab(true); tb._set = true; }
    }
  },
  _draw(c, force) {
    const k = c.knob; if (!k) return;
    const sp = Math.abs(c.vS), st = this._rm ? 0 : Math.min(sp / ST_DIV, ST_MAX);
    const grow = 1 + (GROW - 1) * c.hold;
    let sx = (1 + st) * (1 - c.comp) * grow;
    let sy = (1 / Math.pow(Math.max(.5, 1 + st), VOL_P)) * (1 + c.comp * .76) * grow;
    const d = c.fS * DEP; sx *= (1 - d * .24); sy *= (1 - d * .8);
    const sk = this._rm ? 0 : clamp(-c.vS / 1050, -SKEW, SKEW);
    const css = `translate3d(${c.x.toFixed(2)}px,${c.cy}px,0) translate(-50%,-50%) skewX(${sk.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (force || css !== c._css) { k.style.transform = css; c._css = css; }
    if (force || Math.abs(c._f - c.fS) > .02) {
      k.style.setProperty('--depth', c.fS.toFixed(3));
      k.style.setProperty('--lift', ((1 - c.fS) * LIFT).toFixed(2) + 'px'); c._f = c.fS; }
    if (force || Math.abs(c._c - c.comp) > .015) {
      k.style.setProperty('--comp', c.comp.toFixed(3));
      k.style.setProperty('--compdir', c.side || 1); c._c = c.comp; }
    const w = Math.max(0, clamp(c.x, c.min, c.max) - c.min);
    if (c.fill && (force || Math.abs(w - c._fw) > .6)) { c.fill.style.width = w.toFixed(1) + 'px'; c._fw = w; }
    if (c.cont && c.drag) { const v = c.valAt(c.x);
      if (v !== c.lastV) { c.lastV = v; if (c.lab) c.lab.textContent = v;
        if (c.touched) { if (v !== c.startV) c.changed = true; c.onLive?.(v); } } }
  },
  _drawSeg(c, force) {
    const t = c.thumb; if (!t) return;
    const sp = Math.abs(c.vS), st = this._rm ? 0 : Math.min(sp / ST_DIV, ST_MAX * .8);
    let sx = (1 + st) * (1 - c.comp), sy = (1 / Math.pow(Math.max(.5, 1 + st), VOL_P)) * (1 + c.comp * .7);
    sx *= (1 - c.fS * DEP * .2); sy *= (1 - c.fS * DEP * .7);
    const wy = Math.min(1, Math.max(0, Math.abs(c.y) - SY) / SY);
    sy *= (1 - wy * .14); sx *= (1 + wy * .08);
    const sk = this._rm ? 0 : clamp(-c.vS / 1200, -SKEW * .6, SKEW * .6);
    const css = `translate3d(${c.x.toFixed(2)}px,${c.y.toFixed(2)}px,0) translate(-50%,-50%) skewX(${sk.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (force || css !== c._css) { t.style.transform = css; c._css = css; }
    if (force || Math.abs(c._f - c.fS) > .02) { t.style.setProperty('--depth', c.fS.toFixed(3)); c._f = c.fS; }
    if (force || Math.abs(c._c - c.comp) > .015) {
      t.style.setProperty('--comp', c.comp.toFixed(3));
      t.style.setProperty('--compdir', c.side || 1); c._c = c.comp; }
  },

  _initTab() { const bar = document.getElementById('tabbar'); if (!bar) return;
    this._vw = document.getElementById('pages')?.clientWidth || innerWidth;
    this._measureTab();
    const i = TABS.findIndex(t => t.id === this.currentTab);
    this._tab.x = this._tab.target = this._tab.centers[i];
    this._px = i; this._pv = 0; this._shown = -1;
    this._drawTab(true);
    const onR = () => { this._tab.rect = null; Fog.box = null;
      this._vw = document.getElementById('pages')?.clientWidth || innerWidth;
      this._measureTab();
      const j = TABS.findIndex(t => t.id === this.currentTab);
      this._tab.x = this._tab.target = this._tab.centers[j];
      this._tab.v = 0; this._tab._css = ''; this._tab._set = false;
      this._px = j; this._pv = 0; this._shown = -1; this._drawTab(true);
      this._ctl.forEach(c => { if (!c.el.isConnected) return;
        c.measured = false; c.measure();
        if (!c.cont) c.x = c.target = c.pos[c.idx];
        else c.x = c.target = c.min + (c.max - c.min) * (((c.lastV ?? c.cMin) - c.cMin) / ((c.cMax - c.cMin) || 1));
        c._css = ''; c._fw = -1; this._draw(c, true); });
      this._seg.forEach(c => { if (!c.el.isConnected) return;
        c.measured = false; c.measure(); c.x = c.target = c.centers[c.idx];
        c._css = ''; this._drawSeg(c, true); });
      this._glassAll(); };
    if ('ResizeObserver' in window) { this._ro = new ResizeObserver(onR); this._ro.observe(bar); }
    else window.addEventListener('resize', onR); },
  _measureTab() { const bar = document.getElementById('tabbar'), pill = document.getElementById('tabpill');
    if (!bar || !pill) return;
    const r = bar.getBoundingClientRect(), tb = this._tab;
    tb.rect = r; tb.segW = (r.width - tb.pad * 2) / TABS.length;
    tb.centers = TABS.map((_, i) => tb.pad + tb.segW * (i + .5));
    const w = tb.segW - 8, h = r.height - 12;
    pill.style.width = w + 'px'; pill.style.height = h + 'px'; tb.halfW = w / 2;
    Lens.apply(pill, w, h, { scale: 26, sat: 1.32, br: 1.16 }); },
  _tDown(e) { if (!this._on) return; this._retryMusic();
    const bar = document.getElementById('tabbar');
    try { bar.setPointerCapture(e.pointerId); } catch (x) {}
    this._tab.rect = null; this._measureTab();
    const x = e.clientX - this._tab.rect.left, tb = this._tab;
    tb.drag = false; tb.moved = false; tb.downX = x; tb.downT = performance.now(); tb._set = false;
    tb.downIdx = clamp(Math.floor((x - tb.pad) / tb.segW), 0, TABS.length - 1);
    tb.f = this._force(e, tb);
    if (Math.abs(tb.v) > 40) tb.brake = performance.now() + BRAKE_MS;
    tb.target = tb.centers[tb.downIdx];
    this._buzz(this._vib ? Math.round(4 + tb.f * 7) : 5); },
  _tMove(e) { const tb = this._tab; if (!tb.downT || !tb.rect) return;
    const x = e.clientX - tb.rect.left;
    tb.f = this._force(e, tb);
    if (!tb.moved && Math.abs(x - tb.downX) > 6) tb.moved = true;
    if (!tb.moved) return;
    tb.drag = true; tb.brake = 0; tb._set = false;
    const a = tb.centers[0], b = tb.centers[TABS.length - 1];
    tb.target = clamp(x, a - W_PUSH, b + W_PUSH);
    if (this._vib) { tb.pathAcc += Math.abs(x - (tb._lastX ?? x)); tb._lastX = x;
      if (tb.pathAcc > HPX * 1.4) { tb.pathAcc = 0; const n = performance.now();
        if (n - tb.lastVib > 28) { try { navigator.vibrate(Math.round(3 + tb.f * 5)); } catch (x2) {} tb.lastVib = n; } } }
    const i = clamp(Math.round((clamp(x, a, b) - tb.pad) / tb.segW - .5), 0, TABS.length - 1);
    if (TABS[i].id !== this.currentTab) this._commit(i); },
  _tUp(e) { const tb = this._tab; if (!tb.downT) return;
    const wasDrag = tb.moved, di = tb.downIdx;
    tb.downT = 0; tb.drag = false; tb.f = 0; tb._lastX = null; tb._set = false;
    try { document.getElementById('tabbar').releasePointerCapture(e.pointerId); } catch (x) {}
    const a = tb.centers[0], b = tb.centers[TABS.length - 1];
    const i = wasDrag ? clamp(Math.round((clamp(tb.x, a, b) - tb.pad) / tb.segW - .5), 0, TABS.length - 1) : di;
    tb.target = tb.centers[i]; this._commit(i); },
  _tCancel() { const tb = this._tab; tb.downT = 0; tb.drag = false; tb.f = 0; tb._lastX = null; tb._set = false;
    tb.target = tb.centers[TABS.findIndex(t => t.id === this.currentTab)]; },
  _drawTab(force) {
    const pill = document.getElementById('tabpill'); if (!pill) return;
    const tb = this._tab, sp = Math.abs(tb.vS);
    const st = this._rm ? 0 : Math.min(sp / ST_DIV, ST_MAX * .85);
    let sx = 1 + st, sy = 1 / Math.pow(Math.max(.5, 1 + st), VOL_P);
    sx *= (1 - tb.fS * DEP * .2); sy *= (1 - tb.fS * DEP * .7);
    const sk = this._rm ? 0 : clamp(-tb.vS / 1200, -SKEW * .6, SKEW * .6);
    const css = `translate3d(${tb.x.toFixed(2)}px,0,0) translate(-50%,-50%) skewX(${sk.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if (force || css !== tb._css) { pill.style.transform = css; tb._css = css; }
    if (force || Math.abs(tb._f - tb.fS) > .02) { pill.style.setProperty('--depth', tb.fS.toFixed(3)); tb._f = tb.fS; }
    const sh = Math.round(this._px);
    for (let i = 0; i < this._pages.length; i++) {
      const p = this._pages[i], off = i - this._px, ao = Math.abs(off);
      const vis = ao < 1.02;
      const m = p.querySelector('.page-fog')?._m; if (m) m.vis = vis;
      const vv = vis ? 'visible' : 'hidden';
      if (p.style.visibility !== vv) p.style.visibility = vv;
      if (!vis) continue;
      const tr = ao < .0015 ? 'none' : `translate3d(${(off * 100).toFixed(3)}%,0,0)`;
      if (p.style.transform !== tr) p.style.transform = tr;
      const op = ao < .0015 ? '1' : String(clamp(1 - ao * .5, 0, 1));
      if (p.style.opacity !== op) p.style.opacity = op;
      const zi = i === sh ? '2' : '1';
      if (p.style.zIndex !== zi) p.style.zIndex = zi;
    }
    this._shown = sh;
  },

  // ---------- страницы ----------
  _pAudio(p) { const c = Settings.current;
    p.insertAdjacentHTML('beforeend', `<div class="hint">Режим и громкость</div>
      ${this._segment('audioMode', 'Режим звука', [['mono', 'Моно'], ['stereo', 'Стерео'], ['dolby', 'Dolby']], c.audioMode, 'audioMode')}
      ${this._slider('masterVol', 'Общая громкость', 0, 150, c.masterVolume, 'masterVol')}
      ${this._slider('effectsVol', 'Громкость эффектов', 0, 150, c.effectsVolume, 'effectsVol')}
      ${this._recBtn()}`);
    this._bindSeg(p, 'audioMode', 'audioMode');
    this._bindLine(p, 'masterVol', 'masterVolume', { onLive: v => this._fade('music', BASE * this._lin(v), 40) });
    this._bindLine(p, 'effectsVol', 'effectsVolume', { onLive: v => this._fade('effects', BASE * this._lin(v), 40) });
    this._rec(p, 'audio', 'Сброс звука', 'Вернуть рекомендуемые настройки звука?'); },
  _pBright(p) { const c = Settings.current;
    this._lv.brightness = c.brightness; this._lv.minBrightness = c.minBrightness;
    p.insertAdjacentHTML('beforeend', `<div class="hint">Экран и видимость</div>
      ${this._slider('brightness', 'Яркость', 0, 150, c.brightness, 'brightness')}
      ${this._slider('minBrightness', 'Минимальная яркость', 0, 50, c.minBrightness, 'minBrightness')}
      ${this._recBtn()}`);
    this._bindLine(p, 'brightness', 'brightness', { onLive: v => { this._lv.brightness = v; this._bright(); } });
    this._bindLine(p, 'minBrightness', 'minBrightness', { onLive: v => { this._lv.minBrightness = v; this._bright(); } });
    this._rec(p, 'brightness', 'Сброс яркости', 'Вернуть рекомендуемые настройки яркости?'); },
  _pGraph(p) { const c = Settings.current;
    p.insertAdjacentHTML('beforeend', `<div class="hint">Качество картинки</div>
      ${this._ticks('shadows', 'Тени', [['ultra', 'Ультра'], ['high', 'Высокие'], ['medium', 'Средние'], ['low', 'Низкие'], ['simple', 'Простые'], ['off', 'Выкл']], c.shadows, 'shadows')}
      ${this._segment('realisticLight', 'Реалистичный свет', [['ultra', 'Ультра'], ['high', 'Высокий'], ['medium', 'Средний'], ['low', 'Низкий']], c.realisticLight, 'realisticLight')}
      ${this._ticks('render3D', '3D-рендер', [['no_distortion', 'Без искажений'], ['ultra', 'Ультра'], ['high', 'Высокий'], ['medium', 'Средний'], ['low', 'Низкий']], c.render3D, 'render3D')}
      ${this._segment('textureQuality', 'Качество текстур', [['ultra', 'Ультра'], ['high', 'Высокий'], ['medium', 'Средний'], ['low', 'Низкий']], c.textureQuality, 'textureQuality')}
      ${this._segment('drawDistance', 'Дальность прорисовки', [['no_simplification', 'Без упрощ.'], ['far', 'Дальний'], ['near', 'Близкий'], ['close', 'Вплотную']], c.drawDistance, 'drawDistance')}
      ${this._recBtn()}`);
    this._bindLine(p, 'shadows', 'shadows');
    this._bindSeg(p, 'realisticLight', 'realisticLight');
    this._bindLine(p, 'render3D', 'render3D');
    this._bindSeg(p, 'textureQuality', 'textureQuality');
    this._bindSeg(p, 'drawDistance', 'drawDistance');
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
      L('reset-category', 'категория: ' + cat, ['Settings.resetCategory()']); }; },
  _pSys(p) {
    p.insertAdjacentHTML('beforeend', `<div class="hint">Данные и обслуживание</div>
      <section class="card sys">
        <button id="s-reset" class="g-btn danger wide" data-tooltip="${esc(TIPS.resetAll)}"><span class="g-face">Сбросить все настройки</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
        <button id="s-cache" class="g-btn danger wide" data-tooltip="${esc(TIPS.clearCache)}"><span class="g-face">Сбросить кэш медиа и кода</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
      </section>
      <section class="card sys">
        <button id="s-shaders" class="g-btn ghost wide" data-tooltip="${esc(TIPS.clearShaders)}"><span class="g-face">Очистить шейдеры</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
        <button id="s-logs" class="g-btn ghost wide" data-tooltip="${esc(TIPS.saveLogs)}"><span class="g-face">Сохранить логи</span><span class="tip-icon btn-tip">?</span><span class="b-rip"></span></button>
      </section>`);
    p.querySelector('#s-reset').onclick = async e => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title: 'Сброс всех настроек', text: 'Игра перезапустится.', anchor: e.currentTarget, items: [
        { id: 'ok', label: 'Сбросить всё', cls: 'danger', snd: 'wipe' },
        { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r !== 'ok') return;
      Settings.reset(); this._snap = Object.assign({}, Settings.current); this._dirtyNow();
      setTimeout(() => location.reload(), 900); };
    p.querySelector('#s-cache').onclick = async e => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title: 'Очистка кэша', text: 'Медиа и код будут скачаны заново.', anchor: e.currentTarget, items: [
        { id: 'ok', label: 'Очистить', cls: 'danger', snd: 'wipe' },
        { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r !== 'ok') return;
      this._stopMusic(150); this._cleanup();
      const rl = () => { try { localStorage.removeItem('woland_version'); } catch (x) {} location.reload(); };
      setTimeout(rl, 1400);
      try { if (window.caches) { const k = await caches.keys(); await Promise.all(k.map(x => caches.delete(x))); }
        const rg = await navigator.serviceWorker?.getRegistration(); await rg?.update?.(); } catch (x) {}
      try { const q = indexedDB.deleteDatabase('woland_db'); q.onsuccess = q.onerror = q.onblocked = rl; } catch (x) { rl(); } };
    p.querySelector('#s-shaders').onclick = async e => { if (this._dlg) return;
      this._snd('click');
      const r = await this._menu({ title: 'Очистить шейдеры', text: 'Пересоберутся автоматически.', anchor: e.currentTarget, items: [
        { id: 'ok', label: 'Очистить', cls: 'primary', snd: 'wipe' },
        { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
      if (r !== 'ok') return;
      if (window.WShaders?.clearCache) { try { await WShaders.clearCache(); } catch (x) {} } };
    p.querySelector('#s-logs').onclick = async () => { if (this._dlg) return;
      this._snd('click'); await this._logsDlg(); };
  },
  async _logsDlg() {
    if (!window.WLogs) { await this._menu({ title: 'Логи', text: 'Блок логов не загружен.', items: [{ id: 'ok', label: 'OK', cls: 'primary', snd: 'back' }] }); return; }
    const today = new Date().toISOString().slice(0, 10);
    const ov = document.createElement('div'); ov.className = 'm-ov';
    const pn = document.createElement('div'); pn.className = 'm-pn';
    pn.innerHTML = `<div class="m-in"><div class="mn-title">Сохранить логи</div>
      <div class="mn-text">
        <div class="lg-dates"><label>От:<input type="date" id="lg-from" value="${today}"></label>
          <label>До:<input type="date" id="lg-to" value="${today}"></label></div>
        <label class="lg-chk"><input type="checkbox" id="lg-all" checked> За всё время</label>
        <label class="lg-chk"><input type="checkbox" id="lg-err"> Только ошибки</label>
        <div class="lg-n">Записей: <span id="lg-n">…</span></div>
      </div>
      <div class="mn-items">
        <button class="g-btn primary mn-b" id="lg-dl"><span class="g-face">Скачать .txt</span><span class="b-rip"></span></button>
        <button class="g-btn ghost mn-b" id="lg-js"><span class="g-face">Скачать .json</span><span class="b-rip"></span></button>
        <button class="g-btn ghost mn-b" id="lg-no"><span class="g-face">Отмена</span><span class="b-rip"></span></button>
      </div></div>`;
    ov.appendChild(pn); (this._lay || document.body).appendChild(ov);
    this._dlg = true;
    pn.style.visibility = 'hidden'; pn.style.left = '50%'; pn.style.top = '50%';
    pn.style.transform = 'translate(-50%,-50%)';
    const fr = pn.getBoundingClientRect(); pn.style.transform = 'none'; pn.style.visibility = '';
    pn.style.left = fr.left + 'px'; pn.style.top = fr.top + 'px';
    pn.style.width = fr.width + 'px'; pn.style.height = fr.height + 'px';
    pn.style.borderRadius = '30px';
    requestAnimationFrame(() => { ov.classList.add('show');
      pn.firstElementChild.style.opacity = '1';
      pn.querySelectorAll('.mn-b').forEach((b, i) => { b.style.transitionDelay = (i * 50) + 'ms'; b.classList.add('in'); });
      this._glassIn(pn); });
    const opts = () => { const o = {};
      if (!ov.querySelector('#lg-all').checked) { const f = ov.querySelector('#lg-from').value, t = ov.querySelector('#lg-to').value;
        if (f) o.from = f + 'T00:00:00'; if (t) o.to = t + 'T23:59:59'; }
      if (ov.querySelector('#lg-err').checked) o.errorsOnly = true; return o; };
    const upd = async () => { try { const r = await WLogs.queryAsync(opts());
      const e = ov.querySelector('#lg-n'); if (e) e.textContent = r.length; } catch (x) {} };
    ['#lg-from', '#lg-to', '#lg-all', '#lg-err'].forEach(s => ov.querySelector(s).addEventListener('change', upd));
    upd();
    const close = snd => { if (snd) this._sndF(snd);
      ov.classList.remove('show'); ov.classList.add('out');
      pn.firstElementChild.style.opacity = '0';
      pn.querySelectorAll('.mn-b').forEach(b => b.classList.remove('in'));
      this._dlg = false; setTimeout(() => ov.remove(), 260); };
    ov.querySelector('#lg-dl').onclick = async () => { const o = opts(); this._sndF('click');
      await WLogs.saveAsAsync(o, o.errorsOnly ? 'wm.errors.txt' : 'wm.logs.txt'); close(null); };
    ov.querySelector('#lg-js').onclick = async () => { const o = opts(); this._sndF('click');
      if (WLogs.saveJSONAsync) await WLogs.saveJSONAsync(o, o.errorsOnly ? 'wm.errors.json' : 'wm.logs.json'); close(null); };
    ov.querySelector('#lg-no').onclick = () => close('back');
    ov.onclick = e => { if (e.target === ov) close('back'); };
  },

  markChanged() { this._dirty(); },
  async saveSettings() { Settings.save(); this._snap = Object.assign({}, Settings.current); this._dirtyNow(); },

  // ==================== СТИЛИ ====================
  _css() { return `
.settings-layout{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;
  background:#06050b;color:#fff;
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
  -webkit-font-smoothing:antialiased;}
.fog-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;}
.veil{position:absolute;inset:0;z-index:1;pointer-events:none;
  background:radial-gradient(ellipse 130% 85% at 50% -5%,rgba(0,0,0,0) 42%,rgba(4,3,10,.5) 100%),
             linear-gradient(180deg,rgba(6,5,14,.42),rgba(6,5,14,0) 20%,rgba(6,5,14,0) 70%,rgba(6,5,14,.55));}
.settings-layout>*:not(.fog-gl):not(.veil):not(.m-ov):not(#settings-exit-veil){position:relative;z-index:2;}

.top{display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:10px 16px 6px;padding-top:calc(10px + env(safe-area-inset-top));flex-shrink:0;}
.top-title{font-size:19px;font-weight:680;letter-spacing:-.4px;text-shadow:0 2px 16px rgba(0,0,0,.7);}

.g-btn{position:relative;padding:0;height:40px;min-width:96px;border:none;cursor:pointer;
  font-family:inherit;color:#fff;border-radius:999px;overflow:hidden;--gx:50%;--gy:50%;
  background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.30);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.55),inset 0 -1px 2px rgba(255,255,255,.14),0 6px 22px rgba(0,0,0,.45);
  transition:transform .3s cubic-bezier(.22,.9,.24,1),filter .2s ease,opacity .32s ease,box-shadow .24s ease,border-color .24s ease;}
.g-btn::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:1;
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
.g-btn.pressed,.g-btn:active{transform:scale(.93);filter:brightness(1.24);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.7),0 3px 12px rgba(0,0,0,.5);}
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
.page{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;
  padding:2px 0 18px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:11px;
  scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.20) transparent;}
.page::-webkit-scrollbar{width:5px;}
.page::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:3px;}
.page-fog{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;}
.page>*:not(.page-fog){position:relative;z-index:1;flex:0 0 auto;animation:rise .44s cubic-bezier(.22,.9,.24,1) backwards;}
.page>*:nth-child(2){animation-delay:.04s}.page>*:nth-child(3){animation-delay:.08s}
.page>*:nth-child(4){animation-delay:.12s}.page>*:nth-child(5){animation-delay:.16s}
.page>*:nth-child(6){animation-delay:.20s}.page>*:nth-child(7){animation-delay:.24s}
@keyframes rise{from{opacity:0;transform:translateY(14px) scale(.975)}to{opacity:1;transform:none}}
.hint{width:90%;max-width:660px;font-size:11.5px;font-weight:640;letter-spacing:.10em;
  text-transform:uppercase;color:rgba(255,255,255,.38);padding:0 6px;}

.card{width:90%;max-width:660px;padding:10px 16px 7px;border-radius:24px;box-sizing:border-box;
  overflow:visible;position:relative;
  background:linear-gradient(165deg,rgba(255,255,255,.075),rgba(255,255,255,.028) 55%,rgba(255,255,255,.05));
  border:1px solid rgba(255,255,255,.14);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.32),inset 0 -1px 0 rgba(255,255,255,.05),0 12px 34px rgba(0,0,0,.45);}
.card.sys{display:flex;flex-direction:column;gap:10px;padding:12px;}
.row-head{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:20px;}
.row-title{font-size:14px;font-weight:600;color:rgba(255,255,255,.95);letter-spacing:-.1px;}
.row-right{display:flex;align-items:center;gap:9px;flex-shrink:0;}
.row-right b{font-size:14.5px;font-weight:660;color:#fff;font-variant-numeric:tabular-nums;
  text-shadow:0 0 16px rgba(255,255,255,.35);}
.tip-icon{display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:50%;
  font-size:11px;font-weight:700;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.22);
  color:rgba(255,255,255,.8);cursor:help;flex-shrink:0;}
.tip-icon.btn-tip{position:absolute;right:14px;top:50%;transform:translateY(-50%);z-index:4;}

.line{position:relative;height:56px;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;overflow:visible;}
.line.ticks{height:68px;}
.rail{position:absolute;left:30px;right:30px;top:25px;height:6px;border-radius:999px;z-index:0;
  background:rgba(255,255,255,.20);box-shadow:inset 0 1px 3px rgba(0,0,0,.55);}
.fill{position:absolute;left:30px;top:25px;height:6px;border-radius:999px;z-index:0;
  background:linear-gradient(90deg,rgba(255,255,255,.8),#fff);
  box-shadow:0 0 16px rgba(255,255,255,.45);pointer-events:none;}
.ticks .rail,.ticks .fill{top:43px;}
.knob{position:absolute;top:0;left:0;width:46px;height:30px;border-radius:999px;z-index:3;pointer-events:none;
  background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.46);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.68),inset 0 -1px 2px rgba(255,255,255,.22),
    inset 0 0 12px rgba(255,255,255,calc(var(--comp,0)*.34)),0 var(--lift,8px) 18px rgba(0,0,0,.45);}
.rim{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:3;
  background:linear-gradient(156deg,rgba(255,255,255,.85),rgba(255,255,255,.16) 32%,rgba(255,255,255,0) 56%,rgba(255,255,255,.48));
  -webkit-mask-image:radial-gradient(ellipse at 50% 50%,transparent 60%,#000 92%);
  mask-image:radial-gradient(ellipse at 50% 50%,transparent 60%,#000 92%);}
.spec{position:absolute;left:11%;right:11%;top:9%;height:32%;border-radius:999px;pointer-events:none;z-index:3;
  background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0));filter:blur(1px);opacity:.75;}
.ripple{position:absolute;top:50%;left:var(--rx,50%);width:8px;height:8px;z-index:5;pointer-events:none;
  transform:translate(-50%,-50%);border-radius:50%;border:1.5px solid rgba(255,255,255,.6);opacity:0;}
.knob.rip .ripple{animation:rip .58s cubic-bezier(.22,.9,.24,1);}
@keyframes rip{0%{width:8px;height:8px;opacity:.75}100%{width:54px;height:34px;opacity:0}}
.knob::after{content:'';position:absolute;top:10%;bottom:10%;z-index:2;pointer-events:none;
  width:calc(var(--comp,0)*22px);
  left:calc(50% + var(--compdir,1)*(-22px - var(--comp,0)*5px));
  transform:translateX(-50%);border-radius:50%;
  background:radial-gradient(closest-side,rgba(255,255,255,.5),transparent 76%);opacity:var(--comp,0);}
.tick{position:absolute;top:46px;left:calc(30px + (100% - 60px)*var(--t));z-index:1;
  transform:translate(-50%,-50%);background:none;border:none;cursor:pointer;padding:8px;
  color:rgba(255,255,255,.42);font-family:inherit;
  transition:color .24s ease,transform .24s cubic-bezier(.22,.9,.24,1);}
.tick:active{transform:translate(-50%,-50%) scale(.9);}
.tick.on{color:#fff;}
.tick-dot{display:block;width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.5;
  transition:opacity .24s,box-shadow .24s,transform .24s;}
.tick.on .tick-dot{opacity:1;box-shadow:0 0 10px rgba(255,255,255,.75);transform:scale(1.2);}
.tick-lbl{position:absolute;bottom:calc(100% + 12px);left:50%;transform:translateX(-50%);
  font-size:10px;font-weight:640;text-align:center;line-height:1.2;white-space:normal;
  width:max-content;max-width:82px;padding:2px 7px;border-radius:8px;
  background:rgba(10,8,18,.62);color:rgba(255,255,255,.7);pointer-events:none;
  border:1px solid rgba(255,255,255,.08);transition:background .24s,color .24s,border-color .24s;}
.tick.on .tick-lbl{background:rgba(255,255,255,.22);color:#fff;border-color:rgba(255,255,255,.26);}

.seg{position:relative;display:flex;height:44px;border-radius:999px;overflow:visible;
  background:rgba(0,0,0,.30);border:1px solid rgba(255,255,255,.12);
  box-shadow:inset 0 2px 7px rgba(0,0,0,.5);touch-action:none;user-select:none;-webkit-user-select:none;}
.seg-thumb{position:absolute;left:0;top:50%;z-index:1;border-radius:999px;pointer-events:none;
  background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.42);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.6),inset 0 -1px 2px rgba(255,255,255,.18),
    inset 0 0 12px rgba(255,255,255,calc(var(--comp,0)*.3)),0 5px 16px rgba(0,0,0,.42);}
.seg-item{flex:1;position:relative;z-index:2;background:none;border:none;cursor:pointer;
  color:rgba(255,255,255,.54);font-size:12.5px;font-weight:640;font-family:inherit;letter-spacing:-.1px;
  border-radius:999px;padding:0 4px;text-shadow:0 1px 4px rgba(0,0,0,.6);
  transition:color .26s ease,transform .22s cubic-bezier(.22,.9,.24,1);}
.seg-item:active{transform:scale(.94);}
.seg-item.on{color:#fff;}

.tabbar-wrap{padding:8px 14px;padding-bottom:calc(8px + env(safe-area-inset-bottom));flex-shrink:0;}
.tabbar{position:relative;display:flex;height:64px;border-radius:999px;max-width:600px;margin:0 auto;
  touch-action:none;user-select:none;-webkit-user-select:none;
  background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.14);
  -webkit-backdrop-filter:blur(26px) saturate(1.9);backdrop-filter:blur(26px) saturate(1.9);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.24),0 14px 40px rgba(0,0,0,.55);}
.tab{flex:1;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  background:none;border:none;cursor:pointer;font-family:inherit;border-radius:999px;
  color:rgba(255,255,255,.5);transition:color .28s ease,transform .24s cubic-bezier(.22,.9,.24,1);}
.tab:active{transform:scale(.93);}
.tab.on{color:#fff;}
.tab-ico{width:22px;height:22px;fill:currentColor;stroke:currentColor;stroke-width:1.7;
  stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 4px rgba(0,0,0,.6));
  transition:transform .34s cubic-bezier(.22,.9,.24,1);}
.tab.on .tab-ico{transform:scale(1.14) translateY(-1px);}
.tab-lbl{font-size:10.5px;font-weight:640;letter-spacing:-.05px;text-shadow:0 1px 4px rgba(0,0,0,.65);}
.tabpill{position:absolute;left:0;top:50%;z-index:2;border-radius:999px;pointer-events:none;
  background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.44);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.62),inset 0 -1px 2px rgba(255,255,255,.2),0 6px 20px rgba(0,0,0,.42);}

.m-ov{position:absolute;inset:0;z-index:80;background:rgba(0,0,0,0);transition:background .3s ease;}
.m-ov.show{background:rgba(3,2,8,.5);}
.m-pn{position:absolute;z-index:1;box-sizing:border-box;padding:20px;
  background:linear-gradient(165deg,rgba(255,255,255,.10),rgba(255,255,255,.04));
  border:1px solid rgba(255,255,255,.26);
  -webkit-backdrop-filter:blur(30px) saturate(2) brightness(1.1);
  backdrop-filter:blur(30px) saturate(2) brightness(1.1);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 30px 70px rgba(0,0,0,.6);
  overflow:hidden;}
.m-in{display:flex;flex-direction:column;height:100%;}
.mn-title{font-size:18px;font-weight:680;letter-spacing:-.3px;margin-bottom:6px;text-align:center;
  text-shadow:0 2px 12px rgba(0,0,0,.6);}
.mn-text{font-size:13px;color:rgba(255,255,255,.76);line-height:1.45;margin-bottom:14px;text-align:center;}
.mn-items{display:flex;flex-direction:column;gap:9px;margin-top:auto;}
.mn-b{opacity:0;transform:translateY(10px) scale(.96);width:100%;height:46px;
  transition:opacity .3s ease,transform .42s cubic-bezier(.22,.9,.24,1),filter .2s;}
.mn-b.in{opacity:1;transform:none;}
.m-ov.out .mn-b{opacity:0;transform:translateY(6px) scale(.97);}
.lg-dates{display:flex;gap:10px;margin-bottom:10px;}
.lg-dates label{flex:1;font-size:12px;color:rgba(255,255,255,.62);display:block;text-align:left;}
.lg-dates input{width:100%;margin-top:4px;padding:7px 9px;background:rgba(255,255,255,.08);
  color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:10px;font-family:inherit;font-size:12px;}
.lg-chk{display:flex;align-items:center;gap:9px;font-size:13px;color:rgba(255,255,255,.85);margin-bottom:8px;}
.lg-chk input{width:18px;height:18px;accent-color:#ff4a4a;}
.lg-n{font-size:12px;color:rgba(255,255,255,.52);}

.wm-tooltip{position:fixed;z-index:130;padding:12px 16px;max-width:272px;
  background:rgba(34,28,52,.92);color:#fff;font-size:13px;line-height:1.45;
  border:1px solid rgba(255,255,255,.18);border-radius:18px;
  -webkit-backdrop-filter:blur(22px) saturate(1.8);backdrop-filter:blur(22px) saturate(1.8);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.26),0 16px 40px rgba(0,0,0,.6);
  opacity:0;transform:translateY(8px) scale(.95);
  transition:opacity .2s,transform .3s cubic-bezier(.22,.9,.24,1);pointer-events:none;}
.wm-tooltip.show{opacity:1;transform:none;}

@media (prefers-reduced-motion:reduce){
  .page>*:not(.page-fog){animation:none;}
  .g-btn,.tab,.seg-item,.m-pn,.mn-b,.wm-tooltip,.hapt,.ripple,.b-rip,.tick,.tick-dot,.tick-lbl,.tab-ico{transition:none;animation:none;}}
`; }
};
