import { useEffect, useRef } from 'react';

/** Notify on initial state and actual transitions, not callback identity changes. */
export function useBsOpenNotification(open: boolean, onChange?: (open: boolean) => void) {
    const callback = useRef(onChange);
    callback.current = onChange;
    const last = useRef<boolean | undefined>(undefined);
    useEffect(() => {
        if (last.current === open) return;
        last.current = open;
        callback.current?.(open);
    }, [open]);
}
