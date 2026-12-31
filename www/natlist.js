'use strict';
/* TRIAL: the rows of the records list are drawn by Android (native RecyclerView under the transparent page).
   The header and the slider are drawn by Android too (the page's ones are unseen but keep their logic and the header's touches);
   tabs, tiles, search, menus, card and selection bar stay the page's own. */
(function () {
  if (!(Native.cap && Capacitor.getPlatform() === 'android')) return;
  const P = Native.plugin('GaznaList') || Native.cap.registerPlugin('GaznaList');
  const root = document.documentElement, orig = { renderWindow, refreshList, tabAnim, toggleSel };
  const NL = { handles: new Map(), sets: new Map(), sent: new Map(), records: null, job: null, appear: '', next: 1, list: null, cid: 0, rev: null, gen: 0, style: '', head: '', frame: '', state: '', sel: false, top: 0, lockMs: null, hold: 0, left: 0, pt: 0, x: 0, y: 0, q: 0, shown: false, drawn: false, failed: false, ghost: null, tab: null, calm: 0, ct: 0 };
  // the splash stays until the first rows are really on screen (app.js asks)
  window.natPending = () => !NL.failed && !NL.drawn && DB.unlocked && UI.route === 'books' && !(UI._lastKey !== undefined && UI.list && !UI.list.length);

  function pageList(sync) { // the ordinary list of the page instead of Android's
    NL.failed = true; NL.shown = false; NL.frame = ''; NL.calm = 0; root.classList.remove('natlist'); unghost();
    const rows = $('#rows'); if (rows) { rows.style.height = rows.style.width = rows.style.paddingTop = ''; }
    if (UI.vr) UI.vr.from = -1; P.frame({ shown: false, sync }).catch(() => {}); if (UI.route === 'books') orig.refreshList();
  }
  function androidList() { // and back again
    NL.failed = false; NL.list = null; NL.style = NL.head = NL.frame = NL.state = ''; NL.tab = null;
    const rows = $('#rows'); if (rows) rows.textContent = '';
    if (UI.route === 'books') refreshList();
  }
  const fail = e => { console.warn('natlist', e); if (!NL.failed) pageList(); }; // any native error: fall back to the page list
  const call = (name, data) => P[name](data).catch(fail);
  const handle = u => { let h = NL.handles.get(u); if (!h) { h = NL.next++; NL.handles.set(u, h); } return h; };

  function colSpec(cols) {
    const SL = stickyLefts(cols), out = [];
    if (isWide() || UI.selMode) out.push({ t: 0, w: CB_W, s: true });
    for (const c of cols) out.push({ t: c.kind === 'id' ? 1 : c.key === 'inv' ? 2 : c.kind === 'number' ? 4 : c.kind === 'check' ? 5 : 3, w: colW(c), s: SL[stkKey(c)] !== undefined });
    return out;
  }
  // rows are kept on the Android side per column set, so a tab already seen is not sent again
  function colId(cols) {
    if (NL.records !== DB.records) { NL.records = DB.records; NL.sent.clear(); NL.list = null; NL.job = null; }
    const sig = cols.map(c => c.key + ':' + c.kind).join('|') + '|' + LANG; let id = NL.sets.get(sig);
    if (!id) { id = NL.sets.size + 1; NL.sets.set(sig, id); }
    if (!NL.sent.has(id)) NL.sent.set(id, new Map());
    return id;
  }
  function collect(list, cols, cid, from, to, put) { // rows of list[from, to) that Android does not have yet (or that changed)
    const sent = NL.sent.get(cid);
    for (let i = Math.max(0, from); i < Math.min(list.length, to); i++) {
      const r = list[i], h = handle(r.uuid), e = sent.get(h);
      if (e && e.rev === DB.rev) continue;
      const row = [h, r.uuid, r.pin ? 1 : 0, String(r.inv || '').replace(/\s+/g, ' ').trim()];
      for (const c of cols) row.push(c.kind === 'check' ? (r[c.key] ? 1 : 0) : c.kind === 'id' ? String(r.id) : String(cellText(c, r) ?? '').replace(/[ \t\r\n\f]+/g, ' ').replace(/^ | $/g, ''));
      const sig = JSON.stringify(row);
      if (!e || e.sig !== sig) put.push(row);
      sent.set(h, { rev: DB.rev, sig });
    }
    return put;
  }
  function pump() { // the rest of the tab goes over in small portions, so no frame has to wait for thousands of rows
    const j = NL.job; if (!j || NL.failed) return;
    const put = collect(j.list, j.cols, j.cid, j.i, j.i + 300, []);
    if (put.length) call('rows', { cid: j.cid, put });
    j.i += 300;
    if (j.i < j.list.length) NL.pt = setTimeout(pump, 32); else NL.job = null;
  }
  // rows around a place of the list, sent ahead of everything else
  function near(from, to, again) {
    const list = NL.list, sent = NL.sent.get(NL.cid); if (NL.failed || !list || !sent) return;
    if (again) for (let i = Math.max(0, from - 20); i < Math.min(list.length, to + 50); i++) sent.delete(handle(list[i].uuid));
    const put = collect(list, NL.cl, NL.cid, from - 20, to + 50, []);
    if (put.length) call('rows', { cid: NL.cid, put });
  }
  const rowsAt = y => { const i = Math.floor(y / (UI.vr.rh || rowHeightPx())); near(i, i); };

  // elements of the page that sit on top of the list and must keep their own touches
  function holes() {
    const out = [];
    for (const s of ['.fab', '#jmpbtn.on', '.toast']) { // a message on top of the list too: a tap on it must not open the record under it
      const e = $(s); if (!e) continue;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || e.classList.contains('fabhide') || e.classList.contains('hidden')) continue;
      const b = e.getBoundingClientRect(); if (b.width && b.height) out.push([b.left, b.top, b.width, b.height]);
    }
    return out;
  }

  let probe = null, probeKey = '', probeVal = 16;
  function textPx() {
    const rem = getComputedStyle(root).fontSize, fam = getComputedStyle(document.body).fontFamily, key = rem + fam + '|' + window.innerWidth;
    if (key === probeKey) return probeVal;
    const sample = '0123456789 abcdefghij';
    probe = probe || document.createElement('span');
    probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;white-space:pre;font-weight:400;font-size:' + rem;
    probe.textContent = sample; document.body.appendChild(probe);
    const dom = probe.getBoundingClientRect().width; probe.remove();
    const cv = document.createElement('canvas').getContext('2d'); cv.font = '100px ' + fam;
    const base = cv.measureText(sample).width / 100;
    probeKey = key; probeVal = dom && base ? Math.round(dom / base * 10) / 10 : parseFloat(rem) || 16; return probeVal;
  }

  // the header as the page shows it: Android draws it, together with the rows
  function headSpec(px) {
    const cells = [...$('#th').children].map(sp => {
      const cl = sp.classList, i = sp.querySelector('i'), rz = sp.querySelector('.rz');
      return [i ? i.textContent : '', (cl.contains('srt') ? 1 : 0) | (cl.contains('flt') ? 2 : 0) | (cl.contains('num') ? 4 : 0) | (cl.contains('mid') ? 8 : 0) | (rz ? 16 : 0) | (rz && rz.classList.contains('on') ? 32 : 0)];
    });
    return { cells, font: Math.round(px * 7.4) / 10, rail: Math.round(px * 8.5) / 10 };
  }
  function railSpec(b) { // where the page's own (now unseen) slider is
    const r = $('#srail'); if (!r || r.style.display !== 'block') return null;
    const c = r.getBoundingClientRect();
    return c.width && c.height ? { x: c.left - b.left, y: c.top - b.top, w: c.width, h: c.height } : null;
  }

  // after the PIN: the lock screen stays over the app until the rows are really drawn, so no empty screen is seen in between
  function unghost() { if (NL.ghost) { NL.ghost.remove(); NL.ghost = null; } }
  function release(rows) {
    const g = NL.ghost; if (!g || NL.releasing === g) return; NL.releasing = g;
    const app = $('#app'), moving = app && app.getAnimations ? app.getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations !== Infinity) : [];
    const wait = moving.map(a => a.finished.catch(() => {}));
    if (rows) wait.push(P.painted({}).catch(() => {}));
    Promise.all(wait).then(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (NL.ghost === g) unghost(); })));
  }
  window.natGhost = () => {
    const s = $('.lockscr'); if (NL.failed || NL.ghost || !s) return;
    const g = s.cloneNode(true); g.classList.add('natghost'); g.querySelectorAll('[id]').forEach(e => { if (!e.closest('svg')) e.removeAttribute('id'); }); // the logo's colours are found by id
    document.body.appendChild(g); NL.ghost = g; NL.drawn = false; NL.list = null;
    setTimeout(() => { if (NL.ghost === g) unghost(); }, 2500); // whatever happens, it does not stay
  };

  window.natClear = () => {
    if (NL.failed) return;
    clearTimeout(NL.pt); NL.job = null; NL.list = null; NL.records = null; NL.sent.clear(); NL.state = NL.frame = ''; NL.shown = false;
    root.classList.remove('natlist');
    call('clear', {});
  };

  function sync() {
    NL.q = 0; if (NL.failed) return;
    // how long the app may stay in the background before the PIN is asked (Android keeps or drops the picture of the screen by it)
    const lockMs = DB.unlocked && Auth.hasPin() && H.autolock >= 0 ? H.autolock * 1000 : -1;
    if (lockMs !== NL.lockMs) { NL.lockMs = lockMs; call('guard', { lockMs }); }
    if (NL.hold && (document.querySelector('.lockscr:not(.natghost)') || !DB.unlocked || Date.now() > NL.hold)) NL.hold = 0;
    const tw = $('#tw'), rows = $('#rows'), th = $('#th');
    const on = !!(!NL.hold && DB.unlocked && UI.route === 'books' && tw && rows && th && UI.list && UI.list.length && !document.querySelector('.lockscr:not(.natghost)'));
    // no list to wait for on another screen (an empty list is told by refreshList: right after the PIN it is empty only because it is not built yet)
    if (NL.ghost && DB.unlocked && $('#main') && UI.route !== 'books') release(false);
    if (!on) {
      if (rows && UI.route === 'books' && (!UI.list || !UI.list.length)) rows.style.height = rows.style.width = '';
      if (NL.shown) { NL.shown = false; NL.frame = ''; root.classList.remove('natlist'); call('frame', { shown: false, sync: true }); } // leaves in the frame where the page's new screen appears
      return;
    }
    if (!root.classList.contains('natlist')) root.classList.add('natlist'); // only on a change: every class write wakes the observer
    // selection mode changes the height of the top: the rows stay where they are on the screen
    const b = tw.getBoundingClientRect(), selChange = NL.shown && !!UI.selMode !== NL.sel, sync1 = selChange || undefined;
    if (selChange && tw.scrollTop > 0) tw.scrollTop += b.top - NL.top;
    NL.sel = !!UI.selMode; NL.top = b.top;
    const cols = tableCols(), rh = UI.vr.rh || rowHeightPx(), cs = getComputedStyle(root), v = n => cs.getPropertyValue(n).trim();
    const hh = th.offsetHeight, total = layout(cols).total + sideInset();
    const h = (UI.list.length * rh) + 'px', w = total + 'px';
    if (rows.style.height) rows.style.height = '';
    if (rows.style.width !== w) rows.style.width = w;
    if (rows.firstChild) rows.textContent = '';
    if (rows.style.paddingTop !== h) rows.style.paddingTop = h; // the spacer: the page's own bottom space stays under it
    if (rows.style.paddingBottom !== '0px') rows.style.paddingBottom = '0px';

    const style = {
      cols: colSpec(cols), rowH: rh, font: textPx(), level: animLevel(), inl: sideInset(), dark: root.dataset.theme === 'dark', slow: root.classList.contains('slow'),
      maxX: Math.max(0, tw.scrollWidth - tw.clientWidth), padBottom: Math.max(0, tw.scrollHeight - hh - UI.list.length * rh),
      colors: { surface: v('--surface'), text: v('--text'), muted: v('--muted'), border: v('--border'), bar: v('--bar'), ok: v('--ok'), outline: v('--outline'), rowHl: v('--row-hl'), rowSel: v('--row-sel'), chip: v('--chip'), accent: v('--accent'), accentText: v('--accent-text') },
    };
    const ss = JSON.stringify(style), restyle = ss !== NL.style; if (restyle) NL.style = ss;
    const list = UI.list, cid = colId(cols), first = Math.floor(tw.scrollTop / rh);
    const changed = NL.list !== list || NL.cid !== cid || NL.rev !== DB.rev;
    const put = collect(list, cols, cid, first - 20, first + 50, []); // the rows on screen go first
    const moved = !NL.shown || restyle || Math.abs(tw.scrollTop - NL.y) > 1 || Math.abs(tw.scrollLeft - NL.x) > 1;
    if (moved || changed) { NL.y = tw.scrollTop; NL.x = tw.scrollLeft; }
    const head = headSpec(style.font), hs = JSON.stringify(head), rehead = hs !== NL.head; if (rehead) NL.head = hs;
    if (changed || restyle || rehead || NL.appear) {
      const msg = { appear: NL.appear, sync: sync1 }; NL.appear = '';
      if (rehead) msg.head = head;
      if (restyle) msg.style = style;
      if (changed) msg.data = { cid, put, order: list.map(r => handle(r.uuid)), gen: ++NL.gen };
      if (moved || changed) msg.scroll = { x: NL.x, y: NL.y };
      const t1 = performance.now(), sent = call('apply', msg), prof = NL.prof;
      if (changed) sent.then(() => { if (prof) prof.send += performance.now() - t1; NL.drawn = true; if (NL.ghost) later(); });
      if (changed && NL.tab !== null && NL.tab !== UI.tab) NL.calm = performance.now() + 250; // the kind was switched: its changes of the page are gathered into one
      if (changed) NL.tab = UI.tab;
      if (changed) { NL.list = list; NL.cid = cid; NL.cl = cols; NL.rev = DB.rev; NL.job = { list, cols, cid, i: 0 }; clearTimeout(NL.pt); NL.pt = setTimeout(pump, 480); } // after the tab animation, not in the middle of it
    } else {
      if (put.length) call('rows', { cid, put });
      if (moved) call('scrollTo', { x: NL.x, y: NL.y });
    }
    const st = { sel: [...UI.sel].map(handle), cur: UI.card && UI.card.uuid ? handle(UI.card.uuid) : -1, hl: UI.hlU ? handle(UI.hlU) : -1 };
    const sts = JSON.stringify(st); if (sts !== NL.state) { NL.state = sts; call('state', { ...st, sync: sync1 }); }

    // touches go to the native list only when nothing of the page (drawer, dialog, card ...) covers it
    const top = b.top + hh, ah = b.bottom - top;
    const out = holes(); let free = b.width;
    const card = isWide() && UI.card ? $('#cardhost.on') : null; // a wide screen: the open card covers only the right part
    if (card) { const c = card.getBoundingClientRect(), left = Math.min(c.left, window.innerWidth - card.offsetWidth); if (left > b.left + 100 && left < b.right) { free = left - b.left; out.push([left, b.top, b.right - left, b.height]); } }
    const hit = (fx, fy) => { const e = document.elementFromPoint(b.left + free * fx, top + ah * fy); return !!e && (tw.contains(e) || !!e.closest('.toast, .fab, #jmpbtn')); };
    const active = ah > 0 && [[.04, .03], [.5, .03], [.04, .5], [.5, .5], [.04, .9]].every(p => hit(p[0], p[1]));
    const frame = { shown: true, active, x: b.left, y: b.top, w: b.width, h: Math.max(0, b.height), head: hh, rail: railSpec(b), holes: out, bg: v('--bg'), surface: v('--surface') };
    const fs = JSON.stringify(frame);
    if (fs !== NL.frame) { NL.frame = fs; call('frame', { ...frame, sync: sync1 || !NL.shown || undefined }); }

    NL.shown = true;
    if (NL.ghost && NL.drawn) release(true);
  }
  const later = () => {
    const rest = NL.calm - performance.now();
    if (rest > 0) { if (!NL.ct) NL.ct = setTimeout(() => { NL.ct = 0; NL.calm = 0; later(); }, rest); return; }
    if (!NL.q) NL.q = requestAnimationFrame(timedSync);
  };
  const timedSync = () => { const t0 = performance.now(); sync(); if (NL.prof) { NL.prof.sync += performance.now() - t0; NL.prof.times++; } };

  // the smoothness check (Settings): the app goes through its screens by itself and counts late frames; no record is changed
  const PERF = {
    ru: ['Проверка плавности', 'Программа сама открывает и закрывает все свои экраны', 'Идёт проверка, не трогайте экран', 'Отправить', 'Закрыть', 'Прокрутка вниз', 'Прокрутка вбок', 'Вкладка', 'Карточка', 'Закреплённая карточка', 'Боковое меню', 'кадров', 'с опозданием', 'самый долгий', 'за', 'Не получилось проверить', 'открытие', 'закрытие', 'пропущено (нет записей)', 'Раздел', 'пропущено (нет закреплённых)', 'Поиск', 'Фильтр', 'Сортировка по колонке', 'Фильтр по колонке', 'Меню колонки', 'Режим выделения', 'Ползунок', 'Кнопка вверх/вниз', 'Новая запись (без сохранения)', 'Стрелки в карточке', 'Изменить вид', 'Прокрутка раздела', 'Окно новой папки', 'Окно экспорта', 'Смена темы', 'отбор', 'страница', 'подготовка списка', 'передача в Android', 'на кадр: строки', 'рисование', 'долгий кадр: ожидание', 'расчёт', 'вывод', 'видеочип', 'страница занята', 'Без анимации', 'Без Android-списка', 'из них тексты', 'Поисковый текст готов заранее', 'Меню колонки: как сейчас', 'Меню колонки: без затемнения', 'Меню колонки: без выезда панели', 'опоздавшие в среднем', 'по разам', 'Переключатели', 'Язык', 'Размер шрифта', 'Анимации', 'Тема как в системе', 'Вид записей', 'Раздел «Отчёты» вкл/выкл', 'Тема из бокового меню', 'Вкладка в «Импорт и Экспорт»', 'Вкладка в «Настройке колонок»', 'Папка отчётов', 'Месяц отчёта', 'Окно новой колонки', 'Список фильтров', 'Сброс фильтра', 'Массовая замена', 'Окно «В отчёт»', 'Окно вида для выбранных', 'Выбрать всё', 'Кнопка закреплённых', 'пропущено (нечего открывать)', 'прокрутка'],
    tk: ['Ýumşaklyk barlagy', 'Programma ähli ekranlaryny özi açyp ýapýar', 'Barlanýar, ekrana degmäň', 'Ibermek', 'Ýapmak', 'Aşak aýlamak', 'Gapdala aýlamak', 'Bölüm goýmasy', 'Kartoçka', 'Berkidilen kartoçka', 'Gapdal menýu', 'kadr', 'gijä galan', 'iň uzyny', 'wagty', 'Barlap bolmady', 'açylyşy', 'ýapylyşy', 'geçildi (ýazgy ýok)', 'Bölüm', 'geçildi (berkidilen ýok)', 'Gözleg', 'Süzgüç', 'Sütün boýunça tertip', 'Sütün süzgüji', 'Sütün menýusy', 'Saýlama tertibi', 'Ýörite slaýder', 'Ýokary/aşak düwmesi', 'Täze ýazgy (saklanmaýar)', 'Kartoçkadaky oklar', 'Görnüşini üýtget', 'Bölümi aýlamak', 'Täze bukja penjiresi', 'Eksport penjiresi', 'Temany çalyşmak', 'saýlamak', 'sahypa', 'sanaw taýýarlygy', 'Android-e geçirmek', 'her kadrda setirler', 'çyzmak', 'uzyn kadr: garaşmak', 'hasaplamak', 'çykarmak', 'grafika çipi', 'sahypa meşgul', 'Animasiýasyz', 'Android sanawsyz', 'şondan tekstler', 'Gözleg teksti öňünden taýýar', 'Sütün menýusy: häzirki ýaly', 'Sütün menýusy: garaldylmasyz', 'Sütün menýusy: panel süýşmesiz', 'gijä galanlar ortaça', 'her gezekde', 'Üýtgedijiler', 'Dil', 'Harp ölçegi', 'Animasiýalar', 'Tema ulgamdaky ýaly', 'Ýazgy görnüşi', '«Hasabatlar» bölümi açyk/ýapyk', 'Gapdal menýudan tema', '«Import we Eksport» goýmasy', '«Sütün sazlamalary» goýmasy', 'Hasabat bukjasy', 'Hasabat aýy', 'Täze sütün penjiresi', 'Süzgüçleriň sanawy', 'Süzgüji aýyrmak', 'Köpçülikleýin çalyşmak', '«Hasabata» penjiresi', 'Saýlananlaryň görnüş penjiresi', 'Hemmesini saýlamak', 'Berkidilenler düwmesi', 'geçildi (açara zat ýok)', 'aýlamak'],
    en: ['Smoothness check', 'The app opens and closes all of its screens by itself', 'Checking, do not touch the screen', 'Send', 'Close', 'Scrolling down', 'Scrolling sideways', 'Tab', 'Card', 'Pinned card', 'Side menu', 'frames', 'late', 'longest', 'in', 'The check failed', 'opening', 'closing', 'skipped (no records)', 'Screen', 'skipped (nothing pinned)', 'Search', 'Filter', 'Sort by column', 'Column filter', 'Column menu', 'Selection mode', 'Slider', 'Up/down button', 'New record (not saved)', 'Card arrows', 'Change kind', 'Scrolling a screen', 'New folder window', 'Export window', 'Theme switch', 'filtering', 'page', 'preparing the list', 'passing to Android', 'rows per frame', 'drawing', 'longest frame: waiting', 'layout', 'output', 'graphics chip', 'page away', 'Without animation', 'Without the Android list', 'of which texts', 'Search text prepared in advance', 'Column menu: as it is', 'Column menu: without dimming', 'Column menu: without the sliding panel', 'late frames on average', 'each time', 'Switches', 'Language', 'Text size', 'Animations', 'Theme as in the system', 'Record kind', 'Reports section on/off', 'Theme from the side menu', 'Tab in Import and Export', 'Tab in Column setup', 'Report folder', 'Report month', 'New column window', 'Filter list', 'Filter reset', 'Bulk change', 'To report window', 'Kind window for the selection', 'Select all', 'Pinned button', 'skipped (nothing to open)', 'scrolling'],
  };
  let perfLang = null; // the report stays in one language while the check switches languages
  const P9 = i => (PERF[perfLang || LANG] || PERF.en)[i];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const drawn = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  // open a window of the page and close it again without choosing anything
  async function windowPart(part, label, open, name = P9(label), times = 3) {
    const n = UI.layers.length;
    await part.series(`${name}, ${P9(16)}`, `${name}, ${P9(17)}`, async () => { open(); await wait(0); }, () => {
      if (document.activeElement) document.activeElement.blur();
      if (UI.layers.length <= n) return false;
      history.back();
    }, true, times);
  }
  async function glide(el, ms) { // scroll an element to its end and back, frame by frame
    const max = el.scrollHeight - el.clientHeight, t0 = performance.now();
    await new Promise(res => { const step = now => { const k = Math.min(1, (now - t0) / ms); el.scrollTop = max * (k < .5 ? k * 2 : (1 - k) * 2); if (k < 1 && el.isConnected) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  }
  async function rollPart(part) {
    const el = [...document.querySelectorAll('#main, #main *')].find(e => e.scrollHeight - e.clientHeight > 60 && /auto|scroll/.test(getComputedStyle(e).overflowY));
    if (el) await part(P9(32), () => glide(el, 1800), 250, false);
  }
  // everything that can be done with the records list; the view is put back as it was, nothing is saved
  async function listParts(part, plain, lines) {
    if (!plain) return;
    const was = { q: UI.q, filter: UI.filter, colf: UI.colf, sort: UI.sort };
    const top = () => { const w = $('#tw'); if (w) w.scrollTop = 0; };
    const find = v => () => { const q = $('#q'); q.value = v; UI.q = v; refreshList(); renderTabs(); top(); }; // what typing does, without its short pause
    const word = String(plain.title || plain.inv || '').slice(0, 3);
    { const live = DB.records.filter(isLive); lines.push(`${P9(50)}: ${live.filter(r => r._s != null).length} / ${live.length}`); }
    if ($('#q') && word) { await part(P9(21), find(word)); await part(P9(21), find(was.q)); }
    for (const f of ['scanned', 'not', 'all']) { const b = $(`.ftile[data-f="${f}"]`); if (b) await part(`${P9(22)} «${b.querySelector('.tl').textContent}»`, () => { $(`.ftile[data-f="${f}"]`).click(); }); }
    if ($('#tbRec')) { await part(`${P9(22)} «${t('f_recent')}»`, () => $('#tbRec').click()); await part(`${P9(22)} «${t('f_recent')}»`, () => $('#tbRec').click()); }
    UI.filter = was.filter; renderChips(); refreshList(); await wait(500);
    const col = tableCols().find(c => c.kind !== 'id' && c.kind !== 'check');
    if (col) {
      await part(P9(23), () => { UI.sort = { key: col.key, dir: 1 }; refreshList(); top(); });
      await part(P9(23), () => { UI.sort = was.sort; refreshList(); top(); });
      await part(P9(24), () => { UI.colf = { [col.key]: [cellVal(col, plain)] }; renderChips(); refreshList(); });
      await part(P9(24), () => { UI.colf = was.colf; renderChips(); refreshList(); });
      await windowPart(part, 25, () => { colMenu(col.key); });
    }
    await part(`${P9(26)}, ${P9(16)}`, () => enterSelMode(plain.uuid));
    await part(`${P9(26)}, ${P9(17)}`, () => clearSel());
    const tw = $('#tw');
    if (tw && tw.scrollHeight - tw.clientHeight > tw.clientHeight * 2) {
      const prof = { list: 0, page: 0, sync: 0, send: 0, times: 0 }; let inside = null;
      try { await part(P9(27), async () => { NL.prof = prof; inside = await P.auto({ rail: true, ms: 2500 }); }, 250, false); } finally { NL.prof = null; }
      if (inside && inside.frames) lines.push(`   ${P9(40)} ${inside.layout} ms, ${P9(41)} ${inside.draw} ms (${P9(49)} ${inside.text} ms), ${P9(37)} ${Math.round(prof.sync)} ms (×${prof.times})`);
      tw.scrollTop = tw.scrollHeight / 2; await wait(500);
      const jb = $('#jmpbtn'); if (jb) { jb.dataset.dir = 'up'; await part(P9(28), () => jb.click()); }
    }
    await windowPart(part, 29, () => { addRecord(); });   // closing it: nothing was typed, nothing is saved
    if (UI.card) await closeCard(true);
    await openCard(plain.uuid); await wait(700);
    if (UI.card && cardNeighbour(1)) { await part(P9(30), () => cardNav(1)); await part(P9(30), () => cardNav(-1)); }
    if (UI.card && $('#f_type') && enabledTypes().length > 1) await windowPart(part, 31, () => { $('#f_type').click(); });
    if (UI.card) await closeCard(true);
    await wait(500);
  }
  // closing the column menu and the side menu: the old way and through Android, at both animation levels that move windows
  async function closeParts(part, lines) {
    const W = { ru: ['Закрытие: по-старому и через Android', 'по-старому', 'через Android', 'Закрытий через Android', 'снимок'], tk: ['Ýapmak: öňki usul we Android arkaly', 'öňki usul', 'Android arkaly', 'Android arkaly ýapyldy', 'surat'], en: ['Closing: the old way and through Android', 'old way', 'through Android', 'Closed through Android', 'picture'] };
    const w = W[LANG] || W.en, fly = NL.fly, anim = H.anim, col = tableCols().find(c => c.kind !== 'id' && c.kind !== 'check');
    lines.push(`--- ${w[0]} ---`);
    goRoute('books'); await wait(900);
    const got = { asked: 0, used: 0, wait: 0 };
    try {
      for (const lv of [2, 3]) {
        H.anim = lv; applyPrefs(); await wait(900);
        for (const on of [false, true]) {
          fly.on = on;
          const at = `${P9(59)} ${lv}, ${w[on ? 2 : 1]}`, before = { asked: fly.asked, used: fly.used, wait: fly.wait };
          if (col) await part.series(`${at}: ${P9(25)}, ${P9(16)}`, `${at}: ${P9(25)}, ${P9(17)}`, async () => { colMenu(col.key); await wait(0); }, () => { if (!UI.layers.length) return false; history.back(); }, true, 3, true);
          await part.series(`${at}: ${P9(10)}, ${P9(16)}`, `${at}: ${P9(10)}, ${P9(17)}`, () => openMenu(), () => { const s = $('.dscrim'); if (!s) return false; s.click(); }, true, 3, true);
          if (on) for (const k in got) got[k] += fly[k] - before[k];
        }
      }
    } finally { fly.on = true; H.anim = anim; applyPrefs(); await saveHeader(); }
    lines.push(`${w[3]}: ${got.used} / ${got.asked}, ${w[4]} ${got.used ? Math.round(got.wait / got.used) : 0} ms`);
  }
  // the running list and a finger on it: it must go sideways when pulled sideways, and a mere touch must only stop it
  async function touchParts(lines) {
    const W = { ru: ['Касания на ходу', 'потянуть вбок', 'поехал вбок', 'коснуться', 'карточка не открылась (так и надо)', 'да', 'нет', 'проверить нечем', 'список не разогнался'], tk: ['Hereketde degmek', 'gapdala çekmek', 'gapdala gitdi', 'degmek', 'kartoçka açylmady (dogrusy şeýle)', 'hawa', 'ýok', 'barlap bolmaýar', 'sanaw hereketlenmedi'], en: ['Touching a running list', 'pull sideways', 'went sideways', 'touch', 'card did not open (correct)', 'yes', 'no', 'cannot be checked', 'the list did not run'] };
    const w = W[LANG] || W.en, tw = $('#tw');
    if (!tw) return;
    const x = tw.scrollLeft, y = tw.scrollTop;
    lines.push(`--- ${w[0]} ---`);
    for (const sideways of [true, false]) {
      const got = [];
      for (let i = 0; i < 3; i++) {
        let r = null;
        try { r = await Promise.race([P.probe({ sideways }), wait(3000).then(() => null)]); } catch (e) { /* reported below */ }
        got.push(!r || !r.possible ? w[7] : !r.running ? w[8] : (sideways ? r.moved : !r.opened) ? w[5] : w[6]);
        await wait(500);
      }
      lines.push(`${w[sideways ? 1 : 3]}, ${w[sideways ? 2 : 4]}: ${got.join(' / ')}`);
    }
    tw.scrollLeft = x; tw.scrollTop = y; await wait(700);
  }
  // the column menu at the highest level stutters as it opens: as it is, without the deep shadow, without the springy motion; taken in turns
  async function openParts(part, lines) {
    const W = { ru: ['Открытие меню колонки, анимации 3', 'как есть', 'без тени окна', 'без пружины'], tk: ['Sütün menýusyny açmak, animasiýa 3', 'bolşy ýaly', 'penjiräniň kölegesiz', 'pružinsiz'], en: ['Opening the column menu, animations 3', 'as it is', 'no window shadow', 'no spring'] };
    const w = W[LANG] || W.en, anim = H.anim, col = tableCols().find(c => c.kind !== 'id' && c.kind !== 'check');
    if (!col) return;
    const css = ['', '.modal,.modal *{box-shadow:none!important}', '.mb:not(.out) .modal{animation-timing-function:cubic-bezier(.2,.8,.2,1)!important}'];
    const got = css.map(() => ({ sum: null, each: [] })), style = document.createElement('style');
    lines.push(`--- ${w[0]} ---`);
    goRoute('books'); await wait(900);
    try {
      H.anim = 3; applyPrefs(); document.head.appendChild(style); await wait(900);
      for (let round = 0; round < 5; round++) for (let v = 0; v < css.length; v++) {
        style.textContent = css[v]; await wait(400);
        const r = await part.meter(async () => { colMenu(col.key); await wait(0); }, 700);
        got[v].sum = part.add(got[v].sum, r); got[v].each.push(Math.round(r.worst));
        if (UI.layers.length) history.back();
        await wait(700);
      }
    } finally { style.remove(); H.anim = anim; applyPrefs(); await saveHeader(); }
    got.forEach((g, v) => { part.report(`${w[v + 1]} (×5)`, g.sum, false); lines.push(`   ${P9(55)}: ${g.each.join(' / ')} ms`); });
  }
  // the tabs, three rounds: the frames are added up, the longest frame of every round is listed; where the page's time goes is taken from the first round
  async function tabSteps(part, order, lines) {
    const got = new Map();
    for (let round = 0; round < 3; round++) for (const ty of order) {
      const real = computeList, prof = { list: 0, page: 0, sync: 0, send: 0, times: 0 }; let r;
      computeList = function () { const t0 = performance.now(), l = real.apply(this, arguments); prof.list += performance.now() - t0; return l; }; // eslint-disable-line no-global-assign
      try {
        r = await part.meter(() => { NL.prof = prof; const t0 = performance.now(); switchTab(ty, { top: false }); prof.page = performance.now() - t0; }, 700);
      } finally { computeList = real; NL.prof = null; } // eslint-disable-line no-global-assign
      const g = got.get(ty) || { sum: null, worst: [], prof };
      g.sum = part.add(g.sum, r); g.worst.push(Math.round(r.worst)); got.set(ty, g);
    }
    for (const ty of order) {
      const { sum, worst, prof } = got.get(ty);
      part.report(`${P9(7)} «${tabName(ty)}» (×3)`, sum, true);
      lines.push(`   ${P9(55)}: ${worst.join(' / ')} ms`);
      lines.push(`   ${P9(36)} ${Math.round(prof.list)} ms, ${P9(37)} ${Math.max(0, Math.round(prof.page - prof.list))} ms, ${P9(38)} ${Math.round(prof.sync)} ms (×${prof.times}), ${P9(39)} ${Math.round(prof.send)} ms`);
    }
  }
  // every switch of the app, pressed the way a finger does; nothing that changes records, protection or files; all settings are put back
  async function switchParts(part, plain, lines) {
    const keep = { lang: H.lang, font: H.font, anim: H.anim, theme: H.theme, themeAuto: H.themeAuto, types: { ...H.types }, repOn: H.repOn };
    const view = { tab: UI.tab, filter: UI.filter, colf: UI.colf, sort: UI.sort, ieTy: UI.ieTy, colTab: UI.colTab, rep: { ...UI.rep } };
    const press = async (name, sel, pause = 700) => { const el = $(sel); if (!el) return false; await part(name, () => { el.click(); }, pause, false); return true; };
    const go = async (route, from) => { goRoute(route, from); await wait(900); };
    const col = () => tableCols().find(c => c.kind !== 'id' && c.kind !== 'check');
    lines.push(`--- ${P9(56)} ---`);
    perfLang = LANG;
    try {
      await go('settings');
      for (const l of ['tk', 'ru', 'en'].filter(x => x !== keep.lang).concat(keep.lang)) await press(`${P9(57)}: ${l}`, `#sLang [data-v="${l}"]`);
      for (const [v, n] of [['s', 'S'], ['m', 'M'], ['l', 'L']]) {
        await go('settings'); await press(`${P9(58)} ${n}`, `#sFont [data-v="${v}"]`);
        await go('books'); await part(`${P9(58)} ${n}, ${P9(77)}`, () => P.auto({ vy: 2600, ms: 2000 }), 250, false);
      }
      await go('settings'); await press(`${P9(58)} (${keep.font})`, `#sFont [data-v="${keep.font}"]`);
      for (const lv of [1, 2, 3]) {
        const at = `${P9(59)} ${lv}`;
        await go('settings'); await press(at, `#sAnim [data-v="${lv}"]`);
        await go('books');
        const other = tabList().find(x => x !== UI.tab), here = UI.tab;
        if (other !== undefined) { await part(`${at}: ${P9(7)}`, () => switchTab(other, { top: false })); switchTab(here, { top: false }); await wait(700); }
        if (plain) { await part(`${at}: ${P9(8)}, ${P9(16)}`, () => openCard(plain.uuid)); await part(`${at}: ${P9(8)}, ${P9(17)}`, () => closeCard(true)); }
        await part.series(`${at}: ${P9(10)}, ${P9(16)}`, `${at}: ${P9(10)}, ${P9(17)}`, () => openMenu(), () => { const s = $('.dscrim'); if (!s) return false; s.click(); }, true, 1);
        const c = col(); if (c) await windowPart(part, 25, () => { colMenu(c.key); }, `${at}: ${P9(25)}`, 3);
      }
      H.anim = keep.anim; applyPrefs(); await saveHeader();
      await go('settings');
      if ($('#sThemeAuto')) for (let i = 0; i < 2; i++) await press(P9(60), '#sThemeAuto');
      for (const k of TYPES) {
        const on = Object.values(H.types).filter(Boolean).length;
        if (typeLocked(k) || (H.types[k] && on <= 1) || !$('#sTy_' + k)) continue;
        for (let i = 0; i < 2; i++) await press(`${P9(61)} «${t('type_' + k + '_pl')}»`, '#sTy_' + k);
      }
      for (let i = 0; i < 2; i++) await press(P9(62), '#sRep');
      await go('books');
      await openMenu(); await wait(900);
      for (let i = 0; i < 2; i++) await press(P9(63), '#dTheme');
      { const s = $('.dscrim'); if (s) s.click(); await wait(700); }

      await go('ie');
      for (const ty of [...$$('#ieTy [data-ty]')].map(b => b.dataset.ty)) await press(`${P9(64)} «${ty === 'all' ? t('ie_all') : tabName(ty)}»`, `#ieTy [data-ty="${ty}"]`);
      await go('columns', 'settings');
      for (const ty of [...$$('#colTabs [data-ty]')].map(b => b.dataset.ty)) await press(`${P9(65)} «${tabName(ty)}»`, `#colTabs [data-ty="${ty}"]`);
      if ($('#addCol')) await windowPart(part, 68, () => { $('#addCol').click(); });

      const fold = H.repOn !== false && DB.reports.find(x => x.months.length);
      if (fold) {
        Object.assign(UI.rep, { f: null, m: null, pick: null, gq: '' }); await go('reports');
        if (await press(P9(66), `.rp-item[data-f="${fold.id}"]`)) await press(P9(67), `.rp-item[data-m="${fold.months[0].id}"]`);
      } else lines.push(`${P9(66)}: ${P9(76)}`);

      await go('books');
      const c = col();
      if (c && plain) {
        UI.colf = { [c.key]: [cellVal(c, plain)] }; renderChips(); refreshList(); await wait(700);
        await windowPart(part, 69, () => { $('#fchipB').click(); });
        await press(P9(70), '#fchipX');
      }
      if (plain) {
        enterSelMode(plain.uuid); await wait(700);
        for (const [label, id] of [[71, '#sbChg'], [72, '#sbRep'], [73, '#sbTy']]) if ($(id) && !$(id).classList.contains('dis')) await windowPart(part, label, () => { $(id).click(); });
        await press(P9(74), '#sbAll'); await press(P9(74), '#sbAll');
        if (UI.selMode || UI.sel.size) clearSel();
        await wait(700);
      }
      { const pin = $('#tbPin'); if (pin && !pin.classList.contains('hidden')) for (let i = 0; i < 2; i++) await press(P9(75), '#tbPin'); }
    } finally {
      Object.assign(H, { lang: keep.lang, font: keep.font, anim: keep.anim, theme: keep.theme, themeAuto: keep.themeAuto, types: keep.types, repOn: keep.repOn });
      Object.assign(UI, { tab: view.tab, filter: view.filter, colf: view.colf, sort: view.sort, ieTy: view.ieTy, colTab: view.colTab });
      Object.assign(UI.rep, view.rep); UI.listKey = ''; UI._st = null; perfLang = null;
      applyPrefs(); await saveHeader();
      if (DB.unlocked && !document.querySelector('.lockscr')) { if (UI.selMode || UI.sel.size) clearSel(); mountShell('books'); await wait(900); }
    }
  }
  window.perfRow = () => NL.failed ? null : [P9(0), P9(1)];
  window.perfCheck = async function () {
    if (NL.busy) return; NL.busy = true;
    const lines = [], tab = UI.tab; let info = null;
    const focus = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function () {}; // no keyboard while the check opens its windows
    const unlocked = () => { if (document.hidden || document.querySelector('.lockscr')) throw new Error('interrupted'); };
    // one measured step: `run` starts the action; "in N ms" = until the first frame after it
    const meter = async (run, pause) => {
      unlocked(); await P.meterStart({});
      let prev = performance.now(), gap = 0, watching = true; // the longest time the page could not start a new frame
      const tick = () => { const now = performance.now(); gap = Math.max(gap, now - prev); prev = now; if (watching) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      const t0 = performance.now(); await run(); await drawn(); const ms = Math.round(performance.now() - t0);
      await wait(pause); watching = false; const m = await P.meterStop({}); info = m;
      return { frames: m.frames, late: m.late, worst: m.worst, parts: m.parts, lateSum: m.lateSum, gap, ms };
    };
    const report = (name, r, timed) => {
      lines.push(`${name}: ${r.frames} ${P9(11)}, ${P9(12)} ${r.frames ? Math.round(r.late / r.frames * 100) : 0}% (${r.late}), ${P9(13)} ${Math.round(r.worst)} ms${timed ? `, ${P9(14)} ${r.ms} ms` : ''}`);
      const p = r.parts;
      if (r.worst > 45 && p && p.length === 5) lines.push(`   ${P9(42)} ${p[0]}, ${P9(43)} ${p[1]}, ${P9(41)} ${p[2]}, ${P9(44)} ${p[3]}, ${P9(45)} ${p[4]}; ${P9(46)} ${Math.round(r.gap)} ms`);
      const q = r.lateSum, n = r.late; // only for the repeated steps: what the late frames were made of, on average
      if (r.repeated && n && q && q.length === 6) lines.push(`   ${P9(54)} ${Math.round(q[5] / n)} ms: ${[42, 43, 41, 44, 45].map((s, i) => `${P9(s).split(': ').pop()} ${Math.round(q[i] / n)}`).join(', ')}`);
    };
    const part = async (name, run, pause = 700, timed = true) => report(name, await meter(run, pause), timed);
    // short movements have only a few frames: do them three times and add the frames up; "in N ms" is the first time
    const add = (sum, r) => {
      if (!sum) return { ...r, repeated: true };
      const top = r.worst > sum.worst ? r : sum;
      return { repeated: true, frames: sum.frames + r.frames, late: sum.late + r.late, worst: top.worst, parts: top.parts, gap: top.gap, ms: sum.ms, lateSum: (sum.lateSum || []).map((v, i) => v + ((r.lateSum || [])[i] || 0)) };
    };
    part.series = async (openName, closeName, open, close, timed = true, times = 3, runs = false) => {
      let a = null, b = null; const each = [];
      for (let i = 0; i < times; i++) {
        a = add(a, await meter(open, 700));
        let none = false;
        const r = await meter(() => { none = close() === false; }, 700);
        if (none) break;
        b = add(b, r); each.push(Math.round(r.worst));
      }
      report(`${openName} (×${times})`, a, timed); if (b) report(`${closeName} (×${times})`, b, timed);
      if (runs && each.length) lines.push(`   ${P9(55)}: ${each.join(' / ')} ms`);
    };
    Object.assign(part, { meter, add, report });
    const menu = () => part.series(`${P9(10)}, ${P9(16)}`, `${P9(10)}, ${P9(17)}`, () => openMenu(), () => { const s = $('.dscrim'); if (!s) return false; s.click(); });
    const card = async (label, r) => {
      await part(`${P9(label)}, ${P9(16)}`, () => openCard(r.uuid));
      await part(`${P9(label)}, ${P9(17)}`, () => closeCard(true));
    };
    const screen = async (name, route, from) => { await part(`${P9(19)} «${name}»`, () => goRoute(route, from)); };
    try {
      toast(P9(2), 2500);
      goRoute('books'); await wait(1500);
      await part(P9(5), () => P.auto({ vy: 2600, ms: 4000 }), 250, false);
      await part(P9(6), () => P.auto({ vx: 500, ms: 2500 }), 250, false);
      await touchParts(lines);
      const tabs = tabList();
      if (tabs.length > 1) await tabSteps(part, [...tabs.filter(x => x !== UI.tab), UI.tab], lines);
      const list = UI.list || [], plain = list.find(r => !r.pin) || list[0];
      if (plain) await card(8, plain); else lines.push(`${P9(8)}: ${P9(18)}`);
      const pinned = list.find(r => r.pin) || DB.records.find(r => isLive(r) && r.pin && tabs.includes(tyOf(r)));
      if (pinned) await card(9, pinned); else lines.push(`${P9(9)}: ${P9(20)}`);
      if (UI.tab !== tab) { switchTab(tab, { top: false }); await wait(700); }
      await listParts(part, plain, lines);
      await menu();
      if (H.repOn !== false) {
        await screen(t('nav_reports'), 'reports'); await rollPart(part);
        if ($('#rpFab')) await windowPart(part, 33, () => $('#rpFab').click());
      }
      await screen(t('nav_stats'), 'stats'); await rollPart(part);
      await screen(t('nav_import'), 'ie');
      if ($('#iXlsx')) await windowPart(part, 34, () => $('#iXlsx').click());
      await screen(t('nav_trash'), 'trash'); await rollPart(part);
      await screen(t('nav_settings'), 'settings'); await rollPart(part);
      { const th = H.theme, auto = H.themeAuto, other = th === 'dark' ? 'light' : 'dark'; // switched the way the buttons do it
        try { await part.series(P9(35), P9(35), () => window.switchTheme(other), () => window.switchTheme(th).then(() => {}), false); }
        finally { H.themeAuto = auto; H.theme = th; applyPrefs(); await saveHeader(); } }
      await screen(t('set_columns'), 'columns', 'settings');
      goRoute('settings'); await wait(700);
      await screen(t('set_backup'), 'backup', 'settings');
      await screen(t('nav_books'), 'books');
      await wait(700);
      await switchParts(part, plain, lines);
      await closeParts(part, lines);
      await openParts(part, lines);
      { const real = animLevel, root = document.documentElement, was = root.dataset.anim;
        animLevel = () => 1; root.dataset.anim = '1'; // eslint-disable-line no-global-assign
        try {
          lines.push(`--- ${P9(47)} ---`);
          if (tabs.length > 1) for (const ty of [tabs.find(x => x !== UI.tab), UI.tab]) await part(`${P9(7)} «${tabName(ty)}»`, () => switchTab(ty, { top: false }));
          if (plain) await card(8, plain);
          await menu();
          const col = tableCols().find(c => c.kind !== 'id' && c.kind !== 'check');
          if (col) await windowPart(part, 25, () => { colMenu(col.key); });
          if ($('.ftile[data-f="scanned"]')) for (const f of ['scanned', UI.filter]) await part(`${P9(22)} «${$(`.ftile[data-f="${f}"] .tl`).textContent}»`, () => { $(`.ftile[data-f="${f}"]`).click(); });
        } finally { animLevel = real; root.dataset.anim = was; } // eslint-disable-line no-global-assign
      }
      // the same windows with the page's own list, to see whether the Android list under them costs anything
      if (!NL.failed) {
        try {
          pageList(true); await wait(900);
          lines.push(`--- ${P9(48)} ---`);
          if (plain) await card(8, plain);
          await menu();
          const col = tableCols().find(c => c.kind !== 'id' && c.kind !== 'check');
          if (col) await windowPart(part, 25, () => { colMenu(col.key); });
        } finally { androidList(); await wait(700); }
      }
      const text = [`Gazna ${APP_VERSION} · ${info.phone} · ${Math.round(info.hz)} Hz`, ...lines].join('\n');
      const send = await ask({ title: P9(0), html: `<div class="hint" style="padding:4px 0;white-space:pre-line;max-height:55vh;overflow:auto">${esc(text)}</div>`, buttons: [{ label: P9(4), v: null }, { label: P9(3), v: 1, cls: 'b1' }] });
      if (send) { extBegin(); try { await Native.plugin('Share').share({ text }); } catch (e) { /* the share sheet was closed: not a failed check */ } finally { extEnd(); } }
    } catch (e) { console.warn('perf', e); toast(P9(15)); }
    finally { NL.busy = false; HTMLElement.prototype.focus = focus; try { await P.meterStop({}); } catch (e) { /* not running */ } }
  };

  renderWindow = function (force) { // eslint-disable-line no-global-assign
    if (NL.failed) return orig.renderWindow(force);
    const rows = $('#rows'); if (!rows || !UI.list || !UI.list.length) return;
    UI.vr.pre = null;
    rows.style.paddingTop = (UI.list.length * UI.vr.rh) + 'px';
    if (force === true && NL.list === UI.list && !!UI.selMode === NL.sel) sync(); else later(); // a selection change waits until the whole top is rebuilt
  };
  refreshList = function () { // eslint-disable-line no-global-assign
    const rows = $('#rows'); if (rows && !NL.failed && UI.route === 'books' && !computeList().length) rows.style.height = rows.style.width = '';
    orig.refreshList.apply(this, arguments);
    const r2 = $('#rows');
    if (NL.ghost && DB.unlocked && UI.route === 'books' && !computeList().length) release(false); // really no records: nothing to wait for
    if (!NL.failed && r2 && r2.classList.contains('listin') && animLevel() > 1) NL.appear = animLevel() >= 3 ? 'wave' : 'fade';
    later();
  };
  // selection: only the tapped row and the selection bar change (the page version looks for the row element, which does not exist here)
  toggleSel = function (u) { // eslint-disable-line no-global-assign
    if (NL.failed || !(isWide() || UI.selMode)) return orig.toggleSel(u);
    if (UI.sel.has(u)) UI.sel.delete(u); else UI.sel.add(u);
    if (!isWide() && UI.sel.size === 0 && UI.selMode) { clearSel(); return; }
    renderSelbar(); later();
  };
  tabAnim = function (w, dir) { orig.tabAnim(w, dir); if (!NL.failed && animLevel() >= 3) { later(); requestAnimationFrame(() => call('slide', { dir: dir < 0 ? -1 : 1 })); } }; // eslint-disable-line no-global-assign

  // the page scrolls (slider, jump button, header swipe, restored place) -> move the native list
  document.addEventListener('scroll', e => {
    const tw = e.target; if (NL.failed || !NL.shown || !tw || tw.id !== 'tw' || NL.list !== UI.list) return; // a new list: sync() brings the position with it
    if (Math.abs(tw.scrollTop - NL.y) > 1 || Math.abs(tw.scrollLeft - NL.x) > 1) { NL.y = tw.scrollTop; NL.x = tw.scrollLeft; rowsAt(NL.y); call('scrollTo', { x: NL.x, y: NL.y }); }
  }, { capture: true, passive: true });

  // the native list scrolls under the finger -> keep the page (header, + button, slider, jump button) in step
  P.addListener('scroll', p => {
    const tw = $('#tw'); if (!tw || p.gen !== NL.gen) return;
    UI.lastScroll = Date.now();
    if (NL.held) { NL.pending = p; return; }
    follow(tw, p);
  });
  const follow = (tw, p) => { tw.scrollTop = p.y; tw.scrollLeft = p.x; NL.y = tw.scrollTop; NL.x = tw.scrollLeft; };
  // the slider is held: like on the page, the + and jump buttons do not react to this scrolling
  P.addListener('rail', p => {
    UI.vr.drag = NL.held = !!p.on; if (p.on) return;
    const at = NL.pending, tw = $('#tw'); NL.pending = null;
    if (at && tw && at.gen === NL.gen) follow(tw, at);
    updateRail(); later();
  });
  // Android shows a row it has no contents for: send it (again), whatever the reason
  P.addListener('need', p => { if (p.gen === NL.gen) near(p.from, p.to, true); });
  const fake = (u, cb) => { const tr = { dataset: { u } }; return { closest: s => s === '.tr' ? tr : (s === '[data-cb]' && cb ? tr : null) }; };
  P.addListener('down', () => { const a = document.activeElement; if (a && a.tagName === 'INPUT') a.blur(); });
  P.addListener('tap', p => { onRowClick({ target: fake(p.uuid, p.cb) }); later(); });
  P.addListener('long', p => { if (navigator.vibrate) navigator.vibrate(20); enterSelMode(p.uuid); later(); });
  P.addListener('empty', () => { if (UI.card && isWide()) closeCard(false); });

  // closing a window or the side menu: the page takes it away at once and Android moves a picture of it (see snap / leave in the plugin).
  // Anything unusual (keyboard open, window still moving, no picture) and the page closes it the old way.
  const fly = { on: true, asked: 0, used: 0, wait: 0, pending: null, until: 0 };
  NL.fly = fly;
  const oldWay = el => {
    if (el.classList.contains('drawerwrap')) { el.classList.add('go', 'out'); setTimeout(() => el.remove(), 200); } else { el.classList.add('out'); setTimeout(() => el.remove(), 170); }
  };
  window.natClose = el => {
    if (!fly.on || animLevel() < 2 || document.hidden || !el.isConnected) return null;
    fly.asked++;
    const drawer = el.classList.contains('drawerwrap');
    const box = el.querySelector(drawer ? '.drawer' : ':scope > .modal'), shade = drawer ? el.querySelector('.dscrim') : el;
    if (!box || !shade || fly.pending || (drawer && !el.classList.contains('go'))) return null;
    const a = document.activeElement;
    if ((a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.readOnly) || window.innerHeight < screen.height * .75) return null; // the keyboard changes the page's size
    if (document.querySelectorAll('.mb, .drawerwrap').length > 1 && el !== [...document.querySelectorAll('.mb, .drawerwrap')].pop()) return null;
    if ([el, box, shade].some(x => x.getAnimations && x.getAnimations().some(n => n.playState === 'running'))) return null;
    const b = box.getBoundingClientRect(), cs = getComputedStyle(box), col = (getComputedStyle(shade).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    if (!b.width || !b.height || col.length < 3) return null;
    const spec = { kind: drawer ? 'drawer' : el.classList.contains('center') ? 'center' : 'sheet', x: b.left, y: b.top, w: b.width, h: b.height,
      r: parseFloat(drawer ? cs.borderTopRightRadius : cs.borderTopLeftRadius) || 0, dr: col[0], dg: col[1], db: col[2], da: col.length > 3 ? col[3] : 1 };
    const job = fly.pending = { stale: false };
    el.style.pointerEvents = 'none';
    return (async () => {
      const t0 = performance.now(); let res = null;
      try { res = await Promise.race([P.snap({}), new Promise(r => setTimeout(r, 150, null))]); } catch (e) { /* the old way below */ }
      fly.pending = null;
      if (!res || !res.ok || job.stale || !el.isConnected) { P.cut({}).catch(() => {}); if (el.isConnected) oldWay(el); return; }
      fly.used++; fly.wait += performance.now() - t0;
      el.remove();
      fly.until = performance.now() + 450;
      P.leave(spec).catch(() => { P.cut({}).catch(() => {}); });
    })();
  };
  // another window appears while this one is leaving: the picture must not cover it
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1 || !(n.classList.contains('mb') || n.classList.contains('drawerwrap'))) continue;
      if (fly.pending) fly.pending.stale = true;
      else if (performance.now() > fly.until) return;   // nothing is leaving
      fly.until = 0; P.cut({}).catch(() => {});
      return;
    }
  }).observe(document.body, { childList: true });

  new MutationObserver(list => {
    for (const m of list) {
      const t = m.target; if (t.id === 'sthumb' || t.id === 'sbub' || (t.parentNode && t.parentNode.id === 'sbub')) continue;
      if (m.type === 'attributes' && m.oldValue === t.getAttribute(m.attributeName)) continue;
      return later();
    }
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'style', 'data-theme', 'data-font'] });
  for (const ev of ['resize', 'orientationchange', 'transitionend', 'animationend']) window.addEventListener(ev, later, true);
  // back from the background: if the PIN is about to be asked, the list stays hidden until the lock screen is there; otherwise it is placed again
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { NL.left = Date.now(); return; }
    if (DB.unlocked && Auth.hasPin() && H.autolock > 0 && NL.left && Date.now() - NL.left >= H.autolock * 1000) NL.hold = Date.now() + 8000;
    NL.frame = ''; later();
  });
  window.natPicture = () => !NL.failed && NL.shown;   // the bars keep the page's colours while a picture of the screen covers the return
  later();
})();
