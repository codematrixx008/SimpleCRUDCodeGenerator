import { useEffect, useState } from 'react';
import { BsButtonControl, BsDialogBox, useBsMessages } from 'my-bs-controls';
export function AppKeyboardShortcuts() {
  const text = useBsMessages(); const [open, setOpen] = useState(false);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement | null;
      if (event.isComposing || element?.closest('input,textarea,select,[contenteditable="true"]') || document.querySelector('[aria-modal="true"]')) return;
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.repeat) return;
      if (event.code === 'KeyF') { const search = document.querySelector<HTMLInputElement>('.app-top-search input'); if (search && !search.disabled) { event.preventDefault(); search.focus(); } }
      else if (event.code === 'KeyH') { event.preventDefault(); setOpen(true); }
    };
    window.addEventListener('keydown', keydown); return () => window.removeEventListener('keydown', keydown);
  }, []);
  return <>
    <BsButtonControl variant="secondary" className="app-shortcuts-help" aria-label={text('KeyboardShortcuts', 'Keyboard shortcuts')} title={text('KeyboardShortcuts', 'Keyboard shortcuts')} onClick={() => setOpen(true)}>⌨</BsButtonControl>
    <BsDialogBox isOpen={open} manageFocus title={text('KeyboardShortcuts', 'Keyboard shortcuts')} message="" buttonConfig={[]}
      onClose={() => setOpen(false)} onConfirm={() => setOpen(false)} footerContent={<BsButtonControl variant="secondary" onClick={() => setOpen(false)}>{text('Close', 'Close')}</BsButtonControl>}>
      <p><kbd>Alt + Shift + F</kbd> — {text('Search', 'Search')}</p><p><kbd>Alt + Shift + H</kbd> — {text('KeyboardShortcuts', 'Keyboard shortcuts')}</p>
    </BsDialogBox>
  </>;
}
