'use strict';
/* Gazna — statistics screen, in-table cell editing (PC), hotkeys (PC) */

// ---------- statistics ----------
function statsTop(key, n, ty) {
  const m = new Map();
  for (const r of DB.records) if (isLive(r) && tyOf(r) === ty) { const v = String(r[key] ?? '').trim(); if (v) m.set(v, (m.get(v) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}
function statsBlock(title, rows, total) {
  if (!rows.length) return '';
  return `<div class="group" style="margin:10px 12px"><div class="setrow col"><div class="tt">${esc(title)}</div>${rows.map(([k, n]) => `<div style="margin:8px 0;padding-bottom:8px;border-bottom:1px solid var(--surface2)"><div style="display:flex;justify-content:space-between;gap:10px"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(k)}</span><span class="ss">${n}${total ? ` · ${(n * 100 / total).toFixed(1).replace('.', LANG === 'en' ? '.' : ',')}%` : ''}</span></div></div>`).join('')}</div></div>`;
}
function viewStats(main) {
  const et = enabledTypes(); if (!et.includes(UI.stTab)) UI.stTab = et.includes(UI.tab) ? UI.tab : (et.includes('manuscript') ? 'manuscript' : et[0]);
  const ty = UI.stTab, noType = recordsOf('').length;
  const ck = `${DB.rev}|${LANG}|${ty}|${et.join()}|${H.theme}|${noType}`; // the numbers only change with the data: reopening the screen reuses the finished page
  const bind = () => {
    $$('#stTabs [data-ty]', main).forEach(b => b.onclick = () => { UI.stTab = b.dataset.ty; viewStats(main); });
    const fix = $('#stFix', main); if (fix) fix.onclick = () => { UI.tab = ''; goRoute('books'); };
  };
  if (UI._st && UI._st.k === ck) { pageShell(main, t('nav_stats'), UI._st.body); bind(); return; }
  const c = counts(ty), live = recordsOf(ty);
  const pct = n => c.total ? (n * 100 / c.total).toFixed(1).replace('.', LANG === 'en' ? '.' : ',') + '%' : '–';
  let pages = 0; for (const r of live) { const v = typeof r.pages === 'number' ? r.pages : parseNum(String(r.pages ?? '')); if (typeof v === 'number' && isFinite(v)) pages += v; }
  const card = (l, v, sub, ctr) => `<div style="flex:1 1 140px;background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:12px 14px${ctr ? ';text-align:center' : ''}"><div class="ss">${esc(l)}</div><div class="cu" style="font-size:1.5rem;font-weight:700;margin-top:2px">${v}</div>${sub ? `<div class="ss">${sub}</div>` : ''}</div>`;
  const row = (...cs) => `<div style="display:flex;gap:10px;margin:10px 12px 0">${cs.join('')}</div>`;
  const sc = colOn('scanned', ty), rs = colOn('restored', ty);
  const ring = () => { // the share of scanned records: a big ring, symmetric: ring in the middle, two equal columns under it
    const p = c.total ? c.scanned / c.total : 0, R = 60, L = 2 * Math.PI * R, pc = (p * 100).toFixed(1).replace('.', LANG === 'en' ? '.' : ',');
    return `<div class="string"><div class="rg"><svg width="152" height="152" viewBox="0 0 152 152"><circle cx="76" cy="76" r="${R}" class="trk"/><circle cx="76" cy="76" r="${R}" class="arc" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - p)}"/></svg><div class="mid"><b>${pc}%</b><span>${esc(t('st_scanned_lbl'))}</span></div></div>
    <div class="two"><div><span>${esc(t('st_total'))}</span><b class="cu">${c.total}</b></div><i></i><div><span>${esc(t('st_scanned'))}</span><b class="cu">${c.scanned}</b></div></div></div>`;
  };
  const tabs = et.length > 1 ? `<div class="vtrow colstabs" id="stTabs">${et.map(k => `<button class="vtab${k === ty ? ' on' : ''}" data-ty="${k}" type="button"><span class="vl">${esc(tabName(k))}</span></button>`).join('')}</div>` : '';
  const warn = noType ? `<div class="ss" style="margin:12px 16px 0;text-align:center">${esc(t('untyped_stats', { n: noType }))} <button class="lnk" id="stFix" type="button" style="font-weight:700;color:var(--accent);text-decoration:underline">${esc(t('untyped_set'))}</button></div>` : '';
  const body = `${tabs}${sc ? ring() : row(card(t('st_total'), c.total, '', true))}
    ${sc ? row(card(t('st_scanned'), c.scanned, pct(c.scanned)), card(t('st_notscanned'), c.total - c.scanned, pct(c.total - c.scanned))) : ''}
    ${rs ? row(card(t('st_rest'), c.rest, pct(c.rest)), card(t('st_notrest'), c.total - c.rest, pct(c.total - c.rest))) : ''}
    ${row(card(t('st_pages'), fmtNum(pages)), card(t('st_trash'), DB.records.filter(r => r.del && !r.purged && tyOf(r) === ty).length))}
    ${statsBlock(t('st_authors'), statsTop('author', 10, ty), c.total)}${statsBlock(t('st_langs'), statsTop('lang', 10, ty), c.total)}${warn}`;
  UI._st = { k: ck, body };
  pageShell(main, t('nav_stats'), body); bind();
}

// ---------- hotkeys ----------
// By PHYSICAL key (e.code): they work on any keyboard layout (Russian, Turkmen ...) and at any window width.
document.addEventListener('keydown', e => {
  if (!DB.unlocked || document.querySelector('.lockscr')) return;
  if (document.querySelector('.mb')) return; // a dialog is open: it owns the keys
  const ae = document.activeElement || {}, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '');
  const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey, code = e.code;
  const inCard = !!(ae.closest && ae.closest('#cardhost'));
  const toSearch = sel => { if (UI.route !== 'books') goRoute('books'); setTimeout(() => { const q = $('#q'); if (q) { q.focus(); if (sel) q.select(); } }, 30); };
  if (ctrl && code === 'KeyF') { e.preventDefault(); toSearch(true); }
  else if (ctrl && code === 'KeyN') { e.preventDefault(); addRecord(); }
  else if (ctrl && (code === 'KeyS' || code === 'Enter' || code === 'NumpadEnter') && UI.card) { e.preventDefault(); saveCard(false); }
  else if (ctrl && code === 'KeyL') { e.preventDefault(); doLock(); }
  else if (ctrl && code === 'KeyD') { e.preventDefault(); if (UI.card && !UI.card.isNew) togglePin(); }
  else if (ctrl && code === 'KeyB') { e.preventDefault(); openMenu(); }
  else if (e.altKey && !ctrl && (code === 'ArrowDown' || code === 'ArrowUp') && UI.card && !UI.card.isNew) {
    e.preventDefault(); const l = computeList(), i = l.findIndex(r => r.uuid === UI.card.uuid), n = l[i + (code === 'ArrowDown' ? 1 : -1)];
    if (n) { scrollToIndex(i + (code === 'ArrowDown' ? 1 : -1), false); openCard(n.uuid); }
  }
  else if (code === 'Escape' && UI.route === 'reports' && UI.rep.sel && !$('.modal') && !typing) { e.preventDefault(); history.back(); }
  else if (code === 'Escape' && UI.card && (!typing || inCard)) { e.preventDefault(); closeCard(false); }
  else if ((code === 'Escape' || (e.altKey && !ctrl && code === 'ArrowLeft')) && !typing && !UI.card && UI.route !== 'books') { e.preventDefault(); history.back(); } // PC: one step back on any inner screen
  else if (code === 'Slash' && !e.shiftKey && !typing && !ctrl && !e.altKey) { e.preventDefault(); toSearch(false); }
});
