/** Shared Stage 2 Node/browser validation for registered business resources. */
export type BusinessResourceName = 'employees' | 'designations';
export const BusinessResources: Readonly<Record<BusinessResourceName, {
  id: string;
  required: readonly string[];
  unique: readonly string[];
  fields: readonly string[];
}>>;
export function validateBusinessWrite(
  resource: BusinessResourceName,
  body: Record<string, unknown> | undefined,
  records: object[],
  lookups?: Record<string, object[]>,
  existingId?: number | null,
  partial?: boolean,
): Record<string, string>;
