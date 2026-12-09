import { STATE_FIELD_ADAPTERS } from '../config/state.schema';
import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import { StateDetailForm } from '../form/StateDetailForm';
import {
  stateBinding,
  useStateActions,
  useStateCreateSession,
  useStateDetailPage,
  useStateEditSession,
} from '../hooks/useStateDetailPage';
import type { StateEntity, StateFormValues } from '../model/StateModel';

export default function StateDetail() {
  const t = useBsMessages();
  const detail = useStateDetailPage();
  if (detail.creating) return <CreateState />;
  if (detail.isLoading) return <p role="status">{t('LoadingProgress', 'Loading…')}</p>;
  if (!detail.valid || detail.isError || !detail.data)
    return <p role="alert">{t('RecordNotFoundMessage', 'Record not found.')}</p>;
  return <EditState key={detail.data.id} record={detail.data} />;
}

function CreateState() {
  const session = useStateCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider
        form={session.form.validation}
        fieldAdapters={STATE_FIELD_ADAPTERS}
        idPrefix="state-detail"
        recordKey={session.page.scopeKey}
      >
        <StateDetailForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}

function EditState({ record }: { record: StateEntity }) {
  const session = useStateEditSession(record);
  return (
    <BsModuleDetailPage<StateEntity, StateFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={stateBinding}
      commit={session.commit}
      invalid={session.feedback.invalid}
      failed={session.feedback.failed}
      render={({ form }) => (
        <>
          <StateDetailForm />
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
  useStateActions(save, dirty, saving);
  return null;
}
