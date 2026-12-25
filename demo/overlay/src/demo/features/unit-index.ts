import type {
  IndexColumns,
  LiveUnits,
} from '@features/units/unit-list/unit-index';
import { route } from '../router';

/** Gives each new value the next number. */
const ids = () => {
  const values: string[] = [];
  const known = new Map<string, number>();
  const idOf = (value: string) => {
    if (!known.has(value)) known.set(value, values.push(value) - 1);
    return known.get(value)!;
  };
  return { idOf, values };
};

// Same shape as the backend's unitIndex.service.ts
route('GET', '/units/index', ({ db: { units } }): IndexColumns => {
  const [schools, periods, locations, offerings] = [ids(), ids(), ids(), ids()];
  const offeringsOf = (unit: (typeof units)[number]) => {
    if (!unit.offerings) return null;
    const pairs = unit.offerings.map(
      (o) => `${periods.idOf(o.period)},${locations.idOf(o.location)}`
    );
    return [...new Set(pairs)].flatMap((pair) => pair.split(',').map(Number));
  };

  return {
    codes: units.map((unit) => unit.unitCode),
    names: units.map((unit) => unit.name),
    levels: units.map((unit) => unit.level),
    school: units.map((unit) => schools.idOf(unit.school)),
    offering: units.map((unit) =>
      offerings.idOf(JSON.stringify(offeringsOf(unit)))
    ),
    years: units.map((unit) => unit.handbookYear ?? 0),
    discontinued: units.flatMap((unit, i) => (unit.discontinued ? [i] : [])),
    schools: schools.values,
    periods: periods.values,
    locations: locations.values,
    offerings: offerings.values.map((set) => JSON.parse(set)),
  };
});

route(
  'GET',
  '/units/live',
  ({ db }): LiveUnits =>
    Object.fromEntries(
      db.units
        .filter((unit) => unit.reviews.length || unit.tags?.length)
        .map((unit): [string, LiveUnits[string]] => [
          unit.unitCode,
          [unit.reviews.length, unit.avgOverallRating, unit.tags ?? []],
        ])
    )
);
