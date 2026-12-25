/** The document with only these fields, like Mongoose's `select('a b.c')`. */
export function pick<T extends object>(doc: T, fields: string): T {
  const names = fields.split(/\s+/).filter(Boolean);
  const own = new Set(['_id', ...names.map((name) => name.split('.')[0])]);
  return Object.fromEntries(
    Object.entries(doc)
      .filter(([key]) => own.has(key))
      .map(([key, value]) => {
        const inner = names
          .filter((name) => name.startsWith(`${key}.`))
          .map((name) => name.slice(key.length + 1))
          .join(' ');
        return [key, inner ? each(value, (v) => pick(v, inner)) : value];
      })
  ) as T;
}

/** The document without these fields, like a `$project` of zeros. */
export function omit<T extends object>(doc: T, fields: string[]): T {
  return Object.fromEntries(
    Object.entries(doc)
      .filter(([key]) => !fields.includes(key))
      .map(([key, value]) => {
        const inner = fields
          .filter((name) => name.startsWith(`${key}.`))
          .map((name) => name.slice(key.length + 1));
        return [key, inner.length ? each(value, (v) => omit(v, inner)) : value];
      })
  ) as T;
}

const each = (value: any, change: (item: any) => unknown): unknown =>
  Array.isArray(value)
    ? value.map((item) => each(item, change))
    : value && typeof value === 'object'
      ? change(value)
      : value;
