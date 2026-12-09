import { resolveBsAutoComplete } from './BsAutoComplete';
import React, { useContext, useEffect, useId, useRef } from 'react';
import { useBsControlDefaults } from './BsControlConfig';
import { useSchemaFormField, type AnySchemaFormField } from '../../../../forms/SchemaFormContext';
import { resolveSchemaStaticOptions, resolveSelectionPlaceholder } from '../../../../forms/schemaSelection';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { canonicalSelectionAlias, getBsControlTypeDefinition, type BsControlFamily, type BsFieldControlType } from '../../shared/BsControlType';

export type BsFieldChangeReason = 'change' | 'clear' | 'increment' | 'decrement' | 'lookup' | 'upload';
export interface BsFieldChangeMeta { fieldName: string; reason: BsFieldChangeReason; rawValue: unknown }
export interface BsFieldAdapter<TModel = unknown, TControl = unknown> {
  toControl?: (value: TModel) => TControl;
  fromControl?: (value: TControl, meta: BsFieldChangeMeta) => TModel;
}
export type BsFormFieldAdapters<T extends object> = { [K in keyof T]?: BsFieldAdapter<T[K], any> };
export { BsFormProvider } from '../../../../validation/context/BsFormProvider';
export type { BsFormProviderProps } from '../../../../validation/context/BsFormProvider';
import { BsFormContext as Context } from '../../../../forms/BsFormContext';
import { useBsValidatedControl } from '../../../../validation/adapters/useBsValidatedControl';
import { rule, type BsRuleInput, type BsFieldResult } from '../../../../validation/core/validation.types';

export interface BsFieldBindingProps {
  controlType?: BsFieldControlType;
  autoValidate?: boolean;
  validationRules?: readonly BsRuleInput[];
  validationMessages?: Readonly<Record<string,string>>;
  onValidationChange?: (result:BsFieldResult)=>void;
  collectAllErrors?: boolean;
  validateOn?: 'blur'|'change'|'submit';
  when?: (values:any)=>boolean;
  retainOnUnmount?: boolean;
  validationRegistration?: 'auto'|'presentation';
  /** Auto uses a surrounding form when no explicit value/checked is supplied. */
  binding?: 'auto' | 'manual';
  sectionId?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-errormessage'?: string;
  /** Compatibility alias; prefer the native aria-label spelling in new code. */
  ariaLabel?: string;
}
interface FieldOptions extends BsFieldBindingProps {
  id?: string; fieldName?: string; label?: React.ReactNode;
  required?: boolean;
  profileField?: { name: string; showErrorMessage?: boolean };
  errorText?: React.ReactNode; helpText?: React.ReactNode; successText?: React.ReactNode;
  showErrorMessages?: boolean; onFieldBlur?: (name: string) => void;
}
interface BindingOptions<T> { manual?: boolean; emptyValue: T; disabled?: boolean; readOnly?: boolean }
const joinIds = (...ids: Array<string | undefined | false>) => [...new Set(ids.filter(Boolean).flatMap(id => String(id).split(/\s+/)))].join(' ') || undefined;
const scopePart = (value: string) => value.replace(/[^a-zA-Z0-9_.-]/g, '-');

/** @internal Also used after a control adds its own validation message. */
export function bsFieldA11y(props: FieldOptions, id: string,
  defaults: { fieldChrome: 'standard' | 'profile'; showErrorMessages: boolean }): React.AriaAttributes {
  const error = props.errorText, showError = props.showErrorMessages ?? props.profileField?.showErrorMessage ?? defaults.showErrorMessages;
  const name = props.fieldName ?? props.profileField?.name;
  const profile = Boolean(props.profileField || (name && defaults.fieldChrome === 'profile'));
  const visibleError = Boolean(error && showError);
  const visibleDescription = !error && Boolean(props.successText || props.helpText);
  const messageId = visibleError && profile ? `${id}-error`
    : visibleError || visibleDescription ? `${id}-desc` : undefined;
  const explicitLabel = props['aria-label'] ?? props.ariaLabel;
  return {
    'aria-label': explicitLabel,
    'aria-labelledby': props['aria-labelledby'] ?? (!explicitLabel && props.label ? `${id}-label` : undefined),
    'aria-describedby': joinIds(props['aria-describedby'], messageId),
    'aria-errormessage': props['aria-errormessage'] ?? (visibleError ? profile ? `${id}-error` : `${id}-desc` : undefined),
    'aria-required': props.required || undefined,
  };
}

/** Shared by every value-bearing control; callbacks retain their existing signatures. */
export function useBsField<T = unknown>(props: FieldOptions, options: BindingOptions<T>) {
  const context = useContext(Context), defaults = useBsControlDefaults(), instance = useId();
  const name = props.fieldName ?? props.profileField?.name;
  const bound = Boolean(context && name && props.binding !== 'manual' && !options.manual);
  const prefix = [context?.idPrefix ?? 'bs-field', props.sectionId, name].filter(Boolean).map(part => scopePart(String(part))).join('-');
  const id = props.id ?? `${prefix}-${instance}`;
  const labelId = `${id}-label`, errorId = `${id}-error`, descriptionId = `${id}-desc`;
  const errorText = props.errorText !== undefined ? props.errorText : name && props.binding !== 'manual' ? context?.errors?.[name] : undefined;
  const showError = props.showErrorMessages ?? props.profileField?.showErrorMessage ?? defaults.showErrorMessages;
  const adapter = name ? context?.fieldAdapters?.[name] : undefined;
  const modelValue = name ? context?.values[name] : undefined;
  const converted = bound && adapter?.toControl ? adapter.toControl(modelValue) : modelValue;
  const value = bound ? converted === undefined ? options.emptyValue : converted as T : options.emptyValue;
  const active = useRef({ context, bound, name, disabled: options.disabled, readOnly: options.readOnly });
  active.current = { context, bound, name, disabled: options.disabled, readOnly: options.readOnly };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const write = (next: T, reason: BsFieldChangeReason = 'change') => {
    const current = active.current;
    if (!mounted.current || !bound || !context || !name || !context.isCurrent() || !current.bound || current.name !== name || current.disabled || current.readOnly || !current.context) return false;
    if (context.instance !== current.context.instance || context.idPrefix !== current.context.idPrefix || !current.context.isCurrent()) return false;
    const meta: BsFieldChangeMeta = { fieldName: name, reason, rawValue: next };
    const latestAdapter = current.context.fieldAdapters?.[name];
    current.context.onFieldChange(name, latestAdapter?.fromControl ? latestAdapter.fromControl(next, meta) : next, meta);
    return true;
  };
  return { bound, value, write, isCurrent: () => mounted.current && (!context || context.isCurrent()), id, labelId, errorId, descriptionId, errorText, showError,
    groupName: context && name ? `${scopePart(context.idPrefix)}-${context.instance}-${scopePart(name)}` : name,
    onFieldBlur: props.onFieldBlur ?? (props.binding !== 'manual' ? context?.onFieldBlur : undefined),
    a11y: bsFieldA11y({ ...props, errorText }, id, defaults),
  };
}

/** Useful when a host stores numeric form fields as strings. */
export const bsNumberStringAdapter: BsFieldAdapter<string, number | null> = {
  toControl: value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value),
  fromControl: value => value === null ? '' : String(value),
};

/** Keep a numeric ID in the model and use its string key in an option list. */
export const bsNullableNumericOptionAdapter: BsFieldAdapter<number | null, string | number | null> = {
  toControl: value => value == null ? '' : String(value),
  fromControl: value => {
    if (value == null || value === '') return null;
    const id = Number(value);
    return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
  },
};

type ControlKind = 'time'|'text'|'richtext'|'number'|'date'|'dateRange'|'datetime'|'checkbox'|'radio'|'combobox'|'dropdown'|'selection'|'lookup'|'file';
function supportsBrowserAutoComplete(kind: ControlKind): boolean {
  return ['text', 'number', 'date', 'time', 'datetime', 'dateRange', 'selection', 'dropdown', 'combobox', 'lookup'].includes(kind);
}
/** Schema fills omitted input properties and supplies runtime restrictions.
 * Effective enforced restrictions reach binding writes and event handlers as well.
 * No synthetic value/checked/callback is inserted, so manual-mode detection is stable.
 */
export function resolveSchemaControlProps(
  source: Record<string, any>, kind: ControlKind, schema?: AnySchemaFormField,
  family: BsControlFamily = kind,
): Record<string, any> {
  // Internal presentation inputs receive their behavior from the owning control.
  const schemaAlias = source.validationRegistration === 'presentation' ? undefined : schema?.ControlType;
  const explicitAlias = source.controlType as BsFieldControlType | undefined;
  const alias = explicitAlias ?? schemaAlias;
  if (!schema && alias === undefined) return source;

  const next = {...source};
  const defaultIfMissing = (key: string, value: unknown) => {
    if (value !== undefined && source[key] === undefined) next[key] = value;
  };
  if (alias !== undefined) {
    const fieldName = schema?.ColumnName ?? source.fieldName ?? source.name ?? family;
    if (explicitAlias && schema?.ControlType && canonicalSelectionAlias(explicitAlias) !== canonicalSelectionAlias(schema.ControlType)) {
      throw new Error(`Conflicting controlType "${explicitAlias}" and schema ControlType "${schema.ControlType}" for "${fieldName}" (${family}).`);
    }
    const definition = getBsControlTypeDefinition(schemaAlias ?? alias, fieldName);
    if (!definition.families.includes(family)) {
      throw new Error(`ControlType "${alias}" is unsupported by ${family} for "${fieldName}".`);
    }
    const setModeProp = (key: string, value: string | boolean | undefined) => {
      if (value === undefined) return;
      if (source[key] !== undefined && source[key] !== value) {
        throw new Error(`ControlType "${alias}" conflicts with ${key} "${source[key]}" for "${fieldName}".`);
      }
      next[key] = value;
    };
    setModeProp('type', definition.inputType ?? (family === 'dropdown' ? definition.dropdownType : undefined));
    setModeProp('styleType', definition.checkboxStyle);
    if (definition.dropdownSearch !== undefined) {
      defaultIfMissing('searchable', schema?.Searchable ?? definition.dropdownSearch);
      setModeProp('searchableDropdown', false);
    }
    if (definition.jsonEditor) {
      next.jsonEditor = true;
      if (!source.validationRules?.some((entry: BsRuleInput) => entry.rule === 'jsonObjectOrArray')) {
        next.validationRules = [...(source.validationRules ?? []), rule('jsonObjectOrArray')];
      }
    }
    if (definition.spinButtons) next.spinButtons = true;
    if (definition.dropZone) next.dropZone = true;
    if (alias === 'ROV') next.readOnly = true;
    if (kind === 'number' || kind === 'datetime') {
      defaultIfMissing('valueKind', schema?.ValueKind ?? definition.valueKind);
    }
  }
  if (!schema) return next;
  if (source.validationRegistration !== 'presentation' && supportsBrowserAutoComplete(kind))
    defaultIfMissing('autoComplete', schema.AutoComplete);
    const keys = kind === 'dropdown' || kind === 'combobox' || kind === 'lookup' ? ['tabSelectsHighlightedOption', 'escapeClearsValue', 'deleteClearsSelection', 'openOnFocus'] as const : (kind === 'text' && family !== 'textarea') || kind === 'number' ? ['enterKeyBehavior', 'escapeClearsValue'] as const : kind === 'selection' ? ['deleteClearsSelection'] as const : [] as const;
    for (const key of keys) defaultIfMissing(key, schema.Keyboard?.[key]);
  if (kind === 'number' || kind === 'date' || kind === 'time' || kind === 'datetime') {
    if (kind === 'number' || kind === 'datetime') defaultIfMissing('valueKind', schema.ValueKind);
    if (schema.Format || source.format) next.format = { ...schema.Format, ...source.format };
  }
  defaultIfMissing('label', schema.ColumnHeader);
  defaultIfMissing('placeholder', schema.Placeholder);
  defaultIfMissing('helpText', schema.HelpText);
  defaultIfMissing('layout', schema.Layout);
  defaultIfMissing('size', schema.Size);
  defaultIfMissing('rows', schema.Rows);
  if (['dropdown','combobox','lookup'].includes(kind)) {
    defaultIfMissing('clearable', schema.Clearable);
    if (kind !== 'combobox') defaultIfMissing('searchable', schema.Searchable);
    if (kind !== 'lookup') defaultIfMissing('creatable', schema.Creatable);
    if (kind === 'lookup') {
      defaultIfMissing('resetOnFilterChange', schema.ResetOnFilterChange);
      defaultIfMissing('inputMode', schema.LookupInputMode);
    }
  }
  // Never permit an explicit child 'false' to remove a schema/page restriction.
  if (schema.IsDisabled === true || (schema as AnySchemaFormField & {IsEnabled?:boolean}).IsEnabled === false)
    next.disabled = true;
  if (schema.IsReadOnly === true) next.readOnly = true;
  if (schema.IsRequired === true) next.required = true;
  else defaultIfMissing('required', schema.IsRequired);
  if (kind === 'text' && next.type === undefined) defaultIfMissing('type', schema.InputType);
  if (kind === 'file') {
    if (schema.Accept !== undefined) next.accept = schema.Accept;
    if (schema.MaxSizeBytes !== undefined) next.maxSizeBytes = Math.min(source.maxSizeBytes ?? schema.MaxSizeBytes, schema.MaxSizeBytes);
  }
  const number = kind === 'number';
  const text = kind === 'text' || kind === 'richtext' || kind === 'combobox' || kind === 'dropdown' || kind === 'selection';
  if (text && schema.Length !== undefined) next.maxLength = Math.min(source.maxLength ?? schema.Length, schema.Length);
  if (number) {
    if (schema.Min !== undefined) next.min = Math.max(source.min ?? schema.Min, schema.Min);
    if (schema.Max !== undefined) next.max = Math.min(source.max ?? schema.Max, schema.Max);
    defaultIfMissing('precision', schema.Precision);
    defaultIfMissing('step', schema.Step);
  }
  return next;
}
export function useBsControlBinding<P extends object>(props:P,kind:ControlKind,family:BsControlFamily = kind):P{
  const defaults=useBsControlDefaults();
  const translate=useBsMessages();
  const source=props as Record<string,any>;
  const schema=useSchemaFormField(source.fieldName??source.profileField?.name);
  const schemaProps=resolveSchemaControlProps(source,kind,schema,family);
  if (schema && source.validationRegistration !== 'presentation') {
    if (source.helpText === undefined && schema.HelpTextKey) schemaProps.helpText = translate(schema.HelpTextKey, schema.HelpText ?? '');
    if (kind === 'text' || kind === 'richtext' || kind === 'number')
      schemaProps.placeholder = resolveSelectionPlaceholder(source.placeholder, schema, { selectionPlaceholder: defaults.inputPlaceholder, selectionPlaceholderKey: defaults.inputPlaceholderKey }, translate);
  }
  if (schema && source.validationRegistration !== 'presentation' && ['dropdown','combobox','lookup'].includes(kind)) {
    schemaProps.placeholder = resolveSelectionPlaceholder(source.placeholder, schema, defaults, translate);
    if (kind !== 'lookup' && source.options === undefined && schema.Options)
      schemaProps.options = resolveSchemaStaticOptions(schema.Options, translate);
  }
  // Copy before adding defaults: resolveSchemaControlProps may return the original props.
  const autocompleteProps = supportsBrowserAutoComplete(kind)
    ? { ...schemaProps, autoComplete: resolveBsAutoComplete(schemaProps.autoComplete, undefined, defaults.autoComplete) }
    : schemaProps;
  const effective = kind === 'datetime' && autocompleteProps.valueKind === undefined
    ? { ...autocompleteProps, valueKind: 'instant' } : autocompleteProps;
  const booleanControl=kind==='checkbox'||kind==='radio',fileControl=kind==='file';
  const manual=booleanControl?source.checked!==undefined||source.defaultChecked!==undefined:
    fileControl?source.pendingFile!==undefined:source.value!==undefined||source.defaultValue!==undefined;
  const emptyValue=kind==='number'||kind==='dateRange'||fileControl||kind==='richtext'&&source.valueFormat==='json'?null:kind==='checkbox'?false:kind==='dropdown'&&(effective.multiple||effective.type==='select2')?[]:'';
  const field=useBsField<unknown>(effective,{emptyValue,manual,disabled:effective.disabled,readOnly:effective.readOnly});
  // Dropdown type selects a popup mode. Validation type comes from the schema or inputType.
  const validationProps=kind==='dropdown'?{...effective,type:undefined}:effective;
  const authoredValidationProps = kind === 'dropdown' ? { ...source, type: undefined }
    : source.controlType === undefined ? source : { ...source, type: effective.type };
  const validation=useBsValidatedControl(validationProps,kind==='combobox'||kind==='dropdown'?'selection':kind==='time'?'text':kind,field.id,field.value,field.bound,authoredValidationProps);
  const {binding:_binding,sectionId:_sectionId,ariaLabel:_ariaLabel,autoValidate:_auto,validationRules:_rules,
    validationMessages:_messages,onValidationChange:_callback,collectAllErrors:_all,validateOn:_on,
    when:_when,retainOnUnmount:_retain,validationRegistration:_registration,
    controlType:_controlType,...rest}=effective;
  const resolved:Record<string,any>={...rest,id:field.id,errorText:effective.errorText!==undefined?effective.errorText:validation.error??field.errorText,
    onFieldBlur:(name:string)=>{if(!field.isCurrent())return;validation.blur();field.onFieldBlur?.(name);},
    ...field.a11y};
  if(validation.active){
    const def=validation.definition;
    if(def)for(const key of ['label','type','required','min','max','minLength','maxLength','minDate','maxDate','accept','maxSizeBytes'] as const){
      if(kind==='dropdown'&&key==='type')continue;
      if(key==='min'||key==='max'||key==='minLength'||key==='maxLength'||key==='required'||effective[key]===undefined)
        if(def[key]!==undefined)resolved[key]=def[key];
    }
    resolved.invalid=Boolean(effective.invalid||validation.invalid||resolved.errorText);
    Object.assign(resolved,bsFieldA11y({...effective,...resolved},field.id,defaults));
  }
  if(kind==='date'||kind==='number')resolved.__bsValidationActive=validation.active;
  if(kind==='file'){
    resolved.__bsValidationReject=validation.active?validation.reject:effective.__bsValidationReject;
    resolved.__bsValidateCandidate=validation.active?validation.validateCandidate:effective.__bsValidateCandidate;
  }
  if(booleanControl){
    const hasError=effective.invalid||Boolean(resolved.errorText),visibleError=field.showError&&Boolean(resolved.errorText);
    const hasSuccess=kind==='checkbox'&&(effective.valid||effective.successText);
    resolved['aria-describedby']=joinIds(effective['aria-describedby'],effective.description&&`${field.id}-description`,visibleError&&`${field.id}-error`,
      effective.helpText&&!hasError&&!hasSuccess&&`${field.id}-help`,kind==='checkbox'&&effective.successText&&`${field.id}-success`);
    resolved['aria-errormessage']=effective['aria-errormessage']??(visibleError?`${field.id}-error`:undefined);
  }
  if(field.bound){
    if(kind==='checkbox')resolved.checked=validation.active?field.value===true||field.value==='true':Boolean(field.value);
    else if(kind==='radio'){resolved.checked=Object.is(field.value,source.value??true);resolved.name=source.name??field.groupName;}
    else if(fileControl)resolved.pendingFile=field.value;
    else resolved.value=kind==='combobox'?String(field.value??''):field.value;
  }
  if (field.bound && kind === 'combobox' && source.options === undefined && schema?.RetainCurrentOption) {
    const options = resolved.options ?? [];
    const value = String(field.value ?? '');
    resolved.options = value && !options.some((item: {value: string}) => item.value === value)
      ? [...options, { value, label: value }] : options;
  }
  if(!field.bound&&!validation.active)return resolved as P;
  const write=(value:unknown,reason:BsFieldChangeReason='change')=>{
    if(!field.isCurrent()||effective.disabled||effective.readOnly)return false;
    const next=field.bound&&schema?.EmptyValue===null&&value===''?null:value;
    const wrote=!field.bound||field.write(next,reason);
    if(wrote)validation.observe(next);
    return wrote;
  };
  if(kind==='richtext'){
    resolved.onValueChange=(value:unknown,detail:{origin:string})=>{
      const reason=detail.origin==='clear'?'clear':detail.origin==='upload'?'upload':'change';
      if(write(value,reason)){
        source.onValueChange?.(value,detail);
        source.onChange?.(detail);
      }
    };
    resolved.onChange=undefined;
  }else if(kind==='text'||kind==='selection'){
    resolved.onChange=(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>{
      const target=event.target as HTMLSelectElement;
      const value=target.multiple&&target.selectedOptions?Array.from(target.selectedOptions).map(o=>o.value):target.value;
      if(write(value))source.onChange?.(event);
    };
    if(kind==='text' && (field.bound || source.onClear))resolved.onClear=()=>{if(write('','clear'))source.onClear?.();};
  }else if(kind==='number'){
    resolved.onValueChange=(value:number|null)=>{if(write(value))source.onValueChange?.(value);};
    resolved.onChange=(event:React.ChangeEvent<HTMLInputElement>)=>{
      if(!field.isCurrent()||effective.disabled||effective.readOnly)return;
      if (effective.valueKind !== 'currency') validation.observe(event.target.value,event.target.value,true);
      source.onChange?.(event);
    };
    if (effective.valueKind === 'currency')
      resolved.onInvalidInput = (message: string) => {
        if (field.isCurrent()) validation.reject(message);
      };
    if(field.bound||source.onClear||source.onValueChange)
      resolved.onClear=()=>{if(write(null,'clear')){source.onClear?.();source.onValueChange?.(null);}};
  }else if(kind==='datetime'||kind==='time'){
    resolved.onValueChange=(value:string)=>{if(write(value,value===''?'clear':'change'))source.onValueChange?.(value);};
    resolved.onInvalidInput=(message:string)=>{if(field.isCurrent())validation.reject(message);};
  }else if(kind==='date'){
    resolved.onInvalidInput=(message:string)=>{if(field.isCurrent())validation.reject(message);};
    resolved.onValueChange=(date:Date|null,iso:string)=>{if(write(iso,iso===''?'clear':'change'))source.onValueChange?.(date,iso);};
  }else if(kind==='dateRange'){
    resolved.onValueChange=(value:unknown)=>{if(write(value,value===null?'clear':'change'))source.onValueChange?.(value);};
  }else if(kind==='checkbox'){
    resolved.onValueChange=(checked:boolean,indeterminate?:boolean)=>{if(write(checked))source.onValueChange?.(checked,indeterminate);};
  }else if(kind==='radio'){
    resolved.onValueChange=(checked:boolean,value?:unknown)=>{if(checked&&write(value??true))source.onValueChange?.(checked,value);};
  }else if(fileControl){
    resolved.onFileChange=(file:File|null)=>{if(write(file,'upload'))source.onFileChange?.(file);};
  }else{
    resolved.onChange=(value:unknown,...args:unknown[])=>{if(write(value,value===''||Array.isArray(value)&&!value.length?'clear':kind==='lookup'?'lookup':'change'))source.onChange?.(value,...args);};
  }
  const onBlur=source.onBlur;
  resolved.onBlur=(event:any)=>{if(!field.isCurrent())return;validation.blur();onBlur?.(event);};
  return resolved as P;
}
