// frontend.mts CASES OUT: answers the cases that the original leaves to the browser, with its own code. compare.sh
// copies this into frontend/ and runs it with tsx.
import { readFileSync, writeFileSync } from 'node:fs';

await import('@angular/compiler'); // Angular's packages finish compiling when they load
const load = async (path: string) => {
  const it = await import(path);
  return { ...(it.default ?? {}), ...it };
};
const { shortPeriodNames, fullPeriodName } = await load('./src/app/features/units/unit-card/teaching-periods.ts');
const { compareTwoStrings, buildOrgLogoMap } = await load('./src/app/features/jobs/string-similarity.ts');
const { RatingComponent } = await load('./src/app/features/reviews/rating/rating.component.ts');
const { GetUnitService } = await load('./src/app/features/units/get-unit.service.ts');

/** A click on one half of a star, which is 20 wide. */
const clickAt = (x: number) => ({
  preventDefault() {},
  stopPropagation() {},
  clientX: 100 + x,
  currentTarget: { getBoundingClientRect: () => ({ left: 100, width: 20 }) },
});
const orNull = (run: () => string) => {
  try {
    return run();
  } catch {
    return null;
  }
};

const FUNCTIONS: Record<string, (...args: any[]) => unknown> = {
  star: (rating, index) => {
    const it = new RatingComponent();
    it.rating = rating / 2;
    return ['empty', 'half', 'full'].indexOf(it.getStarType(index));
  },
  click: (rating, index, left) => {
    const it = new RatingComponent();
    it.rating = rating / 2;
    it.onStarClick(clickAt(left ? 5 : 15), index);
    return it.rating * 2;
  },
  periods: (names) => shortPeriodNames(names.map((period: string) => ({ period }))),
  full_period: (name) => fullPeriodName(name),
  similar: (a, b) => compareTwoStrings(a, b),
  logos: (organisations, logos) => {
    const map = buildOrgLogoMap(
      organisations.map((organisation: string) => ({ organisation })),
      logos.map((organisation: string, i: number) => ({ organisation, logoUrl: String(i) }))
    );
    return organisations.map((it: string) => {
      const url = map.get(it.toLowerCase().trim());
      return url === undefined ? null : Number(url);
    });
  },
  map: ({ unitCode, name, prerequisites }, parents) => {
    const service = Object.create(GetUnitService.prototype);
    const it = service.assembleUnitMap({ unitCode, name, requisites: { prerequisites } }, parents);
    return {
      nodes: it.nodes.map((n: any) => [n.id, n.label, n.data.type, n.data.name]),
      edges: it.edges.map((e: any) => [e.id, e.source, e.target, e.data.type]),
      before: it.prerequisiteUnitCodes,
      needed: it.prerequisiteNumReq,
      after: it.parentUnitCodes,
    };
  },
  number: (text) => orNull(() => JSON.stringify(JSON.parse(text))),
  json: (text) => orNull(() => JSON.stringify(JSON.parse(text))),
};

const [cases, out] = process.argv.slice(2);
const answers = [];
for (const line of readFileSync(cases, 'utf8').split('\n')) {
  if (!line) continue;
  const [name, ...args] = JSON.parse(line);
  let answer = '';
  if (FUNCTIONS[name]) {
    try {
      answer = JSON.stringify(FUNCTIONS[name](...args));
    } catch (error) {
      answer = JSON.stringify({ throws: String(error) });
    }
  }
  answers.push(answer);
}
writeFileSync(out, answers.join('\n') + '\n');
