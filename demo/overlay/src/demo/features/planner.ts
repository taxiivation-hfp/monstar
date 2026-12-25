import type { CatalogueResponse } from '@features/planner/engine/catalogue';
import type { IUnit } from '@features/units/unit.schema';
import { route } from '../router';

const orNone = <T>(list: T[]) => (list.length ? list : undefined);

const toGroups = (groups: IUnit['requisites']['prerequisites']) =>
  orNone(groups.map(({ NumReq, units }) => ({ need: NumReq ?? 1, units })));

// Same shape as the backend's plannerCatalogue.ts
route('GET', '/units/planner', ({ db }): CatalogueResponse => {
  const units = [...db.units].sort((a, b) =>
    a.unitCode < b.unitCode ? -1 : 1
  );
  return {
    year: Math.max(...units.map((unit) => unit.handbookYear ?? 0)),
    units: units.map(({ requisites, ...unit }) => {
      const offerings: Record<string, string[]> = {};
      for (const { period, location } of unit.offerings ?? []) {
        offerings[period] ??= [];
        if (!offerings[period].includes(location))
          offerings[period].push(location);
      }
      return {
        code: unit.unitCode.toUpperCase(),
        name: unit.name,
        creditPoints: unit.creditPoints,
        offerings: Object.keys(offerings).length ? offerings : undefined,
        prerequisites: toGroups(requisites.prerequisites),
        corequisites: toGroups(requisites.corequisites),
        prohibitions: orNone(requisites.prohibitions),
        cpRequired: requisites.cpRequired || undefined,
        permission: requisites.permission || undefined,
        discontinued: unit.discontinued || undefined,
      };
    }),
  };
});
