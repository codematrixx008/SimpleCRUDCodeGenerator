# V2 Phase 02 changes — DS01 to DS10
Baseline: Phase01 cumulative ZIP and immutable V1 MPM handoff SHA `0b1b5672e92fda1baca21d1fdc593f805f43d7158432c8bb51df155ab1ea6550`. No historical patches reapplied. Source migration implemented; native acceptance not completed.

| Batch | Source delivery |
|---|---|
| DS01 | Preserve original SQL, separate GBC/58/59/61; promote guarded 65 registry to explicit fresh chain; 3 read-only Designer verification scripts; optional 62 reviewed facts retained. |
| DS02 | Designer controllers, service, repositories, validation, receipt, optimistic revisions, related grid/toolbar writers, readback. Share one StandardGridSourcePolicy rather than duplicate class. Extract four metadata-only contracts from V1 generation namespace. Retain Roslyn dependency solely for exact existing C# identifier validation; no generator. |
| DS03 | Original document store, serializer/deserializer, recovery, undo/redo, navigation, explicit V2-scoped draft keys. Preserve Phase01 draft namespace default. |
| DS04 | Existing canvas, all structural tools, page/popup/component/drawer, drag/drop, resize, 8-column policy, visual preview. |
| DS05 | Existing Modules/Pages and UI Structure/DbColumn dock groups, right Inspector editors and tabs, splitters and pin behaviour, common CSS. Embedded global metadata editors reuse Phase01. |
| DS06 | Multiple document tabs, non-destructive load, tab reorder/pin/reopen, local recovery. |
| DS07 | Related Section Setup/Fields/Advanced, grid/toolbar configuration, reusable ownership, popup and context/dependency metadata. |
| DS08 | Save Draft local, Final Save All SQL transaction, durable request receipt, committed readback and reopened design. Existing guards retained. |
| DS09 | 8 V1 Designer model regressions, new V2 boundary check and Phase01 metadata regression groups. Native tests blocked. |
| DS10 | One clean cumulative package, guides, manifests, evidence. |

Boundary decisions: independent `src/DesignerPage.tsx` with route in V2 App, direct metadata nav on Designer top bar, same Phase01 ports and configuration. Remove generated-source controller/client, file viewer, generation callbacks and menu actions, generation-backed Grid Schema artifact preview, generated-path row and generated-file explorer nodes. Browser visual preview, metadata JSON preview/export and grid editor remain. No workspace runtime folders. Reuse existing metadata validators including identifier checking and MPM deletion/reassignment guards. Some shared CSS selectors are dormant; intentionally retained for parity. Metadata registry creation is an explicit separate SQL action, not draft saving. V1 and original Combined_Setup unchanged.
