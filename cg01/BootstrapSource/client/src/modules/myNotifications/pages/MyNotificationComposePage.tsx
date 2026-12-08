import { useNotificationFeedback } from '../../../app/notifications/notificationFeedback';
import { useRef, useState } from 'react';
import {
  BsButtonControl,
  BsCheckboxControl,
  BsEntityLookupControl,
  BsEntityLookupProvider,
  BsFieldScope,
  BsInputControl,
  BsModuleDetailPage,
  BsSectionForm,
  BsTextAreaControl,
  useBsPageHeader,
  useBsMessages,
  useBsNotify,
} from 'my-bs-controls';
import { useNotifications } from '../../../app/notifications/NotificationProvider';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { notificationAudienceLookups } from '../../notificationManagement/data/audienceLookup.api';
import {
  publishDelegatedNotice,
  type PublishRequest,
} from '../../notificationManagement/data/publishingApi';
import { MY_NOTIFICATION_IDS as ID } from '../ids';

export default function MyNotificationComposePage() {
  const t = useBsMessages();
  const feedback = useNotificationFeedback();
  const notify = useBsNotify();
  useBsPageHeader();
  const { summary } = useNotifications();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef<{ key: string; eventId: string }>();
  async function send() {
    if (busy || !confirmed || !subject.trim() || !message.trim() || !selected.length) return;
    setBusy(true);
    setError('');
    try {
      const payload = {
        template: 'OfficeAnnouncement',
        severity: 'Normal',
        lockMode: 'None',
        allActive: false as const,
        subject: subject.trim(),
        customMessage: message.trim(),
        category: null,
        userIds: [...selected].sort((a, b) => a - b),
        startsUtc: null,
        expiresUtc: null,
      };
      const key = JSON.stringify(payload);
      if (attempt.current?.key !== key) attempt.current = { key, eventId: crypto.randomUUID() };
      const body: PublishRequest = { ...payload, eventId: attempt.current.eventId };
      const result = await publishDelegatedNotice(body, AbortSignal.timeout(15000));
      setConfirmed(false);
      setSubject('');
      setMessage('');
      setSelected([]);
      attempt.current = undefined;
      notify.success(t('NotificationPublishedSuccessfully', 'Notification published.'));
      await navigateWithinWorkspace(ID.parent, ID.sentDetail, result.id);
    } catch (issue) {
      const text = feedback(
          issue,
          t(
            'NotificationWorkspaceSendingCouldNotBeConfirmedRetryWithTheSameValues',
            'Sending could not be confirmed. Retry with the same values.',
          ),
        );
      setError(text);
      notify.error(text);
    } finally {
      setBusy(false);
    }
  }
  if (!summary?.delegatedSendingAccess)
    return (
      <p role="status">
        {t(
          'NotificationWorkspaceDelegatedSendingIsNotEnabledForThisAccount',
          'Delegated sending is not enabled for this account.',
        )}
      </p>
    );
  return (
    <BsModuleDetailPage>
      <BsEntityLookupProvider definitions={notificationAudienceLookups}>
        <BsFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
          <BsSectionForm
            sectionId="my-notification-compose"
            appSectionId={230901}
            title={t('NotificationWorkspaceNewNotification', 'New Notification')}
            bodyClassName="app-section-fields"
            defaultOpen
            collapsible
          >
            <p>
              {t(
                'NotificationWorkspaceSendANormalNonLockingNoticeToUpTo20EligibleEmployeesRecipientScopeIsCheckedOnTheServer',
                'Send a normal, non-locking notice to up to 20 eligible employees. Recipient scope is checked on the server.',
              )}
            </p>
            <BsInputControl
              label={t('Subject', 'Subject')}
              value={subject}
              maxLength={200}
              disabled={busy}
              onChange={(e) => {
                setSubject(e.target.value);
                setConfirmed(false);
              }}
            />
            <BsEntityLookupControl
              entityKey="delegatedNoticeUser"
              label={t('NotificationWorkspaceAddRecipient', 'Add recipient')}
              value=""
              disabled={busy || selected.length >= 20}
              allowCreate={false}
              allowEdit={false}
              allowManage={false}
              onChange={(value) => {
                const id = Number(value);
                if (Number.isSafeInteger(id) && id > 0) {
                  setSelected((old) => (old.length < 20 && !old.includes(id) ? [...old, id] : old));
                  setConfirmed(false);
                }
              }}
            />
            {selected.map((id) => (
              <div className="app-notification-recipient" key={id}>
                <div className="app-notification-recipient-field">
                  <BsEntityLookupControl
                    entityKey="delegatedNoticeUser"
                    label={t('NotificationWorkspaceRecipient', 'Recipient')}
                    value={id}
                    readOnly
                  />
                </div>
                <BsButtonControl variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setSelected((old) => old.filter((value) => value !== id));
                    setConfirmed(false);
                  }}
                >
                  {t('Remove', 'Remove')}
                </BsButtonControl>
              </div>
            ))}
            <BsTextAreaControl
              label={t('LogMessage', 'Message')}
              value={message}
              maxLength={4000}
              rows={6}
              disabled={busy}
              onChange={(e) => {
                setMessage(e.target.value);
                setConfirmed(false);
              }}
            />
            <BsCheckboxControl
              label={t(
                'NotificationWorkspaceIConfirmThisMessageAndItsRecipients',
                'I confirm this message and its recipients.',
              )}
              checked={confirmed}
              disabled={busy}
              onValueChange={setConfirmed}
            />
            {error && <p role="alert">{error}</p>}
            <div className="app-notification-actions app-notification-actions-end">
              <BsButtonControl
                variant="primary"
                disabled={
                  busy || !confirmed || !subject.trim() || !message.trim() || !selected.length
                }
                onClick={() => void send()}
              >
                {t('NotificationWorkspaceSendNotification', 'Send notification')}
              </BsButtonControl>
            </div>
          </BsSectionForm>
        </BsFieldScope>
      </BsEntityLookupProvider>
    </BsModuleDetailPage>
  );
}
