import { useOperationFeedback } from '../feedback/useOperationFeedback';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiRequestError } from '../data/api/crudApi';
import type { OwnedSectionOwner } from './ownedSection.types';
import type { SectionCrudFormProps } from './sectionCrudForm.types';

export interface OwnedRecordEditorProps<Values, Entity> extends SectionCrudFormProps<Values, Entity> {
  owner: OwnedSectionOwner;
}

export function useOwnedRecordEditor<Values extends object, Entity>(
  { owner, source, onStateChange, onSaved }: OwnedRecordEditorProps<Values, Entity>,
  get: (owner: OwnedSectionOwner, id: string, signal: AbortSignal) => Promise<Entity>,
  toValues: (record: Entity) => Values,
  externalDirty = false,
) {
  const id = source.kind === 'id' || source.mode === 'edit' ? source.id : undefined;
  const [values, setValues] = useState<Values | null>(source.kind === 'values' && source.mode === 'add' ? source.values : null);
  const [record, setRecord] = useState<Entity | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [attempt, setAttempt] = useState(0);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const feedback = useOperationFeedback();

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setLoading(true);
    setMessage('');
    void get(owner, id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setRecord(result);
      setValues(toValues(result));
    }).catch(error => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : String(error));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [id, owner, get, toValues, attempt]);

  const initial = record ? toValues(record) : source.kind === 'values' ? source.values : null;
  const changed = externalDirty || Boolean(initial && values && Object.keys(initial).some(field => {
    const key = field as keyof Values;
    return !Object.is(initial[key], values[key]);
  }));
  const hasError = Boolean(message || Object.values(errors).some(Boolean));
  useLayoutEffect(() => {
    onStateChange?.({ isDirty: changed, isSaving: saving, isLoading: loading, hasError });
  }, [changed, saving, loading, hasError, onStateChange]);

  function setField<Key extends keyof Values>(key: Key, value: Values[Key]) {
    setValues(current => current ? { ...current, [key]: value } : current);
    setErrors(current => {
      const next = { ...current };
      delete next[String(key)];
      return next;
    });
  }

  async function submit(
    issues: Readonly<Record<string, string>>,
    persist: () => Promise<Entity>,
    key: (saved: Entity) => string,
    onServerErrors?: (errors: Record<string, string>) => void,
  ) {
    if (busy.current || !owner.canWrite) return;
    setErrors(issues);
    setMessage('');
    if (Object.keys(issues).length) { feedback.invalid(); return; }
    busy.current = true;
    setSaving(true);
    try {
      const result = await persist();
      try {
        onSaved?.({ operation: id ? 'updated' : 'created', id: key(result), record: result });
        feedback.success();
      } catch (error) {
        const text = 'Record saved; refresh the grid to see the committed result.';
        setMessage(text);
        feedback.notify.warning(text);
      }
    } catch (error) {
      feedback.failed(error);
      if (error instanceof ApiRequestError && error.errors) {
        setErrors(error.errors);
        onServerErrors?.(error.errors);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return { id, values, record, loading, retry: () => setAttempt(value => value + 1), message, errors, saving,
    setField, submit };
}
