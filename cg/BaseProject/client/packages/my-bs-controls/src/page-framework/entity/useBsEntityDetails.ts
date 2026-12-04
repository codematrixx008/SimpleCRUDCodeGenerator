import type { BsIssue } from '../../validation/core/validation.types';
import { useRef } from 'react';
import { useBsEntityFormSession, type EntityFieldDefinition } from './useBsEntityFormSession';
import { mergeDetailsFields, validateDetailsSections } from './BsDetailsModel';

/** Generic entity details editing: one nested model, all sections, one persistence boundary. */
export interface DetailsSection<TFields extends object = Record<string,string>> {
  id: string;
  fields: readonly EntityFieldDefinition[];
  validate?: (fields: TFields) => Record<string, string>;
}
export interface DetailsSaveContext {
  recordKey: string;
  expectedVersion?: string;
}
export type DetailsSaveResult<TEntity = unknown> = void | boolean | { ok: boolean; revision?: string; value?: TEntity; errors?: Record<string, string>; issues?: readonly BsIssue[] };

export interface EntityDetailsOptions<TEntity extends object, TFields extends object = Record<string,string>> {
  record?: TEntity;
  /** Use a domain key such as departmentId; id remains the legacy default. */
  getRecordId?: (record: TEntity) => string | number;
  recordId: string;
  scopeKey?: string;
  submitUnchanged?: boolean;
  sections: readonly DetailsSection<TFields>[];
  /** Project any domain record's nested form object into the generic editing lifecycle. */
  getFields: (record: TEntity) => TFields;
  /** Immutable replacement of the nested form object; preserves other record collections. */
  withFields: (record: TEntity, fields: TFields) => TEntity;
  /** Exactly one commit of the assembled entity on Save. Not called for invalid fields. */
  persist: (record: TEntity, context: DetailsSaveContext) => Promise<DetailsSaveResult<TEntity>> | DetailsSaveResult<TEntity>;
  invalid?: (errors: Record<string, string>) => void;
  failed?: (error: unknown) => void;
}

/**
 * Sections are purely draft editors. All section validators run on parent Save; the
 * caller's repository adapter owns the one network/local transaction. No section API.
 */
export function useBsEntityDetails<TEntity extends object, TFields extends object = Record<string,string>>(
  options: EntityDetailsOptions<TEntity, TFields>,
) {
  const latest = useRef(options);
  latest.current = options;
  const schema = options.sections.flatMap(section => section.fields);
  const validate = (fields: TFields) =>
    validateDetailsSections(latest.current.sections, fields);
  const entityKey = (entity: TEntity) => {
    const key = options.getRecordId?.(entity) ?? (entity as { id?: string | number }).id;
    if (key === undefined || key === null) throw new Error('Managed Detail requires id or binding.getRecordId.');
    return String(key);
  };
  const form = useBsEntityFormSession<TFields>({
    recordKey: options.record ? entityKey(options.record) : options.recordId,
    scopeKey: options.scopeKey,
    values: options.record ? options.getFields(options.record) : ({} as TFields),
    schema,
    validate: options.sections.some(section => section.validate) ? validate : undefined,
    revision: (options.record as { recordVersion?: string } | undefined)?.recordVersion,
    commit: async (patch, context) => {
      const current = latest.current.record;
      if (!current || entityKey(current) !== context.recordKey)
        throw new Error('Entity changed during save; draft was preserved.');
      if (!latest.current.submitUnchanged && !Object.entries(patch).some(([name, value]) =>
        !Object.is((latest.current.getFields(current) as Record<string,unknown>)[name], value))) return true;
      const next = mergeDetailsFields(current,
        latest.current.getFields, latest.current.withFields, patch);
      const result = await latest.current.persist(next, context);
      return result && typeof result === 'object'
        ? { ...result, values: result.value ? latest.current.getFields(result.value) : undefined }
        : result;
    },
    invalid: () => latest.current.invalid?.(form.validation.result.errors),
    failed: error => latest.current.failed?.(error),
  });
  const model = options.record ? options.withFields(options.record, form.values) : undefined;
  return {
    model,
    values: form.values,
    validation: form.validation,
    errors: form.errors,
    allErrors: form.allErrors,
    patch: form.patch,
    setField: form.setValue,
    setValues: form.setValues,
    blurField: form.blur,
    save: form.save,
    discard: form.discard,
    get isDirty() { return form.isDirty; },
    isSaving: form.saving,
    canSave: Boolean(options.record && form.canSave),
  };
}
