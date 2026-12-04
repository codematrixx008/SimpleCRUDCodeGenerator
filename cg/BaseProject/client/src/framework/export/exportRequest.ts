import type { BsGridExportContext, BsGridDownloadFormat } from 'my-bs-controls/enterprise-grid';
import { toNumericRequest } from '../gridById/gridQuery.mapping';

export interface ExportDateRange { FromDate: string; ToDate: string }

export function initialExportDates(timeZone: string, now = new Date()): ExportDateRange {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find(value => value.type === name)?.value;
  const to = `${part('year')}-${part('month')}-${part('day')}`;
  const from = new Date(to + 'T00:00:00Z');
  from.setUTCDate(from.getUTCDate() - 6);
  return { FromDate: from.toISOString().slice(0, 10), ToDate: to };
}

export function exportRequest(context: BsGridExportContext, timeZone: string, format: BsGridDownloadFormat,
  selected: boolean, dates?: ExportDateRange, headerLanguage?: string) {
  return {
    GridQuery: { ...toNumericRequest(context.gridId, context.query, false, context.columnIds?.map(Number), context.contextIds), TimeZone: timeZone, ...(headerLanguage ? { HeaderLanguage: headerLanguage } : {}) },
    Format: format,
    Scope: selected ? 'selected' : 'allMatching',
    ...(selected ? { SelectedRowIds: context.selectedIds } : {}),
    ...(dates ? { DateRange: dates } : {}),
  };
}
