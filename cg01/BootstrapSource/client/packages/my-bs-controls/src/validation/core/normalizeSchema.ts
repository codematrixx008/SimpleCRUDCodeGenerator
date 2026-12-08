import type { BsFieldDefinition } from './validation.types';
export function normalizeBsSchemaField(input: BsFieldDefinition): BsFieldDefinition & { fieldName: string } {
  const keys=[input.fieldName,input.field,input.name].filter((key):key is string=>key!==undefined);
  if (!keys.length || !keys[0]) throw new Error('Validation fieldName is required.');
  if (new Set(keys).size>1) throw new Error(`Conflicting validation field identities: ${keys.join(', ')}`);
  return {...input,fieldName:keys[0]};
}
export const normalizeBsSchema = (fields: readonly BsFieldDefinition[]) => fields.map(normalizeBsSchemaField);
