// Фон/error.js
// Ранний перехватчик ошибок. Работает в фоне постоянно (запускается сразу после logs.js).
// Типы ошибок:
//   - block-load    : ошибка загрузки блока (импорт модуля)
//   - critical-hang : критическая ошибка, зависающая систему
//   - critical-vuln : критическая ошибка с уязвимостью
//   - runtime       : обычные runtime-ошибки / unhandledrejection
// Экран ошибки: стиль Nintendo GameCube (затемнённый фон игры, красно-фиолетовая панель,
// логотип-куб, название WOLAND'S MANSION), кнопки «Скачать логи» и «Перезапуск».
(function () {
  'use strict';

  // ---------- стили (инжектятся один раз) ----------
  const STYLE_ID = 'werror-style';
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = `
      #werror-overlay {
        position: fixed; inset: 0; z-index: 2147483647;
        display: none; align-items: center; justify-content: center;
        background: rgba(0,0,0,.5);
        font-family: 'WolandFont', 'Courier New', monospace;
      }
      #werror-overlay.show { display: flex; }

      .werror-cube {
        width: 120px; height: 120px; margin-bottom: -30px; position: relative; z-index: 2;
        filter: drop-shadow(0 8px 24px rgba(80,120,255,.6));
      }
      .werror-cube svg { width: 100%; height: 100%; }

      .werror-panel {
        position: relative; z-index: 1;
        width: min(92vw, 560px);
        padding: 28px 24px 24px;
        border-radius: 6px;
        background: linear-gradient(135deg, #d4002a 0%, #b8004a 45%, #7a00aa 100%);
        border: 3px solid rgba(255,255,255,.85);
        box-shadow: 0 0 0 2px rgba(0,0,0,.4), 0 20px 60px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.3);
        text-align: center; color: #fff;
      }

      .werror-title {
        font-size: clamp(22px, 5vw, 34px);
        font-weight: 900; letter-spacing: 3px; line-height: 1.05;
        text-transform: uppercase;
        text-shadow: 0 2px 0 rgba(0,0,0,.35), 0 0 18px rgba(255,255,255,.25);
        margin-bottom: 14px;
      }
      .werror-title .wm-line1 { display: block; font-size: .62em; letter-spacing: 6px; opacity: .92; }
      .werror-title .wm-line2 { display: block; }

      .werror-type {
        display: inline-block; font-size: 11px; letter-spacing: 2px; text-transform: uppercase;
        padding: 3px 10px; border-radius: 3px; margin-bottom: 12px;
        background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.35);
      }

      .werror-msg {
        font-size: clamp(13px, 2.6vw, 16px); line-height: 1.5;
        background: rgba(0,0,0,.22); border: 1px solid rgba(255,255,255,.18);
        border-radius: 4px; padding: 12px 14px; margin-bottom: 8px;
        max-height: 30vh; overflow-y: auto; text-align: left;
        word-break: break-word; white-space: pre-wrap;
        scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.4) transparent;
      }
      .werror-msg::-webkit-scrollbar { width: 6px; }
      .werror-msg::-webkit-scrollbar-thumb { background: rgba(255,255,255,.4); border-radius: 3px; }

      .werror-hint {
        font-size: 11px; opacity: .8; margin-bottom: 16px; letter-spacing: .5px;
      }

      .werror-buttons { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
      .werror-btn {
        font-family: inherit; font-size: 14px; font-weight: 700; letter-spacing: 1px;
        padding: 11px 22px; border-radius: 4px; cursor: pointer;
        border: 2px solid rgba(255,255,255,.85);
        transition: transform .12s ease, filter .12s ease, background .12s ease;
        text-transform: uppercase;
      }
      .werror-btn:active { transform: scale(.95); }
      .werror-btn.logs { background: rgba(255,255,255,.16); color: #fff; }
      .werror-btn.logs:hover { background: rgba(255,255,255,.28); }
      .werror-btn.restart { background: #fff; color: #b8002a; }
      .werror-btn.restart:hover { filter: brightness(.92); }
    `;
    document.head.appendChild(s);
  }

  // ---------- DOM экрана ----------
  let overlay = null;
  function buildOverlay() {
    if (overlay) return overlay;
    injectStyle();
    overlay = document.createElement('div');
    overlay.id = 'werror-overlay';
    overlay.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div class="werror-cube">
          <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <polygon points="50,6 92,30 50,54 8,30" fill="#9db4ff" stroke="#5a78e0" stroke-width="2"/>
            <polygon points="8,30 50,54 50,94 8,70" fill="#5a78e0" stroke="#3a52b0" stroke-width="2"/>
            <polygon points="92,30 50,54 50,94 92,70" fill="#7a96f0" stroke="#3a52b0" stroke-width="2"/>
            <polygon points="50,18 78,34 50,50 22,34" fill="#cdd9ff" opacity=".7"/>
          </svg>
        </div>
        <div class="werror-panel">
          <div class="werror-title">
            <span class="wm-line1">Woland's</span>
            <span class="wm-line2">Mansion</span>
          </div>
          <div class="werror-type" id="werror-type">ERROR</div>
          <div class="werror-msg" id="werror-msg">An error has occurred.</div>
          <div class="werror-hint">Проверьте подключение и попробуйте перезапустить игру.</div>
          <div class="werror-buttons">
            <button type="button" class="werror-btn logs" id="werror-download">Скачать логи</button>
            <button type="button" class="werror-btn restart" id="werror-restart">Перезапуск</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.querySelector('#werror-restart').addEventListener('click', () => {
      try { if (window.WLogs) window.WLogs.info('error', 'restart', 'пользователь нажал перезапуск', ["$('#werror-restart').click"]); } catch (e) {}
      location.reload();
    });
    overlay.querySelector('#werror-download').addEventListener('click', () => {
      try {
        if (window.WLogs) {
          window.WLogs.info('error', 'download-logs', 'скачивание логов текущей сессии', ["$('#werror-download').click", 'WLogs.saveAs(...)']);
          window.WLogs.saveAs({}, 'wm.errors.txt');
        }
      } catch (e) {}
    });
    return overlay;
  }

  // ---------- показ экрана ----------
  const TYPE_LABELS = {
    'block-load': 'BLOCK LOAD ERROR',
    'critical-hang': 'CRITICAL · SYSTEM HANG',
    'critical-vuln': 'CRITICAL · VULNERABILITY',
    'runtime': 'RUNTIME ERROR'
  };

  function show(type, title, message, error) {
    try {
      const ov = buildOverlay();
      const msgEl = ov.querySelector('#werror-msg');
      const typeEl = ov.querySelector('#werror-type');
      typeEl.textContent = TYPE_LABELS[type] || 'ERROR';
      let text = (title ? title + '\n\n' : '') + (message || 'An error has occurred.');
      if (error) {
        const stack = error.stack || error.message || String(error);
        text += '\n\n— details —\n' + stack;
      }
      msgEl.textContent = text;
      ov.classList.add('show');
    } catch (e) { /* сам экран не должен падать */ }
  }

  // ---------- публичное API для блоков ----------
  // WError.blockLoad(moduleName, error)      — ошибка загрузки блока
  // WError.criticalHang(message, error)      — критическая ошибка, зависание системы
  // WError.criticalVuln(message, error)      — критическая ошибка с уязвимостью
  // WError.critical(title, message, error)   — общий критический (зависание)
  // WError.runtime(message, error)           — обычная runtime-ошибка
  window.WError = {
    blockLoad: function (moduleName, error) {
      const msg = 'Не удалось загрузить блок: ' + (moduleName || '?');
      try { if (window.WLogs) window.WLogs.error('error', 'block-load', msg, ["WError.blockLoad('" + moduleName + "')"], error); } catch (e) {}
      show('block-load', msg, error && (error.message || String(error)), error);
    },
    criticalHang: function (message, error) {
      try { if (window.WLogs) window.WLogs.error('error', 'critical-hang', message || 'система зависла', ['WError.criticalHang(...)'], error); } catch (e) {}
      show('critical-hang', 'Критическая ошибка', message || 'Система перестала отвечать.', error);
    },
    criticalVuln: function (message, error) {
      try { if (window.WLogs) window.WLogs.error('error', 'critical-vuln', message || 'обнаружена уязвимость', ['WError.criticalVuln(...)'], error); } catch (e) {}
      show('critical-vuln', 'Критическая уязвимость', message || 'Обнаружена потенциальная уязвимость.', error);
    },
    critical: function (title, message, error) {
      try { if (window.WLogs) window.WLogs.error('error', 'critical', (title ? title + ': ' : '') + (message || ''), ['WError.critical(...)'], error); } catch (e) {}
      show('critical-hang', title || 'Критическая ошибка', message || '', error);
    },
    runtime: function (message, error) {
      try { if (window.WLogs) window.WLogs.error('error', 'runtime', message || 'runtime error', ['WError.runtime(...)'], error); } catch (e) {}
      show('runtime', null, message || 'Произошла ошибка.', error);
    },
    // ручной показ (для любых кастомных случаев в будущем, напр. мультиплеер)
    show: show
  };

  // ---------- ранний перехват (фон, постоянно) ----------
  function hookGlobalErrors() {
    window.addEventListener('error', (ev) => {
      try {
        if (window.WLogs) window.WLogs.error('webview', 'error', ev.message || 'runtime error',
          [ev.filename + ':' + ev.lineno + ':' + ev.colno], ev.error);
      } catch (e) {}
      // показываем экран только для фатальных (не каждое мелкое событие)
      const fatal = ev.error && (ev.error instanceof Error);
      if (fatal) show('runtime', null, ev.message || 'Произошла ошибка.', ev.error);
    });
    window.addEventListener('unhandledrejection', (ev) => {
      try {
        const reason = ev.reason;
        if (window.WLogs) window.WLogs.error('webview', 'unhandledrejection',
          (reason && (reason.message || String(reason))) || 'unhandled promise rejection', [], reason instanceof Error ? reason : null);
      } catch (e) {}
      const reason = ev.reason;
      if (reason instanceof Error) show('runtime', null, reason.message || 'Promise rejection.', reason);
    });
  }

  // перехват ошибок загрузки модулей (динамический import) — оборачиваем fetch-подобные сбои
  // (блоки сами вызывают WError.blockLoad в своих catch; здесь — страховка для import())
  const origImport = window.__werrorOrigImport || null;
  // примечание: динамический import нельзя переопределить глобально reliably,
  // поэтому блоки должны вызывать WError.blockLoad('name', e) в своих catch — см. index.html.

  // ---------- старт ----------
  function start() {
    injectStyle();
    hookGlobalErrors();
    try { if (window.WLogs) window.WLogs.info('error', 'init', 'перехватчик ошибок запущен', ['hookGlobalErrors()', 'injectStyle()']); } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
