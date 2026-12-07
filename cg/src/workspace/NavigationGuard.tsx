import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Modal from '../components/ui/Modal';

export interface GuardDocument {
  dirty: boolean;
  busy?: boolean;
  saveDraft: () => boolean | Promise<boolean>;
  discard: () => boolean | Promise<boolean>;
}

interface GuardContext {
  register: (document: GuardDocument | null) => void;
  proceed: (action: () => void) => void;
  isBlocked: () => boolean;
}

const Context = createContext<GuardContext>({ register: () => { }, proceed: (action) => action(), isBlocked: () => false });

export function useNavigationGuard() {
  return useContext(Context);
}

export function useGuardDocument(document: GuardDocument, enabled = true) {
  const { register } = useNavigationGuard();
  useLayoutEffect(() => {
    if (!enabled) return;
    register(document);
    return () => register(null);
  });
}

export function NavigationGuardProvider({ children }: { children: ReactNode }) {
  const current = useRef<GuardDocument | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const register = (document: GuardDocument | null) => { current.current = document; };
  const isBlocked = () => !!(pending.current || current.current?.dirty || current.current?.busy);
  const proceed = (action: () => void) => {
    if (pending.current || current.current?.busy) return;
    if (!current.current?.dirty) { action(); return; }
    pending.current = action;
    setError('');
    setOpen(true);
  };
  const cancel = () => {
    if (working) return;
    pending.current = null;
    setOpen(false);
  };
  const resolve = async (save: boolean) => {
    setWorking(true);
    try {
      const document = current.current;
      const ok = document && await (save ? document.saveDraft() : document.discard());
      if (!ok) { setError('Changes could not be saved or discarded.'); return; }
      const action = pending.current;
      pending.current = null;
      setOpen(false);
      action?.();
    } catch {
      setError('Changes could not be saved or discarded.');
    } finally {
      setWorking(false);
    }
  };
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (current.current?.dirty || current.current?.busy) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);
  return (
    <Context.Provider value={{ register, proceed, isBlocked }}>
      {children}
      {open && (
        <Modal compact labelId="workspace-unsaved-title" onClose={cancel}>
          <div className="modal-head"><h3 id="workspace-unsaved-title">Unsaved changes</h3></div>
          <div className="dialog-body">
            <p>Save your changes before leaving this page?</p>
            {error && <p role="alert" className="ws-error">{error}</p>}
          </div>
          <div className="modal-foot">
            <button className="btn" disabled={working} onClick={cancel}>Cancel</button>
            <button className="btn" disabled={working} onClick={() => void resolve(false)}>Don't Save</button>
            <button className="btn primary" disabled={working} onClick={() => void resolve(true)}>Save Draft</button>
          </div>
        </Modal>
      )}
    </Context.Provider>
  );
}
