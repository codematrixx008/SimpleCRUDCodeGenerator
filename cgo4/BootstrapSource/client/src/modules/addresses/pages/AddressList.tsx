import { useListSearchBridge } from '../../../framework/search/topNav';
import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { ADDRESS_IDS } from '../ids';
import { useAddressListPage } from '../hooks/useAddressListPage';

export default function AddressList() {
  const page = useAddressListPage();
  const search = useListSearchBridge((id) => page.open(id));

  return (
    <BsDataGrid
      mode="gridId"
      gridId={APPLICATION_GRID_IDS.addressList}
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
        title: 'Address : List',
        pageSize: 25,
        showToolbar: false,
        density: 'compact',
        cellVerticalAlign: 'middle',
      }}
      onAdd={page.startAdd}
      onDelete={(ids) => page.deleteRows(ids, true)}
      onOpenRecord={(id, tab) => page.open(id, Number(tab ?? ADDRESS_IDS.addressDetail))}
    />
  );
}
