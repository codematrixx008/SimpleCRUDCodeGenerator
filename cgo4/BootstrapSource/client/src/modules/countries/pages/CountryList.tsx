import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useListSearchBridge } from '../../../framework/search/topNav';
import { COUNTRY_IDS } from '../ids';
import { useCountryListPage } from '../hooks/useCountryListPage';

export default function CountryList() {
  const page = useCountryListPage();
  const search = useListSearchBridge((id) => page.open(id));
  return (
    <BsDataGrid
      mode="gridId"
      gridId={APPLICATION_GRID_IDS.countryList}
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
      config={{ mode: 'server-pagination', title: 'Countries', pageSize: 25, showToolbar: false }}
      onAdd={page.startAdd}
      onDelete={(ids) => page.deleteRows(ids, true)}
      onOpenRecord={(id, tab) => page.open(id, Number(tab ?? COUNTRY_IDS.countryDetail))}
    />
  );
}
