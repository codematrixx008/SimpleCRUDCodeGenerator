import type { CrudService } from '../../../framework/data/api/crudApi';
import type {
  EmployeeEntity,
  EmployeeCreateRequest,
  EmployeePatchRequest,
} from '../model/EmployeeModel';

export type EmployeeDataProvider = CrudService<
  EmployeeEntity,
  number,
  EmployeeCreateRequest,
  EmployeePatchRequest
>;
