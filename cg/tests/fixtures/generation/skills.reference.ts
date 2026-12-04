import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { SkillFormValues } from '../model/SkillModel';

export const SKILL_FORM_SCHEMA: readonly SchemaFormFieldInput<SkillFormValues>[] = [
  {
    ColumnName: 'applicationAreas', TableId: 8390, ColumnId: 83905, PhysicalColumnName: 'ApplicationAreasJson', Options: [{ Value: 'web', LabelKey: 'Web', Label: 'Web' }, { Value: 'desktop', LabelKey: 'Desktop', Label: 'Desktop' }, { Value: 'mobile', LabelKey: 'Mobile', Label: 'Mobile' }, { Value: 'data', LabelKey: 'Data', Label: 'Data' }, { Value: 'operations', LabelKey: 'Operations', Label: 'Operations' }],
    ColumnHeader: 'Application Areas',
    LabelKey: 'ApplicationAreas',
    ControlType: 'MCB',
  },
  {
    ColumnName: 'code', TableId: 8390, ColumnId: 83903, PhysicalColumnName: 'Code',
    ColumnHeader: 'Code',
    LabelKey: 'Code',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 30,
  },
  {
    ColumnName: 'name', TableId: 8390, ColumnId: 83902, PhysicalColumnName: 'Name',
    ColumnHeader: 'Name',
    LabelKey: 'Name',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 150,
  },
  {
    ColumnName: 'isActive', TableId: 8390, ColumnId: 83904, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
];

export const SKILL_FORM_FIELDS = schemaToFieldDefinitions<SkillFormValues>(SKILL_FORM_SCHEMA);
