import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { GRID_COLS, allowedColumnSpans, clampInt, normalizeTabName } from '../../model';
import type { LayoutNode } from '../../types/model';
import type { EditorApi } from '../../types/ui';

export function TabNameField({ node, api }: {
  node: { id: string; name: string };
  api: Pick<EditorApi, 'update'>;
}) {
  const [invalid, setInvalid] = useState(false);
  const commit = (input: HTMLInputElement) => {
    const name = normalizeTabName(input.value);
    setInvalid(!name);
    input.value = name || node.name;
    if (name && name !== node.name) api.update(node.id, { name });
  };

  return (
    <>
      <Row label="Name">
        <input
          key={node.name}
          className="text-input"
          aria-label="Tab name"
          defaultValue={node.name}
          aria-invalid={invalid}
          onChange={() => setInvalid(false)}
          onBlur={(event) => commit(event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit(event.currentTarget);
          }}
        />
      </Row>
      {invalid && <p className="error-box" role="alert">Enter a tab name with letters or numbers.</p>}
    </>
  );
}

/* ---------- search box ---------- */
interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function SearchBox({ value, onChange, placeholder = 'Search…' }: SearchBoxProps) {
  return (
    <input
      className="text-input"
      style={{ marginBottom: 6 }}
      type="search"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/* ---------- tiny form controls ---------- */
interface PanelProps {
  title: string;
  children: ReactNode;
  right?: ReactNode;
}

export function Panel({ title, children, right }: PanelProps) {
  return (
    <div className="p-section">
      <div className="p-title">
        <span>{title}</span>
        {right}
      </div>
      {children}
    </div>
  );
}

interface RowProps {
  label: string;
  children: ReactNode;
}

export function Row({ label, children }: RowProps) {
  return (
    <div className="row">
      <label>{label}</label>
      <div className="ctl">{children}</div>
    </div>
  );
}

interface NumInputProps {
  value: number | undefined;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}

export function NumInput({ value, onChange, min = 0, max = 9999 }: NumInputProps) {
  const [draft, setDraft] = useState(String(value ?? 0));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(String(value ?? 0));
  }, [value]);

  return (
    <input
      className="num"
      type="number"
      min={min}
      max={max}
      value={draft}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        setDraft(String(value ?? 0));
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = parseFloat(e.target.value);
        if (Number.isFinite(n)) onChange(clampInt(n, min, max));
      }}
    />
  );
}

interface CheckProps {
  disabled?: boolean;
  checked?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function Check({ checked, onChange, label, disabled }: CheckProps) {
  return (
    <label className="check">
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

interface ChipProps {
  kind: string;
}

export function Chip({ kind }: ChipProps) {
  return <span className={'chip ' + String(kind).toLowerCase()}>{kind}</span>;
}

interface IndexControlProps {
  node: { id: string; index?: number };
  api: EditorApi;
}

export function IndexControl({ node, api }: IndexControlProps) {
  return (
    <Row label="Index / order">
      <button className="icon-mini" title="Move earlier" onClick={() => api.moveIndex(node.id, -1)}>
        ↑
      </button>
      <NumInput value={node.index ?? 0} min={0} max={999} onChange={(v) => api.setIndex(node.id, v)} />
      <button className="icon-mini" title="Move later" onClick={() => api.moveIndex(node.id, 1)}>
        ↓
      </button>
    </Row>
  );
}

/** Restrict new standard grid width edits while displaying saved legacy values faithfully. */
export function ColumnSpanInput({ value, max, onChange }: { value: number; max: number; onChange: (value: number) => void }) {
  const allowed = allowedColumnSpans(max);
  if (!allowed) return <NumInput value={value} min={1} max={max} onChange={onChange} />;
  return <select className="text-input" aria-label="Column span" value={value} onChange={event => onChange(Number(event.target.value))}>
    {!allowed.includes(value) && <option value={value} disabled>{value} (saved legacy width)</option>}
    {allowed.map(span => <option key={span} value={span}>{span}</option>)}
  </select>;
}

interface GridFieldsProps {
  node: LayoutNode;
  api: EditorApi;
  maxSpan?: number;
}

export function GridFields({ node, api, maxSpan = GRID_COLS }: GridFieldsProps) {
  const up = (patch: { row?: number; col?: number; rowSpan?: number; colSpan?: number }) =>
    api.update(node.id, patch, 'grid');
  return (
    <>
      <Row label="Row">
        <NumInput value={node.row ?? 0} min={0} max={999} onChange={(v) => up({ row: v })} />
      </Row>
      <Row label="Column">
        <NumInput value={node.col ?? 0} min={0} max={maxSpan - 1} onChange={(v) => up({ col: v })} />
      </Row>
      <Row label="Row span">
        <NumInput value={node.rowSpan ?? 1} min={1} max={999} onChange={(v) => up({ rowSpan: v })} />
      </Row>
      <Row label="Column span">
        <ColumnSpanInput value={node.colSpan ?? 1} max={maxSpan} onChange={(v) => up({ colSpan: v })} />
      </Row>
    </>
  );
}

interface ValidationListProps {
  warnings: string[];
}

export function ValidationList({ warnings }: ValidationListProps) {
  if (!warnings.length) {
    return <p className="ok-note">No validation warnings. Ready for Final Save.</p>;
  }
  return (
    <ul className="warnings">
      {warnings.map((w, i) => (
        <li key={i}>{w}</li>
      ))}
    </ul>
  );
}
