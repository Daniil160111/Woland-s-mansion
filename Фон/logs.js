// Фон/logs.js
// Блок логов. Хранит в памяти (кольцевой буфер) + IndexedDB 'woland_logs'.
// Формат записи: [DD.MM.YYYY HH:MM:SS][name][action] message | code: <строки> | err: <webview error>
(function () {
  'use strict';

  const DB = 'woland_logs';
  const STORE = 'logs';
  const MAX_MEM = 2000;          // максимум записей в памяти
  const mem = [];                // кольцевой буфер
  let db = null;
  let seq = 0;

  // ---------- время ----------
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function stamp(d) {
    d = d || new Date();
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function tsMs(d) { return (d || new Date()).getTime(); }

  // ---------- IndexedDB ----------
  function openDB() {
    return new Promise((resolve) => {
      try {
        const rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = (e) => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains(STORE)) {
            const os = d.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
            os.createIndex('time', 'time', { unique: false });
            os.createIndex('level', 'level', { unique: false });
          }
        };
        rq.onsuccess = () => { db = rq.result; resolve(true); };
        rq.onerror = () => { db = null; resolve(false); };
        rq.onblocked = () => { db = null; resolve(false); };
      } catch (e) { db = null; resolve(false); }
    });
  }
  function persist(rec) {
    if (!db) return;
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).add(rec);
    } catch (e) { /* quota / closed — игнор */ }
  }

  // ---------- формат строки кода ----------
  function codeLines(arr) {
    if (!arr || !arr.length) return '';
    return arr.map(l => String(l).trim()).filter(Boolean).join(' \\n ');
  }

  // ---------- ядро записи ----------
  // WLogs.log({ name, action, message, code:[...], error, level })
  function write(o) {
    o = o || {};
    const now = new Date();
    const rec = {
      id: ++seq,
      time: tsMs(now),
      date: stamp(now),
      name: o.name || 'system',
      action: o.action || 'event',
      level: o.level || 'info',          // info | warn | error
      message: o.message != null ? String(o.message) : '',
      code: codeLines(o.code),
      error: o.error ? String(o.error.stack || o.error.message || o.error) : ''
    };
    mem.push(rec);
    if (mem.length > MAX_MEM) mem.splice(0, mem.length - MAX_MEM);
    persist(rec);
    return rec;
  }

  // удобный вызов из блоков:
  //   WLogs.log('Settings', 'open', 'открыты настройки', ['SettingsMenu.start()', 'container.innerHTML = ...'])
  function log(name, action, message, code, error, level) {
    if (typeof name === 'object') return write(name);
    return write({ name: name, action: action, message: message, code: code, error: error, level: level });
  }
  function info(name, action, message, code) { return log(name, action, message, code, null, 'info'); }
  function warn(name, action, message, code, error) { return log(name, action, message, code, error, 'warn'); }
  function error(name, action, message, code, err) { return log(name, action, message, code, err, 'error'); }

  // ---------- выборка / фильтр ----------
  // opts: { from: ms|Date, to: ms|Date, errorsOnly: bool, name: '...' }
  function query(opts) {
    opts = opts || {};
    const from = opts.from ? tsMs(opts.from instanceof Date ? opts.from : new Date(opts.from)) : -Infinity;
    const to   = opts.to   ? tsMs(opts.to   instanceof Date ? opts.to   : new Date(opts.to))   : Infinity;
    return mem.filter(r => {
      if (r.time < from || r.time > to) return false;
      if (opts.errorsOnly && r.level !== 'error') return false;
      if (opts.name && r.name !== opts.name) return false;
      return true;
    });
  }

  // ---------- экспорт в текст wm.logs.txt ----------
  function formatLine(r) {
    let s = '[' + r.date + '][' + r.name + '][' + r.action + '] ' + r.message;
    if (r.code) s += ' | code: ' + r.code;
    if (r.error) s += ' | err: ' + r.error.replace(/\n/g, ' ⏎ ');
    return s;
  }
  function exportText(opts) {
    const rows = query(opts);
    const head = '# Woland\'s Mansion logs\n# range: ' +
      (opts && opts.from ? opts.from : 'all') + ' .. ' + (opts && opts.to ? opts.to : 'all') +
      (opts && opts.errorsOnly ? ' | errors only' : '') + '\n# count: ' + rows.length + '\n\n';
    return head + rows.map(formatLine).join('\n');
  }
  function download(filename, text) {
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return true;
    } catch (e) { return false; }
  }
  function saveAs(opts, filename) {
    return download(filename || 'wm.logs.txt', exportText(opts));
  }

  // ---------- очистка ----------
  function clearMem() { mem.length = 0; }
  function clearDB() {
    return new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }

  // ---------- ранний перехват console + ошибок webview ----------
  const orig = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  function hookConsole() {
    console.log = function () { try { orig.log.apply(console, arguments); } catch (e) {} };
    console.warn = function () {
      try { orig.warn.apply(console, arguments); } catch (e) {}
      try { write({ name: 'console', action: 'warn', message: Array.prototype.join.call(arguments, ' '), level: 'warn' }); } catch (e) {}
    };
    console.error = function () {
      try { orig.error.apply(console, arguments); } catch (e) {}
      try {
        const args = Array.prototype.slice.call(arguments);
        const err = args.find(a => a instanceof Error);
        write({ name: 'console', action: 'error', message: args.map(String).join(' '), error: err, level: 'error' });
      } catch (e) {}
    };
  }
  function hookErrors() {
    window.addEventListener('error', (ev) => {
      try {
        write({
          name: 'webview', action: 'error', level: 'error',
          message: ev.message || 'runtime error',
          code: [ev.filename + ':' + ev.lineno + ':' + ev.colno],
          error: ev.error
        });
      } catch (e) {}
    });
    window.addEventListener('unhandledrejection', (ev) => {
      try {
        const reason = ev.reason;
        write({
          name: 'webview', action: 'unhandledrejection', level: 'error',
          message: (reason && (reason.message || String(reason))) || 'unhandled promise rejection',
          error: reason instanceof Error ? reason : null
        });
      } catch (e) {}
    });
  }

  // ---------- публичный API ----------
  window.WLogs = {
    log: log, info: info, warn: warn, error: error,
    query: query, exportText: exportText, saveAs: saveAs, download: download,
    clearMem: clearMem, clearDB: clearDB,
    all: () => mem.slice(),
    count: () => mem.length,
    ready: openDB().then((ok) => {
      hookConsole();
      hookErrors();
      write({ name: 'logs', action: 'init', message: 'блок логов запущен' + (ok ? ' (IndexedDB ok)' : ' (только память)'), level: 'info' });
      return ok;
    })
  };

  // стартуем сразу (ранний скрипт)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { window.WLogs.ready.catch(() => {}); });
  } else {
    window.WLogs.ready.catch(() => {});
  }
})();
