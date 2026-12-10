import Modal from '../ui/Modal';

interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export default function ConfirmDialog({
  open,
  title = 'Confirm',
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <Modal labelId="confirm-title" compact onClose={onClose}>
      <div className="modal-head">
        <div>
          <h3 id="confirm-title">{title}</h3>
        </div>
        <button className="icon-mini" title="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="dialog-body">
        <p className="muted">{message}</p>
      </div>
      <div className="modal-foot">
        <span className="grow" />
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn primary" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
