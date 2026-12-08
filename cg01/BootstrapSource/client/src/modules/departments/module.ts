import { crudListToolbarActions, crudDetailToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { DEPARTMENT_IDS as ID } from './ids';

export const departmentModule: AppModuleDefinition = {
  key: 'departments',
  capability: 'crud',
  id: ID.department,
  routeKey: 'departments',
  label: 'Department',
  labelKey: 'Department',
  dataKey: 'Department',
  contextKey: 'department',
  recordLabel: 'Department',
  defaultChildId: ID.departmentList,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  presentation: { nestedTabs: true },
  toolbar: { gridTitle: 'Departments' },
  loadRecords: () => import('./data/department.route').then((module) => module.departmentRecords),
  children: [
    {
      id: ID.departmentList,
      routeKey: 'list',
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      toolbarActionIds: crudListToolbarActions,
      componentId: 'department.list',
      requiresRecord: false,
      styleKey: 'List',
      topSearch: {
        kind: 'gridId',
        gridId: APPLICATION_GRID_IDS.departmentList,
        searchFields: [83802],
      },
      load: () => import('./pages/DepartmentList'),
    },
    {
      id: ID.departmentDetail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      toolbarActionIds: crudDetailToolbarActions,
      componentId: 'department.detail',
      requiresRecord: false,
      allowsCreate: true,
      useSingleListSelection: true,
      panelClassName: 'bs-page-panel--flush',
      load: () => import('./pages/DepartmentDetail'),
    },
  ],
};
