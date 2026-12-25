import { IUnit } from '@features/units/unit.schema';
import {
  NOT_ON_CARDS,
  PAGE_AUTHOR_FIELDS,
  POPULAR_AUTHOR_FIELDS,
  POPULAR_UNIT_FIELDS,
  REQUIRED_BY_FIELDS,
  USER_REVIEW_UNIT_FIELDS,
} from './backend/fields.generated';
import { countGrades } from './backend/gradeCounts';
import { INVISIBLE, NEEDED_INVISIBLE } from './backend/invisible.generated';
import { checkNumbers } from './backend/review.numbers';
import { buildFilterQuery } from './backend/unit.filterHelpers';
import { getSortCriteria, isValidSortOption } from './backend/unit.sortOptions';
import { omit, pick } from './fields';
import { matches } from './matches';
import { Call, Fail, route } from './router';
import { demoStudent, likeNotification } from './seed';
import { DEMO_USER_ID, DemoReview, DemoUser, newId, Store } from './store';

/* ----------------------------------- Units ---------------------------------- */

const cardFields = (unit: IUnit) => ({
  ...omit(unit, NOT_ON_CARDS),
  reviewCount: unit.reviews.length,
});

const findUnit = ({ db, params }: Call) => {
  const unit = db.unit(params['code']);
  if (!unit) throw new Fail(404, 'Unit not found');
  return unit;
};

/** Repeated keys become arrays, as in Express. */
const toObject = (query: URLSearchParams) =>
  Object.fromEntries(
    [...new Set(query.keys())].map((key) => {
      const values = query.getAll(key);
      return [key, values.length > 1 ? values : values[0]];
    })
  );

route('GET', '/units/:code', (call) => {
  // The backend leaves written rules out unless a query names them
  const unit = omit(findUnit(call), ['requisites.written']);
  if (call.query.get('populateReviews') !== 'true') return unit;
  const reviews = call.db.data.reviews.filter((r) => r.unit === unit._id);
  return {
    ...unit,
    reviews: reviews.map((r) => withAuthor(call.db, r, PAGE_AUTHOR_FIELDS)),
    gradeCounts: countGrades(reviews.map((review) => review.grade)),
  };
});

route('GET', '/units/popular', ({ db }) =>
  [...db.units]
    .sort((a, b) => b.reviews.length - a.reviews.length)
    .slice(0, 10)
    .map(cardFields)
);

route('GET', '/units/filter', ({ db, query }) => {
  const sort = query.get('sort') ?? 'Alphabetic';
  if (!isValidSortOption(sort)) throw new Fail(400, `Invalid sort: ${sort}`);
  const limit = Math.min(Number(query.get('limit') ?? 10), 100);
  const offset = Number(query.get('offset') ?? 0);

  const filter = buildFilterQuery(toObject(query));
  const order = Object.entries(getSortCriteria(sort));
  const valueOf = (unit: IUnit, key: string): any =>
    key === 'reviewCount'
      ? unit.reviews.length
      : key === 'hasReviews'
        ? Number(unit.reviews.length > 0)
        : unit[key as keyof IUnit];

  const found = db.units
    .filter((unit) => matches(unit, filter))
    .sort((a, b) => {
      for (const [key, direction] of order) {
        const [x, y] = [valueOf(a, key), valueOf(b, key)];
        if (x !== y) return x < y ? -direction : direction;
      }
      return 0;
    });
  if (!found.slice(offset, offset + limit).length)
    throw new Fail(404, 'No units match the given query');
  return {
    units: found.slice(offset, offset + limit).map(cardFields),
    total: found.length,
  };
});

route('GET', '/units/:code/required-by', (call) => {
  const code = findUnit(call).unitCode.toUpperCase();
  return call.db.units
    .filter((unit) =>
      unit.requisites.prerequisites.some((group) => group.units.includes(code))
    )
    .map((unit) => pick(unit, REQUIRED_BY_FIELDS));
});

/* ---------------------------------- Reviews --------------------------------- */

const EDITABLE = [
  'title',
  'semester',
  'grade',
  'year',
  'overallRating',
  'relevancyRating',
  'facultyRating',
  'contentRating',
  'description',
] as const;

const editable = (body: any): Partial<DemoReview> => {
  const fields = Object.fromEntries(
    EDITABLE.filter((key) => key in body).map((key) => [key, body[key]])
  );
  if (typeof fields['description'] === 'string')
    fields['description'] = fields['description'].replace(/\n{3,}/g, '\n\n');
  return fields;
};

// The limits of the backend's review.service.ts. A review keeps longer text it
// already has
const MAX_LENGTHS = { title: 100, description: 5000, semester: 100 } as const;

const checkLengths = (fields: Partial<DemoReview>, stored?: DemoReview) => {
  for (const [name, max] of Object.entries(MAX_LENGTHS)) {
    const field = name as keyof typeof MAX_LENGTHS;
    const value: unknown = fields[field];
    if (value == null || value === stored?.[field]) continue;
    if (typeof value !== 'string' || value.length > max)
      throw new Fail(
        400,
        `The review ${field} must be at most ${max} characters of text`
      );
  }
  return fields;
};

/** As the backend sends it. Only `/reviews/me` has the grade. */
const withoutGrade = (review: DemoReview) => omit(review, ['grade']);

const withAuthor = (db: Store, review: DemoReview, fields: string) => {
  const author = db.user(review.author);
  return {
    ...withoutGrade(review),
    author: author && pick(author, fields),
  };
};

const withUnit = (db: Store, review: DemoReview, fields: string) => {
  const unit = db.units.find((u) => u._id === review.unit)!;
  return {
    ...withoutGrade(review),
    unit: pick(unit, fields),
  };
};

const findReview = ({ db, params }: Call) => {
  const review = db.data.reviews.find((r) => r._id === params['id']);
  if (!review) throw new Fail(404, 'Review not found');
  return review;
};

const ownReview = (call: Call) => {
  const user = call.needUser();
  const review = findReview(call);
  if (review.author !== user._id)
    throw new Fail(401, 'You are not authorized to change this review');
  return review;
};

const removeReview = (db: Store, id: string) => {
  const { data } = db;
  data.reviews = data.reviews.filter((review) => review._id !== id);
  data.notifications = data.notifications.filter((n) => n.review !== id);
  for (const user of data.users) {
    user.likedReviews = user.likedReviews.filter((liked) => liked !== id);
    user.dislikedReviews = user.dislikedReviews.filter((d) => d !== id);
  }
};

route('GET', '/reviews/popular', ({ db, query }) =>
  [...db.data.reviews]
    .sort((a, b) => b.likes - a.likes)
    .slice(0, Number(query.get('n') ?? 10))
    .map((review) => ({
      ...withUnit(db, review, POPULAR_UNIT_FIELDS),
      author: withAuthor(db, review, POPULAR_AUTHOR_FIELDS).author,
    }))
);

route('GET', '/reviews/me', ({ db, needUser }) => {
  const user = needUser();
  return db.data.reviews
    .filter((review) => review.author === user._id)
    .map((review) => ({
      ...withUnit(db, review, USER_REVIEW_UNIT_FIELDS),
      grade: review.grade,
    }));
});

route('GET', '/reviews/user/:id', ({ db, params }) =>
  db.data.reviews
    .filter((review) => review.author === params['id'])
    .map((review) => withUnit(db, review, USER_REVIEW_UNIT_FIELDS))
);

route('POST', '/reviews/:code/create', (call) => {
  const { db, body } = call;
  const user = call.needUser();
  const unit = findUnit(call);
  if (db.data.reviews.some((r) => r.author === user._id && r.unit === unit._id))
    throw new Fail(409, 'You have already reviewed this unit');

  checkNumbers({ ...editable(body) });
  const now = new Date().toISOString();
  const review = {
    grade: null,
    ...checkLengths(editable(body)),
    _id: newId(),
    likes: 0,
    dislikes: 0,
    author: user._id,
    unit: unit._id,
    createdAt: now,
    updatedAt: now,
  } as DemoReview;
  db.data.reviews.push(review);

  // Nobody else is here to like it, so a made-up student does
  const liker = db.data.users[0];
  review.likes++;
  liker.likedReviews.push(review._id);
  db.data.notifications.push(likeNotification(liker, review, unit, now));
  return { ...review, likes: 0 };
});

route('PUT', '/reviews/update/:id', (call) => {
  const review = ownReview(call);
  checkNumbers({ ...editable(call.body) }, review);
  Object.assign(review, checkLengths(editable(call.body), review), {
    updatedAt: new Date().toISOString(),
  });
  return {
    message: 'Review successfully updated',
    review: withoutGrade(review),
  };
});

route('DELETE', '/reviews/delete/:id', (call) => {
  removeReview(call.db, ownReview(call)._id);
  return { message: 'Review successfully deleted' };
});

route('PATCH', '/reviews/toggle-reaction/:id', (call) => {
  const { reactionType } = call.body;
  const user = call.needUser();
  const review = findReview(call);
  if (!['like', 'dislike'].includes(reactionType))
    throw new Fail(400, 'Invalid reaction type. Must be "like" or "dislike"');

  const had = {
    like: user.likedReviews.includes(review._id),
    dislike: user.dislikedReviews.includes(review._id),
  };
  const liked = reactionType === 'like' && !had.like;
  const disliked = reactionType === 'dislike' && !had.dislike;
  const others = (ids: string[]) => ids.filter((id) => id !== review._id);
  user.likedReviews = others(user.likedReviews).concat(liked ? review._id : []);
  user.dislikedReviews = others(user.dislikedReviews).concat(
    disliked ? review._id : []
  );
  review.likes += Number(liked) - Number(had.like);
  review.dislikes += Number(disliked) - Number(had.dislike);
  return {
    review: withoutGrade(review),
    reactions: { liked, disliked },
  };
});

/* ------------------------------- Notifications ------------------------------ */

route('GET', '/notifications/user/:id', (call) => {
  const user = call.needUser();
  if (call.params['id'] !== user._id) throw new Fail(403, 'Forbidden');
  return call.db.data.notifications
    .filter((n) => n.user === user._id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
});

const dropNotifications = (call: Call, ids: string[]) => {
  const user = call.needUser();
  call.db.data.notifications = call.db.data.notifications.filter(
    (n) => n.user !== user._id || !ids.includes(n._id)
  );
};

route('DELETE', '/notifications/:id', (call) => {
  dropNotifications(call, [call.params['id']]);
  return { message: 'Notification deleted' };
});

route('POST', '/notifications/clear', (call) => {
  dropNotifications(call, call.body.ids);
  return { message: 'Notifications deleted' };
});

/* ----------------------------------- Users ---------------------------------- */

const publicUser = (db: Store, user: DemoUser) => ({
  ...user,
  reviews: db.data.reviews
    .filter((review) => review.author === user._id)
    .map((review) => review._id),
});

route('GET', '/csrf-token', () => ({ csrfToken: 'demo' }));

route('GET', '/users/:name', ({ db, params }) => {
  const user = db.data.users.find((u) => u.username === params['name']);
  if (!user) throw new Fail(404, 'User not found');
  return publicUser(db, user);
});

route('GET', '/users/validate', ({ db, user }) => ({
  message: user ? 'Authenticated' : 'Not authenticated',
  data: user && publicUser(db, user),
}));

route('GET', '/users/me', (call) => publicUser(call.db, call.needUser()));

// The real path, so the page's own code runs. The body is ignored
route('POST', '/users/google/authenticate', ({ db }) => {
  if (!db.user(DEMO_USER_ID)) db.data.users.push(demoStudent());
  db.data.signedIn = true;
  return { message: 'Login successful', data: publicUser(db, db.currentUser!) };
});

route('POST', '/users/refresh', ({ needUser }) => {
  needUser();
  return { message: 'Token refreshed successfully' };
});

route('POST', '/users/logout', ({ db }) => {
  db.data.signedIn = false;
  return { message: 'Logged out successfully' };
});

route('PUT', '/users/update/:id', (call) => {
  const { db, body, params } = call;
  const user = call.needUser();
  if (params['id'] !== user._id) throw new Fail(403, 'Forbidden');
  if (typeof body.username !== 'string' || !body.username)
    throw new Fail(400, 'Username is required to update');
  const username = body.username.trim();
  if (username.length < 3 || username.length > 20)
    throw new Fail(400, 'Username must be between 3 and 20 characters');
  if (INVISIBLE.test(username.replace(NEEDED_INVISIBLE, '')))
    throw new Fail(400, 'Username cannot contain invisible characters');
  if (db.data.users.some((u) => u !== user && u.username === username))
    throw new Fail(409, `Username '${username}' is already taken`);
  user.username = username;
  return { message: 'User details successfully updated', username };
});

route('DELETE', '/users/delete/:id', (call) => {
  const { db, params } = call;
  const user = call.needUser();
  if (params['id'] !== user._id) throw new Fail(403, 'Forbidden');
  for (const review of db.data.reviews.filter((r) => r.author === user._id))
    removeReview(db, review._id);
  for (const review of db.data.reviews) {
    if (user.likedReviews.includes(review._id)) review.likes--;
    if (user.dislikedReviews.includes(review._id)) review.dislikes--;
  }
  db.data.users = db.data.users.filter((u) => u !== user);
  delete db.data.extra['saves'];
  db.data.signedIn = false;
  return { message: 'User successfully deleted' };
});

/* ----------------------------------- Jobs ----------------------------------- */

const job = (
  id: number,
  title: string,
  organisation: string,
  roleType: string,
  status: 'OPEN' | 'CLOSED'
) => ({
  notionId: `demo-${id}`,
  'Opportunity title': title,
  Organisation: organisation,
  Status: status,
  'Role Type': [roleType],
  'Time Commitment': ['Full-time'],
  Scope: 'Made-up job for this demo. There is nothing to apply for.',
  Eligibility: 'Penultimate and final year students',
  'Interview Window': 'March',
  'Close Date': '2027-03-31',
  'Last Verified': '2026-12-01',
  'Source Link': 'https://example.com/',
  'Application Link': 'https://example.com/',
});

route('GET', '/jobs', () => [
  job(1, 'Software intern', 'Example Robotics', 'Internship', 'OPEN'),
  job(2, 'Graduate data analyst', 'Example Bank', 'Graduate', 'OPEN'),
  job(3, 'Security intern', 'Example Telecom', 'Internship', 'CLOSED'),
]);
route('GET', '/jobs/logos', () => []);
