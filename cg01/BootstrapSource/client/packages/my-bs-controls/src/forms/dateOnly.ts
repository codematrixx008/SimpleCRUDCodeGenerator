import { parseTemporalText } from '../components/controls/shared/temporalFormatting';

/** Parse a civil date without consulting the browser timezone. */
export function bsDateOnlyToISO(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value))
    return parseTemporalText('date', value, { date: 'iso', time: '24h' }).value ?? '';
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value))
    return parseTemporalText('date', value, { date: 'mdy', time: '24h' }).value ?? '';
  return '';
}
export function bsISOToDisplayDate(iso: string): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : '';
}
