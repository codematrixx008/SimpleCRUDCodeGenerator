import React, { forwardRef, useEffect, useLayoutEffect, useImperativeHandle, useRef, useState, } from "react";
import ReactDOM from "react-dom";
import type { ShowPopupArgs } from "./types";
// ---------------------- types ----------------------
export type RectSnapshot = {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
};
export type PopupEventType = "enter" | "leave" | "focus";
export interface PopupCellPayload<Row = any> {
    eventType: PopupEventType;
    timestamp: number;
    row: Row;
    rowIndex: number;
    columnKey: string;
    columnDef?: any;
    value: any;
    diffs?: Record<string, any> | undefined;
    anchorRect?: RectSnapshot | null;
}
// Imperative handle exposed to parent via ref
export type PopupHandle<T = any> = {
    show: (args: ShowPopupArgs<T> | null) => void;
    close: () => void;
};
// ---------------------- component ----------------------
export interface CellPopupProps {
    width?: number;
    offset?: {
        x?: number;
        y?: number;
    };
    preferPlacement?: "auto" | "top" | "bottom";
    /**
     * Optional override renderer for content.
     * Receives payload (PopupCellPayload) or null.
     */
    renderContent?: (payload: PopupCellPayload<any> | null) => React.ReactNode;
    // Optional configuration
    showDelayMs?: number;
    hideDelayMs?: number;
}
const DEFAULT_WIDTH = 260;
const DEFAULT_SHOW_DELAY = 0;
const DEFAULT_HIDE_DELAY = 140;
const computeRectFromArgs = (args?: ShowPopupArgs<any> | null): RectSnapshot | null => {
    if (!args)
        return null;
    // prefer anchorRect if grid sends it (optional)
    const maybeRect = (args as any).anchorRect as RectSnapshot | undefined | null;
    if (maybeRect)
        return maybeRect;
    // otherwise try anchorEl or event.currentTarget
    try {
        const anchorEl = (args as any).anchorEl as HTMLElement | undefined | null;
        const eventTarget = (args?.event?.currentTarget as HTMLElement | undefined | null) ?? null;
        const el = anchorEl ?? eventTarget;
        if (el && typeof el.getBoundingClientRect === "function") {
            const r = el.getBoundingClientRect();
            return {
                top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height
            };
        }
    }
    catch {
        // element removed via virtualization; fallthrough to null
    }
    return null;
};
const deriveEventType = (args?: ShowPopupArgs<any> | null): PopupEventType => {
    const nativeType = args?.event?.type ?? "";
    if (nativeType === "mouseenter" || nativeType === "mouseover")
        return "enter";
    if (nativeType === "mouseleave" || nativeType === "mouseout")
        return "leave";
    if (nativeType === "focus" || nativeType === "focusin")
        return "focus";
    return "enter";
};
const DefaultContent: React.FC<{
    payload: PopupCellPayload<any> | null;
}> = ({ payload }) => {
    if (!payload)
        return null;
    const row = payload.row ?? {};
    const diffs = payload.diffs ?? null;
    const title = typeof row === "object" ? row?.name ?? row?.title ?? String(row?.id ?? "Record") : String(payload.value ?? "");
    return (<div style={{
        display: "flex", flexDirection: "column", gap: 8
    }}>
      <div style={{
        display: "flex", gap: 12, alignItems: "center"
    }}>
        <div style={{
            width: 48,
            height: 48,
            borderRadius: 999,
            background: "#0ea5e9",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            fontWeight: 700,
            fontSize: 18,
            flexShrink: 0
        }}>
          {String(title).charAt(0).toUpperCase() || "U"}
        </div>

        <div style={{
        minWidth: 0
    }}>
          <div style={{
            fontSize: 15,
            fontWeight: 700,
            color: "#111827",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis"
        }} title={String(title)}>
            {title}
          </div>

          <div style={{
        marginTop: 6, fontSize: 13, color: "#6b7280"
    }}>
            {row?.isActive !== undefined ? (row?.isActive ? "Active" : "Inactive") : null}
            {(row?.createdDt ?? row?.createdDate) ? ` • Created: ${new Date(row.createdDt ?? row.createdDate).toLocaleDateString()}` : null}
          </div>
        </div>
      </div>

      <div style={{
        display: "flex", gap: 12, fontSize: 13, color: "#374151"
    }}>
        {row?.employeeCount !== undefined && <div><strong>Employees</strong>: {row.employeeCount}</div>}
        {row?.id !== undefined && <div><strong>ID</strong>: {row.id}</div>}
        {payload.value !== undefined && payload.value !== title && <div><strong>Value</strong>: {
            String(payload.value)}</div>}
      </div>

      {diffs && typeof diffs === "object" && Object.keys(diffs).length > 0 && (<div style={{
            marginTop: 6
        }}>
          <div style={{
            fontSize: 13, fontWeight: 600, color: "#111827"
        }}>Changes</div>
          <div style={{
            marginTop: 6, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6
        }}>
            {Object.entries(diffs).map(([k, v]) => (<div key={k} style={{
                background: "#fafafa", padding: 8, borderRadius: 6, border: "1px solid #eee"
            }}>
                <div style={{
                fontSize: 12, color: "#6b7280"
            }}>{k}</div>
                <div style={{
                fontSize: 13, marginTop: 4
            }}>
                  <span style={{
                color: "#ef4444", marginRight: 8
            }}>{(v as any)?.old ?? "—"}</span>
                  <span style={{
                color: "#10b981"
            }}>{(v as any)?.new ?? "—"}</span>
                </div>
              </div>))}
          </div>
        </div>)}
    </div>);
};
// Actual popup component with imperative handle
const CellPopupInner = forwardRef<PopupHandle, CellPopupProps>((props, ref) => {
    const { width = DEFAULT_WIDTH, offset = {
        x: 0, y: 0
    }, preferPlacement = "auto", renderContent,
        showDelayMs = DEFAULT_SHOW_DELAY, hideDelayMs = DEFAULT_HIDE_DELAY,
        } = props;
    // internal open state and payload
    const [open, setOpen] = useState(false);
    const [payload, setPayload] = useState<PopupCellPayload<any> | null>(null);
    // timers
    const showTimer = useRef<number | null>(null);
    const hideTimer = useRef<number | null>(null);
    // positioning
    const popupRef = useRef<HTMLDivElement | null>(null);
    const rafRef = useRef<number | null>(null);
    const [position, setPosition] = useState<{
        top: number;
        left: number;
        placement: "top" | "bottom";
    }>({
        top: 0,
        left: -9999,
        placement: "top"
    });
    const [arrowLeft, setArrowLeft] = useState<number | null>(null);
    // cleanup on unmount
    useEffect(() => {
        return () => {
            if (showTimer.current) {
                window.clearTimeout(showTimer.current);
                showTimer.current = null;
            }
            if (hideTimer.current) {
                window.clearTimeout(hideTimer.current);
                hideTimer.current = null;
            }
            if (rafRef.current) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
        };
    }, []);
    // Expose show/close imperatively
    useImperativeHandle(ref, (): PopupHandle => ({
        show: (args: ShowPopupArgs<any> | null) => {
            // call internal handler (mirrors your previous DepartmentList logic)
            if (args === null) {
                // schedule hide
                if (showTimer.current) {
                    window.clearTimeout(showTimer.current);
                    showTimer.current = null;
                }
                if (hideTimer.current)
                    window.clearTimeout(hideTimer.current as number);
                hideTimer.current = window.setTimeout(() => {
                    setOpen(false);
                    setPayload(null);
                    hideTimer.current = null;
                }, hideDelayMs) as unknown as number;
                return;
            }
            // clear pending hide
            if (hideTimer.current) {
                window.clearTimeout(hideTimer.current);
                hideTimer.current = null;
            }
            if (showTimer.current) {
                window.clearTimeout(showTimer.current);
                showTimer.current = null;
            }
            const eventType = deriveEventType(args);
            const rectSnapshot = computeRectFromArgs(args);
            const pl: PopupCellPayload<any> = {
                eventType,
                timestamp: Date.now(),
                row: args.row,
                rowIndex: args.rowIndex,
                columnKey: args.columnKey,
                columnDef: args.columnDef,
                value: args.value,
                diffs: (args as any).diffs ?? (args.row as any)?.__diffs ?? undefined,
                anchorRect: rectSnapshot
            };
            // schedule show
            showTimer.current = window.setTimeout(() => {
                setPayload(pl);
                setOpen(true);
                showTimer.current = null;
            }, showDelayMs) as unknown as number;
        },
        close: () => {
            if (showTimer.current) {
                window.clearTimeout(showTimer.current);
                showTimer.current = null;
            }
            if (hideTimer.current) {
                window.clearTimeout(hideTimer.current);
                hideTimer.current = null;
            }
            setOpen(false);
            setPayload(null);
        }
    }), [
        showDelayMs, hideDelayMs
    ]);
    // compute position when open or payload changes
    useLayoutEffect(() => {
        if (!open)
            return;
        const compute = () => {
            const margin = 12;
            const popupEl = popupRef.current;
            const popupRect = popupEl ? popupEl.getBoundingClientRect() : {
                width, height: 120
            };
            const rect = payload?.anchorRect ?? null;
            if (!rect) {
                const left = Math.max(margin, Math.round((window.innerWidth - width) / 2) + (offset.x ?? 0));
                const top = Math.max(margin, Math.round((window.innerHeight - popupRect.height) / 2) + (offset.y ?? 0));
                setArrowLeft(null);
                setPosition({
                    top, left, placement: "top"
                });
                return;
            }
            let placement: "top" | "bottom" = "top";
            if (preferPlacement === "top")
                placement = "top";
            else if (preferPlacement === "bottom")
                placement = "bottom";
            else {
                const spaceAbove = rect.top;
                const spaceBelow = window.innerHeight - rect.bottom;
                placement = spaceAbove > popupRect.height + margin ? "top" : "bottom";
            }
            let left = Math.round(rect.left + (offset.x ?? 0));
            if (left + popupRect.width > window.innerWidth - margin) {
                left = Math.max(margin, Math.round(window.innerWidth - popupRect.width - margin));
            }
            if (left < margin)
                left = margin;
            let top: number;
            if (placement === "top") {
                top = Math.round(rect.top - popupRect.height - 8 + (offset.y ?? 0));
                if (top < margin) {
                    placement = "bottom";
                    top = Math.round(rect.bottom + 8 + (offset.y ?? 0));
                }
            }
            else {
                top = Math.round(rect.bottom + 8 + (offset.y ?? 0));
                if (top + popupRect.height > window.innerHeight - margin) {
                    placement = "top";
                    top = Math.round(rect.top - popupRect.height - 8 + (offset.y ?? 0));
                }
            }
            const desiredArrow = Math.round(rect.left - left + Math.min(rect.width / 2, 24));
            const minArrow = 10;
            const maxArrow = Math.max(10, Math.round(width - 18));
            const arrow = Math.max(minArrow, Math.min(maxArrow, desiredArrow));
            setArrowLeft(arrow);
            setPosition({
                top, left, placement
            });
        };
        if (rafRef.current)
            cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
            compute();
            rafRef.current = null;
        });
        const onResizeOrScroll = () => {
            if (rafRef.current)
                cancelAnimationFrame(rafRef.current);
            rafRef.current = requestAnimationFrame(() => {
                compute();
                rafRef.current = null;
            });
        };
        window.addEventListener("resize", onResizeOrScroll);
        window.addEventListener("scroll", onResizeOrScroll, true);
        return () => {
            if (rafRef.current)
                cancelAnimationFrame(rafRef.current);
            window.removeEventListener("resize", onResizeOrScroll);
            window.removeEventListener("scroll", onResizeOrScroll, true);
        };
    }, [
        open, payload, width, offset.x, offset.y, preferPlacement
    ]);
    // Escape closes popup
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                // immediate close
                if (showTimer.current) {
                    window.clearTimeout(showTimer.current);
                    showTimer.current = null;
                }
                if (hideTimer.current) {
                    window.clearTimeout(hideTimer.current);
                    hideTimer.current = null;
                }
                setOpen(false);
                setPayload(null);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [
        open
    ]);
    if (!open)
        return null;
    const contentNode = renderContent ? renderContent(payload) : <DefaultContent payload={payload}/>;
    const arrowEl = arrowLeft != null ? (<div style={{
            position: "fixed",
            left: position.left + arrowLeft - 8,
            top: position.placement === "top" ? position.top + (popupRef.current?.offsetHeight ?? 0) : position.top - 12,
            width: 0,
            height: 0,
            zIndex: 20001,
            borderLeft: "8px solid transparent",
            borderRight: "8px solid transparent",
            borderTop: position.placement === "top" ? "12px solid #ffffff" : undefined,
            borderBottom: position.placement === "bottom" ? "12px solid #ffffff" : undefined,
            filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.12))",
            pointerEvents: "none"
        }}/>) : null;
    const popupCard = (<>
      {arrowEl}
      <div ref={popupRef} role="dialog" aria-modal={false} onMouseEnter={(e) => {
            e.stopPropagation();
            // if user moves into popup, cancel any pending hide
            if (hideTimer.current) {
                window.clearTimeout(hideTimer.current);
                hideTimer.current = null;
            }
        }} onMouseLeave={() => {
            // schedule hide immediately (use hideDelayMs)
            if (showTimer.current) {
                window.clearTimeout(showTimer.current);
                showTimer.current = null;
            }
            if (hideTimer.current) {
                window.clearTimeout(hideTimer.current);
                hideTimer.current = null;
            }
            hideTimer.current = window.setTimeout(() => {
                setOpen(false);
                setPayload(null);
                hideTimer.current = null;
            }, hideDelayMs) as unknown as number;
        }} style={{
            position: "fixed",
            top: position.top,
            left: position.left,
            width,
            zIndex: 20000,
            background: "#ffffff",
            borderRadius: 10,
            padding: 12,
            boxShadow: "0 8px 30px rgba(0,0,0,0.12)",
            border: "1px solid rgba(0,0,0,0.06)",
            fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif',
            color: "#111827",
            pointerEvents: "auto"
        }}>
        {contentNode}
      </div>
    </>);
    return ReactDOM.createPortal(popupCard, document.body);
});
export default CellPopupInner;
