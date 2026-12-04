import type { BsEnterpriseDataType } from './types';
import { readOffsetlessDateTime } from '../../../shared/temporalFormatting';

/** One place for comparisons and display: do not sort formatted strings. */
export const isNumericType = (type?: string): boolean =>
  type === 'number' || type === 'integer' || type === 'float' ||
  type === 'decimal' || type === 'currency' || type === 'percent';

export const isTemporalType = (type?: BsEnterpriseDataType): boolean =>
  type === 'date' || type === 'time' || type === 'datetime';

export function asNumber(value: unknown): number {
  if (value === null || value === undefined || String(value).trim() === '') return Number.NaN;
  // Demo cells store raw numbers / decimal strings, never locale-formatted display strings.
  return typeof value === 'number' ? value : Number(String(value).replace(/[$,%\s]/g, '').replace(/,/g, ''));
}

export function asBoolean(value: unknown): boolean | null {
  if (value === true || value === 'true' || value === '1' || value === 1) return true;
  if (value === false || value === 'false' || value === '0' || value === 0) return false;
  return null;
}

/** HH:mm or HH:mm:ss, in local wall-clock time, compared as seconds after midnight. */
export function timeSeconds(value: unknown): number {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value ?? ''));
  if (!match) return Number.NaN;
  const hour = Number(match[1]), minute = Number(match[2]), second = Number(match[3] ?? 0);
  if (hour > 23 || minute > 59 || second > 59) return Number.NaN;
  return hour * 3600 + minute * 60 + second;
}

export function compareValue(value: unknown, type?: BsEnterpriseDataType): number | boolean | string {
  if (isNumericType(type)) return asNumber(value);
  if (type === 'boolean') return asBoolean(value) === true ? 1 : 0;
  if (type === 'time') return timeSeconds(value);
  if (type === 'date' || type === 'datetime') return Date.parse(String(value ?? ''));
  return String(value ?? '').toLocaleLowerCase();
}

export function formatValue(value: unknown, type?: BsEnterpriseDataType, locale = 'en-US'): string | undefined {
  if (value == null || value === '') return '—';
  if (type === 'boolean') return asBoolean(value) ? '✓' : '—';
  if (type === 'time') {
    const seconds = timeSeconds(value);
    if (!Number.isFinite(seconds)) return String(value);
    const hrs = String(Math.floor(seconds / 3600)).padStart(2, '0');
    const min = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
    return `${hrs}:${min}`;
  }
  if (type === 'date' || type === 'datetime') {
    const wall = type === 'datetime' ? readOffsetlessDateTime(value) : undefined;
    const n = wall?.getTime() ?? Date.parse(String(value));
    if (Number.isFinite(n)) return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      ...(type === 'datetime' && { timeStyle: 'short' as const }),
      ...((type === 'date' || wall) && { timeZone: 'UTC' }),
    }).format(n);
  }
  if (isNumericType(type)) {
    const numeric = asNumber(value);
    if (!Number.isFinite(numeric)) return String(value);
    if (type === 'currency') return new Intl.NumberFormat(locale, {style: 'currency', currency: 'USD'}).format(numeric);
    if (type === 'decimal') return new Intl.NumberFormat(locale, {minimumFractionDigits: 2, maximumFractionDigits: 2}).format(numeric);
    if (type === 'integer') return new Intl.NumberFormat(locale, {maximumFractionDigits: 0}).format(numeric);
    if (type === 'float') return new Intl.NumberFormat(locale, {maximumFractionDigits: 4}).format(numeric);
    if (type === 'percent') return new Intl.NumberFormat(locale, {maximumFractionDigits: 2}).format(numeric) + '%';
    return new Intl.NumberFormat(locale).format(numeric);
  }
  return undefined;
}
