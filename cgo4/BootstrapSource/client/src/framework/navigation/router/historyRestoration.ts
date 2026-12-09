export interface HistoryRestorationPort {
  address: () => string;
  subscribe: (listener: () => void) => () => void;
}

/** A native POP changes the address before the router can block it. Other hosts do not. */
export function historyRestorationAddress(action: string, source: string, target: string, browser: string): string | null {
  return action === 'POP' && source !== target && browser === target ? source : null;
}

/** Show a blocked POP decision after native history returns to the source URL. */
export function waitForHistoryRestoration(expected: string, signal: AbortSignal, port: HistoryRestorationPort): Promise<void> {
  const aborted = () => new DOMException('Aborted', 'AbortError');
  if (signal.aborted) return Promise.reject(aborted());
  if (port.address() === expected) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    let release = () => {};
    const cleanup = () => { release(); signal.removeEventListener('abort', onAbort); };
    const onAbort = () => { cleanup(); reject(aborted()); };
    const check = () => { if (port.address() === expected) { cleanup(); resolve(); } };
    release = port.subscribe(check);
    signal.addEventListener('abort', onAbort, {once:true});
    if (signal.aborted) onAbort(); else check();
  });
}
