// Static source guards, not C# compilation or runtime testing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const get = p => fs.readFileSync(p, 'utf8');
const checks = [
 ['Native API wired', () => assert(get('Server/Compatibility/CompatibilityRegistration.cs').includes('AddScoped<GenerationService>') && get('Server/CodeGeneration/Api/GenerationController.cs').includes('form-schema/preview'))],
 ['React requests generated content', () => assert(/generationApi\s*\.\s*preview/.test(get('src/components/dialogs/FormSchemaDialog.tsx')) && !get('src/components/dialogs/FormSchemaDialog.tsx').includes('generateFormSchema('))],
 ['No client production renderer', () => assert(!fs.existsSync('src/model/generation/formSchemaGenerator.ts') && !fs.existsSync('src/api/formSchemaApi.ts'))],
 ['Shared Scriban engine and external template', () => assert(get('Server/Compatibility/Templating/ScribanTemplateEngine.cs').includes('Template.Parse') && get('Server/Templates/SmartOffice/React/FormSchema/form-schema.ts.sbn').includes('model.fields'))],
 ['Strict context', () => assert(get('Server/Compatibility/Templating/TemplateContextFactory.cs').includes('StrictVariables = true') && !get('Server/Compatibility/Templating/TemplateContextFactory.cs').includes('Import('))],
 ['Relational membership and revision', () => assert(get('Server/Compatibility/Generation/Resolvers/FormSchemaResolver.cs').includes('parent.ParentLayoutID') || get('Server/Compatibility/Generation/Resolvers/FormSchemaResolver.cs').includes('p.ParentLayoutID == root.LayoutID'))],
 ['Mandatory Parent Tab, no flat fallback', () => {
   const schema = get('Server/Compatibility/Generation/Resolvers/FormSchemaResolver.cs');
   assert(schema.includes('p.LayoutID == child.ParentLayoutID && p.LayoutType == "Tab" && p.ParentLayoutID == root.LayoutID'));
   assert(schema.includes('d.AppTabs.Tabs.Any(t => t.TabID == parent.TabID)'));
   assert(!schema.includes('if (child.ParentLayoutID != root.LayoutID)'));
   assert(!schema.includes('IsVisible'));
   assert(get('Server/Compatibility/Generation/Resolvers/FormTsxResolver.cs').includes('schemaResolver.Resolve(snapshot, request)'));
   assert(get('Server/Compatibility/Generation/Resolvers/DesignLayoutScopeResolver.cs').includes('document.AppTabs.Tabs.Any(tab => tab.TabID == parent.TabID)'));
   for (const file of ['TypeScriptModelResolver.cs','ReactListResolver.cs']) {
     const source = get('Server/Compatibility/Generation/Resolvers/'+file);
     assert(source.includes('p.ParentLayoutID == root.LayoutID') && source.includes('Explicit Parent Tab required.'));
   }
 }],
 ['Order authority', () => assert(get('Server/Compatibility/Generation/Resolvers/FormSchemaResolver.cs').includes('OrderBy(p => p.PositionIndex'))],
 ['Baseline read-only and pinned', () => assert(get('Server/ChangeManagement/Comparison/BaselineSourceReader.cs').includes('ZipArchiveMode.Read') && get('Server/ChangeManagement/Comparison/BaselineSourceReader.cs').includes('ExpectedHash'))],
 ['Typed serialization', () => assert(get('Server/Compatibility/Generation/Models/FormSchemaGenerationModel.cs').includes('abstract record TsValue') && get('Server/Compatibility/Generation/Serializers/TypeScriptLiteralSerializer.cs').includes('JsonSerializer.Serialize'))],
 ['Array-only region protection', () => assert(get('Server/Compatibility/Generation/Renderers/FormSchemaRenderer.cs').includes('region.SourceHash') && get('Server/Compatibility/Generation/Renderers/FormSchemaRenderer.cs').includes('original.Content[..region.Start]') && get('Server/Templates/SmartOffice/React/FormSchema/form-array.ts.sbn').includes('model.fields'))],
 ['Mixed companion guards', () => assert(['REGION_MEMBERSHIP','REGION_ADAPTERS','REGION_VALIDATION','REGION_DEPENDENCY'].every(k=>get('Server/Compatibility/Generation/Validators/FormSchemaValidator.cs').includes(k)))],
 ['Shared-table identity selection', () => assert(get('Server/Compatibility/Generation/Targets/TargetContractProvider.cs').includes('TARGET_AMBIGUOUS') && get('Server/Compatibility/Generation/Targets/TargetContractProvider.cs').includes('SetEquals') && get('Server/Compatibility/Generation/Resolvers/FormSchemaResolver.cs').includes('placement.BaseHeader'))],
 ['Reviewed validation rules', () => assert(get('Server/Compatibility/Generation/Resolvers/ValidationRuleResolver.cs').includes('case "equalToField"') && get('Server/Compatibility/Generation/Resolvers/ValidationRuleResolver.cs').includes('server-only'))],
 ['Real line diff wired', () => assert(get('src/components/dialogs/FormSchemaDialog.tsx').includes('<GeneratedCodeDiff') && get('src/components/changeManagement/GeneratedCodeDiff.tsx').includes('diffSource'))],
 ['Preview-only output', () => assert(!get('Server/Compatibility/Generation/Services/GenerationService.cs').includes('WriteAllText') && get('Server/CodeGeneration/Validation/GeneratedSourceValidator.cs').includes('NATIVE_VALIDATION_REQUIRED'))],
];
for (const [name,check] of checks) {check();console.log('PASS static guard: '+name);}
