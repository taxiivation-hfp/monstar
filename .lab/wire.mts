// usage: tsx wire.ts <backendDir>  -- drives the REAL cloudinary SDK in that checkout against a local fake API
import http from 'node:http';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const dir = process.argv[2];
const require = createRequire(dir + '/package.json');
const log: any[] = [];
let mode = 'ok';
process.on('unhandledRejection', (e) => log.push(['UNHANDLED', String((e as any)?.message ?? e)]));
const api = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  const entry: any = { url: req.url };
  const reply = (code: number, body: any) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
  if (mode === 'early') { entry.early = true; log.push(entry); req.once('data', () => reply(400, { error: { message: 'File size too large' } })); req.on('data', () => {}); return; }
  req.on('data', (c) => chunks.push(c));
  req.on('aborted', () => { entry.incomplete = true; log.push(entry); });
  req.on('end', () => {
    const b = req.headers['content-type']!.split('boundary=')[1];
    entry.parts = Buffer.concat(chunks).toString('latin1').split('--' + b).join('--B');
    log.push(entry);
    if (mode === '400') return reply(400, { error: { message: 'Image file format gif not allowed' } });
    if (mode === '413') return reply(413, 'too big');
    if (mode === '500') return reply(500, { error: { message: 'boom' } });
    reply(200, { secure_url: 'https://x/user_avatars/abc.png', bytes: 9, public_id: 'user_avatars/abc', result: 'ok' });
  });
}).listen(0);
await new Promise((r) => api.once('listening', r));
process.env.CLOUDINARY_URL = `cloudinary://k:s@c?upload_prefix=http://127.0.0.1:${(api.address() as any).port}`;
if (process.argv[3] !== 'nocreds') Object.assign(process.env, { CLOUDINARY_CLOUD_NAME: 'c', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's' });
Date.prototype.getTime = ((o) => function (this: Date) { return 1700000000000; })(0) as any;
const { storage, orgStorage, destroyByUrl } = await import(pathToFileURL(dir + '/src/infrastructure/storage/cloudinary.ts').href);
if (process.argv[3] === 'nocreds') require('cloudinary').v2.config({ cloud_name: undefined, api_key: undefined, api_secret: undefined });
const express = require('express'); const multer = require('multer');
const app = express();
for (const [n, st] of [['a', storage], ['o', orgStorage]] as any) app.post('/' + n, multer({ storage: st }).single('f'), (q: any, r: any) => r.json({ path: q.file.path, size: q.file.size, filename: q.file.filename }));
app.use((e: any, _q: any, r: any, _n: any) => r.status(e.statusCode || e.status || 500).json({ message: e.message || 'Internal Server Error' }));
const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
const send = async (p: string, m: string, size = 9, extra = false) => {
  mode = m; const f = new FormData(); f.append('f', new Blob([Buffer.alloc(size, 'z')]), 'me & "you".png'); if (extra) f.append('g', new Blob(['q']), 'g.png');
  const r = await fetch(base + p, { method: 'POST', body: f }); log.push(['RES', p, m, r.status, await r.text()]);
};
await send('/a', 'ok'); await send('/a', 'ok'); await send('/o', 'ok');
await send('/a', '400'); await send('/a', '500'); await send('/a', '413'); await send('/a', 'early', 12e6); await send('/a', 'ok', 9, true);
mode = 'ok';
if (process.argv[3] !== 'nocreds') log.push(['DESTROY', await destroyByUrl('https://res.cloudinary.com/c/image/upload/v1/user_avatars/old.png', 'user_avatars').then((r: any) => r.result)]);
{
  mode = 'ok'; const before = log.length; const net = await import('node:net');
  const c = net.connect(srv.address().port); c.on('error', () => {});
  c.write('POST /a HTTP/1.1\r\nHost: x\r\nContent-Type: multipart/form-data; boundary=x\r\nContent-Length: 99999\r\n\r\n--x\r\nContent-Disposition: form-data; name="f"; filename="a.png"\r\n\r\npartial');
  await new Promise((r) => setTimeout(r, 500)); c.destroy(); await new Promise((r) => setTimeout(r, 1000));
  log.push(['DISCONNECT', 'completed Cloudinary calls: ' + (log.length - before)]);
}
console.log(JSON.stringify(log, null, 1)); process.exit(0);
