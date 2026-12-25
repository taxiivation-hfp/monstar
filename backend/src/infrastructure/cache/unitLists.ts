import { dangerouslyDeleteByTag } from '@vercel/functions';
import type { Response } from 'express';

import CacheProvider from './cache';

const CDN_TAG = 'unit-lists';

export const POPULAR_UNITS_KEY = 'units:popular-cards';

/**
 * Let Vercel's CDN answer a unit list. Only for responses that are the same for
 * everyone. The CDN never stores a response that sets a cookie, and csurf sets
 * one on a first request.
 */
export function storeUnitListOnCdn(res: Response) {
  res.removeHeader('Set-Cookie');
  res.set({
    'Cache-Control':
      'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    'Vercel-Cache-Tag': CDN_TAG,
  });
}

/**
 * Forget every stored unit list. Await it after a change the lists show, such
 * as a review, so that whoever made the change sees it. Does nothing outside
 * Vercel. If it fails, the lists catch up when the CDN copy expires.
 */
export async function clearUnitLists() {
  await CacheProvider.invalidate(POPULAR_UNITS_KEY);
  try {
    // "Invalidate" would still show the old list once, to the reviewer
    await dangerouslyDeleteByTag(CDN_TAG);
  } catch (error) {
    console.error('CDN purge error', error);
  }
}
