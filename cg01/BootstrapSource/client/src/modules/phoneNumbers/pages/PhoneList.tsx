import { useListSearchBridge } from '../../../framework/search/topNav';
import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { PHONE_IDS } from '../ids';
import { usePhoneListPage } from '../hooks/usePhoneListPage';
import { useGridPreview } from '../../../app/preview/useGridPreview';

export default function PhoneList() {
  const page = usePhoneListPage();
  const search = useListSearchBridge((id) => page.open(id));
  const preview = useGridPreview({
    surface: 'phoneNumbers',
    gridId: APPLICATION_GRID_IDS.phoneList,
  });
  return (
    <BsDataGrid
      mode="gridId"
      gridId={APPLICATION_GRID_IDS.phoneList}
      onColumnsReady={page.setColumns}
      appliedGridSearch={search.appliedGridSearch}
      onClearAppliedFilters={search.onClearAppliedFilters}
      mapRemoteQuery={search.mapRemoteQuery}
      onPageAccepted={search.onPageAccepted}
      onPageError={search.onPageError}
      onSchemaFailure={search.onSchemaFailure}
      gridRef={page.gridRef}
      gridState={page.gridState}
      onStateChange={page.onGridStateChange}
      config={{
        mode: 'server-pagination',
        title: 'Phone : List',
        pageSize: 25,
        showToolbar: false,
        density: 'compact',
        cellVerticalAlign: 'middle',
      }}
      onAdd={page.startAdd}
      onDelete={(ids) => page.deleteRows(ids, true)}
      onOpenRecord={(id, tab) => page.open(id, Number(tab ?? PHONE_IDS.phoneDetail))}
      previewByColumnId={preview.previewByColumnId}
      onRecordPreviewRequest={preview.callbacks.onRecordPreviewRequest}
    />
  );
}
