import { crudListToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { ActionId } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { APP_CHOICE_IDS as ID } from './ids';

export const appChoicesModule: AppModuleDefinition = {
  key: 'appChoices',
  capability: 'crud',
  id: ID.parent,
  routeKey: 'app-choices',
  label: 'App Choices',
  labelKey: 'AppChoices',
  dataKey: 'AppChoice',
  contextKey: 'app-choice',
  headerContextKey: 'app-choice-group',
  recordLabel: 'Choice',
  defaultChildId: ID.list,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  toolbar: { gridTitle: 'App Choices' },
  presentation: { nestedTabs: true },
  loadRecords: () => import('./data/appChoice.route').then((module) => module.appChoiceRecords),
  children: [
    {
      id: ID.list,
      routeKey: 'list',
      topSearch: { kind: 'gridId', gridId: APPLICATION_GRID_IDS.appChoices, searchFields: [83503] },
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      toolbarActionIds: crudListToolbarActions,
      styleKey: 'List',
      componentId: 'appChoices.list',
      requiresRecord: false,
      load: () => import('./pages/AppChoiceList'),
    },
    {
      id: ID.detail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      toolbarActionIds: [ActionId.Cancel, ActionId.Save, ActionId.BackToList],
      componentId: 'appChoices.detail',
      requiresRecord: false,
      allowsCreate: true,
      load: () => import('./pages/AppChoiceDetail'),
    },
  ],
};
