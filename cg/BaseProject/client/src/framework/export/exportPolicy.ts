import type { BsGridDownloadFormat, BsGridExportSource } from 'my-bs-controls/enterprise-grid';

export const defaultExportFormats: readonly BsGridDownloadFormat[] = ['csv', 'xlsx', 'pdf'];

/** Both the registered effective toolbar and server capability must permit a format. */
export function effectiveExportFormats(source: BsGridExportSource, ids: readonly number[] | undefined,
  formatIds: Readonly<Record<BsGridDownloadFormat, number>>): BsGridDownloadFormat[] {
  if (source.allowSelected === false && source.allowAllMatching === false) return [];
  return (source.formats ?? defaultExportFormats).filter(format => ids === undefined || ids.includes(formatIds[format]));
}

export function exportScopeKey(page: string, account: string, revision: number, gridId?: number,
  context: Readonly<Record<string, string | number>> = {}): string {
  return JSON.stringify([page, account, revision, gridId, Object.entries(context).sort(([a], [b]) => a.localeCompare(b))]);
}
