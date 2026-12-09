// Read-only TypeScript AST discovery. No source files are rewritten.
// Usage: node scripts/inspect-target-symbols.cjs <extracted-target-root> [report.json]
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const compiler = fs.realpathSync(process.env.TSC_PATH || require.resolve('typescript/bin/tsc'));
const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
const root = fs.realpathSync(process.argv[2] || '.');
const relative = p => path.relative(root, p).split(path.sep).join('/');
const ignored = new Set(['node_modules','.git','dist','build','obj','bin','.vs','.codegen']);
const files = [];
let scannedBytes=0, visited=0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {
    if(++visited>50000)throw Error("Workspace inventory limit exceeded");
    if(entry.isSymbolicLink()) continue;
    const full=path.join(dir,entry.name);
    if(entry.isDirectory()){if(!ignored.has(entry.name))walk(full);continue;}
    if(/\.(?:tsx?|mjs)$/.test(entry.name)){const size=fs.statSync(full).size;if(size<=2000000){scannedBytes+=size;if(scannedBytes>100000000)throw Error("Source size limit exceeded");files.push(full);}}
    if(files.length>50000)throw Error('Source inventory limit exceeded');
  }
}
const client=path.join(root,'client');
if(fs.lstatSync(client).isSymbolicLink())throw Error('Client root symlink not allowed');
walk(client);
const items = [];
for(const file of files){
  const text=fs.readFileSync(file,'utf8');
  const sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
  const exports=[],imports=[];
  function addImport(specifier,kind){
    if(!ts.isStringLiteralLike(specifier))return;
    const spec=specifier.text;
    const resolved=spec.startsWith('.')?ts.resolveModuleName(spec,file,{moduleResolution:ts.ModuleResolutionKind.Bundler,allowJs:true},ts.sys).resolvedModule?.resolvedFileName:undefined;
    imports.push({specifier:spec,kind,resolved:resolved&&relative(resolved)});
  }
  for(const stmt of sf.statements){
    if(ts.isImportDeclaration(stmt))addImport(stmt.moduleSpecifier,stmt.importClause?.isTypeOnly?'type':'import');
    if(ts.isExportDeclaration(stmt)){
      if(stmt.moduleSpecifier)addImport(stmt.moduleSpecifier,'reexport');
      if(stmt.exportClause&&ts.isNamedExports(stmt.exportClause))for(const x of stmt.exportClause.elements)exports.push({name:x.name.text,kind:'reexport'});
    }
    if(ts.isExportAssignment(stmt))exports.push({name:'default',kind:'default'});
    const modifiers=ts.canHaveModifiers(stmt)?ts.getModifiers(stmt):undefined;
    if(modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)){
      const def=modifiers.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword);
      if(ts.isVariableStatement(stmt)){
        function bindingNames(n){if(ts.isIdentifier(n))exports.push({name:n.text,kind:'value'});else if(ts.isObjectBindingPattern(n)||ts.isArrayBindingPattern(n))for(const item of n.elements)if(ts.isBindingElement(item))bindingNames(item.name);}
        for(const decl of stmt.declarationList.declarations)bindingNames(decl.name);
      }
      else if(def)exports.push({name:'default',kind:'default',localName:stmt.name&&ts.isIdentifier(stmt.name)?stmt.name.text:undefined});
      else if(stmt.name&&ts.isIdentifier(stmt.name))exports.push({name:stmt.name.text,kind:ts.isInterfaceDeclaration(stmt)||ts.isTypeAliasDeclaration(stmt)?'type':'value'});
    }
  }
  function visit(n){if(ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword&&n.arguments.length===1)addImport(n.arguments[0],'dynamic');ts.forEachChild(n,visit);}
  visit(sf);
  items.push({path:relative(file),hash:crypto.createHash('sha256').update(text.replace(/^\uFEFF/,'')).digest('hex'),exports,imports,parseErrors:sf.parseDiagnostics.length});
}
const targets=items.filter(f=>/^client\/src\/modules\/(countries|departments)\/(model|config|form|pages)\//.test(f.path));
const impact=targets.map(f=>({path:f.path,consumers:items.filter(x=>x.imports.some(i=>i.resolved===f.path)).map(x=>x.path).sort()}));
const report={sourceCount:items.length,targetArtifacts:targets.map(f=>({path:f.path,exports:f.exports,parseErrors:f.parseErrors})),impact};
if(process.argv[3]==='--inventory') console.log(JSON.stringify({items}));
else if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2)+'\n');else console.log(JSON.stringify(report,null,2));
