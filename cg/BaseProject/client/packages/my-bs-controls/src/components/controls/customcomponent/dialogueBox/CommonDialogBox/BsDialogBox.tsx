import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
// CommonDialogBox/BsDialogBox.tsx
import React, { ReactNode, useEffect, useRef } from "react";
import "./BsDialogBox.css";
import { eDialogButtonType } from "./eDialogButtonType";
import { BsButtonControl } from "../../../basecontrol";
import * as FiIcon from "react-icons/fi";
const Fix = FiIcon.FiX as unknown as React.ComponentType<any>;
export interface DialogButtonConfig {
    name?: string;
    buttonType: eDialogButtonType;
}
export interface DialogBoxProps {
    isOpen: boolean;
    title: string;
    message: string;
    content?: ReactNode;
    /** Optional authored footer, including disabled/loading standard buttons. */
    footerContent?: ReactNode;
    buttonConfig: DialogButtonConfig[];
    manualCloseTriggered?: boolean;
    onClose: () => void;
    onConfirm: () => void;
    onCancel?: () => void;
    onManualClose?: () => void;
    children?: React.ReactNode;
    /** Opt-in for grid chooser; legacy compact dialogs keep their existing behavior. */
    wide?: boolean;
    manageFocus?: boolean;
    closeOnBackdrop?: boolean;
    closeDisabled?: boolean;
    panelWidth?: string;
    panelClassName?: string;
}
const BsDialogBox: React.FC<DialogBoxProps> = ({
    title, message, content, footerContent, isOpen, manualCloseTriggered = false,
    onClose, onConfirm, onCancel, onManualClose,
    buttonConfig, children, wide = false, manageFocus = false, closeOnBackdrop = false, closeDisabled = false, panelWidth, panelClassName, }) => {
  const uiText = useBsMessages();
    const panel = useRef<HTMLDivElement>(null);
    const manualCloseHandled = useRef(false);
    const isTopDialog = () => {
        const dialogs = document.querySelectorAll('.Bs-dialog-box');
        return dialogs[dialogs.length - 1] === panel.current;
    };
    useEffect(() => { if (!isOpen || !manageFocus) return; const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null; panel.current?.focus(); return () => { if (origin?.isConnected) origin.focus(); }; }, [isOpen, manageFocus]);
    useEffect(() => {
        if (!isOpen || manageFocus || closeDisabled)
            return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape" && !event.defaultPrevented && !event.isComposing && isTopDialog()) {
                event.preventDefault();
                event.stopPropagation();
                if (onManualClose)
                    onManualClose();
                else if (onCancel)
                    onCancel();
                else
                    onClose();
            }
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [
        isOpen, manageFocus, closeDisabled, onManualClose, onCancel, onClose
    ]);
    useEffect(() => {
        if (!manualCloseTriggered || !isOpen) manualCloseHandled.current = false;
        else if (!manualCloseHandled.current && onManualClose && !closeDisabled) {
            manualCloseHandled.current = true;
            onManualClose();
        }
    }, [
        manualCloseTriggered, onManualClose, closeDisabled, isOpen
    ]);
    if (!isOpen)
        return null;
    return (<div className="Bs-overlay" onMouseDown={closeOnBackdrop && !closeDisabled ? event => {
      if (event.target === event.currentTarget) (onManualClose ?? onCancel ?? onClose)();
    } : undefined}>
      <div className={['Bs-dialog-box', panelClassName].filter(Boolean).join(' ')} ref={panel} role={manageFocus ? 'dialog' : undefined} aria-modal={manageFocus || undefined} aria-label={manageFocus ? title : undefined} tabIndex={manageFocus ? -1 : undefined}
        style={wide || panelWidth ? { width: panelWidth ?? 'min(1100px, 94vw)', maxHeight: '94vh', overflow: 'auto' } : undefined}
        onKeyDown={manageFocus ? event => {
          if (event.defaultPrevented || event.nativeEvent.isComposing || !isTopDialog() || (event.target instanceof Element && event.target.closest('[role="dialog"]') !== panel.current)) return;
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!closeDisabled) (onManualClose ?? onCancel ?? onClose)(); }
          if (event.key === 'Tab') {
            const nodes = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]') ?? []).filter(node => node.getClientRects().length > 0 && node.tabIndex >= 0);
            const first = nodes[0], last = nodes[nodes.length - 1];
            if (!first) { event.preventDefault(); return; }
            if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          }
        } : undefined}>
        <div className="Bs-dialog-header">
          <h2 className="Bs-dialog-title">{title}</h2>
          {/* <BsButtonControl
          className="Bs-dialog-close"
          onClick={() => {
            if (onManualClose) onManualClose();
            else if (onCancel) onCancel();
            else onClose();
          }}
        >
          X
        </BsButtonControl> */}
          <BsButtonControl
    // onClick={onClose}
    onClick={() => {
            if (onManualClose)
                onManualClose();
            else if (onCancel)
                onCancel();
            else
                onClose();
        }} disabled={closeDisabled} className="btn btn-light mini-modal-close-btn modal-dialog-close" aria-label={uiText("Close", "Close")} size="sm">
            <Fix />
          </BsButtonControl>
        </div>

        <div className="Bs-dialog-body">
          <div className="Bs-dialog-content">
            {message && <p className="Bs-dialog-message">{message}</p>}
            {content && <div className="Bs-dialog-content">{content}</div>}
            {children}
          </div>
        </div>

        <div className="Bs-dialog-footer">
          {footerContent ?? buttonConfig.map((elem) => {
            const key = elem.buttonType;
            const label = elem.name && elem.name.length > 0
                ? elem.name
                : elem.buttonType.toString();
            switch (elem.buttonType) {
                case eDialogButtonType.YES:
                    return (<BsButtonControl key={key} className="modal-custom-btn btn-sm" onClick={onConfirm}>
                    {label}
                  </BsButtonControl>);
                case eDialogButtonType.NO:
                    return (<BsButtonControl key={key} className="modal-custom-btndark btn-sm" onClick={onClose}>
                    {label}
                  </BsButtonControl>);
                case eDialogButtonType.OK:
                    return (<BsButtonControl key={key} className="modal-custom-btn btn-sm" onClick={onConfirm}>
                    {label}
                  </BsButtonControl>);
                case eDialogButtonType.CANCEL:
                    return (<BsButtonControl key={key} className="modal-custom-btndark btn-sm" onClick={onCancel}>
                    {label}
                  </BsButtonControl>);
                default:
                    return null;
            }
        })}
        </div>
      </div>
    </div>);
};
export default BsDialogBox;
