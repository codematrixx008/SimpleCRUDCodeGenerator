import {
  bsCreateGridQuery, bsSystemContextFilters, bsCompactGridQuery,
  type BsGridQuery,
} from 'my-bs-controls/grid-contracts';
import type { BsEnterpriseColumnFilter, BsEnterpriseFilterRule, BsEnterpriseGridFilterModel, BsEnterpriseSortRule } from 'my-bs-controls/enterprise-grid';

/** One transport DTO for Employees and every generic collection. Navigation
 * contextIds never go on the wire outside filters.system. Search-form text is
 * encoded inside advanced; grid quick-search stays in `search`.
 */
export type AppGridQuery = BsGridQuery<BsEnterpriseFilterRule, BsEnterpriseColumnFilter>;
export interface AppGridQueryInput {
  scopeKey: string;
  page: number;
  pageSize: number;
  sort: BsEnterpriseSortRule[];
  filters: BsEnterpriseGridFilterModel;
  search: string;
  contextIds?: Readonly<Record<string, string>>;
  moduleText?: string;
}
export function buildAppGridQuery(input: AppGridQueryInput): AppGridQuery {
  return bsCreateGridQuery({
    ...input,
    system: bsSystemContextFilters(input.contextIds) as AppGridQuery['filters']['system'],
  });
}

/** Shared HTTP-boundary serializer; builders and persisted Grid state remain full. */
export const compactAppGridQuery = (query: Omit<AppGridQuery, 'page' | 'pageSize'> &
  Partial<Pick<AppGridQuery, 'page' | 'pageSize'>>) => bsCompactGridQuery({
    ...query, page: query.page ?? 0, pageSize: query.pageSize ?? 1,
  });
