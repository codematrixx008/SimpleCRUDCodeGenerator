import { BsSectionGrid, useBsMessages } from 'my-bs-controls';
import { useRetainedGridView } from '../../../framework/gridById/useRetainedGridView';
import { BsDataGrid, BsGridByIdProvider } from 'my-bs-controls/enterprise-grid';
import { APPLICATION_LOG_GRID_IDS } from '../config/applicationLog.gridIds';
import { useApplicationLogGridClient } from '../data/applicationLogGrid.provider';
import { useApplicationLogGridRenderers } from '../hooks/useApplicationLogGridRenderers';
export function LogRequestTimelineSection({
  token,
  onOpen,
  onFailure,
}: {
  token: string | null;
  onOpen: (id: string) => void;
  onFailure?: (error: unknown) => void;
}) {
  const t = useBsMessages();
  const client = useApplicationLogGridClient();
  const renderers = useApplicationLogGridRenderers();
  const [state, setState] = useRetainedGridView(APPLICATION_LOG_GRID_IDS.timeline, {});
  return (
    <BsSectionGrid
      appSectionId={200204}
      sectionId="application-log-timeline"
      title={t('RequestTimeline', 'Request Timeline')}
      rows={[]}
      readOnly
      defaultOpen
      collapsible
      keepMounted
      renderGrid={() => (
        <>
          <p>
            {t(
              'PartialTimelineNote',
              'Partial timeline: only retained, saved events are shown. Method entry/exit events require method tracking to have been enabled.',
            )}
          </p>
          {token ? (
            <BsGridByIdProvider client={client}>
              <BsDataGrid
                mode="gridId"
                gridId={APPLICATION_LOG_GRID_IDS.timeline}
                contextIds={{ logQuery: token }}
                viewportScopeKey="request-timeline"
                fillViewport={false}
                gridState={state}
                onStateChange={setState}
                enableColumnChooser
                showSelectColumnsTab
                onOpenRecord={onOpen}
                onSchemaFailure={onFailure}
                onPageError={({ error }) => onFailure?.(error)}
                renderers={renderers}
                config={{ mode: 'server-pagination', pageSize: 25, pageSizeOptions: [10, 25, 50, 100], readOnly: true, showToolbar: true, density: 'compact', height: 360,
                  emptyText: t('NoLogEvents', 'No log events match these filters.'),
                  features: { editing: false, importing: false, exporting: false, printing: false, rowContextMenu: false } }}
              />
            </BsGridByIdProvider>
          ) : (
            <p>
              {t(
                'TimelineUnavailable',
                'No Request ID was saved; a correlated timeline is unavailable.',
              )}
            </p>
          )}
        </>
      )}
    />
  );
}
