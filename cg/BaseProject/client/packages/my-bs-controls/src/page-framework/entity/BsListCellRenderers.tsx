import { MapPinned, PhoneCall } from 'lucide-react';
import type { ReactNode } from 'react';

/** Structural contracts keep cell presentation independent of a particular grid engine. */
export interface BsListCellContext<TRow> {
  value: unknown;
  row: TRow;
  column: { field: string; headerName: string; editable?: boolean; readOnly?: boolean };
}
export interface BsListCellOptions<TRow extends { id?: string | number }> {
  getRowKey?: (row: TRow) => string | number;
  onOpenRecord?: (id: string) => void;
  recordClassName?: (row: TRow) => string;
  checkboxClassName?: string;
  rowLabel?: (row: TRow) => string;
  writable?: boolean;
  onBooleanChange?: (id: string, field: string, value: boolean) => unknown;
}

/** Reusable record/phone/email/website/boolean cells; a module maps its schema keys to these. */
export function createBsListCellRenderers<TRow extends { id?: string | number }>(
  options: BsListCellOptions<TRow>,
): Record<'recordLink' | 'phoneLink' | 'boolean' | 'emailLink' | 'websiteLink', (cell: BsListCellContext<TRow>) => ReactNode> {
  const recordId = (row: TRow): string => {
    const id = options.getRowKey?.(row) ?? row.id;
    if (id === undefined || id === null || id === '') throw Error('List cell requires an id or stable getRowKey.');
    return String(id);
  };
  return {
    recordLink: ({ value, row }) => <button type="button"
      className={options.recordClassName?.(row) ?? 'bs-list-record-link'}
      onClick={event => { event.stopPropagation(); if (options.onOpenRecord) options.onOpenRecord(recordId(row)); }}>
      {String(value ?? '')}
    </button>,
    phoneLink: ({ value }) => value
      ? <a href={`tel:${String(value).replace(/[^+\d]/g, '')}`} onClick={event => event.stopPropagation()}>{String(value)}</a>
      : '—',
    boolean: ({ value, row, column }) => value == null ? '—' : <input
      type="checkbox" className={options.checkboxClassName ?? 'bs-list-checkbox'} checked={value === true || value === 'true'}
      aria-label={`${column.headerName} for ${options.rowLabel?.(row) ?? row.id}`}
      disabled={!options.writable || column.readOnly === true || column.editable !== true || !options.onBooleanChange}
      onClick={event => event.stopPropagation()}
      onChange={event => { if (options.onBooleanChange) options.onBooleanChange(recordId(row), column.field, event.target.checked); }} />,
    emailLink: ({ value }) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ? <a href={`mailto:${value}`} onClick={event => event.stopPropagation()}>{value}</a>
      : '—',
    websiteLink: ({ value }) => typeof value === 'string' && /^https?:\/\/[^\s]+$/i.test(value)
      ? <a href={value} target="_blank" rel="noopener noreferrer" onClick={event => event.stopPropagation()}>{value}</a>
      : '—',
  };
}


/** Field extraction belongs to the module. Shared presentation receives only explicit selectors. */
export function createBsChannelLinkRenderers<TRow>(options: {
  dialValue: (row: TRow) => unknown; emailIsWebsite: (row: TRow) => boolean; mapQuery: (row: TRow) => unknown;
}): Record<'phoneLink' | 'dialLink' | 'emailLink' | 'mapLink', (cell: BsListCellContext<TRow>) => ReactNode> {
  const websiteURL = (value: string): string | undefined => {
    try { const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
    } catch { return undefined; }
  };
  return {
    phoneLink: ({ value }) => <a href={`tel:${String(value ?? '').replace(/[^+\d]/g, '')}`} onClick={event => event.stopPropagation()}>{String(value ?? '—')}</a>,
    dialLink: ({ row, value }) => value ? <a href={`tel:${String(options.dialValue(row) ?? '').replace(/[^+\d]/g, '')}`}
      aria-label="Dial phone" onClick={event => event.stopPropagation()}><PhoneCall size={15}/></a> : '—',
    emailLink: ({ row, value }) => {
      const address = String(value ?? ''), web = options.emailIsWebsite(row), url = web ? websiteURL(address) : `mailto:${address}`;
      return url ? <a href={url} onClick={event => event.stopPropagation()} target={web ? '_blank' : undefined}
        rel={web ? 'noopener noreferrer' : undefined}>{address}</a> : address;
    },
    mapLink: ({ row, value }) => value ? <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(options.mapQuery(row) ?? ''))}`}
      target="_blank" rel="noopener noreferrer" aria-label="Open map" onClick={event => event.stopPropagation()}><MapPinned size={16}/></a> : '—',
  };
}
