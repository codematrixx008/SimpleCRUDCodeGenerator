import type { BsNotify } from 'my-bs-controls';
import type { BsBusinessModule } from 'my-bs-controls/modules';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import type { EditorState } from './editors/editor.types';

/** Module identity is independent from first-level tab registration. */
export interface ModuleEditorProps {
  values: Record<string, string>;
  onChange: (name: string, value: string) => void;
  disabled?: boolean;
  errors?: Record<string, string>;
  showErrorMessages?: boolean;
}
export interface ModuleEditorDefinition {
  kind?: EditorState['kind'];
  fields?: readonly { name: string; label: string; choices?: readonly string[]; required?: boolean; multiline?: boolean }[];
  loadForm?: () => Promise<{ default: import('react').ComponentType<ModuleEditorProps> }>;
  validate?: (values: Record<string, string>, editing: boolean) => Record<string, string>;
}
export interface BusinessModuleIdentity extends BsBusinessModule {
  editor?: ModuleEditorDefinition;
}
export interface OwnerRef {
  moduleKey: string;
  recordId: string;
}
export type CrudOperation = 'created' | 'updated' | 'deleted';
export interface MutationCommittedEvent {
  moduleKey: string;
  owner: OwnerRef;
  operation: CrudOperation;
  recordIds: string[];
}
export interface CrudOperationError {
  moduleKey: string;
  owner: OwnerRef;
  operation: CrudOperation;
  cause: unknown;
}
export interface EmbeddedCrudSectionProps {
  owner: OwnerRef;
  readOnly?: boolean;
  /** Optional owner-specific port for embedding the same module outside the default app host. */
  runtime?: ModuleCrudRuntime;
  onMutationCommitted?: (event: MutationCommittedEvent) => void;
  onOperationError?: (error: CrudOperationError) => void;
  onSelectionChange?: (selectedIds: string[]) => void;
}
export interface CrudRow { id: string }
/** Module-owned public metadata. Navigation is optional, even for a full CRUD module. */
export interface EmbeddedCrudModule<Row extends CrudRow = CrudRow> extends BusinessModuleIdentity {
  capability: 'crud';
  editorKind: EditorState['kind'];
  columns: BsEnterpriseColumnConfig[];
  defaultValues: Readonly<Record<string, string>>;
  fromEditor: (id: string, values: Record<string, string>) => Row;
  toEditor: (row: Row) => Record<string, string>;
  validate: (record: Row) => string | null;
  idPrefix: string;
  singularLabel: string;
}
export type CrudUpdater = (rows: readonly CrudRow[]) => CrudRow[];
/** Port provided by the owning record's data adapter, not by the embedded module. */
export interface ModuleCrudRuntime {
  getRows: (owner: OwnerRef, moduleKey: string) => CrudRow[];
  commitRows: (owner: OwnerRef, moduleKey: string, update: CrudUpdater) => Promise<boolean>;
  canEdit: (owner: OwnerRef, moduleKey: string) => boolean;
  openEditor: (editor: EditorState) => boolean;
  notify: BsNotify;
}
