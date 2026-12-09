import type { ModuleRecordAdapter, ModuleDataEnvironment } from '../../../registry/moduleTypes';
import type { GenericRecord } from '../../../data/appData.types';
/** Detail URL adapter for collection-backed entities. No implicit first-record fallback. */
export function collectionRecordAdapter(collectionId: number, key: string): ModuleRecordAdapter {
  return {
    ensure: async (env: ModuleDataEnvironment, id: string): Promise<GenericRecord> => {
      const rows = await env.ensureCollection(collectionId);
      const record = rows.find(row => row.id === id);
      if (!record) throw Object.assign(new Error(`Unknown ${key} record: ${id}`), { status: 404 });
      return record;
    },
  };
}
