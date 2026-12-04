import { useBsMessages, useBsNotify } from 'my-bs-controls';
import { useRef, useState } from 'react';
import { ApiRequestError } from '../../framework/data/api/crudApi';
import { applyNotificationAction, type NotificationAction, type NotificationItem } from './notificationApi';

export function useNotificationAction(refresh: () => void) {
  const notify = useBsNotify();
  const t = useBsMessages();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const attempt = useRef<{ key: string; id: string }>();

  async function run(item: NotificationItem, action: NotificationAction, minutes?: number, note?: string) {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setFailed(false);
    const key = JSON.stringify([item.id, action, minutes, note?.trim() || '']);
    if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
    try {
      await applyNotificationAction(item, action, attempt.current.id, minutes, note);
      if (action !== 'Seen' && action !== 'Click') notify.success(t('NotificationActionCompleted', 'Notification action completed.'));
      attempt.current = undefined;
      return true;
    } catch (error) {
      if (error instanceof ApiRequestError && error.status >= 400 && error.status < 500)
        attempt.current = undefined;
      setFailed(true);
      if (action !== 'Seen' && action !== 'Click') notify.error(t('NotificationActionFailed', 'The notification action could not be completed. Refresh and try again.'));
      return false;
    } finally {
      busy.current = false;
      setPending(false);
      refresh();
    }
  }

  return { pending, failed, run };
}
