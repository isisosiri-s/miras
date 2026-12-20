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
      const p = this.plugin('PrivacyScreen'); if (p) return on ? p.enable() : p.disable();
    } catch (e) { console.warn('shot', e); }
  },
  // biometrics (Android)
  async bioAvailable() {
    try { const p = this.plugin('NativeBiometric'); if (!p) return false; const r = await p.isAvailable(); return !!r.isAvailable; } catch { return false; }
  },
  async bioSave(pw) {
    const p = this.plugin('NativeBiometric'); if (!p) return false;
    try { await p.verifyIdentity({ reason: 'Gazna', title: 'Gazna' }); await p.setCredentials({ username: 'gazna', password: pw, server: 'gazna.local' }); return true; } catch { return false; }
  },
  async bioGet() {
    const p = this.plugin('NativeBiometric'); if (!p) return null;
    try { await p.verifyIdentity({ reason: 'Gazna', title: 'Gazna' }); const c = await p.getCredentials({ server: 'gazna.local' }); return c.password; } catch { return null; }
  },
  async bioClear() { try { const p = this.plugin('NativeBiometric'); if (p) await p.deleteCredentials({ server: 'gazna.local' }); } catch { } },
  async hasBioCreds() { try { const p = this.plugin('NativeBiometric'); if (!p) return false; await p.getCredentials({ server: 'gazna.local' }); return true; } catch { return false; } },
  // the language Android gives the app (Android 13+: Settings > Apps > Gazna > Language); '' where the phone cannot tell
  async appLang() { try { const P = this.plugin('GaznaLocale'); if (!P) return ''; const r = await P.get(); return (r && r.lang) || ''; } catch (e) { return ''; } },
  // the last opened records as extra icon shortcuts (an empty list removes them)
  async setRecentShortcuts(items) { try { const P = this.plugin('GaznaShortcuts'); if (!P) return false; await P.set({ items }); return true; } catch (e) { console.warn('shortcuts', e); return false; } },
  // one reminder notification (id 7001): at = time in ms, 0 = remove it. Not an exact alarm (no extra permission screen): it may come a little late
  async remind(at, title, body) {
    const P = this.plugin('LocalNotifications'); if (!P) return false;
    try {
      await P.cancel({ notifications: [{ id: 7001 }] });
      if (at) await P.schedule({ notifications: [{ id: 7001, title, body, smallIcon: 'gz_notif', iconColor: '#5B3A1E', schedule: { at: new Date(at), allowWhileIdle: true }, isExactNotification: false }] });
      return true;
    } catch (e) { console.warn('remind', e); return false; }
  },
  async notifPerm(ask) {
    const P = this.plugin('LocalNotifications'); if (!P) return false;
    try { let r = await P.checkPermissions(); if (r.display !== 'granted' && ask) r = await P.requestPermissions(); return r.display === 'granted'; } catch (e) { return false; }
  },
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
    if (document.querySelector('.lockscr, #splash:not(.out)')) { t = '#4A2D17'; b = '#241208'; }
    else {
      const cs = e => e ? getComputedStyle(e).backgroundColor : '';
      const hex = c => { const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(c || ''); return m ? '#' + [1, 2, 3].map(i => (+m[i]).toString(16).padStart(2, '0')).join('') : null; };
      t = hex(cs(document.querySelector('.appbar'))) || '#5B3A1E';
      b = hex(cs(document.body)) || hex(getComputedStyle(document.documentElement).getPropertyValue('--bg')) || '#F6F1E9';
    }
    const k = t + b; if (k === this._barKey) return; this._barKey = k;
    try { const P = this.plugin('GaznaBars') || this.cap.registerPlugin('GaznaBars'); P.set({ top: t, bottom: b }).catch(e => { this._barKey = null; console.warn('pb', e); }); } catch (e) { this._barKey = null; console.warn('pb', e); }
  },
  initBars() {
    this._barLight = null; this.syncBar(); this.paintBars();
    // while the app is in the background the window shows one flat colour (a PIN lock: lock brown; no PIN: page colour), so the blank frame after unlocking the phone is not split in a brown top half and a pale bottom half
    document.addEventListener('visibilitychange', () => {
      try {
        if (!this.cap) return;
        const P = this.plugin('GaznaBars') || this.cap.registerPlugin('GaznaBars');
        if (document.hidden) {
          const pin = typeof Auth !== 'undefined' && Auth.hasPin && Auth.hasPin();
          const cs = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
          const c = pin ? '#36200F' : (/^#[0-9a-f]{6}$/i.test(cs) ? cs : '#1C1712');
          this._barKey = null; P.set({ top: c, bottom: c }).catch(() => {});
        } else { this._barKey = null; setTimeout(() => this.paintBars(), 250); }
      } catch (e) { /* decoration only */ }
    });
    let q = 0; const run = () => { q = 0; this.syncBar(); this.paintBars(); };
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
