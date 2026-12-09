import { APP_CHOICE_GROUP_IDS } from '../../../framework/dropdowns/choices/appChoiceGroupIds';
import type { SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { CustomSearchDefinition, CustomSearchDraft } from '../../../framework/search/custom/customSearch.types';
import { EMPLOYEE_GRID_COLUMNS as COL, EMPLOYEE_GRID_IDS } from '../config/employee.gridIds';

export const EMPLOYEE_SEARCH_FORM2_SCHEMA: SchemaFormFieldInput<CustomSearchDraft>[] = [
  { ColumnName: 'active', TableId: 8370, ColumnId: COL.active, ColumnHeader: 'Active', LabelKey: 'Active', ControlType: 'DDL', Clearable: true },
  { ColumnName: 'birthDateFrom', TableId: 8370, ColumnId: COL.birthDate, ColumnHeader: 'Birth Date From', LabelKey: 'BirthDateFrom', ControlType: 'DAT', ValueKind: 'date', Clearable: true },
  { ColumnName: 'birthDateTo', TableId: 8370, ColumnId: COL.birthDate, ColumnHeader: 'Birth Date To', LabelKey: 'BirthDateTo', ControlType: 'DAT', ValueKind: 'date', Clearable: true },
  { ColumnName: 'departmentId', TableId: 8370, ColumnId: COL.departmentId, ColumnHeader: 'Department', LabelKey: 'Department', ControlType: 'LKP', SourceKey: 'Department', ActionKey: 'lookup.department', Clearable: true },
  { ColumnName: 'statusChoiceId', TableId: 8370, ColumnId: COL.employmentStatus, ColumnHeader: 'Employment Status', LabelKey: 'EmploymentStatus', ControlType: 'DDL', ChoiceGroupId: APP_CHOICE_GROUP_IDS.employeeStatus, ChoiceValueMode: 'id', Clearable: true },
];

export const employeeSearchForm2Definition = {
  id: 'employee-search-2',
  title: 'Employment Search',
  titleKey: 'EmploymentSearch',
  gridId: EMPLOYEE_GRID_IDS.list,
  initialValues: { active: '', birthDateFrom: '', birthDateTo: '', departmentId: '', statusChoiceId: '' },
  combinator: 'and',
  fields: [
    { field: 'active', columnId: COL.active, operator: 'equals', valueKind: 'boolean' },
    { field: 'birthDateFrom', columnId: COL.birthDate, operator: 'gte', valueKind: 'date' },
    { field: 'birthDateTo', columnId: COL.birthDate, operator: 'lte', valueKind: 'date' },
    { field: 'departmentId', columnId: COL.departmentId, operator: 'equals', valueKind: 'integer' },
    { field: 'statusChoiceId', columnId: COL.employmentStatus, operator: 'equals', valueKind: 'integer' },
  ],
  loadForm: () => import('./EmployeeSearchForm2'),
} satisfies CustomSearchDefinition;
