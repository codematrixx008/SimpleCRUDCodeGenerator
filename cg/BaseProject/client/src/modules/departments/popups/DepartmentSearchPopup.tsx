import { GridLookupPopup } from '../../../framework/dropdowns/actions/GridLookupPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
export function DepartmentSearchPopup(props: OptionPopupProps) {
  return <GridLookupPopup {...props} gridId={APPLICATION_GRID_IDS.departmentList} activeColumn="83805" toItem={row => {
    const id = Number(row['83801']);
    return Number.isInteger(id) && id > 0 && typeof row['83802'] === 'string' ? { id, value: id, displayText: String(row['83802']), cells: { code: row["83803"], cityName: row["83804"] } } : null;
  }}/>;
}
