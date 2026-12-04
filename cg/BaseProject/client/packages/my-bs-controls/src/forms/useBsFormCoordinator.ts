import { useContext } from 'react';
import { BsFormContext } from './BsFormContext';
import type { BsFormCoordinator } from '../validation/hooks/BsFormCoordinator';

/** Optional current form session; no second form state or provider is created. */
export function useBsFormCoordinator<T extends object = Record<string, unknown>>() {
  return useContext(BsFormContext)?.form as BsFormCoordinator<T> | undefined;
}
