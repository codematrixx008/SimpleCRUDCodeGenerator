import { initialApiConnectivity, reduceApiConnectivity, warrantsApiProbe,
  type ApiConnectivitySnapshot } from './apiConnectivityState';
import { probeApiHealth, type HealthProbeOutcome } from './apiHealthProbe';

/** Stateless event name; no resource mutation or network replay is attached to a recovery event. */
export const API_RECOVERED_EVENT = 'pts-office-api-recovered';
export interface ObservedApiRequest {
  revision: number;
  category?: string;
  status?: number;
  path: string;
  aborted?: boolean;
  successful?: boolean;
}

/** One observer for all authenticated API traffic. Never owns cookies or an application write. */
export class ApiConnectivityMonitor {
  private state: ApiConnectivitySnapshot = initialApiConnectivity();
  private listeners = new Set<() => void>();
  private active = false;
  private pending: Promise<void> | undefined;
  private abort: AbortController | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryCount = 0;
  private sequence = 0;
  private readonly probe: (signal: AbortSignal) => Promise<HealthProbeOutcome>;
  constructor(probe: (signal: AbortSignal) => Promise<HealthProbeOutcome> = signal => probeApiHealth({ signal })) {
    this.probe = probe;
  }
  getSnapshot = (): ApiConnectivitySnapshot => this.state;
  subscribe = (notify: () => void): (() => void) => {
    this.listeners.add(notify);
    return () => this.listeners.delete(notify);
  };
  private update(next: ApiConnectivitySnapshot) {
    if (next === this.state) return;
    this.state = next;
    this.listeners.forEach(notify => notify());
  }
  start(revision: number) {
    this.active = true;
    if (this.state.revision !== revision) this.reset(revision);
  }
  stop() {
    this.active = false;
    this.cancelWork();
  }
  /** Called for every account change, including logout; drops stale in-flight results. */
  reset(revision: number) {
    this.cancelWork();
    this.sequence++;
    this.retryCount = 0;
    this.update(reduceApiConnectivity(this.state, { type: 'reset', revision }));
  }
  private cancelWork() {
    this.abort?.abort();
    this.abort = undefined;
    this.pending = undefined;
    if (this.retryTimer !== undefined) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
  }
  observe(request: ObservedApiRequest) {
    if (!this.active || request.revision !== this.state.revision || request.aborted ||
      !request.path.startsWith('/api/') || request.path === '/api/health' || request.path === '/api/ready' ||
      request.path === '/api/diagnostics/client-errors') return;
    if (request.successful) {
      // A random route success can suggest a retry, but may not clear a verified outage by itself.
      if (this.state.status !== 'online' && this.state.status !== 'checking') void this.retry();
      return;
    }
    if (warrantsApiProbe(request.category, request.status)) void this.retry();
  }
  retry(): Promise<void> {
    if (!this.active) return Promise.resolve();
    if (this.pending) return this.pending;
    if (this.retryTimer !== undefined) { clearTimeout(this.retryTimer); this.retryTimer = undefined; }
    const revision = this.state.revision;
    const generation = ++this.sequence;
    const abort = new AbortController();
    this.abort = abort;
    this.update(reduceApiConnectivity(this.state, { type: 'checking', revision, generation }));
    const pending = (async () => {
      let status: HealthProbeOutcome;
      try { status = await this.probe(abort.signal); } catch { status = 'offline'; }
      if (!this.active || abort.signal.aborted || revision !== this.state.revision || generation !== this.sequence) return;
      const prior = this.state.status;
      this.update(reduceApiConnectivity(this.state, { type: 'verified', revision, generation, status, at: Date.now() }));
      if (status === 'online') {
        this.retryCount = 0;
        // Consumers decide which *read-only* resources to revalidate; never replay uncertain writes.
        if (prior === 'offline' || prior === 'service-unavailable') {
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(API_RECOVERED_EVENT, { detail: { revision } }));
        }
      } else {
        const wait = Math.min(30_000, 1500 * 2 ** Math.min(this.retryCount++, 5));
        this.retryTimer = setTimeout(() => {
          this.retryTimer = undefined;
          if (this.active && this.state.revision === revision) void this.retry();
        }, wait);
      }
    })();
    this.pending = pending;
    void pending.finally(() => { if (this.pending === pending) this.pending = undefined; if (this.abort === abort) this.abort = undefined; });
    return pending;
  }
}
export const apiConnectivityMonitor = new ApiConnectivityMonitor();
