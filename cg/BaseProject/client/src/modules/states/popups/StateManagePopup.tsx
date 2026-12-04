import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { EntityManagementPopup, type EntityManagementDefinition } from '../../../framework/dropdowns/actions/EntityManagementPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { StateDetailForm } from '../form/StateDetailForm';
import { stateBinding } from '../hooks/useStateDetailPage';
import { StateService } from '../data/state.service';
import { useAddStateMutation, useSaveStateMutation, useDeleteStateMutation } from '../data/state.queries';
import { emptyState, type StateEntity, type StateFormValues } from '../model/StateModel';

export function StateManagePopup(props: OptionPopupProps) {
  const [create] = useAddStateMutation();
  const [update] = useSaveStateMutation();
  const [remove] = useDeleteStateMutation();
  const parentId = typeof props.context.countryId === 'number' ? props.context.countryId : undefined;
  const definition: EntityManagementDefinition<StateEntity, StateFormValues> = {
    title: 'State', gridId: APPLICATION_GRID_IDS.stateList, binding: stateBinding, Form: StateDetailForm,
    initial: () => ({ ...emptyState(), countryId: parentId ?? null }),
    load: (id, signal) => StateService.get(id, { signal }),
    create: values => create(values).unwrap(),
    update: (record, _original) => update({ id: record.id, changes: { ...stateBinding.getFields(record) } }).unwrap(),
    remove: id => remove(id).unwrap(),
    parent: parentId === undefined ? undefined : { field: 'countryId', column: '84104', value: parentId },
    toItem: row => {
      const id = Number(row['84101']);
      if (!Number.isInteger(id) || id <= 0 || typeof row['84102'] !== 'string' || (parentId !== undefined && Number(row['84104']) !== parentId)) return null;
      const active = row['84105'];
      return { id, value: id, displayText: row['84102'], disabled: active !== true && active !== 1 && active !== 'true' && active !== '1', cells: { code: row['84103'], countryId: Number(row['84104']) } };
    },
  };
  return <EntityManagementPopup {...props} definition={definition}/>;
}
