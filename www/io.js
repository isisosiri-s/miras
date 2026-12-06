'use strict';
/* Gazna I/O: files, Excel/CSV/JSON, import planning, sync merge */

// ---------- saving / picking files ----------
async function saveFile(name, blob) {
  if (window.GaznaNative && GaznaNative.saveFile) { // PC: false = user closed the dialog, error = disk full / no access / file busy
    try { return await GaznaNative.saveFile(name, blob); } catch (e) { console.warn('save', e); toast(t('save_fail'), 5000); return false; }
  }
  const cap = window.Capacitor;
  if (cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins.Filesystem && cap.Plugins.Share) {
    // phone: true = saved / handed to another app, false = cancelled or failed (callers must not report a backup then)
    let res;
    try { const buf = new Uint8Array(await blob.arrayBuffer()); res = await cap.Plugins.Filesystem.writeFile({ path: name, data: toB64(buf), directory: 'CACHE' }); }
    catch (e) { console.warn('save', e); toast(t('save_fail'), 5000); return false; }
    // Share rejects when the user closes the share sheet
    const share = async () => { try { await cap.Plugins.Share.share({ title: name, url: res.uri, dialogTitle: name }); return true; } catch (e) { console.warn('share', e); return false; } };
    if (!DB.unlocked) return false; // locked meanwhile (auto-lock): never show the save sheet over the PIN screen
    const how = await ask({ title: name, sheet: true, buttons: [{ label: t('save_dev'), v: 'save', cls: 'b1' }, { label: t('save_share'), v: 'share', cls: 'b2' }, { label: t('btn_cancel'), v: null, cls: 'bd' }] });
    if (how === 'share') return share();
    if (how === 'save') {
      let P = cap.Plugins.GaznaFiles; try { P = P || cap.registerPlugin('GaznaFiles'); } catch (e) { }
      try { const r = await P.save({ name, mime: blob.type || 'application/octet-stream', src: res.uri }); if (r && r.saved) { toast(t('file_saved')); return true; } return false; }
      catch (e) { console.warn('save', e); return share(); }
    }
    return false;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return true;
}
function pickFile(accept) {
  return new Promise(res => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept || '';
    inp.style.display = 'none'; document.body.appendChild(inp);
    inp.onchange = () => { const f = inp.files[0]; inp.remove(); res(f || null); };
    inp.addEventListener('cancel', () => { inp.remove(); res(null); });
    inp.click();
  });
}
const readText = f => f.text();
const readBuf = f => f.arrayBuffer();

// ---------- export tables ----------
function boolText(v) { return v ? t('yes') : t('no'); }
function exportMatrix(recs, cols) {
  const head = cols.map(c => colName(c, false));
  const rows = recs.map(r => cols.map(c => {
    const v = r[c.key];
    switch (c.kind) {
      case 'id': return r.id;
      case 'check': return boolText(v);
      case 'number': return v === '' || v == null ? '' : v;
      case 'date': return v || '';
      case 'type': return v ? t('type_' + v) : '';
      default: return v ?? '';
    }
  }));
  return [head, ...rows];
}
function addSheet(wb, aoa, sheetName) {
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = aoa[0].map((_, i) => ({ wch: Math.min(48, Math.max(8, ...aoa.slice(0, 200).map(r => String(r[i] ?? '').length)) + 2) }));
  if (aoa.length > 1) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: aoa[0].length - 1 } }) };
  XLSX.utils.book_append_sheet(wb, ws, String(sheetName || 'Gazna').replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31));
}
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function xlsxBlob(aoa, sheetName) { return xlsxBlobMulti([{ aoa, name: sheetName }]); }
function xlsxBlobMulti(sheets) {
  const wb = XLSX.utils.book_new(); for (const sh of sheets) addSheet(wb, sh.aoa, sh.name);
  return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: XLSX_MIME });
}
function csvBlob(aoa) {
  const q = v => { v = String(v ?? ''); return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return new Blob(['﻿' + aoa.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
const fileStamp = () => todayISO();
// what the export contains: one kind, or every kind that has records ('all'); the whole kind, whatever the list shows
function exportParts(ty) {
  const kinds = ty && ty !== 'all' ? [ty] : TYPES.filter(k => H.types && H.types[k]);
  const parts = [];
  for (const k of kinds) {
    const recs = recordsOf(k).sort((a, b) => a.id - b.id); if (!recs.length) continue;
    parts.push({ ty: k, name: tabName(k), aoa: withType(k, () => exportMatrix(recs, visibleCols())) });
  }
  const un = ty === 'all' || !ty ? recordsOf('').sort((a, b) => a.id - b.id) : [];
  if (un.length) parts.push({ ty: '', name: t('tab_none'), aoa: withType('manuscript', () => exportMatrix(un, visibleCols())) });
  return parts;
}
async function exportXlsx(ty) {
  const parts = exportParts(ty); if (!parts.length) { toast(t('ie_nothing')); return; }
  await saveFile(`gazna-${ty && ty !== 'all' ? ty + '-' : ''}${fileStamp()}.xlsx`, xlsxBlobMulti(parts));
}
async function exportCsv(ty) {
  const parts = exportParts(ty); if (!parts.length) { toast(t('ie_nothing')); return; }
  if (parts.length === 1) return void await saveFile(`gazna-${ty && ty !== 'all' ? ty + '-' : ''}${fileStamp()}.csv`, csvBlob(parts[0].aoa));
  // several kinds in one CSV: the kind goes in the first column; each part keeps its own header row
  const aoa = []; for (const p of parts) { aoa.push([t('col_type'), ...p.aoa[0]]); for (const r of p.aoa.slice(1)) aoa.push([p.name, ...r]); aoa.push([]); }
  await saveFile(`gazna-${fileStamp()}.csv`, csvBlob(aoa));
}
async function exportColumnXlsx(colKey) {
  const c = colDef(colKey); const idc = colDef('id'), invc = colDef('inv'), tc = colDef('title');
  const recs = liveRecords().sort((a, b) => a.id - b.id);
  await saveFile(`gazna-${colName(c).replace(/[^\wЀ-ӿ-]+/g, '_')}-${fileStamp()}.xlsx`, xlsxBlob(exportMatrix(recs, [idc, invc, tc, c])));
}

// ---------- backup ----------
function backupPayload() {
  const o = persistObj(); delete o.draft; return { kind: 'backup', created: Date.now(), device: { id: H.deviceId, kind: deviceKind() }, ...o };
}
async function createBackup() {
  const text = await sealFile(backupPayload(), DB._pw, H.enc);
  const name = `gazna-${fileStamp()}.json`;
  if ((await saveFile(name, new Blob([text], { type: 'application/json' }))) === false) return null; // cancelled or failed: no false "backup done"
  H.lastBackup = Date.now(); await saveHeader();
  return name;
}
async function restoreBackup(payload) {
  if (!payload || payload.kind !== 'backup') throw new Error('format');
  loadDataObj({ v: payload.v, records: payload.records, columns: payload.columns, colsTs: payload.colsTs, colsBy: payload.colsBy, colsTsBy: payload.colsTsBy, draft: null, reports: payload.reports, repTomb: payload.repTomb, repOrd: payload.repOrd });
  syncTypes();
  scheduleSave(); await flushSave();
  return liveRecords().length;
}
function deviceKind() {
  if (window.GaznaNative && GaznaNative.kind) return GaznaNative.kind;
  if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) return 'phone';
  return 'web';
}
const deviceLabel = k => k === 'phone' ? t('dev_phone') : k === 'pc' ? t('dev_pc') : t('dev_web');

// ---------- Excel import ----------
const BOOL_TRUE = new Set(['да', 'yes', 'true', 'hawa', '+', '✓', '✔', 'истина', '1', 'y', 'x', 'есть', 'bar', 'ha']);
// note: Turkmen "ýok" normalises to "yok"; plain "ok" is NOT a no-word (it would turn an "ok" column into all-false checkboxes)
const BOOL_FALSE = new Set(['нет', 'no', 'false', 'yok', '-', '✗', '✘', 'ложь', '0', 'n', 'отсутствует', '']);
function isBoolWord(s) { const n = norm(s); return (BOOL_TRUE.has(n) || BOOL_FALSE.has(n)) && !/^[01]$/.test(n) && n !== ''; }
function toBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return BOOL_TRUE.has(norm(v));
}
function cellStr(v) {
  if (v == null) return '';
  if (v instanceof Date) return dateISO(v);
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  return String(v).trim();
}
function dateISO(d) { const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000 + 43200000); return x.toISOString().slice(0, 10); }
// only real calendar dates become ISO (31.02.2020 or 12/25/2020 stay text: a date field would show them empty and wipe them)
function isoIfValid(y, mo, d) {
  const Y = +y, M = +mo, D = +d;
  if (M < 1 || M > 12 || D < 1 || D > new Date(Date.UTC(Y, M, 0)).getUTCDate()) return null;
  return `${y}-${String(M).padStart(2, '0')}-${String(D).padStart(2, '0')}`;
}
const isIsoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && isoIfValid(v.slice(0, 4), v.slice(5, 7), v.slice(8, 10)) === v;
function parseDateStr(s) {
  s = String(s).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s); if (m) return isoIfValid(m[1], m[2], m[3]);
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s); if (m) return isoIfValid(m[3], m[2], m[1]);
  return null;
}
function cellDate(v) { if (v instanceof Date) return dateISO(v); return parseDateStr(cellStr(v)); }

function guessKind(values) {
  const vs = values.filter(v => v !== '' && v != null);
  if (!vs.length) return { kind: 'text', undetected: false };
  if (vs.every(v => typeof v === 'boolean' || (typeof v === 'string' && isBoolWord(v)))) return { kind: 'check', undetected: false };
  if (vs.every(v => v instanceof Date || parseDateStr(cellStr(v)))) return { kind: 'date', undetected: false };
  const numeric = vs.filter(v => typeof v === 'number' || (typeof v === 'string' && parseNum(v) !== null && /\d/.test(v)));
  const share = numeric.length / vs.length;
  if (share === 1) return { kind: 'number', undetected: false };
  if (share >= 0.1) return { kind: 'text', undetected: true };
  return { kind: 'text', undetected: false };
}

const ALIASES = [
  ['id', /^(id|#|№|n°|п\/п|№ ?п\/п)$/],
  ['inv', /(инв|inv|inwent|envanter|inventar)/],
  ['restored', /(реставр|rejele|restor)/],
  ['scanned', null], // handled specially below
  ['title', /(назван|наименован|заглав|^ady|\bady\b|title|^name$|book name|kitap ad|имя книги)/],
  ['author', /(автор|awtor|author|yazar|muallif|составител)/],
  ['lang', /(язык|^dili?$|language|^lang)/],
  // "век"/"год" only as whole words (not "человек", "пригодность"); the date of the WORK, not of acquisition / registration
  ['date', /(дата|(^|[^а-яё])век|(^|[^а-яё])год|^sene|asyr|centur|^date|year|tarih|yuzyil)/, /(поступ|приобрет|получ|регистр|учет|учёт|внесен|рожд|смерт|acqui|receiv|regist|added|birth|death|kabul|alnan|hasaba|girizil)/],
  ['type', /^(вид|тип|gornus|type|kind)/],
  // "страниц" (pages), not "стран" which is also "страна" (country)
  ['pages', /(страниц|^стр$|лист|sahyp|warak|page|leaf|leaves|^pp?$)/],
  ['loc', /(хранен|мест|\byer|saklan|locat|storage|shelf|полка|шкаф)/],
];
function matchHeader(h) {
  const n = norm(h).replace(/[.:;,()]/g, '').trim();
  if (!n) return null;
  // exact match against current column names in all languages
  for (const c of liveCols()) {
    const names = new Set();
    if (c.names) for (const l of LANGS_ALL) if (c.names[l]) names.add(norm(c.names[l]));
    const b = builtinOf(c.key);
    if (b) for (const l of LANGS_ALL) { names.add(norm(I18N[l][b.i18n])); if (b.card) names.add(norm(I18N[l][b.card])); }
    names.delete('');
    if (names.has(n)) return c.key;
  }
  if (/(скан|skan|scan|оцифр|digiti)/.test(n)) { return /(дат|date|sene)/.test(n) ? null : 'scanned'; }
  for (const [key, re, not] of ALIASES) { if (re && re.test(n) && !(not && not.test(n))) return key; }
  return null;
}
const LANGS_ALL = ['ru', 'tk', 'en'];

const sheetType = n => { const x = norm(n); return !x ? null : TYPE_MS.test(x) ? 'manuscript' : /(литограф|lithograph|dasbasma|das basma|chap|печат)/.test(x) ? 'printed' : /(книг|kitap|book)/.test(x) ? 'book' : null; };
function parseWorkbook(buf) {
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const get = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: false }).filter(r => r.some(c => cellStr(c) !== ''));
  const named = wb.SheetNames.filter(n => sheetType(n));
  if (wb.SheetNames.length < 2 || !named.length) return get(wb.SheetNames[0]);
  // several sheets named after the kinds: one table, the sheet name goes into a "Kind" column; columns are matched by header
  const head = []; const parts = [];
  for (const n of wb.SheetNames) {
    const rows = get(n); if (rows.length < 2) continue;
    const h = rows[0].map(cellStr); h.forEach(x => { if (x && !head.includes(x)) head.push(x); });
    parts.push({ h, rows: rows.slice(1), ty: sheetType(n) });
  }
  const out = [[...head, t('col_type')]];
  for (const p of parts) for (const r of p.rows) out.push([...head.map(x => { const i = p.h.indexOf(x); return i < 0 ? '' : r[i]; }), p.ty ? t('type_' + p.ty) : '']);
  return out;
}
const TYPE_MS = /(рукопис|golyazma|manuscript|ркп|manuskript|handschrift)/;
function toType(s) { const n = norm(s); if (!n) return ''; if (TYPE_MS.test(n)) return 'manuscript'; if (/(литограф|lithograph|dasbasma|das basma|печат|^cap|printed|tipograf)/.test(n)) return 'printed'; if (/(книг|kitap|book|livre|buch)/.test(n)) return 'book'; return null; }

function buildImportPlan(rows, fileName) {
  rows = rows.filter(r => r.some(c => cellStr(c) !== ''));
  if (!rows.length) return { empty: true };
  const head = rows[0].map(cellStr), body = rows.slice(1);
  const used = new Set(); const cols = [];
  head.forEach((h, idx) => {
    const values = body.map(r => r[idx]);
    if (!h && values.every(v => cellStr(v) === '')) return;
    const name = h || ('?' + (idx + 1));
    let target = matchHeader(h);
    if (target === 'id') { cols.push({ idx, name, target: 'ignore', reason: 'id' }); return; }
    if (target && used.has(target)) target = null;
    if (target) { used.add(target); cols.push({ idx, name, target, kind: colDef(target).kind }); return; }
    const g = guessKind(values);
    cols.push({ idx, name, target: 'new', kind: g.kind, undetected: g.undetected, chosen: !g.undetected });
  });
  return { empty: !body.length, fileName, cols, body, nCols: cols.length };
}
function convertCell(kind, v) {
  switch (kind) {
    case 'check': return toBool(v);
    case 'number': { if (typeof v === 'number') return v; const n = parseNum(v); return n === null ? cellStr(v) : n; }
    case 'date': return cellDate(v) || cellStr(v);
    case 'type': return toType(cellStr(v));
    default: return cellStr(v);
  }
}
function planRowValues(plan) {
  // returns array of {vals, ok} for builtin targets only (used for duplicate detection & final build)
  return plan.body.map(r => {
    const vals = {}; let typeBad = false;
    for (const c of plan.cols) {
      if (c.target === 'ignore' || c.kind === 'ignore') continue;
      const raw = r[c.idx];
      if (c.target === 'new') continue;
      let v = convertCell(builtinOf(c.target)?.kind || c.kind, raw);
      if (c.target === 'type' && v === null) { typeBad = true; v = ''; }
      if (c.target === 'scanned' || c.target === 'pages' || v !== '') vals[c.target] = v;
    }
    return { vals, typeBad };
  });
}
// the kind of one import row: the file's own "Kind" cell, else the kind picked for the import
const importTy = (x, def) => x.vals.type || def || 'manuscript';
// why a row cannot be loaded (null = fine): manuscripts / lithographs need an inventory number, books a title
function importSkip(x, def) {
  const ty = importTy(x, def), v = x.vals;
  if (H.types && !H.types[ty]) return 'off';
  if (hasInvType(ty)) return v.inv ? null : 'noinv';
  return v.title ? null : 'notitle';
}
function detectImportDups(plan, rv, defTy) {
  const dups = []; const seenInv = new Map(), seenName = new Map(); const skipped = [];
  rv.forEach((x, i) => {
    const v = x.vals, ty = importTy(x, defTy); const why = importSkip(x, defTy); if (why) { skipped.push({ row: i, why }); return; }
    const ik = ty + '|' + (hasInvType(ty) ? invKey(v.inv) : ''); const nk = v.title && norm(v.title).length >= 2 ? ty + '|' + norm(v.title) + '|' + norm(v.author || '') : null;
    let d = null;
    // byInv: the inventory number itself is taken, so "add" is not allowed (it would create a second record with the same number)
    if (hasInvType(ty) && seenInv.has(ik)) d = { row: i, kind: 'file', other: seenInv.get(ik), byInv: true };
    else if (nk && seenName.has(nk)) d = { row: i, kind: 'file', other: seenName.get(nk) };
    else {
      const ex = hasInvType(ty) ? findByInv(v.inv, undefined, ty) : null; if (ex) d = { row: i, kind: 'exact', uuid: ex.uuid, id: ex.id, byInv: true };
      else if (nk) { const en = findByName(v.title, v.author, undefined, ty); if (en) d = { row: i, kind: 'name', uuid: en.uuid, id: en.id }; }
    }
    if (d) { d.act = 'skip'; dups.push(d); } else { if (hasInvType(ty)) seenInv.set(ik, i); if (nk) seenName.set(nk, i); }
  });
  return { dups, skipped };
}
function applyImport(plan, rv, dups, defTy) {
  const stats = { added: 0, updated: 0, skipped: 0, cols: 0, by: {} };
  const bump = (ty, k) => { const o = stats.by[ty] || (stats.by[ty] = { added: 0, updated: 0 }); o[k]++; };
  const usedTy = [...new Set(rv.filter(x => !importSkip(x, defTy)).map(x => importTy(x, defTy)))];
  // new columns
  const newCols = [];
  for (const c of plan.cols) {
    if (c.target !== 'new' || c.kind === 'ignore') continue;
    let opts = [];
    if (c.kind === 'list') { const s = new Set(); for (const r of plan.body) { const v = cellStr(r[c.idx]); if (v) s.add(v); } opts = [...s].sort((a, b) => a.localeCompare(b)); }
    // the same new column (same key) goes into the column set of every kind the file feeds
    const first = usedTy[0] || defTy || 'manuscript';
    const def = withType(first, () => addColumn({ names: { ru: c.name, tk: c.name, en: c.name }, kind: c.kind, opts }));
    for (const ty of usedTy.slice(1)) withType(ty, () => { DB.columns.push(JSON.parse(JSON.stringify(def))); });
    c.key = def.key; newCols.push(c); stats.cols++;
  }
  const dmap = new Map(dups.map(d => [d.row, d]));
  const base = Date.now();
  const fullVals = (i) => {
    const vals = { ...rv[i].vals };
    for (const c of newCols) { const v = convertCell(c.kind, plan.body[i][c.idx]); if (v !== '' && v !== false || c.kind === 'check') vals[c.key] = v; }
    return vals;
  };
  const created = new Map(); const nids = {};
  for (let i = 0; i < rv.length; i++) {
    const v = rv[i].vals, ty = importTy(rv[i], defTy); if (importSkip(rv[i], defTy)) { stats.skipped++; continue; }
    const d = dmap.get(i);
    if (d && d.act === 'skip') { stats.skipped++; continue; }
    if (d && d.act === 'update' && d.kind !== 'file') {
      const ex = byUuid().get(d.uuid); const vals = fullVals(i); const upd = {};
      for (const k in vals) { const nv = vals[k]; if (nv === '' || nv == null) continue; if (ex[k] !== nv) upd[k] = nv; }
      if (Object.keys(upd).length) updateRecord(ex, upd);
      stats.updated++; bump(ty, 'updated'); continue;
    }
    // last guard: never create a second record with an inventory number that already exists (in the archive or added just now)
    if (hasInvType(ty) && findByInv(v.inv, undefined, ty)) { stats.skipped++; continue; }
    if (nids[ty] === undefined) nids[ty] = maxId(ty) + 1;
    const r = newRecord({ ...fullVals(i), type: ty }, base + i, nids[ty]++); created.set(i, r); stats.added++; bump(ty, 'added');
  }
  scheduleSave();
  return stats;
}
async function exportDupsXlsx(plan, rv, dups) {
  const aoa = [[t('col_id'), t('imp_title'), t('col_inv'), t('col_title'), t('col_author'), t('imp_dups')]];
  for (const d of dups) {
    const v = rv[d.row].vals;
    aoa.push([d.id || '', d.row + 2, v.inv || '', v.title || '', v.author || '', d.kind === 'exact' ? t('imp_dup_kind_exact') : d.kind === 'name' ? t('imp_dup_kind_name') : t('imp_dup_kind_file')]);
  }
  aoa[0][1] = '#';
  await saveFile(`gazna-duplicates-${fileStamp()}.xlsx`, xlsxBlob(aoa, 'Duplicates'));
}

// ---------- sync ----------
function syncPayload(ty) {
  const o = persistObj(); delete o.draft; return filterPayload({ kind: 'sync', created: Date.now(), device: { id: H.deviceId, kind: deviceKind() }, ...o }, ty);
}
async function createSyncFile(ty) {
  const name = `gazna-sync-${deviceKind()}${ty && ty !== 'all' ? '-' + ty : ''}-${fileStamp()}.json`;
  const text = await sealFile(syncPayload(ty), DB._pw, H.enc);
  if ((await saveFile(name, new Blob([text], { type: 'application/json' }))) === false) return null;
  return name;
}
function valOf(r, key) { const v = r[key]; return v === undefined || v === null || v === false ? '' : v; }
function diffRecords(a, b) {
  const out = []; const cols = liveCols().filter(c => c.kind !== 'id');
  for (const c of cols) {
    const x = valOf(a, c.key), y = valOf(b, c.key);
    if (String(x) !== String(y)) out.push({ c, a: x, b: y });
  }
  return out;
}
function showVal(c, v) {
  if (v === '' || v == null) return t('empty_val');
  if (c.kind === 'check') return v ? t('yes_label') : t('no_label');
  if (c.kind === 'type') return t('type_' + v);
  if (c.kind === 'date') return fmtDate(v);
  if (c.kind === 'number') return typeof v === 'number' ? fmtNum(v) : String(v);
  return String(v);
}

// ---------- merge: records field by field, reports row by row ----------
const REC_META = new Set(['uuid', 'id', 'created', 'vv', 'ts', 'fts', 'del', 'purged']);
// a field without its own stamp was never edited (0); records from before field stamps fall back to the record time
const ftsOf = (r, k) => { const f = r.fts && r.fts[k]; if (f) return f; return r.fts && Object.keys(r.fts).length ? 0 : (r.ts || 0); };
const jclone = o => JSON.parse(JSON.stringify(o));
// two devices changed the same record: every field takes the newer value (ties are broken the same way on both sides)
function mergeRecord(lr, rr) {
  if (rr.purged) return jclone(rr);
  if (lr.purged) return jclone(lr);
  const out = jclone(lr); out.fts = { ...(lr.fts || {}) };
  for (const k of new Set([...Object.keys(lr), ...Object.keys(rr)])) {
    if (REC_META.has(k) || k[0] === '_') continue;
    const x = valOf(lr, k), y = valOf(rr, k), tx = ftsOf(lr, k), ty = ftsOf(rr, k);
    if (String(x) !== String(y) && (ty > tx || (ty === tx && String(y) > String(x)))) { if (k in rr) out[k] = jclone(rr[k]); else delete out[k]; }
    const m = Math.max(lr.fts && lr.fts[k] || 0, rr.fts && rr.fts[k] || 0); if (m) out.fts[k] = m;
  }
  const dl = lr.del || 0, dr = rr.del || 0;
  if (dl && dr) out.del = Math.max(dl, dr);
  else if (dl) out.del = (rr.ts || 0) > dl ? 0 : dl;
  else if (dr) out.del = (lr.ts || 0) > dr ? 0 : dr;
  else out.del = 0;
  out.vv = vvJoin(lr.vv, rr.vv); out.vv[H.deviceId] = (out.vv[H.deviceId] || 0) + 1; out.ts = Date.now(); out._s = null;
  return out;
}
function canonJson(x) {
  if (Array.isArray(x)) return '[' + x.map(canonJson).join(',') + ']';
  if (x && typeof x === 'object') return '{' + Object.keys(x).filter(k => k[0] !== '_').sort().map(k => JSON.stringify(k) + ':' + canonJson(x[k])).join(',') + '}';
  return JSON.stringify(x === undefined ? null : x);
}
function mergeReports(L, R) {
  const tomb = { ...(L.tomb || {}) }; for (const k in (R.tomb || {})) tomb[k] = Math.max(tomb[k] || 0, R.tomb[k]);
  const rowTs = r => r.ts || 0;
  const monthTs = m => Math.max(m.ts || 0, m.ordTs || 0, ...(m.rows || []).map(rowTs));
  const folderTs = f => Math.max(f.ts || 0, ...(f.months || []).map(monthTs));
  const dead = (xs, tsOf) => xs.length > 0 && xs.every(x => (tomb[x.id] || 0) > tsOf(x));
  const tie = (a, b) => canonJson(a) >= canonJson(b);
  const newer = (a, b) => ((a.ts || 0) !== (b.ts || 0) ? ((a.ts || 0) > (b.ts || 0) ? a : b) : (tie(a, b) ? a : b));
  const nk = v => String(v == null ? '' : v).trim().toLowerCase();
  const pairBy = (la, lb, keyFn) => {
    const pairs = [], used = new Set();
    for (const x of la) { const y = lb.find(o => o.id === x.id); if (y) { pairs.push([x, y]); used.add(y); } else pairs.push([x, null]); }
    for (const p of pairs) if (!p[1]) {
      const k = keyFn(p[0]), y = lb.find(o => !used.has(o) && !la.some(z => z.id === o.id) && keyFn(o) === k);
      if (y) { p[1] = y; used.add(y); }
    }
    for (const y of lb) if (!used.has(y)) pairs.push([null, y]);
    return pairs;
  };
  const cid = (a, b) => (a && b ? (a.id < b.id ? a.id : b.id) : (a || b).id);
  const orderBy = (a, b, listOf, ordA, ordB) => {
    if (!a || !b) return null;
    const ja = listOf(a).join(','), jb = listOf(b).join(',');
    return ordA !== ordB ? (ordA > ordB ? a : b) : (ja >= jb ? a : b);
  };
  const mergeMonth = (a, b) => {
    const src = [a, b].filter(Boolean); if (dead(src, monthTs)) return null;
    const ra = new Map(((a && a.rows) || []).map(r => [r.id, r])), rb = new Map(((b && b.rows) || []).map(r => [r.id, r]));
    const rows = new Map();
    for (const id of new Set([...ra.keys(), ...rb.keys()])) {
      const x = ra.get(id), y = rb.get(id), row = x && y ? newer(x, y) : (x || y);
      if ((tomb[id] || 0) > (row.ts || 0)) continue;
      rows.set(id, jclone(row));
    }
    const first = orderBy(a, b, m => (m.rows || []).map(r => r.id), a && a.ordTs || 0, b && b.ordTs || 0);
    const ids = []; const seen = new Set();
    for (const m of (first ? [first, first === a ? b : a] : src)) for (const r of (m.rows || [])) if (rows.has(r.id) && !seen.has(r.id)) { seen.add(r.id); ids.push(r.id); }
    const base = a && b ? newer(a, b) : src[0];
    const out = { id: cid(a, b), m: base.m, rows: ids.map(i => rows.get(i)) };
    const ts = Math.max(...src.map(x => x.ts || 0)), ot = Math.max(...src.map(x => x.ordTs || 0));
    if (ts) out.ts = ts; if (ot) out.ordTs = ot;
    return out;
  };
  const mergeFolder = (a, b) => {
    const src = [a, b].filter(Boolean); if (dead(src, folderTs)) return null;
    const months = pairBy((a && a.months) || [], (b && b.months) || [], m => m.m).map(([x, y]) => mergeMonth(x, y)).filter(Boolean);
    const base = a && b ? newer(a, b) : src[0];
    const out = { id: cid(a, b), name: base.name, months };
    const ts = Math.max(...src.map(x => x.ts || 0)); if (ts) out.ts = ts;
    return out;
  };
  const lf = L.reports || [], rf = R.reports || [], cmap = new Map(), merged = [];
  for (const [a, b] of pairBy(lf, rf, f => nk(f.name))) {
    const f = mergeFolder(a, b); if (!f) continue;
    merged.push(f); if (a) cmap.set(a.id, f.id); if (b) cmap.set(b.id, f.id);
  }
  const oL = L.ord || 0, oR = R.ord || 0, canonIds = list => list.map(f => cmap.get(f.id)).filter(Boolean);
  const first = oL !== oR ? (oL > oR ? lf : rf) : (canonIds(lf).join(',') >= canonIds(rf).join(',') ? lf : rf);
  const second = first === lf ? rf : lf, byId = new Map(merged.map(f => [f.id, f])), reports = [], seen = new Set();
  for (const f of [...first, ...second]) { const c = cmap.get(f.id); if (c && byId.has(c) && !seen.has(c)) { seen.add(c); reports.push(byId.get(c)); } }
  const flat = rs => { const m = new Map(); for (const f of rs) for (const mo of f.months) for (const r of mo.rows) m.set(r.id, canonJson(r)); return m; };
  const before = flat(lf), after = flat(reports), stat = { added: 0, changed: 0, removed: 0 };
  for (const [id, j] of after) { if (!before.has(id)) stat.added++; else if (before.get(id) !== j) stat.changed++; }
  for (const id of before.keys()) if (!after.has(id)) stat.removed++;
  const ord = Math.max(oL, oR);
  const changed = canonJson(reports) !== canonJson(lf) || canonJson(tomb) !== canonJson(L.tomb || {}) || ord !== oL;
  return { reports, tomb, ord, stat, changed };
}
// ---------- Wi-Fi sync (phone <-> PC) ----------
const LAN = { code: '', on: false, urls: [], last: null, bad: 0, reg: false };
const LAN_PORT = 47653;
function planStats(plan) {
  return { added: plan.added.length, changed: plan.changed.length, merged: plan.merged.length, deleted: plan.deleted.length, cols: plan.colChanges, rep: plan.rep ? plan.rep.stat : null };
}
function lanRefresh() {
  UI.listKey = '';
  if (UI.route === 'books' && typeof refreshList === 'function') refreshList();
  else if (UI.route === 'reports' && typeof renderRoute === 'function') renderRoute();
  else if (UI.route === 'sync' && !UI.sync && typeof viewSync === 'function') { const m = $('#main'); if (m) viewSync(m); }
}
// PC side: one request from the phone (encrypted with the pairing code)
async function lanHandle(text) {
  if (!DB.unlocked) return { status: 423, body: '' };
  let p; try { p = await openFile(text, LAN.code); } catch (_) { return { status: 403, body: '' }; }
  if (!p || p.kind !== 'sync' || !Array.isArray(p.records)) return { status: 400, body: '' };
  const plan = planMerge(p), r = plan.identical ? { renum: 0 } : await applyMerge(plan);
  LAN.last = { at: Date.now(), renum: r.renum, ...planStats(plan) }; LAN.bad = 0;
  const body = await sealFile(syncPayload(), LAN.code, true);
  lanRefresh();
  return { status: 200, body };
}
function lanEvent(ev) {
  if (ev.type === 'stopped') { LAN.on = false; }
  else if (ev.type === 'bad') { LAN.bad++; }
  lanRefresh();
}
async function lanStartPc() {
  if (!window.GaznaLan) throw new Error('net');
  if (!LAN.reg) { GaznaLan.onRequest(lanHandle); GaznaLan.onEvent(lanEvent); LAN.reg = true; }
  const r = await GaznaLan.start();
  if (!r || r.error) throw new Error(r && r.error === 'EADDRINUSE' ? 'port' : 'net');
  LAN.code = r.code; LAN.urls = r.urls; LAN.on = true; LAN.last = null; LAN.bad = 0;
}
async function lanStopPc() { if (window.GaznaLan) await GaznaLan.stop(); LAN.on = false; }
const lanTimeout = (pr, ms) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error('net')), ms))]);
// phone side: send our data, get the merged data back, merge it too
async function lanSyncClient(addr, code) {
  let base = String(addr || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('net');
  if (!/^https?:\/\//i.test(base)) base = 'http://' + base;
  if (!/:\d+$/.test(base.replace(/^https?:\/\//i, ''))) base += ':' + LAN_PORT;
  let hello; try { const r = await lanTimeout(fetch(base + '/hello'), 15000); hello = await r.json(); } catch (_) { throw new Error('net'); }
  if (!hello || (hello.app !== 'gazna' && hello.app !== 'miras')) throw new Error('net');
  const body = await sealFile(syncPayload(), code, true);
  let res; try { res = await lanTimeout(fetch(base + '/sync', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body }), 240000); } catch (_) { throw new Error('net'); }
  if (res.status === 403) throw new Error('code');
  if (res.status === 423) throw new Error('locked');
  if (res.status === 429) throw new Error('wait');
  if (res.status !== 200) throw new Error('net');
  let p; try { p = await openFile(await res.text(), code); } catch (_) { throw new Error('code'); }
  if (!p || p.kind !== 'sync') throw new Error('net');
  const plan = planMerge(p), r = plan.identical ? { renum: 0 } : await applyMerge(plan);
  return { plan, renum: r.renum };
}
// the column set of one kind inside a sync file (old files: manuscripts only)
function payloadCols(p, ty) {
  if (ty === 'manuscript') return { cols: p.columns || [], ts: p.colsTs || 0 };
  const c = p.colsBy && p.colsBy[ty]; return c ? { cols: c, ts: (p.colsTsBy && p.colsTsBy[ty]) || 0 } : null;
}
function mergeColumnSet(rcols, rts) {
  const lmap = new Map(DB.columns.map(c => [c.key, c]));
  const merged = new Map();
  for (const rc of rcols) { const lc = lmap.get(rc.key); if (!lc || (rc.mts || 0) > (lc.mts || 0)) merged.set(rc.key, JSON.parse(JSON.stringify(rc))); }
  const useRemoteOrder = (rts || 0) > DB.colsTs;
  const resultMap = new Map(DB.columns.map(c => [c.key, c])); for (const [k, v] of merged) resultMap.set(k, v);
  let order = [];
  const push = k => { if (resultMap.has(k) && !order.includes(k)) order.push(k); };
  if (useRemoteOrder) { rcols.forEach(c => push(c.key)); DB.columns.forEach(c => push(c.key)); }
  else { DB.columns.forEach(c => push(c.key)); rcols.forEach(c => push(c.key)); }
  DB.columns = order.map(k => resultMap.get(k));
  if (useRemoteOrder) DB.colsTs = rts;
  DB.columns = DB.columns.filter(c => !(c.key === 'note' && c.b && !BUILTIN_KEYS.has('note')));
  const ty = DB.ct;
  for (const c of DB.columns) if (c.del) for (const r of DB.records) if (tyOf(r) === ty) delete r[c.key];
  for (const b of BUILTIN_COLS) if (!DB.columns.find(c => c.key === b.key)) DB.columns.push({ key: b.key, b: 1, kind: b.kind, names: null, hidden: defaultHidden(b.key, ty), opts: [], mts: 0 });
}
// keep only one kind of a sync file ('all' = everything); reports travel only with 'all'
function filterPayload(p, ty) {
  if (!ty || ty === 'all') return p;
  const q = { ...p, records: p.records.filter(r => (r.type || '') === ty), reports: undefined, repTomb: undefined };
  q.columns = ty === 'manuscript' ? p.columns : undefined; q.colsTs = ty === 'manuscript' ? p.colsTs : 0;
  q.colsBy = p.colsBy ? { [ty]: p.colsBy[ty] } : undefined; q.colsTsBy = p.colsTsBy ? { [ty]: p.colsTsBy[ty] } : undefined;
  return q;
}
function planMerge(payload0, ty) {
  if (!payload0 || payload0.kind !== 'sync') throw new Error('format');
  const payload = filterPayload(payload0, ty);
  if (ty && ty !== 'all' && payload.records.length === 0 && !payload0.records.length) { /* nothing of this kind in the file */ }
  const plan = { fromKind: payload.device?.kind, fromCount: payload.records.filter(r => !r.del && !r.purged).length, added: [], changed: [], deleted: [], merged: [], conflicts: [], ops: [], payload, colChanges: 0, rep: null };
  const L = byUuid();
  for (const rr of payload.records) {
    const lr = L.get(rr.uuid);
    if (!lr) {
      plan.ops.push({ type: 'add', rec: rr });
      if (!rr.del && !rr.purged) plan.added.push({ id: rr.id, inv: rr.inv, title: rr.title, ty: tyOf(rr) });
      continue;
    }
    const c = vvCmp(lr.vv, rr.vv);
    if (c === 0 || c === 1) continue;
    const item = { uuid: rr.uuid, id: lr.id, inv: (lr.inv || rr.inv), title: (lr.title || rr.title), ty: tyOf(rr) };
    if (c === -1) {
      plan.ops.push({ type: 'replace', uuid: rr.uuid, rec: rr });
      if (rr.purged || (rr.del && !lr.del)) plan.deleted.push(item);
      else if (!rr.del && lr.del) plan.changed.push({ ...item, lines: [t('ch_restored')] });
      else plan.changed.push({ ...item, diffs: diffRecords(lr, rr) });
    } else {
      // changed on both devices: merge field by field
      const mrec = mergeRecord(lr, rr);
      plan.ops.push({ type: 'merge', uuid: rr.uuid, rec: mrec });
      const diffs = diffRecords(lr, mrec), lines = [];
      if (!!lr.del !== !!mrec.del) lines.push(mrec.del ? t('ch_deleted_here') : t('ch_restored'));
      plan.merged.push({ ...item, diffs, lines });
    }
  }
  // columns of every kind (a file from the old version has only the manuscript set)
  for (const ty of TYPES) {
    const rc0 = payloadCols(payload, ty); if (!rc0) continue;
    withType(ty, () => {
      const lcols = new Map(DB.columns.map(c => [c.key, c]));
      for (const rc of rc0.cols) { const lc = lcols.get(rc.key); if (!lc || (rc.mts || 0) > (lc.mts || 0)) plan.colChanges++; }
      if ((rc0.ts || 0) > DB.colsTs) plan.colChanges = Math.max(plan.colChanges, 1);
    });
  }
  if (Array.isArray(payload.reports)) {
    plan.rep = mergeReports({ reports: DB.reports, tomb: DB.repTomb, ord: DB.repOrd }, { reports: payload.reports, tomb: payload.repTomb, ord: payload.repOrd });
    if (!plan.rep.changed) plan.rep = null;
  }
  plan.identical = !plan.ops.length && !plan.conflicts.length && !plan.colChanges && !plan.rep;
  return plan;
}
function setAllConflicts(plan, mode) {
  for (const c of plan.conflicts) c.choice = mode === 'newer' ? ((c.remote.ts || 0) > (c.local.ts || 0) ? 'remote' : 'local') : 'local';
}
async function applyMerge(plan) {
  const localIdsBefore = new Map(DB.records.map(r => [r.uuid, r.id]));
  const clone = o => JSON.parse(JSON.stringify(o));
  // update records IN PLACE: an open card / cell editor keeps a reference to the record object,
  // replacing it would make a later save write into a detached copy (silently lost)
  const assignInPlace = (cur, src) => { for (const k of Object.keys(cur)) delete cur[k]; Object.assign(cur, src); };
  const idx = new Map(DB.records.map((r, i) => [r.uuid, i]));
  for (const op of plan.ops) {
    if (op.type === 'add') { const r = clone(op.rec); idx.set(r.uuid, DB.records.length); DB.records.push(r); }
    else { const i = idx.get(op.uuid); if (i !== undefined) assignInPlace(DB.records[i], clone(op.rec)); }
  }
  for (const c of plan.conflicts) {
    const i = idx.get(c.uuid); if (i === undefined) continue;
    const base = clone(c.choice === 'remote' ? c.remote : c.local);
    base.vv = vvJoin(c.local.vv, c.remote.vv); base.vv[H.deviceId] = (base.vv[H.deviceId] || 0) + 1; base.ts = Date.now();
    assignInPlace(DB.records[i], base);
  }
  for (const ty of TYPES) { const rc0 = payloadCols(plan.payload, ty); if (rc0) withType(ty, () => mergeColumnSet(rc0.cols, rc0.ts)); }
  syncTypes();
  if (plan.rep) { DB.reports = plan.rep.reports; DB.repTomb = plan.rep.tomb; DB.repOrd = plan.rep.ord; }
  DB._byUuid = null;
  renumberIds();
  let renum = 0; for (const r of DB.records) { const o = localIdsBefore.get(r.uuid); if (o !== undefined && o !== r.id) renum++; }
  scheduleSave(); await flushSave();
  return { renum };
}

// counters of one sync / import result by kind: [{ty, a, c, d}]
function planByType(P) {
  const m = new Map(); const g = ty => { if (!m.has(ty)) m.set(ty, { ty, a: 0, c: 0, d: 0 }); return m.get(ty); };
  P.added.forEach(x => g(x.ty || '').a++); P.changed.concat(P.merged).forEach(x => g(x.ty || '').c++); P.deleted.forEach(x => g(x.ty || '').d++);
  return [...m.values()].sort((x, y) => TYPES.concat('').indexOf(x.ty) - TYPES.concat('').indexOf(y.ty));
}

// the system file picker / share sheet takes the app to the background: with "lock at once" that would lock (and wipe) the open data
// in the middle of an import or export. While an external screen is open the immediate lock waits; it ends 3 s after the app is back.
function extBegin() { UI.ext = (UI.ext || 0) + 1; UI.extMax = Date.now() + 10 * 60000; }
function extEnd() { setTimeout(() => { UI.ext = Math.max(0, (UI.ext || 0) - 1); }, 3000); }
{
  const _pick = pickFile, _save = saveFile;
  pickFile = function (a) { extBegin(); return _pick(a).finally(extEnd); };
  saveFile = function (n, b) { extBegin(); return _save(n, b).finally(extEnd); };
}
