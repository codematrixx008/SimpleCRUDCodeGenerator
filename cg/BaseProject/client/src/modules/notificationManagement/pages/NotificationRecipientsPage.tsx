import { useBsNotify } from 'my-bs-controls';
import { useNotificationFeedback } from '../../../app/notifications/notificationFeedback';
import { useState } from 'react';
import {
  BsButtonControl,
  BsInputControl,
  BsModuleDetailPage,
  BsSectionGrid,
  useBsPageContext,
  useBsPageHeader,
  useBsMessages,
} from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { releaseRecipient, remindRecipient } from '../data/publishingApi';
import { useNotificationAdminGrid } from '../hooks/useNotificationAdminGrid';
import { usePublishingAccess } from '../hooks/usePublishingAccess';

function RecipientGrid({ notificationId }: { notificationId: string }) {
  const t = useBsMessages();
  const feedback = useNotificationFeedback();
  const notify = useBsNotify();
  const grid = useNotificationAdminGrid(
    notificationId,
    APPLICATION_GRID_IDS.notificationRecipients,
    t('NotificationWorkspaceRecipientProgress', 'Recipient progress'),
    'notification-management-recipients',
  );
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = grid.selection.length === 1 ? Number(grid.selection[0]) : 0;
  const validSelection = Number.isSafeInteger(selected) && selected > 0;
  async function act(release: boolean) {
    if (!validSelection || busy || (release && !reason.trim())) return;
    setBusy(true);
    setError('');

    try {
      const signal = AbortSignal.timeout(15000);
      if (release) await releaseRecipient(notificationId, selected, reason.trim(), signal);
      else await remindRecipient(notificationId, selected, signal);
      setReason('');
      notify.success(
        release
          ? t('NotificationWorkspaceEmergencyReleaseRecorded', 'Emergency release recorded.')
          : t(
              'NotificationReminderRecorded',
              'Reminder recorded; browser delivery depends on subscription and settings.',
            ),
      );
      grid.refresh();
    } catch (issue) {
      const message = feedback(
          issue,
          t(
            'NotificationWorkspaceRecipientActionCouldNotBeConfirmed',
            'Recipient action could not be confirmed.',
          ),
        );
      setError(message);
      notify.error(message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <BsSectionGrid
        sectionId="notification-management-recipients"
        appSectionId={240301}
        title={t('NotificationWorkspaceRecipientProgress', 'Recipient progress')}
        rows={[]}
        readOnly
        collapsible
        defaultOpen
        keepMounted
        renderToolbar={grid.renderToolbar}
        renderGrid={grid.renderGrid}
      />
      <div className="app-notification-form-stack app-notification-recipient-actions">
        <p role="status">
          {validSelection
            ? t('NotificationSelectedUserId', 'Selected User ID: {{id}}', { id: selected })
            : t('NotificationSelectOneRecipient', 'Select exactly one recipient.')}
        </p>
        <BsInputControl
          label={t('NotificationWorkspaceEmergencyReleaseReason', 'Emergency release reason')}
          value={reason}
          maxLength={240}
          disabled={busy || !validSelection}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="app-notification-actions app-notification-actions-end">
          <BsButtonControl variant="secondary" disabled={busy || !validSelection} onClick={() => void act(false)}>
            {t('NotificationWorkspaceRemind', 'Remind')}
          </BsButtonControl>
          <BsButtonControl variant="danger"
            disabled={busy || !validSelection || !reason.trim()}
            onClick={() => void act(true)}
          >
            {t('NotificationWorkspaceConfirmEmergencyRelease', 'Confirm emergency release')}
          </BsButtonControl>
        </div>

        {error && <p role="alert">{error}</p>}
      </div>
    </>
  );
}

export default function NotificationRecipientsPage() {
  const t = useBsMessages();
  useBsPageHeader();
  const { recordId } = useBsPageContext();
  const allowed = usePublishingAccess();
  if (!allowed)
    return (
      <p role="status">
        {t(
          'NotificationWorkspaceNotificationPublishingAccessIsRequired',
          'Notification publishing access is required.',
        )}
      </p>
    );
  if (!recordId)
    return (
      <p role="status">{t('NotificationWorkspaceSelectANotification', 'Select a notification.')}</p>
    );
  return (
    <BsModuleDetailPage>
      <RecipientGrid key={recordId} notificationId={recordId} />
    </BsModuleDetailPage>
  );
}
