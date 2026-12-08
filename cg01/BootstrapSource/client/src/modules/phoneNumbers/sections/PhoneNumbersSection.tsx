import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { confirmApp, informApp } from '../../../framework/feedback/appConfirmation';
import { BsDialogBox } from 'my-bs-controls';
import type { BsSectionShellProps } from 'my-bs-controls';
import { useBsMessages } from 'my-bs-controls';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { BsSectionGrid, useBsPageContext, useBsPendingPage } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useOwnerSectionGrid } from '../../../framework/gridById/useOwnerSectionGrid';
import { useDeletePhoneMutation } from '../data/phone.queries';
import { PhoneService } from '../data/phone.service';
import { emptyPhone } from '../model/PhoneModel';
import type { PhoneEntity, PhoneFormValues } from '../model/PhoneModel';
import { SectionInlineFormWrapper } from '../../../framework/sections/SectionInlineFormWrapper';
import type { SectionCrudEditorMode, SectionCrudFormState, SectionCrudSource, } from '../../../framework/sections/sectionCrudForm.types';
import { PhoneSectionCrudForm, type PhoneSectionCrudFormProps } from '../form/PhoneSectionCrudForm';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import './PhoneNumbersSection.css';
interface PhoneRow extends PhoneEntity {
    id: string;
    [key: string]: unknown;
}
type PhoneSession = {
    key: number;
    source: SectionCrudSource<PhoneFormValues>;
};
const cleanStatus: SectionCrudFormState = {
    isDirty: false,
    isLoading: false,
    isSaving: false,
    hasError: false,
};
/** The section is a GridId host, NOT a second Phone form or CRUD controller. */
export interface PhoneNumbersSectionProps extends Pick<BsSectionShellProps, 'appSectionId'> {
    employeeId: string;
    employeeName?: string;
    editorMode?: SectionCrudEditorMode;
    /** An imported developer-authored TSX component; defaults to the standard CRUD form. */
    FormComponent?: ComponentType<PhoneSectionCrudFormProps>;
}
export function PhoneNumbersSection({ employeeId, employeeName, appSectionId, editorMode = 'popup', FormComponent = PhoneSectionCrudForm, }: PhoneNumbersSectionProps) {
    const uiText = useBsMessages();
    const page = useBsPageContext();
    const operationFeedback = useOperationFeedback();
    const sequenceRef = useRef(0);
    const addSession = (): PhoneSession => ({
        key: ++sequenceRef.current,
        source: { kind: 'values', mode: 'add', values: emptyPhone(employeeId) },
    });
    const [session, setSession] = useState<PhoneSession | null>(() => editorMode === 'popup' ? null : addSession());
    const [activeEditId, setActiveEditId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [formStatus, setFormStatus] = useState<SectionCrudFormState>(cleanStatus);
    const [deleting, setDeleting] = useState(false);
    const deleteBusyRef = useRef(false);
    const statusRef = useRef<SectionCrudFormState>({ ...cleanStatus });
    const triggerRef = useRef<HTMLElement | null>(null);
    const [remove] = useDeletePhoneMutation();
    const toolbarActionIds = useSectionToolbarActionIds('employee-phone-numbers');
    const adapter = useOwnerSectionGrid<PhoneRow>(APPLICATION_GRID_IDS.employeePhones, { employee: employeeId }, 'Phone Numbers', toolbarActionIds, 'fit-last');
    const handleStateChange = useCallback((state: SectionCrudFormState) => {
        statusRef.current = state;
        setFormStatus((previous) => Object.keys(state).every((key) => previous[key as keyof SectionCrudFormState] === state[key as keyof SectionCrudFormState])
            ? previous
            : state);
    }, []);
    // A pending GET may be replaced: the old keyed form aborts its request on unmount.
    const isBusy = () => statusRef.current.isSaving || deleteBusyRef.current;
    const allowReplace = async () => {
        if (isBusy())
            return false;
        return !statusRef.current.isDirty || await confirmApp('Discard unsaved Phone changes?');
    };
    const freshSession = (next: PhoneSession | null) => {
        statusRef.current = { ...cleanStatus };
        setFormStatus({ ...cleanStatus });
        setSession(next);
    };
    const rememberTrigger = () => {
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement)
            triggerRef.current = document.activeElement;
    };
    const restoreFocus = () => {
        if (editorMode === 'popup')
            requestAnimationFrame(() => triggerRef.current?.focus());
    };
    const openAdd = async () => {
        if (!await allowReplace())
            return;
        rememberTrigger();
        freshSession(addSession());
        setActiveEditId(null);
        setError('');
        adapter.clearSelection();
    };
    const openEdit = async (id: string) => {
        if (!id || !await allowReplace())
            return;
        rememberTrigger();
        freshSession({ key: ++sequenceRef.current, source: { kind: 'id', id } });
        setActiveEditId(id);
        setError('');
        adapter.selectRow(id); // selection is visual only; active ID remains independent
    };
    const resetEditor = () => {
        freshSession(editorMode === 'popup' ? null : addSession());
        setActiveEditId(null);
        adapter.clearSelection();
        restoreFocus();
    };
    const handleSaved: NonNullable<PhoneSectionCrudFormProps['onSaved']> = () => {
        // The form already persisted. A refresh failure must never repeat the write.
        setError('');
        try {
            adapter.clearSelection();
            adapter.refresh();
        }
        catch (cause) {
            setError(`Phone was saved; grid refresh failed: ${String(cause)}`);
        }
        resetEditor();
    };
    const handleCancelled = () => {
        resetEditor();
        setError('');
    };
    const requestExternalClose = async () => {
        if (!await allowReplace())
            return;
        handleCancelled();
    };
    const deleteRows = async (ids: string[]) => {
        if (!ids.length || isBusy())
            return;
        if (activeEditId && ids.includes(activeEditId) && !await allowReplace())
            return;
        if (!await confirmApp(`Delete ${ids.length} selected Phone record(s)?`))
            return;
        deleteBusyRef.current = true;
        setDeleting(true);
        let removed = 0;
        try {
            const records = await Promise.all(ids.map((id) => PhoneService.get(Number(id))));
            if (!records.every((row) => String(row.employeeId) === employeeId))
                throw Error('Selected records are outside the current owner');
            for (const id of ids) {
                await remove({ id: Number(id), employeeOwner: employeeId }).unwrap();
                removed++;
            }
            if (activeEditId && ids.includes(activeEditId))
                resetEditor();
            adapter.clearSelection();
            setError('');
            operationFeedback.notify.success(uiText('RecordsDeletedCount', '{{count}} record(s) deleted.', { count: removed }));
        }
        catch (cause) {
            setError(`${removed ? `${removed} Phone record(s) deleted. ` : ''}Delete failed: ${String(cause)}`);
            (removed ? operationFeedback.notify.warning : operationFeedback.notify.error)(`${removed ? `${removed} Phone record(s) deleted. ` : ''}Delete failed: ${String(cause)}`);
        }
        finally {
            try {
                adapter.refresh();
            }
            catch (cause) {
                setError(`Grid refresh failed: ${String(cause)}`);
            }
            deleteBusyRef.current = false;
            setDeleting(false);
        }
    };
    // Use the EXISTING page-level overlay registry (not a second primary Employee
    // save session). Navigation Save cannot silently commit this child via Employee
    // Save; user must save Phone explicitly, or choose Discard in the guard.
    useBsPendingPage(page.scopeKey, {
        isDirty: () => statusRef.current.isDirty || statusRef.current.isSaving,
        save: () => {
            informApp('Save or Update the Phone in its editor before leaving this page.');
            return false;
        },
        discard: () => !statusRef.current.isSaving,
    }, true);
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
    // Only the location differs: the same independent form handles all three modes.
    const formNode = session ? (<FormComponent key={session.key} source={session.source} owner={{ employeeId, displayName: employeeName }} onSaved={handleSaved} onCancelled={handleCancelled} onStateChange={handleStateChange}/>) : null;
    const inlineForm = <div className="bs-phone-inline-editor">{formNode}</div>;
    const sectionGrid = (<BsSectionGrid<PhoneRow, PhoneFormValues> key={employeeId} title={uiText('PhoneNumbers', 'Phone Numbers')} sectionId="employee-phone-numbers" appSectionId={appSectionId} rows={[]} readOnly={deleting || formStatus.isSaving} actions={{ add: openAdd, edit: openEdit, delete: async (ids) => await deleteRows(ids) }} renderToolbar={adapter.renderToolbar} renderGrid={(view) => (<>
          {editorMode === 'inline' && inlineForm}
          {adapter.renderGrid(view)}
        </>)} clearSelection={adapter.clearSelection}/>);
    return (<>
      {editorMode === 'inline-outside' ? (<SectionInlineFormWrapper>
          {inlineForm}
          {sectionGrid}
        </SectionInlineFormWrapper>) : (sectionGrid)}
      {error && (<p role="alert" className="bs-phone-error">
          {error}
        </p>)}
      {editorMode === 'popup' && session && (<BsDialogBox isOpen manageFocus closeOnBackdrop closeDisabled={formStatus.isSaving} panelWidth="min(580px, 94vw)" title={uiText('PhoneNumberEditor', 'Phone Number editor')} message="" buttonConfig={[]} onClose={requestExternalClose} onConfirm={requestExternalClose} onCancel={requestExternalClose}>
          {formNode}
        </BsDialogBox>)}
    </>);
}
