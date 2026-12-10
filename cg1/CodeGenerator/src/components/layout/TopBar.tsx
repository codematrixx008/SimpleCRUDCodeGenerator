import type { ChangeEvent, RefObject } from 'react';
import Menu from '../ui/Menu';
import type { MenuEntry } from '../ui/Menu';
import { Icon, Logo } from '../ui/icons';

interface TopBarProps {
  onNavigateMetadata?: (path:string) => void;
  fileMenu: MenuEntry[];
  editMenu: MenuEntry[];
  viewMenu: MenuEntry[];
  fileInputRef: RefObject<HTMLInputElement>;
  onOpenDraft: (file: File | null | undefined) => void;
  onSaveDraft: () => void;
  onOpenSaved: () => void;
  onFinalSave: () => void;
  saveStatus: string;
  saveDetails?: string[];
  autosave: boolean;
  onToggleAutosave: () => void;
}

/** Application header: brand, document title, menus and save actions. */
export default function TopBar({
  onNavigateMetadata,
  fileMenu,
  editMenu,
  viewMenu,
  fileInputRef,
  onOpenDraft,
  onSaveDraft,
  onOpenSaved,
  onFinalSave,
  saveStatus,
  saveDetails = [],
  autosave,
  onToggleAutosave,
}: TopBarProps) {
  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    onOpenDraft(e.target.files && e.target.files[0]);
    e.target.value = '';
  };

  return (
    <header className="topbar">
      {onNavigateMetadata && <><button className="btn" onClick={()=>onNavigateMetadata("/app-tables")}><Icon name="arrowLeft" /> AppTables</button><button className="btn" onClick={()=>onNavigateMetadata("/app-columns")}>AppColumns</button></>}
      <Logo />
      <div className="brand">
        <span className="brand-name">SmartOffice</span>
        <span className="brand-sub">schema designer</span>
      </div>
      <nav className="menus">
        <Menu label="File" items={fileMenu} />
        <Menu label="Edit" items={editMenu} />
        <Menu label="View" items={viewMenu} />
      </nav>
      <div className="save-actions">
        <div className="designer-save-status">
          <span className="muted small" role="status">
            {saveDetails.length > 0
              ? <button type="button" className="designer-save-trigger" aria-describedby="designer-save-details">{saveStatus}</button>
              : saveStatus}
          </span>
          {saveDetails.length > 0 && <div id="designer-save-details" className="designer-save-details" tabIndex={0}>
            <strong>Pending changes</strong>
            <ul>{saveDetails.map((detail, index) => <li key={index}>{detail}</li>)}</ul>
          </div>}
        </div>
        <button
          className={'autosave' + (autosave ? '' : ' off')}
          onClick={onToggleAutosave}
          title="Toggle automatic local draft saving"
        >
          Autosave {autosave ? 'on' : 'off'}
        </button>
        <button className="btn" onClick={onOpenSaved}>Saved Designs</button>
        <button className="btn draft" onClick={onSaveDraft}>
          Save Draft
        </button>
        <button className="btn primary" onClick={onFinalSave} title="Final Save All: commits all working designs, including closed drafts">
          Final Save
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleFile}
      />
    </header>
  );
}
