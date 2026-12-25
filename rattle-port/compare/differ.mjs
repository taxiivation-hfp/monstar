// differ.mjs CASES PORT ORIGINAL... : compares the port's answers with the original's, and prints every kind of
// difference with examples. Each answer file has one line of JSON for each case, empty if it has no such function.
// Fails if a case got no answer, or if ASCII inputs differ in a way that isn't in EXPECTED.
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const [casesFile, portFile, ...originalFiles] = process.argv.slice(2);
const lines = (file) => readFileSync(file, 'utf8').replace(/\n$/, '').split('\n');
const cases = lines(casesFile);
const port = lines(portFile);
const originals = originalFiles.map(lines);
for (const [i, all] of [port, ...originals].entries()) {
  if (all.length !== cases.length) throw new Error(`${[portFile, ...originalFiles][i]} has ${all.length} answers to ${cases.length} cases`);
}

const throws = (it) => it !== null && typeof it === 'object' && 'throws' in it;
const wellFormed = (it) =>
  typeof it === 'string'
    ? it.toWellFormed()
    : Array.isArray(it)
      ? it.map(wellFormed)
      : it !== null && typeof it === 'object'
        ? Object.fromEntries(Object.entries(it).map(([key, value]) => [wellFormed(key), wellFormed(value)]))
        : it;
const same = isDeepStrictEqual;
/** What the port says that it does differently, by function: whether that explains the whole difference. */
const EXPECTED = {
  // Go panics on a message without a colon, and the port skips it
  refine: (original) => throws(original),
  merge: (original) => throws(original),
  // The table is a plain object there, so these names find what every object has
  periods: (_original, _ported, names) => names.some((it) => it in {}),
  // Rust's text has no lone surrogate, so it becomes U+FFFD
  json: (original, ported, text) => same(JSON.stringify(wellFormed(JSON.parse(text))), ported) && original !== null,
  // The port puts only ASCII letters in upper case
  map: (original, ported) => same(JSON.parse(JSON.stringify(original).toUpperCase()), JSON.parse(JSON.stringify(ported).toUpperCase())),
  // The port adds whole tenths, and the original doubles
  average: (original, ported) => Math.abs(original - ported) < 1e-12,
  // Such an email can't log in, so no account gets this name. The port cuts bytes.
  default_name: (_original, _ported, email) => /[^\x00-\x7f]/.test(email),
};

const kinds = new Map();
const total = {};
let missing = 0;
for (let i = 0; i < cases.length; i++) {
  const [name, ...args] = JSON.parse(cases[i]);
  const given = originals.map((all) => all[i]).filter((it) => it !== '');
  const count = (total[name] ??= { cases: 0, same: 0 });
  count.cases++;
  if (given.length !== 1 || port[i] === '') {
    missing++;
    continue;
  }
  const original = JSON.parse(given[0]);
  const ported = JSON.parse(port[i]);
  if (isDeepStrictEqual(original, ported)) {
    count.same++;
    continue;
  }
  const ascii = /^[\x00-\x7f]*$/.test(cases[i]) ? 'ASCII' : 'other text';
  const known = EXPECTED[name]?.(original, ported, ...args) ? 'expected' : 'UNEXPECTED';
  const kind = `${name}, ${ascii}, ${known}${throws(original) ? ', the original throws' : ''}`;
  if (!kinds.has(kind)) kinds.set(kind, []);
  kinds.get(kind).push({ case: cases[i], original: given[0], port: port[i] });
}

console.table(total);
const short = (it) => (it.length > 700 ? it.slice(0, 700) + '...' : it);
for (const [kind, all] of [...kinds].sort()) {
  console.log(`\n${all.length} x ${kind}`);
  all.sort((a, b) => a.case.length - b.case.length);
  for (const it of all.slice(0, 12)) console.log(`  case     ${short(it.case)}\n  original ${short(it.original)}\n  port     ${short(it.port)}`);
}
writeFileSync('differences.json', JSON.stringify(Object.fromEntries([...kinds].map(([kind, all]) => [kind, all.slice(0, 200)])), null, 1));
const bad = [...kinds].filter(([kind]) => kind.includes('ASCII') && kind.includes('UNEXPECTED')).length;
console.log(`\n${cases.length} cases, ${missing} without an answer, ${bad} kinds of unexpected differences on ASCII text`);
process.exitCode = missing || bad ? 1 : 0;
