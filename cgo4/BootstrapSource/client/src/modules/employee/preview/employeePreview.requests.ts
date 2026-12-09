/** Visible subscriber leases only; response caching and transport remain in RTK Query. */
const visible = new Map<string, number>();

export function retainVisiblePreview(identity: string): () => void {
  visible.set(identity, (visible.get(identity) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const count = (visible.get(identity) ?? 1) - 1;
    if (count > 0) visible.set(identity, count);
    else visible.delete(identity);
  };
}

export function hasVisiblePreview(identity: string): boolean {
  return visible.has(identity);
}
