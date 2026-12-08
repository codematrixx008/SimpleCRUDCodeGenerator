import { GridLookupPopup } from '../../../framework/dropdowns/actions/GridLookupPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
export function StateSearchPopup(props: OptionPopupProps) {
  return <GridLookupPopup {...props} gridId={APPLICATION_GRID_IDS.stateLookup} contextIds={{ country: Number(props.context.countryId) }} toItem={row => {
    const id = Number(row['84101']);
    return Number.isInteger(id) && id > 0 && typeof row['84102'] === 'string' ? { id, value: id, displayText: String(row['84102']), cells: { code: row['84103'], countryId: Number(props.context.countryId) } } : null;
  }}/>;
}
