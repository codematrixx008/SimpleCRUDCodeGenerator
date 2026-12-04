import { useAuth } from '../../../app/auth/AuthProvider';
import { useNotifications } from '../../../app/notifications/NotificationProvider';

export function usePublishingAccess() {
  const { hasRole } = useAuth();
  const { summary } = useNotifications();
  return hasRole('ADMIN') && summary?.publishingAccess === true;
}
