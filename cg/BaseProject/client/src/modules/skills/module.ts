import { crudListToolbarActions, crudDetailToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { APPLICATION_GRID_IDS } from '../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { SKILL_IDS as ID } from './ids';

export const skillModule: AppModuleDefinition = {
  key: 'skills',
  capability: 'crud',
  id: ID.skill,
  routeKey: 'skills',
  label: 'Skill',
  labelKey: 'Skill',
  dataKey: 'Skill',
  contextKey: 'skill',
  recordLabel: 'Skill',
  defaultChildId: ID.skillList,
  listScope: 'collection',
  useGlobalActions: false,
  listSearchEnabled: false,
  presentation: { nestedTabs: true },
  toolbar: { gridTitle: 'Skills' },
  loadRecords: () => import('./data/skill.route').then((module) => module.skillRecords),
  children: [
    {
      id: ID.skillList,
      routeKey: 'list',
      label: 'List',
      labelKey: 'List',
      kind: 'list',
      toolbarActionIds: crudListToolbarActions,
      componentId: 'skill.list',
      requiresRecord: false,
      styleKey: 'List',
      topSearch: { kind: 'gridId', gridId: APPLICATION_GRID_IDS.skillList, searchFields: [83902] },
      load: () => import('./pages/SkillList'),
    },
    {
      id: ID.skillDetail,
      routeKey: 'detail',
      label: 'Detail',
      labelKey: 'Detail',
      kind: 'details',
      toolbarActionIds: crudDetailToolbarActions,
      componentId: 'skill.detail',
      requiresRecord: false,
      allowsCreate: true,
      useSingleListSelection: true,
      panelClassName: 'bs-page-panel--flush',
      load: () => import('./pages/SkillDetail'),
    },
  ],
};
