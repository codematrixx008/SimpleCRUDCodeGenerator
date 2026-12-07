// Structural source checks only; native execution remains a separate gate.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = f => fs.readFileSync(f, 'utf8');
const resolver = read('Server/Compatibility/Generation/Resolvers/FormTsxResolver.cs');
const renderer = read('Server/Compatibility/Generation/Renderers/FormTsxRenderer.cs');
const service = read('Server/Compatibility/Generation/Services/FormTsxGenerationService.cs');
const checks = {
  'Shared committed schema resolution': resolver.includes('schemaResolver.Resolve(snapshot, request)') && resolver.includes('schemaValidator.Validate(schema)'),
  'PositionIndex and one-based geometry': resolver.includes('OrderBy(p => p.PositionIndex') && resolver.includes('r < 1') && resolver.includes('c < 1'),
  'No overlapping or unsupported layout': resolver.includes('CheckOverlap') && resolver.includes('related-module sections') && resolver.includes('Section-specific toolbar'),
  'Reuse target component contracts': renderer.includes('BsFieldScope') && renderer.includes('BsSectionForm') && renderer.includes('BsPageColumns') && resolver.includes('"MCB" => "BsDropdownControl"'),
  'Explicit row and column spans': renderer.includes('g.RowSpan') && renderer.includes('g.ColSpan') && renderer.includes('gridRow') && renderer.includes('gridColumn'),
  'Shared engine and external template': renderer.includes('engine.Render("react.form-tsx"') && read('Server/Templates/SmartOffice/React/Forms/detail-form.tsx.sbn').includes('for section in model.sections'),
  'Restricted reviewed targets': read('Server/Compatibility/Generation/Targets/FormTsxTargetProvider.cs').includes('FORM_TSX_TARGET_NOT_REVIEWED'),
  'Preview only and baseline protection': service.includes('baseline.Read(') && !service.includes('WriteAllText'),
  'API and DI integration': read('Server/CodeGeneration/Api/GenerationController.cs').includes('form-tsx/preview') && read('Server/Compatibility/CompatibilityRegistration.cs').includes('AddScoped<FormTsxGenerationService>'),
  'React reuses existing generation dialog': read('src/App.tsx').includes('generateProject: openProjectGeneration') && read('src/App.tsx').includes('<FreshModelPreviewDialog') && read('Server/CodeGeneration/Engine/TemplateCatalog.cs').includes('new("R05", "React/DetailForm.sbn"') && read('src/api/generationApi.ts').includes('form-tsx/preview') && read('src/components/dialogs/FormSchemaDialog.tsx').includes('selection.artifact'),
};
for (const [name, pass] of Object.entries(checks)) { assert(pass, name); console.log('PASS static guard: '+name); }
