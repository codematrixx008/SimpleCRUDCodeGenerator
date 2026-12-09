import type { GridQueryResponse, GridChooserMetadata, NumericGridColumn } from '../../../packages/grid-query-core/src/index.mjs';

/**
 * SQL GridId wire contract boundary. The SP uses PascalCase. Accept the equivalent
 * camelCase field spelling if a JSON serializer changes property casing, but never
 * hide a missing Schema.Columns or Data.Rows behind a successful empty grid.
 */
type JsonObject = Record<string, unknown>;
const object = (value: unknown): value is JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const field = (source: JsonObject, name: string): unknown =>
  source[name] ?? source[name[0].toLowerCase() + name.slice(1)];
const keys = (value: unknown): string => object(value) ? Object.keys(value).slice(0, 18).join(', ') || '(empty object)' :
  Array.isArray(value) ? '(array)' : `(${typeof value})`;
function invalid(path: string, value: unknown): never {
  throw new Error(`GridId API contract error: expected ${path}; received keys: ${keys(value)}. Check the /api/grids/query Response tab and the deployed SQL stored procedure.`);
}
const integer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value);

function expectedId(gridId: number): number {
  if (!integer(gridId) || gridId < 1001 || gridId > 1999) invalid('requested GridId in range 1001–1999', gridId);
  return gridId;
}

export function readGridQueryResponse(
  raw: unknown,
  requestedGridId: number,
  includeSchema: boolean,
  expectedRowIdColumnId?: number,
): GridQueryResponse {
  expectedId(requestedGridId);
  if (!object(raw)) invalid('JSON object', raw);
  const gridId = field(raw, 'GridId');
  const version = field(raw, 'SchemaVersion');
  if (!integer(gridId) || gridId !== requestedGridId) invalid(`GridId = ${requestedGridId}`, raw);
  if (!integer(version) || version < 1) invalid('numeric SchemaVersion', raw);

  const data = field(raw, 'Data');
  if (!object(data)) invalid('Data object', raw);
  const rows = field(data, 'Rows');
  if (!Array.isArray(rows)) invalid('Data.Rows array', data);
  const pageNumber = field(data, 'PageNumber');
  const pageSize = field(data, 'PageSize');
  const totalCount = field(data, 'TotalCount');
  const totalPages = field(data, 'TotalPages');
  if (![pageNumber, pageSize, totalCount, totalPages].every(integer))
    invalid('Data.PageNumber, PageSize, TotalCount and TotalPages as integers', data);
  if (rows.some(row => !object(row))) invalid('Data.Rows containing only row objects', data);
  const response: GridQueryResponse = {
    GridId: gridId,
    SchemaVersion: version,
    Data: {
      PageNumber: pageNumber as number,
      PageSize: pageSize as number,
      TotalCount: totalCount as number,
      TotalPages: totalPages as number,
      Rows: rows as GridQueryResponse['Data']['Rows'],
    },
  };

  const exportCapabilities = field(raw, 'ExportCapabilities');
  if (object(exportCapabilities)) {
    const dateRangeLabel = field(exportCapabilities, 'DateRangeLabel');
    const formats = field(exportCapabilities, 'Formats');
    const allowSelected = field(exportCapabilities, 'AllowSelected');
    const allowAllMatching = field(exportCapabilities, 'AllowAllMatching');
    if (formats !== undefined && (!Array.isArray(formats) || !formats.length ||
        !formats.every(value => value === 'csv' || value === 'xlsx' || value === 'pdf') || new Set(formats).size !== formats.length))
      invalid('ExportCapabilities.Formats containing unique supported formats', exportCapabilities);
    if (allowSelected !== undefined && typeof allowSelected !== 'boolean') invalid('ExportCapabilities.AllowSelected boolean', exportCapabilities);
    if (allowAllMatching !== undefined && typeof allowAllMatching !== 'boolean') invalid('ExportCapabilities.AllowAllMatching boolean', exportCapabilities);
    response.ExportCapabilities = {
      ...(formats !== undefined ? { Formats: formats as ('csv' | 'xlsx' | 'pdf')[] } : {}),
      ...(typeof allowSelected === 'boolean' ? { AllowSelected: allowSelected } : {}),
      ...(typeof allowAllMatching === 'boolean' ? { AllowAllMatching: allowAllMatching } : {}),
      ...(typeof dateRangeLabel === 'string' && dateRangeLabel ? { DateRangeLabel: dateRangeLabel } : {}),
    };
  }

  const schema = field(raw, 'Schema');
  if (includeSchema && !object(schema)) invalid('Schema object (IncludeSchema=true)', raw);
  if (object(schema)) {
    const columns = field(schema, 'Columns');
    const rowId = field(schema, 'RowIdColumnId');
    if (!Array.isArray(columns)) invalid('Schema.Columns array', schema);
    if (!integer(rowId) || rowId <= 0) invalid('Schema.RowIdColumnId as a positive numeric ColumnId', schema);
    const ids = new Set<number>();
    const normalizedColumns: NumericGridColumn[] = columns.map((column: unknown) => {
      if (!object(column)) invalid('Schema.Columns[] as an object', column);
      const id = field(column, 'ColumnId');
      const header = field(column, 'ColumnHeader');
      const dataType = field(column, 'DataType');
      if (!integer(id) || id <= 0 || typeof header !== 'string' || typeof dataType !== 'string')
        invalid('Schema.Columns[] with numeric ColumnId, ColumnHeader and DataType', column);
      if (ids.has(id)) invalid(`unique Schema.Columns[].ColumnId (duplicate ${id})`, column);
      ids.add(id);
      // Keep explicit rendering settings (isLink, displayType, rendererKey, ...).
      return {
        ...column,
        ColumnId: id,
        ColumnHeader: header,
        DataType: dataType,
        ColumnOrder: (field(column, 'ColumnOrder') as number | undefined) ?? 0,
        IsHidden: (field(column, 'IsHidden') as boolean | undefined),
      } as NumericGridColumn;
    });
    if (!ids.has(rowId)) invalid(`Schema.Columns[] containing RowIdColumnId ${rowId}`, schema);
    response.Schema = { RowIdColumnId: rowId, Columns: normalizedColumns };
  }
  // Schema is authoritative. On IncludeSchema=false the caller supplies the
  // previously loaded RowIdColumnId. Never skip validation when Schema is
  // omitted: the caller must supply that schema-derived value explicitly.
  const keyColumnId = response.Schema?.RowIdColumnId ?? expectedRowIdColumnId;
  if (!integer(keyColumnId) || keyColumnId <= 0) {
    invalid('RowIdColumnId from Schema or previously loaded schema', raw);
  }
  const key = String(keyColumnId);
  const seenIds = new Set<string>();
  for (const row of rows) {
    if (!object(row) || row[key] === undefined || row[key] === null || String(row[key]) === '') {
      invalid(`Data.Rows[] containing stable numeric RowId key ${key}`, data);
    }
    const rawId = row[key];
    if (typeof rawId !== 'string' && !integer(rawId)) invalid('scalar RowId', rawId);
    const recordId = String(rawId);
    if (seenIds.has(recordId)) {
      invalid(`Data.Rows[] with unique RowId values for ColumnId ${key}`, data);
    }
    seenIds.add(recordId);
  }
  return response;
}

/** Existing Employee parser API preserved for callers/tests. */
export function readEmployeeGridQueryResponse(
  raw: unknown,
  includeSchema: boolean,
  expectedRowIdColumnId?: number,
): GridQueryResponse {
  return readGridQueryResponse(raw, 1010, includeSchema, expectedRowIdColumnId);
}

export function readGridChooserMetadata(raw: unknown, requestedGridId: number): GridChooserMetadata {
  expectedId(requestedGridId);
  if (!object(raw)) invalid('chooser metadata object', raw);
  const tables = field(raw, 'Tables');
  const defaults = field(raw, 'DefaultVisibleColumnIds');
  const gridId = field(raw, 'GridId');
  const version = field(raw, 'SchemaVersion');
  const rowId = field(raw, 'RowIdColumnId');
  if (gridId !== requestedGridId || !integer(version) || version < 1 || !integer(rowId) || rowId <= 0) {
    invalid('chooser GridId/SchemaVersion/RowIdColumnId', raw);
  }
  if (!Array.isArray(tables)) invalid('chooser Tables array', raw);
  if (!Array.isArray(defaults) || !defaults.every(integer)) invalid('chooser DefaultVisibleColumnIds array', raw);
  const normalized = tables.map((table: unknown) => {
    if (!object(table)) invalid('chooser Tables[] object', table);
    const columns = field(table, 'Columns');
    if (!Array.isArray(columns)) invalid('chooser Tables[].Columns array', table);
    const tableId = field(table, 'TableId');
    const tableName = field(table, 'TableName');
    if (!integer(tableId) || typeof tableName !== 'string') invalid('chooser TableId/TableName', table);
    return {
      TableId: tableId,
      TableName: tableName,
      TableLabel: (field(table, 'TableLabel') as string | undefined) ?? tableName,
      Columns: columns.map((column: unknown) => {
        if (!object(column)) invalid('chooser Tables[].Columns[] object', column);
        const id = field(column, 'ColumnId');
        if (!integer(id)) invalid('chooser Tables[].Columns[].ColumnId', column);
        return {
          ColumnId: id,
          ColumnHeader: field(column, 'ColumnHeader'),
          DataType: field(column, 'DataType'),
          IsRowId: field(column, 'IsRowId'),
          Selectable: field(column, 'Selectable'),
          DefaultVisible: field(column, 'DefaultVisible'),
        };
      }),
    };
  });
  // The chooser can omit the hidden key, but cannot advertise unknown or duplicate IDs.
  const selectable = new Set<number>();
  const seen = new Set<number>();
  for (const table of normalized) {
    for (const column of table.Columns) {
      const id = column.ColumnId;
      if (id <= 0 || seen.has(id)) invalid('unique positive chooser ColumnId', column);
      seen.add(id);
      if (column.IsRowId === true && id !== rowId)
        invalid(`chooser row-ID column matching RowIdColumnId ${rowId}`, raw);
      if (column.Selectable === true) {
        if (id === rowId) invalid('hidden RowId cannot be selectable', column);
        selectable.add(id);
      }
    }
  }
  if (new Set(defaults).size !== defaults.length || defaults.some(id => !selectable.has(id)))
    invalid('unique defaults from selectable chooser columns', raw);
  return {
    GridId: gridId,
    SchemaVersion: version,
    RowIdColumnId: rowId,
    DefaultVisibleColumnIds: defaults,
    Tables: normalized as GridChooserMetadata['Tables'],
  };
}

/** Existing Employee chooser API preserved for regression fixtures. */
export function readEmployeeGridChooserMetadata(raw: unknown): GridChooserMetadata {
  return readGridChooserMetadata(raw, 1010);
}
