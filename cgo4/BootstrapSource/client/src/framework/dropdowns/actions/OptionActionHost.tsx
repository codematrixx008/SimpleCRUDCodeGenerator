import { BsDialogBox, useBsMessages } from 'my-bs-controls';
import { createContext, useContext, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { OptionActionSession, type ActionInput, type ActionResult, type ActiveAction, type OptionActionRegistry } from './OptionActionSession';
export interface OptionPopupProps extends ActionInput {
  onComplete: (result: ActionResult) => void;
  onBusyChange: (busy: boolean) => void;
  onDataChanged?: () => void;
  isCurrent?: () => boolean;
}
export type Popup = ComponentType<OptionPopupProps>;
const Context = createContext<OptionActionSession<Popup> | null>(null);
const OccupiedContext = createContext(false);
export function useOptionActionOccupied() { return useContext(OccupiedContext); }
/** Common host integrated with existing overlay ownership and mandatory gates. */
export function OptionActionHost({ registry, children, blocked }: { registry: OptionActionRegistry<Popup>; children: ReactNode; blocked: boolean }) {
  const [active, setActive] = useState<ActiveAction<Popup> | null>(null);
  const [session] = useState(() => new OptionActionSession(registry, setActive));
  const t = useBsMessages();
  useEffect(() => { session.setBlocked(blocked); if (!blocked) session.cancelStale(); });
  useEffect(() => () => session.reset(), [session]);
  const Popup = active?.registration.component;
  const content = active && Popup && <OccupiedContext.Provider value={true}><Popup key={active.id} currentValue={active.origin.currentValue} context={active.origin.context}
    isCurrent={() => session.isActive(active.id)} onComplete={result => session.complete(active.id, result)} onBusyChange={busy => session.setBusy(active.id, busy)} onDataChanged={() => session.markDataChanged(active.id)}/></OccupiedContext.Provider>;
  return <Context.Provider value={session}>{children}
    {!blocked && active?.registration.ownsDialog && content}
    {!blocked && active && Popup && !active.registration.ownsDialog && <BsDialogBox
      isOpen title={t(active.registration.title ?? 'Selection', active.registration.title ?? 'Selection')} message="" buttonConfig={[]} wide manageFocus closeDisabled={active.busy}
      onClose={() => session.cancel(active.id)} onConfirm={() => {}}>
      {content}
    </BsDialogBox>}
  </Context.Provider>;
}
export function useOptionActions() {
  const session = useContext(Context);
  if (!session) throw Error('OptionActionHost is required');
  return session;
}
