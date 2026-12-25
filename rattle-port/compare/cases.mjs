// cases.mjs OUT [SEED]: writes made-up inputs, one JSON array [function, ...arguments] per line.
//
// Most inputs are near an edge: a valid text with one change, a table's names, equal and nearly equal things. The last
// ones come from the scraped units in the repository.
import { readFileSync, writeFileSync } from 'node:fs';

const [out, seed = '1'] = process.argv.slice(2);
let state = Number(seed) >>> 0;
// mulberry32
function random() {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const below = (n) => Math.floor(random() * n);
const pick = (all) => all[below(all.length)];
const chance = (p) => random() < p;
const many = (most, make) => Array.from({ length: below(most + 1) }, make);
const text = (letters, most) => many(most, () => pick(letters)).join('');

const LOWER = [...'abcdefghijklmnopqrstuvwxyz'];
const LETTERS = [...LOWER, ...LOWER.map((c) => c.toUpperCase())];
const DIGITS = [...'0123456789'];
const SPACES = [' ', '\t', '\n', '\r', '\v', '\f'];
const ASCII = Array.from({ length: 127 }, (_, i) => String.fromCharCode(i + 1));
// Letters whose case or length changes, spaces that only Unicode has, and one outside the 16-bit range
const OTHER = ['é', 'É', 'ß', 'İ', 'ı', 'K', 'Σ', 'ς', 'ñ', '\u00a0', '\u3000', '\ufeff', '\u0085', '\u200b', '…', '日', '😀'];

/** The text with up to `most` characters added, dropped or replaced. */
function change(it, most, letters = ASCII) {
  const all = [...it];
  for (let left = below(most + 1); left > 0; left--) {
    const at = below(all.length + 1);
    const put = chance(0.1) ? pick(OTHER) : pick(letters);
    pick([() => all.splice(at, 1), () => all.splice(at, 0, put), () => all.splice(at, 1, put)])();
  }
  return all.join('');
}
const exactly = (n, letters) => Array.from({ length: n }, () => pick(letters)).join('');

const cases = [];
const add = (count, make) => {
  for (let i = 0; i < count; i++) cases.push(make());
};

// ---- Identity

const student = () => `${exactly(4, LETTERS)}${exactly(4, DIGITS)}@student.monash.edu`;
const staff = () => `${pick(LETTERS)}${text(LETTERS, 9)}.${pick(LETTERS)}${text(LETTERS, 9)}@monash.edu`;
const email = () => {
  const it = pick([student, staff])();
  return chance(0.4) ? it : change(it, 2, [...'aZ09.@- \n', ...LOWER]);
};
add(4000, () => ['login', email()]);
add(3000, () => ['default_name', chance(0.5) ? change(student(), 3) : `${text([...LOWER, ...DIGITS, '.'], 12)}@gmail.com`]);
add(4000, () => {
  const inside = chance(0.5) ? exactly(pick([1, 2, 3, 4, 19, 20, 21]), LETTERS) : change(text([...LETTERS, ' '], 24), 2);
  return ['username', text(SPACES, 2) + inside + text(SPACES, 2)];
});
add(1000, () => ['expiry', pick([0, 999, 1000, below(2 ** 31), Math.floor(random() * 4e12)])]);
add(1000, () => {
  const ids = [exactly(24, [...'0123456789abcdef']), exactly(24, [...'0123456789abcdef'])];
  return ['may_change', ids[0], chance(0.5), pick(ids)];
});

// ---- Ratings: averages in tenths of a star, and the rest in halves

add(4000, () => ['average', many(pick([1, 3, 40, 300]), () => below(51))]);
for (let rating = 0; rating <= 10; rating++) {
  for (let index = 0; index < 5; index++) {
    cases.push(['star', rating, index], ['click', rating, index, true], ['click', rating, index, false]);
  }
}

// ---- Teaching periods

const source = readFileSync(new URL('../../frontend/src/app/features/units/unit-card/teaching-periods.ts', import.meta.url), 'utf8');
const table = [...source.matchAll(/^ {2}'([^']+)': '([^']+)',$/gm)].map((it) => [it[1], it[2]]);
if (table.length < 40) throw new Error(`read only ${table.length} teaching periods`);
const period = () => {
  const row = pick(table);
  if (chance(0.6)) return row[0];
  if (chance(0.3)) return row[1];
  if (chance(0.03)) return pick(['constructor', 'toString', '__proto__', 'valueOf']);
  return chance(0.5) ? change(row[pick([0, 1])], 2) : text([...'abcABC 12é'], 8);
};
add(8000, () => ['periods', many(9, period)]);
add(3000, () => ['full_period', period()]);
for (const [full, short] of table) cases.push(['periods', [full]], ['full_period', full], ['full_period', short]);

// ---- Similarity

const NAMES = ['Atlassian', 'Canva', 'Optiver', 'IMC Trading', 'Commonwealth Bank', 'Jane Street', 'Google', 'ANZ', 'aaaa', 'aa', 'a', ''];
const name = () => {
  const it = chance(0.8) ? pick(NAMES) : text([...'abAB '], 7);
  const cased = chance(0.3) ? it.toUpperCase() : it;
  return change(cased, pick([0, 1, 1, 2, 4]), [...'abcXYZ .&', '\v']);
};
add(10000, () => ['similar', name(), name()]);
add(6000, () => ['logos', many(5, name), many(8, name)]);

// ---- Requisites

const CODES = ['FIT1008', 'FIT1045', 'FIT1054', 'FIT2085', 'MAT1830', 'ENG1005', 'BMS5305', 'ETX5441'];
const code = () => {
  const it = chance(0.8) ? pick(CODES) : `${exactly(3, [...'ABZ'])}${exactly(4, DIGITS)}`;
  if (chance(0.85)) return it;
  return pick([it + ' ', it + '\t\t', ' ' + it, it.toLowerCase(), it.slice(0, 4) + '…', it.slice(0, 5), 'C2001', '', 'D' + it, it + '1', change(it, 2)]);
};
const units = (most) => many(most, code);
const listed = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} or ${all.at(-1)}`);
const needs = () => {
  const message = `You must have ${pick(['passed', 'enrolled in'])} ${pick(['1', '2', '12', 'at least 6', 'any', '1234'])} of the following units: ${listed(units(5))}`;
  return chance(0.8) ? message : change(message, 3, [...': ,or1A']);
};
const TITLES = [
  ['Prohibited unit', () => `You cannot take ${listed(units(3))}${pick(['', '.'])}`],
  ['Have not enrolled in a unit', needs],
  ['Have not completed enough units', needs],
  ['Have not passed enough units', needs],
  ['Missing corequisites', needs],
  ['Not enough passed credit points', () => `Need ${pick([6, 24, 48, 144, 1000])} credit points${pick(['', ' in 2 years'])}`],
  ['Not enough enrolled credit points', () => `Need ${pick(['24', 'some'])} credit points`],
  ['Permission is required for this unit', () => ''],
  ['Duplicate unit', () => 'FIT1008'],
];
const rule = () => {
  const [title, describe] = pick(TITLES);
  return [chance(0.97) ? title : change(title, 1), describe()];
};
// The scraper makes no handbook group without units
const formatted = () => ({ NumReq: pick([1, 1, 2, 3]), units: [code(), ...units(3)] });
add(8000, () => ['refine', many(6, rule)]);
add(8000, () => [
  'merge',
  code(),
  chance(0.3) ? null : many(6, rule),
  { prohibitions: units(5), prerequisites: many(2, formatted), corequisites: many(2, formatted) },
]);
const container = (depth) => ({
  parent_connector: pick([{ value: 'OR' }, { value: 'AND' }, { value: 'AND' }, {}]),
  relationships: units(4).map((it) => ({ academic_item_code: it })),
  containers: depth === 0 ? [] : many(3, () => container(depth - 1)),
});
add(8000, () => [
  'handbook',
  {
    requisites: many(3, () => ({
      requisite_type: { value: pick(['prohibitions', 'prerequisite', 'prerequisite', 'corequisite', 'other']) },
      container: many(2, () => container(below(4))),
    })),
  },
]);

// ---- The unit map

const unitOf = (unitCode, prerequisites = []) => ({ unitCode, name: `Unit ${unitCode}`, prerequisites });
add(3000, () => ['map', unitOf(code(), many(3, formatted)), units(4).map((it) => unitOf(it))]);
const scraped = JSON.parse(readFileSync(new URL('../../backend/src/docs/sample-data/processed_units.json', import.meta.url), 'utf8'));
for (const [unitCode, unit] of Object.entries(scraped)) {
  const { prerequisites } = unit.requisites;
  const parents = many(3, () => unitOf(pick(CODES)));
  cases.push(['map', { unitCode, name: unit.title, prerequisites }, parents]);
  cases.push(['periods', (unit.offerings ?? []).map((it) => it.period)]);
}

// ---- JSON

const number = () =>
  pick([
    () => String(below(1000) - 500),
    () => String(random()),
    () => `${below(100)}.${exactly(1 + below(20), DIGITS)}`,
    () => `${pick(['', '-'])}${1 + below(9)}${pick(['', `.${exactly(1 + below(18), DIGITS)}`])}${pick(['e', 'E'])}${pick(['', '+', '-'])}${below(330)}`,
    () => `${1 + below(9)}${exactly(below(25), DIGITS)}`,
    // Halfway between two doubles, or close to it
    () => String((2n ** 53n + BigInt(below(1000))) * 2n ** BigInt(below(12)) + BigInt(below(3))),
    () => pick(['0', '-0', '0.0', '-0.0e5', '1e21', '1e-7', '999999999999999999999', '5e-324', '2e-324', '3e-324', '1.7976931348623157e308', '1.7976931348623159e308', '4.9406564584124654e-324', '2.2250738585072011e-308', '01', '1.', '-']),
  ])();
const string = () =>
  `"${many(8, () =>
    pick([
      () => pick(LETTERS),
      () => pick(OTHER),
      () => pick(['\\n', '\\"', '\\\\', '\\/', '\\b', '\\f', '\\r', '\\t', '\\u0041', '\\u001f', '\\ud83d\\ude00', '\\u2028', '\u2028', '\u007f']),
    ])()
  ).join('')}"`;
const space = () => (chance(0.9) ? '' : pick([' ', '\n', '\t', '\r\n']));
const value = (depth) => {
  const kind = below(depth === 0 ? 4 : 6);
  if (kind === 0) return number();
  if (kind === 1) return string();
  if (kind < 4) return pick(['true', 'false', 'null', number()]);
  const items = many(4, () => space() + value(depth - 1) + space());
  if (kind === 4) return `[${items.join(',')}]`;
  // No key of digits only: JavaScript puts those first, and the port says that it doesn't.
  return `{${items.map((it) => `"${pick(LETTERS)}${pick(['', '1', '\\n'])}":${it}`).join(',')}}`;
};
add(10000, () => ['number', number()]);
add(10000, () => {
  const whole = space() + value(4) + space();
  return ['json', chance(0.7) ? whole : change(whole, 2, [...'{}[]",:\\019.eE+-tu \n'])];
});

writeFileSync(out, cases.map((it) => JSON.stringify(it) + '\n').join(''));
const counts = {};
for (const [of] of cases) counts[of] = (counts[of] ?? 0) + 1;
console.log(cases.length, 'cases', counts);
