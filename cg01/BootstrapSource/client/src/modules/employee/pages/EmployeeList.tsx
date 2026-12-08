import { APP_CHOICE_GROUP_IDS } from '../../../framework/dropdowns/choices/appChoiceGroupIds';
import { useMemo } from 'react';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { useListSearchBridge } from '../../../framework/search/topNav';
import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { useGridPreview } from '../../../app/preview/useGridPreview';
import { EMPLOYEE_GRID_COLUMNS, EMPLOYEE_GRID_IDS } from '../config/employee.gridIds';
import { useEmployeeListPage } from '../hooks/useEmployeeListPage';
import { EMPLOYEES_IDS } from '../ids';

const statusRenderers = {
  [EMPLOYEE_GRID_COLUMNS.active]: 'employeeActive',
  [EMPLOYEE_GRID_COLUMNS.employmentStatus]: 'employmentStatus',
};

/** Employee List and Detail share SQL records. */
export default function EmployeeList() {
  const page = useEmployeeListPage();
  const choices = useAppChoices();
  const labels = useMemo(() => {
    const groups: Record<string, number> = {
      '83730': APP_CHOICE_GROUP_IDS.employeeGender,
      [EMPLOYEE_GRID_COLUMNS.employmentStatus]: APP_CHOICE_GROUP_IDS.employeeStatus,
      '83732': APP_CHOICE_GROUP_IDS.employeeEmploymentType,
      '83733': APP_CHOICE_GROUP_IDS.employeeSource,
    };
    const labels = new Map(
      Object.entries(groups).map(([id, group]) => [
        id,
        choices.labelsForGroup(group, 'id'),
      ]),
    );
    return (columnId: string, value: string) => labels.get(columnId)?.get(value) ?? value;
  }, [choices]);
  const search = useListSearchBridge((id) => page.open(id));
  const preview = useGridPreview(
    { surface: 'employees', gridId: EMPLOYEE_GRID_IDS.list },
    { onOpenRecord: (id) => page.open(id) },
  );

  return (
    <BsDataGrid
      mode="gridId"
      appliedGridSearch={search.appliedGridSearch}
      onClearCustomSearch={search.onClearCustomSearch}
      onClearAppliedFilters={search.onClearAppliedFilters}
      mapRemoteQuery={search.mapRemoteQuery}
      onPageAccepted={search.onPageAccepted}
      onPageError={search.onPageError}
      onSchemaFailure={search.onSchemaFailure}
      gridId={EMPLOYEE_GRID_IDS.list}
      resolveValueLabel={labels}
      previewByColumnId={preview.previewByColumnId}
      {...preview.callbacks}
      enableColumnChooser
      chooserGridName="Employee"
      showSelectColumnsTab={false}
      onChooseColumnsReady={page.registerChooser}
      onColumnsReady={page.setColumns}
      gridRef={page.gridRef}
      gridState={page.gridState}
      onStateChange={page.onGridStateChange}
      renderers={page.renderers}
      rendererByColumnId={statusRenderers}
      config={{
        mode: 'server-pagination',
        title: 'Employee : List',
        pageSize: 25,
        showToolbar: false,
        density: 'compact',
        cellVerticalAlign: 'middle',
      }}
      onAdd={page.startAdd}
      onDelete={(ids) => page.deleteRows(ids, true)}
      // The GridId wrapper resolves the record key from its API schema.
      onOpenRecord={(recordId, openTab) => {
        page.open(recordId, Number(openTab ?? EMPLOYEES_IDS.employeeDetail));
      }}
    />
  );
}
