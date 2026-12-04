import type { ReactNode } from 'react';
import { Icon } from '../components/ui/icons';

export function SaveActions({ dirty, pending, busy, saveDraft, finalSave }: {
  dirty: boolean; pending: boolean; busy: boolean;
  saveDraft: () => unknown; finalSave: () => unknown;
}) {
  return (
    <div className="save-actions">
      <button className="btn draft" disabled={!dirty || busy} onClick={saveDraft}>Save Draft</button>
      <button className="btn primary" disabled={!pending || busy} onClick={finalSave}>Final Save</button>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, children }: {
  title: string; subtitle?: string; actions: ReactNode; children?: ReactNode;
}) {
  return (
    <header className="ws-page-head">
      <div><h1>{title}</h1>{subtitle && <div className="ws-breadcrumb">{subtitle}</div>}</div>
      <div className="ws-actions">{children}{actions}</div>
    </header>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="ws-section"><h2>{title}</h2><div className="ws-fields">{children}</div></section>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="ws-field"><span>{label}</span>{children}</label>;
}

export function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button className="btn" onClick={onClick}><Icon name="arrowLeft" />{children}</button>;
}

export function SaveStatus({ error, message, pending, busy, reset }: {
  error: string; message: string; pending: boolean; busy: boolean; reset: () => void;
}) {
  return (
    <div className="ws-status">
      {error && <span className="ws-error" role="alert">{error}</span>}
      {!error && message && <span role="status">{message}</span>}
      {pending && <button className="btn" disabled={busy} onClick={() => {
        if (window.confirm('Discard the draft and restore the loaded metadata?')) reset();
      }}>Discard Draft</button>}
    </div>
  );
}
