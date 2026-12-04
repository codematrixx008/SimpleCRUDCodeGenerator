import { readOnlySectionToolbarActions } from '../../../framework/pageFramework/toolbar/toolbarDefaults';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { BsSectionGrid, useBsMessages } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useOwnerSectionGrid } from '../../../framework/gridById/useOwnerSectionGrid';
export function RoleUsersSection({ roleId }: { roleId: number }) {
  const t = useBsMessages();
  const grid = useOwnerSectionGrid(
    APPLICATION_GRID_IDS.roleUsers,
    { roleId },
    t('AssignedUsers', 'Assigned Users'),
    useSectionToolbarActionIds('role-users') ?? readOnlySectionToolbarActions,
    undefined,
    { customChooser: true },
  );
  return (
    <BsSectionGrid
      title={t('AssignedUsers', 'Assigned Users')}
      sectionId="role-users"
      appSectionId={220301}
      rows={[]}
      readOnly
      collapsible
      defaultOpen
      keepMounted
      renderToolbar={grid.renderToolbar}
      renderGrid={grid.renderGrid}
    />
  );
}
