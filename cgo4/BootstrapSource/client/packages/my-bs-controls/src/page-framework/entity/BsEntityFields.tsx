import { mergeFieldDefinitions } from '../../validation/core/mergeFieldDefinitions';
import type { BsRuleInput } from '../../validation/core/validation.types';
import { BsInputControl } from '../../components/controls/basecontrol/BsInputControl/BsInputControl';
import { BsNumberInputControl } from '../../components/controls/basecontrol/BsNumberInputControl/BsNumberInputControl';
import { BsDateInputControl } from '../../components/controls/basecontrol/BsDateInputControl/BsDateInputControl';
import { BsCheckboxControl } from '../../components/controls/basecontrol/BsCheckboxControl/BsCheckboxControl';
export interface BsEntityField<T extends object> {
  field: Extract<keyof T, string>;
  label: string;
  kind: 'string' | 'number' | 'boolean' | 'date';
  required?: boolean;
  validation?: readonly BsRuleInput[];
}
/** Typed fields only. Business metadata, services, drafts and persistence belong to the caller. */
export function BsEntityFields<T extends object>({ schema, values, onChange, errors = {}, disabled = false, idPrefix }: {
  schema: readonly BsEntityField<T>[];
  values: Partial<T>;
  onChange: <K extends keyof T>(field: K, value: T[K]) => void;
  errors?: Readonly<Record<string, string>>;
  disabled?: boolean;
  idPrefix: string;
}) {
  return <>{schema.map(field => {
    const value = values[field.field];
    const change = (next: unknown) => onChange(field.field, next as T[typeof field.field]);
    const hints = mergeFieldDefinitions({ fieldName: field.field, validation: field.validation })[0];
    const base = { fieldName: field.field, validationRules: field.validation, id: `${idPrefix}-${field.field}`, label: field.label, required: field.validation ? hints.required : field.required,
      disabled, invalid: Boolean(errors[field.field]), errorText: errors[field.field], layout: 'vertical' as const };
    if (field.kind === 'boolean') return <BsCheckboxControl key={field.field} {...base}
      checked={value === true} onValueChange={change} />;
    if (field.kind === 'number') return <BsNumberInputControl key={field.field} {...base}
      min={typeof hints.min === 'number' ? hints.min : undefined} max={typeof hints.max === 'number' ? hints.max : undefined} value={typeof value === 'number' ? value : ''} onValueChange={change} clearable />;
    if (field.kind === 'date') return <BsDateInputControl key={field.field} {...base}
      value={String(value ?? '')} onValueChange={(_date, iso) => change(iso)} clearable />;
    return <BsInputControl key={field.field} {...base} minLength={hints.minLength} maxLength={hints.maxLength} value={String(value ?? '')}
      onChange={event => change(event.target.value)} clearable />;
  })}</>;
}
