/** Independent, same-origin process and SQL readiness probes; never use accountFetch or CSRF. */
export type HealthProbeOutcome = 'online' | 'offline' | 'service-unavailable';
export interface ApiProbeOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function readProbe(response: Response): Promise<Record<string, unknown> | undefined> {
  if (response.redirected || response.status !== 200 || !response.ok ||
      !response.headers.get('content-type')?.toLowerCase().includes('application/json')) return undefined;
  const value: unknown = await response.json();
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export async function probeApiHealth(options: ApiProbeOptions = {}): Promise<HealthProbeOutcome> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
  const abort = () => controller.abort();
  options.signal?.addEventListener('abort', abort, { once: true });
  const request = options.fetchImpl ?? fetch;
  const headers: RequestInit = { credentials: 'same-origin', cache: 'no-store', signal: controller.signal };
  try {
    if (options.signal?.aborted) return 'offline';
    // Native fetch prevents accountFetch -> monitor -> probe -> monitor recursion.
    const process = await request('/api/health', headers);
    if ((await readProbe(process))?.ok !== true) return 'offline';
    try {
      const readiness = await request('/api/ready', headers);
      const result = await readProbe(readiness);
      return result?.ok === true && result.database === 'connected' ? 'online' : 'service-unavailable';
    } catch {
      // The API process was just reached. A failing SQL probe is not evidence of loss of internet.
      return 'service-unavailable';
    }
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abort);
  }
}
