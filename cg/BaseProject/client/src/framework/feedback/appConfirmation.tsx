import { useEffect, useState, useSyncExternalStore } from 'react';
import { BsButtonControl, BsDialogBox, useBsMessages } from 'my-bs-controls';

type Request = { message: string; information: boolean; resolve: (value: boolean) => void };
let current: Request | null = null;
let hosts = 0;
const listeners = new Set<(request: Request | null) => void>();
function resolve(value: boolean) {
  const request = current;
  current = null;
  listeners.forEach(listener => listener(null));
  request?.resolve(value);
}
/** Repeated clicks cannot queue duplicate mutations; no host fails closed. */
export function confirmApp(message: string): Promise<boolean> {
  if (current || hosts === 0) return Promise.resolve(false);
  return new Promise<boolean>(done => { current = { message, information: false, resolve: done }; listeners.forEach(listener => listener(current)); });
}
export function informApp(message: string): void {
  if (current || hosts === 0) return;
  current = { message, information: true, resolve: () => undefined };
  listeners.forEach(listener => listener(current));
}
export function useAppConfirmationPending() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => Boolean(current), () => false);
}
export function AppConfirmationHost() {
  const text = useBsMessages();
  const [request, setRequest] = useState<Request | null>(current);
  useEffect(() => { hosts++; listeners.add(setRequest); return () => { listeners.delete(setRequest); hosts--; resolve(false); }; }, []);
  let message = request?.message ?? '';
  const discard = /^Discard unsaved (.+) changes\?$/.exec(message);
  const deletion = /^Delete (\d+) (?:selected )?(.*?) ?(?:record\(s\)|Choice\(s\))\?$/.exec(message);
  if (discard) message = text('DiscardChangesForModule', 'Discard unsaved {{module}} changes?', { module: text(discard[1], discard[1]) });
  if (deletion) message = text('ConfirmDeleteRecords', 'Delete {{count}} selected {{module}} records?', { count: Number(deletion[1]), module: text(deletion[2] || 'Records', deletion[2] || 'records') });
  if (message.startsWith('Save or Update the ')) message = text('SaveSectionChangesBeforeLeaving', 'Save changes in the section editor before leaving this page.');
  return <BsDialogBox isOpen={Boolean(request)} manageFocus panelClassName="app-confirmation-dialog"
    title={request?.information ? text('Information', 'Information') : text('ConfirmAction', 'Confirm action')}
    message={message} buttonConfig={[]} onClose={() => resolve(false)} onCancel={() => resolve(false)} onConfirm={() => resolve(true)}
    footerContent={<div className="app-actions">
      {!request?.information && <BsButtonControl variant="secondary" onClick={() => resolve(false)}>{text('Cancel', 'Cancel')}</BsButtonControl>}
      <BsButtonControl variant="primary" onClick={() => resolve(true)}>{request?.information ? text('OK', 'OK') : text('Confirm', 'Confirm')}</BsButtonControl>
    </div>} />;
}
