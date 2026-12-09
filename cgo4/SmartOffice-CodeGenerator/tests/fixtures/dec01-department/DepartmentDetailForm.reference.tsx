import { DEPARTMENT_FORM_SCHEMA } from '../config/department.schema';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';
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

export function DepartmentDetailForm({ disabled = false }: { disabled?: boolean } = {}) {
  const t = useBsMessages();
  return (
    <BsFieldScope
      schema={DEPARTMENT_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('Department', 'Department')}
            sectionId="department-detail"
            {...getSectionMetadata('department-detail')}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsInputControl fieldName="code" disabled={disabled} />
            <BsInputControl fieldName="name" disabled={disabled} />
            <BsInputControl fieldName="cityName" disabled={disabled} />
            <BsDropdownControl fieldName="category" disabled={disabled} />
            <BsCheckboxControl fieldName="isActive" disabled={disabled} />
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
