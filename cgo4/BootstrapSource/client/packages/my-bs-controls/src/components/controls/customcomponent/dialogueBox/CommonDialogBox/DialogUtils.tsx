// CommonDialogBox/DialogUtils.tsx
import React from "react";
import { createRoot, Root } from "react-dom/client";
import BsDialogBox, { DialogButtonConfig } from "./BsDialogBox";
import { eDialogButtonType } from "./eDialogButtonType";
import { ReactNode } from "react";
export interface OpenDialogBoxProps {
    title: string;
    message: string;
    content?: ReactNode;
    buttonConfig: DialogButtonConfig[];
    senderId?: string;
    manualCloseTriggered?: boolean;
    onClose: (senderId?: string) => void;
    onConfirm: (senderId?: string) => void;
    onCancel?: (senderId?: string) => void;
    onManualClose?: (senderId?: string) => void;
    children?: React.ReactNode;
}
let dialogRoot: Root | null = null;
let dialogContainer: HTMLElement | null = null;
const getOrCreateRoot = (): Root => {
    if (dialogRoot)
        return dialogRoot;
    if (!dialogContainer) {
        dialogContainer =
            document.getElementById("common-dialog-container") ?? document.createElement("div");
        dialogContainer.id = "common-dialog-container";
        document.body.appendChild(dialogContainer);
    }
    dialogRoot = createRoot(dialogContainer);
    return dialogRoot;
};
export const openDialog = ({ title, message, content,
    buttonConfig, senderId, manualCloseTriggered = false,
    onClose, onConfirm, onCancel, onManualClose,
    children, }: OpenDialogBoxProps) => {
    const root = getOrCreateRoot();
    const cleanup = () => {
        root.render(null);
    };
    const handleClose = () => {
        onClose(senderId);
        cleanup();
    };
    const handleConfirm = () => {
        onConfirm(senderId);
        cleanup();
    };
    const handleCancel = () => {
        if (onCancel) {
            onCancel(senderId);
        }
        cleanup();
    };
    const handleManualClose = () => {
        if (onManualClose) {
            onManualClose(senderId);
        }
        else if (onCancel) {
            onCancel(senderId);
        }
        else {
            onClose(senderId);
        }
        cleanup();
    };
    root.render(<BsDialogBox title={title} message={
        message} content={content} isOpen={true}
        manualCloseTriggered={manualCloseTriggered}
        onClose={handleClose} onConfirm={handleConfirm}
        onCancel={handleCancel} onManualClose={
        handleManualClose} buttonConfig={buttonConfig}
        />);
};
// Still in CommonDialogBox/DialogUtils.tsx
export function confirmDialog(message: string, title = "Confirm", content?: ReactNode): Promise<boolean> {
    return new Promise((resolve) => {
        openDialog({
            title,
            message,
            content,
            buttonConfig: [
                {
                    buttonType: eDialogButtonType.YES
                },
                {
                    buttonType: eDialogButtonType.NO
                }
            ],
            senderId: "confirm-dialog",
            onConfirm: () => resolve(true),
            onClose: () => resolve(false),
            onCancel: () => resolve(false),
            onManualClose: () => resolve(false)
        });
    });
}
/** Style hint for notify dialog. */
export type DialogStyle = "primary" | "warning" | "question";
/**
 * notifyDialog:
 * - Blocking-like custom dialog using openDialog.
 * - OK-only button.
 * - Returns Promise<void> so callers can await it.
 * - `style` can later be used to change appearance/icon.
 */
export function notifyDialog(message: string, title = "Notification", style: DialogStyle = "primary"): Promise<void> {
    // TODO later: use `style` to alter icon/colors/etc.
    return new Promise((resolve) => {
        openDialog({
            title,
            message,
            buttonConfig: [
                {
                    buttonType: eDialogButtonType.OK
                }
            ],
            senderId: `notify-dialog-${style}`,
            onConfirm: () => resolve(),
            onClose: () => resolve(),
            onCancel: () => resolve(),
            onManualClose: () => resolve()
        });
    });
}
export { eDialogButtonType };
export type { DialogButtonConfig };
// -----------------------------
// Confirmation dialog with explicit cancel support.
// -----------------------------
export type ConfirmWithCancelResult = "yes" | "no" | "cancel";
export type ConfirmWithCancelOptions = {
    title?: string;
    message: string;
    senderId?: string;
    yesLabel?: string;
    noLabel?: string;
    cancelLabel?: string;
};
/**
 * Generic Yes / No / Cancel dialog built on top of openDialog.
 * Uses your BsDialogBox + eDialogButtonType and resolves to the user's choice.
 */
export function confirmWithCancelDialog(options: ConfirmWithCancelOptions): Promise<ConfirmWithCancelResult> {
    const { title = "Unsaved changes", message,
        senderId = "confirm-with-cancel", yesLabel = "Yes",
        noLabel = "No", cancelLabel = "Cancel",
        } = options;
    const buttonConfig: DialogButtonConfig[] = [
        {
            buttonType: eDialogButtonType.YES, name: yesLabel
        },
        {
            buttonType: eDialogButtonType.NO, name: noLabel
        },
        {
            buttonType: eDialogButtonType.CANCEL, name: cancelLabel
        }
    ];
    return new Promise<ConfirmWithCancelResult>((resolve) => {
        openDialog({
            title,
            message,
            buttonConfig,
            senderId,
            // YES → save then continue
            onConfirm: () => resolve("yes"),
            // NO → continue without save
            onClose: () => resolve("no"),
            // Cancel/X button → stay
            onCancel: () => resolve("cancel"),
            // ESC / click-outside → treat as cancel
            onManualClose: () => resolve("cancel")
        });
    });
}
