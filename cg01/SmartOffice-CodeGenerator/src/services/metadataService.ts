import { choiceGroupCatalogApi, type ChoiceGroupCatalogEntry } from '../api/choiceGroupCatalogApi';
import { appColumnsApi } from '../api/appColumnsApi';
import { appTablesApi } from '../api/appTablesApi';
import type { AppColumn } from '../models/AppColumn';
import type { AppTable } from '../models/AppTable';
import { selectDesignerTableIds, toDesignerSchema, validateMetadataCatalog } from '../model/databaseMetadata';
import type { TableSchema } from '../types/model';

export interface MetadataCatalog {
  tables: AppTable[];
  columns: AppColumn[];
  choiceGroups?: ChoiceGroupCatalogEntry[];
}

export async function loadMetadataCatalog(signal?: AbortSignal): Promise<MetadataCatalog> {
  const [tables, columns, choiceGroups] = await Promise.all([
    appTablesApi.getAll(signal),
    appColumnsApi.getAll(signal),
    choiceGroupCatalogApi.getAll(signal),
  ]);
  validateMetadataCatalog(tables, columns);
  return { tables, columns, choiceGroups };
}

export function getDesignerSchema(catalog: MetadataCatalog): TableSchema {
  validateMetadataCatalog(catalog.tables, catalog.columns);
  const ids = selectDesignerTableIds(catalog.tables, import.meta.env.VITE_DESIGNER_TABLE_IDS);
  return {
    tables: ids.flatMap((id) => {
      const table = catalog.tables.find((item) => item.tableId === id);
      if (!table) throw new Error(`Designer table ${id} is not registered.`);
      return toDesignerSchema(table, catalog.columns.filter((item) => item.tableId === id)).tables;
    }),
  };
}
