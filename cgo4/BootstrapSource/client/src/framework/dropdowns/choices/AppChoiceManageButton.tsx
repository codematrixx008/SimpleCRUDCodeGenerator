import { BsButtonControl } from 'my-bs-controls';
import { List } from 'lucide-react';
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { useBsMessages, useBsSectionActive } from 'my-bs-controls';
import { BsFormContext, useBsField, useSchemaFormField } from 'my-bs-controls/forms';
import { useOptionActions, useOptionActionOccupied } from '../actions/OptionActionHost';
import { readOptionBinding } from '../dropdownOptions/schemaBinding';
import { getAccountSessionRevision } from '../../userContext/accountSession';

export function AppChoiceManageButton({ fieldName, disabled }: { fieldName: string; disabled?: boolean }) {
  const actions = useOptionActions();
  const occupied = useOptionActionOccupied();
  const schema = useSchemaFormField(fieldName);
  const form = useContext(BsFormContext);
  if (!schema) throw Error(`Missing choice schema: ${fieldName}`);
  const binding = readOptionBinding(schema, form?.values ?? {});
  if (binding.kind !== 'choice') throw Error(`Missing choice binding: ${fieldName}`);
  const sectionActive = useBsSectionActive();
  const readonly = Boolean(!sectionActive || disabled || schema.IsReadOnly || schema.IsDisabled || schema.IsHidden || schema.IncludedInForm === false);
  const field = useBsField<string>({ fieldName }, { emptyValue: '', disabled: readonly });
  const value = String(field.value ?? '');
  const id = useId();
  const accountRevision = getAccountSessionRevision();
  const contextRevision = JSON.stringify([form?.instance, binding.group, binding.mode, value]);
  const latest = useRef({ contextRevision, readonly });
  latest.current = { contextRevision, readonly };
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const current = () => alive.current && accountRevision === getAccountSessionRevision() && field.bound && field.isCurrent() && !latest.current.readonly && latest.current.contextRevision === contextRevision;
  useEffect(() => { actions.cancelStale(); return () => { queueMicrotask(() => actions.cancelStale()); }; }, [actions, contextRevision, readonly]);
  const text = useBsMessages();
  const [error, setError] = useState('');
  const label = text('ManageChoices', 'Manage choices');
  return <><BsButtonControl variant="secondary" type="button" title={label} aria-label={label} disabled={readonly || occupied || !field.bound} onClick={event => {
    if (!current()) return;
    const onSelected = (next: string) => { if (current()) field.write(next, 'lookup'); };
    setError('');
    try {
    if (!binding.actionKey) throw Error(`Missing manage ActionKey: ${fieldName}`);
    actions.open(binding.actionKey, 'manage', { callerId: id, fieldName, contextRevision, currentValue: value || null,
      context: { groupId: binding.group, valueMode: binding.mode }, trigger: event.currentTarget, isCurrent: current,
      acceptSelection: item => typeof item.id === 'number' && Number.isInteger(item.id) && item.id > 0 && item.id <= 2147483647 &&
        (binding.mode === 'id' ? item.value === item.id : typeof item.value === 'string'),
      onSelected: item => onSelected(String(item.value)) });
    } catch (issue) { setError(String(issue)); }
  }}><List size={13} strokeWidth={1.8} aria-hidden="true" /></BsButtonControl>{error && <span role="alert">{error}</span>}</>;
}
