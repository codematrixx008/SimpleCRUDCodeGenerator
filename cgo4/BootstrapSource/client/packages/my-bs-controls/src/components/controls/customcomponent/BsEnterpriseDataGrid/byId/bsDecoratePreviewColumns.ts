import type { BsEnterpriseColumnConfig } from '../core/types';
import type { BsRecordPreviewConfig } from '../../BsRecordPreview/types';
/** Presentation only: never mutate metadata, query transport or persisted grid state. */
export function bsDecoratePreviewColumns(columns: readonly BsEnterpriseColumnConfig[], map?: Readonly<Record<number, BsRecordPreviewConfig>>): BsEnterpriseColumnConfig[] {
  return columns.map(column => {
    const id = Number(column.id);
    return map && Number.isSafeInteger(id) && String(id) === column.id && Object.hasOwn(map,id)
      ? { ...column, preview: map[id] } : column;
  });
}
