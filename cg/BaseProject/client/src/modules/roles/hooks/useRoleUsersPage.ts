import { useBsMessages, useBsPageContext, useBsPageHeader } from 'my-bs-controls';
import { useGetRoleQuery } from '../data/role.queries';
export function useRoleUsersPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const id = Number(page.recordId);
  const valid = page.recordId !== null && Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetRoleQuery(id, { skip: !valid });
  useBsPageHeader([
    { tab: t('Role', 'Role'), value: query.currentData?.name ?? t('Users', 'Users') },
  ]);
  return query;
}
