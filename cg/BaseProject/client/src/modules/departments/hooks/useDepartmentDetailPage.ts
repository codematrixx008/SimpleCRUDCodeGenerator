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
import { DEPARTMENT_IDS } from '../ids';
import { DEPARTMENT_FORM_FIELDS } from '../config/department.schema';
import {
  emptyDepartment,
  type DepartmentEntity,
  type DepartmentFormValues,
} from '../model/DepartmentModel';
import {
  useGetDepartmentQuery,
  useAddDepartmentMutation,
  useSaveDepartmentMutation,
} from '../data/department.queries';

export const departmentBinding: BsEntityBinding<DepartmentEntity, DepartmentFormValues> = {
  idPrefix: 'department-detail',
  sections: [{ id: 'department-detail', fields: DEPARTMENT_FORM_FIELDS }],
  getRecordId: (record) => record.id,
  getFields: (record) => ({
    code: record.code,
    name: record.name,
    isActive: record.isActive,
    cityName: record.cityName,
    category: record.category,
  }),
  withFields: (record, values) => ({ ...record, ...values }),
};

function errorMessage(error: unknown) {
  return failureMessage(error);
}

export function useDepartmentDetailPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const creating = page.recordId === null;
  const id = Number(page.recordId);
  const valid = Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetDepartmentQuery(id, { skip: creating || !valid });
  useBsPageHeader([
    {
      tab: t('Department', 'Department'),
      value: query.data?.name ?? t(creating ? 'New' : 'Detail', creating ? 'New' : 'Detail'),
    },
  ]);
  return { ...query, creating, valid };
}

export function useDepartmentActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.Save, { disabled: !dirty || saving, onClick: () => void save() }),
    bsStandardAction(ActionId.BackToList, {
      disabled: saving,
      onClick: () =>
        void navigateWithinWorkspace(DEPARTMENT_IDS.department, DEPARTMENT_IDS.departmentList),
    }),
  ]);
}

export function useDepartmentCreateSession() {
  const page = useBsPageContext();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [create] = useAddDepartmentMutation();
  const feedback = useOperationFeedback();
  const savedId = useRef<number>();
  const form = useBsEntityCreate<DepartmentFormValues, DepartmentEntity>({
    sessionKey: page.scopeKey,
    initial: emptyDepartment(),
    schema: DEPARTMENT_FORM_FIELDS,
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
  useDepartmentActions(
    async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(
          DEPARTMENT_IDS.department,
          DEPARTMENT_IDS.departmentDetail,
          String(savedId.current),
        );
    },
    form.isDirty,
    form.saving,
  );
  return { page, form };
}

export function useDepartmentEditSession(record: DepartmentEntity) {
  const [update] = useSaveDepartmentMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    async persist(next: DepartmentEntity) {
      try {
        const saved = await update({
          id: record.id,
          changes: { ...departmentBinding.getFields(next), rowVersion: record.rowVersion },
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
