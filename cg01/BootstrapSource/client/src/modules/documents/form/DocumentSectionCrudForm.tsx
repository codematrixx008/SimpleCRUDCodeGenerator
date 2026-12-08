import { BsComboboxControl } from 'my-bs-controls';
import { useCallback, useState } from 'react';
import {
  BsButtonControl,
  BsFilePreviewControl,
  BsFileUploadControl,
  BsInputControl,
  BsFieldScope,
  useBsForm,
  useBsMessages,
} from 'my-bs-controls';
import {
  useOwnedRecordEditor,
  type OwnedRecordEditorProps,
} from '../../../framework/sections/useOwnedRecordEditor';
import {
  DOCUMENT_FORM_FIELDS,
  DOCUMENT_FORM_SCHEMA,
  DOCUMENT_METADATA_FIELDS,
  type DocumentFormValues,
} from '../config/document.schema';
import { documentApi } from '../data/document.api';
import { emptyDocument, type DocumentRecord, type DocumentValues } from '../model/DocumentModel';

const toValues = (record: DocumentRecord): DocumentValues => ({
  title: record.title,
  documentTypeChoiceId: String(record.documentTypeChoiceId ?? ''),
});
const recordKey = (record: DocumentRecord) => String(record.documentId);

export function DocumentSectionCrudForm(
  props: OwnedRecordEditorProps<DocumentValues, DocumentRecord>,
) {
  const t = useBsMessages();
  const { owner, onCancelled } = props;
  const [file, setFile] = useState<File | null>(null);
  const editor = useOwnedRecordEditor(props, documentApi.get, toValues, file !== null);
  const [replacing, setReplacing] = useState(false);
  const { values, record, saving } = editor;
  const readOnly = !owner.canWrite;
  const documentId = editor.id;
  const documentVersion = record?.rowVersion;
  const loadPreview = useCallback(
    (signal: AbortSignal) => {
      if (!documentId) throw new Error('Document not selected.');
      return documentApi.loadContent(owner, documentId, signal);
    },
    [owner, documentId, documentVersion],
  );
  const previewType =
    record?.mimeType === 'application/pdf'
      ? 'FPR'
      : record?.mimeType === 'image/png' || record?.mimeType === 'image/jpeg'
        ? 'IPR'
        : undefined;
  const validation = useBsForm<DocumentFormValues>({
    values: { ...(values ?? emptyDocument), file },
    fields: record && !replacing ? DOCUMENT_METADATA_FIELDS : DOCUMENT_FORM_FIELDS,
    recordKey: editor.id ?? 'new',
    onFieldChange: (field, value) => {
      if (field === 'file') setFile(value as File | null);
      else editor.setField(field as keyof DocumentValues, String(value ?? ''));
    },
  });
  const fileLabel = replacing
    ? t('ReplacementFile', 'Replacement file')
    : t('DocumentFile', 'Document file');
  const canUpload = !readOnly && (!record || replacing);
  const fileInput = (
    <BsFileUploadControl
      controlType="DRZ"
      fieldName="file"
      label={fileLabel}
      disabled={saving}
      helpText={t('DocumentFileFormatsAndLimit', 'PDF, PNG or JPEG, up to 10 MiB.')}
      browseText={t('ChooseFile', 'Choose file')}
      replaceText={t('ChooseFile', 'Choose file')}
      removeText={t('Remove', 'Remove')}
      onRejected={() => setFile(null)}
    />
  );
  const title = editor.id
    ? readOnly
      ? t('ViewDocument', 'View Document')
      : t('EditDocument', 'Edit Document')
    : t('AddDocument', 'Add Document');
  return (
    <BsFieldScope
      schema={DOCUMENT_FORM_SCHEMA}
      form={{ form: validation, idPrefix: 'document' }}
      controls={{ reserveMessageSpace: false }}
    >
      <form
        className="bs-owned-record-editor"
        aria-label={title}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!values) return;
          if (replacing && record && editor.id) {
            const recordId = editor.id;
            void editor.submit(
              validation.validateFields(['file'], true).errors,
              () => documentApi.replace(owner, recordId, record.rowVersion, file!),
              recordKey,
              validation.setExternalErrors,
            );
            return;
          }
          const fields = record ? DOCUMENT_METADATA_FIELDS : DOCUMENT_FORM_FIELDS;
          const issues = validation.validateFields(
            fields.map((field) => field.field),
            true,
          ).errors;
          if (record && editor.id) {
            const recordId = editor.id;
            void editor.submit(
              issues,
              () => documentApi.update(owner, recordId, values, record.rowVersion),
              recordKey,
              validation.setExternalErrors,
            );
          } else {
            void editor.submit(
              issues,
              () => documentApi.create(owner, values, file!),
              recordKey,
              validation.setExternalErrors,
            );
          }
        }}
      >
        <h3>{title}</h3>
        {editor.loading && <p role="status">{t('LoadingRecord', 'Loading record')}</p>}
        {editor.message && <p role="alert">{editor.message}</p>}
        {!editor.loading && values && (
          <div className="app-section-fields">
            <BsInputControl
              fieldName="title"
              readOnly={readOnly || saving || replacing}
            />
            <BsComboboxControl fieldName="documentTypeChoiceId" disabled={readOnly || saving || replacing} />
            <div className="bs-owned-record-current-file">
              {record && editor.id ? (
                <>
                  {record.originalFileName} · {record.byteLength.toLocaleString()} B{' '}
                  <a href={documentApi.downloadUrl(owner, editor.id)} download>
                    {t('Download', 'Download')}
                  </a>
                  {previewType && (
                    <BsFilePreviewControl
                      key={editor.id + '-' + record.rowVersion}
                      controlType={previewType}
                      fileName={record.originalFileName}
                      loadFile={loadPreview}
                    />
                  )}
                </>
              ) : (
                <p role="status">{t('NoSavedDocumentFile', 'No saved document file.')}</p>
              )}
            </div>
            {canUpload ? fileInput : (
              <BsFileUploadControl
                controlType="DRZ"
                label={fileLabel}
                pendingFile={null}
                validationRegistration="presentation"
                disabled
                helpText={t('DocumentUploadUnavailable', 'File upload is unavailable in this mode.')}
                browseText={t('ChooseFile', 'Choose file')}
              />
            )}
          </div>
        )}
        <div className="bs-owned-record-actions">
          {!editor.loading && !values && (
            <BsButtonControl variant="secondary" onClick={editor.retry}>
              {t('Retry', 'Retry')}
            </BsButtonControl>
          )}
          {!readOnly && !editor.loading && values && (
            <>
              <BsButtonControl type="submit" variant="primary" loading={saving}>
                {replacing ? t('ReplaceFile', 'Replace file') : t('Save', 'Save')}
              </BsButtonControl>
              {record && !replacing && (
                <BsButtonControl
                  variant="secondary"
                  disabled={
                    saving ||
                    values.title !== record.title ||
                    values.documentTypeChoiceId !== String(record.documentTypeChoiceId ?? '')
                  }
                  onClick={() => setReplacing(true)}
                >
                  {t('ReplaceFile', 'Replace file')}
                </BsButtonControl>
              )}
              {replacing && (
                <BsButtonControl
                  variant="secondary"
                  disabled={saving}
                  onClick={() => {
                    setReplacing(false);
                    setFile(null);
                    validation.change('file');
                  }}
                >
                  {t('CancelReplacement', 'Cancel replacement')}
                </BsButtonControl>
              )}
            </>
          )}
          <BsButtonControl variant="secondary" disabled={saving} onClick={onCancelled}>
            {readOnly ? t('Close', 'Close') : t('Cancel', 'Cancel')}
          </BsButtonControl>
        </div>
      </form>
    </BsFieldScope>
  );
}
