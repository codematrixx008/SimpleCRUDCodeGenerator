# GR-02 Developer Guide

## GR-02 — Configuration snapshots and active column layout (locked)

- **GR-R01:** Hydrate server configuration on first grid load (including a new account, GridId, owner or authorized query scope).
- **GR-R02:** Explicit Refresh renews configuration and data; wait for queued preference writes before reading saved settings. Explicit load-error Retry is equivalent to Refresh. The diagnostic Logs refresh keeps its authorized query-token renewal.
- **GR-R03:** Normal hide/show, reorder, resize, auto-fit, pin, chooser Apply/Reset, sorting, filtering, paging and search do not reload configuration. Apply/Reset use the existing preference write/delete port, not a schema refetch.
- **GR-R04:** Shared GridId adapter owns active column visibility, order, width and pinning between snapshots. Host grid state receives accepted changes; normal server defaults must not overwrite them.
- **GR-R05:** Data and configuration paths are independent. Automatic mutation/notification refresh uses `refresh()` (rows only); toolbar Refresh uses `refreshConfiguration()` when available. A newly shown column can expand the authorized row projection, not reload configuration.
- **GR-R06:** A normal data response does not replace active layout; a schema-version mismatch surfaces an explicit Refresh requirement. Preserve row identity and valid query state. A stale cached page may be retried once as data only.
- **GR-R07:** Preserve existing preference ownership and optimistic versions. Only grids already using the server chooser preference port save visibility/order and widths to it; other grids retain their existing host/local scope. Serialize writes per account/session/GridId. Commit resize persistence on gesture completion; no server pinning extension. A failed write reports the error; the active layout remains until explicit refresh/retry. No cross-account reuse.
- **GR-R08:** Header, drag/drop and chooser share one active layout; Apply uses current snapshot; full chooser reset restores server defaults; arrange-only reset retains selection. Existing arrange-only restore is limited to current approved/default snapshot IDs. Keep the internal RowId hidden, non-exportable and not selectable; prevent an empty visible selection.
- **GR-R09:** Use existing authorized metadata and ColumnIds query contract, preserve authorization/context, allowed IDs and rowVersion. Export the currently visible exportable column IDs in visual order via the existing contract. No API/SQL changes or new permission grants.
- **GR-R10:** Implement common behavior in BS Grid/adapter/provider, not per business module. Preserve GT-17 shared last-column stretching and all prior UI/DT rules. Test helper logic and mounted interaction/network behavior separately.

### Implementation boundaries
The new snapshot may include metadata for the authorized chooser pool; data projection begins with selected IDs and grows only for newly shown fields. Server has only VisibleColumnIds and Widths; pinning and non-server chooser layout retain host/local lifetime. Metadata ownership changes require separate approval. No new database tables or migration. Source tests are not browser acceptance.
