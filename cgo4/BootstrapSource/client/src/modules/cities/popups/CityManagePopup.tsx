import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { EntityManagementPopup, type EntityManagementDefinition } from '../../../framework/dropdowns/actions/EntityManagementPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { CityDetailForm } from '../form/CityDetailForm';
import { cityBinding } from '../hooks/useCityDetailPage';
import { CityService } from '../data/city.service';
import { useAddCityMutation, useSaveCityMutation, useDeleteCityMutation } from '../data/city.queries';
import { emptyCity, type CityEntity, type CityFormValues } from '../model/CityModel';

export function CityManagePopup(props: OptionPopupProps) {
  const [create] = useAddCityMutation();
  const [update] = useSaveCityMutation();
  const [remove] = useDeleteCityMutation();
  const parentId = typeof props.context.stateId === 'number' ? props.context.stateId : undefined;
  const definition: EntityManagementDefinition<CityEntity, CityFormValues> = {
    title: 'City', gridId: APPLICATION_GRID_IDS.cityList, binding: cityBinding, Form: CityDetailForm,
    initial: () => ({ ...emptyCity(), stateId: parentId ?? null }),
    load: (id, signal) => CityService.get(id, { signal }),
    create: values => create(values).unwrap(),
    update: (record, _original) => update({ id: record.id, changes: { ...cityBinding.getFields(record) } }).unwrap(),
    remove: id => remove(id).unwrap(),
    parent: parentId === undefined ? undefined : { field: 'stateId', column: '84204', value: parentId },
    toItem: row => {
      const id = Number(row['84201']);
      if (!Number.isInteger(id) || id <= 0 || typeof row['84202'] !== 'string' || (parentId !== undefined && Number(row['84204']) !== parentId)) return null;
      const active = row['84205'];
      return { id, value: id, displayText: row['84202'], disabled: active !== true && active !== 1 && active !== 'true' && active !== '1', cells: { code: row['84203'], stateId: Number(row['84204']) } };
    },
  };
  return <EntityManagementPopup {...props} definition={definition}/>;
}
