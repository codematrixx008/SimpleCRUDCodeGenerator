import { createCrudApi } from '../../../framework/data/api/crudApi';
import type {
  DepartmentEntity,
  DepartmentCreateRequest,
  DepartmentPatchRequest,
} from '../model/DepartmentModel';
import type { DepartmentDataProvider } from './department.provider';

export const DepartmentApiProvider: DepartmentDataProvider = createCrudApi<
  DepartmentEntity,
  number,
  DepartmentCreateRequest,
  DepartmentPatchRequest
>('/departments');
