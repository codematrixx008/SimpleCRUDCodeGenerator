import { BsDialogBox } from 'my-bs-controls';
import type { CSSProperties, ReactNode } from 'react';

export interface RelatedEditorOptions {
  allowAdd?: boolean;
  allowEdit?: boolean;
  allowDelete?: boolean;
  width?: number;
  height?: number;
  position?: 'Center' | 'Right';
  showCloseButton?: boolean;
  closeOnEscape?: boolean;
  closeOnOutsideClick?: boolean;
}

interface RelatedSectionDialogProps {
  title: string;
  options?: RelatedEditorOptions;
  saving: boolean;
  onClose: () => void;
  children: ReactNode;
}

// The authoritative BsDialogBox owns focus, backdrop, accessibility and button behavior.
// Scoped presentation is additive and does not change other application dialogs.
export function RelatedSectionDialog({ title, options, saving, onClose, children }: RelatedSectionDialogProps) {
  const style = options?.height === undefined ? undefined : ({
    '--bs-related-dialog-height': `min(${options.height}px, 94vh)`,
  } as CSSProperties);
  return (
    <div className="bs-related-dialog-scope" style={style}
      data-position={options?.position ?? 'Center'}
      data-close-button={options?.showCloseButton !== false ? 'show' : 'hide'}
      onKeyDownCapture={event => {
        if (event.key === 'Escape' && options?.closeOnEscape === false) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}>
      <style>{`
        .bs-related-dialog-scope[data-position="Right"] > .Bs-overlay { justify-content: flex-end; }
        .bs-related-dialog-scope[data-close-button="hide"] > .Bs-overlay > .Bs-dialog-box > .Bs-dialog-header .modal-dialog-close { display: none; }
        .bs-related-dialog-scope > .Bs-overlay > .Bs-dialog-box { height: var(--bs-related-dialog-height, auto); }
        .bs-related-dialog-scope > .Bs-overlay > .Bs-dialog-box > .Bs-dialog-footer:empty { display: none; }
      `}</style>
      <BsDialogBox isOpen manageFocus wide
        title={title} message="" buttonConfig={[]}
        closeDisabled={saving} closeOnBackdrop={options?.closeOnOutsideClick === true}
        panelWidth={`min(${options?.width ?? 800}px, 94vw)`}
        panelClassName="bs-related-dialog-panel"
        onClose={onClose} onCancel={onClose} onConfirm={onClose}>
        {children}
      </BsDialogBox>
    </div>
  );
}
