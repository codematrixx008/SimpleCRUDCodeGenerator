import { lazy } from 'react';
import { approvedModules, moduleByKey } from '../../registry/moduleRegistry';
import type { EditorState } from './editor.types';
import type { ModuleEditorDefinition } from '../crudContracts';
const forms = new WeakMap<ModuleEditorDefinition, ReturnType<typeof lazy>>();
export function moduleEditor(editor: EditorState | null) {
  if (!editor) return undefined;
  return editor.moduleKey ? moduleByKey(editor.moduleKey)?.editor
    : approvedModules.find(module => module.editor?.kind === editor.kind)?.editor;
}
export function moduleEditorForm(definition?: ModuleEditorDefinition) {
  if (!definition?.loadForm) return undefined;
  let form = forms.get(definition);
  if (!form) { form = lazy(definition.loadForm); forms.set(definition, form); }
  return form;
}
