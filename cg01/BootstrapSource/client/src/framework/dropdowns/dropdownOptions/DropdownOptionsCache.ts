import { isSourceOptionItem, queryKey, queryWeight, type OptionQuery, type OptionResult, type OptionTransport, type SourceKey } from './contracts';
const cancelled = () => new DOMException('Option request scope changed.', 'AbortError');
interface Pending {
  key: string; query: OptionQuery; requestKey: string;
  consumers: number; promise: Promise<OptionResult>; resolve: (result: OptionResult) => void; reject: (error: unknown) => void;
}
interface Cached { query: OptionQuery; result: OptionResult; expires: number }
export class DropdownOptionsCache {
  private scope = '';
  private next = 0;
  private cache = new Map<string, Cached>();
  private pending = new Map<string, Pending>();
  private queued: Pending[] = [];
  private scheduled = false;
  private flights = new Map<AbortController, Pending[]>();
  private listeners = new Map<SourceKey, Set<() => void>>();
  constructor(private transport: OptionTransport, private ttlMs = 60_000, private maxEntries = 128) {}
  setScope(scope: string) {
    if (scope === this.scope) return;
    this.scope = scope;
    this.clear();
  }
  clear() {
    this.cache.clear();
    for (const p of this.pending.values()) p.reject(cancelled());
    this.pending.clear(); this.queued = [];
    for (const controller of this.flights.keys()) controller.abort();
    this.flights.clear();
  }
  subscribe(source: SourceKey, refresh: () => void): () => void {
    let set = this.listeners.get(source);
    if (!set) this.listeners.set(source, set = new Set());
    set.add(refresh);
    return () => { set!.delete(refresh); if (!set!.size) this.listeners.delete(source); };
  }
  invalidate(source: SourceKey) {
    const family: SourceKey[] = source === 'State' || source === 'StateByCountry' ? ['State', 'StateByCountry'] :
      source === 'City' || source === 'CityByState' ? ['City', 'CityByState'] : [source];
    for (const [key, c] of this.cache) if (family.includes(c.query.sourceKey)) this.cache.delete(key);
    for (const [key, p] of this.pending) if (family.includes(p.query.sourceKey)) { this.pending.delete(key); p.reject(cancelled()); }
    this.queued = this.queued.filter(p => this.pending.get(p.key) === p);
    for (const [controller, batch] of this.flights) if (batch.every(p => this.pending.get(p.key) !== p)) controller.abort();
    for (const key of family) for (const refresh of this.listeners.get(key) ?? []) refresh();
  }
  get(query: OptionQuery, signal?: AbortSignal): Promise<OptionResult> {
    if (!this.scope || signal?.aborted) return Promise.reject(cancelled());
    // Snapshot mutable form inputs before scheduling a batch.
    query = JSON.parse(JSON.stringify(query)) as OptionQuery;
    if (query.mode === 'search') {
      query.searchText = query.searchText.trim();
      if (query.searchText.length < 2 || query.searchText.length > 128) return Promise.reject(Error('Search requires 2–128 characters.'));
      if (query.limit !== undefined && (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > 100)) return Promise.reject(Error('Invalid search limit.'));
    }
    if (query.mode === 'resolve' && (query.selectedValues.length < 1 || query.selectedValues.length > 100)) return Promise.reject(Error('Invalid resolve count.'));
    const key = queryKey(query);
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) {
      this.cache.delete(key); this.cache.set(key, cached);
      return this.withSignal(Promise.resolve(cached.result), signal);
    }
    let existing = this.pending.get(key);
    if (!existing) {
      let resolve!: Pending['resolve'], reject!: Pending['reject'];
      const promise = new Promise<OptionResult>((yes, no) => { resolve = yes; reject = no; });
      existing = { key, query, consumers: 0, requestKey: `q${++this.next}`, promise, resolve, reject };
      this.pending.set(key, existing); this.queued.push(existing);
      if (!this.scheduled) { this.scheduled = true; queueMicrotask(() => this.flush()); }
    }
    // An aborted consumer must not cancel another consumer of the same batch entry.
    // When the last subscriber goes away, drop the entry and abort an otherwise unused flight.
    const pending = existing;
    pending.consumers++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      signal?.removeEventListener('abort', release);
      pending.consumers--;
      if (pending.consumers !== 0 || this.pending.get(pending.key) !== pending) return;
      this.pending.delete(pending.key);
      this.queued = this.queued.filter(p => p !== pending);
      pending.reject(cancelled());
      for (const [controller, batch] of this.flights) {
        if (batch.every(p => this.pending.get(p.key) !== p)) controller.abort();
      }
    };
    const result = this.withSignal(pending.promise, signal);
    signal?.addEventListener('abort', release, { once: true });
    if (signal?.aborted) release();
    return result.finally(release);
  }
  private withSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return promise;
    return new Promise((resolve, reject) => {
      const abort = () => reject(cancelled());
      signal.addEventListener('abort', abort, { once: true });
      promise.then(value => { signal.removeEventListener('abort', abort); if (!signal.aborted) resolve(value); }, error => {
        signal.removeEventListener('abort', abort); reject(error);
      });
      if (signal.aborted) abort();
    });
  }
  private flush() {
    this.scheduled = false;
    const queue = this.queued; this.queued = [];
    let batch: Pending[] = [], weight = 0;
    for (const p of queue) {
      if (this.pending.get(p.key) !== p) continue;
      const cost = queryWeight(p.query);
      if (batch.length >= 32 || weight + cost > 4000) { void this.send(batch); batch = []; weight = 0; }
      batch.push(p); weight += cost;
    }
    if (batch.length) void this.send(batch);
  }
  private async send(batch: Pending[]) {
    const controller = new AbortController(); this.flights.set(controller, batch);
    try {
      const result = await this.transport(batch.map(p => ({ ...p.query, requestKey: p.requestKey })), controller.signal);
      const map = new Map(result.sources.map(r => [r.requestKey, r]));
      if (map.size !== batch.length || result.sources.length !== batch.length || batch.some(p => map.get(p.requestKey)?.sourceKey !== p.query.sourceKey)) throw Error('Options batch correlation mismatch.');
      for (const p of batch) {
        if (this.pending.get(p.key) !== p) continue;
        const r = map.get(p.requestKey)!;
        if (r.status === 'error') {
          p.reject(typeof r.code === 'string' && typeof r.retryable === 'boolean' ? Object.assign(Error(r.code), { retryable: r.retryable }) : Error('Invalid options error envelope.'));
          continue;
        }
        const limit = p.query.mode === 'list' ? 500 : p.query.mode === 'search' ? p.query.limit ?? 100 : 100;
        if (r.status !== 'ok' || typeof r.hasMore !== 'boolean' || !Array.isArray(r.items) || r.items.length > limit ||
            r.items.some(item => !isSourceOptionItem(item, p.query)) || new Set(r.items.map(item => item.id)).size !== r.items.length) {
          p.reject(Error('Invalid options result envelope.'));
          continue;
        }
        if (p.query.sourceKey !== 'Role') this.cache.set(p.key, { query: p.query, result: r, expires: Date.now() + this.ttlMs });
        while (this.cache.size > this.maxEntries) this.cache.delete(this.cache.keys().next().value!);
        p.resolve(r);
      }
    } catch (error) {
      for (const p of batch) if (this.pending.get(p.key) === p) p.reject(error);
    } finally {
      this.flights.delete(controller);
      for (const p of batch) if (this.pending.get(p.key) === p) this.pending.delete(p.key);
    }
  }
}
