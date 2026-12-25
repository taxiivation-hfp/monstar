import { Unit, UnitSyncService } from '@domains/academics/units';

it('lab: what null and blank units become in the database', async () => {
  const units = await Unit.find({}, 'unitCode').lean();
  const make = (list: unknown) => ({
    title: 'x', level: 1, credit_points: '6', school: 's', academic_org: 'a', sca_band: 1, handbook_year: 2027, offerings: null,
    requisites: { permission: false, prohibitions: [], corequisites: [], prerequisites: [{ NumReq: 1, units: list }], cp_required: 0 },
  });
  const scrape: Record<string, any> = Object.fromEntries(units.map((u) => [u.unitCode.toUpperCase(), make(['FIT1045'])]));
  scrape['ACB1120'] = make(null);
  scrape['ACB2420'] = make(['']);
  await UnitSyncService.sync(scrape, { write: true });
  for (const unitCode of ['acb1120', 'acb2420'])
    console.log('LAB', unitCode, JSON.stringify((await Unit.findOne({ unitCode }))!.requisites!.prerequisites));
});
