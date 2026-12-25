// node compare.mjs <before> <after> <out> <width>: pixel by pixel, threshold 0 for "any", 0.1 for "visible"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
const [a, b, out, w] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const read = (f) => PNG.sync.read(readFileSync(f)); const rows = [];
for (const f of readdirSync(a).filter((f) => f.endsWith('.png'))) {
  let x, y; try { x = read(join(a, f)); y = read(join(b, f)); } catch { rows.push({ name: f, missing: true }); continue; }
  const W = Math.max(x.width, y.width), H = Math.max(x.height, y.height); let any = 0, seen = 0, max = 0; let box = [W, H, 0, 0];
  const d = new PNG({ width: W * 3 + 20, height: H }); d.data.fill(60);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = (img) => (i < img.width && j < img.height ? (j * img.width + i) * 4 : -1); const pa = p(x), pb = p(y); let delta = 255;
    if (pa >= 0 && pb >= 0) delta = Math.max(Math.abs(x.data[pa] - y.data[pb]), Math.abs(x.data[pa + 1] - y.data[pb + 1]), Math.abs(x.data[pa + 2] - y.data[pb + 2]));
    if (delta) any++; if (delta > 16) { seen++; box = [Math.min(box[0], i), Math.min(box[1], j), Math.max(box[2], i), Math.max(box[3], j)]; } if (delta > max) max = delta;
    const put = (off, r, g, bl) => { const o = (j * d.width + i + off) * 4; d.data[o] = r; d.data[o + 1] = g; d.data[o + 2] = bl; d.data[o + 3] = 255; };
    if (pa >= 0) put(0, x.data[pa], x.data[pa + 1], x.data[pa + 2]); if (pb >= 0) put(W + 10, y.data[pb], y.data[pb + 1], y.data[pb + 2]);
    const g = pb >= 0 ? (y.data[pb] + y.data[pb + 1] + y.data[pb + 2]) / 12 : 0; delta > 16 ? put(2 * W + 20, 255, 40, 80) : delta ? put(2 * W + 20, 90, 90, 0) : put(2 * W + 20, g, g, g);
  }
  if (seen) writeFileSync(join(out, f), PNG.sync.write(d));
  rows.push({ name: f.replace('.png', ''), any, seen, pct: +((100 * seen) / (W * H)).toFixed(3), max, size: [x.width, x.height, y.width, y.height].join(' '), box: seen ? box.join(',') : '' });
}
writeFileSync(join(out, 'compare.json'), JSON.stringify(rows));
console.log(`width ${w}: ${rows.length} pairs, ${rows.filter((r) => !r.missing && !r.any).length} identical, ${rows.filter((r) => r.seen).length} with visible difference`);
for (const r of rows.sort((p, q) => (q.pct ?? 100) - (p.pct ?? 100))) if (r.missing || r.any) console.log([r.name, r.missing ? 'MISSING' : `${r.pct}%`, `any ${r.any}`, `>16 ${r.seen}`, `max ${r.max}`, r.size, r.box].join('  '));
// A comparison with holes is not a pass
if (!rows.length || rows.some((r) => r.missing)) process.exitCode = 1;
