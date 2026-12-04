import { configureAppEditors } from './editors';
import { configureModules } from '../../framework/registry/moduleRegistry';
import { configureWorkspaces } from '../../framework/registry/workspaceRegistry';
import { configureNavigation } from '../../framework/navigation/navigationDefaults';
import { additionalModules } from './modules';
import { additionalWorkspaces } from './workspaces';
import { sidebarMenu } from './sidebarMenu';
import { composeSidebarMenu } from './composeSidebarMenu';
import { defaultNavigation } from './navigation';

// Single, synchronous composition root. Optional modules extend these registries before App mounts.
const baseline = composeSidebarMenu(sidebarMenu, additionalModules, additionalWorkspaces);
const { modules, workspaces } = baseline;
configureModules(modules);
configureWorkspaces(workspaces);
configureNavigation(defaultNavigation);


configureAppEditors();
