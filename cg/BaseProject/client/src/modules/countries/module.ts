import { crudListToolbarActions, crudDetailToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { COUNTRY_IDS as ID } from './ids';

export const countryModule: AppModuleDefinition = {
  key: 'countries',
  capability: 'crud',
  id: ID.country,
  routeKey: 'countries',
  label: 'Country',
  labelKey: 'Country',
  dataKey: 'Country',
  contextKey: 'country',
  recordLabel: 'Country',
  defaultChildId: ID.countryList,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  presentation: { nestedTabs: true },
  toolbar: { gridTitle: 'Countries' },
  loadRecords: () => import('./data/country.route').then((module) => module.countryRecords),
  children: [
    {
      id: ID.countryList,
      routeKey: 'list',
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      toolbarActionIds: crudListToolbarActions,
      componentId: 'country.list',
      requiresRecord: false,
      styleKey: 'List',
      topSearch: {
        kind: 'gridId',
        gridId: APPLICATION_GRID_IDS.countryList,
        searchFields: [84002],
      },
      load: () => import('./pages/CountryList'),
    },
    {
      id: ID.countryDetail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      toolbarActionIds: crudDetailToolbarActions,
      componentId: 'country.detail',
      requiresRecord: false,
      allowsCreate: true,
      useSingleListSelection: true,
      panelClassName: 'bs-page-panel--flush',
      load: () => import('./pages/CountryDetail'),
    },
  ],
};
