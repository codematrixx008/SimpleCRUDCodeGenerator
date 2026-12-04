import { useModuleCrudRuntime } from './ModuleCrudRuntime';
import type { CrudRow, ModuleCrudRuntime, OwnerRef } from './crudContracts';
/** Public module-view hook; owner adapter controls local/server storage. */
export function useModuleCrudView<Row extends CrudRow>(owner: OwnerRef, moduleKey: string,
  override?: ModuleCrudRuntime) {
  const runtime = useModuleCrudRuntime(override);
  return {
    rows: runtime.getRows(owner, moduleKey) as Row[],
    canEdit: runtime.canEdit(owner, moduleKey),
    runtime,
  };
}
