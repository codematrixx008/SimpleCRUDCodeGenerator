export const csvEscape = (value: unknown): string => `"${String(value ?? '').replaceAll('"', '""')}"`;
export function downloadFile(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
export function exportCsv<T extends object>(name: string, records: T[]): void {
  if (!records.length) return;
  const columns = [...new Set(records.flatMap(record => Object.keys(record)))];
  const csv = [columns.map(csvEscape).join(','), ...records.map(row => columns.map(k => csvEscape((row as Record<string, unknown>)[k])).join(','))].join('\r\n');
  downloadFile(name, `\ufeff${csv}`, 'text/csv;charset=utf-8');
}
