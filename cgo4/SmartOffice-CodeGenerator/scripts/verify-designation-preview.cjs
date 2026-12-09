// Read-only verifier of a real Generate Project response exported from Network.
// Does not create generated source, call Apply, or execute SQL.
const assert=require('node:assert/strict');
const fs=require('node:fs');
if(process.argv.length!==3)throw new Error('Supply JSON response of POST /api/generation/fresh-models/preview');
const preview=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const catalog=JSON.parse(fs.readFileSync('tests/fixtures/designation-manual-flow/05-expected-file-inventory.json','utf8')).templates;
assert(Number.isInteger(preview.pageId)&&preview.pageId>0&&typeof preview.metadataRevision==='string'&&preview.metadataRevision.length>0,'Missing actual preview identity');
assert(Array.isArray(preview.files));
for(const item of catalog){const files=preview.files.filter(f=>f.templateId===item.templateId);assert.equal(files.length,1,item.templateId);assert.equal(files[0].relativePath,item.path);assert(typeof files[0].generatedContent==='string'&&files[0].generatedContent.trim(),item.path);}
const file=id=>preview.files.find(f=>f.templateId===id).generatedContent;
for(const name of ['code','name','description','isActive'])assert(file('R05').includes(`fieldName={"${name}"}`),'Missing form field '+name);
assert(file('R06').includes('mode="gridId"')&&file('R06').includes('APPLICATION_GRID_IDS.designationList'));
for(const method of ['HttpGet','HttpPost','HttpPatch','HttpDelete'])assert(file('B01').includes('['+method));
assert(!file('B05').includes('Repository write preview blocked'));
assert(!file('R05').includes('Review required:'));
for(const verb of ['INSERT','UPDATE','DELETE'])assert(file('B05').includes(verb+' [dbo].[Designation]')||file('B05').includes(verb+' FROM [dbo].[Designation]'),verb);
console.log('PASS 23 native preview file paths/content, 4 control bindings, GridId, CRUD HTTP methods, repository SQL presence. This is output inspection, not CRUD execution.');
for(const r of preview.registrations??[]) console.log(`${r.status}: ${r.relativePath} — ${r.message}`);
console.log('canApply:',preview.canApply,'; reviewNotes:',JSON.stringify(preview.reviewNotes??[]));
