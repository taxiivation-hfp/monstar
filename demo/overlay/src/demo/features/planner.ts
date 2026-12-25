import { fetchPlannerCatalogue } from '../backend/plannerCatalogue';
import { route } from '../router';

route('GET', '/units/planner', () => fetchPlannerCatalogue());
