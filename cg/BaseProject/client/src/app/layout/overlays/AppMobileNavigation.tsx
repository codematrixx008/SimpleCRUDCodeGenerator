import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { BsButtonControl, BsDialogBox, useBsMessages } from 'my-bs-controls';

const MOBILE_NAVIGATION = '(max-width: 768px)';
const PROMPT_SELECTOR = '.app-navigation-confirm, .app-confirmation-dialog';

export function AppMobileNavigation({ children }: { children: ReactNode }) {
  const text = useBsMessages();
  const [open, setOpen] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const desired = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = matchMedia(MOBILE_NAVIGATION);
    let frame = 0;
    const close = () => {
      desired.current = false;
      setOpen(false);
      setSuspended(false);
      cancelAnimationFrame(frame);
    };
    const updatePrompt = () => {
      const prompt = document.querySelector<HTMLElement>(PROMPT_SELECTOR);
      setSuspended(Boolean(prompt));
      if (prompt && desired.current) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (prompt.isConnected && !prompt.contains(document.activeElement)) {
            prompt.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
          }
        });
      }
    };
    const observer = new MutationObserver(updatePrompt);
    observer.observe(document.body, { childList: true, subtree: true });
    updatePrompt();
    const resize = () => { if (!media.matches) close(); };
    window.addEventListener('pts-navigation-accepted', close);
    media.addEventListener('change', resize);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('pts-navigation-accepted', close);
      media.removeEventListener('change', resize);
    };
  }, []);

  const dismiss = () => {
    if (document.querySelector(PROMPT_SELECTOR)) return;
    desired.current = false;
    setOpen(false);
    if (trigger.current?.getClientRects().length) trigger.current.focus();
  };

  return <>
    <BsButtonControl ref={trigger} variant="secondary" className="app-mobile-navigation-toggle"
      aria-expanded={open && !suspended} aria-haspopup="dialog"
      aria-label={text('OpenNavigation', 'Open navigation')} onClick={() => {
        if (!matchMedia(MOBILE_NAVIGATION).matches || document.querySelector(PROMPT_SELECTOR)) return;
        desired.current = true;
        setOpen(true);
      }}><Menu size={20} /></BsButtonControl>
    <BsDialogBox isOpen={open && desired.current && !suspended} manageFocus closeOnBackdrop
      panelClassName="app-mobile-navigation" title={text('MainNavigation', 'Main navigation')}
      message="" buttonConfig={[]} onClose={dismiss} onConfirm={() => undefined} footerContent={null}>
      {children}
    </BsDialogBox>
  </>;
}
