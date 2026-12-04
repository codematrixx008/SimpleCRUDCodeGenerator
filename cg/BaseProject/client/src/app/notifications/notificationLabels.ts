import { useCallback } from 'react';
import { useBsMessages } from 'my-bs-controls';

const labels: Record<string, [string, string]> = {
  Normal: ["NotificationSeverityNormal", "Normal"],
  Broadcast: ["NotificationSeverityBroadcast", "Broadcast"],
  Warning: ["NotificationSeverityWarning", "Warning"],
  CriticalL1: ["NotificationSeverityCriticalL1", "Critical L1"],
  CriticalL2: ["NotificationSeverityCriticalL2", "Critical L2"],
  CriticalL3: ["NotificationSeverityCriticalL3", "Critical L3"],
  None: ["None", "None"],
  ModuleWriteLock: ["NotificationWorkspaceModulewritelock", "Module write lock"],
  ApplicationWriteLock: ["NotificationWorkspaceApplicationwritelock", "Application write lock"],
  ApplicationFullLock: ["NotificationWorkspaceApplicationfulllock", "Application full lock"],
  New: ["New", "New"],
  Seen: ["NotificationHistorySeen", "Seen"],
  Clicked: ["NotificationWorkspaceClicked", "Clicked"],
  ActionRequired: ["NotificationWorkspaceActionrequired", "Action required"],
  Resolved: ["NotificationWorkspaceResolved", "Resolved"],
  Closed: ["NotificationHistoryClose", "Closed"],
  Expired: ["NotificationHistoryExpire", "Expired"],
  Scheduled: ["NotificationWorkspaceScheduled", "Scheduled"],
  Pending: ["NotificationWorkspacePending", "Pending"],
  Sent: ["NotificationWorkspaceSent", "Sent"],
  Failed: ["Failed", "Failed"],
  Postponed: ["NotificationPostponed", "Postponed"],
  Read: ["NotificationHistoryRead", "Read"],
  Acknowledged: ["NotificationHistoryAcknowledge", "Acknowledged"],
  InboxChanged: ["NotificationWorkspaceInboxchanged", "Inbox changed"],
  BrowserPush: ["NotificationWorkspaceBrowserpush", "Browser push"],
  Activate: ["NotificationHistoryActivate", "Activated"],
  Wake: ["NotificationHistoryWake", "Postponement ended"],
  Expire: ["NotificationHistoryExpire", "Expired"],
  Click: ["NotificationHistoryClick", "Opened"],
  Close: ["NotificationHistoryClose", "Closed"],
  Acknowledge: ["NotificationHistoryAcknowledge", "Acknowledged"],
  Postpone: ["NotificationHistoryPostpone", "Postponed"],
  Release: ["NotificationHistoryRelease", "Released by administrator"],
  Reminder: ["NotificationHistoryReminder", "Reminder sent"],
  Withdraw: ["NotificationHistoryWithdraw", "Withdrawn by administrator"],
  OfficeAnnouncement: ["NotificationEventAnnouncement", "Office announcement"],
  EmployeeAcknowledgement: ["NotificationEventAcknowledgement", "Acknowledgement"],
  Acknowledgement: ["NotificationEventAcknowledgement", "Acknowledgement"],
  ManagerAssigned: ["NotificationEventManagerAssigned", "Manager assigned"],
  EmployeeManagerAssigned: ["NotificationEventManagerAssigned", "Manager assigned"],
  Cancelled: ["NotificationOpsCancelled", "Cancelled"],
  UserPreferencesChanged: ["NotificationOpsPreferencesChanged", "User preferences changed"],
  Schedule: ["NotificationOpsSchedule", "Schedule"],
  FailedJobs: ["NotificationOpsFailedJobs", "Failed jobs"],
  OldestDueSeconds: ["NotificationOpsAge", "Oldest due (seconds)"],
  Processing: ["NotificationOpsProcessing", "Processing"],
  Legacy: ["NotificationWorkspaceLegacy", "Legacy"],
};

export function useNotificationLabels() {
  const t = useBsMessages();
  return useCallback((value: string) => Object.prototype.hasOwnProperty.call(labels, value) ? t(...labels[value]) : value, [t]);
}

const enumColumns = new Set(['86202', '86203', '86206', '86213', '86303', '86304', '86405', '86505']);

export function useNotificationGridLabels() {
  const label = useNotificationLabels();
  return useCallback((columnId: string, value: string) => enumColumns.has(columnId) ? label(value) : value, [label]);
}
