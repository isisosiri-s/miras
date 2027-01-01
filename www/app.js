'use strict';
/* Gazna boot, auto-lock, privacy cover, service worker */

// Windows desktop app (Electron): html.pc switches on the Windows / Fluent styles in style.css
const IS_PC = !!(window.GaznaNative && GaznaNative.kind === 'pc');
if (IS_PC) {
  document.documentElement.classList.add('pc');
  // Windows shows a tooltip on hover for icon-only buttons: reuse their aria-label
  document.addEventListener('mouseover', e => {
    const b = e.target.closest && e.target.closest('[aria-label]');
    if (b && !b.title && !b.closest('.toolbar .trow, .actions.nav, .jmpbtn, .drawer, .colhead')) { const l = b.getAttribute('aria-label'); if (l && l !== '…') b.title = l; }
  }, { passive: true });
}

async function afterUnlock() {
  if (window.natGhost) natGhost();
  await Native.setShotBlock(H.shot);
  UI.firstPaint = true; // first list build waits one frame: the app frame appears (and fades in) before the heavy work
  let ls = UI.lockState; UI.lockState = null; // set by doLock (in memory only): restore the screen the person was on
  if (!ls && window.loadSavedUi) ls = window.loadSavedUi(); // app was closed completely: the last screen is kept on the device
  if (ls) {
    UI.q = ls.q || ''; UI.filter = ls.filter; UI.colf = ls.colf || {}; if (ls.rep) Object.assign(UI.rep, ls.rep);
    // every kind keeps its own place and filter; the list is built straight at the saved place (no jump from the top)
    if (ls.tabs) for (const k in ls.tabs) { const st = tabState(k === 'null' ? '' : k); st.filter = ls.tabs[k].filter || 'all'; st.scroll = ls.tabs[k].scroll || 0; st.sq = UI.q; }
    if (ls.tab != null) UI.tab = ls.tab;
    ensureTab(); const st = tabState(UI.tab); UI.filter = ls.route === 'books' ? (ls.filter || st.filter) : st.filter; UI.pendingScroll = ls.tabs && ls.tabs[UI.tab] ? ls.tabs[UI.tab].scroll : ls.scroll;
  }
  mountShell();
  history.replaceState({ root: 1 }, '');
  if (ls) {
    if (ls.route && ls.route !== 'books') { try { goRoute(ls.route); } catch (e) { } }
  }
  if (DB.draft) { const d = DB.draft; DB.draft = null; scheduleSave(); openCard(d.isNew ? null : d.uuid, d.vals, true); }
  setTimeout(() => { try { autoBackupMaybe(); } catch (e) { /* optional */ } }, 5000); // a weekly copy into the chosen folder, if due
  { const q = window._rq; window._rq = null; if (q) setTimeout(() => q.forEach(f => { try { f(); } catch (e) { console.warn('rq', e); } }), 350); } // icon shortcuts / opened files that arrived while the app was locked or starting
}

// things that arrive from Android (icon shortcuts, a file opened with Gazna) wait until the PIN is entered and the app is on screen
function runWhenReady(fn) { if (DB.unlocked && document.getElementById('main')) fn(); else (window._rq = window._rq || []).push(fn); }
async function handleIntent(r) {
  try {
    if (r.kind === 'act') {
      if (r.name === 'new') { if (UI.route !== 'books') goRoute('books'); setTimeout(() => addRecord(), 200); }
      else if (r.name === 'reports') goRoute('reports');
      else if (r.name === 'search') { if (UI.route !== 'books') goRoute('books'); setTimeout(() => { const q = document.getElementById('q'); if (q) q.focus(); }, 300); }
    } else if (r.kind === 'file' && r.b64) {
      const buf = await (await fetch('data:application/octet-stream;base64,' + r.b64)).arrayBuffer();
      const f = new File([buf], r.name || 'file', { type: r.mime || '' });
      if (/\.json$/i.test(f.name) || /json/.test(f.type)) await restoreFromFile(f);
      else await startImport(undefined, f);
    }
  } catch (e) { console.warn('intent', e); toast(t('file_err')); }
}

let _hiddenAt = 0;
function onVisibility() {
  const cover = $('#cover');
  if (document.hidden) {
    if (DB.unlocked) { cover.classList.add('on'); cover.innerHTML = ''; }
    _hiddenAt = Date.now();
    if (DB.unlocked) {
      if (H.autolock === 0 && !(UI.ext && Date.now() < (UI.extMax || 0))) doLock();
      else { flushSave(); try { backupOnLeave(); } catch (e) { /* optional */ } } // with 'lock at once' there is no key left to make a copy
    }
  } else {
    // the PIN is about to be asked: the cover stays until the lock screen is built, so the old screen is not drawn for a moment
    const due = DB.unlocked && H.autolock > 0 && _hiddenAt && Date.now() - _hiddenAt >= H.autolock * 1000;
    if (!due) cover.classList.remove('on');
    if (DB.unlocked) setTimeout(() => { try { autoBackupMaybe(); } catch (e) { /* optional */ } }, 4000);
    if (UI.ext) setTimeout(() => { UI.ext = 0; }, 3000); // back from the picker: it may have been cancelled without any event
    if (due) doLock().finally(() => cover.classList.remove('on'));
    _hiddenAt = 0;
  }
}

document.addEventListener('scroll', () => { UI.lastScroll = Date.now(); }, { capture: true, passive: true });
async function boot() {
  try { if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 4) <= 2) document.documentElement.classList.add('lite'); document.documentElement.dataset.anim = String(animLevel()); } catch (_) { /* ignore */ }
  const t0 = Date.now(), sp = document.getElementById('splash');
  sp.innerHTML = logoSvg(110) + '<b>Gazna</b>';
  const out = () => { if (window.natPending && natPending() && Date.now() - t0 < 5000) return void setTimeout(out, 60); sp.classList.add('out'); setTimeout(() => sp.remove(), 450); };
  const hideSplash = () => setTimeout(out, Math.max(0, (IS_PC ? 0 : 900) - (Date.now() - t0))); // desktop apps open straight away, no held splash
  const ready = await loadHeader();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => { if (DB.unlocked) flushSave(); });
  Native.onBackButton(handleHardwareBack);
  Native.initBars();
  Native.initIntents(r => runWhenReady(() => handleIntent(r)));
  { let lw = window.innerWidth; // the on-screen keyboard only changes the height: no need to rebuild the whole list (it took ~180 ms on a phone every time the search field was tapped)
    window.addEventListener('resize', () => { if (!(DB.unlocked && UI.route === 'books')) return; const w = window.innerWidth; if (w !== lw) { lw = w; refreshList(); } else { renderWindow(false); updateRail(); } }); }
  if (!ready) showSetup();
  else if (!Auth.hasPin()) { await Auth.openPlain(); afterUnlock(); }
  else showLock();
  if ('serviceWorker' in navigator) {
    if (Native.cap) {
      // inside the Android/Windows app the files ship with the app: drop any old cache so updates are always visible
      navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => { });
      if (window.caches) caches.keys().then(ks => ks.forEach(k => caches.delete(k))).catch(() => { });
    } else if (location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
  }
  document.getElementById('cover').innerHTML = logoSvg(96);
  hideSplash();
}
boot();

// 1.3.7: every kind-tab row (columns, import/export, statistics, reports, pick-from-list) opens scrolled so the active tab is fully visible
(() => {
  // 1.3.19: a row that scrolls sideways fades at the edge that has more tabs behind it
  const fade = row => {
    const more = row.scrollWidth > row.clientWidth + 1;
    row.classList.toggle('fade-r', more && row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
    row.classList.toggle('fade-l', more && row.scrollLeft > 1);
  };
  // 1.3.20 phone/tablet: the active pill slides from the previous kind to the new one (the row is rebuilt on every switch, so the last position is remembered per row)
  const lastPill = new Map();
  // 1.3.24: the same pill also lives in the plain .seg switches (settings: language, font size, animation)
  const tabsOf = row => row.classList.contains('seg') ? [...row.children].filter(b => b.tagName === 'BUTTON') : [...row.querySelectorAll('.vtab')];
  const kid = el => el.dataset.ty != null ? el.dataset.ty : el.dataset.v;
  const pillKey = row => row.id || (row.closest('.vtabs') ? 'main' : 'row');
  // a tap glides for longer when the way is longer, with a soft start (a steep start made a long way look like a jerk)
  const EASE = [.4, 0, .2, 1];
  const bez = (x1, y1, x2, y2) => { const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by; return x => { let t = x; for (let i = 0; i < 8; i++) { const f = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(f) < 1e-5 || !d) break; t -= f / d; } return ((ay * t + by) * t + cy) * t; }; };
  const easeF = bez(EASE[0], EASE[1], EASE[2], EASE[3]);
  const lastScr = new Map();
  const durFor = d => Math.round(Math.min(420, 240 + Math.abs(d) * 0.55));
  const slide = (row, on) => {
    try {
      if (document.documentElement.classList.contains('pc')) return;
      const key = pillKey(row), L = on.offsetLeft, W = on.offsetWidth, prev = lastPill.get(key);
      // a tap while the previous glide is still running starts from where the pill is NOW (it used to start from the end of that glide: the pill jumped)
      let curL = prev ? prev.L : 0, curW = prev ? prev.W : 0;
      if (prev && prev.a) { const k = (performance.now() - prev.a.t0) / prev.a.dur; if (k < 1) { const e = easeF(Math.max(0, k)); curL = prev.a.fL + (prev.a.tL - prev.a.fL) * e; curW = prev.a.fW + (prev.a.tW - prev.a.fW) * e; } }
      lastPill.set(key, { L, W, k: kid(on), t: Date.now(), sl: row._slT != null ? row._slT : row.scrollLeft });
      const p = document.createElement('i'); p.className = 'vpill'; p.style.left = L + 'px'; p.style.width = W + 'px';
      row.insertBefore(p, row.firstChild); row.classList.add('hasp');
      const lv = typeof animLevel === 'function' ? animLevel() : 2;
      if (prev && lv > 1 && prev.k !== kid(on) && Date.now() - prev.t < 600000 && (prev.L !== L || prev.W !== W)) {
        // a tap: the pill just glides to the new kind (no stretch, no bounce; the stretched glass look is only for dragging)
        const dur = durFor(L - curL);
        lastPill.get(key).a = { t0: performance.now(), dur, fL: curL, tL: L, fW: curW, tW: W };
        // moved by transform only: the glide then runs apart from the page's own work (left / width made the page lay itself out on every frame)
        p.style.transformOrigin = '0 50%';
        if (p.animate) p.animate([
          { transform: 'translateX(' + (curL - L) + 'px) scaleX(' + (W ? curW / W : 1) + ')' },
          { transform: 'none' }
        ], { duration: dur, easing: 'cubic-bezier(' + EASE.join(',') + ')' });
        // the new label turns light only when the pill is half way, so the colour follows the pill
        row.classList.add('mv'); setTimeout(() => row.classList.remove("mv"), Math.round(dur / 2));
        try { const an = p.getAnimations()[0]; if (an && an.finished) an.finished.then(() => setTimeout(() => resync(row), 40), () => {}); } catch (_) { /* ignore */ }
      }
    } catch (_) { /* the pill is decoration only */ }
  };
  // 1.3.21 phone/tablet: hold the active pill and drag it along the row; the stretched pill follows the finger and the kind switches once, on release, to the nearest one
  document.addEventListener('pointerdown', e => {
    try {
      if (document.documentElement.classList.contains('pc') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const tab = e.target.closest && e.target.closest('.vtab.on, .seg.hasp>button.on'), row = tab && tab.closest('.colstabs.hasp, .seg.hasp'), pill = row && row.querySelector('.vpill'); if (!pill) return;
      const x0 = e.clientX, tabs = tabsOf(row), W = tab.offsetWidth, L0 = tab.offsetLeft, sx = row.scrollLeft;
      let drag = false, near = tab;
      const mv = ev => {
        const dx = ev.clientX - x0;
        if (!drag) { if (Math.abs(dx) < 6) return; drag = true; row.classList.add('drag'); tab.classList.add('dnear'); pill.getAnimations().forEach(a => a.cancel()); pill.style.transition = ''; try { row.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }
        const first = tabs[0], last = tabs[tabs.length - 1];
        // the pill centre travels between the centre of the first and of the last kind (not by the width of the grabbed one), so it reaches the last wide kind exactly
        const c = Math.max(first.offsetLeft + first.offsetWidth / 2, Math.min(last.offsetLeft + last.offsetWidth / 2, L0 + W / 2 + dx + (row.scrollLeft - sx))); let best = tab, bd = 1e9;
        for (const t of tabs) { const d = Math.abs(t.offsetLeft + t.offsetWidth / 2 - c); if (d < bd) { bd = d; best = t; } }
        const cs = tabs.map(t => t.offsetLeft + t.offsetWidth / 2); let bw = tabs[0].offsetWidth;
        if (c >= cs[cs.length - 1]) bw = tabs[tabs.length - 1].offsetWidth; else if (c > cs[0]) { let i = 0; while (cs[i + 1] < c) i++; const f = (c - cs[i]) / (cs[i + 1] - cs[i]); bw = tabs[i].offsetWidth * (1 - f) + tabs[i + 1].offsetWidth * f; } // the pill is as wide as the kind under it, smoothly between two neighbours (not as wide as the one that was grabbed)
        const pw = bw + Math.min(bw * 0.12, 8), pl = c - pw / 2; /* centred on the label also at the first / last kind (it was clamped inside the row and sat 5px off); the stretch is at most 8px */ pill.style.left = pl + 'px'; pill.style.width = pw + 'px'; // as wide as the kind under it, so no label sticks out
        if (best !== near) { near.classList.remove('dnear'); best.classList.add('dnear'); near = best; }
        const vr = row.getBoundingClientRect(); if (ev.clientX > vr.right - 30) row.scrollLeft += 8; else if (ev.clientX < vr.left + 30) row.scrollLeft -= 8;
      };
      const end = (ev, cancel) => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cn);
        if (!drag) return;
        const swallow = c => { if (!c.isTrusted) return; c.preventDefault(); c.stopPropagation(); window.removeEventListener('click', swallow, true); }; window.addEventListener('click', swallow, true); setTimeout(() => window.removeEventListener('click', swallow, true), 400); // only the real finger click is swallowed, never our own to.click()
        const go = !cancel && near !== tab, to = go ? near : tab;
        row.classList.remove('drag');
        pill.style.transition = 'left .22s cubic-bezier(.3,.8,.3,1),width .22s cubic-bezier(.3,.8,.3,1),transform .18s ease,opacity .18s ease,box-shadow .18s ease';
        pill.style.left = to.offsetLeft + 'px'; pill.style.width = to.offsetWidth + 'px';
        if (go) { lastPill.set(pillKey(row), { L: to.offsetLeft, W: to.offsetWidth, k: kid(to), t: Date.now() }); setTimeout(() => { if (row.isConnected) to.click(); }, 200); }
        setTimeout(() => tabs.forEach(t => t.classList.remove('dnear')), 200);
      };
      const up = ev => end(ev, false), cn = ev => end(ev, true);
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cn);
    } catch (_) { /* dragging is an extra, the tap still works */ }
  });
  const reveal = row => {
    const on = row.classList.contains('seg') ? row.querySelector(':scope>button.on') : row.querySelector('.vtab.on'); if (!on) return;
    // the strip scrolls sideways when the kinds do not fit: start from where the previous strip was and glide to the new place together with the pill (setting it at once made the strip jump while the pill was still travelling)
    let tgt = 0;
    if (row.scrollWidth > row.clientWidth + 1) tgt = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2));
    const pv = lastPill.get(pillKey(row)), lv0 = typeof animLevel === 'function' ? animLevel() : 2;
    row._slT = tgt;
    const sk = pillKey(row), sg = lastScr.get(sk);
    // where the strip is scrolled to right now (a previous glide may still be running)
    let sNow = pv ? pv.sl : 0, pNow = pv ? pv.L : 0;
    if (sg) { const k = (performance.now() - sg.t0) / sg.D; if (k < 1) sNow = sg.from + (sg.to - sg.from) * easeF(Math.max(0, k)); }
    if (pv && pv.a) { const k = (performance.now() - pv.a.t0) / pv.a.dur; if (k < 1) pNow = pv.a.fL + (pv.a.tL - pv.a.fL) * easeF(Math.max(0, k)); }
    if (pv && pv.sl != null && lv0 > 1 && Date.now() - pv.t < 600000 && Math.abs(sNow - tgt) > 1 && !document.documentElement.classList.contains('pc')) {
      const from = sNow, t0 = performance.now(), D = durFor(on.offsetLeft - pNow);
      lastScr.set(sk, { t0, D, from, to: tgt });
      row.scrollLeft = from; row._gl = 1;
      const stepS = now => { if (!row.isConnected) { row._gl = 0; return; } const k = Math.min(1, (now - t0) / D), e = easeF(k); row.scrollLeft = from + (tgt - from) * e; if (k < 1) requestAnimationFrame(stepS); else { row._gl = 0; setTimeout(() => resync(row), 30); } };
      requestAnimationFrame(stepS);
    } else row.scrollLeft = tgt;
    row.dataset.rv = '1';
    slide(row, on);
    // late layout shifts (a font or a text size settles after the first paint) are caught by looking again after the strip has settled
    [350, 900, 2000].forEach(ms => setTimeout(() => resync(row), ms));
    fade(row); { let sq = 0; row.addEventListener('scroll', () => { fade(row); if (!sq) sq = requestAnimationFrame(() => { sq = 0; if (!row._gl) resync(row, true); }); }, { passive: true }); }
  };
  let q = 0;
  const run = () => { q = 0; document.querySelectorAll('.colstabs:not([data-rv]), .seg:not([data-rv])').forEach(reveal); if (window._watchTabs) window._watchTabs(); };
  // the pill is made in the same microtask as the rebuilt row, before the first paint (a frame without a pill flickered at every switch)
  new MutationObserver(() => { if (!q) { q = 1; queueMicrotask(run); } }).observe(document.documentElement, { childList: true, subtree: true });
  // the pill keeps its place if the row changes later (font loaded, text size, rotation): it is put back exactly over the active kind and the active kind is kept fully in view
  const resync = (row, keepScroll) => {
    try {
      if (!row.isConnected || row.classList.contains('drag')) return;
      const on = row.classList.contains('seg') ? row.querySelector(':scope>button.on') : row.querySelector('.vtab.on'), p = row.querySelector('.vpill'); if (!on || !p || p.getAnimations().length) return;
      // measured on the screen, not by layout numbers: whatever the reason of a shift, the pill is moved by exactly the difference to the active kind
      const a = on.getBoundingClientRect(), c = p.getBoundingClientRect(), dx = a.left - c.left, dw = a.width - c.width;
      if (Math.abs(dx) > .3 || Math.abs(dw) > .3) { p.style.left = (parseFloat(p.style.left) + dx) + 'px'; p.style.width = (parseFloat(p.style.width) + dw) + 'px'; const k = lastPill.get(pillKey(row)); if (k) { k.L = parseFloat(p.style.left); k.W = parseFloat(p.style.width); } }
      if (!keepScroll && row.scrollWidth > row.clientWidth + 1) { const need = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2)); if (Math.abs(row.scrollLeft - need) > 1 && !row._gl) row.scrollLeft = need; }
    } catch (_) { /* decoration only */ }
  };
  const resyncAll = () => document.querySelectorAll('.colstabs.hasp, .seg.hasp').forEach(resync);
  let rsT = 0; const later = () => { clearTimeout(rsT); rsT = setTimeout(resyncAll, 80); };
  window.addEventListener('resize', later);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', later);
  try { const ro = new ResizeObserver(later); const seen = new WeakSet(); const watch = () => document.querySelectorAll('.colstabs.hasp, .seg.hasp').forEach(r => { if (!seen.has(r)) { seen.add(r); ro.observe(r); r.querySelectorAll('.vtab, :scope>button').forEach(t => ro.observe(t)); } }); window._watchTabs = watch; } catch (_) { /* optional */ }
  window.addEventListener('resize', () => document.querySelectorAll('.colstabs[data-rv]').forEach(fade));
})();
