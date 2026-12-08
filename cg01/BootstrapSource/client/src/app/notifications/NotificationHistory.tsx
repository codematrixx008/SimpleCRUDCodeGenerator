import { useEffect, useState } from 'react';
import { BsButtonControl, useBsFormatValue, useBsMessages } from 'my-bs-controls';
import { getNotificationHistory, type NotificationHistoryEntry } from './notificationApi';

export function NotificationHistory({ id, revision }: { id: string; revision: number }) {
  const text = useBsMessages();
  const [expanded, setExpanded] = useState(false);
  const { formatTemporal } = useBsFormatValue();
  const [history, setHistory] = useState<NotificationHistoryEntry[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    setFailed(false);
    void getNotificationHistory(id, AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]))
      .then(result => { if (!request.signal.aborted) setHistory(result.entries); })
      .catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [id, revision, retry]);

  if (failed) return <div role="alert">
    {text('NotificationHistoryFailed', 'Could not load activity.')}
    <BsButtonControl variant="secondary" className="app-navbar-card-action" type="button" onClick={() => setRetry(value => value + 1)}>{text('Retry', 'Retry')}</BsButtonControl>
  </div>;
  if (!history) return <p role="status">{text('NotificationLoading', 'Loading notifications…')}</p>;
  if (!history.length) return null;
  const actionNames: Record<string, string> = {
    Activate: text('NotificationHistoryActivate', 'Activated'), Wake: text('NotificationHistoryWake', 'Postponement ended'),
    Expire: text('NotificationHistoryExpire', 'Expired'), Read: text('NotificationHistoryRead', 'Read'),
    Seen: text('NotificationHistorySeen', 'Seen'), Click: text('NotificationHistoryClick', 'Opened'),
    Close: text('NotificationHistoryClose', 'Closed'), Acknowledge: text('NotificationHistoryAcknowledge', 'Acknowledged'),
    Postpone: text('NotificationHistoryPostpone', 'Postponed'),
    Release: text('NotificationHistoryRelease', 'Released by administrator'),
    Reminder: text('NotificationHistoryReminder', 'Reminder sent'),
    Withdraw: text('NotificationHistoryWithdraw', 'Withdrawn by administrator'),
  };
  return <div>
    <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{text('NotificationActivity', 'Activity')}</BsButtonControl>
    {expanded && <ol>{history.map((entry, index) => <li key={`${entry.occurredUtc}-${index}`}>
      {actionNames[entry.actionName] ?? text('NotificationUnknown', 'A notification is available.')} · {' '}
      <time dateTime={entry.occurredUtc}>{formatTemporal('datetime', entry.occurredUtc) ?? entry.occurredUtc}</time>
      {entry.note && <p>{entry.note}</p>}
    </li>)}</ol>}
  </div>;
}
