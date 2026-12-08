import { DepartmentApiProvider } from './department.api';
import type { DepartmentDataProvider } from './department.provider';

export const DepartmentService: DepartmentDataProvider = DepartmentApiProvider;
