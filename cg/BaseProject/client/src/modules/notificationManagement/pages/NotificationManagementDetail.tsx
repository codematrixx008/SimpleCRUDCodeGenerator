import { useNotificationFeedback } from '../../../app/notifications/notificationFeedback';
import { useEffect, useState } from 'react';
import {
  ActionId,
  BsButtonControl,
  BsCheckboxControl,
  BsInputControl,
  BsModuleDetailPage,
  bsStandardAction,
  useBsPageActions,
  useBsPageContext,
  useBsPageHeader,
  useBsMessages,
} from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { getPublishedNotice, withdrawNotice, type PublishedNotice } from '../data/publishingApi';
import { NotificationManagementDetailForm } from '../form/NotificationManagementDetailForm';
import { NOTIFICATION_MANAGEMENT_IDS as ID } from '../ids';
import { usePublishingAccess } from '../hooks/usePublishingAccess';

function Withdrawal({ id }: { id: string }) {
  const t = useBsMessages();
  const feedback = useNotificationFeedback();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  async function withdraw() {
    if (busy || !confirmed || !reason.trim()) return;
    setBusy(true);
    setStatus('');
    try {
      const result = await withdrawNotice(id, reason.trim(), AbortSignal.timeout(15000));
      setStatus(
        t(
          'NotificationWithdrawResult',
          'Withdrawn for {{count}} unresolved recipients. Review the Recipients and Activity tabs.',
          { count: result.affected },
        ),
      );
      setReason('');
      setConfirmed(false);
    } catch (issue) {
      setStatus(
        feedback(
          issue,
          t(
            'NotificationWorkspaceWithdrawalCouldNotBeConfirmed',
            'Withdrawal could not be confirmed.',
          ),
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="app-notification-form-stack">
      <BsInputControl
        label={t('NotificationWorkspaceWithdrawalReason', 'Withdrawal reason')}
        value={reason}
        maxLength={240}
        disabled={busy}
        onChange={(e) => {
          setReason(e.target.value);
          setConfirmed(false);
        }}
      />
      <BsCheckboxControl
        label={t(
          'NotificationWorkspaceWithdrawThisNoticeForAllUnresolvedRecipientsAndReleaseItsLocks',
          'Withdraw this notice for all unresolved recipients and release its locks.',
        )}
        checked={confirmed}
        disabled={busy}
        onValueChange={setConfirmed}
      />
      <div className="app-notification-actions app-notification-actions-end">
        <BsButtonControl variant="danger"
          disabled={busy || !confirmed || !reason.trim()}
          onClick={() => void withdraw()}
        >
          {t('NotificationWorkspaceConfirmWithdrawal', 'Confirm withdrawal')}
        </BsButtonControl>
      </div>
      {status && <p role="status">{status}</p>}
    </div>
  );
}

export default function NotificationManagementDetail() {
  const t = useBsMessages();
  useBsPageHeader();
  const { recordId } = useBsPageContext();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  const allowed = usePublishingAccess();
  const [item, setItem] = useState<PublishedNotice>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  useBsPageActions([
    bsStandardAction(ActionId.BackToList, {
      onClick: () => void navigateWithinWorkspace(ID.parent, ID.list, null),
    }),
  ]);
  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    setItem(undefined);
    if (allowed && recordId)
      void getPublishedNotice(recordId, false, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setItem(result.item);
        })
        .catch((issue) => {
          if (!controller.signal.aborted) setError(issue);
        });
    return () => controller.abort();
  }, [allowed, recordId, retry]);
  if (!allowed)
    return (
      <p role="status">
        {t(
          'NotificationWorkspaceNotificationPublishingAccessIsRequired',
          'Notification publishing access is required.',
        )}
      </p>
    );
  if (error != null) return <ApiErrorState error={error} retry={() => setRetry((x) => x + 1)} />;
  if (!item || item.id !== recordId)
    return (
      <p role="status">{t('NotificationWorkspaceLoadingNotification', 'Loading notification…')}</p>
    );
  return (
    <BsModuleDetailPage>
      <NotificationManagementDetailForm
        item={item}
        actions={<Withdrawal key={item.id} id={item.id} />}
      />
    </BsModuleDetailPage>
  );
}
