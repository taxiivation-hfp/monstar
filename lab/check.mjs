// Serves the built app with a mock API and drives headless Chrome over CDP.
import http from 'node:http';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join } from 'node:path';
const [dist, out] = process.argv.slice(2);
const user = { _id: 'u1', username: 'abcd0001', email: 'abcd0001@student.monash.edu', isGoogleUser: true, googleID: null, reviews: ['r1'], admin: false, likedReviews: [], dislikedReviews: [], notifications: [] };
const review = { _id: 'r1', title: 'Good unit', description: 'Saved text', semester: 'First semester', grade: null, year: 2026, overallRating: 4, relevancyRating: 4, facultyRating: 4, contentRating: 4, likes: 1, dislikes: 0, author: user, unit: 'x1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
const unit = { _id: 'x1', unitCode: 'fit1045', name: 'Algorithms', description: 'd', reviews: [review], avgOverallRating: 4, avgRelevancyRating: 4, avgFacultyRating: 4, avgContentRating: 4, level: 1, creditPoints: 6, school: 's', offerings: [], requisites: { permission: false, prerequisites: [], corequisites: [], prohibitions: [], cpRequired: 0 }, tags: [] };
let writes = [];
const api = (req) => {
  const p = req.url.split('?')[0].replace('/api/v2', '');
  if (req.method !== 'GET' && !p.endsWith('/refresh')) { writes.push(`${req.method} ${p}`); return [500, { message: 'mock failure' }]; }
  if (p.endsWith('csrf-token')) return [200, { csrfToken: 't', token: 't' }];
  if (p === '/users/validate') return [200, { message: 'ok', data: user }];
  if (p === '/units/fit1045') return [200, unit];
  if (p === '/units/popular') return [500, { message: 'mock failure' }];
  if (p === '/units/zzz5000') return [500, { message: 'mock failure' }];
  if (p.startsWith('/units/') && !p.endsWith('required-by')) return [404, { message: 'Unit not found' }];
  return [200, []];
};
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) { const [s, b] = api(req); res.writeHead(s, { 'content-type': 'application/json' }); return res.end(JSON.stringify(b)); }
  let f = join(dist, decodeURIComponent(req.url.split('?')[0]));
  if (!extname(f) || !existsSync(f)) f = join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(4873, '127.0.0.1');
const prof = mkdtempSync(join(out, 'chrome-'));
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--remote-debugging-port=9873', `--user-data-dir=${prof}`, '--no-first-run', '--window-size=1280,900', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = true;
const kill = setTimeout(() => { console.log('TIMEOUT'); chrome.kill(); process.exit(1); }, 120000);
try {
  let t; for (let i = 0; i < 60 && !t; i++) { await wait(500); t = await fetch('http://127.0.0.1:9873/json').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null); }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let n = 0; const pend = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)(d.result ?? d); pend.delete(d.id); } };
  const cdp = (method, params = {}) => new Promise((r) => { pend.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const ev = async (e) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
  const until = async (e) => { for (let i = 0; i < 40; i++) { if (await ev(`return !!(${e})`)) return true; await wait(250); } return false; };
  const say = (name, pass, extra = '') => { ok &&= !!pass; console.log(`${pass ? 'PASS' : 'FAIL'} ${name} ${extra}`); };
  const shot = async (name) => writeFileSync(join(out, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
  const go = async (p) => { await cdp('Page.navigate', { url: 'http://127.0.0.1:4873' + p }); await wait(1500); };
  const key = async (k, code, vk, text) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, text }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await wait(500); };
  const at = (sel, txt) => ev(`const el=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>!${JSON.stringify(txt ?? '')}||e.textContent.trim()===${JSON.stringify(txt ?? '')}); if(!el) return null; el.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,300)); const b=el.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2}`);
  const click = async (sel, txt) => { const p = await at(sel, txt); if (!p) throw new Error('missing ' + sel + ' ' + txt); await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p }); for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 }); await wait(700); };
  const tap = async (sel, txt) => { const p = await at(sel, txt); if (!p) throw new Error('missing ' + sel + ' ' + txt); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(900); };
  const gap = `(()=>{const a=document.querySelector('.p-confirm-popup')?.getBoundingClientRect(),b=document.querySelector('.top-right-button').getBoundingClientRect();return a&&Math.round(Math.min(Math.abs(a.top-b.bottom),Math.abs(b.top-a.bottom)))})()`;
  const deletes = () => writes.filter((w) => w.startsWith('DELETE')).length;
  const steps = {
    mouse: async () => {
      await go('/unit/fit1045'); await until(`document.querySelector('.top-right-button')`);
      await click('.top-right-button'); await click('.p-menuitem-link', 'Delete');
      say('mouse: popup opens, nothing deleted', await until(`document.querySelector('.p-confirm-popup')`) && deletes() === 0, `gap to button ${await ev(`return ${gap}`)}px`);
      await shot('mouse-popup');
      await click('.p-confirm-popup button', 'Delete');
      say('mouse: one DELETE after confirming, failure toast', deletes() === 1 && await until(`document.querySelector('.p-toast-message-error')?.textContent.includes('Review not deleted')`));
      await shot('delete-failed');
    },
    keyboard: async () => {
      writes = []; await go('/unit/fit1045'); await until(`document.querySelector('.top-right-button')`);
      let hit = false; for (let i = 0; i < 80 && !hit; i++) { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); hit = await ev(`return document.activeElement.matches('.top-right-button')`); }
      say('keyboard: Tab reaches the menu button and it is visible', hit && await ev(`return getComputedStyle(document.querySelector('.top-right-button')).opacity==='1'`));
      await key(' ', 'Space', 32, ' '); await key('ArrowDown', 'ArrowDown', 40); await key('ArrowDown', 'ArrowDown', 40); await key(' ', 'Space', 32, ' ');
      say('keyboard: focus lands on Cancel', await ev(`return document.activeElement.textContent.trim()==='Cancel'`) && deletes() === 0);
      await shot('keyboard-popup'); await key('Escape', 'Escape', 27);
      say('keyboard: Escape closes and returns focus', await ev(`return !document.querySelector('.p-confirm-popup')&&document.activeElement.matches('.top-right-button')`) && deletes() === 0);
    },
    touch: async () => {
      writes = []; await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
      await go('/user/abcd0001'); await go('/unit/fit1045'); await until(`document.querySelector('.top-right-button')`);
      await tap('.top-right-button'); await tap('.p-menuitem-link', 'Delete');
      say('touch: popup opens inside the screen', await ev(`const b=document.querySelector('.p-confirm-popup')?.getBoundingClientRect(); return b&&b.left>=0&&b.right<=innerWidth`) && deletes() === 0);
      await shot('touch-popup'); await tap('.p-confirm-popup button', 'Cancel');
      say('touch: Cancel closes without deleting', await ev(`return !document.querySelector('.p-confirm-popup')`) && deletes() === 0);
      await cdp('Emulation.clearDeviceMetricsOverride'); await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    },
    notFound: async () => { await go('/unit/xxx9999'); say('unknown unit: 404 page, same address', await until(`document.body.textContent.includes('404 Not Found')`) && await ev(`return location.pathname`) === '/unit/xxx9999'); await shot('unknown-unit'); },
    unit500: async () => { await go('/unit/zzz5000'); say('unit 500: message, no skeleton', await until(`document.body.textContent.includes('could not be loaded')`) && await ev(`return !document.querySelector('p-skeleton')`)); await shot('unit-500'); },
    home: async () => { await go('/'); say('home 500: message, no skeleton', await until(`document.body.textContent.includes('No popular units to show')`) && await ev(`return !document.querySelector('p-skeleton')`)); await ev(`document.querySelector('.popular-units-header').scrollIntoView()`); await shot('home-500'); },
    signIn: async () => { await go('/auth'); await until(`document.querySelector('app-auth')`); await ev(`ng.getComponent(document.querySelector('app-auth')).onGoogleCredential('x')`); say('sign-in failure toast', await until(`document.querySelector('.p-toast-message-error')?.textContent.includes('Error signing in')`)); await shot('sign-in'); },
  };
  for (const [name, run] of Object.entries(steps)) try { await run(); } catch (e) { say(name, false, e.message); }
} catch (e) { ok = false; console.log('ERROR', e.stack); }
clearTimeout(kill); chrome.kill(); srv.close(); await wait(1500); try { rmSync(prof, { recursive: true, force: true }); } catch {}
console.log(ok ? 'ALL PASS' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
