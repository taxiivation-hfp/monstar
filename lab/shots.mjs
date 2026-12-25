// node shots.mjs <dist> <outdir> <width>: every route and state, one PNG each
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { api } from './data.mjs';
const [dist, out, W, only] = process.argv.slice(2); const w = +W; const h = { 390: 844, 768: 1024, 1440: 900 }[w];
mkdirSync(out, { recursive: true });
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const csp = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url))).routes[0].headers['Content-Security-Policy'];
let mode = ''; const unknown = new Set();
const srv = http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'); const u = decodeURIComponent(url.pathname);
  if (u.startsWith('/api/')) { const a = api(u, mode, url.searchParams); if (!a) return; if (a[0] === 404 && !Object.keys(a[1]).length && !mode.includes('empty')) unknown.add(u); r.writeHead(a[0], { 'content-type': 'application/json' }); return r.end(JSON.stringify(a[1])); }
  // Vercel serves this one, not the build
  if (u === '/_vercel/insights/script.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(''); }
  if (u === '/stub/a.svg') { r.writeHead(200, { 'content-type': 'image/svg+xml', 'access-control-allow-origin': '*' }); return r.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#7069d1"/><circle cx="5" cy="4" r="2" fill="#fff"/></svg>'); }
  let f = join(dist, u); if (!extname(f) || !existsSync(f)) f = join(dist, 'index.html');
  r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'content-security-policy': csp }); r.end(readFileSync(f));
}).listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
const BASE = 'http://127.0.0.1:' + srv.address().port;
const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox', '--font-render-hinting=none'] });
const fonts = new Map(); const log = {};
const open = async (path, m) => {
  mode = m;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'en-AU', timezoneId: 'Australia/Melbourne' });
  await ctx.addInitScript(() => {
    // Rotating texts and autoplay stand still, the date and dice are fixed
    const si = window.setInterval; window.setInterval = (f, t, ...a) => (t >= 3000 ? 0 : si(f, t, ...a));
    const now = +new Date('2026-12-25T02:00:00Z'); const D = Date; const t0 = D.now();
    window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(now + D.now() - t0); } static now() { return now + D.now() - t0; } };
    let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  });
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', (e) => p.errs.push('error ' + String(e).slice(0, 200)));
  p.on('console', (c) => c.type() === 'error' && !/Failed to load resource|google/i.test(c.text()) && p.errs.push('console ' + c.text().slice(0, 200)));
  await p.route((u) => u.hostname !== '127.0.0.1', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname.startsWith('fonts.')) { if (!fonts.has(u.href)) { const a = await r.fetch({ maxRetries: 5 }); fonts.set(u.href, { status: a.status(), headers: a.headers(), body: await a.body() }); } return r.fulfill(fonts.get(u.href)); }
    if (u.hostname === 'accounts.google.com') return r.fulfill({ contentType: 'text/javascript', body: "window.google={accounts:{id:{initialize(){},renderButton(e){e.innerHTML='<div role=\"button\"></div>'},prompt(){}}}}" });
    if (u.hostname === 'api.github.com') return r.fulfill({ json: ['wombat', 'quokka', 'platypus'].map((login, i) => ({ login, type: 'User', contributions: 90 - i * 25, avatar_url: BASE + '/stub/a.svg', html_url: 'https://example.com' })), headers: { 'access-control-allow-origin': '*' } });
    if (r.request().resourceType() === 'image') return r.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#557"/></svg>' });
    return r.abort();
  });
  await p.goto(BASE + path); await p.waitForTimeout(1100); await p.evaluate(() => document.fonts.ready);
  return p;
};
const L = (p, s) => p.locator(s);
const click = async (p, s, i = 0) => { await L(p, s).nth(i).click({ timeout: 4000 }); await p.mouse.move(1, 1); await p.waitForTimeout(700); };
// old and new PrimeNG class names, so the same steps drive both builds
const S = { select: ':is(.p-dropdown,.p-select)', multi: ':is(p-multiselect,p-multiSelect)', sw: ':is(p-inputswitch,p-inputSwitch,p-toggleswitch)', opt: ':is(.p-dropdown-item,.p-select-option,.p-multiselect-item,.p-multiselect-option)' };
const SEARCH = 'p-autocomplete input';
const next = async (p, n) => { for (let i = 0; i < n; i++) { await p.keyboard.press(']'); await p.waitForTimeout(1200); } };
const review = async (p) => { await L(p, 'p-button').filter({ hasText: 'Review' }).first().click({ timeout: 4000 }); await p.mouse.move(1, 1); await p.waitForTimeout(1200); };
const scenes = [
  ['home', '/', ''], ['home-in', '/', 'in'], ['home-loading', '/', 'slow'],
  ['home-faq-open', '/', '', async (p) => { for (let i = 0; i < 4; i++) await click(p, 'app-faq :is(.p-accordion-header-link,.p-accordionheader)', i); }],
  ['home-carousel-next', '/', '', (p) => click(p, ':is(.p-carousel-next,.p-carousel-next-button)')],
  ['auth', '/auth', ''], ['auth-loading', '/auth', 'slow'],
  ['list', '/list', ''], ['list-loading', '/list', 'slow'], ['list-empty', '/list', 'empty'],
  ['list-sort-open', '/list', '', async (p) => { await p.keyboard.press('Control+f'); await p.waitForTimeout(900); }, 1],
  ['list-semester-open', '/list', '', (p) => click(p, S.multi, 0), 1],
  ['list-semester-picked', '/list', '', async (p) => { await click(p, S.multi, 0); await click(p, S.opt, 0); await click(p, S.opt, 2); }, 1],
  ['list-campus-open', '/list', '', (p) => click(p, S.multi, 1), 1],
  ['list-switch-on', '/list', '', async (p) => { await click(p, S.sw, 0); await click(p, S.sw, 2); }, 1],
  ['list-page-2', '/list', '', async (p) => { await click(p, ':is(.p-paginator-page)', 1); await L(p, 'p-paginator').scrollIntoViewIfNeeded(); await p.waitForTimeout(600); }, 1],
  ['list-rows-open', '/list', '', async (p) => { await L(p, 'p-paginator').scrollIntoViewIfNeeded(); await click(p, 'p-paginator ' + S.select); }, 1],
  ['list-tooltip', '/list', '', async (p) => { await L(p, 'app-unit-card :is(p-chip,span.p-chip)').filter({ hasText: '+3' }).first().hover({ timeout: 4000 }); await p.waitForTimeout(900); }, 1],
  ['list-card-hover', '/list', '', async (p) => { await L(p, 'app-unit-card .unit-code').first().hover(); await p.waitForTimeout(600); }, 1],
  ['list-focus', '/list', '', async (p) => { await p.keyboard.press('Control+k'); await p.waitForTimeout(500); }, 1],
  ['unit', '/unit/fit1008', ''], ['unit-in', '/unit/fit1008', 'in'], ['unit-loading', '/unit/fit1008', 'slow'], ['unit-empty', '/unit/fit1008', 'in,empty'],
  ['unit-sort-open', '/unit/fit1008', '', async (p) => { await L(p, 'p-button').filter({ hasText: 'Sort' }).click(); await p.mouse.move(1, 1); await p.waitForTimeout(700); }, 1],
  ['unit-tooltip', '/unit/fit1008', '', async (p) => { await L(p, 'p-button').filter({ hasText: 'Sort' }).hover(); await p.waitForTimeout(700); }, 1],
  ['unit-menu', '/unit/fit1008', 'in,mine', async (p) => { await L(p, '.review-card').first().hover(); await click(p, '.top-right-button'); }, 1],
  ['unit-delete-open', '/unit/fit1008', 'in,mine', async (p) => { await L(p, '.review-card').first().hover(); await L(p, '.top-right-button').first().click({ timeout: 4000 }); await p.waitForTimeout(700); await p.getByText('Delete', { exact: true }).first().click({ timeout: 4000 }); await p.mouse.move(1, 1); await p.waitForTimeout(900); }, 1],
  ['unit-review-title', '/unit/fit1008', 'in,empty', review, 1],
  ['unit-review-description', '/unit/fit1008', 'in,empty', async (p) => { await review(p); await next(p, 1); }, 1],
  ['unit-review-semester', '/unit/fit1008', 'in,empty', async (p) => { await review(p); await next(p, 2); }, 1],
  ['unit-review-year', '/unit/fit1008', 'in,empty', async (p) => { await review(p); await next(p, 3); }, 1],
  ['unit-review-rating', '/unit/fit1008', 'in,empty', async (p) => { await review(p); await next(p, 4); await p.keyboard.press('7'); await p.waitForTimeout(300); }, 1],
  ['unit-review-submit', '/unit/fit1008', 'in,empty', async (p) => { await review(p); await next(p, 7); }, 1],
  ['unit-toast', '/unit/fit1008', 'in,mine', async (p) => { mode = 'fail'; await L(p, '.review-card').first().hover(); await click(p, '.top-right-button'); await L(p, 'text="Delete"').first().click({ timeout: 4000 }); await p.waitForTimeout(500); await L(p, ':is(.p-confirm-popup,.p-confirmpopup) button').first().click({ timeout: 4000 }); await p.waitForTimeout(700); }, 1],
  ['map', '/map/fit1008', ''],
  ['map-tooltip', '/map/fit1008', '', async (p) => { await L(p, 'p-toolbar p-button').first().hover(); await p.waitForTimeout(700); }, 1],
  ['jobs', '/jobs', ''], ['jobs-loading', '/jobs', 'slow'], ['jobs-empty', '/jobs', 'empty'],
  ['jobs-detail', '/jobs', '', (p) => click(p, '.job-card', 1), 1],
  ['jobs-status-open', '/jobs', '', (p) => click(p, 'p-toolbar ' + S.select, 0), 1],
  ['user-in', '/user/bartholomew', 'in'], ['user', '/user/bartholomew', ''], ['user-loading', '/user/bartholomew', 'slow'],
  ['about', '/about', ''], ['changelog', '/changelog', ''], ['privacy', '/privacy', ''], ['terms', '/terms-and-conditions', ''], ['404', '/nothing-here', ''],
  ['sidebar', '/list', 'in', async (p) => { await p.keyboard.press('Control+s'); await p.waitForTimeout(700); }, 1],
  ['bell', '/list', 'in', (p) => click(p, '.bell'), 1],
  ['nav-tooltip', '/list', '', async (p) => { await L(p, '.navbar-brand').hover(); await p.waitForTimeout(700); }, 1],
  // Only with feat/planner merged in
  ['planner', '/planner', ''], ['planner-loading', '/planner', 'slow'],
  ['planner-focus', '/planner', '', async (p) => { await L(p, SEARCH).focus(); await p.waitForTimeout(500); }],
  ['planner-search-open', '/planner', '', async (p) => { await L(p, SEARCH).pressSequentially('FIT', { delay: 60 }); await L(p, ':is(.p-autocomplete-item,.p-autocomplete-option)').nth(2).waitFor({ timeout: 4000 }); await p.waitForTimeout(700); }, 1],
  ['planner-picked', '/planner', '', async (p) => { for (const c of ['FIT1001', 'FIT2001', 'FIT1002']) { await L(p, SEARCH).pressSequentially(c, { delay: 60 }); await p.waitForTimeout(600); await p.keyboard.press('Enter'); await p.waitForTimeout(500); } if (await L(p, SEARCH).inputValue()) throw new Error('the box kept its text'); await p.locator('body').click({ position: { x: 1, y: 1 } }); if (!(await L(p, '[app-planned-unit]').count())) throw new Error('no unit was added'); }],
  ['planner-campus-open', '/planner', '', async (p) => { await click(p, S.multi, 0); await click(p, S.opt, 0); }, 1],
];
for (const [name, path, m, act, fold] of scenes) {
  if (only ? !new RegExp(only).test(name) : name.startsWith('planner')) continue;
  let p; const e = (log[name] = { errors: [] });
  try {
    p = await open(path, m);
    if (act) try { await act(p); } catch (x) { e.failed = String(x).split('\n')[0].slice(0, 160); }
    await p.waitForLoadState('networkidle', { timeout: 1500 }).catch(() => {});
    // Differences kept on purpose, put back to prove nothing hides behind them
    if (process.env.UNDO) { await p.addStyleTag({ content: 'p-button:has(>button:disabled){opacity:.6}.p-toggleswitch:has(input:focus) .p-toggleswitch-slider{outline:1px solid var(--primary-color);outline-offset:2px}' }); await p.waitForTimeout(300); }
    await p.screenshot({ path: join(out, `${name}.png`), fullPage: !fold, animations: 'disabled', caret: 'hide' });
    // Enough geometry to say why pixels moved
    e.boxes = await p.evaluate(() => [...document.querySelectorAll('[class*="p-"],[class*="pi "],h1,h2,p,input,textarea')].filter((x) => /(^|\s)p-/.test(x.className?.baseVal ?? x.className) || !x.className).slice(0, 260).map((x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x); return [x.tagName.toLowerCase(), String(x.className?.baseVal ?? x.className).replace(/ng-\S+/g, '').trim().slice(0, 60), Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10, c.padding, c.margin, c.font.slice(0, 70), c.color, c.backgroundColor, c.border.slice(0, 40), c.borderRadius, c.boxShadow.slice(0, 60)].join('|'); }));
    e.errors = p.errs;
  } catch (x) { e.failed = String(x).slice(0, 200); }
  await p?.context().close();
  if (e.failed || e.errors.length) console.log(w, name, e.failed ?? '', e.errors.join(' ; '));
}
if (unknown.size) console.log(w, 'API paths without a stub:', [...unknown].join(' '));
writeFileSync(join(out, 'log.json'), JSON.stringify(log));
await browser.close(); srv.close(); process.exit(0);
