/**
 * Asks the original's app and the port's server the same questions, about the same units, users and reviews.
 *
 * compare-server.sh copies this into backend/src/domains, and vitest gives the app a MongoDB in memory. PORT_AT is the
 * port's address. It has made up its users and reviews. This gives them to the original with the same ids, and lets the
 * original's own sync write the units, and its own service their averages.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import { accessTokenCookie, getCsrf } from '@shared/testing/helpers';

type Answer = { status: number; body: any; cookies: string[]; set: string[] };
type Step = {
  kind: string;
  path: string;
  method?: string;
  body?: unknown;
  /** Who asks: a number of the port's */
  as?: number;
  /** Remembers the id of what this makes, or of the first in its list */
  save?: string;
  /** What the answer's list is sorted by, if equal ones may come in any order */
  by?: string;
};

const send = (
  at: string,
  method: string,
  path: string,
  { headers = {}, body }: { headers?: Record<string, string>; body?: unknown } = {}
) =>
  new Promise<Answer>((resolve, reject) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const sized = {
      ...headers,
      ...(body === undefined
        ? {}
        : { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(text)) }),
    };
    http
      .request(at + path, { method, headers: sized, agent: false }, (res) => {
        const parts: Buffer[] = [];
        res.on('error', reject);
        res.on('data', (part) => parts.push(part));
        res.on('end', () => {
          const all = Buffer.concat(parts).toString();
          let given: unknown = 'not JSON';
          try {
            given = JSON.parse(all);
          } catch {}
          resolve({
            status: res.statusCode!,
            body: given,
            cookies: (res.headers['set-cookie'] ?? []).map((it) => it.split(';')[0]),
            set: res.headers['set-cookie'] ?? [],
          });
        });
      })
      .on('error', reject)
      .end(text);
  });

/** The original's id for a number of the port's */
const hex = (id: string | number) => BigInt(id).toString(16).padStart(24, '0');
const oid = (id: string | number) => new mongoose.Types.ObjectId(hex(id));

const IDS = new Set(['_id', 'id', 'unit', 'author', 'user', 'review', 'reviews', 'likedReviews', 'dislikedReviews', 'notifications', 'liker']);
const TIMES = new Set(['createdAt', 'updatedAt', 'timestamp']);

/** Knuth's generator, so that a seed always gives the same questions */
const randomFrom = (seed: bigint) => (count: number) => {
  seed = BigInt.asUintN(64, seed * 6364136223846793005n + 1442695040888963407n);
  return Number((seed >> 33n) % BigInt(count));
};

/** Differences that are known, by the text that names them */
const EXPECTED: [RegExp, string][] = [
  [/\.description: port "", original absent$/, 'the port has no unit without a description, only an empty one'],
  [/, \.message of its library: port string, original string$/, "both refuse it, and the original's words are its library's"],
  [/, last bits of .*avg\w+Rating: /, 'the port adds whole tenths, and the original doubles'],
  [/^writing a review, status 400 vs 201 \(Cast to whole number failed at path "year"\)/, 'the port has no year such as -5 or 2025.5'],
  [/^renaming, status 400 vs 500 \(Username is required to update\)/, 'the original fails on a username that is not a text'],
  [/^odd cookies, status 403 vs 500 \(Invalid or expired refresh token\)/, 'cookie-parser makes an object of `j:{}`, which the original then fails to hash'],
];

it('answers like the original', { timeout: 1_800_000 }, async () => {
  const PORT_AT = process.env.PORT_AT!;
  const scrape = JSON.parse(readFileSync(process.env.UNITS!, 'utf8'));
  const app = global.app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  const APP_AT = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;

  // ---- The same data on both sides
  const { UnitSyncService, ReviewService } = {
    UnitSyncService: (await import('@domains/academics/units/unitSync.service')).default,
    ReviewService: (await import('@domains/academics/reviews/review.service')).default,
  };
  const sessions = new Map<number, Record<string, string>>();
  const signIn = async (email: string) => {
    const first = await send(PORT_AT, 'GET', '/api/v1/csrf-token');
    const token = first.body.csrfToken;
    const answer = await send(PORT_AT, 'POST', '/api/v2/users/google/authenticate', {
      headers: { Cookie: first.cookies.join('; '), 'X-CSRF-Token': token },
      body: { idToken: `fake:${email}` },
    });
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    const headers = { Cookie: [...first.cookies, ...answer.cookies].join('; '), 'X-CSRF-Token': token };
    sessions.set(Number(answer.body.data._id), headers);
    return headers;
  };
  const asAdmin = await signIn('abcd0001@student.monash.edu');
  const users: any[] = (await send(PORT_AT, 'GET', '/api/v2/users', { headers: asAdmin })).body;
  for (const user of users) await signIn(user.email);
  const units: any[] = (await send(PORT_AT, 'GET', '/api/v2/units', { headers: asAdmin })).body;
  const reviews: any[] = units.flatMap((unit) => unit.reviews);
  console.log(`${units.length} units, ${users.length} users, ${reviews.length} reviews`);
  expect(units.length).toBe(Object.keys(scrape).length);
  expect(reviews.length).toBeGreaterThan(20);

  const of = (name: string) => mongoose.connection.collection(name);
  for (const name of ['units', 'users', 'reviews', 'notifications']) await of(name).deleteMany({});
  await UnitSyncService.sync(scrape, { write: true });
  const synced = new Map((await of('units').find().toArray()).map((unit) => [unit.unitCode, unit]));
  await of('units').deleteMany({});
  await of('units').insertMany(
    units.map((unit) => ({
      ...synced.get(unit.unitCode),
      _id: oid(unit._id),
      reviews: unit.reviews.map((it: any) => oid(it._id)),
      tags: unit.tags,
    }))
  );
  const oids = (ids: string[]) => ids.map(oid);
  await of('users').insertMany(
    users.map((user) => ({
      ...user,
      _id: oid(user._id),
      reviews: oids(user.reviews),
      likedReviews: oids(user.likedReviews),
      dislikedReviews: oids(user.dislikedReviews),
      notifications: oids(user.notifications),
    }))
  );
  await of('reviews').insertMany(
    reviews.map((it) => ({
      ...it,
      _id: oid(it._id),
      unit: oid(it.unit),
      author: oid(it.author),
      createdAt: new Date(it.createdAt),
      updatedAt: new Date(it.updatedAt),
    }))
  );
  for (const unit of units) if (unit.reviews.length) await ReviewService._recalculateUnitAverages(oid(unit._id) as any);
  // Both sides have to hold them, or equal empty answers would count as a match.
  expect(users.length).toBeGreaterThan(5);
  const held = await Promise.all(['units', 'users', 'reviews'].map((name) => of(name).countDocuments()));
  expect(held).toEqual([units.length, users.length, reviews.length]);
  const start = Date.now();

  // ---- Asking both
  const { token, cookies } = await getCsrf(global.app);
  const known = new Set([...units, ...users, ...reviews].map((it) => hex(it._id)));
  const learnt = new Map<string, string>();
  const saved: Record<string, [string, string]> = {};
  /** `{#12}` is a number of the port's, and `{name}` what a step saved. */
  const fill = (text: string, side: 0 | 1) =>
    text.replace(/\{(#?)(\w+)\}/g, (_, isId, name) =>
      isId ? (side ? hex(name) : name) : (saved[name]?.[side] ?? 'nothing')
    );

  const differences = new Map<string, { count: number; examples: string[] }>();
  const report = (step: Step, what: string, port: unknown, original: unknown) => {
    const show = (it: unknown) => (it === undefined ? 'absent' : it === null || it === '' ? JSON.stringify(it) : typeof it);
    const key = `${step.kind}, ${what}: port ${show(port)}, original ${show(original)}`;
    const found = differences.get(key) ?? { count: 0, examples: [] };
    differences.set(key, found);
    if (++found.count <= 5)
      found.examples.push(
        `${step.method ?? 'GET'} ${step.path} ${JSON.stringify(step.body) ?? ''} port ${JSON.stringify(port)?.slice(0, 300)} original ${JSON.stringify(original)?.slice(0, 300)}`
      );
  };

  const compare = (step: Step, at: string, key: string, port: any, original: any): void => {
    if (IDS.has(key) && typeof port === 'string' && typeof original === 'string' && /^\d+$/.test(port)) {
      const id = hex(port);
      if (!known.has(id) && !known.has(original) && !learnt.has(id)) learnt.set(id, original);
      if (id !== original && learnt.get(id) !== original) report(step, at, port, original);
    } else if (TIMES.has(key) && typeof port === 'string' && typeof original === 'string') {
      const [a, b] = [Date.parse(port), Date.parse(original)];
      if (a !== b && !(a >= start && b >= start)) report(step, at, port, original);
    } else if (Array.isArray(port) && Array.isArray(original)) {
      if (port.length !== original.length) report(step, `${at}.length`, port.length, original.length);
      for (let i = 0; i < Math.min(port.length, original.length); i++) compare(step, `${at}[]`, key, port[i], original[i]);
    } else if (port && original && typeof port === 'object' && typeof original === 'object') {
      const isPart = /(offerings|requisites)\[\]$/.test(at); // Mongoose gives these an id that nothing uses
      for (const name of new Set([...Object.keys(port), ...Object.keys(original)]))
        if (name !== '__v' && !(isPart && name === '_id')) compare(step, `${at}.${name}`, name, port[name], original[name]);
    } else if ((key === 'iat' || key === 'exp') && Math.abs(port - original) <= 60) {
      // Seconds, of two tokens that were made one after the other
    } else if (typeof port === 'number' && typeof original === 'number' && port !== original && Math.abs(port - original) < 1e-12) {
      report(step, `last bits of ${at}`, port, original);
    } else if (!Object.is(port, original)) report(step, at, port, original);
  };

  /** Without the last group of equal ones, of which either side may give any. */
  const settled = (all: any[], by: string) =>
    all
      .filter((it) => it[by] !== all.at(-1)[by])
      .sort((a, b) => b[by] - a[by] || String(a.title ?? a.unitCode).localeCompare(String(b.title ?? b.unitCode)) || Date.parse(a.createdAt) - Date.parse(b.createdAt) || Number(BigInt(`0x${a._id}`) - BigInt(`0x${b._id}`)));

  const total = new Map<string, number>();
  /** Answers of 200 by both with something in them, by kind */
  const filled = new Map<string, number>();
  const hasContent = ({ status, body }: Answer) =>
    status < 300 && !!body && typeof body === 'object' && (Array.isArray(body) ? body : Object.keys(body)).length > 0;
  const ask = (step: Step) => askBoth(step).catch((error) => report(step, `failed, ${error}`, null, null));
  const askBoth = async (step: Step) => {
    total.set(step.kind, (total.get(step.kind) ?? 0) + 1);
    const { method = 'GET', body, as } = step;
    const isAdmin = users.find((user) => Number(user._id) === as)?.admin ?? false;
    const mine = as === undefined ? cookies : [...cookies, accessTokenCookie(hex(as), isAdmin)];
    const guest = await send(PORT_AT, 'GET', '/api/v1/csrf-token');
    const portHeaders = as === undefined ? { Cookie: guest.cookies.join('; '), 'X-CSRF-Token': guest.body.csrfToken } : sessions.get(as)!;
    const port = await send(PORT_AT, method, fill(step.path, 0), { headers: portHeaders, body });
    const original = await send(APP_AT, method, fill(step.path, 1), {
      headers: { Cookie: mine.join('; '), 'X-CSRF-Token': token },
      body,
    });
    // What only one side has made, only that side can remove.
    const [here, there] = [saved[/^.*\{(\w+)\}$/.exec(step.path)?.[1] ?? '']].flatMap((it) => it ?? ['', '']);
    if (!here !== !there) return;
    if (hasContent(port) && hasContent(original)) filled.set(step.kind, (filled.get(step.kind) ?? 0) + 1);
    const made = (body: any) => (Array.isArray(body) ? body[0] : body)?._id;
    if (step.save) saved[step.save] = [made(port.body), made(original.body)];
    if (port.status !== original.status) {
      report(step, `status ${port.status} vs ${original.status} (${port.body?.message ?? port.body?.error ?? ''})`, port.body, original.body);
      return;
    }
    if (step.by && Array.isArray(port.body) && Array.isArray(original.body)) {
      const { by } = step;
      compare(step, `[].${by}`, by, port.body.map((it) => it[by]), original.body.map((it) => it[by]));
      const inHex = port.body.map((it) => ({ ...it, portId: it._id, _id: hex(it._id) }));
      const [a, b] = [settled(inHex, by), settled(original.body, by)];
      compare(step, '', '', a.map(({ portId, ...it }) => ({ ...it, _id: portId })), b);
      return;
    }
    if (typeof port.body?.message === 'string' && /validation failed|^Cast to|^Regular expression/i.test(original.body?.message)) {
      if (port.body.message !== original.body.message) report(step, '.message of its library', port.body.message, original.body.message);
      compare(step, '', '', { ...port.body, message: '' }, { ...original.body, message: '' });
      return;
    }
    compare(step, '', '', port.body, original.body);
  };

  // ---- Sessions
  const { cookies: guestCookies, body: guestBody } = await send(PORT_AT, 'GET', '/api/v1/csrf-token');
  const namesToken = (it: string) => /^(access|refresh)_token=/.test(it);
  /** What a cookie is, whatever its value, and however its end is written */
  const shapes = ({ set }: Answer) =>
    set
      .filter(namesToken)
      .map((raw) => {
        const [pair, ...rest] = raw.split(/;\s*/);
        const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
        const about = Object.fromEntries(rest.map((it) => it.toLowerCase().split('=')));
        const life = about['max-age'] ? Number(about['max-age']) : (Date.parse(about.expires) - Date.now()) / 1000;
        const { path, samesite } = about;
        const flags = ['httponly', 'secure'].filter((it) => it in about).join(' ');
        return `${name} ${value ? 'set' : 'empty'}, lasts ${life > 0 ? life : 'no time'}, ${path}, ${samesite}, ${flags}`;
      })
      .sort()
      .join('; ');
  /** Asks both with the cookies that each side gave. */
  const visit = async (method: string, path: string, port: string[], original: string[], { kind = 'sessions', csrf = true } = {}) => {
    const step: Step = { kind, method, path: `/api/v2/users/${path}`, body: { port, original } };
    total.set(kind, (total.get(kind) ?? 0) + 1);
    const a = await send(PORT_AT, method, step.path, {
      headers: { Cookie: [...guestCookies, ...port].join('; '), ...(csrf ? { 'X-CSRF-Token': guestBody.csrfToken } : {}) },
    });
    const b = await send(APP_AT, method, step.path, {
      headers: { Cookie: [...cookies, ...original].join('; '), ...(csrf ? { 'X-CSRF-Token': token } : {}) },
    });
    if (hasContent(a) && hasContent(b)) filled.set(kind, (filled.get(kind) ?? 0) + 1);
    if (a.status !== b.status) report(step, `status ${a.status} vs ${b.status} (${a.body?.message ?? a.body?.error ?? ''})`, a.body, b.body);
    else {
      compare(step, '', '', a.body, b.body);
      if (shapes(a) !== shapes(b)) report(step, 'the cookies that it sets', shapes(a), shapes(b));
    }
    return [a, b].map((answer) => ['access_token', 'refresh_token'].map((name) => answer.cookies.find((it) => it.startsWith(`${name}=`)) ?? ''));
  };
  /** Gives the original's user a refresh token, as its login does, which only Google can start. */
  const giveToken = async (id: number, text: string, expires: number) => {
    const refreshToken = createHash('sha256').update(text).digest('hex');
    await of('users').updateOne({ _id: oid(id) }, { $set: { refreshToken, refreshTokenExpires: new Date(expires) } });
    return `refresh_token=${text}`;
  };
  const DAY = 24 * 60 * 60 * 1000;
  const portToken = (id: number) => sessions.get(id)!.Cookie.split('; ').find((it) => it.startsWith('refresh_token='))!;
  const setClock = (ahead: number) => writeFileSync(process.env.CLOCK_AHEAD!, String(ahead));

  /** Errors that the original leaves to nobody, which end its process */
  const loose: string[] = [];
  process.on('unhandledRejection', (error) => loose.push(String(error)));
  let failure: unknown;
  try {
    // ---- Questions that change nothing
    const random = randomFrom(BigInt(process.env.SEED ?? 1));
    const pick = <T,>(all: T[]) => all[random(all.length)];
    const scraped: any[] = Object.values(scrape);
    const offerings = scraped.flatMap((unit) => unit.offerings ?? []);
    const values = (list: string[]) => [...new Set(list)];
    const PERIODS = values(offerings.map((it) => it.period));
    const CAMPUSES = values(offerings.map((it) => it.location));
    const FACULTIES = values(scraped.map((unit) => unit.school.replace(/^Faculty of /, '')));
    const SORTS = ['Alphabetic', 'Most Reviews', 'Highest Overall', 'Lowest Overall'];
    const query = (pairs: [string, string][]) => new URLSearchParams(pairs).toString();
    const filter = (kind: string, pairs: [string, string][]) =>
      ask({ kind, path: `/api/v2/units/filter?${query(pairs)}` });

    await ask({ kind: 'all units', path: '/api/v2/units', as: Number(users[0]._id) });
    await ask({ kind: 'popular units', path: '/api/v2/units/popular', by: 'reviewCount' });
    await ask({ kind: 'all users', path: '/api/v2/users', as: Number(users[0]._id) });
    await ask({ kind: 'all reviews', path: '/api/v2/reviews', as: Number(users[0]._id) });

    for (let i = 0; i < 1500; i++) {
      const pairs: [string, string][] = [];
      const add = (name: string, all: string[], most: number) => {
        const count = random(3) ? 0 : 1 + random(most);
        for (let k = 0; k < count; k++) pairs.push([name, pick(all)]);
      };
      if (random(2)) {
        const unit = pick(units);
        const words = unit.name.split(/\s+/);
        pairs.push(['search', pick([unit.unitCode.slice(0, 3 + random(5)), unit.unitCode.toUpperCase(), pick(words), words.slice(0, 2).join(' '), unit.name])]);
      }
      add('faculty', FACULTIES, 3);
      add('level', ['1', '2', '3', '4', '5', '6', '9'], 3);
      add('semesters', PERIODS, 4);
      add('campuses', CAMPUSES, 3);
      if (random(2)) pairs.push(['sort', pick(SORTS)]);
      for (const flag of ['showReviewed', 'showUnreviewed', 'hideNoOfferings'])
        if (!random(4)) pairs.push([flag, pick(['true', 'false'])]);
      if (random(2)) pairs.push(['limit', String(pick([1, 5, 10, 25, 100]))]);
      if (!random(3)) pairs.push(['offset', String(pick([0, 1, 10, 30, 1000]))]);
      await filter('list, as the site asks', pairs);
    }
    for (const sort of SORTS)
      for (let offset = 0; offset < units.length; offset += 100)
        await filter('list, whole', [['sort', sort], ['limit', offset ? '100' : '10000'], ['offset', String(offset)]]);

    const odd: [string, string][][] = [
      ...['c++', 'c#', '(', '[a', '.*', '\\', '$', '^a', '  ', ' fit', 'fit ', 'é', 'É', 'ſ', 'K', 'ß', 'SS', '’', '–', '%', '\u00a0', 'İ', 'ı', 'σ', 'ς', '\n', '\0'].map((it): [string, string][] => [['search', it], ['limit', '50']]),
      [['search', 'fit'], ['search', 'mat']],
      ...['0', '-1', '1.5', 'x', '', '1e2', ' 5 ', '0x10', 'Infinity', '9007199254740993'].flatMap((it): [string, string][][] => [[['limit', it]], [['offset', it]], [['level', it]]]),
      [['limit', '5'], ['limit', '6']],
      [['sort', 'alphabetic']], [['sort', '']], [['sort', 'Alphabetic'], ['sort', 'Most Reviews']], [['sort', 'constructor']],
      [['faculty', '']], [['faculty', ''], ['faculty', FACULTIES[0]]], [['semesters', '']], [['campuses', ''], ['campuses', 'Clayton']],
      [['level', ''], ['level', '1']], [['showReviewed', 'true'], ['showUnreviewed', 'true']], [['showReviewed', 'TRUE']],
      [['showReviewed', 'true'], ['showReviewed', 'true']], [['level[]', '1']], [['search[$ne]', 'a']], [['__proto__', 'a']],
      PERIODS.map((it): [string, string] => ['semesters', it]),
      [...PERIODS, ...CAMPUSES].map((it): [string, string] => [PERIODS.includes(it) ? 'semesters' : 'campuses', it]),
    ];
    for (const pairs of odd) await filter('list, odd', pairs);

    const codes = units.map((unit) => unit.unitCode);
    for (let i = random(4); i < codes.length; i += 4) {
      const code = random(2) ? codes[i] : codes[i].toUpperCase();
      await ask({ kind: 'one unit', path: `/api/v2/units/${code}` });
      await ask({ kind: 'required by', path: `/api/v2/units/${code}/required-by` });
    }
    const reviewed = units.filter((unit) => unit.reviews.length);
    for (const { unitCode } of reviewed) {
      await ask({ kind: 'unit with reviews', path: `/api/v2/units/${unitCode}?populateReviews=true` });
      await ask({ kind: 'unit with reviews', path: `/api/v2/units/${unitCode}?populateReviews=true&populateReviewsAuthor=true` });
      await ask({ kind: 'unit with reviews', path: `/api/v2/units/${unitCode}?populateReviews=false` });
      await ask({ kind: 'unit with reviews', path: `/api/v2/units/${unitCode}?populateReviews=1` });
      await ask({ kind: 'reviews of a unit', path: `/api/v2/reviews/${unitCode}` });
    }
    for (const n of ['', '?n=5', '?n=50', '?n=500', '?n=0', '?n=-3', '?n=x', '?n=2.9', '?n=', '?n=3&n=4'])
      await ask({ kind: 'liked reviews', path: `/api/v2/reviews/popular${n}`, by: 'likes' });
    for (const user of users) {
      const id = Number(user._id);
      await ask({ kind: 'reviews of a user', path: `/api/v2/reviews/user/{#${id}}` });
      await ask({ kind: 'a user', path: `/api/v2/users/${user.username}` });
      await ask({ kind: 'a user', path: `/api/v2/users/${user.username.toUpperCase()}` });
      await ask({ kind: 'signed in', path: '/api/v2/users/validate', as: id });
      await ask({ kind: 'notifications', path: `/api/v2/notifications/user/{#${id}}`, as: id });
    }
    const [admin, one, two, three] = users.map((user) => Number(user._id));
    for (const path of ['/api/v2/units/abc9999', '/api/v2/units/abc9999/required-by', '/api/v2/units/%20', '/api/v2/units/a%2Fb', '/api/v2/reviews/abc9999',
      '/api/v2/reviews/user/xyz', '/api/v2/users/nobody', '/api/v2/users/validate', '/api/v2/users/me', '/api/v2/users', '/api/v2/units', '/api/v2/reviews',
      '/api/v2/nothing', '/api/v2/units/a/b/c', '/api/v2/units/', '/api/v2/units/popular/', '/API/V2/UNITS/POPULAR', `/api/v2/notifications/user/{#${one}}`])
      await ask({ kind: 'refusals', path, by: /popular/i.test(path) ? 'reviewCount' : undefined });
    await ask({ kind: 'refusals', path: '/api/v2/units', as: one });
    await ask({ kind: 'refusals', path: '/api/v2/users', as: one });
    await ask({ kind: 'refusals', path: `/api/v2/notifications/user/{#${two}}`, as: one });

    // ---- Sessions: missing, malformed, valid, rotated, expired and ended ones
    const other = jwt.sign({ id: hex(two), isAdmin: true }, 'another secret');
    for (const held of [
      [], ['refresh_token='], ['refresh_token=x'], ['refresh_token="x"'], ['refresh_token=%zz'], ['refresh_token=x', 'refresh_token=y'],
      ['access_token='], ['access_token=x'], ['access_token=a.b.c'], [`access_token=${other}`], [`access_token=${other.replace(/[^.]*$/, '')}`], ['access_token=x', 'refresh_token=x'],
    ])
      for (const [method, path] of [['POST', 'refresh'], ['GET', 'validate'], ['GET', 'me'], ['POST', 'logout']]) await visit(method, path, held, held);
    const object = [`refresh_token=${encodeURIComponent('j:{"a":1}')}`];
    await visit('POST', 'refresh', object, object, { kind: 'odd cookies' });

    const firsts = [portToken(two), await giveToken(two, 'a'.repeat(80), Date.now() + 180 * DAY)];
    await visit('POST', 'refresh', [firsts[0]], [firsts[1]], { csrf: false });
    let [[portAccess, portRefresh], [access, refresh]] = await visit('POST', 'refresh', [firsts[0]], [firsts[1]]);
    await visit('POST', 'refresh', [firsts[0]], [firsts[1]]);
    for (const path of ['validate', 'me']) await visit('GET', path, [portAccess], [access]);
    await visit('GET', 'validate', [portRefresh], [refresh]);
    setClock(16 * 60 * 1000);
    const seconds = Math.floor(Date.now() / 1000);
    const late = `access_token=${jwt.sign({ id: hex(two), isAdmin: false, iat: seconds - 16 * 60, exp: seconds - 60 }, process.env.JWT_SECRET!)}`;
    for (const [method, path] of [['GET', 'validate'], ['GET', 'me'], ['POST', 'logout']]) await visit(method, path, [portAccess], [late]);
    [[portAccess, portRefresh], [access, refresh]] = await visit('POST', 'refresh', [portRefresh], [refresh]);
    setClock(181 * DAY);
    const expire = (at: number) => of('users').updateOne({ _id: oid(two) }, { $set: { refreshTokenExpires: new Date(at) } });
    await expire(Date.now() - DAY);
    await visit('POST', 'refresh', [portRefresh], [refresh]);
    setClock(0);
    await expire(Date.now() + 179 * DAY);
    [[portAccess, portRefresh], [access, refresh]] = await visit('POST', 'refresh', [portRefresh], [refresh]);
    await visit('POST', 'logout', [portAccess, portRefresh], [access, refresh]);
    await visit('POST', 'refresh', [portRefresh], [refresh]);
    await visit('GET', 'validate', [portAccess], [access]); // it lasts until its own end
    await visit('POST', 'logout', [portAccess], [access]);

    // ---- Changes, each with what can be seen of it afterwards
    const quiet = units.filter((unit) => !unit.reviews.length).map((unit) => unit.unitCode);
    const [codeA, codeB, codeC] = [quiet[10], quiet[2000], reviewed[0].unitCode];
    const look = async (kind: string) => {
      await new Promise((resolve) => setTimeout(resolve, 150)); // the original doesn't wait for its notifications
      for (const code of [codeA, codeB, codeC])
        await ask({ kind, path: `/api/v2/units/${code}?populateReviews=true&populateReviewsAuthor=true` });
      await ask({ kind, path: '/api/v2/units/filter?showReviewed=true&sort=Highest+Overall&limit=100' });
      for (const id of [admin, one, two, three]) {
        await ask({ kind, path: '/api/v2/users/validate', as: id });
        await ask({ kind: 'notifications, later', path: `/api/v2/notifications/user/{#${id}}`, as: id });
      }
    };
    const REVIEW = {
      title: 'A title', semester: 'First semester', grade: 'HD', year: 2025, description: 'One\n\n\n\nTwo',
      overallRating: 4.5, relevancyRating: 5, facultyRating: 0.5, contentRating: 3,
    };
    const create = (as: number | undefined, code: string, change: object, save?: string): Promise<void> =>
      ask({ kind: 'writing a review', method: 'POST', path: `/api/v2/reviews/${code}/create`, as, body: { ...REVIEW, ...change }, save });
    await create(undefined, codeA, {});
    await create(one, codeA, {}, 'first');
    await create(one, codeA, {});
    await create(two, codeA.toUpperCase(), { overallRating: 1, grade: null }, 'second');
    await create(three, codeA, { overallRating: 3.7, contentRating: 0 }, 'third');
    await look('after writing reviews');
    await create(one, 'abc9999', {});
    for (const change of [
      { title: '' }, { title: undefined }, { title: 5 }, { title: null }, { title: ['a'] }, { title: { a: 1 } }, { semester: '' }, { grade: 'X' }, { grade: '' }, { grade: undefined },
      { year: '2025' }, { year: 'x' }, { year: null }, { year: -5 }, { year: 2025.5 }, { overallRating: 6 }, { overallRating: -1 }, { overallRating: '4' }, { overallRating: null },
      { overallRating: true }, { overallRating: 3.7 }, { description: '' }, { description: '  ' }, { likes: 99 }, { author: '1' }, { author: 7 }, { author: '' }, { unit: '1' },
    ]) {
      await create(two, codeB, change, 'odd');
      await ask({ kind: 'removing a review', method: 'DELETE', path: '/api/v2/reviews/delete/{odd}', as: two });
    }
    const update = (as: number | undefined, id: string, body: unknown) =>
      ask({ kind: 'changing a review', method: 'PUT', path: `/api/v2/reviews/update/${id}`, as, body });
    await update(one, '{first}', { title: 'Another', overallRating: 2 });
    await update(one, '{first}', { description: 'a\n\n\n\n\nb' });
    await update(two, '{first}', { title: 'Not mine' });
    await update(admin, '{first}', { grade: null });
    await update(undefined, '{first}', { title: 'x' });
    for (const body of [{}, [], { likes: 5 }, { $set: { likes: 5 } }, { overallRating: 9 }, { overallRating: '2.5' }, { title: null }, { title: '' }, { year: null }, { grade: 'Q' }, { description: '' }])
      await update(one, '{first}', body);
    await update(one, 'xyz', { title: 'x' });
    await update(one, `{#${one}}`, { title: 'x' });
    await look('after changing reviews');

    const react = (as: number | undefined, id: string, reactionType: unknown) =>
      ask({ kind: 'reacting', method: 'PATCH', path: `/api/v2/reviews/toggle-reaction/${id}`, as, body: { reactionType } });
    for (const [as, id, type] of [
      [two, '{first}', 'like'], [three, '{first}', 'like'], [three, '{first}', 'dislike'], [one, '{first}', 'like'], [one, '{second}', 'dislike'],
      [one, '{second}', 'like'], [one, '{second}', 'like'], [one, '{third}', 'like'], [two, '{third}', 'like'], [one, `{#${reviewed[0].reviews[0]._id}}`, 'like'],
    ] as [number, string, string][]) {
      await react(as, id, type);
      await look('after a reaction');
    }
    // Two likes of one review, of which one goes, and then the other notification is dismissed
    await react(three, '{first}', 'like');
    await look('after a reaction');
    await react(two, '{first}', 'like');
    await look('after a reaction');
    await react(two, '{second}', 'like');
    await ask({ kind: 'notifications, later', path: `/api/v2/notifications/user/{#${one}}`, as: one, save: 'told' });
    const dismiss = (as: number | undefined, id: string) =>
      ask({ kind: 'dismissing a notification', method: 'DELETE', path: `/api/v2/notifications/${id}`, as });
    await dismiss(undefined, '{told}');
    await dismiss(two, '{told}');
    await dismiss(one, '{told}');
    await dismiss(one, '{told}');
    await dismiss(one, 'xyz');
    await look('after a reaction');
    for (const type of ['Like', '', null, undefined, ['like'], 1]) await react(one, '{first}', type);
    await react(undefined, '{first}', 'like');
    await react(one, 'xyz', 'like');
    await react(one, `{#${one}}`, 'like');

    const rename = (as: number | undefined, id: number, username: unknown) =>
      ask({ kind: 'renaming', method: 'PUT', path: `/api/v2/users/update/{#${id}}`, as, body: { username } });
    for (const name of ['  New Name ', 'ab', 'a'.repeat(21), users[2].username, users[2].username.toUpperCase(), '', '   ', '\u200b\u200b\u200b', '\u00a0abc\ufeff', '😀😀', 'me', 5, null, ['abcd']])
      await rename(one, one, name);
    await rename(one, one, 'New Name');
    await rename(one, two, 'Stolen');
    await rename(admin, two, 'By admin');
    await rename(undefined, two, 'x');
    await ask({ kind: 'a user', path: '/api/v2/users/New%20Name' });
    await look('after renaming');

    const remove = (as: number | undefined, id: string) =>
      ask({ kind: 'removing a review', method: 'DELETE', path: `/api/v2/reviews/delete/${id}`, as });
    await remove(undefined, '{second}');
    await remove(one, '{second}');
    await remove(two, '{second}');
    await remove(two, '{second}');
    await look('after removing a review');
    const drop = (as: number | undefined, id: number) =>
      ask({ kind: 'removing a user', method: 'DELETE', path: `/api/v2/users/delete/{#${id}}`, as });
    await drop(undefined, three);
    await drop(one, three);
    const last = [portToken(three), await giveToken(three, 'b'.repeat(80), Date.now() + 180 * DAY)];
    await drop(three, three);
    await visit('POST', 'refresh', [last[0]], [last[1]]);
    await create(three, codeB, {});
    await react(three, '{first}', 'like');
    await ask({ kind: 'refusals', path: '/api/v2/users/validate', as: three });
    await look('after removing a user');
    await drop(admin, one);
    await look('after removing a user');
    await ask({ kind: 'after removing a user', path: `/api/v2/reviews/user/{#${one}}` });
    await ask({ kind: 'after removing a user', path: '/api/v2/reviews', as: admin });

  } catch (error) {
    failure = error;
  }

  // ---- The report
  app.close();
  const lines: string[] = [];
  lines.push(`The original is commit ${process.env.ORIGINAL ?? 'unknown'}.`);
  lines.push(`Both sides hold ${held[0]} units, ${held[1]} users and ${held[2]} reviews.`);
  for (const [kind, count] of total)
    lines.push(`${count} questions, ${filled.get(kind) ?? 0} answered by both with something in it: ${kind}`);
  if (failure) lines.push(`\nSTOPPED HALFWAY: ${failure}`);
  lines.push(...new Set(loose.map((it) => `\nThe original left a rejection unhandled: ${it}`)));
  let unexpected = 0;
  for (const [key, { count, examples }] of differences) {
    const known = EXPECTED.find(([pattern]) => pattern.test(key));
    unexpected += known ? 0 : 1;
    lines.push(`\n${known ? `expected (${known[1]})` : 'UNEXPECTED'}, ${count} times: ${key}`, ...(known ? examples.slice(0, 1) : examples));
  }
  lines.push(`\n${unexpected} kinds of unexpected differences`);
  writeFileSync(process.env.COMPARE_OUT!, `${lines.join('\n')}\n`);
  expect(failure).toBeUndefined();
  // Nobody has a notification before the first reaction.
  for (const kind of total.keys()) if (!['refusals', 'notifications', 'odd cookies'].includes(kind)) expect(filled.get(kind) ?? 0, kind).toBeGreaterThan(0);
});
