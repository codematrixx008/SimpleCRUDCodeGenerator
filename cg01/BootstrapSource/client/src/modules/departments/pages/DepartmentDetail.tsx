import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import { DepartmentDetailForm } from '../form/DepartmentDetailForm';
import {
  departmentBinding,
  useDepartmentActions,
  useDepartmentCreateSession,
  useDepartmentDetailPage,
  useDepartmentEditSession,
} from '../hooks/useDepartmentDetailPage';
import type { DepartmentEntity, DepartmentFormValues } from '../model/DepartmentModel';

export default function DepartmentDetail() {
  const t = useBsMessages();
  const detail = useDepartmentDetailPage();
  if (detail.creating) return <CreateDepartment />;
  if (detail.isLoading) return <p role="status">{t('LoadingProgress', 'Loading…')}</p>;
  if (!detail.valid || detail.isError || !detail.data)
    return <p role="alert">{t('RecordNotFoundMessage', 'Record not found.')}</p>;
  return <EditDepartment key={detail.data.id} record={detail.data} />;
}

function CreateDepartment() {
  const session = useDepartmentCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider
        form={session.form.validation}
        idPrefix="department-detail"
        recordKey={session.page.scopeKey}
      >
        <DepartmentDetailForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}

function EditDepartment({ record }: { record: DepartmentEntity }) {
  const session = useDepartmentEditSession(record);
  return (
    <BsModuleDetailPage<DepartmentEntity, DepartmentFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={departmentBinding}
      commit={session.commit}
      invalid={session.feedback.invalid}
      failed={session.feedback.failed}
      render={({ form }) => (
        <>
          <DepartmentDetailForm />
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
  useDepartmentActions(save, dirty, saving);
  return null;
}
