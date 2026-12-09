import { useNotifications } from '../../notifications/NotificationProvider';
import { MY_NOTIFICATION_IDS } from '../../../modules/myNotifications/ids';
import { useEffect } from 'react';
import { API_SAFE_READS_AVAILABLE_EVENT } from '../../connectivity/ApiConnectivityProvider';
import { useBrowserPageTitle } from './useBrowserPageTitle';
import { ActionId, useBsMessages } from 'my-bs-controls';
import { appBrand } from '../../config/branding';
import { useWorkspaceModel } from '../../../framework/pageFramework/WorkspaceProvider';
import { BsPageHeadingLevels } from 'my-bs-controls';
import { BsPageHeadingToolbar } from 'my-bs-controls/enterprise-grid';
import { BsModuleHost } from 'my-bs-controls';
import { getEntityPage, invalidateEntityPage } from '../../../framework/registry/pageRegistry';
import { useAppSelector } from '../../../framework/state/hooks';
import { useGridExport } from '../../../framework/export/useGridExport';
import { GridExportDialog } from '../../../framework/export/GridExportDialog';
import { workspaceUsesChildOnlyTabs } from '../../../framework/registry/workspaceRegistry';
import { reportClientError } from '../../../framework/diagnostics/reportClientError';

/** Fixed page chrome and tab viewport; no form markup or business field definitions. */
export function AppWorkspace() {
  const uiText = useBsMessages();
  const app = useWorkspaceModel();
  const { summary } = useNotifications();
  const {
    isTabbedWorkspace,
    parentId,
    childId,
    parent,
    leaf,
    headingRef,
    toolbarActions,
    toolbarActionIds,
    quickActions,
    quickSlots,
    isDirectGrid,
    pageGridKey,
    directoryGridRef,
    pageGridState,
    pageGridColumns,
    pageGridMenuItemsRef,
    navigateTab,
  } = app;
  const { listSearch, searchApplied, openModuleSearch, clearModuleSearch, gridCommands, layout } =
    app;
  const timeZone = useAppSelector((state) => state.preferences.dateTime.timeZone ?? 'UTC');
  const headerLanguage = useAppSelector(state => state.preferences.uiLanguage);
  useBrowserPageTitle(
    uiText(app.parent.labelKey ?? app.parent.label, app.parent.label),
    uiText(app.leaf.labelKey ?? app.leaf.label, app.leaf.label),
    app.navigation.recordId
      ? app.pageHeadings.at(-1)?.value
      : app.leaf.allowsCreate
        ? uiText('New', 'New')
        : undefined,
  );
  const gridExport = useGridExport(
    app.activePageKey,
    app.exportGridId,
    directoryGridRef,
    app.appServices.notify,
    toolbarActionIds,
    undefined,
    app.isDirectGrid && app.pageGridActive && app.gridAllowExport,
    leaf.toolbarActionIds,
  );
  // After a verified recovery AND /api/auth/me confirmation, refresh only the
  // visible read-only GridId/List query. Never remount Detail or replay a failed write:
  // both would risk losing in-progress form data or duplicating a mutation.
  useEffect(() => {
    if (leaf.kind !== 'list' && !app.gridReadOnly) return;
    const refreshSafeRead = () => {
      app.refreshPageGrid?.();
    };
    window.addEventListener(API_SAFE_READS_AVAILABLE_EVENT, refreshSafeRead);
    return () => window.removeEventListener(API_SAFE_READS_AVAILABLE_EVENT, refreshSafeRead);
  }, [leaf.kind, app.gridReadOnly, app.refreshPageGrid, app.activePageKey]);
  const footer = (
    <footer className="app-footer">
      <span>© 2026 {appBrand.displayName} · UI demonstration</span>
      <span>SQL Server · API connection</span>
    </footer>
  );
  // Registered workspaces with a parent are tabbed; a stale legacy workspace has no landing page.
  if (!isTabbedWorkspace) return <main className="main-area">{footer}</main>;
  const selection = pageGridState?.selectedRowIds ?? [];
  const selectedRecord = selection.length === 1 ? selection[0] : null;
  const boundRecord = leaf.kind === 'list' ? selectedRecord : app.navigation.recordId;
  const accessibleModules = app.activeWorkspaceModules.map((module) =>
    module.id === MY_NOTIFICATION_IDS.parent
      ? {
          ...module,
          children: module.children.map((child) =>
            child.id === MY_NOTIFICATION_IDS.compose && !summary?.delegatedSendingAccess
              ? { ...child, access: { ...child.access, view: false } }
              : child,
          ),
        }
      : module,
  );
  const modules = boundRecord
    ? accessibleModules
    : accessibleModules.map((module) =>
        module.id !== parentId
          ? module
          : {
              ...module,
              children: module.children.map((child) =>
                child.requiresRecord && child.useSingleListSelection
                  ? { ...child, disabled: true }
                  : child,
              ),
            },
      );
  return (
    <>
      <BsModuleHost
        onPageRetry={invalidateEntityPage}
        onPageError={(error, info) => reportClientError(error, info.componentStack)}
        modules={modules}

        parentTabs={workspaceUsesChildOnlyTabs(app.navigation.workspace) ? false : undefined}
        scopeKey={app.activePageKey}
        parentId={parentId}
        childId={childId}
        recordId={app.navigation.recordId}
        contextIds={app.navigation.contextIds}
        headings={app.defaultHeadings}
        resolvePage={getEntityPage}
        layout={layout}
        className={
          leaf.kind === 'list'
            ? (parent.presentation?.listClassName ?? 'main-area')
            : (parent.presentation?.detailClassName ?? 'main-area')
        }
        onParentSelect={(tab) => {
          // Carry the current parent's selected record to dependent module tabs.
          void app.resumeParentTab(tab, app.effectiveTabContextIds);
        }}
        onChildSelect={(tab) => {
          const destination = parent.children.find((child) => child.id === tab);
          if (leaf.kind === 'list' && destination?.useSingleListSelection) {
            if (destination.requiresRecord && !selectedRecord) return;
            void app.navigateTo(app.navigation.workspace, parentId, tab, selectedRecord);
          } else {
            void navigateTab(parentId, tab);
          }
        }}
        footer={app.pageFooter}
        headingRef={headingRef}
        // FEATURE-DISABLED: OPEN_RECORD_NAVIGATION — keep OpenRecordsProvider/state and Close/Close All intact.
        // Re-enable only after open-record navigation UX is explicitly approved and regression-tested.
        heading={
          <div className="bs-page-heading-node app-context-heading">
            {app.pageHeadingNode === null ? (
              <BsPageHeadingLevels levels={app.pageHeadings} />
            ) : (
              <div
                className="bs-page-heading-node"
                aria-label={uiText('CurrentTabAndRecordContext', 'Current tab and record context')}
              >
                {app.pageHeadingNode}
              </div>
            )}
          </div>
        }
        toolbar={
          leaf.toolbar === 'page' ? null : (
            <BsPageHeadingToolbar
              customSearchItems={(toolbarActionIds === undefined || toolbarActionIds.includes(ActionId.Search) ? app.customSearch.forms : []).map((form) => ({
                label: uiText(form.titleKey, form.title),
                onClick: () => app.customSearch.open(form.id),
              }))}
              onClearCustomSearch={app.customSearch.applied ? app.customSearch.clear : undefined}
              showModuleSearch={listSearch && (toolbarActionIds === undefined || toolbarActionIds.includes(ActionId.Search))}
              searchApplied={listSearch && searchApplied}
              onOpenModuleSearch={openModuleSearch}
              onClearModuleSearch={clearModuleSearch}
              actions={toolbarActions}
              toolbarActionIds={toolbarActionIds}
              quickActions={quickActions}
              quickSlots={quickSlots}
              isDirectGrid={isDirectGrid}
              moduleLabel={gridCommands.title}
              defaultVerticalAlign={gridCommands.verticalAlign}
              pageGridKey={pageGridKey}
              gridRef={directoryGridRef}
              pageGridState={pageGridState}
              searchTextReadOnly={Boolean(app.navigation.listSearchText)}
              filterActionMode={
                leaf.filterActionMode ??
                (leaf.kind === 'list' && leaf.topSearch ? 'summary' : undefined)
              }
              appliedGridSearch={app.appliedGridSearch}
              onClearAppliedFilters={app.clearListSearch}
              columns={pageGridColumns}
              menuItemsRef={pageGridMenuItemsRef}
              allowEdit={app.gridAllowEdit}
              readOnly={app.gridReadOnly}
              gridCapabilities={app.gridCapabilities}
              onRefresh={app.refreshPageGrid}
              allowExport={app.gridAllowExport}
              onDownloadExport={gridExport.open}
              downloadExportFormats={gridExport.formats}
              onAdd={gridCommands.add}
              onEdit={gridCommands.edit}
              onDelete={gridCommands.delete}
              onChooseColumns={gridCommands.chooseColumns}
            />
          )
        }
        panelClassName={
          (leaf.panelClassName ?? (layout === 'list' ? 'bs-page-panel--flush' : 'tab-content-panel')) +
          (leaf.kind === 'list' ? '' : ' app-child-content-padded') +
          (leaf.kind === 'details' && layout !== 'list' ? ' app-detail-content' : '')
        }
      />
      {gridExport.popup && (
        <GridExportDialog
          key={gridExport.popup.pageKey}
          grid={gridExport.popup.grid}
          format={gridExport.popup.format}
          timeZone={timeZone}
          headerLanguage={headerLanguage}
          onClose={gridExport.close}
        />
      )}
    </>
  );
}
