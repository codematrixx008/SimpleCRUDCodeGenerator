import { EmployeeApiProvider } from './employee.api';
import type { EmployeeDataProvider } from './employee.provider';

export const EmployeeService: EmployeeDataProvider = EmployeeApiProvider;
