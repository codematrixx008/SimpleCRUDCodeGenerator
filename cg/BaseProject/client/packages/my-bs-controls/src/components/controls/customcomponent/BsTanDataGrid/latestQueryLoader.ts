/**
 * One active remote-grid query per mounted grid. StrictMode effect replays and
 * referentially new but logically identical pagination/filter objects reuse the
 * same promise, including a just-completed result.
 *
 * This is intentionally NOT a cross-navigation cache. A new grid instance,
 * changed query, new dataSource or explicit refreshToken gets a new request.
 */
export function createLatestQueryLoader<Result>() {
  let latest: { source: object; signature: string; promise: Promise<Result> } | null = null;
  return {
    load(source: object, signature: string, perform: () => Promise<Result>): Promise<Result> {
      if (latest?.source === source && latest.signature === signature) return latest.promise;
      const promise = Promise.resolve().then(perform);
      latest = { source, signature, promise };
      return promise;
    },
  };
}
