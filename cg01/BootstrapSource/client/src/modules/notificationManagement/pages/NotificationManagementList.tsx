import { useNotificationGridLabels } from '../../../app/notifications/notificationLabels';
import { useBsMessages } from 'my-bs-controls';
import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { NOTIFICATION_MANAGEMENT_GRID_ID } from '../ids';
import { usePublishingAccess } from '../hooks/usePublishingAccess';
import { useNotificationManagementListPage } from '../hooks/useNotificationManagementListPage';

export default function NotificationManagementList() {
  const t = useBsMessages();
  const resolveValueLabel = useNotificationGridLabels();
  const page = useNotificationManagementListPage();
  const gridId = NOTIFICATION_MANAGEMENT_GRID_ID;
  const allowed = usePublishingAccess();
  if (!allowed) return <p role="status">{t("NotificationWorkspaceNotificationPublishingAccessIsRequired", "Notification publishing access is required.")}</p>;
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
      chooserGridName={t("NotificationWorkspaceNotificationManagement", "Notification Management")}
      onOpenRecord={page.open}
      config={{ mode: 'server-pagination', title: t("NotificationWorkspaceNotificationManagement", "Notification Management"), pageSize: 25,
        readOnly: true, showToolbar: false,
        features: { editing: false, importing: false, exporting: false, printing: false, rowContextMenu: false } }}
    />
  );
}
