import { CheckCircle, CircleX, AlertTriangle, Info, X } from 'lucide-react';
import type { BsToastKind } from '../../basecontrol/BsToastQueue';
interface ToastMessageProps { message: string; onDismiss: () => void; kind?: BsToastKind; title?: string; dismissLabel?: string }
export function BsToastMessage({ message, onDismiss, kind = 'info', title, dismissLabel = 'Dismiss message' }: ToastMessageProps) {
  const Icon = { success: CheckCircle, error: CircleX, warning: AlertTriangle, info: Info }[kind];
  return message ? <div className={`toast-message toast-message--${kind}`} data-toast-kind={kind}>
    <Icon size={16} aria-hidden="true" />
    <div className="bs-toast-text" role={kind === 'error' ? 'alert' : 'status'} aria-atomic="true">{title && <strong>{title}: </strong>}{message}</div>
    <button type="button" aria-label={dismissLabel} onClick={onDismiss}><X size={14} aria-hidden="true"/></button>
  </div> : null;
}
