import { rule } from 'my-bs-controls';
import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { AppChoiceGroupWrite } from '../model/AppChoiceGroupModel';

export const APP_CHOICE_GROUP_FORM_SCHEMA: readonly SchemaFormFieldInput<AppChoiceGroupWrite>[] = [
  {
    ColumnName: 'groupKey', TableId: 8360, ColumnId: 83602, PhysicalColumnName: 'GroupKey',
    ColumnHeader: 'Group Key',
    LabelKey: 'GroupKey',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 80,
  },
  {
    ColumnName: 'groupName', TableId: 8360, ColumnId: 83603, PhysicalColumnName: 'GroupName',
    ColumnHeader: 'Group Name',
    LabelKey: 'GroupName',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 200,
  },
  {
    ColumnName: 'notes', TableId: 8360, ColumnId: 83605, PhysicalColumnName: 'Notes', Rows: 3,
    ColumnHeader: 'Notes',
    LabelKey: 'Notes',
    ControlType: 'TXA',
    Length: 500,
  },
  {
    ColumnName: 'isActive', TableId: 8360, ColumnId: 83604, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
];

export const APP_CHOICE_GROUP_FORM_FIELDS = schemaToFieldDefinitions<AppChoiceGroupWrite>(
  APP_CHOICE_GROUP_FORM_SCHEMA,
  {
    groupKey: [
      rule(
        'pattern',
        { pattern: /^[a-z][a-z0-9-]{1,79}$/ },
        'Use a stable lowercase group key (e.g. employee-type)',
      ),
    ],
  },
);
