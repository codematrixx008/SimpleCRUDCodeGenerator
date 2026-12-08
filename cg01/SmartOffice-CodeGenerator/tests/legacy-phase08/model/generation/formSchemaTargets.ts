import type { FormSchemaTarget } from '../../models/generation/FormSchema';

/** Reviewed target naming and model contracts, not a field-selection template.
 * The committed layout, not this registry, selects and orders fields.
 */
const targets: readonly FormSchemaTarget[] = [
  {
    tableId: 8380,
    relativePath: 'client/src/modules/departments/config/department.schema.ts',
    modelImport: '../model/DepartmentModel',
    modelType: 'DepartmentFormValues',
    schemaExport: 'DEPARTMENT_FORM_SCHEMA',
    fieldsExport: 'DEPARTMENT_FORM_FIELDS',
    modelFields: ['code', 'name', 'isActive', 'cityName', 'category'],
  },
];

export function formSchemaTarget(tableId: number): FormSchemaTarget {
  const target = targets.find(item => item.tableId === tableId);
  if (!target) throw new Error(`No reviewed Form Schema target for TableID ${tableId}.`);
  return target;
}
