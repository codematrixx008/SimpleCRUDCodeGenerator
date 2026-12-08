import { GridLookupPopup } from '../../../framework/dropdowns/actions/GridLookupPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
export function CountrySearchPopup(props: OptionPopupProps) {
  return <GridLookupPopup {...props} gridId={APPLICATION_GRID_IDS.countryList} activeColumn="84004" toItem={row => {
    const id = Number(row['84001']);
    return Number.isInteger(id) && id > 0 && typeof row['84002'] === 'string' ? { id, value: id, displayText: String(row['84002']), cells: { code: row['84003'] } } : null;
  }}/>;
}
