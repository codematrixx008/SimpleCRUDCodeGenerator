import { useEffect, useState } from 'react';

export type BsBlobLoader = (signal: AbortSignal) => Promise<Blob>;

export const isBsPreviewImage = (blob: Blob) =>
  /^image\/(?:png|jpeg|gif|webp|avif|bmp)$/.test(blob.type);

export function useBsBlobUrl(load?: BsBlobLoader, accepts?: (blob: Blob) => boolean) {
  const [result, setResult] = useState<{
    load: BsBlobLoader;
    signal: AbortSignal;
    accepts: typeof accepts;
    url?: string;
    failed?: true;
  }>();

  useEffect(() => {
    if (!load) return;
    const request = new AbortController();
    let url: string | undefined;
    void (async () => {
      try {
        const blob = await load(request.signal);
        if (request.signal.aborted) return;
        if (accepts && !accepts(blob)) {
          setResult({ load, signal: request.signal, accepts, failed: true });
          return;
        }
        url = URL.createObjectURL(blob);
        setResult({ load, signal: request.signal, accepts, url });
      } catch {
        if (!request.signal.aborted) setResult({ load, signal: request.signal, accepts, failed: true });
      }
    })();
    return () => {
      request.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [load, accepts]);

  const current = load && result?.load === load && result.accepts === accepts && !result.signal.aborted ? result : undefined;
  return { url: current?.url, failed: Boolean(current?.failed), loading: Boolean(load && !current) };
}
