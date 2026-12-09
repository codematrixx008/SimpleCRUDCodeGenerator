import { GridLookupPopup } from '../../../framework/dropdowns/actions/GridLookupPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
export function CitySearchPopup(props: OptionPopupProps) {
  return <GridLookupPopup {...props} gridId={APPLICATION_GRID_IDS.cityLookup} contextIds={{ state: Number(props.context.stateId) }} toItem={row => {
    const id = Number(row['84201']);
    return Number.isInteger(id) && id > 0 && typeof row['84202'] === 'string' ? { id, value: id, displayText: String(row['84202']), cells: { code: row['84203'], stateId: Number(props.context.stateId) } } : null;
  }}/>;
}
