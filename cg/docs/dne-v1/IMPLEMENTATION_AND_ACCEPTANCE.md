# DNE-V1 — Designer Navigation Explorer

Cumulative release: BPO-V1 + CS0136 fix + Codex CTV-V1 + CDS-V1 + DNE-V1. No database migration, no BaseProject or generation-template changes. Existing HOLD items remain in force.

## Implemented task checklist

| Batch | Implementation and available verification |
|---|---|
| DNE-01 | Source/seed audit of saved design ownership, placements, independent forms and related grids. |
| DNE-02 | Existing `/api/designer/designs` adds committed catalog ownership, component/form IDs and hierarchy nodes in a read-only SQL transaction. New read-only source routes guard active workspace and artifact identity. |
| DNE-03 | Common indexed projection builds both views from the same catalog, preserving stable saved identities and flattening legacy Row wrappers. Strict TypeScript model and fixture checks pass. |
| DNE-04 | Modules view groups main pages, independent sections, forms/popups, lookup/search and used components; legacy inline placement grouped by related grid table when owner unambiguous. |
| DNE-05 | Pages view shows page/tab/section hierarchy and linked designs; independent unused designs remain accessible. |
| DNE-06 | Open design, go to section, open Add/Edit, Find Usages, show in Modules/Pages, diagnostics and guarded Generate Code. Actual React/Chromium mocked catalog navigation passes. |
| DNE-07 | Existing FileReviewWorkspace/FileExplorer/SourceViewer reused for read-only source. Exact requested candidate checked against authorized inventory. Source GET mock browser test passes; generation continues to use existing reviewed comparer and Apply. |
| DNE-08 | Existing creation/Final Save refresh path preserved. Existing catalog last-request-wins, draft and persistence checks pass. |
| DNE-09 | Unregistered inline and missing references shown explicitly; no silent migration, duplicate design or generated ownership. Seed-backed and registered fixture checks pass. |
| DNE-10 | 28 focused executable scripts pass (23 existing regression scripts + five focused/UI/browser scripts). Both themes, compact tree and existing Generate Project UI verified in Chromium with mocked APIs. Native C#/SQL and Windows acceptance remain OPEN. |

## Phone Section trace

Original AR03 `BaseProject/database/SeedData/009_ApplicationHierarchy.sql`: Employee Page 1000 > Details Layout 910002 > legacy Row 920002 > Layout 930004 / Section 100204 (`Phone Numbers`) > Grid 1005. `005_GridMetadata.sql`: Grid 1005 table 8320, Specialized route `EmployeePhones`. Phone Numbers module Page 1200, PageKey `phoneNumbers`, table 8320. Existing source `client/src/modules/phoneNumbers/sections/PhoneNumbersSection.tsx` references `PhoneSectionCrudForm`; `client/src/modules/employee/form/EmployeeDetailForm.tsx` uses it. The original seed is an inline placement, not proof of a registered independent Component design. No current local database read was possible.

With seed metadata: Modules > Phones (actual table label from metadata) > Inline Sections > Phone Numbers; Pages > Employee > Details > Phone Numbers. Expand the legacy warning and select Owning module source to inspect the candidate actual file. File must be present in the active workspace's permitted manifest inventory; a missing candidate is reported, not silently replaced. Source marked `BaseCopy` is not generated ownership. With a committed reusable component, Modules > owning module > Sections > ComponentName; host appears in Used Components and Page placements; Add/Edit uses the canonical component definition rather than a stale host reference. A missing component/owner is diagnosed; no automatic metadata creation. Existing `Create Reusable SectionList` / owner selection / Final Save workflow and generation gates stay unchanged. Lookup and Search catalog visibility does not activate deferred code generation.

## Verification limits

The C# sources and SQL projection were reviewed, but no .NET SDK or live SQL Server was available here. No native C# compilation, live SQL query, actual Windows workspace read or target Apply executed. Chromium ran actual React components bundled locally with controlled mocked API responses, not the entire connected Vite/API/SQL application. Targeted strict TypeScript checks use external declaration doubles; full locked dependency build remains unverified. Existing BPO native performance/Windows acceptance remains open. Added native projection harness: from generator root `dotnet run --project tests/CodeGenerator.Generation.Tests -- . --dne-source-projection`. Then build the API and React app normally and confirm `/api/designer/designs` against your actual database. Verify both views, actual Phone source access, Final Save refresh and generation preview before Apply.

## Available evidence

`DNE_HANDOFF/TEST_RESULTS.txt` contains all 28 focused test logs. Browser screenshots are actual component rendering against mock catalog fixtures, not live SQL. The original BPO source and all CDS overlay file hashes were reconciled before packaging; BaseProject, templates, database scripts, and the rollback CS0136 fix are unchanged.
