import type { BsKeyboardOptions } from "../BsCommon/BsKeyboard";
import { type BsAutoComplete } from '../BsCommon/BsAutoComplete';
import type { BsFieldBindingProps } from "../BsCommon/BsFormBinding";
import type { ComponentType, ReactNode } from 'react';
import type { BsOptionCells, BsOptionColumn } from '../BsOptionTable/BsOptionTable';

/** Entity IDs can be numeric or string. The empty selection is always ''. */
export type BsLookupValue = string | number;
export type BsLookupSelection = BsLookupValue | '';
export type BsLookupFilters = Record<string, string | number | boolean | null | undefined>;
export type BsLookupAction = 'create' | 'edit' | 'manage';
export interface BsLookupItem {
  id: BsLookupValue;
  /** Optional separate CRUD record identity when the selected value is a name/code. */
  recordId?: BsLookupValue;
  text: string;
  cells?: BsOptionCells;
  disabled?: boolean;
  /** Optional normalized relation from the shared dropdown SP. */
  parentKey?: string | null;
  parentId?: BsLookupValue | null;
}
export type BsLookupLoadingMode = 'client' | 'server';
export interface BsLookupCascade {
  /** e.g. state / company; returned by SP as ParentKey. */
  parentKey: string;
  /** e.g. stateId / companyId; parent form value in the filters prop. */
  filterName: string;
  /** Default cascade mode for the module, overridable by a control. */
  loadingMode: BsLookupLoadingMode;
}
export interface BsLookupLoadRequest { entityKey: string; filters: BsLookupFilters; signal: AbortSignal }
export interface BsLookupEditorProps {
  mode: 'create' | 'edit';
  entityKey: string;
  id?: BsLookupValue;
  /** Parent-field context; target editor uses it to initialize related fields. */
  context: BsLookupFilters;
  /** Context fields the target editor MUST render as locked on create. */
  lockedContextFields: string[];
  onSaved: (item: BsLookupItem) => void;
  onCancel: () => void;
}
export interface BsLookupManageRequest { entityKey: string; selectedId: BsLookupSelection }
export interface BsEntityLookupDefinition {
  cascade?: BsLookupCascade;
  /** Module-owned lightweight lookup endpoint. Return [{id,text}], not full DTOs. */
  load: (request: BsLookupLoadRequest) => Promise<BsLookupItem[]>;
  /** Target capability. Defaults to false for each management action. */
  capabilities?: Partial<Record<BsLookupAction, boolean>>;
  /** Target-owned editor; required for create and edit actions. */
  editor?: ComponentType<BsLookupEditorProps>;
  /** Application-owned manage route/action, not generic business CRUD in the library. */
  onManage?: (request: BsLookupManageRequest) => void;
  managePath?: string;
}
export type BsLookupDefinitions = Record<string, BsEntityLookupDefinition>;

export interface BsLookupSort {
  field: string;
  direction: 'asc' | 'desc';
}
export interface BsLookupQuery {
  text: string;
  page: number;
  pageSize: number;
  filters: BsLookupFilters;
  sort?: BsLookupSort;
  signal: AbortSignal;
}
export interface BsLookupPage {
  items: BsLookupItem[];
  totalCount: number;
}
export type BsLookupQuerySource =
  | { mode: 'client'; items: BsLookupItem[] }
  | {
      mode: 'server';
      search: (query: BsLookupQuery) => Promise<BsLookupPage>;
      resolveById: (id: BsLookupValue, signal: AbortSignal) => Promise<BsLookupItem | null>;
    };

/** An opt-in query source can be used without a legacy options loader. */
export type BsLookupQueryDefinition = Pick<BsEntityLookupDefinition, 'cascade'> & {
  querySource: BsLookupQuerySource;
};
export type BsLookupProviderDefinitions = Record<string, BsEntityLookupDefinition | BsLookupQueryDefinition>;
export interface BsLookupPickerResultsProps {
  search: string;
  draft: BsLookupSelection;
  onDraftChange: (item: BsLookupItem) => void;
}

export interface BsEntityLookupControlProps extends BsFieldBindingProps, Omit<BsKeyboardOptions, "enterKeyBehavior"> {
  /** Browser autocomplete hint for the editable value input. */
  autoComplete?: BsAutoComplete;
  id?: string;
  /** Same flat field identity / error / blur options as regular BS controls. */
  fieldName?: string;
  showErrorMessages?: boolean;
  onFieldBlur?: (fieldName: string) => void;
  fieldClassName?: string;
  fieldLabelClassName?: string;
  entityKey?: string;
  label?: string;
  value?: BsLookupSelection;
  onChange?: (value: BsLookupSelection) => void;
  /** Parent form's relational binding data; supports 0..N keys. */
  filters?: BsLookupFilters;
  /** Client uses relational options already loaded in this control; server refetches when filters change. */
  loadingMode?: BsLookupLoadingMode;
  /** Context passed to target editor on Add. Defaults to filters. */
  createContext?: BsLookupFilters;
  /** e.g. ['stateId']; target editor must honor this. */
  lockOnCreate?: string[];
  enabled?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  clearable?: boolean;
  placeholder?: string;
  errorText?: string;
  helpText?: string;
  className?: string;
  layout?: 'vertical' | 'horizontal';
  searchable?: boolean;
  /** Adds a compact table dropdown. The existing Browse dialog also stays available. */
  popupColumns?: readonly BsOptionColumn[];
  /** Query sources default to editable suggestions. A custom picker can opt in with 'combobox'. */
  inputMode?: 'dropdown' | 'combobox';
  allowCreate?: boolean;
  allowEdit?: boolean;
  allowManage?: boolean;
  /** Old inline action buttons remain default; search-dialog renders one three-dot picker. */
  pickerMode?: 'inline' | 'search-dialog';
  /** Query sources use a searchable picker. Local sorting supports id and text. */
  querySort?: BsLookupSort;
  /** Replaces the query-source dialog results. The host owns searching and paging. */
  renderPickerResults?: (props: BsLookupPickerResultsProps) => ReactNode;
  /** Optional external action. The control will not open its legacy picker when bound. */
  /** Optional inline data override; the existing Browse definition remains independent. */
  inlineQuerySource?: BsLookupQuerySource;
  pickerFilters?: BsLookupFilters;
  onLookupClick?: (request: { currentValue: BsLookupSelection; filters: BsLookupFilters; trigger: HTMLElement | null; select: (item: BsLookupItem) => void }) => void;
  /** Existing inline popup lifecycle (used for lazy application option loads). */
  onInlineOpenChange?: (open: boolean) => void;
  /** On changing filters, clear old selection. Default true. */
  resetOnFilterChange?: boolean;
  /** On successfully loaded options, clear an unavailable selection. Default true. */
  clearUnavailable?: boolean;
  /** Optional callback when a target operation fails. */
  onError?: (error: Error) => void;
  /** Optional custom field label text/icon placed near management actions. */
  actionsLabel?: ReactNode;
}
