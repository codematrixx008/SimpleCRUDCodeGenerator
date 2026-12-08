import { useBsControlBinding } from "../BsCommon/BsFormBinding";
import { useCallback } from "react";
import { useBsBlobUrl } from "../../shared/useBsBlobUrl";
import { BsFileUploadControl,type BsFileUploadControlProps } from "../BsFileUploadControl/BsFileUploadControl";
import "./BsImageUploadControl.css";

export type BsImageUploadControlProps = Omit<BsFileUploadControlProps, "accept"> & {
  accept?: string;
  loadExistingPreview?: () => Promise<Blob>;
};

const DEFAULT_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

export function BsImageUploadControl(props: BsImageUploadControlProps) {
  const {
  accept = DEFAULT_IMAGE_ACCEPT,
  maxSizeBytes = 5 * 1024 * 1024,
  pendingFile,
  existingFile,
  loadExistingPreview,
  ...rest
} = useBsControlBinding({ ...props, accept: props.accept ?? DEFAULT_IMAGE_ACCEPT, maxSizeBytes: props.maxSizeBytes ?? 5 * 1024 * 1024 }, "file", "image-upload");
  const existingId = existingFile?.fileId;
  const load = useCallback(async () => {
    if (pendingFile) return pendingFile;
    if (loadExistingPreview) return loadExistingPreview();
    throw new Error("Image preview unavailable.");
  }, [existingId, loadExistingPreview, pendingFile]);
  const shouldPreview = pendingFile ? pendingFile.type.startsWith("image/") : existingId !== undefined && loadExistingPreview;
  const { url: previewUrl } = useBsBlobUrl(shouldPreview ? load : undefined);

  return (
    <div className="bs-image-upload-control">
      {previewUrl ? (
        <div className="bs-image-upload-preview-wrap">
          <img className="bs-image-upload-preview" src={previewUrl} alt={String(rest.label ?? "Selected image")} />
        </div>
      ) : null}
      <BsFileUploadControl
        {...rest}
        validationRegistration="presentation"
        aria-labelledby={props['aria-labelledby']}
        aria-label={props['aria-label'] ?? props.ariaLabel}
        pendingFile={pendingFile}
        existingFile={existingFile}
        accept={accept}
        maxSizeBytes={maxSizeBytes}
      />
    </div>
  );
}

export default BsImageUploadControl;
