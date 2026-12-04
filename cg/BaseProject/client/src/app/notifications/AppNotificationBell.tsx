import { ArrowRight, Bell, Megaphone, Plus, Settings, ShieldAlert, TriangleAlert, X } from 'lucide-react';
import { BsButtonControl, BsCheckboxControl, useBsFormatValue, useBsMessages } from 'my-bs-controls';
import { BsActionMenu, type BsMenuItem } from 'my-bs-controls/actions';
import { useEffect, useRef, useState } from 'react';
import { useAppServices } from '../../framework/runtime/FrameworkServicesProvider';
import { NOTIFICATION_MANAGEMENT_IDS } from '../../modules/notificationManagement/ids';
import { MY_NOTIFICATION_IDS } from '../../modules/myNotifications/ids';
import { AppNavbarPopup, type AppNavbarPopupState } from '../layout/header/AppNavbarPopup';
import { getNotificationPage, markSnapshotRead, type NotificationBucket, type NotificationItem } from './notificationApi';
import { useNotificationAction } from './useNotificationAction';
import { useNotificationMessage } from './notificationMessage';
import { useNotifications } from './NotificationProvider';
import './AppNotificationBell.css';

const terminal = new Set(['Closed', 'Resolved', 'Expired']);
/** Quick access only; detail keeps acknowledgement, target and history workflows. */
export function AppNotificationBell(props: AppNavbarPopupState) {
  const text = useBsMessages();
  const { formatTemporal } = useBsFormatValue();
  const { openPage } = useAppServices();
  const { summary, revision, live, connectionStatus, refresh } = useNotifications();
  const unread = summary?.unread ?? 0;
  const message = useNotificationMessage();
  const action = useNotificationAction(refresh);
  const working = useRef(false);
  const [bucket, setBucket] = useState<NotificationBucket>('inbox');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState<number>();
  const [before, setBefore] = useState<string>();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [failure, setFailure] = useState<'load' | 'read' | null>(null);
  const buckets: { value: NotificationBucket; label: string }[] = [
    { value: 'inbox', label: text('NotificationInbox', 'Inbox') },
    { value: 'needs-action', label: text('NotificationNeedsActionCompact', 'Needs action') },
    { value: 'postponed', label: text('NotificationPostponed', 'Postponed') },
    { value: 'history', label: text('NotificationHistory', 'History') },
  ];
  useEffect(() => {
    if (!props.open) return;
    const request = new AbortController();
    setLoading(true); setFailure(previous => previous === 'load' ? null : previous);
    void getNotificationPage(bucket, AbortSignal.any([request.signal, AbortSignal.timeout(15000)]), before, unreadOnly)
      .then(page => { if (!request.signal.aborted) { setItems(page.items); setTotal(page.total); setNextCursor(page.nextCursor); } })
      .catch(() => { if (!request.signal.aborted) { setItems([]); setTotal(undefined); setNextCursor(null); setFailure('load'); } })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [before, bucket, props.open, revision, unreadOnly]);
  function changePage(next?: string) { setItems([]); setTotal(undefined); setBefore(next); setNextCursor(null); setLoading(true); setFailure(null); }
  async function readAll() {
    if (working.current || !summary) return;
    working.current = true; setPending(true); setFailure(null);
    try { await markSnapshotRead(summary); } catch { setFailure('read'); }
    finally { working.current = false; setPending(false); refresh(); }
  }
  async function navigate(childId: number, recordId?: string, parentId: number = MY_NOTIFICATION_IDS.parent) {
    const workspace = parentId === NOTIFICATION_MANAGEMENT_IDS.parent
      ? 'notification-management'
      : 'my-notifications';
    if (await openPage({ workspace, parentId, childId, recordId })) props.onClose();
  }
  const severityLabels: Record<string, string> = {
    Normal: text('NotificationSeverityNormal', 'Normal'), Broadcast: text('NotificationSeverityBroadcast', 'Broadcast'),
    Warning: text('NotificationSeverityWarning', 'Warning'), CriticalL1: text('NotificationSeverityCriticalL1', 'Critical L1'),
    CriticalL2: text('NotificationSeverityCriticalL2', 'Critical L2'), CriticalL3: text('NotificationSeverityCriticalL3', 'Critical L3'),
  };
  const title = text('Notifications', 'Notifications');
  const label = unread ? text('NotificationsUnread', 'Notifications, {{count}} unread', { count: unread }) : title;
  const moreItems: BsMenuItem[] = [];
  if (unread > 0) moreItems.push({
    label: text('NotificationReadSnapshot', 'Mark refresh snapshot read'),
    title: text('NotificationSnapshotReadHelp', 'Marks notifications included in the last inbox refresh; newer arrivals remain unread.'),
    disabled: pending || action.pending,
    onClick: () => void readAll(),
  });
  if (summary?.operatorAccess) moreItems.push({
    label: text('NotificationOperations', 'Notification operations'),
    onClick: () => {
      if (summary.publishingAccess) void navigate(NOTIFICATION_MANAGEMENT_IDS.delivery, undefined, NOTIFICATION_MANAGEMENT_IDS.parent);
      else window.open('/app/notification-operations', '_blank', 'noopener');
    },
  });
  return <AppNavbarPopup {...props} label={label} triggerClassName="app-notification-trigger"
    popupClassName="app-notification-popover" closeOnEscape={!moreOpen}
    trigger={<><Bell size={20} aria-hidden="true" />{!!unread && <span className="app-notification-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}</>}
    width="var(--app-notification-popup-width, 355px)">
    {props.open && <div className="app-notification-popup">
      <header className="app-notification-header">
        <div className="app-notification-heading">
          <h2>{title}</h2>
          <span className="app-notification-caption">{text('NotificationUnreadCount', '{{count}} unread', { count: unread })}</span>
        </div>
        <div className="app-notification-header-actions">
          <BsButtonControl size="sm" variant="secondary" className="app-notification-icon-action" aria-label={text('NotificationPreferences', 'Notification preferences')} title={text('NotificationPreferences', 'Notification preferences')} onClick={() => void navigate(MY_NOTIFICATION_IDS.preferences)}><Settings size={15} aria-hidden="true" /></BsButtonControl>
          {moreItems.length > 0 && <BsActionMenu iconOnly keyboardNavigation onOpenChange={setMoreOpen} label={text('NotificationMoreActions', 'More notification actions')} items={moreItems} className="app-notification-more" triggerClassName="app-notification-more-trigger" />}
          <BsButtonControl size="sm" variant="secondary" className="app-notification-icon-action" aria-label={text('Close', 'Close')} title={text('Close', 'Close')} onClick={props.onClose}><X size={16} aria-hidden="true" /></BsButtonControl>
        </div>
      </header>
      <div className="app-notification-tabs" role="group" aria-label={text('NotificationCategories', 'Notification categories')}>
        {buckets.map(item => <BsButtonControl key={item.value} size="sm" variant="secondary" className="app-notification-bucket" aria-pressed={bucket === item.value}
          title={item.value === 'needs-action' ? text('NotificationNeedsAction', 'Needs action') : item.label}
          aria-label={item.value === 'needs-action' ? text('NotificationNeedsAction', 'Needs action') : item.label}
          onClick={() => { if (item.value !== bucket) { changePage(); setBucket(item.value); } }}>{item.label}</BsButtonControl>)}
      </div>
      <div className="app-notification-filter">
        <BsCheckboxControl size="sm" label={text('NotificationUnreadOnly', 'Unread only')} checked={unreadOnly} onValueChange={value => { changePage(); setUnreadOnly(value); }} />
        <span className="app-notification-caption" role="status">{total !== undefined && !loading ? text(total === 1 ? 'NotificationFilterTotalCompactOne' : 'NotificationFilterTotalCompact', total === 1 ? '{{count}} match' : '{{count}} matches', { count: total }) : ''}</span>
      </div>
      <div className="app-notification-content" aria-busy={loading}>
        {loading && <p className="app-notification-status" role="status">{text('NotificationLoading', 'Loading notifications…')}</p>}
        {failure && <div className="app-notification-status" role="alert"><p>{failure === 'load' ? text('NotificationLoadFailed', 'Could not load notifications.') : text('NotificationReadFailed', 'Could not mark the notification as read.')}</p>
          <BsButtonControl size="sm" variant="secondary" onClick={() => { if (failure === 'load') refresh(); else void readAll(); }}>{text('Retry', 'Retry')}</BsButtonControl></div>}
        {action.failed && <p className="app-notification-status" role="alert">{text('NotificationActionFailed', 'The notification action could not be completed. Refresh and try again.')}</p>}
        {!loading && failure !== 'load' && !items.length && <div className="app-notification-empty" role="status"><Bell size={20} aria-hidden="true" /><strong>{text('NotificationEmptyTitle', 'You’re all caught up')}</strong><p>{text('NotificationEmptyFilter', 'No notifications match this category and filter.')}</p></div>}
        {!loading && failure !== 'load' && items.length > 0 && <ul className="app-notification-list">
          {items.map(item => {
            const SeverityIcon = item.severity.startsWith('Critical') ? ShieldAlert : item.severity === 'Warning' ? TriangleAlert : item.severity === 'Broadcast' ? Megaphone : Bell;
            return <li key={item.id} className="app-notification-item" data-unread={!item.readUtc}>
              <span className="app-notification-item-icon" data-severity={item.severity}><SeverityIcon size={15} aria-hidden="true" /></span>
              <div className="app-notification-item-body">
                <div className="app-notification-row-meta">
                  <span className="app-notification-severity" data-severity={item.severity}>{severityLabels[item.severity] ?? item.severity}</span>
                  <time dateTime={item.createdUtc}>{formatTemporal('datetime', item.createdUtc) ?? item.createdUtc}</time>
                </div>
                <div className="app-notification-subject-row">
                  <strong className="app-notification-subject">{item.subject ?? title}</strong>
                  {!item.readUtc && <span className="app-notification-unread" role="img" aria-label={text('NotificationUnread', 'Unread')} title={text('NotificationUnread', 'Unread')} />}
                </div>
                <p className="app-notification-preview">{message(item)}</p>
                <div className="app-notification-actions">
                  <BsButtonControl size="sm" variant="secondary" className="app-notification-text-action" iconRight={<ArrowRight size={13} aria-hidden="true" />} onClick={() => void navigate(MY_NOTIFICATION_IDS.detail, item.id)}>{text('NotificationReview', 'Review notification')}</BsButtonControl>
                  {!item.readUtc && !terminal.has(item.state) && <BsButtonControl size="sm" variant="secondary" className="app-notification-text-action" disabled={pending || action.pending} onClick={() => void action.run(item, 'Read')}>{text('NotificationMarkRead', 'Mark as read')}</BsButtonControl>}
                </div>
              </div>
            </li>;
          })}
        </ul>}
      </div>
      {(before || nextCursor) && <div className="app-notification-pagination app-actions">{before && <BsButtonControl size="sm" variant="secondary" onClick={() => changePage()}>{text('NotificationLatest', 'Latest')}</BsButtonControl>}{nextCursor && <BsButtonControl size="sm" variant="secondary" disabled={loading} onClick={() => changePage(nextCursor)}>{text('NotificationOlder', 'Older')}</BsButtonControl>}</div>}
      {!live && <p className="app-notification-status" role="status">{connectionStatus === 'exhausted' ? text('NotificationRetryExhausted', 'Live reconnect paused. The inbox refreshes periodically.') : text('NotificationLiveDisconnected', 'Live updates are reconnecting.')}</p>}
      <footer className="app-notification-footer">
        <BsButtonControl size="sm" variant="secondary" className="app-notification-text-action" iconRight={<ArrowRight size={13} aria-hidden="true" />} onClick={() => void navigate(MY_NOTIFICATION_IDS.inbox)}>{text('ViewAllNotifications', 'View all notifications')}</BsButtonControl>
        {(summary?.publishingAccess || summary?.delegatedSendingAccess) && <BsButtonControl size="sm" variant="primary" className="app-notification-new" iconLeft={<Plus size={13} aria-hidden="true" />} onClick={() => { const page = summary.publishingAccess ? NOTIFICATION_MANAGEMENT_IDS : MY_NOTIFICATION_IDS; void navigate(page.compose, undefined, page.parent); }}>{text('NotificationNewNotice', 'New notification')}</BsButtonControl>}
      </footer>
    </div>}
  </AppNavbarPopup>;
}
