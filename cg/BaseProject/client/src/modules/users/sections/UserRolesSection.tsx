import { BsSectionGrid, useBsMessages } from 'my-bs-controls';
import { useUserRolesSection } from '../hooks/useUserRolesSection';
import { UserRoleAssignmentForm } from '../form/UserRoleAssignmentForm';
export function UserRolesSection({ userId, userName }: { userId: number; userName: string }) {
  const t = useBsMessages();
  const grid = useUserRolesSection(userId);
  return (
    <BsSectionGrid
      title={t('AssignedRoles', 'Assigned Roles')}
      sectionId="user-roles"
      appSectionId={210601}
      rows={[]}
      readOnly
      collapsible
      defaultOpen
      keepMounted
      renderToolbar={grid.renderToolbar}
      renderGrid={() => (
        <>

          {grid.editing && (
            <UserRoleAssignmentForm
              userId={userId}
              userName={userName}
              onSaved={grid.saved}
              onCancelled={grid.cancel}
            />
          )}
          {grid.renderGrid()}
        </>
      )}
    />
  );
}
