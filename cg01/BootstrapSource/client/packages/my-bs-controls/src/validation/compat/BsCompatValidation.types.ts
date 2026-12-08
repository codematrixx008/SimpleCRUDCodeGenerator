import type { BsCompatValidator } from './bsValidationCompat';

export interface BsCompatRuleBase { rule: string; message?: string; enabled?: boolean }
export interface BsCompatValidationRuleArguments {
  required: Record<never, never>;
  mustBeTrue: Record<never, never>;
  numberType: Record<never, never>;
  booleanType: Record<never, never>;
  numeric: Record<never, never>;
  integerRange: { min?: number; max?: number };
  range: { min: number; max: number };
  minLength: { min: number };
  maxLength: { max: number };
  pattern: { pattern: string | RegExp; flags?: string };
  email: Record<never, never>;
  validDate: Record<never, never>;
  dateNotFuture: Record<never, never>;
  equalToField: { field: string };
}
export type BsCompatRuleDescriptor = {
  [K in keyof BsCompatValidationRuleArguments]: BsCompatRuleBase & { rule: K } & BsCompatValidationRuleArguments[K]
}[keyof BsCompatValidationRuleArguments];
export interface BsCompatRuleField<R extends BsCompatRuleBase = BsCompatRuleDescriptor> {
  field: string;
  label: string;
  validation?: readonly R[];
}
export interface BsCompatRuleServices { today?: () => Date }
export type BsCompatRuleFactory<R extends BsCompatRuleBase> = (rule: R, label: string, services: BsCompatRuleServices) => BsCompatValidator;
export type BsCompatValidationRegistry<R extends BsCompatRuleBase = BsCompatRuleDescriptor> = {
  readonly [K in R['rule']]: BsCompatRuleFactory<Extract<R, { rule: K }>>
};
export interface BsCompatValidationHints { required: boolean; min?: number; max?: number; minLength?: number; maxLength?: number }
