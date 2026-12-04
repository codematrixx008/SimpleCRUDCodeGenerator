import { createCrudApi } from '../../../framework/data/api/crudApi';
import type {
  EmployeeEntity,
  EmployeeCreateRequest,
  EmployeePatchRequest,
} from '../model/EmployeeModel';
import type { EmployeeDataProvider } from './employee.provider';

export const EmployeeApiProvider: EmployeeDataProvider = createCrudApi<
  EmployeeEntity,
  number,
  EmployeeCreateRequest,
  EmployeePatchRequest
>('/employees');
