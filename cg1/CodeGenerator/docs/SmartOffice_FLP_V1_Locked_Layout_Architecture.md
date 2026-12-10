# SmartOffice — FLP-V1: Framework Layout Pattern Generation

**Status:** owner-approved architectural direction, locked 2026-12-09. Source implementation is a cumulative testing candidate, not native/runtime accepted. This contract supersedes the exact-geometry CSS fallback in BSYNC-V3 B02 and the separate generated CSS policy in GLC-V1. The latest source package must carry this document; earlier handoff documents are historical evidence, not competing instructions.

## 1. Non-negotiable principle

Designer is a **layout definition tool**, not a pixel-perfect CSS editor. Metadata is evidence of intended structure. Code Generator must analyze that evidence and write the existing framework component hierarchy the same way a developer would write it manually.

```
Committed App* metadata
  -> validated, normalized form geometry
  -> generic row / column / vertical-stack analysis
  -> existing framework component pattern
  -> token builders + Scriban
  -> generated React TSX
```

The approved outcome is not merely moving a `<style>` tag into a separate file. Do not produce `EmployeeDetailForm.generated.css` or any equivalent per-module layout stylesheet. Do not add `rowStart`, `columnStart`, `rowSpan`, positioning props, new framework components or module-specific CSS merely to mirror DB coordinates. Do not change the Real Project/BootstrapSource to make a generated form work. Supported modules must be generatable through metadata only, without editing generator source per module.

## 2. Responsibilities and inputs

| Layer | Responsibility |
|---|---|
| Designer | Page, tabs, sections, controls and intended arrangement; save/reopen same design |
| App metadata | `AppLayoutMappings`: LayoutID, hierarchy, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan. `AppLayoutProperties`: LayoutUnits, SectionColumns, AutoHeight and existing settings |
| Normalization | Validate saved hierarchy, widths, bounds, overlap, visibility, dependencies and independent child-tab surfaces |
| Pattern planner | Determine relative widths, visual grouping, ordered rows and vertical stacks; do not emit CSS |
| Token builders/templates | Emit ordinary `BsPageColumns`, `BsPageColumn`, `BsSectionForm`, registered controls and related components; preserve runtime ownership and validation contracts |
| Real Project framework | Own common grid, responsive, form and control styling; reuse current documented props only |

Database geometry is NOT rewritten. New outer canvas uses DGL-V1 default 8; ColSpan 2,4,6,8 on 8-track surfaces. Existing saved 12-track designs retain their geometry. Section inner grid remains independent (including existing four-track default). Treat width relative to the actual parent, not the whole page. Exact 12-track conversion: `widthInParent * 12 / parentWidth`, with integer result required. Never round an unsupported ratio silently.

| 8-track width | Framework width |
|---:|---:|
| 2 | 3 |
| 4 | 6 |
| 6 | 9 |
| 8 | 12 |

## 3. Owner's canonical example

Saved geometry in an eight-track Detail tab:

| Section | RowNo | ColumnNo | RowSpan | ColSpan |
|---|---:|---:|---:|---:|
| Employee Detail | 1 | 1 | 8 | 4 |
| Addresses | 1 | 5 | 2 | 4 |

The two sections are top-aligned and equally wide. RowSpan indicates Designer occupancy/grouping, not an instruction to set a CSS height or grid row. Allow natural content height.

```tsx
<BsPageColumns layout="grid">
    <BsPageColumn xl={6}>
        <BsSectionForm title="Employee Detail">
            <BsInputControl fieldName="fullName" />
            <BsInputControl fieldName="employeeCode" />
            <BsInputControl fieldName="email" />
        </BsSectionForm>
    </BsPageColumn>
    <BsPageColumn xl={6}>
        <PostalAddressesRelatedSection parentId={savedParentId} />
    </BsPageColumn>
</BsPageColumns>
```

This is an illustrative layout pattern, not a replacement for actual runtime bindings. Actual generation retains schema scope, localization, SectionID, LayoutID where used as a registered binding identity, all registered relationship/owner/discriminator props, editor flags and the unsaved-parent grid guard. Do not simplify away business functionality to make TSX shorter.

For the owner's earlier pasted 12-track layout (Detail 4, Addresses 8), the correct outer widths are `xl={4}` and `xl={8}`. Do not arbitrarily change them to 6+6. A fresh 8-track design with 4+4 yields 6+6.

## 4. Approved structural patterns

- Full-width section: `BsPageColumn span={12}`. Adjacent sections with common starting row: relative widths in one `BsPageColumns layout="grid"`.
- Main outer partial-width column: existing `xl` prop; independent forms and inner controls: existing `span` with `responsive="container"`. Reuse `pairedLabels` and `pairedLabel` where needed by the existing framework.
- Multiple logical rows: group using saved row boundaries. Fully occupied rows wrap naturally; a partial non-final row uses a full-width framework column containing a nested grid, preventing following items from auto-packing into the trailing space. No empty placeholder columns or row-height CSS.
- Equal-width consecutive single-column controls: share a single column; e.g. three controls at ColumnNo=1 and ColSpan=4 in a 12-track section become one `span={4}` stack. A full-width control stack becomes one `span={12}` column.
- Independent vertical stacks: when a tall left section and a stack of right sections share a top-aligned band, infer nested left/right columns. Old layouts using row numbers for separate column stacks may also be grouped when all lane starts and widths are unambiguous. Recursively normalize the width relative to each actual lane.
- Additional child tabs are separate surfaces with independent coordinates and existing active-tab conditions.

Layout planner orders items by saved visual row then column, stable LayoutID tie-breaker; nested stacks use left-to-right lane order and top-to-bottom order within lanes. This is an explicit implementation decision: keyboard/focus order follows the resulting component hierarchy, not an unrelated insertion index. Verify keyboard navigation natively before release. Vertical empty rows are compacted; fixed pixel heights are not preserved. No metadata changes are made by generation.

## 5. Unsupported layouts: fail clearly, not silently

If a placement cannot be expressed using a supported structural pattern, stop generation for that design with `CG_REBUILD_FORM_LAYOUT` and affected Page/section/tab and LayoutIDs. Examples: fractional 12-track ratios, overlap, unrepresentable leading/interior horizontal gaps, staggered starts with no independent top-aligned lane, interlocking rectangles. These need Designer review or an owner-approved new structural pattern. Do not round widths, reorder hidden records into the form, emit generated CSS, add ad hoc framework props, insert fake layout placeholders, or silently distort the intended arrangement. This is not an arbitrary free-positioning solver. Extend the common pattern planner only after a real metadata case is reviewed. Designer metadata stays intact.

Popup content uses the same pattern planner. Existing `BsDialogBox` supports width/backdrop props. Center/Auto height/visible close/Escape-enabled is the current standard. Non-default right positioning, fixed height, hidden close or Escape-disabled presentation previously emulated by generated CSS are now explicitly blocked with an actionable review message rather than silently lost or synthesized. Do not change the Designer's saved settings automatically. Standard dialog footer follows the existing framework; no generated empty-footer CSS. Authored reusable stylesheets (e.g. registered Addresses styles) may still be imported unchanged: these are existing dependency assets, not generated layout CSS. This distinction is essential.

## 6. Implementation map (canonical engine)

| File | Responsibility |
|---|---|
| `Server/CodeGeneration/Metadata/FormLayoutMetadata.cs` | Existing metadata validation and normalized geometry (unchanged) |
| `Server/CodeGeneration/TokenBuilders/GroupedFormLayout.cs` | Generic row/column/stack pattern plan; integer widths; fail-closed unsupported geometry |
| `Server/CodeGeneration/TokenBuilders/DetailFormTokenBuilder.cs` | Render plan using existing components, including related grid placements; shared independent Add/Edit path |
| `Server/CodeGeneration/TokenBuilders/SectionGridTokenBuilder.cs` | Use common form renderer; existing popup props and registered runtime dependencies |
| `Server/Templates/StandardCrud/React/DetailForm.sbn`, `SectionCrudForm.sbn`, `DeclaredSectionCrudForm.sbn` | Form host templates consume component hierarchy token |
| `Server/Templates/StandardCrud/React/SectionList.sbn`, `DeclaredSectionList.sbn` | Standard related dialog host without generated CSS wrapper |
| `Server/CodeGeneration/Engine/ModuleCodeGenerator.cs` | Canonical rendering used by Generation Only / standard project review; no stylesheet emission and guard against style tags, inline styles or generated CSS imports |
| `Server/ChangeManagement/Review/FreshWorkspacePolicy.cs` | Historical CSS identity/path support retained only for ownership-compatible cleanup/review; not a new CSS producer |

Historical compatibility renderers/resources under `Server/Compatibility` and `Server/Templates/RelatedSections` are preserved for legacy workflows and tests. They are not this canonical Generation Only pipeline and are not claimed migrated by FLP-V1. Do not route current designs through them to bypass the contract. Historical reference/test backup CSS is not newly generated output.

## 7. Mandatory future regression gates

1. Run source contract: `python scripts/test-flp-contract.py`.
2. Run actual .NET planner/renderer test: `dotnet run --project tests/CodeGenerator.Generation.Tests -- . --flp-layout`.
3. Run existing native GOW renderer suite: `dotnet run --project tests/CodeGenerator.Generation.Tests -- . --gow-batch2`.
4. Native fresh Designer: create an eight-track Employee page with List/Detail, detail 4 + Addresses 4, save/reopen, verify saved layout widths, generate Included Designs Only. Inspect R05 and SG03, verify 6+6 outer widths, actual field/owner bindings, no `.generated.css`, `<style>` or layout-specific `style` props. Verify independent popup stack, multi-row, nested columns, focus/navigation and responsive behavior. Test both new 8-column and saved 12-column metadata. Verify no original Real Project or BootstrapSource modifications.
5. Verify actual generated target React build, backend build, SQL validation, related CRUD, parent isolation, output compare/publication/rollback. Never disable capability acceptance/write-policy guards merely to make publication green.

Offline oracle and synthetic template tests are not proof of native C# execution, target type-checking or browser runtime. A release cannot be called native accepted until the native gates pass. Current source candidate includes a native test but this environment lacked .NET/SQL; see `FLP_HANDOFF/evidence`.

## 8. Change-control rule

All future developers and agents must read this document before editing layout generation. Any proposal to reintroduce generated CSS, add positioning props, change Designer geometry storage, alter Real Project framework, or use a module-specific layout branch requires explicit owner approval and a documented amendment. Standard supported modules need metadata changes only. Prior GLC acceptance/write-validation/legacy-layout issues remain separate: no acceptance gates were removed by this layout change. No FLP SQL migration is required.
