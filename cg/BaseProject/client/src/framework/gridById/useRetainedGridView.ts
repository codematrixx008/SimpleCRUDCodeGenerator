import { useCallback, useState } from 'react';
import { useBsOptionalPageContext } from 'my-bs-controls';
import type { BsEnterpriseGridState, BsGridByIdContextIds } from 'my-bs-controls/enterprise-grid';
import { useAppDispatch, useAppSelector } from '../state/hooks';
import { setGridView } from '../state/gridViewsSlice';

/** Bind a stable section to the existing session view store; never store row payloads.
 * Security/destructive sections can retain their existing transient selection lifetime.
 * Standalone popup instances without a page owner keep their own state. */
export function useRetainedGridView(gridId: number, contextIds: BsGridByIdContextIds, retainSelection = false) {
  const page = useBsOptionalPageContext();
  const dispatch = useAppDispatch();
  const sectionKey = page ? JSON.stringify(['owner-grid', page.scopeKey, gridId, Object.entries(contextIds).sort(([a], [b]) => a.localeCompare(b))]) : undefined;
  const retained = useAppSelector(s => sectionKey ? s.gridViews[sectionKey] : undefined);
  const [localState, setLocalState] = useState<BsEnterpriseGridState | null>(null);
  const [selection, setSelection] = useState<{scope: string; ids: string[]} | null>(null);
  const state = sectionKey ? retained ? (retainSelection ? retained : {
    ...retained, selectedRowIds: selection?.scope === sectionKey ? selection.ids : [],
  }) : null : localState;
  const setState = useCallback((next: BsEnterpriseGridState) => {
    if (sectionKey) {
      if (!retainSelection) setSelection(previous => previous?.scope === sectionKey && previous.ids === next.selectedRowIds
        ? previous : {scope: sectionKey, ids: next.selectedRowIds});
      dispatch(setGridView({key: sectionKey, view: retainSelection ? next : {...next, selectedRowIds: []}}));
    } else setLocalState(next);
  }, [sectionKey, dispatch, retainSelection]);
  return [state, setState] as const;
}
