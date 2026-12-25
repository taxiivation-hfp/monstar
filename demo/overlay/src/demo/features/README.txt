One file per feature branch. A file here is picked up by demo/build.mjs with no
other change. It adds or replaces answers of the in-browser API:

  import { Fail, route } from '../router';

  route('GET', '/units/:code/grades', ({ db, params }) => {
    const unit = db.unit(params['code']);
    if (!unit) throw new Fail(404, 'Unit not found');
    return { unitCode: unit.unitCode, made: 'up' };
  });
