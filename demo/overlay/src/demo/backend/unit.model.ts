import type { IUnit } from '@features/units/unit.schema';
import { pick } from '../fields';
import { store } from '../store';

/** With the fields that only the backend's own code reads. */
type StoredUnit = Omit<IUnit, 'requisites'> & {
  requisites: IUnit['requisites'] & { written?: string[] };
};

/** Stands in for the Mongoose model under the backend code copied here. */
class Query {
  private key: '_id' | 'unitCode' = '_id';

  constructor(private fields: string) {}

  sort(by: { _id: 1 } | { unitCode: 1 }) {
    this.key = 'unitCode' in by ? 'unitCode' : '_id';
    return this;
  }

  lean() {
    return this;
  }

  async exec(): Promise<StoredUnit[]> {
    const { key, fields } = this;
    const { units } = await store();
    return [...units]
      .sort((a, b) => (a[key] < b[key] ? -1 : 1))
      .map((unit) => pick(unit, fields) as StoredUnit);
  }
}

export default {
  schema: {} as StoredUnit,

  /** Only the planner's: every unit in order, with these fields. */
  aggregate: async <T>(
    steps: { $sort?: { unitCode: 1 }; $project?: Record<string, unknown> }[]
  ): Promise<T[]> => {
    const wanted = Object.entries(
      steps.find((step) => step.$project)?.$project ?? {}
    );
    const stored = wanted.filter(([, how]) => how === 1).map(([name]) => name);
    const worked = wanted.filter(([, how]) => how !== 1).map(([name]) => name);
    if (!stored.length || worked.join() !== 'reviewCount')
      throw new Error(`The demo cannot work out ${worked.join() || 'this'}`);
    const { units } = await store();
    return [...units]
      .sort((a, b) => (a.unitCode < b.unitCode ? -1 : 1))
      .map((unit) => ({
        ...pick(unit, stored.join(' ')),
        reviewCount: unit.reviews.length,
      })) as T[];
  },

  find: (_all: Record<string, never>, fields: string) => new Query(fields),

  findOne: ({ unitCode }: { unitCode: string }, fields: string) => ({
    lean: () => ({
      exec: async (): Promise<StoredUnit | null> => {
        const unit = (await store()).unit(unitCode);
        return unit ? (pick(unit, fields) as StoredUnit) : null;
      },
    }),
  }),
};
