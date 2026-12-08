import type { BsEnterpriseColumnConfig, BsEnterpriseFilterGroup, BsEnterpriseFilterRule, BsEnterpriseGridState } from '../core/types';

/** GridId-only schema refresh: keep all valid user preferences, prune removed ColumnIds.
 * Normal/static Grid mode never calls this function. */
export function bsReconcileGridByIdState(
  saved: BsEnterpriseGridState,
  columns: BsEnterpriseColumnConfig[],
  allowedFilterColumnIds?: string[],
  selectedOrder?: string[],
): BsEnterpriseGridState {
  const valid = new Set(columns.map(column => column.id));
  const validFilters = new Set(allowedFilterColumnIds ?? columns.map(column => column.id));
  let changed = false;
  const columnEntries = Object.entries(saved.columns).filter(([key]) => {
    const keep = valid.has(key); if (!keep) changed = true; return keep;
  });
  const order = saved.columnOrder.filter(id => {
    const keep = valid.has(id); if (!keep) changed = true; return keep;
  });
  const sorted = saved.sort.filter(rule => {
    const keep = validFilters.has(rule.columnId); if (!keep) changed = true; return keep;
  });
  const filteredEntries = Object.entries(saved.filters.columns).filter(([id]) => {
    const keep = validFilters.has(id); if (!keep) changed = true; return keep;
  });
  const prune = (group: BsEnterpriseFilterGroup): BsEnterpriseFilterGroup => ({
    ...group,
    rules: group.rules.flatMap<BsEnterpriseFilterGroup | BsEnterpriseFilterRule>(rule => {
      if ('rules' in rule) {
        const child = prune(rule);
        if (child.rules.length) return [child];
        changed = true;
        return [];
      }
      if (validFilters.has(rule.columnId)) return [rule];
      changed = true;
      return [];
    }),
  });
  const advanced = prune(saved.filters.advanced);
  // Visible projection is authoritative only when a user has applied a GridId chooser.
  // Preserve sort/filter dependencies for related fields even when not visible.
  const preferred = selectedOrder?.filter(id => valid.has(id));
  const finalOrder = preferred ? [...new Set([...preferred, ...columns.map(column => column.id)])] : [...new Set([...order, ...columns.map(column => column.id)])];
  if (finalOrder.join('\0') !== saved.columnOrder.join('\0')) changed = true;
  const nextColumns = Object.fromEntries(columnEntries);
  for (const column of columns) {
    const prior = nextColumns[column.id];
    const shouldShow = preferred ? preferred.includes(column.id) : (prior?.visible ?? column.visible !== false);
    if (!prior || (preferred && prior.visible !== shouldShow)) changed = true;
    nextColumns[column.id] = {width:prior?.width ?? column.width ?? 160,pinned:prior ? prior.pinned : column.pinned ?? null,visible:shouldShow};
  }
  if (!changed) return saved;
  return {
    ...saved,
    columns: nextColumns,
    columnOrder: finalOrder,
    sort: sorted,
    filters: { columns: Object.fromEntries(filteredEntries), advanced },
    page: sorted.length !== saved.sort.length || filteredEntries.length !== Object.keys(saved.filters.columns).length ||
      JSON.stringify(advanced) !== JSON.stringify(saved.filters.advanced) ? 0 : saved.page,
    // selectedRowIds and appearance intentionally survive schema changes.
  };
}
