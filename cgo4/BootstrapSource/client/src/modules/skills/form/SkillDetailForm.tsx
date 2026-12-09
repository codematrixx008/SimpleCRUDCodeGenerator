import { SKILL_FORM_SCHEMA } from '../config/skill.schema';
import {
  BsCheckboxControl,
  BsDropdownControl,
  BsInputControl,
  BsFieldScope,
  BsSectionForm,
  BsPageColumns,
  BsPageColumn,
  useBsMessages,
} from 'my-bs-controls';

export function SkillDetailForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope
      schema={SKILL_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('Skill', 'Skill')}
            sectionId="skill-detail"
            appSectionId={160201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsInputControl fieldName="code" />
                <BsInputControl fieldName="name" />
                <BsDropdownControl fieldName="applicationAreas" />
                <BsCheckboxControl fieldName="isActive" />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
