import type { AppColumn } from '../../../../src/models/AppColumn';
import type { DesignerDocument } from '../../../../src/models/designer/DesignerDocument';

/** The snapshot endpoint uses the SQL-style Pascal-case contract. */
export type FormSchemaColumn = {
  [K in keyof AppColumn as Capitalize<K>]: AppColumn[K];
};

export interface FormSchemaSnapshot {
  Document: DesignerDocument;
  Columns: FormSchemaColumn[];
}

export interface FormSchemaTarget {
  tableId: number;
  relativePath: string;
  modelImport: string;
  modelType: string;
  schemaExport: string;
  fieldsExport: string;
  modelFields: readonly string[];
}

export interface GeneratedFormSchema {
  relativePath: string;
  content: string;
  fields: ReadonlyArray<Record<string, unknown>>;
}
