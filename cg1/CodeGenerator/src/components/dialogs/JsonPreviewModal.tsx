import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';

interface JsonPreviewModalProps {
  open: boolean;
  data: unknown;
  fileName: string;
  onDownload: () => void;
  onClose: () => void;
}

function hasMatch(name: unknown, value: unknown, query: string): boolean {
  if (!query) return false;
  const q = query.toLowerCase();
  if (String(name ?? '').toLowerCase().includes(q)) return true;
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).some(([key, item]) =>
      hasMatch(key, item, query)
    );
  }
  return String(value).toLowerCase().includes(q);
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  if (!q) return <>{text}</>;
  const index = text.toLowerCase().indexOf(q);
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="json-match">{text.slice(index, index + q.length)}</mark>
      {text.slice(index + q.length)}
    </>
  );
}

function JsonNode({
  name,
  value,
  depth = 0,
  query = '',
  expandAll = null,
}: {
  name?: string;
  value: unknown;
  depth?: number;
  query?: string;
  expandAll?: boolean | null;
}) {
  const isObject = value !== null && typeof value === 'object';
  const q = query.trim();
  const [expanded, setExpanded] = useState(depth < 2 || (!!q && hasMatch(name, value, q)));

  useEffect(() => {
    if (expandAll === true) setExpanded(true);
    else if (expandAll === false) setExpanded(false);
  }, [expandAll]);

  useEffect(() => {
    if (q && hasMatch(name, value, q)) setExpanded(true);
  }, [q, name, value]);

  if (!isObject) {
    const text = typeof value === 'string' ? `"${value}"` : String(value);
    return (
      <div className="json-leaf">
        {name !== undefined && (
          <span className="json-key">
            <Highlight text={name} query={q} />:
          </span>
        )}
        <span className={`json-value json-value-${typeof value}`}>
          <Highlight text={text} query={q} />
        </span>
      </div>
    );
  }

  const entries = Array.isArray(value)
    ? value.map((item, index) => [String(index), item] as [string, unknown])
    : Object.entries(value as Record<string, unknown>);

  return (
    <div className="json-node">
      <button type="button" className="json-toggle" onClick={() => setExpanded((v) => !v)}>
        <span className="json-chevron">{expanded ? '▾' : '▸'}</span>
        {name !== undefined && (
          <span className="json-key">
            <Highlight text={name} query={q} />:
          </span>
        )}
        <span className="json-bracket">
          {Array.isArray(value) ? `[${value.length}]` : `{${entries.length}}`}
        </span>
      </button>
      {expanded && (
        <div className="json-children">
          {entries.map(([key, item]) => (
            <JsonNode key={key} name={key} value={item} depth={depth + 1} query={query} expandAll={expandAll} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function JsonPreviewModal({ open, data, fileName, onDownload, onClose }: JsonPreviewModalProps) {
  const [query, setQuery] = useState('');
  const [expandAll, setExpandAll] = useState<boolean | null>(null);

  if (!open) return null;

  const jsonText = JSON.stringify(data, null, 2);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
    } catch {
      // Clipboard may be unavailable; ignore.
    }
  };

  return (
    <div className="json-preview-overlay" role="dialog" aria-modal="true" aria-label="Layout JSON preview">
      <div className="json-preview-bar">
        <span className="json-preview-title">Layout JSON Preview</span>
        <span className="json-preview-subtitle">{fileName}</span>
        <input
          className="json-search"
          type="search"
          placeholder="Search keys or values…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="grow" />
        <button type="button" className="btn sm" onClick={() => setExpandAll(true)}>
          Expand all
        </button>
        <button type="button" className="btn sm" onClick={() => setExpandAll(false)}>
          Collapse all
        </button>
        <button type="button" className="btn sm" onClick={copy}>
          Copy
        </button>
        <button type="button" className="btn sm" onClick={onClose} title="Back">
          Back
        </button>
        <button type="button" className="btn sm primary" onClick={onDownload}>
          Download
        </button>
      </div>
      <div className="json-preview-body">
        <JsonNode value={data} query={query} expandAll={expandAll} />
      </div>
    </div>
  );
}
