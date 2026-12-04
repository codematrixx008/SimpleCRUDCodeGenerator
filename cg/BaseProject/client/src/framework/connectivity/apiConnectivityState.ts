/** Pure connectivity state. Neither a failed business request nor a 401 decides API availability. */
export type ApiConnectivityStatus = 'online' | 'checking' | 'offline' | 'service-unavailable';
export interface ApiConnectivitySnapshot {
  status: ApiConnectivityStatus;
  revision: number;
  generation: number;
  lastVerifiedAt: number | null;
}
export type ApiConnectivityAction =
  | { type: 'reset'; revision: number }
  | { type: 'checking'; revision: number; generation: number }
  | { type: 'verified'; revision: number; generation: number; status: 'online' | 'offline' | 'service-unavailable'; at: number };

export function initialApiConnectivity(revision = 0): ApiConnectivitySnapshot {
  return { status: 'online', revision, generation: 0, lastVerifiedAt: null };
}
export function reduceApiConnectivity(state: ApiConnectivitySnapshot, action: ApiConnectivityAction): ApiConnectivitySnapshot {
  if (action.type === 'reset') return initialApiConnectivity(action.revision);
  if (action.revision !== state.revision) return state;
  if (action.type === 'checking') {
    if (action.generation <= state.generation) return state;
    // Preserve a confirmed outage while checking again; no false recovery flicker.
    return { ...state, generation: action.generation,
      status: state.status === 'online' ? 'checking' : state.status };
  }
  if (action.generation !== state.generation) return state;
  return { ...state, status: action.status, lastVerifiedAt: action.at };
}

export function warrantsApiProbe(category: string | undefined, status?: number): boolean {
  return category === 'network' || category === 'timeout' ||
    (category === 'http' && (status === 502 || status === 503 || status === 504));
}
