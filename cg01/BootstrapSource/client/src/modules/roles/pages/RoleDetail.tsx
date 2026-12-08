import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import { RoleDetailForm } from '../form/RoleDetailForm';
import {
  roleBinding,
  useRoleActions,
  useRoleCreateSession,
  useRoleDetailPage,
  useRoleEditSession,
} from '../hooks/useRoleDetailPage';
import type { RoleEntity, RoleFormValues } from '../model/RoleModel';

export default function RoleDetail() {
  const t = useBsMessages();
  const detail = useRoleDetailPage();
  if (detail.creating) return <CreateRole />;
  if (detail.isLoading) return <p role="status">{t('LoadingProgress', 'Loading…')}</p>;
  if (!detail.valid || detail.isError || !detail.data)
    return <p role="alert">{t('RecordNotFoundMessage', 'Record not found.')}</p>;
  return <EditRole key={detail.data.id} record={detail.data} />;
}

function CreateRole() {
  const session = useRoleCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider
        form={session.form.validation}
        idPrefix="role-detail"
        recordKey={session.page.scopeKey}
      >
        <RoleDetailForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}

function EditRole({ record }: { record: RoleEntity }) {
  const session = useRoleEditSession(record);
  return (
    <BsModuleDetailPage<RoleEntity, RoleFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={roleBinding}
      commit={session.commit}
      invalid={session.feedback.invalid}
      failed={session.feedback.failed}
      render={({ form }) => (
        <>
          <RoleDetailForm />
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
  useRoleActions(save, dirty, saving);
  return null;
}
