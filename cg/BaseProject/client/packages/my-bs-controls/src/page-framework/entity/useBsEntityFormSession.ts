import { useBsRetainedDraftStore, useBsOptionalPageContext } from '../runtime/BsPageRuntime';
import { useRef, useState } from 'react';
import { useBsForm } from '../../validation/hooks/useBsForm';
import type { BsFieldDefinition, BsIssue } from '../../validation/core/validation.types';

export interface EntityFieldDefinition extends BsFieldDefinition { field: string }
export interface BsFormCommitResult<TValues> {
  ok: boolean;
  revision?: string;
  values?: TValues;
  errors?: Record<string, string>;
  issues?: readonly BsIssue[];
}
interface Options<TValues extends object> {
  recordKey: string;
  /** Isolates the same record ID in different providers/root contexts. */
  scopeKey?: string;
  values: TValues;
  schema: readonly EntityFieldDefinition[];
  validate?: (values: TValues) => Record<string, string>;
  revision?: string;
  commit: (patch: Partial<TValues>, context: { recordKey: string; expectedVersion?: string; values: TValues }) =>
    void | boolean | BsFormCommitResult<TValues> | Promise<void | boolean | BsFormCommitResult<TValues>>;
  invalid: (count: number) => void;
  failed?: (error: unknown) => void;
}
interface Baseline<TValues> {
  values: TValues;
  revision?: string;
  input: TValues;
  inputRevision?: string;
}
const sameValues = (left: object, right: object) => {
  const a = left as Record<string, unknown>, b = right as Record<string, unknown>;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(key => Object.is(a[key], b[key]));
};
const sameField = (original: unknown, value: unknown) =>
  Object.is(original === undefined && value === '' ? '' : original, value);

/** One typed patch session. Dirty edits keep the baseline/revision they started from. */
export function useBsEntityFormSession<TValues extends object = Record<string, string>>(options: Options<TValues>) {
  const latest = useRef(options); latest.current = options;
  const retained = useBsRetainedDraftStore();
  const pageScope = useBsOptionalPageContext()?.scopeKey ?? options.scopeKey ?? options.recordKey;
  const initialKey = options.scopeKey ?? options.recordKey;
  const saved = retained?.get(initialKey);
  const [drafts, setDrafts] = useState<Record<string, Partial<TValues>>>(() => saved ? { [initialKey]: saved.patch as Partial<TValues> } : {});
  const draftsRef = useRef(drafts);
  const baselines = useRef<Record<string, Baseline<TValues>>>(saved ? { [initialKey]: saved.baseline as Baseline<TValues> } : {});

  const keyFor = (source: Options<TValues>) => source.scopeKey ?? source.recordKey;
  const key = keyFor(options);
  const validation = useBsForm<TValues>({
    values: options.values, recordKey: key, fields: options.schema,
    getValues: () => {
      const source = latest.current;
      return { ...baselineFor(source).values, ...draftsRef.current[keyFor(source)] } as TValues;
    },
    onFieldChange: (name, value) => setValue(name, value),
    validateForm: options.validate,
    onInvalidSubmit: result => latest.current.invalid(Object.keys(result.errors).length),
    onSubmitError: error => latest.current.failed?.(error),
  });
  const write = (next: typeof drafts) => {
    for (const identity of new Set([...Object.keys(draftsRef.current), ...Object.keys(next)])) {
      const baseline = baselines.current[identity], patch = next[identity];
      if (!patch || !Object.keys(patch).length || !baseline) retained?.delete(identity);
      else retained?.set(identity, { pageScope, patch, baseline, saving: retained?.get(identity)?.saving ?? false,
        dirty: Object.entries(patch).some(([name,value]) => !sameField((baseline.values as Record<string,unknown>)[name],value)) });
    }
    draftsRef.current = next; setDrafts(next);
  };
  const baselineFor = (source: Options<TValues>) => {
    const identity = keyFor(source);
    let baseline = baselines.current[identity];
    if (!baseline || (!validation.submitting && !Object.keys(draftsRef.current[identity] ?? {}).length &&
      (!sameValues(baseline.input, source.values) || baseline.inputRevision !== source.revision))) {
      baseline = { values: { ...source.values }, revision: source.revision,
        input: { ...source.values }, inputRevision: source.revision };
      baselines.current[identity] = baseline;
    } else if (!validation.submitting && baseline.inputRevision !== source.revision && sameValues(baseline.values, source.values)) {
      // An independently saved child can advance the parent revision without changing
      // any projected form value. Rebase only after proving every form value is equal.
      baseline.revision = source.revision;
      baseline.inputRevision = source.revision;
      baseline.input = { ...source.values };
    }
    return baseline;
  };
  const baseline = baselineFor(options);

  const patch = drafts[key] ?? {};
  const current = { ...baseline.values, ...patch } as TValues;
  const allErrors = validation.allErrors;
  const errors = validation.errors;
  const hasLiveChanges = () => {
    const source = latest.current;
    const original = baselineFor(source).values as Record<string, unknown>;
    return validation.submitting || Object.entries(draftsRef.current[keyFor(source)] ?? {})
      .some(([name, value]) => !sameField(original[name], value));
  };
  const setValues = (update: (current: TValues) => Partial<TValues>) => {
    const source = latest.current;
    if (keyFor(source) !== key) return;
    const original = baselineFor(source);
    const old = draftsRef.current;
    const previous = { ...original.values, ...old[key] } as TValues;
    const next = update(previous);
    const changed = Object.keys(next).filter(name =>
      !Object.is(next[name as keyof TValues], previous[name as keyof TValues]));
    if (!changed.length) return;
    for (const name of changed) {
      if (!source.schema.some(field => field.field === name)) throw new Error(`Unknown form field: ${name}`);
    }
    write({ ...old, [key]: { ...old[key], ...next } });
    for (const name of changed) validation.change(name);
  };
  const setValue = <K extends keyof TValues & string>(name: K, value: TValues[K]) => {
    const source = latest.current;
    if (!source.schema.some(field => field.field === name)) throw new Error(`Unknown form field: ${name}`);
    baselineFor(source);
    const identity = keyFor(source), old = draftsRef.current;
    write({ ...old, [identity]: { ...old[identity], [name]: value } });
    validation.change(name);
  };
  const discard = () => {
    if (validation.submitting) return false;
    const identity = keyFor(latest.current);
    const next = { ...draftsRef.current }; delete next[identity]; delete baselines.current[identity]; write(next);
    validation.reset();
    return true;
  };
  const save = (): Promise<boolean> => {
    if (validation.submitting) return validation.submit().then(result => result.ok);
    const source = latest.current, identity = keyFor(source);
    const original = baselineFor(source);
    const submitted = { ...draftsRef.current[identity] };
    const nextValues = { ...original.values, ...submitted } as TValues;
    const retainedEntry = retained?.get(identity);
    if (retainedEntry) retainedEntry.saving = true;
    return validation.submit({ values: nextValues, onValidSubmit: async () => {
      const result = await source.commit(submitted, { recordKey: source.recordKey, expectedVersion: original.revision, values: nextValues });
      if (result === false || (result && typeof result === 'object' && !result.ok)) {
        if (result && typeof result === 'object' && keyFor(latest.current) === identity)
          validation.setExternalErrors(result.issues?.length ? result.issues : result.errors ?? {});
        return false;
      }
      const accepted = result && typeof result === 'object' ? result : undefined;
      const live = latest.current;
      baselines.current[identity] = {
        values: accepted?.values ?? nextValues, revision: accepted?.revision ?? original.revision,
        input: { ...(keyFor(live) === identity ? live.values : source.values) },
        inputRevision: keyFor(live) === identity ? live.revision : source.revision,
      };
      // Retain edits made after the captured submission and unrelated child data.
      const remaining = { ...draftsRef.current[identity] } as Record<string, unknown>;
      for (const [name, value] of Object.entries(submitted))
        if (Object.is(remaining[name], value)) delete remaining[name];
      const next = { ...draftsRef.current };
      if (Object.keys(remaining).length) next[identity] = remaining as Partial<TValues>;
      else delete next[identity];
      write(next);
      if (keyFor(live) === identity) validation.reset();
      return !Object.keys(remaining).length;
    }}).then(result => result.ok).finally(() => { const entry=retained?.get(identity); if(entry) entry.saving=false; });
  };
  return { values: current, errors, allErrors, patch, get isDirty() { return hasLiveChanges(); },
    validation, saving: validation.submitting, canSave: !validation.submitting && !Object.keys(allErrors).length, setValue, setValues,
    blur: (name: string) => validation.blur(name), save, discard,
    reset: () => { if (validation.submitting) return false; write({}); baselines.current = {}; validation.reset(); return true; } };
}
