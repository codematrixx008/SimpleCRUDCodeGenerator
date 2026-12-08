import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';

export const APPLICATION_LOG_GRID_IDS = {
  list: APPLICATION_GRID_IDS.applicationLogs,
  timeline: APPLICATION_GRID_IDS.applicationLogTimeline,
} as const;

export const APPLICATION_LOG_GRID_COLUMNS = {
  id: 84501,
  message: 84506,
} as const;
