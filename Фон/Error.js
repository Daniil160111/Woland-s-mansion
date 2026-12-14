// Фон/Error.js
// ============================================================================
// Woland's Mansion — Экран ошибки. СТИЛЬ NINTENDO GAMECUBE (1:1).
// ----------------------------------------------------------------------------
// • Чёрный фон во весь экран.
// • Панель 60% ширины экрана, не касается краёв (padding 4vh 4vw).
// • Горизонтальный градиент красный→пурпурный (90deg) — как в референсе.
// • Картинка названия игры (Название.jpg) вместо куба GameCube — вылезает
//   СВЕРХУ панели (~42% высоты скрыто под ней).
// • Надпись «Woland's Mansion» НЕ выводится (картинка уже содержит имя).
// • Кнопки «Скачать логи» / «Перезапуск» — ПОД панелью (на месте надписи
//   NINTENDO GAMECUBE в референсе).
// • API без изменений: WError.blockLoad / runtime / network / show / hide / init.
// ============================================================================

const LOGO_FALLBACK = './Текстуры/Меню/Название.jpg';

const CSS = `
.werr-root{position:fixed;inset:0;z-index:99999;background:#000;
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  padding:4vh 4vw;box-sizing:border-box;
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
  -webkit-font-smoothing:antialiased;overflow:hidden;}

/* Логотип (название игры): лежит ПОД панелью, вылезает сверху.
   margin-bottom подгоняется JS по фактической высоте (~-42%). */
.werr-logo{position:relative;z-index:1;display:block;
  width:auto;height:auto;
  max-width:min(52%,480px);max-height:42vh;
  object-fit:contain;
  user-select:none;pointer-events:none;
  margin:0 auto;
  filter:drop-shadow(0 0 24px rgba(140,90,230,.55))
         drop-shadow(0 8px 30px rgba(0,0,0,.85));}

/* Панель ошибки: 60% ширины, горизонтальный градиент как GameCube. */
.werr-panel{position:relative;z-index:2;width:min(60%,900px);
  max-height:56vh;overflow:auto;box-sizing:border-box;
  text-align:center;color:#fff;
  background:linear-gradient(90deg,
    rgba(236,8,26,.93) 0%,
    rgba(214,8,88,.92) 42%,
    rgba(166,10,202,.94) 100%);
  -webkit-backdrop-filter:blur(2px) saturate(1.15);
  backdrop-filter:blur(2px) saturate(1.15);
  border:2px solid rgba(226,220,255,.88);
  border-radius:4px;
  box-shadow:0 0 0 1px rgba(0,0,0,.55),
             0 24px 70px rgba(0,0,0,.75),
             inset 0 1px 0 rgba(255,255,255,.28);
  padding:clamp(16px,3.2vh,32px) clamp(20px,3.6vw,44px);
  display:flex;flex-direction:column;align-items:center;
  gap:clamp(10px,2vh,18px);}
.werr-panel::-webkit-scrollbar{width:6px;}
.werr-panel::-webkit-scrollbar-thumb{background:rgba(255,255,255,.35);border-radius:3px;}

/* Заголовок «Произошла ошибка.» — как «An error has occurred.» */
.werr-l1{font-size:clamp(18px,3.4vh,30px);font-weight:800;letter-spacing:.6px;
  text-shadow:0 2px 10px rgba(70,0,40,.5);line-height:1.2;}

/* Детали/сообщение */
.werr-l2{font-size:clamp(13px,2.4vh,19px);font-weight:700;letter-spacing:.2px;
  line-height:1.45;word-break:break-word;max-width:100%;
  text-shadow:0 2px 8px rgba(70,0,40,.45);}

/* Подсказка «Проверьте подключение...» */
.werr-hint{font-size:clamp(12px,2.2vh,17px);font-weight:700;letter-spacing:.4px;
  opacity:.96;text-shadow:0 2px 8px rgba(70,0,40,.45);}

/* Кнопки — ПОД панелью (позиция NINTENDO GAMECUBE в референсе). */
.werr-actions{position:relative;z-index:3;display:flex;
  gap:clamp(12px,2.4vw,24px);margin-top:clamp(16px,3.6vh,32px);
  flex-wrap:wrap;justify-content:center;}

.werr-btn{cursor:pointer;font-family:inherit;font-weight:800;letter-spacing:2.4px;
  text-transform:uppercase;font-size:clamp(11px,2vh,16px);
  padding:clamp(9px,1.8vh,13px) clamp(20px,3.2vw,38px);
  border-radius:6px;
  transition:transform .18s cubic-bezier(.22,.9,.24,1),filter .18s ease,box-shadow .18s ease;}
.werr-btn:active{transform:scale(.94);filter:brightness(1.15);}
.werr-btn:disabled{opacity:.5;cursor:default;}

.werr-btn--logs{background:linear-gradient(180deg,#e0409a,#b3146f);
  border:2px solid #ffd7ec;color:#fff;
  box-shadow:0 8px 26px rgba(224,64,154,.35),
             inset 0 1px 0 rgba(255,255,255,.42);}
.werr-btn--restart{background:#fff;border:2px solid #fff;color:#c8003c;
  box-shadow:0 8px 26px rgba(255,255,255,.22),
             inset 0 -2px 0 rgba(0,0,0,.14);}

/* Узкие экраны */
@media (max-width:560px){
  .werr-panel{width:84%;}
  .werr-logo{max-width:66%;}
}
@media (prefers-reduced-motion:reduce){
  .werr-btn{transition:none;}
}
`;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const errMessage = e => {
  if (!e) return '';
  const m = (e && (e.message || e.reason || e)) || '';
  return String(m).trim();
};
const mk = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

let root = null;
let styleInjected = false;

function ensureStyle() {
  if (styleInjected || document.getElementById('werr-style')) { styleInjected = true; return; }
  document.head.appendChild(mk(`<style id="werr-style">${CSS}</style>`));
  styleInjected = true;
}

function hide() {
  if (root) { root.remove(); root = null; }
}

function show(opts = {}) {
  const {
    lines = [],
    hint = 'Проверьте подключение и попробуйте перезапустить игру.',
    logMsg = '',
    logErr = null
  } = opts;

  ensureStyle();
  hide();

  const logoUrl = (window.GameAssets && window.GameAssets.menu_logo) || LOGO_FALLBACK;

  root = mk(`
    <div class="werr-root" role="alertdialog" aria-modal="true" aria-label="Ошибка">
      <img class="werr-logo" src="${esc(logoUrl)}" alt="" draggable="false">
      <div class="werr-panel">
        <div class="werr-l1">Произошла ошибка.</div>
        ${lines.filter(Boolean).map(l => `<div class="werr-l2">${esc(l)}</div>`).join('')}
        <div class="werr-hint">${esc(hint)}</div>
      </div>
      <div class="werr-actions">
        <button class="werr-btn werr-btn--logs" type="button">Скачать логи</button>
        <button class="werr-btn werr-btn--restart" type="button">Перезапуск</button>
      </div>
    </div>`);

  document.body.appendChild(root);

  // ★ картинка названия: прячем нижнюю часть ПОД панель (вылезает сверху) ★
  const img = root.querySelector('.werr-logo');
  const place = () => {
    const h = img.getBoundingClientRect().height;
    if (h > 4) img.style.marginBottom = '-' + Math.round(h * 0.42) + 'px';
  };
  if (img.complete && img.naturalWidth) place();
  else img.onload = place;
  img.onerror = () => { img.style.display = 'none'; };   // нет картинки — просто панель

  const logsBtn = root.querySelector('.werr-btn--logs');
  logsBtn.onclick = async () => {
    try {
      if (window.WLogs?.saveAsAsync) { await window.WLogs.saveAsAsync({}, 'wm.errors.txt'); return; }
      if (window.WLogs?.queryAsync) {
        const rows = await window.WLogs.queryAsync({});
        const txt = rows.map(r => `[${r.ts || r.time || ''}][${r.block || ''}][${r.level || ''}] ${r.msg || r.message || ''}`).join('\n');
        const blob = new Blob([txt], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'wm.errors.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        return;
      }
    } catch (e) {}
    logsBtn.textContent = 'Логи недоступны';
    logsBtn.disabled = true;
  };

  root.querySelector('.werr-btn--restart').onclick = () => { location.reload(); };

  try { window.WLogs?.error?.('error-ui', logMsg || 'показан экран ошибки', ['WError.show()'], logErr); } catch (e) {}
}

export const WError = {
  init() { ensureStyle(); },
  show,
  hide,
  blockLoad(name, err) {
    show({
      lines: ['Не удалось загрузить блок: ' + name, errMessage(err)],
      logMsg: 'блок не загрузился: ' + name,
      logErr: err
    });
  },
  runtime(msg, err) {
    show({
      lines: [msg, errMessage(err)],
      logMsg: 'runtime: ' + msg,
      logErr: err
    });
  },
  network(url, err) {
    show({
      lines: ['Сеть: не удалось загрузить ' + url, errMessage(err)],
      hint: 'Проверьте подключение к сети и попробуйте перезапустить игру.',
      logMsg: 'network: ' + url,
      logErr: err
    });
  }
};

window.WError = WError;
