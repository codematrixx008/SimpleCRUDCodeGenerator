import type { BsKeyboardOptions } from "../components/controls/basecontrol/BsCommon/BsKeyboard";
import { type BsAutoComplete } from '../components/controls/basecontrol/BsCommon/BsAutoComplete';
import type { ValueFormat, ValueKind } from '../components/controls/shared/temporalFormatting';
import type { BsFieldControlType } from '../components/controls/shared/BsControlType';

/**
 * Metadata for explicitly authored form controls. This is NOT the numeric GridId schema.
 * A SchemaFormDef supplies control defaults and canonical simple validation constraints;
 * the developer still chooses each Bs*Control, its JSX order and the page layout.
 */
export type SchemaFormControlType =
  | 'Textbox' | 'Textarea' | 'RichTextEditor' | 'Number' | 'CurrencyTextbox'
  | 'DatePicker' | 'DateRangePicker' | 'Dropdown' | 'Combobox' | 'Checkbox' | 'Lookup' | 'File';

export type BsExactNumber = { kind: 'bigint' }
  | { kind: 'decimal'; scale: number; percent?: boolean };

export interface BsSchemaOption {
  Value: string | number;
  LabelKey?: string;
  Label?: string;
  Disabled?: boolean;
}
export interface SchemaFormDef<TModel extends object> {
  /** Physical AppColumns identity, independent of logical form binding. */
  TableId?: number;
  ColumnId?: number;
  PhysicalColumnName?: string;
  /** True for a presentation-only or transient field, not an AppColumns binding. */
  IsVirtual?: boolean;
  ColumnName: Extract<keyof TModel, string>;
  ColumnHeader: string;
  LabelKey?: string;
  ComponentType: SchemaFormControlType;
  ControlType?: BsFieldControlType;
  /** Browser autocomplete hint; an explicit control prop overrides it. */
  AutoComplete?: BsAutoComplete;
  Keyboard?: BsKeyboardOptions;
  InputType?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url';
  ValueKind?: ValueKind;
  Format?: ValueFormat;
  /** Exact numeric strings use the same definition for display and validation. */
  ExactNumber?: BsExactNumber;
  /** Write null to the form when this bound field sends an empty string. */
  EmptyValue?: null;
  IsRequired?: boolean;
  /** Whether the authored field should mount. Defaults to included. */
  IncludedInForm?: boolean;
  /** Hides the mounted field wrapper in a matching schema scope. */
  IsHidden?: boolean;
  IsDisabled?: boolean;
  IsReadOnly?: boolean;
  /** Text maximum length; never used as a numeric maximum. */
  Length?: number;
  /** Inclusive numeric limits. */
  Min?: number;
  Max?: number;
  /** Precision=0 uses the existing integer validator. Positive values are UI metadata only. */
  Precision?: number;
  /** Input step hint only; does not create a validation rule. */
  Step?: number;
  Placeholder?: string;
  PlaceholderKey?: string;
  HelpText?: string;
  HelpTextKey?: string;
  Clearable?: boolean;
  Searchable?: boolean;
  Creatable?: boolean;
  RetainCurrentOption?: boolean;
  ResetOnFilterChange?: boolean;
  LookupInputMode?: 'dropdown' | 'combobox';
  Layout?: 'vertical' | 'horizontal';
  Size?: 'xs' | 'sm' | 'md' | 'lg';
  Rows?: number;
  ChoiceGroupId?: number;
  /** Application-owned metadata; generic controls do not interpret source/action identifiers. */
  SourceKey?: string;
  ActionKey?: string;
  /** Optional independent entity management action; does not control option retrieval or Lookup search. */
  ManageActionKey?: string;
  OptionLoadingMode?: 'eager' | 'lazy';
  OptionSearchMode?: 'local' | 'server';
  /** Inline presentation only; independent full-grid popup owns its own columns. */
  OptionColumns?: readonly { key: string; header: string; searchable?: boolean }[];
  OptionDependsOn?: Readonly<Record<string, Extract<keyof TModel, string>>>;
  ChoiceValueMode?: 'id' | 'name' | 'code';
  Options?: readonly (string | BsSchemaOption)[];
  Accept?: string;
  MaxSizeBytes?: number;
}

/** Alias-authored entries can omit the component selector derived by the package. */
export type SchemaFormFieldInput<TModel extends object> = SchemaFormDef<TModel> |
  (Omit<SchemaFormDef<TModel>, 'ComponentType' | 'ControlType'> & {
    ControlType: BsFieldControlType;
    ComponentType?: SchemaFormControlType;
  });

export function canRenderField(field: { IncludedInForm?: boolean }): boolean {
  return field.IncludedInForm !== false;
}
