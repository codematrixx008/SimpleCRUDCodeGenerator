import type { BsEnterpriseGridState } from '../core/types';
import type { BsGridByIdSchema, BsGridChooserMetadata, GridChooserPreference } from './BsGridByIdProvider';
import { bsReconcileGridByIdState } from './bsReconcileGridByIdState';

/** One metadata snapshot; the chooser cannot grant access to an unregistered ID. */
export function bsGridIdColumnPool(metadata: BsGridChooserMetadata, preference: GridChooserPreference | null, allowSelection: boolean) {
  const allowed = metadata.Tables.flatMap(table => table.Columns)
    .filter(column => column.Selectable && !column.IsRowId).map(column => column.ColumnId);
  const valid = new Set(allowed);
  const defaults = metadata.DefaultVisibleColumnIds.filter(id => valid.has(id));
  const saved = preference?.VisibleColumnIds.filter(id => valid.has(id)) ?? [];
  const selected = [...new Set(saved.length ? saved : defaults)];
  const schemaIds = [...new Set(allowSelection ? [...selected, ...allowed] : [...selected, ...defaults])];
  return { selected, schemaIds, defaults };
}

export function bsGridIdInitialLayout(state: BsEnterpriseGridState, schema: BsGridByIdSchema,
  filterIds: string[] | undefined, selected: number[] | undefined, preference: GridChooserPreference | null,
  serverOwned: boolean): BsEnterpriseGridState {
  const desired = selected?.map(String) ?? (serverOwned ? schema.columns.filter(c => c.id !== schema.rowIdField && c.visible !== false).map(c => c.id) : undefined);
  const next = bsReconcileGridByIdState(state, schema.columns, filterIds, desired);
  const columns = { ...next.columns };
  for (const column of schema.columns) {
    const prior = columns[column.id];
    columns[column.id] = {
      ...prior,
      ...(serverOwned ? { width: preference?.Widths[column.id] ?? column.width ?? 160 } : {}),
      ...(column.id === schema.rowIdField ? { visible: false, pinned: null } : {}),
    };
  }
  if (!Object.values(columns).some(column => column.visible)) {
    const first = schema.columns.find(column => column.id !== schema.rowIdField && column.visible !== false);
    if (first) columns[first.id] = { ...columns[first.id], visible: true };
  }
  return { ...next, columns };
}

/** The current GridId layout is authoritative between explicit configuration loads. */
export function bsAcceptGridIdLayout(previous: BsEnterpriseGridState, proposed: BsEnterpriseGridState,
  schema: BsGridByIdSchema): BsEnterpriseGridState {
  const known = new Set(schema.columns.map(c => c.id));
  const order = [...new Set([...proposed.columnOrder.filter(id => known.has(id)), ...schema.columns.map(c => c.id)])];
  const columns: BsEnterpriseGridState['columns'] = Object.fromEntries(schema.columns.map(c => {
    const old = previous.columns[c.id] ?? { visible: c.visible !== false, width: c.width ?? 160, pinned: c.pinned ?? null };
    const value = proposed.columns[c.id] ?? old;
    return [c.id, { ...value,
      visible: c.id === schema.rowIdField ? false : c.hideable === false ? old.visible : value.visible,
      width: c.resizable === false ? old.width : value.width,
      pinned: c.id === schema.rowIdField ? null : c.pinnable === false ? old.pinned : value.pinned,
    }];
  }));
  // SQL requires a nonempty visible selection. Preserve the existing layout on last-hide.
  if (!order.some(id => id !== schema.rowIdField && columns[id].visible))
    return { ...proposed, columns: previous.columns, columnOrder: previous.columnOrder };
  return { ...proposed, columns, columnOrder: order };
}

export function bsGridIdPreference(state: BsEnterpriseGridState, rowId: string): GridChooserPreference {
  const ids = state.columnOrder.filter(id => id !== rowId && state.columns[id]?.visible && /^\d+$/.test(id));
  return {
    VisibleColumnIds: ids.map(Number),
    Widths: Object.fromEntries(ids.map(id => [id, Math.max(40, Math.min(2000, Math.round(state.columns[id].width)))])),
  };
}

/** Only expand the row projection when a newly shown column needs data. Hide/reorder do not reload rows. */
export function bsGridIdProjection(previous: number[], visible: number[]): number[] {
  const next = [...new Set([...previous, ...visible])];
  return next.length === previous.length ? previous : next;
}

export function bsGridIdChooserLayout(state: BsEnterpriseGridState, schema: BsGridByIdSchema,
  preference: GridChooserPreference, reset: boolean): BsEnterpriseGridState {
  const visible = new Set(preference.VisibleColumnIds.map(String));
  const order = [...new Set([...preference.VisibleColumnIds.map(String), ...state.columnOrder])];
  return { ...state, columnOrder: order, columns: Object.fromEntries(schema.columns.map(column => {
    const old = state.columns[column.id];
    return [column.id, {
      visible: column.id !== schema.rowIdField && visible.has(column.id),
      width: reset ? column.width ?? 160 : preference.Widths[column.id] ?? old?.width ?? column.width ?? 160,
      pinned: reset ? column.pinned ?? null : old ? old.pinned : column.pinned ?? null,
    }];
  })) };
}
