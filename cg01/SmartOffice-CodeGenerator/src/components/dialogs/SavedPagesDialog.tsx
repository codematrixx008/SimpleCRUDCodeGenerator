import { useEffect, useState } from 'react';
import { designerApi } from '../../api/designerApi';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import { getApiFailure } from '../../util/httpClient';
import Modal from '../ui/Modal';

interface Props {
  open: boolean;
  onOpen: (pageId: number) => Promise<void>;
  onClose: () => void;
}

export default function SavedPagesDialog({ open, onOpen, onClose }: Props) {
  const [pages, setPages] = useState<DesignerPage[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    setPages([]);
    setSelected(null);
    designerApi.pages().then((rows) => {
      if (!active) return;
      setPages(rows);
      setSelected(rows[0]?.PageID ?? null);
    }).catch((failure: unknown) => {
      if (active) setError(getApiFailure(failure).message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [open]);

  if (!open) return null;
  async function load() {
    if (selected === null || loading) return;
    setLoading(true);
    setError('');
    try {
      await onOpen(selected);
      onClose();
    } catch (failure) {
      setError(getApiFailure(failure).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal compact labelId="saved-pages-title" onClose={() => { if (!loading) onClose(); }}>
      <div className="modal-head"><h3 id="saved-pages-title">Open Saved Page</h3></div>
      <div className="dialog-body">
        <label className="dialog-label" htmlFor="saved-page">Page</label>
        <select id="saved-page" className="select" value={selected ?? ''} disabled={loading}
          onChange={(event) => setSelected(Number(event.target.value))}>
          <option value="" disabled>Select a saved page</option>
          {pages.map((page) => <option key={page.PageID} value={page.PageID}>{page.PageName}</option>)}
        </select>
        {loading && <p role="status">Loading saved metadata…</p>}
        {error && <p role="alert" className="ws-error">{error}</p>}
        {!loading && !error && !pages.length && <p>No saved pages found.</p>}
      </div>
      <div className="modal-foot">
        <button className="btn" disabled={loading} onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={loading || selected === null} onClick={() => void load()}>Open</button>
      </div>
    </Modal>
  );
}
