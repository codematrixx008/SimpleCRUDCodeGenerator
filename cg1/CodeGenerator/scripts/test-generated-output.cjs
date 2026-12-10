const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'cg-output-'));
try {
  execFileSync(process.execPath,[process.env.TSC_PATH||require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/generatedSourceExplorer.ts'],{stdio:'inherit'});
  const m=require(path.join(out,'model/generatedSourceExplorer.js'));
  const leaf=(relativePath)=>({name:relativePath.split('/').pop(),relativePath,isDirectory:false,bytes:30,children:[]});
  const a='client/src/modules/department/DepartmentDetail.tsx',b='server/ptsOffice.Api/Modules/Department/DepartmentController.cs';
  const nodes=[{name:'client',relativePath:'client',isDirectory:true,bytes:null,children:[leaf(a)]},leaf(b),leaf('generation-manifest.json')];
  assert.deepEqual(m.filePaths(nodes),[a,b,'generation-manifest.json']);assert.equal(m.initialFile(nodes),a);
  let tabs=m.reconcileTabs({paths:[],active:''},nodes);assert.deepEqual(tabs,{paths:[a],active:a});
  tabs=m.openSource(tabs,b);tabs=m.openSource(tabs,a);assert.deepEqual(tabs,{paths:[a,b],active:a});
  tabs=m.closeSource(tabs,a);assert.deepEqual(tabs,{paths:[b],active:b});
  assert.deepEqual(m.reconcileTabs(tabs,[leaf(a)]),{paths:[a],active:a});
  assert.deepEqual(m.reconcileTabs(tabs,[]),{paths:[],active:''});
  assert.equal(m.toRun({outputDirectory:'GeneratedOutput/department-20261209-180000-'+'a'.repeat(32)}).runId,'department-20261209-180000-'+'a'.repeat(32));
  assert.throws(()=>m.toRun({outputDirectory:'../../secret'}),/invalid/);
  for (const [line,language] of [['public string Name = "<script>"; // comment','csharp'],['return <Input value={42} />;','tsx'],['{"pageId": 123}','json'],['SELECT * FROM dbo.AppPages -- note','sql'],['<script>alert(1)</script>','text']]) {
    assert.equal(m.tokenizeLine(line,language).map(t=>t.text).join(''),line);
  }
  assert(m.tokenizeLine('return <Input />','tsx').some(t=>t.kind==='tag'));assert(m.tokenizeLine('public int Id = 123;','csharp').some(t=>t.kind==='keyword'));assert(m.tokenizeLine('SELECT * FROM A','sql').some(t=>t.kind==='keyword'));
  assert.deepEqual(m.findSourceLines(['abc','AbC','no','abc abc'],'ABC'),[0,1,3]);assert.deepEqual(m.findSourceLines(['abc'],'') ,[]);
  console.log('PASS strict TypeScript output tree, run identity, tab lifecycle, search and lossless syntax tokens (pure model fixtures)');
} finally {fs.rmSync(out,{recursive:true,force:true});}
const read=p=>fs.readFileSync(p,'utf8'),base='Server/CodeGeneration/';
const policy=read(base+'Output/GeneratedOutputPathPolicy.cs'),reader=read(base+'Output/GeneratedOutputReader.cs'),api=read(base+'Api/GeneratedOutputController.cs'),reg=read(base+'CodeGenerationRegistration.cs');
assert.match(policy,/PrivateOutputWriter.ValidateRelativePath/);assert.match(policy,/FileAttributes.ReparsePoint/);assert.match(policy,/ValidateRunId\(runId\)/);assert.match(reader,/run.Artifacts.SingleOrDefault\(a => a.RelativePath == relativePath\)/);assert.match(reader,/SHA256.HashData/);assert.match(reader,/ReadExactlyAsync/);assert.match(reader,/run.PageId != pageId/);assert.match(reader,/StringComparer.OrdinalIgnoreCase/);assert.match(api,/IPAddress.IsLoopback/);assert.match(api,/Cache-Control/);for(const route of ['latest','{runId}/tree','{runId}/file'])assert(api.includes(`[HttpGet("${route}")]`));assert.match(reg,/AddSingleton\(new GeneratedOutputReader/);assert.match(reg,/AddScoped<GeneratedOutputLocalReadFilter>/);assert.doesNotMatch(reader,/File\.Write|Directory\.Create|SqlConnection/);
const hook=read('src/hooks/useGeneratedOutput.ts'),dialog=read('src/components/generation/GenerateProjectDialog.tsx'),viewer=read('src/components/generation/GeneratedSourceViewer.tsx');
assert.match(hook,/AbortController/);assert.match(hook,/abort.signal.aborted/);assert.match(hook,/latestOutput\(pageId/);assert.match(dialog,/output.acceptGeneration\(await generateProject/);assert.match(dialog,/GeneratedFileExplorer/);assert.match(dialog,/GeneratedSourceViewer/);assert.match(dialog,/GenerationStatusBar/);assert.match(dialog,/Server\/GeneratedOutput\//);assert.doesNotMatch(viewer,/dangerouslySetInnerHTML/);assert.doesNotMatch(dialog,/setResult\(null\)/);assert.equal((dialog.match(/className="btn primary"/g)||[]).length,1);
console.log('PASS manifest, local-only API, read-only preview, cancellation, generation preservation and dialog wiring static checks (no C# execution)');
