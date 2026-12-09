export interface AppTable {
  tableId: number;
  tableName: string;
  primaryKeyColumnId: number;
  tableLabel: string;
  softDeleteColumnName: string | null;
  isStandardGridSource?: boolean;
}
