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
import { CITY_IDS } from '../ids';
import { CITY_FORM_FIELDS, CITY_FIELD_ADAPTERS } from '../config/city.schema';
import { emptyCity, type CityEntity, type CityFormValues } from '../model/CityModel';
import { useGetCityQuery, useAddCityMutation, useSaveCityMutation } from '../data/city.queries';

export const cityBinding: BsEntityBinding<CityEntity, CityFormValues> = {
  idPrefix: 'city-detail',
  fieldAdapters: CITY_FIELD_ADAPTERS,
  sections: [{ id: 'city-detail', fields: CITY_FORM_FIELDS }],
  getRecordId: (record) => record.id,
  getFields: (record) => ({
    code: record.code,
    name: record.name,
    isActive: record.isActive,
    stateId: record.stateId,
  }),
  withFields: (record, values) => ({ ...record, ...values }),
};

function errorMessage(error: unknown) {
  return failureMessage(error);
}

export function useCityDetailPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const creating = page.recordId === null;
  const id = Number(page.recordId);
  const valid = Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetCityQuery(id, { skip: creating || !valid });
  useBsPageHeader([
    {
      tab: t('City', 'City'),
      value: query.data?.name ?? t(creating ? 'New' : 'Detail', creating ? 'New' : 'Detail'),
    },
  ]);
  return { ...query, creating, valid };
}

export function useCityActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.Save, { disabled: !dirty || saving, onClick: () => void save() }),
    bsStandardAction(ActionId.BackToList, {
      disabled: saving,
      onClick: () => void navigateWithinWorkspace(CITY_IDS.city, CITY_IDS.cityList),
    }),
  ]);
}

export function useCityCreateSession() {
  const page = useBsPageContext();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [create] = useAddCityMutation();
  const feedback = useOperationFeedback();
  const savedId = useRef<number>();
  const form = useBsEntityCreate<CityFormValues, CityEntity>({
    sessionKey: page.scopeKey,
    initial: emptyCity(),
    schema: CITY_FORM_FIELDS,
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
  useCityActions(
    async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(CITY_IDS.city, CITY_IDS.cityDetail, String(savedId.current));
    },
    form.isDirty,
    form.saving,
  );
  return { page, form };
}

export function useCityEditSession(record: CityEntity) {
  const [update] = useSaveCityMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    async persist(next: CityEntity) {
      try {
        const saved = await update({
          id: record.id,
          changes: { ...cityBinding.getFields(next) },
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
