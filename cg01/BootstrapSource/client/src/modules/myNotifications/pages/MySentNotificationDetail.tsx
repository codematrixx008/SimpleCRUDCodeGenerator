import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useNotificationAdminGrid } from '../../notificationManagement/hooks/useNotificationAdminGrid';
import { useEffect, useState } from 'react';
import { ActionId, BsSectionGrid, BsModuleDetailPage, bsStandardAction, useBsPageActions, useBsPageContext, useBsPageHeader, useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { getPublishedNotice, type PublishedNotice } from '../../notificationManagement/data/publishingApi';
import { NotificationManagementDetailForm } from '../../notificationManagement/form/NotificationManagementDetailForm';
import { MY_NOTIFICATION_IDS as ID } from '../ids';

function SentRecipientProgress({ notificationId }: { notificationId: string }) {
  const t = useBsMessages();
  const title = t('NotificationWorkspaceRecipientProgress', 'Recipient Progress');
  const grid = useNotificationAdminGrid(notificationId, APPLICATION_GRID_IDS.myNotificationSentRecipients, title, 'sent-notification-recipients');

  return (
    <BsSectionGrid
      sectionId="sent-notification-recipients"
      appSectionId={230804}
      title={title}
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

export default function MySentNotificationDetail() {
  const t = useBsMessages();
  useBsPageHeader();
  const { recordId } = useBsPageContext();
  const { navigateWithinWorkspace } = useWorkspaceCommands();

  const [item, setItem] = useState<PublishedNotice>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  useBsPageActions([bsStandardAction(ActionId.BackToList, { onClick: () => void navigateWithinWorkspace(ID.parent, ID.sent, null) })]);
  useEffect(() => {
    const controller = new AbortController();
    setError(undefined); setItem(undefined);
    if (recordId) void getPublishedNotice(recordId, true, controller.signal).then(result => { if (!controller.signal.aborted) setItem(result.item); })
      .catch(issue => { if (!controller.signal.aborted) setError(issue); });
    return () => controller.abort();
  }, [recordId, retry]);
  if (error != null) return <ApiErrorState error={error} retry={() => setRetry(x => x + 1)} />;
  if (!item || item.id !== recordId) return <p role="status">{t("NotificationWorkspaceLoadingNotification", "Loading notification…")}</p>;
  return <BsModuleDetailPage><NotificationManagementDetailForm item={item} sent /><SentRecipientProgress key={item.id} notificationId={item.id} /></BsModuleDetailPage>;
}
