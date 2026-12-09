import { BS_INTERNAL_AUTO_COMPLETE } from '../../basecontrol/BsCommon/BsAutoComplete';
import React from "react";
import type { Table } from "@tanstack/react-table";
import { BsButtonControl } from "../../basecontrol";
export interface BsPagerProps<T> {
    table: Table<T>;
    totalCount?: number;
}
export function BsPager<T>({ table, totalCount }: BsPagerProps<T>) {
    const { pageIndex, pageSize } = table.getState().pagination ?? {
        pageIndex: 0,
        pageSize: 0
    };
    const pageCount = table.getPageCount() || 1;
    const canPreviousPage = table.getCanPreviousPage();
    const canNextPage = table.getCanNextPage();
    return (<div style={{
            marginTop: 8,
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center"
        }}>
      <BsButtonControl onClick={() => table.firstPage()} disabled={!canPreviousPage}>
        {"<<"}
      </BsButtonControl>
      <BsButtonControl onClick={() => table.previousPage()} disabled={!canPreviousPage}>
        {"<"}
      </BsButtonControl>
      <BsButtonControl onClick={() => table.nextPage()} disabled={!canNextPage}>
        {">"}
      </BsButtonControl>
      <BsButtonControl onClick={() => table.lastPage()} disabled={!canNextPage}>
        {">>"}
      </BsButtonControl>

      <span>
        Page <strong>{pageIndex + 1}</strong> of{" "}
        <strong>{pageCount.toLocaleString()}</strong>
      </span>

      <span>
        | Go to page:{" "}
        <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" min={1} max={pageCount} value={pageIndex + 1} onChange={(e) => {
            const page = e.target.value ? Number(e.target.value) - 1 : 0;
            table.setPageIndex(page);
        }} style={{
        width: 60
    }}/>
      </span>

      <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={pageSize} onChange={(e) => {
            table.setPageSize(Number(e.target.value));
        }}>
        {[
            10, 20, 30, 40, 50
        ].map((size) => (<option key={size} value={size}>
            Show {size}
          </option>))}
      </select>

      {typeof totalCount === "number" && (<span>
          | Total: <strong>{totalCount.toLocaleString()}</strong> rows
        </span>)}
    </div>);
}
