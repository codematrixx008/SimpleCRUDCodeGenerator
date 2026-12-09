import type { BsEnterpriseColumnConfig, BsEnterpriseGridRow, BsEnterpriseSortRule } from '../../core/types';
import { compareValue, isNumericType, isTemporalType } from '../../core/valueTypes';
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortRows<T extends BsEnterpriseGridRow>(rows: T[], sort: BsEnterpriseSortRule[], columns: BsEnterpriseColumnConfig[]): T[] {
  if (!sort.length) return rows;
  const lookup = new Map(columns.map(c => [c.id, c]));
  return rows.map((row, index) => ({ row, index })).sort((a, b) => {
    for (const rule of sort) {
      const column = lookup.get(rule.columnId); if (!column) continue;
      const av = a.row[column.field], bv = b.row[column.field];
      const emptyA = av == null || av === '', emptyB = bv == null || bv === '';
      if (emptyA || emptyB) { if (emptyA !== emptyB) return emptyA ? 1 : -1; continue; }
      const type = column.dataType;
      const aValue = compareValue(av, type), bValue = compareValue(bv, type);
      let n: number;
      if (isNumericType(type) || isTemporalType(type) || type === 'boolean') {
        const aNumber = Number(aValue), bNumber = Number(bValue);
        if (Number.isNaN(aNumber) || Number.isNaN(bNumber)) {
          if (Number.isNaN(aNumber) !== Number.isNaN(bNumber)) return Number.isNaN(aNumber) ? 1 : -1;
          continue;
        }
        n = aNumber - bNumber;
      } else n = collator.compare(String(aValue), String(bValue));
      if (n) return n * (rule.direction === 'asc' ? 1 : -1);
    }
    return a.index - b.index;
  }).map(item => item.row);
}
