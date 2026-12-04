import type { CrudService } from '../../../framework/data/api/crudApi';
import type {
  DepartmentEntity,
  DepartmentCreateRequest,
  DepartmentPatchRequest,
} from '../model/DepartmentModel';

export type DepartmentDataProvider = CrudService<
  DepartmentEntity,
  number,
  DepartmentCreateRequest,
  DepartmentPatchRequest
>;
