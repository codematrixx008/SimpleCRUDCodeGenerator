import { relatedDesignUsages } from '../../model/relatedDesignUsage';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ControlNode, Doc, LocateEntry, PageNode, TableColumn, TableSchemaItem } from '../../types/model';
import type { EditorApi } from '../../types/ui';
import DbColumnInspector from './DbColumnInspector';
import ChildEditor from './editors/ChildEditor';
import ControlEditor from './editors/ControlEditor';
import MultiControlEditor from './editors/MultiControlEditor';
import Overview from './editors/Overview';
import PageEditor from './editors/PageEditor';
import PageListEditor from './editors/PageListEditor';
import SectionEditor from './editors/SectionEditor';
import TabEditor from './editors/TabEditor';
import { Chip } from './shared';
import DockPinButton from '../layout/DockPinButton';

interface BreadcrumbProps {
  entry: LocateEntry;
  api: EditorApi;
}

function Breadcrumb({ entry, api }: BreadcrumbProps) {
  const parts = [
    ['Page', entry.page],
    ['Tab', entry.tab],
    ['Child', entry.child],
    ['Section', entry.section],
    ['Control', entry.control],
  ].filter(([, node]) => node) as Array<[string, NonNullable<LocateEntry['node']>]>;

  return (
    <div className="breadcrumb">
      {parts.map(([kind, node], i) => (
        <span key={node.id}>
          {i > 0 && <span className="crumb-sep">›</span>}
          <button className="crumb" onClick={() => api.select(kind as never, node.id)}>
            {node.name}
          </button>
        </span>
      ))}
    </div>
  );
}

interface InspectorProps {
  width?: number;
  onResize: (width: number) => void;
  doc: Doc;
  entry: LocateEntry | null;
  selectedControls: ControlNode[];
  maxControlColumns: number;
  pageListSelected: boolean;
  page: PageNode | null;
  showHidden: boolean;
  api: EditorApi;
  warnings: string[];
  dbColumn?: { table: TableSchemaItem; column: TableColumn } | null;
}

/** Right sidebar: lock toggle, breadcrumb and the editor for the selection. */
export default function Inspector({ doc, entry, selectedControls, maxControlColumns, pageListSelected, page, showHidden, api, warnings, width, onResize, dbColumn }: InspectorProps) {
  const sidebar = useRef<HTMLElement>(null);
  const [pinned, setPinned] = useState(() => { try { return localStorage.getItem('designer-inspector-pinned') !== 'false'; } catch { return true; } });
  const [flyout, setFlyout] = useState(false);
  useEffect(() => { try { localStorage.setItem('designer-inspector-pinned', String(pinned)); } catch { /* optional UI state */ } }, [pinned]);
  useEffect(() => {
    if (!flyout) return;
    const closeOutside = (event: PointerEvent) => { if (!sidebar.current?.contains(event.target as Node)) setFlyout(false); };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setFlyout(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [flyout]);
  const multi = selectedControls.length > 1;
  const allLocked = multi && selectedControls.every((control) => control.locked);
  const drag = useRef<{ pointerId: number; x: number; width: number; scale: number } | null>(null);
  const compact = window.innerWidth <= 1100;
  const maxWidth = compact ? Math.min(560, Math.floor(window.innerWidth * 0.5)) : 560;
  const minWidth = Math.min(200, maxWidth);
  const resize = (next: number) => onResize(Math.max(minWidth, Math.min(maxWidth, Math.round(next))));
  const tabbed = !dbColumn && !multi && !pageListSelected &&
    (entry?.kind === 'Child' || entry?.kind === 'Section' || entry?.kind === 'Control');
  // With nothing selected, fall back to the active page so the inspector never collapses.
  const headEntry: LocateEntry | null = multi
    ? null
    : entry ?? (!dbColumn && !pageListSelected && page ? { kind: 'Page', page, node: page } : null);
  /* const validation = !dbColumn && (headEntry || multi) && (
    <Panel title={`Validation ${warnings.length ? `(${warnings.length})` : '✓'}`}>
      <ValidationList warnings={warnings} />
    </Panel>
  ); */
  const sharedPage=headEntry?.page;
  const usages=sharedPage&&(sharedPage.sectionComponent||sharedPage.rootKind==='Popup')?relatedDesignUsages(doc,api.relatedCatalog?.pages??[],sharedPage):[];
  const validation = null;
  const panelWidth = Math.max(minWidth, Math.min(maxWidth, width ?? (compact ? 272 : 264)));
  return (
    <aside className={'props inspector designer-edge-dock' + (!pinned ? ' dock-auto-hidden' : '')} ref={sidebar}
      style={{ width: pinned ? panelWidth : 28, '--dock-panel-width': `${panelWidth}px` } as CSSProperties}
      onMouseLeave={() => { if (flyout && !sidebar.current?.querySelector('.inspector-content.flyout-open')?.contains(document.activeElement)) setFlyout(false); }}>
      {!pinned && <div className="dock-rail" aria-label="Auto-hidden right panels">
        <button type="button" className={'dock-rail-tab' + (flyout ? ' active' : '')} aria-expanded={flyout}
          onMouseEnter={() => setFlyout(true)} onClick={() => setFlyout(true)}>Properties</button>
      </div>}
      {pinned && <div
        className="inspector-resizer"
        role="separator"
        aria-label="Resize right sidebar"
        aria-orientation="vertical"
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={Math.min(width ?? (compact ? 272 : 264), maxWidth)}
        tabIndex={0}
        onPointerDown={(event) => {
          if (event.button !== 0 || !sidebar.current || drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            width: sidebar.current.offsetWidth,
            scale: sidebar.current.currentCSSZoom ?? 1,
          };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start?.pointerId === event.pointerId) resize(start.width + (start.x - event.clientX) / start.scale);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={(event) => {
          const current = sidebar.current?.offsetWidth ?? minWidth;
          switch (event.key) {
            case 'ArrowLeft': resize(current + 16); break;
            case 'ArrowRight': resize(current - 16); break;
            case 'Home': resize(minWidth); break;
            case 'End': resize(maxWidth); break;
            default: return;
          }
          event.preventDefault();
        }}
      />}
      <div className={'inspector-content' + (!pinned ? ' flyout' : '') + (flyout ? ' flyout-open' : '')}>
      <div className="inspector-head">
        {dbColumn ? (
          <>
            <span className="chip">DbColumn</span>
            <span className="ih-name">{dbColumn.column.label}</span>
          </>
        ) : multi ? (
          <>
            <span className="chip">Controls</span>
            <span className="ih-name">{selectedControls.length} selected</span>
            <button
              className={'lock-toggle' + (allLocked ? ' on' : '')}
              onClick={() => api.toggleLockMany(
                selectedControls.map((control) => control.id),
                !allLocked
              )}
              title={allLocked ? 'Unlock selected controls' : 'Lock selected controls'}
            >
              {allLocked ? '🔒 Locked' : 'Lock'}
            </button>
          </>
        ) : pageListSelected ? (
          <span className="ih-name">PageList Control</span>
        ) : headEntry ? (
          <>
            <Chip kind={headEntry.kind} />
            <span className="ih-name">{headEntry.node.name}</span>
            {headEntry.kind !== 'Page' && (
              <button
                className={'lock-toggle' + (headEntry.node.locked ? ' on' : '')}
                onClick={() => api.toggleLock(headEntry.node.id)}
                title={headEntry.node.locked ? 'Unlock this element' : 'Lock this element'}
              >
                {headEntry.node.locked ? '🔒 Locked' : 'Lock'}
              </button>
            )}
          </>
        ) : (
          <>
            <span className="chip">Overview</span>
            <span className="ih-name">Nothing selected</span>
          </>
        )}
        <DockPinButton label="properties" pinned={pinned} onToggle={() => { setPinned(value => !value); setFlyout(false); }} />
      </div>
      {dbColumn ? (
        <div className="inspector-breadcrumb">
          <div className="breadcrumb">
            <span className="db-crumb">{dbColumn.table.name}</span>
            <span className="crumb-sep">›</span>
            <span className="db-crumb">{dbColumn.column.label || dbColumn.column.name}</span>
          </div>
        </div>
      ) : multi ? (
        <div className="inspector-breadcrumb">
          <div className="breadcrumb">
            <span className="db-crumb">Multiple selection</span>
          </div>
        </div>
      ) : headEntry && (
        <div className="inspector-breadcrumb">
          <Breadcrumb entry={headEntry} api={api} />
        </div>
      )}
      {!dbColumn&&sharedPage&&(sharedPage.sectionComponent||sharedPage.rootKind==='Popup')&&<details className="drd-shared-usages">
        <summary>{usages.length} known usages · Shared definition</summary>
        <p className="small">Grid and form edits affect every linked placement. Use a separate variant for independent fields.</p>
        {api.relatedCatalog?.loading||api.relatedCatalog?.error?<p role="status">Saved usage catalog unavailable or loading. Refresh before deleting.</p>:null}
        {usages.map(u=><button type="button" key={u.key} className="btn sm wide" title={`${u.role}: ${u.label}`} onClick={()=>u.clientKey?api.select(u.nodeKind??'Page',u.clientKey):u.pageId&&api.openDesignUsage?.(u.pageId,u.layoutId)}>{u.label}</button>)}
      </details>}
      <div className={'p-body'  + (headEntry || dbColumn || multi ? ' has-breadcrumb' : '') + (tabbed ? ' has-inspector-tabs' : '')}>
        {dbColumn && <DbColumnInspector table={dbColumn.table} column={dbColumn.column} onEdit={api.editGlobalColumn?()=>api.editGlobalColumn?.(dbColumn.table.id,dbColumn.column.id):undefined} />}
        {!dbColumn && multi && (
          <MultiControlEditor
            controls={selectedControls}
            maxColumns={maxControlColumns}
            api={api}
            footer={validation}
          />
        )}
        {!dbColumn && !headEntry && !multi && <Overview doc={doc} page={page} api={api} warnings={warnings} />}
        {!dbColumn && headEntry?.kind === 'Page' && <PageEditor entry={headEntry} doc={doc} api={api} />}
        {!dbColumn && headEntry?.kind === 'Tab' && (
          <TabEditor entry={headEntry} doc={doc} page={page!} showHidden={showHidden} api={api} />
        )}
        {!dbColumn && pageListSelected && headEntry?.child && headEntry.tab && (
          <PageListEditor key={headEntry.child.id} child={headEntry.child} tab={headEntry.tab} api={api} />
        )}
        {!dbColumn && !pageListSelected && headEntry?.kind === 'Child' && <ChildEditor entry={headEntry} api={api} footer={validation} />}
        {!dbColumn && headEntry?.kind === 'Section' && <SectionEditor key={headEntry.node.id} entry={headEntry} api={api} footer={validation} />}
        {!dbColumn && headEntry?.kind === 'Control' && <ControlEditor entry={headEntry} doc={doc} api={api} footer={validation} />}
        {!dbColumn && !tabbed && !multi && validation}
      </div>
      </div>
    </aside>
  );
}
