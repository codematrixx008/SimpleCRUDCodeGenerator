import type { DesignerDocument, DesignerGridCatalogEntry, DesignerGridColumn, DesignerGridRelation, DesignerGridSettings } from '../models/designer/DesignerDocument';
import type { TableSchemaItem } from '../types/model';

export function defaultGridColumn(column: TableSchemaItem['columns'][number], index: number, hidden: boolean): DesignerGridColumn {
  const dataType = (column.metadata?.dataType ?? column.type).toLowerCase();
  const displayType = ['decimal', 'float'].includes(dataType) ? 'number' : dataType;
  return {
    GridID: 0, ColumnID: column.id, ColumnHeader: column.label, ColumnOrder: index,
    IsHidden: hidden, IsLink: false, DisplayType: displayType, RendererKey: null,
    ColumnWidth: null, MinWidth: null, Align: null, HeaderAlignment: null, Searchable: true,
    OptionsJson: null, Pinned: null, ValueKind: column.metadata?.valueKind ?? null, FormatJson: null,
  };
}

export function newGridSettings(table: TableSchemaItem): DesignerGridSettings {
  return {
    tableId: table.id,
    columns: table.columns.map((column, index) => defaultGridColumn(column, index, column.id === table.metadata?.primaryKeyColumnId)),
    sources: [{ SourceID: -1, GridID: 0, TableID: table.id, ParentSourceId: null, RelationId: null }],
  };
}

export function settingsFromCatalog(entry: DesignerGridCatalogEntry, referenceOnly = true): DesignerGridSettings {
  return {
    tableId: entry.Grid.TableID, gridId: entry.Grid.GridID,
    columns: [...entry.Columns].sort((a, b) => a.ColumnOrder - b.ColumnOrder),
    sources: entry.Sources, openTabId: entry.Grid.OpenTabId,
    schemaVersion: entry.Grid.SchemaVersion, rowIdColumnId: entry.Grid.RowIdColumnId, referenceOnly,
    executionMode: entry.Grid.ExecutionMode, executionRouteKey: entry.Grid.ExecutionRouteKey,
  };
}

export function settingsFromDocument(document: DesignerDocument, gridId: number | null): DesignerGridSettings | undefined {
  const grid = document.AppGrids.find((item) => item.GridID === gridId);
  if (!grid) return undefined;
  return settingsFromCatalog({ Grid: grid,
    Columns: document.AppGridColumns.filter((row) => row.GridID === gridId),
    Sources: document.AppGridSources.filter((row) => row.GridID === gridId),
  }, false);
}

/** Reuse an actual registered relation. Duplicate source tables are ambiguous because
 * AppGridColumns is keyed by ColumnID, not SourceID. Never invent a relation ID. */
export function addGridRelation(settings: DesignerGridSettings, parentSourceId: number, relation: DesignerGridRelation): DesignerGridSettings {
  if (settings.referenceOnly) throw new Error('Registered grid references are read only.');
  const parent = settings.sources.find((source) => source.SourceID === parentSourceId);
  if (!parent || parent.TableID !== relation.ParentTableID || relation.RelationId <= 0 ||
      settings.sources.some((source) => source.TableID === relation.TableID)) {
    throw new Error('Invalid or ambiguous registered grid relation.');
  }
  const sourceId = Math.min(0, ...settings.sources.map((source) => source.SourceID)) - 1;
  return { ...settings, sources: [...settings.sources, { SourceID: sourceId, GridID: settings.gridId ?? 0,
    TableID: relation.TableID, ParentSourceId: parentSourceId, RelationId: relation.RelationId }] };
}

export function removeGridRelation(settings: DesignerGridSettings, sourceId: number, columnIds: readonly number[]): DesignerGridSettings {
  const source = settings.sources.find((item) => item.SourceID === sourceId);
  if (settings.referenceOnly || !source || source.ParentSourceId == null ||
      settings.sources.some((item) => item.ParentSourceId === sourceId) ||
      settings.columns.some((column) => columnIds.includes(column.ColumnID))) {
    throw new Error('Remove dependent columns and child sources before removing a joined source.');
  }
  return { ...settings, sources: settings.sources.filter((item) => item.SourceID !== sourceId) };
}

/** A copied owner must not acquire write access to the original GridID.
 * Preserve its configuration, but allocate new grid/source identities on save. */
export function cloneGridSettings(settings: DesignerGridSettings): DesignerGridSettings {
  // Explicit catalog references remain references, including legacy fixed-source grids.
  if (settings.referenceOnly && settings.gridId != null) {
    return {
      ...settings,
      columns: settings.columns.map((column) => ({ ...column })),
      sources: settings.sources.map((source) => ({ ...source })),
    };
  }
  const sourceIds = new Map(settings.sources.map((source, index) => [source.SourceID, -(index + 1)]));
  return {
    tableId: settings.tableId,
    rowIdColumnId: settings.rowIdColumnId,
    columns: settings.columns.map((column) => ({ ...column, GridID: 0 })),
    sources: settings.sources.map((source) => ({
      ...source,
      GridID: 0,
      SourceID: sourceIds.get(source.SourceID)!,
      ParentSourceId: source.ParentSourceId == null ? null : sourceIds.get(source.ParentSourceId)!,
    })),
  };
}
