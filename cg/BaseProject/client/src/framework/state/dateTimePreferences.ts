import type { TemporalFormats } from 'my-bs-controls';

export const DEFAULT_DATE_TIME_PREFERENCES: TemporalFormats = { date: 'default', time: 'default', timeZone: 'UTC' };
export const DATE_FORMAT_OPTIONS = [
  ['default', 'Application default'], ['dmy', '25/12/2026'],
  ['mdy', '12/25/2026'], ['iso', '2026-12-25'],
] as const;
export const TIME_FORMAT_OPTIONS = [
  ['default', 'Application default'], ['24h', '15:30'], ['12h', '03:30 PM'],
] as const;

export const TIME_ZONE_OPTIONS = [
  ['UTC', 'UTC'], ['Asia/Kolkata', 'India'], ['Europe/London', 'United Kingdom'],
] as const;

export function normalizeDateTimePreferences(value: unknown): TemporalFormats {
  const input = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    date: DATE_FORMAT_OPTIONS.find(([key]) => key === input.date)?.[0] ?? DEFAULT_DATE_TIME_PREFERENCES.date,
    timeZone: TIME_ZONE_OPTIONS.find(([key]) => key === input.timeZone)?.[0] ?? DEFAULT_DATE_TIME_PREFERENCES.timeZone,
    time: TIME_FORMAT_OPTIONS.find(([key]) => key === input.time)?.[0] ?? DEFAULT_DATE_TIME_PREFERENCES.time,
  };
}
