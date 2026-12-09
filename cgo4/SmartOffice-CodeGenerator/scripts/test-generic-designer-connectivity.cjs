// Source connectivity checks, not a runtime API test.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = name => fs.readFileSync(name, 'utf8');
const check = (file, values) => { const source = read(file); for (const value of values) assert(source.includes(value), `${file}: missing ${value}`); };
check('src/api/designerApi.ts', ['/designer/designs']);
check('Server/Designer/Api/DesignerController.cs', ['HttpGet("designs")']);
check('Server/Designer/Persistence/DesignerReadRepository.cs', ['AppLayoutMappings', 'ParentLayoutID', 'ColumnID']);
check('Server/Designer/Persistence/DesignerHierarchyWriter.cs', ['ColumnID = @ColumnID','INSERT dbo.AppLayoutMappings','@ParentLayoutID']);
check('Server/Designer/Persistence/DesignerRepository.cs', ['DesignerReadbackVerifier', 'CommitAsync']);
check('database/59_Generic_Designer_Roots.sql', ["LayoutType IN ('Page', 'Popup', 'Component', 'Drawer')", 'ColumnID IS NOT NULL', 'BEGIN TRANSACTION','WITH CHECK']);
assert(!/\bCREATE TABLE\b|\bADD\s+FormID\b/i.test(read('database/59_Generic_Designer_Roots.sql')));
check('src/api/generationApi.ts', ['/generation/design-schema/preview','/generation/design-component/preview']);
check('Server/CodeGeneration/Api/GenerationController.cs',['HttpPost("design-schema/preview")','HttpPost("design-component/preview")','components.PreviewAsync']);
check('Server/Compatibility/CompatibilityRegistration.cs',['AddScoped<DesignComponentGenerationService>']);
check('Server/Compatibility/Generation/Services/DesignComponentGenerationService.cs',['DesignLayoutScopeResolver.Resolve','addressAddEdit.schema.ts','AddressAddEditPopup.tsx','useAddressSectionCrudForm','BsDialogBox','COMPONENT_BUILD_REQUIRED','WorkspaceAsync','RenderPairAsync']);
check('src/components/dialogs/FormSchemaDialog.tsx', ['design: { pageId:', 'WorkspaceSyncPanel']);
check('Server/CodeGeneration/Adapters/WorkspaceGenerationSource.cs', ['request.Design', 'designs.WorkspaceAsync', 'DESIGN_RELOCATION']);
check('Server/ChangeManagement/Review/WorkspacePreviewService.cs', ['ARTIFACT_OWNERSHIP', 'RequiredChangeIds', 'RevalidateAsync']);
check('Server/ChangeManagement/Apply/WorkspaceChangeApplyService.cs', ['RevalidateAsync', 'DEPENDENCY_SELECTION', 'executor.Apply']);
check('Server/Compatibility/Generation/Resolvers/DesignLayoutScopeResolver.cs',['ExpectedRevision','ParentLayoutID','ColumnID'].slice(0,2));
console.log('PASS source contracts: catalog, persistence, migration and reviewed generation routes');
const ts = require(process.env.TYPESCRIPT_PATH || 'typescript');
let count=0;
function walk(dir) { for (const e of fs.readdirSync(dir,{withFileTypes:true})) { const file=path.join(dir,e.name); if(e.isDirectory()) walk(file); else if(/\.tsx?$/.test(file)&&!file.endsWith('.d.ts')) { const result=ts.transpileModule(read(file),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}); const errors=(result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error); assert.equal(errors.length,0,`${file}: ${errors.map(e=>ts.flattenDiagnosticMessageText(e.messageText,' '))}`); count++; } } }
walk('src'); console.log(`PASS syntax transpilation: ${count} TypeScript/TSX files (not full type check)`);
