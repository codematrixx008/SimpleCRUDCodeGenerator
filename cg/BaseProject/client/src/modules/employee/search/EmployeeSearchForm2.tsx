import { BsDateInputControl, BsDropdownControl, BsEntityLookupControl, BsFieldScope, BsFormProvider, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';
import type { CustomSearchFormProps } from '../../../framework/search/custom/customSearch.types';
import { EMPLOYEE_SEARCH_FORM2_SCHEMA } from './employeeSearchForm2.config';

export default function EmployeeSearchForm2({ value, onChange, disabled, errors }: CustomSearchFormProps) {
  const t = useBsMessages();
  return (
    <BsFormProvider idPrefix="employee-search-2" values={value} errors={errors}
      onFieldChange={(field, next) => onChange({ ...value, [field]: String(next ?? '') })}>
      <BsFieldScope schema={EMPLOYEE_SEARCH_FORM2_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
        <BsPageColumns layout="grid">
          <BsPageColumn xl={6}>
            <BsSectionForm title={t('EmployeeDetails', 'Employee Details')} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
              <BsDateInputControl fieldName="birthDateFrom" disabled={disabled} />
              <BsDateInputControl fieldName="birthDateTo" disabled={disabled} />
            </BsSectionForm>
          </BsPageColumn>
          <BsPageColumn xl={6}>
            <BsSectionForm title={t('EmploymentInformation', 'Employment Information')} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
              <BsDropdownControl fieldName="active" disabled={disabled} placeholder={t('All', 'All')} clearable
                options={[{ value: 'true', label: t('Yes', 'Yes') }, { value: 'false', label: t('No', 'No') }]} />
              <BsEntityLookupControl fieldName="departmentId" disabled={disabled} allowCreate={false} allowEdit={false} allowManage={false} />
              <BsDropdownControl fieldName="statusChoiceId" disabled={disabled} clearable />
            </BsSectionForm>
          </BsPageColumn>
        </BsPageColumns>
      </BsFieldScope>
    </BsFormProvider>
  );
}
