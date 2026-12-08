import { useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { useRoleUsersPage } from '../hooks/useRoleUsersPage';
import { RoleUsersSection } from '../sections/RoleUsersSection';
export default function RoleUsersPage() {
  const owner = useRoleUsersPage();
  const t = useBsMessages();
  if (owner.isError)
    return <ApiErrorState error={owner.error} retry={() => void owner.refetch()} />;
  if (!owner.currentData) return <p role="status">{t('LoadingRecord', 'Loading record')}</p>;
  return <RoleUsersSection key={owner.currentData.id} roleId={owner.currentData.id} />;
}
