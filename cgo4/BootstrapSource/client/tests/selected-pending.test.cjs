const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts = require('typescript');
test('post-login destinations reject external and encoded bypasses while preserving eligible internal locations',()=>{
 const source=fs.readFileSync(path.resolve(__dirname,'../src/app/auth/AuthPages.tsx'),'utf8');
 const fn=source.match(/export function safeReturnPath[\s\S]*?^\}/m)[0].replace('export ','');
 const context={};vm.createContext(context);vm.runInContext(ts.transpileModule(fn, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText+'\nthis.route=safeReturnPath;',context);
 for(const value of [null,{},'https://evil.example/','//evil.example','/\\evil.example','/app%2f%2fevil.example','/app/\u0000','/app/%5c/evil','/login','/reset-password','#bad'])assert.equal(context.route(value),'/app');
 for(const value of ['/app','/app/employee/t/1000/1002/r/1','/app/users?sort=name#detail'])assert.equal(context.route(value),value);
});
