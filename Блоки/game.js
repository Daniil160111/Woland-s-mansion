// Блоки/game.js · v8 «Полная симуляция» (game1 удалён — всё в этом файле)
// Woland's Mansion · HTML Gaming 2026
// ============================================================================
// СЮЖЕТ (полный, по ТЗ):
//   Лес → Особняк в лесу, 3 этажа + балкон + улица + ресторан + туалеты + холл.
//   23 номера: 14 на ключ + 15-я дверь (балкон, требует 14 открытых дверей);
//   Ресторан, Улица, Балкон и Туалеты всегда открыты.
//   Сюжет: спавн в холле → 60с музыка «Начало» → страшный шум + Воланд спавнится далеко
//   (100% 1-кадровый скример) → собрать 14 ключей → балкон → ключ выхода → улица → EXIT.
//   После балкона Воланд исчезает. Сценарий НЕ требует 4 этажа.
//   Смерть ТОЛЬКО от касания: падение на пол (не сквозь), ч/б, slow 50%, HUD 0.5с,
//   Good night! в центре 1с, затемнение за 1.5с до конца lose_theme → результаты (звук гаснет).
//   Пауза: slow 50% + ч/б + музыка 50%; при выходе восстанавливается.
//   Фонарь: directional beam + cone + dust + shadows; 180 т/с полная, 1.5 т/с first second
//   then 1 т/с, >120с нагрев +0.05 т/с/с до +1 и ~70% яркости, ~45s recovery off,
//   frequent toggling drains faster; flash hold 10s / 20s recharge blinds Voland.
//   Voland: wanders randomly, occasional screamers that scare but don't harm,
//   2% more predictable per key collected, fears direct beam, mirrors (instant vanish;
//   cracks after 2 rapid uses within 20s, never repairs; rare 10+ uses safe).
//   No character voice. Screamer sounds 8-15s, thunder 30-50s. No pre-spawn screamers.
//   Physics: furniture weight/friction/push/tip, door/camera animations, 3D vibration,
//   spatial sound with reverb, wind only from windows/exit,
//   ambient amb_music_1..4 with 1-2 min gap.
//   Chase mutes other scary sounds/music 0% then resets.
//   Chace ends only after two corners + last-corner check.
//   Difficulty scales up to +30% with doors opened.
//   UI: joystick, pause, flashlight, crouch, run, action/interact, smooth dialog.
//   4th-floor final act REMOVED - game ends at balcony exit.

'use strict';

/* === CORE START === (чистая логика, без Babylon/DOM — тестируется headless) */
const CORE = (() => {
'use strict';

const T = 4.5;            // размер тайла
const FH = 11.25;         // высота этажа (1.5× от 7.5)
const WH = 8.1;           // высота потолка комнаты (1.5× от 5.4)
const IX_MIN = -14, IX_MAX = 12, IZ_MIN = -9, IZ_MAX = 9;
const INTRO_T = 60;
const BAT_MAX = 180;      // полная батарейка на 180 т/с
const FLASH_HOLD_MAX = 10, FLASH_RECHARGE = 20;
const TAU = Math.PI * 2;
const clamp = (v,a,b)=> v<a?a:v>b?b:v;
const lerp = (a,b,t)=> a+(b-a)*t;
const dist2 = (ax,az,bx,bz)=> Math.hypot(ax-bx,az-bz);
const tileKey = (f,ix,iz)=> f+':'+ix+':'+iz;
const tx = ix => ix*T, tz = iz => iz*T;
const toIX = x => Math.round(x/T), toIZ = z => Math.round(z/T);
function mulberry32(s){let x=(s>>>0)||1;return()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x>>>5;x>>>=0;return (x>>>0)/4294967296;}}
function rnd(r,a,b){return a+r()*(b-a);}
function rndI(r,a,b){return Math.floor(a+r()*(b-a+1));}
function pick(r,a){return a[Math.floor(r()*a.length)];}
function shuffle(r,a){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));const t=a[i];a[i]=a[j];a[j]=t;}return a;}

const DIFFS = {
  easy:     {label:'ЛЁГКИЙ',           spd:.72, chase:3.6, scare:.55, see:20, hear:.70, stun:[3.0,5.0]},
  normal:   {label:'НОРМАЛЬНЫЙ',       spd:1.00, chase:4.5, scare:1.00, see:24, hear:1.00, stun:[2.5,4.0]},
  hard:     {label:'СЛОЖНЫЙ',          spd:1.18, chase:5.2, scare:1.35, see:28, hear:1.25, stun:[2.0,3.5]},
  veryhard: {label:'ОЧЕНЬ СЛОЖНЫЙ',    spd:1.35, chase:6.0, scare:1.70, see:32, hear:1.50, stun:[2.0,3.0]},
  secret:   {label:'???',              spd:1.55, chase:6.8, scare:2.10, see:36, hear:1.80, stun:[1.8,2.6]}
};

const SLOT_X = [-9,-3,3,9];       // в тайлах → x = -40.5,-13.5,13.5,40.5
const LAYOUT = [
  {f:0, north:[101,102,103,104], south:[105,106,107,108]},
  {f:1, north:[201,202,203,204], south:[205,206,207,208]},
  {f:2, north:[301,302,303,304], south:[305,306,307,null]}
];
const LUX = new Set([104,105,108,201,204,206,208,301,304,307]);

let S = null;
let onEvent = ()=>{};
const emit = (type, data)=>{ try{ onEvent(type, data||{}); }catch(e){} };

/* ---------------- нижний слой: сетка, коллизии, обзор, A* ---------------- */
function tileAt(f,ix,iz){
  if(ix<IX_MIN||ix>IX_MAX||iz<IZ_MIN||iz>IZ_MAX||f<0||f>3) return null;
  return S.grid[f] ? (S.grid[f][tileKey(f,ix,iz)]||null) : null;
}
function isSolid(t){ return !t || t.type==='wall' || (t.door && !t.door.open); }
function solidForAI(t){ return !t || t.type==='wall' || (t.door && t.door.sealed); }
function floorOfY(y){ return clamp(Math.floor((y+.01)/FH),0,3); }

function cellRect(ix,iz){ return {x:tx(ix), z:tz(iz), hx:T/2, hz:T/2}; }

// точная коллизия круга по тайлам (стены + закрытые двери)
function collideCircle(x,z,r,y){
  const f = floorOfY(y);
  for(let it=0; it<3; it++){
    let changed=false;
    const cix=toIX(x), ciz=toIZ(z);
    for(let ix=cix-1; ix<=cix+1; ix++) for(let iz=ciz-1; iz<=ciz+1; iz++){
      const t=tileAt(f,ix,iz);
      if(!isSolid(t)) continue;
      const q=cellRect(ix,iz), dx=x-q.x, dz=z-q.z;
      const ox=q.hx+r-Math.abs(dx), oz=q.hz+r-Math.abs(dz);
      if(ox>0 && oz>0){
        if(ox<oz) x=q.x+Math.sign(dx||1)*(q.hx+r);
        else z=q.z+Math.sign(dz||1)*(q.hz+r);
        changed=true;
      }
    }
    if(!changed) break;
  }
  return [x,z];
}

// обзор по тайлам (DDA, шаг 0.6 тайла)
function hasLOS(f,ax,az,bx,bz){
  if(f==null) f=floorOfY(S.pl.y);
  const d=dist2(ax,az,bx,bz);
  const n=Math.max(2,Math.ceil(d/(T*.45)));
  for(let i=1;i<n;i++){
    const k=i/n, x=lerp(ax,bx,k), z=lerp(az,bz,k);
    if(isSolid(tileAt(f,toIX(x),toIZ(z)))) return false;
  }
  return true;
}

function neighbors(f,ix,iz,forAI){
  const out=[];
  const test=(fx,a,b)=>{
    const t=tileAt(fx,a,b);
    if(!t) return;
    if(forAI ? solidForAI(t) : isSolid(t)) return;
    out.push({f:fx,ix:a,iz:b,t});
  };
  test(f,ix-1,iz); test(f,ix+1,iz); test(f,ix,iz-1); test(f,ix,iz+1);
  // лестницы между этажами: ix -14..-12, iz -1..0
  if(ix>=-14&&ix<=-12&&iz>=-1&&iz<=0){
    const cur=tileAt(f,ix,iz);
    if(cur && (cur.type==='stair'||cur.type==='floor')){
      if(f<2) test(f+1,ix,iz);
      if(f>0&&f!==3) test(f-1,ix,iz);
    }
  }
  return out;
}

// A* по тайлам; doorPenalty позволяет ИИ открывать двери
function findPath(f0,ix0,iz0,f1,ix1,iz1,forAI){
  const start=tileKey(f0,ix0,iz0), goal=tileKey(f1,ix1,iz1);
  if(start===goal) return [{f:f0,ix:ix0,iz:iz0}];
  const open=[{k:start,f:f0,ix:ix0,iz:iz0,g:0,h:Math.abs(ix0-ix1)+Math.abs(iz0-iz1)+Math.abs(f0-f1)*6}];
  const came=new Map(), gs=new Map([[start,0]]), closed=new Set();
  let iter=0;
  while(open.length && iter++<1800){
    let bi=0; for(let i=1;i<open.length;i++) if(open[i].g+open[i].h<open[bi].g+open[bi].h) bi=i;
    const cur=open.splice(bi,1)[0];
    if(closed.has(cur.k)) continue;
    closed.add(cur.k);
    if(cur.k===goal){
      const path=[{f:cur.f,ix:cur.ix,iz:cur.iz}]; let k=cur.k;
      while(came.has(k)){ const p=came.get(k); path.push({f:p.f,ix:p.ix,iz:p.iz}); k=p.k; }
      return path.reverse();
    }
    for(const nb of neighbors(cur.f,cur.ix,cur.iz,forAI)){
      const nk=tileKey(nb.f,nb.ix,nb.iz);
      if(closed.has(nk)) continue;
      let cost=1 + (nb.t.type==='door' ? (forAI? (nb.t.door.open?.1:1.6) : 0) : 0)
                 + (nb.f!==cur.f ? 4 : 0);
      const ng=cur.g+cost;
      if(ng<(gs.get(nk)??1e9)){
        gs.set(nk,ng); came.set(nk,cur);
        open.push({k:nk,f:nb.f,ix:nb.ix,iz:nb.iz,g:ng,h:Math.abs(nb.ix-ix1)+Math.abs(nb.iz-iz1)+Math.abs(nb.f-f1)*6});
      }
    }
  }
  return null;
}

function reachableTiles(f0,ix0,iz0,forAI,closedDoorBlock){
  const start=tileKey(f0,ix0,iz0), seen=new Set([start]), q=[{f:f0,ix:ix0,iz:iz0}];
  while(q.length){
    const c=q.shift();
    for(const nb of neighbors(c.f,c.ix,c.iz,forAI)){
      const k=tileKey(nb.f,nb.ix,nb.iz);
      if(seen.has(k)) continue;
      if(closedDoorBlock && nb.t.type==='door' && !nb.t.door.open && !nb.t.door.unlocked) continue;
      seen.add(k); q.push({f:nb.f,ix:nb.ix,iz:nb.iz});
    }
  }
  return seen;
}

/* ---------------- генерация особняка ---------------- */
function carve(f,ix0,ix1,iz0,iz1,area){
  if(!S.grid[f]) S.grid[f]={};
  for(let ix=ix0; ix<=ix1; ix++) for(let iz=iz0; iz<=iz1; iz++){
    if(ix<IX_MIN||ix>IX_MAX||iz<IZ_MIN||iz>IZ_MAX) continue;
    S.grid[f][tileKey(f,ix,iz)]={f,ix,iz,type:'floor',area};
  }
}
function addDoor(f,ix,iz,opt){
  const d={id:'d'+S.doors.length, f,ix,iz, x:tx(ix), y:f*FH, z:tz(iz),
    rot: opt.rot!=null?opt.rot:0, keyId:opt.keyId||null,
    isExit:!!opt.isExit, isBalcony:!!opt.isBalcony,
    room:opt.room||null, area:opt.area||null,
    open:!!opt.open, unlocked:!!opt.unlocked, sealed:!!opt.sealed,
    angle:opt.open?1.5:0, target:opt.open?1.5:0, vel:0, chainStage:0, chainTimer:0, wall:null, mesh:null, leaf:null};
  const k=tileKey(f,ix,iz);
  let t=S.grid[f][k];
  if(!t){ t={f,ix,iz,type:'floor',area:opt.area||null}; S.grid[f][k]=t; }
  t.door=d;
  S.doors.push(d);
  return d;
}

// рёбра стен для рендера (объединяем непрерывные отрезки по длине)
function buildWallEdges(){
  S.wallEdges=[];
  for(let f=0; f<4; f++){
    if(!S.grid[f]) continue;
    const seen=new Set();
    for(const k in S.grid[f]){
      const t=S.grid[f][k]; if(t.type==='wall') continue;
      const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
      for(const[dx,dz]of dirs){
        const nb=tileAt(f,t.ix+dx,t.iz+dz);
        if(nb && nb.type!=='wall') continue;
        const ek=[f,t.ix+dx,t.iz+dz,dx,dz].join(':');
        if(seen.has(ek)) continue;
        seen.add(ek);
        const alongX=dz!==0;
        const stepX=alongX?1:0, stepZ=alongX?0:1;
        const valid=(ix,iz)=>{
          const nt=tileAt(f,ix,iz); if(!nt||nt.type==='wall') return false;
          const nnb=tileAt(f,ix+dx,iz+dz); return !nnb||nnb.type==='wall';
        };
        let back=0;
        while(valid(t.ix-stepX*(back+1),t.iz-stepZ*(back+1))) back++;
        const sx=t.ix-stepX*back, sz=t.iz-stepZ*back;
        let len=1;
        while(len<24 && valid(sx+stepX*len,sz+stepZ*len)) len++;
        for(let i=0;i<len;i++) seen.add([f,sx+dx+i*stepX,sz+dz+i*stepZ,dx,dz].join(':'));
        S.wallEdges.push({
          f, len, alongX, dx, dz,
          x: alongX ? tx(sx)+(len-1)*T/2 : tx(sx)+dx*T/2,
          z: alongX ? tz(sz)+dz*T/2 : tz(sz)+(len-1)*T/2
        });
      }
    }
  }
  // удаляем дублирующиеся壁edges, проходящие через одни и те же двери
  const unique=new Set();
  const filtered=[];
  for(const e of S.wallEdges){
    const key=[e.f,e.len,e.alongX,e.dx,e.dz,e.x.toFixed(2),e.z.toFixed(2)].join(':');
    if(!unique.has(key)){
      unique.add(key);
      filtered.push(e);
    }
  }
  S.wallEdges=filtered;
}

/* ---------------- ключи, контейнеры,loot ---------------- */
function makeContainer(x,z,y,area,kind){
  const c={id:'c'+S.containers.length,x,z,y,kind:kind||pick(S.rng,['wardrobe','nightstand','vase','box','chest']),
    opened:false,content:null,area,mesh:null,openT:0};
  S.containers.push(c);
  return c;
}
function scatterContainers(){
  for(const r of S.rooms){
    const y=r.f*FH;
    const pts=[[r.x-5.5,r.z-5],[r.x+5.5,r.z+5],[r.x-5.5,r.z+5.5],[r.x+5.5,r.z-5.5]];
    shuffle(S.rng,pts);
    const n=r.lux?3:2;
    for(let i=0;i<n;i++){
      const c=makeContainer(pts[i][0],pts[i][1],y,r,'container');
      r.containers.push(c);
    }
  }
  for(const c of S.commons){
    if(c.name==='') continue;
    const y=c.f*FH, n=c.name==='Ресторан'?4:(c.name==='Улица'?4:2);
    const rx=Math.max(1.5,Math.min(9,(c.w||8)/2-2.2));
    const rz=Math.max(1.5,Math.min(6,(c.d||9)/2-2.2));
    for(let i=0;i<n;i++){
      const x=c.x+rnd(S.rng,-rx,rx);
      const z=c.z+rnd(S.rng,-rz,rz);
      const cc=makeContainer(x,z,y,c,c.name);
      c.containers=c.containers||[];
      c.containers.push(cc);
    }
  }
}

// генерация ключей с 100% гарантией проходимости
function genLocksKeys(){
  const r=S.rng;
  const rooms=shuffle(r,S.rooms.slice());
  for(let i=0;i<rooms.length;i++) rooms[i].locked = i<14;
  // 14 запертых, остальные 9 — открытые или наглухо
  for(let i=14;i<rooms.length;i++){
    const t=r();
    rooms[i].sealed = t<.55;
    rooms[i].open = !rooms[i].sealed;
    rooms[i].door.sealed=rooms[i].sealed;
    rooms[i].door.unlocked=rooms[i].open;
    rooms[i].door.open=rooms[i].open;
    rooms[i].door.target=rooms[i].open?1.5:0;
  }
  for(const d of S.doors) if(d.room&&d.room.locked) d.unlocked=false;

  // Базовый пул ключей: только из Общих зон (ресторан, улица, туалеты выносятся в applyKeyBias)
  const reach=[];
  const addArea=a=>{
    if(!a) return;
    if(a.containers) for(const c of a.containers) if(!reach.includes(c)) reach.push(c);
    if(a.name==='Туалет'){ for(const c of S.containers) if(c.area===a && !reach.includes(c)) reach.push(c); }
  };
  for(const c of S.commons) if(c.name!=='Балкон'&&c.name!=='') addArea(c);
  for(const rm of S.rooms) if(rm.open) addArea(rm);

  // Для каждого запертого номера — ключ в ДОСТУПНОЙ зоне, никогда в самой комнате
  const ordered=shuffle(r,S.rooms.filter(rm=>rm.locked).slice());
  for(const rm of ordered){
    let pool=reach.filter(c=>c.area!==rm && !c.content && c.area.name!=='Ресторан'&&c.area.name!=='Улица'&&c.area.name!=='Туалет');
    if(!pool.length) pool=reach.filter(c=>c.area!==rm && !c.content);
    if(!pool.length) pool=reach.filter(c=>c.area!==rm);
    if(!pool.length) return false;
    const c=pool[Math.floor(r()*pool.length)];
    c.content={type:'key',keyId:rm.id};
    addArea(rm); // после получения ключа комната становится доступной
  }
  applyKeyBias(r);

  // на балконе — ключ выхода (15-я дверь)
  const balc=S.commons.find(c=>c.name==='Балкон');
  const bKey={id:'pk_exit',kind:'key',keyId:'exit',x:balc.x,z:balc.z,y:2*FH+1.15,restY:2*FH+1.15,
    vx:0,vy:0,vz:0,t:r()*TAU,taken:false,rest:true,mesh:null};
  S.pickups.push(bKey);
  return true;
}
function applyKeyBias(r){
  // перераспределение части ключей в Ресторан/Улицу (30%) и Туалет (10%)
  const keys=S.containers.filter(c=>c.content&&c.content.type==='key'&&c.area!=='Балкон');
  const special=S.containers.filter(c=>c.area && (c.area.name==='Ресторан'||c.area.name==='Улица') && !c.content);
  const toi=S.containers.filter(c=>c.area && c.area.name==='Туалет' && !c.content);
  for(const kc of keys){
    const roll=r();
    if(roll<.30 && special.length){
      const si=Math.floor(r()*special.length), dest=special.splice(si,1)[0];
      dest.content=kc.content; kc.content=null;
    }else if(roll<.40 && toi.length){
      const ti=Math.floor(r()*toi.length), dest=toi.splice(ti,1)[0];
      dest.content=kc.content; kc.content=null;
    }
  }
}

// Генерация лут-контейнеров
function genLoot(){
  const r=S.rng;
  for(const c of S.containers){
    if(c.content) continue;
    const roll=r();
    if(roll<.25) c.content={type:'nothing'};
    else if(roll<.65) c.content={type:'coin',amount:rndI(r,10,75)};
    else if(roll<.90) c.content={type:'coin',amount:rndI(r,76,150)};
    else c.content={type:'battery'};
  }
  // 5 записок на столах
  const noteTexts=[
    'Записка I: «Он выходит через минуту. Свет в глазаслепит его.»',
    'Записка II: «Зеркало изгоняет него — но не злоупотребляй.»',
    'Записка III: «На корточках он не слышит шагов.»',
    'Записка IV: «Пять дверей, пять ключей... балкон таит ключ выше.»',
    'Записка V: «Не беги без нужды. Сердце не выдержит погони.»'
  ];
  const tables=S.rooms.filter(rm=>rm.open||rm.locked);
  for(let i=0;i<5;i++){
    const rm=tables[Math.floor(r()*tables.length)];
    const n={id:'note'+i,kind:'note',noteIndex:i+1,text:noteTexts[i],
      x:rm.x+rnd(r,-4,4),y:rm.f*FH+1.05,z:rm.z+rnd(r,-4,4),restY:rm.f*FH+1.05,
      vx:0,vy:0,vz:0,t:r()*TAU,taken:false,rest:true,mesh:null};
    S.notes.push(n); S.pickups.push(n);
  }
  // 6 рисунков из фонов меню
  for(let i=0;i<6;i++){
    const rm=S.rooms[Math.floor(r()*S.rooms.length)];
    const d={id:'draw'+i,idx:rndI(r,1,20),x:rm.x+(r()<.5?-rm.w/2+.6:rm.w/2-.6),
      y:rm.f*FH+2.6,z:rm.z+rnd(r,-4,4),taken:false,mesh:null,frame:null};
    S.drawings.push(d);
  }
  // Зеркала
  makeMirror(-13.5,-40.5,0,0);
  makeMirror(40.5,13.5,FH,Math.PI/2);
  makeMirror(-40.5,-40.5,2*FH,0);
}
function makeMirror(x,z,y,rot){
  S.mirrors.push({x,z,y,rot,stress:0,cracked:false,broken:false,breaks:0,lastUse:-999,mesh:null});
}

/* ---------------- Воланд: ИИ ---------------- */
function volandFarSpawn(){
  const p=S.pl, r=S.rng;
  let best=null, bd=-1;
  const reach=reachableTiles(0,toIX(p.x),toIZ(p.z),true,false);
  for(const k of reach){
    const [f,ix,iz]=k.split(':').map(Number);
    if(f!==floorOfY(p.y)) continue;
    const d=dist2(tx(ix),tz(iz),p.x,p.z);
    if(d>bd){bd=d;best={f,ix,iz,x:tx(ix),z:tz(iz)};}
  }
  if(!best){ const rm=S.rooms[rndI(r,0,S.rooms.length-1)]; best={f:rm.f,x:rm.x,z:rm.z}; }
  const v=S.vol;
  v.x=best.x; v.y=best.f*FH; v.z=best.z; v.state="patrol"; v.active=true;
  v.target=null; v.path=[]; v.probes=[]; v.lastSeen=null; v.vanishCd=6; v.stuckT=0;
  v.scareT=rnd(r,11,20)/S.D.scare;
  v.root&&v.root.setEnabled&&v.root.setEnabled(true);
  emit('volandSpawn',{x:v.x,y:v.y,z:v.z});
  emit('sfx',{id:'voland_scream'}); emit('scareFlash',{full:true});
}

// Воланд слышит шаги/двери/loot (НЕ crouch)
function volandHear(x,z,power){
  const v=S.vol;
  if(!v.active||v.state==='chase'||v.stun>0) return;
  if(dist2(v.x,v.z,x,z)<18*power*S.D.hear) v.target={x,z};
}

// ОСлепление лучом включённого фонаря
function canBlindVoland(){
  const p=S.pl,v=S.vol;
  if(!p.flash||p.bat<=0||p.heat>=.7||p.flashHold>0) return false;
  const d=dist2(v.x,v.z,p.x,p.z);
  if(d>22 || floorOfY(v.y)!==floorOfY(p.y)) return false;
  if(!hasLOS(floorOfY(p.y),p.x,p.z,v.x,v.z)) return false;
  const fx=Math.sin(p.yaw+p.sway.x), fz=Math.cos(p.yaw+p.sway.x);
  return (fx*(v.x-p.x)+fz*(v.z-p.z))/(d||1)>.80;
}

// Предиктивность Воланда: с каждым ключом на 2% ближе маршруты
function updateVolandPredictability(){
  if(!S.vol.active) return;
  // Коэффициент предсказуемости: 1.0 - 0.02 * p.keys
  const predFactor = 1 - 0.02 * Math.max(0, S.pl.keys);
  // Применяем к вероятностям поиска путей
  // Это влияет на то, насколькоdirectly Воланд идет к игроку
  S.vol.pathPredFactor = predFactor;
}

// Основной ИИ Воланда
function updateVoland(dt){
  const v=S.vol,p=S.pl,S2=S;
  if(!v.active || S2.stage!=='explore') return;
  if(v.stun>0){ v.stun-=dt; volandUnstick(dt); return; }
  if(v.vanishCd>0) v.vanishCd-=dt;
  const d=dist2(v.x,v.z,p.x,p.z);
  const sameFloor=Math.abs(v.y-p.y)<3;
  const see=sameFloor && d<S.D.see && hasLOS(floorOfY(p.y),v.x,v.z,p.x,p.z);

  // Обновляем предсказательность
  updateVolandPredictability();

  if(v.state==='chase'){
    const spd=S.D.chase*(1+.3*(p.doors/14));
    v.repathT=(v.repathT||0)-dt;
    if(see){
      v.lastSeen={x:p.x,z:p.z,y:p.y};
      const fx=Math.sin(p.yaw), fz=Math.cos(p.yaw);
      v.probes=[{x:p.x+fx*T*2,z:p.z+fz*T*2},{x:p.x+fx*T*4+fz*T*2,z:p.z+fz*T*4-fx*T*2}];
      v.wait=0;
      const goal=tileKey(floorOfY(p.y),toIX(p.x),toIZ(p.z));
      if(v.repathT<=0||v.pathGoal!==goal||!v.path||v.pi>=v.path.length){
        v.repathT=.45; v.pathGoal=goal;
        v.path=findPath(floorOfY(v.y),toIX(v.x),toIZ(v.z),floorOfY(p.y),toIX(p.x),toIZ(p.z),true);
        v.pi=0;
      }
    }else if((!v.path||v.pi>=v.path.length) && v.probes.length){
      const pr=v.probes.shift();
      v.path=findPath(floorOfY(v.y),toIX(v.x),toIZ(v.z),floorOfY(p.y),toIX(pr.x),toIZ(pr.z),true);
      v.repathT=.45; v.pi=0;
    }
    // Движение по пути
    if(v.path&&v.pi<v.path.length){
      const node=v.path[v.pi];
      const nx=tx(node.ix), nz=tz(node.iz);
      const dx=nx-v.x, dz=nz-v.z, dd=Math.hypot(dx,dz)||1;
      if(dd<.7){ v.pi++; }
      else{
        v.yaw=Math.atan2(dx,dz);
        const [cx,cz]=collideCircle(v.x+dx/d*spd*dt,v.z+dz/d*spd*dt,.42,v.y);
        v.x=cx; v.z=cz;
      }
    }
    if(d<.95 && sameFloor){ killPlayer('voland'); return; }
    addStress(14*dt);
  }else{
    // Патруль: чаще быть рядом с игроком при наличии ключей
    const nearDist = 22 - 0.5 * p.keys; // чем больше ключей, тем ближе
    if(!v.target || dist2(v.target.x,v.target.z,v.x,v.z)<2.5){
      const near=rnd(S.rng)<(.32+.3*(p.doors/14));
      if(near) v.target={x:p.x+rnd(S.rng,-nearDist,nearDist),z:p.z+rnd(S.rng,-nearDist,nearDist)};
      else { const rm=pick(S.rng,S.rooms.concat(S.commons)); v.target={x:rm.x,z:rm.z}; }
      v.path=findPath(floorOfY(v.y),toIX(v.x),toIZ(v.z),floorOfY(v.target.y||p.y),toIX(v.target.x),toIZ(v.target.z),true);
      v.pi=0;
    }
    followPath(dt,2.3*S.D.spd*(1+.3*(p.doors/14)),true);
    if(see && v.vanishCd<=0) startChase();
    if(sameFloor && d<7 && v.vanishCd<=0){
      const fx=Math.sin(p.yaw), fz=Math.cos(p.yaw), dd=d||1;
      if((fx*(v.x-p.x)+fz*(v.z-p.z))/dd<-.6){ v.followT+=dt; if(v.followT>1.5){v.followT=0;doScare('behind');} }
      else v.followT=0;
    }
    v.scareT-=dt;
    if(v.scareT<=0 && d>9 && v.vanishCd<=0 && !v.scareKind){
      v.scareT=rnd(S.rng,11,20)/S.D.scare;
      doScare();
    }
    if(sameFloor && d<.95){ killPlayer('voland'); return; }
  }
  v.root&&v.root.position&&v.root.position.set(v.x,v.y,v.z);
  volandUnstick(dt);
}
function followPath(dt,spd,forAI){
  const v=S.vol;
  if(!v.path||v.pi>=v.path.length) return true;
  const node=v.path[v.pi];
  const nx=tx(node.ix), nz=tz(node.iz);
  // открываем дверь на пути
  const t=tileAt(node.f,node.ix,node.iz);
  if(t&&t.door&&!t.door.open&&!t.door.sealed){
    t.door.open=true; t.door.target=1.5;
    emit('sfx3d',{id:'door_open_1',x:t.door.x,y:t.door.y+1,z:t.door.z});
    emit('noise',{x:t.door.x,z:t.door.z,power:.6});
    v.nearDoor=t.door;
  }
  if(v.nearDoor && dist2(v.nearDoor.x,v.nearDoor.z,v.x,v.z)>4.5 && !v.scareKind){
    const d=v.nearDoor; d.open=false; d.target=0;
    emit('sfx3d',{id:'door_close_1',x:d.x,y:d.y+1,z:d.z});
    v.nearDoor=null;
  }
  const dx=nx-v.x, dz=nz-v.z, d=Math.hypot(dx,dz);
  if(d<.7){ v.pi++; return v.pi>=v.path.length; }
  v.yaw=Math.atan2(dx,dz);
  const [cx,cz]=collideCircle(v.x+dx/d*spd*dt,v.z+dz/d*spd*dt,.42,v.y);
  v.x=cx; v.z=cz;
  v.y=groundHeight(v.x,v,z,v.y);
  return false;
}
function updateScare(dt){
  const v=S.vol,p=S.pl;
  if(!v.scareKind) return;
  v.scareLife-=dt;
  if(v.scareKind==='dash'){ v.x+=v.dashX*17*dt; v.z+=v.dashZ*17*dt; v.root&&v.root.position&&v.root.position.set(v.x,v.y,v.z); }
  if((v.scareKind==='behind'||v.scareKind==='door') && v.scareLife>0){
    const fx=Math.sin(p.yaw), fz=Math.cos(p.yaw), d=dist2(v.x,v.z,p.x,p.z)||1;
    if((fx*(v.x-p.x)+fz*(v.z-p.z))/d>.45){ v.scareKind=null; volVanish(true); return; }
  }
  if(v.scareLife<=0){ v.scareKind=null; volVanish(false); }
}
function volVanish(scream){
  if(scream) emit('sfx',{id:'voland_scream'});
  volandFarSpawn();
  S.vol.scareT=rnd(S.rng,9,16)/S.D.scare;
  S.vol.followT=0;
  S.stats.scares++;
}
function startChase(){
  const v=S.vol;
  if(v.state==='chase'||S2.stage!=='explore') return;
  v.state='chase'; v.probes=[]; v.lastSeen={x:S.pl.x,z:S.pl.z,y:S.pl.y}; v.wait=0;
  S.stats.chases++;
  emit('chaseStart'); emit('sfx',{id:'voland_scream',volume:.7});
  addStress(30); emit('vibrate',{p:[40,30,80]});
}
function endChase(){
  const v=S.vol;
  if(v.state!=='chase') return;
  v.state="patrol"; v.target=null; v.path=[]; v.probes=[]; v.lastSeen=null;
  emit('chaseEnd');
}
function addStress(val){
  const p=S.pl, old=p.stress;
  p.stress=clamp(p.stress+val,0,100);
  if(val>10 && (old<70 || p.stress>70)){
    p.arrhythmia=Math.max(p.arrhythmia,rnd(S.rng,10,15));
    p.shake=1; p.hp=Math.min(p.hp,50);
    emit('sfx',{id:'heart_2',volume:clamp(p.stress/100,.4,1)});
  }
}
function doScare(kind){
  const p=S.pl, v=S.vol, r=S.rng;
  const fx=Math.sin(p.yaw), fz=Math.cos(p.yaw);
  kind=kind||pick(r,['behind','corner','door','dash']);
  if(kind==='behind'){ v.x=p.x-fx*3.2; v.z=p.z-fz*3.2; v.scareKind='behind'; v.scareLife=3.2; }
  else if(kind==='corner'){ v.x=p.x+fx*10+fz*4.5; v.z=p.z+fz*10-fx*4.5; v.scareKind='corner'; v.scareLife=1.6; }
  else if(kind==='door'){ v.x=p.x+fx*3.4; v.z=p.z+fz*3.4; v.scareKind='door'; v.scareLife=1.0; }
  else { v.x=p.x+fx*8-fz*6; v.z=p.z+fz*8+fx*6; v.scareKind='dash'; v.scareLife=.9; v.dashX=fz; v.dashZ=-fx; }
  v.y=p.y;
  const [cx,cz]=collideCircle(v.x,v.z,.4,v.y); v.x=cx; v.z=cz;
  v.root&&v.root.position&&v.root.position.set(v.x,v.y,v.z);
  emit('sfx3d',{id:pick(r,['scream_1','scream_2','scream_3','scream_4']),x:v.x,y:v.y+1,z:v.z});
  if(r()<.35) emit('sfx3d',{id:pick(r,['break_1','crash','fall']),x:p.x+rnd(r,-8,8),y:p.y+1,z:p.z+rnd(r,-8,8)});
  addStress(rnd(r,26,44)); p.shake=1; emit('flashScreen'); emit('vibrate',{p:[50,30,90]});
  S.stats.scares++;
  if(p.stress>70 && r()<.6) emit('halluc');
  const cand=S.props.filter(q=>!q.fallen && dist2(q.x,q.z,p.x,p.z)<12);
  if(cand.length && r()<.4) tipProp(pick(r,cand),r()<.5?1:-1);
}

/* ---------------- взаимодействие ---------------- */
function findInteract(){
  const p=S.pl;
  const fx=Math.sin(p.yaw+p.sway.x)*Math.cos(p.pitch), fz=Math.cos(p.yaw+p.sway.x)*Math.cos(p.pitch), fy=-Math.sin(p.pitch);
  const maxD=4.2;
  let best=null, bd=1e9;
  const test=(kind,ref,x,y,z,r)=>{
    const dx=x-p.x,dy=y-(p.y+p.eye),dz=z-p.z;
    const d=Math.hypot(dx,dy,dz);
    if(d>maxD+r) return;
    const dot=(dx*dx+dy*fy+dz*dz)/(d||1);
    if(dot<.72) return;
    const score=d-dot*1.5;
    if(score<bd){bd=score;best={kind,ref,x,y,z};}
  };
  for(const d of S.doors) test('door',d,d.x,d.y+1.8,d.z,1.6);
  for(const c of S.containers) if(!c.opened) test('container',c,c.x,c.y+1,c.z,1.0);
  for(const m of S.mirrors) if(!m.broken) test('mirror',m,m.x,m.y+1.5,m.z,1.0);
  for(const dr of S.drawings) if(!dr.taken) test('drawing',dr,dr.x,dr.y,dr.z,1.0);
  for(const pr of S.props) if(!pr.held&&!pr.fallen) test('prop',pr,pr.x,pr.y+pr.h/2,pr.z,pr.r);
  return best;
}
function interactState(it){
  if(!it) return 'idle';
  if(it.kind==='door'){
    const d=it.ref;
    if(d.sealed) return 'locked';
    if(d.isExit) return S.pl.exitKey ? 'ok' : 'locked';
    if(d.isBalcony) return S.pl.doors>=14 ? 'ok' : 'locked';
    if(d.open) return 'idle';
    return (d.unlocked||S.pl.keys>0)?'ok':'locked';
  }
  if(it.kind==='container') return it.ref.opened?'idle':'ok';
  if(it.kind==='mirror') return it.ref.broken?'locked':'ok';
  if(it.kind==='drawing') return 'ok';
  if(it.kind==='prop') return 'ok';
  return 'idle';
}
function burstLoot(c){
  const ct=c.content;
  if(!ct||ct.type==='nothing'){ emit('toast',{text:'Пусто'}); emit('sfx',{id:'keys_take'}); return; }
  if(ct.type==='key'){
    const k=makePickup('key',{keyId:ct.keyId,x:c.x,z:c.z,y:c.y+1.2,vx:rnd(S.rng,-1.4,1.4),vy:4.2,vz:rnd(S.rng,-1.4,1.4),rest:false});
    emit('toast',{text:'Ключ от номера '+ct.keyId}); emit('sfx',{id:'keys_take'});
    return;
  }
  if(ct.type==='battery'){
    makePickup('battery',{x:c.x,z:c.z,y:c.y+1.2,vx:rnd(S.rng,-1.4,1.4),vy:4,vz:rnd(S.rng,-1.4,1.4),rest:false});
    emit('toast',{text:'Батарея +50%'}); emit('sfx',{id:'keys_take'}); return;
  }
  // струя монет: по одной каждые 0.1 секунды
  const amount=ct.amount||10;
  const visual=clamp(Math.round(amount/10),3,12);
  const each=Math.floor(amount/visual);
  let rem=amount-each*visual, i=0;
  const iv=setInterval(()=>{
    if(S.state==='boot'||i>=visual){clearInterval(iv);return;}
    const val=each+(i===visual-1?rem:0);
    makePickup('coin',{amount:val,x:c.x+rnd(S.rng,-.3,.3),z:c.z+rnd(S.rng,-.3,.3),y:c.y+1.2,
      vx:rnd(S.rng,-2.4,2.4),vy:rnd(S.rng,3.5,5.2),vz:rnd(S.rng,-2.4,2.4),rest:false});
    emit('sfx',{id:'coin',volume:.45});
    i++;
  },100);
  S.timers=S.timers||[]; S.timers.push(iv);
}
function doInteract(){
  if(S.stage==='dialog'){ dialogAdvance(); return; }
  if(S.stage!=='explore') return;
  const it=findInteract(), p=S.pl;
  if(p.heldProp){
    const pr=p.heldProp;
    pr.held=false; pr.thrown=true; p.heldProp=null;
    const sy=p.yaw+p.sway.x, sp=p.pitch+p.sway.y, spd=13;
    S.projectiles.push({kind:'prop',x:p.x+Math.sin(sy)*1.1,y:p.y+p.eye-.25,z:p.z+Math.cos(sy)*1.1,
      vx:Math.sin(sy)*Math.cos(sp)*spd,vy:-Math.sin(sp)*spd+2.2,vz:Math.cos(sy)*Math.cos(sp)*spd,
      t:0,pr,mesh:null});
    emit('sfx',{id:'fall',volume:.8});
    return;
  }
  if(!it) return;
  if(it.kind==='door'){
    const d=it.ref;
    if(d.sealed){ emit('sfx3d',{id:'door_locked_'+rndI(S.rng,1,4),x:d.x,y:d.y+1,z:d.z}); emit('toast',{text:'Наглухо запечатано'}); return; }
    if(d.isExit){ exitDoorInteract(d); return; }
    if(d.isBalcony){
      if(p.doors<14){ emit('sfx3d',{id:'door_locked_'+rndI(S.rng,1,4),x:d.x,y:d.y+1,z:d.z}); emit('toast',{text:'Нужно открыть 14 дверей ('+p.doors+'/14)'}); return; }
      if(!d.open){ d.open=true; d.target=1.5; p.doors++; emit('sfx3d',{id:'door_open_1',x:d.x,y:d.y+1,z:d.z}); emit('toast',{text:'Балкон открыт! Ключ от выхода внутри.'}); }
      else{ d.open=false; d.target=0; emit('sfx3d',{id:'door_close_1',x:d.x,y:d.y+1,z:d.z}); }
      return;
    }
    if(d.open){ d.open=false; d.target=0; emit('sfx3d',{id:'door_close_'+rndI(S.rng,1,2),x:d.x,y:d.y+1,z:d.z}); emit('noise',{x:d.x,z:d.z,power:.6}); return; }
    if(!d.unlocked){
      if(p.keys>0){ p.keys--; d.unlocked=true; emit('sfx3d',{id:'lock_open',x:d.x,y:d.y+1,z:d.z}); }
      else{ emit('sfx3d',{id:'door_locked_'+rndI(S.rng,1,4),x:d.x,y:d.y+1,z:d.z}); emit('toast',{text:'Заперто. Нужен ключ.'}); return; }
    }
    d.open=true; d.target=1.5;
    if(d.room) p.doors++;
    emit('sfx3d',{id:'door_open_1',x:d.x,y:d.y+1,z:d.z});
    emit('noise',{x:d.x,z:d.z,power:.85});
    // Воланд может пойти на крик при открытии двери
    if(S.vol.active && S.vol.state!=='chase' && S.vol.vanishCd<=0 && S.rng()<.28*S.D.scare){
      const v=S.vol, fx=Math.sin(p.yaw), fz=Math.cos(p.yaw);
      v.x=p.x+fx*3.6; v.z=p.z+fz*3.6; v.y=p.y; v.scareKind='door'; v.scareLife=.95;
      v.root&&v.root.setEnabled&&v.root.setEnabled(true);
      emit('sfx3d',{id:pick(S.rng,['scream_1','scream_2']),x:v.x,y:v.y+1,z:v.z});
      addStress(25); emit('flashScreen'); S.stats.scares++;
    }
  }else if(it.kind==='container'){
    const c=it.ref; if(c.opened) return;
    c.opened=true; emit('sfx',{id:'keys_take'}); emit('noise',{x:c.x,z:c.z,power:.5});
    burstLoot(c);
  }else if(it.kind==='mirror'){
    const m=it.ref; if(m.broken) return;
    const v=S.vol, d=dist2(m.x,m.z,v.x,v.z);
    if(v.active && d<22 && hasLOS(floorOfY(m.y),m.x,m.z,v.x,v.z)){
      endChase(); volVanish(true); S.stats.mirrors++;
      const rapid=(S.time-m.lastUse)<20; m.lastUse=S.time;
      m.stress=rapid?m.stress+1:1;
      if(m.stress>=3 && !m.cracked){ m.cracked=true; emit('sfx3d',{id:'break_1',x:m.x,y:m.y+1,z:m.z}); emit('toast',{text:'Зеркало треснуло!'}); }
      if(m.cracked){ m.breaks++; if(m.breaks>=2){ m.broken=true; emit('sfx3d',{id:'break_1',x:m.x,y:m.y+1,z:m.z}); emit('toast',{text:'Зеркало разбилось'}); } }
      else emit('toast',{text:'Воланд увидел своё отражение и исчез'});
    }else{ emit('toast',{text:'В зеркале никого нет'}); emit('sfx',{id:'btn_click'}); }
  }else if(it.kind==='drawing'){
    const dr=it.ref; if(dr.taken) return;
    dr.taken=true; p.drawings++; S.meta.drawings++; emit('sfx',{id:'keys_take'}); emit('toast',{text:'+1 рисунок'}); emit('saveMeta');
  }else if(it.kind==='prop'){
    // Предмет можно только опрокинуть (в режиме исследования)
    tipProp(it.ref,S.rng()<.5?1:-1);
  }
  if(p.heldProp && it.kind!=='prop') { /* удерживание предмета */ }
}

/* ---------------- выходной дверь ---------------- */
function exitDoorInteract(d){
  const p=S.pl;
  if(!p.exitKey){ emit('sfx3d',{id:'door_locked_'+rndI(S.rng,1,4),x:d.x,y:d.y+1,z:d.z}); emit('toast',{text:'Нужен ключ от выхода'}); return; }
  if(d.chainStage===undefined) d.chainStage=0;
  if(d.chainStage===0){
    d.chainStage=1; emit('sfx3d',{id:'break_1',x:d.x,y:d.y+1.2,z:d.z});
    emit('toast',{text:'Цепь ломается... (1/3)',ms:1600});
    d.chainTimer=1.6;
  }else if(d.chainStage===1 && d.chainTimer<=0){
    d.chainStage=2; emit('sfx3d',{id:'crash',x:d.x,y:d.y+1.2,z:d.z});
    emit('toast',{text:'Цепь спадает... (2/3)',ms:1600});
    d.chainTimer=1.6;
  }else if(d.chainStage===2 && d.chainTimer<=0){
    d.chainStage=3; emit('sfx3d',{id:'lock_open',x:d.x,y:d.y+1.2,z:d.z});
    emit('toast',{text:'Замок щёлкнул! Нажми еще раз.',ms:2400});
  }else if(d.chainStage===3){
    emit('sfx3d',{id:'door_open_1',x:d.x,y:d.y+1,z:d.z});
    emit('win'); return;
  }else{
    emit('toast',{text:'Подожди...'});
  }
}

/* ---------------- 4 этаж: диалог и босс УБРАНО ---------------- */
/* Все функции boss/4th floor удалены - нет 4 этажа в этой спецификации */
/* Сценарий заканчивается при входе на балкон */

/* ----------------.dialog ---------------- */
function dialogAdvance(){
  const d=S.dialog;
  if(!d.active) return;
  emit('sfx',{id:d.idx%2?'hiss':'btn_click'});
  d.idx++;
  if(d.idx>=d.lines.length){
    d.active=false;
    // Победа после сбора всех ключей и выхода на балкон
    win();
  }else emit('dialogLine',{line:d.lines[d.idx]});
}
function win(){
  if(A.state!=='play')return;
  A.state='win';CORE.S.stage='win';
  try{localStorage.removeItem(SAVE_KEY);}catch(x){}
  stopAllGameAudio();
  snd('key_exit_take_1');
  A.ui.hud.style.display='none';
  A.ui.stage.classList.add('white');
  setTimeout(()=>showResults(true),1800);
}

/* ---------------- тик ---------------- */
function update(dt){
  if(!S || S.paused) return;
  dt=clamp(dt,0,.05);
  S.time+=dt;
  for(const d of S.doors){ d.angle=lerp(d.angle,d.target,clamp(dt*6,0,1)); if(d.chainTimer>0) d.chainTimer=Math.max(0,d.chainTimer-dt); }
  if(S.stage==='explore'){
    S.intro.t+=dt;
    if(!S.vol.active && S.intro.t>=INTRO_T && !S.pl.exitKey && S.intro.done===false){
      S.intro.done=true;
      emit('introEnd');
      volandFarSpawn();
      emit('toast',{text:'Что-то проснулось в особняке...',ms:4000});
    }
    updatePlayer(dt); updateVoland(dt);
    // страшные звуки 8–15с и гром 30–50с (не во время погони)
    if(S.vol.state!=='chase' && S.stage==='explore'){
      S.scaryT-=dt; if(S.scaryT<=0){ S.scaryT=rnd(S.rng,8,15);
        emit('sfx3d',{id:'scary_'+rndI(S.rng,1,16),x:S.pl.x+rnd(S.rng,-14,14),y:S.pl.y+1,z:S.pl.z+rnd(S.rng,-14,14),volume:rnd(S.rng,.25,.55)}); }
      S.thunderT-=dt; if(S.thunderT<=0){ S.thunderT=rnd(S.rng,30,50); emit('sfx',{id:'storm_'+rndI(S.rng,1,9),volume:rnd(S.rng,.3,.6)}); }
    }
  }
  // сердце: только при волнении/испуге
  S.heartsT-=dt;
  if(S.heartsT<=0){
    if(S.pl.stress>35 || S.pl.arrhythmia>0){
      S.heartsT=60/clamp(68+S.pl.stress*1.35+(S.pl.arrhythmia>0?28:0),60,210);
      emit('sfx',{id:S.pl.stress>70?'heart_2':'heart_1',volume:clamp(S.pl.stress/100,.22,.95)});
    } else S.heartsT=.5;
  }
}
function killPlayer(cause){
  if(S.stage==='dying'||S.stage==='win') return;
  S.stage='dying'; S.stats.deaths++;
  emit('death',{cause});
}

/* === CORE END === */
return {
  DIFFS, T, FH, WH, BAT_MAX, INTRO_T, FLASH_HOLD_MAX, FLASH_RECHARGE,
  IX_MIN, IX_MAX, IZ_MIN, IZ_MAX,
  init, update, collideCircle, hasLOS, findPath, reachableTiles, tileAt, floorOfY, groundHeight,
  findInteract, interactState, doInteract, setFlash, addStress, endChase, startChase,
  simulateSolvability, volandFarSpawn, volandHear, damageBoss, dialogAdvance, burstLoot, tipProp,
  get S(){return S;}, setEventHandler(fn){onEvent=fn;}
};
})();
/* === CORE END === *//* ================= BABYLON: ГРАФИКА, ТЕКСТУРЫ, ОСОБНЯК, СВЕТ ================= */
const R = (() => {
'use strict';
let B=null, eng=null, scene=null, cam=null, pipe=null, glow=null;
const tex={}, mat={}, mesh={}, cnv={};
let flashLight=null, handLight=null, coneMesh=null, coneParent=null, handNode=null,
    flashBody=null, flashHead=null, flashLens=null, dustSys=null, shadowGen=null,
    hemi=null, moon=null, exitWhite=null, volRoot=null, volFace=null, volTex=null,
    introCam=null, introActive=false, introT=0;
const CDN=['https://cdn.babylonjs.com/babylon.js','https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js','https://unpkg.com/babylonjs@7.54.3/babylon.js'];

const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const rnd=(a,b)=>a+Math.random()*(b-a);

function assetURL(id,fb){ return (window.GameAssets&&window.GameAssets[id])||fb; }

async function loadBabylon(){
  if(window.BABYLON&&window.BABYLON.Engine){B=window.BABYLON;return B;}
  return new Promise((res,rej)=>{
    let i=0;
    const next=()=>{
      if(i>=CDN.length) return rej(new Error('BABYLON CDN unavailable'));
      const s=document.createElement('script'); s.src=CDN[i++];
      s.onload=()=>{ if(window.BABYLON&&window.BABYLON.Engine){B=window.BABYLON;res(B);} else next(); };
      s.onerror=next; document.head.appendChild(s);
    };
    next();
  });
}
function settings(){
  const S=(window.Settings&&window.Settings.current)||{};
  return {
    hz:clamp(Number(S.refreshRate)||60,24,144),
    shadow:({off:0,simple:256,low:512,medium:1024,high:1536,ultra:2048})[S.shadows]??1024,
    maxZ:({close:70,near:110,far:160,no_simplification:240})[S.drawDistance]||160,
    renderH:clamp(Number(S.renderHeight)||720,240,2160),
    mobile:/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||(navigator.maxTouchPoints||0)>1
  };
}

function initEngine(canvas){
  const cfg=settings(); R.cfg=cfg;
  eng=new B.Engine(canvas,true,{stencil:true,antialias:true,powerPreference:'high-performance'},false);
  scene=new B.Scene(eng);
  scene.clearColor=new B.Color4(.003,.004,.007,1);
  scene.ambientColor=new B.Color3(.035,.038,.05);
  scene.fogMode=B.Scene.FOGMODE_EXP2;
  scene.fogColor=new B.Color3(.004,.004,.008);
  scene.fogDensity=.017*(160/cfg.maxZ);
  scene.blockMaterialDirtyMechanism=true;
  cam=new B.UniversalCamera('cam',new B.Vector3(0,1.7,0),scene);
  cam.minZ=.05; cam.maxZ=cfg.maxZ; cam.fov=1.0; cam.inputs.clear();
  scene.activeCamera=cam;
  try{
    pipe=new B.DefaultRenderingPipeline('pipe',true,scene,[cam]);
    pipe.samples=cfg.mobile?1:2; pipe.fxaaEnabled=true;
    pipe.bloomEnabled=true; pipe.bloomThreshold=.68; pipe.bloomWeight=.32; pipe.bloomKernel=48;
    pipe.grainEnabled=true; if(pipe.grain){pipe.grain.intensity=7;pipe.grain.animated=true;}
    pipe.chromaticAberrationEnabled=!cfg.mobile;
    if(pipe.chromaticAberration)pipe.chromaticAberration.aberrationAmount=3.2;
    const ip=pipe.imageProcessing;
    ip.toneMappingEnabled=true; ip.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure=1.18; ip.contrast=1.32; ip.vignetteEnabled=true; ip.vignetteWeight=2.8;
  }catch(e){pipe=null;}
  try{ glow=new B.GlowLayer('glow',scene,{blurKernelSize:32}); glow.intensity=.52; }catch(e){}
  const dpr=window.devicePixelRatio||1, cssH=Math.max(1,canvas.clientHeight||innerHeight);
  eng.setHardwareScalingLevel(clamp(cssH*dpr/cfg.renderH,.5,4));
  return {B,eng,scene,cam,cfg};
}
function resize(){ if(eng) eng.resize(); }

/* ---------------- процедурные текстуры + карты нормалей ---------------- */
function dynTex(name,size,draw,repU,repV){
  const t=new B.DynamicTexture(name,{width:size,height:size},scene,true);
  const cx=t.getContext(); draw(cx,size); t.update(false);
  t.wrapU=t.wrapV=B.Texture.WRAP_ADDRESSMODE;
  if(repU){t.uScale=repU;t.vScale=repV||repU;}
  return t;
}
function heightNormal(name,size,draw,strength){
  const cv=document.createElement('canvas');cv.width=cv.height=size;
  const cx=cv.getContext('2d',{willReadFrequently:true});draw(cx,size);
  const src=cx.getImageData(0,0,size,size).data;
  const t=new B.DynamicTexture(name,{width:size,height:size},scene,true);
  const tc=t.getContext(), out=tc.createImageData(size,size), o=out.data;
  const h=(x,y)=>src[(((y+size)%size)*size+((x+size)%size))*4]/255;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(h(x-1,y)-h(x+1,y))*strength, dy=(h(x,y-1)-h(x,y+1))*strength;
    const i=(y*size+x)*4;
    o[i]=(dx*.5+.5)*255;o[i+1]=(dy*.5+.5)*255;o[i+2]=255;o[i+3]=255;
  }
  tc.putImageData(out,0,0);t.update(false);
  t.wrapU=t.wrapV=B.Texture.WRAP_ADDRESSMODE;
  return t;
}
function grain(cx,s,n,a){for(let i=0;i<n;i++){cx.fillStyle='rgba('+(Math.random()<.5?'0,0,0':'255,255,255')+','+Math.random()*a+')';cx.fillRect(Math.random()*s,Math.random()*s,1+Math.random()*2.5,1+Math.random()*2.5);}}

function buildTextures(){
  // кирпич с глубиной и нормалью
  tex.brick=dynTex('brick',512,(x,s)=>{
    x.fillStyle='#2d241f';x.fillRect(0,0,s,s);
    const bh=32,bw=68;
    for(let r=0;r<s/bh;r++)for(let c=-1;c<s/bw+1;c++){
      const px=c*bw+(r%2)*bw/2, py=r*bh, v=42+rnd(-10,16);
      x.fillStyle='rgb('+(v+24)+','+v+','+(v-7)+')';x.fillRect(px+2,py+2,bw-4,bh-4);
      const g=x.createLinearGradient(px,py,px,py+bh);g.addColorStop(0,'rgba(255,230,200,.10)');g.addColorStop(1,'rgba(0,0,0,.38)');
      x.fillStyle=g;x.fillRect(px+2,py+2,bw-4,bh-4);
    }grain(x,s,6000,.16);
  },1,1);
  tex.brickN=heightNormal('brickN',256,(x,s)=>{
    x.fillStyle='#606060';x.fillRect(0,0,s,s);
    for(let r=0;r<8;r++)for(let c=-1;c<5;c++){x.fillStyle='#c8c8c8';x.fillRect(c*34+(r%2)*17+1,r*32+1,32,30);}
  },2.4);

  tex.plaster=dynTex('plaster',512,(x,s)=>{
    x.fillStyle='#686056';x.fillRect(0,0,s,s);
    for(let i=0;i<48;i++){
      const g=x.createRadialGradient(Math.random()*s,Math.random()*s,0,Math.random()*s,Math.random()*s,30+rnd(0,95));
      g.addColorStop(0,'rgba(28,22,18,'+rnd(.05,.22)+')');g.addColorStop(1,'rgba(0,0,0,0)');
      x.fillStyle=g;x.fillRect(0,0,s,s);
    }
    x.strokeStyle='rgba(20,14,10,.42)';x.lineWidth=1.2;
    for(let i=0;i<16;i++){x.beginPath();let px=Math.random()*s,py=Math.random()*s;x.moveTo(px,py);
      for(let k=0;k<7;k++){px+=rnd(-26,26);py+=rnd(8,36);x.lineTo(px,py);}x.stroke();}
    grain(x,s,4500,.13);
  },2,2);
  tex.plasterN=heightNormal('plasterN',256,(x,s)=>{x.fillStyle='#808080';x.fillRect(0,0,s,s);grain(x,s,4000,.32);},1.3);

  tex.wallpaper=dynTex('wallpaper',512,(x,s)=>{
    x.fillStyle='#4c3932';x.fillRect(0,0,s,s);
    for(let i=0;i<s;i+=32){x.fillStyle='rgba(18,10,8,.25)';x.fillRect(i,0,2,s);
      x.fillStyle='rgba(155,115,78,.09)';x.fillRect(i+2,0,2,s);}
    for(let r=0;r<6;r++)for(let c=0;c<6;c++){
      const cx=c*85+42,cy=r*85+42;
      x.strokeStyle='rgba(168,126,82,.22)';x.lineWidth=2;
      x.beginPath();x.arc(cx,cy,14,0,Math.PI*2);x.stroke();
      x.beginPath();x.moveTo(cx,cy-22);x.lineTo(cx,cy+22);x.moveTo(cx-22,cy);x.lineTo(cx+22,cy);x.stroke();
    }grain(x,s,3200,.12);
  },2,2);
  tex.wallpaperN=tex.plasterN;

  tex.wood=dynTex('wood',512,(x,s)=>{
    x.fillStyle='#4b3623';x.fillRect(0,0,s,s);const pw=64;
    for(let p=0;p<s/pw;p++){
      const v=48+rnd(0,24);x.fillStyle='rgb('+(v+24)+','+v+','+(v-22)+')';x.fillRect(p*pw,0,pw-3,s);
      x.strokeStyle='rgba(24,14,7,.48)';x.lineWidth=1;
      for(let i=0;i<12;i++){x.beginPath();const gx=p*pw+rnd(4,pw-6);x.moveTo(gx,0);
        for(let y=0;y<s;y+=32)x.lineTo(gx+rnd(-4,4),y);x.stroke();}
    }grain(x,s,3400,.12);
  },1,1);
  tex.woodN=heightNormal('woodN',256,(x,s)=>{x.fillStyle='#808080';x.fillRect(0,0,s,s);
    for(let p=0;p<8;p++){x.fillStyle='#a5a5a5';x.fillRect(p*32,0,30,256);}grain(x,s,800,.1);},1.7);

  tex.parquet=dynTex('parquet',512,(x,s)=>{
    x.fillStyle='#3c2b1b';x.fillRect(0,0,s,s);const pw=128,ph=32;
    for(let r=0;r<s/ph;r++)for(let c=-1;c<s/pw+1;c++){
      const px=c*pw+(r%2)*pw/2,py=r*ph,v=44+rnd(0,24);
      x.fillStyle='rgb('+(v+20)+','+(v-3)+','+(v-20)+')';x.fillRect(px+1,py+1,pw-2,ph-2);
      x.strokeStyle='rgba(15,8,4,.4)';x.strokeRect(px+1,py+1,pw-2,ph-2);
      x.strokeStyle='rgba(255,220,170,.06)';x.beginPath();x.moveTo(px+3,py+ph/2);x.lineTo(px+pw-3,py+ph/2);x.stroke();
    }grain(x,s,3000,.10);
  },4,4);
  tex.parquetN=tex.woodN;

  tex.carpet=dynTex('carpet',256,(x,s)=>{
    x.fillStyle='#3c1214';x.fillRect(0,0,s,s);
    for(let i=0;i<5000;i++){x.fillStyle='rgba('+(55+Math.random()*45)+',18,18,'+rnd(.1,.4)+')';x.fillRect(Math.random()*s,Math.random()*s,2,2);}
    x.strokeStyle='rgba(150,110,55,.5)';x.lineWidth=5;x.strokeRect(10,10,s-20,s-20);
    x.lineWidth=2;x.strokeRect(20,20,s-40,s-40);
  },3,3);

  tex.ground=dynTex('ground',512,(x,s)=>{
    x.fillStyle='#25241d';x.fillRect(0,0,s,s);
    for(let i=0;i<3200;i++){const v=25+rnd(0,40);x.fillStyle='rgba('+v+','+(v+8)+','+(v-6)+','+rnd(.2,.65)+')';
      x.fillRect(Math.random()*s,Math.random()*s,2+rnd(0,5),2+rnd(0,5));}
    grain(x,s,3000,.12);
  },24,24);
  tex.groundN=heightNormal('groundN',256,(x,s)=>{x.fillStyle='#808080';x.fillRect(0,0,s,s);grain(x,s,5000,.45);},1.5);

  tex.metal=dynTex('metal',256,(x,s)=>{
    x.fillStyle='#3b3f45';x.fillRect(0,0,s,s);
    for(let i=0;i<240;i++){x.strokeStyle='rgba(255,255,255,'+rnd(.015,.07)+')';x.beginPath();
      const y=Math.random()*s;x.moveTo(0,y);x.lineTo(s,y+rnd(-2,2));x.stroke();}
    grain(x,s,1600,.10);
  });
  tex.crate=dynTex('crate',256,(x,s)=>{
    x.fillStyle='#5b4228';x.fillRect(0,0,s,s);
    x.strokeStyle='rgba(25,15,5,.75)';x.lineWidth=8;x.strokeRect(4,4,s-8,s-8);
    x.lineWidth=5;x.beginPath();x.moveTo(0,0);x.lineTo(s,s);x.moveTo(s,0);x.lineTo(0,s);x.stroke();
    grain(x,s,1400,.12);
  });
  tex.ceiling=dynTex('ceiling',256,(x,s)=>{
    x.fillStyle='#4e4842';x.fillRect(0,0,s,s);
    for(let i=0;i<28;i++){const g=x.createRadialGradient(Math.random()*s,Math.random()*s,0,Math.random()*s,Math.random()*s,30+rnd(0,60));
      g.addColorStop(0,'rgba(15,12,9,'+rnd(.1,.32)+')');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,s,s);}
    grain(x,s,2200,.12);
  },3,3);
  tex.fabric=dynTex('fabric',256,(x,s)=>{
    x.fillStyle='#59473a';x.fillRect(0,0,s,s);
    for(let i=0;i<s;i+=3){x.strokeStyle='rgba(0,0,0,.14)';x.beginPath();x.moveTo(i,0);x.lineTo(i,s);x.stroke();
      x.beginPath();x.moveTo(0,i);x.lineTo(s,i);x.stroke();}grain(x,s,2000,.1);
  },2,2);
  tex.beam=dynTex('beam',256,(x,s)=>{
    const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    g.addColorStop(0,'rgba(255,248,225,1)');g.addColorStop(.22,'rgba(255,238,196,.92)');
    g.addColorStop(.55,'rgba(215,190,145,.42)');g.addColorStop(.82,'rgba(120,100,75,.10)');g.addColorStop(1,'rgba(0,0,0,0)');
    x.fillStyle=g;x.fillRect(0,0,s,s);grain(x,s,900,.06);
  });
  tex.dust=dynTex('dust',64,(x,s)=>{
    const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    g.addColorStop(0,'rgba(255,245,220,.85)');g.addColorStop(.5,'rgba(230,215,185,.28)');g.addColorStop(1,'rgba(0,0,0,0)');
    x.fillStyle=g;x.fillRect(0,0,s,s);
  });
  tex.chain=dynTex('chain',128,(x,s)=>{
    x.clearRect(0,0,s,s);x.strokeStyle='#8a8d96';x.lineWidth=12;
    for(let i=0;i<6;i++){x.beginPath();x.ellipse(s/2,12+i*20,14,10,0,0,Math.PI*2);x.stroke();}
  });
}
function pbr(name,alb,nrm,rough,metal,u,v){
  const m=new B.PBRMaterial(name,scene);
  m.albedoTexture=alb; if(u){alb.uScale=u;alb.vScale=v||u;}
  if(nrm){m.bumpTexture=nrm;if(u){nrm.uScale=u;nrm.vScale=v||u;}}
  m.roughness=rough;m.metallic=metal;m.environmentIntensity=.22;m.freeze();
  mat[name]=m; return m;
}
function buildMaterials(){
  pbr('brick',tex.brick,tex.brickN,.92,0,2,1);
  pbr('plaster',tex.plaster,tex.plasterN,.88,0,2,2);
  pbr('wallpaper',tex.wallpaper,tex.wallpaperN,.82,0,2,2);
  pbr('wood',tex.wood,tex.woodN,.68,0,1,1);
  pbr('parquet',tex.parquet,tex.parquetN,.56,0,4,4);
  pbr('carpet',tex.carpet,null,.96,0,3,3);
  pbr('ground',tex.ground,tex.groundN,.96,0,24,24);
  pbr('metal',tex.metal,null,.36,.82,1,1);
  pbr('crate',tex.crate,null,.82,0,1,1);
  pbr('ceiling',tex.ceiling,tex.plasterN,.92,0,3,3);
  pbr('fabric',tex.fabric,tex.plasterN,.95,0,2,2);
  const em=(n,c)=>{const m=new B.StandardMaterial(n,scene);m.emissiveColor=c;m.diffuseColor=c.scale(.4);return m;};
  mat.gold=em('gold',new B.Color3(.9,.72,.2));
  mat.key=em('key',new B.Color3(.98,.86,.28));
  mat.exitKey=em('exitKey',new B.Color3(1,.62,.14));
  mat.coin=em('coin',new B.Color3(.88,.75,.17));
  mat.bat=em('bat',new B.Color3(.12,.85,.38));
  mat.lamp=em('lamp',new B.Color3(1,.73,.38));
  mat.moonWin=em('moonWin',new B.Color3(.09,.14,.24));
  mat.fire=em('fire',new B.Color3(1,.32,.04));
  mat.white=em('white',new B.Color3(1,1,1));
}

/* ---------------- примитивы ---------------- */
function box(name,x,y,z,w,h,d,m,cast,parent){
  const o=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);
  o.position.set(x,y,z); if(m)o.material=m; if(parent)o.parent=parent;
  o.receiveShadows=true;
  if(cast) { try{shadowGen&&shadowGen.addShadowCaster(o);}catch(e){} }
  return o;
}
function cyl(name,x,y,z,h,dt,db,m,cast,parent){
  const o=B.MeshBuilder.CreateCylinder(name,{height:h,diameterTop:dt,diameterBottom:db,tessellation:12},scene);
  o.position.set(x,y,z); if(m)o.material=m; if(parent)o.parent=parent; o.receiveShadows=true;
  if(cast){try{shadowGen&&shadowGen.addShadowCaster(o);}catch(e){}}
  return o;
}
function plane(name,w,h,m,x,y,z,rx,ry,parent){
  const o=B.MeshBuilder.CreatePlane(name,{width:w,height:h},scene);
  o.position.set(x,y,z); if(rx)o.rotation.x=rx; if(ry)o.rotation.y=ry;
  if(m)o.material=m; if(parent)o.parent=parent;
  return o;
}
function emMat(name,c,alpha){
  const m=new B.StandardMaterial(name,scene);
  m.emissiveColor=c;m.diffuseColor=c.scale(.5);m.disableLighting=true;
  if(alpha!=null){m.alpha=alpha;m.transparencyMode=B.Material.MATERIAL_ALPHABLEND;}
  return m;
}

/* ---------------- особняк по сетке ---------------- */
function buildMansion(S){
  const T=CORE.T, FH=CORE.FH, WH=CORE.WH;
  // земля + лес вокруг
  const ground=B.MeshBuilder.CreateGround('ground',{width:380,height:380,subdivisions:2},scene);
  ground.material=mat.ground; ground.receiveShadows=true;
  for(let i=0;i<130;i++){
    const a=Math.random()*Math.PI*2, r=84+Math.random()*85;
    const x=Math.cos(a)*r,z=Math.sin(a)*r,h=rnd(12,22);
    const trunk=cyl('tr'+i,x,h/2,z,h,.5,1.1,mat.wood,false);
    const crown=cyl('cr'+i,x,h+rnd(1,3),z,rnd(4,7),.2,rnd(3,5),mat.ground,false);
    crown.material=emMat('fol',new B.Color3(.025,.04,.028));
  }
  // фасад особняка для вступления (снаружи, севернее)
  buildFacade();

  // стены (объединённые отрезки) с плинтусом, панелями и карнизом
  for(const e of S.wallEdges){
    const y0=e.f*FH, yc=y0+WH/2;
    const w=e.alongX?e.len*T+.45:.45, d=e.alongX?.45:e.len*T+.45;
    const m=box('w',e.x,yc,e.z,w,WH,d,
      e.f===0&&e.dz>0?mat.brick:(e.f===2&&e.alongX?mat.wallpaper:mat.plaster),true);
    m.freezeWorldMatrix();
    // плинтус
    box('base',e.x,y0+.22,e.z,e.alongX?e.len*T+.5:.56,.44,e.alongX?.56:e.len*T+.5,mat.wood,false);
    // молдинг / карниз
    box('corn',e.x,y0+WH-.18,e.z,e.alongX?e.len*T+.55:.62,.36,e.alongX?.62:e.len*T+.55,mat.wood,false);
    // панель^
    box('wain',e.x,y0+1.0,e.z,e.alongX?e.len*T+.48:.5,1.25,e.alongX?.5:e.len*T+.48,mat.wood,false);
  }
  // полы и потолки по тайлам (группируем по строке iz)
  for(let f=0;f<4;f++){
    if(!S.grid[f]) continue;
    for(let iz=CORE.IZ_MIN;iz<=CORE.IZ_MAX;iz++){
      let run=null;
      for(let ix=CORE.IX_MIN;ix<=CORE.IX_MAX+1;ix++){
        const t=ix<=CORE.IX_MAX?CORE.tileAt(f,ix,iz):null;
        if(t && t.type!=='wall'){
          if(!run) run={ix0:ix,ix1:ix,area:t.area,type:t.type};
          else run.ix1=ix;
        }else if(run){
          const x=(run.ix0+run.ix1)/2*T, z=iz*T, w=(run.ix1-run.ix0+1)*T;
          const fm=run.area==='Улица'?mat.ground:(/^room\d+$/.test(run.area)?mat.parquet:mat.parquet);
          box('fl',x,f*FH-.18,z,w,.36,T,fm,false).freezeWorldMatrix();
          if(f<3 && run.area!=='Улица' && run.area!=='Балкон')
            box('cl',x,f*FH+WH+.18,z,w,.36,T,mat.ceiling,false).freezeWorldMatrix();
          run=null;
        }
      }
    }
  }
  // ковры в холле и lux-комнатах
  plane('hallCarpet',16,9,mat.carpet,0,.04,0,Math.PI/2,0);
  for(const rm of S.rooms) if(rm.lux) plane('rc',14,14,mat.carpet,rm.x,rm.f*FH+.05,rm.z,Math.PI/2,0);

  // ступени лестницы (визуальные)
  for(let f=0;f<3;f++)for(let i=0;i<12;i++){
    const top=f*FH+(i+1)*(FH/12), x=-65.25+i*.75;
    box('st',x,top-FH/24,0,.75,FH/12,9,mat.wood,true).freezeWorldMatrix();
  }
  // перила
  for(let f=0;f<3;f++){
    box('rail',-60.75,f*FH+FH/2+1.1,-4.6,9,.12,.12,mat.wood,false);
    box('rail',-60.75,f*FH+FH/2+1.1,4.6,9,.12,.12,mat.wood,false);
  }
  // окна с лунным светом (источники ветра)
  for(let f=0;f<3;f++){
    for(let x=-45;x<=45;x+=18){
      const win=plane('win',4,3.2,mat.moonWin,x,f*FH+3.4,-(5*T+.2),0,0);
      box('wf1',x,f*FH+5.05,-(5*T+.25),4.4,.18,.18,mat.wood,false);
      box('wf2',x,f*FH+1.75,-(5*T+.25),4.4,.18,.18,mat.wood,false);
      box('wf3',x-2.15,f*FH+3.4,-(5*T+.25),.18,3.3,.18,mat.wood,false);
      box('wf4',x+2.15,f*FH+3.4,-(5*T+.25),.18,3.3,.18,mat.wood,false);
      S.windSrc.push({x,y:f*FH+3.4,z:-(5*T+.2),kind:'wind'});
    }
  }
  S.windSrc.push({x:S.exitDoor.x,y:1.5,z:S.exitDoor.z,kind:'wind_hall'});
  // люстры / бра
  for(let f=0;f<3;f++){
    for(let x=-36;x<=36;x+=18){
      for(const z of [-4.25,4.25]){
        const s=B.MeshBuilder.CreateSphere('sc',{diameter:.34},scene);
        s.position.set(x,f*FH+3.0,z);s.material=mat.lamp;
      }
    }
    const ch=B.MeshBuilder.CreateSphere('ch',{diameter:1.1},scene);
    ch.position.set(0,f*FH+WH-.8,0);ch.material=mat.lamp;
  }
  // двери
  for(const d of S.doors) buildDoor(d);
  // контейнеры, зеркала, записки, рисунки, мебель
  for(const c of S.containers) buildContainer(c);
  for(const m of S.mirrors) buildMirror(m);
  for(const n of S.notes) buildNote(n);
  for(const dr of S.drawings) buildDrawing(dr);
  furnish(S);
  buildPainting(S);
  buildExitChains(S);
}

function buildFacade(){
  const fz=-56, FH=CORE.FH;
  box('facade',0,FH*1.5,fz,110,FH*3,2,mat.brick,true);
  box('fRoof',0,FH*3+1.5,fz+3,116,3,12,mat.wood,true);
  for(let x=-40;x<=40;x+=20){
    box('col',x,FH*1.5,fz+1.6,1.6,FH*3,1.6,mat.plaster,true);
    plane('fwin',2.6,4,mat.moonWin,x,FH*1.7,fz+1.1,0,Math.PI);
  }
  box('fDoor',0,2.5,fz+1.2,3.4,5,.25,mat.wood,true);
}

function buildDoor(d){
  const T=CORE.T, FH=CORE.FH;
  const pivot=new B.TransformNode('dp',scene);
  pivot.position.set(d.x,d.y,d.z); pivot.rotation.y=d.rot;
  const w=d.isExit?3.2:d.isBalcony?3.1:d.isFourth?3.0:2.6, h=4.4, th=.22;
  // косяк
  box('frameL',-w/2-.14,h/2,0,.28,h+.3,.35,mat.wood,true,pivot);
  box('frameR', w/2+.14,h/2,0,.28,h+.3,.35,mat.wood,true,pivot);
  box('frameT',0,h+.14,0,w+.56,.28,.35,mat.wood,true,pivot);
  const leaf=box('leaf',0,h/2,0,w,h,th,mat.wood,true,pivot);
  // филёнки и ручка
  box('panel1',0,h*.28,th/2+.02,w*.68,h*.34,.04,mat.crate,false,pivot);
  box('panel2',0,h*.72,th/2+.02,w*.68,h*.34,.04,mat.crate,false,pivot);
  const hnd=B.MeshBuilder.CreateSphere('dh',{diameter:.18},scene);
  hnd.position.set(w*.36,1.65,th/2+.12);hnd.parent=pivot;hnd.material=mat.gold;
  const hole=B.MeshBuilder.CreateCylinder('kh',{height:.03,diameter:.1},scene);
  hole.position.set(0,1.35,th/2+.03);hole.rotation.x=Math.PI/2;hole.parent=pivot;hole.material=mat.gold;
  if(d.room&&d.room.lux){
    plane('num',.6,.4,emMat('nM'+d.room.id,new B.Color3(.85,.7,.35)),0,h*.85,th/2+.04,0,Math.PI,pivot);
  }
  d.pivot=pivot; d.leaf=leaf;
  if(d.isExit){
    const sign=plane('exitSign',2.8,.8,emMat('exitM',new B.Color3(.75,.08,.06)),0,h+.9,-.2,0,0,pivot);
  }
}

function buildExitChains(S){
  const d=S.exitDoor;
  const p=new B.TransformNode('chains',scene);
  p.position.set(d.x,d.y,d.z);
  const m=new B.StandardMaterial('chainM',scene);
  m.diffuseTexture=tex.chain;m.useAlphaFromDiffuseTexture=true;m.emissiveColor=new B.Color3(.15,.15,.18);
  const c1=plane('ch1',3.4,.55,m,0,1.6,.16,0,0,p);
  const c2=plane('ch2',3.4,.55,m,0,2.5,.16,0,.12,p);
  cnv.exitChains={p,c1,c2,stage:-1};
}

function buildPainting(S){
  const P=S.painting;
  const fr=box('pframe',P.x,P.y,P.z,.25,4.6,3.6,mat.gold,true);
  const cv=plane('pcanvas',3.3,4.3,emMat('paintingM',new B.Color3(.14,.04,.05)),P.x-.15,P.y,P.z,0,-Math.PI/2);
  cnv.painting={cv,fr};
}

function buildContainer(c){
  const y=c.y, h=c.kind==='wardrobe'?2.7:c.kind==='vase'?1.0:1.15;
  const w=c.kind==='wardrobe'?1.7:c.kind==='vase'?.55:c.kind==='chest'?1.5:1.1;
  const d=c.kind==='wardrobe'?.85:c.kind==='vase'?.55:1;
  let body=box('cont',c.x,y+h/2,c.z,w,h,d,c.kind==='vase'?mat.metal:mat.wood,true);
  if(c.kind==='wardrobe'){
    box('cdoor',c.x,y+h/2,c.z+d/2+.03,w*.46,h*.92,.06,mat.crate,false);
    const kn=B.MeshBuilder.CreateSphere('ck',{diameter:.08},scene);kn.position.set(c.x+.12,y+h/2,c.z+d/2+.09);kn.material=mat.gold;
  }else if(c.kind==='vase'){
    body.dispose(); body=cyl('vase',c.x,y+h/2,c.z,h,.35,.6,mat.metal,true);
  }else{
    const lid=box('lid',c.x,y+h+.05,c.z,w+.08,.1,d+.08,mat.crate,false);
    c.lid=lid;
  }
  c.mesh=body;
}

function buildMirror(m){
  const y=m.y;
  box('mframe',m.x,y+1.75,m.z,m.rot?.18:1.9,3.6,m.rot?1.9:.18,mat.gold,true);
  const gm=new B.PBRMaterial('mir',scene);
  gm.albedoColor=new B.Color3(.55,.62,.72);gm.metallic=1;gm.roughness=.04;
  const glass=plane('mglass',1.6,3.2,gm,m.x+(m.rot?.1:0),y+1.75,m.z+(m.rot?0:.1),0,m.rot);
  m.glass=glass; m.mirrorMat=gm;
  const crack=plane('mcrack',1.5,3.0,emMat('crM'+m.x,new B.Color3(.6,.65,.7),.55),m.x+(m.rot?.11:0),y+1.75,m.z+(m.rot?0:.11),0,m.rot);
  crack.setEnabled(false); m.crackMesh=crack;
}

function buildNote(n){
  const m=plane('note',.55,.7,emMat('noteM',new B.Color3(.86,.82,.66)),n.x,n.y,n.z,-Math.PI/2.5,0);
  n.mesh=m;
}
function buildDrawing(dr){
  const url=assetURL('menu_bg_'+dr.idx,'./Текстуры/Меню/Фон'+dr.idx+'.jpg');
  const t=new B.Texture(url,scene,true,true);
  const dm=new B.StandardMaterial('drawM'+dr.idx,scene);
  dm.diffuseTexture=t; dm.emissiveTexture=t; dm.emissiveColor=new B.Color3(.22,.22,.22);
  const frame=box('dfr',dr.x+(dr.x<0?-.16:.16),dr.y,dr.z,.12,2.2,2.2,mat.gold,true);
  const m=plane('draw',1.9,1.9,dm,dr.x,dr.y,dr.z,0,dr.x<0?Math.PI/2:-Math.PI/2);
  dr.mesh=m; dr.frame=frame;
}

function furnish(S){
  const WH=CORE.WH;
  // мебель в комнатах
  for(const rm of S.rooms){
    const y=rm.f*CORE.FH;
    // кровать (90%)
    if(Math.random()<.85){
      const bx=rm.x-5,bz=rm.z-4;
      box('bedf',bx,y+.38,bz,2.4,.76,3.8,mat.wood,true);
      box('bedm',bx,y+.82,bz,2.2,.22,3.6,mat.fabric,false);
      box('pillow',bx,y+1.0,bz-1.3,1.7,.2,.8,mat.lamp,false);
      box('head',bx,y+1.2,bz-2.0,2.5,1.5,.16,mat.wood,true);
      box('blanket',bx,y+.95,bz+.6,2.25,.1,2.2,mat.carpet,false);
    }
    // шкаф / книжный стеллаж
    if(Math.random()<.75){
      const sx=rm.x+6,sz=rm.z-5;
      box('shelf',sx,y+1.6,sz,1.5,3.2,.7,mat.wood,true);
      for(let i=0;i<4;i++) box('bk',sx,y+.5+i*.7,sz+.38,1.3,.06,.06,mat.crate,false);
    }
    // стол и стулья
    if(Math.random()<.9){
      const tx=rm.x+2,tz=rm.z+4;
      box('tab',tx,y+.85,tz,2.4,.12,1.4,mat.wood,true);
      for(const dx of[-1.05,1.05])for(const dz of[-.55,.55]) box('leg',tx+dx,y+.42,tz+dz,.1,.84,.1,mat.wood,false);
      if(Math.random()<.6){
        const lamp=cyl('tlamp',tx,y+1.15,tz,.5,.12,.28,mat.gold,false);
        const sh=cyl('tsh',tx,y+1.48,tz,.35,.5,.2,mat.lamp,false);
      }
    }
    if(rm.lux){
      for(const cx of[-7,7]) box('col',rm.x+cx,y+WH/2,rm.z-7,.7,WH,.7,mat.plaster,true);
    }
  }
  // Ресторан
  const rest=S.commons.find(c=>c.name==='Ресторан');
  if(rest)for(let i=0;i<8;i++){
    const x=-9+(i%4)*6,z=-9*CORE.T+4+((i/4)|0)*6;
    box('rt',x,1,z,2.6,.12,1.6,mat.wood,true);
    for(const dx of[-1.1,1.1])for(const dz of[-.65,.65])box('rl',x+dx,.47,z+dz,.1,.94,.1,mat.wood,false);
    box('rcloth',x,.98,z,2.5,.04,1.5,mat.fabric,false);
    cyl('rcandle',x,1.15,z,.3,.06,.08,mat.lamp,false);
  }
  // Улица: деревья и фонари
  const st=S.commons.find(c=>c.name==='Улица');
  if(st)for(let i=0;i<10;i++){
    const x=-11+i*2.6,z=st.z+rnd(-5,5);
    cyl('st',x,5,z,10,.25,.65,mat.wood,false);
    cyl('stc',x,11,z,3,.2,3.5,emMat('lf',new B.Color3(.02,.04,.025)),false);
  }
  // Балкон: перила
  const balc=S.commons.find(c=>c.name==='Балкон');
  if(balc)for(let i=0;i<=10;i++) box('br',-13.5+i*2.7,1.1,-9*CORE.T+.3,.12,2.2,.12,mat.metal,false);
  if(balc)box('brh',-0.5,2.2,-9*CORE.T+.3,27,.12,.12,mat.metal,false);
  // 4 этаж: колонны и картина
  box('f4t',-6*CORE.T,3*CORE.FH+.5,0,14,1,4,mat.carpet,false);
  for(let x=-10;x>=-3;x-=2) box('f4c',x*CORE.T,3*CORE.FH+CORE.WH/2,-11,1,CORE.WH,1,mat.plaster,true);
}

/* ---------------- Воланд и фонарь ---------------- */
async function makeVolandTexture(){
  const url=assetURL('voland_portrait','./Текстуры/Воланд/Воланд.png');
  return new Promise(res=>{
    const img=new Image();
    img.onload=()=>{
      try{
        const w=img.naturalWidth,h=img.naturalHeight;
        const cv=document.createElement('canvas');cv.width=w;cv.height=h;
        const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(img,0,0);
        const id=cx.getImageData(0,0,w,h), p=id.data;
        // проверка альфы
        let hasAlpha=false;for(let i=3;i<p.length;i+=4)if(p[i]<250){hasAlpha=true;break;}
        // вырезание чёрного фона заливкой от границ (не трогает тёмную одежду внутри)
        if(!hasAlpha){
          const visited=new Uint8Array(w*h), stack=[];
          const lum=i=>(p[i]+p[i+1]+p[i+2])/3;
          const push=(x,y)=>{if(x<0||x>=w||y<0||y>=h)return;const idx=y*w+x;if(visited[idx])return;if(lum(idx*4)>42)return;visited[idx]=1;stack.push(idx);};
          for(let x=0;x<w;x++){push(x,0);push(x,h-1);}for(let y=0;y<h;y++){push(0,y);push(w-1,y);}
          while(stack.length){const idx=stack.pop(),x=idx%w,y=(idx/w)|0;p[idx*4+3]=0;
            push(x-1,y);push(x+1,y);push(x,y-1);push(x,y+1);}
          // мягкая кромка
          for(let i=0;i<p.length;i+=4)if(p[i+3]>0&&lum(i)<16)p[i+3]=0;
          cx.putImageData(id,0,0);
        }
        // Растровый URL с invertY=true ⇒ спрайт строго вертикален, не перевёрнут
        const t=new B.Texture(cv.toDataURL('image/png'),scene,true,true);
        t.hasAlpha=true;
        res(t);
      }catch(e){res(new B.Texture(url,scene,true,true));}
    };
    img.onerror=()=>res(new B.Texture(url,scene,true,true));
    img.src=url;
  });
}
async function buildVoland(){
  volTex=await makeVolandTexture();
  volRoot=new B.TransformNode('volRoot',scene);
  volFace=plane('volFace',1.7,3.1,null,0,1.55,0,0,0,volRoot);
  const vm=new B.StandardMaterial('volM',scene);
  vm.diffuseTexture=volTex;vm.emissiveTexture=volTex;vm.emissiveColor=new B.Color3(.52,.52,.56);
  vm.useAlphaFromDiffuseTexture=true;vm.backFaceCulling=false;vm.disableLighting=true;
  vm.transparencyMode=B.Material.MATERIAL_ALPHABLEND;
  volFace.material=vm;
  volFace.billboardMode=B.Mesh.BILLBOARDMODE_Y;
  volRoot.setEnabled(false);
}
function buildFlashlight(){
  handNode=new B.TransformNode('hand',scene);handNode.parent=cam;handNode.position.set(.34,-.28,.62);
  flashBody=cyl('fbody',0,0,0,.36,.075,.068,mat.metal,false,handNode);flashBody.rotation.x=Math.PI/2;
  flashHead=cyl('fhead',0,0,.22,.09,.12,.075,mat.metal,false,handNode);flashHead.rotation.x=Math.PI/2;
  flashLens=cyl('flens',0,0,.27,.025,.11,.11,mat.lamp,false,handNode);flashLens.rotation.x=Math.PI/2;
  // рука/перчатка
  const arm=cyl('arm',.02,-.08,-.22,.34,.11,.13,mat.fabric,false,handNode);arm.rotation.x=Math.PI/2.6;
  flashLight=new B.SpotLight('flash',new B.Vector3(0,1.6,0),new B.Vector3(0,0,1),.56,24,scene);
  flashLight.intensity=0;flashLight.diffuse=new B.Color3(1,.95,.82);flashLight.specular=new B.Color3(.75,.72,.6);
  flashLight.projectionTexture=tex.beam;flashLight.range=58;
  handLight=new B.PointLight('handL',new B.Vector3(0,1.6,0),scene);
  handLight.intensity=0;handLight.diffuse=new B.Color3(1,.9,.72);handLight.range=2.6;
  // объёмный конус луча
  coneParent=new B.TransformNode('coneP',scene);
  coneMesh=B.MeshBuilder.CreateCylinder('cone',{height:18,diameterTop:.12,diameterBottom:9.5,tessellation:24,openEnded:true},scene);
  const cm=new B.StandardMaterial('coneM',scene);
  cm.emissiveColor=new B.Color3(.55,.48,.34);cm.alpha=.045;cm.disableLighting=true;cm.backFaceCulling=false;
  cm.transparencyMode=B.Material.MATERIAL_ALPHABLEND;
  coneMesh.material=cm;coneMesh.rotation.x=Math.PI/2;coneMesh.position.z=9.1;coneMesh.parent=coneParent;
  coneMesh.setEnabled(false);
  // пыль в луче (частицы)
  const ps=new B.ParticleSystem('dust',260,scene);
  ps.particleTexture=tex.dust;
  ps.emitter=coneParent;
  ps.minEmitBox=new B.Vector3(-.35,-.35,.5);ps.maxEmitBox=new B.Vector3(.35,.35,12);
  ps.color1=new B.Color4(1,.94,.78,.32);ps.color2=new B.Color4(.8,.75,.65,.22);
  ps.colorDead=new B.Color4(.8,.75,.65,0);
  ps.minSize=.025;ps.maxSize=.11;
  ps.minLifeTime=1.5;ps.maxLifeTime=4;
  ps.emitRate=55;ps.direction1=new B.Vector3(-.15,-.08,-.15);ps.direction2=new B.Vector3(.15,.08,.15);
  ps.minEmitPower=.05;ps.maxEmitPower=.25;ps.updateSpeed=.015;
  ps.blendMode=B.ParticleSystem.BLENDMODE_ADD;
  ps.start(); dustSys=ps;
  // общий туман/пыль в комнате
  const air=new B.ParticleSystem('air',140,scene);
  air.particleTexture=tex.dust;air.emitter=cam;
  air.minEmitBox=new B.Vector3(-7,-2,-7);air.maxEmitBox=new B.Vector3(7,3,7);
  air.color1=new B.Color4(.8,.75,.68,.07);air.color2=new B.Color4(.6,.58,.55,.04);air.colorDead=new B.Color4(.6,.58,.55,0);
  air.minSize=.02;air.maxSize=.07;air.minLifeTime=3;air.maxLifeTime=7;air.emitRate=26;
  air.direction1=new B.Vector3(-.05,-.03,-.05);air.direction2=new B.Vector3(.05,.03,.05);
  air.minEmitPower=.01;air.maxEmitPower=.06;air.updateSpeed=.01;air.start();
  // свет луны и рассеянный
  hemi=new B.HemisphericLight('hemi',new B.Vector3(0,1,0),scene);
  hemi.intensity=.065;hemi.diffuse=new B.Color3(.42,.48,.65);hemi.groundColor=new B.Color3(.03,.03,.04);
  moon=new B.DirectionalLight('moon',new B.Vector3(-.45,-1,.3),scene);
  moon.intensity=.045;moon.diffuse=new B.Color3(.42,.55,.85);
  if(R.cfg.shadow>0 && flashLight){
    shadowGen=new B.ShadowGenerator(R.cfg.shadow,flashLight);
    shadowGen.useBlurExponentialShadowMap=true;shadowGen.blurKernel=20;shadowGen.darkness=.32;
  }
  // белый свет выхода
  exitWhite=plane('exitWhite',6,6,emMat('ewM',new B.Color3(1,1,1),0),0,2,0);
  exitWhite.material.backFaceCulling=false;
  exitWhite.setEnabled(false);
}

/* ---------------- синхронизация состояния ---------------- */
const pickupMeshes=new Map(), propMeshes=new Map(), projMeshes=new Map();
function makePickupMesh(pk){
  let m;
  if(pk.kind==='coin') m=cyl('coin',pk.x,pk.y,pk.z,.06,.34,.34,mat.coin,false);
  else if(pk.kind==='battery') m=box('bat',pk.x,pk.y,pk.z,.18,.36,.18,mat.bat,false);
  else if(pk.kind==='note') m=plane('noteP',.5,.64,emMat('nPM',new B.Color3(.9,.86,.7)),pk.x,pk.y,pk.z,-Math.PI/2,0);
  else m=box('keyP',pk.x,pk.y,pk.z,.38,.12,.16,pk.keyId==='exit'?mat.exitKey:mat.key,false);
  pickupMeshes.set(pk,m); return m;
}
function makePropMesh(pr){
  let m;
  if(pr.kind==='chair'){
    const root=new B.TransformNode('chairR',scene);root.position.set(pr.x,pr.y,pr.z);
    box('seat',0,.5,0,.65,.08,.65,mat.wood,true,root);
    box('back',0,.85,-.3,.65,.7,.08,mat.wood,true,root);
    for(const dx of[-.27,.27])for(const dz of[-.27,.27])box('leg',dx,.25,dz,.07,.5,.07,mat.wood,false,root);
    m=root;
  }else if(pr.kind==='vase') m=cyl('vaseP',pr.x,pr.y+.42,pr.z,.85,.34,.55,mat.metal,true);
  else if(pr.kind==='stool') m=cyl('stoolP',pr.x,pr.y+.32,pr.z,.64,.55,.6,mat.wood,true);
  else m=box('boxP',pr.x,pr.y+pr.h/2,pr.z,pr.w,pr.h,pr.d,mat.crate,true);
  propMeshes.set(pr,m); return m;
}

function sync(S,dt,realDt){
  const p=S.pl, v=S.vol;
  // дверные петли
  for(const d of S.doors){
    if(d.pivot) d.pivot.rotation.y=d.rot+d.angle;
  }
  // цепи на выходе
  if(cnv.exitChains){
    const st=S.exitDoor.chainStage;
    if(cnv.exitChains.stage!==st){
      cnv.exitChains.stage=st;
      cnv.exitChains.c1.setEnabled(st<2);
      cnv.exitChains.c2.setEnabled(st<1);
    }
  }
  // люки контейнеров
  for(const c of S.containers) if(c.lid&&c.opened) c.lid.rotation.z=lerp(c.lid.rotation.z,.65,clamp(dt*6,0,1));
  // зеркала
  for(const m of S.mirrors){
    if(m.crackMesh&&m.crackMesh.isEnabled()!==m.cracked) m.crackMesh.setEnabled(m.cracked);
    if(m.broken&&m.mirrorMat) m.mirrorMat.roughness=.75;
  }
  // рисунки
  for(const dr of S.drawings) if(dr.taken){dr.mesh&&dr.mesh.setEnabled(false);dr.frame&&dr.frame.setEnabled(false);}
  // подбираемые предметы
  for(const pk of S.pickups){
    let m=pickupMeshes.get(pk);
    if(pk.taken){ if(m){m.dispose&&m.dispose();pickupMeshes.delete(pk);} continue; }
    if(!m) m=makePickupMesh(pk);
    m.position.set(pk.x,pk.y+(pk.rest?Math.sin(pk.t*2)*.04:0),pk.z);
    m.rotation.y=pk.t*.8;
  }
  // физические предметы
  for(const pr of S.props){
    let m=propMeshes.get(pr);
    if(!m) m=makePropMesh(pr);
    if(pr.thrown){ m.setEnabled(false); continue; }
    m.setEnabled(true);
    if(pr.held){
      m.position.set(p.x+Math.sin(p.yaw)*1.1,p.y+p.eye-.3,p.z+Math.cos(p.yaw)*1.1);
      m.rotation.set(0,p.yaw,0);
    }else{
      m.position.set(pr.x,pr.y+(pr.fallen?pr.h*.28:pr.h/2),pr.z);
      m.rotation.z=pr.fallen?pr.tip*(Math.PI/2)*Math.sign(pr.va||1):0;
    }
  }
  // снаряды (огненные шары / брошенные предметы)
  for(const q of S.projectiles){
    let m=projMeshes.get(q);
    if(!m){ m=q.kind==='fireball'?B.MeshBuilder.CreateSphere('fb',{diameter:.65},scene):box('th',0,0,0,.5,.5,.5,mat.crate,true);
      if(q.kind==='fireball')m.material=mat.fire; projMeshes.set(q,m); }
    m.position.set(q.x,q.y,q.z);
    if(q.kind==='fireball')m.scaling.setAll(1+Math.sin(q.t*18)*.14);
    else m.rotation.x+=dt*9;
  }
  for(const [q,m] of projMeshes) if(!S.projectiles.includes(q)){m.dispose&&m.dispose();projMeshes.delete(q);}

  // Воланд: строго вертикальный билборд
  if(volRoot&&volFace){
    volRoot.setEnabled(v.active);
    if(v.active){
      volRoot.position.set(v.x,v.y,v.z);
      volFace.billboardMode=B.Mesh.BILLBOARDMODE_Y;
      volFace.rotation.z=0;volFace.rotation.x=0;
      volFace.scaling.setAll(S.stage==='boss'?1.35:1);
    }
  }
  // камера: поза игрока, покачивание, тремор
  const tremor=(p.stress/100)*.022+p.shake*.022+(p.arrhythmia>0?.012:0);
  if(S.stage!=='dying'){
    cam.position.set(p.x+(Math.random()-.5)*tremor,p.y+p.eye+Math.sin(p.bob)*p.bobAmp,p.z+(Math.random()-.5)*tremor);
    cam.rotation.set(p.pitch,p.yaw,(p.arrhythmia>0?Math.sin(S.time*3.4)*.014:0));
  }
  // фонарь: луч из лампы в руке
  if(handNode){
    const hw=handNode.getAbsolutePosition();
    const sy=p.yaw+p.sway.x, sp=p.pitch+p.sway.y;
    const dir=new B.Vector3(Math.sin(sy)*Math.cos(sp),-Math.sin(sp),Math.cos(sy)*Math.cos(sp));
    const burst=p.flashHold>0?(1+p.flashHold*1.4):0;
    const bright=(1-p.heat*.3)*(p.bat<25?(Math.random()<.1?.45:1):1);
    flashLight.position.copyFrom(hw);flashLight.direction=dir;
    flashLight.intensity=p.flash?15*bright+burst*28:burst*20;
    handLight.position.copyFrom(hw);handLight.intensity=p.flash?.65*bright:0;
    coneParent.position.copyFrom(hw);coneParent.rotation.set(sp,sy,0);
    coneMesh.setEnabled(p.flash||burst>0);
    coneMesh.material.alpha=.042+Math.min(.08,burst*.015);
    flashLens.material.emissiveColor=p.flash?new B.Color3(1,.96,.84).scale(1-p.heat*.3):new B.Color3(.12,.12,.12);
    // анимация руки при ходьбе/беге/испуге
    handNode.rotation.z=Math.sin(p.bob)*(p.run?.085:.032)+p.sway.x*1.8;
    handNode.rotation.x=p.sway.y*1.5+(p.crouch?.18:0)+(p.heldProp?-.4:0);
    handNode.position.y=-.28+(p.run?Math.sin(p.bob)*.03:0)-(p.crouch?.06:0);
    dustSys&&(dustSys.emitRate=p.flash?65:0);
  }
  // стартовая сцена снаружи ( MSc: приближение к особняку)
  if(S.intro.t<S.intro.exterior && S.stage==='explore'){
    const k=S.intro.t/S.intro.exterior;
    if(!introActive){ introActive=true; introCam=new B.FreeCamera('intro',new B.Vector3(0,FH*1.2,-105),scene);
      introCam.setTarget(new B.Vector3(0,FH*1.2,-56));introCam.minZ=.1;introCam.maxZ=R.cfg.maxZ;introCam.fov=.95; }
    introCam.position.set(Math.sin(k*1.3)*8,FH*1.1+(1-k)*3,lerp(-115,-72,k*k));
    introCam.setTarget(new B.Vector3(0,FH*1.3,-56));
    scene.activeCamera=introCam;
  }else if(introActive){
    scene.activeCamera=cam;introActive=false;
    try{introCam.dispose();}catch(e){}
    introCam=null;
  }
  // белый свет при победе
  if(exitWhite){
    const on=S.stage==='win';
    exitWhite.setEnabled(on);
    if(on){ exitWhite.position.set(S.exitDoor.x,S.exitDoor.y+2,S.exitDoor.z-.4); exitWhite.rotation.y=0; }
  }
}

function render(){ try{ scene.render(); }catch(e){} }
function dispose(){
  try{scene&&scene.dispose();}catch(e){}
  try{eng&&eng.dispose();}catch(e){}
  pickupMeshes.clear();propMeshes.clear();projMeshes.clear();
  eng=null;scene=null;cam=null;pipe=null;glow=null;shadowGen=null;volRoot=null;
  introActive=false;introCam=null;
}

return {loadBabylon,initEngine,buildTextures,buildMaterials,buildMansion,buildVoland,buildFlashlight,
  sync,render,resize,dispose,get scene(){return scene;},get cam(){return cam;},get eng(){return eng;},
  get volRoot(){return volRoot;},get cfg(){return R.cfg;}};
})();
/* ================= АУДИО, ЗАГРУЗЧИК, HUD, УПРАВЛЕНИЕ, ЖИЗНЕННЫЙ ЦИКЛ ================= */
const SAVE_KEY='wm_save_v80', META_KEY='wm_meta_v80';
const DB_NAME='woland_assets', DB_VER=2, STORE='files';
const NEED_SOUNDS=[
  'load_theme','chase','lose_theme','amb_noise','amb_music_1','amb_music_2','amb_music_3','amb_music_4',
  'wind_loop','wind_1','wind_2','wind_3','wind_4','wind_hall_1','wind_hall_2','wind_hall_3','wind_hall_4',
  'storm_1','storm_2','storm_3','storm_4','storm_5','storm_6','storm_7','storm_8','storm_9',
  'scary_1','scary_2','scary_3','scary_4','scary_5','scary_6','scary_7','scary_8','scary_9','scary_10',
  'scary_11','scary_12','scary_13','scary_14','scary_15','scary_16',
  'scream_1','scream_2','scream_3','scream_4','voland_scream','hiss','heart_1','heart_2',
  'flashlight_on','flashlight_off','door_open_1','door_close_1','door_close_2',
  'door_locked_1','door_locked_2','door_locked_3','door_locked_4',
  'lock_open','key_take_1','keys_take','key_show','key_exit_take_1','coin',
  'break_1','crash','fall','btn_click',
  'step_1','step_2','step_3','step_4','step_5','step_6','step_7',
  'step_8','step_9','step_10','step_11','step_12','step_13','step_14'
];
const NEED_TEX=['health','health_bg','good_night','voland_portrait','game_bg','menu_font',
  'menu_bg_1','menu_bg_2','menu_bg_3','menu_bg_4','menu_bg_5','menu_bg_6','menu_bg_7','menu_bg_8',
  'menu_bg_9','menu_bg_10','menu_bg_11','menu_bg_12','menu_bg_13','menu_bg_14','menu_bg_15','menu_bg_16',
  'menu_bg_17','menu_bg_18','menu_bg_19','menu_bg_20'];

const L=(a,m,c,e,lv)=>{try{if(!window.WLogs)return;(lv==='error'?WLogs.error:lv==='warn'?WLogs.warn:lv==='debug'?WLogs.debug:WLogs.info)('game',a,m,c,e);}catch(x){}};
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const rnd=(a,b)=>a+Math.random()*(b-a), rndI=(a,b)=>Math.floor(a+Math.random()*(b-a+1));
const pick=a=>a[Math.floor(Math.random()*a.length)];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fmtTime=s=>{s=Math.max(0,s|0);const m=(s/60)|0,ss=s%60,h=(m/60)|0;return (h?h+':'+String(m%60).padStart(2,'0'):String(m))+':'+String(ss).padStart(2,'0');};
const fmtMB=b=>(b/1048576).toFixed(1);
const vib=p=>{try{if(navigator.vibrate)navigator.vibrate(p);}catch(x){}};
const assetURL=(id,fb)=>(window.GameAssets&&window.GameAssets[id])||fb;

const A={
  running:false,state:'boot',paused:false,timeScale:1,opts:{},
  eng:null,scene:null,cam:null,canvas:null,root:null,cfg:null,
  seed:0,diff:'normal',D:CORE.DIFFS.normal,
  time:0,acc:0,last:0,lastRender:0,
  ui:{},listeners:[],timers:[],db:null,manifest:null,
  loadedBytes:0,totalBytes:0,sndDone:0,texDone:0,loadMusic:null,
  amb:{src:null,idx:-1,nextIn:0,dur:0},
  chaseSrc:null,loseSrc:null,introSrc:null,windRecs:[],spatial:[],halluc:[],echoSend:null,convSmall:null,convLarge:null,
  meta:{coins:0,drawings:0},deathSeq:null,resultsShown:false,saveT:0,heartT:0,
  toastT:0,stepIdx:0,phaseMusic:0
};

/* ---------------- аудио ---------------- */
const eng=()=>window.SoundsEngine||null;
function snd(id,o){const e=eng();if(!e)return null;o=o||{};try{return e.play(id,Object.assign({type:'effects',volume:1},o));}catch(x){return null;}}
function music(id,o){const e=eng();if(!e)return null;o=o||{};try{return e.play(id,Object.assign({type:'music',volume:.8,loop:true},o));}catch(x){return null;}}
function stopSrc(s){try{const e=eng();if(s&&e)e.stop(s);}catch(x){}}
function stopAllGameAudio(){
  stopSrc(A.chaseSrc);A.chaseSrc=null;stopSrc(A.amb.src);A.amb.src=null;
  stopSrc(A.loseSrc);A.loseSrc=null;stopSrc(A.introSrc);A.introSrc=null;stopSrc(A.loadMusic);A.loadMusic=null;
  for(const s of A.spatial){try{const e=eng();if(e&&e.ctx&&s.g)e.ctx&&s.g.gain.cancelScheduledValues(e.ctx.currentTime);s.src.stop();}catch(x){}}
  A.spatial.length=0;A.windRecs.length=0;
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
    const mk=(sec,dec)=>{const len=Math.floor(ctx.sampleRate*sec),b=ctx.createBuffer(2,len,ctx.sampleRate);
      for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<len;i++){const t=i/len;d[i]=(Math.random()*2-1)*Math.pow(1-t,dec)*(i<ctx.sampleRate*.05?(Math.random()<.08?1.5:.3):1);}}return b;};
    A.convSmall=ctx.createConvolver();A.convSmall.buffer=mk(.75,3.2);
    A.convLarge=ctx.createConvolver();A.convLarge.buffer=mk(2.4,2.1);
    A.echoSend=ctx.createGain();A.echoSend.gain.value=.25;
    A.echoSmall=ctx.createGain();A.echoSmall.gain.value=.55;
    A.echoLarge=ctx.createGain();A.echoLarge.gain.value=.85;
    A.echoSend.connect(A.echoSmall);A.echoSend.connect(A.echoLarge);
    A.echoSmall.connect(A.convSmall);A.echoLarge.connect(A.convLarge);
    A.convSmall.connect(e.masterOut||ctx.destination);A.convLarge.connect(e.masterOut||ctx.destination);
  }catch(x){}
}
function echoForArea(area){
  if(!A.echoSend)return;
  const big=(area==='Ресторан'||area==='Холл'||area==='Улица'||area==='Балкон'||area==='Коридор'||area==='Проход');
  try{A.echoSmall.gain.value=big?.28:.8;A.echoLarge.gain.value=big?.9:.14;}catch(x){}
}
function snd3d(id,pos,o){
  const e=eng();if(!e||!e.ctx||!e.loadedBuffers||!e.loadedBuffers[id])return snd(id,o);
  o=o||{};
  try{
    const ctx=e.ctx,src=ctx.createBufferSource();src.buffer=e.loadedBuffers[id];src.loop=!!o.loop;
    const p=ctx.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=o.ref||4;p.maxDistance=o.max||60;p.rolloffFactor=1.3;
    if(p.positionX){p.positionX.value=pos.x;p.positionY.value=pos.y!=null?pos.y:1;p.positionZ.value=pos.z;}else p.setPosition(pos.x,pos.y!=null?pos.y:1,pos.z);
    const g=ctx.createGain();g.gain.value=o.volume!=null?o.volume:1;
    src.connect(p);p.connect(g);g.connect(e.masterEffects||e.masterOut||ctx.destination);
    if(A.echoSend){const s2=ctx.createGain();s2.gain.value=o.echo!=null?o.echo:.35;p.connect(s2);s2.connect(A.echoSend);}
    src.start();return{stop:()=>{try{src.stop();}catch(x){}}};
  }catch(x){return snd(id,o);}
}
function spatialStart(id,x,y,z,vol,ref,max){
  const e=eng();if(!e||!e.ctx||!e.loadedBuffers||!e.loadedBuffers[id])return null;
  try{
    const ctx=e.ctx,src=ctx.createBufferSource();src.buffer=e.loadedBuffers[id];src.loop=true;
    const p=ctx.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=ref||5;p.maxDistance=max||50;p.rolloffFactor=1.5;
    if(p.positionX){p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z;}else p.setPosition(x,y,z);
    const g=ctx.createGain();g.gain.value=0;g.gain.linearRampToValueAtTime(vol||.5,ctx.currentTime+1.2);
    src.connect(p);p.connect(g);g.connect(e.masterEffects||e.masterOut||ctx.destination);
    src.start();const rec={src,p,g,base:vol||.5,x,y,z};A.spatial.push(rec);return rec;
  }catch(x){return null;}
}
function spatialListener(){
  const e=eng();if(!e||!e.ctx||!A.cam)return;
  const l=e.ctx.listener,p=A.cam.position,f=A.cam.getForwardRay(1).direction;
  try{if(l.positionX){l.positionX.value=p.x;l.positionY.value=p.y;l.positionZ.value=p.z;l.forwardX.value=f.x;l.forwardY.value=f.y;l.forwardZ.value=f.z;l.upX.value=0;l.upY.value=1;l.upZ.value=0;}
    else{l.setPosition(p.x,p.y,p.z);l.setOrientation(f.x,f.y,f.z,0,1,0);}}catch(x){}
}
function startWind(){
  const S=CORE.S;
  for(const w of S.windSrc){
    const i=rndI(1,4), id=w.kind==='wind_hall'?'wind_hall_'+i:'wind_'+i;
    const rec=spatialStart(id,w.x,w.y,w.z,w.kind==='wind_hall'?.34:.22,6,45);
    if(rec)A.windRecs.push(rec);
  }
}
function updateWind(dt){
  const S=CORE.S;if(!S)return;
  const p=S.pl;
  for(const r of A.windRecs){
    const d=Math.hypot(r.x-p.x,r.z-p.z);
    const k=d>34?0:(1-d/34);
    try{r.g.gain.setTargetAtTime(r.base*k*k,A.eng?eng().ctx.currentTime:0,.3);}catch(x){}
  }
}
function ambTick(dt){
  const S=CORE.S,a=A.amb;
  if(!S||S.vol.state==='chase'||A.paused||A.state!=='play'){
    if(a.src){stopSrc(a.src);a.src=null;}
    return;
  }
  if(a.src)return;
  a.nextIn-=dt;
  if(a.nextIn<=0){
    let i=rndI(1,4);if(i===a.idx)i=i%4+1;
    a.idx=i;
    const e=eng(),buf=e&&e.loadedBuffers&&e.loadedBuffers['amb_music_'+i];
    a.src=music('amb_music_'+i,{volume:.5,loop:false});
    a.dur=buf?buf.duration:90;
    const t=setTimeout(()=>{stopSrc(a.src);a.src=null;a.nextIn=rnd(60,120);},(a.dur+.5)*1000);
    A.timers.push(t);
  }
}
function bossMusicTick(){
  const S=CORE.S;if(!S||S.stage!=='boss'||!S.vol.active)return;
  const ph=S.vol.bossHp/S.vol.bossMax<.45?2:1;
  if(A.phaseMusic!==ph){
    A.phaseMusic=ph;
    stopSrc(A.chaseSrc);
    A.chaseSrc=music('chase',{volume:ph===2?.85:.58,loop:true});
    if(A.chaseSrc&&eng()&&eng().ctx){
      try{A.chaseSrc.playbackRate.value=ph===2?1.12:1;}catch(x){}
    }
  }
}

/* ---------------- IndexedDB / манифест ---------------- */
function openDB(){return new Promise(res=>{if(A.db)return res(A.db);try{const rq=indexedDB.open(DB_NAME,DB_VER);rq.onupgradeneeded=e=>{const d=e.target.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'id'});};rq.onsuccess=()=>{A.db=rq.result;res(A.db);};rq.onerror=()=>res(null);rq.onblocked=()=>res(null);}catch(x){res(null);}});}
function dbGet(id){return new Promise(res=>{if(!A.db)return res(null);try{const q=A.db.transaction(STORE,'readonly').objectStore(STORE).get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null);}catch(x){res(null);}});}
function dbPut(r){return new Promise(res=>{if(!A.db)return res(false);try{const tx=A.db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(r);tx.oncomplete=()=>res(true);tx.onerror=()=>res(false);}catch(x){res(false);}});}
async function fetchManifest(){if(A.manifest)return A.manifest;try{const r=await fetch('./load.json?t='+Date.now(),{cache:'no-store'});if(r.ok){A.manifest=await r.json();return A.manifest;}}catch(x){}A.manifest={sounds:{},textures:{}};return A.manifest;}
function urlOf(id){const m=A.manifest;const s=m.sounds[id]||m.textures[id];return s?s.url:null;}
function sizeOf(id){const m=A.manifest;const s=m.sounds[id]||m.textures[id];return s?(s.size||0):0;}
async function ensureBuffer(id){const e=eng();if(!e||!e.ctx)return null;if(e.loadedBuffers&&e.loadedBuffers[id])return e.loadedBuffers[id];const r=await dbGet(id);if(!r||!r.blob)return null;try{const b=await e.ctx.decodeAudioData(await r.blob.arrayBuffer());e.loadedBuffers=e.loadedBuffers||{};e.loadedBuffers[id]=b;return b;}catch(x){return null;}}

/* ---------------- CHALK (шрифт из Текстуры/Меню/Шрифт.png) ---------------- */
const CHALK={ready:false,img:null,map:new Map(),cache:new Map(),medH:40,brightBg:false,
 ROWS:['АБВГДЕЁЖЗИЙК','ЛМНОПРСТУФХЦ','ЧШЩЪЫЬЭЮЯ','0123456789','.!?:;-_()"\u2019/+=*%№'],
 norm(s){return String(s).toUpperCase().replace(/,/g,'.').replace(/[–—]/g,'-').replace(/[«»]/g,'"');},
 async init(){
   if(this.ready)return true;
   const urls=['./Текстуры/Меню/Шрифт.png',assetURL('menu_font',''),'./Текстуры/Меню/Шрифт.jpg'].filter(Boolean);
   let img=null;
   for(const u of urls){try{await new Promise((res,rej)=>{const i=new Image();i.onload=()=>{img=i;res();};i.onerror=rej;i.src=u;});if(img)break;}catch(x){}}
   if(!img)return false;
   const w=img.naturalWidth,h=img.naturalHeight,cv=document.createElement('canvas');cv.width=w;cv.height=h;
   const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(img,0,0);
   const d=cx.getImageData(0,0,w,h).data;
   const lum=(x,y)=>{const i=(y*w+x)*4;return (d[i]+d[i+1]+d[i+2])/3;};
   this.brightBg=(lum(2,2)+lum(w-3,2)+lum(2,h-3)+lum(w-3,h-3))/4>128;
   const ink=(x,y)=>{const l=lum(x,y);return this.brightBg?l<150:l>110;};
   const rowInk=new Array(h).fill(0);for(let y=0;y<h;y++){let c=0;for(let x=0;x<w;x+=2)if(ink(x,y))c++;rowInk[y]=c;}
   const bands=[];let s=-1;for(let y=0;y<h;y++){const on=rowInk[y]>Math.max(2,w*.004);if(on&&s<0)s=y;if(!on&&s>=0){bands.push([s,y]);s=-1;}}if(s>=0)bands.push([s,h]);
   const mg=[];for(const b of bands){if(mg.length&&b[0]-mg[mg.length-1][1]<10)mg[mg.length-1][1]=b[1];else mg.push(b.slice());}
   while(mg.length>5){let gi=1,gd=1e9;for(let i=1;i<mg.length;i++){const g=mg[i][0]-mg[i-1][1];if(g<gd){gd=g;gi=i;}}mg[gi-1][1]=mg[gi][1];mg.splice(gi,1);}
   const gap=Math.max(6,Math.round(w*.012));
   mg.forEach((band,ri)=>{const chars=this.ROWS[ri]||'';const col=new Array(w).fill(0);for(let x=0;x<w;x++){let c=0;for(let y=band[0];y<band[1];y+=2)if(ink(x,y))c++;col[x]=c;}
    let bx=[];let bs=-1;for(let x=0;x<w;x++){const on=col[x]>0;if(on&&bs<0)bs=x;if(!on&&bs>=0){bx.push([bs,x]);bs=-1;}}if(bs>=0)bx.push([bs,w]);bx=bx.filter(b=>b[1]-b[0]>3);
    const m2=[];for(const b of bx){if(m2.length&&b[0]-m2[m2.length-1][1]<gap)m2[m2.length-1][1]=b[1];else m2.push(b.slice());}
    while(m2.length>chars.length){let gi=1,gd=1e9;for(let i=1;i<m2.length;i++){const g=m2[i][0]-m2[i-1][1];if(g<gd){gd=g;gi=i;}}m2[gi-1][1]=m2[gi][1];m2.splice(gi,1);}
    for(let i=0;i<Math.min(m2.length,chars.length);i++)this.map.set(chars[i],{x:m2[i][0],y:band[0],w:m2[i][1]-m2[i][0],h:band[1]-band[0]});});
   const a=this.map.get('А');this.medH=a?a.h:40;this.img=img;this.ready=this.map.size>10;return this.ready;
 },
 charC(ch,color){const k=ch+'|'+color;if(this.cache.has(k))return this.cache.get(k);const r=this.map.get(ch);if(!r)return null;const c=document.createElement('canvas');c.width=r.w;c.height=r.h;const cx=c.getContext('2d');cx.drawImage(this.img,r.x,r.y,r.w,r.h,0,0,r.w,r.h);const id=cx.getImageData(0,0,r.w,r.h),p=id.data;for(let i=0;i<p.length;i+=4){const l=(p[i]+p[i+1]+p[i+2])/3;const a=this.brightBg?255-l:l;p[i]=p[i+1]=p[i+2]=255;p[i+3]=clamp(a*1.7,0,255);}cx.putImageData(id,0,0);cx.globalCompositeOperation='source-in';cx.fillStyle=color;cx.fillRect(0,0,r.w,r.h);this.cache.set(k,c);return c;},
 canvas(str,size,color){if(!this.ready)return null;str=this.norm(str);const scale=size/this.medH,sp=size*.12;const chars=[...str];const widths=chars.map(ch=>ch===' '?size*.5:(this.map.get(ch)?this.map.get(ch).w*scale:0));const total=widths.reduce((a,b)=>a+b,0)+sp*Math.max(0,chars.length-1);const cv=document.createElement('canvas');cv.width=Math.ceil(total+2);cv.height=Math.ceil(size*1.45);const cx=cv.getContext('2d');let x=1;for(let i=0;i<chars.length;i++){const ch=chars[i];if(ch===' '){x+=widths[i]+sp;continue;}const cc=this.charC(ch,color);if(!cc){x+=widths[i]+sp;continue;}const ww=cc.width*scale,hh=cc.height*scale;cx.drawImage(cc,x,(cv.height-hh)/2,ww,hh);x+=ww+sp;}cv.style.height=size+'px';cv.style.width='auto';cv.style.display='block';return cv;}
};
function chalkLine(el,str,size,color){el.textContent='';const cv=CHALK.canvas(str,size,color);if(cv)el.appendChild(cv);else{el.textContent=str;el.style.color=color;el.style.fontSize=size+'px';}}

/* ---------------- ЗАГРУЗЧИК (пентаграмма + музыка, как в index.html) ---------------- */
const PENT={angle:0,v:0,target:95,raf:0,last:0,mode:'idle'};
function pentLoop(now){const el=A.root&&A.root.querySelector('#gl-pent-svg');if(!el){PENT.raf=0;return;}const dt=Math.min(.05,(now-PENT.last)/1000||0);PENT.last=now;if(PENT.mode==='spin')PENT.v+=(PENT.target-PENT.v)*Math.min(1,dt*2.5);else{PENT.v*=Math.exp(-dt*2.6);if(PENT.v<1.5)PENT.v=0;}PENT.angle=(PENT.angle+PENT.v*dt)%360;el.style.transform='rotate('+PENT.angle.toFixed(2)+'deg)';if(PENT.mode==='spin'||PENT.v>0)PENT.raf=requestAnimationFrame(pentLoop);else PENT.raf=0;}
function pentStart(){PENT.mode='spin';PENT.last=performance.now();if(!PENT.raf)PENT.raf=requestAnimationFrame(pentLoop);}
function pentStop(){PENT.mode='stop';PENT.last=performance.now();if(!PENT.raf)PENT.raf=requestAnimationFrame(pentLoop);}
function buildLoader(){
  const d=document.createElement('div');d.id='gl-load';
  d.innerHTML=`<div id="gl-veil"></div><div id="gl-panel"><div id="gl-pent"><svg id="gl-pent-svg" viewBox="0 0 100 100"><defs><filter id="glcr" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter></defs><g filter="url(#glcr)" fill="none" stroke="#a40000" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="4.4" d="M50 9 C71 6,92 25,91 48 C90 72,73 92,49 91 C26 90,8 73,9 49 C10 26,29 12,50 9 Z"/><g stroke-width="4.2"><path d="M51 3 Q58 44 78 89"/><path d="M78 89 Q42 63 5 38"/><path d="M5 38 Q50 40 95 36"/><path d="M95 36 Q60 62 23 90"/><path d="M23 90 Q37 46 51 3"/></g></g></svg></div><span id="gl-l1"></span><span id="gl-l2"></span><span id="gl-l3"></span></div>`;
  A.root.appendChild(d);A.ui.load=d;A.ui.l1=d.querySelector('#gl-l1');A.ui.l2=d.querySelector('#gl-l2');A.ui.l3=d.querySelector('#gl-l3');
  chalkLine(A.ui.l1,'Проверка...',14,'#ffffff');
}
function loadStatus(t){chalkLine(A.ui.l1,t,14,'#ffffff');}
function loadCounts(){chalkLine(A.ui.l2,'Звуки '+A.sndDone+'/'+NEED_SOUNDS.length+' · Текстуры '+A.texDone+'/'+NEED_TEX.length,11,'#cbb6dd');}
function loadMB(c,t){const e=A.ui.l3;if(t<=0){e.style.display='none';return;}e.style.display='flex';chalkLine(e,'Скачано '+fmtMB(c)+' МБ / '+fmtMB(t)+' МБ',11,'#88ccff');}
async function runLoad(){
  buildLoader();pentStart();loadCounts();
  A.loadMusic=music('load_theme',{volume:.7});
  await openDB();await fetchManifest();
  loadStatus('Проверка кэша...');
  const need=[];
  for(const id of NEED_SOUNDS){const r=await dbGet(id);if(r&&r.blob)A.sndDone++;else need.push({id,kind:'audio'});}
  for(const id of NEED_TEX){const r=await dbGet(id);if(r&&r.blob)A.texDone++;else need.push({id,kind:'image'});}
  loadCounts();
  if(need.length){
    loadStatus('Скачивание...');
    A.totalBytes=need.reduce((s,n)=>s+sizeOf(n.id),0);A.loadedBytes=0;
    for(const n of need){const u=urlOf(n.id);if(!u)continue;
      try{const r=await fetch(u,{cache:'no-store'});if(!r.ok)continue;let blob;
        if(r.body){const rd=r.body.getReader(),ch=[];for(;;){const {done,value}=await rd.read();if(done)break;ch.push(value);A.loadedBytes+=value.length;loadMB(A.loadedBytes,A.totalBytes);}blob=new Blob(ch);}
        else{blob=await r.blob();A.loadedBytes+=blob.size;loadMB(A.loadedBytes,A.totalBytes);}
        await dbPut({id:n.id,url:u,kind:n.kind,srcSize:blob.size,blob,t:Date.now()});
        if(n.kind==='audio')A.sndDone++;else A.texDone++;loadCounts();
      }catch(x){}}
    loadMB(0,0);
  }
  loadStatus('Декодирование звука...');
  for(const id of NEED_SOUNDS){await ensureBuffer(id);await sleep(0);}
  for(const id of NEED_TEX){if(window.GameAssets&&window.GameAssets[id])continue;const r=await dbGet(id);if(r&&r.blob){window.GameAssets=window.GameAssets||{};window.GameAssets[id]=URL.createObjectURL(r.blob);}}
  await CHALK.init();
  loadStatus('Материалы и текстуры...');await sleep(30);
  R.buildTextures();R.buildMaterials();
  loadStatus('Генерация особняка...');await sleep(30);
  R.buildMansion(CORE.S);
  loadStatus('Свет, туман и пыль...');await sleep(30);
  R.buildFlashlight();
  loadStatus('Воланд и фонарь...');await sleep(30);
  await R.buildVoland();
  loadStatus('Интерфейс...');await sleep(30);
  buildHUD();
  loadStatus('Симуляция проходимости...');await sleep(30);
  const sim=CORE.S.sim;
  L('simulate','проходимость: '+JSON.stringify(sim),['CORE.simulateSolvability()']);
  loadStatus('Финальная проверка...');await sleep(60);
  const ok=R.scene&&R.cam&&R.scene.meshes.length>60&&sim.solvable;
  if(!ok){loadStatus('Ошибка сцены');return false;}
  loadStatus('Готово!');await sleep(250);
  stopSrc(A.loadMusic);A.loadMusic=null;
  pentStop();await sleep(650);
  A.ui.load.querySelector('#gl-veil').style.opacity='1';await sleep(650);
  A.ui.load.remove();
  return true;
}

/* ---------------- HUD ---------------- */
function buildHUD(){
  const r=A.root;
  const hud=document.createElement('div');hud.id='g-hud';
  hud.innerHTML=`
    <div id="g-top-right">
      <div id="g-counters"><span class="cnt">💰 <b id="g-coins">0</b></span><span class="cnt">🖼 <b id="g-draws">0</b></span></div>
      <div id="g-health-wrap"><span id="g-hp-text">100/100</span><span id="g-heart-bg"><img id="g-heart" alt=""></span></div>
      <div id="g-battery-wrap"><div id="g-battery-bar"><div id="g-battery-fill"></div></div><span id="g-battery-text">180 т/с</span></div>
    </div>
    <div id="g-info"></div>
    <button id="g-pause" type="button">❚❚</button>
    <div id="g-reticle"><i></i><b></b></div>
    <div id="g-hint"></div>
    <div id="g-stick"><i></i></div>
    <div id="g-btns">
      <button id="g-use" type="button">✋</button>
      <button id="g-flash" type="button" class="on">🔦</button>
      <button id="g-burst" type="button">⚡<span id="g-burst-bar"><i></i></span></button>
      <button id="g-crouch" type="button">⬇</button>
      <button id="g-run" type="button">🏃</button>
    </div>
    <div id="g-bossbar"><div id="g-boss-name">ВОЛАНД</div><div id="g-boss-track"><div id="g-boss-fill"></div></div></div>
    <div id="g-toast"></div>
    <div id="g-vign"></div><div id="g-flashfx"></div><div id="g-blur"></div>`;
  r.appendChild(hud);
  const panel=document.createElement('div');panel.id='g-pausepanel';
  panel.innerHTML=`<div class="pp-box"><div class="pp-title" id="pp-title">ПАУЗА</div><div class="pp-info" id="pp-info"></div><button class="pp-btn" id="pp-resume">Вернуться в игру</button><button class="pp-btn ghost" id="pp-exit">Выйти в меню</button></div>`;
  r.appendChild(panel);
  const death=document.createElement('div');death.id='g-death';
  death.innerHTML='<div id="g-goodnight-wrap"><img id="g-goodnight" alt=""></div><div id="g-death-fade"></div>';
  r.appendChild(death);
  const res=document.createElement('div');res.id='g-results';
  res.innerHTML=`<div class="pp-box"><div class="pp-title" id="res-title"></div><div class="pp-info" id="res-info"></div><button class="pp-btn" id="res-menu">В меню</button><button class="pp-btn ghost" id="res-retry">Новая игра</button></div>`;
  r.appendChild(res);
  const u=A.ui;
  u.hud=hud;u.coins=hud.querySelector('#g-coins');u.draws=hud.querySelector('#g-draws');
  u.hpText=hud.querySelector('#g-hp-text');u.heart=hud.querySelector('#g-heart');
  u.batFill=hud.querySelector('#g-battery-fill');u.batText=hud.querySelector('#g-battery-text');
  u.info=hud.querySelector('#g-info');u.reticle=hud.querySelector('#g-reticle');u.hint=hud.querySelector('#g-hint');
  u.stick=hud.querySelector('#g-stick');u.flashBtn=hud.querySelector('#g-flash');u.burstBtn=hud.querySelector('#g-burst');
  u.burstBar=hud.querySelector('#g-burst-bar i');
  u.crouchBtn=hud.querySelector('#g-crouch');u.runBtn=hud.querySelector('#g-run');u.useBtn=hud.querySelector('#g-use');
  u.toast=hud.querySelector('#g-toast');u.pause=hud.querySelector('#g-pause');u.panel=panel;
  u.ppTitle=panel.querySelector('#pp-title');u.ppInfo=panel.querySelector('#pp-info');
  u.death=death;u.goodnight=death.querySelector('#g-goodnight');u.deathFade=death.querySelector('#g-death-fade');
  u.results=res;u.resTitle=res.querySelector('#res-title');u.resInfo=res.querySelector('#res-info');
  u.vign=hud.querySelector('#g-vign');u.flashfx=hud.querySelector('#g-flashfx');u.blur=hud.querySelector('#g-blur');
  u.bossbar=hud.querySelector('#g-bossbar');u.bossFill=hud.querySelector('#g-boss-fill');u.dialog=r.querySelector('#g-dialog');
  u.stage=r.querySelector('#g-stage');
  u.goodnight.src=assetURL('good_night','./Текстуры/Игра/Good night!.png');
  u.heart.src=assetURL('health','./Текстуры/Здоровье/Здоровье.png');
  const hb=assetURL('health_bg','./Текстуры/Здоровье/Здоровье фон.png');
  hud.querySelector('#g-heart-bg').style.backgroundImage='url("'+hb+'")';
  const on=(t,e,f,o)=>{t.addEventListener(e,f,o);A.listeners.push([t,e,f,o]);};
  on(window,'keydown',e=>{
    if(e.repeat)return;
    const S=CORE.S;if(!S)return;
    S.input.keys[e.code]=true;
    if(e.code==='Escape')togglePause();
    if(e.code==='KeyF'){CORE.setFlash(!S.pl.flash);u.flashBtn.classList.toggle('on',S.pl.flash);}
    if(e.code==='KeyC')toggleCrouch();
    if(e.code==='KeyQ'||e.code==='KeyG')startBurst();
    if(e.code==='KeyE'||e.code==='Space'){CORE.doInteract();e.preventDefault();}
    if(e.code==='ShiftLeft')S.input.run=true;
    axis();
  });
  on(window,'keyup',e=>{
    const S=CORE.S;if(!S)return;
    S.input.keys[e.code]=false;
    if(e.code==='ShiftLeft')S.input.run=!!S.input.keys.ShiftRight;
    if(e.code==='KeyQ'||e.code==='KeyG')endBurst();
    axis();
  });
  on(A.canvas,'pointerdown',e=>{if(e.pointerType==='mouse'&&!document.pointerLockElement){try{A.canvas.requestPointerLock();}catch(x){}}});
  on(window,'pointermove',e=>{
    const S=CORE.S;if(!S)return;
    if(document.pointerLockElement===A.canvas){
      S.pl.yaw+=e.movementX*.0022;S.pl.pitch=clamp(S.pl.pitch+e.movementY*.0022,-1.4,1.4);
    }else if(e.pointerId===S.input.lookId){
      const dx=e.clientX-S.input.lx,dy=e.clientY-S.input.ly;S.input.lx=e.clientX;S.input.ly=e.clientY;
      S.pl.yaw+=dx*.005;S.pl.pitch=clamp(S.pl.pitch+dy*.005,-1.4,1.4);
    }
  });
  on(window,'pointerdown',e=>{
    const S=CORE.S;if(!S)return;
    if(e.pointerType!=='mouse'&&e.clientX>innerWidth*.4&&!A.paused&&A.state==='play'){
      S.input.lookId=e.pointerId;S.input.lx=e.clientX;S.input.ly=e.clientY;
    }
  });
  on(window,'pointerup',e=>{
    const S=CORE.S;if(!S)return;
    if(e.pointerId===S.input.lookId)S.input.lookId=null;
    if(e.pointerId===S.input.stickId){S.input.stickId=null;S.input.mx=0;S.input.mz=0;u.stick.firstElementChild.style.transform='';}
    if(e.pointerId===S.input.burstId)endBurst();
  });
  const stick=u.stick;
  const upd=e=>{const S=CORE.S;if(!S)return;const rc=stick.getBoundingClientRect();let dx=(e.clientX-rc.left-rc.width/2)/(rc.width/2),dy=(e.clientY-rc.top-rc.height/2)/(rc.height/2);const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}S.input.mx=dx;S.input.mz=-dy;stick.firstElementChild.style.transform='translate('+dx*30+'px,'+dy*30+'px)';};
  on(stick,'pointerdown',e=>{e.stopPropagation();e.preventDefault();CORE.S.input.stickId=e.pointerId;try{stick.setPointerCapture(e.pointerId);}catch(x){}upd(e);});
  on(stick,'pointermove',e=>{if(CORE.S.input.stickId===e.pointerId)upd(e);});
  on(u.flashBtn,'click',()=>{const S=CORE.S;if(!S)return;CORE.setFlash(!S.pl.flash);u.flashBtn.classList.toggle('on',S.pl.flash);});
  on(u.burstBtn,'pointerdown',e=>{e.preventDefault();startBurst();});
  on(u.burstBtn,'pointerup',()=>endBurst());
  on(u.crouchBtn,'click',toggleCrouch);
  on(u.runBtn,'pointerdown',()=>{CORE.S.input.run=true;u.runBtn.classList.add('on');});
  on(u.runBtn,'pointerup',()=>{CORE.S.input.run=!!CORE.S.input.keys.ShiftLeft;u.runBtn.classList.remove('on');});
  on(u.useBtn,'click',()=>CORE.doInteract());
  on(u.pause,'click',togglePause);
  on(panel.querySelector('#pp-resume'),'click',togglePause);
  on(panel.querySelector('#pp-exit'),'click',()=>{saveGame();exitToMenu();});
  on(res.querySelector('#res-menu'),'click',exitToMenu);
  on(res.querySelector('#res-retry'),'click',()=>{try{localStorage.removeItem(SAVE_KEY);}catch(x){}Game.start(Object.assign({},A.opts,{seed:(Date.now()^(Math.random()*1e9))>>>0,resume:false,eraseSave:true}));});
  on(window,'resize',()=>{R.resize();});
  on(document,'visibilitychange',()=>{if(document.hidden&&A.state==='play'&&!A.paused)togglePause();});
  CORE.setFlash(true);
}
function axis(){
  const S=CORE.S;if(!S)return;const k=S.input.keys;
  if(S.input.stickId==null){S.input.mx=(k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0);S.input.mz=(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0);}
  S.input.run=S.input.run||!!(k.ShiftLeft||k.ShiftRight);
}
function toggleCrouch(){const S=CORE.S;if(!S)return;S.pl.crouch=!S.pl.crouch;A.ui.crouchBtn.classList.toggle('on',S.pl.crouch);}
function startBurst(){
  const S=CORE.S;if(!S||A.paused||A.state!=='play')return;
  if(S.pl.flashRecharge>0){toast('Вспышка перезаряжается: '+Math.ceil(S.pl.flashRecharge)+' с',1000);return;}
  if(S.pl.flashHold>0)return;
  S.input.burstId=-1;S.pl.flashHold=.001;A.ui.burstBtn.classList.add('on');
  snd('btn_click',{volume:.5});
}
function endBurst(){
  const S=CORE.S;if(!S)return;
  S.input.burstId=null;A.ui.burstBtn.classList.remove('on');
}
let toastT=null;
function toast(t,ms){const e=A.ui.toast;if(!e)return;e.textContent=t;e.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('show'),ms||2200);}
function flashScreen(){const e=A.ui.flashfx;if(!e)return;e.style.opacity=.85;setTimeout(()=>e.style.opacity=0,120);}
function showDialog(line){
  const e=A.ui.dialog;if(!e)return;
  if(!line){e.classList.remove('show');return;}
  e.classList.add('show');
  chalkLine(e.querySelector('#dl-who'),line.who,13,line.who==='ВОЛАНД'?'#ff5555':'#ffd9d9');
  chalkLine(e.querySelector('#dl-text'),line.text,15,'#f2e6d8');
  e.querySelector('#dl-next').textContent='[ действие / E — далее ]';
}
function hallucination(){
  const S=CORE.S;if(!S||A.state!=='play')return;
  const e=document.createElement('div');e.className='g-halluc';
  e.style.left=rnd(10,75)+'%';e.style.top=rnd(12,65)+'%';
  e.style.transform='scaleX('+(rnd(.6,1.3)).toFixed(2)+')';
  e.src=assetURL('voland_portrait','./Текстуры/Воланд/Воланд.png');
  A.root.querySelector('#g-hud').appendChild(e);
  A.halluc.push({e,life:1.1});
}
function updateHUD(){
  const S=CORE.S,p=S.pl,u=A.ui;
  u.coins.textContent=A.meta.coins;
  u.draws.textContent=A.meta.drawings;
  const hp=clamp(p.hp/p.hpMax,0,1);
  u.hpText.textContent=Math.round(p.hp)+'/'+Math.round(p.hpMax);
  u.heart.style.transform='scale('+hp.toFixed(3)+')';
  u.heart.style.opacity=hp<.2?'.55':'1';
  const bp=clamp(p.bat/p.batMax,0,1);
  u.batFill.style.width=(bp*100)+'%';
  u.batFill.style.background=p.heat>.5?'linear-gradient(90deg,#a33,#c55)':'linear-gradient(90deg,#3a8,#5c8)';
  u.batText.textContent=Math.round(p.bat)+' т/с'+(p.heat>.3?' 🔥':'');
  const floor=clamp(Math.floor((p.y+.01)/CORE.FH),0,3);
  u.info.textContent='ЭТАЖ '+(floor+1)+' · ДВЕРИ '+p.doors+'/14 · КЛЮЧИ '+p.keys+' · '+A.D.label+(p.exitKey?' · 🔑ВЫХОД':'');
  const it=CORE.findInteract(),st=CORE.interactState(it);
  u.reticle.className=st;
  u.hint.textContent=it?(it.kind==='door'?(st==='locked'?(it.ref.isExit?'Нужен ключ выхода':'Заперто'):it.ref.open?'Закрыть':it.ref.isExit?'Открыть EXIT':it.ref.isBalcony?'Открыть балкон':'Открыть'):it.kind==='container'?(it.ref.opened?'Пусто':'Обыскать'):it.kind==='mirror'?(it.ref.broken?'Разбито':'Зеркало'):it.kind==='drawing'?'Взять рисунок':it.kind==='prop'?(S.stage==='boss'?(p.heldProp?'Бросить предмет':'Взять предмет'):'Опрокинуть'):''):'';
  u.blur.style.opacity=(p.stress>60||p.stam<25)?.5:0;
  u.vign.style.opacity=clamp(p.stress/100,0,.8);
  const charge=p.flashRecharge>0?1-p.flashRecharge/CORE.FLASH_RECHARGE:(1-p.flashHold/CORE.FLASH_HOLD_MAX);
  u.burstBar.style.width=(clamp(charge,0,1)*100)+'%';
  u.burstBar.style.background=p.flashRecharge>0?'#a33':'#ffd27a';
  u.bossbar.style.display=S.stage==='boss'?'block':'none';
  if(S.stage==='boss')u.bossFill.style.width=(clamp(S.vol.bossHp/S.vol.bossMax,0,1)*100)+'%';
}

/* ---------------- СОБЫТИЯ CORE ---------------- */
function handleEvent(type,d){
  const S=CORE.S;
  switch(type){
    case 'sfx': snd(d.id,d); break;
    case 'sfx3d': snd3d(d.id,d,d); break;
    case 'toast': toast(d.text,d.ms); break;
    case 'saveMeta': saveMeta(); break;
    case 'vibrate': vib(d.p); break;
    case 'flashScreen': flashScreen(); break;
    case 'halluc': hallucination(); break;
    case 'step': {
      A.stepIdx=(A.stepIdx+1)%14;
      snd3d('step_'+(A.stepIdx+1),{x:S.pl.x,y:S.pl.y+.2,z:S.pl.z},{volume:d.run?.65:.35,max:22,echo:.18});
      break;
    }
    case 'noise': CORE.volandHear(d.x,d.z,d.power); break;
    case 'introEnd': {
      stopSrc(A.introSrc);A.introSrc=null;
      snd('scary_1',{volume:.9});
      break;
    }
    case 'volandSpawn': {
      stopSrc(A.chaseSrc);
      A.chaseSrc=music('chase',{volume:.6,loop:true});
      break;
    }
    case 'scareFlash': {
      const img=A.ui.goodnight;
      const e=document.createElement('div');e.className='g-screamer';
      e.style.backgroundImage='url("'+assetURL('voland_portrait','./Текстуры/Воланд/Воланд.png')+'")';
      A.root.appendChild(e);
      snd('voland_scream',{volume:1});
      requestAnimationFrame(()=>{e.classList.add('on');setTimeout(()=>e.remove(),110);});
      vib([90,40,140]);
      break;
    }
    case 'flashBurst': {
      A.ui.flashfx.style.opacity='1';setTimeout(()=>A.ui.flashfx.style.opacity=0,260);
      snd('hiss',{volume:.8});vib(30);
      break;
    }
    case 'chaseStart': {
      stopSrc(A.chaseSrc);A.chaseSrc=music('chase',{volume:.85,loop:true});
      stopSrc(A.amb.src);A.amb.src=null;A.amb.nextIn=60;
      break;
    }
    case 'chaseEnd': {
      stopSrc(A.chaseSrc);A.chaseSrc=null;
      A.amb.nextIn=rnd(5,12);A.amb.idx=-1;
      break;
    }
    case 'volandGone': {
      stopSrc(A.chaseSrc);A.chaseSrc=null;
      A.amb.nextIn=rnd(4,8);
      break;
    }
    case 'dialogStart': showDialog(d.line); break;
    case 'dialogLine': showDialog(d.line); break;
    case 'paintingSuck': {
      showDialog(null);
      A.ui.stage.classList.add('suck');
      setTimeout(()=>A.ui.stage.classList.remove('suck'),2600);
      snd('hiss',{volume:.9});snd('voland_scream',{volume:.8});
      break;
    }
    case 'bossStart': {
      A.phaseMusic=0;bossMusicTick();
      break;
    }
    case 'bossHit': {snd('scream_'+rndI(1,4),{volume:.85});flashScreen();break;}
    case 'bossPhase': {snd('voland_scream',{volume:.9});bossMusicTick();break;}
    case 'bossDefeated': {stopSrc(A.chaseSrc);A.chaseSrc=null;break;}
    case 'death': die(d.cause); break;
    case 'win': win(); break;
    case 'log': L('simulate',d.m,['CORE.update()']); break;
  }
}

/* ---------------- ПАУЗА / СМЕРТЬ / ПОБЕДА / СЕЙВ ---------------- */
function togglePause(){
  if(A.state!=='play')return;
  A.paused=!A.paused;
  CORE.S.paused=A.paused;
  A.timeScale=A.paused?.5:1;
  A.ui.stage.classList.toggle('gray',A.paused);
  A.ui.hud.style.display=A.paused?'none':'';
  A.ui.panel.classList.toggle('show',A.paused);
  if(A.paused){
    applyVolumes(.5);
    // на паузе музыка звучит на 50%, игровые эффекты/ветер/пространство гаснут
    for(const s of A.spatial){try{s.src.stop();}catch(x){}}
    A.spatial.length=0;A.windRecs.length=0;
    const se=eng();
    if(se&&se.activeSounds){for(const s of [...se.activeSounds]){
      const ch=se._chains&&se._chains.get?se._chains.get(s):null;
      if(ch&&ch.type!=='music'){try{se.stop(s);}catch(x){}}
    }}
    const p=CORE.S.pl;
    chalkLine(A.ui.ppTitle,'ПАУЗА',18,'#ff6b6b');
    A.ui.ppInfo.innerHTML='Время: '+fmtTime(A.time)+'<br>Двери: '+p.doors+'/14 · Ключи: '+p.keys+'<br>Монеты: '+A.meta.coins+' · Рисунки: '+A.meta.drawings+'<br>Записки: '+p.notes+'/5<br>Сложность: '+A.D.label+'<br>Батарея: '+Math.round(p.bat)+' т/с';
    saveGame();
  }else{
    applyVolumes(1);
    if(CORE.S.vol.active&&CORE.S.stage==='explore')A.chaseSrc=music('chase',{volume:CORE.S.vol.state==='chase'?.85:.55,loop:true});
    if(CORE.S.stage==='boss'){A.phaseMusic=0;bossMusicTick();}
    A.amb.nextIn=rnd(4,10);
    startWind();
  }
  snd('btn_click');
}
function die(cause){
  if(A.state!=='play')return;
  const S=CORE.S;
  A.state='dying';S.stage='dying';A.deathCause=cause;
  try{localStorage.removeItem(SAVE_KEY);}catch(x){}
  stopAllGameAudio();
  applyVolumes(1);
  snd('voland_scream',{volume:.9});snd('fall');snd('crash');vib([80,40,160]);
  A.loseSrc=music('lose_theme',{loop:false,volume:.9});
  let dur=6;try{const e=eng();if(e&&e.loadedBuffers&&e.loadedBuffers.lose_theme)dur=e.loadedBuffers.lose_theme.duration;}catch(x){}
  A.deathSeq={wall:0,dur,gn:false,faded:false,done:false,landed:false};
  A.ui.hud.style.transition='opacity .5s';A.ui.hud.style.opacity='0';
  setTimeout(()=>{if(A.ui.hud)A.ui.hud.style.display='none';},500);
  A.ui.stage.classList.add('gray');A.timeScale=.5;
  setTimeout(()=>{if(A.deathSeq&&!A.deathSeq.done)showResults(false);},(dur+3)*1000);
}
function updateDeath(dtReal){
  const s=A.deathSeq;if(!s||s.done)return;
  s.wall+=dtReal;
  const p=CORE.S.pl,g=CORE.groundHeight(p.x,p.z,p.y);
  const k=clamp(s.wall/1.2,0,1),ease=k*k*(3-2*k);
  A.cam.position.x=p.x;A.cam.position.z=p.z;
  A.cam.position.y=Math.max(g+.3,lerp(g+p.eye,g+.3,ease));
  A.cam.rotation.z=lerp(0,1.35,ease);
  A.cam.rotation.x=lerp(p.pitch,.25,ease);
  if(!s.landed&&k>=1){s.landed=true;snd('crash',{volume:.6});vib(60);}
  if(!s.gn&&s.wall>1.0){s.gn=true;A.ui.death.classList.add('show');}
  if(!s.faded&&s.wall>=s.dur-1.5){s.faded=true;A.ui.deathFade.style.opacity='1';}
  if(s.wall>=s.dur+.3)showResults(false);
}
function win(){
  if(A.state!=='play')return;
  A.state='win';CORE.S.stage='win';
  try{localStorage.removeItem(SAVE_KEY);}catch(x){}
  stopAllGameAudio();
  snd('key_exit_take_1');
  A.ui.hud.style.display='none';
  A.ui.stage.classList.add('white');
  setTimeout(()=>showResults(true),1800);
}
function showResults(won){
  if(A.resultsShown)return;A.resultsShown=true;
  if(A.deathSeq)A.deathSeq.done=true;
  stopAllGameAudio();applyVolumes(1);
  A.ui.death.classList.remove('show');
  const p=CORE.S.pl;
  chalkLine(A.ui.resTitle,won?'ТЫ СВОБОДЕН':'ВОЛАНД НАСТИГ ТЕБЯ',18,won?'#ffd9d9':'#ff6b6b');
  A.ui.resInfo.innerHTML='Время: '+fmtTime(A.time)+'<br>Двери: '+p.doors+'/14 · Ключи: '+p.keys+'<br>Монеты: '+A.meta.coins+' · Рисунки: '+A.meta.drawings+'<br>Записки: '+p.notes+'/5<br>Сложность: '+A.D.label+'<br>Итог: '+(won?'ПОБЕГ ИЗ ОСОБНЯКА':'ПОРАЖЕНИЕ');
  A.ui.results.classList.add('show');
}
function exitToMenu(){stopAllGameAudio();Game.stop();import('./menu.js').then(m=>{if(m&&m.Menu)m.Menu.start('title',{veil:'black'});}).catch(()=>location.reload());}
function saveMeta(){try{localStorage.setItem(META_KEY,JSON.stringify(A.meta));}catch(x){}}
function loadMeta(){try{const m=JSON.parse(localStorage.getItem(META_KEY));if(m){A.meta.coins=m.coins||0;A.meta.drawings=m.drawings||0;}}catch(x){}}
function saveGame(){
  if(A.state!=='play')return;
  try{
    const S=CORE.S,p=S.pl;
    localStorage.setItem(SAVE_KEY,JSON.stringify({
      v:80,savedAt:Date.now(),date:Date.now(),act:clamp(Math.floor((p.y+.01)/CORE.FH)+1,1,4),
      time:A.time,seed:A.seed,diff:A.diff,
      keys:p.keys,notes:p.notes,doors:p.doors,exitKey:p.exitKey,fourthKey: false,
      hp: 1,
      flashOnT: 0,
      stam:p.stam,fatigue:p.fatigue,stress:p.stress,bat:p.bat,heat:p.heat,hp:p.hp,hpMax:p.hpMax,
      pl:{x:p.x,y:p.y,z:p.z,yaw:p.yaw,pitch:p.pitch,keys:p.keys,notes:p.notes,doors:p.doors},
      doorsState:S.doors.map(d=>({open:d.open,unlocked:d.unlocked,sealed:d.sealed,chainStage:d.chainStage})),
      taken:S.pickups.map(pk=>pk.taken),
      dropped:S.pickups.filter(pk=>!pk.taken&&pk.dropped).map(pk=>({kind:pk.kind,x:pk.x,y:pk.y,z:pk.z,amount:pk.amount,keyId:pk.keyId})),
      containers:S.containers.map(c=>({opened:c.opened,content:c.content})),
      mirrors:S.mirrors.map(m=>({stress:m.stress,cracked:m.cracked,broken:m.broken,breaks:m.breaks,lastUse:m.lastUse})),
      drawings:S.drawings.map(d=>d.taken),
      props:S.props.map(pr=>({x:pr.x,z:pr.z,fallen:pr.fallen})),
      stage:S.stage,bossHp:S.vol.bossHp,exitChain:S.exitDoor.chainStage,
      meta:{coins:A.meta.coins,drawings:A.meta.drawings}
    }));
  }catch(x){}
}
function loadSave(){try{const s=JSON.parse(localStorage.getItem(SAVE_KEY));return s&&s.v===80?s:null;}catch(x){return null;}}
function applySave(s){
  const S=CORE.S,p=S.pl;
  A.time=s.time||0;S.time=A.time;
  p.x=s.pl.x;p.y=s.pl.y;p.z=s.pl.z;p.yaw=s.pl.yaw;p.pitch=s.pl.pitch||0;
  p.keys=s.keys;p.notes=s.notes;p.doors=s.doors;p.exitKey=s.exitKey;p.fourthKey=!!s.fourthKey;
  p.stam=s.stam;p.fatigue=s.fatigue;p.stress=s.stress;p.bat=s.bat;p.heat=s.heat;
  if(s.hp!=null)p.hp=s.hp;if(s.hpMax!=null)p.hpMax=s.hpMax;
  (s.doorsState||[]).forEach((ds,i)=>{const d=S.doors[i];if(!d)return;d.open=ds.open;d.unlocked=ds.unlocked;d.sealed=ds.sealed;d.chainStage=ds.chainStage||0;d.target=ds.open?1.5:0;d.angle=d.target;if(d.pivot)d.pivot.rotation.y=d.rot+d.angle;});
  (s.taken||[]).forEach((t,i)=>{const pk=S.pickups[i];if(pk&&t){pk.taken=true;}});
  (s.containers||[]).forEach((c,i)=>{if(S.containers[i]){S.containers[i].opened=c.opened;S.containers[i].content=c.content;}});
  (s.mirrors||[]).forEach((m,i)=>{if(S.mirrors[i])Object.assign(S.mirrors[i],m);});
  (s.drawings||[]).forEach((t,i)=>{if(S.drawings[i]&&t)S.drawings[i].taken=true;});
  (s.props||[]).forEach((pr,i)=>{if(S.props[i]){S.props[i].x=pr.x;S.props[i].z=pr.z;S.props[i].fallen=pr.fallen;if(pr.fallen)S.props[i].tip=1;}});
  if(s.meta){A.meta.coins=s.meta.coins||0;A.meta.drawings=s.meta.drawings||0;}
  S.intro.t=CORE.INTRO_T+1;S.intro.done=true;
  if(s.exitChain) S.exitDoor.chainStage=s.exitChain;
  if(s.stage==='boss'){
    S.stage='boss';
    for(const rm of S.rooms){rm.sealed=true;rm.door.sealed=true;rm.door.open=false;rm.door.target=0;rm.door.unlocked=false;}
    S.vol.active=true;S.vol.state='boss';S.vol.x=CORE.tx(-6);S.vol.y=0;S.vol.z=0;
    S.vol.bossMax=S.D.bossHp;S.vol.bossHp=s.bossHp||S.D.bossHp;
    S.vol.phase=S.vol.bossHp<S.vol.bossMax*.45?2:1;S.vol.fireCd=3;
    S.vol.root&&S.vol.root.setEnabled&&S.vol.root.setEnabled(true);
  }else{
    S.stage='explore';
    if(A.time>=CORE.INTRO_T&&!p.fourthKey){CORE.volandFarSpawn();}
  }
}

/* ---------------- ЦИКЛ ---------------- */
function tick(dt,dtReal){
  const S=CORE.S;
  A.time+=dt;
  CORE.update(dt);
  if(A.state==='dying')updateDeath(dtReal);
  for(let i=A.halluc.length-1;i>=0;i--){const h=A.halluc[i];h.life-=dtReal;h.e.style.opacity=clamp(h.life,0,.6);if(h.life<=0){h.e.remove();A.halluc.splice(i,1);}}
  // сердце: только при волнении / сильном испуге
  A.heartT-=dtReal;
  if(A.heartT<=0&&A.state==='play'&&(pStress()>35||S.pl.arrhythmia>0)){
    A.heartT=60/clamp(68+pStress()*1.35+(S.pl.arrhythmia>0?28:0),60,210);
    snd(pStress()>70?'heart_2':'heart_1',{volume:clamp(pStress()/100,.22,.95)});
  }else if(A.heartT<=0)A.heartT=.5;
  ambTick(dt);updateWind(dt);bossMusicTick();
  A.saveT-=dt;if(A.saveT<=0){A.saveT=6;saveGame();}
  R.sync(S,dt,dtReal);
  spatialListener();updateHUD();
}
function pStress(){return CORE.S?CORE.S.pl.stress:0;}
function loop(){
  const now=performance.now();
  let dtReal=(now-A.last)/1000;A.last=now;
  if(!(dtReal>0))dtReal=1/60;if(dtReal>.25)dtReal=.25;
  const dt=dtReal*A.timeScale;
  A.acc+=dt;const F=1/60;let n=0;
  while(A.acc>=F&&n<5){tick(F,dtReal);A.acc-=F;n++;}
  if(n>=5)A.acc=0;
  if(now-A.lastRender>=1000/A.cfg.hz-1){A.lastRender=now;R.render();}
}

/* ---------------- СТАРТ / СТОП ---------------- */
async function start(opts){
  if(A.running)await stop();
  A.opts=opts||{};A.running=true;A.state='boot';A.paused=false;A.timeScale=1;
  A.resultsShown=false;A.deathSeq=null;A.phaseMusic=0;A.halluc.length=0;
  A.diff=CORE.DIFFS[A.opts.difficulty]?A.opts.difficulty:'normal';
  A.D=CORE.DIFFS[A.diff];
  A.seed=(Number(A.opts.seed)||Date.now())>>>0;
  readSettings();loadMeta();stopMenuMusicHard();
  CORE.setEventHandler(handleEvent);
  const IFO=CORE.init(A.seed,A.diff);
  if(!IFO){L('init-fail','не удалось сгенерировать особняк',[],null,'error');return;}
  const host=document.getElementById('game-container')||document.body;
  host.classList.add('active');host.innerHTML='';
  A.root=document.createElement('div');A.root.id='g-root';
  A.root.innerHTML='<div id="g-stage"><canvas id="g-canvas"></canvas></div><style>'+CSS_TEXT+'</style>'+
    '<div id="g-dialog"><span id="dl-who"></span><span id="dl-text"></span><span id="dl-next"></span></div>';
  host.appendChild(A.root);
  A.canvas=A.root.querySelector('#g-canvas');
  await R.loadBabylon();
  R.initEngine(A.canvas);A.eng=R.eng;A.scene=R.scene;A.cam=R.cam;A.cfg=R.cfg;
  makeEcho();
  const ok=await runLoad();
  if(!ok){L('game-load-fail','загрузка не завершена',[],null,'error');return;}
  const sv=(A.opts.resume||A.opts.continue)?loadSave():null;
  if(A.opts.eraseSave){try{localStorage.removeItem(SAVE_KEY);}catch(x){}}
  if(sv)applySave(sv);
  else{A.introSrc=music('amb_noise',{volume:.35,loop:false});}
  applyVolumes(1);
  A.windRecs.length=0;startWind();
  A.last=performance.now();A.lastRender=0;
  A.eng.runRenderLoop(loop);
  A.state='play';CORE.S.state='play';
  toast('Заблудился в лесу... особняк. Открой 14 дверей, балкон, забери ключ 4 этажа и победи Воланда.',6000);
  L('game-start','особняок запущен: '+A.diff+' seed='+A.seed+' sim='+JSON.stringify(IFO.sim),['Game.start()']);
}
function readSettings(){const S=(window.Settings&&window.Settings.current)||{};A.cfg=R.cfg||{};A.cfg.hz=clamp(Number(S.refreshRate)||60,24,144);A.cfg.shadow=({off:0,simple:256,low:512,medium:1024,high:1536,ultra:2048})[S.shadows]??1024;A.cfg.maxZ=({close:70,near:110,far:160,no_simplification:240})[S.drawDistance]||160;A.cfg.renderH=clamp(Number(S.renderHeight)||720,240,2160);}
async function stop(){
  A.running=false;
  try{if(A.eng)A.eng.stopRenderLoop();}catch(x){}
  stopAllGameAudio();
  for(const[t,e,f,o]of A.listeners){try{t.removeEventListener(e,f,o);}catch(x){}}
  A.listeners.length=0;
  for(const t of A.timers){clearTimeout(t);clearInterval(t);}A.timers.length=0;
  if(PENT.raf)cancelAnimationFrame(PENT.raf);PENT.raf=0;
  if(CORE.S&&CORE.S.timers)for(const t of CORE.S.timers)clearInterval(t);
  R.dispose();
  if(A.root){try{A.root.remove();}catch(x){}}
  A.eng=null;A.scene=null;A.cam=null;A.db=null;A.manifest=null;
}

export const Game={start,stop,get state(){return{running:A.running,state:A.state,time:A.time,doors:CORE.S?CORE.S.pl.doors:0};}};
window.Game=Game;
export default Game;

/* ================= CSS ================= */
const CSS_TEXT=`
#g-root{position:fixed;inset:0;background:#000;overflow:hidden;font-family:inherit;}
#g-stage{position:absolute;inset:0;transition:filter .6s ease,opacity .9s ease;}
#g-stage.gray{filter:grayscale(1) brightness(.78);}
#g-stage.white{filter:brightness(9) contrast(.2);}
#g-stage.suck{filter:blur(9px) contrast(1.8) hue-rotate(-20deg);transform:scale(1.12);transition:filter .8s,transform .8s;}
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
#g-health-wrap{display:flex;align-items:center;gap:7px;}
#g-hp-text{font-size:12px;color:#ffe2e2;text-shadow:0 1px 3px #000;letter-spacing:.04em;}
#g-heart-bg{position:relative;display:block;width:46px;height:46px;background-size:contain;background-repeat:no-repeat;background-position:center;filter:drop-shadow(0 0 4px rgba(0,0,0,.8));}
#g-heart{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transform-origin:50% 50%;transition:transform .35s ease;}
#g-battery-wrap{display:flex;align-items:center;gap:6px;}
#g-battery-bar{width:96px;height:16px;border:1px solid #888;border-radius:3px;background:rgba(0,0,0,.45);position:relative;overflow:hidden;}
#g-battery-fill{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#3a8,#5c8);width:100%;transition:width .2s;}
#g-battery-text{font-size:11px;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap;}
#g-info{position:absolute;left:14px;top:calc(12px + env(safe-area-inset-top));font-size:11px;color:#cbb6dd;letter-spacing:.06em;text-shadow:0 1px 3px #000;}
#g-pause{position:absolute;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);pointer-events:auto;background:rgba(20,8,14,.6);border:1px solid #5a2020;color:#ffd9d9;width:40px;height:32px;border-radius:8px;cursor:pointer;font-size:14px;}
#g-reticle{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:28px;height:28px;}
#g-reticle i{position:absolute;inset:0;border:2px solid rgba(255,255,255,.35);border-radius:50%;transition:border-color .15s,transform .15s;}
#g-reticle b{position:absolute;left:50%;top:50%;width:3px;height:3px;margin:-1.5px;border-radius:50%;background:rgba(255,255,255,.7);}
#g-reticle.ok i{border-color:#fff;animation:ret-pulse 1s ease-in-out infinite;}
#g-reticle.locked i{border-color:#ff3333;animation:ret-pulse .6s ease-in-out infinite;}
#g-reticle.progress i{border-color:#ffaa33;animation:ret-pulse .5s ease-in-out infinite;}
@keyframes ret-pulse{0%,100%{transform:scale(1);}50%{transform:scale(1.25);}}
#g-hint{position:absolute;left:50%;top:calc(50% + 28px);transform:translateX(-50%);font-size:12px;color:#ffd9d9;text-shadow:0 1px 3px #000;white-space:nowrap;}
#g-stick{position:absolute;left:20px;bottom:calc(60px + env(safe-area-inset-bottom));width:110px;height:110px;border-radius:46% 54% 52% 48%/50% 46% 54% 50%;background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.28);pointer-events:auto;touch-action:none;box-shadow:inset 0 0 12px rgba(0,0,0,.6);transform:rotate(-2deg);}
#g-stick i{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:52% 48% 50% 50%/48% 52% 46% 54%;background:rgba(255,255,255,.22);border:2px solid rgba(255,255,255,.35);}
#g-btns{position:absolute;right:16px;bottom:calc(60px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;pointer-events:auto;}
#g-btns button{position:relative;width:56px;height:56px;border-radius:48% 52% 50% 50%/52% 48% 54% 46%;background:rgba(20,8,14,.55);border:2px solid rgba(255,120,120,.5);color:#ffd9d9;font-size:20px;cursor:pointer;transition:transform .15s,background .2s;box-shadow:inset 0 0 10px rgba(0,0,0,.6),0 0 6px rgba(255,60,60,.25);overflow:hidden;}
#g-btns button:nth-child(odd){transform:rotate(2deg);}
#g-btns button:nth-child(even){transform:rotate(-2deg);}
#g-btns button.on{background:rgba(255,200,120,.3);border-color:#ffd9d9;}
#g-burst-bar{position:absolute;left:4px;right:4px;bottom:4px;height:5px;background:rgba(0,0,0,.6);border-radius:3px;overflow:hidden;}
#g-burst-bar i{display:block;height:100%;width:100%;background:#ffd27a;}
#g-bossbar{display:none;position:absolute;left:50%;top:calc(52px + env(safe-area-inset-top));transform:translateX(-50%);width:min(64vw,360px);text-align:center;}
#g-boss-name{font-size:12px;letter-spacing:.25em;color:#ff7777;text-shadow:0 1px 3px #000;margin-bottom:4px;}
#g-boss-track{height:10px;border:1px solid #7a2222;background:rgba(0,0,0,.6);border-radius:5px;overflow:hidden;}
#g-boss-fill{height:100%;width:100%;background:linear-gradient(90deg,#8a0000,#ff5522);transition:width .25s;}
#g-dialog{display:none;position:absolute;left:50%;bottom:calc(175px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(86vw,520px);background:rgba(14,6,10,.92);border:1px solid #7a3030;border-radius:10px;padding:14px 18px;color:#f2e6d8;z-index:14;flex-direction:column;gap:8px;}
#g-dialog.show{display:flex;animation:dl-in .35s ease both;}
@keyframes dl-in{from{opacity:0;transform:translate(-50%,12px);}to{opacity:1;transform:translate(-50%,0);}}
#dl-who{font-size:13px;color:#ff5555;letter-spacing:.18em;}
#dl-text{font-size:14px;line-height:1.5;}
#dl-next{font-size:10px;color:#aa9999;text-align:right;}
#g-toast{position:absolute;left:50%;bottom:calc(150px + env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(20,8,14,.85);border:1px solid #5a2020;color:#ffd9d9;padding:8px 16px;border-radius:8px;font-size:13px;opacity:0;transition:opacity .3s;max-width:80vw;text-align:center;}
#g-toast.show{opacity:1;}
#g-vign{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 40%,rgba(120,0,0,.6) 100%);opacity:0;transition:opacity .3s;}
#g-flashfx{position:absolute;inset:0;pointer-events:none;background:rgba(255,255,255,.5);opacity:0;transition:opacity .12s;}
#g-blur{position:absolute;inset:0;pointer-events:none;backdrop-filter:blur(3px);opacity:0;transition:opacity .3s;}
.g-halluc{position:absolute;width:80px;height:140px;background-size:contain;background-repeat:no-repeat;background-position:center;opacity:0;filter:invert(.1) contrast(1.4) brightness(.7);pointer-events:none;}
.g-screamer{position:fixed;inset:0;z-index:45;background-size:contain;background-repeat:no-repeat;background-position:center;background-color:#000;opacity:0;pointer-events:none;filter:contrast(1.6) brightness(1.25);}
.g-screamer.on{opacity:1;}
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
