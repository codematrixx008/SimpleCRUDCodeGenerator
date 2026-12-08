export interface NoteValues {
  subject: string;
  noteHtml: string;
}
export interface NoteRecord extends NoteValues {
  noteId: number;
  entityTypeId: number;
  entityId: string;
  rowVersion: string;
}
export const emptyNote: NoteValues = { subject: '', noteHtml: '' };
