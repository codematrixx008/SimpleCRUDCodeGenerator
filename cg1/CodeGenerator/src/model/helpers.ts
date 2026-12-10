/* =========================================================================
   Shared helpers used across the document model and the UI.
   ========================================================================= */

export const GRID_COLS = 8;
export const DND_MIME = 'application/x-minidraw';

/** Generate a short random id with a readable prefix. */
export const uid = (prefix = 'id'): string =>
  `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

/** Slugify a string; always returns a non-empty key. */
export const slug = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'item';

/** Convert a label to camelCase: "Country Details" -> "countryDetails". */
export const toCamelCase = (value: unknown): string => {
  const parts = String(value ?? '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (!parts.length) return '';
  const joined = parts
    .map((part, index) => {
      const word = part.toLowerCase();
      return index === 0 ? word : word[0].toUpperCase() + word.slice(1);
    })
    .join('');
  return /^[0-9]/.test(joined)
    ? `page${joined[0].toUpperCase()}${joined.slice(1)}`
    : joined;
};

/** Keep an existing PascalCase tab name, including its capitalized abbreviations. */
export function normalizeTabName(value: string): string {
  const name = value.trim();
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(name)) {
    return name[0].toUpperCase() + name.slice(1);
  }
  return toPageName(name);
}

/** Page names start with an uppercase letter: "Country Details" -> "CountryDetails". */
export const toPageName = (value: unknown): string => {
  const camel = toCamelCase(value);
  return camel ? camel[0].toUpperCase() + camel.slice(1) : '';
};

/** Validate a page name: uppercase first letter, letters and digits only. */
export const isPageName = (value: unknown): boolean =>
  /^[A-Z][A-Za-z0-9]*$/.test(String(value ?? ''));

interface Indexed {
  index?: number;
}

export const byIndex = (a: Indexed, b: Indexed): number => (a.index ?? 0) - (b.index ?? 0);

export const sortByIndex = <T extends Indexed>(list: T[] = []): T[] =>
  [...list].sort(byIndex);

export const nextIndex = (list: Indexed[] = []): number =>
  list.length ? Math.max(...list.map((n) => n.index ?? 0)) + 1 : 0;

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const clampInt = (
  value: unknown,
  min: number,
  max: number,
  fallback = min
): number => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

export const toArray = <T>(value: T | T[] | null | undefined): T[] =>
  Array.isArray(value) ? value : value == null ? [] : [value];

/** Pick a human readable name from many possible JSON shapes. */
export const displayName = (value: unknown, fallback: string): string => {
  if (typeof value === 'string') return value;
  const record = value as Record<string, unknown> | null | undefined;
  const candidate = record?.name ?? record?.label ?? record?.title ?? record?.tabName ?? record?.childName;
  return (typeof candidate === 'string' ? candidate : '') || fallback;
};

/** Ensure a key is unique inside `used`, appending _2, _3, ... when needed. */
export function dedupeKey(base: unknown, used: Set<string>): string {
  let key = slug(base);
  let n = 2;
  while (used.has(key)) key = `${slug(base)}_${n++}`;
  used.add(key);
  return key;
}

/** First free numeric index at or above `wanted`, or the next free one. */
export function freeIndex(list: Indexed[], wanted: unknown): number {
  const safe = Number.isFinite(Number(wanted)) ? Number(wanted) : null;
  const used = new Set(list.map((n) => Number(n.index) || 0));
  return safe != null && safe >= 0 && !used.has(safe) ? safe : nextIndex(list);
}
