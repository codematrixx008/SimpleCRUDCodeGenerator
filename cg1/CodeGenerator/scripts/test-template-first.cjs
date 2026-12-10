// Offline architecture/contract checks only; native Scriban checks are in TemplateFirstChecks.cs.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const templates = path.join(root, 'Server/Templates/StandardCrud');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]);
const mains = [...walk(path.join(templates,'React')), ...walk(path.join(templates,'Backend'))].filter(p=>p.endsWith('.sbn'));
assert.equal(mains.length,27);
const registry = fs.readFileSync(path.join(root,'Server/CodeGeneration/Engine/PartialTemplateRenderer.cs'),'utf8');
const registered = [...registry.matchAll(/PartialTemplateId\.([A-Za-z]+)\s*=>\s*"([^"\n]+\.sbn)"/g)];
const partials = walk(path.join(templates,'Partials')).filter(p=>p.endsWith('.sbn'));
assert.equal(registered.length,partials.length);
assert.equal(new Set(registered.map(m=>m[2])).size,partials.length);
const callers=walk(path.join(root,'Server/CodeGeneration/TokenBuilders')).filter(p=>p.endsWith('.cs')).map(p=>fs.readFileSync(p,'utf8')).join('\n');
for(const [,id,relative] of registered){
  assert(!relative.includes('..') && !path.isAbsolute(relative));
  assert(fs.existsSync(path.join(templates,'Partials',relative)),relative);
  assert(new RegExp('\\b'+id+'\\b').test(callers),`Unreferenced ${id}`);
  const source=fs.readFileSync(path.join(templates,'Partials',relative),'utf8');
  const stack=[];
  for(const match of source.matchAll(/\{\{\s*([\s\S]*?)\s*\}\}/g)){
    const e=match[1];
    if(/^if\s/.test(e))stack.push('if');
    else if(/^for\s/.test(e))stack.push('for');
    else if(/^else(?:\s|$)/.test(e))assert.equal(stack.at(-1),'if',relative);
    else if(e==='end')assert(stack.pop(),relative+' unmatched end');
    else assert(/^[a-z_][a-z_0-9]*(?:\.[a-z_][a-z_0-9]*)?$/.test(e),`${relative}: unsupported expression ${e}`);
  }
  assert.equal(stack.length,0,relative+' unclosed block');
  assert(!source.replace(/\{\{[\s\S]*?\}\}/g,'').includes('{{'),relative+' unclosed delimiter');
}
const catalog=fs.readFileSync(path.join(root,'Server/CodeGeneration/Engine/TemplateCatalog.cs'),'utf8');
assert(!catalog.includes('Partials/'));
assert(registry.includes('ScribanRenderer.Render('));
assert(!registry.includes('Template.Parse('));
assert(fs.readFileSync(path.join(root,'Server/CodeGenerator.Api.csproj'),'utf8').includes('Templates/**/*.sbn'));
console.log(`PASS ${mains.length} main templates, ${partials.length} registered partials, registry/caller/packaging/control-flow structure (not native Scriban syntax or rendering)`);
