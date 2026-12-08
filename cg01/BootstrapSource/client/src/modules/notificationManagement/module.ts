import { draftToolbarActions } from './config/draftToolbarActions';
import { readOnlySectionToolbarActions } from '../../framework/pageFramework/toolbar/toolbarDefaults';
import { ActionId } from 'my-bs-controls';
import type { AppModuleDefinition } from '../../framework/registry/moduleTypes';
import { NOTIFICATION_MANAGEMENT_IDS as ID } from './ids';

export const notificationManagementModule: AppModuleDefinition = {
  key: 'notificationManagement', capability: 'read-only', id: ID.parent,
  routeKey: 'notification-management', label: 'Notification Management', labelKey: 'NotificationManagement',
  dataKey: 'NotificationManagement', defaultChildId: ID.list, listScope: 'collection',
  useGlobalActions: false, listSearchEnabled: false, presentation: { nestedTabs: true },
  loadRecords: () => import('./data/notification.route').then(module => module.publishedRecords),
  children: [
    { id: ID.list, routeKey: 'list', label: 'List', kind: 'list', layout: 'list', styleKey: 'List', componentId: 'notificationManagement.list',
      requiresRecord: false, preloadCollection: false, grid: 'read-only',
      toolbarActionIds: [ActionId.Detail, ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings, ActionId.AdvancedFilter, ActionId.Refresh],
      load: () => import('./pages/NotificationManagementList') },
    { id: ID.detail, routeKey: 'detail', label: 'Detail', kind: 'details', componentId: 'notificationManagement.detail', requiresRecord: true,
      useSingleListSelection: true, preloadCollection: false, toolbarActionIds: [ActionId.BackToList], load: () => import('./pages/NotificationManagementDetail') },
    { id: ID.recipients, routeKey: 'recipients', label: 'Recipients', kind: 'details', componentId: 'notificationManagement.recipients', requiresRecord: true,
      sectionToolbarActionIds: { 'notification-management-recipients': readOnlySectionToolbarActions },
      useSingleListSelection: true, preloadCollection: false, toolbar: 'page', load: () => import('./pages/NotificationRecipientsPage') },
    { id: ID.activity, routeKey: 'activity', label: 'Activity', kind: 'details', componentId: 'notificationManagement.activity', requiresRecord: true,
      sectionToolbarActionIds: { 'notification-management-activity': readOnlySectionToolbarActions },
      useSingleListSelection: true, preloadCollection: false, toolbar: 'page', load: () => import('./pages/NotificationActivityPage') },
    { id: ID.delivery, routeKey: 'delivery', label: 'Delivery', kind: 'custom', componentId: 'notificationManagement.delivery', requiresRecord: false,
      preloadCollection: false, toolbar: 'page', load: () => import('./pages/NotificationDeliveryPage') },
    { id: ID.policies, routeKey: 'policies', label: 'Policies', kind: 'custom', componentId: 'notificationManagement.policies', requiresRecord: false,
      preloadCollection: false, toolbar: 'page', load: () => import('./pages/NotificationPoliciesPage') },
    { id: ID.compose, routeKey: 'compose', label: 'Compose', kind: 'custom', componentId: 'notificationManagement.compose', requiresRecord: false,
      sectionToolbarActionIds: { 'notification-compose-drafts': draftToolbarActions },
      preloadCollection: false, toolbar: 'page', load: () => import('./pages/NotificationComposePage') },
  ],
};
