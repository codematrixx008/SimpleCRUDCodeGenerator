import { useBsPageHeader, useBsMessages } from 'my-bs-controls';
import { NotificationOperationsPage } from '../../../app/notifications/NotificationOperationsPage';
import { usePublishingAccess } from '../hooks/usePublishingAccess';

export default function NotificationDeliveryPage() {
  const t = useBsMessages();
  useBsPageHeader();
  const allowed = usePublishingAccess();
  return allowed ? <NotificationOperationsPage /> : <p role="status">{t("NotificationWorkspaceNotificationPublishingAccessIsRequired", "Notification publishing access is required.")}</p>;
}
