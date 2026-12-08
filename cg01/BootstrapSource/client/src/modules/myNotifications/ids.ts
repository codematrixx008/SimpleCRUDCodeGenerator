import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';

export const MY_NOTIFICATION_IDS = {
  parent: 2300,
  inbox: 2301,
  detail: 2302,
  needsAction: 2303,
  postponed: 2304,
  history: 2305,
  preferences: 2307,
  sent: 2306,
  sentDetail: 2308,
  compose: 2309,
} as const;

export const MY_NOTIFICATION_GRID_IDS = {
  inbox: APPLICATION_GRID_IDS.myNotificationInbox,
  needsAction: APPLICATION_GRID_IDS.myNotificationNeedsAction,
  postponed: APPLICATION_GRID_IDS.myNotificationPostponed,
  history: APPLICATION_GRID_IDS.myNotificationHistory,
  sent: APPLICATION_GRID_IDS.myNotificationSent,
} as const;
