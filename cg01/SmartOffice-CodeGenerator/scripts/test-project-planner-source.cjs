// Structural integration guards only: not C# compilation or native runtime execution.
const assert=require('node:assert/strict'),fs=require('node:fs');
const get=p=>fs.readFileSync(p,'utf8');
const planner=get('Server/Compatibility/Generation/Planners/GenerationPlanner.cs');
const service=get('Server/Compatibility/Generation/Services/ProjectGenerationService.cs');
const controller=get('Server/CodeGeneration/Api/GenerationController.cs');
const ui=get('src/components/generation/ProjectGenerationDialog.tsx');
const checks={
 'One authoritative planner': !fs.existsSync('Server/Generation/Planners/ProjectFilePlanner.cs') && planner.includes('ArtifactRegistry') && planner.includes('SymbolRegistry') && planner.includes('TypeScriptImportResolver.Resolve'),
 'Separate original and destination identity': get('Server/ChangeManagement/Registry/ArtifactRegistry.cs').includes('OriginalRelativePath') && get('Server/Compatibility/Generation/Resolvers/ArtifactPathResolver.cs').includes('path convention'),
 'Conditional file and symbol dependencies': planner.includes('ARTIFACT_DISABLED')&&planner.includes('OPERATION_NOT_REVIEWED')&&planner.includes('Validations.Count')&&planner.includes('UsesResponsiveFlow'),
 'Plan before rendering': service.indexOf('planner.Build(prepared') < service.indexOf('schemaService.Render(') && service.includes('STALE_PLAN'),
 'One serializable batch read': get('Server/Compatibility/Repositories/FormSchemaReadRepository.cs').includes('LoadProjectAsync') && get('Server/Compatibility/Repositories/FormSchemaReadRepository.cs').includes('IsolationLevel.Serializable'),
 'All pair rendering services consume planned paths': ['GenerationService','FormTsxGenerationService','TypeScriptModelGenerationService','ReactListGenerationService','ReactDetailGenerationService'].every(n=>get(`Server/Compatibility/Generation/Services/${n}.cs`).includes('Artifact.OriginalRelativePath')&&get(`Server/Compatibility/Generation/Services/${n}.cs`).includes('Artifact.RelativePath')),
 'No internal imports in migrated templates': ['FormSchema/form-schema.ts.sbn','Forms/detail-form.tsx.sbn','Models/model.ts.sbn','Pages/list-page.tsx.sbn','Pages/detail-page.tsx.sbn'].every(n=>!get(`Server/Templates/SmartOffice/React/${n}`).includes('from \'../')&&!get(`Server/Templates/SmartOffice/React/${n}`).includes('from "../')),
 'Safe path and output guards': get('Server/ChangeManagement/Registry/ArtifactRegistry.cs').includes('ARTIFACT_COLLISION')&&get('Server/ChangeManagement/Comparison/BaselineSourceReader.cs').includes('OUTPUT_CONFLICT')&&get('Server/ChangeManagement/Services/GeneratedProjectZipWriter.cs').includes('OVERLAY_RELOCATION'),
 'Registry synchronization is guarded': controller.includes('registry/apply')&&controller.includes('ServiceFilter(typeof(MetadataWriteFilter))')&&get('Server/ChangeManagement/Registry/TargetProjectScanner.cs').includes('EnableRegistryWrites'),
 'Batch API and React integration': ['plan','preview','download','registry/scan','registry/apply'].every(x=>controller.includes(`[HttpPost("${x}")]`))&&ui.includes('generationApi.plan')&&ui.includes('generationApi.downloadProject')&&get('src/model/designerFileMenu.ts').includes('Generate Project…')&&get('src/App.tsx').includes('generateProject: openProjectGeneration')&&get('src/App.tsx').includes('<FreshModelPreviewDialog'),
 'Existing GridID preserved': get('Server/Templates/SmartOffice/React/Pages/list-page.tsx.sbn').includes('mode="gridId"')&&!get('Server/Templates/SmartOffice/React/Pages/list-page.tsx.sbn').includes('columns='),
 'Native test harness present': get('tests/CodeGenerator.Generation.Tests/ProjectPlannerChecks.cs').includes('Deterministic generated ZIP')&&get('tests/CodeGenerator.Generation.Tests/ProjectPlannerChecks.cs').includes('Exact-content relocation detected'),
};
for(const [name,value] of Object.entries(checks)){assert(value,name);console.log('PASS source guard: '+name);}
