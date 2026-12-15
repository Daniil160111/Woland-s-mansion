// Блоки/menu.js
// ============================================================================
// Woland's Mansion — Главное меню. ПОЛНАЯ ВЕРСИЯ.
// ----------------------------------------------------------------------------
// ★ FIX: start('title') и start('menu') теперь ведут себя ИДЕНТИЧНО —
//   при возврате из любого блока меню запускается заново: анимация логотипа,
//   фона, надписи «Нажмите на экран!», двойная вибрация [45, 90, 45] →
//   пользователь тапает → пункты меню (как при index → menu).
// • Титул НЕЛЬЗЯ прервать до «Нажмите на экран» (pointer-events:none + флаг
//   _titleReady). В момент готовности — ДВОЙНАЯ вибрация [45, 90, 45].
// • Вибрация 3D-кнопок: 8 мс нажатие, 10 мс выбор.
// • НЕСУЩЕСТВУЮЩИЙ блок → WError.blockLoad (экран Error.js), меню НЕ
//   восстанавливается и не перезапускается без звука.
// • МУЗЫКА: источник хранится в this._musicSource + штамп режима
//   this._musicMode. Если режим звука сменился (mono/stereo/dolby) или
//   источник умер (stopAll/выход из настроек) — музыка ПЕРЕЗАПУСКАЕТСЯ в
//   новом режиме. Больше нет «всегда dolby» и «меню без звука».
// • Громкость меню считает кривую settings-manager (volumeToLinear),
//   поэтому 101–150% совпадают с настройками.
// • Молнии + гром (основной + эхо), лого-анимация, duck 0.5 — как раньше.
// ============================================================================
import { Settings } from '../Фон/settings-manager.js';

const MENU_BG = './Текстуры/Меню/Фон.jpg';
const MENU_LIGHTNING = './Текстуры/Меню/Фон-молния.jpg';
const MENU_LOGO = './Текстуры/Меню/Название.jpg';

const THUNDER_SOUNDS = [
  'thunder', 'lightning_fx', 'storm_1', 'storm_2', 'storm_3',
  'storm_4', 'storm_5', 'storm_6', 'storm_7', 'storm_8', 'storm_9'
];

export const Menu = {
  isMounted: false,
  lightningTimeout: null,
  currentState: 'title',
  isTransitioning: false,
  currentScreen: 'main',
  gameMode: null,
  duck: 1,
  _titleReady: false,
  _musicSource: null,
  _musicMode: null,

  buttonsConfig: {
    main: [
      { id: 'btn-play', text: 'Играть', action: 'goto-mode', sound: 'btn_click' },
      { id: 'btn-settings', text: 'Настройки', action: 'module-settings', sound: 'btn_click' },
      { id: 'btn-about', text: 'Об игре', action: 'module-about', sound: 'btn_click' }
    ],
    mode: [
      { id: 'btn-single', text: 'Одиночная игра', action: 'goto-type', mode: 'one', sound: 'btn_click' },
      { id: 'btn-multi', text: 'Мультиплеер', action: 'goto-type', mode: 'two', sound: 'btn_click' },
      { id: 'btn-back-mode', text: 'Назад', action: 'back-main', sound: 'btn_back' }
    ],
    type: [
      { id: 'btn-story', text: 'Сюжет', action: 'start-story', sound: 'transition' },
      { id: 'btn-endless', text: "Woland's Mansion ENDLESS", action: 'start-endless', sound: 'transition' },
      { id: 'btn-back-type', text: 'Назад', action: 'back-mode', sound: 'btn_back' }
    ]
  },

  // ★ кривая громкости КАК в settings-manager (0..150, выше 100 — усиление) ★
  _lin(pct) {
    if (Settings.volumeToLinear) return Settings.volumeToLinear(pct);
    const p = Math.max(0, Math.min(150, Number(pct) || 0));
    return p <= 100 ? p / 100 : Math.pow(10, 0.12 * (p - 100) / 20);
  },
  getMusicVolume(base = 1.0) { return base * this._lin(Settings.current.masterVolume ?? 100); },
  getEffectsVolume(base = 1.0) { return base * this._lin(Settings.current.effectsVolume ?? 100); },

  _vibrate(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {}
  },

  // ---------- музыка меню: перезапуск при смене режима и после стопов ----------
  _ensureMusic(delayMs = 0) {
    const run = () => {
      const e = window.SoundsEngine; if (!e) { setTimeout(run, 120); return; }
      if (!e.loadedBuffers || !e.loadedBuffers['menu_theme']) { setTimeout(run, 100); return; }
      const mode = Settings.current.audioMode;
      // уже играет в актуальном режиме — ничего не делаем
      if (this._musicSource && this._musicMode === mode) return;
      // старый источник (другой режим / остаток после stopAll) — гасим
      if (this._musicSource) { try { e.stop(this._musicSource); } catch (x) {} this._musicSource = null; }
      const finalVol = this.getMusicVolume(1.0);
      try { e.setMasterVolume('music', 0); } catch (x) {}
      const src = e.play('menu_theme', {
        loop: true, type: 'music', dolby: false, loopEndOffset: 0.41, volume: finalVol
      });
      if (!src) { setTimeout(run, 150); return; }
      this._musicSource = src;
      this._musicMode = mode;
      e.currentMusicTrack = 'menu_theme';
      try { src.addEventListener('ended', () => { if (this._musicSource === src) this._musicSource = null; }); } catch (x) {}
      let vol = 0; const step = finalVol / 20;
      const fadeIn = setInterval(() => {
        vol += step;
        if (vol >= finalVol) { vol = finalVol; clearInterval(fadeIn); }
        try { e.setMasterVolume('music', vol); } catch (x) {}
      }, 50);
      if (window.WLogs) window.WLogs.info('menu', 'music-start',
        'музыка меню запущена, vol=' + finalVol.toFixed(3) + ', режим=' + mode,
        ["SoundsEngine.play('menu_theme', ...)", 'fadeIn setInterval']);
    };
    if (delayMs > 0) setTimeout(run, delayMs); else run();
  },

  start(mode = 'title') {
    if (mode !== 'title' && mode !== 'menu') mode = 'title';
    // ★ FIX: 'title' и 'menu' теперь ведут себя идентично — полная анимация титула.
    //   Параметр mode сохранён для API-совместимости (логирование).
    this.currentState = 'title';
    this.isTransitioning = false;
    this.currentScreen = 'main';
    this.duck = 1;
    this._titleReady = false;

    const container = document.getElementById('game-container');
    if (!container) throw new Error('game-container was not found');
    if (this.lightningTimeout) clearTimeout(this.lightningTimeout);

    const bg = (window.GameAssets && window.GameAssets.menu_bg) || MENU_BG;
    const lightning = (window.GameAssets && window.GameAssets.menu_lightning) || MENU_LIGHTNING;
    const logo = (window.GameAssets && window.GameAssets.menu_logo) || MENU_LOGO;

    container.innerHTML = `
      <section class="woland-menu" aria-label="Главное меню">
        <div class="woland-menu__bg-wrapper">
          <div class="woland-menu__bg" style="background-image: url('${bg}')"></div>
          <div class="woland-menu__lightning" style="background-image: url('${lightning}')"></div>
        </div>
        <div class="woland-menu__shade"></div>
        <div class="woland-menu__title-screen" style="pointer-events:none;">
          <div class="woland-menu__press-to-continue" style="opacity: 0;">Нажмите на экран!</div>
        </div>
        <div class="woland-menu__buttons-screen">
          <div class="woland-menu__content" id="menu-buttons-container"></div>
        </div>
        <div class="woland-menu__logo-container">
          <img class="woland-menu__logo" src="${logo}" alt="Woland's Mansion" onerror="this.style.display='none';">
        </div>
        <div class="woland-menu__bottom">
          <button class="btn-link" id="btn-title-screen" type="button" style="opacity: 0; pointer-events: none;">Титульный экран</button>
          <div class="woland-menu__footer" style="opacity: 0;">HTML Gaming 2026</div>
        </div>
      </section>
      <style>
        .woland-menu { position: absolute; inset: 0; overflow: hidden; background: #000; opacity: 0; transition: opacity 1.5s ease; }
        .woland-menu.active { opacity: 1; }
        .woland-menu__bg-wrapper { position: absolute; inset: 0; z-index: 0; transform: scale(1.50); transition: transform 1.8s cubic-bezier(0.25, 1, 0.5, 1); }
        .woland-menu.menu-mode .woland-menu__bg-wrapper { transform: scale(1.00); }
        .woland-menu__bg, .woland-menu__lightning { position: absolute; inset: 0; background-size: cover; background-position: center; }
        .woland-menu__lightning { opacity: 0; pointer-events: none; mix-blend-mode: screen; }
        .woland-menu__shade { position: absolute; inset: 0; z-index: 1; background: rgba(0,0,0,0.3); transition: background 1.5s ease; }
        .woland-menu.menu-mode .woland-menu__shade { background: rgba(0,0,0,0.7); }

        /* Контейнер логотипа: плавное перемещение без переворотов */
        .woland-menu__logo-container { position: absolute; top: 45%; left: 50%; transform: translate(-50%, -50%); z-index: 9999; display: flex; justify-content: center; pointer-events: none; width: 100%; transition: top 1.5s cubic-bezier(0.25,1,0.5,1), transform 1.5s cubic-bezier(0.25,1,0.5,1); }

        /* Логотип увеличен на 50% (+50% к исходным 210px / 32vh -> 315px / 48vh) и без переворотов (scale от центра) */
        .woland-menu__logo {
          width: min(97.5vw, 315px);
          max-height: 48vh;
          object-fit: contain;
          opacity: 0;
          transform: scale(0.85);
          transform-origin: center center;
          filter:
            drop-shadow(0 0 2px rgba(220, 242, 255, 0.95))
            drop-shadow(0 0 6px rgba(175, 222, 255, 0.85))
            drop-shadow(0 0 14px rgba(135, 202, 255, 0.65))
            drop-shadow(0 0 24px rgba(110, 185, 255, 0.35));
          transition: transform 1.5s cubic-bezier(0.25, 1, 0.5, 1), opacity 1.2s ease, filter 1.5s cubic-bezier(0.25, 1, 0.5, 1);
        }
        .woland-menu__logo.animate-in { opacity: 1; transform: scale(1); }

        /* При переходе в меню и обратно — только плавное движение и изменение размера без переворотов */
        .woland-menu.menu-mode .woland-menu__logo-container { top: 3vh; transform: translate(-50%, 0); }
        .woland-menu.menu-mode .woland-menu__logo {
          transform: scale(0.93);
          transform-origin: center center;
          filter:
            drop-shadow(0 0 2px rgba(220, 242, 255, 0.95))
            drop-shadow(0 0 6px rgba(175, 222, 255, 0.85))
            drop-shadow(0 0 14px rgba(135, 202, 255, 0.65))
            drop-shadow(0 0 24px rgba(110, 185, 255, 0.35));
        }

        .woland-menu__title-screen { position: absolute; inset: 0; z-index: 5; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 12vh; transition: opacity 0.6s ease, visibility 0.6s; }
        .woland-menu.menu-mode .woland-menu__title-screen { opacity: 0; visibility: hidden; pointer-events: none; }
        .woland-menu__press-to-continue { font-size: clamp(24px, 4.5vh, 48px); color: #ff3333; letter-spacing: 2px; text-shadow: 0 0 5px rgba(255,100,100,.8), 0 0 15px rgba(255,0,0,.5); transition: opacity 0.7s ease; font-weight: bold; }
        .woland-menu__press-to-continue.show { animation: pulse-text 3s infinite ease-in-out; }
        @keyframes pulse-text { 0%{opacity:0;}50%{opacity:1;}100%{opacity:0;} }
        .woland-menu__buttons-screen { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 1.5s ease, visibility 1.5s; }
        .woland-menu.menu-mode .woland-menu__buttons-screen { opacity: 1; visibility: visible; pointer-events: auto; }
        .woland-menu__content { display: flex; flex-direction: column; gap: clamp(10px, 2vh, 16px); width: 100%; max-width: 350px; margin-top: 24vh; position: relative; }
        .btn-folder { position: relative; background: linear-gradient(180deg, #4a1a20 0%, #2a0c10 40%, #110406 100%); border: 2px solid #b33333; color: #ffdddd; font-size: clamp(14px, 2.1vh, 18px); padding: clamp(10px, 1.5vh, 14px) 20px; cursor: pointer; transition: background 0.4s, border 0.4s, box-shadow 0.4s, transform 0.15s cubic-bezier(0.2,0.8,0.2,1), opacity 0.4s; text-align: center; box-shadow: 0 6px 20px rgba(0,0,0,.9), inset 0 2px 4px rgba(255,150,150,.3), inset 0 -2px 4px rgba(0,0,0,.8); letter-spacing: 2px; text-shadow: 0 1px 3px #000; clip-path: polygon(15px 0%, 100% 0%, calc(100% - 15px) 100%, 0% 100%); transform: scale(1); }
        .btn-folder::before { content: ''; position: absolute; top: -10px; left: 18px; width: 40%; height: 10px; background: #4a1a20; border: 2px solid #b33333; border-bottom: none; clip-path: polygon(6px 0%, 100% 0%, calc(100% - 6px) 100%, 0% 100%); box-shadow: inset 0 2px 2px rgba(255,150,150,.3); transition: background 0.4s, border 0.4s; }
        .btn-folder::after { content: ''; position: absolute; inset: 2px; border: 1px solid rgba(255,100,100,.2); clip-path: polygon(13px 0%, 100% 0%, calc(100% - 13px) 100%, 0% 100%); pointer-events: none; }
        .btn-folder:hover, .btn-folder.hovered { background: linear-gradient(180deg, #70252e 0%, #421218 40%, #1a0609 100%); border-color: #ff5555; color: #fff; box-shadow: 0 0 30px rgba(255,30,30,.6), inset 0 2px 6px rgba(255,200,200,.4); transform: scale(1.05); }
        .btn-folder:hover::before, .btn-folder.hovered::before { background: #70252e; border-color: #ff5555; }
        .btn-folder:active { transform: scale(0.96); box-shadow: 0 2px 10px rgba(0,0,0,.8), inset 0 2px 5px rgba(0,0,0,.5); }
        @keyframes drop-in { 0%{opacity:0;transform:translateY(-100px);}60%{opacity:1;transform:translateY(5px);}80%{transform:translateY(-2px);}100%{opacity:1;transform:translateY(0);} }
        @keyframes fall-down { 0%{opacity:1;transform:translateY(0);}100%{opacity:0;transform:translateY(100px);} }
        .woland-menu__bottom { position: absolute; bottom: 10px; left: 0; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 5px; z-index: 10; }
        .btn-link { background: transparent; border: none; color: #999; font-size: clamp(11px, 1.6vh, 13px); cursor: pointer; text-decoration: underline; text-underline-offset: 5px; margin-bottom: 5px; transition: color 0.3s, opacity 1s ease; letter-spacing: 1px; opacity: 0; }
        .btn-link:hover { color: #ff4d4d; }
        .woland-menu__footer { color: #666; font-size: 11px; letter-spacing: 1px; transition: opacity 1.5s ease; }
      </style>`;
    this.isMounted = true;

    const menuEl = container.querySelector('.woland-menu');
    const logoEl = container.querySelector('.woland-menu__logo');
    const backBtn = container.querySelector('#btn-title-screen');
    const pressText = container.querySelector('.woland-menu__press-to-continue');
    const footerEl = container.querySelector('.woland-menu__footer');
    const titleScreen = container.querySelector('.woland-menu__title-screen');

    if (window.WLogs) window.WLogs.info('menu', 'start',
      'меню отрисовано, mode=' + mode + ' (титул всегда)',
      ['container.innerHTML = ...', 'this.isMounted = true']);

    if (window.SoundsEngine) {
      window.SoundsEngine.init();
      // ★ музыка на 900мс — во время белой вспышки/анимации; сама следит за режимом ★
      this._ensureMusic(900);
    }

    // ---------- РЕЖИМ ТИТУЛА (единый для 'title' и 'menu') ----------
    menuEl.classList.add('active');
    footerEl.style.opacity = '1';
    setTimeout(() => { logoEl.classList.add('animate-in'); }, 1300);
    setTimeout(() => {
      pressText.style.opacity = '1';
      pressText.classList.add('show');
      titleScreen.style.pointerEvents = 'auto';
      this._titleReady = true;
      this._vibrate([45, 90, 45]);   // ★ двойная вибрация разблокировки сенсора ★
      if (window.WLogs) window.WLogs.info('menu', 'title-ready', 'титульный экран готов к клику',
        ["pressText.classList.add('show')", 'titleScreen.style.pointerEvents = auto', 'vibrate [45,90,45]']);
    }, 3500);

    const playThunder = () => {
      if (!window.SoundsEngine) return;
      const mainSound = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
      const mainPan = Math.random() * 2 - 1;
      const mainVol = Math.random() * 0.5 + 0.5;
      const finalVol = mainVol * this.getEffectsVolume(1.0) * (this.duck ?? 1);
      const isDolby = Settings.current.audioMode === 'dolby';
      window.SoundsEngine.play(mainSound, { type: 'effects', pan: mainPan, volume: finalVol, reverb: true, dolby: isDolby });
      if (Math.random() > 0.4) {
        setTimeout(() => {
          const echoSound = THUNDER_SOUNDS[Math.floor(Math.random() * THUNDER_SOUNDS.length)];
          const echoVol = finalVol * 0.4;
          window.SoundsEngine.play(echoSound, { type: 'effects', pan: mainPan > 0 ? -0.9 : 0.9, volume: echoVol, reverb: true, dolby: isDolby });
        }, Math.random() * 600 + 200);
      }
      if (window.WLogs) window.WLogs.info('menu', 'thunder', 'гром: ' + mainSound + ' vol=' + finalVol.toFixed(3), ['playThunder()', 'SoundsEngine.play(mainSound, ...)']);
    };

    const triggerLightning = () => {
      const lightningEl = container.querySelector('.woland-menu__lightning');
      if (!lightningEl) return;
      const flashSteps = [
        { opacity: 0.95, duration: 50 }, { opacity: 0.15, duration: 70 },
        { opacity: 0.80, duration: 40 }, { opacity: 0.30, duration: 100 },
        { opacity: 1.00, duration: 60 }, { opacity: 0.00, duration: 500 }
      ];
      playThunder();
      let currentStep = 0;
      const runFlash = () => {
        if (currentStep >= flashSteps.length) { lightningEl.style.opacity = '0'; return; }
        const stepData = flashSteps[currentStep];
        lightningEl.style.transition = `opacity ${stepData.duration / 1000}s ease`;
        lightningEl.style.opacity = stepData.opacity;
        currentStep++;
        setTimeout(runFlash, stepData.duration);
      };
      runFlash();
      if (window.WLogs) window.WLogs.info('menu', 'lightning', 'вспышка молнии', ['triggerLightning()', 'runFlash()']);
    };

    const scheduleLightning = () => {
      const delay = Math.random() * 9000 + 6000;
      this.lightningTimeout = setTimeout(() => { triggerLightning(); scheduleLightning(); }, delay);
    };
    scheduleLightning();

    this.renderScreen = (screenName, containerEl, animateIn = true) => {
      const config = this.buttonsConfig[screenName];
      const btnContainer = containerEl.querySelector('#menu-buttons-container');
      const oldButtons = btnContainer.querySelectorAll('.btn-folder');
      const hideOld = () => new Promise(resolve => {
        if (oldButtons.length === 0) return resolve();
        oldButtons.forEach((btn, index) => {
          btn.style.animation = 'none'; void btn.offsetWidth;
          const delay = (oldButtons.length - 1 - index) * 0.05;
          btn.style.animation = `fall-down 0.4s cubic-bezier(0.4, 0, 1, 1) ${delay}s forwards`;
          btn.style.pointerEvents = 'none';
        });
        setTimeout(resolve, 400 + (oldButtons.length * 50) + 50);
      });
      const renderNew = () => {
        btnContainer.innerHTML = '';
        config.forEach((btnInfo, index) => {
          const btn = document.createElement('button');
          btn.className = 'btn-folder'; btn.id = btnInfo.id;
          btn.innerHTML = `<span>${btnInfo.text}</span>`;
          btn.addEventListener('pointerenter', () => btn.classList.add('hovered'));
          btn.addEventListener('pointerleave', () => btn.classList.remove('hovered'));
          btn.addEventListener('pointerdown', () => { btn.classList.add('hovered'); this._vibrate(8); });
          btn.addEventListener('pointerup', () => btn.classList.remove('hovered'));
          btn.addEventListener('touchcancel', () => btn.classList.remove('hovered'));
          btnContainer.appendChild(btn);
          if (animateIn) {
            btn.style.opacity = '0';
            btn.style.animation = `drop-in 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) ${index * 0.1}s forwards`;
            btn.style.pointerEvents = 'none';
            setTimeout(() => { btn.style.pointerEvents = 'auto'; }, 500 + (index * 100));
          } else { btn.style.opacity = '1'; btn.style.pointerEvents = 'auto'; }
          btn.onclick = () => { if (this.isTransitioning) return; this.handleButtonClick(btnInfo, containerEl); };
        });
      };
      hideOld().then(() => {
        renderNew();
        this.currentScreen = screenName;
        if (window.WLogs) window.WLogs.info('menu', 'render-screen', 'экран: ' + screenName, ['renderScreen(screenName)', 'hideOld().then(renderNew)']);
      });
    };

    this.handleButtonClick = (btnInfo, containerEl) => {
      if (this.isTransitioning) return;
      this.isTransitioning = true;
      this._vibrate(10);
      if (window.WLogs) window.WLogs.info('menu', 'button-click', 'кнопка: ' + btnInfo.id + ' → ' + btnInfo.action, ['handleButtonClick(btnInfo)', 'this.isTransitioning = true']);

      const isModuleAction = btnInfo.action === 'start-story' || btnInfo.action === 'start-endless' ||
                             btnInfo.action === 'module-settings' || btnInfo.action === 'module-about';
      if (window.SoundsEngine && btnInfo.sound && !isModuleAction) {
        window.SoundsEngine.play(btnInfo.sound, {
          type: 'effects', dolby: false, volume: this.getEffectsVolume(1.0) * (this.duck ?? 1)
        });
      }

      if (btnInfo.action === 'goto-mode') { this.renderScreen('mode', containerEl); this.isTransitioning = false; }
      else if (btnInfo.action === 'goto-type') { this.gameMode = btnInfo.mode; this.renderScreen('type', containerEl); this.isTransitioning = false; }
      else if (btnInfo.action === 'back-main') { this.renderScreen('main', containerEl); this.isTransitioning = false; }
      else if (btnInfo.action === 'back-mode') { this.renderScreen('mode', containerEl); this.isTransitioning = false; }
      else {
        if (window.SoundsEngine && isModuleAction) {
          window.SoundsEngine.play('transition', {
            type: 'effects', dolby: false, volume: this.getEffectsVolume(1.0) * (this.duck ?? 1), tailFade: 1.5
          });
        }
        if (window.SoundsEngine) {
          const mFrom = window.SoundsEngine.volumes.music || this.getMusicVolume(1.0);
          const eFrom = window.SoundsEngine.volumes.effects || this.getEffectsVolume(1.0);
          let k = 0;
          const fadeOut = setInterval(() => {
            k = Math.min(1, k + 1 / 14);
            const e = 1 - Math.pow(1 - k, 3);
            window.SoundsEngine.setMasterVolume('music', mFrom + (0 - mFrom) * e);
            window.SoundsEngine.setMasterVolume('effects', eFrom + (0 - eFrom) * e);
            if (k >= 1) clearInterval(fadeOut);
          }, 50);
        }
        const mEl = containerEl.querySelector('.woland-menu');
        mEl.style.transition = 'opacity 1.5s ease';
        mEl.style.opacity = '0';
        setTimeout(async () => {
          if (window.SoundsEngine) window.SoundsEngine.stopAll();
          this._musicSource = null;   // ★ следующий вход в меню перезапустит музыку ★
          this._musicMode = null;
          let mod = null;
          const modFile = (btnInfo.action === 'start-story' ? 'select.js'
            : btnInfo.action === 'start-endless' ? 'endless.js'
            : btnInfo.action === 'module-settings' ? 'settings.js'
            : btnInfo.action === 'module-about' ? 'about.js'
            : btnInfo.action + '.js');
          try {
            if (btnInfo.action === 'start-story') {
              mod = await import('./select.js');
              if (this.gameMode === 'two') { if (mod && mod.Select) mod.Select.start('two_players'); }
              else { if (mod && mod.Select) mod.Select.start('one_player'); }
            }
            else if (btnInfo.action === 'start-endless') {
              mod = await import('./endless.js');
              if (this.gameMode === 'two') { if (mod && mod.Endless) mod.Endless.start('two_players_endless'); }
              else { if (mod && mod.Endless) mod.Endless.start('one_player_endless'); }
            }
            else if (btnInfo.action === 'module-settings') {
              mod = await import('./settings.js');
              if (mod && mod.SettingsMenu) mod.SettingsMenu.start();
            }
            else if (btnInfo.action === 'module-about') {
              mod = await import('./about.js');
              if (mod && mod.About) mod.About.start();
            }
            if (window.WLogs) window.WLogs.info('menu', 'module-transition', 'переход в модуль: ' + btnInfo.action, ["import('./" + modFile + "')", 'mod.Start(...)']);
          } catch (e) {
            // ★ НЕСУЩЕСТВУЮЩИЙ БЛОК: экран Error.js, меню НЕ восстанавливаем ★
            if (window.WLogs) window.WLogs.error('menu', 'module-missing', 'блок не найден: ' + modFile, ["import('./" + modFile + "')"], e);
            this.isTransitioning = false;
            if (window.WError?.blockLoad) WError.blockLoad(modFile, e);
            else if (window.WError?.runtime) WError.runtime('missing module: ' + modFile, e);
            else console.error('missing module:', modFile, e);
          }
        }, 1500);
      }
    };

    const goToMenu = () => {
      if (!this._titleReady) return;                 // ★ титул нельзя прервать до готовности ★
      if (this.isTransitioning || this.currentState === 'menu') return;
      this.isTransitioning = true;
      this.currentState = 'menu';                    // ★ FIX: корректно переключаем состояние
      this.duck = 0.5;
      menuEl.classList.add('menu-mode', 'dark-shade');
      if (window.SoundsEngine) window.SoundsEngine.play('transition', {
        type: 'effects', dolby: false, volume: this.getEffectsVolume(1.0) * (this.duck ?? 1)
      });
      if (window.SoundsEngine) {
        const mFrom = window.SoundsEngine.volumes.music || this.getMusicVolume(1.0);
        const mTo = this.getMusicVolume(1.0) * 0.5;
        const eFrom = window.SoundsEngine.volumes.effects || this.getEffectsVolume(1.0);
        const eTo = this.getEffectsVolume(1.0) * 0.5;
        let k = 0;
        const fadeOut = setInterval(() => {
          k = Math.min(1, k + 1 / 14);
          const e = 1 - Math.pow(1 - k, 3);
          window.SoundsEngine.setMasterVolume('music', mFrom + (mTo - mFrom) * e);
          window.SoundsEngine.setMasterVolume('effects', eFrom + (eTo - eFrom) * e);
          if (k >= 1) clearInterval(fadeOut);
        }, 50);
      }
      setTimeout(() => { this.renderScreen('main', container, true); }, 100);
      setTimeout(() => {
        backBtn.style.transition = 'opacity 1s ease';
        backBtn.style.opacity = '1';
        backBtn.style.pointerEvents = 'auto';
        this.isTransitioning = false;
        if (window.WLogs) window.WLogs.info('menu', 'go-to-menu', 'переход в главное меню, duck=0.5', ['goToMenu()', 'this.currentState = menu', 'this.duck = 0.5']);
      }, 1500);
    };
    container.querySelector('.woland-menu__title-screen').onclick = () => goToMenu();

    if (backBtn) {
      backBtn.onclick = () => {
        if (this.isTransitioning) return;
        this.isTransitioning = true;
        this.currentState = 'title';                 // ★ возврат к титулу — снова title
        this.duck = 1;
        this._vibrate(8);
        if (window.SoundsEngine) window.SoundsEngine.play('btn_back', {
          type: 'effects', dolby: false, volume: this.getEffectsVolume(1.0) * (this.duck ?? 1)
        });
        backBtn.style.opacity = '0';
        backBtn.style.pointerEvents = 'none';
        this.currentScreen = 'main';
        const btnContainer = container.querySelector('#menu-buttons-container');
        btnContainer.innerHTML = '';
        menuEl.classList.remove('menu-mode', 'dark-shade');
        this._titleReady = false;
        titleScreen.style.pointerEvents = 'none';
        pressText.classList.remove('show');
        pressText.style.opacity = '0';
        logoEl.classList.remove('animate-in');
        if (window.SoundsEngine) {
          const mFrom = window.SoundsEngine.volumes.music || this.getMusicVolume(1.0) * 0.5;
          const mTo = this.getMusicVolume(1.0);
          const eFrom = window.SoundsEngine.volumes.effects || this.getEffectsVolume(1.0) * 0.5;
          const eTo = this.getEffectsVolume(1.0);
          let k = 0;
          const fadeIn = setInterval(() => {
            k = Math.min(1, k + 1 / 14);
            const e = 1 - Math.pow(1 - k, 3);
            window.SoundsEngine.setMasterVolume('music', mFrom + (mTo - mFrom) * e);
            window.SoundsEngine.setMasterVolume('effects', eFrom + (eTo - eFrom) * e);
            if (k >= 1) clearInterval(fadeIn);
          }, 50);
        }
        setTimeout(() => { logoEl.classList.add('animate-in'); }, 400);
        setTimeout(() => {
          pressText.style.opacity = '1';
          pressText.classList.add('show');
          titleScreen.style.pointerEvents = 'auto';
          this._titleReady = true;
          this._vibrate([45, 90, 45]);
        }, 2600);
        setTimeout(() => { this.isTransitioning = false; }, 1000);
        if (window.WLogs) window.WLogs.info('menu', 'back-to-title', 'возврат на титульный экран, duck=1', ['backBtn.onclick', 'this.duck = 1']);
      };
    }
  }
};
