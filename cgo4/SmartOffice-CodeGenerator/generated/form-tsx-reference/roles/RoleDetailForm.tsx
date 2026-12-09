import { ROLE_FORM_SCHEMA } from "../config/role.schema";
import { BsCheckboxControl, BsFieldScope, BsInputControl, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';

export function RoleDetailForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope schema={ROLE_FORM_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t("Role", "Role")}
            sectionId={"role-detail"}
            {...getSectionMetadata("role-detail")}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsInputControl fieldName={"code"} />
            <BsInputControl fieldName={"name"} />
            <BsInputControl fieldName={"description"} />
            <BsCheckboxControl fieldName={"isActive"} />
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
