import { IReview } from '@features/reviews/review.schema';
import { Grade } from '@features/units/enums';
import { IUnit } from '@features/units/unit.schema';
import { seed } from './seed';

export interface DemoUser {
  _id: string;
  email: string;
  username: string;
  profileImg: string;
  admin: boolean;
  likedReviews: string[];
  dislikedReviews: string[];
}

export type DemoReview = Omit<
  IReview,
  'author' | 'unit' | 'createdAt' | 'updatedAt'
> & {
  author: string;
  unit: string;
  createdAt: string;
  updatedAt: string;
  grade: Grade | null;
};

export interface DemoNotification {
  _id: string;
  user: string;
  review: string;
  liker: string;
  data: { message: string; user: { username: string; profileImg: string } };
  navigateTo: string;
  isRead: boolean;
  timestamp: string;
}

/** What visitors can change. Kept in localStorage, so it survives a reload. */
export interface DemoData {
  users: DemoUser[];
  reviews: DemoReview[];
  notifications: DemoNotification[];
  signedIn: boolean;
  /** Room for features to keep their own data, one key each */
  extra: Record<string, any>;
}

export const DEMO_USER_ID = 'd'.repeat(24);
// Raise the number when seed.ts or DemoData changes, to start visitors afresh
const KEY = 'monstar-demo-2';

export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');

export class Store {
  private byCode: Map<string, IUnit>;

  constructor(
    private catalogue: IUnit[],
    public data: DemoData
  ) {
    this.byCode = new Map(catalogue.map((unit) => [unit.unitCode, unit]));
    this.refreshUnits();
  }

  get currentUser() {
    return this.data.signedIn ? (this.user(DEMO_USER_ID) ?? null) : null;
  }

  /** Every unit, with its review ids and rating averages up to date. */
  get units() {
    return this.catalogue;
  }

  unit(code: string) {
    return this.byCode.get(code.toLowerCase());
  }

  user(id: string) {
    return this.data.users.find((user) => user._id === id);
  }

  save() {
    this.refreshUnits();
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Private windows can refuse storage. The demo then lasts one page load
    }
  }

  load(data: DemoData) {
    this.data = data;
    this.refreshUnits();
  }

  private refreshUnits() {
    const byUnit = new Map<string, DemoReview[]>();
    for (const review of this.data.reviews)
      byUnit.set(review.unit, [...(byUnit.get(review.unit) ?? []), review]);

    for (const unit of this.catalogue) {
      const reviews = byUnit.get(unit._id) ?? [];
      const average = (field: keyof DemoReview) =>
        reviews.length
          ? reviews.reduce((sum, r) => sum + Number(r[field]), 0) /
            reviews.length
          : 0;
      unit.reviews = reviews.map((review) => review._id);
      unit.avgOverallRating = average('overallRating');
      unit.avgContentRating = average('contentRating');
      unit.avgFacultyRating = average('facultyRating');
      unit.avgRelevancyRating = average('relevancyRating');
    }
  }
}

let loading: Promise<Store> | undefined;
export const store = () => (loading ??= load());

async function load() {
  const response = await fetch(new URL('demo/units.json', document.baseURI));
  if (!response.ok) {
    loading = undefined;
    throw new Error(`units.json answered ${response.status}`);
  }
  const catalogue: IUnit[] = (await response.json()).map(
    (unit: IUnit, i: number) => ({
      ...unit,
      _id: (i + 1).toString(16).padStart(24, '0'),
      discontinued: false,
      tags: [],
      reviews: [],
    })
  );

  const seeded = seed(catalogue);
  let saved: DemoData | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    // Unreadable or refused storage counts as a first visit
  }
  const db = new Store(catalogue, saved ?? seeded);
  // Tabs share a real backend, so they share this one's data too
  addEventListener('storage', ({ key, newValue }) => {
    if (key === KEY && newValue) db.load(JSON.parse(newValue));
  });
  return db;
}

export function reset() {
  for (const storage of [localStorage, sessionStorage])
    for (const key of Object.keys(storage))
      // The app's own copies of marks and plans go too
      if (key === KEY || /^(monstar\.|gradeRecord|signedInAccount)/.test(key))
        storage.removeItem(key);
}
