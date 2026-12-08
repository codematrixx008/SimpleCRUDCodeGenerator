import { EmployeeFileVersionsSection } from './EmployeeFileVersionsSection';
import type { BsSectionShellProps } from 'my-bs-controls';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BsFilePreviewControl,
  BsFileUploadControl,
  BsImageUploadControl,
  BsSectionForm,
  useBsMessages,
  useBsNotify,
  type ExistingFileReference,
} from 'my-bs-controls';
import { useDataCapabilities } from '../../../framework/data/useDataCapabilities';
import {
  downloadEmployeeFile,
  loadEmployeeFile,
  loadEmployeeFileContent,
  uploadEmployeeFile,
} from '../data/employeeFiles.api';
import { EMPLOYEE_FILE_RULES } from '../config/employee.schema';

function EmployeeUpload({
  kind,
  id,
  onChange,
  readOnly,
}: {
  kind: 'photo' | 'resume';
  id: number | null;
  onChange: (id: number | null) => void;
  readOnly: boolean;
}) {
  const t = useBsMessages();
  const notify = useBsNotify();
  const [metadata, setMetadata] = useState<ExistingFileReference>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (id == null) return;
    const request = new AbortController();
    void loadEmployeeFile(id, request.signal)
      .then((file) => {
        if (!request.signal.aborted) setMetadata(file);
      })
      .catch((error) => {
        if (!request.signal.aborted) setError(String(error));
      });
    return () => request.abort();
  }, [id]);
  const selected = metadata?.fileId === id ? metadata : undefined;
  const loadPreview = useCallback(
    (signal: AbortSignal) => {
      if (id == null) throw new Error('File not selected.');
      return loadEmployeeFileContent(id, signal);
    },
    [id],
  );
  const download = selected
    ? () => downloadEmployeeFile(selected).then(() => notify.info(t('DownloadStarted', 'Download started.'))).catch(() => notify.error(t('FileDownloadFailed', 'File download failed.')))
    : undefined;
  const upload = async (file: File | null) => {
    if (!file || readOnly || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setError('');
    setBusy(true);
    try {
      const saved = await uploadEmployeeFile(kind, file, request.signal);
      if (request.signal.aborted) return;
      setMetadata(saved);
      onChange(saved.fileId);
      notify.success(t('FileUploadCompleted', 'File uploaded.'));
    } catch {
      if (!request.signal.aborted) notify.error(t('FileUploadFailed', 'File upload failed.'));
    } finally {
      if (pending.current === request) pending.current = undefined;
      if (!request.signal.aborted) setBusy(false);
    }
  };
  const props = {
    disabled: busy,
    readOnly,
    ...EMPLOYEE_FILE_RULES[kind],
    label: t(EMPLOYEE_FILE_RULES[kind].labelKey, EMPLOYEE_FILE_RULES[kind].label),
    pendingFile: null,
    existingFile: selected,
    onFileChange: (file: File | null) => {
      void upload(file);
    },
    onRemoveExisting: () => onChange(null),
    onDownloadExisting: download,
    onRejected: (message: string) => notify.error(message),
  };
  return (
    <>
      {kind === 'photo' ? (
        <BsImageUploadControl {...props} controlType="IUP" />
      ) : (
        <BsFileUploadControl {...props} controlType="FUP" />
      )}
      {selected && (
        <div className="mt-1">
          <BsFilePreviewControl
            key={selected.fileId}
            controlType={kind === 'photo' ? 'IPR' : 'FPR'}
            fileName={selected.fileName}
            loadFile={loadPreview}
            onDownload={download}
          />
        </div>
      )}
      {busy && <p role="status">{t('Uploading', 'Uploading…')}</p>}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function EmployeeFilesSection({
  photoId,
  resumeId,
  onPhoto,
  onResume,
  employeeId,
  appSectionId,
}: Pick<BsSectionShellProps, 'appSectionId'> & {
  photoId: number | null;
  resumeId: number | null;
  onPhoto: (id: number | null) => void;
  onResume: (id: number | null) => void;
  employeeId?: string;
}) {
  const t = useBsMessages();
  const { writable } = useDataCapabilities();
  return (
    <BsSectionForm
      title={t('Files', 'Files')}
      sectionId="employee-files"
      bodyClassName="app-section-fields"
      appSectionId={appSectionId}
      collapsible
      keepMounted
    >
      <EmployeeUpload
        key={'photo-' + (employeeId ?? 'new')}
        kind="photo"
        id={photoId}
        onChange={onPhoto}
        readOnly={!writable}
      />
      <EmployeeUpload
        key={'resume-' + (employeeId ?? 'new')}
        kind="resume"
        id={resumeId}
        onChange={onResume}
        readOnly={!writable}
      />
      <EmployeeFileVersionsSection employeeId={employeeId} onPhoto={onPhoto} onResume={onResume} />
    </BsSectionForm>
  );
}
