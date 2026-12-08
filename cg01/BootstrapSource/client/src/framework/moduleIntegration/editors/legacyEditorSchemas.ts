import type { EditorState } from './editor.types';
import type { ModuleEditorDefinition } from '../crudContracts';
type Fields = NonNullable<ModuleEditorDefinition['fields']>;
export const editorFormSpecs: Record<EditorState['kind'], Fields> = {
  phones: [], emails: [], addresses: [], household: [], employee: [], generic: [], note: [],
};
/** Compatibility dispatch only; business field definitions are supplied by the application. */
export function configureLegacyEditorSchemas(definitions: Partial<Record<EditorState['kind'], Fields>>) {
  Object.assign(editorFormSpecs, definitions);
}
