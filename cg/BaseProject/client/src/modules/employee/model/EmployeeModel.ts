export interface EmployeeFormValues {
  employeeCode: string;
  fullName: string;
  description: string;
  notesHtml: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  isActive: boolean;
  remoteWorkAllowed: boolean;
  preferredContactMethods: string[];
  consentStatus: boolean | null;
  age: number | null;
  largeReferenceNo: string | null;
  quantity: string;
  salaryAmount: string;
  salaryCurrencyId: number | null;
  growthPercent: string;
  approximateMeasurement: number | null;
  birthDate: string | null;
  workStartTime: string | null;
  meetingLocalAt: string | null;
  meetingTimeZoneId: number | null;
  extraDataJson: string | null;
  genderChoiceId: number | null;
  statusChoiceId: number | null;
  employmentTypeChoiceId: number | null;
  sourceChoiceId: number | null;
  customLabel: string | null;
  departmentId: number | null;
  managerEmployeeId: number | null;
  countryId: number | null;
  stateId: number | null;
  cityId: number | null;
  photoFileId: number | null;
  resumeFileId: number | null;
}

export interface EmployeeEntity extends EmployeeFormValues {
  employeeId: number;
  createdUtc: string;
  recordedAt: string | null;
  externalGuid: string | null;
  rowVersion: string;
  createdByUserId: number | null;
  modifiedByUserId: number | null;
  modifiedUtc: string | null;
}

export type EmployeeCreateRequest = EmployeeFormValues;
export type EmployeePatchRequest = Partial<EmployeeFormValues> & { rowVersion: string };

export function emptyEmployee(): EmployeeFormValues {
  return {
    employeeCode: '',
    fullName: '',
    description: '',
    notesHtml: null,
    email: null,
    phone: null,
    website: null,
    isActive: true,
    remoteWorkAllowed: false,
    preferredContactMethods: [],
    consentStatus: null,
    age: null,
    largeReferenceNo: null,
    quantity: '0',
    salaryAmount: '0',
    salaryCurrencyId: null,
    growthPercent: '0',
    approximateMeasurement: null,
    birthDate: null,
    workStartTime: null,
    meetingLocalAt: null,
    meetingTimeZoneId: null,
    extraDataJson: null,
    genderChoiceId: null,
    statusChoiceId: null,
    employmentTypeChoiceId: null,
    sourceChoiceId: null,
    customLabel: null,
    departmentId: null,
    managerEmployeeId: null,
    countryId: null,
    stateId: null,
    cityId: null,
    photoFileId: null,
    resumeFileId: null,
  };
}

export function employeeToForm(record: EmployeeEntity): EmployeeFormValues {
  return {
    employeeCode: record.employeeCode,
    fullName: record.fullName,
    description: record.description,
    notesHtml: record.notesHtml,
    email: record.email,
    phone: record.phone,
    website: record.website,
    isActive: record.isActive,
    remoteWorkAllowed: record.remoteWorkAllowed,
    preferredContactMethods: record.preferredContactMethods,
    consentStatus: record.consentStatus,
    age: record.age,
    largeReferenceNo: record.largeReferenceNo,
    quantity: record.quantity,
    salaryAmount: record.salaryAmount,
    salaryCurrencyId: record.salaryCurrencyId,
    growthPercent: record.growthPercent,
    approximateMeasurement: record.approximateMeasurement,
    birthDate: record.birthDate,
    workStartTime: record.workStartTime,
    meetingLocalAt: record.meetingLocalAt,
    meetingTimeZoneId: record.meetingTimeZoneId,
    extraDataJson: record.extraDataJson,
    genderChoiceId: record.genderChoiceId,
    statusChoiceId: record.statusChoiceId,
    employmentTypeChoiceId: record.employmentTypeChoiceId,
    sourceChoiceId: record.sourceChoiceId,
    customLabel: record.customLabel,
    departmentId: record.departmentId,
    managerEmployeeId: record.managerEmployeeId,
    countryId: record.countryId,
    stateId: record.stateId,
    cityId: record.cityId,
    photoFileId: record.photoFileId,
    resumeFileId: record.resumeFileId,
  };
}
