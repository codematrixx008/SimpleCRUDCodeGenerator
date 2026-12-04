import type { BsNotify } from 'my-bs-controls';
import { confirmApp } from '../../feedback/appConfirmation';
import type { Dispatch, SetStateAction } from 'react';
import type { EditorState } from '../../moduleIntegration/editors/editor.types';
import type { StoreState } from '../../data/appData.types';
import type { AppDataContext } from '../../data/api/contracts';
import type { RemoteAppRepository } from '../../data/repositories/RemoteAppRepository';
import type { CollectionCommands } from '../collections/actions/createCollectionCommands';
import type { AppModuleDefinition } from '../../registry/moduleTypes';
export interface AppListCommands {
    add: () => void;
    edit: (id: string) => void;
    delete: (ids: string[]) => void;
    chooseColumns?: () => void;
}
export interface AppCommandContext {
    module: AppModuleDefinition;
    root: AppListCommands;
    collections: CollectionCommands;
    getStore: () => StoreState;
    setStore: Dispatch<SetStateAction<StoreState>>;
    setEditor: Dispatch<SetStateAction<EditorState | null>>;
    dataContext: AppDataContext;
    repository: RemoteAppRepository | null;
    contextIds: Readonly<Record<string, string>>;
    notify: BsNotify;
    canRun: () => boolean;
    clearSelection?: () => void;
}
export interface AppEntityCrud {
    initial: Record<string, string>;
    get: (id: string) => Promise<Record<string, string>>;
    create: (values: Record<string, string>) => Promise<unknown>;
    update: (id: string, values: Record<string, string>) => Promise<unknown>;
    delete: (ids: readonly string[]) => Promise<void>;
}
/** Standard collection fallback; typed modules provide their own factory in module.ts. */
export function createCollectionListCommands(context: AppCommandContext): AppListCommands {
    const key = context.module.dataKey;
    return { add: () => {
            if (context.module.contextRelations?.length) {
                context.notify.warning('This root-linked module requires its owner-aware create service.');
                return;
            }
            context.collections.openGeneric(key);
        },
        edit: id => context.collections.openGeneric(key, id),
        delete: ids => context.collections.deleteModuleRows(key, ids) };
}
/** Typed data/validation adapters remain in modules; the host only opens the existing editor. */
export function createEntityListCommands(context: AppCommandContext, load: () => Promise<{
    createCrud: (context: AppCommandContext) => AppEntityCrud;
}>): AppListCommands {
    const failed = (error: unknown) => context.notify.error(`Operation failed: ${String(error)}`);
    const open = async (id?: string) => {
        if (!context.canRun())
            return;
        try {
            const crud = (await load()).createCrud(context);
            const initial = id ? await crud.get(id) : { ...crud.initial };
            if (!context.canRun())
                return;
            context.setEditor({ kind: 'generic', moduleKey: context.module.key,
                title: `${id ? 'Edit' : 'Add'} ${context.module.dataKey.replace(/s$/, '')}`,
                recordId: id, initial,
                onSave: async (values) => {
                    if (!context.canRun())
                        return false;
                    if (id)
                        await crud.update(id, values);
                    else
                        await crud.create(values);
                    context.notify.success('Record saved.');
                    return true;
                },
            });
        }
        catch (error) {
            failed(error);
        }
    };
    return { add: () => { void open(); }, edit: id => { void open(id); }, delete: async (ids) => {
            if (!context.canRun() || !ids.length || !await confirmApp(`Delete ${ids.length} selected record(s)?`))
                return;
            void load().then(async (adapter) => {
                if (!context.canRun())
                    return;
                await adapter.createCrud(context).delete(ids);
                context.clearSelection?.();
                context.notify.success('Records deleted.');
            }).catch(failed);
        } };
}
