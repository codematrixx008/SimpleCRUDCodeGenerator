import { BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { ApplicationLogDetailForm } from '../form/ApplicationLogDetailForm';
import { useApplicationLogsDetailPage } from '../hooks/useApplicationLogsDetailPage';
import '../config/ApplicationLogs.css';

export default function ApplicationLogsDetail() {
  const page = useApplicationLogsDetailPage();
  const t = useBsMessages();

  if (page.error != null) return <ApiErrorState error={page.error} retry={page.reload} />;
  if (!page.detail) return <p role="status">{t('LoadingLogs', 'Loading logs…')}</p>;

  return (
    <BsModuleDetailPage>
      <ApplicationLogDetailForm key={page.detail.log.id} detail={page.detail} />
    </BsModuleDetailPage>
  );
}
