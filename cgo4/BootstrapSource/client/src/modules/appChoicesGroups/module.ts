import { crudListToolbarActions, ownedGridToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { ActionId } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { APP_CHOICE_GROUP_IDS as ID } from './ids';

export const appChoiceGroupsModule: AppModuleDefinition = {
  key: 'appChoicesGroups',
  capability: 'crud',
  id: ID.parent,
  routeKey: 'app-choice-groups',
  label: 'App Choice Groups',
  labelKey: 'AppChoiceGroups',
  dataKey: 'AppChoiceGroup',
  contextKey: 'app-choice-group',
  recordLabel: 'Choice Group',
  defaultChildId: ID.list,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  toolbar: { gridTitle: 'App Choice Groups' },
  presentation: { nestedTabs: true },
  loadRecords: () =>
    import('./data/appChoiceGroup.route').then((module) => module.appChoiceGroupRecords),
  children: [
    {
      id: ID.list,
      routeKey: 'list',
      topSearch: {
        kind: 'gridId',
        gridId: APPLICATION_GRID_IDS.appChoiceGroups,
        searchFields: [83603],
      },
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      toolbarActionIds: crudListToolbarActions,
      styleKey: 'List',
      componentId: 'appChoicesGroups.list',
      requiresRecord: false,
      load: () => import('./pages/AppChoiceGroupList'),
    },
    {
      id: ID.detail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      toolbarActionIds: [ActionId.Cancel, ActionId.Save, ActionId.BackToList],
      sectionToolbarActionIds: { 'group-choices': [...ownedGridToolbarActions, ActionId.ExportXlsx, ActionId.ExportPdf, ActionId.ExportOptions] },
      componentId: 'appChoicesGroups.detail',
      requiresRecord: false,
      allowsCreate: true,
      load: () => import('./pages/AppChoiceGroupDetail'),
    },
  ],
};
