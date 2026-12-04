export interface DepartmentFormValues {
  code: string;
  name: string;
  isActive: boolean;
  cityName: string | null;
  category: string | null;
}

export interface DepartmentEntity extends DepartmentFormValues {
  id: number;
  createdUtc: string;
  rowVersion: string;
}

export type DepartmentCreateRequest = DepartmentFormValues;
export type DepartmentPatchRequest = Partial<DepartmentFormValues> & { rowVersion: string };

export function emptyDepartment(): DepartmentFormValues {
  return { code: '', name: '', isActive: true, cityName: null, category: null };
}
