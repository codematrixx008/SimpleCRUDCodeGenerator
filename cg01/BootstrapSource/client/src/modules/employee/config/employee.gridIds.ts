import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';

export const EMPLOYEE_GRID_IDS = { list: APPLICATION_GRID_IDS.employeeList } as const;
export const EMPLOYEE_GRID_COLUMNS = {
  employeeId: 83701,
  fullName: 83702,
  employeeCode: 83703,
  description: 83704,
  email: 83705,
  phone: 83706,
  website: 83707,
  active: 83708,
  birthDate: 83717,
  departmentId: 83725,
  employmentStatus: 83731,
} as const;
