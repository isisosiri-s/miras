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
}

let _hiddenAt = 0;
function onVisibility() {
  const cover = $('#cover');
  if (document.hidden) {
    if (DB.unlocked) { cover.classList.add('on'); cover.innerHTML = ''; }
    _hiddenAt = Date.now();
    if (DB.unlocked) {
      if (H.autolock === 0 && !(UI.ext && Date.now() < (UI.extMax || 0))) doLock();
      else flushSave();
    }
  } else {
    cover.classList.remove('on');
    if (UI.ext) setTimeout(() => { UI.ext = 0; }, 3000); // back from the picker: it may have been cancelled without any event
    if (DB.unlocked && H.autolock > 0 && _hiddenAt && Date.now() - _hiddenAt >= H.autolock * 1000) doLock();
    _hiddenAt = 0;
  }
}

document.addEventListener('scroll', () => { UI.lastScroll = Date.now(); }, { capture: true, passive: true });
async function boot() {
  try { if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 4) <= 2) document.documentElement.classList.add('lite'); document.documentElement.dataset.anim = String(animLevel()); } catch (_) { /* ignore */ }
  const t0 = Date.now(), sp = document.getElementById('splash');
  sp.innerHTML = logoSvg(110) + '<b>Gazna</b>';
  const hideSplash = () => setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 450); }, Math.max(0, (IS_PC ? 0 : 900) - (Date.now() - t0))); // desktop apps open straight away, no held splash
  const ready = await loadHeader();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => { if (DB.unlocked) flushSave(); });
  Native.onBackButton(handleHardwareBack);
  Native.initBars();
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
  // the list under the kinds dissolves quickly when the kind changes (opacity only, nothing is re-laid out)
  const fadeList = () => { const w = document.getElementById('tw'); if (!w || (typeof animLevel === 'function' && animLevel() < 2)) return; w.classList.remove('tabfade'); void w.offsetWidth; w.classList.add('tabfade'); setTimeout(() => w.classList.remove('tabfade'), 220); };
  const pillKey = row => row.id || (row.closest('.vtabs') ? 'main' : 'row');
  const slide = (row, on) => {
    try {
      if (document.documentElement.classList.contains('pc')) return;
      const key = pillKey(row), L = on.offsetLeft, W = on.offsetWidth, prev = lastPill.get(key);
      lastPill.set(key, { L, W, k: on.dataset.ty, t: Date.now() });
      const p = document.createElement('i'); p.className = 'vpill'; p.style.left = L + 'px'; p.style.width = W + 'px';
      row.insertBefore(p, row.firstChild); row.classList.add('hasp');
      const lv = typeof animLevel === 'function' ? animLevel() : 2;
      if (prev && lv > 1 && prev.k !== on.dataset.ty && Date.now() - prev.t < 600000 && (prev.L !== L || prev.W !== W)) {
        // liquid-glass move: the pill stretches over both kinds, rises a little and turns translucent on the way, then settles into the new kind
        const l0 = Math.min(prev.L, L) - 5, r0 = Math.max(prev.L + prev.W, L + W) + 5;
        const out = 'cubic-bezier(.3,.8,.3,1)', spring = 'cubic-bezier(.34,1.45,.64,1)';
        const flat = '0 0 0 rgba(0,0,0,0),inset 0 0 0 0 rgba(255,255,255,0),inset 0 0 0 0 rgba(255,255,255,0)';
        const dark = document.documentElement.dataset.theme === 'dark', sh = lv >= 3 ? '0 10px 26px ' + (dark ? 'rgba(0,0,0,.6)' : 'rgba(40,20,0,.34)') : '0 6px 16px ' + (dark ? 'rgba(0,0,0,.5)' : 'rgba(43,33,24,.28)');
        const glass = sh + ',inset 0 0 0 1px rgba(255,255,255,' + (dark ? '.3' : '.45') + '),inset 0 1px 0 rgba(255,255,255,' + (dark ? '.4' : '.6') + ')';
        if (p.animate) p.animate([
          { left: prev.L + 'px', width: prev.W + 'px', transform: 'scale(1,1)', opacity: 1, boxShadow: flat, offset: 0, easing: out },
          { left: l0 + 'px', width: (r0 - l0) + 'px', transform: lv >= 3 ? 'scale(1,1.14)' : 'scale(1,1.1)', opacity: .62, boxShadow: glass, offset: .4, easing: spring },
          { left: L + 'px', width: W + 'px', transform: 'scale(1,1)', opacity: 1, boxShadow: flat, offset: 1 }
        ], { duration: 520 });
        // the new label turns light only when the pill is half way, so the colour follows the pill
        row.classList.add('mv'); setTimeout(() => row.classList.remove('mv'), 200);
        if (key === 'main') fadeList();
      }
    } catch (_) { /* the pill is decoration only */ }
  };
  // 1.3.21 phone/tablet: hold the active pill and drag it along the row; the stretched pill follows the finger and the kind switches once, on release, to the nearest one
  document.addEventListener('pointerdown', e => {
    try {
      if (document.documentElement.classList.contains('pc') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const tab = e.target.closest && e.target.closest('.vtab.on'), row = tab && tab.closest('.colstabs.hasp'), pill = row && row.querySelector('.vpill'); if (!pill) return;
      const x0 = e.clientX, tabs = [...row.querySelectorAll('.vtab')], W = tab.offsetWidth, L0 = tab.offsetLeft, sx = row.scrollLeft;
      let drag = false, near = tab;
      const mv = ev => {
        const dx = ev.clientX - x0;
        if (!drag) { if (Math.abs(dx) < 6) return; drag = true; row.classList.add('drag'); tab.classList.add('dnear'); pill.getAnimations().forEach(a => a.cancel()); pill.style.transition = ''; try { row.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }
        const first = tabs[0], last = tabs[tabs.length - 1];
        const p = Math.max(first.offsetLeft, Math.min(last.offsetLeft + last.offsetWidth - W, L0 + dx + (row.scrollLeft - sx)));
        pill.style.left = (p - W * .15) + 'px'; pill.style.width = (W * 1.3) + 'px';
        const c = p + W / 2; let best = tab, bd = 1e9;
        for (const t of tabs) { const d = Math.abs(t.offsetLeft + t.offsetWidth / 2 - c); if (d < bd) { bd = d; best = t; } }
        if (best !== near) { near.classList.remove('dnear'); best.classList.add('dnear'); near = best; }
        const vr = row.getBoundingClientRect(); if (ev.clientX > vr.right - 30) row.scrollLeft += 8; else if (ev.clientX < vr.left + 30) row.scrollLeft -= 8;
      };
      const end = (ev, cancel) => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cn);
        if (!drag) return;
        const swallow = c => { if (!c.isTrusted) return; c.preventDefault(); c.stopPropagation(); window.removeEventListener('click', swallow, true); }; window.addEventListener('click', swallow, true); setTimeout(() => window.removeEventListener('click', swallow, true), 400); // only the real finger click is swallowed, never our own to.click()
        const go = !cancel && near !== tab, to = go ? near : tab;
        row.classList.remove('drag');
        pill.style.transition = 'left .24s cubic-bezier(.34,1.45,.64,1),width .24s cubic-bezier(.34,1.45,.64,1),transform .18s ease,opacity .18s ease,box-shadow .18s ease';
        pill.style.left = to.offsetLeft + 'px'; pill.style.width = to.offsetWidth + 'px';
        if (go) { if (pillKey(row) === 'main') fadeList(); lastPill.set(pillKey(row), { L: to.offsetLeft, W: to.offsetWidth, k: to.dataset.ty, t: Date.now() }); setTimeout(() => { if (row.isConnected) to.click(); }, 200); }
        setTimeout(() => tabs.forEach(t => t.classList.remove('dnear')), 200);
      };
      const up = ev => end(ev, false), cn = ev => end(ev, true);
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cn);
    } catch (_) { /* dragging is an extra, the tap still works */ }
  });
  const reveal = row => {
    const on = row.querySelector('.vtab.on'); if (!on) return;
    if (row.scrollWidth > row.clientWidth + 1) row.scrollLeft = Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2);
    row.dataset.rv = '1';
    slide(row, on);
    fade(row); row.addEventListener('scroll', () => fade(row), { passive: true });
  };
  let q = 0;
  const run = () => { q = 0; document.querySelectorAll('.colstabs:not([data-rv])').forEach(reveal); };
  new MutationObserver(() => { if (!q) q = requestAnimationFrame(run); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', () => document.querySelectorAll('.colstabs[data-rv]').forEach(fade));
})();
