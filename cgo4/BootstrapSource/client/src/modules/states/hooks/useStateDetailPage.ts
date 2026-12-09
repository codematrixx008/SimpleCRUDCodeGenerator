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
import { STATE_IDS } from '../ids';
import { STATE_FORM_FIELDS, STATE_FIELD_ADAPTERS } from '../config/state.schema';
import { emptyState, type StateEntity, type StateFormValues } from '../model/StateModel';
import { useGetStateQuery, useAddStateMutation, useSaveStateMutation } from '../data/state.queries';

export const stateBinding: BsEntityBinding<StateEntity, StateFormValues> = {
  idPrefix: 'state-detail',
  fieldAdapters: STATE_FIELD_ADAPTERS,
  sections: [{ id: 'state-detail', fields: STATE_FORM_FIELDS }],
  getRecordId: (record) => record.id,
  getFields: (record) => ({
    code: record.code,
    name: record.name,
    isActive: record.isActive,
    countryId: record.countryId,
  }),
  withFields: (record, values) => ({ ...record, ...values }),
};

function errorMessage(error: unknown) {
  return failureMessage(error);
}

export function useStateDetailPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const creating = page.recordId === null;
  const id = Number(page.recordId);
  const valid = Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetStateQuery(id, { skip: creating || !valid });
  useBsPageHeader([
    {
      tab: t('State', 'State'),
      value: query.data?.name ?? t(creating ? 'New' : 'Detail', creating ? 'New' : 'Detail'),
    },
  ]);
  return { ...query, creating, valid };
}

export function useStateActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.Save, { disabled: !dirty || saving, onClick: () => void save() }),
    bsStandardAction(ActionId.BackToList, {
      disabled: saving,
      onClick: () => void navigateWithinWorkspace(STATE_IDS.state, STATE_IDS.stateList),
    }),
  ]);
}

export function useStateCreateSession() {
  const page = useBsPageContext();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [create] = useAddStateMutation();
  const feedback = useOperationFeedback();
  const savedId = useRef<number>();
  const form = useBsEntityCreate<StateFormValues, StateEntity>({
    sessionKey: page.scopeKey,
    initial: emptyState(),
    schema: STATE_FORM_FIELDS,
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
  useStateActions(
    async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(
          STATE_IDS.state,
          STATE_IDS.stateDetail,
          String(savedId.current),
        );
    },
    form.isDirty,
    form.saving,
  );
  return { page, form };
}

export function useStateEditSession(record: StateEntity) {
  const [update] = useSaveStateMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    async persist(next: StateEntity) {
      try {
        const saved = await update({
          id: record.id,
          changes: { ...stateBinding.getFields(next) },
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
