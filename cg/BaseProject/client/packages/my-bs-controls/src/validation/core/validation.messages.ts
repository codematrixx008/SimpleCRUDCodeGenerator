/** Defaults can be overridden per rule. Templates interpolate labels and parameters. */
export const bsValidationMessages = {
  required: '{label} is required.',
  mustBeTrue: '{label} must be checked.',
  numeric: '{label} must be a valid number.',
  numberType: '{label} must be a number.',
  booleanType: '{label} must be true or false.',
  integer: '{label} must be a whole number.',
  safeInteger: '{label} must be a valid integer.',
  signedBigInt64: '{label} must be an integer in the BIGINT range.',
  exactDecimal: '{label} must be a decimal with at most {scale} fractional digits.',
  jsonObjectOrArray: '{label} must be a JSON object or array.',
  min: '{label} must be at least {min}.',
  max: '{label} must be at most {max}.',
  minLength: '{label} must be at least {min} characters.',
  maxLength: '{label} must be at most {max} characters.',
  pattern: '{label} has an invalid format.',
  email: '{label} must be a valid email address.',
  phone: '{label} must contain a valid phone number.',
  validTime: '{label} must contain a valid time.',
  dateRange: '{label} must have valid From and To dates in order.',
  validDate: '{label} must be a valid date.',
  dateNotFuture: '{label} cannot be in the future.',
  equalToField: '{label} must match {field}.',
} as const;
export function bsFormatValidationMessage(template: string, params: Record<string, unknown>): string {
  return template.replace(/\{([^}]+)\}/g, (match, key: string) => String(params[key] ?? match));
}
