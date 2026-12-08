import { useEffect, useRef, useState } from 'react';
import { DEFAULT_SECTION_SCHEMA, DEFAULT_TAB_SCHEMA, DEFAULT_TABLE_SCHEMA } from '../../model';
import { readJsonFile } from '../../lib/download';
import type { Doc } from '../../types/model';
import type { SchemaModalTab } from '../../types/ui';
import Modal from '../ui/Modal';

const TABS: Array<[SchemaModalTab, string]> = [
  ['tabs', 'Tabs'],
  ['sections', 'Sections'],
  ['table', 'Table / Columns'],
];

const SAMPLES: Record<SchemaModalTab, unknown> = {
  tabs: DEFAULT_TAB_SCHEMA,
  sections: DEFAULT_SECTION_SCHEMA,
  table: DEFAULT_TABLE_SCHEMA,
};

const HINTS: Record<SchemaModalTab, string> = {
  tabs: 'Accepted: { "tabs": [ ... ] }',
  sections:
    'Accepted: { "sections": [ ... ] }',
  table:
    'Read-only metadata loaded from SQL Server.',
};

function currentSchema(doc: Doc, tab: SchemaModalTab) {
  if (tab === 'tabs') return doc.schemas?.tabs || DEFAULT_TAB_SCHEMA;
  if (tab === 'sections') return doc.schemas?.sections || DEFAULT_SECTION_SCHEMA;
  return doc.schemas?.tables || DEFAULT_TABLE_SCHEMA;
}

interface SchemaModalProps {
  open: boolean;
  initialTab: SchemaModalTab;
  doc: Doc;
  onClose: () => void;
  onApply: (tab: SchemaModalTab, data: unknown) => void;
}

/** JSON import/edit dialog for the tab, section and table schemas. */
export default function SchemaModal({ open, initialTab, doc, onClose, onApply }: SchemaModalProps) {
  const [tab, setTab] = useState<SchemaModalTab>(initialTab || 'tabs');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showSample, setShowSample] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const next = initialTab || 'tabs';
    setTab(next);
    setText(JSON.stringify(currentSchema(doc, next), null, 2));
    setError('');
    setNotice('');
    setShowSample(false);
    // Only reset when the dialog opens or the requested tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setText(JSON.stringify(currentSchema(doc, tab), null, 2));
    setError('');
    setNotice('');
    setShowSample(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  if (!open) return null;

  const apply = () => {
    try {
      const data = JSON.parse(text);
      onApply(tab, data);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid JSON.');
    }
  };

  const format = () => {
    try {
      setText(JSON.stringify(JSON.parse(text), null, 2));
      setError('');
      setNotice('Formatted.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid JSON.');
    }
  };

  const loadFile = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      const data = await readJsonFile(file);
      setText(JSON.stringify(data, null, 2));
      setError('');
      setNotice(`Loaded ${file.name}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the file.');
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Copied to clipboard.');
    } catch {
      setError('Could not copy.');
    }
  };

  return (
    <Modal labelId="schema-dialog-title" onClose={onClose}>
      <div className="modal-head">
        <div>
          <h3 id="schema-dialog-title">UI Schemas</h3>
          <p>Edit local tab and section schemas. Table and column metadata is read-only.</p>
        </div>
        <button className="icon-mini" title="Close" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="modal-tabs">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            className={'modal-tab' + (tab === key ? ' active' : '')}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="modal-body">
        {tab !== 'table' && (
        <div className="modal-toolbar">
          <button className="btn sm" onClick={() => setShowSample((v) => !v)}>
            {showSample ? 'Hide sample' : 'Show sample'}
          </button>
          <button className="btn sm" onClick={format}>
            Format
          </button>
          <button className="btn sm" onClick={copy}>
            Copy
          </button>
          <button className="btn sm" onClick={() => fileRef.current && fileRef.current.click()}>
            Load file…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              loadFile(e.target.files && e.target.files[0]);
              e.target.value = '';
            }}
          />
          <span className="grow" />
          <button
            className="btn sm"
            onClick={() => {
              setText(JSON.stringify(SAMPLES[tab], null, 2));
              setError('');
              setNotice('Sample loaded. Press Apply to use it.');
            }}
          >
            Load sample schema
          </button>
        </div>
        )}

        {showSample && <pre className="sample-pre">{JSON.stringify(SAMPLES[tab], null, 2)}</pre>}

        <p className="schema-hint">{HINTS[tab]}</p>
        <textarea
          className="schema-textarea"
          aria-label="Schema JSON"
          aria-invalid={!!error}
          spellCheck={false}
          value={text}
          readOnly={tab === 'table'}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
            setNotice('');
          }}
        />
        {error && <div className="error-box" role="alert">{error}</div>}
        {!error && notice && <div className="notice-box">{notice}</div>}
      </div>

      <div className="modal-foot">
        <span className="muted small">
          {tab === 'table'
            ? 'Columns become draggable controls.'
            : 'Names become draggable rows in the inspector.'}
        </span>
        <span className="grow" />
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn primary" onClick={apply} disabled={tab === 'table'}>
          Apply schema
        </button>
      </div>
    </Modal>
  );
}
