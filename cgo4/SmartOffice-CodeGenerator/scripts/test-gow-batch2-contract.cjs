// Source-derived checks over real AR03 profile and retained A/B outputs (native when available).
// Does not execute the new C# pipeline; native harness is --gow-batch2.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..'), packageRoot=path.dirname(root), reference=path.join(packageRoot,'BootstrapSource');
const profile=JSON.parse(fs.readFileSync(path.join(root,'Server/CodeGeneration/Contracts/generation-framework-ar03.json'),'utf8'));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const [p,h] of Object.entries(profile.sourceHashes))assert.equal(hash(fs.readFileSync(path.join(reference,p))),h,p);
assert(profile.capabilities.includes('layout-xl'));assert(!profile.capabilities.includes('owner-collapse'));assert(!profile.capabilities.includes('owner-mutation-visibility'));
console.log('PASS',Object.keys(profile.sourceHashes).length,'actual AR03 source hashes and known missing owner capabilities');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
for(const variant of ['A-original','B-two-sections']){
 const native=path.join(packageRoot,'TESTING_BACKUP/department-native-pilot',variant==='A-original'?'departments':'department-two-sections','client/src');
 const usingNative=fs.existsSync(path.join(native,'modules/departments'));
 const dir=usingNative?native:path.join(packageRoot,'DEPARTMENT_REACT_HANDOFF/evidence/replay',variant),base=path.join(dir,'modules/departments');
 const files=walk(base).filter(f=>/\.tsx?$/.test(f)&&!f.includes('/popups/'));
 assert.equal(files.length,14);const paths=new Map(files.map(f=>['client/src/'+path.relative(dir,f).replaceAll('\\','/'),f]));
 let imports=0;
 function resolve(spec,source,symbols){
  imports++;const key=spec.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(source),spec)):spec;
  if(key==='react')return;
  if(profile.imports[key]){for(const name of symbols)assert(profile.imports[key].includes(name),`${key} missing ${name}`);return;}
  assert([key,key+'.ts',key+'.tsx',key+'/index.ts',key+'/index.tsx'].some(p=>paths.has(p)),`${source} missing ${key}`);
 }
 for(const [source,f] of paths){const sf=ts.createSourceFile(f,fs.readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true);assert.equal(sf.parseDiagnostics.length,0,f);
  function visit(n){if(ts.isImportDeclaration(n)){const clause=n.importClause,b=clause?.namedBindings;assert(!clause?.name && (!b||ts.isNamedImports(b)),f+' unexpected static import');resolve(n.moduleSpecifier.text,source,b?b.elements.map(x=>(x.propertyName||x.name).text):[]);}
   if(ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword){assert(ts.isStringLiteral(n.arguments[0]));resolve(n.arguments[0].text,source,[]);}ts.forEachChild(n,visit);}
  visit(sf);
 }
 const form=fs.readFileSync(path.join(base,'form/DepartmentDetailForm.tsx'),'utf8');assert(form.includes('<BsPageColumn xl={6}>'));assert(!form.includes('<style>'));
 console.log('PASS',variant,files.length,usingNative?'retained native-generated React artifacts,':'prior controlled React artifacts,',imports,'static/lazy import paths and symbols verified against actual profile / generated files');
}
// Important source gates: no separate renderer, no host composition in output branch,
// preview-only authorization, exact staged bytes and dedicated path policy.
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const pipeline=read('Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs');const output=pipeline.slice(pipeline.indexOf('internal sealed record OutputCandidate'),pipeline.indexOf('private string TemplateFingerprint'));
assert(output.includes('await RenderRootAsync(snapshot.Roots[root.PageId]'));
const commonRender=pipeline.slice(pipeline.indexOf('private async Task<(GenerationMetadata'),pipeline.indexOf('internal async Task<OutputCandidate> BuildOutputCandidateAsync'));
assert(commonRender.includes('GenerationMetadataBuilder.Build(snapshot, pageId)'));
assert(commonRender.includes('await generator.RenderAsync(model,ct)'));
assert(commonRender.includes('cached.Fingerprint==fingerprint'));
assert(commonRender.includes('cached.Hashes[i]'));
assert(commonRender.includes('GenerationFrameworkProfile.Current.Hash'));assert(!output.includes('SharedRegistrationComposer.Compose('));assert(!output.includes('TargetFrameworkContractValidator.Validate('));assert(output.includes('SharedRegistrationComposer.Describe'));assert(output.includes('exactGeneratedBytes:true'));assert(output.includes('CanExport:false'));assert(output.includes('MetadataFingerprint() != candidate.Plan.MetadataFingerprint'));
assert(output.includes('ManifestSelfExcluded = true'));assert(output.includes('store.PrivateStateRoot(workspace.WorkspaceId)'));
const policy=read('Server/ChangeManagement/Review/FreshWorkspacePolicy.cs');assert(policy.includes('AllowsOutputSource'));assert(policy.includes('AllowsOperation(string path) => AllowsSource(path)'));assert(policy.includes('&& !IsShared(path)'));
const stage=read('Server/CodeGeneration/Output/StagingFileWriter.cs');assert(stage.includes('outputOnly ? "staging" : "GeneratedOutput"'));assert(stage.includes('new UTF8Encoding(false)'));
const api=read('Server/ChangeManagement/Api/FreshModelPreviewController.cs');assert(api.includes('[HttpPost("output-preview")]'));assert(api.includes('return workspaces.GetForSession(request.WorkspaceId, request.WorkspaceRevision)'));assert(api.includes('if (workspace.Mode != "Existing")'));
const csproj=read('Server/CodeGenerator.Api.csproj');assert(csproj.includes('Compile Remove="App_Data/**/*.cs"'));assert(csproj.includes('LogicalName="GenerationFramework.AR03.json"'));
console.log('PASS source gates: common renderer, output-only paths, private staging, stale metadata check, no Apply/export authority, resource embedding');
