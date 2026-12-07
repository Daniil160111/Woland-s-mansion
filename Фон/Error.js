// Фон/error.js
// ============================================================================
// ПЕРЕХВАТЧИК ОШИБОК Woland's Mansion
// ----------------------------------------------------------------------------
// Работает в фоне постоянно (запускается сразу после logs.js).
// Типы ошибок:
//   block-load    — ошибка загрузки блока (динамический import)
//   critical-hang — критическая ошибка, зависающая систему
//   critical-vuln — критическая ошибка с уязвимостью
//   runtime       — обычные runtime-ошибки / unhandledrejection
//   shader        — ошибка компиляции/рендера шейдера
//   display       — ошибка дисплея/рендера
// Экран ошибки: стиль Nintendo GameCube (затемнённый фон, красно-фиолетовая панель,
// 3D-куб логотип, название WOLAND'S MANSION), кнопки «Скачать логи» и «Перезапуск».
// На каждое действие — свой лог через window.WLogs.
// Публичный API: window.WError
// ============================================================================
(function () {
  'use strict';

  const STYLE_ID = 'werror-style';

  // ---------------------------------------------------------------- экранирование
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------------------------------------------------------------- стили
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
  -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
}
#werror-overlay.show { display: flex; }

.werror-cube {
  width: 120px; height: 120px; margin-bottom: -30px;
  position: relative; z-index: 2;
  filter: drop-shadow(0 8px 24px rgba(80,120,255,.6));
  animation: cube-float 3s ease-in-out infinite alternate;
}
@keyframes cube-float { 0%{transform:translateY(0)} 100%{transform:translateY(-6px)} }
.werror-cube svg { width: 100%; height: 100%; }

.werror-panel {
  position: relative; z-index: 1;
  width: min(92vw, 560px); padding: 28px 24px 24px; border-radius: 6px;
  background: linear-gradient(135deg, #d4002a 0%, #b8004a 45%, #7a00aa 100%);
  border: 3px solid rgba(255,255,255,.85);
  box-shadow: 0 0 0 2px rgba(0,0,0,.4), 0 20px 60px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.3);
  text-align: center; color: #fff;
}

.werror-title {
  font-size: clamp(22px, 5vw, 34px); font-weight: 900;
  letter-spacing: 3px; line-height: 1.05; text-transform: uppercase;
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
  border: 2px solid rgba(255,255,255,.85); text-transform: uppercase;
  transition: transform .12s ease, background .12s ease, filter .12s ease;
}
.werror-btn:active { transform: scale(.95); }
.werror-btn.logs { background: rgba(255,255,255,.16); color: #fff; }
.werror-btn.logs:hover { background: rgba(255,255,255,.28); }
.werror-btn.restart { background: #fff; color: #b8002a; }
.werror-btn.restart:hover { filter: brightness(.92); }
`;
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- DOM экрана
  let overlay = null;

  function buildOverlay() {
    if (overlay) return overlay;
    injectStyle();
    overlay = document.createElement('div');
    overlay.id = 'werror-overlay';
    overlay.innerHTML = `
<div style="display:flex;flex-direction:column;align-items:center">
  <div class="werror-cube">
    <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <polygon points="50,6 92,30 50,54 8,30" fill="#9db4ff" stroke="#5a78e0" stroke-width="2"/>
      <polygon points="8,30 50,54 50,94 8,70" fill="#5a78e0" stroke="#3a52b0" stroke-width="2"/>
      <polygon points="92,30 50,54 50,94 92,70" fill="#7a96f0" stroke="#3a52b0" stroke-width="2"/>
      <polygon points="50,18 78,34 50,50 22,34" fill="#cdd9ff" opacity=".7"/>
    </svg>
  </div>
  <div class="werror-panel">
    <div class="werror-title"><span class="wm-line1">Woland's</span><span class="wm-line2">Mansion</span></div>
    <div class="werror-type" id="we-type">ERROR</div>
    <div class="werror-msg" id="we-msg">An error has occurred.</div>
    <div class="werror-hint">Проверьте подключение и попробуйте перезапустить игру.</div>
    <div class="werror-buttons">
      <button type="button" class="werror-btn logs" id="we-dl">Скачать логи</button>
      <button type="button" class="werror-btn restart" id="we-rs">Перезапуск</button>
    </div>
  </div>
</div>`;
    document.body.appendChild(overlay);

    overlay.querySelector('#we-rs').addEventListener('click', () => {
      try {
        if (window.WLogs) WLogs.info('error', 'restart', 'пользователь нажал «Перезапуск»',
          ["$('#we-rs').click", 'location.reload()']);
      } catch (e) {}
      location.reload();
    });

    overlay.querySelector('#we-dl').addEventListener('click', () => {
      try {
        if (window.WLogs) {
          WLogs.info('error', 'download-logs', 'пользователь нажал «Скачать логи»',
            ["$('#we-dl').click", "WLogs.saveAs({}, 'wm.errors.txt')"]);
          WLogs.saveAs({}, 'wm.errors.txt');
        }
      } catch (e) {}
    });

    return overlay;
  }

  // ---------------------------------------------------------------- типы и показ
  const TYPE_LABELS = {
    'block-load':    'BLOCK LOAD ERROR',
    'critical-hang': 'CRITICAL · SYSTEM HANG',
    'critical-vuln': 'CRITICAL · VULNERABILITY',
    'runtime':       'RUNTIME ERROR',
    'shader':        'SHADER ERROR',
    'display':       'DISPLAY ERROR'
  };

  function show(type, title, message, err) {
    try {
      const ov = buildOverlay();
      const typeEl = ov.querySelector('#we-type');
      const msgEl = ov.querySelector('#we-msg');

      typeEl.textContent = TYPE_LABELS[type] || 'ERROR';

      let text = '';
      if (title) text += title + '\n\n';
      text += (message || 'An error has occurred.');
      if (err) {
        const detail = err.stack || err.message || String(err);
        text += '\n\n— details —\n' + detail;
      }
      msgEl.textContent = text;

      ov.classList.add('show');
    } catch (e) {
      // сам экран ошибки не должен падать
      try { console.error('[WError] show() failed:', e); } catch (x) {}
    }
  }

  // ---------------------------------------------------------------- лог-хелпер
  function rec(action, message, code, err, level) {
    try {
      if (!window.WLogs) return;
      const fn = level === 'warn' ? WLogs.warn : WLogs.error;
      fn.call(WLogs, 'error', action, message, code, err);
    } catch (x) {}
  }

  // ---------------------------------------------------------------- публичный API
  window.WError = {

    blockLoad: function (moduleName, err) {
      const msg = 'Не удалось загрузить блок: ' + (moduleName || '?');
      rec('block-load', msg, ["WError.blockLoad('" + moduleName + "')"], err, 'error');
      show('block-load', msg, err && (err.message || String(err)), err);
    },

    criticalHang: function (message, err) {
      rec('critical-hang', message || 'система зависла', ['WError.criticalHang(message)'], err, 'error');
      show('critical-hang', 'Критическая ошибка', message || 'Система перестала отвечать.', err);
    },

    criticalVuln: function (message, err) {
      rec('critical-vuln', message || 'обнаружена уязвимость', ['WError.criticalVuln(message)'], err, 'error');
      show('critical-vuln', 'Критическая уязвимость', message || 'Обнаружена потенциальная уязвимость.', err);
    },

    critical: function (title, message, err) {
      rec('critical-hang', (title ? title + ': ' : '') + (message || ''), ['WError.critical(title, message)'], err, 'error');
      show('critical-hang', title || 'Критическая ошибка', message || '', err);
    },

    runtime: function (message, err) {
      rec('runtime', message || 'runtime error', ['WError.runtime(message)'], err, 'error');
      show('runtime', null, message || 'Произошла ошибка.', err);
    },

    shader: function (message, err) {
      rec('shader', message || 'ошибка шейдера', ['WError.shader(message)'], err, 'error');
      show('shader', 'Ошибка шейдера', message || '', err);
    },

    display: function (message, err) {
      rec('display', message || 'ошибка дисплея', ['WError.display(message)'], err, 'error');
      show('display', 'Ошибка дисплея', message || '', err);
    },

    show: show
  };

  // ---------------------------------------------------------------- ранний перехват (фон, постоянно)
  function hookGlobalErrors() {
    window.addEventListener('error', function (ev) {
      try {
        if (window.WLogs) {
          WLogs.error('webview', 'error', ev.message || 'runtime error',
            [(ev.filename || '?') + ':' + (ev.lineno || 0) + ':' + (ev.colno || 0)],
            ev.error);
        }
      } catch (e) {}
      // показываем экран только для фатальных (Error instance)
      if (ev.error && ev.error instanceof Error) {
        show('runtime', null, ev.message || 'Произошла ошибка.', ev.error);
      }
    }, true);

    window.addEventListener('unhandledrejection', function (ev) {
      try {
        const reason = ev.reason;
        if (window.WLogs) {
          WLogs.error('webview', 'unhandledrejection',
            (reason && (reason.message || String(reason))) || 'unhandled promise rejection',
            [], reason instanceof Error ? reason : null);
        }
      } catch (e) {}
      const reason = ev.reason;
      if (reason instanceof Error) {
        show('runtime', null, reason.message || 'Promise rejection.', reason);
      }
    });

    window.addEventListener('rejectionhandled', function (ev) {
      try {
        if (window.WLogs) {
          WLogs.warn('webview', 'rejectionhandled', 'promise rejection обработан позже (возможно, ложная тревога)',
            ['window.rejectionhandled']);
        }
      } catch (e) {}
    });
  }

  // ---------------------------------------------------------------- старт
  function start() {
    injectStyle();
    hookGlobalErrors();
    try {
      if (window.WLogs) {
        WLogs.info('error', 'init', 'перехватчик ошибок запущен (window.onerror, unhandledrejection, rejectionhandled)',
          ['injectStyle()', 'hookGlobalErrors()']);
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
