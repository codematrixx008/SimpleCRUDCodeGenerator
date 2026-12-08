// Development-only: build the small framework contract inventory from reviewed AR03 source.
// Runtime reads only the embedded JSON, never this reference tree.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ts = require(process.env.TYPESCRIPT_PATH || 'typescript');
const root = path.resolve(process.argv[2] || '../BootstrapSource');
const walk = dir => fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const rel = f=>path.relative(root,f).replaceAll('\\','/');
const hash = f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const pkgRoot=path.join(root,'client/packages/my-bs-controls');
const pkg=JSON.parse(fs.readFileSync(path.join(pkgRoot,'package.json'),'utf8'));
const entries=Object.entries(pkg.exports).filter(([,v])=>v && typeof v==='object' && typeof v.types==='string').map(([k,v])=>[k==='.'?'my-bs-controls':'my-bs-controls/'+k.slice(2),path.resolve(pkgRoot,v.types)]);
const framework=walk(path.join(root,'client/src/framework')).filter(f=>/\.(tsx?|mts)$/.test(f)&&!f.endsWith('.d.ts'));
const program=ts.createProgram([...entries.map(x=>x[1]),...framework],{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,jsx:ts.JsxEmit.Preserve,skipLibCheck:true,noLib:true});
const checker=program.getTypeChecker();
function exports(f){const sf=program.getSourceFile(f);const symbol=sf&&checker.getSymbolAtLocation(sf);return symbol?checker.getExportsOfModule(symbol).map(s=>s.getName()).sort():[];}
const imports={};
for(const [key,f] of entries) imports[key]=exports(f);
for(const f of framework){const names=exports(f);if(!names.length)continue;let key=rel(f).replace(/\.(tsx?|mts)$/,'');imports[key]=names;if(key.endsWith('/index'))imports[key.slice(0,-6)]=names;}
imports['client/packages/grid-query-core/src/application-grid-ids.mjs']=['APPLICATION_GRID_IDS'];
const required=['client/packages/my-bs-controls/package.json','client/packages/my-bs-controls/src/index.ts','client/packages/my-bs-controls/src/page-framework/index.ts','client/packages/my-bs-controls/src/page-framework/layout/BsPageColumns.tsx','client/packages/my-bs-controls/src/page-framework/layout/BsPageColumns.css','client/src/app/styles/app-form.css','client/src/main.tsx','client/src/framework/gridById/UnavailableOwnerSectionGrid.tsx','client/src/framework/gridById/useRetainedGridView.ts','server/ptsOffice.Api/Program.cs','server/ptsOffice.Api/Modules/Auth/Infrastructure/AuthSession.cs'];
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const assert=(v,m)=>{if(!v)throw Error(m);};
const layout=read(required[3]),css=read(required[4]),style=read(required[5]),owner=read(required[7]),retained=read(required[8]),host=read(required[9]),auth=read(required[10]);
assert(/xl\??\s*:\s*BsPageColumnSpan/.test(layout)&&/1200px/.test(css)&&/--bs-page-column-xl/.test(css),'xl contract');
assert(/responsive\??\s*:/.test(layout)&&/bs-nested-columns/.test(css)&&/data-bs-page-responsive/.test(style),'responsive contract');
assert(/pairedLabels\??\s*:\s*boolean/.test(layout)&&/pairedLabel\??\s*:\s*boolean/.test(layout)&&/data-bs-paired-labels/.test(style),'paired labels');
assert(/UnavailableOwnerSectionGrid/.test(owner)&&/appSectionId/.test(owner),'owner contract');
assert(/useRetainedGridView\s*\(\s*gridId\s*:\s*number/.test(retained),'retained grid');
assert(host.includes('builder.Services.AddScoped<DbExecutor>();')&&host.includes('builder.Services.AddScoped<IWriteExecutor>(sp => sp.GetRequiredService<DbExecutor>());')&&host.includes('AddControllers(')&&host.includes('MapControllers('),'executor/MVC');
const executor=read('server/ptsOffice.Api/Infrastructure/Database/DbExecutor.cs'),writeExecutor=read('server/ptsOffice.Api/Shared/Application/WriteExecution.cs');
assert(/class DbExecutor[^\n]*:\s*IWriteExecutor/.test(executor)&&['EnsureTransaction(bool masterData = false)','QuerySingleAsync<T>(string sql, object? parameters = null, CancellationToken ct = default','QuerySingleOrDefaultAsync<T>(string sql, object? parameters = null, CancellationToken ct = default','ExecuteAsync(string sql, object? parameters = null, CancellationToken ct = default'].every(x=>executor.includes(x))&&writeExecutor.includes('Task<T> ExecuteMasterDataAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct)'),'executor source signatures');
assert(host.includes('builder.Services.AddHttpContextAccessor();')&&auth.includes('public static bool TryRead(ClaimsPrincipal? principal, out int userId, out Guid sessionId)'),'auth');
const backend=walk(path.join(root,'server/ptsOffice.Api')).filter(f=>f.endsWith('.cs')&&!rel(f).includes('/Modules/'));
const choicePath='server/ptsOffice.Api/Modules/AppChoices/Services/AppChoiceReferenceValidator.cs';
assert(read(choicePath).includes('class AppChoiceReferenceValidator')&&read(choicePath).includes('Task<bool> IsValidAsync'),'AppChoice validator');
const namespaces=[...new Set(backend.flatMap(f=>Array.from(fs.readFileSync(f,'utf8').matchAll(/\bnamespace\s+(ptsOffice\.Api\.[\w.]+)\s*[;{]/g),m=>m[1])))].sort();
const profile={schemaVersion:1,revision:'AR03-GOW-20261208-v1',source:'SmartOffice_BootstrapSource_AR03_20261207',packageVersion:pkg.version,capabilities:['layout-grid-12','layout-xl','layout-container','paired-labels','owner-preview',...(/\bcollapsible\??\s*:/.test(owner)?['owner-collapse']:[]),...(/\bsectionMutationVisibility\??\s*:/.test(owner)?['owner-mutation-visibility']:[]),'retained-grid','mvc','scoped-db-executor','auth-session','app-form-css','app-choice-validation'],imports:Object.fromEntries(Object.entries(imports).sort(([a],[b])=>a<b?-1:a>b?1:0)),backendNamespaces:namespaces,sourceHashes:Object.fromEntries([...new Set([...required,choicePath,...entries.map(x=>rel(x[1])),...framework.map(rel),...backend.map(rel),...program.getSourceFiles().map(f=>f.fileName).filter(f=>f.startsWith(pkgRoot+path.sep)).map(rel)])].sort().map(p=>[p,hash(path.join(root,p))]))};
const out=path.resolve(__dirname,'../Server/CodeGeneration/Contracts/generation-framework-ar03.json');fs.writeFileSync(out,JSON.stringify(profile,null,2)+'\n');console.log('profile:',Object.keys(profile.imports).length,'import contracts;',Object.keys(profile.sourceHashes).length,'source hashes;',fs.statSync(out).size,'bytes');
