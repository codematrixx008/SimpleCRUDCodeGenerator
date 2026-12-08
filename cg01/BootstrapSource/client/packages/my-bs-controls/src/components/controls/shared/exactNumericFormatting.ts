import type { ValueFormat } from './temporalFormatting';

const int64Min = -(1n << 63n);
const int64Max = (1n << 63n) - 1n;

export function isSignedBigInt64(value: unknown): value is string {
  if (typeof value !== 'string' || !/^-?\d+$/.test(value)) return false;
  const parsed = BigInt(value);
  return parsed >= int64Min && parsed <= int64Max;
}

export function isExactDecimal(value: unknown, scale: number): value is string {
  return typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value)
    && (value.split('.')[1]?.length ?? 0) <= scale;
}

export function formatExactNumber(value: string, scale: number, format: ValueFormat): string {
  try {
    const formatter = new Intl.NumberFormat(format.locale, {
      minimumFractionDigits: scale,
      maximumFractionDigits: scale,
      ...(format.currency ? { style: 'currency', currency: format.currency } : {}),
    });
    // Intl accepts a decimal string directly, preserving digits beyond Number precision.
    return (formatter.format as unknown as (text: string) => string)(value);
  } catch {
    return value;
  }
}
