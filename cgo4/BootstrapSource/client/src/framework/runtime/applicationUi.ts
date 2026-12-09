import { useFrameworkRuntime } from './FrameworkRuntimeProvider';

/** Stable UI ports keep navigation gates, repositories and cache internals out of app layout. */
export function useApplicationFrame() {
  const core = useFrameworkRuntime();
  const { sidebarExpanded, formPreferences,
    setFormPreferences, setNoticeDismissed, notify, workspace, setSidebarExpanded,
    noticeDismissed, routeReady, routeError, retryRoute, openRouteList } = core;
  return { sidebarExpanded, formPreferences,
    setFormPreferences, setNoticeDismissed, notify, workspace, setSidebarExpanded,
    noticeDismissed, routeReady, routeError, retryRoute, openRouteList };
}

export function useApplicationOverlays() {
  const core = useFrameworkRuntime();
  const { tabNavigationPrompt, resolveTabNavigation,
    editor, setEditor, notify, requestEditorClose, flushRemoteWrites } = core;
  return { tabNavigationPrompt, resolveTabNavigation,
    editor, setEditor, notify, requestEditorClose, flushRemoteWrites, dirtyTitle: core.parent.dirtyTitle };
}

export function useWorkspaceCommands() {
  const { restoreAppChoices, navigateTo, navigateWithinWorkspace, recordCreated, invalidateRecords } = useFrameworkRuntime();
  return { restoreAppChoices, navigateTo, navigateWithinWorkspace, recordCreated, invalidateRecords };
}

