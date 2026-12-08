import { bsDateOnlyToISO } from '../../../forms/dateOnly';

export interface BsDateRangeValue {
  /** ISO civil date (yyyy-mm-dd), or an empty string while editing. */
  from: string;
  /** ISO civil date (yyyy-mm-dd), or an empty string while editing. */
  to: string;
}

export function getBsDateRangeError(value: unknown, required = false): 'required' | 'invalid' | 'order' | undefined {
  if (value == null || value === '') return required ? 'required' : undefined;
  if (typeof value !== 'object') return 'invalid';

  const { from, to } = value as Partial<BsDateRangeValue>;
  if (from === '' && to === '') return required ? 'required' : undefined;
  if (typeof from !== 'string' || typeof to !== 'string' ||
      !from || !to || bsDateOnlyToISO(from) !== from || bsDateOnlyToISO(to) !== to) return 'invalid';
  return from > to ? 'order' : undefined;
}
