// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ. ОРКЕСТРАТОР (полная версия).
// Грузит и проверяет блоки map.js / physics.js / logic.js.
// ★ ЗАГРУЗЧИК 1:1 КАК В index.html: тот же WebGL-туннель (шейдер, resize
//   hh=480 по пропорции окна), те же строки статуса/МБ/ETA/«Повторить»,
//   красная вуаль при ошибке, boost туннеля в финале, затухание 0.5 c,
//   музыка загрузки menu_loading.
// Контракты модулей (проверяются загрузчиком):
//   map.js     : MapData, buildWorld(B,scene,ctx), roomAt(x,z,f), collide(...)
//   physics.js : Physics{init,occlude,los,flashlight,setVacuum,lightning,update,dispose}
//   logic.js   : Logic{init,update,interact,flashToggle,setPaused,dispose}
// ============================================================================

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(rnd(a, b + 1));
const $ = id => document.getElementById(id);
const L = (a, m, c, e, lv) => {
  try {
    if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)('game1', a, m, c, e);
  } catch (x) {}
};

const C = {
  INTRO: { room1: 0, room2: 2.2, hall1: 4.5, hall2: 6.5, fp: 8.7, unlock: 11 },
  ROOM_NAME: { appear: 0.75, hold: 1.5, fade: 1.5 },
  DEATH: { fall: 0.7, music: 0.8, fadeStart: 6.8, fadeDur: 1.5 },
  WIN: { fadeStart: 3.0, fadeDur: 1.5 },
  DOORS_TOTAL: 15, BOO_TOTAL: 10
};

const EXTRA_ASSETS = { good_night: './Текстуры/Игра/Good night!.png' };
const CRITICAL_SOUNDS = [
  'menu_loading', 'mansion_show', 'start_theme', 'lose_theme', 'lose_results', 'win_theme', 'win_results',
  'danger', 'suck_loop', 'chase', 'noise', 'damage', 'heal', 'heart_1', 'heart_2', 'heart_jump',
  'flashlight_on', 'flashlight_off', 'boo_suck', 'boo_vanish', 'boo_1', 'boo_2', 'boo_3', 'boo_4',
  'boo_5', 'boo_6', 'boo_7', 'voland_hit_1', 'voland_hit_2', 'coin', 'money', 'message',
  'gameboy_message', 'key_take_1', 'key_exit_take_1', 'key_appear', 'door_open_1', 'door_close_1',
  'door_close_2', 'door_locked_1', 'door_unlock_1', 'lock_open', 'step_wood_1', 'step_wood_2',
  'step_carpet_1', 'step_carpet_2', 'step_floor_1', 'step_floor_2', 'step_floor_3',
  'wind_1', 'wind_hall_1', 'storm_1', 'scary_1', 'break_1', 'fall', 'crash', 'king_banish', 'puzzle_solved'
];
const MODULES = [
  { url: './map.js', key: 'map', need: ['MapData', 'buildWorld', 'roomAt', 'collide'] },
  { url: './physics.js', key: 'physics', need: ['Physics'], methods: ['init', 'occlude', 'los', 'flashlight', 'setVacuum', 'lightning', 'update', 'dispose'] },
  { url: './logic.js', key: 'logic', need: ['Logic'], methods: ['init', 'update', 'interact', 'flashToggle', 'setPaused', 'dispose'] }
];

// ==================== BABYLON ====================
const BABYLON_SRCS = ['./vendor/babylon.js', 'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js', 'https://unpkg.com/babylonjs@7.54.3/babylon.js'];
function loadScript(url) {
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = url; s.async = true;
    s.onload = () => res(url); s.onerror = () => { s.remove(); rej(new Error('fail ' + url)); };
    document.head.appendChild(s);
  });
}
async function ensureBabylon() {
  if (window.BABYLON) return window.BABYLON;
  let last = null;
  for (const u of BABYLON_SRCS) { try { await loadScript(u); if (window.BABYLON) return window.BABYLON; } catch (e) { last = e; } }
  throw new Error('Babylon.js не загрузился: ' + (last && last.message));
}

// ==================== ТУННЕЛЬ ЗАГРУЗКИ — КОПИЯ index.html ====================
const TUNNEL_VS = `attribute vec2 a_pos;varying vec2 v_uv;
void main(){v_uv=a_pos*0.5+0.5;gl_Position=vec4(a_pos,0.0,1.0);}`;
const TUNNEL_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
uniform float u_time;
uniform vec2  u_res;
uniform float u_err;
uniform float u_speed;

float h11(float p){return fract(sin(p*127.1)*43758.5453);}

vec3 bloodify(vec3 c,float e){
  float lum=dot(c,vec3(0.299,0.587,0.114));
  vec3 red=vec3(min(1.0,lum*1.7+0.03),lum*0.05,lum*0.03);
  return mix(c,red,e);
}

vec2 rot2(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}

vec3 drawCube3D(vec2 uv, vec2 ctr, float size, vec3 rot, vec3 base, float fade){
  vec2 d0 = uv - ctr;
  float bound = size * 1.95;
  if (abs(d0.x) > bound || abs(d0.y) > bound) return vec3(0.0);
  vec2 p = d0 / size;

  float cx = cos(rot.x), sx = sin(rot.x);
  float cy = cos(rot.y), sy = sin(rot.y);
  float cz = cos(rot.z), sz = sin(rot.z);
  mat3 Rx = mat3(1.0, 0.0, 0.0,  0.0, cx, -sx,  0.0, sx, cx);
  mat3 Ry = mat3(cy, 0.0, sy,   0.0, 1.0, 0.0,  -sy, 0.0, cy);
  mat3 Rz = mat3(cz, -sz, 0.0,  sz, cz, 0.0,    0.0, 0.0, 1.0);
  mat3 R = Rz * Ry * Rx;

  float bestZ = -10.0;
  vec3 bestCol = vec3(0.0);
  float found = 0.0;

  for (int i = 0; i < 6; i++) {
    vec3 n; vec3 v0, v1, v2, v3;
    if (i == 0) { n=vec3( 1.0,0.0,0.0); v0=vec3( 1,-1,-1); v1=vec3( 1, 1,-1); v2=vec3( 1, 1, 1); v3=vec3( 1,-1, 1); }
    else if (i==1) { n=vec3(-1.0,0.0,0.0); v0=vec3(-1,-1,-1); v1=vec3(-1,-1, 1); v2=vec3(-1, 1, 1); v3=vec3(-1, 1,-1); }
    else if (i==2) { n=vec3(0.0, 1.0,0.0); v0=vec3(-1, 1,-1); v1=vec3(-1, 1, 1); v2=vec3( 1, 1, 1); v3=vec3( 1, 1,-1); }
    else if (i==3) { n=vec3(0.0,-1.0,0.0); v0=vec3(-1,-1,-1); v1=vec3( 1,-1,-1); v2=vec3( 1,-1, 1); v3=vec3(-1,-1, 1); }
    else if (i==4) { n=vec3(0.0,0.0, 1.0); v0=vec3(-1,-1, 1); v1=vec3( 1,-1, 1); v2=vec3( 1, 1, 1); v3=vec3(-1, 1, 1); }
    else           { n=vec3(0.0,0.0,-1.0); v0=vec3( 1,-1,-1); v1=vec3(-1,-1,-1); v2=vec3(-1, 1,-1); v3=vec3( 1, 1,-1); }

    vec3 rn = R * n;
    if (rn.z < -0.05) continue;
    vec3 rv0 = R * v0, rv1 = R * v1, rv2 = R * v2, rv3 = R * v3;

    vec2 s0 = rv0.xy, s1 = rv1.xy, s2 = rv2.xy, s3 = rv3.xy;

    float d1 = sign((s1.x-s0.x)*(p.y-s0.y) - (s1.y-s0.y)*(p.x-s0.x));
    float d2 = sign((s2.x-s1.x)*(p.y-s1.y) - (s2.y-s1.y)*(p.x-s1.x));
    float d3 = sign((s0.x-s2.x)*(p.y-s2.y) - (s0.y-s2.y)*(p.x-s2.x));
    float inside1 = (d1 == d2 && d2 == d3) ? 1.0 : 0.0;

    float e1 = sign((s2.x-s0.x)*(p.y-s0.y) - (s2.y-s0.y)*(p.x-s0.x));
    float e2 = sign((s3.x-s2.x)*(p.y-s2.y) - (s3.y-s2.y)*(p.x-s2.x));
    float e3 = sign((s0.x-s3.x)*(p.y-s3.y) - (s0.y-s3.y)*(p.x-s3.x));
    float inside2 = (e1 == e2 && e2 == e3) ? 1.0 : 0.0;

    float inside = max(inside1, inside2);

    if (inside > 0.5) {
      vec3 Ld = normalize(vec3(-0.4, -0.6, 0.7));
      float lam = max(0.0, dot(rn, Ld)) * 0.7 + 0.3;
      vec3 c = base * lam;
      c += vec3(0.15, 0.15, 0.15) * pow(max(0.0, dot(rn, vec3(0.0,0.0,1.0))), 4.0);
      float zAvg = (rv0.z + rv1.z + rv2.z + rv3.z) * 0.25;
      if (zAvg > bestZ) { bestZ = zAvg; bestCol = c; }
      found = 1.0;
    }
  }
  return bestCol * found * fade;
}

float frameBox(vec2 p,vec2 c,float s,float w,float rot){
  vec2 q=rot2(p-c,-rot);
  float outer=max(abs(q.x),abs(q.y));
  return smoothstep(w,w*0.30,abs(outer-s));
}

void main(){
  vec2 uv=(v_uv-0.5)*2.0;
  uv.x*=u_res.x/max(u_res.y,1.0);
  float t=u_time;

  float r=length(uv);
  float ang=atan(uv.y,uv.x);
  float rr=max(r,0.0009);
  float depth=0.26/rr;

  float star=1.0+0.22*sin((ang+depth*0.55)*6.0);
  float dmod=depth*star;
  float phase=fract(dmod*1.15-t*0.75);
  float band=clamp(1.0-min(1.0,abs(phase-0.5)*2.0/0.62),0.0,1.0);
  band=pow(band,1.25);
  float steps=fract(dmod*2.3-t*1.5);
  float stepEdge=smoothstep(0.0,0.12,steps)*smoothstep(1.0,0.88,steps);
  band*=0.65+0.35*stepEdge;
  float nearFade=smoothstep(2.1,0.30,r);
  float coreHole=smoothstep(0.015,0.16,r);
  vec3 gDark=vec3(0.012,0.085,0.028);
  vec3 gMid =vec3(0.06,0.60,0.16);
  vec3 gHot =vec3(0.50,1.0,0.45);
  vec3 col=mix(gDark,gMid,band);
  col=mix(col,gHot,pow(band,3.0)*0.9);
  col*=nearFade*coreHole;
  col+=vec3(0.80,1.0,0.99)*exp(-r*8.5)*1.5;
  col+=vec3(0.28,0.90,0.48)*exp(-r*2.6)*0.42;

  for(int i=0;i<13;i++){
    float fi=float(i);
    float sd=fi*7.13+1.7;
    float sp = (0.1875 + h11(sd)*0.125) * u_speed;
    float z = fract(t * sp + h11(sd+3.1)) * 28.0 - 27.9;
    float z_eye = z + 28.0;
    if (z_eye < 0.1) continue;

    float size = 0.0312 * (1.0 / z_eye);
    float px_size = size * u_res.y;
    if (px_size < 1.0) continue;

    float baseR = 0.3 + h11(sd+9.0)*0.2;
    float ang2 = h11(sd+5.5)*6.2831;
    vec2 cp = vec2(cos(ang2), sin(ang2)) * baseR * (1.0 / z_eye);
    if (abs(cp.x) > 3.0 || abs(cp.y) > 3.0) continue;

    float bnd = size * 2.0;
    if (abs(uv.x-cp.x) > bnd || abs(uv.y-cp.y) > bnd) continue;

    vec3 rot = vec3(
      t*(0.4+h11(sd+13.0)*0.8)*u_speed + fi*1.7,
      t*(0.3+h11(sd+19.0)*0.6)*u_speed + fi*2.3,
      t*(0.2+h11(sd+23.0)*0.5)*u_speed + fi*0.9
    );

    vec3 cc;
    float pk=h11(sd+17.0);
    if(pk<0.16)      cc=vec3(0.86,0.10,0.10);
    else if(pk<0.32) cc=vec3(0.12,0.32,0.88);
    else if(pk<0.56) cc=vec3(0.10,0.74,0.22);
    else if(pk<0.70) cc=vec3(0.86,0.70,0.12);
    else if(pk<0.84) cc=vec3(0.64,0.64,0.68);
    else if(pk<0.94) cc=vec3(0.56,0.36,0.18);
    else             cc=vec3(0.30,0.70,0.86);

    float fade = smoothstep(0.1, 0.2, z_eye);
    vec3 cube = drawCube3D(uv, cp, size, rot, cc, fade);
    float lum = max(max(cube.r, cube.g), cube.b);
    col = mix(col, cube, clamp(lum*3.0, 0.0, 1.0));
  }

  for(int j=0;j<8;j++){
    float fj=float(j);
    float sd=fj*13.77+4.2;
    float sp = (0.15 + h11(sd)*0.10) * u_speed;
    float z = fract(t * sp + h11(sd+2.0)) * 28.0 - 27.9;
    float z_eye = z + 28.0;
    if (z_eye < 0.1) continue;

    float size = 0.0234 * (1.0 / z_eye);
    float px_size = size * u_res.y;
    if (px_size < 1.0) continue;

    float baseR = 0.3 + h11(sd+9.0)*0.2;
    float ang2 = h11(sd+5.5)*6.2831;
    vec2 cp = vec2(cos(ang2), sin(ang2)) * baseR * (1.0 / z_eye);
    if (abs(cp.x) > 3.0 || abs(cp.y) > 3.0) continue;

    float bnd = size * 1.6;
    if (abs(uv.x-cp.x) > bnd || abs(uv.y-cp.y) > bnd) continue;

    float f=frameBox(uv,cp,size,size*0.22,t*0.3+fj);
    float fade = smoothstep(0.1, 0.2, z_eye);
    col+=vec3(0.96,1.0,0.98)*f*fade*0.95;
  }

  col*=0.92+0.08*sin(t*1.6);
  col=bloodify(col,u_err);
  col=mix(col,vec3(0.15,0.0,0.0),u_err*0.32);

  gl_FragColor=vec4(col,1.0);}`;

function createTunnel(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: true })
          || canvas.getContext('experimental-webgl', { antialias: false, alpha: false });
  if (!gl) return null;
  function sh(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
    return s;
  }
  const vs = sh(gl.VERTEX_SHADER, TUNNEL_VS), fs = sh(gl.FRAGMENT_SHADER, TUNNEL_FS);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const uTime = gl.getUniformLocation(prog, 'u_time');
  const uRes = gl.getUniformLocation(prog, 'u_res');
  const uErr = gl.getUniformLocation(prog, 'u_err');
  const uSpeed = gl.getUniformLocation(prog, 'u_speed');
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

  let needResize = true;
  const onWinResize = () => { needResize = true; };
  window.addEventListener('resize', onWinResize);
  window.addEventListener('orientationchange', onWinResize);

  return {
    running: false, raf: null, t0: performance.now(),
    errTarget: 0, errCurrent: 0, errStart: 0, errFrom: 0,
    speedCurrent: 1.0, speedTarget: 1.0, speedStart: 0, speedFrom: 1.0,
    _boundFrame: null,
    resize() {
      if (!needResize) return;
      needResize = false;
      const hh = 480;                                   // ★ как в index: высота 480,
      const ratio = innerWidth / Math.max(innerHeight, 1); // ширина из пропорции окна
      const ww = Math.max(320, Math.round(hh * ratio / 2) * 2);
      if (canvas.width !== ww || canvas.height !== hh) {
        canvas.width = ww; canvas.height = hh;
        canvas.style.width = '100%'; canvas.style.height = '100%'; canvas.style.imageRendering = 'auto';
        gl.viewport(0, 0, ww, hh);
      }
    },
    setError(on) {
      this.errFrom = this.errCurrent; this.errTarget = on ? 1 : 0; this.errStart = performance.now();
      this.speedFrom = this.speedCurrent; this.speedTarget = on ? 0.6 : 1.0; this.speedStart = performance.now();
    },
    boost() { this.speedFrom = this.speedCurrent; this.speedTarget = 3.5; this.speedStart = performance.now(); },
    recover() {
      this.errFrom = this.errCurrent; this.errTarget = 0; this.errStart = performance.now();
      this.speedFrom = this.speedCurrent; this.speedTarget = 1.5; this.speedStart = performance.now();
    },
    frame(now) {
      if (!this.running) return;
      this.raf = requestAnimationFrame(this._boundFrame);
      this.resize();
      if (this.errCurrent !== this.errTarget) {
        const k = Math.min(1, (now - this.errStart) / 1500), e = k * k * (3 - 2 * k);
        this.errCurrent = this.errFrom + (this.errTarget - this.errFrom) * e;
        if (k >= 1) this.errCurrent = this.errTarget;
      }
      if (this.speedCurrent !== this.speedTarget) {
        const k = Math.min(1, (now - this.speedStart) / 1200), e = k * k * (3 - 2 * k);
        this.speedCurrent = this.speedFrom + (this.speedTarget - this.speedFrom) * e;
        if (k >= 1) this.speedCurrent = this.speedTarget;
      }
      gl.uniform1f(uTime, (now - this.t0) / 1000);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uErr, this.errCurrent);
      gl.uniform1f(uSpeed, this.speedCurrent);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    start() {
      if (this.running) return;
      this.running = true; this.t0 = performance.now();
      this._boundFrame = this.frame.bind(this);
      needResize = true; this.resize();
      this.raf = requestAnimationFrame(this._boundFrame);
    },
    stop() {
      this.running = false;
      if (this.raf) cancelAnimationFrame(this.raf); this.raf = null;
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('orientationchange', onWinResize);
    }
  };
}

// ==================== ЗВУК: Sfx + Mu ====================
const Sfx = {
  dec: new Map(), fail: new Set(), urls: null,
  E: () => window.SoundsEngine,
  buf(id) { return this.E()?.loadedBuffers?.[id] || this.dec.get(id) || null; },
  async load(id) {
    if (this.buf(id) || this.fail.has(id)) return this.buf(id);
    const url = this.urls?.[id]; const e = this.E();
    if (!url || !e?.ctx) { this.fail.add(id); return null; }
    try {
      const r = await fetch(url, { cache: 'force-cache' });
      if (!r.ok) { this.fail.add(id); return null; }
      const d = await e.ctx.decodeAudioData(await (await r.blob()).arrayBuffer());
      this.dec.set(id, d); return d;
    } catch (x) { this.fail.add(id); return null; }
  },
  play(id, o = {}) {
    const e = this.E(); if (!e?.ctx) return null;
    const b = this.buf(id);
    if (!b) { this.load(id).then(d => { if (d && o.retry !== false) this.play(id, Object.assign({}, o, { retry: false })); }); return null; }
    let vol = o.vol ?? 1, lp = 20000;
    if (o.pos && Game1.ctx?.Physics?.occlude && Game1.ctx?.state?.player) {
      const p = Game1.ctx.state.player;
      const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z) + ((o.pos.f ?? p.f) !== p.f ? 6 : 0);
      vol *= clamp(1 - d / 20, 0.08, 1);
      const oc = Game1.ctx.Physics.occlude({ x: p.x, z: p.z, f: p.f }, o.pos);
      vol *= oc.gain; lp = Math.min(lp, oc.lp);
    }
    const ctx = e.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = !!o.loop;
    if (o.rate) src.playbackRate.value = o.rate;
    const g = ctx.createGain(); const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = lp;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.fadeIn ?? 0.03));
    src.connect(g); g.connect(f); f.connect(o.bus === 'music' ? e.masterMusic : e.masterEffects);
    try { src.start(); } catch (x) { return null; }
    return { src, g, id };
  },
  stop(h, f = 0.25) {
    if (!h) return; const e = this.E(); if (!e?.ctx) return;
    try {
      const t = e.ctx.currentTime;
      h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(Math.max(0.0001, h.g.gain.value), t);
      h.g.gain.linearRampToValueAtTime(0.0001, t + f); h.src.stop(t + f + 0.02);
    } catch (x) {}
  },
  heart(strong) {
    if (this.play(strong ? 'heart_2' : 'heart_1', { vol: strong ? 0.5 : 0.3 })) return;
    const e = this.E(); if (!e?.ctx) return; const t = e.ctx.currentTime;
    [0, 0.17].forEach((d, i) => {
      const o = e.ctx.createOscillator(), g = e.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(62, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + 0.13);
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime((i ? 0.16 : 0.26) * (strong ? 1.4 : 1), t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.16);
      o.connect(g); g.connect(e.masterEffects); o.start(t + d); o.stop(t + d + 0.2);
    });
  },
  step(kind) {
    const ids = { wood: ['step_wood_1', 'step_wood_2'], carpet: ['step_carpet_1', 'step_carpet_2'],
      floor: ['step_floor_1', 'step_floor_2', 'step_floor_3'], stone: ['step_floor_1', 'step_floor_3'] }[kind] || ['step_wood_1', 'step_wood_2'];
    this._si = (this._si || 0) + 1;
    if (!this.play(ids[this._si % ids.length], { vol: 0.55 })) {
      const e = this.E(); if (!e?.ctx) return; const t = e.ctx.currentTime;
      const o = e.ctx.createOscillator(), g = e.ctx.createGain();
      o.type = 'triangle'; o.frequency.value = kind === 'carpet' ? 140 : 220;
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(g); g.connect(e.masterEffects); o.start(t); o.stop(t + 0.08);
    }
  },
  vacuumOn() {
    const e = this.E(); if (!e?.ctx || this._vac) return;
    const n = Math.floor(e.ctx.sampleRate * 2), b = e.ctx.createBuffer(1, n, e.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = e.ctx.createBufferSource(); s.buffer = b; s.loop = true;
    const bp = e.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 1.1;
    const lp = e.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const g = e.ctx.createGain(); g.gain.value = 0.0001;
    const o = e.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 74;
    const og = e.ctx.createGain(); og.gain.value = 0.05;
    s.connect(bp); bp.connect(lp); lp.connect(g); o.connect(og); og.connect(g); g.connect(e.masterEffects);
    g.gain.setTargetAtTime(0.3, e.ctx.currentTime, 0.07); s.start(); o.start();
    this._vac = { s, o, g };
  },
  vacuumOff() {
    const v = this._vac; if (!v) return; this._vac = null;
    const e = this.E(); const t = e.ctx.currentTime;
    try { v.g.gain.setTargetAtTime(0.0001, t, 0.07); } catch (x) {}
    setTimeout(() => { try { v.s.stop(); v.o.stop(); } catch (x) {} }, 260);
  }
};
const Mu = {
  h: null, id: null, prio: 0,
  play(id, prio, vol = 1) {
    if (this.id === id && this.h) return true;
    if (prio < this.prio && this.id) return false;
    if (this.id && this.id !== id) this.stop(0.35);
    const h = Sfx.play(id, { loop: true, vol, bus: 'music', fadeIn: 0.5 });
    if (!h) { Sfx.load(id).then(d => { if (d && !this.id && Game1.state === 'play') this.play(id, prio, vol); }); return false; }
    this.h = h; this.id = id; this.prio = prio; return true;
  },
  stop(f = 0.35) { if (!this.h) return; Sfx.stop(this.h, f); this.h = null; this.id = null; this.prio = 0; }
};

// ==================== КАРТА (встроена; вынесу в map.js следующим шагом) ======
const MAP = {
  H: 4,
  rooms: [
    { id: 'hall1', f: 1, name: 'Главный холл', x0: -6, z0: -5, x1: 6, z1: 5, type: 'floor', win: [{ axis: 'z', at: -5, u: -2 }, { axis: 'z', at: -5, u: 2 }] },
    { id: 'bed1', f: 1, name: 'Гостевая спальня', x0: -14, z0: -5, x1: -6, z1: 1, type: 'carpet', win: [{ axis: 'x', at: -14, u: -2 }], door: { x: -6, z: -2, axis: 'x', k: 'k1' } },
    { id: 'dine1', f: 1, name: 'Столовая', x0: -14, z0: 1, x1: -6, z1: 5, type: 'floor', win: [{ axis: 'x', at: -14, u: 3 }], door: { x: -6, z: 3, axis: 'x', k: 'k2' } },
    { id: 'study', f: 1, name: 'Кабинет', x0: -6, z0: -11, x1: -1, z1: -5, type: 'carpet', win: [{ axis: 'z', at: -11, u: -3.5 }], door: { x: -3.5, z: -5, axis: 'z', k: 'k3' } },
    { id: 'wc1', f: 1, name: 'Туалет', x0: 2, z0: -8, x1: 6, z1: -5, type: 'stone', door: { x: 4, z: -5, axis: 'z', k: null } },
    { id: 'stairs1', f: 1, name: 'Лестница', x0: 6, z0: -2, x1: 10, z1: 2, type: 'wood', arch: { x: 6, z: 0, axis: 'x' }, up: { at: [8, 0], to: 'stairs2' } },
    { id: 'hall2', f: 2, name: 'Верхний холл', x0: -6, z0: -5, x1: 6, z1: 5, type: 'floor', win: [{ axis: 'z', at: -5, u: 0 }] },
    { id: 'bed2', f: 2, name: 'Покои хозяйки', x0: -14, z0: -5, x1: -6, z1: 1, type: 'carpet', win: [{ axis: 'x', at: -14, u: -2 }], door: { x: -6, z: -2, axis: 'x', k: 'k4' } },
    { id: 'dine2', f: 2, name: 'Библиотека', x0: -14, z0: 1, x1: -6, z1: 5, type: 'floor', win: [{ axis: 'x', at: -14, u: 3 }], door: { x: -6, z: 3, axis: 'x', k: null } },
    { id: 'lib2', f: 2, name: 'Комната с часами', x0: -6, z0: -11, x1: -1, z1: -5, type: 'carpet', win: [{ axis: 'z', at: -11, u: -3.5 }], door: { x: -3.5, z: -5, axis: 'z', k: null } },
    { id: 'balc', f: 2, name: 'Балкон', x0: 6, z0: 1, x1: 10, z1: 5, type: 'wood', win: [{ axis: 'x', at: 10, u: 3, view: true }], arch: { x: 6, z: 3, axis: 'x' }, door: { x: 10, z: 3, axis: 'x', k: 'kExit', exit: true } },
    { id: 'stairs2', f: 2, name: 'Лестница (2-й)', x0: 6, z0: -2, x1: 10, z1: 2, type: 'wood', arch: { x: 6, z: 0, axis: 'x' }, down: { at: [8, 0], to: 'stairs1' } }
  ],
  cabinets: [
    { id: 'cabA', f: 1, x: -13.8, z: 0, axis: 'x', k: 'k5', puzzle: false },
    { id: 'cabB', f: 1, x: -3.5, z: -10.8, axis: 'z', k: null, puzzle: true },
    { id: 'cabC', f: 2, x: -13.8, z: -4, axis: 'x', k: null, puzzle: false }
  ],
  keys: [
    { id: 'k1', f: 1, x: -10, z: -2 }, { id: 'k2', f: 1, x: -10, z: 3 },
    { id: 'k3', f: 1, x: -3.5, z: -8 }, { id: 'k4', f: 2, x: -10, z: -2 },
    { id: 'kExit', f: 2, x: -3.5, z: -8, fromCabinet: 'cabB' }
  ],
  start: { x: 0, z: 0, f: 1 }
};

// ==================== HEALTH ====================
class HealthSystem {
  constructor() {
    this.hp = 100; this.cap = 100;
    this.pulse = 65; this.target = 65;
    this.fear = 0; this.fearTimer = 0; this.regenAcc = 0; this.beatPhase = 0; this.invuln = 0;
    this.speedMul = 1; this.speedTimer = 0; this.stamina = 100; this.running = false;
    this.heartGain = 0;
  }
  update(dt) {
    this.pulse = lerp(this.pulse, this.target, dt * 1.6);
    if (this.fear > 0) {
      this.fearTimer -= dt; this.speedTimer += dt;
      this.speedMul = Math.max(0.8, 1.25 - 0.03 * this.speedTimer);
      if (this.fearTimer <= 0) { this.fear = 0; this.target = 65; this.cap = 100; this.regenAcc = -10; }
    } else {
      this.speedMul = lerp(this.speedMul, 1, dt * 2.5);
      this.regenAcc += dt;
      if (this.pulse < 80 && this.regenAcc >= 2 && this.hp < this.cap) {
        this.regenAcc = 0; this.hp = Math.min(this.cap, this.hp + 1); Sfx.play('heal', { vol: 0.25 });
      }
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running && this.hp > 0) this.stamina = Math.max(0, this.stamina - 22 * dt);
    else this.stamina = Math.min(100, this.stamina + 16 * dt);
    if (this.stamina <= 0) this.running = false;
    const wantGain = clamp((this.pulse - 80) / 60, 0, 1);
    this.heartGain = lerp(this.heartGain, wantGain, dt * 1.4);
    this.beatPhase += dt * this.pulse / 60;
    if (this.beatPhase >= 1) { this.beatPhase -= 1; if (this.heartGain > 0.05) Sfx.heart(this.pulse > 100); }
  }
  damage(a) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - a); this.invuln = 1.5; return true; }
  scare(level) {
    this.fear = level; this.fearTimer = 10;
    this.target = level === 2 ? 150 : 120;
    this.cap = level === 2 ? 50 : 80;
    this.hp = Math.min(this.hp, this.cap);
    this.speedMul = 1.25; this.speedTimer = 0;
    Sfx.play('heart_jump', { vol: 0.9 });
  }
  speed() { return this.speedMul * (this.running && this.stamina > 0 ? 1.5 : 1); }
}

// ==================== GAME1 ====================
export const Game1 = {
  state: 'off', ctx: null, B: null, engine: null, scene: null, camera: null, canvas: null, container: null,
  player: null, stats: { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false },
  _started: false, _listeners: [], _timers: [], _introT: 0, _deathT: 0, _deathPhase: 0,
  _roomShown: '', _loadMus: null, profile: {}, _keys: {}, _jv: { x: 0, y: 0 },
  flash: null, amb: null, dirLight: null, shadowGen: null, pipe: null, glow: null,
  hfl: null, hpEl: null, roomEl: null, stuckEl: null, stuckFill: null, dmgEl: null, tipEl: null,
  fadeEl: null, loseEl: null, streamEl: null, hud: null,

  async start(payload = {}) {
    if (this._started) return; this._started = true;
    L('start', 'запуск классического режима', ['Game1.start()']);
    this.profile = Object.assign({ difficulty: 'normal', quality: 'high', shake: 0.6, hints: true, subtitles: true }, payload);
    this.container = $('game-container');
    if (!this.container) { L('no-container', 'game-container не найден', [], null, 'error'); this._started = false; return; }
    this.container.innerHTML = ''; this.container.style.filter = '';
    this.stats = { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false };
    const ld = this._buildLoader();
    try {
      try { window.SoundsEngine?.stopAll(); } catch (e) {}
      try { window.Settings?.init?.(); window.Settings?.apply?.(); } catch (e) {}
      try { window.SoundsEngine?.init(); } catch (e) {}
      Sfx.urls = await this._soundUrls();
      await this._load(ld);
      ld.done();
      this._initScene();
      this._initModules();
      this._buildHUD();
      this._bindInput();
      this.state = 'intro'; this._introT = 0;
      Mu.play('mansion_show', 1, 1);
      this.engine.runRenderLoop(() => this._tick());
      this._onResize = () => { try { this.engine.resize(); } catch (e) {} };
      addEventListener('resize', this._onResize);
      L('started', 'игра запущена', ['runRenderLoop()']);
    } catch (err) {
      L('start-fail', 'ошибка запуска', ['Game1.start()'], err, 'error');
      ld.fail((err && err.message) || String(err));
    }
  },

  // ---------- ЗАГРУЗЧИК 1:1 index ----------
  _buildLoader() {
    const st = document.createElement('style');
    st.textContent = `
      #g1-load{position:absolute;inset:0;background:#000;z-index:2000;overflow:hidden;opacity:1;transition:opacity .5s ease;}
      #g1-load-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;}
      #g1-load-redveil{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:0;
        background:radial-gradient(ellipse at center,rgba(150,0,0,.5) 0%,rgba(75,0,0,.72) 60%,rgba(28,0,0,.9) 100%);
        transition:opacity 1.5s cubic-bezier(.4,0,.2,1);}
      #g1-load.err #g1-load-redveil{opacity:1;}
      #g1-load-status{position:absolute;bottom:22px;right:22px;z-index:3;text-align:right;font-size:13px;line-height:1.7;
        color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.95);max-width:min(62vw,360px);font-family:'WolandFont',monospace;}
      #g1-load-line1,#g1-load-line2{display:block;font-weight:bold;}
      #g1-load-line3{display:none;color:#ff5555;font-weight:bold;}
      #g1-load-line4{display:none;color:#88ccff;font-size:11px;margin-top:4px;}
      #g1-load-line4.on{display:block;}
      #g1-load-eta{display:none;color:#aaa;font-size:10px;margin-top:2px;font-style:italic;}
      #g1-load-eta.on{display:block;}
      #g1-load-retry-wrap{display:none;margin-top:10px;}
      #g1-load-retry{background:rgba(120,0,0,.8);border:2px solid #ff3333;color:#fff;padding:8px 20px;border-radius:6px;
        cursor:pointer;font-family:inherit;font-size:13px;font-weight:bold;letter-spacing:1px;transition:background .2s,transform .1s;}
      #g1-load-retry:hover{background:rgba(180,0,0,.9);}
      #g1-load-retry:active{transform:scale(.96);}
      #g1-load.err #g1-load-line1,#g1-load.err #g1-load-line2{color:#ff6b6b;}
      #g1-load.err #g1-load-line3{display:block;}
      #g1-load.err #g1-load-retry-wrap{display:block;}`;
    document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'g1-load';
    root.innerHTML = `
      <canvas id="g1-load-gl"></canvas>
      <div id="g1-load-redveil"></div>
      <div id="g1-load-status">
        <span id="g1-load-line1">Проверка...</span>
        <span id="g1-load-line2"></span>
        <span id="g1-load-line3"></span>
        <span id="g1-load-line4"></span>
        <span id="g1-load-eta"></span>
        <span id="g1-load-retry-wrap"><button id="g1-load-retry" type="button">Повторить</button></span>
      </div>`;
    this.container.appendChild(root);
    const tunnel = createTunnel(root.querySelector('#g1-load-gl'));
    if (tunnel) tunnel.start();
    // музыка загрузки как в index
    let loadMus = null;
    Sfx.load('menu_loading').then(() => { loadMus = Sfx.play('menu_loading', { loop: true, vol: 0.85, bus: 'music', fadeIn: 0.4 }); });
    const eta = { samples: [], speed: null, timer: null, loaded: 0, total: 0, last: '' };
    const el = {
      root, tunnel, loadMusHolder: () => loadMus,
      l1: root.querySelector('#g1-load-line1'), l2: root.querySelector('#g1-load-line2'),
      l3: root.querySelector('#g1-load-line3'), l4: root.querySelector('#g1-load-line4'),
      etaEl: root.querySelector('#g1-load-eta'), retry: root.querySelector('#g1-load-retry-wrap')
    };
    const fmt = sec => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60;
      return m + ':' + String(s).padStart(2, '0'); };
    eta.timer = setInterval(() => {
      const t = performance.now() / 1000;
      const rem = Math.max(0, eta.total - eta.loaded);
      if (rem <= 0) { if (eta.last !== '0:00') { el.etaEl.classList.add('on'); el.etaEl.textContent = 'Осталось: ~0:00'; eta.last = '0:00'; } return; }
      if (!eta.speed || eta.speed < 1000) { el.etaEl.classList.add('on'); el.etaEl.textContent = 'Осталось: расчёт...'; return; }
      const txt = 'Осталось: ~' + fmt(rem / eta.speed);
      if (txt !== eta.last) { el.etaEl.classList.add('on'); el.etaEl.textContent = txt; eta.last = txt; }
    }, 1000);
    const api = {
      set(done, total, stage) {
        eta.loaded = done; eta.total = total;
        el.l2.textContent = (done / 1048576).toFixed(1) + ' / ' + (total / 1048576).toFixed(1) + ' МБ';
        if (stage) el.l1.textContent = stage;
        const t = performance.now() / 1000;
        eta.samples.push([t, done]);
        while (eta.samples.length > 2 && t - eta.samples[0][0] > 3) eta.samples.shift();
        if (eta.samples.length >= 2) {
          const a = eta.samples[0], b = eta.samples[eta.samples.length - 1];
          const dt = b[0] - a[0], db = b[1] - a[1];
          if (dt >= 0.4 && db >= 0) eta.speed = eta.speed === null ? db / dt : eta.speed * 0.7 + (db / dt) * 0.3;
        }
      },
      line4(txt) { if (txt) { el.l4.classList.add('on'); el.l4.textContent = txt; } else { el.l4.classList.remove('on'); el.l4.textContent = ''; } },
      fail(msg) {
        if (tunnel) tunnel.setError(true);
        root.classList.add('err');
        el.l3.textContent = msg;
        Sfx.stop(loadMus, 0.8);
        clearInterval(eta.timer);
      },
      done() {
        clearInterval(eta.timer);
        el.l1.textContent = 'Готово!';
        el.etaEl.classList.add('on'); el.etaEl.textContent = 'Осталось: ~0:00';
        if (tunnel) tunnel.boost();
        Sfx.stop(loadMus, 1.2);
        setTimeout(() => {
          if (tunnel) tunnel.stop();
          root.style.opacity = '0';
          setTimeout(() => root.remove(), 520);
        }, 600);
      },
      retry(fn) { el.retry.querySelector('button').onclick = fn; }
    };
    api.retry(() => { this.stop(); this.start(this.profile); });
    return api;
  },
  async _soundUrls() {
    try {
      const r = await fetch('./load.json?t=' + Date.now(), { cache: 'no-store' });
      const j = await r.json();
      const out = {};
      const norm = o => Object.entries(o || {}).forEach(([k, v]) => { out[String(k).trim()] = String(v.url).trim(); });
      norm(j.sounds); norm(j['sounds ']); norm(j.textures); norm(j['textures ']);
      Object.assign(out, EXTRA_ASSETS);
      return out;
    } catch (e) { return Object.assign({}, EXTRA_ASSETS); }
  },
  async _load(ld) {
    ld.set(0, 1, 'Проверка...');
    // размеры модулей
    const modSizes = {}; let total = 0;
    for (const m of MODULES) {
      try { const r = await fetch(m.url, { cache: 'force-cache' }); const b = await r.blob(); modSizes[m.url] = b.size; total += b.size; }
      catch (e) { modSizes[m.url] = 40000; total += 40000; }
    }
    const texIds = ['game_bg', 'health', 'health_bg', 'gameboy', 'voland_portrait', 'lmtv', 'good_night'];
    const sizes = { game_bg: 352256, health: 2278298, health_bg: 864256, gameboy: 1443840, voland_portrait: 1363149, lmtv: 4645458, good_night: 900000 };
    texIds.forEach(id => total += sizes[id] || 200000);
    CRITICAL_SOUNDS.forEach(() => total += 150000);
    let done = 0;
    // модули + контракт
    for (const m of MODULES) {
      ld.set(done, total, 'Блок: ' + m.url.replace('./', ''));
      let mod = null;
      try { mod = await import(m.url + '?t=' + Date.now()); }
      catch (e) { throw new Error('Блок не найден: ' + m.url); }
      const miss = [];
      m.need.forEach(k => { if (!(k in mod)) miss.push(k); });
      if (!miss.length && m.methods) {
        const obj = mod[m.need[0] === 'Physics' ? 'Physics' : m.need[0] === 'Logic' ? 'Logic' : null];
        m.methods.forEach(fn => { if (typeof obj?.[fn] !== 'function') miss.push(fn + '()'); });
      }
      if (miss.length) throw new Error(m.url + ': отсутствует ' + miss.join(', '));
      this['_' + m.key + 'Mod'] = mod;
      done += modSizes[m.url] || 40000;
      ld.set(done, total);
    }
    ld.line4('Проверено блоков: 3/3');
    // текстуры
    for (const id of texIds) {
      ld.set(done, total, 'Текстура: ' + id);
      if (!window.GameAssets) window.GameAssets = {};
      if (!window.GameAssets[id]) {
        try {
          const r = await fetch(Sfx.urls[id] || ('./Текстуры/Игра/' + id + '.png'), { cache: 'force-cache' });
          if (r.ok) {
            const b = await r.blob();
            window.GameAssets[id] = URL.createObjectURL(b);
            done += b.size;
          } else done += sizes[id] || 200000;
        } catch (e) { done += sizes[id] || 200000; }
      } else done += sizes[id] || 200000;
      ld.set(done, total);
    }
    // звуки
    let n = 0;
    for (const id of CRITICAL_SOUNDS) {
      n++;
      if (n % 6 === 0) ld.set(done, total, 'Звуки: ' + n + '/' + CRITICAL_SOUNDS.length);
      if (!Sfx.buf(id)) await Sfx.load(id);
      done += 150000;
    }
    ld.line4('');
    ld.set(total, total, 'Проверка целостности...');
    await new Promise(r => setTimeout(r, 300));
  },

  // ---------- сцена ----------
  _initScene() {
    const B = this.B = window.BABYLON;
    this.canvas = document.createElement('canvas'); this.canvas.id = 'g1-cv';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none;background:#000;';
    this.container.appendChild(this.canvas);
    this.engine = new B.Engine(this.canvas, true, { stencil: true }, false);
    this.engine.setHardwareScalingLevel({ low: 1.6, mid: 1.2, high: 0.95 }[this.profile.quality] || 1.1);
    this.scene = new B.Scene(this.engine);
    this.scene.clearColor = new B.Color4(0.02, 0.015, 0.035, 1);
    this.scene.fogMode = B.Scene.FOGMODE_EXP2; this.scene.fogDensity = 0.02;
    this.scene.fogColor = new B.Color3(0.06, 0.05, 0.1);
    this.camera = new B.FreeCamera('cam', new B.Vector3(0, 1.6, 0), this.scene);
    this.camera.minZ = 0.05; this.camera.maxZ = 160; this.camera.fov = 1.15;
    this.camera.inputs.clear(); this.scene.activeCamera = this.camera;
    this.amb = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), this.scene);
    this.amb.intensity = 0.72; this.amb.diffuse = new B.Color3(0.62, 0.6, 0.78);
    this.amb.groundColor = new B.Color3(0.2, 0.17, 0.26);
    this.dirLight = new B.DirectionalLight('dir', new B.Vector3(-0.4, -1, -0.3), this.scene);
    this.dirLight.intensity = 0.45; this.dirLight.diffuse = new B.Color3(0.7, 0.7, 0.9);
    this.dirLight.position = new B.Vector3(20, 30, 20);
    try {
      this.shadowGen = new B.ShadowGenerator(1024, this.dirLight);
      this.shadowGen.useBlurExponentialShadowMap = true; this.shadowGen.blurKernel = 16;
    } catch (e) {}
    this.flash = new B.SpotLight('flash', new B.Vector3(0, 0, 0), new B.Vector3(0, 0, 1), Math.PI / 3.4, 8, this.scene);
    this.flash.diffuse = new B.Color3(1, 0.96, 0.85); this.flash.intensity = 0; this.flash.range = 26;
    this.flashCone = B.MeshBuilder.CreateCylinder('cone', { diameterTop: 3.4, diameterBottom: 0.12, height: 10, tessellation: 16 }, this.scene);
    const coneM = new B.StandardMaterial('coneM', this.scene);
    coneM.emissiveColor = new B.Color3(1, 0.92, 0.7); coneM.alpha = 0.07; coneM.disableLighting = true; coneM.backFaceCulling = false;
    this.flashCone.material = coneM; this.flashCone.isPickable = false; this.flashCone.setEnabled(false);
    try { this.glow = new B.GlowLayer('gl', this.scene); this.glow.intensity = 0.7; } catch (e) {}
    try {
      this.pipe = new B.DefaultRenderingPipeline('pp', true, this.scene, [this.camera]);
      this.pipe.fxaaEnabled = true; this.pipe.bloomEnabled = true;
      this.pipe.bloomThreshold = 0.6; this.pipe.bloomWeight = 0.5; this.pipe.bloomKernel = 48;
      this.pipe.grainEnabled = true; if (this.pipe.grain) { this.pipe.grain.intensity = 6; this.pipe.grain.animated = true; }
      this.pipe.imageProcessing.contrast = 1.25; this.pipe.imageProcessing.exposure = 1.05;
      this.pipe.imageProcessing.toneMappingEnabled = true;
      this.pipe.imageProcessing.vignetteEnabled = true; this.pipe.imageProcessing.vignetteWeight = 3.2;
    } catch (e) {}
  },
  _initModules() {
    const ctx = this.ctx = {
      B: this.B, scene: this.scene, camera: this.camera, engine: this.engine,
      canvas: this.canvas, container: this.container, C, L, Sfx, Mu,
      hud: null, stats: this.stats, events: [], profile: this.profile,
      state: { mode: 'intro', player: null, boos: [], voland: null, boss: null, time: 0 },
      emit: ev => ctx.events.push(ev),
      MapData: null, map: null, Physics: null, Logic: null
    };
    ctx.MapData = this._mapMod.MapData || MAP;
    const built = this._mapMod.buildWorld(this.B, this.scene, ctx);
    ctx.map = built;
    ctx.Physics = this._physicsMod.Physics; this._physicsMod.Physics.init(ctx);
    ctx.Logic = this._logicMod.Logic; this._logicMod.Logic.init(ctx);
    if (!ctx.state.player) throw new Error('logic.js не создал ctx.state.player');
  },

  // ---------- HUD ----------
  _buildHUD() {
    const st = document.createElement('style');
    st.textContent = `
      #g1-hud{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'WolandFont',monospace;transition:opacity .5s}
      #g1-hud button,#g1-joy{pointer-events:auto}
      #g1-room{position:absolute;top:8px;left:14px;font-size:20px;font-weight:900;color:#fff;opacity:0;text-shadow:0 2px 8px #000}
      #g1-heart{position:absolute;left:14px;top:38px;width:84px;height:84px}
      #g1-heart svg{width:100%;height:100%;filter:drop-shadow(0 4px 10px rgba(0,0,0,.6))}
      #g1-heart .hbg{fill:#3a3a42}#g1-heart .hfl{fill:#e02434;transform-origin:50% 52%}
      #g1-hp{position:absolute;left:16px;top:124px;color:#fff;font-size:12px;font-weight:800;text-shadow:0 1px 3px #000}
      #g1-pause{position:absolute;top:8px;left:50%;transform:translateX(-50%);width:46px;height:36px;border-radius:11px;background:rgba(12,9,18,.6);border:1px solid rgba(217,164,65,.45);color:#f4d488;font-size:15px}
      #g1-controls{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .8s}
      #g1-controls.on{opacity:1}
      .gb1{position:absolute;width:62px;height:62px;border-radius:50%;background:rgba(40,10,15,.55);border:2px solid #a33;color:#fff;font-size:26px;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none}
      .gb1.held{background:rgba(150,40,40,.8);border-color:#f55}
      #g1-joy{position:absolute;left:16px;bottom:16px;width:122px;height:122px;border-radius:50%;background:rgba(255,255,255,.05);border:2px solid rgba(255,120,120,.45)}
      #g1-jn{position:absolute;left:50%;top:50%;width:52px;height:52px;border-radius:50%;background:rgba(200,40,50,.75);transform:translate(-50%,-50%)}
      #g1-gb{position:absolute;right:8px;bottom:-92px;width:168px;height:230px;filter:drop-shadow(0 6px 16px rgba(0,0,0,.85))}
      #g1-gb img{width:100%;height:100%;object-fit:contain}
      #g1-gbc{position:absolute;left:12%;top:9%;width:76%;height:44%;background:#9bbc0f;border:2px solid #0f380f;border-radius:3px;image-rendering:pixelated}
      #g1-stuck{position:absolute;left:50%;top:58%;transform:translateX(-50%);width:200px;height:10px;border-radius:6px;background:rgba(0,0,0,.6);border:2px solid #f55;display:none}
      #g1-stuck i{display:block;height:100%;width:0;background:linear-gradient(90deg,#f55,#fa0)}
      #g1-dmg{position:absolute;inset:0;box-shadow:inset 0 0 90px rgba(200,0,0,0);transition:box-shadow .3s}
      #g1-vign{position:absolute;inset:0;box-shadow:inset 0 0 140px rgba(0,0,0,.72)}
      #g1-tip{position:absolute;left:50%;top:62%;transform:translateX(-50%);color:#f4d488;font-size:13px;font-weight:800;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .5s}
      #g1-stream{position:absolute;inset:0;background:#000;display:none;align-items:center;justify-content:center;z-index:60}
      #g1-stream img{width:100vw;height:auto}
      #g1-lose{position:absolute;inset:0;display:none;z-index:70;background:#000 center/100% auto no-repeat;opacity:0;transition:opacity .6s}
      #g1-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:72;transition:opacity 1.5s}
      #g1-res{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(5,4,7,.97);z-index:80;color:#fff;pointer-events:auto;flex-direction:column;gap:10px}
      #g1-res h2{font-size:38px;letter-spacing:3px}#g1-res .rs{font-size:16px;color:#ccc}
      #g1-res button{margin-top:12px;padding:12px 32px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font-family:inherit;font-size:15px;cursor:pointer}
      #g1-pov{position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px;background:rgba(4,3,7,.9);z-index:85;color:#fff;pointer-events:auto}
      #g1-pov button{padding:12px 30px;background:linear-gradient(135deg,#800000,#400000);border:2px solid #f00;color:#fff;border-radius:10px;font-family:inherit;cursor:pointer}`;
    document.head.appendChild(st);
    const hud = document.createElement('div'); hud.id = 'g1-hud';
    hud.innerHTML = `
      <div id="g1-room"></div>
      <div id="g1-pause">❚❚</div>
      <div id="g1-heart"><svg viewBox="0 0 100 92"><path class="hbg" d="M50 88C20 66 6 50 6 32 6 17 17 6 31 6c8 0 15 4 19 10 4-6 11-10 19-10 14 0 25 11 25 26 0 18-14 34-44 56z"/><path class="hfl" d="M50 88C20 66 6 50 6 32 6 17 17 6 31 6c8 0 15 4 19 10 4-6 11-10 19-10 14 0 25 11 25 26 0 18-14 34-44 56z"/></svg></div>
      <div id="g1-hp">100 HP</div>
      <div id="g1-vign"></div><div id="g1-dmg"></div><div id="g1-tip"></div>
      <div id="g1-stuck"><i></i></div>
      <div id="g1-controls">
        <div id="g1-joy"><div id="g1-jn"></div></div>
        <div class="gb1" id="gb-fl" style="right:16px;bottom:150px">🔦</div>
        <div class="gb1" id="gb-vc" style="right:90px;bottom:180px">🌀</div>
        <div class="gb1" id="gb-rn" style="right:16px;bottom:224px">🏃</div>
        <div class="gb1" id="gb-us" style="right:90px;bottom:96px">✋</div>
        <div class="gb1" id="gb-gb" style="left:16px;bottom:150px;width:52px;height:52px;font-size:22px">📟</div>
      </div>
      <div id="g1-gb"><img src="${window.GameAssets?.gameboy || './Текстуры/gameboy/gameboy.png'}" alt="" onerror="this.style.display='none'"><canvas id="g1-gbc" width="140" height="88"></canvas></div>
      <div id="g1-stream"><img src="${window.GameAssets?.voland_portrait || './Текстуры/Воланд/Воланд.png'}" alt="" onerror="this.style.display='none'"></div>
      <div id="g1-lose"></div><div id="g1-fade"></div>
      <div id="g1-res"><h2></h2><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><div class="rs"></div><button id="g1-resbtn">В меню</button></div>
      <div id="g1-pov"><h2 style="letter-spacing:4px">ПАУЗА</h2><button id="g1-pov1">Продолжить</button><button id="g1-pov2">В меню</button></div>`;
    this.container.appendChild(hud);
    this.hud = hud;
    this.hfl = hud.querySelector('.hfl'); this.hpEl = $('g1-hp'); this.roomEl = $('g1-room');
    this.stuckEl = $('g1-stuck'); this.stuckFill = hud.querySelector('#g1-stuck i');
    this.dmgEl = $('g1-dmg'); this.tipEl = $('g1-tip'); this.fadeEl = $('g1-fade');
    this.loseEl = $('g1-lose'); this.streamEl = $('g1-stream');
    this.ctx.hud = this._hudAPI();
    $('g1-pause').onclick = () => this._pause();
    $('g1-pov1').onclick = () => this._pause(false);
    $('g1-pov2').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
    $('g1-resbtn').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
    if (this.profile.hints) this._tip('Клик/свайп — обзор · WASD/джойстик — ходьба · ✋ — действие');
  },
  _hudAPI() {
    return {
      heart: (hp, cap, beat) => {
        const s = (0.25 + 0.75 * clamp(hp / cap, 0, 1)) * (1 + 0.1 * beat);
        if (this.hfl) this.hfl.style.transform = `scale(${s.toFixed(3)})`;
        if (this.hpEl) this.hpEl.textContent = Math.ceil(hp) + ' HP';
      },
      room: name => this._roomName(name),
      stuck: v => { if (this.stuckEl) this.stuckEl.style.display = v > 0.02 ? 'block' : 'none';
        if (this.stuckFill) this.stuckFill.style.width = (v * 100) + '%'; },
      damage: () => { if (!this.dmgEl) return; this.dmgEl.style.boxShadow = 'inset 0 0 110px rgba(220,0,0,.85)';
        setTimeout(() => this.dmgEl.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)', 350); },
      controls: on => $('g1-controls')?.classList.toggle('on', !!on),
      tip: t => this._tip(t),
      stream: () => { if (!this.streamEl) return; this.streamEl.style.display = 'flex';
        setTimeout(() => { this.streamEl.style.display = 'none'; }, 600); },
      gb: (stats, radar) => this._gb(stats, radar)
    };
  },
  _tip(t) { if (!this.tipEl) return; this.tipEl.textContent = t || ''; this.tipEl.style.opacity = '1';
    clearTimeout(this._tipT); this._tipT = setTimeout(() => this.tipEl.style.opacity = '0', 3200); },
  _roomName(name) {
    if (!this.roomEl) return;
    this.roomEl.textContent = name;
    this.roomEl.style.transition = `opacity ${C.ROOM_NAME.appear}s`;
    this.roomEl.style.opacity = '1';
    clearTimeout(this._rnT);
    this._rnT = setTimeout(() => { this.roomEl.style.transition = `opacity ${C.ROOM_NAME.fade}s`; this.roomEl.style.opacity = '0'; },
      (C.ROOM_NAME.appear + C.ROOM_NAME.hold) * 1000);
  },
  _gb(stats, radar) {
    const cv = $('g1-gbc'); if (!cv) return; const c = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    c.fillStyle = '#9bbc0f'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0f380f'; c.font = 'bold 11px monospace'; c.textAlign = 'left';
    const t = Math.floor(stats.time);
    c.fillText('TIME ' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'), 4, 12);
    c.fillText('COINS ' + stats.coins, 4, 25);
    c.fillText('BOOS  ' + stats.boos + '/' + C.BOO_TOTAL, 4, 38);
    c.fillText('KEYS  ' + stats.keys + '/5', 4, 51);
    c.fillText('DOORS ' + stats.doors + '/' + C.DOORS_TOTAL, 4, 64);
    if (radar && radar.length) {
      const rx = W - 26, ry = H - 26;
      c.strokeStyle = 'rgba(15,56,15,.6)'; c.beginPath(); c.arc(rx, ry, 20, 0, 7); c.stroke();
      radar.forEach(r => { c.fillStyle = r.kind === 'voland' ? '#7a0e14' : '#0f380f';
        c.beginPath(); c.arc(rx + clamp(r.x, -1, 1) * 18, ry + clamp(r.z, -1, 1) * 18, r.kind === 'voland' ? 3 : 2, 0, 7); c.fill(); });
    }
  },

  // ---------- ввод ----------
  _bindInput() {
    const keys = {}; this._keys = keys;
    const kd = e => { keys[e.code] = true; if (this.state !== 'play') return;
      if (e.code === 'KeyF') this._flash(); if (e.code === 'KeyV') this._vac();
      if (e.code === 'KeyE' || e.code === 'Space') this.ctx.Logic.interact(this.ctx);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { const p = this.ctx.state.player; if (p) p.health.running = true; $('gb-rn')?.classList.add('held'); } };
    const ku = e => { keys[e.code] = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { const p = this.ctx.state.player; if (p) p.health.running = false; $('gb-rn')?.classList.remove('held'); } };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    this._listeners.push(['keydown', kd, document], ['keyup', ku, document]);
    let drag = false, lx = 0, ly = 0;
    const mm = e => { if (this.state !== 'play') return;
      if (document.pointerLockElement === this.canvas) { const p = this.ctx.state.player; p.yaw -= e.movementX * 0.0022; p.pitch = clamp(p.pitch - e.movementY * 0.0022, -1.45, 1.45); }
      else if (drag) { const p = this.ctx.state.player; p.yaw -= (e.clientX - lx) * 0.004; p.pitch = clamp(p.pitch - (e.clientY - ly) * 0.004, -1.45, 1.45); lx = e.clientX; ly = e.clientY; } };
    const md = e => { if (this.state !== 'play') return; Sfx.E()?.ctx?.resume?.();
      if (e.button === 2) { this._vac(); return; }
      drag = true; lx = e.clientX; ly = e.clientY;
      if (!document.pointerLockElement) { try { this.canvas.requestPointerLock(); } catch (x) {} } };
    const mu = () => { drag = false; };
    document.addEventListener('mousemove', mm); document.addEventListener('mousedown', md); document.addEventListener('mouseup', mu);
    this._listeners.push(['mousemove', mm, document], ['mousedown', md, document], ['mouseup', mu, document]);
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    const joy = $('g1-joy'), knob = $('g1-jn'); const jv = { x: 0, y: 0 }; let jid = null;
    joy?.addEventListener('touchstart', e => { jid = e.changedTouches[0].identifier; }, { passive: true });
    joy?.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) {
      const r = joy.getBoundingClientRect();
      jv.x = clamp((t.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1);
      jv.y = clamp((t.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1);
      knob.style.transform = `translate(calc(-50% + ${jv.x * 30}px), calc(-50% + ${jv.y * 30}px))`; } }, { passive: true });
    joy?.addEventListener('touchend', () => { jid = null; jv.x = jv.y = 0; knob.style.transform = 'translate(-50%,-50%)'; });
    this._jv = jv;
    let cid = null, cx = 0, cy = 0;
    this.canvas.addEventListener('touchstart', e => { Sfx.E()?.ctx?.resume?.(); if (cid === null) { const t = e.changedTouches[0]; cid = t.identifier; cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === cid && this.state === 'play') {
      const p = this.ctx.state.player; p.yaw -= (t.clientX - cx) * 0.0045; p.pitch = clamp(p.pitch - (t.clientY - cy) * 0.0045, -1.45, 1.45); cx = t.clientX; cy = t.clientY; } }, { passive: true });
    this.canvas.addEventListener('touchend', () => { cid = null; });
    const bind = (id, fn) => { const el = $(id); if (!el) return;
      el.addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false });
      el.addEventListener('click', fn); };
    bind('gb-fl', () => this._flash()); bind('gb-vc', () => this._vac());
    bind('gb-us', () => this.ctx?.Logic?.interact(this.ctx));
    bind('gb-gb', () => { const g = $('g1-gb'); if (g) g.style.display = g.style.display === 'none' ? 'block' : 'none'; Sfx.play('gameboy_message', { vol: 0.6 }); });
    const rn = $('gb-rn');
    if (rn) { const on = e => { e?.preventDefault?.(); const p = this.ctx?.state?.player; if (p) p.health.running = true; rn.classList.add('held'); };
      const off = () => { const p = this.ctx?.state?.player; if (p) p.health.running = false; rn.classList.remove('held'); };
      rn.addEventListener('touchstart', on, { passive: false }); rn.addEventListener('touchend', off); rn.addEventListener('touchcancel', off);
      rn.addEventListener('mousedown', on); rn.addEventListener('mouseup', off); }
  },
  _flash() {
    const p = this.ctx?.state?.player; if (!p || this.state !== 'play') return;
    p.flashlightOn = !p.flashlightOn;
    Sfx.play(p.flashlightOn ? 'flashlight_on' : 'flashlight_off', { vol: 0.7 });
    this.ctx.Physics?.flashlight(p.flashlightOn);
    this.ctx.Logic?.flashToggle?.(this.ctx);
  },
  _vac() {
    const p = this.ctx?.state?.player; if (!p || this.state !== 'play') return;
    p.vacuumOn = !p.vacuumOn;
    if (p.vacuumOn) Sfx.vacuumOn(); else Sfx.vacuumOff();
    this.ctx.Physics?.setVacuum(p.vacuumOn, p);
  },
  _pause(force) {
    if (this.state === 'paused') {
      this.state = 'play'; this.ctx.Logic?.setPaused(false);
      $('g1-pov').style.display = 'none';
      try { Sfx.E()?.ctx?.resume(); } catch (e) {}
      this._last = performance.now();
    } else if (this.state === 'play') {
      this.state = 'paused'; this.ctx.Logic?.setPaused(true);
      $('g1-pov').style.display = 'flex';
      try { Sfx.E()?.ctx?.suspend(); } catch (e) {}
    }
  },

  // ---------- цикл ----------
  _tick() {
    const now = performance.now(); let dt = Math.min(0.05, (now - (this._last || now)) / 1000); this._last = now;
    try {
      if (this.state === 'intro') this._intro(dt);
      else if (this.state === 'play') this._play(dt);
      else if (this.state === 'dead') this._death(dt);
      else if (this.state === 'won') this._wint(dt);
      this._camera(dt);
      this._drain();
      this.ctx?.Physics?.update?.(dt, this.ctx);
      this.scene.render();
    } catch (e) { L('tick-err', 'ошибка кадра', ['_tick()'], e, 'error'); }
  },
  _intro(dt) {
    this._introT += dt; const t = this._introT, MD = this.ctx.MapData, cam = this.camera;
    const rooms = MD.floors ? MD.floors[1].rooms : MAP.rooms.filter(r => r.f === 1);
    const r1 = rooms.find(r => r.type === 'room' || r.type === 'carpet') || rooms[0];
    const r2 = rooms.filter(r => r.type === 'room' || r.type === 'carpet')[1] || rooms[1];
    const hall = rooms.find(r => r.type === 'hall' || r.type === 'floor') || rooms[0];
    const ctr = r => ({ x: (r.x0 !== undefined ? (r.x0 + r.x1) / 2 : r.x + r.w / 2), z: (r.z0 !== undefined ? (r.z0 + r.z1) / 2 : r.z + r.d / 2) });
    const keys = [
      { t: C.INTRO.room1, p: ctr(r1), look: ctr(r1), y: 2.1, orb: 0.9 },
      { t: C.INTRO.room2, p: ctr(r2), look: ctr(r2), y: 2.1, orb: -0.9 },
      { t: C.INTRO.hall1, p: { x: hall.x0 !== undefined ? hall.x0 + 1 : hall.x + 1, z: hall.z1 !== undefined ? hall.z1 - 1 : hall.z + hall.d - 1 }, look: ctr(hall), y: 3.2, orb: 0.5 },
      { t: C.INTRO.hall2, p: { x: hall.x1 !== undefined ? hall.x1 - 1 : hall.x + hall.w - 1, z: hall.z0 !== undefined ? hall.z0 + 1 : hall.z + 1 }, look: ctr(hall), y: 3.6, orb: -0.5 },
      { t: C.INTRO.fp, p: null, look: null, y: 1.6, orb: 0 }
    ];
    let i = 0; while (i < keys.length - 1 && t >= keys[i + 1].t) i++;
    const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
    const seg = Math.max(0.4, b.t - a.t);
    const k = clamp((t - a.t) / seg, 0, 1), e = k * k * (3 - 2 * k);
    if (i >= 4) {
      const sp = MD.spawn || MAP.start;
      cam.position.set(sp.x, 1.6, sp.z);
      cam.rotation.set(0, sp.yaw ?? 0, 0);
      if (!this._ctrlOn && t >= C.INTRO.unlock) {
        this._ctrlOn = true; this.state = 'play'; this.ctx.state.mode = 'play';
        this.ctx.hud.controls(true);
        this._roomName(this.ctx.Logic?.roomName?.(this.ctx) || 'Главный холл');
        Mu.stop(0.8);
        this.ctx.Logic?.onUnlock?.(this.ctx);
      }
      return;
    }
    const ang = (a.orb || 0) * e;
    const px = a.p.x + Math.cos(ang + 1.2) * 2.2, pz = a.p.z + Math.sin(ang + 1.2) * 2.2;
    const bx = b.p ? b.p.x + Math.cos(b.orb || 0) * 2.2 : px, bz = b.p ? b.p.z + Math.sin(b.orb || 0) * 2.2 : pz;
    cam.position.set(lerp(px, bx, e), lerp(a.y, b.y, e), lerp(pz, bz, e));
    const lk = a.look || a.p;
    cam.rotation.set(0.12, Math.atan2(lk.x - cam.position.x, lk.z - cam.position.z), 0);
    if (i === 0 && t < 0.1) this._roomName(r1.name);
    if (Math.abs(t - keys[1].t) < dt) this._roomName(r2.name);
    if (Math.abs(t - keys[2].t) < dt) this._roomName(hall.name);
  },
  _play(dt) {
    this.ctx.state.time += dt; this.stats.time = this.ctx.state.time;
    this.ctx.Logic.update(dt, this.ctx);
    const p = this.ctx.state.player;
    this.ctx.hud.heart(p.health.hp, p.health.cap || 100, Math.max(0, Math.sin(p.health.beatPhase * Math.PI * 2)) * (p.health.pulse / 120));
    const radar = [];
    (this.ctx.state.boos || []).forEach(b => { if (!b.caught && b.f === p.f) radar.push({ x: (b.x - p.x) / 12, z: (b.z - p.z) / 12, kind: 'boo' }); });
    const v = this.ctx.state.voland;
    if (v && v.active && v.f === p.f) radar.push({ x: (v.x - p.x) / 12, z: (v.z - p.z) / 12, kind: 'voland' });
    this.ctx.hud.gb(this.stats, radar);
  },
  _drain() {
    const evs = this.ctx?.events; if (!evs || !evs.length) return;
    while (evs.length) {
      const ev = evs.shift();
      switch (ev.t) {
        case 'room': this._roomName(ev.name); break;
        case 'damage': this.ctx.hud.damage(); break;
        case 'stuck': this.ctx.hud.stuck(ev.v); break;
        case 'toast': this._tip(ev.msg); break;
        case 'streamer': this.ctx.hud.stream(); break;
        case 'death': if (this.state === 'play') this._die(); break;
        case 'win': if (this.state === 'play') this._win(); break;
      }
    }
  },
  _camera(dt) {
    const p = this.ctx?.state?.player; if (!p) return;
    const yB = (p.f - 1) * 4;
    if (this.state === 'dead' && this._deathPhase >= 1) {
      this.camera.position.set(p.x, yB + 0.35, p.z);
      this.camera.rotation.set(0, p.yaw, Math.PI / 2);
      return;
    }
    if (this.state === 'intro') return;
    const bob = p.alive !== false ? Math.sin(p.bob || 0) * 0.035 : 0;
    this.camera.position.set(p.x, yB + 1.6 + bob, p.z);
    this.camera.rotation.set(p.pitch || 0, p.yaw || 0, 0);
    this.flash.position.copyFrom(this.camera.position);
    const dir = new this.B.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
    this.flash.direction.copyFrom(dir);
    this.flash.intensity = p.flashlightOn ? 2.6 : 0;
    if (this.flashCone) {
      this.flashCone.setEnabled(p.flashlightOn);
      if (p.flashlightOn) {
        this.flashCone.position.copyFrom(this.camera.position);
        this.flashCone.rotation.copyFrom(this.camera.rotation);
        this.flashCone.rotate(this.B.Axis.X, Math.PI / 2, this.B.Space.LOCAL);
        this.flashCone.translate(this.B.Axis.Z, 5, this.B.Space.LOCAL);
      }
    }
  },
  _die() {
    if (this.state === 'dead') return;
    const p = this.ctx.state.player; p.alive = false;
    this.state = 'dead'; this.ctx.state.mode = 'dead'; this._deathT = 0; this._deathPhase = 0;
    this.ctx.Logic?.setPaused?.(true);
    Mu.stop(0.4); Sfx.vacuumOff();
    this.ctx.hud.controls(false);
    if (this.hud) this.hud.style.opacity = '0.25';
    try { const e = Sfx.E(); if (e) { e.setMasterVolume('effects', (e.volumes?.effects || 1) * 0.3); e.setMasterVolume('music', 1); } } catch (e) {}
  },
  _death(dt) {
    this._deathT += dt; const t = this._deathT;
    if (t >= C.DEATH.fall) this._deathPhase = 1;
    if (!this._dn && t >= C.DEATH.music) {
      this._dn = 1;
      Mu.play('lose_theme', 3, 1);
      if (this.loseEl) { this.loseEl.style.backgroundImage = `url('${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}')`;
        this.loseEl.style.display = 'block'; requestAnimationFrame(() => this.loseEl.style.opacity = '1'); }
      if (this.container) { this.container.style.transition = 'filter 1.5s ease';
        this.container.style.filter = 'grayscale(1) brightness(0.5) contrast(1.1)'; }
    }
    if (!this._fd && t >= C.DEATH.fadeStart) { this._fd = 1; if (this.fadeEl) this.fadeEl.style.opacity = '1'; }
    if (!this._rs && t >= C.DEATH.fadeStart + C.DEATH.fadeDur) { this._rs = 1; Mu.play('lose_results', 3, 0.9); this._results(false); }
  },
  _win() {
    if (this.state === 'won') return;
    this.state = 'won'; this.ctx.state.mode = 'won'; this._deathT = 0;
    this.ctx.Logic?.setPaused?.(true);
    Mu.stop(0.3); Sfx.vacuumOff();
    this.ctx.hud.controls(false);
    Mu.play('win_theme', 3, 1);
  },
  _wint(dt) {
    this._deathT += dt; const t = this._deathT;
    if (!this._fd && t >= C.WIN.fadeStart) { this._fd = 1; if (this.fadeEl) this.fadeEl.style.opacity = '1'; }
    if (!this._rs && t >= C.WIN.fadeStart + C.WIN.fadeDur) { this._rs = 1; Mu.play('win_results', 3, 0.9); this._results(true); }
  },
  _results(won) {
    const el = $('g1-res'); if (!el) return; el.style.display = 'flex';
    const h = el.querySelector('h2'); h.textContent = won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ';
    h.style.color = won ? '#5BE584' : '#c81f2e';
    const rs = el.querySelectorAll('.rs'), t = Math.floor(this.stats.time);
    rs[0].textContent = 'Двери открыты: ' + this.stats.doors + '/' + C.DOORS_TOTAL;
    rs[1].textContent = 'Монеты собраны: ' + this.stats.coins;
    rs[2].textContent = 'БУ поймано: ' + this.stats.boos + '/' + C.BOO_TOTAL;
    rs[3].textContent = 'Время: ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    rs[4].textContent = 'Босс побеждён: ' + (this.stats.bossDefeated ? 'Да' : 'Нет');
  },

  stop() {
    this._started = false; this.state = 'off';
    Mu.stop(0.2); Sfx.vacuumOff();
    try { this.ctx?.Logic?.dispose?.(); } catch (e) {}
    try { this.ctx?.Physics?.dispose?.(); } catch (e) {}
    this._listeners.forEach(([n, f, t]) => { try { (t || document).removeEventListener(n, f); } catch (e) {} });
    this._listeners = []; this._timers.forEach(t => clearTimeout(t)); this._timers = [];
    if (this._onResize) removeEventListener('resize', this._onResize);
    try { this.engine?.stopRenderLoop(); this.scene?.dispose(); this.engine?.dispose(); } catch (e) {}
    if (this.container) { this.container.innerHTML = ''; this.container.style.filter = ''; }
    this.ctx = null; this.hud = null;
    L('stop', 'игра остановлена', ['Game1.stop()']);
  }
};
window.Game1 = Game1;
export default Game1;
