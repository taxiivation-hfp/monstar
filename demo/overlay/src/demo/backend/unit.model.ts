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
