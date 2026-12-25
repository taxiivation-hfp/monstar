// node run.mjs <distDir> <label>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const [dist, label] = process.argv.slice(2);
const SORTS = ['Alphabetic', 'Most Reviews', 'Highest Overall', 'Lowest Overall'];
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const names = ['fit1008', 'law1111', 'acb1120'];
let log = [];
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  const json = (c, b) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(b)); };
  if (u.pathname.endsWith('/units/filter')) {
    // same rule as unit.controller.ts getPaginated
    const sort = u.searchParams.get('sort') ?? 'Alphabetic'; const ok = SORTS.includes(sort);
    log.push({ sort, faculty: u.searchParams.getAll('faculty'), semesters: u.searchParams.getAll('semesters'), campuses: u.searchParams.getAll('campuses'), status: ok ? 200 : 400 });
    if (!ok) return json(400, { error: 'Invalid sort' });
    const list = u.searchParams.getAll('faculty').length ? ['law1111'] : names;
    return json(200, { total: list.length, units: list.map((c) => ({ _id: c, unitCode: c, name: c, description: 'd', school: 'Faculty of Law', level: 1, creditPoints: 6, offerings: [], reviews: [], tags: [], avgOverallRating: 0, handbookYear: 2027 })) });
  }
  if (u.pathname.startsWith('/api/')) return json(401, { error: 'no' });
  let f = path.join(dist, u.pathname); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  r.writeHead(200, { 'content-type': mime[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const step = async (name, fn, opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 800 } });
  if (opts.saved !== undefined) await ctx.addInitScript((v) => { if (!sessionStorage.seeded) { localStorage.setItem('sortBy', v); sessionStorage.seeded = '1'; } }, opts.saved);
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(6000); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 150)));
  log = [];
  const state = async () => { await page.waitForTimeout(700); return JSON.stringify({ last: log.at(-1), n: log.length, url: page.url().replace(base, ''), h2: (await page.locator('.results h2').innerText()).replace(/\s+/g, ' '), box: await page.evaluate(() => { const e = document.querySelector('#sortByDropdown input, #sortByDropdown [role=combobox]'); return e && (e.value ?? e.textContent.trim()); }), saved: await page.evaluate(() => localStorage.getItem('sortBy')), open: await page.locator('.p-dropdown-panel').count(), focus: await page.evaluate(() => document.activeElement.getAttribute('role') || document.activeElement.tagName) }); };
  try { await page.goto(base + (opts.url ?? '/list')); await page.locator('.results h2').waitFor(); await page.waitForTimeout(800); await fn(page, async (t) => console.log(`[${label}] ${name} | ${t}:`, await state())); }
  catch (e) { console.log(`[${label}] ${name} | FAILED:`, e.message.split('\n')[0]); }
  if (errs.length) console.log(`[${label}] ${name} | page errors:`, errs);
  await ctx.close();
};
const box = (p) => p.locator('#sortByDropdown input, #sortByDropdown [role=combobox]').first();
const law = (p) => p.locator('.tile', { hasText: 'Law' }).click();
await step('issue steps: clear box, pick Law', async (p, s) => { await box(p).click(); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); await s('cleared'); await p.keyboard.press('Tab'); await law(p); await s('picked Law'); });
await step('type zzz', async (p, s) => { await box(p).click(); await p.keyboard.press('Control+A'); await p.keyboard.type('zzz'); await s('typed'); await p.keyboard.press('Tab'); await law(p); await s('picked Law'); });
await step('mouse pick', async (p, s) => { await p.locator('#sortByDropdown .p-dropdown-trigger').click(); await p.locator('.p-dropdown-item', { hasText: 'Lowest Overall' }).click(); await s('picked'); await p.screenshot({ path: `${label}-picked.png` }); await p.locator('#sortByDropdown .p-dropdown-trigger').click(); await p.waitForTimeout(400); await p.screenshot({ path: `${label}-open.png` }); });
await step('arrows + enter', async (p, s) => { await box(p).focus(); await p.keyboard.press('ArrowDown'); await s('opened'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await s('picked'); });
await step('type to jump', async (p, s) => { await box(p).focus(); await p.keyboard.type('low'); await p.keyboard.press('Enter'); await s('low+enter'); });
await step('ctrl+f, escape, ctrl+k', async (p, s) => { await p.keyboard.press('Control+F'); await s('ctrl+f'); await p.keyboard.press('Control+F'); await s('ctrl+f again'); await p.keyboard.press('Control+F'); await p.keyboard.press('Control+K'); await s('ctrl+k'); });
await step('ctrl+f then pick', async (p, s) => { await p.keyboard.press('Control+F'); await p.waitForTimeout(300); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await s('picked'); });
await step('escape closes', async (p, s) => { await p.keyboard.press('Control+F'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await s('escaped'); });
for (const v of ['abc', '']) await step(`saved "${v}"`, async (p, s) => { await s('opened'); await law(p); await s('picked Law'); await p.reload(); await p.waitForTimeout(800); await s('reloaded'); }, { saved: v });
for (const v of ['', 'abc']) await step(`url sort="${v}"`, async (p, s) => { await s('opened'); await law(p); await s('picked Law'); }, { url: '/list?sort=' + v });
await step('semester + campus typing', async (p, s) => { for (const i of [0, 1]) { console.log('   text inputs in picker', i, await p.locator('p-multiselect').nth(i).locator('input').evaluateAll((e) => e.map((x) => ({ type: x.type, readonly: x.readOnly })))); await p.locator('p-multiselect').nth(i).click(); await p.keyboard.type('zzz'); await p.keyboard.press('Backspace'); await s('typed in picker ' + i); await p.keyboard.press('Escape'); await p.waitForTimeout(300); } });
await browser.close(); server.close();
