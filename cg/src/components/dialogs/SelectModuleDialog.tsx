import { useEffect, useState } from 'react';
import type { PageNode } from '../../types/model';
import Modal from '../ui/Modal';

interface SelectModuleDialogProps {
  open: boolean;
  pages: PageNode[];
  currentPageId: string | null;
  onSelect: (pageId: string) => void;
  onClose: () => void;
}

export default function SelectModuleDialog({ open, pages, currentPageId, onSelect, onClose }: SelectModuleDialogProps) {
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelected(null);
  }, [open]);

  if (!open) return null;

  const available = pages.filter((page) => page.id !== currentPageId);

  return (
    <Modal labelId="select-module-title" compact onClose={onClose}>
      <div className="modal-head">
        <div>
          <h3 id="select-module-title">Select module</h3>
          <p>Choose a page whose parent and child tabs you want to bring into this page.</p>
        </div>
        <button className="icon-mini" title="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="dialog-body">
        {available.length === 0 ? (
          <p className="muted">No other pages available. Create another page first.</p>
        ) : (
          <div className="module-list">
            {available.map((page) => (
              <button
                key={page.id}
                type="button"
                className={'module-row' + (selected === page.id ? ' selected' : '')}
                onClick={() => setSelected(page.id)}
                onDoubleClick={() => {
                  setSelected(page.id);
                  onSelect(page.id);
                }}
              >
                <span className="module-name">{page.name}</span>
                <span className="muted small">{page.tabs?.length || 0} tabs</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="modal-foot">
        <span className="grow" />
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn primary"
          disabled={!selected}
          onClick={() => selected && onSelect(selected)}
        >
          Import tabs
        </button>
      </div>
    </Modal>
  );
}
