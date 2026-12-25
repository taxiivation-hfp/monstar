import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const dist = process.argv[2], out = process.argv[3];
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const unit = { _id: 'u1', unitCode: 'fit1008', name: 'Intro', description: 'd', school: 'Faculty of Law', level: 1, creditPoints: 6, offerings: [], reviews: [], tags: [], avgOverallRating: 0, handbookYear: 2027, requisites: { permission: false, prohibitions: [], corequisites: [], prerequisites: [], cpRequired: 0 } };
const user = { _id: 'me', username: 'sam', email: 's@student.monash.edu', reviews: [], likedReviews: [], dislikedReviews: [], notifications: [], profileImg: '', verified: true };
let last;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); const json = (c, b) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(b)); };
  if (u.pathname.endsWith('/units/filter')) { last = u.search; return json(200, { total: 1, units: [unit] }); }
  if (/csrf-token/.test(u.pathname)) return json(200, { csrfToken: 't' });
  if (/users\/validate/.test(u.pathname)) return json(200, { message: 'ok', data: user });
  if (/units\/(unit\/)?fit1008/i.test(u.pathname)) return json(200, unit);
  if (u.pathname.startsWith('/api/')) return json(200, []);
  let f = path.join(dist, u.pathname); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  r.writeHead(200, { 'content-type': mime[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome' });
const panel = (p, k) => p.evaluate((k) => { const e = document.querySelector(`.p-${k}-panel`), b = e.getBoundingClientRect(), w = e.querySelector(`.p-${k}-items-wrapper`), wb = w.getBoundingClientRect(); const rows = [...e.querySelectorAll(`.p-${k}-items li`)];
  return { left: b.left, right: b.right, view: innerWidth, pageScrollsSideways: document.documentElement.scrollWidth > innerWidth, listScrollsSideways: w.scrollWidth > w.clientWidth, rows: rows.length, rowHeight: rows[1]?.getBoundingClientRect().height, visibleWithoutScroll: rows.filter((x) => x.getBoundingClientRect().bottom <= wb.bottom + 1).map((x) => x.textContent.trim()), clipped: rows.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent.trim()) }; }, k);
for (const [name, width, height] of [['phone', 360, 740], ['desktop', 1300, 800]]) {
  const ctx = await browser.newContext({ viewport: { width, height } }); await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => console.log(name, 'pageerror', e.message.slice(0, 200)));
  const step = async (t, f) => { try { console.log(name, t, JSON.stringify(await f())); } catch (e) { console.log(name, t, 'FAILED', e.message.split('\n')[0]); await page.screenshot({ path: `${out}/${name}-failed.png` }); } };
  await step('old link', async () => { await page.goto(base + '/list?semester=Trimester%202&campus=Moe'); await page.locator('.results h2').waitFor(); await page.waitForTimeout(800); return [last, await page.locator('.pill').allInnerTexts()]; });
  for (const [i, m, pick] of [[0, 'semester', 'Monash Indonesia term 1'], [1, 'campus', 'Singapore']]) await step(m, async () => {
    await page.locator('p-multiselect').nth(i).click(); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}-${m}.png` });
    const info = await panel(page, 'multiselect'); const ticked = await page.locator('.p-multiselect-panel .p-highlight').allInnerTexts();
    await page.locator('.p-multiselect-item', { hasText: pick }).click(); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}-${m}-picked.png` });
    const query = last; await page.keyboard.press('Escape'); await page.mouse.click(5, 5); await page.waitForTimeout(500); return { info, ticked, query, url: page.url().replace(base, '') }; });
  await step('review form', async () => { await page.goto(base + '/unit/fit1008'); await page.waitForTimeout(1500); await page.getByRole('button', { name: /review/i }).first().click(); await page.waitForTimeout(900);
    for (let i = 0; i < 2; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(1200); }
    if (!(await page.locator('.p-dropdown-panel').count())) await page.locator('.p-dialog .p-dropdown').click(); await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${name}-review.png` }); const info = await panel(page, 'dropdown');
    await page.locator('.p-dropdown-item', { hasText: 'Teaching period 6' }).click(); await page.waitForTimeout(300); return { info, chosen: await page.locator('.p-dialog .p-dropdown-label').innerText() }; });
  await ctx.close();
}
await browser.close(); server.close();
