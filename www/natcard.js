'use strict';
/* TRIAL: the record card is drawn and handled by Android (NativeCard).
   The page's card stays underneath, unseen, and remains the only place with logic: Android reads what the page shows,
   draws it with real Android text fields, and hands every tap and every typed letter back to the page's own elements.
   So saving, checks, questions and suggestions are the same code as before. Dialogs of the page: Android steps aside. */
(function () {
  if (!(Native.cap && Capacitor.getPlatform() === 'android')) return;
  const P = Native.plugin('GaznaList') || Native.cap.registerPlugin('GaznaList');
  const root = document.documentElement, KEY = 'natcard';
  const stored = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } };
  const NC = { on: stored(), failed: false, shown: false, last: '', q: 0, busy: false, again: false, targets: [], ack: {}, sentImg: new Set(), card: null, focus: null, lastFocus: null };

  const st = document.createElement('style');
  st.textContent = 'html.natcardmode #cardhost.on,html.natcardmode #cardhost.closing{animation:none!important}html.natcard #cardhost{opacity:0!important}html.natcard .toast{opacity:0!important}';
  document.head.appendChild(st);
  const mode = () => root.classList.toggle('natcardmode', NC.on && !NC.failed);
  mode();
  const fail = e => { console.warn('natcard', e); if (NC.failed) return; NC.failed = true; NC.shown = false; mode(); root.classList.remove('natcard'); P.cardHide({ anim: 'none' }).catch(() => {}); };
  window.natCardOn = () => NC.on && !NC.failed;
  window.natCardSet = on => { NC.on = !!on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* kept for this run only */ } NC.failed = false; mode(); if (!on) { NC.shown = false; root.classList.remove('natcard'); P.cardHide({ anim: 'none' }).catch(() => {}); } };

  // ---------- colours and icons ----------
  const cvs = document.createElement('canvas'); cvs.width = cvs.height = 1;
  const cx = cvs.getContext('2d', { willReadFrequently: true }), colors = new Map();
  function argb(css) {
    let v = colors.get(css);
    if (v === undefined) {
      cx.clearRect(0, 0, 1, 1); cx.fillStyle = 'rgba(0,0,0,0)'; cx.fillStyle = css; cx.fillRect(0, 0, 1, 1);
      const p = cx.getImageData(0, 0, 1, 1).data; v = (p[3] << 24 | p[0] << 16 | p[1] << 8 | p[2]) | 0; colors.set(css, v);
    }
    return v;
  }
  const imgs = new Map(); let imgSeq = 0;
  function icon(svg, w, h) { // the page's own icon as a picture, with the colours it has now
    const copy = svg.cloneNode(true), a = [svg, ...svg.querySelectorAll('*')], b = [copy, ...copy.querySelectorAll('*')];
    for (let i = 0; i < a.length; i++) {
      const cs = getComputedStyle(a[i]);
      for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-opacity', 'stroke-opacity']) b[i].setAttribute(k, cs.getPropertyValue(k));
      if (i) b[i].setAttribute('opacity', cs.opacity);
      b[i].removeAttribute('class'); b[i].removeAttribute('style');
    }
    const dpr = window.devicePixelRatio || 2, pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', pw); copy.setAttribute('height', ph);
    const key = new XMLSerializer().serializeToString(copy);
    let e = imgs.get(key);
    if (!e) {
      e = { id: ++imgSeq, data: null }; imgs.set(key, e);
      e.ready = new Promise(done => {
        const im = new Image();
        im.onload = () => { const c = document.createElement('canvas'); c.width = pw; c.height = ph; c.getContext('2d').drawImage(im, 0, 0, pw, ph); e.data = c.toDataURL('image/png').split(',')[1]; done(); };
        im.onerror = () => { e.data = ''; done(); };
        im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(key);
      });
    }
    return e;
  }

  // ---------- what the page shows ----------
  const n1 = v => Math.round(v * 10) / 10;
  function walk(el, ox, oy, alpha, out) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.classList.contains('combo-list')) return;
    const a = el === out.base ? 1 : alpha * parseFloat(cs.opacity);
    const r = el.getBoundingClientRect(), x = n1(r.left - ox), y = n1(r.top - oy), w = n1(r.width), h = n1(r.height);
    if (el.tagName.toLowerCase() === 'svg') { if (w && h) { const i = icon(el, r.width, r.height); out.imgs.push(i); out.ops.push(['i', x, y, w, h, i.id, a]); } return; }
    const bg = argb(cs.backgroundColor), bw = parseFloat(cs.borderTopWidth) || 0, side = parseFloat(cs.borderLeftWidth) || 0;
    const rad = parseFloat(cs.borderTopLeftRadius) || 0, radius = cs.borderTopLeftRadius.endsWith('%') ? Math.min(w, h) * rad / 100 : rad;
    if (w && h && ((bg >>> 24) || (bw && side))) out.ops.push(['b', x, y, w, h, radius, bg, side ? bw : 0, argb(cs.borderTopColor), a]);
    if (w && bw && !side && (argb(cs.borderTopColor) >>> 24)) out.ops.push(['b', x, y, w, bw, 0, argb(cs.borderTopColor), 0, 0, a]);
    if (el.classList.contains('lamp') && el.classList.contains('on')) out.ops.push(['g', x, y, w, h]);
    const tag = el.tagName, btn = tag === 'BUTTON';
    if (btn && !el.disabled && cs.pointerEvents !== 'none') out.hit.push([NC.targets.push(el) - 1, x, y, w, h, radius]);
    if ((tag === 'INPUT' || tag === 'SELECT')) {
      const f = {
        k: el.id, x, y, w, h, size: parseFloat(cs.fontSize), color: argb(cs.color), pad: parseFloat(cs.paddingLeft) || 0,
        type: tag === 'SELECT' ? 'select' : el.type === 'date' ? 'date' : el.inputMode === 'decimal' ? 'number' : 'text',
        value: el.value, ph: el.placeholder || '', combo: ['f_loc', 'f_lang', 'f_author'].includes(el.id), ack: NC.ack[el.id] || 0,
      };
      if (el.disabled) { if (el.value) out.ops.push(['t', x + f.pad, n1(y + h / 2), 0, el.value, f.size, 0, f.color, a]); return; }
      if (f.type === 'select') f.opts = [...el.options].map(o => [o.value, o.textContent]);
      if (f.type === 'date') f.disp = el.value && isIsoDate(el.value) ? new Date(el.value + 'T00:00').toLocaleDateString(LANG === 'en' ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }) : (LANG === 'ru' ? 'дд.мм.гггг' : LANG === 'en' ? 'mm/dd/yyyy' : 'gg.aa.ýýýý');
      out.fields.push(f); return;
    }
    const color = argb(cs.color), size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 600 ? 1 : 0, up = cs.textTransform === 'uppercase';
    for (const node of el.childNodes) {
      if (node.nodeType === 3) {
        const re = /\S+/g; let m;
        while ((m = re.exec(node.data))) { // word by word: wraps exactly where the page wraps
          const rg = document.createRange(); rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length);
          const t = rg.getBoundingClientRect(); if (!t.width) continue;
          out.ops.push(['t', n1(t.left - ox), n1(t.top + t.height / 2 - oy), n1(t.width), up ? m[0].toUpperCase() : m[0], size, bold, color, a]);
        }
      } else if (node.nodeType === 1) walk(node, ox, oy, a, out);
    }
  }
  function region(el, ox, oy, imgList, fields) {
    const out = { base: el, ops: [], hit: [], fields: fields || [], imgs: imgList };
    if (el) walk(el, ox, oy, 1, out);
    return out;
  }
  function spec(host) {
    NC.targets = [];
    const hr = host.getBoundingClientRect(), body = $('#cBody', host), head = $('.cardhead', host), foot = $('.actions', host), used = [];
    const br = body.getBoundingClientRect(), cs = getComputedStyle(root);
    const rel = el => { const r = el.getBoundingClientRect(); return [n1(r.left - hr.left), n1(r.top - hr.top), n1(r.width), n1(r.height)]; };
    const b = region(body, br.left, br.top - body.scrollTop, used);
    let bottom = 0; for (const c of body.children) if (getComputedStyle(c).display !== 'none' && !c.classList.contains('combo-list')) bottom = Math.max(bottom, c.getBoundingClientRect().bottom - br.top + body.scrollTop);
    const h = region(head, hr.left, hr.top, used), f = region(foot, hr.left, hr.top, used);
    // targets and pictures of head and foot are relative to their own box
    const shift = (reg, box) => { for (const o of reg.ops) { o[1] = n1(o[1] - box[0]); o[2] = n1(o[2] - box[1]); } for (const t of reg.hit) { t[1] = n1(t[1] - box[0]); t[2] = n1(t[2] - box[1]); } };
    const hb = head ? rel(head) : [0, 0, 0, 0], fb = foot ? rel(foot) : [0, 0, 0, 0];
    shift(h, hb); shift(f, fb);
    const toast = region(document.querySelector('.toast'), hr.left, hr.top, used);
    return {
      used,
      s: {
        card: (UI.card.uuid || 'new') + '|' + UI.card.ty, x: n1(hr.left), y: n1(hr.top), w: n1(hr.width), h: n1(hr.height),
        bg: argb(getComputedStyle(host).backgroundColor), dark: root.dataset.theme === 'dark', level: animLevel(),
        pinned: host.classList.contains('pinned'), half: host.dataset.sheet === 'half', sheet: !isWide() && window.matchMedia('(max-width:899px)').matches,
        ring: argb(cs.getPropertyValue('--ring').trim() || '#8a5a2b'), surface: argb(cs.getPropertyValue('--surface').trim()), text: argb(cs.getPropertyValue('--text').trim()), line: argb(cs.getPropertyValue('--outline').trim()),
        clear: LANG === 'ru' ? 'Очистить' : LANG === 'en' ? 'Clear' : 'Arassala',
        head: { box: hb, ops: h.ops, hit: h.hit }, body: { box: rel(body), ops: b.ops, hit: b.hit, height: n1(bottom + 20), fields: b.fields }, foot: { box: fb, ops: f.ops, hit: f.hit },
        toast: toast.ops,
      },
    };
  }

  // is the card on top, or is something of the page (dialog, menu, lock screen) over it
  function covered(host) {
    if (document.querySelector('.mb,.drawerwrap,.lockscr,.modal')) return true;
    const r = host.getBoundingClientRect();
    return [[.5, .04], [.5, .5], [.05, .3]].some(p => { const e = document.elementFromPoint(r.left + r.width * p[0], r.top + r.height * p[1]); return !!e && !host.contains(e) && !e.closest('.toast'); });
  }
  const two = f => requestAnimationFrame(() => requestAnimationFrame(f));

  async function sync() {
    NC.q = 0;
    if (!NC.on || NC.failed) return;
    if (NC.busy) { NC.again = true; return; }
    const host = $('#cardhost');
    const open = !!(UI.card && host && host.classList.contains('on') && $('#cBody', host));
    if (!open) {
      const was = NC.shown; NC.shown = false; NC.last = ''; NC.card = null; NC.focus = null;
      if (was) { P.cardHide({ anim: UI.card ? 'none' : 'close' }).catch(fail); setTimeout(() => { if (!NC.shown) root.classList.remove('natcard'); }, 260); }
      else root.classList.remove('natcard');
      return;
    }
    if (covered(host)) { // a question or a menu of the page: show the page's card under it
      if (NC.shown) { NC.shown = false; NC.last = ''; root.classList.remove('natcard'); two(() => { if (!NC.shown) P.cardHide({ anim: 'none' }).catch(fail); }); }
      return;
    }
    NC.busy = true;
    try {
      let { s, used } = spec(host);
      if (used.some(i => i.data === null)) { await Promise.all(used.map(i => i.ready)); NC.again = true; return; }
      const json = JSON.stringify(s);
      if (json !== NC.last || !NC.shown) {
        const fresh = NC.card === null; // opening (not redrawing, not coming back from a dialog)
        const msg = { spec: s, anim: fresh ? 'open' : 'none', images: {} };
        for (const i of used) if (!NC.sentImg.has(i.id) && i.data) { msg.images[i.id] = i.data; NC.sentImg.add(i.id); }
        NC.last = json; NC.card = s.card;
        await P.cardShow(msg);
        if (UI.card) { NC.shown = true; root.classList.add('natcard'); }
        else { NC.shown = true; later(); }
      }
      if (NC.focus && NC.shown) { const k = NC.focus; NC.focus = null; P.cardFocus({ k }).catch(fail); }
    } catch (e) { fail(e); }
    finally { NC.busy = false; if (NC.again) { NC.again = false; later(); } }
  }
  const later = () => { if (!NC.q) NC.q = requestAnimationFrame(sync); };

  // the page focuses a field by itself (new card, a failed check): the Android field takes the keyboard instead
  document.addEventListener('focusin', e => {
    const host = $('#cardhost'), el = e.target;
    if (!NC.on || NC.failed || !host || !host.contains(el) || !el.matches('input,select,textarea')) return;
    el.blur(); NC.focus = el.id; later();
  });

  // ---------- what the person does on the Android card ----------
  const bodyScroll = y => { const b = $('#cBody'); if (b && typeof y === 'number') b.scrollTop = y; };
  const suggest = el => { const k = el.id.slice(2); if (!['loc', 'lang', 'author'].includes(k)) return; P.cardList({ k: el.id, items: comboMatches(k, el.value).slice(0, 300) }).catch(fail); };
  P.addListener('cardTap', p => { bodyScroll(p.sy); const el = NC.targets[p.n]; if (el && el.isConnected) el.click(); later(); });
  P.addListener('cardInput', p => {
    const el = $('#' + p.k); NC.ack[p.k] = p.seq; if (!el) return;
    el.value = p.v; el.dispatchEvent(new Event('input', { bubbles: true })); if (el.tagName === 'SELECT') el.dispatchEvent(new Event('change', { bubbles: true }));
    if (!p.picked) suggest(el);
    later();
  });
  P.addListener('cardFocused', p => { const el = $('#' + p.k); if (el) suggest(el); });
  P.addListener('cardScroll', p => bodyScroll(p.sy));
  P.addListener('cardSheet', p => {
    const host = $('#cardhost'); if (!host || !UI.card) return;
    if (p.to === 'half') { host.dataset.sheet = 'half'; host.style.borderRadius = '18px 18px 0 0'; host.style.top = Math.round(window.innerHeight * 0.46) + 'px'; }
    else if (p.to === 'full') cardSheetReset(host);
    else if (p.to === 'close') closeCard(false); // asks first when something was changed
    later();
  });

  const orig = { closeCardUI, openCard };
  closeCardUI = function () { orig.closeCardUI(); later(); }; // eslint-disable-line no-global-assign
  openCard = async function (...a) { NC.ack = {}; const r = await orig.openCard(...a); later(); return r; }; // eslint-disable-line no-global-assign

  new MutationObserver(list => {
    if (!NC.on || NC.failed || (!NC.shown && !UI.card)) return;
    for (const m of list) { if (m.target === root) continue; return later(); }
  }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'data-check', 'data-theme', 'data-sheet'] });
  for (const ev of ['resize', 'orientationchange']) window.addEventListener(ev, later, true);
  document.addEventListener('visibilitychange', later);
})();
