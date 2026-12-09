import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useListSearchBridge } from '../../../framework/search/topNav';
import { SKILL_IDS } from '../ids';
import { useSkillListPage } from '../hooks/useSkillListPage';

export default function SkillList() {
  const page = useSkillListPage();
  const search = useListSearchBridge((id) => page.open(id));
  return (
    <BsDataGrid
      mode="gridId"
      gridId={APPLICATION_GRID_IDS.skillList}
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
      config={{ mode: 'server-pagination', title: 'Skills', pageSize: 25, showToolbar: false }}
      onAdd={page.startAdd}
      onDelete={(ids) => page.deleteRows(ids, true)}
      onOpenRecord={(id, tab) => page.open(id, Number(tab ?? SKILL_IDS.skillDetail))}
    />
  );
}
