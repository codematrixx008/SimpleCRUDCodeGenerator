import type { SchemaFormFieldInput } from 'my-bs-controls/forms';

/** Diagnostic display fields are virtual presentation values, not writable columns. */
export type LogDisplayValues = Record<string, string>;

const display = (ColumnName: string, ColumnHeader: string, LabelKey: string): SchemaFormFieldInput<LogDisplayValues> => ({
  ColumnName, ColumnHeader, LabelKey, ControlType: 'ROV', IsReadOnly: true, IsVirtual: true,
});

export const LOG_INFORMATION_SCHEMA = [
  display('id', 'Log ID', 'LogId'),
  display('eventId', 'Event ID', 'EventId'),
  display('localTime', 'Created At', 'LogTime'),
  display('createdUtc', 'UTC time', 'LogsUtcTime'),
  display('application', 'Application', 'Application'),
  display('eventKind', 'Event kind', 'EventKind'),
  display('severity', 'Severity', 'Severity'),
  display('module', 'Module', 'Module'),
  display('source', 'Source', 'LogSource'),
  display('userId', 'User ID', 'UserId'),
  display('requestId', 'Request ID', 'RequestId'),
  { ...display('message', 'Message', 'LogMessage'), ControlType: 'TXA' },
  { ...display('exception', 'Saved exception', 'SavedException'), ControlType: 'TXA' },
  { ...display('otherInfo', 'Saved context', 'SavedContext'), ControlType: 'TXA' },
] as const;

export const LOG_REQUEST_SCHEMA = [
  display('httpMethod', 'HTTP Method', 'HttpMethod'),
  display('route', 'Route', 'Route'),
  display('statusCode', 'HTTP Status', 'HttpStatus'),
  display('durationMs', 'Duration (ms)', 'DurationMs'),
  display('outcome', 'Outcome', 'Outcome'),
  display('relatedLogId', 'Log ID', 'LogId'),
] as const;
