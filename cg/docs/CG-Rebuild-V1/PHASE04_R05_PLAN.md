# Phase 04 R05 — approved sequential implementation
Scope: regular standard Detail Form only; R09/B08/B09 untouched; B05/B07 HOLD. No target writes or new SQL tables. R05 is preview until runtime acceptance.

| ID | Sequence and source | Adopt | Do not adopt | Target |
|---|---|---|---|---|
| F01 | GenerationMetadataReader + DesignerReadRepository | Existing committed App* snapshot | sys catalog or TSX input | unchanged |
| F02 | legacy FormTsxGenerationModel | geometry, section/control identity records | target contract, baseline identity, planned imports | FormLayoutMetadata.cs |
| F03-F06 | legacy FormTsxResolver; designerLayoutSerializer; DesignerHierarchyWriter | ParentLayoutID traversal, LayoutUnits, SectionColumns, one-based coordinates | forced 8→12 scaling | GenerationMetadataBuilder + FormLayoutMetadata |
| F07 | legacy FormTsxResolver | bounds/overlap and stable identities | legacy target registration | FormLayoutMetadata |
| F08 | AppColumns, R03/R04 | separate placed visible fields from writable candidates | infer SQL/write authorization | GenerationMetadataBuilder, FormSchemaMetadata, ReactTokenBuilder, Model.sbn |
| F09-F14 | legacy StandardFormLayout; AC01 BsPageColumns, BsSectionShell | BS wrappers, scoped page/section tracks, geometry, saved IDs | module-specific bindings, framework rewrite | DetailFormTokenBuilder |
| F15-F16 | legacy alias rules + AC01 component exports | supported controls, dynamic imports | speculative callbacks or option registration | DetailFormTokenBuilder |
| F17 | legacy container queries, Designer autoHeight | responsive stacking, saved spans and intrinsic auto-height | invented pixels/manual heights | DetailFormTokenBuilder |
| F18 | R04 | shared visible schema/field binding, metadata label override | duplicate schema reader | metadata builder |
| F19-F22 | legacy detail-form.tsx.sbn and fresh catalog | one generic template and output path, existing comparison | parallel pipeline or apply | DetailForm.sbn, TemplateCatalog, ModuleCodeGenerator |
| F23 | tracker/deferred register | record unsupported control/toolbar/geometry constraints | fake completion | docs |
| T01-T14 | fixture runner + offline checks | 8/12 grids, inner widths, gaps, spans, movement, invalid geometry, readonly, deterministic output, second module | restore historical DB data | focused test evidence |

Gate: source and offline checks can complete independently; native .NET/Scriban, SQL readback and browser acceptance must be reported separately. R09 is next only after review of R05; do not implement now.

## Execution status
F01–F23: implemented in source for regular standard preview, with the D026/D027 review limitations; no live acceptance. T01–T14: independent fixture/geometry and manual-token/source probes executed; native fixture cases authored but not executed. See verification for exact scope and historical failure.
