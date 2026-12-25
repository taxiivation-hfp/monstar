import mongoose from 'mongoose';
import request from 'supertest';
import { accessTokenCookie, getCsrf } from '@shared/testing/helpers';

it('lab: PUT /units/update body and populate sizes', async () => {
  const { token, cookies } = await getCsrf(global.app);
  const res = await request(global.app)
    .put('/api/v2/units/update/acb1120')
    .set('Cookie', [...cookies, accessTokenCookie(new mongoose.Types.ObjectId(), true)])
    .set('X-CSRF-Token', token)
    .send({ name: 'Renamed' });
  console.log('LAB PUT', res.status, JSON.stringify(res.text), JSON.stringify(res.headers['content-type']));
  for (const v of ['false', 'true']) {
    const r = await request(global.app).get(`/api/v2/units/acb1120?populateReviews=${v}&populateReviewsAuthor=${v}`);
    console.log('LAB GET populate', v, r.text.length);
  }
});
