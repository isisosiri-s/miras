'use strict';
/* Gazna core: i18n, utils, crypto, storage, data model */
const APP_VERSION = '1.1.31';
const PBKDF_ITER = 250000;
const TRASH_DAYS = 30;

// ---------- small utils ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------- i18n ----------
let LANG = 'ru';
function t(key, p) {
  let s = (I18N[LANG] && I18N[LANG][key]);
  if (s === undefined) s = (I18N.en[key] ?? ('[[' + key + ']]'));
  if (p) {
    // plural forms: {n:запись|записи|записей} (3 forms: ru rules, 2 forms: one/other, 1 form: as is)
    s = s.replace(/\{(\w+):([^}]*)\}/g, (m, k, f) => { const a = f.split('|'), n = Number(p[k]); if (a.length === 3) return a[plIdx(n)]; if (a.length === 2) return a[n === 1 ? 0 : 1]; return a[0]; });
    for (const k in p) s = s.split('{' + k + '}').join(p[k]);
  }
  return s;
}
function plIdx(n) { n = Math.abs(n); const a = n % 10, b = n % 100; if (a === 1 && b !== 11) return 0; if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) return 1; return 2; }
function noun(k, n) {
  const f = NOUNS[k][LANG];
  if (LANG === 'ru') return f[plIdx(n)];
  if (LANG === 'en') return n === 1 ? f[0] : f[1];
  return f[0];
}
// one NumberFormat per language: toLocaleString() makes a new formatter on every call, which showed up in start-up and in list rendering
const _nfI = {}, _nfN = {};
function fmtInt(n) { const k = LANG === 'en' ? 'en-US' : 'ru-RU'; return (_nfI[k] || (_nfI[k] = new Intl.NumberFormat(k))).format(Number(n)); }
function fmtNum(n) {
  if (n === '' || n == null) return '';
  const x = Number(n); if (!isFinite(x)) return String(n);
  const k = LANG === 'en' ? 'en-US' : 'ru-RU'; return (_nfN[k] || (_nfN[k] = new Intl.NumberFormat(k, { maximumFractionDigits: 6 }))).format(x);
}
function parseNum(s) {
  if (typeof s === 'number') return s;
  s = String(s ?? '').trim().replace(/[\s ]/g, '');
  if (!s) return null;
  // comma = thousands separator only when that is unambiguous: "1,234,567", "1,234.5", or "1,500" in English.
  // In Russian / Turkmen the comma is the decimal mark, so "1,500" there is 1.5 (thousands are written with spaces).
  const grouped = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s);
  if (grouped && (LANG === 'en' || /,\d{3},|\./.test(s))) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}
function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return iso || '';
  return LANG === 'en' ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}.${m[2]}.${m[1]}`;
}
function fmtDateTime(ts) {
  const d = new Date(ts); const p = n => String(n).padStart(2, '0');
  return LANG === 'en' ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` : `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

// ---------- normalisation for search / dedupe ----------
const _MAP = { 'ä': 'a', 'ž': 'z', 'ç': 'c', 'ň': 'n', 'ö': 'o', 'ş': 's', 'ü': 'u', 'ý': 'y', 'ё': 'е', 'ı': 'i', 'ə': 'a', 'ğ': 'g', 'ß': 's' };
function norm(s) {
  s = String(s ?? '').toLowerCase();
  s = s.replace(/[äžçňöşüýёıəğß]/g, c => _MAP[c]);
  s = s.replace(/[À-ɏḀ-ỿ]/g, c => c.normalize('NFD').replace(/[̀-ͯ]/g, ''));
  s = s.replace(/['’ʿʾ`´]/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

// ---------- crypto ----------
const TE = new TextEncoder(), TD = new TextDecoder();
function toB64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
function fromB64(s) { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
async function kdf(secret, salt, iter) {
  const base = await crypto.subtle.importKey('raw', TE.encode(String(secret).normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function aesEnc(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function aesDec(key, blob) {
  const b = blob instanceof Uint8Array ? blob : new Uint8Array(blob);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)));
}
const importDK = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function wrapRaw(secret, raw, iter = PBKDF_ITER) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await kdf(secret, salt, iter);
  return { salt: toB64(salt), iter, w: toB64(await aesEnc(k, raw)) };
}
async function unwrapRaw(secret, o) {
  const k = await kdf(secret, fromB64(o.salt), o.iter);
  return aesDec(k, fromB64(o.w)); // throws on wrong secret
}

// Encrypted file (backup / sync): password-based
async function sealFile(obj, password, encrypt) {
  const json = JSON.stringify(obj, (k, v) => (k[0] === '_' ? undefined : v));
  if (!encrypt) return JSON.stringify({ app: 'gazna', fmt: 1, enc: false, data: JSON.parse(json) });
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await kdf(password, salt, PBKDF_ITER);
  const ct = await aesEnc(key, TE.encode(json));
  return JSON.stringify({ app: 'gazna', fmt: 1, enc: true, salt: toB64(salt), iter: PBKDF_ITER, ct: toB64(ct) });
}
async function openFile(text, password) {
  let w; try { w = JSON.parse(text); } catch { throw new Error('format'); }
  if (!w || (w.app !== 'gazna' && w.app !== 'miras')) throw new Error('format');
  if (!w.enc) return w.data;
  if (password == null) throw new Error('password');
  try {
    const key = await kdf(password, fromB64(w.salt), w.iter);
    return JSON.parse(TD.decode(await aesDec(key, fromB64(w.ct))));
  } catch { throw new Error('password'); }
}

// ---------- key-value storage (IndexedDB, or native file via Electron) ----------
const KV = {
  _db: null,
  async _open() {
    if (this._db) return this._db;
    this._db = await new Promise((res, rej) => {
      const rq = indexedDB.open('gazna', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
    return this._db;
  },
  async get(k) {
    if (window.GaznaNative && GaznaNative.kvGet) return GaznaNative.kvGet(k);
    const db = await this._open();
    return new Promise((res, rej) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  },
  async set(k, v) {
    if (window.GaznaNative && GaznaNative.kvSet) return GaznaNative.kvSet(k, v);
    const db = await this._open();
    return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  },
};

// ---------- built-in columns ----------
const BUILTIN_COLS = [
  { key: 'id', kind: 'id', i18n: 'col_id', locked: true },
  { key: 'inv', kind: 'text', i18n: 'col_inv', card: 'card_inv', noHide: true },
  { key: 'title', kind: 'text', i18n: 'col_title', noHide: true },
  { key: 'author', kind: 'text', i18n: 'col_author' },
  { key: 'lang', kind: 'text', i18n: 'col_lang' },
  { key: 'date', kind: 'text', i18n: 'col_date' },
  { key: 'type', kind: 'type', i18n: 'col_type' },
  { key: 'pages', kind: 'number', i18n: 'col_pages' },
  { key: 'loc', kind: 'text', i18n: 'col_loc' },
  { key: 'scanned', kind: 'check', i18n: 'col_scan', card: 'list_scanned' },
  { key: 'restored', kind: 'check', i18n: 'col_rest', card: 'rest_card' },
  { key: 'note', kind: 'text', i18n: 'col_note', card: 'card_note' },
  { key: 'comment', kind: 'text', i18n: 'col_comment', card: 'card_comment' },
];
const BUILTIN_KEYS = new Set(BUILTIN_COLS.map(c => c.key));
const FIELD_KEYS = ['inv', 'title', 'author', 'lang', 'date', 'type', 'pages', 'loc', 'scanned', 'restored', 'note', 'comment'];
// record kinds: manuscript, lithograph ('printed'), book, publication (Neşir) and folklore. Inventory number is optional for every kind. A record without a kind ('') is shown on the "no kind" tab until one is set.
const TYPES = ['manuscript', 'printed', 'book', 'publication', 'folklore', 'photocopy'];
const NONMS = TYPES.filter(k => k !== 'manuscript');
const mkCols = f => { const o = {}; for (const k of TYPES) o[k] = f(k); return o; };
const zeroTs = () => mkCols(() => 0);
const hasInvType = ty => ty !== 'book';

// hidden by default: ID, kind, note, comment, restoration; books also have no inventory number
function defaultHidden(key, ty) {
  if (key === 'id' || key === 'type' || key === 'note' || key === 'comment' || key === 'restored') return true;
  return ty === 'book' && key === 'inv';
}
function defaultColumns(ty) {
  return BUILTIN_COLS.map(c => ({ key: c.key, b: 1, kind: c.kind, names: null, hidden: defaultHidden(c.key, ty), opts: [], mts: 0 }));
}
// a new kind starts from the manuscript column setup (built-in columns only), books without inventory number and restoration
function cloneCols(src, ty) {
  const out = [];
  for (const c of src) if (c.b && !c.del) out.push({ ...c, ph: c.ph, opts: [], names: c.names ? { ...c.names } : null, mts: 0 });
  for (const b of BUILTIN_COLS) if (!out.find(c => c.key === b.key)) out.push({ key: b.key, b: 1, kind: b.kind, names: null, hidden: defaultHidden(b.key, ty), opts: [], mts: 0 });
  if (ty === 'book') for (const c of out) if (c.key === 'inv' || c.key === 'restored') c.hidden = true;
  return out;
}

// ---------- global state ----------
const H = { // header: not encrypted
  v: 1, lang: 'ru', theme: 'light', font: 'm', autolock: 60, shot: true, bio: false, enc: false, pinLen: 0,
  deviceId: '', pw: null, rec: null, lock: { fails: 0, until: 0 }, lastBackup: 0, setupDone: false, sort: null, side: 'hidden', sideLast: 'full', types: null, repOn: true, typeOrder: null, bkDir: null, bkAuto: false, lastAuto: 0, lastAutoTry: 0,
};
const DB = { // data: only in memory while unlocked
  records: [], draft: null, rev: 0, reports: [], repTomb: {}, repOrd: 0,
  colsBy: mkCols(defaultColumns),
  colsTsBy: zeroTs(), ct: 'manuscript',
  _dk: null, _rawDK: null, _pw: null, _byUuid: null, _invMap: null, _invRev: -1, unlocked: false,
};
// DB.columns / DB.colsTs always mean the column setup of the kind in DB.ct (the open tab or the column screen tab)
Object.defineProperty(DB, 'columns', { get() { return this.colsBy[this.ct]; }, set(v) { this.colsBy[this.ct] = v; }, enumerable: false });
Object.defineProperty(DB, 'colsTs', { get() { return this.colsTsBy[this.ct]; }, set(v) { this.colsTsBy[this.ct] = v; }, enumerable: false });
function withType(ty, fn) { const p = DB.ct; DB.ct = TYPES.includes(ty) ? ty : 'manuscript'; try { return fn(); } finally { DB.ct = p; } }
function resetColumns() {
  DB.colsBy = mkCols(defaultColumns);
  DB.colsTsBy = zeroTs(); DB.ct = 'manuscript';
}
// kinds the person works with (device setting); a kind that has records can't be off
const typeOn = ty => !!(H.types ? H.types[ty] : ty === 'manuscript');
// kinds in the order the user chose in Settings (H.typeOrder); a kind that is not in the saved order (a new one) goes to the end
const typeOrder = () => { const o = Array.isArray(H.typeOrder) ? H.typeOrder.filter(k => TYPES.includes(k)) : []; for (const k of TYPES) if (!o.includes(k)) o.push(k); return o; };
const enabledTypes = () => typeOrder().filter(typeOn);
function syncTypes() {
  if (!H.types) H.types = mkCols(k => k === 'manuscript');
  let ch = false;
  for (const r of DB.records) { if (r.purged) continue; /* deleted for good: only a service mark is left, it must not switch the kind back on */ const ty = r.type; if (ty && TYPES.includes(ty) && !H.types[ty]) { H.types[ty] = true; ch = true; } }
  if (!TYPES.some(k => H.types[k])) { H.types.manuscript = true; ch = true; }
  if (ch) saveHeader();
}

function detectLang() {
  return 'tk'; // the first start is always Turkmen; the language is changed in Settings
}
// animation level: 1 minimal, 2 medium (default), 3 maximum. Not set by the person: 1 when the system asks for reduced motion or the device is weak
function animLevel() {
  if (H.anim === 1 || H.anim === 2 || H.anim === 3) return H.anim;
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('lite')) return 1; } catch (_) { /* ignore */ }
  return 2;
}
function applyPrefs() {
  LANG = H.lang;
  document.documentElement.dataset.anim = String(animLevel());
  document.documentElement.lang = LANG;
  if (H.themeAuto && !document.documentElement.classList.contains('pc')) { try { H.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (_) { /* keep */ } } // phone: theme follows the system
  document.documentElement.dataset.theme = H.theme;
  document.documentElement.dataset.font = H.font;
}
async function saveHeader() { await KV.set('header', JSON.parse(JSON.stringify(H))); }
async function loadHeader() {
  const h = await KV.get('header');
  if (h) { Object.assign(H, h); delete H.rec; }
  else { H.lang = detectLang(); H.deviceId = uuid(); }
  if (!H.deviceId) H.deviceId = uuid();
  applyPrefs();
  return !!(h && h.setupDone);
}

// ---------- persistence of data ----------
let _saveTimer = null, _saving = Promise.resolve(), _saveErrAt = 0;
// a failed write (disk full, file locked, storage quota) must be visible: the data is only in memory until the next good save
function onSaveError(e) {
  console.error('save', e);
  if (Date.now() - _saveErrAt < 10000) return; _saveErrAt = Date.now();
  try { if (typeof toast === 'function') toast(t('db_save_fail'), 6000); } catch (_) { /* ignore */ }
}
function persistObj() {
  // manuscript columns stay in the old place; the other kinds are new keys
  return { v: 2, records: DB.records, columns: DB.colsBy.manuscript, colsTs: DB.colsTsBy.manuscript,
    colsBy: Object.fromEntries(NONMS.map(k => [k, DB.colsBy[k]])), colsTsBy: Object.fromEntries(NONMS.map(k => [k, DB.colsTsBy[k]])),
    draft: DB.draft, reports: DB.reports, repTomb: DB.repTomb, repOrd: DB.repOrd };
}
async function writeData() {
  if (!DB.unlocked) return;
  const json = JSON.stringify(persistObj(), (k, v) => (k[0] === '_' ? undefined : v));
  if (H.enc) await KV.set('data', await aesEnc(DB._dk, TE.encode(json)));
  else await KV.set('data', json);
}
function scheduleSave() {
  DB.rev++; DB._dirty = true; // changed since the last copy into the folder
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => { _saving = _saving.then(writeData).catch(onSaveError); }, 350);
}
async function flushSave() {
  clearTimeout(_saveTimer);
  _saving = _saving.then(writeData).catch(onSaveError);
  await _saving;
}
// the column setup of one kind: drop the stray 1.1.14 'note' column, make sure every built-in column exists
function fixCols(cols, ty) {
  const out = (cols || defaultColumns(ty)).filter(c => !(c.key === 'note' && c.b && !BUILTIN_KEYS.has('note')));
  for (const b of BUILTIN_COLS) if (!out.find(c => c.key === b.key)) out.push({ key: b.key, b: 1, kind: b.kind, names: null, hidden: defaultHidden(b.key, ty), opts: [], mts: 0 });
  return out;
}
// older report rows taken from the list found their record only by kind + inventory number; tie each to its record once, here,
// so a later change of the inventory number in the card does not cut the row from its record (it is saved with the next save)
function linkReportRows() {
  try {
    for (const f of DB.reports) for (const m of (f.months || [])) for (const row of (m.rows || [])) {
      if (row.ref || row.kind === 'other' || !row.inv || !hasInvType(row.kind)) continue;
      const r = findByInv(row.inv, undefined, row.kind);
      if (r) row.ref = r.uuid;
    }
  } catch (e) { console.error('linkReportRows', e); }
}
function loadDataObj(o) {
  DB.records = o.records || []; DB.draft = o.draft || null; DB.reports = Array.isArray(o.reports) ? o.reports : [];
  DB.repTomb = o.repTomb && typeof o.repTomb === 'object' ? o.repTomb : {}; DB.repOrd = o.repOrd || 0;
  const old = (o.v || 1) < 2 || !o.colsBy;
  const cb = o.colsBy || {}, ctb = o.colsTsBy || {};
  DB.colsBy = { manuscript: fixCols(o.columns, 'manuscript') };
  DB.colsTsBy = { manuscript: o.colsTs || 0 };
  for (const k of NONMS) {
    DB.colsTsBy[k] = ctb[k] || 0;
    DB.colsBy[k] = cb[k] ? fixCols(cb[k], k) : (k === 'publication' || k === 'folklore' ? defaultColumns(k) : cloneCols(DB.colsBy.manuscript, k));
  }
  DB.ct = 'manuscript';
  DB._migrated = false;
  if (old) migrateTo2();
  DB._byUuid = null; DB.rev++;
  linkReportRows();
}
// first start of the version with kinds: the old scan / restoration switches become column visibility, the ID column goes away,
// lithographs get their own numbering from 1 (manuscript numbers stay as they are)
function migrateTo2() {
  DB._migrated = true;
  for (const ty of TYPES) {
    for (const c of DB.colsBy[ty]) {
      if (c.key === 'id') c.hidden = true;
      if (c.key === 'scanned' && H.scan === false) c.hidden = true;
      if (c.key === 'restored' && !H.rest) c.hidden = true;
      if (c.key === 'restored' && H.rest && ty !== 'book') c.hidden = false;
    }
  }
  delete H.scan; delete H.rest;
  const pr = DB.records.filter(r => r.type === 'printed').sort((a, b) => ((a.id || 0) - (b.id || 0)) || ((a.created || 0) - (b.created || 0)));
  pr.forEach((r, i) => { r.id = i + 1; });
  if (!H.types) { H.types = { manuscript: true, printed: pr.length > 0, book: false }; }
  saveHeader();
}

// ---------- auth ----------
// PIN is optional. Without a PIN the data is stored unencrypted and the app opens directly.
// With a PIN: random data key wrapped by the PIN, data encrypted with AES-256-GCM.
const PIN_RE = /^\d{4,6}$/;
const Auth = {
  hasPin() { return !!H.pw; },
  async setup(pin) {
    H.setupDone = true; H.lock = { fails: 0, until: 0 }; delete H.rec;
    DB.records = []; resetColumns(); DB.draft = null; DB.reports = []; DB.repTomb = {}; DB.repOrd = 0; DB.unlocked = true;
    H.types = mkCols(() => true); H.repOn = true;
    if (pin) {
      const raw = crypto.getRandomValues(new Uint8Array(32));
      H.pw = await wrapRaw(pin, raw); H.enc = true; H.pinLen = pin.length;
      DB._rawDK = raw; DB._dk = await importDK(raw); DB._pw = pin;
    } else { H.pw = null; H.enc = false; H.pinLen = 0; }
    await saveHeader(); await writeData();
  },
  // turn the PIN on later (from settings)
  async enablePin(pin) {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    H.pw = await wrapRaw(pin, raw); H.enc = true; H.pinLen = pin.length; H.lock = { fails: 0, until: 0 };
    DB._rawDK = raw; DB._dk = await importDK(raw); DB._pw = pin;
    await saveHeader(); await writeData();
  },
  // turn the PIN off (caller verified the PIN)
  async disablePin() {
    H.pw = null; H.enc = false; H.pinLen = 0; H.bio = false;
    DB._rawDK = null; DB._dk = null; DB._pw = null;
    await saveHeader(); await writeData();
  },
  lockInfo() {
    const now = Date.now(); const L = H.lock;
    return { fails: L.fails, wait: Math.max(0, Math.ceil((L.until - now) / 1000)), recOnly: false, left: 3 - (L.fails % 3) };
  },
  async _fail() {
    H.lock.fails++;
    if (H.lock.fails % 3 === 0) { const st = H.lock.fails / 3; H.lock.until = Date.now() + (st === 1 ? 30000 : 300000); }
    await saveHeader();
  },
  async unlock(pw) {
    const li = this.lockInfo();
    if (li.wait > 0) return { ok: false, ...li };
    let raw;
    try { raw = await unwrapRaw(pw, H.pw); } catch { await this._fail(); return { ok: false, ...this.lockInfo(), wrong: true }; }
    H.lock = { fails: 0, until: 0 }; await saveHeader();
    await this._open(raw, pw);
    return { ok: true };
  },
  async openPlain() { await this._open(null, null); },
  async _open(raw, pw) {
    DB._rawDK = raw; DB._dk = raw ? await importDK(raw) : null; DB._pw = pw;
    const data = await KV.get('data');
    if (data == null) { loadDataObj({}); }
    else if (typeof data === 'string') loadDataObj(JSON.parse(data));
    else loadDataObj(JSON.parse(TD.decode(await aesDec(DB._dk, data))));
    // first start after the update: keep the untouched data aside once, so the update can always be undone
    if (DB._migrated) { try { if ((await KV.get('data_pre13')) == null && data != null) await KV.set('data_pre13', data); } catch (e) { console.error('pre13', e); } }
    DB.unlocked = true;
    syncTypes();
    if (DB._migrated) { DB._migrated = false; scheduleSave(); }
    purgeOldTrash();
  },
  async verifyPw(pw) { try { await unwrapRaw(pw, H.pw); return true; } catch { return false; } },
  async changePw(newPw) { H.pw = await wrapRaw(newPw, DB._rawDK); H.pinLen = newPw.length; DB._pw = newPw; await saveHeader(); },
  async lockNow() {
    clearTimeout(_saveTimer);
    await flushSave();
    DB.records = []; resetColumns(); DB.draft = null; DB.reports = []; DB.repTomb = {}; DB.repOrd = 0; DB._dk = null; DB._rawDK = null; DB._pw = null;
    DB._byUuid = null; DB._invMap = null; DB.unlocked = false;
  },
};

// ---------- records ----------
function byUuid() {
  if (!DB._byUuid) { DB._byUuid = new Map(); for (const r of DB.records) DB._byUuid.set(r.uuid, r); }
  return DB._byUuid;
}
function touch(r) {
  r.vv = r.vv || {}; r.vv[H.deviceId] = (r.vv[H.deviceId] || 0) + 1; r.ts = Date.now(); r._s = null;
}
const isLive = r => !r.del && !r.purged;
function liveRecords() { return DB.records.filter(isLive); }
// every kind counts its own ID from 1 (purged records keep kind and ID, so a number is never reused)
function maxId(ty) { ty = ty || ''; let m = 0; for (const r of DB.records) if ((r.type || '') === ty && r.id > m) m = r.id; return m; }
const tyOf = r => r.type || '';
function searchKey(r) { return r._s || (r._s = norm(`${r.inv || ''} ${r.title || ''} ${r.author || ''} ${r.note || ''}`)); }
// the search text of every record is prepared in small portions after the list is shown, so the first search does not have to do it all at once
let _warmRecs = null, _warmRev = -1;
function warmSearch() {
  if (_warmRecs === DB.records && _warmRev === DB.rev) return;
  const recs = _warmRecs = DB.records; _warmRev = DB.rev; let i = 0;
  const step = () => {
    if (DB.records !== recs) return; // locked or reloaded meanwhile
    const t0 = performance.now(); while (i < recs.length && performance.now() - t0 < 6) searchKey(recs[i++]);
    if (i < recs.length) setTimeout(step, 30);
  };
  setTimeout(step, 600);
}
function invKey(s) { return norm(s).replace(/\s+/g, ''); }
function invMap() {
  if (DB._invMap && DB._invRev === DB.rev) return DB._invMap;
  const m = new Map();
  for (const r of DB.records) if (isLive(r) && r.inv && hasInvType(r.type)) { const k = tyOf(r) + '|' + invKey(r.inv); if (!m.has(k)) m.set(k, r); }
  DB._invMap = m; DB._invRev = DB.rev; return m;
}
// the same inventory number may exist in different kinds, so the kind is part of the key
function findByInv(inv, exceptUuid, ty) {
  const r = invMap().get((ty || '') + '|' + invKey(inv));
  return r && r.uuid !== exceptUuid ? r : null;
}
function nameKey(r) { return tyOf(r) + '|' + norm(r.title || '') + '|' + norm(r.author || ''); }
function nameMap() {
  if (DB._nameMap && DB._nameRev === DB.rev) return DB._nameMap;
  const m = new Map();
  for (const r of DB.records) if (isLive(r)) { const k = nameKey(r); if (!m.has(k)) m.set(k, r); }
  DB._nameMap = m; DB._nameRev = DB.rev; return m;
}
function findByName(title, author, exceptUuid, ty) {
  if (norm(title).length < 2) return null;
  const r = nameMap().get((ty || '') + '|' + norm(title) + '|' + norm(author || ''));
  return r && r.uuid !== exceptUuid ? r : null;
}
function newRecord(vals, created, forcedId) {
  const r = { uuid: uuid(), id: forcedId || maxId(vals && vals.type) + 1, created: created || Date.now(), del: 0, vv: {}, ts: 0 };
  for (const k of FIELD_KEYS) r[k] = (k === 'scanned' || k === 'restored') ? false : '';
  Object.assign(r, vals); stampFields(r, vals, true); touch(r);
  DB.records.push(r); if (DB._byUuid) DB._byUuid.set(r.uuid, r);
  scheduleSave(); return r;
}
// per-field change times (fts) let a sync merge two devices' edits field by field
const fv = v => (v === undefined || v === null || v === false ? '' : String(v));
function stampFields(r, vals, force) {
  const now = Date.now(); r.fts = r.fts || {};
  for (const k of Object.keys(vals)) if (force || fv(r[k]) !== fv(vals[k])) r.fts[k] = Math.max(now, (r.fts[k] || 0) + 1);
}
function updateRecord(r, vals) {
  stampFields(r, vals, false); Object.assign(r, vals); touch(r); scheduleSave();
}
function trashRecords(rs) { const now = Date.now(); for (const r of rs) { r.del = now; touch(r); } scheduleSave(); }
function restoreRecords(rs) { for (const r of rs) { r.del = 0; touch(r); } scheduleSave(); }
const PURGE_KEEP = ['uuid', 'id', 'type', 'created', 'del', 'vv', 'ts', 'purged', 'fts'];
function purgeRecords(rs) {
  for (const r of rs) {
    for (const k of Object.keys(r)) if (!PURGE_KEEP.includes(k)) delete r[k];
    r.purged = true; r.del = r.del || Date.now(); touch(r);
  }
  scheduleSave();
}
function purgeOldTrash() {
  const lim = Date.now() - TRASH_DAYS * 86400000;
  const old = DB.records.filter(r => r.del && !r.purged && r.del < lim);
  if (old.length) purgeRecords(old);
}
function trashDaysLeft(r) { return Math.max(0, Math.ceil((r.del + TRASH_DAYS * 86400000 - Date.now()) / 86400000)); }
function nextInv(prev) {
  const m = /^(.*?)(\d+)(\D*)$/.exec(String(prev || '').trim());
  if (!m) return '';
  const n = String(Number(m[2]) + 1).padStart(m[2].length, '0');
  return m[1] + n + m[3];
}
function counts(ty) {
  const key = 'count:' + ty, kept = DB.memo && DB.memo.get(key); if (kept) return kept;
  const out = countNow(ty); if (DB.memo) DB.memo.set(key, out); return out;
}
function countNow(ty) {
  let total = 0, scanned = 0, rest = 0;
  for (const r of DB.records) if (isLive(r) && (ty === undefined || tyOf(r) === ty)) { total++; if (r.scanned) scanned++; if (r.restored) rest++; }
  return { total, scanned, rest };
}
// records of one kind ('' = no kind)
function recordsOf(ty) {
  const key = 'of:' + ty, kept = DB.memo && DB.memo.get(key); if (kept) return kept;
  const out = DB.records.filter(r => isLive(r) && tyOf(r) === ty);
  if (DB.memo) DB.memo.set(key, out); return out;
}

// ---------- columns ----------
const restOff = () => false; // the old scan / restoration switches are gone: only the column visibility decides
function visibleCols() { return DB.columns.filter(c => !c.del && !c.hidden && !restOff(c)); }
// phone list: ID, inventory number, title and scan flag by default; the user can toggle any column
const PHONE_DEFAULT = ['id', 'inv', 'title', 'scanned'];
function onPhone(c) { return c.ph !== undefined ? !!c.ph : PHONE_DEFAULT.includes(c.key); }
function liveCols() { return DB.columns.filter(c => !c.del && !restOff(c)); }
function colDef(key) { return DB.columns.find(c => c.key === key && !c.del); }
function builtinOf(key) { return BUILTIN_COLS.find(b => b.key === key); }
function colName(c, forCard) {
  const n = c.names;
  if (n) { const v = n[LANG] || n.ru || n.tk || n.en; if (v) return v; }
  const b = builtinOf(c.key);
  if (b) return t(forCard && b.card ? b.card : b.i18n);
  return c.key;
}
function colStamp() { DB.colsTs = Date.now(); }
// is a built-in column shown for a kind (scan / restoration blocks, filters and totals follow it)
function colOn(key, ty) { return withType(ty || DB.ct, () => { const c = DB.columns.find(x => x.key === key && !x.del); return !!c && !c.hidden; }); }
function addColumn({ names, kind, opts, afterKey }) {
  const key = 'c_' + uuid().slice(0, 8);
  const def = { key, b: 0, kind, names, hidden: false, opts: opts || [], mts: Date.now() };
  const live = DB.columns;
  let idx = live.length;
  if (afterKey === '__start') idx = 1;
  else if (afterKey) { const i = live.findIndex(c => c.key === afterKey); if (i >= 0) idx = i + 1; }
  live.splice(idx, 0, def); colStamp(); scheduleSave(); return def;
}
function deleteColumn(key) {
  const c = DB.columns.find(c => c.key === key); if (!c || c.b) return;
  c.del = 1; c.mts = Date.now(); c.names = null; c.opts = [];
  for (const r of DB.records) delete r[key];
  colStamp(); scheduleSave();
}
function cellText(c, r) {
  const v = r[c.key];
  switch (c.kind) {
    case 'id': return r.id;
    case 'check': return v ? '✓' : '';
    case 'number': return v === '' || v == null ? '' : (typeof v === 'number' ? fmtNum(v) : String(v));
    case 'date': return fmtDate(v);
    case 'type': return v ? t('type_' + v) : '';
    default: return v ?? '';
  }
}
const KINDS = ['text', 'number', 'check', 'list', 'date'];
const KIND_LABEL = { text: 'type_text', number: 'type_number', check: 'type_check', list: 'type_list', date: 'type_date' };

