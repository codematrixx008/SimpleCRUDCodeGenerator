import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { UserSecurity } from '../model/UserSecurityModel';
export const USER_SECURITY_SCHEMA: readonly SchemaFormFieldInput<UserSecurity>[] = [
  {
    ColumnName: 'isActive', TableId: 8470, ColumnId: 84705, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Account active',
    LabelKey: 'AccountActive',
    ControlType: 'CHK',
    IsReadOnly: true,
    IsDisabled: true,
  },
  {
    ColumnName: 'employeeActive', IsVirtual: true,
    ColumnHeader: 'Employee allows sign-in',
    LabelKey: 'EmployeeAllowsSignIn',
    ControlType: 'CHK',
    IsReadOnly: true,
    IsDisabled: true,
  },
  {
    ColumnName: 'isActivated', IsVirtual: true,
    ColumnHeader: 'Activated',
    LabelKey: 'Activated',
    ControlType: 'CHK',
    IsReadOnly: true,
    IsDisabled: true,
  },
  {
    ColumnName: 'activatedUtc', TableId: 8470, ColumnId: 84706, PhysicalColumnName: 'ActivatedUtc',
    ColumnHeader: 'Activated on',
    LabelKey: 'ActivatedUtc',
    ControlType: 'DTM',
    IsReadOnly: true,
    ValueKind: 'instant',
  },
  {
    ColumnName: 'passwordSet', IsVirtual: true,
    ColumnHeader: 'Password set',
    LabelKey: 'PasswordSet',
    ControlType: 'CHK',
    IsReadOnly: true,
    IsDisabled: true,
  },
  {
    ColumnName: 'passwordChangedUtc', TableId: 8470, ColumnId: 84710, PhysicalColumnName: 'PasswordChangedUtc',
    ColumnHeader: 'Password changed on',
    LabelKey: 'PasswordChangedUtc',
    ControlType: 'DTM',
    IsReadOnly: true,
    ValueKind: 'instant',
  },
  {
    ColumnName: 'failedLoginCount', TableId: 8470, ColumnId: 84708, PhysicalColumnName: 'FailedLoginCount',
    ColumnHeader: 'Failed login attempts',
    LabelKey: 'FailedLoginAttempts',
    ControlType: 'NUM',
    IsReadOnly: true,
    Precision: 0,
  },
  {
    ColumnName: 'lockedUntilUtc', TableId: 8470, ColumnId: 84709, PhysicalColumnName: 'LockedUntilUtc',
    ColumnHeader: 'Locked until',
    LabelKey: 'LockedUntilUtc',
    ControlType: 'DTM',
    IsReadOnly: true,
    ValueKind: 'instant',
  },
];
export const USER_SECURITY_FIELDS = schemaToFieldDefinitions<UserSecurity>(USER_SECURITY_SCHEMA);
