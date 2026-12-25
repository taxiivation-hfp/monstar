import { readdirSync, readFileSync, statSync } from 'node:fs'; import { join, extname } from 'node:path'; import { brotliCompressSync, gzipSync } from 'node:zlib';
const d = process.argv[2]; const t = {}; const add = (k, b) => { t[k] ??= { files: 0, raw: 0, gzip: 0, br: 0 }; t[k].files++; t[k].raw += b.length; t[k].gzip += gzipSync(b, { level: 9 }).length; t[k].br += brotliCompressSync(b).length; };
const html = readFileSync(join(d, 'index.html'), 'utf8');
for (const f of readdirSync(d)) { const p = join(d, f); if (!statSync(p).isFile() || !['.js', '.css'].includes(extname(f))) continue; const b = readFileSync(p); add('all ' + extname(f), b); if (html.includes(f)) add('initial ' + extname(f), b); }
console.log(JSON.stringify(t, null, 1));
