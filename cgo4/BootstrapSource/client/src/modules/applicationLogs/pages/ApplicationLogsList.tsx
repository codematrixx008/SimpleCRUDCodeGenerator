import { BsDataGrid, BsGridByIdProvider } from 'my-bs-controls/enterprise-grid';
import { useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { APPLICATION_LOG_GRID_IDS } from '../config/applicationLog.gridIds';
import { useApplicationLogGridClient } from '../data/applicationLogGrid.provider';
import { useApplicationLogGridRenderers } from '../hooks/useApplicationLogGridRenderers';
import { useApplicationLogsListPage } from '../hooks/useApplicationLogsListPage';
import '../config/ApplicationLogs.css';

export default function ApplicationLogsList() {
  const page = useApplicationLogsListPage();
  const t = useBsMessages();
  const client = useApplicationLogGridClient();
  const renderers = useApplicationLogGridRenderers();

  return (
    <>
      {page.error != null && <ApiErrorState error={page.error} retry={page.refresh} />}
      {!page.token && page.busy && <p role="status">{t('LoadingLogs', 'Loading logs…')}</p>}
      {page.token && (
        <BsGridByIdProvider client={client}>
          <BsDataGrid
            key={page.token}
            mode="gridId"
            gridId={APPLICATION_LOG_GRID_IDS.list}
            contextIds={{ logQuery: page.token }}
            viewportScopeKey={page.viewportQueryKey}
            fillViewport
            gridRef={page.gridRef}
            gridState={page.gridState}
            onStateChange={page.onGridStateChange}
            onColumnsReady={page.setColumns}
            onChooseColumnsReady={page.registerChooser}
            enableColumnChooser
            showSelectColumnsTab={false}
            chooserGridName={t('ApplicationLogs', 'Application Logs')}
            onOpenRecord={page.open}
            onSchemaFailure={page.onAccessFailure}
            onPageError={({ error }) => page.onAccessFailure(error)}
            renderers={renderers}
            config={{
              mode: 'server-pagination',
              title: t('ApplicationLogs', 'Application Logs'),
              pageSize: 25,
              pageSizeOptions: [10, 25, 50, 100],
              readOnly: true,
              showToolbar: false,
              density: 'compact',
              cellVerticalAlign: 'middle',
              emptyText: t('NoLogEvents', 'No log events match these filters.'),
              features: { editing: false, importing: false, exporting: false, printing: false, rowContextMenu: false },
            }}
          />
        </BsGridByIdProvider>
      )}
    </>
  );
}
