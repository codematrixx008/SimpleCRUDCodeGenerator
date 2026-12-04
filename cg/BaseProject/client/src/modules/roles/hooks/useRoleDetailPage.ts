import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { failureMessage } from '../../../framework/data/api/apiFailure';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import { useRef } from 'react';
import {
  ActionId,
  bsStandardAction,
  useBsEntityCreate,
  useBsMessages,
  useBsPageActions,
  useBsPageContext,
  useBsPageHeader,
  useBsPendingPage,
  type BsEntityBinding,
} from 'my-bs-controls';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { ROLE_IDS } from '../ids';
import { ROLE_FORM_FIELDS } from '../config/role.schema';
import { emptyRole, type RoleEntity, type RoleFormValues } from '../model/RoleModel';
import { useGetRoleQuery, useAddRoleMutation, useSaveRoleMutation } from '../data/role.queries';

export const roleBinding: BsEntityBinding<RoleEntity, RoleFormValues> = {
  idPrefix: 'role-detail',
  sections: [{ id: 'role-detail', fields: ROLE_FORM_FIELDS }],
  getRecordId: (record) => record.id,
  getFields: (record) => ({
    code: record.code,
    name: record.name,
    isActive: record.isActive,
    description: record.description,
  }),
  withFields: (record, values) => ({ ...record, ...values }),
};

function errorMessage(error: unknown) {
  return failureMessage(error);
}

export function useRoleDetailPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const creating = page.recordId === null;
  const id = Number(page.recordId);
  const valid = Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetRoleQuery(id, { skip: creating || !valid });
  useBsPageHeader([
    {
      tab: t('Role', 'Role'),
      value: query.data?.name ?? t(creating ? 'New' : 'Detail', creating ? 'New' : 'Detail'),
    },
  ]);
  return { ...query, creating, valid };
}

export function useRoleActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.Save, { disabled: !dirty || saving, onClick: () => void save() }),
    bsStandardAction(ActionId.BackToList, {
      disabled: saving,
      onClick: () => void navigateWithinWorkspace(ROLE_IDS.role, ROLE_IDS.roleList),
    }),
  ]);
}

export function useRoleCreateSession() {
  const page = useBsPageContext();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [create] = useAddRoleMutation();
  const feedback = useOperationFeedback();
  const savedId = useRef<number>();
  const form = useBsEntityCreate<RoleFormValues, RoleEntity>({
    sessionKey: page.scopeKey,
    initial: emptyRole(),
    schema: ROLE_FORM_FIELDS,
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
          const message = errorMessage(error);

          return getCrudSaveFailure(error, message);
        }
      },
    },
  });
  useBsPendingPage(page.scopeKey, {
    isDirty: () => form.isDirty,
    save: form.save,
    discard: form.discard,
  });
  useRoleActions(
    async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(ROLE_IDS.role, ROLE_IDS.roleDetail, String(savedId.current));
    },
    form.isDirty,
    form.saving,
  );
  return { page, form };
}

export function useRoleEditSession(record: RoleEntity) {
  const [update] = useSaveRoleMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    async persist(next: RoleEntity) {
      try {
        const saved = await update({
          id: record.id,
          changes: { ...roleBinding.getFields(next), rowVersion: record.rowVersion },
        }).unwrap();
        feedback.success();
        return { ok: true as const, value: saved };
      } catch (error) {
        const message = errorMessage(error);

        return getCrudSaveFailure(error, message);
      }
    },
  };
  return { commit, feedback };
}
