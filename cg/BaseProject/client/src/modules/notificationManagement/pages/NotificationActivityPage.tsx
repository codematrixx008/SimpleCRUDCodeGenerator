import { BsModuleDetailPage, BsSectionGrid, useBsPageContext, useBsPageHeader, useBsMessages } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useNotificationAdminGrid } from '../hooks/useNotificationAdminGrid';
import { usePublishingAccess } from '../hooks/usePublishingAccess';

function ActivityGrid({ notificationId }: { notificationId: string }) {
  const t = useBsMessages();
  const grid = useNotificationAdminGrid(notificationId, APPLICATION_GRID_IDS.notificationActivity, t("NotificationWorkspaceRecipientActivity", "Recipient Activity"), "notification-management-activity");
  return <BsSectionGrid sectionId="notification-management-activity" appSectionId={240401}
    title={t("NotificationWorkspaceRecipientActivity", "Recipient Activity")} rows={[]} readOnly collapsible defaultOpen keepMounted
    renderToolbar={grid.renderToolbar} renderGrid={grid.renderGrid} />;
}

export default function NotificationActivityPage() {
  const t = useBsMessages();
  useBsPageHeader();
  const { recordId } = useBsPageContext();
  const allowed = usePublishingAccess();
  if (!allowed) return <p role="status">{t("NotificationWorkspaceNotificationPublishingAccessIsRequired", "Notification publishing access is required.")}</p>;
  if (!recordId) return <p role="status">{t("NotificationWorkspaceSelectANotification", "Select a notification.")}</p>;
  return <BsModuleDetailPage><ActivityGrid key={recordId} notificationId={recordId} /></BsModuleDetailPage>;
}
