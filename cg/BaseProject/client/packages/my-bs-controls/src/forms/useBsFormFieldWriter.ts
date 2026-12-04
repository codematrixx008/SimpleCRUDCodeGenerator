import { useCallback, useContext } from 'react';
import { BsFormContext } from './BsFormContext';

/** Neutral helper for external modal lookup selection into an already-bound form. */
export function useBsFormFieldWriter() {
  const context = useContext(BsFormContext);
  return useCallback((fieldName: string, value: unknown): boolean => {
    if (!context || !context.isCurrent()) return false;
    context.onFieldChange(fieldName, value, {
      fieldName,
      reason: 'lookup',
      rawValue: value,
    });
    return true;
  }, [context]);
}
