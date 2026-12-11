// Фон/Error.js
// ============================================================================
// Woland's Mansion — Экран ошибки. СТИЛЬ NINTENDO GAMECUBE (1:1).
// ----------------------------------------------------------------------------
// • Блок ПОЛНОСТЬЮ САМОСТОЯТЕЛЬНЫЙ: нет импортов; свой <style> инжектится
//   один раз; опционально читает window.WLogs / window.GameAssets.
// • Вид по референсу GameCube:
//    – чёрный фон во весь экран;
//    – КАРТИНКА НАЗВАНИЯ ИГРЫ вместо куба: за панелью, вылезает сверху
//      (~42% высоты скрыто под панелью, как логотип GameCube);
//    – надпись «Woland's Mansion» УБРАНА (картинка названия уже есть);
//    – куб УБРАН;
//    – панель: градиент красный→пурпурный, полупрозрачная (логотип слегка
//      просвечивает, как в референсе), тонкая светлая рамка, 60% ширины
//      экрана, не касается краёв (padding 4vh/4vw + max-height 66vh);
//    – текст белый, жирный, по центру: «Произошла ошибка.» + детали +
//      «Проверьте подключение и попробуйте перезапустить игру.»;
//    – кнопки «Скачать логи» / «Перезапуск» — ПОД панелью (на месте
//      слов-логотипа GameCube).
// • API (совместим со всеми вызовами): WError.blockLoad(name, err),
//   WError.runtime(msg, err), WError.network(url, err), WError.show(opts),
//   WError.hide(), WError.init().
// ============================================================================

const LOGO_FALLBACK = './Текстуры/Меню/Название.jpg';

const CSS = `
.werr-root{position:fixed;inset:0;z-index:99999;background:#000;
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  padding:4vh 4vw;box-sizing:border-box;
  font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,'WolandFont',sans-serif;
  -webkit-font-smoothing:antialiased;}
.werr-logo{position:relative;z-index:1;width:min(46%,420px);height:auto;
  user-select:none;pointer-events:none;margin-bottom:-30px;
  filter:drop-shadow(0 0 26px rgba(140,90,230,.55)) drop-shadow(0 6px 30px rgba(0,0,0,.8));}
.werr-panel{position:relative;z-index:2;width:60%;max-width:860px;max-height:66vh;
  overflow:auto;box-sizing:border-box;text-align:center;color:#fff;
  background:linear-gradient(115deg,rgba(232,0,16,.90),rgba(206,0,104,.88) 48%,rgba(176,0,206,.90));
  -webkit-backdrop-filter:blur(3px) saturate(1.25);backdrop-filter:blur(3px) saturate(1.25);
  border:3px solid #d9c9f2;border-radius:6px;
  box-shadow:0 0 0 1px rgba(0,0,0,.65),0 22px 70px rgba(0,0,0,.75),inset 0 1px 0 rgba(255,255,255,.25);
  padding:clamp(14px,3.4vh,30px) clamp(16px,3vw,40px);
  display:flex;flex-direction:column;align-items:center;gap:clamp(8px,1.8vh,16px);}
.werr-panel::-webkit-scrollbar{width:6px;}
.werr-panel::-webkit-scrollbar-thumb{background:rgba(255,255,255,.35);border-radius:3px;}
.werr-l1{font-size:clamp(17px,3.6vh,30px);font-weight:800;letter-spacing:1px;
  text-shadow:0 2px 8px rgba(80,0,40,.45);}
.werr-l2{font-size:clamp(12px,2.5vh,20px);font-weight:700;letter-spacing:.4px;
  line-height:1.45;word-break:break-word;max-width:100%;
  text-shadow:0 2px 6px rgba(80,0,40,.4);}
.werr-hint{font-size:clamp(11px,2.2vh,18px);font-weight:700;letter-spacing:.6px;
  opacity:.95;text-shadow:0 2px 6px rgba(80,0,40,.4);}
.werr-actions{position:relative;z-index:3;display:flex;gap:clamp(10px,2vw,22px);
  margin-top:clamp(12px,3vh,26px);flex-wrap:wrap;justify-content:center;}
.werr-btn{cursor:pointer;font-family:inherit;font-weight:800;letter-spacing:2px;
  text-transform:uppercase;font-size:clamp(11px,2.2vh,17px);
  padding:clamp(8px,1.8vh,14px) clamp(18px,3vw,36px);border-radius:6px;
  transition:transform .18s cubic-bezier(.22,.9,.24,1),filter .18s ease,box-shadow .18s ease;}
.werr-btn:active{transform:scale(.94);filter:brightness(1.15);}
.werr-btn:disabled{opacity:.5;cursor:default;}
.werr-btn--logs{background:linear-gradient(180deg,#e0409a,#b3146f);
  border:2px solid #ffd7ec;color:#fff;
  box-shadow:0 8px 26px rgba(224,64,154,.35),inset 0 1px 0 rgba(255,255,255,.4);}
.werr-btn--restart{background:#fff;border:2px solid #fff;color:#d40048;
  box-shadow:0 8px 26px rgba(255,255,255,.22),inset 0 -2px 0 rgba(0,0,0,.12);}
@media (max-width:560px){.werr-panel{width:80%;}.werr-logo{width:62%;}}
@media (prefers-reduced-motion:reduce){.werr-btn{transition:none;}}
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
