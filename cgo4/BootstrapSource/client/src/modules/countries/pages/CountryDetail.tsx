import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import { CountryDetailForm } from '../form/CountryDetailForm';
import {
  countryBinding,
  useCountryActions,
  useCountryCreateSession,
  useCountryDetailPage,
  useCountryEditSession,
} from '../hooks/useCountryDetailPage';
import type { CountryEntity, CountryFormValues } from '../model/CountryModel';

export default function CountryDetail() {
  const t = useBsMessages();
  const detail = useCountryDetailPage();
  if (detail.creating) return <CreateCountry />;
  if (detail.isLoading) return <p role="status">{t('LoadingProgress', 'Loading…')}</p>;
  if (!detail.valid || detail.isError || !detail.data)
    return <p role="alert">{t('RecordNotFoundMessage', 'Record not found.')}</p>;
  return <EditCountry key={detail.data.id} record={detail.data} />;
}

function CreateCountry() {
  const session = useCountryCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider
        form={session.form.validation}
        idPrefix="country-detail"
        recordKey={session.page.scopeKey}
      >
        <CountryDetailForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}

function EditCountry({ record }: { record: CountryEntity }) {
  const session = useCountryEditSession(record);
  return (
    <BsModuleDetailPage<CountryEntity, CountryFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={countryBinding}
      commit={session.commit}
      invalid={session.feedback.invalid}
      failed={session.feedback.failed}
      render={({ form }) => (
        <>
          <CountryDetailForm />
          <EditActions save={form.save} dirty={form.isDirty} saving={form.isSaving} />

        </>
      )}
    />
  );
}

function EditActions({
  save,
  dirty,
  saving,
}: {
  save: () => Promise<boolean>;
  dirty: boolean;
  saving: boolean;
}) {
  useCountryActions(save, dirty, saving);
  return null;
}
