import type { SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { CustomSearchDefinition, CustomSearchDraft } from '../../../framework/search/custom/customSearch.types';
import { APPLICATION_LOG_GRID_IDS } from '../config/applicationLog.gridIds';
import { applicationLogService, defaultLogFilters } from '../data/applicationLog.service';
import type { LogFilters } from '../model/ApplicationLogModel';

/** Context filters are virtual: the protected API, not GridId rules, executes them. */
export const APPLICATION_LOG_SEARCH_FORM1_SCHEMA: readonly SchemaFormFieldInput<CustomSearchDraft>[] = [
  { ColumnName: 'fromUtc', ColumnHeader: 'From', LabelKey: 'LogsFrom', ControlType: 'DTM', IsVirtual: true, ValueKind: 'instant', IsRequired: true },
  { ColumnName: 'toUtc', ColumnHeader: 'To', LabelKey: 'LogsTo', ControlType: 'DTM', IsVirtual: true, ValueKind: 'instant', IsRequired: true },
  { ColumnName: 'module', ColumnHeader: 'Module', LabelKey: 'Module', ControlType: 'TXT', IsVirtual: true, Length: 128 },
  { ColumnName: 'logType', ColumnHeader: 'Level', LabelKey: 'LogLevel', ControlType: 'CMB', IsVirtual: true, Clearable: true },
  { ColumnName: 'eventKind', ColumnHeader: 'Event kind', LabelKey: 'EventKind', ControlType: 'TXT', IsVirtual: true, Length: 32 },
  { ColumnName: 'source', ColumnHeader: 'Source', LabelKey: 'LogSource', ControlType: 'TXT', IsVirtual: true, Length: 128 },
  { ColumnName: 'statusCode', ColumnHeader: 'HTTP status', LabelKey: 'HttpStatus', ControlType: 'NUM', IsVirtual: true, Min: 100, Max: 599, Precision: 0 },
  { ColumnName: 'userId', ColumnHeader: 'User ID', LabelKey: 'UserId', ControlType: 'NUM', IsVirtual: true, Min: 1, Max: 2147483647, Precision: 0 },
  { ColumnName: 'search', ColumnHeader: 'Message / Request ID', LabelKey: 'LogSearch', ControlType: 'TXT', IsVirtual: true, Length: 200 },
];

export function toLogFilters(draft: CustomSearchDraft): LogFilters {
  return { fromUtc: draft.fromUtc, toUtc: draft.toUtc, module: draft.module, source: draft.source,
    search: draft.search, logType: draft.logType, eventKind: draft.eventKind, userId: draft.userId, statusCode: draft.statusCode };
}

export const applicationLogSearchForm1Definition = {
  id: 'application-log-search-1',
  title: 'Application Logs Search',
  titleKey: 'ApplicationLogsSearch',
  gridId: APPLICATION_LOG_GRID_IDS.list,
  initialValues: { fromUtc: '', toUtc: '', module: '', source: '', search: '', logType: '', eventKind: '', userId: '', statusCode: '' },
  fields: [],
  contextAdapter: {
    initialDraft: () => ({ ...defaultLogFilters() }),
    validate: (draft: CustomSearchDraft): Record<string, string> => {
      const filters = toLogFilters(draft);
      const errors: Record<string, string> = {};
      const from = Date.parse(filters.fromUtc);
      const to = Date.parse(filters.toUtc);
      if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || to - from > 31 * 86400000) errors.fromUtc = 'Choose a valid date range of at most 31 days.';
      if (filters.userId && (!/^[1-9]\d*$/.test(filters.userId) || Number(filters.userId) > 2147483647)) errors.userId = 'Enter a valid user ID.';
      if (filters.statusCode && !/^[1-5]\d{2}$/.test(filters.statusCode)) errors.statusCode = 'Enter an HTTP status between 100 and 599.';
      for (const [field, max] of Object.entries({ module: 128, source: 128, eventKind: 32, search: 200 })) {
        if ((draft[field] ?? '').length > max) errors[field] = `Maximum ${max} characters.`;
      }
      if (filters.logType && !['Debug', 'Information', 'Warning', 'Error', 'Critical'].includes(filters.logType)) errors.logType = 'Choose a valid log level.';
      return errors;
    },
    prepare: async (draft: CustomSearchDraft, signal: AbortSignal) => {
      const context = await applicationLogService.apply(toLogFilters(draft), signal);
      return { contextIds: { logQuery: context.token }, expiresUtc: context.expiresUtc };
    },
  },
  loadForm: () => import('./ApplicationLogSearchForm1'),
} satisfies CustomSearchDefinition;
