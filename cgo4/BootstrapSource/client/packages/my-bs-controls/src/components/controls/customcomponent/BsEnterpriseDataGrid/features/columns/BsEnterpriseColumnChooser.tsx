import { BS_INTERNAL_AUTO_COMPLETE } from '../../../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../../../localization/BsMessagesProvider';
import { useState } from 'react';
import type { BsEnterpriseColumnConfig, BsEnterpriseGridState } from '../../core/types';
import './BsEnterpriseColumnChooser.css';
export function BsEnterpriseColumnChooser({ columns, state, onChange, onClose }: { columns: BsEnterpriseColumnConfig[]; state: BsEnterpriseGridState['columns']; onChange: (id: string, visible: boolean) => void; onClose: () => void }) {
  const uiText = useBsMessages();
  const [search, setSearch] = useState('');
  return <div className="edg-column-chooser" role="dialog" aria-label="Choose columns"><div><strong>{uiText("Columns", "Columns")}</strong><button onClick={onClose} aria-label={uiText("CloseColumnChooser", "Close column chooser")}>✕</button></div><input autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Find column" placeholder="Find column..." value={search} onChange={e => setSearch(e.target.value)}/>
    <section>{columns.filter(c => c.headerName.toLowerCase().includes(search.toLowerCase())).map(c => <label key={c.id}><input type="checkbox" disabled={c.hideable===false} checked={state[c.id]?.visible ?? true} onChange={e => onChange(c.id, e.target.checked)}/>{c.headerName}</label>)}</section>
    <footer><button onClick={() => columns.filter(c => c.hideable !== false).forEach(c => onChange(c.id, true))}>Show all</button><button onClick={onClose}>{uiText("Done", "Done")}</button></footer>
  </div>;
}
