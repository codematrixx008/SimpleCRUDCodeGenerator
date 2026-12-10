import { useEffect, useRef, useState } from 'react';
import { normalizeTabName } from '../../model';
import Modal from '../ui/Modal';

interface TabNameDialogProps {
  open: boolean;
  initialName: string;
  existingNames?: string[];
  onCreate: (name: string) => string | null;
  onClose: () => void;
}

/** Asks for a new parent tab name. */
export default function TabNameDialog({ open, initialName, existingNames = [], onCreate, onClose }: TabNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setError('');
    const timer = window.setTimeout(() => inputRef.current?.select(), 30);
    return () => window.clearTimeout(timer);
  }, [open, initialName]);

  if (!open) return null;

  const create = () => {
    const normalized = normalizeTabName(name);
    if (!normalized) {
      setError('Tab name is required (letters or numbers).');
      inputRef.current?.focus();
      return;
    }
    if (existingNames.some((n) => n.trim().toLowerCase() === normalized.toLowerCase())) {
      setError(`A tab named “${normalized}” already exists.`);
      inputRef.current?.focus();
      return;
    }
    const id = onCreate(normalized);
    if (!id) {
      setError('Could not add the tab.');
      return;
    }
    onClose();
  };

  return (
    <Modal labelId="new-tab-title" compact onClose={onClose}>
      <div className="modal-head">
        <div>
          <h3 id="new-tab-title">New Parent Tab</h3>
          <p>Enter a name for the new parent tab.</p>
        </div>
        <button className="icon-mini" title="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="dialog-body">
        <label className="dialog-label" htmlFor="new-tab-name">
          Tab name <span className="req">*</span>
        </label>
        <input
          id="new-tab-name"
          data-initial-focus
          ref={inputRef}
          className="text-input"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') create();
          }}
        />
        {error && <div className="error-box" role="alert">{error}</div>}
      </div>
      <div className="modal-foot">
        <span className="grow" />
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn primary" onClick={create}>
          Add Tab
        </button>
      </div>
    </Modal>
  );
}
