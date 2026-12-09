import { BsSectionGrid, useBsMessages } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useUserSectionGrid } from '../hooks/useUserSectionGrid';
export function UserActivitySection({ userId }: { userId: number }) {
  const t = useBsMessages();
  const grid = useUserSectionGrid(
    userId,
    APPLICATION_GRID_IDS.userActivity,
    t('Activity', 'Activity'),
    false,
  );
  return (
    <>
      <BsSectionGrid
        title={t('Activity', 'Activity')}
        sectionId="user-activity"
        appSectionId={210501}
        rows={[]}
        readOnly
        collapsible
        defaultOpen
        keepMounted
        renderToolbar={grid.renderToolbar}
        renderGrid={grid.renderGrid}
      />
    </>
  );
}
