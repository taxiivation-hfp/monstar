import fs from 'fs';
import path from 'path';
import { isDeepStrictEqual } from 'util';

import 'dotenv/config';

import type { ScrapedUnit, UnitAssessments } from './assessments.types';
import { findHurdles, readAssessments } from './findHurdles';

const UNITS_PER_REQUEST = 10;

const [scrapeFile, folder] = process.argv.slice(2);
const scrape: Record<string, ScrapedUnit> = JSON.parse(
  fs.readFileSync(scrapeFile, 'utf-8')
);
const file = path.join(
  folder,
  `${Object.values(scrape)[0].handbook_year}.json`
);
const before: Record<string, UnitAssessments> = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, 'utf-8'))
  : {};
const units: Record<string, UnitAssessments> = {};
const unread: [string, UnitAssessments][] = [];

for (const code of Object.keys(scrape).sort()) {
  const unit = readAssessments(scrape[code]);
  const same =
    before[code]?.rules === unit.rules &&
    isDeepStrictEqual(before[code].assessments, unit.assessments);

  if (same) units[code] = before[code];
  else if (unit.review.length > 0) unread.push([code, unit]);
  else units[code] = unit;
}

const save = () =>
  fs.writeFileSync(
    file,
    `${JSON.stringify(Object.fromEntries(Object.entries(units).sort()), null, 2)}\n`
  );

save();
for (let i = 0; i < unread.length; i += UNITS_PER_REQUEST) {
  const batch = Object.fromEntries(unread.slice(i, i + UNITS_PER_REQUEST));
  Object.assign(units, await findHurdles(batch));
  save();
}

const toReview = Object.keys(units).filter(
  (code) => units[code].review.length > 0
);
console.log(
  `${toReview.length} units need a person to check their hurdles: ${toReview.sort().join(', ')}`
);
