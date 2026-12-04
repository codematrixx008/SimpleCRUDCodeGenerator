import { confirmApp, informApp } from '../../../framework/feedback/appConfirmation';
import { RelatedSectionDialog, type RelatedEditorOptions } from '../../../framework/sections/RelatedSectionDialog';
import type { BsSectionShellProps } from 'my-bs-controls';
import { useBsMessages } from 'my-bs-controls';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { BsSectionGrid, useBsPageContext, useBsPendingPage } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useOwnerSectionGrid } from '../../../framework/gridById/useOwnerSectionGrid';
import { useDeleteAddressMutation } from '../data/address.queries';
import { EntityTypeService } from '../../../framework/entities/entityType.service';
import { AddressService } from '../data/address.service';
import { emptyAddress } from '../model/AddressModel';
import type { AddressEntity, AddressFormValues } from '../model/AddressModel';
import { SectionInlineFormWrapper } from '../../../framework/sections/SectionInlineFormWrapper';
import type {
  SectionCrudEditorMode,
  SectionCrudFormState,
  SectionCrudSource,
} from '../../../framework/sections/sectionCrudForm.types';
import {
  AddressSectionCrudForm,
  type AddressSectionCrudFormProps,
} from '../form/AddressSectionCrudForm';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import './PostalAddressesSection.css';

interface AddressRow extends AddressEntity {
  id: string;
  [key: string]: unknown;
}
type AddressSession = { key: number; source: SectionCrudSource<AddressFormValues> };
const cleanStatus: SectionCrudFormState = {
  isDirty: false,
  isLoading: false,
  isSaving: false,
  hasError: false,
};

/** A reusable Address GridId host. All Address Add/Edit CRUD belongs to its independent form. */
export interface PostalAddressesSectionProps extends Pick<BsSectionShellProps, 'appSectionId' | 'layoutId'> {
  entityTypeCode: string;
  entityId: string;
  ownerName?: string;
  editorMode?: SectionCrudEditorMode;
  /** Placement policy supplied by the reviewed metadata generator. Legacy defaults remain unchanged. */
  relatedEditorOptions?: RelatedEditorOptions;
  /** Developer-authored TSX form, imported at build time; uses the same independent CRUD contract. */
  FormComponent?: ComponentType<AddressSectionCrudFormProps>;
}

export function PostalAddressesSection({
  entityTypeCode,
  entityId,
  ownerName,
  appSectionId,
  layoutId,
  editorMode = 'popup',
  relatedEditorOptions,
  FormComponent = AddressSectionCrudForm,
}: PostalAddressesSectionProps) {
  const uiText = useBsMessages();
  const [typeInfo, setTypeInfo] = useState<{ id: number; name: string } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setTypeInfo(null);
    setError('');
    void EntityTypeService.requireByCode(entityTypeCode, controller.signal)
      .then((type) => {
        if (!controller.signal.aborted)
          setTypeInfo({ id: type.entityTypeId, name: type.entityTypeName });
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(String(cause));
      });
    return () => controller.abort();
  }, [entityTypeCode]);
  if (typeInfo === null)
    return (
      <section
        data-app-section-id={appSectionId}
        data-app-layout-id={layoutId}
        aria-label={uiText('PostalAddresses', 'Postal Addresses')}
      >
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p role="status">{uiText('LoadingPostalAddresses', 'Loading Postal Addresses...')}</p>
        )}
      </section>
    );
  return (
    <OwnerAddressesGrid
      key={`${typeInfo.id}:${entityId}`}
      entityTypeId={typeInfo.id}
      entityId={entityId}
      ownerTypeName={typeInfo.name}
      ownerName={ownerName}
      editorMode={editorMode}
      relatedEditorOptions={relatedEditorOptions}
      FormComponent={FormComponent}
      appSectionId={appSectionId}
      layoutId={layoutId}
    />
  );
}

function OwnerAddressesGrid({
  entityTypeId,
  entityId,
  ownerTypeName,
  ownerName,
  editorMode,
  relatedEditorOptions,
  FormComponent,
  appSectionId,
  layoutId,
}: Pick<BsSectionShellProps, 'appSectionId' | 'layoutId'> & {
  entityTypeId: number;
  entityId: string;
  ownerTypeName: string;
  ownerName?: string;
  editorMode: SectionCrudEditorMode;
  relatedEditorOptions?: PostalAddressesSectionProps['relatedEditorOptions'];
  FormComponent: ComponentType<AddressSectionCrudFormProps>;
}) {
  const uiText = useBsMessages();
  const page = useBsPageContext();
  const allowAdd = relatedEditorOptions?.allowAdd !== false;
  const allowEdit = relatedEditorOptions?.allowEdit !== false;
  const allowDelete = relatedEditorOptions?.allowDelete !== false;
  const initialEditorClosed = editorMode === 'popup' || !allowAdd;
  const sequenceRef = useRef(0);
  const addSession = (): AddressSession => ({
    key: ++sequenceRef.current,
    source: { kind: 'values', mode: 'add', values: emptyAddress(String(entityTypeId), entityId) },
  });
  const [session, setSession] = useState<AddressSession | null>(() =>
    initialEditorClosed ? null : addSession(),
  );
  const [activeEditId, setActiveEditId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [formStatus, setFormStatus] = useState<SectionCrudFormState>(cleanStatus);
  const [deleting, setDeleting] = useState(false);
  const deleteBusyRef = useRef(false);
  const statusRef = useRef<SectionCrudFormState>({ ...cleanStatus });
  const triggerRef = useRef<HTMLElement | null>(null);
  const transitionBusyRef = useRef(false);
  const [remove] = useDeleteAddressMutation();
  const toolbarActionIds = useSectionToolbarActionIds('postal-addresses');
  const adapter = useOwnerSectionGrid<AddressRow>(
    APPLICATION_GRID_IDS.ownerAddresses,
    { entityTypeId, entityId },
    'Postal Addresses',
    toolbarActionIds,
  );

  const handleStateChange = useCallback((state: SectionCrudFormState) => {
    statusRef.current = state;
    setFormStatus((previous) =>
      Object.keys(state).every(
        (key) =>
          previous[key as keyof SectionCrudFormState] === state[key as keyof SectionCrudFormState],
      )
        ? previous
        : state,
    );
  }, []);
  const isBusy = () => statusRef.current.isSaving || deleteBusyRef.current;
  const allowReplace = async () => {
    if (isBusy()) return false;
    return !statusRef.current.isDirty || await confirmApp('Discard unsaved Address changes?');
  };
  // Serialize transitions across async confirmation and owner mutations.
  const withTransition = async (action: () => Promise<void>) => {
    if (isBusy() || transitionBusyRef.current) return;
    transitionBusyRef.current = true;
    try {
      await action();
    } finally {
      transitionBusyRef.current = false;
    }
  };
  const freshSession = (next: AddressSession | null) => {
    statusRef.current = { ...cleanStatus };
    setFormStatus({ ...cleanStatus });
    setSession(next);
  };
  const rememberTrigger = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement)
      triggerRef.current = document.activeElement;
  };
  const restoreFocus = () => {
    if (editorMode === 'popup') requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const openAdd = () => withTransition(async () => {
    if (!allowAdd || !await allowReplace()) return;
    rememberTrigger();
    freshSession(addSession());
    setActiveEditId(null);
    setError('');
    adapter.clearSelection();
  });
  const openEdit = (id: string) => withTransition(async () => {
    if (!allowEdit || !id || !await allowReplace()) return;
    rememberTrigger();
    freshSession({ key: ++sequenceRef.current, source: { kind: 'id', id } });
    setActiveEditId(id);
    setError('');
    adapter.selectRow(id); // visual selection only; active edit identity is separate
  });
  const resetEditor = () => {
    freshSession(initialEditorClosed ? null : addSession());
    setActiveEditId(null);
    adapter.clearSelection();
    restoreFocus();
  };
  const handleSaved: NonNullable<AddressSectionCrudFormProps['onSaved']> = () => {
    setError('');
    try {
      adapter.clearSelection();
      adapter.refresh();
    } catch (cause) {
      setError(`Address was saved; grid refresh failed: ${String(cause)}`);
    }
    resetEditor();
  };
  const handleCancelled = () => {
    resetEditor();
    setError('');
  };
  const requestExternalClose = () => withTransition(async () => {
    if (!await allowReplace()) return;
    handleCancelled();
  });
  const deleteRows = (ids: string[]) => withTransition(async () => {
    if (!allowDelete || !ids.length || isBusy()) return;
    if (activeEditId && ids.includes(activeEditId) && !await allowReplace()) return;
    if (!await confirmApp(`Delete ${ids.length} selected Address record(s)?`)) return;
    deleteBusyRef.current = true;
    setDeleting(true);
    let removed = 0;
    try {
      const records = await Promise.all(ids.map((id) => AddressService.get(Number(id))));
      if (!records.every((row) => row.entityTypeId === entityTypeId && row.entityId === entityId))
        throw Error('Selected records are outside the current owner');
      for (const id of ids) {
        await remove({ id: Number(id), employeeOwner: entityId }).unwrap();
        removed++;
      }
      if (activeEditId && ids.includes(activeEditId)) resetEditor();
      adapter.clearSelection();
      setError('');
    } catch (cause) {
      setError(
        `${removed ? `${removed} Address record(s) deleted. ` : ''}Delete failed: ${String(cause)}`,
      );
    } finally {
      try {
        adapter.refresh();
      } catch (cause) {
        setError(`Grid refresh failed: ${String(cause)}`);
      }
      deleteBusyRef.current = false;
      setDeleting(false);
    }
  });

  // Overlay only; the Employee page's primary Save must not save this child draft.
  useBsPendingPage(
    page.scopeKey,
    {
      isDirty: () => statusRef.current.isDirty || statusRef.current.isSaving,
      save: () => {
        informApp('Save or Update the Address in its editor before leaving this page.');
        return false;
      },
      discard: () => !statusRef.current.isSaving,
    },
    true,
  );
  useEffect(() => {
    const preventUnload = (event: BeforeUnloadEvent) => {
      if (statusRef.current.isDirty || statusRef.current.isSaving) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', preventUnload);
    return () => window.removeEventListener('beforeunload', preventUnload);
  }, []);

  const formNode = session ? (
    <FormComponent
      key={session.key}
      source={session.source}
      owner={{ entityTypeId, entityId, ownerTypeName, displayName: ownerName }}
      onSaved={handleSaved}
      onCancelled={handleCancelled}
      onStateChange={handleStateChange}
    />
  ) : null;

  const inlineForm = <div className="bs-address-inline-editor">{formNode}</div>;
  const sectionGrid = (
    <BsSectionGrid<AddressRow, AddressFormValues>
      key={`${entityTypeId}:${entityId}`}
      title={uiText('PostalAddresses', 'Postal Addresses')}
      sectionId="postal-addresses"
      appSectionId={appSectionId}
      layoutId={layoutId}
      rows={[]}
      readOnly={deleting || formStatus.isSaving}
      actions={{
        add: allowAdd ? openAdd : undefined,
        edit: allowEdit ? openEdit : undefined,
        delete: allowDelete ? (ids) => deleteRows(ids) : undefined,
      }}
      actionPermissions={{ add: allowAdd, edit: allowEdit, delete: allowDelete }}
      renderToolbar={adapter.renderToolbar}
      renderGrid={(view) => (
        <>
          {editorMode === 'inline' && inlineForm}
          {adapter.renderGrid(view)}
        </>
      )}
      clearSelection={adapter.clearSelection}
    />
  );

  return (
    <>
      {editorMode === 'inline-outside' ? (
        <SectionInlineFormWrapper>
          {inlineForm}
          {sectionGrid}
        </SectionInlineFormWrapper>
      ) : (
        sectionGrid
      )}
      {error && (
        <p className="bs-address-error" role="alert">
          {error}
        </p>
      )}
      {editorMode === 'popup' && session && (
        <RelatedSectionDialog
          title={uiText('PostalAddressEditor', 'Postal Address editor')}
          options={relatedEditorOptions}
          saving={formStatus.isSaving || deleting}
          onClose={requestExternalClose}>
          {formNode}
        </RelatedSectionDialog>
      )}
    </>
  );
}
