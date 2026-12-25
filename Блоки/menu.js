// Блоки/menu.js · v20 «Slender-style»
// ============================================================================
// Единое меню: ГЛАВНОЕ (Играть/Настройки/Об игре) → ЭКРАН ИГРЫ (сложности)
// → НАСТРОЙКИ (из settings-manager, в новом стиле). «Об игре» → about.js.
// Фон: слайдшоу Фон1..20 (Ken Burns: привоз + езда, кроссфейд), tint+скан+виньетка.
// Музыка: ОДНА на всё меню (Меню.mp3), цикл с плавным затуханием 1.5 с до конца.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const LOGO = './Текстуры/Меню/Название.png';
const BG_COUNT = 20;
const bgUrl = i => './Текстуры/Меню/Фон' + (i + 1) + '.jpg';

/* тайминги фона (как в видео Slender + «привозить сильнее») */
const T_SLIDE = 1250;   // показ одного фона
const T_FADE  = 550;    // кроссфейд
const KB_START = 1.08;  // стартовый зум
const KB_END   = 1.45;  // конечный зум (сильнее)
const KB_PAN   = 9;     // «езда» в %

const DIFFS = [
  { id: 'easy',     label: 'ЛЁГКИЙ' },
  { id: 'normal',   label: 'НОРМАЛЬНЫЙ' },
  { id: 'hard',     label: 'СЛОЖНЫЙ' },
  { id: 'veryhard', label: 'ОЧЕНЬ СЛОЖНЫЙ' },
  { id: 'secret',   label: '???', secret: true }
];

const SHADOWS_RU = { off: 'ВЫКЛ', simple: 'МИНИМУМ', low: 'НИЗКИЕ', medium: 'СРЕДНИЕ', high: 'ВЫСОКИЕ', ultra: 'УЛЬТРА' };
const DIST_RU = { close: 'БЛИЗКО', near: 'СРЕДНЕ', far: 'ДАЛЕКО', no_simplification: 'МАКСИМУМ' };

/* настройки: существующие ключи settings-manager в новом стиле */
const SET_ROWS = [
  { key: 'masterVolume',  label: 'Громкость музыки',  type: 'range', min: 0, max: 150, step: 5, fmt: v => v + '%' },
  { key: 'effectsVolume', label: 'Громкость эффектов', type: 'range', min: 0, max: 150, step: 5, fmt: v => v + '%' },
  { key: 'audioMode',     label: 'Звук',               type: 'cycle', opts: ['stereo', 'mono'], fmt: v => v === 'stereo' ? 'СТЕРЕО' : 'МОНО' },
  { key: 'brightness',    label: 'Яркость',            type: 'range', min: 25, max: 150, step: 5, fmt: v => v + '%' },
  { key: 'shadows',       label: 'Тени',               type: 'cycle', opts: ['off', 'simple', 'low', 'medium', 'high', 'ultra'], fmt: v => SHADOWS_RU[v] || v },
  { key: 'drawDistance',  label: 'Дистанция',          type: 'cycle', opts: ['close', 'near', 'far', 'no_simplification'], fmt: v => DIST_RU[v] || v },
  { key: 'renderHeight',  label: 'Разрешение',         type: 'cycle', opts: [360, 480, 720, 900, 1080, 1440], fmt: v => v + 'p' },
  { key: 'refreshRate',   label: 'Кадры',              type: 'cycle', opts: [30, 60, 90, 144], fmt: v => v + ' Hz' }
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const L = (a, m, c, e, lv) => {
  try {
    if (!window.WLogs) return;
    (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : lv === 'debug' ? WLogs.debug : WLogs.info)('menu', a, m, c, e);
  } catch (x) {}
};

/* ================= МУЗЫКА МЕНЮ: один трек, цикл, затухание 1.5 с ================= */
const MM = { running: false, src: null, gain: null, buf: null };
const MM_FADE = 1.5;
function _mmVol() {
  try {
    const S = Settings.current || {};
    const mv = typeof S.masterVolume === 'number' ? S.masterVolume : 100;
    const lin = mv <= 100 ? mv / 100 : Math.pow(10, 0.12 * (mv - 100) / 20);
    const base = (Settings.bases && typeof Settings.bases.music === 'number') ? Settings.bases.music : 0.85;
    return Math.max(0.0001, base * lin);
  } catch (e) { return 0.8; }
}
async function startMenuMusic() {
  const eng = window.SoundsEngine; if (!eng) return;
  try { if (eng.init && !eng.ctx) await eng.init(); if (eng.ctx && eng.ctx.state === 'suspended') await eng.ctx.resume(); } catch (e) {}
  if (!eng.ctx || MM.running) return;
  let buf = (eng.loadedBuffers && eng.loadedBuffers['menu_theme']) || null;
  if (!buf) {
    try {
      const r = await fetch('./Звуки/Меню/Меню.mp3', { cache: 'default' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      buf = await eng.ctx.decodeAudioData(await r.arrayBuffer());
      eng.loadedBuffers = eng.loadedBuffers || {}; eng.loadedBuffers['menu_theme'] = buf;
    } catch (e) { L('menu-music-fail', 'Меню.mp3 не получена', [], e, 'warn'); return; }
  }
  MM.buf = buf; MM.running = true;
  const playOnce = () => {
    if (!MM.running || !eng.ctx) return;
    try {
      const ctx = eng.ctx, t0 = ctx.currentTime, dur = buf.duration;
      const src = ctx.createBufferSource(); src.buffer = buf;
      const g = ctx.createGain();
      const vol = _mmVol();
      const fadeIn = Math.min(0.4, dur * 0.2);
      const fadeAt = Math.max(fadeIn, dur - MM_FADE);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + fadeIn);
      g.gain.setValueAtTime(vol, t0 + fadeAt);
      g.gain.linearRampToValueAtTime(0.0001, t0 + dur - 0.02);
      const out = eng.masterMusic || eng.masterOut || ctx.destination;
      src.connect(g); g.connect(out);
      src.onended = () => { try { g.disconnect(); } catch (e) {} if (MM.running) playOnce(); };
      src.start(t0);
      MM.src = src; MM.gain = g;
      L('menu-music-loop', 'круг: ' + dur.toFixed(1) + ' с, затухание с ' + fadeAt.toFixed(1) + ' с', ['playOnce()'], null, 'debug');
    } catch (e) { L('menu-music-fail', 'круг не запущен', [], e, 'warn'); }
  };
  playOnce();
}
function stopMenuMusic(fade = 0.8) {
  if (!MM.running) return;
  MM.running = false;
  const eng = window.SoundsEngine;
  try {
    if (MM.gain && eng && eng.ctx) {
      const t = eng.ctx.currentTime;
      MM.gain.gain.cancelScheduledValues(t);
      MM.gain.gain.setValueAtTime(Math.max(0.0001, MM.gain.gain.value), t);
      MM.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    }
    const s = MM.src;
    if (s) setTimeout(() => { try { s.stop(); } catch (e) {} }, fade * 1000 + 80);
  } catch (e) {}
  MM.src = null; MM.gain = null;
}

/* ================= UI-звук кнопок ================= */
function sfx(id) {
  const eng = window.SoundsEngine; if (!eng) return;
  try {
    const S = Settings.current || {};
    const ev = typeof S.effectsVolume === 'number' ? S.effectsVolume : 115;
    const lin = ev <= 100 ? ev / 100 : Math.pow(10, 0.12 * (ev - 100) / 20);
    const base = (Settings.bases && typeof Settings.bases.effects === 'number') ? Settings.bases.effects : 1.25;
    try { eng.setMasterVolume && eng.setMasterVolume('effects', base * lin); } catch (e) {}
    eng.play(id, { type: 'effects', volume: 1 });
  } catch (e) {}
}

export const Menu = {
  isMounted: false,
  screen: 'main',
  diffSel: 'normal',
  _timers: [],
  _bgTimer: null,
  _animLock: 0,
  _leaving: false,

  _later(fn, ms) { const t = setTimeout(() => { try { fn(); } catch (e) {} }, ms); this._timers.push(t); return t; },
  _clearTimers() { this._timers.forEach(t => clearTimeout(t)); this._timers = []; if (this._bgTimer) { clearInterval(this._bgTimer); this._bgTimer = null; } },
  _vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} },

  /* ================= СТАРТ ================= */
  async start(mode = 'title', opts = {}) {
    this._clearTimers();
    this.isMounted = true;
    this._leaving = false;
    this.screen = 'main';
    try { this.diffSel = localStorage.getItem('wm_diff') || 'normal'; } catch (e) {}

    const host = document.getElementById('game-container') || document.body;
    host.classList.add('active');
    host.innerHTML = '';
    const root = document.createElement('div');
    root.id = 'wm-root';
    root.innerHTML = `
      <div class="wm-bg">
        <div class="wm-bg-stage" id="wm-bg-stage"></div>
        <div class="wm-bg-tint"></div>
        <div class="wm-bg-scan"></div>
        <div class="wm-bg-vign"></div>
        <div class="wm-bg-grain"></div>
      </div>
      <div class="wm-logo-slot"><div class="wm-logo-unroll" id="wm-logo-unroll">
        <img class="wm-logo-img" src="${LOGO}" alt="Woland's Mansion" draggable="false">
      </div></div>
      <div class="wm-screen-wrap"><div class="wm-content" id="wm-content"></div></div>
      <div class="wm-footer">HTML Gaming 2026</div>
      <div class="wm-veil" id="wm-veil" style="background:${opts.veil === 'white' ? '#fff' : '#000'}"></div>
      <style>${CSS_TEXT}</style>`;
    host.appendChild(root);
    this.root = root;

    /* вуаль уходит */
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const v = root.querySelector('#wm-veil');
      if (v) { v.style.transition = 'opacity 1.5s cubic-bezier(.4,0,.2,1)'; v.style.opacity = '0'; }
    }));
    this._later(() => { const v = root.querySelector('#wm-veil'); if (v) v.remove(); }, 1700);

    /* фон-слайдшоу */
    this._startBg(root.querySelector('#wm-bg-stage'));

    /* логотип: гармошка снизу */
    this._later(() => {
      const u = root.querySelector('#wm-logo-unroll');
      if (u) u.classList.add('in');
    }, 500);

    /* музыка */
    startMenuMusic();

    /* первый экран */
    this._later(() => this.renderScreen('main', true), 900);
    L('menu-start', 'меню v20 смонтировано, veil=' + (opts.veil || 'black'), ['Menu.start()']);
  },

  /* ================= ФОН: слайдшоу Ken Burns ================= */
  _startBg(stage) {
    if (!stage) return;
    for (let i = 0; i < BG_COUNT; i++) { const im = new Image(); im.src = bgUrl(i); }
    const mk = () => { const d = document.createElement('div'); d.className = 'wm-bg-slide'; stage.appendChild(d); return d; };
    const a = mk(), b = mk();
    let cur = a, other = b, idx = -1;
    const show = () => {
      if (!this.isMounted) return;
      idx = (idx + 1) % BG_COUNT;
      const dx = ((Math.random() * 2 - 1) * KB_PAN).toFixed(2);
      const dy = ((Math.random() * 2 - 1) * KB_PAN).toFixed(2);
      cur.style.backgroundImage = 'url("' + bgUrl(idx) + '")';
      cur.style.transition = 'none';
      cur.style.transform = 'scale(' + KB_START + ') translate(0%,0%)';
      cur.style.opacity = '0';
      void cur.offsetWidth;
      cur.style.transition = 'opacity ' + T_FADE + 'ms ease, transform ' + (T_SLIDE + T_FADE) + 'ms linear';
      cur.style.opacity = '1';
      cur.style.transform = 'scale(' + KB_END + ') translate(' + dx + '%,' + dy + '%)';
      other.style.opacity = '0';
      const t = cur; cur = other; other = t;
      /* лёгкий глитч при смене, как в Slender */
      stage.classList.add('glitch');
      setTimeout(() => stage.classList.remove('glitch'), 120);
    };
    show();
    this._bgTimer = setInterval(show, T_SLIDE);
  },

  /* ================= ЭКРАНЫ ================= */
  renderScreen(name, animateIn = true) {
    if (!this.isMounted) return;
    const box = this.root.querySelector('#wm-content');
    if (!box) return;
    const old = [...box.querySelectorAll('.wm-item')];
    const build = () => {
      box.innerHTML = '';
      const rows = this._rowsFor(name);
      const title = document.createElement('div');
      title.className = 'wm-title wm-item';
      title.textContent = ({ main: '', play: 'ВЫБОР СЛОЖНОСТИ', settings: 'НАСТРОЙКИ' })[name] || '';
      if (!title.textContent) title.style.display = 'none';
      box.appendChild(title);
      rows.forEach((r, i) => {
        const el = this._buildRow(r, name);
        el.classList.add('wm-item');
        if (animateIn) {
          el.style.opacity = '0';
          el.style.animation = 'wm-drop .5s cubic-bezier(.2,.8,.2,1) ' + (i * 90) + 'ms forwards';
        }
        box.appendChild(el);
      });
      this.screen = name;
      this._animLock = performance.now() + (animateIn ? rows.length * 90 + 560 : 0);
      L('menu-screen', 'экран: ' + name, ['renderScreen()'], null, 'debug');
    };
    if (old.length && animateIn) {
      this._animLock = performance.now() + old.length * 50 + 420;
      old.forEach((el, i) => {
        el.style.animation = 'none'; void el.offsetWidth;
        el.style.animation = 'wm-fall .4s cubic-bezier(.4,0,1,1) ' + ((old.length - 1 - i) * 50) + 'ms forwards';
      });
      this._later(build, old.length * 50 + 420);
    } else build();
  },

  _rowsFor(name) {
    if (name === 'main') return [
      { kind: 'btn', id: 'play', text: 'ИГРАТЬ', act: 'play' },
      { kind: 'btn', id: 'settings', text: 'НАСТРОЙКИ', act: 'settings' },
      { kind: 'btn', id: 'about', text: 'ОБ ИГРЕ', act: 'about' }
    ];
    if (name === 'play') return [
      ...DIFFS.map(d => ({ kind: 'diff', id: d.id, text: d.label, secret: !!d.secret })),
      { kind: 'btn', id: 'start', text: 'ИГРАТЬ', act: 'start', accent: true },
      { kind: 'btn', id: 'back', text: 'НАЗАД', act: 'back-main', small: true }
    ];
    if (name === 'settings') return [
      ...SET_ROWS.map(r => ({ kind: 'set', row: r })),
      { kind: 'btn', id: 'back', text: 'НАЗАД', act: 'back-main', small: true }
    ];
    return [];
  },

  _buildRow(r, screenName) {
    if (r.kind === 'btn') {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wm-btn' + (r.accent ? ' accent' : '') + (r.small ? ' small' : '');
      b.textContent = r.text;
      b.onclick = () => { if (performance.now() < this._animLock) return; this._vibrate(8); sfx('btn_click'); this._action(r.act); };
      return b;
    }
    if (r.kind === 'diff') {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wm-btn diff' + (this.diffSel === r.id ? ' sel' : '') + (r.secret ? ' secret' : '');
      b.dataset.diff = r.id;
      b.textContent = r.text;
      b.onclick = () => {
        if (performance.now() < this._animLock) return;
        this._vibrate(8);
        if (r.secret && localStorage.getItem('wm_escaped') !== '1') {
          sfx('door_locked_1');
          b.classList.add('deny');
          setTimeout(() => b.classList.remove('deny'), 450);
          this._toast('??? — сбеги из особняка, чтобы открыть');
          return;
        }
        sfx('btn_select');
        this.diffSel = r.id;
        try { localStorage.setItem('wm_diff', r.id); } catch (e) {}
        this.root.querySelectorAll('.wm-btn.diff').forEach(x => x.classList.toggle('sel', x.dataset.diff === r.id));
      };
      return b;
    }
    /* настройка */
    const wrap = document.createElement('div');
    wrap.className = 'wm-setrow';
    const lab = document.createElement('span'); lab.className = 'wm-setlab'; lab.textContent = r.row.label;
    const ctl = document.createElement('span'); ctl.className = 'wm-setctl';
    const left = document.createElement('button'); left.type = 'button'; left.className = 'wm-arrow'; left.textContent = '◄';
    const val = document.createElement('span'); val.className = 'wm-setval';
    const right = document.createElement('button'); right.type = 'button'; right.className = 'wm-arrow'; right.textContent = '►';
    const cur = () => { const v = Settings.current[r.row.key]; return v == null ? r.row.opts ? r.row.opts[0] : r.row.min : v; };
    const paint = () => { val.textContent = r.row.fmt(cur()); };
    const bump = dir => {
      if (performance.now() < this._animLock) return;
      this._vibrate(5); sfx('btn_click');
      if (r.row.type === 'range') {
        const v = clamp((Number(cur()) || 0) + dir * r.row.step, r.row.min, r.row.max);
        this._setKey(r.row.key, v);
      } else {
        const i = r.row.opts.indexOf(cur());
        const n = (i + dir + r.row.opts.length) % r.row.opts.length;
        this._setKey(r.row.key, r.row.opts[n]);
      }
      paint();
    };
    left.onclick = () => bump(-1); right.onclick = () => bump(1);
    paint();
    ctl.appendChild(left); ctl.appendChild(val); ctl.appendChild(right);
    wrap.appendChild(lab); wrap.appendChild(ctl);
    return wrap;
  },

  _setKey(key, value) {
    try {
      Settings.current[key] = value;
      if (Settings.save) Settings.save();
      if (Settings.apply) Settings.apply();
      const eng = window.SoundsEngine;
      if (eng && eng.setMasterVolume) {
        const S = Settings.current;
        const lin = p => { p = clamp(Number(p) || 0, 0, 150); return p <= 100 ? p / 100 : Math.pow(10, 0.12 * (p - 100) / 20); };
        if (key === 'masterVolume') eng.setMasterVolume('music', (Settings.bases?.music ?? 0.85) * lin(S.masterVolume));
        if (key === 'effectsVolume') eng.setMasterVolume('effects', (Settings.bases?.effects ?? 1.25) * lin(S.effectsVolume));
      }
      L('menu-set', key + ' = ' + value, ['Settings.current[key] = value'], null, 'debug');
    } catch (e) { L('menu-set-fail', key, [], e, 'warn'); }
  },

  _toast(text) {
    let t = this.root.querySelector('.wm-toast');
    if (!t) { t = document.createElement('div'); t.className = 'wm-toast'; this.root.appendChild(t); }
    t.textContent = text; t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('show'), 2200);
  },

  /* ================= ДЕЙСТВИЯ ================= */
  _action(act) {
    if (this._leaving) return;
    if (act === 'play') this.renderScreen('play');
    else if (act === 'settings') this.renderScreen('settings');
    else if (act === 'back-main') this.renderScreen('main');
    else if (act === 'about') this._openAbout();
    else if (act === 'start') this._startGame();
  },

  async _openAbout() {
    this._leaving = true;
    stopMenuMusic(0.8);
    this._fadeOutRoot();
    this._later(async () => {
      try {
        const mod = await import('./about.js');
        if (mod && mod.About) { this.isMounted = false; mod.About.start(); return; }
        throw new Error('no About');
      } catch (e) {
        L('about-missing', 'блок about.js ещё не создан', ["import('./about.js')"], e, 'warn');
        this._leaving = false;
        this.root.style.opacity = '1';
        startMenuMusic();
        this._toast('«Об игре» — блок ещё в разработке');
      }
    }, 700);
  },

  async _startGame() {
    if (this.diffSel === 'secret' && localStorage.getItem('wm_escaped') !== '1') { this._toast('??? заблокирован'); return; }
    this._leaving = true;
    sfx('transition');
    stopMenuMusic(1.0);
    this._fadeOutRoot();
    this._later(async () => {
      try {
        const mod = await import('./game1.js');
        if (mod && mod.Game1) {
          this.isMounted = false;
          this._clearTimers();
          await mod.Game1.start({ difficulty: this.diffSel, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, variant: 'classic' });
          L('menu-to-game', 'запуск game1.js, сложность: ' + this.diffSel, ["Game1.start()"]);
          return;
        }
        throw new Error('no Game1');
      } catch (e) {
        L('game-missing', 'game1.js не стартовал', ["import('./game1.js')"], e, 'error');
        this._leaving = false;
        this.root.style.opacity = '1';
        startMenuMusic();
        if (window.WError && window.WError.blockLoad) WError.blockLoad('game1.js', e);
      }
    }, 700);
  },

  _fadeOutRoot() {
    if (!this.root) return;
    this.root.style.transition = 'opacity .7s ease';
    this.root.style.opacity = '0';
  }
};

/* ================= СТИЛИ ================= */
const CSS_TEXT = `
#wm-root{position:fixed;inset:0;overflow:hidden;background:#000;font-family:inherit;}
.wm-bg,.wm-bg-stage{position:absolute;inset:0;}
.wm-bg-slide{position:absolute;inset:0;background-size:cover;background-position:center;opacity:0;will-change:transform,opacity;}
.wm-bg-stage.glitch{filter:contrast(1.25) saturate(1.3) brightness(1.15);}
.wm-bg-tint{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(64,0,44,.34),rgba(10,0,8,.62) 75%);mix-blend-mode:screen;pointer-events:none;}
.wm-bg-scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 1px,transparent 1px 3px);opacity:.5;pointer-events:none;animation:wm-scan 6s linear infinite;}
@keyframes wm-scan{0%{transform:translateY(0);}100%{transform:translateY(3px);}}
.wm-bg-vign{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 38%,rgba(0,0,0,.78) 100%);pointer-events:none;}
.wm-bg-grain{position:absolute;inset:0;pointer-events:none;opacity:.07;background:repeating-conic-gradient(#fff 0% .0001%,transparent .0002% .0004%);animation:wm-grain .35s steps(3) infinite;}
@keyframes wm-grain{0%{transform:translate(0,0);}33%{transform:translate(-2%,1%);}66%{transform:translate(1%,-2%);}100%{transform:translate(0,0);}}

.wm-logo-slot{position:absolute;top:4vh;left:0;width:100%;display:flex;justify-content:center;z-index:5;pointer-events:none;}
.wm-logo-unroll{width:min(78vw,420px);transform:scaleY(0);transform-origin:bottom center;opacity:0;transition:transform 1.4s cubic-bezier(0,.5,.3,1),opacity .5s ease;}
.wm-logo-unroll.in{transform:scaleY(1);opacity:1;}
.wm-logo-img{display:block;width:100%;height:auto;object-fit:contain;filter:drop-shadow(0 0 6px rgba(255,255,255,.35)) drop-shadow(0 0 18px rgba(180,200,255,.22));}

.wm-screen-wrap{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;padding-top:16vh;}
.wm-content{display:flex;flex-direction:column;align-items:center;gap:clamp(8px,1.8vh,14px);width:min(92vw,520px);}
.wm-title{color:#e6e6e6;font-size:clamp(15px,2.4vh,20px);letter-spacing:.35em;margin-bottom:1.2vh;text-shadow:0 0 8px rgba(255,255,255,.35);animation:wm-flick 4s infinite;}
@keyframes wm-flick{0%,100%{opacity:1;}92%{opacity:1;}93%{opacity:.55;}94%{opacity:1;}97%{opacity:.7;}98%{opacity:1;}}

.wm-btn{position:relative;background:none;border:0;cursor:pointer;color:#cfcfcf;
  font-family:inherit;font-weight:bold;font-size:clamp(17px,3.1vh,26px);letter-spacing:.14em;
  padding:8px 22px;transform:rotate(-1.1deg);transition:color .18s,transform .18s,text-shadow .18s;
  text-shadow:0 0 5px rgba(255,255,255,.22);}
.wm-btn:nth-child(even){transform:rotate(1deg);}
.wm-btn::after{content:'';position:absolute;left:12%;right:12%;bottom:4px;height:3px;opacity:0;
  background:repeating-linear-gradient(90deg,#fff 0 7px,transparent 7px 11px);transition:opacity .18s;}
.wm-btn:hover,.wm-btn.sel{color:#fff;text-shadow:0 0 9px rgba(255,255,255,.65),0 0 26px rgba(190,215,255,.4);transform:rotate(0deg) scale(1.05);}
.wm-btn:hover::after{opacity:.85;}
.wm-btn.accent{color:#ffd7d7;text-shadow:0 0 8px rgba(255,60,60,.5);}
.wm-btn.accent:hover{color:#fff;text-shadow:0 0 12px rgba(255,80,80,.8),0 0 30px rgba(255,0,0,.45);}
.wm-btn.small{font-size:clamp(12px,2vh,15px);letter-spacing:.2em;color:#9a9a9a;margin-top:1.4vh;}
.wm-btn.diff::before{content:'· ';opacity:0;}
.wm-btn.diff.sel::before{content:'» ';opacity:1;color:#ff6b6b;text-shadow:0 0 8px rgba(255,0,0,.7);}
.wm-btn.diff.secret{color:#8f8f9a;letter-spacing:.4em;}
.wm-btn.diff.deny{animation:wm-deny .45s;}
@keyframes wm-deny{0%,100%{transform:translateX(0);}20%{transform:translateX(-7px);}40%{transform:translateX(6px);}60%{transform:translateX(-4px);}80%{transform:translateX(3px);}}

.wm-setrow{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;
  padding:6px 10px;color:#c9c9c9;font-size:clamp(12px,2.1vh,16px);letter-spacing:.06em;transform:rotate(-.5deg);}
.wm-setrow:nth-child(even){transform:rotate(.5deg);}
.wm-setlab{text-shadow:0 0 4px rgba(255,255,255,.2);}
.wm-setctl{display:flex;align-items:center;gap:10px;}
.wm-arrow{background:none;border:0;color:#9f9f9f;cursor:pointer;font-family:inherit;font-size:clamp(11px,1.9vh,14px);padding:4px 8px;transition:color .15s,transform .15s;}
.wm-arrow:hover{color:#fff;transform:scale(1.25);text-shadow:0 0 8px rgba(255,255,255,.6);}
.wm-setval{min-width:9ch;text-align:center;color:#e8e8e8;text-shadow:0 0 6px rgba(255,255,255,.35);}

.wm-footer{position:absolute;bottom:8px;width:100%;text-align:center;color:#555;font-size:10px;letter-spacing:.2em;z-index:4;}
.wm-toast{position:absolute;left:50%;bottom:12vh;transform:translateX(-50%) translateY(10px);z-index:9;
  background:rgba(20,8,14,.88);border:1px solid #5a2020;color:#ffd9d9;padding:10px 18px;border-radius:8px;
  font-size:13px;letter-spacing:.05em;opacity:0;pointer-events:none;transition:opacity .3s,transform .3s;}
.wm-toast.show{opacity:1;transform:translateX(-50%) translateY(0);}
.wm-veil{position:absolute;inset:0;z-index:50;pointer-events:none;opacity:1;}

@keyframes wm-drop{0%{opacity:0;transform:translateY(20px) scale(.95);}60%{opacity:1;transform:translateY(-2px) scale(1.02);}100%{opacity:1;transform:translateY(0) scale(1);}}
@keyframes wm-fall{0%{opacity:1;transform:translateY(0);}100%{opacity:0;transform:translateY(26px) scale(.94);}}
@media (prefers-reduced-motion:reduce){
  .wm-bg-slide,.wm-logo-unroll,.wm-btn,.wm-bg-grain,.wm-bg-scan{transition-duration:.001s!important;animation:none!important;}
}
`;

window.Menu = Menu;
export default Menu;
