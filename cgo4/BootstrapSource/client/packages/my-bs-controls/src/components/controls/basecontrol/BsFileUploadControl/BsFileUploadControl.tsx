import { useBsControlBinding, bsFieldA11y, type BsFieldBindingProps } from "../BsCommon/BsFormBinding";
import { useBsControlDefaults } from "../BsCommon/BsControlConfig";
import React, { useCallback, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useBsMessages } from "../../../../localization/BsMessagesProvider";
import { BsButtonControl } from "../BsButtonControl/BsButtonControl";
import { BsFieldWrapper } from "../BsCommon/BsFieldWrapper";
import "./BsFileUploadControl.css";

export type ExistingFileReference = {
  fileId: number;
  fileName: string;
  contentType?: string | null;
  fileSize?: number | null;
};

export type BsFileUploadControlProps = BsFieldBindingProps & {
  id?: string;
  fieldName?: string;
  fieldClassName?: string;
  fieldLabelClassName?: string;
  showErrorMessages?: boolean;
  onFieldBlur?: (fieldName: string) => void;
  label?: React.ReactNode;
  required?: boolean;
  helpText?: React.ReactNode;
  errorText?: React.ReactNode;
  className?: string;
  accept?: string;
  maxSizeBytes?: number;
  disabled?: boolean;
  readOnly?: boolean;
  pendingFile?: File | null;
  existingFile?: ExistingFileReference | null;
  browseText?: string;
  replaceText?: string;
  removeText?: string;
  downloadText?: string;
  onFileChange?: (file: File | null) => void;
  multiple?: boolean;
  maxFiles?: number;
  onFilesChange?: (files: File[]) => void;
  onRemoveExisting?: () => void;
  onDownloadExisting?: () => void | Promise<void>;
  onRejected?: (message: string) => void;
};

const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;

function formatBytes(value?: number | null): string {
  if (!value || value <= 0) return "";
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

function acceptTokens(accept?: string): string[] {
  return String(accept ?? "")
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
}

function matchesAccept(file: File, accept?: string): boolean {
  const tokens = acceptTokens(accept);
  if (!tokens.length) return true;

  const fileName = file.name.toLowerCase();
  const mime = String(file.type ?? "").toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith(".")) return fileName.endsWith(token);
    if (token.endsWith("/*")) return mime.startsWith(token.slice(0, -1));
    return mime === token;
  });
}

export function BsFileUploadControl(originalProps: BsFileUploadControlProps) {
  const props = useBsControlBinding(originalProps, "file") as
    BsFileUploadControlProps & {
      dropZone?: true;
      __bsValidationReject?: (message: string) => void;
      __bsValidateCandidate?: (file: File) => string | undefined;
    };
  const {
  id,
  fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur,
  label = "File",
  required,
  helpText,
  errorText,
  className,
  accept,
  maxSizeBytes = DEFAULT_MAX_BYTES,
  disabled = false,
  readOnly = false,
  pendingFile,
  existingFile,
  browseText = "Choose File",
  replaceText = "Replace",
  removeText = "Remove",
  downloadText = "Download",
  onFileChange,
  onRemoveExisting,
  onDownloadExisting,
  onRejected,
  dropZone,
} = props;
  const text = useBsMessages();
  const defaults = useBsControlDefaults();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const locked = disabled || readOnly;
  const [dragOver, setDragOver] = useState(false);
  const visibleName = pendingFile?.name ?? existingFile?.fileName ?? "No file selected";
  const visibleSize = pendingFile?.size ?? existingFile?.fileSize ?? null;
  const hasAnyFile = Boolean(pendingFile || existingFile);

  const effectiveHelp = useMemo(() => {
    const parts: string[] = [];
    if (accept) parts.push(`Allowed: ${accept}`);
    if (maxSizeBytes > 0) parts.push(`Max: ${formatBytes(maxSizeBytes)}`);
    return parts.length ? parts.join(" · ") : undefined;
  }, [accept, maxSizeBytes]);

  const reject = useCallback((message: string) => {
    if (props.__bsValidationReject) props.__bsValidationReject(message);
    else setLocalError(message);
    onRejected?.(message);
  }, [onRejected, props.__bsValidationReject]);

  const choose = useCallback(() => {
    if (locked) return;
    inputRef.current?.click();
  }, [locked]);

  const selectFile = useCallback((file?: File) => {
    if (locked || !file) return;
    const candidateError = props.__bsValidateCandidate?.(file);
    if (candidateError) { reject(candidateError); return; }

    if (!matchesAccept(file, accept)) {
      reject(`File type is not allowed: ${file.name}`);
      return;
    }
    if (maxSizeBytes > 0 && file.size > maxSizeBytes) {
      reject(`File is too large. Maximum allowed size is ${formatBytes(maxSizeBytes)}.`);
      return;
    }

    setLocalError(null);
    onFileChange?.(file);
  }, [accept, locked, maxSizeBytes, onFileChange, props.__bsValidateCandidate, reject]);

  function selectFiles(files: FileList | null) {
    if (!files || locked) return;
    const list=Array.from(files);
    if (!props.multiple) { if(list.length>1){reject(text("ChooseOneFile","Choose one file at a time."));return;} selectFile(list[0]);return; }
    if(list.length>(props.maxFiles??5)){reject(text("TooManyFiles","Choose up to five files."));return;}
    for(const file of list) {
      const candidateError = props.__bsValidateCandidate?.(file);
      if (candidateError) { reject(candidateError); return; }
      if (!matchesAccept(file, accept) || (maxSizeBytes > 0 && file.size > maxSizeBytes)) {
        reject(text("FileTypeOrSizeInvalid", "One or more files have an invalid type or size."));
        return;
      }
    }
    setLocalError(null);props.onFilesChange?.(list);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    if (locked) return;
    selectFiles(event.dataTransfer.files);
  }

  const remove = useCallback(() => {
    if (locked) return;
    setLocalError(null);
    if (pendingFile) {
      onFileChange?.(null);
      return;
    }
    onRemoveExisting?.();
  }, [locked, onFileChange, onRemoveExisting, pendingFile]);

  const a11y = bsFieldA11y({ ...props, label, helpText: helpText ?? effectiveHelp, errorText: errorText ?? localError }, id!, defaults);
  delete a11y['aria-required']; // File validity belongs to the host; the accessible action is a button.
  return (
    <BsFieldWrapper
      id={id}
      fieldName={fieldName}
      fieldClassName={fieldClassName}
      fieldLabelClassName={fieldLabelClassName}
      showErrorMessages={showErrorMessages}
      onFieldBlur={onFieldBlur}
      label={label}
      required={required}
      helpText={helpText ?? effectiveHelp}
      errorText={errorText ?? localError}
      className={clsx("bs-file-upload-field", className)}
    >
      <div
        className={clsx("bs-file-upload", dropZone && "bs-file-upload-drop-zone",
          dropZone && dragOver && !locked && "bs-file-upload-drag-over",
          (errorText || localError) && "bs-file-upload-error", locked && "bs-file-upload-locked")}
        onDragOver={dropZone ? event => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = locked ? "none" : "copy";
          if (!locked) setDragOver(true);
        } : undefined}
        onDragLeave={dropZone ? event => {
          if (!(event.relatedTarget instanceof event.currentTarget.ownerDocument.defaultView!.Node) || !event.currentTarget.contains(event.relatedTarget)) {
            setDragOver(false);
          }
        } : undefined}
        onDrop={dropZone ? handleDrop : undefined}
      >
        {dropZone && !locked && <span className="bs-file-upload-drop-hint">
          {text("DropAFileHereOrBrowse", "Drop a file here or browse.")}
        </span>}
        <input
          ref={inputRef}
          id={`${id}-file`}
          name={fieldName}
          type="file"
          multiple={props.multiple}
          className="bs-file-upload-native"
          accept={accept}
          disabled={locked}
          onChange={event => {
            selectFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
          tabIndex={-1}
          aria-hidden="true"
        />

        <div id={locked ? id : undefined} role={locked ? "group" : undefined} {...(locked ? a11y : {})} className="bs-file-upload-summary" title={visibleName}>
          <span className="bs-file-upload-name">{visibleName}</span>
          {visibleSize ? <span className="bs-file-upload-size">{formatBytes(visibleSize)}</span> : null}
          {pendingFile ? <span className="bs-file-upload-pending">Pending save</span> : null}
        </div>

        <div className="bs-file-upload-actions">
          {!locked ? (
            <BsButtonControl id={id} {...a11y} aria-labelledby={originalProps['aria-labelledby'] ?? (props['aria-label'] ? undefined : `${id}-label ${id}-action`)} type="button" className="modal-custom-btndark btn-sm" onClick={choose}>
              <span id={`${id}-action`}>{hasAnyFile ? replaceText : browseText}</span>
            </BsButtonControl>
          ) : null}
          {!pendingFile && existingFile && onDownloadExisting ? (
            <BsButtonControl type="button" className="modal-custom-btndark btn-sm" onClick={() => void onDownloadExisting()}>
              {downloadText}
            </BsButtonControl>
          ) : null}
          {!locked && hasAnyFile && (pendingFile || onRemoveExisting) ? (
            <BsButtonControl type="button" className="modal-custom-btndark btn-sm" onClick={remove}>
              {removeText}
            </BsButtonControl>
          ) : null}
        </div>
      </div>
    </BsFieldWrapper>
  );
}

export default BsFileUploadControl;
