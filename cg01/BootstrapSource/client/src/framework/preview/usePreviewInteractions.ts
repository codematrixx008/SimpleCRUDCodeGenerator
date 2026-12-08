import { useCallback, useId, useLayoutEffect } from 'react';
import { usePreviewPort } from './PreviewProvider';
import type { PreviewSelection } from './types';
/** Grid-independent intent binding; callers decide how row data maps to content. */
export function usePreviewInteractions<T>(resolve: (event: T) => Omit<PreviewSelection, 'source'> | null) {
  const port = usePreviewPort();
  const source = useId();
  useLayoutEffect(() => () => port.closeSource(source), [port, source]);
  return useCallback((event: T) => {
    const candidate = resolve(event);
    return candidate ? port.open({ ...candidate, source }) : false;
  }, [port, resolve, source]);
}
