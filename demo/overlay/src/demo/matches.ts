/**
 * Tells whether a document matches a MongoDB query. Knows only the operators
 * the backend's buildFilterQuery writes, and throws on any other, so a new
 * filter cannot be ignored without anyone noticing.
 */
export function matches(doc: any, query: Record<string, any>): boolean {
  return Object.entries(query).every(([key, condition]) =>
    key === '$or'
      ? condition.some((q: any) => matches(doc, q))
      : test(doc[key], condition)
  );
}

function test(value: any, condition: any): boolean {
  if (condition === null || typeof condition !== 'object')
    return Array.isArray(value)
      ? value.includes(condition)
      : (value ?? null) === condition;

  return Object.entries<any>(condition).every(([operator, operand]) => {
    switch (operator) {
      case '$regex':
        return new RegExp(operand, condition.$options).test(value ?? '');
      case '$options':
        return true;
      case '$in':
        return operand.some((o: any) => test(value, o));
      case '$eq':
        return test(value, operand);
      case '$ne':
        return !test(value, operand);
      case '$gt':
        return value > operand;
      case '$gte':
        return value >= operand;
      case '$lt':
        return value < operand;
      case '$lte':
        return value <= operand;
      case '$not':
        return !test(value, operand);
      case '$exists':
        return (value !== undefined) === operand;
      case '$size':
        return Array.isArray(value) && value.length === operand;
      case '$elemMatch':
        return (
          Array.isArray(value) && value.some((item) => matches(item, operand))
        );
      default:
        throw new Error(`The demo does not know the ${operator} operator`);
    }
  });
}
