'use strict';
/* TRIAL: the rows of the records list are drawn by Android (native RecyclerView under the transparent page).
   Header, tabs, tiles, search, menus, card and selection bar stay the page's own; only renderWindow() is replaced. */
(function () {
  if (!(Native.cap && Capacitor.getPlatform() === 'android')) return;
  const P = Native.plugin('GaznaList') || Native.cap.registerPlugin('GaznaList');
  const root = document.documentElement, orig = { renderWindow, refreshList, tabAnim, toggleSel };
  const NL = { handles: new Map(), sigs: new Map(), next: 1, list: null, cols: '', rev: null, gen: 0, style: '', frame: '', state: '', x: 0, y: 0, q: 0, shown: false, failed: false };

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
    for (const c of cols) out.push({ t: c.kind === 'id' ? 1 : c.key === 'inv' ? 2 : c.kind === 'number' ? 4 : c.kind === 'check' ? 5 : 3, w: colW(c), s: SL[c.kind === 'id' ? 'id' : c.key === 'inv' ? 'inv' : '-'] !== undefined });
    return out;
  }
  function sendData(cols) {
    const list = UI.list, colSig = cols.map(c => c.key + ':' + c.kind).join('|') + '|' + LANG;
    if (NL.list === list && NL.cols === colSig && NL.rev === DB.rev) return;
    const reset = NL.cols !== colSig; if (reset) NL.sigs.clear();
    const fresh = NL.rev !== DB.rev || reset, put = [], order = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      const r = list[i], h = handle(r.uuid); order[i] = h;
      if (!fresh && NL.sigs.has(h)) continue;
      const row = [h, r.uuid, r.pin ? 1 : 0];
      for (const c of cols) row.push(c.kind === 'check' ? (r[c.key] ? 1 : 0) : c.kind === 'id' ? String(r.id) : String(cellText(c, r) ?? '').replace(/[ \t\r\n\f]+/g, ' ').replace(/^ | $/g, ''));
      const sig = JSON.stringify(row);
      if (NL.sigs.get(h) !== sig) { NL.sigs.set(h, sig); put.push(row); }
    }
    NL.list = list; NL.cols = colSig; NL.rev = DB.rev;
    call('data', { reset, put, order, gen: ++NL.gen });
  }

  // elements of the page that sit on top of the list and must keep their own touches
  function holes() {
    const out = [];
    for (const s of ['.fab', '#jmpbtn.on', '#srail']) {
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

  function sync() {
    NL.q = 0; if (NL.failed) return;
    const tw = $('#tw'), rows = $('#rows'), th = $('#th');
    const on = !!(DB.unlocked && UI.route === 'books' && tw && rows && th && UI.list && UI.list.length && !document.querySelector('.lockscr, #splash:not(.out)'));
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
      cols: colSpec(cols), rowH: rh, font: textPx(), level: animLevel(), inl: sideInset(), dark: root.dataset.theme === 'dark',
      maxX: Math.max(0, tw.scrollWidth - tw.clientWidth), padBottom: Math.max(0, tw.scrollHeight - hh - UI.list.length * rh),
      colors: { surface: v('--surface'), text: v('--text'), muted: v('--muted'), border: v('--border'), bar: v('--bar'), ok: v('--ok'), outline: v('--outline'), rowHl: v('--row-hl'), rowSel: v('--row-sel'), accent: v('--accent'), accentText: v('--accent-text') },
    };
    const ss = JSON.stringify(style), restyle = ss !== NL.style; if (restyle) { NL.style = ss; call('style', style); }
    sendData(cols);
    const st = { sel: [...UI.sel].map(handle), cur: UI.card && UI.card.uuid ? handle(UI.card.uuid) : -1, hl: UI.hlU ? handle(UI.hlU) : -1 };
    const sts = JSON.stringify(st); if (sts !== NL.state) { NL.state = sts; call('state', st); }

    // touches go to the native list only when nothing of the page (drawer, dialog, card ...) covers it
    const top = b.top + hh, ah = b.bottom - top;
    const hit = (fx, fy) => { const e = document.elementFromPoint(b.left + b.width * fx, top + ah * fy); return !!e && tw.contains(e); };
    const active = ah > 0 && [[.04, .03], [.5, .03], [.04, .5], [.5, .5], [.04, .9]].every(p => hit(p[0], p[1]));
    const frame = { shown: true, active, x: b.left, y: top, w: b.width, h: Math.max(0, ah), holes: holes(), bg: v('--bg') };
    const fs = JSON.stringify(frame); if (fs !== NL.frame) { NL.frame = fs; call('frame', frame); }

    if (!NL.shown || restyle || Math.abs(tw.scrollTop - NL.y) > 1 || Math.abs(tw.scrollLeft - NL.x) > 1) { NL.y = tw.scrollTop; NL.x = tw.scrollLeft; call('scrollTo', { x: NL.x, y: NL.y }); }
    NL.shown = true;
  }
  const later = () => { if (!NL.q) NL.q = requestAnimationFrame(sync); };

  renderWindow = function (force) { // eslint-disable-line no-global-assign
    if (NL.failed) return orig.renderWindow(force);
    const rows = $('#rows'); if (!rows || !UI.list || !UI.list.length) return;
    UI.vr.pre = null;
    rows.style.paddingTop = (UI.list.length * UI.vr.rh) + 'px';
    if (force === true) sync(); else later();
  };
  refreshList = function () { // eslint-disable-line no-global-assign
    const rows = $('#rows'); if (rows && !NL.failed && UI.route === 'books' && !computeList().length) rows.style.height = rows.style.width = '';
    orig.refreshList.apply(this, arguments);
    const r2 = $('#rows');
    if (!NL.failed && r2 && r2.classList.contains('listin') && animLevel() > 1) { sync(); if (NL.shown) call('appear', { wave: animLevel() >= 3 }); }
    later();
  };
  // selection: only the tapped row and the selection bar change (the page version looks for the row element, which does not exist here)
  toggleSel = function (u) { // eslint-disable-line no-global-assign
    if (NL.failed || !(isWide() || UI.selMode)) return orig.toggleSel(u);
    if (UI.sel.has(u)) UI.sel.delete(u); else UI.sel.add(u);
    if (!isWide() && UI.sel.size === 0 && UI.selMode) { clearSel(); return; }
    renderSelbar(); later();
  };
  tabAnim = function (w, dir) { orig.tabAnim(w, dir); if (!NL.failed && animLevel() >= 3) call('slide', { dir: dir < 0 ? -1 : 1 }); }; // eslint-disable-line no-global-assign

  // the page scrolls (slider, jump button, header swipe, restored place) -> move the native list
  document.addEventListener('scroll', e => {
    const tw = e.target; if (NL.failed || !NL.shown || !tw || tw.id !== 'tw') return;
    if (Math.abs(tw.scrollTop - NL.y) > 1 || Math.abs(tw.scrollLeft - NL.x) > 1) { NL.y = tw.scrollTop; NL.x = tw.scrollLeft; call('scrollTo', { x: NL.x, y: NL.y }); }
  }, { capture: true, passive: true });

  // the native list scrolls under the finger -> keep the page (header, + button, slider, jump button) in step
  P.addListener('scroll', p => {
    const tw = $('#tw'); if (!tw || p.gen !== NL.gen) return;
    UI.lastScroll = Date.now();
    tw.scrollTop = p.y; tw.scrollLeft = p.x; NL.y = tw.scrollTop; NL.x = tw.scrollLeft;
  });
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
