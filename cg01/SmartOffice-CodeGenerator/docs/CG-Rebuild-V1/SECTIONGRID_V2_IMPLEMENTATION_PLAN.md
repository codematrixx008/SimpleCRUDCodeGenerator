# SmartOffice CG-Rebuild-V1 — SectionGrid V2
## Consolidated source audit and sequential file-wise implementation plan
**Date:** 3 December 2026 | **Status:** Original planning baseline; implementation subsequently approved. See current checkpoint for actual completion.

## 0. Baseline and evidence

- Source: `SmartOffice_CG-Rebuild-V1_Batch04_SectionGrid_V2_Handoff_20261203.zip`, exact archive SHA-256 `df5d40198bf07924790eefed9d33155dc7e5db072a1a9eb655891b3549fd1b13`. 9,845 entries; CRC passed; all 9,844 `MANIFEST.json` SHA-256 values recalculated and matched.
- Immutable reference: `SmartOffice-CodeGenerator/Server/Templates/SmartOffice/Reference/HRMS-AR02/files/`. Its own `reference-manifest.json`: 1,771 files checked, zero mismatches, missing or extra files.
- Source authority: current cumulative source, `STOPPED_STATUS.md`, `WORKING_RULES.md`, V1/V2 handoff, then accepted D01–D06 discussions in this chat. Historical guides are evidence, not current instructions when superseded.
- Paths in the generator register are relative to `SmartOffice-CodeGenerator/`; reference paths are relative to the AR02 `files/` directory. Generated target paths are relative to the selected SmartOffice workspace. New filenames below are proposed names, not existing files. Conditional changes are explicitly identified.
- Actual audit: archive integrity, current TS/C#/SQL/template source and relevant legacy patterns examined. Node v22.16.0 available; dotnet absent on PATH. No SQL connection, native rendering, compile, API, browser, Apply, or CRUD verification executed in this review. No source/database/reference modification. This document is the only new deliverable.

## 1. Consolidated architecture: D01–D06

Planning assumes all six discussions are accepted, based on the owner's instruction to consolidate them. Implementation still requires approval. Preserve:

| Discussion | Rule |
|---|---|
| D01 | Default component name assigned once, developer editable; title independent; saved design PageID identifies artifact; validate output name within owning module; rename retains identity. |
| D02 | A SectionList is one independent reusable component, whether designed standalone or from a host. Owner module determines output folder; host placement has separate SectionID/LayoutID. |
| D03 | Reuse existing GridId contract and approved result columns. Generate existing context/criteria/filter usage and required module-specific SQL/registration, if applicable. No new grid API or execution engine. |
| D04 | One independent Add/Edit form and existing source/callback contract. Link with AddEditDesignPageID. Popup, Inline, Inline Outside are placement modes. |
| D05 | Generate the existing saved-parent pattern, not new business logic. In actual Employee AR02 the Phone/Address sections mount only when employeeId is present. |
| D06 | Reuse compatible child CRUD; if genuinely missing use existing ordinary CRUD generator. No second CRUD engine or duplicate backend. Basic CRUD only. |

Explicit exclusions: modifications to the common target Grid/Form/Lookup framework, common Grid API/SP algorithms, immutable reference, new relationship management, new metadata tables by default, new presentation runtime, business-specific workflow replication, RowVersion metadata invention, Employee live metadata hold, new Custom Search/Notification generation, Phase 07 cleanup. Do not regenerate or downgrade authored protected modules. Existing B05/B07 are **already in the current catalog**: `AR02_IMPLEMENTATION_AND_VERIFICATION.md` and the latest `DEFERRED_GENERATION_REGISTER.md` release the previous source hold; native acceptance remains pending. `PHASE05B_SQL_METADATA_LEGACY_AUDIT_AND_IMPLEMENTATION.md` also explicitly says that standard CRUD uses repository SQL, not newly generated CRUD SPs. D03 does not authorize blanket SP generation or changes to this standard CRUD policy.

## 2. Source audit — what to adopt and what is missing

| Existing source / anchor | Evidence and decision |
|---|---|
| `src/components/tools/SavedPagesPanel.tsx` | Groups `pages` by PrimaryTableID; shows LayoutType/DesignPurpose; persists group expansion. Adopt, not rebuild. PrimaryTableID is not an unambiguous output folder. |
| `src/model/designerRootRules.ts`, `src/types/model.ts` | Page/Popup/Component/Drawer root kinds, direct sections, purpose and presentation. Reuse Component with Custom purpose initially, validated one SectionList shape; Popup/AddEdit existing. No new root kind. |
| `src/model/designerDocumentSerializer.ts` (`addGrid`, `appendSections`) | Serializes existing/new grids and columns, reuses external definitions, preserves source settings, stores RelatedGrid in layout JSON. New grid defaults to Standard; same GridId conflicts rejected. |
| `src/model/sectionGridBinding.ts` | Parent PK/related ColumnID, owner type, linked form, flags and modes exist. Actual hardcoded Employee/Phone/Address validation must not be generalized by simply deleting safeguards. |
| `src/components/inspector/editors/RelatedGridEditor.tsx`, `src/App.tsx` | Existing saved/draft AddEdit choices, createRelatedDesign, returnToRelatedSection and saved-only generation. Current generation button opens legacy FormTsx selection. Reuse navigation, point V2 at fresh flow. |
| `Server/Repositories/DesignerRelatedGridWriter.cs` | Resolves temporary AddEdit PageID, validates relationships in transaction, scans saved references before delete. Extend same mechanisms for component and owner references. |
| `Server/Repositories/DesignerRepository.cs` | Saved SectionID/LayoutID ownership protected. Global PageName/PageKey uniqueness. Do NOT share the same SectionID or remove ownership guard. Independent host rows + PageID reference solve D02. |
| `Server/Repositories/DesignerReadRepository.cs` | ReadCommittedMetadataAsync projects one design; ReadGridAsync gets complete grid; ListDesignsAsync exposes root kind/purpose. Reuse. |
| `Server/Generation/Services/RelatedSectionGeneration.cs` | Legacy fixed target records 1005/1006, table/field IDs, paths; renders embedded section hosts. Adopt techniques only, no hardcoded module list in fresh engine. |
| `Server/Generation/Services/DesignComponentGenerationService.cs`, `PhoneAddEditGeneration.cs` | Legacy form/control and workspace logic, specialized Phone/Address. Reference for form rendering and dependency integration; not production V2 entry point. |
| `Server/Templates/RelatedSections/PhoneNumbersSection.tsx`, `PostalAddressesSection.tsx`, `RelatedSectionDialog.tsx` | Existing legacy host templates. Inspect patterns; prefer actual AR02 BsDialogBox/SectionInlineFormWrapper contract. Do not copy obsolete framework dialog into target. |
| `Server/CodeGeneration/Metadata/GenerationMetadataReader.cs` | One serializable metadata snapshot, primary table plus explicit write-policy registered tables. Does not read component/form dependency closure. |
| `GenerationMetadataBuilder.cs` | Only active regular Page, parent tab, List + Detail, one Standard List grid and Form-only sections. Two explicit blockers for related grids; table and model constraints should remain for ordinary CRUD. |
| `FormLayoutMetadata.cs` | Existing geometry, controls, section visibility, overlap checks. Rejects Grid sections. Extend to mixed placements while preserving control validation. |
| `DetailFormTokenBuilder.cs`, `DetailHookTokenBuilder.cs` | Shared control rendering, responsive layout, schema/binding projections. Extend for imported child components; grid placements must not become parent form controls or validation fields. |
| `ModuleCodeGenerator.cs`, `TemplateCatalog.cs` | One staging and workspace preview engine, all 23 StandardCrud templates. Add design-kind dispatch internally, not another generator. |
| `CommittedMetadataSql.cs` | Uses Single page/grid/source and explicitly rejects Grid sections; optional guarded portable deployment metadata script only. Must support dependency closure or produce a clearly separated blocker; never autoexecute. |
| `SharedRegistrationComposer.cs` | Paired grid runtime and type catalogs, host hashes, DI/sidebar/locale review. Existing ComposeGridPair verifies same key/ID and no duplicate values; extend iteration when needed, reuse existing IDs. No invented permission. |
| `FreshWorkspacePolicy.cs` | Allows DetailForm only, not sections or independent CRUD form/hooks; ArtifactId keyed on selected page and template. Needs narrow allowlist extension and per-design owner identity. |
| `FreshWorkspaceLifecycle.cs` | Existing comparison, ownership, conflicts, atomic/coherent changes and stale preview revalidation. Reuse. Current path relocation is blocked deliberately; explicit rename needs reviewed retirement + import changes, not bypass. |
| `src/components/generation/FreshModelPreviewDialog.tsx` | Existing comparison and approvals UI; currently selects active primary-table pages via pages(). Extend eligible designs from designs() catalog; preserve existing approval flow. |

### AR02 runtime findings (reference only)

| Reference file | Adopt |
|---|---|
| `client/src/modules/employee/form/EmployeeDetailForm.tsx` | Actual `{employeeId && (...)}` Phone/Address rendering; host passes getSectionMetadata, saved ID, editorMode. |
| `client/src/modules/phoneNumbers/sections/PhoneNumbersSection.tsx` | BsSectionGrid, useOwnerSectionGrid, typed FormComponent, session key, add/edit/delete, dirty/busy, refresh, popup/inline/inline-outside. Uses `{ employee: employeeId }` context. |
| `client/src/modules/phoneNumbers/form/PhoneSectionCrudForm.tsx`, `hooks/usePhoneSectionCrudForm.ts` | Independent form props and useBsForm; source kind id/values, abortable GET, owner check, save and state callbacks. Phone GET uses X-PTS-Employee-Owner; do not replace with guessed generic header. |
| `client/src/modules/addresses/sections/PostalAddressesSection.tsx` | Entity type resolution + entityId; preserve current owner contract. |
| `client/src/framework/sections/sectionCrudForm.types.ts` | Typed SectionCrudSource, SectionCrudFormProps, state/saved event, three editor modes. Reuse exactly. |
| `client/src/framework/gridById/useOwnerSectionGrid.tsx` | Existing owner-grid adapter for specialized routes. It does NOT accept mapRemoteQuery in current options. Do not add fictional parameter. |
| `client/src/framework/dropdowns/actions/GridLookupPopup.tsx` | Actual existing mapRemoteQuery uses fixedParent ColumnID, equals, AND with previous criteriaAdvanced. Adopt for ordinary eligible Standard section using existing BsDataGrid API. |
| `client/src/framework/gridById/gridQuery.mapping.ts` | Maps numeric ColumnIds, ContextIds, Filters, Criteria; no need for LayoutID/ParentID API. |
| `client/packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/core/BsBaseDataGrid.tsx` | Existing mapRemoteQuery on remote source and export snapshot. Confirm request paths including distinct/export with acceptance tests. |
| `database/StoredProcedures/USP_Grid_Execute.sql`, `001_USP_Grid_ExecuteCore.sql` | Standard dynamic approved root, registered projected ColumnIDs, Criteria.Advanced compiler; Standard rejects nonempty ContextIds; known specialized route/ID branches. Standard approved IDs (see SQL and current exporter) must be respected. |
| `server/ptsOffice.Api/Modules/PhoneNumbers/Controllers/PhoneNumbersController.cs`, `Modules/Addresses/Controllers/AddressesController.cs` | Real protected child CRUD APIs; use existing owner contracts. No regeneration just because a related placement is added. |

### Actual gaps; smallest resolution

1. No persisted independent component reference or explicit owning module selection. Add optional typed JSON keys using existing root/placement settings, no table change.
2. Saved host section ownership is already safe. Keep distinct host SectionIDs; do not allow shared section records merely for reuse.
3. Independent Component and Popup roots exist, but fresh generator requires Page root. Add a small dispatch and dependency resolver in existing engine.
4. R05/R07 lack related imports and persisted parent ID parameter. Generate only the required registration using current host layout and saved record, no new runtime state machine.
5. Standard fixed criteria works at request level; it is not authorization. Use only for eligible ordinary modules; protected child grids keep existing server-side context, owner verification, delete/write contracts. A hidden owner field is still registered in AppGridColumns. No assumption that every grid supports export or every context key is known.
6. Existing specialized dispatcher is closed for arbitrary new specialized IDs. For an eligible new ordinary grid, use Standard metadata and criteria, no new SP. If a genuinely new specialized route requires additions to common dispatcher/core, report the exact missing registration, generate only a reviewed module-specific SQL/registration candidate if contract supports it; do not silently patch common code or claim runtime success. This is a conditional D03 dependency, not a proposed new runtime architecture.
7. Artifact identity currently uses selected host PageID. A shared SectionList cannot be owned by every host. Carry definition PageID through generated file/change records; retain ordinary artifact IDs unchanged.
8. Owner module name may differ from table name (Phones vs phoneNumbers). Resolve from an explicit existing owner design, not pluralization. If no unambiguous owner exists, require explicit metadata selection, no path guess.
9. PageKey is stable and global, serializer creates slug; do not conflate it with PascalCase component export. Global PageName/PageKey uniqueness stays intact; component output name separately validated per module. Rename safely blocked until explicit migration/retirement is supported.
10. No actual new related metadata persisted in live SQL for this handoff. Fresh fixtures must distinguish existing known IDs from proposed allocated design IDs.

## 3. Proposed minimal metadata model (technical mapping, not new schema)

Use root layout properties (existing JSON extensibility) for independent design settings; use host Section layout properties for reference and placement. Component name stored separately from stable PageKey so changing title or code name cannot rekey design. `OwningModulePageID` and `ComponentDesignPageID` below are proposed JSON property names, not existing database columns. AddEditDesignPageID already exists. Canonical linked form is selected once for component definition; host may retain legacy AddEdit reference while transitioning; validate equality, not ambiguous overrides. Mode and relationship binding stay host-specific. Do not need FormID in layout.

Illustrative IDs (5001/5002/5003 are examples only, allocate via existing Save, never hardcode; 1005/83701/83202 are actual reference IDs):

| Entity | Values |
|---|---|
| Owner Page | PageID 5003, PageKey resolves `phoneNumbers`, PrimaryTableID 8320 (verify actual selected owner, not an assumption about existing IDs) |
| Section definition | AppPages PageID 5001, Component root, PrimaryTableID 8320; direct List section GridId 1005 |
| Add/Edit design | AppPages PageID 5002, Popup root, DesignPurpose AddEdit, PrimaryTableID 8320; selected Phone ColumnIDs |
| Employee placement | Existing own SectionID 100204, LayoutID 930004; independent definition reference |

Component root LayoutSettingsJson candidate:
```json
{"DesignPurpose":"Custom","OwningModulePageID":5003,"ComponentName":"PhoneNumbersSection","AddEditDesignPageID":5002}
```
Component definition's AppSections.GridID = 1005. Host section LayoutSettingsJson candidate (subset; retain all existing geometry and policies):
```json
{"RelatedGrid":{"ComponentDesignPageID":5001,"ParentColumnID":83701,"RelatedColumnID":83202,"AddEditDesignPageID":5002,"EditorMode":"popup","AllowAdd":true,"AllowEdit":true,"AllowDelete":true,"RequireSavedParent":true,"RefreshAfterSave":true,"RefreshAfterDelete":true}}
```
The duplicate form reference is existing backward-compatible placement field; component canonical form selection is authoritative, conflict rejected. Alternative lean storage: keep existing form link on each placement but require linked forms agree for default component; choose one canonical strategy before coding P01; recommended root link plus compatible placement reference. Definition has no fake parent PK; standalone design can save without host context; validate actual host binding only at placement. Source child TableID/GridID must agree between definition, placement and linked form. If a shared component's grid changes, reconcile references explicitly or reject incompatible host preview. Preserve old saved designs; no global data rewrite or silent conversion.

## 4. Generated output contract and samples

### 4.1 Existing runtime registration (actual pattern from AR02)
```tsx
{employeeId && (
  <PhoneNumbersSection
    {...getSectionMetadata('employee-phone-numbers')}
    employeeId={employeeId}
    employeeName={employeeName}
    editorMode="popup"
  />
)}
```
Actual existing section adapter:
```tsx
const adapter = useOwnerSectionGrid<PhoneRow>(
  APPLICATION_GRID_IDS.employeePhones, { employee: employeeId },
  'Phone Numbers', toolbarActionIds, 'fit-last');
```
Generation must use saved registered GridID, approved existing runtime context and actual typed child API. No fake fallback context key derived from table name. For Address pass entityTypeCode/entityId, not Phone signature. For a second compatible placement use its own section identity/title/mode and owner value; do not emit another component file.

### 4.2 Eligible new ordinary Standard grid — proposed generated example

Department → Designations is hypothetical; use a real registered compatible relationship for pilot if schema differs. `1100` and `87003` are examples only. Existing BsDataGrid API supports this pattern; native verification pending.
```tsx
const mapRemoteQuery = useCallback((query: BsEnterpriseGridQuery): BsEnterpriseGridQuery => ({
  ...query,
  criteriaAdvanced: {
    id: 'section-owner', combinator: 'and', rules: [
      { id: 'parent', columnId: String(relatedColumnId), operator: 'equals', value: String(parentId) },
      ...(query.criteriaAdvanced ? [query.criteriaAdvanced] : [])
    ]
  }
}), [relatedColumnId, parentId]);
// Reuse existing section host/renderToolbar wiring; this is its grid fragment.
<BsDataGrid mode="gridId" gridId={1100} contextIds={{}}
  mapRemoteQuery={mapRemoteQuery} fillViewport={false} />
```
Use existing request mapper; payload excerpt:
```json
{"GridId":1100,"ContextIds":{},"Criteria":{"Advanced":{"Id":"section-owner","Combinator":"and","Rules":[{"Id":"parent","ColumnId":87003,"Operator":"equals","Value":"3"}]}}}
```
Expected existing server SQL condition equivalent: `WHERE r.DepartmentId = @value` (actual compiler uses its own approved expressions/parameter binding). No raw SQL from browser. Register PK and owner field in GridId result set, hidden if desired. Standard Grid requires approved TableID/root source/ID and supported types. For a specialized grid use current registered route/context; do not pass arbitrary ContextIds to Standard. Criteria is an application filter, not server authorization. Do not silently offer unsupported export; retain current GridExportCatalog policy.

### 4.3 Independent form contract
```tsx
// Illustrative template result: use actual generated model and module-specific owner contract.
import type { SectionCrudFormProps } from '../../../framework/sections/sectionCrudForm.types';
import type { PhoneFormValues, PhoneEntity } from '../model/PhoneModel';
export type PhoneSectionCrudFormProps = SectionCrudFormProps<PhoneFormValues, PhoneEntity> & {
  owner?: { employeeId: string; displayName?: string };
};
```
Actual Phone hook already exists; reuse only when field/schema/API compatibility confirmed. For new standard forms generate a module hook using existing `useBsForm`, `SectionCrudSource`, ordinary query hooks, projections and error handling. No new common hook/framework. Add uses initial values + mapped child FK; Edit uses child PK (not host PK); preserve owner checks, busy/dirty, async abort, commit only after success, onSaved/onCancelled/state callbacks. Existing host selects same FormComponent in three modes. Avoid a second API or unnecessary form-specific DTO.

### 4.4 Fresh engine orchestration sketch (proposed, not compilable current code)
```csharp
// Use current metadata reader and renderer. Extend the same model pipeline.
var closure = await metadataReader.ReadDesignClosureAsync(selectedPageId, ct);
// Read one transaction; distinct positive PageIDs, deterministic order.
foreach (var design in closure.Definitions) {
    // Page -> existing StandardCrud where eligible;
    // Component -> Section template;
    // Popup/AddEdit -> independent form template(s).
    // Render each artifact once, owned by design.PageID.
}
// Compose registrations once; compare/approve/apply with existing lifecycle.
```
Proposed `GeneratedFile` backward-compatible optional owner (existing constructor has three arguments):
```csharp
public sealed record GeneratedFile(string TemplateId, string RelativePath,
    string Content, int? OwnerDesignPageId = null);
```
Propagate to `ModelPreviewChange`; ownership code uses `file.OwnerDesignPageId ?? selectedPageId` for ordinary artifact identity. Shared IDs and SQL IDs preserve existing conventions. Test no duplicate paths and no dependency snapshot omissions. No second engine, no new application API endpoint.

## 5. Sequential file-wise development register

Legend: M = modify existing; N = proposed new; A = adopt unchanged; C = conditional, audit first; H = hold. No existing production file deletion authorized. Each phase builds cumulatively on the previous phase. Do not copy reference tree or old backup over current source. Existing paths are real source files, proposed new paths labelled N. Small implementation may consolidate proposed helper files if appropriate; maintain responsibilities and tests, not arbitrary file count.

### P00 — Freeze acceptance contracts and fixture inventory
| Action | File | Work |
|---|---|---|
| A | `STOPPED_STATUS.md` (handoff root), `docs/CG-Rebuild-V1/AR02_IMPLEMENTATION_AND_VERIFICATION.md` | Preserve baseline/acceptance status; note historical HOLD superseded for B05/B07. |
| N | `docs/CG-Rebuild-V1/SECTIONGRID_V2_IMPLEMENTATION_PLAN.md` | Copy approved plan/decision register; no implementation claims. |
| N | `tests/fixtures/sectiongrid-v2/` (fixture files) | Phone direct, Address polymorphic, two placements, one new Standard grid, independent AddEdit, expected paths. Use actual ColumnIDs where available; explicit synthetic fixture IDs otherwise. |
| A | `scripts/test-rsg-binding.cjs`, `scripts/test-generic-designer.cjs`, `scripts/test-designation-manual-flow.cjs`, `tests/CodeGenerator.Rebuild.Phase01/` | Reuse fixture/test construction. |

Gate: establish runtime/tool prerequisites, exact baseline and expected current outputs; no full regression after each subtask. Use manifest for rollback and temp backup hierarchy.

### P01 — Independent component definition + host placement metadata (D01/D02)
| Action | File | Exact change |
|---|---|---|
| M | `src/types/model.ts` | Optional component design settings on PageNode, optional reference/draft reference in SectionList binding; reuse existing RootKind/Purpose. |
| M | `src/models/designer/DesignerLayoutContract.ts` | Type new optional JSON keys; retain existing settings. |
| M | `src/model/sectionGridBinding.ts` | Separate reusable reference from placement binding; resolve saved/draft IDs; keep current parent/related validation; generic metadata membership checks, retain protected safeguards. |
| M | `src/model/designerLayoutSerializer.ts` | Store independent component name, owner design reference and canonical form reference on root layout. |
| M | `src/model/designerDocumentSerializer.ts` | Resolve temporary references via existing identity map; keep host SectionID unique, reuse addGrid, existing referenceOnly and conflict checks; handle standalone direct List without parent binding. |
| M | `src/model/designerDocumentDeserializer.ts` | Restore root settings and host component reference; unchanged legacy/default behavior; no title-derived rename on reload. |
| M | `src/components/inspector/editors/PageEditor.tsx` | Component name and owning module selector for Component root; readonly computed path; only relevant fields. |
| M | `src/components/inspector/editors/RelatedGridEditor.tsx` | Select existing component or create new; reuse form picker, open mode, action flags, saved/draft choices. Do not duplicate property panels. |
| M | `src/App.tsx` | Reuse createRelatedDesign/return navigation pattern for creating/linking independent Component; nested creation saves independent root and placement together. |
| M | `src/types/ui.ts` | Add only necessary create/open/link actions to existing EditorApi. |
| A/C | `src/components/tools/SavedPagesPanel.tsx` | Existing module grouping is sufficient initially. If multiple module owners share same table, add owner label/filter only; not a separate navigation system. |
| A/C | `src/components/inspector/editors/SectionEditor.tsx` | Existing grid picker reuse; lock or refresh definition-owned grid config when linked; prevent conflicting local edits. |

Gate: local round-trip fixture, same Component PageID in two independent placements, title edit preserves code name, duplicate output path rejected, draft survives close/reopen via existing draft mechanism.

### P02 — Transactional Final Save / Reload and validation
| Action | File | Exact change |
|---|---|---|
| M | `Server/Repositories/DesignerRelatedGridWriter.cs` | Resolve ComponentDesignPageID and root owner/form references using existing page allocator. Validate definition kind, table, grid, canonical form, actual host PK/child field and owner type; reject self/invalid references. Extend VerifyReferencesAsync to saved global links/deletion. |
| M/C | `Server/Repositories/DesignerRepository.cs` | Integrate root reference resolving/validation at existing transaction points; preserve CheckOwnershipAsync, external grid, revision and conflict protection. No permissive shared SectionID exception. |
| M/C | `Server/Repositories/DesignerReadRepository.cs` | Existing ReadCommittedMetadataAsync and ReadGridAsync reused; expose root metadata in designs catalog only if necessary for picker/ownership display. |
| C | `Server/Models/Designer/DesignerDocument.cs`, `src/models/designer/DesignerDocument.ts` | Optional catalog fields only if needed; raw layout settings already serialize JSON. |
| A | `Server/Repositories/DesignerHierarchyWriter.cs` | Existing inserts and updates; no new table or row allocator. Verify direct Component List root supported; only adapt if actual validator gap demonstrated. |
| A | `database/58_Designer_Layout_Extensions.sql`, `database/59_Generic_Designer_Roots.sql` | Existing prerequisites; verify installed in isolated DB, no new migration by default. |

Gate: actual SQL Final Save → close/reopen → identical definition/link/placement IDs and geometry; deletion of referenced definition blocked; failed transaction rolls back. Multi-host grids not cloned or mutated. Do not run live SQL unless isolated DB configured.

### P03 — Fresh metadata closure and mixed layout support
| Action | File | Exact change |
|---|---|---|
| M | `Server/CodeGeneration/Metadata/GenerationMetadataReader.cs` | In same Serializable transaction load selected design, linked component, AddEdit and explicit owner design + registered tables/columns/grid metadata; deterministic distinct PageIDs. No physical business schema/catalog inspection by generator. |
| M | `Server/CodeGeneration/Metadata/GenerationMetadata.cs` | Add optional typed related placement collection/design information, preserve existing standard model defaults. |
| N | `Server/CodeGeneration/Metadata/SectionGridMetadata.cs` | Minimal normalized definition/placement/binding data and contract validation. Not a parallel metadata store. |
| M | `Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs` | Separate regular Page build and Component/Popup build from shared field/control normalization. Keep existing Standard List and parent hierarchy validations. Validate related grids separately from parent columns. |
| M | `Server/CodeGeneration/Metadata/FormLayoutMetadata.cs` | Extend mixed ordered sections; use same geometry and overlap validation. Grid placements have no form controls; never contribute to parent schema or writable field list. Reuse layout parser for direct Popup root. |
| M/C | `Server/CodeGeneration/Metadata/FormSchemaMetadata.cs`, `FormInitialValues.cs` | Extract reusable existing field/schema behavior only if needed; do not fork supported controls or alter ordinary module semantics. |

Gate: native metadata test builds Page + 2 linked reusable definitions, validates correct child columns/PK and actual component references; invalid/missing dependencies block. Same closure serialized into preview fingerprint; deterministic ordering. No recursive generation of owner page unless missing module generation explicitly requested. No automatic generation of all modules with same table.

### P04 — Generate independent Add/Edit form (D04/D06)
| Action | File | Exact change |
|---|---|---|
| M | `Server/CodeGeneration/Engine/TemplateCatalog.cs` | Add separate scoped template list for independent AddEdit design, not appended to ordinary 23-file list. |
| N | `Server/CodeGeneration/TokenBuilders/SectionCrudFormTokenBuilder.cs` | Adopt current DetailFormTokenBuilder controls/geometry and FormSchemaMetadata. Resolve module names and linked design's selected fields. |
| N | `Server/Templates/StandardCrud/React/SectionCrudForm.sbn` | Existing SectionCrudFormProps and BsFieldScope/controls Save/Cancel, presentation-independent. |
| N/C | `Server/Templates/StandardCrud/React/SectionCrudHook.sbn` | Generate module-owned hook only if compatible one not already present; reuse useBsForm, queries, source/state/saved contract. |
| A/M | `Server/Templates/StandardCrud/React/FormSchema.sbn` | Reuse schema template with design-specific output key/export to avoid overwriting main form schema; only adjust tokens if necessary. |
| A | `Server/CodeGeneration/TokenBuilders/DetailFormTokenBuilder.cs`, `ReactTokenBuilder.cs`, `DetailHookTokenBuilder.cs` | Adopt shared control selection/projection/serialization; refactor common helper only where actual duplicate would result. |
| A | `Server/Templates/StandardCrud/Backend/*.sbn`, `React/Queries.sbn`, `React/Service.sbn`, `React/Api.sbn`, `React/Provider.sbn` | Existing ordinary CRUD engine for missing eligible child module; no new specialized backend templates. Existing owner-specific APIs are preserved. |

Gate: compare generated AddEdit fields and schema to selected independent design; same form supports three modes, ID mode vs supplied values correct; validate compatible API and hooks. Main schema remains unchanged. Avoid generating duplicate Phone/Address hooks where existing compatible code is present.

### P05 — Generate reusable SectionList and GridId bindings (D02/D03/D05)
| Action | File | Exact change |
|---|---|---|
| N | `Server/CodeGeneration/TokenBuilders/SectionListTokenBuilder.cs` | Emit component props, existing GridId/context or criteria, session and form linkage, correct imports, existing lifecycle; metadata-selected names, not fixed table-ID switch. |
| N | `Server/Templates/StandardCrud/React/SectionList.sbn` | Emit module-owned Section component; reuse BsSectionGrid, BsDialogBox, SectionInlineFormWrapper and existing compatible grid hook. For Standard criteria use existing BsDataGrid mapRemoteQuery contract directly in generated component; no helper signature expansion in base. |
| M | `Server/CodeGeneration/Engine/TemplateCatalog.cs` | Section template group, owner module and component-name output path. |
| M | `Server/CodeGeneration/TokenBuilders/DetailFormTokenBuilder.cs` | Generate section imports, placement wrapper and actual existing saved-parent condition; do not generate ordinary BsSectionForm for grids. |
| M | `Server/Templates/StandardCrud/React/DetailForm.sbn` | Optional typed saved-parent prop for pages with related sections only. |
| M | `Server/Templates/StandardCrud/React/DetailPage.sbn` | Pass actual persisted PK in Edit branch; Create branch no child mount; follow existing post-create navigation. |
| M/C | `Server/CodeGeneration/TokenBuilders/DetailHookTokenBuilder.cs` | Exclude grid sections from form membership and write projections; preserve save logic. |
| M | `Server/CodeGeneration/Engine/ModuleCodeGenerator.cs` | Same renderer dispatches per design kind and dependency closure. Only render missing/explicitly selected design artifacts; compatible authored dependencies are validated/reused. |
| A | `Server/Templates/RelatedSections/*`, `Server/Generation/Services/RelatedSectionGeneration.cs` | Pattern reference, no production legacy calls from fresh pipeline. |

Gate: same independent section emitted once for multiple host placements; different designs may reuse same GridId; generated component uses current numeric IDs/actual context and correct mode per host. New parent behaves as actual reference. Do not claim new arbitrary protected specialized routes work.

### P06 — SQL/registration integration (D03/D06)
| Action | File | Exact change |
|---|---|---|
| M | `Server/CodeGeneration/Output/CommittedMetadataSql.cs` | Support dependency-aware metadata export: per design root/placement and deduplicated grid definitions; retain guard/transaction/no automatic SQL execution. Validate external ownership and table columns. Separate review-only artifacts from runtime SQL; support existing specialized grid references without silently reinstalling divergent seeds. |
| M | `Server/CodeGeneration/Output/SharedRegistrationComposer.cs` | Reuse ComposeGridPair for required new GridIds once; existing ID already registered -> reuse existing key; aggregate shared file output and host hashes once, preserve DI/sidebar rules. Do not register standalone component as menu page or as new backend module. |
| A/C | `Server/Generation/Services/SqlGenerationService.cs` and legacy SQL renderer | Inspect existing metadata/registration generation techniques. Do not route V2 through legacy DDL generation. If runtime route-specific SQL genuinely needed, identify current extension and reviewed output before approval; no speculative SP template added. |
| A | Current Standard B05/B07, SqlLiteralSerializer | Existing parameterized repository SQL and metadata literal serialization. No blanket stored procedures generated for ordinary child CRUD. |

Example: new eligible grid has approved AppGrids row (Standard, ExecutionRouteKey NULL), registered AppGridColumns including PK and FK, one AppGridSources root. Common USP_Grid_Execute already dispatches Standard metadata. If no compatible route exists, report explicit blocker; code/registration artifact scope must be agreed. Never run generated SQL automatically. Export is not blanket accepted for new GridId.

### P07 — Existing comparison, Apply and rollback integration
| Action | File | Exact change |
|---|---|---|
| M | `Server/CodeGeneration/Output/GeneratedFile.cs` | Optional definition owner PageID, preserve existing constructor use. |
| M | `Server/CodeGeneration/Output/WorkspaceModelPreview.cs` | Carry owner to preview change; existing text/hash diff unchanged. |
| M | `Server/CodeGeneration/Output/FreshWorkspacePolicy.cs` | Narrow paths for sections, independent CRUD form/schema/hook; identity keyed by owner definition rather than host. Do not grant general framework or SQL write area. |
| M | `Server/CodeGeneration/Output/FreshWorkspaceLifecycle.cs` | Use owner ID, preserve existing comparison/approval/fingerprint and apply guard. Record dependency read hashes; revalidate same closure. |
| M/C | `Server/CodeGeneration/Output/StagingFileWriter.cs` | Include owner/dependency metadata in staged manifest if necessary. No target write from preview. |
| A/C | `Server/Output/Writers/WorkspaceChangeApplyService.cs`, `WorkspaceRollbackService.cs` | Reuse approved transactional writer/rollback; only adapt if ownership metadata cannot traverse existing models. |
| M | `src/components/generation/FreshModelPreviewDialog.tsx` | Existing dialog select Page/Component/AddEdit designs, show existing diff and related artifact paths, no new dialog. |
| M | `src/App.tsx` | Route committed Generate Related Section and independent generation to fresh existing dialog/controller; keep legacy code during transition. |
| C | `src/models/generation/FreshModelPreview.ts`, `src/model/freshModelPreview.ts` | Add optional owner info only if display requires it. |
| A | `Server/Controllers/FreshModelPreviewController.cs`, `src/api/freshModelPreviewApi.ts` | Existing PageID request can identify any saved design, no new endpoint. |

Rename note: current policy explicitly blocks artifact relocation. Keep that guard until a controlled rename plan accounts for all inbound imports, same artifact identity, existing developer edits and backup/rollback. Reuse legacy `GeneratedArtifactRetirement.cs` as a reference only; no automatic delete. If current writer cannot safely retire/rename in one approval, preview reports rename conflict and keep old file; do not promise fully automated rename until verified. This is a D01 acceptance case, not a new framework.

### P08 — Integrated testing and checkpoint
| Action | File | Work |
|---|---|---|
| N | `tests/CodeGenerator.Rebuild.Phase01/SectionGridV2Checks.cs` | Native metadata/render paths; unique file identity, token correctness, ordinary compatibility, dependency read hashes. |
| M | `tests/CodeGenerator.Rebuild.Phase01/Program.cs` | Register new checks in current harness. |
| N | `scripts/test-sectiongrid-v2.cjs` | TS Designer roundtrip, binding and preview fixture tests. |
| A | `scripts/test-rsg-binding.cjs`, `scripts/test-designer-document.cjs`, `scripts/test-generic-designer.cjs`, `scripts/test-saved-pages-navigation.cjs`, `scripts/test-designation-manual-flow.cjs` | Existing focused tests. |
| A | `scripts/test-designer-live.mjs`, `scripts/verify-rsg-native.py`, `scripts/test-workspace-lifecycle.cjs`, `scripts/test-rebuild-phase06.cjs` | Extend fixtures/entry points as required for native/API/SQL and Apply safety. |
| N | `docs/CG-Rebuild-V1/SECTIONGRID_V2_CHECKPOINT.md` | Actual changes, test logs, missing capability, screenshots and evidence distinction. |

## 6. Conditional / preserve / delete register

- **DELETE: zero existing production files during V2.** Legacy generators and templates retained until Phase 07 is explicitly reopened; no cleanup just because fresh support exists.
- **No modifications to immutable HRMS-AR02**, static Base/framework files, BsControls, target GridRepository/Core SP algorithms, common API, GridLookupPopup, or useOwnerSectionGrid. These are reference/reuse contracts. Any actual new specialized registration need must be shown separately with an exact diff and approval; ordinary grid generation uses existing metadata/filter contracts.
- Existing target Employee/Phone/Address files are authored. Preview compare does not grant ownership. If identical or compatible reuse; if untracked/conflicting developer edits, explicit review or preserve. Don't overwrite authored Employee to make generated example match. Use disposable clone.
- No new metadata tables or migrations planned; validate 58/59 prerequisites in isolated DB. If existing JSON is insufficient, stop with exact evidence instead of inventing an architecture.
- New output files per independent design: SectionList TSX, AddEdit TSX, design-specific schema where needed, module hook only if missing compatible hook. Ordinary 23-file module generation only for explicitly required eligible missing module. CSS only if necessary using existing layout/style convention; no common CSS regeneration.

## 7. Pilot order and integrated acceptance matrix

Do not implement one module-specific template per pilot. Use all fixtures to ensure generic behavior; run focused source/unit checks after P01–P07, one meaningful integrated regression after cumulative changes.

| Order | Pilot / case | Acceptance evidence |
|---|---|---|
| 1 | Existing Department/Country/State/City, Skill, Employee basic scaffold, Designation | Existing ordinary source/render output parity; prior pending native acceptance must not be relabelled complete. |
| 2 | Phone Section in Employee | Existing GridId 1005, ContextIds.employee, existing API owner headers/checks; independent form selected; all 3 modes; two different employees. Preserve existing Phone module. |
| 3 | Address Section | GridId 1006, owner type resolved via existing entity type code, entityId; different types same numeric ID must not mix. |
| 4 | New ordinary eligible SectionGrid | Real registered test table/PK/FK; approved Standard GridId; hidden related ColumnID in result set; no new shared SP; criteria AND user filters; sort, paging, total count and distinct. If hypothetical Designation FK absent use explicitly authorized fixture, no fabricated metadata. |
| 5 | Component reuse | Same definition PageID from two compatible placements; one file; different LayoutIDs, optional different editor mode; independent instances/selection. |
| 6 | Standalone create vs nested create | Both produce same component-root identity architecture; AddEdit reusable; left panel module grouping; Final Save + close/reopen identical links/geometry. |
| 7 | Add/Edit/Delete | Actual child PK on read/update/delete; parent initial values; refresh after save/delete; cancel does not write; owner restrictions preserved, no cross-owner mutations. |
| 8 | D05 | New unsaved parent does not mount related sections or load; post-save existing flow activates; existing parent switch doesn't retain stale grid/form values. |
| 9 | Negative tests | Missing grid/column/owner/form, duplicate component path case-insensitive, stale metadata of dependency, foreign child row, invalid shared layout or delete, invalid context/standard table. Explicit errors, no partial apply. |
| 10 | Comparison and Apply | New/Modified/Unchanged; developer edit preserve/conflict, untracked authored code, same definition ownership through both hosts; rename reviewed; backup/rollback/reapply and stale preview denial. |
| 11 | Browser and export | Actual generated native code in disposable target, actual DB/API, numbered browser screenshots and payloads, eligible export uses same criteria; unsupported export stays disabled. |

Native gate commands (run only when prerequisites installed): `dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- .`; `npm run build`; existing focused scripts above; target `dotnet build` and `npm run build` from actual selected disposable target directories. Review exact existing harness flags before execution. No claim these were run. Full regression should cover existing authored security and concurrency as well as generic basic CRUD, without expanding generation into domain-specific behavior.

## 8. Working methodology and sign-off

- One cumulative current source. Backup modified files in temp hierarchy; no restoration of earlier package. Record phase checkpoint and exact changed files. No ZIP after every phase; final cumulative ZIP only on explicit request. Keep manifest/hash verification and immutable reference hash comparison.
- Implement P01+P02 as one coherent metadata increment; P03+P04+P05 as fresh engine increment; P06+P07 as integration increment; P08 as integrated acceptance. Small smoke checks at each increment, no full browser/regression for each individual file.
- Technical decisions awaiting confirmation within approved direction: exact optional JSON key names and canonical form link compatibility, actual owning main design identification for protected modules, native environment and isolated DB. These are explicit planning choices, not proposed new architecture. If actual source contracts differ, adapt using existing functions instead of introducing another layer.
- Approval checkpoint: owner reviews this register before implementation. Do not begin source modification until instructed. If blocked, report exact file/contract and next concrete action; no false progress or unexecuted verification.

**Bottom line:** Extend the existing metadata, Scriban/StringBuilder renderer, ordinary CRUD templates and existing workspace lifecycle only where needed to support independent reusable SectionList and AddEdit designs. Runtime code follows current AR02. No second generator, no duplicate common logic, no speculative base-project upgrade.
