# TFA-V1 — Template Developer Guide (candidate)

## Architecture and conventions

`ModuleCodeGenerator` prepares validated metadata, then one request-local `PartialTemplateRenderer` calls the existing strict `ScribanRenderer`. Main templates continue to accept legacy string tokens. Partials use explicit named scalar (`string`, `int`, `bool`) values, `ScriptObject` and `ScriptArray` collections; this is a typed-value boundary, not generated strongly typed records for every template. No arbitrary object reflection, unrestricted include loader, user-supplied template path or artifact registration. Registered partials live under `Server/Templates/StandardCrud/Partials`. Main template identity and output paths remain in `TemplateCatalog.cs` and the existing declared-section branches. The csproj copies `Templates/**/*.sbn` into build/publish output.

Use two spaces for TS/TSX and four for C#. `IndentedCodeBuilder.Append`, `AppendLine`, `BlankLine`, `Indent`, `Unindent`, `IndentScope` and `AppendBlock` construct structural source. `AppendBlock` requires line start and rebases only trusted structural blocks; `AppendVerbatim` is for literal content. Scope disposal is LIFO; use `using` (underflow throws). The partial render returns LF source without trailing newline; caller owns separator, placement and rebasing. AutoIndent is off. Serialize metadata literals with `JsonSerializer.Serialize`, not string concatenation of raw input into executable code. Identifiers and component choices must come from validated generation contracts. Trusted code fragments are preconstructed by generators, not arbitrary user text. Do not reparse rendered values as Scriban. Avoid rebasing SQL raw strings, JS template literals and meaningful JSX text. Conditions/collections should express metadata facts, not duplicate business policies in templates.

### Where to edit
- Layout, headings and section labels: React/Layouts partials, `DetailFormTokenBuilder` for geometry/selection. `GroupedFormLayout` remains authoritative for saved 8-column canvas to runtime 12-column layout.
- Control markup: React/Controls partials; component and disabled/readonly/owner decisions stay in the builder.
- Related grid, popup and inline forms: four React section main templates and React/Sections partials. Do not change HF02 context binding or host ownership.
- Fields, model and hook projections: React/Model, React/Hooks; serialized schema remains in ReactTokenBuilder.
- DTO, request, exact-number, normalization, repository: Backend partials and corresponding main templates. Keep SQL identifiers, parameters, write permissions, literal escaping and RowVersion policy in C#.
- Final formatter is still GCF, after artifact assembly and before hash/publication. Never bypass it. No direct modification to Real Project.

## Main templates — contract inventory

| Main path | Inputs (existing tokens, strings) |
|---|---|
| `Backend/Controller.sbn` | entity_name, module_key, primary_key_property, server_module_namespace |
| `Backend/Models.sbn` | dto_properties, entity_name, server_module_namespace, write_parameters |
| `Backend/Repository.sbn` | entity_name, repository_audit_actor_guard, repository_audit_dependency, repository_choice_dependency, repository_delete, repository_parameters, repository_policy_implementation, repository_save_sql, repository_select, repository_select_locked, repository_write_guard, server_module_namespace |
| `Backend/RepositoryInterface.sbn` | entity_name, repository_policy_declaration, server_module_namespace |
| `Backend/RequestReader.sbn` | entity_key, entity_name, input_array_reader, input_create_defaults, input_create_request, input_exact_reader, input_fields, input_patch_values, input_reader_fields, input_version_argument, patch_input_fields, server_module_namespace |
| `Backend/Requests.sbn` | concurrency_parameter, entity_name, patch_parameters, request_properties, server_module_namespace |
| `Backend/Service.sbn` | entity_name, server_module_namespace, service_concurrency_check, service_create_policy, service_patch_policy |
| `Backend/ServiceInterface.sbn` | entity_name, server_module_namespace |
| `Backend/WriteRules.sbn` | entity_name, input_array_rules, input_normalization, input_patch_merge, input_patch_validation_context, input_validate_context, input_validation, input_validation_fields, input_write_values, server_module_namespace |
| `React/Api.sbn` | entity_key, entity_name, module_key |
| `React/DeclaredSectionCrudForm.sbn` | authored_control_imports, authored_form_controls, declared_css_prefix, declared_form_edit_title, declared_form_imports, declared_form_new_title, declared_owner_error, declared_owner_fields, declared_owner_label, section_form_name |
| `React/DeclaredSectionList.sbn` | declared_css_prefix, declared_delete_payload, declared_factory_call, declared_form_import, declared_form_owner, declared_host_entry, declared_host_imports, declared_owner_key, declared_owner_match, declared_service_get, section_component_name, section_context_ids, section_grid_id, section_popup_backdrop, section_popup_width |
| `React/DetailForm.sbn` | detail_child_context, detail_form_imports, detail_form_sections, detail_mode_parameter, detail_mode_type, detail_parent_parameter, detail_related_parameter, detail_related_type, entity_constant, entity_key, entity_name |
| `React/DetailHook.sbn` | data_entity_key, data_entity_name, entity_constant, entity_key, entity_name, hook_adapter_binding, hook_adapter_import, hook_commit_context, hook_create_projection, hook_create_schema, hook_create_schema_import, hook_field_projection, hook_header_value, hook_initial_declaration, hook_merge_projection, hook_model_import, hook_patch_projection, hook_patch_projection_type, hook_patch_request, hook_revision_guard, hook_revision_result, hook_sections, module_title_json, page_ids_path, page_label_key_json, primary_key_wire |
| `React/DetailPage.sbn` | data_entity_name, detail_adapter_import, detail_adapter_prop, detail_create_constant, detail_create_form_prop, detail_create_render, detail_record_source, detail_saved_parent_prop, entity_key, entity_name, primary_key_wire |
| `React/FormSchema.sbn` | data_entity_name, entity_constant, schema_adapter_export, schema_adapter_imports, schema_create_fields_export, schema_fields, schema_validation_import, schema_validation_overrides, schema_validation_source |
| `React/Ids.sbn` | detail_tab_id, entity_constant, entity_key, list_tab_id, parent_tab_id |
| `React/ListHook.sbn` | data_entity_key, data_entity_name, deleted_message_json, entity_constant, entity_key, entity_name, list_add_command, list_start_add, page_ids_path, partial_delete_message_json |
| `React/ListPage.sbn` | entity_constant, entity_key, entity_name, grid_key, list_add_prop, page_ids_path, page_title_json |
| `React/Model.sbn` | create_write_form_type, entity_fields, entity_name, form_fields, initial_values, patch_concurrency, patch_write_form_type |
| `React/Module.sbn` | additional_detail_tabs, entity_constant, entity_key, entity_name, grid_key, grid_search_columns, module_title_json, nav_action_import, nav_allows_create, nav_framework_path, nav_ids_path, nav_key, nav_list_actions, nav_package_path, nav_pages_path, nav_records_loader, nav_requires_record, page_label_key_json, page_title_json |
| `React/Provider.sbn` | entity_name |
| `React/Queries.sbn` | entity_key, entity_name, query_grid_declaration, query_grid_import, query_grid_tags |
| `React/Route.sbn` | data_entity_key, data_entity_name, entity_key |
| `React/SectionCrudForm.sbn` | detail_form_imports, detail_form_sections, entity_constant, entity_key, entity_name, hook_adapter_import, primary_key_wire, section_adapter_prop, section_create_schema_import, section_default_import, section_form_name, section_initial_values, section_mode_writable, section_patch_request, section_projection_import, section_read_fields, section_revision_guard, section_validation_fields, section_writable_fields, section_write_helpers |
| `React/SectionList.sbn` | entity_key, entity_name, primary_key_wire, section_component_name, section_context_ids, section_context_only, section_form_import, section_form_node, section_grid_id, section_popup_backdrop, section_popup_width |
| `React/Service.sbn` | entity_key, entity_name |

Main output path mappings are authoritative in `Server/CodeGeneration/Engine/TemplateCatalog.cs`; declared variants are chosen in `ModuleCodeGenerator.cs`, not new IDs. 23 standard IDs plus SG01–03; SG02 uses R04 physical FormSchema. No partial appears in the artifact manifest as a separate output.

## Partial inventory — inputs and callers

In the following table direct fields are named inputs; `row.member` denotes an explicitly mapped record in a ScriptArray. Flags are bool (e.g. `is_array`, `polymorphic`); numeric `tab_id`, `length`, `id` are ints. JSX expression/SQL literal fields are trusted serialized strings, never unescaped metadata. Complete caller tuples in the named builder are the precise type/field contract.

| ID / path | Caller | Inputs / expressions |
|---|---|---|
| PageColumns — `React/Layouts/PageColumns.sbn` | DetailFormTokenBuilder | body, paired_prop, responsive_prop |
| PageColumn — `React/Layouts/PageColumn.sbn` | DetailFormTokenBuilder | body, paired_prop, span_expression, span_prop |
| SectionForm — `React/Layouts/SectionForm.sbn` | DetailFormTokenBuilder | collapsible, controls, default_open, section_id, section_name, title_expression |
| ChildTab — `React/Layouts/ChildTab.sbn` | DetailFormTokenBuilder | body, tab_id |
| RelatedSection — `React/Sections/RelatedSection.sbn` | DetailFormTokenBuilder | alias, allow_add, allow_delete, allow_edit, collapsible, default_open, editor_mode, grid_id, has_downloads, layout_id, owner_display, owner_type, related_column, related_wire, section_id, section_name, title_expression, unavailable_actions, unavailable_collapse, unavailable_message |
| FieldControl — `React/Controls/FieldControl.sbn` | DetailFormTokenBuilder | component, disabled_prop, field_name |
| PersistedControl — `React/Controls/PersistedControl.sbn` | DetailFormTokenBuilder | alias_prop, component, disabled_prop, field_name, kind_prop, label_expression, wire_name |
| RadioOption — `React/Controls/RadioOption.sbn` | DetailFormTokenBuilder | disabled_prop, field_name, label_expression, value_expression |
| RadioGroup — `React/Controls/RadioGroup.sbn` | DetailFormTokenBuilder | choices, field_name, label_expression |
| ReviewControl — `React/Controls/ReviewControl.sbn` | DetailFormTokenBuilder | message |
| SectionFormNode — `React/Sections/SectionFormNode.sbn` | SectionGridTokenBuilder | form_name, if has_form |
| DeclaredHostEntry — `React/Sections/DeclaredHostEntry.sbn` | SectionGridTokenBuilder | component_literal, component_name, if polymorphic, props_type, title_literal |
| SectionWriteHelpers — `React/Sections/SectionWriteHelpers.sbn` | SectionGridTokenBuilder | array_fields, create_all, create_selected, entity_name, patch_type, update_all, update_selected |
| ModelField — `React/Model/ModelField.sbn` | ReactTokenBuilder | field.optional_marker, field.type_name, field.wire_name, for field in fields |
| HookProjection — `React/Hooks/HookProjection.sbn` | DetailHookTokenBuilder | else if field.array, else if projection == "values", field.comma, field.wire_name, for field in fields, if projection == "read" |
| DtoProperty — `Backend/DtoProperty.sbn` | BackendTokenBuilder | array_property, if exact_number, if is_array, initializer, property_name, type_name, wire_literal |
| RequestProperty — `Backend/RequestProperty.sbn` | BackendTokenBuilder | else if storage_required, if email, if has_length, if has_pattern, if is_array, if ui_required, if url, length, pattern_literal, property_name, request_property, type_name, wire_literal |
| PatchParameter — `Backend/PatchParameter.sbn` | BackendTokenBuilder | request_property, type_name |
| RepositoryPresenceAware — `Backend/RepositoryPresenceAware.sbn` | RepositoryServiceTokenBuilder | create_ids, default_insert, field.assignment, field.column_name, field.id, field.parameter, for field in creates, for field in updates, for item in audit, for item in modified_audit, insert_middle, insert_prefix, item.assignment, item.column_name, item.parameter, required_ids, update_ids, update_prefix, update_suffix |
| PhoneNormalization — `Backend/PhoneNormalization.sbn` | BackendInputTokenBuilder | column_id, variable, wire_literal |
| ExactReader — `Backend/ExactReader.sbn` | BackendInputTokenBuilder |  |
| ArrayReader — `Backend/ArrayReader.sbn` | BackendInputTokenBuilder | entity_name |
| ArrayRules — `Backend/ArrayRules.sbn` | BackendInputTokenBuilder |  |

## Editing and acceptance workflow

1. Change one partial in the Code Generator copy. Keep existing input names or update its C# caller and tests together.
2. `npm run test:template-first` checks registry, main inventory and simple directive structure. It is not a Scriban parser.
3. `dotnet run --project tests/CodeGenerator.CoreGeneration.Tests -- .` performs native fixture generation, partial render and parse, builder assertions, intermediate C# syntax, deterministic output, and actual formatting/publication tests. Run from the project root after `npm ci --include=dev`. Set `SMARTOFFICE_TFA_CAPTURE_DIR` to a new directory to capture raw and final fixture outputs (test only).
4. Run the existing offline tests, verify actual Prettier/Roslyn results, compare with identical GCF fixture results, then verify Single Page and Project-wide generation against an isolated compatible DB. Test all existing section/editor modes and RowVersion/partial updates.
5. If the native gate fails, do not apply to the production installation. No live DB schema change is part of TFA.

In VS Code, optionally associate `.sbn` with the relevant language for a local editing session; Scriban delimiters are not native JSX/C#. No user editor setting is shipped. The separate examples document contains illustrative source, not measured regeneration.


## R2 added partials

| ID/path | Direct inputs / collection fields |
|---|---|
| SectionRevisionGuard / `React/Sections/SectionRevisionGuard.sbn` | wire_name |
| SchemaAdapters / `React/Model/SchemaAdapters.sbn` | adapter_name, field.adapter, field.wire_name, for field in fields, form_type, if boolean_radio, if numeric |
| HookSectionBindings / `React/Hooks/HookSectionBindings.sbn` | fields_export, for section in sections, section.comma, section.fields_literal, section.name_literal |
| RepositoryReferenceCheck / `Backend/RepositoryReferenceCheck.sbn` | arguments, condition_prefix, error_literal, sql_literal, sql_name, wire_literal |
| JsonObjectValidation / `Backend/JsonObjectValidation.sbn` | column_id, value_expression, wire_literal |
| RepositoryChoiceChecks / `Backend/RepositoryChoiceChecks.sbn` | field.group_id, field.property_name, field.wire_literal, for field in fields |
| RepositoryReferenceMethod / `Backend/RepositoryReferenceMethod.sbn` | checks, entity_name |

For RepositoryReferenceCheck, preserve raw SQL literal indentation exactly; caller owns SQL and error quoting. New native tests are prepared but not run.
