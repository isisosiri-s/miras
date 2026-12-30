'use strict';
/* TRIAL: the rows of the records list are drawn by Android (native RecyclerView under the transparent page).
   The header and the slider are drawn by Android too (the page's ones are unseen but keep their logic and the header's touches);
   tabs, tiles, search, menus, card and selection bar stay the page's own. */
(function () {
  if (!(Native.cap && Capacitor.getPlatform() === 'android')) return;
  const P = Native.plugin('GaznaList') || Native.cap.registerPlugin('GaznaList');
  const root = document.documentElement, orig = { renderWindow, refreshList, tabAnim, toggleSel };
  const NL = { handles: new Map(), sets: new Map(), sent: new Map(), records: null, job: null, appear: '', next: 1, list: null, cid: 0, rev: null, gen: 0, style: '', head: '', frame: '', state: '', sel: false, top: 0, lockMs: null, hold: 0, left: 0, pt: 0, x: 0, y: 0, q: 0, shown: false, drawn: false, failed: false, ghost: null };
  // the splash stays until the first rows are really on screen (app.js asks)
  window.natPending = () => !NL.failed && !NL.drawn && DB.unlocked && UI.route === 'books' && !(UI._lastKey !== undefined && UI.list && !UI.list.length);

  const fail = e => { // any native error: fall back to the ordinary page list
    console.warn('natlist', e); if (NL.failed) return; NL.failed = true; root.classList.remove('natlist', 'nattop'); unghost();
    const rows = $('#rows'); if (rows) { rows.style.height = rows.style.width = rows.style.paddingTop = ''; }
    if (UI.vr) UI.vr.from = -1; P.frame({ shown: false }).catch(() => {}); if (UI.route === 'books') orig.refreshList();
  };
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
    for (const s of ['.fab', '#jmpbtn.on']) {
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

  // the buttons, tiles and kind tabs above the list: measured on the page, drawn by Android (the page's own stay, unseen, for the touches)
  const argb = s => {
    const m = /^rgba?\(([^)]+)\)/.exec(s) || /^color\(srgb ([^)]+)\)/.exec(s); if (!m) return null;
    const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number), k = s[0] === 'c' ? 255 : 1, a = p.length > 3 ? p[3] : 1;
    return a ? '#' + [a * 255, p[0] * k, p[1] * k, p[2] * k].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('') : null;
  };
  const r1 = v => Math.round(v * 10) / 10;
  const geom = b => ({ x: r1(b.left), y: r1(b.top), w: r1(b.width), h: r1(b.height) });
  function iconShapes(svg) {
    return [...svg.querySelectorAll('path,circle,rect')].map(e => {
      const cs = getComputedStyle(e), o = {}, n = a => +e.getAttribute(a) || 0;
      if (e.tagName === 'path') o.d = e.getAttribute('d');
      else if (e.tagName === 'circle') o.circle = [n('cx'), n('cy'), n('r')];
      else o.d = `M${n('x')} ${n('y')}h${n('width')}v${n('height')}h${-n('width')}z`;
      const f = argb(cs.fill), l = argb(cs.stroke);
      if (f) o.fill = f;
      if (l) { o.line = l; o.lw = parseFloat(cs.strokeWidth) || 1; o.round = cs.strokeLinecap === 'round'; }
      return o;
    });
  }
  function scrape(el, out, g, op, isRoot) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || el.classList.contains('vpill')) return;
    if (!isRoot) op *= +cs.opacity; // the roots are made unseen by us: their own opacity does not count
    const b = el.getBoundingClientRect();
    if (el.tagName === 'svg') { const v = (el.getAttribute('viewBox') || '0 0 24 24').split(/\s+/).map(Number); if (b.width) out.push({ t: 2, g, o: op, ...geom(b), vw: v[2], vh: v[3], s: iconShapes(el) }); return; }
    if (b.width && b.height) {
      const fill = argb(cs.backgroundColor), lw = parseFloat(cs.borderTopWidth) || 0, line = lw && cs.borderTopStyle !== 'none' ? argb(cs.borderTopColor) : null;
      if (fill || line) out.push({ t: 0, g, o: op, ...geom(b), r: parseFloat(cs.borderTopLeftRadius) || 0, ...(fill ? { fill } : {}), ...(line ? { line, lw } : {}) });
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) scrape(n, out, g, op, false);
      else if (n.nodeType === 3 && n.textContent.trim()) {
        const rg = document.createRange(); rg.selectNodeContents(n); const tb = rg.getBoundingClientRect(); if (!tb.width) continue;
        const clip = cs.overflow === 'hidden' ? Math.min(tb.width, b.width) : tb.width;
        out.push({ t: 1, g, o: op, ...geom(tb), w: r1(clip), tw: r1(tb.width), s: n.textContent.replace(/\s+/g, ' '), fs: parseFloat(cs.fontSize), fw: +cs.fontWeight || 400, c: argb(cs.color), tnum: cs.fontVariantNumeric.includes('tabular') });
      }
    }
  }
  function topSpec() {
    if (IS_PC) return null;
    const row = $('#vtabs .vtrow');
    if (row && row.scrollWidth > row.clientWidth + 1) return null; // a strip that scrolls sideways stays the page's own
    const items = [], press = []; let pill = null, g = 0;
    for (const e of $$('#mbMenu, #tbRec, #tbPin, #chips .ftile, #vtabs .vtrow')) {
      const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue;
      let op = 1; for (let p = e.parentElement; p && p !== root; p = p.parentElement) op *= +getComputedStyle(p).opacity;
      g++;
      const before = items.length;
      scrape(e, items, g, op, true);
      if (e !== row) press.push([g, b.left, b.top, b.width, b.height, e.classList.contains('ftile') ? .97 : .9]);
      else {
        const p = row.querySelector('.vpill');
        if (p) {
          const ps = getComputedStyle(p), drag = row.classList.contains('drag');
          pill = { at: before + (argb(getComputedStyle(row).backgroundColor) ? 1 : 0), x: r1(b.left + row.clientLeft + (parseFloat(p.style.left) || 0)), y: r1(b.top + row.clientTop + p.offsetTop), w: r1(parseFloat(p.style.width) || p.offsetWidth), h: p.offsetHeight, fill: argb(ps.backgroundColor), o: op * ps.opacity, sy: drag ? (animLevel() >= 3 ? 1.14 : 1.1) : 1, glide: !drag && animLevel() > 1 };
        }
      }
    }
    return items.length ? { items, press, pill } : null;
  }
  // after the PIN: the lock screen stays over the app until the rows are really drawn, so no empty screen is seen in between
  function unghost() { if (NL.ghost) { NL.ghost.remove(); NL.ghost = null; } }
  window.natGhost = () => {
    const s = $('.lockscr'); if (NL.failed || NL.ghost || !s) return;
    const g = s.cloneNode(true); g.classList.add('natghost'); g.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    document.body.appendChild(g); NL.ghost = g; NL.drawn = false; NL.list = null;
    setTimeout(unghost, 1500); // whatever happens, it does not stay
  };

  function sync() {
    NL.q = 0; if (NL.failed) return;
    // how long the app may stay in the background before the PIN is asked (Android keeps or drops the picture of the screen by it)
    const lockMs = DB.unlocked && Auth.hasPin() && H.autolock >= 0 ? H.autolock * 1000 : -1;
    if (lockMs !== NL.lockMs) { NL.lockMs = lockMs; call('guard', { lockMs }); }
    if (NL.hold && (document.querySelector('.lockscr:not(.natghost)') || !DB.unlocked || Date.now() > NL.hold)) NL.hold = 0;
    const tw = $('#tw'), rows = $('#rows'), th = $('#th');
    const on = !!(!NL.hold && DB.unlocked && UI.route === 'books' && tw && rows && th && UI.list && UI.list.length && !document.querySelector('.lockscr:not(.natghost)'));
    if (NL.ghost && DB.unlocked && $('#main') && (UI.route !== 'books' || (UI.list && !UI.list.length))) unghost();
    if (!on) {
      if (rows && UI.route === 'books' && (!UI.list || !UI.list.length)) rows.style.height = rows.style.width = '';
      if (NL.shown) { NL.shown = false; NL.frame = ''; const had = root.classList.contains('nattop'); root.classList.remove('natlist', 'nattop'); call('frame', { shown: false, sync: had || undefined }); }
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
      const sent = call('apply', msg); if (changed) sent.then(() => { NL.drawn = true; if (NL.ghost) requestAnimationFrame(() => requestAnimationFrame(unghost)); });
      if (changed) { NL.list = list; NL.cid = cid; NL.cl = cols; NL.rev = DB.rev; NL.job = { list, cols, cid, i: 0 }; clearTimeout(NL.pt); NL.pt = setTimeout(pump, 480); } // after the tab animation, not in the middle of it
    } else {
      if (put.length) call('rows', { cid, put });
      if (moved) call('scrollTo', { x: NL.x, y: NL.y });
    }
    const st = { sel: [...UI.sel].map(handle), cur: UI.card && UI.card.uuid ? handle(UI.card.uuid) : -1, hl: UI.hlU ? handle(UI.hlU) : -1 };
    const sts = JSON.stringify(st); if (sts !== NL.state) { NL.state = sts; call('state', { ...st, sync: sync1 }); }

    // touches go to the native list only when nothing of the page (drawer, dialog, card ...) covers it
    const top = b.top + hh, ah = b.bottom - top;
    const hit = (fx, fy) => { const e = document.elementFromPoint(b.left + b.width * fx, top + ah * fy); return !!e && tw.contains(e); };
    const active = ah > 0 && [[.04, .03], [.5, .03], [.04, .5], [.5, .5], [.04, .9]].every(p => hit(p[0], p[1]));
    const frame = { shown: true, active, x: b.left, y: b.top, w: b.width, h: Math.max(0, b.height), head: hh, rail: railSpec(b), holes: holes(), bg: v('--bg'), surface: v('--surface'), top: topSpec() };
    const fs = JSON.stringify(frame), nt = root.classList.contains('nattop');
    // on: Android draws first, then the page's own become unseen; off: the page shows its own, and Android drops its copy in that same frame
    if (nt && !frame.top) root.classList.remove('nattop');
    if (fs !== NL.frame) {
      NL.frame = fs; const sent = call('frame', { ...frame, sync: sync1 || !NL.shown || (nt && !frame.top) || undefined });
      if (!nt && frame.top) sent.then(() => { if (NL.shown && NL.frame === fs) root.classList.add('nattop'); });
    }

    NL.shown = true;
  }
  const later = () => { if (!NL.q) NL.q = requestAnimationFrame(sync); };

  // the smoothness check (Settings): the app goes through its screens by itself and counts late frames; no record is changed
  const PERF = {
    ru: ['Проверка плавности', 'Программа сама открывает и закрывает все свои экраны', 'Идёт проверка, не трогайте экран', 'Отправить', 'Закрыть', 'Прокрутка вниз', 'Прокрутка вбок', 'Вкладка', 'Карточка', 'Закреплённая карточка', 'Боковое меню', 'кадров', 'с опозданием', 'самый долгий', 'за', 'Не получилось проверить', 'открытие', 'закрытие', 'пропущено (нет записей)', 'Раздел', 'пропущено (нет закреплённых)', 'Поиск', 'Фильтр', 'Сортировка по колонке', 'Фильтр по колонке', 'Меню колонки', 'Режим выделения', 'Ползунок', 'Кнопка вверх/вниз', 'Новая запись (без сохранения)', 'Стрелки в карточке', 'Изменить вид', 'Прокрутка раздела', 'Окно новой папки', 'Окно экспорта', 'Смена темы'],
    tk: ['Ýumşaklyk barlagy', 'Programma ähli ekranlaryny özi açyp ýapýar', 'Barlanýar, ekrana degmäň', 'Ibermek', 'Ýapmak', 'Aşak aýlamak', 'Gapdala aýlamak', 'Bölüm goýmasy', 'Kartoçka', 'Berkidilen kartoçka', 'Gapdal menýu', 'kadr', 'gijä galan', 'iň uzyny', 'wagty', 'Barlap bolmady', 'açylyşy', 'ýapylyşy', 'geçildi (ýazgy ýok)', 'Bölüm', 'geçildi (berkidilen ýok)', 'Gözleg', 'Süzgüç', 'Sütün boýunça tertip', 'Sütün süzgüji', 'Sütün menýusy', 'Saýlama tertibi', 'Ýörite slaýder', 'Ýokary/aşak düwmesi', 'Täze ýazgy (saklanmaýar)', 'Kartoçkadaky oklar', 'Görnüşini üýtget', 'Bölümi aýlamak', 'Täze bukja penjiresi', 'Eksport penjiresi', 'Temany çalyşmak'],
    en: ['Smoothness check', 'The app opens and closes all of its screens by itself', 'Checking, do not touch the screen', 'Send', 'Close', 'Scrolling down', 'Scrolling sideways', 'Tab', 'Card', 'Pinned card', 'Side menu', 'frames', 'late', 'longest', 'in', 'The check failed', 'opening', 'closing', 'skipped (no records)', 'Screen', 'skipped (nothing pinned)', 'Search', 'Filter', 'Sort by column', 'Column filter', 'Column menu', 'Selection mode', 'Slider', 'Up/down button', 'New record (not saved)', 'Card arrows', 'Change kind', 'Scrolling a screen', 'New folder window', 'Export window', 'Theme switch'],
  };
  const P9 = i => (PERF[LANG] || PERF.en)[i];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const drawn = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  // open a window of the page and close it again without choosing anything
  async function windowPart(part, label, open) {
    const n = UI.layers.length;
    await part(`${P9(label)}, ${P9(16)}`, async () => { open(); await wait(0); });
    if (document.activeElement) document.activeElement.blur();
    if (UI.layers.length > n) await part(`${P9(label)}, ${P9(17)}`, () => history.back());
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
  async function listParts(part, plain) {
    if (!plain) return;
    const was = { q: UI.q, filter: UI.filter, colf: UI.colf, sort: UI.sort };
    const top = () => { const w = $('#tw'); if (w) w.scrollTop = 0; };
    const find = v => () => { const q = $('#q'); q.value = v; UI.q = v; refreshList(); renderTabs(); top(); }; // what typing does, without its short pause
    const word = String(plain.title || plain.inv || '').slice(0, 3);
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
      await part(P9(27), () => P.auto({ rail: true, ms: 2500 }), 250, false);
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
  window.perfRow = () => NL.failed ? null : [P9(0), P9(1)];
  window.perfCheck = async function () {
    if (NL.busy) return; NL.busy = true;
    const lines = [], tab = UI.tab; let info = null;
    const focus = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function () {}; // no keyboard while the check opens its windows
    const unlocked = () => { if (document.hidden || document.querySelector('.lockscr')) throw new Error('interrupted'); };
    // one measured step: `run` starts the action; "in N ms" = until the first frame after it
    const part = async (name, run, pause = 700, timed = true) => {
      unlocked(); await P.meterStart({}); const t0 = performance.now(); await run(); await drawn(); const ms = Math.round(performance.now() - t0);
      await wait(pause); const m = await P.meterStop({}); info = m;
      lines.push(`${name}: ${m.frames} ${P9(11)}, ${P9(12)} ${m.frames ? Math.round(m.late / m.frames * 100) : 0}%, ${P9(13)} ${Math.round(m.worst)} ms${timed ? `, ${P9(14)} ${ms} ms` : ''}`);
    };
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
      const tabs = tabList();
      if (tabs.length > 1) for (const ty of [...tabs.filter(x => x !== UI.tab), UI.tab]) await part(`${P9(7)} «${tabName(ty)}»`, () => switchTab(ty, { top: false }));
      const list = UI.list || [], plain = list.find(r => !r.pin) || list[0];
      if (plain) await card(8, plain); else lines.push(`${P9(8)}: ${P9(18)}`);
      const pinned = list.find(r => r.pin) || DB.records.find(r => isLive(r) && r.pin && tabs.includes(tyOf(r)));
      if (pinned) await card(9, pinned); else lines.push(`${P9(9)}: ${P9(20)}`);
      if (UI.tab !== tab) { switchTab(tab, { top: false }); await wait(700); }
      await listParts(part, plain);
      await part(`${P9(10)}, ${P9(16)}`, () => openMenu());
      await part(`${P9(10)}, ${P9(17)}`, () => { const s = $('.dscrim'); if (s) s.click(); });
      if (H.repOn !== false) {
        await screen(t('nav_reports'), 'reports'); await rollPart(part);
        if ($('#rpFab')) await windowPart(part, 33, () => $('#rpFab').click());
      }
      await screen(t('nav_stats'), 'stats'); await rollPart(part);
      await screen(t('nav_import'), 'ie');
      if ($('#iXlsx')) await windowPart(part, 34, () => $('#iXlsx').click());
      await screen(t('nav_trash'), 'trash'); await rollPart(part);
      await screen(t('nav_settings'), 'settings'); await rollPart(part);
      { const root = document.documentElement, th = root.dataset.theme;
        await part(P9(35), () => { root.dataset.theme = th === 'dark' ? 'light' : 'dark'; });
        await part(P9(35), () => { root.dataset.theme = th; }); }
      await screen(t('set_columns'), 'columns', 'settings');
      goRoute('settings'); await wait(700);
      await screen(t('set_backup'), 'backup', 'settings');
      await screen(t('nav_books'), 'books');
      const text = [`Gazna ${APP_VERSION} · ${info.phone} · ${Math.round(info.hz)} Hz`, ...lines].join('\n');
      const send = await ask({ title: P9(0), html: `<div class="hint" style="padding:4px 0;white-space:pre-line;max-height:55vh;overflow:auto">${esc(text)}</div>`, buttons: [{ label: P9(4), v: null }, { label: P9(3), v: 1, cls: 'b1' }] });
      if (send) { extBegin(); try { await Native.plugin('Share').share({ text }); } finally { extEnd(); } }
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
    tw.scrollTop = p.y; tw.scrollLeft = p.x; NL.y = tw.scrollTop; NL.x = tw.scrollLeft;
  });
  // the slider is held: like on the page, the + and jump buttons do not react to this scrolling
  P.addListener('rail', p => { UI.vr.drag = !!p.on; if (!p.on) updateRail(); });
  // Android shows a row it has no contents for: send it (again), whatever the reason
  P.addListener('need', p => { if (p.gen === NL.gen) near(p.from, p.to, true); });
  const fake = (u, cb) => { const tr = { dataset: { u } }; return { closest: s => s === '.tr' ? tr : (s === '[data-cb]' && cb ? tr : null) }; };
  P.addListener('down', () => { const a = document.activeElement; if (a && a.tagName === 'INPUT') a.blur(); });
  P.addListener('tap', p => { onRowClick({ target: fake(p.uuid, p.cb) }); later(); });
  P.addListener('long', p => { if (navigator.vibrate) navigator.vibrate(20); enterSelMode(p.uuid); later(); });
  P.addListener('empty', () => { if (UI.card && isWide()) closeCard(false); });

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
