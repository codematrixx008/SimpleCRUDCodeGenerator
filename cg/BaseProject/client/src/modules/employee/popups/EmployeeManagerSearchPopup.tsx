import { GridLookupPopup } from '../../../framework/dropdowns/actions/GridLookupPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
export function EmployeeManagerSearchPopup(props: OptionPopupProps) {
  return <GridLookupPopup {...props} gridId={APPLICATION_GRID_IDS.managerLookup} toItem={row => {
    const id = Number(row['83701']);
    return Number.isInteger(id) && id > 0 && typeof row['83702'] === 'string' ? { id, value: id, displayText: String(row['83702']), cells: { code: row['83703'] } } : null;
  }}/>;
}
