import { dangerouslyDeleteByTag } from '@vercel/functions';
import type { Response } from 'express';

import type { Id } from '@shared/types';

import CacheProvider from './cache';

const CDN_TAG = 'unit-lists';
const ALL_PAGES_TAG = 'unit-pages';
const pageTag = (unitId: Id) => `unit-page-${unitId}`;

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

/** Name a unit page for the CDN, so that a changed review can remove it. */
export function tagUnitPage(res: Response, unitId: Id) {
  res.set('Vercel-Cache-Tag', `${ALL_PAGES_TAG},${pageTag(unitId)}`);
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
 * Forget every stored unit list, and the page of the given unit. Without a unit
 * it forgets every unit page, for changes that touch several. Await it after a
 * change they show, such as a review, so that whoever made the change sees it.
 * Does nothing outside Vercel. If it fails, the copies expire on their own: the
 * lists after an hour each, the pages after five minutes.
 */
export async function clearUnitLists(unitId?: Id) {
  try {
    await CacheProvider.invalidate(POPULAR_UNITS_KEY);
  } catch (error) {
    // The CDN's copies still have to go
    console.error('Redis purge error', error);
  }
  try {
    // "Invalidate" would still show the old list once, to the reviewer
    await dangerouslyDeleteByTag([
      CDN_TAG,
      unitId ? pageTag(unitId) : ALL_PAGES_TAG,
    ]);
  } catch (error) {
    console.error('CDN purge error', error);
  }
}
