# DN-01 — source implementation and verification report

**Status:** Implemented at source; native runtime/SQL/HTTP/browser acceptance open. Source baseline: `SmartOffice_UI20_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`, 3,531 entries, CRC passed, SHA-256 `d0057e4f751fa39a588b9caed5972a427ce2394df2a8ffd354960e7d7f77fd7b`. No alternate or older source used.

## Root cause and correction

Reported symptom: newly created Employee > Documents/Notes shows `Access to this owner's Documents and Notes is unavailable.` (HTTP 403). Prior `EmployeeOwnerAccessPolicy.Access` granted own Employee or explicit configured grant only; standalone ADMIN had no implicit grant. Source diagnosis; the user's actual local database/login was not accessed.

New `AccessDocumentsNotes` policy calls existing local ADMIN role helpers, returns `(true,true)` only for approved EMP Documents/Notes use case, otherwise delegates unchanged `Access`. Interface default delegates to legacy access for other registered types. Shared `RequireCore` retains authenticated local session, registered type, canonical keys, permission, existence and logging. All 13 document/note access sites now use `RequireDocumentsNotes`; grid query/distinct/export and canonical export still funnel through strict owner contexts. Only 1019, 1020, 1030, 1031 receive the dedicated scope. 1032 and 1006 retain legacy/profile and Address policies.

**Necessary additional scope protection:** the Profile Versions component previously reused the Documents `owner-access` probe. Without separation ADMIN would incorrectly mount a formerly hidden profile grid and encounter denial. Added dedicated Employee Files owner-access action using legacy guard, and minimal scope-aware client route (3 files). No styling, profile file operations, routing layout, database or business behavior changed. This is an explicit protective deviation from the initial 'no React changes planned' assumption. No new configuration. Existing Note deletion is not implemented; no delete feature was introduced (DN-P04-05 not applicable).

## Source modifications

7 C# production files: policy, interface, shared owner guard, 3 Document/Note controllers, EmployeeFilesController. 3 TS/TSX production files: Employee file API, Employee owner hook, profile version section. Repositories, services, DI, AuthSession/role helpers, database, appsettings, my-bs-controls, UI-20 CSS/tokens and all other production files unchanged. New Node contract, disposable HTTP smoke and native C# policy smoke project. Prior UI20 and AR02 artifacts unchanged.

## Executed checks

- Focused 45 tests: 45 passed, 0 failed after correcting a new assertion to recognize the existing qualified `d.EntityId` predicate (test correction only; no change to production repository).
- Combined final 97 tests: 97 passed, 0 failed, 0 skipped. Includes 8 DN-01 source contracts, related owner, account-role foundation, independent auth, AR-01/AR-02, export, UI-20, UI-18, LG-01, GT-16 and NT-01 regression contracts. Counts overlap; do not sum.
- 3 module/BS control/database audits passed: 15 primary + 2 embedded; 574 TS/TSX consumers, zero violations; 141 classified SQL files, Base hashes and procedure names verified.
- 3 modified TS/TSX files transpile using available global TypeScript 5.8.3, not a locked dependency build; JS HTTP script syntax check passed. No .NET compile or actual server execution.
- Environment probes: `dotnet --info`, app build and native test all fail command not found; SQL binaries, Docker/Podman absent; NuGet host DNS resolution failure; no local API (connection refused at 127.0.0.1:5089); locked offline npm restore failed ENOTCACHED. Exact logs in evidence. No mounted browser tests attempted without a runnable host. Prior UI-20 and AR-02 browser gates remain open.

## Acceptance register

All 57 planned activities tracked. P01/P02 completed at source. P03/P04 source-reviewed, runtime open; no existing Note Delete (N/A). P05 security scenarios remain blocked for actual native/SQL/HTTP acceptance, even where source evidence exists. Packaging/delivery statuses frozen before archive/upload receipts; inspect separately delivered integrity and Library receipt. The existing 360-case master remains one sheet/five columns, affected owner/export and AR2-T50/T51 rows reopened; unrelated statuses and historical reports preserved.

## Remaining risk

New production C# has not been compiled. Real role claims, invalid owner/status mapping, cross-owner record association, transaction rollback, profile authorization and mounted UI require native and disposable integration tests. The new HTTP and C# test programs are provided for that purpose, not reported as passed. See DN01_Development_Continuation.md. No production data or schema changes; no permission architecture expansion. No production-ready claim.
