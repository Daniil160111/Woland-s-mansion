// Блоки/logic.js
// ============================================================================
// Woland's Mansion — ЛОГИКА: игрок, БУ, Воланд, босс, интро, пауза, смерть.
// ----------------------------------------------------------------------------
// КОНТРАКТ с game1.js:
//   Logic{ init(ctx), update(dt, ctx), interact(ctx), flashToggle(ctx),
//          setPaused(b), dispose() }
//   ctx.state.player / boos / voland / boss / mode / time
//   ctx.emit({t:'room'|'damage'|'death'|'win'|'fear'|'streamer'|'toast'|
//             'stuck'|'door'|'coin'|'key'|'boo'|'capture', ...})
//   ctx.hud.{heart, room, stuck, damage, controls, tip, stream, gb}
//   ctx.Physics.{occlude, flashlight, setVacuum, lightning}
//   Mu.play(id, prio, vol) — приоритеты: suck 3 > danger/chase 2 > show 1
// ============================================================================

import { Game1 } from './game1.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndI = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const d2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);

const C = {
  HP_MAX: 100, REGEN_RATE: 0.5, REGEN_DELAY: 10,
  FEAR_LIGHT_CAP: 80, FEAR_HEAVY_CAP: 50,
  PULSE: { normal: 65, light: 120, heavy: 150 },
  SPEED: { normal: 1, fearBoost: 1.25, fearDecay: 0.03, fearMin: 0.8, run: 1.5 },
  INVULN: 1.5, WALK: 3.4,
  WALL_ATT: 0.15, DOOR_ATT: 0.25, FLOOR_ATT: 0.05,
  BOO_HP: [50, 250], BOO_CHASE_ESC: [30, 60], BOO_BREAK: [5, 10], BOO_VOICE: [5, 15],
  BOO_STUN: 3.0, BOO_HIT: 15, BOO_AGRO: 14, BOO_FREEZE_D: 10,
  SUCK_DMG: [0, 10], SUCK_PLAYER_DPS: 10,
  LIGHTNING: [40, 60], SCARY: [30, 45], SCARY_STREAM: 0.4,
  VOLAND_DELAY: 60, VOLAND_BREAK_CH: 0.2, VOLAND_FLANK_CH: 0.2, VOLAND_SEE: 16, VOLAND_HIT: 25,
  SHOWCASE: [0, 2.2, 4.5, 6.5, 8.7, 11.0],
  DOORS_TOTAL: 15, BOO_TOTAL: 10, COIN_TOTAL: 25, KEY_TOTAL: 5,
  ECHO_MIN: 14, ECHO_GAIN: 0.32, ECHO_MS: 120,
  SLEEP_V: 0.06, SLEEP_T: 0.5,
  DEATH: { fall: 0.7, goodnight: 1.5, fadeStart: 6.8, fadeDur: 1.5 },
  WIN: { fadeStart: 3.0, fadeDur: 1.5 },
  ROOM_NAME: { appear: 0.75, hold: 1.5, fade: 1.5 },
  PAUSE_MUTE: 0.3 // цикличные звуки на 30% громкости в паузе
};

// ==================== МОДЕЛЬ БУ (максимально детальная) ====================
function createBooMesh(B, scene, mats, id) {
  const g = new B.TransformNode('boo' + id, scene);

  // Тело — приплюснутая сфера
  const body = B.MeshBuilder.CreateSphere('bb', { diameterX: 1.0, diameterY: 0.95, diameterZ: 0.95, segments: 16 }, scene);
  body.material = mats.boo; body.parent = g;

  // Юбка-хвостик снизу (конус)
  const skirt = B.MeshBuilder.CreateCylinder('bsk', { diameterTop: 0.9, diameterBottom: 0.2, height: 0.5, tessellation: 12 }, scene);
  skirt.material = mats.boo; skirt.position.y = -0.55; skirt.parent = g;

  // Крылышки-руки по бокам
  [-1, 1].forEach(s => {
    const arm = B.MeshBuilder.CreateSphere('ba' + s, { diameterX: 0.4, diameterY: 0.22, diameterZ: 0.26, segments: 10 }, scene);
    arm.material = mats.boo; arm.position.set(s * 0.55, -0.05, 0); arm.rotation.z = s * 0.3; arm.parent = g;
  });

  // Брови-дуги (злые, нависающие)
  [-1, 1].forEach(s => {
    const brow = B.MeshBuilder.CreateBox('brw' + s, { width: 0.3, height: 0.05, depth: 0.06 }, scene);
    brow.material = mats.booBrow; brow.position.set(s * 0.18, 0.28, 0.42); brow.rotation.z = s * 0.5; brow.parent = g;
  });

  // Глаза — чёрные миндалевидные
  [-1, 1].forEach(s => {
    const eye = B.MeshBuilder.CreateSphere('eye' + s, { diameterX: 0.12, diameterY: 0.2, diameterZ: 0.1, segments: 10 }, scene);
    eye.material = mats.dark; eye.position.set(s * 0.18, 0.12, 0.44); eye.parent = g;
    // Блик на глазу
    const shine = B.MeshBuilder.CreateSphere('esh' + s, { diameter: 0.04 }, scene);
    shine.material = mats.mirror; shine.position.set(s * 0.15, 0.16, 0.5); shine.parent = g;
  });

  // Рот — красный открытый
  const mouth = B.MeshBuilder.CreateSphere('mo', { diameterX: 0.5, diameterY: 0.42, diameterZ: 0.2, segments: 12 }, scene);
  mouth.material = mats.booMouth; mouth.position.set(0, -0.18, 0.4); mouth.parent = g;

  // Клыки
  [-1, 1].forEach(s => {
    const fang = B.MeshBuilder.CreateCylinder('fang' + s, { height: 0.16, diameterTop: 0, diameterBottom: 0.09, tessellation: 6 }, scene);
    fang.material = mats.booFang; fang.position.set(s * 0.12, -0.02, 0.46); fang.rotation.x = Math.PI; fang.parent = g;
  });

  // Язык
  const tongue = B.MeshBuilder.CreateSphere('tg', { diameterX: 0.26, diameterY: 0.12, diameterZ: 0.16, segments: 8 }, scene);
  tongue.material = mats.booTongue; tongue.position.set(0, -0.34, 0.44); tongue.parent = g;

  // Свечение (GlowLayer подхватит emissive)
  body.material = mats.boo;

  return { root: g, body, skirt, mouth, tongue, parts: { body, skirt, mouth, tongue } };
}

// ==================== АНИМАЦИИ БУ ====================
class BooAnim {
  constructor(boo) { this.boo = boo; this.t = 0; this.phase = 'idle'; this.spin = 0; this.shrink = 1; }
  update(dt, state) {
    this.t += dt;
    const m = this.boo.mesh; if (!m) return;
    switch (state) {
      case 'idle':
        // Покачивание + лёгкое парение
        m.position.y = this.boo.y + Math.sin(this.t * 2) * 0.12;
        m.rotation.z = Math.sin(this.t * 1.5) * 0.05;
        m.scaling.set(1, 1, 1);
        break;
      case 'chase':
        // Наклон вперёд + быстрое парение
        m.position.y = this.boo.y + Math.sin(this.t * 4) * 0.18;
        m.rotation.z = Math.sin(this.t * 3) * 0.08;
        m.rotation.x = 0.15; // наклон вперёд
        m.scaling.set(1, 1, 1);
        break;
      case 'stunned':
        // Тряска
        m.rotation.z = Math.sin(this.t * 26) * 0.18;
        m.position.y = this.boo.y + Math.sin(this.t * 8) * 0.05;
        m.scaling.set(1, 1, 1);
        break;
      case 'suck':
        // Вращение + сжатие
        this.spin += dt * (4 + this.boo._pull * 8);
        m.rotation.y = this.spin;
        this.shrink = Math.max(0.12, this.boo.hp / this.boo.maxHp);
        m.scaling.set(this.shrink, this.shrink, this.shrink);
        m.position.y = this.boo.y;
        break;
      case 'frozen':
        // Застывший
        m.rotation.z = 0; m.rotation.x = 0;
        m.scaling.set(1, 1, 1);
        break;
      case 'captured':
        // Исчезновение
        m.setEnabled(false);
        break;
    }
  }
}

// ==================== ИГРОК ====================
class Player {
  constructor(x, z, floor) {
    this.x = x; this.z = z; this.floor = floor;
    this.yaw = 0; this.pitch = 0;
    this.health = new HealthSystem();
    this.flashlightOn = false;
    this.vacuumOn = false;
    this.bob = 0; this.stepAcc = 0;
    this.alive = true;
    this._lastRoom = null;
  }
}

class HealthSystem {
  constructor() {
    this.hp = C.HP_MAX; this.cap = C.HP_MAX;
    this.pulse = C.PULSE.normal; this.targetPulse = C.PULSE.normal;
    this.fear = 0; this.fearTimer = 0; this.regenTimer = 0;
    this.beatPhase = 0; this.invuln = 0; this.speedMul = 1; this.speedTimer = 0;
    this.stamina = 100; this.running = false;
    this.heartGain = 0;
  }
  update(dt) {
    this.pulse = lerp(this.pulse, this.targetPulse, dt * 2.2);
    if (this.fear > 0) {
      this.fearTimer -= dt; this.speedTimer += dt;
      this.speedMul = Math.max(C.SPEED.fearMin, C.SPEED.fearBoost - C.SPEED.fearDecay * this.speedTimer);
      if (this.fearTimer <= 0) { this.fear = 0; this.targetPulse = C.PULSE.normal; this.cap = C.HP_MAX; this.regenTimer = C.REGEN_DELAY; }
    } else {
      this.speedMul = lerp(this.speedMul, C.SPEED.normal, dt * 2);
      if (this.regenTimer > 0) this.regenTimer -= dt;
      else if (this.hp < this.cap) {
        const before = this.hp;
        this.hp = Math.min(this.cap, this.hp + C.REGEN_RATE * dt);
        if (Math.floor(this.hp) > Math.floor(before) && Math.random() < 0.4) {
          try { Game1.Sfx?.play('heal', { vol: 0.25 }); } catch (e) {}
        }
      }
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.running && this.hp > 0) { this.stamina = Math.max(0, this.stamina - 22 * dt); if (this.stamina <= 0) this.running = false; }
    else this.stamina = Math.min(100, this.stamina + 16 * dt);
    const bps = this.pulse / 60;
    this.beatPhase += dt * bps;
    if (this.beatPhase >= 1) {
      this.beatPhase -= 1;
      const wantGain = clamp((this.pulse - 80) / 60, 0, 1);
      this.heartGain = lerp(this.heartGain, wantGain, dt * 1.4);
      if (this.heartGain > 0.05) Game1.Sfx?.heart(this.pulse > 100);
    }
  }
  takeDamage(amount) { if (this.invuln > 0) return false; this.hp = Math.max(0, this.hp - amount); this.invuln = C.INVULN; return true; }
  applyFear(level) {
    this.fear = level; this.fearTimer = C.REGEN_DELAY;
    this.targetPulse = level === 2 ? C.PULSE.heavy : C.PULSE.light;
    this.cap = level === 2 ? C.FEAR_HEAVY_CAP : C.FEAR_LIGHT_CAP;
    this.hp = Math.min(this.hp, this.cap);
    this.speedMul = C.SPEED.fearBoost; this.speedTimer = 0;
    try { Game1.Sfx?.play('heart_jump', { vol: 0.9 }); } catch (e) {}
  }
  getSpeed() { return this.speedMul * (this.running && this.stamina > 0 ? C.SPEED.run : 1); }
}

// ==================== БУ ====================
class Boo {
  constructor(B, scene, mats, id, room, floor) {
    this.id = id; this.room = room; this.floor = floor;
    const r = Game1.ctx?.MapData?.floors?.[floor]?.rooms?.find(x => x.id === room);
    this.cx = r ? r.x + r.w / 2 : 0; this.cz = r ? r.z + r.d / 2 : 0;
    this.x = this.cx; this.z = this.cz; this.y = 1.4;
    this.hp = rnd(...C.BOO_HP); this.maxHp = this.hp;
    this.state = 'idle'; this.chaseT = 0; this.voiceT = rnd(...C.BOO_VOICE);
    this.suckT = 0; this.stunT = 0; this.wobble = rnd(0, 6.28);
    this.driftA = rnd(0, 6.28); this.driftR = r ? Math.min(r.w, r.d) / 2 - 0.6 : 1;
    this._pull = 0; this.latch = false; this.idleT = 0;
    this.meshData = createBooMesh(B, scene, mats, id);
    this.mesh = this.meshData.root;
    this.anim = new BooAnim(this);
  }
  inRoom(x, z) {
    const r = Game1.ctx?.MapData?.floors?.[this.floor]?.rooms?.find(r => r.id === this.room);
    if (!r) return false;
    return x >= r.x + 0.3 && x <= r.x + r.w - 0.3 && z >= r.z + 0.3 && z <= r.z + r.d - 0.3;
  }
  update(dt, p, game) {
    if (this.state === 'captured') { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    this.wobble += dt * 3;
    const dd = d2(this.x, this.z, p.x, p.z);
    const sameFloor = p.floor === this.floor;
    const sameRoom = sameFloor && game.roomAt(p.x, p.z, p.floor)?.id === this.room;
    // Фонарь в конусе взгляда = оглушение
    let lit = false;
    if (p.flashlightOn && sameFloor && sameRoom) {
      const ang = Math.atan2(this.x - p.x, this.z - p.z);
      let diff = Math.abs(((ang - p.yaw) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      lit = diff < 0.6 && dd < C.BOO_FREEZE_D;
    }
    this.anim.update(dt, this.state);
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.stunT <= 0 && this.state === 'stunned') { this.state = sameRoom ? 'chase' : 'idle'; }
    }
    switch (this.state) {
      case 'idle':
        this.driftA += dt * 0.6;
        const tx = this.cx + Math.cos(this.driftA) * this.driftR;
        const tz = this.cz + Math.sin(this.driftA * 0.8) * this.driftR;
        if (this.inRoom(tx, tz)) { this.x = lerp(this.x, tx, dt * 1.5); this.z = lerp(this.z, tz, dt * 1.5); }
        if (lit) { this.state = 'stunned'; this.stunT = C.BOO_STUN; }
        else if (sameRoom && dd < C.BOO_AGRO && !p.flashlightOn) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); }
        break;
      case 'chase':
        this.chaseT += dt;
        if (lit) { this.state = 'stunned'; this.stunT = C.BOO_STUN; break; }
        if (!sameRoom) { this.state = 'frozen'; game.stopDanger(); break; }
        const ang = Math.atan2(p.z - this.z, p.x - this.x) + rnd(-0.8, 0.8);
        const sp = 2.5 * dt;
        const nx = this.x + Math.cos(ang) * sp, nz = this.z + Math.sin(ang) * sp;
        if (this.inRoom(nx, nz)) { this.x = nx; this.z = nz; }
        else { const a2 = ang + (Math.random() < 0.5 ? 1.3 : -1.3);
          const tx2 = this.x + Math.cos(a2) * sp, tz2 = this.z + Math.sin(a2) * sp;
          if (this.inRoom(tx2, tz2)) { this.x = tx2; this.z = tz2; } }
        this.voiceT -= dt;
        if (this.voiceT <= 0) { this.voiceT = rnd(...C.BOO_VOICE);
          try { Game1.Sfx?.play('boo_' + rndI(1, 7), { pos: { x: this.x, y: (this.floor - 1) * 4 + 1.4, z: this.z, f: this.floor }, vol: 0.9 }); } catch (e) {} }
        if (this.chaseT > rnd(...C.BOO_CHASE_ESC) && dd > 6) { this.escape(game); break; }
        if (dd < 2.8 && p.vacuumOn && this.stunT > 0) { this.state = 'suck'; this.suckT = 0; this.latch = true;
          try { Game1.Sfx?.play('boo_suck', { vol: 1 }); } catch (e) {} }
        if (dd < 1.4 && p.health.invuln <= 0) { if (p.health.takeDamage(C.BOO_HIT)) { game.onDamage(); p.health.applyFear(1); } }
        break;
      case 'stunned':
        if (!sameRoom) { this.state = 'frozen'; game.stopDanger(); break; }
        if (dd < 2.8 && p.vacuumOn) { this.state = 'suck'; this.suckT = 0; this.latch = true;
          try { Game1.Sfx?.play('boo_suck', { vol: 1 }); } catch (e) {} }
        break;
      case 'frozen':
        if (sameRoom && !lit && dd < C.BOO_AGRO) { this.state = 'chase'; this.chaseT = 0; game.startDanger(); }
        break;
      case 'suck': this.updateSuck(dt, p, game); break;
    }
  }
  updateSuck(dt, p, game) {
    this._pull = game.suckPull;
    this.anim.update(dt, 'suck');
    if (this._pull > 0.12) {
      this.hp -= lerp(C.SUCK_DMG[0], C.SUCK_DMG[1], this._pull) * dt;
      this.x = lerp(this.x, p.x, dt * 1.4); this.z = lerp(this.z, p.z, dt * 1.4);
      if (this.hp <= 0) { this.state = 'captured'; game.booCaptured(this); return; }
    } else {
      const ang = Math.atan2(this.z - p.z, this.x - p.x);
      p.x += Math.cos(ang) * 0.9 * dt; p.z += Math.sin(ang) * 0.9 * dt;
      p.health.hp = Math.max(0, p.health.hp - C.SUCK_PLAYER_DPS * dt);
      game.onDamageSoft();
      this.suckT += dt;
      const nearWall = !this.inRoom(this.x + Math.cos(ang) * 0.6, this.z + Math.sin(ang) * 0.6);
      if (this.suckT > rnd(...C.BOO_BREAK) || nearWall) {
        if (Math.random() < 0.5) this.escape(game);
        else { this.state = 'chase'; this.chaseT = 0; }
        this.suckT = 0; game.suckPull = 0; this.latch = false;
        try { Game1.Sfx?.play('boo_vanish', { pos: { x: this.x, y: (this.floor - 1) * 4 + 1.4, z: this.z, f: this.floor }, vol: 0.7 }); } catch (e) {}
      }
    }
    if (!p.vacuumOn) {
      game.suckPull = 0; this.latch = false;
      if (Math.random() < 0.5) this.escape(game);
      else { this.state = 'chase'; this.chaseT = 0; }
    }
  }
  escape(game) { this.state = 'idle'; this.suckT = 0; this.latch = false;
    if (this.mesh) this.mesh.scaling.set(1, 1, 1); game.stopDanger();
    try { Game1.Sfx?.play('boo_vanish', { pos: { x: this.x, y: (this.floor - 1) * 4 + 1.4, z: this.z, f: this.floor }, vol: 0.8 }); } catch (e) {} }
  stun() { if (this.state === 'chase') { this.state = 'stunned'; this.stunT = C.BOO_STUN; } }
}

// ==================== ВОЛАНД (НЕ босс!) ====================
class Voland {
  constructor(B, scene, mats) {
    this.floor = 3; this.x = 12; this.z = 12; this.state = 'patrol';
    this.target = null; this.lastSeen = null; this.memT = 0; this.chaseT = 0;
    this.doorT = 0; this.spawned = false; this.flankT = 0; this.curRoom = '3-st';
    this.mesh = this._buildMesh(B, scene, mats);
    this.mesh.setEnabled(false);
  }
  _buildMesh(B, scene, mats) {
    const g = new B.TransformNode('voland', scene);
    const body = B.MeshBuilder.CreateCylinder('vb', { diameterTop: 0.6, diameterBottom: 1.0, height: 1.9, tessellation: 14 }, scene);
    body.material = mats.vol; body.position.y = 0.95; body.parent = g;
    const head = B.MeshBuilder.CreateSphere('vh', { diameter: 0.5, segments: 12 }, scene);
    head.material = mats.vol; head.position.y = 2.1; head.parent = g;
    const hat = B.MeshBuilder.CreateCylinder('vht', { diameter: 0.55, height: 0.5, tessellation: 12 }, scene);
    hat.material = mats.vol; hat.position.y = 2.5; hat.parent = g;
    const brim = B.MeshBuilder.CreateCylinder('vbr', { diameter: 0.9, height: 0.06, tessellation: 14 }, scene);
    brim.material = mats.vol; brim.position.y = 2.3; brim.parent = g;
    const e1 = B.MeshBuilder.CreateSphere('ve1', { diameter: 0.1 }, scene);
    e1.material = mats.volEye; e1.position.set(-0.12, 2.15, 0.22); e1.parent = g;
    const e2 = B.MeshBuilder.CreateSphere('ve2', { diameter: 0.1 }, scene);
    e2.material = mats.volEye; e2.position.set(0.12, 2.15, 0.22); e2.parent = g;
    return g;
  }
  pickTarget(game) {
    const fls = Object.keys(Game1.ctx?.MapData?.floors || {}).map(Number);
    this.floor = pick(fls);
    const rooms = Game1.ctx?.MapData?.floors?.[this.floor]?.rooms || [];
    const r = pick(rooms);
    this.target = { x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.id };
    this.curRoom = r.id;
    this.x = this.target.x; this.z = this.target.z;
  }
  update(dt, p, game) {
    if (!this.spawned) { if (this.mesh) this.mesh.setEnabled(false); return; }
    if (this.mesh) this.mesh.setEnabled(true);
    const dd = d2(this.x, this.z, p.x, p.z);
    const same = p.floor === this.floor;
    const sameRoom = same && game.roomAt(p.x, p.z, p.floor)?.id === this.curRoom;
    const yBase = (this.floor - 1) * 4;
    if (this.mesh) this.mesh.position.set(this.x, yBase + 0.05, this.z);
    switch (this.state) {
      case 'patrol':
        if (!this.target || d2(this.x, this.z, this.target.x, this.target.z) < 1.2) this.pickTarget(game);
        { const a = Math.atan2(this.target.z - this.z, this.target.x - this.x);
          this.x += Math.cos(a) * 1.4 * dt; this.z += Math.sin(a) * 1.4 * dt; this.curRoom = this.target.room; }
        this.doorT -= dt;
        if (this.doorT <= 0) { this.doorT = 3;
          for (const [, d] of game.doors) {
            const dn = d.node.position;
            if (d.room === this.curRoom && d2(dn.x, dn.z, this.x, this.z) < 2.6) {
              if (d.closed && !d.locked) { d.closed = false; d.target = 1;
                try { Game1.Sfx?.play('door_open_1', { pos: { x: dn.x, y: yBase + 1.4, z: dn.z, f: this.floor }, vol: 0.8 }); } catch (e) {} }
            } else if (!d.closed && d2(dn.x, dn.z, this.x, this.z) < 4.5) {
              d.closed = true; d.target = 0;
              try { Game1.Sfx?.play('door_close_' + rndI(1, 2), { pos: { x: dn.x, y: yBase + 1.4, z: dn.z, f: this.floor }, vol: 0.7 }); } catch (e) {} }
          } }
        if (same && Math.random() < C.VOLAND_BREAK_CH * dt)
          try { Game1.Sfx?.play(pick(['break_1', 'fall', 'crash']), { pos: { x: this.x + rnd(-6, 6), z: this.z + rnd(-6, 6), f: this.floor, y: yBase + 1.4 }, vol: 0.8 }); } catch (e) {}
        if (sameRoom && dd < C.VOLAND_SEE) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; this.chaseT = 0;
          game.startDanger();
          try { Game1.Sfx?.play('voland_hit_1', { pos: { x: this.x, y: yBase + 1.4, z: this.z, f: this.floor }, vol: 0.9 }); } catch (e) {} }
        break;
      case 'chase':
        this.chaseT += dt; this.memT += dt;
        if (sameRoom && dd < 14) { this.lastSeen = { x: p.x, z: p.z }; this.memT = 0;
          const a = Math.atan2(p.z - this.z, p.x - this.x);
          this.x += Math.cos(a) * 2.7 * dt; this.z += Math.sin(a) * 2.7 * dt;
          if (dd < 1.6 && p.health.invuln <= 0) { if (p.health.takeDamage(C.VOLAND_HIT)) { game.onDamage(); p.health.applyFear(2); }
            this.x -= Math.cos(a) * 2; this.z -= Math.sin(a) * 2; }
        } else {
          if (this.lastSeen) { const a = Math.atan2(this.lastSeen.z - this.z, this.lastSeen.x - this.x);
            this.x += Math.cos(a) * 2.2 * dt; this.z += Math.sin(a) * 2.2 * dt; }
          if (this.memT > 10) { game.stopDanger();
            if (Math.random() < C.VOLAND_FLANK_CH) { this.state = 'flank'; this.flankT = 0; }
            else { this.state = 'patrol'; this.target = null; } }
        }
        break;
      case 'flank':
        this.flankT += dt;
        { const a = Math.atan2(p.z - this.z, p.x - this.x) + Math.PI / 2;
          this.x += Math.cos(a) * 2.9 * dt; this.z += Math.sin(a) * 2.9 * dt;
          if (this.flankT > 6) { this.state = 'chase'; this.lastSeen = { x: p.x, z: p.z }; this.memT = 0; } }
        break;
    }
    if (this.mesh) this.mesh.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
  }
}

// ==================== ГЛАВНЫЙ ЛОГИК ====================
export const Logic = {
  _timers: [], _listeners: [],
  _paused: false, _frozenSources: [],
  _volandTimer: 0, _scaryTimer: 0, _lightningTimer: 0,
  _noiseSrc: null, _windHallSrc: null, _windRoomSrc: null,
  _showcaseT: 0, _ctrlOn: false,
  _deathT: 0, _deathPhase: 0, _fadeT: undefined, _resShown: undefined,
  _lastRoom: '',

  init(ctx) {
    this.ctx = ctx;
    ctx.state.player = new Player(ctx.MapData?.spawn?.x || 2.5, ctx.MapData?.spawn?.z || 21, 1);
    ctx.state.player.yaw = ctx.MapData?.spawn?.yaw || Math.PI;
    ctx.state.boos = [];
    ctx.state.voland = new Voland(ctx.B, ctx.scene, ctx.mats);
    ctx.state.boss = null; // босс будет позже
    ctx.state.mode = 'intro';
    this._volandTimer = C.VOLAND_DELAY;
    this._scaryTimer = rnd(...C.SCARY);
    this._lightningTimer = rnd(...C.LIGHTNING);
    this._lastRoom = '';
    // Спавн БУ
    const pool = (Object.values(ctx.MapData?.floors || {}).flatMap(f => f.rooms))
      .filter(o => o.type !== 'stairs' && o.type !== 'attic' && o.type !== 'balcony');
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, C.BOO_TOTAL);
    ctx.state.boos = shuffled.map((o, i) => new Boo(ctx.B, ctx.scene, ctx.mats, i, o.id, parseInt(o.id[0])));
    L('logic-init', 'логика инициализирована', ['Logic.init()']);
  },

  update(dt, ctx) {
    if (this._paused) return;
    const p = ctx.state.player;
    if (!p) return;
    // Движение
    this._movePlayer(dt, p, ctx);
    // Здоровье
    p.health.update(dt);
    // БУ
    for (const b of ctx.state.boos) b.update(dt, p, ctx);
    // Воланд
    this._updateVoland(dt, p, ctx);
    // Окружение
    this._updateWeather(dt, p, ctx);
    // Смена комнаты
    const r = ctx.roomAt?.(p.x, p.z, p.floor);
    if (r && r.id !== this._lastRoom) {
      this._lastRoom = r.id;
      ctx.emit({ t: 'room', name: r.name });
      // Заморозка БУ вне комнаты
      for (const b of ctx.state.boos) {
        if (b.floor === p.floor && b.room !== r.id && (b.state === 'chase' || b.state === 'suck' || b.state === 'stunned')) {
          b.state = 'frozen'; b.suckT = 0; if (b.mesh) b.mesh.scaling.set(1, 1, 1); ctx.stopDanger?.();
        }
      }
      // Ветер в комнатах с окнами
      if (r.windows && r.windows.length) {
        const w = ctx.windows?.find(ww => ww.floor === p.floor);
        if (w) ctx.atm?.loop?.('wind_' + rndI(1, 4), { x: w.x, z: w.z, floor: w.floor, room: r.id }, 0.45);
      }
    }
    // Проверка смерти/победы
    if (p.health.hp <= 0 && p.alive) ctx.emit({ t: 'death' });
    if (ctx.stats?.boos >= C.BOO_TOTAL && ctx.stats?.keys >= C.KEY_TOTAL) ctx.emit({ t: 'win' });
  },

  _movePlayer(dt, p, ctx) {
    const k = ctx._keys || {};
    const j = ctx._jv || { x: 0, y: 0 };
    let f = 0, s = 0;
    if (k.KeyW || k.ArrowUp) f += 1; if (k.KeyS || k.ArrowDown) f -= 1;
    if (k.KeyD || k.ArrowRight) s += 1; if (k.KeyA || k.ArrowLeft) s -= 1;
    if (Math.abs(j.y) > 0.15) f -= j.y; if (Math.abs(j.x) > 0.15) s += j.x;
    const sp = C.WALK * p.health.getSpeed() * dt;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let vx = fx * f + rx * s, vz = fz * f + rz * s;
    const len = Math.hypot(vx, vz);
    if (len > 0) { vx = vx / len * sp; vz = vz / len * sp; }
    if (ctx.canStand?.(p.x + vx, p.z, p.floor)) p.x += vx;
    if (ctx.canStand?.(p.x, p.z + vz, p.floor)) p.z += vz;
    if (len > 0) {
      p.bob += dt * (p.health.running ? 14 : 9);
      p.stepAcc += dt * (p.health.running ? 2.4 : 1.6);
      if (p.stepAcc > 1) { p.stepAcc = 0;
        const r = ctx.roomAt?.(p.x, p.z, p.floor);
        const kind = r && r.type === 'lux' ? 'carpet' : r && (r.type === 'toilet' || r.type === 'stairs' || r.type === 'balcony') ? 'stone' : 'wood';
        try { Game1.Sfx?.step(kind); } catch (e) {} }
    }
  },

  _updateVoland(dt, p, ctx) {
    if (!ctx.state.voland.spawned) {
      this._volandTimer -= dt;
      if (this._volandTimer <= 0) {
        ctx.state.voland.spawned = true;
        ctx.state.voland.floor = p.floor === 3 ? 1 : 3;
        ctx.state.voland.pickTarget(ctx);
        try { Game1.Sfx?.play('scary_1', { pos: { x: ctx.state.voland.x, z: ctx.state.voland.z, f: ctx.state.voland.floor, y: (ctx.state.voland.floor - 1) * 4 + 1.4 }, vol: 1 }); } catch (e) {}
      }
    }
    ctx.state.voland.update(dt, p, ctx);
  },

  _updateWeather(dt, p, ctx) {
    this._lightningTimer -= dt;
    if (this._lightningTimer <= 0) { this._lightningTimer = rnd(...C.LIGHTNING); ctx.lightning?.(); }
    this._scaryTimer -= dt;
    if (this._scaryTimer <= 0) { this._scaryTimer = rnd(...C.SCARY);
      if (Math.random() < C.SCARY_STREAM) { p.health.applyFear(2); ctx.emit({ t: 'streamer' }); }
      else try { Game1.Sfx?.play('scary_' + rndI(2, 11), { pos: { x: p.x + rnd(-8, 8), z: p.z + rnd(-8, 8), f: p.floor, y: (p.floor - 1) * 4 + 1.4 }, vol: 0.7 }); } catch (e) {} }
  },

  interact(ctx) {
    ctx.interact?.();
  },

  flashToggle(ctx) {
    // Обработка в game1.js
  },

  setPaused(b) {
    this._paused = b;
    const eng = Game1.Sfx?.E?.();
    if (!eng?.ctx) return;
    if (b) {
      // Заморозить короткие источники, приглушить цикличные
      for (const [id, src] of eng._chains || []) {
        if (src.loop) {
          // Цикличные — на 30% громкости
          if (src.g?.gain) try { src.g.gain.setTargetAtTime((src._origVol || 1) * C.PAUSE_MUTE, eng.ctx.currentTime, 0.3); } catch (e) {}
        } else {
          // Короткие — пауза
          try { src.src.pause(); this._frozenSources.push(src.src); } catch (e) {}
        }
      }
    } else {
      // Разморозить
      for (const s of this._frozenSources) { try { s.play(); } catch (e) {} }
      this._frozenSources = [];
      for (const [id, src] of eng._chains || []) {
        if (src.loop && src.g?.gain) {
          try { src.g.gain.setTargetAtTime(src._origVol || 1, eng.ctx.currentTime, 0.3); } catch (e) {}
        }
      }
    }
  },

  dispose() {
    this._timers.forEach(t => clearTimeout(t));
    this._timers = [];
    this._listeners.forEach(([n, f, t]) => { try { (t || document).removeEventListener(n, f); } catch (e) {} });
    this._listeners = [];
    this._frozenSources.forEach(s => { try { s.pause(); } catch (e) {} });
    this._frozenSources = [];
    L('logic-dispose', 'логика уничтожена', ['Logic.dispose()']);
  }
};

window.Logic = Logic;
export default Logic;
