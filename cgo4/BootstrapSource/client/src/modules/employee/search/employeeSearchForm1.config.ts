import type { SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { CustomSearchDefinition, CustomSearchDraft } from '../../../framework/search/custom/customSearch.types';
import { EMPLOYEE_GRID_COLUMNS as COL, EMPLOYEE_GRID_IDS } from '../config/employee.gridIds';

/** Search-specific optional text fields; do not inherit CRUD email/URL/required rules. */
export const EMPLOYEE_SEARCH_FORM1_SCHEMA: SchemaFormFieldInput<CustomSearchDraft>[] = [
  { ColumnName: 'employeeCode', TableId: 8370, ColumnId: COL.employeeCode, ColumnHeader: 'Employee Code', LabelKey: 'EmployeeCode', ControlType: 'TXT', Length: 30, Clearable: true },
  { ColumnName: 'fullName', TableId: 8370, ColumnId: COL.fullName, ColumnHeader: 'Employee Name', LabelKey: 'EmployeeName', ControlType: 'TXT', Length: 150, Clearable: true },
  { ColumnName: 'description', TableId: 8370, ColumnId: COL.description, ColumnHeader: 'Description', LabelKey: 'Description', ControlType: 'TXT', Length: 500, Clearable: true },
  { ColumnName: 'email', TableId: 8370, ColumnId: COL.email, ColumnHeader: 'Email', LabelKey: 'Email', ControlType: 'TXT', Length: 254, Clearable: true },
  { ColumnName: 'phone', TableId: 8370, ColumnId: COL.phone, ColumnHeader: 'Phone', LabelKey: 'Phone', ControlType: 'TXT', Length: 30, Clearable: true },
  { ColumnName: 'website', TableId: 8370, ColumnId: COL.website, ColumnHeader: 'Website', LabelKey: 'Website', ControlType: 'TXT', Length: 500, Clearable: true },
];

export const employeeSearchForm1Definition = {
  id: 'employee-search-1',
  title: 'Employee Search',
  titleKey: 'EmployeeSearch',
  gridId: EMPLOYEE_GRID_IDS.list,
  initialValues: { employeeCode: '', fullName: '', description: '', email: '', phone: '', website: '' },
  combinator: 'and',
  fields: [
    { field: 'employeeCode', columnId: COL.employeeCode, operator: 'contains', valueKind: 'text' },
    { field: 'fullName', columnId: COL.fullName, operator: 'contains', valueKind: 'text' },
    { field: 'description', columnId: COL.description, operator: 'contains', valueKind: 'text' },
    { field: 'email', columnId: COL.email, operator: 'contains', valueKind: 'text' },
    { field: 'phone', columnId: COL.phone, operator: 'contains', valueKind: 'text' },
    { field: 'website', columnId: COL.website, operator: 'contains', valueKind: 'text' },
  ],
  loadForm: () => import('./EmployeeSearchForm1'),
} satisfies CustomSearchDefinition;
