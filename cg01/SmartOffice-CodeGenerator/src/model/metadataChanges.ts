import type { AppColumn } from '../models/AppColumn';
import type { MetadataChange } from '../models/MetadataChange';
import { canonicalJson } from './designerCanonicalJson';

export function sameDocument<T>(left: T, right: T): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

/** Only changed rows are sent; the original snapshot is retained for conflict detection. */
export function getColumnChanges(original: AppColumn[], value: AppColumn[]): MetadataChange<AppColumn>[] {
  return value.flatMap((item) => {
    const before = original.find((column) => column.columnId === item.columnId) ?? null;
    return before && sameDocument(before, item) ? [] : [{ original: before, value: item }];
  });
}
