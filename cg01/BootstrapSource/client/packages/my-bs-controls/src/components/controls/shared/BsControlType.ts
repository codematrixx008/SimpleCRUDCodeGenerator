import type { SchemaFormControlType, SchemaFormDef } from '../../../forms/SchemaFormDef';
import type { ValueKind } from './temporalFormatting';

export type BsFieldControlType =
  | 'TXT' // Textbox
  | 'TXA' // Textarea
  | 'JSE' // JSON object or array editor
  | 'PWD' // Password input
  | 'EML' // Email input
  | 'TEL' // Telephone input
  | 'URL' // URL input
  | 'SRH' // Search input
  | 'NUM' // Number input
  | 'SPN' // Numeric spin button
  | 'DEC' // Decimal input
  | 'CUR' // Currency input
  | 'PCT' // Percentage input
  | 'CHK' // Checkbox
  | 'SWT' // Boolean switch
  | 'RAD' // Radio group
  | 'DDL' // Normal dropdown
  | 'MSL' // Multi-select dropdown
  | 'MCB' // Multi-select dropdown with popup search
  | 'CMB' // Searchable dropdown (combobox)
  | 'GCB' // Multi-column combobox
  | 'DRP' // Regular dropdown (alias of DDL)
  | 'LKP' // Entity lookup (alias of ELK)
  | 'ELK' // Single-record entity lookup
  | 'CLK' // Cascading entity lookup
  | 'CHS' // Application choice picker
  | 'DAT' // Date picker
  | 'DRG' // Date range picker
  | 'TIM' // Time picker
  | 'DTM' // Date and time picker
  | 'TZP' // Timezone picker
  | 'RTE' // Rich text editor
  | 'FUP' // File upload
  | 'DRZ' // File upload with a drop zone
  | 'IUP' // Image upload
  | 'ROV'; // Read-only value

export type BsControlType =
  | BsFieldControlType
  | 'ACC' // Accordion layout
  | 'SPL' // Split pane layout
  | 'LST' // Read-only related-record list
  | 'FPR' // PDF file preview
  | 'STS' // Status indicator
  | 'IPR' // Image preview
  | 'AVT'; // Avatar with initials fallback

export type BsControlFamily =
  | 'text' | 'textarea' | 'number' | 'exact-number'
  | 'checkbox' | 'radio' | 'dropdown' | 'selection' | 'combobox' | 'lookup'
  | 'date' | 'dateRange' | 'time' | 'datetime' | 'richtext' | 'file' | 'image-upload';

interface BsControlTypeDefinition {
  componentType: SchemaFormControlType;
  families: readonly BsControlFamily[];
  inputType?: SchemaFormDef<object>['InputType'];
  dropdownType?: 'simple' | 'select2';
  dropdownSearch?: boolean;
  checkboxStyle?: 'switch';
  valueKind?: ValueKind;
  jsonEditor?: true;
  spinButtons?: true;
  dropZone?: true;
}

const definitions: Record<BsFieldControlType, BsControlTypeDefinition> = {
  TXT: { componentType: 'Textbox', families: ['text'], inputType: 'text' },
  TXA: { componentType: 'Textarea', families: ['textarea'] },
  JSE: { componentType: 'Textarea', families: ['textarea'], jsonEditor: true },
  PWD: { componentType: 'Textbox', families: ['text'], inputType: 'password' },
  EML: { componentType: 'Textbox', families: ['text'], inputType: 'email' },
  TEL: { componentType: 'Textbox', families: ['text'], inputType: 'tel' },
  URL: { componentType: 'Textbox', families: ['text'], inputType: 'url' },
  SRH: { componentType: 'Textbox', families: ['text'], inputType: 'search' },
  NUM: { componentType: 'Number', families: ['number', 'exact-number'] },
  SPN: { componentType: 'Number', families: ['number'], spinButtons: true },
  DEC: { componentType: 'Number', families: ['number', 'exact-number'], valueKind: 'decimal' },
  CUR: { componentType: 'CurrencyTextbox', families: ['number', 'exact-number'], valueKind: 'currency' },
  PCT: { componentType: 'Number', families: ['number', 'exact-number'], valueKind: 'percent' },
  CHK: { componentType: 'Checkbox', families: ['checkbox'] },
  SWT: { componentType: 'Checkbox', families: ['checkbox'], checkboxStyle: 'switch' },
  RAD: { componentType: 'Textbox', families: ['radio'] },
  DDL: { componentType: 'Dropdown', families: ['dropdown', 'selection'], dropdownType: 'simple' },
  MSL: { componentType: 'Dropdown', families: ['dropdown'], dropdownType: 'select2', dropdownSearch: false },
  MCB: { componentType: 'Dropdown', families: ['dropdown'], dropdownType: 'select2', dropdownSearch: true },
  CMB: { componentType: 'Combobox', families: ['combobox'] },
  GCB: { componentType: 'Combobox', families: ['combobox'] },
  DRP: { componentType: 'Dropdown', families: ['dropdown', 'selection'], dropdownType: 'simple' },
  LKP: { componentType: 'Lookup', families: ['lookup'] },
  ELK: { componentType: 'Lookup', families: ['lookup'] },
  CLK: { componentType: 'Lookup', families: ['lookup'] },
  CHS: { componentType: 'Combobox', families: ['combobox'] },
  DAT: { componentType: 'DatePicker', families: ['date'], valueKind: 'date' },
  DRG: { componentType: 'DateRangePicker', families: ['dateRange'] },
  TIM: { componentType: 'Textbox', families: ['time'], valueKind: 'time' },
  DTM: { componentType: 'Textbox', families: ['datetime'], valueKind: 'instant' },
  TZP: { componentType: 'Combobox', families: ['combobox', 'dropdown', 'selection'] },
  RTE: { componentType: 'RichTextEditor', families: ['richtext'] },
  FUP: { componentType: 'File', families: ['file'] },
  DRZ: { componentType: 'File', families: ['file'], dropZone: true },
  IUP: { componentType: 'File', families: ['image-upload'] },
  ROV: { componentType: 'Textbox', families: ['text'] },
};

export function getBsControlTypeDefinition(alias: BsFieldControlType, fieldName: string): BsControlTypeDefinition {
  if (!Object.hasOwn(definitions, alias)) {
    throw new Error(`Unknown ControlType "${alias}" for "${fieldName}".`);
  }
  return definitions[alias];
}

/** Resolve the type of existing native controls without changing their markup or events. */
export function getBsNativeInputType(
  alias: 'TXT' | 'PWD' | 'EML' | 'TEL' | 'URL' | 'SRH' | 'DAT' | 'CHK',
): string {
  if (alias === 'DAT') return 'date';
  if (alias === 'CHK') return 'checkbox';
  return definitions[alias].inputType!;
}

/** Semantic compatibility, not a change to the public legacy alias definitions. */
export function canonicalSelectionAlias(alias: BsFieldControlType): BsFieldControlType {
  switch (alias) {
    case 'DDL': return 'DRP';
    case 'CHS': case 'GCB': return 'CMB';
    case 'ELK': case 'CLK': return 'LKP';
    case 'MSL': return 'MCB';
    default: return alias;
  }
}
