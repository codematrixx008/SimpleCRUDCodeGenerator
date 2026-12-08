import { ListChecks, Settings2 } from 'lucide-react';
import type { AppWorkspaceDefinition } from '../../framework/registry/workspaceRegistry';
import { APP_CHOICE_IDS } from '../../modules/appChoices/ids';
import { APP_CHOICE_GROUP_IDS } from '../../modules/appChoicesGroups/ids';

/** Internal routes stay reachable; these masters do not add left-sidebar entries. */
export const additionalWorkspaces: AppWorkspaceDefinition[] = [
  {
    key: 'app-choices',
    label: 'App Choices',
    labelKey: 'AppChoices',
    title: 'App Choices',
    icon: ListChecks,
    color: 'var(--app-sidebar-icon-color)',
    parentIds: [APP_CHOICE_IDS.parent],
    sidebar: { visible: false, entryPageId: APP_CHOICE_IDS.list },
  },
  {
    key: 'app-choice-groups',
    label: 'App Choice Groups',
    labelKey: 'AppChoiceGroups',
    title: 'App Choice Groups',
    icon: Settings2,
    color: 'var(--app-sidebar-icon-color)',
    parentIds: [APP_CHOICE_GROUP_IDS.parent],
    sidebar: { visible: false, entryPageId: APP_CHOICE_GROUP_IDS.list },
  },
];
