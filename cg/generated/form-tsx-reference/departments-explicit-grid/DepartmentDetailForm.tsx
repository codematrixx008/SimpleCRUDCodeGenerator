import { DEPARTMENT_FORM_SCHEMA } from "../config/department.schema";
import { BsCheckboxControl, BsDropdownControl, BsFieldScope, BsInputControl, BsSectionForm, useBsMessages } from 'my-bs-controls';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';

export function DepartmentDetailForm({ disabled = false }: { disabled?: boolean } = {}) {
  const t = useBsMessages();
  return (
    <BsFieldScope schema={DEPARTMENT_FORM_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: '12px', alignItems: 'start' }}>
          <BsSectionForm
            title={t("Department", "Department")}
            sectionId={"department-detail"}
            {...getSectionMetadata("department-detail")}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
            style={{ gridRow: '2 / span 5', gridColumn: '3 / span 6', minWidth: 0 }}
            bodyStyle={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
          >
            <div style={{ gridRow: '1 / span 2', gridColumn: '1 / span 2', minWidth: 0 }}><BsInputControl fieldName={"code"} disabled={disabled} /></div>
            <div style={{ gridRow: '1 / span 1', gridColumn: '3 / span 2', minWidth: 0 }}><BsInputControl fieldName={"name"} disabled={disabled} /></div>
            <div style={{ gridRow: '2 / span 1', gridColumn: '3 / span 2', minWidth: 0 }}><BsInputControl fieldName={"cityName"} disabled={disabled} /></div>
            <div style={{ gridRow: '3 / span 1', gridColumn: '1 / span 4', minWidth: 0 }}><BsDropdownControl fieldName={"category"} disabled={disabled} /></div>
            <div style={{ gridRow: '4 / span 1', gridColumn: '1 / span 2', minWidth: 0 }}><BsCheckboxControl fieldName={"isActive"} disabled={disabled} /></div>
          </BsSectionForm>
      </div>
    </BsFieldScope>
  );
}
