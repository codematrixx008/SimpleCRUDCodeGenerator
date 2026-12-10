# Independent TFA-V1 source re-analysis — 2026-12-10

## Baseline and scope
GCF archive CRC PASS; SHA-256 9e9e13bf65b30e59700bc8a694f128f780bc577a5d07b1860b9178e429a1b055; all 343 source and 442 package manifest entries verified, with full coverage and no duplicate paths. HF07 sample CRC PASS; all 25 generated artifact hashes and byte lengths verified. The sample is not generation input. Reviewed actual generation code, all 27 main template contracts, generation-facing metadata, publication, source guide and supplied blueprint. Whole-tree inventory is mechanical; this is a targeted generator audit, not a line-by-line review of all unrelated UI/SQL and historical documents. No source edits before this report.

## Pipeline and invariants
- `Server/CodeGeneration/Api/GenerationController.cs:24–74`: Generate Project and Generate Page verify committed revision; Page endpoint deliberately rejects related designs; Project endpoint is the existing supported path for related sections/popups. Do not expand scope to Page-related or arbitrary Drawer generation.
- `Metadata/GenerationMetadataReader.cs:24,35,79`: serializable committed App metadata capture; project shares catalog/transaction. `GenerationMetadataBuilder.cs:15,40,85–214,215–369,370–555`: validate design/model, section plans, module binding, fields and scalar names. No SQL sys.* or writes.
- `Engine/ModuleCodeGenerator.cs:21–41,59–117,140–202`: shared backend/frontend plus page presentation; registered module route appends navigation; canonical ownership merge; declared variants for SG01/SG03. `TemplateCatalog.cs` has 23 standard B/R IDs plus SG01/SG02/SG03; SG02 reuses R04 FormSchema; two declared variants share IDs. Count 27 physical main files, not 27 unique IDs.
- `Engine/ScribanRenderer.cs:10–34`: string-only globals, strict variables, no relaxed member/index/function access, timeout 5s, loop 2000, recursion 30, 256k template / 2M render limits, AutoIndent false. Extend this renderer, not a second engine.
- `Output/PrivateOutputWriter.cs:26–99`: raw path/inventory validation → existing complete-set `GeneratedSourceFormatter` → final syntax/capacity/hash → private run → atomic manifest rename; HF07 transient Windows retry. Keep unchanged. GCF final formatter already validates syntax before/after and C# token identity. `TypeScriptSourceFormatter` delegates to local Node script; actual Prettier and Roslyn unavailable here.
- `TokenBuilders/GroupedFormLayout.cs:12–118`: preserve row/column recursion and gap/overlap rejection; 12-column runtime scaling from saved 8-column Designer geometry. No layout CSS.

## Revised sequential implementation plan (file-level)
| Phase | Actual files and proposed change | Required regression / risk |
|---|---|---|
| 01 | Formatting/IndentedCodeBuilder.cs; retain CodeIndentation.Rebase for structural blocks; use scoped builder in layout | nested scopes, underflow, line/blank, relative indent, literal preservation |
| 02 | Engine/ScribanRenderer.cs + fixed PartialTemplateRenderer.cs and typed explicit scalar/collection context; module passes renderer to builders | missing IDs, variables, cancellation, escaping, limits, no reflection, no artifact registration |
| 03 | DetailFormTokenBuilder.Build/AppendGrid/RenderSection, GroupedFormLayout unchanged; extract page columns/column/section/child tab/related/unavailable JSX | exact layout and section guards, 8→12 geometry, no CSS; preserve placement byte shape where declared form relies on text replacements |
| 04 | DetailFormTokenBuilder.Control; generic/persisted/radio/review partials; keep component/disabled policy selection in C# | exact-number and readonly/owner lock, escaped labels/options, unknown control rejection |
| 05 | SectionGridTokenBuilder.Component/Form/AddDeclared*; extract form node, declared host entry, operation projection helper; four main section templates already own CRUD skeleton | HF02 context IDs, type owner, declared string substitutions, editor modes, popup bounds, component ownership; no unsupported host changes |
| 06 | ReactTokenBuilder.Build/BuildSharedData and DetailHookTokenBuilder.Build; typed field/projection loops or partials, schema JSON remains serializer-owned | null/default/omission, array patch comparison, RowVersion, stable field order, shared module create/update policies |
| 07 | BackendTokenBuilder.Build and Models/Requests; extract DTO/request property, arrays, validation attrs; keep metadata decisions | JSON serialization attributes, nullable storage/exact number, request validation, allowlist and field order |
| 08 | BackendInputTokenBuilder.Build and RepositoryServiceTokenBuilder.Build/PresenceAwareSql; extract static blocks, retain SQL literals/identifier construction in C# | raw SQL indentation/HF01 escaping, locks/transactions, omission/null, parent/reference/choice/unique/audit and write blockers; do not blindly rebase raw SQL |
| 09 | Review physical template inventory and unchanged TemplateCatalog/ownership; direct edits only when justified | 27 original main paths + 26 unique IDs (23 standard + SG01–03), no partial output IDs |
| 10 | Existing Formatting and Output writer preserved | actual Prettier/Roslyn and manifest determinism; no raw bypass |
| 11 | Server/Templates/TEMPLATE_DEVELOPER_GUIDE.md | concrete editing path, field schemas, trusted fragments and tests |
| 12 | tests/CodeGenerator.CoreGeneration.Tests, scripts/test-*.cjs/mjs; runtime setup and original/new fixtures | native .NET, SQL and browser acceptance separately; no live DB mutation |

## Material conflicts and decisions
1. Previous single-page related testing request cannot be satisfied by expanding endpoint scope: preserve existing contract, exercise SectionList/Popup via Project path.
2. Declared `Form` currently rewrites rendered disabled and persisted record expressions using exact strings (SectionGridTokenBuilder.cs:180–190). Preserve spelling until explicit context refactor can be validated.
3. Native parser/build unavailable; avoid broad speculative changes to SQL and write rules until actual equivalence tests can run.
4. Existing baseline sample is from HF07 and not the GCF renderer; cannot call it a measured GCF before/after regeneration.

## All 27 main template contracts
| Path | Lines | Placeholders (unique) |
|---|---:|---|
| Backend/Controller.sbn | 83 | entity_name, module_key, primary_key_property, server_module_namespace |
| Backend/Models.sbn | 14 | dto_properties, entity_name, server_module_namespace, write_parameters |
| Backend/Repository.sbn | 74 | entity_name, repository_audit_actor_guard, repository_audit_dependency, repository_choice_dependency, repository_delete, repository_parameters, repository_policy_implementation, repository_save_sql, repository_select, repository_select_locked, repository_write_guard, server_module_namespace |
| Backend/RepositoryInterface.sbn | 22 | entity_name, repository_policy_declaration, server_module_namespace |
| Backend/RequestReader.sbn | 65 | entity_key, entity_name, input_array_reader, input_create_defaults, input_create_request, input_exact_reader, input_fields, input_patch_values, input_reader_fields, input_version_argument, patch_input_fields, server_module_namespace |
| Backend/Requests.sbn | 23 | concurrency_parameter, entity_name, patch_parameters, request_properties, server_module_namespace |
| Backend/Service.sbn | 73 | entity_name, server_module_namespace, service_concurrency_check, service_create_policy, service_patch_policy |
| Backend/ServiceInterface.sbn | 10 | entity_name, server_module_namespace |
| Backend/WriteRules.sbn | 37 | entity_name, input_array_rules, input_normalization, input_patch_merge, input_patch_validation_context, input_validate_context, input_validation, input_validation_fields, input_write_values, server_module_namespace |
| React/Api.sbn | 14 | entity_key, entity_name, module_key |
| React/DeclaredSectionCrudForm.sbn | 77 | authored_control_imports, authored_form_controls, declared_css_prefix, declared_form_edit_title, declared_form_imports, declared_form_new_title, declared_owner_error, declared_owner_fields, declared_owner_label, section_form_name |
| React/DeclaredSectionList.sbn | 238 | declared_css_prefix, declared_delete_payload, declared_factory_call, declared_form_import, declared_form_owner, declared_host_entry, declared_host_imports, declared_owner_key, declared_owner_match, declared_service_get, section_component_name, section_context_ids, section_grid_id, section_popup_backdrop, section_popup_width |
| React/DetailForm.sbn | 11 | detail_child_context, detail_form_imports, detail_form_sections, detail_mode_parameter, detail_mode_type, detail_parent_parameter, detail_related_parameter, detail_related_type, entity_constant, entity_key, entity_name |
| React/DetailHook.sbn | 118 | data_entity_key, data_entity_name, entity_constant, entity_key, entity_name, hook_adapter_binding, hook_adapter_import, hook_commit_context, hook_create_projection, hook_create_schema, hook_create_schema_import, hook_field_projection, hook_header_value, hook_initial_declaration, hook_merge_projection, hook_model_import, hook_patch_projection, hook_patch_projection_type, hook_patch_request, hook_revision_guard, hook_revision_result, hook_sections, module_title_json, page_ids_path, page_label_key_json, primary_key_wire |
| React/DetailPage.sbn | 70 | data_entity_name, detail_adapter_import, detail_adapter_prop, detail_create_constant, detail_create_form_prop, detail_create_render, detail_record_source, detail_saved_parent_prop, entity_key, entity_name, primary_key_wire |
| React/FormSchema.sbn | 12 | data_entity_name, entity_constant, schema_adapter_export, schema_adapter_imports, schema_create_fields_export, schema_fields, schema_validation_import, schema_validation_overrides, schema_validation_source |
| React/Ids.sbn | 5 | detail_tab_id, entity_constant, entity_key, list_tab_id, parent_tab_id |
| React/ListHook.sbn | 54 | data_entity_key, data_entity_name, deleted_message_json, entity_constant, entity_key, entity_name, list_add_command, list_start_add, page_ids_path, partial_delete_message_json |
| React/ListPage.sbn | 29 | entity_constant, entity_key, entity_name, grid_key, list_add_prop, page_ids_path, page_title_json |
| React/Model.sbn | 17 | create_write_form_type, entity_fields, entity_name, form_fields, initial_values, patch_concurrency, patch_write_form_type |
| React/Module.sbn | 57 | additional_detail_tabs, entity_constant, entity_key, entity_name, grid_key, grid_search_columns, module_title_json, nav_action_import, nav_allows_create, nav_framework_path, nav_ids_path, nav_key, nav_list_actions, nav_package_path, nav_pages_path, nav_records_loader, nav_requires_record, page_label_key_json, page_title_json |
| React/Provider.sbn | 13 | entity_name |
| React/Queries.sbn | 67 | entity_key, entity_name, query_grid_declaration, query_grid_import, query_grid_tags |
| React/Route.sbn | 15 | data_entity_key, data_entity_name, entity_key |
| React/SectionCrudForm.sbn | 136 | detail_form_imports, detail_form_sections, entity_constant, entity_key, entity_name, hook_adapter_import, primary_key_wire, section_adapter_prop, section_create_schema_import, section_default_import, section_form_name, section_initial_values, section_mode_writable, section_patch_request, section_projection_import, section_read_fields, section_revision_guard, section_validation_fields, section_writable_fields, section_write_helpers |
| React/SectionList.sbn | 139 | entity_key, entity_name, primary_key_wire, section_component_name, section_context_ids, section_context_only, section_form_import, section_form_node, section_grid_id, section_popup_backdrop, section_popup_width |
| React/Service.sbn | 4 | entity_key, entity_name |

## Original sample evidence
The supplied sample has 16 TS/TSX and 9 C# artifacts (25 total). It is a historical generated output, not a snapshot suitable for regeneration. Long JSX attributes and compressed section host handlers are clear targets; original layout/semantics must be preserved.

## Runtime prerequisites
Actual csproj net8.0, Scriban 7.5.1, Roslyn 4.11.0; Node and npm lockfile including local Prettier/TypeScript dev dependencies; isolated SQL Server compatible committed metadata, API port 5002 and Vite port 5174; browser. SDK and SQL download endpoints DNS fail on three attempts; npm ci timed out three times (bounded attempts). Chromium and Node installed. See logs.


# Independent continuation audit (R2)
Recomputed CRC and manifests from immutable GCF and TFA candidate bytes before changes. Prior full generation-path audit remains in original report. Re-read actual candidate builders, renderer, indentation helper, native fixture assertions and blueprint sections 05–08. No DB changes. R2 continues from verified TFA candidate rather than discarding it.
- TFA05 SectionGridTokenBuilder: existing main templates already own markup and section host; extract declared form imports? Leave precise authored-control substitutions intact, because changing that contract without native tests is unsafe. Extract section revision guard using same wire name and literal error.
- TFA06 ReactTokenBuilder schema_adapter_export (numeric/boolean flags and ordered field bindings), DetailHookTokenBuilder hook_sections (ordered JSON names and schema export): move actual TS source into partials with typed booleans/collections. Preserve exact output including separators and optional newline. Schema JSON serialization remains C#.
- TFA08 RepositoryServiceTokenBuilder reference/parent/unique validation: keep SQL creation/quoting and predicate metadata in builder, move repeated C# declaration, branch and error into common partial; choice transaction as loop; policy method wrapper into partial only if safe. BackendInputTokenBuilder JSE validator: expand compressed structural try/catch into C# partial, preserve exception behavior.
- TFA09–12: preserve 27 mains, catalog, formatter, metadata, SQL and publication hashes; rerun available offline suites and native setup attempts. Add native fixture assertions for extracted partials. No runtime acceptance if .NET/npm unavailable.
Risks: raw C# SQL literal indentation and JSX/TS literal escaping, optional empty collection whitespace, exact fixture strings and Scriban control flow. Preserve raw SQL bytes, validate registered names, no arbitrary template loader. Native compile/render remains release gate.
