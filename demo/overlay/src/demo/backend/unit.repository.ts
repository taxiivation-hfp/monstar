import { store } from '../store';
import { INDEX_FIELDS } from './fields.generated';
import Unit from './unit.model';

/** The queries of the real repository that unitIndex.service.ts uses. */
export default {
  findAllForIndex: () => Unit.find({}, INDEX_FIELDS).sort({ _id: 1 }).exec(),

  findAllLive: async () =>
    (await store()).units
      .filter((unit) => unit.reviews.length || unit.tags.length)
      .map(({ unitCode, avgOverallRating, tags, reviews }) => ({
        unitCode,
        avgOverallRating,
        tags,
        reviewCount: reviews.length,
      })),
};
