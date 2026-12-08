import * as React from "react";
import { consoleError } from "../../../utils/console";
export type ToastFn = (message: string, kind?: "success" | "error" | "info" | "warning") => void;
export type BusyState = {
    isBusy: boolean;
    busyText: string;
    isSlow: boolean;
};
export type BusyGuardOptions = {
    slowMs?: number;
    onToast?: ToastFn; // runtime.notifyToast?. wrapper
};
export type RunGuardArgs<T> = {
    text: string;
    /**
     * The operation receives an AbortSignal.
     * You must pass it into your API calls.
     */
    op: (signal: AbortSignal) => Promise<T>;
    /**
     * Optional error-to-message converter.
     */
    errorMessage?: (err: unknown) => string;
};
export function useBusyGuard(options?: BusyGuardOptions) {
    const slowMs = options?.slowMs ?? 8000;
    const [state, setState] = React.useState<BusyState>({
        isBusy: false,
        busyText: "Working...",
        isSlow: false
    });
    const abortRef = React.useRef<AbortController | null>(null);
    const slowTimerRef = React.useRef<number | null>(null);
    const clearTimers = React.useCallback(() => {
        if (slowTimerRef.current) {
            window.clearTimeout(slowTimerRef.current);
            slowTimerRef.current = null;
        }
    }, []);
    const abort = React.useCallback((reason?: string) => {
        clearTimers();
        if (abortRef.current) {
            try {
                abortRef.current.abort(reason ? new Error(reason) : undefined);
            }
            catch {
                abortRef.current.abort();
            }
            abortRef.current = null;
        }
        setState((prev) => ({
            ...prev, isBusy: false, isSlow: false
        }));
    }, [
        clearTimers
    ]);
    const runGuarded = React.useCallback(async <T,>(args: RunGuardArgs<T>): Promise<T | undefined> => {
        // Abort any previous op
        abort("New operation started");
        const ac = new AbortController();
        abortRef.current = ac;
        setState({
            isBusy: true, busyText: args.text, isSlow: false
        });
        slowTimerRef.current = window.setTimeout(() => {
            setState((prev) => ({
                ...prev, isSlow: true
            }));
        }, slowMs);
        try {
            const result = await args.op(ac.signal);
            return result;
        }
        catch (err: any) {
            // Treat abort as silent (optional toast is "Cancelled")
            const aborted = err?.name === "AbortError" ||
                err?.code === "ERR_CANCELED" ||
                (err instanceof DOMException && err.name === "AbortError");
            if (!aborted) {
                const msg = args.errorMessage?.(err) ??
                    (typeof err?.message === "string" && err.message.trim()
                        ? err.message
                        : err instanceof Error ? err.message : "Operation failed");
                options?.onToast?.(msg, "error");
                // still log for developer
                // eslint-disable-next-line no-console
                consoleError("BusyGuard op failed:", err);
            }
            return undefined;
        }
        finally {
            clearTimers();
            abortRef.current = null;
            setState((prev) => ({
                ...prev, isBusy: false, isSlow: false
            }));
        }
    }, [
        abort, clearTimers, slowMs, options
    ]);
    // Abort on unmount
    React.useEffect(() => {
        return () => abort("Unmount");
    }, [
        abort
    ]);
    return {
        ...state,
        runGuarded,
        abort,
        hasActiveRequest: !!abortRef.current
    };
}
