// Synthetic API answers. No real people, units keep plausible codes only.
export const me = { _id: 'u1', username: 'bartholomew', email: 'abcd0001@student.monash.edu', isGoogleUser: true, googleID: null, profileImg: '/stub/a.svg', reviews: ['r1'], admin: false, likedReviews: ['r2'], dislikedReviews: ['r3'], notifications: ['n1', 'n2'] };
const other = (n) => ({ ...me, _id: 'u' + n, username: ['', '', 'quokka', 'wombat', 'platypus'][n] ?? 'student' + n, email: `abcd000${n}@student.monash.edu`, likedReviews: [], dislikedReviews: [], notifications: [] });
const off = (location, period) => ({ location, mode: 'ON-CAMPUS', name: 'S1-01', period });
const names = ['Introduction to computer science', 'Algorithms and data structures', 'Software engineering: architecture and design', 'A very long unit name that goes on for more than sixty characters to be cut', 'Data', 'Networks and security'];
const offers = [[off('Clayton', 'First semester'), off('Malaysia', 'Second semester')], [off('Clayton', 'First semester'), off('Caulfield', 'Second semester'), off('Malaysia', 'Summer semester A'), off('Hudson Institute of Medical Research', 'Winter semester')], [], [off('City (Melbourne)', 'Full year')], [off('Clayton', 'First semester')], [off('Peninsula', 'Term 1'), off('Monash Medical Centre', 'Trimester 3')]];
const tags = [['most-reviews'], ['wam-booster', 'controversial'], [], ['controversial'], ['most-reviews', 'wam-booster'], []];
export const unit = (i, extra = {}) => ({ _id: 'x' + i, unitCode: 'fit' + (1001 + i * 7), name: names[i % 6], description: 'Synthetic.', reviews: Array.from({ length: (i * 3) % 7 }, (_, k) => 'r' + k), avgOverallRating: [4.5, 3, 0, 2.5, 5, 1][i % 6], avgRelevancyRating: 4.2, avgFacultyRating: 2.5, avgContentRating: 3.7, level: 1, creditPoints: 6, school: 'IT', academicOrg: 'IT', scaBand: '2', offerings: offers[i % 6], requisites: { permission: false, prohibitions: [], corequisites: [], prerequisites: [], cpRequired: 0 }, tags: tags[i % 6], ...extra });
const text = 'Synthetic review text about lectures, labs and the exam. The assignments build on each other, so start early. ';
export const review = (i, author, u) => ({ _id: 'r' + i, title: ['', 'Great first unit', 'Hard but fair', 'Too much group work', 'ok'][i] ?? 'Review ' + i, description: text.repeat([1, 1, 5, 2, 1][i] ?? 2) + (i === 2 ? ' Take FIT1008 first.' : ''), semester: 'First semester', grade: null, year: 2026 - i, overallRating: [0, 4.5, 3, 1.5, 5][i], relevancyRating: [0, 5, 3, 2, 5][i], facultyRating: [0, 4, 2.5, 1, 5][i], contentRating: [0, 4.5, 3.5, 1.5, 5][i], likes: i * 3, dislikes: i, author, unit: u, createdAt: `2026-0${i}-01T00:00:00Z`, updatedAt: `2026-0${i}-01T00:00:00Z` });
const jobs = Array.from({ length: 9 }, (_, i) => ({ notionId: 'j' + i, 'Last Verified': '2026-12-01', Status: i % 3 === 2 ? 'CLOSED' : 'OPEN', 'Source Link': 'https://example.com/s', Scope: 'Domestic', 'Application Link': 'https://example.com/a', Eligibility: 'Penultimate year students', 'Role Type': i % 2 ? ['Internship'] : ['Part time', 'Casual'], 'Interview Window': 'January', 'Opportunity title': 'Synthetic role ' + i, 'Time Commitment': ['1 day', 'Weekends'], 'Close Date': '2027-01-1' + i, Organisation: 'Organisation ' + i }));
const main = unit(1, { unitCode: 'fit1008', requisites: { permission: false, prohibitions: [], corequisites: [], prerequisites: [{ NumReq: 1, units: ['fit1045', 'fit1053'] }], cpRequired: 0 }, aiOverview: { summary: text.repeat(4), generatedAt: '2026-11-02T00:00:00Z', model: 'gemini-2.5-pro', totalReviewsConsidered: 3 } });
const note = (i) => ({ _id: 'n' + i, data: { message: `quokka liked your review on FIT100${i}`, user: { profileImg: '/stub/a.svg', username: 'quokka' } }, navigateTo: '/unit/fit1008', isRead: false, timestamp: '2026-12-20T00:00:00Z' });
// The whole list in columns, as #566 sends it
const listed = Array.from({ length: 60 }, (_, i) => unit(i));
const pool = (pick) => [...new Set(offers.flat().map(pick))]; const periods = pool((o) => o.period), locations = pool((o) => o.location);
const index = { codes: listed.map((u) => u.unitCode), names: listed.map((u) => u.name), levels: listed.map(() => 1), school: listed.map(() => 0), offering: listed.map((_, i) => i % 6), years: listed.map(() => 2026), discontinued: [], schools: ['IT'], periods, locations, offerings: offers.map((o) => (o.length ? o.flatMap((x) => [periods.indexOf(x.period), locations.indexOf(x.location)]) : null)) };
const live = Object.fromEntries(listed.filter((u) => u.reviews.length).map((u) => [u.unitCode, [u.reviews.length, u.avgOverallRating, u.tags]]));
const planner = { year: 2026, units: names.flatMap((name, i) => [1, 2, 3].map((l) => ({ code: `FIT${l}00${i + 1}`, name, creditPoints: 6, offerings: { 'First semester': ['Clayton', 'Malaysia'], ...(i % 2 ? { 'Second semester': ['Caulfield', 'Clayton'] } : {}) }, ...(l > 1 ? { prerequisites: [{ need: 1, units: [`FIT${l - 1}00${i + 1}`] }] } : {}) }))) };
// mode: '' | in (signed in) | empty | slow (never answers) | fail
export const api = (path, mode, q) => {
  const p = path.replace(/^\/api\/v\d/, '');
  const has = (m) => mode.split(',').includes(m);
  if (p.endsWith('/csrf-token')) return [200, { csrfToken: 't' }];
  if (p === '/users/validate') return has('in') ? [200, { message: 'ok', data: me }] : [401, {}];
  if (p === '/users/refresh') return [401, {}];
  if (has('slow')) return null;
  if (has('fail')) return [500, { message: 'no' }];
  if (p === '/users/bartholomew') return [200, me];
  if (p.startsWith('/notifications/user')) return [200, has('empty') ? [] : [note(1), note(2)]];
  if (p === '/jobs/logos') return [200, []];
  if (p === '/jobs') return [200, has('empty') ? [] : jobs];
  if (p === '/units/index') return [200, index];
  if (p === '/units/live') return [200, live];
  if (p === '/units/planner') return [200, planner];
  if (p === '/units/popular') return [200, Array.from({ length: 6 }, (_, i) => unit(i))];
  if (p === '/units/filter') return has('empty') ? [404, {}] : [200, { units: Array.from({ length: +(q.get('limit') ?? 24) }, (_, i) => unit(i)), total: 5370 }];
  if (p === '/units/fit1008') return [200, { ...main, reviews: has('empty') ? [] : [review(1, has('mine') ? me : other(4), main._id), review(2, other(2), main._id), review(3, other(3), main._id), review(4, other(4), main._id)] }];
  if (p === '/units/fit1008/required-by') return [200, [unit(3, { unitCode: 'fit2004' }), unit(4, { unitCode: 'fit3155' })]];
  if (p.startsWith('/reviews/popular')) return [200, [1, 2, 3, 4].map((i) => review(i, other(i), unit(i)))];
  if (p.startsWith('/reviews/user')) return [200, [1, 2].map((i) => review(i, me, unit(i)))];
  return [404, {}];
};
