import type { MenuEntry } from '../components/ui/Menu';

export interface DesignerFileActions {
  newDesign: () => void;
  openSaved: () => void;
  saveDraft: () => void;
  finalSave: () => void;
  generateProject: () => void;
  previewMetadata: () => void;
  openDraft: () => void;
  importSchemas: () => void;
  previewGrid: () => void;
  resetDocument: () => void;
  exportRecovery?: () => void;
  recoverLegacy?: () => void;
}

/** Menu projection only: callers retain all persistence, validation and generation guards. */
export function designerFileMenu(actions: DesignerFileActions): MenuEntry[] {
  return [
    { label: 'New Design', icon: 'plus', shortcut: 'Ctrl+Shift+N', onClick: actions.newDesign },
    { label: 'Open Saved Design…', icon: 'folder', onClick: actions.openSaved },
    '-',
    { label: 'Save Draft', icon: 'save', shortcut: 'Ctrl+S', onClick: actions.saveDraft },
    { label: 'Final Save', icon: 'save', shortcut: 'Ctrl+Enter', onClick: actions.finalSave },
    '-',
    { label: 'Generate Project…', icon: 'file', onClick: actions.generateProject },
    '-',
    { label: 'Advanced', icon: 'settings', submenu: [
      { label: 'Preview / Export Metadata JSON…', icon: 'fileJson', onClick: actions.previewMetadata },
      ...(actions.exportRecovery ? [{label:'Export recovery and receipt…',onClick:actions.exportRecovery}] : []),
      ...(actions.recoverLegacy ? [{label:'Recover legacy workspace…',onClick:actions.recoverLegacy}] : []),
      { label: 'Open Draft File…', icon: 'folder', onClick: actions.openDraft },
      { label: 'Import Schemas…', icon: 'schema', onClick: actions.importSchemas },
      { label: 'Preview Grid Schema…', icon: 'listLayout', onClick: actions.previewGrid },
      '-',
      { label: 'Reset Local Document…', icon: 'refresh', danger: true, onClick: actions.resetDocument },
    ] },
  ];
}
