import {
  fetchPlannerCatalogue,
  fetchWrittenRules,
} from '../backend/plannerCatalogue';
import { Fail, route } from '../router';

route('GET', '/units/planner', () => fetchPlannerCatalogue());

route('GET', '/units/planner/:code/written-rules', async ({ params }) => {
  const rules = await fetchWrittenRules(params['code']);
  if (!rules) throw new Fail(404, 'Unit not found');
  return rules;
});
