export interface DocumentValues {
  title: string;
  documentTypeChoiceId: string;
}
export interface DocumentRecord {
  documentId: number;
  entityTypeId: number;
  entityId: string;
  title: string;
  documentTypeChoiceId: number | null;
  originalFileName: string;
  mimeType: string;
  byteLength: number;
  rowVersion: string;
}
export const emptyDocument: DocumentValues = { title: '', documentTypeChoiceId: '' };
