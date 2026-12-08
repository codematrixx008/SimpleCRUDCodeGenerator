import { BsFormProvider, BsModuleDetailPage, useBsForm, useBsMessages } from 'my-bs-controls';
import { UserCreateForm } from '../form/UserCreateForm';
import { useUserCreateSession } from '../hooks/useUserCreateSession';
import { UserDetailForm } from '../form/UserDetailForm';
import { useUserBackAction, useUserDetailPage } from '../hooks/useUserDetailPage';
import { USER_FORM_FIELDS } from '../config/user.schema';
import type { UserEntity } from '../model/UserModel';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
export default function UserDetail() {
  const t = useBsMessages();
  const detail = useUserDetailPage();
  if (detail.creating) return <CreateUser />;
  if (detail.isLoading) return <p role="status">{t('LoadingProgress', 'Loading…')}</p>;
  if (detail.isError)
    return <ApiErrorState error={detail.error} retry={() => void detail.refetch()} />;
  if (!detail.valid || !detail.data)
    return <p role="alert">{t('RecordNotFoundMessage', 'Record not found.')}</p>;
  return <ReadUser key={detail.data.id} record={detail.data} />;
}
function CreateUser() {
  const session = useUserCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider form={session.form.validation} idPrefix="user-create" recordKey={session.page.scopeKey}>
        <UserCreateForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}

function ReadUser({ record }: { record: UserEntity }) {
  useUserBackAction();
  const form = useBsForm({ values: record, fields: USER_FORM_FIELDS, recordKey: record.id });
  return (
    <BsModuleDetailPage>
      <BsFormProvider form={form} idPrefix="user-detail" recordKey={String(record.id)}>
        <UserDetailForm />
      </BsFormProvider>
    </BsModuleDetailPage>
  );
}
