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
import { SKILL_IDS } from '../ids';
import { SKILL_FORM_FIELDS } from '../config/skill.schema';
import { emptySkill, type SkillEntity, type SkillFormValues } from '../model/SkillModel';
import { useGetSkillQuery, useAddSkillMutation, useSaveSkillMutation } from '../data/skill.queries';

export const skillBinding: BsEntityBinding<SkillEntity, SkillFormValues> = {
  idPrefix: 'skill-detail',
  sections: [{ id: 'skill-detail', fields: SKILL_FORM_FIELDS }],
  getRecordId: (record) => record.id,
  getFields: (record) => ({
    code: record.code,
    name: record.name,
    isActive: record.isActive,
    applicationAreas: record.applicationAreas,
  }),
  withFields: (record, values) => ({ ...record, ...values }),
};

function errorMessage(error: unknown) {
  return failureMessage(error);
}

export function useSkillDetailPage() {
  const page = useBsPageContext();
  const t = useBsMessages();
  const creating = page.recordId === null;
  const id = Number(page.recordId);
  const valid = Number.isInteger(id) && id > 0 && id <= 2147483647;
  const query = useGetSkillQuery(id, { skip: creating || !valid });
  useBsPageHeader([
    {
      tab: t('Skill', 'Skill'),
      value: query.data?.name ?? t(creating ? 'New' : 'Detail', creating ? 'New' : 'Detail'),
    },
  ]);
  return { ...query, creating, valid };
}

export function useSkillActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.Save, { disabled: !dirty || saving, onClick: () => void save() }),
    bsStandardAction(ActionId.BackToList, {
      disabled: saving,
      onClick: () => void navigateWithinWorkspace(SKILL_IDS.skill, SKILL_IDS.skillList),
    }),
  ]);
}

export function useSkillCreateSession() {
  const page = useBsPageContext();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [create] = useAddSkillMutation();
  const feedback = useOperationFeedback();
  const savedId = useRef<number>();
  const form = useBsEntityCreate<SkillFormValues, SkillEntity>({
    sessionKey: page.scopeKey,
    initial: emptySkill(),
    schema: SKILL_FORM_FIELDS,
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
  useSkillActions(
    async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(
          SKILL_IDS.skill,
          SKILL_IDS.skillDetail,
          String(savedId.current),
        );
    },
    form.isDirty,
    form.saving,
  );
  return { page, form };
}

export function useSkillEditSession(record: SkillEntity) {
  const [update] = useSaveSkillMutation();
  const feedback = useOperationFeedback();
  const commit = {
    kind: 'repository' as const,
    async persist(next: SkillEntity) {
      try {
        const saved = await update({
          id: record.id,
          changes: { ...skillBinding.getFields(next) },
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
