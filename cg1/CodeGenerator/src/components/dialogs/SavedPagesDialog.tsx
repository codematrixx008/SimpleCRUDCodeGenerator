import { useEffect, useState } from 'react';
import { designerApi } from '../../api/designerApi';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import { getApiFailure } from '../../util/httpClient';
import Modal from '../ui/Modal';

interface Props {
  open: boolean;
  pendingDeleteIds: readonly number[];
  onOpen: (pageId: number) => Promise<void>;
  onClose: () => void;
  onDelete: (pageId: number) => void;
  onUndoDelete: (pageId: number) => void;
}

export default function SavedPagesDialog({ open, pendingDeleteIds, onOpen, onClose, onDelete, onUndoDelete }: Props) {
  const [pages, setPages] = useState<DesignerPage[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    setPages([]);
    setQuery('');
    designerApi.designs().then((rows) => {
      if (!active) return;
      setPages(rows);
    }).catch((failure: unknown) => {
      if (active) setError(getApiFailure(failure).message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [open]);

  if (!open) return null;
  const search = query.trim().toLowerCase();
  const designs = pages.filter(page =>
    [page.PageName, page.PageTitle, page.ComponentName, page.LayoutType].some(value => value?.toLowerCase().includes(search)));
  async function load(pageId: number) {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await onOpen(pageId);
      onClose();
    } catch (failure) {
      setError(getApiFailure(failure).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal wide labelId="saved-pages-title" onClose={() => { if (!loading) onClose(); }}>
      <div className="modal-head"><h3 id="saved-pages-title">Saved Designs</h3></div>
      <div className="dialog-body">
        <input type="search" className="text-input" aria-label="Search saved designs" placeholder="Search saved designs"
          data-initial-focus value={query} onChange={event => setQuery(event.target.value)} />
        {designs.length > 0 && <ul className="saved-design-rows">
          {designs.map(page => {
            const pending = pendingDeleteIds.includes(page.PageID);
            return <li key={page.PageID}>
              <span><strong>{page.ComponentName || page.PageName}</strong>
                <small>{page.LayoutType ?? 'Page'}{pending ? ' - Pending deletion' : ''}</small>
              </span>
              {pending ? <button type="button" className="btn" disabled={loading} onClick={() => onUndoDelete(page.PageID)}>
                Undo deletion
              </button> : <>
                <button type="button" className="btn" disabled={loading} onClick={() => void load(page.PageID)}>Open</button>
                <button type="button" className="btn" disabled={loading} onClick={() => { onClose(); onDelete(page.PageID); }}>
                  Delete
                </button>
              </>}
            </li>;
          })}
        </ul>}
        {loading && <p role="status">Loading saved metadata…</p>}
        {error && <p role="alert" className="ws-error">{error}</p>}
        {!loading && !error && pages.length > 0 && !designs.length && <p>No matching designs.</p>}
        {!loading && !error && !pages.length && <p>No saved pages found.</p>}
      </div>
      <div className="modal-foot">
        <button className="btn" disabled={loading} onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
