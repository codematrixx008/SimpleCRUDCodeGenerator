export interface PreviewPrefetchPolicy {
  mode: 'off' | 'intent' | 'visible-limited';
  maxConcurrent: number;
  maxNewPerView: number;
  freshSeconds: number;
}

export const DEFAULT_PREVIEW_PREFETCH_POLICY: PreviewPrefetchPolicy = {
  mode: 'off', maxConcurrent: 2, maxNewPerView: 5, freshSeconds: 60,
};

export interface PreviewWarmRequest {
  done: Promise<{ status?: number | string }>;
  abort: () => void;
}

/** The caller owns eligibility, cache identity and actual requests. */
export function createPreviewPrefetchCoordinator<T>(options: {
  policy: PreviewPrefetchPolicy;
  identity: (args: T) => string;
  eligible: (args: T) => boolean;
  fresh: (args: T) => boolean;
  start: (args: T) => PreviewWarmRequest;
  now?: () => number;
}) {
  let generation = 0;
  let view = '';
  let queue: T[] = [];
  const active = new Map<string, PreviewWarmRequest>();
  const used = new Set<string>();
  const denied = new Map<string, number>();
  const now = options.now ?? Date.now;
  const canStart = (args: T, key: string) => options.policy.mode !== 'off' &&
    options.eligible(args) && !options.fresh(args) && !active.has(key) &&
    (denied.get(key) ?? 0) <= now();

  function drain() {
    while (active.size < options.policy.maxConcurrent && queue.length) {
      const args = queue.shift()!;
      const key = options.identity(args);
      if (!canStart(args, key)) continue;
      let request: PreviewWarmRequest;
      try { request = options.start(args); } catch { continue; }
      const epoch = generation;
      active.set(key, request);
      void request.done.then(result => {
        if (epoch === generation && [401, 403, 404].includes(Number(result.status))) {
          denied.set(key, now() + 60000);
          if (denied.size > 200) denied.delete(denied.keys().next().value!);
        }
      }).catch(() => {}).finally(() => {
        if (active.get(key) === request) {
          active.delete(key);
          drain();
        }
      });
    }
  }

  return {
    beginView(key: string) {
      if (view !== key) {
        view = key;
        used.clear();
        queue = [];
      }
    },
    enqueue(args: T) {
      const key = options.identity(args);
      if (!canStart(args, key) || used.has(key) || used.size >= options.policy.maxNewPerView) return false;
      used.add(key);
      queue.push(args);
      drain();
      return true;
    },
    cancel(clearDenials = false, preserveViewBudget = false) {
      generation++;
      queue = [];
      // Some transports are shared with a visible subscriber. Retain their concurrency slot
      // until done settles even when abort only relinquishes the speculative caller.
      for (const request of active.values()) {
        try { request.abort(); } catch { /* Continue cancelling the other requests. */ }
      }
      if (!preserveViewBudget) {
        used.clear();
        view = '';
      }
      if (clearDenials) denied.clear();
    },
    get activeCount() { return active.size; },
    get queuedCount() { return queue.length; },
  };
}
