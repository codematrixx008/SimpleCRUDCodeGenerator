export interface LogFilters {
  fromUtc: string;
  toUtc: string;
  module: string;
  source: string;
  search: string;
  logType: string;
  eventKind: string;
  userId: string;
  statusCode: string;
}
export interface LogQueryContext {
  token: string;
  fromUtc: string;
  toUtc: string;
  highWatermark: string;
  expiresUtc: string;
}
export interface LogRecord {
  id: string;
  eventId: string;
  createdUtc: string;
  application: string;
  eventKind: string;
  logType: string;
  severity: string;
  source: string;
  requestId: string | null;
  userId: number | null;
  module: string | null;
  message: string | null;
  exception: string | null;
  otherInfo: string | null;
  exceptionTruncated: boolean;
  contextTruncated: boolean;
  durationMs: number | null;
  outcome: string | null;
  httpMethod: string | null;
  route: string | null;
  statusCode: number | null;
}
export interface LogDetail {
  log: LogRecord;
  relatedApiRequest: LogRecord | null;
  relatedRequestCount: number;
  timelineToken: string | null;
  partialTimeline: boolean;
  frontendReport: boolean;
}
