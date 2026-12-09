import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { PreviewBinding, PreviewGridEvent } from '../../../app/preview/previewBinding.types';
import { resolveEmployeePreview } from '../../employee/preview/employeePreview.binding';

function employeeIdentity(event: PreviewGridEvent): string | null {
  const row = event.row as Record<string, unknown> | null;
  const raw = row?.employeeId ?? row?.['83202'];
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() || null : null;
}
const common = { surface: 'phoneNumbers', config: { key: 'employee-summary', trigger: 'icon-click', label: 'Preview employee' } as const,
  getRecordId: employeeIdentity, resolve: resolveEmployeePreview };
export const phonePreviewBindings: readonly PreviewBinding[] = [
  { ...common, gridId: APPLICATION_GRID_IDS.phoneList, columnId: '83202' },
  { ...common, columnId: 'employeeId' },
];
