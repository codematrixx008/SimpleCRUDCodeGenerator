import { confirmApp, informApp } from '../feedback/appConfirmation';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { BsButtonControl, BsSectionGrid, useBsMessages, useBsPageContext, useBsPendingPage } from 'my-bs-controls';
import { useOwnerSectionGrid } from '../gridById/useOwnerSectionGrid';
import { useSectionToolbarActionIds } from '../pageFramework/toolbar/useSectionToolbarActionIds';
import type { OwnedSectionPlacement } from './ownedSection.types';
import type { SectionCrudFormState, SectionCrudSource } from './sectionCrudForm.types';
import type { OwnedRecordEditorProps } from './useOwnedRecordEditor';
import './OwnedSectionGrid.css';
const clean: SectionCrudFormState = { isDirty: false, isSaving: false, isLoading: false, hasError: false };
interface Props<Values, Record> extends OwnedSectionPlacement {
    gridId: number;
    refreshKey?: number;
    title: string;
    recordLabel: string;
    emptyValues: Values;
    Form: ComponentType<OwnedRecordEditorProps<Values, Record>>;
    resolveValueLabel?: (columnId: string, value: string) => string;
}
export function OwnedSectionGrid<Values, Record>({ gridId, refreshKey, owner, title, recordLabel, emptyValues, Form, resolveValueLabel, sectionId, appSectionId, }: Props<Values, Record>) {
    const t = useBsMessages();
    const page = useBsPageContext();
    const actions = useSectionToolbarActionIds(sectionId);
    const grid = useOwnerSectionGrid(gridId, { entityTypeId: owner.entityTypeId, entityId: owner.entityId }, title, actions, undefined, { recordLabel, customChooser: true, resolveValueLabel });
    const refreshRef = useRef(grid.refresh);
    refreshRef.current = grid.refresh;
    useEffect(() => { if (refreshKey !== undefined)
        refreshRef.current(); }, [refreshKey]);
    const [session, setSession] = useState<{
        key: number;
        source: SectionCrudSource<Values>;
    } | null>(null);
    const [saving, setSaving] = useState(false);
    const status = useRef(clean);
    const sequence = useRef(0);
    const focusOrigin = useRef<HTMLElement | null>(null);
    const onStateChange = useCallback((next: SectionCrudFormState) => {
        status.current = next;
        setSaving(next.isSaving);
    }, []);
    const canClose = async () => !status.current.isSaving && (!status.current.isDirty || await confirmApp(t('ConfirmDiscardRecordChanges', 'Discard unsaved record changes?')));
    const open = async (source: SectionCrudSource<Values>) => {
        if (!await canClose())
            return;
        if (!session && document.activeElement instanceof HTMLElement)
            focusOrigin.current = document.activeElement;
        status.current = clean;
        setSession({ key: ++sequence.current, source });
    };
    const close = () => {
        status.current = clean;
        setSaving(false);
        setSession(null);
        requestAnimationFrame(() => focusOrigin.current?.focus());
    };
    useBsPendingPage(page.scopeKey, {
        isDirty: () => status.current.isDirty || status.current.isSaving,
        save: () => {
            informApp(t('SaveSectionBeforeLeaving', 'Save changes in the section editor before leaving.'));
            return false;
        },
        discard: () => !status.current.isSaving,
    }, true);
    useEffect(() => {
        const beforeUnload = (event: BeforeUnloadEvent) => {
            if (!status.current.isDirty && !status.current.isSaving)
                return;
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', beforeUnload);
        return () => window.removeEventListener('beforeunload', beforeUnload);
    }, []);
    return <BsSectionGrid title={title} sectionId={sectionId} appSectionId={appSectionId} rows={[]} readOnly={!owner.canWrite || saving} actions={owner.canWrite ? {
            add: async () => await open({ kind: 'values', mode: 'add', values: emptyValues }),
            edit: async (id) => await open({ kind: 'id', id }),
        } : undefined} renderToolbar={grid.renderToolbar} renderGrid={view => <>
      <div className="bs-owned-record-owner">
        <span><strong>{t('RelatedOwnerLabel', 'Owner:')}</strong> {owner.displayName}</span>
        {!owner.canWrite && <BsButtonControl variant="secondary" size="sm" disabled={grid.selectedIds.length !== 1} onClick={async () => await open({ kind: 'id', id: grid.selectedIds[0] })}>
          {t('ViewSelectedRecord', 'View selected record')}
        </BsButtonControl>}
      </div>
      {session && <Form key={session.key} source={session.source} owner={owner} onStateChange={onStateChange} onCancelled={async () => { if (await canClose())
                close(); }} onSaved={() => {
                    close();
                    grid.clearSelection();
                    grid.refresh();
                }}/>}
      {grid.renderGrid(view)}
    </>}/>;
}
