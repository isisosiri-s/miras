// ===== Gazna 1.3 redesign layer: icons, strings, menu drawer, hints, font guard, column-filter list =====
Object.assign(IC, {
  backup: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg>',
  up: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>',
  down: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5.5 12.5L12 19l6.5-6.5"/></svg>',
  recent: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>',
  funnel: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18l-7 8.5V19l-4 2v-8.5z"/></svg>',
  moon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.500z"/></svg>',
  sun: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/></svg>',
  prev: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  help: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.500"/><path d="M9.500 9.500a2.600 2.600 0 1 1 3.800 2.300c-.9.5-1.300 1-1.300 2M12 17.200v.1"/></svg>',
  all: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M19 19v2H6"/></svg>',
});
{
  const S = {
    ru: { chg_mixed: 'Выбраны разные виды: изменить можно только вид', chg_fill_title: 'Поле уже заполнено', chg_fill_text: 'В {a} из {n} записей поле «{col}» уже заполнено. Новое значение: «{v}».', chg_replace: 'Заменить', chg_add: 'Добавить рядом', chg_skip: 'Пропустить', sel_to_rep: 'В отчёт', rep_to_title: 'В отчёт: записей {n}', rep_to_folder: 'Папка', rep_to_none: 'Нет отчётов', rep_to_none_text: 'Сначала создайте в «Отчётах» папку года и месяц.', search_ph: 'Поиск', menu_btn: 'Меню', nav_backup: 'Резервная копия', nav_all: 'Все записи', flt_title: 'Фильтры колонок', flt_reset: 'Сбросить всё', set_scan: 'Скан', set_scan_sub: 'Галочка в карточке, колонка в списке и в Excel',
      set_scanui: 'Фильтры и счётчик сканирования', set_scanui_sub: 'Блоки «Есть скан / Нет скана» и счётчик в списке', set_rest: 'Реставрация', set_restui_sub: 'Блоки «Реставрирован / Не реставрирован» и счётчик в списке',
      set_g_look: 'Внешний вид', set_g_list: 'Список', set_g_sec: 'Безопасность', set_g_data: 'Данные', set_g_about: 'О приложении',
      st_scanned_lbl: 'со сканом', trash_restore_all: 'Восстановить все', sel_edit: 'Изменить', card_prev: 'Предыдущая запись', card_next: 'Следующая запись', trash_sel: 'Выбрано: {n}', theme_switch: 'Сменить тему' },
    tk: { chg_mixed: 'Dürli görnüşler saýlanan: diňe görnüşi üýtgedip bolýar', chg_fill_title: 'Meýdan eýýäm doldurylan', chg_fill_text: 'Saýlanan {n} ýazgynyň {a}-da «{col}» meýdany eýýäm doldurylan. Täze mazmun: «{v}».', chg_replace: 'Çalyş', chg_add: 'Ýanyna goş', chg_skip: 'Geç', sel_to_rep: 'Hasabata', rep_to_title: 'Hasabata: {n} ýazgy', rep_to_folder: 'Bukja', rep_to_none: 'Hasabat ýok', rep_to_none_text: 'Ilki «Hasabatlar» bölüminde ýyl bukjasyny we aýy dörediň.', search_ph: 'Gözleg', menu_btn: 'Menýu', nav_backup: 'Ätiýaçlyk nusga', nav_all: 'Ähli ýazgylar', flt_title: 'Sütün süzgüçleri', flt_reset: 'Hemmesini arassala', set_scan: 'Skan', set_scan_sub: 'Kartoçkada bellik, sanawda we Excel-de sütün',
      set_scanui: 'Skan: süzgüçler we sanawy', set_scanui_sub: 'Sanawda «Skan bar / Skan ýok» bloklary we sanawy', set_rest: 'Rejeleme', set_restui: 'Rejeleme: süzgüçler we sanawy', set_restui_sub: 'Sanawda «Rejelenen / Rejelenmedik» bloklary we sanawy',
      set_g_look: 'Daşky görnüş', set_g_list: 'Sanaw', set_g_sec: 'Howpsuzlyk', set_g_data: 'Maglumatlar', set_g_about: 'Programma barada',
      st_scanned_lbl: 'skanly', trash_restore_all: 'Hemmesini dikelt', sel_edit: 'Üýtget', card_prev: 'Öňki ýazgy', card_next: 'Indiki ýazgy', trash_sel: 'Saýlanan: {n}', theme_switch: 'Temany üýtget' },
    en: { chg_mixed: 'Different kinds selected: only the kind can be changed', chg_fill_title: 'Field already filled', chg_fill_text: 'In {a} of {n} records the “{col}” field is already filled. New value: “{v}”.', chg_replace: 'Replace', chg_add: 'Add next to it', chg_skip: 'Skip', sel_to_rep: 'To report', rep_to_title: 'To report: {n} records', rep_to_folder: 'Folder', rep_to_none: 'No reports', rep_to_none_text: 'First create a year folder and a month in Reports.', search_ph: 'Search', menu_btn: 'Menu', nav_backup: 'Backup', nav_all: 'All records', flt_title: 'Column filters', flt_reset: 'Reset all', set_scan: 'Scan', set_scan_sub: 'Checkbox in the record, column in the list and Excel',
      set_scanui: 'Scan filters and counter', set_scanui_sub: '“Scanned / Not scanned” blocks and a counter in the list', set_rest: 'Restoration', set_restui_sub: '“Restored / Not restored” blocks and a counter in the list',
      set_g_look: 'Appearance', set_g_list: 'List', set_g_sec: 'Security', set_g_data: 'Data', set_g_about: 'About',
      st_scanned_lbl: 'scanned', trash_restore_all: 'Restore all', sel_edit: 'Edit', card_prev: 'Previous record', card_next: 'Next record', trash_sel: 'Selected: {n}', theme_switch: 'Switch theme' },
  };
  for (const l in S) Object.assign(I18N[l], S[l]);
}

// ---- burger menu: a drawer from the left (opens only by tapping ☰: no edge swipe, it would fight Android's back gesture) ----
async function openMenu(warm) {
  if ($('.drawer')) return;
  const items = [['books', 'nav_books', 'all'], ...(H.repOn !== false ? [['reports', 'nav_reports', 'report']] : []), ['stats', 'nav_stats', 'stats'], ['ie', 'nav_import', 'imp'], ['trash', 'nav_trash', 'trashn'], ['settings', 'nav_settings', 'gear']];
  const wrap = document.createElement('div'); wrap.className = 'drawerwrap';
  wrap.innerHTML = `<div class="dscrim"></div><aside class="drawer" role="dialog" aria-label="${esc(t('menu_btn'))}">
    <div class="dhead"><img src="icon.svg" alt="" width="44" height="44"><b>Gazna</b><button class="themebtn" id="dTheme" aria-label="${esc(t('theme_switch'))}">${H.theme === 'dark' ? IC.sun : IC.moon}</button></div>
    <nav class="ditems">${items.map(([k, lab, ic], ix) => `<button class="ditem${UI.route === k ? ' on' : ''}" data-go="${k}" style="--i:${ix}">${IC[ic]}<span>${esc(t(lab))}</span></button>`).join('')}
    ${Auth.hasPin() ? `<button class="ditem lock" data-go="__lock" style="--i:${items.length}">${IC.lock(20)}<span>${esc(t('nav_lock'))}</span></button>` : ''}</nav></aside>`;
  document.body.appendChild(wrap);
  if (warm === 'warm') { wrap.style.cssText = 'visibility:hidden;pointer-events:none'; void wrap.offsetHeight; wrap.remove(); return; } // pre-warm: first real open has no style/layout cold start
  const goT = setTimeout(() => wrap.classList.add('go'), animLevel() >= 2 ? 210 : 0);
  let closed = false; const layer = { onBack: () => { shut(true); return true; } };
  const shut = fromBack => {
    if (closed) return Promise.resolve(); closed = true; clearTimeout(goT);
    const gone = window.natClose ? natClose(wrap) : null; // Android moves it (promise: the menu is out of the page)
    if (!gone) { wrap.classList.add('go', 'out'); setTimeout(() => wrap.remove(), animLevel() >= 2 ? 200 : 0); }
    if (!fromBack) { const d = dropLayer(layer); return gone ? Promise.all([d, gone]) : d; }
    const i = UI.layers.indexOf(layer); if (i >= 0) UI.layers.splice(i, 1); return gone || Promise.resolve();
  };
  pushLayer(layer);
  $('.dscrim', wrap).onclick = () => shut();
  $('#dTheme', wrap).onclick = async () => {
    await window.switchTheme(H.theme === 'dark' ? 'light' : 'dark'); const tb = $('#dTheme', wrap); if (tb) tb.innerHTML = H.theme === 'dark' ? IC.sun : IC.moon;
  };
  $$('[data-go]', wrap).forEach(b => b.onclick = async () => {
    const k = b.dataset.go; await shut();
    if (k === '__lock') doLock(); else if (k === 'books') { if (UI.route !== 'books') goRoute('books'); } else goRoute(k);
  });
  // swipe the drawer to the left to close it
  const dr = $('.drawer', wrap); let sx = null, dx = 0;
  dr.addEventListener('touchstart', e => { sx = e.touches[0].clientX; dx = 0; }, { passive: true });
  dr.addEventListener('touchmove', e => { if (sx === null) return; dx = Math.min(0, e.touches[0].clientX - sx); dr.style.transition = 'none'; dr.style.transform = `translateX(${dx}px)`; }, { passive: true });
  dr.addEventListener('touchend', () => { if (sx === null) return; sx = null; dr.style.transition = ''; if (dx < -70) shut(); else dr.style.transform = ''; }, { passive: true });
}

(function () { const w = () => { try { if (!document.querySelector('.drawer') && !UI.layers.length) openMenu('warm'); setTimeout(() => { try { invMap(); } catch (e) {} }, 400); setTimeout(() => { try { if (Native.isApp) Native.bioAvailable().then(v => { UI._bio = !!v; }); } catch (e) {} }, 1200); setTimeout(() => { try { nameMap(); } catch (e) {} }, 900); /* two small tasks instead of one longer one */ } catch (e) {} }; window.addEventListener('load', () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(w, { timeout: 4000 }) : w()), 1500)); })();

// ---- funnel chip in the search field: the list of active column filters ----
async function colFilterList() {
  const cf = UI.colf || {}, rows = Object.keys(cf).map(k => { const c = colDef(k); return c ? `<div class="fltrow"><b>${esc(colName(c))}</b><span>${esc(cf[k].map(v => v || t('empty_val')).join(', '))}</span></div>` : ''; }).join('');
  const r = await ask({ title: t('flt_title'), html: `<div class="fltlist">${rows}</div>`, buttons: [{ label: t('close'), v: null, cls: 'b2' }, { label: t('flt_reset'), v: 'reset', cls: 'bad' }] });
  if (r === 'reset') { UI.colf = {}; renderChips(); refreshList(); }
}

// ---- very narrow screen (split screen, small phones): a large font would not fit, so the whole app shows the small one; the setting itself stays ----
(function () {
  const guard = () => { const de = document.documentElement; if (H && H.font === 'l' && window.innerWidth < 340) de.dataset.font = 's'; else if (H && H.font) de.dataset.font = H.font; };
  const orig = applyPrefs; applyPrefs = function () { orig.apply(this, arguments); guard(); };
  window.addEventListener('resize', guard); guard();
})();

// ---- remember where the person was (screen, search, filters, scroll) and put them back after the PIN, also after the app was closed completely ----
(function () {
  const KEY = 'gazna.ui'; let last = '', lastScroll = 0;
  // with a PIN the search text and column filters (they hold archive data) are never written in plain text
  const snap = () => {
    const tw = $('#tw'); if (tw && UI.route === 'books') lastScroll = tw.scrollTop;
    const pin = Auth.hasPin(), tabs = {};
    if (UI.tabs) for (const k in UI.tabs) tabs[k] = { filter: UI.tabs[k].filter, scroll: UI.tabs[k].scroll || 0 };
    if (UI.route === 'books' && UI.tab != null) tabs[UI.tab] = { filter: UI.filter || 'all', scroll: lastScroll };
    return { ts: Date.now(), route: UI.route, tab: UI.tab, tabs, q: pin ? '' : (UI.q || ''), filter: UI.filter || 'all', colf: pin ? {} : (UI.colf || {}), rep: UI.rep ? Object.assign({}, UI.rep, { sel: null, selOff: null, gq: pin ? '' : UI.rep.gq, pick: null }) : null, scroll: lastScroll };
  };
  const save = () => { if (typeof DB === 'undefined' || !DB.unlocked) return; try { const s = JSON.stringify(snap()); if (s !== last) { last = s; localStorage.setItem(KEY, s); } } catch (_) { } };
  window.loadSavedUi = function () {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o || Date.now() - (o.ts || 0) > 7 * 86400000) return null;
      if (!['books', 'stats', 'reports', 'trash', 'columns', 'settings', 'ie', 'backup'].includes(o.route)) o.route = 'books';
      if (!['all', 'scanned', 'not', 'rest', 'notrest', 'recent', 'pin'].includes(o.filter)) o.filter = 'all';
      if (o.filter === 'scanned' || o.filter === 'not') { if (H.scan === false || H.scanUi === false) o.filter = 'all'; }
      if ((o.filter === 'rest' || o.filter === 'notrest') && !(H.rest && H.restUi)) o.filter = 'all';
      if (typeof o.q !== 'string') o.q = ''; if (!o.colf || typeof o.colf !== 'object') o.colf = {};
      if (!o.tabs || typeof o.tabs !== 'object') o.tabs = {};
      return o;
    } catch (_) { return null; }
  };
  setInterval(save, 1500);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);
})();

// keyboard open on a phone held upright: the viewport gets short and looks like a landscape phone, but the screen is still upright -> mark it, the filter tiles step aside
(() => {
  const upright = () => { try { return screen.orientation ? /portrait/.test(screen.orientation.type) : screen.height >= screen.width; } catch (e) { return true; } };
  const upd = () => { const de = document.documentElement; de.classList.toggle('kbopen', upright() && window.innerWidth < 900 && window.innerHeight < 520); de.classList.toggle('land', !upright() || window.innerWidth >= 900); }; // 'land' = the phone really lies on its side: a short window caused only by the keyboard keeps the full header
  window.addEventListener('resize', upd); window.addEventListener('orientationchange', () => setTimeout(upd, 200)); upd();
})();

// theme switch: a single cheap curtain layer; with minimal animations the theme just switches at once.
window.switchTheme = async th => {
  const apply = () => { H.themeAuto = false; H.theme = th; applyPrefs(); };
  if (animLevel() >= 2) {
    // one cheap layer: fade to the new background, switch under it, fade away (no snapshots, no per-element transitions)
    const c = document.createElement('div'); c.style.cssText = `position:fixed;inset:0;z-index:300;pointer-events:none;opacity:0;background:${th === 'dark' ? '#1C1712' : '#F6F1E9'};transition:opacity .16s ease-out;will-change:opacity`;
    document.body.appendChild(c); void c.offsetWidth; c.style.opacity = '1';
    await new Promise(r => setTimeout(r, 170)); const de = document.documentElement; de.classList.add('notr'); apply(); void de.offsetWidth;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); de.classList.remove('notr');
    c.style.transition = 'opacity .2s ease-in'; c.style.opacity = '0'; setTimeout(() => c.remove(), 260);
  } else apply();
  await saveHeader();
};

// theme "as in the system" (phone): follow the system light/dark switch while it is on
(() => { try {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const on = () => { try { if (H.themeAuto && !document.documentElement.classList.contains('pc')) { const was = H.theme; applyPrefs(); if (H.theme !== was) saveHeader(); } } catch (e) { /* ignore */ } };
  if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
} catch (e) { /* no matchMedia */ } })();
