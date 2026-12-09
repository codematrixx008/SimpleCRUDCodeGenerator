import { useContext, type Ref } from 'react';
import { BsComboboxControl, BsDropdownControl, useBsMessages, type BsDropdownControlProps, type BsComboboxControlProps } from 'my-bs-controls';
import { BsFormContext, useSchemaFormField } from 'my-bs-controls/forms';
import { useAppChoices } from './AppChoicesProvider';
import { readOptionBinding } from '../dropdownOptions/schemaBinding';
import { choiceValue } from './data/appChoiceRepository';
import { AppChoiceManageButton } from './AppChoiceManageButton';
function useChoiceRows(fieldName: string) {
  const schema = useSchemaFormField(fieldName);
  const form = useContext(BsFormContext);
  const choices = useAppChoices();
  if (!schema) throw Error(`Missing choice schema: ${fieldName}`);
  const binding = readOptionBinding(schema, form?.values ?? {});
  if (binding.kind !== 'choice') throw Error(`Missing choice binding: ${fieldName}`);
  const current = String(form?.values[fieldName] ?? '');
  const codes = new Map(choices.appChoices.filter(row => row.groupId === binding.group).map(row => [choiceValue(row, binding.mode), row.code]));
  const rows = choices.options(binding.group, current, binding.mode).map(item => ({ ...item,
    cells: { code: codes.get(item.value) } }));
  return { rows, schema };
}

export function SchemaChoiceCombobox(props: Omit<BsComboboxControlProps, 'options'> & { fieldName: string }) {
  const { rows, schema } = useChoiceRows(props.fieldName);
  const t = useBsMessages();
  const columns = props.popupColumns ?? schema.OptionColumns?.map(column => ({ ...column, header: t(column.header, column.header) }));
  return <BsComboboxControl {...props} options={rows} popupColumns={columns} trailingAction={props.trailingAction !== undefined ? props.trailingAction : schema.ActionKey ? <AppChoiceManageButton fieldName={props.fieldName} disabled={props.disabled || props.readOnly || schema.IsDisabled || schema.IsReadOnly}/> : undefined}/>;
}
export function SchemaChoiceDropdown({controlRef, ...props}: Omit<BsDropdownControlProps, 'options'> & { fieldName: string; controlRef?: Ref<HTMLDivElement> }) {
  const { rows, schema } = useChoiceRows(props.fieldName);
  const t = useBsMessages();
  const columns = props.popupColumns ?? schema.OptionColumns?.map(column => ({ ...column, header: t(column.header, column.header) }));
  return <BsDropdownControl {...props} ref={controlRef} options={rows} searchable={props.searchable ?? schema.Searchable ?? true} popupColumns={columns} trailingAction={props.trailingAction !== undefined ? props.trailingAction : schema.ActionKey ? <AppChoiceManageButton fieldName={props.fieldName} disabled={props.disabled || props.readOnly || schema.IsDisabled || schema.IsReadOnly}/> : undefined}/>;
}
