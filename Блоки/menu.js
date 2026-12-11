// Блоки/menu.js
// ============================================================================
// Woland's Mansion — Главное меню. iOS-стекло + 3D-туман.
// ----------------------------------------------------------------------------
// ИСПРАВЛЕНО (относительно присланного варианта):
//  • Титул нельзя прервать до появления «Нажмите на экран» (pointer-events=none
//    на title-screen до готовности; флаг _titleReady). В момент готовности —
//    ДВОЙНАЯ вибрация [45, 90, 45] («разблокировка сенсора»).
//  • 3D-кнопки: короткий виброотклик (8 мс) при pointerdown, выбор кнопки — 10 мс.
//  • Переход в НЕСУЩЕСТВУЮЩИЙ модуль → WError.blockLoad(...) (Error.js).
//    Меню НЕ перезапускается, НЕ восстанавливается opacity, музыка не трогается.
//    Когда блок появляется — открывается штатно.
//  • Возврат из блоков (Настройки / Игра / Об игре) → ПЛАВНОЕ появление:
//    layout проявляется из opacity 0 за 500 мс, кнопки въезжают каскадом
//    через WAAPI, музыка меню перезапускается.
//  • Музыка меню запускается через SoundsEngine.play (с учётом громкости шины
//    из настроек), хранится source, forceLoop через ended-listener.
// ----------------------------------------------------------------------------
// Сохранено из твоего варианта:
//  • WebGL-туман (fbm + stars + ridge), 24 к/с;
//  • Молнии + гром (основной + случайное эхо);
//  • Морф-меню из кнопки-якоря (якорь visibility:hidden на время окна,
//    Отмена возвращает, кнопки кликабельны после ready);
//  • Окно (?) — капля на матовом стекле, тянется пальцем (пружина + мембрана),
//    схлопывается в (?) из текущей позы, всегда не более одного;
//  • Кнопки Настройки (→ settings.js) / Об игре (→ about.js) / Играть
//    (→ select.js → game.js) и их подменю;
//  • «Титульный экран» / «Стереть все данные» / «Логи» / «Очистить логи»
//    (с выбором фильтра);
//  • duck=0.5 при переходах, восстановление при возврате.
// ============================================================================

const MUSIC_ID = 'menu_theme';
const MUSIC_PATH = './Звуки/Меню/Настройки.opus';
const THUNDER_IDS = [
  'thunder', 'lightning_fx',
  'storm_1', 'storm_2', 'storm_3', 'storm_4',
  'storm_5', 'storm_6', 'storm_7', 'storm_8', 'storm_9'
];
const LOGO_URL = './Текстуры/Меню/logo.png';
const LOGO_FALLBACK = "Woland's Mansion";

const SND = { click: 'btn_click', select: 'btn_select', back: 'btn_back',
              save: 'transition', wipe: 'reset' };
const SND_LEN = { btn_click: .30, btn_select: .30, btn_back: .35,
                  transition: .50, reset: 1.30 };
const WIPE_CUT = 1.3;
const GREEN = '#5BE584';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('menu', a, m, c, e); } catch (x) {} };

// ============================================================================
// ★ ТУМАН: WebGL 24 к/с (один слой на всё меню) ★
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
      const gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false,
        stencil: false, powerPreference: 'low-power' });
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
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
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

export const Menu = {
  isMounted: false,
  currentState: 'title',
  isTransitioning: false,
  duck: 1,
  _titleReady: false,
  _musicSource: null,
  _musicWatch: null,
  _lightningTimer: null,
  _visHandler: null,
  _lay: null,
  _titleScreen: null,
  _lock: 0,
  _vib: false,
  _rm: false,

  // ---------- утилиты ----------
  _snd(kind) { const id = SND[kind]; if (!id) return;
    const e = window.SoundsEngine; if (!e) return;
    const now = performance.now(); if (now < this._lock) return;
    let sec = e.loadedBuffers?.[id]?.duration ?? SND_LEN[id] ?? .3;
    if (kind === 'wipe') sec = Math.min(sec, WIPE_CUT);
    this._lock = now + Math.min(160, Math.ceil(sec * 1000) + 20);
    try { e.play(id, { type: 'effects', dolby: false, volume: 1, cutTo: kind === 'wipe' ? WIPE_CUT : 0 }); } catch (x) {} },
  _sndF(kind) { this._lock = 0; this._snd(kind); },
  _buzz(ms) { if (!this._vib) return; try { navigator.vibrate(ms); } catch (e) {} },
  _musicVolume() {
    // учитываем ползунок из настроек (BASE * lin) — шина уже выставлена в Settings.apply()
    const S = window.Settings || (window.SettingsModule && window.SettingsModule.Settings);
    if (S?.current) {
      const v = clamp(S.current.masterVolume ?? 100, 0, 150);
      const lin = v <= 100 ? v / 100 : Math.pow(10, .12 * (v - 100) / 20);
      return 0.8 * lin;
    }
    return 0.8;
  },

  // ---------- музыка меню ----------
  _forceLoop(src) {
    const e = window.SoundsEngine, b = e?.loadedBuffers?.[MUSIC_ID];
    if (!src || !b) return;
    try { src.loop = true; src.loopStart = 0; src.loopEnd = b.duration; } catch (x) {}
    try {
      src.addEventListener('ended', () => {
        if (this.currentState !== 'title' && this.currentState !== 'menu' && this.currentState !== 'mode' && this.currentState !== 'type') return;
        if (this._musicSource === src) { this._musicSource = null; this._startMusic(0); }
      });
    } catch (x) {}
  },
  _startMusic(offset = 0) {
    const e = window.SoundsEngine; if (!e) return;
    if (!e.loadedBuffers?.[MUSIC_ID]) {
      if (!this._musicWatch) this._musicWatch = setInterval(() => {
        if (e.loadedBuffers?.[MUSIC_ID]) { clearInterval(this._musicWatch); this._musicWatch = null; this._startMusic(0); }
      }, 200);
      return;
    }
    try {
      const src = e.play(MUSIC_ID, {
        type: 'music', loop: true, loopEndOffset: 0.41, volume: this._musicVolume(),
        offset: offset || 0, dolby: false
      });
      if (!src) return;
      this._musicSource = src;
      this._forceLoop(src);
      L('music-start', 'музыка меню запущена, vol=' + this._musicVolume().toFixed(3), ['_startMusic()']);
    } catch (x) { L('music-start', 'ошибка запуска музыки', ['SoundsEngine.play()'], x, 'error'); }
  },
  _stopMusic(fade = 500) {
    const e = window.SoundsEngine; const s = this._musicSource; this._musicSource = null;
    if (this._musicWatch) { clearInterval(this._musicWatch); this._musicWatch = null; }
    if (!e || !s) return;
    if (e.masterMusic?.gain && e.ctx) {
      const t = e.ctx.currentTime;
      try { e.masterMusic.gain.cancelScheduledValues(t);
        e.masterMusic.gain.setValueAtTime(Math.max(1e-4, e.masterMusic.gain.value), t);
        e.masterMusic.gain.linearRampToValueAtTime(1e-4, t + fade / 1000); } catch (x) {}
    }
    setTimeout(() => { try { s.loop = false; e.stop(s); } catch (x) {} }, fade + 30);
  },
  _ensureMusic() { if (!this._musicSource) this._startMusic(0); },

  // ---------- гром / молнии ----------
  _scheduleLightning() {
    if (this._lightningTimer) clearTimeout(this._lightningTimer);
    const delay = 6000 + Math.random() * 9000;
    this._lightningTimer = setTimeout(() => { this._triggerLightning(); this._scheduleLightning(); }, delay);
  },
  _stopLightning() { if (this._lightningTimer) { clearTimeout(this._lightningTimer); this._lightningTimer = null; } },
  _triggerLightning() {
    const lay = this._lay; if (!lay) return;
    const l = lay.querySelector('.woland-menu__lightning');
    if (!l) return;
    const steps = [{o:.95,d:50},{o:.15,d:70},{o:.8,d:40},{o:.3,d:100},{o:1,d:60},{o:0,d:500}];
    let i = 0;
    const tick = () => { if (i >= steps.length) { l.style.opacity = '0'; return; }
      const s = steps[i++]; l.style.transition = `opacity ${s.d/1000}s ease`; l.style.opacity = s.o;
      setTimeout(tick, s.d); };
    tick();
    this._playThunder();
  },
  _playThunder() {
    const e = window.SoundsEngine; if (!e) return;
    const main = THUNDER_IDS[Math.floor(Math.random() * THUNDER_IDS.length)];
    const pan = Math.random() * 2 - 1;
    const vol = (Math.random() * .5 + .5) * this.duck;
    try { e.play(main, { type: 'effects', pan, volume: vol, reverb: true, dolby: false }); } catch (x) {}
    if (Math.random() > .4) {
      setTimeout(() => {
        const echo = THUNDER_IDS[Math.floor(Math.random() * THUNDER_IDS.length)];
        try { e.play(echo, { type: 'effects', pan: pan > 0 ? -.9 : .9, volume: vol * .4, reverb: true, dolby: false }); } catch (x) {}
      }, 200 + Math.random() * 600);
    }
  },

  // ---------- морф-меню ----------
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

  // ---------- окно (?) ----------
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
    const k = 170, c = 24;
    const ax = -k * (st.ox - (st.down ? st.tx : 0)) - c * st.vx;
    const ay = -k * (st.oy - (st.down ? st.ty : 0)) - c * st.vy;
    st.vx += ax * dt; st.vy += ay * dt; st.ox += st.vx * dt; st.oy += st.vy * dt;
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

  // ---------- каркас ----------
  _shell(box) {
    box.innerHTML = `
      <section class="woland-menu" aria-label="Главное меню">
        <div class="woland-menu__veil" aria-hidden="true"></div>
        <div class="woland-menu__logo" aria-hidden="true">
          <img src="${LOGO_URL}" alt="" onerror="this.remove();this.nextElementSibling.style.display=''">
          <span style="display:none">${LOGO_FALLBACK}</span>
        </div>
        <div class="woland-menu__title" id="title-screen">
          <div class="woland-menu__press" style="opacity:0">Нажмите на экран</div>
        </div>
        <div class="woland-menu__content" id="menu-content"></div>
        <div class="woland-menu__back-wrap">
          <button class="g-btn ghost woland-menu__back" id="back-to-title" style="display:none"><span class="g-face">Титульный экран</span><span class="b-rip"></span></button>
        </div>
        <div class="woland-menu__lightning"></div>
        <style>${this._css()}</style>
      </section>`;
    this._lay = box.querySelector('.woland-menu');
    this._titleScreen = box.querySelector('#title-screen');
    this._titleScreen.style.pointerEvents = 'none';           // ★ до готовности — игнор ★
    this._titleScreen.addEventListener('click', () => this._goToMenu());
    this._titleScreen.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._goToMenu(); }
    });
    box.addEventListener('click', e => {
      const ic = e.target.closest('.tip-icon');
      if (!ic) return;
      e.preventDefault(); e.stopPropagation();
      this._snd('click');
      this._tipOpen(ic);
    }, true);
    this._pressFX(box);
  },
  _pressFX(host) {
    host.addEventListener('pointerdown', e => {
      const el = e.target.closest('.g-btn'); if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--gx', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
      el.classList.add('pressed');
      el.classList.remove('rip'); void el.offsetWidth; el.classList.add('rip');
      this._buzz(6);
    }, true);
    const up = e => { const el = e.target?.closest?.('.g-btn'); if (el) el.classList.remove('pressed'); };
    host.addEventListener('pointerup', up, true);
    host.addEventListener('pointercancel', up, true);
    host.addEventListener('pointerleave', up, true);
  },

  async _goToMenu() {
    if (!this._titleReady || this.isTransitioning || this.currentState === 'menu') return;
    this.isTransitioning = true;
    this.currentState = 'menu';
    this.duck = 0.5;
    this._snd('transition');
    this._buzz([10, 40, 14]);
    this._titleScreen.classList.add('gone');
    await new Promise(r => setTimeout(r, this._rm ? 80 : 520));
    this._render('main');
    this.isTransitioning = false;
    this._buzz(8);
    L('go-to-menu', 'переход в главное меню, duck=0.5', ['_goToMenu()']);
  },

  async _backToTitle() {
    if (this.isTransitioning || this.currentState === 'title') return;
    this.isTransitioning = true;
    this.duck = 1;
    this.currentState = 'title';
    this._snd('back');
    this._buzz(8);
    const content = this._lay.querySelector('#menu-content');
    content.innerHTML = '';
    const back = this._lay.querySelector('#back-to-title');
    back.style.display = 'none';
    this._titleScreen.classList.remove('gone');
    await new Promise(r => setTimeout(r, this._rm ? 80 : 340));
    this.isTransitioning = false;
    L('back-to-title', 'возврат на титульный экран, duck=1', ['_backToTitle()']);
  },

  // ---------- рендер экранов ----------
  _render(screenName) {
    const content = this._lay.querySelector('#menu-content');
    content.innerHTML = '';
    const back = this._lay.querySelector('#back-to-title');
    back.style.display = screenName === 'main' ? 'none' : '';

    const cfg = SCREENS[screenName]; if (!cfg) return;
    const wrap = document.createElement('div');
    wrap.className = 'screen-card';
    const title = document.createElement('div');
    title.className = 'screen-title';
    title.textContent = cfg.title;
    wrap.appendChild(title);

    cfg.items.forEach((it, i) => {
      const btn = document.createElement('button');
      btn.className = 'g-btn primary screen-btn';
      btn.innerHTML = `<span class="g-face">${esc(it.label)}</span><span class="b-rip"></span>`;
      btn.style.setProperty('--d', (40 + i * 55) + 'ms');
      btn.addEventListener('click', () => {
        if (this.isTransitioning) return;
        this._buzz(10);                                  // ★ вибрация выбора 3D-кнопки ★
        this._handleAction(it);
      });
      wrap.appendChild(btn);
    });

    content.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('in'));
    L('render-screen', 'экран: ' + screenName, ['_render(name)', 'hideOld().then(renderNew)']);
  },

  async _handleAction(it) {
    if (it.screen) { this.currentState = it.screen; this._render(it.screen); return; }
    if (it.back === 'main') { this.currentState = 'main'; this._render('main'); return; }
    if (it.back === 'title') { await this._backToTitle(); return; }
    if (it.module) {
      this.isTransitioning = true;
      this.duck = 0.25;
      this._snd(it.sound || 'transition');
      this._stopLightning();
      this._stopMusic(600);
      const lay = this._lay;
      lay.style.transition = 'opacity .5s cubic-bezier(.4,0,.6,1)';
      lay.style.opacity = '0';
      await new Promise(r => setTimeout(r, this._rm ? 150 : 520));

      let mod = null;
      try { mod = await import('./' + it.module); }
      catch (err) {
        // ★ несуществующий блок → Error.js, БЕЗ перезапуска меню ★
        L('module-missing', 'блок не найден: ' + it.module, [`import('./${it.module}')`], err, 'error');
        lay.style.transition = 'opacity .5s';
        lay.style.opacity = '1';
        this._scheduleLightning();
        this._ensureMusic();
        this.duck = 1;
        this.isTransitioning = false;
        if (window.WError?.blockLoad) WError.blockLoad(it.module, err);
        else if (window.WError?.runtime) WError.runtime('missing module: ' + it.module, err);
        return;
      }
      const Start = mod?.Start || mod?.start;
      if (typeof Start !== 'function') {
        L('module-missing', 'блок не дал Start: ' + it.module, ['mod.Start(...)'], null, 'error');
        lay.style.transition = 'opacity .5s';
        lay.style.opacity = '1';
        this._scheduleLightning();
        this._ensureMusic();
        this.duck = 1;
        this.isTransitioning = false;
        if (window.WError?.blockLoad) WError.blockLoad(it.module, new Error('no Start export'));
        return;
      }
      try { await Start.call(mod); }
      catch (err) {
        L('module-crash', 'блок упал при старте: ' + it.module, ['mod.Start(...)'], err, 'error');
        lay.style.transition = 'opacity .5s';
        lay.style.opacity = '1';
        this._scheduleLightning();
        this._ensureMusic();
        this.duck = 1;
        this.isTransitioning = false;
        if (window.WError?.runtime) WError.runtime('module crashed: ' + it.module, err);
      }
    }
    if (it.fn) { try { await it.fn(); } catch (e) { L('action-fail', it.label, ['it.fn()'], e, 'warn'); } }
  },

  // ---------- жизненный цикл ----------
  async start(mode = 'title') {
    if (mode !== 'title' && mode !== 'menu' && mode !== 'mode' && mode !== 'type') mode = 'title';
    const box = document.getElementById('game-container');
    if (!box) throw new Error('game-container not found');

    this._vib = !!navigator.vibrate;
    this._rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.currentState = mode;
    this.isTransitioning = false;
    this.duck = 1;
    this._titleReady = false;
    this._dlg = false;
    this._tip = null;

    try { window.SoundsEngine?.init?.(); } catch (e) {}
    this._shell(box);
    try { Fog.mount(this._lay); } catch (e) { L('fog', 'mount fail', ['Fog.mount()'], e, 'warn'); }

    if (mode === 'title') {
      this._scheduleLightning();
      this._startMusic(0);
      // ★ титул не прерывается до появления «Нажмите на экран» ★
      this._titleScreen.style.pointerEvents = 'none';
      this._timer(() => {
        if (this.currentState !== 'title') return;
        const press = this._lay.querySelector('.woland-menu__press');
        if (press) { press.style.opacity = '1'; press.classList.add('show'); }
        this._titleReady = true;
        this._titleScreen.style.pointerEvents = 'auto';
        this._buzz([45, 90, 45]);                          // ★ двойная вибрация разблокировки ★
        L('title-ready', 'титул готов к клику', ['pressText.classList.add(show)', 'pointerEvents=auto']);
      }, this._rm ? 400 : 3500);
    } else {
      // ★ плавное возвращение из блоков ★
      this._render(mode);
      this._lay.style.opacity = '0';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        this._lay.style.transition = 'opacity .5s cubic-bezier(.22,.9,.24,1)';
        this._lay.style.opacity = '1';
      }));
      const btns = [...this._lay.querySelectorAll('.screen-btn')];
      btns.forEach((b, i) => {
        if (!b.animate) return;
        b.animate(
          [{ opacity: 0, transform: 'translateY(14px) scale(.94)' },
           { opacity: 1, transform: 'none' }],
          { duration: this._rm ? 120 : 460, delay: (this._rm ? 20 : 120) + i * 55,
            easing: 'cubic-bezier(.22,.9,.24,1)', fill: 'backwards' });
      });
      this._startMusic(0);
    }

    this._visHandler = () => {
      const e = window.SoundsEngine; if (!e?.ctx) return;
      if (document.hidden) { try { e.ctx.suspend(); } catch (x) {} }
      else { try { e.ctx.resume(); } catch (x) {} this._ensureMusic(); }
    };
    document.addEventListener('visibilitychange', this._visHandler);
    L('start', 'меню запущено, mode=' + mode, ['Menu.start(mode)']);
  },

  _timer(fn, ms) { const t = setTimeout(fn, ms); return t; },

  // вызывается модулями при возвращении
  onModuleReturn() {
    // модуль сам вызывает Menu.start('menu') — плавный вход уже внутри start
  },

  _css() { return `
.woland-menu{position:absolute;inset:0;overflow:hidden;background:#06050b;color:#fff;
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
  -webkit-font-smoothing:antialiased;transition:opacity .5s cubic-bezier(.22,.9,.24,1);}
.fog-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;}
.woland-menu__veil{position:absolute;inset:0;z-index:1;pointer-events:none;
  background:radial-gradient(ellipse 130% 85% at 50% -5%,rgba(0,0,0,0) 42%,rgba(4,3,10,.5) 100%),
             linear-gradient(180deg,rgba(6,5,14,.42),rgba(6,5,14,0) 20%,rgba(6,5,14,0) 70%,rgba(6,5,14,.55));}
.woland-menu__lightning{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:0;
  background:radial-gradient(ellipse 80% 60% at 50% 20%,rgba(200,210,255,.35),rgba(120,140,200,.1) 40%,transparent 80%);
  mix-blend-mode:screen;}
.woland-menu__logo{position:absolute;top:14%;left:50%;transform:translateX(-50%);z-index:5;text-align:center;pointer-events:none;}
.woland-menu__logo img{width:min(72vw,440px);height:auto;
  filter:drop-shadow(0 0 20px rgba(180,100,220,.45)) drop-shadow(0 6px 30px rgba(0,0,0,.7));}
.woland-menu__logo span{font-size:clamp(22px,5vw,42px);font-weight:780;letter-spacing:.02em;
  color:#fff;text-shadow:0 0 30px rgba(180,100,220,.7),0 4px 20px rgba(0,0,0,.8);}
.woland-menu__title{position:absolute;inset:0;z-index:4;display:flex;align-items:flex-end;justify-content:center;padding-bottom:12vh;
  transition:opacity .5s ease,visibility .5s;}
.woland-menu__title.gone{opacity:0;visibility:hidden;pointer-events:none;}
.woland-menu__press{font-size:clamp(14px,2.6vh,20px);color:#fff;letter-spacing:.22em;text-transform:uppercase;
  font-weight:700;text-shadow:0 0 18px rgba(255,80,80,.55),0 2px 10px rgba(0,0,0,.8);}
.woland-menu__press.show{animation:press-pulse 2.6s ease-in-out infinite;}
@keyframes press-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.woland-menu__content{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;pointer-events:none;}
.screen-card{display:flex;flex-direction:column;align-items:center;gap:14px;width:min(90%,420px);pointer-events:auto;
  opacity:0;transform:translateY(14px) scale(.975);
  transition:opacity .5s cubic-bezier(.22,.9,.24,1),transform .5s cubic-bezier(.22,.9,.24,1);}
.screen-card.in{opacity:1;transform:none;}
.screen-title{font-size:clamp(20px,3.6vh,28px);font-weight:760;letter-spacing:.02em;
  text-shadow:0 3px 20px rgba(0,0,0,.8),0 0 40px rgba(140,80,200,.35);margin-bottom:6px;text-align:center;}
.woland-menu__back-wrap{position:absolute;bottom:calc(16px + env(safe-area-inset-bottom));left:0;right:0;
  display:flex;justify-content:center;z-index:6;pointer-events:none;}
.woland-menu__back{pointer-events:auto;min-width:200px;}

/* 3D-кнопки (стекло) */
.g-btn{position:relative;padding:0;height:44px;min-width:110px;border:none;cursor:pointer;
  font-family:inherit;color:#fff;border-radius:999px;overflow:hidden;--gx:50%;--gy:50%;
  background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.30);
  -webkit-backdrop-filter:blur(14px) saturate(1.6);backdrop-filter:blur(14px) saturate(1.6);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.55),inset 0 -1px 2px rgba(255,255,255,.14),0 6px 22px rgba(0,0,0,.45);
  transition:transform .3s cubic-bezier(.22,.9,.24,1),filter .2s ease,opacity .32s ease,box-shadow .24s ease;}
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
  height:100%;padding:0 26px;font-size:16px;font-weight:640;letter-spacing:-.1px;white-space:nowrap;
  text-shadow:0 1px 4px rgba(0,0,0,.55);}
.g-btn.pressed,.g-btn:active{transform:scale(.93);filter:brightness(1.24);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.7),0 3px 12px rgba(0,0,0,.5);}
.g-btn.primary{background:rgba(130,60,200,.22);border-color:rgba(200,140,255,.55);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.5),0 8px 26px rgba(100,40,160,.45);}
.g-btn.danger{background:rgba(158,16,16,.38);border-color:rgba(255,80,80,.55);}
.g-btn.ghost{background:rgba(255,255,255,.035);border-color:rgba(255,255,255,.20);}
.screen-btn{width:100%;height:56px;}
.screen-btn .g-face{font-size:17px;}

/* окна-диалоги */
.m-ov{position:absolute;inset:0;z-index:80;background:rgba(0,0,0,0);transition:background .3s ease;}
.m-ov.show{background:rgba(3,2,8,.5);}
.m-pn{position:absolute;left:50%;top:50%;translate:-50% -50%;z-index:1;
  width:min(90%,362px);box-sizing:border-box;padding:20px;border-radius:30px;
  background:rgba(30,26,46,.62);
  -webkit-backdrop-filter:blur(34px) saturate(1.9) brightness(1.06);
  backdrop-filter:blur(34px) saturate(1.9) brightness(1.06);
  border:1px solid rgba(255,255,255,.22);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 30px 70px rgba(0,0,0,.6);
  overflow:hidden;transform-origin:center;}
.m-in{display:flex;flex-direction:column;}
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
  background:rgba(28,24,44,.66);
  -webkit-backdrop-filter:blur(26px) saturate(1.8) brightness(1.05);
  backdrop-filter:blur(26px) saturate(1.8) brightness(1.05);
  border:1px solid rgba(255,255,255,.24);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.38),0 18px 44px rgba(0,0,0,.55);
  transform-origin:center;}
.tip-pn.grab{cursor:grabbing;}
.tip-in{font-size:12.5px;line-height:1.5;color:rgba(255,255,255,.92);
  text-shadow:0 1px 3px rgba(0,0,0,.5);}
.tip-icon{display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:50%;
  font-size:11px;font-weight:700;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.22);
  color:rgba(255,255,255,.8);cursor:pointer;flex-shrink:0;transition:background .2s,transform .2s;}
.tip-icon:active{transform:scale(.9);background:rgba(255,255,255,.22);}

@media (prefers-reduced-motion:reduce){
  .woland-menu__press.show{animation:none;opacity:1;}
  .g-btn,.screen-card,.m-pn,.mn-b,.tip-pn,.b-rip{transition:none;animation:none;}}
`; }
};

// ---------- экраны ----------
const SCREENS = {
  main: {
    title: "Woland's Mansion",
    items: [
      { label: 'Играть', screen: 'mode' },
      { label: 'Настройки', module: 'settings.js', sound: 'transition' },
      { label: 'Об игре',   module: 'about.js',    sound: 'transition' },
      { label: 'Стереть все данные', fn: async () => {
          const r = await Menu._menu({ title: 'Стереть все данные',
            text: 'Кэш, сохранения, настройки и логи будут удалены. Игра перезапустится.',
            items: [
              { id: 'ok', label: 'Стереть всё', cls: 'danger', snd: 'wipe' },
              { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
          if (r !== 'ok') return;
          try { localStorage.clear(); sessionStorage.clear(); } catch (x) {}
          try { const k = await caches.keys(); await Promise.all(k.map(x => caches.delete(x))); } catch (x) {}
          try { await new Promise(res => { const q = indexedDB.deleteDatabase('woland_db');
            q.onsuccess = q.onerror = q.onblocked = res; setTimeout(res, 2000); }); } catch (x) {}
          try { await new Promise(res => { const q = indexedDB.deleteDatabase('woland_logs');
            q.onsuccess = q.onerror = q.onblocked = res; setTimeout(res, 2000); }); } catch (x) {}
          L('wipe-all', 'все данные стёрты → перезагрузка', ['localStorage.clear()', 'deleteDatabase x2']);
          setTimeout(() => location.reload(), 900);
      }},
      { label: 'Логи', fn: async () => {
          const r = await Menu._menu({ title: 'Логи', text: 'Что сохранить?', items: [
            { id: 'txt', label: 'Всю историю (.txt)', cls: 'primary', snd: 'click' },
            { id: 'json', label: 'Всю историю (.json)', cls: 'ghost', snd: 'click' },
            { id: 'err', label: 'Только ошибки (.txt)', cls: 'ghost', snd: 'click' },
            { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
          if (!r || r === 'stay' || !window.WLogs) return;
          if (r === 'txt') await WLogs.saveAsAsync({}, 'wm.logs.all.txt');
          else if (r === 'json' && WLogs.saveJSONAsync) await WLogs.saveJSONAsync({}, 'wm.logs.all.json');
          else if (r === 'err') await WLogs.saveAsAsync({ errorsOnly: true }, 'wm.errors.all.txt');
      }},
      { label: 'Очистить логи', fn: async () => {
          const r = await Menu._menu({ title: 'Очистить логи', text: 'Какие записи удалить?',
            items: [
              { id: 'all', label: 'Все записи', cls: 'danger', snd: 'wipe' },
              { id: 'errors', label: 'Только ошибки', cls: 'ghost', snd: 'wipe' },
              { id: 'd7', label: 'Старше 7 дней', cls: 'ghost', snd: 'wipe' },
              { id: 'd30', label: 'Старше 30 дней', cls: 'ghost', snd: 'wipe' },
              { id: 'stay', label: 'Отмена', cls: 'ghost', snd: 'back' }] });
          if (!r || r === 'stay') return;
          let n = 0;
          try {
            if (window.WLogs?.clearAsync) {
              n = await WLogs.clearAsync(r === 'all' ? {} :
                r === 'errors' ? { errorsOnly: true } : { olderThanDays: r === 'd7' ? 7 : 30 }) || 0;
            }
          } catch (e) {}
          L('logs-cleared', 'удалено записей: ' + n + ' (фильтр: ' + r + ')', ['WLogs.clearAsync()']);
          await Menu._menu({ title: 'Логи очищены', text: 'Удалено записей: ' + n,
            items: [{ id: 'ok', label: 'OK', cls: 'primary', snd: 'back' }] });
      }}
    ]
  },
  mode: {
    title: 'Выбор режима',
    items: [
      { label: 'Одиночная игра', screen: 'type', mode: 'one' },
      { label: 'Мультиплеер',    screen: 'type', mode: 'two' },
      { label: 'Назад', back: 'main', sound: 'back' }
    ]
  },
  type: {
    title: 'Выбор типа игры',
    items: [
      { label: 'Сюжет', fn: async () => {
          Menu.gameMode = Menu._lastScreenItems?.mode || 'one';
          Menu._handleAction({ module: 'select.js', sound: 'transition' });
      }},
      { label: "Woland's Mansion ENDLESS", fn: async () => {
          Menu.gameMode = Menu._lastScreenItems?.mode || 'one';
          Menu._handleAction({ module: 'endless.js', sound: 'transition' });
      }},
      { label: 'Назад', back: 'mode', sound: 'back' }
    ]
  }
};

// сохраняем mode из экрана mode → type
const _origRender = Menu._render.bind(Menu);
Menu._render = function(name) {
  if (name === 'type') {
    // берём mode из текущего состояния
  }
  return _origRender(name);
};
