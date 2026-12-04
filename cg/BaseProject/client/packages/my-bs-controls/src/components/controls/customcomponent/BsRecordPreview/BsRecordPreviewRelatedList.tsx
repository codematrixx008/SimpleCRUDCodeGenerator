import type { BsControlType } from '../../shared/BsControlType';
import type { BsPreviewRelatedItem } from './types';

export function BsRecordPreviewRelatedList({
  controlType,
  items,
  totalCount,
  nextCursor,
  loading,
  onLoadMore,
}: {
  controlType?: Extract<BsControlType, 'LST'>;
  items: BsPreviewRelatedItem[];
  totalCount: number;
  nextCursor: string | null;
  loading?: boolean;
  onLoadMore?: () => void;
}) {
  return (
    <div data-control-type={controlType}>
      <p className="bs-record-preview-subtitle">{items.length} of {totalCount} items</p>
      {items.length ? (
        <ul className="bs-preview-related-list">
          {items.map(item => (
            <li key={item.id}><span>{item.label}</span><small>{item.status}</small></li>
          ))}
        </ul>
      ) : (
        <p>No related items.</p>
      )}
      {nextCursor && onLoadMore && (
        <button type="button" disabled={loading} onClick={onLoadMore}>
          {loading ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  );
}
