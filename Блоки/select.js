// Блоки/select.js
// ============================================================================
// Woland's Mansion — Выбор режима. ПОЛНЫЙ БЛОК.
// ----------------------------------------------------------------------------
// • Классический одиночный режим — рабочий: кнопка «Начать» → import('./game1.js').
//   Остальные режимы — заглушки со штампом «В БУДУЩЕМ» и кнопкой «Назад».
// • «Назад» в шапке → import('./menu.js') → Menu.start('title') (полный перезапуск).
// • НАБОРЫ ТЕКСТУР: на одну объёмную текстуру три файла —
//     texture.png    — альбедо (основная)
//     texture-1.png  — нормали + высота (RGB объём, A высота)
//     texture-2.png  — ORM (R AO, G Roughness, B Metallic)
//   Блок проверяет набор вживую и передаёт готовые ссылки в game1.
//   Сам движок (3D, пространственный звук, наборы текстур) живёт внутри game1.js.
// • Панель параметров постоянная, всё применяется сразу.
// ============================================================================

const MUSIC_ID = 'menu_game_settings_theme';
const GREEN = '#5BE584';

const MODES = [
  {
    id: 'classic', live: true, variant: 'one_player',
    title: 'Классический режим', sub: 'Одиночная игра',
    desc: 'Особняк Воланда. Пять комнат, ключи, фонарь и то, что прячется за портьерами. Сюжет от первой свечи до последнего удара часов.',
    meta: ['1 игрок', 'Сюжет', '≈ 40 мин'],
    art: 'mansion'
  },
  {
    id: 'multi', live: false, variant: 'two_players',
    title: 'Мультиплеер', sub: 'Два игрока',
    desc: 'Один особняк, две тени. Совместное прохождение по локальной сети с разделённой добычей и общим таймером.',
    meta: ['2 игрока', 'Сеть', 'Скоро'],
    art: 'duo'
  },
  {
    id: 'endless', live: false, variant: 'one_player_endless',
    title: "Woland's Mansion ENDLESS", sub: 'Бесконечный спуск',
    desc: 'Коридоры перестраиваются после каждой двери. Воланд не устаёт. Счёт ведётся по глубине и собранным ключам.',
    meta: ['1 игрок', 'Рекорды', 'Скоро'],
    art: 'corridor'
  },
  {
    id: 'coop', live: false, variant: 'two_players_endless',
    title: 'Кооператив', sub: 'Совместный спуск',
    desc: 'Двое в бесконечном крыле. Один держит фонарь, второй вскрывает замки. Свет делится на двоих.',
    meta: ['2 игрока', 'Кооп', 'Скоро'],
    art: 'lantern'
  }
];

const DIFFS = [
  { id: 'easy', label: 'Свеча', desc: 'Воланд медлителен, ключи подсвечены, урон снижен вдвое.' },
  { id: 'normal', label: 'Особняк', desc: 'Задуманный баланс: тени реагируют на шум, фонарь тратит заряд.' },
  { id: 'nightmare', label: 'Бал', desc: 'Без подсказок, свет гаснет вдвое быстрее, Воланд идёт по следу.' }
];

const DEFAULT_PROFILE = {
  difficulty: 'normal',
  controls: 'auto',
  quality: 'high',
  subtitles: true,
  hints: true,
  gore: true,
  shake: 0.6,
  fog: 0.030,
  glow: 0.85
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (a, m, c, e, lv) => {
  try {
    if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('select', a, m, c, e);
  } catch (x) {}
};

// ============================================================================
// ★ НАБОРЫ ТЕКСТУР: texture.png + texture-1.png + texture-2.png ★
// ============================================================================
const TextureSets = {
  split(base) {
    const m = String(base).match(/^(.*?)(\.[a-z0-9]+)$/i);
    const stem = m ? m[1] : String(base);
    const ext = m ? m[2] : '.png';
    return [String(base), stem + '-1' + ext, stem + '-2' + ext];
  },
  registry(url) {
    const G = window.GameAssets;
    if (!G) return null;
    if (typeof G[url] === 'string') return G[url];
    if (G.get && typeof G.get === 'function') { const v = G.get(url); if (v) return v; }
    return null;
  },
  async probe(url) {
    const reg = this.registry(url);
    if (reg) return { ok: true, url: reg, size: 0, cached: true };
    try {
      const r = await fetch(url, { cache: 'force-cache' });
      if (!r.ok) return { ok: false, status: r.status };
      const b = await r.blob();
      if (!b.size) return { ok: false, status: 0 };
      return { ok: true, url: URL.createObjectURL(b), size: b.size, blob: true };
    } catch (e) { return { ok: false, status: 0 }; }
  },
  async resolve(base) {
    const urls = this.split(base);
    const parts = await Promise.all(urls.map(u => this.probe(u)));
    const found = parts.filter(p => p.ok).length;
    const volumetric = parts[0].ok && parts[1].ok && parts[2].ok;
    return {
      base, urls, parts, found,
      kind: volumetric ? 'volumetric' : (parts[0].ok ? 'flat' : 'missing'),
      albedo: parts[0].ok ? parts[0].url : null,
      normalHeight: parts[1].ok ? parts[1].url : null,
      orm: parts[2].ok ? parts[2].url : null
    };
  },
  discover() {
    const G = window.GameAssets;
    if (!G || typeof G !== 'object') return [];
    const keys = Object.keys(G).filter(k => typeof G[k] === 'string');
    const bases = new Set();
    keys.forEach(k => {
      const m = k.match(/^(.*?)(-1|-2)?(\.[a-z0-9]+)$/i);
      if (m) bases.add(m[1] + m[3]);
      else if (!/-(1|2)$/.test(k)) bases.add(k);
    });
    return [...bases].slice(0, 24);
  }
};

// ============================================================================
// ★ ТУМАН ★
// ============================================================================
const Fog = {
  _cv: null, _gl: null, _u: null, _raf: null, _t0: 0, _last: 0, _on: false, _onR: null, _density: 1,
  VS: 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}',
  FS: `precision highp float;
varying vec2 uv;uniform vec2 R;uniform float T;uniform float D;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(hs(i),hs(i+vec2(1,0)),u.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*nz(p);p=p*2.09+vec2(1.7,-2.3);a*=.5;}return s;}
void main(){
 vec2 q=(uv-.5);q.x*=R.x/max(R.y,1.);
 float t=T*.05;
 vec2 p=q*2.2+vec2(0.,-t*.55);
 vec2 w=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t*.8));
 vec2 w2=vec2(fbm(p*1.7+2.1*w+vec2(1.7,9.2)+t*.4),fbm(p*1.7+2.1*w+vec2(8.3,2.8)-t*.3));
 float base=fbm(p+2.4*w2);
 float mid=fbm(p*2.6-w2*.8+vec2(t*.6,-t*.25));
 float fil=fbm(p*6.2+w2*2.6+vec2(-t*.9,t*.5));
 float d=smoothstep(.18,.88,base*.66+mid*.34);
 float ridge=pow(1.-abs(fil*2.-1.),7.);
 vec3 col=mix(vec3(.020,.012,.030),vec3(.105,.040,.115),d);
 col=mix(col,vec3(.290,.075,.110),pow(d,2.3)*.95);
 col+=vec3(.78,.34,.24)*ridge*d*.55;
 col+=vec3(.62,.44,.16)*pow(max(0.,1.-length(q-vec2(-.55,.42))*1.15),3.4)*.85;
 col+=vec3(.20,.52,.30)*pow(max(0.,1.-length(q-vec2(.62,-.36))*1.25),3.6)*.55;
 col+=vec3(.30,.16,.52)*pow(max(0.,1.-abs(q.x*.7+q.y*.6+.28)*1.3),9.)*.4;
 col*=.72+.28*sin(T*.11+base*3.2);
 col*=clamp(1.-dot(q,q)*.42,.24,1.);
 col*=D;
 col+=hs(uv*R+T)*.016-.008;
 gl_FragColor=vec4(max(col,0.),1.);
}`,
  mount(host, density) {
    try {
      const cv = document.createElement('canvas');
      cv.className = 'sel-fog'; cv.setAttribute('aria-hidden', 'true');
      host.insertBefore(cv, host.firstChild);
      const gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' });
      if (!gl) { cv.remove(); return false; }
      const sh = (t, s) => {
        const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { gl.deleteShader(o); return null; }
        return o;
      };
      const vs = sh(gl.VERTEX_SHADER, this.VS), fs = sh(gl.FRAGMENT_SHADER, this.FS);
      if (!vs || !fs) { cv.remove(); return false; }
      const pr = gl.createProgram();
      gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
      gl.deleteShader(vs); gl.deleteShader(fs);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return false; }
      gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'p');
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this._cv = cv; this._gl = gl;
      this._u = { R: gl.getUniformLocation(pr, 'R'), T: gl.getUniformLocation(pr, 'T'), D: gl.getUniformLocation(pr, 'D') };
      this._density = density;
      this._t0 = performance.now(); this._last = 0; this._on = true;
      this._size();
      this._onR = () => this._size();
      window.addEventListener('resize', this._onR);
      const loop = now => {
        if (!this._on) return;
        this._raf = requestAnimationFrame(loop);
        if (now - this._last < 41) return;
        this._last = now; this._size();
        gl.uniform2f(this._u.R, cv.width, cv.height);
        gl.uniform1f(this._u.T, (now - this._t0) / 1000);
        gl.uniform1f(this._u.D, this._density);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      this._raf = requestAnimationFrame(loop);
      return true;
    } catch (e) { L('fog', 'фолбэк CSS', ['Fog.mount()'], e, 'warn'); return false; }
  },
  setDensity(v) { this._density = clamp(v, 0.2, 2.2); },
  _size() {
    const cv = this._cv, gl = this._gl; if (!cv || !gl) return;
    const h = Math.min(380, Math.max(200, Math.round(innerHeight * .44)));
    const w = Math.max(240, Math.round(h * (innerWidth / Math.max(innerHeight, 1)) / 2) * 2);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  },
  unmount() {
    this._on = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    if (this._onR) window.removeEventListener('resize', this._onR);
    try { this._gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {}
    if (this._cv) this._cv.remove();
    this._cv = null; this._gl = null;
  }
};

// ============================================================================
// ★ ОБЛОЖКИ РЕЖИМОВ ★
// ============================================================================
function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

function paintCover(cv, kind) {
  const W = cv.width = 420, H = cv.height = 240;
  const c = cv.getContext('2d');
  const R = rng(kind.length * 977 + 13);
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1a0f26'); sky.addColorStop(.45, '#2a1220'); sky.addColorStop(1, '#0a0710');
  c.fillStyle = sky; c.fillRect(0, 0, W, H);

  // луна
  const mx = W * .78, my = H * .26;
  const mg = c.createRadialGradient(mx, my, 2, mx, my, 62);
  mg.addColorStop(0, 'rgba(255,236,196,.95)'); mg.addColorStop(.22, 'rgba(255,206,140,.42)'); mg.addColorStop(1, 'rgba(255,180,90,0)');
  c.fillStyle = mg; c.beginPath(); c.arc(mx, my, 62, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f6e2b8'; c.beginPath(); c.arc(mx, my, 17, 0, Math.PI * 2); c.fill();

  // звёзды
  for (let i = 0; i < 90; i++) {
    c.globalAlpha = .12 + R() * .5;
    c.fillStyle = R() > .7 ? '#ffd9a0' : '#cfe0ff';
    c.fillRect(R() * W, R() * H * .55, 1.3, 1.3);
  }
  c.globalAlpha = 1;

  if (kind === 'mansion') {
    c.fillStyle = '#07050c';
    c.beginPath();
    c.moveTo(40, H); c.lineTo(40, 132); c.lineTo(96, 132); c.lineTo(96, 96);
    c.lineTo(150, 62); c.lineTo(204, 96); c.lineTo(204, 118); c.lineTo(268, 118);
    c.lineTo(268, 84); c.lineTo(300, 60); c.lineTo(332, 84); c.lineTo(332, H);
    c.closePath(); c.fill();
    for (let i = 0; i < 16; i++) {
      const x = 56 + (i % 8) * 34, y = 140 + Math.floor(i / 8) * 34;
      if (x > 320) continue;
      const lit = R() > .45;
      c.fillStyle = lit ? 'rgba(255,176,72,.92)' : 'rgba(28,20,34,.9)';
      c.fillRect(x, y, 13, 19);
      if (lit) { c.fillStyle = 'rgba(255,150,60,.18)'; c.fillRect(x - 6, y - 6, 25, 31); }
    }
    c.fillStyle = '#05040a'; c.fillRect(0, H - 26, W, 26);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = 'rgba(10,6,14,.9)'; c.lineWidth = 2 + R() * 3;
      const x = R() * W; c.beginPath(); c.moveTo(x, H); c.lineTo(x + (R() - .5) * 22, H - 20 - R() * 26); c.stroke();
    }
  } else if (kind === 'duo') {
    [-1, 1].forEach((s, k) => {
      const x = W * .5 + s * 74;
      c.fillStyle = k ? 'rgba(12,8,18,.94)' : 'rgba(20,10,22,.94)';
      c.beginPath(); c.ellipse(x, H * .62, 30, 42, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(x - 40, H); c.quadraticCurveTo(x, H * .68, x + 40, H); c.closePath(); c.fill();
      c.fillStyle = k ? 'rgba(99,179,255,.85)' : 'rgba(255,70,70,.85)';
      [-8, 8].forEach(o => { c.beginPath(); c.ellipse(x + o, H * .58, 4, 5, 0, 0, Math.PI * 2); c.fill(); });
    });
    c.strokeStyle = 'rgba(217,164,65,.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(W * .5 - 44, H * .74); c.lineTo(W * .5 + 44, H * .74); c.stroke();
  } else if (kind === 'corridor') {
    for (let i = 9; i >= 0; i--) {
      const t = i / 9, w = 40 + t * 340, h = 26 + t * 200;
      c.strokeStyle = `rgba(${180 - t * 90},${60 + t * 40},${70 + t * 40},${.18 + t * .5})`;
      c.lineWidth = 2 + t * 3;
      c.strokeRect(W / 2 - w / 2, H / 2 - h / 2, w, h);
    }
    const vg = c.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, 150);
    vg.addColorStop(0, 'rgba(255,120,60,.55)'); vg.addColorStop(1, 'rgba(255,60,40,0)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
  } else {
    c.fillStyle = 'rgba(10,7,16,.94)';
    [-1, 1].forEach(s => {
      const x = W * .5 + s * 52;
      c.beginPath(); c.ellipse(x, H * .6, 26, 36, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(x - 34, H); c.quadraticCurveTo(x, H * .66, x + 34, H); c.closePath(); c.fill();
    });
    const lx = W * .5, ly = H * .66;
    const lg = c.createRadialGradient(lx, ly, 2, lx, ly, 96);
    lg.addColorStop(0, 'rgba(255,214,140,.95)'); lg.addColorStop(.3, 'rgba(255,160,60,.35)'); lg.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = lg; c.beginPath(); c.arc(lx, ly, 96, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f7dfa8'; c.fillRect(lx - 7, ly - 10, 14, 20);
  }

  // туман и виньетка
  for (let i = 0; i < 30; i++) {
    c.globalAlpha = .03 + R() * .06;
    c.fillStyle = '#b98cff';
    c.beginPath(); c.ellipse(R() * W, H * .55 + R() * H * .45, 40 + R() * 90, 12 + R() * 26, 0, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
  const vg = c.createRadialGradient(W / 2, H / 2, W * .18, W / 2, H / 2, W * .68);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,2,8,.82)');
  c.fillStyle = vg; c.fillRect(0, 0, W, H);
}

// ============================================================================
export const Select = {
  isMounted: false,
  _on: false, _leaving: false, _lock: 0, _vib: false, _rm: false,
  _lay: null, _mus: null, _mt: 0, _mload: null, _mwatch: null,
  _timers: [], _vis: null, _key: null, _ro: null,
  _muted: false, _savedVol: null,
  _mode: 'classic', _entry: 'one_player',
  _profile: Object.assign({}, DEFAULT_PROFILE),
  _sets: new Map(), _setBase: './Текстуры/Игра/Стена.png', _setBusy: false,
  _urls: [],

  // ---------- сервис ----------
  _later(fn, ms) { const t = setTimeout(() => { try { fn(); } catch (e) {} }, ms); this._timers.push(t); return t; },
  _clearTimers() { this._timers.forEach(t => { clearTimeout(t); clearInterval(t); }); this._timers = []; },
  _buzz(ms) { if (!this._vib) return; try { navigator.vibrate(ms); } catch (e) {} },
  _engine() { const e = window.SoundsEngine; if (!e) return null; try { e.init(); } catch (x) {} return e; },
  _snd(id, opts = {}) {
    const e = window.SoundsEngine; if (!e || !id) return;
    const now = performance.now(); if (now < this._lock) return;
    this._lock = now + 110;
    try { e.play(id, Object.assign({ type: 'effects', volume: 1 }, opts)); } catch (x) {}
  },
  _toast(msg, tone) {
    const t = this._lay?.querySelector('#sel-toast'); if (!t) return;
    t.textContent = msg;
    t.dataset.tone = tone || 'info';
    t.classList.add('on');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('on'), 2200);
  },

  // ---------- профиль ----------
  _loadProfile() {
    try {
      const raw = localStorage.getItem('woland_launch');
      if (raw) Object.assign(this._profile, JSON.parse(raw));
    } catch (e) {}
    this._profile.difficulty = DIFFS.some(d => d.id === this._profile.difficulty) ? this._profile.difficulty : 'normal';
    this._profile.shake = clamp(Number(this._profile.shake) || 0, 0, 1);
    this._profile.fog = clamp(Number(this._profile.fog) || .03, .005, .07);
    this._profile.glow = clamp(Number(this._profile.glow) || .85, 0, 2);
  },
  _saveProfile() { try { localStorage.setItem('woland_launch', JSON.stringify(this._profile)); } catch (e) {} },
  _set(key, val) {
    this._profile[key] = val;
    this._saveProfile();
    if (key === 'fog') Fog.setDensity(0.35 + this._profile.fog * 22);
    if (key === 'glow') this._applyGlow();
    if (key === 'difficulty') this._syncDifficulty();
    this._syncSummary();
  },
  _applyGlow() {
    if (!this._lay) return;
    this._lay.style.setProperty('--glow', String(this._profile.glow));
  },
  _lin(p) {
    const S = window.Settings;
    if (S?.volumeToLinear) return S.volumeToLinear(p);
    const v = clamp(p ?? 100, 0, 150);
    return v <= 100 ? v / 100 : Math.pow(10, .12 * (v - 100) / 20);
  },
  _baseMusic() { const b = window.Settings?.bases?.music; return typeof b === 'number' ? b : 0.85; },
  _baseEffects() { const b = window.Settings?.bases?.effects; return typeof b === 'number' ? b : 1.25; },

  // ---------- звук ----------
  _stopOtherMusic() {
    const e = window.SoundsEngine; if (!e?.activeSounds) return;
    e.activeSounds.forEach(s => {
      try {
        const rec = e._chains?.get?.(s);
        if (rec && rec.type === 'music' && rec.id !== MUSIC_ID) e.stop(s);
      } catch (x) {}
    });
  },
  _fade(bus, to, ms) {
    const e = window.SoundsEngine; if (!e?.ctx) return;
    const safe = Math.max(0, Number(to) || 0);
    e.volumes[bus] = safe;
    const n = bus === 'music' ? e.masterMusic : e.masterEffects;
    if (!n?.gain) { try { e.setMasterVolume(bus, safe); } catch (x) {} return; }
    const t = e.ctx.currentTime;
    try {
      n.gain.cancelScheduledValues(t);
      n.gain.setValueAtTime(Math.max(1e-4, n.gain.value), t);
      n.gain.linearRampToValueAtTime(Math.max(1e-4, safe), t + Math.max(.001, ms / 1000));
    } catch (x) { try { e.setMasterVolume(bus, safe); } catch (y) {} }
  },
  async _startMusic() {
    const e = this._engine(); if (!e) return;
    this._stopOtherMusic();
    const tok = ++this._mt;
    for (let i = 0; i < 400 && this._on; i++) {
      if (e.loadedBuffers?.[MUSIC_ID]) break;
      await new Promise(r => setTimeout(r, 90));
    }
    if (tok !== this._mt || !this._on || !e.loadedBuffers?.[MUSIC_ID]) return;
    try {
      e.setMasterVolume('music', 0);
      const s = e.play(MUSIC_ID, { type: 'music', loop: true, volume: 1, loopEndOffset: 0 });
      if (!s) return;
      this._mus = s;
      try { s.loop = true; } catch (x) {}
      try {
        s.addEventListener('ended', () => {
          if (!this._on || this._leaving || this._mus !== s) return;
          this._mus = null; this._startMusic();
        });
      } catch (x) {}
      this._fade('music', this._muted ? 0 : this._baseMusic() * this._lin(window.Settings?.current?.masterVolume ?? 100), 900);
      L('music-start', 'тема выбора режима запущена', ['SoundsEngine.play(menu_game_settings_theme)']);
    } catch (x) { L('music-start', 'музыка не запущена', ['_startMusic()'], x, 'warn'); }
  },
  _stopMusic(f = 500) {
    const e = window.SoundsEngine; this._mt++;
    const s = this._mus; this._mus = null;
    if (!e || !s) return Promise.resolve();
    this._fade('music', 0, f);
    return new Promise(r => setTimeout(() => {
      try { s.loop = false; e.stop(s); } catch (x) {}
      r();
    }, f + 30));
  },
  _applyMute() {
    const e = window.SoundsEngine; if (!e) return;
    const S = window.Settings?.current || {};
    if (this._muted) {
      this._savedVol = { music: e.volumes?.music ?? 0, effects: e.volumes?.effects ?? 0 };
      this._fade('music', 0, 180); this._fade('effects', 0, 180);
    } else {
      this._fade('music', this._baseMusic() * this._lin(S.masterVolume ?? 100), 220);
      this._fade('effects', this._baseEffects() * this._lin(S.effectsVolume ?? 100), 220);
    }
    const b = this._lay?.querySelector('#sel-mute');
    if (b) {
      b.classList.toggle('off', this._muted);
      b.textContent = this._muted ? '✕ Звук выкл' : '♪ Звук вкл';
      b.setAttribute('aria-pressed', String(!this._muted));
    }
  },

  // ---------- вход ----------
  start(entry = 'one_player') {
    try { this._startImpl(entry); }
    catch (err) {
      L('start-fatal', 'ошибка открытия выбора режима', ['Select.start()'], err, 'error');
      if (window.WError?.runtime) WError.runtime('select start failed', err);
      throw err;
    }
  },
  _startImpl(entry) {
    const box = document.getElementById('game-container');
    if (!box) throw new Error('game-container not found');

    this._clearTimers();
    this._on = true; this._leaving = false; this.isMounted = true;
    this._lock = 0; this._muted = false; this._savedVol = null;
    this._vib = !!navigator.vibrate;
    this._rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._entry = entry === 'two_players' ? 'two_players' : 'one_player';
    this._mode = this._entry === 'two_players' ? 'multi' : 'classic';
    this._sets.clear();
    this._loadProfile();
    this._engine();
    try { window.Settings?.init?.(); } catch (e) {}

    this._shell(box);
    this._lay = box.querySelector('.sel');
    this._applyGlow();
    Fog.mount(this._lay, 0.35 + this._profile.fog * 22);
    this._wire();
    this._syncDifficulty();
    this._syncMode();
    this._syncSummary();
    this._startMusic();
    this._paintCovers();
    this._fillDiscovered();
    this._later(() => this._checkSet(this._setBase, true), 500);

    if (!this._rm && this._lay.animate) {
      this._lay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
    }

    this._vis = () => {
      const e = window.SoundsEngine; if (!this._on || !e?.ctx) return;
      if (document.hidden) { try { e.ctx.suspend(); } catch (x) {} }
      else { try { e.ctx.resume(); } catch (x) {} }
    };
    document.addEventListener('visibilitychange', this._vis);

    this._key = ev => {
      if (!this._on || this._leaving) return;
      const tag = (ev.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (ev.key === 'Escape') { ev.preventDefault(); this._back(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); this._launch(); }
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') { ev.preventDefault(); this._step(1); }
      else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') { ev.preventDefault(); this._step(-1); }
      else if (ev.key === '1') { this._set('difficulty', 'easy'); this._snd('btn_select'); }
      else if (ev.key === '2') { this._set('difficulty', 'normal'); this._snd('btn_select'); }
      else if (ev.key === '3') { this._set('difficulty', 'nightmare'); this._snd('btn_select'); }
    };
    document.addEventListener('keydown', this._key);

    L('open', 'выбор режима открыт, вход=' + this._entry, ['Select.start()']);
    if (this._entry === 'two_players') {
      this._later(() => this._toast('Мультиплеер появится в будущем — доступен классический режим', 'warn'), 700);
    }
  },

  async leave() {
    if (this._leaving) return;
    this._leaving = true; this._on = false; this.isMounted = false;
    const F = this._rm ? 180 : 700;
    this._stopMusic(F);
    let v = this._lay?.querySelector('#sel-veil');
    if (!v) {
      v = document.createElement('div'); v.id = 'sel-veil';
      v.style.cssText = 'position:absolute;inset:0;z-index:99;background:#05040a;opacity:0;pointer-events:none;transition:opacity ' + F + 'ms cubic-bezier(.4,0,.2,1)';
      (this._lay || document.body).appendChild(v);
    }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    v.style.opacity = '1';
    await new Promise(r => setTimeout(r, F));
    this._cleanup();
  },
  _cleanup() {
    this._clearTimers();
    Fog.unmount();
    if (this._vis) { document.removeEventListener('visibilitychange', this._vis); this._vis = null; }
    if (this._key) { document.removeEventListener('keydown', this._key); this._key = null; }
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    this._urls.forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
    this._urls = [];
    this._mus = null; this._lay = null;
  },

  // ---------- разметка ----------
  _shell(box) {
    const S = window.Settings?.current || { masterVolume: 100, effectsVolume: 115 };
    box.innerHTML = `
<div class="sel">
  <div class="sel-aurora" aria-hidden="true"></div>
  <div class="sel-grain" aria-hidden="true"></div>

  <header class="sel-top">
    <button class="btn ghost" id="sel-back" type="button"><span class="ico">‹</span><span>Назад</span></button>
    <div class="sel-title">
      <b>Выбор режима</b>
      <i>Woland's Mansion · дело №7</i>
    </div>
    <button class="mute" id="sel-mute" type="button" aria-pressed="true">♪ Звук вкл</button>
  </header>

  <main class="sel-body">
    <section class="sel-modes" id="sel-modes" role="listbox" aria-label="Режимы игры">
      ${MODES.map((m, i) => `
      <article class="mode ${m.live ? 'live' : 'soon'}" data-mode="${m.id}" role="option" tabindex="0"
               aria-selected="false" style="--i:${i}">
        <div class="mode-art"><canvas data-art="${m.art}"></canvas>
          ${m.live ? '<span class="mode-tag ok">Доступно</span>' : '<span class="mode-tag soon">В будущем</span>'}
        </div>
        <div class="mode-body">
          <div class="mode-head">
            <h3>${esc(m.title)}</h3>
            <span class="mode-sub">${esc(m.sub)}</span>
          </div>
          <p>${esc(m.desc)}</p>
          <div class="mode-meta">${m.meta.map(x => `<span>${esc(x)}</span>`).join('')}</div>
        </div>
        ${m.live ? '' : '<div class="stamp" aria-hidden="true">В будущем</div>'}
        <span class="mode-edge" aria-hidden="true"></span>
      </article>`).join('')}
    </section>

    <aside class="sel-panel">
      <div class="panel-h">
        <h2>Параметры запуска</h2>
        <p>Применяются сразу и уходят в игру вместе со стартом.</p>
      </div>
      <div class="panel-b" id="sel-panel-b">
        <div class="grp">Сложность</div>
        <div class="seg3" id="sel-diff">
          ${DIFFS.map(d => `<button type="button" data-d="${d.id}">${esc(d.label)}</button>`).join('')}
        </div>
        <p class="diff-desc" id="sel-diff-desc"></p>

        <div class="grp">Игра</div>
        <div class="row"><label for="sel-controls">Управление</label>
          <select id="sel-controls">
            <option value="auto">Авто</option>
            <option value="touch">Сенсор</option>
            <option value="keys">Клавиатура</option>
            <option value="pad">Геймпад</option>
          </select></div>
        <div class="row"><label for="sel-quality">Качество</label>
          <select id="sel-quality">
            <option value="low">Низкое · 480p</option>
            <option value="mid">Среднее · 720p</option>
            <option value="high">Высокое · 1080p</option>
          </select></div>
        <div class="row"><label>Тряска камеры <b id="v-shake"></b></label>
          <input type="range" id="sel-shake" min="0" max="1" step="0.05"></div>
        <label class="tg">Субтитры<input type="checkbox" id="sel-subs"><span class="sw"></span></label>
        <label class="tg">Подсказки на экране<input type="checkbox" id="sel-hints"><span class="sw"></span></label>
        <label class="tg">Кровь и жёсткие сцены<input type="checkbox" id="sel-gore"><span class="sw"></span></label>

        <div class="grp">Звук</div>
        <div class="row"><label>Музыка <b id="v-music"></b></label>
          <input type="range" id="sel-music" min="0" max="150" step="1"></div>
        <div class="row"><label>Эффекты <b id="v-sfx"></b></label>
          <input type="range" id="sel-sfx" min="0" max="150" step="1"></div>

        <div class="grp">Атмосфера экрана</div>
        <div class="row"><label>Туман <b id="v-fog"></b></label>
          <input type="range" id="sel-fog" min="0.005" max="0.07" step="0.001"></div>
        <div class="row"><label>Свечение <b id="v-glow"></b></label>
          <input type="range" id="sel-glow" min="0" max="2" step="0.05"></div>

        <div class="grp">Набор текстур</div>
        <p class="hintline">Объёмная текстура = три файла: <code>texture.png</code>, <code>texture-1.png</code>, <code>texture-2.png</code>.</p>
        <div class="row"><label for="sel-base">Базовый файл</label>
          <input type="text" id="sel-base" spellcheck="false" value="${esc(this._setBase)}"></div>
        <div class="setslots" id="sel-slots"></div>
        <div class="setverdict" id="sel-verdict">Проверка…</div>
        <div class="btns">
          <button class="btn" id="sel-check" type="button">Проверить</button>
          <button class="btn" id="sel-scan" type="button">Найти в кэше</button>
        </div>
        <div class="discovered" id="sel-disc"></div>

        <div class="btns">
          <button class="btn wide dgr" id="sel-reset" type="button">Сбросить параметры</button>
        </div>
      </div>
    </aside>
  </main>

  <footer class="sel-launch">
    <div class="launch-info">
      <b id="sel-sum-title"></b>
      <span id="sel-sum-meta"></span>
    </div>
    <div class="launch-keys">Enter — начать · Esc — назад · ↑↓ — режим · 1·2·3 — сложность</div>
    <button class="btn start" id="sel-start" type="button">
      <span class="start-face">Начать</span>
      <span class="start-rip"></span>
    </button>
  </footer>

  <div class="soon-sheet" id="sel-soon" role="dialog" aria-modal="true" aria-hidden="true">
    <div class="soon-card">
      <div class="soon-stamp">В будущем</div>
      <h3 id="sel-soon-title"></h3>
      <p id="sel-soon-text"></p>
      <button class="btn ghost wide" id="sel-soon-back" type="button">Назад</button>
    </div>
  </div>

  <div class="sel-toast" id="sel-toast" role="status"></div>
</div>
<style>${this._css()}</style>`;

    const p = this._profile;
    box.querySelector('#sel-controls').value = p.controls;
    box.querySelector('#sel-quality').value = p.quality;
    box.querySelector('#sel-shake').value = p.shake;
    box.querySelector('#sel-subs').checked = !!p.subtitles;
    box.querySelector('#sel-hints').checked = !!p.hints;
    box.querySelector('#sel-gore').checked = !!p.gore;
    box.querySelector('#sel-fog').value = p.fog;
    box.querySelector('#sel-glow').value = p.glow;
    box.querySelector('#sel-music').value = S.masterVolume ?? 100;
    box.querySelector('#sel-sfx').value = S.effectsVolume ?? 115;
    this._syncNumbers();
  },

  _paintCovers() {
    this._lay.querySelectorAll('canvas[data-art]').forEach(cv => paintCover(cv, cv.dataset.art));
  },

  _wire() {
    const box = this._lay;
    const press = e => {
      const el = e.target.closest('.btn, .mode, .seg3 button');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--gx', (((e.clientX - r.left) / Math.max(1, r.width)) * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (((e.clientY - r.top) / Math.max(1, r.height)) * 100).toFixed(1) + '%');
      el.classList.add('pressed');
      el.classList.remove('rip'); void el.offsetWidth; el.classList.add('rip');
      this._buzz(6);
    };
    box.addEventListener('pointerdown', press, true);
    const up = e => { const el = e.target?.closest?.('.btn, .mode, .seg3 button'); if (el) el.classList.remove('pressed'); };
    box.addEventListener('pointerup', up, true);
    box.addEventListener('pointercancel', up, true);
    box.addEventListener('pointerleave', up, true);

    box.querySelector('#sel-back').onclick = () => this._back();
    box.querySelector('#sel-start').onclick = () => this._launch();
    box.querySelector('#sel-mute').onclick = () => {
      this._muted = !this._muted; this._applyMute();
      if (!this._muted) this._snd('btn_select');
      this._buzz(8);
    };

    box.querySelectorAll('.mode').forEach(card => {
      card.addEventListener('click', () => this._pick(card.dataset.mode));
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._pick(card.dataset.mode); }
      });
    });

    box.querySelector('#sel-diff').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      this._set('difficulty', b.dataset.d);
      this._snd('btn_select'); this._buzz(8);
    };

    const bindSel = (id, key) => {
      box.querySelector(id).onchange = e => { this._set(key, e.target.value); this._snd('btn_click'); };
    };
    bindSel('#sel-controls', 'controls');
    bindSel('#sel-quality', 'quality');

    const bindRange = (id, key, fmt) => {
      const el = box.querySelector(id);
      el.addEventListener('input', () => {
        this._set(key, parseFloat(el.value));
        this._syncNumbers();
      });
      el.addEventListener('change', () => this._snd('btn_select'));
    };
    bindRange('#sel-shake', 'shake');
    bindRange('#sel-fog', 'fog');
    bindRange('#sel-glow', 'glow');

    const bindToggle = (id, key) => {
      const el = box.querySelector(id);
      el.onchange = () => { this._set(key, el.checked); this._snd('btn_click'); this._buzz(6); };
    };
    bindToggle('#sel-subs', 'subtitles');
    bindToggle('#sel-hints', 'hints');
    bindToggle('#sel-gore', 'gore');

    const vol = (id, key, base) => {
      const el = box.querySelector(id);
      el.addEventListener('input', () => {
        const v = parseInt(el.value, 10);
        try { window.Settings?.set?.(key, v); } catch (e) {}
        if (!this._muted) this._fade(key === 'masterVolume' ? 'music' : 'effects', base() * this._lin(v), 60);
        this._syncNumbers();
      });
      el.addEventListener('change', () => this._snd('btn_select'));
    };
    vol('#sel-music', 'masterVolume', () => this._baseMusic());
    vol('#sel-sfx', 'effectsVolume', () => this._baseEffects());

    box.querySelector('#sel-base').addEventListener('change', e => {
      this._setBase = e.target.value.trim() || this._setBase;
      this._checkSet(this._setBase);
    });
    box.querySelector('#sel-check').onclick = () => { this._snd('btn_click'); this._checkSet(this._setBase); };
    box.querySelector('#sel-scan').onclick = () => { this._snd('btn_click'); this._fillDiscovered(true); };
    box.querySelector('#sel-reset').onclick = () => {
      this._profile = Object.assign({}, DEFAULT_PROFILE);
      this._saveProfile();
      const b = this._lay;
      b.querySelector('#sel-controls').value = this._profile.controls;
      b.querySelector('#sel-quality').value = this._profile.quality;
      b.querySelector('#sel-shake').value = this._profile.shake;
      b.querySelector('#sel-fog').value = this._profile.fog;
      b.querySelector('#sel-glow').value = this._profile.glow;
      b.querySelector('#sel-subs').checked = true;
      b.querySelector('#sel-hints').checked = true;
      b.querySelector('#sel-gore').checked = true;
      Fog.setDensity(0.35 + this._profile.fog * 22);
      this._applyGlow(); this._syncDifficulty(); this._syncSummary(); this._syncNumbers();
      this._snd('reset', { cutTo: 1.3 });
      this._toast('Параметры запуска сброшены', 'ok');
    };

    box.querySelector('#sel-soon-back').onclick = () => this._closeSoon();
    box.querySelector('#sel-soon').addEventListener('click', e => {
      if (e.target.id === 'sel-soon') this._closeSoon();
    });
  },

  _syncNumbers() {
    const b = this._lay; if (!b) return;
    const S = window.Settings?.current || {};
    const set = (id, txt) => { const el = b.querySelector(id); if (el) el.textContent = txt; };
    set('#v-shake', Math.round(this._profile.shake * 100) + '%');
    set('#v-fog', this._profile.fog.toFixed(3));
    set('#v-glow', this._profile.glow.toFixed(2));
    set('#v-music', (S.masterVolume ?? 100) + '%');
    set('#v-sfx', (S.effectsVolume ?? 115) + '%');
  },
  _syncDifficulty() {
    const b = this._lay; if (!b) return;
    b.querySelectorAll('#sel-diff button').forEach(x => x.classList.toggle('on', x.dataset.d === this._profile.difficulty));
    const d = DIFFS.find(x => x.id === this._profile.difficulty) || DIFFS[1];
    const el = b.querySelector('#sel-diff-desc');
    if (el) el.textContent = d.desc;
  },
  _syncMode() {
    const b = this._lay; if (!b) return;
    b.querySelectorAll('.mode').forEach(c => {
      const on = c.dataset.mode === this._mode;
      c.classList.toggle('on', on);
      c.setAttribute('aria-selected', String(on));
    });
  },
  _syncSummary() {
    const b = this._lay; if (!b) return;
    const m = MODES.find(x => x.id === this._mode) || MODES[0];
    const d = DIFFS.find(x => x.id === this._profile.difficulty) || DIFFS[1];
    const q = { low: '480p', mid: '720p', high: '1080p' }[this._profile.quality] || '720p';
    b.querySelector('#sel-sum-title').textContent = m.title;
    b.querySelector('#sel-sum-meta').textContent = m.live
      ? `${d.label} · ${q} · ${this._profile.subtitles ? 'субтитры' : 'без субтитров'} · ${this._profile.hints ? 'подсказки' : 'без подсказок'}`
      : 'Режим ещё не открыт';
    const start = b.querySelector('#sel-start');
    start.disabled = !m.live;
    start.querySelector('.start-face').textContent = m.live ? 'Начать' : 'В будущем';
    start.classList.toggle('locked', !m.live);
  },

  _pick(id) {
    const m = MODES.find(x => x.id === id); if (!m) return;
    this._mode = id;
    this._syncMode(); this._syncSummary();
    this._buzz(8);
    if (m.live) { this._snd('btn_click'); this._closeSoon(); }
    else { this._snd('btn_back'); this._openSoon(m); }
  },
  _step(dir) {
    const i = MODES.findIndex(x => x.id === this._mode);
    const n = (i + dir + MODES.length) % MODES.length;
    const card = this._lay.querySelector(`.mode[data-mode="${MODES[n].id}"]`);
    this._mode = MODES[n].id;
    this._syncMode(); this._syncSummary();
    card?.scrollIntoView({ block: 'nearest', behavior: this._rm ? 'auto' : 'smooth' });
    card?.focus({ preventScroll: true });
    this._snd('btn_click'); this._buzz(5);
    if (!MODES[n].live) this._openSoon(MODES[n]); else this._closeSoon();
  },
  _openSoon(m) {
    const s = this._lay.querySelector('#sel-soon');
    s.querySelector('#sel-soon-title').textContent = m.title;
    s.querySelector('#sel-soon-text').textContent = m.desc + ' Режим появится в следующем обновлении особняка.';
    s.classList.add('on'); s.setAttribute('aria-hidden', 'false');
    this._later(() => s.querySelector('#sel-soon-back').focus(), 60);
  },
  _closeSoon() {
    const s = this._lay?.querySelector('#sel-soon'); if (!s) return;
    s.classList.remove('on'); s.setAttribute('aria-hidden', 'true');
  },

  // ---------- наборы текстур ----------
  _renderSlots(res) {
    const b = this._lay; if (!b) return;
    const names = ['texture.png', 'texture-1.png', 'texture-2.png'];
    const roles = ['альбедо', 'нормали + высота', 'ORM'];
    const wrap = b.querySelector('#sel-slots');
    wrap.innerHTML = res.parts.map((p, i) => `
      <div class="slot ${p.ok ? 'ok' : 'miss'}">
        <div class="slot-thumb">${p.ok ? `<img src="${esc(p.url)}" alt="">` : '<span>—</span>'}</div>
        <div class="slot-txt"><b>${names[i]}</b><i>${roles[i]}</i></div>
        <div class="slot-state">${p.ok ? (p.size ? Math.round(p.size / 1024) + ' КБ' : 'кэш') : (p.status || 'нет')}</div>
      </div>`).join('');
    const v = b.querySelector('#sel-verdict');
    if (res.kind === 'volumetric') { v.textContent = 'Объёмная текстура · 3 / 3 — движок соберёт рельеф'; v.dataset.tone = 'ok'; }
    else if (res.kind === 'flat') { v.textContent = `Плоская текстура · ${res.found} / 3 — рельефа не будет`; v.dataset.tone = 'warn'; }
    else { v.textContent = 'Набор не найден · 0 / 3'; v.dataset.tone = 'danger'; }
  },
  async _checkSet(base, silent) {
    if (this._setBusy || !this._on) return;
    this._setBusy = true;
    const b = this._lay;
    const v = b?.querySelector('#sel-verdict');
    if (v) { v.textContent = 'Проверка набора…'; v.dataset.tone = 'info'; }
    const res = await TextureSets.resolve(base);
    this._setBusy = false;
    if (!this._on || !this._lay) return;
    res.parts.forEach(p => { if (p.blob && p.url) this._urls.push(p.url); });
    this._sets.set(base, res);
    this._renderSlots(res);
    if (!silent) {
      this._toast(res.kind === 'volumetric' ? 'Набор полный — объёмная текстура'
        : res.kind === 'flat' ? 'Найден только альбедо — плоская текстура' : 'Файлы набора не найдены',
        res.kind === 'volumetric' ? 'ok' : res.kind === 'flat' ? 'warn' : 'danger');
    }
    L('texture-set', base + ' → ' + res.kind + ' (' + res.found + '/3)', ['TextureSets.resolve()']);
  },
  _fillDiscovered(notify) {
    const b = this._lay; if (!b) return;
    const list = TextureSets.discover();
    const wrap = b.querySelector('#sel-disc');
    if (!list.length) {
      wrap.innerHTML = '<span class="disc-empty">В кэше нет зарегистрированных текстур — проверь путь вручную.</span>';
      if (notify) this._toast('Кэш текстур пуст', 'warn');
      return;
    }
    wrap.innerHTML = list.map(k => `<button type="button" class="disc" data-base="${esc(k)}">${esc(k.split('/').pop())}</button>`).join('');
    wrap.querySelectorAll('.disc').forEach(btn => {
      btn.onclick = () => {
        this._setBase = btn.dataset.base;
        b.querySelector('#sel-base').value = this._setBase;
        this._snd('btn_click');
        this._checkSet(this._setBase);
      };
    });
    if (notify) this._toast('Найдено наборов в кэше: ' + list.length, 'ok');
  },

  // ---------- переходы ----------
  async _back() {
    if (this._leaving) return;
    this._snd('btn_back'); this._buzz(10);
    const mp = import('./menu.js').catch(e => {
      L('back', 'menu.js не загружен', ["import('./menu.js')"], e, 'error');
      if (window.WError?.blockLoad) WError.blockLoad('menu.js', e);
      return null;
    });
    await this.leave();
    const mod = await mp;
    if (mod?.Menu) await mod.Menu.start('title');
  },
  async _launch() {
    if (this._leaving) return;
    const m = MODES.find(x => x.id === this._mode);
    if (!m || !m.live) { this._openSoon(m || MODES[1]); this._snd('btn_back'); return; }
    this._leaving = true;
    this._snd('transition', { tailFade: 1.2 });
    this._buzz([12, 40, 18]);
    L('launch', 'запуск classic → game1.js', ['import("./game1.js")']);

    const sets = {};
    this._sets.forEach((v, k) => {
      sets[k] = { kind: v.kind, albedo: v.albedo, normalHeight: v.normalHeight, orm: v.orm, found: v.found };
    });
    const payload = {
      mode: 'one_player',
      variant: 'classic',
      difficulty: this._profile.difficulty,
      controls: this._profile.controls,
      quality: this._profile.quality,
      subtitles: !!this._profile.subtitles,
      hints: !!this._profile.hints,
      gore: !!this._profile.gore,
      shake: this._profile.shake,
      textureConvention: { albedo: 'texture.png', normalHeight: 'texture-1.png', orm: 'texture-2.png' },
      textureSets: sets
    };

    const gp = import('./game1.js').catch(e => {
      L('launch-missing', 'game1.js не загружен', ["import('./game1.js')"], e, 'error');
      return { __err: e };
    });

    await this.leave();
    const mod = await gp;
    if (mod && mod.__err) {
      if (window.WError?.blockLoad) WError.blockLoad('game1.js', mod.__err);
      else if (window.WError?.runtime) WError.runtime('game1 load failed', mod.__err);
      return;
    }
    const entry = mod?.Game1 || mod?.Game || mod?.default;
    if (entry && typeof entry.start === 'function') {
      try { await entry.start(payload); }
      catch (e) {
        L('launch-crash', 'game1 упал при старте', ['Game1.start()'], e, 'error');
        if (window.WError?.blockLoad) WError.blockLoad('game1.js', e);
      }
    } else {
      const e = new Error('game1.js не экспортирует Game1.start / Game.start');
      L('launch-missing', e.message, ['mod.Game1.start(...)'], e, 'error');
      if (window.WError?.blockLoad) WError.blockLoad('game1.js', e);
    }
  },

  // ---------- стили ----------
  _css() { return `
.sel{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;
  --void:#08060b;--crypt:#120d18;--slab:#1b1424;--slab2:#241a30;--edge:#3a2a49;--edge2:#54395f;
  --blood:#c81f2e;--blood2:#ff4a52;--ember:#ff7a3d;--gold:#d9a441;--gold2:#f4d488;
  --ecto:${GREEN};--spec:#63b3ff;--violet:#8a5cf0;--bone:#f0e7d5;--ash:#a2937c;--dim:#6f6250;
  --glow:.85;
  background:var(--void);color:var(--bone);
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
  -webkit-font-smoothing:antialiased;}
.sel-fog{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;}
.sel-aurora{position:absolute;inset:-10%;z-index:1;pointer-events:none;opacity:calc(.55*var(--glow));
  background:
    radial-gradient(46% 38% at 14% 8%,rgba(217,164,65,.22),transparent 62%),
    radial-gradient(52% 44% at 88% 22%,rgba(200,31,46,.26),transparent 66%),
    radial-gradient(60% 50% at 50% 108%,rgba(138,92,240,.24),transparent 70%),
    radial-gradient(38% 30% at 76% 88%,rgba(91,229,132,.14),transparent 68%);
  animation:sel-drift 26s ease-in-out infinite alternate;filter:blur(14px);}
@keyframes sel-drift{0%{transform:translate3d(-2%,-1%,0) scale(1.02)}100%{transform:translate3d(2%,2%,0) scale(1.08)}}
.sel-grain{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:.16;mix-blend-mode:overlay;
  background-image:repeating-conic-gradient(rgba(255,255,255,.06) 0% 25%,rgba(0,0,0,.06) 0% 50%);
  background-size:3px 3px;}
.sel>*:not(.sel-fog):not(.sel-aurora):not(.sel-grain):not(#sel-veil){position:relative;z-index:3;}

.sel-top{display:flex;align-items:center;gap:12px;flex-shrink:0;
  padding:10px 16px;padding-top:calc(10px + env(safe-area-inset-top));
  background:linear-gradient(180deg,rgba(8,6,11,.92),rgba(8,6,11,.35) 78%,transparent);}
.sel-title{flex:1;text-align:center;line-height:1.15;}
.sel-title b{display:block;font-size:19px;font-weight:800;letter-spacing:.02em;
  background:linear-gradient(96deg,var(--bone),var(--gold2) 42%,var(--blood2));
  -webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 0 calc(10px*var(--glow)) rgba(217,164,65,.35));}
.sel-title i{display:block;font-style:normal;font-size:9.5px;letter-spacing:.24em;text-transform:uppercase;color:var(--dim);margin-top:3px;}

.btn{position:relative;height:40px;padding:0 18px;border-radius:12px;cursor:pointer;overflow:hidden;
  font:inherit;font-size:13px;font-weight:800;letter-spacing:.03em;color:var(--bone);
  display:inline-flex;align-items:center;justify-content:center;gap:8px;
  background:linear-gradient(160deg,var(--slab2),var(--slab));border:1px solid var(--edge2);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 8px 22px rgba(0,0,0,.5);
  transition:transform .22s cubic-bezier(.22,.9,.24,1),filter .18s,border-color .2s,box-shadow .2s;
  --gx:50%;--gy:50%;}
.btn::after{content:'';position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(120px 70px at var(--gx) var(--gy),rgba(255,255,255,.28),transparent 70%);
  opacity:0;transition:opacity .2s;}
.btn.pressed::after{opacity:1;}
.btn:hover{border-color:var(--gold);filter:brightness(1.14);transform:translateY(-1px);}
.btn:active,.btn.pressed{transform:scale(.95);}
.btn:focus-visible{outline:2px solid var(--gold);outline-offset:3px;}
.btn .ico{font-size:19px;line-height:1;margin-top:-2px;}
.btn.ghost{background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border-color:var(--edge2);}
.btn.dgr{background:linear-gradient(160deg,rgba(200,31,46,.34),rgba(120,12,20,.16));border-color:rgba(255,90,90,.5);color:#ffd9d9;}
.btn.wide{width:100%;}
.btn:disabled{opacity:.5;cursor:default;filter:grayscale(.5);}
.start-rip{position:absolute;top:var(--gy,50%);left:var(--gx,50%);width:10px;height:10px;border-radius:50%;
  transform:translate(-50%,-50%);border:1.5px solid rgba(255,255,255,.7);opacity:0;pointer-events:none;}
.btn.rip .start-rip{animation:sel-rip .6s cubic-bezier(.22,.9,.24,1);}
@keyframes sel-rip{0%{width:10px;height:10px;opacity:.8}100%{width:300px;height:150px;opacity:0}}

.mute{height:36px;padding:0 15px;border-radius:999px;cursor:pointer;font:inherit;font-size:11.5px;font-weight:800;
  letter-spacing:.04em;background:linear-gradient(160deg,rgba(91,229,132,.2),rgba(91,229,132,.05));
  border:1px solid rgba(91,229,132,.5);color:var(--ecto);transition:.18s;white-space:nowrap;}
.mute.off{background:linear-gradient(160deg,rgba(200,31,46,.2),rgba(200,31,46,.05));border-color:rgba(255,74,82,.5);color:var(--blood2);}
.mute:hover{filter:brightness(1.2);}
.mute:active{transform:scale(.95);}
.mute:focus-visible{outline:2px solid var(--ecto);outline-offset:3px;}

.sel-body{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 318px;gap:14px;
  padding:4px 16px 0;min-height:0;}
.sel-modes{overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:2px 4px 18px 2px;
  scrollbar-width:thin;scrollbar-color:var(--blood) rgba(255,255,255,.05);}
.sel-modes::-webkit-scrollbar,.panel-b::-webkit-scrollbar{width:9px;}
.sel-modes::-webkit-scrollbar-track,.panel-b::-webkit-scrollbar-track{background:rgba(255,255,255,.04);border-radius:9px;}
.sel-modes::-webkit-scrollbar-thumb{border-radius:9px;border:2px solid transparent;background-clip:padding-box;
  background:linear-gradient(180deg,var(--blood2),var(--violet));}
.panel-b::-webkit-scrollbar-thumb{border-radius:9px;border:2px solid transparent;background-clip:padding-box;
  background:linear-gradient(180deg,var(--gold2),var(--blood));}
.sel-modes::-webkit-scrollbar-thumb:hover,.panel-b::-webkit-scrollbar-thumb:hover{
  background:linear-gradient(180deg,var(--gold2),var(--blood2));background-clip:padding-box;}

.mode{position:relative;display:grid;grid-template-columns:190px minmax(0,1fr);gap:14px;cursor:pointer;
  padding:12px;border-radius:16px;overflow:hidden;
  background:linear-gradient(158deg,rgba(36,26,48,.92),rgba(18,13,24,.94));
  border:1px solid var(--edge);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 14px 34px rgba(0,0,0,.55);
  transition:transform .26s cubic-bezier(.22,.9,.24,1),border-color .24s,box-shadow .24s,filter .24s;
  animation:sel-in .5s cubic-bezier(.22,.9,.24,1) backwards;animation-delay:calc(var(--i)*70ms + 80ms);}
@keyframes sel-in{from{opacity:0;transform:translateY(18px) scale(.985)}to{opacity:1;transform:none}}
.mode-edge{position:absolute;left:0;top:0;bottom:0;width:4px;
  background:linear-gradient(180deg,var(--blood),var(--gold) 55%,var(--violet));opacity:.5;transition:opacity .24s;}
.mode:hover{transform:translateY(-2px);border-color:var(--edge2);}
.mode.on{border-color:var(--gold);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 0 0 1px rgba(217,164,65,.35),0 18px 44px rgba(200,31,46,.28);}
.mode.on .mode-edge{opacity:1;}
.mode:focus-visible{outline:2px solid var(--gold);outline-offset:3px;}
.mode.pressed{transform:scale(.99);}
.mode.soon{filter:grayscale(.72) brightness(.78);}
.mode.soon.on{filter:grayscale(.4) brightness(.9);border-color:var(--violet);}
.mode-art{position:relative;border-radius:11px;overflow:hidden;border:1px solid var(--edge);background:#0a0710;}
.mode-art canvas{display:block;width:100%;height:auto;}
.mode-tag{position:absolute;left:8px;top:8px;padding:3px 9px;border-radius:999px;font-size:9.5px;font-weight:800;
  letter-spacing:.12em;text-transform:uppercase;backdrop-filter:blur(6px);}
.mode-tag.ok{background:rgba(91,229,132,.18);border:1px solid rgba(91,229,132,.55);color:var(--ecto);}
.mode-tag.soon{background:rgba(138,92,240,.2);border:1px solid rgba(138,92,240,.6);color:#c9b3ff;}
.mode-body{display:flex;flex-direction:column;gap:7px;min-width:0;}
.mode-head h3{font-size:17px;font-weight:800;letter-spacing:-.2px;line-height:1.2;}
.mode-sub{font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:var(--gold);}
.mode-body p{font-size:12.5px;line-height:1.55;color:rgba(240,231,213,.74);}
.mode-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;}
.mode-meta span{font-size:10px;font-weight:700;padding:3px 9px;border-radius:7px;
  background:rgba(255,255,255,.05);border:1px solid var(--edge);color:var(--ash);}
.stamp{position:absolute;right:14px;top:50%;transform:translateY(-50%) rotate(-13deg);
  font-size:15px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;
  padding:7px 14px;border:2.5px solid rgba(200,31,46,.75);border-radius:7px;color:rgba(255,90,90,.85);
  background:rgba(200,31,46,.08);pointer-events:none;text-shadow:0 2px 8px rgba(0,0,0,.6);}

.sel-panel{display:flex;flex-direction:column;min-height:0;border-radius:16px;overflow:hidden;
  background:linear-gradient(160deg,rgba(27,20,36,.94),rgba(12,9,17,.96));
  border:1px solid var(--edge);box-shadow:0 18px 44px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06);}
.panel-h{padding:12px 14px 10px;border-bottom:1px solid var(--edge);
  background:linear-gradient(150deg,rgba(200,31,46,.16),rgba(217,164,65,.07) 60%,transparent);}
.panel-h h2{font-size:11.5px;letter-spacing:.17em;text-transform:uppercase;font-weight:800;color:var(--gold2);}
.panel-h p{font-size:10px;color:var(--dim);margin-top:4px;line-height:1.45;}
.panel-b{flex:1;overflow-y:auto;padding:10px 14px 16px;scrollbar-width:thin;scrollbar-color:var(--gold) rgba(255,255,255,.05);}
.grp{margin:15px 0 8px;font-size:9px;letter-spacing:.2em;text-transform:uppercase;color:var(--blood2);
  font-weight:800;display:flex;align-items:center;gap:8px;}
.grp::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,var(--edge2),transparent);}
.grp:first-child{margin-top:2px;}
.row{margin-bottom:11px;}
.row label{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;color:var(--ash);margin-bottom:5px;}
.row label b{color:var(--bone);font-weight:800;font-variant-numeric:tabular-nums;font-size:10.5px;}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:20px;background:transparent;cursor:pointer;}
input[type=range]::-webkit-slider-runnable-track{height:5px;border-radius:5px;
  background:linear-gradient(90deg,var(--blood),var(--gold) 55%,var(--edge2));}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:15px;height:15px;margin-top:-5px;border-radius:50%;
  background:var(--bone);border:2px solid var(--gold);box-shadow:0 0 calc(9px*var(--glow)) rgba(217,164,65,.8);transition:.14s;}
input[type=range]::-webkit-slider-thumb:hover{background:var(--gold2);transform:scale(1.2);}
input[type=range]::-moz-range-track{height:5px;border-radius:5px;background:linear-gradient(90deg,var(--blood),var(--gold) 55%,var(--edge2));}
input[type=range]::-moz-range-thumb{width:13px;height:13px;border:2px solid var(--gold);border-radius:50%;background:var(--bone);}
select,input[type=text]{width:100%;height:32px;padding:0 10px;border-radius:9px;background:var(--slab);
  color:var(--bone);border:1px solid var(--edge2);font:inherit;font-size:11.5px;}
input[type=text]{font-family:ui-monospace,'SF Mono',Consolas,monospace;font-size:10.5px;}
select:focus,input[type=text]:focus{outline:none;border-color:var(--gold);}
.seg3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}
.seg3 button{height:34px;border-radius:9px;border:1px solid var(--edge2);background:var(--slab);
  color:var(--ash);font:inherit;font-size:11px;font-weight:800;cursor:pointer;transition:.16s;}
.seg3 button:hover{color:var(--bone);border-color:var(--gold);}
.seg3 button.on{background:linear-gradient(160deg,var(--blood),#7c0f18);border-color:var(--blood2);color:#fff;
  box-shadow:0 0 calc(14px*var(--glow)) rgba(200,31,46,.5);}
.diff-desc{font-size:10.5px;line-height:1.5;color:var(--ash);margin-top:7px;min-height:32px;}
.tg{display:flex;align-items:center;justify-content:space-between;padding:7px 0;font-size:11px;color:var(--ash);cursor:pointer;}
.tg input{display:none;}
.sw{width:38px;height:20px;border-radius:999px;background:var(--edge2);position:relative;transition:.2s;flex-shrink:0;}
.sw::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dim);transition:.2s;}
.tg input:checked+.sw{background:linear-gradient(90deg,var(--blood),var(--ecto));}
.tg input:checked+.sw::after{left:20px;background:#fff;}
.btns{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}
.btns .btn{height:34px;font-size:11px;padding:0 10px;}
.hintline{font-size:10px;line-height:1.5;color:var(--dim);margin-bottom:9px;}
.hintline code{color:var(--gold2);background:rgba(217,164,65,.1);padding:1px 5px;border-radius:5px;font-size:9.5px;}
.setslots{display:flex;flex-direction:column;gap:6px;}
.slot{display:grid;grid-template-columns:38px minmax(0,1fr) auto;gap:9px;align-items:center;
  padding:6px;border-radius:9px;background:rgba(255,255,255,.03);border:1px solid var(--edge);}
.slot.ok{border-color:rgba(91,229,132,.4);}
.slot.miss{border-color:rgba(200,31,46,.32);}
.slot-thumb{width:38px;height:30px;border-radius:6px;overflow:hidden;background:#0a0710;
  display:flex;align-items:center;justify-content:center;border:1px solid var(--edge);}
.slot-thumb img{width:100%;height:100%;object-fit:cover;display:block;}
.slot-thumb span{color:var(--dim);font-size:14px;}
.slot-txt b{display:block;font-size:10px;font-family:ui-monospace,'SF Mono',Consolas,monospace;color:var(--bone);}
.slot-txt i{display:block;font-style:normal;font-size:9px;color:var(--dim);margin-top:1px;}
.slot-state{font-size:9.5px;font-weight:800;color:var(--ash);white-space:nowrap;}
.slot.ok .slot-state{color:var(--ecto);}
.slot.miss .slot-state{color:var(--blood2);}
.setverdict{margin-top:9px;padding:8px 10px;border-radius:9px;font-size:10.5px;font-weight:700;line-height:1.4;
  border:1px solid var(--edge2);background:rgba(255,255,255,.03);color:var(--ash);}
.setverdict[data-tone=ok]{border-color:rgba(91,229,132,.5);color:var(--ecto);background:rgba(91,229,132,.08);}
.setverdict[data-tone=warn]{border-color:rgba(217,164,65,.5);color:var(--gold2);background:rgba(217,164,65,.08);}
.setverdict[data-tone=danger]{border-color:rgba(200,31,46,.5);color:var(--blood2);background:rgba(200,31,46,.08);}
.setverdict[data-tone=info]{border-color:rgba(99,179,255,.45);color:var(--spec);background:rgba(99,179,255,.07);}
.discovered{display:flex;flex-wrap:wrap;gap:5px;margin-top:9px;}
.disc{padding:4px 8px;border-radius:7px;border:1px solid var(--edge2);background:var(--slab);
  color:var(--ash);font:inherit;font-size:9.5px;cursor:pointer;transition:.15s;max-width:100%;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.disc:hover{color:var(--gold2);border-color:var(--gold);}
.disc-empty{font-size:9.5px;color:var(--dim);line-height:1.5;}

.sel-launch{flex-shrink:0;display:flex;align-items:center;gap:14px;
  padding:10px 16px;padding-bottom:calc(10px + env(safe-area-inset-bottom));
  background:linear-gradient(0deg,rgba(8,6,11,.96),rgba(8,6,11,.55) 70%,transparent);
  border-top:1px solid var(--edge);}
.launch-info{min-width:0;flex-shrink:1;}
.launch-info b{display:block;font-size:14px;font-weight:800;color:var(--bone);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.launch-info span{display:block;font-size:10px;color:var(--ash);margin-top:2px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.launch-keys{flex:1;text-align:center;font-size:9.5px;color:var(--dim);letter-spacing:.04em;}
.btn.start{height:48px;padding:0 34px;font-size:15px;border-radius:13px;
  background:linear-gradient(160deg,var(--blood2),var(--blood) 45%,#7c0f18);
  border-color:rgba(255,140,140,.6);color:#fff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 10px 30px rgba(200,31,46,.45),
             0 0 calc(26px*var(--glow)) rgba(255,74,82,.35);}
.btn.start:hover{filter:brightness(1.15);}
.btn.start.locked{background:linear-gradient(160deg,#3a3050,#221a33);border-color:var(--edge2);
  color:var(--ash);box-shadow:none;}

.soon-sheet{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
  padding:24px;background:rgba(6,4,10,0);pointer-events:none;transition:background .28s ease;}
.soon-sheet.on{background:rgba(6,4,10,.78);pointer-events:auto;backdrop-filter:blur(7px);}
.soon-card{width:min(92%,380px);padding:22px;border-radius:20px;text-align:center;
  background:linear-gradient(160deg,rgba(40,28,54,.96),rgba(16,11,22,.98));
  border:1px solid var(--edge2);box-shadow:0 30px 70px rgba(0,0,0,.7);
  transform:scale(.9) translateY(10px);opacity:0;transition:.3s cubic-bezier(.22,.9,.24,1);}
.soon-sheet.on .soon-card{transform:none;opacity:1;}
.soon-stamp{display:inline-block;margin-bottom:12px;padding:6px 14px;border:2.5px solid rgba(138,92,240,.8);
  border-radius:7px;color:#c9b3ff;font-size:12px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;
  transform:rotate(-6deg);background:rgba(138,92,240,.1);}
.soon-card h3{font-size:18px;font-weight:800;margin-bottom:8px;}
.soon-card p{font-size:12px;line-height:1.6;color:var(--ash);margin-bottom:16px;}

.sel-toast{position:absolute;left:50%;top:64px;transform:translate(-50%,-12px);z-index:70;
  padding:9px 18px;border-radius:999px;font-size:11.5px;font-weight:800;opacity:0;pointer-events:none;
  transition:.28s;backdrop-filter:blur(10px);max-width:88%;text-align:center;
  background:rgba(18,13,24,.95);border:1px solid var(--edge2);color:var(--ash);}
.sel-toast.on{opacity:1;transform:translate(-50%,0);}
.sel-toast[data-tone=ok]{border-color:rgba(91,229,132,.6);color:var(--ecto);}
.sel-toast[data-tone=warn]{border-color:rgba(217,164,65,.6);color:var(--gold2);}
.sel-toast[data-tone=danger]{border-color:rgba(200,31,46,.6);color:var(--blood2);}
.sel-toast[data-tone=info]{border-color:rgba(99,179,255,.55);color:var(--spec);}

@media (max-width:1000px){
  .sel-body{grid-template-columns:minmax(0,1fr) 280px;}
  .mode{grid-template-columns:150px minmax(0,1fr);}
}
@media (max-width:820px){
  .sel-body{grid-template-columns:minmax(0,1fr);overflow-y:auto;padding-bottom:6px;
    scrollbar-width:thin;scrollbar-color:var(--blood) rgba(255,255,255,.05);}
  .sel-body::-webkit-scrollbar{width:9px;}
  .sel-body::-webkit-scrollbar-track{background:rgba(255,255,255,.04);border-radius:9px;}
  .sel-body::-webkit-scrollbar-thumb{border-radius:9px;border:2px solid transparent;background-clip:padding-box;
    background:linear-gradient(180deg,var(--blood2),var(--violet));}
  .sel-modes{overflow:visible;padding-bottom:4px;}
  .sel-panel{max-height:none;}
  .panel-b{overflow:visible;}
  .launch-keys{display:none;}
  .mode{grid-template-columns:132px minmax(0,1fr);gap:11px;padding:10px;}
  .mode-body p{font-size:11.5px;}
  .stamp{font-size:12px;padding:5px 10px;right:10px;}
}
@media (max-width:560px){
  .sel-top{gap:8px;padding-left:10px;padding-right:10px;}
  .sel-title b{font-size:16px;}
  .sel-title i{display:none;}
  .btn{height:36px;padding:0 13px;font-size:12px;}
  .mute{height:32px;padding:0 11px;font-size:10.5px;}
  .sel-body{padding:4px 10px 0;}
  .mode{grid-template-columns:1fr;}
  .mode-art{max-height:132px;}
  .mode-art canvas{height:132px;object-fit:cover;}
  .stamp{top:auto;bottom:12px;right:12px;transform:rotate(-8deg);}
  .sel-launch{gap:10px;padding-left:10px;padding-right:10px;}
  .btn.start{height:44px;padding:0 22px;font-size:14px;}
  .launch-info b{font-size:12.5px;}
  .launch-info span{font-size:9px;}
}
@media (prefers-reduced-motion:reduce){
  .sel-aurora{animation:none;}
  .mode{animation:none;}
  .btn,.mode,.seg3 button,.soon-card,.sel-toast{transition:none;}
}
`; }
};

window.Select = Select;
