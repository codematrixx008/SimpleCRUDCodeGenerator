import { useEffect, useRef, useState } from 'react';
import { normalizeTabName } from '../../model';
import type { ChildTabType } from '../../types/model';
import Modal from '../ui/Modal';

interface ChildTabDialogProps {
  open: boolean;
  tabName: string;
  initialName: string;
  existingNames?: string[];
  onConfirm: (name: string, childTabType: ChildTabType) => void;
  onClose: () => void;
}

/** Asks for a child tab name and whether it is a List or Detail child tab. */
export default function ChildTabDialog({
  open,
  tabName,
  initialName,
  existingNames = [],
  onConfirm,
  onClose,
}: ChildTabDialogProps) {
  const [name, setName] = useState(initialName);
  const [childTabType, setChildTabType] = useState<ChildTabType>('List');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setChildTabType('List');
    setError('');
    const timer = window.setTimeout(() => inputRef.current?.select(), 30);
    return () => window.clearTimeout(timer);
  }, [open, initialName]);

  if (!open) return null;

  const confirm = () => {
    const normalized = normalizeTabName(name);
    if (!normalized) {
      setError('Enter a child tab name with letters or numbers.');
      inputRef.current?.focus();
      return;
    }
    if (existingNames.some((n) => normalizeTabName(n).toLowerCase() === normalized.toLowerCase())) {
      setError(`A child tab named “${normalized}” already exists.`);
      inputRef.current?.focus();
      return;
    }
    onConfirm(normalized, childTabType);
    onClose();
  };

  return (
    <Modal labelId="new-child-title" compact onClose={onClose}>
      <div className="modal-head">
        <div>
          <h3 id="new-child-title">New Child Tab</h3>
          <p>
            Add a child tab under <b>{tabName}</b> and choose its ChildTabType.
          </p>
        </div>
        <button className="icon-mini" title="Close" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="dialog-body">
        <div className="child-tab-name-row">
          <label className="dialog-label" htmlFor="new-child-name">
            Child tab name <span className="req">*</span>
          </label>
          <input
            id="new-child-name"
            data-initial-focus
            ref={inputRef}
            className="text-input"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') confirm();
            }}
          />
        </div>

        <span className="dialog-label" id="child-tab-type-label">ChildTabType</span>
        <div className="type-choice" role="radiogroup" aria-labelledby="child-tab-type-label">
          {(['List', 'Detail'] as ChildTabType[]).map((type) => (
            <label key={type} className="type-option">
              <input
                type="radio"
                name="new-child-tab-type"
                value={type}
                checked={childTabType === type}
                onChange={() => setChildTabType(type)}
                aria-labelledby={`child-tab-type-${type}-label`}
                aria-describedby={`child-tab-type-${type}-description`}
              />
              <b id={`child-tab-type-${type}-label`}>{type}</b>
              <span id={`child-tab-type-${type}-description`}>
                {type === 'List' ? 'Multiple records / rows' : 'A single record'}
              </span>
            </label>
          ))}
        </div>

        {error && <div className="error-box">{error}</div>}
      </div>

      <div className="modal-foot">
        <span className="grow" />
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn primary" onClick={confirm}>
          Add Child Tab
        </button>
      </div>
    </Modal>
  );
}
