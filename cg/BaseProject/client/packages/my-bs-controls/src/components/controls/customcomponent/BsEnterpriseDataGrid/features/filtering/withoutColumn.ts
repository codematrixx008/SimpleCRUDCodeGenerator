import type { BsEnterpriseFilterGroup, BsEnterpriseFilterRule, BsEnterpriseGridFilterModel } from '../../core/types';
/** Distinct values honour every other filter, including nested advanced groups. */
export function withoutColumn(filters: BsEnterpriseGridFilterModel, columnId: string): BsEnterpriseGridFilterModel {
  const group = (value: BsEnterpriseFilterGroup): BsEnterpriseFilterGroup => ({ ...value, rules: value.rules.flatMap<BsEnterpriseFilterGroup | BsEnterpriseFilterRule>(rule => {
    if ('rules' in rule) { const nested = group(rule); return nested.rules.length ? [nested] : []; }
    return rule.columnId === columnId ? [] : [rule];
  }) });
  return { columns: Object.fromEntries(Object.entries(filters.columns).filter(([id]) => id !== columnId)), advanced: group(filters.advanced) };
}
