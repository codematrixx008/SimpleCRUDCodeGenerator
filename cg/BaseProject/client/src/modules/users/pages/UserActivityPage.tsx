import { useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { useUserBackAction, useUserDetailPage } from '../hooks/useUserDetailPage';
import { UserActivitySection } from '../sections/UserActivitySection';
export default function UserActivityPage() {
  useUserBackAction();
  const owner = useUserDetailPage();
  const t = useBsMessages();
  if (owner.isError)
    return <ApiErrorState error={owner.error} retry={() => void owner.refetch()} />;
  if (!owner.currentData) return <p role="status">{t('LoadingRecord', 'Loading record')}</p>;
  return <UserActivitySection key={owner.currentData.id} userId={owner.currentData.id} />;
}
