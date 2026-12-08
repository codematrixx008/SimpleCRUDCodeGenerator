import { BsSectionGrid, useBsMessages } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useUserSectionGrid } from '../hooks/useUserSectionGrid';
export function UserSessionsSection({ userId }: { userId: number }) {
  const t = useBsMessages();
  const grid = useUserSectionGrid(
    userId,
    APPLICATION_GRID_IDS.userSessions,
    t('Sessions', 'Sessions'),
    true,
  );
  return (
    <>
      <BsSectionGrid
        title={t('Sessions', 'Sessions')}
        sectionId="user-sessions"
        appSectionId={210401}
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
