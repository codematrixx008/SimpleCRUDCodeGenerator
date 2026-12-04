import type { DesignerPage } from '../models/designer/DesignerDocument';
import type { AppTable } from '../models/AppTable';

/** Discovery only. The backend must verify physical eligibility and protected ownership. */
export function selectStandardModuleCandidates(
  pages: DesignerPage[], tables: AppTable[], reviewedModuleKeys: readonly string[],
): DesignerPage[] {
  const authorized = new Set(tables.filter((table) => table.isStandardGridSource === true).map((table) => table.tableId));
  const reviewed = new Set(reviewedModuleKeys.map(key => key.toLowerCase()));
  return pages.filter((page) => page.IsActive && page.LayoutType === 'Page' &&
    page.PrimaryTableID !== null && authorized.has(page.PrimaryTableID) && !reviewed.has(page.PageKey.toLowerCase()));
}
