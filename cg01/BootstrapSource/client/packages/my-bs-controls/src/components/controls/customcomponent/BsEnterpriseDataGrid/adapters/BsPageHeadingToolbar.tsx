import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
import { BsPageToolbar } from '../../../../../page-framework/toolbar/BsPageToolbar';
import { ActionId } from '../../../../../page-framework/toolbar/BsStandardActionCatalog';
import { Search, SearchX } from 'lucide-react';
import type { MutableRefObject, RefObject } from 'react';
import type { BsToolbarAction } from 'my-bs-controls/actions';
import { bsActionMenuItems } from 'my-bs-controls/actions';
import { BsActionMenu, type BsMenuItem } from 'my-bs-controls/actions';
import { BsGridToolbar } from 'my-bs-controls/enterprise-grid';
import type { BsEnterpriseColumnInput, BsEnterpriseGridRow, BsEnterpriseGridApi, BsEnterpriseGridState, BsAppliedGridSearch, BsGridFilterClearMode, BsGridToolbarCapabilities, BsGridDownloadFormat } from 'my-bs-controls/enterprise-grid';

interface BsPageHeadingToolbarProps {
  /** Optional page-owned search actions, independent of the legacy module search. */
  customSearchItems?: BsMenuItem[];
  onClearCustomSearch?: () => void;
  showModuleSearch?: boolean;
  searchApplied?: boolean;
  onOpenModuleSearch?: () => void;
  onClearModuleSearch?: () => void;
  actions: BsToolbarAction[];
  toolbarActionIds?: readonly number[];
  quickActions: BsToolbarAction[];
  quickSlots: number;
  isDirectGrid: boolean;
  moduleLabel: string;
  defaultVerticalAlign?: 'top' | 'middle' | 'bottom';
  pageGridKey: string;
  gridRef: RefObject<BsEnterpriseGridApi<BsEnterpriseGridRow> | null>;
  pageGridState: BsEnterpriseGridState | null;
  searchTextReadOnly?: boolean;
  filterActionMode?: 'summary' | 'clear';
  appliedGridSearch?: BsAppliedGridSearch;
  onClearAppliedFilters?: (mode: BsGridFilterClearMode) => Promise<boolean>;
  columns: BsEnterpriseColumnInput<any>[];
  menuItemsRef: MutableRefObject<BsMenuItem[]>;
  allowEdit?: boolean;
  allowExport?: boolean;
  readOnly?: boolean;
  gridCapabilities?: BsGridToolbarCapabilities;
  onRefresh?: () => void;
  onDownloadExport?: (format?: BsGridDownloadFormat) => void;
  downloadExportFormats?: readonly BsGridDownloadFormat[];
  onChooseColumns?: () => void;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (ids: string[]) => void;
}
/** Visual projection only: actions and handlers come from one canonical registry. */
export function BsPageHeadingToolbar({ customSearchItems = [], onClearCustomSearch, showModuleSearch, searchApplied, onOpenModuleSearch, onClearModuleSearch, actions, toolbarActionIds, quickActions, quickSlots, isDirectGrid,
  defaultVerticalAlign = 'top', moduleLabel, pageGridKey, gridRef, pageGridState, searchTextReadOnly, filterActionMode, appliedGridSearch, onClearAppliedFilters, columns, menuItemsRef,
  onAdd, onEdit, onDelete, allowEdit, allowExport, readOnly, gridCapabilities, onRefresh, onChooseColumns, onDownloadExport, downloadExportFormats }: BsPageHeadingToolbarProps) {
  const uiText = useBsMessages();
  const searchSlots = customSearchItems.length > 0 ? 1 : 0;
  const showCustom = searchSlots > 0 && quickSlots >= searchSlots;
  const showClear = Boolean(onClearCustomSearch) && quickSlots >= (showCustom ? searchSlots : 0) + 1;
  const remainingSlots = Math.max(0, quickSlots - (showCustom ? searchSlots : 0) - Number(showClear));
  const restoreMenuFocus = (item: BsMenuItem): BsMenuItem => ({ ...item, onClick: () => {
    const trigger = document.activeElement?.closest('.action-menu')?.querySelector<HTMLElement>('button[aria-haspopup="menu"]');
    trigger?.focus();
    item.onClick();
  }});
  const customClearItems: BsMenuItem[] = onClearCustomSearch ? [{ label: uiText('ClearAppliedCustomSearch', 'Clear applied custom search'), onClick: onClearCustomSearch }] : [];
  return <BsPageToolbar actions={quickActions} visibleCount={remainingSlots} overflow={
    <BsActionMenu label={uiText("AllMenu", "All Menu")} getItems={() => [...customSearchItems.map(restoreMenuFocus), ...customClearItems, ...bsActionMenuItems(actions), ...(isDirectGrid ? menuItemsRef.current || [] : [])]}/>
  }>
    {showCustom && (customSearchItems.length === 1
      ? <button type="button" className="small-tool" title={customSearchItems[0].label} aria-label={customSearchItems[0].label} disabled={customSearchItems[0].disabled} onClick={customSearchItems[0].onClick}><Search size={20}/></button>
      : <div className="bs-custom-search-menu"><BsActionMenu label={uiText('Search', 'Search')} iconOnly triggerIcon={<Search size={20} />} triggerClassName="small-tool" items={customSearchItems.map(restoreMenuFocus)}/></div>)}
    {showClear && <button type="button" className="small-tool bs-module-search-applied" title={uiText('ClearAppliedCustomSearch', 'Clear applied custom search')} aria-label={uiText('ClearAppliedCustomSearch', 'Clear applied custom search')} onClick={onClearCustomSearch}><SearchX size={20}/></button>}
    {showModuleSearch && <button type="button" className={`small-tool bs-module-search-trigger ${searchApplied ? 'bs-module-search-applied' : ''}`}
      title="Search records" aria-label="Search records" onClick={onOpenModuleSearch}><Search size={20}/></button>}
    {searchApplied && <button type="button" className="small-tool bs-module-search-clear"
      title="Clear applied module search" aria-label="Clear applied module search" onClick={onClearModuleSearch}><SearchX size={20}/></button>}
    {isDirectGrid && <BsGridToolbar key={pageGridKey}
      title={moduleLabel}
      defaultVerticalAlign={defaultVerticalAlign}
      gridRef={gridRef} state={pageGridState} columns={columns}
      searchTextReadOnly={searchTextReadOnly}
      filterActionMode={filterActionMode} appliedGridSearch={appliedGridSearch} onClearAppliedFilters={onClearAppliedFilters}
      onAdd={onAdd} onEdit={onEdit} onDelete={onDelete} allowEdit={allowEdit} allowExport={allowExport}
      onDownloadExport={onDownloadExport} downloadExportFormats={downloadExportFormats}
      readOnly={readOnly} capabilities={gridCapabilities} onRefresh={onRefresh} onChooseColumns={onChooseColumns}
      toolbarActionIds={customSearchItems.length ? toolbarActionIds?.filter(id => id !== ActionId.Search) : toolbarActionIds}
      visibleQuickActions={Math.max(0, remainingSlots - quickActions.length)}
      menuItemsRef={menuItemsRef}/>}
  </BsPageToolbar>;
}
