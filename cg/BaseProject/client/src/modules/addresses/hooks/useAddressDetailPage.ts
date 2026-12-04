import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import { ArrowLeft, Save } from 'lucide-react';
// #region 01 - Imports
import { useEffect, useRef, useState } from 'react';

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
import { EntityTypeService } from '../../../framework/entities/entityType.service';
import type {
  EntityTypeEntity,
  EntityOwnerChoice,
} from '../../../framework/entities/EntityTypeModel';
import {
  useGetAddressQuery,
  useAddAddressMutation,
  useSaveAddressMutation,
} from '../data/address.queries';
import { ADDRESS_FORM_FIELDS } from '../config/address.schema';
import { ADDRESS_IDS } from '../ids';
import { emptyAddress, addressToForm, formToAddress } from '../model/AddressModel';
import type { AddressEntity, AddressFormValues, AddressPatchRequest } from '../model/AddressModel';
// #endregion
const sections: DetailsSection<AddressFormValues>[] = [
  { id: 'address-detail', fields: ADDRESS_FORM_FIELDS },
];
export const addressBinding: BsEntityBinding<AddressEntity, AddressFormValues> = {
  sections,
  idPrefix: 'address-detail',
  getRecordId: (r) => r.addressId,
  getFields: addressToForm,
  withFields: (record, values) => ({ ...record, ...formToAddress(values) }),
};
/** Load master types and owner options from the selected related records backend. */
export function useAddressChoices(typeId: string) {
  const [types, setTypes] = useState<EntityTypeEntity[]>([]);
  const [ownerResult, setOwnerResult] = useState<{ typeId: string; rows: EntityOwnerChoice[] } | null>(null);
  const [typeError, setTypeError] = useState('');
  const [ownerError, setOwnerError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void EntityTypeService.list(controller.signal)
      .then(rows => { if (!controller.signal.aborted) setTypes(rows); })
      .catch((e) => {
        if (!controller.signal.aborted) setTypeError(String(e));
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setOwnerResult(null);
    setOwnerError('');
    const id = Number(typeId),
      item = types.find((t) => t.entityTypeId === id && t.isActive);
    if (item)
      void EntityTypeService.owners(id, controller.signal)
        .then(rows => { if (!controller.signal.aborted) setOwnerResult({ typeId, rows }); })
        .catch((e) => {
          if (!controller.signal.aborted) setOwnerError(String(e));
        });
    return () => controller.abort();
  }, [typeId, types]);
  return {
    typeOptions: types
      .filter((t) => t.isActive)
      .map((t) => ({ value: String(t.entityTypeId), label: t.entityTypeName })),
    ownerOptions: ownerResult?.typeId === typeId ? ownerResult.rows : [],
    error: typeError || ownerError,
  };
}
export function useAddressDetailPage() {
  const page = useBsPageContext(),
    creating = page.recordId === null,
    id = Number(page.recordId);
  const validId = /^[1-9]\d*$/.test(String(page.recordId)) && id <= 2147483647;
  const query = useGetAddressQuery(id, { skip: creating || !validId });
  useBsPageHeader([
    {
      tab: 'Address',
      value: creating ? 'New' : (query.data?.completeAddress?.split('\n')[0] ?? 'Detail'),
    },
  ]);
  return { creating, validId: creating || validId, ...query };
}
export function useAddressActions(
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
        void navigateWithinWorkspace(ADDRESS_IDS.address, ADDRESS_IDS.addressList);
      },
    },
  ]);
}
export function useAddressCreateSession() {
  const page = useBsPageContext(),
    { navigateWithinWorkspace } = useWorkspaceCommands();
  const [create] = useAddAddressMutation(),
    created = useRef<string | null>(null);
  const feedback = useOperationFeedback();
  const form = useBsEntityCreate<AddressFormValues, AddressEntity>({
    sessionKey: page.scopeKey,
    initial: emptyAddress(),
    schema: ADDRESS_FORM_FIELDS,
    invalid: feedback.invalid,
    failed: feedback.failed,
    commit: {
      kind: 'repository',
      create: async (values) => {
        try {
          const record = await create(formToAddress(values)).unwrap();
          created.current = String(record.addressId);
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
      void navigateWithinWorkspace(ADDRESS_IDS.address, ADDRESS_IDS.addressDetail, created.current);
  };
  useAddressActions(saveCreate, form.isDirty, form.saving);
  return { page, form };
}
export function useAddressEditSession(record: AddressEntity) {
  const [save] = useSaveAddressMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    persist: async (changed: AddressEntity) => {
      if (record.entityTypeId !== changed.entityTypeId || record.entityId !== changed.entityId)
        return { ok: false as const, message: 'Address owner cannot change' };
      const changes: AddressPatchRequest = {};
      for (const key of ['addressType', 'completeAddress', 'map'] as const)
        if (record[key] !== changed[key]) (changes as Record<string, unknown>)[key] = changed[key];
      if (!Object.keys(changes).length) return { ok: true as const, value: record };
      try {
        const updated = await save({ id: record.addressId, changes }).unwrap();
        feedback.success();
        return { ok: true as const, value: updated };
      } catch (e) {
        return getCrudSaveFailure(e);
      }
    },
  };
  return { binding: addressBinding, commit, feedback };
}
