import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { EntityManagementPopup, type EntityManagementDefinition } from '../../../framework/dropdowns/actions/EntityManagementPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { CountryDetailForm } from '../form/CountryDetailForm';
import { countryBinding } from '../hooks/useCountryDetailPage';
import { CountryService } from '../data/country.service';
import { useAddCountryMutation, useSaveCountryMutation, useDeleteCountryMutation } from '../data/country.queries';
import { emptyCountry, type CountryEntity, type CountryFormValues } from '../model/CountryModel';

export function CountryManagePopup(props: OptionPopupProps) {
  const [create] = useAddCountryMutation();
  const [update] = useSaveCountryMutation();
  const [remove] = useDeleteCountryMutation();
  const definition: EntityManagementDefinition<CountryEntity, CountryFormValues> = {
    title: 'Country', gridId: APPLICATION_GRID_IDS.countryList, binding: countryBinding, Form: CountryDetailForm,
    initial: emptyCountry,
    load: (id, signal) => CountryService.get(id, { signal }),
    create: values => create(values).unwrap(),
    update: (record, _original) => update({ id: record.id, changes: { ...countryBinding.getFields(record) } }).unwrap(),
    remove: id => remove(id).unwrap(),
    toItem: row => {
      const id = Number(row['84001']);
      if (!Number.isInteger(id) || id <= 0 || typeof row['84002'] !== 'string') return null;
      const active = row['84004'];
      return { id, value: id, displayText: row['84002'], disabled: active !== true && active !== 1 && active !== 'true' && active !== '1', cells: { code: row['84003'] } };
    },
  };
  return <EntityManagementPopup {...props} definition={definition}/>;
}
