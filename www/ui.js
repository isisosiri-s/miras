'use strict';
/* Gazna UI part 1: helpers, layers, dialogs, lock/setup, shell, books list, card */

const IC = {
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  menu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8a7a66" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  // default colours follow the theme (--ok / --bad) instead of fixed hex values
  ok: (s = 22, c) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c || 'currentColor'}"${c ? '' : ' style="color:var(--ok)"'} stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6"/></svg>`,
  no: (s = 22, c) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c || 'currentColor'}"${c ? '' : ' style="color:var(--bad)"'} stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  // "not done yet" (not scanned / not restored): a normal state, so a neutral empty circle — red is kept for errors
  off: (s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="color:var(--outline)" stroke-width="2.2"><circle cx="12" cy="12" r="8"/></svg>`,
  plus: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  warn: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none;margin-top:1px"><path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18h.01"/></svg>',
  share: (sz = 22) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="6" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M8.4 13.2l7.3 3.65M15.7 7.15l-7.3 3.65"/></svg>`,
  lamp: (sz = 22) => `<svg class="lampsvg" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>`,
  trash: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  up: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  eye: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/></svg>',
  eyeoff: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6A17 17 0 0 0 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  lock: (s = 20, c = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  book: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M19 19v2H6"/></svg>',
  cols: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/></svg>',
  imp: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
  report: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  stats: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
  gear: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  trashn: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  scanI: (sz = 22) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8.5 12.5l2.5 2.5 4.5-5"/></svg>`,
  wrench: (sz = 22) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3 17.7 6.3 21l6.3-6.3a4 4 0 0 0 5.1-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>`,
  tag: (sz = 22) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11V4h7l10 10-7 7z"/><circle cx="7.5" cy="8.5" r="1"/></svg>`,
  edit: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  // reports: same line style as the rest of the set (emoji looked different on every phone)
  folder: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  folderOpen: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17V7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v1"/><path d="M3 17l2.4-6.2A2 2 0 0 1 7.3 9.5H21l-2.6 7.2a2 2 0 0 1-1.9 1.3H5a2 2 0 0 1-2-1z"/></svg>',
  dots: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>',
  drag: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  sort: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3.5 7.5L7 4l3.5 3.5M17 20V4M13.5 16.5L17 20l3.5-3.5"/></svg>',
  select: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 12.5l3 3 5-6"/></svg>',
  chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  file: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1A8F3C" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13l4 5M13 13l-4 5"/></svg>',
  finger: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 11v4a6 6 0 0 1-1 3M8 11a4 4 0 0 1 8 0v3M5 12a7 7 0 0 1 14 0v2M9 15c0 2-.5 3.500-1.500 5"/></svg>',
};
let _lid = 0;
function logoSvg(sz) {
  const id = 'lg' + (_lid++);
  return `<svg width="${sz}" height="${sz}" viewBox="0 0 100 100" style="flex:none"><defs><linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6E4524"/><stop offset="1" stop-color="#341D0E"/></linearGradient><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0D58A"/><stop offset="1" stop-color="#B5832C"/></linearGradient><linearGradient id="${id}i" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#F0D58A"/><stop offset="1" stop-color="#B5832C"/></linearGradient></defs><rect width="100" height="100" rx="22" fill="url(#${id}b)"/><rect x="6" y="6" width="88" height="88" rx="17" fill="none" stroke="url(#${id}g)" stroke-width="1.2" opacity=".7"/><path fill="url(#${id}i)" transform="translate(50 50) scale(0.0405 -0.0405) translate(-818.5 -668)" d="M1406 70Q1282 29 1118.0 4.5Q954 -20 823 -20Q604 -20 440.5 60.0Q277 140 188.5 293.0Q100 446 100 655Q100 992 292.5 1174.0Q485 1356 842 1356Q929 1356 1000.5 1349.0Q1072 1342 1134.0 1330.0Q1196 1318 1362 1271V963H1272L1248 1137Q1169 1191 1074.0 1221.0Q979 1251 878 1251Q645 1251 538.5 1106.0Q432 961 432 657Q432 374 544.5 228.5Q657 83 870 83Q986 83 1091 118V506L919 532V606H1537V532L1406 506Z"/></svg>`;
}

const UI = {
  route: 'books', card: null, sel: new Set(), selMode: false, q: '', filter: 'all', shown: 150,
  list: [], listKey: '', layers: [], ignorePop: 0, imp: null, routeLayer: null, wide: false,
  tab: null, tabs: {}, // open kind tab and the filter / sort / place each tab remembers
};
const appEl = () => $('#app');
const isWide = () => window.matchMedia('(min-width:900px)').matches;

// ---------- layers / back ----------
function pushLayer(l) { UI.layers.push(l); history.pushState({ l: UI.layers.length }, ''); return l; }
UI.waiters = [];
function dropLayer(l) {
  const i = UI.layers.lastIndexOf(l); if (i < 0) return Promise.resolve();
  UI.layers.splice(i, 1); UI.ignorePop++;
  return new Promise(res => { const w = () => { clearTimeout(tm); res(); }; const tm = setTimeout(() => { const k = UI.waiters.indexOf(w); if (k >= 0) UI.waiters.splice(k, 1); res(); }, 400); UI.waiters.push(w); history.back(); });
}
window.addEventListener('popstate', async () => {
  if (UI.ignorePop > 0) { UI.ignorePop--; const w = UI.waiters.shift(); if (w) w(); return; }
  const top = UI.layers[UI.layers.length - 1]; if (!top) return;
  const ok = top.onBack ? await top.onBack() : true;
  if (ok !== false) { const i = UI.layers.lastIndexOf(top); if (i >= 0) UI.layers.splice(i, 1); top.onClose && top.onClose(); }
  else history.pushState({ l: UI.layers.length }, '');
});
function handleHardwareBack() {
  if (UI.layers.length) history.back(); else Native.minimize();
}

// ---------- dialogs / toast ----------
function toast(msg, ms = 2400) {
  $$('.toast').forEach(e => e.remove());
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d);
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 180); }, ms);
}
// buttons: [{label, v, cls}] -> resolves with v (or null when dismissed)
// Material: a confirmation / alert (text + up to 3 buttons) is a centred dialog; option lists and forms stay bottom sheets.
// `sheet: true` forces a bottom sheet (a choice menu), `center: true` forces a centred dialog.
function ask({ title, text, html, buttons, onMount, dismiss = true, sheet = false, center }) {
  return new Promise(resolve => {
    const bl = buttons || [{ label: t('ok'), v: true, cls: 'b1' }];
    const centred = center !== undefined ? !!center : (!sheet && !html && !onMount && bl.length <= 3);
    const mb = document.createElement('div'); mb.className = 'mb' + (centred ? ' center' : '');
    const stack = bl.length >= 4 || (bl.length >= 3 && bl.some(b => String(b.label).length > 11));
    // order: Android puts Cancel first (left) and the confirming action right; Windows dialogs put the
    // confirming action first and Cancel / Close last. data-i keeps the original index either way.
    let order = bl.map((b, i) => i);
    if (document.documentElement.classList.contains('pc') && bl.length > 1 && (bl[0].v === null || bl[0].v === false)) order = [...order.slice(1), 0];
    const btns = order.map(i => { const b = bl[i]; return `<button class="btn ${b.cls || 'b2'}" data-i="${i}">${esc(b.label)}</button>`; }).join('');
    mb.innerHTML = `<div class="modal" role="dialog">${title ? `<h3>${esc(title)}</h3>` : ''}${text ? `<p>${esc(text)}</p>` : ''}${html || ''}<div class="btns${stack ? ' stack' : ''}">${btns}</div></div>`;
    document.body.appendChild(mb);
    let done = false;
    const layer = { onBack: () => { finish(null, true); return true; } };
    const finish = (v, fromBack) => {
      if (done) return; done = true;
      const gone = window.natClose ? natClose(mb) : null; // Android moves it (promise: the window is out of the page)
      if (!gone) { mb.classList.add('out'); setTimeout(() => mb.remove(), 170); }
      if (!fromBack) dropLayer(layer).then(() => gone).then(() => resolve(v)); else { const i = UI.layers.indexOf(layer); if (i >= 0) UI.layers.splice(i, 1); if (gone) gone.then(() => resolve(v)); else resolve(v); }
    };
    pushLayer(layer);
    mb.addEventListener('click', async e => {
      if (e.target === mb && dismiss) return finish(null);
      const b = e.target.closest('button[data-i]'); if (!b) return;
      const def = (buttons || [{ v: true }])[+b.dataset.i];
      if (def.check) { const ok = await def.check(mb); if (!ok) return; }
      if (def.keep) { def.onClick && def.onClick(mb); return; }
      finish(def.v === undefined ? true : (typeof def.v === 'function' ? def.v(mb) : def.v));
    });
    if (onMount) onMount(mb, finish);
    const f = mb.querySelector('input,select,textarea'); if (f && !/ro/.test(f.className)) setTimeout(() => (f._ddBtn || f).focus(), 50);
  });
}
const confirmDlg = (text, okLabel, bad) => ask({ title: t('conf_title'), text, buttons: [{ label: t('btn_cancel'), v: false, cls: 'b2' }, { label: okLabel || t('ok'), v: true, cls: bad ? 'bad' : 'b1' }] });
// PIN prompts use the same on-screen pad (see padHtml/mountPad below; hoisted functions)
const askPassword = text => pinFlow(t('conf_title'), { cur: true, text });

// busy overlay: lets the browser paint before heavy synchronous work (big Excel files)
const tick = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
async function withBusy(text, fn) {
  const d = document.createElement('div'); d.className = 'busy';
  d.innerHTML = `<div class="busybox"><div class="spin"></div><div>${esc(text)}</div></div>`;
  document.body.appendChild(d); await tick();
  try { return await fn(); } finally { d.remove(); }
}
const askNewPin = (title, needCur) => pinFlow(title, { cur: !!needCur, create: true });
// stages: current PIN (verify) -> new PIN (4-6 digits) -> confirmation. Resolves with the PIN or null.
function pinFlow(title, { cur, create, text }) {
  let stage = cur ? 'cur' : 'new', first = null, pad, mbEl, fin;
  const sub = () => ({ cur: t('pw_cur'), new: t('pw_new'), cfm: t('setup_pw2') }[stage]);
  const render = () => {
    mbEl.querySelector('.padm').innerHTML = `<div class="psub">${esc(sub())}</div>${padHtml()}<div class="msg" id="pmsg"></div><button class="btn b1" id="pnext" style="${create ? 'visibility:hidden' : 'display:none'};width:100%;margin-top:6px">${t('ok')}</button>`;
    const msg = mbEl.querySelector('#pmsg'), nx = mbEl.querySelector('#pnext');
    const bad = m => { msg.textContent = m; pad.shake(); setTimeout(() => pad.clear(), 380); };
    const go = async v => {
      if (stage === 'cur') {
        if (!(await Auth.verifyPw(v))) return bad(t('pw_wrong'));
        if (!create) return fin(v);
        first = v; stage = 'new'; first = null; render();
      } else if (stage === 'new') {
        if (!PIN_RE.test(v)) return bad(t('setup_err_short'));
        first = v; stage = 'cfm'; render();
      } else { if (v !== first) return bad(t('setup_err_match')); fin(v); }
    };
    pad = mountPad(mbEl, {
      fixed: stage === 'cur' ? H.pinLen : stage === 'cfm' ? first.length : 0, max: 6,
      onChange: v => { msg.textContent = ''; nx.style.visibility = stage === 'new' && v.length >= 4 ? 'visible' : 'hidden'; },
      onDone: go,
    });
    nx.onclick = () => go(pad.get());
  };
  return ask({
    title, text, html: '<div class="padm"></div>', buttons: [{ label: t('btn_cancel'), v: null }],
    onMount: (mb, finish) => { mbEl = mb; fin = finish; render(); },
  });
}

// ---------- lock / setup ----------
function fmtWait(s) { return s >= 60 ? t('t_min', { n: Math.floor(s / 60) }) + ' ' + t('t_sec', { n: s % 60 }) : t('t_sec', { n: s }); }


// ---------- on-screen PIN pad (no system keyboard) ----------
function padHtml(extraLeft) {
  return `<div class="pdots" id="pdots"></div><div class="pad" id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}${extraLeft || '<span></span>'}<button type="button" data-k="0">0</button><button type="button" data-k="del" class="del" aria-label="Delete"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H9l-6 7 6 7h12z"/><path d="M13 9.5l4 5M17 9.5l-4 5"/></svg></button></div>`;
}
// fixed: number of dots (PIN length) or 0 = variable (4..max). Returns controller.
function mountPad(root, { fixed = 0, max = 6, onChange, onDone }) {
  let v = '', off = false;
  const dots = $('#pdots', root);
  const draw = () => {
    const n = fixed || Math.max(4, v.length);
    if (dots.children.length !== n) dots.innerHTML = Array.from({ length: n }, () => '<i class="pdot"></i>').join('');
    for (let i = 0; i < n; i++) dots.children[i].classList.toggle('on', i < v.length);
  };
  const press = k => {
    if (off) return;
    if (k === 'del') v = v.slice(0, -1);
    else if (/^\d$/.test(k) && v.length < (fixed || max)) v += k; else return;
    draw(); onChange && onChange(v);
    if (fixed && v.length === fixed) onDone && onDone(v);
  };
  // react on finger-down (no click delay); the click handler stays for mouse/keyboard-less cases
  let lastDown = 0;
  $$('#pad button[data-k]', root).forEach(b => {
    b.addEventListener('pointerdown', e => { if (e.button) return; lastDown = Date.now(); press(b.dataset.k); });
    b.addEventListener('click', () => { if (Date.now() - lastDown > 600) press(b.dataset.k); });
  });
  const kd = e => {
    if (!document.body.contains(dots)) { document.removeEventListener('keydown', kd); return; }
    if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter' && !fixed && v.length >= 4) onDone && onDone(v);
  };
  document.addEventListener('keydown', kd);
  draw();
  return {
    get: () => v, clear() { v = ''; draw(); onChange && onChange(v); },
    shake() { dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); },
    disable(b) { off = !!b; $('#pad', root).classList.toggle('off', !!b); },
  };
}

let _lockTimer = null;
async function showLock() {
  UI.layers = []; clearInterval(_lockTimer);
  const el = appEl();
  const bioOk = H.bio && Native.isApp && await Native.hasBioCreds();
  const bioBtn = bioOk ? `<button type="button" id="bio" class="bio" aria-label="${esc(t('lock_bio'))}">${IC.finger.replace('currentColor', '#E3D3B4')}</button>` : '';
  el.innerHTML = `<div class="lockscr"><div class="lockbox pinbox">
    <div style="display:flex;justify-content:center">${logoSvg(104)}</div>
    <h1>Gazna</h1>
    ${padHtml(bioBtn)}
    <div class="msg" id="msg"></div>
    <div class="foot">${IC.lock(14, '#CDBB9D')} ${t('lock_encrypted')}</div></div></div>`;
  const msg = $('#msg');
  let busy = false, pad;
  const refresh = () => {
    const li = Auth.lockInfo();
    if (li.wait > 0) { msg.textContent = t('lock_wait', { t: fmtWait(li.wait) }); pad.disable(true); return; }
    pad.disable(busy);
    if (msg.dataset.wrong) msg.textContent = t('lock_wrong') + ' · ' + t('lock_attempts', { n: li.left });
    else msg.textContent = li.fails > 0 ? t('lock_attempts', { n: li.left }) : '';
  };
  const submit = async v => {
    if (busy) return;
    busy = true; pad.disable(true);
    const r = await Auth.unlock(v);
    if (r.ok) { clearInterval(_lockTimer); return afterUnlock(); }
    busy = false; msg.dataset.wrong = '1'; pad.shake();
    setTimeout(() => { pad.clear(); refresh(); }, 380);
  };
  pad = mountPad(el, { fixed: H.pinLen, onDone: submit });
  refresh(); _lockTimer = setInterval(refresh, 1000);
  if ($('#bio')) $('#bio').onclick = async () => {
    if (UI.bioBusy) return; UI.bioBusy = true;
    let p = null; try { p = await Native.bioGet(); } finally { setTimeout(() => { UI.bioBusy = false; }, 800); }
    if (!p) return;
    const r = await Auth.unlock(p); if (r.ok) { clearInterval(_lockTimer); afterUnlock(); } else { await Native.bioClear(); H.bio = false; await saveHeader(); showLock(); }
  };
  // the fingerprint prompt may only start while the app is on screen: started in the background it pulls the whole app back to the front
  if (bioOk && Date.now() - (UI.lastAutoBio || 0) > 4000) { UI.lastAutoBio = Date.now(); UI.bioPending = true; setTimeout(autoBio, 350); }
}
function showSetup() {
  const el = appEl();
  let first = null; // step 1 PIN, step 2 confirmation
  const draw = () => {
    el.innerHTML = `<div class="lockscr"><div class="lockbox pinbox">
      <div style="display:flex;justify-content:center">${logoSvg(96)}</div>
      <h1>${t('setup_title')}</h1><div class="sub">${first ? t('setup_pw2') : t('setup_sub')}</div>
      ${padHtml()}
      <div class="msg" id="msg"></div>
      <button class="bgold" id="go" disabled>${first ? t('ok') : t('setup_btn')}</button>
      <button class="lnk" id="skip">${first ? t('btn_cancel') : t('setup_skip')}</button></div></div>`;
    const msg = $('#msg'), go = $('#go');
    const pad = mountPad(el, {
      fixed: first ? first.length : 0, max: 6,
      onChange: v => { go.disabled = !first && v.length < 4 || (first && v.length !== first.length); msg.textContent = ''; },
      onDone: v => next(v),
    });
    const next = async v => {
      if (!first) { if (!PIN_RE.test(v)) { msg.textContent = t('setup_err_short'); return; } first = v; draw(); return; }
      if (v !== first) { msg.textContent = t('setup_err_match'); pad.shake(); setTimeout(() => pad.clear(), 380); return; }
      pad.disable(true); go.disabled = true; await Auth.setup(v); afterUnlock();
    };
    go.onclick = () => next(pad.get());
    $('#skip').onclick = async () => {
      if (first) { first = null; draw(); return; }
      $('#skip').disabled = true; await Auth.setup(null); afterUnlock();
    };
  };
  draw();
}

// ---------- shell ----------
const NAV = [['books', 'nav_books', 'book'], ['stats', 'nav_stats', 'stats'], ['reports', 'nav_reports', 'report'], ['trash', 'nav_trash', 'trashn'], ['columns', 'nav_columns', 'cols'], ['ie', 'nav_import', 'imp'], ['backup', 'nav_backup', 'backup'], ['settings', 'nav_settings', 'gear']];
function mountShell(route) {
  UI.route = route || 'books'; UI.routeLayer = null; UI.card = null;
  ensureTab(); UI.sort = loadSortOf(UI.tab);
  appEl().innerHTML = `<div class="shell" id="shell">
    <section class="main" id="main"></section>
    <div id="cardhost"></div></div>`;
  renderRoute();
}
async function setLang(l) {
  H.lang = l; applyPrefs(); await saveHeader();
  const route = UI.route, cardOpen = !!UI.card;
  const draft = cardOpen ? { uuid: UI.card.uuid, isNew: UI.card.isNew, vals: readCard() } : null;
  const layers = UI.layers.filter(l => !(UI.card && l === UI.card.layer));
  mountShell(route); UI.layers = layers; // build the open screen straight away: the old way drew the whole records list first and the settings on top of it (a blank flash and ~100 ms lost on a phone)
  if (draft) openCard(draft.isNew ? null : draft.uuid, draft.vals, true);
}
function animRoute(cls = 'routein') { const m = $('#main'); if (!m) return; m.classList.remove('routein', 'routefwd', 'routeback'); void m.offsetWidth; m.classList.add(cls); clearTimeout(UI._arT); UI._arT = setTimeout(() => m.classList.remove('routein', 'routefwd', 'routeback'), 600); /* a finished route animation must not stay on #main: switching the animation level to minimal changed its name and replayed it over the whole screen (the jerk) */ if (animLevel() >= 3) setTimeout(countUpAll, 40); }
function goRoute(r, from) {
  if (r === UI.route) return;
  if (r === 'books') { UI.routeParent = null; if (UI.routeLayer) { const l = UI.routeLayer; UI.routeLayer = null; dropLayer(l); } UI.route = 'books'; renderRoute(); animRoute(); const f = $('#fab'); if (f) f.style.animation = 'none'; return; }
  if (UI.card) closeCard(false).then(ok => { if (ok) goRoute(r, from); });
  else {
    if (!UI.routeLayer) {
      UI.routeLayer = pushLayer({ onBack: () => { if (UI.route === 'reports' && repBack()) return false; if (UI.routeParent && UI.routeParent !== UI.route) { const par = UI.routeParent; UI.route = par; UI.routeParent = null; const rr = renderRoute(); animRoute('routeback'); const fixSc = () => { const pg = $('.page'), ps = UI._pgScroll && UI._pgScroll[par]; if (pg && ps) pg.scrollTop = ps; }; fixSc(); if (rr && rr.then) rr.then(fixSc); return false; } UI.route = 'books'; UI.routeLayer = null; renderRoute(); const f = $('#fab'); if (f) f.style.animation = 'none'; return true; } });
    }
    if (from) { const pg = $('.page'); (UI._pgScroll = UI._pgScroll || {})[from] = pg ? pg.scrollTop : 0; } // the screen we came from keeps its place for the way back
    UI.routeParent = from || null; UI.route = r; renderRoute(); animRoute(from ? 'routefwd' : 'routein');
  }
}
function renderRoute() {
  const main = $('#main'); if (!main) return;
  { // the list is rebuilt when the person comes back from another screen: remember its place when it goes away and put it back when it returns
    const tw0 = $('#tw');
    if (tw0) { const cur = tabState(UI.tab); cur.scroll = tw0.scrollTop; cur.sq = UI.q; if (UI.route !== 'books') UI._fromList = true; }
    if (UI.route === 'books' && UI._fromList) { UI._fromList = false; const cur = tabState(UI.tab); if (!UI.pendingScroll) UI.pendingScroll = cur.sq === UI.q ? (cur.scroll || 0) : 0; }
  }
  const views = { books: viewBooks, stats: viewStats, reports: viewReports, trash: viewTrash, columns: viewColumns, settings: viewSettings, ie: viewIE, backup: viewBackup, import: viewImport };
  UI.selMode = UI.selMode && UI.route === 'books';
  return (views[UI.route] || viewBooks)(main);
}
function mobBar(title, _x, up) { // every screen but the list: burger (opens the menu) + title; PC adds a back arrow on nested screens
  return `<div class="appbar mob back"><button class="ib" id="mbBack" aria-label="${esc(t('menu_btn'))}">${IC.menu}</button>${up ? `<button class="ib mbup" id="mbUp" aria-label="${esc(t('close'))}">${IC.back}</button>` : ''}<h2>${esc(title)}</h2></div>`;
}
function bindMobBar() {
  const u = $('#mbUp'); if (u) u.onclick = () => history.back();
  const b = $('#mbBack'); if (b) b.onclick = () => openMenu();
  const m = $('#mbMenu'); if (m) m.onclick = () => openMenu();
}
// ---------- books list ----------
function tableCols() {
  const vis = visibleCols();
  if (isWide()) return vis;
  return vis.filter(c => c.kind === 'id' || c.key === 'inv' || onPhone(c));
}
// ---- column widths (per device, adjustable) ----
const CW_DEF = { id: [40, 46], inv: [92, 104], title: [240, 320], author: [180, 200], lang: [110, 120], date: [100, 110], type: [110, 120], pages: [76, 80], loc: [170, 190], scanned: [64, 64], restored: [72, 72] };
const CB_W = 36, CW_MIN = 36, CW_MAX = 600;
const cwMode = () => isWide() ? 'w' : 'p';
function defW(c) { const d = CW_DEF[c.key]; return d ? d[cwMode() === 'w' ? 1 : 0] : (c.kind === 'check' ? 64 : c.kind === 'number' ? 84 : 170); }
function colW(c) { const u = H.colw && H.colw[cwMode()] && H.colw[cwMode()][c.key]; return u || defW(c); }
function setColW(c, w) {
  H.colw = H.colw || { p: {}, w: {} }; const m = cwMode(); H.colw[m] = H.colw[m] || {};
  if (!w) delete H.colw[m][c.key]; else H.colw[m][c.key] = Math.max(CW_MIN, Math.min(CW_MAX, Math.round(w)));
}
function layout(cols) {
  let x = 0; const L = {}, ws = [];
  if (isWide() || UI.selMode) { L.cb = 0; x += CB_W; ws.push(CB_W); }
  for (const c of cols) { const w = colW(c); if (c.kind === 'id') L.id = x; else if (c.key === 'inv') L.inv = x; ws.push(w); x += w; }
  return { tpl: ws.map(w => w + 'px').join(' '), L, total: x };
}
// landscape phone: the table runs to the left screen edge (under the camera cut-out), its text starts after the cut-out
const _inlProbe = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-left:env(safe-area-inset-left)'; return d; })();
function sideInset() {
  try {
    if (!window.matchMedia('(max-width:899px) and (orientation:landscape) and (max-height:660px)').matches) return 0;
    if (!_inlProbe.isConnected) document.body.appendChild(_inlProbe);
    return Math.round(parseFloat(getComputedStyle(_inlProbe).paddingLeft) || 0);
  } catch (e) { return 0; }
}
function applyLayout(cols) {
  const tw = $('#tw'); if (!tw) return; const o = layout(cols);
  tw.style.setProperty('--tpl', o.tpl);
  const inl = sideInset();
  tw.style.setProperty('--inl', inl + 'px');
  for (const k of new Set(['cb', 'id', 'inv', ...(cols[0] ? [stkKey(cols[0])] : [])])) tw.style.setProperty('--l-' + k, (o.L[k] || 0) + inl + 'px');
}
// sticky (frozen) left columns: checkbox, ID, inventory number (left offsets come from CSS variables)
let _slC = null, _slS = null, _slW = null, _slV = null;
function stickyLefts(cols) { // the same answer for every row of one render: compute once
  const w = isWide() + ':' + window.innerWidth + ':' + (cols[0] ? colW(cols[0]) : 0), sm = !!UI.selMode; if (_slC === cols && _slS === sm && _slW === w) return _slV;
  _slV = stickyLeftsRaw(cols); _slC = cols; _slS = sm; _slW = w; return _slV;
}
function stickyLeftsRaw(cols) {
  const o = {};
  const cb = isWide() || UI.selMode;
  if (cb) { o.cb = 0; o.first = 'cb'; }
  const c = cols[0]; if (!c) return o;
  // whatever column is first stays in place; not when it is stretched over almost the whole screen (nothing could be scrolled then)
  if (colW(c) + (cb ? CB_W : 0) > window.innerWidth - 56) return o;
  const k = stkKey(c); o[k] = 0; if (!o.first) o.first = k; o.last = k;
  if (c.kind === 'id' && cols[1] && cols[1].key === 'inv') { o.inv = 0; o.last = 'inv'; }
  return o;
}
const stkKey = c => c.kind === 'id' ? 'id' : c.key;
const stk = (o, k) => o[k] !== undefined ? ` stk${o.first === k ? ' stkf' : ''}${o.last === k ? ' stkl' : ''}" style="left:var(--l-${k})` : '';
const cellVal = (c, r) => String(cellText(c, r) ?? '').trim();
function sortKeyOf(c, r) { if (c.kind === 'id') return r.id; if (c.kind === 'number') { const v = r[c.key]; return v === '' || v == null ? null : (typeof v === 'number' ? v : parseNum(String(v))); } if (c.kind === 'check') return r[c.key] ? 1 : 0; const v = cellVal(c, r); return v ? norm(v).replace(/\d+/g, m => m.padStart(12, '0')) : null; }
// ---------- kind tabs: Manuscripts | Lithographs | Books (+ "no kind" while such records exist) ----------
function tabList() { const l = enabledTypes(); if (recordsOf('').length) l.push(''); return l.length ? l : ['manuscript']; }
const tabName = ty => ty ? t('type_' + ty + '_pl') : t('tab_none');
function ensureTab() {
  const l = tabList();
  if (UI.tab == null || !l.includes(UI.tab)) UI.tab = l[0];
  DB.ct = TYPES.includes(UI.tab) ? UI.tab : 'manuscript';
  return UI.tab;
}
function loadSortOf(ty) { const o = H.sortBy && H.sortBy[ty || '']; return o && o.key && colDef(o.key) && (o.dir === 1 || o.dir === -1) ? { key: o.key, dir: o.dir } : null; }
function tabState(ty) { return UI.tabs[ty] || (UI.tabs[ty] = { filter: 'all', colf: {}, scroll: 0 }); }
// a filter that needs a column which this kind doesn't show falls back to "all"
function ensureFilter() {
  const f = UI.filter;
  if ((f === 'scanned' || f === 'not') && !colOn('scanned', UI.tab)) UI.filter = 'all';
  if ((f === 'rest' || f === 'notrest') && !colOn('restored', UI.tab)) UI.filter = 'all';
}
function switchTab(ty, opts = {}) {
  if (ty === UI.tab) return;
  const tw = $('#tw'), cur = tabState(UI.tab);
  cur.filter = UI.filter; cur.colf = UI.colf || {}; cur.scroll = tw ? tw.scrollTop : 0; cur.sq = UI.q;
  const dir = tabList().indexOf(ty) - tabList().indexOf(UI.tab);
  UI.tab = ty; ensureTab();
  const st = tabState(ty); UI.filter = st.filter; UI.colf = st.colf; UI.sort = loadSortOf(ty);
  UI.listKey = ''; UI._srch = null; UI._tcKey = '';
  if (UI.vr) UI.vr.want = opts.top ? 0 : (st.sq === UI.q ? st.scroll || 0 : 0); // every kind keeps its own place (only while the search text is the same as when it was left)
  UI._noRowIn = animLevel() >= 3; // level 3: the whole list slides in, so the per-row wave on top of it is dropped (two stacked animations over every visible row made the switch stutter)
  // nothing changes the records while the kind is switched: they are gone through once, not once for every part of the screen
  DB.memo = new Map();
  try { if (UI.route !== 'books') renderTabs(); refreshList(); } finally { DB.memo = null; UI._noRowIn = false; } // refreshList draws the tabs itself
  const w = $('#tw'); if (w) tabAnim(w, dir);
}
// kind switch animation: level 2 fades, level 3 slides in from the side of the tab; level 1 none
function tabAnim(w, dir) {
  const lv = animLevel(); if (lv < 3 || !w.animate) return; // level 2: the list is swapped at once (a fade from nothing showed an empty frame); level 3 shifts a little and fades in, without ever going blank
  // Web Animations: no class toggling and no forced reflow to restart it
  w.animate([{ opacity: .55, transform: `translateX(${dir < 0 ? -12 : 12}px)` }, { opacity: 1, transform: 'none' }],
    { duration: 260, easing: 'cubic-bezier(.16,1,.3,1)' });
}
// matches per tab (all records of a kind, or only those that match the search text)
function tabCounts() {
  const toks = norm(UI.q).split(' ').filter(Boolean), out = {};
  if (!toks.length) {
    const kept = DB.memo && DB.memo.get('tabs'); if (kept) return kept;
    for (const r of DB.records) if (isLive(r)) out[tyOf(r)] = (out[tyOf(r)] || 0) + 1;
    if (DB.memo) DB.memo.set('tabs', out); return out;
  }
  if (UI._tbKey === DB.rev + '|' + UI.q) return UI._tb;
  for (const r of DB.records) { if (!isLive(r)) continue; const sk = searchKey(r); if (toks.every(x => sk.includes(x))) out[tyOf(r)] = (out[tyOf(r)] || 0) + 1; }
  UI._tbKey = DB.rev + '|' + UI.q; UI._tb = out; return out;
}
function renderTabs() {
  const el = $('#vtabs'); if (!el) return; if (UI.vr) UI.vr.geo = null;
  const l = tabList();
  if (l.length < 2) { el.className = 'vtabs hidden'; el.innerHTML = ''; return; }
  const n = tabCounts(), hasQ = !!norm(UI.q).trim();
  let hint = '';
  if (hasQ && !n[UI.tab]) { const o = l.find(x => x !== UI.tab && n[x]); if (o !== undefined) hint = `<button class="vhint" data-ty="${o}" type="button">${esc(t('found_in', { n: n[o], tab: tabName(o) }))}</button>`; }
  el.className = 'vtabs';
  el.innerHTML = `<div class="vtrow colstabs">${l.map(ty => `<button class="vtab${ty === UI.tab ? ' on' : ''}" data-ty="${ty}" type="button"><span class="vl">${esc(tabName(ty))}</span><b class="vn">${fmtInt(n[ty] || 0)}</b></button>`).join('')}</div>${hint}`;
  $$('[data-ty]', el).forEach(b => b.onclick = () => switchTab(b.dataset.ty, { top: false }));
  { const row = el.querySelector('.vtrow'), on = row && row.querySelector('.vtab.on'); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2); } // a narrow screen: the row scrolls, keep the open tab in view
}
function computeList() {
  const cf = UI.colf || {};
  ensureFilter();
  const base = `${UI.tab}|${UI.filter}|${UI.sort ? UI.sort.key + UI.sort.dir : ''}|${Object.keys(cf).map(k => k + ':' + cf[k].join('\u0001')).join('|')}`; // everything except the revision and the query text
  const key = `${DB.rev}|${UI.q}|${base}`;
  if (UI.listKey === key) return UI.list;
  const nq = norm(UI.q), toks = nq.split(' ').filter(Boolean);
  const S = UI._srch; let l;
  if (toks.length && S && S.rev === DB.rev && S.base === base && S.nq && nq.startsWith(S.nq) && S.list) l = S.list.slice(); // typing one more letter: narrow the previous result instead of scanning all records
  else l = DB.records.filter(r => isLive(r) && tyOf(r) === UI.tab);
  { const sig = base + '|' + UI.q; if (UI._selSig !== sig) { const sameTab = UI._selSigTab === UI.tab; UI._selSig = sig; UI._selSigTab = UI.tab; if (UI.sel.size && sameTab) UI.sel.clear(); } } // the search / filter changed inside a tab: hidden records must not stay selected; opening another kind tab keeps the selection (it is shared by all kinds)
  if (UI.filter === 'scanned') l = l.filter(r => r.scanned); else if (UI.filter === 'not') l = l.filter(r => !r.scanned);
  else if (UI.filter === 'pin') l = l.filter(r => r.pin);
  else if (UI.filter === 'rest') l = l.filter(r => r.restored); else if (UI.filter === 'notrest') l = l.filter(r => !r.restored);
  else if (UI.filter === 'recent') { const lim = Date.now() - 3 * 86400000; l = l.filter(r => (r.ts || 0) >= lim || (r.created || 0) >= lim); }
  if (toks.length) l = l.filter(r => { const s = searchKey(r); return toks.every(x => s.includes(x)); });
  for (const k of Object.keys(cf)) { const c = colDef(k); if (!c) continue; const set = new Set(cf[k]); l = l.filter(r => set.has(cellVal(c, r))); }
  if (UI.sort && colDef(UI.sort.key)) {
    const c = colDef(UI.sort.key), d = UI.sort.dir;
    const ks = new Map(l.map(r => [r, sortKeyOf(c, r)]));
    l.sort((a, b) => { const x = ks.get(a), y = ks.get(b); if (x === null && y === null) return a.id - b.id; if (x === null) return 1; if (y === null) return -1; return (x < y ? -d : x > y ? d : 0) || (a.id - b.id); });
  } else l.sort((a, b) => a.id - b.id);
  UI.list = l; UI.listKey = key; UI._srch = toks.length ? { rev: DB.rev, base, nq, list: l } : null; return l;
}
function viewBooks(main) {
  main.classList.remove('hdrhide');
  main.innerHTML = `<div class="toolbar"><div class="trow">
    <button class="ib tbmenu" id="mbMenu" aria-label="${esc(t('menu_btn'))}">${IC.menu}</button>
    <div class="search">${IC.search}<input id="q" type="search" placeholder="${esc(t('search_ph'))}" value="${esc(UI.q)}" autocomplete="off"><span class="fchip hidden" id="fchip"><button id="fchipB" type="button"></button><button id="fchipX" type="button" aria-label="${esc(t('flt_reset'))}">${IC.close}</button></span></div>
    <button class="ib tbbtn" id="tbRec" aria-label="${esc(t('f_recent'))}">${IC.recent}</button><button class="sbtn pri tbadd" id="tbAdd">${IC.plus.replace('width="26" height="26"', 'width="18" height="18"')}${esc(t('btn_new'))}</button><button class="ib tbbtn tbpin hidden" id="tbPin" aria-label="${esc(t('f_pinned'))}">${IC.lamp(22)}</button></div>
    <div class="tiles" id="chips"></div></div>
  <div class="vtabs hidden" id="vtabs"></div><div id="banner"></div><div class="counter hidden" id="counter"></div>
  <div class="selbar hidden" id="selbar"></div>
  <div class="tablewrap" id="tw"><div class="th" id="th"></div><div id="rows"></div></div>
  <div class="srail" id="srail"><div class="sbub" id="sbub"></div><div class="sthumb" id="sthumb"></div></div>
  <button class="jmpbtn hidden" id="jmpbtn" aria-label="${esc(t('go_top'))}">${IC.up}</button>
  <button class="fab" id="fab" aria-label="${esc(t('btn_new'))}">${IC.plus}</button>`;
  bindMobBar();
  const q = $('#q');
  let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { UI.q = q.value; refreshList(); renderTabs(); const w = $('#tw'); if (w) w.scrollTop = 0; }, 120); };
  $('#fab').onclick = () => addRecord(); { const ta = $('#tbAdd'); if (ta) ta.onclick = () => addRecord(); }
  ensureTab(); renderTabs(); renderChips();
  $('#tbRec').onclick = () => { UI.filter = UI.filter === 'recent' ? 'all' : 'recent'; renderChips(); refreshList(); const w = $('#tw'); if (w) w.scrollTop = 0; };
  $('#tbPin').onclick = () => { UI.filter = UI.filter === 'pin' ? 'all' : 'pin'; renderChips(); refreshList(); const w = $('#tw'); if (w) w.scrollTop = 0; };
  $('#fchipX').onclick = () => { UI.colf = {}; renderChips(); refreshList(); };
  $('#fchipB').onclick = () => colFilterList();
  $('#tw').addEventListener('scroll', onListScroll, { passive: true }); bindResize(); bindRail();
  const rows = $('#rows');
  rows.addEventListener('click', onRowClick);
  let lp = null, lpFired = false, lx = 0, ly = 0;
  const scrolledJustNow = () => Date.now() - (UI.lastScroll || 0) < 200;
  const cancelLp = () => { clearTimeout(lp); lp = null; };
  // a touch that only stops a fling, or a finger that slides / scrolls, is never a long press
  rows.addEventListener('touchstart', e => {
    const tr = e.target.closest('.tr'); cancelLp(); if (!tr || scrolledJustNow()) return;
    lpFired = false; const tc = e.touches[0]; lx = tc.clientX; ly = tc.clientY;
    lp = setTimeout(() => { lp = null; if (scrolledJustNow()) return; lpFired = true; if (navigator.vibrate) navigator.vibrate(20); enterSelMode(tr.dataset.u); }, 480);
  }, { passive: true });
  rows.addEventListener('touchend', e => { cancelLp(); if (lpFired) { e.preventDefault(); } });
  rows.addEventListener('touchmove', e => { const tc = e.touches[0]; if (tc && (Math.abs(tc.clientX - lx) > 8 || Math.abs(tc.clientY - ly) > 8)) cancelLp(); }, { passive: true });
  rows.addEventListener('touchcancel', cancelLp, { passive: true });
  $('#tw').addEventListener('scroll', cancelLp, { passive: true });
  rows.addEventListener('contextmenu', e => { if (e.target.closest('.tr')) e.preventDefault(); });
  // wide screens: the card overlays the list; a click on empty list space closes it (rows open their own card)
  $('#tw').addEventListener('click', e => { if (UI.card && isWide() && !e.target.closest('.tr,.th')) closeCard(false); });
  const place = () => { const y = UI.pendingScroll; UI.pendingScroll = 0; if (y) { const w = $('#tw'); if (w) { w.scrollTop = y; renderWindow(true); } } };
  if (UI.firstPaint) { UI.firstPaint = false; requestAnimationFrame(() => setTimeout(() => { if ($('#rows')) { refreshList(); place(); } }, 0)); } else { refreshList(); place(); }
}
function tileCounts() {
  const hasQ = norm(UI.q).trim() || Object.keys(UI.colf || {}).length;
  if (!hasQ) { const c = counts(UI.tab); return { all: c.total, scanned: c.scanned, not: c.total - c.scanned, rest: c.rest, notrest: c.total - c.rest }; }
  const key = `${DB.rev}|${UI.tab}|${UI.q}|${Object.keys(UI.colf).map(k => k + ':' + UI.colf[k].join('\u0001')).join('|')}`;
  if (UI._tcKey === key) return UI._tc;
  const toks = norm(UI.q).split(' ').filter(Boolean), cf = UI.colf || {}, cks = Object.keys(cf).map(k => [colDef(k), new Set(cf[k])]).filter(x => x[0]);
  const o = { all: 0, scanned: 0, not: 0, rest: 0, notrest: 0 };
  for (const r of DB.records) {
    if (!isLive(r) || tyOf(r) !== UI.tab) continue;
    if (toks.length) { const sk = searchKey(r); if (!toks.every(x => sk.includes(x))) continue; }
    if (cks.length && !cks.every(([c, set]) => set.has(cellVal(c, r)))) continue;
    o.all++; if (r.scanned) o.scanned++; else o.not++; if (r.restored) o.rest++; else o.notrest++;
  }
  UI._tcKey = key; UI._tc = o; return o;
}
const scanUiOn = () => colOn('scanned', UI.tab);
const restUiOn = () => colOn('restored', UI.tab);
function renderChips() {
  const c = $('#chips'); if (!c) return;
  const rf = restUiOn(), sc = scanUiOn(), n = tileCounts();
  const T = (k, lab) => `<button class="ftile ${UI.filter === k ? 'on' : ''}" data-f="${k}"><b class="tn">${fmtInt(n[k])}</b><span class="tl">${esc(lab)}</span></button>`;
  c.className = 'tiles' + (rf ? ' two' : '') + (!sc && !rf ? ' one' : '');
  c.innerHTML = `<div class="trw">${T('all', t('f_all'))}${sc ? T('scanned', t('f_scanned')) + T('not', t('f_notscanned')) : ''}</div>` + (rf ? `<div class="trw r2">${T('rest', t('f_rest'))}${T('notrest', t('f_notrest'))}</div>` : '');
  $$('.ftile', c).forEach(b => b.onclick = () => { UI.filter = b.dataset.f; renderChips(); refreshList(); const w = $('#tw'); if (w) w.scrollTop = 0; });
  const nf = Object.keys(UI.colf || {}).length, fc = $('#fchip');
  if (fc) { fc.classList.toggle('hidden', !nf); $('#fchipB').innerHTML = IC.funnel + '<b>' + nf + '</b>'; }
  const rec = $('#tbRec'), pn = $('#tbPin'), hasPin = UI.filter === 'pin' || (UI._pinRev === DB.rev + UI.tab ? UI._pinAny : (UI._pinRev = DB.rev + UI.tab, UI._pinAny = DB.records.some(r => r.pin && isLive(r) && tyOf(r) === UI.tab)));
  if (rec) rec.classList.toggle('on', UI.filter === 'recent');
  if (pn) { pn.classList.toggle('hidden', !hasPin); pn.classList.toggle('on', UI.filter === 'pin'); }
}
function rowHtml(r, cols, tpl) {
  const sel = UI.sel.has(r.uuid);
  const SL = stickyLefts(cols);
  const cb = (isWide() || UI.selMode) ? `<span class="cbc${stk(SL, 'cb')}" data-cb="1"><b class="cb ${sel ? 'on' : ''}">${sel ? IC.ok(14, 'currentColor') : ''}</b></span>` : '';
  const cells = cols.map(c => {
    if (c.kind === 'id') return `<span class="idc${stk(SL, 'id')}"><i>${r.id}</i></span>`;
    if (c.kind === 'check') return `<span class="mid${stk(SL, c.key)}">${r[c.key] ? IC.ok(20) : IC.off(20)}</span>`;
    if (c.kind === 'number') return `<span class="num${stk(SL, c.key)}"><i>${esc(cellText(c, r))}</i></span>`;
    return `<span class="${(c.key === 'inv' ? 'inv' : 'tx') + stk(SL, c.key)}"><i>${esc(cellText(c, r))}</i></span>`;
  }).join('');
  const cur = UI.card && UI.card.uuid === r.uuid ? ' cur' : '';
  return `<div class="tr${sel ? ' sel' : ''}${cur}${r.pin ? ' pin' : ''}${UI.hlU === r.uuid ? ' hl' : ''}" data-u="${r.uuid}">${cb}${cells}</div>`;
}
function renderHead(cols, tpl) {
  const th = $('#th'); if (!th) return;
  const showCb = isWide() || UI.selMode;
  const SL = stickyLefts(cols);
  th.innerHTML = (showCb ? `<span class="${stk(SL, 'cb').slice(1)}"></span>` : '') + cols.map(c => `<span data-k="${c.key}" class="${UI.sort && UI.sort.key === c.key ? 'srt ' : ''}${c.kind === 'number' ? 'num' : c.kind === 'check' ? 'mid' : ''}${UI.colf && UI.colf[c.key] ? ' flt' : ''}${stk(SL, stkKey(c))}"><i>${esc(colName(c))}${UI.sort && UI.sort.key === c.key ? (UI.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</i><u class="rz" data-k="${c.key}"></u></span>`).join('');
}
function bindResize() {
  const th = $('#th'); if (!th) return;
  th.addEventListener('pointerdown', e => {
    const h = e.target.closest('.rz'); if (!h) return;
    e.preventDefault(); e.stopPropagation();
    const cols = tableCols(); const c = cols.find(x => x.key === h.dataset.k); if (!c) return;
    const w0 = colW(c), x0 = e.clientX; h.setPointerCapture(e.pointerId); h.classList.add('on');
    const mv = ev => { setColW(c, w0 + ev.clientX - x0); applyLayout(cols); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); h.classList.remove('on'); saveHeader(); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  th.addEventListener('click', e => { if (e.target.closest('.rz')) { e.stopPropagation(); return; } const sp = e.target.closest('#th>span[data-k]'); if (sp) colMenu(sp.dataset.k); });
}
// ---- virtualised list: only the rows near the viewport exist in the DOM (fixed row height) ----
const VBUF0 = 5, VBUFMAX = 72; // rows kept above / below the viewport (grows with the scroll speed: a fast fling must not outrun the drawn rows); the window is rebuilt only when the view gets within VMARGIN rows of its edge
let VBUF = VBUF0, VMARGIN = 2;
function setBuf(rowsPerFrame) { VBUF = Math.max(VBUF0, Math.min(VBUFMAX, VBUF0 + Math.ceil(rowsPerFrame * 6))); VMARGIN = Math.max(2, Math.round(VBUF / 3)); }
UI.sort = null; UI.colf = {};
UI.vr = { rh: 66, from: -1, to: -1, cols: null, raf: 0 };
// row height = font size x --row-em (4.1 on phones: two-line titles, big touch rows; denser on the Windows app)
let RH_KEY = '', RH_VAL = 0;
let VW = window.innerWidth, VH = window.innerHeight; window.addEventListener('resize', () => { VW = window.innerWidth; VH = window.innerHeight; }); // cached: reading them after a DOM write forces a reflow
function rowHeightPx() { // cached: reading computed style on every list refresh forced a full style recalculation
  const de = document.documentElement, key = (de.dataset.font || '') + '|' + (VW >= 900 ? 1 : 0) + '|' + (VH < 520 ? 1 : 0) + '|' + (de.classList.contains('pc') ? 1 : 0);
  if (key === RH_KEY && RH_VAL) return RH_VAL;
  const cs = getComputedStyle(de); RH_VAL = Math.round(parseFloat(cs.fontSize) * (parseFloat(cs.getPropertyValue('--row-em')) || 4.1)); RH_KEY = key; return RH_VAL;
}
function renderWindow(force) {
  const rows = $('#rows'), tw = $('#tw'); const list = UI.list; if (!rows || !tw || !list || !list.length) return;
  const v = UI.vr, rh = v.rh, n = list.length;
  // geometry is measured once and reused while scrolling (no layout read per frame); anything that can change it drops the cache
  let g = v.geo; if (!g) g = v.geo = { rt: rows.getBoundingClientRect().top - tw.getBoundingClientRect().top + tw.scrollTop, h: tw.clientHeight || 600 };
  const rowsTop = g.rt;
  let st0; if (v.pre != null && force === true) st0 = Math.max(0, Math.min(v.pre, rowsTop + n * rh - g.h)); else st0 = tw.scrollTop;
  v.pre = null;
  const top = Math.max(0, st0 - rowsTop), h = g.h;
  const vis0 = Math.floor(top / rh), vis1 = Math.min(n, Math.ceil((top + h) / rh));
  const mg = force === 'idle' ? Math.max(VMARGIN, VBUF0 - 6) : VMARGIN; // after a fling stops, top the window up on the side that is running low
  if (force !== true && v.from >= 0 && (vis0 >= v.from + mg || v.from === 0) && (vis1 <= v.to - mg || v.to === n)) return;
  const from = Math.max(0, Math.min(n - 1, vis0 - VBUF)), to = Math.min(n, vis1 + VBUF);
  const of = v.from, ot = v.to;
  rows.style.paddingTop = from * rh + 'px'; rows.style.paddingBottom = (n - to) * rh + 'px';
  if (force !== true && of >= 0 && v.list === list && v.cols === v.shown && from < ot && to > of && rows.children.length === ot - of) {
    // scrolled a little: keep the rows that are still in the window, drop the ones that left, add only the new ones
    const keepFrom = Math.max(of, from), keepTo = Math.min(ot, to);
    for (let i = of; i < keepFrom; i++) rows.removeChild(rows.firstChild);
    for (let i = keepTo; i < ot; i++) rows.removeChild(rows.lastChild);
    if (from < keepFrom) rows.insertAdjacentHTML('afterbegin', list.slice(from, keepFrom).map(r => rowHtml(r, v.cols, '')).join(''));
    if (to > keepTo) rows.insertAdjacentHTML('beforeend', list.slice(keepTo, to).map(r => rowHtml(r, v.cols, '')).join(''));
  } else rows.innerHTML = list.slice(from, to).map(r => rowHtml(r, v.cols, '')).join('');
  v.from = from; v.to = to; v.list = list; v.shown = v.cols;
}
const LAND_SHORT = '(max-height:520px),(max-height:660px) and (max-width:899px)';
function onListScroll() {
  const v = UI.vr; if (v.raf || v.drag) return; // while the slider is held it draws the rows itself
  v.raf = requestAnimationFrame(now => {
    const tw0 = $('#tw');
    if (tw0) {
      const dt = Math.max(1, now - (v.lastT || now - 16)), dy = Math.abs(tw0.scrollTop - (v.lastTop || 0));
      if (v.lastT && dt < 250) {
        setBuf((dy / dt) * 16 / (v.rh || 60));
        // device that cannot keep ~30 fps while scrolling: simplify the glow/shadows (animations stay)
        if (dt > 34) { v.slowN = (v.slowN || 0) + 1; if (v.slowN >= 6 && !document.documentElement.classList.contains('slow')) document.documentElement.classList.add('slow'); } else v.slowN = Math.max(0, (v.slowN || 0) - 1);
      }
      v.lastT = now; v.lastTop = tw0.scrollTop; v.slowN = v.slowN || 0;
      if (animLevel() >= 2) { // the + button steps aside while scrolling down, comes back when scrolling up or after a pause
        const f = $('.fab'), st = tw0.scrollTop, d = st - (v.fabTop || 0);
        if (f && Math.abs(d) > 10) { f.classList.toggle('fabhide', d > 0 && st > 160); v.fabTop = st; }
      }
      clearTimeout(v.idleT); v.idleT = setTimeout(() => { v.lastT = 0; setBuf(0); if ($('#rows')) renderWindow('idle'); }, 140);
      clearTimeout(v.fabT); v.fabT = setTimeout(() => { const fb = $('.fab'); if (fb) fb.classList.remove('fabhide'); }, 1000);
    }
    v.raf = 0;
    const tw = $('#tw');
    renderWindow(false); updateRail(); jmpScroll();
  });
}
// ---- right-hand scroll slider (touch screens): thin at rest, fat + bubble "№ N" while held; one round jump button ----
const railOn = () => matchMedia('(pointer:coarse)').matches;
const RAIL_TH = 52;
function updateRail() { // layout reads wait for the frame: after a list rewrite they would force a full reflow in the middle of the task
  if (UI._railRaf) return;
  UI._railRaf = requestAnimationFrame(() => { UI._railRaf = 0; updateRailNow(); });
}
// the bubble shows the inventory number of the row under the thumb (empty when that record has none); the list stays ordered by ID
function setRailBub(bub, idx) {
  const l = UI.list || [], r = l[Math.max(0, Math.min(l.length - 1, idx))], txt = r && r.inv ? String(r.inv).replace(/\s+/g, ' ').trim() : '';
  if (bub.textContent !== txt) bub.textContent = txt; bub.classList.toggle('empty', !txt);
}
function updateRailNow() {
  const tw = $('#tw'), r = $('#srail'), th = $('#sthumb'); if (!tw || !r) return;
  const max = tw.scrollHeight - tw.clientHeight;
  const show = railOn() && max > tw.clientHeight * 1.5;
  r.style.display = show ? 'block' : 'none'; if (!show) return;
  const fb = $('.fab'), fabH = fb && window.innerWidth < 900 && !fb.classList.contains('hidden') ? 84 : 0; // the track stops above the + button
  const hh = ($('#th') || {}).offsetHeight || 38, rh = tw.clientHeight - hh - fabH;
  r.style.top = (tw.offsetTop + hh) + 'px'; r.style.height = rh + 'px';
  const k = Math.max(0, Math.min(1, tw.scrollTop / max));
  th.style.height = RAIL_TH + 'px'; th.style.transform = `translateY(${k * (rh - RAIL_TH)}px)`;
  const bub = $('#sbub'); if (bub) bub.style.transform = `translateY(${k * (rh - RAIL_TH) + RAIL_TH / 2 - 17}px)`;
  if (r.classList.contains('on') && bub) { const n = UI.list.length; setRailBub(bub, Math.round(k * Math.max(0, n - 1))); }
}
function bindRail() {
  const tw = $('#tw'), r = $('#srail'); if (!tw || !r) return;
  let ty = null, raf = 0, lastI = -1;
  // pointer events can arrive faster than frames: remember the last position and draw once per frame, with a small row buffer (the window is rebuilt on every jump anyway)
  // while the slider is held only the thumb and the "No. N" bubble move every frame (transforms, no layout reads); the rows catch up ~10 times a second
  let rb0 = null, maxS = 0, nextR = 0, lastK = null, tTrail = 0;
  const frame = () => {
    raf = 0; if (ty === null) return;
    if (!rb0) { rb0 = r.getBoundingClientRect(); maxS = tw.scrollHeight - tw.clientHeight; }
    const k = Math.max(0, Math.min(1, (ty - rb0.top - RAIL_TH / 2) / (rb0.height - RAIL_TH))); lastK = k;
    const n = (UI.list || []).length, i = Math.round(k * Math.max(0, n - 1)), y = k * (rb0.height - RAIL_TH);
    const th = $('#sthumb'), bub = $('#sbub');
    if (th) th.style.transform = `translateY(${y}px)`;
    if (bub) { bub.style.transform = `translateY(${y + RAIL_TH / 2 - 17}px)`; if (i !== lastI) setRailBub(bub, i); }
    const now = performance.now();
    if (i === lastI) return;
    if (now < nextR) { clearTimeout(tTrail); tTrail = setTimeout(() => { if (ty !== null && !raf) raf = requestAnimationFrame(frame); }, nextR - now); return; }
    lastI = i;
    tw.scrollTop = k * maxS; renderWindow(false);
    nextR = now + Math.max(80, (performance.now() - now) * 1.5);
  };
  let upT = [];
  const go = e => { ty = e.clientY; if (!raf) raf = requestAnimationFrame(frame); };
  // the slider wakes up only when the finger really moves along it (vertically): a swipe from the screen edge (system "back" gesture) must not move the list
  let pd = null; const EDGE = 24;
  const begin = e => { try { r.setPointerCapture(e.pointerId); } catch (_) { } r.classList.add('on'); UI.vr.drag = true; lastI = -1; rb0 = null; nextR = 0; VBUF = 2; VMARGIN = 1; go(e); };
  r.addEventListener('pointerdown', e => { e.preventDefault(); pd = { id: e.pointerId, x: e.clientX, y: e.clientY, edge: e.pointerType === 'touch' && e.clientX > window.innerWidth - EDGE }; });
  r.addEventListener('pointermove', e => {
    if (r.classList.contains('on')) { go(e); return; }
    if (!pd || pd.id !== e.pointerId) return;
    const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
    if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx) * 1.5) { pd = null; begin(e); }
    else if (Math.abs(dx) > 10) pd = null; // sideways swipe: not for the slider
  });
  const tapJump = p => { // a short tap on the track (not at the very screen edge) still jumps there
    const rb = r.getBoundingClientRect(), mx = tw.scrollHeight - tw.clientHeight;
    tw.scrollTop = Math.max(0, Math.min(1, (p.y - rb.top - RAIL_TH / 2) / (rb.height - RAIL_TH))) * mx; renderWindow(false); updateRail();
  };
  const up = () => {
    clearTimeout(tTrail); if (ty !== null && lastK !== null) { tw.scrollTop = lastK * maxS; renderWindow(false); }
    r.classList.remove('on'); ty = null; if (raf) { cancelAnimationFrame(raf); raf = 0; } UI.vr.drag = false; rb0 = null; updateRail();
    // top the row window up in small steps instead of one big rebuild (one 180 ms frame on a weak phone)
    upT.forEach(clearTimeout); upT = [6, 8].map((n, i) => setTimeout(() => { if (UI.vr.drag) return; VBUF = n; VMARGIN = Math.max(1, Math.round(n / 3)); renderWindow('idle'); }, 120 + i * 140));
  };
  r.addEventListener('pointerup', e => { if (!r.classList.contains('on')) { const p = pd; pd = null; if (p && !p.edge && p.id === e.pointerId) tapJump(p); return; } up(); });
  r.addEventListener('pointercancel', () => { pd = null; if (r.classList.contains('on')) up(); });
  const jb = $('#jmpbtn');
  if (jb) jb.onclick = () => { const mx = tw.scrollHeight - tw.clientHeight; tw.scrollTop = jb.dataset.dir === 'up' ? 0 : mx; jb.classList.remove('on'); };
  window.addEventListener('resize', updateRail);
  { const drop = () => { if (UI.vr) UI.vr.geo = null; }; window.addEventListener('resize', drop); if (window.visualViewport) window.visualViewport.addEventListener('resize', drop); window.addEventListener('orientationchange', drop); }
  window.addEventListener('resize', () => { const tw = $('#tw'); if (tw && UI.route === 'books') { applyLayout(tableCols()); } });
}
// the jump button: scrolling down shows ↑ (to the start), scrolling up shows ↓ (to the end); gone after ~2 s idle and at the ends of the list
const JM = { last: 0, dir: 0, t: 0 };
function jmpScroll() {
  const tw = $('#tw'), b = $('#jmpbtn'); if (!tw || !b) return;
  const st = tw.scrollTop, mx = tw.scrollHeight - tw.clientHeight, h = tw.clientHeight, d = st - JM.last;
  if (Math.abs(d) > 4) { JM.dir = d > 0 ? 1 : -1; JM.last = st; }
  const long = mx > h * 1.5;
  const show = long && ((JM.dir > 0 && st > h * 0.7) || (JM.dir < 0 && st < mx - h * 0.7));
  if (b.dataset.dir !== (JM.dir > 0 ? 'up' : 'down')) { b.dataset.dir = JM.dir > 0 ? 'up' : 'down'; b.innerHTML = JM.dir > 0 ? IC.up : IC.down; b.setAttribute('aria-label', t(JM.dir > 0 ? 'go_top' : 'go_end')); }
  b.classList.remove('hidden'); b.classList.toggle('on', show);
  clearTimeout(JM.t); if (show) JM.t = setTimeout(() => b.classList.remove('on'), 2000);
}
function jmpUpdate() { const b = $('#jmpbtn'), tw = $('#tw'); if (!b || !tw || !b.classList.contains('on')) return; if (tw.scrollHeight - tw.clientHeight < tw.clientHeight * 1.5) b.classList.remove('on'); }

// ---- column header menu: sort, filter, auto width, hide ----
function setSort(key, dir) { UI.sort = dir ? { key, dir } : null; H.sortBy = H.sortBy || {}; H.sortBy[UI.tab || ''] = UI.sort ? { ...UI.sort } : null; saveHeader(); refreshList(); } // the chosen order is a setting of THIS device (not synced)
function autoFit(c) {
  const cv = document.createElement('canvas').getContext('2d'); const fs = parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.9;
  cv.font = `${fs}px ${getComputedStyle(document.body).fontFamily}`; let mx = cv.measureText(colName(c)).width + 24;
  const recs = UI.list || []; const step = Math.max(1, Math.floor(recs.length / 3000));
  for (let i = 0; i < recs.length; i += step) { const w = cv.measureText(cellVal(c, recs[i])).width; if (w > mx) mx = w; }
  setColW(c, Math.min(420, mx + 20)); applyLayout(tableCols()); saveHeader();
}
async function colMenu(key) {
  const c = colDef(key); if (!c) return;
  const sorted = UI.sort && UI.sort.key === key ? UI.sort.dir : 0, filt = !!(UI.colf && UI.colf[key]);
  const items = [['asc', t('m_sort_asc'), sorted === 1], ['desc', t('m_sort_desc'), sorted === -1]];
  if (UI.sort) items.push(['sort0', t('m_sort_off')]);
  if (c.kind !== 'id') items.push(['filter', t('m_filter'), filt]); if (filt) items.push(['filter0', t('m_filter_off')]);
  items.push(['fit', t('m_fit')]);
  if (c.kind !== 'id' && !(builtinOf(c.key) || {}).noHide) items.push(['hide', t('m_hide')]);
  const html = `<div class="group" style="margin:0">${items.map(([k, l, on]) => `<button class="setrow" data-go="${k}"><span class="tt">${esc(l)}</span>${on ? `<span class="chev" style="color:var(--accent)">${IC.ok(18)}</span>` : ''}</button>`).join('')}</div>`;
  const p = ask({ title: colName(c), html, buttons: [{ label: t('close'), v: null, cls: 'b2' }] });
  setTimeout(() => $$('.mb [data-go]').forEach(b => b.onclick = () => {
    const mb = b.closest('.mb'); const k = b.dataset.go; mb.querySelector('.btn').click();
    setTimeout(async () => {
      if (k === 'asc') setSort(key, 1); else if (k === 'desc') setSort(key, -1); else if (k === 'sort0') setSort(key, 0);
      else if (k === 'filter') await colFilterDlg(c); else if (k === 'filter0') { delete UI.colf[key]; renderChips(); refreshList(); }
      else if (k === 'fit') autoFit(c);
      else if (k === 'hide') { c.hidden = true; c.mts = Date.now(); colStamp(); scheduleSave(); refreshList(); }
    }, 30);
  }), 20);
  await p;
}
async function colFilterDlg(c) {
  const counts = new Map(); for (const r of DB.records) if (isLive(r)) { const v = cellVal(c, r); counts.set(v, (counts.get(v) || 0) + 1); }
  const lab = v => v === '' ? t('empty_val') : (c.kind === 'check' ? (v ? t('yes_label') : t('no_label')) : v);
  const all = [...counts.keys()].sort((a, b) => a === '' ? 1 : b === '' ? -1 : norm(a) < norm(b) ? -1 : norm(a) > norm(b) ? 1 : 0);
  const sel = new Set(UI.colf[c.key] || all); let q = '';
  const res = await ask({
    title: t('f_title', { x: colName(c) }),
    html: `<input class="inp" id="fq" placeholder="${esc(t('f_search'))}" autocomplete="off"><div style="display:flex;gap:8px;margin:8px 0"><button class="sbtn" id="fAll">${t('f_all')}</button><button class="sbtn" id="fNone">${t('f_none')}</button><span class="ss" id="fInfo" style="margin-left:auto;align-self:center"></span></div><div id="fl" style="max-height:42vh;overflow:auto"></div>`,
    onMount: m => {
      const draw = () => {
        const nq = norm(q); const vis = all.filter(v => !nq || norm(lab(v)).includes(nq)); const show = vis.slice(0, 300);
        $('#fl', m).innerHTML = show.map(v => `<label class="setrow" style="padding:8px 4px"><input type="checkbox" data-v="${esc(v)}" ${sel.has(v) ? 'checked' : ''} style="margin-right:10px"><span class="tt">${esc(lab(v))}</span><span class="ss">${counts.get(v)}</span></label>`).join('') + (vis.length > show.length ? `<div class="ss" style="padding:8px">${t('loading_more', { a: show.length, b: vis.length })}</div>` : '');
        $('#fInfo', m).textContent = `${sel.size} / ${all.length}`;
        $$('#fl input', m).forEach(i => i.onchange = () => { if (i.checked) sel.add(i.dataset.v); else sel.delete(i.dataset.v); $('#fInfo', m).textContent = `${sel.size} / ${all.length}`; });
      };
      $('#fq', m).oninput = e => { q = e.target.value; draw(); };
      $('#fAll', m).onclick = () => { const nq = norm(q); all.filter(v => !nq || norm(lab(v)).includes(nq)).forEach(v => sel.add(v)); draw(); };
      $('#fNone', m).onclick = () => { const nq = norm(q); all.filter(v => !nq || norm(lab(v)).includes(nq)).forEach(v => sel.delete(v)); draw(); };
      draw();
    },
    buttons: [{ label: t('btn_cancel'), v: null }, { label: t('chg_apply'), cls: 'b1', v: true }]
  });
  if (!res) return;
  if (sel.size >= all.length) delete UI.colf[c.key]; else UI.colf[c.key] = [...sel];
  renderChips(); refreshList(); const w = $('#tw'); if (w) w.scrollTop = 0;
}
function refreshList() {
  if (UI.route !== 'books') return;
  warmSearch();
  { // measure the list geometry BEFORE the DOM is rewritten: the layout is still clean, so no forced reflow of the whole table
    const v0 = UI.vr, rw = $('#rows'), tw0 = $('#tw');
    if (v0 && !v0.geo && rw && tw0) v0.geo = { rt: rw.getBoundingClientRect().top - tw0.getBoundingClientRect().top + tw0.scrollTop, h: tw0.clientHeight || 600 };
    if (v0 && tw0) { v0.pre = v0.want != null ? v0.want : tw0.scrollTop; } // scroll position read now, while the layout is clean (renderWindow would flush a stale layout otherwise)
  }
  const wantTop = UI.vr ? UI.vr.want : null; if (UI.vr) UI.vr.want = null;
  const list = computeList(); const cols = tableCols();
  applyLayout(cols); renderHead(cols, ''); UI._lastRev = DB.rev; UI._lastKey = UI.listKey;
  const rows = $('#rows'), tw = $('#tw'); if (!rows) return;
  tw.classList.toggle('nohead', !list.length); // an empty tab has no table header (it would keep the horizontal offset of the previous tab)
  const total = counts(), tc = counts(UI.tab);
  const v = UI.vr; v.cols = cols; v.rh = rowHeightPx(); tw.style.setProperty('--rh', v.rh + 'px');
  if (!list.length) {
    rows.style.paddingTop = rows.style.paddingBottom = '0px'; v.from = v.to = -1; tw.scrollLeft = 0;
    rows.innerHTML = `<div class="empty"><b>${tc.total ? t('list_none') : t('list_empty')}</b>${tc.total ? '' : t('list_empty_sub').replace('{fab}', '<span class="plusc">+</span>')}</div>`;
  } else renderWindow(true);
  { const k = list.length + ':' + (list[0] && list[0].uuid); if (k !== UI._lk) { UI._lk = k; if (!UI._noRowIn) rows.classList.add('listin'); clearTimeout(UI._lkT); UI._lkT = setTimeout(() => rows.classList.remove('listin'), animLevel() >= 3 ? 800 : 320); } }
  renderTabs(); renderCounter(list, total); renderBanner(total); renderSelbar(); updateRail();
  v.geo = null;
  if (wantTop != null) tw.scrollTop = wantTop;
}
function renderCounter(list, total) { // the numbers live on the filter tiles now
  renderChips(); jmpUpdate();
}
function renderBanner(total) {
  const b = $('#banner'); if (!b) return; if (UI.vr) UI.vr.geo = null;
  const un = UI.tab !== '' ? recordsOf('').length : 0;
  const unHtml = un ? `<div class="banner">${IC.warn}<span>${esc(t('untyped_banner', { n: un }))}</span><button class="sbtn" id="unBtn">${esc(t('untyped_set'))}</button></div>` : '';
  if (!total.total) { b.innerHTML = unHtml; if (un) $('#unBtn').onclick = () => switchTab('', { top: true }); return; }
  const d = H.lastBackup ? Math.floor((Date.now() - H.lastBackup) / 86400000) : null;
  if (d !== null && d <= 7) { b.innerHTML = unHtml; if (un) $('#unBtn').onclick = () => switchTab('', { top: true }); return; }
  b.innerHTML = unHtml + `<div class="banner">${IC.warn}<span>${d === null ? t('backup_never') : t('backup_remind', { d, w: noun('day', d) })}</span><button class="sbtn" id="bkBtn">${t('set_backup_btn')}</button></div>`;
  if (un) $('#unBtn').onclick = () => switchTab('', { top: true });
  $('#bkBtn').onclick = async () => { const n = await createBackup(); if (n) toast(t('backup_done', { f: n })); renderBanner(counts()); };
}
// selection
function enterSelMode(uuid) {
  if (!UI.selMode) { UI.selMode = true; if (!UI.selLayer) UI.selLayer = pushLayer({ onBack: () => { UI.selLayer = null; clearSel(true); return true; } }); }
  if (uuid) UI.sel.add(uuid);
  refreshList();
}
function clearSel(fromBack, noRefresh) {
  UI.sel.clear(); UI.selMode = false;
  if (UI.selLayer && !fromBack) { const l = UI.selLayer; UI.selLayer = null; dropLayer(l); } else UI.selLayer = null;
  if (!noRefresh) refreshList();
}
// every record of the open tab (as filtered / searched) is selected: «select all» then works as «clear» for this tab only
function selAllOn() { const l = computeList(); return l.length > 0 && l.every(r => UI.sel.has(r.uuid)); }
function toggleSel(u) {
  if (UI.sel.has(u)) UI.sel.delete(u); else UI.sel.add(u);
  if (!isWide() && UI.sel.size === 0 && UI.selMode) { clearSel(); return; }
  // only the tapped row and the selection bar change: no need to rebuild the whole window of rows
  const row = $('#rows') && $(`#rows .tr[data-u="${CSS.escape(u)}"]`), on = UI.sel.has(u);
  if (!row || !$('.cb', row)) { refreshList(); return; }
  row.classList.toggle('sel', on); const cb = $('.cb', row); cb.classList.toggle('on', on); cb.innerHTML = on ? IC.ok(14, 'currentColor') : '';
  renderSelbar();
}
function onRowClick(e) {
  const tr = e.target.closest('.tr'); if (!tr) return;
  const u = tr.dataset.u;
  if (e.target.closest('[data-cb]') || UI.selMode) return toggleSel(u);
  openCard(u);
}
function renderSelbar() {
  const s = $('#selbar'); if (!s) return; if (UI.vr) UI.vr.geo = null;
  const fab = $('#fab'), on = !!(UI.sel.size || UI.selMode);
  if (fab) fab.classList.toggle('hidden', on);
  if (s.parentElement) s.parentElement.classList.toggle('selmode', on);
  if (!on) { s.classList.add('hidden'); s.innerHTML = ''; return; }
  s.classList.remove('hidden');
  const rs = selRecords(), allPin = rs.length && rs.every(r => r.pin), mixed = new Set(rs.map(tyOf)).size > 1;
  s.innerHTML = `<div class="selhead"><button class="selx" id="sbX" aria-label="${esc(t('close'))}">${IC.close}</button><span class="selcnt">${t('sel_count', { n: UI.sel.size })}</span><button class="selall" id="sbAll">${t(selAllOn() ? 'sel_none' : 'sel_all')} (${fmtInt(computeList().length)})</button></div>
    <div class="selact">${scanUiOn() ? `<button class="sb pri" id="sbMark">${IC.scanI(22)}<span>${esc(t('col_scan'))}</span></button>` : ''}${restUiOn() ? `<button class="sb" id="sbRest">${IC.wrench(22)}<span>${esc(t('col_rest'))}</span></button>` : ''}<button class="sb" id="sbPin">${IC.lamp(22)}<span>${allPin ? t('pin_off') : t('pin_on')}</span></button><button class="sb" id="sbSend">${IC.share(22)}<span>${esc(t('share_send'))}</span></button><button class="sb${mixed ? ' dis' : ''}" id="sbChg">${IC.edit}<span>${esc(t('sel_edit'))}</span></button>${H.repOn !== false ? `<button class="sb" id="sbRep">${IC.report}<span>${esc(t('sel_to_rep'))}</span></button>` : ''}${enabledTypes().length > 1 ? `<button class="sb" id="sbTy">${IC.tag(22)}<span>${esc(t('col_type'))}</span></button>` : ''}<button class="sb del" id="sbDel">${IC.trash}<span>${t('btn_delete')}</span></button></div>`;
  const rb = $('#sbRest'); if (rb) rb.onclick = () => { const r2 = selRecords().filter(r => !r.restored); r2.forEach(r => updateRecord(r, { restored: true })); toast(t('mass_done', { n: r2.length })); clearSel(); };
  $('#sbAll').onclick = () => { const l = computeList(); if (selAllOn()) l.forEach(r => UI.sel.delete(r.uuid)); else l.forEach(r => UI.sel.add(r.uuid)); UI.selMode = true; if (!UI.sel.size && !isWide()) { clearSel(); return; } refreshList(); };
  $('#sbX').onclick = () => clearSel();
  $('#sbSend').onclick = () => { const rs = selRecords(); if (rs.length) shareRecords(rs); };
  $('#sbPin').onclick = () => { const rs = selRecords(), on = !rs.every(r => r.pin); rs.forEach(r => updateRecord(r, { pin: on })); toast(t(on ? 'pin_done' : 'unpin_done', { n: rs.length })); clearSel(); };
  const mb = $('#sbMark'); if (mb) mb.onclick = () => { const rs = selRecords().filter(r => !r.scanned); rs.forEach(r => updateRecord(r, { scanned: true })); toast(t('mass_done', { n: rs.length })); clearSel(); };
  $('#sbDel').onclick = async () => {
    const rs = selRecords(); if (!rs.length) return;
    if (await confirmDlg(t('confirm_del', { n: rs.length }), t('btn_delete'), true)) { trashRecords(rs); toast(t('toast_trashed', { n: rs.length })); clearSel(); }
  };
  $('#sbChg').onclick = () => { if (new Set(selRecords().map(tyOf)).size > 1) { toast(t('chg_mixed'), 3200); return; } massChange(); };
  { const rb2 = $('#sbRep'); if (rb2) rb2.onclick = () => repFromList(selRecords(), () => clearSel()); }
  const ty = $('#sbTy'); if (ty) ty.onclick = () => massChangeType();
}

// share records as plain text through the system share sheet (Telegram, WhatsApp, SMS, mail ...)
const SHARE_MAX = 50;
function shareText(rs) {
  const blk = r => {
    const ty = tyOf(r), l = [];
    l.push((hasInvType(ty) && r.inv ? '№ ' + r.inv + ' · ' : '') + (r.title || ''));
    if (r.author) l.push(t('sh_author') + ': ' + r.author);
    const kl = [t('sh_kind') + ': ' + t('type_' + ty)]; if (r.lang) kl.push(t('sh_lang') + ': ' + r.lang);
    l.push(kl.join(' · '));
    if (r.loc) l.push(t('sh_loc') + ': ' + r.loc);
    return l.join('\n');
  };
  return rs.map(blk).join('\n\n');
}
async function shareRecords(rs) {
  if (!rs.length) return;
  if (rs.length > SHARE_MAX) { toast(t('share_limit', { n: SHARE_MAX }), 3200); return; }
  const text = shareText(rs);
  try {
    if (Native.cap && Native.plugin('Share')) { extBegin && extBegin(); try { await Native.plugin('Share').share({ text, dialogTitle: t('share_one') }); } finally { extEnd && extEnd(); } }
    else if (navigator.share) await navigator.share({ text });
    else if (navigator.clipboard) { await navigator.clipboard.writeText(text); toast(t('share_copied')); }
  } catch (e) { /* cancelled */ }
}
// move the selected records to another kind: the ones that cannot go (inventory number taken / missing) stay and are counted
async function massChangeType() {
  const rs = selRecords(); if (!rs.length) return;
  const cur = new Set(rs.map(tyOf)), opts = enabledTypes().filter(x => !(cur.size === 1 && cur.has(x)));
  if (!opts.length) { toast(t('type_only_one')); return; }
  const to = await ask({ title: t('type_change_bulk', { n: rs.length }), sheet: true, buttons: opts.map(x => ({ label: tabName(x), v: x, cls: 'b1' })) });
  if (!to) return;
  let ok = 0, bad = 0;
  for (const r of rs) {
    if (tyOf(r) === to) continue;
    if (hasInvType(to) && r.inv && findByInv(r.inv, r.uuid, to)) { bad++; continue; }
    updateRecord(r, { type: to, id: maxId(to) + 1 }); ok++;
  }
  syncTypes(); UI._st = null; UI.listKey = ''; clearSel();
  toast(bad ? t('type_bulk_res', { a: ok, b: bad }) : t('type_changed', { tab: tabName(to) }), 4200);
  refreshList();
}
const selRecords = () => [...UI.sel].map(u => byUuid().get(u)).filter(Boolean);
function fieldInputHtml(c, val, id, opt = {}) {
  const v = val ?? '';
  if (c.kind === 'check') {
    const on = !!val;
    const lOn = c.key === 'restored' ? t('rest_card') : (opt.label || colName(c, true)), lOff = c.key === 'restored' ? t('rest_card_off') : lOn;
    return `<button type="button" class="scanrow ${on ? 'on' : 'off'}" id="${id}" data-check="${on ? 1 : 0}"><span class="bx">${on ? IC.ok(16) : ''}</span><span class="lt" data-on="${esc(lOn)}" data-off="${esc(lOff)}">${esc(on ? lOn : lOff)}</span><span class="rt">${on ? IC.ok(22) : IC.off(22)}</span></button>`;
  }
  if (c.kind === 'type') return `<button type="button" class="inp selbtn" id="${id}" value="${esc(v)}"><span>${esc(v ? t('type_' + v) : t('kind_unset'))}</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>`;
  if (c.kind === 'list') return `<select class="inp" id="${id}"><option value="">${esc(t('opt_none'))}</option>${(c.opts || []).concat(v && !(c.opts || []).includes(v) ? [v] : []).map(o => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  // a value that is not a valid ISO date (old import, typed elsewhere) is shown as text: a date input would show it empty and saving would erase it
  if (c.kind === 'date') return v === '' || isIsoDate(v) ? `<input class="inp" id="${id}" type="date" value="${esc(v)}">` : `<input class="inp" id="${id}" autocomplete="off" value="${esc(v)}">`;
  if (c.kind === 'number') return `<input class="inp" id="${id}" inputmode="decimal" autocomplete="off" value="${esc(typeof v === 'number' ? String(v).replace('.', LANG === 'en' ? '.' : ',') : v)}">`;
  return `<input class="inp" id="${id}" autocomplete="off" value="${esc(v)}">`;
}
function bindCheckButtons(root) {
  $$('[data-check]', root).forEach(b => b.onclick = () => {
    const on = b.dataset.check !== '1'; b.dataset.check = on ? 1 : 0;
    b.className = 'scanrow ' + (on ? 'on' : 'off');
    $('.bx', b).innerHTML = on ? IC.ok(16) : ''; $('.rt', b).innerHTML = on ? IC.ok(22) : IC.off(22);
    const lt = $('.lt', b); if (lt) lt.textContent = on ? lt.dataset.on : lt.dataset.off;
    b.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
function readInput(c, root) {
  const el = $('#f_' + c.key, root); if (!el) return undefined;
  if (c.kind === 'check') return el.dataset.check === '1';
  const v = el.value.trim();
  if (c.kind === 'number') { if (v === '') return ''; const n = parseNum(v); return n === null ? v : n; }
  return v;
}
// ext (reports): { recs, cols, done } — the same dialog for the records of the selected report rows
async function massChange(ext) {
  const selTy = ext ? null : tyOf(selRecords()[0] || {});
  const cols = ext ? ext.cols : withType(selTy, () => liveCols().filter(c => c.kind !== 'id'));
  if (ext ? !ext.recs.length : !UI.sel.size) return;
  const opts = cols.map(c => `<option value="${c.key}">${esc(colName(c))}</option>`).join('');
  let cur = cols[0];
  const draw = m => { $('#chgin', m).innerHTML = fieldInputHtml(cur, cur.kind === 'check' ? false : '', 'f_' + cur.key, { label: colName(cur) }); bindCheckButtons(m); };
  const res = await ask({
    title: t('chg_title'), html: `<div class="fld"><div class="lbl">${t('chg_col')}</div><select class="inp" id="chgcol">${opts}</select></div><div class="fld"><div class="lbl">${t('chg_val')}</div><div id="chgin"></div></div>`,
    onMount: m => { draw(m); $('#chgcol', m).onchange = e => { cur = cols.find(c => c.key === e.target.value); draw(m); }; },
    buttons: [{ label: t('btn_cancel'), v: null }, { label: t('chg_apply'), cls: 'b1', v: m => ({ key: cur.key, val: readInput(cur, m) }) }],
  });
  if (!res) return;
  const rs = ext ? ext.recs : selRecords();
  const col = cols.find(c => c.key === res.key);
  const changed = await applyMassValue(rs, col, res.val);
  if (changed === null) return; // cancelled in the "already filled" question: nothing is written, the selection stays
  toast(t('mass_done', { n: changed })); if (ext) ext.done(); else clearSel();
}
// the glue between an old and a new value in "add next to": «Шкаф 1 - Шкаф 2»
const CHG_SEP = ' - ';
const chgParts = v => String(v).split(CHG_SEP).map(x => x.trim().toLowerCase());
// Writes one value into the records. A record whose field is already filled with something else raises ONE question for all of
// them: replace / add next to (text only) / skip. Returns how many records changed, or null when the person cancelled.
async function applyMassValue(rs, col, val) {
  const key = col.key, txt = col.kind === 'text', num = col.kind === 'number';
  const nv = (txt || num) ? String(val == null ? '' : val).trim() : '';
  const has = r => String(r[key] == null ? '' : r[key]).trim();
  // only text / number fields can be "already filled"; clearing a field (empty new value) is never a conflict
  const clash = (txt || num) && nv !== '' ? rs.filter(r => has(r) !== '' && has(r).toLowerCase() !== nv.toLowerCase()) : [];
  let mode = 'rep';
  if (clash.length) {
    const rows = clash.map(r => `<div class="chg-row"><b>${esc(r.inv || r.title || '–')}</b><span>${esc(has(r))}</span></div>`).join('');
    mode = await ask({
      title: t('chg_fill_title'), dismiss: false,
      html: `<p>${esc(t('chg_fill_text', { a: clash.length, n: rs.length, col: colName(col), v: nv }))}</p><div class="chg-list">${rows}</div>`,
      buttons: [{ label: t('btn_cancel'), v: null, cls: 'b2' }, { label: t('chg_skip'), v: 'skip', cls: 'b2' }, ...(txt ? [{ label: t('chg_add'), v: 'add', cls: 'b2' }] : []), { label: t('chg_replace'), v: 'rep', cls: 'b1' }],
    });
    if (!mode) return null;
  }
  let n = 0;
  for (const r of rs) {
    const old = has(r);
    if (old !== '' && old.toLowerCase() === nv.toLowerCase() && (txt || num)) continue; // already exactly that
    if (old !== '' && (txt || num) && nv !== '') {
      if (mode === 'skip') continue;
      if (mode === 'add' && txt) { if (chgParts(old).includes(nv.toLowerCase())) continue; updateRecord(r, { [key]: old + CHG_SEP + nv }); n++; continue; }
    }
    updateRecord(r, { [key]: val }); n++;
  }
  return n;
}

// ---------- card ----------
// card field order is fixed (independent of the table column order)
function cardCols() {
  return withType(UI.card && UI.card.ct || DB.ct, cardColsOf);
}
function cardColsOf() {
  const vis = visibleCols(); const by = {}; for (const c of vis) by[c.key] = c;
  const HEAD = ['id', 'inv', 'title', 'author', 'lang', 'date', 'pages', 'loc'], TAIL = ['scanned', 'restored', 'note', 'comment']; // the kind is changed with its own button, not as a field
  const out = []; for (const k of HEAD) if (by[k]) out.push(by[k]);
  out.push(by.type || { key: 'type', kind: 'type', i18n: 'col_type' }); // the kind field is always on the card: tap it to change the kind
  for (const c of vis) if (!HEAD.includes(c.key) && !TAIL.includes(c.key) && c.key !== 'type') out.push(c);
  for (const k of TAIL) if (by[k]) out.push(by[k]);
  return out;
}
const cardTitleOf = (isNew, type) => t((isNew ? 'card_new' : 'card_title') + (TYPES.includes(type) ? '_' + type : ''));
const kindWord = ty => t('kind_' + (ty || 'none')); // lower-case noun for messages: manuscript / lithograph / book / record
// how a record is named in duplicate messages: its inventory number, or its title when it has none (never the hidden ID)
const recRef = r => (hasInvType(tyOf(r)) && r.inv) ? t('ref_inv', { inv: r.inv }) : (LANG === 'en' ? '“' : '«') + (r.title || t('title_untitled')) + (LANG === 'en' ? '”' : '»');
// "+" on a kind tab opens a new card of that kind at once; the question is only asked on the "no kind" tab (and never with one kind enabled)
async function addRecord() {
  const en = enabledTypes();
  let ty = TYPES.includes(UI.tab) ? UI.tab : (en.length === 1 ? en[0] : null);
  if (!ty) {
    const v = await ask({ title: t('add_what'), sheet: true, buttons: en.map(x => ({ label: t('type_' + x), v: x, cls: 'b1' })) });
    if (!v) return; ty = v;
  }
  openCard(null, undefined, false, ty);
}
function cardDefaults(ty) {
  const live = recordsOf(ty || ''); if (!live.length) return {};
  const last = live.reduce((a, b) => (b.created > a.created ? b : a));
  const vals = {}; const ni = hasInvType(ty) ? nextInv(last.inv) : ''; if (ni) vals.inv = ni;
  if (last.lang) vals.lang = last.lang; if (last.loc) vals.loc = last.loc;
  return vals;
}

// ---------- "storage place" (loc): custom dropdown instead of the native <datalist> ----------
// The Electron datalist popup shows ~20 entries and does not scroll (values like DVD-77 were unreachable).
// Empty field: the 3 most recently used places, newest first. Typing: ALL matching places (same
// normalisation as the main search), virtualised so thousands of values scroll without lag. Free text stays allowed.
// Same dropdown for storage place, language and author. Empty field: place / language show the 3 most recently
// used values (newest first), author shows nothing until the user types.
const COMBO_RECENT = { loc: 3, lang: 3, author: 0 };
const _cIdx = {};
function comboIndex(key) {
  const c = _cIdx[key]; if (c && c.rev === DB.rev) return c;
  const last = new Map(); // value -> latest time a live record with it was created / edited
  for (const r of DB.records) {
    if (!isLive(r)) continue;
    const v = String(r[key] ?? '').trim(); if (!v) continue;
    const at = Math.max(r.ts || 0, r.created || 0);
    if (!(last.get(v) >= at)) last.set(v, at);
  }
  const items = [...last].map(([v, at]) => ({ v, at, n: norm(v) }));
  const recent = items.slice().sort((a, b) => b.at - a.at).slice(0, COMBO_RECENT[key] || 0).map(x => x.v);
  const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); // DVD-9 before DVD-10
  items.sort((a, b) => coll.compare(a.v, b.v));
  return (_cIdx[key] = { rev: DB.rev, items, recent });
}
function comboMatches(key, q) {
  const I = comboIndex(key), toks = norm(q).split(' ').filter(Boolean);
  if (!toks.length) return I.recent;
  const pre = [], rest = []; // values starting with the typed text first, then the other matches
  for (const x of I.items) if (toks.every(k => x.n.includes(k))) (x.n.startsWith(toks[0]) ? pre : rest).push(x.v);
  return pre.concat(rest);
}
const locMatches = q => comboMatches('loc', q); // kept for the tests
function bindCombo(root, key) {
  const inp = $('#f_' + key, root); if (!inp) return;
  const wrap = inp.parentElement; wrap.classList.add('combo');
  const box = document.createElement('div'); box.className = 'combo-list hidden'; box.id = 'f_' + key + '_list'; box.setAttribute('role', 'listbox');
  const sizer = document.createElement('div'); sizer.className = 'combo-sizer'; box.appendChild(sizer); wrap.appendChild(box);
  inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-controls', box.id); inp.setAttribute('aria-expanded', 'false');
  // list[0] is the best / newest match. Opening upward shows it NEAREST to the field (reversed visually).
  let list = [], hi = -1, open = false, R = 44, muted = false, raf = 0, up = false;
  const rowH = () => Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize) * 2.75); // 44px phone, ~38px PC
  const topOf = i => (up ? list.length - 1 - i : i) * R;
  // only the rows in view exist in the DOM
  const render = () => {
    raf = 0; if (!open) return;
    const n = list.length, vis = Math.floor(box.scrollTop / R), cnt = Math.ceil((box.clientHeight || 300) / R) + 8;
    let lo = Math.max(0, vis - 4), hiI = Math.min(n, lo + cnt);
    let h = ''; for (let k = lo; k < hiI; k++) { const i = up ? n - 1 - k : k; h += `<div class="combo-it${i === hi ? ' on' : ''}" role="option" data-i="${i}" style="top:${k * R}px;height:${R}px">${esc(list[i])}</div>`; }
    sizer.innerHTML = h;
  };
  // below the field, or above it when there is no room below (landscape phone, keyboard open, bottom of the card)
  const place = () => {
    const sc = inp.closest('.cardbody') || document.documentElement, ir = inp.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const below = Math.min(sr.bottom, vh) - ir.bottom - 8, above = ir.top - Math.max(sr.top, 0) - (ir.top - wrap.getBoundingClientRect().top) - 8;
    const want = Math.min(list.length, 6.5) * R; // half a row peeks out: the list visibly scrolls
    const wasUp = up; up = below < Math.min(want, R * 3.5) && above > below;
    box.classList.toggle('up', up);
    box.style.maxHeight = Math.max(R * 2, Math.min(want, up ? above : below)) + 'px';
    if (up !== wasUp || !open) box.scrollTop = up ? box.scrollHeight : 0;
  };
  const card = inp.closest('.cardbody');
  const hide = () => { if (!open) return; open = false; hi = -1; box.classList.add('hidden'); inp.setAttribute('aria-expanded', 'false'); if (card) card.classList.remove('combo-room'); };
  // not enough room under the field (landscape phone, open keyboard): scroll the card so the field sits at its top
  const makeRoom = () => {
    if (!card) return;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight, sr = card.getBoundingClientRect();
    const below = Math.min(sr.bottom, vh) - inp.getBoundingClientRect().bottom - 8;
    if (below >= Math.min(list.length, 4.5) * R) return;
    card.classList.add('combo-room'); // temporary bottom padding so the card can scroll that far
    card.scrollTop += wrap.getBoundingClientRect().top - sr.top - 4;
  };
  const show = () => {
    list = comboMatches(key, inp.value); hi = -1;
    if (!list.length) return hide();
    box.scrollTop = 0; R = rowH(); sizer.style.height = list.length * R + 'px';
    box.classList.remove('hidden'); open = true; inp.setAttribute('aria-expanded', 'true');
    makeRoom(); place(); render();
  };
  const pick = v => { inp.value = v; hide(); muted = true; inp.dispatchEvent(new Event('input', { bubbles: true })); muted = false; }; // input event: dirty check + duplicate check
  const seeHi = () => { const top = topOf(hi); if (top < box.scrollTop) box.scrollTop = top; else if (top + R > box.scrollTop + box.clientHeight) box.scrollTop = top + R - box.clientHeight; render(); };
  // arriving with the arrow keys (card navigation) keeps the list closed; mouse / Tab / touch open it
  inp.addEventListener('focus', () => { if (inp._quiet) { inp._quiet = false; return; } show(); });
  inp.addEventListener('input', () => { if (!muted) show(); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { if (open && hi >= 0) { e.preventDefault(); e.stopPropagation(); pick(list[hi]); } else if (!open) { e.preventDefault(); show(); } else e.preventDefault(); }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); e.stopPropagation(); hide(); } } // close the list, not the card
    else if (e.key === 'Tab') hide();
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open) {
      e.preventDefault(); e.stopPropagation();
      const d = (e.key === 'ArrowDown' ? 1 : -1) * (up ? -1 : 1); // visually down = towards the field when the list is above
      hi = hi < 0 ? (d > 0 || up ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, hi + d)); seeHi();
    }
  });
  box.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(render); }, { passive: true });
  box.addEventListener('mousedown', e => e.preventDefault()); // mouse: keep the focus (and caret) in the field
  box.addEventListener('click', e => { const it = e.target.closest('[data-i]'); if (it) pick(list[+it.dataset.i]); }); // no click after a touch scroll
  // outside tap / click, or focus moving to another field, closes it; listeners go away with the card
  const alive = () => document.body.contains(inp);
  const outside = e => { if (!alive()) return off(); if (open && !wrap.contains(e.target)) hide(); };
  const focusIn = e => { if (!alive()) return off(); if (open && e.target !== inp && !box.contains(e.target)) hide(); };
  const relayout = () => { if (!alive()) return off(); if (open) { place(); render(); } };
  const off = () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('focusin', focusIn); window.removeEventListener('resize', relayout); if (window.visualViewport) window.visualViewport.removeEventListener('resize', relayout); };
  document.addEventListener('pointerdown', outside, true); document.addEventListener('focusin', focusIn);
  window.addEventListener('resize', relayout); if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);
}
const bindCombos = root => ['loc', 'lang', 'author'].forEach(k => bindCombo(root, k));
async function openCard(uuid, draftVals, silentRerender, presetType) {
  if (UI.card && !silentRerender) {
    if (UI.card.uuid === uuid && !!uuid) return;
    const ok = await confirmLeaveCard(); if (!ok) return;
  }
  const isNew = !uuid; const rec = uuid ? byUuid().get(uuid) : null;
  const host = $('#cardhost'); if (!host) return;
  const cty = rec ? tyOf(rec) : (presetType || '');
  if (rec && UI.route === 'books' && cty !== UI.tab && tabList().includes(cty)) switchTab(cty, { top: false });
  const base = rec ? Object.fromEntries(Object.keys(rec).map(k => [k, rec[k]])) : { scanned: false, ...cardDefaults(cty), ...(presetType ? { type: presetType } : {}) };
  const vals = base;
  const wasOpen = !!UI.card;
  UI.card = { uuid: uuid || null, isNew, init: null, rec, preset: presetType || '', ty: cty, ct: TYPES.includes(cty) ? cty : 'manuscript' };
  const cols = cardCols();
  const invShown = cols.some(c => c.key === 'inv');
  const idBox = `<div class="fld" style="flex:0 0 72px"><div class="lbl">${t('col_id')}</div><input class="inp ro" disabled value="${isNew ? '' : (rec.id)}"></div>`;
  const body = (cty ? '' : `<div class="warn" id="noTy">${IC.warn}<span>${esc(t('card_no_type'))}</span></div>`) + cols.map(c => {
    if (c.kind === 'id') return '';
    const half = ['pages', 'lang', 'date'].includes(c.key) || (!c.b && ['number', 'date', 'list'].includes(c.kind));
    const lbl = c.kind === 'check' ? '' : `<div class="lbl">${esc(colName(c, true))}</div>`;
    let inner = lbl + fieldInputHtml(c, vals[c.key], 'f_' + c.key) + (c.key === 'inv' ? '<div class="ferr hidden" id="invErr"></div>' : '');
    if (c.key === 'inv' || (c.key === 'title' && !invShown)) {
      return `<div style="display:flex;gap:10px;flex:1 1 100%">${idBox}<div class="fld" style="flex:1">${inner}</div></div>`;
    }
    return `<div class="fld ${half ? 'half' : ''}">${inner}</div>`;
  }).join('');
  host.innerHTML = `<div class="cardhead"><button class="ib backb" id="cBack">${IC.close}</button><h3 id="cTitle">${cardTitleOf(isNew, cty)}</h3>${!isNew ? `<button class="ib" id="cShare" aria-label="${esc(t('share_one'))}">${IC.share(22)}</button><button class="ib lamp${rec && rec.pin ? ' on' : ''}" id="cPin" aria-pressed="${rec && rec.pin ? 'true' : 'false'}" aria-label="${esc(t(rec && rec.pin ? 'pin_off' : 'pin_on'))}">${IC.lamp(22)}</button><button class="ib" id="cDel" aria-label="${esc(t('btn_delete'))}">${IC.trash}</button>` : ''}<button class="ib only-wide" id="cX" aria-label="${esc(t('close'))}">${IC.close}</button></div>
    <div class="cardbody" id="cBody">${body}<div class="warn hidden" id="dupWarn">${IC.warn}<span></span></div>${isNew || H.repOn === false ? '' : cardRepsHtml(rec)}</div>
    <div class="actions${isNew ? '' : ' nav'}"><!-- no Cancel: the cross (and X on PC) already leaves the card -->${isNew ? `<button class="btn b2" id="cNext">${t('card_save_next')}</button>` : `<button class="navb" id="cPrev" aria-label="${esc(t('card_prev'))}">${IC.prev}</button>`}<button class="btn b1" id="cSave">${t('btn_save')}</button>${isNew ? '' : `<button class="navb" id="cNxt" aria-label="${esc(t('card_next'))}">${IC.next}</button>`}</div>`;
  if (!wasOpen && window.cardSheetReset) cardSheetReset(host);
  host.classList.add('on'); $('#shell').classList.add('hascard');
  bindCheckButtons(host); bindCombos(host); bindCardReps(host);
  UI.card.init = JSON.stringify(readCard());
  if (draftVals) applyCardVals(draftVals);
  if ($('#f_type', host)) $('#f_type', host).onclick = () => changeCardType();
  if ($('#cPin')) $('#cPin').onclick = () => togglePin();
  if ($('#cShare')) $('#cShare').onclick = () => shareRecords(rec ? [rec] : []);
  host.classList.toggle('pinned', !!(rec && rec.pin));
  // edge glow of a pinned card: only after the slide-in has finished (see style.css)
  host.classList.remove('glow'); clearTimeout(host._gt);
  host._gt = setTimeout(() => { try { if (!host.classList.contains('on')) return; const hd = $('.cardhead', host), ac = $('.actions', host); if (hd) host.style.setProperty('--ghd', (hd.offsetTop + hd.offsetHeight) + 'px'); if (ac) host.style.setProperty('--gab', Math.max(0, host.clientHeight - ac.offsetTop) + 'px'); host.classList.add('glow'); } catch (_) { /* decoration only */ } }, animLevel() >= 2 ? 320 : 0);
  $('#cBack').onclick = () => history.back();
  $('#cX').onclick = () => closeCard(false);
  $('#cSave').onclick = () => saveCard(false);
  if ($('#cPrev')) { $('#cPrev').onclick = () => cardNav(-1); $('#cNxt').onclick = () => cardNav(1); updateCardNav(); }
  if ($('#cNext')) $('#cNext').onclick = () => saveCard(true);
  if ($('#cDel')) $('#cDel').onclick = async () => { if (await confirmDlg(t('card_del_confirm'), t('btn_delete'), true)) { const r = UI.card.rec; closeCard(true); trashRecords([r]); toast(t('toast_trashed', { n: 1 })); refreshList(); } };
  let dt; host.addEventListener('input', () => { clearTimeout(dt); dt = setTimeout(checkDups, 250); });
  { const c0 = UI.card; setTimeout(() => { if (UI.card === c0) checkDups(); }, 120); } // duplicate scan after the card is on screen, not before the first frame
  if (!wasOpen) {
    UI.card.layer = pushLayer({ onBack: async () => confirmLeaveCard(), onClose: () => closeCardUI() });
  } else UI.card.layer = UI.cardLayerKeep;
  UI.cardLayerKeep = UI.card.layer;
  refreshListRowsOnly();
  if (isNew) {
    const target = vals.inv || !invShown ? $('#f_title', host) : $('#f_inv', host);
    setTimeout(() => { const a = document.activeElement; if (target && (!a || a === document.body || !host.contains(a))) target.focus(); }, 60);
  }
}
function applyCardVals(v) {
  const host = $('#cardhost');
  for (const c of cardCols()) {
    if (c.kind === 'id' || !(c.key in v)) continue;
    const el = $('#f_' + c.key, host); if (!el) continue;
    if (c.kind === 'check') { if ((el.dataset.check === '1') !== !!v[c.key]) el.click(); }
    else el.value = (typeof v[c.key] === 'number' ? String(v[c.key]).replace('.', LANG === 'en' ? '.' : ',') : (v[c.key] ?? ''));
  }
}
function markCurRow() { // the row of the open card is highlighted: toggle one class instead of rebuilding the whole list behind the card
  const rows = $('#rows'); if (!rows) return; const u = UI.card && UI.card.uuid;
  rows.querySelectorAll('.tr.cur').forEach(e => { if (e.dataset.u !== u) e.classList.remove('cur'); });
  if (u) { const r = rows.querySelector(`.tr[data-u="${CSS.escape(u)}"]`); if (r) r.classList.add('cur'); }
}
function refreshListRowsOnly() {
  if (UI.route !== 'books') return;
  if (UI._lastRev === DB.rev && UI._lastKey === UI.listKey && UI.listKey) { markCurRow(); return; } // nothing changed in the data: no rebuild
  refreshList();
}
function readCard() {
  const host = $('#cardhost'); const vals = {};
  for (const c of cardCols()) { if (c.kind === 'id') continue; const v = readInput(c, host); if (v !== undefined) vals[c.key] = v; }
  return vals;
}
function cardDirty() { return !!UI.card && JSON.stringify(readCard()) !== UI.card.init; }
function checkDups() {
  const host = $('#cardhost'); if (!host || !UI.card) return;
  const inv = ($('#f_inv', host) || {}).value || '';
  const ie = $('#invErr', host), iEl = $('#f_inv', host);
  const ty = UI.card.ty;
  const ex = inv.trim() && hasInvType(ty) ? findByInv(inv, UI.card.uuid, ty) : null;
  if (ie) { ie.classList.toggle('hidden', !ex); if (ex) ie.textContent = t('err_inv_dup', { t: ex.title || t('title_untitled') }); if (iEl) iEl.classList.toggle('err', !!ex); }
  const title = ($('#f_title', host) || {}).value || '', author = ($('#f_author', host) || {}).value || '';
  const dn = findByName(title, author, UI.card.uuid, ty); const w = $('#dupWarn', host);
  if (w) { w.classList.toggle('hidden', !dn); if (dn) $('span', w).textContent = t('card_dup', { kind: kindWord(tyOf(dn)), ref: (hasInvType(tyOf(dn)) && dn.inv) ? ' (' + t('ref_inv', { inv: dn.inv }) + ')' : '' }); }
}
async function confirmLeaveCard() {
  if (!cardDirty()) return true;
  const r = await ask({ title: t('dirty_title'), buttons: [{ label: t('dirty_stay'), v: 'stay', cls: 'b2' }, { label: t('dirty_discard'), v: 'discard', cls: 'bd' }, { label: t('dirty_save'), v: 'save', cls: 'b1' }], dismiss: false });
  if (r === 'save') return saveCardCore();
  return r === 'discard';
}
function closeCardUI() {
  UI.card = null; UI.cardLayerKeep = null;
  const host = $('#cardhost');
  if (host) {
    host.classList.remove('on'); if (!host.dataset.swiped) { host.style.animation = ''; host.style.transform = ''; host.style.transition = ''; }
    if (animLevel() >= 2 && host.firstChild && !host.dataset.swiped) { // slide out; the content is cleared when it is over (unless another card was opened meanwhile)
      host.classList.add('closing'); clearTimeout(UI._cct);
      UI._cct = setTimeout(() => { host.classList.remove('closing'); if (!UI.card) host.innerHTML = ''; }, 190);
    } else { host.classList.remove('closing'); host.innerHTML = ''; }
  }
  const sh = $('#shell'); if (sh) sh.classList.remove('hascard');
  if (UI._repRet) repReturn(); else refreshListRowsOnly();
}
// lamp in the card header: pin / unpin the open record at once (independent of the Save button; shared by sync)
function togglePin() {
  const c = UI.card; if (!c || c.isNew || !c.rec) return;
  const rec = byUuid().get(c.uuid) || c.rec, on = !rec.pin; updateRecord(rec, { pin: on }); c.rec = rec;
  const b = $('#cPin'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', t(on ? 'pin_off' : 'pin_on')); }
  const h = $('#cardhost'); if (h) h.classList.toggle('pinned', on);
  if (on && b && animLevel() >= 3) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
  refreshListRowsOnly();
}
async function closeCard(force) {
  if (!UI.card) return true;
  if (!force && !(await confirmLeaveCard())) return false;
  const l = UI.card.layer; closeCardUI(); if (l) await dropLayer(l);
  return true;
}
// change the kind of an existing record (also sets one for a record that had none): new ID in the new kind, same inventory number
async function changeCardType() {
  const c = UI.card; if (!c) return;
  if (c.isNew) { // not saved yet: just pick the kind, no confirmation, the card is rebuilt for it
    const ops = enabledTypes(); if (ops.length < 2) { toast(t('type_only_one')); return; }
    const pick = await ask({ title: t('type_change'), sheet: true, buttons: ops.map(x => ({ label: t('type_' + x), v: x, cls: 'b1' })) });
    if (!pick || pick === c.ty) return;
    return openCard(null, readCard(), true, pick);
  }
  const rec = byUuid().get(c.uuid) || c.rec; if (!rec) return;
  const cur = tyOf(rec), opts = enabledTypes().filter(x => x !== cur);
  if (!opts.length) { toast(t('type_only_one')); return; }
  const to = await ask({ title: t('type_change'), sheet: true, buttons: opts.map(x => ({ label: t('type_' + x), v: x, cls: 'b1' })) });
  if (!to) return;
  if (cur && !(await confirmDlg(t('type_change_conf', { tab: tabName(to) }), t('type_change_ok')))) return;
  if (cardDirty() && !saveCardCore()) return;
  if (hasInvType(to) && rec.inv && findByInv(rec.inv, rec.uuid, to)) { toast(t('type_change_dup', { inv: rec.inv, kind: kindWord(to) }), 4000); return; }
  updateRecord(rec, { type: to, id: maxId(to) + 1 });
  syncTypes(); closeCard(true);
  if (UI.route === 'books') { UI.listKey = ''; switchTab(to, { top: true }); setTimeout(() => revealRecord(rec.uuid), 60); }
  toast(t('type_changed', { tab: tabName(to) }));
}
// validate + persist without touching the UI; returns true on success
function saveCardCore() {
  const host = $('#cardhost'); const vals = readCard();
  const inv = (vals.inv || '').trim(), ty = UI.card.ty;
  const ie = $('#invErr', host), iEl = $('#f_inv', host);
  if (!ty) { toast(t('card_no_type')); const b = $('#f_type', host); if (b) b.focus(); return false; }
  if (hasInvType(ty) && iEl) {
    // the inventory number is optional; a card needs the number or a title
    if (!inv && !(vals.title || '').trim()) { ie.classList.remove('hidden'); ie.textContent = t('err_inv_or_title'); iEl.classList.add('err'); iEl.focus(); return false; }
    const ex = inv ? findByInv(inv, UI.card.uuid, ty) : null;
    if (ex) { ie.classList.remove('hidden'); ie.textContent = t('err_inv_dup', { t: ex.title || t('title_untitled') }); iEl.classList.add('err'); iEl.focus(); return false; }
    vals.inv = inv;
  } else if (!((vals.title || '').trim())) { const te = $('#f_title', host); toast(t('err_title_req')); if (te) te.focus(); return false; }
  if (UI.card.isNew) vals.type = ty;
  if (UI.card.isNew) { UI.card.rec = newRecord(vals); UI.card.isNew = false; UI.card.uuid = UI.card.rec.uuid; }
  else {
    // write only the fields the user changed in this card: a sync that arrived while the card was open
    // may have updated other fields, and the stale values still shown in the card must not overwrite them
    const init = JSON.parse(UI.card.init || '{}'), upd = {};
    for (const k of Object.keys(vals)) if (JSON.stringify(vals[k]) !== JSON.stringify(init[k])) upd[k] = vals[k];
    const rec = byUuid().get(UI.card.uuid) || UI.card.rec; UI.card.rec = rec;
    if (Object.keys(upd).length) updateRecord(rec, upd);
  }
  UI.card.init = JSON.stringify(readCard());
  toast(t('toast_saved'), 1200);
  return true;
}
async function saveCard(next) {
  const wasNew = !!(UI.card && UI.card.isNew);
  if (!saveCardCore()) return false;
  const newUuid = UI.card.uuid;
  const pre = (UI.card.rec && UI.card.rec.type) || UI.card.preset || '';
  const l = UI.card.layer; closeCardUI(); if (l) await dropLayer(l);
  if (next) openCard(null, undefined, false, pre);
  else if (wasNew) revealRecord(newUuid);
  return true;
}
// bring list row i into view (centred when `centre` and it was off-screen); the virtual list re-renders itself on scroll
function scrollToIndex(i, centre) {
  const tw = $('#tw'), rows = $('#rows'); if (!tw || !rows) return;
  const rh = UI.vr.rh, rowsTop = rows.getBoundingClientRect().top - tw.getBoundingClientRect().top + tw.scrollTop, vh = tw.clientHeight;
  const hh = ($('#th') || {}).offsetHeight || 0, y = rowsTop + i * rh;
  if (y < tw.scrollTop + hh) tw.scrollTop = Math.max(0, centre ? y - Math.max(0, (vh - rh) / 2) : y - hh);
  else if (y + rh > tw.scrollTop + vh) tw.scrollTop = centre ? y - Math.max(0, (vh - rh) / 2) : y + rh - vh;
  renderWindow(true);
}
// after a new record is saved: scroll the list to it and flash its row (the order is the chosen sort; ID never changes)
function revealRecord(uuid) {
  const tw = $('#tw'); if (!tw || UI.route !== 'books') return;
  let l = computeList(), i = l.findIndex(r => r.uuid === uuid);
  if (i < 0) { UI.q = ''; UI.filter = 'all'; UI.colf = {}; const q = $('#q'); if (q) q.value = ''; renderChips(); refreshList(); l = UI.list; i = l.findIndex(r => r.uuid === uuid); if (i < 0) return; }
  const v = UI.vr; scrollToIndex(i, true);
  UI.hlU = uuid; v.from = -1; renderWindow(true);
  setTimeout(() => { if (UI.hlU === uuid) { UI.hlU = null; v.from = -1; renderWindow(true); } }, 2300);
}

async function doLock() {
  if (!Auth.hasPin()) { await flushSave(); return; }
  if (UI.card && cardDirty()) DB.draft = { uuid: UI.card.uuid, isNew: UI.card.isNew, vals: readCard() };
  else DB.draft = null;
  // where the person was (screen, search, filters, report folder/month, scroll): kept in memory only and restored after the PIN
  const tw = $('#tw');
  if (UI.route === 'books') { const cur = tabState(UI.tab); cur.filter = UI.filter; cur.colf = UI.colf || {}; cur.scroll = tw ? tw.scrollTop : 0; }
  const tabs = {}; for (const k in UI.tabs) tabs[k] = { filter: UI.tabs[k].filter, scroll: UI.tabs[k].scroll || 0 };
  // the search text and the selection are not kept; the place in every kind, the filters and the screen are
  UI.lockState = { route: UI.route, tab: UI.tab, tabs, q: '', filter: UI.filter, colf: Object.assign({}, UI.colf || {}), rep: UI.rep ? Object.assign({}, UI.rep, { sel: null, selOff: null, pick: null, gq: '' }) : null, scroll: tw ? tw.scrollTop : 0 };
  await Auth.lockNow();
  if (window.natClear) natClear();
  // everything that could show data goes away: drawer, dialogs
  document.querySelectorAll('.drawerwrap,.mb').forEach(e => e.remove());
  UI._fromList = false; UI._repRet = null; UI.card = null; UI.sel.clear(); UI.selMode = false; UI.route = 'books'; UI.q = ''; UI.filter = 'all'; UI.colf = {}; UI.listKey = ''; UI.layers = []; UI.routeLayer = null; UI.tabs = {}; UI.imp = null;
  if (UI.rep) { UI.rep.sel = null; UI.rep.selOff = null; UI.rep.pick = null; UI.rep.gq = ''; }
  TR.sel.clear();
  showLock();
}

function autoBio() { if (document.hidden) return; UI.bioPending = false; const b = $('#bio'); if (b) b.click(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && UI.bioPending) setTimeout(autoBio, 350); });

// previous / next record of the list the card was opened from (same search, filters and order)
function cardNeighbour(dir) { if (!UI.card || UI.card.isNew) return null; if (UI._repRet) { const n = repNeighbour(dir); return n ? n.rec : null; } const l = computeList(), i = l.findIndex(r => r.uuid === UI.card.uuid); const r = i < 0 ? null : l[i + dir]; return r || null; }
function updateCardNav() { const p = $('#cPrev'), n = $('#cNxt'); if (p) p.classList.toggle('dis', !cardNeighbour(-1)); if (n) n.classList.toggle('dis', !cardNeighbour(1)); }
async function cardNav(dir) {
  const r = cardNeighbour(dir); if (!r) return;
  const rn = UI._repRet ? repNeighbour(dir) : null; // opened from a report: the next row of the same month
  await openCard(r.uuid); // asks "save changes?" itself when the card was edited
  if (UI.card && UI.card.uuid === r.uuid) { if (rn && UI._repRet) { UI._repRet.id = rn.row.id; UI._repRet.moved = true; } const l = computeList(), i = l.findIndex(x => x.uuid === r.uuid); if (i >= 0 && UI.route === 'books') scrollToIndex(i, false); const b = $('#cBody'); if (b) b.scrollTop = 0; }
}
