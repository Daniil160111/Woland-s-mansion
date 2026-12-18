// Блоки/select.js
// ============================================================================
// Woland's Mansion — выбор режима (УПРОЩЁННЫЙ, исправленный под низкий ландшафт).
// ----------------------------------------------------------------------------
// • Убраны список режимов и панель параметров/текстур — на 823x384 они обрезались.
// • Одна кнопка «ИГРАТЬ» → затемнение 1.5 с + затухание музыки → game1.js.
// • select НЕ проверяет game1 глубоко: только import + вызов start(payload).
//   При ошибке импорта/старта — откат затемнения, чтобы не залипать на чёрном.
// • Атмосфера сохранена: WebGL-туман, аврора, зерно, процедурная обложка особняка.
// • Сложность (Свеча/Особняк/Бал) сохраняется в localStorage и уходит в payload.
// ============================================================================

const MUSIC_ID = 'menu_game_settings_theme';
const GREEN = '#5BE584';
const DIFFS = [
  { id: 'easy',      label: 'Свеча',   desc: 'Воланд медлителен, урон снижен.' },
  { id: 'normal',    label: 'Особняк', desc: 'Задуманный баланс особняка.' },
  { id: 'nightmare', label: 'Бал',     desc: 'Без подсказок, свет гаснет быстрее.' }
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (a, m, c, e, lv) => {
  try {
    if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('select', a, m, c, e);
  } catch (x) {}
};

// ============================================================================
// ★ ТУМАН (WebGL, как раньше — самоcontained, работает) ★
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
  _size() {
    const cv = this._cv, gl = this._gl; if (!cv || !gl) return;
    const w = Math.max(240, innerWidth), h = Math.max(160, innerHeight);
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
// ★ ОБЛОЖКА ОСОБНЯКА (процедурная, как раньше) ★
// ============================================================================
function rng(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
function paintMansion(cv) {
  const W = cv.width = 420, H = cv.height = 240;
  const c = cv.getContext('2d');
  const R = rng(977 + 13);
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1a0f26'); sky.addColorStop(.45, '#2a1220'); sky.addColorStop(1, '#0a0710');
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  const mx = W * .78, my = H * .26;
  const mg = c.createRadialGradient(mx, my, 2, mx, my, 62);
  mg.addColorStop(0, 'rgba(255,236,196,.95)'); mg.addColorStop(.22, 'rgba(255,206,140,.42)'); mg.addColorStop(1, 'rgba(255,180,90,0)');
  c.fillStyle = mg; c.beginPath(); c.arc(mx, my, 62, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f6e2b8'; c.beginPath(); c.arc(mx, my, 17, 0, Math.PI * 2); c.fill();
  for (let i = 0; i < 90; i++) {
    c.globalAlpha = .12 + R() * .5;
    c.fillStyle = R() > .7 ? '#ffd9a0' : '#cfe0ff';
    c.fillRect(R() * W, R() * H * .55, 1.3, 1.3);
  }
  c.globalAlpha = 1;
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
  _on: false, _leaving: false, _lock: 0, _vib: false,
  _lay: null, _mus: null, _mt: 0, _vis: null, _key: null,
  _muted: false, _savedVol: null, _diff: 'normal',

  _buzz(ms) { if (!this._vib) return; try { navigator.vibrate(ms); } catch (e) {} },
  _engine() { const e = window.SoundsEngine; if (!e) return null; try { e.init(); } catch (x) {} return e; },
  _snd(id, opts = {}) {
    const e = window.SoundsEngine; if (!e || !id) return;
    const now = performance.now(); if (now < this._lock) return;
    this._lock = now + 110;
    try { e.play(id, Object.assign({ type: 'effects', volume: 1 }, opts)); } catch (x) {}
  },
  _lin(p) {
    const S = window.Settings;
    if (S?.volumeToLinear) return S.volumeToLinear(p);
    const v = clamp(p ?? 100, 0, 150);
    return v <= 100 ? v / 100 : Math.pow(10, .12 * (v - 100) / 20);
  },
  _baseMusic() { const b = window.Settings?.bases?.music; return typeof b === 'number' ? b : 0.85; },
  _baseEffects() { const b = window.Settings?.bases?.effects; return typeof b === 'number' ? b : 1.25; },

  _fade(bus, to, ms) {
    const e = window.SoundsEngine; if (!e?.ctx) return;
    const safe = Math.max(0, Number(to) || 0);
    try { e.volumes[bus] = safe; } catch (x) {}
    const n = bus === 'music' ? e.masterMusic : e.masterEffects;
    if (!n?.gain) { try { e.setMasterVolume(bus, safe); } catch (x) {} return; }
    const t = e.ctx.currentTime;
    try {
      n.gain.cancelScheduledValues(t);
      n.gain.setValueAtTime(Math.max(1e-4, n.gain.value), t);
      n.gain.linearRampToValueAtTime(Math.max(1e-4, safe), t + Math.max(.001, ms / 1000));
    } catch (x) { try { e.setMasterVolume(bus, safe); } catch (y) {} }
  },
  _stopOtherMusic() {
    const e = window.SoundsEngine; if (!e?.activeSounds) return;
    e.activeSounds.forEach(s => {
      try {
        const rec = e._chains?.get?.(s);
        if (rec && rec.type === 'music' && rec.id !== MUSIC_ID) e.stop(s);
      } catch (x) {}
    });
  },
  async _startMusic() {
    const e = this._engine(); if (!e) return;
    this._stopOtherMusic();
    const tok = ++this._mt;
    for (let i = 0; i < 400 && this._on; i++) {
      if (e.loadedBuffers?.[MUSIC_ID]) break;
      await sleep(90);
    }
    if (tok !== this._mt || !this._on || !e.loadedBuffers?.[MUSIC_ID]) return;
    try {
      e.setMasterVolume('music', 0);
      const s = e.play(MUSIC_ID, { type: 'music', loop: true, volume: 1, loopEndOffset: 0 });
      if (!s) return;
      this._mus = s;
      try { s.loop = true; } catch (x) {}
      this._fade('music', this._muted ? 0 : this._baseMusic() * this._lin(window.Settings?.current?.masterVolume ?? 100), 900);
      L('music-start', 'тема выбора запущена', ['SoundsEngine.play(' + MUSIC_ID + ')']);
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
      this._fade('effects', this._baseEffects() * this._lin(S.effectsVolume ?? 115), 220);
    }
    const b = this._lay?.querySelector('#sel-mute');
    if (b) {
      b.classList.toggle('off', this._muted);
      b.textContent = this._muted ? '✕' : '♪';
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
  _startImpl() {
    const box = document.getElementById('game-container');
    if (!box) throw new Error('game-container not found');
    this._clearTimers?.();
    this._on = true; this._leaving = false; this.isMounted = true;
    this._lock = 0; this._muted = false; this._savedVol = null;
    this._vib = !!navigator.vibrate;
    this._loadDiff();
    this._engine();
    try { window.Settings?.init?.(); } catch (e) {}
    this._shell(box);
    this._lay = box.querySelector('.sel');
    Fog.mount(this._lay, 1.0);
    paintMansion(this._lay.querySelector('#sel-art'));
    this._wire();
    this._startMusic();
    if (this._lay.animate) this._lay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });

    this._vis = () => {
      const e = window.SoundsEngine; if (!this._on || !e?.ctx) return;
      if (document.hidden) { try { e.ctx.suspend(); } catch (x) {} }
      else { try { e.ctx.resume(); } catch (x) {} }
    };
    document.addEventListener('visibilitychange', this._vis);
    this._key = ev => {
      if (!this._on || this._leaving) return;
      if (ev.key === 'Escape') { ev.preventDefault(); this._back(); }
      else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); this._play(); }
      else if (ev.key === '1') this._setDiff('easy');
      else if (ev.key === '2') this._setDiff('normal');
      else if (ev.key === '3') this._setDiff('nightmare');
    };
    document.addEventListener('keydown', this._key);
    L('open', 'выбор режима открыт (упрощённый)', ['Select.start()']);
  },

  _loadDiff() {
    try { const v = localStorage.getItem('woland_diff'); if (DIFFS.some(d => d.id === v)) this._diff = v; } catch (e) {}
  },
  _saveDiff() { try { localStorage.setItem('woland_diff', this._diff); } catch (e) {} },
  _setDiff(id) {
    if (!DIFFS.some(d => d.id === id)) return;
    this._diff = id; this._saveDiff();
    this._lay?.querySelectorAll('#sel-diff button').forEach(b => b.classList.toggle('on', b.dataset.d === id));
    const d = DIFFS.find(x => x.id === id);
    const el = this._lay?.querySelector('#sel-diff-desc'); if (el) el.textContent = d ? d.desc : '';
    this._snd('btn_select'); this._buzz(8);
  },

  // ---------- разметка ----------
  _shell(box) {
    box.innerHTML = `
<div class="sel">
  <div class="sel-aurora" aria-hidden="true"></div>
  <div class="sel-grain" aria-hidden="true"></div>
  <button class="sel-corner sel-back" id="sel-back" type="button" aria-label="Назад">‹ Назад</button>
  <button class="sel-corner sel-mute" id="sel-mute" type="button" aria-pressed="true">♪</button>
  <div class="sel-center">
    <canvas class="sel-art" id="sel-art" aria-hidden="true"></canvas>
    <h1 class="sel-title">WOLAND'S MANSION</h1>
    <p class="sel-sub">Классический режим · одиночное прохождение</p>
    <div class="sel-diff" id="sel-diff" role="group" aria-label="Сложность">
      ${DIFFS.map(d => `<button type="button" data-d="${d.id}">${esc(d.label)}</button>`).join('')}
    </div>
    <p class="sel-diff-desc" id="sel-diff-desc"></p>
    <button class="sel-play" id="sel-play" type="button">
      <span class="sel-play-face">ИГРАТЬ</span>
      <span class="sel-play-rip"></span>
    </button>
    <p class="sel-hint">Enter — играть · Esc — назад · 1·2·3 — сложность</p>
  </div>
  <div class="sel-veil" id="sel-veil"></div>
  <div class="sel-toast" id="sel-toast" role="status"></div>
</div>
<style>${this._css()}</style>`;
    this._setDiff(this._diff);
    const d = DIFFS.find(x => x.id === this._diff);
    const el = box.querySelector('#sel-diff-desc'); if (el && d) el.textContent = d.desc;
  },

  _wire() {
    const b = this._lay;
    const press = e => {
      const el = e.target.closest('.sel-play, .sel-diff button, .sel-corner');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--gx', (((e.clientX - r.left) / Math.max(1, r.width)) * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (((e.clientY - r.top) / Math.max(1, r.height)) * 100).toFixed(1) + '%');
      el.classList.add('pressed');
      if (el.classList.contains('sel-play')) { el.classList.remove('rip'); void el.offsetWidth; el.classList.add('rip'); }
      this._buzz(6);
    };
    b.addEventListener('pointerdown', press, true);
    const up = e => { const el = e.target?.closest?.('.sel-play, .sel-diff button, .sel-corner'); if (el) el.classList.remove('pressed'); };
    b.addEventListener('pointerup', up, true);
    b.addEventListener('pointercancel', up, true);
    b.addEventListener('pointerleave', up, true);

    b.querySelector('#sel-back').onclick = () => this._back();
    b.querySelector('#sel-play').onclick = () => this._play();
    b.querySelector('#sel-mute').onclick = () => {
      this._muted = !this._muted; this._applyMute();
      if (!this._muted) this._snd('btn_select');
      this._buzz(8);
    };
    b.querySelector('#sel-diff').onclick = e => {
      const btn = e.target.closest('button'); if (!btn) return;
      this._setDiff(btn.dataset.d);
    };
  },

  _toast(msg, tone) {
    const t = this._lay?.querySelector('#sel-toast'); if (!t) return;
    t.textContent = msg; t.dataset.tone = tone || 'info'; t.classList.add('on');
    clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2200);
  },

  // ---------- переход назад ----------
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

  // ---------- ИГРАТЬ: затемнение 1.5с + затухание музыки → game1 ----------
  async _play() {
    if (this._leaving) return;
    this._leaving = true;
    this._snd('transition', { tailFade: 1.2 });
    this._buzz([12, 40, 18]);
    L('launch', 'запуск classic → game1.js', ['import("./game1.js")']);

    // импорт стартует параллельно с затемнением
    const gp = import('./game1.js').catch(e => ({ __err: e }));

    // затемнение + затухание музыки одновременно, 1.5 с
    this._fade('music', 0, 1500);
    this._fade('effects', 0, 1500);
    const veil = this._lay?.querySelector('#sel-veil');
    if (veil) { veil.style.transition = 'opacity 1.5s ease'; await nextFrame(); veil.style.opacity = '1'; }
    await sleep(1500);

    const mod = await gp;
    if (mod && mod.__err) {
      // ошибка загрузки блока — откат, чтобы не залипать на чёрном
      L('launch-missing', 'game1.js не загружен', ["import('./game1.js')"], mod.__err, 'error');
      if (window.WError?.blockLoad) WError.blockLoad('game1.js', mod.__err);
      this._revealBack();
      this._toast('Не удалось загрузить игру', 'danger');
      this._leaving = false;
      return;
    }
    const entry = mod?.Game1 || mod?.Game || mod?.default;
    if (!entry || typeof entry.start !== 'function') {
      const e = new Error('game1.js не экспортирует Game1.start');
      L('launch-missing', e.message, ['mod.Game1.start(...)'], e, 'error');
      if (window.WError?.blockLoad) WError.blockLoad('game1.js', e);
      this._revealBack();
      this._toast('Игра не готова', 'danger');
      this._leaving = false;
      return;
    }

    // визуал select снимаем (tуман/слушатели), DOM оставим — game1 перезапишет контейнер
    this._teardownVisual();

    const payload = {
      mode: 'one_player', variant: 'classic',
      difficulty: this._diff,
      controls: 'auto', quality: 'high',
      subtitles: true, hints: true, gore: true, shake: 0.6,
      textureConvention: { albedo: 'texture.png', normalHeight: 'texture-1.png', orm: 'texture-2.png' },
      textureSets: {}
    };
    try { await entry.start(payload); }
    catch (e) {
      L('launch-crash', 'game1 упал при старте', ['Game1.start()'], e, 'error');
      if (window.WError?.blockLoad) WError.blockLoad('game1.js', e);
      // если game1 не успел отрисовать свой контейнер — вернём select
      const box = document.getElementById('game-container');
      if (box && !box.querySelector('canvas')) { this._revealBack(); this._toast('Игра не запустилась', 'danger'); this._leaving = false; }
    }
  },

  _revealBack() {
    const veil = this._lay?.querySelector('#sel-veil');
    if (veil) { veil.style.transition = 'opacity .6s ease'; veil.style.opacity = '0'; }
    if (!this._muted) {
      this._fade('music', this._baseMusic() * this._lin(window.Settings?.current?.masterVolume ?? 100), 600);
      this._fade('effects', this._baseEffects() * this._lin(window.Settings?.current?.effectsVolume ?? 115), 600);
    }
    if (!this._lay?.querySelector('.sel-fog')) Fog.mount(this._lay, 1.0);
  },

  _teardownVisual() {
    Fog.unmount();
    if (this._vis) { document.removeEventListener('visibilitychange', this._vis); this._vis = null; }
    if (this._key) { document.removeEventListener('keydown', this._key); this._key = null; }
  },

  async leave() {
    if (this._leaving && this._lay?.querySelector('#sel-veil')?.style.opacity === '1') {
      // уже в процессе перехода в игру — только снять визуал
      this._teardownVisual(); this.isMounted = false; this._on = false; return;
    }
    this._leaving = true; this._on = false; this.isMounted = false;
    const F = 700;
    this._stopMusic(F);
    let v = this._lay?.querySelector('#sel-veil');
    if (!v) {
      v = document.createElement('div'); v.id = 'sel-veil';
      v.style.cssText = 'position:absolute;inset:0;z-index:99;background:#05040a;opacity:0;pointer-events:none;transition:opacity ' + F + 'ms cubic-bezier(.4,0,.2,1)';
      (this._lay || document.body).appendChild(v);
    }
    await nextFrame(); await nextFrame();
    v.style.opacity = '1';
    await sleep(F);
    this._teardownVisual();
    this._mus = null; this._lay = null;
  },

  // ---------- стили (адаптив под низкий ландшафт 823x384) ----------
  _css() { return `
.sel{position:absolute;inset:0;overflow:hidden;
--void:#08060b;--crypt:#120d18;--slab:#1b1424;--slab2:#241a30;--edge:#3a2a49;--edge2:#54395f;
--blood:#c81f2e;--blood2:#ff4a52;--ember:#ff7a3d;--gold:#d9a441;--gold2:#f4d488;
--ecto:${GREEN};--spec:#63b3ff;--violet:#8a5cf0;--bone:#f0e7d5;--ash:#a2937c;--dim:#6f6250;
background:var(--void);color:var(--bone);
font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
-webkit-font-smoothing:antialiased;}
.sel-fog{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;pointer-events:none;}
.sel-aurora{position:absolute;inset:-10%;z-index:1;pointer-events:none;opacity:.6;
background:
radial-gradient(46% 38% at 14% 8%,rgba(217,164,65,.22),transparent 62%),
radial-gradient(52% 44% at 88% 22%,rgba(200,31,46,.26),transparent 66%),
radial-gradient(60% 50% at 50% 108%,rgba(138,92,240,.24),transparent 70%),
radial-gradient(38% 30% at 76% 88%,rgba(91,229,132,.14),transparent 68%);
animation:sel-drift 26s ease-in-out infinite alternate;filter:blur(14px);}
@keyframes sel-drift{0%{transform:translate3d(-2%,-1%,0) scale(1.02)}100%{transform:translate3d(2%,2%,0) scale(1.08)}}
.sel-grain{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:.16;mix-blend-mode:overlay;
background-image:repeating-conic-gradient(rgba(255,255,255,.06) 0% 25%,rgba(0,0,0,.06) 0% 50%);background-size:3px 3px;}
.sel-center{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;
gap:clamp(6px,1.6vh,14px);padding:calc(env(safe-area-inset-top) + 46px) 16px calc(env(safe-area-inset-bottom) + 14px);
text-align:center;pointer-events:none;}
.sel-center>*{pointer-events:auto;}
.sel-art{aspect-ratio:7/4;height:clamp(78px,26vh,180px);width:auto;max-width:92vw;display:block;
border-radius:14px;border:1px solid var(--edge);background:#0a0710;
box-shadow:0 14px 40px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06);
filter:drop-shadow(0 0 18px rgba(200,31,46,.18));}
.sel-title{margin:0;font-size:clamp(20px,5.4vh,34px);font-weight:900;letter-spacing:.05em;line-height:1.05;
background:linear-gradient(96deg,var(--bone),var(--gold2) 42%,var(--blood2));
-webkit-background-clip:text;background-clip:text;color:transparent;
filter:drop-shadow(0 0 12px rgba(217,164,65,.35));}
.sel-sub{margin:0;font-size:clamp(9px,1.9vh,12px);letter-spacing:.2em;text-transform:uppercase;color:var(--ash);}
.sel-diff{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;}
.sel-diff button{height:clamp(28px,5.4vh,36px);padding:0 14px;border-radius:999px;cursor:pointer;
font:inherit;font-size:clamp(10px,2vh,12px);font-weight:800;letter-spacing:.04em;color:var(--ash);
background:linear-gradient(160deg,var(--slab2),var(--slab));border:1px solid var(--edge2);transition:.16s;}
.sel-diff button:hover{color:var(--bone);border-color:var(--gold);}
.sel-diff button.on{background:linear-gradient(160deg,var(--blood),#7c0f18);border-color:var(--blood2);color:#fff;
box-shadow:0 0 14px rgba(200,31,46,.5);}
.sel-diff button:active{transform:scale(.95);}
.sel-diff-desc{margin:0;font-size:clamp(9px,1.8vh,11px);color:var(--dim);min-height:14px;max-width:80vw;}
.sel-play{position:relative;margin-top:clamp(2px,1vh,8px);height:clamp(46px,9.5vh,62px);padding:0 clamp(34px,8vw,64px);
border-radius:16px;cursor:pointer;overflow:hidden;font:inherit;font-size:clamp(15px,3.4vh,20px);font-weight:900;
letter-spacing:.08em;color:#fff;border:1px solid rgba(255,140,140,.6);
background:linear-gradient(160deg,var(--blood2),var(--blood) 45%,#7c0f18);
box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 12px 34px rgba(200,31,46,.45),0 0 26px rgba(255,74,82,.35);
transition:transform .22s cubic-bezier(.22,.9,.24,1),filter .18s;--gx:50%;--gy:50%;}
.sel-play::after{content:'';position:absolute;inset:0;pointer-events:none;
background:radial-gradient(140px 80px at var(--gx) var(--gy),rgba(255,255,255,.3),transparent 70%);opacity:0;transition:opacity .2s;}
.sel-play.pressed::after{opacity:1;}
.sel-play:hover{filter:brightness(1.14);}
.sel-play:active,.sel-play.pressed{transform:scale(.96);}
.sel-play:focus-visible{outline:2px solid var(--gold);outline-offset:3px;}
.sel-play-rip{position:absolute;top:var(--gy,50%);left:var(--gx,50%);width:10px;height:10px;border-radius:50%;
transform:translate(-50%,-50%);border:1.5px solid rgba(255,255,255,.7);opacity:0;pointer-events:none;}
.sel-play.rip .sel-play-rip{animation:sel-rip .6s cubic-bezier(.22,.9,.24,1);}
@keyframes sel-rip{0%{width:10px;height:10px;opacity:.8}100%{width:340px;height:170px;opacity:0}}
.sel-hint{margin:0;font-size:clamp(8px,1.6vh,10.5px);color:var(--dim);letter-spacing:.04em;}
.sel-corner{position:absolute;z-index:4;top:calc(env(safe-area-inset-top) + 8px);height:34px;padding:0 14px;
border-radius:11px;cursor:pointer;font:inherit;font-size:12px;font-weight:800;letter-spacing:.03em;
background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.36);color:var(--gold2);
backdrop-filter:blur(8px);transition:.16s;}
.sel-corner:hover{border-color:var(--gold);filter:brightness(1.2);}
.sel-corner:active{transform:scale(.92);}
.sel-back{left:calc(env(safe-area-inset-left) + 10px);}
.sel-mute{right:calc(env(safe-area-inset-right) + 10px);color:var(--ecto);border-color:rgba(91,229,132,.45);}
.sel-mute.off{color:var(--blood2);border-color:rgba(255,74,82,.5);}
.sel-veil{position:absolute;inset:0;z-index:99;background:#05040a;opacity:0;pointer-events:none;}
.sel-toast{position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 52px);transform:translate(-50%,-12px);z-index:70;
padding:8px 16px;border-radius:999px;font-size:12px;font-weight:800;opacity:0;pointer-events:none;transition:.28s;
backdrop-filter:blur(10px);max-width:88%;text-align:center;
background:rgba(18,13,24,.95);border:1px solid var(--edge2);color:var(--ash);}
.sel-toast.on{opacity:1;transform:translate(-50%,0);}
.sel-toast[data-tone=ok]{border-color:rgba(91,229,132,.6);color:var(--ecto);}
.sel-toast[data-tone=warn]{border-color:rgba(217,164,65,.6);color:var(--gold2);}
.sel-toast[data-tone=danger]{border-color:rgba(200,31,46,.6);color:var(--blood2);}
.sel-toast[data-tone=info]{border-color:rgba(99,179,255,.55);color:var(--spec);}
/* очень низкие экраны (ландшафт телефона) — уплотняем */
@media (max-height:430px){
  .sel-art{height:clamp(64px,22vh,140px);}
  .sel-sub,.sel-hint{display:none;}
  .sel-center{gap:clamp(4px,1.2vh,10px);}
}
@media (max-height:360px){
  .sel-art{display:none;}
  .sel-diff-desc{display:none;}
}
@media (prefers-reduced-motion:reduce){
  .sel-aurora{animation:none;}
  .sel-play,.sel-diff button,.sel-corner{transition:none;}
}
`; }
};
window.Select = Select;
export default Select;
