export type TemporalKind = 'date' | 'time' | 'datetime';
export type DateFormatPreference = 'default' | 'dmy' | 'mdy' | 'iso';
export type TimeFormatPreference = 'default' | '24h' | '12h';
export interface TemporalFormats {
  date: DateFormatPreference;
  time: TimeFormatPreference;
  timeZone?: string;
}

export function readTemporalKind(value: unknown): TemporalKind | undefined {
  switch (String(value ?? '').trim().toLowerCase().replace(/\(\d+\)$/, '')) {
    case 'date': return 'date';
    case 'time': return 'time';
    case 'datetime':
    case 'datetime2':
    case 'smalldatetime':
    case 'datetimeoffset': return 'datetime';
    default: return undefined;
  }
}

const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const timePattern = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,7}))?)?$/;
const datetimePattern = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,7})?)?)(Z|[+-]\d{2}:?\d{2})?$/i;
const pad = (value: number) => String(value).padStart(2, '0');

// A UTC-backed container preserves wall-clock fields during formatting, even in a DST gap.
function wallDate(dateText: string, timeText = '00:00'): Date | undefined {
  const date = datePattern.exec(dateText), time = timePattern.exec(timeText);
  if (!date || !time) return undefined;
  const [, y, m, d] = date.map(Number);
  const [, hours, minutes, seconds = 0] = time.map(value => Number(value ?? 0));
  if (y < 1 || m < 1 || m > 12 || d < 1 || hours > 23 || minutes > 59 || seconds > 59) return undefined;
  const wall = new Date(0);
  wall.setUTCFullYear(y, m - 1, d);
  const milliseconds = Number((time[4] ?? '').padEnd(3, '0').slice(0, 3));
  wall.setUTCHours(hours, minutes, seconds, milliseconds);
  if (wall.getUTCFullYear() !== y || wall.getUTCMonth() !== m - 1 || wall.getUTCDate() !== d) return undefined;
  return wall;
}

export function readOffsetlessDateTime(value: unknown): Date | undefined {
  const match = typeof value === 'string' ? datetimePattern.exec(value) : null;
  return match && !match[3] ? wallDate(match[1], match[2]) : undefined;
}

export function isTimeOnlyValue(value: unknown): boolean {
  return typeof value === 'string' && !value.includes('.') && Boolean(wallDate('2000-01-01', value));
}

function localParts(value: Date): Date | undefined {
  if (!Number.isFinite(value.getTime())) return undefined;
  const wall = new Date(0);
  wall.setUTCFullYear(value.getFullYear(), value.getMonth(), value.getDate());
  wall.setUTCHours(value.getHours(), value.getMinutes(), value.getSeconds(), 0);
  return wall;
}

function readWallDate(kind: TemporalKind, value: unknown): Date | undefined {
  if (value instanceof Date) return localParts(value);
  if (typeof value !== 'string') return undefined;
  if (kind === 'date') return wallDate(value);
  if (kind === 'time') return wallDate('2000-01-01', value);
  const match = datetimePattern.exec(value);
  if (!match) return undefined;
  const [, date, time, zone] = match;
  const wall = wallDate(date, time);
  return wall && zone ? localParts(new Date(`${date}T${time}${zone}`)) : wall;
}

/** Undefined delegates to the caller's established display when the preference is inactive. */
export function formatTemporalValue(
  kind: TemporalKind,
  value: unknown,
  formats?: TemporalFormats,
  locale = 'en-US',
): string | undefined {
  if (value == null || value === '' || !formats) return undefined;
  if (formats.timeZone) return temporalDisplay(kind, value, resolveTemporalFormat(formats));
  const dateFormat = kind === 'time' ? 'default' : formats.date;
  const timeFormat = kind === 'date' ? 'default' : formats.time;
  if (dateFormat === 'default' && timeFormat === 'default') return undefined;

  const wall = readWallDate(kind, value);
  if (!wall) return String(value);
  const year = String(wall.getUTCFullYear()).padStart(4, '0');
  const month = pad(wall.getUTCMonth() + 1), day = pad(wall.getUTCDate());
  const hours = wall.getUTCHours(), minutes = pad(wall.getUTCMinutes());

  const date = () => {
    switch (dateFormat) {
      case 'dmy': return `${day}/${month}/${year}`;
      case 'mdy': return `${month}/${day}/${year}`;
      case 'iso': return `${year}-${month}-${day}`;
      default: return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(wall);
    }
  };
  const time = () => {
    if (timeFormat === '12h') return `${pad(hours % 12 || 12)}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
    return `${pad(hours)}:${minutes}`;
  };
  return kind === 'date' ? date() : kind === 'time' ? time() : `${date()} ${time()}`;
}

export type ValueKind = 'integer' | 'float' | 'decimal' | 'currency' | 'percent'
  | 'date' | 'time' | 'localDateTime' | 'instant' | 'boolean' | 'email' | 'url' | 'phone';

export type NumericAlignment = 'left' | 'center' | 'right';

export interface ValueFormat extends Partial<TemporalFormats> {
  align?: NumericAlignment;
  currency?: string;
  locale?: string;
  fractionDigits?: number;
}

const checkedTimeZones = new Map<string, boolean>();
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  const cached = checkedTimeZones.get(value);
  if (cached !== undefined) return cached;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    checkedTimeZones.set(value, true);
    return true;
  } catch {
    checkedTimeZones.set(value, false);
    return false;
  }
}

export function resolveTemporalFormat(defaults?: TemporalFormats, override?: ValueFormat): TemporalFormats {
  const date = override?.date ?? defaults?.date;
  const time = override?.time ?? defaults?.time;
  const zone = override?.timeZone ?? defaults?.timeZone;
  return {
    date: date === 'dmy' || date === 'mdy' ? date : 'iso',
    time: time === '12h' ? '12h' : '24h',
    timeZone: isTimeZone(zone) ? zone : 'UTC',
  };
}

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();
function zonedWallDate(instant: Date, timeZone: string): Date | undefined {
  if (!Number.isFinite(instant.getTime())) return undefined;
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    zoneFormatters.set(timeZone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
  const wall = wallDate(`${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`,
    `${parts.hour}:${parts.minute}:${parts.second}`);
  wall?.setUTCMilliseconds(instant.getUTCMilliseconds());
  return wall;
}

export function readInstant(value: unknown): Date | undefined {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const match = datetimePattern.exec(value);
  if (!match?.[3] || !wallDate(match[1], match[2])) return undefined;
  const date = new Date(`${match[1]}T${match[2]}${match[3]}`);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

function datePart(wall: Date, preference: DateFormatPreference): string {
  const year = String(wall.getUTCFullYear()).padStart(4, '0');
  const month = pad(wall.getUTCMonth() + 1);
  const day = pad(wall.getUTCDate());
  if (preference === 'dmy') return `${day}/${month}/${year}`;
  if (preference === 'mdy') return `${month}/${day}/${year}`;
  return `${year}-${month}-${day}`;
}

function timePart(wall: Date, preference: TimeFormatPreference, includePrecision: boolean): string {
  const hours = wall.getUTCHours();
  const minutes = pad(wall.getUTCMinutes());
  const seconds = wall.getUTCSeconds();
  const milliseconds = wall.getUTCMilliseconds();
  const tail = includePrecision && (seconds || milliseconds)
    ? `:${pad(seconds)}${milliseconds ? '.' + String(milliseconds).padStart(3, '0') : ''}` : '';
  return preference === '12h'
    ? `${pad(hours % 12 || 12)}:${minutes}${tail} ${hours < 12 ? 'AM' : 'PM'}`
    : `${pad(hours)}:${minutes}${tail}`;
}

/** The picker and text editor display the same civil time; the bound value remains canonical. */
export function temporalDisplay(
  kind: TemporalKind, value: unknown, formats: TemporalFormats,
  valueKind: 'instant' | 'localDateTime' = 'instant', includePrecision = false,
): string | undefined {
  if (value === '' || value == null) return '';
  const instant = kind === 'datetime' && valueKind === 'instant' ? readInstant(value) : undefined;
  const wall = kind === 'datetime' && valueKind === 'instant'
    ? instant && zonedWallDate(instant, formats.timeZone ?? 'UTC')
    : readWallDate(kind, value);
  if (!wall) return undefined;
  const date = datePart(wall, formats.date);
  const time = timePart(wall, formats.time, includePrecision);
  return kind === 'date' ? date : kind === 'time' ? time : `${date} ${time}`;
}

export function temporalPickerValue(
  kind: TemporalKind, value: unknown, formats: TemporalFormats, valueKind: 'instant' | 'localDateTime',
): string {
  const text = temporalDisplay(kind, value, { ...formats, date: 'iso', time: '24h' }, valueKind, true);
  return kind === 'datetime' ? (text ?? '').replace(' ', 'T') : text ?? '';
}

function parseDateText(text: string, date: DateFormatPreference): string | undefined {
  if (date === 'iso' || date === 'default') return datePattern.test(text) ? text : undefined;
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!parts) return undefined;
  const [, first, second, year] = parts;
  const [month, day] = date === 'mdy' ? [first, second] : [second, first];
  return `${year}-${pad(Number(month))}-${pad(Number(day))}`;
}

function parseTimeText(text: string, time: TimeFormatPreference): string | undefined {
  const parts = /^(\d{1,2}):(\d{2})(?::(\d{2})(\.\d{1,3})?)?(?:\s+([ap]m))?$/i.exec(text);
  if (!parts) return undefined;
  const [, hour, minute, seconds = '00', fraction = '', meridiem] = parts;
  let hours = Number(hour);
  if (time === '12h') {
    if (!meridiem || hours < 1 || hours > 12) return undefined;
    hours = hours % 12 + (meridiem.toLowerCase() === 'pm' ? 12 : 0);
  } else if (meridiem || hours > 23) return undefined;
  return `${pad(hours)}:${minute}:${seconds}${fraction}`;
}

export type TemporalParseResult = { value: string; error?: undefined } | { value?: undefined; error: string };

export function parseTemporalText(
  kind: TemporalKind, raw: string, formats: TemporalFormats,
  valueKind: 'instant' | 'localDateTime' = 'instant', current?: string,
): TemporalParseResult {
  const text = raw.trim();
  if (!text) return { value: '' };
  const explicitInstant = kind === 'datetime' && valueKind === 'instant' && readInstant(text);
  if (explicitInstant) return { value: explicitInstant.toISOString() };

  const [first] = text.split(/[ T]/, 1);
  const rest = text.slice(first.length + 1);
  const dateText = kind === 'time' ? '2000-01-01' : parseDateText(kind === 'date' ? text : first, formats.date);
  const timeText = kind === 'date' ? '00:00:00' : parseTimeText(kind === 'time' ? text : rest, formats.time);
  const wall = dateText && timeText && wallDate(dateText, timeText);
  if (!wall || !dateText || !timeText) return { error: 'Enter a valid value in the displayed date/time format.' };
  if (kind === 'date') return { value: dateText };
  if (kind === 'time') return isTimeOnlyValue(timeText)
    ? { value: timeText }
    : { error: 'Enter a time using whole seconds.' };
  if (valueKind === 'localDateTime') return { value: `${dateText}T${timeText}` };

  const zone = formats.timeZone ?? 'UTC';
  const milliseconds = wall.getTime();
  // Offsets on each side of a transition are enough to identify both occurrences of a repeated hour.
  const day = 86_400_000;
  const offsets = new Set([milliseconds - day, milliseconds, milliseconds + day].flatMap(probe => {
    const zoned = zonedWallDate(new Date(probe), zone);
    return zoned ? [zoned.getTime() - probe] : [];
  }));
  const matches = [...offsets].map(offset => milliseconds - offset).filter(probe =>
    zonedWallDate(new Date(probe), zone)?.getTime() === milliseconds);
  if (matches.length === 1) return { value: new Date(matches[0]).toISOString() };
  const existing = readInstant(current)?.getTime();
  if (existing !== undefined && matches.includes(existing)) return { value: new Date(existing).toISOString() };
  return { error: matches.length
    ? 'This time occurs twice. Enter the date and time with its UTC offset.'
    : 'This time does not exist in the selected timezone.' };
}
