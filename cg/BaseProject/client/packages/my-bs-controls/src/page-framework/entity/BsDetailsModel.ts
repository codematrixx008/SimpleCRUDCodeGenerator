import { bsValidateModel } from '../../validation/core/validationEngine';
import type { BsFieldDefinition } from '../../validation/core/validation.types';
/** Pure immutable model operations, independent of React, APIs and domain types. */
export interface DetailsSectionDefinition<TFields extends object = Record<string,string>> {
  id: string;
  fields: readonly (BsFieldDefinition & { field: string })[];
  validate?: (fields: TFields) => Record<string, string>;
}

export function mergeDetailsFields<TEntity,TFields extends object>(
  source: TEntity,
  read: (source: TEntity) => TFields,
  write: (source: TEntity, fields: TFields) => TEntity,
  patch: Partial<TFields>,
): TEntity {
  return write(source, { ...read(source), ...patch } as TFields);
}

/** Validates every section; errors are field-keyed for individual BS controls. */
export function validateDetailsSections<TFields extends object = Record<string,string>>(
  sections: readonly DetailsSectionDefinition<TFields>[],
  fields: TFields,
): Record<string, string> {
  return bsValidateModel(fields, {
    fields: sections.flatMap(section => section.fields),
    validateForm: values => Object.assign({}, ...sections.map(section => section.validate?.(values))),
  }).errors;
}
