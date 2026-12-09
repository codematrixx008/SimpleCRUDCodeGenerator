import { BsButtonControl } from 'my-bs-controls';
import { useMemo, useState } from 'react';
import {
  BsDataGrid, bsInitialGridState,
  type BsEnterpriseGridRow, type BsGridByIdContextIds, type BsEnterpriseGridConfig,
} from 'my-bs-controls/enterprise-grid';

const config: BsEnterpriseGridConfig = {
  mode: 'server-pagination', pageSize: 12, pageSizeOptions: [12, 25, 50],
  showToolbar: false, density: 'compact', readOnly: true, height: 290,
  features: { selection: false, editing: false, importing: false, exporting: false, rowContextMenu: false },
};

export function GridIdRecordPicker({ gridId, contextIds, search, selected, rowIdColumnId, onChoose }: {
  gridId: number;
  contextIds?: BsGridByIdContextIds;
  search: string;
  selected: string | number;
  rowIdColumnId: number;
  onChoose: (row: BsEnterpriseGridRow) => void;
}) {
  const [view, setView] = useState(() => bsInitialGridState([], config));
  const state = useMemo(() => view.search === search ? view : { ...view, search, page: 0 }, [view, search]);
  return <BsDataGrid
    mode="gridId"
    gridId={gridId} contextIds={contextIds}
    fillViewport={false} config={config}
    gridState={state} onStateChange={setView}
    onRowClick={onChoose}
    renderers={{ pickRecord: ({ row, value }) => (
      <BsButtonControl variant="secondary" type="button" aria-pressed={String(selected) === String(row[String(rowIdColumnId)])}
        onClick={event => { event.stopPropagation(); onChoose(row); }}>{String(value ?? '')}</BsButtonControl>
    ) }}
  />;
}
