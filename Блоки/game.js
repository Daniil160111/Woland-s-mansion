// Блоки/game.js · v9 «Clean Boot» — Woland's Mansion
// ============================================================================
// Загрузчик 1:1 как в index (пентаграмма+3 строки+музыка load_theme+veil).
// Никакого служебного текста на экране. HUD/кнопки рабочие. meta.coins/drawings
// существуют всегда и персистентны (META_KEY). Лут-струя (монеты по 0.1с).
// Выход: 3 этапа цепи (door_unlock_1/2/3) → белый свет → результаты.
// Вспышка: удержание до 10с, перезарядка 20с, ослепляет Воланда.
// Эхо по объёму комнаты; ветер только от окон/выхода; фон-музыка особняка
// (amb_music_1..4, пауза 60–120с); страшные 8–15с, гром 30–50с (вне погони);
// сердце только при стрессе/аритмии. Смерть: падение, ч/б, slow 50%, HUD 0.5с,
// Good night! 1с, затемнение за 1.5с до конца lose_theme → результаты (звук гаснет).
// Пауза: slow 50% + ч/б + громкости 50%; при выходе восстанавливаются.
// ============================================================================
'use strict';

const CDN = [
  'https://cdn.babylonjs.com/babylon.js',
  'https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js',
  'https://unpkg.com/babylonjs@7.54.3/babylon.js'
];
let B = null;
const SAVE_KEY = 'wm_save_v90';
const META_KEY = 'wm_meta_v90';
const DB_NAME = 'woland_assets', DB_VER = 2, STORE = 'files';
const FH = 7.5, WH = 5.2;
const INTRO_T = 60, BAT_MAX = 180, BURST_MAX = 10, BURST_CD = 20;
const TAU = Math.PI * 2;

const clamp = (v,a,b) => v<a?a:v>b?b:v;
const lerp = (a,b,t) => a+(b-a)*t;
const rnd = (a,b) => a+Math.random()*(b-a);
const rndI = (a,b) => Math.floor(a+Math.random()*(b-a+1));
const pick = a => a[Math.floor(Math.random()*a.length)];
const sleep = ms => new Promise(r=>setTimeout(r,ms));
function mulberry32(s){let x=(s>>>0)||1;return()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return(x>>>0)/4294967296;};}
const L=(a,m,c,e,lv)=>{try{if(!window.WLogs)return;(lv==='error'?WLogs.error:lv==='warn'?WLogs.warn:lv==='debug'?WLogs.debug:WLogs.info)('game',a,m,c,e);}catch(x){}};
const fmtTime=s=>{s=Math.max(0,s|0);const m=(s/60)|0,ss=s%60,h=(m/60)|0;return(h?h+':'+String(m%60).padStart(2,'0'):String(m))+':'+String(ss).padStart(2,'0');};
const fmtMB=b=>(b/1048576).toFixed(1);
const vib=p=>{try{if(navigator.vibrate)navigator.vibrate(p);}catch(x){}};

const DIFFS = {
  easy:{label:'ЛЁГКИЙ',spd:.72,chase:3.4,scare:.55,see:20,hear:.7,stun:[3,5]},
  normal:{label:'НОРМАЛЬНЫЙ',spd:1,chase:4.4,scare:1,see:24,hear:1,stun:[2.5,4]},
  hard:{label:'СЛОЖНЫЙ',spd:1.18,chase:5.2,scare:1.35,see:28,hear:1.25,stun:[2,3.5]},
  veryhard:{label:'ОЧЕНЬ СЛОЖНЫЙ',spd:1.35,chase:6,scare:1.7,see:32,hear:1.5,stun:[2,3]},
  secret:{label:'???',spd:1.55,chase:6.8,scare:2.1,see:36,hear:1.8,stun:[1.8,2.6]}
};
const NEED_SOUNDS = ['load_theme','menu_theme','chase','lose_theme','amb_noise','amb_music_1','amb_music_2','amb_music_3','amb_music_4',
 'wind_loop','wind_1','wind_2','wind_3','wind_4','wind_hall_1','wind_hall_2','wind_hall_3','wind_hall_4',
 'storm_1','storm_2','storm_3','storm_4','storm_5','storm_6','storm_7','storm_8','storm_9',
 'scary_1','scary_2','scary_3','scary_4','scary_5','scary_6','scary_7','scary_8','scary_9','scary_10','scary_11','scary_12','scary_13','scary_14','scary_15','scary_16',
 'scream_1','scream_2','scream_3','scream_4','voland_scream','hiss','heart_1','heart_2',
 'flashlight_on','flashlight_off','door_open_1','door_close_1','door_close_2','door_locked_1','door_locked_2','door_locked_3','door_locked_4',
 'lock_open','key_take_1','keys_take','key_show','key_exit_take_1','coin','break_1','crash','fall','btn_click',
 'door_unlock_1','door_unlock_2','door_unlock_3','key_appear'];
const NEED_TEX = ['health','health_bg','good_night','voland_portrait','game_bg','menu_font','menu_bg_1','menu_bg_2','menu_bg_3','menu_bg_4'];

const G = {
  running:false,state:'boot',paused:false,timeScale:1,
  eng:null,scene:null,cam:null,canvas:null,root:null,pipe:null,glow:null,
  seed:0,rng:Math.random,diff:'normal',D:DIFFS.normal,opts:{},
  time:0,acc:0,last:0,hz:60,lastRender:0,shadowSize:1024,maxZ:180,renderH:720,isMobile:false,
  walls:[],surfaces:[],doors:[],rooms:[],commons:[],pickups:[],containers:[],mirrors:[],interact:[],drawings:[],shadowCasters:[],windSrc:[],
  balconyDoor:null,exitDoor:null,
  pl:{x:0,y:0,z:6,yaw:Math.PI,pitch:0,vy:0,eye:1.7,eyeT:1.7,
      stam:100,stamMax:100,fatigue:0,stress:0,arrhythmia:0,crouch:false,run:false,
      bat:BAT_MAX,batMax:BAT_MAX,flash:true,flashOnT:0,heat:0,flashHold:0,flashRecharge:0,
      keys:0,coins:0,drawings:0,notes:0,doors:0,exitKey:false,
      stepAcc:0,bob:0,bobAmp:0,land:0,shake:0,sway:{x:0,y:0},regenT:0,held:null},
  vol:{x:0,y:0,z:0,yaw:0,state:'patrol',active:false,target:null,lastSeen:null,lastDir:null,probe:null,wait:0,
       scareT:12,scareKind:null,scareLife:0,followT:0,blindT:0,vanishCd:6,stun:0,root:null,sprite:null,nearDoor:null,dashX:0,dashZ:0},
  input:{mx:0,mz:0,run:false,keys:{},stickId:null,lookId:null,burstId:null,lx:0,ly:0},
  listeners:[],timers:[],heartT:0,scaryT:8,thunderT:30,saveT:0,
  chaseSrc:null,ambSrc:null,noiseSrc:null,loseSrc:null,loadSrc:null,amb:{src:null,idx:-1,nextIn:4,dur:0},
  windRecs:[],spatial:[],halluc:[],
  deathSeq:null,deathCause:'',resultsShown:false,
  shadow:null,flashLight:null,handLight:null,flashCone:null,flashParent:null,flashMesh:null,moon:null,hemi:null,white:null,
  convSmall:null,convLarge:null,echoSend:null,echoSmallG:null,echoLargeG:null,
  tex:{},mat:{},ui:{},db:null,manifest:null,loadedBytes:0,totalBytes:0,sndDone:0,texDone:0,
  meta:{coins:0,drawings:0}
};

/* ================= АУДИО ================= */
const eng=()=>window.SoundsEngine||null;
function snd(id,o){const e=eng();if(!e)return null;o=o||{};try{return e.play(id,Object.assign({type:'effects',volume:1},o));}catch(x){return null;}}
function music(id,o){const e=eng();if(!e)return null;o=o||{};try{return e.play(id,Object.assign({type:'music',volume:.8,loop:true},o));}catch(x){return null;}}
function stopSrc(s){try{const e=eng();if(s&&e)e.stop(s);}catch(x){}}
function stopAllGameAudio(){
  stopSrc(G.chaseSrc);G.chaseSrc=null;stopSrc(G.ambSrc);G.ambSrc=null;stopSrc(G.noiseSrc);G.noiseSrc=null;
  stopSrc(G.loseSrc);G.loseSrc=null;stopSrc(G.loadSrc);G.loadSrc=null;stopSrc(G.amb.src);G.amb.src=null;
  for(const s of G.spatial){try{s.src.stop();}catch(x){}}
  G.spatial.length=0;G.windRecs.length=0;
  const e=eng();if(e&&e.activeSounds){for(const s of [...e.activeSounds]){try{e.stop(s);}catch(x){}}}
}
function stopMenuMusicHard(){const e=eng();if(!e)return;try{if(e.activeSounds)for(const s of [...e.activeSounds]){const r=e._chains&&e._chains.get?e._chains.get(s):null;if(r&&r.type==='music'){try{e.stop(s);}catch(x){}}}e.currentMusicTrack=null;}catch(x){}}
function applyVolumes(mult){
  const e=eng();if(!e||!e.setMasterVolume)return;
  const S=(window.Settings&&window.Settings.current)||{};
  const lin=p=>{p=clamp(Number(p)||0,0,150);return p<=100?p/100:Math.pow(10,.12*(p-100)/20);};
  const mb=(window.Settings&&window.Settings.bases)||{};
  try{
    e.setMasterVolume('music',(mb.music!=null?mb.music:.85)*lin(S.masterVolume!=null?S.masterVolume:100)*mult);
    e.setMasterVolume('effects',(mb.effects!=null?mb.effects:1.25)*lin(S.effectsVolume!=null?S.effectsVolume:115)*mult);
  }catch(x){}
}
function makeEcho(){
  const e=eng();if(!e||!e.ctx)return;
  try{
    const ctx=e.ctx;
    const mk=(sec,dec)=>{const len=Math.floor(ctx.sampleRate*sec);const b=ctx.createBuffer(2,len,ctx.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<len;i++){const t=i/len;d[i]=(Math.random()*2-1)*Math.pow(1-t,dec)*(i<ctx.sampleRate*.05?(Math.random()<.08?1.5:.3):1);}}return b;};
    G.convSmall=ctx.createConvolver();G.convSmall.buffer=mk(.75,3.2);
    G.convLarge=ctx.createConvolver();G.convLarge.buffer=mk(2.4,2.1);
    G.echoSend=ctx.createGain();G.echoSend.gain.value=.25;
    G.echoSmallG=ctx.createGain();G.echoSmallG.gain.value=.55;
    G.echoLargeG=ctx.createGain();G.echoLargeG.gain.value=.85;
    G.echoSend.connect(G.echoSmallG);G.echoSend.connect(G.echoLargeG);
    G.echoSmallG.connect(G.convSmall);G.echoLargeG.connect(G.convLarge);
    G.convSmall.connect(e.masterOut||ctx.destination);G.convLarge.connect(e.masterOut||ctx.destination);
  }catch(x){}
}
function echoForArea(name){
  if(!G.echoSmallG||!G.echoLargeG)return;
  const big=(name==='Ресторан'||name==='Холл'||name==='Улица'||name==='Балкон'||name==='corridor');
  try{G.echoSmallG.gain.value=big?.28:.8;G.echoLargeG.gain.value=big?.9:.14;}catch(x){}
}
function snd3d(id,pos,o){
  const e=eng();if(!e||!e.ctx||!e.loadedBuffers||!e.loadedBuffers[id])return snd(id,o);
  o=o||{};
  try{
    const ctx=e.ctx;const src=ctx.createBufferSource();src.buffer=e.loadedBuffers[id];src.loop=!!o.loop;
    const p=ctx.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=o.ref||4;p.maxDistance=o.max||60;p.rolloffFactor=1.3;
    if(p.positionX){p.positionX.value=pos.x;p.positionY.value=pos.y!=null?pos.y:1;p.positionZ.value=pos.z;}else p.setPosition(pos.x,pos.y!=null?pos.y:1,pos.z);
    const g=ctx.createGain();g.gain.value=o.volume!=null?o.volume:1;
    src.connect(p);p.connect(g);g.connect(e.masterEffects||e.masterOut||ctx.destination);
    if(G.echoSend){const s2=ctx.createGain();s2.gain.value=o.echo!=null?o.echo:.35;p.connect(s2);s2.connect(G.echoSend);}
    src.start();return{stop:()=>{try{src.stop();}catch(x){}}};
  }catch(x){return snd(id,o);}
}
function spatialStart(id,x,y,z,vol,ref,max){
  const e=eng();if(!e||!e.ctx||!e.loadedBuffers||!e.loadedBuffers[id])return null;
  try{
    const ctx=e.ctx;const src=ctx.createBufferSource();src.buffer=e.loadedBuffers[id];src.loop=true;
    const p=ctx.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=ref||5;p.maxDistance=max||50;p.rolloffFactor=1.5;
    if(p.positionX){p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z;}else p.setPosition(x,y,z);
    const g=ctx.createGain();g.gain.value=0;g.gain.linearRampToValueAtTime(vol||.5,ctx.currentTime+1.2);
    src.connect(p);p.connect(g);g.connect(e.masterEffects||e.masterOut||ctx.destination);
    src.start();const rec={src,p,g,base:vol||.5,x,y,z};G.spatial.push(rec);return rec;
  }catch(x){return null;}
}
function spatialListener(){
  const e=eng();if(!e||!e.ctx||!G.cam)return;
  const l=e.ctx.listener,p=G.cam.position,f=G.cam.getForwardRay(1).direction;
  try{if(l.positionX){l.positionX.value=p.x;l.positionY.value=p.y;l.positionZ.value=p.z;l.forwardX.value=f.x;l.forwardY.value=f.y;l.forwardZ.value=f.z;l.upX.value=0;l.upY.value=1;l.upZ.value=0;}else{l.setPosition(p.x,p.y,p.z);l.setOrientation(f.x,f.y,f.z,0,1,0);}}catch(x){}
}
function startWind(){
  for(const w of G.windSrc){
    const i=rndI(1,4);
    const id=w.kind==='wind_hall'?('wind_hall_'+i):('wind_'+i);
    const rec=spatialStart(id,w.x,w.y,w.z,w.kind==='wind_hall'?.34:.22,6,45);
    if(rec)G.windRecs.push(rec);
  }
}
function updateWind(){
  const p=G.pl;const e=eng();if(!e||!e.ctx)return;
  for(const r of G.windRecs){
    const d=Math.hypot(r.x-p.x,r.z-p.z);
    const k=d>34?0:(1-d/34);
    try{r.g.gain.setTargetAtTime(r.base*k*k,e.ctx.currentTime,.3);}catch(x){}
  }
}
function ambTick(dt){
  const a=G.amb;
  if(G.vol.state==='chase'||G.paused||G.state!=='play'){if(a.src){stopSrc(a.src);a.src=null;}return;}
  if(a.src)return;
  a.nextIn-=dt;
  if(a.nextIn<=0){
    let i=rndI(1,4);if(i===a.idx)i=i%4+1;
    a.idx=i;
    const e=eng();const buf=e&&e.loadedBuffers&&e.loadedBuffers['amb_music_'+i];
    a.src=music('amb_music_'+i,{volume:.5,loop:false});
    a.dur=buf?buf.duration:90;
    const t=setTimeout(()=>{stopSrc(a.src);a.src=null;a.nextIn=rnd(60,120);},(a.dur+.5)*1000);
    G.timers.push(t);
  }
}

/* ================= IndexedDB / манифест ================= */
function openDB(){return new Promise(res=>{if(G.db)return res(G.db);try{const rq=indexedDB.open(DB_NAME,DB_VER);rq.onupgradeneeded=e=>{const d=e.target.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'id'});};rq.onsuccess=()=>{G.db=rq.result;res(G.db);};rq.onerror=()=>res(null);rq.onblocked=()=>res(null);}catch(x){res(null);}});}
function dbGet(id){return new Promise(res=>{if(!G.db)return res(null);try{const q=G.db.transaction(STORE,'readonly').objectStore(STORE).get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null);}catch(x){res(null);}});}
function dbPut(r){return new Promise(res=>{if(!G.db)return res(false);try{const tx=G.db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(r);tx.oncomplete=()=>res(true);tx.onerror=()=>res(false);}catch(x){res(false);}});}
async function fetchManifest(){if(G.manifest)return G.manifest;try{const r=await fetch('./load.json?t='+Date.now(),{cache:'no-store'});if(r.ok){G.manifest=await r.json();return G.manifest;}}catch(x){}G.manifest={sounds:{},textures:{}};return G.manifest;}
function urlOf(id){const m=G.manifest;const s=m.sounds[id]||m.textures[id];return s?s.url:null;}
function sizeOf(id){const m=G.manifest;const s=m.sounds[id]||m.textures[id];return s?(s.size||0):0;}
async function ensureBuffer(id){const e=eng();if(!e||!e.ctx)return null;if(e.loadedBuffers&&e.loadedBuffers[id])return e.loadedBuffers[id];const r=await dbGet(id);if(!r||!r.blob)return null;try{const b=await e.ctx.decodeAudioData(await r.blob.arrayBuffer());e.loadedBuffers=e.loadedBuffers||{};e.loadedBuffers[id]=b;return b;}catch(x){return null;}}
function assetURL(id,fb){return(window.GameAssets&&window.GameAssets[id])||fb;}

/* ================= CHALK ================= */
const CHALK={ready:false,img:null,map:new Map(),cache:new Map(),medH:40,brightBg:false,
 ROWS:['АБВГДЕЁЖЗИЙК','ЛМНОПРСТУФХЦ','ЧШЩЪЫЬЭЮЯ','0123456789','.!?:;-_()"\u2019/+=*%№'],
 norm(s){return String(s).toUpperCase().replace(/,/g,'.').replace(/[–—]/g,'-').replace(/[«»]/g,'"');},
 async init(){
  if(this.ready)return true;
  const img=new Image();
  try{await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=assetURL('menu_font','./Текстуры/Меню/Шрифт.jpg');});}catch(x){return false;}
  const w=img.naturalWidth,h=img.naturalHeight;
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;
  const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(img,0,0);
  const d=cx.getImageData(0,0,w,h).data;
  const lum=(x,y)=>{const i=(y*w+x)*4;return(d[i]+d[i+1]+d[i+2])/3;};
  this.brightBg=(lum(2,2)+lum(w-3,2)+lum(2,h-3)+lum(w-3,h-3))/4>128;
  const ink=(x,y)=>{const l=lum(x,y);return this.brightBg?l<150:l>110;};
  const rowInk=new Array(h).fill(0);
  for(let y=0;y<h;y++){let c=0;for(let x=0;x<w;x+=2)if(ink(x,y))c++;rowInk[y]=c;}
  const bands=[];let s=-1;
  for(let y=0;y<h;y++){const on=rowInk[y]>Math.max(2,w*.004);if(on&&s<0)s=y;if(!on&&s>=0){bands.push([s,y]);s=-1;}}
  if(s>=0)bands.push([s,h]);
  const mg=[];
  for(const b of bands){if(mg.length&&b[0]-mg[mg.length-1][1]<10)mg[mg.length-1][1]=b[1];else mg.push(b.slice());}
  while(mg.length>5){let gi=1,gd=1e9;for(let i=1;i<mg.length;i++){const g=mg[i][0]-mg[i-1][1];if(g<gd){gd=g;gi=i;}}mg[gi-1][1]=mg[gi][1];mg.splice(gi,1);}
  const gap=Math.max(6,Math.round(w*.012));
  mg.forEach((band,ri)=>{
    const chars=this.ROWS[ri]||'';
    const col=new Array(w).fill(0);
    for(let x=0;x<w;x++){let c=0;for(let y=band[0];y<band[1];y+=2)if(ink(x,y))c++;col[x]=c;}
    let bx=[];let bs=-1;
    for(let x=0;x<w;x++){const on=col[x]>0;if(on&&bs<0)bs=x;if(!on&&bs>=0){bx.push([bs,x]);bs=-1;}}
    if(bs>=0)bx.push([bs,w]);
    bx=bx.filter(b=>b[1]-b[0]>3);
    const m2=[];
    for(const b of bx){if(m2.length&&b[0]-m2[m2.length-1][1]<gap)m2[m2.length-1][1]=b[1];else m2.push(b.slice());}
    while(m2.length>chars.length){let gi=1,gd=1e9;for(let i=1;i<m2.length;i++){const g=m2[i][0]-m2[i-1][1];if(g<gd){gd=g;gi=i;}}m2[gi-1][1]=m2[gi][1];m2.splice(gi,1);}
    for(let i=0;i<Math.min(m2.length,chars.length);i++)this.map.set(chars[i],{x:m2[i][0],y:band[0],w:m2[i][1]-m2[i][0],h:band[1]-band[0]});
  });
  const A=this.map.get('А');this.medH=A?A.h:40;
  this.img=img;this.ready=this.map.size>10;return this.ready;
 },
 charC(ch,color){const k=ch+'|'+color;if(this.cache.has(k))return this.cache.get(k);const r=this.map.get(ch);if(!r)return null;const c=document.createElement('canvas');c.width=r.w;c.height=r.h;const cx=c.getContext('2d');cx.drawImage(this.img,r.x,r.y,r.w,r.h,0,0,r.w,r.h);const id=cx.getImageData(0,0,r.w,r.h);const p=id.data;for(let i=0;i<p.length;i+=4){const l=(p[i]+p[i+1]+p[i+2])/3;const a=this.brightBg?255-l:l;p[i]=p[i+1]=p[i+2]=255;p[i+3]=clamp(a*1.7,0,255);}cx.putImageData(id,0,0);cx.globalCompositeOperation='source-in';cx.fillStyle=color;cx.fillRect(0,0,r.w,r.h);this.cache.set(k,c);return c;},
 canvas(str,size,color){
  if(!this.ready)return null;
  str=this.norm(str);
  const scale=size/this.medH,sp=size*.12;
  const chars=[...str];
  const widths=chars.map(ch=>ch===' '?size*.5:(this.map.get(ch)?this.map.get(ch).w*scale:0));
  const total=widths.reduce((a,b)=>a+b,0)+sp*Math.max(0,chars.length-1);
  const cv=document.createElement('canvas');cv.width=Math.ceil(total+2);cv.height=Math.ceil(size*1.45);
  const cx=cv.getContext('2d');let x=1;
  for(let i=0;i<chars.length;i++){const ch=chars[i];if(ch===' '){x+=widths[i]+sp;continue;}const cc=this.charC(ch,color);if(!cc){x+=widths[i]+sp;continue;}const ww=cc.width*scale,hh=cc.height*scale;cx.drawImage(cc,x,(cv.height-hh)/2,ww,hh);x+=ww+sp;}
  cv.style.height=size+'px';cv.style.width='auto';cv.style.display='block';return cv;
 }};
function chalkLine(el,str,size,color){el.textContent='';const cv=CHALK.canvas(str,size,color);if(cv)el.appendChild(cv);else{el.textContent=str;el.style.color=color;el.style.fontSize=size+'px';el.style.fontFamily="system-ui,sans-serif";}}

/* ================= ЗАГРУЗЧИК (1:1 index) ================= */
const PENT={angle:0,v:0,target:95,raf:0,last:0,mode:'idle'};
function pentLoop(now){const el=G.root&&G.root.querySelector('#gl-pent-svg');if(!el){PENT.raf=0;return;}const dt=Math.min(.05,(now-PENT.last)/1000||0);PENT.last=now;if(PENT.mode==='spin')PENT.v+=(PENT.target-PENT.v)*Math.min(1,dt*2.5);else{PENT.v*=Math.exp(-dt*2.6);if(PENT.v<1.5)PENT.v=0;}PENT.angle=(PENT.angle+PENT.v*dt)%360;el.style.transform='rotate('+PENT.angle.toFixed(2)+'deg)';if(PENT.mode==='spin'||PENT.v>0)PENT.raf=requestAnimationFrame(pentLoop);else PENT.raf=0;}
function pentStart(){PENT.mode='spin';PENT.last=performance.now();if(!PENT.raf)PENT.raf=requestAnimationFrame(pentLoop);}
function pentStop(){PENT.mode='stop';PENT.last=performance.now();if(!PENT.raf)PENT.raf=requestAnimationFrame(pentLoop);}
function buildLoader(){
  const d=document.createElement('div');d.id='gl-load';
  d.innerHTML='<div id="gl-veil"></div><div id="gl-panel"><div id="gl-pent"><svg id="gl-pent-svg" viewBox="0 0 100 100"><defs><filter id="glcr" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter></defs><g filter="url(#glcr)" fill="none" stroke="#a40000" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="4.4" d="M50 9 C71 6,92 25,91 48 C90 72,73 92,49 91 C26 90,8 73,9 49 C10 26,29 12,50 9 Z"/><path stroke-width="2.2" opacity=".55" d="M52 11 C70 9,90 27,89 49 C88 71,71 90,50 89 C28 88,10 71,11 50 C12 28,31 13,52 11 Z"/><g stroke-width="4.2"><path d="M51 3 Q58 44 78 89"/><path d="M78 89 Q42 63 5 38"/><path d="M5 38 Q50 40 95 36"/><path d="M95 36 Q60 62 23 90"/><path d="M23 90 Q37 46 51 3"/></g><g stroke-width="2" opacity=".5"><path d="M52 5 Q59 45 77 87"/><path d="M77 87 Q43 64 7 39"/><path d="M7 37 Q50 41 93 37"/><path d="M93 37 Q61 61 25 88"/><path d="M25 88 Q38 47 52 5"/></g></g></svg></div><span id="gl-l1"></span><span id="gl-l2"></span><span id="gl-l3"></span></div>';
  G.root.appendChild(d);
  G.ui.load=d;G.ui.l1=d.querySelector('#gl-l1');G.ui.l2=d.querySelector('#gl-l2');G.ui.l3=d.querySelector('#gl-l3');
  chalkLine(G.ui.l1,'Проверка...',14,'#ffffff');
}
function loadStatus(t){if(G.ui.l1)chalkLine(G.ui.l1,t,14,'#ffffff');}
function loadCounts(){if(G.ui.l2)chalkLine(G.ui.l2,'Звуки '+G.sndDone+'/'+NEED_SOUNDS.length+' · Текстуры '+G.texDone+'/'+NEED_TEX.length,11,'#cbb6dd');}
function loadMB(c,t){const e=G.ui.l3;if(!e)return;if(t<=0){e.style.display='none';return;}e.style.display='flex';chalkLine(e,'Скачано '+fmtMB(c)+' МБ / '+fmtMB(t)+' МБ',11,'#88ccff');}
async function runLoad(){
  buildLoader();pentStart();loadCounts();
  G.loadSrc=music('load_theme',{volume:.7});
  await openDB();await fetchManifest();
  loadStatus('Проверка кэша...');
  const need=[];
  for(const id of NEED_SOUNDS){const r=await dbGet(id);if(r&&r.blob)G.sndDone++;else need.push({id,kind:'audio'});}
  for(const id of NEED_TEX){const r=await dbGet(id);if(r&&r.blob)G.texDone++;else need.push({id,kind:'image'});}
  loadCounts();
  if(need.length){
    loadStatus('Скачивание...');
    G.totalBytes=need.reduce((s,n)=>s+sizeOf(n.id),0);G.loadedBytes=0;
    for(let i=0;i<need.length;i++){
      const n=need[i];const u=urlOf(n.id);if(!u)continue;
      loadStatus('Скачивание ['+(i+1)+'/'+need.length+'] '+(n.kind==='audio'?'Звуки':'Текстуры'));
      try{
        const r=await fetch(u,{cache:'no-store'});if(!r.ok)continue;
        let blob;
        if(r.body){const rd=r.body.getReader();const ch=[];for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);G.loadedBytes+=value.length;loadMB(G.loadedBytes,G.totalBytes);}blob=new Blob(ch);}
        else{blob=await r.blob();G.loadedBytes+=blob.size;loadMB(G.loadedBytes,G.totalBytes);}
        await dbPut({id:n.id,url:u,kind:n.kind,srcSize:blob.size,blob,t:Date.now()});
        if(n.kind==='audio')G.sndDone++;else G.texDone++;
        loadCounts();
      }catch(x){}
    }
    loadMB(0,0);
  }
  loadStatus('Декодирование звука...');
  for(const id of NEED_SOUNDS){await ensureBuffer(id);await sleep(0);}
  for(const id of NEED_TEX){if(window.GameAssets&&window.GameAssets[id])continue;const r=await dbGet(id);if(r&&r.blob){window.GameAssets=window.GameAssets||{};window.GameAssets[id]=URL.createObjectURL(r.blob);}}
  await CHALK.init();
  loadStatus('Материалы и текстуры...');await sleep(30);buildTextures();buildMaterials();
  loadStatus('Генерация особняка...');await sleep(30);buildMansion();
  loadStatus('Свет и туман...');await sleep(30);buildLights();applyQuality();
  loadStatus('Воланд и фонарь...');await sleep(30);buildVoland();buildFlashlight();
  loadStatus('Интерфейс...');await sleep(30);buildHUD();
  loadStatus('Финальная проверка...');await sleep(60);
  const ok=G.scene&&G.cam&&G.scene.meshes.length>40;
  if(!ok){loadStatus('Ошибка сцены');return false;}
  loadStatus('Готово!');await sleep(300);
  stopSrc(G.loadSrc);G.loadSrc=null;
  pentStop();await sleep(700);
  const v=G.ui.load.querySelector('#gl-veil');v.style.opacity='1';await sleep(700);
  G.ui.load.remove();
  return true;
}

/* ================= BABYLON ================= */
function loadBabylon(){if(window.BABYLON&&window.BABYLON.Engine){B=window.BABYLON;return Promise.resolve(B);}return new Promise((res,rej)=>{let i=0;const next=()=>{if(i>=CDN.length)return rej(new Error('BABYLON'));const s=document.createElement('script');s.src=CDN[i++];s.onload=()=>{if(window.BABYLON&&window.BABYLON.Engine){B=window.BABYLON;res(B);}else next();};s.onerror=next;document.head.appendChild(s);};next();});}
function readSettings(){const S=(window.Settings&&window.Settings.current)||{};G.hz=clamp(Number(S.refreshRate)||60,24,144);const sh={off:0,simple:256,low:512,medium:1024,high:1536,ultra:2048};G.shadowSize=sh[S.shadows]!=null?sh[S.shadows]:1024;const dz={close:70,near:110,far:160,no_simplification:240};G.maxZ=dz[S.drawDistance]||160;G.renderH=clamp(Number(S.renderHeight)||720,240,2160);G.isMobile=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||(navigator.maxTouchPoints||0)>1;}
function buildEngine(){
  G.eng=new B.Engine(G.canvas,true,{stencil:true,antialias:true,powerPreference:'high-performance'},false);
  const sc=G.scene=new B.Scene(G.eng);
  sc.clearColor=new B.Color4(.004,.004,.007,1);
  sc.ambientColor=new B.Color3(.03,.03,.04);
  sc.fogMode=B.Scene.FOGMODE_EXP2;sc.fogColor=new B.Color3(.006,.006,.01);sc.fogDensity=.02;
  sc.blockMaterialDirtyMechanism=true;
  const cam=G.cam=new B.UniversalCamera('cam',new B.Vector3(G.pl.x,1.7,G.pl.z),sc);
  cam.minZ=.05;cam.maxZ=G.maxZ;cam.fov=.95;cam.inputs.clear();sc.activeCamera=cam;
  try{
    const p=G.pipe=new B.DefaultRenderingPipeline('pipe',true,sc,[cam]);
    p.samples=G.isMobile?1:2;p.fxaaEnabled=true;
    p.bloomEnabled=true;p.bloomThreshold=.7;p.bloomWeight=.28;p.bloomKernel=48;
    p.grainEnabled=true;if(p.grain){p.grain.intensity=6;p.grain.animated=true;}
    p.chromaticAberrationEnabled=!G.isMobile;if(p.chromaticAberration)p.chromaticAberration.aberrationAmount=4;
    const ip=p.imageProcessing;ip.toneMappingEnabled=true;ip.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;ip.exposure=1.1;ip.contrast=1.3;ip.vignetteEnabled=true;ip.vignetteWeight=3.2;ip.vignetteColor=new B.Color4(0,0,0,0);
  }catch(x){G.pipe=null;}
  try{G.glow=new B.GlowLayer('glow',sc,{blurKernelSize:32});G.glow.intensity=.5;}catch(x){}
}
function applyQuality(){
  if(!G.eng)return;
  const dpr=window.devicePixelRatio||1;
  const cssH=Math.max(1,G.canvas.clientHeight||innerHeight);
  G.eng.setHardwareScalingLevel(clamp((cssH*dpr)/G.renderH,.5,4));
  if(G.cam)G.cam.maxZ=G.maxZ;
  if(G.scene)G.scene.fogDensity=.02*(160/G.maxZ);
  if(G.shadow){G.shadow.dispose();G.shadow=null;}
  if(G.shadowSize>0&&G.flashLight){G.shadow=new B.ShadowGenerator(G.shadowSize,G.flashLight);G.shadow.useBlurExponentialShadowMap=true;G.shadow.blurKernel=24;G.shadow.darkness=.35;for(const m of G.shadowCasters){try{G.shadow.addShadowCaster(m);}catch(x){}}}
}

/* ================= ТЕКСТУРЫ / МАТЕРИАЛЫ ================= */
function dynTex(name,size,draw){const t=new B.DynamicTexture(name,{width:size,height:size},G.scene,true);const cx=t.getContext();draw(cx,size);t.update(false);t.wrapU=t.wrapV=B.Texture.WRAP_ADDRESSMODE;return t;}
function normalFromHeight(hc,strength){const s=hc.width;const src=hc.getContext('2d').getImageData(0,0,s,s).data;const t=new B.DynamicTexture('n',{width:s,height:s},G.scene,true);const cx=t.getContext();const out=cx.createImageData(s,s);const o=out.data;const h=(x,y)=>src[((y+s)%s*s+(x+s)%s)*4]/255;for(let y=0;y<s;y++)for(let x=0;x<s;x++){const dx=(h(x-1,y)-h(x+1,y))*strength,dy=(h(x,y-1)-h(x,y+1))*strength;const i=(y*s+x)*4;o[i]=(dx*.5+.5)*255;o[i+1]=(dy*.5+.5)*255;o[i+2]=255;o[i+3]=255;}cx.putImageData(out,0,0);t.update(false);t.wrapU=t.wrapV=B.Texture.WRAP_ADDRESSMODE;return t;}
function noise(cx,s,n,a){for(let i=0;i<n;i++){cx.fillStyle='rgba('+(Math.random()<.5?'0,0,0':'255,255,255')+','+(Math.random()*a)+')';cx.fillRect(Math.random()*s,Math.random()*s,1+Math.random()*2,1+Math.random()*2);}}
function buildTextures(){
  const hc=document.createElement('canvas');hc.width=hc.height=256;const hx=hc.getContext('2d');
  G.tex.brick=dynTex('brick',512,(x,s)=>{x.fillStyle='#3a2f28';x.fillRect(0,0,s,s);const bh=32,bw=64;for(let r=0;r<s/bh;r++)for(let c=-1;c<s/bw+1;c++){const off=(r%2)*bw/2,px=c*bw+off,py=r*bh,v=40+Math.random()*30;x.fillStyle='rgb('+(v+22)+','+v+','+(v-8)+')';x.fillRect(px+2,py+2,bw-4,bh-4);x.fillStyle='rgba(0,0,0,'+rnd(.05,.25)+')';x.fillRect(px+2,py+2,bw-4,bh-4);}noise(x,s,5000,.15);});
  hx.fillStyle='#808080';hx.fillRect(0,0,256,256);for(let r=0;r<8;r++)for(let c=-1;c<5;c++){hx.fillStyle='#c0c0c0';hx.fillRect(c*32+(r%2)*16+1,r*32+1,30,30);}G.tex.brickN=normalFromHeight(hc,2.2);
  G.tex.plaster=dynTex('plaster',512,(x,s)=>{x.fillStyle='#6b6257';x.fillRect(0,0,s,s);for(let i=0;i<40;i++){const g=x.createRadialGradient(Math.random()*s,Math.random()*s,0,Math.random()*s,Math.random()*s,40+Math.random()*90);g.addColorStop(0,'rgba(30,25,20,'+rnd(.05,.2)+')');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,s,s);}x.strokeStyle='rgba(20,16,12,.5)';for(let i=0;i<14;i++){x.beginPath();let px=Math.random()*s,py=Math.random()*s;x.moveTo(px,py);for(let k=0;k<6;k++){px+=rnd(-30,30);py+=rnd(10,40);x.lineTo(px,py);}x.stroke();}noise(x,s,4000,.12);});
  hx.fillStyle='#808080';hx.fillRect(0,0,256,256);noise(hx,256,3000,.3);G.tex.plasterN=normalFromHeight(hc,1.2);
  G.tex.wallpaper=dynTex('wallpaper',512,(x,s)=>{x.fillStyle='#4a3a34';x.fillRect(0,0,s,s);x.strokeStyle='rgba(120,90,60,.25)';x.lineWidth=2;for(let i=0;i<s;i+=32){x.beginPath();x.moveTo(i,0);x.lineTo(i,s);x.stroke();}for(let r=0;r<6;r++)for(let c=0;c<6;c++){x.fillStyle='rgba(150,110,70,.15)';x.beginPath();x.arc(c*85+42,r*85+42,12,0,TAU);x.fill();}noise(x,s,3000,.12);});
  G.tex.wallpaperN=G.tex.plasterN;
  G.tex.wood=dynTex('wood',512,(x,s)=>{x.fillStyle='#4a3524';x.fillRect(0,0,s,s);const pw=64;for(let p=0;p<s/pw;p++){const v=50+Math.random()*25;x.fillStyle='rgb('+(v+20)+','+(v-5)+','+(v-25)+')';x.fillRect(p*pw,0,pw-3,s);x.strokeStyle='rgba(20,12,6,.5)';for(let i=0;i<10;i++){x.beginPath();const gx=p*pw+rnd(4,pw-6);x.moveTo(gx,0);for(let y=0;y<s;y+=32)x.lineTo(gx+rnd(-4,4),y);x.stroke();}}noise(x,s,3500,.12);});
  hx.fillStyle='#808080';hx.fillRect(0,0,256,256);for(let p=0;p<8;p++){hx.fillStyle='#a0a0a0';hx.fillRect(p*32,0,30,256);}G.tex.woodN=normalFromHeight(hc,1.6);
  G.tex.parquet=dynTex('parquet',512,(x,s)=>{x.fillStyle='#3d2c1c';x.fillRect(0,0,s,s);const pw=128,ph=32;for(let r=0;r<s/ph;r++)for(let c=-1;c<s/pw+1;c++){const off=(r%2)*pw/2,v=45+Math.random()*25;x.fillStyle='rgb('+(v+18)+','+(v-4)+','+(v-22)+')';x.fillRect(c*pw+off+1,r*ph+1,pw-2,ph-2);}noise(x,s,3000,.12);});
  G.tex.parquetN=G.tex.woodN;
  G.tex.carpet=dynTex('carpet',256,(x,s)=>{x.fillStyle='#3a1414';x.fillRect(0,0,s,s);for(let i=0;i<4000;i++){x.fillStyle='rgba('+(60+Math.random()*40)+',20,20,'+rnd(.1,.4)+')';x.fillRect(Math.random()*s,Math.random()*s,2,2);}x.strokeStyle='rgba(120,90,40,.4)';x.lineWidth=4;x.strokeRect(10,10,s-20,s-20);});
  G.tex.ground=dynTex('ground',512,(x,s)=>{x.fillStyle='#2c2a22';x.fillRect(0,0,s,s);for(let i=0;i<2600;i++){const v=30+Math.random()*40;x.fillStyle='rgba('+v+','+(v+6)+','+(v-8)+','+rnd(.2,.6)+')';x.fillRect(Math.random()*s,Math.random()*s,2+Math.random()*4,2+Math.random()*4);}noise(x,s,3000,.1);});
  hx.fillStyle='#808080';hx.fillRect(0,0,256,256);noise(hx,256,4000,.4);G.tex.groundN=normalFromHeight(hc,1.4);
  G.tex.metal=dynTex('metal',256,(x,s)=>{x.fillStyle='#3d4045';x.fillRect(0,0,s,s);for(let i=0;i<200;i++){x.strokeStyle='rgba(255,255,255,'+rnd(.02,.08)+')';x.beginPath();const y=Math.random()*s;x.moveTo(0,y);x.lineTo(s,y+rnd(-2,2));x.stroke();}noise(x,s,1500,.12);});
  G.tex.crate=dynTex('crate',256,(x,s)=>{x.fillStyle='#5a4326';x.fillRect(0,0,s,s);x.strokeStyle='rgba(25,15,5,.7)';x.lineWidth=6;x.strokeRect(4,4,s-8,s-8);x.beginPath();x.moveTo(0,0);x.lineTo(s,s);x.moveTo(s,0);x.lineTo(0,s);x.stroke();noise(x,s,1200,.12);});
  G.tex.beam=dynTex('beam',256,(x,s)=>{const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'rgba(255,244,214,1)');g.addColorStop(.3,'rgba(255,236,190,.9)');g.addColorStop(.65,'rgba(210,190,150,.35)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,s,s);noise(x,s,700,.08);});
  G.tex.ceiling=dynTex('ceiling',256,(x,s)=>{x.fillStyle='#565049';x.fillRect(0,0,s,s);for(let i=0;i<25;i++){const g=x.createRadialGradient(Math.random()*s,Math.random()*s,0,Math.random()*s,Math.random()*s,30+Math.random()*60);g.addColorStop(0,'rgba(20,16,12,'+rnd(.1,.3)+')');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,s,s);}noise(x,s,2000,.1);});
}
function pbr(name,albedo,normal,rough,metal,u,v){const m=new B.PBRMaterial(name,G.scene);m.albedoTexture=albedo;albedo.uScale=u||1;albedo.vScale=v||1;if(normal){m.bumpTexture=normal;normal.uScale=u||1;normal.vScale=v||1;}m.roughness=rough;m.metallic=metal;m.environmentIntensity=.25;m.freeze();G.mat[name]=m;return m;}
function buildMaterials(){
  pbr('brick',G.tex.brick,G.tex.brickN,.9,0,2,1);
  pbr('plaster',G.tex.plaster,G.tex.plasterN,.85,0,2,2);
  pbr('wallpaper',G.tex.wallpaper,G.tex.wallpaperN,.8,0,2,2);
  pbr('wood',G.tex.wood,G.tex.woodN,.7,0,1,1);
  pbr('parquet',G.tex.parquet,G.tex.parquetN,.6,0,4,4);
  pbr('carpet',G.tex.carpet,null,.95,0,3,3);
  pbr('ground',G.tex.ground,G.tex.groundN,.95,0,24,24);
  pbr('metal',G.tex.metal,null,.4,.8,1,1);
  pbr('crate',G.tex.crate,null,.8,0,1,1);
  pbr('ceiling',G.tex.ceiling,G.tex.plasterN,.9,0,3,3);
}
function emissiveMat(name,col){const m=new B.StandardMaterial(name,G.scene);m.emissiveColor=col;m.diffuseColor=col.scale(.6);return m;}

/* ================= ГЕОМЕТРИЯ ================= */
function addWall(x,z,hx,hz,y0,y1){const w={x,z,hx,hz,y0,y1,on:true};G.walls.push(w);return w;}
function box(x,y,z,w,h,d,mat,cast){const m=B.MeshBuilder.CreateBox('b',{width:w,height:h,depth:d},G.scene);m.position.set(x,y,z);m.material=mat;m.freezeWorldMatrix();m.receiveShadows=true;if(cast)G.shadowCasters.push(m);return m;}
function plane(w,h,mat,x,y,z,rx,ry){const m=B.MeshBuilder.CreatePlane('p',{width:w,height:h},G.scene);m.material=mat;m.position.set(x,y,z);if(rx)m.rotation.x=rx;if(ry)m.rotation.y=ry;return m;}
function addSurface(s){G.surfaces.push(s);return s;}
function groundAt(x,z){let h=0;for(const s of G.surfaces){if(Math.abs(x-s.x)>s.hx||Math.abs(z-s.z)>s.hz)continue;let t=s.top;if(s.type==='ramp'){const k=clamp(((s.axis==='x'?(x-s.x):(z-s.z))/(s.axis==='x'?s.hx:s.hz)+1)/2,0,1);t=lerp(s.from,s.to,k);}if(t>h)h=t;}return h;}
function collide(px,pz,r,py){for(let it=0;it<2;it++)for(const w of G.walls){if(!w.on)continue;if(py+1.6<w.y0||py>w.y1)continue;const dx=px-w.x,dz=pz-w.z;const ox=w.hx+r-Math.abs(dx),oz=w.hz+r-Math.abs(dz);if(ox>0&&oz>0){if(ox<oz)px=w.x+Math.sign(dx||1)*(w.hx+r);else pz=w.z+Math.sign(dz||1)*(w.hz+r);}}return[px,pz];}
function segWall(ax,az,bx,bz){for(const w of G.walls){if(!w.on||w.y1<1.2)continue;const dx=bx-ax,dz=bz-az;let t0=0,t1=1;const p=[-dx,dx,-dz,dz],q=[ax-(w.x-w.hx),(w.x+w.hx)-ax,az-(w.z-w.hz),(w.z+w.hz)-az];let ok=true;for(let i=0;i<4;i++){if(p[i]===0){if(q[i]<0){ok=false;break;}}else{const t=q[i]/p[i];if(p[i]<0){if(t>t1){ok=false;break;}if(t>t0)t0=t;}else{if(t<t0){ok=false;break;}if(t<t1)t1=t;}}}if(ok&&t0<t1)return true;}return false;}
const los=(a,b,c,d)=>!segWall(a,b,c,d);

/* ================= ОСОБНЯК ================= */
const SLOT_X=[-30,-18,-6,6,18];
const LAYOUT=[
 {f:0,north:[107,108,105,106,null],south:[101,102,103,null,104]},
 {f:1,north:[202,201,209,null,206],south:[203,204,205,207,208]},
 {f:2,north:[301,302,null,305,306],south:[303,304,null,null,null]}
];
const LUX={104:1,105:1,106:1,201:1,202:1,205:1,208:1,301:1,302:1};
function buildMansion(){
  const rng=G.rng;
  const ground=B.MeshBuilder.CreateGround('ground',{width:260,height:260,subdivisions:2},G.scene);
  ground.material=G.mat.ground;ground.receiveShadows=true;
  addSurface({type:'box',x:0,z:0,hx:130,hz:130,top:0});
  for(let i=0;i<70;i++){const a=rnd(0,TAU),r=rnd(70,120),x=Math.cos(a)*r,z=Math.sin(a)*r;const t=B.MeshBuilder.CreateCylinder('tree',{height:rnd(10,16),diameterTop:.3,diameterBottom:.9},G.scene);t.position.set(x,5,z);t.material=G.mat.wood;addWall(x,z,.5,.5,0,14);}
  for(let f=0;f<3;f++)buildFloor(f);
  for(const fl of LAYOUT){
    fl.north.forEach((id,i)=>{if(id)addRoom(fl.f,id,SLOT_X[i],-12,'s');});
    fl.south.forEach((id,i)=>{if(id)addRoom(fl.f,id,SLOT_X[i],12,'n');});
  }
  for(let f=0;f<3;f++)addCommon(f,'Туалет',40,0,8,12);
  addCommon(0,'Ресторан',0,-24,60,12);
  addCommon(0,'Улица',0,24,60,12);
  addCommon(2,'Балкон',0,-24,60,12);
  addCommon(0,'Холл',0,0,20,10);
  G.balconyDoor=makeDoor(6,-18,0,'balcony',2*FH,{balcony:true});
  G.exitDoor=makeDoor(6,30,0,'exit',0,{exitMain:true});
  G.pl.x=0;G.pl.z=6;G.pl.y=0;
  genLocksKeys(rng);
  genLootDrawingsNotes(rng);
  for(const r of G.rooms)furnishRoom(r,rng);
  for(const c of G.commons)furnishCommon(c,rng);
  furnishCorridors(rng);
  makeMirror(-24,-6,0,0);makeMirror(24,6,FH,Math.PI/2);makeMirror(-24,6,2*FH,0);
  G.cam.position.set(G.pl.x,1.7,G.pl.z);
  G.cam.rotation.set(0,G.pl.yaw,0);
}
function buildFloor(f){
  const y=f*FH;
  addSurface({type:'box',x:0,z:-18,hx:50,hz:12,top:y});
  addSurface({type:'box',x:0,z:18,hx:50,hz:12,top:y});
  addSurface({type:'box',x:5,z:0,hx:45,hz:6,top:y});
  box(0,y-.2,-18,100,.4,24,G.mat.parquet,false);
  box(0,y-.2,18,100,.4,24,G.mat.parquet,false);
  box(5,y-.2,0,90,.4,12,G.mat.parquet,false);
  box(0,y+WH+.2,0,100,.4,60,G.mat.ceiling,false);
  const W=(x,z,hx,hz)=>{box(x,y+WH/2,z,hx*2,WH,hz*2,G.mat.brick,true);addWall(x,z,hx,hz,y,y+WH);};
  W(-50,0,.4,30);W(50,0,.4,30);W(0,-30,50,.4);
  if(f===0){W(-22,30,28,.4);W(28,30,22,.4);}else W(0,30,50,.4);
  const sx=-44;
  for(let i=0;i<12;i++){const top=y+(i+1)*(FH/12);box(sx,top-(FH/24),i*.9-5,6,FH/12,.9,G.mat.wood,true);addSurface({type:'box',x:sx,z:i*.9-5,hx:3,hz:.45,top});}
  for(let i=0;i<=12;i+=3){box(sx-3.1,y+(i+1)*(FH/12)+.5,i*.9-5,.1,1,.1,G.mat.wood,false);box(sx+3.1,y+(i+1)*(FH/12)+.5,i*.9-5,.1,1,.1,G.mat.wood,false);}
  box(sx-3.1,y+FH/2+1,0,.12,.12,11,G.mat.wood,false);
  box(sx+3.1,y+FH/2+1,0,.12,.12,11,G.mat.wood,false);
  for(let x=-40;x<=40;x+=20){
    G.windSrc.push({x:x,y:y+2.6,z:-29.7,kind:'wind'});
    const win=plane(3,2.4,emissiveMat('winM'+f+'_'+x,new B.Color3(.05,.08,.14)),x,y+2.6,-29.7,0,0);
    box(x,y+3.85,-29.85,3.4,.15,.15,G.mat.wood,false);
    box(x,y+1.35,-29.85,3.4,.15,.15,G.mat.wood,false);
  }
}
function addRoom(f,id,x,z,doorSide){
  const y=f*FH,w=12,d=12;
  const room={id,f,x,z,w,d,lux:!!LUX[id],locked:false,sealed:false,open:false,door:null,containers:[]};
  G.rooms.push(room);
  const hx=w/2,hz=d/2,dw=2.2;
  const wallMat=room.lux?G.mat.wallpaper:G.mat.plaster;
  const W=(wx,wz,ax,az)=>{box(wx,y+WH/2,wz,ax*2,WH,az*2,wallMat,true);addWall(wx,wz,ax,az,y,y+WH);};
  if(doorSide==='s'){W(x-(hx+dw/2)/2-dw/4,z+hz,(hx-dw/2)/2,.3);W(x+(hx+dw/2)/2+dw/4,z+hz,(hx-dw/2)/2,.3);}else W(x,z+hz,hx,.3);
  if(doorSide==='n'){W(x-(hx+dw/2)/2-dw/4,z-hz,(hx-dw/2)/2,.3);W(x+(hx+dw/2)/2+dw/4,z-hz,(hx-dw/2)/2,.3);}else W(x,z-hz,hx,.3);
  W(x-hx,z,.3,hz);W(x+hx,z,.3,hz);
  box(x,y+.02,z,w-.6,.05,d-.6,room.lux?G.mat.carpet:G.mat.parquet,false);
  box(x,y+WH-.1,z,w-.6,.05,d-.6,G.mat.ceiling,false);
  box(x,y+.12,z-hz+.35,w-.7,.24,.06,G.mat.wood,false);
  box(x,y+.12,z+hz-.35,w-.7,.24,.06,G.mat.wood,false);
  return room;
}
function addCommon(f,name,x,z,w,d){const y=f*FH;const c={name,f,x,z,w,d,containers:[]};G.commons.push(c);box(x,y+.02,z,w-.6,.05,d-.6,name==='Улица'?G.mat.ground:G.mat.parquet,false);return c;}
function makeDoor(x,z,rot,keyId,y,opt){
  opt=opt||{};
  const pivot=new B.TransformNode('doorP',G.scene);pivot.position.set(x,y,z);pivot.rotation.y=rot;
  const w=opt.exitMain||opt.balcony?2.6:2.2,h=3.6;
  const leaf=B.MeshBuilder.CreateBox('door',{width:w,height:h,depth:.14},G.scene);
  leaf.position.set(w/2,h/2,0);leaf.parent=pivot;leaf.material=G.mat.wood;G.shadowCasters.push(leaf);
  const handle=B.MeshBuilder.CreateSphere('dh',{diameter:.14},G.scene);handle.position.set(w-.25,1.55,.13);handle.parent=pivot;handle.material=G.mat.metal;
  const wall=addWall(x,z,rot?.12:w/2,rot?w/2:.12,y,y+h);
  const d={x,z,y,rot,keyId,isExit:!!opt.exitMain,isBalcony:!!opt.balcony,pivot,leaf,wall,open:false,unlocked:false,sealed:false,angle:0,target:0,room:null,chainStage:0,chainTimer:0};
  if(opt.exitMain){plane(2.4,.7,emissiveMat('es',new B.Color3(.7,.05,.05)),x,y+4.1,z-.15,0,0);G.windSrc.push({x:x,y:1.5,z:z,kind:'wind_hall'});}
  G.doors.push(d);G.interact.push({mesh:leaf,kind:'door',ref:d});
  return d;
}
function genLocksKeys(rng){
  const rooms=G.rooms.slice();
  for(let i=rooms.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[rooms[i],rooms[j]]=[rooms[j],rooms[i]];}
  const locked=rooms.slice(0,14),rest=rooms.slice(14);
  locked.forEach(r=>{r.locked=true;r.door=makeDoor(r.x,r.z+(r.z<0?6:-6),0,r.id,r.f*FH,{});r.door.room=r;});
  rest.forEach(r=>{if(rng()<.45)r.sealed=true;else r.open=true;});
  for(const r of G.rooms){for(let i=0;i<2;i++)r.containers.push(makeContainer(r.x+rnd(-4,4),r.z+rnd(-4,4),r.f*FH,pick(['wardrobe','nightstand','vase','box']),r));}
  for(const c of G.commons){for(let i=0;i<2;i++)c.containers.push(makeContainer(c.x+rnd(-c.w/2+2,c.w/2-2),c.z+rnd(-c.d/2+2,c.d/2-2),c.f*FH,pick(['wardrobe','nightstand','vase','box']),c));}
  const reachable=[];
  for(const c of G.commons)reachable.push(...c.containers);
  for(const r of G.rooms)if(r.open)reachable.push(...r.containers);
  const order=locked.slice();
  for(let i=0;i<order.length;i++){
    const room=order[i];
    const pool=reachable.filter(ct=>ct.area!==room);
    const ct=pool.length?pool[Math.floor(rng()*pool.length)]:reachable[0];
    ct.content={type:'key',keyId:room.id};
    reachable.push(...room.containers);
  }
  const balc=G.commons.find(c=>c.name==='Балкон');
  if(balc)makeKey(balc.x,2*FH+1.2,balc.z,'exit');
}
function makeContainer(x,z,y,kind,area){
  const h=kind==='wardrobe'?2.2:kind==='vase'?.8:1;
  const m=box(x,y+h/2,z,kind==='wardrobe'?1.4:1,h,kind==='wardrobe'?.8:1,kind==='vase'?G.mat.metal:G.mat.crate,true);
  const c={x,z,y,mesh:m,kind,opened:false,content:null,area};
  G.containers.push(c);G.interact.push({mesh:m,kind:'container',ref:c});
  addWall(x,z,.6,.6,y,y+h);
  return c;
}
function genLootDrawingsNotes(rng){
  for(const c of G.containers){if(c.content)continue;const r=rng();
    if(r<.25)c.content={type:'nothing'};
    else if(r<.65)c.content={type:'coin',amount:rndI(10,75)};
    else if(r<.90)c.content={type:'coin',amount:rndI(76,150)};
    else c.content={type:'battery'};}
  for(let i=0;i<6;i++){const r=G.rooms[Math.floor(rng()*G.rooms.length)];makeDrawing(r.x-r.w/2+.7,r.f*FH+2.2,r.z,i);}
  for(let i=0;i<5;i++){const r=G.rooms[Math.floor(rng()*G.rooms.length)];makeNote(r.x+rnd(-2,2),r.f*FH+1.1,r.z+rnd(-2,2),i+1);}
}
function makeKey(x,y,z,kind){const m=B.MeshBuilder.CreateBox('key',{width:.32,height:.1,depth:.14},G.scene);m.position.set(x,y,z);m.material=emissiveMat('keyM'+kind,kind==='exit'?new B.Color3(.95,.55,.1):new B.Color3(.95,.85,.2));const p={x,y,z,restY:y,mesh:m,kind:'key',keyId:kind,taken:false,t:rnd(0,TAU),vx:0,vy:0,vz:0,rest:true};G.pickups.push(p);return p;}
function makeCoin(x,y,z,amount){const m=B.MeshBuilder.CreateCylinder('coin',{height:.06,diameter:.3},G.scene);m.position.set(x,y,z);m.material=emissiveMat('coinM',new B.Color3(.85,.75,.15));const p={x,y,z,restY:y,mesh:m,kind:'coin',amount:amount||1,taken:false,t:rnd(0,TAU),vx:0,vy:0,vz:0,rest:true};G.pickups.push(p);return p;}
function makeBattery(x,y,z){const m=B.MeshBuilder.CreateBox('bat',{width:.16,height:.32,depth:.16},G.scene);m.position.set(x,y,z);m.material=emissiveMat('batM',new B.Color3(.1,.8,.35));const p={x,y,z,restY:y,mesh:m,kind:'battery',taken:false,t:rnd(0,TAU),vx:0,vy:0,vz:0,rest:true};G.pickups.push(p);return p;}
function makeNote(x,y,z,i){const m=plane(.45,.55,emissiveMat('noteM',new B.Color3(.8,.78,.65)),x,y,z,-Math.PI/2.4,0);const p={x,y,z,restY:y,mesh:m,kind:'note',noteIndex:i,taken:false,t:rnd(0,TAU),vx:0,vy:0,vz:0,rest:true};G.pickups.push(p);return p;}
function makeDrawing(x,y,z,i){
  const t=new B.Texture(assetURL('menu_bg_'+(i%4+1),'./Текстуры/Меню/Фон'+(i%4+1)+'.jpg'),G.scene,true,false);
  const dm=new B.StandardMaterial('drawM',G.scene);dm.diffuseTexture=t;dm.emissiveTexture=t;dm.emissiveColor=new B.Color3(.2,.2,.2);
  const frame=box(x-.06,y,z,.1,1.7,1.7,G.mat.wood,false);
  const m=plane(1.4,1.4,dm,x,y,z,0,Math.PI/2);
  G.drawings.push({x,y,z,mesh:m,frame,taken:false});
  G.interact.push({mesh:m,kind:'drawing',ref:G.drawings[G.drawings.length-1]});
}
function makeMirror(x,z,y,rot){
  box(x,y+1.5,z,rot?.1:1.6,3,rot?1.6:.1,G.mat.wood,true);
  const glass=B.MeshBuilder.CreatePlane('mirror',{width:1.4,height:2.6},G.scene);
  glass.position.set(x+(rot?.06:0),y+1.5,z+(rot?0:.06));glass.rotation.y=rot;
  const gm=new B.PBRMaterial('mir',G.scene);gm.albedoColor=new B.Color3(.6,.7,.8);gm.metallic=1;gm.roughness=.05;glass.material=gm;
  const m={x,z,y,rot,glass,stress:0,cracked:false,broken:false,breaks:0,lastUse:-999};
  G.mirrors.push(m);G.interact.push({mesh:glass,kind:'mirror',ref:m});
  addWall(x,z,rot?.1:.8,rot?.8:.1,y,y+3);
}
function furnishRoom(room,rng){
  const y=room.f*FH;
  if(rng()<.9){const bx=room.x-3,bz=room.z-3;
    box(bx,y+.3,bz,2,.5,3.2,G.mat.wood,true);
    box(bx,y+.62,bz,1.9,.25,3.1,G.mat.carpet,false);
    box(bx,y+.75,bz-1.2,1.4,.2,.8,G.mat.plaster,false);
    box(bx,y+1.1,bz-1.7,2,1.2,.15,G.mat.wood,true);
    addWall(bx,bz,1,1.6,y,y+.8);}
  if(rng()<.7){const sx=room.x+4,sz=room.z-4;box(sx,y+1.2,sz,1.2,2.4,.7,G.mat.wood,true);addWall(sx,sz,.6,.35,y,y+2.4);}
  if(rng()<.8){const tx=room.x+2,tz=room.z+3;
    box(tx,y+.75,tz,1.8,.1,1,G.mat.wood,true);
    for(const dx of[-.8,.8])for(const dz of[-.4,.4])box(tx+dx,y+.37,tz+dz,.08,.75,.08,G.mat.wood,false);
    box(tx+1.4,y+.45,tz,.5,.9,.5,G.mat.wood,false);
    addWall(tx,tz,.9,.5,y,y+.8);}
  if(rng()<.6){const nx=room.x-4.4,nz=room.z+4;box(nx,y+.35,nz,.8,.7,.8,G.mat.wood,true);const bulb=B.MeshBuilder.CreateSphere('lb',{diameter:.25},G.scene);bulb.position.set(nx,y+1,nz);bulb.material=emissiveMat('lbM',new B.Color3(1,.7,.35));}
  if(rng()<.4){const vx=room.x+4.5,vz=room.z+4.5;const v=B.MeshBuilder.CreateCylinder('vase',{height:.8,diameterTop:.3,diameterBottom:.5},G.scene);v.position.set(vx,y+.4,vz);v.material=G.mat.metal;}
  if(room.lux)plane(6,4,G.mat.carpet,room.x,y+.06,room.z,Math.PI/2,0);
}
function furnishCommon(c,rng){
  const y=c.f*FH;
  if(c.name==='Ресторан'){for(let i=0;i<6;i++){const tx=c.x-20+(i%3)*14,tz=c.z-3+((i/3)|0)*6;box(tx,y+.75,tz,2.2,.1,1.2,G.mat.wood,true);for(const dx of[-1,1])for(const dz of[-.5,.5])box(tx+dx,y+.37,tz+dz,.08,.75,.08,G.mat.wood,false);box(tx,y+1.1,tz,.3,.6,.3,G.mat.metal,false);}}
  if(c.name==='Туалет'){box(c.x,y+.5,c.z-3,.6,1,.6,G.mat.metal,true);box(c.x,y+.5,c.z+3,.6,1,.6,G.mat.metal,true);plane(1.2,1.6,G.mat.metal,c.x-3.5,y+1.8,c.z,0,Math.PI/2);}
  if(c.name==='Улица'){for(let i=0;i<8;i++){const tx=c.x-24+i*7,tz=c.z+rnd(-4,4);const t=B.MeshBuilder.CreateCylinder('st',{height:rnd(8,12),diameterTop:.25,diameterBottom:.7},G.scene);t.position.set(tx,y+4,tz);t.material=G.mat.wood;addWall(tx,tz,.4,.4,y,y+8);}}
  if(c.name==='Балкон'){for(let i=0;i<=10;i++)box(c.x-25+i*5,y+.6,c.z-5.5,.12,1.2,.12,G.mat.metal,false);box(c.x,y+1.2,c.z-5.5,50,.12,.12,G.mat.metal,false);}
  if(c.name==='Холл'){box(0,y+.6,c.z+0,6,1.2,1.2,G.mat.wood,true);addWall(0,c.z,3,.6,y,y+1.2);const ch=B.MeshBuilder.CreateSphere('chand',{diameter:1.2},G.scene);ch.position.set(0,y+5.5,c.z);ch.material=emissiveMat('chM',new B.Color3(1,.75,.4));}
}
function furnishCorridors(rng){
  for(let f=0;f<3;f++){const y=f*FH;
    plane(72,3,G.mat.carpet,0,y+.06,0,Math.PI/2,0);
    for(let x=-30;x<=30;x+=12){const s=B.MeshBuilder.CreateSphere('sconce',{diameter:.3},G.scene);s.position.set(x,y+2.6,-5.6);s.material=emissiveMat('scM'+f+'_'+x,new B.Color3(1,.6,.25));const s2=s.clone('sconce2');s2.position.z=5.6;}}
}

/* ================= СВЕТ / ФОНАРЬ / ВОЛАНД ================= */
function buildLights(){
  G.hemi=new B.HemisphericLight('hemi',new B.Vector3(0,1,0),G.scene);
  G.hemi.intensity=.06;G.hemi.diffuse=new B.Color3(.4,.45,.6);G.hemi.groundColor=new B.Color3(.03,.03,.04);
  G.moon=new B.DirectionalLight('moon',new B.Vector3(-.4,-1,.3),G.scene);
  G.moon.intensity=.05;G.moon.diffuse=new B.Color3(.4,.5,.8);
}
function buildFlashlight(){
  const hand=new B.TransformNode('hand',G.scene);hand.parent=G.cam;hand.position.set(.3,-.24,.55);G.handNode=hand;
  const body=B.MeshBuilder.CreateCylinder('fbody',{height:.3,diameter:.06,tessellation:12},G.scene);body.parent=hand;body.rotation.x=Math.PI/2;body.material=G.mat.metal;
  const head=B.MeshBuilder.CreateCylinder('fhead',{height:.07,diameterTop:.09,diameterBottom:.06,tessellation:12},G.scene);head.parent=hand;head.rotation.x=Math.PI/2;head.position.set(0,0,.18);head.material=G.mat.metal;
  const lens=B.MeshBuilder.CreateCylinder('flens',{height:.02,diameter:.085,tessellation:12},G.scene);lens.parent=hand;lens.rotation.x=Math.PI/2;lens.position.set(0,0,.22);lens.material=emissiveMat('lensM',new B.Color3(1,.95,.8));
  G.flashMesh={hand,body,head,lens};
  const sl=G.flashLight=new B.SpotLight('flash',new B.Vector3(0,1.5,0),new B.Vector3(0,0,1),.62,30,G.scene);
  sl.intensity=0;sl.diffuse=new B.Color3(1,.94,.8);sl.specular=new B.Color3(.6,.55,.45);
  sl.projectionTexture=G.tex.beam;sl.range=45;
  const hl=G.handLight=new B.PointLight('handL',new B.Vector3(0,1.5,0),G.scene);
  hl.intensity=0;hl.diffuse=new B.Color3(1,.9,.7);hl.range=2.4;
  const cone=B.MeshBuilder.CreateCylinder('cone',{height:12,diameterTop:.12,diameterBottom:5,tessellation:20,openEnded:true},G.scene);
  const cm=new B.StandardMaterial('coneM',G.scene);cm.emissiveColor=new B.Color3(.5,.45,.32);cm.alpha=.045;cm.disableLighting=true;cm.backFaceCulling=false;cone.material=cm;
  cone.rotation.x=Math.PI/2;cone.position.z=6;
  const par=new B.TransformNode('coneP',G.scene);cone.parent=par;
  G.flashCone=cone;G.flashParent=par;
  G.white=plane(8,8,emissiveMat('whiteM',new B.Color3(1,1,1)),0,2,0,0,0);
  G.white.setEnabled(false);
}
function buildVoland(){
  const root=new B.TransformNode('voland',G.scene);
  const face=B.MeshBuilder.CreatePlane('vface',{width:1.3,height:2.4},G.scene);
  face.position.y=1.2;face.parent=root;
  const fm=new B.StandardMaterial('vm',G.scene);
  const ft=new B.Texture(assetURL('voland_portrait','./Текстуры/Воланд/Воланд.png'),G.scene,true,false);
  fm.diffuseTexture=ft;fm.emissiveTexture=ft;fm.emissiveColor=new B.Color3(.6,.6,.6);
  fm.backFaceCulling=false;fm.disableLighting=true;
  face.material=fm;
  face.billboardMode=B.Mesh.BILLBOARDMODE_Y;
  root.position.set(G.vol.x,0,G.vol.z);
  root.setEnabled(false);
  G.vol.root=root;G.vol.sprite=face;
}
function placeVolandFar(){
  let best=G.rooms[0],bd=-1;
  for(const r of G.rooms){const d=Math.hypot(r.x-G.pl.x,r.z-G.pl.z);if(d>bd){bd=d;best=r;}}
  G.vol.x=best.x;G.vol.z=best.z;G.vol.y=best.f*FH;
  G.vol.state='patrol';G.vol.target=null;G.vol.lastSeen=null;G.vol.probe=null;G.vol.vanishCd=6;G.vol.stuckT=0;
  if(G.vol.root){G.vol.root.position.set(G.vol.x,G.vol.y,G.vol.z);G.vol.root.setEnabled(true);}
}
function volVanish(scream){if(scream)snd('voland_scream',{volume:.9});placeVolandFar();G.vol.scareT=rnd(9,16)/G.D.scare;G.vol.followT=0;}
function startChase(){if(G.vol.state==='chase')return;G.vol.state='chase';G.vol.lastSeen={x:G.pl.x,z:G.pl.z};G.vol.lastDir={x:Math.sin(G.pl.yaw),z:Math.cos(G.pl.yaw)};G.vol.probe=null;G.vol.wait=0;if(!G.chaseSrc)G.chaseSrc=music('chase',{volume:.8});stopSrc(G.amb.src);G.amb.src=null;G.amb.nextIn=60;snd('voland_scream',{volume:.7});addStress(30);vib([40,30,80]);}
function endChase(){G.vol.state='patrol';G.vol.target=null;G.vol.lastSeen=null;G.vol.probe=null;stopSrc(G.chaseSrc);G.chaseSrc=null;G.amb.nextIn=rnd(5,12);}
function addStress(v){const p=G.pl;const old=p.stress;p.stress=clamp(p.stress+v,0,100);if(v>10&&(old<70||p.stress>70)){p.arrhythmia=Math.max(p.arrhythmia,rnd(10,15));p.shake=1;snd('heart_2',{volume:clamp(p.stress/100,.4,1)});}}
function doScare(kind){
  const p=G.pl,v=G.vol;
  const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);
  kind=kind||pick(['behind','corner','door','dash']);
  if(kind==='behind'){v.x=p.x-fx*2.6;v.z=p.z-fz*2.6;v.scareKind='behind';v.scareLife=3.2;}
  else if(kind==='corner'){v.x=p.x+fx*9+fz*4;v.z=p.z+fz*9-fx*4;v.scareKind='corner';v.scareLife=1.5;}
  else if(kind==='door'){v.x=p.x+fx*3;v.z=p.z+fz*3;v.scareKind='door';v.scareLife=1.0;}
  else{v.x=p.x+fx*8-fz*6;v.z=p.z+fz*8+fx*6;v.scareKind='dash';v.scareLife=.8;v.dashX=fz;v.dashZ=-fx;}
  v.y=groundAt(v.x,v.z);v.root.position.set(v.x,v.y,v.z);v.root.setEnabled(true);
  snd(pick(['scream_1','scream_2','scream_3','scream_4']),{volume:.85});
  addStress(rnd(28,45));p.shake=1;flashScreen();vib([50,30,90]);
  if(p.stress>70)spawnHalluc();
}
function updateScare(dt){
  const v=G.vol,p=G.pl;if(!v.scareKind)return;
  v.scareLife-=dt;
  if(v.scareKind==='dash'){v.x+=v.dashX*16*dt;v.z+=v.dashZ*16*dt;v.root.position.set(v.x,v.y,v.z);}
  if((v.scareKind==='behind'||v.scareKind==='door')&&v.scareLife>0){const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);const dx=v.x-p.x,dz=v.z-p.z,d=Math.hypot(dx,dz)||1;if(fx*dx/d+fz*dz/d>.45){v.scareKind=null;volVanish(true);return;}}
  if(v.scareLife<=0){v.scareKind=null;volVanish(false);}
}
function spawnHalluc(){const m=B.MeshBuilder.CreatePlane('hal',{width:.7,height:2},G.scene);const mm=new B.StandardMaterial('halM',G.scene);mm.emissiveColor=new B.Color3(.3,.05,.05);mm.alpha=.45;mm.disableLighting=true;m.material=mm;const a=rnd(0,TAU);m.position.set(G.pl.x+Math.sin(a)*7,G.pl.y+1.1,G.pl.z+Math.cos(a)*7);m.billboardMode=B.Mesh.BILLBOARDMODE_Y;G.halluc.push({m,life:.9});}
function noiseEvent(x,z,power){const v=G.vol;if(!v.active||v.state==='chase'||v.stun>0)return;const d=Math.hypot(v.x-x,v.z-z);if(d<16*power*G.D.hear)v.target={x,z};}
function volandUnstick(dt){
  const v=G.vol;
  const moved=Math.hypot(v.x-(v.lastX||v.x),v.z-(v.lastZ||v.z));
  v.lastX=v.x;v.lastZ=v.z;
  v.stuckT=(moved<.02)?(v.stuckT||0)+dt:0;
  if(v.stuckT>3){v.stuckT=0;let best=G.rooms[0],bd=1e9;for(const r of G.rooms){const d=Math.hypot(r.x-v.x,r.z-v.z);if(d<bd){bd=d;best=r;}}v.x=best.x;v.z=best.z;v.y=best.f*FH;L('voland-unstick','извлечён → '+best.id,['volandUnstick()'],null,'warn');}
}
function updateVoland(dt){
  const v=G.vol,p=G.pl;
  if(!v.active||G.state!=='play')return;
  if(v.stun>0){v.stun-=dt;volandUnstick(dt);return;}
  if(v.vanishCd>0)v.vanishCd-=dt;
  const dist=Math.hypot(v.x-p.x,v.z-p.z);
  const sameFloor=Math.abs(v.y-p.y)<3;
  const see=sameFloor&&dist<G.D.see&&los(v.x,v.z,p.x,p.z);
  const canBlind=p.flash&&p.bat>0&&p.heat<.7;
  if(canBlind&&v.vanishCd<=0&&dist<20&&see){
    const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);
    const dx=(v.x-p.x)/dist,dz=(v.z-p.z)/dist;
    if(fx*dx+fz*dz>.82){v.blindT+=dt;if(v.blindT>.45){v.blindT=0;p.bat=Math.max(0,p.bat-6);volVanish(true);endChase();v.stun=rnd(G.D.stun[0],G.D.stun[1]);toast('Воланд ослеплён и отступил');}}
    else v.blindT=0;
  }else v.blindT=0;
  if(v.state==='patrol'){
    let nd=null;
    for(const d of G.doors){if(d.sealed||d.isExit)continue;const dd=Math.hypot(d.x-v.x,d.z-v.z);if(dd<1.6&&Math.abs(d.y-v.y)<3){nd=d;break;}}
    if(nd&&!nd.open){nd.open=true;nd.target=1.5;nd.wall.on=false;snd3d('door_open_1',{x:nd.x,y:nd.y+1,z:nd.z},{volume:.4});v.nearDoor=nd;}
    if(v.nearDoor&&Math.hypot(v.nearDoor.x-v.x,v.nearDoor.z-v.z)>3.5){const d=v.nearDoor;d.open=false;d.target=0;d.wall.on=true;snd3d('door_close_1',{x:d.x,y:d.y+1,z:d.z},{volume:.35});v.nearDoor=null;}
  }
  if(v.state==='chase'){
    if(see){v.lastSeen={x:p.x,z:p.z};v.lastDir={x:Math.sin(p.yaw),z:Math.cos(p.yaw)};v.probe=null;v.wait=0;}
    const t=see?{x:p.x,z:p.z}:(v.probe||v.lastSeen);
    if(t){
      const dx=t.x-v.x,dz=t.z-v.z,d=Math.hypot(dx,dz);
      const spd=G.D.chase*(1+.3*(p.doors/14));
      if(d>.5){v.yaw=Math.atan2(dx,dz);const[nx,nz]=collide(v.x+dx/d*spd*dt,v.z+dz/d*spd*dt,.4,v.y);v.x=nx;v.z=nz;}
      else if(!see){if(!v.probe&&v.lastDir)v.probe={x:v.lastSeen.x+v.lastDir.x*6,z:v.lastSeen.z+v.lastDir.z*6};else{v.wait+=dt;if(v.wait>1.2)endChase();}}
    }
    if(dist<1&&sameFloor)return die('voland');
    addStress(14*dt);
  }else{
    if(!v.target||Math.hypot(v.target.x-v.x,v.target.z-v.z)<1.5){
      const near=Math.random()<.35*(p.doors/14);
      v.target=near?{x:p.x+rnd(-14,14),z:p.z+rnd(-14,14)}:(()=>{const r=Math.random()<.7?pick(G.rooms):pick(G.commons);return{x:r.x+rnd(-3,3),z:r.z+rnd(-3,3)};})();
    }
    const dx=v.target.x-v.x,dz=v.target.z-v.z,d=Math.hypot(dx,dz)||1;
    v.yaw=Math.atan2(dx,dz);
    const spd=2.2*G.D.spd*(1+.3*(p.doors/14));
    const[nx,nz]=collide(v.x+dx/d*spd*dt,v.z+dz/d*spd*dt,.4,v.y);v.x=nx;v.z=nz;
    if(see&&dist<G.D.see&&v.vanishCd<=0)startChase();
    if(sameFloor&&dist<6&&v.vanishCd<=0){
      const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);
      const dx2=(v.x-p.x)/dist,dz2=(v.z-p.z)/dist;
      if(fx*dx2+fz*dz2<-.6){v.followT+=dt;if(v.followT>1.5){v.followT=0;doScare('behind');}}
      else v.followT=0;
    }
    v.scareT-=dt;
    if(v.scareT<=0&&dist>10&&v.vanishCd<=0){v.scareT=rnd(11,20)/G.D.scare;doScare();}
  }
  v.y=groundAt(v.x,v.z);
  v.root.position.set(v.x,v.y,v.z);
  volandUnstick(dt);
}

/* ================= ИГРОК ================= */
function updatePlayer(dt){
  const p=G.pl,inp=G.input;
  const bad=p.stam<25||p.stress>60;
  let mx=inp.mx,mz=inp.mz;const mag=Math.hypot(mx,mz);if(mag>1){mx/=mag;mz/=mag;}
  const running=inp.run&&!p.crouch&&mag>.1&&p.stam>2;
  const fatigueMul=1-.35*(p.fatigue/100);
  let spd=(p.crouch?1.5:running?5.2:3.1)*fatigueMul;
  if(bad)spd*=.8;
  const sy=Math.sin(p.yaw),cy=Math.cos(p.yaw);
  const vx=(mx*cy+mz*sy)*spd,vz=(-mx*sy+mz*cy)*spd;
  const[nx,nz]=collide(p.x+vx*dt,p.z+vz*dt,.4,p.y);
  const g=groundAt(nx,nz);
  if(g-p.y<=.6){p.x=nx;p.z=nz;}
  if(p.y>g+.02){p.vy-=18*dt;p.y+=p.vy*dt;if(p.y<=g){if(p.vy<-6){snd('fall',{volume:.4});p.land=1;}p.y=g;p.vy=0;}}
  else{p.y=lerp(p.y,g,clamp(dt*12,0,1));p.vy=0;}
  if(running){p.stam=Math.max(0,p.stam-(bad?22:16)*dt);p.fatigue=clamp(p.fatigue+2.2*dt,0,100);}
  else{const rec=(mag>.1?8:15)*(1-.5*(p.fatigue/100));p.stam=Math.min(p.stamMax,p.stam+rec*(bad?.6:1)*dt);p.fatigue=clamp(p.fatigue-(mag>.1?.4:1.2)*dt,0,100);}
  p.stamMax=100-.3*p.fatigue;
  p.stress=clamp(p.stress-dt*(mag>.1?2:4),0,100);
  p.arrhythmia=Math.max(0,p.arrhythmia-dt);
  if(!running&&p.stress<40&&G.vol.state!=='chase'){p.regenT+=dt;if(p.regenT>=1){p.regenT=0;}}else p.regenT=0;
  if(p.flash){
    p.flashOnT+=dt;
    p.bat=Math.max(0,p.bat-(p.flashOnT<1?1.5:1)*dt);
    if(p.flashOnT>120)p.heat=clamp(p.heat+dt/60,0,1);
    p.bat=Math.max(0,p.bat-p.heat*1*dt);
    if(p.bat<=0)setFlash(false);
  }else{p.flashOnT=0;p.heat=clamp(p.heat-dt/45,0,1);}
  if(p.flashRecharge>0)p.flashRecharge-=dt;
  if(inp.burstId!=null&&p.flashRecharge<=0)p.flashHold=Math.min(BURST_MAX,p.flashHold+dt);
  const moved=Math.hypot(vx,vz)*dt;p.stepAcc+=moved;
  const stepLen=p.crouch?1.4:running?1.1:1.5;
  if(p.stepAcc>stepLen&&mag>.1){p.stepAcc=0;if(!p.crouch)noiseEvent(p.x,p.z,running?1:.5);}
  p.eyeT=p.crouch?1.05:1.7;
  p.eye=lerp(p.eye,p.eyeT,clamp(dt*8,0,1));
  p.bobAmp=lerp(p.bobAmp,running?.05:(mag>.1?.02:0),clamp(dt*5,0,1));
  p.bob+=dt*(running?11:7);
  p.shake=Math.max(0,p.shake-dt*1.4);
  const tremor=(p.stress/100)*.02+p.shake*.02;
  p.land=Math.max(0,p.land-dt*3);
  G.cam.position.set(p.x+rnd(-tremor,tremor),p.y+p.eye+Math.sin(p.bob)*p.bobAmp-p.land*.12,p.z+rnd(-tremor,tremor));
  G.cam.rotation.y=p.yaw;G.cam.rotation.x=p.pitch+p.land*.1;
  G.cam.rotation.z=(bad?Math.sin(G.time*3)*.012:0)+(mx*.012);
  const swayAmt=(running?.05:.02)+(p.stress/100)*.06+p.shake*.05;
  p.sway.x=lerp(p.sway.x,rnd(-swayAmt,swayAmt),clamp(dt*6,0,1));
  p.sway.y=lerp(p.sway.y,rnd(-swayAmt,swayAmt),clamp(dt*6,0,1));
  if(G.flashLight&&G.handNode){
    const hw=G.handNode.getAbsolutePosition();
    G.flashLight.position.copyFrom(hw);
    const yaw=p.yaw+p.sway.x,pitch=p.pitch+p.sway.y;
    G.flashLight.direction=new B.Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    const heatBright=1-p.heat*.3;
    const flick=p.bat<30?(Math.random()<.1?.4:1):1;
    const burst=p.flashHold>0?(1+p.flashHold*.25):1;
    G.flashLight.intensity=p.flash?3.2*heatBright*flick*burst:0;
    G.handLight.position.copyFrom(hw);
    G.handLight.intensity=p.flash?.6*heatBright:0;
  }
  if(G.flashParent&&G.handNode){
    const hw=G.handNode.getAbsolutePosition();
    G.flashParent.position.copyFrom(hw);
    G.flashParent.rotation.set(p.pitch+p.sway.y,p.yaw+p.sway.x,0);
    G.flashCone.setEnabled(p.flash);
  }
  if(G.flashMesh){
    G.flashMesh.lens.material.emissiveColor=p.flash?new B.Color3(1,.95,.8).scale(1-p.heat*.3):new B.Color3(.12,.12,.12);
    G.flashMesh.hand.rotation.z=Math.sin(p.bob)*(running?.06:.025)+p.sway.x;
    G.flashMesh.hand.rotation.x=p.sway.y+(p.crouch?.15:0);
  }
  updatePickups(dt);
  echoForArea(currentArea());
}
function currentArea(){
  const p=G.pl;
  for(const c of G.commons){if(Math.abs(p.x-c.x)<c.w/2&&Math.abs(p.z-c.z)<c.d/2&&Math.abs(p.y-c.f*FH)<3)return c.name;}
  for(const r of G.rooms){if(Math.abs(p.x-r.x)<r.w/2&&Math.abs(p.z-r.z)<r.d/2&&Math.abs(p.y-r.f*FH)<3)return 'room'+r.id;}
  return 'corridor';
}
function updatePickups(dt){
  const p=G.pl;
  for(const pk of G.pickups){
    if(pk.taken)continue;
    pk.t+=dt;
    if(!pk.rest){
      pk.vy-=14*dt;
      pk.x+=pk.vx*dt;pk.y+=pk.vy*dt;pk.z+=pk.vz*dt;
      const g=groundAt(pk.x,pk.z)+.15;
      if(pk.y<=g){pk.y=g;pk.vy*=-.3;pk.vx*=.6;pk.vz*=.6;if(Math.abs(pk.vy)<.5){pk.vy=0;pk.rest=true;pk.restY=g;}}
      pk.mesh.position.set(pk.x,pk.y,pk.z);
    }else{
      pk.mesh.position.y=pk.restY+Math.sin(pk.t*2)*.05;
      pk.mesh.rotation.y+=dt*1.2;
    }
    if(Math.hypot(pk.x-p.x,pk.z-p.z)<1.2&&Math.abs(pk.y-p.y)<2.5){
      pk.taken=true;pk.mesh.dispose();
      if(pk.kind==='coin'){p.coins+=pk.amount;G.meta.coins+=pk.amount;saveMeta();snd('coin');toast('+'+pk.amount+' монет');}
      else if(pk.kind==='battery'){p.bat=Math.min(p.batMax,p.bat+90);snd('key_take_1');toast('Батарея +50%');}
      else if(pk.kind==='note'){p.notes++;snd('keys_take');toast('Записка '+pk.noteIndex+': «Свет в глаза. Зеркало изгоняет. Присед — тишина.»',4200);}
      else if(pk.kind==='key'){if(pk.keyId==='exit'){p.exitKey=true;snd('key_exit_take_1');toast('Ключ от выхода! Иди к двери EXIT.');}else{p.keys++;snd('key_take_1');toast('Ключ от номера '+pk.keyId);}}
    }
  }
}
function setFlash(on){const p=G.pl;if(on&&p.bat<=0)return;p.flash=on;snd(on?'flashlight_on':'flashlight_off');if(G.ui.flashBtn)G.ui.flashBtn.classList.toggle('on',on);}
function releaseBurst(){
  const p=G.pl;const c=p.flashHold;p.flashHold=0;
  if(c<.4||p.flashRecharge>0)return;
  p.flashRecharge=BURST_CD;
  p.bat=Math.max(0,p.bat-c*2);
  G.ui.flashfx.style.opacity='1';setTimeout(()=>{G.ui.flashfx.style.opacity=0;},260);
  snd('hiss',{volume:.8});vib(30);
  const v=G.vol;const d=Math.hypot(v.x-p.x,v.z-p.z);
  if(v.active&&d<26&&los(v.x,v.z,p.x,p.z)){v.stun=rnd(G.D.stun[0],G.D.stun[1]);if(v.state==='chase')endChase();toast('Вспышка ослепила Воланда!');}
}

/* ================= ВЗАИМОДЕЙСТВИЕ ================= */
function findInteract(){const ray=G.cam.getForwardRay(3.6);const hit=G.scene.pickWithRay(ray,m=>G.interact.some(i=>i.mesh===m));if(hit&&hit.hit){const it=G.interact.find(i=>i.mesh===hit.pickedMesh);if(it)return it;}return null;}
function interactState(it){
  if(!it)return 'idle';
  if(it.kind==='door'){const d=it.ref;if(d.sealed)return 'locked';if(d.isExit)return G.pl.exitKey?(d.chainStage>=3?'ok':'progress'):'locked';if(d.isBalcony)return G.pl.doors>=14?'ok':'locked';if(d.open)return 'idle';return(G.pl.keys>0||d.unlocked)?'ok':'locked';}
  if(it.kind==='container')return it.ref.opened?'idle':'ok';
  if(it.kind==='mirror')return it.ref.broken?'locked':'ok';
  if(it.kind==='drawing')return 'ok';
  return 'ok';
}
function burstLoot(c){
  const ct=c.content||{type:'nothing'};
  if(ct.type==='nothing'){toast('Пусто');snd('keys_take');return;}
  if(ct.type==='key'){const k=makeKey(c.x,c.y+1,c.z,ct.keyId);k.rest=false;k.vy=4.2;k.vx=rnd(-1.4,1.4);k.vz=rnd(-1.4,1.4);toast('Ключ от номера '+ct.keyId);snd('keys_take');return;}
  if(ct.type==='battery'){const b=makeBattery(c.x,c.y+1,c.z);b.rest=false;b.vy=4;b.vx=rnd(-1.4,1.4);b.vz=rnd(-1.4,1.4);toast('Батарея +50%');snd('keys_take');return;}
  const amount=ct.amount;
  const visual=clamp(Math.round(amount/10),3,12);
  const each=Math.floor(amount/visual);
  let rem=amount-each*visual,i=0;
  const iv=setInterval(()=>{
    if(i>=visual||G.state==='boot'){clearInterval(iv);return;}
    const val=each+(i===visual-1?rem:0);
    const coin=makeCoin(c.x+rnd(-.3,.3),c.y+1,c.z+rnd(-.3,.3),val);
    coin.rest=false;coin.vy=rnd(3.5,5.2);coin.vx=rnd(-2.4,2.4);coin.vz=rnd(-2.4,2.4);
    snd('coin',{volume:.45});
    i++;
  },100);
  G.timers.push(iv);
}
function doInteract(){
  const it=findInteract();if(!it)return;
  const st=interactState(it);
  if(it.kind==='door'){
    const d=it.ref;
    if(d.sealed){snd('door_locked_'+rndI(1,4));toast('Наглухо закрыто');return;}
    if(d.isExit){
      if(!G.pl.exitKey){snd('door_locked_'+rndI(1,4));toast('Нужен ключ от выхода');return;}
      if(d.chainStage===0){d.chainStage=1;d.chainTimer=1.6;snd3d('door_unlock_1',{x:d.x,y:d.y+1,z:d.z});toast('Цепь ломается... (1/3)');}
      else if(d.chainStage===1&&d.chainTimer<=0){d.chainStage=2;d.chainTimer=1.6;snd3d('door_unlock_2',{x:d.x,y:d.y+1,z:d.z});toast('Цепь спадает... (2/3)');}
      else if(d.chainStage===2&&d.chainTimer<=0){d.chainStage=3;snd3d('door_unlock_3',{x:d.x,y:d.y+1,z:d.z});toast('Замок щёлкнул! Нажми ещё раз.');}
      else if(d.chainStage===3){snd('key_exit_take_1');win();}
      else toast('Подожди...');
      return;
    }
    if(d.isBalcony){
      if(G.pl.doors<14){snd('door_locked_'+rndI(1,4));toast('Балкон откроется после 14 дверей ('+G.pl.doors+'/14)');return;}
      if(!d.open){d.open=true;d.target=1.5;d.wall.on=false;G.pl.doors++;snd('door_unlock_1');snd('door_open_1');toast('Балкон открыт! Там ключ от выхода.');G.vol.active=false;G.vol.root&&G.vol.root.setEnabled(false);endChase();}
      else{d.open=false;d.target=0;d.wall.on=true;snd('door_close_1');}
      return;
    }
    if(d.open){d.target=0;d.open=false;d.wall.on=true;snd('door_close_'+rndI(1,2));noiseEvent(d.x,d.z,.6);return;}
    if(!d.unlocked){if(G.pl.keys>0){G.pl.keys--;d.unlocked=true;snd('lock_open');}else{snd('door_locked_'+rndI(1,4));toast('Заперто. Нужен ключ.');return;}}
    d.open=true;d.target=1.5;d.wall.on=false;G.pl.doors++;snd('door_open_1');noiseEvent(d.x,d.z,.8);
    if(Math.random()<.3*G.D.scare){const v=G.vol;if(v.active){v.x=d.x+Math.sin(d.rot)*1.4;v.z=d.z+Math.cos(d.rot)*1.4;v.y=d.y;v.scareKind='door';v.scareLife=.9;v.root.position.set(v.x,v.y,v.z);v.root.setEnabled(true);snd(pick(['scream_1','scream_2']),{volume:.7});addStress(25);flashScreen();}}
  }else if(it.kind==='container'){
    const c=it.ref;if(c.opened)return;c.opened=true;snd('keys_take');noiseEvent(c.x,c.z,.5);burstLoot(c);
  }else if(it.kind==='mirror'){
    const m=it.ref;if(m.broken)return;
    const v=G.vol;const d=Math.hypot(v.x-m.x,v.z-m.z);
    if(v.active&&d<22&&los(m.x,m.z,v.x,v.z)){
      volVanish(true);toast('Воланд увидел себя и исчез');
      const rapid=(G.time-m.lastUse)<20;m.lastUse=G.time;
      m.stress=rapid?m.stress+1:1;
      if(m.stress>=3&&!m.cracked){m.cracked=true;snd('break_1',{volume:.5});toast('Зеркало треснуло!');}
      if(m.cracked){m.breaks++;if(m.breaks>=2){m.broken=true;m.glass.material.roughness=.6;snd('break_1');toast('Зеркало разбилось');}}
    }else{toast('В зеркале никого нет');snd('btn_click');}
  }else if(it.kind==='drawing'){
    const d=it.ref;if(d.taken)return;d.taken=true;d.mesh.dispose();d.frame.dispose();
    G.pl.drawings++;G.meta.drawings++;saveMeta();snd('keys_take');toast('+1 рисунок');
  }
}

/* ================= HUD ================= */
function buildHUD(){
  const r=G.root;
  const hud=document.createElement('div');hud.id='g-hud';
  hud.innerHTML='<div id="g-top-right"><div id="g-counters"><span>💰 <b id="g-coins">0</b></span><span>🖼 <b id="g-draws">0</b></span></div><div id="g-battery-wrap"><div id="g-battery-bar"><div id="g-battery-fill"></div></div><span id="g-battery-text">180 т/с</span></div></div><div id="g-info"></div><button id="g-pause" type="button">❚❚</button><div id="g-reticle"><i></i></div><div id="g-hint"></div><div id="g-stick"><i></i></div><div id="g-btns"><button id="g-use" type="button">✋</button><button id="g-flash" type="button">🔦</button><button id="g-burst" type="button">⚡<span id="g-burst-bar"><i></i></span></button><button id="g-crouch" type="button">⬇</button><button id="g-run" type="button">🏃</button></div><div id="g-toast"></div><div id="g-vign"></div><div id="g-flashfx"></div><div id="g-blur"></div>';
  r.appendChild(hud);
  const panel=document.createElement('div');panel.id='g-pausepanel';
  panel.innerHTML='<div class="pp-box"><div class="pp-title">ПАУЗА</div><div class="pp-info" id="pp-info"></div><button class="pp-btn" id="pp-resume">Вернуться в игру</button><button class="pp-btn ghost" id="pp-exit">Выйти в меню</button></div>';
  r.appendChild(panel);
  const death=document.createElement('div');death.id='g-death';death.innerHTML='<div id="g-goodnight-wrap"><img id="g-goodnight" alt=""></div><div id="g-death-fade"></div>';r.appendChild(death);
  const res=document.createElement('div');res.id='g-results';
  res.innerHTML='<div class="pp-box"><div class="pp-title" id="res-title"></div><div class="pp-info" id="res-info"></div><button class="pp-btn" id="res-menu">В меню</button><button class="pp-btn ghost" id="res-retry">Новая игра</button></div>';
  r.appendChild(res);
  const u=G.ui;
  u.hud=hud;u.coins=hud.querySelector('#g-coins');u.draws=hud.querySelector('#g-draws');
  u.batFill=hud.querySelector('#g-battery-fill');u.batText=hud.querySelector('#g-battery-text');
  u.info=hud.querySelector('#g-info');u.reticle=hud.querySelector('#g-reticle');u.hint=hud.querySelector('#g-hint');
  u.stick=hud.querySelector('#g-stick');u.flashBtn=hud.querySelector('#g-flash');u.burstBtn=hud.querySelector('#g-burst');u.burstBar=hud.querySelector('#g-burst-bar i');
  u.crouchBtn=hud.querySelector('#g-crouch');u.runBtn=hud.querySelector('#g-run');u.useBtn=hud.querySelector('#g-use');
  u.toast=hud.querySelector('#g-toast');u.pause=hud.querySelector('#g-pause');u.panel=panel;u.ppInfo=panel.querySelector('#pp-info');
  u.death=death;u.goodnight=death.querySelector('#g-goodnight');u.deathFade=death.querySelector('#g-death-fade');
  u.results=res;u.resTitle=res.querySelector('#res-title');u.resInfo=res.querySelector('#res-info');
  u.vign=hud.querySelector('#g-vign');u.flashfx=hud.querySelector('#g-flashfx');u.blur=hud.querySelector('#g-blur');u.stage=r.querySelector('#g-stage');
  u.goodnight.src=assetURL('good_night','./Текстуры/Игра/Good night!.png');
  const on=(t,e,f,o)=>{t.addEventListener(e,f,o);G.listeners.push([t,e,f,o]);};
  on(window,'keydown',e=>{if(e.repeat)return;G.input.keys[e.code]=true;if(e.code==='Escape')togglePause();if(e.code==='KeyF')setFlash(!G.pl.flash);if(e.code==='KeyC')toggleCrouch();if(e.code==='KeyE'||e.code==='Space'){doInteract();e.preventDefault();}if(e.code==='ShiftLeft')G.input.run=true;if(e.code==='KeyQ')startBurst();axis();});
  on(window,'keyup',e=>{G.input.keys[e.code]=false;if(e.code==='ShiftLeft')G.input.run=false;if(e.code==='KeyQ')endBurst();axis();});
  on(G.canvas,'pointerdown',e=>{if(e.pointerType==='mouse'&&!document.pointerLockElement){try{G.canvas.requestPointerLock();}catch(x){}}});
  on(window,'pointermove',e=>{if(document.pointerLockElement===G.canvas){G.pl.yaw+=e.movementX*.0022;G.pl.pitch=clamp(G.pl.pitch+e.movementY*.0022,-1.4,1.4);}else if(e.pointerId===G.input.lookId){const dx=e.clientX-G.input.lx,dy=e.clientY-G.input.ly;G.input.lx=e.clientX;G.input.ly=e.clientY;G.pl.yaw+=dx*.005;G.pl.pitch=clamp(G.pl.pitch+dy*.005,-1.4,1.4);}});
  on(window,'pointerdown',e=>{if(e.pointerType!=='mouse'&&e.clientX>innerWidth*.4&&!G.paused&&G.state==='play'){G.input.lookId=e.pointerId;G.input.lx=e.clientX;G.input.ly=e.clientY;}});
  on(window,'pointerup',e=>{if(e.pointerId===G.input.lookId)G.input.lookId=null;if(e.pointerId===G.input.stickId){G.input.stickId=null;G.input.mx=0;G.input.mz=0;u.stick.firstElementChild.style.transform='';}if(e.pointerId===G.input.burstId)endBurst();});
  const stick=u.stick;
  const upd=e=>{const rc=stick.getBoundingClientRect();let dx=(e.clientX-rc.left-rc.width/2)/(rc.width/2),dy=(e.clientY-rc.top-rc.height/2)/(rc.height/2);const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}G.input.mx=dx;G.input.mz=-dy;stick.firstElementChild.style.transform='translate('+dx*30+'px,'+dy*30+'px)';};
  on(stick,'pointerdown',e=>{e.stopPropagation();e.preventDefault();G.input.stickId=e.pointerId;try{stick.setPointerCapture(e.pointerId);}catch(x){}upd(e);});
  on(stick,'pointermove',e=>{if(G.input.stickId===e.pointerId)upd(e);});
  on(u.flashBtn,'click',()=>setFlash(!G.pl.flash));
  on(u.burstBtn,'pointerdown',e=>{e.preventDefault();startBurst();});
  on(u.burstBtn,'pointerup',()=>endBurst());
  on(u.crouchBtn,'click',toggleCrouch);
  on(u.runBtn,'pointerdown',()=>{G.input.run=true;u.runBtn.classList.add('on');});
  on(u.runBtn,'pointerup',()=>{G.input.run=false;u.runBtn.classList.remove('on');});
  on(u.useBtn,'click',doInteract);
  on(u.pause,'click',togglePause);
  on(panel.querySelector('#pp-resume'),'click',togglePause);
  on(panel.querySelector('#pp-exit'),'click',()=>{saveGame();exitToMenu();});
  on(res.querySelector('#res-menu'),'click',exitToMenu);
  on(res.querySelector('#res-retry'),'click',()=>{try{localStorage.removeItem(SAVE_KEY);}catch(x){}Game.start(Object.assign({},G.opts,{seed:(Date.now()^(Math.random()*1e9))>>>0,resume:false,eraseSave:true}));});
  on(window,'resize',()=>{if(G.eng)G.eng.resize();applyQuality();});
  on(document,'visibilitychange',()=>{if(document.hidden&&G.state==='play'&&!G.paused)togglePause();});
  setFlash(true);
}
function startBurst(){if(G.state!=='play'||G.paused)return;if(G.pl.flashRecharge>0){toast('Вспышка перезаряжается: '+Math.ceil(G.pl.flashRecharge)+' с',1000);return;}if(G.pl.flashHold>0)return;G.input.burstId=-1;G.pl.flashHold=.001;G.ui.burstBtn.classList.add('on');snd('btn_click',{volume:.5});}
function endBurst(){G.input.burstId=null;G.ui.burstBtn.classList.remove('on');releaseBurst();}
function axis(){const k=G.input.keys;if(G.input.stickId==null){G.input.mx=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0);G.input.mz=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0);}G.input.run=G.input.run||!!(k.ShiftLeft);}
function toggleCrouch(){G.pl.crouch=!G.pl.crouch;G.ui.crouchBtn.classList.toggle('on',G.pl.crouch);}
let toastT=null;
function toast(t,ms){const e=G.ui.toast;if(!e)return;e.textContent=t;e.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('show'),ms||2200);}
function flashScreen(){const e=G.ui.flashfx;if(!e)return;e.style.opacity=.8;setTimeout(()=>e.style.opacity=0,120);}
function updateHUD(){
  const p=G.pl,u=G.ui;if(!u.coins)return;
  u.coins.textContent=G.meta.coins||0;
  u.draws.textContent=G.meta.drawings||0;
  const bp=clamp(p.bat/p.batMax,0,1);
  u.batFill.style.width=(bp*100)+'%';
  u.batFill.style.background=p.heat>.5?'linear-gradient(90deg,#a33,#c55)':'linear-gradient(90deg,#3a8,#5c8)';
  u.batText.textContent=Math.round(p.bat)+' т/с'+(p.heat>.3?' 🔥':'');
  u.info.textContent='ЭТАЖ '+(clamp(Math.round(p.y/FH),0,2)+1)+' · ДВЕРИ '+p.doors+'/14 · КЛЮЧИ '+p.keys+' · '+G.D.label+(p.exitKey?' · 🔑ВЫХОД':'');
  const it=findInteract();const st=interactState(it);
  u.reticle.className=st||'idle';
  u.hint.textContent=it?(it.kind==='door'?(st==='locked'?'Заперто':st==='progress'?'Ещё раз':it.ref.open?'Закрыть':it.ref.isExit?'Открыть EXIT':it.ref.isBalcony?'Открыть балкон':'Открыть'):it.kind==='container'?(it.ref.opened?'Пусто':'Обыскать'):it.kind==='mirror'?(it.ref.broken?'Разбито':'Зеркало'):it.kind==='drawing'?'Взять рисунок':''):'';
  u.blur.style.opacity=(p.stress>60||p.stam<25)?.5:0;
  u.vign.style.opacity=clamp(p.stress/100,0,.8);
  const charge=p.flashRecharge>0?1-p.flashRecharge/BURST_CD:(1-p.flashHold/BURST_MAX);
  u.burstBar.style.width=(clamp(charge,0,1)*100)+'%';
  u.burstBar.style.background=p.flashRecharge>0?'#a33':'#ffd27a';
}

/* ================= ПАУЗА / СМЕРТЬ / ПОБЕДА / СЕЙВ ================= */
function togglePause(){
  if(G.state!=='play')return;
  G.paused=!G.paused;
  G.timeScale=G.paused?.5:1;
  G.ui.stage.classList.toggle('gray',G.paused);
  G.ui.hud.style.display=G.paused?'none':'';
  G.ui.panel.classList.toggle('show',G.paused);
  if(G.paused){
    applyVolumes(.5);
    G.ui.ppInfo.innerHTML='Время: '+fmtTime(G.time)+'<br>Двери: '+G.pl.doors+'/14 · Ключи: '+G.pl.keys+'<br>Монеты: '+(G.meta.coins||0)+' · Рисунки: '+(G.meta.drawings||0)+'<br>Записки: '+G.pl.notes+'/5<br>Сложность: '+G.D.label+'<br>Батарея: '+Math.round(G.pl.bat)+' т/с';
    saveGame();
  }else applyVolumes(1);
  snd('btn_click');
}
function die(cause){
  if(G.state!=='play')return;
  G.state='dying';G.deathCause=cause;
  try{localStorage.removeItem(SAVE_KEY);}catch(x){}
  stopSrc(G.chaseSrc);G.chaseSrc=null;stopSrc(G.amb.src);G.amb.src=null;stopSrc(G.noiseSrc);G.noiseSrc=null;
  for(const s of G.spatial){try{s.src.stop();}catch(x){}}G.spatial.length=0;G.windRecs.length=0;
  snd('voland_scream',{volume:.9});snd('fall');snd('crash');vib([80,40,160]);
  const lose=music('lose_theme',{loop:false,volume:.9});G.loseSrc=lose;
  let dur=6;try{const e=eng();if(e&&e.loadedBuffers&&e.loadedBuffers.lose_theme)dur=e.loadedBuffers.lose_theme.duration;}catch(x){}
  G.deathSeq={wall:0,dur,gn:false,faded:false,done:false,landed:false};
  G.ui.hud.style.transition='opacity .5s';G.ui.hud.style.opacity='0';
  setTimeout(()=>{if(G.ui.hud)G.ui.hud.style.display='none';},500);
  G.ui.stage.classList.add('gray');
  G.timeScale=.5;
  setTimeout(()=>{if(G.deathSeq&&!G.deathSeq.done)showResults(false);},(dur+3)*1000);
}
function updateDeath(dtReal){
  const s=G.deathSeq;if(!s||s.done)return;
  s.wall+=dtReal;
  const g=groundAt(G.pl.x,G.pl.z);
  const k=clamp(s.wall/1.2,0,1),ease=k*k*(3-2*k);
  G.cam.position.x=G.pl.x;G.cam.position.z=G.pl.z;
  G.cam.position.y=Math.max(g+.3,lerp(g+1.7,g+.3,ease));
  G.cam.rotation.z=lerp(0,1.35,ease);
  G.cam.rotation.x=lerp(G.pl.pitch,.25,ease);
  if(!s.landed&&k>=1){s.landed=true;snd('crash',{volume:.6});vib(60);}
  if(!s.gn&&s.wall>1.0){s.gn=true;G.ui.death.classList.add('show');}
  if(!s.faded&&s.wall>=s.dur-1.5){s.faded=true;G.ui.deathFade.style.opacity='1';}
  if(s.wall>=s.dur+.3)showResults(false);
}
function win(){
  if(G.state!=='play')return;
  G.state='win';
  try{localStorage.removeItem(SAVE_KEY);}catch(x){}
  stopSrc(G.chaseSrc);G.chaseSrc=null;
  snd('key_exit_take_1');
  if(G.white){G.white.setEnabled(true);G.white.position.set(G.exitDoor.x,G.exitDoor.y+2,G.exitDoor.z-1);}
  G.ui.hud.style.display='none';
  G.ui.stage.classList.add('white');
  setTimeout(()=>showResults(true),1800);
}
function showResults(won){
  if(G.resultsShown)return;G.resultsShown=true;
  if(G.deathSeq)G.deathSeq.done=true;
  stopAllGameAudio();
  applyVolumes(1);
  G.ui.death.classList.remove('show');
  const p=G.pl;
  G.ui.resTitle.textContent=won?'ТЫ СВОБОДЕН':'ВОЛАНД НАСТИГ ТЕБЯ';
  G.ui.resInfo.innerHTML='Время: '+fmtTime(G.time)+'<br>Двери: '+p.doors+'/14 · Ключи: '+p.keys+'<br>Монеты: '+(G.meta.coins||0)+' · Рисунки: '+(G.meta.drawings||0)+'<br>Записки: '+p.notes+'/5<br>Сложность: '+G.D.label+'<br>Итог: '+(won?'ПОБЕГ ИЗ ОСОБНЯКА':'ПОРАЖЕНИЕ');
  G.ui.results.classList.add('show');
}
function exitToMenu(){stopAllGameAudio();Game.stop();import('./menu.js').then(m=>{if(m&&m.Menu)m.Menu.start('title',{veil:'black'});}).catch(()=>location.reload());}
function saveMeta(){try{localStorage.setItem(META_KEY,JSON.stringify(G.meta));}catch(x){}}
function loadMeta(){try{const m=JSON.parse(localStorage.getItem(META_KEY));if(m){G.meta.coins=m.coins||0;G.meta.drawings=m.drawings||0;}}catch(x){G.meta.coins=0;G.meta.drawings=0;}}
function saveGame(){
  if(G.state!=='play')return;
  try{
    const p=G.pl;
    localStorage.setItem(SAVE_KEY,JSON.stringify({
      v:90,savedAt:Date.now(),date:Date.now(),act:clamp(Math.round(p.y/FH),0,2)+1,time:G.time,seed:G.seed,diff:G.diff,
      keys:p.keys,notes:p.notes,doors:p.doors,exitKey:p.exitKey,
      stam:p.stam,fatigue:p.fatigue,stress:p.stress,bat:p.bat,heat:p.heat,
      pl:{x:p.x,y:p.y,z:p.z,yaw:p.yaw,pitch:p.pitch},
      doorsState:G.doors.map(d=>({open:d.open,unlocked:d.unlocked,sealed:d.sealed,chainStage:d.chainStage})),
      taken:G.pickups.map(pk=>pk.taken),
      dropped:G.pickups.filter(pk=>!pk.taken&&!pk.rest0).map(pk=>({kind:pk.kind,x:pk.x,y:pk.y,z:pk.z,amount:pk.amount,keyId:pk.keyId})),
      containers:G.containers.map(c=>({opened:c.opened,content:c.content})),
      mirrors:G.mirrors.map(m=>({stress:m.stress,cracked:m.cracked,broken:m.broken,breaks:m.breaks})),
      drawings:G.drawings.map(d=>d.taken),
      meta:{coins:G.meta.coins,drawings:G.meta.drawings}
    }));
  }catch(x){}
}
function loadSave(){try{const s=JSON.parse(localStorage.getItem(SAVE_KEY));return s&&s.v===90?s:null;}catch(x){return null;}}
function applySave(s){
  const p=G.pl;
  G.time=s.time||0;
  p.x=s.pl.x;p.y=s.pl.y;p.z=s.pl.z;p.yaw=s.pl.yaw;p.pitch=s.pl.pitch||0;
  p.keys=s.keys;p.notes=s.notes;p.doors=s.doors;p.exitKey=s.exitKey;
  p.stam=s.stam;p.fatigue=s.fatigue;p.stress=s.stress;p.bat=s.bat;p.heat=s.heat;
  (s.doorsState||[]).forEach((ds,i)=>{const d=G.doors[i];if(!d)return;d.open=ds.open;d.unlocked=ds.unlocked;d.sealed=ds.sealed;d.chainStage=ds.chainStage||0;d.target=d.open?1.5:0;d.angle=d.target;d.pivot.rotation.y=d.rot+d.angle;});
  (s.taken||[]).forEach((t,i)=>{const pk=G.pickups[i];if(pk&&t){pk.taken=true;pk.mesh.dispose();}});
  (s.dropped||[]).forEach(dr=>{const pk=dr.kind==='coin'?makeCoin(dr.x,dr.y,dr.z,dr.amount):dr.kind==='battery'?makeBattery(dr.x,dr.y,dr.z):makeKey(dr.x,dr.y,dr.z,dr.keyId);pk.rest=false;});
  (s.containers||[]).forEach((c,i)=>{if(G.containers[i]){G.containers[i].opened=c.opened;G.containers[i].content=c.content;}});
  (s.mirrors||[]).forEach((m,i)=>{if(G.mirrors[i])Object.assign(G.mirrors[i],m);});
  (s.drawings||[]).forEach((t,i)=>{if(G.drawings[i]&&t){G.drawings[i].taken=true;G.drawings[i].mesh.dispose();}});
  if(s.meta){G.meta.coins=s.meta.coins||0;G.meta.drawings=s.meta.drawings||0;}
}

/* ================= ЦИКЛ ================= */
function tick(dt,dtReal){
  G.time+=dt;
  if(G.state==='play'){updatePlayer(dt);updateVoland(dt);updateScare(dt);}
  else if(G.state==='dying')updateDeath(dtReal);
  for(const d of G.doors){d.angle=lerp(d.angle,d.target,clamp(dt*6,0,1));d.pivot.rotation.y=d.rot+d.angle;if(d.chainTimer>0)d.chainTimer=Math.max(0,d.chainTimer-dt);}
  for(let i=G.halluc.length-1;i>=0;i--){const h=G.halluc[i];h.life-=dt;h.m.material.alpha=h.life*.5;if(h.life<=0){h.m.dispose();G.halluc.splice(i,1);}}
  G.heartT-=dtReal;
  if(G.heartT<=0&&G.state==='play'&&(G.pl.stress>35||G.pl.arrhythmia>0)){
    G.heartT=(60/clamp(68+G.pl.stress*1.35+(G.pl.arrhythmia>0?28:0),60,210))*(G.pl.stress>80&&Math.random()<.2?.6:1);
    snd(G.pl.stress>70?'heart_2':'heart_1',{volume:clamp(G.pl.stress/100,.22,.95)});
  }else if(G.heartT<=0)G.heartT=.5;
  if(G.vol.state!=='chase'&&G.state==='play'){
    G.scaryT-=dt;if(G.scaryT<=0){G.scaryT=rnd(8,15);snd3d('scary_'+rndI(1,16),{x:G.pl.x+rnd(-14,14),y:G.pl.y+1,z:G.pl.z+rnd(-14,14)},{volume:rnd(.25,.55)});}
    G.thunderT-=dt;if(G.thunderT<=0){G.thunderT=rnd(30,50);snd('storm_'+rndI(1,9),{volume:rnd(.3,.6)});}
  }
  ambTick(dt);updateWind();
  G.saveT-=dt;if(G.saveT<=0){G.saveT=6;saveGame();}
  spatialListener();
  updateHUD();
}
function loop(){
  const now=performance.now();
  let dtReal=(now-G.last)/1000;G.last=now;
  if(!(dtReal>0))dtReal=1/60;if(dtReal>.25)dtReal=.25;
  const dt=dtReal*G.timeScale;
  G.acc+=dt;const F=1/60;let n=0;
  while(G.acc>=F&&n<5){tick(F,dtReal);G.acc-=F;n++;}
  if(n>=5)G.acc=0;
  if(now-G.lastRender>=1000/G.hz-1){G.lastRender=now;try{G.scene.render();}catch(x){}}
}

/* ================= СТАРТ / СТОП ================= */
async function start(opts){
  if(G.running)await stop();
  G.opts=opts||{};
  G.running=true;G.state='boot';G.paused=false;G.timeScale=1;G.resultsShown=false;G.deathSeq=null;
  G.meta=G.meta||{coins:0,drawings:0};
  G.diff=DIFFS[G.opts.difficulty]?G.opts.difficulty:'normal';G.D=DIFFS[G.diff];
  G.seed=(Number(G.opts.seed)||Date.now())>>>0;G.rng=mulberry32(G.seed);
  readSettings();loadMeta();stopMenuMusicHard();
  const host=document.getElementById('game-container')||document.body;
  host.classList.add('active');host.innerHTML='';
  G.root=document.createElement('div');G.root.id='g-root';
  G.root.innerHTML='<div id="g-stage"><canvas id="g-canvas"></canvas></div><style>'+CSS_TEXT+'</style>';
  host.appendChild(G.root);
  G.canvas=G.root.querySelector('#g-canvas');
  await loadBabylon();
  buildEngine();makeEcho();
  const ok=await runLoad();
  if(!ok){L('game-load-fail','загрузка не завершена',[],null,'error');return;}
  const sv=(G.opts.resume||G.opts.continue)?loadSave():null;
  if(G.opts.eraseSave){try{localStorage.removeItem(SAVE_KEY);}catch(x){}}
  if(sv)applySave(sv);
  else{G.pl.bat=BAT_MAX;placeVolandFar();G.vol.active=false;}
  applyVolumes(1);
  G.noiseSrc=music('amb_noise',{volume:.14});
  G.windRecs.length=0;startWind();
  if(!sv){G.introT=0;const t=setTimeout(()=>{if(G.state==='play'&&!G.vol.active){G.vol.active=true;placeVolandFar();snd('scary_1',{volume:.9});toast('Что-то проснулось в особняке...');}},INTRO_T*1000);G.timers.push(t);}
  else if(G.time>=INTRO_T){G.vol.active=true;}
  G.last=performance.now();G.lastRender=0;
  G.eng.runRenderLoop(loop);
  G.state='play';
  toast('Заблудился в лесу... особняк. Открой 14 дверей, балкон, забери ключ выхода и уйди через EXIT.',6000);
  L('game-start','особняк запущен: '+G.diff+' seed='+G.seed,['Game.start()']);
}
async function stop(){
  G.running=false;
  try{if(G.eng)G.eng.stopRenderLoop();}catch(x){}
  stopAllGameAudio();
  for(const[t,e,f,o]of G.listeners){try{t.removeEventListener(e,f,o);}catch(x){}}
  G.listeners.length=0;
  for(const t of G.timers){clearTimeout(t);clearInterval(t);}G.timers.length=0;
  if(PENT.raf)cancelAnimationFrame(PENT.raf);PENT.raf=0;
  try{if(G.scene)G.scene.dispose();}catch(x){}
  try{if(G.eng)G.eng.dispose();}catch(x){}
  if(G.root){try{G.root.remove();}catch(x){}}
  G.walls.length=0;G.surfaces.length=0;G.doors.length=0;G.pickups.length=0;G.containers.length=0;G.mirrors.length=0;G.interact.length=0;G.halluc.length=0;G.shadowCasters.length=0;G.windSrc.length=0;G.spatial.length=0;G.rooms.length=0;G.commons.length=0;G.drawings.length=0;
  G.scene=null;G.eng=null;G.cam=null;G.shadow=null;G.flashLight=null;G.handNode=null;G.white=null;
}

export const Game={start,stop,get state(){return{running:G.running,state:G.state,time:G.time,doors:G.pl.doors};}};
window.Game=Game;
export default Game;

/* ================= CSS ================= */
const CSS_TEXT=`
#g-root{position:fixed;inset:0;background:#000;overflow:hidden;font-family:inherit;}
#g-stage{position:absolute;inset:0;transition:filter .6s ease;}
#g-stage.gray{filter:grayscale(1) brightness(.8);}
#g-stage.white{filter:brightness(6) contrast(.3);}
#g-canvas{width:100%;height:100%;display:block;outline:none;touch-action:none;}
#gl-load{position:absolute;inset:0;background:#000;z-index:50;}
#gl-veil{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .7s ease;}
#gl-panel{position:absolute;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:6px;text-align:right;}
#gl-pent{width:38px;height:38px;filter:drop-shadow(0 0 7px rgba(160,0,0,.55));}
#gl-pent-svg{width:100%;height:100%;transform-origin:50% 50%;display:block;}
#gl-l1,#gl-l2,#gl-l3{display:flex;justify-content:flex-end;min-height:1em;}
#gl-l3{display:none;}
#g-hud{position:absolute;inset:0;pointer-events:none;z-index:10;transition:opacity .5s;}
#g-top-right{position:absolute;right:14px;top:calc(12px + env(safe-area-inset-top));display:flex;flex-direction:column;align-items:flex-end;gap:6px;}
#g-counters{display:flex;gap:12px;font-size:13px;color:#ffd9d9;text-shadow:0 1px 3px #000;font-weight:600;}
#g-battery-wrap{display:flex;align-items:center;gap:6px;}
#g-battery-bar{width:96px;height:16px;border:1px solid #888;border-radius:3px;background:rgba(0,0,0,.45);position:relative;overflow:hidden;}
#g-battery-fill{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#3a8,#5c8);width:100%;transition:width .2s;}
#g-battery-text{font-size:11px;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap;}
#g-info{position:absolute;left:14px;top:calc(12px + env(safe-area-inset-top));font-size:11px;color:#cbb6dd;letter-spacing:.06em;text-shadow:0 1px 3px #000;}
#g-pause{position:absolute;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);pointer-events:auto;background:rgba(20,8,14,.6);border:1px solid #5a2020;color:#ffd9d9;width:40px;height:32px;border-radius:8px;cursor:pointer;font-size:14px;}
#g-reticle{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:26px;height:26px;}
#g-reticle i{position:absolute;inset:0;border:2px solid rgba(255,255,255,.35);border-radius:50%;transition:border-color .15s,transform .15s;}
#g-reticle.ok i{border-color:#fff;animation:ret-pulse 1s ease-in-out infinite;}
#g-reticle.locked i{border-color:#ff3333;animation:ret-pulse .6s ease-in-out infinite;}
#g-reticle.progress i{border-color:#ffaa33;animation:ret-pulse .5s ease-in-out infinite;}
@keyframes ret-pulse{0%,100%{transform:scale(1);}50%{transform:scale(1.25);}}
#g-hint{position:absolute;left:50%;top:calc(50% + 26px);transform:translateX(-50%);font-size:12px;color:#ffd9d9;text-shadow:0 1px 3px #000;}
#g-stick{position:absolute;left:20px;bottom:calc(60px + env(safe-area-inset-bottom));width:110px;height:110px;border-radius:46% 54% 52% 48%/50% 46% 54% 50%;background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.28);pointer-events:auto;touch-action:none;box-shadow:inset 0 0 12px rgba(0,0,0,.6);transform:rotate(-2deg);}
#g-stick i{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:52% 48% 50% 50%/48% 52% 46% 54%;background:rgba(255,255,255,.22);border:2px solid rgba(255,255,255,.35);}
#g-btns{position:absolute;right:16px;bottom:calc(60px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;pointer-events:auto;}
#g-btns button{position:relative;width:56px;height:56px;border-radius:48% 52% 50% 50%/52% 48% 54% 46%;background:rgba(20,8,14,.55);border:2px solid rgba(255,120,120,.5);color:#ffd9d9;font-size:20px;cursor:pointer;transition:transform .15s,background .2s;box-shadow:inset 0 0 10px rgba(0,0,0,.6),0 0 6px rgba(255,60,60,.25);overflow:hidden;}
#g-btns button:nth-child(odd){transform:rotate(2deg);}
#g-btns button:nth-child(even){transform:rotate(-2deg);}
#g-btns button.on{background:rgba(255,200,120,.3);border-color:#ffd9d9;}
#g-burst-bar{position:absolute;left:4px;right:4px;bottom:4px;height:5px;background:rgba(0,0,0,.6);border-radius:3px;overflow:hidden;}
#g-burst-bar i{display:block;height:100%;width:100%;background:#ffd27a;}
#g-toast{position:absolute;left:50%;bottom:calc(150px + env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(20,8,14,.85);border:1px solid #5a2020;color:#ffd9d9;padding:8px 16px;border-radius:8px;font-size:13px;opacity:0;transition:opacity .3s;max-width:80vw;text-align:center;}
#g-toast.show{opacity:1;}
#g-vign{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 40%,rgba(120,0,0,.6) 100%);opacity:0;transition:opacity .3s;}
#g-flashfx{position:absolute;inset:0;pointer-events:none;background:rgba(255,255,255,.5);opacity:0;transition:opacity .12s;}
#g-blur{position:absolute;inset:0;pointer-events:none;backdrop-filter:blur(3px);opacity:0;transition:opacity .3s;}
#g-pausepanel,#g-results{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.5);z-index:20;}
#g-pausepanel.show,#g-results.show{display:flex;}
.pp-box{background:rgba(20,8,14,.92);border:1px solid #5a2020;border-radius:12px;padding:24px;max-width:340px;width:86%;text-align:center;color:#ffd9d9;}
.pp-title{font-size:20px;letter-spacing:.2em;margin-bottom:14px;color:#ff6b6b;}
.pp-info{font-size:13px;line-height:1.7;margin-bottom:18px;color:#cbb6dd;}
.pp-btn{display:block;width:100%;margin:8px 0;padding:12px;background:rgba(255,40,40,.15);border:1px solid #a03030;color:#fff;border-radius:8px;cursor:pointer;font-family:inherit;}
.pp-btn.ghost{background:transparent;border-color:#555;color:#bbb;}
#g-death{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:transparent;z-index:30;}
#g-death.show{display:flex;}
#g-goodnight-wrap{width:min(56vw,420px);animation:gn-in 1s ease both;z-index:2;}
#g-goodnight{width:100%;height:auto;object-fit:contain;filter:drop-shadow(0 0 30px rgba(0,0,0,.95));}
#g-death-fade{position:absolute;inset:0;background:#000;opacity:0;transition:opacity 1.5s ease;z-index:3;}
@keyframes gn-in{0%{opacity:0;transform:scale(.9);}100%{opacity:1;transform:scale(1);}}
`;
