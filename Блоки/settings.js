// Блоки/settings.js
// ============================================================================
// Woland's Mansion — Настройки. iOS 26 LIQUID GLASS.
// ----------------------------------------------------------------------------
// ПРАВИЛО APPLE: покой = «visually quiet», стекло ОЖИВАЕТ только при касании.
//   покой  → матовый тихий рычаг, физика ЗАМОРОЖЕНА, rAF ОСТАНОВЛЕН, 0% CPU
//   касание→ рычаг светлеет, растёт ×1.3, включается преломление, физика живёт
//   отпустил→ доезжает по пружине и снова замерзает
// ----------------------------------------------------------------------------
// ПРЕЛОМЛЕНИЕ (kube.io): Convex Squircle y=⁴√(1−(1−x)⁴), нормаль=производная,
//   Снеллиус n=1.5, смещение ВНУТРЬ → содержимое увеличивается (трек толстеет).
//   Карта: R=128+nx·127, G=128+ny·127. scale анимируется атрибутом (дёшево).
// ----------------------------------------------------------------------------
// ТЕКСТ НИКОГДА не преломляется: подписи стопов ВЫШЕ рычага с зазором,
//   подписи вкладок ПОВЕРХ пилюли. Всё видно полностью, ничего не клипается.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const MUSIC_ID   = 'menu_settings_theme';
const MUSIC_PATH = './Звуки/Меню/Настройки.opus';
const DEMO_ID    = 'audio_demo';
const DEMO_PATH  = './Звуки/Эффекты/Выбор.wav';
const BASE       = 0.8;

const TABS = [
  { id: 'audio',      label: 'Звук' },
  { id: 'brightness', label: 'Яркость' },
  { id: 'graphics',   label: 'Графика' },
  { id: 'system',     label: 'Система' }
];

const UI_FALLBACK = { btn_click: .30, btn_select: .30, btn_back: .35, transition: .50, reset: .50 };

// ==================== ГЕОМЕТРИЯ ====================
const TH_W = 44, TH_H = 28;              // капсула-рычаг (iOS slider knob)
const TH_HW = TH_W / 2;
const TOUCH_SCALE = 1.30;                // Apple: рычаг растёт под пальцем
const TRACK_PAD = 28;
const CY = 40;                           // центр трека внутри .liq-line
const BEZEL_FRAC = 0.62;                 // доля полувысоты = ширина линзы-кромки
const REFRACT_PX = 15;                   // макс. смещение у кромки, px
const REFRACT_PILL_PX = 20;

// ==================== ФИЗИКА ====================
// iOS spring: без перелёта в покое, лёгкая упругость при броске
const SPR_REST = { k: 230, c: 30.3 };    // ζ ≈ 1.00
const SPR_DRAG = { k: 820, c: 60.1 };    // ζ ≈ 1.05
const BRAKE_MS = 70, BRAKE_DAMP = 82;

const STRETCH_DIV = 1500, STRETCH_MAX = .22;
const VOL_POW = .48;
const SKEW_MAX = 2.2;
const VEL_SMOOTH = 30;
const DEAD = .25;

const PRESS_SOFT = 54, COMP_MAX = .26, WALL_PUSH = 5, COMP_SMOOTH = 20;

const PILL_Y_LIM = 5, PILL_Y_WALL = .30, TENSION = 26;

const DEPTH = .12, SHADOW_LIFT = 8, FORCE_SMOOTH = 20;
const GLASS_SMOOTH = 16;                 // скорость «проявления» стекла

const PILL_K = 420, PILL_Z = 1.0, PILL_REF = 230, PILL_BOOST = 1.15;
const PAGE_K = 360, PAGE_Z0 = .92, PAGE_ZMIN = .46, PAGE_REF_V = 2200, PAGE_REF_D = 1.6;
const HAPTIC_PX = 13;

const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const esc = s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const L=(a,m,c,e,lv)=>{try{if(!window.WLogs)return;(lv==='error'?WLogs.error:lv==='warn'?WLogs.warn:WLogs.info)('settings',a,m,c,e);}catch(x){}};

// ============================================================================
// ★ ЛИНЗА: карта нормалей по методу kube.io ★
// Профиль Convex Squircle → нормаль → Снеллиус (n=1.5) → смещение ВНУТРЬ.
// Карта строится ОДИН раз на размер. Живёт только scale (дёшево).
// ============================================================================
const Lens = {
  ok:false, _host:null, _mapT:null, _mapP:null, _scT:null, _scP:null,
  _pw:0, _ph:0, _prof:null,

  // 128 отсчётов величины смещения вдоль одного радиуса (симметрия)
  _profile() {
    if (this._prof) return this._prof;
    const N = 128, mags = new Float32Array(N);
    const eta = 1 / 1.5, depth = 1.0, d = 1e-3;
    const h = x => Math.pow(Math.max(0, 1 - Math.pow(1 - x, 4)), .25);
    let max = 1e-6;
    for (let i = 0; i < N; i++) {
      const x = clamp(i / (N - 1), .002, 1);
      const hp = (h(Math.min(1, x + d)) - h(Math.max(0, x - d))) / (2 * d);
      const nl = Math.hypot(hp, 1);
      const nx = -hp / nl, nz = 1 / nl;          // нормаль (производная ⟂)
      const cosi = nz;                            // луч (0,-1) ортогонален фону
      const k = 1 - eta * eta * (1 - cosi * cosi);
      if (k < 0) { mags[i] = 0; continue; }       // полное внутр. отражение
      const s = eta * cosi - Math.sqrt(k);
      const tx = s * nx, tz = -eta + s * nz;
      const m = Math.abs(tx / (tz || -1e-6)) * depth;
      mags[i] = m; if (m > max) max = m;
    }
    for (let i = 0; i < N; i++) mags[i] /= max;   // нормировка → scale = px
    this._prof = mags;
    return mags;
  },

  _mag(x) {
    const p = this._profile(), N = p.length;
    const f = clamp(x, 0, 1) * (N - 1);
    const i = f | 0, t = f - i;
    return i >= N - 1 ? p[N - 1] : p[i] * (1 - t) + p[i + 1] * t;
  },

  // карта для капсулы cssW×cssH; смещение ВНУТРЬ = увеличение содержимого
  _map(cssW, cssH) {
    const S = 2;
    const W = Math.max(16, Math.round(cssW * S)), H = Math.max(16, Math.round(cssH * S));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(W, H), d = img.data;
    const hw = W / 2, hh = H / 2, R = hh, bx = Math.max(0, hw - R);
    const bezel = Math.max(2, hh * BEZEL_FRAC);
    for (let y = 0; y < H; y++) {
      const py = (y + .5) - hh;
      for (let x = 0; x < W; x++) {
        const px = (x + .5) - hw;
        const qx = Math.max(0, Math.abs(px) - bx);
        const len = Math.hypot(qx, py);
        const edge = R - len;                     // >0 внутри, 0 на кромке
        let r = 128, g = 128;
        if (edge > 0 && len > 1e-4) {
          const m = this._mag(edge / bezel);
          if (m > .002) {
            const ox = (qx * (px < 0 ? -1 : 1)) / len, oy = py / len;
            r = 128 - ox * m * 127;               // ВНУТРЬ → увеличение
            g = 128 - oy * m * 127;
          }
        }
        const i = (y * W + x) * 4;
        d[i] = clamp(r,0,255); d[i+1] = clamp(g,0,255); d[i+2] = 128; d[i+3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  },

  init() {
    if (this._host) return this.ok;
    const ua = navigator.userAgent || '';
    const chromium = /Chrome\/|Chromium\/|Edg\//.test(ua) && !/OPR\//.test(ua);
    const bf = window.CSS?.supports
      ? (CSS.supports('backdrop-filter','blur(2px)') || CSS.supports('-webkit-backdrop-filter','blur(2px)'))
      : false;
    if (!chromium || !bf) { this.ok = false; return false; }
    try {
      const host = document.createElement('div');
      host.id = 'wm-gl-defs';
      host.setAttribute('aria-hidden','true');
      host.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;';
      const mk = (id, w, h, sc) => `
        <filter id="${id}" x="0%" y="0%" width="100%" height="100%"
                filterUnits="objectBoundingBox" color-interpolation-filters="sRGB">
          <feImage result="m" x="0" y="0" width="100%" height="100%"
                   preserveAspectRatio="none" href="${this._map(w,h)}"/>
          <feDisplacementMap in="SourceGraphic" in2="m" scale="0"
                             xChannelSelector="R" yChannelSelector="G"/>
        </filter>`;
      host.innerHTML = `<svg width="0" height="0" style="position:absolute" xmlns="http://www.w3.org/2000/svg"><defs>
        ${mk('wm-gl-thumb', TH_W*TOUCH_SCALE, TH_H*TOUCH_SCALE)}
        ${mk('wm-gl-pill', 140, 46)}
      </defs></svg>`;
      document.body.appendChild(host);
      this._host = host;
      this._mapT = host.querySelector('#wm-gl-thumb feImage');
      this._mapP = host.querySelector('#wm-gl-pill feImage');
      this._scT  = host.querySelector('#wm-gl-thumb feDisplacementMap');
      this._scP  = host.querySelector('#wm-gl-pill feDisplacementMap');
      this.ok = true;
      L('lens','карта нормалей (convex squircle + Снеллиус) готова',['Lens.init()']);
      return true;
    } catch(e){ this.ok=false; L('lens','фолбэк без преломления',['Lens.init()'],e,'warn'); return false; }
  },

  setPillSize(w,h){
    if(!this.ok) return;
    if(Math.abs(w-this._pw)<3 && Math.abs(h-this._ph)<3) return;
    this._pw=w; this._ph=h;
    this._mapP.setAttribute('href', this._map(w,h));
  },
  // ★ анимируем ТОЛЬКО scale — карта не пересобирается ★
  scale(which, px){
    const el = which==='pill' ? this._scP : this._scT;
    if(el) el.setAttribute('scale', px.toFixed(2));
  },
  destroy(){
    if(this._host){this._host.remove();this._host=null;}
    this._mapT=this._mapP=this._scT=this._scP=null;
    this.ok=false; this._pw=this._ph=0;
  }
};

// ============================================================================
// ★ ТИКЕР: работает ТОЛЬКО пока что-то живое. В покое rAF отменён. ★
// ============================================================================
const Ticker = {
  _fn:null, _raf:null, _last:0,
  start(fn){ if(this._raf!==null) return; this._fn=fn; this._last=performance.now();
    const loop=now=>{ this._raf=requestAnimationFrame(loop);
      let dt=(now-this._last)/1000; this._last=now;
      if(dt>.05)dt=.05; if(dt<=0)return;
      try{ this._fn(dt); }catch(e){}
    };
    this._raf=requestAnimationFrame(loop);
  },
  stop(){ if(this._raf!==null){cancelAnimationFrame(this._raf);this._raf=null;} this._fn=null; }
};

function spring(x,v,t,k,c,dt){
  const w=Math.sqrt(k), z=c/(2*w);
  if(Math.abs(z-1)<.03){
    const A=x-t, B=v+w*A, e=Math.exp(-w*dt);
    const nx=t+(A+B*dt)*e, nv=(B-w*(A+B*dt))*e;
    if(Math.abs(nx-t)<DEAD&&Math.abs(nv)<2) return [t,0];
    return [nx,nv];
  }
  const n=Math.max(1,Math.ceil(dt/.004)), h=dt/n;
  let px=x,pv=v;
  for(let i=0;i<n;i++){const a=k*(t-px)-c*pv;pv+=a*h;px+=pv*h;}
  if(Math.abs(px-t)<DEAD&&Math.abs(pv)<2) return [t,0];
  return [px,pv];
}
function springZ(x,v,t,k,c,dt){
  const w=Math.sqrt(k), z=c/(2*w), A=x-t, B=v;
  if(Math.abs(z-1)<.02){
    const e=Math.exp(-w*dt), Bb=B+w*A;
    const nx=t+(A+Bb*dt)*e, nv=(Bb-w*(A+Bb*dt))*e;
    if(Math.abs(nx-t)<.002&&Math.abs(nv)<.05) return [t,0];
    return [nx,nv];
  }
  if(z<1){
    const wd=w*Math.sqrt(1-z*z), e=Math.exp(-z*w*dt);
    const cs=Math.cos(wd*dt), sn=Math.sin(wd*dt);
    const C1=A, C2=(B+z*w*A)/wd;
    const nx=t+e*(C1*cs+C2*sn);
    const nv=e*((-z*w)*(C1*cs+C2*sn)+wd*(-C1*sn+C2*cs));
    if(Math.abs(nx-t)<.002&&Math.abs(nv)<.05) return [t,0];
    return [nx,nv];
  }
  const n=Math.max(1,Math.ceil(dt/.004)), h=dt/n;
  let px=x,pv=v;
  for(let i=0;i<n;i++){const a=k*(t-px)-c*pv;pv+=a*h;px+=pv*h;}
  if(Math.abs(px-t)<.002&&Math.abs(pv)<.05) return [t,0];
  return [px,pv];
}
const smooth=(c,t,dt,r)=>c+(t-c)*Math.min(1,dt*r);
const fPress=o=>{const x=Math.min(.95,Math.max(0,o)/PRESS_SOFT);return x/(1-x);};
const fComp=p=>COMP_MAX*(1-Math.exp(-p*.9));
const fPush=p=>WALL_PUSH*(1-Math.exp(-p*.55));
const adapt=(k0,z,dist,ref,bmax)=>{const b=1+Math.min(bmax,Math.abs(dist)/ref);const k=k0*b*b;return{k,c:2*z*Math.sqrt(k)};};

const TIPS = {
  masterVol:'Громкость музыки настроек и всего, кроме звуков эффектов. 100% = уровень устройства, 101–150% — усиление (+0.12 дБ/%).',
  effectsVol:'Громкость игровых эффектов: шаги, двери, предметы, демо-звук. Та же кривая дБ.',
  audioMode:'Режим воспроизведения. При смене играет демо-звук в новом режиме.',
  brightness:'Общая яркость: 0–150 пунктов, нижняя граница задаётся порогом ниже.',
  minBrightness:'Нижний порог яркости: при 0% основной яркости видно именно его.',
  shadows:'Качество теней. Выше — реалистичнее, но тяжелее для устройства.',
  realisticLight:'Качество и реалистичность освещения сцен.',
  render3D:'Качество 3D-рендеринга объектов и окружения.',
  textureQuality:'Детализация текстур поверхностей.',
  drawDistance:'Как далеко видны объекты. Влияет на производительность.',
  resetAll:'Вернуть все настройки к заводским. Игра перезапустится.',
  clearCache:'Очистить кэш медиа и кода. Игра перезапустится.',
  clearShaders:'Очистить кэш GPU-шейдеров. Они пересоберутся автоматически.',
  saveLogs:'Сохранить логи работы приложения в файл wm.logs.txt.'
};

export const SettingsMenu = {
  activeCategory:'audio', hasUnsavedChanges:false, currentTab:'audio',

  _active:false,_leaving:false,_uiLock:0,_canVib:false,_reduced:false,
  _music:null,_demo:null,_mToken:0,_mLoading:null,_mRetry:false,_mWatch:null,
  _vis:null,_ro:null,_tip:null,_tipH:null,_tipHost:null,_dialog:false,_pendDemo:null,
  _snap:null,_dirtyT:null,_saveBtn:null,_layout:null,_liveVals:null,
  _pageX:0,_pageV:0,_shown:-1,_viewW:0,_trackCss:'',
  _refract:false,_glassOwner:null,_dtAvg:.016,_slow:0,_perfLow:false,_layerIdx:-1,
  _liq:new Map(),
  _ph:{ x:0,v:0,target:0,y:0,vy:0,yT:0,vS:0,
        live:false,glass:0,force:0,fS:0,hold:0,pressX:0,brake:0,
        over:0,comp:0,side:0,drag:false,moved:false,
        downX:0,downT:0,downIdx:0,pathAcc:0,lastVib:0,touchF:0,_lastX:null,_wallV:false,
        centers:[],segW:0,pad:6,halfW:0,rect:null,
        _css:'',_f:-1,_c:-1,_g:-1 },

  // ==================== ВИБРАЦИЯ ====================
  _buzz(ms,el){
    if(this._canVib){try{navigator.vibrate(ms);}catch(e){} return;}
    if(el&&el.classList){el.classList.remove('hapt');void el.offsetWidth;el.classList.add('hapt');
      setTimeout(()=>el.classList.remove('hapt'),120);}
  },
  _haptic(st,dt){
    if(!this._canVib) return;
    const sp=Math.abs(st.vS);
    if(st.downT&&sp>25){
      st.pathAcc+=sp*dt;
      if(st.pathAcc>=HAPTIC_PX){
        st.pathAcc=0;
        const n=performance.now();
        if(n-st.lastVib>25){try{navigator.vibrate(Math.round(clamp(3+st.fS*5+sp/900,3,9)));}catch(e){} st.lastVib=n;}
      }
    }
    if(st.comp>.10&&!st._wallV){st._wallV=true;const q=Math.round(clamp(8+st.comp*44,8,22));
      try{navigator.vibrate([q,12,Math.round(q*.7)]);}catch(e){}}
    else if(st.comp<.04) st._wallV=false;
  },
  _force(e,st){
    if(e.pointerType==='mouse') return .5;
    if(e.pressure>.01&&e.pressure!==.5) return clamp((e.pressure-.15)/.85,0,1);
    const f=st?.touchF||0; if(f>.01) return clamp(f*1.35,0,1);
    if(e.width>0&&e.height>0) return clamp((e.width*e.height-100)/700,.15,1);
    return .4;
  },
  _free(n){const e=window.SoundsEngine;if(!e)return;try{e.play(n,{type:'effects',dolby:false,volume:1});}catch(x){}},

  // ==================== DIRTY ====================
  _eq(){const a=this._snap||{},b=Settings.current||{};
    for(const k in b) if(a[k]!==b[k]) return false;
    for(const k in a) if(a[k]!==b[k]) return false; return true;},
  _dirty(){ if(this._dirtyT) return;
    this._dirtyT=setTimeout(()=>{this._dirtyT=null;const d=!this._eq();
      this.hasUnsavedChanges=d; if(this._saveBtn) this._saveBtn.classList.toggle('show',d);},160);},
  _dirtyNow(){ if(this._dirtyT){clearTimeout(this._dirtyT);this._dirtyT=null;}
    const d=!this._eq(); this.hasUnsavedChanges=d;
    if(this._saveBtn) this._saveBtn.classList.toggle('show',d);},

  // ==================== ЖИЗНЕННЫЙ ЦИКЛ ====================
  start(){
    const box=document.getElementById('game-container');
    if(!box) throw new Error('game-container not found');
    Settings.init();
    if(window.SoundsEngine) window.SoundsEngine.init();

    this._active=true; this._leaving=false; this._uiLock=0; this._dialog=false; this._mRetry=false;
    this._canVib=!!navigator.vibrate;
    this._reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._liq.clear();
    this._pageX=0;this._pageV=0;this._shown=-1;this._trackCss='';
    this._glassOwner=null;this._dtAvg=.016;this._slow=0;this._perfLow=false;this._layerIdx=-1;
    this._liveVals={brightness:Settings.current.brightness,minBrightness:Settings.current.minBrightness};
    this._snap=Object.assign({},Settings.current);
    this.hasUnsavedChanges=false;
    this._refract=Lens.init();

    this.applyEngineVolumes(0);
    this._shell(box);
    this._layout=box.querySelector('.settings-layout');
    if(this._refract) this._layout.classList.add('refract');
    this._saveBtn=box.querySelector('#btn-settings-save');
    this._initPill();
    this._buttons(box);
    this._startMusic();
    this._preloadDemo();
    this._tooltips(box);
    this._layers(TABS.findIndex(t=>t.id===this.currentTab));
    this._freezeAll();                     // ★ старт в замороженном состоянии ★

    if(!this._reduced&&this._layout.animate)
      this._layout.animate([{opacity:0,transform:'scale(.985)'},{opacity:1,transform:'none'}],
        {duration:320,easing:'cubic-bezier(.32,.72,0,1)'});

    this._vis=()=>{const e=window.SoundsEngine;
      if(!this._active||!e||!e.ctx) return;
      if(document.hidden){try{e.ctx.suspend();}catch(x){}}
      else{try{e.ctx.resume();}catch(x){} this._retryMusic(); this._ensureLoop();}};
    document.addEventListener('visibilitychange',this._vis);

    L('open','настройки: покой заморожен, стекло оживает при касании',['start()','_freezeAll()']);
  },

  async leave(){
    if(this._leaving) return;
    this._leaving=true; this._active=false; this._mToken++;
    this._stopDemo(); Ticker.stop(); this._layers(-1);
    const clean=this._eq();
    if(!clean&&this._snap){Settings.current=Object.assign({},this._snap);Settings.apply();}
    const F=this._reduced?200:1500;
    this._stopMusic(F);
    let veil=document.getElementById('settings-exit-veil');
    if(!veil){veil=document.createElement('div');veil.id='settings-exit-veil';
      veil.style.cssText='position:absolute;inset:0;z-index:90;background:#06050b;opacity:0;pointer-events:none;transition:opacity '+F+'ms cubic-bezier(.4,0,.2,1);';
      (this._layout||document.body).appendChild(veil);}
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    veil.style.opacity='1';
    if(this._layout?.animate&&!this._reduced)
      this._layout.animate([{filter:'brightness(1)'},{filter:'brightness(.55)'}],
        {duration:F,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});
    await new Promise(r=>setTimeout(r,F));
    this._cleanup();
    L('close','выход: затемнение '+F+'мс',['leave()']);
  },

  _cleanup(){
    Ticker.stop(); this._unTooltips();
    if(this._ro){this._ro.disconnect();this._ro=null;}
    if(this._vis){document.removeEventListener('visibilitychange',this._vis);this._vis=null;}
    if(this._dirtyT){clearTimeout(this._dirtyT);this._dirtyT=null;}
    if(this._mWatch){clearInterval(this._mWatch);this._mWatch=null;}
    this._music=null;this._saveBtn=null;this._layout=null;this._glassOwner=null;
    Lens.destroy();
  },

  // ==================== ЗАМОРОЗКА / ПРОБУЖДЕНИЕ ====================
  _wake(st){
    st.live=true; st._sleep=false;
    this._glassOwner=st;
    if(st.thumb) st.thumb.style.willChange='transform';
    Ticker.start(dt=>this._tick(dt));
  },
  _freeze(st){
    st.live=false; st.glass=0; st.comp=0; st.fS=0; st.hold=0; st.v=0; st.vS=0;
    st.x=st.target; st.over=0; st.side=0;
    if(st.thumb){
      st.thumb.classList.remove('glass-on');
      st.thumb.style.willChange='auto';
      st.thumb.style.setProperty('--glass','0');
    }
    this._draw(st,true);
    if(this._glassOwner===st){ this._glassOwner=null; Lens.scale(st.isPill?'pill':'thumb',0); }
    st._sleep=true;
  },
  _freezeAll(){
    this._liq.forEach(st=>{ if(st.el.isConnected) this._freeze(st); });
    const ph=this._ph;
    ph.live=false;ph.glass=0;ph.comp=0;ph.fS=0;ph.hold=0;ph.v=0;ph.vS=0;ph.y=0;ph.vy=0;
    ph.x=ph.target;ph.over=0;
    const pill=document.getElementById('cat-pill');
    if(pill){pill.classList.remove('glass-on');pill.style.willChange='auto';pill.style.setProperty('--glass','0');}
    Lens.scale('pill',0);Lens.scale('thumb',0);
    this._glassOwner=null;
    this._pageX=clamp((ph.x-ph.centers[0])/ph.segW,0,TABS.length-1);
    this._pageV=0;
    this._drawPill(true);
    Ticker.stop();
  },
  _anyLive(){
    if(this._ph.live) return true;
    let any=false;
    this._liq.forEach(st=>{ if(st.live) any=true; });
    return any;
  },

  // ==================== МУЗЫКА: БЕСКОНЕЧНЫЙ ЦИКЛ ====================
  _ensureBuf(e){
    if(e.loadedBuffers[MUSIC_ID]||this._mLoading) return;
    this._mLoading=(async()=>{try{
      const r=await fetch(new URL(MUSIC_PATH,document.baseURI).href,{cache:'force-cache'});
      if(!r.ok) throw new Error(r.status);
      const b=await e.ctx.decodeAudioData(await r.arrayBuffer());
      if(!e.loadedBuffers[MUSIC_ID]){e.loadedBuffers[MUSIC_ID]=b;e.normGain[MUSIC_ID]=1;}
    }catch(x){L('music-fetch','музыка не загружена',['fetch(MUSIC_PATH)'],x,'warn');}
    finally{this._mLoading=null;}})();
  },
  _forceLoop(src){
    const e=window.SoundsEngine, b=e?.loadedBuffers?.[MUSIC_ID];
    if(!src||!b) return;
    try{src.loop=true;src.loopStart=0;src.loopEnd=b.duration;}catch(x){}
    try{src.addEventListener('ended',()=>{
      if(!this._active||this._leaving) return;
      if(this._music===src){this._music=null;this._loopAgain(0);}
    });}catch(x){}
  },
  _loopAgain(off){
    const e=window.SoundsEngine;
    if(!e||!this._active||this._leaving) return;
    if(!e.loadedBuffers[MUSIC_ID]){this._mRetry=true;return;}
    try{
      const s=e.play(MUSIC_ID,{type:'music',loop:true,loopEndOffset:0,volume:1,
        offset:off||0,dolby:Settings.current.audioMode==='dolby'});
      if(!s){this._mRetry=true;return;}
      this._music=s;this._forceLoop(s);this._mRetry=false;
    }catch(x){this._mRetry=true;}
  },
  _ensureLoop(){
    const e=window.SoundsEngine;
    if(!e||!this._active||this._leaving) return;
    if(!this._music){this._loopAgain(0);return;}
    if(this._music.loop!==true) this._forceLoop(this._music);
  },
  async _startMusic(){
    const e=window.SoundsEngine;
    if(!e||this._music) return;
    const tok=++this._mToken;
    this._ensureBuf(e);
    for(let i=0;i<600&&this._active;i++){ if(e.loadedBuffers[MUSIC_ID]) break; await new Promise(r=>setTimeout(r,80)); }
    if(tok!==this._mToken||!this._active) return;
    if(!e.loadedBuffers[MUSIC_ID]){this._mRetry=true;return;}
    try{
      e.setDolbyIntensity(100); e.setMasterVolume('music',0);
      this._loopAgain(0);
      this._fade('music',this._mTarget(),700);
      if(this._mWatch) clearInterval(this._mWatch);
      this._mWatch=setInterval(()=>this._ensureLoop(),1200);
      L('music-start','бесконечный цикл + надзор',['_forceLoop(src)']);
    }catch(x){L('music-start','ошибка музыки',['_startMusic()'],x,'error');}
  },
  _retryMusic(){ if(this._mRetry&&this._active&&!this._music){this._mRetry=false;this._loopAgain(0);} },
  _stopDemo(){ if(this._demo&&window.SoundsEngine){try{window.SoundsEngine.stop(this._demo);}catch(x){}} this._demo=null; },
  async _loadDemo(){
    const e=window.SoundsEngine;
    if(!e||e.loadedBuffers[DEMO_ID]) return true;
    try{const r=await fetch(new URL(DEMO_PATH,document.baseURI).href);
      if(!r.ok) throw new Error('HTTP '+r.status);
      const b=await e.ctx.decodeAudioData(await r.arrayBuffer());
      if(b){e.loadedBuffers[DEMO_ID]=b;return true;}
    }catch(x){L('demo-fetch','демо не загружено',['fetch(DEMO_PATH)'],x,'warn');}
    return false;
  },
  async _preloadDemo(){ if(await this._loadDemo()){ if(this._pendDemo){const m=this._pendDemo;this._pendDemo=null;this._demoMode(m);} } },
  _demoMode(mode){
    const e=window.SoundsEngine; if(!e) return;
    if(!e.loadedBuffers[DEMO_ID]){
      this._pendDemo=mode;
      this._loadDemo().then(ok=>{const m=this._pendDemo;this._pendDemo=null;
        if(ok&&m) this._demoMode(m); else if(!ok) this._free('btn_select');});
      return;
    }
    this._stopDemo();
    const o={type:'effects',modeOverride:mode,volume:1};
    if(mode==='stereo') o.channelGains=[.4,.6];
    if(mode==='dolby') o.panSweep=true;
    const s=e.play(DEMO_ID,o);
    if(s){this._demo=s;s.addEventListener('ended',()=>{if(this._demo===s)this._demo=null;});}
    L('demo-play','демо режима: '+mode,['_demoMode(mode)']);
  },

  isLocked(){return performance.now()<this._uiLock;},
  playUI(n){
    const now=performance.now();
    if(now<this._uiLock) return Promise.resolve(false);
    const e=window.SoundsEngine;
    let s=e?.loadedBuffers?.[n]?.duration ?? UI_FALLBACK[n] ?? .3;
    if(n==='reset') s=Math.min(s,.5);
    this._uiLock=now+Math.min(120,Math.ceil(s*1000)+20);
    if(e){try{e.play(n,{type:'effects',dolby:false,volume:1,cutTo:n==='reset'?.5:0});}catch(x){}}
    return Promise.resolve(true);
  },

  // ==================== ГРОМКОСТЬ ====================
  _lin(p){ if(Settings.volumeToLinear) return Settings.volumeToLinear(p);
    const v=clamp(p??100,0,150); return v<=100?v/100:Math.pow(10,.12*(v-100)/20);},
  _mTarget(){return BASE*this._lin(Settings.current.masterVolume);},
  _eTarget(){return BASE*this._lin(Settings.current.effectsVolume);},
  applyEngineVolumes(ms=120){this._fade('music',this._mTarget(),ms);this._fade('effects',this._eTarget(),ms);},
  _fade(bus,to,ms){
    const e=window.SoundsEngine; if(!e||!e.ctx) return;
    const n=bus==='music'?e.masterMusic:e.masterEffects;
    if(!n?.gain){e.setMasterVolume(bus,to);return;}
    const t=e.ctx.currentTime;
    try{n.gain.cancelScheduledValues(t);
      n.gain.setValueAtTime(Math.max(1e-4,n.gain.value),t);
      n.gain.linearRampToValueAtTime(Math.max(1e-4,to),t+Math.max(.001,ms/1000));
      e.volumes[bus]=to;}catch(x){e.setMasterVolume(bus,to);}
  },
  _stopMusic(f=180){
    const e=window.SoundsEngine; this._mToken++;
    if(this._mWatch){clearInterval(this._mWatch);this._mWatch=null;}
    const s=this._music; this._music=null;
    if(!e||!s) return Promise.resolve();
    this._fade('music',0,f);
    return new Promise(r=>setTimeout(()=>{
      try{s.loop=false;e.stop(s);}catch(x){}
      try{e.setMasterVolume('music',this._mTarget());}catch(x){}
      r();},f+20));
  },
  _audioMode(){const e=window.SoundsEngine;if(!e)return;
    const m=Settings.current.audioMode;
    try{e.setAudioMode(m==='dolby'?'surround':m);}catch(x){}},
  _liveBright(){const v=this._liveVals;
    const eff=v.minBrightness+(v.brightness/150)*(150-v.minBrightness);
    document.body.style.filter='brightness('+(eff/100).toFixed(4)+')';},

  // ==================== iOS-КНОПКИ ====================
  _buttons(host){
    host.addEventListener('pointerdown',e=>{
      this._retryMusic();
      const el=e.target.closest('.g-btn'); if(!el) return;
      const r=el.getBoundingClientRect();
      el.style.setProperty('--gx',(((e.clientX-r.left)/r.width)*100).toFixed(1)+'%');
      el.style.setProperty('--gy',(((e.clientY-r.top)/r.height)*100).toFixed(1)+'%');
      const p=e.pointerType==='mouse'?.5:clamp(e.pressure||.5,0,1);
      el.style.setProperty('--press',(.45+p*.55).toFixed(2));
      el.classList.add('pressed');
      this._buzz(6,el);
    },true);
    const up=e=>{const el=e.target?.closest?.('.g-btn'); if(el) el.classList.remove('pressed');};
    host.addEventListener('pointerup',up,true);
    host.addEventListener('pointercancel',up,true);
    host.addEventListener('pointerleave',up,true);
  },

  // ==================== ТУЛТИПЫ ====================
  _tooltips(host){
    this._unTooltips();
    const h=e=>{
      const i=e.target.closest('.tip-icon');
      if(e.type!=='click') return;
      if(i){e.preventDefault();e.stopPropagation();this.playUI('btn_click');
        if(this._tip?.classList.contains('show')) this._hideTip(); else this._showTip(i);}
      else if(this._tip&&!this._tip.contains(e.target)) this._hideTip();
    };
    host.addEventListener('click',h,true);
    this._tipH=h;this._tipHost=host;
  },
  _unTooltips(){ if(this._tipHost&&this._tipH) this._tipHost.removeEventListener('click',this._tipH,true);
    this._hideTip();this._tipH=null;this._tipHost=null;},
  _showTip(i){
    const t=i.closest('[data-tooltip]')?.dataset.tooltip; if(!t) return;
    this._hideTip();
    const el=document.createElement('div'); el.className='wm-tooltip'; el.textContent=t;
    document.body.appendChild(el); this._tip=el;
    requestAnimationFrame(()=>{ if(!el.isConnected) return;
      const r=i.getBoundingClientRect(), b=el.getBoundingClientRect();
      el.style.left=Math.max(8,Math.min(innerWidth-b.width-8,r.left+r.width/2-b.width/2))+'px';
      el.style.top=Math.max(8,r.top-b.height-8)+'px';
      el.classList.add('show');});
  },
  _hideTip(){ if(this._tip){this._tip.remove();this._tip=null;} },

  // ==================== КАРКАС ====================
  _shell(box){
    box.innerHTML=`
      <div class="settings-layout">
        <div class="wm-fog" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="settings-header">
          <button id="btn-settings-back" class="g-btn ghost"><span class="g-face">‹ Выйти</span></button>
          <div class="settings-title">Настройки</div>
          <button id="btn-settings-save" class="g-btn primary save-btn"><span class="g-face">Сохранить</span></button>
        </div>
        <div class="settings-pages" id="settings-pages"><div class="pages-track" id="pages-track"></div></div>
        <div class="cat-bar-wrap">
          <div class="cat-bar" id="cat-bar" role="tablist">
            <div class="pill" id="cat-pill" aria-hidden="true">
              <span class="p-solid"></span><span class="gl-rim"></span><span class="gl-spec"></span><span class="gl-press"></span>
            </div>
            ${TABS.map(t=>`<button class="cat-btn ${this.currentTab===t.id?'active':''}" role="tab"
              aria-selected="${this.currentTab===t.id}" tabindex="${this.currentTab===t.id?0:-1}"
              data-cat="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
          </div>
        </div>
        <style>${this._css()}</style>
      </div>`;

    const track=box.querySelector('#pages-track');
    TABS.forEach((t,i)=>{const p=document.createElement('div');
      p.className='settings-page';p.dataset.idx=i;this._fill(p,t.id);track.appendChild(p);});

    box.querySelector('#btn-settings-back').onclick=async()=>{
      if(this._dialog||this._leaving) return;
      this._dirtyNow(); this.playUI('btn_back');
      if(this.hasUnsavedChanges){
        const r=await this.confirmDialog({title:'Несохранённые изменения',
          text:'Что сделать с изменениями перед выходом?',
          buttons:[{id:'save',label:'Сохранить и выйти',cls:'primary'},
                   {id:'discard',label:'Выйти не сохраняя',cls:'ghost'},
                   {id:'stay',label:'Отмена',cls:'ghost'}]});
        if(r==='stay') return;
        if(r==='save'){Settings.save();this._snap=Object.assign({},Settings.current);this._dirtyNow();}
        this.playUI('btn_back');
      }
      const mp=import('./menu.js').catch(e=>{
        L('back','menu.js не загружен',["import('./menu.js')"],e,'error');
        if(window.WError) WError.blockLoad('menu.js',e); return null;});
      await this.leave();
      const mod=await mp;
      if(mod?.Menu) await mod.Menu.start('menu');
      const gc=document.getElementById('game-container');
      if(gc&&!this._reduced){
        gc.style.transition='none';gc.style.opacity='0';
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        gc.style.transition='opacity .6s cubic-bezier(.4,0,.2,1)';gc.style.opacity='1';
        setTimeout(()=>{gc.style.transition='';gc.style.opacity='';},700);
      }
    };
    box.querySelector('#btn-settings-save').onclick=()=>this.saveSettings();

    const bar=box.querySelector('#cat-bar');
    bar.addEventListener('pointerdown',e=>this._pDown(e));
    bar.addEventListener('pointermove',e=>this._pMove(e),{passive:true});
    bar.addEventListener('pointerup',e=>this._pUp(e));
    bar.addEventListener('pointercancel',()=>this._pCancel());
    this._touchForce(bar,this._ph);
    bar.querySelectorAll('.cat-btn').forEach(b=>{b.onclick=()=>this._tapTo(b.dataset.cat);});
    bar.addEventListener('keydown',e=>{
      const i=TABS.findIndex(t=>t.id===this.currentTab); let to=null;
      if(e.key==='ArrowRight') to=clamp(i+1,0,TABS.length-1);
      if(e.key==='ArrowLeft')  to=clamp(i-1,0,TABS.length-1);
      if(e.key==='Home') to=0;
      if(e.key==='End') to=TABS.length-1;
      if(to!==null){e.preventDefault();this._tapTo(TABS[to].id);}
    });
  },

  _touchForce(el,st){
    const read=e=>{const t=e.touches&&e.touches[0];if(!t)return;
      const f=t.force||t.webkitForce||0; if(f>0) st.touchF=clamp(f,0,1);};
    el.addEventListener('touchstart',read,{passive:true});
    el.addEventListener('touchmove',read,{passive:true});
    el.addEventListener('touchend',()=>{st.touchF=0;},{passive:true});
  },

  _tapTo(cat){
    const i=TABS.findIndex(t=>t.id===cat); if(i<0) return;
    const ph=this._ph;
    if(Math.abs(ph.v)>40) ph.brake=performance.now()+BRAKE_MS;
    ph.target=ph.centers[i];
    this._commit(i);
    this._wake(ph);
    this._buzz(this._canVib?8:6);
  },
  _commit(i){
    const cat=TABS[i].id; if(cat===this.currentTab) return;
    this.currentTab=cat;this.activeCategory=cat;
    document.querySelectorAll('#cat-bar .cat-btn').forEach(b=>{
      const on=b.dataset.cat===cat;
      b.classList.toggle('active',on);b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;});
    this._layers(i);
  },
  _rebuild(i){
    const tr=document.getElementById('pages-track'), p=tr?.children[i];
    if(!p) return;
    p.innerHTML=''; this._fill(p,TABS[i].id);
    this._liq.forEach((st,el)=>{if(!el.isConnected)this._liq.delete(el);});
    this._measureView(); this._layerIdx=-1;
    this._layers(TABS.findIndex(t=>t.id===this.currentTab));
    this._liq.forEach(st=>{if(st.pageIdx===TABS.findIndex(t=>t.id===this.currentTab))this._freeze(st);});
  },
  _fill(p,cat){
    p.setAttribute('role','tabpanel');
    if(cat==='audio') this._pAudio(p);
    else if(cat==='brightness') this._pBright(p);
    else if(cat==='graphics') this._pGraphics(p);
    else if(cat==='system') this._pSystem(p);
  },

  // ТИП 2 — слайдер БЕЗ точек
  _sliderHTML(id,label,min,max,val,tip){
    return `
      <div class="setting-group glass" ${tip?`data-tooltip="${esc(TIPS[tip])}"`:''}>
        <div class="sg-head"><span class="sg-title">${esc(label)}</span>
          <span class="sg-right"><b id="val-${esc(id)}">${esc(val)}</b>${tip?'<span class="tip-icon">?</span>':''}</span></div>
        <div class="liq-line" id="set-${esc(id)}" data-key="${esc(id)}" data-cont="1"
             data-min="${min}" data-max="${max}" data-val="${esc(val)}" tabindex="0">
          <span class="liq-track"></span><span class="liq-fill"></span>
          <span class="liq-thumb"><span class="t-solid"></span><span class="gl-rim"></span><span class="gl-spec"></span><span class="gl-press"></span><span class="gl-ripple"></span></span>
        </div>
      </div>`;
  },
  // ТИП 3 — селектор С точками (подписи ВЫШЕ рычага, не перекрываются)
  _lineHTML(id,label,opts,cur,tip){
    const idx=Math.max(0,opts.findIndex(o=>o[0]===cur)), n=opts.length;
    return `
      <div class="setting-group glass" ${tip?`data-tooltip="${esc(TIPS[tip])}"`:''}>
        <div class="sg-head"><span class="sg-title">${esc(label)}</span>${tip?'<span class="tip-icon">?</span>':''}</div>
        <div class="liq-line has-stops" id="set-${esc(id)}" data-key="${esc(id)}" data-idx="${idx}" tabindex="0">
          <span class="liq-track"></span><span class="liq-fill"></span>
          ${opts.map(([v,t],i)=>`
            <button type="button" class="liq-stop ${i===idx?'on':''}" data-i="${i}" data-val="${esc(v)}"
              style="--t:${n>1?i/(n-1):.5}" role="radio" aria-checked="${i===idx}">
              <span class="liq-label">${esc(t)}</span><span class="liq-dot"></span>
            </button>`).join('')}
          <span class="liq-thumb"><span class="t-solid"></span><span class="gl-rim"></span><span class="gl-spec"></span><span class="gl-press"></span><span class="gl-ripple"></span></span>
        </div>
      </div>`;
  },

  // ==================== РЫЧАГИ ====================
  _bind(page,id,key,opts={}){
    const line=page.querySelector('#set-'+id); if(!line) return;
    const stops=[...line.querySelectorAll('.liq-stop')], n=stops.length;
    const cont=line.dataset.cont==='1';
    const lab=page.querySelector('#val-'+id);
    const pg=line.closest('.settings-page');

    const st={
      el:line,n,cont,key,lab,stops,isPill:false,
      pageIdx:pg?parseInt(pg.dataset.idx,10):-1,
      thumb:line.querySelector('.liq-thumb'),
      fill:line.querySelector('.liq-fill'),
      cMin:cont?parseFloat(line.dataset.min):0,
      cMax:cont?parseFloat(line.dataset.max):150,
      idx:parseInt(line.dataset.idx,10)||0,
      x:0,v:0,target:0,vS:0,
      live:false,glass:0,force:0,fS:0,hold:0,pressX:0,brake:0,
      over:0,comp:0,side:0,drag:false,grab:false,moved:false,
      downT:0,downX:0,lastStop:-1,pathAcc:0,lastVib:0,touchF:0,touched:false,_wallV:false,
      startVal:null,changed:false,lastV:null,
      min:0,max:0,pos:[],rectL:0,measured:false,_sleep:true,
      _css:'',_fw:-1,_f:-1,_c:-1,_g:-1,
      onLive:opts.onLive,onRelease:opts.onRelease
    };
    this._liq.set(line,st);
    st.valueAt=x=>Math.round(st.cMin+(clamp(x,st.min,st.max)-st.min)/((st.max-st.min)||1)*(st.cMax-st.cMin));
    st.measure=()=>{
      const r=line.getBoundingClientRect();
      st.rectL=r.left; st.min=TRACK_PAD; st.max=Math.max(st.min+10,r.width-TRACK_PAD);
      if(!cont) st.pos=stops.map((_,i)=>st.min+(st.max-st.min)*(n>1?i/(n-1):.5));
      if(!st.measured){
        if(cont){const v0=parseFloat(line.dataset.val)||st.cMin;st.lastV=v0;
          st.x=st.target=st.min+(st.max-st.min)*((v0-st.cMin)/((st.cMax-st.cMin)||1));
          if(lab) lab.textContent=v0;}
        else st.x=st.target=st.pos[st.idx];
        st.measured=true;
      }
    };
    st.measure();
    this._touchForce(line,st);

    line.addEventListener('pointerdown',e=>{
      if(!this._active) return;
      this._retryMusic();
      try{line.setPointerCapture(e.pointerId);}catch(x){}
      st.measure();
      const x=e.clientX-st.rectL;
      st.touched=true; st.downT=performance.now(); st.downX=x; st.moved=false; st.changed=false;
      st.force=this._force(e,st); st.pressX=x;
      st.startVal=cont?st.lastV:st.idx;
      st.grab=Math.abs(x-st.x)<TH_HW*TOUCH_SCALE+8;
      if(Math.abs(st.v)>40) st.brake=performance.now()+BRAKE_MS;
      if(st.thumb){
        st.thumb.style.setProperty('--rx',clamp(x-st.x+TH_HW,0,TH_W)+'px');
        st.thumb.classList.remove('rip');void st.thumb.offsetWidth;st.thumb.classList.add('rip');
      }
      this._wake(st);                                     // ★ ПРОБУЖДЕНИЕ ★
      this._buzz(this._canVib?Math.round(4+st.force*8):5,st.thumb);
      if(!st.grab){
        if(cont){st.target=clamp(x,st.min,st.max);st.over=0;this._liveLab(st);}
        else{const i=clamp(Math.round((x-st.min)/((st.max-st.min)/(n-1||1))),0,n-1);
          st.target=st.pos[i];this._commitStop(st,i);}
      }
    });

    line.addEventListener('pointermove',e=>{
      if(!st.downT) return;
      const x=e.clientX-st.rectL;
      st.force=this._force(e,st); st.pressX=x;
      if(!st.moved&&Math.abs(x-st.downX)>4) st.moved=true;
      if(!st.moved||!st.grab) return;
      st.drag=true; st.brake=0;
      if(x<st.min){st.over=st.min-x;st.side=-1;st.target=st.min-fPush(fPress(st.over));}
      else if(x>st.max){st.over=x-st.max;st.side=1;st.target=st.max+fPush(fPress(st.over));}
      else{st.over=0;st.side=0;st.target=x;}
      if(cont) this._liveLab(st);
      else{const i=clamp(Math.round((clamp(x,st.min,st.max)-st.min)/((st.max-st.min)/(n-1||1))),0,n-1);
        if(st.lastStop===-1) st.lastStop=i;
        if(i!==st.lastStop){st.lastStop=i;this._buzz(4);}}
    },{passive:true});

    const up=e=>{
      if(!st.downT) return;
      const wasDrag=st.moved&&st.grab;
      st.downT=0;st.drag=false;st.lastStop=-1;st.force=0;st.over=0;st.side=0;
      try{line.releasePointerCapture(e.pointerId);}catch(x){}
      st.target=clamp(st.target,st.min,st.max);
      if(wasDrag&&!cont){
        const i=clamp(Math.round((clamp(st.x,st.min,st.max)-st.min)/((st.max-st.min)/(n-1||1))),0,n-1);
        st.target=st.pos[i];this._commitStop(st,i);
      }
      this._release(st);
    };
    line.addEventListener('pointerup',up);
    line.addEventListener('pointercancel',up);

    stops.forEach((b,i)=>{
      b.onclick=e=>{
        e.stopPropagation();
        st.touched=true;
        if(Math.abs(st.v)>40) st.brake=performance.now()+BRAKE_MS;
        st.target=st.pos[i];st.over=0;
        if(st.thumb){st.thumb.classList.remove('rip');void st.thumb.offsetWidth;st.thumb.classList.add('rip');}
        this._commitStop(st,i);
        this._wake(st);
        this._release(st);
      };
    });

    line.addEventListener('keydown',e=>{
      const step=e.shiftKey?10:1; let ok=true; st.touched=true;
      if(cont){
        const px=(st.max-st.min)/((st.cMax-st.cMin)||1)*step;
        if(e.key==='ArrowRight'||e.key==='ArrowUp') st.target=clamp(st.target+px,st.min,st.max);
        else if(e.key==='ArrowLeft'||e.key==='ArrowDown') st.target=clamp(st.target-px,st.min,st.max);
        else ok=false;
        if(ok){st.changed=true;this._liveLab(st);this._wake(st);this._release(st);}
      }else{
        let i=st.idx;
        if(e.key==='ArrowRight'||e.key==='ArrowUp') i=clamp(i+1,0,n-1);
        else if(e.key==='ArrowLeft'||e.key==='ArrowDown') i=clamp(i-1,0,n-1);
        else ok=false;
        if(ok){st.target=st.pos[i];this._commitStop(st,i);this._wake(st);this._release(st);}
      }
      if(ok) e.preventDefault();
    });

    this._draw(st,true);
  },

  _liveLab(st){
    const v=st.valueAt(st.target);
    if(v===st.lastV) return;
    st.lastV=v; if(st.lab) st.lab.textContent=v;
    if(st.touched){ if(v!==st.startVal) st.changed=true; if(st.onLive) st.onLive(v); this._dirty(); }
  },
  _commitStop(st,i){
    if(!st.stops[i]) return;
    for(let j=0;j<st.n;j++){const on=j===i;
      st.stops[j].classList.toggle('on',on);st.stops[j].setAttribute('aria-checked',on);}
    if(st.idx!==i){st.idx=i;st.changed=true;}
  },
  _release(st){
    if(st.key==='audioMode'){
      const el=st.stops[st.idx], val=el?el.dataset.val:null;
      if(!val) return;
      this._demoMode(val);
      this._buzz(this._canVib?[10,26,12]:10,st.thumb);
      if(Settings.current[st.key]!==val){Settings.set(st.key,val);this._audioMode();this._dirtyNow();}
      st.changed=false; L('audio-mode','режим: '+val,['_release(st)']); return;
    }
    if(!st.changed){this._dirty();return;}
    if(st.cont){const v=st.valueAt(st.target);st.lastV=v;
      if(Settings.current[st.key]!==v) Settings.set(st.key,v);}
    else{const el=st.stops[st.idx],val=el?el.dataset.val:null;
      if(val&&Settings.current[st.key]!==val){Settings.set(st.key,val);if(st.onRelease)st.onRelease(val);}}
    this._dirtyNow(); this._free('btn_select');
    this._buzz(this._canVib?[7,20,9]:7,st.thumb);
    L('value-change',st.key+' = '+Settings.current[st.key],['Settings.set на release']);
    st.changed=false;
  },

  // ==================== СЛОИ / PERF ====================
  _measureView(){const p=document.getElementById('settings-pages'); if(p) this._viewW=p.clientWidth||innerWidth;},
  _layers(i){
    if(this._layerIdx===i) return;
    this._layerIdx=i;
    this._liq.forEach(st=>{ if(st.thumb&&st.pageIdx!==i) st.thumb.style.willChange='auto'; });
  },
  _perf(dt){
    this._dtAvg=this._dtAvg*.9+dt*.1;
    if(this._perfLow||!this._refract) return;
    if(this._dtAvg>.028){ if(++this._slow>45){this._perfLow=true;
      if(this._layout) this._layout.classList.add('perf-low');
      L('perf-low','преломление упрощено ради плавности',['_perf()'],null,'warn');}}
    else if(this._slow>0) this._slow--;
  },

  // ==================== ТИК (только когда живое) ====================
  _tick(dt){
    if(!this._active){Ticker.stop();return;}
    this._perf(dt);
    const now=performance.now();
    const act=TABS.findIndex(t=>t.id===this.currentTab);
    const refr=this._refract&&!this._perfLow;
    const owner=this._glassOwner;

    this._liq.forEach(st=>{
      if(!st.live||!st.el.isConnected||st.pageIdx!==act) return;
      if(!st.measured) st.measure();

      const brk=!st.drag&&now<st.brake;
      const s=st.drag?SPR_DRAG:SPR_REST;
      const k=brk?82:s.k, c=brk?BRAKE_DAMP:s.c;
      const tgt=brk?st.x:st.target;
      const [nx,nv]=spring(st.x,st.v,tgt,k,c,dt);
      st.x=nx;st.v=nv;
      st.vS=smooth(st.vS,st.v,dt,VEL_SMOOTH);

      const p=fPress(st.over);
      st.comp=smooth(st.comp,fComp(p),dt,COMP_SMOOTH);
      st.fS=smooth(st.fS,st.force,dt,FORCE_SMOOTH);
      st.hold=smooth(st.hold,st.downT?1:0,dt,12);
      // ★ стекло проявляется/гаснет плавно ★
      st.glass=smooth(st.glass,(owner===st&&refr)?1:0,dt,GLASS_SMOOTH);
      st.x=clamp(st.x,st.min-WALL_PUSH,st.max+WALL_PUSH);

      this._haptic(st,dt);
      this._draw(st);

      const settled=!st.downT&&Math.abs(st.v)<.4&&Math.abs(st.x-st.target)<.25&&
                    st.comp<.003&&st.fS<.003&&st.hold<.003&&st.glass<.01;
      if(settled) this._freeze(st);                     // ★ ЗАМОРОЗКА ★
    });

    const ph=this._ph;
    if(ph.live&&ph.centers.length){
      const brk=!ph.drag&&now<ph.brake;
      const ad=adapt(PILL_K,PILL_Z,ph.target-ph.x,PILL_REF,PILL_BOOST);
      const k=brk?92:(ph.drag?SPR_DRAG.k:ad.k);
      const c=brk?BRAKE_DAMP:(ph.drag?SPR_DRAG.c:ad.c);
      const tgt=brk?ph.x:ph.target;
      const [nx,nv]=spring(ph.x,ph.v,tgt,k,c,dt);
      ph.x=nx;ph.v=nv;ph.vS=smooth(ph.vS,ph.v,dt,VEL_SMOOTH);

      const ty=ph.drag?ph.yT:0;
      if(!ph.drag&&ph.y){const t=Math.min(1,Math.abs(ph.y)/PILL_Y_LIM);
        ph.vy+=-Math.sign(ph.y)*t*t*TENSION*dt;}
      const [ny,nvy]=spring(ph.y,ph.vy,ty,SPR_REST.k,SPR_REST.c,dt);
      ph.y=clamp(ny,-PILL_Y_LIM*1.6,PILL_Y_LIM*1.6);ph.vy=nvy;

      const p=fPress(ph.over);
      ph.comp=smooth(ph.comp,fComp(p),dt,COMP_SMOOTH);
      ph.fS=smooth(ph.fS,ph.force,dt,FORCE_SMOOTH);
      ph.hold=smooth(ph.hold,ph.downT?1:0,dt,12);
      ph.glass=smooth(ph.glass,(owner===ph&&refr)?1:0,dt,GLASS_SMOOTH);

      // страницы: пружина с ζ от скорости броска
      const c0=ph.centers[0];
      const raw=clamp((ph.x-c0)/ph.segW,0,TABS.length-1);
      const pa=adapt(PAGE_K,1,raw-this._pageX,PAGE_REF_D,.9);
      const z=Math.max(PAGE_ZMIN,PAGE_Z0-Math.min(Math.abs(ph.vS)/PAGE_REF_V,PAGE_Z0-PAGE_ZMIN));
      const [px,pv]=springZ(this._pageX,this._pageV,raw,pa.k,2*z*Math.sqrt(pa.k),dt);
      this._pageX=px;this._pageV=pv;

      this._drawPill();

      const pageSettled=Math.abs(this._pageV)<.01&&Math.abs(this._pageX-raw)<.002;
      const settled=!ph.downT&&Math.abs(ph.v)<.4&&Math.abs(ph.x-ph.target)<.25&&
                    Math.abs(ph.y)<.15&&Math.abs(ph.vy)<1&&
                    ph.comp<.003&&ph.fS<.003&&ph.hold<.003&&ph.glass<.01&&pageSettled;
      if(settled){
        ph.x=ph.target;ph.y=0;ph.vy=0;
        this._pageX=raw;this._pageV=0;
        this._freeze(ph);
        const pill=document.getElementById('cat-pill');
        if(pill){pill.classList.remove('glass-on');pill.style.willChange='auto';pill.style.setProperty('--glass','0');}
        Lens.scale('pill',0);
        this._drawPill(true);
      }
    }

    // ★ всё замерзло → отменяем rAF, 0% CPU ★
    if(!this._anyLive()) Ticker.stop();
  },

  _draw(st,force){
    const th=st.thumb; if(!th) return;
    const sp=Math.abs(st.vS);
    const stretch=this._reduced?0:Math.min(sp/STRETCH_DIV,STRETCH_MAX);
    const g=st.glass, f=st.fS, comp=st.comp;
    const grow=1+(TOUCH_SCALE-1)*g;                    // iOS: растёт под пальцем

    let sx=(1+stretch)*(1-comp)*grow;
    let sy=(1/Math.pow(Math.max(.5,1+stretch),VOL_POW))*(1+comp*.78)*grow;
    const dep=f*DEPTH;
    sx*=(1-dep*.26); sy*=(1-dep*.8);
    const skew=this._reduced?0:clamp(-st.vS/1000,-SKEW_MAX,SKEW_MAX);

    const css=`translate3d(${st.x.toFixed(2)}px,${CY}px,0) translate(-50%,-50%) skewX(${skew.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if(force||css!==st._css){th.style.transform=css;st._css=css;}

    if(force||Math.abs(st._g-g)>.02){
      th.style.setProperty('--glass',g.toFixed(3));
      const on=g>.02;
      if(on!==th.classList.contains('glass-on')) th.classList.toggle('glass-on',on);
      if(st===this._glassOwner) Lens.scale('thumb',REFRACT_PX*g);
      st._g=g;
    }
    if(force||Math.abs(st._f-f)>.02){
      th.style.setProperty('--depth',f.toFixed(3));
      th.style.setProperty('--lift',((1-f)*SHADOW_LIFT).toFixed(2)+'px');
      th.style.setProperty('--pressx',(st.pressX-st.x+TH_HW).toFixed(1)+'px');
      st._f=f;
    }
    if(force||Math.abs(st._c-comp)>.015){
      th.style.setProperty('--comp',comp.toFixed(3));
      th.style.setProperty('--compdir',st.side||1);
      st._c=comp;
    }
    const fw=Math.max(0,clamp(st.x,st.min,st.max)-st.min);
    if(st.fill&&(force||Math.abs(fw-st._fw)>.6)){st.fill.style.width=fw.toFixed(1)+'px';st._fw=fw;}

    if(st.cont&&st.drag){
      const v=st.valueAt(st.x);
      if(v!==st.lastV){st.lastV=v;if(st.lab)st.lab.textContent=v;
        if(st.touched){if(v!==st.startVal)st.changed=true;if(st.onLive)st.onLive(v);}}
    }
  },

  // ==================== СТРАНИЦЫ ====================
  _pAudio(p){
    const c=Settings.current;
    p.innerHTML=`
      ${this._lineHTML('audioMode','Режим звука',[['mono','Моно'],['stereo','Стерео'],['dolby','Dolby Vertical']],c.audioMode,'audioMode')}
      ${this._sliderHTML('masterVol','Общая громкость',0,150,c.masterVolume,'masterVol')}
      ${this._sliderHTML('effectsVol','Громкость эффектов',0,150,c.effectsVolume,'effectsVol')}
      <button id="btn-recommended" class="g-btn ghost wide"><span class="g-face">Рекомендуемые значения</span></button>`;
    this._bind(p,'audioMode','audioMode',{});
    this._bind(p,'masterVol','masterVolume',{onLive:v=>this._fade('music',BASE*this._lin(v),40)});
    this._bind(p,'effectsVol','effectsVolume',{onLive:v=>this._fade('effects',BASE*this._lin(v),40)});
    this._rec(p,'audio','Сброс звука','Вернуть рекомендуемые настройки звука?');
  },
  _pBright(p){
    const c=Settings.current;
    this._liveVals.brightness=c.brightness; this._liveVals.minBrightness=c.minBrightness;
    p.innerHTML=`
      ${this._sliderHTML('brightness','Яркость',0,150,c.brightness,'brightness')}
      ${this._sliderHTML('minBrightness','Минимальная яркость',0,50,c.minBrightness,'minBrightness')}
      <button id="btn-recommended" class="g-btn ghost wide"><span class="g-face">Рекомендуемые значения</span></button>`;
    this._bind(p,'brightness','brightness',{onLive:v=>{this._liveVals.brightness=v;this._liveBright();}});
    this._bind(p,'minBrightness','minBrightness',{onLive:v=>{this._liveVals.minBrightness=v;this._liveBright();}});
    this._rec(p,'brightness','Сброс яркости','Вернуть рекомендуемые настройки яркости?');
  },
  _pGraphics(p){
    const defs=[
      {id:'shadows',label:'Тени',tip:'shadows',options:[['ultra','Ультра'],['high','Высокие'],['medium','Средние'],['low','Низкие'],['simple','Простые'],['off','Выкл']]},
      {id:'realisticLight',label:'Реалистичный свет',tip:'realisticLight',options:[['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']]},
      {id:'render3D',label:'3D-рендер',tip:'render3D',options:[['no_distortion','Без искажений'],['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']]},
      {id:'textureQuality',label:'Качество текстур',tip:'textureQuality',options:[['ultra','Ультра'],['high','Высокий'],['medium','Средний'],['low','Низкий']]},
      {id:'drawDistance',label:'Дальность прорисовки',tip:'drawDistance',options:[['no_simplification','Без упрощений'],['far','Дальний'],['near','Недалёкий'],['close','Ближний']]}
    ];
    p.innerHTML=defs.map(d=>this._lineHTML(d.id,d.label,d.options,String(Settings.current[d.id]),d.tip)).join('')+
      `<button id="btn-recommended" class="g-btn ghost wide"><span class="g-face">Рекомендуемые значения</span></button>`;
    defs.forEach(d=>this._bind(p,d.id,d.id,{}));
    this._rec(p,'graphics','Сброс графики','Вернуть рекомендуемые настройки графики?');
  },
  _rec(p,cat,title,text){
    const b=p.querySelector('#btn-recommended'); if(!b) return;
    b.onclick=async()=>{
      if(this._dialog) return;
      const ok=await this.confirmDialog({title,text,okText:'Сбросить',cancelText:'Отмена'});
      if(!ok) return;
      this.playUI('reset');
      Settings.resetCategory(cat);
      if(cat==='audio'){this.applyEngineVolumes(150);this._audioMode();}
      if(cat==='brightness'){this._liveVals.brightness=Settings.current.brightness;
        this._liveVals.minBrightness=Settings.current.minBrightness;}
      TABS.forEach((t,i)=>this._rebuild(i));
      this._dirtyNow();
      L('reset-category','категория: '+cat,['Settings.resetCategory(cat)']);
    };
  },
  _pSystem(p){
    p.innerHTML=`
      <div class="system-actions">
        <button id="btn-reset-settings" class="g-btn danger wide" data-tooltip="${esc(TIPS.resetAll)}"><span class="g-face">Сбросить все настройки</span><span class="tip-icon btn-tip">?</span></button>
        <button id="btn-clear-cache" class="g-btn danger wide" data-tooltip="${esc(TIPS.clearCache)}"><span class="g-face">Сбросить кэш медиа и кода</span><span class="tip-icon btn-tip">?</span></button>
        <button id="btn-clear-shaders" class="g-btn ghost wide" data-tooltip="${esc(TIPS.clearShaders)}"><span class="g-face">Очистить шейдеры</span><span class="tip-icon btn-tip">?</span></button>
        <button id="btn-save-logs" class="g-btn ghost wide" data-tooltip="${esc(TIPS.saveLogs)}"><span class="g-face">Сохранить логи</span><span class="tip-icon btn-tip">?</span></button>
      </div>`;
    p.querySelector('#btn-reset-settings').onclick=async()=>{
      if(this._dialog) return;
      const ok=await this.confirmDialog({title:'Сброс всех настроек',text:'Вернуть ВСЕ настройки к заводским? Игра перезапустится.',okText:'Сбросить всё',cancelText:'Отмена',danger:true});
      if(!ok) return;
      this.playUI('reset'); Settings.reset();
      this._snap=Object.assign({},Settings.current); this._dirtyNow();
      setTimeout(()=>location.reload(),350);
    };
    p.querySelector('#btn-clear-cache').onclick=async()=>{
      if(this._dialog) return;
      const ok=await this.confirmDialog({title:'Очистка кэша',text:'Очистить кэш медиа и кода? Игра перезапустится.',okText:'Очистить',cancelText:'Отмена',danger:true});
      if(!ok) return;
      this.playUI('reset'); this._stopMusic(150); this._cleanup();
      const reload=()=>{try{localStorage.removeItem('woland_version');}catch(x){} location.reload();};
      setTimeout(reload,1200);
      try{ if(window.caches){const k=await caches.keys();await Promise.all(k.map(x=>caches.delete(x)));}
        const r=await navigator.serviceWorker?.getRegistration(); await r?.update?.(); }catch(x){}
      try{const q=indexedDB.deleteDatabase('woland_db');q.onsuccess=q.onerror=q.onblocked=reload;}catch(x){reload();}
    };
    p.querySelector('#btn-clear-shaders').onclick=async()=>{
      if(this._dialog) return;
      const ok=await this.confirmDialog({title:'Очистить шейдеры',text:'Удалить кэш GPU-шейдеров? Они пересоберутся автоматически.',okText:'Очистить',cancelText:'Отмена'});
      if(!ok) return;
      this.playUI('reset');
      if(window.WShaders?.clearCache){try{await WShaders.clearCache();}catch(x){}}
      else await this.confirmDialog({title:'Шейдеры',text:'Модуль шейдеров не установлен — очищать нечего.',okText:'OK'});
    };
    p.querySelector('#btn-save-logs').onclick=async()=>{
      if(this._dialog) return;
      this.playUI('btn_click'); await this._logsDialog();
    };
  },

  async _logsDialog(){
    if(!window.WLogs){await this.confirmDialog({title:'Логи',text:'Блок логов не загружен.',okText:'OK'});return;}
    const today=new Date().toISOString().slice(0,10);
    const ov=document.createElement('div'); ov.className='wm-overlay';
    ov.innerHTML=`
      <div class="wm-dialog glass" role="alertdialog" aria-modal="true">
        <div class="wm-dialog-title">Сохранить логи</div>
        <div class="wm-dialog-text">
          <div class="lg-dates">
            <label>От:<input type="date" id="lg-from" value="${today}"></label>
            <label>До:<input type="date" id="lg-to" value="${today}"></label>
          </div>
          <label class="lg-chk"><input type="checkbox" id="lg-all" checked> За всё время</label>
          <label class="lg-chk"><input type="checkbox" id="lg-err"> Только ошибки</label>
          <div class="lg-n">Записей: <span id="lg-n">…</span></div>
        </div>
        <div class="wm-dialog-buttons col">
          <button type="button" class="g-btn primary wm-b" id="lg-dl"><span class="g-face">Скачать wm.logs.txt</span></button>
          <button type="button" class="g-btn ghost wm-b" id="lg-json"><span class="g-face">Скачать .json</span></button>
          <button type="button" class="g-btn ghost wm-b" id="lg-no"><span class="g-face">Отмена</span></button>
        </div>
      </div>`;
    (this._layout||document.body).appendChild(ov);
    requestAnimationFrame(()=>requestAnimationFrame(()=>ov.classList.add('show')));
    const opts=()=>{const o={};
      if(!ov.querySelector('#lg-all').checked){
        const f=ov.querySelector('#lg-from').value,t=ov.querySelector('#lg-to').value;
        if(f)o.from=f+'T00:00:00'; if(t)o.to=t+'T23:59:59';}
      if(ov.querySelector('#lg-err').checked)o.errorsOnly=true; return o;};
    const upd=async()=>{try{const r=await WLogs.queryAsync(opts());
      const e=ov.querySelector('#lg-n'); if(e)e.textContent=r.length;}catch(x){}};
    ['#lg-from','#lg-to','#lg-all','#lg-err'].forEach(s=>ov.querySelector(s).addEventListener('change',upd));
    upd();
    const close=s=>{if(s)this.playUI(s);ov.classList.remove('show');setTimeout(()=>ov.remove(),150);};
    ov.querySelector('#lg-dl').onclick=async()=>{const o=opts();this.playUI('transition');
      await WLogs.saveAsAsync(o,o.errorsOnly?'wm.errors.txt':'wm.logs.txt');close(null);};
    ov.querySelector('#lg-json').onclick=async()=>{const o=opts();this.playUI('transition');
      if(WLogs.saveJSONAsync) await WLogs.saveJSONAsync(o,o.errorsOnly?'wm.errors.json':'wm.logs.json');close(null);};
    ov.querySelector('#lg-no').onclick=()=>close('btn_back');
    ov.onclick=e=>{if(e.target===ov)close('btn_back');};
  },

  markChanged(){this._dirty();},
  async saveSettings(){
    this.playUI('transition'); Settings.save();
    this._snap=Object.assign({},Settings.current); this._dirtyNow();
    this._buzz(this._canVib?[12,28,16]:14);
    L('save','настройки сохранены',['Settings.save()']);
  },

  confirmDialog({title='Подтверждение',text='',okText='Да',cancelText='Нет',danger=false,buttons=null}={}){
    if(this._dialog) return Promise.resolve(false);
    this._dialog=true; this._buzz(10);
    const btns=buttons||[{id:false,label:cancelText,cls:'ghost'},{id:true,label:okText,cls:danger?'danger':'primary'}];
    const enterId=buttons?buttons[0].id:true;
    return new Promise(res=>{
      const ov=document.createElement('div'); ov.className='wm-overlay';
      ov.innerHTML=`
        <div class="wm-dialog glass" role="alertdialog" aria-modal="true">
          <div class="wm-dialog-title">${esc(title)}</div>
          <div class="wm-dialog-text">${esc(text)}</div>
          <div class="wm-dialog-buttons ${btns.length>2?'col':''}">
            ${btns.map((b,i)=>`<button type="button" data-i="${i}" class="g-btn ${esc(b.cls)} wm-b"><span class="g-face">${esc(b.label)}</span></button>`).join('')}
          </div>
        </div>`;
      (this._layout||document.body).appendChild(ov);
      requestAnimationFrame(()=>requestAnimationFrame(()=>ov.classList.add('show')));
      let closing=false;
      const close=(r,s)=>{ if(closing)return; closing=true;
        document.removeEventListener('keydown',onKey);
        if(s)this.playUI(s); ov.classList.remove('show'); this._dialog=false;
        setTimeout(()=>{ov.remove();res(r);},150);};
      const onKey=e=>{
        if(!ov.isConnected){document.removeEventListener('keydown',onKey);return;}
        if(e.key==='Escape'){e.preventDefault();close(btns.length>2?'stay':false,'btn_back');}
        if(e.key==='Enter'){e.preventDefault();close(enterId,'btn_select');}
        if(e.key==='Tab'){e.preventDefault();const a=[...ov.querySelectorAll('.wm-b')];
          a[(a.indexOf(document.activeElement)+1)%a.length].focus();}
      };
      document.addEventListener('keydown',onKey);
      ov.querySelectorAll('.wm-b').forEach(b=>{
        b.onclick=()=>{const d=btns[parseInt(b.dataset.i,10)];
          close(d.id,(d.id==='discard'||d.id===false)?'btn_back':'btn_select');};});
      ov.onclick=e=>{if(e.target===ov)close(btns.length>2?'stay':false,'btn_back');};
      ov.querySelector('.wm-b')?.focus();
    });
  },

  // ==================== ТИП 1: ПИЛЮЛЯ-ПЕРЕКЛЮЧАТЕЛЬ ====================
  _initPill(){
    const bar=document.getElementById('cat-bar'); if(!bar) return;
    this._measureView(); this._measurePill();
    const i=TABS.findIndex(t=>t.id===this.currentTab);
    this._ph.x=this._ph.target=this._ph.centers[i];
    this._ph.y=this._ph.yT=0;
    this._pageX=i;this._pageV=0;this._shown=i;
    this._drawPill(true);
    const onR=()=>{
      this._ph.rect=null; this._measureView(); this._measurePill();
      const j=TABS.findIndex(t=>t.id===this.currentTab);
      this._ph.x=this._ph.target=this._ph.centers[j];
      this._ph.v=0;this._ph.y=0;this._ph._css='';
      this._pageX=j;this._pageV=0;this._shown=-1;
      this._drawPill(true);
      this._liq.forEach(st=>{ if(!st.el.isConnected) return;
        st.measured=false;st.measure();
        if(!st.cont) st.x=st.target=st.pos[st.idx];
        else st.x=st.target=st.min+(st.max-st.min)*(((st.lastV??st.cMin)-st.cMin)/((st.cMax-st.cMin)||1));
        st._css='';st._fw=-1;this._draw(st,true);});
    };
    if('ResizeObserver' in window){this._ro=new ResizeObserver(onR);this._ro.observe(bar);}
    else window.addEventListener('resize',onR);
  },
  _measurePill(){
    const bar=document.getElementById('cat-bar'), pill=document.getElementById('cat-pill');
    if(!bar||!pill) return;
    const r=bar.getBoundingClientRect(), ph=this._ph;
    ph.rect=r;
    ph.segW=(r.width-ph.pad*2)/TABS.length;
    ph.centers=TABS.map((_,i)=>ph.pad+ph.segW*(i+.5));
    const w=ph.segW-6, h=r.height-10;
    pill.style.width=w+'px'; pill.style.height=h+'px';
    ph.halfW=w/2;
    Lens.setPillSize(w*1.12,h*1.12);
  },
  _pDown(e){
    if(!this._active) return;
    this._retryMusic();
    const bar=document.getElementById('cat-bar');
    try{bar.setPointerCapture(e.pointerId);}catch(x){}
    this._ph.rect=null; this._measurePill();
    const x=e.clientX-this._ph.rect.left, ph=this._ph;
    ph.drag=false;ph.moved=false;ph.downX=x;ph.downT=performance.now();
    ph.downIdx=clamp(Math.floor((x-ph.pad)/ph.segW),0,TABS.length-1);
    ph.force=this._force(e,ph);ph.pressX=x;
    if(Math.abs(ph.v)>40) ph.brake=performance.now()+BRAKE_MS;
    ph.target=ph.centers[ph.downIdx];
    this._wake(ph);
    const pill=document.getElementById('cat-pill');
    if(pill) pill.style.willChange='transform';
    this._buzz(this._canVib?Math.round(4+ph.force*7):5);
  },
  _pMove(e){
    const ph=this._ph;
    if(!ph.downT||!ph.rect) return;
    const r=ph.rect, x=e.clientX-r.left, y=e.clientY-r.top-r.height/2;
    ph.force=this._force(e,ph);ph.pressX=x;
    if(!ph.moved&&(Math.abs(x-ph.downX)>6||Math.abs(y)>4)) ph.moved=true;
    if(!ph.moved) return;
    ph.drag=true;ph.brake=0;
    const c0=ph.centers[0], cN=ph.centers[TABS.length-1];
    if(x<c0){ph.over=c0-x;ph.side=-1;ph.target=c0-fPush(fPress(ph.over));}
    else if(x>cN){ph.over=x-cN;ph.side=1;ph.target=cN+fPush(fPress(ph.over));}
    else{ph.over=0;ph.side=0;ph.target=x;}
    if(y<-PILL_Y_LIM) ph.yT=-PILL_Y_LIM-Math.min(PILL_Y_LIM,(-PILL_Y_LIM-y)*PILL_Y_WALL);
    else if(y>PILL_Y_LIM) ph.yT=PILL_Y_LIM+Math.min(PILL_Y_LIM,(y-PILL_Y_LIM)*PILL_Y_WALL);
    else ph.yT=y;
    if(this._canVib){
      ph.pathAcc+=Math.abs(x-(ph._lastX??x)); ph._lastX=x;
      if(ph.pathAcc>HAPTIC_PX*1.4){ph.pathAcc=0;
        const t=performance.now();
        if(t-ph.lastVib>28){try{navigator.vibrate(Math.round(3+ph.force*5));}catch(x){} ph.lastVib=t;}}
      if(ph.comp>.10&&!ph._wallV){ph._wallV=true;
        const q=Math.round(clamp(8+ph.comp*44,8,22));
        try{navigator.vibrate([q,12,Math.round(q*.7)]);}catch(x){}}
      else if(ph.comp<.04) ph._wallV=false;
    }
  },
  _pUp(e){
    const ph=this._ph; if(!ph.downT) return;
    const wasDrag=ph.moved, di=ph.downIdx;
    ph.downT=0;ph.drag=false;ph.force=0;ph._lastX=null;ph.over=0;ph.yT=0;ph.side=0;
    try{document.getElementById('cat-bar').releasePointerCapture(e.pointerId);}catch(x){}
    const c0=ph.centers[0], cN=ph.centers[TABS.length-1];
    ph.target=clamp(ph.target,c0,cN);
    if(!wasDrag){this._commit(di);return;}
    const i=clamp(Math.round((clamp(ph.x,c0,cN)-ph.pad)/ph.segW-.5),0,TABS.length-1);
    ph.target=ph.centers[i]; this._commit(i);
  },
  _pCancel(){
    const ph=this._ph;
    ph.downT=0;ph.drag=false;ph.force=0;ph.over=0;ph.yT=0;ph._lastX=null;
    ph.target=ph.centers[TABS.findIndex(t=>t.id===this.currentTab)];
  },
  _drawPill(force){
    const pill=document.getElementById('cat-pill'), track=document.getElementById('pages-track');
    if(!pill) return;
    const ph=this._ph, g=ph.glass, f=ph.fS, comp=ph.comp;
    const sp=Math.abs(ph.vS);
    const stretch=this._reduced?0:Math.min(sp/STRETCH_DIV,STRETCH_MAX*.8);
    const grow=1+.10*g;
    let sx=(1+stretch)*(1-comp)*grow;
    let sy=(1/Math.pow(Math.max(.5,1+stretch),VOL_POW))*(1+comp*.78)*grow;
    sx*=(1-f*DEPTH*.26); sy*=(1-f*DEPTH*.8);
    const wy=Math.min(1,Math.max(0,Math.abs(ph.y)-PILL_Y_LIM)/PILL_Y_LIM);
    sy*=(1-wy*.16); sx*=(1+wy*.09);
    const skew=this._reduced?0:clamp(-ph.vS/1100,-SKEW_MAX*.6,SKEW_MAX*.6);

    const css=`translate3d(${ph.x.toFixed(2)}px,${ph.y.toFixed(2)}px,0) translate(-50%,-50%) skewX(${skew.toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    if(force||css!==ph._css){pill.style.transform=css;ph._css=css;}
    if(force||Math.abs(ph._g-g)>.02){
      pill.style.setProperty('--glass',g.toFixed(3));
      const on=g>.02;
      if(on!==pill.classList.contains('glass-on')) pill.classList.toggle('glass-on',on);
      if(this._glassOwner===ph) Lens.scale('pill',REFRACT_PILL_PX*g);
      ph._g=g;
    }
    if(force||Math.abs(ph._f-f)>.02){
      pill.style.setProperty('--depth',f.toFixed(3));
      pill.style.setProperty('--pressx',(ph.pressX-ph.x+ph.halfW).toFixed(1)+'px');
      ph._f=f;
    }
    if(force||Math.abs(ph._c-comp)>.015){
      pill.style.setProperty('--comp',comp.toFixed(3));
      pill.style.setProperty('--compdir',ph.side||1);
      ph._c=comp;
    }
    if(track){
      const w=this._viewW||track.parentElement.clientWidth||innerWidth;
      const t=`translate3d(${(-this._pageX*w).toFixed(2)}px,0,0)`;
      if(force||t!==this._trackCss){track.style.transform=t;this._trackCss=t;}
      const sh=Math.round(this._pageX);
      if(force||sh!==this._shown){
        this._shown=sh;
        const k=track.children;
        for(let i=0;i<k.length;i++) k[i].style.visibility=Math.abs(i-this._pageX)<1.15?'visible':'hidden';
      }
    }
  },

  // ==================== СТИЛИ ====================
  _css(){ return `
    .settings-layout{position:absolute;inset:0;display:flex;flex-direction:column;
      background:#07060c;color:#fff;overflow:hidden;
      font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
      -webkit-font-smoothing:antialiased;}

    .wm-fog{position:absolute;inset:-25%;pointer-events:none;z-index:0;}
    .wm-fog i{position:absolute;display:block;border-radius:50%;filter:blur(8px);}
    .wm-fog i:nth-child(1){width:70%;height:66%;left:-6%;top:-4%;
      background:radial-gradient(closest-side,rgba(48,88,215,.58),transparent 72%);animation:f1 30s ease-in-out infinite alternate;}
    .wm-fog i:nth-child(2){width:62%;height:58%;right:-6%;top:24%;
      background:radial-gradient(closest-side,rgba(20,32,112,.64),transparent 72%);animation:f2 36s ease-in-out infinite alternate;}
    .wm-fog i:nth-child(3){width:78%;height:64%;left:6%;bottom:-12%;
      background:radial-gradient(closest-side,rgba(114,46,192,.50),transparent 74%);animation:f3 27s ease-in-out infinite alternate;}
    @keyframes f1{0%{opacity:.72;transform:translate3d(0,0,0) scale(1)}100%{opacity:.98;transform:translate3d(7%,5%,0) scale(1.12)}}
    @keyframes f2{0%{opacity:.88;transform:translate3d(0,0,0) scale(1)}100%{opacity:.6;transform:translate3d(-8%,6%,0) scale(1.09)}}
    @keyframes f3{0%{opacity:.62;transform:translate3d(0,0,0) scale(1)}100%{opacity:.96;transform:translate3d(5%,-6%,0) scale(1.14)}}
    .settings-layout>*:not(.wm-fog):not(.wm-overlay):not(#settings-exit-veil){position:relative;z-index:1;}

    /* статичное стекло карточек — один раз, не перерисовывается */
    .glass{background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.13);
      -webkit-backdrop-filter:blur(22px) saturate(1.8) brightness(1.06);
      backdrop-filter:blur(22px) saturate(1.8) brightness(1.06);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.26),inset 0 -1px 0 rgba(255,255,255,.05),0 10px 30px rgba(0,0,0,.34);}
    @supports not ((backdrop-filter:blur(2px)) or (-webkit-backdrop-filter:blur(2px))){
      .glass{background:rgba(30,26,46,.88);}}

    .settings-header{display:flex;align-items:center;justify-content:space-between;gap:10px;
      padding:12px 16px;padding-top:calc(12px + env(safe-area-inset-top));flex-shrink:0;}
    .settings-title{font-size:17px;font-weight:600;letter-spacing:-.2px;opacity:.95;}

    /* ---------- iOS-КНОПКИ ---------- */
    .g-btn{position:relative;padding:0;height:38px;min-width:90px;border:none;background:none;
      cursor:pointer;font-family:inherit;color:#fff;border-radius:999px;overflow:hidden;
      --press:0;--gx:50%;--gy:50%;
      transition:transform .25s cubic-bezier(.32,.72,0,1),filter .2s ease,opacity .25s ease;}
    .g-btn::before{content:'';position:absolute;inset:0;border-radius:inherit;
      background:rgba(255,255,255,.085);border:1px solid rgba(255,255,255,.22);
      -webkit-backdrop-filter:blur(18px) saturate(1.7) brightness(1.08);
      backdrop-filter:blur(18px) saturate(1.7) brightness(1.08);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.36),inset 0 -1px 0 rgba(255,255,255,.07),0 6px 18px rgba(0,0,0,.32);}
    .g-btn::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
      background:radial-gradient(130px 84px at var(--gx) var(--gy),rgba(255,255,255,.32),transparent 70%);
      opacity:var(--press);transition:opacity .22s ease;}
    .g-face{position:relative;z-index:2;display:flex;align-items:center;justify-content:center;
      height:100%;padding:0 20px;font-size:15px;font-weight:590;letter-spacing:-.1px;white-space:nowrap;}
    .g-btn.pressed,.g-btn:active{transform:scale(.955);filter:brightness(1.14);}
    .g-btn.primary::before{background:rgba(255,44,44,.28);border-color:rgba(255,110,110,.58);}
    .g-btn.danger::before{background:rgba(150,10,10,.44);border-color:rgba(255,60,60,.52);}
    .g-btn.wide{width:100%;height:48px;}
    .g-btn.wide .g-face{justify-content:flex-start;padding:0 46px 0 18px;font-size:14px;font-weight:560;}
    .save-btn{opacity:.32;pointer-events:none;filter:saturate(.3) brightness(.85);}
    .save-btn.show{opacity:1;pointer-events:auto;filter:none;}
    .hapt{animation:hapt .13s ease;}
    @keyframes hapt{35%{transform:scale(1.03)}70%{transform:scale(.99)}100%{transform:scale(1)}}

    /* ---------- СТРАНИЦЫ ---------- */
    .settings-pages{position:relative;flex:1;overflow:hidden;contain:layout paint;}
    .pages-track{display:flex;height:100%;width:100%;}
    .settings-page{flex:0 0 100%;width:100%;height:100%;overflow-y:auto;overflow-x:hidden;
      padding:6px 0 22px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:12px;
      scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.22) transparent;contain:layout paint;}
    .settings-page::-webkit-scrollbar{width:5px;}
    .settings-page::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:3px;}
    .settings-page>*{flex:0 0 auto;animation:rise .34s cubic-bezier(.32,.72,0,1) both;}
    .settings-page>*:nth-child(2){animation-delay:.03s}
    .settings-page>*:nth-child(3){animation-delay:.06s}
    .settings-page>*:nth-child(4){animation-delay:.09s}
    .settings-page>*:nth-child(5){animation-delay:.12s}
    .settings-page>*:nth-child(6){animation-delay:.15s}
    @keyframes rise{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}

    /* ---------- КАРТОЧКА: без contain, чтобы рычаг НЕ клипался ---------- */
    .setting-group{width:90%;max-width:660px;padding:14px 18px 10px;border-radius:26px;
      display:flex;flex-direction:column;gap:4px;box-sizing:border-box;overflow:visible;}
    .sg-head{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:22px;}
    .sg-title{font-size:14px;font-weight:590;color:rgba(255,255,255,.92);letter-spacing:-.1px;}
    .sg-right{display:flex;align-items:center;gap:9px;flex-shrink:0;}
    .sg-right b{font-size:14px;font-weight:600;color:#fff;font-variant-numeric:tabular-nums;opacity:.75;}
    .tip-icon{display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:50%;
      font-size:11px;font-weight:700;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.20);
      color:rgba(255,255,255,.75);cursor:help;flex-shrink:0;}
    .tip-icon.btn-tip{position:absolute;right:16px;top:50%;transform:translateY(-50%);z-index:3;}

    /* ---------- ЛИНИЯ ---------- */
    .liq-line{position:relative;height:64px;touch-action:none;user-select:none;-webkit-user-select:none;
      outline:none;overflow:visible;}
    .liq-line.has-stops{height:74px;}
    .liq-track{position:absolute;left:28px;right:28px;top:37px;height:6px;border-radius:999px;z-index:0;
      background:rgba(255,255,255,.18);box-shadow:inset 0 1px 2px rgba(0,0,0,.35);}
    .liq-fill{position:absolute;left:28px;top:37px;height:6px;border-radius:999px;z-index:0;
      background:linear-gradient(90deg,rgba(255,255,255,.84),rgba(255,255,255,.97));
      box-shadow:0 0 10px rgba(255,255,255,.26);pointer-events:none;}

    /* ---------- СТОПЫ: подписи ВЫШЕ рычага, зазор гарантирован ---------- */
    .liq-stop{position:absolute;top:40px;left:calc(28px + (100% - 56px)*var(--t));z-index:1;
      transform:translate(-50%,-50%);background:none;border:none;cursor:pointer;padding:8px;
      color:rgba(255,255,255,.42);font-family:inherit;
      transition:color .22s ease,transform .22s cubic-bezier(.32,.72,0,1);}
    .liq-stop:active{transform:translate(-50%,-50%) scale(.9);}
    .liq-stop.on{color:#fff;}
    .liq-dot{display:block;width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.55;
      transition:opacity .22s,box-shadow .22s,transform .22s;}
    .liq-stop.on .liq-dot{opacity:1;box-shadow:0 0 8px rgba(255,255,255,.6);transform:scale(1.15);}
    .liq-label{position:absolute;bottom:calc(100% + 13px);left:50%;transform:translateX(-50%);
      font-size:10px;font-weight:600;text-align:center;line-height:1.2;white-space:normal;
      width:max-content;max-width:86px;padding:2px 7px;border-radius:8px;
      background:rgba(12,10,20,.62);color:rgba(255,255,255,.66);
      -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
      transition:background .22s,color .22s;pointer-events:none;}
    .liq-stop.on .liq-label{background:rgba(255,255,255,.20);color:#fff;}

    /* ---------- РЫЧАГ: покой матовый, касание → прозрачная линза ---------- */
    .liq-thumb{position:absolute;top:0;left:0;width:44px;height:28px;border-radius:999px;
      z-index:2;pointer-events:none;--glass:0;
      background:rgba(255,255,255,calc(.03 + .05*var(--glass)));
      border:1px solid rgba(255,255,255,calc(.30 + .26*var(--glass)));
      box-shadow:
        inset 0 1px 1px rgba(255,255,255,.48),
        inset 0 -1px 1px rgba(255,255,255,.15),
        inset 0 0 10px rgba(255,255,255,calc(var(--comp,0)*.30)),
        0 var(--lift,8px) 14px rgba(0,0,0,.30);}
    /* матовая «заглушка» — в покое непрозрачна (Apple: visually quiet) */
    .t-solid{position:absolute;inset:0;border-radius:inherit;z-index:1;pointer-events:none;
      background:linear-gradient(180deg,#fdfdff,#d8dade 52%,#eceef2);
      opacity:calc(1 - var(--glass));transition:opacity .06s linear;}
    /* преломление включается ТОЛЬКО на活 рычаге */
    .refract .liq-thumb.glass-on{
      -webkit-backdrop-filter:url(#wm-gl-thumb) saturate(1.16) brightness(1.10);
      backdrop-filter:url(#wm-gl-thumb) saturate(1.16) brightness(1.10);}
    .gl-rim{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:3;
      background:linear-gradient(158deg,rgba(255,255,255,.70),rgba(255,255,255,.12) 34%,rgba(255,255,255,0) 58%,rgba(255,255,255,.34));
      -webkit-mask-image:radial-gradient(ellipse at 50% 50%,transparent 64%,#000 92%);
      mask-image:radial-gradient(ellipse at 50% 50%,transparent 64%,#000 92%);
      opacity:calc(.35 + .65*var(--glass));}
    .gl-spec{position:absolute;left:10%;right:10%;top:8%;height:34%;border-radius:999px;
      pointer-events:none;z-index:3;filter:blur(1px);
      background:linear-gradient(180deg,rgba(255,255,255,.40),rgba(255,255,255,0));
      opacity:calc(.30 + .45*var(--glass));}
    .gl-press{position:absolute;top:50%;left:var(--pressx,50%);width:40px;height:34px;z-index:4;
      transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;
      background:radial-gradient(circle,rgba(255,255,255,.44),transparent 68%);opacity:var(--depth,0);}
    .gl-ripple{position:absolute;top:50%;left:var(--rx,50%);width:8px;height:8px;z-index:5;
      transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;
      border:1.5px solid rgba(255,255,255,.55);opacity:0;}
    .liq-thumb.rip .gl-ripple{animation:ripple .55s cubic-bezier(.22,.61,.36,1);}
    @keyframes ripple{0%{width:8px;height:8px;opacity:.7}100%{width:50px;height:32px;opacity:0}}
    .liq-thumb::after{content:'';position:absolute;top:10%;bottom:10%;z-index:2;pointer-events:none;
      width:calc(var(--comp,0)*20px);
      left:calc(50% + var(--compdir,1)*(-21px - var(--comp,0)*5px));
      transform:translateX(-50%);border-radius:50%;
      background:radial-gradient(closest-side,rgba(255,255,255,.44),transparent 76%);opacity:var(--comp,0);}

    .system-actions{display:flex;flex-direction:column;gap:12px;width:90%;max-width:660px;align-items:stretch;}

    /* ---------- ТИП 1: БАР. Подписи ПОВЕРХ пилюли → всегда читаемы ---------- */
    .cat-bar-wrap{padding:10px 14px;padding-bottom:calc(10px + env(safe-area-inset-bottom));flex-shrink:0;}
    .cat-bar{position:relative;display:flex;height:56px;border-radius:999px;touch-action:none;
      user-select:none;-webkit-user-select:none;max-width:580px;margin:0 auto;
      background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);
      -webkit-backdrop-filter:blur(22px) saturate(1.7);backdrop-filter:blur(22px) saturate(1.7);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.20),0 10px 30px rgba(0,0,0,.36);}
    .cat-btn{flex:1;position:relative;z-index:3;background:none;border:none;cursor:pointer;
      color:rgba(255,255,255,.52);font-size:14px;font-weight:600;letter-spacing:-.1px;
      border-radius:999px;font-family:inherit;
      transition:color .26s ease,transform .22s cubic-bezier(.32,.72,0,1);}
    .cat-btn:active{transform:scale(.96);}
    .cat-btn.active{color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.45);}
    .pill{position:absolute;left:0;top:50%;z-index:2;border-radius:999px;pointer-events:none;--glass:0;
      background:rgba(255,255,255,calc(.04 + .05*var(--glass)));
      border:1px solid rgba(255,255,255,calc(.28 + .22*var(--glass)));
      box-shadow:inset 0 1px 1px rgba(255,255,255,.46),inset 0 -1px 1px rgba(255,255,255,.14),
        inset 0 0 12px rgba(255,255,255,calc(var(--comp,0)*.26)),0 6px 16px rgba(0,0,0,.32);}
    .p-solid{position:absolute;inset:0;border-radius:inherit;z-index:1;pointer-events:none;
      background:linear-gradient(180deg,rgba(255,255,255,.30),rgba(255,255,255,.14));
      opacity:calc(1 - var(--glass));transition:opacity .06s linear;}
    .refract .pill.glass-on{
      -webkit-backdrop-filter:url(#wm-gl-pill) saturate(1.18) brightness(1.10);
      backdrop-filter:url(#wm-gl-pill) saturate(1.18) brightness(1.10);}
    .pill .gl-spec{left:7%;right:7%;top:8%;height:32%;}
    .pill .gl-press{width:56px;height:44px;}
    .pill::before{content:'';position:absolute;top:12%;bottom:12%;z-index:2;pointer-events:none;
      width:calc(var(--comp,0)*32px);
      left:calc(50% + var(--compdir,1)*(-50% + var(--comp,0)*9px));
      transform:translateX(-50%);border-radius:50%;
      background:radial-gradient(closest-side,rgba(255,255,255,.36),transparent 78%);opacity:var(--comp,0);}

    .perf-low .liq-thumb.glass-on,.perf-low .pill.glass-on{
      -webkit-backdrop-filter:blur(4px) brightness(1.12) saturate(1.2);
      backdrop-filter:blur(4px) brightness(1.12) saturate(1.2);}

    /* ---------- ДИАЛОГИ ---------- */
    .wm-overlay{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
      background:rgba(0,0,0,0);transition:background .24s ease;}
    .wm-overlay.show{background:rgba(4,3,10,.55);}
    .wm-dialog{width:min(90%,360px);padding:22px;border-radius:30px;background:rgba(28,24,44,.74);
      -webkit-backdrop-filter:blur(30px) saturate(1.9) brightness(1.08);
      backdrop-filter:blur(30px) saturate(1.9) brightness(1.08);
      border:1px solid rgba(255,255,255,.16);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 24px 60px rgba(0,0,0,.55);
      transform:translateY(14px) scale(.94);opacity:0;
      transition:transform .34s cubic-bezier(.32,.72,0,1),opacity .24s ease;}
    .wm-overlay.show .wm-dialog{transform:none;opacity:1;}
    .wm-dialog-title{font-size:19px;font-weight:640;letter-spacing:-.3px;margin-bottom:8px;text-align:center;}
    .wm-dialog-text{font-size:14px;color:rgba(255,255,255,.74);line-height:1.5;margin-bottom:18px;text-align:center;}
    .wm-dialog-buttons{display:flex;gap:10px;}
    .wm-dialog-buttons.col{flex-direction:column;}
    .wm-dialog-buttons .g-btn{flex:1;height:48px;}
    .lg-dates{display:flex;gap:10px;margin-bottom:10px;}
    .lg-dates label{flex:1;font-size:12px;color:rgba(255,255,255,.6);display:block;text-align:left;}
    .lg-dates input{width:100%;margin-top:4px;padding:7px 9px;background:rgba(255,255,255,.07);
      color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:10px;font-family:inherit;font-size:12px;}
    .lg-chk{display:flex;align-items:center;gap:8px;font-size:13px;color:rgba(255,255,255,.82);margin-bottom:8px;}
    .lg-chk input{width:17px;height:17px;accent-color:#ff4a4a;}
    .lg-n{font-size:12px;color:rgba(255,255,255,.48);}

    .wm-tooltip{position:fixed;z-index:120;padding:11px 15px;max-width:270px;
      background:rgba(30,26,46,.90);color:#fff;font-size:13px;line-height:1.45;
      border:1px solid rgba(255,255,255,.16);border-radius:16px;
      -webkit-backdrop-filter:blur(20px) saturate(1.7);backdrop-filter:blur(20px) saturate(1.7);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 12px 32px rgba(0,0,0,.5);
      opacity:0;transform:translateY(6px) scale(.96);
      transition:opacity .18s,transform .26s cubic-bezier(.32,.72,0,1);pointer-events:none;}
    .wm-tooltip.show{opacity:1;transform:none;}

    @media (prefers-reduced-motion:reduce){
      .settings-page>*,.wm-fog i{animation:none;}
      .g-btn,.cat-btn,.wm-dialog,.wm-tooltip,.hapt,.gl-ripple,.liq-stop,.liq-dot,.liq-label{transition:none;animation:none;}}
  `; }
};
