import { apiRequest, ApiRequestError } from '../../framework/data/api/crudApi';
import { getAccountSessionRevision, getAccountUserId, SESSION_EXPIRED_EVENT } from '../../framework/userContext/accountSession';

export type NotificationBucket = 'inbox' | 'needs-action' | 'postponed' | 'history';
export type NotificationAction = 'Read' | 'Seen' | 'Click' | 'Acknowledge' | 'Close' | 'Postpone';

export interface NotificationItem {
  id: string;
  viewerUserId: number;
  policyVersion: string;
  messageVersion: number;
  lockMode?: string;
  lockModule?: string | null;
  subject?: string | null;
  customMessage?: string | null;
  category?: string | null;
  senderUserId?: number | null;
  postponeOptions: number[];
  eventType: string;
  messageKey: string;
  panelKey: string;
  severity: string;
  relatedEntityTypeId: number | null;
  relatedEntityId: string | null;
  relatedEntityName: string | null;
  isMandatory: boolean;
  createdUtc: string;
  startsUtc: string;
  expiresUtc: string | null;
  readUtc: string | null;
  postponedUntilUtc: string | null;
  postponeCount: number;
  state: string;
  version: string;
}

export interface NotificationSummary {
  unread: number;
  viewerUserId: number;
  operatorAccess: boolean;
  publishingAccess?: boolean;
  delegatedSendingAccess?: boolean;
  maxId: string;
  snapshotUtc: string;
}

interface NotificationPage {
  items: NotificationItem[];
  viewerUserId: number;
  total: number;
  nextCursor: string | null;
}

export async function notificationRequest<T>(path: string, method: string, body: unknown, signal: AbortSignal) {
  const user = getAccountUserId();
  const revision = getAccountSessionRevision();
  try {
    const result = await apiRequest<T>(path, method, body, { signal, headers: { 'X-Notification-Account': String(user) } });
    if (signal.aborted || user !== getAccountUserId() || revision !== getAccountSessionRevision())
      throw new DOMException('The notification session changed.', 'AbortError');
    return result;
  } catch (error) {
    if (!signal.aborted && user === getAccountUserId() && revision === getAccountSessionRevision()
        && error instanceof ApiRequestError && error.code === 'NOTIFICATION_ACCOUNT_CHANGED')
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw error;
  }
}

export async function getNotificationAccountData<T extends { viewerUserId: number }>(path: string, signal: AbortSignal) {
  const user = getAccountUserId();
  const revision = getAccountSessionRevision();
  const result = await notificationRequest<T>(path, 'GET', undefined, signal);
  if (signal.aborted || user !== getAccountUserId() || revision !== getAccountSessionRevision())
    throw new DOMException('The notification session changed.', 'AbortError');
  if (result.viewerUserId !== user) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw new DOMException('The notification account changed.', 'AbortError');
  }
  return result;
}

export function getNotificationSummary(signal: AbortSignal) {
  return getNotificationAccountData<NotificationSummary>('/notifications/summary', signal);
}

export function getNotificationRestriction(signal: AbortSignal) {
  return getNotificationAccountData<{ item: NotificationItem | null; enabled: boolean; viewerUserId: number }>('/notifications/restriction', signal);
}

export function getNotificationDetail(id: string, signal: AbortSignal) {
  return getNotificationAccountData<NotificationItem>(`/notifications/${encodeURIComponent(id)}`, signal);
}

export interface NotificationHistoryEntry {
  actionName: string;
  occurredUtc: string;
  postponeMinutes: number | null;
  note: string | null;
  actorUserId?: number | null;
}

export function getNotificationHistory(id: string, signal: AbortSignal) {
  return getNotificationAccountData<{ entries: NotificationHistoryEntry[]; viewerUserId: number }>(
    `/notifications/${encodeURIComponent(id)}/history`, signal);
}

export function getNotificationPage(bucket: NotificationBucket, signal: AbortSignal, before?: string, unread = false) {
  const query = new URLSearchParams({ bucket, unread: String(unread) });
  if (before) query.set('before', before);
  return getNotificationAccountData<NotificationPage>(`/notifications?${query}`, signal);
}

export function verifyNotificationTarget(eventId: string, signal: AbortSignal) {
  return getNotificationAccountData<{ viewerUserId: number }>(`/notifications/target/${encodeURIComponent(eventId)}`, signal);
}

export function applyNotificationAction(item: NotificationItem, action: NotificationAction, operationId: string, minutes?: number, note?: string) {
  return notificationRequest<void>(`/notifications/${encodeURIComponent(item.id)}/actions`, 'POST', {
    version: item.version, action, operationId, minutes, note,
  }, AbortSignal.timeout(15_000));
}

export function markSnapshotRead(summary: NotificationSummary) {
  return notificationRequest<void>('/notifications/read-all', 'POST', {
    maxId: summary.maxId, cutoff: summary.snapshotUtc,
  }, AbortSignal.timeout(15_000));
}
