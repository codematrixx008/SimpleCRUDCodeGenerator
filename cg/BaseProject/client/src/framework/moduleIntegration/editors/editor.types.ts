export type GridKind = 'phones' | 'emails' | 'addresses';
export interface EditorState {
  /** Stable business identity; independent of legacy modal kind. */
  moduleKey?: string;
  title: string;
  kind: GridKind | 'household' | 'generic' | 'employee' | 'note';
  recordId?: string;
  initial: Record<string, string>;
  onSave: (values: Record<string, string>) => void | boolean | Promise<void | boolean>;
}
