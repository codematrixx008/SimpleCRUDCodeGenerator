# TFA-V1 implementation report — source candidate, not accepted

Independent generation-path audit preceded edits. All 12 phases addressed sequentially at source/report level; incomplete extraction and runtime verification remain explicit.

| Phase | Source work | Status / residual |
|---|---|---|
| 01 | IndentedCodeBuilder, used in detail layout and DTO/request assembly | Implemented, native test pending |
| 02 | Registered 23 partials, explicit typed scalar/collection context, original Scriban renderer overload and local caching | Implemented candidate; native render, failure/limit testing pending |
| 03 | PageColumns, PageColumn, SectionForm, ChildTab, RelatedSection | Extracted; geometry algorithm unchanged; native layout regression pending |
| 04 | Generic field, persisted display, radio option/group, review partials | Extracted; owner/disabled policy retained; native TSX comparison pending |
| 05 | Related host form node, declared host entry, section write helpers | Substantial extraction; four original main templates unchanged; remaining dense existing section source and declared text substitutions not refactored |
| 06 | ModelField loop, HookProjection loop | Partial: schema JSON still serialized; existing adapter and initial-value expressions retained; not every hook/schema block migrated |
| 07 | DTO, request attributes and patch-parameter partials | Extracted; write-parameter list expression retained; native C#/serialization checks pending |
| 08 | Presence-aware SQL statement assembly, phone normalization, exact and array readers/rules; field validation indentation | Partial: remaining repository/service/validation generation expressions and dense validation blocks retained for semantic safety; exact SQL equivalence unverified |
| 09 | Reviewed all 27 main files and retained them byte-identical, catalog unchanged | Static inventory verified; native generated artifact ownership pending |
| 10 | GCF formatter and HF07 publication unchanged | Boundary preserved byte-identically; actual execution blocked |
| 11 | Developer guide, illustrative examples, exact local gate instructions | Delivered |
| 12 | Five baseline/candidate offline suites, extra static contract test, native test additions, packaging checks | Offline PASS; native and live application tests blocked |

## Decisions and residual risks

- No new database contract, SQL script, Real Project edits, Drawer or unsupported Component renderer. All database, metadata, formatting and output publication source files are protected unchanged (new builder and renderer excepted).
- Main template ID and output path changes were not needed. Partials are implementation files only. Existing declared forms depend on precise text substitutions; preserve them until native equivalence can be verified. The request-local partial cache does not introduce a second engine. It caches text, not parsed template instances; potential overhead requires measuring actual project-wide generation.
- Explicit typed scalar and collection contexts are used rather than one strongly typed C# record per partial. Remaining metadata expressions, validated identifier and literal construction, and some compressed blocks were left in C# deliberately. Full extraction/formatting of every fragment is not claimed.
- Public methods on two implementation-only builders become internal because the renderer is internal; all in-repository callers updated. No application API changes. External references, if any, must be checked by native build.
- Existing fixture assertion for presence-aware insert was whitespace-sensitive (already stale against GCF); now matches the same ID and columns.Add across whitespace. No business assertion removed.
- Source changes not native compiled. Native Scriban variable/loop behavior, C# syntax and generated semantics are not verified; this is not a stable final release.


## R2 continuation — supersedes partial counts above
TFA05: SectionRevisionGuard moved to editable TS partial; declared-form substitutions retained. TFA06: SchemaAdapters and HookSectionBindings moved to typed collection/boolean partials; initial-value and smaller expression construction retained. TFA08: RepositoryReferenceCheck handles parent/reference/unique checks without rebasing raw SQL literals; RepositoryChoiceChecks emits transaction and ordered validations; RepositoryReferenceMethod emits wrapper; JsonObjectValidation expands dense JSON try/catch into readable C#. The existing SQL construction, conditions and argument order remain unchanged at source level. Seven new partials (30 total); all main templates remain unchanged. No change to DB, Real Project, metadata contracts or final formatting/publication. Full template-first migration and native semantic equivalence remain pending; not final stable.
