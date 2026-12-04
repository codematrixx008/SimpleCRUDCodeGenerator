import type {
  BsRecordPreviewDocument,
  BsPreviewField,
} from './employeePreview.types';
export function employeeBasicFields(data: BsRecordPreviewDocument): readonly BsPreviewField[] {
  const basic = data.sections.find(section => section.key === 'basic' && section.kind === 'fields');
  return basic?.kind === 'fields' ? basic.fields : [];
}
/** A developer can move this value to any JSX position without editing the package. */
export function employeeCompany(data: BsRecordPreviewDocument) {
  return employeeBasicFields(data).find((field) => field.key === 'company')?.value;
}
