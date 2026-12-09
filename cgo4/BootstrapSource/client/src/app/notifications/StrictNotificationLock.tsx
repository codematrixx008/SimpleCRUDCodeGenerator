import { useState } from 'react';
import { BsButtonControl, BsInputControl, useBsMessages } from 'my-bs-controls';
import { useAuth } from '../auth/AuthProvider';
import type { NotificationItem } from './notificationApi';
import { useNotificationAction } from './useNotificationAction';
import { useNotificationMessage } from './notificationMessage';
import './AppNotificationBell.css';

export function StrictNotificationLock({ item, stale, refresh }: {
  item: NotificationItem | null; stale: boolean; refresh: () => void;
}) {
  const text = useBsMessages();
  const message = useNotificationMessage();
  const { logout } = useAuth();
  const action = useNotificationAction(refresh);
  const [note, setNote] = useState('');
  const [logoutError, setLogoutError] = useState(false);

  return <main className="app-notification-full-lock" aria-labelledby="notification-full-lock-title">
    <section className="app-notification-full-lock-panel">
      <h1 id="notification-full-lock-title">{item ? text('NotificationApplicationLocked', 'Application locked') : text('NotificationCheckingLock', 'Checking application access')}</h1>
      {item ? <>
        <p>{text('NotificationFullLockExplanation', 'Complete the required action before continuing to use the application.')}</p>
        {item.subject && <h2>{item.subject}</h2>}
        <p className="app-notification-full-lock-message">{message(item)}</p>
        <BsInputControl label={text('NotificationOptionalNote', 'Optional action note')} value={note} maxLength={240} onChange={event => setNote(event.target.value)} />
        <BsButtonControl variant="primary" disabled={action.pending || stale} onClick={() => void action.run(item, 'Acknowledge', undefined, note)}>
          {text('NotificationAcknowledgeUnlock', 'Acknowledge & unlock')}
        </BsButtonControl>
      </> : <p role="status">{text('NotificationCheckingLockDetail', 'Application access will be available after the server confirms the notification state.')}</p>}
      {(stale || action.failed) && <p role="alert">{text('NotificationConfirmFailed', 'The action is still required. Try again when the connection is available.')}</p>}
      {logoutError && <p role="alert">{text('NotificationLogoutFailed', 'Logout could not be confirmed. Try again.')}</p>}
      <div className="app-notification-actions">
        <BsButtonControl variant="secondary" onClick={refresh}>{text('Retry', 'Retry')}</BsButtonControl>
        <BsButtonControl variant="secondary" onClick={() => void logout().catch(() => setLogoutError(true))}>{text('Logout', 'Logout')}</BsButtonControl>
      </div>
    </section>
  </main>;
}
