// Блоки/physics.js
// ============================================================================
// Woland's Mansion — ФИЗИКА: звук (окклюзия), свет (фонарик/молнии),
// коллизии, трассировка лучей, частицы.
// Контракт: Physics{init, occlude, los, flashlight, setVacuum, lightning, update, dispose}
// ============================================================================

import { Game1 } from './game1.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const d2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);

// Константы физики
const PHYS = {
  WALL_ATT: 0.15,      // затухание через стену (15%)
  DOOR_ATT: 0.25,      // затухание через дверь (25%)
  FLOOR_ATT: 0.05,     // затухание через пол/потолок (5%)
  WALL_LPF: 2400,      // lowpass фильтр для стены
  DOOR_LPF: 1600,      // lowpass фильтр для двери
  FLOOR_LPF: 4600,     // lowpass фильтр для пола
  FLASH_RANGE: 12,     // дальность фонарика
  FLASH_ANGLE: 0.5,    // угол конуса (радианы)
  VAC_RANGE: 3.2,      // дальность пылесоса
  VAC_ANGLE: 0.62,     // угол конуса пылесоса
  LIGHTNING_INT: 1.6,  // интенсивность молнии
  LIGHTNING_DUR: 0.18, // длительность вспышки (сек)
  DUST_RATE: 80,       // частиц пыли в секунду
  VAC_RATE: 200        // частиц всасывания в секунду
};

// ==================== ФИЗИКА ЗВУКА (окклюзия) ====================
function occlude(from, to, doors) {
  const result = { wall: false, door: false, floor: false, gain: 1, lp: 20000 };
  
  // Разные этажи
  if (from.floor !== to.floor) {
    result.floor = true;
    result.gain *= (1 - PHYS.FLOOR_ATT);
    result.lp = Math.min(result.lp, PHYS.FLOOR_LPF);
    return result;
  }
  
  // Проверка стен и дверей на пути
  if (!doors || !doors.size) return result;
  
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.1) return result;
  
  const nx = dx / len;
  const nz = dz / len;
  
  // Проходим по лучу с шагом 0.5м
  for (let t = 0.5; t < len; t += 0.5) {
    const px = from.x + nx * t;
    const pz = from.z + nz * t;
    
    // Проверяем все двери
    for (const [, door] of doors) {
      if (door.floor !== from.floor) continue;
      const dd = Math.hypot(door.x - px, door.z - pz);
      if (dd < 0.8) {
        if (door.closed) {
          result.door = true;
          result.gain *= (1 - PHYS.DOOR_ATT);
          result.lp = Math.min(result.lp, PHYS.DOOR_LPF);
        } else {
          // Открытая дверь — небольшое затухание
          result.gain *= 0.95;
        }
      }
    }
  }
  
  // Если не прошли через дверь — значит через стену
  if (!result.door && result.gain < 0.99) {
    result.wall = true;
  }
  
  return result;
}

// ==================== LINE OF SIGHT (прямая видимость) ====================
function los(a, b, floor, walls) {
  if (a.floor !== floor || b.floor !== floor) return false;
  
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.1) return true;
  
  const nx = dx / len;
  const nz = dz / len;
  
  // Проверяем пересечение со стенами
  if (walls) {
    for (const wall of walls) {
      if (wall.floor !== floor) continue;
      // AABB проверка
      const wx = wall.x || 0;
      const wz = wall.z || 0;
      const ww = wall.w || 0.3;
      const wd = wall.d || 0.3;
      
      // Упрощённая проверка пересечения луча с прямоугольником
      const t1 = (wx - a.x) / nx;
      const t2 = (wx + ww - a.x) / nx;
      const t3 = (wz - a.z) / nz;
      const t4 = (wz + wd - a.z) / nz;
      
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
      
      if (tmin < tmax && tmin > 0 && tmin < len) {
        return false; // Стена блокирует
      }
    }
  }
  
  return true;
}

// ==================== ФОНАРИК (конус света) ====================
function flashlight(on, camera, flash, flashCone, B) {
  if (!flash || !flashCone) return;
  
  flash.setEnabled(on);
  flashCone.setEnabled(on);
  
  if (on && camera) {
    // Позиция фонарика = позиция камеры
    flash.position.copyFrom(camera.position);
    
    // Направление = направление камеры
    const dir = new B.Vector3(
      Math.sin(camera.rotation.y) * Math.cos(camera.rotation.x),
      -Math.sin(camera.rotation.x),
      Math.cos(camera.rotation.y) * Math.cos(camera.rotation.x)
    );
    flash.direction.copyFrom(dir);
    
    // Конус света (визуальный)
    flashCone.position.copyFrom(camera.position);
    flashCone.rotation.copyFrom(camera.rotation);
    flashCone.rotate(B.Axis.X, Math.PI / 2, B.Space.LOCAL);
    flashCone.translate(B.Axis.Z, 5, B.Space.LOCAL);
  }
}

// ==================== ПЫЛЕСОС (конус всасывания + частицы) ====================
function setVacuum(on, camera, vacSystem, B) {
  if (!vacSystem) return;
  
  if (on && camera) {
    // Эмиттер частиц перед камерой
    const dir = new B.Vector3(
      Math.sin(camera.rotation.y) * Math.cos(camera.rotation.x),
      -Math.sin(camera.rotation.x),
      Math.cos(camera.rotation.y) * Math.cos(camera.rotation.x)
    );
    
    vacSystem.emitter = new B.Vector3(
      camera.position.x + dir.x * 0.6,
      camera.position.y + dir.y * 0.6 - 0.2,
      camera.position.z + dir.z * 0.6
    );
    
    // Направление потока
    vacSystem.direction1 = new B.Vector3(-dir.x * 6, -dir.y * 6, -dir.z * 6);
    vacSystem.direction2 = new B.Vector3(-dir.x * 10, -dir.y * 10, -dir.z * 10);
    vacSystem.emitRate = PHYS.VAC_RATE;
  } else {
    vacSystem.emitRate = 0;
  }
}

// ==================== МОЛНИЯ (вспышка света) ====================
function lightning(windows, playerFloor, ambLight, pipe, B) {
  if (!windows || !windows.length) return;
  
  // Находим окна на этаже игрока
  const floorWindows = windows.filter(w => w.floor === playerFloor);
  if (!floorWindows.length) return;
  
  // Вспышка на всех окнах
  for (const w of floorWindows) {
    if (w.mesh && w.mesh.material) {
      w.mesh.material.emissiveColor = new B.Color3(0.95, 0.97, 1.0);
    }
  }
  
  // Усиливаем ambient свет
  if (ambLight) ambLight.intensity = PHYS.LIGHTNING_INT;
  
  // Усиливаем exposure (если есть post-processing)
  if (pipe && pipe.imageProcessing) {
    pipe.imageProcessing.exposure = 1.8;
  }
  
  // Возврат к норме через 180мс
  setTimeout(() => {
    for (const w of floorWindows) {
      if (w.mesh && w.mesh.material) {
        w.mesh.material.emissiveColor = new B.Color3(0.16, 0.2, 0.34);
      }
    }
    if (ambLight) ambLight.intensity = 0.72;
    if (pipe && pipe.imageProcessing) {
      pipe.imageProcessing.exposure = 1.05;
    }
  }, PHYS.LIGHTNING_DUR * 1000);
}

// ==================== ЧАСТИЦЫ (пыль в луче фонаря) ====================
function updateDust(dustSystem, camera, flashlightOn, B) {
  if (!dustSystem) return;
  
  if (flashlightOn && camera) {
    // Частицы в конусе фонарика
    dustSystem.emitter = camera.position;
    dustSystem.minEmitBox = new B.Vector3(-0.4, -0.4, 0.5);
    dustSystem.maxEmitBox = new B.Vector3(0.4, 0.4, 6);
    
    const dir = new B.Vector3(
      Math.sin(camera.rotation.y) * Math.cos(camera.rotation.x),
      -Math.sin(camera.rotation.x),
      Math.cos(camera.rotation.y) * Math.cos(camera.rotation.x)
    );
    dustSystem.direction1 = dir.scale(-1);
    dustSystem.direction2 = dir.scale(-1);
    dustSystem.emitRate = PHYS.DUST_RATE;
  } else {
    // Обычная пыль в комнате
    dustSystem.emitter = camera ? camera.position : new B.Vector3(0, 1.6, 0);
    dustSystem.minEmitBox = new B.Vector3(-6, -1.4, -6);
    dustSystem.maxEmitBox = new B.Vector3(6, 1.6, 6);
    dustSystem.emitRate = PHYS.DUST_RATE * 0.3;
  }
}

// ==================== ГЛАВНЫЙ ОБЪЕКТ PHYSICS ====================
export const Physics = {
  _initialized: false,
  _walls: [],
  _doors: null,
  _flash: null,
  _flashCone: null,
  _vac: null,
  _dust: null,
  _amb: null,
  _pipe: null,
  _B: null,
  
  init(ctx) {
    if (this._initialized) return;
    
    this._B = ctx.B;
    this._flash = ctx.flash;
    this._flashCone = ctx.flashCone;
    this._vac = ctx.parts?.vac;
    this._dust = ctx.parts?.dust;
    this._amb = ctx.amb;
    this._pipe = ctx.pipe;
    this._doors = ctx.doors;
    
    // Собираем стены из map
    this._walls = [];
    if (ctx.map && ctx.map.walls) {
      this._walls = ctx.map.walls;
    }
    
    this._initialized = true;
    console.log('[Physics] Инициализирован');
  },
  
  occlude(from, to) {
    return occlude(from, to, this._doors);
  },
  
  los(a, b, floor) {
    return los(a, b, floor, this._walls);
  },
  
  flashlight(on) {
    const ctx = Game1.ctx;
    if (ctx && ctx.state && ctx.state.player) {
      flashlight(on, ctx.camera, this._flash, this._flashCone, this._B);
    }
  },
  
  setVacuum(on, player) {
    if (player) {
      setVacuum(on, player.camera || Game1.ctx?.camera, this._vac, this._B);
    }
  },
  
  lightning(windows) {
    const ctx = Game1.ctx;
    if (ctx && ctx.state && ctx.state.player) {
      lightning(windows, ctx.state.player.floor, this._amb, this._pipe, this._B);
    }
  },
  
  update(dt, ctx) {
    if (!this._initialized) return;
    
    // Обновляем частицы пыли
    if (ctx.state && ctx.state.player) {
      updateDust(this._dust, ctx.camera, ctx.state.player.flashlightOn, this._B);
    }
  },
  
  dispose() {
    this._initialized = false;
    this._walls = [];
    this._doors = null;
    console.log('[Physics] Уничтожен');
  }
};

window.Physics = Physics;
export default Physics;
