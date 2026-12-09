import type { ChildNode, TableSchema, TableSchemaItem, TabNode } from '../types/model';
import { normalizeTabName, slug } from './helpers';

export function findModuleTable(tab: TabNode, { tables }: TableSchema): TableSchemaItem | undefined {
  if (tab.tableId !== undefined) return tables.find((table) => table.id === tab.tableId);
  const name = tab.name.trim().toLowerCase();
  const key = slug(name);
  return tables.find((table) => table.name.trim().toLowerCase() === name) ??
    tables.find((table) => table.key === key) ??
    tables.find((table) => table.key === tab.schemaKey) ??
    tables.find((table) => normalizeTabName(table.name).toLowerCase() === name);
}

export function isListChild(child: ChildNode): boolean {
  return (child.childTabType ?? 'List') === 'List';
}

export function hasPageList(child: ChildNode): boolean {
  return isListChild(child) || !!child.pageList?.manual;
}

export function getPageList(child: ChildNode, tab: TabNode, tables: TableSchema) {
  const settings = child.pageList;
  const tableId = child.gridSettings?.tableId ?? settings?.tableId ?? settings?.schema?.id;
  const schema = tableId === undefined
    ? findModuleTable(tab, tables)
    : tables.tables.find((table) => table.id === tableId);
  if (child.gridSettings) {
    const columns = [...child.gridSettings.columns].sort((a, b) => a.ColumnOrder - b.ColumnOrder).map((row) => {
      const field = tables.tables.flatMap((table) => table.columns).find((column) => column.id === row.ColumnID);
      return { ...(field ?? { id: row.ColumnID, key: String(row.ColumnID), name: row.ColumnHeader, type: row.DisplayType }),
        label: row.ColumnHeader, visible: !row.IsHidden };
    });
    return { schema, columns };
  }
  const order = new Map(settings?.order?.map((key, index) => [key, index]));
  const hidden = new Set(settings?.hidden);
  const columns = (schema?.columns ?? [])
    .filter((column) => !settings?.gridId || settings.newGrid || order.has(column.key))
    .map((column) => ({ ...column, visible: !hidden.has(column.key) }))
    .sort((a, b) => (order.get(a.key) ?? Infinity) - (order.get(b.key) ?? Infinity));
  return { schema, columns };
}
