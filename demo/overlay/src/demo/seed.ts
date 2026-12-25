import { IUnit } from '@features/units/unit.schema';
import { demoSaves } from './seed-saves';
import type { DemoData, DemoNotification, DemoReview, DemoUser } from './store';

// Everything in this file is made up. No name, review or number here comes
// from a real person or from the real site.

const DEMO_USER_ID = 'd'.repeat(24);
const MADE_UP = '(Made-up demo review)';

// prettier-ignore
const ANIMALS = [
  'koala', 'wombat', 'quokka', 'echidna', 'platypus', 'numbat', 'bilby',
  'possum', 'magpie', 'galah', 'dingo', 'emu', 'lorikeet', 'kookaburra',
];

// Reviewed units, most reviews first. Codes missing from the data are skipped
// prettier-ignore
const REVIEWED = [
  'fit1045', 'fit1047', 'mat1830', 'psy1011', 'eng1005',
  'fit2099', 'acb1020', 'bio1011', 'mth1030', 'fit3171', 'chm1011', 'ecc1000',
  'fit2102', 'law1111', 'mat1841', 'fit3155', 'fit2001', 'phs1011', 'mkf1120',
  'fit1049', 'eng1014', 'ats1261', 'acc1100', 'fit2014', 'bfc2140', 'psy2042',
  'mth2010', 'fit3077',
];

// Units that fit the free places of the seeded plan, so that the planner's list
// has ratings to show: how many reviews, and how they rate
const FOR_THE_PLANNER: [code: string, reviews: number, levels: number[]][] = [
  ['fit2173', 10, [5, 4]],
  ['fit2179', 9, [4, 4, 5]],
  ['fit2165', 8, [4, 3]],
  ['fit3159', 7, [4]],
];

const TITLES = [
  'Solid unit, plan ahead',
  'Challenging but rewarding',
  'Good content, heavy assessments',
  'The applied classes made it',
  'Fine as a core unit',
  'Better than I expected',
  'A lot of work early on',
  'Clear from week 1 to week 12',
];

const BODIES = [
  'The weekly classes were the best part. Topics build on each other, so falling behind in week 3 hurts by week 6.',
  'Workload was steady, with no crunch week. Start the last assignment early, it takes longer than it looks.',
  'The pace is quick, but the recordings and practice questions make it manageable. Do the practice questions.',
  'Theory first, then plenty of hands-on work that leads straight into the assignments.',
  'Expectations were clear and the practice exam matched the real one. Revise the second half of the semester well.',
  'It assumes more background than you may have. Give the first few weeks extra time and it settles down.',
  'The group project depends on your group, so agree on who does what in the first meeting.',
];

/** Repeatable random numbers, so every visitor starts with the same reviews. */
function randomFrom(start: number) {
  let a = start;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function avatar(letter: string, hue: number) {
  return (
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${hue} 55% 38%)"/><text x="32" y="43" font-family="sans-serif" font-size="32" font-weight="600" fill="#fff" text-anchor="middle">${letter}</text></svg>`
    )
  );
}

export const demoStudent = (): DemoUser => ({
  _id: DEMO_USER_ID,
  email: 'demo0000@example.invalid',
  username: 'demo_student',
  profileImg: avatar('D', 270),
  admin: false,
  likedReviews: [],
  dislikedReviews: [],
});

/** Also marks the catalogue with the tags and AI overviews the demo shows. */
export function seed(catalogue: IUnit[]): DemoData {
  const random = randomFrom(2027);
  const between = (min: number, max: number) =>
    min + Math.floor(random() * (max - min + 1));
  const byCode = new Map(catalogue.map((unit) => [unit.unitCode, unit]));
  const units = REVIEWED.flatMap((code) => byCode.get(code) ?? []);
  const day = 24 * 60 * 60 * 1000;
  const ago = (days: number) => new Date(Date.now() - days * day).toISOString();

  const users: DemoUser[] = ANIMALS.map((animal, i) => ({
    _id: (i + 1).toString(16).padStart(24, 'a'),
    email: `demo${String(i + 1).padStart(4, '0')}@example.invalid`,
    username: `demo_${animal}`,
    profileImg: avatar(animal[0].toUpperCase(), i * 26),
    admin: false,
    likedReviews: [],
    dislikedReviews: [],
  }));

  const reviews: DemoReview[] = [];
  const addReview = (unit: IUnit, author: string, level: number) => {
    const near = () => Math.min(5, Math.max(1, level + between(-1, 1)));
    const [contentRating, facultyRating, relevancyRating] = [
      near(),
      near(),
      near(),
    ];
    const created = ago(between(20, 900));
    const review: DemoReview = {
      _id: (reviews.length + 1).toString(16).padStart(24, 'b'),
      title: TITLES[between(0, TITLES.length - 1)],
      description: `${BODIES[between(0, BODIES.length - 1)]} ${MADE_UP}`,
      semester: random() < 0.6 ? 'First semester' : 'Second semester',
      grade: (['HD', 'D', 'C', 'P'] as const)[between(0, 3)],
      year: between(2023, 2026),
      overallRating: (contentRating + facultyRating + relevancyRating) / 3,
      contentRating,
      facultyRating,
      relevancyRating,
      likes: between(0, 18),
      dislikes: between(0, 3),
      author,
      unit: unit._id,
      createdAt: created,
      updatedAt: created,
    };
    reviews.push(review);
    return review;
  };

  units.forEach((unit, i) => {
    const count = Math.max(2, 13 - Math.floor(i / 2));
    const first = between(0, users.length - 1);
    for (let n = 0; n < count; n++)
      addReview(unit, users[(first + n) % users.length]._id, between(2, 5));
  });

  for (const [code, count, levels] of FOR_THE_PLANNER) {
    const unit = byCode.get(code);
    if (!unit) continue;
    const first = between(0, users.length - 1);
    for (let n = 0; n < count; n++)
      addReview(
        unit,
        users[(first + n) % users.length]._id,
        levels[n % levels.length]
      );
  }

  // The demo student has two reviews, and some likes to be told about
  const mine = ['fit1047', 'mat1830'].flatMap((code) => {
    const unit = byCode.get(code);
    return unit ? [{ unit, review: addReview(unit, DEMO_USER_ID, 4) }] : [];
  });
  const notifications: DemoNotification[] = [];
  users.slice(0, 3).forEach((liker, i) => {
    const target = mine[i % 2];
    if (!target) return;
    target.review.likes++;
    liker.likedReviews.push(target.review._id);
    notifications.push(
      likeNotification(liker, target.review, target.unit, ago(i * 2 + 0.1))
    );
  });

  if (units[0]) units[0].tags = ['most-reviews'];
  if (units[1]) units[1].tags = ['controversial'];
  if (units[2]) units[2].tags = ['wam-booster'];
  for (const unit of units.slice(0, 6))
    unit.aiOverview = {
      summary:
        'Made-up summary for this demo. Reviewers like the weekly classes and the clear structure. They suggest starting assignments early, keeping up from week 3 and doing the practice questions before the exam.',
      generatedAt: new Date('2026-12-01T02:00:00Z'),
      model: 'demo-text',
      totalReviewsConsidered: 10,
    };

  return {
    users: [...users, demoStudent()],
    reviews,
    notifications,
    signedIn: false,
    extra: { saves: demoSaves(byCode) },
  };
}

export function likeNotification(
  liker: DemoUser,
  review: DemoReview,
  unit: IUnit,
  timestamp: string
): DemoNotification {
  return {
    _id: `${review._id.slice(0, 12)}${liker._id.slice(12)}`,
    user: review.author,
    review: review._id,
    liker: liker._id,
    data: {
      message: `${liker.username} liked your review on ${unit.unitCode.toUpperCase()}`,
      user: { username: liker.username, profileImg: liker.profileImg },
    },
    navigateTo: `/unit/${unit.unitCode}`,
    isRead: false,
    timestamp,
  };
}
