/* ============================================================================
   Woland's Mansion · Блоки/game1.js · v10 «Realitic Atmosphere»
   Классический режим: загрузка 1:1, особняк, физика, свет, эхо, ИИ, сюжет, GBH.
   ========================================================================== */

/* ─────────────────────────── 0. УТИЛИТЫ / ЛОГИ ─────────────────────────── */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TAU = Math.PI * 2;
const fmtTime = s => { s = Math.max(0, s | 0); return String((s / 60) | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const fmtBytes = b => (b > 1048576 ? (b / 1048576).toFixed(1) + ' МБ' : Math.max(0, Math.round(b / 1024)) + ' КБ');
function mulberry32(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return (x >>> 0) / 4294967296; }; }
const LOG = (action, msg, code, err, lvl) => {
  try {
    const W = window.WLogs;
    if (W) {
      const f = lvl === 'error' ? W.error : lvl === 'warn' ? W.warn : lvl === 'debug' ? W.debug : W.info;
      f.call(W, 'game1', action, msg || '', code || [], err || null);
      return;
    }
  } catch (e) {}
  try { (lvl === 'error' ? console.error : console.log)('[game1]', action, msg || ''); } catch (e) {}
};

/* ─────────────────────────── 1. КОНСТАНТЫ ─────────────────────────── */
const WALL_H = 5.1, WALL_T = 0.30, DOOR_W = 2.4, DOOR_H = 3.7, ARCH_W = 3.6, ARCH_H = 4.3;
const EYE = 1.72, EYE_CROUCH = 1.02, P_RAD = 0.42, STEP_UP = 0.46, FIXED = 1 / 60;
const CDN = [
  'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js',
  'https://unpkg.com/babylonjs@7.54.3/babylon.js'
];
const DIFF = {
  easy:      { dmg: .65, spd: .84, hear: .80, scare: .65, hp: 130, label: 'Лёгкая' },
  normal:    { dmg: 1.0, spd: 1.00, hear: 1.00, scare: 1.00, hp: 100, label: 'Обычная' },
  nightmare: { dmg: 1.5, spd: 1.18, hear: 1.35, scare: 1.50, hp: 80,  label: 'Кошмар' }
};
const TEXNET = {
  wood:  ['https://threejs.org/examples/textures/hardwood2_diffuse.jpg', 'https://threejs.org/examples/textures/hardwood2_bump.jpg'],
  brick: ['https://threejs.org/examples/textures/brick_diffuse.jpg', 'https://threejs.org/examples/textures/brick_bump.jpg'],
  tile:  ['https://threejs.org/examples/textures/floors/FloorsCheckerboard_S_Diffuse.jpg', 'https://threejs.org/examples/textures/floors/FloorsCheckerboard_S_Normal.jpg'],
  stone: ['https://threejs.org/examples/textures/terrain/grasslight-big.jpg', 'https://threejs.org/examples/textures/terrain/grasslight-big-nm.jpg']
};
let B = null;

/* ─────────────────────────── 2. РАНТАЙМ ─────────────────────────── */
const RT = {
  eng: null, scene: null, cam: null, canvas: null, root: null, ui: null, host: null, veil: null,
  running: false, starting: false, over: false, disposed: false, intro: true,
  time: 0, acc: 0, last: 0, timeScale: 1, targetScale: 1, hz: 60,
  diff: 'normal', D: DIFF.normal, seed: 0, isMobile: false, q: null, payload: null,
  listeners: [], timers: [], errSeen: new Map(),
  on(t, e, f, o) { try { t.addEventListener(e, f, o); this.listeners.push([t, e, f, o]); } catch (x) {} return f; },
  later(f, ms) { const id = setTimeout(() => { try { f(); } catch (e) { LOG('timer', 'ошибка таймера', [], e, 'warn'); } }, ms); this.timers.push(id); return id; },
  offAll() {
    for (const [t, e, f, o] of this.listeners) { try { t.removeEventListener(e, f, o); } catch (x) {} }
    this.listeners.length = 0;
    for (const id of this.timers) clearTimeout(id);
    this.timers.length = 0;
  }
};

/* ─────────────────────────── 3. ЗАГРУЗКА (порт index.html) ─────────────────────────── */
const LOAD_CSS = `
#wm-load{position:absolute;inset:0;background:#000;z-index:90;overflow:hidden;opacity:1;transition:opacity .5s ease;font-family:inherit}
#wm-load.out{opacity:0}
#wm-load-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block}
#wm-load-redveil{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(150,0,0,.5) 0%,rgba(75,0,0,.72) 60%,rgba(28,0,0,.9) 100%);transition:opacity 1.5s cubic-bezier(.4,0,.2,1)}
#wm-load.err #wm-load-redveil{opacity:1}
#wm-load-white{position:absolute;inset:0;z-index:4;pointer-events:none;background:#fff;opacity:0;transition:opacity 1.5s ease}
#wm-load-status{position:absolute;bottom:22px;right:22px;z-index:5;text-align:right;font-size:13px;line-height:1.7;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.95);max-width:min(64vw,380px)}
#wm-l1,#wm-l2{display:block;font-weight:bold}
#wm-l3{display:none;color:#ff5555;font-weight:bold;word-break:break-word}
#wm-l4{display:none;color:#88ccff;font-size:11px;margin-top:4px;word-break:break-word}
#wm-l4.on{display:block}
#wm-eta{display:none;color:#aaa;font-size:10px;margin-top:2px;font-style:italic}
#wm-eta.on{display:block}
#wm-retry-wrap{display:none;margin-top:10px}
#wm-retry{background:rgba(120,0,0,.85);border:2px solid #ff3333;color:#fff;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:bold;letter-spacing:1px}
#wm-retry:active{transform:scale(.96)}
#wm-load.err #wm-l1,#wm-load.err #wm-l2{color:#ff6b6b}
#wm-load.err #wm-l3{display:block}
#wm-load.err #wm-retry-wrap{display:block}`;

const TUNNEL_VS = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';
const TUNNEL_FS = `precision highp float;
uniform float u_time;uniform vec2 u_res;uniform float u_err;uniform float u_speed;
float h11(float p){p=fract(p*0.1031);p*=p+33.33;p*=p+p;return fract(p);}
float frameBox(vec2 uv,vec2 c,float s,float th,float r){vec2 d=abs(uv-c);float m=max(d.x,d.y);return smoothstep(th,0.0,abs(m-s))*(0.55+0.45*sin(r*3.0));}
vec3 cube3(vec2 uv,vec2 c,float s,vec3 rot,vec3 cc,float fade){
  vec2 d=(uv-c)/s; if(max(abs(d.x),abs(d.y))>1.6) return vec3(0.0);
  float a=rot.z; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 p=R*d;
  float face=max(abs(p.x),abs(p.y));
  float edge=smoothstep(1.0,0.86,face);
  float shade=0.55+0.45*sin(rot.x+p.x*2.0)*cos(rot.y+p.y*2.0);
  float rim=smoothstep(0.86,1.0,face)*0.9;
  return cc*(edge*shade+rim)*fade;}
vec3 bloodify(vec3 c,float e){float l=dot(c,vec3(0.299,0.587,0.114));return mix(c,vec3(l*1.35,l*0.16,l*0.12),e);}
void main(){
  vec2 uv=(gl_FragCoord.xy-0.5*u_res)/u_res.y; float t=u_time; vec3 col=vec3(0.0);
  float r=length(uv);
  float ring=sin(r*26.0-t*3.2*u_speed)*0.5+0.5;
  col+=vec3(0.06,0.02,0.03)*ring*smoothstep(1.1,0.05,r);
  col+=vec3(0.10,0.03,0.04)*smoothstep(0.9,0.0,r)*(0.4+0.3*sin(t*1.3));
  for(int i=0;i<28;i++){
    float fi=float(i); float sd=fi*7.13+1.7;
    float sp=(0.1875+h11(sd)*0.125)*u_speed;
    float z=fract(t*sp+h11(sd+3.1))*28.0-27.9; float ze=z+28.0;
    if(ze<0.1) continue;
    float size=0.0312*(1.0/ze); if(size*u_res.y<1.0) continue;
    float bR=0.3+h11(sd+9.0)*0.2; float a2=h11(sd+5.5)*6.2831;
    vec2 cp=vec2(cos(a2),sin(a2))*bR*(1.0/ze);
    if(abs(cp.x)>3.0||abs(cp.y)>3.0) continue;
    if(abs(uv.x-cp.x)>size*2.0||abs(uv.y-cp.y)>size*2.0) continue;
    vec3 rot=vec3(t*(0.4+h11(sd+13.0)*0.8)*u_speed+fi*1.7,t*(0.3+h11(sd+19.0)*0.6)*u_speed+fi*2.3,t*(0.2+h11(sd+23.0)*0.5)*u_speed+fi*0.9);
    float pk=h11(sd+17.0); vec3 cc;
    if(pk<0.16) cc=vec3(0.86,0.10,0.10);
    else if(pk<0.32) cc=vec3(0.12,0.32,0.88);
    else if(pk<0.56) cc=vec3(0.10,0.74,0.22);
    else if(pk<0.70) cc=vec3(0.86,0.70,0.12);
    else if(pk<0.84) cc=vec3(0.64,0.64,0.68);
    else if(pk<0.94) cc=vec3(0.56,0.36,0.18);
    else cc=vec3(0.30,0.70,0.86);
    vec3 c3=cube3(uv,cp,size,rot,cc,smoothstep(0.1,0.2,ze));
    float lum=max(max(c3.r,c3.g),c3.b);
    col=mix(col,c3,clamp(lum*3.0,0.0,1.0));}
  for(int j=0;j<8;j++){
    float fj=float(j); float sd=fj*13.77+4.2;
    float sp=(0.15+h11(sd)*0.10)*u_speed;
    float z=fract(t*sp+h11(sd+2.0))*28.0-27.9; float ze=z+28.0;
    if(ze<0.1) continue;
    float size=0.0234*(1.0/ze); if(size*u_res.y<1.0) continue;
    float bR=0.3+h11(sd+9.0)*0.2; float a2=h11(sd+5.5)*6.2831;
    vec2 cp=vec2(cos(a2),sin(a2))*bR*(1.0/ze);
    if(abs(uv.x-cp.x)>size*1.6||abs(uv.y-cp.y)>size*1.6) continue;
    col+=vec3(0.96,1.0,0.98)*frameBox(uv,cp,size,size*0.22,t*0.3+fj)*smoothstep(0.1,0.2,ze)*0.95;}
  col*=0.92+0.08*sin(t*1.6);
  col=bloodify(col,u_err);
  col=mix(col,vec3(0.15,0.0,0.0),u_err*0.32);
  gl_FragColor=vec4(col,1.0);}`;

const LOADER = {
  el: null, tunnel: null, total: 26e6, loaded: 0, failed: false,
  eta: { samples: [], speed: null, timer: null, last: '' },
  mount() {
    if (!$('wm-load-css')) { const st = document.createElement('style'); st.id = 'wm-load-css'; st.textContent = LOAD_CSS; document.head.appendChild(st); }
    const d = document.createElement('div');
    d.id = 'wm-load';
    d.innerHTML = '<canvas id="wm-load-gl"></canvas><div id="wm-load-redveil"></div><div id="wm-load-white"></div>' +
      '<div id="wm-load-status"><span id="wm-l1">Проверка...</span><span id="wm-l2"></span><span id="wm-l3"></span>' +
      '<span id="wm-l4"></span><span id="wm-eta"></span><span id="wm-retry-wrap"><button id="wm-retry" type="button">Повторить</button></span></div>';
    RT.root.appendChild(d);
    this.el = d;
    const rb = $('wm-retry'); if (rb) rb.onclick = () => location.reload();
    this.tunnel = this.createTunnel('wm-load-gl');
    if (this.tunnel) this.tunnel.start();
    this.eta.timer = setInterval(() => this.etaTick(), 1000);
    LOG('load-shown', 'экран загрузки показан', ['LOADER.mount()']);
  },
  createTunnel(id) {
    const cv = $(id); if (!cv) return null;
    let gl = null;
    try { gl = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }) || cv.getContext('experimental-webgl'); } catch (e) {}
    if (!gl) { LOG('tunnel-gl', 'WebGL для туннеля недоступен', [], null, 'warn'); return null; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { LOG('tunnel-shader', gl.getShaderInfoLog(o) || '', [], null, 'warn'); gl.deleteShader(o); return null; } return o; };
    const vs = sh(gl.VERTEX_SHADER, TUNNEL_VS), fs = sh(gl.FRAGMENT_SHADER, TUNNEL_FS);
    if (!vs || !fs) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { LOG('tunnel-link', gl.getProgramInfoLog(pr) || '', [], null, 'warn'); return null; }
    gl.useProgram(pr);
    const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const aP = gl.getAttribLocation(pr, 'a_pos'); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(pr, 'u_time'), uR = gl.getUniformLocation(pr, 'u_res'), uE = gl.getUniformLocation(pr, 'u_err'), uS = gl.getUniformLocation(pr, 'u_speed');
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    let needResize = true;
    const onR = () => { needResize = true; };
    window.addEventListener('resize', onR); window.addEventListener('orientationchange', onR);
    const T = {
      running: false, raf: 0, t0: performance.now(), eC: 0, eT: 0, eS: 0, eF: 0, sC: 1, sT: 1, sS: 0, sF: 1,
      resize() { if (!needResize) return; needResize = false; const h = 480, w = Math.max(320, Math.round(h * (innerWidth / Math.max(innerHeight, 1)) / 2) * 2); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } },
      setError(on) { this.eF = this.eC; this.eT = on ? 1 : 0; this.eS = performance.now(); this.sF = this.sC; this.sT = on ? .6 : 1; this.sS = performance.now(); },
      boost() { this.sF = this.sC; this.sT = 3.5; this.sS = performance.now(); },
      frame(now) {
        if (!this.running) return;
        this.raf = requestAnimationFrame(this._bf);
        this.resize();
        if (this.eC !== this.eT) { const k = Math.min(1, (now - this.eS) / 1500), e = k * k * (3 - 2 * k); this.eC = this.eF + (this.eT - this.eF) * e; if (k >= 1) this.eC = this.eT; }
        if (this.sC !== this.sT) { const k = Math.min(1, (now - this.sS) / 1200), e = k * k * (3 - 2 * k); this.sC = this.sF + (this.sT - this.sF) * e; if (k >= 1) this.sC = this.sT; }
        gl.uniform1f(uT, (now - this.t0) / 1000); gl.uniform2f(uR, cv.width, cv.height);
        gl.uniform1f(uE, this.eC); gl.uniform1f(uS, this.sC);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
      start() { if (this.running) return; this.running = true; this.t0 = performance.now(); this._bf = this.frame.bind(this); needResize = true; this.resize(); this.raf = requestAnimationFrame(this._bf); },
      stop() { this.running = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; window.removeEventListener('resize', onR); window.removeEventListener('orientationchange', onR); try { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) {} }
    };
    return T;
  },
  status(a, b) { const l1 = $('wm-l1'), l2 = $('wm-l2'); if (l1 && a != null) l1.textContent = a; if (l2 && b != null) l2.textContent = b; },
  detail(t) { const l4 = $('wm-l4'); if (!l4) return; l4.textContent = t || ''; l4.classList.toggle('on', !!t); },
  feed(bytes) {
    this.loaded = clamp(this.loaded + bytes, 0, this.total);
    const t = performance.now() / 1000, S = this.eta.samples;
    S.push([t, this.loaded]);
    while (S.length > 2 && t - S[0][0] > 3) S.shift();
    if (S.length >= 2) { const a = S[0], b = S[S.length - 1], dt = b[0] - a[0], db = b[1] - a[1]; if (dt >= .4 && db >= 0) { const i = db / dt; this.eta.speed = this.eta.speed == null ? i : this.eta.speed * .7 + i * .3; } }
    this.status('Загрузка особняка... ' + Math.round(this.loaded / this.total * 100) + '%', fmtBytes(this.loaded) + ' / ' + fmtBytes(this.total));
  },
  etaTick() {
    const el = $('wm-eta'); if (!el) return;
    el.classList.add('on');
    const rem = Math.max(0, this.total - this.loaded);
    let txt;
    if (rem <= 0) txt = 'Осталось: ~0:00';
    else if (!this.eta.speed || this.eta.speed < 1000) txt = 'Осталось: расчёт...';
    else txt = 'Осталось: ~' + fmtTime(rem / this.eta.speed);
    if (txt !== this.eta.last) { el.textContent = txt; this.eta.last = txt; }
  },
  error(text, detail) {
    this.failed = true;
    if (this.el) this.el.classList.add('err');
    const l3 = $('wm-l3'); if (l3) l3.textContent = text;
    this.detail(detail || '');
    if (this.tunnel) this.tunnel.setError(true);
    LOG('load-error', text, [detail || ''], null, 'error');
  },
  async finish() {
    this.status('Готово', '100%'); this.detail('');
    if (this.tunnel) this.tunnel.boost();
    AU.stopMusic(1.5);
    const w = $('wm-load-white'); if (w) w.style.opacity = '1';
    await sleep(1500);
    if (this.tunnel) { this.tunnel.stop(); this.tunnel = null; }
    if (this.eta.timer) { clearInterval(this.eta.timer); this.eta.timer = null; }
    if (this.el) { this.el.classList.add('out'); await sleep(520); this.el.remove(); this.el = null; }
    LOG('load-done', 'загрузка завершена', ['LOADER.finish()']);
  },
  dispose() {
    try { if (this.tunnel) this.tunnel.stop(); } catch (e) {}
    this.tunnel = null;
    if (this.eta.timer) clearInterval(this.eta.timer);
    this.eta.timer = null;
    if (this.el) { try { this.el.remove(); } catch (e) {} this.el = null; }
  }
};

/* ─────────────────────────── 4. ЗВУК · REALITIC ATMOSPHERE ─────────────────────────── */
const AU = {
  ctx: null, master: null, revGain: null, conv: null, manifest: null,
  voices: new Set(), loops: new Map(), music: null, musicId: null, musicPos: 0, musicT0: 0,
  paused: false, muted: false, revSize: -1, ready: false, loading: false,
  async init() {
    const eng = window.SoundsEngine;
    try { if (eng && eng.init && !eng.ctx) eng.init(); } catch (e) {}
    try { this.ctx = (eng && eng.ctx) || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
    if (!this.ctx) { LOG('audio', 'AudioContext недоступен — игра без звука', [], null, 'warn'); return; }
    try { if (this.ctx.state === 'suspended') await this.ctx.resume(); } catch (e) {}
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
    this.revGain = this.ctx.createGain(); this.revGain.gain.value = 0.85; this.revGain.connect(this.master);
    this.conv = this.ctx.createConvolver(); this.conv.connect(this.revGain);
    this.setRoom(140);
    try {
      const r = await fetch('./load.json?t=' + Date.now());
      this.manifest = await r.json();
      LOADER.feed(20000);
    } catch (e) { this.manifest = { sounds: {} }; LOG('manifest', 'load.json недоступен', [], e, 'warn'); }
    this.buffers = (eng && eng.loadedBuffers) || {};
    if (eng) eng.loadedBuffers = this.buffers;
    this.ready = true;
    LOG('audio-init', 'звуковой слой готов, профилей: ' + Object.keys(this.manifest.sounds || {}).length, ['AU.init()']);
  },
  url(id) { const s = this.manifest && this.manifest.sounds && this.manifest.sounds[id]; return s ? s.url : null; },
  alts(id) {
    const out = []; const base = this.url(id); if (base) out.push(base);
    if (id === 'heart_appear') out.push('./Звуки/Игра эффекты/Появиление сердца.wav', './Звуки/Игра эффекты/Появление сердца.wav');
    if (id === 'key_exit_take_2') out.push('./Звуки/Игра эффекты/Подобрали ключ от выхода2.mp3');
    if (id === 'key_take_2') out.push('./Звуки/Игра эффекты/Подобрали ключ2.mp3');
    if (id === 'menu_loading') out.push('./Звуки/Меню/Загрузка.opus');
    return out;
  },
  buf(id) { return this.buffers ? this.buffers[id] || null : null; },
  async ensure(ids) {
    if (!this.ctx) return;
    const need = ids.filter(i => !this.buf(i) && this.alts(i).length);
    let bytes = 0, ok = 0;
    const chunk = 6;
    for (let i = 0; i < need.length; i += chunk) {
      await Promise.all(need.slice(i, i + chunk).map(async id => {
        for (const u of this.alts(id)) {
          try {
            const r = await fetch(u); if (!r.ok) continue;
            const ab = await r.arrayBuffer(); bytes += ab.byteLength;
            const decoded = await new Promise((res, rej) => { const p = this.ctx.decodeAudioData(ab.slice(0), res, rej); if (p && p.then) p.then(res, rej); });
            this.buffers[id] = decoded; ok++; break;
          } catch (e) {}
        }
      }));
      LOADER.feed(bytes); bytes = 0;
    }
    LOG('audio-buffers', 'буферов готово: ' + ok + '/' + need.length, ['AU.ensure()'], null, 'debug');
  },
  setRoom(area) {
    if (!this.ctx || !this.conv) return;
    const size = clamp(area, 20, 900);
    if (Math.abs(size - this.revSize) < 60) return;
    this.revSize = size;
    const dur = clamp(0.7 + size / 380, .7, 2.6), sr = this.ctx.sampleRate, len = Math.floor(sr * dur);
    const b = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const early = i < sr * .06 ? (Math.random() < .06 ? 1.6 : .2) : 1;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.4) * early * .55;
      }
    }
    try { this.conv.buffer = b; } catch (e) {}
  },
  spatial(pos, range) {
    if (!pos || !RT.cam) return { vol: 1, pan: 0, muffle: 0, dist: 0 };
    const c = RT.cam.position, dx = pos.x - c.x, dz = pos.z - c.z, dy = (pos.y || 0) - c.y;
    const dist = Math.sqrt(dx * dx + dz * dz + dy * dy), R = range || 28;
    let v = clamp(1 - dist / R, 0, 1); v = v * v * (3 - 2 * v);
    const yaw = RT.cam.rotation.y, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const pan = dist > .01 ? clamp((dx * rx + dz * rz) / dist, -1, 1) * .85 : 0;
    const w = NAV.wallsBetween({ x: c.x, y: c.y, z: c.z }, { x: pos.x, y: (pos.y || 0) + .4, z: pos.z });
    const muffle = clamp(w.w * .32 + w.d * .2, 0, .85);
    return { vol: v * (1 - muffle * .5), pan, muffle, dist };
  },
  voice(id, o) {
    if (!this.ctx || !this.buf(id) || this.muted) return null;
    o = o || {};
    let vol = o.vol == null ? 1 : o.vol, pan = o.pan || 0, muffle = 0, dist = 0;
    if (o.pos && o.space !== false) { const s = this.spatial(o.pos, o.range); vol *= s.vol; pan = s.pan; muffle = s.muffle; dist = s.dist; if (vol < .012) return null; }
    const ctx = this.ctx;
    let src, dry, send, filt, panner;
    try {
      src = ctx.createBufferSource(); src.buffer = this.buf(id); src.loop = !!o.loop;
      dry = ctx.createGain(); dry.gain.value = 0.0001;
      send = ctx.createGain(); send.gain.value = clamp((o.reverb || 0) + muffle * .5 + ROOM.rev * .6, 0, 1) * .5;
      filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = clamp(20000 - muffle * 17000 - dist * 90, 700, 20000);
      panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) panner.pan.value = clamp(pan, -1, 1);
      src.connect(filt);
      if (panner) { filt.connect(panner); panner.connect(dry); panner.connect(send); } else { filt.connect(dry); filt.connect(send); }
      dry.connect(this.master); send.connect(this.conv);
      const t = ctx.currentTime, atk = o.attack == null ? .012 : o.attack;
      dry.gain.setValueAtTime(0.0001, t);
      dry.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + atk);
      src.start(t, Math.max(0, o.offset || 0));
    } catch (e) { return null; }
    const v = { src, dry, send, filt, panner, id, vol, t0: ctx.currentTime, off: o.offset || 0, music: !!o.music };
    this.voices.add(v);
    src.onended = () => { this.voices.delete(v); try { dry.disconnect(); send.disconnect(); filt.disconnect(); if (panner) panner.disconnect(); } catch (e) {} };
    if (!o.loop && o.fadeOut) { const d = this.buf(id).duration - (o.offset || 0); this.fade(v, .0002, Math.max(.05, d - o.fadeOut), o.fadeOut); }
    return v;
  },
  fade(v, to, delay, dur) {
    if (!v || !this.ctx) return;
    try {
      const t = this.ctx.currentTime + (delay || 0);
      v.dry.gain.setValueAtTime(Math.max(.0002, v.dry.gain.value), t);
      v.dry.gain.exponentialRampToValueAtTime(Math.max(.0002, to), t + (dur || .3));
    } catch (e) {}
  },
  kill(v, delay) {
    if (!v) return;
    const ms = (delay || 0) * 1000;
    setTimeout(() => { try { v.src.stop(); } catch (e) {} this.voices.delete(v); }, ms);
  },
  play(id, o) { return this.voice(id, o); },
  loop(id, tag, o) {
    if (this.loops.has(tag)) return this.loops.get(tag);
    const v = this.voice(id, Object.assign({}, o, { loop: true }));
    if (v) this.loops.set(tag, v);
    return v;
  },
  stopLoop(tag, f) { const v = this.loops.get(tag); if (!v) return; this.loops.delete(tag); this.fade(v, .0002, 0, f || .6); this.kill(v, (f || .6) + .1); },
  setMusic(id, o) {
    if (this.musicId === id && this.music) return;
    const old = this.music;
    if (old) { this.fade(old, .0002, 0, .8); this.kill(old, 1.0); }
    this.musicId = id; this.musicPos = 0;
    this.music = this.voice(id, Object.assign({ music: true, loop: true, vol: .8, space: false, reverb: .12, attack: .8 }, o || {}));
    this.musicT0 = this.ctx ? this.ctx.currentTime : 0;
    LOG('music', 'тема: ' + id, [id], null, 'debug');
  },
  stopMusic(f) {
    if (this.music) { this.fade(this.music, .0002, 0, f || .8); this.kill(this.music, (f || .8) + .1); }
    this.music = null; this.musicId = null;
  },
  /* музыка загрузки: те же тайминги, что в index.html */
  async startLoadMusic() {
    if (!this.ctx) return;
    this.loading = true;
    await this.ensure(['menu_loading']);
    const b = this.buf('menu_loading'); if (!b || !this.loading) return;
    const dur = Math.max(2, b.duration), XF = Math.min(1, dur * .2);
    const loopFrom = dur > 9 ? dur - 8 : Math.max(0, dur - XF * 2), VOL = .85;
    const seg = off => this.voice('menu_loading', { music: true, vol: VOL, space: false, offset: off, attack: XF, reverb: .1 });
    let cur = seg(0);
    LOG('load-music-start', 'музыка загрузки запущена', ['AU.startLoadMusic()']);
    const schedule = (from, wait) => {
      if (!this.loading) return;
      this._loadTimer = setTimeout(() => {
        if (!this.loading) return;
        const next = seg(from);
        if (cur) { this.fade(cur, .0002, 0, XF); this.kill(cur, XF + .1); }
        cur = next; this.music = cur; this.musicId = 'menu_loading';
        schedule(loopFrom, Math.max(.25, Math.max(.4, dur - from) - XF));
      }, Math.max(60, wait * 1000));
    };
    this.music = cur; this.musicId = 'menu_loading';
    schedule(loopFrom, Math.max(.25, dur - XF));
  },
  stopLoadMusic() { this.loading = false; if (this._loadTimer) { clearTimeout(this._loadTimer); this._loadTimer = null; } },
  /* ПАУЗА: сухой сигнал глохнет за 0.12 c, реверб-хвост звучит ещё ~2 c */
  pauseAll() {
    if (this.paused || !this.ctx) return;
    this.paused = true;
    if (this.music && this.musicId) {
      const b = this.buf(this.musicId);
      this.musicPos = b ? (this.musicPos + (this.ctx.currentTime - this.musicT0)) % b.duration : 0;
      this.fade(this.music, .0002, 0, .12); this.kill(this.music, 2.2); this.music = null;
    }
    for (const [tag, v] of [...this.loops]) { this.loops.delete(tag); this.fade(v, .0002, 0, .12); this.kill(v, 2.2); }
    for (const v of [...this.voices]) { if (!v.music) { this.fade(v, .0002, 0, .12); this.kill(v, 2.2); } }
    LOG('audio-pause', 'пауза: эхо-хвост 2.2 c', ['AU.pauseAll()']);
  },
  resumeAll() {
    if (!this.paused) return;
    this.paused = false;
    try { if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {}
    if (this.musicId) {
      const id = this.musicId;
      this.music = this.voice(id, { music: true, loop: true, vol: .8, space: false, offset: this.musicPos, attack: .3, reverb: .12 });
      this.musicT0 = this.ctx.currentTime;
    }
    ROOM.applyAmbience(true);
  },
  ui(id) { this.voice(id, { vol: .55, space: false, reverb: .05 }); },
  step(kind, pos, run) {
    const set = kind === 'carpet' ? ['step_carpet_1', 'step_carpet_2'] : kind === 'wood' ? ['step_wood_1', 'step_wood_2'] : ['step_floor_1', 'step_floor_2', 'step_floor_3'];
    this.voice(pick(set), { pos, vol: run ? .5 : .32, range: 18 });
  },
  thunder() { this.voice('storm_' + rndI(1, 9), { vol: rnd(.55, .85), space: false, reverb: .8 }); },
  scary(pos) { this.voice('scary_' + rndI(1, 11), { pos, vol: .8, range: 44, reverb: .5 }); },
  heart(strong) { this.voice(strong ? 'heart_2' : 'heart_1', { vol: strong ? .5 : .3, space: false, reverb: .08 }); },
  stopEverything() {
    this.stopLoadMusic();
    for (const v of [...this.voices]) { try { v.src.stop(); } catch (e) {} }
    this.voices.clear(); this.loops.clear(); this.music = null; this.musicId = null;
  }
};

/* ─────────────────────────── 5. ТЕКСТУРЫ / МАТЕРИАЛЫ ─────────────────────────── */
const TEX = {
  cache: {},
  proc(name, size, painter) {
    const t = new B.DynamicTexture('px_' + name, { width: size, height: size }, RT.scene, true);
    const c = t.getContext(); painter(c, size); t.update(false);
    t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
    return t;
  },
  noise(c, s, base, amp, grain) {
    c.fillStyle = base; c.fillRect(0, 0, s, s);
    const img = c.getImageData(0, 0, s, s), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amp; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    c.putImageData(img, 0, 0);
    for (let i = 0; i < (grain || 0); i++) { c.fillStyle = 'rgba(0,0,0,' + (Math.random() * .14) + ')'; c.fillRect(Math.random() * s, Math.random() * s, rnd(1, 3), rnd(1, 3)); }
  },
  make(name) {
    if (this.cache[name]) return this.cache[name];
    const S = 512; let t;
    if (name === 'wood') t = this.proc(name, S, (c, s) => {
      this.noise(c, s, '#3a2a1c', 26, 900);
      for (let i = 0; i < 9; i++) { const y = i * s / 9; c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, y, s, 2); c.strokeStyle = 'rgba(92,66,42,.32)'; c.lineWidth = 1; for (let k = 0; k < 16; k++) { c.beginPath(); c.moveTo(0, y + rnd(3, s / 9)); c.bezierCurveTo(s * .3, y + rnd(2, s / 9), s * .6, y + rnd(2, s / 9), s, y + rnd(3, s / 9)); c.stroke(); } }
    });
    else if (name === 'wall') t = this.proc(name, S, (c, s) => {
      this.noise(c, s, '#2b2620', 20, 1500);
      c.strokeStyle = 'rgba(18,14,10,.55)';
      for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(rnd(0, s), 0); c.lineTo(rnd(0, s), s); c.stroke(); }
      c.fillStyle = 'rgba(62,52,42,.22)';
      for (let i = 0; i < 46; i++) c.fillRect(rnd(0, s), rnd(0, s), rnd(4, 28), rnd(4, 28));
    });
    else if (name === 'brick') t = this.proc(name, S, (c, s) => {
      this.noise(c, s, '#241d19', 18, 800);
      const bh = s / 10;
      for (let r = 0; r < 10; r++) for (let k = 0; k < 5; k++) { const off = (r % 2) * s / 10; c.fillStyle = 'rgb(' + rndI(46, 74) + ',' + rndI(32, 48) + ',' + rndI(26, 38) + ')'; c.fillRect(k * s / 5 + off + 2, r * bh + 2, s / 5 - 4, bh - 4); }
    });
    else if (name === 'tile') t = this.proc(name, S, (c, s) => {
      const n = 8;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? '#1d1b18' : '#3d3a34'; c.fillRect(x * s / n, y * s / n, s / n, s / n); }
      this.noise(c, s, 'rgba(0,0,0,0)', 0, 1200);
    });
    else if (name === 'carpet') t = this.proc(name, S, (c, s) => {
      this.noise(c, s, '#3a1414', 22, 2600);
      c.strokeStyle = 'rgba(124,92,52,.35)'; c.lineWidth = 6; c.strokeRect(24, 24, s - 48, s - 48); c.strokeRect(54, 54, s - 108, s - 108);
    });
    else if (name === 'stone') t = this.proc(name, S, (c, s) => {
      this.noise(c, s, '#2a2a28', 24, 2000);
      for (let i = 0; i < 64; i++) { c.fillStyle = 'rgba(0,0,0,.24)'; c.beginPath(); c.ellipse(rnd(0, s), rnd(0, s), rnd(8, 34), rnd(6, 22), rnd(0, 3), 0, TAU); c.fill(); }
    });
    else if (name === 'metal') t = this.proc(name, 256, (c, s) => { this.noise(c, s, '#4a4a4e', 16, 400); c.strokeStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 60; i++) { c.beginPath(); c.moveTo(0, rnd(0, s)); c.lineTo(s, rnd(0, s)); c.stroke(); } });
    else if (name === 'fabric') t = this.proc(name, 256, (c, s) => this.noise(c, s, '#2e2a33', 18, 1800));
    else t = this.proc(name, 256, (c, s) => this.noise(c, s, '#33302c', 18, 900));
    this.cache[name] = t;
    return t;
  },
  net(mat, key, uS, vS) {
    const pair = TEXNET[key]; if (!pair) return;
    try {
      const t = new B.Texture(pair[0], RT.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE,
        () => { try { t.uScale = uS; t.vScale = vS; mat.diffuseTexture = t; LOADER.feed(210000); } catch (e) {} },
        () => { LOG('tex-net', 'сетевая текстура недоступна: ' + key, [pair[0]], null, 'debug'); });
      t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
      const n = new B.Texture(pair[1], RT.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE,
        () => { try { n.uScale = uS; n.vScale = vS; n.level = .7; mat.bumpTexture = n; LOADER.feed(170000); } catch (e) {} }, () => {});
      n.wrapU = n.wrapV = B.Texture.WRAP_ADDRESSMODE;
    } catch (e) {}
  }
};

const MAT = {
  m: {},
  std(name, tex, spec, tile) {
    const m = new B.StandardMaterial('m_' + name, RT.scene);
    const t = TEX.make(tex); t.uScale = tile; t.vScale = tile;
    m.diffuseTexture = t;
    m.specularColor = new B.Color3(spec, spec, spec); m.specularPower = 48;
    m.ambientColor = new B.Color3(.24, .24, .26);
    m.maxSimultaneousLights = 6;
    this.m[name] = m; return m;
  },
  flat(name, r, g, b, spec) {
    const m = new B.StandardMaterial('m_' + name, RT.scene);
    m.diffuseColor = new B.Color3(r, g, b);
    m.specularColor = new B.Color3(spec || .05, spec || .05, spec || .05);
    m.ambientColor = new B.Color3(.22, .22, .24); m.maxSimultaneousLights = 6;
    this.m[name] = m; return m;
  },
  emis(name, r, g, b) {
    const m = new B.StandardMaterial('m_' + name, RT.scene);
    m.diffuseColor = new B.Color3(0, 0, 0); m.emissiveColor = new B.Color3(r, g, b);
    m.specularColor = new B.Color3(0, 0, 0); m.disableLighting = true;
    this.m[name] = m; return m;
  },
  build() {
    this.std('floorWood', 'wood', .06, 10);
    this.std('wall', 'wall', .02, 6);
    this.std('brick', 'brick', .02, 8);
    this.std('tile', 'tile', .12, 8);
    this.std('carpet', 'carpet', .01, 3);
    this.std('stone', 'stone', .04, 12);
    this.std('wood', 'wood', .08, 2);
    this.std('metal', 'metal', .35, 2);
    this.std('fabric', 'fabric', .02, 2);
    this.flat('dark', .07, .07, .08);
    this.flat('white', .62, .60, .56, .1);
    this.flat('gold', .62, .48, .16, .5);
    this.flat('glass', .3, .38, .42, .6); this.m.glass.alpha = .26; this.m.glass.backFaceCulling = false;
    this.flat('blood', .32, .04, .04);
    this.flat('voland', .035, .035, .045);
    this.emis('eye', 1, .25, .1); this.emis('flame', 1, .62, .22);
    this.emis('heart', .9, .12, .2); this.emis('key', .95, .78, .25); this.emis('coin', .95, .8, .25);
    this.emis('lens', .9, .86, .7);
    TEX.net(this.m.floorWood, 'wood', 10, 10);
    TEX.net(this.m.brick, 'brick', 8, 8);
    TEX.net(this.m.tile, 'tile', 8, 8);
    TEX.net(this.m.stone, 'stone', 12, 12);
  }
};

/* ─────────────────────────── 6. КАРТА / СВЯЗИ / СЦЕНАРИЙ ─────────────────────────── */
const MAP = {
  rooms: [],
  add(id, name, x, z, w, d, o) { const r = Object.assign({ id, name, x, z, w, d, y: 0, type: 'room', props: [], lights: [] }, o || {}); this.rooms.push(r); return r; },
  build() {
    this.rooms = [];
    const A = this.add.bind(this);
    A('corN', 'Северная галерея', -40.5, -28.5, 81, 4.5, { always: true, type: 'corridor', floor: 'wood' });
    A('corS', 'Южная галерея', -40.5, 24, 81, 4.5, { always: true, type: 'corridor', floor: 'wood' });
    A('corW', 'Западная галерея', -40.5, -24, 4.5, 48, { always: true, type: 'corridor', floor: 'wood' });
    A('corE', 'Восточная галерея', 36, -24, 4.5, 48, { always: true, type: 'corridor', floor: 'wood' });
    A('corM', 'Центральный коридор', -36, -2.25, 72, 4.5, { always: true, type: 'corridor', floor: 'carpet' });
    A('corV', 'Поперечный коридор', -2.25, -24, 4.5, 48, { always: true, type: 'corridor', floor: 'carpet' });
    A('hall', 'Большой зал', -24, -24, 21.75, 21.75, { always: true, type: 'hall', floor: 'tile', grand: true });
    A('dining', 'Ресторан', 2.25, -24, 21.75, 21.75, { always: true, type: 'dining', floor: 'wood' });
    A('court', 'Внутренний двор', 2.25, 2.25, 21.75, 21.75, { always: true, type: 'stone', outdoor: true, floor: 'stone' });
    A('ballroom', 'Бальный зал', -24, 2.25, 21.75, 21.75, { type: 'hall', floor: 'wood', door: { side: 'n', at: .5 } });
    A('foyer', 'Фойе', -13.5, 28.5, 27, 13.5, { always: true, type: 'hall', floor: 'tile', exit: true });
    A('porch', 'Крыльцо', -13.5, 42, 27, 9, { always: true, type: 'stone', outdoor: true, floor: 'stone' });
    for (let i = 0; i < 6; i++) A('n' + (i + 1), 'Номер 10' + (i + 1), -40.5 + i * 13.5, -42, 13.5, 13.5, { door: { side: 's', at: .5 }, lux: i % 2 === 1 });
    A('s1', 'Номер 111', -40.5, 28.5, 13.5, 13.5, { door: { side: 'n', at: .5 } });
    A('s2', 'Номер 112', -27, 28.5, 13.5, 13.5, { door: { side: 'n', at: .5 }, lux: true });
    A('s3', 'Номер 113', 13.5, 28.5, 13.5, 13.5, { door: { side: 'n', at: .5 }, lux: true });
    A('s4', 'Номер 114', 27, 28.5, 13.5, 13.5, { door: { side: 'n', at: .5 } });
    for (let i = 0; i < 4; i++) A('w' + (i + 1), 'Номер 20' + (i + 1), -54, -24 + i * 12, 13.5, 12, { door: { side: 'e', at: .5 }, lux: i % 2 === 0 });
    for (let i = 0; i < 4; i++) A('e' + (i + 1), 'Номер 30' + (i + 1), 40.5, -24 + i * 12, 13.5, 12, { door: { side: 'w', at: .5 }, lux: i % 2 === 1 });
    A('library', 'Библиотека', -36, -24, 12, 10.5, { door: { side: 'e', at: .5 }, type: 'library' });
    A('office', 'Кабинет', -36, -13.5, 12, 11.25, { door: { side: 'e', at: .5 }, type: 'office' });
    A('kitchen', 'Кухня', 24, -24, 12, 10.5, { door: { side: 'w', at: .5 }, type: 'kitchen' });
    A('pantry', 'Кладовая', 24, -13.5, 12, 11.25, { door: { side: 'w', at: .5 }, type: 'store' });
    A('storage', 'Склад', -36, 12.75, 12, 11.25, { door: { side: 'w', at: .5 }, type: 'store' });
    A('t1', 'Уборная', -36, 2.25, 12, 10.5, { always: true, type: 'toilet', arch: ['w'], floor: 'tile' });
    A('t2', 'Уборная', 24, 12.75, 12, 11.25, { always: true, type: 'toilet', arch: ['w'], floor: 'tile' });
    A('terrace', 'Терраса', 24, 2.25, 12, 10.5, { always: true, type: 'stone', outdoor: true, arch: ['w'], floor: 'stone' });
    A('studio', 'Мастерская Воланда', -24, -24, 21.75, 21.75, { y: WALL_H, type: 'boss', boss: true, floor: 'wood', door: { side: 'e', at: .15, gate: 'k4f' } });
    return this.rooms;
  },
  room(id) { for (const r of this.rooms) if (r.id === id) return r; return null; },
  doorRooms() { return this.rooms.filter(r => r.door && !r.boss); },
  at(x, z, y) {
    let best = null;
    for (const r of this.rooms) {
      if (x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d && Math.abs(r.y - y) < 3.2) { if (!best || r.y > best.y) best = r; }
    }
    return best;
  }
};

const ADJ = {
  edges: [], links: [],
  build() {
    this.edges = []; this.links = [];
    const R = MAP.rooms, eps = .06, opp = { n: 's', s: 'n', w: 'e', e: 'w' };
    const line = (r, s) => s === 'n' ? r.z : s === 's' ? r.z + r.d : s === 'w' ? r.x : r.x + r.w;
    const span = (r, s) => (s === 'n' || s === 's') ? [r.x, r.x + r.w] : [r.z, r.z + r.d];
    for (let i = 0; i < R.length; i++) {
      const a = R[i];
      for (const side of ['n', 's', 'w', 'e']) {
        const L = line(a, side), sp = span(a, side), t0 = sp[0], t1 = sp[1];
        let nb = null, nside = null;
        for (let j = 0; j < R.length; j++) {
          if (i === j) continue;
          const b = R[j]; if (a.y !== b.y) continue;
          const o = opp[side];
          if (Math.abs(line(b, o) - L) > eps) continue;
          const bs = span(b, o);
          if (Math.min(t1, bs[1]) - Math.max(t0, bs[0]) > .4) { nb = b; nside = o; break; }
        }
        if (nb && a.id > nb.id) continue;
        const opens = [];
        const push = (kind, at, width, room, gate) => {
          const c = t0 + (t1 - t0) * at, h = width / 2;
          opens.push({ kind, t0: Math.max(t0, c - h), t1: Math.min(t1, c + h), room, gate });
        };
        if (a.door && a.door.side === side) push('door', a.door.at, DOOR_W, a.id, a.door.gate);
        if (nb && nb.door && nb.door.side === nside) push('door', nb.door.at, DOOR_W, nb.id, nb.door.gate);
        if ((a.arch || []).indexOf(side) >= 0) push('arch', .5, ARCH_W, a.id);
        if (nb && (nb.arch || []).indexOf(nside) >= 0) push('arch', .5, ARCH_W, nb.id);
        if (a.exit && side === 's' && nb && nb.id === 'porch') push('exit', .5, 3.6, 'exit');
        if (!opens.length && nb && a.always && nb.always && a.type !== 'toilet' && nb.type !== 'toilet') push('open', .5, Math.min(t1 - t0, 6), null);
        const e = { a: a.id, b: nb ? nb.id : null, side, line: L, t0, t1, opens, y: a.y, outer: !nb };
        if (!nb && !a.outdoor && !a.boss && a.type !== 'corridor' && (t1 - t0) > 6) {
          const outer = (side === 'n' && a.z <= -40) || (side === 's' && a.z + a.d >= 42) || (side === 'w' && a.x <= -50) || (side === 'e' && a.x + a.w >= 50);
          if (outer) { const len = t1 - t0, n = Math.max(1, Math.floor(len / 7)); for (let k = 0; k < n; k++) { const c = t0 + len * (k + .5) / n; opens.push({ kind: 'window', t0: c - 1.5, t1: c + 1.5 }); } }
        }
        this.edges.push(e);
        for (const o of opens) if (o.kind !== 'window') this.links.push({ a: a.id, b: nb ? nb.id : null, kind: o.kind, door: o.room, gate: o.gate });
      }
    }
    this.links.push({ a: 'hall', b: 'studio', kind: 'stairs', door: 'studio', gate: 'k4f' });
    LOG('map', 'комнат ' + MAP.rooms.length + ', рёбер ' + this.edges.length + ', связей ' + this.links.length, ['ADJ.build()']);
  },
  neighbors(id, pass) {
    const out = [];
    for (const l of this.links) {
      if (l.a !== id && l.b !== id) continue;
      const to = l.a === id ? l.b : l.a; if (!to) continue;
      if ((l.kind === 'door' || l.kind === 'stairs') && !pass(l.door, l.gate)) continue;
      if (l.kind === 'exit' && !pass('exit', 'exit')) continue;
      out.push(to);
    }
    return out;
  },
  reach(start, pass) {
    const seen = new Set([start]), q = [start];
    while (q.length) { const c = q.shift(); for (const n of this.neighbors(c, pass)) if (!seen.has(n)) { seen.add(n); q.push(n); } }
    return seen;
  }
};

const SCEN = {
  roles: {}, keyIn: {}, loot: {}, seed: 0, plan: [],
  containers() { const out = []; for (const r of MAP.rooms) for (const p of r.props) if (p.container) out.push(p); return out; },
  generate(seed) {
    const rng = mulberry32(seed);
    const ids = MAP.doorRooms().map(r => r.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    const roles = {};
    ids.slice(0, 2).forEach(id => roles[id] = 'open');
    ids.slice(2, 17).forEach(id => roles[id] = 'key');
    ids.slice(17).forEach(id => roles[id] = 'sealed');
    const CS = this.containers(), byRoom = {};
    for (const c of CS) { (byRoom[c.room] = byRoom[c.room] || []).push(c); }
    const keyIn = {}, loot = {}, used = new Set();
    const opened = new Set();
    const pass = id => roles[id] === 'open' || opened.has(id);
    let reach = ADJ.reach('foyer', pass);
    const pool = () => { const a = []; for (const rid of reach) for (const c of (byRoom[rid] || [])) if (!used.has(c.cid)) a.push(c); return a; };
    const left = ids.filter(id => roles[id] === 'key');
    let guard = 0;
    while (left.length && guard++ < 200) {
      const frontier = [];
      for (const l of ADJ.links) {
        if (l.kind !== 'door' || l.gate) continue;
        if (roles[l.door] !== 'key' || opened.has(l.door)) continue;
        if (reach.has(l.a) || (l.b && reach.has(l.b))) frontier.push(l.door);
      }
      if (!frontier.length) break;
      const door = frontier[Math.floor(rng() * frontier.length)];
      const p = pool(); if (!p.length) break;
      const c = p[Math.floor(rng() * p.length)];
      used.add(c.cid); keyIn[c.cid] = door;
      opened.add(door);
      const ix = left.indexOf(door); if (ix >= 0) left.splice(ix, 1);
      reach = ADJ.reach('foyer', pass);
    }
    for (const c of CS) {
      if (keyIn[c.cid]) { loot[c.cid] = { kind: 'key' }; continue; }
      const r = rng(); let a = 0;
      if (r < (a += .20)) loot[c.cid] = { kind: 'none' };
      else if (r < (a += .25)) loot[c.cid] = { kind: 'coin', n: 10 + Math.floor(rng() * 66) };
      else if (r < (a += .15)) loot[c.cid] = { kind: 'coin', n: 76 + Math.floor(rng() * 75) };
      else if (r < (a += .25)) loot[c.cid] = { kind: 'heart', n: rng() < .5 ? 10 : 20 };
      else loot[c.cid] = { kind: 'heart', n: 50 };
    }
    return { seed, roles, keyIn, loot };
  },
  solve(sc) {
    const roles = sc.roles, keyIn = sc.keyIn, opened = new Set(), taken = new Set();
    let has4f = false, keys = 0, steps = 0;
    const log = [];
    const pass = (id, gate) => {
      if (gate === 'k4f') return has4f;
      if (gate === 'exit') return false;
      return roles[id] === 'open' || opened.has(id);
    };
    let reach = ADJ.reach('foyer', pass);
    const collect = () => { for (const rid of reach) { const r = MAP.room(rid); if (!r) continue; for (const p of r.props) if (p.container && keyIn[p.cid] && !taken.has(p.cid)) { taken.add(p.cid); keys++; log.push('key@' + p.cid); } } };
    collect();
    if (!keys) return { ok: false, why: 'нет первого ключа' };
    while (steps++ < 200) {
      let progress = false;
      for (const l of ADJ.links) {
        if (l.kind !== 'door' || l.gate) continue;
        if (roles[l.door] !== 'key' || opened.has(l.door)) continue;
        if ((reach.has(l.a) || (l.b && reach.has(l.b))) && keys > 0) {
          keys--; opened.add(l.door); log.push('open ' + l.door);
          reach = ADJ.reach('foyer', pass); collect(); progress = true;
          if (opened.size >= 15) break;
        }
      }
      if (opened.size >= 15) { has4f = true; log.push('key4f'); reach = ADJ.reach('foyer', pass); break; }
      if (!progress) break;
    }
    if (opened.size < 15) return { ok: false, why: 'цепочка оборвалась на ' + opened.size };
    if (!reach.has('studio')) return { ok: false, why: 'мастерская недостижима' };
    log.push('boss → exit');
    return { ok: true, log, doors: opened.size };
  },
  make(seed) {
    for (let i = 0; i < 40; i++) {
      const s = (seed + i * 7919) >>> 0, sc = this.generate(s), v = this.solve(sc);
      if (v.ok) { this.apply(sc); this.plan = v.log; LOG('scenario', 'проходимость доказана: seed=' + s + ', дверей=' + v.doors, v.log.slice(0, 60)); return sc; }
    }
    const sc = this.generate(seed >>> 0);
    const pub = [];
    for (const id of ['dining', 'court', 'hall', 'foyer', 't1', 't2', 'terrace', 'corM', 'corV']) { const r = MAP.room(id); if (r) for (const p of r.props) if (p.container) pub.push(p); }
    const keyDoors = Object.keys(sc.roles).filter(id => sc.roles[id] === 'key');
    sc.keyIn = {};
    keyDoors.forEach((d, i) => { const c = pub[i % pub.length]; sc.keyIn[c.cid] = d; sc.loot[c.cid] = { kind: 'key' }; });
    this.apply(sc); this.plan = ['fallback'];
    LOG('scenario', 'резервный расклад: все ключи в открытых зонах', [], null, 'warn');
    return sc;
  },
  apply(sc) {
    this.seed = sc.seed; this.roles = sc.roles; this.keyIn = sc.keyIn; this.loot = sc.loot;
    let keys = 0;
    for (const r of MAP.rooms) for (const p of r.props) {
      if (!p.container) continue;
      p.hasKey = !!this.keyIn[p.cid];
      p.loot = p.hasKey ? { kind: 'key' } : (this.loot[p.cid] || { kind: 'none' });
      if (p.hasKey) keys++;
    }
    LOG('scenario-keys', 'ключей разложено: ' + keys, ['SCEN.apply()']);
  }
};

/* ─────────────────────────── 7. КОЛЛИЗИИ / НАВИГАЦИЯ ─────────────────────────── */
const SOLIDS = [];
function solid(x0, z0, x1, z1, y0, y1, tag, ref) { const s = { x0, z0, x1, z1, y0, y1, tag, ref, on: true }; SOLIDS.push(s); return s; }
const NAV = {
  groundAt(x, z, py) {
    let g = -60;
    const r = MAP.at(x, z, py);
    if (r) g = r.y;
    for (const s of SOLIDS) {
      if (!s.on || s.tag !== 'step') continue;
      if (x > s.x0 - .04 && x < s.x1 + .04 && z > s.z0 - .04 && z < s.z1 + .04 && s.y1 <= py + STEP_UP && s.y1 > g) g = s.y1;
    }
    return g;
  },
  blocked(x, z, py, r) {
    const lo = py + .32, hi = py + 1.62;
    for (const s of SOLIDS) {
      if (!s.on) continue;
      if (s.y1 <= lo || s.y0 >= hi) continue;
      if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return s;
    }
    return null;
  },
  move(px, pz, py, dx, dz, r) {
    let x = px, z = pz;
    const nx = x + dx; if (!this.blocked(nx, z, py, r)) x = nx;
    const nz = z + dz; if (!this.blocked(x, nz, py, r)) z = nz;
    return { x, z, hit: Math.abs(x - (px + dx)) > 1e-5 || Math.abs(z - (pz + dz)) > 1e-5 };
  },
  segBox(x0, z0, x1, z1, s) {
    let t0 = 0, t1 = 1;
    const dx = x1 - x0, dz = z1 - z0;
    const p = [-dx, dx, -dz, dz], q = [x0 - s.x0, s.x1 - x0, z0 - s.z0, s.z1 - z0];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-9) { if (q[i] < 0) return false; }
      else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
    }
    return true;
  },
  wallsBetween(a, b) {
    let w = 0, d = 0;
    for (const s of SOLIDS) {
      if (!s.on || (s.tag !== 'wall' && s.tag !== 'door')) continue;
      if (s.y0 > Math.max(a.y, b.y) || s.y1 < Math.min(a.y, b.y) - 1) continue;
      if (this.segBox(a.x, a.z, b.x, b.z, s)) { if (s.tag === 'door') d++; else w++; if (w + d > 6) break; }
    }
    return { w, d };
  },
  los(a, b) { const r = this.wallsBetween(a, b); return r.w === 0 && r.d === 0; },
  roomOf(p) { return MAP.at(p.x, p.z, p.y - EYE + .3); }
};

/* ─────────────────────────── 8. ГЕОМЕТРИЯ ─────────────────────────── */
const GEO = {
  root: null,
  box(n, w, h, d, mat, x, y, z, parent) { const m = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, RT.scene); m.material = mat; m.position.set(x, y, z); m.parent = parent || this.root; m.isPickable = false; m.receiveShadows = true; return m; },
  cyl(n, h, dt, db, mat, x, y, z, parent, tess) { const m = B.MeshBuilder.CreateCylinder(n, { height: h, diameterTop: dt, diameterBottom: db, tessellation: tess || 14 }, RT.scene); m.material = mat; m.position.set(x, y, z); m.parent = parent || this.root; m.isPickable = false; return m; },
  sph(n, d, mat, x, y, z, parent) { const m = B.MeshBuilder.CreateSphere(n, { diameter: d, segments: 10 }, RT.scene); m.material = mat; m.position.set(x, y, z); m.parent = parent || this.root; m.isPickable = false; return m; },
  build() {
    for (const r of MAP.rooms) this.room(r);
    for (const e of ADJ.edges) this.edge(e);
    this.stairs();
    let n = 0;
    for (const m of RT.scene.meshes) { if (m.metadata && m.metadata.static) { try { m.freezeWorldMatrix(); } catch (e) {} n++; } }
    LOG('geometry', 'сеток ' + RT.scene.meshes.length + ', статических заморожено ' + n + ', коллайдеров ' + SOLIDS.length, ['GEO.build()']);
  },
  room(r) {
    const y = r.y, fm = MAT.m[r.floor === 'carpet' ? 'carpet' : r.floor === 'tile' ? 'tile' : r.floor === 'stone' ? 'stone' : 'floorWood'];
    const hole = (r.id === 'hall' || r.id === 'studio');
    if (hole) {
      const f1 = this.box('f_' + r.id + 'a', 17.5, .2, r.d, fm, r.x + 8.75, y - .1, r.z + r.d / 2);
      const f2 = this.box('f_' + r.id + 'b', 4.25, .2, 3.35, fm, r.x + r.w - 2.125, y - .1, r.z + 1.675);
      const f3 = this.box('f_' + r.id + 'c', 4.25, .2, 1.75, fm, r.x + r.w - 2.125, y - .1, r.z + r.d - .875);
      [f1, f2, f3].forEach(m => { m.metadata = { static: true }; });
    } else {
      const f = this.box('f_' + r.id, r.w, .2, r.d, fm, r.x + r.w / 2, y - .1, r.z + r.d / 2);
      f.metadata = { static: true };
    }
    if (!r.outdoor) {
      if (hole) {
        const c1 = this.box('c_' + r.id + 'a', 17.5, .2, r.d, MAT.m.wall, r.x + 8.75, y + WALL_H + .1, r.z + r.d / 2);
        const c2 = this.box('c_' + r.id + 'b', 4.25, .2, 1.75, MAT.m.wall, r.x + r.w - 2.125, y + WALL_H + .1, r.z + r.d - .875);
        c1.metadata = { static: true }; c2.metadata = { static: true };
      } else {
        const c = this.box('c_' + r.id, r.w, .2, r.d, MAT.m.wall, r.x + r.w / 2, y + WALL_H + .1, r.z + r.d / 2);
        c.metadata = { static: true };
      }
    }
  },
  edge(e) {
    const horiz = e.side === 'n' || e.side === 's', y = e.y;
    const mat = e.outer ? MAT.m.brick : MAT.m.wall;
    const ops = e.opens.slice().sort((a, b) => a.t0 - b.t0);
    const put = (t0, t1, y0, y1) => {
      if (t1 - t0 < .02 || y1 - y0 < .02) return null;
      const len = t1 - t0, cx = (t0 + t1) / 2, cy = (y0 + y1) / 2;
      const m = horiz ? this.box('w', len, y1 - y0, WALL_T, mat, cx, y + cy, e.line)
                      : this.box('w', WALL_T, y1 - y0, len, mat, e.line, y + cy, cx);
      m.metadata = { static: true };
      if (y0 < 1.9) solid(horiz ? t0 : e.line - WALL_T / 2, horiz ? e.line - WALL_T / 2 : t0, horiz ? t1 : e.line + WALL_T / 2, horiz ? e.line + WALL_T / 2 : t1, y + y0, y + y1, 'wall');
      return m;
    };
    let cur = e.t0;
    for (const o of ops) {
      put(cur, o.t0, 0, WALL_H);
      if (o.kind === 'window') { put(o.t0, o.t1, 0, 1.2); put(o.t0, o.t1, 3.4, WALL_H); this.window(e, o, y); }
      else if (o.kind === 'door') { put(o.t0, o.t1, DOOR_H, WALL_H); DOORS.make(e, o, y, 'door'); }
      else if (o.kind === 'exit') { put(o.t0, o.t1, ARCH_H, WALL_H); DOORS.make(e, o, y, 'exit'); }
      else if (o.kind === 'arch') { put(o.t0, o.t1, ARCH_H, WALL_H); this.frame(e, o, y, ARCH_H); }
      cur = o.t1;
    }
    put(cur, e.t1, 0, WALL_H);
  },
  frame(e, o, y, h) {
    const horiz = e.side === 'n' || e.side === 's', w = o.t1 - o.t0, cx = (o.t0 + o.t1) / 2, jm = MAT.m.wood;
    const a = horiz ? this.box('j', .16, h, WALL_T + .08, jm, o.t0 + .08, y + h / 2, e.line) : this.box('j', WALL_T + .08, h, .16, jm, e.line, y + h / 2, o.t0 + .08);
    const b = horiz ? this.box('j', .16, h, WALL_T + .08, jm, o.t1 - .08, y + h / 2, e.line) : this.box('j', WALL_T + .08, h, .16, jm, e.line, y + h / 2, o.t1 - .08);
    const c = horiz ? this.box('l', w, .18, WALL_T + .08, jm, cx, y + h - .09, e.line) : this.box('l', WALL_T + .08, .18, w, jm, e.line, y + h - .09, cx);
    [a, b, c].forEach(m => { m.metadata = { static: true }; });
  },
  window(e, o, y) {
    const horiz = e.side === 'n' || e.side === 's', w = o.t1 - o.t0, cx = (o.t0 + o.t1) / 2;
    const g = horiz ? this.box('glass', w - .2, 2.1, .06, MAT.m.glass, cx, y + 2.3, e.line) : this.box('glass', .06, 2.1, w - .2, MAT.m.glass, e.line, y + 2.3, cx);
    g.metadata = { static: true };
    this.frame(e, o, y + 1.2, 2.2);
    const bar = horiz ? this.box('bar', .08, 2.1, .1, MAT.m.wood, cx, y + 2.3, e.line) : this.box('bar', .1, 2.1, .08, MAT.m.wood, e.line, y + 2.3, cx);
    bar.metadata = { static: true };
    WORLD.windows.push({ x: horiz ? cx : e.line, y: y + 2.3, z: horiz ? e.line : cx });
  },
  stairs() {
    const x0 = -6, w = 3.0, z0 = -4.5, steps = 17, rise = WALL_H / steps, run = .95;
    for (let i = 0; i < steps; i++) {
      const z = z0 - i * run, y = rise * (i + 1);
      const m = this.box('st', w, rise, run, MAT.m.wood, x0 + w / 2, y - rise / 2, z - run / 2);
      m.metadata = { static: true };
      solid(x0, z - run, x0 + w, z, 0, y, 'step');
      const rail = this.cyl('rail', .9, .07, .07, MAT.m.metal, x0 + w + .12, y + .45, z - run / 2);
      rail.metadata = { static: true };
    }
    const land = this.box('land', w + .8, .25, 3.4, MAT.m.wood, x0 + w / 2 - .4, WALL_H - .12, z0 - steps * run - 1.7);
    land.metadata = { static: true };
    solid(x0 - .8, z0 - steps * run - 3.4, x0 + w, z0 - steps * run, 0, WALL_H, 'step');
    WORLD.stairTop = { x: x0 + w / 2, z: z0 - steps * run - 1.7, y: WALL_H };
  }
};

/* ─────────────────────────── 9. ДВЕРИ ─────────────────────────── */
const DOORS = {
  list: [],
  make(e, o, y, kind) {
    const horiz = e.side === 'n' || e.side === 's', w = o.t1 - o.t0, cx = (o.t0 + o.t1) / 2;
    const role = kind === 'exit' ? 'exit' : (o.gate === 'k4f' ? 'gate' : (SCEN.roles[o.room] || 'open'));
    const pivot = new B.TransformNode('hinge_' + o.room, RT.scene);
    pivot.parent = GEO.root;
    const hingeT = o.t0 + .08;
    pivot.position.set(horiz ? hingeT : e.line, y, horiz ? e.line : hingeT);
    const leaf = this.leaf(horiz, w, kind, pivot);
    const sign = horiz ? (e.side === 'n' ? 1 : -1) : (e.side === 'w' ? -1 : 1);
    const s = solid(horiz ? o.t0 : e.line - .18, horiz ? e.line - .18 : o.t0, horiz ? o.t1 : e.line + .18, horiz ? e.line + .18 : o.t1, y, y + (kind === 'exit' ? ARCH_H : DOOR_H), 'door', o.room);
    const d = {
      id: o.room, kind, role, gate: o.gate || null, pivot, leaf, solid: s, sign,
      open: role === 'open', angle: 0, target: 0, horiz, y,
      x: horiz ? cx : e.line, z: horiz ? e.line : cx,
      locked: role === 'key' || role === 'sealed' || role === 'gate' || role === 'exit'
    };
    if (d.open) { d.target = sign * 1.45; d.angle = d.target; pivot.rotation.y = d.angle; s.on = false; }
    GEO.frame(e, o, y, kind === 'exit' ? ARCH_H : DOOR_H);
    if (role === 'sealed') {
      for (let i = 0; i < 3; i++) {
        const p = horiz ? GEO.box('plank', w, .22, .09, MAT.m.wood, cx, y + 1 + i * 1.1, e.line + .13 * sign)
                        : GEO.box('plank', .09, .22, w, MAT.m.wood, e.line + .13 * sign, y + 1 + i * 1.1, cx);
        p.rotation.z = i % 2 ? .12 : -.12;
        p.metadata = { static: true };
      }
    }
    if (kind === 'exit') {
      for (let i = 0; i < 3; i++) {
        const ch = horiz ? GEO.box('chain', w + .3, .16, .16, MAT.m.metal, cx, y + 1.1 + i * 1.0, e.line + .16 * sign)
                         : GEO.box('chain', .16, .16, w + .3, MAT.m.metal, e.line + .16 * sign, y + 1.1 + i * 1.0, cx);
        d['chain' + i] = ch;
      }
    }
    this.list.push(d);
    return d;
  },
  leaf(horiz, w, kind, pivot) {
    const h = kind === 'exit' ? ARCH_H - .14 : DOOR_H - .12;
    const m = GEO.box('door', horiz ? w - .16 : .11, h, horiz ? .11 : w - .16, MAT.m.wood, horiz ? (w - .16) / 2 : 0, h / 2, horiz ? 0 : (w - .16) / 2, pivot);
    GEO.sph('knob', .13, MAT.m.gold, horiz ? w - .42 : .1, 1.15, horiz ? .1 : w - .42, pivot);
    if (kind !== 'exit') {
      for (let i = 0; i < 2; i++) {
        const p = GEO.box('panel', horiz ? w - .6 : .04, h * .34, horiz ? .04 : w - .6, MAT.m.dark, horiz ? (w - .16) / 2 : .07, h * (.3 + i * .4), horiz ? .07 : (w - .16) / 2, pivot);
        p.isPickable = false;
      }
    }
    return m;
  },
  byId(id) { for (const d of this.list) if (d.id === id) return d; return null; },
  update(dt) {
    for (const d of this.list) {
      if (Math.abs(d.angle - d.target) > .002) {
        d.angle = lerp(d.angle, d.target, clamp(dt * 3.6, 0, 1));
        if (Math.abs(d.angle - d.target) < .04) d.angle = d.target;
        d.pivot.rotation.y = d.angle;
        d.solid.on = !d.open && Math.abs(d.angle) < .5;
      }
    }
  },
  swing(d, open) {
    if (d.open === open) return;
    d.open = open; d.target = open ? d.sign * 1.45 : 0;
    d.solid.on = !open;
    AU.play(open ? 'door_open_1' : pick(['door_close_1', 'door_close_2']), { pos: { x: d.x, y: d.y + 1.5, z: d.z }, vol: .85, range: 32 });
    VOLAND.hear(d.x, d.z, 20);
    HAPT.door();
  },
  tryOpen(d) {
    if (d.kind === 'exit') { QUEST.interactExit(d); return false; }
    if (d.role === 'sealed') { AU.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: { x: d.x, y: 1.5, z: d.z }, vol: .9 }); HUD.toast('Наглухо заколочено'); HAPT.tap(); return false; }
    if (d.role === 'gate') {
      if (!QUEST.has4f) { AU.play('door_locked_1', { pos: { x: d.x, y: 1.5, z: d.z }, vol: .9 }); HUD.toast('Нужен ключ от мастерской'); return false; }
      QUEST.has4f = false; PLAYER.keys = Math.max(0, PLAYER.keys - 1);
      AU.play('lock_open', { pos: { x: d.x, y: 1.5, z: d.z }, vol: .95 });
      d.role = 'open'; d.locked = false; this.swing(d, true);
      HUD.dialogue('Мастерская открыта. Он ждёт наверху.');
      SAVE.write(); return true;
    }
    if (d.locked) {
      if (PLAYER.keys > 0) {
        PLAYER.keys--; d.locked = false; d.role = 'open';
        AU.play(pick(['door_unlock_1', 'door_unlock_2', 'door_unlock_3']), { pos: { x: d.x, y: 1.5, z: d.z }, vol: .95 });
        this.swing(d, true); QUEST.onDoorOpened(d); SAVE.write(); return true;
      }
      AU.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: { x: d.x, y: 1.5, z: d.z }, vol: .9 });
      HUD.toast('Заперто — нужен ключ'); HAPT.tap(); return false;
    }
    this.swing(d, !d.open); SAVE.write(); return true;
  }
};

/* ─────────────────────────── 10. МЕБЕЛЬ / ЛУТ ─────────────────────────── */
const PROPS = {
  cid: 0,
  furnish(r) {
    const rng = mulberry32((r.id.charCodeAt(0) * 7919 + r.id.length * 104729 + r.id.charCodeAt(r.id.length - 1)) >>> 0);
    const y = r.y, cx = r.x + r.w / 2, cz = r.z + r.d / 2;
    const P = (kind, x, z, rot) => this.make(kind, r, x, y, z, rot || 0);
    const wall = (kind, side, off) => {
      const m = 1.15;
      if (side === 'n') return P(kind, r.x + r.w * off, r.z + m, 0);
      if (side === 's') return P(kind, r.x + r.w * off, r.z + r.d - m, Math.PI);
      if (side === 'w') return P(kind, r.x + m, r.z + r.d * off, Math.PI / 2);
      return P(kind, r.x + r.w - m, r.z + r.d * off, -Math.PI / 2);
    };
    if (r.type === 'corridor') {
      const horiz = r.w > r.d;
      for (let i = 1; i < 6; i++) { const t = i / 6; if (horiz) P('sconce', r.x + r.w * t, r.z + .35); else P('sconce', r.x + .35, r.z + r.d * t); }
      for (let i = 1; i < 4; i++) { const t = i / 4; if (horiz) P('painting', r.x + r.w * t, r.z + r.d - .22, Math.PI); else P('painting', r.x + r.w - .22, r.z + r.d * t, -Math.PI / 2); }
      if (r.w > 20) { P('chest', r.x + 3.5, cz); P('box', r.x + r.w - 3.5, cz); }
      else { P('chest', cx, r.z + 4); P('vase', cx, r.z + r.d - 4); }
      return;
    }
    if (r.type === 'toilet') { wall('sink', 'n', .3); wall('toilet', 'n', .72); wall('mirror', 'n', .3); P('drawer', r.x + r.w - 1.5, r.z + r.d - 1.5); return; }
    if (r.id === 'hall') {
      const cols = [[-7, -7], [7, -7], [-7, 7], [7, 7]];
      for (const c of cols) P('column', cx + c[0], cz + c[1]);
      P('chandelier', cx, cz); P('rug', cx, cz);
      wall('painting', 'n', .3); wall('painting', 'n', .7);
      P('bench', cx - 6, cz + 8); P('bench', cx + 6, cz + 8);
      P('chest', cx + 8.6, cz - 8.6); P('vaseT', cx - 8.6, cz - 8.6); P('box', cx - 8.6, cz + 8.6);
      return;
    }
    if (r.type === 'dining' || r.type === 'kitchen') {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
        const x = r.x + 4.5 + i * 6.5, z = r.z + 5 + j * 8.5;
        P('table', x, z); P('chair', x - 1.7, z); P('chair', x + 1.7, z);
        if ((i + j) % 2 === 0) P('vaseT', x, z);
      }
      wall('counter', 'n', .5);
      P('chest', r.x + r.w - 2.2, r.z + r.d - 2.2); P('box', r.x + 2.2, r.z + r.d - 2.2); P('crate', r.x + r.w - 2.2, r.z + 2.2);
      P('chandelier', cx, cz);
      return;
    }
    if (r.type === 'store') { for (let i = 0; i < 6; i++) P(pick(['crate', 'box', 'chest']), r.x + 2.2 + (i % 3) * 3.4, r.z + 2.2 + Math.floor(i / 3) * 3.8, rng() * TAU); wall('shelf', 'n', .5); return; }
    if (r.type === 'library' || r.type === 'office') {
      wall('shelf', 'n', .3); wall('shelf', 'n', .7); wall('shelf', 'w', .5);
      P('table', cx, cz); P('chair', cx, cz + 1.7); P('vaseT', cx, cz); P('lamp', cx + 1.3, cz - .6);
      P('chest', r.x + r.w - 1.7, r.z + r.d - 1.7); P('rug', cx, cz);
      return;
    }
    if (r.outdoor) {
      P('lampPost', r.x + 2.6, r.z + 2.6); P('bench', cx, r.z + r.d - 2.2);
      P('crate', r.x + r.w - 2.6, r.z + 2.6); P('box', r.x + r.w - 2.6, r.z + r.d - 2.6);
      for (let i = 0; i < 3; i++) P('plant', r.x + 2.4 + i * 4, r.z + r.d - 1.7);
      return;
    }
    if (r.id === 'foyer') {
      P('chandelier', cx, cz); P('rug', cx, cz + 2);
      wall('painting', 'w', .3); wall('painting', 'e', .3);
      P('bench', cx - 7.5, cz); P('chest', cx + 7.5, cz); P('box', cx + 7.5, cz - 3);
      P('plant', cx - 9.5, cz + 4); P('plant', cx + 9.5, cz + 4);
      return;
    }
    if (r.boss) {
      P('paintingBig', cx, r.z + .32); P('easel', cx - 4.5, cz); P('candles', cx + 4.5, cz);
      P('crate', r.x + 2.2, r.z + r.d - 2.2); P('mirror', r.x + r.w - .32, cz, -Math.PI / 2); P('rug', cx, cz);
      P('chest', r.x + 2.4, cz + 4);
      return;
    }
    if (r.id === 'ballroom') {
      P('chandelier', cx, cz); P('rug', cx, cz);
      for (let i = 0; i < 4; i++) P('column', r.x + 3 + (i % 2) * (r.w - 6), r.z + 3 + Math.floor(i / 2) * (r.d - 6));
      P('chest', r.x + 2.4, r.z + 2.4); P('vaseT', r.x + r.w - 2.4, r.z + 2.4); P('box', r.x + 2.4, r.z + r.d - 2.4);
      return;
    }
    wall('bed', 'w', .3); wall('wardrobe', 'n', .25); wall('drawer', 'n', .72);
    P('table', cx + 2, cz + 1); P('chair', cx + 2, cz + 2.7); P('lamp', cx + 2.9, cz + .6);
    P('rug', cx, cz + 1); wall('painting', 'e', .5);
    P(r.lux ? 'chest' : 'box', r.x + r.w - 1.9, r.z + r.d - 1.9);
    if (r.lux) { P('vaseT', cx + 2, cz + 1); P('mirror', r.x + r.w - .32, cz - 2, -Math.PI / 2); }
    if (rng() < .35) P('radio', cx - 3, cz - 3);
    if (rng() < .25) P('gramophone', cx - 3.4, cz + 3);
  },
  make(kind, r, x, y, z, rot) {
    const root = new B.TransformNode('p_' + kind + this.cid, RT.scene);
    root.parent = GEO.root; root.position.set(x, y, z); root.rotation.y = rot;
    const p = { kind, root, cid: r.id + ':' + kind + ':' + (this.cid++), room: r.id, container: false, opened: false, loot: null, anim: 0, animT: 0, parts: {}, x, y, z, base: 0 };
    const M = MAT.m;
    const add = (sx, sy, sz) => solid(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, y, y + sy, 'prop', p);
    switch (kind) {
      case 'bed':
        GEO.box('bed', 2.1, .5, 3.1, M.wood, 0, .25, 0, root); add(2.1, .62, 3.1);
        GEO.box('mat', 1.95, .28, 2.95, M.fabric, 0, .62, 0, root);
        GEO.box('pillow', 1.4, .18, .6, M.white, 0, .82, -1.1, root);
        GEO.box('head', 2.1, 1.1, .16, M.wood, 0, .8, -1.55, root);
        break;
      case 'wardrobe': {
        GEO.box('w', 1.8, 2.6, .8, M.wood, 0, 1.3, 0, root); add(1.8, 2.6, .8);
        const hinge = new B.TransformNode('wh', RT.scene); hinge.parent = root; hinge.position.set(-.88, 1.3, -.42);
        p.parts.door = hinge; p.openAngle = -1.7;
        GEO.box('wd', .86, 2.4, .07, M.wood, .43, 0, 0, hinge);
        GEO.sph('wk', .1, M.gold, .78, 0, -.06, hinge);
        p.container = true; break;
      }
      case 'drawer': {
        GEO.box('d', 1.3, 1.1, .65, M.wood, 0, .55, 0, root); add(1.3, 1.1, .65);
        p.parts.drawer = GEO.box('dr', 1.15, .34, .6, M.wood, 0, .78, 0, root);
        GEO.sph('k', .09, M.gold, 0, .78, -.33, root);
        p.container = true; break;
      }
      case 'chest': {
        GEO.box('c', 1.5, .85, .9, M.wood, 0, .42, 0, root); add(1.5, .9, .9);
        const lid = new B.TransformNode('cl', RT.scene); lid.parent = root; lid.position.set(0, .85, -.45);
        p.parts.lid = lid; p.openAngle = -1.5;
        GEO.box('lid', 1.5, .16, .9, M.wood, 0, .08, .45, lid);
        GEO.box('lock', .2, .22, .1, M.gold, 0, .7, -.46, root);
        p.container = true; break;
      }
      case 'box': case 'crate': {
        const w = kind === 'crate' ? 1.15 : .95;
        GEO.box('b', w, w * .8, w, M.wood, 0, w * .4, 0, root); add(w, w * .8, w);
        const lid = new B.TransformNode('bl', RT.scene); lid.parent = root; lid.position.set(0, w * .8, -w / 2);
        p.parts.lid = lid; p.openAngle = -1.9;
        GEO.box('lid', w, .1, w, M.wood, 0, .05, w / 2, lid);
        p.container = true; break;
      }
      case 'vase': case 'vaseT': {
        const base = kind === 'vaseT' ? .95 : 0;
        if (base) { GEO.box('vt', .8, .9, .8, M.wood, 0, .45, 0, root); add(.8, .9, .8); }
        p.base = base;
        p.parts.vase = GEO.cyl('vase', .62, .28, .46, M.white, 0, base + .31, 0, root);
        p.container = true; p.wobble = true; break;
      }
      case 'table':
        GEO.box('t', 2.2, .12, 1.3, M.wood, 0, .95, 0, root); add(2.2, 1.0, 1.3);
        for (const c of [[-1, -.55], [1, -.55], [-1, .55], [1, .55]]) GEO.box('leg', .12, .9, .12, M.wood, c[0], .45, c[1], root);
        break;
      case 'chair':
        GEO.box('s', .6, .1, .6, M.wood, 0, .55, 0, root);
        GEO.box('b', .6, .8, .1, M.wood, 0, .95, -.28, root);
        for (const c of [[-.24, -.24], [.24, -.24], [-.24, .24], [.24, .24]]) GEO.box('l', .08, .55, .08, M.wood, c[0], .27, c[1], root);
        add(.6, .6, .6);
        break;
      case 'shelf':
        GEO.box('sh', 2.4, 2.8, .5, M.wood, 0, 1.4, 0, root); add(2.4, 2.8, .5);
        for (let i = 0; i < 4; i++) for (let k = 0; k < 7; k++) GEO.box('bk', .16, .38, .3, M[['blood', 'fabric', 'wood'][k % 3]], -1 + k * .3, .5 + i * .65, .05, root);
        break;
      case 'counter':
        GEO.box('cn', 4.5, 1.1, .9, M.wood, 0, .55, 0, root); add(4.5, 1.1, .9);
        GEO.box('top', 4.6, .1, 1, M.stone, 0, 1.15, 0, root);
        break;
      case 'column':
        GEO.cyl('col', WALL_H, .9, 1.05, M.stone, 0, WALL_H / 2, 0, root, 18); add(1.05, WALL_H, 1.05);
        GEO.box('cap', 1.3, .3, 1.3, M.stone, 0, WALL_H - .15, 0, root);
        break;
      case 'chandelier': {
        GEO.cyl('ch', .5, 1.6, 1.2, M.gold, 0, WALL_H - .9, 0, root, 12);
        GEO.cyl('rod', .9, .06, .06, M.metal, 0, WALL_H - .35, 0, root);
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; GEO.sph('candle', .16, M.flame, Math.cos(a) * .7, WALL_H - .7, Math.sin(a) * .7, root); }
        const l = new B.PointLight('chl', new B.Vector3(x, y + WALL_H - 1.2, z), RT.scene);
        l.diffuse = new B.Color3(1, .78, .45); l.intensity = .55; l.range = 22;
        r.lights.push(l); p.parts.light = l; p.flicker = 1; break;
      }
      case 'sconce': {
        GEO.box('sc', .22, .5, .18, M.gold, 0, 2.5, 0, root);
        p.parts.flame = GEO.sph('fl', .16, M.flame, 0, 2.8, -.05, root);
        const l = new B.PointLight('scl', new B.Vector3(x, y + 2.8, z), RT.scene);
        l.diffuse = new B.Color3(1, .62, .3); l.intensity = .32; l.range = 11;
        r.lights.push(l); p.parts.light = l; p.flicker = 1; break;
      }
      case 'lamp': {
        GEO.cyl('st', 1.2, .07, .12, M.metal, 0, .6, 0, root);
        GEO.cyl('shade', .4, .35, .55, M.fabric, 0, 1.35, 0, root);
        const l = new B.PointLight('lmp', new B.Vector3(x, y + 1.3, z), RT.scene);
        l.diffuse = new B.Color3(1, .8, .55); l.intensity = .3; l.range = 9;
        r.lights.push(l); p.parts.light = l; p.flicker = 1; break;
      }
      case 'lampPost': {
        GEO.cyl('p', 4.2, .16, .22, M.metal, 0, 2.1, 0, root);
        GEO.sph('gl', .5, M.flame, 0, 4.3, 0, root);
        const l = new B.PointLight('lp', new B.Vector3(x, y + 4.3, z), RT.scene);
        l.diffuse = new B.Color3(.8, .85, 1); l.intensity = .5; l.range = 20;
        r.lights.push(l); p.parts.light = l; p.flicker = 1; break;
      }
      case 'candles': {
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; GEO.cyl('cd', .35, .09, .09, M.white, Math.cos(a) * .5, .18, Math.sin(a) * .5, root); GEO.sph('fl', .1, M.flame, Math.cos(a) * .5, .4, Math.sin(a) * .5, root); }
        const l = new B.PointLight('cds', new B.Vector3(x, y + .6, z), RT.scene);
        l.diffuse = new B.Color3(1, .6, .3); l.intensity = .35; l.range = 8;
        r.lights.push(l); p.parts.light = l; p.flicker = 1; break;
      }
      case 'painting': case 'paintingBig': {
        const w = kind === 'paintingBig' ? 4.2 : 1.6, h = kind === 'paintingBig' ? 3 : 1.2;
        GEO.box('fr', w, h, .1, M.gold, 0, 2.2, 0, root);
        const cv = GEO.box('cv', w - .16, h - .16, .04, M.dark, 0, 2.2, -.07, root);
        if (kind === 'paintingBig') { p.parts.painting = cv; WORLD.bigPainting = p; }
        break;
      }
      case 'mirror':
        GEO.box('mr', 1.2, 2, .08, M.gold, 0, 1.9, 0, root);
        GEO.box('mg', 1.05, 1.85, .04, M.glass, 0, 1.9, -.06, root);
        break;
      case 'rug': GEO.box('rug', 4.5, .04, 3.2, M.carpet, 0, .02, 0, root); break;
      case 'bench':
        GEO.box('bn', 2.2, .12, .6, M.wood, 0, .5, 0, root); add(2.2, .6, .6);
        for (const dx of [-.9, .9]) GEO.box('bl', .14, .5, .5, M.wood, dx, .25, 0, root);
        break;
      case 'plant':
        GEO.cyl('pot', .5, .5, .38, M.brick, 0, .25, 0, root);
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; const lf = GEO.box('leaf', .1, 1.1, .35, M.fabric, Math.cos(a) * .18, .95, Math.sin(a) * .18, root); lf.rotation.z = Math.cos(a) * .35; lf.rotation.x = Math.sin(a) * .35; }
        break;
      case 'sink':
        GEO.box('sn', .8, .85, .55, M.white, 0, .42, 0, root); add(.8, .9, .55);
        GEO.cyl('tp', .2, .05, .05, M.metal, 0, 1, .1, root);
        break;
      case 'toilet':
        GEO.box('tl', .55, .5, .7, M.white, 0, .25, 0, root);
        GEO.box('tnk', .55, .6, .25, M.white, 0, .7, -.3, root); add(.55, .6, .7);
        break;
      case 'radio':
        GEO.box('rd', .6, .4, .3, M.wood, 0, .9, 0, root);
        GEO.box('sp', .3, .25, .04, M.dark, -.1, .9, -.16, root);
        p.parts.radio = 1; break;
      case 'gramophone':
        GEO.box('gr', .5, .25, .5, M.wood, 0, .95, 0, root);
        GEO.cyl('horn', .6, .55, .1, M.gold, 0, 1.4, .1, root, 12);
        p.parts.gram = 1; break;
      case 'easel':
        GEO.box('ea', 1.4, 1.8, .08, M.wood, 0, 1.4, 0, root);
        for (const dx of [-.5, .5]) { const l = GEO.box('el', .08, 1.9, .08, M.wood, dx, .95, .2, root); l.rotation.x = .18; }
        break;
      default: GEO.box('x', .8, .8, .8, M.wood, 0, .4, 0, root);
    }
    r.props.push(p); WORLD.props.push(p);
    return p;
  },
  inspect(p) {
    if (!p.container) return;
    if (p.opened) { HUD.toast('Пусто'); HAPT.tap(); return; }
    p.opened = true; p.animT = 0; p.anim = 1;
    AU.play(p.wobble ? pick(['break_1', 'fall']) : pick(['fall', 'crash']), { pos: { x: p.x, y: p.y + .8, z: p.z }, vol: .55, range: 16 });
    VOLAND.hear(p.x, p.z, 9); HAPT.action();
    const l = p.loot || { kind: 'none' };
    RT.later(() => {
      if (l.kind === 'key') { WORLD.spawnPickup('key', 1, p.x, p.y + p.base + 1.0, p.z); AU.play('key_appear', { pos: { x: p.x, y: p.y + 1, z: p.z }, vol: .85 }); }
      else if (l.kind === 'coin') WORLD.spawnPickup('coin', Math.min(14, Math.ceil(l.n / 8)), p.x, p.y + 1.1, p.z, l.n);
      else if (l.kind === 'heart') { WORLD.spawnPickup('heart', l.n, p.x, p.y + 1.2, p.z); AU.play('heart_appear', { pos: { x: p.x, y: p.y + 1, z: p.z }, vol: .85 }); }
      else HUD.toast('Пусто');
      SAVE.write();
    }, 420);
    SAVE.write();
  },
  update(dt) {
    for (const p of WORLD.props) {
      if (p.anim > 0) {
        p.animT += dt;
        const k = clamp(p.animT / .6, 0, 1), e = 1 - Math.pow(1 - k, 3);
        if (p.parts.door) p.parts.door.rotation.y = p.openAngle * e;
        if (p.parts.lid) p.parts.lid.rotation.x = p.openAngle * e;
        if (p.parts.drawer) p.parts.drawer.position.z = -.55 * e;
        if (p.wobble && p.parts.vase) {
          p.parts.vase.rotation.z = Math.sin(p.animT * 26) * .22 * (1 - e);
          if (k >= 1) { p.parts.vase.rotation.z = 1.35; p.parts.vase.position.y = p.base + .18; }
        }
        if (k >= 1) p.anim = 0;
      }
      if (p.flicker && p.parts.light) {
        if (p.baseI == null) p.baseI = p.parts.light.intensity;
        const f = .84 + Math.sin(RT.time * 7 + p.x) * .07 + (Math.random() < .012 ? -.4 : 0);
        p.parts.light.intensity = p.baseI * f;
        if (p.parts.flame) { const s = .85 + Math.random() * .3; p.parts.flame.scaling.set(s, s * 1.2, s); }
      }
    }
  }
};

/* ─────────────────────────── 11. МИР: СВЕТ / ПЫЛЬ / ПРЕДМЕТЫ ─────────────────────────── */
const WORLD = {
  props: [], windows: [], pickups: [], projectiles: [], dust: null, flash: null, flashModel: null,
  stairTop: null, bigPainting: null, ambient: null, moon: null, lightningT: 0, shadow: null,
  buildLights() {
    this.ambient = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), RT.scene);
    this.ambient.intensity = .11;
    this.ambient.diffuse = new B.Color3(.35, .38, .5);
    this.ambient.groundColor = new B.Color3(.03, .03, .04);
    this.moon = new B.DirectionalLight('moon', new B.Vector3(-.4, -1, .3), RT.scene);
    this.moon.intensity = .1; this.moon.diffuse = new B.Color3(.45, .55, .85);
    const f = new B.SpotLight('flash', new B.Vector3(.22, -.16, .1), new B.Vector3(0, 0, 1), .62, 12, RT.scene);
    f.diffuse = new B.Color3(1, .95, .86); f.specular = new B.Color3(.5, .48, .42);
    f.intensity = 2.4; f.range = 34; f.parent = RT.cam;
    try { f.innerAngle = .26; } catch (e) {}
    this.flash = f;
    try {
      const cookie = TEX.proc('cookie', 256, (c, s) => {
        c.fillStyle = '#000'; c.fillRect(0, 0, s, s);
        const g = c.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
        g.addColorStop(0, '#ffffff'); g.addColorStop(.35, '#f2f0ea'); g.addColorStop(.62, '#8a8880');
        g.addColorStop(.85, '#26261f'); g.addColorStop(1, '#000000');
        c.fillStyle = g; c.beginPath(); c.arc(s / 2, s / 2, s / 2, 0, TAU); c.fill();
        c.globalAlpha = .16; c.strokeStyle = '#000';
        for (let i = 1; i < 5; i++) { c.lineWidth = 3; c.beginPath(); c.arc(s / 2, s / 2, i * s / 11, 0, TAU); c.stroke(); }
        c.globalAlpha = 1;
      });
      f.projectionTexture = cookie;
    } catch (e) { LOG('flash-cookie', 'проекция пятна недоступна', [], e, 'debug'); }
    if (RT.q.shadow > 0) {
      try {
        const sg = new B.ShadowGenerator(RT.q.shadow, f);
        sg.useBlurExponentialShadowMap = true; sg.blurKernel = 24; sg.darkness = .35;
        let n = 0;
        for (const p of this.props) { const ms = p.root.getChildMeshes(); for (const m of ms) { if (m.getTotalVertices() < 700 && n < 220) { sg.addShadowCaster(m); n++; } } }
        this.shadow = sg;
      } catch (e) { LOG('shadows', 'тени недоступны', [], e, 'warn'); }
    }
    this.buildFlashModel();
  },
  buildFlashModel() {
    const g = new B.TransformNode('flashModel', RT.scene);
    g.parent = RT.cam; g.position.set(.30, -.26, .55);
    const body = GEO.cyl('fb', .30, .055, .062, MAT.m.metal, 0, 0, 0, g, 16); body.rotation.x = Math.PI / 2;
    const head = GEO.cyl('fh', .09, .085, .062, MAT.m.metal, 0, 0, .18, g, 16); head.rotation.x = Math.PI / 2;
    const lens = GEO.cyl('fl', .012, .078, .078, MAT.m.lens, 0, 0, .225, g, 16); lens.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const r = GEO.cyl('ring', .012, .066, .066, MAT.m.dark, 0, 0, -.06 + i * .05, g, 12); r.rotation.x = Math.PI / 2; }
    const ms = g.getChildMeshes();
    for (const m of ms) { m.isPickable = false; m.renderingGroupId = 1; }
    this.flashModel = g;
  },
  buildDust() {
    try {
      const ps = new B.ParticleSystem('dust', RT.isMobile ? 700 : 1800, RT.scene);
      ps.particleTexture = TEX.proc('dustTex', 32, (c, s) => {
        const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        g.addColorStop(0, 'rgba(255,250,235,.9)'); g.addColorStop(1, 'rgba(255,250,235,0)');
        c.fillStyle = g; c.fillRect(0, 0, s, s);
      });
      this.dustPos = new B.Vector3(0, EYE, 0);
      ps.emitter = this.dustPos;
      ps.minEmitBox = new B.Vector3(-7, -1.6, -7); ps.maxEmitBox = new B.Vector3(7, 2.6, 7);
      ps.color1 = new B.Color4(1, .96, .86, .30); ps.color2 = new B.Color4(.8, .82, .9, .16); ps.colorDead = new B.Color4(0, 0, 0, 0);
      ps.minSize = .012; ps.maxSize = .045; ps.minLifeTime = 4; ps.maxLifeTime = 11;
      ps.emitRate = RT.isMobile ? 90 : 220;
      ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
      ps.gravity = new B.Vector3(0, -.012, 0);
      ps.direction1 = new B.Vector3(-.05, .02, -.05); ps.direction2 = new B.Vector3(.05, .06, .05);
      ps.minAngularSpeed = 0; ps.maxAngularSpeed = 1.2;
      ps.start();
      this.dust = ps;
    } catch (e) { LOG('dust', 'частицы недоступны', [], e, 'warn'); }
  },
  spawnPickup(kind, n, x, y, z, total) {
    const cnt = kind === 'coin' ? n : 1;
    const per = kind === 'coin' ? Math.max(1, Math.round((total || n) / cnt)) : n;
    for (let i = 0; i < cnt; i++) {
      let m;
      if (kind === 'coin') { m = GEO.cyl('coin', .035, .17, .17, MAT.m.coin, x, y, z, GEO.root, 12); m.rotation.x = Math.PI / 2; }
      else if (kind === 'heart') { m = GEO.sph('heart', .3, MAT.m.heart, x, y, z, GEO.root); GEO.sph('h2', .22, MAT.m.heart, .12, .06, 0, m); }
      else { m = GEO.box('key', .34, .07, .1, MAT.m.key, x, y, z, GEO.root); const kr = GEO.cyl('kr', .05, .16, .16, MAT.m.key, -.2, 0, 0, m, 10); kr.rotation.z = Math.PI / 2; }
      m.isPickable = false;
      this.pickups.push({ kind, n: per, mesh: m, x, y, z, vx: rnd(-1.4, 1.4), vy: rnd(1.6, 3.2), vz: rnd(-1.4, 1.4), spin: rnd(1, 4), rest: false, t: 0, dead: false });
    }
  },
  updatePickups(dt) {
    const c = RT.cam.position;
    for (const p of this.pickups) {
      if (p.dead) continue;
      p.t += dt;
      if (!p.rest) {
        p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const g = NAV.groundAt(p.x, p.z, p.y + .4) + (p.kind === 'coin' ? .03 : .18);
        if (p.y <= g) {
          p.y = g; p.vy = -p.vy * .34; p.vx *= .6; p.vz *= .6;
          if (Math.abs(p.vy) < .5) { p.rest = true; p.vy = 0; if (p.kind === 'coin') AU.play('coin', { pos: p, vol: .3, range: 10 }); }
        }
        p.mesh.rotation.y += p.spin * dt; p.mesh.rotation.z += p.spin * .5 * dt;
      } else if (p.kind !== 'coin') {
        p.mesh.rotation.y += dt * 1.6;
        p.y = NAV.groundAt(p.x, p.z, p.y + .4) + .32 + Math.sin(p.t * 2) * .06;
      }
      p.mesh.position.set(p.x, p.y, p.z);
      if (Math.hypot(p.x - c.x, p.z - c.z) < 1.5 && Math.abs(p.y - (c.y - EYE)) < 2.6) this.take(p);
    }
    if (this.pickups.length > 260) this.pickups = this.pickups.filter(p => !p.dead);
  },
  take(p) {
    p.dead = true;
    try { p.mesh.dispose(); } catch (e) {}
    if (p.kind === 'coin') { PLAYER.coins += p.n; AU.play('coin', { vol: .45, space: false }); HUD.pop('+' + p.n); }
    else if (p.kind === 'heart') { PLAYER.hearts.push(p.n); AU.play(pick(['key_take_1', 'key_take_2']), { vol: .6, space: false }); HUD.pop('Сердце +' + p.n); }
    else { PLAYER.keys++; AU.play(pick(['key_take_1', 'key_take_2']), { vol: .85, space: false }); HUD.pop('Ключ'); HAPT.action(); }
    SAVE.write();
  },
  cull() {
    const c = RT.cam.position, R = RT.q.cull;
    for (const p of this.props) {
      const vis = Math.hypot(p.x - c.x, p.z - c.z) < R && Math.abs(p.y - (c.y - EYE)) < 9;
      if (p.root.isEnabled() !== vis) p.root.setEnabled(vis);
    }
    for (const r of MAP.rooms) for (const l of r.lights) {
      const d = Math.hypot(l.position.x - c.x, l.position.z - c.z);
      const on = d < R * .75 && Math.abs(l.position.y - c.y) < 9;
      if (l.isEnabled() !== on) l.setEnabled(on);
    }
  },
  lightning() { this.lightningT = .42; AU.thunder(); HAPT.thunder(); },
  updateLights(dt) {
    if (this.dustPos && RT.cam) this.dustPos.set(RT.cam.position.x, RT.cam.position.y, RT.cam.position.z);
    if (this.lightningT > 0) {
      this.lightningT -= dt;
      const k = clamp(this.lightningT / .42, 0, 1);
      this.moon.intensity = .1 + (Math.random() < .5 ? 1.6 : .4) * k;
      if (this.lightningT <= 0) this.moon.intensity = .1;
    }
  }
};

/* ─────────────────────────── 12. АКУСТИКА КОМНАТЫ / АТМОСФЕРА ─────────────────────────── */
const ROOM = {
  cur: null, rev: .25, ambTimer: 0, scaryTimer: rnd(8, 15), thunderTimer: rnd(30, 50),
  update(dt) {
    const r = NAV.roomOf(RT.cam.position);
    if (r !== this.cur) {
      this.cur = r;
      this.applyAmbience(true);
      AU.setRoom(r ? r.w * r.d : 120);
      LOG('room', 'комната: ' + (r ? r.name : '—'), [], null, 'debug');
    }
    const area = r ? r.w * r.d : 120;
    this.rev = clamp(.12 + area / 900 + (r && r.type === 'corridor' ? .18 : 0), .1, .85);
    this.thunderTimer -= dt;
    if (this.thunderTimer <= 0) { this.thunderTimer = rnd(30, 50); WORLD.lightning(); }
    this.scaryTimer -= dt;
    if (this.scaryTimer <= 0) {
      this.scaryTimer = rnd(8, 15) / RT.D.scare;
      const p = RT.cam.position;
      AU.scary({ x: p.x + rnd(-14, 14), y: p.y, z: p.z + rnd(-14, 14) });
      if (Math.random() < .35) VOLAND.scare();
    }
    this.ambTimer -= dt;
    if (this.ambTimer <= 0) { this.ambTimer = 6; this.applyAmbience(false); }
  },
  applyAmbience() {
    const r = this.cur; if (!r || AU.paused) return;
    if (r.outdoor) { AU.loop('wind_' + rndI(1, 4), 'wind', { vol: .26, space: false, reverb: .2 }); AU.stopLoop('hall', 1.2); }
    else if (r.type === 'hall' || r.type === 'corridor') { AU.loop('wind_hall_' + rndI(1, 4), 'hall', { vol: .2, space: false, reverb: .6 }); AU.stopLoop('wind', 1.2); }
    else { AU.stopLoop('wind', 1.5); AU.stopLoop('hall', 1.5); }
  }
};

/* ─────────────────────────── 13. ИГРОК ─────────────────────────── */
const PLAYER = {
  x: 0, y: 0, z: 36, vy: 0, yaw: Math.PI, pitch: 0, eye: EYE,
  keys: 0, coins: 0, hearts: [], hp: 100, maxHp: 100, fear: 0,
  crouch: false, run: false, stamina: 1, bob: 0, step: 0, speed: 0,
  hurtT: 0, dead: false, deathT: 0, flashOn: true, flashCharge: 0, flashCd: 0,
  swayX: 0, swayY: 0, beatT: 0, regenT: 0,
  init() {
    const f = MAP.room('foyer');
    this.x = f.x + f.w / 2; this.z = f.z + f.d - 3.5; this.y = 0; this.yaw = Math.PI; this.pitch = 0;
    this.maxHp = RT.D.hp; this.hp = this.maxHp;
    this.keys = 0; this.coins = 0; this.hearts = []; this.dead = false; this.deathT = 0;
    this.eye = EYE; this.fear = 0; this.stamina = 1;
    RT.cam.position.set(this.x, this.y + EYE, this.z);
    RT.cam.rotation.set(0, this.yaw, 0);
  },
  update(dt) {
    if (this.dead) { this.deathAnim(dt); return; }
    const I = INPUT;
    this.yaw += I.lookX * 2.4; this.pitch = clamp(this.pitch + I.lookY * 2.0, -1.25, 1.25);
    I.lookX = 0; I.lookY = 0;
    let mx = I.mx, mz = I.mz;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }
    this.run = I.run && this.stamina > .05 && !this.crouch && mag > .1;
    const base = this.crouch ? 1.5 : this.run ? 5.4 : 2.9;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const dx = (fx * mz + rx * mx) * base * dt, dz = (fz * mz + rz * mx) * base * dt;
    const res = NAV.move(this.x, this.z, this.y, dx, dz, P_RAD);
    const moved = Math.hypot(res.x - this.x, res.z - this.z);
    this.x = res.x; this.z = res.z; this.speed = moved / dt;
    const g = NAV.groundAt(this.x, this.z, this.y);
    if (this.y > g + .02) { this.vy -= 18 * dt; this.y += this.vy * dt; if (this.y <= g) { this.y = g; this.vy = 0; } }
    else { this.y = lerp(this.y, g, clamp(dt * 14, 0, 1)); this.vy = 0; }
    this.stamina = clamp(this.stamina + (this.run ? -.22 : .16) * dt, 0, 1);
    if (moved > 1e-4) {
      this.bob += moved * (this.run ? 3.4 : 2.5);
      this.step += moved;
      const stride = this.crouch ? 1.1 : this.run ? 1.5 : 1.25;
      if (this.step >= stride) {
        this.step = 0;
        const r = NAV.roomOf(RT.cam.position);
        const kind = r ? (r.floor === 'carpet' ? 'carpet' : r.floor === 'wood' ? 'wood' : 'floor') : 'floor';
        AU.step(kind, { x: this.x, y: this.y, z: this.z }, this.run);
        VOLAND.hear(this.x, this.z, this.crouch ? 0 : this.run ? 22 : 12);
      }
    } else this.bob = lerp(this.bob, Math.round(this.bob / Math.PI) * Math.PI, clamp(dt * 6, 0, 1));
    this.eye = lerp(this.eye, this.crouch ? EYE_CROUCH : EYE, clamp(dt * 7, 0, 1));
    const spd = clamp(this.speed / 3, 0, 1);
    const sway = Math.sin(this.bob) * (this.run ? .075 : .038) * spd;
    const roll = Math.sin(this.bob * .5) * (this.run ? .022 : .012) * spd;
    let hurt = 0;
    if (this.hurtT > 0) { this.hurtT -= dt; hurt = Math.sin(this.hurtT * 40) * this.hurtT * .12; }
    RT.cam.position.set(this.x + hurt, this.y + this.eye + sway, this.z);
    RT.cam.rotation.set(this.pitch + sway * .35 + hurt * .5, this.yaw, roll + mx * -.02);
    this.flashUpdate(dt);
    this.fearUpdate(dt);
    if (this.flashCd > 0) this.flashCd -= dt;
    if (this.flashCharge > 0) { this.flashCharge -= dt; if (this.flashCharge <= 0) { this.flashCd = 20; } }
  },
  flashUpdate(dt) {
    const f = WORLD.flash, g = WORLD.flashModel;
    if (!f) return;
    const tx = clamp(-INPUT.lookXsm * .06, -.12, .12) + Math.sin(this.bob) * (this.run ? .035 : .016);
    const ty = clamp(-INPUT.lookYsm * .05, -.1, .1) + Math.cos(this.bob * 2) * (this.run ? .03 : .012);
    this.swayX = lerp(this.swayX, tx, clamp(dt * 6, 0, 1));
    this.swayY = lerp(this.swayY, ty, clamp(dt * 6, 0, 1));
    if (g) {
      g.position.set(.30 + this.swayX * .8, -.26 + this.swayY * .8 - (this.crouch ? .04 : 0), .55);
      g.rotation.set(this.swayY * 1.2, this.swayX * 1.4, Math.sin(this.bob) * .04);
    }
    f.position.set(.22 + this.swayX, -.16 + this.swayY, .1);
    f.direction.set(this.swayX * .5, this.swayY * .5 - .02, 1);
    if (!this.flashOn) { f.intensity = lerp(f.intensity, 0, clamp(dt * 14, 0, 1)); return; }
    const base = this.flashCharge > 0 ? 8.5 : 2.4;
    const micro = Math.random() < .010 ? rnd(.35, .7) : 1;
    const hum = .97 + Math.sin(RT.time * 21) * .015 + Math.sin(RT.time * 7.3) * .015;
    f.intensity = lerp(f.intensity, base * micro * hum, clamp(dt * 18, 0, 1));
  },
  toggleFlash() {
    this.flashOn = !this.flashOn;
    AU.play(this.flashOn ? 'flashlight_on' : 'flashlight_off', { vol: .5, space: false });
    HAPT.tap(); VOLAND.hear(this.x, this.z, 6);
    HUD.flashState(this.flashOn);
  },
  burst() {
    if (!this.flashOn) { HUD.toast('Включи фонарик'); return; }
    if (this.flashCd > 0 || this.flashCharge > 0) { HUD.toast('Вспышка перезаряжается: ' + Math.ceil(Math.max(this.flashCd, 0)) + ' с'); return; }
    this.flashCharge = 2.5;
    AU.play('flashlight_on', { vol: .7, space: false });
    HAPT.action(); VOLAND.blindCheck(true);
  },
  fearUpdate(dt) {
    const v = VOLAND;
    const d = v.active ? Math.hypot(v.x - this.x, v.z - this.z) : 999;
    const seen = v.active && d < 22 && NAV.los({ x: this.x, y: this.y + EYE, z: this.z }, { x: v.x, y: v.y + 1.6, z: v.z });
    const target = clamp((seen ? .55 : 0) + clamp(1 - d / 26, 0, 1) * .5 + (this.hp < 35 ? .3 : 0), 0, 1);
    this.fear = lerp(this.fear, target, clamp(dt * (target > this.fear ? 1.6 : .35), 0, 1));
    this.beatT -= dt;
    if (this.fear > .18 && this.beatT <= 0) { this.beatT = lerp(1.15, .42, this.fear); AU.heart(this.fear > .6); HAPT.heartbeat(this.fear); }
    if (this.fear > .75) { this.maxHp = Math.max(50, this.maxHp - dt * 1.2); this.hp = Math.min(this.hp, this.maxHp); }
    this.regenT += dt;
    if (this.regenT > 20 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt);
    HUD.fear(this.fear);
  },
  damage(n) {
    if (this.dead) return;
    this.hp -= n * RT.D.dmg; this.hurtT = .5; this.regenT = 0;
    AU.play('damage', { vol: .8, space: false }); HAPT.damage(); HUD.hurt();
    if (this.hp <= 0) this.die();
    SAVE.write();
  },
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); AU.play('heal', { vol: .7, space: false }); HUD.pop('+' + n + ' HP'); },
  useHeart() {
    if (!this.hearts.length) { HUD.toast('Нет сердец'); HAPT.tap(); return; }
    this.heal(this.hearts.shift()); SAVE.write();
  },
  die() { if (this.dead) return; this.dead = true; GAME.die(); },
  deathAnim(dt) {
    this.deathT += dt;
    const k = clamp(this.deathT / 2.2, 0, 1);
    RT.cam.position.y = lerp(this.y + EYE, this.y + .28, k * k);
    RT.cam.rotation.z = lerp(RT.cam.rotation.z, .9, clamp(dt * 2, 0, 1));
    RT.cam.rotation.x = lerp(RT.cam.rotation.x, -.35, clamp(dt * 2, 0, 1));
  }
};

/* ─────────────────────────── 14. ВОЛАНД · ИИ ─────────────────────────── */
const VOLAND = {
  active: false, x: 0, y: 0, z: 0, yaw: 0, state: 'patrol', target: null, speed: 2.6,
  hp: 300, maxHp: 300, blind: 0, lastSeen: null, memT: 0, atkCd: 0, fireCd: 0,
  root: null, parts: null, boss: false, phase: 1,
  spawn(boss) {
    if (this.active && !boss) return;
    const pool = MAP.rooms.filter(q => q.always && q.type !== 'toilet' && !q.outdoor);
    const r = boss ? MAP.room('studio') : (pool.length ? pick(pool) : MAP.room('hall'));
    this.x = r.x + r.w / 2; this.z = r.z + r.d / 2; this.y = r.y;
    this.active = true; this.boss = !!boss; this.phase = 1;
    this.hp = this.maxHp = boss ? 300 : 160;
    this.state = boss ? 'chase' : 'patrol';
    this.build();
    this.root.setEnabled(true);
    this.root.position.set(this.x, this.y, this.z);
    AU.setMusic(boss ? 'boss_phase_1' : 'chase');
    AU.play('boss_portal', { pos: { x: this.x, y: this.y + 1.5, z: this.z }, vol: .9 });
    LOG('voland', 'Воланд появился ' + (boss ? '(босс)' : ''), [r.id]);
  },
  build() {
    if (this.root) return;
    const g = new B.TransformNode('voland', RT.scene);
    g.parent = GEO.root;
    GEO.cyl('vb', 2.1, .55, .95, MAT.m.voland, 0, 1.05, 0, g, 14);
    const cloak = GEO.cyl('vc', 1.9, 1.25, .35, MAT.m.voland, 0, 1.0, -.1, g, 14);
    GEO.sph('vh', .46, MAT.m.voland, 0, 2.32, 0, g);
    const eL = GEO.sph('eL', .1, MAT.m.eye, -.12, 2.36, .21, g);
    const eR = GEO.sph('eR', .1, MAT.m.eye, .12, 2.36, .21, g);
    GEO.cyl('hat', .5, .42, .46, MAT.m.voland, 0, 2.66, 0, g, 14);
    GEO.cyl('brim', .05, .8, .8, MAT.m.voland, 0, 2.44, 0, g, 16);
    const l = new B.PointLight('vgl', new B.Vector3(0, 2.3, .3), RT.scene);
    l.parent = g; l.diffuse = new B.Color3(1, .2, .1); l.intensity = .35; l.range = 6;
    const ms = g.getChildMeshes();
    for (const m of ms) m.isPickable = false;
    this.root = g; this.parts = { cloak, eL, eR, light: l };
  },
  hear(x, z, radius) {
    if (!this.active || radius <= 0 || this.boss) return;
    if (Math.hypot(x - this.x, z - this.z) < radius * RT.D.hear) {
      this.lastSeen = { x, z }; this.memT = 9;
      if (this.state !== 'chase') { this.state = 'investigate'; this.target = { x, z }; }
    }
  },
  blindCheck(burst) {
    if (!this.active || !PLAYER.flashOn) return;
    const d = Math.hypot(this.x - PLAYER.x, this.z - PLAYER.z);
    if (d > (burst ? 16 : 11)) return;
    const ang = Math.atan2(this.x - PLAYER.x, this.z - PLAYER.z);
    const diff = Math.abs(((ang - PLAYER.yaw + Math.PI * 3) % TAU) - Math.PI);
    if (diff < (burst ? .55 : .3)) {
      this.blind = burst ? rnd(3.5, 5) : rnd(2, 3.2);
      this.state = 'blind';
      AU.play('voland_hit_' + rndI(1, 2), { pos: { x: this.x, y: this.y + 1.6, z: this.z }, vol: .9 });
      HAPT.bossHit();
      if (this.boss) { this.hp -= burst ? 26 : 9; this.phaseCheck(); }
      HUD.pop('Ослеплён!');
    }
  },
  phaseCheck() {
    const p = this.hp / this.maxHp;
    const ph = p > .7 ? 1 : p > .4 ? 2 : 3;
    if (ph !== this.phase) { this.phase = ph; AU.setMusic('boss_phase_' + ph); AU.play('boss_talk', { vol: .8, space: false }); }
    if (this.hp <= 0) this.defeat();
  },
  defeat() {
    this.active = false;
    if (this.root) this.root.setEnabled(false);
    AU.play('boss_defeated', { vol: 1, space: false });
    AU.setMusic('win_theme');
    QUEST.onBossDefeated(); HAPT.win();
  },
  scare() {
    if (!this.active || this.boss || PLAYER.dead) return;
    if (Math.random() < .35) {
      const a = PLAYER.yaw + Math.PI;
      const nx = PLAYER.x + Math.sin(a) * 4.5, nz = PLAYER.z + Math.cos(a) * 4.5;
      if (!NAV.blocked(nx, nz, PLAYER.y, .5)) { this.x = nx; this.z = nz; this.y = PLAYER.y; }
    }
    AU.scary({ x: this.x, y: this.y + 1.8, z: this.z });
    HAPT.scare();
  },
  update(dt) {
    if (!this.active || !this.root) return;
    const P = PLAYER, d = Math.hypot(this.x - P.x, this.z - P.z);
    if (this.blind > 0) { this.blind -= dt; if (this.blind <= 0) this.state = this.boss ? 'chase' : 'search'; }
    const canSee = d < 30 && !P.dead && NAV.los({ x: this.x, y: this.y + 1.9, z: this.z }, { x: P.x, y: P.y + P.eye, z: P.z });
    if (!this.boss) {
      if (canSee && this.blind <= 0) { this.state = 'chase'; this.lastSeen = { x: P.x, z: P.z }; this.memT = 7; }
      else if (this.state === 'chase') { this.memT -= dt; if (this.memT <= 0) this.state = 'search'; }
    }
    let tx = this.x, tz = this.z, sp = this.speed * RT.D.spd;
    if (this.boss || this.state === 'chase') {
      tx = canSee ? P.x : (this.lastSeen ? this.lastSeen.x : P.x);
      tz = canSee ? P.z : (this.lastSeen ? this.lastSeen.z : P.z);
      sp *= this.boss ? 1.15 : 1.35;
    } else if (this.state === 'investigate' && this.target) {
      tx = this.target.x; tz = this.target.z; sp *= .9;
      if (Math.hypot(tx - this.x, tz - this.z) < 1.2) { this.state = 'search'; this.memT = 6; }
    } else if (this.state === 'search') {
      this.memT -= dt;
      tx = this.x + Math.sin(RT.time * .7) * 6; tz = this.z + Math.cos(RT.time * .5) * 6; sp *= .7;
      if (this.memT <= 0) this.state = 'patrol';
    } else {
      if (!this.target || Math.hypot(this.target.x - this.x, this.target.z - this.z) < 2) {
        const pool = MAP.rooms.filter(q => q.always && !q.outdoor);
        const r = pool.length ? pick(pool) : MAP.room('hall');
        this.target = { x: r.x + r.w / 2, z: r.z + r.d / 2 };
      }
      tx = this.target.x; tz = this.target.z; sp *= .55;
    }
    if (this.blind <= 0) {
      const ang = Math.atan2(tx - this.x, tz - this.z), step = sp * dt;
      const res = NAV.move(this.x, this.z, this.y, Math.sin(ang) * step, Math.cos(ang) * step, .5);
      if (res.hit) {
        let near = null;
        for (const dd of DOORS.list) if (!dd.open && dd.role !== 'sealed' && dd.kind !== 'exit' && Math.hypot(dd.x - this.x, dd.z - this.z) < 2.6) { near = dd; break; }
        if (near) DOORS.swing(near, true);
        else { const r2 = NAV.move(this.x, this.z, this.y, Math.cos(ang) * step, -Math.sin(ang) * step, .5); this.x = r2.x; this.z = r2.z; }
      } else { this.x = res.x; this.z = res.z; }
      this.yaw = lerp(this.yaw, ang, clamp(dt * 5, 0, 1));
      const g = NAV.groundAt(this.x, this.z, this.y + .5);
      this.y = lerp(this.y, g, clamp(dt * 8, 0, 1));
    }
    this.root.position.set(this.x, this.y + Math.sin(RT.time * 2) * .04, this.z);
    this.root.rotation.y = this.yaw;
    this.parts.light.intensity = this.blind > 0 ? .05 : .35 + Math.sin(RT.time * 6) * .1;
    const es = this.blind > 0 ? .3 : 1;
    this.parts.eL.scaling.set(es, es, es); this.parts.eR.scaling.set(es, es, es);
    this.parts.cloak.rotation.z = Math.sin(RT.time * 3) * .05;
    this.atkCd -= dt;
    if (d < 2.1 && this.atkCd <= 0 && this.blind <= 0 && !P.dead) {
      this.atkCd = 1.6; P.damage(this.boss ? 22 : 16);
      AU.play('voland_hit_' + rndI(1, 2), { pos: { x: this.x, y: this.y + 1.6, z: this.z }, vol: .9 });
    }
    if (this.boss) {
      this.fireCd -= dt;
      if (this.fireCd <= 0 && d > 4 && this.blind <= 0 && !P.dead) { this.fireCd = this.phase === 3 ? 1.6 : this.phase === 2 ? 2.4 : 3.4; this.fire(); }
    } else this.blindCheck(false);
    if (!this.boss) {
      if (this.state === 'chase' && AU.musicId !== 'chase') AU.setMusic('chase');
      else if (this.state !== 'chase' && AU.musicId === 'chase') AU.setMusic('danger');
    }
  },
  fire() {
    const P = PLAYER, dx = P.x - this.x, dz = P.z - this.z, L = Math.hypot(dx, dz) || 1;
    const m = GEO.sph('fb', .38, MAT.m.flame, this.x, this.y + 1.7, this.z, GEO.root);
    const l = new B.PointLight('fbl', new B.Vector3(0, 0, 0), RT.scene);
    l.parent = m; l.diffuse = new B.Color3(1, .5, .15); l.intensity = 1.2; l.range = 9;
    WORLD.projectiles.push({ mesh: m, light: l, x: this.x, y: this.y + 1.7, z: this.z, vx: dx / L * 11, vz: dz / L * 11, t: 0, dead: false });
    AU.play('projectile_fly_' + rndI(1, 3), { pos: { x: this.x, y: this.y + 1.7, z: this.z }, vol: .7 });
  }
};

/* ─────────────────────────── 15. СЮЖЕТ ─────────────────────────── */
const QUEST = {
  doorsOpened: 0, has4f: false, bossDone: false, exitStage: 0, exitKey: false, exitBusy: false, introDone: false,
  onDoorOpened() {
    this.doorsOpened++;
    HUD.toast('Дверей открыто: ' + this.doorsOpened + ' / 15');
    AU.play('puzzle_solved', { vol: .5, space: false });
    if (this.doorsOpened >= 15 && !this.has4f) {
      this.has4f = true; PLAYER.keys++;
      AU.play('key_show', { vol: 1, space: false });
      HUD.dialogue('Ключ от мастерской твой. Лестница в Большом зале ведёт наверх.');
      LOG('quest', '15 дверей → ключ 4 этажа', ['QUEST.onDoorOpened']);
    }
    SAVE.write();
  },
  onBossDefeated() {
    this.bossDone = true; this.exitKey = true;
    WORLD.spawnPickup('key', 1, VOLAND.x, VOLAND.y + 1.2, VOLAND.z);
    AU.play('key_appear', { vol: 1, space: false });
    HUD.dialogue('Ключ от выхода выпал. Возвращайся в фойе.');
    LOG('quest', 'босс побеждён → ключ от выхода', []);
    SAVE.write();
  },
  interactExit(d) {
    if (this.exitBusy) { HUD.toast('Замок ещё поддаётся...'); return; }
    if (!this.exitKey) { AU.play('door_locked_2', { vol: .9, space: false }); HUD.toast('Выход заперт. Победи Воланда.'); return; }
    if (this.exitStage >= 3) { GAME.win(); return; }
    this.exitStage++;
    const id = ['door_unlock_1', 'door_unlock_2', 'door_unlock_3'][this.exitStage - 1];
    AU.play(id, { vol: 1, space: false });
    AU.play('lock_open', { vol: .6, space: false });
    const ch = d['chain' + (this.exitStage - 1)];
    if (ch) { try { ch.dispose(); } catch (e) {} }
    const buf = AU.buf(id);
    const dur = buf ? buf.duration : 2;
    HUD.toast('Замок ' + this.exitStage + ' / 3');
    this.exitBusy = true;
    RT.later(() => {
      this.exitBusy = false;
      if (this.exitStage >= 3) { DOORS.swing(d, true); d.locked = false; HUD.dialogue('Цепи сброшены. Выйди наружу.'); }
      SAVE.write();
    }, dur * 1000);
  },
  update(dt) {
    if (RT.intro) return;
    if (!this.introDone && RT.time > 60) {
      this.introDone = true;
      AU.setMusic('danger');
      VOLAND.spawn(false);
      HUD.dialogue('Он проснулся. Не беги без нужды — он слышит.');
    }
    if (this.has4f && !VOLAND.boss && !this.bossDone) {
      const r = NAV.roomOf(RT.cam.position);
      if (r && r.id === 'studio') { VOLAND.spawn(true); HUD.dialogue('ВОЛАНД: «Ты пришёл за ключом. Возьми — если сможешь.»'); AU.play('boss_talk', { vol: .9, space: false }); }
    }
    if (this.exitStage >= 3) {
      const p = RT.cam.position;
      if (p.z > 42.4 && Math.abs(p.x) < 13.5) GAME.win();
    }
  }
};

/* ─────────────────────────── 16. ВИБРАЦИЯ / HUD / GBH / ВВОД ─────────────────────────── */
const HAPT = {
  on: true,
  buzz(p) { if (!this.on) return; try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} },
  tap() { this.buzz(8); }, action() { this.buzz([10, 26, 12]); }, door() { this.buzz([14, 40, 18]); },
  damage() { this.buzz([30, 40, 60]); }, scare() { this.buzz([50, 40, 110]); },
  heartbeat(i) { this.buzz([10, 50, 14]); }, thunder() { this.buzz([20, 60, 30]); },
  bossHit() { this.buzz([16, 30, 24]); }, win() { this.buzz([20, 60, 20, 60, 60]); }
};

const UI_CSS = `
#wm-root{position:absolute;inset:0;background:#000;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:system-ui,'Segoe UI',Roboto,sans-serif}
#wm-stage{position:absolute;inset:0;transition:filter .55s ease}
#wm-canvas{display:block;width:100%;height:100%;outline:none;touch-action:none}
#wm-dim{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .55s ease;pointer-events:none;z-index:4}
#wm-ui{position:absolute;inset:0;pointer-events:none;z-index:6;color:#e9e3d7}
#wm-ui>*{pointer-events:auto}
#wm-hp{position:absolute;left:14px;top:12px;width:190px;height:16px;border:1px solid rgba(255,255,255,.25);border-radius:9px;background:rgba(0,0,0,.55);overflow:hidden}
#wm-hp i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#7d1414,#c62828);transition:width .25s}
#wm-stats{position:absolute;left:14px;top:34px;font-size:12px;letter-spacing:.4px;text-shadow:0 2px 5px #000;pointer-events:none}
#wm-cross{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2px solid rgba(255,255,255,.35);transition:border-color .2s,transform .2s;pointer-events:none}
#wm-cross.hot{border-color:#e33;transform:scale(1.25)}
#wm-toast{position:absolute;left:50%;bottom:104px;transform:translateX(-50%);background:rgba(0,0,0,.68);padding:8px 16px;border-radius:10px;font-size:13px;opacity:0;transition:opacity .3s;max-width:72vw;text-align:center;pointer-events:none}
#wm-toast.on{opacity:1}
#wm-dlg{position:absolute;left:50%;bottom:140px;transform:translateX(-50%);max-width:76vw;background:rgba(8,6,6,.82);border-left:3px solid #a33;padding:10px 14px;font-size:13.5px;line-height:1.5;opacity:0;transition:opacity .4s;pointer-events:none}
#wm-dlg.on{opacity:1}
#wm-pop{position:absolute;left:50%;top:44%;transform:translateX(-50%);font-size:15px;color:#ffd98a;opacity:0;transition:opacity .3s,top .5s;pointer-events:none}
#wm-pop.on{opacity:1;top:40%}
#wm-btns{position:absolute;right:12px;top:10px;display:flex;gap:8px}
.wm-ib{width:46px;height:46px;border-radius:12px;background:rgba(20,18,18,.62);border:1px solid rgba(255,255,255,.22);color:#eee;font-size:15px;display:flex;align-items:center;justify-content:center;cursor:pointer}
.wm-ib:active{transform:scale(.93)}
.wm-ib.off{opacity:.45}
#wm-stick{position:absolute;left:22px;bottom:22px;width:128px;height:128px;border-radius:50%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14);touch-action:none}
#wm-stick i{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(255,255,255,.18)}
#wm-act{position:absolute;right:18px;bottom:24px;display:grid;grid-template-columns:repeat(2,66px);gap:10px}
.wm-ab{height:62px;border-radius:16px;background:rgba(24,20,20,.64);border:1px solid rgba(255,255,255,.18);color:#f0e8dc;font-size:11px;display:flex;align-items:center;justify-content:center;text-align:center;cursor:pointer;touch-action:none}
.wm-ab:active{transform:scale(.94);background:rgba(60,40,40,.72)}
#wm-gbh-side{position:absolute;right:0;bottom:-40%;height:86vh;transform:translateX(52%);transition:transform .35s cubic-bezier(.4,0,.2,1);z-index:7;cursor:pointer;filter:drop-shadow(0 8px 24px rgba(0,0,0,.8))}
#wm-gbh-side img{height:100%;width:auto;display:block}
#wm-gbh-side.hide{transform:translateX(118%)}
#wm-gbh-full{position:absolute;left:50%;bottom:0;height:96vh;transform:translate(-50%,112%);transition:transform .55s cubic-bezier(.22,.9,.25,1);z-index:9}
#wm-gbh-full.on{transform:translate(-50%,2%)}
#wm-gbh-full.out{transition:transform .75s cubic-bezier(.4,0,.6,1);transform:translate(-50%,118%)}
#wm-gbh-full img{height:100%;width:auto;display:block}
#wm-gbh-scr{position:absolute;left:20.5%;top:8.5%;width:59%;height:36%;background:#8bac0f;image-rendering:pixelated}
#wm-gbh-keys{position:absolute;inset:0}
.gk{position:absolute;border-radius:50%;background:rgba(255,255,255,.001);cursor:pointer}
#wm-hurt{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px rgba(150,0,0,0);transition:box-shadow .3s;z-index:5}
#wm-hurt.on{box-shadow:inset 0 0 160px rgba(160,0,0,.75)}
#wm-veil{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .8s ease;z-index:12}
#wm-end{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(0,0,0,.9);z-index:14;text-align:center;padding:20px}
#wm-end.on{display:flex}
#wm-end h1{font-size:26px;letter-spacing:6px;margin:0;color:#c9b79a}
#wm-end p{margin:2px;font-size:14px;color:#cfc7bb}
.wm-btn{min-width:220px;padding:12px 22px;font-size:15px;color:#efe7db;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.2);border-radius:14px;cursor:pointer}
.wm-btn:active{transform:scale(.96)}
#wm-hint{position:absolute;left:50%;top:14px;transform:translateX(-50%);font-size:11px;color:#b9b1a4;background:rgba(0,0,0,.45);padding:4px 10px;border-radius:8px;pointer-events:none}
@media (max-width:700px){#wm-hp{width:140px}#wm-act{grid-template-columns:repeat(2,58px);gap:8px}.wm-ab{height:54px;font-size:10px}}`;

function assetURL(id, fallback) {
  try { if (window.GameAssets && window.GameAssets[id]) return window.GameAssets[id]; } catch (e) {}
  return fallback;
}

const HUD = {
  build() {
    if (!$('wm-ui-css')) { const st = document.createElement('style'); st.id = 'wm-ui-css'; st.textContent = UI_CSS; document.head.appendChild(st); }
    RT.ui.innerHTML =
      '<div id="wm-hp"><i></i></div><div id="wm-stats"></div><div id="wm-cross"></div>' +
      '<div id="wm-hint">E — действие · F — фонарик · Q — вспышка · C — присед · H — сердце · Tab — GBH · Esc — пауза</div>' +
      '<div id="wm-btns"><div class="wm-ib" id="wm-pause">❚❚</div><div class="wm-ib" id="wm-flash">F</div><div class="wm-ib" id="wm-mute">♪</div></div>' +
      '<div id="wm-toast"></div><div id="wm-dlg"></div><div id="wm-pop"></div>' +
      '<div id="wm-stick"><i></i></div>' +
      '<div id="wm-act"><div class="wm-ab" id="wm-a-run">БЕГ</div><div class="wm-ab" id="wm-a-use">ДЕЙСТВИЕ</div>' +
      '<div class="wm-ab" id="wm-a-crouch">ПРИСЕСТЬ</div><div class="wm-ab" id="wm-a-heart">СЕРДЦЕ</div>' +
      '<div class="wm-ab" id="wm-a-burst">ВСПЫШКА</div><div class="wm-ab" id="wm-a-map">GBH</div></div>' +
      '<div id="wm-hurt"></div>' +
      '<div id="wm-end"><h1 id="wm-end-t"></h1><p id="wm-end-s"></p><button class="wm-btn" id="wm-end-again">Ещё раз</button><button class="wm-btn" id="wm-end-menu">В меню</button></div>';
    const hp = $('wm-hp');
    if (hp) {
      hp.style.backgroundImage = 'url("' + assetURL('health_bg', './Текстуры/Здоровье/Здоровье фон.png') + '")';
      hp.style.backgroundSize = 'cover';
      const fill = hp.firstElementChild;
      fill.style.backgroundImage = 'url("' + assetURL('health', './Текстуры/Здоровье/Здоровье.png') + '")';
      fill.style.backgroundSize = 'cover';
    }
    const gbhSrc = assetURL('gameboy', './Текстуры/gameboy/gameboy.png');
    const side = document.createElement('div');
    side.id = 'wm-gbh-side';
    side.innerHTML = '<img src="' + gbhSrc + '" alt="GBH">';
    RT.root.appendChild(side);
    const full = document.createElement('div');
    full.id = 'wm-gbh-full';
    full.innerHTML = '<img src="' + gbhSrc + '" alt="GBH"><canvas id="wm-gbh-scr" width="160" height="144"></canvas><div id="wm-gbh-keys"></div>';
    RT.root.appendChild(full);
    const veil = document.createElement('div'); veil.id = 'wm-veil'; RT.root.appendChild(veil);
    RT.veil = veil;
    const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); }); };
    bind('wm-pause', () => GAME.togglePause());
    bind('wm-flash', () => PLAYER.toggleFlash());
    bind('wm-mute', () => {
      AU.muted = !AU.muted;
      if (AU.master) { try { AU.master.gain.value = AU.muted ? 0 : .9; } catch (e) {} }
      const b = $('wm-mute'); if (b) { b.textContent = AU.muted ? '✕' : '♪'; b.classList.toggle('off', AU.muted); }
    });
    bind('wm-a-use', () => INPUT.doInteract());
    bind('wm-a-heart', () => PLAYER.useHeart());
    bind('wm-a-burst', () => PLAYER.burst());
    bind('wm-a-map', () => GBH.open());
    bind('wm-a-crouch', () => { PLAYER.crouch = !PLAYER.crouch; HAPT.tap(); });
    const runB = $('wm-a-run');
    if (runB) {
      runB.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); INPUT.run = true; });
      runB.addEventListener('pointerup', () => { INPUT.run = false; });
      runB.addEventListener('pointerleave', () => { INPUT.run = false; });
      runB.addEventListener('pointercancel', () => { INPUT.run = false; });
    }
    const again = $('wm-end-again'), menu = $('wm-end-menu');
    if (again) again.addEventListener('click', () => GAME.restart());
    if (menu) menu.addEventListener('click', () => Game1.stop(true));
    if (!RT.isMobile) { const s = $('wm-stick'); if (s) s.style.display = 'none'; }
    else { const h = $('wm-hint'); if (h) h.style.display = 'none'; }
    GBH.init();
  },
  hp() { const el = $('wm-hp'); if (el && el.firstElementChild) el.firstElementChild.style.width = clamp(PLAYER.hp / PLAYER.maxHp * 100, 0, 100) + '%'; },
  stats() {
    const el = $('wm-stats');
    if (el) el.textContent = 'HP ' + Math.ceil(PLAYER.hp) + '/' + Math.ceil(PLAYER.maxHp) + '  ·  ключи ' + PLAYER.keys + '  ·  монеты ' + PLAYER.coins + '  ·  сердца ' + PLAYER.hearts.length + '  ·  ' + fmtTime(RT.time) + '  ·  двери ' + QUEST.doorsOpened + '/15';
  },
  toast(t) { const el = $('wm-toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(this._t); this._t = setTimeout(() => el.classList.remove('on'), 2200); },
  dialogue(t) { const el = $('wm-dlg'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(this._d); this._d = setTimeout(() => el.classList.remove('on'), 6500); },
  pop(t) { const el = $('wm-pop'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(this._p); this._p = setTimeout(() => el.classList.remove('on'), 900); },
  hurt() { const el = $('wm-hurt'); if (!el) return; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 320); },
  fear(f) { const st = $('wm-stage'); if (st && !GAME.paused && !GBH.opened) st.style.filter = 'saturate(' + (1 - f * .35).toFixed(2) + ') contrast(' + (1 + f * .12).toFixed(2) + ')'; },
  cross(hot) { const el = $('wm-cross'); if (el) el.classList.toggle('hot', !!hot); },
  flashState(on) { const b = $('wm-flash'); if (b) b.classList.toggle('off', !on); },
  update() { this.hp(); this.stats(); }
};

const GBH = {
  opened: false, busy: false, mode: 'map', cursor: 0, ctx: null,
  init() {
    const side = $('wm-gbh-side');
    if (side) side.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); this.open(); });
    const keys = $('wm-gbh-keys');
    if (keys) {
      const mk = (l, t, w, h, fn) => {
        const d = document.createElement('div');
        d.className = 'gk';
        d.style.cssText = 'left:' + l + '%;top:' + t + '%;width:' + w + '%;height:' + h + '%';
        d.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); });
        keys.appendChild(d);
      };
      mk(17, 55, 12, 9, () => this.press('up'));
      mk(17, 71, 12, 9, () => this.press('down'));
      mk(8, 63, 12, 9, () => this.press('left'));
      mk(26, 63, 12, 9, () => this.press('right'));
      mk(74, 60, 13, 11, () => this.press('a'));
      mk(58, 65, 13, 11, () => this.press('b'));
      mk(44, 84, 14, 7, () => this.close());
      mk(28, 84, 14, 7, () => this.press('select'));
    }
    const cv = $('wm-gbh-scr');
    this.ctx = cv ? cv.getContext('2d') : null;
    this.draw();
  },
  async open() {
    if (this.opened || this.busy || !RT.running) return;
    this.busy = true;
    const side = $('wm-gbh-side'), full = $('wm-gbh-full'), stage = $('wm-stage'), dim = $('wm-dim');
    if (side) side.classList.add('hide');
    await sleep(350);
    if (full) { full.classList.remove('out'); full.classList.add('on'); }
    if (stage) stage.style.filter = 'grayscale(1) contrast(1.05) brightness(.9)';
    if (dim) dim.style.opacity = '.5';
    RT.targetScale = .75;
    AU.play('gameboy_message', { vol: .6, space: false });
    HAPT.tap();
    this.opened = true; this.busy = false;
    this.draw();
    LOG('gbh', 'открыт: 0.75×, ч/б, затемнение 50%', ['GBH.open()']);
  },
  async close() {
    if (!this.opened || this.busy) return;
    this.busy = true;
    const side = $('wm-gbh-side'), full = $('wm-gbh-full'), stage = $('wm-stage'), dim = $('wm-dim');
    if (full) { full.classList.remove('on'); full.classList.add('out'); }
    if (stage) stage.style.filter = GAME.paused ? 'grayscale(1) brightness(.92)' : '';
    if (dim) dim.style.opacity = GAME.paused ? '.5' : '0';
    RT.targetScale = GAME.paused ? .75 : 1;
    AU.ui('btn_back');
    await sleep(750);
    if (side) side.classList.remove('hide');
    this.opened = false; this.busy = false;
    LOG('gbh', 'закрыт за 0.75 c', ['GBH.close()']);
  },
  press(k) {
    HAPT.tap(); AU.ui('btn_select');
    if (k === 'select') this.mode = this.mode === 'map' ? 'msg' : 'map';
    if (k === 'up') this.cursor = Math.max(0, this.cursor - 1);
    if (k === 'down') this.cursor = Math.min(MAP.rooms.length - 1, this.cursor + 1);
    if (k === 'left') this.cursor = Math.max(0, this.cursor - 1);
    if (k === 'right') this.cursor = Math.min(MAP.rooms.length - 1, this.cursor + 1);
    if (k === 'a') {
      const r = MAP.rooms[this.cursor];
      if (r) HUD.dialogue(r.name + ' — ' + (r.always ? 'открыто' : SCEN.roles[r.id] === 'sealed' ? 'заколочено' : SCEN.roles[r.id] === 'open' ? 'открыто' : 'заперто'));
    }
    if (k === 'b') this.mode = 'map';
    this.draw();
  },
  draw() {
    const c = this.ctx; if (!c) return;
    c.fillStyle = '#8bac0f'; c.fillRect(0, 0, 160, 144);
    c.fillStyle = '#0f380f'; c.font = '8px monospace';
    if (this.mode === 'msg') {
      c.fillText("WOLAND'S MANSION", 8, 14);
      c.fillText('ДВЕРИ: ' + QUEST.doorsOpened + '/15', 8, 34);
      c.fillText('КЛЮЧИ: ' + PLAYER.keys, 8, 48);
      c.fillText('МОНЕТЫ: ' + PLAYER.coins, 8, 62);
      c.fillText('HP: ' + Math.ceil(PLAYER.hp), 8, 76);
      c.fillText(QUEST.has4f ? 'КЛЮЧ 4 ЭТАЖА: ДА' : 'ИЩИ 15 ДВЕРЕЙ', 8, 96);
      c.fillText(QUEST.bossDone ? 'ВОЛАНД ПОВЕРЖЕН' : 'ВОЛАНД ЖДЁТ', 8, 110);
      c.fillText('START — ЗАКРЫТЬ', 8, 132);
      return;
    }
    const sx = 160 / 120, sz = 120 / 100;
    for (const r of MAP.rooms) {
      if (r.y > 0) continue;
      const x = (r.x + 60) * sx, y = (r.z + 48) * sz, w = r.w * sx, h = r.d * sz;
      c.fillStyle = r.always ? '#306230' : SCEN.roles[r.id] === 'sealed' ? '#0f380f' : '#557a2b';
      c.fillRect(x, y, Math.max(1, w - 1), Math.max(1, h - 1));
    }
    c.fillStyle = '#0f380f';
    c.fillRect((PLAYER.x + 60) * sx - 2, (PLAYER.z + 48) * sz - 2, 5, 5);
    if (VOLAND.active) c.fillRect((VOLAND.x + 60) * sx - 1, (VOLAND.z + 48) * sz - 1, 3, 3);
    const sel = MAP.rooms[this.cursor];
    if (sel) { c.strokeStyle = '#0f380f'; c.strokeRect((sel.x + 60) * sx, (sel.z + 48) * sz, sel.w * sx, sel.d * sz); }
    c.fillText(((sel && sel.name) || '').slice(0, 20), 4, 138);
  }
};

const INPUT = {
  mx: 0, mz: 0, run: false, lookX: 0, lookY: 0, lookXsm: 0, lookYsm: 0,
  keys: {}, touchLook: null, stickId: null,
  init() {
    RT.on(window, 'keydown', e => {
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (e.code === 'Escape') { GAME.togglePause(); e.preventDefault(); }
      if (e.code === 'KeyF') PLAYER.toggleFlash();
      if (e.code === 'KeyE' || e.code === 'Space') { this.doInteract(); e.preventDefault(); }
      if (e.code === 'KeyC' || e.code === 'ControlLeft') { PLAYER.crouch = !PLAYER.crouch; HAPT.tap(); }
      if (e.code === 'KeyQ') PLAYER.burst();
      if (e.code === 'KeyH') PLAYER.useHeart();
      if (e.code === 'Tab') { if (GBH.opened) GBH.close(); else GBH.open(); e.preventDefault(); }
      this.axis();
    });
    RT.on(window, 'keyup', e => { this.keys[e.code] = false; this.axis(); });
    RT.on(RT.canvas, 'pointerdown', e => {
      if (e.pointerType === 'mouse') { if (!document.pointerLockElement && RT.canvas.requestPointerLock) { try { RT.canvas.requestPointerLock(); } catch (x) {} } }
      else if (e.clientX > innerWidth * .35) this.touchLook = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    RT.on(window, 'pointermove', e => {
      if (document.pointerLockElement === RT.canvas) {
        this.lookX += e.movementX * .0022; this.lookY += e.movementY * .0022;
        this.lookXsm = e.movementX * .02; this.lookYsm = e.movementY * .02;
      } else if (this.touchLook && e.pointerId === this.touchLook.id) {
        const dx = e.clientX - this.touchLook.x, dy = e.clientY - this.touchLook.y;
        this.touchLook.x = e.clientX; this.touchLook.y = e.clientY;
        this.lookX += dx * .0042; this.lookY += dy * .0042;
        this.lookXsm = dx * .06; this.lookYsm = dy * .06;
      }
    });
    RT.on(window, 'pointerup', e => {
      if (this.touchLook && e.pointerId === this.touchLook.id) this.touchLook = null;
      if (e.pointerId === this.stickId) {
        this.stickId = null; this.mx = 0; this.mz = 0;
        const k = $('wm-stick'); if (k && k.firstElementChild) k.firstElementChild.style.transform = '';
      }
    });
    RT.on(window, 'pointercancel', e => {
      if (this.touchLook && e.pointerId === this.touchLook.id) this.touchLook = null;
      if (e.pointerId === this.stickId) { this.stickId = null; this.mx = 0; this.mz = 0; }
    });
    const stick = $('wm-stick');
    if (stick) {
      const upd = e => {
        const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
        const m = Math.hypot(dx, dy);
        if (m > 1) { dx /= m; dy /= m; }
        this.mx = dx; this.mz = -dy;
        if (stick.firstElementChild) stick.firstElementChild.style.transform = 'translate(' + dx * 32 + 'px,' + dy * 32 + 'px)';
      };
      stick.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); this.stickId = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (x) {} upd(e); });
      stick.addEventListener('pointermove', e => { if (this.stickId === e.pointerId) upd(e); });
    }
  },
  axis() {
    const k = this.keys;
    if (this.stickId == null) {
      this.mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      this.mz = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    }
    if (!RT.isMobile) this.run = !!(k.ShiftLeft || k.ShiftRight);
  },
  findInteract() {
    const c = RT.cam.position, fx = Math.sin(PLAYER.yaw), fz = Math.cos(PLAYER.yaw);
    let best = null, bestD = 3.3;
    const test = (x, z, obj, kind) => {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d > bestD) return;
      if ((dx * fx + dz * fz) / (d || 1) < .35) return;
      best = { obj, kind, d }; bestD = d;
    };
    for (const d of DOORS.list) if (Math.abs(d.y - PLAYER.y) < 3) test(d.x, d.z, d, 'door');
    for (const p of WORLD.props) if (p.container && Math.abs(p.y - PLAYER.y) < 3) test(p.x, p.z, p, 'prop');
    return best;
  },
  doInteract() {
    if (GAME.paused || GBH.opened || PLAYER.dead || RT.intro) return;
    const t = this.findInteract();
    if (!t) { HUD.toast('Нечего осматривать'); HAPT.tap(); return; }
    if (t.kind === 'door') DOORS.tryOpen(t.obj);
    else PROPS.inspect(t.obj);
  }
};

/* ─────────────────────────── 17. СОХРАНЕНИЕ ─────────────────────────── */
const SAVE = {
  KEY: 'wm_save_v10',
  write() { clearTimeout(this._t); this._t = setTimeout(() => this.flush(), 500); },
  flush() {
    if (!RT.running) return;
    try {
      const st = {
        v: 10, seed: SCEN.seed, roles: SCEN.roles, keyIn: SCEN.keyIn, loot: SCEN.loot, diff: RT.diff, time: RT.time,
        doors: DOORS.list.map(d => ({ id: d.id, open: d.open, role: d.role, locked: d.locked })),
        props: WORLD.props.filter(p => p.container && p.opened).map(p => p.cid),
        pl: { x: PLAYER.x, y: PLAYER.y, z: PLAYER.z, yaw: PLAYER.yaw, hp: PLAYER.hp, maxHp: PLAYER.maxHp, keys: PLAYER.keys, coins: PLAYER.coins, hearts: PLAYER.hearts },
        q: { doors: QUEST.doorsOpened, has4f: QUEST.has4f, boss: QUEST.bossDone, exit: QUEST.exitStage, exitKey: QUEST.exitKey, intro: QUEST.introDone }
      };
      localStorage.setItem(this.KEY, JSON.stringify(st));
    } catch (e) { LOG('save', 'запись недоступна', [], e, 'debug'); }
  },
  read() { try { const s = JSON.parse(localStorage.getItem(this.KEY) || 'null'); return s && s.v === 10 ? s : null; } catch (e) { return null; } },
  applyRooms(s) { SCEN.seed = s.seed; SCEN.roles = s.roles; SCEN.keyIn = s.keyIn; SCEN.loot = s.loot; SCEN.apply({ seed: s.seed, roles: s.roles, keyIn: s.keyIn, loot: s.loot }); },
  applyWorld(s) {
    for (const d of DOORS.list) {
      const r = s.doors.find(x => x.id === d.id); if (!r) continue;
      d.role = r.role; d.locked = r.locked; d.open = r.open;
      d.target = r.open ? d.sign * 1.45 : 0; d.angle = d.target;
      d.pivot.rotation.y = d.angle; d.solid.on = !r.open;
    }
    const opened = new Set(s.props || []);
    for (const p of WORLD.props) {
      if (!p.container || !opened.has(p.cid)) continue;
      p.opened = true; p.anim = 0;
      if (p.parts.door) p.parts.door.rotation.y = p.openAngle;
      if (p.parts.lid) p.parts.lid.rotation.x = p.openAngle;
      if (p.parts.drawer) p.parts.drawer.position.z = -.55;
      if (p.wobble && p.parts.vase) { p.parts.vase.rotation.z = 1.35; p.parts.vase.position.y = p.base + .18; }
    }
    PLAYER.x = s.pl.x; PLAYER.y = s.pl.y; PLAYER.z = s.pl.z; PLAYER.yaw = s.pl.yaw;
    PLAYER.hp = s.pl.hp; PLAYER.maxHp = s.pl.maxHp; PLAYER.keys = s.pl.keys; PLAYER.coins = s.pl.coins; PLAYER.hearts = s.pl.hearts || [];
    QUEST.doorsOpened = s.q.doors; QUEST.has4f = s.q.has4f; QUEST.bossDone = s.q.boss;
    QUEST.exitStage = s.q.exit; QUEST.exitKey = s.q.exitKey; QUEST.introDone = s.q.intro;
    RT.time = s.time || 0;
    RT.cam.position.set(PLAYER.x, PLAYER.y + EYE, PLAYER.z);
    LOG('save', 'сохранение восстановлено', ['SAVE.applyWorld()']);
  },
  clear() { try { localStorage.removeItem(this.KEY); } catch (e) {} }
};

/* ─────────────────────────── 18. ИГРОВОЙ ЦИКЛ ─────────────────────────── */
const GAME = {
  paused: false, introT: 0, cullT: 0, saveT: 0,
  togglePause() { if (this.paused) this.resume(); else this.pause(); },
  pause() {
    if (this.paused || PLAYER.dead || !RT.running) return;
    this.paused = true;
    RT.targetScale = .75;
    const st = $('wm-stage'), dm = $('wm-dim');
    if (st) st.style.filter = 'grayscale(1) brightness(.92)';
    if (dm) dm.style.opacity = '.5';
    AU.pauseAll(); AU.ui('btn_back'); HAPT.tap();
    HUD.toast('ПАУЗА · ❚❚ или Esc — продолжить');
    LOG('pause', 'пауза: 0.75×, ч/б, 50%, эхо-хвост', ['GAME.pause()']);
  },
  resume() {
    if (!this.paused) return;
    this.paused = false;
    RT.targetScale = GBH.opened ? .75 : 1;
    const st = $('wm-stage'), dm = $('wm-dim');
    if (st) st.style.filter = GBH.opened ? 'grayscale(1) contrast(1.05) brightness(.9)' : '';
    if (dm) dm.style.opacity = GBH.opened ? '.5' : '0';
    AU.resumeAll(); AU.ui('btn_click');
    LOG('pause', 'снято с паузы', ['GAME.resume()']);
  },
  loop() {
    const now = performance.now();
    let dt = (now - RT.last) / 1000;
    RT.last = now;
    if (!(dt > 0)) dt = FIXED;
    if (dt > .25) dt = .25;
    RT.timeScale = lerp(RT.timeScale, RT.targetScale, clamp(dt * 4, 0, 1));
    if (RT.intro) { this.introStep(dt); return; }
    RT.acc += dt * RT.timeScale;
    let n = 0;
    while (RT.acc >= FIXED && n < 5) { this.tick(FIXED); RT.acc -= FIXED; n++; }
    if (n >= 5) RT.acc = 0;
    try { RT.scene.render(); } catch (e) { this.err('render', e); }
  },
  introStep(dt) {
    this.introT += dt;
    const t = this.introT, k = clamp(t / 9, 0, 1);
    const a = Math.PI * .25 + k * Math.PI * 1.1;
    const R = 62 - k * 18;
    RT.cam.position.set(Math.sin(a) * R, 26 - k * 14, Math.cos(a) * R + 4);
    RT.cam.rotation.set(.42 - k * .28, a + Math.PI, 0);
    try { RT.scene.render(); } catch (e) { this.err('intro-render', e); }
    if (t > 9) this.endIntro();
  },
  endIntro() {
    if (!RT.intro) return;
    RT.intro = false;
    RT.cam.position.set(PLAYER.x, PLAYER.y + PLAYER.eye, PLAYER.z);
    RT.cam.rotation.set(0, PLAYER.yaw, 0);
    AU.setMusic('start_theme');
    HUD.dialogue('Особняк открыт. Коридоры свободны — ключи нужны только от номеров.');
    LOG('intro', 'показ особняка завершён', ['GAME.endIntro()']);
  },
  tick(dt) {
    RT.time += dt;
    try {
      INPUT.lookXsm *= .86; INPUT.lookYsm *= .86;
      PLAYER.update(dt);
      DOORS.update(dt);
      PROPS.update(dt);
      WORLD.updatePickups(dt);
      WORLD.updateLights(dt);
      VOLAND.update(dt);
      QUEST.update(dt);
      ROOM.update(dt);
      this.projectiles(dt);
      HUD.update();
      HUD.cross(!!INPUT.findInteract());
      this.cullT -= dt;
      if (this.cullT <= 0) { this.cullT = .35; WORLD.cull(); if (GBH.opened) GBH.draw(); }
      this.saveT -= dt;
      if (this.saveT <= 0) { this.saveT = 8; SAVE.write(); }
    } catch (e) { this.err('tick', e); }
  },
  projectiles(dt) {
    for (const p of WORLD.projectiles) {
      if (p.dead) continue;
      p.t += dt; p.x += p.vx * dt; p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      const hitWall = NAV.blocked(p.x, p.z, p.y - .3, .2);
      const hitP = Math.hypot(p.x - PLAYER.x, p.z - PLAYER.z) < .75 && Math.abs(p.y - (PLAYER.y + 1)) < 1.5;
      if (hitWall || hitP || p.t > 5) {
        p.dead = true;
        try { p.light.dispose(); p.mesh.dispose(); } catch (e) {}
        AU.play('projectile_explode_' + rndI(1, 4), { pos: p, vol: .9 });
        if (hitP) PLAYER.damage(14);
      }
    }
    if (WORLD.projectiles.length) WORLD.projectiles = WORLD.projectiles.filter(p => !p.dead);
  },
  die() {
    RT.over = true;
    AU.stopMusic(1.2);
    AU.play('lose_theme', { vol: .9, space: false, music: true, loop: true });
    HAPT.buzz([80, 100, 200, 120, 400]);
    SAVE.clear();
    RT.later(() => { const st = $('wm-stage'); if (st) st.style.filter = 'grayscale(1) brightness(.55)'; }, 1400);
    RT.later(() => this.end('ТЫ МЁРТВ', 'Особняк оставил тебя себе. Время: ' + fmtTime(RT.time) + ' · монеты: ' + PLAYER.coins + ' · дверей: ' + QUEST.doorsOpened + '/15'), 3200);
    LOG('death', 'игрок погиб', ['GAME.die()']);
  },
  win() {
    if (RT.over) return;
    RT.over = true;
    AU.stopMusic(1);
    AU.play('win_theme', { vol: .9, space: false, music: true, loop: true });
    if (RT.veil) { RT.veil.style.background = '#fff'; RT.veil.style.opacity = '1'; }
    HAPT.win(); SAVE.clear();
    RT.later(() => {
      if (RT.veil) { RT.veil.style.opacity = '0'; RT.veil.style.background = '#000'; }
      this.end('ТЫ СВОБОДЕН', 'Время: ' + fmtTime(RT.time) + ' · монеты: ' + PLAYER.coins + ' · дверей: ' + QUEST.doorsOpened + '/15');
    }, 1800);
    LOG('win', 'победа', ['GAME.win()']);
  },
  end(t, s) {
    const e = $('wm-end'), h = $('wm-end-t'), p = $('wm-end-s');
    if (h) h.textContent = t;
    if (p) p.textContent = s;
    if (e) e.classList.add('on');
  },
  async restart() {
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const diff = RT.diff;
    SAVE.clear();
    await stopAll(false);
    await Game1.start({ difficulty: diff, seed: seed, variant: 'classic' });
  },
  err(where, e) {
    const k = where + ':' + (e && e.message ? e.message : String(e));
    const n = (RT.errSeen.get(k) || 0) + 1;
    RT.errSeen.set(k, n);
    if (n <= 2) LOG('loop-err', where + ' (×' + n + ')', ['GAME.tick()'], e, 'error');
    if (n === 15) { LOG('loop-flood', 'повторяющаяся ошибка — пауза', [where], e, 'error'); this.pause(); HUD.toast('Ошибка подсистемы: ' + where); }
  }
};

/* ─────────────────────────── 19. ЗАПУСК / ОСТАНОВКА ─────────────────────────── */
function injectScript(src, ms) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    const to = setTimeout(() => { try { s.remove(); } catch (e) {} rej(new Error('timeout ' + src)); }, ms || 15000);
    s.onload = () => { clearTimeout(to); res(); };
    s.onerror = () => { clearTimeout(to); try { s.remove(); } catch (e) {} rej(new Error('network ' + src)); };
    document.head.appendChild(s);
  });
}
async function loadBabylon() {
  if (window.BABYLON && window.BABYLON.Engine) { B = window.BABYLON; return B; }
  for (const u of CDN) {
    try {
      await injectScript(u, 15000);
      if (window.BABYLON && window.BABYLON.Engine) { B = window.BABYLON; LOG('babylon', 'движок ' + B.Engine.Version, [u]); return B; }
    } catch (e) { LOG('babylon-retry', 'CDN недоступен: ' + u, [u], e, 'warn'); }
  }
  throw new Error('BABYLON не загружен ни с одного CDN');
}
function readQuality() {
  const St = window.Settings;
  try { if (St && !St.current && St.init) St.init(); } catch (e) {}
  const c = (St && St.current) || {};
  RT.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints || 0) > 1;
  const sh = { ultra: 2048, high: 1536, medium: 1024, low: 512, simple: 256, off: 0 };
  const q = {
    shadow: sh[c.shadows] != null ? sh[c.shadows] : 1024,
    maxZ: { no_simplification: 240, far: 170, near: 110, close: 70 }[c.drawDistance] || 170,
    renderH: clamp(Number(c.renderHeight) || 720, 240, 2880),
    hz: clamp(Number(c.refreshRate) || 60, 25, 144),
    cull: 62
  };
  if (RT.isMobile) { q.shadow = Math.min(q.shadow, 1024); q.renderH = Math.min(q.renderH, 600); q.hz = Math.min(q.hz, 60); q.cull = 50; }
  if ((navigator.deviceMemory || 8) <= 4) { q.shadow = Math.min(q.shadow, 512); q.renderH = Math.min(q.renderH, 480); }
  RT.q = q; RT.hz = q.hz;
  LOG('quality', 'shadow=' + q.shadow + ' renderH=' + q.renderH + ' hz=' + q.hz + ' mobile=' + RT.isMobile, ['readQuality()'], null, 'debug');
}
function mountDOM() {
  const host = $('game-container') || document.body;
  host.classList.add('active');
  host.innerHTML = '';
  const root = document.createElement('div');
  root.id = 'wm-root';
  root.innerHTML = '<div id="wm-stage"><canvas id="wm-canvas"></canvas></div><div id="wm-dim"></div><div id="wm-ui"></div>';
  host.appendChild(root);
  RT.host = host; RT.root = root; RT.canvas = $('wm-canvas'); RT.ui = $('wm-ui');
}
function buildEngine() {
  const dpr = window.devicePixelRatio || 1;
  const cssH = Math.max(1, RT.canvas.clientHeight || window.innerHeight);
  const target = Math.min(RT.q.renderH, cssH * dpr);
  const lvl = clamp(cssH / target, 1 / dpr, 4);
  RT.eng = new B.Engine(RT.canvas, true, { stencil: true, antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false }, false);
  RT.eng.setHardwareScalingLevel(lvl);
  const sc = RT.scene = new B.Scene(RT.eng);
  sc.clearColor = new B.Color4(0, 0, 0, 1);
  sc.ambientColor = new B.Color3(.05, .05, .06);
  sc.fogMode = B.Scene.FOGMODE_EXP2;
  sc.fogColor = new B.Color3(.01, .01, .014);
  sc.fogDensity = .026;
  sc.skipPointerMovePicking = true;
  const cam = RT.cam = new B.UniversalCamera('cam', new B.Vector3(0, EYE, 0), sc);
  try { cam.inputs.clear(); } catch (e) {}
  cam.minZ = .05; cam.maxZ = RT.q.maxZ; cam.fov = .95;
  cam.rotation.set(0, Math.PI, 0);
  sc.activeCamera = cam;
  try {
    const p = new B.DefaultRenderingPipeline('pipe', true, sc, [cam]);
    p.samples = RT.isMobile ? 1 : 2;
    p.fxaaEnabled = true;
    p.bloomEnabled = !RT.isMobile;
    p.bloomThreshold = .78; p.bloomWeight = .22; p.bloomKernel = 40;
    p.grainEnabled = true;
    if (p.grain) { p.grain.intensity = 6; p.grain.animated = true; }
    p.chromaticAberrationEnabled = !RT.isMobile;
    if (p.chromaticAberration) p.chromaticAberration.aberrationAmount = 6;
    const ip = p.imageProcessing;
    if (ip) {
      ip.toneMappingEnabled = true;
      if (B.ImageProcessingConfiguration) ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
      ip.exposure = 1.0; ip.contrast = 1.22;
      ip.vignetteEnabled = true; ip.vignetteWeight = 3.2;
      ip.vignetteColor = new B.Color4(0, 0, 0, 0);
    }
    RT.pipe = p;
  } catch (e) { RT.pipe = null; LOG('pipeline', 'пост-обработка недоступна', [], e, 'warn'); }
}
function buildPropsOnce() {
  GEO.root = new B.TransformNode('world', RT.scene);
  WORLD.props.length = 0; PROPS.cid = 0;
  for (const r of MAP.rooms) { r.props = []; r.lights = []; }
  for (const r of MAP.rooms) PROPS.furnish(r);
  LOG('props', 'объектов ' + WORLD.props.length + ', контейнеров ' + WORLD.props.filter(p => p.container).length, ['buildPropsOnce()']);
}
const SND_NEED = ['start_theme', 'chase', 'danger', 'mansion_show', 'coin', 'heal', 'damage', 'heart_1', 'heart_2', 'heart_appear', 'key_appear',
  'key_take_1', 'key_take_2', 'door_open_1', 'door_close_1', 'door_close_2', 'door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4',
  'door_unlock_1', 'door_unlock_2', 'door_unlock_3', 'lock_open', 'key_show', 'puzzle_solved', 'flashlight_on', 'flashlight_off',
  'fall', 'crash', 'break_1', 'boss_portal', 'boss_talk', 'boss_defeated', 'boss_phase_1', 'boss_phase_2', 'boss_phase_3',
  'projectile_fly_1', 'projectile_fly_2', 'projectile_fly_3', 'projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4',
  'voland_hit_1', 'voland_hit_2', 'win_theme', 'lose_theme', 'gameboy_message', 'btn_click', 'btn_back', 'btn_select',
  'step_wood_1', 'step_wood_2', 'step_carpet_1', 'step_carpet_2', 'step_floor_1', 'step_floor_2', 'step_floor_3',
  'wind_1', 'wind_2', 'wind_3', 'wind_4', 'wind_hall_1', 'wind_hall_2', 'wind_hall_3', 'wind_hall_4',
  'storm_1', 'storm_2', 'storm_3', 'storm_4', 'storm_5', 'storm_6', 'storm_7', 'storm_8', 'storm_9',
  'scary_1', 'scary_2', 'scary_3', 'scary_4', 'scary_5', 'scary_6', 'scary_7', 'scary_8', 'scary_9', 'scary_10', 'scary_11'];

async function stopAll(toMenu) {
  RT.running = false;
  try { if (RT.eng) RT.eng.stopRenderLoop(); } catch (e) {}
  try { SAVE.flush(); } catch (e) {}
  AU.stopEverything();
  RT.offAll();
  LOADER.dispose();
  try { if (RT.scene) RT.scene.dispose(); } catch (e) {}
  try { if (RT.eng) RT.eng.dispose(); } catch (e) {}
  try { if (RT.root) RT.root.remove(); } catch (e) {}
  const c1 = $('wm-ui-css'), c2 = $('wm-load-css');
  if (c1) c1.remove();
  if (c2) c2.remove();
  RT.eng = null; RT.scene = null; RT.cam = null; RT.canvas = null; RT.root = null; RT.ui = null; RT.veil = null; RT.pipe = null;
  RT.over = false; RT.intro = true; RT.time = 0; RT.acc = 0; RT.timeScale = 1; RT.targetScale = 1;
  RT.errSeen.clear();
  SOLIDS.length = 0;
  WORLD.props.length = 0; WORLD.pickups.length = 0; WORLD.projectiles.length = 0; WORLD.windows.length = 0;
  WORLD.dust = null; WORLD.flash = null; WORLD.flashModel = null; WORLD.shadow = null; WORLD.bigPainting = null;
  DOORS.list.length = 0;
  VOLAND.root = null; VOLAND.parts = null; VOLAND.active = false; VOLAND.boss = false;
  MAP.rooms.length = 0; ADJ.edges.length = 0; ADJ.links.length = 0;
  GAME.paused = false; GAME.introT = 0; GAME.cullT = 0; GAME.saveT = 0;
  GBH.opened = false; GBH.busy = false; GBH.ctx = null;
  QUEST.doorsOpened = 0; QUEST.has4f = false; QUEST.bossDone = false; QUEST.exitStage = 0; QUEST.exitKey = false; QUEST.exitBusy = false; QUEST.introDone = false;
  PLAYER.dead = false; PLAYER.deathT = 0; PLAYER.crouch = false; PLAYER.flashOn = true; PLAYER.flashCd = 0; PLAYER.flashCharge = 0;
  INPUT.keys = {}; INPUT.mx = 0; INPUT.mz = 0; INPUT.run = false; INPUT.lookX = 0; INPUT.lookY = 0; INPUT.touchLook = null; INPUT.stickId = null;
  LOG('stop', 'игра остановлена, ресурсы освобождены', ['stopAll()']);
  if (toMenu) {
    try { const m = await import('./menu.js'); if (m && m.Menu) await m.Menu.start('title'); }
    catch (e) { LOG('stop-menu', 'menu.js недоступен', [], e, 'error'); }
  }
}

const PHASE = async (name, fn) => {
  LOADER.detail(name);
  LOG('phase', name, ['Game1.start()'], null, 'debug');
  try { return await fn(); }
  catch (e) {
    const msg = (e && e.message) ? e.message : String(e);
    LOADER.error('Сбой: ' + name, msg);
    LOG('phase-fail', name + ' → ' + msg, [name], e, 'error');
    throw e;
  }
};

export const Game1 = {
  async start(payload) {
    if (RT.running || RT.starting) { LOG('start-guard', 'повторный start проигнорирован', [], null, 'warn'); return; }
    RT.starting = true;
    try {
      RT.payload = payload || {};
      RT.diff = DIFF[RT.payload.difficulty] ? RT.payload.difficulty : 'normal';
      RT.D = DIFF[RT.diff];
      RT.seed = (Number(RT.payload.seed) || Date.now()) >>> 0;
      try { if (window.SoundsEngine && window.SoundsEngine.stopAll) window.SoundsEngine.stopAll(); } catch (e) {}
      readQuality();
      mountDOM();
      LOADER.mount();
      LOADER.status('Проверка...', '');
      AU.init().then(() => AU.startLoadMusic()).catch(() => {});

      await PHASE('Движок 3D', async () => { await loadBabylon(); LOADER.feed(3e6); });
      await PHASE('Рендер', async () => { buildEngine(); LOADER.feed(1e6); });
      await PHASE('Материалы', async () => { MAT.build(); LOADER.feed(2e6); });
      await PHASE('Звуковой слой', async () => { if (!AU.ready) await AU.init(); LOADER.feed(5e5); });
      await PHASE('Планировка особняка', async () => { MAP.build(); ADJ.build(); LOADER.feed(1e6); });
      await PHASE('Интерьер и предметы', async () => { buildPropsOnce(); LOADER.feed(3e6); });
      await PHASE('Ключи и проходимость', async () => {
        const saved = SAVE.read();
        if (saved && saved.diff === RT.diff) SCEN.applyRooms(saved);
        else SCEN.make(RT.seed);
        LOADER.feed(1e6);
      });
      await PHASE('Геометрия и коллизии', async () => { GEO.build(); LOADER.feed(5e6); });
      await PHASE('Свет, тени, пыль', async () => { WORLD.buildLights(); WORLD.buildDust(); LOADER.feed(3e6); });
      await PHASE('Буферы звука', async () => { await AU.ensure(SND_NEED); });
      await PHASE('Игрок и интерфейс', async () => {
        PLAYER.init(); HUD.build(); INPUT.init();
        const saved = SAVE.read();
        if (saved && saved.diff === RT.diff) SAVE.applyWorld(saved);
        RT.cam.position.set(PLAYER.x, PLAYER.y + PLAYER.eye, PLAYER.z);
        LOADER.feed(1e6);
      });

      let rid = 0;
      RT.on(window, 'resize', () => { cancelAnimationFrame(rid); rid = requestAnimationFrame(() => { try { if (RT.eng) RT.eng.resize(); } catch (e) {} }); });
      RT.on(window, 'orientationchange', () => RT.later(() => { try { if (RT.eng) RT.eng.resize(); } catch (e) {} }, 350));
      RT.on(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden' && !GAME.paused && RT.running && !RT.intro) GAME.pause(); });
      RT.on(window, 'blur', () => { if (!GAME.paused && RT.running && !RT.intro) GAME.pause(); });
      RT.on(RT.canvas, 'pointerdown', () => { if (RT.intro) GAME.endIntro(); });
      RT.on(RT.canvas, 'webglcontextlost', e => { try { e.preventDefault(); } catch (x) {} LOG('gl-lost', 'контекст WebGL потерян', [], null, 'error'); HUD.toast('Графика перезапускается...'); });

      LOADER.feed(Math.max(0, LOADER.total - LOADER.loaded));
      LOADER.stopLoadMusic();
      await LOADER.finish();

      RT.last = performance.now();
      RT.running = true; RT.starting = false;
      RT.intro = true; GAME.introT = 0;
      AU.setMusic('mansion_show');
      RT.eng.runRenderLoop(() => GAME.loop());
      HUD.dialogue('Тап по экрану — пропустить показ особняка.');
      LOG('start', 'игра запущена: ' + RT.diff + ', seed=' + SCEN.seed + ', проходимость доказана', ['Game1.start()']);
    } catch (e) {
      RT.starting = false;
      try { if (window.WError && window.WError.blockLoad) window.WError.blockLoad('game1.js', e); } catch (x) {}
      LOG('start-fail', 'остановлено на экране загрузки', ['Game1.start()'], e, 'error');
    }
  },
  stop(toMenu) { return stopAll(toMenu !== false); },
  pause() { GAME.pause(); },
  resume() { GAME.resume(); },
  get state() {
    return { running: RT.running, paused: GAME.paused, time: RT.time, doors: QUEST.doorsOpened, seed: SCEN.seed, meshes: RT.scene ? RT.scene.meshes.length : 0 };
  }
};

window.Game1 = Game1;
window.WM = { RT, MAP, ADJ, SCEN, DOORS, WORLD, PLAYER, VOLAND, QUEST, AU, GBH, SAVE, GAME, NAV, Game1 };
export default Game1;
