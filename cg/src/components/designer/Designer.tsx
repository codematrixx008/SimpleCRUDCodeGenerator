import { ROOT_KINDS, hasDirectSections } from '../../model/designerRootRules';
import type { RootKind } from '../../types/model';
import { useRef } from 'react';
import { childMenuButtons, pageHasTabControl, sortByIndex } from '../../model';
import type { ChildNode, NodeKind, NodePatch, PageNode, TabNode } from '../../types/model';
import type { DragPayload, DropTarget, SchemaModalTab, SelectionOptions } from '../../types/ui';
import { GRID_COLS } from '../../model';
import type { getPageList } from '../../model';
import PageListControl from './PageListControl';
import { gridCellAt } from './layout';
import SectionBox from './SectionBox';
import MenuButtons from './MenuButtons';
import { ChildChip, TabChip } from './TabChip';
import { useDropZone } from './useDropZone';
import { IconButton } from '../ui/icons';

interface DesignerProps {
  pages: PageNode[];
  page: PageNode | null;
  expanded: boolean;
  onToggleExpanded: () => void;
  onPreview?: () => void;
  activeTab: TabNode | null;
  activeChild: ChildNode | null;
  selectionId: string | null;
  selectedControlIds: string[];
  controlListSelection: string[];
  pageList: ReturnType<typeof getPageList> | null;
  pageListSelected: boolean;
  onSelectPageList: (childId: string) => void;
  showHidden: boolean;
  onSelect: (kind: NodeKind, id: string, options?: SelectionOptions) => void;
  onRenameTab?: (id: string, name: string) => void;
  onRenameChild?: (id: string, name: string) => void;
  onClearSelection: () => void;
  onDropPayload: (payload: DragPayload, target: DropTarget) => void;
  onAddPage: () => unknown;
  onChooseRoot: (kind: RootKind, pageId?: string) => void;
  onAddTabControl: (pageId?: string | null) => unknown;
  onAddTab: (pageId?: string | null) => unknown;
  onImportTabs?: (pageId?: string | null) => unknown;
  onAddChild: (tabId?: string | null) => unknown;
  onOpenSchemas: (tab?: SchemaModalTab) => void;
  onContextMenu: (kind: NodeKind, id: string, x: number, y: number) => void;
  onResize: (id: string, patch: NodePatch) => void;
  onResetSize: (id: string) => void;
}

/**
 * The canvas *is* the page: a full-screen tab control with tab strip, child
 * strip and the active child's section grid.
 */
export default function Designer({
  pages,
  page,
  expanded,
  onToggleExpanded,
  onPreview,
  activeTab,
  activeChild,
  selectionId,
  selectedControlIds,
  controlListSelection,
  pageList,
  pageListSelected,
  onSelectPageList,
  showHidden,
  onSelect,
  onRenameTab,
  onRenameChild,
  onClearSelection,
  onDropPayload,
  onAddPage,
  onChooseRoot,
  onAddTabControl,
  onAddTab,
  onImportTabs,
  onAddChild,
  onOpenSchemas,
  onContextMenu,
  onResize,
  onResetSize,
}: DesignerProps) {
  const width = page?.layoutUnits ?? GRID_COLS;
  const tabs = page ? sortByIndex(page.tabs || []) : [];
  const shownTabs = tabs.filter((t) => t.visible || showHidden);
  const children = activeTab ? sortByIndex(activeTab.children || []) : [];
  const shownChildren = children.filter((c) => c.visible || showHidden);
  const direct = hasDirectSections(page);
  const sections = sortByIndex(activeChild?.sections ?? page?.sections ?? []);
  const firstSection = sections[0] || null;
  const menuButtons = childMenuButtons(activeChild);
  const hasTabControl = pageHasTabControl(page);
  const sectionGridRef = useRef<HTMLDivElement>(null);
  const tabAddTimer = useRef<number | null>(null);

  const pageDrop = useDropZone((payload) =>
    onDropPayload(payload, { kind: 'page', pageId: page?.id })
  );
  const childDrop = useDropZone((payload) =>
    onDropPayload(payload, { kind: 'tab', tabId: activeTab?.id || null })
  );
  const contentDrop = useDropZone((payload, event) => {
    const grid = sectionGridRef.current;
    if (payload.source === 'canvas' && !grid) return;
    onDropPayload(payload, {
      kind: 'child',
      pageId: page?.id,
      childId: activeChild?.id || (direct ? page?.id : null),
      sectionId: firstSection?.id || null,
      ...(payload.source === 'canvas' && grid ? gridCellAt(grid, event, width) : {}),
    });
  }, 'section');

  if (!page) {
    return (
      <main className="designer">
        <div className="designer-empty">
          <div className="empty-rect" aria-hidden="true" />
          <h2>Create your first design</h2>
          <p>Choose a root component and build its layout.</p>
          <button className="btn primary" onClick={onAddPage}>
            + New Design
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="designer">
      <div className="canvas-bar">
        <span className="bar-title">Designs ({pages.length})</span>
        <select
          className="canvas-page-select"
          value={page.id}
          onChange={(e) => onSelect('Page', e.target.value)}
          title="Switch design"
        >
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="ghost-add" onClick={onAddPage} title="Add another design">
          + Design
        </button>
        <span className="grow" />
        <span className="legend-inline">{width}-column grid</span>
        <IconButton
          icon="eye"
          title="Preview layout"
          onClick={() => onPreview?.()}
        />
        <IconButton
          icon={expanded ? 'collapse' : 'fit'}
          title={expanded ? 'Exit full page view (Esc)' : 'Expand page view'}
          onClick={onToggleExpanded}
        />
      </div>

      <div
        className="canvas-scroll"
        onClick={(event) => {
          const target = event.target;
          if (target instanceof Element && target.closest('button, input, select, a, .page-list-control')) return;
          onClearSelection();
        }}
      >
        {page.rootKind === null ? (
          <div className="tab-control tab-control-empty dropzone" {...pageDrop.handlers}>
            <div className="empty-tab-inner"><h2>Blank design</h2><p>Choose a root component.</p>
              <div className="empty-actions">{ROOT_KINDS.map((kind) => <button key={kind} className="btn" onClick={() => onChooseRoot(kind, page.id)}>{kind}</button>)}</div>
            </div>
          </div>
        ) : direct ? (
          <div className={'tab-control generic-root generic-root-' + page.rootKind?.toLowerCase()}
            style={{ maxWidth: page.presentation?.Width ? `${page.presentation.Width}px` : undefined }}>
            <div className="tab-header" onClick={(event) => { event.stopPropagation(); onSelect('Page', page.id); }}>
              <strong>{page.pageTitle ?? page.name}</strong><span className="muted">{page.rootKind} · {page.purpose}</span>
            </div>
            <div className={'tab-content dropzone' + (contentDrop.over ? ' drop-over' : '')} {...contentDrop.handlers}>
              <div ref={sectionGridRef} className="section-grid" style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))` }}>
                {sections.map((section) => <SectionBox key={section.id} section={section} canvasColumns={width}
                  selectionId={selectionId} selectedIds={selectedControlIds} controlListSelection={controlListSelection}
                  onSelect={onSelect} onDropPayload={onDropPayload} onContextMenu={onContextMenu} onResize={onResize} onResetSize={onResetSize}/>) }
                {!sections.length && <div className="grid-empty">Drop a SectionDetail or SectionList here.</div>}
              </div>
            </div>
          </div>
        ) : !hasTabControl ? (
          <div
            className={'tab-control tab-control-empty dropzone' + (pageDrop.over ? ' drop-over' : '')}
            {...pageDrop.handlers}
          >
            <div className="empty-tab-inner">
              <div className="empty-rect" />
              <h2>Tab control</h2>
              <p>
                Add a <b>TabControl</b> to create a parent tab named after this page,
                with List and Detail child tabs.
              </p>
              <div className="empty-actions">
                <button className="btn primary" onClick={() => onAddTabControl(page.id)}>
                  + TabControl
                </button>
                <button className="btn" onClick={() => onOpenSchemas('tabs')}>
                  Import schemas
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="tab-control">
            <div className="tab-header">
              <div className="tab-header-title" title="Active parent tab : child tab">
                <span className="tab-header-parent">{activeTab?.name || 'No tab'}</span>
                <span className="tab-header-sep">:</span>
                <span className="tab-header-child">{activeChild?.name || 'No child tab'}</span>
              </div>
              {activeChild && activeChild.showMenuBar !== false && <MenuButtons buttons={menuButtons} />}
            </div>

            <div
              className={'tab-strip dropzone' + (pageDrop.over ? ' drop-over' : '')}
              {...pageDrop.handlers}
            >
              <span className="strip-label">Tabs</span>
              {shownTabs.map((tab) => (
                <TabChip
                  key={tab.id}
                  tab={tab}
                  active={activeTab?.id === tab.id}
                  selected={selectionId === tab.id}
                  onSelect={onSelect}
                  onRename={onRenameTab}
                  onDropPayload={onDropPayload}
                  onContextMenu={onContextMenu}
                />
              ))}
              <button
                className="tab-add"
                onClick={() => {
                  if (tabAddTimer.current) window.clearTimeout(tabAddTimer.current);
                  tabAddTimer.current = window.setTimeout(() => {
                    onAddTab(page.id);
                    tabAddTimer.current = null;
                  }, 220);
                }}
                onDoubleClick={(event) => {
                  event.preventDefault();
                  if (tabAddTimer.current) {
                    window.clearTimeout(tabAddTimer.current);
                    tabAddTimer.current = null;
                  }
                  onImportTabs?.(page.id);
                }}
                title="Add a parent tab (double-click to import tabs from another page)"
              >
                + Tab
              </button>
              {!shownTabs.length && tabs.length > 0 && (
                <span className="bar-empty">
                  All tabs are hidden — enable one in the inspector.
                </span>
              )}
            </div>

            <div className="tab-panel">
              <div
                className={'child-strip dropzone' + (childDrop.over ? ' drop-over' : '')}
                {...childDrop.handlers}
              >
                <span className="strip-label">Child tabs</span>
                {shownChildren.map((child) => (
                  <ChildChip
                    key={child.id}
                    child={child}
                    active={activeChild?.id === child.id}
                    selected={selectionId === child.id}
                    onSelect={onSelect}
                    onRename={onRenameChild}
                    onContextMenu={onContextMenu}
                  />
                ))}
                <button
                  className="child-add"
                  onClick={() => activeTab && onAddChild(activeTab.id)}
                  disabled={!activeTab}
                  title={activeTab ? 'Add a child tab' : 'Add a parent tab first'}
                >
                  + ChildTab
                </button>
                {!shownChildren.length && activeTab && (
                  <span className="bar-empty">
                    Drop a child tab here (or onto any parent tab above).
                  </span>
                )}
              </div>

              {!activeTab ? (
                <div className="tab-panel-empty">
                  {tabs.length
                    ? 'All tabs are hidden. Enable one in the inspector, or turn on “Show hidden”.'
                    : 'No tabs yet — use + Tab above to add the first parent tab.'}
                </div>
              ) : (
                <div
                  className={'tab-content dropzone' + (contentDrop.over ? ' drop-over' : '')}
                  {...contentDrop.handlers}
                >
                  {!activeChild ? (
                    <div className="tab-content-empty">
                      <b>No child tab selected.</b> Add a child tab above, then place sections and
                      controls here.
                    </div>
                  ) : (
                    <>
                      {pageList && (
                        <PageListControl
                          key={activeChild.id}
                          pageList={pageList}
                          selected={pageListSelected}
                          onSelect={() => onSelectPageList(activeChild.id)}
                        />
                      )}
                      {(!pageList || sections.length > 0) && (
                        <div
                          ref={sectionGridRef}
                          className="section-grid"
                          style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))` }}
                        >
                          {sections.map((section) => (
                            <SectionBox
                              key={section.id}
                              section={section}
                              canvasColumns={width}
                              selectionId={selectionId}
                              selectedIds={selectedControlIds}
                              controlListSelection={controlListSelection}
                              onSelect={onSelect}
                              onDropPayload={onDropPayload}
                              onContextMenu={onContextMenu}
                              onResize={onResize}
                              onResetSize={onResetSize}
                            />
                          ))}
                          {!sections.length && (
                            <div className="grid-empty">
                              Drop a <b>SectionList</b> or <b>SectionDetail</b> here (or drag one from
                              the Section schema list). Controls can then be dropped onto a section.
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
