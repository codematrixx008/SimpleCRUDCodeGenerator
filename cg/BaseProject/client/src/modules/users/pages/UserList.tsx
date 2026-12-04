import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useListSearchBridge } from '../../../framework/search/topNav';
import { useUserListPage } from '../hooks/useUserListPage';

export default function UserList() {
  const page = useUserListPage();
  const search = useListSearchBridge((id) => page.open(id));
  return (
    <BsDataGrid
      mode="gridId"
      gridId={APPLICATION_GRID_IDS.userList}
      gridRef={page.gridRef}
      gridState={page.gridState}
      onStateChange={page.onGridStateChange}
      onColumnsReady={page.setColumns}
      appliedGridSearch={search.appliedGridSearch}
      onClearAppliedFilters={search.onClearAppliedFilters}
      mapRemoteQuery={search.mapRemoteQuery}
      onPageAccepted={search.onPageAccepted}
      onPageError={search.onPageError}
      onSchemaFailure={search.onSchemaFailure}
      config={{ mode: 'server-pagination', title: 'Users', pageSize: 25, showToolbar: false }}
      onOpenRecord={(id) => page.open(id)}
    />
  );
}
