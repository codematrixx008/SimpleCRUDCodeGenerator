import type { DropdownOption } from '../components/controls/basecontrol/BsDropdownControl/BsDropdownControl';

/** Library data contracts. Transport and database integrations remain host-owned. */
export type BsSourceValue = string | number;
export type BsDropdownFilterValue = string | number | boolean | null | undefined;
export type BsDropdownFilters = Record<string, BsDropdownFilterValue | BsSourceValue[]>;
export interface BsDropdownItem {
  id: BsSourceValue;
  text: string;
  /** For AppChoices this is ChoiceName, not its database ID. */
  value?: BsSourceValue;
  disabled?: boolean;
  isActive?: boolean;
  parentKey?: string | null;
  parentId?: BsSourceValue | null;
}
export interface BsDropdownDependency {
  field: string;
  filterName: string;
  parentKey: string;
}
export interface BsDropdownSourceConfig {
  /** static, batch, appChoice, or any application-registered source type. */
  sourceType: string;
  sourceKey?: string;
  valueMode?: 'id' | 'name';
  loadingMode?: 'client' | 'server';
  dependsOn?: BsDropdownDependency;
  options?: DropdownOption[];
}
export interface BsDropdownLoadRequest {
  sourceKey: string;
  selectedValue?: string;
  filters: BsDropdownFilters;
  signal: AbortSignal;
}
export type BsDropdownSourceLoader = (request: BsDropdownLoadRequest) => Promise<BsDropdownItem[]>;
export type BsDropdownBatchLoader = (
  keys: string[], filters: Record<string, BsDropdownFilters>, signal: AbortSignal,
) => Promise<Record<string, BsDropdownItem[]>>;
export type BsDropdownLoaders = Record<string, BsDropdownSourceLoader>;
export interface BsDropdownResolved {
  items: BsDropdownItem[];
  options: DropdownOption[];
  loading: boolean;
  error: Error | null;
  disabled: boolean;
  refresh: () => Promise<void>;
}
