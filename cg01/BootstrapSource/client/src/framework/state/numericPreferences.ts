import type { NumericAlignment } from 'my-bs-controls';

export const DEFAULT_NUMERIC_ALIGNMENT: NumericAlignment = 'right';

export function normalizeNumericAlignment(value: unknown): NumericAlignment {
  return value === 'left' || value === 'center' ? value : DEFAULT_NUMERIC_ALIGNMENT;
}

