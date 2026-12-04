import { crudListToolbarActions, crudDetailToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { STATE_IDS as ID } from './ids';

export const stateModule: AppModuleDefinition = {
  key: 'states',
  capability: 'crud',
  id: ID.state,
  routeKey: 'states',
  label: 'State',
  labelKey: 'State',
  dataKey: 'State',
  contextKey: 'state',
  recordLabel: 'State',
  defaultChildId: ID.stateList,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  presentation: { nestedTabs: true },
  toolbar: { gridTitle: 'States' },
  loadRecords: () => import('./data/state.route').then((module) => module.stateRecords),
  children: [
    {
      id: ID.stateList,
      routeKey: 'list',
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      toolbarActionIds: crudListToolbarActions,
      componentId: 'state.list',
      requiresRecord: false,
      styleKey: 'List',
      topSearch: { kind: 'gridId', gridId: APPLICATION_GRID_IDS.stateList, searchFields: [84102] },
      load: () => import('./pages/StateList'),
    },
    {
      id: ID.stateDetail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      toolbarActionIds: crudDetailToolbarActions,
      componentId: 'state.detail',
      requiresRecord: false,
      allowsCreate: true,
      useSingleListSelection: true,
      panelClassName: 'bs-page-panel--flush',
      load: () => import('./pages/StateDetail'),
    },
  ],
};
