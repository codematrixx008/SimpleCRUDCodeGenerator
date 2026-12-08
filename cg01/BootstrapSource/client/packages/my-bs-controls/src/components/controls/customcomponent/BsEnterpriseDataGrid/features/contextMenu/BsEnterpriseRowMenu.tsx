import { useEffect } from 'react';
import type { BsEnterpriseGridAction, BsEnterpriseGridRow } from '../../core/types';
import './BsEnterpriseRowMenu.css';
export function BsEnterpriseRowMenu<T extends BsEnterpriseGridRow>({ row, position, actions, onClose }: { row: T; position: { x: number; y: number }; actions: BsEnterpriseGridAction<T>[]; onClose: () => void }) {
  useEffect(() => { const listener = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', listener); return () => document.removeEventListener('keydown', listener); }, [onClose]);
  return <><div className="edg-row-menu-backdrop" onMouseDown={onClose}/><div className="edg-row-menu" role="menu" style={{ left: Math.max(8, Math.min(position.x, window.innerWidth - 210)), top: Math.max(8, Math.min(position.y, window.innerHeight - Math.min(actions.length * 36 + 15, 330))) }}>
    {actions.map(a => <button key={a.id} role="menuitem" className={a.danger ? 'edg-danger' : ''} disabled={a.disabled?.(row)} onClick={() => { onClose(); a.onClick(row); }}>{a.label}</button>)}
  </div></>;
}
