// Блоки/menu.js
// ============================================================================
// Woland's Mansion — Главное меню. ПОЛНАЯ ВЕРСИЯ (hardened).
// ----------------------------------------------------------------------------
// • НЕПОТОПЛЯЕМОСТЬ: каждый этап старта в try/catch + логи; watchdog'и:
//   – титул не готов за 4 c → принудительно готов (клик разблокируется);
//   – экран не стал видимым → принудительно opacity=1;
//   – лого не загрузилось → текстовый фолбэк.
// • До «Нажмите на экран» ввод игнорируется полностью (анимацию не прервать);
//   в момент готовности — двойная вибрация [45,90,45].
// • 3D-кнопки: вибрация 9 мс (нажатие) / 12 мс (выбор), press-анимация, рябь.
// • Блок не найден → WError.blockLoad (Error.js), меню НЕ перезапускается.
// • Возврат из блоков: layout проявляется из чёрного 700 мс, кнопки каскадом
//   (blur→0, translateY→0, scale→1) — плавно.
// • Музыка menu_theme: фейд через gain шины music (base*0.2 → base за 1.2 c),
//   без зануления шины и без setInterval-фейда (ничто не «резко уходит»).
// • Фон: menu_bg + вспышки menu_lightning (blend screen) + виньетка.
// ============================================================================

const MUSIC = 'menu_theme';

const BUTTONS = [
  { id: 'btn-game',     label: 'Игра',      module: 'module-game',     icon: 'play' },
  { id: 'btn-settings', label: 'Настройки', module: 'module-settings', icon: 'gear' },
  { id: 'btn-about',    label: 'Об игре',   module: 'module-about',    icon: 'info' }
];

const ICONS = {
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 12c0-.5 0-.9-.1-1.3l1.8-1.4-1.8-3.1-2.1.9a7 7 0 0 0-2.2-1.3L14.7 3h-3.4l-.3 2.8c-.8.3-1.5.7-2.2 1.3l-2.1-.9-1.8 3.1 1.8 1.4c-.1.4-.1.8-.1 1.3s0 .9.1 1.3l-1.8 1.4 1.8 3.1 2.1-.9c.7.6 1.4 1 2.2 1.3l.3 2.8h3.4l.3-2.8c.8-.3 1.5-.7 2.2-1.3l2.1.9 1.8-3.1-1.8-1.4c.1-.4.1-.8.1-1.3z" opacity=".55"/>',
  info: '<circle cx="12" cy="12" r="9" fill="none"/><path d="M12 10.5v6" fill="none"/><circle cx="12" cy="7.6" r="1.1"/>'
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const L = (a, m, c, e, lv) => { try { if (!window.WLogs) return; (lv === 'error' ? WLogs.error : lv === 'warn' ? WLogs.warn : WLogs.info)('menu', a, m, c, e); } catch (x) {} };

export const Menu = {
  container: null, isMounted: false, isTransitioning: false,
  titleReady: false, duck: 1,
  _screensEl: null, _layout: null, _cur: null, _went: false,
  _musicSrc: null, _mRetryInt: null, _lightEl: null,
  _lightInt: null, _timers: [], _rm: false, _vib: false,

  // ---------- утилиты ----------
  _buzz(ms) { if (!this._vib) return; try { navigator.vibrate(ms); } catch (e) {} },
  _buzzPattern(p) { if (!this._vib) return; try { navigator.vibrate(p); } catch (e) {} },
  _snd(id) { const e = window.SoundsEngine; if (!e) return;
    try { e.play(id, { type: 'effects', dolby: false, volume: 1 }); } catch (x) {} },
  _timer(fn, ms) { const t = setTimeout(() => { try { fn(); } catch (e) { L('timer-fail', 'сбой таймера', ['_timer()'], e, 'warn'); } }, ms);
    this._timers.push(t); return t; },
  _clearTimers() { this._timers.forEach(t => clearTimeout(t)); this._timers = [];
    if (this._lightInt) { clearTimeout(this._lightInt); this._lightInt = null; } },
  _tex(id) {
    try {
      const G = window.GameAssets || window.Assets || window.ASSETS;
      if (G) {
        if (typeof G.url === 'function') { const u = G.url(id); if (u) return u; }
        if (G.urls && G.urls[id]) return G.urls[id];
        if (G.cache && G.cache[id]) return G.cache[id];
        if (G[id] && typeof G[id] === 'string') return G[id];
      }
      if (window.__texUrls && window.__texUrls[id]) return window.__texUrls[id];
    } catch (e) {}
    return null;
  },

  // ---------- музыка (фейд через gain шины, без зануления) ----------
  _musicBase() { const e = window.SoundsEngine; return e?.volumes?.music ?? 0.8; },
  _musicTarget() { return this._musicBase() * this.duck; },
  _gainNode() { const e = window.SoundsEngine; return e?.masterMusic?.gain ?? null; },
  _rampBus(to, ms) {
    const e = window.SoundsEngine, g = this._gainNode();
    if (!e?.ctx || !g) { try { e?.setMasterVolume?.('music', to); } catch (x) {} return; }
    const t = e.ctx.currentTime;
    try { g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(1e-4, g.value), t);
      g.linearRampToValueAtTime(Math.max(1e-4, to), t + ms / 1000); } catch (x) {}
  },
  startMusic() {
    const e = window.SoundsEngine; if (!e || this._musicSrc) return;
    if (!e.loadedBuffers?.[MUSIC]) { this._scheduleRetry(); return; }
    let src = null;
    try { src = e.play(MUSIC, { type: 'music', loop: true, volume: 1, dolby: false }); } catch (x) {
      L('music-play-fail', 'play() бросил исключение', ["SoundsEngine.play('menu_theme')"], x, 'warn'); }
    if (!src) { this._scheduleRetry(); return; }
    this._musicSrc = src;
    try { src.loop = true; } catch (x) {}
    // ★ плавный вход: base*0.2 → base за 1.2 c, шину НЕ зануляем ★
    const base = this._musicTarget();
    const g = this._gainNode();
    if (g && e.ctx) {
      const t = e.ctx.currentTime;
      try { g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(1e-4, base * 0.2), t);
        g.linearRampToValueAtTime(base, t + 1.2); } catch (x) {}
    }
    L('music-start', 'музыка меню запущена, vol=' + base.toFixed(3),
      ["SoundsEngine.play('menu_theme', ...)", 'gain ramp 0.2→1.0 за 1.2с']);
  },
  _scheduleRetry() {
    if (this._mRetryInt) return;
    let tries = 0;
    this._mRetryInt = setInterval(() => {
      tries++;
      const e = window.SoundsEngine;
      if (e?.loadedBuffers?.[MUSIC]) { clearInterval(this._mRetryInt); this._mRetryInt = null; this.startMusic(); }
      else if (tries > 60) { clearInterval(this._mRetryInt); this._mRetryInt = null;
        L('music-missing', 'буфер menu_theme так и не появился', ['_scheduleRetry()'], null, 'warn'); }
    }, 250);
  },
  _ensureMusic() { if (!this._musicSrc) this.startMusic(); },
  _applyDuck(ms = 300) { this._rampBus(this._musicTarget(), ms); },
  stopMusic(fade = 400) {
    const e = window.SoundsEngine; const s = this._musicSrc; this._musicSrc = null;
    if (!e || !s) return;
    this._rampBus(0.0001, fade);
    setTimeout(() => { try { e.stop(s); } catch (x) {}
      try { this._rampBus(this._musicBase(), 60); } catch (x) {} }, fade + 30);
  },

  // ---------- каркас ----------
  _shell() {
    this._clearTimers();
    const box = this.container;
    box.innerHTML = `
      <div class="menu-layout" id="menu-layout">
        <div class="m-bg" id="m-bg"></div>
        <div class="m-light" id="m-light"></div>
        <div class="m-vign"></div>
        <div class="m-screens" id="m-screens"></div>
        <style>${this._css()}</style>
      </div>`;
    this._layout = box.querySelector('#menu-layout');
    this._screensEl = box.querySelector('#m-screens');
    const bg = box.querySelector('#m-bg');
    const u = this._tex('menu_bg');
    if (u) bg.style.backgroundImage = `url("${u}")`;
    this._lightEl = box.querySelector('#m-light');
    const lu = this._tex('menu_lightning');
    if (lu) { this._lightEl.style.backgroundImage = `url("${lu}")`; this._startLightning(); }
    this.isMounted = true;
    L('shell-ok', 'каркас меню собран', ['container.innerHTML = ...', 'this.isMounted = true']);
  },
  _startLightning() {
    if (!this._lightEl) return;
    const flash = () => {
      if (!this._lightEl?.isConnected) return;
      const el = this._lightEl;
      el.style.transition = 'none'; el.style.opacity = '0';
      requestAnimationFrame(() => {
        el.style.transition = 'opacity .09s ease-out';
        el.style.opacity = String(0.25 + Math.random() * 0.35);
        this._timer(() => { el.style.transition = 'opacity .9s ease-in'; el.style.opacity = '0'; }, 90);
      });
      this._lightInt = setTimeout(flash, 3500 + Math.random() * 6000);
    };
    this._timer(flash, 1800);
  },

  // ---------- экраны ----------
  async renderScreen(name) {
    const old = this._cur;
    if (old) await this._hideOld(old);
    const el = name === 'title' ? this._buildTitle() : this._buildMain();
    this._screensEl.appendChild(el);
    this._cur = el;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.classList.add('in');
      // ★ watchdog видимости: если transition не сработал — форсим ★
      this._timer(() => { if (el.isConnected && getComputedStyle(el).opacity < '0.9') el.style.opacity = '1'; }, 450);
    }));
    L('render-screen', 'экран: ' + name, ['renderScreen(screenName)', 'hideOld().then(renderNew)']);
    return el;
  },
  _hideOld(el) {
    return new Promise(res => {
      el.classList.add('out');
      setTimeout(() => { el.remove(); res(); }, this._rm ? 60 : 280);
    });
  },

  _buildTitle() {
    const d = document.createElement('div');
    d.className = 'screen title';
    d.id = 'screen-title';
    d.style.pointerEvents = 'none';                 // ★ до готовности ввод мёртв ★
    const logo = this._tex('menu_logo');
    d.innerHTML = `
      ${logo ? `<img class="t-logo" src="${logo}" alt="" draggable="false">` : ''}
      <div class="t-logo-fallback" ${logo ? 'style="display:none"' : ''}>Woland's Mansion</div>
      <div class="press-text" id="press-text">Нажмите на экран</div>`;
    const img = d.querySelector('.t-logo');
    if (img) img.addEventListener('error', () => {
      img.remove();
      const fb = d.querySelector('.t-logo-fallback');
      if (fb) fb.style.display = '';
      L('logo-fail', 'menu_logo не загрузился → текстовый фолбэк', ['img.onerror']);
    });
    d.addEventListener('pointerdown', e => this._onTitle(e));
    d.addEventListener('click', e => this._onTitle(e));
    d.addEventListener('keydown', e => this._onTitle(e));
    return d;
  },
  _onTitle(e) {
    if (!this.titleReady) { e.preventDefault(); e.stopPropagation(); return; }  // ★ прервать нельзя ★
    if (this._went) return;
    this._went = true;
    this.goToMenu();
  },
  _titleTimeline() {
    const readyAt = this._rm ? 400 : 2400;
    this._timer(() => this._markTitleReady(), readyAt);
    // ★ watchdog: если что-то убило таймлайн — титул всё равно разблокируется ★
    this._timer(() => {
      if (!this.titleReady) {
        L('title-watchdog', 'титул не готов за 4 c → форсим готовность', ['_markTitleReady()'], null, 'warn');
        this._markTitleReady();
      }
    }, 4000);
  },
  _markTitleReady() {
    if (this.titleReady) return;
    this.titleReady = true;
    const ts = this.container?.querySelector('#screen-title');
    const pt = this.container?.querySelector('#press-text');
    if (pt) pt.classList.add('show');
    if (ts) ts.style.pointerEvents = 'auto';        // ★ клики разрешены только теперь ★
    this._buzzPattern([45, 90, 45]);                 // ★ двойная вибрация разблокировки сенсора ★
    L('title-ready', 'титульный экран готов к клику',
      ["pressText.classList.add('show')", 'titleScreen.style.pointerEvents = auto']);
  },
  async goToMenu() {
    this._snd('transition');
    this.duck = 0.5; this._applyDuck(260);
    L('go-to-menu', 'переход в главное меню, duck=0.5', ['goToMenu()', 'this.duck = 0.5']);
    await this.renderScreen('main');
    this._timer(() => { this.duck = 1; this._applyDuck(600); }, 450);
  },

  _buildMain() {
    const d = document.createElement('div');
    d.className = 'screen main';
    d.id = 'screen-main';
    d.innerHTML = `
      <div class="m-head">Woland's Mansion</div>
      <div class="m-buttons">
        ${BUTTONS.map((b, i) => `
          <button class="m-btn" data-id="${b.id}" data-module="${b.module}" style="--d:${140 + i * 95}ms">
            <span class="b-face">
              <svg class="b-ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[b.icon]}</svg>
              <span class="b-lbl">${b.label}</span>
            </span>
            <span class="b-rip"></span>
          </button>`).join('')}
      </div>`;
    d.querySelectorAll('.m-btn').forEach(btn => {
      btn.addEventListener('pointerdown', e => {
        if (this.isTransitioning) return;
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--gx', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
        btn.style.setProperty('--gy', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
        btn.classList.add('pressed');
        btn.classList.remove('rip'); void btn.offsetWidth; btn.classList.add('rip');
        this._buzz(9);                                  // ★ вибрация 3D-кнопки ★
      });
      const up = () => btn.classList.remove('pressed');
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('click', () => {
        const info = BUTTONS.find(x => x.id === btn.dataset.id);
        if (info) this.handleButtonClick(info);
      });
    });
    return d;
  },

  // ---------- переход в модуль ----------
  async handleButtonClick(btnInfo) {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this._buzz(12);                                     // ★ вибрация выбора ★
    this._snd('btn_click');
    L('button-click', `кнопка: ${btnInfo.id} → ${btnInfo.module}`,
      ['handleButtonClick(btnInfo)', 'this.isTransitioning = true']);
    await this._goModule(btnInfo);
  },
  async _goModule(info) {
    this.duck = 0.35; this._applyDuck(240);
    const name = info.module + '.js';
    let mod = null;
    try {
      mod = await import('./' + name);
    } catch (err) {
      // ★ блока нет → честная ошибка Error.js; меню НЕ перезапускаем ★
      L('module-missing', 'блок не найден: ' + info.module, [`import('./${name}')`], err, 'error');
      this.isTransitioning = false;
      this.duck = 1; this._applyDuck(300);
      if (window.WError?.blockLoad) WError.blockLoad(name, err);
      else if (window.WError?.runtime) WError.runtime('missing module: ' + info.module, err);
      return;
    }
    const Start = mod?.Start || mod?.start;
    if (typeof Start !== 'function') {
      L('module-missing', 'блок не дал Start: ' + info.module, ['mod.Start(...)'], null, 'error');
      this.isTransitioning = false;
      this.duck = 1; this._applyDuck(300);
      if (window.WError?.blockLoad) WError.blockLoad(name, new Error('no Start export in ' + name));
      return;
    }
    L('module-transition', 'переход в модуль: ' + info.module, [`import('./${name}')`, 'mod.Start(...)']);
    this.stopMusic(350);
    try { await Start.call(mod); }
    catch (err) {
      L('module-missing', 'блок упал при старте: ' + info.module, ['mod.Start(...)'], err, 'error');
      this.isTransitioning = false;
      if (window.WError?.blockLoad) WError.blockLoad(name, err);
    }
  },

  // ---------- старт (непотопляемый) ----------
  async start(mode = 'title') {
    const box = document.getElementById('game-container');
    if (!box) throw new Error('game-container not found');
    this.container = box;
    this._rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._vib = !!navigator.vibrate;
    this._went = false; this.titleReady = false; this.isTransitioning = false; this.duck = 1;
    try { window.SoundsEngine?.init?.(); } catch (e) {}

    try { this._shell(); }
    catch (err) { L('shell-fail', 'каркас не собрался', ['_shell()'], err, 'error'); throw err; }

    L('start', 'меню отрисовано, mode=' + mode, ['container.innerHTML = ...', 'this.isMounted = true']);

    try {
      if (mode === 'title') {
        await this.renderScreen('title');
        this._titleTimeline();
      } else {
        // ★ МЯГКОЕ появление после возврата из блоков ★
        this._layout.style.opacity = '0';
        await this.renderScreen('main');
        requestAnimationFrame(() => requestAnimationFrame(() => {
          this._layout.style.transition = 'opacity .7s cubic-bezier(.22,.9,.24,1)';
          this._layout.style.opacity = '1';
        }));
      }
    } catch (err) {
      L('screen-fail', 'экран не построился → аварийный главный экран', ['renderScreen()'], err, 'error');
      try {
        this._screensEl.innerHTML = '';
        const em = this._buildMain();
        this._screensEl.appendChild(em);
        this._cur = em;
        em.classList.add('in'); em.style.opacity = '1';
        this.titleReady = true;
      } catch (e2) {}
    }

    // ★ музыка поднимается ПОСЛЕ экранов и никогда не роняет старт ★
    try { this._ensureMusic(); }
    catch (err) { L('music-fail', 'ошибка запуска музыки', ['_ensureMusic()'], err, 'warn'); }
  }
};

// ============================================================================
Menu._css = function () { return `
.menu-layout{position:absolute;inset:0;overflow:hidden;background:#05040a;color:#fff;
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
  -webkit-font-smoothing:antialiased;}
.m-bg{position:absolute;inset:0;z-index:0;background:#0a0812 center/cover no-repeat;
  filter:saturate(1.05) brightness(.9);}
.m-bg::after{content:'';position:absolute;inset:0;
  background:radial-gradient(ellipse 120% 90% at 50% 40%,rgba(0,0,0,0) 30%,rgba(4,3,10,.72) 100%);}
.m-light{position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0;
  background:transparent center/cover no-repeat;mix-blend-mode:screen;}
.m-vign{position:absolute;inset:0;z-index:2;pointer-events:none;
  background:linear-gradient(180deg,rgba(5,4,10,.55),rgba(5,4,10,0) 22%,rgba(5,4,10,0) 74%,rgba(5,4,10,.6));}
.m-screens{position:absolute;inset:0;z-index:3;}

.screen{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:22px;opacity:0;transition:opacity .28s ease,transform .28s cubic-bezier(.4,0,.6,1),filter .28s ease;}
.screen.in{opacity:1;}
.screen.out{opacity:0;transform:scale(1.03);filter:blur(6px);}

/* ---------- титул ---------- */
.screen.title{gap:0;}
.t-logo{max-width:min(72%,640px);max-height:44%;object-fit:contain;pointer-events:none;
  filter:drop-shadow(0 18px 50px rgba(0,0,0,.8));
  animation:logoIn 1.6s cubic-bezier(.22,.9,.24,1) both, logoGlitch .5s 1.6s both;}
.t-logo-fallback{font-size:clamp(28px,7vw,54px);font-weight:800;letter-spacing:.02em;
  text-shadow:0 6px 40px rgba(120,60,200,.5);
  animation:logoIn 1.6s cubic-bezier(.22,.9,.24,1) both;}
@keyframes logoIn{from{opacity:0;transform:scale(1.16);filter:blur(16px);}
  to{opacity:1;transform:scale(1);filter:blur(0);}}
@keyframes logoGlitch{0%{transform:translate(0,0) skewX(0)}18%{transform:translate(-3px,1px) skewX(-2deg);opacity:.75}
  34%{transform:translate(3px,-1px) skewX(2deg);opacity:.95}52%{transform:translate(-2px,0) skewX(0);opacity:.8}
  100%{transform:translate(0,0) skewX(0);opacity:1}}
.press-text{position:absolute;bottom:9%;left:50%;transform:translateX(-50%);
  font-size:15px;font-weight:640;letter-spacing:.14em;text-transform:uppercase;
  color:rgba(255,255,255,.85);text-shadow:0 2px 18px rgba(0,0,0,.9);
  opacity:0;pointer-events:none;white-space:nowrap;}
.press-text.show{animation:pressIn .7s cubic-bezier(.22,.9,.24,1) forwards, pressPulse 2.2s 1s ease-in-out infinite;}
@keyframes pressIn{from{opacity:0;transform:translateX(-50%) translateY(10px);filter:blur(4px);}
  to{opacity:1;transform:translateX(-50%) translateY(0);filter:blur(0);}}
@keyframes pressPulse{0%,100%{opacity:1}50%{opacity:.55}}

/* ---------- главное меню ---------- */
.m-head{font-size:clamp(18px,3.4vw,26px);font-weight:760;letter-spacing:.06em;
  text-shadow:0 4px 26px rgba(0,0,0,.85),0 0 40px rgba(130,80,220,.25);
  animation:headIn .6s cubic-bezier(.16,.84,.28,1) .06s backwards;}
@keyframes headIn{from{opacity:0;transform:translateY(-14px);filter:blur(6px);}to{opacity:1;transform:none;filter:blur(0);}}
.m-buttons{display:flex;flex-direction:column;gap:14px;width:min(78%,430px);}

.m-btn{position:relative;height:58px;border:none;border-radius:20px;cursor:pointer;
  font-family:inherit;color:#fff;overflow:hidden;--gx:50%;--gy:50%;
  background:linear-gradient(168deg,rgba(255,255,255,.16),rgba(255,255,255,.05) 46%,rgba(255,255,255,.09));
  border:1px solid rgba(255,255,255,.22);
  -webkit-backdrop-filter:blur(18px) saturate(1.6);backdrop-filter:blur(18px) saturate(1.6);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -2px 6px rgba(0,0,0,.35),
    0 10px 26px rgba(0,0,0,.55),0 2px 0 rgba(255,255,255,.06);
  transform:translateZ(0);
  transition:transform .26s cubic-bezier(.22,.9,.24,1),box-shadow .26s ease,filter .2s ease;
  animation:btnIn .58s cubic-bezier(.16,.84,.28,1) var(--d,0ms) backwards;}
@keyframes btnIn{from{opacity:0;transform:translateY(30px) scale(.94);filter:blur(9px);}
  60%{filter:blur(0);}to{opacity:1;transform:none;filter:blur(0);}}
.m-btn::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:1;
  background:linear-gradient(158deg,rgba(255,255,255,.42),rgba(255,255,255,.06) 36%,rgba(255,255,255,0) 60%,rgba(255,255,255,.16));
  -webkit-mask-image:radial-gradient(ellipse at 50% 50%,transparent 58%,#000 94%);
  mask-image:radial-gradient(ellipse at 50% 50%,transparent 58%,#000 94%);}
.m-btn::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:1;
  background:radial-gradient(150px 90px at var(--gx) var(--gy),rgba(255,255,255,.34),transparent 70%);
  opacity:0;transition:opacity .24s ease;}
.m-btn.pressed::after{opacity:1;}
.m-btn.pressed,.m-btn:active{transform:translateY(3px) scale(.965);filter:brightness(1.18);
  box-shadow:inset 0 2px 8px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.35),0 4px 12px rgba(0,0,0,.5);}
.b-face{position:relative;z-index:2;display:flex;align-items:center;justify-content:center;gap:12px;
  height:100%;font-size:16.5px;font-weight:640;letter-spacing:.02em;
  text-shadow:0 1px 4px rgba(0,0,0,.6);}
.b-ico{width:21px;height:21px;fill:currentColor;stroke:currentColor;stroke-width:1.6;
  stroke-linecap:round;stroke-linejoin:round;opacity:.92;}
.b-rip{position:absolute;top:var(--gy,50%);left:var(--gx,50%);width:10px;height:10px;z-index:3;
  transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;
  border:1.5px solid rgba(255,255,255,.6);opacity:0;}
.m-btn.rip .b-rip{animation:brip .6s cubic-bezier(.22,.9,.24,1);}
@keyframes brip{0%{width:10px;height:10px;opacity:.7}100%{width:340px;height:140px;opacity:0}}

@media (prefers-reduced-motion:reduce){
  .m-btn,.m-head,.t-logo,.t-logo-fallback,.press-text{animation:none;}
  .screen,.m-btn{transition:none;}
  .press-text.show{opacity:1;}
}
`; };
