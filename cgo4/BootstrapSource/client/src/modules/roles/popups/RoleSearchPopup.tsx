import { GridLookupPopup } from '../../../framework/dropdowns/actions/GridLookupPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
export function RoleSearchPopup(props: OptionPopupProps) {
  return <GridLookupPopup {...props} gridId={APPLICATION_GRID_IDS.roleList} activeColumn="84805" toItem={row => {
    const id = Number(row['84801']);
    return Number.isInteger(id) && id > 0 && typeof row['84802'] === 'string' ? { id, value: id, displayText: String(row['84802']), cells: { code: row["84803"] } } : null;
  }}/>;
}
