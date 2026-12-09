import { useEffect, useState } from 'react';
import { isPageName } from '../../model';
import Modal from '../ui/Modal';

interface NewPageDialogProps {
  open: boolean;
  pageNames: string[];
  onCreate: (name: string) => string | null;
  onClose: () => void;
}

export default function NewPageDialog({ open, pageNames, onCreate, onClose }: NewPageDialogProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (open) { setName(''); setError(''); } }, [open]);
  if (!open) return null;
  const create = () => {
    const value = name.trim();
    if (!isPageName(value)) { setError('Use an uppercase first letter and letters or numbers only.'); return; }
    if (pageNames.some((item) => item.toLowerCase() === value.toLowerCase())) { setError('This design name already exists.'); return; }
    if (onCreate(value)) onClose();
    else setError('Could not create the design.');
  };
  return <Modal labelId="new-page-title" compact onClose={onClose}>
    <div className="modal-head"><h3 id="new-page-title">New Design</h3><button className="icon-mini" onClick={onClose} aria-label="Close">✕</button></div>
    <div className="dialog-body">
      <label className="dialog-label" htmlFor="new-page-name">Name <span className="req">*</span></label>
      <input id="new-page-name" data-initial-focus className="text-input" value={name}
        onChange={(event) => { setName(event.target.value); setError(''); }}
        onKeyDown={(event) => { if (event.key === 'Enter') create(); }} />
      {error && <div className="error-box" role="alert">{error}</div>}
    </div>
    <div className="modal-foot"><span className="grow"/><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={create}>Create</button></div>
  </Modal>;
}
