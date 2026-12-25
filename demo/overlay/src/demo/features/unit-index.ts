import UnitIndexService from '../backend/unitIndex.service';
import { route } from '../router';

route('GET', '/units/index', () => UnitIndexService.fetchIndex());
route('GET', '/units/live', () => UnitIndexService.fetchLive());
