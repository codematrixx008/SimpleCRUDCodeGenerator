import { apiRequest } from '../../../framework/data/api/crudApi';
import { getAccountSessionRevision } from '../../../framework/userContext/accountSession';
import type {
  LogFilters,
  LogQueryContext,
  LogDetail,
} from '../model/ApplicationLogModel';

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const revision = getAccountSessionRevision();
  const result = await apiRequest<T>(`/application-logs/${path}`, 'GET', undefined, { signal });
  if (signal.aborted || revision !== getAccountSessionRevision())
    throw new DOMException('Session changed', 'AbortError');
  return result;
}
export const applicationLogApi = {
  access: (signal: AbortSignal) => read<{ allowed: boolean }>('access', signal),
  context: (filters: LogFilters, signal: AbortSignal) => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ''));
    return read<LogQueryContext>(`context?${query}`, signal);
  },
  reference: (id: string, signal: AbortSignal) =>
    read<{ id: string }>(`${encodeURIComponent(id)}/reference`, signal),
  detail: (id: string, signal: AbortSignal) => read<LogDetail>(encodeURIComponent(id), signal),
};
