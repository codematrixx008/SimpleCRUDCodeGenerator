import { useCallback, useRef, useState, type ReactNode } from 'react';
import { BsSectionShell, type BsSectionShellProps } from './BsSectionShell';
import { resolveBsSectionAction, type BsResolvedSectionAction } from './BsSectionActionController';

/** A library contract, not an application grid implementation. */
export interface BsGridRecord { id: string | number }
export type BsGridOperation = 'created' | 'updated' | 'deleted';
export type BsGridUpdate<Row extends BsGridRecord> = (rows: readonly Row[]) => Row[];

/** Editors belong to the business module; the generic host only requests one. */
export interface BsGridEditorRequest<Values> {
  mode: 'add' | 'edit';
  title: string;
  recordId?: string;
  initial: Values;
  onSave: (values: Values) => Promise<boolean>;
}

/** An external editor host may use a dialog, drawer or another application form. */
export interface BsSectionGridCrud<Row extends BsGridRecord, Values> {
  createId: () => string;
  createInitial: () => Values;
  editInitial: (record: Row) => Values;
  fromEditor: (id: string, values: Values) => Row;
  validate: (record: Row) => string | null;
  /** The module repository owns actual writes, owner scope and concurrency. */
  commit: (update: BsGridUpdate<Row>) => Promise<boolean>;
  openEditor: (request: BsGridEditorRequest<Values>) => boolean | void;
  singularLabel?: string;
  confirmDelete?: (ids: string[]) => boolean | Promise<boolean>;
  patchRow?: (record: Row, field: string, value: unknown) => Row;
  notify?: (message: string, kind?: import('../../basecontrol/BsToastQueue').BsToastKind) => void;
  onCommitted?: (operation: BsGridOperation, ids: string[]) => void;
  onError?: (operation: BsGridOperation, cause: unknown) => void;
}

/** For older controlled/readonly grids; prefer `crud` for module-owned CRUD workflows. */
export interface BsSectionGridActions {
  add?: () => void;
  edit?: (id: string) => void;
  delete?: (ids: string[]) => void | Promise<void>;
  inlineEdit?: (id: string, field: string, value: unknown) => void | Promise<void>;
  confirmDelete?: (ids: string[]) => boolean | Promise<boolean>;
}

export interface BsSectionGridView<Row extends BsGridRecord> {
  rows: Row[];
  readOnly: boolean;
  busy: boolean;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (ids: string[]) => void;
  onInlineEdit: (id: string, field: string, value: unknown) => void;
  onSelectionChange?: (ids: string[]) => void;
  onImport?: (rows: Record<string, string>[]) => void;
  onExport?: () => void;
  /** Same resolved action contract for toolbar and developer-owned buttons. */
  actionState: Readonly<Record<'add' | 'edit' | 'delete' | 'import' | 'export', BsResolvedSectionAction>>;
}

/**
 * Reusable section + grid + CRUD interaction controller. It never imports application
 * grids, API services or business forms: `renderGrid` / `renderToolbar` are adapter ports.
 */
export interface BsSectionGridProps<Row extends BsGridRecord, Values = Record<string, string>>
  extends Omit<BsSectionShellProps, 'children' | 'header' | 'actions' | 'variant'> {
  rows: Row[];
  crud?: BsSectionGridCrud<Row, Values>;
  actions?: BsSectionGridActions;
  readOnly?: boolean;
  renderGrid: (view: BsSectionGridView<Row>) => ReactNode;
  renderToolbar?: (view: BsSectionGridView<Row>) => ReactNode;
  onSelectionChange?: (ids: string[]) => void;
  onImport?: (rows: Record<string, string>[]) => void;
  onExport?: () => void;
  /** Adapter can clear the grid selection following a successful deletion. */
  clearSelection?: () => void;
  /** Optional module permission map. Defaults deny operations without handlers. */
  actionPermissions?: Partial<Record<'add' | 'edit' | 'delete' | 'import' | 'export', boolean>>;
}

export function BsSectionGrid<Row extends BsGridRecord, Values = Record<string, string>>({
  rows, crud, actions, readOnly = false, title, renderGrid, renderToolbar,
  onSelectionChange, onImport, onExport, clearSelection, actionPermissions,
  collapsible = true, defaultOpen = true, status, ...section
}: BsSectionGridProps<Row, Values>) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const editable = !readOnly && Boolean(crud || actions);
  const operation = useCallback(async (kind: BsGridOperation, ids: string[], update: BsGridUpdate<Row>): Promise<boolean> => {
    if (!crud || !editable || busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      if (!await crud.commit(update)) throw Error('Changes were not committed.');
      crud.onCommitted?.(kind, ids);
      if (kind === 'deleted') clearSelection?.();
      return true;
    } catch (cause) {
      crud.notify?.(`Failed to save ${String(title)}: ${String(cause)}`, 'error');
      crud.onError?.(kind, cause);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [crud, editable, title, clearSelection]);

  const openEditor = useCallback((recordId?: string) => {
    if (!editable || busyRef.current) return;
    if (!crud) { recordId ? actions?.edit?.(recordId) : actions?.add?.(); return; }
    const original = recordId ? rows.find(row => String(row.id) === recordId) : undefined;
    if (recordId && !original) { crud.notify?.('Record is no longer available.', 'warning'); return; }
    const id = recordId ?? crud.createId();
    crud.openEditor({
      mode: recordId ? 'edit' : 'add',
      title: `${recordId ? 'Edit' : 'Add'} ${crud.singularLabel ?? String(title)}`,
      recordId,
      initial: original ? crud.editInitial(original) : crud.createInitial(),
      onSave: async values => {
        const next = crud.fromEditor(id, values);
        const error = crud.validate(next);
        if (error) { crud.notify?.(error, 'error'); return false; }
        const ok = await operation(recordId ? 'updated' : 'created', [id], previous => {
          if (recordId && !previous.some(row => String(row.id) === id)) throw Error('Record was removed.');
          return recordId ? previous.map(row => String(row.id) === id ? next : row) : [...previous, next];
        });
        if (ok) crud.notify?.(recordId ? 'Record updated.' : 'Record added.', 'success');
        return ok;
      },
    });
  }, [editable, crud, actions, rows, title, operation]);

  const deleteRows = useCallback((ids: string[]) => {
    if (!editable || busyRef.current || !ids.length) return;
    void (async () => {
      try {
        const permitted = await (crud?.confirmDelete?.(ids) ?? actions?.confirmDelete?.(ids) ?? true);
        if (!permitted || busyRef.current) return;
        if (crud) {
          const ok = await operation('deleted', ids, previous => previous.filter(row => !ids.includes(String(row.id))));
          if (ok) crud.notify?.(`${ids.length} record(s) removed.`, 'success');
        } else {
          await actions?.delete?.(ids);
          clearSelection?.();
        }
      } catch (cause) {
        crud?.onError?.('deleted', cause);
        crud?.notify?.(`Delete failed: ${String(cause)}`, 'error');
      }
    })();
  }, [editable, crud, actions, operation, clearSelection]);

  const inlineEdit = useCallback((id: string, field: string, value: unknown) => {
    if (!editable || busyRef.current) return;
    if (!crud) { void actions?.inlineEdit?.(id, field, value); return; }
    if (field === 'id') return;
    void operation('updated', [id], previous => {
      const original = previous.find(row => String(row.id) === id);
      if (!original) throw Error('Record was removed.');
      const next = crud.patchRow ? crud.patchRow(original, field, value) : { ...original, [field]: value } as Row;
      if (String(next.id) !== id) throw Error('Record ID cannot be edited.');
      const error = crud.validate(next);
      if (error) throw Error(error);
      return previous.map(row => String(row.id) === id ? next : row);
    });
  }, [editable, crud, actions, operation]);

  const permitted = (key: 'add' | 'edit' | 'delete' | 'import' | 'export', hasHandler: boolean) =>
    hasHandler && actionPermissions?.[key] !== false;
  const actionState = {
    add: resolveBsSectionAction({ id: 'add', permitted: permitted('add', Boolean(crud || actions?.add)), disabled: readOnly, busy, execute: () => openEditor() }),
    edit: resolveBsSectionAction({ id: 'edit', permitted: permitted('edit', Boolean(crud || actions?.edit || actions?.inlineEdit)), disabled: readOnly, busy }),
    delete: resolveBsSectionAction({ id: 'delete', permitted: permitted('delete', Boolean(crud || actions?.delete)), disabled: readOnly, busy }),
    import: resolveBsSectionAction({ id: 'import', permitted: permitted('import', Boolean(onImport)), busy }),
    export: resolveBsSectionAction({ id: 'export', permitted: permitted('export', Boolean(onExport)), busy, execute: () => onExport?.() }),
  };
  const view: BsSectionGridView<Row> = {
    rows, readOnly: !editable || busy, busy,
    onAdd: () => { if (actionState.add.enabled) openEditor(); },
    onEdit: id => { if (actionState.edit.enabled) openEditor(id); },
    onDelete: ids => { if (actionState.delete.enabled) deleteRows(ids); },
    onInlineEdit: (id, field, value) => { if (actionState.edit.enabled) inlineEdit(id, field, value); },
    onSelectionChange,
    onImport: rows => { if (actionState.import.enabled) onImport?.(rows); },
    onExport: () => { if (actionState.export.enabled) onExport?.(); },
    actionState,
  };
  return <BsSectionShell {...section} title={title} status={status ?? (busy ? { kind: 'saving' } : undefined)} variant="list"
      collapsible={collapsible} defaultOpen={defaultOpen}
      toolbar={renderToolbar?.(view)}>
      {renderGrid(view)}
    </BsSectionShell>;
}
