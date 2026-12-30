'use strict';
/* Gazna UI part 2: trash, columns, settings, import/export, Excel import */

function pageDeep() { if (UI._pgUp != null) { const v = UI._pgUp; UI._pgUp = null; return v; } return !!UI.routeParent; } // screens opened from another screen: PC has no back gesture
function pageShell(main, title, inner, right) {
  main.innerHTML = `${mobBar(title, true, pageDeep())}<div class="pageh"><h2>${esc(title)}</h2>${right || ''}</div><div class="page"><div class="pagein" id="pg">${inner}</div></div>`;
  bindMobBar();
}
const rowSwitch = (id, title, sub, on, dis) => `<button class="setrow" id="${id}"><div class="tt">${title}${sub ? `<div class="ss">${sub}</div>` : ''}</div><span class="sw ${on ? 'on' : ''} ${dis ? 'dis' : ''}"></span></button>`;
const rowLink = (id, title, sub) => `<button class="setrow" id="${id}"><div class="tt">${title}${sub ? `<div class="ss">${sub}</div>` : ''}</div><span class="chev">${IC.chev}</span></button>`;
// kind switcher: the same strip as in Statistics / Columns / Reports (opts = [[value, label], ...])
const kindTabs = (id, opts, cur) => `<div class="vtrow colstabs" id="${id}">${opts.map(([v, l]) => `<button class="vtab${String(v) === String(cur) ? ' on' : ''}" data-ty="${v}" type="button"><span class="vl">${esc(l)}</span></button>`).join('')}</div>`;
const segHtml = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;

// ---------- trash ----------
// a kind that still has records (the trash included) cannot be switched off
const typeLocked = k => DB.records.some(r => !r.purged && tyOf(r) === k);
const TR = { sel: new Set() };
// trash holds every kind in one list: a coloured badge with the full name, inventory number (books: author) and title
const trKindBadge = r => `<span class="bd ${repBadge(r.type)}" style="flex:none;min-width:92px;text-align:center">${esc(r.type ? t('type_' + r.type) : t('tab_none'))}</span>`;
const trMain = r => ((hasInvType(r.type) ? (r.inv || '') : (r.author || '')) ? (hasInvType(r.type) ? (r.inv || '') : (r.author || '')) + ' · ' : '') + (r.title || t('title_untitled'));
// a record whose place was taken meanwhile (same inventory number / same title and author in the same kind)
function trDup(r) { const ty = tyOf(r); return (hasInvType(ty) && r.inv && findByInv(r.inv, r.uuid, ty)) || (!hasInvType(ty) && r.title && findByName(r.title, r.author, r.uuid, ty)) || null; }
async function restoreChecked(rs) {
  const bad = rs.filter(r => trDup(r));
  if (bad.length) {
    const w = bad[0], ex = trDup(w);
    const go = await ask({ title: t('rest_dup_title', { kind: kindWord(tyOf(w)) }), text: bad.length === 1 ? t('rest_dup_text', { t: w.title || w.inv || '', ref: recRef(ex), kind: kindWord(tyOf(ex)) }) : t('rest_dup_many', { n: bad.length }), dismiss: false, buttons: [{ label: t('rep_skip'), v: false, cls: 'b2' }, { label: t('rest_anyway'), v: true, cls: 'b1' }] });
    if (!go) rs = rs.filter(r => !bad.includes(r));
  }
  restoreRecords(rs); return rs.length;
}
function viewTrash(main) {
  const items = DB.records.filter(r => r.del && !r.purged).sort((a, b) => b.del - a.del);
  for (const u of [...TR.sel]) if (!items.some(r => r.uuid === u)) TR.sel.delete(u);
  const n = TR.sel.size;
  const rows = items.map(r => { const on = TR.sel.has(r.uuid); return `<div class="trrow${on ? ' sel' : ''}" data-u="${r.uuid}"><b class="cb ${on ? 'on' : ''}" data-cb="1">${on ? IC.ok(14, 'currentColor') : ''}</b>${trKindBadge(r)}<div class="nm"><b>${esc(trMain(r))}</b><span>${t('trash_days', { n: trashDaysLeft(r) })}</span></div>
    <div class="ta"><button class="sbtn" data-act="restore">${t('trash_restore')}</button><button class="ib" style="color:var(--bad)" data-act="forever" aria-label="${esc(t('trash_forever'))}">${IC.trash}</button></div></div>`; }).join('');
  const bar = !items.length ? '' : n
    ? `<div class="trbar"><span class="cnt">${t('sel_count', { n })}</span><button class="sbtn" id="trSelAll">${t('sel_all')}</button><button class="sbtn" id="trRestoreSel">${t('trash_restore')}</button><button class="sbtn bad" id="trForeverSel">${IC.trash} ${t('trash_forever')}</button><button class="ib" id="trNone" aria-label="${esc(t('sel_none'))}">${IC.close}</button></div>`
    : `<div class="trbar"><button class="sbtn" id="trRestoreAll">${t('trash_restore_all')}</button><button class="sbtn bad" id="purge">${IC.trash} ${t('trash_purge')}</button></div>`;
  pageShell(main, t('trash_title'), `${items.length ? `${bar}<div class="group" style="margin:6px 12px">${rows}</div>` : `<div class="empty"><b>${t('trash_empty')}</b></div>`}`);
  const again = () => viewTrash(main);
  const rec = u => byUuid().get(u);
  $$('.trrow', main).forEach(row => row.onclick = async e => {
    const u = row.dataset.u, bt = e.target.closest('button');
    if (!bt) { if (TR.sel.has(u)) TR.sel.delete(u); else TR.sel.add(u); return again(); }
    if (bt.dataset.act === 'restore') { await restoreChecked([rec(u)]); toast(t('toast_saved'), 1000); }
    else if (bt.dataset.act === 'forever') { if (!(await confirmDlg(t('trash_purge_confirm', { n: 1 }), t('trash_forever'), true))) return; purgeRecords([rec(u)]); }
    again();
  });
  const on = (id, fn) => { const el = $('#' + id, main); if (el) el.onclick = fn; };
  on('purge', async () => { if (await confirmDlg(t('trash_purge_confirm', { n: items.length }), t('trash_purge'), true)) { purgeRecords(items); TR.sel.clear(); again(); } });
  on('trRestoreAll', async () => { const n = await restoreChecked(items.slice()); toast(t('mass_done', { n }), 1400); TR.sel.clear(); again(); });
  on('trRestoreSel', async () => { const rs = [...TR.sel].map(rec).filter(Boolean); const n = await restoreChecked(rs); toast(t('mass_done', { n }), 1400); TR.sel.clear(); again(); });
  on('trForeverSel', async () => { const rs = [...TR.sel].map(rec).filter(Boolean); if (await confirmDlg(t('trash_purge_confirm', { n: rs.length }), t('trash_forever'), true)) { purgeRecords(rs); TR.sel.clear(); again(); } });
  on('trSelAll', () => { items.forEach(r => TR.sel.add(r.uuid)); again(); });
  on('trNone', () => { TR.sel.clear(); again(); });
}

// ---------- columns ----------
// move one column to a new place among the VISIBLE-in-this-screen columns (hidden-by-setting columns keep their own slots)
function moveColumnTo(key, to) {
  const live = liveCols(), from = live.findIndex(c => c.key === key);
  if (from <= 0 || to <= 0 || to >= live.length || from === to) return;
  const slots = []; DB.columns.forEach((c, i) => { if (live.includes(c)) slots.push(i); });
  const order = live.slice(); const [m] = order.splice(from, 1); order.splice(to, 0, m);
  slots.forEach((si, k) => { DB.columns[si] = order[k]; }); colStamp(); scheduleSave();
}
function bindColDrag(main) {
  const grp = $('.group', main); const page = $('.page', main); if (!grp || !page) return;
  grp.addEventListener('pointerdown', e => {
    const h = e.target.closest('.dgh'); if (!h) return; e.preventDefault();
    const row = h.closest('.colrow'), rows = $$('.colrow', grp), from = rows.indexOf(row), rh = row.offsetHeight;
    let y = e.clientY, y0 = e.clientY, st0 = page.scrollTop, to = from, spd = 0, raf = 0;
    h.setPointerCapture(e.pointerId); row.classList.add('drag');
    const apply = () => {
      const dy = Math.max(rows[1].offsetTop - row.offsetTop, Math.min(rows[rows.length - 1].offsetTop - row.offsetTop, y - y0 + (page.scrollTop - st0))); row.style.transform = `translateY(${dy}px)`; // stays between the first movable row and the last one
      const nt = Math.max(1, Math.min(rows.length - 1, from + Math.round(dy / rh)));
      if (nt !== to) { to = nt; rows.forEach((r, i) => { if (r === row) return; const sh = from < to && i > from && i <= to ? -rh : from > to && i < from && i >= to ? rh : 0; r.style.transition = 'transform .15s'; r.style.transform = sh ? `translateY(${sh}px)` : ''; }); }
    };
    const tick = () => { if (spd) { page.scrollTop += spd; apply(); } raf = requestAnimationFrame(tick); };
    const mv = ev => { y = ev.clientY; const r = page.getBoundingClientRect(); spd = y < r.top + 64 ? -8 : y > r.bottom - 64 ? 8 : 0; apply(); };
    const up = () => {
      cancelAnimationFrame(raf); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
      if (to !== from) { const tk = rows[to].dataset.k; moveColumnTo(row.dataset.k, liveCols().findIndex(c => c.key === tk)); UI.listKey = ''; }
      const keep = page.scrollTop; // read BEFORE the screen is rebuilt: the old page element is gone afterwards and reads 0 (that was the jump to the top)
      viewColumns(main); const p2 = $('.page', main); if (p2) p2.scrollTop = keep;
    };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); raf = requestAnimationFrame(tick);
  });
}
function viewColumns(main) {
  const sc0 = main.querySelector('.page') && main.querySelector('.colrow:not(.tyrow)') ? main.querySelector('.page').scrollTop : 0; // keep the scroll only when this very screen is redrawn, not the one we came from (Settings)
  // every kind has its own column setup: tabs on top, DB.ct decides which one the helpers work on
  const et = enabledTypes(); if (!et.includes(UI.colTab)) UI.colTab = et.includes(UI.tab) ? UI.tab : et[0];
  DB.ct = UI.colTab;
  const cols = liveCols();
  const rows = cols.map((c, i) => {
    const locked = c.kind === 'id';
    return `<div class="colrow ${c.hidden ? 'hid' : ''}" data-k="${c.key}">${locked ? `<span class="ib dgl" style="opacity:.6">${IC.lock(18)}</span>` : `<button class="ib dgh" aria-label="${esc(t('nav_columns'))}">${IC.drag}</button>`}<span class="nm">${esc(colName(c))}${!c.b ? `<span class="badge">${t('badge_custom')}</span>` : ''}</span>
    ${locked ? '' : `<button class="ib ${onPhone(c) ? 'ph on' : 'ph'}" data-a="ph" title="${esc(t('col_phone'))}" ${((c.key === 'inv' && UI.colTab !== 'book') || c.hidden) ? 'disabled' : ''}>${IC.phone}</button><button class="ib" data-a="eye" ${(builtinOf(c.key) || {}).noHide && !(c.key === 'inv' && UI.colTab === 'book') ? 'disabled' : ''}>${c.hidden ? IC.eyeoff : IC.eye}</button><button class="ib" data-a="edit">${IC.edit}</button>${!c.b ? `<button class="ib" data-a="del" style="color:var(--bad)">${IC.trash}</button>` : ''}`}</div>`;
  }).join('');
  const mob = !document.documentElement.classList.contains('pc');
  if (mob) {
    // phone: one line per column (drag handle, name, phone capsule, switch); hidden columns in their own group; tap a row to edit
    const mrow = c => {
      const locked = c.kind === 'id';
      const noHide = (builtinOf(c.key) || {}).noHide && !(c.key === 'inv' && UI.colTab === 'book');
      return `<div class="colrow ${c.hidden ? 'hid' : ''}" data-k="${c.key}">${locked ? `<span class="ib dgl">${IC.lock(18)}</span>` : c.hidden ? `<span class="ib dgl"></span>` : `<button class="ib dgh" aria-label="${esc(t('nav_columns'))}">${IC.drag}</button>`}<span class="nm" ${locked ? '' : 'data-a="edit"'}>${esc(colName(c))}${!c.b ? `<span class="badge">${t('badge_custom')}</span>` : ''}</span>${locked ? `<span class="cnote">${t('col_id_note')}</span>` : `<button class="ib ${onPhone(c) ? 'ph on' : 'ph'}" data-a="ph" title="${esc(t('col_phone'))}" ${((c.key === 'inv' && UI.colTab !== 'book') || c.hidden) ? 'disabled' : ''}>${IC.phone}</button><button class="sw${c.hidden ? '' : ' on'}" data-a="eye" role="switch" aria-checked="${c.hidden ? 'false' : 'true'}" aria-label="${esc(colName(c))}" ${noHide ? 'disabled' : ''}></button>`}</div>`;
    };
    const vis = cols.filter(c => !c.hidden || c.kind === 'id'), hid = cols.filter(c => c.hidden && c.kind !== 'id'); // ID is always hidden in the list but stays the first, locked row
    pageShell(main, t('nav_columns'), `${et.length > 1 ? `<div class="vtrow colstabs" id="colTabs">${et.map(ty => `<button class="vtab${ty === UI.colTab ? ' on' : ''}" data-ty="${ty}" type="button"><span class="vl">${esc(tabName(ty))}</span></button>`).join('')}</div>` : ''}<div class="cgh">${t('cols_shown')} · ${vis.length - 1}</div><div class="group" style="margin:6px 12px">${vis.map(mrow).join('')}</div>${hid.length ? `<div class="cgh">${t('cols_hidden')} · ${hid.length}</div><div class="group" style="margin:6px 12px">${hid.map(mrow).join('')}</div>` : ''}<div class="hint">${t('cols_hint2')}</div>`);
    const ab = main.querySelector('.appbar'); if (ab) ab.insertAdjacentHTML('beforeend', `<button class="ib addtop" id="addCol" aria-label="${esc(t('col_add_btn'))}">${IC.plus}</button>`);
  } else
  pageShell(main, t('nav_columns'), `${et.length > 1 ? `<div class="vtrow colstabs" id="colTabs">${et.map(ty => `<button class="vtab${ty === UI.colTab ? ' on' : ''}" data-ty="${ty}" type="button"><span class="vl">${esc(tabName(ty))}</span></button>`).join('')}</div>` : ''}<div class="hint">${t('cols_hint')}</div><div style="padding:0 12px 8px"><button class="sbtn pri" id="addCol">${IC.plus.replace('width="26" height="26"', 'width="18" height="18"')}${t('col_add_btn')}</button></div><div class="group" style="margin:6px 12px">${rows}</div>`);
  { const p = main.querySelector('.page'); if (p) p.scrollTop = sc0; }
  bindColDrag(main);
  $$('#colTabs [data-ty]', main).forEach(b => b.onclick = () => { UI.colTab = b.dataset.ty; viewColumns(main); });
  $('#addCol').onclick = async () => { if (await colDialog(null)) viewColumns(main); };
  $$('.colrow [data-a]', main).forEach(b => b.onclick = async () => {
    const key = b.closest('.colrow').dataset.k; const c = colDef(key); const a = b.dataset.a;
    if (a === 'ph') { c.ph = !onPhone(c); c.mts = Date.now(); colStamp(); scheduleSave(); UI.listKey = ''; }
    else if (a === 'eye') { c.hidden = !c.hidden; c.mts = Date.now(); colStamp(); scheduleSave(); }
    else if (a === 'edit') { await colDialog(c); }
    else if (a === 'del') { await delColumnFlow(c); }
    viewColumns(main);
  });
}
async function delColumnFlow(c) {
  const key = c.key;
  for (; ;) {
    const r = await ask({ title: t('col_del_title', { x: colName(c) }), text: t('col_del_text'), buttons: [{ label: t('col_move_btn'), v: 'move', cls: 'b1' }, { label: t('col_rename_btn'), v: 'rename', cls: 'b3' }, { label: t('col_del_export'), v: 'export', cls: 'b3' }, { label: t('btn_cancel'), v: null }, { label: t('col_del_ok'), v: 'del', cls: 'bad' }] });
    if (r === 'export') { await exportColumnXlsx(key); continue; }
    if (r === 'rename') { await colDialog(c); break; }
    if (r === 'move') { if (await moveColumnData(c)) break; continue; }
    if (r === 'del') { deleteColumn(key); UI.listKey = ''; }
    break;
  }
}
// move the data of one column into another (optionally deleting the source column afterwards)
async function moveColumnData(src) {
  const srcOk = ['text', 'number', 'date', 'list'].includes(src.kind);
  const targets = liveCols().filter(c => c.key !== src.key && c.kind === 'text' && c.key !== 'inv');
  if (!srcOk || !targets.length) { toast(t('col_move_none')); return false; }
  const recs = DB.records.filter(r => !r.purged);
  const val = (c, r) => String(cellText(c, r) ?? '').trim();
  const plan = (tc, pol) => {
    let move = 0, conf = 0; const todo = [];
    for (const r of recs) {
      const v = val(src, r); if (!v) continue;
      const cur = String(r[tc.key] ?? '').trim();
      if (!cur) { todo.push([r, v]); move++; }
      else if (norm(cur) === norm(v)) { /* already same */ }
      else {
        conf++;
        if (pol === 'replace') todo.push([r, v]);
        else if (pol === 'join') todo.push([r, cur + ' / ' + v]);
      }
    }
    return { move, conf, todo };
  };
  const tgtDef = targets.find(c => c.key === 'author') || targets[0];
  const res = await ask({
    title: t('col_move_title', { x: colName(src) }),
    html: `<div class="fld"><div class="lbl">${t('col_move_to')}</div><select class="inp" id="mvT">${targets.map(c => `<option value="${c.key}" ${c.key === tgtDef.key ? 'selected' : ''}>${esc(colName(c))}</option>`).join('')}</select></div>
      <div class="fld"><div class="lbl">${t('col_move_conf')}</div><select class="inp" id="mvP"><option value="keep">${t('col_move_keep')}</option><option value="replace">${t('col_move_replace')}</option><option value="join">${t('col_move_join')}</option></select></div>
      <label class="setrow" style="padding:8px 0"><input type="checkbox" id="mvD" checked style="margin-right:10px"><span class="tt">${t('col_move_del', { x: esc(colName(src)) })}</span></label>
      <div class="hint" id="mvI" style="padding:4px 0"></div>`,
    onMount: m => {
      const upd = () => { const p = plan(colDef($('#mvT', m).value), $('#mvP', m).value); $('#mvI', m).textContent = t('col_move_info', { a: p.move, b: p.conf }); };
      $('#mvT', m).onchange = upd; $('#mvP', m).onchange = upd; upd();
    },
    buttons: [{ label: t('btn_cancel'), v: null }, { label: t('col_move_go'), cls: 'b1', v: m => ({ key: $('#mvT', m).value, pol: $('#mvP', m).value, del: $('#mvD', m).checked }) }]
  });
  if (!res) return false;
  const tc = colDef(res.key); const p = plan(tc, res.pol);
  const bk = await ask({ title: t('conf_title'), text: t('col_move_bk', { a: p.todo.length }), buttons: [{ label: t('btn_cancel'), v: null }, { label: t('col_move_nobk'), v: 'no', cls: 'b3' }, { label: t('col_move_bkgo'), v: 'bk', cls: 'b1' }] });
  if (!bk) return false;
  if (bk === 'bk') { const n = await createBackup(); if (n) toast(t('backup_done', { f: n })); }
  for (const [r, v] of p.todo) updateRecord(r, { [tc.key]: v });
  if (res.del && !src.b) deleteColumn(src.key);
  UI.listKey = ''; scheduleSave();
  toast(t('col_move_done', { n: p.todo.length }), 2500);
  return true;
}
async function colDialog(def) {
  const isNew = !def; let kind = def ? def.kind : 'text';
  const b = def && builtinOf(def.key);
  const nameInp = ['ru', 'tk', 'en'].map(l => `<div class="fld"><div class="lbl">${t('newcol_' + l)}</div><input class="inp" id="nm_${l}" value="${esc(def && def.names ? (def.names[l] || '') : '')}" placeholder="${b ? esc(I18N[l][b.i18n]) : ''}" autocomplete="off"></div>`).join('');
  const afterOpts = isNew ? `<div class="fld"><div class="lbl">${t('insert_after')}</div><select class="inp" id="after"><option value="__start">${t('col_pos_start')}</option>${liveCols().filter(c => c.kind !== 'id').map(c => `<option value="${c.key}">${esc(colName(c))}</option>`).join('')}</select></div>` : '';
  const typeChips = isNew ? `<div class="fld"><div class="lbl">${t('col_type_label')}</div><div class="typechips" id="kinds">${KINDS.map(k => `<button class="chip ${k === kind ? 'on' : ''}" data-k="${k}">${t(KIND_LABEL[k])}</button>`).join('')}</div></div>` : '';
  const optsBox = `<div class="fld ${kind === 'list' ? '' : 'hidden'}" id="optsw"><div class="lbl">${t('col_opts')}</div><textarea class="inp" id="opts" rows="4">${esc((def && def.opts || []).join('\n'))}</textarea></div>`;
  let result = false, wNew, wantDel = false;
  const curW = def ? colW(def) : 0;
  const widthBox = isNew ? '' : `<div class="fld"><div class="lbl">${t('col_width')}: <b id="wv">${curW}</b> px</div><div class="typechips" id="wch"><button class="chip" data-p="0.6">${t('w_narrow')}</button><button class="chip" data-p="1">${t('w_mid')}</button><button class="chip" data-p="1.7">${t('w_wide')}</button><button class="chip" data-p="0">${t('w_reset')}</button></div><input type="range" id="wr" min="${CW_MIN}" max="${CW_MAX}" step="2" value="${curW}" style="width:100%;margin-top:8px"></div>`;
  await ask({
    title: isNew ? t('newcol_title') : t('col_edit'), html: nameInp + widthBox + typeChips + optsBox + afterOpts,
    onMount: m => {
      if (!isNew) {
        const wr = $('#wr', m), wv = $('#wv', m);
        wr.oninput = () => { wNew = +wr.value; wv.textContent = wr.value; };
        $$('#wch .chip', m).forEach(ch => ch.onclick = () => { const f = +ch.dataset.p; if (!f) { wNew = 0; wr.value = defW(def); wv.textContent = defW(def); } else { wNew = Math.max(CW_MIN, Math.min(CW_MAX, Math.round(defW(def) * f))); wr.value = wNew; wv.textContent = wNew; } });
      }
      if (isNew) { const s = $('#after', m); s.value = liveCols().filter(c => c.kind !== 'id').slice(-1)[0].key; }
      $$('#kinds .chip', m).forEach(ch => ch.onclick = () => { kind = ch.dataset.k; $$('#kinds .chip', m).forEach(x => x.classList.toggle('on', x === ch)); $('#optsw', m).classList.toggle('hidden', kind !== 'list'); });
      if (!isNew && def.kind !== 'list') $('#optsw', m).classList.add('hidden');
    },
    buttons: [{ label: t('btn_cancel'), v: null }, ...(!isNew && !def.b && !document.documentElement.classList.contains('pc') ? [{ label: t('col_del_ok'), cls: 'bad', v: () => { wantDel = true; return true; } }] : []), {
      label: isNew ? t('btn_add') : t('btn_save'), cls: 'b1',
      check: m => { const any = ['ru', 'tk', 'en'].some(l => $('#nm_' + l, m).value.trim()); if (!any && (isNew || !def.b)) { toast(t('col_err_name')); return false; } return true; },
      v: m => {
        const names = {}; ['ru', 'tk', 'en'].forEach(l => names[l] = $('#nm_' + l, m).value.trim());
        const opts = $('#opts', m).value.split('\n').map(x => x.trim()).filter(Boolean);
        if (isNew) addColumn({ names, kind, opts: kind === 'list' ? opts : [], afterKey: $('#after', m).value });
        else { def.names = Object.values(names).some(Boolean) ? names : null; if (def.kind === 'list') def.opts = opts; def.mts = Date.now(); colStamp(); scheduleSave(); }
        if (!isNew && wNew !== undefined) { setColW(def, wNew); saveHeader(); UI.listKey = ''; }
        result = true; return true;
      }
    }],
  });
  if (wantDel) { await delColumnFlow(def); return true; }
  if (result) UI.listKey = '';
  return result;
}


// phone: drag a kind by its handle to change the order of the kinds (tabs, columns, reports...); the row cannot leave the group
function bindTypeDrag(main, again) {
  const grp = $('#tyGrp', main), page = $('.page', main); if (!grp || !page) return;
  grp.addEventListener('pointerdown', e => {
    const h = e.target.closest('.dgh'); if (!h) return; e.preventDefault();
    const row = h.closest('.tyrow'), rows = $$('.tyrow', grp), from = rows.indexOf(row), rh = row.offsetHeight;
    let y = e.clientY, y0 = e.clientY, st0 = page.scrollTop, to = from, spd = 0, raf = 0;
    h.setPointerCapture(e.pointerId); row.classList.add('drag');
    const apply = () => {
      const dy = Math.max(rows[0].offsetTop - row.offsetTop, Math.min(rows[rows.length - 1].offsetTop - row.offsetTop, y - y0 + (page.scrollTop - st0))); row.style.transform = `translateY(${dy}px)`;
      const nt = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / rh)));
      if (nt !== to) { to = nt; rows.forEach((r, i) => { if (r === row) return; const sh = from < to && i > from && i <= to ? -rh : from > to && i < from && i >= to ? rh : 0; r.style.transition = 'transform .15s'; r.style.transform = sh ? `translateY(${sh}px)` : ''; }); }
    };
    const tick = () => { if (spd) { page.scrollTop += spd; apply(); } raf = requestAnimationFrame(tick); };
    const mv = ev => { y = ev.clientY; const r = page.getBoundingClientRect(); spd = y < r.top + 64 ? -8 : y > r.bottom - 64 ? 8 : 0; apply(); };
    const up = async () => {
      cancelAnimationFrame(raf); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
      if (to !== from) { const ks = rows.map(r => r.dataset.k); const [m] = ks.splice(from, 1); ks.splice(to, 0, m); H.typeOrder = ks; UI.listKey = ''; await saveHeader(); }
      const keep = page.scrollTop; again(); const p2 = $('.page', main); if (p2) p2.scrollTop = keep;
    };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); raf = requestAnimationFrame(tick);
  });
}

// ---------- settings ----------
async function viewSettings(main) {
  const hasPin = Auth.hasPin();
  // the fingerprint answer is cached: an await here made Settings appear AFTER the page-change animation (old screen under it) and with the wrong scroll
  let bioOk = UI._bio;
  if (bioOk === undefined) bioOk = UI._bio = !!(Native.isApp && await Native.bioAvailable());
  else if (Native.isApp) Native.bioAvailable().then(v => { UI._bio = !!v; });
  const cur0 = main.querySelector('.page'); const sc = cur0 && cur0.dataset.set ? cur0.scrollTop : 0; // keep the place only when this very screen is redrawn
  const alOpts = [[0, t('al_now')], [60, t('al_1')], [300, t('al_5')], [900, t('al_15')], [-1, t('al_never')]];
  const bk = H.lastBackup ? t('set_backup_last', { d: fmtDateTime(H.lastBackup) }) : t('backup_never');
  const G = (h, body) => `<div class="grt">${h}</div><div class="group">${body}</div>`;
  pageShell(main, t('set_title'), `
  ${G(t('set_g_look'), `<div class="setrow col"><div class="tt">${t('set_lang')}</div>${segHtml('sLang', [['tk', 'Türkmençe'], ['ru', 'Русский'], ['en', 'English']], H.lang).replace('margin:8px 14px', '')}</div>
  <div class="setrow col"><div class="tt">${t('set_font')}</div>${segHtml('sFont', [['s', t('font_s')], ['m', t('font_m')], ['l', t('font_l')]], H.font)}</div>
  <div class="setrow col"><div class="tt">${t('anim_title')}</div>${segHtml('sAnim', [['1', t('anim_1')], ['2', t('anim_2')], ['3', t('anim_3')]], animLevel())}</div>`)}
  ${document.documentElement.classList.contains('pc') ? '' : G(t('set_g_theme'), rowSwitch('sThemeAuto', t('set_theme_auto'), t('set_theme_auto_sub'), !!H.themeAuto))}
  ${document.documentElement.classList.contains('pc') ? G(t('set_g_types'), typeOrder().map(k => { const lock = typeLocked(k); return rowSwitch('sTy_' + k, t('type_' + k + '_pl'), lock ? t('set_type_locked') : '', !!H.types[k], lock); }).join('')) : `<div class="grt">${t('set_g_types')}</div><div class="group" id="tyGrp">${typeOrder().map(k => { const lock = typeLocked(k); return `<div class="colrow tyrow" data-k="${k}"><button class="ib dgh" aria-label="${esc(t('set_types_hint'))}">${IC.drag}</button><span class="nm">${esc(t('type_' + k + '_pl'))}</span>${lock ? `<span class="cnote">${esc(t('set_type_locked'))}</span>` : ''}<button class="sw${H.types[k] ? ' on' : ''}${lock ? ' dis' : ''}" id="sTy_${k}" role="switch" aria-checked="${H.types[k] ? 'true' : 'false'}"></button></div>`; }).join('')}</div>`}
  ${G(t('set_g_sections'), rowSwitch('sRep', t('nav_reports'), t('set_rep_sub'), H.repOn !== false))}
  ${G(t('set_g_list'), rowLink('sCols', t('set_columns')) + (Native.cap ? rowLink('sNative', 'Нативный список (проба)') : ''))}
  ${G(t('set_g_sec'), `${rowSwitch('sEnc', t('set_encrypt'), t('set_encrypt_sub'), hasPin)}${hasPin ? rowLink('sPw', t('set_password')) : ''}
  ${hasPin ? `<div class="setrow col"><div class="tt">${t('set_autolock')}</div><select class="inp" id="sAl">${alOpts.map(([v, l]) => `<option value="${v}" ${H.autolock === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  ${rowSwitch('sBio', t('set_bio'), bioOk ? t('set_bio_sub') : t('set_bio_na'), H.bio && bioOk, !bioOk)}` : ''}
  ${rowSwitch('sShot', t('set_shot'), Native.canBlockShots() ? t('set_shot_sub') : t('set_shot_na'), H.shot)}`)}
  ${G(t('set_g_data'), rowLink('sBackup', t('set_backup'), bk))}
  ${G(t('set_g_about'), `<div class="setrow" id="verRow"><div class="tt">${t('set_version')}</div><span class="ss">${APP_VERSION}</span></div>`)}`);
  { const pg = main.querySelector('.page'); pg.dataset.set = '1'; pg.scrollTop = sc; }
  const again = () => viewSettings(main);
  $$('#sLang button', main).forEach(b => b.onclick = async () => { await setLang(b.dataset.v); });
  $$('#sAnim button', main).forEach(b => b.onclick = async () => { H.anim = +b.dataset.v; applyPrefs(); await saveHeader(); again(); });
  $$('#sFont button', main).forEach(b => b.onclick = async () => { H.font = b.dataset.v; applyPrefs(); await saveHeader(); again(); });
  bindTypeDrag(main, again);
  TYPES.forEach(k => { const el = $('#sTy_' + k, main); if (el) el.onclick = async () => {
    if (typeLocked(k)) return;
    const on = Object.values(H.types).filter(Boolean).length;
    if (H.types[k] && on <= 1) { toast(t('set_type_last')); return; }
    H.types[k] = !H.types[k]; if (UI.tab === k && !H.types[k]) UI.tab = ''; UI.listKey = ''; UI._st = null; await saveHeader(); again();
  }; });
  $('#sRep').onclick = async () => { H.repOn = H.repOn === false; await saveHeader(); again(); };
  { const ta = $('#sThemeAuto'); if (ta) ta.onclick = async () => {
    if (H.themeAuto) { H.themeAuto = false; await saveHeader(); again(); return; }
    let want = H.theme; try { want = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { /* keep */ }
    if (want !== H.theme) await window.switchTheme(want);
    H.themeAuto = true; await saveHeader(); again();
  }; }
  if ($('#sAl')) $('#sAl').onchange = async e => { H.autolock = +e.target.value; await saveHeader(); };
  $('#sEnc').onclick = async () => {
    if (hasPin) {
      const pw = await askPassword(t('enc_off_warn'));
      if (pw) { await Native.bioClear(); await Auth.disablePin(); toast(t('enc_off_ok')); }
    } else {
      const pin = await askNewPin(t('set_encrypt'));
      if (pin) { await Auth.enablePin(pin); toast(t('enc_on_ok')); }
    }
    again();
  };
  $('#sShot').onclick = async () => { H.shot = !H.shot; await saveHeader(); await Native.setShotBlock(H.shot); again(); };
  if ($('#sBio')) $('#sBio').onclick = async () => {
    if (!bioOk) return;
    if (H.bio) { await Native.bioClear(); H.bio = false; }
    else { const pw = await askPassword(t('set_bio')); if (pw && await Native.bioSave(pw)) H.bio = true; }
    await saveHeader(); again();
  };
  if ($('#sPw')) $('#sPw').onclick = async () => {
    const pin = await askNewPin(t('set_password'), true);
    if (pin) { await Auth.changePw(pin); if (H.bio) await Native.bioSave(pin); toast(t('pw_ok')); }
  };
  { const nl = $('#sNative'); if (nl) nl.onclick = () => openNativeList(); }
  $('#sCols').onclick = () => goRoute('columns', 'settings'); $('#sBackup').onclick = () => goRoute('backup', 'settings');
}

// ---------- import / export ----------
function viewIE(main) {
  const et = enabledTypes(); if (!UI.ieTy || (UI.ieTy !== 'all' && !et.includes(UI.ieTy))) UI.ieTy = 'all';
  const opts = et.length > 1 ? [['all', t('ie_all')], ...et.map(k => [k, tabName(k)])] : null;
  pageShell(main, t('ie_title'), `${opts ? kindTabs('ieTy', opts, UI.ieTy) : ''}<div class="group" style="margin-top:8px">${rowLink('iImp', t('ie_import_xlsx'))}${rowLink('iXlsx', t('ie_export_xlsx'))}${rowLink('iCsv', t('ie_export_csv'))}</div>
  <div class="hint">${t('ie_warn_hint')}</div>`);
  setTimeout(() => ensureXlsx().catch(() => { }), 300); // warm up the Excel library once the screen is on (not at start-up)
  $('#iImp').onclick = () => startImport(UI.ieTy);
  $$('#ieTy [data-ty]', main).forEach(b => b.onclick = () => { UI.ieTy = b.dataset.ty; viewIE(main); });
  const plain = fn => async () => { if (await confirmDlg(t('ie_warn_plain'), t('ok'))) await fn(UI.ieTy); };
  $('#iXlsx').onclick = plain(exportXlsx); $('#iCsv').onclick = plain(exportCsv);
}
// ---------- backup (own menu item; used to live in Settings) ----------
function viewBackup(main) {
  const last = H.lastBackup ? t('set_backup_last', { d: fmtDateTime(H.lastBackup) }) : t('backup_never');
  pageShell(main, t('nav_backup'), `<div class="group"><div class="setrow"><div class="tt">${t('set_backup')}<div class="ss">${last}</div>${H.enc ? `<div class="ss">${t('ie_enc_note')}</div>` : ''}</div><button class="sbtn pri" id="bkNow">${t('set_backup_btn')}</button></div>
    <button class="setrow" id="bkRest"><div class="tt">${t('ie_restore')}</div><span class="chev">${IC.chev}</span></button></div>
  ${folderPlugin() ? `<div class="grt">${t('bk_folder')}</div><div class="group">
    <button class="setrow" id="bkDir"><div class="tt">${H.bkDir ? esc(t('bk_dir_is', { n: H.bkDir.name })) : t('bk_dir_pick')}<div class="ss">${H.bkDir ? t('bk_dir_change') : t('bk_dir_none')}</div></div><span class="chev">${IC.chev}</span></button>
    ${H.bkDir ? `${rowSwitch('bkAuto', t('bk_auto'), t('bk_auto_sub') + (H.lastAuto ? ' ' + t('bk_auto_last', { d: fmtDateTime(H.lastAuto) }) : ''), !!H.bkAuto)}` : ''}</div>` : ''}
  ${Native.cap ? `<div class="hint">${t('backup_warn')}</div>` : ''}`);
  $('#bkNow').onclick = async () => { // with a folder chosen the copy goes straight into it, otherwise through the system share sheet
    if (H.bkDir && folderPlugin()) { const n = await backupToFolder(false); if (n) toast(t('bk_done', { f: n })); } else { const n = await createBackup(); if (n) toast(t('backup_done', { f: n })); }
    viewBackup(main); };
  $('#bkRest').onclick = async () => { const f = await pickFile('.json,application/json'); if (f) await restoreFromFile(f); };
  if ($('#bkDir')) {
    $('#bkDir').onclick = async () => { if (await pickBackupFolder()) viewBackup(main); };
    if ($('#bkAuto')) $('#bkAuto').onclick = async () => {
      H.bkAuto = !H.bkAuto; await saveHeader(); viewBackup(main);
      if (H.bkAuto) { H.lastAuto = 0; H.lastAutoTry = 0; await autoBackupMaybe(true); if (UI.route === 'backup') viewBackup(main); } // the first copy is made at once, so it is clear that it works
    };
  }
}
async function restoreFromFile(f) {
  const payload = await readFilePayload(await readText(f), 'backup'); if (!payload) return;
  if (!(await confirmDlg(t('restore_confirm'), t('ie_restore'), true))) return;
  const n = await restoreBackup(payload); UI.listKey = ''; toast(t('restore_ok', { n: fmtInt(n), w: noun('rec', n) }));
}
async function readFilePayload(text, kind) {
  let pw = DB._pw;
  for (let tries = 0; tries < 3; tries++) {
    try { const p = await openFile(text, pw); if (p.kind !== kind) throw new Error('format'); return p; }
    catch (e) {
      if (e.message === 'password') {
        const v = await ask({ title: t('file_pw'), html: `<input class="inp" id="fp" type="password" autocomplete="off">`, buttons: [{ label: t('btn_cancel'), v: null }, { label: t('ok'), cls: 'b1', v: m => $('#fp', m).value }] });
        if (v == null) return null; pw = v; if (tries > 0) toast(t('file_pw_wrong'));
      } else { toast(t('file_err')); return null; }
    }
  }
  toast(t('file_pw_wrong')); return null;
}

// ---------- Excel import ----------
async function startImport(fixedTy, presetFile) {
  const f = presetFile || await pickFile('.xlsx,.xls,.csv'); if (!f) return;
  let plan;
  try {
    plan = await withBusy(t('imp_progress'), async () => { await ensureXlsx(); const p = buildImportPlan(parseWorkbook(await readBuf(f)), f.name); if (!p.empty) { UI.imp = { plan: p, fixedTy: fixedTy && fixedTy !== 'all' ? fixedTy : '' }; recomputeImport(); } return p; });
  } catch (e) { console.error(e); UI.imp = null; toast(t('file_err')); return; }
  if (plan.empty) { UI.imp = null; toast(t('imp_empty')); return; }
  // the file has kinds that are switched off: offer to switch them on (otherwise those rows are listed as skipped)
  const off = UI.imp.fixedTy ? [] : TYPES.filter(k => !H.types[k] && UI.imp.rv.some(x => x.vals.type === k));
  if (off.length) {
    const yes = await ask({ title: t('imp_enable_title'), text: t('imp_enable_text', { k: off.map(tabName).join(', ') }), dismiss: false, buttons: [{ label: t('imp_enable_no'), v: false, cls: 'b2' }, { label: t('imp_enable_yes'), v: true, cls: 'b1' }] });
    if (yes) { off.forEach(k => { H.types[k] = true; }); await saveHeader(); }
    withBusy(t('imp_progress'), async () => recomputeImport());
  }
  if (UI.route === 'import') renderRoute(); else goRoute('import', 'ie');
}
function recomputeImport() {
  const I = UI.imp; I.rv = planRowValues(I.plan);
  if (I.fixedTy) { I.ty = I.fixedTy; I.rv.forEach(x => { x.vals.type = I.fixedTy; x.typeBad = false; }); } // the switcher on the Import screen decides the kind of every row
  else if (!I.ty) I.ty = enabledTypes().includes(UI.tab) ? UI.tab : enabledTypes()[0];
  const d = detectImportDups(I.plan, I.rv, I.ty); I.dups = d.dups; I.skipped = d.skipped;
  I.typeBad = I.rv.filter(x => x.typeBad).length;
}
function viewImport(main) {
  const I = UI.imp; if (!I) { UI.route = 'books'; return renderRoute(); }
  const p = I.plan;
  const undet = p.cols.filter(c => c.target === 'new' && c.undetected && !c.chosen);
  const colRows = p.cols.map((c, i) => {
    let st, sel = '', cls = '';
    if (c.reason === 'id') st = t('imp_ignored');
    else if (c.target === 'ignore') {
      st = t('imp_col_ignore');
      // a matched column the user ignored can be switched back (target0 = the column it was matched to)
      const d0 = c.target0 && colDef(c.target0);
      if (d0) sel = `<select data-i="${i}"><option value="keep">${esc(t('imp_matched', { x: colName(d0) }))}</option><option value="ignore" selected>${esc(t('imp_col_ignore'))}</option></select>`;
    }
    else if (c.target === 'new') {
      st = c.undetected && !c.chosen ? t('imp_undetected') : t('imp_new'); if (c.undetected && !c.chosen) cls = 'und';
      sel = `<select data-i="${i}">${c.undetected && !c.chosen ? `<option value="">${t('imp_choose')}</option>` : ''}${KINDS.map(k => `<option value="${k}" ${c.kind === k && (!c.undetected || c.chosen) ? 'selected' : ''}>${t(KIND_LABEL[k])}</option>`).join('')}<option value="ignore" ${c.kind === 'ignore' ? 'selected' : ''}>${t('imp_col_ignore')}</option></select>`;
    } else {
      st = t('imp_matched', { x: colName(colDef(c.target)) });
      sel = `<select data-i="${i}"><option value="keep" selected>${t(KIND_LABEL[colDef(c.target).kind] || 'type_text')}</option><option value="ignore">${t('imp_col_ignore')}</option></select>`;
    }
    return `<div class="fcol ${cls}"><div style="flex:1;min-width:0"><div class="nm">${esc(c.name)}</div><div class="st">${esc(st)}</div></div>${sel}${c.undetected && !c.chosen ? '<span class="pill" style="background:#F0D58A;color:#5C4300">!</span>' : ''}</div>`;
  }).join('');
  const dupRows = I.dups.slice(0, 100).map((d, k) => {
    const v = I.rv[d.row].vals; const kindT = d.kind === 'exact' ? t('imp_dup_kind_exact') : d.kind === 'name' ? t('imp_dup_kind_name') : t('imp_dup_kind_file');
    // same inventory number: only skip / update (in the archive) — "add" would duplicate the number
    const acts = (d.kind === 'file' ? (d.byInv ? ['skip'] : ['skip', 'add']) : (d.byInv ? ['skip', 'update'] : ['skip', 'update', 'add'])).map(a => `<button data-k="${k}" data-a="${a}" class="${d.act === a ? 'on' : ''}">${t('imp_' + a)}</button>`).join('');
    // right side = what the record already in the list shows differently from the file row: its title when the inventory number matched, its inventory number when title+author matched (nothing for a book without number)
    const exr = d.uuid ? byUuid().get(d.uuid) : null, qo = LANG === 'en' ? '“' : '«', qc = LANG === 'en' ? '”' : '»';
    const side = !exr ? '' : d.kind === 'exact' ? (exr.title ? qo + exr.title + qc : '') : ((hasInvType(tyOf(exr)) && exr.inv) ? t('ref_inv', { inv: exr.inv }) : '');
    return `<div class="dup"><div class="h"><span>${esc(v.inv)} · ${esc(v.title || '')}</span><span style="color:var(--bad)">${esc(side)}</span></div><div class="s">${kindT}</div><div class="acts">${acts}</div></div>`;
  }).join('');
  const canAdd = I.rv.length - I.skipped.length - I.dups.filter(d => d.act !== 'add').length;
  const et = enabledTypes();
  const tySel = et.length > 1 && !I.fixedTy ? `<div class="sect">${t('imp_kind')}</div><div class="hint" style="margin-top:0">${t('imp_kind_sub')}</div>${kindTabs('imTy', et.map(k => [k, tabName(k)]), I.ty)}` : '';
  const whyT = w => t(w === 'noinv' ? 'imp_why_noinv' : w === 'notitle' ? 'imp_why_notitle' : 'imp_why_off');
  const skipRows = I.skipped.length ? `<div class="sect">${t('imp_skipped_h', { n: I.skipped.length })}</div><div class="group">${I.skipped.slice(0, 50).map(k => { const v = I.rv[k.row].vals; return `<div class="setrow"><div class="tt">${esc(t('imp_row', { n: k.row + 2 }))} · ${esc(v.title || v.inv || '–')}<div class="ss">${esc(whyT(k.why))}</div></div></div>`; }).join('')}</div>${I.skipped.length > 50 ? `<div class="hint">${t('ch_more', { n: I.skipped.length - 50 })}</div>` : ''}` : '';
  const newCols = p.cols.filter(c => c.target === 'new' && c.kind !== 'ignore').length;
  pageShell(main, t('imp_title'), `
  <div class="group" style="margin-top:10px"><div class="setrow">${IC.file}<div class="tt">${esc(p.fileName)}<div class="ss">${t('imp_found', { r: fmtInt(p.body.length), rw: noun('row', p.body.length), c: p.nCols, cw: noun('col', p.nCols) })}</div></div></div></div>
  ${tySel}
  <div class="sect">${t('imp_file_cols')}</div><div class="group">${colRows}</div>
  ${undet.length ? `<div class="banner" style="margin-top:10px">${IC.warn}<span>${t('imp_warn', { x: undet.map(c => c.name).join(', ') })}</span></div>` : ''}
  ${skipRows}
  ${I.typeBad ? `<div class="banner" style="margin-top:10px">${IC.warn}<span>${t('imp_type_unrec', { n: I.typeBad })}</span></div>` : ''}
  ${I.dups.length ? `<div class="sect">${t('imp_dups')} · ${t('imp_dups_n', { n: I.dups.length, w: noun('dup', I.dups.length) })}</div><div class="hint" style="margin-top:0">${t('imp_dups_sub')}</div>
  <div class="dup"><div class="s">${t('imp_apply_all')}</div><div class="acts"><button data-all="skip">${t('imp_skip')}</button><button data-all="update">${t('imp_update')}</button><button data-all="add">${t('imp_add')}</button></div></div>${dupRows}
  ${I.dups.length > 100 ? `<div class="hint">${t('ch_more', { n: I.dups.length - 100 })}</div>` : ''}
  <div style="padding:6px 12px"><button class="sbtn" id="dupX">${t('imp_dups_export')}</button></div>` : ''}
  <div class="hint" style="text-align:center;margin-top:16px">${t('imp_summary', { a: fmtInt(Math.max(0, canAdd)), w: noun('rec', canAdd), c: newCols })}</div>
  ${undet.length ? `<div class="hint" style="text-align:center;color:var(--bad);margin-top:0">${t('imp_load_hint', { x: undet[0].name })}</div>` : ''}
  <div style="padding:6px 12px"><button class="btn b1" id="load" style="width:100%" ${undet.length ? 'disabled' : ''}>${t('imp_load')}</button></div>`);
  $$('.fcol select', main).forEach(s => s.onchange = () => {
    const c = p.cols[+s.dataset.i]; const v = s.value;
    if (c.target === 'new') { if (v) { c.kind = v; c.chosen = true; } }
    else if (v === 'ignore') { if (c.target !== 'ignore') { c.target0 = c.target; c.target = 'ignore'; } }
    else if (v === 'keep' && c.target === 'ignore' && c.target0) { c.target = c.target0; c.target0 = null; }
    withBusy(t('imp_progress'), async () => recomputeImport()).then(() => viewImport(main));
  });
  $$('#imTy [data-ty]', main).forEach(b => b.onclick = () => { I.ty = b.dataset.ty; withBusy(t('imp_progress'), async () => recomputeImport()).then(() => viewImport(main)); });
  $$('.acts button[data-a]', main).forEach(b => b.onclick = () => { I.dups[+b.dataset.k].act = b.dataset.a; viewImport(main); });
  const actOk = (d, a) => !(a === 'update' && d.kind === 'file') && !(a === 'add' && d.byInv);
  $$('.acts button[data-all]', main).forEach(b => b.onclick = () => { I.dups.forEach(d => { if (actOk(d, b.dataset.all)) d.act = b.dataset.all; }); viewImport(main); });
  const dx = $('#dupX'); if (dx) dx.onclick = () => exportDupsXlsx(p, I.rv, I.dups);
  $('#load').onclick = async () => {
    const st = await withBusy(t('imp_progress'), async () => { const x = applyImport(p, I.rv, I.dups, I.ty); syncTypes(); await flushSave(); return x; }); UI.imp = null; UI.listKey = ''; UI._st = null;
    const per = Object.entries(st.by).map(([k, o]) => `${tabName(k)}: +${o.added}${o.updated ? ' ~' + o.updated : ''}`).join(' · ');
    toast(t('imp_result', { a: st.added, u: st.updated, s: st.skipped }) + (per && Object.keys(st.by).length > 1 ? ' — ' + per : ''), 5500);
    goRoute('books'); refreshList();
  };
}

// TRIAL: the records of the current kind (with its search / filters) shown by Android's own list
async function openNativeList() {
  const P = Native.plugin('GaznaList') || Native.cap.registerPlugin('GaznaList');
  ensureFilter(); UI.listKey = '';
  const list = computeList(), cols = tableCols();
  if (!list.length) { toast(t('list_empty')); return; }
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  const data = {
    title: cols.length && UI.tab ? tabName(UI.tab) : 'Gazna',
    cols: cols.map(c => ({ key: c.key, kind: c.kind, name: colName(c), w: colW(c) })),
    rows: list.map(r => [r.uuid, r.pin ? 1 : 0, ...cols.map(c => c.kind === 'check' ? (r[c.key] ? 1 : 0) : String(cellText(c, r) ?? ''))]),
    colors: { bg: v('--bg'), surface: v('--surface'), text: v('--text'), muted: v('--muted'), border: v('--border'), bar: v('--bar'), barText: v('--bar-text'), ok: v('--ok'), bad: v('--bad'), pin: v('--row-hl') },
    font: parseFloat(cs.fontSize) || 16, rowH: rowHeightPx(), secure: !!H.shot,
  };
  UI.nativeList = true;
  let res = {};
  try { res = await P.open(data); } catch (e) { console.warn('native list', e); toast(t('err_generic')); }
  UI.nativeList = false;
  if (res.leftAt) { // the app was left from the native screen: the usual auto-lock rules, counted from that moment
    if (DB.unlocked && Auth.hasPin() && H.autolock >= 0 && Date.now() - res.leftAt >= H.autolock * 1000) doLock();
    return;
  }
  if (res.uuid) { goRoute('books'); setTimeout(() => openCard(res.uuid), 350); }
}
