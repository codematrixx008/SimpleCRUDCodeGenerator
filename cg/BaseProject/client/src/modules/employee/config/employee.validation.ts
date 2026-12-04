import { schemaToFieldDefinitions } from 'my-bs-controls';
import { EMPLOYEE_FORM_SCHEMA } from './employee.schema';
import type { EmployeeFormValues } from '../model/EmployeeModel';

export const EMPLOYEE_FORM_FIELDS =
  schemaToFieldDefinitions<EmployeeFormValues>(EMPLOYEE_FORM_SCHEMA);

export function validateEmployee(values: EmployeeFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (Boolean(values.meetingLocalAt) !== Boolean(values.meetingTimeZoneId)) {
    errors.meetingTimeZoneId = 'Enter both the meeting time and timezone.';
  }
  return errors;
}
