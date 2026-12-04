import { useEffect, useRef, useState, type ComponentType } from 'react';
import { BsButtonControl, BsDialogBox, revealSectionField, useBsMessages } from 'my-bs-controls';
import type { BsEnterpriseFilterGroup } from 'my-bs-controls/enterprise-grid';
import { GridQueryProvider } from '../../gridById/gridQuery.provider';
import { failureMessage } from '../../data/api/apiFailure';
import { buildCustomCriteria, validateMetadata } from './customSearchCriteria';
import type { CustomSearchDefinition, CustomSearchDraft, CustomSearchFormProps } from './customSearch.types';

interface Props {
  definition: CustomSearchDefinition;
  initialDraft: CustomSearchDraft;
  onApply: (draft: CustomSearchDraft, criteria: BsEnterpriseFilterGroup, signal: AbortSignal) => Promise<void>;
  onClose: () => void;
}

/** Generic dialog lifecycle; authored forms own their fields and layout only. */
export function CustomSearchFormHost({ definition, initialDraft, onApply, onClose }: Props) {
  const t = useBsMessages();
  const [draft, setDraft] = useState(() => ({ ...initialDraft }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [Form, setForm] = useState<ComponentType<CustomSearchFormProps> | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [resetVersion, setResetVersion] = useState(0);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const operation = useRef<AbortController | null>(null);
  const focusOrigin = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);

  useEffect(() => {
    const request = new AbortController();
    setError('');
    setForm(null);
    void Promise.all([definition.loadForm(), GridQueryProvider.chooserMetadata(definition.gridId, request.signal)])
      .then(([module, metadata]) => {
        if (request.signal.aborted) return;
        validateMetadata(definition, metadata);
        setForm(() => module.default);
      })
      .catch(issue => { if (!request.signal.aborted) setError(failureMessage(issue)); });
    return () => request.abort();
  }, [definition, retry]);

  useEffect(() => () => {
    operation.current?.abort();
    operation.current = null;
    if (focusOrigin.current?.isConnected) focusOrigin.current.focus();
  }, []);

  const close = () => {
    operation.current?.abort();
    onClose();
  };
  const submit = async () => {
    if (operation.current || !Form) return;
    setError('');
    // Some BS controls retain invalid display text without publishing it as a value.
    // Block submission instead of silently using the previously accepted value.
    const invalid = fieldsRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (invalid) {
      setError(t('CorrectSearchFields', 'Correct the highlighted search fields.'));
      if (await revealSectionField(invalid, () => Boolean(fieldsRef.current?.contains(invalid)))) invalid.focus();
      return;
    }
    let built: ReturnType<typeof buildCustomCriteria>;
    try {
      built = buildCustomCriteria(definition, draft);
    } catch (issue) {
      setError(failureMessage(issue));
      return;
    }
    setErrors(built.errors);
    if (!built.valid) {
      setError(Object.keys(built.errors).length ? t('CorrectSearchFields', 'Correct the highlighted search fields.') : t('EnterSearchCriteria', 'Enter at least one search criterion.'));
      const firstField = Object.keys(built.errors)[0];
      const fields: HTMLDivElement | null = fieldsRef.current;
      const wrapper = firstField && Array.from(fields?.querySelectorAll<HTMLElement>('[data-field]') ?? [])
        .find(field => field.dataset.field === firstField);
      const target = wrapper && wrapper.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea, button, [tabindex="0"]');
      if (target && await revealSectionField(target, () => Boolean(fieldsRef.current?.contains(target)))) target.focus();
      return;
    }
    const request = new AbortController();
    operation.current = request;
    setBusy(true);
    try {
      await onApply({ ...draft }, built.criteria, request.signal);
    } catch (issue) {
      if (!request.signal.aborted) setError(failureMessage(issue));
    } finally {
      if (operation.current === request) {
        operation.current = null;
        if (!request.signal.aborted) setBusy(false);
      }
    }
  };

  const footer = <>
    {!Form && error && <BsButtonControl variant="secondary" onClick={() => setRetry(value => value + 1)}>{t('Retry', 'Retry')}</BsButtonControl>}
    <BsButtonControl variant="secondary" disabled={busy || !Form} onClick={() => {
      setDraft({ ...(definition.contextAdapter?.initialDraft() ?? definition.initialValues) });
      setErrors({});
      setError('');
      setResetVersion(version => version + 1);
    }}>{t('Reset', 'Reset')}</BsButtonControl>
    <BsButtonControl variant="primary" disabled={!Form} loading={busy} onClick={() => void submit()}>{t('Search', 'Search')}</BsButtonControl>
    <BsButtonControl variant="secondary" onClick={close}>{t('Cancel', 'Cancel')}</BsButtonControl>
  </>;

  return (
    <BsDialogBox isOpen wide manageFocus panelClassName="app-custom-search-dialog" title={t(definition.titleKey, definition.title)} message="" buttonConfig={[]}
      footerContent={footer} onClose={close} onCancel={close} onConfirm={() => void submit()}>
      {error && <p role="alert">{error}</p>}
      {!Form && !error && <p role="status">{t('Loading', 'Loading…')}</p>}
      <div ref={fieldsRef} className="app-custom-search-fields">
        {Form && <Form key={resetVersion} value={draft} disabled={busy} errors={errors} onChange={next => {
          if (!operation.current) { setDraft(next); setErrors({}); setError(''); }
        }} />}
      </div>
    </BsDialogBox>
  );
}
