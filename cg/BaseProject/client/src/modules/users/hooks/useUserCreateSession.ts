import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { useRef } from 'react';
import { ActionId, bsStandardAction, useBsEntityCreate, useBsPageActions, useBsPageContext, useBsPendingPage } from 'my-bs-controls';
import { failureMessage } from '../../../framework/data/api/apiFailure';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { USER_CREATE_FIELDS } from '../config/userCreate.schema';
import { useAddUserMutation } from '../data/user.queries';
import { emptyUser, type UserCreateRequest, type UserEntity } from '../model/UserModel';
import { useUserManagementWriteAccess } from './useUserManagementWriteAccess';
import { USER_IDS } from '../ids';

export function useUserCreateSession() {
  const page = useBsPageContext();
  const canWrite = useUserManagementWriteAccess();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [create] = useAddUserMutation();
  const feedback = useOperationFeedback();
  const savedId = useRef<number>();
  const form = useBsEntityCreate<UserCreateRequest, UserEntity>({
    sessionKey: page.scopeKey,
    initial: emptyUser(),
    schema: USER_CREATE_FIELDS,
    invalid: feedback.invalid,
    failed: feedback.failed,
    commit: {
      kind: 'repository',
      create: async (values) => {
        try {
          const saved = await create(values).unwrap();
          savedId.current = saved.id;
          recordCreated(String(saved.id));
          feedback.success();
          return { ok: true, value: saved };
        } catch (error) {
          const text = failureMessage(error);

          return getCrudSaveFailure(error, text);
        }
      },
    },
  });
  useBsPendingPage(page.scopeKey, { isDirty: () => form.isDirty, save: form.save, discard: form.discard });
  useBsPageActions([
    bsStandardAction(ActionId.Save, { disabled: !canWrite || !form.isDirty || form.saving, onClick: async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(USER_IDS.user, USER_IDS.userDetail, String(savedId.current));
    } }),
    bsStandardAction(ActionId.BackToList, { disabled: form.saving, onClick: () => void navigateWithinWorkspace(USER_IDS.user, USER_IDS.userList) }),
  ]);
  return { page, form };
}
