import { DemoUser, Store, store } from './store';

export interface Call {
  /** The `:name` parts of the path */
  params: Record<string, string>;
  query: URLSearchParams;
  body: any;
  db: Store;
  /** The signed-in user, or null */
  user: DemoUser | null;
  /** The signed-in user. Answers 401 when there is none */
  needUser(): DemoUser;
}

type Handler = (call: Call) => unknown;

/** Throw this for any answer that is not a 200. */
export class Fail {
  constructor(
    readonly status: number,
    readonly message: string,
    /** What the answer holds besides the message */
    readonly more: object = {}
  ) {}
}

const routes: { method: string; pattern: RegExp; handler: Handler }[] = [];

/**
 * Adds an API route, without its /api/v2: `route('GET', '/units/:code', ...)`.
 * What the handler returns is the 200 body. The newest route wins, so a file
 * in features/ can replace an answer of the base demo.
 */
export function route(method: string, path: string, handler: Handler) {
  const pattern = new RegExp(
    '^' + path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '/?$'
  );
  routes.unshift({ method, pattern, handler });
}

export async function answer(
  method: string,
  path: string,
  query: URLSearchParams,
  body: any
): Promise<{ status: number; body: unknown }> {
  const found = routes.find((r) => r.method === method && r.pattern.test(path));
  if (!found) {
    console.error(`[demo] no answer for ${method} ${path}`);
    return { status: 501, body: { message: 'Not part of this demo' } };
  }

  try {
    const db = await store();
    const result = await found.handler({
      params: { ...found.pattern.exec(path)!.groups },
      query,
      body,
      db,
      user: db.currentUser,
      needUser: () => {
        if (!db.currentUser) throw new Fail(401, 'You are not authenticated');
        return db.currentUser;
      },
    });
    if (method !== 'GET') db.save();
    return { status: 200, body: result };
  } catch (error) {
    if (error instanceof Fail)
      return {
        status: error.status,
        body: {
          success: false,
          message: error.message,
          error: error.message,
          ...error.more,
        },
      };
    console.error(`[demo] ${method} ${path} failed`, error);
    return { status: 500, body: { message: 'Internal Server Error' } };
  }
}
