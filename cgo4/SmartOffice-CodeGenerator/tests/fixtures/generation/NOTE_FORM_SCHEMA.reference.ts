import { rule } from 'my-bs-controls';
import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { NoteValues } from '../model/NoteModel';

export const NOTE_FORM_SCHEMA: readonly SchemaFormFieldInput<NoteValues>[] = [
  {
    ColumnName: 'subject', TableId: 8440, ColumnId: 84402, PhysicalColumnName: 'Subject',
    ColumnHeader: 'Subject',
    LabelKey: 'Subject',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 200,
  },
  {
    ColumnName: 'noteHtml', TableId: 8440, ColumnId: 84405, PhysicalColumnName: 'NoteHtml', Layout: 'vertical',
    ColumnHeader: 'Note body',
    LabelKey: 'NoteBody',
    ControlType: 'RTE',
    IsRequired: true,
  },
];

export const NOTE_FORM_FIELDS = schemaToFieldDefinitions(NOTE_FORM_SCHEMA, {
  noteHtml: [
    {
      ...rule('maxLength', { max: 100_000 }),
      validate: ({ value, label, args }) =>
        String(value).length > args.max ? label + ' is too long.' : undefined,
    },
  ],
});
