import { CITY_FIELD_ADAPTERS } from '../config/city.schema';
import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import { CityDetailForm } from '../form/CityDetailForm';
import {
  cityBinding,
  useCityActions,
  useCityCreateSession,
  useCityDetailPage,
  useCityEditSession,
} from '../hooks/useCityDetailPage';
import type { CityEntity, CityFormValues } from '../model/CityModel';

export default function CityDetail() {
  const t = useBsMessages();
  const detail = useCityDetailPage();
  if (detail.creating) return <CreateCity />;
  if (detail.isLoading) return <p role="status">{t('LoadingProgress', 'Loading…')}</p>;
  if (!detail.valid || detail.isError || !detail.data)
    return <p role="alert">{t('RecordNotFoundMessage', 'Record not found.')}</p>;
  return <EditCity key={detail.data.id} record={detail.data} />;
}

function CreateCity() {
  const session = useCityCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider
        form={session.form.validation}
        fieldAdapters={CITY_FIELD_ADAPTERS}
        idPrefix="city-detail"
        recordKey={session.page.scopeKey}
      >
        <CityDetailForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}

function EditCity({ record }: { record: CityEntity }) {
  const session = useCityEditSession(record);
  return (
    <BsModuleDetailPage<CityEntity, CityFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={cityBinding}
      commit={session.commit}
      invalid={session.feedback.invalid}
      failed={session.feedback.failed}
      render={({ form }) => (
        <>
          <CityDetailForm />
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
  useCityActions(save, dirty, saving);
  return null;
}
