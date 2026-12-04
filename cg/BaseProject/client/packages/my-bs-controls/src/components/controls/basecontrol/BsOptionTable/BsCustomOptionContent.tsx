import { useLayoutEffect, useRef, type ReactNode } from 'react';

export interface BsCustomOptionPopupContext<TItem, TValue> {
    currentValue: TValue;
    /** Draft text, if the existing control is editable. The custom content owns filtering. */
    searchText: string;
    select: (item: TItem) => void;
    close: () => void;
}

interface Props<TItem, TValue> {
    render: (context: BsCustomOptionPopupContext<TItem, TValue>) => ReactNode;
    currentValue: TValue;
    searchText?: string;
    onSelect: (item: TItem) => void;
    onClose: () => void;
    isCurrent: () => boolean;
    isSelectable: (item: TItem) => boolean;
}

/** Content belongs to one mounted popup session; a late callback from a closed
 * or replaced component cannot change the caller. The existing control owns commits. */
export function BsCustomOptionContent<TItem, TValue>({
    render, currentValue, searchText = '', onSelect, onClose, isCurrent, isSelectable,
}: Props<TItem, TValue>) {
    const mounted = useRef(false);
    const finished = useRef(false);
    useLayoutEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    const complete = (action: () => void) => {
        if (!mounted.current || finished.current || !isCurrent()) return;
        finished.current = true;
        action();
    };
    return <>{render({ currentValue, searchText,
        select: item => { if (isSelectable(item)) complete(() => onSelect(item)); },
        close: () => complete(onClose),
    })}</>;
}
