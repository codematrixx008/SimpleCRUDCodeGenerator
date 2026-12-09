import {
  ActionId,
  bsStandardAction,
  useBsPageActions,
  useBsPageContext,
  useBsPageHeader,
  useBsMessages,
} from 'my-bs-controls';
import { useGetUserQuery } from '../data/user.queries';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { USER_IDS } from '../ids';
export function useUserDetailPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const id = Number(page.recordId);
  const creating = page.recordId === null;
  const valid = page.recordId !== null && Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetUserQuery(id, { skip: !valid });
  useBsPageHeader([
    { tab: t('User', 'User'), value: query.currentData?.displayName ?? t(creating ? 'New' : 'Detail', creating ? 'New' : 'Detail') },
  ]);
  return { ...query, valid, creating };
}

export function useUserBackAction() {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([bsStandardAction(ActionId.BackToList, {
    onClick: () => void navigateWithinWorkspace(USER_IDS.user, USER_IDS.userList),
  })]);
}
