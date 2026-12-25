// heads.mts OUT: compares the head of the port's pages (at PORT_AT) with what the original's own code makes of its head for
// the same data. That data is the port's API, which server.api.test.ts compares before. compare-server.sh copies this into
// frontend/ and runs it with tsx. The original's code runs without a browser, so this gives it a head that only remembers.
import { appendFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

await import('@angular/compiler'); // Angular's packages finish compiling when they load
const load = async (path: string) => {
  const it = await import(path);
  return { ...(it.default ?? {}), ...it };
};
// The original's files get Angular by `require`, and `import` would load a second one, with a context of its own.
const { DestroyRef, runInInjectionContext } = createRequire(import.meta.url)('@angular/core');
const { of, Subject } = await load('rxjs');
const { SeoService } = await load('./src/app/shared/seo.service.ts');
const { HomeComponent } = await load('./src/app/features/home/home.component.ts');
const { UnitListComponent } = await load('./src/app/features/units/unit-list/unit-list.component.ts');
const { UnitOverviewComponent } = await load('./src/app/features/units/unit-overview/unit-overview.component.ts');
const { JobsBoardComponent } = await load('./src/app/features/jobs/jobs-board.component.ts');
const { JobService } = await load('./src/app/features/jobs/jobs.api.service.ts');
const { useCanonical } = await load('./src/app/shared/seo.service.ts');
const { AboutComponent } = await load('./src/app/features/info/about/about.component.ts');
const { ChangelogComponent } = await load('./src/app/features/info/changelog/changelog.component.ts');
const { PrivacyComponent } = await load('./src/app/features/info/privacy/privacy.component.ts');
const { TermsAndCondsComponent } = await load('./src/app/features/info/terms-and-conds/terms-and-conds.component.ts');

const PORT_AT = process.env.PORT_AT!;
const EXPECTED: [RegExp, string][] = [
  [/, google-site-verification: /, "it proves to Google who owns the original's address, which the port has no part in"],
  [/^list with a search, canonical: /, 'the original sets it before it reads the search from the address, so its line for a search never applies'],
];

// ---- A head
type Head = { title: string; tags: Record<string, string>; canonical: string; data: unknown[] };

const decode = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|amp|lt|gt|quot);/gi, (all, dec, hex) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' }[all.toLowerCase()]!
  );
const read = (html: string): Head => {
  const inside = /<head>([\s\S]*?)<\/head>/.exec(html)![1].replace(/<!--[\s\S]*?-->/g, '');
  const head: Head = { title: decode(/<title>([\s\S]*?)<\/title>/.exec(inside)![1]), tags: {}, canonical: '', data: [] };
  for (const [, tag, rest] of inside.matchAll(/<(meta|link)\b((?:[^>"]|"[^"]*")*)>/g)) {
    const about = Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, decode(value)]));
    if (tag === 'meta' && 'content' in about) {
      const key = about.property ? `property ${about.property}` : about.name;
      if (key in head.tags) throw new Error(`Two tags for ${key}`);
      head.tags[key] = about.content;
    }
    if (tag === 'link' && about.rel === 'canonical') head.canonical += about.href;
  }
  for (const [, text] of inside.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) head.data.push(JSON.parse(text));
  return head;
};

const usual = readFileSync('src/index.html', 'utf8');
/** The original's head after a page has changed it. */
const headOf = (change: (seo: any, inContext: <T>(run: () => T) => T) => void): Head => {
  const head = read(usual);
  const addData = (data: unknown) => void head.data.push(JSON.parse(JSON.stringify(data)));
  const seo = {
    set(title: string, tags: Record<string, string>, canonical?: string) {
      head.title = title;
      for (const [key, content] of Object.entries(tags)) head.tags[key.startsWith('og:') ? `property ${key}` : key] = String(content);
      if (canonical) head.canonical = canonical;
    },
    setCanonical: (href: string) => void (head.canonical = href),
    setJsonLd: addData,
  };
  (globalThis as any).document = {
    getElementById: () => null,
    createElement: () => ({}),
    head: { appendChild: (script: any) => addData(JSON.parse(script.textContent)) },
  };
  const injector = { get: (token: unknown) => (token === SeoService ? seo : token === DestroyRef ? { onDestroy() {} } : {}) };
  try {
    change(seo, (run) => runInInjectionContext(injector, run));
  } finally {
    delete (globalThis as any).document;
  }
  return head;
};

// ---- The comparison
const differences = new Map<string, string[]>();
const total = new Map<string, number>();
const report = (kind: string, path: string, what: string, port: unknown, original: unknown) => {
  const key = `${kind}, ${what}: port ${port === undefined ? 'absent' : typeof port}, original ${original === undefined ? 'absent' : typeof original}`;
  const show = (it: unknown) => JSON.stringify(it)?.slice(0, 300);
  differences.set(key, [...(differences.get(key) ?? []), `${path} port ${show(port)} original ${show(original)}`]);
};
const differ = (kind: string, path: string, at: string, port: any, original: any): void => {
  if (port && original && typeof port === 'object' && typeof original === 'object')
    for (const key of new Set([...Object.keys(port), ...Object.keys(original)]))
      differ(kind, path, Array.isArray(port) && at !== 'data' ? `${at}[]` : `${at}.${key}`, port[key], original[key]);
  else if (!Object.is(port, original)) report(kind, path, at, port, original);
};
const compare = async (kind: string, path: string, change: Parameters<typeof headOf>[0], status = 200) => {
  total.set(kind, (total.get(kind) ?? 0) + 1);
  const answer = await fetch(PORT_AT + path);
  if (answer.status !== status) return report(kind, path, 'status', answer.status, status);
  const [port, original] = [read(await answer.text()), headOf(change)];
  differ(kind, path, 'title', port.title, original.title);
  differ(kind, path, 'canonical', port.canonical, original.canonical);
  for (const key of new Set([...Object.keys(port.tags), ...Object.keys(original.tags)])) differ(kind, path, key, port.tags[key], original.tags[key]);
  differ(kind, path, 'data', port.data, original.data);
};
const ask = async (path: string): Promise<any> => (await fetch(PORT_AT + path)).json();
/** A component whose constructor didn't run, with only what the method needs */
const bare = (Class: any, fields: object) => Object.assign(Object.create(Class.prototype), fields);

await compare('home', '/', (seo) => bare(HomeComponent, { seo }).updateMetaTags());
await compare('pages without tags', '/auth', () => {});
await compare('pages without tags', '/nowhere', () => {}, 404);
for (const [path, Class] of [['/about', AboutComponent], ['/changelog', ChangelogComponent], ['/privacy', PrivacyComponent], ['/terms-and-conditions', TermsAndCondsComponent]])
  await compare('information', path, (_, inContext) => inContext(() => new Class({})));

for (const search of ['', 'fit', 'c++ & "x"', "l'été", '(a)*!~', '😀', ' a ', '100%', '<b>', 'a/b?c#d'])
  await compare(search ? 'list with a search' : 'list', `/list${search && `?search=${encodeURIComponent(search)}`}`, (seo) => {
    const filterData = { search: '' };
    const discovery = { filterData, loaded$: new Subject(), start: () => void (filterData.search = search) };
    const it = Object.create(UnitListComponent.prototype);
    Object.defineProperties(it, { seo: { value: seo }, discovery: { value: discovery } });
    it.ngOnInit();
  });

const raw = await ask('/api/v2/jobs');
await compare('jobs', '/jobs', (seo) => {
  const it = bare(JobsBoardComponent, { seo });
  it.updateMetaTags();
  bare(JobService, { http: { get: () => of(raw) } }).getAllJobs().subscribe((jobs: unknown) => it.injectJsonLd(jobs));
});

const pages = Array.from({ length: 100 }, (_, i) => `/api/v2/units/filter?sort=Alphabetic&limit=100&offset=${i * 100}`);
const units: any[] = [];
for (const path of pages) {
  const some = (await ask(path)).units;
  if (!some) break;
  units.push(...some);
}
const reviewed = (await ask('/api/v2/units/filter?showReviewed=true&limit=100')).units;
const some = [...reviewed, ...units.filter((_, i) => i % 25 === 0)];
for (const { unitCode, reviews } of some) {
  const unit = await ask(`/api/v2/units/${unitCode}?populateReviews=true&populateReviewsAuthor=true`);
  const kind = unit.reviews.length ? 'unit with reviews' : 'unit';
  await compare(kind, `/unit/${unitCode}`, (seo) => bare(UnitOverviewComponent, { seo }).updateMetaTags(unit));
}
for (const code of some.slice(0, 40).map((unit) => unit.unitCode).flatMap((code) => [code, code.toUpperCase()])) {
  // unit-map.component.ts calls this in its constructor, and its packages only load in a browser.
  const url = `/map/${code}?a=b`;
  const page = await fetch(PORT_AT + url);
  if (page.status === 200) await compare('map', url, (_, inContext) => inContext(() => useCanonical(url.split(/[?#]/)[0].toLowerCase())));
}

// ---- The report
const lines = [...total].map(([kind, count]) => `${count} page heads: ${kind}`);
let unexpected = 0;
for (const [key, examples] of differences) {
  const known = EXPECTED.find(([pattern]) => pattern.test(key));
  unexpected += known ? 0 : 1;
  lines.push(`\n${known ? `expected (${known[1]})` : 'UNEXPECTED'}, ${examples.length} times: ${key}`, ...examples.slice(0, known ? 1 : 5));
}
lines.push(`\n${unexpected} kinds of unexpected differences in the heads`);
appendFileSync(process.argv[2], `${lines.join('\n')}\n`);
for (const kind of ['unit with reviews', 'unit', 'jobs', 'map', 'list']) if (!total.get(kind)) throw new Error(`Nothing compared: ${kind}`);
process.exit(unexpected ? 1 : 0);
