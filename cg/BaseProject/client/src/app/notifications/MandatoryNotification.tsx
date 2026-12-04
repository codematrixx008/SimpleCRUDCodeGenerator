import { useEffect, useState } from 'react';
import { BsButtonControl, BsDialogBox, BsInputControl, useBsMessages } from 'my-bs-controls';
import type { NotificationItem } from './notificationApi';
import { useNotificationAction } from './useNotificationAction';
import { useNotificationMessage } from './notificationMessage';
import { useApiConnectivity } from '../connectivity/ApiConnectivityProvider';

export function MandatoryNotification({ item, stale, refresh }: {
  item: NotificationItem | null; stale: boolean; refresh: () => void;
}) {
  const text = useBsMessages();
  const api = useApiConnectivity();
  const connectionLost = api.status === 'offline' || api.status === 'service-unavailable';
  const message = useNotificationMessage();
  const action = useNotificationAction(refresh);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { setNote(''); setOpen(Boolean(item)); }, [item?.id]);
  if (!item) return stale && !connectionLost ? <aside className="app-notification-gate-notice" role="status">
    {text('NotificationRestrictionStale', 'Unable to check notice requirements.')}
    <BsButtonControl variant="secondary" onClick={refresh}>{text('Retry', 'Retry')}</BsButtonControl>
  </aside> : null;
  const title = item.lockMode === 'ApplicationWriteLock' ? text('NotificationApplicationWriteLock', 'Application changes blocked') : item.lockMode === 'ModuleWriteLock' ? text('NotificationModuleWriteRequired', 'Changes blocked: {{module}}', { module: text(`NotificationScope${item.lockModule}`, item.lockModule ?? '—') }) : text('NotificationActionRequired', 'Notification action required');
  return <>
    <aside className="app-notification-gate-notice" role="status">{title}<BsButtonControl variant="secondary" onClick={() => setOpen(true)}>{text('NotificationReview', 'Review')}</BsButtonControl></aside>
    <BsDialogBox title={title} message={message(item)} isOpen={open} buttonConfig={[]} onConfirm={() => {}} onClose={() => setOpen(false)} manageFocus closeOnBackdrop={false}
      footerContent={<div className="app-notification-actions">
        <BsButtonControl variant="primary" disabled={action.pending || stale} onClick={() => void action.run(item, 'Acknowledge', undefined, note)}>{text('NotificationAcknowledge', 'Acknowledge')}</BsButtonControl>
        {item.postponeOptions.map(minutes => <BsButtonControl variant="secondary" key={minutes} disabled={action.pending || stale} onClick={() => void action.run(item, 'Postpone', minutes)}>{text('NotificationPostponeMinutes', 'Postpone {{minutes}} minutes', { minutes })}</BsButtonControl>)}
        <BsButtonControl variant="secondary" onClick={() => setOpen(false)}>{text('Dismiss', 'Dismiss')}</BsButtonControl>
      </div>}>
      {(stale || action.failed) && <p role="alert">{text('NotificationConfirmFailed', 'The action is still required. Try again when the connection is available.')}</p>}
      <BsInputControl label={text('NotificationOptionalNote', 'Optional action note')} value={note} maxLength={240} onChange={e => setNote(e.target.value)} />
    </BsDialogBox>
  </>;
}
