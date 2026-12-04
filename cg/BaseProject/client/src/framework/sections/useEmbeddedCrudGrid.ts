import { confirmApp } from '../feedback/appConfirmation';
import { useMemo } from 'react';
import { uid } from '../utils/uid';
import { useModuleCrudView } from '../moduleIntegration/useModuleCrudView';
import type { EmbeddedCrudModule, EmbeddedCrudSectionProps, CrudRow, CrudOperation } from '../moduleIntegration/crudContracts';
import type { BsSectionGridCrud, BsGridUpdate } from 'my-bs-controls';
import { useBsEnterpriseSectionGridAdapter } from 'my-bs-controls/enterprise-grid';
import { gridLinkRenderers } from '../pageFramework/grid/channelLinkRenderers';
/** Module-specific sections call this ONE bridge, then render BsSectionGrid directly. */
export function useEmbeddedCrudGrid<Row extends CrudRow>(module: EmbeddedCrudModule<Row>, { owner, runtime: override, readOnly = false, onMutationCommitted, onOperationError, onSelectionChange }: EmbeddedCrudSectionProps) {
    const { rows, runtime, canEdit } = useModuleCrudView<Row>(owner, module.key, override);
    const editable = !readOnly && canEdit;
    const adapter = useBsEnterpriseSectionGridAdapter<Row>({
        title: module.label,
        scopeKey: `${owner.moduleKey}-${owner.recordId}-${module.key}`,
        columns: module.columns,
        renderers: gridLinkRenderers as never,
        gridId: `${owner.moduleKey}.${module.key}`,
    });
    const crud = useMemo<BsSectionGridCrud<Row, Record<string, string>>>(() => ({
        createId: () => uid(module.idPrefix),
        createInitial: () => ({ ...module.defaultValues }),
        editInitial: row => module.toEditor(row),
        fromEditor: (id, values) => module.fromEditor(id, values),
        validate: row => module.validate(row),
        singularLabel: module.singularLabel,
        commit: (update: BsGridUpdate<Row>) => runtime.commitRows(owner, module.key, previous => update(previous as readonly Row[])),
        openEditor: request => runtime.openEditor({
            kind: module.editorKind, title: request.title, recordId: request.recordId,
            initial: request.initial, onSave: request.onSave,
        }),
        confirmDelete: async (ids) => await confirmApp(`Delete ${ids.length} ${module.label.toLowerCase()} record(s)?`),
        notify: (message, kind = 'info') => runtime.notify[kind](message),
        onCommitted: (operation: CrudOperation, recordIds: string[]) => onMutationCommitted?.({ moduleKey: module.key, owner, operation, recordIds }),
        onError: (operation: CrudOperation, cause: unknown) => onOperationError?.({ moduleKey: module.key, owner, operation, cause }),
    }), [module, runtime, owner, onMutationCommitted, onOperationError]);
    return { rows: rows as Row[], crud, readOnly: !editable, onSelectionChange,
        ...adapter };
}
