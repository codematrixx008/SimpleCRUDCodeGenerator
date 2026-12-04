import {
  BsButtonControl,
  BsInputControl,
  BsRichTextEditor,
  BsFieldScope,
  useBsForm,
  useBsMessages,
} from 'my-bs-controls';
import {
  useOwnedRecordEditor,
  type OwnedRecordEditorProps,
} from '../../../framework/sections/useOwnedRecordEditor';
import { NOTE_FORM_FIELDS, NOTE_FORM_SCHEMA } from '../config/note.schema';
import { noteApi } from '../data/note.api';
import { emptyNote, type NoteRecord, type NoteValues } from '../model/NoteModel';

const toValues = ({ subject, noteHtml }: NoteRecord): NoteValues => ({ subject, noteHtml });
const recordKey = (record: NoteRecord) => String(record.noteId);

export function NoteSectionCrudForm(props: OwnedRecordEditorProps<NoteValues, NoteRecord>) {
  const t = useBsMessages();
  const editor = useOwnedRecordEditor(props, noteApi.get, toValues);
  const { owner, onCancelled } = props;
  const { values, record, saving } = editor;
  const readOnly = !owner.canWrite;
  const validation = useBsForm({
    values: values ?? emptyNote,
    fields: NOTE_FORM_FIELDS,
    recordKey: editor.id ?? 'new',
    onFieldChange: (field, value) =>
      editor.setField(field as keyof NoteValues, String(value ?? '')),
  });
  const title = editor.id
    ? readOnly
      ? t('ViewNote', 'View Note')
      : t('EditNote', 'Edit Note')
    : t('AddNote', 'Add Note');

  return (
    <BsFieldScope
      schema={NOTE_FORM_SCHEMA}
      form={{ form: validation, idPrefix: 'note' }}
      controls={{ reserveMessageSpace: false }}
    >
      <form
        className="bs-owned-record-editor"
        aria-label={title}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!values) return;
          const recordId = editor.id;
          void editor.submit(
            validation.validateFields(
              NOTE_FORM_FIELDS.map((field) => field.field),
              true,
            ).errors,
            () =>
              record && recordId
                ? noteApi.update(owner, recordId, values, record.rowVersion)
                : noteApi.create(owner, values),
            recordKey,
            validation.setExternalErrors,
          );
        }}
      >
        <h3>{title}</h3>
        {editor.loading && <p role="status">{t('LoadingRecord', 'Loading record')}</p>}
        {editor.message && <p role="alert">{editor.message}</p>}
        {!editor.loading && values && (
          <div className="app-section-fields">
            <BsInputControl fieldName="subject" readOnly={readOnly || saving} />
            <BsRichTextEditor
              fieldName="noteHtml"
              valueFormat="html"
              mode="compact"
              readOnly={readOnly || saving}
              allowImageUrls={false}
            />
          </div>
        )}
        <div className="bs-owned-record-actions">
          {!editor.loading && !values && (
            <BsButtonControl variant="secondary" onClick={editor.retry}>
              {t('Retry', 'Retry')}
            </BsButtonControl>
          )}
          {!readOnly && !editor.loading && values && (
            <BsButtonControl type="submit" variant="primary" loading={saving}>
              {t('Save', 'Save')}
            </BsButtonControl>
          )}
          <BsButtonControl variant="secondary" disabled={saving} onClick={onCancelled}>
            {readOnly ? t('Close', 'Close') : t('Cancel', 'Cancel')}
          </BsButtonControl>
        </div>
      </form>
    </BsFieldScope>
  );
}
