// Фон/shaders.js
// ============================================================================
// ДВИЖОК ШЕЙДЕРОВ-ЗАГОТОВОК Woland's Mansion
// ----------------------------------------------------------------------------
// Назначение: кэшировать ЗАГОТОВКИ анимаций и эффектов (prefab), чтобы игре
// в будущем не генерировать их заново — только отрендерить готовое.
//
// Заготовка (prefab) = {
//   name, vs, fs, params[4], timeline[{t,v}], duration, fps, loop, hash
// }
// Первый вызов: compile → link → introspect → запись в IndexedDB 'woland_shaders'.
// Повторный:    dbGet → быстрый линк сохранённого исходника → только draw.
// В памяти:     готовая программа → только draw (без компиляции вообще).
//
// ВАЖНО: экспериментатора НЕТ. Никакой авто-генерации. Заготовки создаются
// только явным вызовом из блоков: WShaders.registerPrefab(...) / WShaders.bake(...).
//
// Публичный API: window.WShaders
// ============================================================================
(function () {
  'use strict';

  // ---------------------------------------------------------------- константы
  const DB_NAME    = 'woland_shaders';
  const DB_VERSION = 2;
  const ST_PROG    = 'programs';   // скомпилированные исходники программ
  const ST_PREFAB  = 'prefabs';    // заготовки эффектов/анимаций
  const IDX_TS     = 'ts';
  const IDX_NAME   = 'name';

  let MAX_PROGRAMS = 600;
  let MAX_PREFABS  = 600;
  let PRUNE_EVERY  = 40;

  // ---------------------------------------------------------------- состояние
  let db = null;
  let dbReady = false;
  let gl = null;                 // offscreen-контекст для компиляции
  let glLost = false;
  let quadBuf = null;

  const programs   = Object.create(null);   // hash -> { program, uniforms, attribs, vs, fs, name }
  const pending    = Object.create(null);   // hash -> Promise (дедупликация компиляции)
  const prefabs    = Object.create(null);   // name -> prefab (метаданные + hash программы)
  const baked      = Object.create(null);   // name -> built program (готово к рендеру)
  const canvasGL   = new WeakMap();         // canvas -> WebGL контекст
  const canvasQuad = new WeakMap();         // контекст -> буфер квада
  const plays      = new Map();             // key -> состояние проигрывания
  const subscribers = new Set();

  let writes = 0;
  let stats counters = null;
  const counters = { compiled: 0, cacheHits: 0, draws: 0, bakes: 0, failures: 0 };

  // ---------------------------------------------------------------- лог-хелпер
  function L(action, message, code, error, level, data) {
    try {
      if (!window.WLogs) return;
      const fn = level === 'error' ? WLogs.error : level === 'warn' ? WLogs.warn : level === 'debug' ? WLogs.debug : WLogs.info;
      fn.call(WLogs, 'shaders', action, message, code, error, data);
    } catch (e) {}
  }
  function notify(evt, payload) {
    subscribers.forEach(fn => { try { fn(evt, payload); } catch (e) {} });
  }

  // ---------------------------------------------------------------- утилиты
  function fnv1a(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }
  const programHash = (vs, fs) => fnv1a(vs + '\u0000' + fs);
  const prefabHash  = (name, ph) => fnv1a(name + '|' + ph);
  const nowMs = () => (performance && performance.now) ? performance.now() : Date.now();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- IndexedDB
  function openDB() {
    return new Promise((resolve) => {
      let rq;
      try { rq = indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) {
        db = null; dbReady = false;
        L('db-fail', 'indexedDB.open бросил исключение', ['indexedDB.open(DB_NAME, DB_VERSION)'], e, 'error');
        resolve(false); return;
      }
      rq.onupgradeneeded = (ev) => {
        const d = ev.target.result;
        if (!d.objectStoreNames.contains(ST_PROG)) {
          const s = d.createObjectStore(ST_PROG, { keyPath: 'hash' });
          s.createIndex(IDX_TS, 'ts'); s.createIndex(IDX_NAME, 'name');
        }
        if (!d.objectStoreNames.contains(ST_PREFAB)) {
          const s = d.createObjectStore(ST_PREFAB, { keyPath: 'name' });
          s.createIndex(IDX_TS, 'ts');
        }
      };
      rq.onsuccess = () => {
        db = rq.result; dbReady = true;
        db.onversionchange = () => { try { db.close(); } catch (e) {} db = null; dbReady = false; L('db-blocked', 'versionchange — БД закрыта', ['db.onversionchange'], null, 'warn'); };
        db.onclose = () => { db = null; dbReady = false; };
        L('db-open', 'IndexedDB открыта (' + ST_PROG + ', ' + ST_PREFAB + ')', ['indexedDB.open()', 'createObjectStore']);
        resolve(true);
      };
      rq.onerror = () => { db = null; dbReady = false; L('db-fail', 'не удалось открыть БД', ['rq.onerror'], rq.error, 'error'); resolve(false); };
      rq.onblocked = () => { db = null; dbReady = false; L('db-blocked', 'открытие заблокировано другой вкладкой', ['rq.onblocked'], null, 'warn'); resolve(false); };
    });
  }

  function store(name, mode) {
    if (!db) return null;
    try { return db.transaction(name, mode).objectStore(name); }
    catch (e) { L('db-fail', 'transaction(' + name + ') не создана', ['db.transaction(name, mode)'], e, 'warn'); return null; }
  }

  function dbGet(storeName, key) {
    return new Promise((resolve) => {
      const st = store(storeName, 'readonly');
      if (!st) return resolve(null);
      try {
        const q = st.get(key);
        q.onsuccess = () => { L('db-get', storeName + '/' + key + ' → ' + (q.result ? 'hit' : 'miss'), ['store.get(key)'], null, 'debug'); resolve(q.result || null); };
        q.onerror = () => { L('db-get', storeName + '/' + key + ' ошибка чтения', ['store.get(key)'], q.error, 'warn'); resolve(null); };
      } catch (e) { L('db-get', storeName + ' исключение', ['store.get'], e, 'warn'); resolve(null); }
    });
  }

  function dbPut(storeName, rec) {
    return new Promise((resolve) => {
      const st = store(storeName, 'readwrite');
      if (!st) return resolve(false);
      try {
        const q = st.put(rec);
        q.onsuccess = () => {
          writes++;
          L('db-put', storeName + '/' + (rec.hash || rec.name) + ' записан', ['store.put(rec)'], null, 'debug');
          if (writes % PRUNE_EVERY === 0) dbPrune();
          resolve(true);
        };
        q.onerror = () => { L('db-put', storeName + ' ошибка записи', ['store.put(rec)'], q.error, 'warn'); resolve(false); };
      } catch (e) { L('db-put', storeName + ' исключение', ['store.put'], e, 'warn'); resolve(false); }
    });
  }

  function dbDelete(storeName, key) {
    return new Promise((resolve) => {
      const st = store(storeName, 'readwrite');
      if (!st) return resolve(false);
      try {
        const q = st.delete(key);
        q.onsuccess = () => { L('db-delete', storeName + '/' + key + ' удалён', ['store.delete(key)']); resolve(true); };
        q.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }

  function dbCount(storeName) {
    return new Promise((resolve) => {
      const st = store(storeName, 'readonly');
      if (!st) return resolve(0);
      try {
        const q = st.count();
        q.onsuccess = () => { L('db-count', storeName + ': ' + (q.result || 0), ['store.count()'], null, 'debug'); resolve(q.result || 0); };
        q.onerror = () => resolve(0);
      } catch (e) { resolve(0); }
    });
  }

  function dbAll(storeName) {
    return new Promise((resolve) => {
      const st = store(storeName, 'readonly');
      if (!st) return resolve([]);
      try {
        const q = st.getAll();
        q.onsuccess = () => resolve(q.result || []);
        q.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }

  function dbClearStore(storeName) {
    return new Promise((resolve) => {
      const st = store(storeName, 'readwrite');
      if (!st) return resolve(false);
      try {
        const q = st.clear();
        q.onsuccess = () => { L('db-clear', storeName + ' очищен', ['store.clear()']); resolve(true); };
        q.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }

  function dbPrune() {
    [[ST_PROG, MAX_PROGRAMS], [ST_PREFAB, MAX_PREFABS]].forEach(([name, max]) => {
      const st = store(name, 'readwrite');
      if (!st) return;
      try {
        const cq = st.count();
        cq.onsuccess = () => {
          const over = (cq.result || 0) - max;
          if (over <= 0) return;
          let removed = 0;
          const idx = st.index(IDX_TS);
          const cur = idx.openCursor();
          cur.onsuccess = (ev) => {
            const c = ev.target.result;
            if (c && removed < over) { c.delete(); removed++; c.continue(); }
            else if (removed) L('db-prune', name + ': удалено ' + removed + ' старых записей', ['index(ts).openCursor()', 'cursor.delete()']);
          };
        };
      } catch (e) {}
    });
  }

  // ---------------------------------------------------------------- WebGL ядро
  function ensureGL() {
    if (gl && !glLost) return gl;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      gl = c.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false, powerPreference: 'low-power' })
        || c.getContext('webgl',  { antialias: false, alpha: true, premultipliedAlpha: false });
      glLost = false;
      if (gl) {
        L('gl-init', 'контекст: ' + (isGL2() ? 'webgl2' : 'webgl') + ', vendor=' + (gl.getParameter(gl.VENDOR) || '?'), ["c.getContext('webgl2')", 'gl.getParameter(VENDOR)']);
        c.addEventListener('webglcontextlost', (ev) => {
          ev.preventDefault(); glLost = true;
          L('gl-lost', 'контекст потерян — программы будут пересобраны', ['webglcontextlost'], null, 'warn');
          for (const k in programs) delete programs[k];
          for (const k in baked) delete baked[k];
          notify('context-lost');
        });
        c.addEventListener('webglcontextrestored', () => {
          glLost = false; quadBuf = null;
          L('gl-restored', 'контекст восстановлен', ['webglcontextrestored']);
          notify('context-restored');
        });
      } else {
        L('gl-fail', 'WebGL недоступен — рендер через GPU отключён', ["c.getContext('webgl2')", "c.getContext('webgl')"], null, 'warn');
      }
    } catch (e) {
      gl = null;
      L('gl-fail', 'исключение при создании контекста', ['document.createElement(canvas)', 'getContext'], e, 'error');
    }
    return gl;
  }

  const isGL2 = () => !!(gl && window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext);

  function compileShader(type, src) {
    const g = ensureGL();
    if (!g) return null;
    const sh = g.createShader(type);
    g.shaderSource(sh, src);
    g.compileShader(sh);
    if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) {
      const info = g.getShaderInfoLog(sh);
      g.deleteShader(sh);
      const err = new Error(info || 'shader compile failed');
      L('compile-fail', (type === g.VERTEX_SHADER ? 'vertex' : 'fragment') + ': ' + info, ['gl.createShader', 'gl.shaderSource', 'gl.compileShader'], err, 'error');
      throw err;
    }
    return sh;
  }

  function introspect(g, prog) {
    const uniforms = Object.create(null), attribs = Object.create(null);
    const nu = g.getProgramParameter(prog, g.ACTIVE_UNIFORMS);
    for (let i = 0; i < nu; i++) {
      const u = g.getActiveUniform(prog, i);
      if (u) uniforms[u.name] = { loc: g.getUniformLocation(prog, u.name), type: u.type, size: u.size };
    }
    const na = g.getProgramParameter(prog, g.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < na; i++) {
      const a = g.getActiveAttrib(prog, i);
      if (a) attribs[a.name] = g.getAttribLocation(prog, a.name);
    }
    return { uniforms, attribs };
  }

  function buildProgram(vsSrc, fsSrc, name) {
    const g = ensureGL();
    if (!g) return null;
    const t0 = nowMs();
    const vs = compileShader(g.VERTEX_SHADER, vsSrc);
    const fs = compileShader(g.FRAGMENT_SHADER, fsSrc);
    const prog = g.createProgram();
    g.attachShader(prog, vs); g.attachShader(prog, fs);
    g.linkProgram(prog);
    g.deleteShader(vs); g.deleteShader(fs);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
      const info = g.getProgramInfoLog(prog);
      g.deleteProgram(prog);
      const err = new Error(info || 'program link failed');
      L('link-fail', (name || '?') + ': ' + info, ['gl.attachShader', 'gl.linkProgram'], err, 'error');
      throw err;
    }
    const intro = introspect(g, prog);
    const dt = +(nowMs() - t0).toFixed(2);
    counters.compiled++;
    L('compile-ok', (name || '?') + ' собран за ' + dt + ' мс (uniforms=' + Object.keys(intro.uniforms).length + ', attribs=' + Object.keys(intro.attribs).length + ')',
      ['compileShader(VS)', 'compileShader(FS)', 'gl.linkProgram', 'introspect'], null, 'info', { ms: dt });
    return { program: prog, uniforms: intro.uniforms, attribs: intro.attribs, vs: vsSrc, fs: fsSrc, name: name || '', buildMs: dt };
  }

  function destroyProgram(hashKey) {
    const p = programs[hashKey];
    if (!p) return false;
    try { if (gl && p.program) gl.deleteProgram(p.program); } catch (e) {}
    delete programs[hashKey];
    L('program-destroy', 'программа ' + hashKey + ' удалена из GPU', ['gl.deleteProgram(program)']);
    return true;
  }

  // ---------------------------------------------------------------- компиляция с кэшем
  async function compile(vsSrc, fsSrc, name) {
    const h = programHash(vsSrc, fsSrc);
    if (programs[h]) { L('cache-hit', (name || h) + ' — уже в памяти', ['programs[hash]'], null, 'debug'); counters.cacheHits++; return programs[h]; }
    if (pending[h]) return pending[h];

    const task = (async () => {
      L('compile-start', (name || h) + ' — запрос сборки', ['compile(vs, fs, name)']);
      const cached = await dbGet(ST_PROG, h);
      if (cached && cached.vs === vsSrc && cached.fs === fsSrc) {
        try {
          const built = buildProgram(vsSrc, fsSrc, name || cached.name);
          if (built) {
            programs[h] = built;
            counters.cacheHits++;
            L('cache-hit', (name || h) + ' — исходник из IndexedDB, повторная генерация не нужна', ['dbGet(programs, hash)', 'buildProgram(cached.vs, cached.fs)']);
            notify('cache-hit', { hash: h, name: name });
            return built;
          }
        } catch (e) { /* перекомпилируем ниже */ }
      } else {
        L('cache-miss', (name || h) + ' — в кэше нет, компилируем впервые', ['dbGet(programs, hash)']);
      }
      try {
        const built = buildProgram(vsSrc, fsSrc, name);
        if (!built) throw new Error('no WebGL context');
        programs[h] = built;
        await dbPut(ST_PROG, { hash: h, name: name || '', vs: vsSrc, fs: fsSrc, ts: Date.now(), compileMs: built.buildMs });
        L('cache-write', (name || h) + ' — заготовка сохранена, дальше только рендер', ['dbPut(programs, {hash,vs,fs})']);
        notify('compiled', { hash: h, name: name });
        return built;
      } catch (e) {
        counters.failures++;
        L('compile-fail', (name || h) + ' — сборка не удалась', ['buildProgram(vs, fs)'], e, 'error');
        if (window.WError) WError.shader('Не удалось собрать шейдер: ' + (name || h), e);
        notify('compile-fail', { hash: h, name: name, error: e });
        return null;
      }
    })();

    pending[h] = task;
    try { return await task; } finally { delete pending[h]; }
  }

  const getProgram = (hashKey) => programs[hashKey] || null;

  // ---------------------------------------------------------------- шаблоны вершинника/обёртки
  const VS_GL2 = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main(){
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const VS_GL1 = `attribute vec2 a_pos;
varying vec2 v_uv;
void main(){
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  function wrapFragment(body, gl2) {
    if (gl2) {
      return `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
uniform vec2  u_res;
uniform vec4  u_params;
${body}
void main(){
  outColor = effect(v_uv, u_time, u_res, u_params);
}`;
    }
    return `precision highp float;
varying vec2 v_uv;
uniform float u_time;
uniform vec2  u_res;
uniform vec4  u_params;
${body}
void main(){
  gl_FragColor = effect(v_uv, u_time, u_res, u_params);
}`;
  }

  // ---------------------------------------------------------------- библиотека готовых тел эффектов
  // Это НЕ авто-генерация: тела используются только когда блок явно регистрирует
  // заготовку с таким именем или вызывает bake('имя').
  const BODIES = {
    glass: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  vec2 q = uv - 0.5;
  float d = length(q);
  float rim = smoothstep(0.5, 0.32, d);
  float spec = pow(max(0.0, 0.5 - dot(normalize(q + 0.001), normalize(vec2(0.3, 0.6)))), 8.0);
  vec3 col = mix(vec3(0.06, 0.05, 0.10), vec3(0.18, 0.20, 0.30), rim);
  col += spec * 0.5 * vec3(1.0, 0.95, 1.0);
  col += 0.03 * sin(t * 0.6 + uv.y * 8.0);
  return vec4(col, 0.55 + rim * 0.3);
}`,
    fog: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  float n = sin(uv.x * 3.0 + t * 0.2) * cos(uv.y * 2.5 - t * 0.15);
  n += 0.5 * sin(uv.x * 7.0 - uv.y * 5.0 + t * 0.3);
  vec3 c1 = vec3(0.12, 0.25, 0.66);
  vec3 c2 = vec3(0.33, 0.13, 0.58);
  vec3 c3 = vec3(0.05, 0.07, 0.25);
  vec3 col = mix(c3, mix(c1, c2, n * 0.5 + 0.5), 0.6 + 0.4 * sin(t * 0.1));
  return vec4(col, 0.85);
}`,
    lava: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  float f = fract(uv.x * 2.0 - t * 0.5);
  vec3 col = mix(vec3(0.8, 0.0, 0.0), vec3(1.0, 0.7, 0.0), f);
  col = mix(col, vec3(1.0, 0.3, 0.0), sin(uv.x * 20.0 + t * 3.0) * 0.5 + 0.5);
  float bub = smoothstep(0.06, 0.0, length(uv - vec2(fract(t * 0.3), 0.5)));
  col += bub * 0.4;
  return vec4(col, 1.0);
}`,
    lightning: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  float b = pow(max(0.0, 1.0 - abs(uv.x - 0.5 - 0.2 * sin(t * 6.0)) * 2.0), 3.0);
  b *= step(0.92, fract(t * 1.7));
  return vec4(vec3(0.7, 0.8, 1.0) * b, b);
}`,
    wave: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  vec2 c = uv - 0.5;
  float d = length(c);
  float w = sin(d * 30.0 - t * 4.0) * 0.5 + 0.5;
  float ring = smoothstep(0.5, 0.3, d) * smoothstep(0.0, 0.2, d);
  vec3 col = mix(vec3(0.9, 0.95, 1.0), vec3(0.6, 0.7, 1.0), w);
  return vec4(col, ring * (0.4 + w * 0.4));
}`,
    ripple: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  vec2 center = p.xy == vec2(0.0) ? vec2(0.5) : p.xy;
  float d = length(uv - center);
  float w = sin(d * 40.0 - t * 6.0) * exp(-d * 4.0);
  return vec4(vec3(0.85, 0.9, 1.0) * (w * 0.5 + 0.5), clamp(abs(w) * 1.6, 0.0, 1.0));
}`,
    vignette: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  float d = length(uv - 0.5);
  float a = smoothstep(0.35, 0.75, d) * (p.x > 0.0 ? p.x : 0.6);
  return vec4(0.0, 0.0, 0.0, a);
}`,
    grain: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  float n = fract(sin(dot(uv * res, vec2(12.9898, 78.233)) + t) * 43758.5453);
  float a = (p.x > 0.0 ? p.x : 0.05);
  return vec4(vec3(n), a);
}`,
    particles: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  float s = 0.0;
  for (int i = 0; i < 8; i++){
    float fi = float(i);
    vec2 pos = vec2(fract(sin(fi * 12.9) * 43758.5 + t * 0.05), fract(cos(fi * 78.2) * 12543.5 + t * 0.03));
    s += smoothstep(0.02, 0.0, length(uv - pos));
  }
  return vec4(vec3(0.8, 0.85, 1.0) * s, s * 0.6);
}`,
    scanlines: `vec4 effect(vec2 uv, float t, vec2 res, vec4 p){
  float line = step(0.5, fract(uv.y * res.y * 0.5 + t * 2.0));
  float a = (p.x > 0.0 ? p.x : 0.12) * line;
  return vec4(vec3(1.0), a);
}`
  };

  // ---------------------------------------------------------------- заготовки (prefabs)
  // registerPrefab вызывается БЛОКОМ в момент действия пользователя.
  function registerPrefab(def) {
    if (!def || !def.name) {
      L('prefab-register', 'пропущено: нет имени заготовки', ['registerPrefab(def)'], null, 'warn');
      return null;
    }
    const name = String(def.name);
    if (prefabs[name] && prefabs[name].hash === def.hash) {
      L('prefab-exists', name + ' уже зарегистрирована', ['prefabs[name]'], null, 'debug');
      return prefabs[name];
    }

    let vs = def.vs || null;
    let fs = def.fs || null;

    if (!fs && def.body) { ensureGL(); fs = wrapFragment(def.body, isGL2()); vs = vs || (isGL2() ? VS_GL2 : VS_GL1); }
    if (!fs && BODIES[name]) { ensureGL(); fs = wrapFragment(BODIES[name], isGL2()); vs = vs || (isGL2() ? VS_GL2 : VS_GL1); }

    if (!fs || !vs) {
      L('prefab-miss', name + ': нет ни fs, ни body, ни встроенного тела', ['registerPrefab(def)'], null, 'warn');
      return null;
    }

    const ph = programHash(vs, fs);
    const prefab = {
      name: name,
      hash: prefabHash(name, ph),
      programHash: ph,
      vs: vs, fs: fs,
      params: Array.isArray(def.params) ? def.params.slice(0, 4) : [0, 0, 0, 0],
      timeline: Array.isArray(def.timeline) ? def.timeline.map(k => ({ t: +k.t, v: +k.v })) : null,
      duration: Number(def.duration) || 0,
      fps: Number(def.fps) || 0,
      loop: def.loop !== false,
      blend: def.blend || 'alpha',
      ts: Date.now()
    };
    while (prefab.params.length < 4) prefab.params.push(0);

    prefabs[name] = prefab;
    dbPut(ST_PREFAB, prefab);
    L('prefab-register', name + ' зарегистрирована (program=' + ph + ', timeline=' + (prefab.timeline ? prefab.timeline.length + ' кадров' : 'нет') + ')',
      ['registerPrefab(def)', 'wrapFragment(body)', 'dbPut(prefabs, prefab)']);
    notify('prefab-register', { name: name });
    return prefab;
  }

  const getPrefab   = (name) => prefabs[name] || null;
  const hasPrefab   = (name) => !!prefabs[name];
  const listPrefabs = () => Object.keys(prefabs);
  const isBaked     = (name) => !!baked[name];

  async function loadPrefabsFromDB() {
    const rows = await dbAll(ST_PREFAB);
    rows.forEach(r => { if (r && r.name) prefabs[r.name] = r; });
    L('prefab-list', 'загружено заготовок из кэша: ' + rows.length, ['dbAll(prefabs)', 'prefabs[r.name] = r']);
    return rows.length;
  }

  async function removePrefab(name) {
    const p = prefabs[name];
    if (!p) { L('prefab-remove', name + ' не найдена', ['prefabs[name]'], null, 'warn'); return false; }
    if (baked[name]) { destroyProgram(p.programHash); delete baked[name]; }
    delete prefabs[name];
    await dbDelete(ST_PREFAB, name);
    L('prefab-remove', name + ' удалена', ['delete prefabs[name]', 'dbDelete(prefabs, name)']);
    notify('prefab-remove', { name: name });
    return true;
  }

  // bake — ЕДИНСТВЕННЫЙ способ подготовить заготовку. Вызывается блоком явно.
  async function bake(nameOrDef) {
    const def = typeof nameOrDef === 'string' ? (prefabs[nameOrDef] || { name: nameOrDef }) : nameOrDef;
    const name = def && def.name;
    if (!name) { L('bake-fail', 'нет имени для bake', ['bake(nameOrDef)'], null, 'warn'); return null; }

    let prefab = prefabs[name];
    if (!prefab) prefab = registerPrefab(def);
    if (!prefab) {
      const fromDb = await dbGet(ST_PREFAB, name);
      if (fromDb) { prefabs[name] = fromDb; prefab = fromDb; }
    }
    if (!prefab) { L('bake-fail', name + ': заготовка не определена', ['registerPrefab(def)', 'dbGet(prefabs, name)'], null, 'error'); return null; }

    if (baked[name]) {
      L('bake-skip', name + ' уже готова — рендер без генерации', ['baked[name]'], null, 'debug');
      return baked[name];
    }

    L('bake-start', name + ' — подготовка заготовки', ['bake(name)', 'compile(prefab.vs, prefab.fs)']);
    const t0 = nowMs();
    const built = await compile(prefab.vs, prefab.fs, 'prefab:' + name);
    if (!built) { L('bake-fail', name + ' — компиляция не удалась', ['compile(...)'], null, 'error'); return null; }

    baked[name] = built;
    counters.bakes++;
    const dt = +(nowMs() - t0).toFixed(2);
    L('bake-ok', name + ' готова за ' + dt + ' мс — дальше только отрисовка', ['baked[name] = built'], null, 'info', { ms: dt });
    notify('baked', { name: name, ms: dt });
    return built;
  }

  async function bakeAll(names) {
    const list = Array.isArray(names) && names.length ? names : Object.keys(prefabs);
    L('bake-all-start', 'подготовка ' + list.length + ' заготовок', ['bakeAll(names)']);
    const t0 = nowMs();
    let ok = 0;
    for (const n of list) { try { if (await bake(n)) ok++; } catch (e) {} }
    const dt = Math.round(nowMs() - t0);
    L('bake-all-done', ok + '/' + list.length + ' за ' + dt + ' мс', ['for (n of list) bake(n)'], null, 'info', { ms: dt, ok: ok });
    return { ok: ok, total: list.length, ms: dt };
  }

  // warmup — тоже явный вызов, ничего не делает сам по себе
  async function warmup(names) {
    L('warmup-start', 'прогрев по запросу: ' + (names ? names.join(', ') : 'все зарегистрированные'), ['warmup(names)']);
    const r = await bakeAll(names);
    L('warmup-done', 'прогрев завершён: ' + r.ok + '/' + r.total, ['bakeAll(names)']);
    return r;
  }

  // ---------------------------------------------------------------- таймлайны анимаций
  const EASINGS = {
    linear:     t => t,
    smooth:     t => t * t * (3 - 2 * t),
    easeIn:     t => t * t,
    easeOut:    t => 1 - (1 - t) * (1 - t),
    easeInOut:  t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
    elastic:    t => t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1,
    bounce:     t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; }
  };

  function easing(name, t) {
    const fn = EASINGS[name] || EASINGS.smooth;
    return fn(clamp(t, 0, 1));
  }

  function sampleTimeline(keys, t, easeName) {
    if (!keys || !keys.length) return 0;
    if (t <= keys[0].t) return keys[0].v;
    if (t >= keys[keys.length - 1].t) return keys[keys.length - 1].v;
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / ((b.t - a.t) || 1);
        return a.v + (b.v - a.v) * easing(easeName || 'smooth', k);
      }
    }
    return keys[keys.length - 1].v;
  }

  // bakeAnimation — запечь анимацию в набор кадров (тоже по явному вызову)
  function bakeAnimation(name, keys, duration, fps) {
    const dur = Number(duration) || 1;
    const rate = Number(fps) || 60;
    const frames = Math.max(2, Math.round(dur * rate));
    const arr = [];
    for (let i = 0; i < frames; i++) {
      const t = i / (frames - 1);
      arr.push({ t: t, v: sampleTimeline(keys, t) });
    }
    const prefab = registerPrefab({ name: name, timeline: arr, duration: dur, fps: rate });
    L('timeline-bake', name + ': ' + frames + ' кадров @' + rate + 'fps, ' + dur + 'с', ['bakeAnimation(name, keys, duration, fps)', 'sampleTimeline(keys, t)']);
    return prefab;
  }

  // ---------------------------------------------------------------- рендер
  function attach(canvas) {
    if (!canvas) { L('attach-fail', 'canvas не передан', ['attach(canvas)'], null, 'warn'); return null; }
    let g = canvasGL.get(canvas);
    if (g) return g;
    try {
      g = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: 'high-performance' })
       || canvas.getContext('webgl',  { alpha: true, antialias: true, premultipliedAlpha: false });
      if (g) {
        canvasGL.set(canvas, g);
        L('attach', 'контекст привязан к canvas ' + (canvas.id || canvas.className || '?'), ['canvas.getContext(webgl2||webgl)']);
      } else {
        L('attach-fail', 'не удалось получить контекст canvas', ['canvas.getContext'], null, 'warn');
      }
    } catch (e) {
      g = null;
      L('attach-fail', 'исключение при привязке контекста', ['canvas.getContext'], e, 'error');
    }
    return g;
  }

  function ensureQuad(g) {
    let buf = canvasQuad.get(g);
    if (buf) return buf;
    buf = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), g.STATIC_DRAW);
    canvasQuad.set(g, buf);
    return buf;
  }

  function resize(canvas, g, renderHeight) {
    const rect = canvas.getBoundingClientRect();
    let w = Math.max(1, Math.round(rect.width || canvas.clientWidth || canvas.width || 1));
    let h = Math.max(1, Math.round(rect.height || canvas.clientHeight || canvas.height || 1));
    if (renderHeight && window.WDisplay) {
      const target = WDisplay.applyRender(canvas, { renderHeight: renderHeight });
      if (target) { w = target.width; h = target.height; }
    }
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      L('resize', (canvas.id || 'canvas') + ' → ' + w + '×' + h, ['canvas.width = w', 'canvas.height = h'], null, 'debug');
    }
    g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
    return { w: w, h: h };
  }

  function setUniforms(g, built, time, params) {
    const U = built.uniforms;
    if (U['u_time'])   g.uniform1f(U['u_time'].loc, time);
    if (U['u_res'])    g.uniform2f(U['u_res'].loc, g.drawingBufferWidth, g.drawingBufferHeight);
    if (U['u_params']) g.uniform4f(U['u_params'].loc, params[0] || 0, params[1] || 0, params[2] || 0, params[3] || 0);
  }

  // apply — главный вход для блоков: отрендерить заготовку на canvas
  async function apply(canvas, name, opts) {
    if (!canvas) return false;
    const g = attach(canvas);
    if (!g) return false;

    let built = baked[name];
    if (!built) {
      const prefab = prefabs[name] || await dbGet(ST_PREFAB, name);
      if (prefab) { prefabs[name] = prefab; built = await bake(name); }
      else { L('render-fail', name + ': заготовка не зарегистрирована и не найдена в кэше', ['prefabs[name]', 'dbGet(prefabs,name)'], null, 'warn'); return false; }
    }
    if (!built) return false;

    const prefab = prefabs[name] || {};
    const o = opts || {};
    const params = Array.isArray(o.params) ? o.params : (prefab.params || [0, 0, 0, 0]);
    let time = o.time != null ? o.time : nowMs() / 1000;

    if (prefab.timeline && prefab.timeline.length && o.progress != null) {
      const v = sampleTimeline(prefab.timeline, clamp(o.progress, 0, 1), o.easing);
      params[0] = v;
      L('timeline-sample', name + ' progress=' + o.progress.toFixed(3) + ' → ' + v.toFixed(3), ['sampleTimeline(prefab.timeline, progress)'], null, 'debug');
    }

    try {
      resize(canvas, g, o.renderHeight);
      g.useProgram(built.program);
      g.bindBuffer(g.ARRAY_BUFFER, ensureQuad(g));
      const loc = built.attribs['a_pos'];
      if (loc !== undefined && loc >= 0) { g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0); }
      setUniforms(g, built, time, params);

      g.enable(g.BLEND);
      if (prefab.blend === 'add') g.blendFunc(g.SRC_ALPHA, g.ONE);
      else g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);

      g.drawArrays(g.TRIANGLES, 0, 6);
      counters.draws++;
      if (counters.draws === 1) L('render-first', name + ' — первый кадр отрисован', ['g.drawArrays(TRIANGLES, 0, 6)']);
      return true;
    } catch (e) {
      counters.failures++;
      L('render-fail', name + ' — ошибка отрисовки', ['g.useProgram', 'g.drawArrays'], e, 'error');
      return false;
    }
  }

  // play — проигрывание заготовки по времени (подписка на кадровый цикл)
  function play(key, canvas, name, opts) {
    const o = opts || {};
    const prefab = prefabs[name] || {};
    const state = {
      key: key, canvas: canvas, name: name,
      start: nowMs() / 1000,
      duration: Number(o.duration) || prefab.duration || 0,
      loop: o.loop != null ? o.loop : (prefab.loop !== false),
      paused: false, pauseAt: 0, offset: Number(o.offset) || 0,
      params: o.params || prefab.params || [0, 0, 0, 0],
      renderHeight: o.renderHeight || 0,
      onEnd: typeof o.onEnd === 'function' ? o.onEnd : null
    };
    plays.set(key, state);

    const tick = () => {
      const st = plays.get(key);
      if (!st) return;
      if (st.paused) return;
      let t = nowMs() / 1000 - st.start + st.offset;
      let progress = null;
      if (st.duration > 0) {
        if (t >= st.duration) {
          if (st.loop) { st.start = nowMs() / 1000; st.offset = 0; t = 0; }
          else { t = st.duration; stop(key); if (st.onEnd) { try { st.onEnd(); } catch (e) {} } }
        }
        progress = st.duration > 0 ? clamp(t / st.duration, 0, 1) : null;
      }
      apply(st.canvas, st.name, { time: t, params: st.params, progress: progress, renderHeight: st.renderHeight });
    };

    if (window.WDisplay) WDisplay.subscribe('shader:' + key, tick);
    else {
      const loop = () => { if (!plays.has(key)) return; tick(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    L('play', key + ' → ' + name + ' (duration=' + state.duration + ', loop=' + state.loop + ')', ['plays.set(key, state)', 'WDisplay.subscribe(shader:key, tick)']);
    return state;
  }

  function stop(key) {
    const st = plays.get(key);
    if (!st) return false;
    plays.delete(key);
    if (window.WDisplay) WDisplay.unsubscribe('shader:' + key);
    L('stop', key + ' остановлен', ['plays.delete(key)', 'WDisplay.unsubscribe(shader:key)']);
    return true;
  }

  function pause(key) {
    const st = plays.get(key);
    if (!st || st.paused) return false;
    st.paused = true; st.pauseAt = nowMs() / 1000;
    L('pause', key + ' на паузе', ['st.paused = true']);
    return true;
  }

  function resume(key) {
    const st = plays.get(key);
    if (!st || !st.paused) return false;
    st.start += nowMs() / 1000 - st.pauseAt;
    st.paused = false;
    L('resume', key + ' продолжен', ['st.start += now - pauseAt']);
    return true;
  }

  function seek(key, seconds) {
    const st = plays.get(key);
    if (!st) return false;
    st.start = nowMs() / 1000; st.offset = Number(seconds) || 0;
    L('seek', key + ' → ' + st.offset + 'с', ['st.offset = seconds']);
    return true;
  }

  function stopAll() {
    const keys = [...plays.keys()];
    keys.forEach(stop);
    L('context-cleanup', 'остановлено проигрываний: ' + keys.length, ['plays.keys().forEach(stop)']);
    return keys.length;
  }

  // ---------------------------------------------------------------- сервис
  async function stats() {
    return {
      gl: !!gl, webgl2: isGL2(), glLost: glLost, dbReady: dbReady,
      programsInMemory: Object.keys(programs).length,
      programsInCache: await dbCount(ST_PROG),
      prefabsRegistered: Object.keys(prefabs).length,
      prefabsInCache: await dbCount(ST_PREFAB),
      prefabsBaked: Object.keys(baked).length,
      playing: plays.size,
      counters: { ...counters },
      limits: { maxPrograms: MAX_PROGRAMS, maxPrefabs: MAX_PREFABS }
    };
  }

  async function clearCache() {
    const beforeP = await dbCount(ST_PROG);
    const beforeF = await dbCount(ST_PREFAB);
    stopAll();
    const okP = await dbClearStore(ST_PROG);
    const okF = await dbClearStore(ST_PREFAB);
    for (const k in programs) destroyProgram(k);
    for (const k in baked) delete baked[k];
    for (const k in prefabs) delete prefabs[k];
    counters.compiled = 0; counters.cacheHits = 0; counters.draws = 0; counters.bakes = 0; counters.failures = 0;
    L('clear-cache', 'кэш очищен: программ ' + beforeP + ', заготовок ' + beforeF, ['dbClearStore(programs)', 'dbClearStore(prefabs)', 'destroyProgram(*)']);
    notify('cache-cleared');
    return okP && okF;
  }

  async function exportPrefabs() {
    const rows = await dbAll(ST_PREFAB);
    const json = JSON.stringify({ generated: Date.now(), count: rows.length, prefabs: rows }, null, 2);
    L('prefab-export', 'выгружено заготовок: ' + rows.length, ['dbAll(prefabs)', 'JSON.stringify']);
    return json;
  }

  async function importPrefabs(json) {
    let data;
    try { data = typeof json === 'string' ? JSON.parse(json) : json; }
    catch (e) { L('prefab-import', 'некорректный JSON', ['JSON.parse(json)'], e, 'error'); return 0; }
    const list = (data && data.prefabs) || [];
    let n = 0;
    for (const p of list) {
      if (!p || !p.name || !p.vs || !p.fs) continue;
      prefabs[p.name] = p;
      await dbPut(ST_PREFAB, p);
      n++;
    }
    L('prefab-import', 'импортировано заготовок: ' + n, ['for (p of list) dbPut(prefabs, p)']);
    return n;
  }

  function setLimits(o) {
    o = o || {};
    if (o.maxPrograms) MAX_PROGRAMS = clamp(o.maxPrograms | 0, 50, 5000);
    if (o.maxPrefabs)  MAX_PREFABS  = clamp(o.maxPrefabs | 0, 50, 5000);
    if (o.pruneEvery)  PRUNE_EVERY  = Math.max(10, o.pruneEvery | 0);
    L('stats', 'лимиты: programs=' + MAX_PROGRAMS + ', prefabs=' + MAX_PREFABS, ['setLimits(o)']);
  }

  function subscribe(fn) { subscribers.add(fn); L('subscribe', 'подписчик добавлен', ['subscribers.add(fn)'], null, 'debug'); return () => unsubscribe(fn); }
  function unsubscribe(fn) { subscribers.delete(fn); L('unsubscribe', 'подписчик удалён', ['subscribers.delete(fn)'], null, 'debug'); }

  // ---------------------------------------------------------------- публичный API
  const API = {
    // заготовки
    registerPrefab, getPrefab, hasPrefab, listPrefabs, removePrefab, isBaked,
    bake, bakeAll, warmup, bakeAnimation,
    // рендер
    attach, apply, play, stop, pause, resume, seek, stopAll,
    // анимация
    easing, sampleTimeline, EASINGS,
    // низкоуровневое
    compile, getProgram, destroyProgram, programHash, prefabHash,
    // сервис
    stats, clearCache, exportPrefabs, importPrefabs, setLimits, subscribe, unsubscribe,
    BODIES
  };
  window.WShaders = API;

  // ---------------------------------------------------------------- старт
  API.ready = (async () => {
    const ok = await openDB();
    ensureGL();
    const n = await loadPrefabsFromDB();
    L('init', 'движок заготовок запущен (БД=' + (ok ? 'ok' : 'нет') + ', GL=' + (gl ? (isGL2() ? 'webgl2' : 'webgl') : 'none') + ', заготовок в кэше=' + n + ')',
      ['openDB()', 'ensureGL()', 'loadPrefabsFromDB()']);
    notify('ready', { db: ok, gl: !!gl, prefabs: n });
    return { db: ok, gl: !!gl, prefabs: n };
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { API.ready.catch(() => {}); });
  } else {
    API.ready.catch(() => {});
  }
})();
