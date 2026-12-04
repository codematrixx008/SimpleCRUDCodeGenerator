# UI-21 — Create/Edit layout consistency developer guide

Approved 3 December 2026. Employee is the reference implementation. Other modules audited, not automatically changed. This supersedes the UI-14 conditional Employee ID assertion only; all UI-20 geometry and DN-01 policy rules are retained.

## Permanent rules

| ID | Rule |
|---|---|
| CV-R01 | Create and Edit use the same form structure. |
| CV-R02 | Maintain section order, column placement and field order. |
| CV-R03 | Unsaved owner is an availability condition, not a visibility condition. |
| CV-R04 | Related sections visible but disabled until a persisted owner exists. |
| CV-R05 | System-generated IDs in the approved form are always visible and read-only; do not invent new editable fields. |
| CV-R06 | Existing audit fields retain their position; blank presentation values before Save. |
| CV-R07 | Unavailable sections must not mount owner-dependent loaders, editors, mutation, export or distinct-value ports. |
| CV-R08 | Existing successful Save navigation makes eligible sections available using a valid persisted owner; failed Save keeps them disabled. |
| CV-R09 | Preserve permission, feature configuration and business-specific visibility; never use this rule to expose protected content. |
| CV-R10 | Reuse BS Controls, shared section mechanism, registered GridId columns and toolbar actions. |
| CV-R11 | Never use dummy IDs, draft owners, unscoped query mode or temporary database records for this purpose. |
| CV-R12 | Preserve UI-20 spacing, theme, account overrides, responsive layout, and single active Detail scroller. |

## Implementation ownership and exact data flow

- `client/src/framework/gridById/ownerSectionAvailability.ts`: canonical positive Int32 persisted owner match, and metadata preference column ordering/allowlist helper. An owner supplied only by route or unsaved values is insufficient. Empty, zero, negative, leading-zero, out-of-range and mismatched IDs are rejected.
- `client/src/framework/gridById/UnavailableOwnerSectionGrid.tsx`: presentation-only BS SectionGrid + GridToolbar + local empty BsDataGrid (`mode="list"` only for this non-data placeholder). The `gridId` identifies **existing** chooser metadata/default columns and optional saved preferences; never pass the unsaved owner to `/grids/query`. `AppGridByIdProvider.getSchema` itself is owner-bound, so must not call it in Create. `chooser-metadata` is owner-independent by existing server/SQL contract. Metadata is validated by existing provider, filtered to selectable non-row-ID fields, localized, ordered by valid preferences/defaults, abort-guarded and scope-tagged. Do not add hardcoded business columns. On metadata failure retain shell and message, no fake columns or fallback owner query. Chooser does not carry complete schema sizing; exact saved-mode widths and capabilities are a browser verification gate. Preference widths are best effort; no preference writes/reset.
- `BsGridToolbar`, `BsSectionToolbar`, `BsResponsiveActionToolbar`: optional disabled state defaults false. Keep registered visible actions, disable quick/menu actions and trigger; close existing popovers/dialogs if disabled. No callback invocation. Shared disabled-trigger CSS only; no geometry/theme changes. Grid body is inert, local empty rows only, no data source, keyboard/mutation/filter/export disabled; visible Save-first empty state and separate screen-reader status. Section collapse remains usable; profile version section remains collapsed by default. No fake owner/session.
- `EmployeeDetailForm`: source identity and audit fields presentation only, no payload/validator changes. Same existing field order and two columns. Phone 1005 and Address 1006 use existing section metadata; when saved, mount existing owner-bound components keyed by persisted ID. Profile version 1032 mounts placeholder in Create, then the prior dedicated profile owner access hook and lifecycle grid only for saved record. Previously hidden saved-profile access denial is still hidden; no new privilege or automatic display of denied data. During saved profile authorization resolution it may remain hidden; no attempt to bypass DN-01.
- `EmployeeFilesSection`: retain original Photo/Resume upload paths and capability checks. Documents/Notes module registration (`requiresRecord: true`), workspace guards, navigation, Save/Cancel and all API/server/SQL contracts unchanged. Employee Notes rich text is independent of Notes child tab.

## Developer use

For a new approved owner-dependent section, keep its registration and layout position constant, use the shared unavailable shell while no persisted owner exists, and mount the normal grid/editor only when a valid persisted owner is present. Do not reuse a data-bound grid merely with `readOnly=true`: read-only does not prevent fetching. Preserve authorization checks and configured visibility before any actual data operation. Do not duplicate sections' CSS. The shell is not a security boundary; server remains authoritative. Distinguish static section metadata requests from owner data. New modules with separate Create/read-only/business workflows require owner review before merging layouts.

## Verification

Read `docs/verification/ui21-20261203/UI21_Development_Continuation.md`, the 130-activity register and application-wide audit. Run real mounted browser cases with disposable DB and matching account preferences; verify actual network requests, metadata, focus, disabled menu and Save transition. Source contracts are not visual or runtime acceptance.
