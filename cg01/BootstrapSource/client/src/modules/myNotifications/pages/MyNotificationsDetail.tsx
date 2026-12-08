import { useEffect, useState } from 'react';
import { ActionId, BsModuleDetailPage, bsStandardAction, useBsPageActions, useBsPageContext, useBsPageHeader, useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { getNotificationDetail, getNotificationHistory, type NotificationItem, type NotificationHistoryEntry } from '../../../app/notifications/notificationApi';
import { useNotifications } from '../../../app/notifications/NotificationProvider';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { MyNotificationDetailForm } from '../form/MyNotificationDetailForm';
import { MY_NOTIFICATION_IDS as ID } from '../ids';

export default function MyNotificationsDetail() {
  const t = useBsMessages();
  useBsPageHeader();
  const { recordId } = useBsPageContext();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  const { revision, refresh } = useNotifications();
  const [loaded, setLoaded] = useState<{ id: string; item: NotificationItem; history: NotificationHistoryEntry[] }>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  useBsPageActions([bsStandardAction(ActionId.BackToList, {
    onClick: () => void navigateWithinWorkspace(ID.parent, ID.inbox, null),
  })]);
  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    if (recordId) {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
      void Promise.all([getNotificationDetail(recordId, signal), getNotificationHistory(recordId, signal)])
        .then(([item, history]) => {
          if (!controller.signal.aborted) setLoaded({ id: recordId, item, history: history.entries });
        }).catch(issue => { if (!controller.signal.aborted) { setLoaded(undefined); setError(issue); } });
    }
    return () => controller.abort();
  }, [recordId, revision, retry]);
  if (error != null) return <ApiErrorState error={error} retry={() => setRetry(value => value + 1)} />;
  if (!recordId || loaded?.id !== recordId) return <p role="status">{t("NotificationWorkspaceLoadingNotification", "Loading notification…")}</p>;
  return <BsModuleDetailPage>
    <MyNotificationDetailForm key={recordId} item={loaded.item} history={loaded.history} refresh={refresh} />
  </BsModuleDetailPage>;
}
