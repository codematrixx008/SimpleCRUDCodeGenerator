import type { BsLookupQueryDefinition } from 'my-bs-controls';
import { getNotificationAccountData } from '../../../app/notifications/notificationApi';

type Option = { id: number; text: string };
function definition(kind: string, delegated = false): BsLookupQueryDefinition {
  async function load(query: URLSearchParams, signal: AbortSignal) {
    query.set('delegated', String(delegated));
    return getNotificationAccountData<{ viewerUserId: number; items: Option[]; totalCount: number }>(
      `/notifications/publishing/options/${kind}?${query}`, signal);
  }
  return { querySource: {
    mode: 'server',
    search: async ({ text, page, pageSize, signal }) => {
      const result = await load(new URLSearchParams({ search: text, page: String(page), pageSize: String(pageSize) }), signal);
      return { items: result.items, totalCount: result.totalCount };
    },
    resolveById: async (id, signal) => (await load(new URLSearchParams({ resolveId: String(id) }), signal)).items[0] ?? null,
  } };
}
export const notificationAudienceLookups = {
  noticeUser: definition('users'), noticeDepartment: definition('departments'),
  noticeRole: definition('roles'), noticeManager: definition('managers'),
  delegatedNoticeUser: definition('users', true),
};
