import type { AppCapabilities, AppDataContext } from './contracts';

/** Describes supported data operations, independently from users or roles. */
export function dataCapabilities(source: AppDataContext['source'], value?: AppCapabilities) {
  const local = source === 'local';
  return {
    writable: local || value?.writable === true,
    exportable: local || value?.export === true,
    versionedDetails: !local && value?.versionedDetails === true,
  };
}
