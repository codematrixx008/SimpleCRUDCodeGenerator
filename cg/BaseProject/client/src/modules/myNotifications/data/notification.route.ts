import { getPublishedNotice } from '../../notificationManagement/data/publishingApi';
import { MY_NOTIFICATION_IDS as ID } from '../ids';
import { getNotificationDetail } from '../../../app/notifications/notificationApi';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const notificationRecords: ModuleRecordAdapter = {
  ensure: (environment, id, signal) => environment.target.childId === ID.sentDetail
    ? getPublishedNotice(id, true, signal ?? AbortSignal.timeout(15_000))
    : getNotificationDetail(id, signal ?? AbortSignal.timeout(15_000)),
};
