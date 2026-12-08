import { useEffect, useLayoutEffect } from 'react';
import { useAppDispatch } from '../../../framework/state/hooks';
import { recordPreviewApi, useGetRecordPreviewQuery } from './employeePreview.queries';
import { hasVisiblePreview, retainVisiblePreview } from './employeePreview.requests';
import type { RecordPreviewQueryArgs } from './employeePreview.types';

/** RTK Query is the sole response cache; close releases only this visible subscriber. */
export function useEmployeePreviewModel(args: RecordPreviewQueryArgs) {
  const dispatch = useAppDispatch();
  const identity = JSON.stringify(args);
  useLayoutEffect(() => retainVisiblePreview(identity), [identity]);
  const result = useGetRecordPreviewQuery(args);
  useEffect(() => () => {
    const pending = dispatch(recordPreviewApi.util.getRunningQueryThunk('getRecordPreview', args));
    // Strict Mode rehearsals and another visible subscriber must not abort shared work.
    if (pending) setTimeout(() => {
      if (!hasVisiblePreview(identity)) pending.abort();
    }, 0);
  }, [dispatch, identity]);
  const problem = result.error && 'data' in result.error
    ? result.error.data as { code?: string; message?: string } : null;
  const error = result.error ? {
    code: problem?.code ?? 'PREVIEW_ERROR',
    message: problem?.message ?? 'Preview could not be loaded.',
  } : null;
  return { data: result.currentData, error, loading: !result.currentData && !error,
    retry: () => { void result.refetch(); } };
}
