import { useRef } from 'react';
import { BsEntityEditorDialog } from 'my-bs-controls';
import { moduleEditor, moduleEditorForm } from '../../../framework/moduleIntegration/editors/moduleEditors';
import { useDataCapabilities } from '../../../framework/data/useDataCapabilities';
import { editorFormSpecs } from '../../../framework/moduleIntegration/editors/legacyEditorSchemas.ts';
import type { EditorState } from '../../../framework/moduleIntegration/editors/editor.types';
export function AppEntityEditorHost(props: {
  editor: EditorState | null; onClose: () => void; onRequestClose?: () => Promise<boolean>;
  onAfterSave?: () => Promise<boolean>; onSaveError?: (error: unknown) => void; showErrorMessages?: boolean;
}) {
  const lifetime=useRef({editor:props.editor,sequence:0});
  if(lifetime.current.editor!==props.editor){lifetime.current.editor=props.editor;lifetime.current.sequence++;}
  const { editor } = props, definition = moduleEditor(editor), capabilities = useDataCapabilities();
  const fields = !editor ? [] : definition?.fields ? definition.fields
    : editor.kind === 'generic' ? Object.keys(editor.initial).filter(key => key !== 'id')
      .map(name => ({ name, label: name.replace(/([A-Z])/g, ' $1').replace(/^./, character => character.toUpperCase()) }))
      : editorFormSpecs[editor.kind];
  return <BsEntityEditorDialog {...props} editor={editor?{...editor,sessionKey:`app-editor:${lifetime.current.sequence}`}:null} fields={fields} Form={moduleEditorForm(definition)}
    validate={definition?.validate} writable={capabilities.writable}
    controlMode={editor?.kind === 'phones' ? 'controls' : 'native'} idPrefix={editor?.kind === 'phones' ? 'bs-phone' : 'bs-editor'} />;
}
