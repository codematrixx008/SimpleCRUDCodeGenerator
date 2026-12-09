import { crudListToolbarActions, crudDetailToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { CITY_IDS as ID } from './ids';

export const cityModule: AppModuleDefinition = {
  key: 'cities',
  capability: 'crud',
  id: ID.city,
  routeKey: 'cities',
  label: 'City',
  labelKey: 'City',
  dataKey: 'City',
  contextKey: 'city',
  recordLabel: 'City',
  defaultChildId: ID.cityList,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  presentation: { nestedTabs: true },
  toolbar: { gridTitle: 'Cities' },
  loadRecords: () => import('./data/city.route').then((module) => module.cityRecords),
  children: [
    {
      id: ID.cityList,
      routeKey: 'list',
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      toolbarActionIds: crudListToolbarActions,
      componentId: 'city.list',
      requiresRecord: false,
      styleKey: 'List',
      topSearch: { kind: 'gridId', gridId: APPLICATION_GRID_IDS.cityList, searchFields: [84202] },
      load: () => import('./pages/CityList'),
    },
    {
      id: ID.cityDetail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      toolbarActionIds: crudDetailToolbarActions,
      componentId: 'city.detail',
      requiresRecord: false,
      allowsCreate: true,
      useSingleListSelection: true,
      panelClassName: 'bs-page-panel--flush',
      load: () => import('./pages/CityDetail'),
    },
  ],
};
