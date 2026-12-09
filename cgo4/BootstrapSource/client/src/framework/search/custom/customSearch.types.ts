import type { ComponentType } from 'react';
import type { BsEnterpriseFilterOperator } from 'my-bs-controls/enterprise-grid';

export type CustomSearchDraft = Record<string, string>;

export interface CustomSearchFieldMapping {
  field: string;
  columnId: number;
  operator: BsEnterpriseFilterOperator;
  value2Field?: string;
  valueKind: 'text' | 'integer' | 'decimal' | 'boolean' | 'date' | 'datetime';
}

export interface CustomSearchFormProps {
  value: CustomSearchDraft;
  onChange: (next: CustomSearchDraft) => void;
  disabled: boolean;
  errors: Readonly<Record<string, string>>;
}

/** Optional server-authorized context for a protected GridId. */
export interface CustomSearchContext {
  contextIds: Record<string, string>;
  expiresUtc: string;
}

export interface CustomSearchContextAdapter {
  initialDraft: () => CustomSearchDraft;
  validate: (draft: CustomSearchDraft) => Record<string, string>;
  prepare: (draft: CustomSearchDraft, signal: AbortSignal) => Promise<CustomSearchContext>;
}

export interface CustomSearchDefinition {
  id: string;
  title: string;
  titleKey: string;
  gridId: number;
  initialValues: CustomSearchDraft;
  fields: readonly CustomSearchFieldMapping[];
  contextAdapter?: CustomSearchContextAdapter;
  combinator?: 'and' | 'or';
  loadForm: () => Promise<{ default: ComponentType<CustomSearchFormProps> }>;
}
