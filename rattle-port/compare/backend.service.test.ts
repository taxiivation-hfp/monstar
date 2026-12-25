/**
 * Answers the cases about users and reviews with the original's services. compare.sh copies this into
 * backend/src, and vitest gives it a MongoDB in memory. Google's answer is made up. So are the clock
 * and the repositories, for the times and the averages.
 */
import { appendFileSync, readFileSync } from 'node:fs';

import jwt from 'jsonwebtoken';

import ReviewRepository from '@domains/academics/reviews/review.repository';
import ReviewService from '@domains/academics/reviews/review.service';
import { UnitRepository } from '@domains/academics/units';
import { User, UserRepository, UserService } from '@domains/identity/users';

const { google } = vi.hoisted(() => ({ google: { email: '', sub: '' } }));
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken = async () => ({
      getPayload: () => ({ ...google, name: 'Test', picture: '' }),
    });
  },
}));

const REFUSALS = new Set([400, 403]);
/** What `run` gives, or null if the original refuses. Any other error is an answer too. */
const unlessRefused = async (run: () => Promise<unknown>) => {
  try {
    return await run();
  } catch (error: any) {
    const status = error.statusCode ?? error.status;
    return REFUSALS.has(status) ? null : { throws: String(error) };
  }
};

let count = 0;
const logIn = async (email: string) => {
  google.email = email;
  google.sub = `sub-${++count}`;
  await User.deleteMany({ email });
  return await UserService.googleAuthenticate('token');
};

const FUNCTIONS: Record<string, (...args: any[]) => Promise<unknown>> = {
  login: (email: string) =>
    unlessRefused(async () => (await logIn(email)).user.username),

  // The hook that names a user who has no name yet
  default_name: async (email: string) =>
    (await new User({ email }).save()).username,

  username: async (username: string) => {
    await User.deleteMany({}); // an account of another case may have the name
    const user = await new User({ email: 'a', username: 'before' }).save();
    const id = user._id.toString();
    const given = await unlessRefused(
      async () => (await UserService.updateUser(id, id, username)).username
    );
    await user.deleteOne();
    return given;
  },

  // The clock is a stand-in here, so the database is one too
  expiry: async (now: number) => {
    const user: any = { _id: 'id', admin: false, isGoogleUser: true };
    google.email = 'abcd1234@student.monash.edu';
    const spies = [
      vi.spyOn(Date, 'now').mockReturnValue(now),
      vi.spyOn(UserRepository, 'findByEmailOrGoogleId').mockResolvedValue(user),
      vi.spyOn(UserRepository, 'updateRefreshToken').mockResolvedValue(user),
    ];
    try {
      const { accessToken } = await UserService.googleAuthenticate('token');
      const expiry = spies[2].mock.lastCall![2 as never] as Date;
      return [expiry.getTime(), (jwt.decode(accessToken) as any).exp];
    } finally {
      spies.forEach((it) => it.mockRestore());
    }
  },

  may_change: async (requester: string, admin: boolean, target: string) => {
    await User.create({ _id: requester, email: 'a', admin });
    if (target !== requester) await User.create({ _id: target, email: 'b' });
    const answer = await unlessRefused(
      async () => (await UserService.updateUser(requester, target, 'new name')) && true
    );
    await User.deleteMany({ _id: { $in: [requester, target] } });
    return answer ?? false;
  },

  average: async (tenths: number[]) => {
    const reviews = tenths.map((it) => ({
      overallRating: it / 10,
      contentRating: it / 10,
      facultyRating: it / 10,
      relevancyRating: it / 10,
    }));
    vi.spyOn(ReviewRepository, 'findByUnitId').mockResolvedValue(reviews as any);
    const update = vi
      .spyOn(UnitRepository, 'updateOneByUnitcode')
      .mockResolvedValue(null as any);
    await ReviewService._recalculateUnitAverages('unit' as any);
    return (update.mock.lastCall![1] as any).avgOverallRating;
  },
};

test(
  'answers the cases',
  async () => {
    const out = process.env.COMPARE_OUT!;
    const answers: string[] = [];
    for (const line of readFileSync(process.env.COMPARE_CASES!, 'utf8').split('\n')) {
      if (!line) continue;
      const [name, ...args] = JSON.parse(line);
      const of = FUNCTIONS[name];
      answers.push(of ? JSON.stringify(await of(...args)) ?? 'null' : '');
    }
    appendFileSync(out, answers.join('\n') + '\n');
  },
  30 * 60 * 1000
);
