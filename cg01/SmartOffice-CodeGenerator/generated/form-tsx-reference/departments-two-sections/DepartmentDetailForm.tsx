import { DEPARTMENT_FORM_SCHEMA } from "../config/department.schema";
import { BsCheckboxControl, BsDropdownControl, BsFieldScope, BsInputControl, BsSectionForm, useBsMessages } from 'my-bs-controls';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';

export function DepartmentDetailForm({ disabled = false }: { disabled?: boolean } = {}) {
  const t = useBsMessages();
  return (
    <BsFieldScope schema={DEPARTMENT_FORM_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: '12px', alignItems: 'start' }}>
          <BsSectionForm
            title={t("Department", "Department")}
            sectionId={"department-detail"}
            {...getSectionMetadata("department-detail")}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
            style={{ gridRow: '1 / span 3', gridColumn: '1 / span 6', minWidth: 0 }}
          >
            <BsInputControl fieldName={"code"} disabled={disabled} />
            <BsInputControl fieldName={"name"} disabled={disabled} />
            <BsInputControl fieldName={"cityName"} disabled={disabled} />
          </BsSectionForm>
          <BsSectionForm
            title={t("Additional details", "Additional details")}
            sectionId={"department-extra"}
            appSectionId={110202} layoutId={940001}
            collapsible={false}
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
            style={{ gridRow: '1 / span 2', gridColumn: '7 / span 6', minWidth: 0 }}
          >
            <BsDropdownControl fieldName={"category"} disabled={disabled} />
            <BsCheckboxControl fieldName={"isActive"} disabled={disabled} />
          </BsSectionForm>
      </div>
    </BsFieldScope>
  );
}
