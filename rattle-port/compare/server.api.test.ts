/**
 * Asks the original's app and the port's server the same questions, about the same units, users and reviews.
 *
 * compare-server.sh copies this into backend/src/domains, and vitest gives the app a MongoDB in memory. PORT_AT is the
 * port's address. It has made up its users and reviews. This gives them to the original with the same ids, and lets the
 * original's own sync write the units, and its own service their averages.
 *
 * Google, Cloudinary, Notion and Gemini are made up, with the same answers on both sides. The port reads them from the folder
 * STUBS. In the original their libraries' last step is replaced, and whatever else wants to leave this computer fails.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';

import { v2 as cloudinary } from 'cloudinary';
import { OAuth2Client } from 'google-auth-library';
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

/** A text, or a file with its name */
type Field = [name: string, data: string | Buffer, fileName?: string];

/** A `multipart/form-data` body, as a browser writes it */
class Form {
  type = 'multipart/form-data; boundary=----made-up';
  data: Buffer;

  constructor(fields: Field[], { type, isCut = false }: { type?: string; isCut?: boolean } = {}) {
    this.type = type ?? this.type;
    const quote = (text: string) => text.replaceAll('"', '%22');
    const parts = fields.flatMap(([name, data, fileName]) => [
      `------made-up\r\nContent-Disposition: form-data; name="${name}"${fileName === undefined ? '' : `; filename="${quote(fileName)}"\r\nContent-Type: image/png`}\r\n\r\n`,
      data,
      '\r\n',
    ]);
    this.data = Buffer.concat([...parts, ...(isCut ? [] : ['------made-up--\r\n'])].map((it) => Buffer.from(it as string)));
  }
}

const send = (
  at: string,
  method: string,
  path: string,
  { headers = {}, body }: { headers?: Record<string, string>; body?: unknown } = {}
) =>
  new Promise<Answer>((resolve, reject) => {
    const text = body instanceof Form ? body.data : Buffer.from(body === undefined ? '' : JSON.stringify(body));
    const type = body instanceof Form ? body.type : 'application/json';
    const sized = {
      ...headers,
      ...(body === undefined
        ? {}
        : { 'Content-Type': type, 'Content-Length': String(text.length) }),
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
const TIMES = new Set(['createdAt', 'updatedAt', 'timestamp', 'generatedAt']);

/** Knuth's generator, so that a seed always gives the same questions */
const randomFrom = (seed: bigint) => (count: number) => {
  seed = BigInt.asUintN(64, seed * 6364136223846793005n + 1442695040888963407n);
  return Number((seed >> 33n) % BigInt(count));
};

/** Errors in a library's or JavaScript's own words */
const LIBRARY = /validation failed|^Cast to|^Regular expression|^Cannot (read|destructure)/i;

/** Differences that are known, by the text that names them */
const EXPECTED: [RegExp, string][] = [
  [/\.description: port "", original absent$/, 'the port has no unit without a description, only an empty one'],
  [/, \.message of its library: port string, original string$/, "both refuse it, and the original's words are its library's"],
  [/, last bits of .*avg\w+Rating: /, 'the port adds whole tenths, and the original doubles'],
  [/^writing a review, status 400 vs 201 \(Cast to whole number failed at path "year"\)/, 'the port has no year such as -5 or 2025.5'],
  [/^renaming, status 400 vs 500 \(Username is required to update\)/, 'the original fails on a username that is not a text'],
  [/^odd cookies, status 403 vs 500 \(Invalid or expired refresh token\)/, 'cookie-parser makes an object of `j:{}`, which the original then fails to hash'],
  [/^signing in, \.data\.googleID: port absent, original string$/, 'the original shows new users their own Google id once, since a document that was just made still has its hidden fields'],
  [/^jobs of a table with other columns, .*\.(Scope|Notes): port (string|null|absent), original (absent|string)$/, 'the port only knows the columns that the site shows'],
  [/^overviews, \.result\.error: port absent, original object$/, "the original's answer has its library's error"],
];

it('answers like the original', { timeout: 1_800_000 }, async () => {
  const PORT_AT = process.env.PORT_AT!;
  const scrape = JSON.parse(readFileSync(process.env.UNITS!, 'utf8'));

  // ---- The outside services
  type Stubs = { notion?: any; gemini?: any; images?: any };
  let stubs: Stubs = {};
  const seen = { prompts: [] as string[], uploaded: [] as string[], destroyed: [] as string[] };
  const setStubs = (change: Stubs) => {
    stubs = { ...stubs, ...change };
    writeFileSync(`${process.env.STUBS}/answers.json`, JSON.stringify(stubs));
    process.env.GEMINI_API_KEY = stubs.gemini === null ? '' : 'made-up';
  };
  setStubs({ images: {}, gemini: {} });
  /** What wanted to leave this computer in another way */
  const strays: string[] = [];
  const stop = (what: string) => {
    strays.push(what);
    return new Error(`Nothing may leave this computer: ${what}`);
  };
  https.request = ((...all: any[]) => {
    throw stop(`https to ${all[0]?.host ?? all[0]}`);
  }) as any;
  https.get = https.request as any;
  OAuth2Client.prototype.verifyIdToken = (async ({ idToken }: { idToken: any }) => {
    if (typeof idToken !== 'string' || !idToken.startsWith('fake:')) throw new Error('The fake verifier only takes tokens of the form fake:EMAIL');
    const text = idToken.slice(5);
    const payload = text.startsWith('{') ? JSON.parse(text) : { email: text, sub: `fake-${text}` };
    return { getPayload: () => payload };
  }) as any;
  cloudinary.uploader.destroy = (async (id: string, _: unknown, done?: () => void) => {
    if (stubs.images.isDown) throw new Error('the fake image store is down');
    seen.destroyed.push(id);
    done?.();
  }) as any;
  cloudinary.uploader.upload_stream = ((options: { folder: string }, done: (error: unknown, stored?: unknown) => void) => {
    const parts: Buffer[] = [];
    return new Writable({
      write: (part, _, next) => (parts.push(part), next()),
      final: (next) => {
        next();
        const { folder } = options;
        if (stubs.images.isDown) return done({ message: 'the fake image store is down', http_code: 500 });
        if (Buffer.concat(parts).toString('latin1').startsWith('not an image')) return done({ message: 'Invalid image file', name: 'Error', http_code: 400 });
        const public_id = `${folder}/made-${seen.uploaded.push(folder)}`;
        done(undefined, { public_id, secure_url: `https://res.cloudinary.com/test/image/upload/v1/${public_id}.png` });
      },
    });
  }) as any;
  const fetchLocal = globalThis.fetch;
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = async (input: any, init?: any) => {
    const url = new URL(input.url ?? input);
    if (url.hostname === '127.0.0.1') return fetchLocal(input, init);
    if (url.href.startsWith('https://www.notion.so/api/v3/')) {
      if (stubs.notion.fails) return json({}, stubs.notion.fails);
      return json(url.pathname.endsWith('/loadPageChunk') ? stubs.notion.page : stubs.notion.rows);
    }
    if (url.hostname === 'generativelanguage.googleapis.com') {
      seen.prompts.push(JSON.parse(init.body).contents[0].parts[0].text);
      const { text, isCut, fails } = stubs.gemini;
      if (fails) return json({ error: { code: 429, message: fails, status: 'RESOURCE_EXHAUSTED' } }, 429);
      return json({ candidates: [{ content: { parts: text === undefined ? [] : [{ text }] }, finishReason: isCut ? 'MAX_TOKENS' : 'STOP' }] });
    }
    throw stop(url.href);
  };
  (await import('@domains/recruitment/jobs/notion.gateway')).default.PAGE_ID = 'sample';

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

  /** How far the port's overviews are ahead, while its clock is */
  let shifted = 0;
  const compare = (step: Step, at: string, key: string, port: any, original: any): void => {
    if (IDS.has(key) && typeof port === 'string' && typeof original === 'string' && /^\d+$/.test(port)) {
      const id = hex(port);
      if (!known.has(id) && !known.has(original) && !learnt.has(id)) learnt.set(id, original);
      if (id !== original && learnt.get(id) !== original) report(step, at, port, original);
    } else if (TIMES.has(key) && typeof port === 'string' && typeof original === 'string') {
      const [a, b] = [Date.parse(port), Date.parse(original)];
      const isShifted = key === 'generatedAt' && Math.abs(a - b - shifted) < 600_000;
      if (a !== b && !isShifted && !(a >= start && b >= start)) report(step, at, port, original);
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
    if (typeof port.body?.message === 'string' && LIBRARY.test(original.body?.message)) {
      if (port.body.message !== original.body.message) report(step, '.message of its library', port.body.message, original.body.message);
      compare(step, '', '', { ...port.body, message: '' }, { ...original.body, message: '' });
      return;
    }
    compare(step, '', '', port.body, original.body);
  };

  /** Compares what both sides asked of the outside services. */
  const compareSeen = async (kind: string) => {
    const step: Step = { kind, path: 'what the outside services were asked' };
    compare(step, 'asked', '', JSON.parse(readFileSync(`${process.env.STUBS}/seen.json`, 'utf8')), seen);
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
  let lastPort: Answer;
  /** Asks both with the cookies that each side gave. */
  const visit = async (method: string, path: string, port: string[], original: string[], { kind = 'sessions', csrf = true, body }: { kind?: string; csrf?: boolean; body?: unknown } = {}) => {
    const step: Step = { kind, method, path: path.startsWith('/') ? path : `/api/v2/users/${path}`, body: body instanceof Form ? body.data.toString('latin1').slice(0, 200) : (body ?? { port, original }) };
    total.set(kind, (total.get(kind) ?? 0) + 1);
    const a = await send(PORT_AT, method, step.path, {
      headers: { Cookie: [...guestCookies, ...port].join('; '), ...(csrf ? { 'X-CSRF-Token': guestBody.csrfToken } : {}) },
      body,
    });
    const b = await send(APP_AT, method, step.path, {
      headers: { Cookie: [...cookies, ...original].join('; '), ...(csrf ? { 'X-CSRF-Token': token } : {}) },
      body,
    });
    lastPort = a;
    if (hasContent(a) && hasContent(b)) filled.set(kind, (filled.get(kind) ?? 0) + 1);
    if (a.status !== b.status) report(step, `status ${a.status} vs ${b.status} (${a.body?.message ?? a.body?.error ?? ''})`, a.body, b.body);
    else {
      const inOwnWords = typeof a.body?.message === 'string' && LIBRARY.test(b.body?.message);
      if (inOwnWords && a.body.message !== b.body.message) report(step, '.message of its library', a.body.message, b.body.message);
      compare(step, '', '', inOwnWords ? { ...a.body, message: '' } : a.body, inOwnWords ? { ...b.body, message: '' } : b.body);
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

    // ---- Signing in, with the same made-up tokens on both sides
    type Person = { port: string[]; original: string[]; portId: string };
    const people: Person[] = [];
    const login = async (idToken: unknown): Promise<Person> => {
      const [port, original] = await visit('POST', 'google/authenticate', [], [], { kind: 'signing in', body: { idToken } });
      return { port, original, portId: lastPort.body?.data?._id };
    };
    const google = (payload: object) => `fake:${JSON.stringify(payload)}`;
    const as = (person: Person, method: string, path: string, kind: string, body?: unknown) =>
      visit(method, path, person.port, person.original, { kind, body });
    const enter = async (payload: object) => {
      const person = await login(google(payload));
      for (const path of ['validate', 'me']) await as(person, 'GET', path, 'signing in');
      people.push(person);
      return person;
    };
    const newStudent = await enter({ email: 'wxyz0001@student.monash.edu', picture: 'https://example.com/a.png', sub: 'g1' });
    await enter({ email: 'wxyz0001@student.monash.edu', picture: 'https://example.com/b.png', sub: 'g1' });
    await enter({ email: 'wxyz0002@student.monash.edu', sub: 'g1' }); // Google's id finds the first account
    await enter({ email: 'wxyz0001@student.monash.edu', sub: 'g2' });
    await enter({ email: 'WXYZ0001@student.monash.edu', sub: 'g3' });
    await enter({ email: 'jo.smith@monash.edu', sub: 'g4' });
    await enter({ email: 'jo.brown@monash.edu', picture: '', sub: 'g5' });
    await enter({ email: 'Jo.Green@monash.edu', picture: null, sub: 'g6' });
    const boss = await enter({ email: users[0].email, sub: 'g7' });
    for (const name of ['jo', 'Jo', 'wxyz0001', 'WXYZ0001']) await ask({ kind: 'a user', path: `/api/v2/users/${name}` });
    for (const email of [
      'x@gmail.com', 'abc0001@student.monash.edu', 'abcd001@student.monash.edu', 'abcd0001@monash.edu', 'a.b.c@monash.edu', 'jo@monash.edu', 'jo1.smith@monash.edu',
      'abcd0001@student.monash.edu\n', ' abcd0001@student.monash.edu', 'abcd0001@student.monash.edu.au', 'abcd0001@STUDENT.monash.edu', 'abcd٠001@student.monash.edu', 'jo.smıth@monash.edu', '', null, undefined,
    ])
      await login(google({ email, sub: 'g9' }));
    for (const token of [undefined, null, '', 'x', 5, {}, ['fake:x'], 'fake:']) await login(token);
    for (const person of people.slice(0, 1)) {
      const [port, original] = await as(person, 'POST', 'refresh', 'signing in'); // a later login ended this session
      expect([port, original]).toEqual([['', ''], ['', '']]);
    }
    const newest = people.at(-2)!;
    const [port, original] = await as(newest, 'POST', 'refresh', 'signing in');
    await as({ ...newest, port, original }, 'GET', 'validate', 'signing in');
    await as({ ...newest, port, original }, 'POST', 'logout', 'signing in');
    await as({ ...newest, port, original }, 'POST', 'refresh', 'signing in');
    const everyone = '/api/v2/users';
    await as(boss, 'GET', everyone, 'signing in');

    // ---- Pictures
    const file = (name: string, data: string | Buffer, fileName = 'a.png'): Field => [name, data, fileName];
    const picture = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(200_000, 7)]);
    const put = async (person: Person | null, body: unknown) => {
      await visit('POST', 'upload-avatar', person?.port ?? [], person?.original ?? [], { kind: 'avatars', body });
      await compareSeen('avatars');
    };
    await put(null, new Form([file('avatar', picture)]));
    const owner = await login(google({ email: 'wxyz0001@student.monash.edu', sub: 'g1' }));
    await put(owner, new Form([file('avatar', picture)]));
    await as(owner, 'GET', 'validate', 'avatars');
    await put(owner, new Form([['other', 'text'], file('avatar', 'a\r\n--b', 'my "photo";.png')]));
    for (const body of [
      new Form([]), new Form([['avatar', 'text']]), new Form([file('avatar', '', '')]), new Form([file('avatar', 'x', '')]), new Form([file('picture', 'x')]),
      new Form([file('avatar', 'x'), file('avatar', 'y')]), new Form([file('avatar', 'x'), file('other', 'y')]), new Form([file('other', 'y'), file('avatar', 'x')]),
      new Form([file('avatar', 'not an image')]), new Form([['a', 'b']], { isCut: true }), new Form([['a', 'b']], { type: 'multipart/form-data' }),
      { avatar: 'x' }, undefined, new Form([file('avatar', '')]),
    ])
      await put(owner, body);
    setStubs({ images: { isDown: true } });
    await put(owner, new Form([file('avatar', picture)]));
    await as(owner, 'GET', 'validate', 'avatars');
    setStubs({ images: {} });

    const setLogo = async (person: Person | null, body: unknown) => {
      await visit('PUT', '/api/v2/jobs/logos', person?.port ?? [], person?.original ?? [], { kind: 'logos', body });
      await compareSeen('logos');
    };
    const logo = file('logo', picture);
    await visit('GET', '/api/v2/jobs/logos', [], [], { kind: 'refusals' });
    await setLogo(null, new Form([['organisation', 'Acme'], logo]));
    await setLogo(owner, new Form([['organisation', 'Acme'], logo]));
    await setLogo(boss, new Form([['organisation', '  Acme '], logo]));
    await setLogo(boss, new Form([logo, ['organisation', 'ACME']]));
    for (const name of ['\ufeffÉcole\u00a0', '\u0085x', 'İstanbul', 'ΟΔΟΣ', '   ', 'a/b', '50%'])
      await setLogo(boss, new Form([['organisation', name], logo]));
    for (const body of [
      new Form([logo]), new Form([['organisation', ''], logo]), new Form([['organisation', 'Acme']]), new Form([['organisation', 'Acme'], file('avatar', 'x')]),
      new Form([['organisation', 'a'], ['organisation', 'b'], logo]), new Form([['organisation', 'Acme'], file('logo', 'not an image')]), { organisation: 'Acme' }, {},
    ])
      await setLogo(boss, body);
    await visit('GET', '/api/v2/jobs/logos', [], [], { kind: 'logos' });
    for (const name of ['acme', 'acme', '%C3%89COLE%20', 'x', 'a%2Fb', 'nobody'])
      for (const person of [owner, boss]) {
        await visit('DELETE', `/api/v2/jobs/logos/${name}`, person.port, person.original, { kind: 'logos' });
        await compareSeen('logos');
      }
    await visit('GET', '/api/v2/jobs/logos', [], [], { kind: 'logos' });

    // ---- Jobs, of a made-up page of Notion
    const SCHEMA: Record<string, [string, string]> = {
      title: ['title', 'Opportunity title'], org: ['text', 'Organisation'], stat: ['status', 'Status'], role: ['multi_select', 'Role Type'], link: ['url', 'Application Link'],
      close: ['date', 'Close Date'], seen: ['date', 'Last Verified'], source: ['url', 'Source Link'], scope: ['text', 'Scope'], who: ['text', 'Eligibility'],
      talk: ['text', 'Interview Window'], time: ['multi_select', 'Time Commitment'],
    };
    const pageOf = (schema: typeof SCHEMA, twice: boolean) => {
      const wrap = (value: unknown) => (twice ? { value: { value, role: 'reader' } } : { value });
      const columns = Object.fromEntries(Object.entries(schema).map(([key, [type, name]]) => [key, { type, name }]));
      return {
        recordMap: {
          block: { text: wrap({ type: 'text' }), none: {}, view: wrap({ type: 'collection_view', collection_id: 'c1', view_ids: ['v1', 'v2'], space_id: 's1' }) },
          collection: { c1: wrap({ schema: columns }) },
        },
      };
    };
    const day = (ahead: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date(Date.now() + ahead * DAY));
    const date = (start: unknown) => [['‣', [['d', { type: 'date', start_date: start }]]]];
    const CELLS: Record<string, unknown[]> = {
      title: [[['Events '], ['officer', [['b']]]], [['Treasurer']], [[' A <b>"job"</b> & more ']], [], undefined],
      org: [[['Example Robotics Club']], [['École']], undefined],
      stat: [[['OPEN']], [['OPEN']], [['OPEN']], [['open']], [['CLOSED']], [['closed']], [['Opening Soon']], [['OPENING SOON']], [['Else']], [['']], undefined],
      role: [[['Events, IT']], [['IT,  HR ']], [['it']], [['\ufeffIT\u00a0,\u0085HR']], [['IT,']], [['']], [['Marketing / Media']], [['Team']], undefined],
      link: [[['https://example.com/apply']], [['']], undefined],
      close: [...[-400, -2, -1, 0, 1, 2, 400].map((ahead) => date(day(ahead))), date('not a date'), date(null), [['‣']], undefined],
      seen: [date(day(-3)), undefined], source: [[['https://example.com/source']], undefined], scope: [[['Two '], ['parts']], undefined], who: [[['Anyone']], undefined],
      talk: [[['March']], undefined], time: [[['Casual,Volunteer']], undefined],
    };
    const rowsOf = (count: number, only: Record<string, unknown> = {}) => {
      const ids = Array.from({ length: count }, (_, i) => `job-${i}-0a`);
      const block = ids.map((id, i) => {
        const properties = Object.fromEntries(Object.entries(CELLS).map(([key, all]) => [key, pick(all)]));
        const record = random(12) ? { id, properties: { ...properties, ...only } } : { id };
        return [id, i % 3 ? { value: { value: record, role: 'reader' } } : { value: record }];
      });
      return { ids, rows: { result: { reducerResults: { collection_group_results: { blockIds: ids } } }, recordMap: { block: Object.fromEntries(block) } } };
    };
    const showJobs = async (notion: unknown, ids: string[], kind = 'jobs') => {
      setStubs({ notion });
      await visit('POST', '/api/v2/jobs/refresh-cache', boss.port, boss.original, { kind: 'jobs' });
      for (const path of ['', '/open', '/status/open', '/status/CLOSED', '/status/opening%20SOON', '/role-type/it', '/role-type/HR', '/role-type/marketing%20%2F%20media', ...ids.map((id) => `/${id}`)])
        await visit('GET', `/api/v2/jobs${path}`, [], [], { kind });
    };
    for (let i = 0; i < 12; i++) {
      const { ids, rows } = rowsOf(30);
      await showJobs({ page: pageOf(SCHEMA, i % 2 === 1), rows }, ids.slice(0, 5));
    }
    const { ids: jobIds, rows: jobRows } = rowsOf(8);
    const page = pageOf(SCHEMA, false);
    for (const path of ['/status/x', '/status/%20open', '/role-type/x', '/role-type/', '/nobody', '/JOB-0-0A', '/open/x', '/status']) await visit('GET', `/api/v2/jobs${path}`, [], [], { kind: 'refusals' });
    await visit('POST', '/api/v2/jobs/refresh-cache', [], [], { kind: 'refusals' });
    const missing = structuredClone(jobRows);
    delete (missing.recordMap.block as any)[jobIds[2]];
    await showJobs({ page, rows: missing }, jobIds, 'jobs, one without its row');
    await showJobs({ page, rows: rowsOf(0).rows }, [], 'jobs');
    await showJobs({ page, rows: jobRows, fails: 500 }, jobIds.slice(0, 1), 'refusals');
    await showJobs({ page: { recordMap: { block: { a: { value: { type: 'text' } } }, collection: {} } }, rows: jobRows }, [], 'refusals');
    for (const [a, b] of [[{}, jobRows], [page, {}]]) await showJobs({ page: a, rows: b }, [], 'refusals');
    const { scope: _, ...fewer } = SCHEMA;
    await showJobs({ page: pageOf({ ...fewer, extra: ['text', 'Notes'] }, false), rows: jobRows }, jobIds, 'jobs of a table with other columns');
    await showJobs({ page, rows: jobRows }, jobIds);

    // ---- Overviews by Gemini
    const kind = 'overviews';
    const regenerate = async (code: string, body?: unknown) => {
      await visit('POST', `/api/admin/${code}/ai-overview/regenerate`, [], [], { kind, body });
      await compareSeen(kind);
      await ask({ kind, path: `/api/v2/units/${code}?populateReviews=true` });
    };
    const [codeD, codeE, codeF] = [quiet[500], quiet[501], quiet[502]];
    const reviewers: Person[] = [];
    for (let i = 0; i < 17; i++) reviewers.push(await login(`fake:revw${1000 + i}@student.monash.edu`));
    const TEXTS = [
      'Fine.', `a \n\t b\u00a0\u0085c\ufeff d  `, 'x'.repeat(801), `${'y'.repeat(798)}😀z`, `${'y'.repeat(799)} z`, `${'y'.repeat(700)}${'  '.repeat(60)}`, `<b>"it's" & more</b>`, '\u200bzero\u200b', 'é'.repeat(800),
    ];
    const RATINGS: [string, number[], number[]][] = [
      [codeD, [3, 3, 3, 3, 3, 3, 3, 4], [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5]], // 3.125, a tie that the double is
      [codeE, Array.from({ length: 17 }, (_, i) => i % 6), Array.from({ length: 17 }, (_, i) => (i * 7 % 51) / 10)], // more than one prompt takes
      [codeF, [4.4, 4.3], [1.1, 1.2]], // 4.35, which is less as a double
      ...[[1.1, 1.2], [2.2, 2.3], [0, 0.1], [4.9, 5], [0.2, 0.3, 0.3], [4, 4.5], [2, 2.5, 2.5, 2.5]].map((some, i): [string, number[], number[]] => [quiet[700 + i], some, some]),
    ];
    let written = 0;
    for (const [code, overall, others] of RATINGS)
      for (const [i, overallRating] of overall.entries()) {
        const body = { ...REVIEW, title: `<${i}> & "so"`, description: TEXTS[written++ % TEXTS.length], overallRating, contentRating: others[i], facultyRating: others.at(-1 - i), relevancyRating: overall.at(-1 - i), year: i % 5 ? 2025 : 0, grade: i % 3 ? 'HD' : null };
        await as(reviewers[i], 'POST', `/api/v2/reviews/${code}/create`, 'writing a review', body);
        await new Promise((resolve) => setTimeout(resolve, 2)); // or two may have the same time, and either order is right
      }
    setStubs({ gemini: { text: ' \ufeffStudents say <b>"so"</b>.\u0085\n' } });
    for (const code of [codeD, codeE, codeF, codeF.toUpperCase(), quiet[600], 'abc9999']) await regenerate(code);
    for (const body of [{ force: false }, { force: 0 }, { force: null }, { force: 'false' }, { force: true }, [], { delayMs: 5 }]) await regenerate(codeD, body);
    for (const gemini of [{ text: 'Cut off', isCut: true }, {}, { text: '' }, { text: '  ' }, { fails: 'Quota exceeded' }, null, { text: 'Again' }]) {
      setStubs({ gemini });
      await regenerate(codeD);
    }
    const all = (body: object) => visit('POST', '/api/admin/ai-overview/regenerate', [], [], { kind, body: { delayMs: 0, ...body } }).then(() => compareSeen(kind));
    await all({});
    await all({});
    for (const [days, force] of [[119, false], [121, false], [0, true]] as const) {
      setClock(days * DAY);
      shifted = days * DAY;
      const back = { $dateSubtract: { startDate: '$aiOverview.generatedAt', unit: 'day', amount: days } };
      await of('units').updateMany({ 'aiOverview.generatedAt': { $type: 'date' } }, [{ $set: { 'aiOverview.generatedAt': back } }]);
      await regenerate(codeD, { force });
      await all({ force });
      setClock(0);
    }
    await visit('GET', '/api/admin/invalidate-cache', [], [], { kind });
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
  lines.push(...new Set(strays.map((it) => `\nWANTED TO LEAVE THIS COMPUTER: ${it}`)));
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
  expect(strays).toEqual([]);
  // Nobody has a notification before the first reaction.
  for (const kind of total.keys()) if (!['refusals', 'notifications', 'odd cookies'].includes(kind)) expect(filled.get(kind) ?? 0, kind).toBeGreaterThan(0);
});
