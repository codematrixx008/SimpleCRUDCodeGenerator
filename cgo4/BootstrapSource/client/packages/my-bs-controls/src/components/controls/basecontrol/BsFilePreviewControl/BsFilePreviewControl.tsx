import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import type { BsControlType } from '../../shared/BsControlType';
import { isBsPreviewImage, useBsBlobUrl, type BsBlobLoader } from '../../shared/useBsBlobUrl';
import { BsButtonControl } from '../BsButtonControl/BsButtonControl';
import './BsFilePreviewControl.css';

export interface BsFilePreviewControlProps {
  controlType: Extract<BsControlType, 'FPR' | 'IPR'>;
  fileName: string;
  /** Memoize the loader for the displayed file. It is only called while the dialog is open. */
  loadFile: BsBlobLoader;
  onDownload?: () => void;
  disabled?: boolean;
}

const isPdf = (blob: Blob) => blob.type === 'application/pdf';

export function BsFilePreviewControl({
  controlType, fileName, loadFile, onDownload, disabled,
}: BsFilePreviewControlProps) {
  const text = useBsMessages();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [imageErrorUrl, setImageErrorUrl] = useState<string>();
  const image = controlType === 'IPR';
  const { url, failed, loading } = useBsBlobUrl(open ? loadFile : undefined, image ? isBsPreviewImage : isPdf);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  function close() {
    dialog.current?.close();
    setOpen(false);
  }

  const actionLabel = image ? text('PreviewImage', 'Preview image') : text('PreviewPdf', 'Preview PDF');
  const error = text('FilePreviewUnavailable', 'This file could not be previewed.');
  return (
    <>
      <BsButtonControl type="button" variant="secondary" size="sm" disabled={disabled}
        aria-haspopup="dialog" onClick={() => { setImageErrorUrl(undefined); setOpen(true); }}>
        {actionLabel}
      </BsButtonControl>
      {open && createPortal(
        <dialog ref={dialog} className="bs-file-preview-dialog" aria-labelledby={titleId}
          onCancel={event => { event.preventDefault(); close(); }}>
          <header>
            <h2 id={titleId}>{fileName}</h2>
            <BsButtonControl type="button" variant="secondary" size="sm" onClick={close}>
              {text('Close', 'Close')}
            </BsButtonControl>
          </header>
          {loading && <p role="status">{text('LoadingPreview', 'Loading preview…')}</p>}
          {(failed || (url && imageErrorUrl === url)) && <p role="alert">{error}</p>}
          {url && (image
            ? imageErrorUrl !== url && <img src={url} alt={fileName} onError={() => setImageErrorUrl(url)} />
            : <object type="application/pdf" data={url} aria-label={fileName}><p>{error}</p></object>)}
          {onDownload && (
            <footer>
              <BsButtonControl type="button" variant="secondary" size="sm" onClick={onDownload}>
                {text('Download', 'Download')}
              </BsButtonControl>
            </footer>
          )}
        </dialog>, document.body)}
    </>
  );
}
