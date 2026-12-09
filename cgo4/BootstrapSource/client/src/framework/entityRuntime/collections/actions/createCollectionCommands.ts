import type { BsNotify } from 'my-bs-controls';
import { confirmApp } from '../../../feedback/appConfirmation';
import type { Dispatch, SetStateAction, RefObject } from 'react';
import type { EditorState } from '../../../moduleIntegration/editors/editor.types';
import type { GenericRecord, StoreState } from '../../../data/appData.types';
import type { BsEnterpriseGridApi, BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';
import { uid } from '../../../utils/uid';
import { getModuleFields } from '../../../registry/moduleGridRegistry';
export interface CollectionCommandOptions {
    store: StoreState;
    getStore?: () => StoreState;
    ensureCollection?: (key: string) => Promise<void>;
    setStore: Dispatch<SetStateAction<StoreState>>;
    commitEditorStore: (update: SetStateAction<StoreState>) => Promise<boolean>;
    setEditor: Dispatch<SetStateAction<EditorState | null>>;
    directoryGridRef: RefObject<BsEnterpriseGridApi<BsEnterpriseGridRow>>;
    notify: BsNotify;
    canRunCommand: () => boolean;
}
/** Collection CRUD depends on collection ports, never on Employee commands. */
export function createCollectionCommands({ store, getStore, ensureCollection, commitEditorStore, setEditor, directoryGridRef, notify, canRunCommand, }: CollectionCommandOptions) {
    const openGeneric = (key: string, recordId?: string) => {
        if (!canRunCommand())
            return;
        const open = () => {
            const existing = recordId
                ? (getStore?.() ?? store).modules[key]?.find((record) => record.id === recordId)
                : undefined;
            const headers = getModuleFields(key);
            const initial = existing
                ? { ...existing }
                : Object.fromEntries(headers.map((column) => [column, '']));
            setEditor({
                kind: 'generic',
                title: `${recordId ? 'Edit' : 'Add'} ${key === 'Letters/Documents' ? 'Document' : key.replace(/s$/, '')}`,
                recordId,
                initial,
                onSave: async (values) => {
                    const record: GenericRecord = { ...values, id: recordId || uid('entry') };
                    if (!(await commitEditorStore((prev) => ({
                        ...prev,
                        modules: {
                            ...prev.modules,
                            [key]: recordId
                                ? (prev.modules[key] || []).map((row) => (row.id === recordId ? record : row))
                                : [...(prev.modules[key] || []), record],
                        },
                    }))))
                        return false;
                    notify.success('Record saved.');
                },
            });
        };
        if (ensureCollection && !(key in (getStore?.() ?? store).modules)) {
            void ensureCollection(key)
                .then(open)
                .catch((error) => notify.error(`Unable to open collection: ${String(error)}`));
        }
        else
            open();
    };
    const deleteModuleRows = async (key: string, ids: string[], confirmed = false) => {
        if (!canRunCommand())
            return;
        const current = ids.filter((id) => store.modules[key]?.some((item) => item.id === id));
        if (!current.length ||
            (!confirmed &&
                !await confirmApp(`Delete ${current.length} selected ${key.toLowerCase()} record(s)?`)))
            return;
        if (!await commitEditorStore((prev) => ({
            ...prev,
            modules: {
                ...prev.modules,
                [key]: (prev.modules[key] || []).filter((item) => !current.includes(item.id)),
            },
        }))) return;
        directoryGridRef.current?.clearSelection();
        notify.success(`${current.length} ${key.toLowerCase()} record(s) deleted.`);
    };
    return { openGeneric, deleteModuleRows };
}
export type CollectionCommands = ReturnType<typeof createCollectionCommands>;
