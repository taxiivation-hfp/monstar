// Serves demo/dist on 4400, unknown paths get 404.html/index.html like Pages
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const dist = path.resolve('demo/dist');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'text/xml', '.txt': 'text/plain' };
http.createServer((q, r) => { let f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html'); r.setHeader('content-type', T[path.extname(f)] ?? 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(4400);
