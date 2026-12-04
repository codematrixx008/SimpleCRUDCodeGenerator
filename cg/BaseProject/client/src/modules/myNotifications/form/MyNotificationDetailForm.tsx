import { useNotificationLabels } from '../../../app/notifications/notificationLabels';
import { useState } from 'react';
import {
  BsButtonControl,
  BsFieldScope,
  BsInputControl,
  BsPageColumn,
  BsPageColumns,
  BsSectionForm,
  BsTextAreaControl,
  useBsFormatValue,
  useBsMessages,
} from 'my-bs-controls';
import { useNotificationAction } from '../../../app/notifications/useNotificationAction';
import { useNotificationMessage } from '../../../app/notifications/notificationMessage';
import type {
  NotificationItem,
  NotificationHistoryEntry,
} from '../../../app/notifications/notificationApi';

export function MyNotificationDetailForm({
  item,
  history,
  refresh,
}: {
  item: NotificationItem;
  history: NotificationHistoryEntry[];
  refresh: () => void;
}) {
  const t = useBsMessages();
  const label = useNotificationLabels();
  const { formatTemporal } = useBsFormatValue();
  const message = useNotificationMessage();
  const action = useNotificationAction(refresh);
  const [note, setNote] = useState('');
  const terminal = ['Resolved', 'Closed', 'Expired'].includes(item.state);
  const time = (value: string | null) =>
    value ? (formatTemporal('datetime', value) ?? value) : '—';
  const information = [
    [t('NotificationWorkspaceNotificationId', 'Notification ID'), item.id],
    [t('Subject', 'Subject'), item.subject ?? '—'],
    [t('NotificationWorkspaceCategory', 'Category'), item.category ?? '—'],
    [t('Severity', 'Severity'), label(item.severity)],
    [
      t('NotificationWorkspaceLockMode', 'Lock mode'),
      item.lockMode ? label(item.lockMode) : t('NotificationWorkspaceLegacy', 'Legacy'),
    ],
    [t('NotificationWorkspaceEvent', 'Event'), label(item.eventType)],
    [t('NotificationWorkspaceReceived', 'Received At'), time(item.createdUtc)],
    [t('NotificationWorkspaceRelatedRecord', 'Related Record'), item.relatedEntityName ?? '—'],
  ];
  if (item.lockMode === 'ModuleWriteLock')
    information.push([
      t('NotificationLockModule', 'Locked module'),
      t(`NotificationScope${item.lockModule}`, item.lockModule ?? '—'),
    ]);
  const details = [
    [t('NotificationOpsStatus', 'Status'), label(item.state)],
    [t('NotificationWorkspaceReadOn', 'Read At'), time(item.readUtc)],
    [t('NotificationWorkspaceStartsOn', 'Starts At'), time(item.startsUtc)],
    [t('NotificationWorkspaceExpiresOn', 'Expires At'), time(item.expiresUtc)],
    [t('NotificationWorkspacePostponedUntil', 'Postponed Until'), time(item.postponedUntilUtc)],
    [t('NotificationWorkspacePostponeCount', 'Postpone count'), String(item.postponeCount)],
  ];
  const fields = (rows: string[][]) =>
    rows.map(([label, value]) => (
      <BsInputControl key={label} label={label} value={value} readOnly clearable={false} />
    ));
  return (
    <BsFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            sectionId="my-notification-information"
            appSectionId={230201}
            title={t('NotificationWorkspaceNotificationInformation', 'Notification Information')}
            defaultOpen
            collapsible
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                {fields(information)}
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
        <BsPageColumn xl={6}>
          <BsSectionForm
            sectionId="my-notification-action"
            appSectionId={230202}
            title={t('NotificationWorkspaceActionInformation', 'Action Information')}
            defaultOpen
            collapsible
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                {fields(details)}
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
      <BsSectionForm
        sectionId="my-notification-message"
        appSectionId={230203}
        title={t('LogMessage', 'Message')}
        defaultOpen
        collapsible
        bodyClassName="app-section-fields"
      >
        <BsPageColumns layout="grid" responsive="container">
          <BsPageColumn span={12}>
            <BsTextAreaControl
              label={t('LogMessage', 'Message')}
              value={message(item)}
              rows={4}
              readOnly
              clearable={false}
            />
            {!terminal && (
              <>
                <BsInputControl
                  label={t('NotificationOptionalNote', 'Optional action note')}
                  value={note}
                  maxLength={240}
                  onChange={(event) => setNote(event.target.value)}
                />
                <div className="app-notification-actions app-notification-actions-end">
                  {!item.readUtc && (
                    <BsButtonControl variant="secondary"
                      disabled={action.pending}
                      onClick={() => void action.run(item, 'Read')}
                    >
                      {t('NotificationMarkRead', 'Mark as read')}
                    </BsButtonControl>
                  )}
                  {item.isMandatory && item.panelKey === 'Acknowledgement' && (
                    <BsButtonControl
                      variant="primary"
                      disabled={action.pending}
                      onClick={() => void action.run(item, 'Acknowledge', undefined, note)}
                    >
                      {t('NotificationAcknowledge', 'Acknowledge')}
                    </BsButtonControl>
                  )}
                  {item.postponeOptions.map((minutes) => (
                    <BsButtonControl variant="secondary"
                      key={minutes}
                      disabled={action.pending}
                      onClick={() => void action.run(item, 'Postpone', minutes)}
                    >
                      {t('NotificationPostponeMinutes', 'Postpone {{minutes}} minutes', { minutes })}
                    </BsButtonControl>
                  ))}
                  {!item.isMandatory && (
                    <BsButtonControl variant="secondary"
                      disabled={action.pending}
                      onClick={() => void action.run(item, 'Close', undefined, note)}
                    >
                      {t('NotificationClose', 'Close notification')}
                    </BsButtonControl>
                  )}
                </div>
              </>
            )}
            {action.failed && (
              <p role="alert">
                {t(
                  'NotificationActionFailed',
                  'The action could not be confirmed. Refresh and try again.',
                )}
              </p>
            )}
          </BsPageColumn>
        </BsPageColumns>
      </BsSectionForm>
      <BsSectionForm
        sectionId="my-notification-history"
        appSectionId={230204}
        title={t('NotificationWorkspaceActivityHistory', 'Activity History')}
        defaultOpen
        collapsible
      >
        {history.length ? (
          <ol>
            {history.map((entry, index) => (
              <li key={`${entry.occurredUtc}-${index}`}>
                {time(entry.occurredUtc)} —{' '}
                {t(`NotificationHistory${entry.actionName}`, entry.actionName)}
                {entry.postponeMinutes
                  ? ` (${t('NotificationMinutes', '{{minutes}} minutes', { minutes: entry.postponeMinutes })})`
                  : ''}
                {entry.note ? ` — ${entry.note}` : ''}
              </li>
            ))}
          </ol>
        ) : (
          <p>{t('NotificationWorkspaceNoActivityYet', 'No activity yet.')}</p>
        )}
      </BsSectionForm>
    </BsFieldScope>
  );
}
