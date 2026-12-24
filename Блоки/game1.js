/* ============================================================================
   Woland's Mansion — Блоки/game1.js  ·  v9 «Realitic Atmosphere»
   Полный игровой блок: загрузка, мир, физика, свет, звук/эхо, ИИ, сюжет, GBH.
   ========================================================================== */

/* ───────────────────────── 0. УТИЛИТЫ И ЛОГИ ───────────────────────── */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(r));
const fmtTime = s => { s = Math.max(0, s | 0); return String((s / 60) | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const TAU = Math.PI * 2;
function mulberry32(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return (x >>> 0) / 4294967296; }; }
const LOG = (action, msg, code, err, lvl) => {
  try {
    const W = window.WLogs; if (!W) return;
    const f = lvl === 'error' ? W.error : lvl === 'warn' ? W.warn : lvl === 'debug' ? W.debug : W.info;
    f.call(W, 'game1', action, msg || '', code || [], err || null);
  } catch (e) {}
};

/* ───────────────────────── 1. КОНСТАНТЫ ───────────────────────── */
const S = 1.5;                 // масштаб особняка (уже в метрах ниже)
const WALL_H = 5.1;            // высота стен
const WALL_T = 0.30;
const DOOR_W = 2.4, DOOR_H = 3.7;
const ARCH_W = 3.6, ARCH_H = 4.3;
const EYE = 1.72, EYE_CROUCH = 1.02;
const P_RAD = 0.42, STEP_UP = 0.45;
const FIXED = 1 / 60;
const CDN = ['https://cdn.babylonjs.com/babylon.js',
             'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js',
             'https://unpkg.com/babylonjs@7.54.3/babylon.js'];
const DIFF = {
  easy:      { dmg: .65, speed: .82, hear: .8,  scare: .6, hp: 130 },
  normal:    { dmg: 1.0, speed: 1.0, hear: 1.0, scare: 1.0, hp: 100 },
  nightmare: { dmg: 1.5, speed: 1.18, hear: 1.35, scare: 1.5, hp: 80 }
};
const TEXNET = {
  wood:   ['https://threejs.org/examples/textures/hardwood2_diffuse.jpg', 'https://threejs.org/examples/textures/hardwood2_bump.jpg'],
  brick:  ['https://threejs.org/examples/textures/brick_diffuse.jpg', 'https://threejs.org/examples/textures/brick_bump.jpg'],
  tile:   ['https://threejs.org/examples/textures/floors/FloorsCheckerboard_S_Diffuse.jpg', 'https://threejs.org/examples/textures/floors/FloorsCheckerboard_S_Normal.jpg'],
  stone:  ['https://threejs.org/examples/textures/terrain/grasslight-big.jpg', 'https://threejs.org/examples/textures/terrain/grasslight-big-nm.jpg']
};
let B = null;

/* ───────────────────────── 2. РАНТАЙМ ───────────────────────── */
const RT = {
  eng: null, scene: null, cam: null, canvas: null, root: null, ui: null, host: null,
  running: false, starting: false, paused: false, over: false, disposed: false,
  time: 0, acc: 0, last: 0, lastRender: 0, timeScale: 1, targetScale: 1, hz: 60, fps: 0,
  diff: 'normal', D: DIFF.normal, seed: 0, isMobile: false, q: null, payload: null,
  listeners: [], timers: [], errSeen: new Map(),
  on(t, e, f, o) { t.addEventListener(e, f, o); this.listeners.push([t, e, f, o]); return f; },
  later(f, ms) { const id = setTimeout(f, ms); this.timers.push(id); return id; },
  offAll() { for (const [t, e, f, o] of this.listeners) { try { t.removeEventListener(e, f, o); } catch (x) {} } this.listeners.length = 0; for (const id of this.timers) clearTimeout(id); this.timers.length = 0; }
};

/* ═══════════════════════ 3. ЭКРАН ЗАГРУЗКИ (порт index.html 1:1) ═══════════════════════ */
const LOAD_CSS = `
#wm-load{position:absolute;inset:0;background:#000;z-index:90;padding:0;overflow:hidden;opacity:1;transition:opacity .5s ease;}
#wm-load.out{opacity:0;}
#wm-load-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;}
#wm-load-redveil{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(150,0,0,.5) 0%,rgba(75,0,0,.72) 60%,rgba(28,0,0,.9) 100%);transition:opacity 1.5s cubic-bezier(.4,0,.2,1);}
#wm-load.err #wm-load-redveil{opacity:1;}
#wm-load-status{position:absolute;bottom:22px;right:22px;z-index:3;text-align:right;font-size:13px;line-height:1.7;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.95);max-width:min(62vw,360px);font-family:inherit;}
#wm-l1,#wm-l2{display:block;font-weight:bold;}
#wm-l3{display:none;color:#ff5555;font-weight:bold;}
#wm-l4{display:none;color:#88ccff;font-size:11px;margin-top:4px;}
#wm-l4.on{display:block;}
#wm-eta{display:none;color:#aaa;font-size:10px;margin-top:2px;font-style:italic;}
#wm-eta.on{display:block;}
#wm-retry-wrap{display:none;margin-top:10px;}
#wm-retry{background:rgba(120,0,0,.8);border:2px solid #ff3333;color:#fff;padding:8px 20px;border-radius:6px;cursor:pointer;font-family:inherit;font-size:13px;font-weight:bold;letter-spacing:1px;pointer-events:auto;}
#wm-retry:active{transform:scale(.96);}
#wm-load.err #wm-l1,#wm-load.err #wm-l2{color:#ff6b6b;}
#wm-load.err #wm-l3{display:block;}
#wm-load.err #wm-retry-wrap{display:block;}`;

const TUNNEL_VS = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';
const TUNNEL_FS = `precision highp float;
uniform float u_time;uniform vec2 u_res;uniform float u_err;uniform float u_speed;
float h11(float p){p=fract(p*0.1031);p*=p+33.33;p*=p+p;return fract(p);}
float frameBox(vec2 uv,vec2 c,float s,float th,float r){
  vec2 d=abs(uv-c);float m=max(d.x,d.y);
  return smoothstep(th,0.0,abs(m-s))*(0.55+0.45*sin(r*3.0));
}
vec3 drawCube3D(vec2 uv,vec2 c,float s,vec3 rot,vec3 cc,float fade){
  vec2 d=(uv-c)/s; if(max(abs(d.x),abs(d.y))>1.6) return vec3(0.0);
  float a=rot.z; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 p=R*d;
  float face=max(abs(p.x),abs(p.y));
  float edge=smoothstep(1.0,0.86,face);
  float shade=0.55+0.45*sin(rot.x+p.x*2.0)*cos(rot.y+p.y*2.0);
  float rim=smoothstep(0.86,1.0,face)*0.9;
  return cc*(edge*shade+rim)*fade;
}
vec3 bloodify(vec3 c,float e){
  float l=dot(c,vec3(0.299,0.587,0.114));
  vec3 red=vec3(l*1.35,l*0.16,l*0.12);
  return mix(c,red,e);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-0.5*u_res)/u_res.y;
  float t=u_time;
  vec3 col=vec3(0.0);
  float r=length(uv); float ang=atan(uv.y,uv.x);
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
    vec3 rot=vec3(t*(0.4+h11(sd+13.0)*0.8)*u_speed+fi*1.7,
                  t*(0.3+h11(sd+19.0)*0.6)*u_speed+fi*2.3,
                  t*(0.2+h11(sd+23.0)*0.5)*u_speed+fi*0.9);
    float pk=h11(sd+17.0); vec3 cc;
    if(pk<0.16) cc=vec3(0.86,0.10,0.10);
    else if(pk<0.32) cc=vec3(0.12,0.32,0.88);
    else if(pk<0.56) cc=vec3(0.10,0.74,0.22);
    else if(pk<0.70) cc=vec3(0.86,0.70,0.12);
    else if(pk<0.84) cc=vec3(0.64,0.64,0.68);
    else if(pk<0.94) cc=vec3(0.56,0.36,0.18);
    else cc=vec3(0.30,0.70,0.86);
    float fade=smoothstep(0.1,0.2,ze);
    vec3 cube=drawCube3D(uv,cp,size,rot,cc,fade);
    float lum=max(max(cube.r,cube.g),cube.b);
    col=mix(col,cube,clamp(lum*3.0,0.0,1.0));
  }
  for(int j=0;j<8;j++){
    float fj=float(j); float sd=fj*13.77+4.2;
    float sp=(0.15+h11(sd)*0.10)*u_speed;
    float z=fract(t*sp+h11(sd+2.0))*28.0-27.9; float ze=z+28.0;
    if(ze<0.1) continue;
    float size=0.0234*(1.0/ze); if(size*u_res.y<1.0) continue;
    float bR=0.3+h11(sd+9.0)*0.2; float a2=h11(sd+5.5)*6.2831;
    vec2 cp=vec2(cos(a2),sin(a2))*bR*(1.0/ze);
    if(abs(uv.x-cp.x)>size*1.6||abs(uv.y-cp.y)>size*1.6) continue;
    float f=frameBox(uv,cp,size,size*0.22,t*0.3+fj);
    col+=vec3(0.96,1.0,0.98)*f*smoothstep(0.1,0.2,ze)*0.95;
  }
  col*=0.92+0.08*sin(t*1.6);
  col=bloodify(col,u_err);
  col=mix(col,vec3(0.15,0.0,0.0),u_err*0.32);
  gl_FragColor=vec4(col,1.0);
}`;

const LOADER = {
  el: null, tunnel: null, total: 1, loaded: 0, failed: false,
  eta: { samples: [], speed: null, timer: null, last: '' },
  music: { src: null, timer: null, token: 0, stopped: false, id: 'menu_loading', url: './Звуки/Меню/Загрузка.opus' },
  mount() {
    const st = document.createElement('style'); st.id = 'wm-load-css'; st.textContent = LOAD_CSS; document.head.appendChild(st);
    const d = document.createElement('div'); d.id = 'wm-load';
    d.innerHTML = '<canvas id="wm-load-gl"></canvas><div id="wm-load-redveil"></div>' +
      '<div id="wm-load-status"><span id="wm-l1">Проверка...</span><span id="wm-l2"></span>' +
      '<span id="wm-l3"></span><span id="wm-l4"></span><span id="wm-eta"></span>' +
      '<span id="wm-retry-wrap"><button id="wm-retry" type="button">Повторить</button></span></div>';
    RT.root.appendChild(d); this.el = d;
    $('wm-retry').onclick = () => location.reload();
    this.tunnel = this.createTunnel('wm-load-gl');
    if (this.tunnel) this.tunnel.start();
    this.eta.timer = setInterval(() => this.etaTick(), 1000);
    LOG('load-shown', 'экран загрузки показан (порт index.html)', ['LOADER.mount()']);
  },
  createTunnel(canvasId) {
    const canvas = $(canvasId); if (!canvas) return null;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', desynchronized: true }) || canvas.getContext('experimental-webgl');
    if (!gl) { LOG('tunnel-gl-fail', 'WebGL недоступен для туннеля', [], null, 'warn'); return null; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const i = gl.getShaderInfoLog(s); gl.deleteShader(s); LOG('tunnel-shader', i, [], new Error(i), 'error'); return null; } return s; };
    const vs = sh(gl.VERTEX_SHADER, TUNNEL_VS), fs = sh(gl.FRAGMENT_SHADER, TUNNEL_FS); if (!vs || !fs) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { LOG('tunnel-link', gl.getProgramInfoLog(pr), [], null, 'error'); return null; }
    gl.useProgram(pr);
    const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const aP = gl.getAttribLocation(pr, 'a_pos'); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(pr, 'u_time'), uR = gl.getUniformLocation(pr, 'u_res'), uE = gl.getUniformLocation(pr, 'u_err'), uS = gl.getUniformLocation(pr, 'u_speed');
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    let needResize = true; const onR = () => { needResize = true; };
    window.addEventListener('resize', onR); window.addEventListener('orientationchange', onR);
    return {
      running: false, raf: 0, t0: performance.now(), errC: 0, errT: 0, errS: 0, errF: 0, spC: 1, spT: 1, spS: 0, spF: 1, _bf: null,
      resize() { if (!needResize) return; needResize = false; const hh = 480, ratio = innerWidth / Math.max(innerHeight, 1), ww = Math.max(320, Math.round(hh * ratio / 2) * 2); if (canvas.width !== ww || canvas.height !== hh) { canvas.width = ww; canvas.height = hh; gl.viewport(0, 0, ww, hh); } },
      setError(on) { this.errF = this.errC; this.errT = on ? 1 : 0; this.errS = performance.now(); this.spF = this.spC; this.spT = on ? .6 : 1; this.spS = performance.now(); },
      boost() { this.spF = this.spC; this.spT = 3.5; this.spS = performance.now(); },
      frame(now) {
        if (!this.running) return; this.raf = requestAnimationFrame(this._bf); this.resize();
        if (this.errC !== this.errT) { const k = Math.min(1, (now - this.errS) / 1500), e = k * k * (3 - 2 * k); this.errC = this.errF + (this.errT - this.errF) * e; if (k >= 1) this.errC = this.errT; }
        if (this.spC !== this.spT) { const k = Math.min(1, (now - this.spS) / 1200), e = k * k * (3 - 2 * k); this.spC = this.spF + (this.spT - this.spF) * e; if (k >= 1) this.spC = this.spT; }
        gl.uniform1f(uT, (now - this.t0) / 1000); gl.uniform2f(uR, canvas.width, canvas.height); gl.uniform1f(uE, this.errC); gl.uniform1f(uS, this.spC);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
      start() { if (this.running) return; this.running = true; this.t0 = performance.now(); this._bf = this.frame.bind(this); needResize = true; this.resize(); this.raf = requestAnimationFrame(this._bf); },
      stop() { this.running = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; window.removeEventListener('resize', onR); window.removeEventListener('orientationchange', onR); }
    };
  },
  status(a, b) { const l1 = $('wm-l1'), l2 = $('wm-l2'); if (l1 && a != null) l1.textContent = a; if (l2 && b != null) l2.textContent = b; },
  detail(t) { const l4 = $('wm-l4'); if (!l4) return; l4.textContent = t || ''; l4.classList.toggle('on', !!t); },
  feed(bytes) {
    this.loaded = Math.min(this.total, this.loaded + bytes);
    const t = performance.now() / 1000, S1 = this.eta.samples;
    S1.push([t, this.loaded]); while (S1.length > 2 && t - S1[0][0] > 3) S1.shift();
    if (S1.length >= 2) { const a = S1[0], b = S1[S1.length - 1], dt = b[0] - a[0], db = b[1] - a[1]; if (dt >= .4 && db >= 0) { const inst = db / dt; this.eta.speed = this.eta.speed == null ? inst : this.eta.speed * .7 + inst * .3; } }
    const pct = Math.round(this.loaded / this.total * 100);
    this.status('Загрузка особняка... ' + pct + '%', fmtBytes(this.loaded) + ' / ' + fmtBytes(this.total));
  },
  etaTick() {
    const el = $('wm-eta'); if (!el) return; el.classList.add('on');
    const rem = Math.max(0, this.total - this.loaded);
    let txt;
    if (rem <= 0) txt = 'Осталось: ~0:00';
    else if (!this.eta.speed || this.eta.speed < 1000) txt = 'Осталось: расчёт...';
    else txt = 'Осталось: ~' + fmtTime(rem / this.eta.speed);
    if (txt !== this.eta.last) { el.textContent = txt; this.eta.last = txt; }
  },
  error(text) {
    this.failed = true; if (this.el) this.el.classList.add('err');
    const l3 = $('wm-l3'); if (l3) l3.textContent = text;
    if (this.tunnel) this.tunnel.setError(true);
    this.stopMusic(800); LOG('load-error', text, ['LOADER.error()'], null, 'error');
  },
  async startMusic() {
    const eng = window.SoundsEngine; if (!eng) return;
    const tok = ++this.music.token; this.music.stopped = false;
    try {
      if (eng.ctx && eng.ctx.state === 'suspended') await eng.ctx.resume();
      if (!eng.loadedBuffers || !eng.loadedBuffers[this.music.id]) {
        const res = await fetch(this.music.url); if (!res.ok) throw new Error('HTTP ' + res.status);
        const ab = await res.arrayBuffer();
        eng.loadedBuffers = eng.loadedBuffers || {};
        eng.loadedBuffers[this.music.id] = await eng.ctx.decodeAudioData(ab.slice(0));
      }
      const buf = eng.loadedBuffers[this.music.id]; if (!buf || tok !== this.music.token) return;
      const dur = Math.max(2, buf.duration), XF = Math.min(1, dur * .2);
      const loopFrom = dur > 9 ? dur - 8 : Math.max(0, dur - XF * 2), VOL = .85;
      const seg = (off, v0, v1, xf) => { try { return eng.play(this.music.id, { type: 'music', loop: false, volume: Math.max(.0001, v0), offset: off, normalize: false }); } catch (e) { return null; } };
      this.music.src = seg(0, VOL, VOL, 0);
      LOG('load-music-start', 'музыка загрузки запущена', ['playLoadSegment(0)']);
      const schedule = (from, wait) => {
        if (this.music.stopped || tok !== this.music.token) return;
        this.music.timer = setTimeout(() => {
          if (this.music.stopped || tok !== this.music.token) return;
          const next = seg(from, .0001, VOL, XF), prev = this.music.src;
          if (prev) { try { eng.fadeSrcGain(prev, .0001, XF); } catch (e) {} setTimeout(() => { try { eng.stop(prev); } catch (e) {} }, XF * 1000 + 80); }
          this.music.src = next;
          schedule(loopFrom, Math.max(.25, Math.max(.4, dur - from) - XF));
        }, Math.max(50, wait * 1000));
      };
      schedule(loopFrom, Math.max(.25, dur - XF));
    } catch (e) { LOG('load-music-fail', 'музыка загрузки недоступна', [], e, 'warn'); }
  },
  stopMusic(fadeMs) {
    this.music.stopped = true; this.music.token++;
    if (this.music.timer) { clearTimeout(this.music.timer); this.music.timer = null; }
    const eng = window.SoundsEngine, s = this.music.src;
    if (s && eng) { try { eng.fadeSrcGain(s, .0001, (fadeMs || 1000) / 1000); } catch (e) {} setTimeout(() => { try { eng.stop(s); } catch (e) {} }, (fadeMs || 1000) + 80); }
    this.music.src = null;
  },
  async finish() {
    this.status('Готово', '100%'); this.detail('');
    if (this.tunnel) this.tunnel.boost();
    this.stopMusic(1500);
    await sleep(1500);
    if (this.tunnel) this.tunnel.stop();
    if (this.eta.timer) clearInterval(this.eta.timer);
    if (this.el) { this.el.classList.add('out'); await sleep(520); this.el.remove(); }
    const css = $('wm-load-css'); if (css) css.remove();
    LOG('load-done', 'загрузка завершена', ['LOADER.finish()']);
  }
};
function fmtBytes(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' МБ' : Math.round(b / 1024) + ' КБ'; }

/* ═══════════════════════ 4. ЗВУК · REALITIC ATMOSPHERE ═══════════════════════ */
const AU = {
  eng: null, manifest: null, loops: new Map(), music: null, musicId: null, musicPos: 0, musicT0: 0,
  paused: false, ready: false, bufOwn: new Set(),
  async init() {
    this.eng = window.SoundsEngine;
    try { if (this.eng && this.eng.init && !this.eng.ctx) this.eng.init(); } catch (e) {}
    try { const r = await fetch('./load.json?t=' + Date.now()); this.manifest = await r.json(); } catch (e) { this.manifest = { sounds: {} }; LOG('manifest', 'load.json недоступен', [], e, 'warn'); }
    this.ready = !!(this.eng && this.eng.ctx);
    LOG('audio-init', 'звуковой слой готов, профилей: ' + Object.keys(this.manifest.sounds || {}).length, ['AU.init()']);
  },
  url(id) {
    const s = this.manifest && this.manifest.sounds && this.manifest.sounds[id];
    return s ? s.url : null;
  },
  alts(id) {
    // реальные имена файлов в репозитории (в т.ч. опечатка «Появиление»)
    const base = this.url(id); const out = base ? [base] : [];
    if (id === 'heart_appear') out.push('./Звуки/Игра эффекты/Появиление сердца.wav', './Звуки/Игра эффекты/Появление сердца.wav');
    if (id === 'key_exit_take_2') out.push('./Звуки/Игра эффекты/Подобрали ключ от выхода2.mp3');
    if (id === 'key_take_2') out.push('./Звуки/Игра эффекты/Подобрали ключ2.mp3');
    return out;
  },
  buf(id) { return (this.eng && this.eng.loadedBuffers && this.eng.loadedBuffers[id]) || null; },
  async ensure(ids) {
    if (!this.eng || !this.eng.ctx) return;
    const need = ids.filter(i => !this.buf(i) && this.alts(i).length);
    let bytes = 0;
    await Promise.all(need.map(async id => {
      for (const u of this.alts(id)) {
        try {
          const r = await fetch(u); if (!r.ok) continue;
          const ab = await r.arrayBuffer(); bytes += ab.byteLength;
          this.eng.loadedBuffers[id] = await this.eng.ctx.decodeAudioData(ab.slice(0));
          this.bufOwn.add(id); break;
        } catch (e) { /* следующий вариант */ }
      }
      if (!this.buf(id)) LOG('snd-miss', 'звук не найден: ' + id, [id], null, 'warn');
    }));
    if (bytes) LOADER.feed(bytes);
  },
  /* физика распространения: расстояние, окклюзия стенами, панорама от направления */
  spatial(pos, range) {
    if (!pos || !RT.cam) return { vol: 1, pan: 0, muffle: 0 };
    const c = RT.cam.position, dx = pos.x - c.x, dz = pos.z - c.z, dy = (pos.y || 0) - c.y;
    const dist = Math.sqrt(dx * dx + dz * dz + dy * dy);
    const R = range || 28;
    let vol = clamp(1 - dist / R, 0, 1); vol = vol * vol * (3 - 2 * vol);
    const yaw = RT.cam.rotation.y;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const right = { x: fz, z: -fx };
    const pan = dist > .01 ? clamp((dx * right.x + dz * right.z) / dist, -1, 1) * .85 : 0;
    const walls = NAV.wallsBetween(c, pos);
    const muffle = clamp(walls.w * .34 + walls.d * .22, 0, .85);
    vol *= (1 - muffle * .55);
    return { vol, pan, muffle, dist };
  },
  play(id, o) {
    if (!this.eng || !this.buf(id)) return null;
    o = o || {};
    let vol = o.vol == null ? 1 : o.vol, pan = o.pan || 0, muffle = 0;
    if (o.pos && o.space !== false) { const s = this.spatial(o.pos, o.range); vol *= s.vol; pan = s.pan; muffle = s.muffle; if (vol < .012) return null; }
    try {
      return this.eng.play(id, {
        type: o.music ? 'music' : 'effects', volume: clamp(vol, .0001, 2),
        loop: !!o.loop, pan, reverb: o.reverb === false ? 0 : clamp((o.reverb || 0) + muffle * .5 + ROOM.reverb, 0, 1),
        cutTo: o.cutTo, offset: o.offset || 0, normalize: false
      });
    } catch (e) { try { return this.eng.play(id, { type: o.music ? 'music' : 'effects', volume: clamp(vol, .0001, 2), loop: !!o.loop }); } catch (x) { return null; } }
  },
  loop(id, tag, o) { if (this.loops.has(tag)) return this.loops.get(tag); const h = this.play(id, Object.assign({}, o, { loop: true })); if (h) this.loops.set(tag, h); return h; },
  stopLoop(tag, f) { const h = this.loops.get(tag); if (h) { this.fade(h, .0001, f || .6); setTimeout(() => { try { this.eng.stop(h); } catch (e) {} }, (f || .6) * 1000 + 120); this.loops.delete(tag); } },
  fade(src, to, sec) { try { this.eng.fadeSrcGain(src, Math.max(.0001, to), sec); } catch (e) {} },
  setMusic(id, o) {
    if (this.musicId === id && this.music) return;
    this.stopMusic(.8);
    this.musicId = id; this.musicPos = 0;
    this.music = this.play(id, Object.assign({ music: true, loop: true, vol: .85, space: false }, o || {}));
    this.musicT0 = this.eng && this.eng.ctx ? this.eng.ctx.currentTime : 0;
    LOG('music', 'тема: ' + id, [id]);
  },
  stopMusic(f) { if (this.music) { this.fade(this.music, .0001, f || .8); const s = this.music; setTimeout(() => { try { this.eng.stop(s); } catch (e) {} }, (f || .8) * 1000 + 150); } this.music = null; this.musicId = null; },
  /* ПАУЗА: источник глохнет за 0.12 c, но реверб-хвост живёт ~2 c */
  pauseAll() {
    if (this.paused) return; this.paused = true;
    const eng = this.eng; if (!eng || !eng.ctx) return;
    if (this.music) {
      const b = this.buf(this.musicId);
      this.musicPos = b ? (this.musicPos + (eng.ctx.currentTime - this.musicT0)) % b.duration : 0;
      this.fade(this.music, .0001, .12);
      const s = this.music; setTimeout(() => { try { eng.stop(s); } catch (e) {} }, 2200);
      this.music = null;
    }
    for (const [tag, h] of [...this.loops]) { this.fade(h, .0001, .12); setTimeout(() => { try { eng.stop(h); } catch (e) {} }, 2200); this.loops.delete(tag); }
    LOG('audio-pause', 'пауза: эхо-хвост 2.2 c', ['AU.pauseAll()']);
  },
  resumeAll() {
    if (!this.paused) return; this.paused = false;
    if (this.musicId) { const id = this.musicId; this.music = this.play(id, { music: true, loop: true, vol: .85, space: false, offset: this.musicPos }); this.musicT0 = this.eng.ctx.currentTime; }
    ROOM.applyAmbience(true);
  },
  ui(id) { this.play(id, { vol: .6, space: false, reverb: 0 }); },
  step(kind, pos, run) { const set = kind === 'carpet' ? ['step_carpet_1', 'step_carpet_2'] : kind === 'wood' ? ['step_wood_1', 'step_wood_2'] : ['step_floor_1', 'step_floor_2', 'step_floor_3']; this.play(pick(set), { pos, vol: run ? .5 : .3, range: 16, space: false }); },
  thunder() { this.play('storm_' + rndI(1, 9), { vol: rnd(.55, .85), space: false, reverb: .8 }); },
  scary(pos) { this.play('scary_' + rndI(1, 11), { pos, vol: .8, range: 40, reverb: .6 }); },
  heart(strong) { this.play(strong ? 'heart_2' : 'heart_1', { vol: strong ? .55 : .32, space: false, reverb: .1 }); }
};

/* ═══════════════════════ 5. ТЕКСТУРЫ (интернет + процедурный фолбэк) ═══════════════════════ */
const TEX = {
  cache: {}, netBytes: 0,
  proc(name, size, painter) {
    const t = new B.DynamicTexture('px_' + name, { width: size, height: size }, RT.scene, true);
    const c = t.getContext(); painter(c, size); t.update(false);
    t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; return t;
  },
  noise(c, s, base, amp, grain) {
    c.fillStyle = base; c.fillRect(0, 0, s, s);
    const img = c.getImageData(0, 0, s, s), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amp; d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255); }
    c.putImageData(img, 0, 0);
    if (grain) for (let i = 0; i < grain; i++) { c.fillStyle = 'rgba(0,0,0,' + (Math.random() * .12) + ')'; c.fillRect(Math.random() * s, Math.random() * s, rnd(1, 3), rnd(1, 3)); }
  },
  make(name) {
    if (this.cache[name]) return this.cache[name];
    const S1 = 512; let t;
    if (name === 'wood') t = this.proc(name, S1, (c, s) => { this.noise(c, s, '#3a2a1c', 26, 900); for (let i = 0; i < 9; i++) { const y = i * s / 9; c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, y, s, 2); c.strokeStyle = 'rgba(90,64,40,.35)'; c.lineWidth = 1; for (let k = 0; k < 22; k++) { c.beginPath(); c.moveTo(0, y + rnd(3, s / 9)); c.bezierCurveTo(s * .3, y + rnd(2, s / 9), s * .6, y + rnd(2, s / 9), s, y + rnd(3, s / 9)); c.stroke(); } } });
    else if (name === 'wall') t = this.proc(name, S1, (c, s) => { this.noise(c, s, '#2b2620', 20, 1400); c.strokeStyle = 'rgba(20,16,12,.5)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(rnd(0, s), 0); c.lineTo(rnd(0, s), s); c.stroke(); } c.fillStyle = 'rgba(60,50,40,.25)'; for (let i = 0; i < 40; i++) c.fillRect(rnd(0, s), rnd(0, s), rnd(4, 26), rnd(4, 26)); });
    else if (name === 'brick') t = this.proc(name, S1, (c, s) => { this.noise(c, s, '#241d19', 18, 800); const bh = s / 10; for (let r = 0; r < 10; r++) for (let k = 0; k < 5; k++) { const off = (r % 2) * s / 10; c.fillStyle = 'rgba(' + rndI(48, 74) + ',' + rndI(34, 48) + ',' + rndI(28, 38) + ',1)'; c.fillRect(k * s / 5 + off + 2, r * bh + 2, s / 5 - 4, bh - 4); } });
    else if (name === 'tile') t = this.proc(name, S1, (c, s) => { const n = 8; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? '#1d1b18' : '#3b3833'; c.fillRect(x * s / n, y * s / n, s / n, s / n); } this.noiseOverlay(c, s); });
    else if (name === 'carpet') t = this.proc(name, S1, (c, s) => { this.noise(c, s, '#3a1414', 22, 2600); c.strokeStyle = 'rgba(120,90,50,.35)'; c.lineWidth = 6; c.strokeRect(24, 24, s - 48, s - 48); c.strokeRect(52, 52, s - 104, s - 104); });
    else if (name === 'stone') t = this.proc(name, S1, (c, s) => { this.noise(c, s, '#2a2a28', 24, 2000); for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(rnd(0, s), rnd(0, s), rnd(8, 34), rnd(6, 22), rnd(0, 3), 0, TAU); c.fill(); } });
    else if (name === 'metal') t = this.proc(name, 256, (c, s) => { this.noise(c, s, '#4a4a4e', 16, 400); c.strokeStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 60; i++) { c.beginPath(); c.moveTo(0, rnd(0, s)); c.lineTo(s, rnd(0, s)); c.stroke(); } });
    else if (name === 'fabric') t = this.proc(name, 256, (c, s) => this.noise(c, s, '#2e2a33', 18, 1800));
    else t = this.proc(name, 256, (c, s) => this.noise(c, s, '#33302c', 18, 900));
    this.cache[name] = t; return t;
  },
  noiseOverlay(c, s) { const img = c.getImageData(0, 0, s, s), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; } c.putImageData(img, 0, 0); },
  /* сетевые текстуры с bump/normal — «объём»; при отказе остаётся процедурная */
  async net(mat, key, uS, vS) {
    const pair = TEXNET[key]; if (!pair) return;
    try {
      const t = new B.Texture(pair[0], RT.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE,
        () => { t.uScale = uS; t.vScale = vS; mat.diffuseTexture = t; LOADER.feed(220000); },
        () => { LOG('tex-net-fail', key, [pair[0]], null, 'warn'); });
      t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
      if (pair[1]) {
        const n = new B.Texture(pair[1], RT.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE,
          () => { n.uScale = uS; n.vScale = vS; n.level = .75; mat.bumpTexture = n; LOADER.feed(180000); }, () => {});
        n.wrapU = n.wrapV = B.Texture.WRAP_ADDRESSMODE;
      }
    } catch (e) { LOG('tex-net', key, [], e, 'warn'); }
  }
};

/* ═══════════════════════ 6. МАТЕРИАЛЫ ═══════════════════════ */
const MAT = {
  m: {},
  std(name, tex, spec, tile) {
    const m = new B.StandardMaterial('m_' + name, RT.scene);
    m.diffuseTexture = TEX.make(tex); m.diffuseTexture.uScale = tile || 4; m.diffuseTexture.vScale = tile || 4;
    m.specularColor = new B.Color3(spec, spec, spec); m.specularPower = 48;
    m.ambientColor = new B.Color3(.22, .22, .24);
    m.maxSimultaneousLights = 6; m.freeze(); this.m[name] = m; return m;
  },
  flat(name, r, g, b, spec) {
    const m = new B.StandardMaterial('m_' + name, RT.scene);
    m.diffuseColor = new B.Color3(r, g, b); m.specularColor = new B.Color3(spec || .05, spec || .05, spec || .05);
    m.ambientColor = new B.Color3(.2, .2, .22); m.maxSimultaneousLights = 6; this.m[name] = m; return m;
  },
  emis(name, r, g, b) { const m = new B.StandardMaterial('m_' + name, RT.scene); m.diffuseColor = new B.Color3(0, 0, 0); m.emissiveColor = new B.Color3(r, g, b); m.specularColor = new B.Color3(0, 0, 0); m.disableLighting = true; this.m[name] = m; return m; },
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
    this.flat('dark', .07, .07, .08); this.flat('white', .62, .60, .56, .1);
    this.flat('gold', .62, .48, .16, .5); this.flat('glass', .3, .38, .42, .6);
    this.m.glass.alpha = .28; this.m.glass.backFaceCulling = false;
    this.flat('blood', .32, .04, .04); this.flat('voland', .04, .04, .05);
    this.emis('eye', 1, .25, .1); this.emis('flame', 1, .62, .22); this.emis('heart', .9, .12, .2);
    this.emis('key', .95, .78, .25); this.emis('coin', .95, .8, .25);
    // сетевые «объёмные» текстуры поверх процедурных
    TEX.net(this.m.floorWood, 'wood', 10, 10); TEX.net(this.m.brick, 'brick', 8, 8);
    TEX.net(this.m.tile, 'tile', 8, 8); TEX.net(this.m.stone, 'stone', 12, 12);
  }
};

/* ═══════════════════════ 7. КАРТА ОСОБНЯКА (метры, просторно) ═══════════════════════ */
const MAP = {
  rooms: [],
  add(r) { r.y = r.y || 0; r.always = !!r.always; this.rooms.push(r); return r; },
  build() {
    this.rooms = [];
    const A = (id, name, x, z, w, d, o) => this.add(Object.assign({ id, name, x, z, w, d, type: 'room' }, o || {}));
    // коридорное кольцо + крест (всегда открыты)
    A('corN', 'Северная галерея', -40.5, -28.5, 81, 4.5, { always: true, type: 'corridor', floor: 'wood' });
    A('corS', 'Южная галерея', -40.5, 24, 81, 4.5, { always: true, type: 'corridor', floor: 'wood' });
    A('corW', 'Западная галерея', -40.5, -24, 4.5, 48, { always: true, type: 'corridor', floor: 'wood' });
    A('corE', 'Восточная галерея', 36, -24, 4.5, 48, { always: true, type: 'corridor', floor: 'wood' });
    A('corM', 'Центральный коридор', -36, -2.25, 72, 4.5, { always: true, type: 'corridor', floor: 'carpet' });
    A('corV', 'Поперечный коридор', -2.25, -24, 4.5, 48, { always: true, type: 'corridor', floor: 'carpet' });
    // центр
    A('hall', 'Большой зал', -24, -24, 21.75, 21.75, { always: true, type: 'hall', floor: 'tile', grand: true });
    A('dining', 'Ресторан', 2.25, -24, 21.75, 21.75, { always: true, type: 'dining', floor: 'wood' });
    A('court', 'Внутренний двор', 2.25, 2.25, 21.75, 21.75, { always: true, type: 'stone', outdoor: true, floor: 'stone' });
    A('ballroom', 'Бальный зал', -24, 2.25, 21.75, 21.75, { type: 'hall', floor: 'wood', door: { side: 'n', at: .5 } });
    A('foyer', 'Фойе', -13.5, 28.5, 27, 13.5, { always: true, type: 'hall', floor: 'tile', exit: true });
    A('porch', 'Крыльцо', -13.5, 42, 27, 9, { always: true, type: 'stone', outdoor: true, noWall: ['s'], floor: 'stone' });
    // номера
    for (let i = 0; i < 6; i++) A('n' + (i + 1), 'Номер 10' + (i + 1), -40.5 + i * 13.5, -42, 13.5, 13.5, { door: { side: 's', at: .5 }, lux: i % 2 === 1 });
    for (let i = 0; i < 2; i++) A('s' + (i + 1), 'Номер 11' + (i + 1), -40.5 + i * 13.5, 28.5, 13.5, 13.5, { door: { side: 'n', at: .5 }, lux: i === 1 });
    for (let i = 0; i < 2; i++) A('s' + (i + 3), 'Номер 11' + (i + 3), 13.5 + i * 13.5, 28.5, 13.5, 13.5, { door: { side: 'n', at: .5 }, lux: i === 0 });
    for (let i = 0; i < 4; i++) A('w' + (i + 1), 'Номер 20' + (i + 1), -54, -24 + i * 12, 13.5, 12, { door: { side: 'e', at: .5 }, lux: i % 2 === 0 });
    for (let i = 0; i < 4; i++) A('e' + (i + 1), 'Номер 30' + (i + 1), 40.5, -24 + i * 12, 13.5, 12, { door: { side: 'w', at: .5 }, lux: i % 2 === 1 });
    // служебные
    A('library', 'Библиотека', -36, -24, 12, 10.5, { door: { side: 'e', at: .5 }, type: 'library' });
    A('office', 'Кабинет', -36, -13.5, 12, 11.25, { door: { side: 'e', at: .5 }, type: 'office' });
    A('kitchen', 'Кухня', 24, -24, 12, 10.5, { door: { side: 'w', at: .5 }, type: 'kitchen' });
    A('pantry', 'Кладовая', 24, -13.5, 12, 11.25, { door: { side: 'w', at: .5 }, type: 'store' });
    A('storage', 'Склад', -36, 12.75, 12, 11.25, { door: { side: 'w', at: .5 }, type: 'store' });
    A('t1', 'Уборная', -36, 2.25, 12, 10.5, { always: true, type: 'toilet', arch: ['w'], floor: 'tile' });
    A('t2', 'Уборная', 24, 12.75, 12, 11.25, { always: true, type: 'toilet', arch: ['w'], floor: 'tile' });
    A('terrace', 'Терраса', 24, 2.25, 12, 10.5, { always: true, type: 'stone', outdoor: true, arch: ['w'], floor: 'stone' });
    // 4-й этаж: мастерская над залом
    A('studio', 'Мастерская Воланда', -24, -24, 21.75, 21.75, { y: WALL_H, type: 'boss', boss: true, floor: 'wood', door: { side: 'e', at: .85, gate: 'k4f' } });
    return this.rooms;
  },
  room(id) { return this.rooms.find(r => r.id === id) || null; },
  doorRooms() { return this.rooms.filter(r => r.door && !r.boss); },
  at(x, z, y) {
    let best = null;
    for (const r of this.rooms) if (x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d && Math.abs((r.y || 0) - y) < 3) { if (!best || (r.y || 0) > (best.y || 0)) best = r; }
    return best;
  }
};

/* ─── связи между комнатами (рёбра со проёмами) ─── */
const ADJ = {
  edges: [], links: [],
  build() {
    this.edges = []; this.links = [];
    const R = MAP.rooms, eps = .05, opp = { n: 's', s: 'n', w: 'e', e: 'w' };
    const line = (r, side) => side === 'n' ? r.z : side === 's' ? r.z + r.d : side === 'w' ? r.x : r.x + r.w;
    const span = (r, side) => (side === 'n' || side === 's') ? [r.x, r.x + r.w] : [r.z, r.z + r.d];
    for (let i = 0; i < R.length; i++) {
      const a = R[i];
      for (const side of ['n', 's', 'w', 'e']) {
        if ((a.noWall || []).includes(side)) continue;
        const L = line(a, side), [t0, t1] = span(a, side);
        let nb = null, nside = null;
        for (let j = 0; j < R.length; j++) {
          if (i === j) continue; const b = R[j];
          if ((a.y || 0) !== (b.y || 0)) continue;
          const o = opp[side]; if (Math.abs(line(b, o) - L) > eps) continue;
          const [u0, u1] = span(b, o); const ov = Math.min(t1, u1) - Math.max(t0, u0);
          if (ov > .4) { nb = b; nside = o; break; }
        }
        if (nb && a.id > nb.id) continue;              // общее ребро строим один раз
        const opens = [];
        const push = (kind, at, width, room, gate) => {
          const c = t0 + (t1 - t0) * at, half = width / 2;
          opens.push({ kind, t0: Math.max(t0, c - half), t1: Math.min(t1, c + half), room, gate });
        };
        if (a.door && a.door.side === side) push('door', a.door.at, DOOR_W, a.id, a.door.gate);
        if (nb && nb.door && nb.door.side === nside) push('door', nb.door.at, DOOR_W, nb.id, nb.door.gate);
        if ((a.arch || []).includes(side)) push('arch', .5, ARCH_W, a.id);
        if (nb && (nb.arch || []).includes(nside)) push('arch', .5, ARCH_W, nb.id);
        if (!opens.length && nb && a.always && nb.always && a.type !== 'toilet' && nb.type !== 'toilet') push('open', .5, Math.min(t1 - t0, 6), null);
        if (!nb && !opens.length && !a.outdoor && !a.boss && Math.random() < .0) {}
        const e = { a: a.id, b: nb ? nb.id : null, side, line: L, t0, t1, opens, y: a.y || 0, outer: !nb };
        if (!nb && !a.outdoor && !a.boss && a.type !== 'corridor' && (t1 - t0) > 6 && WINDOWS.on(a, side)) WINDOWS.add(e);
        this.edges.push(e);
        for (const o of opens) if (o.kind !== 'window') this.links.push({ a: a.id, b: nb ? nb.id : null, kind: o.kind, door: o.room, gate: o.gate, edge: e, open: o });
      }
    }
    LOG('map', 'комнат: ' + R.length + ', рёбер: ' + this.edges.length + ', связей: ' + this.links.length, ['ADJ.build()']);
  },
  neighbors(id, pass) {
    const out = [];
    for (const l of this.links) {
      if (l.a !== id && l.b !== id) continue;
      const to = l.a === id ? l.b : l.a; if (!to) continue;
      if (l.kind === 'door' && !pass(l.door, l.gate)) continue;
      out.push(to);
    }
    return out;
  },
  reach(start, pass) { const seen = new Set([start]), q = [start]; while (q.length) { const c = q.shift(); for (const n of this.neighbors(c, pass)) if (!seen.has(n)) { seen.add(n); q.push(n); } } return seen; }
};
const WINDOWS = {
  on(r, side) { return (side === 'n' && r.z <= -40) || (side === 's' && r.z + r.d >= 42) || (side === 'w' && r.x <= -50) || (side === 'e' && r.x + r.w >= 50); },
  add(e) { const len = e.t1 - e.t0, n = Math.max(1, Math.floor(len / 7)); for (let i = 0; i < n; i++) { const c = e.t0 + len * (i + .5) / n; e.opens.push({ kind: 'window', t0: c - 1.5, t1: c + 1.5 }); } }
};

/* ═══════════════════════ 8. СЦЕНАРИЙ: КЛЮЧИ + ДОКАЗАТЕЛЬСТВО ПРОХОДИМОСТИ ═══════════════════════ */
const SCEN = {
  roles: {}, keyIn: {}, loot: {}, seed: 0, plan: [],
  containers() {
    const out = [];
    for (const r of MAP.rooms) for (const p of (r.props || [])) if (p.container) out.push({ cid: p.cid, room: r.id, kind: p.kind, ref: p });
    return out;
  },
  generate(seed) {
    const rng = mulberry32(seed), ids = MAP.doorRooms().map(r => r.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    const roles = {};
    const openN = 2, keyN = 15, sealed = ids.length - openN - keyN;
    ids.slice(0, openN).forEach(id => roles[id] = 'open');
    ids.slice(openN, openN + keyN).forEach(id => roles[id] = 'key');
    ids.slice(openN + keyN).forEach(id => roles[id] = 'sealed');
    const CS = this.containers(), byRoom = {};
    for (const c of CS) (byRoom[c.room] = byRoom[c.room] || []).push(c);
    const keyIn = {}, loot = {};
    const pass = id => roles[id] === 'open';
    let reach = ADJ.reach('foyer', pass);
    const freeIn = ids => { const pool = []; for (const id of ids) for (const c of (byRoom[id] || [])) if (!keyIn[c.cid]) pool.push(c); return pool; };
    // публичные ключи: ресторан/двор/уборные/коридоры — гарантированный старт
    const pubRooms = ['dining', 'court', 't1', 't2', 'hall', 'foyer', 'terrace'];
    let placed = 0;
    for (const rid of pubRooms) { const pool = freeIn([rid]); if (pool.length && placed < 3) { const c = pool[Math.floor(rng() * pool.length)]; keyIn[c.cid] = true; placed++; } }
    // цепочка: ключ от следующей двери лежит в уже доступной комнате
    const left = ids.filter(id => roles[id] === 'key');
    let keys = placed, guard = 0;
    while (left.length && guard++ < 200) {
      const avail = [...reach].filter(id => (byRoom[id] || []).length);
      let pool = freeIn(avail);
      if (!pool.length) pool = freeIn(pubRooms);
      if (!pool.length) break;
      const c = pool[Math.floor(rng() * pool.length)];
      keyIn[c.cid] = true; keys++;
      // «открываем» ближайшую закрытую дверь, граничащую с доступной зоной
      let opened = false;
      for (const l of ADJ.links) {
        if (l.kind !== 'door' || roles[l.door] !== 'key') continue;
        if (reach.has(l.a) || (l.b && reach.has(l.b))) {
          roles[l.door] = 'key'; const idx = left.indexOf(l.door); if (idx >= 0) left.splice(idx, 1);
          keys--; reach = ADJ.reach('foyer', id => roles[id] === 'open' || keyIn.__opened?.has(id));
          keyIn.__opened = keyIn.__opened || new Set(); keyIn.__opened.add(l.door);
          reach = ADJ.reach('foyer', id => roles[id] === 'open' || keyIn.__opened.has(id));
          opened = true; break;
        }
      }
      if (!opened) break;
    }
    delete keyIn.__opened;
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
  /* решатель: играем партию «за игрока» — Collect → Open → … → 15 → босс → выход */
  solve(sc) {
    const roles = sc.roles, keyIn = sc.keyIn, opened = new Set(), taken = new Set();
    const pass = (id, gate) => { if (gate === 'k4f') return opened.size >= 15 && has4f; return roles[id] === 'open' || opened.has(id); };
    let has4f = false, keys = 0, steps = 0, log = [];
    let reach = ADJ.reach('foyer', pass);
    const collect = () => { for (const rid of reach) for (const c of (MAP.room(rid).props || [])) if (c.container && keyIn[c.cid] && !taken.has(c.cid)) { taken.add(c.cid); keys++; log.push('key@' + c.cid); } };
    collect();
    if (!keys) return { ok: false, why: 'нет первого ключа' };
    while (steps++ < 300) {
      let progressed = false;
      for (const l of ADJ.links) {
        if (l.kind !== 'door' || l.gate) continue;
        if (roles[l.door] !== 'key' || opened.has(l.door)) continue;
        if ((reach.has(l.a) || (l.b && reach.has(l.b))) && keys > 0) {
          keys--; opened.add(l.door); log.push('open ' + l.door);
          reach = ADJ.reach('foyer', pass); collect(); progressed = true;
          if (opened.size >= 15) break;
        }
      }
      if (opened.size >= 15) { has4f = true; log.push('key4f'); reach = ADJ.reach('foyer', pass); break; }
      if (!progressed) break;
    }
    if (opened.size < 15) return { ok: false, why: 'цепочка оборвалась на ' + opened.size };
    if (!reach.has('studio')) return { ok: false, why: 'мастерская недостижима' };
    log.push('boss→exit');
    return { ok: true, log, doors: opened.size };
  },
  make(seed) {
    for (let i = 0; i < 48; i++) {
      const s = (seed + i * 7919) >>> 0, sc = this.generate(s), v = this.solve(sc);
      if (v.ok) { this.roles = sc.roles; this.keyIn = sc.keyIn; this.loot = sc.loot; this.seed = s; this.plan = v.log; LOG('scenario', 'проходимость доказана: seed=' + s + ', дверей=' + v.doors, v.log.slice(0, 60)); return sc; }
    }
    // аварийный, но всё равно проходимый расклад: все ключи в публичных комнатах
    const sc = this.generate(seed >>> 0);
    const pub = ['dining', 'court', 'hall', 'foyer', 't1', 't2'].flatMap(id => (MAP.room(id).props || []).filter(p => p.container));
    const keyDoors = Object.keys(sc.roles).filter(id => sc.roles[id] === 'key');
    for (const k of Object.keys(sc.keyIn)) delete sc.keyIn[k];
    keyDoors.forEach((d, i) => { const c = pub[i % pub.length]; sc.keyIn[c.cid] = true; sc.loot[c.cid] = { kind: 'key' }; });
    this.roles = sc.roles; this.keyIn = sc.keyIn; this.loot = sc.loot; this.seed = seed >>> 0;
    LOG('scenario', 'использован резервный расклад (все ключи в открытых зонах)', [], null, 'warn');
    return sc;
  }
};

/* ═══════════════════════ 9. ГЕОМЕТРИЯ / КОЛЛИЗИИ ═══════════════════════ */
const SOLIDS = [];
function solid(x0, z0, x1, z1, y0, y1, tag, ref) { const s = { x0, z0, x1, z1, y0, y1, tag, ref, on: true }; SOLIDS.push(s); return s; }
const GEO = {
  root: null,
  box(n, w, h, d, mat, x, y, z, parent) { const m = B.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, RT.scene); m.material = mat; m.position.set(x, y, z); m.parent = parent || this.root; m.receiveShadows = true; m.isPickable = false; return m; },
  cyl(n, h, dt, db, mat, x, y, z, parent, tess) { const m = B.MeshBuilder.CreateCylinder(n, { height: h, diameterTop: dt, diameterBottom: db, tessellation: tess || 14 }, RT.scene); m.material = mat; m.position.set(x, y, z); m.parent = parent || this.root; m.isPickable = false; return m; },
  sph(n, d, mat, x, y, z, parent) { const m = B.MeshBuilder.CreateSphere(n, { diameter: d, segments: 10 }, RT.scene); m.material = mat; m.position.set(x, y, z); m.parent = parent || this.root; m.isPickable = false; return m; },
  build() {
    this.root = new B.TransformNode('world', RT.scene);
    for (const r of MAP.rooms) this.room(r);
    for (const e of ADJ.edges) this.edge(e);
    this.stairs();
  },
  room(r) {
    const y = r.y || 0, fm = MAT.m[r.floor === 'carpet' ? 'carpet' : r.floor === 'tile' ? 'tile' : r.floor === 'stone' ? 'stone' : 'floorWood'];
    const f = this.box('f_' + r.id, r.w, .2, r.d, fm, r.x + r.w / 2, y - .1, r.z + r.d / 2);
    f.receiveShadows = true;
    if (!r.outdoor) {
      if (r.id === 'hall') { // потолок с проёмом под лестницу
        this.box('c1', r.w, .2, r.d - 6, MAT.m.wall, r.x + r.w / 2, y + WALL_H + .1, r.z + (r.d - 6) / 2);
        this.box('c2', r.w - 5, .2, 6, MAT.m.wall, r.x + 5 + (r.w - 5) / 2, y + WALL_H + .1, r.z + r.d - 3);
      } else this.box('c_' + r.id, r.w, .2, r.d, MAT.m.wall, r.x + r.w / 2, y + WALL_H + .1, r.z + r.d / 2);
    }
    r.props = []; r.lights = [];
    PROPS.furnish(r);
  },
  edge(e) {
    const horiz = e.side === 'n' || e.side === 's', y = e.y || 0;
    const mat = e.outer ? MAT.m.brick : MAT.m.wall;
    const ops = e.opens.slice().sort((a, b) => a.t0 - b.t0);
    const put = (t0, t1, y0, y1) => {
      if (t1 - t0 < .02 || y1 - y0 < .02) return;
      const len = t1 - t0, cx = (t0 + t1) / 2, cy = (y0 + y1) / 2;
      const m = horiz ? this.box('w', len, y1 - y0, WALL_T, mat, cx, y + cy, e.line)
                      : this.box('w', WALL_T, y1 - y0, len, mat, e.line, y + cy, cx);
      if (y0 < 1.9) solid(horiz ? t0 : e.line - WALL_T / 2, horiz ? e.line - WALL_T / 2 : t0,
                        horiz ? t1 : e.line + WALL_T / 2, horiz ? e.line + WALL_T / 2 : t1, y + y0, y + y1, 'wall');
      return m;
    };
    let cur = e.t0;
    for (const o of ops) {
      put(cur, o.t0, 0, WALL_H);
      if (o.kind === 'window') { put(o.t0, o.t1, 0, 1.2); put(o.t0, o.t1, 3.4, WALL_H); this.window(e, o, y); }
      else if (o.kind === 'door') { put(o.t0, o.t1, DOOR_H, WALL_H); DOORS.make(e, o, y); }
      else if (o.kind === 'arch') { put(o.t0, o.t1, ARCH_H, WALL_H); this.frame(e, o, y, ARCH_H); }
      else { /* open — прохода без стены */ }
      cur = o.t1;
    }
    put(cur, e.t1, 0, WALL_H);
  },
  frame(e, o, y, h) {
    const horiz = e.side === 'n' || e.side === 's', w = o.t1 - o.t0, cx = (o.t0 + o.t1) / 2;
    const jm = MAT.m.wood;
    if (horiz) { this.box('j', .16, h, WALL_T + .08, jm, o.t0 + .08, y + h / 2, e.line); this.box('j', .16, h, WALL_T + .08, jm, o.t1 - .08, y + h / 2, e.line); this.box('l', w, .18, WALL_T + .08, jm, cx, y + h - .09, e.line); }
    else { this.box('j', WALL_T + .08, h, .16, jm, e.line, y + h / 2, o.t0 + .08); this.box('j', WALL_T + .08, h, .16, jm, e.line, y + h / 2, o.t1 - .08); this.box('l', WALL_T + .08, .18, w, jm, e.line, y + h - .09, cx); }
  },
  window(e, o, y) {
    const horiz = e.side === 'n' || e.side === 's', w = o.t1 - o.t0, cx = (o.t0 + o.t1) / 2;
    const g = horiz ? this.box('glass', w - .2, 2.1, .06, MAT.m.glass, cx, y + 2.3, e.line) : this.box('glass', .06, 2.1, w - .2, MAT.m.glass, e.line, y + 2.3, cx);
    g.isPickable = false;
    this.frame(e, { t0: o.t0, t1: o.t1 }, y + 1.2, 2.2);
    const bar = horiz ? this.box('bar', .08, 2.1, .1, MAT.m.wood, cx, y + 2.3, e.line) : this.box('bar', .1, 2.1, .08, MAT.m.wood, e.line, y + 2.3, cx);
    WORLD.windows.push({ x: horiz ? cx : e.line, z: horiz ? e.line : cx, y: y + 2.3 });
  },
  stairs() {
    const x0 = -23.2, w = 3.2, z0 = -4.5, steps = 17, rise = WALL_H / steps, run = .95;
    for (let i = 0; i < steps; i++) {
      const z = z0 - i * run, y = rise * (i + 1);
      this.box('st', w, rise, run, MAT.m.wood, x0 + w / 2, y - rise / 2, z - run / 2);
      solid(x0, z - run, x0 + w, z, 0, y, 'step');
    }
    const land = this.box('land', w + 1.6, .25, 4.2, MAT.m.wood, x0 + w / 2, WALL_H - .12, z0 - steps * run - 2.1);
    solid(x0 - .8, z0 - steps * run - 4.2, x0 + w + .8, z0 - steps * run, 0, WALL_H, 'step');
    for (let i = 0; i < steps; i++) { const z = z0 - i * run, y = rise * (i + 1); this.cyl('rail', .9, .07, .07, MAT.m.metal, x0 + w + .1, y + .45, z - run / 2); }
    WORLD.stairTop = { x: x0 + w / 2, z: z0 - steps * run - 2.1, y: WALL_H };
  }
};

/* ─── двери: полотно на петлях, замок, коллизия только когда закрыта ─── */
const DOORS = {
  list: [],
  make(e, o, y) {
    const horiz = e.side === 'n' || e.side === 's', w = o.t1 - o.t0, cx = (o.t0 + o.t1) / 2;
    const room = MAP.room(o.room);
    const role = o.gate === 'k4f' ? 'gate' : (SCEN.roles[o.room] || 'open');
    const pivot = new B.TransformNode('hinge_' + o.room, RT.scene);
    pivot.parent = GEO.root;
    const hingeT = o.t0 + .08;
    pivot.position.set(horiz ? hingeT : e.line, y, horiz ? e.line : hingeT);
    const leaf = GEO.box('door_' + o.room, horiz ? w - .16 : .1, DOOR_H - .12, horiz ? .1 : w - .16, MAT.m.wood,
      horiz ? (w - .16) / 2 : 0, (DOOR_H - .12) / 2, horiz ? 0 : (w - .16) / 2, pivot);
    leaf.isPickable = true;
    const knob = GEO.sph('knob', .13, MAT.m.gold, horiz ? w - .4 : .09, 1.15, horiz ? .09 : w - .4, pivot);
    GEO.frame(e, o, y, DOOR_H);
    const s = solid(horiz ? o.t0 : e.line - .16, horiz ? e.line - .16 : o.t0,
                    horiz ? o.t1 : e.line + .16, horiz ? e.line + .16 : o.t1, y, y + DOOR_H, 'door', o.room);
    const d = { id: o.room, room, role, gate: o.gate || null, pivot, leaf, knob, solid: s, open: role === 'open', angle: 0, target: 0, horiz, cx, cz: e.line, y, locked: role === 'key' || role === 'sealed' || role === 'gate', x: horiz ? cx : e.line, z: horiz ? e.line : cx, sign: horiz ? (e.side === 'n' ? 1 : -1) : (e.side === 'w' ? -1 : 1) };
    if (d.open) { d.target = d.sign * 1.45; d.angle = d.target; pivot.rotation.y = d.angle; s.on = false; }
    if (role === 'sealed') { // наглухо: доски крест-накрест
      for (let i = 0; i < 3; i++) { const b = GEO.box('plank', horiz ? w : .08, .22, horiz ? .08 : w, MAT.m.wood, horiz ? cx : e.line + .12 * d.sign, y + 1 + i * 1.1, horiz ? e.line + .12 * d.sign : cx); b.rotation.y = horiz ? 0 : 0; b.rotation.z = (i % 2 ? .12 : -.12); }
    }
    leaf.metadata = { door: d }; knob.metadata = { door: d };
    this.list.push(d);
    return d;
  },
  byId(id) { return this.list.find(d => d.id === id) || null; },
  update(dt) {
    for (const d of this.list) {
      if (Math.abs(d.angle - d.target) > .001) {
        const k = clamp(dt * 3.4, 0, 1); d.angle = lerp(d.angle, d.target, k); d.pivot.rotation.y = d.angle;
        if (Math.abs(d.angle - d.target) < .05) { d.angle = d.target; d.pivot.rotation.y = d.angle; d.solid.on = !d.open; }
      }
    }
  },
  swing(d, open) {
    if (d.open === open) return;
    d.open = open; d.target = open ? d.sign * 1.45 : 0; d.solid.on = !open;
    AU.play(open ? 'door_open_1' : pick(['door_close_1', 'door_close_2']), { pos: { x: d.x, y: d.y + 1.5, z: d.z }, vol: .8, range: 30 });
    RT.later(() => VOLAND.hear(d.x, d.z, 20), 60);
    HAPT.door();
  },
  tryOpen(d) {
    if (d.role === 'sealed') { AU.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: { x: d.x, y: 1.5, z: d.z }, vol: .9 }); HUD.toast('Наглухо заколочено'); return false; }
    if (d.role === 'gate') {
      if (!QUEST.has4f) { AU.play('door_locked_1', { pos: { x: d.x, y: 1.5, z: d.z }, vol: .9 }); HUD.toast('Нужен ключ от мастерской'); return false; }
      AU.play('lock_open', { pos: { x: d.x, y: 1.5, z: d.z }, vol: .9 }); QUEST.has4f = false; PLAYER.keys--; this.swing(d, true); d.role = 'open'; d.locked = false; return true;
    }
    if (d.locked) {
      if (PLAYER.keys > 0) { PLAYER.keys--; d.locked = false; d.role = 'open'; AU.play(pick(['door_unlock_1', 'door_unlock_2', 'door_unlock_3']), { pos: { x: d.x, y: 1.5, z: d.z }, vol: .95 }); this.swing(d, true); QUEST.onDoorOpened(d); SAVE.write(); return true; }
      AU.play(pick(['door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4']), { pos: { x: d.x, y: 1.5, z: d.z }, vol: .9 }); HUD.toast('Заперто — нужен ключ'); HAPT.tap(); return false;
    }
    this.swing(d, !d.open); SAVE.write(); return true;
  }
};

/* ═══════════════════════ 10. МЕБЕЛЬ И ЛУТ-КОНТЕЙНЕРЫ ═══════════════════════ */
const PROPS = {
  cid: 0,
  furnish(r) {
    const rng = mulberry32((r.id.charCodeAt(0) * 7919 + r.id.length * 104729) >>> 0);
    const y = r.y || 0, cx = r.x + r.w / 2, cz = r.z + r.d / 2;
    const P = (kind, x, z, rot) => this.make(kind, r, x, y, z, rot || 0, rng);
    const wall = (kind, side, off, rot) => {
      const m = 1.1;
      if (side === 'n') return P(kind, r.x + r.w * off, r.z + m, 0);
      if (side === 's') return P(kind, r.x + r.w * off, r.z + r.d - m, Math.PI);
      if (side === 'w') return P(kind, r.x + m, r.z + r.d * off, Math.PI / 2);
      return P(kind, r.x + r.w - m, r.z + r.d * off, -Math.PI / 2);
    };
    if (r.type === 'corridor') {
      const horiz = r.w > r.d;
      for (let i = 1; i < 6; i++) { const t = i / 6; horiz ? P('sconce', r.x + r.w * t, r.z + .4) : P('sconce', r.x + .4, r.z + r.d * t); }
      for (let i = 1; i < 4; i++) { const t = i / 4; horiz ? P('painting', r.x + r.w * t, r.z + r.d - .25) : P('painting', r.x + r.w - .25, r.z + r.d * t); }
      if (r.w > 20) { P('chest', r.x + 3, cz); P('box', r.x + r.w - 3, cz); }
      return;
    }
    if (r.type === 'toilet') { wall('sink', 'n', .3); wall('toilet', 'n', .7); wall('mirror', 'n', .3); P('drawer', r.x + r.w - 1.4, r.z + r.d - 1.4); return; }
    if (r.id === 'hall') {
      for (const [dx, dz] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) P('column', cx + dx, cz + dz);
      P('chandelier', cx, cz); P('rug', cx, cz);
      wall('painting', 'n', .3); wall('painting', 'n', .7);
      P('bench', cx - 6, cz + 8); P('bench', cx + 6, cz + 8);
      P('chest', cx + 8.5, cz - 8.5); P('vaseT', cx - 8.5, cz - 8.5);
      return;
    }
    if (r.type === 'dining' || r.id === 'kitchen') {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = r.x + 4 + i * 6.5, z = r.z + 5 + j * 8; P('table', x, z); P('chair', x - 1.6, z); P('chair', x + 1.6, z); if ((i + j) % 2 === 0) P('vaseT', x, z); }
      wall('counter', 'n', .5); P('chest', r.x + r.w - 2, r.z + r.d - 2); P('box', r.x + 2, r.z + r.d - 2); P('chandelier', cx, cz);
      return;
    }
    if (r.type === 'store' || r.id === 'pantry') { for (let i = 0; i < 5; i++) P(pick(['crate', 'box', 'chest']), r.x + 2 + (i % 3) * 3.4, r.z + 2 + Math.floor(i / 3) * 3.6, rng() * TAU); wall('shelf', 'n', .5); return; }
    if (r.type === 'library' || r.type === 'office') { wall('shelf', 'n', .3); wall('shelf', 'n', .7); wall('shelf', 'w', .5); P('table', cx, cz); P('chair', cx, cz + 1.6); P('vaseT', cx, cz); P('lamp', cx + 1.2, cz - .6); P('chest', r.x + r.w - 1.6, r.z + r.d - 1.6); P('rug', cx, cz); return; }
    if (r.outdoor) { P('lampPost', r.x + 2.5, r.z + 2.5); P('bench', cx, r.z + r.d - 2); P('crate', r.x + r.w - 2.5, r.z + 2.5); P('box', r.x + r.w - 2.5, r.z + r.d - 2.5); for (let i = 0; i < 3; i++) P('plant', r.x + 2 + i * 4, r.z + r.d - 1.6); return; }
    if (r.id === 'foyer') { P('chandelier', cx, cz); P('rug', cx, cz + 2); wall('painting', 'w', .3); wall('painting', 'e', .3); P('bench', cx - 7, cz); P('chest', cx + 7, cz); P('plant', cx - 9, cz + 4); P('plant', cx + 9, cz + 4); return; }
    if (r.boss) { P('paintingBig', cx, r.z + .3); P('easel', cx - 4, cz); P('candles', cx + 4, cz); P('crate', r.x + 2, r.z + r.d - 2); P('mirror', r.x + r.w - .3, cz); P('rug', cx, cz); return; }
    if (r.id === 'ballroom') { P('chandelier', cx, cz); P('rug', cx, cz); for (let i = 0; i < 4; i++) P('column', r.x + 3 + (i % 2) * (r.w - 6), r.z + 3 + Math.floor(i / 2) * (r.d - 6)); P('chest', r.x + 2.2, r.z + 2.2); P('vaseT', r.x + r.w - 2.2, r.z + 2.2); return; }
    // номера
    wall('bed', 'w', .3); wall('wardrobe', 'n', .25); wall('drawer', 'n', .72);
    P('table', cx + 2, cz + 1); P('chair', cx + 2, cz + 2.6); P('lamp', cx + 2.8, cz + .6);
    P('rug', cx, cz + 1); wall('painting', 'e', .5);
    P(r.lux ? 'chest' : 'box', r.x + r.w - 1.8, r.z + r.d - 1.8);
    if (r.lux) { P('vaseT', cx + 2, cz + 1); P('mirror', r.x + r.w - .3, cz - 2); }
    if (rng() < .35) P('radio', cx - 3, cz - 3);
    if (rng() < .25) P('gramophone', cx - 3.4, cz + 3);
  },
  make(kind, r, x, y, z, rot, rng) {
    const root = new B.TransformNode('p_' + kind + '_' + (this.cid), RT.scene); root.parent = GEO.root;
    root.position.set(x, y, z); root.rotation.y = rot;
    const p = { kind, root, cid: r.id + ':' + kind + ':' + (this.cid++), room: r.id, container: false, opened: false, loot: null, anim: 0, animT: 0, parts: {}, solids: [], x, y, z };
    const M = MAT.m, add = (m, sx, sy, sz) => { if (sx) p.solids.push(solid(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, y, y + sy, 'prop', p)); return m; };
    switch (kind) {
      case 'bed': { add(GEO.box('bed', 2.1, .5, 3.1, M.wood, 0, .25, 0, root), 2.1, .6, 3.1); GEO.box('mat', 1.95, .28, 2.95, M.fabric, 0, .62, 0, root); GEO.box('pillow', 1.4, .18, .6, M.white, 0, .82, -1.1, root); GEO.box('head', 2.1, 1.1, .16, M.wood, 0, .8, -1.55, root); break; }
      case 'wardrobe': { add(GEO.box('w', 1.8, 2.6, .8, M.wood, 0, 1.3, 0, root), 1.8, 2.6, .8);
        const hinge = new B.TransformNode('wh', RT.scene); hinge.parent = root; hinge.position.set(-.88, 1.3, -.42);
        p.parts.door = hinge; GEO.box('wd', .86, 2.4, .07, M.wood, .43, 0, 0, hinge); GEO.sph('wk', .1, M.gold, .78, 0, -.06, hinge);
        p.container = true; p.openAngle = -1.7; break; }
      case 'drawer': { add(GEO.box('d', 1.3, 1.1, .65, M.wood, 0, .55, 0, root), 1.3, 1.1, .65);
        const dr = GEO.box('dr', 1.15, .34, .6, M.wood, 0, .78, 0, root); p.parts.drawer = dr; GEO.sph('k', .09, M.gold, 0, .78, -.33, root);
        p.container = true; break; }
      case 'chest': { add(GEO.box('c', 1.5, .85, .9, M.wood, 0, .42, 0, root), 1.5, .9, .9);
        const lid = new B.TransformNode('cl', RT.scene); lid.parent = root; lid.position.set(0, .85, -.45);
        p.parts.lid = lid; GEO.box('lid', 1.5, .16, .9, M.wood, 0, .08, .45, lid); GEO.box('lock', .2, .22, .1, M.gold, 0, .7, -.46, root);
        p.container = true; p.openAngle = -1.5; break; }
      case 'box': case 'crate': { const w = kind === 'crate' ? 1.15 : .95; add(GEO.box('b', w, w * .8, w, M.wood, 0, w * .4, 0, root), w, w * .8, w);
        const lid = new B.TransformNode('bl', RT.scene); lid.parent = root; lid.position.set(0, w * .8, -w / 2);
        p.parts.lid = lid; GEO.box('lid', w, .1, w, M.wood, 0, .05, w / 2, lid); p.container = true; p.openAngle = -1.9; break; }
      case 'vase': case 'vaseT': { const base = kind === 'vaseT' ? .95 : 0;
        if (base) { GEO.box('vt', .8, .9, .8, M.wood, 0, .45, 0, root); }
        const v = GEO.cyl('vase', .62, .28, .46, M.white, 0, base + .31, 0, root); p.parts.vase = v; p.base = base;
        p.container = true; p.wobble = true; break; }
      case 'table': { add(GEO.box('t', 2.2, .12, 1.3, M.wood, 0, .95, 0, root), 2.2, 1.0, 1.3);
        for (const [dx, dz] of [[-1, -.55], [1, -.55], [-1, .55], [1, .55]]) GEO.box('leg', .12, .9, .12, M.wood, dx, .45, dz, root); break; }
      case 'chair': { GEO.box('s', .6, .1, .6, M.wood, 0, .55, 0, root); GEO.box('b', .6, .8, .1, M.wood, 0, .95, -.28, root); for (const [dx, dz] of [[-.24, -.24], [.24, -.24], [-.24, .24], [.24, .24]]) GEO.box('l', .08, .55, .08, M.wood, dx, .27, dz, root); solid(x - .3, z - .3, x + .3, z + .3, y, y + .6, 'prop', p); break; }
      case 'shelf': { add(GEO.box('sh', 2.4, 2.8, .5, M.wood, 0, 1.4, 0, root), 2.4, 2.8, .5); for (let i = 0; i < 4; i++) for (let k = 0; k < 7; k++) GEO.box('bk', .16, .38, .3, MAT.m[['blood', 'fabric', 'wood'][k % 3]], -1 + k * .3, .5 + i * .65, .05, root); break; }
      case 'counter': { add(GEO.box('cn', 4.5, 1.1, .9, M.wood, 0, .55, 0, root), 4.5, 1.1, .9); GEO.box('top', 4.6, .1, 1, M.stone, 0, 1.15, 0, root); break; }
      case 'column': { add(GEO.cyl('col', WALL_H, .9, 1.05, M.stone, 0, WALL_H / 2, 0, root, 18), 1.05, WALL_H, 1.05); GEO.box('cap', 1.3, .3, 1.3, M.stone, 0, WALL_H - .15, 0, root); break; }
      case 'chandelier': { const g = GEO.cyl('ch', .5, 1.6, 1.2, M.gold, 0, WALL_H - .9, 0, root, 12); GEO.cyl('rod', .9, .06, .06, M.metal, 0, WALL_H - .35, 0, root);
        const l = new B.PointLight('chl', new B.Vector3(x, y + WALL_H - 1.2, z), RT.scene); l.diffuse = new B.Color3(1, .78, .45); l.intensity = .55; l.range = 22; r.lights.push(l);
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; GEO.sph('candle', .16, M.flame, Math.cos(a) * .7, WALL_H - .7, Math.sin(a) * .7, root); } p.parts.light = l; p.flicker = 1; break; }
      case 'sconce': { GEO.box('sc', .22, .5, .18, M.gold, 0, 2.5, 0, root); const f = GEO.sph('fl', .16, M.flame, 0, 2.8, -.05, root);
        const l = new B.PointLight('scl', new B.Vector3(x, y + 2.8, z), RT.scene); l.diffuse = new B.Color3(1, .62, .3); l.intensity = .32; l.range = 11; r.lights.push(l); p.parts.light = l; p.parts.flame = f; p.flicker = 1; break; }
      case 'lamp': { GEO.cyl('st', 1.2, .07, .12, M.metal, 0, .6, 0, root); const shade = GEO.cyl('shade', .4, .35, .55, M.fabric, 0, 1.35, 0, root);
        const l = new B.PointLight('lmp', new B.Vector3(x, y + 1.3, z), RT.scene); l.diffuse = new B.Color3(1, .8, .55); l.intensity = .3; l.range = 9; r.lights.push(l); p.parts.light = l; p.flicker = 1; break; }
      case 'lampPost': { GEO.cyl('p', 4.2, .16, .22, M.metal, 0, 2.1, 0, root); GEO.sph('gl', .5, M.flame, 0, 4.3, 0, root);
        const l = new B.PointLight('lp', new B.Vector3(x, y + 4.3, z), RT.scene); l.diffuse = new B.Color3(.8, .85, 1); l.intensity = .5; l.range = 20; r.lights.push(l); p.parts.light = l; p.flicker = 1; break; }
      case 'candles': { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; GEO.cyl('cd', .35, .09, .09, M.white, Math.cos(a) * .5, .18, Math.sin(a) * .5, root); GEO.sph('fl', .1, M.flame, Math.cos(a) * .5, .4, Math.sin(a) * .5, root); }
        const l = new B.PointLight('cds', new B.Vector3(x, y + .6, z), RT.scene); l.diffuse = new B.Color3(1, .6, .3); l.intensity = .35; l.range = 8; r.lights.push(l); p.parts.light = l; p.flicker = 1; break; }
      case 'painting': case 'paintingBig': { const w = kind === 'paintingBig' ? 4.2 : 1.6, h = kind === 'paintingBig' ? 3 : 1.2;
        GEO.box('fr', w, h, .1, M.gold, 0, 2.2, 0, root); const cv = GEO.box('cv', w - .16, h - .16, .04, M.dark, 0, 2.2, -.07, root);
        if (kind === 'paintingBig') { p.parts.painting = cv; WORLD.bigPainting = p; } break; }
      case 'mirror': { GEO.box('mr', 1.2, 2, .08, M.gold, 0, 1.9, 0, root); GEO.box('mg', 1.05, 1.85, .04, M.glass, 0, 1.9, -.06, root); break; }
      case 'rug': { GEO.box('rug', 4.5, .04, 3.2, M.carpet, 0, .02, 0, root); break; }
      case 'bench': { add(GEO.box('bn', 2.2, .12, .6, M.wood, 0, .5, 0, root), 2.2, .6, .6); for (const dx of [-.9, .9]) GEO.box('bl', .14, .5, .5, M.wood, dx, .25, 0, root); break; }
      case 'plant': { GEO.cyl('pot', .5, .5, .38, M.brick, 0, .25, 0, root); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; const lf = GEO.box('leaf', .1, 1.1, .35, MAT.m.fabric, Math.cos(a) * .18, .95, Math.sin(a) * .18, root); lf.rotation.z = Math.cos(a) * .35; lf.rotation.x = Math.sin(a) * .35; } break; }
      case 'sink': { GEO.box('sn', .8, .85, .55, M.white, 0, .42, 0, root); GEO.cyl('tp', .2, .05, .05, M.metal, 0, 1, .1, root); solid(x - .4, z - .3, x + .4, z + .3, y, y + .9, 'prop', p); break; }
      case 'toilet': { GEO.box('tl', .55, .5, .7, M.white, 0, .25, 0, root); GEO.box('tnk', .55, .6, .25, M.white, 0, .7, -.3, root); solid(x - .3, z - .35, x + .3, z + .35, y, y + .6, 'prop', p); break; }
      case 'radio': { GEO.box('rd', .6, .4, .3, M.wood, 0, .9, 0, root); GEO.box('sp', .3, .25, .04, M.dark, -.1, .9, -.16, root); p.parts.radio = 1; break; }
      case 'gramophone': { GEO.box('gr', .5, .25, .5, M.wood, 0, .95, 0, root); GEO.cyl('horn', .6, .55, .1, M.gold, 0, 1.4, .1, root, 12); p.parts.gram = 1; break; }
      case 'easel': { GEO.box('ea', 1.4, 1.8, .08, M.wood, 0, 1.4, 0, root); for (const dx of [-.5, .5]) { const l = GEO.box('el', .08, 1.9, .08, M.wood, dx, .95, .2, root); l.rotation.x = .18; } break; }
      default: GEO.box('x', .8, .8, .8, M.wood, 0, .4, 0, root);
    }
    if (p.container) { p.loot = SCEN.loot[p.cid] || { kind: 'none' }; p.hasKey = !!SCEN.keyIn[p.cid]; if (p.hasKey) p.loot = { kind: 'key' }; }
    r.props.push(p); WORLD.props.push(p);
    return p;
  },
  inspect(p) {
    if (!p.container || p.opened) { if (p.container && p.opened) HUD.toast('Пусто'); return; }
    p.opened = true; p.animT = 0; p.anim = 1;
    AU.play(p.kind === 'vase' || p.kind === 'vaseT' ? pick(['break_1', 'fall']) : pick(['fall', 'crash']), { pos: { x: p.x, y: p.y + .8, z: p.z }, vol: .5, range: 14 });
    VOLAND.hear(p.x, p.z, 9); HAPT.action();
    const l = p.loot || { kind: 'none' };
    RT.later(() => {
      if (l.kind === 'key') { WORLD.spawnPickup('key', 1, p.x, p.y + (p.base || .9) + .35, p.z); AU.play('key_appear', { pos: { x: p.x, y: p.y + 1, z: p.z }, vol: .8 }); }
      else if (l.kind === 'coin') { WORLD.spawnPickup('coin', Math.min(14, Math.ceil(l.n / 8)), p.x, p.y + 1, p.z, l.n); }
      else if (l.kind === 'heart') { WORLD.spawnPickup('heart', l.n, p.x, p.y + 1.1, p.z); AU.play('heart_appear', { pos: { x: p.x, y: p.y + 1, z: p.z }, vol: .8 }); }
      else HUD.toast('Пусто');
      SAVE.write();
    }, 420);
    SAVE.write();
  },
  update(dt) {
    for (const p of WORLD.props) {
      if (p.anim > 0) {
        p.animT += dt; const k = clamp(p.animT / .6, 0, 1), e = 1 - Math.pow(1 - k, 3);
        if (p.parts.door) p.parts.door.rotation.y = p.openAngle * e;
        if (p.parts.lid) p.parts.lid.rotation.x = p.openAngle * e;
        if (p.parts.drawer) p.parts.drawer.position.z = -.55 * e;
        if (p.wobble && p.parts.vase) { p.parts.vase.rotation.z = Math.sin(p.animT * 26) * .22 * (1 - e); if (k >= 1) { p.parts.vase.rotation.z = 1.35; p.parts.vase.position.y = (p.base || 0) + .18; } }
        if (k >= 1) p.anim = 0;
      }
      if (p.flicker && p.parts.light) {
        const f = .82 + Math.sin(RT.time * (7 + p.cid.length) + p.x) * .08 + (Math.random() < .012 ? -.45 : 0);
        p.parts.light.intensity = p.baseI == null ? (p.baseI = p.parts.light.intensity, p.baseI * f) : p.baseI * f;
        if (p.parts.flame) { const s = .85 + Math.random() * .3; p.parts.flame.scaling.set(s, s * 1.2, s); }
      }
    }
  }
};

/* ═══════════════════════ 11. МИР: свет, пыль, pickups, физика тел ═══════════════════════ */
const WORLD = {
  props: [], windows: [], pickups: [], bodies: [], projectiles: [], dust: null, flash: null, flashModel: null,
  stairTop: null, bigPainting: null, ambient: null, moon: null, lightningT: 0,
  buildLights() {
    this.ambient = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), RT.scene);
    this.ambient.intensity = .10; this.ambient.diffuse = new B.Color3(.35, .38, .5); this.ambient.groundColor = new B.Color3(.03, .03, .04);
    this.moon = new B.DirectionalLight('moon', new B.Vector3(-.4, -1, .3), RT.scene);
    this.moon.intensity = .10; this.moon.diffuse = new B.Color3(.45, .55, .85);
    // ФОНАРИК: физический spot + cookie-текстура пятна + мягкие тени
    const f = new B.SpotLight('flash', new B.Vector3(.22, -.16, .1), new B.Vector3(0, 0, 1), .62, 12, RT.scene);
    f.diffuse = new B.Color3(1, .95, .86); f.specular = new B.Color3(.5, .48, .42);
    f.intensity = 2.4; f.range = 34; f.innerAngle = .26; f.exponent = 2.2;
    f.parent = RT.cam; this.flash = f;
    const cookie = TEX.proc('cookie', 256, (c, s) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, s, s);
      const g = c.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
      g.addColorStop(0, '#ffffff'); g.addColorStop(.35, '#f2f0ea'); g.addColorStop(.62, '#8a8880'); g.addColorStop(.85, '#26261f'); g.addColorStop(1, '#000000');
      c.fillStyle = g; c.beginPath(); c.arc(s / 2, s / 2, s / 2, 0, TAU); c.fill();
      c.globalAlpha = .16; c.strokeStyle = '#000';
      for (let i = 1; i < 5; i++) { c.lineWidth = 3; c.beginPath(); c.arc(s / 2, s / 2, i * s / 11, 0, TAU); c.stroke(); }
      c.globalAlpha = 1;
    });
    try { f.projectionTexture = cookie; f.projectionTextureLightNear = .4; f.projectionTextureLightFar = 34; } catch (e) {}
    if (RT.q.shadow > 0) {
      const sg = new B.ShadowGenerator(RT.q.shadow, f); sg.useBlurExponentialShadowMap = true; sg.blurKernel = 24; sg.darkness = .35; sg.bias = .008;
      this.shadow = sg;
      for (const p of this.props) p.root.getChildMeshes().forEach(m => { if (m.getTotalVertices() < 900) sg.addShadowCaster(m); });
    }
    this.buildFlashModel();
  },
  buildFlashModel() {
    const g = new B.TransformNode('flashModel', RT.scene); g.parent = RT.cam; g.position.set(.30, -.26, .55);
    const body = GEO.cyl('fb', .30, .055, .062, MAT.m.metal, 0, 0, 0, g, 16); body.rotation.x = Math.PI / 2;
    const head = GEO.cyl('fh', .09, .085, .062, MAT.m.metal, 0, 0, .18, g, 16); head.rotation.x = Math.PI / 2;
    const lens = GEO.cyl('fl', .012, .078, .078, MAT.m.emis('lens', .9, .86, .7), 0, 0, .225, g, 16); lens.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const r = GEO.cyl('ring', .012, .066, .066, MAT.m.dark, 0, 0, -.06 + i * .05, g, 12); r.rotation.x = Math.PI / 2; }
    g.getChildMeshes().forEach(m => { m.isPickable = false; m.renderingGroupId = 1; });
    this.flashModel = g;
  },
  buildDust() {
    const ps = new B.ParticleSystem('dust', RT.isMobile ? 700 : 1800, RT.scene);
    ps.particleTexture = TEX.proc('dustTex', 32, (c, s) => { const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,250,235,.9)'); g.addColorStop(1, 'rgba(255,250,235,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s); });
    ps.emitter = RT.cam; ps.minEmitBox = new B.Vector3(-7, -1.5, -7); ps.maxEmitBox = new B.Vector3(7, 2.5, 7);
    ps.color1 = new B.Color4(1, .96, .86, .30); ps.color2 = new B.Color4(.8, .82, .9, .16); ps.colorDead = new B.Color4(0, 0, 0, 0);
    ps.minSize = .012; ps.maxSize = .045; ps.minLifeTime = 4; ps.maxLifeTime = 11;
    ps.emitRate = RT.isMobile ? 90 : 220; ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    ps.gravity = new B.Vector3(0, -.012, 0);
    ps.direction1 = new B.Vector3(-.05, .02, -.05); ps.direction2 = new B.Vector3(.05, .06, .05);
    ps.minAngularSpeed = 0; ps.maxAngularSpeed = 1.2; ps.start(); this.dust = ps;
  },
  spawnPickup(kind, n, x, y, z, total) {
    const cnt = kind === 'coin' ? n : 1;
    let per = kind === 'coin' ? Math.max(1, Math.round((total || n) / cnt)) : n;
    for (let i = 0; i < cnt; i++) {
      let m;
      if (kind === 'coin') { m = GEO.cyl('coin', .035, .17, .17, MAT.m.coin, x, y, z, GEO.root, 12); m.rotation.x = Math.PI / 2; }
      else if (kind === 'heart') { m = GEO.sph('heart', .3, MAT.m.heart, x, y, z, GEO.root); const s2 = GEO.sph('h2', .22, MAT.m.heart, .12, .06, 0, m); }
      else { m = GEO.box('key', .34, .07, .1, MAT.m.key, x, y, z, GEO.root); GEO.cyl('kr', .05, .16, .16, MAT.m.key, -.2, 0, 0, m, 10).rotation.z = Math.PI / 2; }
      m.isPickable = false;
      this.pickups.push({ kind, n: per, mesh: m, x, y, z, vx: rnd(-1.4, 1.4), vy: rnd(1.6, 3.2), vz: rnd(-1.4, 1.4), spin: rnd(1, 4), rest: false, t: 0 });
    }
  },
  updatePickups(dt) {
    const c = RT.cam.position;
    for (const p of this.pickups) {
      if (p.dead) continue;
      p.t += dt;
      if (!p.rest) {
        p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const g = NAV.groundAt(p.x, p.z, p.y + .4) + (p.kind === 'coin' ? .02 : .16);
        if (p.y <= g) { p.y = g; p.vy = -p.vy * .34; p.vx *= .6; p.vz *= .6; if (Math.abs(p.vy) < .5) { p.rest = true; p.vy = 0; if (p.kind === 'coin') AU.play('coin', { pos: p, vol: .35, range: 10 }); } }
        p.mesh.rotation.y += p.spin * dt; p.mesh.rotation.z += p.spin * .5 * dt;
      } else if (p.kind !== 'coin') { p.mesh.rotation.y += dt * 1.6; p.y = g0(p) + Math.sin(p.t * 2) * .06; }
      p.mesh.position.set(p.x, p.y, p.z);
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < 1.5 && Math.abs(p.y - (c.y - EYE)) < 2.4) this.take(p);
    }
    function g0(p) { return NAV.groundAt(p.x, p.z, p.y + .4) + .3; }
  },
  take(p) {
    p.dead = true; try { p.mesh.dispose(); } catch (e) {}
    if (p.kind === 'coin') { PLAYER.coins += p.n; AU.play('coin', { vol: .5, space: false }); HUD.pop('+' + p.n); }
    else if (p.kind === 'heart') { PLAYER.hearts.push(p.n); AU.play(pick(['key_take_1', 'key_take_2']), { vol: .6, space: false }); HUD.pop('Сердце +' + p.n); }
    else { PLAYER.keys++; AU.play(pick(['key_take_1', 'key_take_2']), { vol: .8, space: false }); HUD.pop('Ключ'); HAPT.action(); }
    SAVE.write();
  },
  /* оптимизация: скрываем дальнее, но НИКОГДА не удаляем и не сбрасываем состояние */
  cull() {
    const c = RT.cam.position, R = RT.q.cull;
    for (const p of this.props) {
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      const vis = d < R && Math.abs((p.y || 0) - (c.y - EYE)) < 9;
      if (p.root.isEnabled() !== vis) p.root.setEnabled(vis);
    }
    for (const r of MAP.rooms) for (const l of r.lights) { const d = Math.hypot(l.position.x - c.x, l.position.z - c.z); l.setEnabled(d < R * .8); }
  },
  lightning() {
    this.lightningT = .42;
    AU.thunder(); HAPT.thunder();
    if (this.moon) this.moon.intensity = 1.5;
  },
  updateLights(dt) {
    if (this.lightningT > 0) {
      this.lightningT -= dt;
      const k = clamp(this.lightningT / .42, 0, 1);
      this.moon.intensity = .1 + (Math.random() < .5 ? 1.6 : .4) * k;
      if (this.lightningT <= 0) this.moon.intensity = .1;
    }
  }
};

/* ═══════════════════════ 12. НАВИГАЦИЯ / КОЛЛИЗИИ ═══════════════════════ */
const NAV = {
  groundAt(x, z, py) {
    let g = -50; const r = MAP.at(x, z, py);
    if (r) g = r.y || 0;
    for (const s of SOLIDS) {
      if (!s.on || s.tag !== 'step') continue;
      if (x > s.x0 - .05 && x < s.x1 + .05 && z > s.z0 - .05 && z < s.z1 + .05 && s.y1 <= py + STEP_UP && s.y1 > g) g = s.y1;
    }
    return g;
  },
  blocked(x, z, py, r) {
    const lo = py + .30, hi = py + 1.65;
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
    return { x, z, hitX: Math.abs(x - (px + dx)) > 1e-4, hitZ: Math.abs(z - (pz + dz)) > 1e-4 };
  },
  wallsBetween(a, b) {
    let w = 0, d = 0;
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < .01) return { w: 0, d: 0 };
    for (const s of SOLIDS) {
      if (!s.on || (s.tag !== 'wall' && s.tag !== 'door')) continue;
      if (s.y0 > Math.max(a.y, b.y) || s.y1 < Math.min(a.y, b.y) - 1) continue;
      if (this.segBox(a.x, a.z, b.x, b.z, s)) { if (s.tag === 'door') d++; else w++; if (w + d > 6) break; }
    }
    return { w, d };
  },
  segBox(x0, z0, x1, z1, s) {
    let t0 = 0, t1 = 1; const dx = x1 - x0, dz = z1 - z0;
    const p = [-dx, dx, -dz, dz], q = [x0 - s.x0, s.x1 - x0, z0 - s.z0, s.z1 - z0];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-9) { if (q[i] < 0) return false; }
      else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
    }
    return true;
  },
  los(a, b) { const w = this.wallsBetween(a, b); return w.w === 0 && w.d === 0; },
  roomOf(pos) { return MAP.at(pos.x, pos.z, pos.y - EYE + .2); }
};

/* ═══════════════════════ 13. КОМНАТНАЯ АКУСТИКА ═══════════════════════ */
const ROOM = {
  cur: null, reverb: .25, ambTimer: 0, scaryTimer: rnd(8, 15), thunderTimer: rnd(30, 50),
  update(dt) {
    const r = NAV.roomOf(RT.cam.position);
    if (r !== this.cur) { this.cur = r; this.applyAmbience(true); LOG('room', 'комната: ' + (r ? r.name || r.id : '—'), [], null, 'debug'); }
    const area = r ? r.w * r.d : 100;
    this.reverb = clamp(.12 + area / 900 + (r && r.type === 'corridor' ? .18 : 0), .1, .85);
    this.thunderTimer -= dt; if (this.thunderTimer <= 0) { this.thunderTimer = rnd(30, 50); WORLD.lightning(); }
    this.scaryTimer -= dt;
    if (this.scaryTimer <= 0) { this.scaryTimer = rnd(8, 15) / RT.D.scare; const p = RT.cam.position; AU.scary({ x: p.x + rnd(-14, 14), y: p.y, z: p.z + rnd(-14, 14) }); if (Math.random() < .35) VOLAND.scare(); }
    this.ambTimer -= dt; if (this.ambTimer <= 0) { this.ambTimer = 6; this.applyAmbience(false); }
  },
  applyAmbience(force) {
    const r = this.cur; if (!r || AU.paused) return;
    if (r.outdoor) { AU.loop('wind_' + rndI(1, 4), 'wind', { vol: .28, space: false, reverb: .2 }); AU.stopLoop('hall', 1.2); }
    else if (r.type === 'hall' || r.type === 'corridor') { AU.loop('wind_hall_' + rndI(1, 4), 'hall', { vol: .22, space: false, reverb: .6 }); AU.stopLoop('wind', 1.2); }
    else { AU.stopLoop('wind', 1.5); AU.stopLoop('hall', 1.5); }
  }
};

/* ═══════════════════════ 14. ИГРОК ═══════════════════════ */
const PLAYER = {
  x: 0, y: 0, z: 36, vy: 0, yaw: Math.PI, pitch: 0, keys: 0, coins: 0, hearts: [],
  hp: 100, maxHp: 100, fear: 0, crouch: false, run: false, stamina: 1, bob: 0, step: 0,
  speed: 0, lastPos: null, hurtT: 0, dead: false, flashOn: true, flashCharge: 0, flashCd: 0, swayX: 0, swayY: 0,
  init() {
    const f = MAP.room('foyer');
    this.x = f.x + f.w / 2; this.z = f.z + f.d - 3; this.y = 0; this.yaw = Math.PI;
    this.maxHp = RT.D.hp; this.hp = this.maxHp; this.keys = 0; this.coins = 0; this.hearts = [];
    this.lastPos = { x: this.x, z: this.z };
    RT.cam.position.set(this.x, this.y + EYE, this.z);
  },
  update(dt) {
    if (this.dead) { this.deathAnim(dt); return; }
    const I = INPUT;
    // взгляд
    this.yaw += I.lookX * dt * 2.4; this.pitch = clamp(this.pitch + I.lookY * dt * 2.0, -1.25, 1.25);
    I.lookX *= .0; I.lookY *= .0;
    // желаемое направление
    let mx = I.mx, mz = I.mz; const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }
    this.run = I.run && this.stamina > .05 && !this.crouch && mag > .1;
    const base = this.crouch ? 1.5 : this.run ? 5.4 : 2.9;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const dx = (fx * mz + rx * mx) * base * dt, dz = (fz * mz + rz * mx) * base * dt;
    const res = NAV.move(this.x, this.z, this.y, dx, dz, P_RAD);
    const moved = Math.hypot(res.x - this.x, res.z - this.z);
    this.x = res.x; this.z = res.z;
    this.speed = moved / dt;
    // гравитация / ступени
    const g = NAV.groundAt(this.x, this.z, this.y);
    if (this.y > g + .02) { this.vy -= 18 * dt; this.y += this.vy * dt; if (this.y <= g) { this.y = g; this.vy = 0; } }
    else { this.y = lerp(this.y, g, clamp(dt * 14, 0, 1)); this.vy = 0; }
    // стамина
    this.stamina = clamp(this.stamina + (this.run ? -.22 : .16) * dt, 0, 1);
    // боб ТОЛЬКО от реального перемещения (упёрлись в стену — анимации нет)
    if (moved > 1e-4) {
      this.bob += moved * (this.run ? 3.4 : 2.5);
      this.step += moved;
      const stride = this.crouch ? 1.1 : this.run ? 1.5 : 1.25;
      if (this.step >= stride) {
        this.step = 0; const r = NAV.roomOf(RT.cam.position);
        const kind = r ? (r.floor === 'carpet' ? 'carpet' : r.floor === 'wood' ? 'wood' : 'floor') : 'floor';
        AU.step(kind, { x: this.x, y: this.y, z: this.z }, this.run);
        VOLAND.hear(this.x, this.z, this.crouch ? 0 : this.run ? 22 : 12);
      }
    } else { this.bob = lerp(this.bob, Math.round(this.bob / Math.PI) * Math.PI, clamp(dt * 6, 0, 1)); }
    // присед с плавной анимацией
    const eyeT = this.crouch ? EYE_CROUCH : EYE;
    this.eye = lerp(this.eye == null ? EYE : this.eye, eyeT, clamp(dt * 7, 0, 1));
    // камера
    const bobA = this.run ? .075 : .038, sway = Math.sin(this.bob) * bobA * clamp(this.speed / 3, 0, 1);
    const roll = Math.sin(this.bob * .5) * (this.run ? .022 : .012) * clamp(this.speed / 3, 0, 1);
    const hurt = this.hurtT > 0 ? (this.hurtT -= dt, Math.sin(this.hurtT * 40) * this.hurtT * .12) : 0;
    RT.cam.position.set(this.x + hurt, this.y + this.eye + sway, this.z);
    RT.cam.rotation.set(this.pitch + sway * .35 + hurt * .5, this.yaw, roll + mx * -.02);
    // фонарик: инерция + микро-мерцания
    this.flashUpdate(dt, mx, mz);
    // страх / регенерация
    this.fearUpdate(dt);
    if (this.flashCd > 0) this.flashCd -= dt;
    if (this.flashCharge > 0) { this.flashCharge -= dt; if (this.flashCharge <= 0) { this.flashCd = 20; WORLD.flash.intensity = 2.4; } }
  },
  flashUpdate(dt, mx, mz) {
    const f = WORLD.flash, g = WORLD.flashModel; if (!f) return;
    const tgtX = clamp(-INPUT.lookXsm * .06, -.12, .12) + Math.sin(this.bob) * (this.run ? .035 : .016);
    const tgtY = clamp(-INPUT.lookYsm * .05, -.1, .1) + Math.cos(this.bob * 2) * (this.run ? .03 : .012);
    this.swayX = lerp(this.swayX, tgtX, clamp(dt * 6, 0, 1));
    this.swayY = lerp(this.swayY, tgtY, clamp(dt * 6, 0, 1));
    if (g) { g.position.set(.30 + this.swayX * .8, -.26 + this.swayY * .8 - (this.crouch ? .04 : 0), .55); g.rotation.set(this.swayY * 1.2, this.swayX * 1.4, Math.sin(this.bob) * .04); }
    f.position.set(.22 + this.swayX, -.16 + this.swayY, .1);
    f.direction.set(this.swayX * .5, this.swayY * .5 - .02, 1);
    if (!this.flashOn) { f.intensity = 0; return; }
    let base = this.flashCharge > 0 ? 9.5 : 2.4;
    const micro = Math.random() < .010 ? rnd(.35, .7) : 1;                 // редкое микро-моргание
    const hum = .97 + Math.sin(RT.time * 21) * .015 + Math.sin(RT.time * 7.3) * .015;
    f.intensity = lerp(f.intensity, base * micro * hum, clamp(dt * 18, 0, 1));
  },
  toggleFlash() {
    this.flashOn = !this.flashOn;
    AU.play(this.flashOn ? 'flashlight_on' : 'flashlight_off', { vol: .5, space: false });
    HAPT.tap(); VOLAND.hear(this.x, this.z, 6);
  },
  burst() {
    if (this.flashCd > 0 || this.flashCharge > 0 || !this.flashOn) { HUD.toast(this.flashCd > 0 ? 'Вспышка перезаряжается' : 'Включи фонарик'); return; }
    this.flashCharge = 1.6; AU.play('flashlight_on', { vol: .7, space: false }); HAPT.action();
    VOLAND.blindCheck(true);
  },
  fearUpdate(dt) {
    const v = VOLAND, d = v.active ? Math.hypot(v.x - this.x, v.z - this.z) : 999;
    const seen = v.active && d < 22 && NAV.los({ x: this.x, y: this.y + EYE, z: this.z }, { x: v.x, y: v.y + 1.6, z: v.z });
    const target = clamp((seen ? .55 : 0) + clamp(1 - d / 26, 0, 1) * .5 + (this.hp < 35 ? .3 : 0), 0, 1);
    this.fear = lerp(this.fear, target, clamp(dt * (target > this.fear ? 1.6 : .35), 0, 1));
    this.beatT = (this.beatT || 0) - dt;
    if (this.fear > .18 && this.beatT <= 0) { this.beatT = lerp(1.15, .42, this.fear); AU.heart(this.fear > .6); HAPT.heartbeat(this.fear); }
    if (this.fear > .75) { this.maxHp = Math.max(50, this.maxHp - dt * 1.2); this.hp = Math.min(this.hp, this.maxHp); }
    this.regenT = (this.regenT || 0) + dt;
    if (this.regenT > 20 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 1);
    HUD.fear(this.fear);
  },
  damage(n, from) {
    if (this.dead) return;
    this.hp -= n * RT.D.dmg; this.hurtT = .5; this.regenT = 0;
    AU.play('damage', { vol: .8, space: false }); HAPT.damage(); HUD.hurt();
    if (this.hp <= 0) this.die();
    SAVE.write();
  },
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); AU.play('heal', { vol: .7, space: false }); HUD.pop('+' + n + ' HP'); },
  useHeart() { if (!this.hearts.length) { HUD.toast('Нет сердец'); return; } const n = this.hearts.shift(); this.heal(n); SAVE.write(); },
  die() { if (this.dead) return; this.dead = true; GAME.die(); },
  deathAnim(dt) {
    this.deathT = (this.deathT || 0) + dt; const k = clamp(this.deathT / 2.2, 0, 1);
    RT.cam.position.y = lerp(this.y + EYE, this.y + .28, k * k);
    RT.cam.rotation.z = lerp(RT.cam.rotation.z, .9, dt * 2);
    RT.cam.rotation.x = lerp(RT.cam.rotation.x, -.35, dt * 2);
  }
};

/* ═══════════════════════ 15. ВОЛАНД · ИИ ═══════════════════════ */
const VOLAND = {
  active: false, x: 0, y: 0, z: 0, yaw: 0, state: 'patrol', target: null, path: [], speed: 2.6,
  hp: 300, maxHp: 300, blind: 0, lastSeen: null, memT: 0, atkCd: 0, fireCd: 0, root: null, boss: false, phase: 1,
  spawn(boss) {
    if (this.active && !boss) return;
    const r = boss ? MAP.room('studio') : pick(MAP.rooms.filter(q => q.always && q.type !== 'toilet' && !q.outdoor));
    this.x = r.x + r.w / 2; this.z = r.z + r.d / 2; this.y = r.y || 0;
    this.active = true; this.boss = !!boss; this.hp = this.maxHp = boss ? 300 : 160;
    this.build(); AU.setMusic(boss ? 'boss_phase_1' : 'chase');
    AU.play('boss_portal', { pos: this, vol: .9 }); LOG('voland', 'Воланд появился ' + (boss ? '(босс)' : ''), [r.id]);
  },
  build() {
    if (this.root) return;
    const g = new B.TransformNode('voland', RT.scene); g.parent = GEO.root;
    const body = GEO.cyl('vb', 2.1, .55, .95, MAT.m.voland, 0, 1.05, 0, g, 14);
    const cloak = GEO.cyl('vc', 1.9, 1.25, .35, MAT.m.voland, 0, 1.0, -.1, g, 14);
    const head = GEO.sph('vh', .46, MAT.m.voland, 0, 2.32, 0, g);
    const eL = GEO.sph('eL', .1, MAT.m.eye, -.12, 2.36, .21, g), eR = GEO.sph('eR', .1, MAT.m.eye, .12, 2.36, .21, g);
    const hat = GEO.cyl('hat', .5, .42, .46, MAT.m.voland, 0, 2.66, 0, g, 14);
    GEO.cyl('brim', .05, .8, .8, MAT.m.voland, 0, 2.44, 0, g, 16);
    const l = new B.PointLight('vgl', new B.Vector3(0, 2.3, .3), RT.scene); l.parent = g; l.diffuse = new B.Color3(1, .2, .1); l.intensity = .35; l.range = 6;
    this.root = g; this.parts = { body, cloak, head, eL, eR, light: l };
    g.getChildMeshes().forEach(m => m.isPickable = false);
  },
  hear(x, z, radius) {
    if (!this.active || radius <= 0 || this.boss) return;
    const d = Math.hypot(x - this.x, z - this.z);
    if (d < radius * RT.D.hear) { this.lastSeen = { x, z }; this.memT = 9; if (this.state !== 'chase') { this.state = 'investigate'; this.target = { x, z }; } }
  },
  blindCheck(burst) {
    if (!this.active || !PLAYER.flashOn) return;
    const d = Math.hypot(this.x - PLAYER.x, this.z - PLAYER.z);
    if (d > (burst ? 16 : 11)) return;
    const ang = Math.atan2(this.x - PLAYER.x, this.z - PLAYER.z);
    let diff = Math.abs(((ang - PLAYER.yaw + Math.PI * 3) % TAU) - Math.PI);
    if (diff < (burst ? .55 : .3)) {
      this.blind = burst ? rnd(3.5, 5) : rnd(2, 3.2); this.state = 'blind';
      AU.play('voland_hit_' + rndI(1, 2), { pos: this, vol: .9 }); HAPT.bossHit();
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
    this.active = false; if (this.root) this.root.setEnabled(false);
    AU.play('boss_defeated', { vol: 1, space: false }); AU.setMusic('win_theme');
    QUEST.onBossDefeated(); HAPT.win();
  },
  scare() {
    if (!this.active || this.boss) return;
    const p = PLAYER, mode = Math.random();
    if (mode < .35) { const a = p.yaw + Math.PI; this.x = p.x + Math.sin(a) * 4.5; this.z = p.z + Math.cos(a) * 4.5; this.y = p.y; this.root.position.set(this.x, this.y, this.z); RT.later(() => { if (this.state === 'patrol') this.state = 'investigate'; }, 900); }
    AU.scary({ x: this.x, y: this.y + 1.8, z: this.z }); HAPT.scare();
  },
  update(dt) {
    if (!this.active) return;
    const P = PLAYER, d = Math.hypot(this.x - P.x, this.z - P.z);
    if (this.blind > 0) { this.blind -= dt; if (this.blind <= 0) this.state = this.boss ? 'chase' : 'search'; }
    const eye = { x: this.x, y: this.y + 1.9, z: this.z }, pe = { x: P.x, y: P.y + P.eye, z: P.z };
    const canSee = d < 30 && NAV.los(eye, pe);
    if (!this.boss) {
      if (canSee && this.blind <= 0) { this.state = 'chase'; this.lastSeen = { x: P.x, z: P.z }; this.memT = 7; }
      else if (this.state === 'chase') { this.memT -= dt; if (this.memT <= 0) this.state = 'search'; }
    }
    let tx = this.x, tz = this.z, sp = this.speed * RT.D.speed;
    if (this.state === 'chase' || this.boss) { tx = this.lastSeen ? (canSee ? P.x : this.lastSeen.x) : P.x; tz = canSee ? P.z : (this.lastSeen ? this.lastSeen.z : P.z); sp *= this.boss ? 1.15 : 1.35; }
    else if (this.state === 'investigate' && this.target) { tx = this.target.x; tz = this.target.z; sp *= .9; if (Math.hypot(tx - this.x, tz - this.z) < 1.2) { this.state = 'search'; this.memT = 6; } }
    else if (this.state === 'search') { this.memT -= dt; tx = this.x + Math.sin(RT.time * .7) * 6; tz = this.z + Math.cos(RT.time * .5) * 6; sp *= .7; if (this.memT <= 0) this.state = 'patrol'; }
    else { if (!this.target || Math.hypot(this.target.x - this.x, this.target.z - this.z) < 2) { const r = pick(MAP.rooms.filter(q => q.always && !q.outdoor)); this.target = { x: r.x + r.w / 2, z: r.z + r.d / 2 }; } tx = this.target.x; tz = this.target.z; sp *= .55; }
    if (this.blind <= 0) {
      const ang = Math.atan2(tx - this.x, tz - this.z);
      const step = sp * dt;
      const res = NAV.move(this.x, this.z, this.y, Math.sin(ang) * step, Math.cos(ang) * step, .5);
      if (res.hitX || res.hitZ) { // обход: открываем дверь или скользим
        const near = DOORS.list.find(dd => Math.hypot(dd.x - this.x, dd.z - this.z) < 2.4 && !dd.open && dd.role !== 'sealed');
        if (near) DOORS.swing(near, true);
        else { const r2 = NAV.move(this.x, this.z, this.y, Math.cos(ang) * step, -Math.sin(ang) * step, .5); this.x = r2.x; this.z = r2.z; }
      } else { this.x = res.x; this.z = res.z; }
      this.yaw = lerp(this.yaw, ang, clamp(dt * 5, 0, 1));
      const g = NAV.groundAt(this.x, this.z, this.y + .5); this.y = lerp(this.y, g, clamp(dt * 8, 0, 1));
    }
    this.root.position.set(this.x, this.y + Math.sin(RT.time * 2) * .04, this.z);
    this.root.rotation.y = this.yaw;
    const gl = this.blind > 0 ? .05 : .35 + Math.sin(RT.time * 6) * .1;
    this.parts.light.intensity = gl;
    const es = this.blind > 0 ? .3 : 1; this.parts.eL.scaling.set(es, es, es); this.parts.eR.scaling.set(es, es, es);
    this.parts.cloak.rotation.z = Math.sin(RT.time * 3) * .05;
    // атака
    this.atkCd -= dt;
    if (d < 2.1 && this.atkCd <= 0 && this.blind <= 0) { this.atkCd = 1.6; P.damage(this.boss ? 22 : 16, this); AU.play('voland_hit_' + rndI(1, 2), { pos: this, vol: .9 }); }
    if (this.boss) { this.fireCd -= dt; if (this.fireCd <= 0 && d > 4 && this.blind <= 0) { this.fireCd = this.phase === 3 ? 1.6 : this.phase === 2 ? 2.4 : 3.4; this.fire(); } }
    if (!this.boss) this.blindCheck(false);
    // музыка погони
    if (!this.boss) { if (this.state === 'chase' && AU.musicId !== 'chase') AU.setMusic('chase'); else if (this.state !== 'chase' && AU.musicId === 'chase') AU.setMusic('danger'); }
  },
  fire() {
    const P = PLAYER, dir = { x: P.x - this.x, z: P.z - this.z }; const L = Math.hypot(dir.x, dir.z) || 1;
    const m = GEO.sph('fb', .38, MAT.m.flame, this.x, this.y + 1.7, this.z, GEO.root);
    const l = new B.PointLight('fbl', new B.Vector3(0, 0, 0), RT.scene); l.parent = m; l.diffuse = new B.Color3(1, .5, .15); l.intensity = 1.2; l.range = 9;
    WORLD.projectiles.push({ mesh: m, light: l, x: this.x, y: this.y + 1.7, z: this.z, vx: dir.x / L * 11, vz: dir.z / L * 11, t: 0 });
    AU.play('projectile_fly_' + rndI(1, 3), { pos: this, vol: .7 });
  }
};

/* ═══════════════════════ 16. СЮЖЕТ ═══════════════════════ */
const QUEST = {
  doorsOpened: 0, has4f: false, bossDone: false, exitStage: 0, exitKey: false, stage: 'intro',
  onDoorOpened(d) {
    this.doorsOpened++;
    HUD.toast('Дверей открыто: ' + this.doorsOpened + ' / 15');
    AU.play('puzzle_solved', { vol: .5, space: false });
    if (this.doorsOpened >= 15 && !this.has4f) {
      this.has4f = true; PLAYER.keys++;
      AU.play('key_show', { vol: 1, space: false }); HUD.dialogue('Ключ от мастерской на четвёртом этаже — твой. Лестница в Большом зале.');
      LOG('quest', '15 дверей открыто → ключ 4 этажа', ['QUEST.onDoorOpened']);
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
  interactExit() {
    if (!this.exitKey) { AU.play('door_locked_2', { vol: .9, space: false }); HUD.toast('Выход заперт. Победи Воланда.'); return; }
    if (this.exitStage >= 3) { GAME.win(); return; }
    this.exitStage++;
    const ids = ['door_unlock_1', 'door_unlock_2', 'door_unlock_3'];
    const id = ids[this.exitStage - 1];
    AU.play(id, { vol: 1, space: false }); AU.play('lock_open', { vol: .6, space: false });
    const dur = AU.buf(id) ? AU.buf(id).duration : 2;
    HUD.toast('Замок ' + this.exitStage + ' / 3');
    this.exitBusy = true; RT.later(() => { this.exitBusy = false; if (this.exitStage >= 3) HUD.dialogue('Цепи сброшены. Ещё раз — и ты свободен.'); SAVE.write(); }, dur * 1000);
  },
  update(dt) {
    if (this.stage === 'intro') return;
    if (!VOLAND.active && !this.bossDone && RT.time > 60 && this.introDone) VOLAND.spawn(false);
  }
};

/* ═══════════════════════ 17. HUD / GBH / ВВОД ═══════════════════════ */
const HAPT = {
  on: true,
  buzz(p) { if (!this.on) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} },
  tap() { this.buzz(8); }, action() { this.buzz([10, 26, 12]); }, door() { this.buzz([14, 40, 18]); },
  damage() { this.buzz([30, 40, 60]); }, scare() { this.buzz([50, 40, 110]); }, heartbeat(i) { this.buzz([10, 50, 14]); },
  thunder() { this.buzz([20, 60, 30]); }, bossHit() { this.buzz([16, 30, 24]); }, win() { this.buzz([20, 60, 20, 60, 60]); }
};
const UI_CSS = `
#wm-root{position:absolute;inset:0;background:#000;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,'Segoe UI',Roboto,sans-serif;}
#wm-stage{position:absolute;inset:0;transition:filter .55s ease;}
#wm-canvas{display:block;width:100%;height:100%;outline:none;touch-action:none;}
#wm-dim{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .55s ease;pointer-events:none;z-index:4;}
#wm-ui{position:absolute;inset:0;pointer-events:none;z-index:6;color:#e9e3d7;}
#wm-ui>*{pointer-events:auto;}
#wm-hp{position:absolute;left:14px;top:12px;width:190px;height:16px;border:1px solid rgba(255,255,255,.25);border-radius:9px;background:rgba(0,0,0,.5);overflow:hidden;}
#wm-hp i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#7d1414,#c62828);transition:width .25s;}
#wm-stats{position:absolute;left:14px;top:34px;font-size:12px;letter-spacing:.5px;text-shadow:0 2px 5px #000;}
#wm-cross{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2px solid rgba(255,255,255,.35);transition:border-color .2s,transform .2s;}
#wm-cross.hot{border-color:#e33;transform:scale(1.25);}
#wm-toast{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);background:rgba(0,0,0,.66);padding:8px 16px;border-radius:10px;font-size:13px;opacity:0;transition:opacity .3s;max-width:70vw;text-align:center;}
#wm-toast.on{opacity:1;}
#wm-dlg{position:absolute;left:50%;bottom:130px;transform:translateX(-50%);max-width:76vw;background:rgba(8,6,6,.8);border-left:3px solid #a33;padding:10px 14px;font-size:13.5px;line-height:1.5;opacity:0;transition:opacity .4s;}
#wm-dlg.on{opacity:1;}
#wm-pop{position:absolute;left:50%;top:44%;transform:translateX(-50%);font-size:15px;color:#ffd98a;opacity:0;transition:opacity .3s,top .5s;}
#wm-pop.on{opacity:1;top:40%;}
#wm-btns{position:absolute;right:12px;top:10px;display:flex;gap:8px;}
.wm-ib{width:44px;height:44px;border-radius:12px;background:rgba(20,18,18,.6);border:1px solid rgba(255,255,255,.2);color:#eee;font-size:17px;display:flex;align-items:center;justify-content:center;cursor:pointer;}
.wm-ib:active{transform:scale(.93);}
#wm-stick{position:absolute;left:22px;bottom:22px;width:128px;height:128px;border-radius:50%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14);}
#wm-stick i{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(255,255,255,.18);}
#wm-act{position:absolute;right:18px;bottom:24px;display:grid;grid-template-columns:repeat(2,64px);gap:10px;}
.wm-ab{height:64px;border-radius:16px;background:rgba(24,20,20,.62);border:1px solid rgba(255,255,255,.18);color:#f0e8dc;font-size:12px;display:flex;align-items:center;justify-content:center;text-align:center;cursor:pointer;}
.wm-ab:active{transform:scale(.94);background:rgba(60,40,40,.7);}
#wm-gbh-side{position:absolute;right:0;bottom:-42%;height:88vh;width:auto;transform:translateX(52%);transition:transform .35s cubic-bezier(.4,0,.2,1);z-index:7;cursor:pointer;filter:drop-shadow(0 8px 24px rgba(0,0,0,.8));}
#wm-gbh-side img{height:100%;width:auto;display:block;}
#wm-gbh-side.hide{transform:translateX(115%);}
#wm-gbh-full{position:absolute;left:50%;bottom:0;height:96vh;transform:translate(-50%,110%);transition:transform .55s cubic-bezier(.22,.9,.25,1);z-index:9;}
#wm-gbh-full.on{transform:translate(-50%,2%);}
#wm-gbh-full.out{transition:transform .75s cubic-bezier(.4,0,.6,1);transform:translate(-50%,115%);}
#wm-gbh-full img{height:100%;width:auto;display:block;}
#wm-gbh-scr{position:absolute;left:20.5%;top:8.5%;width:59%;height:36%;background:#8bac0f;image-rendering:pixelated;}
#wm-gbh-keys{position:absolute;inset:0;}
.gk{position:absolute;border-radius:50%;background:rgba(255,255,255,.001);cursor:pointer;}
#wm-veil{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .8s ease;z-index:12;}
#wm-end{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(0,0,0,.88);z-index:14;text-align:center;padding:20px;}
#wm-end.on{display:flex;}
#wm-end h1{font-size:26px;letter-spacing:6px;margin:0;color:#c9b79a;}
#wm-end p{margin:2px;font-size:14px;color:#cfc7bb;}
.wm-btn{min-width:220px;padding:12px 22px;font-size:15px;color:#efe7db;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.2);border-radius:14px;cursor:pointer;}
.wm-btn:active{transform:scale(.96);}
#wm-hurt{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px rgba(150,0,0,.0);transition:box-shadow .3s;z-index:5;}
#wm-hurt.on{box-shadow:inset 0 0 160px rgba(160,0,0,.75);}
`;
const HUD = {
  build() {
    const st = document.createElement('style'); st.id = 'wm-ui-css'; st.textContent = UI_CSS; document.head.appendChild(st);
    RT.ui.innerHTML =
      '<div id="wm-hp"><i></i></div><div id="wm-stats"></div><div id="wm-cross"></div>' +
      '<div id="wm-btns"><div class="wm-ib" id="wm-pause">II</div><div class="wm-ib" id="wm-flash">F</div></div>' +
      '<div id="wm-toast"></div><div id="wm-dlg"></div><div id="wm-pop"></div>' +
      '<div id="wm-stick"><i></i></div>' +
      '<div id="wm-act"><div class="wm-ab" id="wm-a-run">БЕГ</div><div class="wm-ab" id="wm-a-use">ДЕЙСТВИЕ</div>' +
      '<div class="wm-ab" id="wm-a-crouch">ПРИСЕСТЬ</div><div class="wm-ab" id="wm-a-heart">СЕРДЦЕ</div>' +
      '<div class="wm-ab" id="wm-a-burst">ВСПЫШКА</div><div class="wm-ab" id="wm-a-map">GBH</div></div>' +
      '<div id="wm-hurt"></div>' +
      '<div id="wm-end"><h1 id="wm-end-t"></h1><p id="wm-end-s"></p><button class="wm-btn" id="wm-end-menu">В меню</button></div>';
    const gbhSide = document.createElement('div'); gbhSide.id = 'wm-gbh-side';
    gbhSide.innerHTML = '<img src="' + gbhSrc() + '" alt="GBH">';
    RT.root.appendChild(gbhSide);
    const full = document.createElement('div'); full.id = 'wm-gbh-full';
    full.innerHTML = '<img src="' + gbhSrc() + '" alt="GBH"><canvas id="wm-gbh-scr" width="160" height="144"></canvas><div id="wm-gbh-keys"></div>';
    RT.root.appendChild(full);
    const veil = document.createElement('div'); veil.id = 'wm-veil'; RT.root.appendChild(veil);
    RT.veil = veil;
    $('wm-pause').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); GAME.togglePause(); });
    $('wm-flash').addEventListener('pointerdown', e => { e.stopPropagation(); PLAYER.toggleFlash(); });
    $('wm-a-use').addEventListener('pointerdown', e => { e.stopPropagation(); INPUT.doInteract(); });
    $('wm-a-heart').addEventListener('pointerdown', e => { e.stopPropagation(); PLAYER.useHeart(); });
    $('wm-a-burst').addEventListener('pointerdown', e => { e.stopPropagation(); PLAYER.burst(); });
    $('wm-a-map').addEventListener('pointerdown', e => { e.stopPropagation(); GBH.open(); });
    $('wm-a-crouch').addEventListener('pointerdown', e => { e.stopPropagation(); PLAYER.crouch = !PLAYER.crouch; HAPT.tap(); });
    const runB = $('wm-a-run');
    runB.addEventListener('pointerdown', e => { e.stopPropagation(); INPUT.run = true; });
    runB.addEventListener('pointerup', () => INPUT.run = false);
    runB.addEventListener('pointerleave', () => INPUT.run = false);
    $('wm-end-menu').addEventListener('click', () => Game1.stop(true));
    if (!RT.isMobile) { $('wm-stick').style.display = 'none'; }
    GBH.init();
  },
  hp() { const el = $('wm-hp'); if (el) el.firstElementChild.style.width = clamp(PLAYER.hp / PLAYER.maxHp * 100, 0, 100) + '%'; },
  stats() { const el = $('wm-stats'); if (el) el.textContent = 'HP ' + Math.ceil(PLAYER.hp) + '/' + Math.ceil(PLAYER.maxHp) + '   ключи ' + PLAYER.keys + '   монеты ' + PLAYER.coins + '   сердца ' + PLAYER.hearts.length + '   ' + fmtTime(RT.time); },
  toast(t) { const el = $('wm-toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(this._t); this._t = setTimeout(() => el.classList.remove('on'), 2200); },
  dialogue(t) { const el = $('wm-dlg'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(this._d); this._d = setTimeout(() => el.classList.remove('on'), 6000); },
  pop(t) { const el = $('wm-pop'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(this._p); this._p = setTimeout(() => el.classList.remove('on'), 900); },
  hurt() { const el = $('wm-hurt'); if (!el) return; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 320); },
  fear(f) { const st = $('wm-stage'); if (st && !GAME.paused && !GBH.opened) st.style.filter = 'saturate(' + (1 - f * .35).toFixed(2) + ') contrast(' + (1 + f * .12).toFixed(2) + ')'; },
  cross(hot) { const el = $('wm-cross'); if (el) el.classList.toggle('hot', !!hot); },
  update() { this.hp(); this.stats(); }
};
function gbhSrc() { return (window.GameAssets && window.GameAssets.gameboy) || './Текстуры/gameboy/gameboy.png'; }

/* ─── GBH: боковой → полный экран, замедление 0.75, ч/б + затемнение ─── */
const GBH = {
  opened: false, busy: false, mode: 'map', cursor: 0, ctx: null,
  init() {
    const side = $('wm-gbh-side');
    side.addEventListener('pointerdown', e => { e.stopPropagation(); this.open(); });
    const keys = $('wm-gbh-keys');
    const mk = (id, l, t, w, h, fn) => { const d = document.createElement('div'); d.className = 'gk'; d.style.cssText = 'left:' + l + '%;top:' + t + '%;width:' + w + '%;height:' + h + '%'; d.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); }); keys.appendChild(d); };
    mk('up', 17, 55, 12, 9, () => this.press('up')); mk('down', 17, 71, 12, 9, () => this.press('down'));
    mk('left', 8, 63, 12, 9, () => this.press('left')); mk('right', 26, 63, 12, 9, () => this.press('right'));
    mk('a', 74, 60, 13, 11, () => this.press('a')); mk('b', 58, 65, 13, 11, () => this.press('b'));
    mk('start', 44, 84, 14, 7, () => this.close()); mk('select', 28, 84, 14, 7, () => this.press('select'));
    this.ctx = $('wm-gbh-scr').getContext('2d');
    this.draw();
  },
  async open() {
    if (this.opened || this.busy) return; this.busy = true;
    const side = $('wm-gbh-side'), full = $('wm-gbh-full'), stage = $('wm-stage'), dim = $('wm-dim');
    side.classList.add('hide');                       // 1) убирается сбоку
    await sleep(350);
    full.classList.remove('out'); full.classList.add('on');   // 2) выезжает на весь экран
    stage.style.filter = 'grayscale(1) contrast(1.05) brightness(.9)';
    dim.style.opacity = '.5';
    RT.targetScale = .75;                             // одновременно замедление
    AU.play('gameboy_message', { vol: .6, space: false }); HAPT.tap();
    this.opened = true; this.busy = false;
    LOG('gbh', 'открыт: замедление 0.75, ч/б + затемнение 50%', ['GBH.open()']);
  },
  async close() {
    if (!this.opened || this.busy) return; this.busy = true;
    const side = $('wm-gbh-side'), full = $('wm-gbh-full'), stage = $('wm-stage'), dim = $('wm-dim');
    full.classList.remove('on'); full.classList.add('out');   // едет вниз 0.75 c
    stage.style.filter = ''; dim.style.opacity = '0'; RT.targetScale = 1;
    AU.ui('btn_back');
    await sleep(750);
    side.classList.remove('hide');                    // возвращается сбоку наполовину
    this.opened = false; this.busy = false;
    LOG('gbh', 'закрыт (0.75 c), скорость и фон восстановлены', ['GBH.close()']);
  },
  press(k) {
    HAPT.tap(); AU.ui('btn_select');
    if (k === 'select') this.mode = this.mode === 'map' ? 'msg' : 'map';
    if (k === 'up') this.cursor = Math.max(0, this.cursor - 1);
    if (k === 'down') this.cursor = Math.min(MAP.rooms.length - 1, this.cursor + 1);
    if (k === 'a') { const r = MAP.rooms[this.cursor]; if (r) HUD.dialogue(r.name + ' — ' + (r.always ? 'открыто' : (SCEN.roles[r.id] === 'sealed' ? 'заколочено' : 'заперто'))); }
    if (k === 'b') this.mode = 'map';
    this.draw();
  },
  draw() {
    const c = this.ctx; if (!c) return;
    c.fillStyle = '#8bac0f'; c.fillRect(0, 0, 160, 144);
    c.fillStyle = '#0f380f'; c.font = '8px monospace';
    if (this.mode === 'msg') {
      c.fillText('WOLAND\'S MANSION', 8, 14);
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
      if ((r.y || 0) > 0) continue;
      const x = (r.x + 60) * sx, y = (r.z + 48) * sz, w = r.w * sx, h = r.d * sz;
      c.fillStyle = r.always ? '#306230' : (SCEN.roles[r.id] === 'sealed' ? '#0f380f' : '#557a2b');
      c.fillRect(x, y, Math.max(1, w - 1), Math.max(1, h - 1));
    }
    const px = (PLAYER.x + 60) * sx, py = (PLAYER.z + 48) * sz;
    c.fillStyle = '#0f380f'; c.fillRect(px - 2, py - 2, 5, 5);
    if (VOLAND.active) { const vx = (VOLAND.x + 60) * sx, vy = (VOLAND.z + 48) * sz; c.fillRect(vx - 1, vy - 1, 3, 3); }
    const sel = MAP.rooms[this.cursor]; if (sel) { c.strokeStyle = '#0f380f'; c.strokeRect((sel.x + 60) * sx, (sel.z + 48) * sz, sel.w * sx, sel.d * sz); }
    c.fillStyle = '#0f380f'; c.fillText((sel && sel.name || '').slice(0, 20), 4, 138);
  }
};

/* ─── ввод: клавиатура + мышь + тач ─── */
const INPUT = {
  mx: 0, mz: 0, run: false, lookX: 0, lookY: 0, lookXsm: 0, lookYsm: 0, keys: {}, touchLook: null, stickId: null,
  init() {
    RT.on(window, 'keydown', e => {
      if (e.repeat) return; this.keys[e.code] = true;
      if (e.code === 'Escape') { GAME.togglePause(); e.preventDefault(); }
      if (e.code === 'KeyF') PLAYER.toggleFlash();
      if (e.code === 'KeyE' || e.code === 'Space') { this.doInteract(); e.preventDefault(); }
      if (e.code === 'KeyC' || e.code === 'ControlLeft') PLAYER.crouch = !PLAYER.crouch;
      if (e.code === 'KeyQ') PLAYER.burst();
      if (e.code === 'KeyH') PLAYER.useHeart();
      if (e.code === 'Tab') { GBH.opened ? GBH.close() : GBH.open(); e.preventDefault(); }
      this.axis();
    });
    RT.on(window, 'keyup', e => { this.keys[e.code] = false; this.axis(); });
    RT.on(RT.canvas, 'pointerdown', e => {
      if (e.pointerType === 'mouse') { if (!document.pointerLockElement) { try { RT.canvas.requestPointerLock(); } catch (x) {} } }
      else if (e.clientX > innerWidth * .35) this.touchLook = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    RT.on(window, 'pointermove', e => {
      if (document.pointerLockElement === RT.canvas) { this.lookX += e.movementX * .0022; this.lookY += e.movementY * .0022; this.lookXsm = e.movementX * .02; this.lookYsm = e.movementY * .02; }
      else if (this.touchLook && e.pointerId === this.touchLook.id) {
        const dx = e.clientX - this.touchLook.x, dy = e.clientY - this.touchLook.y;
        this.touchLook.x = e.clientX; this.touchLook.y = e.clientY;
        this.lookX += dx * .0042; this.lookY += dy * .0042; this.lookXsm = dx * .06; this.lookYsm = dy * .06;
      }
    });
    RT.on(window, 'pointerup', e => { if (this.touchLook && e.pointerId === this.touchLook.id) this.touchLook = null; if (e.pointerId === this.stickId) { this.stickId = null; this.mx = this.mz = 0; const k = $('wm-stick'); if (k) k.firstElementChild.style.transform = ''; } });
    const stick = $('wm-stick');
    if (stick) {
      const upd = e => {
        const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
        const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
        this.mx = dx; this.mz = -dy;
        stick.firstElementChild.style.transform = 'translate(' + dx * 32 + 'px,' + dy * 32 + 'px)';
      };
      stick.addEventListener('pointerdown', e => { e.stopPropagation(); this.stickId = e.pointerId; stick.setPointerCapture(e.pointerId); upd(e); });
      stick.addEventListener('pointermove', e => { if (this.stickId === e.pointerId) upd(e); });
    }
  },
  axis() {
    const k = this.keys;
    if (this.stickId == null) {
      this.mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      this.mz = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    }
    this.run = !!(k.ShiftLeft || k.ShiftRight) || this.run;
    if (!RT.isMobile && !(k.ShiftLeft || k.ShiftRight)) this.run = false;
  },
  findInteract() {
    const c = RT.cam.position, yaw = PLAYER.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    let best = null, bestD = 3.2;
    const test = (x, z, obj, kind) => {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d > bestD) return;
      const dot = (dx * fx + dz * fz) / (d || 1);
      if (dot < .35) return;
      best = { obj, kind, d }; bestD = d;
    };
    for (const d of DOORS.list) test(d.x, d.z, d, 'door');
    for (const p of WORLD.props) if (p.container) test(p.x, p.z, p, 'prop');
    const f = MAP.room('foyer');
    if (f) test(f.x + f.w / 2, f.z + f.d - .4, null, 'exit');
    return best;
  },
  doInteract() {
    if (GAME.paused || GBH.opened || PLAYER.dead) return;
    const t = this.findInteract();
    if (!t) { HUD.toast('Нечего осматривать'); return; }
    if (t.kind === 'door') DOORS.tryOpen(t.obj);
    else if (t.kind === 'prop') PROPS.inspect(t.obj);
    else if (t.kind === 'exit') QUEST.interactExit();
  }
};

/* ═══════════════════════ 18. СОХРАНЕНИЕ (всё остаётся на своих местах) ═══════════════════════ */
const SAVE = {
  KEY: 'wm_save_v9',
  write() { clearTimeout(this._t); this._t = setTimeout(() => this.flush(), 400); },
  flush() {
    try {
      const st = {
        v: 9, seed: SCEN.seed, roles: SCEN.roles, keyIn: SCEN.keyIn, loot: SCEN.loot,
        doors: DOORS.list.map(d => ({ id: d.id, open: d.open, role: d.role, locked: d.locked })),
        props: WORLD.props.filter(p => p.container).map(p => ({ cid: p.cid, opened: p.opened })),
        pl: { x: PLAYER.x, y: PLAYER.y, z: PLAYER.z, yaw: PLAYER.yaw, hp: PLAYER.hp, maxHp: PLAYER.maxHp, keys: PLAYER.keys, coins: PLAYER.coins, hearts: PLAYER.hearts },
        q: { doors: QUEST.doorsOpened, has4f: QUEST.has4f, boss: QUEST.bossDone, exit: QUEST.exitStage, exitKey: QUEST.exitKey },
        time: RT.time, diff: RT.diff
      };
      localStorage.setItem(this.KEY, JSON.stringify(st));
    } catch (e) { LOG('save', 'не удалось сохранить', [], e, 'warn'); }
  },
  read() { try { const s = JSON.parse(localStorage.getItem(this.KEY) || 'null'); return s && s.v === 9 ? s : null; } catch (e) { return null; } },
  apply(s) {
    SCEN.seed = s.seed; SCEN.roles = s.roles; SCEN.keyIn = s.keyIn; SCEN.loot = s.loot;
    for (const d of DOORS.list) { const r = s.doors.find(x => x.id === d.id); if (!r) continue; d.role = r.role; d.locked = r.locked; d.open = r.open; d.target = r.open ? d.sign * 1.45 : 0; d.angle = d.target; d.pivot.rotation.y = d.angle; d.solid.on = !r.open; }
    for (const p of WORLD.props) { const r = s.props.find(x => x.cid === p.cid); if (r && r.opened) { p.opened = true; p.anim = 0; if (p.parts.door) p.parts.door.rotation.y = p.openAngle; if (p.parts.lid) p.parts.lid.rotation.x = p.openAngle; if (p.parts.drawer) p.parts.drawer.position.z = -.55; } }
    Object.assign(PLAYER, s.pl); PLAYER.eye = EYE;
    Object.assign(QUEST, { doorsOpened: s.q.doors, has4f: s.q.has4f, bossDone: s.q.boss, exitStage: s.q.exit, exitKey: s.q.exitKey });
    RT.time = s.time || 0;
    LOG('save', 'сохранение восстановлено', ['SAVE.apply()']);
  },
  clear() { try { localStorage.removeItem(this.KEY); } catch (e) {} }
};

/* ═══════════════════════ 19. ИГРОВОЙ ЦИКЛ / ПАУЗА / ФИНАЛЫ ═══════════════════════ */
const GAME = {
  paused: false,
  togglePause() { this.paused ? this.resume() : this.pause(); },
  pause() {
    if (this.paused || PLAYER.dead) return; this.paused = true; RT.paused = false;   // мир живёт, но замедлен
    RT.targetScale = .75;
    $('wm-stage').style.filter = 'grayscale(1) brightness(.92)';
    $('wm-dim').style.opacity = '.5';
    AU.pauseAll(); AU.ui('btn_back'); HAPT.tap();
    HUD.toast('ПАУЗА · нажми II или Esc');
    LOG('pause', 'пауза: 0.75×, ч/б, затемнение 50%, эхо-хвост', ['GAME.pause()']);
  },
  resume() {
    if (!this.paused) return; this.paused = false;
    RT.targetScale = GBH.opened ? .75 : 1;
    $('wm-stage').style.filter = GBH.opened ? 'grayscale(1) contrast(1.05) brightness(.9)' : '';
    $('wm-dim').style.opacity = GBH.opened ? '.5' : '0';
    AU.resumeAll(); AU.ui('btn_click');
    LOG('pause', 'снято с паузы', ['GAME.resume()']);
  },
  die() {
    RT.over = true; AU.stopMusic(1.2); AU.play('lose_theme', { vol: .9, space: false, music: true });
    HAPT.buzz([80, 100, 200, 120, 400]); SAVE.clear();
    setTimeout(() => { $('wm-stage').style.filter = 'grayscale(1) brightness(.55)'; }, 1400);
    setTimeout(() => this.end('ТЫ МЁРТВ', 'Особняк оставил тебя себе. Время: ' + fmtTime(RT.time) + ' · монеты: ' + PLAYER.coins), 3200);
  },
  win() {
    RT.over = true; AU.stopMusic(1); AU.play('win_theme', { vol: .9, space: false, music: true });
    RT.veil.style.background = '#fff'; RT.veil.style.opacity = '1'; HAPT.win(); SAVE.clear();
    setTimeout(() => { RT.veil.style.opacity = '0'; RT.veil.style.background = '#000'; this.end('ТЫ СВОБОДЕН', 'Время: ' + fmtTime(RT.time) + ' · монеты: ' + PLAYER.coins + ' · дверей: ' + QUEST.doorsOpened); }, 1800);
  },
  end(t, s) { const e = $('wm-end'); $('wm-end-t').textContent = t; $('wm-end-s').textContent = s; e.classList.add('on'); },
  loop() {
    const now = performance.now(); let dt = (now - RT.last) / 1000; RT.last = now;
    if (!(dt > 0)) dt = FIXED; if (dt > .25) dt = .25;
    RT.timeScale = lerp(RT.timeScale, RT.targetScale, clamp(dt * 4, 0, 1));
    if (!RT.over) {
      RT.acc += dt * RT.timeScale; let n = 0;
      while (RT.acc >= FIXED && n < 5) { this.tick(FIXED); RT.acc -= FIXED; n++; }
      if (n >= 5) RT.acc = 0;
    } else { PLAYER.deathAnim(dt); }
    if (now - RT.lastRender >= 1000 / RT.hz - 1.5) { RT.lastRender = now; try { RT.scene.render(); } catch (e) { this.err('render', e); } }
  },
  tick(dt) {
    RT.time += dt;
    try {
      INPUT.lookXsm *= .86; INPUT.lookYsm *= .86;
      PLAYER.update(dt); DOORS.update(dt); PROPS.update(dt);
      WORLD.updatePickups(dt); WORLD.updateLights(dt);
      VOLAND.update(dt); QUEST.update(dt); ROOM.update(dt);
      this.projectiles(dt);
      HUD.update(); HUD.cross(!!INPUT.findInteract());
      this.cullT = (this.cullT || 0) - dt; if (this.cullT <= 0) { this.cullT = .35; WORLD.cull(); if (GBH.opened) GBH.draw(); }
      this.saveT = (this.saveT || 0) - dt; if (this.saveT <= 0) { this.saveT = 8; SAVE.write(); }
    } catch (e) { this.err('tick', e); }
  },
  projectiles(dt) {
    for (const p of WORLD.projectiles) {
      if (p.dead) continue;
      p.t += dt; p.x += p.vx * dt; p.z += p.vz * dt; p.mesh.position.set(p.x, p.y, p.z);
      const hitWall = NAV.blocked(p.x, p.z, p.y - .3, .2);
      const hitP = Math.hypot(p.x - PLAYER.x, p.z - PLAYER.z) < .7 && Math.abs(p.y - (PLAYER.y + 1)) < 1.4;
      if (hitWall || hitP || p.t > 5) {
        p.dead = true; try { p.mesh.dispose(); } catch (e) {}
        AU.play('projectile_explode_' + rndI(1, 4), { pos: p, vol: .9 });
        if (hitP) PLAYER.damage(14, p);
        HAPT.damage();
      }
    }
    WORLD.projectiles = WORLD.projectiles.filter(p => !p.dead);
  },
  err(where, e) {
    const k = where + ':' + (e && e.message); const n = (RT.errSeen.get(k) || 0) + 1; RT.errSeen.set(k, n);
    if (n <= 2) LOG('loop-err', where + ' (×' + n + ')', ['GAME.tick()'], e, 'error');
    if (n === 15) { LOG('loop-flood', 'повторяющаяся ошибка — пауза', [], e, 'error'); this.pause(); }
  }
};

/* ═══════════════════════ 20. ЗАПУСК ═══════════════════════ */
function injectScript(src, ms) {
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    const to = setTimeout(() => { s.remove(); rej(new Error('timeout')); }, ms || 15000);
    s.onload = () => { clearTimeout(to); res(); }; s.onerror = () => { clearTimeout(to); s.remove(); rej(new Error('net')); };
    document.head.appendChild(s);
  });
}
async function loadBabylon() {
  if (window.BABYLON && window.BABYLON.Engine) { B = window.BABYLON; return B; }
  for (const u of CDN) { try { await injectScript(u); if (window.BABYLON && window.BABYLON.Engine) { B = window.BABYLON; LOG('babylon', 'движок ' + B.Engine.Version, [u]); return B; } } catch (e) { LOG('babylon-retry', u, [], e, 'warn'); } }
  throw new Error('BABYLON не загружен');
}
function readQuality() {
  const St = window.Settings; try { if (St && !St.current) St.init(); } catch (e) {}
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
  if (RT.isMobile) { q.shadow = Math.min(q.shadow, 1024); q.renderH = Math.min(q.renderH, 600); q.hz = Math.min(q.hz, 60); q.cull = 48; }
  RT.q = q; RT.hz = q.hz;
}
function buildEngine() {
  const dpr = devicePixelRatio || 1, cssH = Math.max(1, RT.canvas.clientHeight || innerHeight);
  const target = Math.min(RT.q.renderH, cssH * dpr), lvl = clamp(cssH / target, 1 / dpr, 4);
  RT.eng = new B.Engine(RT.canvas, true, { stencil: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false }, false);
  RT.eng.setHardwareScalingLevel(lvl);
  const sc = RT.scene = new B.Scene(RT.eng);
  sc.clearColor = new B.Color4(0, 0, 0, 1);
  sc.ambientColor = new B.Color3(.05, .05, .06);
  sc.fogMode = B.Scene.FOGMODE_EXP2; sc.fogColor = new B.Color3(.01, .01, .014); sc.fogDensity = .026;
  sc.skipPointerMovePicking = true; sc.blockMaterialDirtyMechanism = false;
  const cam = RT.cam = new B.UniversalCamera('cam', new B.Vector3(0, EYE, 0), sc);
  cam.inputs.clear(); cam.minZ = .05; cam.maxZ = RT.q.maxZ; cam.fov = .95; cam.rotation.set(0, Math.PI, 0);
  sc.activeCamera = cam;
  try {
    const p = new B.DefaultRenderingPipeline('pipe', true, sc, [cam]);
    p.samples = RT.isMobile ? 1 : 2; p.fxaaEnabled = true;
    p.bloomEnabled = !RT.isMobile; p.bloomThreshold = .78; p.bloomWeight = .22; p.bloomKernel = 40;
    p.grainEnabled = true; if (p.grain) { p.grain.intensity = 6; p.grain.animated = true; }
    p.chromaticAberrationEnabled = !RT.isMobile; if (p.chromaticAberration) p.chromaticAberration.aberrationAmount = 6;
    const ip = p.imageProcessing; ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.0; ip.contrast = 1.22; ip.vignetteEnabled = true; ip.vignetteWeight = 3.2; ip.vignetteColor = new B.Color4(0, 0, 0, 0);
    RT.pipe = p;
  } catch (e) { LOG('pipeline', 'пост-обработка недоступна', [], e, 'warn'); }
}
function mountDOM() {
  const host = $('game-container') || document.body; host.classList.add('active'); host.innerHTML = '';
  const root = document.createElement('div'); root.id = 'wm-root';
  root.innerHTML = '<div id="wm-stage"><canvas id="wm-canvas"></canvas></div><div id="wm-dim"></div><div id="wm-ui"></div>';
  host.appendChild(root);
  RT.host = host; RT.root = root; RT.canvas = $('wm-canvas'); RT.ui = $('wm-ui');
}
async function stopAll(toMenu) {
  try { RT.eng && RT.eng.stopRenderLoop(); } catch (e) {}
  AU.stopMusic(.4); for (const t of [...AU.loops.keys()]) AU.stopLoop(t, .3);
  RT.offAll(); SAVE.flush();
  try { RT.scene && RT.scene.dispose(); } catch (e) {}
  try { RT.eng && RT.eng.dispose(); } catch (e) {}
  try { RT.root && RT.root.remove(); } catch (e) {}
  const c1 = $('wm-ui-css'), c2 = $('wm-load-css'); if (c1) c1.remove(); if (c2) c2.remove();
  RT.running = false; RT.starting = false; GAME.paused = false; RT.over = false;
  SOLIDS.length = 0; WORLD.props.length = 0; WORLD.pickups.length = 0; DOORS.list.length = 0; VOLAND.root = null; VOLAND.active = false;
  LOG('stop', 'игра остановлена', ['Game1.stop()']);
  if (toMenu) { try { const m = await import('./menu.js'); if (m && m.Menu) await m.Menu.start('title'); } catch (e) { LOG('stop-menu', 'menu.js недоступен', [], e, 'error'); } }
}

export const Game1 = {
  async start(payload) {
    if (RT.running || RT.starting) { LOG('start-guard', 'повторный start проигнорирован', [], null, 'warn'); return; }
    RT.starting = true;
    try {
      RT.payload = payload || {};
      RT.diff = DIFF[RT.payload.difficulty] ? RT.payload.difficulty : 'normal';
      RT.D = DIFF[RT.diff]; RT.seed = (Number(RT.payload.seed) || Date.now()) >>> 0;
      try { window.SoundsEngine && window.SoundsEngine.stopAll(); } catch (e) {}   // музыка select.js не течёт в игру
      try { window.Select && window.Select.stop && window.Select.stop(); } catch (e) {}
      readQuality(); mountDOM();
      LOADER.mount(); LOADER.total = 26e6; LOADER.status('Проверка...', ''); LOADER.startMusic();
      await loadBabylon(); LOADER.feed(3e6); LOADER.detail('Движок готов');
      buildEngine(); MAT.build(); LOADER.feed(2e6);
      await AU.init(); LOADER.feed(1e6);
      LOADER.detail('Планировка особняка');
      MAP.build(); ADJ.build(); PROPS.cid = 0;
      // мебель создаётся до сценария, чтобы ключи ложились в реальные контейнеры
      GEO.root = new B.TransformNode('world', RT.scene);
      for (const r of MAP.rooms) { r.props = []; r.lights = []; }
      for (const r of MAP.rooms) PROPS.furnish(r);
      LOADER.feed(3e6); LOADER.detail('Генерация ключей и проверка проходимости');
      const saved = SAVE.read();
      if (saved && saved.diff === RT.diff) { SCEN.roles = saved.roles; SCEN.keyIn = saved.keyIn; SCEN.loot = saved.loot; SCEN.seed = saved.seed; }
      else SCEN.make(RT.seed);
      GEO.build(); LOADER.feed(6e6); LOADER.detail('Свет, тени, пыль');
      WORLD.buildLights(); WORLD.buildDust(); LOADER.feed(3e6);
      LOADER.detail('Звук');
      await AU.ensure(['start_theme', 'chase', 'danger', 'coin', 'heal', 'damage', 'heart_1', 'heart_2', 'heart_appear', 'key_appear',
        'key_take_1', 'key_take_2', 'door_open_1', 'door_close_1', 'door_close_2', 'door_locked_1', 'door_locked_2', 'door_locked_3', 'door_locked_4',
        'door_unlock_1', 'door_unlock_2', 'door_unlock_3', 'lock_open', 'key_show', 'puzzle_solved', 'flashlight_on', 'flashlight_off',
        'fall', 'crash', 'break_1', 'boss_portal', 'boss_talk', 'boss_defeated', 'boss_phase_1', 'boss_phase_2', 'boss_phase_3',
        'projectile_fly_1', 'projectile_fly_2', 'projectile_fly_3', 'projectile_explode_1', 'projectile_explode_2', 'projectile_explode_3', 'projectile_explode_4',
        'voland_hit_1', 'voland_hit_2', 'win_theme', 'lose_theme', 'gameboy_message', 'btn_click', 'btn_back', 'btn_select',
        'step_wood_1', 'step_wood_2', 'step_carpet_1', 'step_carpet_2', 'step_floor_1', 'step_floor_2', 'step_floor_3',
        'wind_1', 'wind_2', 'wind_3', 'wind_4', 'wind_hall_1', 'wind_hall_2', 'wind_hall_3', 'wind_hall_4',
        'storm_1', 'storm_2', 'storm_3', 'storm_4', 'storm_5', 'storm_6', 'storm_7', 'storm_8', 'storm_9',
        'scary_1', 'scary_2', 'scary_3', 'scary_4', 'scary_5', 'scary_6', 'scary_7', 'scary_8', 'scary_9', 'scary_10', 'scary_11']);
      PLAYER.init(); HUD.build(); INPUT.init();
      if (saved && saved.diff === RT.diff) SAVE.apply(saved);
      RT.cam.position.set(PLAYER.x, PLAYER.y + EYE, PLAYER.z);
      // жизненный цикл
      let rid = 0;
      RT.on(window, 'resize', () => { cancelAnimationFrame(rid); rid = requestAnimationFrame(() => { try { RT.eng.resize(); } catch (e) {} }); });
      RT.on(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden' && !GAME.paused) GAME.pause(); });
      RT.on(window, 'blur', () => { if (!GAME.paused) GAME.pause(); });
      LOADER.feed(Math.max(0, LOADER.total - LOADER.loaded));
      await LOADER.finish();
      RT.last = performance.now(); RT.eng.runRenderLoop(() => GAME.loop());
      RT.running = true; RT.starting = false;
      AU.setMusic('start_theme'); QUEST.introDone = false;
      HUD.dialogue('Особняк открыт. Иди вперёд — коридоры свободны. Ключи нужны только от номеров.');
      RT.later(() => { QUEST.introDone = true; AU.setMusic('danger'); }, 60000);
      LOG('start', 'игра запущена: ' + RT.diff + ', seed=' + SCEN.seed + ', проходимость доказана', ['Game1.start()']);
    } catch (e) {
      RT.starting = false;
      LOG('start-fail', 'ошибка запуска: ' + (e && e.message), ['Game1.start()'], e, 'error');
      try { LOADER.error('Ошибка запуска'); } catch (x) {}
      try { window.WError && WError.blockLoad && WError.blockLoad('game1.js', e); } catch (x) {}
      await sleep(1200); await stopAll(false);
      throw e;
    }
  },
  stop(toMenu) { return stopAll(toMenu !== false); },
  pause() { GAME.pause(); }, resume() { GAME.resume(); },
  get state() { return { running: RT.running, paused: GAME.paused, time: RT.time, doors: QUEST.doorsOpened, seed: SCEN.seed }; }
};
window.Game1 = Game1;
window.WM = { RT, MAP, ADJ, SCEN, DOORS, WORLD, PLAYER, VOLAND, QUEST, AU, GBH, SAVE, Game1 };
export default Game1;
