import { BS_INTERNAL_AUTO_COMPLETE } from '../../basecontrol/BsCommon/BsAutoComplete';
import React from "react";
import type { Table } from "@tanstack/react-table";
import * as MdIcons from "react-icons/md";
import "./BsPagedDataGridPager.css";
import { BsButtonControl } from "../../basecontrol";
const { MdKeyboardArrowRight, MdKeyboardArrowLeft,
    MdKeyboardDoubleArrowRight, MdKeyboardDoubleArrowLeft,
    } = MdIcons as unknown as {
    [key: string]: React.FC<any>;
};
export interface BsPagedPagerProps<T> {
    table: Table<T>;
    /** Total rows in the data source (server-side totalCount) */
    totalCount: number;
    /** Optional: how many rows are currently selected on this page */
    selectedCount?: number;
    allRecordAtOnce?: boolean;
}
export function BsPagedPager<T>({ table, totalCount,
    selectedCount = 0, allRecordAtOnce = false,
    }: BsPagedPagerProps<T>) {
    React.useEffect(() => {
        if (allRecordAtOnce) {
            const size = totalCount && totalCount > 0 ? totalCount : 1;
            table.setPageSize(size);
            table.setPageIndex(0);
        }
    }, [
        allRecordAtOnce, totalCount, table
    ]);
    const pagination = table.getState().pagination ?? {
        pageIndex: 0,
        pageSize: 10
    };
    const pageIndex = pagination.pageIndex ?? 0;
    const pageSize = pagination.pageSize ?? 10;
    const pageCount = table.getPageCount() || 1;
    const canPreviousPage = table.getCanPreviousPage();
    const canNextPage = table.getCanNextPage();
    const [pageInput, setPageInput] = React.useState<string>(String(pageIndex + 1));
    React.useEffect(() => {
        setPageInput(String(pageIndex + 1));
    }, [
        pageIndex
    ]);
    return (<div className="bs-paged-data-grid-pager-container">
      <div>
        {!allRecordAtOnce && (<>
            Page <strong>{pageIndex + 1}</strong> of{" "}
            <strong>{pageCount}</strong> |{" "}
          </>)}
        Records: <strong>{selectedCount}</strong> /{" "}
        <strong>{totalCount.toLocaleString()}</strong>
      </div>

      {!allRecordAtOnce && (<div className="bs-paged-data-grid-button-container">
          <BsButtonControl type="button" title="Go to first page" className="grid-pagination-btn"
        // Use updater form so TanStack table always runs the full
        // pagination change pipeline (onPaginationChange, effects, etc.)
        onClick={() => table.setPageIndex(() => 0)} disabled={!canPreviousPage}>
            <MdKeyboardDoubleArrowLeft fontSize={18}/>
          </BsButtonControl>
          <BsButtonControl type="button" title="Go to previous page" className="grid-pagination-btn" onClick={
              () => table.previousPage()} disabled={
              !canPreviousPage}>
            <MdKeyboardArrowLeft fontSize={18}/>
          </BsButtonControl>
          <BsButtonControl type="button" title="Go to next page" className="grid-pagination-btn" onClick={
              () => table.nextPage()} disabled={
              !canNextPage}>
            <MdKeyboardArrowRight fontSize={18}/>
          </BsButtonControl>
          <BsButtonControl type="button" title="Go to last page" className="grid-pagination-btn"
        // Same here: updater form to ensure server-side pagination hooks fire
        onClick={() => table.setPageIndex(() => pageCount - 1)} disabled={!canNextPage}>
            <MdKeyboardDoubleArrowRight fontSize={18}/>
          </BsButtonControl>

          <span>
            | Go to page:{" "}
            <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" min={1} max={pageCount || 1} value={pageInput} onChange={(e) => {
                // ✅ only update local input
                setPageInput(e.target.value);
            }} onBlur={() => {
                const pageNum = Number(pageInput);
                if (!Number.isInteger(pageNum)) {
                    setPageInput(String(pageIndex + 1));
                    return;
                }
                const clamped = Math.min(Math.max(pageNum, 1), pageCount || 1);
                table.setPageIndex(clamped - 1);
            }} onKeyDown={(e) => {
                if (e.key === "Enter") {
                    e.currentTarget.blur(); // triggers onBlur
                }
            }} style={{
            width: 60
        }}/>
          </span>

          <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={pageSize} onChange={(e) => {
                const size = Number(e.target.value);
                table.setPageSize(size);
            }} className="bs-paged-pager-select">
            {[
                10, 20, 50, 100
            ].map((size) => (<option key={size} value={size}>
                Show {size}
              </option>))}
          </select>
        </div>)}
    </div>);
}
