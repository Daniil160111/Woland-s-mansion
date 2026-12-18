// Блоки/game1.js
// ============================================================================
// Woland's Mansion — КЛАССИЧЕСКИЙ РЕЖИМ. ОРКЕСТРАТОР.
// Грузит и проверяет блоки: map.js (мир/коллизии/предметы), physics.js
// (свет/звук/лучи), logic.js (игрок/БУ/Воланд/босс). Загрузчик 1:1 как index:
// туннель, прогресс в байтах по разделам, ETA, повторы, оффлайн-пауза, кэш.
// ----------------------------------------------------------------------------
// КОНТРАКТ (проверяется загрузчиком, при несоответствии — экран ошибки со
// списком отсутствующих членов):
//   map.js     : MapData, buildWorld(B,scene,ctx), roomAt(x,z,f), collide(...)
//   physics.js : Physics{init,occlude,los,flashlight,setVacuum,lightning,update,dispose}
//   logic.js   : Logic{init,update,interact,flashToggle,setPaused,dispose}
// ctx, передаваемый модулям:
//   {B,scene,camera,engine,canvas,container,C,L,Sfx,Mu,hud,stats,state,
//    emit(ev),events[],MapData,map,Physics,Logic,profile}
// События logic→game1: room,damage,death,win,fear,streamer,toast,stuck,door,
//   coin,key,boo,capture.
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

// ассеты, которых нет в load.json, но нужны игре (качаются и пишутся в кэш)
const EXTRA_ASSETS = { good_night: './Текстуры/Игра/Good night!.png' };
// критичные звуки: проверяются, при отсутствии докачиваются напрямую
const CRITICAL_SOUNDS = [
  'mansion_show', 'start_theme', 'lose_theme', 'lose_results', 'win_theme', 'win_results',
  'danger', 'suck_loop', 'chase', 'noise', 'damage', 'heal', 'heart_1', 'heart_2', 'heart_jump',
  'flashlight_on', 'flashlight_off', 'boo_suck', 'boo_vanish', 'boo_1', 'boo_2', 'boo_3', 'boo_4',
  'boo_5', 'boo_6', 'boo_7', 'coin', 'money', 'message', 'gameboy_message', 'key_take_1',
  'key_exit_take_1', 'key_appear', 'door_open_1', 'door_close_1', 'door_close_2', 'door_locked_1',
  'door_unlock_1', 'lock_open', 'step_wood_1', 'step_wood_2', 'step_carpet_1', 'step_carpet_2',
  'step_floor_1', 'step_floor_2', 'step_floor_3', 'wind_1', 'wind_hall_1', 'storm_1', 'scary_1',
  'voland_hit_1', 'break_1', 'fall', 'crash', 'king_banish', 'puzzle_solved'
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

// ==================== ТУННЕЛЬ ЗАГРУЗКИ (1:1 как index) ====================
const TUNNEL_VS = `attribute vec2 a_pos;varying vec2 v_uv;void main(){v_uv=a_pos*0.5+0.5;gl_Position=vec4(a_pos,0.0,1.0);}`;
const TUNNEL_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;uniform float u_time;uniform vec2 u_res;uniform float u_err;uniform float u_speed;
float h11(float p){return fract(sin(p*127.1)*43758.5453);}
vec3 bloodify(vec3 c,float e){float lum=dot(c,vec3(0.299,0.587,0.114));vec3 red=vec3(min(1.0,lum*1.7+0.03),lum*0.05,lum*0.03);return mix(c,red,e);}
vec2 rot2(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
vec3 drawCube3D(vec2 uv,vec2 ctr,float size,vec3 rot,vec3 base,float fade){
 vec2 d0=uv-ctr;float bound=size*1.95;if(abs(d0.x)>bound||abs(d0.y)>bound)return vec3(0.0);vec2 p=d0/size;
 float cx=cos(rot.x),sx=sin(rot.x);float cy=cos(rot.y),sy=sin(rot.y);float cz=cos(rot.z),sz=sin(rot.z);
 mat3 Rx=mat3(1.0,0.0,0.0,0.0,cx,-sx,0.0,sx,cx);mat3 Ry=mat3(cy,0.0,sy,0.0,1.0,0.0,-sy,0.0,cy);mat3 Rz=mat3(cz,-sz,0.0,sz,cz,0.0,0.0,0.0,1.0);
 mat3 R=Rz*Ry*Rx;float bestZ=-10.0;vec3 bestCol=vec3(0.0);float found=0.0;
 for(int i=0;i<6;i++){vec3 n;vec3 v0,v1,v2,v3;
  if(i==0){n=vec3(1.0,0.0,0.0);v0=vec3(1,-1,-1);v1=vec3(1,1,-1);v2=vec3(1,1,1);v3=vec3(1,-1,1);}
  else if(i==1){n=vec3(-1.0,0.0,0.0);v0=vec3(-1,-1,-1);v1=vec3(-1,-1,1);v2=vec3(-1,1,1);v3=vec3(-1,1,-1);}
  else if(i==2){n=vec3(0.0,1.0,0.0);v0=vec3(-1,1,-1);v1=vec3(-1,1,1);v2=vec3(1,1,1);v3=vec3(1,1,-1);}
  else if(i==3){n=vec3(0.0,-1.0,0.0);v0=vec3(-1,-1,-1);v1=vec3(1,-1,-1);v2=vec3(1,-1,1);v3=vec3(-1,-1,1);}
  else if(i==4){n=vec3(0.0,0.0,1.0);v0=vec3(-1,-1,1);v1=vec3(1,-1,1);v2=vec3(1,1,1);v3=vec3(-1,1,1);}
  else{n=vec3(0.0,0.0,-1.0);v0=vec3(1,-1,-1);v1=vec3(-1,-1,-1);v2=vec3(-1,1,-1);v3=vec3(1,1,-1);}
  vec3 rn=R*n;if(rn.z<-0.05)continue;vec3 rv0=R*v0,rv1=R*v1,rv2=R*v2,rv3=R*v3;
  vec2 s0=rv0.xy,s1=rv1.xy,s2=rv2.xy,s3=rv3.xy;
  float d1=sign((s1.x-s0.x)*(p.y-s0.y)-(s1.y-s0.y)*(p.x-s0.x));float d2=sign((s2.x-s1.x)*(p.y-s1.y)-(s2.y-s1.y)*(p.x-s1.x));float d3=sign((s0.x-s2.x)*(p.y-s2.y)-(s0.y-s2.y)*(p.x-s2.x));
  float inside1=(d1==d2&&d2==d3)?1.0:0.0;
  float e1=sign((s2.x-s0.x)*(p.y-s0.y)-(s2.y-s0.y)*(p.x-s0.x));float e2=sign((s3.x-s2.x)*(p.y-s2.y)-(s3.y-s2.y)*(p.x-s2.x));float e3=sign((s0.x-s3.x)*(p.y-s3.y)-(s0.y-s3.y)*(p.x-s3.x));
  float inside2=(e1==e2&&e2==e3)?1.0:0.0;float inside=max(inside1,inside2);
  if(inside>0.5){vec3 Ld=normalize(vec3(-0.4,-0.6,0.7));float lam=max(0.0,dot(rn,Ld))*0.7+0.3;vec3 c=base*lam;
   c+=vec3(0.15)*pow(max(0.0,dot(rn,vec3(0.0,0.0,1.0))),4.0);float zAvg=(rv0.z+rv1.z+rv2.z+rv3.z)*0.25;
   if(zAvg>bestZ){bestZ=zAvg;bestCol=c;}found=1.0;}}
 return bestCol*found*fade;}
float frameBox(vec2 p,vec2 c,float s,float w,float rot){vec2 q=rot2(p-c,-rot);float outer=max(abs(q.x),abs(q.y));return smoothstep(w,w*0.30,abs(outer-s));}
void main(){vec2 uv=(v_uv-0.5)*2.0;uv.x*=u_res.x/max(u_res.y,1.0);float t=u_time;
 float r=length(uv);float ang=atan(uv.y,uv.x);float rr=max(r,0.0009);float depth=0.26/rr;
 float star=1.0+0.22*sin((ang+depth*0.55)*6.0);float dmod=depth*star;float phase=fract(dmod*1.15-t*0.75);
 float band=clamp(1.0-min(1.0,abs(phase-0.5)*2.0/0.62),0.0,1.0);band=pow(band,1.25);
 float steps=fract(dmod*2.3-t*1.5);float stepEdge=smoothstep(0.0,0.12,steps)*smoothstep(1.0,0.88,steps);band*=0.65+0.35*stepEdge;
 float nearFade=smoothstep(2.1,0.30,r);float coreHole=smoothstep(0.015,0.16,r);
 vec3 col=mix(vec3(0.012,0.085,0.028),vec3(0.06,0.60,0.16),band);col=mix(col,vec3(0.50,1.0,0.45),pow(band,3.0)*0.9);
 col*=nearFade*coreHole;col+=vec3(0.80,1.0,0.99)*exp(-r*8.5)*1.5;col+=vec3(0.28,0.90,0.48)*exp(-r*2.6)*0.42;
 for(int i=0;i<13;i++){float fi=float(i);float sd=fi*7.13+1.7;float sp=(0.1875+h11(sd)*0.125)*u_speed;
  float z=fract(t*sp+h11(sd+3.1))*28.0-27.9;float z_eye=z+28.0;if(z_eye<0.1)continue;
  float size=0.0312*(1.0/z_eye);if(size*u_res.y<1.0)continue;
  float baseR=0.3+h11(sd+9.0)*0.2;float ang2=h11(sd+5.5)*6.2831;vec2 cp=vec2(cos(ang2),sin(ang2))*baseR*(1.0/z_eye);
  if(abs(cp.x)>3.0||abs(cp.y)>3.0)continue;float bnd=size*2.0;if(abs(uv.x-cp.x)>bnd||abs(uv.y-cp.y)>bnd)continue;
  vec3 rot=vec3(t*(0.4+h11(sd+13.0)*0.8)*u_speed+fi*1.7,t*(0.3+h11(sd+19.0)*0.6)*u_speed+fi*2.3,t*(0.2+h11(sd+23.0)*0.5)*u_speed+fi*0.9);
  vec3 cc;float pk=h11(sd+17.0);
  if(pk<0.16)cc=vec3(0.86,0.10,0.10);else if(pk<0.32)cc=vec3(0.12,0.32,0.88);else if(pk<0.56)cc=vec3(0.10,0.74,0.22);
  else if(pk<0.70)cc=vec3(0.86,0.70,0.12);else if(pk<0.84)cc=vec3(0.64,0.64,0.68);else if(pk<0.94)cc=vec3(0.56,0.36,0.18);else cc=vec3(0.30,0.70,0.86);
  vec3 cube=drawCube3D(uv,cp,size,rot,cc,smoothstep(0.1,0.2,z_eye));float lum=max(max(cube.r,cube.g),cube.b);
  col=mix(col,cube,clamp(lum*3.0,0.0,1.0));}
 for(int j=0;j<8;j++){float fj=float(j);float sd=fj*13.77+4.2;float sp=(0.15+h11(sd)*0.10)*u_speed;
  float z=fract(t*sp+h11(sd+2.0))*28.0-27.9;float z_eye=z+28.0;if(z_eye<0.1)continue;
  float size=0.0234*(1.0/z_eye);if(size*u_res.y<1.0)continue;
  float baseR=0.3+h11(sd+9.0)*0.2;float ang2=h11(sd+5.5)*6.2831;vec2 cp=vec2(cos(ang2),sin(ang2))*baseR*(1.0/z_eye);
  if(abs(cp.x)>3.0||abs(cp.y)>3.0)continue;float bnd=size*1.6;if(abs(uv.x-cp.x)>bnd||abs(uv.y-cp.y)>bnd)continue;
  col+=vec3(0.96,1.0,0.98)*frameBox(uv,cp,size,size*0.22,t*0.3+fj)*smoothstep(0.1,0.2,z_eye)*0.95;}
 col*=0.92+0.08*sin(t*1.6);col=bloodify(col,u_err);col=mix(col,vec3(0.15,0.0,0.0),u_err*0.32);
 gl_FragColor=vec4(col,1.0);}`;

// ==================== ЗВУК: Sfx (позиционный) + Mu (приоритет музыки) =======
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
// музыка: один трек на шине, приоритеты: suck 3 > danger/chase 2 > show/start 1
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

// ==================== GAME1 ====================
export const Game1 = {
  state: 'off', ctx: null, B: null, engine: null, scene: null, camera: null, canvas: null, container: null,
  stats: { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false },
  _started: false, _listeners: [], _timers: [], _introT: 0, _deathT: 0, _deathPhase: 0,
  _roomT: 0, _roomState: 'hidden', _loadMusic: null, _tunnel: null, _eta: null, profile: {},

  async start(payload = {}) {
    if (this._started) return; this._started = true;
    L('start', 'запуск классического режима (оркестратор)', ['Game1.start()']);
    this.profile = Object.assign({ difficulty: 'normal', quality: 'high', shake: 0.6, hints: true, subtitles: true }, payload);
    this.container = $('game-container');
    if (!this.container) { L('no-container', 'game-container не найден', [], null, 'error'); this._started = false; return; }
    this.container.innerHTML = ''; this.container.style.filter = '';
    this.stats = { doors: 0, coins: 0, boos: 0, keys: 0, time: 0, bossDefeated: false };
    const ui = this._buildLoaderUI();
    try {
      try { window.SoundsEngine?.stopAll(); } catch (e) {}
      try { window.SoundsEngine?.init(); } catch (e) {}
      Sfx.urls = await this._soundUrls();
      await this._load(ui);
      ui.root.remove();
      this._initScene();
      this._initModules();
      this._buildHUD();
      this._bindInput();
      this.state = 'intro'; this._introT = 0;
      Mu.play('mansion_show', 1, 1);
      this.engine.runRenderLoop(() => this._tick());
      L('started', 'игра запущена', ['runRenderLoop()']);
    } catch (err) {
      L('start-fail', 'ошибка запуска', ['Game1.start()'], err, 'error');
      ui.root.remove();
      this._fatal(err);
    }
  },

  // ---------- загрузчик 1:1 index ----------
  _buildLoaderUI() {
    const root = document.createElement('div'); root.id = 'g1-load';
    root.style.cssText = 'position:absolute;inset:0;background:#000;z-index:2000;overflow:hidden;';
    root.innerHTML = `<canvas id="g1-tunnel" style="position:absolute;inset:0;width:100%;height:100%;"></canvas>
      <div id="g1-redveil" style="position:absolute;inset:0;opacity:0;transition:opacity 1.5s;background:radial-gradient(ellipse at center,rgba(150,0,0,.5),rgba(28,0,0,.9));pointer-events:none;"></div>
      <div style="position:absolute;bottom:22px;right:22px;text-align:right;color:#fff;font-family:'WolandFont',monospace;text-shadow:0 2px 6px rgba(0,0,0,.95);max-width:62vw;">
        <div id="g1-l1" style="font-weight:bold;">Проверка...</div>
        <div id="g1-l2" style="font-weight:bold;"></div>
        <div id="g1-l3" style="display:none;color:#ff5555;font-weight:bold;"></div>
        <div id="g1-l4" style="display:none;color:#88ccff;font-size:11px;margin-top:4px;"></div>
        <div id="g1-eta" style="display:none;color:#aaa;font-size:10px;margin-top:2px;font-style:italic;"></div>
        <div id="g1-retrywrap" style="display:none;margin-top:10px;"><button id="g1-retry" style="background:rgba(120,0,0,.8);border:2px solid #ff3333;color:#fff;padding:8px 20px;border-radius:6px;cursor:pointer;font-family:inherit;font-weight:bold;">Повторить</button></div>
      </div>`;
    this.container.appendChild(root);
    $('g1-retry').onclick = () => { this.stop(); this.start(this.profile); };
    this._startTunnel(root.querySelector('#g1-tunnel'));
    return { root, l1: $('g1-l1'), l2: $('g1-l2'), l3: $('g1-l3'), l4: $('g1-l4'), eta: $('g1-eta'),
      retry: $('g1-retrywrap'), veil: $('g1-redveil') };
  },
  _startTunnel(cv) {
    try {
      const gl = cv.getContext('webgl', { antialias: false, alpha: false }) || cv.getContext('experimental-webgl');
      if (!gl) return;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, TUNNEL_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, TUNNEL_FS));
      gl.linkProgram(pr); gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'a_pos'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      const u = { t: gl.getUniformLocation(pr, 'u_time'), r: gl.getUniformLocation(pr, 'u_res'), e: gl.getUniformLocation(pr, 'u_err'), s: gl.getUniformLocation(pr, 'u_speed') };
      const t0 = performance.now();
      const resize = () => { cv.width = Math.max(320, innerWidth >> 1); cv.height = 480; gl.viewport(0, 0, cv.width, cv.height); };
      resize(); addEventListener('resize', resize);
      const loop = now => {
        this._tunnel = requestAnimationFrame(loop);
        gl.uniform1f(u.t, (now - t0) / 1000); gl.uniform2f(u.r, cv.width, cv.height);
        gl.uniform1f(u.e, 0); gl.uniform1f(u.s, 1);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      this._tunnel = requestAnimationFrame(loop);
    } catch (e) { L('tunnel', 'туннель недоступен', [], e, 'warn'); }
  },
  _progress(ui, done, total, stage) {
    const p = clamp(done / Math.max(1, total), 0, 1);
    ui.l1.textContent = stage || ui.l1.textContent;
    ui.l2.textContent = (done / 1048576).toFixed(1) + ' / ' + (total / 1048576).toFixed(1) + ' МБ';
    if (!this._eta) this._eta = { samples: [], speed: null, t0: performance.now() };
    const now = performance.now() / 1000;
    this._eta.samples.push([now, done]);
    while (this._eta.samples.length > 2 && now - this._eta.samples[0][0] > 3) this._eta.samples.shift();
    if (this._eta.samples.length >= 2) {
      const a = this._eta.samples[0], b = this._eta.samples[this._eta.samples.length - 1];
      const dt = b[0] - a[0], db = b[1] - a[1];
      if (dt >= 0.4 && db >= 0) this._eta.speed = this._eta.speed === null ? db / dt : this._eta.speed * 0.7 + (db / dt) * 0.3;
    }
    if (this._eta.speed > 1000 && done < total) {
      ui.eta.style.display = 'block';
      const sec = Math.max(0, Math.round((total - done) / this._eta.speed));
      ui.eta.textContent = 'Осталось: ~' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    } else if (done >= total) { ui.eta.style.display = 'block'; ui.eta.textContent = 'Осталось: ~0:00'; }
  },
  async _soundUrls() {
    try {
      const r = await fetch('./load.json?t=' + Date.now(), { cache: 'no-store' });
      const j = await r.json();
      const out = {};
      const norm = o => Object.entries(o || {}).forEach(([k, v]) => { out[String(k).trim()] = String(v.url).trim(); });
      norm(j.sounds); norm(j['sounds ']);
      Object.assign(out, EXTRA_ASSETS);
      return out;
    } catch (e) { return Object.assign({}, EXTRA_ASSETS); }
  },
  async _load(ui) {
    // 1) размеры модулей + манифеста
    ui.l1.textContent = 'Проверка блоков...';
    const modSizes = {};
    let total = 0;
    for (const m of MODULES) {
      try { const r = await fetch(m.url, { cache: 'force-cache' }); const b = await r.blob(); modSizes[m.url] = b.size; total += b.size; }
      catch (e) { modSizes[m.url] = 40000; total += 40000; }
    }
    const texIds = ['game_bg', 'health', 'health_bg', 'gameboy', 'voland_portrait', 'lmtv', 'good_night'];
    const urls = Sfx.urls || {};
    const sizes = { game_bg: 352256, health: 2278298, health_bg: 864256, gameboy: 1443840, voland_portrait: 1363149, lmtv: 4645458, good_night: 900000 };
    texIds.forEach(id => total += sizes[id] || 200000);
    CRITICAL_SOUNDS.forEach(id => total += 150000);
    let done = 0;
    // 2) модули: импорт + контракт
    for (const m of MODULES) {
      ui.l1.textContent = 'Блок: ' + m.url;
      let mod = null;
      try { mod = await import(m.url + '?t=' + Date.now()); }
      catch (e) { throw new Error('Блок не найден: ' + m.url + ' (' + (e.message || e) + ')'); }
      const miss = [];
      m.need.forEach(k => { if (!(k in mod)) miss.push(k); });
      if (!miss.length && m.methods) {
        const obj = mod[m.need[0] === 'Physics' ? 'Physics' : m.need[0] === 'Logic' ? 'Logic' : null];
        m.methods.forEach(fn => { if (typeof obj?.[fn] !== 'function') miss.push(obj ? fn + '()' : m.need[0]); });
      }
      if (miss.length) throw new Error(m.url + ': отсутствует ' + miss.join(', '));
      this['_' + m.key + 'Mod'] = mod;
      done += modSizes[m.url] || 40000;
      this._progress(ui, done, total, 'Блок ' + m.url + ' ✓');
    }
    // 3) текстуры: кэш index → GameAssets → докачка
    for (const id of texIds) {
      ui.l1.textContent = 'Текстура: ' + id;
      if (!window.GameAssets) window.GameAssets = {};
      if (!window.GameAssets[id]) {
        try {
          const r = await fetch(urls[id] || ('./Текстуры/Игра/' + id + '.png'), { cache: 'force-cache' });
          if (r.ok) {
            const b = await r.blob();
            window.GameAssets[id] = URL.createObjectURL(b);
            try { // пишем в кэш index, чтобы в следующий раз не качать
              const rq = indexedDB.open('woland_assets', 1);
              rq.onsuccess = () => { try { const tx = rq.result.transaction('files', 'readwrite'); tx.objectStore('files').put({ id, size: b.size, type: b.type, t: Date.now(), blob: b }); } catch (e) {} };
            } catch (e) {}
            done += b.size;
          } else done += sizes[id] || 200000;
        } catch (e) { done += sizes[id] || 200000; }
      } else done += sizes[id] || 200000;
      this._progress(ui, done, total);
    }
    // 4) звуки: проверка буферов + докачка критичных
    let sndDone = 0;
    for (const id of CRITICAL_SOUNDS) {
      ui.l1.textContent = 'Звук: ' + id;
      if (!Sfx.buf(id)) await Sfx.load(id);
      sndDone++; done += 150000;
      if (sndDone % 4 === 0) this._progress(ui, done, total);
    }
    ui.l4.style.display = 'block'; ui.l4.textContent = 'Проверено блоков: 3/3';
    this._progress(ui, total, total, 'Готово!');
    // музыка загрузки как в index
    try { this._loadMusic = Sfx.play('menu_loading', { loop: true, vol: 0.8, bus: 'music' }); } catch (e) {}
    await new Promise(r => setTimeout(r, 500));
    if (this._loadMusic) { Sfx.stop(this._loadMusic, 0.8); this._loadMusic = null; }
    if (this._tunnel) cancelAnimationFrame(this._tunnel);
  },
  _fatal(err) {
    if (!this.container) return;
    this.container.innerHTML = `<div style="position:absolute;inset:0;background:#0a0508;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:monospace;padding:20px;text-align:center;">
      <div style="font-size:20px;color:#c81f2e;margin-bottom:12px;">Не удалось запустить игру</div>
      <div style="font-size:12px;color:#aaa;max-width:560px;word-break:break-word;">${(err && err.message) || err}</div>
      <button id="g1-retry2" style="margin-top:18px;padding:10px 24px;background:#800;border:2px solid #f00;color:#fff;border-radius:8px;cursor:pointer;font-family:inherit;">Повторить</button>
      <button id="g1-back2" style="margin-top:10px;padding:8px 20px;background:transparent;border:1px solid #555;color:#999;border-radius:8px;cursor:pointer;font-family:inherit;">В меню</button></div>`;
    $('g1-retry2').onclick = () => { this.stop(); this.start(this.profile); };
    $('g1-back2').onclick = async () => { this.stop(); const mo = await import('./menu.js'); mo?.Menu?.start('title'); };
    try { if (window.WError?.blockLoad) WError.blockLoad('game1.js', err); } catch (e) {}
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
    this._onResize = () => { try { this.engine.resize(); } catch (e) {} };
    addEventListener('resize', this._onResize);
  },
  _initModules() {
    const ctx = this.ctx = {
      B: this.B, scene: this.scene, camera: this.camera, engine: this.engine,
      canvas: this.canvas, container: this.container, C, L, Sfx, Mu,
      hud: null, stats: this.stats, events: [], profile: this.profile,
      state: { mode: 'intro', player: null, boos: [], voland: null, boss: null, time: 0 },
      emit: ev => { ctx.events.push(ev); },
      MapData: null, map: null, Physics: null, Logic: null
    };
    const mapMod = this._mapMod, phyMod = this._physicsMod, logMod = this._logicMod;
    ctx.MapData = mapMod.MapData;
    const built = mapMod.buildWorld(this.B, this.scene, ctx);
    ctx.map = built;
    ctx.Physics = phyMod.Physics; phyMod.Physics.init(ctx);
    ctx.Logic = logMod.Logic; logMod.Logic.init(ctx);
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
      <div id="g1-heart"><svg viewBox="0 0 100 92"><path class="hbg" d="M50 88C20 66 6 50 6 32 6 17 17 6 31 6c8 0 15 4 19 10 4-6 11-10 19-10 14 0 25 11 25 26 0 18-14 34-44 56z"/><path class="hfl" d="M50 88C20 66 6 50 6 32 6 17 17 6 31 6c8 0 15 4 19 10 4-6 11-10 19-10 14 0 25 11 25 26 0 18-14 34-44 56z"/></svg></div>
      <div id="g1-hp">100 HP</div>
      <button id="g1-pause">❚❚</button>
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
    this.hud = hud; this.ctx.hud = this._hudAPI();
    $('g1-pause').onclick = () => this._pause(true);
    $('g1-pov1').onclick = () => this._pause(false);
    $('g1-pov2').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
    $('g1-resbtn').onclick = () => { this.stop(); import('./menu.js').then(m => m?.Menu?.start('title')); };
    if (this.profile.hints) this._tip('Клик/свайп — обзор · WASD/джойстик — ходьба · ✋ — действие');
  },
  _hudAPI() {
    const hfl = this.hud.querySelector('.hfl');
    return {
      heart: (hp, cap, beat) => {
        const s = (0.25 + 0.75 * clamp(hp / cap, 0, 1)) * (1 + 0.1 * beat);
        if (hfl) hfl.style.transform = `scale(${s.toFixed(3)})`;
        const hpEl = $('g1-hp'); if (hpEl) hpEl.textContent = Math.ceil(hp) + ' HP';
      },
      room: name => this._roomName(name),
      stuck: v => { const el = $('g1-stuck'); if (el) el.style.display = v > 0.02 ? 'block' : 'none';
        const f = $('g1-stuck')?.firstElementChild; if (f) f.style.width = (v * 100) + '%'; },
      damage: () => { const d = $('g1-dmg'); if (!d) return; d.style.boxShadow = 'inset 0 0 110px rgba(220,0,0,.85)';
        setTimeout(() => d.style.boxShadow = 'inset 0 0 90px rgba(200,0,0,0)', 350); },
      controls: on => $('g1-controls')?.classList.toggle('on', !!on),
      tip: t => this._tip(t),
      stream: () => { const el = $('g1-stream'); if (!el) return; el.style.display = 'flex';
        setTimeout(() => { el.style.display = 'none'; }, 600); },
      gb: (stats, radar) => this._gb(stats, radar)
    };
  },
  _tip(t) { const el = $('g1-tip'); if (!el) return; el.textContent = t; el.style.opacity = '1';
    clearTimeout(this._tipT); this._tipT = setTimeout(() => el.style.opacity = '0', 3200); },
  _roomName(name) {
    const el = $('g1-room'); if (!el) return;
    el.textContent = name; el.style.transition = `opacity ${C.ROOM_NAME.appear}s`; el.style.opacity = '1';
    clearTimeout(this._rnT);
    this._rnT = setTimeout(() => { el.style.transition = `opacity ${C.ROOM_NAME.fade}s`; el.style.opacity = '0'; },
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
  _pause(on) {
    if (on && this.state === 'play') { this.state = 'paused'; this.ctx.Logic?.setPaused(true);
      $('g1-pov').style.display = 'flex'; try { Sfx.E()?.ctx?.suspend(); } catch (e) {} }
    else if (!on && this.state === 'paused') { this.state = 'play'; this.ctx.Logic?.setPaused(false);
      $('g1-pov').style.display = 'none'; try { Sfx.E()?.ctx?.resume(); } catch (e) {} this._last = performance.now(); }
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
    const rooms = MD.floors[1].rooms;
    const r1 = rooms.find(r => r.type === 'room') || rooms[0];
    const r2 = rooms.filter(r => r.type === 'room')[1] || rooms[1];
    const hall = rooms.find(r => r.type === 'hall') || rooms[0];
    const ctr = r => ({ x: r.x + r.w / 2, z: r.z + r.d / 2 });
    const keys = [
      { t: C.INTRO.room1, p: ctr(r1), look: ctr(r1), y: 2.1, orb: 0.9 },
      { t: C.INTRO.room2, p: ctr(r2), look: ctr(r2), y: 2.1, orb: -0.9 },
      { t: C.INTRO.hall1, p: { x: hall.x + 1, z: hall.z + hall.d - 1 }, look: ctr(hall), y: 3.2, orb: 0.5 },
      { t: C.INTRO.hall2, p: { x: hall.x + hall.w - 1, z: hall.z + 1 }, look: ctr(hall), y: 3.6, orb: -0.5 },
      { t: C.INTRO.fp, p: null, look: null, y: 1.6, orb: 0 }
    ];
    let i = 0; while (i < keys.length - 1 && t >= keys[i + 1].t) i++;
    const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
    const seg = Math.max(0.4, b.t - a.t);
    const k = clamp((t - a.t) / seg, 0, 1), e = k * k * (3 - 2 * k);
    if (i >= 4) {
      const sp = MD.spawn; const y = 1.6;
      cam.position.set(sp.x, y, sp.z);
      cam.rotation.set(0, sp.yaw ?? 0, 0);
      if (!this._ctrlOn && t >= C.INTRO.unlock) {
        this._ctrlOn = true; this.state = 'play'; this.ctx.state.mode = 'play';
        this.ctx.hud.controls(true);
        const rn = this.ctx.MapData && this.ctx.Logic?.roomName?.(this.ctx);
        this._roomName(rn || 'ЗАЛ');
        Mu.stop(0.8);
        this.ctx.Logic?.onUnlock?.(this.ctx);
      }
      return;
    }
    const ang = (a.orb || 0) * e + (a._s || 0);
    const px = a.p.x + Math.cos(ang + 1.2) * 2.2, pz = a.p.z + Math.sin(ang + 1.2) * 2.2;
    const bx = b.p ? b.p.x + Math.cos(b.orb || 0) * 2.2 : px, bz = b.p ? b.p.z + Math.sin(b.orb || 0) * 2.2 : pz;
    cam.position.set(lerp(px, bx, e), lerp(a.y, b.y, e), lerp(pz, bz, e));
    const lk = a.look || a.p;
    const dir = { x: lk.x - cam.position.x, z: lk.z - cam.position.z };
    cam.rotation.set(0.12, Math.atan2(dir.x, dir.z), 0);
    if (i === 0 && t < 0.1) this._roomName(this.ctx.Logic?.roomName?.(this.ctx, r1) || r1.name);
    if (Math.abs(t - keys[1].t) < dt) this._roomName(r2.name);
    if (Math.abs(t - keys[2].t) < dt) this._roomName(hall.name);
  },
  _play(dt) {
    this.ctx.state.time += dt; this.stats.time = this.ctx.state.time;
    this.ctx.Logic.update(dt, this.ctx);
    const p = this.ctx.state.player;
    // сердце
    this.ctx.hud.heart(p.health.hp, p.health.cap || 100, Math.max(0, Math.sin(p.health.beatPhase * Math.PI * 2)) * (p.health.pulse / 120));
    // GB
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
      this.camera.rotation.set(0, p.yaw, Math.PI / 2); // лёг на бок
      return;
    }
    if (this.state === 'intro') return;
    const bob = p.alive !== false ? Math.sin(p.bob || 0) * 0.035 : 0;
    this.camera.position.set(p.x, yB + 1.6 + bob, p.z);
    this.camera.rotation.set(p.pitch || 0, p.yaw || 0, 0);
  },
  // ---------- смерть: Good night, без Good morning на победе ----------
  _die() {
    this.state = 'dead'; this.ctx.state.mode = 'dead'; this._deathT = 0; this._deathPhase = 0;
    this.ctx.Logic?.setPaused?.(true);
    Mu.stop(0.3); Sfx.vacuumOff();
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
      const el = $('g1-lose');
      if (el) { el.style.backgroundImage = `url('${window.GameAssets?.good_night || './Текстуры/Игра/Good night!.png'}')`;
        el.style.display = 'block'; requestAnimationFrame(() => el.style.opacity = '1'); }
      if (this.container) { this.container.style.transition = 'filter 1.5s ease';
        this.container.style.filter = 'grayscale(1) brightness(0.5) contrast(1.1)'; }
    }
    if (!this._fd && t >= C.DEATH.fadeStart) { this._fd = 1; const f = $('g1-fade'); if (f) f.style.opacity = '1'; }
    if (!this._rs && t >= C.DEATH.fadeStart + C.DEATH.fadeDur) { this._rs = 1; Mu.play('lose_results', 3, 0.9); this._results(false); }
  },
  _win() {
    this.state = 'won'; this.ctx.state.mode = 'won'; this._deathT = 0;
    this.ctx.Logic?.setPaused?.(true);
    Mu.stop(0.3); Sfx.vacuumOff();
    this.ctx.hud.controls(false);
    Mu.play('win_theme', 3, 1); // без текстуры Good morning
  },
  _wint(dt) {
    this._deathT += dt; const t = this._deathT;
    if (!this._fd && t >= C.WIN.fadeStart) { this._fd = 1; const f = $('g1-fade'); if (f) f.style.opacity = '1'; }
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

  // ---------- остановка ----------
  stop() {
    this._started = false; this.state = 'off';
    if (this._tunnel) cancelAnimationFrame(this._tunnel);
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
