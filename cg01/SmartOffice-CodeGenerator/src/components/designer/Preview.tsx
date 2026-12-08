import { hasDirectSections } from '../../model/designerRootRules';
import { useEffect, useState } from 'react';
import type { ChildNode, Doc, PageNode, TabNode } from '../../types/model';
import { childMenuButtons, getPageList, hasPageList, pageHasTabControl, sectionColumns, sortByIndex } from '../../model';
import { sectionMenuButtons } from '../../model/menuActions';
import SectionTypeIcon from '../ui/SectionTypeIcon';
import MenuButtons from './MenuButtons';
import PageListControl from './PageListControl';
import { placeStyle } from './layout';
import { Icon, IconButton } from '../ui/icons';

interface PreviewProps {
  open: boolean;
  page: PageNode | null;
  doc: Doc;
  onClose: () => void;
}

/** Read-only, high-fidelity preview of the page's tab control. */
export default function Preview({ open, page, doc, onClose }: PreviewProps) {
  const [tabId, setTabId] = useState<string | null>(null);
  const [childId, setChildId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && page?.presentation?.CloseOnEscape !== false) onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose, page?.presentation?.CloseOnEscape]);

  useEffect(() => {
    if (!open || !page) return;
    const tabs = sortByIndex(page.tabs || []).filter((tab) => tab.visible);
    const firstTab = tabs[0] || null;
    setTabId(firstTab?.id ?? null);
    const firstChild = firstTab ? sortByIndex(firstTab.children || []).filter((c) => c.visible)[0] : null;
    setChildId(firstChild?.id ?? null);
  }, [open, page?.id]);

  if (!open || !page || (!pageHasTabControl(page) && !hasDirectSections(page))) return null;
  const direct = hasDirectSections(page);
  const modal = page.rootKind === 'Popup' || page.rootKind === 'Drawer';
  const presentation = page.presentation;
  const right = (presentation?.Position ?? (page.rootKind === 'Drawer' ? 'Right' : 'Center')) === 'Right';

  const tabs = sortByIndex(page.tabs || []).filter((tab) => tab.visible);
  const activeTab = tabs.find((tab) => tab.id === tabId) || tabs[0] || null;
  const children = activeTab ? sortByIndex(activeTab.children || []).filter((child) => child.visible) : [];
  const activeChild = children.find((child) => child.id === childId) || children[0] || null;
  const sections = sortByIndex(activeChild?.sections ?? page.sections ?? []).filter((section) => section.visible !== false);
  const pageList = activeChild && activeTab && hasPageList(activeChild)
    ? getPageList(activeChild, activeTab, doc.schemas.tables)
    : null;
  const menuButtons = childMenuButtons(activeChild);

  const selectTab = (tab: TabNode) => {
    setTabId(tab.id);
    const firstChild = sortByIndex(tab.children || []).filter((child) => child.visible)[0];
    setChildId(firstChild?.id ?? null);
  };

  return (
    <div className="preview-overlay" role="dialog" aria-modal="true" aria-label="Layout preview">
      <div className="preview-bar">
        <span className="preview-title">Preview</span>
        <span className="preview-subtitle">{page.name}</span>
        <span className="grow" />
        <IconButton icon="collapse" title="Close preview (Esc)" onClick={onClose} />
      </div>

      <div className="preview-canvas" onClick={event => { if (modal && presentation?.CloseOnOutsideClick && event.target === event.currentTarget) onClose(); }}>
        <div className="tab-control preview-tab-control" style={modal ? { maxWidth: presentation?.Width ?? 800, minHeight: typeof presentation?.Height === 'number' ? presentation.Height : undefined, marginLeft: 'auto', marginRight: right ? 0 : 'auto' } : undefined}>
          <div className="tab-header" hidden={modal && presentation?.ShowHeader === false}>
            <div className="tab-header-title">
              <span className="tab-header-parent">{direct ? page.pageTitle ?? page.name : activeTab?.name || 'No tab'}</span>
              {!direct && <span className="tab-header-sep">:</span>}
              {!direct && <span className="tab-header-child">{activeChild?.name || 'No child tab'}</span>}
            </div>
            {activeChild && activeChild.showMenuBar !== false && <MenuButtons buttons={menuButtons} />}
            {modal && presentation?.ShowCloseButton !== false && <button className="btn sm" onClick={onClose} aria-label="Close popup preview">×</button>}
          </div>

          <div className="tab-strip" hidden={direct}>
            <span className="strip-label">Tabs</span>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={'tab-chip' + (activeTab?.id === tab.id ? ' active' : '') + (tab.visible ? '' : ' is-hidden')}
                onClick={() => selectTab(tab)}
              >
                <span className="tab-name">{tab.name}</span>
              </button>
            ))}
          </div>

          <div className="tab-panel">
            <div className="child-strip" hidden={direct}>
              <span className="strip-label">Child tabs</span>
              {children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  className={'child-chip' + (activeChild?.id === child.id ? ' active' : '') + (child.visible ? '' : ' is-hidden')}
                  onClick={() => setChildId(child.id)}
                >
                  <span className="child-name">{child.name}</span>
                </button>
              ))}
            </div>

            <div className="tab-content">
              {!activeChild && !direct ? (
                <div className="tab-content-empty">No child tab selected.</div>
              ) : (
                <>
                  {pageList && (
                    <PageListControl
                      pageList={pageList}
                      selected={false}
                      onSelect={() => {}}
                    />
                  )}
                  {(!pageList || sections.length > 0) && (
                    <div
                      className="section-grid"
                      style={{ gridTemplateColumns: `repeat(${page.layoutUnits ?? 8}, minmax(0, 1fr))` }}
                    >
                      {sections.map((section) => {
                        const cols = sectionColumns(section);
                        const controls = sortByIndex(section.controls || []);
                        return (
                          <div
                            key={section.id}
                            className={'section-node section-' + (section.sectionType || 'List').toLowerCase() + (section.autoHeight ? ' auto-height' : '')}
                            style={placeStyle(section, page.layoutUnits ?? 8)}
                          >
                            <div className="node-head section-head">
                              <SectionTypeIcon type={section.sectionType || 'List'} />
                              <span className="node-name">{section.name}</span>
                              {section.menuButtons?.some((button) => button.visible) && <MenuButtons buttons={sectionMenuButtons(section)} />}
                            </div>
                            <div
                              className="control-grid"
                              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                            >
                              {controls.map((control) => (
                                <div
                                  key={control.id}
                                  className="control-node"
                                  style={placeStyle(control, cols)}
                                  title={control.label || control.name}
                                >
                                  <span className="control-label">{control.label || control.name}</span>
                                </div>
                              ))}
                              {!controls.length && <div className="grid-empty small">No controls</div>}
                            </div>
                          </div>
                        );
                      })}
                      {!sections.length && (
                        <div className="grid-empty">Drop a section here.</div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
          {modal && presentation?.ShowFooter !== false && <div className="modal-foot"><span className="grow"/><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled>Save (preview)</button></div>}
        </div>
      </div>
    </div>
  );
}
