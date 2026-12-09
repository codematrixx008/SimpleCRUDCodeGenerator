import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { EntityManagementPopup, type EntityManagementDefinition } from '../../../framework/dropdowns/actions/EntityManagementPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { DepartmentDetailForm } from '../form/DepartmentDetailForm';
import { departmentBinding } from '../hooks/useDepartmentDetailPage';
import { DepartmentService } from '../data/department.service';
import { useAddDepartmentMutation, useSaveDepartmentMutation, useDeleteDepartmentMutation } from '../data/department.queries';
import { emptyDepartment, type DepartmentEntity, type DepartmentFormValues } from '../model/DepartmentModel';

export function DepartmentManagePopup(props: OptionPopupProps) {
  const [create] = useAddDepartmentMutation();
  const [update] = useSaveDepartmentMutation();
  const [remove] = useDeleteDepartmentMutation();
  const definition: EntityManagementDefinition<DepartmentEntity, DepartmentFormValues> = {
    title: 'Department', gridId: APPLICATION_GRID_IDS.departmentList, binding: departmentBinding, Form: DepartmentDetailForm,
    initial: emptyDepartment,
    load: (id, signal) => DepartmentService.get(id, { signal }),
    create: values => create(values).unwrap(),
    update: (record, original) => update({ id: record.id, changes: { ...departmentBinding.getFields(record), rowVersion: original.rowVersion } }).unwrap(),
    remove: id => remove(id).unwrap(),
    toItem: row => {
      const id = Number(row['83801']);
      if (!Number.isInteger(id) || id <= 0 || typeof row['83802'] !== 'string') return null;
      const active = row['83805'];
      return { id, value: id, displayText: row['83802'], disabled: active !== true && active !== 1 && active !== 'true' && active !== '1', cells: { code: row['83803'] } };
    },
  };
  return <EntityManagementPopup {...props} definition={definition}/>;
}
