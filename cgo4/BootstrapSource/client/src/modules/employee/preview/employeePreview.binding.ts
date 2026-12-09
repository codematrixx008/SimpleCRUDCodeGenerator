import { EMPLOYEE_GRID_COLUMNS, EMPLOYEE_GRID_IDS } from '../config/employee.gridIds';
import type { PreviewBinding, PreviewResolveInput, ResolvedPreview } from '../../../app/preview/previewBinding.types';
import { recordPreviewApi } from './employeePreview.queries';
import { hasVisiblePreview } from './employeePreview.requests';
import type { RecordPreviewQueryArgs } from './employeePreview.types';

export function resolveEmployeePreview({ event, recordId, options, userScopeKey }: PreviewResolveInput): ResolvedPreview | null {
  if (event.previewKey !== 'employee-summary' || !/^[1-9]\d*$/.test(recordId) || Number(recordId) > 2147483647) return null;
  const args: RecordPreviewQueryArgs = { module: 'employees', recordId, previewKey: event.previewKey, userScopeKey };
  const identity = JSON.stringify(args);
  return {
    selection: { key: event.previewKey, anchorEl: event.anchorEl, identity,
      context: { args, onOpenRecord: options.onOpenRecord ? () => options.onOpenRecord!(recordId) : undefined } },
    warm: store => ({
      identity,
      eligible: scope => scope === args.userScopeKey,
      fresh: () => {
        const state = recordPreviewApi.endpoints.getRecordPreview.select(args)(store.getState());
        return state.status === 'pending' || (state.status === 'fulfilled' && Date.now() - (state.fulfilledTimeStamp ?? 0) < 60000);
      },
      start: () => {
        const handle = store.dispatch(recordPreviewApi.endpoints.getRecordPreview.initiate(args, { subscribe: false }));
        // An open preview can join this same RTK request. Cancel only while no visible
        // subscriber owns it. The scheduler retains the slot until the transport settles.
        return {
          abort: () => { if (!hasVisiblePreview(identity)) handle.abort(); },
          done: handle.then(result => ({ status: result.error && 'status' in result.error ? result.error.status : undefined })),
        };
      },
    }),
  };
}
export const employeePreviewBindings: readonly PreviewBinding[] = [{
  surface: 'employees', gridId: EMPLOYEE_GRID_IDS.list, columnId: String(EMPLOYEE_GRID_COLUMNS.fullName),
  config: { key: 'employee-summary' }, getRecordId: event => String(event.rowId ?? '').trim() || null,
  resolve: resolveEmployeePreview,
}];
