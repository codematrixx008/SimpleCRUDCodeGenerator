import { applicationLogApi } from './applicationLog.api';
import type { LogFilters } from '../model/ApplicationLogModel';

export function defaultLogFilters(): LogFilters {
  const now = Date.now();
  return {
    fromUtc: new Date(now - 86400000).toISOString(),
    toUtc: new Date(now).toISOString(),
    module: '',
    source: '',
    search: '',
    logType: '',
    eventKind: '',
    userId: '',
    statusCode: '',
  };
}
export function validateLogFilters(filters: LogFilters): boolean {
  const from = Date.parse(filters.fromUtc),
    to = Date.parse(filters.toUtc);
  return (
    Number.isFinite(from) &&
    Number.isFinite(to) &&
    from < to &&
    to - from <= 31 * 86400000 &&
    (!filters.userId ||
      (/^[1-9]\d*$/.test(filters.userId) && Number(filters.userId) <= 2147483647)) &&
    (!filters.statusCode || /^[1-5]\d{2}$/.test(filters.statusCode))
  );
}
export const applicationLogService = {
  ...applicationLogApi,
  async apply(filters: LogFilters, signal: AbortSignal) {
    if (!validateLogFilters(filters))
      throw Error('Choose a valid UTC range of at most 31 days, account ID and HTTP status.');
    return applicationLogApi.context(filters, signal);
  },
};
