import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import { ArrowLeft, Save } from 'lucide-react';
// #region 01 - Imports
import { useRef } from 'react';
import {
  ActionId,
  useBsEntityCreate,
  useBsPageActions,
  useBsPageContext,
  useBsPageHeader,
  useBsPendingPage,
  type DetailsSection,
  type BsEntityBinding,
} from 'my-bs-controls';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { useGetPhoneQuery, useAddPhoneMutation, useSavePhoneMutation } from '../data/phone.queries';
import { PHONE_FORM_FIELDS } from '../config/phone.schema';
import { PHONE_IDS } from '../ids';
import { emptyPhone, phoneToForm } from '../model/PhoneModel';
import type { PhoneEntity, PhoneFormValues, PhonePatchRequest } from '../model/PhoneModel';
// #endregion
const sections: DetailsSection<PhoneFormValues>[] = [
  { id: 'phone-detail', fields: PHONE_FORM_FIELDS },
];
export const phoneBinding: BsEntityBinding<PhoneEntity, PhoneFormValues> = {
  sections,
  idPrefix: 'phone-detail',
  getRecordId: (r) => r.phoneId,
  getFields: phoneToForm,
  withFields: (r, values) => ({ ...r, ...values, employeeId: Number(values.employeeId) }),
};
export function usePhoneDetailPage() {
  const page = useBsPageContext(),
    creating = page.recordId === null,
    id = Number(page.recordId);
  const validId = /^[1-9]\d*$/.test(String(page.recordId)) && id <= 2147483647;
  const query = useGetPhoneQuery(id, { skip: creating || !validId });
  useBsPageHeader([
    { tab: 'Phone', value: creating ? 'New' : (query.data?.fullPhone ?? 'Detail') },
  ]);
  return { creating, validId: creating || validId, ...query };
}
export function usePhoneActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    {
      id: ActionId.Save,
      label: 'Save',
      icon: Save,
      quickOrder: 0,
      disabled: !dirty || saving,
      onClick: () => {
        void save();
      },
    },
    {
      id: ActionId.BackToList,
      label: 'Back to List',
      icon: ArrowLeft,
      quickOrder: 1,
      disabled: saving,
      onClick: () => {
        void navigateWithinWorkspace(PHONE_IDS.phone, PHONE_IDS.phoneList);
      },
    },
  ]);
}
export function usePhoneCreateSession() {
  const page = useBsPageContext(),
    { navigateWithinWorkspace } = useWorkspaceCommands();
  const [create] = useAddPhoneMutation(),
    created = useRef<string | null>(null);
  const feedback = useOperationFeedback();
  const form = useBsEntityCreate<PhoneFormValues, PhoneEntity>({
    sessionKey: page.scopeKey,
    initial: emptyPhone(),
    schema: PHONE_FORM_FIELDS,
    invalid: feedback.invalid,
    failed: feedback.failed,
    commit: {
      kind: 'repository',
      create: async (values) => {
        try {
          const record = await create({
            ...values,
            employeeId: Number(values.employeeId),
          }).unwrap();
          created.current = String(record.phoneId);
          feedback.success();
          return { ok: true, value: record };
        } catch (e) {
          return getCrudSaveFailure(e);
        }
      },
    },
  });
  useBsPendingPage(page.scopeKey, {
    isDirty: () => form.isDirty,
    save: form.save,
    discard: form.discard,
  });
  const saveCreate = async () => {
    const ok = await form.save();
    if (ok && created.current)
      void navigateWithinWorkspace(PHONE_IDS.phone, PHONE_IDS.phoneDetail, created.current);
  };
  usePhoneActions(saveCreate, form.isDirty, form.saving);
  return { page, form };
}
export function usePhoneEditSession(record: PhoneEntity) {
  const [save] = useSavePhoneMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    persist: async (changed: PhoneEntity) => {
      const changes: PhonePatchRequest = {};
      for (const key of ['phoneType', 'fullPhone', 'dial', 'remarks'] as const)
        if (record[key] !== changed[key]) (changes as Record<string, unknown>)[key] = changed[key];
      if (record.employeeId !== changed.employeeId)
        return { ok: false as const, message: 'Employee ownership cannot change' };
      if (!Object.keys(changes).length) return { ok: true as const, value: record };
      try {
        const updated = await save({ id: record.phoneId, changes }).unwrap();
        feedback.success();
        return { ok: true as const, value: updated };
      } catch (e) {
        return getCrudSaveFailure(e);
      }
    },
  };
  return { binding: phoneBinding, commit, feedback };
}
