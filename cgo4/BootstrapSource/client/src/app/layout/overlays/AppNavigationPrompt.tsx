import { BsButtonControl, BsDialogBox, useBsMessages } from 'my-bs-controls';
export function AppNavigationPrompt({ title, onResolve }: { title: string; onResolve: (decision: 'cancel' | 'discard' | 'save') => void }) {
  const text = useBsMessages();
  return <BsDialogBox isOpen manageFocus panelClassName="app-navigation-confirm" title={title}
    message={text('ConfirmSaveBeforeTabChange', 'Save your changes before changing tabs?')} buttonConfig={[]}
    onClose={() => onResolve('cancel')} onCancel={() => onResolve('cancel')} onConfirm={() => onResolve('save')}
    footerContent={<div className="app-actions">
      <BsButtonControl variant="secondary" onClick={() => onResolve('cancel')}>{text('Cancel', 'Cancel')}</BsButtonControl>
      <BsButtonControl variant="secondary" onClick={() => onResolve('discard')}>{text('Discard', 'Discard')}</BsButtonControl>
      <BsButtonControl variant="primary" onClick={() => onResolve('save')}>{text('Save', 'Save')}</BsButtonControl>
    </div>} />;
}
