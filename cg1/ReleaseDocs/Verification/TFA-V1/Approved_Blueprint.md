# SmartOffice CG-V2 — TFA-V1: Template-First Architecture

**Consolidated implementation blueprint and continuation handoff | 10 December 2026**

Status: proposed TFA-01–TFA-12 plan, preserved for the next development chat. The owner approved GCF-V1 implementation and asked to save this subsequent TFA plan and re-analyze the actual code before implementation. No TFA source modifications have been made in this handoff. The next chat must reconcile the proposal with the actual source before coding; the continuation prompt authorizes implementation within the reconciled scope, not unrelated features.

## 1. Authoritative inputs and baseline

All paths below are ChatGPT Library paths under `/SmartOfficeFromUI/CG-V2/`.

| File | Role |
|---|---|
| `SmartOffice_CG_V2_GCF_V1_Source_Candidate_20261210.zip` | Authoritative cumulative development source, including HF01–HF07 and GCF-V1; only this is the starting source |
| `SmartOffice_CG_V2_GCF_V1_Integrity_20261210.json` | Previous integrity and test evidence |
| `SmartOffice_CG_V2_GCF_V1_Affected_Files_20261210.zip` | Overlay from HF07 to GCF-V1, reference only; do not overlay again onto GCF-V1 |
| `SmartOffice_HF07_Generated_Sample_20261210.zip` | Exact copy of owner's `client.zip`, before GCF formatting; generated output reference, not application source |
| `SmartOffice_TFA_V1_Implementation_Blueprint_20261210.md` | This plan |
| `SmartOffice_TFA_V1_New_Chat_Prompt_20261210.md` | Ready-to-use continuation prompt |

Cumulative archive: 881,980 bytes; 443 entries; SHA-256 `9e9e13bf65b30e59700bc8a694f128f780bc577a5d07b1860b9178e429a1b055`. CRC, all 343 source and 442 package manifest hashes reverified in this handoff. Verify again after retrieval. Source root within archive: `SmartOffice-CodeGenerator-V2/`. Read root `START_HERE.md`, `RUN_GUIDE.md`, source `AGENTS.md`, `README.md`, and `ReleaseDocs/CONTINUATION_GUIDE.md`, `GCF_V1_FORMATTING.md`, testing/database guides, known issues and HF01–HF07 reports. Historical instructions do not supersede latest release.

Original V1 remains immutable reference only; do not migrate everything or restore removed designs. If framework contracts need verification, retrieve the V1 reference `/SmartOfficeFromUI/MPM-V1/SmartOffice_MPM_V1_Latest_Complete_Source_Handoff_20261209.zip` and inspect its BootstrapSource; it is not necessarily the owner's latest live Real Project. Do not modify that source or the actual Real Project.

## 2. Owner requirement and golden rules

The owner needs generator templates to look like actual editable C#, TS or TSX code. Build readable intermediate source using correct indentation at the point of construction; run automatic formatting afterward for finishing, not to hide poor source generation. Preserve the hybrid Scriban + StringBuilder approach. No new template language, report-generator framework or second engine.

- GR01: Main and reusable partial templates contain readable source structure.
- GR02: Token builders prepare metadata-derived values, conditions and collections; retain small dynamic expressions and safe literal/identifier serialization where appropriate.
- GR03: Extract substantial embedded JSX/C# blocks where doing so improves maintainability; avoid excessive tiny partials.
- GR04: Use reusable source partials where structures repeat.
- GR05: Indentation is correct before the final formatter, including multiline fragments.
- GR06: Prettier/Roslyn finish and validate; do not silently repair invalid source or publish raw fallback.
- GR07: New modules using supported capabilities require metadata changes only, not generator source edits.
- GR08: Original Real Project is read-only reference.
- GR09: Preserve generated business logic, SQL, metadata values, artifact paths and ownership.
- GR10: Retain one canonical generation pipeline for single Page and project-wide generation.

## 3. Mandatory pre-implementation re-analysis (TFA-00 gate)

Before editing any file, independently inspect the actual extracted source; do not rely on this plan's illustrative examples, past assistant claims or filenames alone. Confirm the actual 27 main templates (9 Backend, 18 React), token contracts and all call sites, `ScribanRenderer` settings, metadata reader/model, module/shared artifact assembly, related sections/popup handling, current `CodeIndentation` and formatter flow, output writer and reader, project files, packaging/copy rules, tests and fixture availability. Trace committed metadata -> tokens -> render -> assembly -> format -> syntax checks -> hashing -> manifest publication. Locate exact paths, symbols and line ranges in the retrieved version.

Inventory large embedded source fragments by language and usage. Classify them as main-template, reusable partial, typed loop/conditional, or small code/literal expression to retain in C#. Document each proposed extraction with input contract, escaping, caller, output path, indentation ownership, preservation tests and dependency impact. Verify what can already be reused. Review template loading/allowlist and CSProj publish rules before adding partials. Check strict Scriban variable resolution, member naming, size/iteration limits and cancellation; use actual supported APIs rather than assumed ones. The examples below are proposed patterns, not proven compilable patches.

Compare findings to this blueprint. Produce a concise file-level revised plan and note any mismatch, risk or blocker before implementation. Resolve routine implementation choices within approved objectives without additional unnecessary frameworks. If a material semantic/DB/Real Project change is necessary, keep it out of scope and flag it; do not silently widen scope. Continue sequentially into TFA-01–12 for the authorized refactoring after the re-analysis. Preserve baseline, record source diff and validate each stage.

## 4. Current verified GCF-V1 state

The archive's GCF guide states: shared `PrivateOutputWriter.WriteAsync` validates inventory, calls `GeneratedSourceFormatter` on complete artifacts after assembly, validates final capacity/syntax, hashes and writes formatted bytes; HF07 final-manifest publication remains. `CodeIndentation.Rebase` supports structural multiline fragments; schema JSON is indented. Scriban AutoIndent is false to avoid double indentation. C# uses existing Roslyn 4.11 syntax and token preservation; TS/TSX uses local Node worker with existing locked Prettier and TypeScript, no shell and bounded execution. No raw fallback. Actual formatter/native acceptance is still pending.

GCF-V1 changed 27 existing source-tree files, added 6, deleted none; 310 unchanged. Previous five offline suites returned success. Original sample 16 TS/TSX syntax parses passed (not regenerated). Native .NET build unavailable; actual Prettier test could not run because local packages unavailable and registry DNS EAI_AGAIN/retry timeout. Do not convert these into runtime PASS claims. Inspect logs in `ReleaseDocs/Verification/GCF-V1/`.

## 5. Target responsibilities and file organization

Metadata reader reads DB; generation model validates context; token builders select and prepare values/collections; main templates describe file skeleton; partials describe reusable source fragments; indentation builder handles intermediate assembly; renderer handles Scriban only; final formatter validates/finishes; writer publishes final bytes and manifest. No business/DB queries inside template renderer.

Proposed new paths (relative to source root, verify exact names before adding):

```text
Server/CodeGeneration/
  Engine/
    ScribanRenderer.cs                 (extend existing)
    PartialTemplateRenderer.cs         (proposed; reuse canonical renderer)
    PartialTemplateCatalog.cs          (proposed fixed paths)
  TokenBuilders/                       (refactor existing)
  Formatting/
    CodeIndentation.cs                 (retain/reuse)
    IndentedCodeBuilder.cs             (new)
    GeneratedSourceFormatter.cs        (retain)
    CSharpSourceFormatter.cs           (retain)
    TypeScriptSourceFormatter.cs       (retain)
  Output/                              (preserve shared publication)
Server/Templates/StandardCrud/
  Backend/                             (9 main templates)
  React/                               (18 main templates)
  Partials/
    Backend/
    React/Layouts/
    React/Controls/
    React/Sections/
    React/Hooks/
Server/Templates/TEMPLATE_DEVELOPER_GUIDE.md
```

File inventory is proposed, not a rigid mandate for unnecessary files or abstractions. Keep existing TemplateIDs and main names. Partials are implementation fragments, not independent artifacts, design IDs or ownership units.

## 6. Sequential implementation plan

### TFA-01 — Common IndentedCodeBuilder

Create a small reusable stateful builder over StringBuilder with `AppendLine`, `Append`, `AppendBlock`, `Indent`, `Unindent`, `IndentScope`, `BlankLine`, `ToString`. Use 2-space TS/TSX and 4-space C# indentation. Reuse `CodeIndentation.Rebase` for known structural blocks, preserve relative indentation, newline policy and meaningful whitespace. Define behavior for empty lines, underflow, nested scopes, mid-line append, multiple lines and disposal. Never blindly rebase multiline SQL/raw strings, template literals or meaningful JSX text. Test nested scope, indent restore on exception and deterministic output. Convert repetitive manual-space patterns where useful, not every StringBuilder indiscriminately.

```csharp
var code = new IndentedCodeBuilder(indentSize: 4);
code.AppendLine("public void Save()");
code.AppendLine("{");
using (code.IndentScope())
{
    code.AppendLine("Validate();");
    code.AppendLine("SaveRecord();");
}
code.AppendLine("}");
```

### TFA-02 — Canonical partial template support

Extend existing renderer from string-only tokens to typed contexts/collections where useful, retaining compatibility with main string-token callers. Expose explicit safe fields and trusted code fragments; avoid arbitrary object reflection and injection. Use registered partial IDs and fixed paths, no user path traversal. Same strict variable checks and bounds as main renderer; missing template/variable, cancellation, recursive expansion and output limits must be tested. Reuse Scriban, no parallel rendering engine. Add partials to build/publish/package inventory; check read-only template roots. Use a common fragment placement convention so template indentation and builder indentation do not double apply. Verify with minimal actual render fixture before broader migration.

### TFA-03 — React layout fragments

Refactor `DetailFormTokenBuilder.cs` first. Proposed partials: `PageColumns.sbn`, `PageColumn.sbn`, `SectionForm.sbn`, `ChildTabContent.sbn`, `RelatedSection.sbn`, `UnavailableOwnerSection.sbn`. Preserve geometry from `GroupedFormLayout.cs`: Designer 8 columns allowed spans 2/4/6/8 -> runtime 12 columns spans 3/6/9/12; no new generated layout CSS. Maintain tab/section order and IDs, visible/hidden rules, row/col placement, class names, collapsible/keepMounted/defaultOpen settings and save-owner guards. Both Main Detail and independent related forms must use consistent source placement.

Illustrative editable fragment (actual tokens/escaping to be verified):

```tsx
<BsSectionForm
  title={t({{ title_literal }}, {{ title_literal }})}
  sectionId={ {{ section_id_literal }} }
  appSectionId={ {{ app_section_id }} }
  collapsible={ {{ collapsible }} }
  defaultOpen={ {{ default_open }} }
  keepMounted
  bodyClassName="app-section-fields"
>
{{ controls }}
</BsSectionForm>
```

### TFA-04 — React control fragments

Separate metadata-driven control selection from JSX rendering in `DetailFormTokenBuilder.Control()` or actual equivalents. Generic `FieldControl.sbn` for matching structures; special partials only for radio groups, persisted readonly display, unsupported review placeholder and other truly distinct shapes. Audit existing framework component names and props for TextBox, TextArea, Checkbox, Dropdown, Number, Exact Number, Date, Time, DateTime, Combobox, Rich Text, Entity Lookup, Radio Button. Preserve readonly/disabled rules, parent locking, permissions, values, translation keys and validation semantics. Unsupported controls remain explicit review/validation cases; do not invent supported components. Literal values must be correctly encoded rather than interpolated as executable source.

### TFA-05 — Existing related Sections and Popups

Refactor `SectionGridTokenBuilder.cs`, related placement in `DetailFormTokenBuilder.cs`, and `SectionList.sbn`, `DeclaredSectionList.sbn`, `SectionCrudForm.sbn`, `DeclaredSectionCrudForm.sbn`. Extract large reusable fragments, preserve existing parent context mapping, permissions, GridIDs, add/edit/delete, popup/inline/inline-outside presentation and unavailable-owner behavior. Protect HF02 context binding mapping. Preserve component alias/import identity, host dependencies, ownership and saved-owner gating; don't regenerate static runtime host files. This is refactoring only: arbitrary Component generation discussion on hold, Drawer excluded.

### TFA-06 — React model/schema/hooks

Refactor `ReactTokenBuilder.cs`, `DetailHookTokenBuilder.cs` and applicable `Model.sbn`, `FormSchema.sbn`, `DetailHook.sbn`, `ListHook.sbn` as needed. Move repetitive field declarations/projections, initialization, request properties, section bindings into typed Scriban loops/partials where clearer. Keep schema data serialization and escaping; multiline structured objects. Preserve nullability, omission semantics, create allowlist, patch change detection, RowVersion, names, ordering and type definitions. Example proposed FieldProjection partial: `{{ for field in fields }} ... {{ end }}` using validated wire names; actual syntax checked in Scriban and TS parser.

### TFA-07 — Backend DTO/request fragments

Refactor `BackendTokenBuilder.cs` and relevant `Models.sbn`, `Requests.sbn`. Proposed partials: DtoProperty, RequestProperty, WriteParameter, PatchParameter, StaticArrayProperty (only where justified by actual code). Preserve JsonPropertyName, JsonNumberHandling, exact-number storage, nullable type and initializer, Required/EmailAddress/StringLength/RegularExpression attributes and existing validation applicability. Builder determines semantics; templates express C# syntax. Avoid changing serialization behavior, property ordering or public API contracts.

### TFA-08 — Backend repository/service/write rules

Inspect `BackendInputTokenBuilder.cs`, `RepositoryServiceTokenBuilder.cs`, `Repository.sbn`, `Service.sbn`, `WriteRules.sbn`, `RequestReader.sbn`. Extract substantial reusable methods/statement blocks into partials; keep small SQL identifiers, safe parameter lists and expressions in C# where clearer. Preserve HF01 string escaping, parameterized SQL, create/update allowlists, partial-update and omitted/explicit-null distinctions, SQL defaults, RowVersion, write blockers, parent validation, exact numbers and transaction behavior. Compare SQL literal contents and generated behavior before/after; no metadata policy relaxation. The previous `EmptyValue:null` first-chance exceptions and generated write blockers are separate issues, not refactoring scope.

### TFA-09 — Review all 27 main templates

Backend (9): Controller, Models, Requests, RepositoryInterface, Repository, ServiceInterface, Service, WriteRules, RequestReader. React (18): Ids, Module, Model, FormSchema, DetailForm, ListPage, DetailPage, ListHook, DetailHook, Api, Provider, Queries, Route, Service, SectionList, SectionCrudForm, DeclaredSectionList, DeclaredSectionCrudForm. All names end in `.sbn`. Review each actual file, only change when justified. Keep file skeleton readable, all canonical registrations/IDs and artifact paths stable. Verify shared module concatenation and multi-page ownership. Partials must never appear as generated source artifacts.

### TFA-10 — Final formatter integration

Preserve one common complete-artifact formatting boundary after shared assembly and before final hash/manifest. Sequence: metadata -> validated typed context -> render partials -> main templates -> assemble readable intermediate source -> syntax validation -> existing Prettier/Roslyn -> syntax/semantic preservation checks -> hash/manifest -> publish. No formatter bypass for production. Intermediate source can be inspected via internal test/debug fixture, not a new runtime feature. Retain HF07 manifest-last completion marker, prior completed output recovery and bounded retry behavior; do not reintroduce whole directory rename. Retain 2 spaces/100 preferred width in TS, 4 spaces/120 preferred width C#, LF/final newline, existing quote/semicolon/brace policy. Width is guidance; preserve meaningful literals. No new dependency without clear necessity.

### TFA-11 — Template developer experience

Create `Server/Templates/TEMPLATE_DEVELOPER_GUIDE.md` covering all main/partial templates: purpose, caller, inputs and types, literal vs trusted fragment rules, output location, indentation convention, examples, editing workflow and testing. Document optional language associations for `.sbn` in VS Code without modifying user machine. Show exactly where to edit section heading, layout/control props, popup form, related grid, controller/repository/model and where metadata decisions belong. Include before/after intermediate and final output from real fixtures if executable; label static examples as illustrative. Template editing should not require C# escaping for ordinary JSX/code structure changes.

### TFA-12 — Regression and acceptance

Set up runtime prerequisites (.NET SDK matching csproj, Node/npm lockfile dependencies, SQL Server and browser where feasible). Verify actual tool availability, retry failing setup up to two times, record failure evidence; do not fake tests or claim runtime success. For runtime-specific tests stop that test path if environment cannot be made operational; continue safe static/source checks and report pending tests. Use real app generation where possible, not mocks as acceptance. First verify GCF baseline (including actual formatter if possible), then execute tests after each extraction. Capture baseline outputs from actual existing fixtures before refactor; compare normalized syntax/AST, exact SQL/literal/token values, identifiers/ownership/paths, not just line counts. C# parse before/after, TypeScript/TSX parse before/after; syntax is not host typecheck. Test intermediate indentation before final formatter, final formatting, deterministic hashes for identical input, invalid input/partial failure, prior successful output recovery, manifest bytes/hash equality and no unsupported source publication. Run all existing offline suites and native core-generation tests, native app build and browser generation. Test Department, Country, State/City, Employee, Phone/Address SectionList, independent Add/Edit popup, multi-page same CRUD module and project-wide generation using valid fixtures or isolated test DB. Do not recreate the owner's deleted designs or alter live DB. Host compilation/CRUD compatibility is separate from syntax tests; explicitly identify what is actually tested.

## 7. Decision register (D01–D14)

These are the proposed decisions from the preceding detailed plan, carried forward as the intended scope in the continuation prompt; not a claim of prior individual checkbox approval.

| ID | Decision |
|---|---|
| D01 | Template-first architecture |
| D02 | Existing Scriban engine retained |
| D03 | Common IndentedCodeBuilder |
| D04 | Reusable partial templates |
| D05 | Typed template context support |
| D06 | Extract substantial source blocks from token builders |
| D07 | Preserve 27 main templates and TemplateIDs |
| D08 | Retain Prettier/Roslyn final formatter |
| D09 | Intermediate source readable, properly indented and syntax-valid |
| D10 | One canonical pipeline |
| D11 | No DB or Real Project changes |
| D12 | Preserve existing functionality and HF01–HF07 |
| D13 | Template developer guide |
| D14 | Sequential implementation and regression checks |

## 8. Constraints / out-of-scope

CG-V2 only. No database migrations, automatic resets, menu/UI redesign, host registration/external publishing, new unsupported Component/Drawer capabilities or V1 backport. Preserve AppTables, AppColumns and properties, ToolbarActions, existing databases, drafts, business data and local configuration. Do not rerun HF03–HF05 deletion scripts as part of TFA. HF01–HF07 and GCF protection remain mandatory. Any new source needing special business logic means revisit metadata contract, not module-specific generation conditionals. Original Real Project is not modified. Current user installation: `D:\GitProjects\SimpleCRUDCodeGenerator\cg1\CodeGenerator` with `Server`, `scripts`, `package.json` at root. Do not assume live local files match archive; state baseline and overlay prerequisites.

## 9. Deliverables and handoff contract

- TFA affected-files ZIP, relative paths rooted at local source root, added/modified/deleted inventory, explicit obsolete files if any; preserve unrelated files and local settings.
- Clean cumulative source ZIP (next baseline only after clearly reported status), root/source paths explicit, release docs and manifest; no node_modules, bin/obj, credentials, temp or duplicate historical snapshots.
- Template Developer Guide; file-level pre-analysis and phase implementation reports; actual before/after intermediate and final fixtures; test report distinguishing executed, failed, blocked, pending; integrity JSON and CRC/SHA-256 verification of both manifests.
- Exact local overlay or new-folder instructions, Node/npm and .NET commands verified against actual source, configuration prerequisites, no SQL if unnecessary. Existing compatible DB must be preserved. Upload latest artifacts to Library `/SmartOfficeFromUI/CG-V2/` and verify successful paths. Do not overwrite prior baseline. Provide concise Hindi/Hinglish final with links, blockers and next steps.

## 10. Completion gate

TFA source-level completion is not runtime acceptance. Mark each phase with evidence. No claim of fully tested completion until actual formatting, native build and relevant generation checks run successfully. If blocked, deliver source candidate with explicit remaining work. Primary acceptance: intermediate source is readable without final formatter, templates are directly editable and semantics unchanged, generated files are formatted on Generate, identical to Explorer bytes and manifest, with no manual Format Document required.
