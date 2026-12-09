import type { ModuleCrudRuntime } from './crudContracts';
/** Runtime dispatch is based on owner namespace, never the caller's selected tab. */
export function composeCrudRuntimes(
  owners: Readonly<Record<string, ModuleCrudRuntime>>,
  fallback: ModuleCrudRuntime,
): ModuleCrudRuntime {
  const forOwner = (key: string) => owners[key] ?? fallback;
  return {
    getRows: (owner, moduleKey) => forOwner(owner.moduleKey).getRows(owner, moduleKey),
    canEdit: (owner, moduleKey) => forOwner(owner.moduleKey).canEdit(owner, moduleKey),
    commitRows: (owner, moduleKey, update) => forOwner(owner.moduleKey).commitRows(owner, moduleKey, update),
    openEditor: fallback.openEditor,
    notify: fallback.notify,
  };
}
