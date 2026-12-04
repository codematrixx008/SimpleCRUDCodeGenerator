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
import { COUNTRY_IDS } from '../ids';
import { COUNTRY_FORM_FIELDS } from '../config/country.schema';
import { emptyCountry, type CountryEntity, type CountryFormValues } from '../model/CountryModel';
import {
  useGetCountryQuery,
  useAddCountryMutation,
  useSaveCountryMutation,
} from '../data/country.queries';

export const countryBinding: BsEntityBinding<CountryEntity, CountryFormValues> = {
  idPrefix: 'country-detail',
  sections: [{ id: 'country-detail', fields: COUNTRY_FORM_FIELDS }],
  getRecordId: (record) => record.id,
  getFields: (record) => ({
    isoCode: record.isoCode,
    name: record.name,
    isActive: record.isActive,
  }),
  withFields: (record, values) => ({ ...record, ...values }),
};

function errorMessage(error: unknown) {
  return failureMessage(error);
}

export function useCountryDetailPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const creating = page.recordId === null;
  const id = Number(page.recordId);
  const valid = Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetCountryQuery(id, { skip: creating || !valid });
  useBsPageHeader([
    {
      tab: t('Country', 'Country'),
      value: query.data?.name ?? t(creating ? 'New' : 'Detail', creating ? 'New' : 'Detail'),
    },
  ]);
  return { ...query, creating, valid };
}

export function useCountryActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.Save, { disabled: !dirty || saving, onClick: () => void save() }),
    bsStandardAction(ActionId.BackToList, {
      disabled: saving,
      onClick: () => void navigateWithinWorkspace(COUNTRY_IDS.country, COUNTRY_IDS.countryList),
    }),
  ]);
}

export function useCountryCreateSession() {
  const page = useBsPageContext();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [create] = useAddCountryMutation();
  const feedback = useOperationFeedback();
  const savedId = useRef<number>();
  const form = useBsEntityCreate<CountryFormValues, CountryEntity>({
    sessionKey: page.scopeKey,
    initial: emptyCountry(),
    schema: COUNTRY_FORM_FIELDS,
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
  useCountryActions(
    async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(
          COUNTRY_IDS.country,
          COUNTRY_IDS.countryDetail,
          String(savedId.current),
        );
    },
    form.isDirty,
    form.saving,
  );
  return { page, form };
}

export function useCountryEditSession(record: CountryEntity) {
  const [update] = useSaveCountryMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    async persist(next: CountryEntity) {
      try {
        const saved = await update({
          id: record.id,
          changes: { ...countryBinding.getFields(next) },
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
