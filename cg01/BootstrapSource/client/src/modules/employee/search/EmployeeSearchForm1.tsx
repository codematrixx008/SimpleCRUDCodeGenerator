import { BsFieldScope, BsFormProvider, BsInputControl, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';
import type { CustomSearchFormProps } from '../../../framework/search/custom/customSearch.types';
import { EMPLOYEE_SEARCH_FORM1_SCHEMA } from './employeeSearchForm1.config';

export default function EmployeeSearchForm1({ value, onChange, disabled, errors }: CustomSearchFormProps) {
  const t = useBsMessages();
  return (
    <BsFormProvider idPrefix="employee-search-1" values={value} errors={errors}
      onFieldChange={(field, next) => onChange({ ...value, [field]: String(next ?? '') })}>
      <BsFieldScope schema={EMPLOYEE_SEARCH_FORM1_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
        <BsPageColumns layout="grid">
          <BsPageColumn xl={6}>
            <BsSectionForm title={t('EmployeeDetails', 'Employee Details')} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
              <BsInputControl fieldName="employeeCode" disabled={disabled} />
              <BsInputControl fieldName="fullName" disabled={disabled} />
              <BsInputControl fieldName="description" disabled={disabled} />
            </BsSectionForm>
          </BsPageColumn>
          <BsPageColumn xl={6}>
            <BsSectionForm title={t('ContactInformation', 'Contact Information')} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
              <BsInputControl fieldName="email" disabled={disabled} />
              <BsInputControl fieldName="phone" disabled={disabled} />
              <BsInputControl fieldName="website" disabled={disabled} />
            </BsSectionForm>
          </BsPageColumn>
        </BsPageColumns>
      </BsFieldScope>
    </BsFormProvider>
  );
}
