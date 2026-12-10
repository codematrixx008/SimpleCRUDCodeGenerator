/** SQL grid JSON uses the target NumericGridColumn / ValueFormat contracts. */
export type GridJsonObject = Record<string, unknown>;

export function readGridFormat(json: string | null): GridJsonObject | null {
  if (json == null) return {};
  try {
    const value: unknown = JSON.parse(json);
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as GridJsonObject : null;
  } catch {
    return null;
  }
}

export function patchGridFormat(json: string | null, key: string, value: string | number | undefined): string | null {
  const current = readGridFormat(json);
  if (current === null) throw new Error('Existing format has an unsupported shape.');
  const next = { ...current };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return Object.keys(next).length ? JSON.stringify(next) : null;
}

export function readGridOptions(json: string | null): unknown[] | null {
  if (json == null) return [];
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export function isGridOption(value: unknown): value is GridJsonObject & { value: string | number; label: string } {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as GridJsonObject;
  return (typeof row.value === 'string' || typeof row.value === 'number') && typeof row.label === 'string';
}

export function writeGridOptions(rows: readonly unknown[]): string | null {
  return rows.length ? JSON.stringify(rows) : null;
}
