import { useMemo } from 'react';
import type { BsGridByIdClient } from 'my-bs-controls/enterprise-grid';
import { useAppSelector } from '../../../framework/state/hooks';
import { GridQueryProvider } from '../../../framework/gridById/gridQuery.provider';
import { fromNumericSchema, toNumericRequest, toNumericDistinctRequest } from '../../../framework/gridById/gridQuery.mapping';
import { cachedGridWidths, loadGridPreference, saveGridPreference, resetGridPreference } from '../../../framework/gridById/gridQuery.serverPreferences';
import { getAccountSessionRevision } from '../../../framework/userContext/accountSession';

/** Diagnostic rows bypass the shared RTK cache; requests remain session-bound. */
export function useApplicationLogGridClient() {
  const timeZone = useAppSelector((state) => state.preferences.dateTime.timeZone);
  const revision = getAccountSessionRevision();
  return useMemo<BsGridByIdClient>(() => {
    const current = (signal?: AbortSignal) => {
      if (signal?.aborted || revision !== getAccountSessionRevision())
        throw new DOMException('Session changed', 'AbortError');
    };
    return {
      serverManagedDefaults: true,
      configurationKey: `logs:${revision}`,
      async getSchema(id, signal, selected, context) {
        const result = await GridQueryProvider.query(
          toNumericRequest(
            Number(id),
            {
              page: 0,
              pageSize: 1,
              sort: [],
              filters: { columns: {}, advanced: { id: 'root', combinator: 'and', rules: [] } },
              search: '',
            },
            true,
            selected,
            context,
          ),
          signal,
        );
        current(signal);
        if (!result.Schema) throw Error('Missing log grid schema');
        const schema = fromNumericSchema(result.Schema);
        const widths = selected ? {} : cachedGridWidths(Number(id));
        return {
          ...schema,
          schemaVersion: result.SchemaVersion,
          columns: schema.columns.map((column) => ({
            ...column,
            ...(widths[column.id] ? { width: widths[column.id] } : {}),
          })),
        };
      },
      async loadPage(id, request, selected, context, _mode, rowIdField) {
        const result = await GridQueryProvider.query(
          {
            ...toNumericRequest(Number(id), request, false, selected, context),
            TimeZone: timeZone,
          },
          request.signal,
          Number(rowIdField),
        );
        current(request.signal);
        return {
          rows: result.Data.Rows,
          totalCount: result.Data.TotalCount,
          schemaVersion: result.SchemaVersion,
        };
      },
      async loadDistinctValues(id, request, selected, context) {
        const result = await GridQueryProvider.distinct(
          {
            ...toNumericDistinctRequest(Number(id), request, selected, context),
            TimeZone: timeZone,
          },
          request.signal,
        );
        current(request.signal);
        return result;
      },
      getChooserMetadata: (id, signal) => GridQueryProvider.chooserMetadata(Number(id), signal),
      loadPreferences: (id) => { current(); return loadGridPreference(Number(id)); },
      savePreferences: (id, preference) => { current(); return saveGridPreference(Number(id), preference); },
      resetPreferences: (id) => { current(); return resetGridPreference(Number(id)); },
    };
  }, [timeZone, revision]);
}
