/* Source-only module resolution audit. Does not substitute for TypeScript compilation. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(process.argv[2] || '.');
const client = path.join(root, 'client');
const walk = dir => fs.readdirSync(dir,{withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]);
const roots = [path.join(client,'src'), path.join(client,'packages')];
const sources = roots.flatMap(walk).filter(f=>/\.(?:[cm]?ts|tsx|[cm]?js|jsx)$/.test(f) && !f.split(path.sep).some(p=>['tests','scripts','node_modules','dist'].includes(p)));
const failures = [], references = [];
const options = {moduleResolution:ts.ModuleResolutionKind.Bundler,module:ts.ModuleKind.ESNext,allowJs:true,resolveJsonModule:true};
function exists(file) { try { return fs.statSync(file).isFile(); } catch { return false; } }
function check(f,s) {
 if (s.startsWith('.')) {
   const direct=path.resolve(path.dirname(f),s);
   if (!direct.startsWith(root+path.sep)) return false;
   return exists(direct) || !!ts.resolveModuleName(s,f,options,ts.sys).resolvedModule;
 }
 if (s==='my-bs-controls'||s.startsWith('my-bs-controls/')) {
   const p=path.join(client,'packages/my-bs-controls');
   const exp=JSON.parse(fs.readFileSync(path.join(p,'package.json'),'utf8')).exports;
   const key=s==='my-bs-controls'?'.':'./'+s.slice('my-bs-controls/'.length);
   const target=exp[key];
   return !!target&&(typeof target==='string'?exists(path.join(p,target)):Object.values(target).every(v=>typeof v==='string'&&exists(path.join(p,v))));
 }
 return null;
}
for(const f of sources) {
 const source=ts.createSourceFile(f,fs.readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true);
 for(const diagnostic of source.parseDiagnostics||[]) failures.push({file:path.relative(root,f),specifier:'<syntax>',detail:ts.flattenDiagnosticMessageText(diagnostic.messageText,' ')});
 const specs=new Set();
 const visit=n=>{
  if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) specs.add(n.moduleSpecifier.text);
  if(ts.isCallExpression(n) && (n.expression.kind===ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression)&&n.expression.text==='require')) && n.arguments.length && ts.isStringLiteralLike(n.arguments[0])) specs.add(n.arguments[0].text);
  if(ts.isImportTypeNode(n)&&ts.isLiteralTypeNode(n.argument)&&ts.isStringLiteralLike(n.argument.literal)) specs.add(n.argument.literal.text);
  ts.forEachChild(n,visit);
 };
 visit(source);
 for(const spec of specs) {
   const result=check(f,spec);
   if(result!==null) references.push({file:path.relative(root,f),specifier:spec,resolved:result});
   if(result===false) failures.push({file:path.relative(root,f),specifier:spec});
 }
}
console.log(JSON.stringify({files:sources.length,checkedReferences:references.length,failed:failures.length,failures,scope:'TS syntax and literal local import/export/dynamic import + my-bs-controls exports only; external npm and semantic types not verified'},null,2));
process.exitCode=failures.length?1:0;
