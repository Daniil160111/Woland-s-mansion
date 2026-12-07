// Фон/display.js
// ============================================================================
// ДИСПЛЕЙ / РЕНДЕР / КАДРОВЫЙ ЦИКЛ Woland's Mansion
// ----------------------------------------------------------------------------
// • Определяет возможности экрана: герцовка, dpr, размеры, соотношение сторон.
// • Ограничивает настройки железом (нельзя выставить больше доступного).
// • РЕАЛЬНЫЙ рендер-таргет: canvas.width/height = высота_рендера × авто-ширина.
//   Меньше высота → меньше фрагментов → быстрее кадр. НЕ пикселизация.
// • Единый кадровый цикл с FIXED-STEP аккумулятором (нет дрейфа шага) и
//   аналитической пружиной — одинаковая плавность на 60/90/120/144/240 Гц.
// • Мерцание (temporal dither) — микро-сглаживание, безопасное для глаз.
//
// ★ ЛОГИРОВАНИЕ: только ошибки и предупреждения + 4 одноразовых события.
//   Никаких записей каждый кадр (это убивало IndexedDB и вызывало тормоза).
//
// Публичный API: window.WDisplay
// ============================================================================
(function () {
  'use strict';

  // ---------------------------------------------------------------- константы
  const HZ_LIST     = [25, 30, 45, 60, 90, 120, 144, 165, 240];
  const HEIGHT_LIST = [500, 600, 720, 840, 980, 1080, 1440, 2160, 2880];
  const ASPECTS = {
    '4:3':    4 / 3,
    '16:10':  16 / 10,
    '16:9':   16 / 9,
    '18:9':   18 / 9,
    '19.5:9': 19.5 / 9,
    '20:9':   20 / 9,
    '21:9':   21 / 9
  };
  const HZ_SAMPLE_FRAMES = 30;      // кадров для замера герцовки
  const LAG_CLAMP        = 0.25;    // с, защита от «прыжка» после сворачивания
  const FPS_WINDOW_MS    = 500;     // окно усреднения FPS (внутреннее, без логов)
  const BUDGET_WARN_MS   = 32;      // порог предупреждения о тяжёлом кадре
  const BUDGET_WARN_GAP  = 15000;   // не чаще раза в 15 с
  const MAX_SUBSTEPS     = 4;       // максимум шагов за кадр при лаге

  // ---------------------------------------------------------------- состояние
  const state = {
    screenW: 0, screenH: 0,
    dpr: 1,
    aspect: 16 / 9,
    aspectName: '16:9',
    measuredHz: 60,
    screenHz: 60,
    maxRenderHeight: 1080,
    orientation: 'landscape',
    targetHz: 60,
    renderHeight: 720,
    flicker: 0,
    fps: 0,
    frameMs: 16.7,
    frameDelta: 1 / 60,
    frames: 0,
    droppedFrames: 0,
    throttledFrames: 0,
    running: false,
    paused: false,
    lastBudgetWarn: 0,
    lastLagWarn: 0
  };

  const subs = new Map();          // key -> fn(dt, t)
  const targets = new WeakMap();   // canvas -> { w, h, aspect, cssW, cssH, pixels }
  const tracked = new Set();
  let rafId = null;
  let lastT = 0;
  let acc = 0;
  let fpsAcc = 0, fpsN = 0, fpsT = 0;
  let flickerFrame = 0;
  let dprQuery = null;
  let resizeTimer = null;
  let startedOnce = false;
  let detectedOnce = false;

  // ---------------------------------------------------------------- лог: ТОЛЬКО ошибки/варнинги
  function ERR(action, message, code, error) {
    try { if (window.WLogs) WLogs.error('display', action, message, code, error); } catch (e) {}
  }
  function WARN(action, message, code, error) {
    try { if (window.WLogs) WLogs.warn('display', action, message, code, error); } catch (e) {}
  }
  // одноразовые информационные события (не чаще одного раза за сессию)
  function ONCE(action, message, code) {
    try { if (window.WLogs) WLogs.info('display', action, message, code); } catch (e) {}
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- замер герцовки
  function measureHz(frames) {
    const need = Math.max(8, frames || HZ_SAMPLE_FRAMES);
    return new Promise((resolve) => {
      const deltas = [];
      let last = performance.now();
      let n = 0;
      const step = (t) => {
        const d = t - last;
        last = t;
        if (d > 0.5 && d < 200) deltas.push(d);
        n++;
        if (n < need) { requestAnimationFrame(step); return; }
        if (!deltas.length) {
          WARN('hz-measure-fail', 'нет валидных замеров герцовки — принято 60 Гц', ['requestAnimationFrame(step)', 'deltas.length === 0']);
          resolve(60);
          return;
        }
        deltas.sort((a, b) => a - b);
        const median = deltas[Math.floor(deltas.length / 2)];
        resolve(Math.round(1000 / median));
      };
      requestAnimationFrame(step);
    });
  }

  function nearestHz(hz) {
    let best = HZ_LIST[0];
    for (const h of HZ_LIST) if (Math.abs(h - hz) < Math.abs(best - hz)) best = h;
    if (best > hz + 6) {
      const lower = HZ_LIST.filter(h => h <= hz + 2);
      if (lower.length) best = lower[lower.length - 1];
    }
    return best;
  }

  function aspectNameOf(ratio) {
    let name = '16:9', best = Infinity;
    for (const k in ASPECTS) {
      const d = Math.abs(ASPECTS[k] - ratio);
      if (d < best) { best = d; name = k; }
    }
    return name;
  }

  function readScreen() {
    const sw = (screen && screen.width)  || window.innerWidth  || 1280;
    const sh = (screen && screen.height) || window.innerHeight || 720;
    state.screenW = sw;
    state.screenH = sh;
    state.dpr = clamp(window.devicePixelRatio || 1, 0.5, 4);
    const long  = Math.max(sw, sh);
    const short = Math.min(sw, sh);
    state.aspect = short > 0 ? long / short : 16 / 9;
    state.aspectName = aspectNameOf(state.aspect);
    state.maxRenderHeight = Math.round(short * state.dpr);
    state.orientation = (window.innerWidth >= window.innerHeight) ? 'landscape' : 'portrait';
  }

  async function detect() {
    readScreen();
    const measured = await measureHz();
    state.measuredHz = measured;
    state.screenHz = nearestHz(measured);
    if (!state.targetHz || state.targetHz > state.screenHz) state.targetHz = state.screenHz;
    if (!state.renderHeight || state.renderHeight > state.maxRenderHeight) {
      state.renderHeight = HEIGHT_LIST.filter(h => h <= state.maxRenderHeight).pop() || 720;
    }
    if (!detectedOnce) {
      detectedOnce = true;
      ONCE('detect-done', 'экран ' + state.screenHz + ' Гц, maxRenderHeight=' + state.maxRenderHeight +
        ', dpr=' + state.dpr + ', aspect=' + state.aspectName,
        ['readScreen()', 'measureHz()', 'nearestHz()']);
    }
    watchDpr();
    return { ...state };
  }

  function watchDpr() {
    try {
      if (dprQuery && dprQuery.removeEventListener) dprQuery.removeEventListener('change', onDprChange);
      dprQuery = matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
      if (dprQuery.addEventListener) dprQuery.addEventListener('change', onDprChange);
    } catch (e) { /* matchMedia недоступен — не критично, молчим */ }
  }

  function onDprChange() {
    readScreen();
    watchDpr();
    refreshAllTargets();
  }

  // ---------------------------------------------------------------- лимиты железа
  function hzOptions() {
    const list = HZ_LIST.filter(h => h <= state.screenHz);
    return list.length ? list : [state.screenHz];
  }

  function heightOptions() {
    const list = HEIGHT_LIST.filter(h => h <= state.maxRenderHeight);
    return list.length ? list : [Math.min(720, state.maxRenderHeight)];
  }

  function flickerMax() {
    return Math.max(1, Math.floor(state.screenHz / 25));
  }

  function clampSettings(s) {
    s = s || {};
    const hz = hzOptions();
    const hs = heightOptions();
    const fm = flickerMax();

    const wantHz = Number(s.refreshRate) || state.targetHz || state.screenHz;
    const wantH  = Number(s.renderHeight) || state.renderHeight || 720;
    const wantF  = Number(s.flicker) || 0;

    const out = {
      refreshRate:  hz.includes(wantHz) ? wantHz : hz[hz.length - 1],
      renderHeight: hs.includes(wantH)  ? wantH  : (hs.includes(720) ? 720 : hs[hs.length - 1]),
      flicker:      clamp(Math.round(wantF), 0, fm)
    };

    // предупреждаем ТОЛЬКО если реально пришлось ограничить (редкое событие)
    if (out.refreshRate !== wantHz || out.renderHeight !== wantH || out.flicker !== wantF) {
      WARN('clamp-settings', 'ограничено железом: ' + wantHz + '→' + out.refreshRate + ' Гц, ' +
        wantH + '→' + out.renderHeight + 'p, мерцание ' + wantF + '→' + out.flicker,
        ['hzOptions()', 'heightOptions()', 'flickerMax()']);
    }
    return out;
  }

  function setTargets(s) {
    const cl = clampSettings(s);
    const changed = (cl.refreshRate !== state.targetHz) ||
                    (cl.renderHeight !== state.renderHeight) ||
                    (cl.flicker !== state.flicker);
    state.targetHz = cl.refreshRate;
    state.renderHeight = cl.renderHeight;
    state.flicker = cl.flicker;
    acc = 0;
    if (changed) refreshAllTargets();
    return cl;
  }

  // ---------------------------------------------------------------- РЕАЛЬНЫЙ рендер-таргет
  function applyRender(canvas, opts) {
    if (!canvas) {
      WARN('render-fail', 'applyRender: canvas не передан', ['applyRender(canvas, opts)']);
      return null;
    }
    const o = opts || {};
    const wantH = Math.max(240, Number(o.renderHeight) || state.renderHeight || 720);
    const h = Math.round(wantH / 2) * 2;

    let rect = { width: 0, height: 0 };
    try { rect = canvas.getBoundingClientRect(); } catch (e) {}
    const cssW = rect.width  || canvas.clientWidth  || canvas.width  || 1;
    const cssH = rect.height || canvas.clientHeight || canvas.height || 1;
    const ratio = (cssW > 0 && cssH > 0) ? (cssW / cssH) : state.aspect;
    const w = Math.max(320, Math.round(h * ratio / 2) * 2);

    const prev = targets.get(canvas);
    if (prev && prev.w === w && prev.h === h) return prev;   // без лога

    try {
      canvas.width  = w;
      canvas.height = h;
      canvas.style.width  = '100%';
      canvas.style.height = '100%';
      canvas.style.imageRendering = 'auto';   // НЕ pixelated
      canvas.style.display = 'block';
    } catch (e) {
      ERR('render-fail', 'не удалось задать размер буфера ' + w + '×' + h,
        ['canvas.width = w', 'canvas.height = h'], e);
      return null;
    }

    const info = { w: w, h: h, aspect: ratio, cssW: cssW, cssH: cssH, pixels: w * h };
    targets.set(canvas, info);
    tracked.add(canvas);
    return info;
  }

  function detachRender(canvas) {
    if (!canvas) return false;
    targets.delete(canvas);
    tracked.delete(canvas);
    return true;
  }

  function refreshAllTargets() {
    let n = 0;
    tracked.forEach(cv => {
      if (!cv || !cv.isConnected) { tracked.delete(cv); targets.delete(cv); return; }
      targets.delete(cv);
      applyRender(cv, { renderHeight: state.renderHeight });
      n++;
    });
    return n;
  }

  function getRenderInfo(canvas) { return targets.get(canvas) || null; }

  // ---------------------------------------------------------------- мерцание
  function flickerFactor(level, hz) {
    const lvl = clamp(Number(level) || 0, 0, flickerMax());
    if (!lvl) return 1;
    const rate = hz || state.screenHz || 60;
    const period = Math.max(2, Math.round(rate / 24));
    flickerFrame = (flickerFrame + 1) % period;
    const ampPerStep = 0.006 / Math.max(1, Math.floor(rate / 25));
    const phase = (flickerFrame / period) * Math.PI * 2;
    return 1 + Math.sin(phase) * ampPerStep * lvl;
  }

  function flickerInfo() {
    const rate = state.screenHz || 60;
    const period = Math.max(2, Math.round(rate / 24));
    return {
      max: flickerMax(),
      period: period,
      cycleHz: +(rate / period).toFixed(1),
      ampPerStepPct: +((0.006 / Math.max(1, Math.floor(rate / 25))) * 100).toFixed(3)
    };
  }

  // ---------------------------------------------------------------- аналитическая пружина
  function spring(x, v, target, k, c, dt, m) {
    const mass = m || 1;
    const w0 = Math.sqrt(k / mass);
    const z  = c / (2 * Math.sqrt(k * mass));
    const dx = x - target;
    const step = clamp(dt, 0, 0.1);

    if (z < 1 - 1e-6) {
      const wd = w0 * Math.sqrt(1 - z * z);
      const e  = Math.exp(-z * w0 * step);
      const A = dx, B = (v + z * w0 * dx) / wd;
      const cs = Math.cos(wd * step), sn = Math.sin(wd * step);
      return [
        target + e * (A * cs + B * sn),
        e * ((B * wd - A * z * w0) * cs - (A * wd + B * z * w0) * sn)
      ];
    }
    if (Math.abs(z - 1) <= 1e-6) {
      const r = -w0;
      const e = Math.exp(r * step);
      const A = dx, B = v - r * dx;
      return [target + e * (A + B * step), e * (B + r * (A + B * step))];
    }
    const s = Math.sqrt(z * z - 1);
    const r1 = -w0 * (z - s), r2 = -w0 * (z + s);
    const A = (v - r2 * dx) / (r1 - r2), B = dx - A;
    const e1 = Math.exp(r1 * step), e2 = Math.exp(r2 * step);
    return [target + A * e1 + B * e2, A * r1 * e1 + B * r2 * e2];
  }

  const springStep = (x, v, target, k, c, dt) => spring(x, v, target, k, c, dt);

  // ---------------------------------------------------------------- кадровый цикл (FIXED-STEP)
  function loop(t) {
    rafId = requestAnimationFrame(loop);

    if (!lastT) { lastT = t; fpsT = t; return; }
    let dt = (t - lastT) / 1000;
    lastT = t;

    // защита от гигантского скачка (сворачивание/лаг) — предупреждаем редко
    if (dt > LAG_CLAMP) {
      state.droppedFrames++;
      if (t - state.lastLagWarn > BUDGET_WARN_GAP) {
        state.lastLagWarn = t;
        WARN('loop-lag', 'скачок кадра ' + (dt * 1000).toFixed(0) + ' мс — обрезан до ' + (LAG_CLAMP * 1000) + ' мс',
          ['if (dt > LAG_CLAMP) dt = LAG_CLAMP']);
      }
      dt = LAG_CLAMP;
    }
    if (dt <= 0) return;

    state.frameDelta = dt;
    state.frameMs = +(dt * 1000).toFixed(2);
    state.frames++;

    // FPS считаем ВНУТРИ, без логов
    fpsAcc += dt; fpsN++;
    if (t - fpsT >= FPS_WINDOW_MS) {
      state.fps = fpsN / fpsAcc;
      fpsAcc = 0; fpsN = 0; fpsT = t;
    }

    if (state.paused) return;

    // ★ FIXED-STEP: подписчикам всегда ровно minStep, остаток — в аккумуляторе ★
    const target = state.targetHz || state.screenHz || 60;
    const minStep = 1 / target;
    acc += dt;

    if (acc + 1e-9 < minStep) { state.throttledFrames++; return; }

    let steps = 0;
    while (acc + 1e-9 >= minStep && steps < MAX_SUBSTEPS) { acc -= minStep; steps++; }
    if (acc > minStep * MAX_SUBSTEPS) acc = 0;   // сброс при сильном отставании

    const step = minStep * steps;

    // предупреждение о тяжёлом кадре — не чаще раза в 15 с
    if (step * 1000 > BUDGET_WARN_MS && t - state.lastBudgetWarn > BUDGET_WARN_GAP) {
      state.lastBudgetWarn = t;
      WARN('budget-warn', 'кадр ' + (step * 1000).toFixed(1) + ' мс превышает бюджет ' + BUDGET_WARN_MS +
        ' мс — снизьте разрешение или частоту', ['if (step*1000 > BUDGET_WARN_MS)']);
    }

    // отдаём один фиксированный шаг за подшаг — физика не зависит от герцовки
    subs.forEach((fn, key) => {
      try {
        for (let i = 0; i < steps; i++) fn(minStep, t);
      } catch (e) {
        ERR('subscriber-error', 'подписчик "' + key + '" упал — отключён', ['fn(minStep, t)'], e);
        subs.delete(key);
        if (window.WError) WError.runtime('Ошибка кадрового подписчика: ' + key, e);
      }
    });
  }

  function start() {
    if (rafId !== null) return false;
    lastT = 0; acc = 0; fpsAcc = 0; fpsN = 0; fpsT = 0;
    state.running = true;
    rafId = requestAnimationFrame(loop);
    if (!startedOnce) {
      startedOnce = true;
      ONCE('loop-start', 'кадровый цикл запущен (цель ' + state.targetHz + ' Гц, экран ' + state.screenHz + ' Гц)',
        ['requestAnimationFrame(loop)', 'fixed-step accumulator']);
    }
    return true;
  }

  function stop() {
    if (rafId === null) return false;
    cancelAnimationFrame(rafId);
    rafId = null;
    state.running = false;
    ONCE('loop-stop', 'кадровый цикл остановлен', ['cancelAnimationFrame(rafId)']);
    return true;
  }

  function subscribe(key, fn) {
    if (!key || typeof fn !== 'function') {
      WARN('subscribe-fail', 'некорректная подписка: key=' + key, ['subscribe(key, fn)']);
      return false;
    }
    subs.set(key, fn);
    start();
    return true;
  }

  function unsubscribe(key) {
    const had = subs.delete(key);
    if (!subs.size) stop();
    return had;
  }

  function unsubscribePrefix(prefix) {
    let n = 0;
    [...subs.keys()].forEach(k => { if (String(k).indexOf(prefix) === 0) { subs.delete(k); n++; } });
    if (!subs.size) stop();
    return n;
  }

  function pause() {
    if (state.paused) return false;
    state.paused = true;
    return true;
  }

  function resume() {
    if (!state.paused) return false;
    state.paused = false;
    lastT = 0; acc = 0;
    return true;
  }

  // ---------------------------------------------------------------- авто-качество
  let lowFpsSince = 0;
  let lastQualityWarn = 0;
  function autoQualityCheck() {
    const target = state.targetHz || 60;
    if (!state.fps) return null;
    if (state.fps < target * 0.8) {
      if (!lowFpsSince) lowFpsSince = performance.now();
      else if (performance.now() - lowFpsSince > 4000) {
        const hs = heightOptions();
        const i = hs.indexOf(state.renderHeight);
        const suggest = i > 0 ? hs[i - 1] : null;
        lowFpsSince = 0;
        if (suggest && performance.now() - lastQualityWarn > 20000) {
          lastQualityWarn = performance.now();
          WARN('quality-auto', 'держим ' + state.fps.toFixed(1) + ' fps из ' + target +
            ' — рекомендуется ' + suggest + 'p вместо ' + state.renderHeight + 'p',
            ['if (fps < target*0.8)', 'heightOptions()[i-1]']);
          return { suggest: suggest, fps: state.fps };
        }
      }
    } else lowFpsSince = 0;
    return null;
  }

  // ---------------------------------------------------------------- fullscreen / orientation
  async function enterFullscreen(el) {
    const node = el || document.documentElement;
    try {
      const req = node.requestFullscreen || node.webkitRequestFullscreen || node.msRequestFullscreen;
      if (!req) throw new Error('fullscreen API недоступен');
      await req.call(node, { navigationUI: 'hide' });
      return true;
    } catch (e) {
      WARN('fullscreen-fail', 'не удалось войти в fullscreen', ['node.requestFullscreen'], e);
      return false;
    }
  }

  async function exitFullscreen() {
    try {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (!ex) return false;
      await ex.call(document);
      return true;
    } catch (e) {
      WARN('fullscreen-fail', 'выход из fullscreen не удался', ['document.exitFullscreen'], e);
      return false;
    }
  }

  async function lockOrientation(mode) {
    try {
      if (!screen.orientation || !screen.orientation.lock) throw new Error('orientation.lock недоступен');
      await screen.orientation.lock(mode || 'landscape');
      return true;
    } catch (e) {
      // на десктопе это норма — не логируем как ошибку
      return false;
    }
  }

  // ---------------------------------------------------------------- статистика / сброс
  function stats() {
    return {
      screen: { w: state.screenW, h: state.screenH, dpr: state.dpr, hz: state.screenHz, measured: state.measuredHz, aspect: state.aspectName, orientation: state.orientation },
      limits: { maxRenderHeight: state.maxRenderHeight, hz: hzOptions(), heights: heightOptions(), flickerMax: flickerMax() },
      targets: { hz: state.targetHz, renderHeight: state.renderHeight, flicker: state.flicker },
      runtime: { fps: +state.fps.toFixed(2), frameMs: state.frameMs, frames: state.frames, dropped: state.droppedFrames, throttled: state.throttledFrames, subscribers: subs.size, running: state.running, paused: state.paused },
      canvases: tracked.size
    };
  }

  function frameStats() {
    return { fps: state.fps, frameMs: state.frameMs, delta: state.frameDelta, frames: state.frames, dropped: state.droppedFrames, throttled: state.throttledFrames };
  }

  function reset() {
    stop();
    subs.clear();
    tracked.forEach(cv => targets.delete(cv));
    tracked.clear();
    state.frames = 0; state.droppedFrames = 0; state.throttledFrames = 0;
    state.fps = 0; state.frameMs = 16.7;
    flickerFrame = 0; lowFpsSince = 0;
    startedOnce = false;
  }

  // ---------------------------------------------------------------- слушатели окружения
  function hookEnvironment() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pause(); else resume();
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => { readScreen(); refreshAllTargets(); }, 250);
    });
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { readScreen(); refreshAllTargets(); }, 250);
    });
    document.addEventListener('fullscreenchange', () => {
      readScreen();
      refreshAllTargets();
    });
  }

  // ---------------------------------------------------------------- публичный API
  const API = {
    detect, measureHz, nearestHz, readScreen,
    hzOptions, heightOptions, flickerMax, clampSettings, setTargets,
    applyRender, detachRender, refreshAllTargets, getRenderInfo,
    flickerFactor, flickerInfo,
    spring, springStep,
    subscribe, unsubscribe, unsubscribePrefix, start, stop, pause, resume,
    autoQualityCheck,
    enterFullscreen, exitFullscreen, lockOrientation,
    stats, frameStats, reset,
    HZ_LIST, HEIGHT_LIST, ASPECTS,
    get fps()        { return state.fps; },
    get frameDelta() { return state.frameDelta; },
    get frameMs()    { return state.frameMs; },
    get hz()         { return state.screenHz; },
    get dpr()        { return state.dpr; },
    get aspect()     { return state.aspect; },
    get state()      { return { ...state }; }
  };
  window.WDisplay = API;

  // ---------------------------------------------------------------- старт
  API.ready = (async () => {
    hookEnvironment();
    const s = await detect();
    start();
    ONCE('init', 'дисплей готов: ' + s.screenHz + ' Гц, maxH=' + s.maxRenderHeight + ', aspect=' + s.aspectName,
      ['hookEnvironment()', 'detect()', 'start()']);
    return s;
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { API.ready.catch(e => ERR('init-fail', 'инициализация дисплея не удалась', ['API.ready'], e)); });
  } else {
    API.ready.catch(e => ERR('init-fail', 'инициализация дисплея не удалась', ['API.ready'], e));
  }
})();
