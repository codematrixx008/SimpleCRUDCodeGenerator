import type { BsRichTextEditorHandle, BsRichTextEditorProps, RichTextDocument } from './BsRichTextEditor.types';

const document: RichTextDocument = { schemaVersion: 1, format: 'json', doc: { type: 'doc' } };
const direct: BsRichTextEditorProps = {
  value: '<p>Notes</p>',
  onValueChange(value, detail) {
    value.toUpperCase();
    detail.document.schemaVersion satisfies 1;
  },
};
const provider: BsRichTextEditorProps = { fieldName: 'notes', required: true };
const structured: BsRichTextEditorProps = {
  valueFormat: 'json',
  defaultValue: document,
  onValueChange(value, detail) {
    value.doc satisfies RichTextDocument['doc'];
    detail.value.schemaVersion satisfies 1;
  },
};
// @ts-expect-error A JSON editor must receive a versioned document.
const invalidValue: BsRichTextEditorProps = { valueFormat: 'json', value: '<p>Wrong format</p>' };
// @ts-expect-error JSON is opt-in.
const missingFormat: BsRichTextEditorProps = { value: document };
function useHandle(handle: BsRichTextEditorHandle) {
  handle.focus('end');
  handle.getHTML().toUpperCase();
  handle.getDocument().schemaVersion satisfies 1;
  // @ts-expect-error The handle exposes operations, not a mutable engine instance.
  handle.editor;
}
void [direct, provider, structured, invalidValue, missingFormat, useHandle];
