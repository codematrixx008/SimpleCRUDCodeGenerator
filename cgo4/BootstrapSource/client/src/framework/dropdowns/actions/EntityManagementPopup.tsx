import { useEffect, useId, useRef, useState, type ComponentType } from 'react';
import { BsButtonControl, BsFormProvider, BsPageRuntimeProvider, useBsEntityCreate, useBsEntityDetails, useBsMessages, useBsNotify, type BsEntityBinding, type BsEntitySaveResult } from 'my-bs-controls';
import type { BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';
import { confirmApp } from '../../feedback/appConfirmation';
import { failureMessage } from '../../data/api/apiFailure';
import { getCrudSaveFailure } from '../../data/api/crudSaveFailure';
import { useDataCapabilities } from '../../data/useDataCapabilities';
import type { FilterValue, OptionItem } from '../dropdownOptions/contracts';
import { GridLookupPopup } from './GridLookupPopup';
import type { OptionPopupProps } from './OptionActionHost';

/** Module-owned adapter: use the same detail form, form binding, CRUD mutations and grid metadata as the module. */
export interface EntityManagementDefinition<TEntity extends { id: number }, TValues extends object> {
  title: string;
  gridId: number;
  binding: BsEntityBinding<TEntity, TValues>;
  Form: ComponentType<{ lockParent?: boolean; disabled?: boolean }>;
  initial: (context: Readonly<Record<string, FilterValue>>) => TValues;
  load: (id: number, signal: AbortSignal) => Promise<TEntity>;
  create: (values: TValues) => Promise<TEntity>;
  update: (record: TEntity, original: TEntity) => Promise<TEntity>;
  remove: (id: number) => Promise<{ ok: boolean }>;
  toItem: (row: BsEnterpriseGridRow) => OptionItem | null;
  parent?: { field: string; column: string; value: number };
}

type EditorProps<TEntity extends { id: number }, TValues extends object> = {
  definition: EntityManagementDefinition<TEntity, TValues>;
  scope: string;
  context: OptionPopupProps['context'];
  onBack: () => void;
  onSaved: () => void;
  writable: boolean;
  isCurrent: () => boolean;
};

function EditorActions({ title, dirty, saving, writable, onSave, onCancel }: {
  title: string; dirty: boolean; saving: boolean; writable: boolean;
  onSave: () => Promise<boolean>; onCancel: () => void;
}) {
  const t = useBsMessages();
  const busy = useRef(false);
  return <div className="app-actions app-actions-end">
    <BsButtonControl type="button" variant="primary" disabled={!writable || saving} onClick={async () => {
      if (busy.current || saving || !writable) return;
      busy.current = true;
      try { await onSave(); } finally { busy.current = false; }
    }}>{t('Save', 'Save')}</BsButtonControl>
    <BsButtonControl type="button" variant="secondary" disabled={saving} onClick={async () => {
      if (busy.current || saving) return;
      busy.current = true;
      try { if (!dirty || await confirmApp(`Discard unsaved ${title} changes?`)) onCancel(); }
      finally { busy.current = false; }
    }}>{t('Cancel', 'Cancel')}</BsButtonControl>
  </div>;
}

function CreateEditor<TEntity extends { id: number }, TValues extends object>({ definition, scope, context, onBack, onSaved, writable, isCurrent }: EditorProps<TEntity, TValues>) {
  const t = useBsMessages();
  const notify = useBsNotify();
  const form = useBsEntityCreate<TValues, TEntity>({
    sessionKey: scope, initial: definition.initial(context), schema: definition.binding.sections.flatMap(section => section.fields),
    invalid: () => notify.error(t('CorrectHighlightedFields', 'Correct the highlighted fields.')),
    failed: error => notify.error(failureMessage(error)),
    commit: { kind: 'repository', create: async values => {
      if (!writable || !isCurrent() || definition.parent && (values as Record<string, unknown>)[definition.parent.field] !== definition.parent.value)
        return { ok: false, message: t('InvalidSelection', 'Invalid selection.') };
      try { return { ok: true, value: await definition.create(values) }; }
      catch (error) { return getCrudSaveFailure(error); }
    } },
  });
  const Form = definition.Form;
  return <><BsFormProvider form={form.validation} recordKey={scope} idPrefix={`${definition.binding.idPrefix}-manage`} fieldAdapters={definition.binding.fieldAdapters}>
    <Form lockParent={Boolean(definition.parent)} disabled={!writable || form.saving}/>
  </BsFormProvider>
    <EditorActions title={definition.title} dirty={form.isDirty} saving={form.saving} writable={writable}
      onSave={async () => { const saved = await form.save(); if (saved) { notify.success(t('SavedSuccessfully', 'Saved successfully')); onSaved(); } return saved; }}
      onCancel={() => { form.discard(); onBack(); }}/>
  </>;
}

function EditEditor<TEntity extends { id: number }, TValues extends object>({ definition, scope, record, onBack, onSaved, writable, isCurrent }: EditorProps<TEntity, TValues> & { record: TEntity }) {
  const t = useBsMessages();
  const notify = useBsNotify();
  const form = useBsEntityDetails<TEntity, TValues>({ ...definition.binding, record, recordId: String(record.id), scopeKey: scope,
    invalid: () => notify.error(t('CorrectHighlightedFields', 'Correct the highlighted fields.')),
    failed: error => notify.error(failureMessage(error)),
    persist: async next => {
      if (!writable || !isCurrent() || definition.parent && (definition.binding.getFields(next) as Record<string, unknown>)[definition.parent.field] !== definition.parent.value) {
        const message = t('InvalidSelection', 'Invalid selection.');
        notify.error(message);
        return { ok: false, message };
      }
      let result: BsEntitySaveResult<TEntity>;
      try { result = { ok: true, value: await definition.update(next, record) }; }
      catch (error) { result = getCrudSaveFailure(error); }
      if (!result.ok) notify.error(result.message ?? t('SaveFailed', 'Save failed.'));
      return result;
    },
  });
  const Form = definition.Form;
  return <><BsFormProvider form={form.validation} recordKey={scope} idPrefix={`${definition.binding.idPrefix}-manage`} fieldAdapters={definition.binding.fieldAdapters}>
    <Form lockParent={Boolean(definition.parent)} disabled={!writable || form.isSaving}/>
  </BsFormProvider>
    <EditorActions title={definition.title} dirty={form.isDirty} saving={form.isSaving} writable={writable && form.isDirty}
      onSave={async () => { const saved = await form.save(); if (saved) { notify.success(t('SavedSuccessfully', 'Saved successfully')); onSaved(); } return saved; }}
      onCancel={() => { form.discard(); onBack(); }}/>
  </>;
}

function LoadEditor<TEntity extends { id: number }, TValues extends object>({ id, ...props }: EditorProps<TEntity, TValues> & { id: number }) {
  const { definition } = props;
  const t = useBsMessages();
  const [record, setRecord] = useState<TEntity>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const load = useRef(definition.load);
  load.current = definition.load;
  useEffect(() => {
    const controller = new AbortController();
    setRecord(undefined); setError('');
    void load.current(id, controller.signal).then(value => {
      if (!controller.signal.aborted) setRecord(value);
    }).catch(issue => { if (!controller.signal.aborted) setError(failureMessage(issue)); });
    return () => controller.abort();
  }, [id, attempt]);
  if (record && definition.parent && (definition.binding.getFields(record) as Record<string, unknown>)[definition.parent.field] !== definition.parent.value)
    return <><p role="alert">{t('InvalidSelection', 'Invalid selection.')}</p><BsButtonControl onClick={props.onBack}>{t('Cancel', 'Cancel')}</BsButtonControl></>;
  if (record) return <EditEditor {...props} record={record}/>;
  return <>{error ? <p role="alert">{error} <BsButtonControl onClick={() => setAttempt(value => value + 1)}>{t('Retry', 'Retry')}</BsButtonControl></p> : <p role="status">{t('LoadingProgress', 'Loading…')}</p>}
    <BsButtonControl type="button" variant="secondary" onClick={props.onBack}>{t('Cancel', 'Cancel')}</BsButtonControl></>;
}

/** Management is an independent registered popup. The underlying grid remains read-only;
 * explicit footer commands use module-owned mutations, never a second CRUD engine. */
export function EntityManagementPopup<TEntity extends { id: number }, TValues extends object>({ definition, allowWrite = true, ...props }: OptionPopupProps & {
  definition: EntityManagementDefinition<TEntity, TValues>; allowWrite?: boolean;
}) {
  const t = useBsMessages();
  const capabilities = useDataCapabilities();
  const writable = capabilities.writable && allowWrite;
  const [editor, setEditor] = useState<'create' | number | null>(null);
  const [gridRevision, setGridRevision] = useState(0);
  const notify = useBsNotify();
  const [deleting, setDeleting] = useState(false);
  const busy = useRef(false);
  const changed = useRef(false);
  const scope = useId();
  const isCurrent = () => props.isCurrent?.() ?? true;
  const back = () => { setEditor(null); props.onBusyChange(false); };
  const saved = () => { changed.current = true; props.onDataChanged?.(); setGridRevision(value => value + 1); back(); };
  const open = (next: 'create' | number) => {
    if (!writable || !isCurrent() || busy.current) return;
    props.onBusyChange(true); setEditor(next);
  };
  const remove = async (id: number) => {
    if (!writable || !isCurrent() || busy.current) return;
    busy.current = true; setDeleting(true); props.onBusyChange(true);
    try {
      if (!await confirmApp(`Delete 1 ${definition.title} record(s)?`) || !isCurrent()) return;
      const result = await definition.remove(id);
      if (!result.ok) throw Error(t('DeleteFailed', 'Delete failed.'));
      notify.success(t('DeletedSuccessfully', 'Deleted successfully'));
      changed.current = true; props.onDataChanged?.(); setGridRevision(value => value + 1);
    } catch (error) { notify.error(failureMessage(error)); }
    finally { busy.current = false; setDeleting(false); props.onBusyChange(false); }
  };
  const editorProps = { definition, scope: `${scope}:${editor}:${gridRevision}`, context: props.context, onBack: back, onSaved: saved, writable, isCurrent };
  if (editor === 'create') return <BsPageRuntimeProvider><CreateEditor {...editorProps}/></BsPageRuntimeProvider>;
  if (typeof editor === 'number') return <BsPageRuntimeProvider><LoadEditor {...editorProps} id={editor}/></BsPageRuntimeProvider>;
  return <><GridLookupPopup {...props} key={gridRevision} gridId={definition.gridId} toItem={definition.toItem}
    fixedParent={definition.parent ? { column: definition.parent.column, value: definition.parent.value } : undefined}
    managementBusy={deleting} managementActions={item => <>
      <BsButtonControl type="button" variant="secondary" disabled={!writable || deleting} onClick={() => open('create')}>{t('Add', 'Add')}</BsButtonControl>
      <BsButtonControl type="button" variant="secondary" disabled={!writable || deleting || !item} onClick={() => item && open(Number(item.id))}>{t('Edit', 'Edit')}</BsButtonControl>
      <BsButtonControl type="button" variant="secondary" disabled={!writable || deleting || !item} onClick={() => item && void remove(Number(item.id))}>{t('Delete', 'Delete')}</BsButtonControl>
    </>}
    onComplete={result => { if (!busy.current) props.onComplete(result.status === 'selected' ? { status: 'selected', item: result.item, dataChanged: changed.current } : { status: 'cancelled', dataChanged: changed.current }); }}/>
  </>;
}
