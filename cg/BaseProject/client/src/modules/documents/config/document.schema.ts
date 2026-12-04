import { APP_CHOICE_GROUP_IDS } from '../../../framework/dropdowns/choices/appChoiceGroupIds';
import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { DocumentValues } from '../model/DocumentModel';

export type DocumentFormValues = DocumentValues & { file: File | null };

export const DOCUMENT_FORM_SCHEMA: readonly SchemaFormFieldInput<DocumentFormValues>[] = [
  {
    ColumnName: 'title', TableId: 8430, ColumnId: 84302, PhysicalColumnName: 'Title',
    ColumnHeader: 'Document title',
    LabelKey: 'DocumentTitle',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 200,
  },
  {
    ColumnName: 'documentTypeChoiceId', TableId: 8430, ColumnId: 84303, PhysicalColumnName: 'DocumentTypeChoiceId', PlaceholderKey: 'NoDocumentType', Placeholder: 'No document type', ChoiceGroupId: APP_CHOICE_GROUP_IDS.documentType, ChoiceValueMode: 'id', ActionKey: 'manage.appChoices',
    ColumnHeader: 'Document type',
    LabelKey: 'DocumentType',
    ControlType: 'CMB',
  },
  {
    ColumnName: 'file', IsVirtual: true,
    ColumnHeader: 'Document file',
    LabelKey: 'DocumentFile',
    ControlType: 'DRZ',
    IsRequired: true,
    Accept: '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg',
    MaxSizeBytes: 10 * 1024 * 1024,
  },
];

export const DOCUMENT_FORM_FIELDS = schemaToFieldDefinitions(DOCUMENT_FORM_SCHEMA);
export const DOCUMENT_METADATA_FIELDS = DOCUMENT_FORM_FIELDS.filter(
  (field) => field.field !== 'file',
);
