'use strict';
/* TRIAL: the rows of the records list are drawn by Android (native RecyclerView under the transparent page).
   The header and the slider are drawn by Android too (the page's ones are unseen but keep their logic and the header's touches);
   tabs, tiles, search, menus, card and selection bar stay the page's own. */
(function () {
  if (!(Native.cap && Capacitor.getPlatform() === 'android')) return;
  const P = Native.plugin('GaznaList') || Native.cap.registerPlugin('GaznaList');
  const root = document.documentElement, orig = { renderWindow, refreshList, tabAnim, toggleSel };
  const NL = { handles: new Map(), sets: new Map(), sent: new Map(), records: null, job: null, appear: '', next: 1, list: null, cid: 0, rev: null, gen: 0, style: '', head: '', frame: '', state: '', x: 0, y: 0, q: 0, shown: false, drawn: false, failed: false };
  // the splash stays until the first rows are really on screen (app.js asks)
  window.natPending = () => !NL.failed && !NL.drawn && DB.unlocked && UI.route === 'books' && !(UI._lastKey !== undefined && UI.list && !UI.list.length);

  const fail = e => { // any native error: fall back to the ordinary page list
    console.warn('natlist', e); if (NL.failed) return; NL.failed = true; root.classList.remove('natlist');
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
  function pump() { // the rest of the tab goes over in one piece, right after the rows on screen
    const j = NL.job; NL.job = null; if (!j || NL.failed) return;
    const put = collect(j.list, j.cols, j.cid, 0, j.list.length, []);
    if (put.length) call('rows', { cid: j.cid, put });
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

  function sync() {
    NL.q = 0; if (NL.failed) return;
    const tw = $('#tw'), rows = $('#rows'), th = $('#th');
    const on = !!(DB.unlocked && UI.route === 'books' && tw && rows && th && UI.list && UI.list.length && !document.querySelector('.lockscr'));
    if (!on) {
      if (rows && UI.route === 'books' && (!UI.list || !UI.list.length)) rows.style.height = rows.style.width = '';
      if (NL.shown) { NL.shown = false; NL.frame = ''; root.classList.remove('natlist'); call('frame', { shown: false }); }
      return;
    }
    if (!root.classList.contains('natlist')) root.classList.add('natlist'); // only on a change: every class write wakes the observer
    const cols = tableCols(), rh = UI.vr.rh || rowHeightPx(), cs = getComputedStyle(root), v = n => cs.getPropertyValue(n).trim();
    const b = tw.getBoundingClientRect(), hh = th.offsetHeight, total = layout(cols).total + sideInset();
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
      const msg = { appear: NL.appear }; NL.appear = '';
      if (rehead) msg.head = head;
      if (restyle) msg.style = style;
      if (changed) msg.data = { cid, put, order: list.map(r => handle(r.uuid)), gen: ++NL.gen };
      if (moved || changed) msg.scroll = { x: NL.x, y: NL.y };
      const sent = call('apply', msg); if (changed) sent.then(() => { NL.drawn = true; });
      if (changed) { NL.list = list; NL.cid = cid; NL.cl = cols; NL.rev = DB.rev; const idle = !NL.job; NL.job = { list, cols, cid }; if (idle) setTimeout(pump, 320); } // after the tab animation, not in the middle of it
    } else {
      if (put.length) call('rows', { cid, put });
      if (moved) call('scrollTo', { x: NL.x, y: NL.y });
    }
    const st = { sel: [...UI.sel].map(handle), cur: UI.card && UI.card.uuid ? handle(UI.card.uuid) : -1, hl: UI.hlU ? handle(UI.hlU) : -1 };
    const sts = JSON.stringify(st); if (sts !== NL.state) { NL.state = sts; call('state', st); }

    // touches go to the native list only when nothing of the page (drawer, dialog, card ...) covers it
    const top = b.top + hh, ah = b.bottom - top;
    const hit = (fx, fy) => { const e = document.elementFromPoint(b.left + b.width * fx, top + ah * fy); return !!e && tw.contains(e); };
    const active = ah > 0 && [[.04, .03], [.5, .03], [.04, .5], [.5, .5], [.04, .9]].every(p => hit(p[0], p[1]));
    const frame = { shown: true, active, x: b.left, y: b.top, w: b.width, h: Math.max(0, b.height), head: hh, rail: railSpec(b), holes: holes(), bg: v('--bg'), surface: v('--surface'), snap: !Auth.hasPin() };   // no picture of a locked archive is kept
    const fs = JSON.stringify(frame); if (fs !== NL.frame) { NL.frame = fs; call('frame', frame); }

    NL.shown = true;
  }
  const later = () => { if (!NL.q) NL.q = requestAnimationFrame(sync); };

  // the smoothness check (Settings): the app goes through its screens by itself and counts late frames; no record is changed
  const PERF = {
    ru: ['Проверка плавности', 'Программа сама открывает и закрывает все свои экраны', 'Идёт проверка, не трогайте экран', 'Отправить', 'Закрыть', 'Прокрутка вниз', 'Прокрутка вбок', 'Вкладка', 'Карточка', 'Закреплённая карточка', 'Боковое меню', 'кадров', 'с опозданием', 'самый долгий', 'за', 'Не получилось проверить', 'открытие', 'закрытие', 'пропущено (нет записей)', 'Раздел', 'пропущено (нет закреплённых)'],
    tk: ['Ýumşaklyk barlagy', 'Programma ähli ekranlaryny özi açyp ýapýar', 'Barlanýar, ekrana degmäň', 'Ibermek', 'Ýapmak', 'Aşak aýlamak', 'Gapdala aýlamak', 'Bölüm goýmasy', 'Kartoçka', 'Berkidilen kartoçka', 'Gapdal menýu', 'kadr', 'gijä galan', 'iň uzyny', 'wagty', 'Barlap bolmady', 'açylyşy', 'ýapylyşy', 'geçildi (ýazgy ýok)', 'Bölüm', 'geçildi (berkidilen ýok)'],
    en: ['Smoothness check', 'The app opens and closes all of its screens by itself', 'Checking, do not touch the screen', 'Send', 'Close', 'Scrolling down', 'Scrolling sideways', 'Tab', 'Card', 'Pinned card', 'Side menu', 'frames', 'late', 'longest', 'in', 'The check failed', 'opening', 'closing', 'skipped (no records)', 'Screen', 'skipped (nothing pinned)'],
  };
  const P9 = i => (PERF[LANG] || PERF.en)[i];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const drawn = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.perfRow = () => NL.failed ? null : [P9(0), P9(1)];
  window.perfCheck = async function () {
    if (NL.busy) return; NL.busy = true;
    const lines = [], tab = UI.tab; let info = null;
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
      await part(`${P9(10)}, ${P9(16)}`, () => openMenu());
      await part(`${P9(10)}, ${P9(17)}`, () => { const s = $('.dscrim'); if (s) s.click(); });
      if (H.repOn !== false) await screen(t('nav_reports'), 'reports');
      await screen(t('nav_stats'), 'stats');
      await screen(t('nav_import'), 'ie');
      await screen(t('nav_trash'), 'trash');
      await screen(t('nav_settings'), 'settings');
      await screen(t('set_columns'), 'columns', 'settings');
      goRoute('settings'); await wait(700);
      await screen(t('set_backup'), 'backup', 'settings');
      await screen(t('nav_books'), 'books');
      const text = [`Gazna ${APP_VERSION} · ${info.phone} · ${Math.round(info.hz)} Hz`, ...(window.natCardOn ? [`${P9(8)}: ${natCardOn() ? 'Android' : 'WebView'}`] : []), ...lines].join('\n');
      const send = await ask({ title: P9(0), html: `<div class="hint" style="padding:4px 0;white-space:pre-line;max-height:55vh;overflow:auto">${esc(text)}</div>`, buttons: [{ label: P9(4), v: null }, { label: P9(3), v: 1, cls: 'b1' }] });
      if (send) { extBegin(); try { await Native.plugin('Share').share({ text }); } finally { extEnd(); } }
    } catch (e) { console.warn('perf', e); toast(P9(15)); }
    finally { NL.busy = false; try { await P.meterStop({}); } catch (e) { /* not running */ } }
  };

  renderWindow = function (force) { // eslint-disable-line no-global-assign
    if (NL.failed) return orig.renderWindow(force);
    const rows = $('#rows'); if (!rows || !UI.list || !UI.list.length) return;
    UI.vr.pre = null;
    rows.style.paddingTop = (UI.list.length * UI.vr.rh) + 'px';
    if (force === true && NL.list === UI.list) sync(); else later();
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
  document.addEventListener('visibilitychange', later);
  later();
})();
