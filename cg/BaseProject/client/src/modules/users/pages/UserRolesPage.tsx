import { useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { useUserBackAction, useUserDetailPage } from '../hooks/useUserDetailPage';
import { UserRolesSection } from '../sections/UserRolesSection';
export default function UserRolesPage() {
  useUserBackAction();
  const owner = useUserDetailPage();
  const t = useBsMessages();
  if (owner.isError)
    return <ApiErrorState error={owner.error} retry={() => void owner.refetch()} />;
  if (!owner.currentData) return <p role="status">{t('LoadingRecord', 'Loading record')}</p>;
  return (
    <UserRolesSection
      key={owner.currentData.id}
      userId={owner.currentData.id}
      userName={owner.currentData.displayName}
    />
  );
}
