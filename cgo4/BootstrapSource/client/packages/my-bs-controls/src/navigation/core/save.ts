/** One in-flight persistence operation, shared by button and navigation Save. */
export class BsAsyncSaveGate {
  private pending: Promise<boolean> | null = null;
  get busy(): boolean { return this.pending !== null; }
  run(operation: () => boolean | Promise<boolean>, onError?: (error: unknown) => void): Promise<boolean> {
    if (this.pending) return this.pending;
    const work = Promise.resolve().then(operation).catch(error => { onError?.(error); return false; });
    const result = work.finally(() => { if (this.pending === result) this.pending = null; });
    this.pending = result;
    return result;
  }
}
export function hasFormChanges(original: Record<string, unknown>, edited: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(original), ...Object.keys(edited)]);
  return [...keys].some(key => String(original[key] ?? '') !== String(edited[key] ?? ''));
}
export function attachDirtyBeforeUnload(isDirty: () => boolean,
  host: Pick<Window, 'addEventListener' | 'removeEventListener'>): () => void {
  const listener = (event: BeforeUnloadEvent) => { if (isDirty()) { event.preventDefault(); event.returnValue = ''; } };
  host.addEventListener('beforeunload', listener);
  return () => host.removeEventListener('beforeunload', listener);
}
