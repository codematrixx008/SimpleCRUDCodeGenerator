import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { DepartmentFormValues } from '../model/DepartmentModel';

export const DEPARTMENT_FORM_SCHEMA: readonly SchemaFormFieldInput<DepartmentFormValues>[] = [
  {
    ColumnName: 'category', TableId: 8380, ColumnId: 83807, PhysicalColumnName: 'Category', Options: [{ Value: 'operations', LabelKey: 'Operations', Label: 'Operations' }, { Value: 'support', LabelKey: 'Support', Label: 'Support' }, { Value: 'management', LabelKey: 'Management', Label: 'Management' }], Searchable: true,
    ColumnHeader: 'Department Category',
    LabelKey: 'DepartmentCategory',
    ControlType: 'DRP',
    EmptyValue: null,
  },
  {
    ColumnName: 'code', TableId: 8380, ColumnId: 83803, PhysicalColumnName: 'Code',
    ColumnHeader: 'Code',
    LabelKey: 'Code',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 30,
  },
  {
    ColumnName: 'name', TableId: 8380, ColumnId: 83802, PhysicalColumnName: 'Name',
    ColumnHeader: 'Name',
    LabelKey: 'Name',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 150,
  },
  {
    ColumnName: 'isActive', TableId: 8380, ColumnId: 83805, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
  {
    ColumnName: 'cityName', TableId: 8380, ColumnId: 83804, PhysicalColumnName: 'CityName',
    ColumnHeader: 'City Name',
    LabelKey: 'CityName',
    ControlType: 'TXT',
    Length: 150,
    EmptyValue: null,
  },
];

export const DEPARTMENT_FORM_FIELDS =
  schemaToFieldDefinitions<DepartmentFormValues>(DEPARTMENT_FORM_SCHEMA);
