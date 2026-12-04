import { useNotificationGridLabels } from '../../../app/notifications/notificationLabels';
import { useBsPageContext, useBsMessages } from 'my-bs-controls';
import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { MY_NOTIFICATION_IDS as ID, MY_NOTIFICATION_GRID_IDS as GRID } from '../ids';
import { useMyNotificationsListPage } from '../hooks/useMyNotificationsListPage';

export default function MyNotificationsList() {
  const t = useBsMessages();
  const resolveValueLabel = useNotificationGridLabels();
  const page = useMyNotificationsListPage();
  const { childId } = useBsPageContext();
  const gridId = childId === ID.sent ? GRID.sent : childId === ID.needsAction ? GRID.needsAction
    : childId === ID.postponed ? GRID.postponed : childId === ID.history ? GRID.history : GRID.inbox;
  return (
    <BsDataGrid
      key={gridId}
      mode="gridId"
      gridId={gridId}
      resolveValueLabel={resolveValueLabel}
      fillViewport
      gridRef={page.gridRef}
      gridState={page.gridState}
      onStateChange={page.onGridStateChange}
      onColumnsReady={page.setColumns}
      onChooseColumnsReady={page.registerChooser}
      enableColumnChooser
      showSelectColumnsTab={false}
      chooserGridName={t("NotificationWorkspaceMyNotifications", "My Notifications")}
      onOpenRecord={page.open}
      config={{ mode: 'server-pagination', title: t("NotificationWorkspaceMyNotifications", "My Notifications"), pageSize: 25,
        readOnly: true, showToolbar: false,
        features: { editing: false, importing: false, exporting: false, printing: false, rowContextMenu: false } }}
    />
  );
}
