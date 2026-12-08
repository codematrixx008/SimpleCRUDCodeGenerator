import type { AppColumn } from '../models/AppColumn';

export const sqlColumnKeys = ['sqlDataType', 'sqlIsNullable', 'sqlIsIdentity', 'sqlDefaultExpression',
  'sqlIsComputed', 'sqlComputedExpression', 'sqlIsRowVersion', 'sqlScale'] as const;
export type SqlColumnKey = typeof sqlColumnKeys[number];
export function emptySqlColumnProperties(): Pick<AppColumn, SqlColumnKey> {
  return Object.fromEntries(sqlColumnKeys.map(key => [key, null])) as Pick<AppColumn, SqlColumnKey>;
}
export function hydrateSqlColumnProperties(row: AppColumn, initial: AppColumn[]): AppColumn {
  const fresh = initial.find(item => item.tableId === row.tableId && item.columnId === row.columnId);
  const missing = Object.fromEntries(sqlColumnKeys.filter(key => !(key in row)).map(key => [key, fresh?.[key] ?? null]));
  return { ...row, ...missing };
}
export const auditRoles = ['CreatedUtc', 'CreatedByUserId', 'ModifiedUtc', 'ModifiedByUserId'] as const;
export type AuditRole = typeof auditRoles[number];

// An audit role is standalone. Never replace existing validation/lookup policies silently.
export function auditRoleSettings(column: AppColumn): { value: string; editable: boolean } {
  try {
    const parsed: unknown = column.validationSettingsJson == null ? {} : JSON.parse(column.validationSettingsJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { value: '', editable: false };
    const settings = parsed as Record<string, unknown>;
    const value = typeof settings.AuditRole === 'string' ? settings.AuditRole : '';
    return { value, editable: Object.keys(settings).every(key => key === 'AuditRole') };
  } catch { return { value: '', editable: false }; }
}
export function patchAuditRole(column: AppColumn, value: string): Partial<AppColumn> {
  if (!auditRoleSettings(column).editable || (value !== '' && !auditRoles.some(role => role === value)))
    throw new Error('Invalid or conflicting Audit Role settings.');
  return { validationSettingsJson: value === '' ? null : JSON.stringify({ AuditRole: value }) };
}
export const sqlTypesByLogicalType: Record<string, string[]> = {
  text: ['nvarchar', 'varchar', 'nchar', 'char', 'rowversion', 'uniqueidentifier'],
  integer: ['int', 'bigint', 'smallint', 'tinyint'],
  decimal: ['decimal', 'numeric', 'money', 'smallmoney'],
  float: ['float', 'real'], boolean: ['bit'], date: ['date'], time: ['time'],
  datetime: ['datetime', 'datetime2', 'smalldatetime', 'datetimeoffset'],
};
