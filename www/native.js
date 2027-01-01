'use strict';
/* Thin bridge to native features. In a plain browser everything degrades gracefully. */
const Native = {
  get cap() { return window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? Capacitor : null; },
  get isApp() { return !!(window.GaznaNative || this.cap); },
  plugin(n) { return this.cap && this.cap.Plugins ? this.cap.Plugins[n] : null; },
  // screenshots / screen recording
  canBlockShots() { return !!((window.GaznaNative && GaznaNative.setProtect) || this.plugin('PrivacyScreen')); },
  async setShotBlock(on) {
    try {
      if (window.GaznaNative && GaznaNative.setProtect) return GaznaNative.setProtect(on);
      if (this.cap) { try { (this.plugin('GaznaReady') || this.cap.registerPlugin('GaznaReady')).shot({ on: !!on }).catch(() => { }); } catch (_) { /* remembered next time */ } }
      const p = this.plugin('PrivacyScreen'); if (p) return on ? p.enable() : p.disable();
    } catch (e) { console.warn('shot', e); }
  },
  // biometrics (Android)
  async bioAvailable() {
    try { const p = this.plugin('NativeBiometric'); if (!p) return false; const r = await p.isAvailable(); return !!r.isAvailable; } catch { return false; }
  },
  async bioSave(pw) {
    const p = this.plugin('NativeBiometric'); if (!p) return false;
    try { await p.verifyIdentity({ reason: 'Gazna', title: 'Gazna', maxAttempts: 5 }); await p.setCredentials({ username: 'gazna', password: pw, server: 'gazna.local' }); return true; } catch { return false; }
  },
  async bioGet() {
    const p = this.plugin('NativeBiometric'); if (!p) return null;
    try { await p.verifyIdentity({ reason: 'Gazna', title: 'Gazna', maxAttempts: 5 }); const c = await p.getCredentials({ server: 'gazna.local' }); return c.password; } catch { return null; }
  },
  async bioClear() { try { const p = this.plugin('NativeBiometric'); if (p) await p.deleteCredentials({ server: 'gazna.local' }); } catch { } },
  async hasBioCreds() { try { const p = this.plugin('NativeBiometric'); if (!p) return false; await p.getCredentials({ server: 'gazna.local' }); return true; } catch { return false; } },
  // status bar: light icons on our dark brown bar
  // icon colour follows what is under the bar: dark screens (lock/splash/dark theme) -> light icons, light theme -> dark icons
  async syncBar() {
    const p = this.plugin('StatusBar'); if (!p) return;
    const light = !!document.querySelector('.lockscr, #splash:not(.out)') || (typeof H !== 'undefined' && H.theme === 'dark');
    if (light === this._barLight) return; this._barLight = light;
    try { await p.setStyle({ style: light ? 'DARK' : 'LIGHT' }); } catch (e) { console.warn('sb', e); }
  },
  // colour the system-bar areas: top = header / lock colour, bottom = page colour
  paintBars() {
    if (!this.cap || document.hidden) return;
    let t, b;
    if (document.querySelector('.lockscr, #splash:not(.out)')) { t = '#4A2D17'; b = '#241208'; this._lockDue = 0; }
    else if (this._lockDue > Date.now()) { t = b = '#4A2D17'; } // back after a long time, the PIN screen is not built yet: one lock colour, no page colours
    else {
      const cs = e => e ? getComputedStyle(e).backgroundColor : '';
      const hex = c => { const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(c || ''); return m ? '#' + [1, 2, 3].map(i => (+m[i]).toString(16).padStart(2, '0')).join('') : null; };
      t = hex(cs(document.querySelector('.appbar'))) || '#5B3A1E';
      b = (document.documentElement.classList.contains('natlist') ? getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() : hex(cs(document.body))) || hex(getComputedStyle(document.documentElement).getPropertyValue('--bg')) || '#F6F1E9';
    }
    const k = t + b; if (k === this._barKey) return; this._barKey = k;
    try { const P = this.plugin('GaznaBars') || this.cap.registerPlugin('GaznaBars'); P.set({ top: t, bottom: b }).catch(e => { this._barKey = null; console.warn('pb', e); }); } catch (e) { this._barKey = null; console.warn('pb', e); }
  },
  // Android covers the screen when the PIN is about to be asked: taken away once the PIN screen is there (at once when it is not needed)
  liftVeil(due, t0 = performance.now()) {
    if (due && !document.querySelector('.lockscr:not(.natghost)') && performance.now() - t0 < 1200) return void setTimeout(() => this.liftVeil(due, t0), 30);
    const p = this.plugin('GaznaList'); if (p && p.unveil) p.unveil().catch(() => {});
  },
  initBars() {
    this._barLight = null; this.syncBar(); this.paintBars();
    // while the app is in the background the window shows one flat colour (a PIN lock: lock brown; no PIN: page colour), so the blank frame after unlocking the phone is not split in a brown top half and a pale bottom half
    document.addEventListener('visibilitychange', () => {
      try {
        if (!this.cap) return;
        const P = this.plugin('GaznaBars') || this.cap.registerPlugin('GaznaBars');
        if (document.hidden) {
          this._leftAt = Date.now(); this._leftOpen = typeof DB !== 'undefined' && DB.unlocked;
          if (window.natPicture && natPicture() && H.autolock !== 0) return; // a picture of the screen is shown on the way back: the bars stay as they are
          const pin = typeof Auth !== 'undefined' && Auth.hasPin && Auth.hasPin();
          const cs = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
          const c = pin ? '#36200F' : (/^#[0-9a-f]{6}$/i.test(cs) ? cs : '#1C1712');
          this._barKey = null; P.set({ top: c, bottom: c }).catch(() => {});
        } else {
          this._barKey = null;
          const due = this._leftOpen && Auth.hasPin() && H.autolock > 0 && Date.now() - this._leftAt >= H.autolock * 1000;
          if (due) { this._lockDue = Date.now() + 8000; this.paintBars(); }
          this.liftVeil(due);
          setTimeout(() => this.paintBars(), 250);
        }
      } catch (e) { /* decoration only */ }
    });
    let q = 0; const run = () => { q = 0; this.syncBar(); this.paintBars(); };
    let lw = window.innerWidth; // only a turned phone repaints. The keyboard changes the height alone: painting then fights it for the screen height (the page jumps and flickers)
    window.addEventListener('resize', () => { const w = window.innerWidth; if (w === lw) return; lw = w; this._barKey = null; if (!q) q = requestAnimationFrame(run); });
    new MutationObserver(ms => { if (ms.every(m => m.target.closest && m.target.closest('#pdots'))) return; if (!q) q = requestAnimationFrame(run); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-theme'] });
  },
  // Android: icon shortcuts and "open with Gazna" (a file from mail / Telegram); the handler gets {kind:'act',name} or {kind:'file',name,mime,b64}
  initIntents(handler) {
    const p = this.plugin('GaznaIntent') || (this.cap && this.cap.registerPlugin ? this.cap.registerPlugin('GaznaIntent') : null); if (!p) return;
    const pull = async () => { try { const r = await p.take(); if (r && r.kind) handler(r); } catch (e) { console.warn('intent', e); } };
    try { p.addListener('gaznaIntent', pull); } catch (e) { /* ignore */ }
    pull();
  },
  // back button / minimise
  minimize() { const p = this.plugin('App'); if (p && p.minimizeApp) p.minimizeApp(); },
  onBackButton(fn) { const p = this.plugin('App'); if (p && p.addListener) p.addListener('backButton', fn); },
};
