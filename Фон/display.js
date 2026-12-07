// Фон/display.js
// ============================================================================
// ДИСПЛЕЙ / РЕНДЕР / КАДРОВЫЙ ЦИКЛ Woland's Mansion
// ----------------------------------------------------------------------------
// 1) Определяет возможности экрана: герцовка, dpr, физические размеры, соотношение.
// 2) Ограничивает настройки железом: нельзя выставить Гц/высоту больше доступных.
// 3) РЕАЛЬНЫЙ рендер-таргет: canvas.width/height = высота_рендера × авто-ширина.
//    Это НЕ пиксельное наложение и НЕ pixelated-масштабирование: буфер реально
//    меньше → GPU/CPU считает меньше фрагментов → кадр быстрее.
//    CSS-размер остаётся 100%, браузер масштабирует один раз билинейно.
// 4) Единый кадровый цикл с ограничителем частоты и аналитической пружиной —
//    одинаковая плавность на 60 / 90 / 120 / 144 / 240 Гц.
// 5) Мерцание (temporal dither) — микро-сглаживание, безопасное для глаз.
//
// Публичный API: window.WDisplay
// ============================================================================
(function () {
  'use strict';

  // ---------------------------------------------------------------- константы
  const HZ_LIST     = [25, 30, 45, 60, 90, 120, 144, 165, 240];
  const HEIGHT_LIST = [500, 600, 720, 840, 980, 1080, 1440, 2160, 2880];
  const ASPECTS = {
    '4:3':   4 / 3,
    '16:10': 16 / 10,
    '16:9':  16 / 9,
    '18:9':  18 / 9,
    '19.5:9': 19.5 / 9,
    '20:9':  20 / 9,
    '21:9':  21 / 9
  };
  const HZ_SAMPLE_FRAMES = 30;      // кадров для замера герцовки
  const LAG_CLAMP        = 0.25;    // с, защита от «прыжка» после сворачивания
  const FPS_WINDOW_MS    = 500;     // окно усреднения FPS
  const BUDGET_WARN_MS   = 24;      // порог предупреждения о тяжёлом кадре

  // ---------------------------------------------------------------- состояние
  const state = {
    // железо
    screenW: 0, screenH: 0,
    dpr: 1,
    aspect: 16 / 9,
    aspectName: '16:9',
    measuredHz: 60,
    screenHz: 60,
    maxRenderHeight: 1080,
    orientation: 'landscape',
    // цели (из настроек, ограничены железом)
    targetHz: 60,
    renderHeight: 720,
    flicker: 0,
    // runtime
    fps: 0,
    frameMs: 16.7,
    frameDelta: 1 / 60,
    frames: 0,
    droppedFrames: 0,
    throttledFrames: 0,
    running: false,
    paused: false,
    lastBudgetWarn: 0
  };

  const subs = new Map();          // key -> fn(dt, t)
  const targets = new WeakMap();   // canvas -> { w, h, aspect, cssW, cssH }
  let rafId = null;
  let lastT = 0;
  let acc = 0;
  let fpsAcc = 0, fpsN = 0, fpsT = 0;
  let flickerFrame = 0;
  let dprQuery = null;

  // ---------------------------------------------------------------- лог-хелпер
  function L(action, message, code, error, level, data) {
    try {
      if (!window.WLogs) return;
      const fn = level === 'error' ? WLogs.error
               : level === 'warn'  ? WLogs.warn
               : level === 'debug' ? WLogs.debug
               : WLogs.info;
      fn.call(WLogs, 'display', action, message, code, error, data);
    } catch (e) {}
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const nowMs = () => (performance && performance.now) ? performance.now() : Date.now();

  // ---------------------------------------------------------------- замер герцовки
  function measureHz(frames) {
    const need = Math.max(8, frames || HZ_SAMPLE_FRAMES);
    return new Promise((resolve) => {
      const deltas = [];
      let last = nowMs();
      let n = 0;
      const step = (t) => {
        const d = t - last;
        last = t;
        if (d > 0.5 && d < 200) deltas.push(d);
        n++;
        if (n < need) { requestAnimationFrame(step); return; }
        if (!deltas.length) {
          L('hz-measure', 'нет валидных замеров — принято 60 Гц', ['requestAnimationFrame(step)'], null, 'warn');
          resolve(60); return;
        }
        deltas.sort((a, b) => a - b);
        const median = deltas[Math.floor(deltas.length / 2)];
        const hz = Math.round(1000 / median);
        L('hz-sample', 'медиана кадра ' + median.toFixed(2) + ' мс → ' + hz + ' Гц (' + deltas.length + ' замеров)',
          ['deltas.sort()', 'median = deltas[len/2]', 'hz = round(1000/median)'], null, 'debug', { median: median, hz: hz });
        resolve(hz);
      };
      requestAnimationFrame(step);
    });
  }

  function nearestHz(hz) {
    let best = HZ_LIST[0];
    for (const h of HZ_LIST) if (Math.abs(h - hz) < Math.abs(best - hz)) best = h;
    if (best > hz + 6) {
      // не завышаем: берём ближайший НЕ ВЫШЕ измеренного
      const lower = HZ_LIST.filter(h => h <= hz + 2);
      if (lower.length) best = lower[lower.length - 1];
    }
    L('hz-clamp', 'измерено ' + hz + ' Гц → ближайший поддерживаемый ' + best + ' Гц', ['nearestHz(hz)'], null, 'debug');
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

    // физический максимум высоты рендера = короткая сторона × dpr
    state.maxRenderHeight = Math.round(short * state.dpr);

    state.orientation = (window.innerWidth >= window.innerHeight) ? 'landscape' : 'portrait';

    L('screen-info', sw + '×' + sh + ' css, dpr=' + state.dpr + ',物理 short=' + short + ' → maxRenderHeight=' + state.maxRenderHeight,
      ['screen.width/height', 'devicePixelRatio', 'maxRenderHeight = short * dpr'], null, 'info',
      { screenW: sw, screenH: sh, dpr: state.dpr, maxRenderHeight: state.maxRenderHeight });

    L('aspect-calc', 'соотношение ' + state.aspect.toFixed(4) + ' ≈ ' + state.aspectName,
      ['aspect = long/short', 'aspectNameOf(aspect)'], null, 'debug');

    L('orientation', state.orientation + ' (' + window.innerWidth + '×' + window.innerHeight + ')',
      ['innerWidth >= innerHeight'], null, 'debug');
  }

  async function detect() {
    L('detect-start', 'определение возможностей экрана', ['readScreen()', 'measureHz()']);
    readScreen();
    const measured = await measureHz();
    state.measuredHz = measured;
    state.screenHz = nearestHz(measured);
    if (!state.targetHz || state.targetHz > state.screenHz) state.targetHz = state.screenHz;
    if (!state.renderHeight || state.renderHeight > state.maxRenderHeight) {
      state.renderHeight = HEIGHT_LIST.filter(h => h <= state.maxRenderHeight).pop() || 720;
    }
    L('detect-done', 'экран ' + state.screenHz + ' Гц, maxH=' + state.maxRenderHeight + ', aspect=' + state.aspectName + ', таргет ' + state.targetHz + ' Гц / ' + state.renderHeight + 'p',
      ['measureHz()', 'nearestHz()', 'clamp targets'], null, 'info', { ...state });
    watchDpr();
    return { ...state };
  }

  function watchDpr() {
    try {
      if (dprQuery && dprQuery.removeEventListener) dprQuery.removeEventListener('change', onDprChange);
      dprQuery = matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
      if (dprQuery.addEventListener) dprQuery.addEventListener('change', onDprChange);
    } catch (e) {
      L('dpr-change', 'matchMedia(resolution) недоступен', ['matchMedia(...dppx)'], e, 'debug');
    }
  }

  function onDprChange() {
    const old = state.dpr;
    readScreen();
    L('dpr-change', 'dpr ' + old + ' → ' + state.dpr + ', maxRenderHeight=' + state.maxRenderHeight,
      ['matchMedia change', 'readScreen()']);
    watchDpr();
    refreshAllTargets();
  }

  // ---------------------------------------------------------------- лимиты железа
  function hzOptions() {
    const list = HZ_LIST.filter(h => h <= state.screenHz);
    L('limits-refresh', 'доступные частоты: ' + list.join(', ') + ' Гц (экран ' + state.screenHz + ')',
      ['HZ_LIST.filter(h => h <= screenHz)'], null, 'debug');
    return list.length ? list : [state.screenHz];
  }

  function heightOptions() {
    const list = HEIGHT_LIST.filter(h => h <= state.maxRenderHeight);
    L('limits-height', 'доступные высоты рендера: ' + list.join(', ') + 'p (максимум ' + state.maxRenderHeight + ')',
      ['HEIGHT_LIST.filter(h => h <= maxRenderHeight)'], null, 'debug');
    return list.length ? list : [Math.min(720, state.maxRenderHeight)];
  }

  function flickerMax() {
    const n = Math.max(1, Math.floor(state.screenHz / 25));
    L('flicker-max', 'максимальный уровень мерцания ' + n + ' при ' + state.screenHz + ' Гц',
      ['floor(screenHz / 25)'], null, 'debug');
    return n;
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

    if (out.refreshRate !== wantHz || out.renderHeight !== wantH || out.flicker !== wantF) {
      L('clamp-settings', 'ограничено железом: ' + wantHz + '→' + out.refreshRate + ' Гц, ' +
        wantH + '→' + out.renderHeight + 'p, мерцание ' + wantF + '→' + out.flicker,
        ['hzOptions()', 'heightOptions()', 'flickerMax()', 'clamp(...)'], null, 'warn',
        { requested: { wantHz, wantH, wantF }, applied: out });
    } else {
      L('clamp-settings', 'настройки в пределах железа: ' + out.refreshRate + ' Гц / ' + out.renderHeight + 'p / мерцание ' + out.flicker,
        ['hzOptions()', 'heightOptions()', 'flickerMax()'], null, 'debug');
    }
    return out;
  }

  function setTargets(s) {
    const cl = clampSettings(s);
    const changed = (cl.refreshRate !== state.targetHz) || (cl.renderHeight !== state.renderHeight) || (cl.flicker !== state.flicker);
    state.targetHz = cl.refreshRate;
    state.renderHeight = cl.renderHeight;
    state.flicker = cl.flicker;
    acc = 0;
    L('targets-set', 'цели: ' + state.targetHz + ' Гц, ' + state.renderHeight + 'p, мерцание ' + state.flicker + '/' + flickerMax(),
      ['clampSettings(s)', 'state.targetHz/renderHeight/flicker = ...'], null, changed ? 'info' : 'debug');
    if (changed) refreshAllTargets();
    return cl;
  }

  // ---------------------------------------------------------------- РЕАЛЬНЫЙ рендер-таргет
  // Буфер canvas уменьшается/увеличивается физически. Никакого pixelated.
  const tracked = new Set();

  function applyRender(canvas, opts) {
    if (!canvas) {
      L('render-fail', 'applyRender: canvas не передан', ['applyRender(canvas, opts)'], null, 'warn');
      return null;
    }
    const o = opts || {};
    const wantH = Math.max(240, Number(o.renderHeight) || state.renderHeight || 720);
    const h = Math.round(wantH / 2) * 2;

    // ширина считается по фактическому соотношению элемента (авто под 16:9 / 20:9 / 21:9 …)
    let rect = { width: 0, height: 0 };
    try { rect = canvas.getBoundingClientRect(); } catch (e) {}
    const cssW = rect.width  || canvas.clientWidth  || canvas.width  || 1;
    const cssH = rect.height || canvas.clientHeight || canvas.height || 1;
    const ratio = (cssW > 0 && cssH > 0) ? (cssW / cssH) : state.aspect;
    const w = Math.max(320, Math.round(h * ratio / 2) * 2);

    const prev = targets.get(canvas);
    if (prev && prev.w === w && prev.h === h) {
      L('render-skip', (canvas.id || 'canvas') + ' уже ' + w + '×' + h + ' — пересборка не нужна',
        ['targets.get(canvas)', 'prev.w === w && prev.h === h'], null, 'debug');
      return prev;
    }

    try {
      canvas.width  = w;
      canvas.height = h;
      canvas.style.width  = '100%';
      canvas.style.height = '100%';
      canvas.style.imageRendering = 'auto';   // ← НЕ pixelated: реальное масштабирование, не сетка
      canvas.style.display = 'block';
    } catch (e) {
      L('render-fail', 'не удалось задать размер буфера', ['canvas.width = w', 'canvas.height = h'], e, 'error');
      return null;
    }

    const info = { w: w, h: h, aspect: ratio, cssW: cssW, cssH: cssH, pixels: w * h };
    targets.set(canvas, info);
    tracked.add(canvas);

    L('render-apply', (canvas.id || canvas.className || 'canvas') + ': буфер ' + w + '×' + h +
      ' (' + info.pixels.toLocaleString('ru-RU') + ' фрагментов), CSS ' + Math.round(cssW) + '×' + Math.round(cssH) + ', aspect ' + ratio.toFixed(3),
      ['canvas.width = round(h*aspect)', 'canvas.height = renderHeight', 'style.width/height = 100%', 'imageRendering = auto'],
      null, 'info', info);

    L('render-aspect', 'авто-ширина под соотношение ' + ratio.toFixed(4) + ' (' + aspectNameOf(ratio) + ')',
      ['ratio = cssW/cssH', 'w = round(h*ratio)'], null, 'debug');

    estimateCost(info);
    return info;
  }

  function estimateCost(info) {
    // оценка нагрузки относительно 1080p@20:9 (эвристика для лога/подсказок)
    const basePx = 2400 * 1080;
    const rel = info.pixels / basePx;
    const ms = +(8.0 * rel).toFixed(2);
    const cap = ms > 0 ? Math.min(state.screenHz, Math.floor(1000 / ms)) : state.screenHz;
    L('render-cost', info.w + '×' + info.h + ': ×' + rel.toFixed(2) + ' нагрузки, ~' + ms + ' мс/кадр, потолок ≈ ' + cap + ' fps',
      ['rel = pixels / (2400*1080)', 'ms = 8.0 * rel', 'cap = min(screenHz, 1000/ms)'], null, 'debug',
      { pixels: info.pixels, rel: +rel.toFixed(3), estMs: ms, estFpsCap: cap });
    if (ms > BUDGET_WARN_MS) {
      L('budget-warn', 'высокое разрешение может не держать ' + state.targetHz + ' Гц (~' + ms + ' мс/кадр)',
        ['estimateCost(info)'], null, 'warn', { estMs: ms, targetHz: state.targetHz });
    }
  }

  function detachRender(canvas) {
    if (!canvas) return false;
    targets.delete(canvas);
    tracked.delete(canvas);
    L('render-detach', 'canvas отписан от рендер-таргетов', ['targets.delete(canvas)', 'tracked.delete(canvas)'], null, 'debug');
    return true;
  }

  function refreshAllTargets() {
    let n = 0;
    tracked.forEach(cv => {
      if (!cv || !cv.isConnected) { tracked.delete(cv); targets.delete(cv); return; }
      targets.delete(cv);              // форсируем пересчёт
      applyRender(cv, { renderHeight: state.renderHeight });
      n++;
    });
    L('render-resize', 'обновлено рендер-таргетов: ' + n + ' (высота ' + state.renderHeight + 'p)',
      ['tracked.forEach(applyRender)'], null, n ? 'info' : 'debug');
    return n;
  }

  function getRenderInfo(canvas) { return targets.get(canvas) || null; }

  // ---------------------------------------------------------------- мерцание
  // Микро-вариация яркости по кадрам. Частота цикла >= ~22 Гц — не воспринимается как мигание.
  function flickerFactor(level, hz) {
    const lvl = clamp(Number(level) || 0, 0, flickerMax());
    if (!lvl) return 1;
    const rate = hz || state.screenHz || 60;
    const period = Math.max(2, Math.round(rate / 24));
    flickerFrame = (flickerFrame + 1) % period;
    const ampPerStep = 0.006 / Math.max(1, Math.floor(rate / 25));
    const phase = (flickerFrame / period) * Math.PI * 2;
    const f = 1 + Math.sin(phase) * ampPerStep * lvl;
    if (flickerFrame === 0) {
      L('flicker-frame', 'паттерн ' + period + ' кадр(ов) @' + rate + ' Гц, уровень ' + lvl + ', амплитуда ' + (ampPerStep * lvl * 100).toFixed(3) + '%',
        ['period = round(hz/24)', 'ampPerStep = 0.006 / floor(hz/25)', 'f = 1 + sin(phase)*amp*lvl'], null, 'debug');
    }
    return f;
  }

  function flickerInfo() {
    const rate = state.screenHz || 60;
    const period = Math.max(2, Math.round(rate / 24));
    const info = {
      max: flickerMax(),
      period: period,
      cycleHz: +(rate / period).toFixed(1),
      ampPerStepPct: +((0.006 / Math.max(1, Math.floor(rate / 25))) * 100).toFixed(3)
    };
    L('flicker-factor', 'мерцание: 0..' + info.max + ', цикл ' + info.cycleHz + ' Гц, шаг ' + info.ampPerStepPct + '%',
      ['flickerInfo()'], null, 'debug', info);
    return info;
  }

  // ---------------------------------------------------------------- аналитическая пружина
  // Точное решение уравнения пружины за dt → траектория зависит от ВРЕМЕНИ, не от числа кадров.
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
      const nx = target + e * (A * cs + B * sn);
      const nv = e * ((B * wd - A * z * w0) * cs - (A * wd + B * z * w0) * sn);
      return [nx, nv];
    }
    if (Math.abs(z - 1) <= 1e-6) {
      const r = -w0;
      const e = Math.exp(r * step);
      const A = dx, B = v - r * dx;
      const nx = target + e * (A + B * step);
      const nv = e * (B + r * (A + B * step));
      L('spring-critical', 'критическое демпфирование (ζ=1)', ['z ≈ 1', 'r = -w0'], null, 'debug');
      return [nx, nv];
    }
    const s = Math.sqrt(z * z - 1);
    const r1 = -w0 * (z - s), r2 = -w0 * (z + s);
    const A = (v - r2 * dx) / (r1 - r2), B = dx - A;
    const e1 = Math.exp(r1 * step), e2 = Math.exp(r2 * step);
    L('spring-over', 'передемпфирование (ζ=' + z.toFixed(3) + ')', ['z > 1', 'r1,r2 = -w0*(z ∓ sqrt(z²-1))'], null, 'debug');
    return [target + A * e1 + B * e2, A * r1 * e1 + B * r2 * e2];
  }

  // совместимость: step-версия для блоков, которые хотят фиксированный шаг
  function springStep(x, v, target, k, c, dt) {
    const [nx, nv] = spring(x, v, target, k, c, dt);
    L('spring-step', 'шаг ' + (dt * 1000).toFixed(1) + ' мс → x=' + nx.toFixed(2), ['spring(x,v,target,k,c,dt)'], null, 'debug');
    return [nx, nv];
  }

  // ---------------------------------------------------------------- кадровый цикл
  function loop(t) {
    rafId = requestAnimationFrame(loop);

    if (!lastT) { lastT = t; fpsT = t; return; }
    let dt = (t - lastT) / 1000;
    lastT = t;

    if (dt > LAG_CLAMP) {
      L('loop-lag', 'скачок кадра ' + (dt * 1000).toFixed(0) + ' мс — обрезан до ' + (LAG_CLAMP * 1000) + ' мс',
        ['if (dt > LAG_CLAMP) dt = LAG_CLAMP'], null, 'warn', { rawDt: dt });
      state.droppedFrames++;
      dt = LAG_CLAMP;
    }
    if (dt <= 0) return;

    state.frameDelta = dt;
    state.frameMs = +(dt * 1000).toFixed(2);
    state.frames++;

    // FPS
    fpsAcc += dt; fpsN++;
    if (t - fpsT >= FPS_WINDOW_MS) {
      state.fps = fpsN / fpsAcc;
      L('fps-update', state.fps.toFixed(1) + ' fps (кадр ' + state.frameMs + ' мс), цель ' + state.targetHz + ' Гц',
        ['fps = fpsN / fpsAcc'], null, 'debug', { fps: +state.fps.toFixed(2), frameMs: state.frameMs });
      fpsAcc = 0; fpsN = 0; fpsT = t;
    }

    if (state.paused) return;

    // ограничитель частоты: держим ровно targetHz обновлений в секунду
    const target = state.targetHz || state.screenHz || 60;
    const minStep = 1 / target;
    acc += dt;
    if (acc + 1e-9 < minStep) {
      state.throttledFrames++;
      return;
    }
    let step = acc;
    acc = acc % minStep;
    if (step > LAG_CLAMP) step = LAG_CLAMP;

    if (step * 1000 > BUDGET_WARN_MS && t - state.lastBudgetWarn > 3000) {
      state.lastBudgetWarn = t;
      L('budget-warn', 'кадр ' + (step * 1000).toFixed(1) + ' мс превышает бюджет ' + BUDGET_WARN_MS + ' мс — снизьте разрешение',
        ['if (step*1000 > BUDGET_WARN_MS)'], null, 'warn', { stepMs: +(step * 1000).toFixed(1) });
    }

    L('loop-throttle', 'шаг ' + (step * 1000).toFixed(2) + ' мс при цели ' + target + ' Гц', ['acc += dt', 'acc %= minStep'], null, 'debug');

    subs.forEach((fn, key) => {
      try { fn(step, t); }
      catch (e) {
        L('subscriber-error', 'подписчик ' + key + ' упал — отключён', ['fn(step, t)'], e, 'error');
        subs.delete(key);
        if (window.WError) WError.runtime('Ошибка кадрового подписчика: ' + key, e);
      }
    });

    L('loop-tick', 'кадр обработан: ' + subs.size + ' подписчик(ов), ' + (step * 1000).toFixed(2) + ' мс',
      ['subs.forEach(fn => fn(step,t))'], null, 'debug');
  }

  function start() {
    if (rafId !== null) return false;
    lastT = 0; acc = 0; fpsAcc = 0; fpsN = 0; fpsT = 0;
    state.running = true;
    rafId = requestAnimationFrame(loop);
    L('loop-start', 'кадровый цикл запущен (цель ' + state.targetHz + ' Гц, экран ' + state.screenHz + ' Гц)',
      ['requestAnimationFrame(loop)']);
    return true;
  }

  function stop() {
    if (rafId === null) return false;
    cancelAnimationFrame(rafId);
    rafId = null;
    state.running = false;
    L('loop-stop', 'кадровый цикл остановлен', ['cancelAnimationFrame(rafId)']);
    return true;
  }

  function subscribe(key, fn) {
    if (!key || typeof fn !== 'function') {
      L('subscribe', 'некорректная подписка', ['subscribe(key, fn)'], null, 'warn');
      return false;
    }
    const existed = subs.has(key);
    subs.set(key, fn);
    L('subscribe', key + (existed ? ' (заменён)' : '') + ', всего ' + subs.size, ['subs.set(key, fn)']);
    start();
    return true;
  }

  function unsubscribe(key) {
    const had = subs.delete(key);
    L('unsubscribe', key + (had ? ' удалён' : ' не найден') + ', осталось ' + subs.size, ['subs.delete(key)'], null, had ? 'info' : 'debug');
    if (!subs.size) stop();
    return had;
  }

  function unsubscribePrefix(prefix) {
    let n = 0;
    [...subs.keys()].forEach(k => { if (String(k).indexOf(prefix) === 0) { subs.delete(k); n++; } });
    L('unsubscribe', 'по префиксу "' + prefix + '" удалено ' + n, ['subs.keys().filter(startsWith)']);
    if (!subs.size) stop();
    return n;
  }

  function pause() {
    if (state.paused) return false;
    state.paused = true;
    L('visibility-pause', 'обновления приостановлены', ['state.paused = true']);
    return true;
  }

  function resume() {
    if (!state.paused) return false;
    state.paused = false;
    lastT = 0; acc = 0;
    L('visibility-resume', 'обновления возобновлены', ['state.paused = false', 'lastT = 0']);
    return true;
  }

  // ---------------------------------------------------------------- авто-качество
  // Мягкая подсказка: если долго не держим целевую частоту — предлагаем снизить высоту.
  let lowFpsSince = 0;
  function autoQualityCheck() {
    const target = state.targetHz || 60;
    if (!state.fps) return null;
    if (state.fps < target * 0.8) {
      if (!lowFpsSince) lowFpsSince = nowMs();
      else if (nowMs() - lowFpsSince > 4000) {
        const hs = heightOptions();
        const i = hs.indexOf(state.renderHeight);
        const suggest = i > 0 ? hs[i - 1] : null;
        lowFpsSince = 0;
        if (suggest) {
          L('quality-auto', 'держим ' + state.fps.toFixed(1) + ' fps из ' + target + ' — рекомендуется ' + suggest + 'p вместо ' + state.renderHeight + 'p',
            ['if (fps < target*0.8)', 'heightOptions()[i-1]'], null, 'warn', { fps: state.fps, suggest: suggest });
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
      L('fullscreen-enter', 'полноэкранный режим включён', ['node.requestFullscreen({navigationUI:hide})']);
      return true;
    } catch (e) {
      L('fullscreen-fail', 'не удалось войти в fullscreen', ['node.requestFullscreen'], e, 'warn');
      return false;
    }
  }

  async function exitFullscreen() {
    try {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (!ex) return false;
      await ex.call(document);
      L('fullscreen-exit', 'полноэкранный режим выключен', ['document.exitFullscreen()']);
      return true;
    } catch (e) {
      L('fullscreen-exit', 'выход из fullscreen не удался', ['document.exitFullscreen'], e, 'warn');
      return false;
    }
  }

  async function lockOrientation(mode) {
    try {
      if (!screen.orientation || !screen.orientation.lock) throw new Error('orientation.lock недоступен');
      await screen.orientation.lock(mode || 'landscape');
      L('orientation', 'ориентация зафиксирована: ' + mode, ['screen.orientation.lock(mode)']);
      return true;
    } catch (e) {
      L('orientation', 'фиксация ориентации недоступна', ['screen.orientation.lock'], e, 'debug');
      return false;
    }
  }

  // ---------------------------------------------------------------- статистика / сброс
  function stats() {
    const s = {
      screen: { w: state.screenW, h: state.screenH, dpr: state.dpr, hz: state.screenHz, measured: state.measuredHz, aspect: state.aspectName, orientation: state.orientation },
      limits: { maxRenderHeight: state.maxRenderHeight, hz: hzOptions(), heights: heightOptions(), flickerMax: flickerMax() },
      targets: { hz: state.targetHz, renderHeight: state.renderHeight, flicker: state.flicker },
      runtime: { fps: +state.fps.toFixed(2), frameMs: state.frameMs, frames: state.frames, dropped: state.droppedFrames, throttled: state.throttledFrames, subscribers: subs.size, running: state.running, paused: state.paused },
      canvases: tracked.size
    };
    L('stats', 'fps=' + s.runtime.fps + ', кадр=' + s.runtime.frameMs + 'мс, подписчиков=' + s.runtime.subscribers + ', canvas=' + s.canvases,
      ['stats()'], null, 'debug', s);
    return s;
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
    L('reset', 'состояние дисплея сброшено', ['stop()', 'subs.clear()', 'targets.delete(*)']);
  }

  // ---------------------------------------------------------------- слушатели окружения
  function hookEnvironment() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pause(); else resume();
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => { readScreen(); refreshAllTargets(); }, 250);
    });
    let rt = null;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        readScreen();
        refreshAllTargets();
        L('screen-info', 'resize → ' + window.innerWidth + '×' + window.innerHeight + ', aspect ' + state.aspectName,
          ['window.resize', 'readScreen()', 'refreshAllTargets()'], null, 'debug');
      }, 250);
    });
    document.addEventListener('fullscreenchange', () => {
      L(document.fullscreenElement ? 'fullscreen-enter' : 'fullscreen-exit',
        'fullscreenchange: ' + (!!document.fullscreenElement), ['document.fullscreenElement'], null, 'debug');
      readScreen(); refreshAllTargets();
    });
  }

  // ---------------------------------------------------------------- публичный API
  const API = {
    // детект и лимиты
    detect, measureHz, nearestHz, readScreen,
    hzOptions, heightOptions, flickerMax, clampSettings, setTargets,
    // рендер
    applyRender, detachRender, refreshAllTargets, getRenderInfo,
    // мерцание
    flickerFactor, flickerInfo,
    // физика
    spring, springStep,
    // кадры
    subscribe, unsubscribe, unsubscribePrefix, start, stop, pause, resume,
    // качество
    autoQualityCheck,
    // окружение
    enterFullscreen, exitFullscreen, lockOrientation,
    // сервис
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
    L('init', 'блок дисплея загружен', ['window.WDisplay = API']);
    hookEnvironment();
    const s = await detect();
    start();
    L('init', 'готов: ' + s.screenHz + ' Гц, maxH=' + s.maxRenderHeight + ', aspect=' + s.aspectName,
      ['hookEnvironment()', 'detect()', 'start()']);
    return s;
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { API.ready.catch(() => {}); });
  } else {
    API.ready.catch(() => {});
  }
})();
