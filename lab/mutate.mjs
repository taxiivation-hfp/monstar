// usage: node mutate.mjs <mutation> <repo root>. Breaks production code on purpose.
import fs from 'node:fs';
const [name, root] = process.argv.slice(2);
const A = 'backend/src/domains/academics/';
const I = 'backend/src/domains/identity/';
const U = 'frontend/src/app/features/users/user.service.ts';
const M = {
  'user-keeps-like': [A + 'reviews/review.service.ts', /(\/\/ if previously liked, remove like\s+operations\.push\(ReviewRepository\.decrementLikes\(reviewId\)\);\s+)operations\.push\(UserRepository\.removeLikedReview\(userId, reviewId\)\);/, '$1'],
  'user-dislike-not-stored': [A + 'reviews/review.service.ts', 'operations.push(UserRepository.addDislikedReview(userId, reviewId));', ''],
  'like-not-removed': [A + 'reviews/review.service.ts', /(\/\/ if previously liked, remove like\s+)operations\.push\(ReviewRepository\.decrementLikes\(reviewId\)\);/, '$1'],
  'popular-empty': [A + 'units/unit.repository.ts', '{ $sort: { reviewCount: -1 } },', '{ $match: { reviewCount: -1 } },'],
  'popular-least-first': [A + 'units/unit.repository.ts', '{ $sort: { reviewCount: -1 } },', '{ $sort: { reviewCount: 1 } },'],
  'update-wrong-value': [A + 'units/unit.service.ts', 'updateOneByUnitcode(unitCode, updateData)', "updateOneByUnitcode(unitCode, { ...updateData, name: 'wrong' })"],
  'update-extra-field': [A + 'units/unit.service.ts', 'updateOneByUnitcode(unitCode, updateData)', "updateOneByUnitcode(unitCode, { ...updateData, description: 'wiped' })"],
  'update-not-stored': [A + 'units/unit.service.ts', 'const unit = await UnitRepository.updateOneByUnitcode(unitCode, updateData);', 'const unit = await UnitRepository.findOneByUnitcode(unitCode); unit?.set(updateData as any);'],
  'notifications-of-everyone': [I + 'notifications/notification.repository.ts', 'find({ user: userId })', 'find({})'],
  'notifications-empty': [I + 'notifications/notification.repository.ts', 'find({ user: userId })', 'find({ user: null })'],
  'required-by-never-matches': [A + 'units/unit.repository.ts', "'requisites.prerequisites': {", "'requisites.nothing': {"],
  'logout-keeps-cookie': [I + 'users/user.controller.ts', /res\.clearCookie\('refresh_token', \{[^}]*\}\);/, ''],
  'logout-keeps-token': [I + 'users/user.controller.ts', 'await UserService.invalidateRefreshToken(req.user.id);', ''],
  'validate-swallows-error': [U, 'map((response) => response.data),\n        tap((user) => {\n          this._currentUser.next(user);\n        })\n      );\n  }\n\n  deleteAccount', 'map((response) => response.data),\n        catchError(() => of(null as unknown as IUser)),\n        tap((user) => {\n          this._currentUser.next(user);\n        })\n      );\n  }\n\n  deleteAccount', ["map, Observable, tap }", "catchError, map, Observable, of, tap }"]],
  'clear-session-keeps-user': [U, "this._currentUser.next(null);\n    this._authState.next('logged out');", "this._authState.next('logged out');"],
};
const [file, from, to, extra] = M[name];
const path = `${root}/${file}`;
let src = fs.readFileSync(path, 'utf8');
for (const [f, t] of [[from, to], ...(extra ? [extra] : [])]) {
  const next = src.replace(f, t);
  if (next === src) throw new Error(`mutation did not apply: ${name}`);
  src = next;
}
fs.writeFileSync(path, src);
