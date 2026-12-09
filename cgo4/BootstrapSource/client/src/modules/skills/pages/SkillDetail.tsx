import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import { SkillDetailForm } from '../form/SkillDetailForm';
import {
  skillBinding,
  useSkillActions,
  useSkillCreateSession,
  useSkillDetailPage,
  useSkillEditSession,
} from '../hooks/useSkillDetailPage';
import type { SkillEntity, SkillFormValues } from '../model/SkillModel';

export default function SkillDetail() {
  const t = useBsMessages();
  const detail = useSkillDetailPage();
  if (detail.creating) return <CreateSkill />;
  if (detail.isLoading) return <p role="status">{t('LoadingProgress', 'Loading…')}</p>;
  if (!detail.valid || detail.isError || !detail.data)
    return <p role="alert">{t('RecordNotFoundMessage', 'Record not found.')}</p>;
  return <EditSkill key={detail.data.id} record={detail.data} />;
}

function CreateSkill() {
  const session = useSkillCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider
        form={session.form.validation}
        idPrefix="skill-detail"
        recordKey={session.page.scopeKey}
      >
        <SkillDetailForm />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}

function EditSkill({ record }: { record: SkillEntity }) {
  const session = useSkillEditSession(record);
  return (
    <BsModuleDetailPage<SkillEntity, SkillFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={skillBinding}
      commit={session.commit}
      invalid={session.feedback.invalid}
      failed={session.feedback.failed}
      render={({ form }) => (
        <>
          <SkillDetailForm />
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
  useSkillActions(save, dirty, saving);
  return null;
}
