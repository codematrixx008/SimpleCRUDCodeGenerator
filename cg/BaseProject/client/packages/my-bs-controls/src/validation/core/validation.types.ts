export type BsValidationMode = 'create' | 'details' | 'patch' | 'search';
export type BsValidationValues = Record<string, unknown>;
export type BsValidationKind = 'text' | 'richtext' | 'number' | 'date' | 'dateRange' | 'datetime' | 'checkbox' | 'radio' | 'selection' | 'lookup' | 'file';
export interface BsValidationContext {
  field: string; value: unknown; values: BsValidationValues;
  richText?: ReturnType<typeof import("./richTextMetrics").richTextMetrics>;
  label: string; args: Record<string, any>; today: () => Date;
}
export interface BsRule {
  rule: string; args?: Record<string, any>; message?: string; id?: string;
  enabled?: boolean; severity?: 'error' | 'warning';
  validate?: (context: BsValidationContext) => string | undefined;
  dependsOn?: readonly string[];
}
export type BsRuleInput = BsRule | (Omit<BsRule, 'args'> & Record<string, any>);
export interface BsFieldDefinition {
  fieldName?: string; field?: string; name?: string;
  source?: 'control'; authoredValidationProps?: readonly string[]; label?: string;
  kind?: BsValidationKind | 'string' | 'boolean'; type?: string; inputType?: string;
  required?: boolean; min?: number | string; max?: number | string;
  minLength?: number; maxLength?: number; countMediaAsContent?: boolean; pattern?: string | RegExp;
  valueKind?: 'instant' | 'localDateTime';
  precision?: number; integer?: boolean; multiple?: boolean;
  minDate?: Date | string; maxDate?: Date | string;
  includeDates?: readonly Date[]; excludeDates?: readonly Date[]; filterDate?: (value: Date) => boolean;
  accept?: string; maxSizeBytes?: number; existingFile?: unknown;
  validation?: readonly BsRuleInput[]; validationRules?: readonly BsRuleInput[];
  validationMessages?: Readonly<Record<string, string>>;
  when?: (values: any) => boolean;
  retainOnUnmount?: boolean; sectionId?: string; id?: string;
  dependencies?: readonly string[];
}
export interface BsIssue {
  id: string; field?: string; label?: string; rule: string; code: string; message: string;
  args?: Record<string, any>; customMessage?: boolean; origin: 'client' | 'server' | 'configuration';
  severity: 'error' | 'warning'; revision?: number;
}
export interface BsFieldResult {
  fieldName: string; isValid: boolean; issues: BsIssue[]; errors: string[];
}
export interface BsValidationResult {
  isValid: boolean; errors: Record<string, string>; errorList: BsIssue[];
  fieldResults: Record<string, BsFieldResult>; errorCount: number; warningCount: number;
}
export interface BsValidator {
  validate: (context: BsValidationContext) => string | undefined;
  configure?: (args: Record<string, any>) => string | undefined;
  validateEmpty?: boolean;
}
export type BsValidationRegistry = Readonly<Record<string, BsValidator>>;
export interface BsValidationOptions {
  fields: readonly BsFieldDefinition[];
  registry?: BsValidationRegistry; collectAllErrors?: boolean; mode?: BsValidationMode;
  today?: () => Date; rawValues?: Record<string, unknown>;
  validateForm?: (values: any) => Record<string, string> | readonly BsIssue[] | undefined;
}
export type BsSubmitOutcome<T = unknown> =
  | { ok: true; values?: T; revision?: string }
  | { ok: false; errors?: readonly BsIssue[]; reason?: string };
export const rule = (rule: string, args?: Record<string, any>, message?: string): BsRule => ({ rule, args, message });
