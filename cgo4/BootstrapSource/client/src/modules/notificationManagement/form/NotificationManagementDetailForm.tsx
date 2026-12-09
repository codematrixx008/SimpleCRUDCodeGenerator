import { useNotificationLabels } from '../../../app/notifications/notificationLabels';
import { type ReactNode } from 'react';
import { BsFieldScope, BsInputControl, BsPageColumn, BsPageColumns, BsSectionForm, BsTextAreaControl, useBsMessages } from 'my-bs-controls';
import type { PublishedNotice } from '../data/publishingApi';

export function NotificationManagementDetailForm({ item, sent = false, actions }: { item: PublishedNotice; sent?: boolean; actions?: ReactNode }) {
  const t = useBsMessages();
  const label = useNotificationLabels();
  return <BsFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
    <BsPageColumns layout="grid">
      <BsPageColumn xl={6}>
        <BsSectionForm sectionId={sent ? 'sent-notification-information' : 'notification-management-information'} appSectionId={sent ? 230801 : 240201} bodyClassName="app-section-fields" title={t("NotificationWorkspaceNotificationInformation", "Notification Information")} defaultOpen collapsible>
          <BsPageColumns layout="grid" responsive="container">
            <BsPageColumn span={12}>
              <BsInputControl label={t("Id", "ID")} value={item.id} readOnly />
              <BsInputControl label={t("Subject", "Subject")} value={item.subject ?? '—'} readOnly />
              <BsInputControl label={t("NotificationWorkspaceCategory", "Category")} value={item.category ?? '—'} readOnly />
              <BsInputControl label={t("Severity", "Severity")} value={label(item.severity)} readOnly />
              <BsInputControl label={t("NotificationWorkspaceSenderId", "Sender ID")} value={String(item.senderUserId ?? t("NotificationWorkspaceSystem", "System"))} readOnly />
            </BsPageColumn>
          </BsPageColumns>
        </BsSectionForm>
      </BsPageColumn>
      <BsPageColumn xl={6}>
        <BsSectionForm sectionId={sent ? 'sent-notification-policy' : 'notification-management-policy'} appSectionId={sent ? 230802 : 240202} bodyClassName="app-section-fields" title={t("NotificationWorkspacePolicySnapshot", "Policy snapshot")} defaultOpen collapsible>
          <BsPageColumns layout="grid" responsive="container">
            <BsPageColumn span={12}>
              <BsInputControl label={t("NotificationWorkspaceLockMode", "Lock mode")} value={label(item.lockMode)} readOnly />
              {item.lockMode === 'ModuleWriteLock' && <BsInputControl label={t('NotificationLockModule', 'Locked module')} value={t(`NotificationScope${item.lockModule}`, item.lockModule ?? '—')} readOnly />}
              <BsInputControl label={t("NotificationWorkspacePolicyVersion", "Policy version")} value={item.policyVersion} readOnly />
              <BsInputControl label={t("NotificationWorkspaceMaximumPostpones", "Maximum postpones")} value={String(item.maxPostpones)} readOnly />
              <BsInputControl label={t("NotificationWorkspaceStartsUtc", "Starts (UTC)")} value={item.startsUtc} readOnly />
              <BsInputControl label={t("NotificationWorkspaceExpiresUtc", "Expires (UTC)")} value={item.expiresUtc ?? t("NotificationWorkspaceNoExpiry", "No expiry")} readOnly />
            </BsPageColumn>
          </BsPageColumns>
        </BsSectionForm>
      </BsPageColumn>
    </BsPageColumns>
    <BsSectionForm sectionId={sent ? 'sent-notification-message' : 'notification-management-message'} appSectionId={sent ? 230803 : 240203} bodyClassName="app-section-fields" title={t("LogMessage", "Message")} defaultOpen collapsible>
      <BsPageColumns layout="grid" responsive="container">
        <BsPageColumn span={12}>
          <BsTextAreaControl label={t("LogMessage", "Message")} value={item.customMessage ?? t("NotificationWorkspaceSystemGeneratedTemplate", "System-generated template")} readOnly rows={5} />
          {actions}
        </BsPageColumn>
      </BsPageColumns>
    </BsSectionForm>
  </BsFieldScope>;
}
