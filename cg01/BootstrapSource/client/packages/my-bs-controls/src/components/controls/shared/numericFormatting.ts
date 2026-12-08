import type { ValueFormat, ValueKind } from './temporalFormatting';

export type NumericValueKind = Extract<ValueKind, 'integer' | 'float' | 'decimal' | 'currency' | 'percent'>;

export function formatNumericValue(value: number, kind: NumericValueKind, format?: ValueFormat): string {
  const digits = format?.fractionDigits ?? (kind === 'integer' ? 0 : kind === 'float' ? 4 : 2);
  const boundedDigits = Number.isInteger(digits) && digits >= 0 && digits <= 20 ? digits : 2;
  const currency = kind === 'currency' ? format?.currency ?? 'USD' : undefined;
  const options: Intl.NumberFormatOptions = {
    maximumFractionDigits: boundedDigits,
    minimumFractionDigits: kind === 'decimal' || currency ? boundedDigits : 0,
    ...(currency && { style: 'currency', currency }),
  };
  try {
    return new Intl.NumberFormat(format?.locale ?? 'en-US', options).format(value)
      + (kind === 'percent' ? '%' : '');
  } catch {
    return String(value);
  }
}

export function currencySymbol(format?: ValueFormat): string {
  const currency = format?.currency ?? 'USD';
  try {
    return new Intl.NumberFormat(format?.locale ?? 'en-US', { style: 'currency', currency })
      .formatToParts(0).find(part => part.type === 'currency')?.value ?? currency;
  } catch {
    return currency;
  }
}

/** Timezone selects the money notation. The configured currency keeps its identity. */
export function moneyFormat(format?: ValueFormat, timeZone?: string, fallback = 'en-US'): ValueFormat {
  const locale = timeZone === 'Asia/Kolkata' ? 'en-IN'
    : timeZone === 'Europe/London' ? 'en-GB' : fallback;
  return { ...format, locale: format?.locale ?? locale };
}

/** Editable currency text keeps the locale's decimal separator and omits display affixes. */
export function formatMoneyDraft(value: number, format: ValueFormat): string {
  const fractionDigits = format.fractionDigits ?? 2;
  const options: Intl.NumberFormatOptions = {
    useGrouping: false,
    minimumFractionDigits: Number.isInteger(fractionDigits) && fractionDigits >= 0 && fractionDigits <= 20
      ? fractionDigits : 2,
    maximumFractionDigits: 20,
  };
  try {
    return new Intl.NumberFormat(format.locale ?? 'en-US', options).format(value);
  } catch {
    return new Intl.NumberFormat('en-US', options).format(value);
  }
}

const parsers = new Map<string, (text: string) => number | null>();
const cleanLocaleText = (text: string) => text.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
  .replace(/[\u00a0\u202f]/g, ' ').trim();

/** Converts a displayed, grouped amount back to the form's numeric value. */
export function parseMoneyInput(text: string, format: ValueFormat): number | null {
  const locale = format.locale ?? 'en-US';
  const currency = (format.currency ?? 'USD').toUpperCase();
  const key = JSON.stringify([locale, currency]);
  let parse = parsers.get(key);
  if (!parse) {
    let integers: Intl.NumberFormat;
    try {
      integers = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    } catch {
      integers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
    }
    const supportedLocale = integers.resolvedOptions().locale;
    const parts = new Intl.NumberFormat(supportedLocale).formatToParts(-123456789.5);
    const group = parts.find(part => part.type === 'group')?.value
      .replace(/[\u00a0\u202f]/g, ' ');
    const decimal = parts.find(part => part.type === 'decimal')?.value ?? '.';
    const minus = parts.find(part => part.type === 'minusSign')?.value ?? '-';
    const digits = new Intl.NumberFormat(supportedLocale, { useGrouping: false });
    const characters = Array.from({ length: 10 }, (_, index) => cleanLocaleText(digits.format(index)));
    const normalizeDigits = (value: string) => {
      for (let index = 0; index < characters.length; index++) {
        if (characters[index] !== String(index)) value = value.replaceAll(characters[index], String(index));
      }
      return value;
    };
    const units = [...new Set([
      currency, currencySymbol({ locale: supportedLocale, currency }), currencySymbol({ currency }),
    ].map(cleanLocaleText))].sort((a, b) => b.length - a.length);

    parse = (raw) => {
      let number = normalizeDigits(cleanLocaleText(raw)).replaceAll(minus, '-');
      let sign = '';
      if (/^[+-]/.test(number)) {
        sign = number[0];
        number = number.slice(1).trim();
      }
      const prefix = units.find(unit => unit && number.startsWith(unit));
      const suffix = units.find(unit => unit && number.endsWith(unit));
      if (prefix) number = number.slice(prefix.length).trim();
      else if (suffix) number = number.slice(0, -suffix.length).trim();
      if (!sign && /^[+-]/.test(number)) {
        sign = number[0];
        number = number.slice(1).trim();
      }
      const [whole, fraction, ...extra] = number.split(decimal);
      if (extra.length || fraction !== undefined && !/^\d*$/.test(fraction)) return null;
      const grouped = Boolean(group && whole.includes(group));
      const digitsOnly = group ? whole.split(group).join('') : whole;
      if (!/^\d*$/.test(digitsOnly) || (!digitsOnly && !fraction) || digitsOnly.length > 309) return null;
      if (grouped && (!digitsOnly ||
        normalizeDigits(cleanLocaleText(integers.format(BigInt(digitsOnly)))) !== whole)) return null;
      const result = Number(`${sign}${digitsOnly || '0'}.${fraction ?? ''}`);
      return Number.isFinite(result) ? result : null;
    };
    parsers.set(key, parse);
  }
  return parse(text);
}
