import mongoose from 'mongoose';
import request from 'supertest';

import CacheProvider from '@infrastructure/cache/cache';
import {
  accessTokenCookie,
  getCsrf,
  seedUserWithReview,
} from '@shared/testing/helpers';

// What Vercel puts here for each request (get-context.js in @vercel/functions)
const CONTEXT = Symbol.for('@vercel/request-context');
const context = globalThis as unknown as Record<symbol, unknown>;

/**
 * Stand in for the CDN: keeps what the API marks as cacheable, by URL and tag,
 * and drops a tag when the API asks for it.
 */
const cdn = {
  stored: new Map<string, { tags: string[]; body: any }>(),
  purge: vi.fn(async (tags: string[]) => {
    for (const [url, entry] of cdn.stored)
      if (entry.tags.some((tag) => tags.includes(tag))) cdn.stored.delete(url);
  }),
  async get(url: string) {
    const hit = cdn.stored.get(url);
    if (hit) return { cache: 'HIT', body: hit.body };
    const { headers, body, text } = await request(global.app).get(url);
    if (
      headers['cache-control']?.includes('s-maxage') &&
      !headers['set-cookie']
    )
      cdn.stored.set(url, {
        tags: headers['vercel-cache-tag'].split(','),
        body: url.startsWith('/unit/') ? text : body,
      });
    return { cache: 'MISS', body: url.startsWith('/unit/') ? text : body };
  },
};

describe('unit lists on the CDN', () => {
  const list = '/api/v2/units/filter?limit=100';
  const popular = '/api/v2/units/popular';

  beforeEach(() => {
    cdn.stored.clear();
    cdn.purge.mockClear();
    context[CONTEXT] = {
      get: () => ({ purge: { dangerouslyDeleteByTag: cdn.purge } }),
    };
  });
  afterEach(() => delete context[CONTEXT]);

  const send = async (
    userId: string,
    method: 'post' | 'put' | 'delete' | 'patch',
    url: string,
    body = {}
  ) => {
    const { token, cookies } = await getCsrf(global.app);
    return request(global.app)
      [method](url)
      .set('Cookie', [...cookies, accessTokenCookie(userId)].join('; '))
      .set('x-csrf-token', token)
      .send(body);
  };

  const review = {
    title: 'Solid unit',
    semester: 'First semester',
    year: 2026,
    overallRating: 1,
    relevancyRating: 1,
    facultyRating: 1,
    contentRating: 1,
    description: 'Worth taking',
  };

  const reviewCount = async (unitCode: string) =>
    (await cdn.get(list)).body.units.find((u: any) => u.unitCode === unitCode)
      .reviews.length;

  it('answers repeat visits from the CDN', async () => {
    for (const url of [list, popular]) {
      expect((await cdn.get(url)).cache).toBe('MISS');
      expect((await cdn.get(url)).cache).toBe('HIT');
    }
  });

  it('shows a reviewer their own review in the list right away', async () => {
    const { userId } = await seedUserWithReview();
    const before = await reviewCount('fit2095');
    await cdn.get(popular);

    const res = await send(
      userId,
      'post',
      '/api/v2/reviews/fit2095/create',
      review
    );

    expect(res.status).toBe(201);
    expect((await cdn.get(popular)).cache).toBe('MISS');
    expect(await reviewCount('fit2095')).toBe(before + 1);
  });

  it('forgets the lists when a review is edited or deleted', async () => {
    const { userId, reviewId } = await seedUserWithReview();

    await cdn.get(list);
    expect((await cdn.get(list)).cache).toBe('HIT');
    await send(userId, 'put', `/api/v2/reviews/update/${reviewId}`, {
      overallRating: 1,
    });
    expect((await cdn.get(list)).cache).toBe('MISS');

    await send(userId, 'delete', `/api/v2/reviews/delete/${reviewId}`);
    expect((await cdn.get(list)).cache).toBe('MISS');
  });

  it('forgets the lists when an account and its reviews are deleted', async () => {
    const { userId } = await seedUserWithReview();
    await cdn.get(list);
    expect((await cdn.get(list)).cache).toBe('HIT');

    await send(userId, 'delete', `/api/v2/users/delete/${userId}`);

    expect((await cdn.get(list)).cache).toBe('MISS');
  });

  describe('unit pages', () => {
    const page = '/unit/fit2095';
    const other = '/unit/fit1049';

    beforeEach(() => {
      // Stands in for the renderer the frontend build produces
      global.app.set('unitPages', {
        indexHtml: '',
        renderUnitPage: (unit: object) => JSON.stringify(unit),
        renderNotFoundPage: () => '',
      });
    });
    afterEach(() => {
      global.app.set('unitPages', undefined);
    });

    it('takes a deleted review off its page and leaves other pages', async () => {
      const { userId } = await seedUserWithReview();
      const { body } = await send(
        userId,
        'post',
        '/api/v2/reviews/fit2095/create',
        review
      );
      expect((await cdn.get(page)).body).toContain(review.description);
      await cdn.get(other);
      expect((await cdn.get(page)).cache).toBe('HIT');

      await send(userId, 'delete', `/api/v2/reviews/delete/${body._id}`);

      const after = await cdn.get(page);
      expect(after.cache).toBe('MISS');
      expect(after.body).not.toContain(review.description);
      expect((await cdn.get(other)).cache).toBe('HIT');
    });

    it('takes the reviews of a deleted account off every page', async () => {
      const { userId } = await seedUserWithReview();
      await send(userId, 'post', '/api/v2/reviews/fit2095/create', review);
      await cdn.get(page);

      await send(userId, 'delete', `/api/v2/users/delete/${userId}`);

      const after = await cdn.get(page);
      expect(after.cache).toBe('MISS');
      expect(after.body).not.toContain(review.description);
    });
  });

  it('keeps the lists when someone reacts to a review', async () => {
    const { userId, reviewId } = await seedUserWithReview();
    await cdn.get(list);

    await send(userId, 'patch', `/api/v2/reviews/toggle-reaction/${reviewId}`, {
      reactionType: 'dislike',
    });

    expect((await cdn.get(list)).cache).toBe('HIT');
  });

  it('saves the review even if the purge fails', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    await mongoose.connection
      .collection('users')
      .insertOne({ _id: new mongoose.Types.ObjectId(userId), reviews: [] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    cdn.purge.mockRejectedValueOnce(new Error('429'));

    const res = await send(
      userId,
      'post',
      '/api/v2/reviews/fit2095/create',
      review
    );

    expect(res.status).toBe(201);
    expect(cdn.purge).toHaveBeenCalledTimes(1);
  });

  it('saves the review and purges the CDN even if Redis fails', async () => {
    const { userId } = await seedUserWithReview();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const redis = vi
      .spyOn(CacheProvider, 'invalidate')
      .mockRejectedValue(new Error('Redis is down'));

    const res = await send(
      userId,
      'post',
      '/api/v2/reviews/fit2095/create',
      review
    );
    expect(redis).toHaveBeenCalled();
    redis.mockRestore();

    expect(res.status).toBe(201);
    expect(cdn.purge).toHaveBeenCalledTimes(1);
  });

  it('stores nothing where Vercel offers no purge', async () => {
    delete context[CONTEXT];

    for (const url of [list, popular]) {
      const { headers } = await request(global.app).get(url);
      expect(headers['cache-control']).toBeUndefined();
      expect(headers['vercel-cache-tag']).toBeUndefined();
    }
  });
});
