import { checkSave, isSaveKind } from '../backend/student-save.validator';
import { Call, Fail, route } from '../router';
import type { DemoSaves } from '../seed-saves';

/** Marks and course plans: only the student's own, as in the backend. */
const find = ({ db, params, needUser }: Call) => {
  if (needUser()._id !== params['userId'])
    throw new Fail(403, 'This is not your account');
  const { kind } = params;
  if (!isSaveKind(kind)) throw new Fail(404, 'Nothing is saved here');
  const saves: DemoSaves = (db.data.extra['saves'] ??= {});
  return { saves, kind, save: saves[kind] ?? { version: 0, data: null } };
};

route('GET', '/users/:userId/saves/:kind', (call) => find(call).save);

route('PUT', '/users/:userId/saves/:kind', (call) => {
  const { saves, kind, save } = find(call);
  const { version, data } = call.body ?? {};
  if (!Number.isSafeInteger(version) || version < 0)
    throw new Fail(400, 'version must be a whole number');
  const checked = checkSave(kind, data);
  if (version !== save.version)
    throw new Fail(409, 'Saved on another device since', save);
  saves[kind] = { version: version + 1, data: checked };
  return { version: version + 1 };
});
