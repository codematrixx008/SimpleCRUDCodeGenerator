import { useBsMessages } from 'my-bs-controls';
import type { NotificationItem } from './notificationApi';

export function useNotificationMessage() {
  const text = useBsMessages();
  return (item: NotificationItem) => {
    if (item.customMessage) return item.customMessage;
    if (item.messageVersion !== 1) return text('NotificationUnknown', 'A notification is available.');
    switch (item.messageKey) {
      case 'NotificationManagerAssigned':
        return text('NotificationManagerAssigned', 'You were assigned as manager for {{name}}.', { name: item.relatedEntityName ?? '' });
      case 'NotificationOfficeNotice':
        return text('NotificationOfficeNotice', 'You have an office announcement.');
      case 'NotificationEmployeeAcknowledgement':
      case 'NotificationAcknowledgement':
        return text('NotificationAcknowledgement', 'Acknowledge this notice to continue using the affected application features.');
      default:
        return text('NotificationUnknown', 'A notification is available.');
    }
  };
}
