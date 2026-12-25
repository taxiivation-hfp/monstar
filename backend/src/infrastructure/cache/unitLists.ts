import { dangerouslyDeleteByTag } from '@vercel/functions';
import type { Response } from 'express';

import CacheProvider from './cache';

const CDN_TAG = 'unit-lists';

export const POPULAR_UNITS_KEY = 'units:popular-cards';

/**
 * Let Vercel's CDN answer a unit list for up to an hour. Only for responses that
 * are the same for everyone. The CDN never stores a response that sets a
 * cookie, and csurf sets one on a first request.
 */
export function storeUnitListOnCdn(res: Response) {
  if (!canPurge()) return;

  res.removeHeader('Set-Cookie');
  res.set({
    'Cache-Control': 'public, max-age=0, s-maxage=3600',
    'Vercel-Cache-Tag': CDN_TAG,
  });
}

/**
 * Vercel hands each request a purge function. `@vercel/functions` skips the
 * purge in silence without it, so then nothing may be stored either.
 */
function canPurge() {
  const context = (globalThis as any)[Symbol.for('@vercel/request-context')];
  return Boolean(context?.get?.()?.purge);
}

/**
 * Forget every stored unit list. Await it after a change the lists show, such
 * as a review, so that whoever made the change sees it. Does nothing outside
 * Vercel. If it fails, the lists catch up when their copies expire,
 * after an hour each.
 */
export async function clearUnitLists() {
  try {
    await CacheProvider.invalidate(POPULAR_UNITS_KEY);
  } catch (error) {
    // The CDN's copies still have to go
    console.error('Redis purge error', error);
  }
  try {
    // "Invalidate" would still show the old list once, to the reviewer
    await dangerouslyDeleteByTag(CDN_TAG);
  } catch (error) {
    console.error('CDN purge error', error);
  }
}
