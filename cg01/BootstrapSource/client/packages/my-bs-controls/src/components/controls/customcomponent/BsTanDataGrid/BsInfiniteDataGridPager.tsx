export interface BsInfinitePagerProps {
    /** Total rows in the data source (server totalCount) */
    totalCount: number;
    /** How many rows are currently fetched client-side (flatData.length) */
    fetchedCount: number;
    /** How many rows are currently selected (rowSelection) */
    selectedCount?: number;
    /** Optional: show a tiny “Fetching more…” indicator */
    isFetching?: boolean;
}
export function BsInfinitePager({ totalCount, fetchedCount, selectedCount = 0, isFetching, }: BsInfinitePagerProps) {
    return (<div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: 10,
            marginTop: 8,
            borderTop: "1px solid #e5e7eb",
            background: "var(--u-surface-subtle, #fafafa)",
            gap: 16,
            flexWrap: "wrap",
            fontSize: 12
        }}>
      <div>
        Records: <strong>{selectedCount}</strong> /{" "}
        <strong>{totalCount.toLocaleString()}</strong>{" "}
        <span style={{
        marginLeft: 8, color: "#555"
    }}>
          ({fetchedCount.toLocaleString()} fetched)
        </span>
      </div>

      {isFetching && (<div style={{
            fontStyle: "italic", color: "#666"
        }}>
          Fetching more…
        </div>)}
    </div>);
}
