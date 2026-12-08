import { BsModuleDetailPage, BsSectionForm, useBsPageHeader, useBsMessages } from 'my-bs-controls';
import { NotificationPushSettings } from '../../../app/notifications/NotificationPushSettings';
import { NotificationQuietHoursSettings } from '../../../app/notifications/NotificationQuietHoursSettings';

export default function NotificationPreferencesPage() {
  const t = useBsMessages();
  useBsPageHeader();
  return <BsModuleDetailPage>
    <BsSectionForm title={t("NotificationWorkspaceBrowserAlerts", "Browser Alerts")} sectionId="my-notifications-browser-alerts" appSectionId={230701} defaultOpen collapsible>
      <NotificationPushSettings />
    </BsSectionForm>
    <BsSectionForm title={t("NotificationWorkspaceQuietHours", "Quiet Hours")} sectionId="my-notifications-quiet-hours" appSectionId={230702} defaultOpen collapsible>
      <NotificationQuietHoursSettings />
    </BsSectionForm>
  </BsModuleDetailPage>;
}
