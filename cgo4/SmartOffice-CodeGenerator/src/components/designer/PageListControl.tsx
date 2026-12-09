import type { getPageList } from '../../model';

interface PageListControlProps {
  pageList: ReturnType<typeof getPageList>;
  selected: boolean;
  onSelect: () => void;
}

export default function PageListControl({ pageList, selected, onSelect }: PageListControlProps) {
  const columns = pageList.columns.filter((column) => column.visible);

  return (
    <div className={'page-list-control' + (selected ? ' selected' : '')} onClick={onSelect}>
      <button type="button" className="page-list-title" aria-pressed={selected}>
        PageList Control
      </button>
      <div className="page-list-scroll" tabIndex={0} role="region" aria-label="PageList columns">
        {columns.length ? (
          <ul className="page-list-columns">
            {columns.map((column) => <li key={column.key}>{column.label}</li>)}
          </ul>
        ) : (
          <p className="muted">
            {pageList.schema ? 'No visible columns.' : 'Select a database table in PageList settings.'}
          </p>
        )}
      </div>
    </div>
  );
}
