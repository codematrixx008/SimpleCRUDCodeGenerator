import type { BsEnterpriseGridDataSource, BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';
import type { GenericRecord } from '../appData.types';
import { requestScopedCollectionPage, requestScopedCollectionOperation, type ScopedCollectionQuery } from './scopedCollectionQuery';
/** No eager fetch. EDG owns pagination/infinite-scroll, cancellation and selection. */
export function createScopedCollectionDataSource(query: ScopedCollectionQuery): BsEnterpriseGridDataSource<BsEnterpriseGridRow> {
  const stableQuery = { ...query, contextIds: { ...query.contextIds } };
  return {
    async loadPage({ page, pageSize, sort, filters, search, signal }) {
      const result = await requestScopedCollectionPage(stableQuery, page, pageSize, signal, {sort,filters,search});
      return {rows: result.rows as GenericRecord[], totalCount:result.totalCount, hasMore:result.hasMore};
    },
    async loadDistinctValues({columnId, sort, filters, search, signal}) {
      const value = await requestScopedCollectionOperation(stableQuery,'distinct',{columnId,sort,filters,search},signal);
      if (!value || typeof value !== 'object' || !('values' in value) || !Array.isArray(value.values))
        throw Error('Invalid distinct-values response');
      return value as {values:string[];totalDistinct?:number;truncated?:boolean};
    },
    async exportRows({format, selectedIds, columnIds, sort, filters, search, signal}) {
      const value = await requestScopedCollectionOperation(stableQuery,'export',
        {format,selectedIds,columnIds,sort,filters,search},signal);
      if (!value || typeof value !== 'object' || !('content' in value) ||
          !('fileName' in value) || !('mimeType' in value) ||
          typeof value.content !== 'string' || typeof value.fileName !== 'string' ||
          typeof value.mimeType !== 'string') throw Error('Invalid collection export response');
      return value as {content:string;fileName:string;mimeType:string};
    },
  };
}
