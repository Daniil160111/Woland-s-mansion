// Фон/logs.js
// ============================================================================
// БЛОК ЛОГОВ Woland's Mansion — ПОЛНАЯ ВЕРСИЯ (синтаксис очищен).
// ----------------------------------------------------------------------------
// ИСПРАВЛЕНО относительно побитой версии:
//   • восстановлены все повреждённые токены (= >, co nst, transa ction,
//     IDX_ LEVEL, create Index, Da te.now(), con st rec, o.nam e,
//     groups.leng th, re c, gro upEnd, timers.d elete, ex portTextAsync,
//     JSON. stringify, dbQuery (o), a .download, clipboard.writ eText,
//     window. fetch, open.ap ply, XMLHttpRequest .prototype, d.co res, & &, …);
//   • убран дублирующий ключ `count` в объекте API (затирал счётчик) —
//     теперь API.counter = счётчик, API.count = размер памяти;
//   • добавлен clearAsync(opts) — выборочная очистка (все / только ошибки /
//     старше N дней), которую вызывает Блоки/settings.js;
//   • queryMem/dbQuery понимают olderThanDays (нужен для очистки по сроку);
//   • deviceInfo защищён от отсутствия screen/Intl;
//   • API.ready НИКОГДА не реджектится — загрузка не зависает без IndexedDB.
// ----------------------------------------------------------------------------
// • MAX_DB = 500000, MIRROR_CONSOLE = false — история не удаляется между
//   сессиями (console.log не забивает БД, pruneDB не срабатывает).
// • Экспорт «вся история» идёт через IndexedDB (saveAsAsync / saveJSONAsync),
//   а не через память — сохраняются все сессии, а не только последние 3000.
// Публичный API: window.WLogs
// ============================================================================
(function () {
    'use strict';

    const DB_NAME = 'woland_logs';
    const DB_VERSION = 2;
    const STORE = 'logs';
    const IDX_TIME = 'time';
    const IDX_LEVEL = 'level';
    const IDX_NAME = 'name';
    const IDX_ACTION = 'action';
    const IDX_SESS = 'session';

    let MAX_MEM = 3000;          // записей в памяти (для UI)
    let MAX_DB = 500000;         // записей в IndexedDB (история навсегда)
    let PRUNE_EVERY = 5000;      // реже проверять переполнение
    let MIRROR_CONSOLE = false;  // НЕ зеркалировать console.log

    const LEVELS = ['debug', 'info', 'warn', 'error'];
    const mem = [];
    const subscribers = new Set();
    const groups = [];
    const marks = new Map();
    const timers = new Map();
    const counters = new Map();

    let db = null;
    let dbReady = false;
    let seq = 0;
    let writes = 0;
    let dropped = 0;
    const bootedAt = Date.now();
    const SESSION_ID = 'S' + bootedAt.toString(36) + '-' + Math.random().toString(36).slice(2, 8);

    // ---------------------------------------------------------------- утилиты
    function pad(n, w) {
        let s = String(n);
        while (s.length < (w || 2)) s = '0' + s;
        return s;
    }
    function stamp(d) {
        d = d || new Date();
        return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() +
            ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }
    function stampMs(d) { d = d || new Date(); return stamp(d) + '.' + pad(d.getMilliseconds(), 3); }
    function tsMs(v) {
        if (v == null) return Date.now();
        if (v instanceof Date) return v.getTime();
        if (typeof v === 'number') return v;
        const t = new Date(v).getTime();
        return isNaN(t) ? Date.now() : t;
    }
    function safeStr(v, limit) {
        let s;
        if (v == null) s = '';
        else if (typeof v === 'string') s = v;
        else if (v instanceof Error) s = (v.message || String(v));
        else { try { s = JSON.stringify(v); } catch (e) { s = String(v); } }
        if (limit && s.length > limit) s = s.slice(0, limit) + '…';
        return s;
    }
    function errToStr(e) {
        if (!e) return '';
        if (e instanceof Error) return safeStr(e.stack || (e.name + ': ' + e.message), 6000);
        if (typeof e === 'object') {
            try { return safeStr(e.stack || e.message || JSON.stringify(e), 6000); }
            catch (x) { return safeStr(e, 6000); }
        }
        return safeStr(e, 6000);
    }
    function codeLines(arr) {
        if (!arr) return '';
        if (typeof arr === 'string') return arr.trim().slice(0, 3000);
        if (!Array.isArray(arr)) return safeStr(arr, 3000);
        return arr.map(l => String(l == null ? '' : l).trim()).filter(Boolean).join(' \n ').slice(0, 3000);
    }
    function normLevel(l) { return LEVELS.indexOf(l) >= 0 ? l : 'info'; }

    function deviceInfo() {
        const info = {
            ua: navigator.userAgent || '',
            lang: navigator.language || '',
            platform: navigator.platform || '',
            cores: navigator.hardwareConcurrency || 0,
            memory: navigator.deviceMemory || 0,
            touch: navigator.maxTouchPoints || 0,
            dpr: window.devicePixelRatio || 1,
            screen: (window.screen && screen.width ? screen.width + 'x' + screen.height : ''),
            viewport: innerWidth + 'x' + innerHeight,
            online: navigator.onLine !== false,
            tz: (window.Intl && Intl.DateTimeFormat) ? (Intl.DateTimeFormat().resolvedOptions().timeZone || '') : ''
        };
        try {
            const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
            if (c) info.net = { type: c.effectiveType || c.type || '', down: c.downlink || 0, rtt: c.rtt || 0 };
        } catch (e) {}
        return info;
    }

    // ---------------------------------------------------------------- IndexedDB
    function openDB() {
        return new Promise((resolve) => {
            let rq;
            try { rq = indexedDB.open(DB_NAME, DB_VERSION); }
            catch (e) { db = null; dbReady = false; resolve(false); return; }
            rq.onupgradeneeded = (ev) => {
                const d = ev.target.result;
                let os;
                if (!d.objectStoreNames.contains(STORE)) os = d.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
                else os = ev.target.transaction.objectStore(STORE);
                if (!os.indexNames.contains(IDX_TIME)) os.createIndex(IDX_TIME, 'time', { unique: false });
                if (!os.indexNames.contains(IDX_LEVEL)) os.createIndex(IDX_LEVEL, 'level', { unique: false });
                if (!os.indexNames.contains(IDX_NAME)) os.createIndex(IDX_NAME, 'name', { unique: false });
                if (!os.indexNames.contains(IDX_ACTION)) os.createIndex(IDX_ACTION, 'action', { unique: false });
                if (!os.indexNames.contains(IDX_SESS)) os.createIndex(IDX_SESS, 'session', { unique: false });
            };
            rq.onsuccess = () => {
                db = rq.result; dbReady = true;
                db.onversionchange = () => { try { db.close(); } catch (e) {} db = null; dbReady = false; };
                db.onclose = () => { db = null; dbReady = false; };
                resolve(true);
            };
            rq.onerror = () => { db = null; dbReady = false; resolve(false); };
            rq.onblocked = () => { db = null; dbReady = false; resolve(false); };
        });
    }

    function tx(mode) {
        if (!db) return null;
        try { return db.transaction(STORE, mode).objectStore(STORE); }
        catch (e) { return null; }
    }

    function persist(rec) {
        const st = tx('readwrite');
        if (!st) return;
        try { const q = st.add(rec); q.onerror = () => { dropped++; }; }
        catch (e) { dropped++; }
        writes++;
        if (writes % PRUNE_EVERY === 0) pruneDB();
    }

    function pruneDB() {
        const st = tx('readwrite');
        if (!st) return;
        try {
            const cq = st.count();
            cq.onsuccess = () => {
                const total = cq.result || 0;
                const over = total - MAX_DB;
                if (over <= 0) return;
                let removed = 0;
                const cur = st.openCursor();
                cur.onsuccess = (ev) => {
                    const c = ev.target.result;
                    if (c && removed < over) { c.delete(); removed++; c.continue(); }
                };
            };
        } catch (e) {}
    }

    // общий фильтр для памяти и БД (включая olderThanDays для очистки)
    function matchOpts(r, o) {
        if (!o) return true;
        if (o.from != null && r.time < tsMs(o.from)) return false;
        if (o.to != null && r.time > tsMs(o.to)) return false;
        if (o.errorsOnly && r.level !== 'error') return false;
        if (o.level && r.level !== o.level) return false;
        if (o.name && r.name !== o.name) return false;
        if (o.action && r.action !== o.action) return false;
        if (o.session && r.session !== o.session) return false;
        if (o.search && (r.message || '').indexOf(o.search) < 0) return false;
        if (o.olderThanDays != null && r.time >= Date.now() - o.olderThanDays * 864e5) return false;
        return true;
    }

    function dbQuery(opts) {
        return new Promise((resolve) => {
            const st = tx('readonly');
            if (!st) return resolve([]);
            const out = [];
            try {
                let source = st;
                let range = null;
                const from = opts && opts.from != null ? tsMs(opts.from) : null;
                const to = opts && opts.to != null ? tsMs(opts.to) : null;
                if (from != null || to != null) {
                    source = st.index(IDX_TIME);
                    range = IDBKeyRange.bound(from != null ? from : 0, to != null ? to : Date.now() + 1e12);
                }
                const rq = source.openCursor(range);
                rq.onsuccess = (ev) => {
                    const c = ev.target.result;
                    if (!c) { resolve(out); return; }
                    const r = c.value;
                    if (matchOpts(r, opts)) out.push(r);
                    if (opts && opts.limit && out.length >= opts.limit) { resolve(out); return; }
                    c.continue();
                };
                rq.onerror = () => resolve(out);
            } catch (e) { resolve(out); }
        });
    }

    function dbCount() {
        return new Promise((resolve) => {
            const st = tx('readonly');
            if (!st) return resolve(0);
            try {
                const q = st.count();
                q.onsuccess = () => resolve(q.result || 0);
                q.onerror = () => resolve(0);
            } catch (e) { resolve(0); }
        });
    }

    function clearDB() {
        return new Promise((resolve) => {
            const st = tx('readwrite');
            if (!st) return resolve(false);
            try {
                const q = st.clear();
                q.onsuccess = () => resolve(true);
                q.onerror = () => resolve(false);
            } catch (e) { resolve(false); }
        });
    }

    // ★ выборочная очистка БД (все / ошибки / старше N дней) ★
    function clearFiltered(opts) {
        return new Promise((resolve) => {
            const st = tx('readwrite');
            if (!st) return resolve(0);
            let removed = 0;
            try {
                const cur = st.openCursor();
                cur.onsuccess = (ev) => {
                    const c = ev.target.result;
                    if (!c) { resolve(removed); return; }
                    if (matchOpts(c.value, opts)) { c.delete(); removed++; }
                    c.continue();
                };
                cur.onerror = () => resolve(removed);
            } catch (e) { resolve(removed); }
        });
    }

    // ---------------------------------------------------------------- ядро записи
    function buildRecord(o) {
        o = o || {};
        const now = new Date();
        const rec = {
            id: ++seq,
            time: now.getTime(),
            date: stamp(now),
            datems: stampMs(now),
            uptime: +((now.getTime() - bootedAt) / 1000).toFixed(3),
            session: SESSION_ID,
            name: safeStr(o.name || 'system', 48),
            action: safeStr(o.action || 'event', 72),
            level: normLevel(o.level),
            message: safeStr(o.message, 6000),
            code: codeLines(o.code),
            error: errToStr(o.error),
            group: groups.length ? groups.join(' / ') : '',
            data: null
        };
        if (o.data != null) {
            try { rec.data = JSON.parse(JSON.stringify(o.data)); }
            catch (e) { rec.data = safeStr(o.data, 1000); }
        }
        return rec;
    }

    function emit(rec) {
        mem.push(rec);
        if (mem.length > MAX_MEM) mem.splice(0, mem.length - MAX_MEM);
        persist(rec);
        if (subscribers.size) subscribers.forEach(fn => { try { fn(rec); } catch (e) {} });
        return rec;
    }
    function write(o) { return emit(buildRecord(o)); }
    function log(name, action, message, code, error, level, data) {
        if (name && typeof name === 'object') return write(name);
        return write({ name, action, message, code, error, level, data });
    }

    const debug = (n, a, m, c, d) => log(n, a, m, c, null, 'debug', d);
    const info = (n, a, m, c, d) => log(n, a, m, c, null, 'info', d);
    const warn = (n, a, m, c, e, d) => log(n, a, m, c, e, 'warn', d);
    const error = (n, a, m, c, e, d) => log(n, a, m, c, e, 'error', d);
    const event = (action, message, data) => write({ name: 'system', action, message, level: 'info', data });

    function counter(key) { const n = (counters.get(key) || 0) + 1; counters.set(key, n); return n; }
    function group(label) { groups.push(safeStr(label, 60)); return label; }
    function groupEnd() { return groups.pop(); }
    function groupRun(label, fn) { group(label); try { return fn(); } finally { groupEnd(); } }
    function mark(label) { marks.set(label, performance.now()); return label; }
    function measure(label, fromMark) {
        const a = marks.get(fromMark || label);
        if (a == null) return null;
        const dt = performance.now() - a;
        info('perf', 'measure', label + ': ' + dt.toFixed(1) + ' мс',
            ["mark('" + (fromMark || label) + "')", "measure('" + label + "')"]);
        return dt;
    }
    function time(label) { timers.set(label, performance.now()); }
    function timeEnd(label, name) {
        const t0 = timers.get(label);
        if (t0 == null) return null;
        timers.delete(label);
        const dt = performance.now() - t0;
        info(name || 'perf', 'timer', label + ': ' + dt.toFixed(1) + ' мс',
            ["time('" + label + "')", "timeEnd('" + label + "')"]);
        return dt;
    }
    function breadcrumbs(n) {
        const k = n || 12;
        return mem.slice(-k).map(r => r.datems + ' ' + r.name + '.' + r.action + ' ' + r.message);
    }

    // ---------------------------------------------------------------- выборки
    function queryMem(o) {
        o = o || {};
        let out = mem.filter(r => matchOpts(r, o));
        if (o.limit) out = out.slice(-o.limit);
        return out;
    }
    const query = (o) => queryMem(o);
    const queryAsync = (o) => dbQuery(o).then(rows => rows.length ? rows : queryMem(o));
    const byName = (name, o) => queryMem(Object.assign({}, o, { name }));
    const byAction = (action, o) => queryMem(Object.assign({}, o, { action }));
    const errors = (o) => queryMem(Object.assign({}, o, { errorsOnly: true }));
    const last = (n) => mem.slice(-(n || 1));
    const all = () => mem.slice();
    const countMem = () => mem.length;

    async function stats() {
        const byLevel = { debug: 0, info: 0, warn: 0, error: 0 };
        const byBlock = {};
        mem.forEach(r => {
            byLevel[r.level] = (byLevel[r.level] || 0) + 1;
            byBlock[r.name] = (byBlock[r.name] || 0) + 1;
        });
        return {
            session: SESSION_ID,
            uptimeSec: +((Date.now() - bootedAt) / 1000).toFixed(1),
            memory: mem.length, maxMemory: MAX_MEM,
            db: await dbCount(), maxDb: MAX_DB, dbReady: dbReady,
            writes: writes, dropped: dropped,
            byLevel, byBlock, device: deviceInfo()
        };
    }

    // ---------------------------------------------------------------- экспорт
    function formatLine(r) {
        let s = '[' + r.datems + '][' + r.name + '][' + r.action + '][' + r.level + '] ' + r.message;
        if (r.group) s += ' | group: ' + r.group;
        if (r.code) s += ' | code: ' + r.code;
        if (r.error) s += ' | err: ' + String(r.error).replace(/\n/g, ' ⏎ ');
        if (r.data != null) { try { s += ' | data: ' + JSON.stringify(r.data); } catch (e) {} }
        return s;
    }
    function header(rows, o) {
        const d = deviceInfo();
        return [
            "# Woland's Mansion logs",
            '# session: ' + SESSION_ID,
            '# generated: ' + stampMs(new Date()),
            '# range: ' + (o && o.from ? o.from : 'all') + ' .. ' + (o && o.to ? o.to : 'all'),
            '# filter: ' + (o && o.errorsOnly ? 'errors only' : (o && o.level ? o.level : 'all')) +
                (o && o.name ? ' | block=' + o.name : '') +
                (o && o.action ? ' | action=' + o.action : '') +
                (o && o.olderThanDays != null ? ' | olderThanDays=' + o.olderThanDays : ''),
            '# count: ' + rows.length,
            '# device: ' + d.ua,
            '# screen: ' + d.screen + ' viewport=' + d.viewport + ' dpr=' + d.dpr + ' cores=' + d.cores + ' mem=' + d.memory,
            ''
        ].join('\n');
    }
    function exportText(o) {
        const rows = queryMem(o);
        return header(rows, o) + '\n' + rows.map(formatLine).join('\n');
    }
    async function exportTextAsync(o) {
        const rows = await dbQuery(o);
        return header(rows, o) + '\n' + rows.map(formatLine).join('\n');
    }
    function exportJSON(o) {
        const rows = queryMem(o);
        return JSON.stringify({ session: SESSION_ID, generated: Date.now(), device: deviceInfo(), count: rows.length, rows }, null, 2);
    }
    async function exportJSONAsync(o) {
        const rows = await dbQuery(o);
        return JSON.stringify({ session: SESSION_ID, generated: Date.now(), device: deviceInfo(), count: rows.length, rows }, null, 2);
    }

    function download(filename, text, mime) {
        try {
            const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = filename; a.style.display = 'none';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            return true;
        } catch (e) { return false; }
    }
    function saveAs(o, filename) {
        const ok = download(filename || 'wm.logs.txt', exportText(o));
        info('logs', 'save-as', (filename || 'wm.logs.txt') + ': ' + (ok ? 'ok' : 'fail'), ['exportText(opts)']);
        return ok;
    }
    async function saveAsAsync(o, filename) {
        const text = await exportTextAsync(o);
        const ok = download(filename || 'wm.logs.txt', text);
        info('logs', 'save-as-async', (filename || 'wm.logs.txt') + ': ' + (ok ? 'ok' : 'fail'), ['exportTextAsync(opts)']);
        return ok;
    }
    function saveErrors(filename) { return saveAs({ errorsOnly: true }, filename || 'wm.errors.txt'); }
    function saveJSON(o, filename) {
        const ok = download(filename || 'wm.logs.json', exportJSON(o), 'application/json');
        info('logs', 'save-json', (filename || 'wm.logs.json') + ': ' + (ok ? 'ok' : 'fail'), ['exportJSON(opts)']);
        return ok;
    }
    async function saveJSONAsync(o, filename) {
        const text = await exportJSONAsync(o);
        const ok = download(filename || 'wm.logs.json', text, 'application/json');
        info('logs', 'save-json-async', (filename || 'wm.logs.json') + ': ' + (ok ? 'ok' : 'fail'), ['exportJSONAsync(opts)']);
        return ok;
    }
    async function copyToClipboard(o) {
        try {
            await navigator.clipboard.writeText(exportText(o));
            info('logs', 'clipboard', 'логи скопированы', ['navigator.clipboard.writeText(exportText(o))']);
            return true;
        } catch (e) {
            warn('logs', 'clipboard', 'не удалось скопировать', ['navigator.clipboard.writeText'], e);
            return false;
        }
    }

    // ---------------------------------------------------------------- очистка/лимиты
    function clearMem() { const n = mem.length; mem.length = 0; return n; }
    async function clearAll() {
        const n = clearMem();
        const ok = await clearDB();
        info('logs', 'clear-all', 'память=' + n + ', БД=' + ok, ['clearMem()', 'clearDB()']);
        return ok;
    }
    // ★ выборочная очистка: settings.js вызывает WLogs.clearAsync({...}) ★
    async function clearAsync(o) {
        o = o || {};
        const before = mem.length;
        for (let i = mem.length - 1; i >= 0; i--) if (matchOpts(mem[i], o)) mem.splice(i, 1);
        const removedMem = before - mem.length;
        const removedDb = await clearFiltered(o);
        info('logs', 'clear-async', 'память=' + removedMem + ', БД=' + removedDb, ['clearAsync(opts)']);
        return removedDb || removedMem;
    }

    function setLimits(o) {
        o = o || {};
        if (o.maxMem) MAX_MEM = Math.max(100, Math.min(50000, o.maxMem | 0));
        if (o.maxDb) MAX_DB = Math.max(500, Math.min(2000000, o.maxDb | 0));
        if (o.pruneEvery) PRUNE_EVERY = Math.max(50, o.pruneEvery | 0);
        if (typeof o.mirrorConsole === 'boolean') MIRROR_CONSOLE = o.mirrorConsole;
        if (mem.length > MAX_MEM) mem.splice(0, mem.length - MAX_MEM);
        info('logs', 'set-limits', 'mem=' + MAX_MEM + ' db=' + MAX_DB, ['setLimits(o)']);
    }
    const getLimits = () => ({ maxMem: MAX_MEM, maxDb: MAX_DB, pruneEvery: PRUNE_EVERY, mirrorConsole: MIRROR_CONSOLE });
    function subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); }
    function unsubscribe(fn) { subscribers.delete(fn); }
    function flush() { pruneDB(); return dbReady; }

    // ---------------------------------------------------------------- перехват console
    const orig = {
        log: console.log.bind(console),
        info: console.info.bind(console),
        debug: (console.debug || console.log).bind(console),
        warn: console.warn.bind(console),
        error: console.error.bind(console)
    };
    function argsToText(args) {
        return Array.prototype.map.call(args, a => {
            if (a instanceof Error) return a.message;
            if (typeof a === 'object') { try { return JSON.stringify(a); } catch (e) { return String(a); } }
            return String(a);
        }).join(' ');
    }
    function hookConsole() {
        console.log = function () {
            if (MIRROR_CONSOLE) orig.log.apply(null, arguments);
            try { write({ name: 'console', action: 'log', level: 'debug', message: argsToText(arguments) }); } catch (e) {}
        };
        console.info = function () {
            if (MIRROR_CONSOLE) orig.info.apply(null, arguments);
            try { write({ name: 'console', action: 'info', level: 'info', message: argsToText(arguments) }); } catch (e) {}
        };
        console.debug = function () {
            if (MIRROR_CONSOLE) orig.debug.apply(null, arguments);
            try { write({ name: 'console', action: 'debug', level: 'debug', message: argsToText(arguments) }); } catch (e) {}
        };
        console.warn = function () {
            if (MIRROR_CONSOLE) orig.warn.apply(null, arguments);
            try {
                const a = Array.prototype.slice.call(arguments);
                write({ name: 'console', action: 'warn', level: 'warn', message: argsToText(a), error: a.find(x => x instanceof Error) });
            } catch (e) {}
        };
        console.error = function () {
            if (MIRROR_CONSOLE) orig.error.apply(null, arguments);
            try {
                const a = Array.prototype.slice.call(arguments);
                write({ name: 'console', action: 'error', level: 'error', message: argsToText(a), error: a.find(x => x instanceof Error) });
            } catch (e) {}
        };
    }

    // ---------------------------------------------------------------- перехват ошибок
    function hookErrors() {
        window.addEventListener('error', (ev) => {
            try {
                write({
                    name: 'webview', action: 'error', level: 'error',
                    message: ev.message || 'runtime error',
                    code: [(ev.filename || '?') + ':' + (ev.lineno || 0) + ':' + (ev.colno || 0)],
                    error: ev.error, data: { breadcrumbs: breadcrumbs(8) }
                });
            } catch (e) {}
        }, true);
        window.addEventListener('unhandledrejection', (ev) => {
            try {
                const r = ev.reason;
                write({
                    name: 'webview', action: 'unhandledrejection', level: 'error',
                    message: (r && (r.message || String(r))) || 'unhandled promise rejection',
                    error: r instanceof Error ? r : null, data: { breadcrumbs: breadcrumbs(8) }
                });
            } catch (e) {}
        });
        window.addEventListener('rejectionhandled', () => {
            try { write({ name: 'webview', action: 'rejectionhandled', level: 'warn', message: 'promise rejection обработан позже' }); } catch (e) {}
        });
        document.addEventListener('securitypolicyviolation', (ev) => {
            try {
                write({
                    name: 'webview', action: 'csp-violation', level: 'error',
                    message: ev.violatedDirective + ' заблокировал ' + ev.blockedURI,
                    code: [ev.sourceFile + ':' + ev.lineNumber],
                    data: { directive: ev.effectiveDirective, disposition: ev.disposition }
                });
            } catch (e) {}
        });
    }

    // ---------------------------------------------------------------- перехват сети
    function hookFetch() {
        if (!window.fetch || window.fetch.__wlogged) return;
        const native = window.fetch;
        const wrapped = function (input, init) {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            const method = (init && init.method) || (input && input.method) || 'GET';
            const t0 = performance.now();
            return native.apply(this, arguments).then(res => {
                const dt = Math.round(performance.now() - t0);
                if (!res.ok) {
                    write({
                        name: 'net', action: 'fetch-status', level: 'warn',
                        message: method + ' ' + url + ' → ' + res.status,
                        code: ['fetch(' + url + ')'], data: { ms: dt, status: res.status }
                    });
                } else if (dt > 3000) {
                    write({
                        name: 'net', action: 'fetch-slow', level: 'warn',
                        message: method + ' ' + url + ' занял ' + dt + ' мс', data: { ms: dt }
                    });
                }
                return res;
            }).catch(err => {
                const dt = Math.round(performance.now() - t0);
                write({
                    name: 'net', action: 'fetch-fail', level: 'error',
                    message: method + ' ' + url + ' — сеть недоступна',
                    code: ['fetch(' + url + ')'], error: err, data: { ms: dt }
                });
                throw err;
            });
        };
        wrapped.__wlogged = true;
        window.fetch = wrapped;
    }

    function hookXHR() {
        if (!window.XMLHttpRequest || XMLHttpRequest.prototype.__wlogged) return;
        const P = XMLHttpRequest.prototype, open = P.open, send = P.send;
        P.open = function (method, url) { this.__wm = { method, url, t0: 0 }; return open.apply(this, arguments); };
        P.send = function () {
            const meta = this.__wm;
            if (meta) {
                meta.t0 = performance.now();
                this.addEventListener('loadend', () => {
                    const dt = Math.round(performance.now() - meta.t0);
                    if (this.status === 0 || this.status >= 400) {
                        write({
                            name: 'net', action: 'xhr-status', level: this.status === 0 ? 'error' : 'warn',
                            message: meta.method + ' ' + meta.url + ' → ' + this.status,
                            code: ['XMLHttpRequest.send()'], data: { ms: dt, status: this.status }
                        });
                    }
                });
            }
            return send.apply(this, arguments);
        };
        P.__wlogged = true;
    }

    // ---------------------------------------------------------------- жизненный цикл
    function hookLifecycle() {
        document.addEventListener('visibilitychange', () => {
            info('app', 'visibility', document.hidden ? 'вкладка скрыта' : 'вкладка активна', ['document.visibilityState']);
            if (document.hidden) flush();
        });
        window.addEventListener('online', () => info('app', 'online', 'сеть появилась', ['navigator.onLine']));
        window.addEventListener('offline', () => warn('app', 'offline', 'сеть пропала', ['navigator.onLine']));
        window.addEventListener('pagehide', () => {
            try { write({ name: 'app', action: 'pagehide', message: 'страница выгружается' }); } catch (e) {}
        });
        window.addEventListener('beforeunload', () => {
            try { write({ name: 'app', action: 'beforeunload', message: 'перезагрузка/закрытие' }); } catch (e) {}
        });
        window.addEventListener('orientationchange', () =>
            info('app', 'orientation', (screen.orientation && screen.orientation.type) || String(window.orientation || ''), ['orientationchange']));
        window.addEventListener('resize', (() => {
            let t = null;
            return () => {
                clearTimeout(t);
                t = setTimeout(() => debug('app', 'resize', innerWidth + 'x' + innerHeight, ['window.resize']), 400);
            };
        })());
    }

    // ---------------------------------------------------------------- API
    const API = {
        log, write, debug, info, warn, error, event,
        counter, group, groupEnd, groupRun, mark, measure, time, timeEnd, breadcrumbs,
        query, queryAsync, byName, byAction, errors, last, all,
        count: countMem, stats,
        formatLine, exportText, exportTextAsync, exportJSON, exportJSONAsync, download,
        saveAs, saveAsAsync, saveErrors, saveJSON, saveJSONAsync, copyToClipboard,
        clearMem, clearDB, clearAll, clearAsync, setLimits, getLimits, flush, subscribe, unsubscribe,
        sessionId: SESSION_ID,
        device: deviceInfo,
        stamp: stampMs,
        hooks: { console: hookConsole, errors: hookErrors, fetch: hookFetch, xhr: hookXHR, lifecycle: hookLifecycle }
    };

    window.WLogs = API;

    // ★ ready никогда не реджектится — загрузка не зависает без IndexedDB ★
    API.ready = openDB().then((ok) => {
        hookConsole(); hookErrors(); hookFetch(); hookXHR(); hookLifecycle();
        write({
            name: 'logs', action: 'init', level: 'info',
            message: 'блок логов запущен (IndexedDB=' + (ok ? 'ok' : 'нет') + ', память=' + MAX_MEM + ', БД=' + MAX_DB + ')',
            code: ['openDB()', 'hookConsole()', 'hookErrors()', 'hookFetch()', 'hookXHR()', 'hookLifecycle()'],
            data: { session: SESSION_ID, device: deviceInfo() }
        });
        return ok;
    }).catch(() => false);

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => API.ready.catch(() => {}));
    else API.ready.catch(() => {});
})();
