import { SKILL_FORM_SCHEMA } from "../config/skill.schema";
import { BsCheckboxControl, BsDropdownControl, BsFieldScope, BsInputControl, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';

export function SkillDetailForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope schema={SKILL_FORM_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t("Skill", "Skill")}
            sectionId={"skill-detail"}
            {...getSectionMetadata("skill-detail")}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsInputControl fieldName={"code"} />
            <BsInputControl fieldName={"name"} />
            <BsDropdownControl fieldName={"applicationAreas"} />
            <BsCheckboxControl fieldName={"isActive"} />
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
