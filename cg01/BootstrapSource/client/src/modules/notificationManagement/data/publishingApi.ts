import { getNotificationAccountData, notificationRequest } from '../../../app/notifications/notificationApi';
import { getAccountUserId } from '../../../framework/userContext/accountSession';

const base = '/notifications/publishing';
export interface AudienceAccount { userId: number; userCode: string; displayName: string; isAdministrator: boolean }
export interface AudienceRequest { userIds: number[]; departmentIds: number[]; roleIds: number[]; managerEmployeeIds: number[]; allActive: boolean }
export interface PublishedNotice { id: string; subject: string | null; customMessage: string | null; category: string | null; severity: string; lockMode: string; lockModule?: string | null; senderUserId: number | null; createdUtc: string; startsUtc: string; expiresUtc: string | null; policyVersion: string; maxPostpones: number; allow15: boolean; allow60: boolean }
export interface RecipientProgress { userId: number; userCode: string; displayName: string; readUtc: string | null; resolvedUtc: string | null; closedUtc: string | null; expiredUtc: string | null; postponedUntilUtc: string | null; postponeCount: number; state: string }
export interface PublishRequest { eventId: string; template: string; severity: string; allActive: false; userIds: number[]; startsUtc: string | null; expiresUtc: string | null; lockMode: string; subject: string; customMessage: string; category: string | null; expectedPolicyVersion?: string; lockModule?: string }
async function write<T extends {viewerUserId: number}>(path: string, body: unknown, signal: AbortSignal) {
  const result = await notificationRequest<T>(path, 'POST', body, signal);
  if (result.viewerUserId !== getAccountUserId()) throw new DOMException('Session changed', 'AbortError');
  return result;
}
export const publishDelegatedNotice = (body: PublishRequest, signal: AbortSignal) => write<{ viewerUserId: number; id: string }>(`${base}/delegated`, body, signal);
export const getSentRecipientProgress = (id: string, after: number, signal: AbortSignal) => getNotificationAccountData<{ viewerUserId: number; items: RecipientProgress[] }>(`${base}/sent/${encodeURIComponent(id)}/recipients?afterUserId=${after}`, signal);
export const previewAudience = (body: AudienceRequest, signal: AbortSignal) => write<{ viewerUserId: number; accounts: AudienceAccount[] }>(`${base}/preview`, body, signal);
export const publishNotice = (body: PublishRequest, signal: AbortSignal) => write<{ viewerUserId: number; id: string }>(base, body, signal);
export const getPublishedNotice = (id: string, sent: boolean, signal: AbortSignal) => getNotificationAccountData<{ viewerUserId: number; item: PublishedNotice }>(`${base}/${sent ? 'sent/' : ''}${encodeURIComponent(id)}`, signal);
export const getRecipientProgress = (id: string, after: number, signal: AbortSignal) => getNotificationAccountData<{ viewerUserId: number; items: RecipientProgress[] }>(`${base}/${encodeURIComponent(id)}/recipients?afterUserId=${after}`, signal);
export interface WorkspacePolicy { policyVersion: string; severity: string; lockMode: string; priority: number; maxPostpones: number; allow15: boolean; allow60: boolean }
export const getWorkspacePolicies = (signal: AbortSignal) => getNotificationAccountData<{ viewerUserId: number; items: WorkspacePolicy[]; moduleScopes: string[]; businessSelectors: string[] }>(`${base}/policies`, signal);
export const saveWorkspacePolicy = (item: WorkspacePolicy, signal: AbortSignal) => write<{ viewerUserId: number; item: WorkspacePolicy }>(`${base}/policies`, item, signal);
export interface NoticeDraftContent {
  subject: string; message: string; category: string; severity: string; starts: string; expires: string;
  userIds: string; departmentIds: string; roleIds: string; managerIds: string; allActive: boolean;
  selected: number[]; lockModule?: string; attempt?: { key: string; eventId: string };
}
export interface NoticeDraft { content: NoticeDraftContent; revision: string }
export interface AdminActivity { id: string; userId: number; userCode: string; actionName: string; occurredUtc: string; note: string | null; actorUserId: number | null }
export interface NoticeDraftSummary { revision: string; subject: string | null; updatedUtc: string }
export const listDrafts = (signal: AbortSignal) => getNotificationAccountData<{ viewerUserId: number; items: NoticeDraftSummary[] }>(`${base}/drafts`, signal);
export const getDraft = (signal: AbortSignal, revision?: string) => getNotificationAccountData<{ viewerUserId: number; draft: NoticeDraft | null }>(`${base}/draft${revision ? `?revision=${encodeURIComponent(revision)}` : ''}`, signal);
export const saveDraft = (content: NoticeDraftContent, revision: string | null, signal: AbortSignal) => write<{ viewerUserId: number; revision: string }>(`${base}/draft`, { content, revision }, signal);
export const discardDraft = (revision: string, signal: AbortSignal) => write<{ viewerUserId: number }>(`${base}/draft/discard`, { revision }, signal);
export const getAdminActivity = (id: string, before: string | undefined, signal: AbortSignal) => getNotificationAccountData<{ viewerUserId: number; items: AdminActivity[] }>(`${base}/${encodeURIComponent(id)}/activity${before ? `?before=${encodeURIComponent(before)}` : ''}`, signal);
export const remindRecipient = (id: string, userId: number, signal: AbortSignal) => write<{ viewerUserId: number }>(`${base}/${encodeURIComponent(id)}/recipients/${userId}/remind`, {}, signal);
export const releaseRecipient = (id: string, userId: number, reason: string, signal: AbortSignal) => notificationRequest<void>(`${base}/${encodeURIComponent(id)}/recipients/${userId}/release`, 'POST', { reason }, signal);

export const withdrawNotice = (id: string, reason: string, signal: AbortSignal) => write<{ viewerUserId: number; affected: number }>(`${base}/${encodeURIComponent(id)}/withdraw`, { reason }, signal);
