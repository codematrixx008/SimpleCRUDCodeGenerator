import { readOnlySectionToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { ActionId } from 'my-bs-controls';
import type { AppModuleDefinition, AppPageDefinition } from '../../framework/registry/moduleTypes';
import { MY_NOTIFICATION_IDS as ID } from './ids';

const list = (id: number, routeKey: string, label: string): AppPageDefinition => ({
  id, routeKey, label, kind: 'list', layout: 'list', styleKey: 'List',
  componentId: `myNotifications.${routeKey}`,
  requiresRecord: false, preloadCollection: false, grid: 'read-only',
  toolbarActionIds: [ActionId.Detail, ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings, ActionId.AdvancedFilter, ActionId.Refresh],
  load: () => import('./pages/MyNotificationsList'),
});

export const myNotificationsModule: AppModuleDefinition = {
  key: 'myNotifications', capability: 'read-only', id: ID.parent,
  routeKey: 'my-notifications', label: 'My Notifications', labelKey: 'MyNotifications',
  dataKey: 'MyNotifications', defaultChildId: ID.inbox, listScope: 'collection',
  useGlobalActions: false, listSearchEnabled: false,
  presentation: { nestedTabs: true },
  loadRecords: () => import('./data/notification.route').then(module => module.notificationRecords),
  children: [
    list(ID.inbox, 'inbox', 'Inbox'),
    { id: ID.detail, routeKey: 'detail', label: 'Detail', kind: 'details',
      componentId: 'myNotifications.detail', requiresRecord: true, useSingleListSelection: true,
      preloadCollection: false, panelClassName: 'bs-page-panel--flush',
      toolbarActionIds: [ActionId.BackToList], load: () => import('./pages/MyNotificationsDetail') },
    list(ID.needsAction, 'needs-action', 'Needs Action'),
    list(ID.postponed, 'postponed', 'Postponed'),
    list(ID.history, 'history', 'History'),
    { id: ID.preferences, routeKey: 'preferences', label: 'Preferences', kind: 'custom',
      componentId: 'myNotifications.preferences', requiresRecord: false, preloadCollection: false,
      toolbar: 'page', load: () => import('./pages/NotificationPreferencesPage') },
    list(ID.sent, 'sent', 'Sent'),
    { id: ID.sentDetail, routeKey: 'sent-detail', label: 'Sent Detail', kind: 'details', componentId: 'myNotifications.sentDetail', sectionToolbarActionIds: { 'sent-notification-recipients': readOnlySectionToolbarActions }, requiresRecord: true, useSingleListSelection: true, preloadCollection: false, toolbarActionIds: [ActionId.BackToList], load: () => import('./pages/MySentNotificationDetail') },
    { id: ID.compose, routeKey: 'compose', label: 'New Notification', kind: 'custom', componentId: 'myNotifications.compose', requiresRecord: false, preloadCollection: false, toolbar: 'page', load: () => import('./pages/MyNotificationComposePage') },
  ],
};
