// Builds the static demo of MonSTAR: the real frontend, plus demo/overlay,
// which answers /api calls inside the browser. Nothing here ships to
// production, and this script never writes to frontend/ or backend/.
//
//   npm ci --prefix frontend && node demo/build.mjs   ->  demo/dist
//
// DEMO_BASE sets the path the site is served from (default /monstar/).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const demo = path.join(root, 'demo');
const work = path.join(demo, '.work');
const dist = path.join(demo, 'dist');
const base = process.env.DEMO_BASE ?? '/monstar/';
const read = (file) => fs.readFileSync(file, 'utf8');
const readJson = (file) =>
  JSON.parse(read(file).replace(/^\s*\/\*.*\*\/\s*$/gm, ''));
const writeJson = (file, data) => fs.writeFileSync(file, JSON.stringify(data));
const fail = (message) => {
  console.error(`demo build: ${message}`);
  process.exit(1);
};

/* ------------------- A copy of the frontend with the overlay ------------------ */

fs.rmSync(work, { recursive: true, force: true });
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'frontend'), work, {
  recursive: true,
  filter: (file) => !/[\\/](node_modules|dist|\.angular)$/.test(file),
});
fs.symlinkSync(
  path.join(root, 'frontend/node_modules'),
  path.join(work, 'node_modules'),
  'junction'
);

const replaced =
  'src/app/features/users/auth/auth-google-button/auth-google-button.component.ts';
if (!fs.existsSync(path.join(work, replaced)))
  fail(`${replaced} moved. Move its stand-in in demo/overlay as well`);
fs.cpSync(path.join(demo, 'overlay'), work, { recursive: true });

// The backend's own code filters, sorts and shapes the units. It reads them from
// the stand-ins in overlay/src/demo/backend
const academics = path.join(root, 'backend/src/domains/academics');
for (const file of [
  'unit.filterHelpers.ts',
  'unit.sortOptions.ts',
  'plannerCatalogue.ts',
  'unitIndex.service.ts',
])
  fs.copyFileSync(
    path.join(academics, 'units', file),
    path.join(work, 'src/demo/backend', file)
  );

// The checks on saved marks and plans, with what only a server has swapped out
let validator = read(
  path.join(
    root,
    'backend/src/domains/identity/users/student-save.validator.ts'
  )
);
for (const [from, to] of [
  ["'@shared/errors/errors'", "'./errors'"],
  [
    'Buffer.byteLength(JSON.stringify(checked))',
    'new Blob([JSON.stringify(checked)]).size',
  ],
]) {
  if (!validator.includes(from))
    fail(`no ${from} in student-save.validator.ts`);
  validator = validator.replace(from, to);
}
fs.writeFileSync(
  path.join(work, 'src/demo/backend/student-save.validator.ts'),
  validator
);

// Which years and ratings a review may hold
const numbers = read(path.join(academics, 'reviews/review.numbers.ts'));
for (const from of ["'@shared/errors/errors'", "'./review.types'"])
  if (!numbers.includes(from)) fail(`no ${from} in review.numbers.ts`);
fs.writeFileSync(
  path.join(work, 'src/demo/backend/review.numbers.ts'),
  numbers
    .replace("'@shared/errors/errors'", "'./errors'")
    .replace(
      /import type \{ IReview \} from '.\/review.types'/,
      "import type { DemoReview as IReview } from '../store'"
    )
);

// When a unit page shows how many reviews have each grade
const gradeCounts = read(path.join(academics, 'units/gradeCounts.ts'));
const gradesImport =
  "import { GRADES } from '@domains/academics/reviews/review.model';";
if (!gradeCounts.includes(gradesImport))
  fail('no import of GRADES in gradeCounts.ts');
const [grades] =
  /^export const GRADES = .+ as const;$/m.exec(
    read(path.join(academics, 'reviews/review.model.ts'))
  ) ?? fail('no GRADES in review.model.ts');
fs.writeFileSync(
  path.join(work, 'src/demo/backend/gradeCounts.ts'),
  gradeCounts.replace(gradesImport, grades)
);

// Which invisible characters a username may hold
const userService = read(
  path.join(root, 'backend/src/domains/identity/users/user.service.ts')
);
fs.writeFileSync(
  path.join(work, 'src/demo/backend/invisible.generated.ts'),
  ['INVISIBLE', 'NEEDED_INVISIBLE']
    .map((name) => {
      const [, rule] =
        new RegExp(`^const ${name} =\\s+(/.+/g?u);$`, 'm').exec(userService) ??
        fail(`no ${name} in user.service.ts`);
      return `export const ${name} = ${rule};\n`;
    })
    .join('')
);

// Which fields each answer has, taken from the backend's queries. A page that
// reads a field the backend no longer sends must break here too
const unitQueries = read(path.join(academics, 'units/unit.repository.ts'));
const reviewQueries = read(
  path.join(academics, 'reviews/review.repository.ts')
);
const fields = {
  NOT_ON_CARDS: [unitQueries, /NOT_ON_CARDS = \{([^}]*)\}/],
  INDEX_FIELDS: [unitQueries, /findAllForIndex\([^']*'([^']+)'/],
  REQUIRED_BY_FIELDS: [
    unitQueries,
    /findRequiredBy\([\s\S]*?'(unitCode[^']*)'/,
  ],
  PAGE_AUTHOR_FIELDS: [unitQueries, /path: 'author', select: '([^']+)'/],
  POPULAR_AUTHOR_FIELDS: [
    reviewQueries,
    /findMostLiked\([^']*'author',\s*'([^']+)'/,
  ],
  POPULAR_UNIT_FIELDS: [
    reviewQueries,
    /findMostLiked\([\s\S]*?'unit',\s*'([^']+)'/,
  ],
  USER_REVIEW_UNIT_FIELDS: [
    reviewQueries,
    /findByUserId\([^']*'unit',\s*'([^']+)'/,
  ],
};
fs.writeFileSync(
  path.join(work, 'src/demo/backend/fields.generated.ts'),
  Object.entries(fields)
    .map(([name, [code, pattern]]) => {
      const [, found] = pattern.exec(code) ?? fail(`no ${name} in the backend`);
      const value =
        name === 'NOT_ON_CARDS'
          ? [...found.matchAll(/([\w.]+)'?: 0/g)].map(([, field]) => field)
          : found;
      return `export const ${name} = ${JSON.stringify(value)};\n`;
    })
    .join('')
);

// Every file in overlay/src/demo/features registers its own routes
const features = fs
  .readdirSync(path.join(work, 'src/demo/features'))
  .filter((file) => file.endsWith('.ts'));
fs.writeFileSync(
  path.join(work, 'src/demo/features.generated.ts'),
  features
    .map((file) => `import './features/${file.replace(/\.ts$/, '')}';\n`)
    .join('') + 'export {};\n'
);

/* --------------------------------- Unit data -------------------------------- */

// The unit data has no written rules until the next scrape
const WRITTEN = {
  FIT3181: ['Your enrolment has to be approved first. (Made-up demo rule)'],
};

// Same mapping as UnitSyncService.toHandbookFields
const scraped = readJson(
  path.join(root, 'backend/src/docs/sample-data/processed_units.json')
);
const catalogue = Object.entries(scraped).map(([code, unit]) => ({
  unitCode: code.toLowerCase(),
  name: unit.title.trim(),
  level: unit.level,
  creditPoints: parseInt(unit.credit_points, 10),
  school: unit.school,
  academicOrg: unit.academic_org,
  scaBand: String(unit.sca_band),
  handbookYear: unit.handbook_year,
  offerings: unit.offerings ?? null,
  requisites: {
    permission: unit.requisites?.permission ?? false,
    prohibitions: unit.requisites?.prohibitions ?? [],
    corequisites: unit.requisites?.corequisites ?? [],
    prerequisites: unit.requisites?.prerequisites ?? [],
    cpRequired: unit.requisites?.cp_required ?? 0,
    written: unit.requisites?.written ?? WRITTEN[code],
  },
}));
fs.mkdirSync(path.join(work, 'public/demo'), { recursive: true });
writeJson(path.join(work, 'public/demo/units.json'), catalogue);

/* --------------------------------- index.html ------------------------------- */

const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https:",
  "connect-src 'self' https://api.github.com/repos/wiredmonash/monstar/contributors",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const indexFile = path.join(work, 'src/index.html');
fs.writeFileSync(
  indexFile,
  read(indexFile)
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<link\s+rel="canonical"[^>]*>/g, '')
    .replace(
      /<meta\s+(name|property)="(robots|google-site-verification|og:[^"]*|twitter:[^"]*)"[^>]*>/g,
      ''
    )
    .replace(/<title>.*?<\/title>/, '<title>MonSTAR, unofficial demo</title>')
    .replace(
      /<meta charset="utf-8" \/>/,
      `$&
    <meta name="robots" content="noindex, nofollow" />
    <meta name="demo-build" content="${process.env.GITHUB_SHA ?? 'local'}" />
    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
    )
);
for (const file of fs.readdirSync(path.join(work, 'public')))
  if (/^(sitemap.*|google.*\.html|robots\.txt|llms\.txt)$/.test(file))
    fs.rmSync(path.join(work, 'public', file));

/* ------------------------------------ Build --------------------------------- */

const tsconfig = readJson(path.join(work, 'tsconfig.json'));
writeJson(path.join(work, 'tsconfig.demo.json'), {
  extends: './tsconfig.app.json',
  compilerOptions: {
    // The copied backend files are not written for this rule
    noPropertyAccessFromIndexSignature: false,
    lib: [...tsconfig.compilerOptions.lib, 'dom.iterable'],
    paths: {
      ...tsconfig.compilerOptions.paths,
      '@vercel/analytics': ['demo/no-analytics.ts'],
      mongoose: ['demo/backend/mongoose.ts'],
    },
  },
  files: ['src/demo/main.ts'],
  include: ['src/**/*.d.ts'],
});

const angular = readJson(path.join(work, 'angular.json'));
const build = angular.projects.frontend.architect.build;
Object.assign(build.options, {
  browser: 'src/demo/main.ts',
  tsConfig: 'tsconfig.demo.json',
});
delete build.configurations.production.budgets;
writeJson(path.join(work, 'angular.json'), angular);

execFileSync(
  process.execPath,
  [
    path.join(root, 'frontend/node_modules/@angular/cli/bin/ng.js'),
    'build',
    '--base-href',
    base,
  ],
  {
    cwd: work,
    stdio: 'inherit',
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
  }
);

/* ------------------------- Deep links on GitHub Pages ----------------------- */

fs.cpSync(path.join(work, 'dist/frontend/browser'), dist, { recursive: true });
const index = read(path.join(dist, 'index.html'));

// Pages has no rewrites. It serves list.html for /list, and 404.html, with a
// 404 status, for paths it has no file for, such as /unit/fit1045.
const routes = read(path.join(work, 'src/app/app.routes.ts'));
for (const [, route] of routes.matchAll(/path: '([a-z][a-z-]*)'/g))
  fs.writeFileSync(path.join(dist, `${route}.html`), index);
fs.writeFileSync(path.join(dist, '404.html'), index);

/* ----------------------------------- Checks --------------------------------- */

if (!index.includes('content="noindex, nofollow"')) fail('noindex is missing');
if (!index.includes(`<base href="${base}"`)) fail('base href is wrong');
for (const file of fs.readdirSync(dist).filter((f) => /\.(js|html)$/.test(f)))
  if (
    /accounts\.google\.com|\.apps\.googleusercontent\.com/.test(
      read(path.join(dist, file))
    )
  )
    fail(`${file} still has Google sign-in in it`);

// The demo makes up its own people and reviews. Nothing comes from the backend's
// test fixtures
const fixtures = path.join(root, 'backend/src/shared/testing/fixtures');
const values = new Set();
const collect = (value, counts) => {
  if (typeof value === 'string') {
    if (counts(value)) values.add(value);
  } else if (value && typeof value === 'object')
    for (const item of Object.values(value)) collect(item, counts);
};
for (const [file, counts] of [
  ['users.json', (text) => text.length >= 6],
  // Shorter ones are titles, semesters and other everyday words
  ['reviews.json', (text) => text.length >= 24],
])
  if (fs.existsSync(path.join(fixtures, file)))
    collect(readJson(path.join(fixtures, file)), counts);
let scanned = 0;
for (const file of fs.readdirSync(dist, { recursive: true })) {
  if (!fs.statSync(path.join(dist, file)).isFile()) continue;
  scanned++;
  const text = read(path.join(dist, file));
  const found = [...values].filter((value) => text.includes(value)).length;
  if (found) fail(`${file} holds ${found} values of the backend's fixtures`);
}
console.log(
  `demo build: ${scanned} files, none of the ${values.size} fixture values`
);

console.log(
  `demo build: ${dist}, ${catalogue.length} units, served at ${base}`
);
