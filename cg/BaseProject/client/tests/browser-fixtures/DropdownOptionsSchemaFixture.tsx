import { BsEntityLookupControl } from 'my-bs-controls';
import { BsDropdownControl } from 'my-bs-controls';
import { BsComboboxControl } from 'my-bs-controls';
import { useState } from 'react';
import { BsFieldScope, useBsForm } from 'my-bs-controls';
import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
type Draft = { departmentDropdown: string; departmentCombobox: string; departmentLookup: string | number; choiceName: string; choiceCode: string; choiceId: string; city: string; role: string; override: string };
const schema: SchemaFormFieldInput<Draft>[] = [
  { ColumnName: 'departmentDropdown', IsVirtual: true, ColumnHeader: 'Department DRP', ControlType: 'DRP', SourceKey: 'Department', ManageActionKey: 'manage.department' },
  { ColumnName: 'departmentCombobox', IsVirtual: true, ColumnHeader: 'Department CMB', ControlType: 'CMB', SourceKey: 'Department', ManageActionKey: 'manage.department' },
  { ColumnName: 'departmentLookup', IsVirtual: true, ColumnHeader: 'Department LKP', ControlType: 'LKP', SourceKey: 'Department', ActionKey: 'lookup.department' },
  { ColumnName: 'choiceName', IsVirtual: true, ColumnHeader: 'Choice name DRP', ControlType: 'DRP', ChoiceGroupId: 1, ChoiceValueMode: 'name', ActionKey: 'manage.appChoices' },
  { ColumnName: 'city', IsVirtual: true, ColumnHeader: 'City', ControlType: 'DRP', SourceKey: 'City', ManageActionKey: 'manage.city', OptionLoadingMode: 'lazy', OptionSearchMode: 'server' },
  { ColumnName: 'role', IsVirtual: true, ColumnHeader: 'Role', ControlType: 'DRP', SourceKey: 'Role', ManageActionKey: 'manage.role' },
  { ColumnName: 'choiceId', IsVirtual: true, ColumnHeader: 'Choice ID DRP', ControlType: 'DRP', ChoiceGroupId: 1, ChoiceValueMode: 'id', ActionKey: 'manage.appChoices' },
  { ColumnName: 'override', IsVirtual: true, ColumnHeader: 'Custom provider override', ControlType: 'LKP', SourceKey: 'Department', ActionKey: 'lookup.department' },
  { ColumnName: 'choiceCode', IsVirtual: true, ColumnHeader: 'Choice code CMB', ControlType: 'CMB', ChoiceGroupId: 1, ChoiceValueMode: 'code', ActionKey: 'manage.appChoices' },
];
const fields = schemaToFieldDefinitions(schema);
/** Dev-only, no business field or write endpoint: exercises real providers and callback paths. */
export function DropdownOptionsSchemaFixture() {
  const [values, setValues] = useState<Draft>({ departmentDropdown: '', departmentCombobox: '', departmentLookup: '', choiceName: '', choiceCode: '', choiceId: '', city: '', role: '', override: '' });
  const form = useBsForm({ values, fields, recordKey: 'options-schema-fixture', onFieldChange: (field, value) => setValues(old => ({ ...old, [field]: value })) });
  return <fieldset data-testid="dropdown-options-schema-fixture"><legend>DropdownOptions test fixture — local draft only</legend>
    <BsFieldScope schema={schema} form={{ form, idPrefix: 'options-schema-fixture' }}>
      <BsDropdownControl fieldName="departmentDropdown" />
      <BsComboboxControl fieldName="departmentCombobox" />
      <BsEntityLookupControl fieldName="departmentLookup" />
      <BsDropdownControl fieldName="choiceName" />
      <BsComboboxControl fieldName="choiceCode" />
      <BsDropdownControl fieldName="choiceId" />
      <BsDropdownControl fieldName="city" />
      <BsDropdownControl fieldName="role" />
      <BsEntityLookupControl fieldName="override" inlineQuerySource={{ mode: 'client', items: [{ id: 1, text: 'Custom inline fixture' }] }}
        onLookupClick={request => request.select({ id: 1, text: 'Custom picker fixture' })}/>
    </BsFieldScope><output>{JSON.stringify(values)}</output>
  </fieldset>;
}
