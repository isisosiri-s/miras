'use strict';
/* Gazna — reports: folders (e.g. 2026) -> months -> rows. The archive is only read, never changed. */

UI.rep = { f: null, m: null, pick: null };
const REP_KINDS = [...TYPES, 'other'];
// reports only read the list; the single hand-typed kind is "other" and always counts as scanned. Rows taken from the list keep a link to the record (ref)
const repManual = k => k === 'other';
const repKindLabel = k => (k === 'other' ? t('rep_k_other') : t('type_' + k));
const repMonthName = n => t('rep_m' + n);
const repFolder = id => DB.reports.find(f => f.id === id);
const repMonthOf = (f, id) => (f ? f.months.find(m => m.id === id) : null);
// a sync replaces the report objects while a dialog may still hold the old ones: find the live month again
// (by id, else by folder name + month number, the same keys the merge pairs them by)
function repLiveMonth(f, m) {
  const nk = s => String(s == null ? '' : s).trim().toLowerCase();
  const lf = DB.reports.find(x => x.id === f.id) || DB.reports.find(x => nk(x.name) === nk(f.name));
  if (!lf) return null;
  return lf.months.find(x => x.id === m.id) || lf.months.find(x => x.m === m.m) || null;
}
// change stamps and delete markers: they let two devices merge reports
const repTomb = id => { DB.repTomb[id] = Date.now(); };
const repBadge = k => (k === 'printed' ? 'l' : k === 'book' ? 'b' : k === 'publication' ? 'p' : k === 'folklore' ? 'f' : k === 'photocopy' ? 'c' : k === 'other' ? 'o' : '');

function repBack() {
  const R = UI.rep;
  const sx = $('.appbar.mob.searching #rpSX');
  if (sx) { sx.click(); return true; } // an open search closes first, like in the main list
  if (R.sel) { if (R.selOff) R.selOff(); else R.sel = null; return true; }
  if (R.pick) { R.pick = null; renderRoute(); return true; }
  if (R.m) { R.m = null; renderRoute(); animRoute('routeback'); return true; }
  if (R.f) { R.f = null; renderRoute(); animRoute('routeback'); return true; }
  return false;
}
function repRerender() { const p = $('.page'), y = p ? p.scrollTop : 0; renderRoute(); const q = $('.page'); if (q) q.scrollTop = y; }
function repLeavesOf(v) { const n = typeof v === 'number' ? v : parseNum(String(v ?? '')); return typeof n === 'number' && isFinite(n) ? n : 0; }
function repRec(row) {
  if (repManual(row.kind)) return null;
  if (row.ref) { const r = byUuid().get(row.ref); return r && isLive(r) ? r : null; }
  return row.inv && TYPES.includes(row.kind) && hasInvType(row.kind) ? findByInv(row.inv, undefined, row.kind) : null;
}
// kind and inventory number of a row: a row taken from the list reads the live record, so a change in the card (kind, inventory number) shows up in the report; the values saved in the row are only a fallback
function repRowKind(row) { const r = repRec(row); return r ? tyOf(r) : row.kind; }
function repRowInv(row) { const r = repRec(row); return r ? (hasInvType(tyOf(r)) ? (r.inv || '') : '') : (row.inv || ''); }
// leaves of a row: a row taken from the list reads the live record (the number saved in the row is only a fallback), so a change in the card shows up in every total
function repRowLeavesRaw(row) { const r = repRec(row); return r ? r.pages : row.leaves; }
function repRowTitle(row) { const r = repRec(row); return (r && r.title) || row.title || ''; }
function repRowScanned(row) { if (repManual(row.kind)) return true; // "other" in a report always counts as scanned
  const r = repRec(row); return !!(r && r.scanned); }
// totals for one month or (array) for a whole folder; books always count as scanned
function repStats(m) {
  const s = { n: 0, l: 0, sn: 0, sl: 0, rest: 0, by: Object.fromEntries(REP_KINDS.map(k => [k, { n: 0, l: 0 }])) };
  for (const mo of (Array.isArray(m) ? m : [m])) for (const row of mo.rows) {
    const l = repLeavesOf(repRowLeavesRaw(row)); s.n++; s.l += l;
    const b = s.by[repRowKind(row)] || s.by.manuscript; b.n++; b.l += l;
    if (repRowScanned(row)) { s.sn++; s.sl += l; }
    const r = repRec(row); if (r && r.restored) s.rest++;
  }
  return s;
}
// inventory search ignores case, spaces, hyphens and other punctuation
const repKey = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');
function repSearchInv(q) {
  const k = repKey(q), out = []; if (!k) return { out, more: false };
  for (const f of DB.reports) for (const m of [...f.months].sort((a, b) => a.m - b.m)) for (const row of m.rows) {
    const inv = repRowInv(row);
    if (!(inv && repKey(inv).includes(k)) && !repKey(repRowTitle(row)).includes(k)) continue;
    if (out.length >= 100) return { out, more: true };
    out.push({ f, m, row });
  }
  return { out, more: false };
}
function repHitsHtml(q) {
  const { out, more } = repSearchInv(q);
  if (!out.length) return `<div class="empty">${esc(t('rep_g_none'))}</div>`;
  return out.map(({ f, m, row }) => `<div class="rp-pr" data-hit="1" data-f="${f.id}" data-m="${m.id}" data-id="${row.id}"><span class="bd rpbd ${repBadge(repRowKind(row))}">${esc(repKindLabel(repRowKind(row)))}</span><div class="rp-t"><b>${esc(repRowTitle(row)) || '–'}</b><span>${esc(t('rep_inv'))} ${esc(repRowInv(row))} ·${esc(f.name)} · ${esc(repMonthName(m.m))}</span></div><span class="sc ${repRowScanned(row) ? 'y' : 'n'}">✓</span></div>`).join('') + (more ? `<div class="rp-hint">${esc(t('rep_g_more', { n: 100 }))}</div>` : '');
}
// is this record already listed in a month? (books by link, manuscripts/lithographs by inventory number)
const repSame = (row, rec) => !repManual(row.kind) && (row.ref ? row.ref === rec.uuid : (hasInvType(tyOf(rec)) && row.kind === tyOf(rec) && !!invKey(rec.inv) && invKey(row.inv) === invKey(rec.inv)));
function repWhere(rec, exceptMonth) {
  for (const f of DB.reports) for (const m of f.months) {
    if (exceptMonth && (m === exceptMonth || m.id === exceptMonth.id)) continue;
    if (m.rows.some(r => repSame(r, rec))) return `${repMonthName(m.m)} ${f.name}`;
  }
  return null;
}
const repHere = (m, rec) => m.rows.some(r => repSame(r, rec));

// ---------- entry point ----------
function viewReports(main) {
  const R = UI.rep;
  if (R.f && !repFolder(R.f)) { R.f = null; R.m = null; R.pick = null; }
  const f = repFolder(R.f);
  if (R.m && !repMonthOf(f, R.m)) { R.m = null; R.pick = null; }
  if (!f) return repViewFolders(main);
  const m = repMonthOf(f, R.m);
  if (!m) return repViewMonths(main, f);
  if (R.pick) return repViewPick(main, f, m);
  return repViewMonth(main, f, m);
}
function repShell(main, title, inner, addLabel, onAdd, up) {
  const right = `${onAdd ? `<button class="sbtn pri only-wide" id="rpAddW">${IC.plus.replace('width="26" height="26"', 'width="18" height="18"')}${esc(addLabel)}</button>` : ''}`;
  UI._pgUp = !!up; pageShell(main, title, inner, right);
  if (onAdd) {
    main.insertAdjacentHTML('beforeend', `<button class="fab only-narrow" id="rpFab" aria-label="${esc(addLabel)}">${IC.plus}</button>`);
    $('#rpFab').onclick = onAdd; $('#rpAddW').onclick = onAdd;
    repFabScroll();
  }
}
// the + button steps aside while scrolling down and comes back when scrolling up or after a pause (same as the main list; animation level 2+)
function repFabScroll() {
  const pg = $('.page'), fab = $('#rpFab'); if (!pg || !fab) return;
  const born = Date.now(); let last = pg.scrollTop, tm = 0;
  pg.addEventListener('scroll', () => {
    const st = pg.scrollTop;
    if (Date.now() - born < 200) { last = st; return; } // the scroll position restored after a redraw is not the person scrolling
    if (animLevel() >= 2) { const d = st - last; if (Math.abs(d) > 10) { fab.classList.toggle('fabhide', d > 0 && st > 160); last = st; } }
    clearTimeout(tm); tm = setTimeout(() => fab.classList.remove('fabhide'), 1000);
  }, { passive: true });
}
function repEnter(patch) { Object.assign(UI.rep, patch); renderRoute(); animRoute('routefwd'); const p = $('.page'); if (p) p.scrollTop = 0; }

// ---------- dialogs ----------
function repNameDlg(title, val) {
  return ask({
    title, html: `<input class="inp" id="rpName" autocomplete="off" maxlength="60" placeholder="${esc(t('rep_folder_ph', { y: new Date().getFullYear() }))}" value="${esc(val || '')}">`,
    buttons: [{ label: t('btn_cancel'), v: null, cls: 'b2' }, { label: t('btn_save'), cls: 'b1', check: mb => { const ok = $('#rpName', mb).value.trim(); if (!ok) $('#rpName', mb).focus(); return !!ok; }, v: mb => $('#rpName', mb).value.trim() }],
  });
}

// ---------- level 1: folders ----------
function repViewFolders(main) {
  const rows = DB.reports.map(f => {
    const n = f.months.reduce((a, m) => a + m.rows.length, 0);
    return `<div class="rp-item" data-f="${f.id}"><span class="rp-h" aria-hidden="true">${IC.drag}</span><span class="rp-ic">${IC.folder}</span><div class="rp-tx"><div class="n">${esc(f.name)}</div><div class="s">${f.months.length ? t('rep_folder_sub', { m: f.months.length, n }) : t('rep_empty')}</div></div><button class="rp-dots" data-fm="${f.id}" aria-label="…">${IC.dots}</button><span class="chev">${IC.chev}</span></div>`;
  }).join('');
  const R = UI.rep, hasRows = DB.reports.some(f => f.months.some(m => m.rows.length));
  const listHtml = `<div class="rp-list" id="rpFl">${rows || `<div class="empty"><b>${t('rep_empty')}</b></div>`}</div>`;
  const inner = `${hasRows ? `<div class="rp-search only-wide"><input class="inp" id="rpGQ" type="search" autocomplete="off" placeholder="${esc(t('rep_gsearch'))}" value="${esc(R.gq || '')}"></div>` : ''}<div id="rpGBody">${hasRows && R.gq ? repHitsHtml(R.gq) : listHtml}</div>`;
  repShell(main, t('nav_reports'), inner, t('rep_new_folder'), async () => {
    const name = await repNameDlg(t('rep_new_folder')); if (!name) return;
    const f = { id: uuid(), name, months: [], ts: Date.now() }; DB.reports.push(f); scheduleSave(); repEnter({ f: f.id });
  });
  const body = $('#rpGBody');
  const bindList = () => { const fl = $('#rpFl'); if (fl) repDrag(fl, '.rp-item', ids => { const by = new Map(DB.reports.map(x => [x.id, x])); const next = ids.map(i => by.get(i)).filter(Boolean); if (next.length === DB.reports.length && next.some((x, i) => x !== DB.reports[i])) { DB.reports = next; DB.repOrd = Date.now(); scheduleSave(); } }, 'f'); };
  bindList();
  const gq = $('#rpGQ');
  let qt; const doQ = v => { clearTimeout(qt); qt = setTimeout(() => { R.gq = v.trim(); body.innerHTML = R.gq ? repHitsHtml(R.gq) : listHtml; bindList(); }, 150); };
  if (gq) gq.oninput = () => doQ(gq.value);
  // phone: a magnifier in the top bar (mirrors the burger); it grows leftwards over the title, × closes it
  const bar = $('.appbar.mob', main);
  if (bar && hasRows) {
    bar.insertAdjacentHTML('beforeend', `<button class="ib rpsb" id="rpSB" aria-label="${esc(t('rep_gsearch'))}">${IC.search}</button><div class="rpsbox"><input id="rpGQm" type="search" autocomplete="off" placeholder="${esc(t('rep_gsearch'))}" value="${esc(R.gq || '')}"><button class="ib" id="rpSX" aria-label="${esc(t('close'))}">${IC.close}</button></div>`);
    const gm = $('#rpGQm', bar), setOpen = on => { bar.classList.toggle('searching', on); if (on) setTimeout(() => gm.focus(), 30); };
    if (R.gq) bar.classList.add('searching');
    $('#rpSB', bar).onclick = () => setOpen(true);
    $('#rpSX', bar).onclick = () => { gm.value = ''; if (gq) gq.value = ''; doQ(''); setOpen(false); };
    gm.oninput = () => { if (gq) gq.value = gm.value; doQ(gm.value); };
  }
  $('#pg').onclick = async e => {
    if (e.target.closest('.rp-h')) return;
    const hit = e.target.closest('[data-hit]');
    if (hit) { repEnter({ f: hit.dataset.f, m: hit.dataset.m, hl: hit.dataset.id }); return; }
    const d = e.target.closest('[data-fm]');
    if (d) {
      e.stopPropagation(); const f = repFolder(d.dataset.fm); if (!f) return;
      const v = await ask({ title: f.name, sheet: true, buttons: [{ label: t('rep_rename'), v: 'ren', cls: 'b2' }, { label: t('btn_delete'), v: 'del', cls: 'bad' }, { label: t('btn_cancel'), v: null, cls: 'bd' }] });
      if (v === 'ren') { const nm = await repNameDlg(t('rep_rename'), f.name); if (nm) { f.name = nm; f.ts = Date.now(); scheduleSave(); renderRoute(); } }
      else if (v === 'del' && await confirmDlg(t('rep_del_folder', { n: f.name }), t('btn_delete'), true)) { DB.reports = DB.reports.filter(x => x !== f); repTomb(f.id); scheduleSave(); renderRoute(); }
      return;
    }
    const it = e.target.closest('[data-f]'); if (it) repEnter({ f: it.dataset.f, m: null });
  };
}

// ---------- level 2: months of a folder ----------
function repViewMonths(main, f) {
  const ms = [...f.months].sort((a, b) => a.m - b.m);
  const rows = ms.map(m => {
    const s = repStats(m);
    return `<div class="rp-item" data-m="${m.id}"><span class="rp-ic">${IC.folderOpen}</span><div class="rp-tx"><div class="n">${esc(repMonthName(m.m))}</div><div class="s">${s.n ? REP_KINDS.filter(k => s.by[k].n).map(k => s.by[k].n + ' ' + t('rep_ab_' + k)).join(' · ') : t('rep_empty')}</div></div><button class="rp-dots" data-md="${m.id}" aria-label="…">${IC.dots}</button><span class="chev">${IC.chev}</span></div>`;
  }).join('');
  const fs = repStats(f.months), kc = k => `<div class="rp-c"><div class="l">${esc(t('rep_c_' + k))}</div><div class="v">${fs.by[k].n}</div><div class="s">${fmtNum(fs.by[k].l)} ${esc(t('rep_leaves').toLowerCase())}</div></div>`;
  const total = f.months.length ? `<div class="rp-cards">${REP_KINDS.map(kc).join('')}</div>` : '';
  repShell(main, f.name, `${total}<div class="rp-list">${rows || `<div class="empty"><b>${t('rep_empty')}</b></div>`}</div>`, t('rep_add_month'), async () => {
    const used = new Set(f.months.map(m => m.m));
    const n = await ask({
      title: t('rep_pick_month'), html: `<div class="rp-months">${Array.from({ length: 12 }, (_, i) => `<button type="button" class="rp-mo" data-mo="${i + 1}" ${used.has(i + 1) ? 'disabled' : ''}>${esc(repMonthName(i + 1))}</button>`).join('')}</div>`,
      buttons: [{ label: t('btn_cancel'), v: null, cls: 'b2' }],
      onMount: (mb, finish) => $$('[data-mo]', mb).forEach(b => b.onclick = () => finish(+b.dataset.mo)),
    });
    if (!n) return;
    const m = { id: uuid(), m: n, rows: [], ts: Date.now() }; f.months.push(m); scheduleSave(); repEnter({ m: m.id });
  }, true);
  $('#pg').onclick = async e => {
    const d = e.target.closest('[data-md]');
    if (d) {
      e.stopPropagation(); const m = repMonthOf(f, d.dataset.md); if (!m) return;
      const nm = `${repMonthName(m.m)} ${f.name}`;
      if (await confirmDlg(t('rep_del_month', { n: nm }), t('btn_delete'), true)) { f.months = f.months.filter(x => x !== m); repTomb(m.id); scheduleSave(); renderRoute(); }
      return;
    }
    const it = e.target.closest('[data-m]'); if (it) repEnter({ m: it.dataset.m });
  };
}

// ---------- level 3: the report ----------
function repRowHtml(row) {
  const rec = repRec(row), sc = repRowScanned(row), title = repRowTitle(row), inv = repRowInv(row), kind = repRowKind(row);
  const sub = repManual(row.kind) ? t('rep_manual') : `${inv ? `${t('rep_inv')} ${esc(inv)}` : esc(rec && rec.author || '')}${rec ? '' : `${inv || (rec && rec.author) ? ' · ' : ''}${t('rep_not_in_archive')}`}`;
  const lr = repRowLeavesRaw(row), lv = lr === '' || lr == null ? '–' : fmtNum(repLeavesOf(lr));
  return `<div class="rp-row" data-id="${row.id}"><span class="rp-h" aria-hidden="true">${IC.drag}</span><span class="chk">✓</span><span class="bd rpbd ${repBadge(kind)}">${esc(repKindLabel(kind))}</span><div class="rp-t"><b>${esc(title) || '–'}</b><span>${sub}</span></div><div class="rp-q">${lv}<i>${esc(t('rep_leaves').toLowerCase())}</i></div><span class="sc ${sc ? 'y' : 'n'}">✓</span></div>`;
}
// records behind the selected report rows (each once)
function repSelRecs(m, sel) { const seen = new Set(); return m.rows.filter(r => sel.has(r.id)).map(repRec).filter(r => r && !seen.has(r.uuid) && seen.add(r.uuid)); }
// columns offered in the dialog: those every selected kind has (for one kind this is the main list's set)
function repSelCols(recs) {
  const kinds = [...new Set(recs.map(tyOf))], per = kinds.map(k => withType(k, () => liveCols().filter(c => c.kind !== 'id' && c.kind !== 'type')));
  return per[0].filter(c => per.every(l => l.some(x => x.key === c.key)));
}
function repViewMonth(main, f, m) {
  const R = UI.rep, keepSel = R.keepSel; R.keepSel = null; R.sel = null; R.selOff = null;
  const s = repStats(m);
  const card = k => `<div class="rp-c"><div class="l">${esc(t('rep_c_' + k))}</div><div class="v">${s.by[k].n}</div><div class="s">${fmtNum(s.by[k].l)} ${esc(t('rep_leaves').toLowerCase())}</div></div>`;
  const inner = `<div class="rp-cards">${REP_KINDS.map(card).join('')}</div>
    <div class="rp-tools"><button class="btn b2" id="rpSort">${IC.sort}${esc(t('rep_sort_type'))}</button><button class="btn b2" id="rpSel">${IC.select}${esc(t('rep_select'))}</button><button class="btn b1" id="rpArc">${IC.plus.replace('width="26" height="26"', 'width="18" height="18"')}${esc(t('rep_from_archive'))}</button></div>
    <div id="rpRows">${m.rows.length ? m.rows.map(repRowHtml).join('') : `<div class="empty">${esc(t('rep_list_empty'))}</div>`}</div>
    <div class="rp-bar rpselbar hidden" id="rpSelBar"><button class="btn b2" id="rpSCancel">${esc(t('btn_cancel'))}</button><button class="btn b2" id="rpSAll"></button><button class="btn b2" id="rpSEdit">${esc(t('sel_edit'))}</button><button class="btn bad" id="rpSDel"></button></div>`;
  repShell(main, `${f.name} · ${repMonthName(m.m)}`, inner, t('rep_add'), () => repRowDlg(f, m), true);
  $('#rpArc').onclick = () => { UI.rep.pick = { sel: new Set(), q: '', tab: enabledTypes().includes(UI.tab) ? UI.tab : enabledTypes()[0] }; renderRoute(); animRoute(); const p = $('.page'); if (p) p.scrollTop = 0; };
  $('#rpSort').onclick = () => { m.rows = m.rows.map((r, i) => [r, i]).sort((a, b) => REP_KINDS.indexOf(repRowKind(a[0])) - REP_KINDS.indexOf(repRowKind(b[0])) || a[1] - b[1]).map(x => x[0]); m.ordTs = Date.now(); scheduleSave(); repRerender(); };
  const box = $('#rpRows'), bar = $('#rpSelBar');
  // selection mode (in place, so the scroll position stays)
  const syncSel = () => {
    const on = !!R.sel;
    box.classList.toggle('sel', on); bar.classList.toggle('hidden', !on);
    const fab = $('#rpFab'); if (fab) fab.classList.toggle('hidden', on);
    const aw = $('#rpAddW'); if (aw) aw.classList.toggle('hidden', on);
    $('.rp-tools').classList.toggle('hidden', on);
    if (!on) return;
    $$('.rp-row', box).forEach(el => { const c = R.sel.has(el.dataset.id); el.classList.toggle('on', c); el.querySelector('.chk').classList.toggle('on', c); });
    $('#rpSAll').textContent = R.sel.size && R.sel.size === m.rows.length ? t('rep_sel_none') : t('rep_sel_all');
    $('#rpSDel').textContent = t('rep_del_n', { n: R.sel.size }); $('#rpSDel').disabled = !R.sel.size;
    $('#rpSEdit').disabled = !repSelRecs(m, R.sel).length;
  };
  R.selOff = () => { R.sel = null; syncSel(); };
  $('#rpSel').onclick = () => { if (!m.rows.length) return; R.sel = new Set(); syncSel(); };
  $('#rpSCancel').onclick = () => history.back();
  $('#rpSAll').onclick = () => { R.sel = R.sel.size === m.rows.length ? new Set() : new Set(m.rows.map(r => r.id)); syncSel(); };
  // the same "change value" dialog as in the main list; it writes into the records of the selected rows (manual «Прочее» rows have none)
  $('#rpSEdit').onclick = () => {
    const recs = repSelRecs(m, R.sel); if (!recs.length) return;
    massChange({ recs, cols: repSelCols(recs), done: () => { R.sel = null; R.selOff = null; repRerender(); } });
  };
  $('#rpSDel').onclick = async () => {
    const n = R.sel.size; if (!n) return;
    if (!(await confirmDlg(t('rep_del_rows', { n }), t('btn_delete'), true))) return;
    const del = R.sel; del.forEach(repTomb); m.rows = m.rows.filter(r => !del.has(r.id)); R.sel = null; R.selOff = null; scheduleSave(); repRerender();
  };
  let lp = null, swallow = false;
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('.rp-h') || R.sel) return;
    const r = e.target.closest('.rp-row'); if (!r || Date.now() - (UI.lastScroll || 0) < 200) return;
    const x0 = e.clientX, y0 = e.clientY;
    const stop = () => { clearTimeout(lp); lp = null; box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', stop); box.removeEventListener('pointercancel', stop); };
    const mv = ev => { if (Math.abs(ev.clientX - x0) > 10 || Math.abs(ev.clientY - y0) > 10) stop(); };
    box.addEventListener('pointermove', mv); box.addEventListener('pointerup', stop); box.addEventListener('pointercancel', stop);
    lp = setTimeout(() => { stop(); if (Date.now() - (UI.lastScroll || 0) < 200) return; swallow = true; setTimeout(() => { swallow = false; }, 700); R.sel = new Set([r.dataset.id]); syncSel(); if (navigator.vibrate) try { navigator.vibrate(15); } catch (_) {} }, 450);
  });
  box.addEventListener('contextmenu', e => e.preventDefault());
  box.addEventListener('click', e => {
    if (e.target.closest('.rp-h')) return;
    if (swallow) { swallow = false; return; }
    const r = e.target.closest('.rp-row'); if (!r) return;
    if (R.sel) { const id = r.dataset.id; if (R.sel.has(id)) R.sel.delete(id); else R.sel.add(id); syncSel(); return; }
    const row = m.rows.find(x => x.id === r.dataset.id); if (!row) return;
    if (repManual(row.kind)) { repRowDlg(f, m, row); return; } // "Other" rows live only in the report: edited here
    repOpenRecord(row, r); // every other kind: the record is edited in its card, in the main list
  });
  // in selection mode the handle of a selected row drags the whole selected group at once
  repDrag(box, '.rp-row', ids => {
    const by = new Map(m.rows.map(r => [r.id, r])), next = ids.map(i => by.get(i)).filter(Boolean);
    if (next.length === m.rows.length && next.some((r, i) => r !== m.rows[i])) { m.rows = next; m.ordTs = Date.now(); scheduleSave(); }
  }, undefined, () => R.sel);
  if (keepSel) { R.sel = new Set([...keepSel].filter(id => m.rows.some(r => r.id === id))); syncSel(); }
  if (R.hl) {
    const el = $(`.rp-row[data-id="${R.hl}"]`, box); R.hl = null;
    if (el) setTimeout(() => { el.scrollIntoView({ block: 'center' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 2200); }, 60);
  }
}

// tap on a report row: go to the main list (the kind tab of the record) and open its card; closing the card brings the person back to the same report place
function repOpenRecord(row, el) {
  const rec = repRec(row), ty = rec && tyOf(rec);
  if (!rec || !ty) { toast(t('rep_rec_gone')); return; }
  const pg = $('.page'); UI._repRet = { y: pg ? pg.scrollTop : 0, id: row.id, f: UI.rep.f, m: UI.rep.m };
  UI.route = 'books'; renderRoute(); animRoute('routefwd'); // the route layer stays on the history stack: "back" from the list goes on as before
  openCard(rec.uuid).then(() => {
    if (!UI.card || UI.card.uuid !== rec.uuid) { repReturn(); return; } // the card did not open (e.g. the person refused to leave another card)
    const l = computeList(), i = l.findIndex(x => x.uuid === rec.uuid); if (i >= 0) scrollToIndex(i, true);
  });
}
// back to the report the card was opened from (same folder, month and scroll)
function repReturn() {
  const rr = UI._repRet; UI._repRet = null; if (!rr || UI.route !== 'books') return;
  UI.route = 'reports'; if (rr.moved) UI.rep.hl = rr.id; // paged to another row with ‹ ›: scroll to and flash the row the card was closed on
  renderRoute(); animRoute('routeback');
  const pg = $('.page'); if (pg && !rr.moved) pg.scrollTop = rr.y;
}
// ‹ › in a card opened from a report: only the rows of that month, in the report's order; rows without a record in the list (hand-typed "Other", records gone) are skipped
function repNavRows() {
  const rr = UI._repRet; if (!rr || !rr.f) return null;
  const m = repMonthOf(repFolder(rr.f), rr.m); if (!m) return [];
  return m.rows.filter(r => { const rec = repRec(r); return rec && tyOf(rec); });
}
function repNeighbour(dir) {
  const rows = repNavRows(); if (!rows) return null;
  // the current position comes from the open card itself (openCard sets UI.card before it draws the ‹ › state); the stored row id only catches up after the card is open
  const cu = UI.card && UI.card.uuid, i = rows.findIndex(r => cu ? repRec(r).uuid === cu : r.id === UI._repRet.id), row = i < 0 ? null : rows[i + dir];
  return row ? { row, rec: repRec(row) } : null;
}

// drag an item (row or folder) by its handle, like the columns screen: the DOM is never reordered while dragging,
// the dragged item follows the finger by transform and its neighbours slide aside; onDone gets the new id order.
// group() may return the set of selected ids: dragging the handle of one of several selected rows moves them all together
// (they gather under the finger, the others slide aside, on release the group lands as one block in the original order)
function repDrag(box, sel, onDone, idKey, group) {
  const key = idKey || 'id';
  box.addEventListener('pointerdown', e => {
    const h = e.target.closest('.rp-h'); if (!h) return;
    const row = h.closest(sel); if (!row) return; e.preventDefault();
    const items = [...box.querySelectorAll(sel)], from = items.indexOf(row); if (from < 0) return;
    const page = $('.page'); const tops = items.map(o => o.offsetTop), hs = items.map(o => o.offsetHeight), pitch = items.length > 1 ? tops[1] - tops[0] : hs[0];
    const st0 = page.scrollTop, y0 = e.clientY; let y = y0, to = from, raf = 0, spd = 0;
    const sset = group ? group() : null, keep = sset && sset.size ? new Set(sset) : null;
    const finish = ids => { if (keep) UI.rep.keepSel = keep; onDone(ids); repRerender(); };
    h.setPointerCapture(e.pointerId); row.classList.add('drag');
    const tick = () => { if (spd) { page.scrollTop += spd; apply(); } raf = requestAnimationFrame(tick); };
    const mv = ev => { y = ev.clientY; const r = page.getBoundingClientRect(); spd = y < r.top + 64 ? -8 : y > r.bottom - 64 ? 8 : 0; apply(); };
    let apply, up;
    if (sset && sset.size > 1 && sset.has(row.dataset[key])) {
      // ---- group drag ----
      const gap = items.length > 1 ? tops[1] - tops[0] - hs[0] : 7, slot = items.map((_, i) => hs[i] + gap), mids = items.map((_, i) => tops[i] + hs[i] / 2);
      const gi = [], ni = []; items.forEach((o, i) => (sset.has(o.dataset[key]) ? gi : ni).push(i));
      const bh = gi.reduce((q, i) => q + slot[i], 0) - gap, cdy = () => { const raw = y - y0 + (page.scrollTop - st0), b0 = tops[from] - gi.slice(0, gi.indexOf(from)).reduce((q, i) => q + slot[i], 0); return Math.max(tops[0] - b0, Math.min(tops[items.length - 1] + hs[items.length - 1] - bh - b0, raw)); }; // the gathered block stays inside the list
      const inBlock = new Map(); let acc = 0; gi.forEach(i => { inBlock.set(i, acc); acc += slot[i]; });
      let p = ni.filter(i => i < from).length; // where the block goes among the other rows
      const finalTops = pp => { const order = ni.slice(0, pp).concat(gi, ni.slice(pp)), ft = []; let t = tops[0]; order.forEach(i => { ft[i] = t; t += slot[i]; }); return ft; };
      gi.forEach(i => items[i].classList.add('drag'));
      const slideOthers = () => { const ft = finalTops(p); ni.forEach(i => { const o = items[i], d = ft[i] - tops[i]; o.style.transition = 'transform .15s'; o.style.transform = d ? `translateY(${d}px)` : ''; }); };
      const place = anim => {
        const dy = cdy(), top0 = tops[from] + dy - inBlock.get(from);
        gi.forEach(i => { const o = items[i]; o.style.transition = anim ? 'transform .18s' : 'none'; o.style.transform = `translateY(${top0 + inBlock.get(i) - tops[i]}px)`; });
      };
      apply = () => {
        const dy = cdy(), mid = tops[from] + hs[from] / 2 + dy, np = ni.filter(i => mids[i] < mid).length;
        if (np !== p) { p = np; slideOthers(); }
        place(false);
      };
      place(true); setTimeout(() => { if (items[from].classList.contains('drag')) place(false); }, 200); // the group gathers under the finger
      up = () => {
        cancelAnimationFrame(raf); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
        const order = ni.slice(0, p).concat(gi, ni.slice(p)), ids = order.map(i => items[i].dataset[key]), ft = finalTops(p);
        const same = order.every((i, k) => i === k);
        gi.forEach(i => { const o = items[i]; o.style.transition = 'transform .15s'; o.style.transform = same ? '' : `translateY(${ft[i] - tops[i]}px)`; });
        setTimeout(() => {
          items.forEach(o => { o.classList.remove('drag'); o.style.transform = ''; o.style.transition = ''; });
          if (!same) finish(ids); else if (keep) { /* nothing moved: selection stays as it is */ }
        }, 170);
      };
    } else {
      // ---- one item ----
      apply = () => {
        const dy = Math.max(tops[0] - tops[from], Math.min(tops[items.length - 1] - tops[from], y - y0 + (page.scrollTop - st0))); row.style.transform = `translateY(${dy}px)`; // the row cannot leave the list
        const mid = tops[from] + hs[from] / 2 + dy; let nt = from;
        for (let i = 0; i < items.length; i++) if (mid >= tops[i] && mid < tops[i] + hs[i]) { nt = i; break; }
        if (mid < tops[0]) nt = 0; else if (mid >= tops[items.length - 1] + hs[items.length - 1]) nt = items.length - 1;
        if (nt === to) return; to = nt;
        items.forEach((o, i) => { if (o === row) return; const sh = from < to && i > from && i <= to ? -pitch : from > to && i < from && i >= to ? pitch : 0; o.style.transition = 'transform .15s'; o.style.transform = sh ? `translateY(${sh}px)` : ''; });
      };
      up = () => {
        cancelAnimationFrame(raf); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
        row.classList.remove('drag');
        const ids = items.map(x => x.dataset[key]); const [mvd] = ids.splice(from, 1); ids.splice(to, 0, mvd);
        items.forEach(o => { o.style.transform = ''; o.style.transition = ''; });
        if (to !== from) finish(ids);
      };
    }
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); raf = requestAnimationFrame(tick);
  });
}

// add one hand-typed row: only "other" (everything else is taken from the list)
function repRowDlg(f, m0, row0) {
  const live = () => repLiveMonth(f, m0);
  const lv0 = row0 && row0.leaves !== '' && row0.leaves != null ? String(row0.leaves).replace('.', ',') : '';
  const html = `<div><div class="lbl">${esc(t('rep_title'))}</div><input class="inp" id="rpTitle" autocomplete="off" maxlength="120" value="${esc(row0 ? row0.title || '' : '')}"></div>
    <div><div class="lbl">${esc(t('rep_leaves'))}</div><input class="inp" id="rpLeaves" inputmode="decimal" autocomplete="off" value="${esc(lv0)}"></div>`;
  const read = mb => { const lv = $('#rpLeaves', mb).value.trim(), n = lv === '' ? '' : parseNum(lv); return { kind: 'other', inv: '', title: $('#rpTitle', mb).value.trim(), leaves: n === null ? '' : n, scanned: true }; };
  const prepare = mb => { const v = read(mb); if (!v.title) { toast(t('rep_title_need')); $('#rpTitle', mb).focus(); return null; } if (!live()) { toast(t('rep_gone'), 4000); return null; } return v; };
  if (row0) { // edit a hand-typed row in place (these rows exist only in the report)
    return ask({
      title: t('rep_edit_row'), html,
      buttons: [{ label: t('btn_cancel'), v: null, cls: 'b2' }, { label: t('btn_save'), cls: 'b1', check: mb => { const v = prepare(mb); if (!v) return false; mb._v = v; return true; }, v: mb => mb._v }],
    }).then(v => { if (!v || typeof v !== 'object') return; const m = live(); const r = m && m.rows.find(x => x.id === row0.id); if (!r) { toast(t('rep_gone'), 4000); return; } r.title = v.title; r.leaves = v.leaves; r.ts = Date.now(); scheduleSave(); repRerender(); });
  }
  return ask({
    title: t('rep_k_other'), html,
    buttons: [{ label: t('btn_cancel'), v: null, cls: 'b2' },
      { label: t('rep_add_more'), cls: 'b3', keep: true, onClick: mb => { const v = prepare(mb); if (!v) return; live().rows.push({ id: uuid(), ts: Date.now(), ...v }); scheduleSave(); repRerender(); $('#rpTitle', mb).value = ''; $('#rpLeaves', mb).value = ''; $('#rpTitle', mb).focus(); } },
      { label: t('rep_add_btn'), cls: 'b1', check: mb => { const v = prepare(mb); if (!v) return false; mb._v = v; return true; }, v: mb => mb._v }],
  }).then(v => { if (!v || typeof v !== 'object') return; const m = live(); if (!m) return; m.rows.push({ id: uuid(), ts: Date.now(), ...v }); scheduleSave(); repRerender(); });
}

// ---------- pick records from the list (tabs by kind, the selection survives tab changes) ----------
function repPickList(R, m) {
  const q = norm(R.q || ''), ty = R.tab, out = [];
  if (R._rev !== DB.rev || R._ty !== ty) { R._rev = DB.rev; R._ty = ty; R._all = liveRecords().filter(r => tyOf(r) === ty).sort((a, b) => a.id - b.id); } // sorted once per data revision, not per keystroke
  for (const r of R._all) {
    if (q && !searchKey(r).includes(q)) continue;
    out.push(r); if (out.length >= 80) break;
  }
  return out;
}
function repPickHtml(R, m) {
  const list = repPickList(R, m);
  if (!list.length) return `<div class="empty">${esc(t('rep_none'))}</div>`;
  return list.map(r => {
    const here = repHere(m, r), where = here ? `${repMonthName(m.m)}` : repWhere(r, m);
    const parts = [];
    if (hasInvType(r.type)) { if (r.inv) parts.push(`${esc(t('rep_inv'))} ${esc(r.inv)}`); } else if (r.author) parts.push(esc(r.author)); // no inventory number: nothing is written
    if (r.pages !== '' && r.pages != null) parts.push(`${esc(fmtNum(repLeavesOf(r.pages)))} ${esc(t('rep_leaves').toLowerCase())}`);
    if (where) parts.push(esc(t('rep_in_report', { m: where })));
    return `<div class="rp-pr${R.sel.has(r.uuid) ? ' on' : ''}" data-u="${r.uuid}"><span class="chk${R.sel.has(r.uuid) ? ' on' : ''}">✓</span><span class="bd rpbd ${repBadge(r.type)}">${esc(repKindLabel(r.type))}</span><div class="rp-t"><b>${esc(r.title || '–')}</b><span>${parts.join(' · ')}</span></div></div>`;
  }).join('');
}
function repViewPick(main, f, m) {
  const R = UI.rep.pick; const et = enabledTypes(); if (!et.includes(R.tab)) R.tab = et[0];
  const tabs = et.length > 1 ? `<div class="vtrow colstabs" id="rpTabs">${et.map(ty => `<button class="vtab${ty === R.tab ? ' on' : ''}" data-ty="${ty}" type="button"><span class="vl">${esc(tabName(ty))}</span></button>`).join('')}</div>` : '';
  const inner = `<div class="rp-pick">${tabs}<div class="rp-search"><input class="inp" id="rpQ" type="search" autocomplete="off" placeholder="${esc(t('rep_search'))}" value="${esc(R.q)}"></div><div id="rpPickList"></div>
    <div class="rp-bar"><button class="btn b1" id="rpPAdd"><span id="rpPN">${esc(t('rep_add_btn'))}${R.sel.size ? ' (' + R.sel.size + ')' : ''}</span></button></div></div>`;
  repShell(main, `${f.name} · ${repMonthName(m.m)}`, inner, '', null, true);
  const upd = () => { $('#rpPN').textContent = t('rep_add_btn') + (R.sel.size ? ' (' + R.sel.size + ')' : ''); $('#rpPAdd').disabled = !R.sel.size; };
  $('#rpPAdd').disabled = !R.sel.size; { const a = document.activeElement; if (a && a.id === 'rpQ') a.blur(); }
  { // quick shell first, the list is built right after the first frame (sorting 5 700 records and looking up where each one sits is what used to block the open)
    const pl = $('#rpPickList'), tok = R._tok = (R._tok || 0) + 1;
    requestAnimationFrame(() => setTimeout(() => { if (R._tok === tok && pl.isConnected) pl.innerHTML = repPickHtml(R, m); }, 0));
  }
  $$('#rpTabs [data-ty]', main).forEach(b => b.onclick = () => { R.tab = b.dataset.ty; R.q = ''; viewReports(main); });
  let qt; $('#rpQ').oninput = () => { clearTimeout(qt); qt = setTimeout(() => { R.q = $('#rpQ').value; $('#rpPickList').innerHTML = repPickHtml(R, m); }, 150); };
  $('#rpPickList').onclick = e => {
    const r = e.target.closest('.rp-pr'); if (!r) return;
    const u = r.dataset.u; if (R.sel.has(u)) R.sel.delete(u); else R.sel.add(u);
    r.classList.toggle('on', R.sel.has(u)); r.querySelector('.chk').classList.toggle('on', R.sel.has(u)); upd();
  };
  $('#rpPAdd').onclick = () => repPickAdd(f, m, R);
}
// adds records to a month: already there -> skipped, listed in another month -> asked; returns the counts
async function repAddRecs(f, m0, recs) {
  let added = 0, sc = 0, ns = 0, skipped = 0;
  for (const rec of recs) {
    const m = repLiveMonth(f, m0); // re-resolved after every prompt: a sync may have replaced the month
    if (!m) { toast(t('rep_gone'), 4000); break; }
    if (repHere(m, rec)) { skipped++; continue; }
    const where = repWhere(rec, m);
    if (where) {
      const ok = await ask({ title: t('rep_dup_title', { inv: rec.inv || rec.title || '' }), text: t('rep_dup_text', { t: rec.title || rec.inv, m: where }), dismiss: false, buttons: [{ label: t('rep_skip'), v: false, cls: 'b2' }, { label: t('rep_add_anyway'), v: true, cls: 'b1' }] });
      if (!ok) { skipped++; continue; }
    }
    const lm = repLiveMonth(f, m0); if (!lm) { toast(t('rep_gone'), 4000); break; }
    lm.rows.push({ id: uuid(), ts: Date.now(), kind: tyOf(rec), ref: rec.uuid, inv: hasInvType(tyOf(rec)) ? rec.inv : '', title: rec.title || '', leaves: rec.pages === '' || rec.pages == null ? '' : repLeavesOf(rec.pages), scanned: false });
    added++; if (rec.scanned) sc++; else ns++;
  }
  scheduleSave();
  return { added, sc, ns, skipped };
}
async function repAddResult(r, total) {
  const p = x => `<p>${x}</p>`;
  await ask({ title: t('rep_result', { a: r.added, n: total }), center: true, html: p(esc(t('rep_res_scan', { a: r.sc, b: r.ns }))) + (r.skipped ? `<p class="rp-s">${esc(t('rep_skipped', { n: r.skipped }))}</p>` : ''), buttons: [{ label: t('ok'), v: true, cls: 'b1' }] });
}
async function repPickAdd(f, m0, R) {
  const recs = [...R.sel].map(u => byUuid().get(u)).filter(r => r && isLive(r) && tyOf(r)).sort((a, b) => a.id - b.id);
  if (!recs.length) return;
  const r = await repAddRecs(f, m0, recs);
  UI.rep.pick = null; renderRoute();
  await repAddResult(r, recs.length);
}
// "To report" in the selection bar of the main list: pick a year folder and one of its months, then add the selected records
async function repFromList(sel, done) {
  const recs = sel.filter(r => r && isLive(r) && tyOf(r)).sort((a, b) => a.id - b.id);
  if (!recs.length) return;
  const folders = DB.reports.filter(f => f.months.length);
  if (!folders.length) { await ask({ title: t('rep_to_none'), center: true, html: `<p>${esc(t('rep_to_none_text'))}</p>`, buttons: [{ label: t('ok'), v: true, cls: 'b1' }] }); return; }
  const pick = await ask({
    title: t('rep_to_title', { n: recs.length }),
    html: `<div class="fld"><div class="lbl">${esc(t('rep_to_folder'))}</div><select class="inp" id="rtF">${folders.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></div><div class="lbl">${esc(t('rep_pick_month'))}</div><div class="rp-months" id="rtM"></div>`,
    buttons: [{ label: t('btn_cancel'), v: null, cls: 'b2' }],
    onMount: (mb, finish) => {
      const sel = $('#rtF', mb), box = $('#rtM', mb);
      sel.value = folders[folders.length - 1].id; // the newest folder by default
      const draw = () => {
        const f = folders.find(x => x.id === sel.value); if (!f) return;
        box.innerHTML = [...f.months].sort((a, b) => a.m - b.m).map(m => `<button type="button" class="rp-mo" data-m="${m.id}">${esc(repMonthName(m.m))}</button>`).join('');
        $$('[data-m]', box).forEach(b => b.onclick = () => finish({ f, m: f.months.find(x => x.id === b.dataset.m) }));
      };
      sel.onchange = draw; draw();
    },
  });
  if (!pick || !pick.m) return;
  const r = await repAddRecs(pick.f, pick.m, recs);
  // the result dialog goes first and the selection is cleared after it closes: clearSel() pops a history entry asynchronously,
  // and a dialog opened in the meantime lost its own entry, so the next Back left the app
  await repAddResult(r, recs.length);
  if (done) done();
}

// ---------- "In reports" block of the record card ----------
// months of any folder that list this record (matched by inventory number); the block is absent when there are none
function repsOfRec(rec) {
  const out = []; if (!rec) return out;
  for (const f of DB.reports) for (const m of [...f.months].sort((a, b) => a.m - b.m)) {
    const row = m.rows.find(r => repSame(r, rec));
    if (row) out.push({ f, m, row });
  }
  return out;
}
function cardRepsHtml(rec) {
  if (!rec) return '';
  const L = repsOfRec(rec); if (!L.length) return '';
  return `<div class="inrep" id="inRep"><div class="inrep-h">${esc(t('card_in_reports'))}</div><div class="inrep-c">${L.map(({ f, m, row }) => `<button type="button" class="inrep-chip" data-f="${f.id}" data-m="${m.id}" data-id="${row.id}">${esc(f.name)} · ${esc(repMonthName(m.m))}</button>`).join('')}</div></div>`;
}
function bindCardReps(host) {
  const b = $('#inRep', host); if (!b) return;
  b.onclick = async e => {
    const c = e.target.closest('.inrep-chip'); if (!c) return;
    const f = c.dataset.f, m = c.dataset.m, id = c.dataset.id;
    if (!(await closeCard(false))) return;
    UI.route = 'books'; goRoute('reports'); repEnter({ f, m, hl: id });
  };
}
