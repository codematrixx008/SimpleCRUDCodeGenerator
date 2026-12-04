import { BsEntityLookupControl } from 'my-bs-controls';
import { useDropdownOptionQuery } from '../../../framework/dropdowns/dropdownOptions/DropdownOptionsProvider';
import { useCallback, useMemo } from 'react';
import {
  BsAvatar,
  BsCheckboxControl,
  BsDropdownControl,
  BsComboboxControl,
  BsDateInputControl,
  BsDateTimeInputControl,
  BsExactNumberInputControl,
  BsFieldWrapper,
  BsInputControl,
  BsNumberInputControl,
  BsRadioButtonControl,
  BsRichTextEditor,
  BsTextAreaControl,
  BsTimeInputControl,
  BsFieldScope,
  BsPageColumns,
  BsPageColumn,
  BsSectionForm,
  useBsFormatValue,
  useBsMessages,
} from 'my-bs-controls';
import { savedNumericOwnerId } from '../../../framework/gridById/ownerSectionAvailability';
import { UnavailableOwnerSectionGrid } from '../../../framework/gridById/UnavailableOwnerSectionGrid';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { PostalAddressesSection } from '../../addresses/sections/PostalAddressesSection';
import { PhoneNumbersSection } from '../../phoneNumbers/sections/PhoneNumbersSection';
import {
  EMPLOYEE_AUDIT_FIELDS,
  EMPLOYEE_FORM_SCHEMA,
} from '../config/employee.schema';
import { loadEmployeeFileContent } from '../data/employeeFiles.api';
import type { EmployeeEntity, EmployeeFormValues } from '../model/EmployeeModel';
import { EmployeeFilesSection } from '../sections/EmployeeFilesSection';
import './EmployeeDetailForm.css';

export function EmployeeDetailForm({
  selectedValues: values,
  setField,
  employeeId,
  employeeName,
  record,
}: {
  selectedValues: EmployeeFormValues;
  setField: <K extends keyof EmployeeFormValues>(field: K, value: EmployeeFormValues[K]) => void;
  employeeId?: string;
  employeeName?: string;
  record?: EmployeeEntity;
}) {
  const t = useBsMessages();
  const saveFirst = t('SaveEmployeeFirst', 'Save Employee first.');
  // Related operations require a persisted record, not a draft or route placeholder.
  const savedOwnerId = savedNumericOwnerId(employeeId, record?.employeeId);
  const { formatTemporal, formatConfig } = useBsFormatValue();
  const timeZone = formatConfig.temporalFormats?.timeZone ?? 'UTC';
  const currency = useDropdownOptionQuery(Number(values.salaryCurrencyId) > 0 ? { sourceKey: 'Currency', mode: 'resolve', selectedValues: [Number(values.salaryCurrencyId)] } : null, 'employee-salary-format');
  const salaryCurrency = currency.result?.items[0]?.cells?.code as string | undefined;
  const hasMeetingTime = Boolean(values.meetingLocalAt);
  const scopedSchema = useMemo(
    () =>
      EMPLOYEE_FORM_SCHEMA.map((field) => {
        if (field.ColumnName === 'salaryAmount' && salaryCurrency)
          return { ...field, Format: { ...field.Format, currency: salaryCurrency } };
        if (field.ColumnName === 'meetingTimeZoneId' && hasMeetingTime)
          return { ...field, IsRequired: true };
        return field;
      }),
    [hasMeetingTime, salaryCurrency],
  );
  const optionId = (value: unknown) => (value === '' || value == null ? null : Number(value));
  const consentLabel = t('ConsentStatus', 'Consent Status');
  const avatarName = values.fullName.trim();
  const photoId = values.photoFileId;
  const loadPhoto = useCallback(
    (signal: AbortSignal) => {
      if (photoId == null) throw new Error('Photo not selected.');
      return loadEmployeeFileContent(photoId, signal);
    },
    [photoId],
  );

  return (
    <BsFieldScope
      schema={scopedSchema}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      {currency.error ? <p role="alert">{String(currency.error)}</p> : null}
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('EmployeeDetails', 'Employee Details')}
            actions={
              avatarName && (
                <BsAvatar
                  controlType="AVT"
                  name={avatarName}
                  size="sm"
                  loadImage={photoId == null ? undefined : loadPhoto}
                />
              )
            }
            sectionId="employee-details"
            appSectionId={100201}
            className="employee-details-section"
            bodyClassName="app-section-fields employee-section-fields"
            defaultOpen
            collapsible
            keepMounted
          >
            <BsPageColumns layout="grid" responsive="container" pairedLabels>
              <BsPageColumn span={6}>
                <BsInputControl
                  fieldName="employeeId"
                  controlType="ROV"
                  label={t('EmployeeId', 'Employee ID')}
                  validationRegistration="presentation"
                  value={record?.employeeId ?? ''}
                  readOnly
                />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsInputControl fieldName="employeeCode" />
              </BsPageColumn>
              <BsPageColumn span={12} pairedLabel>
                <BsInputControl fieldName="fullName" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsInputControl fieldName="email" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsInputControl fieldName="phone" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsInputControl fieldName="website" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsFieldWrapper fieldName="isActive" label={t('Active', 'Active')}>
                  <div className="bs-field-options">
                    <BsCheckboxControl
                      fieldName="isActive"
                      label=""
                      aria-label={t('Active', 'Active')}
                    />
                  </div>
                </BsFieldWrapper>
              </BsPageColumn>
              <BsPageColumn span={12} pairedLabel>
                <BsTextAreaControl fieldName="description" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsDateInputControl fieldName="birthDate" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsNumberInputControl fieldName="age" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsFieldWrapper fieldName="consentStatus" label={consentLabel}>
                  <div className="bs-field-options" role="radiogroup" aria-label={consentLabel}>
                    {(
                      [
                        [true, 'Yes', 'Yes'],
                        [false, 'No', 'No'],
                        [null, 'Unspecified', 'Unspecified'],
                      ] as const
                    ).map(([status, labelKey, label]) => (
                      <BsRadioButtonControl
                        key={label}
                        controlType="RAD"
                        name="employee-consent"
                        checked={values.consentStatus === status}
                        value={String(status)}
                        label={t(labelKey, label)}
                        onValueChange={(checked) => {
                          if (checked) setField('consentStatus', status);
                        }}
                      />
                    ))}
                  </div>
                </BsFieldWrapper>
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsTimeInputControl fieldName="workStartTime" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsDateTimeInputControl fieldName="meetingLocalAt" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsComboboxControl fieldName="meetingTimeZoneId" />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>

          <BsSectionForm
            title={t('Employment', 'Employment')}
            sectionId="employee-employment"
            appSectionId={100202}
            bodyClassName="app-section-fields employee-section-fields"
            defaultOpen
            collapsible
            keepMounted
          >
            <BsPageColumns layout="grid" responsive="container" pairedLabels>
              <BsPageColumn span={6}>
                <BsComboboxControl fieldName="statusChoiceId" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsFieldWrapper fieldName="remoteWorkAllowed" label={t('RemoteWorkAllowed', 'Remote Work Allowed')}>
                  <div className="bs-field-options">
                    <BsCheckboxControl
                      fieldName="remoteWorkAllowed"
                      label=""
                      aria-label={t('RemoteWorkAllowed', 'Remote Work Allowed')}
                    />
                  </div>
                </BsFieldWrapper>
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsComboboxControl fieldName="employmentTypeChoiceId" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsComboboxControl fieldName="sourceChoiceId" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsEntityLookupControl fieldName="departmentId" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsEntityLookupControl fieldName="managerEmployeeId" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsComboboxControl fieldName="genderChoiceId" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsComboboxControl fieldName="customLabel" />
              </BsPageColumn>
              <BsPageColumn span={12} pairedLabel>
                <BsDropdownControl fieldName="preferredContactMethods" />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('Geography', 'Geography')}
            sectionId="employee-geography"
            appSectionId={100203}
            className="app-section-compact-wide-labels"
            bodyClassName="app-section-fields employee-section-fields"
            defaultOpen
            collapsible
            keepMounted
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsEntityLookupControl
                  fieldName="countryId"
                  onChange={(value) => {
                    const next = optionId(value);
                    if (next === values.countryId) return;
                    setField('stateId', null);
                    setField('cityId', null);
                  }}
                />
                <BsEntityLookupControl
                  fieldName="stateId"
                  disabled={!values.countryId}
                  onChange={(value) => {
                    const next = optionId(value);
                    if (next !== values.stateId) setField('cityId', null);
                  }}
                />
                <BsEntityLookupControl
                  fieldName="cityId"
                  disabled={!values.stateId}
                />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
          {savedOwnerId ? (
            <PhoneNumbersSection
              key={savedOwnerId}
              appSectionId={100204}
              employeeId={savedOwnerId}
              employeeName={employeeName}
              editorMode="popup"
            />
          ) : (
            <UnavailableOwnerSectionGrid
              appSectionId={100204}
              gridId={APPLICATION_GRID_IDS.employeePhones}
              sectionId="employee-phone-numbers"
              title={t('PhoneNumbers', 'Phone Numbers')}
              message={saveFirst}
              columnWidthMode="fit-last"
            />
          )}
          {savedOwnerId ? (
            <PostalAddressesSection
              key={savedOwnerId}
              appSectionId={100205}
              entityTypeCode="EMP"
              entityId={savedOwnerId}
              ownerName={employeeName}
              editorMode="popup"
            />
          ) : (
            <UnavailableOwnerSectionGrid
              appSectionId={100205}
              gridId={APPLICATION_GRID_IDS.ownerAddresses}
              sectionId="postal-addresses"
              title={t('PostalAddresses', 'Postal Addresses')}
              message={saveFirst}
            />
          )}

          <BsSectionForm
            title={t('NumericValues', 'Numeric Values')}
            sectionId="employee-numerics"
            appSectionId={100206}
            bodyClassName="app-section-fields employee-section-fields"
            defaultOpen
            collapsible
            keepMounted
          >
            <BsPageColumns layout="grid" responsive="container" pairedLabels>
              <BsPageColumn span={6}>
                <BsExactNumberInputControl fieldName="largeReferenceNo" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsNumberInputControl fieldName="approximateMeasurement" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsExactNumberInputControl fieldName="salaryAmount" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsComboboxControl fieldName="salaryCurrencyId" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsExactNumberInputControl fieldName="quantity" />
              </BsPageColumn>
              <BsPageColumn span={6}>
                <BsExactNumberInputControl fieldName="growthPercent" />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
          <EmployeeFilesSection
            appSectionId={100207}
            employeeId={savedOwnerId}
            photoId={values.photoFileId}
            resumeId={values.resumeFileId}
            onPhoto={(id) => setField('photoFileId', id)}
            onResume={(id) => setField('resumeFileId', id)}
          />
          <BsSectionForm
            title={t('EmployeeNotes', 'Employee Notes')}
            sectionId="employee-notes"
            appSectionId={100208}
            bodyClassName="app-section-fields"
            collapsible
            defaultOpen={false}
            keepMounted
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsFieldScope controls={{ fieldChrome: 'standard', layout: 'vertical' }}>
                  <BsRichTextEditor fieldName="notesHtml" valueFormat="html" />
                </BsFieldScope>
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
          <BsSectionForm
            title={t('AuditAndExtraData', 'Audit and Extra Data')}
            sectionId="employee-audit"
            appSectionId={100209}
            bodyClassName="app-section-fields employee-audit-fields"
            collapsible
            defaultOpen={false}
            keepMounted
          >
            {EMPLOYEE_AUDIT_FIELDS.map((entry) => {
              const isTimestamp = 'kind' in entry && entry.kind === 'instant';
              const label = t(entry.labelKey, entry.label);
              const value = record?.[entry.field];
              const display =
                isTimestamp && value
                  ? (formatTemporal(
                      'datetime',
                      value,
                      undefined,
                      { timeZone },
                      'instant',
                      true,
                    ) ?? value)
                  : value;
              return (
                <BsFieldWrapper key={entry.field} fieldName={entry.field}
                  label={label}>
                  <span>{record ? (display ?? '—') : '\u00a0'}</span>
                </BsFieldWrapper>
              );
            })}
            <BsTextAreaControl fieldName="extraDataJson" />
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
