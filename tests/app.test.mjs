// Runs before every APK build: the app is opened in Chrome with a stand-in for Android, used like a person would,
// and its own check from Settings is run. Any failure stops the build.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const WWW = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'www');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(WWW, path.normalize(p)), (e, data) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); res.end(data);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const mock = worst => `
const P = new Proxy({ addListener: () => Promise.resolve() }, { get: (t, k) => k === 'then' ? undefined : (t[k] || (() => Promise.resolve(
  k === 'meterStop' ? { frames: 10, late: 1, worst: ${worst}, at: 12, parts: [1, 2, 3, 4, 5], lateSum: [1, 2, 3, 4, 5, 60], phone: 'test', hz: 60 }
  : k === 'snap' ? { ok: true } : k === 'auto' ? { frames: 5, layout: 1, draw: 2, text: 1 } : k === 'probe' ? { possible: true, running: true, moved: true, opened: false } : {}))) });
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { GaznaList: P },
  registerPlugin: () => new Proxy({}, { get: (t, k) => k === 'then' ? undefined : (() => Promise.resolve({})) }) };`;

const SEED = () => {
  H.lang = 'ru'; LANG = 'ru'; let i = 1;
  for (const [ty, n] of [['manuscript', 120], ['printed', 60]]) for (let k = 1; k <= n; k++, i++)
    DB.records.push({ uuid: 'u' + i, id: i, inv: String(k), title: (k % 7 ? 'Книга ' : 'Диван ') + ty + ' ' + k, author: k % 3 ? 'Навои' : 'Физули', lang: 'тюрки', date: String(1500 + k), pages: k, scanned: k % 2 === 0, type: ty, ts: k, created: k });
  DB.records[4].pin = true; DB.reports = [{ id: 'f1', name: '2026', ts: 1, months: [{ id: 'm1', m: 3, rows: [], ts: 1 }] }];
  DB.rev++; UI.listKey = ''; refreshList();
};

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
async function open(worst) {
  const ctx = await browser.newContext({ viewport: { width: 384, height: 800 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.route(u => !u.href.startsWith(url), r => r.abort()); // nothing outside the app
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(mock(worst));
  await page.goto(url);
  await page.locator('button:has-text("Geç"), button:has-text("Пропустить")').first().click();
  await page.waitForTimeout(800);
  await page.evaluate(SEED);
  await page.waitForTimeout(1000);
  return { page, errors };
}
async function runCheck(worst) {
  const { page, errors } = await open(worst);
  const checks = await page.evaluate(() => selfCheck());
  assert.deepEqual(checks.filter(c => c.state === 'fail'), [], 'function checks');
  assert.ok(checks.filter(c => c.state === 'ok').length >= 9, 'most checks really ran: ' + JSON.stringify(checks));
  for (const lang of ['tk', 'en', 'ru']) {
    const r = await page.evaluate(l => { H.lang = l; LANG = l; return selfCheck(); }, lang);
    assert.deepEqual(r.filter(c => c.state === 'fail'), [], 'function checks, ' + lang);
  }
  await page.evaluate(() => { perfCheck(); });
  await page.waitForSelector('.mb .hint', { timeout: 600000 });
  const summary = await page.locator('.mb .hint').textContent();
  await page.locator('.mb button:has-text("Подробно")').click();
  await page.waitForTimeout(600);
  const full = await page.locator('.mb .hint').textContent();
  assert.deepEqual(errors, [], 'script errors');
  assert.ok(summary.includes('Всё работает правильно'), 'the check reports problems:\n' + summary);
  await page.context().close();
  return { summary, full };
}

// a kind the person switched off stays off after a restart, also when records of it were once deleted for good
async function typesStayOff() {
  const { page, errors } = await open(50);
  const bad = await page.evaluate(async () => {
    const out = [];
    for (const ty of TYPES.filter(k => k !== 'manuscript')) {
      const keep = DB.records.slice(), on = { ...H.types };
      DB.records = keep.filter(r => r.type !== ty);
      const r = { uuid: 'gone-' + ty, id: 9000, type: ty, title: 'x', created: 1, ts: 1 }; DB.records.push(r);
      const state = () => { H.types[ty] = false; syncTypes(); return H.types[ty]; };
      if (!state()) out.push(ty + ': a live record must switch the kind on');
      r.del = Date.now(); if (!state()) out.push(ty + ': a record in the bin must switch the kind on');
      purgeRecords([r]); if (state()) out.push(ty + ': a record deleted for good switched the kind on');
      DB.records = keep; H.types = on;
    }
    return out;
  });
  assert.deepEqual(bad, [], 'record kinds');
  assert.deepEqual(errors, [], 'script errors');
  await page.context().close();
}

let failed = false;
try {
  await typesStayOff();
  const [quick, slow] = await Promise.all([runCheck(50), runCheck(100)]); // nothing slow / everything slow
  assert.ok(quick.summary.includes('Повторяющихся задержек нет'), quick.summary);
  assert.deepEqual(quick.full.split('\n').filter(l => /\(×3\):/.test(l)), [], 'nothing slow: nothing is measured three times');
  console.log(quick.summary);
  assert.ok(slow.summary.includes('Задержки, которые повторяются'), slow.summary);
  console.log(slow.summary);
  console.log('OK');
} catch (e) { failed = true; console.error(e.message || e); }
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
