import GenerateProjectDialog from './components/generation/GenerateProjectDialog';
import { validateProjectGeneration } from './model/generationEligibility';
import { discardDesignerDrafts } from './model/discardDesignerDrafts';
import { restorePendingDesignerDeletion } from './model/designerPendingDeletion';
import { mergeLoadedDesignerDocument } from './model/mergeLoadedDesignerDocument';
import { relatedDesignUsages } from './model/relatedDesignUsage';
import { pendingRelatedMetadata, findRelatedMetadataBlocker, removeReviewedRelatedDraft, type RelatedMetadataBlocker } from './services/relatedMetadataGuard';
import { relatedDraftAlreadyCommitted } from './model/relatedMetadataDraftState';
import { synchronizeRelatedPlacements } from './model/relatedComponentLink';
import EmbeddedColumnProperties from './metadata/EmbeddedColumnProperties';
import EmbeddedTableProperties from './metadata/EmbeddedTableProperties';
import { getDesignerSchema, loadMetadataCatalog, type MetadataCatalog } from './services/metadataService';
import { createRelatedBundle, type RelatedDraftRequest } from './model/relatedDesignDraft';
import { canSetupRelated, draftSource } from './model/relatedSectionSetup';
import { designChoices } from './model/relatedDesignPlan';
import { defaultGridColumn, newGridSettings } from './model/designerGridSettings';
import { defaultSectionGridBinding } from './model/sectionGridBinding';
import { defaultSectionComponentName } from './model/sectionComponentIdentity';
import { effectiveRootKind, hasDirectSections, isRootKind } from './model/designerRootRules';
import { designerFileMenu } from './model/designerFileMenu';
import { hasPendingDesignerChanges } from './model/designerPendingState';
import { useDesignerDocumentTabs } from './hooks/useDesignerDocumentTabs';
import { activateDesignTab, closeDesignTabs, reconcileDesignTabs, reorderDesignTab, pinDesignTab, remapDesignTabs } from './model/designerDocumentTabs';
import { legacyWorkspaceData, exportWorkspaceRecovery, legacyDocKey, legacyAttemptKey, workspaceStorageKey } from './model/designerWorkspaceStorage';
import { pendingDesignerSummary } from './model/designerPendingState';
import { describeLocation, readPageLocation, rememberPageLocation, resolvePageLocation } from './model/designerPageNavigation';
import { useSavedPageCatalog } from './hooks/useSavedPageCatalog';
import { useEffect, useMemo, useRef, useState } from 'react';
import ContextMenu from './components/ui/ContextMenu';
import type { MenuEntry } from './components/ui/Menu';
import TopBar from './components/layout/TopBar';
import Toolbar from './components/layout/Toolbar';
import Designer from './components/designer/Designer';
import Preview from './components/designer/Preview';
import Inspector from './components/inspector/Inspector';
import ToolsPanel from './components/tools/ToolsPanel';
import SchemaModal from './components/schema/SchemaModal';
import NewPageDialog from './components/dialogs/NewPageDialog';
import ChildTabDialog from './components/dialogs/ChildTabDialog';
import TabNameDialog from './components/dialogs/TabNameDialog';
import ConfirmDialog from './components/dialogs/ConfirmDialog';
import JsonPreviewModal from './components/dialogs/JsonPreviewModal';
import SelectModuleDialog from './components/dialogs/SelectModuleDialog';
import { useDoc } from './store/useDoc';
import { useDesignerPersistence } from './hooks/useDesignerPersistence';
import { serializeDesignerDocument } from './model/designerDocumentSerializer';
import type { DesignerDocument } from './models/designer/DesignerDocument';
import SavedPagesDialog from './components/dialogs/SavedPagesDialog';
import { getApiFailure } from './util/httpClient';
import Modal from './components/ui/Modal';
import { useGuardDocument } from './layout/NavigationGuard';
import { downloadJson, readJsonFile } from './lib/download';
import { copyNodeAsImage, copyNodeAsSvg } from './lib/nodeExport';
import {
  autoLayout as autoLayoutDoc,
  cloneNodeDeep,
  createDoc,
  getTable,
  GRID_COLS,
  getPageList,
  hasPageList,
  initializeTabControl,
  isListChild,
  insertChild,
  insertControl,
  insertSection,
  insertTab,
  locate,
  makeChild,
  makeControl,
  makePage,
  makeSection,
  makeTabFromSchema,
  moveNodeIndex,
  moveNodesIndex,
  moveControlTo,
  moveControlsTo,
  movePage,
  normalizeSectionSchema,
  normalizeTabSchema,
  pageHasTabControl,
  placeControl,
  placeSection,
  removeNode,
  restoreDoc,
  sectionColumns,
  sectionRowSpanForControls,
  setNodeIndex,
  sortByIndex,
  toPageName,
  updateNode,
  validateDoc,
} from './model';
import type {
  AnyNode,
  ChildNode,
  ChildTabType,
  ControlNode,
  Doc,
  LocateEntry,
  NodeKind,
  NodePatch,
  PageNode,
  SectionNode,
  SectionType,
  TabNode,
  TabSchemaChild,
  TabSchemaTab,
  TableColumn,
  TableSchemaItem,
  TableSchema,
} from './types/model';
import type {
  ActivePath,
  ClipboardState,
  ContextMenuState,
  DragPayload,
  DropTarget,
  EditorApi,
  MenuItem,
  SchemaModalTab,
  Selection,
  SelectionOptions,
  ThemeName,
  ToastState,
  ToastTone,
  ToolKey,
} from './types/ui';

interface ChildDraft {
  tabId: string;
  tabName: string;
  name: string;
  schemaKey: string | null;
  index: number;
  existingNames: string[];
}

export default function DesignerPage({ tables, workspaceId = 'default', onNavigateMetadata, metadataCatalog, onMetadataCatalogChange }: { tables: TableSchema; workspaceId?: string; onNavigateMetadata?: (path:string) => void; metadataCatalog?:MetadataCatalog; onMetadataCatalogChange?:(catalog:MetadataCatalog)=>void }) {
  const [autosave, setAutosave] = useState<boolean>(() => {
    try {
      return localStorage.getItem('smartoffice-cg-v2-autosave') === 'on';
    } catch {
      return false;
    }
  });
  const store = useDoc(autosave, tables, workspaceId);
  const { doc } = store;
  const persistence = useDesignerPersistence(tables, workspaceId);
  const catalog = useSavedPageCatalog();
  const [startupPending, setStartupPending] = useState(true);
  const [loadingPage, setLoadingPage] = useState(false);
  const [initialLocation] = useState(() => readPageLocation(workspaceId));
  const [metadataEdit,setMetadataEdit]=useState<{tableId:number;columnId?:number}|null>(null);
  const [metadataBlocker,setMetadataBlocker]=useState<RelatedMetadataBlocker|null>(null);
  const [metadataResolutionBusy,setMetadataResolutionBusy]=useState(false);
  const [metadataResolutionError,setMetadataResolutionError]=useState('');
  useGuardDocument({ dirty: store.dirty, busy: persistence.busy || startupPending || loadingPage || !!metadataEdit || !!metadataBlocker, saveDraft: store.saveNow, discard: store.discard });
  const [savedPagesOpen, setSavedPagesOpen] = useState(false);
  const [closeDraftKeys, setCloseDraftKeys] = useState<string[]>([]);
  const [generationTarget, setGenerationTarget] = useState(false);

  const tabs = useDesignerDocumentTabs(doc, workspaceId, resolvePageLocation(doc, initialLocation).pageId);
  const [active, setActivePath] = useState<ActivePath>(() => tabs.state.activeKey ? resolvePageLocation(doc, tabs.state.locations[tabs.state.activeKey] ?? {path:{pageId:tabs.state.activeKey,tabId:null,childId:null},pageId:null,tabLayoutId:null,childLayoutId:null}) : {pageId:null,tabId:null,childId:null});
  const setActive = (path: ActivePath) => {
    setActivePath(path);
    tabs.setState(state => path.pageId ? activateDesignTab(state,path.pageId) : {...state,activeKey:null});
  };
  const [deletionReview, setDeletionReview] = useState<{
    title: string; designs: string[]; links: string[]; blocked: boolean; confirm: () => void;
  } | null>(null);
  const pendingSummary = useMemo(() => pendingDesignerSummary(doc), [doc]);
  const pendingRoots = useMemo(()=>new Set([...pendingSummary.direct,...pendingSummary.affected]),[pendingSummary]);
  const savedDeletions = doc.pendingPageDeletes ?? [];
  const pendingMetadata = pendingRelatedMetadata(doc, catalog.pages);
  const saveDetails = [
    ...doc.pages.filter(p => pendingRoots.has(p.id)).map(p => p.name + (p.legacyConversion ? ' - Legacy conversion' :
      pendingSummary.affected.has(p.id) ? ' - Dependency affected' : ' - Design changes')),
    ...savedDeletions.map(id => (doc.persistence?.committed.AppPages.find(p => p.PageID === id)?.PageName ?? 'Design #' + id) + ' - Pending deletion'),
    ...(store.dirty ? ['Local edits pending browser draft save'] : []),
    ...(pendingMetadata ? [pendingMetadata] : []),
    ...(persistence.hasUncertainSave ? ['Previous Final Save needs reconciliation'] : []),
    ...(store.storageError || tabs.storageError ? ['Browser recovery storage needs repair'] : []),
  ];
  const [selection, setSelection] = useState<Selection | null>(null);
  const [selectedControlIds, setSelectedControlIds] = useState<string[]>([]);
  const [controlListSelection, setControlListSelection] = useState<string[]>([]);
  const selectionAnchor = useRef<string | null>(null);
  const [dbColumnSelection, setDbColumnSelection] = useState<{
    table: TableSchemaItem;
    column: TableColumn;
  } | null>(null);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [finalPreviewOpen, setFinalPreviewOpen] = useState(false);
  const [importTabsOpen, setImportTabsOpen] = useState(false);
  const [importTabsTargetPageId, setImportTabsTargetPageId] = useState<string | null>(null);
  const [finalPreviewData, setFinalPreviewData] = useState<DesignerDocument | null>(null);
  const [inspectorWidth, setInspectorWidth] = useState<number | undefined>(() => {
    try {
      const stored = localStorage.getItem('smartoffice-cg-v2-inspector-width');
      return stored ? Number(stored) : undefined;
    } catch {
      return undefined;
    }
  });
  useEffect(() => {
    if (inspectorWidth != null) {
      try {
        localStorage.setItem('smartoffice-cg-v2-inspector-width', String(inspectorWidth));
      } catch {
        /* ignore */
      }
    }
  }, [inspectorWidth]);
  const [canvasExpanded, setCanvasExpanded] = useState(false);
  // Designer visibility is a view preference, never a SQL IsVisible edit.
  const [showHidden, setShowHidden] = useState(true);
  const [schemaModal, setSchemaModal] = useState<{ open: boolean; tab: SchemaModalTab }>({
    open: false,
    tab: 'tabs',
  });
  const [toast, setToast] = useState<ToastState | null>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newTabDialog, setNewTabDialog] = useState<{ open: boolean; targetPageId: string | null; suggested: string }>({
    open: false,
    targetPageId: null,
    suggested: '',
  });
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
    resolve: (value: boolean) => void;
  } | null>(null);
  const [childDraft, setChildDraft] = useState<ChildDraft | null>(null);
  const [theme, setTheme] = useState<ThemeName>(() => {
    try {
      return (localStorage.getItem('smartoffice-cg-v2-theme') as ThemeName | null) || 'light';
    } catch {
      return 'light';
    }
  });

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openRef = useRef<HTMLInputElement>(null);

  /* ---------------- derived context ---------------- */
  const page = useMemo<PageNode | null>(
    () => doc.pages.find((p) => p.id === active.pageId) || null,
    [doc.pages, active.pageId]
  );
  const expanded = canvasExpanded && !!page;
  const orderedTabs = page ? sortByIndex(page.tabs || []) : [];
  const visibleTabs = orderedTabs.filter((t) => t.visible || showHidden);
  const activeTab = visibleTabs.find((t) => t.id === active.tabId) || visibleTabs[0] || null;
  const orderedChildren: ChildNode[] = activeTab ? sortByIndex(activeTab.children || []) : [];
  const visibleChildren = orderedChildren.filter((c) => c.visible || showHidden);
  const activeChild =
    visibleChildren.find((c) => c.id === active.childId) || visibleChildren[0] || null;
  const firstSection = sortByIndex(activeChild?.sections || page?.sections || [])[0] || null;

  const selectedEntry = useMemo<LocateEntry | null>(
    () => (selection ? locate(doc, selection.id, active.pageId) : null),
    [doc, selection]
  );
  const pageListEntry = selection?.view === 'pageList' && selectedEntry?.child &&
    hasPageList(selectedEntry.child) ? selectedEntry : null;
  const entry = selection?.view === 'pageList' ? null : selectedEntry;
  const selectedControlEntries = useMemo<LocateEntry[]>(
    () => selectedControlIds
      .map((id) => locate(doc, id, active.pageId))
      .filter((found): found is LocateEntry => found?.kind === 'Control'),
    [doc, selectedControlIds]
  );
  const selectedControls = useMemo(
    () => selectedControlEntries.map((found) => found.control!),
    [selectedControlEntries]
  );
  const maxControlColumns = useMemo(
    () => selectedControlEntries.length
      ? Math.max(...selectedControlEntries.map((found) => sectionColumns(found.section)))
      : 8,
    [selectedControlEntries]
  );
  const warnings = useMemo(() => validateDoc(doc), [doc]);

  const sectionChild = entry?.child || activeChild;
  const sectionsBlocked = !!sectionChild && isListChild(sectionChild);
  const can = {
    tabControl: !!page && !!effectiveRootKind(page) && !page.sections?.length && (!pageHasTabControl(page) || !page.tabs?.length),
    pageList: !!activeChild && isListChild(activeChild),
    section: (!!sectionChild && !sectionsBlocked) || hasDirectSections(page),
    control: !!(entry?.section || firstSection),
  };
  const selectedSection = entry?.section || null;
  const selectedTableName =
    selectedSection?.controls?.find((c) => !!c.table)?.table || doc.schemas.tables.tables.find((t) => t.id === page?.primaryTableId)?.name || null;
  // Keep the inspector open whenever a page exists; hide it only when there is no page.
  const inspectorAvailable = doc.pages.length > 0;
  const inspectorVisible = showRight && inspectorAvailable;

  /* ---------------- effects ---------------- */
  useEffect(() => {
    if (selection && !entry && !pageListEntry) setSelection(null);
  }, [selection, entry, pageListEntry]);

  useEffect(() => {
    if (!selectedControlIds.length) return;
    const alive = selectedControlIds.filter((id) => !!locate(doc, id, active.pageId));
    if (alive.length !== selectedControlIds.length) setSelectedControlIds(alive);
  }, [doc, selectedControlIds]);

  useEffect(() => {
    const valid = new Set(doc.pages.map(p=>p.id));
    const next = reconcileDesignTabs(tabs.state,valid);
    if(next !== tabs.state) tabs.setState(next);
    if(active.pageId && !valid.has(active.pageId)) {
      const fallback = next.activeKey;
      setActivePath(fallback ? resolvePageLocation(doc,next.locations[fallback] ?? {path:{pageId:fallback,tabId:null,childId:null},pageId:null,tabLayoutId:null,childLayoutId:null}) : {pageId:null,tabId:null,childId:null});
      setSelection(null);setSelectedControlIds([]);setDbColumnSelection(null);
    }
  }, [doc.pages, active.pageId, tabs.state]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('smartoffice-cg-v2-theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const notify = (msg: string, tone: ToastTone = 'ok') => {
    setToast({ msg, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3400);
  };

  useEffect(() => {
    try {
      localStorage.setItem('smartoffice-cg-v2-autosave', autosave ? 'on' : 'off');
    } catch {
      /* ignore */
    }
  }, [autosave]);

  const editGlobalMetadata=(tableId:number,columnId?:number)=>{
    if(!metadataCatalog||!onMetadataCatalogChange||startupPending||loadingPage||persistence.busy||persistence.hasUncertainSave||metadataEdit)return;
    if(!metadataCatalog.tables.some(t=>t.tableId===tableId)||columnId!=null&&!metadataCatalog.columns.some(c=>c.columnId===columnId&&c.tableId===tableId))return;
    setMetadataEdit({tableId,columnId});
  };
  const committedMetadata=(next:MetadataCatalog)=>{
    const refreshed=getDesignerSchema(next);
    const durable=store.refreshMetadata(refreshed);
    onMetadataCatalogChange?.(next);
    setDbColumnSelection(old=>{
      if(!old)return null;
      const table=refreshed.tables.find(t=>t.id===old.table.id);const column=table?.columns.find(c=>c.id===old.column.id);
      return table&&column?{table,column}:null;
    });
    notify(durable?'Global metadata saved. Designer layout draft retained.':'Global metadata saved, but browser checkpoint could not be updated. Export the current draft.',durable?'ok':'warn');
  };

  const guardRelatedMetadata=(allSelectable=false):boolean=>{
    const blocker=findRelatedMetadataBlocker(store.ref.current,catalog.pages,allSelectable);
    if(!blocker)return false;
    setMetadataResolutionError('');setMetadataBlocker(blocker);return true;
  };
  const closeMetadataResolution=()=>{if(!metadataResolutionBusy){setMetadataBlocker(null);setMetadataResolutionError('');}};
  const resolveMetadataDraft=async(action:'review'|'discard')=>{
    const blocker=metadataBlocker;
    if(!blocker||blocker.kind==='storage'||metadataResolutionBusy)return;
    if(action==='review'&&!blocker.draft)return;
    if(action==='discard'&&!window.confirm(`Discard only the local ${blocker.kind} draft for ${blocker.tableName}? The Designer layout and SQL metadata will not be deleted.`))return;
    setMetadataResolutionBusy(true);setMetadataResolutionError('');
    try{
      // An interrupted metadata save may have reached SQL. Always read before removing a draft.
      const fresh=await loadMetadataCatalog();
      if(localStorage.getItem(blocker.key)!==blocker.raw)throw Error('The global metadata draft changed during review. Cancel and retry.');
      const committed=!!blocker.draft&&relatedDraftAlreadyCommitted(blocker.draft,fresh.tables,fresh.columns);
      if(action==='discard'||committed){
        if(!store.refreshMetadata(getDesignerSchema(fresh)))throw Error('Could not preserve the Designer recovery checkpoint. The global draft was retained.');
        removeReviewedRelatedDraft(blocker);
        onMetadataCatalogChange?.(fresh);
        setMetadataBlocker(null);
        notify(committed?'Global metadata already matches SQL. Stale draft cleared. Retry Final Save.':'Global metadata draft discarded. Designer layout retained. Retry Final Save.');
        return;
      }
      if(!metadataCatalog||!onMetadataCatalogChange)throw Error('Open Metadata Management to review this draft.');
      if(!fresh.tables.some(t=>t.tableId===blocker.tableId))throw Error('The table is no longer registered. Export or explicitly discard this draft.');
      const columnId=blocker.kind==='columns'?fresh.columns.find(c=>c.tableId===blocker.tableId)?.columnId:undefined;
      if(blocker.kind==='columns'&&columnId==null)throw Error('No registered columns remain. Review in Metadata Management or export this draft.');
      if(!store.refreshMetadata(getDesignerSchema(fresh)))throw Error('Could not preserve the Designer recovery checkpoint. The global draft was retained.');
      onMetadataCatalogChange(fresh);
      setMetadataEdit({tableId:blocker.tableId,columnId});setMetadataBlocker(null);
    }catch(error){setMetadataResolutionError(getApiFailure(error).message);}
    finally{setMetadataResolutionBusy(false);}
  };

  const toggleAutosave = () => {
    const next = !autosave;
    setAutosave(next);
    notify(`Auto Save ${next ? 'enabled' : 'disabled'}`);
  };

  /* ---------------- selection ---------------- */
  const selectNow = (kind: NodeKind, id: string, options?: SelectionOptions) => {
    const found = locate(doc, id, active.pageId);
    if (!found) return;
    setDbColumnSelection(null);

    if (kind === 'Control' && (options?.additive || options?.range)) {
      const siblings = found.section ? sortByIndex(found.section.controls) : [];
      const anchor = selectionAnchor.current;
      let ids: string[];
      if (options.range && anchor && siblings.some((control) => control.id === anchor)) {
        const from = siblings.findIndex((control) => control.id === anchor);
        const to = siblings.findIndex((control) => control.id === id);
        ids = siblings.slice(Math.min(from, to), Math.max(from, to) + 1).map((c) => c.id);
      } else if (options.additive) {
        const base = selectedControlIds.length
          ? selectedControlIds
          : selection?.kind === 'Control' ? [selection.id] : [];
        const set = new Set(base);
        if (set.has(id)) set.delete(id);
        else set.add(id);
        ids = [...set];
      } else {
        ids = [id];
      }
      if (!options.range) selectionAnchor.current = id;
      setSelectedControlIds(ids);
      if (ids.length) setSelection({ kind: 'Control', id: ids.includes(id) ? id : ids[ids.length - 1] });
      else setSelection(null);
      setActive({
        pageId: found.page.id,
        tabId: found.tab?.id ?? null,
        childId: found.child?.id ?? null,
      });
      return;
    }

    selectionAnchor.current = id;
    setSelectedControlIds([]);
    setSelection({ kind: found.kind, id });
    setActive({
      pageId: found.page.id,
      tabId: found.tab?.id ?? null,
      childId: found.child?.id ?? null,
    });
  };

  const select = (kind: NodeKind, id: string, options?: SelectionOptions) => {
    selectNow(kind, id, options);
  };

  const selectPageList = (childId: string) => {
    const found = locate(doc, childId);
    if (!found?.child || !found.tab) return;
    setDbColumnSelection(null);
    setSelection({ kind: 'Child', id: childId, view: 'pageList' });
    setActive({ pageId: found.page.id, tabId: found.tab.id, childId });
    setShowRight(true);
  };

  const addPageList = (childId?: string | null) => {
    const child = childId ? locate(doc, childId)?.child : activeChild;
    if (!child) return;
    if (!isListChild(child)) {
      notify('PageList Control is available in List child tabs.', 'warn');
      return;
    }
    selectPageList(child.id);
  };

  /* ---------------- add actions ---------------- */
  const addTabControl = (targetPageId?: string | null): string | null => {
    const target = doc.pages.find((p) => p.id === targetPageId) || page;
    if (!target) {
      notify('Create a page first.', 'warn');
      return null;
    }
    if (pageHasTabControl(target) && target.tabs?.length) {
      notify(`Page “${target.name}” already has a TabControl.`);
      setSelection({ kind: 'Page', id: target.id });
      return target.id;
    }
    if (!effectiveRootKind(target) || target.sections?.length) {
      notify('Choose a root and remove direct sections before adding tabs.', 'warn'); return null;
    }
    if (!target.primaryTableId && target.purpose !== undefined) {
      notify('Select a Primary Table in Properties first.', 'warn'); return null;
    }
    const initialized = initializeTabControl(target, doc.schemas.tables, target.primaryTableId ?? undefined);
    store.commit((d) => updateNode(d, target.id, { tabControl: true, tabs: initialized.tabs }));
    setSelection({ kind: 'Page', id: target.id });
    setActive({ pageId: target.id, tabId: null, childId: null });
    notify(`TabControl added to “${target.name}”`);
    return target.id;
  };

  const [relatedReturn, setRelatedReturn] = useState<string | null>(null);
  const [relatedHint, setRelatedHint] = useState<{sectionId:string;component?:string}|null>(null);
  const createRapidBundle = (request: RelatedDraftRequest) => {
    if (metadataEdit || startupPending || loadingPage || persistence.busy || persistence.hasUncertainSave || catalog.loading || catalog.error) {
      notify('Resolve the pending Designer or catalog operation first.', 'warn'); return false;
    }
    try {
      const pending=pendingRelatedMetadata(store.ref.current,catalog.pages);if(pending)throw Error(pending);
      const next=createRelatedBundle(store.ref.current,catalog.pages,request);
      store.commit(()=>next);
      notify('Related design ready. Final Save to commit the module, form and placement.');
      return true;
    } catch (failure) { notify(failure instanceof Error?failure.message:'Related design could not be prepared.', 'warn'); return false; }
  };
  const openRelatedDesign = (sectionId:string, clientKey?:string, pageId?:number) => {
    const current=store.ref.current;
    const target=current.pages.find(p=>p.id===clientKey||pageId!=null&&current.persistence?.identities[p.id]?.entityId===pageId);
    if (target) {
      setRelatedReturn(sectionId); selectNow('Page',target.id); setShowRight(true);
    } else if(pageId) void openPageFromSidebar(pageId);
  };
  const createRelatedDesign = (sectionId: string, name: string) => {
    const found = locate(store.ref.current, sectionId);
    if (!found?.section?.gridSettings || !found.section.relatedGrid) return;
    const sourceId = found.section.gridSettings.tableId;
    const normalized = toPageName(name);
    if (!normalized || store.ref.current.pages.some(p => p.name.toLowerCase() === normalized.toLowerCase()) ||
        catalog.pages.some(p => p.PageName.toLowerCase() === normalized.toLowerCase())) {
      notify('Choose a unique design name.', 'warn'); return;
    }
    const node: PageNode = { ...makePage(normalized), rootKind: 'Popup', primaryTableId: sourceId,
      purpose: 'AddEdit', sections: [], tabs: [], tabControl: false, layoutUnits: GRID_COLS, showInMenu: false };
    store.commit(d => updateNode({ ...d, pages: [...d.pages, node] }, sectionId, {
      relatedGrid: { ...defaultSectionGridBinding(), ...found.section!.relatedGrid,
        AddEditDesignPageID: undefined, designClientKey: node.id },
    }));
    setRelatedReturn(sectionId);
    setActive({ pageId: node.id, tabId: null, childId: null });
    setSelection({ kind: 'Page', id: node.id }); setShowRight(true); setDbColumnSelection(null);
  };
  const createSectionComponent = (sectionId: string, name: string) => {
    const found = locate(store.ref.current, sectionId);
    const source = found?.section;
    if (!source?.gridSettings || !source.relatedGrid || source.relatedGrid.ComponentDesignPageID || source.relatedGrid.componentDesignClientKey) {
      notify('Configure a grid and parent binding first.'); return;
    }
    if ((source.relatedGrid.AllowAdd || source.relatedGrid.AllowEdit) && !source.relatedGrid.AddEditDesignPageID && !source.relatedGrid.designClientKey) {
      notify('Select or create the Add/Edit form before creating a reusable SectionList.', 'warn'); return;
    }
    const normalized = toPageName(name);
    if (!normalized || store.ref.current.pages.some(p => p.name.toLowerCase() === normalized.toLowerCase()) ||
        catalog.pages.some(p => p.PageName.toLowerCase() === normalized.toLowerCase())) {
      notify('Choose a unique design name.', 'warn'); return;
    }
    const grid = { ...structuredClone(source.gridSettings), referenceOnly: source.gridSettings.gridId != null };
    const section = { ...makeSection({ name: source.name }, 0, 'List'), gridSettings: grid };
    const node: PageNode = { ...makePage(normalized), rootKind: 'Component', purpose: 'Custom', primaryTableId: grid.tableId,
      sections: [section], tabs: [], tabControl: false, layoutUnits: GRID_COLS, showInMenu: false,
      sectionComponent: { ComponentName: defaultSectionComponentName(source.name),
        AddEditDesignPageID: source.relatedGrid.AddEditDesignPageID, addEditClientKey: source.relatedGrid.designClientKey } };
    store.commit(d => updateNode({ ...d, pages: [...d.pages, node] }, sectionId, {
      gridSettings: { ...grid, referenceOnly: true }, relatedGrid: { ...source.relatedGrid!, componentDesignClientKey: node.id },
    }));
    setRelatedReturn(sectionId);
    setActive({ pageId: node.id, tabId: null, childId: null });
    setSelection({ kind: 'Page', id: node.id }); setShowRight(true); setDbColumnSelection(null);
  };
  const returnToRelatedSection = () => {
    if (!relatedReturn) return;
    const found = locate(store.ref.current, relatedReturn);
    if (found?.section) {
      setActive({ pageId: found.page.id, tabId: found.tab?.id ?? null, childId: found.child?.id ?? null });
      setSelection({ kind: 'Section', id: found.section.id }); setShowRight(true); setDbColumnSelection(null);
    }
    setRelatedReturn(null);
  };

  const createPage = (name: string): string => {
    const normalized = toPageName(name);
    if (doc.pages.some((p) => p.name.toLowerCase() === normalized.toLowerCase()) || catalog.pages.some((p) => p.PageName.toLowerCase() === normalized.toLowerCase())) {
      notify(`Page “${normalized}” already exists.`, 'warn');
      return '';
    }
    const node: PageNode = { ...makePage(normalized), rootKind: null, primaryTableId: null,
      sections: [], layoutUnits: GRID_COLS, showInMenu: false };
    store.commit((d) => ({ ...d, pages: [...d.pages, node] }));
    setSelection({ kind: 'Page', id: node.id });
    setActive({ pageId: node.id, tabId: null, childId: null });
    setShowRight(true);
    return node.id;
  };

  const chooseRoot = (kind: import('./types/model').RootKind, pageId = page?.id) => {
    const target = doc.pages.find((item) => item.id === pageId);
    if (!target || target.rootKind !== null) return;
    store.commit((d) => updateNode(d, target.id, { rootKind: kind,
      purpose: kind === 'Page' ? 'Main' : 'Custom', showInMenu: kind === 'Page' }));
    setSelection({ kind: 'Page', id: target.id });
    setShowRight(true);
  };

  const addPage = (): string | null => {
    if (!startupPending && !loadingPage && !persistence.busy && !persistence.hasUncertainSave) setNewPageOpen(true);
    return null;
  };

  const askConfirm = (message: string, title = 'Confirm'): Promise<boolean> =>
    new Promise((resolve) => {
      setConfirmDialog({ open: true, title, message, resolve });
    });

  const closeConfirm = (result: boolean) => {
    confirmDialog?.resolve(result);
    setConfirmDialog(null);
  };

  const addTabByName = (targetPageId: string | null, name: string): string | null => {
    const target = (targetPageId ? doc.pages.find((p) => p.id === targetPageId) : null) || page;
    if (!target) {
      notify('Create a page first.', 'warn');
      return null;
    }
    if (target.tabs.some((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      notify(`A tab named “${name}” already exists in “${target.name}”.`, 'warn');
      return null;
    }
    if (!effectiveRootKind(target) || target.sections?.length) { notify('Choose a root without direct sections first.', 'warn'); return null; }
    const existing = sortByIndex(target.tabs || []);
    const tab = makeTabFromSchema({ name }, existing.length);
    store.commit((d) => {
      const withControl = pageHasTabControl(target)
        ? d
        : updateNode(d, target.id, { tabControl: true });
      return insertTab(withControl, target.id, tab);
    });
    setSelection({ kind: 'Tab', id: tab.id });
    setActive({
      pageId: target.id,
      tabId: tab.id,
      childId: null,
    });
    notify(`Tab “${tab.name}” added`);
    return tab.id;
  };

  const openImportTabs = (targetPageId?: string | null) => {
    setImportTabsTargetPageId(targetPageId || page?.id || null);
    setImportTabsOpen(true);
  };

  const importTabsFromPage = (sourcePageId: string) => {
    const source = doc.pages.find((p) => p.id === sourcePageId);
    const target = (importTabsTargetPageId ? doc.pages.find((p) => p.id === importTabsTargetPageId) : null) || page;
    if (!source || !target) {
      notify('Select a valid page.', 'warn');
      return;
    }
    if (source.id === target.id) {
      notify('Choose a different page.', 'warn');
      return;
    }
    const sourceTabs = sortByIndex(source.tabs || []);
    if (!sourceTabs.length) {
      notify(`“${source.name}” has no tabs.`, 'warn');
      return;
    }
    // Keep the imported tabs linked to their source page: the tab node is
    // shared (same id, same children/sections arrays) so edits made on either
    // side stay in sync, including tabs/children added later.
    const clonedTabs = sourceTabs.map((tab, index) => {
      const linked = { ...tab, index: (target.tabs || []).length + index };
      linked.children = tab.children;
      return linked as TabNode;
    });
    store.commit((d) => {
      const withControl = pageHasTabControl(target) ? d : updateNode(d, target.id, { tabControl: true });
      return clonedTabs.reduce((next, tab) => insertTab(next, target.id, tab), withControl);
    });
    const first = clonedTabs[0];
    setSelection({ kind: 'Tab', id: first.id });
    setActive({ pageId: target.id, tabId: first.id, childId: first.children?.[0]?.id ?? null });
    notify(`Imported ${clonedTabs.length} tab(s) from “${source.name}” into “${target.name}”.`);
    setImportTabsOpen(false);
  };

  const canAddSection = (child: ChildNode | null): child is ChildNode => {
    if (!child) notify('Add or select a child tab first.', 'warn');
    else if (isListChild(child)) notify('Sections are unavailable in List child tabs with a PageList.', 'warn');
    else if (child.locked) notify(`Child tab “${child.name}” is locked. Unlock it first.`, 'warn');
    else return true;
    return false;
  };

  const addTab = (targetPageId?: string | null): string | null => {
    const target = doc.pages.find((p) => p.id === targetPageId) || page;
    if (!target) {
      notify('Create a page first.', 'warn');
      return null;
    }
    const existing = sortByIndex(target.tabs || []);
    setNewTabDialog({
      open: true,
      targetPageId: target.id,
      suggested: `Tab ${existing.length + 1}`,
    });
    return null;
  };

  /** Open the child-tab dialog; the child is inserted after the user confirms. */
  const requestChild = (
    targetTabId?: string | null,
    seed?: { name?: string; key?: string | null }
  ): string | null => {
    const tabEntry = targetTabId ? locate(doc, targetTabId) : null;
    const tab = tabEntry?.tab || activeTab;
    if (!tab) {
      notify('Add or select a parent tab first.', 'warn');
      return null;
    }
    if (tab.locked) {
      notify(`Tab “${tab.name}” is locked. Unlock it first.`, 'warn');
      return null;
    }
    const existing = sortByIndex(tab.children || []);
    let name = seed?.name || '';
    let schemaKey = seed?.key || null;
    if (!name) {
      const schemaTab = (doc.schemas?.tabs?.tabs || []).find((st) => st.key === tab.schemaKey);
      const childPool =
        schemaTab?.children || (doc.schemas?.tabs?.tabs || []).flatMap((st) => st.children || []);
      const used = new Set(existing.map((c) => c.schemaKey).filter(Boolean));
      const nextSchema = childPool.find((sc) => !used.has(sc.key));
      name = nextSchema?.name || `Child ${existing.length + 1}`;
      schemaKey = nextSchema?.key || null;
    }
    setChildDraft({
      tabId: tab.id,
      tabName: tab.name,
      name,
      schemaKey,
      index: existing.length,
      existingNames: existing.map((c) => c.name),
    });
    return null;
  };

  const confirmChild = (name: string, childTabType: ChildTabType) => {
    if (!childDraft) return;
    const draft = childDraft;
    const tabEntry = locate(doc, draft.tabId);
    const tab = tabEntry?.tab;
    if (!tab) {
      notify('The parent tab no longer exists.', 'warn');
      setChildDraft(null);
      return;
    }
    if (tab.children.some((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      notify(`A child tab named “${name}” already exists in “${tab.name}”.`, 'warn');
      return;
    }
    const child = makeChild(
      tab.id,
      { name, key: draft.schemaKey || undefined },
      draft.index,
      childTabType
    );
    store.commit((d) => insertChild(d, tab.id, child));
    setSelection({ kind: 'Child', id: child.id, view: childTabType === 'List' ? 'pageList' : undefined });
    if (childTabType === 'List') setShowRight(true);
    setActive({
      pageId: tabEntry?.page?.id || active.pageId,
      tabId: tab.id,
      childId: child.id,
    });
    setChildDraft(null);
    notify(`Child tab “${child.name}” added · ${childTabType}`);
  };

  const addChild = (targetTabId?: string | null): string | null => requestChild(targetTabId);

  const addSection = (
    targetChildId?: string | null,
    sectionType: SectionType = 'List'
  ): string | null => {
    if (hasDirectSections(page) && page && (!targetChildId || targetChildId === page.id)) {
      if (page.locked) return null;
      const sections = page.sections ?? [];
      let number = sections.length + 1;
      while (sections.some((item) => item.name === `${sectionType} Section ${number}`)) number++;
      const section = { ...makeSection({ name: `${sectionType} Section ${number}` }, sections.length, sectionType), columns: page.layoutUnits ?? GRID_COLS };
      store.commit((d) => insertSection(d, page.id, section));
      setSelection({ kind: 'Section', id: section.id });
      setShowRight(true);
      return section.id;
    }
    const childEntry = targetChildId ? locate(doc, targetChildId) : null;
    const child = childEntry?.child || activeChild;
    if (!canAddSection(child)) return null;
    const names = new Set(child.sections.map((section) => section.name.trim().toLowerCase()));
    let number = child.sections.length + 1;
    while (names.has(`${sectionType} Section ${number}`.toLowerCase())) number += 1;
    const section = makeSection({ name: `${sectionType} Section ${number}` }, child.sections.length, sectionType);
    store.commit((d) => insertSection(d, child.id, section));
    setSelection({ kind: 'Section', id: section.id });
    setActive({
      pageId: childEntry?.page?.id || active.pageId,
      tabId: childEntry?.tab?.id || active.tabId,
      childId: child.id,
    });
    notify(`Section “${section.name}” added`);
    return section.id;
  };

  const addSectionByKey = (childId: string | null | undefined, key: string): string | null => {
    const childEntry = childId ? locate(doc, childId) : null;
    const child = childEntry?.child || activeChild;
    if (!canAddSection(child)) return null;
    const schema = (doc.schemas?.sections?.sections || []).find((s) => s.key === key) || {
      name: key,
      key,
    };
    const sectionType: SectionType = /detail/i.test(`${schema.key} ${schema.name}`)
      ? 'Detail'
      : 'List';
    const baseName = schema.name || key;
    const names = new Set((child.sections || []).map((s) => s.name.trim().toLowerCase()));
    let sectionName = baseName;
    let n = 2;
    while (names.has(sectionName.trim().toLowerCase())) {
      sectionName = `${baseName} ${n}`;
      n += 1;
    }
    const section = makeSection({ ...schema, name: sectionName }, (child.sections || []).length, sectionType);
    store.commit((d) => insertSection(d, child.id, section));
    setSelection({ kind: 'Section', id: section.id });
    setActive({
      pageId: childEntry?.page?.id || active.pageId,
      tabId: childEntry?.tab?.id || active.tabId,
      childId: child.id,
    });
    notify(`Section “${section.name}” added`);
    return section.id;
  };

  const addControl = (
    sectionId?: string | null,
    tableName?: string | null,
    fieldName?: string | null
  ): string | null => {
    const sectionEntry = sectionId ? locate(doc, sectionId) : null;
    const section = sectionEntry?.section || entry?.section || firstSection;
    if (!section) {
      notify('Add or select a section first.', 'warn');
      return null;
    }
    if (section.locked || section.sectionType === 'List') {
      notify('Select an unlocked detail section for form controls.', 'warn'); return null;
    }
    const owner = sectionEntry?.page ?? entry?.page ?? page;
    const bound = doc.schemas.tables.tables.find((item) => item.id === owner?.primaryTableId);
    const table = getTable(doc, tableName || section.controls?.[0]?.table || bound?.name);
    if (owner && effectiveRootKind(owner) !== 'Page' && (!bound || table?.id !== bound.id)) {
      notify('Select and use the primary table for this design.', 'warn'); return null;
    }
    if (!table) {
      notify('No matching database table is available.', 'warn');
      return null;
    }
    let column = fieldName ? table.columns.find((c) => c.name === fieldName) : null;
    if (fieldName && !column) {
      notify('The selected database column is unavailable.', 'warn');
      return null;
    }
    if (!column) {
      const used = new Set(
        (section.controls || []).filter((c) => c.table === table.name).map((c) => c.field)
      );
      column = table.columns.find((c) => !used.has(c.name)) || null;
      if (!column) {
        notify('All columns from this table are already added.', 'warn');
        return null;
      }
    }
    if ((section.controls || []).some((c) => c.table === table.name && c.field === column?.name)) {
      notify('That column is already in this section.', 'warn');
      return null;
    }
    const control = { ...makeControl(column, table.name, (section.controls || []).length), tableId: table.id };
    store.commit((d) => insertControl(d, section.id, control));
    const target = sectionEntry || (entry?.section ? entry : null);
    setSelection({ kind: 'Control', id: control.id });
    if (target) {
      setActive({
        pageId: target.page.id,
        tabId: target.tab?.id ?? null,
        childId: target.child?.id ?? null,
      });
    }
    notify(`Control “${column.label}” added`);
    return control.id;
  };

  const addTabByKey = (key: string, targetPageId?: string | null): string | null => {
    const schemaTab = (doc.schemas?.tabs?.tabs || []).find((t) => t.key === key);
    if (!schemaTab) {
      notify('Tab not found in schema.', 'warn');
      return null;
    }
    const target = doc.pages.find((p) => p.id === targetPageId) || page;
    if (!target) {
      const newPage = makePage('Page 1');
      newPage.tabControl = true;
      const tab = makeTabFromSchema(schemaTab, 0);
      store.commit((d) => ({ ...d, pages: [...d.pages, { ...newPage, tabs: [tab] }] }));
      setSelection({ kind: 'Tab', id: tab.id });
      setActive({ pageId: newPage.id, tabId: tab.id, childId: null });
      notify(`Page + tab “${tab.name}” added`);
      return tab.id;
    }
    const existing = (target.tabs || []).find((t) => t.schemaKey === key);
    if (existing) {
      if (!existing.visible) store.commit((d) => updateNode(d, existing.id, { visible: true }));
      select('Tab', existing.id);
      notify(`Tab “${existing.name}” shown`);
      return existing.id;
    }
    const tab = makeTabFromSchema(schemaTab, (target.tabs || []).length);
    store.commit((d) => {
      const withControl = pageHasTabControl(target)
        ? d
        : updateNode(d, target.id, { tabControl: true });
      return insertTab(withControl, target.id, tab);
    });
    setSelection({ kind: 'Tab', id: tab.id });
    setActive({ pageId: target.id, tabId: tab.id, childId: null });
    notify(`Tab “${tab.name}” added`);
    return tab.id;
  };

  const addChildByKey = (
    targetTabId: string | null | undefined,
    tabKey: string,
    childKey: string
  ): string | null => {
    const target =
      (targetTabId ? locate(doc, targetTabId)?.tab : null) ||
      page?.tabs?.find((t) => t.schemaKey === tabKey) ||
      activeTab;
    if (!target) {
      notify('Add or select a parent tab first.', 'warn');
      return null;
    }
    if (target.locked) {
      notify(`Tab “${target.name}” is locked. Unlock it first.`, 'warn');
      return null;
    }
    const schemaTab = (doc.schemas?.tabs?.tabs || []).find((t) => t.key === tabKey);
    const schemaChild = schemaTab?.children?.find((c) => c.key === childKey) || {
      name: childKey,
      key: childKey,
    };
    const existing = (target.children || []).find((c) => c.schemaKey === schemaChild.key);
    if (existing) {
      if (!existing.visible) store.commit((d) => updateNode(d, existing.id, { visible: true }));
      select('Child', existing.id);
      notify(`Child tab “${existing.name}” shown`);
      return existing.id;
    }
    return requestChild(target.id, { name: schemaChild.name, key: schemaChild.key });
  };

  const addColumn = (
    sectionId: string,
    tableName?: string | null,
    fieldName?: string | null
  ): string | null => {
    const found = locate(store.ref.current, sectionId);
    const section = found?.section;
    if (section?.sectionType !== 'List') return addControl(sectionId, tableName, fieldName);
    const table = getTable(store.ref.current, tableName);
    const column = table?.columns.find(c => c.name === fieldName);
    if (!table || !column || section.locked) return null;
    const grid = section.gridSettings ?? newGridSettings(table);
    if (grid.referenceOnly || grid.tableId !== table.id) { notify('Choose an editable grid source first.', 'warn'); return null; }
    const existing = grid.columns.find(c => c.ColumnID === column.id);
    const columns = existing ? grid.columns.map(c => c.ColumnID === column.id ? { ...c, IsHidden: false } : c)
      : [...grid.columns, defaultGridColumn(column, Math.max(-1, ...grid.columns.map(c => c.ColumnOrder)) + 1, false)];
    store.commit(d => updateNode(d, section.id, { gridSettings: { ...grid, columns } }));
    return section.id;
  };

  /* ---------------- db column selection / insertion ---------------- */
  const selectDbColumn = (table: TableSchemaItem, column: TableColumn) => {
    // Keep the section selected so the DbColumn list can target its details.
    setDbColumnSelection({ table, column });
    setShowRight(true);
  };

  const addDbColumn = (table: TableSchemaItem, column: TableColumn) => {
    const sectionId = entry?.section?.id || firstSection?.id;
    if (!sectionId) {
      notify('Select a section first, then add a column.', 'warn');
      return;
    }
    const id = addColumn(sectionId, table.name, column.name);
    if (id) {
      selectDbColumn(table, column);
      notify(`${table.name}.${column.name} added to section`);
    }
  };

  // Add every column of a table in one commit (single undo step, no repeated clicks).
  const addAllColumns = (sectionId: string, table: TableSchemaItem) => {
    const sectionEntry = sectionId ? locate(doc, sectionId) : null;
    const section = sectionEntry?.section;
    if (!section) {
      notify('Select a section first, then add columns.', 'warn');
      return;
    }
    if (section.locked) {
      notify(`Section “${section.name}” is locked. Unlock it first.`, 'warn');
      return;
    }
    if (section.sectionType === 'List') {
      const grid = section.gridSettings ?? newGridSettings(table);
      if (grid.referenceOnly || grid.tableId !== table.id) { notify('Choose an editable grid source first.', 'warn'); return; }
      const existing = new Set(grid.columns.map(c => c.ColumnID));
      const columns = [...grid.columns.map(c => ({ ...c, IsHidden: c.ColumnID === table.metadata?.primaryKeyColumnId })), ...table.columns.filter(c => !existing.has(c.id)).map((c,i) => defaultGridColumn(c, Math.max(-1,...grid.columns.map(x=>x.ColumnOrder))+1+i, c.id === table.metadata?.primaryKeyColumnId))];
      store.commit(d => updateNode(d, section.id, { gridSettings: { ...grid, columns } })); return;
    }
    if ((sectionEntry && effectiveRootKind(sectionEntry.page) !== 'Page' && sectionEntry.page.primaryTableId !== table.id)) {
      notify('Select a detail section and its primary table.', 'warn'); return;
    }
    const existing = new Set((section.controls || []).map((c) => `${c.table}|${c.field}`));
    const missing = (table.columns || []).filter(
      (c) => !existing.has(`${table.name}|${c.name}`)
    );
    if (!missing.length) {
      notify(`All columns from “${table.name}” are already in this section.`, 'warn');
      return;
    }
    const startIndex = section.controls?.length || 0;
    store.commit((d) =>
      missing.reduce(
        (next, col, i) =>
          insertControl(next, section.id, { ...makeControl(col, table.name, startIndex + i), tableId: table.id }),
        d
      )
    );
    setSelection({ kind: 'Section', id: section.id });
    setDbColumnSelection(null);
    if (sectionEntry) {
      setActive({
        pageId: sectionEntry.page.id,
        tabId: sectionEntry.tab?.id ?? null,
        childId: sectionEntry.child?.id ?? null,
      });
    }
    notify(`${missing.length} columns added to “${section.name}”`);
  };

  /* ---------------- edit actions ---------------- */
  const update = (id: string, patch: NodePatch, key?: string) => {
    const requestedName = typeof patch?.name === 'string' ? patch.name : null;
    if (requestedName) {
      const found = locate(doc, id, active.pageId);
      if (found) {
        const siblings: Array<{ id: string; name: string }> =
          found.kind === 'Page'
            ? doc.pages.map((p) => ({ id: p.id, name: p.name }))
            : found.kind === 'Tab'
            ? (found.page?.tabs || []).map((t) => ({ id: t.id, name: t.name }))
            : found.kind === 'Child'
            ? (found.tab?.children || []).map((c) => ({ id: c.id, name: c.name }))
            : found.kind === 'Section'
            ? (found.child?.sections || found.page.sections || []).map((s) => ({ id: s.id, name: s.name }))
            : found.kind === 'Control'
            ? (found.section?.controls || []).map((c) => ({ id: c.id, name: c.name }))
            : [];
        const duplicate = siblings.some(
          (s) => s.id !== id && s.name.trim().toLowerCase() === requestedName.trim().toLowerCase()
        );
        if (duplicate) {
          notify(`A ${found.kind} named “${requestedName}” already exists.`, 'warn');
          return;
        }
      }
    }
    store.commit((d) => {
      if (key !== 'grid') {
        const found=locate(d,id,active.pageId);
        const next=updateNode(d,id,patch);
        return found?.page.rootKind==='Component' && (patch.gridSettings!==undefined||patch.sectionComponent!==undefined)?synchronizeRelatedPlacements(next,found.page.id):next;
      }
      const kind = locate(d, id, active.pageId)?.kind;
      if (kind === 'Section') return placeSection(d, id, patch);
      if (kind === 'Control') return placeControl(d, id, patch);
      return d;
    }, key ? `u:${key}:${id}` : undefined);
  };

  const updateMany = (ids: string[], patch: NodePatch, key?: string) => {
    if (!ids.length) return;
    store.commit(
      (d) => ids.reduce((next, id) => placeControl(next, id, patch), d),
      key ? `multi:${key}` : undefined
    );
  };

  const toggleLockMany = (ids: string[], locked: boolean) => {
    if (!ids.length) return;
    store.commit((d) => ids.reduce((next, id) => updateNode(next, id, { locked }), d));
  };

  const deletionBlocked = startupPending || loadingPage || persistence.busy || persistence.hasUncertainSave ||
    !!metadataEdit || !!metadataBlocker || !!store.storageError || !!tabs.storageError;

  const undoPendingDelete = (pageId: number) => {
    if (deletionBlocked) {
      notify('Resolve the pending Designer operation before restoring this design.', 'warn');
      return;
    }
    try {
      if (!store.ref.current.pendingPageDeletes?.includes(pageId)) return;
      store.commit(d => restorePendingDesignerDeletion(d, pageId));
      notify('Saved design restored to the draft.');
    } catch (failure) {
      notify(getApiFailure(failure).message, 'warn');
    }
  };

  const stageDesignDeletion = async (target: string | number, module = false) => {
    if (deletionBlocked || opening.current || deletionReview) {
      notify('Resolve the pending Designer operation before deleting.', 'warn');
      return;
    }
    if (catalog.loading || catalog.error) {
      notify('Refresh the design catalog before deleting a design.', 'warn');
      return;
    }
    const before = store.ref.current;
    let working = before;
    const pageIdOf = (key: string) => working.persistence?.identities[key]?.entityId;
    const loadRoot = async (pageId: number) => {
      if (!working.pages.some(p => pageIdOf(p.id) === pageId))
        working = mergeLoadedDesignerDocument(working, await persistence.load(pageId));
    };
    opening.current = true;
    setLoadingPage(true);
    try {
      if (typeof target === 'number') await loadRoot(target);
      const root = working.pages.find(p => typeof target === 'number' ? pageIdOf(p.id) === target : p.id === target);
      if (!root) throw new Error('The requested design is missing.');
      const rootId = pageIdOf(root.id);
      const targets = new Set([root.id]);
      if (module && rootId != null) {
        const owners = relatedDesignUsages(working, catalog.pages, root).filter(usage => usage.role === 'Owning module');
        for (const owner of owners) {
          if (owner.pageId != null) await loadRoot(owner.pageId);
          const owned = working.pages.find(p => owner.clientKey === p.id || owner.pageId != null && owner.pageId === pageIdOf(p.id));
          if (owned) targets.add(owned.id);
        }
        for (const owned of working.pages.filter(p => targets.has(p.id))) {
          const form = owned.sectionComponent;
          if (!form) continue;
          if (form.AddEditDesignPageID != null && !before.pendingPageDeletes?.includes(form.AddEditDesignPageID))
            await loadRoot(form.AddEditDesignPageID);
          const linked = working.pages.find(p => form.addEditClientKey === p.id || form.AddEditDesignPageID != null && form.AddEditDesignPageID === pageIdOf(p.id));
          if (linked) targets.add(linked.id);
        }
      }
      const designs = working.pages.filter(p => targets.has(p.id));
      const deletedIds = designs.flatMap(p => {
        const id = pageIdOf(p.id);
        return id != null ? [id] : [];
      });
      const registered = working.persistence?.committed.AppPages.find(p => deletedIds.includes(p.PageID) && p.CrudModuleID != null);
      if (registered) throw new Error(registered.PageName + ' is registered under MPM. Its deletion requires the reviewed shared-artifact retirement workflow.');
      if (designs.some(p => p.locked)) throw new Error('Unlock the designs before deleting them.');
      const links = designs.flatMap(p => relatedDesignUsages(working, catalog.pages, p).map(usage => ({
        ...usage,
        internal: usage.pageId != null ? deletedIds.includes(usage.pageId) :
          usage.clientKey != null && targets.has(locate(working, usage.clientKey)?.page.id ?? ''),
        design: p.name,
      })));
      const external = links.filter(link => !link.internal);
      const source = (p: PageNode) => working.schemas.tables.tables.find(table => table.id === p.primaryTableId)?.name
        ?? (p.primaryTableId != null ? 'Table ' + p.primaryTableId : 'No primary table');
      setDeletionReview({
        title: module ? 'Delete Module' : 'Delete Design',
        designs: designs.map(p => p.name + ' (' + source(p) + ')'),
        links: links.map(link => link.design + ' - ' + link.role + ' - ' + link.label + (link.internal ? '' : ' (blocks deletion)')),
        blocked: external.length > 0,
        confirm: () => {
          setDeletionReview(null);
          if (store.ref.current !== before) {
            notify('The working draft changed. Review the deletion again.', 'warn');
            return;
          }
          store.commit(() => ({...working, pages:working.pages.filter(p => !targets.has(p.id)),
            pendingPageDeletes:[...new Set([...(working.pendingPageDeletes ?? []), ...deletedIds])]}));
          if (active.pageId && targets.has(active.pageId)) resetSelection();
          notify(deletedIds.length ? 'Deletion pending. Final Save commits it to SQL.' : 'Design removed from the draft.', 'warn');
        },
      });
    } catch (failure) {
      notify(getApiFailure(failure).message, 'warn');
    } finally {
      opening.current = false;
      setLoadingPage(false);
    }
  };

  const removeById = (id: string): boolean => {
    const found = locate(doc, id, active.pageId);
    if (!found) return false;
    if (guardLocked(found)) return false;
    if (found.kind === 'Tab' && effectiveRootKind(found.page) === 'Page' && found.page.tabs.length === 1) {
      notify('A Page requires at least one Parent Tab. Hide it instead of deleting it.', 'warn');
      return false;
    }
    if (found.kind === 'Page') {
      void stageDesignDeletion(id);
      return false;
    }
    store.commit((d) => removeNode(d, id));
    if (selectedControlIds.includes(id)) setSelectedControlIds([]);
    if (selection?.id === id) setSelection(null);
    notify(`${found.kind} deleted`, 'warn');
    return true;
  };

  const removeSelectedControls = (ids: string[]): boolean => {
    const current = store.ref.current;
    const targets = ids
      .map((id) => locate(current, id))
      .filter((e): e is LocateEntry => e?.kind === 'Control' && !e.node.locked && !e.section?.locked);
    if (!targets.length) return false;
    const deletable = targets.map((e) => e.node.id);
    store.commit((d) => deletable.reduce((next, id) => removeNode(next, id), d));
    setSelectedControlIds([]);
    setSelection(null);
    notify(`${deletable.length} controls deleted`, 'warn');
    return true;
  };

  const multiControlSelection = entry?.kind === 'Control' && selectedControlIds.length > 1 &&
    selectedControlIds.includes(entry.node.id);
  const canDeleteSelection = multiControlSelection
    ? selectedControlIds.some((id) => {
        const target = locate(doc, id, active.pageId);
        return target?.kind === 'Control' && !target.node.locked && !target.section?.locked;
      })
    : !!entry && !entry.node.locked && (entry.kind !== 'Control' || !entry.section?.locked);
  const deleteSelection = () => {
    if (!entry || !canDeleteSelection) return;
    if (multiControlSelection) removeSelectedControls(selectedControlIds);
    else removeById(entry.node.id);
  };

  const undoAll = () => {
    store.undo();
    setSelectedControlIds([]);setSelection(null);setDbColumnSelection(null);
  };

  const redoAll = () => {
    const before=new Set(store.ref.current.pages.map(p=>p.id));
    store.redo();
    const added=store.ref.current.pages.filter(p=>!before.has(p.id));
    if(added.length&&!store.ref.current.pages.some(p=>p.id===active.pageId))setActive({pageId:added[0].id,tabId:null,childId:null});
    setSelectedControlIds([]);setSelection(null);setDbColumnSelection(null);
  };

  /* ---------------- lock / clipboard / context menu ---------------- */
  const toggleLock = (id: string) => {
    const found = locate(doc, id, active.pageId);
    if (!found || found.kind === 'Page') return;
    const next = !found.node.locked;
    store.commit((d) => updateNode(d, id, { locked: next }));
    notify(next ? `${found.kind} locked` : `${found.kind} unlocked`);
  };

  const guardLocked = (found: LocateEntry | null): boolean => {
    const locked = found?.node.locked ? found.node : found?.kind === 'Control' && found.section?.locked
      ? found.section : null;
    if (locked) {
      notify(`${locked.type} is locked. Unlock it first.`, 'warn');
      return true;
    }
    return false;
  };

  const moveIndex = (id: string, dir: number) => {
    const found = locate(doc, id, active.pageId);
    if (!found || guardLocked(found)) return;
    store.commit((d) => moveNodeIndex(d, id, dir));
  };

  const moveIndexMany = (ids: string[], dir: number) => {
    if (!ids.length) return;
    const found = ids.map((id) => locate(doc, id, active.pageId));
    if (found.some((entry) => !entry || guardLocked(entry))) return;
    store.commit((d) => moveNodesIndex(d, ids, dir));
  };

  const setIndex = (id: string, value: number) => {
    const found = locate(doc, id, active.pageId);
    if (!found || guardLocked(found)) return;
    store.commit((d) => setNodeIndex(d, id, value));
  };

  const resizeNode = (id: string, patch: NodePatch) => {
    const base = store.ref.current;
    const found = locate(base, id);

    if (found?.kind === 'Control' && selectedControlIds.length > 1 &&
      selectedControlIds.includes(id)) {
      // Resize handles belong to the primary control; apply the same delta to all.
      const origin = found.control!;
      const dRow = (patch.row ?? origin.row) - origin.row;
      const dCol = (patch.col ?? origin.col) - origin.col;
      const dRowSpan = (patch.rowSpan ?? origin.rowSpan) - origin.rowSpan;
      const dColSpan = (patch.colSpan ?? origin.colSpan) - origin.colSpan;
      store.commit(() => selectedControlIds.reduce((next, controlId) => {
        const target = locate(base, controlId);
        if (target?.kind !== 'Control' || !target.control || target.control.locked ||
          target.section?.locked) return next;
        const cols = sectionColumns(target.section);
        const colSpan = Math.max(1, Math.min(cols, target.control.colSpan + dColSpan));
        return placeControl(next, controlId, {
          row: Math.max(0, target.control.row + dRow),
          col: Math.max(0, Math.min(cols - colSpan, target.control.col + dCol)),
          rowSpan: Math.max(1, target.control.rowSpan + dRowSpan),
          colSpan,
        });
      }, base));
      return;
    }

    if (found?.kind === 'Control') {
      store.commit(() => placeControl(base, id, patch));
      return;
    }
    if (found?.kind !== 'Section') return;
    const section = found.section!;
    if (section.row === patch.row && section.col === patch.col &&
      section.rowSpan === patch.rowSpan && section.colSpan === patch.colSpan) {
      return;
    }
    const next = placeSection(base, id, patch);
    store.commit(() => next);
  };

  const resetSize = (id: string) => {
    const found = locate(doc, id, active.pageId);
    if (!found || guardLocked(found)) return;
    const section = found.section;
    const layout = found.kind === 'Section' ? section : found.control;
    if (!layout) return;
    const sectionCols = section ? sectionColumns(section) : GRID_COLS;
    const defaults = found.kind === 'Section' && section
      ? {
          rowSpan: section.autoHeight
            ? sectionRowSpanForControls(section.controls || [], sectionCols)
            : 1,
          colSpan: section.sectionType === 'Detail' ? 4 : (found.page.layoutUnits ?? GRID_COLS),
        }
      : { rowSpan: 1, colSpan: Math.min(4, sectionCols) };
    if (layout.rowSpan === defaults.rowSpan && layout.colSpan === defaults.colSpan) return;
    let next = found.kind === 'Section' ? placeSection(doc, id, defaults) : placeControl(doc, id, defaults);
    if (found.kind === 'Section' && section?.autoHeight && next !== doc) {
      next = updateNode(next, id, { autoHeight: true });
    }
    if (next === doc) {
      notify('A locked item blocks the default size.', 'warn');
      return;
    }
    store.commit(() => next);
    notify(`${found.kind} size reset`);
  };

  const copyNode = (found: LocateEntry | null) => {
    if (!found) return;
    setClipboard({ kind: found.kind, node: cloneNodeDeep(found.node) });
    notify(`${found.kind} “${found.node.name}” copied`);
  };

  const cutNode = (found: LocateEntry | null) => {
    if (!found || guardLocked(found)) return;
    if (!removeById(found.node.id)) return;
    setClipboard({ kind: found.kind, node: cloneNodeDeep(found.node) });
    notify(`${found.kind} “${found.node.name}” cut`);
  };

  /* Insert a clone of a node into the container implied by the current selection. */
  const insertNodeClone = (source: ClipboardState | null, rename = false): AnyNode | null => {
    if (!source) return null;
    const node = cloneNodeDeep(source.node);
    if (rename) {
      const suffix = node.type === 'Tab' || node.type === 'Child' ? 'Copy' : ' copy';
      node.name += suffix;
    }

    if (source.kind === 'Page') {
      const pageNode = node as PageNode;
      store.commit((d) => ({ ...d, pages: [...d.pages, pageNode] }));
      setSelection({ kind: 'Page', id: pageNode.id });
      setActive({ pageId: pageNode.id, tabId: null, childId: null });
      notify(`Page “${pageNode.name}” duplicated`);
      return pageNode;
    }

    if (source.kind === 'Tab') {
      const dest = entry?.page || page;
      if (!dest) {
        notify('Create a page first.', 'warn');
        return null;
      }
      const tabNode = node as TabNode;
      store.commit((d) => insertTab(d, dest.id, tabNode));
      setSelection({ kind: 'Tab', id: tabNode.id });
      setActive({ pageId: dest.id, tabId: tabNode.id, childId: tabNode.children?.[0]?.id ?? null });
      notify(`Tab “${tabNode.name}” added`);
      return tabNode;
    }

    if (source.kind === 'Child') {
      const dest = entry?.tab || activeTab;
      if (!dest) {
        notify('Add or select a parent tab first.', 'warn');
        return null;
      }
      if (dest.locked) {
        notify(`Tab “${dest.name}” is locked. Unlock it first.`, 'warn');
        return null;
      }
      const childNode = node as ChildNode;
      store.commit((d) => insertChild(d, dest.id, childNode));
      setSelection({ kind: 'Child', id: childNode.id });
      setActive({
        pageId: entry?.page?.id || active.pageId,
        tabId: dest.id,
        childId: childNode.id,
      });
      notify(`Child tab “${childNode.name}” added`);
      return childNode;
    }

    if (source.kind === 'Section') {
      const dest = entry?.child || activeChild;
      if (!canAddSection(dest)) return null;
      const sectionNode = node as SectionNode;
      store.commit((d) => insertSection(d, dest.id, sectionNode));
      setSelection({ kind: 'Section', id: sectionNode.id });
      setActive({
        pageId: entry?.page?.id || active.pageId,
        tabId: entry?.tab?.id || active.tabId,
        childId: dest.id,
      });
      notify(`Section “${sectionNode.name}” added`);
      return sectionNode;
    }

    const dest = entry?.section || firstSection;
    if (!dest) {
      notify('Add or select a section first.', 'warn');
      return null;
    }
    if (dest.locked) {
      notify(`Section “${dest.name}” is locked. Unlock it first.`, 'warn');
      return null;
    }
    const controlNode = node as ControlNode;
    store.commit((d) => insertControl(d, dest.id, controlNode));
    setSelection({ kind: 'Control', id: controlNode.id });
    setActive({
      pageId: entry?.page?.id || active.pageId,
      tabId: entry?.tab?.id || active.tabId,
      childId: entry?.child?.id || active.childId,
    });
    notify(`Control “${controlNode.name}” added`);
    return controlNode;
  };

  const pasteNode = () => {
    if (!clipboard) {
      notify('Nothing copied yet. Select something and press Ctrl+C.', 'warn');
      return;
    }
    insertNodeClone(clipboard);
  };

  const duplicateNode = (found: LocateEntry | null) => {
    if (!found || guardLocked(found)) return;
    insertNodeClone({ kind: found.kind, node: found.node }, true);
  };

  const openContextMenu = (kind: NodeKind, id: string, x: number, y: number) => {
    if (!locate(doc, id, active.pageId)) return;
    if (kind !== 'Control' || !selectedControlIds.includes(id)) select(kind, id);
    setMenu({ kind, id, x, y });
  };

  const exportNode = async (found: LocateEntry, mode: 'svg' | 'image') => {
    try {
      const where =
        mode === 'svg'
          ? await copyNodeAsSvg(found.node, found.kind)
          : await copyNodeAsImage(found.node, found.kind);
      notify(
        where === 'clipboard'
          ? `${found.kind} copied to clipboard`
          : `${found.kind} downloaded (clipboard unavailable)`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not export this element.', 'warn');
    }
  };

  const openStyleFor = (kind: NodeKind) => {
    setSchemaModal({ open: true, tab: kind === 'Section' ? 'sections' : 'tabs' });
  };
  const openDataFor = (kind: NodeKind) => {
    setSchemaModal({
      open: true,
      tab: kind === 'Control' ? 'table' : kind === 'Section' ? 'sections' : 'tabs',
    });
  };

  const menuItems = (): MenuItem[] => {
    if (!menu) return [];
    const found = locate(doc, menu.id);
    if (!found) return [];
    const locked = !!found.node.locked || (found.kind === 'Control' && !!found.section?.locked);
    const isPage = found.kind === 'Page';
    const groupDelete = found.kind === 'Control' && selectedControlIds.length > 1 &&
      selectedControlIds.includes(found.node.id);
    return [
      { label: 'Cut', shortcut: 'Ctrl+X', disabled: locked, onClick: () => cutNode(found) },
      { label: 'Copy', shortcut: 'Ctrl+C', onClick: () => copyNode(found) },
      { label: 'Paste', shortcut: 'Ctrl+V', disabled: !clipboard, onClick: pasteNode },
      {
        label: 'Duplicate',
        shortcut: 'Ctrl+D',
        disabled: locked,
        onClick: () => duplicateNode(found),
      },
      {
        label: groupDelete ? `Delete ${selectedControlIds.length} controls` : 'Delete',
        shortcut: 'Del',
        danger: true,
        disabled: locked,
        onClick: () => groupDelete
          ? removeSelectedControls(selectedControlIds)
          : removeById(found.node.id),
      },
      { separator: true },
      { label: 'Edit Style…', onClick: () => openStyleFor(found.kind) },
      { label: 'Edit Data…', onClick: () => openDataFor(found.kind) },
      ...(found.kind === 'Section' || found.kind === 'Control'
        ? [
            {
              label: 'Reset size',
              disabled: locked,
              onClick: () => resetSize(found.node.id),
            },
          ]
        : []),
      { separator: true },
      {
        label: 'Bring to Front',
        disabled: locked || isPage,
        onClick: () => setIndex(found.node.id, 999),
      },
      {
        label: 'Send to Back',
        disabled: locked || isPage,
        onClick: () => setIndex(found.node.id, 0),
      },
      {
        label: 'Move Earlier',
        disabled: locked || isPage,
        onClick: () => moveIndex(found.node.id, -1),
      },
      {
        label: 'Move Later',
        disabled: locked || isPage,
        onClick: () => moveIndex(found.node.id, 1),
      },
      { separator: true },
      { label: found.node.locked ? 'Unlock' : 'Lock', onClick: () => toggleLock(found.node.id) },
      { separator: true },
      { label: 'Copy as Image', onClick: () => exportNode(found, 'image') },
      { label: 'Copy as SVG', onClick: () => exportNode(found, 'svg') },
    ];
  };

  const toggleSchemaTab = (schemaTab: TabSchemaTab, checked: boolean) => {
    if (!page) {
      notify('Create a page first.', 'warn');
      return;
    }
    const instance = (page.tabs || []).find((t) => t.schemaKey === schemaTab.key);
    if (instance) {
      store.commit((d) => updateNode(d, instance.id, { visible: checked }));
      notify(checked ? `Tab “${instance.name}” shown` : `Tab “${instance.name}” hidden`);
      return;
    }
    if (!checked) return;
    const tab = makeTabFromSchema(schemaTab, (page.tabs || []).length);
    store.commit((d) => {
      const withControl = pageHasTabControl(page)
        ? d
        : updateNode(d, page.id, { tabControl: true });
      return insertTab(withControl, page.id, tab);
    });
    setSelection({ kind: 'Tab', id: tab.id });
    setActive({ pageId: page.id, tabId: tab.id, childId: null });
    notify(`Tab “${tab.name}” added`);
  };

  const toggleSchemaChild = (
    schemaTab: TabSchemaTab,
    schemaChild: TabSchemaChild,
    checked: boolean
  ) => {
    if (!page) return;
    const tabInstance = (page.tabs || []).find((t) => t.schemaKey === schemaTab.key);
    if (!tabInstance) {
      notify('Add the parent tab first.', 'warn');
      return;
    }
    const instance = (tabInstance.children || []).find((c) => c.schemaKey === schemaChild.key);
    if (instance) {
      store.commit((d) => updateNode(d, instance.id, { visible: checked }));
      notify(
        checked ? `Child tab “${instance.name}” shown` : `Child tab “${instance.name}” hidden`
      );
      return;
    }
    if (!checked) return;
    requestChild(tabInstance.id, { name: schemaChild.name, key: schemaChild.key });
  };

  /* ---------------- drag & drop routing ---------------- */
  const dropPayload = (payload: DragPayload | null, target?: DropTarget): unknown => {
    if (!payload) return;
    if (payload.source === 'related') {
      if(payload.workspaceId!==workspaceId || startupPending || loadingPage || metadataEdit || persistence.busy || persistence.hasUncertainSave) return;
      const current=store.ref.current;
      const id=target?.kind==='section'?target.sectionId:target?.kind==='child'?target.childId:undefined;
      const found=id?locate(current,id):null;
      const child=found?.child;
      const table=current.schemas.tables.tables.find(t=>t.id===payload.tableId);
      const parent=current.schemas.tables.tables.find(t=>t.id===found?.page.primaryTableId);
      if(!canSetupRelated(found)||!child||!table||!parent||table.id===parent.id || found?.tab?.tableId!=null && found.tab.tableId!==parent.id){
        notify('Drop a different registered table or component on an unlocked Detail tab or empty SectionList.', 'warn');return;
      }
      if(payload.kind==='component'&&!designChoices(current,catalog.pages,table.id,'Component').some(c=>c.value===payload.component)){
        notify('The reusable component is no longer available. Refresh the catalog.', 'warn');return;
      }
      let section=target?.kind==='section'?found?.section:undefined;
      if(section&&(section.gridSettings||section.relatedGrid||section.controls.length)){
        notify('Drop onto an empty SectionList or the Detail canvas. Existing configurations are protected.', 'warn');return;
      }
      let next=current;
      if(!section){
        const names=new Set(child.sections.map(s=>s.name.toLowerCase()));
        let name=table.metadata?.tableLabel||table.name; const base=name;
        for(let n=2;names.has(name.toLowerCase());n++)name=`${base} ${n}`;
        section=makeSection({name},child.sections.length,'List');
        next=insertSection(next,child.id,section);
      }
      next=updateNode(next,section.id,draftSource(table,parent));
      store.commit(()=>next);setRelatedHint({sectionId:section.id,component:payload.kind==='component'?payload.component:undefined});
      setSelection({kind:'Section',id:section.id});setActive({pageId:found!.page.id,tabId:found!.tab?.id??null,childId:child.id});setDbColumnSelection(null);setSelectedControlIds([]);setShowRight(true);return section.id;
    }
    if (payload.source === 'canvas') {
      if (target?.row == null || target.col == null) return;
      const row = Math.max(0, target.row - payload.rowOffset);
      const col = Math.max(0, target.col - payload.colOffset);
      const current = store.ref.current;
      const source = locate(current, payload.id);
      if (!source) return;
      let next = current;
      if (payload.kind === 'section' && target.childId === (source.child?.id ?? source.page.id) && !source.child?.locked) {
        next = placeSection(current, payload.id, { row, col }, true);
      } else if (payload.kind === 'control' && target.sectionId) {
        const ids = payload.ids?.length ? payload.ids : [payload.id];
        next = ids.length > 1
          ? moveControlsTo(current, ids, target.sectionId, row, col)
          : moveControlTo(current, payload.id, target.sectionId, row, col);
        if (next !== current && ids.length > 1) {
          store.commit(() => next);
          select(source.kind, payload.id);
          setSelectedControlIds(ids.filter((id) => !!locate(next, id)));
          return;
        }
      }
      if (next !== current) {
        store.commit(() => next);
        select(source.kind, payload.id);
      }
      return;
    }
    if (payload.source === 'tool') {
      if (isRootKind(payload.tool)) return chooseRoot(payload.tool, target?.pageId ?? page?.id);
      if (payload.tool === 'tabControl') return addTabControl(target?.pageId || page?.id);
      if (payload.tool === 'pageList') return addPageList(target?.childId);
      if (payload.tool === 'sectionList')
        return addSection(target?.childId || entry?.child?.id || activeChild?.id, 'List');
      if (payload.tool === 'sectionDetail')
        return addSection(target?.childId || entry?.child?.id || activeChild?.id, 'Detail');
      if (payload.tool === 'control')
        return addControl(target?.sectionId || entry?.section?.id || firstSection?.id);
      return;
    }
    if (payload.source === 'schema') {
      if (payload.kind === 'tab') return addTabByKey(payload.key, target?.pageId || page?.id);
      if (payload.kind === 'child') {
        const tabId =
          target?.tabId ||
          page?.tabs?.find((t) => t.schemaKey === payload.tabKey)?.id ||
          activeTab?.id;
        return addChildByKey(tabId, payload.tabKey, payload.key);
      }
      if (payload.kind === 'section')
        return addSectionByKey(
          target?.childId || entry?.child?.id || activeChild?.id,
          payload.key
        );
      if (payload.kind === 'column')
        return addColumn(
          target?.sectionId || entry?.section?.id || firstSection?.id || '',
          payload.table,
          payload.field
        );
    }
  };

  /* ---------------- document actions ---------------- */
  const doAutoLayout = () => {
    store.commit((d) => autoLayoutDoc(d));
    notify('Grid re-flowed using the selected canvas width');
  };

  const fileName = () =>
    (doc.meta?.title || 'ui-schema').replace(/[^\w\- ]+/g, '_').trim().replace(/\s+/g, '-') ||
    'ui-schema';

  const saveDraft = async () => {
    if(store.storageError||tabs.storageError){
      if(!(await askConfirm('Recovery storage is invalid. Export the existing raw recovery and replace it with the currently visible working set and tab order?','Repair Recovery Storage')))return;
      try{downloadJson('SmartOffice-Recovery-Before-Repair.json',exportWorkspaceRecovery(workspaceId));}catch(failure){notify(getApiFailure(failure).message,'warn');return;}
      const ok=store.repairStorage()&&tabs.checkpoint(tabs.state);notify(ok?'Recovery repaired and draft saved':'Recovery repair failed; original export retained',ok?'ok':'warn');return;
    }
    const ok = store.saveNow();
    notify(ok ? 'Draft saved to this browser' : 'Could not save draft', ok ? 'ok' : 'warn');
  };

  const reviewingDeletionSave = useRef(false);
  const finalSave = async () => {
    if (startupPending || loadingPage || persistence.busy || metadataEdit || metadataBlocker || deletionReview || closeDraftKeys.length || reviewingDeletionSave.current) return;
    if(store.storageError||tabs.storageError){notify('Repair recovery storage with Save Draft before Final Save.','warn');return;}
    const reconcilePrevious = persistence.hasUncertainSave;
    if(!reconcilePrevious&&guardRelatedMetadata())return;
    const current = store.ref.current;
    const protectedDeletions = current.persistence?.committed.AppPages.filter(p =>
      p.CrudModuleID != null && current.pendingPageDeletes?.includes(p.PageID)) ?? [];
    if (!reconcilePrevious && protectedDeletions.length) {
      notify('Undo the pending deletion of ' + protectedDeletions.map(p => p.PageName).join(', ') +
        ' in Module Explorer. MPM retirement requires a separate reviewed workflow.', 'warn');
      return;
    }
    if (reconcilePrevious && !(await askConfirm(
      'Retry the exact earlier Final Save request? Its committed response will replace the current working design. Export any newer local edits first.',
      'Reconcile Previous Final Save',
    ))) return;
    const reviewedDeletionRevisions = new Map<number, string>();
    if (!reconcilePrevious && current.pendingPageDeletes?.length) {
      reviewingDeletionSave.current = true;
      try {
        const latestDesigns = [];
        for (const id of current.pendingPageDeletes) {
          const incoming = (await persistence.load(id)).persistence?.committed;
          const page = incoming?.AppPages.find(entry => entry.PageID === id);
          const revision = incoming?.Revisions[String(id)];
          if (!page || !revision) throw new Error('Could not verify saved design #' + id + '.');
          if (page.CrudModuleID != null) throw new Error(page.PageName + ' is registered under MPM. Undo its pending deletion in Saved Designs.');
          const changed = revision !== current.persistence?.committed.Revisions[String(id)];
          latestDesigns.push(page.PageName + ' (#' + id + ')' + (changed ? ' [changed in SQL since it was staged]' : ''));
          reviewedDeletionRevisions.set(id, revision);
        }
        if (store.ref.current !== current) throw new Error('The working draft changed. Review Final Save again.');
        if (!(await askConfirm(
          'Permanently delete ' + latestDesigns.join(', ') + ' and their owned layout metadata? This uses the saved SQL revisions just checked.',
          'Confirm Saved Design Deletion',
        ))) return;
      } catch (failure) {
        notify(getApiFailure(failure).message, 'warn');
        return;
      } finally {
        reviewingDeletionSave.current = false;
      }
    }
    if (!reconcilePrevious && store.ref.current.pages.some((page) => page.legacyConversion) && !(await askConfirm(
      'Save the proposed legacy layout conversion? Parent Tab and canvas placements will be normalized. Existing child and section IDs are retained. Missing field placements are not invented.',
      'Confirm Legacy Conversion',
    ))) return;
    try {
      if (!reconcilePrevious) {
        const invalid = store.ref.current.pages.find(item => item.rootKind === null ||
          (item.purpose && ['Main', 'AddEdit', 'Search', 'Lookup'].includes(item.purpose) && item.primaryTableId == null));
        if (invalid) {
          setActive({ pageId: invalid.id, tabId: null, childId: null });
          setSelection({ kind: 'Page', id: invalid.id });
          setShowRight(true);
          notify(invalid.rootKind === null ? 'Select a root component.' : 'Select a Primary Table in Properties.', 'warn');
          return;
        }
      }
      if (reviewedDeletionRevisions.size && store.ref.current !== current)
        throw new Error('The working draft changed. Review Final Save again.');
      if (!store.persistRecovery()) throw new Error('Browser recovery storage is unavailable. Save or export the draft before Final Save.');
      const submitted = store.ref.current;
      const saved = await persistence.save(submitted, reconcilePrevious, reviewedDeletionRevisions);
      if (store.ref.current !== submitted) {
        // Keep newer edits and the durable request receipt. A successful response
        // does not authorize replacing a document changed while saving.
        const recovered = store.persistRecovery();
        throw new Error(recovered
          ? 'SQL saved the submitted design. Newer local edits were preserved; reconcile the earlier Final Save after exporting them.'
          : 'SQL saved the submitted design. Export the newer local edits now; browser recovery storage is unavailable.');
      }
      const restoredPath = active.pageId ? resolvePageLocation(saved, describeLocation(submitted, { pageId: active.pageId, tabId: activeTab?.id ?? null, childId: activeChild?.id ?? null })) : {pageId:null,tabId:null,childId:null};
      const nextTabs=remapDesignTabs(tabs.state,submitted,saved);
      const localSaved = store.acceptCommitted(saved);
      const tabsSaved=tabs.checkpoint(nextTabs);
      setActivePath(restoredPath.pageId&&nextTabs.open.some(t=>t.clientKey===restoredPath.pageId)?restoredPath:nextTabs.activeKey?resolvePageLocation(saved,nextTabs.locations[nextTabs.activeKey]??{path:{pageId:nextTabs.activeKey,tabId:null,childId:null},pageId:null,tabLayoutId:null,childLayoutId:null}):{pageId:null,tabId:null,childId:null});
      void catalog.refresh();
      const checkpointComplete = localSaved && tabsSaved && persistence.completeLocalCheckpoint();
      notify(checkpointComplete ? 'Final Save All committed to SQL Server' : 'SQL saved; browser recovery checkpoint remains unresolved', checkpointComplete ? 'ok' : 'warn');
    } catch (failure) {
      notify(getApiFailure(failure).message, 'warn');
    }
  };

  const previewFinalSchema = () => {
    try {
      setFinalPreviewData(serializeDesignerDocument(store.ref.current));
      setFinalPreviewOpen(true);
    } catch (failure) {
      notify(getApiFailure(failure).message, 'warn');
    }
  };

  const downloadFinalSave = () => {
    if (!finalPreviewData) return;
    downloadJson(`${fileName()}-FinalUISchema.json`, finalPreviewData);
    notify('JSON exported (no database changes)');
    setFinalPreviewOpen(false);
  };

  const resetSelection = () => {
    setSelection(null);setSelectedControlIds([]);setControlListSelection([]);setDbColumnSelection(null);selectionAnchor.current=null;
  };
  const locationFor = (working:Doc,key:string) => {
    const location=tabs.state.locations[key];
    return resolvePageLocation(working, location?.path.pageId===key ? location : {path:{pageId:key,tabId:null,childId:null},pageId:null,tabLayoutId:null,childLayoutId:null});
  };
  const activateTab = (key:string) => {
    if(!store.ref.current.pages.some(p=>p.id===key))return;
    resetSelection();setActive(locationFor(store.ref.current,key));setSelection({kind:'Page',id:key});
  };
  const closeTabs = (keys: string[], choice?: 'discard' | 'keep') => {
    if (!keys.length || persistence.busy || loadingPage || persistence.hasUncertainSave) return;
    if (!choice && keys.some(key => pendingSummary.direct.has(key))) {
      setCloseDraftKeys(keys);
      return;
    }
    try {
      if (choice === 'discard') {
        const selected = new Set(keys.filter(key => pendingSummary.direct.has(key)));
        store.discardDesigns(working => discardDesignerDrafts(working, selected));
      } else if (!store.persistRecovery()) {
        throw new Error('Browser recovery unavailable; tabs remain open.');
      }
    } catch (failure) {
      setCloseDraftKeys([]);
      notify(getApiFailure(failure).message, 'warn');
      return;
    }
    setCloseDraftKeys([]);
    const next = closeDesignTabs(tabs.state, keys);
    tabs.setState(next);
    if (keys.includes(active.pageId ?? '')) {
      resetSelection();
      setActivePath(next.activeKey ? locationFor(store.ref.current, next.activeKey) : {pageId:null,tabId:null,childId:null});
    }
  };
  const openSavedPages = () => {
    if (startupPending || loadingPage || persistence.busy) return;
    if(persistence.hasUncertainSave){notify('Reconcile the previous Final Save first.','warn');return;}
    setSavedPagesOpen(true);
  };
  const opening = useRef(false);
  const loadSavedPage = async (pageId:number,targetLayoutId?:number) => {
    if(opening.current || persistence.busy)throw new Error('A Designer operation is already in progress.');
    const before=store.ref.current;
    if(before.pendingPageDeletes?.includes(pageId))throw new Error('This design is pending deletion. Use Undo pending deletion in Module Explorer to open it.');
    let working=before;
    let root=working.pages.find(p=>working.persistence?.identities[p.id]?.entityId===pageId);
    opening.current=true;
    try {
      if(!root){
        if(persistence.hasUncertainSave)throw new Error('Reconcile the previous Final Save first.');
        setLoadingPage(true);
        const incoming=await persistence.load(pageId);
        if(store.ref.current!==before)throw new Error('Working design changed during loading; retry.');
        const incomingRoot=incoming.pages.find(p=>incoming.persistence?.identities[p.id]?.entityId===pageId);
        if(!incomingRoot)throw new Error('Requested saved design is missing.');
        if(targetLayoutId!=null){const key=Object.entries(incoming.persistence?.identities??{}).find(([,i])=>i.layoutId===targetLayoutId)?.[0];const found=key?locate(incoming,key,incomingRoot.id):null;if(!found||found.page.id!==incomingRoot.id)throw new Error('Saved placement no longer exists.');}
        store.mergeLoaded(incoming,before);working=store.ref.current;
        root=working.pages.find(p=>working.persistence?.identities[p.id]?.entityId===pageId);
      }
      if(!root)throw new Error('Requested saved design is missing.');
      if(targetLayoutId!=null){
        const key=Object.entries(working.persistence?.identities??{}).find(([,i])=>i.layoutId===targetLayoutId)?.[0];
        const found=key?locate(working,key,root.id):null;
        if(!found||found.page.id!==root.id)throw new Error('Saved placement is no longer available in the working draft.');
        resetSelection();setActive({pageId:found.page.id,tabId:found.tab?.id??null,childId:found.child?.id??null});setSelection({kind:found.kind,id:found.node.id});setShowRight(true);
      }else {resetSelection();setActive(locationFor(working,root.id));setSelection({kind:'Page',id:root.id});}
    }finally{opening.current=false;setLoadingPage(false);}
  };
  const openPageFromSidebar = async (pageId:number,layoutId?:number) => {
    if(startupPending)return;
    try{await loadSavedPage(pageId,layoutId);}catch(failure){notify(getApiFailure(failure).message,'warn');}
  };

  // Restore the scoped working set, including closed drafts; catalog refresh never reloads it.
  useEffect(()=>{
    let mounted=true;
    const legacy=legacyWorkspaceData(workspaceId);
    if(legacy.draft||legacy.receipt)notify('Legacy draft/receipt retained. Use File > Advanced > Recover legacy workspace only in its originating workspace.','warn');
    void catalog.refresh().catch(failure=>{if(mounted)notify(getApiFailure(failure).message,'warn');}).finally(()=>{if(mounted)setStartupPending(false);});
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>{
    if(!page)return;
    const location=describeLocation(doc,{pageId:page.id,tabId:activeTab?.id??null,childId:activeChild?.id??null});
    tabs.setState(state=>JSON.stringify(state.locations[page.id])===JSON.stringify(location)?state:{...state,locations:{...state.locations,[page.id]:location}});
    rememberPageLocation(workspaceId,location);
  },[workspaceId,doc,page,activeTab,activeChild]);

  const openDraft = async (file: File | null | undefined) => {
    if (!file) return;
    if(persistence.busy||persistence.hasUncertainSave||loadingPage){notify('Reconcile the previous operation before replacing the working set.','warn');return;}
    if((store.dirty||hasPendingDesignerChanges(store.ref.current))&&!(await askConfirm('Replace the entire working set with this draft file? Export or save current work first.','Replace Local Draft?')))return;
    try {
      const data = (await readJsonFile(file)) as ({ doc?: Partial<Doc> } & Partial<Doc>) | null;
      const source = data?.doc && Array.isArray(data.doc.pages) ? data.doc : data;
      if (!Array.isArray(source?.pages)) {
        throw new Error('This file is not a draft (missing “pages”).');
      }
      const next = restoreDoc(source, tables);
      store.commit(() => next);
      setSelection(null);
      setSelectedControlIds([]);
      setDbColumnSelection(null);
      setActive({ pageId: next.pages[0]?.id || null, tabId: null, childId: null });
      notify(`Opened “${file.name}”`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not open this file.', 'warn');
    }
  };

  const resetDocument = async () => {
    if(persistence.busy||persistence.hasUncertainSave||loadingPage){notify('Reconcile the previous operation before resetting.','warn');return;}
    if (!(await askConfirm('Reset the whole document? You can undo this.'))) return;
    store.commit(() => createDoc(tables));
    setSelection(null);
    setSelectedControlIds([]);
    setActive({ pageId: null, tabId: null, childId: null });
    notify('Document reset', 'warn');
  };

  const applySchema = (kind: SchemaModalTab, data: unknown) => {
    if (kind === 'tabs') {
      const schema = normalizeTabSchema(data);
      store.commit((d) => ({ ...d, schemas: { ...d.schemas, tabs: schema } }));
      notify(`Tab schema imported · ${schema.tabs.length} parent tabs`);
    } else if (kind === 'sections') {
      const schema = normalizeSectionSchema(data);
      store.commit((d) => ({ ...d, schemas: { ...d.schemas, sections: schema } }));
      notify(`Section schema imported · ${schema.sections.length} sections`);
    } else {
      throw new Error('Table and column metadata is read-only and loaded from SQL Server.');
    }
  };

  /* ---------------- keyboard shortcuts ---------------- */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (metadataEdit) return;
      if (metadataBlocker) { if(e.key==='Escape')closeMetadataResolution(); return; }
      if (startupPending || loadingPage || persistence.busy || savedPagesOpen || finalPreviewOpen) return;
      if (e.key === 'Escape') {
        if (childDraft) setChildDraft(null);
        else if (newPageOpen) setNewPageOpen(false);
        else if (schemaModal.open) setSchemaModal((state) => ({ ...state, open: false }));
        else if (menu) setMenu(null);
        else if (e.defaultPrevented) return;
        else {
          const target = e.target;
          if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)) return;
          if (expanded) setCanvasExpanded(false);
          else {
            setSelection(null);
            setSelectedControlIds([]);
          }
        }
        e.preventDefault();
        return;
      }
      if (childDraft || newPageOpen || newTabDialog.open || importTabsOpen || confirmDialog?.open || savedPagesOpen || deletionReview || closeDraftKeys.length || schemaModal.open || e.defaultPrevented) return;
      const t = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable || t.closest('.saved-pages-panel')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'tab' && tabs.state.open.length>1) {
        e.preventDefault();const i=tabs.state.open.findIndex(t=>t.clientKey===active.pageId);const next=tabs.state.open[(i+(e.shiftKey?-1:1)+tabs.state.open.length)%tabs.state.open.length];activateTab(next.clientKey);
      } else if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoAll();
        else undoAll();
      } else if (mod && k === 'y') {
        e.preventDefault();
        redoAll();
      } else if (mod && k === 's') {
        e.preventDefault();
        saveDraft();
      } else if (mod && e.shiftKey && k === 'n') {
        e.preventDefault();
        addPage();
      } else if (mod && k === 'c') {
        if (entry) {
          e.preventDefault();
          copyNode(entry);
        }
      } else if (mod && k === 'x') {
        if (entry) {
          e.preventDefault();
          cutNode(entry);
        }
      } else if (mod && k === 'v') {
        e.preventDefault();
        pasteNode();
      } else if (mod && k === 'd') {
        if (entry) {
          e.preventDefault();
          duplicateNode(entry);
        }
      } else if (mod && k === 'enter') {
        e.preventDefault();
        finalSave();
      } else if (k === 'delete' || k === 'backspace') {
        if (entry) {
          e.preventDefault();
          deleteSelection();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  /* ---------------- tools ---------------- */
  const toolAction = (tool: ToolKey): unknown => {
    if (isRootKind(tool)) return chooseRoot(tool);
    if (tool === 'tabControl') return addTabControl(page?.id);
    if (tool === 'pageList') return addPageList();
    if (tool === 'sectionList')
      return addSection(entry?.child?.id || activeChild?.id, 'List');
    if (tool === 'sectionDetail')
      return addSection(entry?.child?.id || activeChild?.id, 'Detail');
    if (tool === 'control') return addControl(entry?.section?.id || firstSection?.id);
    return null;
  };

  /* ---------------- api passed to inspector ---------------- */
  const api: EditorApi = {
    doc,
    select,
    update,
    updateMany,
    remove: removeById,
    removeMany: removeSelectedControls,
    toggleLockMany,
    moveIndex,
    moveIndexMany,
    setControlListSelection,
    setIndex,
    movePage: (id, dir) => store.commit((d) => movePage(d, id, dir)),
    toggleLock,
    finalSave,
    addPage,
    createRelatedDesign,
    createSectionComponent,
    returnToRelatedSection,
    relatedCatalog:catalog,
    relatedHint,
    createRelatedBundle:createRapidBundle,
    openRelatedDesign,
    openDesignUsage: (pageId,layoutId)=>{void openPageFromSidebar(pageId,layoutId);},
    editGlobalColumn:metadataCatalog&&onMetadataCatalogChange?(tableId,columnId)=>editGlobalMetadata(tableId,columnId):undefined,
    editGlobalTable:metadataCatalog&&onMetadataCatalogChange?tableId=>editGlobalMetadata(tableId):undefined,
    addTabControl,
    addTab,
    addChild,
    addSection,
    addControl,
    addTabByKey,
    addChildByKey,
    addSectionByKey,
    addColumn,
    addAllColumns,
    toggleSchemaTab,
    toggleSchemaChild,
    autoLayout: doAutoLayout,
    openSchemas: (tab: SchemaModalTab = 'tabs') => setSchemaModal({ open: true, tab }),
  };

  /* ---------------- menus ---------------- */
  const legacyState=legacyWorkspaceData(workspaceId);
  const recoverLegacy=async()=>{
    if(store.ref.current.pages.length||store.ref.current.pendingPageDeletes?.length||persistence.busy||loadingPage){notify('Legacy recovery requires an empty workspace. Export both drafts before replacing anything.','warn');return;}
    if(!(await askConfirm('Confirm this is the originating workspace for the unscoped draft and receipt. Recovery exports the original bytes and associates them with this workspace only.','Recover Legacy Workspace')))return;
    try{
      const original=exportWorkspaceRecovery(workspaceId,true);
      const raw=original[`${legacyDocKey}:recovery`]??original[legacyDocKey];
      if(!raw)throw new Error('No legacy draft is available. Export the receipt and reconcile it manually.');
      const parsed=JSON.parse(raw);if(!Array.isArray(parsed.pages))throw new Error('Invalid legacy draft. Original data retained.');
      restoreDoc(parsed,doc.schemas.tables);
      if(original[legacyAttemptKey]){const r=JSON.parse(original[legacyAttemptKey]!);if(r.SchemaVersion!==3||typeof r.SaveRequestId!=='string'||!Array.isArray(r.AppPages))throw new Error('Invalid legacy receipt. Original data retained.');}
      const target=exportWorkspaceRecovery(workspaceId);if(Object.entries(target).some(([k,v])=>!k.includes("smartoffice-cg-v2-designer-tabs:")&&v!==null))throw new Error('Scoped recovery already exists. Original and scoped data retained.');
      downloadJson('SmartOffice-Legacy-Recovery.json',original);
      const written:string[]=[];
      try{for(const [key,value] of Object.entries(original)){if(value!==null){const dest=key===`${legacyDocKey}:recovery`?`${workspaceStorageKey(legacyDocKey,workspaceId)}:recovery`:workspaceStorageKey(key,workspaceId);localStorage.setItem(dest,value);written.push(dest);}}}catch(error){for(const k of written)try{localStorage.removeItem(k);}catch{/* retain copy */}throw error;}
      // Association is explicit and the original bytes have been exported. Never drop a receipt before scoped copy exists.
      for(const [key,value] of Object.entries(original))if(value!==null)localStorage.removeItem(key);
      window.location.reload();
    }catch(failure){notify(getApiFailure(failure).message,'warn');}
  };
  const currentGenerationSelection = () => validateProjectGeneration(store.ref.current, startupPending || loadingPage || persistence.busy || persistence.hasUncertainSave || !!metadataEdit);
  const openGeneration = () => { try { currentGenerationSelection(); setGenerationTarget(true); } catch (failure) { notify(getApiFailure(failure).message, "warn"); } };
  const fileMenu = designerFileMenu({
    generateProject: openGeneration,
    newDesign: addPage, openSaved: openSavedPages, saveDraft, finalSave,
    previewMetadata: previewFinalSchema,
    openDraft: () => openRef.current?.click(),
    importSchemas: () => setSchemaModal({ open: true, tab: 'tabs' }),
    resetDocument,
    exportRecovery:persistence.hasUncertainSave||store.storageError||tabs.storageError||legacyState.draft||legacyState.receipt?()=>{try{downloadJson("SmartOffice-Recovery.json",{scoped:exportWorkspaceRecovery(workspaceId),legacy:exportWorkspaceRecovery(workspaceId,true)});}catch(failure){notify(getApiFailure(failure).message,"warn");}}:undefined,
    recoverLegacy:legacyState.draft||legacyState.receipt?()=>{void recoverLegacy();}:undefined,
  });
  const editMenu: MenuEntry[] = [
    { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !store.canUndo, onClick: undoAll },
    { label: 'Redo', shortcut: 'Ctrl+Shift+Z', disabled: !store.canRedo, onClick: redoAll },
    '-',
    {
      label: selectedControlIds.length > 1 ? `Delete ${selectedControlIds.length} controls` : 'Delete selected',
      shortcut: 'Del',
      disabled: !canDeleteSelection,
      onClick: deleteSelection,
    },
    { label: 'Auto layout grid', onClick: doAutoLayout },
  ];
  const viewMenu: MenuEntry[] = [
    { label: 'Tools panel', checked: showLeft, onClick: () => setShowLeft((v) => !v) },
    { label: 'Inspector panel', checked: showRight, onClick: () => setShowRight((v) => !v) },
    '-',
    {
      label: theme === 'light' ? 'Dark theme' : 'Light theme',
      onClick: () => setTheme((t) => (t === 'light' ? 'dark' : 'light')),
    },
    { label: 'Show hidden tabs', checked: showHidden, onClick: () => setShowHidden((v) => !v) },
  ];

  return (
    <div className={'app' + (expanded ? ' canvas-expanded' : '')}>
      {generationTarget && <GenerateProjectDialog validate={currentGenerationSelection} onClose={() => setGenerationTarget(false)} />}
      <TopBar
        onNavigateMetadata={onNavigateMetadata}
        fileMenu={fileMenu}
        editMenu={editMenu}
        viewMenu={viewMenu}
        fileInputRef={openRef}
        onOpenDraft={openDraft}
        onSaveDraft={saveDraft}
        onOpenSaved={openSavedPages}
        onFinalSave={finalSave}
        saveStatus={startupPending || loadingPage ? 'Loading saved design…' : persistence.busy ? 'Saving…' : persistence.hasUncertainSave ? 'Save outcome uncertain' :
          store.storageError || tabs.storageError ? 'Recovery storage needs repair (Save Draft)'  : hasPendingDesignerChanges(doc) ? `Pending SQL save: ${pendingRoots.size + savedDeletions.length} design(s)${store.dirty ? " · local edits" : ""}` : store.dirty ? 'Unsaved local edits' : pendingMetadata ? 'Pending metadata draft' : 'No pending changes'}
        saveDetails={saveDetails}
        autosave={autosave}
        onToggleAutosave={toggleAutosave}
      />

      <Toolbar
        showLeft={showLeft}
        showRight={inspectorVisible}
        showHidden={showHidden}
        theme={theme}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        canDelete={canDeleteSelection}
        canReorder={!!entry && !entry.node.locked}
        onToggleLeft={() => setShowLeft((v) => !v)}
        onNewPage={addPage}
        onUndo={undoAll}
        onRedo={redoAll}
        onDelete={deleteSelection}
        onMoveEarlier={() => entry && moveIndex(entry.node.id, -1)}
        onMoveLater={() => entry && moveIndex(entry.node.id, 1)}
        onAutoLayout={doAutoLayout}
        onOpenSchemas={() => setSchemaModal({ open: true, tab: 'tabs' })}
        onToggleHidden={() => setShowHidden((v) => !v)}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onToggleRight={() => {
          if (inspectorVisible) {
            setShowRight(false);
            return;
          }
          if (page && !entry && !dbColumnSelection) select('Page', page.id);
          setShowRight(true);
        }}
      />

      {relatedReturn && <div className="related-return"><button className="btn sm" onClick={returnToRelatedSection}>Return to parent section</button> <span>Both designs will be committed together on Final Save.</span></div>}
      <div className="main">
        {showLeft && (
          <ToolsPanel
            doc={doc}
            rootPending={page?.rootKind === null}
            boundTableId={selectedSection?.sectionType === 'List' && selectedSection.gridSettings ? selectedSection.gridSettings.tableId : page && (effectiveRootKind(page) !== 'Page' || page.purpose !== undefined) ? page.primaryTableId ?? null : undefined}
            savedPages={{ workspaceId, pages: catalog.pages, selectedId: page ? doc.persistence?.identities[page.id]?.entityId ?? null : null,
              loading: catalog.loading, error: catalog.error, busy: startupPending || loadingPage || persistence.busy,
              selectedLayoutId: selection ? doc.persistence?.identities[selection.id]?.layoutId ?? null : null,
              onRelatedSource: (payload)=>dropPayload(payload, selectedSection?.sectionType==='List'&&!selectedSection.gridSettings&&!selectedSection.relatedGrid ? {kind:'section',sectionId:selectedSection.id} : {kind:'child',childId:activeChild?.id}),
              pendingDeleteIds: savedDeletions, onUndoDelete: undoPendingDelete,
              onDeleteDesign: (id, module) => { void stageDesignDeletion(id, module); },
              onOpen: (id, layoutId) => { void openPageFromSidebar(id, layoutId); }, onRefresh: () => { void catalog.refresh(); }, onNewPage: addPage }}
            can={can}
            sectionsBlocked={sectionsBlocked}
            selectedSectionId={selectedSection?.id || null}
            selectedSectionName={selectedSection?.name || null}
            selectedTableName={selectedTableName}
            selectedDbColumn={dbColumnSelection ? {
              tableKey: dbColumnSelection.table.key,
              columnKey: dbColumnSelection.column.key,
            } : null}
            onRelatedSource={(payload)=>dropPayload(payload, selectedSection?.sectionType==='List'&&!selectedSection.gridSettings&&!selectedSection.relatedGrid
              ? {kind:'section',sectionId:selectedSection.id} : {kind:'child',childId:activeChild?.id})}
            onTool={toolAction}
            onOpenSchemas={(tab) => setSchemaModal({ open: true, tab: tab ?? 'tabs' })}
            onSelectDbColumn={selectDbColumn}
            onAddDbColumn={addDbColumn}
            onAddAllDbColumns={(table) =>
              addAllColumns(entry?.section?.id || firstSection?.id || '', table)
            }
          />
        )}
        <Designer
          pages={doc.pages}
          documentTabs={{state:tabs.state,pending:pendingRoots,onActivate:activateTab,onClose:closeTabs,onPin:key=>tabs.setState(state=>pinDesignTab(state,key)),onReorder:(from,to)=>tabs.setState(state=>reorderDesignTab(state,from,to))}}
          page={page}
          expanded={expanded}
          onToggleExpanded={() => setCanvasExpanded(!expanded)}
          onPreview={() => setPreviewOpen(true)}
          activeTab={activeTab}
          activeChild={activeChild}
          selectionId={entry?.node.id || null}
          selectedControlIds={selectedControlIds}
          controlListSelection={controlListSelection}
          pageListSelected={pageListEntry?.child?.id === activeChild?.id && !!pageListEntry}
          pageList={activeChild && activeTab && hasPageList(activeChild)
            ? getPageList(activeChild, activeTab, doc.schemas.tables)
            : null}
          onSelectPageList={selectPageList}
          showHidden={showHidden}
          onSelect={select}
          onRenameTab={(id, name) => update(id, { name })}
          onRenameChild={(id, name) => update(id, { name })}
          onClearSelection={() => {
            setSelection(null);
            setSelectedControlIds([]);
            setDbColumnSelection(null);
          }}
          onDropPayload={dropPayload}
          onAddPage={addPage}
          onChooseRoot={chooseRoot}
          onAddTabControl={addTabControl}
          onAddTab={addTab}
          onImportTabs={openImportTabs}
          onAddChild={addChild}
          onOpenSchemas={(tab) => setSchemaModal({ open: true, tab: tab ?? 'tabs' })}
          onContextMenu={openContextMenu}
          onResize={resizeNode}
          onResetSize={resetSize}
        />
        {inspectorVisible && (
          <Inspector
            width={inspectorWidth}
            onResize={setInspectorWidth}
            doc={doc}
            entry={pageListEntry ?? entry}
            selectedControls={selectedControls}
            maxControlColumns={maxControlColumns}
            pageListSelected={!!pageListEntry}
            page={page}
            showHidden={showHidden}
            api={api}
            warnings={warnings}
            dbColumn={dbColumnSelection}
          />
        )}
      </div>

      <SchemaModal
        open={schemaModal.open}
        initialTab={schemaModal.tab}
        doc={doc}
        onClose={() => setSchemaModal((s) => ({ ...s, open: false }))}
        onApply={applySchema}
      />

      <Preview
        open={previewOpen}
        page={page}
        doc={doc}
        onClose={() => setPreviewOpen(false)}
      />

      <NewPageDialog
        open={newPageOpen}
        pageNames={[...doc.pages.map((p) => p.name), ...catalog.pages.map((p) => p.PageName)]}
        onCreate={createPage}
        onClose={() => setNewPageOpen(false)}
      />

      <ChildTabDialog
        open={!!childDraft}
        tabName={childDraft?.tabName || ''}
        initialName={childDraft?.name || ''}
        existingNames={childDraft?.existingNames || []}
        onConfirm={confirmChild}
        onClose={() => setChildDraft(null)}
      />

      <TabNameDialog
        open={newTabDialog.open}
        initialName={newTabDialog.suggested}
        existingNames={
          (newTabDialog.targetPageId
            ? doc.pages.find((p) => p.id === newTabDialog.targetPageId)?.tabs
            : page?.tabs
          )?.map((t) => t.name) || []
        }
        onCreate={(name) => addTabByName(newTabDialog.targetPageId, name)}
        onClose={() => setNewTabDialog({ open: false, targetPageId: null, suggested: '' })}
      />

      {deletionReview && <Modal compact labelId="delete-design-title" onClose={()=>setDeletionReview(null)}>
        <div className="modal-head"><h3 id="delete-design-title">{deletionReview.title}</h3></div>
        <div className="dialog-body">
          <strong>Designs and primary tables</strong>
          <ul>{deletionReview.designs.map((design, index)=><li key={index}>{design}</li>)}</ul>
          {deletionReview.links.length > 0 && <>
            <strong>Linked designs and placements</strong>
            <ul>{deletionReview.links.map((link, index)=><li key={index}>{link}</li>)}</ul>
          </>}
          <p>{deletionReview.blocked ? 'Remove or reassign the references from other designs before deleting.' :
            'Stage this deletion in the draft. Final Save applies saved-design deletions to SQL.'}</p>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={()=>setDeletionReview(null)}>{deletionReview.blocked ? 'Close' : 'Cancel'}</button>
          {!deletionReview.blocked && <button className="btn primary" onClick={deletionReview.confirm}>Stage deletion</button>}
        </div>
      </Modal>}
      {closeDraftKeys.length > 0 && <Modal compact labelId="close-design-draft-title" onClose={()=>setCloseDraftKeys([])}>
        <div className="modal-head"><h3 id="close-design-draft-title">Close design with pending changes</h3></div>
        <div className="dialog-body">
          <p>{doc.pages.filter(p => closeDraftKeys.includes(p.id) && pendingSummary.direct.has(p.id)).map(p => p.name).join(', ')}</p>
          <p>Discard removes new designs and restores existing designs to their last SQL save. Keeping the draft includes the changes in Final Save.</p>
          <p className="muted small">Discard also clears Designer undo and redo history.</p>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" data-initial-focus onClick={()=>setCloseDraftKeys([])}>Cancel</button>
          <button type="button" className="btn danger" onClick={()=>closeTabs(closeDraftKeys, 'discard')}>Discard &amp; Close</button>
          <button type="button" className="btn primary" onClick={()=>closeTabs(closeDraftKeys, 'keep')}>Keep Draft &amp; Close</button>
        </div>
      </Modal>}
      <ConfirmDialog
        open={!!confirmDialog?.open}
        title={confirmDialog?.title || 'Confirm'}
        message={confirmDialog?.message || ''}
        onConfirm={() => closeConfirm(true)}
        onClose={() => closeConfirm(false)}
      />

      {metadataBlocker&&<Modal compact labelId="pending-global-title" onClose={closeMetadataResolution}>
        <div className="modal-head"><h3 id="pending-global-title">Pending Global Metadata</h3></div>
        <div className="dialog-body">
          <p role="status">{metadataBlocker.message}</p>
          {metadataBlocker.kind!=='storage'&&<>
            <p><strong>{metadataBlocker.tableName}</strong> · Table ID {metadataBlocker.tableId} · {metadataBlocker.kind==='columns'?'AppColumns':'AppTables'}</p>
            <p className="small">Your Designer layout is preserved. Review checks the current database before opening the global metadata editor. If the intended values are already committed, the stale draft is cleared instead.</p>
            {!metadataBlocker.draft&&<p role="alert">This draft cannot be edited safely. Export the original bytes before deciding whether to discard it.</p>}
          </>}
          {metadataResolutionError&&<p role="alert" className="ws-error">{metadataResolutionError}</p>}
          {metadataResolutionBusy&&<p role="status">Checking current database metadata…</p>}
        </div>
        <div className="modal-foot" style={{flexWrap:'wrap'}}>
          <button className="btn" disabled={metadataResolutionBusy} onClick={closeMetadataResolution} data-initial-focus>Cancel</button>
          {metadataBlocker.kind!=='storage'&&<>
            <button className="btn" disabled={metadataResolutionBusy} onClick={()=>downloadJson('Global-Metadata-Draft-Recovery.json',{key:metadataBlocker.key,raw:metadataBlocker.raw})}>Export Draft</button>
            <button className="btn" disabled={metadataResolutionBusy} onClick={()=>void resolveMetadataDraft('discard')}>Discard Draft</button>
            <button className="btn primary" disabled={metadataResolutionBusy||!metadataBlocker.draft} onClick={()=>void resolveMetadataDraft('review')}>Review Metadata</button>
          </>}
        </div>
      </Modal>}
      {metadataEdit&&metadataCatalog&&(metadataEdit.columnId!=null?
        <EmbeddedColumnProperties key={`${metadataEdit.tableId}:${metadataEdit.columnId}`} catalog={metadataCatalog} tableId={metadataEdit.tableId} columnId={metadataEdit.columnId} onCommit={committedMetadata} onClose={()=>setMetadataEdit(null)}/>:
        <EmbeddedTableProperties key={metadataEdit.tableId} catalog={metadataCatalog} tableId={metadataEdit.tableId} onCommit={committedMetadata} onClose={()=>setMetadataEdit(null)}/>)}
      <SavedPagesDialog onDelete={id => { void stageDesignDeletion(id); }} onUndoDelete={undoPendingDelete}
        pendingDeleteIds={savedDeletions} open={savedPagesOpen} onOpen={loadSavedPage} onClose={() => setSavedPagesOpen(false)} />
      {(startupPending || loadingPage || persistence.busy) && !savedPagesOpen && (
        <Modal compact labelId="designer-saving-title" onClose={() => {}}>
          <div className="modal-head"><h3 id="designer-saving-title">{startupPending || loadingPage ? 'Open Saved Page' : 'Final Save'}</h3></div>
          <div className="dialog-body"><p role="status">{startupPending || loadingPage ? 'Loading saved metadata from SQL Server…' : 'Saving complete design to SQL Server…'}</p></div>
        </Modal>
      )}
      <JsonPreviewModal
        open={finalPreviewOpen}
        data={finalPreviewData}
        fileName={fileName()}
        onDownload={downloadFinalSave}
        onClose={() => setFinalPreviewOpen(false)}
      />

      <SelectModuleDialog
        open={importTabsOpen}
        pages={doc.pages}
        currentPageId={importTabsTargetPageId}
        onSelect={importTabsFromPage}
        onClose={() => setImportTabsOpen(false)}
      />

      <ContextMenu menu={menu} items={menuItems()} onClose={() => setMenu(null)} />

      {toast && <div className={'toast ' + (toast.tone || 'ok')}>{toast.msg}</div>}
    </div>
  );
}
