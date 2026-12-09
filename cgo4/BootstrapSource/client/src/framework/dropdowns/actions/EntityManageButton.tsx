import { List } from 'lucide-react';
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { BsButtonControl, useBsMessages, useBsSectionActive } from 'my-bs-controls';
import { BsFormContext, useBsField, useSchemaFormField } from 'my-bs-controls/forms';
import { getAccountSessionRevision } from '../../userContext/accountSession';
import { isSourceOptionItem, optionDropdownItem, sourceStoredValue, type OptionItem } from '../dropdownOptions/contracts';
import { readOptionBinding } from '../dropdownOptions/schemaBinding';
import { useOptionActions, useOptionActionOccupied } from './OptionActionHost';

/** The existing trailing-action slot owns presentation. This adapter owns only the caller. */
export function EntityManageButton({ fieldName, disabled, onSelected }: {
  fieldName: string;
  disabled?: boolean;
  onSelected?: (item: ReturnType<typeof optionDropdownItem>) => void;
}) {
  const actions = useOptionActions();
  const occupied = useOptionActionOccupied();
  const schema = useSchemaFormField(fieldName);
  const form = useContext(BsFormContext);
  const sectionActive = useBsSectionActive();
  if (!schema) throw Error(`Missing option schema: ${fieldName}`);
  const binding = readOptionBinding(schema, form?.values ?? {});
  if (binding.kind !== 'entity' || !binding.manageActionKey) throw Error(`Missing entity ManageActionKey: ${fieldName}`);
  const readonly = Boolean(!sectionActive || disabled || schema.IsDisabled || schema.IsReadOnly || schema.IsHidden || schema.IncludedInForm === false || !binding.ready);
  const field = useBsField<string>({ fieldName }, { emptyValue: '', disabled: readonly });
  const value = sourceStoredValue(binding.sourceKey, form?.values[fieldName]);
  const id = useId();
  const accountRevision = getAccountSessionRevision();
  const contextRevision = JSON.stringify([form?.instance, binding.sourceKey, binding.manageActionKey, binding.filters, value]);
  const latest = useRef({ contextRevision, readonly });
  latest.current = { contextRevision, readonly };
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const current = () => alive.current && accountRevision === getAccountSessionRevision() && field.bound && field.isCurrent() && !latest.current.readonly && latest.current.contextRevision === contextRevision;
  useEffect(() => { actions.cancelStale(); return () => { queueMicrotask(() => actions.cancelStale()); }; }, [actions, contextRevision, readonly]);
  const t = useBsMessages();
  const [error, setError] = useState('');
  const fieldLabel = t(schema.LabelKey ?? schema.ColumnHeader, schema.ColumnHeader);
  const label = t('ManageEntity', 'Manage {{entity}}', { entity: fieldLabel });
  const accept = (item: OptionItem) => isSourceOptionItem(item, { sourceKey: binding.sourceKey, filters: binding.filters, mode: 'list' });
  return <><BsButtonControl variant="secondary" type="button" title={label} aria-label={label} disabled={readonly || occupied || !field.bound} onClick={event => {
    if (!current()) return;
    setError('');
    try {
      actions.open(binding.manageActionKey!, 'manage', {
        callerId: id, fieldName, contextRevision, currentValue: value,
        context: { ...binding.filters, sourceKey: binding.sourceKey }, trigger: event.currentTarget,
        isCurrent: current, acceptSelection: accept,
        onSelected: item => {
          // Same model adapter as the dropdown/combobox leaf; its onChange is forwarded once.
          if (current() && accept(item) && field.write(String(item.value), 'lookup')) onSelected?.(optionDropdownItem(item));
        },
      });
    } catch (issue) { setError(String(issue)); }
  }}><List size={13} strokeWidth={1.8} aria-hidden="true" /></BsButtonControl>{error && <span role="alert">{error}</span>}</>;
}
