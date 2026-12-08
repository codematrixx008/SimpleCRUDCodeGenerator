import type { BsAppliedGridSearch, BsEnterpriseFilterGroup, BsEnterpriseGridFilterModel } from './types';

export function getAppliedGridFilters(filters: BsEnterpriseGridFilterModel | undefined, search?: BsAppliedGridSearch) {
  const columns = new Set<string>();
  const collect = (group?: BsEnterpriseFilterGroup): number => {
    return group?.rules.reduce((count, rule) => {
      if ('rules' in rule) return count + collect(rule);
      columns.add(rule.columnId);
      return count + 1;
    }, 0) ?? 0;
  };
  const columnCount = Object.entries(filters?.columns ?? {}).reduce((count, [id, filter]) => {
    const entries = Number(Boolean(filter.rule)) + Number(Boolean(filter.selectedValues));
    if (entries) columns.add(id);
    return count + entries;
  }, 0);
  const advancedCount = collect(filters?.advanced);
  collect(search?.criteria);
  return { columns, advancedCount, count: columnCount + advancedCount + Number(Boolean(search)) };
}
