import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { FloatingFocusManager, FloatingPortal } from '@floating-ui/react';
import { FiChevronDown } from 'react-icons/fi';
import { BsOptionTable, optionRowId, scrollOptionIntoView, type BsOptionColumn } from '../BsOptionTable/BsOptionTable';
import { useBsOptionPopup } from '../BsOptionTable/useBsOptionPopup';
import { nextComboboxIndex } from '../BsComboboxControl/comboboxUtils';
import { bsLookupSameId } from './lookupUtils';
import { useBsLookupPage } from './useBsLookupQuery';
import type { BsLookupFilters, BsLookupItem, BsLookupQuerySource, BsLookupSelection, BsLookupSort } from './types';

interface Props {
  id: string;
  label: string;
  columns: readonly BsOptionColumn[];
  source: BsLookupQuerySource;
  clientItems: BsLookupItem[];
  filters: BsLookupFilters;
  sort?: BsLookupSort;
  disabled: boolean;
  value: BsLookupSelection;
  onSelect: (item: BsLookupItem) => void;
}

export function BsLookupTablePopup({
  id, label, columns, source, clientItems, filters, sort, disabled, value, onSelect,
}: Props) {
  const uiText = useBsMessages();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [activeId, setActiveId] = useState<BsLookupSelection>();
  const searchRef = useRef<HTMLInputElement>(null);
  const popupOpen = open && !disabled;
  const { refs, context, floatingStyles, getFloatingProps } = useBsOptionPopup(popupOpen, () => setOpen(false));
  const tableId = `${id}-options-table`;
  const pageSize = 12;
  const { result, loading, error, retry } = useBsLookupPage(source, clientItems, {
    open: popupOpen, text, page, pageSize, filters, sort, revision, columns,
  });
  const rows = result.items.map(item => ({ ...item, value: item.id, label: item.text }));
  const activeIndex = rows.findIndex(row => row.value === activeId && !row.disabled);
  const setActiveIndex = (index: number | ((previous: number) => number)) => {
    const next = typeof index === "function" ? index(activeIndex) : index;
    setActiveId(rows[next]?.value);
  };
  const [knownTotal, setKnownTotal] = useState(0);
  const pageCount = Math.max(1, Math.ceil((loading || error ? knownTotal : result.totalCount) / pageSize));
  const activeRow = !loading && !error && rows[activeIndex] && !rows[activeIndex].disabled ? optionRowId(tableId, activeIndex) : undefined;

  useLayoutEffect(() => {
    const frame = refs.domReference.current?.closest('.bs-combobox-frame');
    if (frame) refs.setPositionReference(frame);
  }, [refs.domReference, refs.setPositionReference]);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useEffect(() => {
    if (activeRow) scrollOptionIntoView(activeRow);
  }, [activeRow]);

  useEffect(() => {
    if (popupOpen && !loading && !error) {
      setKnownTotal(result.totalCount);
      if (page > 0 && !result.items.length) {
        setPage(Math.max(0, Math.ceil(result.totalCount / pageSize) - 1));
        setActiveIndex(-1);
      }
    }
  }, [popupOpen, loading, error, page, result.totalCount, result.items.length]);

  function openTable() {
    setText('');
    setKnownTotal(0);
    setPage(0);
    setActiveIndex(-1);
    setRevision(current => current + 1);
    setOpen(true);
  }

  function choose(item: BsLookupItem) {
    if (item.disabled || !popupOpen || loading || error || !rows.some(row => row.id === item.id && !row.disabled)) return;
    onSelect(item);
    setOpen(false);
  }

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (loading || error) {
      if (event.key === "Enter" || event.key === "ArrowDown" || event.key === "ArrowUp") event.preventDefault();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex(index => nextComboboxIndex(rows, index, direction));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const index = activeIndex >= 0 ? activeIndex : activeId === undefined ? rows.findIndex(row => !row.disabled) : -1;
      if (rows[index]) choose(rows[index]);
    }
  }

  return <>
    <button ref={refs.setReference} type="button" aria-label={`Toggle ${label} options`} title="Show options"
      aria-haspopup="grid" aria-expanded={popupOpen} aria-controls={popupOpen ? tableId : undefined}
      disabled={disabled} onClick={popupOpen ? () => setOpen(false) : openTable}>
      <FiChevronDown aria-hidden="true" size={15} />
    </button>
    {popupOpen && <FloatingPortal>
      <FloatingFocusManager context={context} modal={false} initialFocus={searchRef}>
        <div {...getFloatingProps()} ref={refs.setFloating} style={floatingStyles} className="bs-option-table-popup">
          <div className="bs-option-table-search">
            <input ref={searchRef} type="search" autoComplete={BS_INTERNAL_AUTO_COMPLETE}
              role="combobox" aria-label={`Filter ${label} options`}
              aria-expanded="true" aria-haspopup="grid" aria-controls={tableId}
              aria-activedescendant={activeRow}
              placeholder="Search..." value={text}
              onChange={event => {
                setText(event.target.value);
                setKnownTotal(0);
                setPage(0);
                setActiveIndex(-1);
              }}
              onKeyDown={handleSearchKey} />
          </div>
          <div className="bs-option-table-scroll">
            <BsOptionTable id={tableId} label={`${label} options`} columns={columns}
              groups={[{ rows: loading || error ? [] : rows }]} activeIndex={activeIndex}
              isSelected={row => bsLookupSameId(row.id, value)} onHighlight={setActiveIndex} onSelect={choose} />
            {loading && <p className="bs-combobox-notice" role="status">{uiText("LoadingProgress", "Loading…")}</p>}
            {!loading && !error && !rows.length &&
              <p className="bs-combobox-notice" role="status">No matching records.</p>}
          </div>
          {error && <div className="bs-option-table-footer">
            <span role="alert">{error}</span>
            <button type="button" onClick={retry}>Retry search</button>
          </div>}
          {pageCount > 1 && <div className="bs-option-table-footer">
            <button type="button" disabled={loading || page === 0} onClick={() => { setPage(page - 1); setActiveIndex(-1); }}>{uiText("Previous", "Previous")}</button>
            <span>{uiText("Page", "Page")} {page + 1} / {pageCount}</span>
            <button type="button" disabled={loading || Boolean(error) || page + 1 >= pageCount} onClick={() => { setPage(page + 1); setActiveIndex(-1); }}>{uiText("Next", "Next")}</button>
          </div>}
        </div>
      </FloatingFocusManager>
    </FloatingPortal>}
  </>;
}
