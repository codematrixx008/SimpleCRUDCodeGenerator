import { BS_INTERNAL_AUTO_COMPLETE } from '../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { bsValidateModel } from '../../../../validation/core/validationEngine';
import type { BsFieldDefinition } from '../../../../validation/core/validation.types';

export interface BsChoiceItem {
  id: string;
  groupId: number;
  code: string;
  name: string;
  isActive: boolean;
}

export interface BsChoiceManagerProps {
  group?: { key: string; name: string };
  createChoice: (name: string) => BsChoiceItem;
  storageHint?: string;
  nameField?: BsFieldDefinition;
  groupId: number;
  choices: BsChoiceItem[];
  isReferenced: (groupId: number, name: string) => boolean;
  onUpsert: (value: BsChoiceItem) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onClose: () => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
  /** Optional; older consumers continue to use the existing CRUD-only popup. */
  onSelect?: (choice: BsChoiceItem) => void;
  loading?: boolean;
  loadError?: string;
  onRetry?: () => void;
  renderItems?: (view: {
    items: BsChoiceItem[];
    isReferenced: (item: BsChoiceItem) => boolean;
    edit: (item: BsChoiceItem) => void;
    toggle: (item: BsChoiceItem) => void;
    remove: (item: BsChoiceItem) => void;
    select: (item: BsChoiceItem) => void;
    busy: boolean;
  }) => ReactNode;
}

/**
 * Existing grouped-choice popup UI with awaited CRUD completion.
 * The application owns all persistence, reference policies and selected field values.
 */
export function BsChoiceManagerDialog({
  groupId,
  choices,
  isReferenced,
  onUpsert,
  onDelete,
  onClose,
  onCancel,
  onBusyChange,
  onSelect,
  group,
  createChoice,
  storageHint,
  nameField,
  renderItems,
  loading = false,
  loadError,
  onRetry,
}: BsChoiceManagerProps) {
  const uiText = useBsMessages();
  const items = useMemo(
    () => choices.filter(item => item.groupId === groupId),
    [choices, groupId],
  );
  const [editing, setEditing] = useState<BsChoiceItem | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingSelection, setPendingSelection] = useState<BsChoiceItem | null>(null);

  useEffect(() => {
    setEditing(null);
    setValue('');
    setError('');
    setPendingSelection(null);
  }, [groupId]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (!busy) (onCancel ?? onClose)();
    };
    document.addEventListener('keydown', escape, true);
    return () => document.removeEventListener('keydown', escape, true);
  }, [busy, onClose, onCancel]);

  if (!group) return null;

  const startEdit = (choice: BsChoiceItem | null) => {
    if (busy) return;
    setEditing(choice);
    setValue(choice?.name ?? '');
    setError('');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || loading) return;

    const name = value.trim();
    if (nameField) {
      const nameError = bsValidateModel({ name }, {
        fields: [{ ...nameField, fieldName: 'name' }],
      }).errors.name;
      if (nameError) {
        setError(nameError);
        return;
      }
    }
    if (!name) {
      setError('Choice name is required.');
      return;
    }

    const choice = editing ? { ...editing, name } : createChoice(name);
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    try {
      await onUpsert(choice);
      if (!editing) setPendingSelection(choice);
      setEditing(null);
      setValue('');
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Unable to save choice.');
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  const toggle = async (choice: BsChoiceItem) => {
    if (busy) return;
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    try {
      await onUpsert({ ...choice, isActive: !choice.isActive });
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Unable to update choice.');
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  const remove = async (choice: BsChoiceItem) => {
    if (busy || !window.confirm(`Delete "${choice.name}" from ${group.name}?`)) return;
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    try {
      await onDelete(choice.id);
      if (editing?.id === choice.id) {
        setEditing(null);
        setValue('');
      }
      if (pendingSelection?.id === choice.id) setPendingSelection(null);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Unable to delete choice.');
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  const select = (choice: BsChoiceItem) => {
    if (busy || loading || !choice.isActive) return;
    onSelect?.(choice);
  };

  const close = () => {
    if (!busy) (onCancel ?? onClose)();
  };

  const done = () => {
    if (busy) return;
    if (pendingSelection && onSelect) {
      const saved = items.find(item => item.code === pendingSelection.code && item.isActive);
      if (!saved) { setError('Saved choice is not available. Retry the group refresh.'); return; }
      onSelect(saved);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="modal-backdrop bs-choice-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        className="editor-modal bs-choice-manager"
        role="dialog"
        aria-modal="true"
        aria-label={`Manage ${group.name}`}
        aria-busy={loading || busy}
      >
        <div className="modal-heading">
          <strong>Manage {group.name} {uiText("Choices", "Choices")}</strong>
          <button type="button" className="icon-button" onClick={close}
            disabled={busy} aria-label={uiText("Close", "Close")}>
            <X size={18} />
          </button>
        </div>
        <p className="bs-choice-note">
          {storageHint ?? 'Referenced values cannot be renamed or deleted; deactivate instead.'}
        </p>
        {loading && <p role="status">Loading choices...</p>}
        {loadError && (
          <div role="alert">
            <p>{loadError}</p>
            {onRetry && <button type="button" onClick={onRetry}>{uiText("Retry", "Retry")}</button>}
          </div>
        )}
        <div className="bs-choice-list">
          {renderItems ? renderItems({
            items,
            isReferenced: item => isReferenced(groupId, item.name),
            edit: startEdit,
            toggle: item => { void toggle(item); },
            remove: item => { void remove(item); },
            select,
            busy: busy || loading,
          }) : items.map(item => (
            <div className="bs-choice-row" key={item.id}>
              <span className={!item.isActive ? 'bs-choice-inactive' : ''}>{item.name}</span>
              {isReferenced(groupId, item.name) && <small> In use</small>}
              {onSelect && (
                <button type="button" disabled={busy || !item.isActive}
                  onClick={() => select(item)}>{uiText("Select", "Select")}</button>
              )}
              <button type="button" disabled={busy} onClick={() => startEdit(item)}>{uiText("Edit", "Edit")}</button>
              <button type="button" disabled={busy} onClick={() => { void toggle(item); }}>
                {item.isActive ? 'Deactivate' : 'Activate'}
              </button>
              <button type="button" disabled={busy} onClick={() => { void remove(item); }}>{uiText("Delete", "Delete")}</button>
            </div>
          ))}
          {!renderItems && !items.length && !loading && <p>No choices in this group.</p>}
        </div>
        <form autoComplete={BS_INTERNAL_AUTO_COMPLETE} onSubmit={event => { void save(event); }} className="bs-choice-edit-form">
          <label htmlFor="bs-choice-name">{editing ? 'Edit choice' : 'Add choice'}</label>
          <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} id="bs-choice-name" value={value} disabled={busy || loading} maxLength={nameField?.maxLength}
            onChange={event => setValue(event.target.value)}
            placeholder="Choice name" aria-invalid={Boolean(error)} />
          <button type="submit" className="primary-button" disabled={busy || loading}>
            {busy ? 'Saving...' : editing ? 'Save Choice' : 'Add Choice'}
          </button>
          {editing && (
            <button type="button" className="secondary-button" disabled={busy}
              onClick={() => startEdit(null)}>Cancel Edit</button>
          )}
        </form>
        {error && <p className="bs-field-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button className="secondary-button" type="button" disabled={busy}
            onClick={done}>{uiText("Done", "Done")}</button>
        </div>
      </section>
    </div>
  );
}
