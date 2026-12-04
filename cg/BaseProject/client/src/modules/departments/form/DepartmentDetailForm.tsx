import { DEPARTMENT_FORM_SCHEMA } from '../config/department.schema';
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
            appSectionId={110201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsInputControl fieldName="code" disabled={disabled} />
                <BsInputControl fieldName="name" disabled={disabled} />
                <BsInputControl fieldName="cityName" disabled={disabled} />
                <BsDropdownControl fieldName="category" disabled={disabled} />
                <BsCheckboxControl fieldName="isActive" disabled={disabled} />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
