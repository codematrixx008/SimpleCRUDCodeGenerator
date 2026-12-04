import type { AppColumn } from '../models/AppColumn';
import type { AppTable } from '../models/AppTable';
import type { TableSchema } from '../types/model';

/** Metadata IDs are positive SQL INT values, matching MetadataWriteRepository. */
function isMetadataId(value: number): boolean {
  return Number.isInteger(value) && value > 0 && value <= 2147483647;
}

/** Validate the global identities used by layout ColumnID references before exposing a catalog. */
export function validateMetadataCatalog(tables: AppTable[], columns: AppColumn[]): void {
  const tableIds = new Set<number>();
  const columnIds = new Set<number>();
  for (const table of tables) {
    if (!isMetadataId(table.tableId) || tableIds.has(table.tableId)) {
      throw new Error('Invalid or duplicate table identity in metadata catalog.');
    }
    tableIds.add(table.tableId);
  }
  for (const column of columns) {
    if ('choiceGroup' in column || column.choiceGroupId != null && !isMetadataId(column.choiceGroupId)) {
      throw new Error('Incompatible App Choice identity. Expected nullable numeric ChoiceGroupId; reload matching AC01 metadata.');
    }
    if (!isMetadataId(column.columnId) || columnIds.has(column.columnId) || !tableIds.has(column.tableId)) {
      throw new Error('Invalid, duplicate or orphan column identity in metadata catalog.');
    }
    columnIds.add(column.columnId);
  }
}

/** Adapt the SQL metadata without allocating or changing database identifiers. */
export function toDesignerSchema(table: AppTable, columns: AppColumn[]): TableSchema {
  if (!isMetadataId(table.tableId) || !isMetadataId(table.primaryKeyColumnId) ||
      !table.tableName?.trim() || !Array.isArray(columns)) {
    throw new Error('Invalid table metadata returned by the API.');
  }

  const ids = new Set<number>();
  const physicalNames = new Set<string>();
  for (const column of columns) {
    if ('choiceGroup' in column || column.choiceGroupId != null && !isMetadataId(column.choiceGroupId)) {
      throw new Error('Incompatible App Choice identity. Expected nullable numeric ChoiceGroupId; reload matching AC01 metadata.');
    }
    if (
      column.tableId !== table.tableId ||
      !isMetadataId(column.columnId) ||
      !column.columnName?.trim() ||
      ids.has(column.columnId) ||
      physicalNames.has(column.columnName)
    ) {
      throw new Error('Invalid or duplicate database column metadata.');
    }
    ids.add(column.columnId);
    physicalNames.add(column.columnName);
  }

  if (!ids.has(table.primaryKeyColumnId)) {
    throw new Error('The registered primary key is missing from AppColumns.');
  }

  return {
    tables: [
      {
        id: table.tableId,
        key: String(table.tableId),
        name: table.tableName,
        metadata: table,
        columns: [...columns].sort((a, b) => a.columnId - b.columnId).map((column) => ({
          id: column.columnId,
          key: String(column.columnId),
          name: column.columnName,
          label: column.columnHeader ?? column.columnName,
          type: column.dataType,
          metadata: column,
        })),
      },
    ],
  };
}

/** The active module allowlist is configuration, not bundled table metadata. */
export function parseDesignerTableIds(value = '8400,8380'): number[] {
  const ids = value.split(',').map((item) => Number(item.trim()));
  if (ids.some((id) => !isMetadataId(id))) {
    throw new Error('VITE_DESIGNER_TABLE_IDS must contain comma-separated positive SQL integer IDs.');
  }
  return [...new Set(ids)];
}

/** Reuse an explicit deployment restriction when configured; otherwise expose the registered catalog. */
export function selectDesignerTableIds(tables: AppTable[], configured?: string): number[] {
  return configured?.trim() ? parseDesignerTableIds(configured) : tables.map((table) => table.tableId);
}

/** NULL means inherit the existing field/control default, not explicitly excluded. */
export function isIncludedInForm(column: AppColumn): boolean {
  return column.includedInForm ?? Boolean(column.fieldName && column.controlType);
}
