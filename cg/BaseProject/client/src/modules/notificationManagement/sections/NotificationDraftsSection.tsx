import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { draftToolbarIds } from '../config/draftToolbarActions';
import { useMemo } from 'react';
import { BsButtonControl, BsSectionGrid, useBsMessages } from 'my-bs-controls';
import { BsDataGrid, type BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import type { NoticeDraftSummary } from '../data/publishingApi';

interface NotificationDraftsSectionProps {
  drafts: NoticeDraftSummary[];
  selected: string;
  activeRevision: string | null;
  busy: boolean;
  onSelect: (revision: string) => void;
  onLoad: () => void;
  onNew: () => void;
  onRefresh: () => void;
}

export function NotificationDraftsSection({
  drafts,
  selected,
  activeRevision,
  busy,
  onSelect,
  onLoad,
  onNew,
  onRefresh,
}: NotificationDraftsSectionProps) {
  const effectiveActions = useSectionToolbarActionIds('notification-compose-drafts');
  const visible = (id: number) => effectiveActions === undefined || effectiveActions.includes(id);
  const t = useBsMessages();
  const columns = useMemo<BsEnterpriseColumnConfig[]>(
    () => [
      { id: 'subject', field: 'subject', headerName: t('Subject', 'Subject'), width: 320 },
      {
        id: 'updatedUtc',
        field: 'updatedUtc',
        headerName: t('NotificationDraftUpdated', 'Updated At'),
        dataType: 'datetime',
        width: 200,
      },
      {
        id: 'status',
        field: 'status',
        headerName: t('NotificationOpsStatus', 'Status'),
        width: 150,
      },
    ],
    [t],
  );
  const rows = drafts.map((draft) => ({
    id: draft.revision,
    subject: draft.subject || t('NotificationUntitledDraft', 'Untitled draft'),
    updatedUtc: draft.updatedUtc,
    status:
      draft.revision === activeRevision
        ? t('NotificationDraftOpen', 'Open in editor')
        : t('NotificationDraftSaved', 'Saved'),
  }));
  return (
    <BsSectionGrid
      sectionId="notification-compose-drafts"
      appSectionId={240704}
      title={t('NotificationSavedDrafts', 'Saved drafts')}
      rows={rows}
      readOnly
      collapsible
      defaultOpen
      keepMounted
      renderToolbar={() => (
        <div className="app-notification-actions">
          {visible(draftToolbarIds.load) && <BsButtonControl variant="secondary" disabled={busy || !selected} onClick={onLoad}>
            {t('NotificationWorkspaceLoadSavedDraft', 'Load saved draft')}
          </BsButtonControl>}
          {visible(draftToolbarIds.create) && <BsButtonControl variant="secondary" disabled={busy} onClick={onNew}>
            {t('NotificationNewDraft', 'New draft')}
          </BsButtonControl>}
          {visible(draftToolbarIds.refresh) && <BsButtonControl variant="secondary" disabled={busy} onClick={onRefresh}>
            {t('NotificationRefreshDrafts', 'Refresh drafts')}
          </BsButtonControl>}
        </div>
      )}
      renderGrid={() => (
        <BsDataGrid
          mode="list"
          fillViewport={false}
          columns={columns}
          rows={rows}
          selectedRowKeys={selected ? [selected] : []}
          onSelectedRowKeysChange={(keys) => {
            if (!busy) onSelect(keys.length === 1 ? String(keys[0]) : '');
          }}
          config={{
            mode: 'client-pagination',
            readOnly: true,
            showToolbar: false,
            rowClickSelection: true,
            pageSize: 10,
            features: {
              editing: false,
              importing: false,
              exporting: false,
              printing: false,
              rowContextMenu: false,
            },
          }}
        />
      )}
    />
  );
}
