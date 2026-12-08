/**
 * Application-owned Left Sidebar declarations.
 * To expose an existing top-level module, import its module.ts and add ONE item below.
 * Menu order is array order; module pages, IDs and loaders stay inside their modules.
 */
import { MapPin, Menu, Phone, Building2, Globe2, ListChecks, Map, MapPinned, FileWarning, Users, Shield, Bell, type LucideIcon } from 'lucide-react';
import type { BsTabId } from 'my-bs-controls';
import type { AppModuleDefinition, ModuleContextPolicy } from '../../framework/registry/moduleTypes';
import type { WorkspaceTabDisplayMode } from '../../framework/registry/workspaceRegistry';
import { notificationManagementModule } from '../../modules/notificationManagement/module';
import { myNotificationsModule } from '../../modules/myNotifications/module';
import { applicationLogsModule } from '../../modules/applicationLogs/module';
import { userModule } from '../../modules/users/module';
import { roleModule } from '../../modules/roles/module';
import { employeeModule } from '../../modules/employee/module';
import { addressModule } from '../../modules/addresses/module';
import { phoneModule } from '../../modules/phoneNumbers/module';

import { departmentModule } from '../../modules/departments/module';

import { skillModule } from '../../modules/skills/module';

import { countryModule } from '../../modules/countries/module';

import { stateModule } from '../../modules/states/module';

import { cityModule } from '../../modules/cities/module';

export interface RelatedModulePlacement {
  module: AppModuleDefinition;
  requiredContexts?: readonly string[];
  contextPolicy?: ModuleContextPolicy;
  /** Migration only: preserves old module registration order, not menu order. */
  registrationOrder?: number;
}
export interface SidebarMenuItem {
  key: string;
  label: string;
  labelKey?: string;
  icon: LucideIcon;
  module: AppModuleDefinition;
  title?: string;
  color?: string;
  iconStrokeWidth?: number;
  /** Defaults to visible. Hiding does not uninstall modules or unregister routes. */
  visible?: boolean;
  /** A registered, accessible root-module List/custom page that needs no record ID. */
  pageId?: BsTabId;
  /** UI only. 'parent-child' is default; 'child-only' requires exactly one parent. */
  tabDisplayMode?: WorkspaceTabDisplayMode;
  /** Other parent tabs in the SAME workspace; not extra Sidebar buttons. */
  related?: readonly RelatedModulePlacement[];
  /** Migration only: omit for new modules (they append after pre-existing modules). */
  registrationOrder?: number;
}

export const sidebarMenu = [
  {
    key: 'employee', label: 'Employees', labelKey: 'Employees', title: 'Employee Management',
    icon: Menu, color: 'var(--app-sidebar-employee-icon-color)', iconStrokeWidth: 3,
    module: employeeModule, registrationOrder: 0,
  },
  {
    key: 'addresses', label: 'Addresses', labelKey: 'Addresses', title: 'Address Management',
    icon: MapPin, color: 'var(--app-sidebar-icon-color)', module: addressModule, registrationOrder: 4,
  },
  {
    key: 'phone-numbers', label: 'Phone Numbers', labelKey: 'PhoneNumbers', title: 'Phone Management',
    icon: Phone, color: 'var(--app-sidebar-icon-color)', module: phoneModule, registrationOrder: 3,
  },
  { key: 'departments', label: 'Departments', labelKey: 'Departments', title: 'Department Management', icon: Building2, module: departmentModule },
  { key: 'skills', label: 'Skills', labelKey: 'Skills', title: 'Skill Management', icon: ListChecks, module: skillModule },
  { key: 'countries', label: 'Countries', labelKey: 'Countries', title: 'Country Management', icon: Globe2, module: countryModule },
  { key: 'states', label: 'States', labelKey: 'States', title: 'State Management', icon: Map, module: stateModule },
  { key: 'cities', label: 'Cities', labelKey: 'Cities', title: 'City Management', icon: MapPinned, module: cityModule },
  { key: 'my-notifications', label: 'My Notifications', labelKey: 'MyNotifications', icon: Bell, module: myNotificationsModule },
  { key: 'notification-management', label: 'Notification Management', labelKey: 'NotificationManagement', icon: Bell, module: notificationManagementModule },
  { key: 'application-logs', label: 'Application Logs', labelKey: 'ApplicationLogs', icon: FileWarning, module: applicationLogsModule },
  { key: 'users', label: 'Users', labelKey: 'Users', title: 'User Management', icon: Users, module: userModule },
  { key: 'roles', label: 'Roles', labelKey: 'Roles', title: 'Role Management', icon: Shield, module: roleModule },
] satisfies readonly SidebarMenuItem[];
