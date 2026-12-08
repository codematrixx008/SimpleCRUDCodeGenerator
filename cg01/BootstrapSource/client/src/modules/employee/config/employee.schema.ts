import { APP_CHOICE_GROUP_IDS } from '../../../framework/dropdowns/choices/appChoiceGroupIds';
import {
  bsNullableNumericOptionAdapter,
  type BsFormFieldAdapters,
  type SchemaFormFieldInput,
} from 'my-bs-controls/forms';
import type { EmployeeEntity, EmployeeFormValues } from '../model/EmployeeModel';

/** Employee field metadata used by both form sessions and the shared controls. */
export const EMPLOYEE_CHOICE_GROUPS = {
  genderChoiceId: APP_CHOICE_GROUP_IDS.employeeGender,
  statusChoiceId: APP_CHOICE_GROUP_IDS.employeeStatus,
  employmentTypeChoiceId: APP_CHOICE_GROUP_IDS.employeeEmploymentType,
  sourceChoiceId: APP_CHOICE_GROUP_IDS.employeeSource,
} as const;

export const EMPLOYEE_FORM_SCHEMA: SchemaFormFieldInput<EmployeeFormValues>[] = [
  {
    ColumnName: 'remoteWorkAllowed', TableId: 8370, ColumnId: 83750, PhysicalColumnName: 'RemoteWorkAllowed',
    ColumnHeader: 'Remote Work Allowed',
    LabelKey: 'RemoteWorkAllowed',
    ControlType: 'SWT',
  },
  {
    ColumnName: 'preferredContactMethods', TableId: 8370, ColumnId: 83751, PhysicalColumnName: 'PreferredContactMethodsJson', Options: [{ Value: 'email', LabelKey: 'Email', Label: 'Email' }, { Value: 'phone', LabelKey: 'Phone', Label: 'Phone' }, { Value: 'sms', LabelKey: 'Sms', Label: 'SMS' }], Searchable: false,
    ColumnHeader: 'Preferred Contact Methods',
    LabelKey: 'PreferredContactMethods',
    ControlType: 'MCB',
  },
  {
    ColumnName: 'employeeCode', TableId: 8370, ColumnId: 83703, PhysicalColumnName: 'EmployeeCode',
    ColumnHeader: 'Employee Code',
    LabelKey: 'EmployeeCode',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 30,
  },
  {
    ColumnName: 'fullName', TableId: 8370, ColumnId: 83702, PhysicalColumnName: 'FullName',
    ColumnHeader: 'Employee Name',
    LabelKey: 'EmployeeName',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 150,
  },
  {
    ColumnName: 'description', TableId: 8370, ColumnId: 83704, PhysicalColumnName: 'Description',
    ColumnHeader: 'Description',
    LabelKey: 'Description',
    ControlType: 'TXA',
  },
  {
    ColumnName: 'notesHtml', TableId: 8370, ColumnId: 83735, PhysicalColumnName: 'NotesHtml',
    ColumnHeader: 'Employee Notes',
    LabelKey: 'EmployeeNotes',
    ControlType: 'RTE',
  },
  {
    ColumnName: 'email', TableId: 8370, ColumnId: 83705, PhysicalColumnName: 'Email',
    ColumnHeader: 'Email',
    LabelKey: 'Email',
    ControlType: 'EML',
    IsRequired: true,
    Length: 254,
  },
  {
    ColumnName: 'phone', TableId: 8370, ColumnId: 83706, PhysicalColumnName: 'Phone',
    ColumnHeader: 'Phone',
    LabelKey: 'Phone',
    ControlType: 'TEL',
    ValueKind: 'phone',
    Length: 30,
    EmptyValue: null,
  },
  {
    ColumnName: 'website', TableId: 8370, ColumnId: 83707, PhysicalColumnName: 'Website',
    ColumnHeader: 'Website',
    LabelKey: 'Website',
    ControlType: 'URL',
    Length: 500,
  },
  {
    ColumnName: 'isActive', TableId: 8370, ColumnId: 83708, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
  {
    ColumnName: 'consentStatus', TableId: 8370, ColumnId: 83709, PhysicalColumnName: 'ConsentStatus',
    ColumnHeader: 'Consent Status',
    LabelKey: 'ConsentStatus',
    ControlType: 'RAD',
  },
  {
    ColumnName: 'age', TableId: 8370, ColumnId: 83710, PhysicalColumnName: 'Age',
    ColumnHeader: 'Age',
    LabelKey: 'Age',
    ControlType: 'SPN',
    ValueKind: 'integer',
    Min: 0,
    Precision: 0,
  },
  {
    ColumnName: 'largeReferenceNo', TableId: 8370, ColumnId: 83711, PhysicalColumnName: 'LargeReferenceNo',
    ColumnHeader: 'Large Reference No',
    LabelKey: 'LargeReferenceNo',
    ControlType: 'NUM',
    ExactNumber: { kind: 'bigint' },
    EmptyValue: null,
  },
  {
    ColumnName: 'quantity', TableId: 8370, ColumnId: 83712, PhysicalColumnName: 'Quantity',
    ColumnHeader: 'Quantity',
    LabelKey: 'Quantity',
    ControlType: 'DEC',
    IsRequired: true,
    ExactNumber: { kind: 'decimal', scale: 3 },
  },
  {
    ColumnName: 'salaryAmount', TableId: 8370, ColumnId: 83713, PhysicalColumnName: 'SalaryAmount',
    ColumnHeader: 'Salary Amount',
    LabelKey: 'SalaryAmount',
    ControlType: 'CUR',
    IsRequired: true,
    ExactNumber: { kind: 'decimal', scale: 4 },
  },
  {
    ColumnName: 'salaryCurrencyId', TableId: 8370, ColumnId: 83714, PhysicalColumnName: 'SalaryCurrencyId', SourceKey: 'Currency', OptionLoadingMode: 'eager', OptionSearchMode: 'local',
    ColumnHeader: 'Salary Currency',
    LabelKey: 'SalaryCurrency',
    ControlType: 'CMB',
    IsRequired: true,
  },
  {
    ColumnName: 'growthPercent', TableId: 8370, ColumnId: 83715, PhysicalColumnName: 'GrowthPercent',
    ColumnHeader: 'Growth Percent',
    LabelKey: 'GrowthPercent',
    ControlType: 'PCT',
    IsRequired: true,
    ExactNumber: { kind: 'decimal', scale: 4, percent: true },
  },
  {
    ColumnName: 'approximateMeasurement', TableId: 8370, ColumnId: 83716, PhysicalColumnName: 'ApproximateMeasurement',
    ColumnHeader: 'Approximate Measurement',
    LabelKey: 'ApproximateMeasurement',
    ControlType: 'NUM',
    ValueKind: 'float',
  },
  {
    ColumnName: 'birthDate', TableId: 8370, ColumnId: 83717, PhysicalColumnName: 'BirthDate',
    ColumnHeader: 'Birth Date',
    LabelKey: 'BirthDate',
    ControlType: 'DAT',
    ValueKind: 'date',
    EmptyValue: null,
  },
  {
    ColumnName: 'workStartTime', TableId: 8370, ColumnId: 83718, PhysicalColumnName: 'WorkStartTime',
    ColumnHeader: 'Work Start Time',
    LabelKey: 'WorkStartTime',
    ControlType: 'TIM',
    ValueKind: 'time',
    EmptyValue: null,
  },
  {
    ColumnName: 'meetingLocalAt', TableId: 8370, ColumnId: 83719, PhysicalColumnName: 'MeetingLocalAt',
    ColumnHeader: 'Meeting Local At',
    LabelKey: 'MeetingLocalAt',
    ControlType: 'DTM',
    ValueKind: 'localDateTime',
    EmptyValue: null,
  },
  {
    ColumnName: 'meetingTimeZoneId', TableId: 8370, ColumnId: 83720, PhysicalColumnName: 'MeetingTimeZoneId', SourceKey: 'TimeZone', OptionLoadingMode: 'eager', OptionSearchMode: 'local',
    ColumnHeader: 'Meeting Timezone',
    LabelKey: 'MeetingTimezone',
    ControlType: 'CMB',
    EmptyValue: null,
  },
  {
    ColumnName: 'extraDataJson', TableId: 8370, ColumnId: 83736, PhysicalColumnName: 'ExtraDataJson',
    ColumnHeader: 'Extra Data JSON',
    LabelKey: 'ExtraDataJson',
    ControlType: 'JSE',
    EmptyValue: null,
  },
  {
    ColumnName: 'genderChoiceId', TableId: 8370, ColumnId: 83730, PhysicalColumnName: 'GenderChoiceId',
    ColumnHeader: 'Gender',
    LabelKey: 'Gender',
    ControlType: 'CMB',
    ChoiceGroupId: EMPLOYEE_CHOICE_GROUPS.genderChoiceId, ChoiceValueMode: 'id', ActionKey: 'manage.appChoices',
  },
  {
    ColumnName: 'statusChoiceId', TableId: 8370, ColumnId: 83731, PhysicalColumnName: 'StatusChoiceId',
    ColumnHeader: 'Employment Status',
    LabelKey: 'EmploymentStatus',
    ControlType: 'CMB',
    IsRequired: true,
    ChoiceGroupId: EMPLOYEE_CHOICE_GROUPS.statusChoiceId, ChoiceValueMode: 'id', ActionKey: 'manage.appChoices',
  },
  {
    ColumnName: 'employmentTypeChoiceId', TableId: 8370, ColumnId: 83732, PhysicalColumnName: 'EmploymentTypeChoiceId',
    ColumnHeader: 'Employment Type',
    LabelKey: 'EmploymentType',
    ControlType: 'CMB',
    ChoiceGroupId: EMPLOYEE_CHOICE_GROUPS.employmentTypeChoiceId, ChoiceValueMode: 'id', ActionKey: 'manage.appChoices',
  },
  {
    ColumnName: 'sourceChoiceId', TableId: 8370, ColumnId: 83733, PhysicalColumnName: 'SourceChoiceId',
    ColumnHeader: 'Source',
    LabelKey: 'Source',
    ControlType: 'CMB',
    OptionColumns: [{ key: 'code', header: 'Code', searchable: true }, { key: 'label', header: 'Name' }],
    ChoiceGroupId: EMPLOYEE_CHOICE_GROUPS.sourceChoiceId, ChoiceValueMode: 'id', ActionKey: 'manage.appChoices',
  },
  {
    ColumnName: 'customLabel', TableId: 8370, ColumnId: 83724, PhysicalColumnName: 'CustomLabel', Creatable: true, RetainCurrentOption: true,
    ColumnHeader: 'Custom Label',
    LabelKey: 'CustomLabel',
    ControlType: 'CMB',
    Length: 100,
    EmptyValue: null,
  },
  {
    ColumnName: 'departmentId', TableId: 8370, ColumnId: 83725, PhysicalColumnName: 'DepartmentId', SourceKey: 'Department', ActionKey: 'lookup.department',
    OptionColumns: [{ key: 'code', header: 'Code' }, { key: 'label', header: 'Name' }, { key: 'cityName', header: 'CityName' }],
    ColumnHeader: 'Department',
    LabelKey: 'Department',
    ControlType: 'LKP',
  },
  {
    ColumnName: 'managerEmployeeId', TableId: 8370, ColumnId: 83726, PhysicalColumnName: 'ManagerEmployeeId', SourceKey: 'EmployeeManager', ActionKey: 'lookup.manager',
    ColumnHeader: 'Manager',
    LabelKey: 'Manager',
    ControlType: 'LKP',
  },
  {
    ColumnName: 'countryId', TableId: 8370, ColumnId: 83727, PhysicalColumnName: 'CountryId', SourceKey: 'Country', ActionKey: 'lookup.country',
    ColumnHeader: 'Country',
    LabelKey: 'Country',
    ControlType: 'LKP',
  },
  { ColumnName: 'stateId', TableId: 8370, ColumnId: 83728, PhysicalColumnName: 'StateId', ResetOnFilterChange: false, SourceKey: 'StateByCountry', ActionKey: 'lookup.state', OptionDependsOn: { countryId: 'countryId' }, ColumnHeader: 'State', LabelKey: 'State', ControlType: 'LKP' },
  { ColumnName: 'cityId', TableId: 8370, ColumnId: 83729, PhysicalColumnName: 'CityId', ResetOnFilterChange: false, SourceKey: 'CityByState', ActionKey: 'lookup.city', OptionDependsOn: { stateId: 'stateId' }, ColumnHeader: 'City', LabelKey: 'City', ControlType: 'LKP' },
  {
    ColumnName: 'photoFileId', TableId: 8370, ColumnId: 83737, PhysicalColumnName: 'PhotoFileId',
    ColumnHeader: 'Photo',
    LabelKey: 'Photo',
    ComponentType: 'Textbox',
  },
  {
    ColumnName: 'resumeFileId', TableId: 8370, ColumnId: 83738, PhysicalColumnName: 'ResumeFileId',
    ColumnHeader: 'Résumé',
    LabelKey: 'Resume',
    ComponentType: 'Textbox',
  },
];

export const EMPLOYEE_FIELD_ADAPTERS: BsFormFieldAdapters<EmployeeFormValues> = {
  meetingTimeZoneId: bsNullableNumericOptionAdapter,
  genderChoiceId: bsNullableNumericOptionAdapter,
  statusChoiceId: bsNullableNumericOptionAdapter,
  employmentTypeChoiceId: bsNullableNumericOptionAdapter,
  sourceChoiceId: bsNullableNumericOptionAdapter,
  departmentId: bsNullableNumericOptionAdapter,
  managerEmployeeId: bsNullableNumericOptionAdapter,
  countryId: bsNullableNumericOptionAdapter,
  stateId: bsNullableNumericOptionAdapter,
  cityId: bsNullableNumericOptionAdapter,
  salaryCurrencyId: bsNullableNumericOptionAdapter,
};

export const EMPLOYEE_FILE_RULES = {
  photo: {
    label: 'Photo',
    labelKey: 'Photo',
    accept: 'image/png,image/jpeg,.png,.jpg,.jpeg',
    maxSizeBytes: 10 * 1024 * 1024,
  },
  resume: {
    label: 'Résumé',
    labelKey: 'Resume',
    accept: 'application/pdf,.pdf',
    maxSizeBytes: 10 * 1024 * 1024,
  },
} as const satisfies Record<
  'photo' | 'resume',
  { label: string; labelKey: string; accept: string; maxSizeBytes: number }
>;

export const EMPLOYEE_AUDIT_FIELDS = [
  { field: 'externalGuid', label: 'External GUID', labelKey: 'ExternalGuid' },
  { field: 'recordedAt', label: 'Recorded At', labelKey: 'RecordedAt', kind: 'instant' },
  { field: 'createdUtc', label: 'Created At', labelKey: 'CreatedAt', kind: 'instant' },
  { field: 'modifiedUtc', label: 'Modified At', labelKey: 'ModifiedAt', kind: 'instant' },
  { field: 'createdByUserId', label: 'Created By User ID', labelKey: 'CreatedByUserId' },
  { field: 'modifiedByUserId', label: 'Modified By User ID', labelKey: 'ModifiedByUserId' },
] as const satisfies readonly {
  field: keyof EmployeeEntity;
  label: string;
  labelKey: string;
  kind?: 'instant';
}[];
