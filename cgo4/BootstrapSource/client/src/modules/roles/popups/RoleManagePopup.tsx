import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { EntityManagementPopup, type EntityManagementDefinition } from '../../../framework/dropdowns/actions/EntityManagementPopup';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { RoleDetailForm } from '../form/RoleDetailForm';
import { roleBinding } from '../hooks/useRoleDetailPage';
import { RoleService } from '../data/role.service';
import { useAddRoleMutation, useSaveRoleMutation, useDeleteRoleMutation } from '../data/role.queries';
import { emptyRole, type RoleEntity, type RoleFormValues } from '../model/RoleModel';
import { useUserManagementWriteAccess } from '../../users/hooks/useUserManagementWriteAccess';

export function RoleManagePopup(props: OptionPopupProps) {
  const [create] = useAddRoleMutation();
  const [update] = useSaveRoleMutation();
  const [remove] = useDeleteRoleMutation();
  const canWrite = useUserManagementWriteAccess();
  const definition: EntityManagementDefinition<RoleEntity, RoleFormValues> = {
    title: 'Role', gridId: APPLICATION_GRID_IDS.roleList, binding: roleBinding, Form: RoleDetailForm,
    initial: emptyRole,
    load: (id, signal) => RoleService.get(id, { signal }),
    create: values => create(values).unwrap(),
    update: (record, original) => update({ id: record.id, changes: { ...roleBinding.getFields(record), rowVersion: original.rowVersion } }).unwrap(),
    remove: id => remove(id).unwrap(),
    toItem: row => {
      const id = Number(row['84801']);
      if (!Number.isInteger(id) || id <= 0 || typeof row['84802'] !== 'string') return null;
      const active = row['84805'];
      return { id, value: id, displayText: row['84802'], disabled: active !== true && active !== 1 && active !== 'true' && active !== '1', cells: { code: row['84803'] } };
    },
  };
  return <EntityManagementPopup {...props} definition={definition} allowWrite={canWrite}/>;
}
