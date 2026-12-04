import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Save } from 'lucide-react';
import {
  BsFormProvider,
  useBsForm,
  BsInputControl,
  BsModuleDetailPage,
  BsFieldScope,
  BsSectionForm,
  BsPageColumns,
  BsPageColumn,
  useBsPageActions,
  useBsPageContext,
  useBsPendingPage,
} from 'my-bs-controls';
import type { GenericRecord, StoreState } from '../../../data/appData.types';
import { useAppData, useAppRepository } from '../../../data/FrameworkDataProvider';
import { useAppServices } from '../../../runtime/FrameworkServicesProvider';
import { useDataCapabilities } from '../../../data/useDataCapabilities';

export interface DetailField {
  key: string;
  label: string;
  required?: boolean;
}
export interface DetailSection {
  id: string;
  title: string;
  fields: readonly DetailField[];
}
/** Optional module provider hook for local main-entity saves; server legacy commit stays intact. */
export type CollectionLocalSave = (args: {
  original: GenericRecord;
  next: GenericRecord;
  getStore: () => StoreState;
  setStore: Dispatch<SetStateAction<StoreState>>;
}) => Promise<void>;

/** One entity JSON and ONE persistence call. Each BsSectionForm updates this immutable draft. */
export function CollectionEntityFormPage({
  collection,
  sections,
  localSave,
}: {
  collection: string;
  sections: readonly DetailSection[];
  localSave?: CollectionLocalSave;
}) {
  const page = useBsPageContext();
  const [store, setStore] = useAppData();
  const repository = useAppRepository();
  const services = useAppServices();
  const capabilities = useDataCapabilities();
  const record = store.modules[collection]?.find((item) => item.id === page.recordId);
  const recordKey = `${collection}:${page.recordId ?? ''}`;
  const [session, setSession] = useState<{
    key: string;
    original: GenericRecord;
    draft: GenericRecord;
    loaded: boolean;
  }>(() => ({
    key: recordKey,
    original: { ...(record ?? { id: page.recordId ?? '' }) },
    draft: { ...(record ?? { id: page.recordId ?? '' }) },
    loaded: Boolean(record),
  }));
  const sessionRef = useRef(session);
  sessionRef.current = session;
  // Rebind on identity change, or the first actual load. Later re-fetches must NOT erase edits.
  useEffect(() => {
    if (session.key === recordKey && (session.loaded || !record)) return;
    setSession({
      key: recordKey,
      original: { ...(record ?? { id: page.recordId ?? '' }) },
      draft: { ...(record ?? { id: page.recordId ?? '' }) },
      loaded: Boolean(record),
    });
    validation.reset();
  }, [recordKey, record, session.key, session.loaded]);
  const active = session.key === recordKey;
  const original = active ? session.original : (record ?? { id: page.recordId ?? '' });
  const draft = active ? session.draft : (record ?? { id: page.recordId ?? '' });
  const dirty = active && JSON.stringify(draft) !== JSON.stringify(original);
  const update = (key: string, value: string) => {
    const next = { ...sessionRef.current, draft: { ...sessionRef.current.draft, [key]: value } };
    sessionRef.current = next;
    setSession(next);
    validation.change(key);
  };
  const validation = useBsForm({
    values: draft,
    getValues: () => sessionRef.current.draft,
    recordKey,
    fields: sections.flatMap((section) =>
      section.fields.map((field) => ({
        fieldName: field.key,
        label: field.label,
        required: field.required,
      })),
    ),
    onFieldChange: update,
    onValidSubmit: async (snapshot) => {
      if (!dirty) return true;
      if (!capabilities.writable) {
        services.notify.warning('This data source is read-only.');
        return false;
      }
      if (!page.recordId) return false;
      try {
        const next: GenericRecord = { ...snapshot, id: page.recordId };
        const change = (before: typeof store) => ({
          ...before,
          modules: {
            ...before.modules,
            [collection]: (before.modules[collection] ?? []).map((row) =>
              row.id === next.id ? next : row,
            ),
          },
        });
        if (!store.modules[collection]?.some((row) => row.id === page.recordId))
          throw new Error('Record no longer exists.');
        let succeeded = true;
        if (repository) succeeded = await repository.commitState(change);
        else if (localSave) await localSave({ original, next, getStore: () => store, setStore });
        else setStore(change);
        if (!succeeded) return false;
        if (sessionRef.current.key !== recordKey) return false;
        const pending = Object.fromEntries(
          Object.entries(sessionRef.current.draft).filter(
            ([key, value]) => !Object.is(snapshot[key], value),
          ),
        );
        const accepted = {
          key: recordKey,
          original: next,
          draft: { ...next, ...pending },
          loaded: true,
        };
        sessionRef.current = accepted;
        setSession(accepted);
        validation.reset();
        services.notify.success(`${collection} details saved.`);
        return !Object.keys(pending).length;
      } catch (error) {
        services.notify.error(`Unable to save details: ${String(error)}`);
        return false;
      }
    },
  });
  const errors = validation.errors,
    saving = validation.submitting;
  const save = () => validation.submit().then((result) => result.ok);
  const discard = () => {
    setSession((prev) => ({ ...prev, draft: { ...prev.original } }));
    validation.reset();
    return true;
  };
  useBsPendingPage(page.scopeKey, { isDirty: () => dirty, save, discard });
  useBsPageActions([
    {
      id: 'save',
      label: 'Save Details',
      icon: Save,
      quickOrder: 0,
      disabled: !dirty || saving || !capabilities.writable,
      onClick: () => {
        void save();
      },
    },
  ]);
  if (!record)
    return <div className="detail-card">Select an available {collection} record in List.</div>;
  return (
    <BsFormProvider form={validation} recordKey={recordKey}>
      <BsModuleDetailPage
        headings={[
          {
            tab: collection,
            value: String(record.householdName ?? record.policyNumber ?? page.pageLabel),
          },
        ]}
      >
        <div className="detail-card bs-entity-master-form">
          <BsPageColumns layout="grid">
            {sections.map((section) => (
              <BsPageColumn key={section.id} xl={6}>
                <BsSectionForm
                  key={section.id}
                  title={section.title}
                  sectionId={`${collection.replaceAll(' ', '-').toLowerCase()}-${section.id}`}
                  bodyClassName="app-section-fields"
                  collapsible
                  defaultOpen
                  status={
                    section.fields.some((field) => errors[field.key])
                      ? { kind: 'invalid' }
                      : undefined
                  }
                >
                  <BsFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
                    {section.fields.map((field) => (
                      <BsInputControl
                        key={field.key}
                        controlType="TXT"
                        fieldName={field.key}
                        label={field.label}
                        required={field.required}
                        clearable
                        disabled={!capabilities.writable || saving}
                      />
                    ))}
                  </BsFieldScope>
                </BsSectionForm>
              </BsPageColumn>
            ))}
          </BsPageColumns>
        </div>
      </BsModuleDetailPage>
    </BsFormProvider>
  );
}
