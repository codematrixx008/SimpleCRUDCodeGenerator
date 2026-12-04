import { useBsMessages } from 'my-bs-controls';
import { BsFormProvider, BsModuleDetailPage } from 'my-bs-controls';
import { PhoneDetailForm } from '../form/PhoneDetailForm';
import {
  usePhoneDetailPage,
  usePhoneCreateSession,
  usePhoneEditSession,
  usePhoneActions,
} from '../hooks/usePhoneDetailPage';
import type { PhoneEntity, PhoneFormValues } from '../model/PhoneModel';
/** Detail page owns record loading; all actual controls live in PhoneDetailForm. */
export default function PhoneDetail() {
  const uiText = useBsMessages();
  const detail = usePhoneDetailPage();
  if (detail.creating) return <PhoneCreate />;
  if (!detail.validId)
    return (
      <BsModuleDetailPage>
        <p role="alert">{uiText('InvalidPhoneId', 'Invalid Phone ID.')}</p>
      </BsModuleDetailPage>
    );
  if (detail.isLoading)
    return (
      <BsModuleDetailPage>
        <p>{uiText('LoadingPhone', 'Loading Phone...')}</p>
      </BsModuleDetailPage>
    );
  if (detail.isError || !detail.data)
    return (
      <BsModuleDetailPage>
        <p role="alert">{uiText('PhoneNotFound', 'Phone not found.')}</p>
      </BsModuleDetailPage>
    );
  return <PhoneEdit key={detail.data.phoneId} record={detail.data} />;
}
function PhoneCreate() {
  const { page, form } = usePhoneCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider form={form.validation} idPrefix="phone-detail" recordKey={page.scopeKey}>
        <PhoneDetailForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}
function PhoneEdit({
  record,
}: {
  record: PhoneEntity;
}) {
  const edit = usePhoneEditSession(record);
  return (
    <BsModuleDetailPage<PhoneEntity, PhoneFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={edit.binding}
      commit={edit.commit}
      invalid={edit.feedback.invalid}
      failed={edit.feedback.failed}
      render={({ form }) => (
        <>
          <PhoneDetailForm
            employeeReadOnly
          />
          <PhoneEditActions save={form.save} dirty={form.isDirty} saving={form.isSaving} />

        </>
      )}
    />
  );
}
function PhoneEditActions({
  save,
  dirty,
  saving,
}: {
  save: () => Promise<boolean>;
  dirty: boolean;
  saving: boolean;
}) {
  usePhoneActions(save, dirty, saving);
  return null;
}
