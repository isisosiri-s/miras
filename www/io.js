'use strict';
/* Gazna I/O: files, Excel/CSV/JSON, import planning */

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
// the 880 KB spreadsheet library is only needed for Excel import/export: it is loaded on first use, not at start-up (parsing it blocked the first screen)
let _xlsxP = null;
function ensureXlsx() {
  if (window.XLSX) return Promise.resolve();
  return _xlsxP || (_xlsxP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = () => ok(); s.onerror = () => { _xlsxP = null; no(new Error('xlsx')); }; document.head.appendChild(s); }));
}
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
  await ensureXlsx();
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
  await ensureXlsx();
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
// ---------- copy into a chosen folder (Android) ----------
// the folder is chosen once in the system picker (Google Drive, SD card, Downloads ...); the copy is the usual encrypted backup file
const folderPlugin = () => {
  const cap = window.Capacitor; if (!(cap && cap.isNativePlatform && cap.isNativePlatform()) || document.documentElement.classList.contains('pc')) return null;
  try { const P = cap.Plugins.GaznaFiles || cap.registerPlugin('GaznaFiles'); return P && P.pickFolder && cap.Plugins.Filesystem ? P : null; } catch (e) { return null; }
};
async function pickBackupFolder() {
  const P = folderPlugin(); if (!P) return false;
  try { extBegin(); const r = await P.pickFolder(); if (!r || !r.uri) return false; H.bkDir = { uri: r.uri, name: String(r.name || '').replace(/^primary:/, '') || r.uri }; await saveHeader(); return true; }
  catch (e) { console.warn('folder', e); toast(t('bk_fail'), 5000); return false; }
  finally { extEnd(); }
}
let _bkRun = false;
// returns the file name or null; a copy is reported only after it was opened again here and read back with the same size on the device
async function backupToFolder(auto) {
  const P = folderPlugin(); if (!P || !H.bkDir || _bkRun) return null;
  _bkRun = true;
  const rev0 = DB.rev, leave = auto === 'leave'; // 'leave': the copy made when the app is put away after changes
  try {
    const text = await sealFile(backupPayload(), DB._pw, H.enc);
    const back = await openFile(text, DB._pw); // must open again with the same key and hold all records
    if (!back || back.kind !== 'backup' || !Array.isArray(back.records) || back.records.length !== DB.records.length) { if (!auto) toast(t('bk_verify_fail'), 5000); return null; }
    const name = `gazna-${leave ? 'leave-' : auto ? 'auto-' : ''}${fileStamp()}.json`;
    const cap = window.Capacitor, FS = cap.Plugins.Filesystem;
    const buf = new Uint8Array(await new Blob([text], { type: 'application/json' }).arrayBuffer());
    const tmp = await FS.writeFile({ path: name, data: toB64(buf), directory: 'CACHE' });
    try { await P.writeToFolder({ uri: H.bkDir.uri, name, src: tmp.uri }); }
    finally { try { await FS.deleteFile({ path: name, directory: 'CACHE' }); } catch (e) { /* cache is cleaned by the system anyway */ } }
    H.lastBackup = Date.now(); if (auto && !leave) H.lastAuto = H.lastBackup; await saveHeader();
    if (DB.rev === rev0) DB._dirty = false;
    if (leave) { try { await P.prune({ uri: H.bkDir.uri, prefix: 'gazna-leave-', keep: 3 }); } catch (e) { console.warn('prune', e); } }
    else if (auto) { try { await P.prune({ uri: H.bkDir.uri, prefix: 'gazna-auto-', keep: 8 }); } catch (e) { console.warn('prune', e); } }
    return name;
  } catch (e) { console.warn('folder copy', e); if (!auto) toast(t('bk_fail'), 6000); return null; }
  finally { _bkRun = false; }
}
// the automatic copy: made when the app is opened and the last one is older than a week (not a background job: Android does not run the app while it is closed)
// the app is put away (home button, screen lock) after changes: a copy into the folder (latest 3 kept, not more often than every 10 minutes; the weekly copies are separate)
let _leaveAt = 0;
async function backupOnLeave() {
  try {
    if (!DB.unlocked || !H.bkAuto || !H.bkDir || !folderPlugin() || _bkRun || !DB._dirty || Date.now() - _leaveAt < 10 * 60000) return;
    _leaveAt = Date.now(); await flushSave();
    await backupToFolder('leave');
  } catch (e) { console.warn('leave backup', e); }
}
async function autoBackupMaybe(wait) {
  try {
    if (!DB.unlocked || !H.bkAuto || !H.bkDir || !folderPlugin() || _bkRun) return;
    // making the copy takes a moment of the main thread: never while the list is being scrolled or touched, and only when the app is idle
    if (!wait && (Date.now() - (UI.lastScroll || 0) < 3000 || !document.getElementById('main'))) { const n = (autoBackupMaybe._n = (autoBackupMaybe._n || 0) + 1); if (n < 8) setTimeout(() => autoBackupMaybe(), 3000); return; }
    if (!wait && window.requestIdleCallback) return void requestIdleCallback(() => autoBackupMaybe(true), { timeout: 4000 });
    const now = Date.now(); if (now - (H.lastAuto || 0) < 7 * 864e5 || now - (H.lastAutoTry || 0) < 6 * 36e5) return;
    H.lastAutoTry = now; await saveHeader();
    const n = await backupToFolder(true);
    if (n) toast(t('bk_auto_ok')); else toast(t('bk_auto_fail'), 6000);
  } catch (e) { console.warn('auto backup', e); }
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
  ['inv', /(инв|inv|inw|envanter)/], // "inw": Turkmen «Inw. №»
  ['restored', /(реставр|rejele|restor|abatla|dikeldil)/],
  ['scanned', null], // handled specially below
  ['title', /(назван|наименован|заглав|^ady|\bady\b|title|^name$|book name|kitap ad|имя книги)/],
  ['author', /(автор|awtor|author|yazar|muallif|составител)/],
  ['lang', /(язык|^dili?$|language|^lang)/],
  // "век"/"год" only as whole words (not "человек", "пригодность"); the date of the WORK, not of acquisition / registration
  ['date', /(дата|(^|[^а-яё])век|(^|[^а-яё])год|^sene|asyr|centur|^date|year|tarih|yuzyil|^yyly|edilen yyly|yazylan yyly)/, /(поступ|приобрет|получ|регистр|учет|учёт|внесен|рожд|смерт|acqui|receiv|regist|added|birth|death|kabul|alnan|hasaba|girizil)/],
  ['type', /^(вид|тип|gornus|type|kind)/],
  // "страниц" (pages), not "стран" which is also "страна" (country)
  ['pages', /(страниц|^стр$|(кол-во|колво|число) стр|folio|лист|sahyp|warak|page|leaf|leaves|^pp?$)/],
  ['loc', /(хранен|мест|\byer|saklan|locat|storage|shelf|полка|шкаф)/, /(издан|переписк|написан|печат|создан|рожд|cap edil|chap edil|gocur|yazylan|publi|copy|origin|birth)/],
  ['note', /^(примечани|прим$|bellik|notes?$)/],
  ['comment', /^(комментари|teswir|comments?$)/],
];
function matchHeader(h) {
  const plain = s => norm(s).replace(/[.:;,()]/g, '').replace(/\s+/g, ' ').trim();
  const n = plain(h);
  if (!n) return null;
  // exact match against current column names in all languages; built-in columns win over the user's own ones of the same name
  for (const c of [...liveCols()].sort((a, b) => (builtinOf(a.key) ? 0 : 1) - (builtinOf(b.key) ? 0 : 1))) {
    const names = new Set();
    if (c.names) for (const l of LANGS_ALL) if (c.names[l]) names.add(plain(c.names[l]));
    const b = builtinOf(c.key);
    if (b) for (const l of LANGS_ALL) { names.add(plain(I18N[l][b.i18n])); if (b.card) names.add(plain(I18N[l][b.card])); }
    names.delete('');
    if (names.has(n)) return c.key;
  }
  if (/(скан|skan|scan|оцифр|digiti)/.test(n)) { return /(дат|date|sene)/.test(n) ? null : 'scanned'; }
  for (const [key, re, not] of ALIASES) { if (re && re.test(n) && !(not && not.test(n))) return key; }
  return null;
}
const LANGS_ALL = ['ru', 'tk', 'en'];

const sheetType = n => { const x = norm(n); return !x ? null : TYPE_MS.test(x) ? 'manuscript' : /(литограф|lithograph|dasbasma|das basma|chap|печат)/.test(x) ? 'printed' : /(книг|kitap|book)/.test(x) ? 'book' : /(издани|нешир|nesir|publication|izdan)/.test(x) ? 'publication' : /(фольклор|folklor|halk dored)/.test(x) ? 'folklore' : /(фотокоп|photocop|surat nusga|surat)/.test(x) ? 'photocopy' : null; };
function parseWorkbook(buf) {
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const get = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: false }).filter(r => r.some(c => cellStr(c) !== ''));
  const named = wb.SheetNames.filter(n => sheetType(n));
  if (wb.SheetNames.length < 2 || !named.length) return get(wb.SheetNames[0]);
  // several sheets named after the kinds: one table. Columns of the same meaning («Инв. №» on one sheet, «Inw. №» on another) become one
  const head = [], keys = []; const parts = [];
  for (const n of wb.SheetNames) {
    const rows = get(n); if (rows.length < 2) continue;
    const taken = new Set(), at = [];
    rows[0].map(cellStr).forEach((x, i) => {
      if (!x) return;
      let k = matchHeader(x) || 'h:' + norm(x); if (taken.has(k)) k = 'h:' + norm(x) + '#' + i;
      taken.add(k);
      let slot = keys.indexOf(k); if (slot < 0) { slot = keys.push(k) - 1; head.push(x); }
      at[slot] = i;
    });
    parts.push({ at, rows: rows.slice(1), ty: sheetType(n) });
  }
  const table = []; for (const p of parts) for (const r of p.rows) table.push({ ty: p.ty, r: head.map((_, s) => p.at[s] === undefined ? '' : r[p.at[s]]) });
  // the file has its own kind column with real kinds in it: keep it, the sheet name only fills the gaps; otherwise the sheet name is the kind
  const own = keys.indexOf('type');
  if (own >= 0 && looksLikeKinds(table.map(x => x.r[own]))) {
    return [head, ...table.map(x => { if (!toType(cellStr(x.r[own])) && x.ty) x.r[own] = t('type_' + x.ty); return x.r; })];
  }
  if (own >= 0) head[own] += ' (Excel)';
  return [[...head, t('col_type')], ...table.map(x => [...x.r, x.ty ? t('type_' + x.ty) : ''])];
}
// at least half of the filled cells name a record kind (a column «Вид» with something else in it is the user's own column)
function looksLikeKinds(values) { const v = values.map(cellStr).filter(Boolean); return !v.length || v.filter(x => toType(x)).length * 2 >= v.length; }
const TYPE_MS = /(рукопис|golyazma|manuscript|ркп|manuskript|handschrift)/;
function toType(s) { const n = norm(s); if (!n) return ''; if (TYPE_MS.test(n)) return 'manuscript'; if (/(литограф|lithograph|dasbasma|das basma|печат|^cap|printed|tipograf)/.test(n)) return 'printed'; if (/(книг|kitap|book|livre|buch)/.test(n)) return 'book'; if (/(фольклор|folklor|halk dored)/.test(n)) return 'folklore'; if (/(фотокоп|photocop|surat nusga|surat)/.test(n)) return 'photocopy'; if (/(издани|нешир|nesir|publication|izdan)/.test(n)) return 'publication'; return null; }

function buildImportPlan(rows, fileName) {
  rows = rows.filter(r => r.some(c => cellStr(c) !== ''));
  if (!rows.length) return { empty: true };
  const head = rows[0].map(cellStr), body = rows.slice(1);
  const used = new Set(); const cols = [];
  head.forEach((h, idx) => {
    const values = body.map(r => r[idx]);
    if (!h && values.every(v => cellStr(v) === '')) return;
    let name = h || ('?' + (idx + 1));
    let target = matchHeader(h);
    if (target === 'type' && !looksLikeKinds(values)) { target = null; name += ' (Excel)'; }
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
  if (hasInvType(ty)) return v.inv || v.title || v.author ? null : 'noinv'; // inventory number is optional: only an empty row is skipped
  return v.title ? null : 'notitle';
}
function detectImportDups(plan, rv, defTy) {
  const dups = []; const seenInv = new Map(), seenName = new Map(); const skipped = [];
  rv.forEach((x, i) => {
    const v = x.vals, ty = importTy(x, defTy); const why = importSkip(x, defTy); if (why) { skipped.push({ row: i, why }); return; }
    const ik = ty + '|' + (hasInvType(ty) ? invKey(v.inv) : ''); const nk = v.title && norm(v.title).length >= 2 ? ty + '|' + norm(v.title) + '|' + norm(v.author || '') : null;
    let d = null;
    // byInv: the inventory number itself is taken, so "add" is not allowed (it would create a second record with the same number)
    const noInv = hasInvType(ty) && !v.inv; // no inventory number: rows of the same file are never merged by name
    if (hasInvType(ty) && v.inv && seenInv.has(ik)) d = { row: i, kind: 'file', other: seenInv.get(ik), byInv: true };
    else if (nk && !noInv && seenName.has(nk)) d = { row: i, kind: 'file', other: seenName.get(nk) };
    else {
      const ex = hasInvType(ty) && v.inv ? findByInv(v.inv, undefined, ty) : null; if (ex) d = { row: i, kind: 'exact', uuid: ex.uuid, id: ex.id, byInv: true };
      else if (nk) { const en = findByName(v.title, v.author, undefined, ty); if (en) d = { row: i, kind: 'name', uuid: en.uuid, id: en.id }; }
    }
    if (d) { d.act = 'skip'; dups.push(d); } else { if (hasInvType(ty) && v.inv) seenInv.set(ik, i); if (nk && !noInv) seenName.set(nk, i); }
  });
  return { dups, skipped };
}
function applyImport(plan, rv, dups, defTy) {
  const stats = { added: 0, updated: 0, skipped: 0, cols: 0, by: {} };
  const bump = (ty, k) => { const o = stats.by[ty] || (stats.by[ty] = { added: 0, updated: 0 }); o[k]++; };
  const usedTy = [...new Set(rv.filter(x => !importSkip(x, defTy)).map(x => importTy(x, defTy)))];
  // a built-in column that the file fills (note, comment, restoration, scan ...) is switched on for every kind the file feeds
  for (const ty of usedTy) {
    for (const c of plan.cols) {
      const key = c.target; if (!key || key === 'new' || key === 'ignore' || key === 'id' || key === 'type' || (key === 'inv' && !hasInvType(ty))) continue;
      const col = (DB.colsBy[ty] || []).find(x => x.key === key && x.b); if (!col || !col.hidden) continue;
      if (rv.some((x, i) => !importSkip(x, defTy) && importTy(x, defTy) === ty && x.vals[key] !== undefined && x.vals[key] !== '' && x.vals[key] !== false)) col.hidden = false;
    }
  }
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
  // one snapshot of the inventory index (newRecord bumps DB.rev, which would rebuild the whole index for every row)
  const invSnap = invMap(), invNew = new Set();
  for (let i = 0; i < rv.length; i++) {
    const v = rv[i].vals, ty = importTy(rv[i], defTy); if (importSkip(rv[i], defTy)) { stats.skipped++; continue; }
    const d = dmap.get(i);
    if (d && d.act === 'skip') { stats.skipped++; continue; }
    if (d && d.act === 'update' && d.kind !== 'file') {
      const ex = byUuid().get(d.uuid); const vals = fullVals(i); const upd = {};
      for (const k in vals) { const nv = vals[k]; if (nv === '' || nv == null) continue; if (ex[k] !== nv) upd[k] = nv; }
      if (Object.keys(upd).length) updateRecord(ex, upd);
      if (upd.inv && hasInvType(ty)) invNew.add(ty + '|' + invKey(upd.inv));
      stats.updated++; bump(ty, 'updated'); continue;
    }
    // last guard: never create a second record with an inventory number that already exists (in the archive or added just now)
    if (hasInvType(ty) && v.inv) { const ik = ty + '|' + invKey(v.inv); if (invSnap.has(ik) || invNew.has(ik)) { stats.skipped++; continue; } invNew.add(ik); }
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
  await ensureXlsx();
  await saveFile(`gazna-duplicates-${fileStamp()}.xlsx`, xlsxBlob(aoa, 'Duplicates'));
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
