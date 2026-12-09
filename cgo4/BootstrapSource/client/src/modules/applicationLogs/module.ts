import { ActionId } from 'my-bs-controls';
import { applicationLogSearchForm1Definition } from './search/applicationLogSearchForm1.config';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { APPLICATION_LOG_IDS as ID } from './ids';

export const applicationLogsModule: AppModuleDefinition = {
  key: 'applicationLogs',
  capability: 'read-only',
  id: ID.applicationLogs,
  routeKey: 'application-logs',
  label: 'Application Logs',
  labelKey: 'ApplicationLogs',
  dataKey: 'ApplicationLogs',
  defaultChildId: ID.list,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  loadRecords: () =>
    import('./data/applicationLog.route').then((module) => module.applicationLogRecords),
  presentation: { nestedTabs: true },
  children: [
    {
      id: ID.list,
      routeKey: 'list',
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      layout: 'list',
      styleKey: 'List',
      filterActionMode: 'summary',
      componentId: 'applicationLogs.list',
      requiresRecord: false,
      preloadCollection: false,
      grid: 'read-only',
      customSearchForms: [applicationLogSearchForm1Definition],
      toolbarActionIds: [ActionId.Search, ActionId.Detail, ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings, ActionId.AdvancedFilter, ActionId.Refresh],
      load: () => import('./pages/ApplicationLogsList'),
    },
    {
      id: ID.detail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      componentId: 'applicationLogs.detail',
      requiresRecord: true,
      useSingleListSelection: true,
      preloadCollection: false,
      panelClassName: 'bs-page-panel--flush',
      toolbarActionIds: [ActionId.BackToList],
      load: () => import('./pages/ApplicationLogsDetail'),
    },
  ],
};
