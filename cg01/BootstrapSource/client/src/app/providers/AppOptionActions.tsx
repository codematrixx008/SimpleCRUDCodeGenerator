import type { ReactNode } from 'react';
import { OptionActionHost, type Popup } from '../../framework/dropdowns/actions/OptionActionHost';
import { OptionActionRegistry } from '../../framework/dropdowns/actions/OptionActionSession';
import { useNotifications } from '../notifications/NotificationProvider';
import { useOpenRecords } from '../../framework/navigation/OpenRecordsProvider';
import { useApplicationOverlays } from '../../framework/runtime/applicationUi';
import { AppChoiceActionPopup } from '../layout/overlays/AppChoiceActionPopup';
import { DepartmentSearchPopup } from '../../modules/departments/popups/DepartmentSearchPopup';
import { CountrySearchPopup } from '../../modules/countries/popups/CountrySearchPopup';
import { StateSearchPopup } from '../../modules/states/popups/StateSearchPopup';
import { CitySearchPopup } from '../../modules/cities/popups/CitySearchPopup';
import { EmployeeManagerSearchPopup } from '../../modules/employee/popups/EmployeeManagerSearchPopup';
import { RoleSearchPopup } from '../../modules/roles/popups/RoleSearchPopup';
import { CountryManagePopup } from '../../modules/countries/popups/CountryManagePopup';
import { StateManagePopup } from '../../modules/states/popups/StateManagePopup';
import { CityManagePopup } from '../../modules/cities/popups/CityManagePopup';
import { DepartmentManagePopup } from '../../modules/departments/popups/DepartmentManagePopup';
import { RoleManagePopup } from '../../modules/roles/popups/RoleManagePopup';
const registry = new OptionActionRegistry<Popup>();
const empty = (context: Readonly<Record<string, unknown>>) => Object.keys(context).length === 0;
const parent = (name: string) => (context: Readonly<Record<string, unknown>>) => Object.keys(context).length === 1 && typeof context[name] === 'number' && Number.isInteger(context[name]) && Number(context[name]) > 0 && Number(context[name]) <= 2147483647;
registry.register('lookup.department', { kind: 'lookup', title: 'Department', component: DepartmentSearchPopup, accepts: empty });
registry.register('lookup.country', { kind: 'lookup', title: 'Country', component: CountrySearchPopup, accepts: empty });
registry.register('lookup.manager', { kind: 'lookup', title: 'Manager', component: EmployeeManagerSearchPopup, accepts: empty });
registry.register('lookup.role', { kind: 'lookup', title: 'Role', component: RoleSearchPopup, accepts: empty });
registry.register('lookup.state', { kind: 'lookup', title: 'State', component: StateSearchPopup, accepts: parent('countryId') });
registry.register('lookup.city', { kind: 'lookup', title: 'City', component: CitySearchPopup, accepts: parent('stateId') });
registry.register('manage.appChoices', { kind: 'manage', component: AppChoiceActionPopup, ownsDialog: true, accepts: context => Object.keys(context).length === 2 && typeof context.groupId === 'number' && Number.isInteger(context.groupId) && context.groupId > 0 && context.groupId <= 2147483647 && ['id','name','code'].includes(String(context.valueMode)) });
// Management registrations are explicit, not inferred from data retrieval. Parent context is typed and validated independently.
const entity = (source: string, parentKey?: string, scopedSource?: string) => (context: Readonly<Record<string, unknown>>) => {
  const { sourceKey, ...filters } = context;
  if (sourceKey === source && empty(filters)) return true;
  return Boolean(parentKey && (sourceKey === source || sourceKey === scopedSource) && parent(parentKey)(filters));
};
registry.register('manage.department', { kind: 'manage', manageDomain: 'entity', title: 'Department', component: DepartmentManagePopup, accepts: entity('Department') });
registry.register('manage.country', { kind: 'manage', manageDomain: 'entity', title: 'Country', component: CountryManagePopup, accepts: entity('Country') });
registry.register('manage.state', { kind: 'manage', manageDomain: 'entity', title: 'State', component: StateManagePopup, accepts: entity('State', 'countryId', 'StateByCountry') });
registry.register('manage.city', { kind: 'manage', manageDomain: 'entity', title: 'City', component: CityManagePopup, accepts: entity('City', 'stateId', 'CityByState') });
registry.register('manage.role', { kind: 'manage', manageDomain: 'entity', title: 'Role', component: RoleManagePopup, accepts: entity('Role') });
/** Existing mandatory restriction and navigation overlays take precedence. */
export function AppOptionActions({ children }: { children: ReactNode }) {
  const { blocking, restrictionStale } = useNotifications();
  const { close } = useOpenRecords();
  const { tabNavigationPrompt } = useApplicationOverlays();
  return <OptionActionHost registry={registry} blocked={Boolean(blocking || restrictionStale || close.choices || tabNavigationPrompt)}>{children}</OptionActionHost>;
}
