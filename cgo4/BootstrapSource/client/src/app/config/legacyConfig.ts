import type { AppDataContext } from '../../framework/data/api/contracts';
/** Keep pre-existing runtime override support; deprecated VITE_OFFICE_* flags are removed. */
export function readLegacyRuntimeConfig(): Partial<AppDataContext> {
  return (globalThis as typeof globalThis & { __OFFICE_CONFIG__?: Partial<AppDataContext> }).__OFFICE_CONFIG__ ?? {};
}
