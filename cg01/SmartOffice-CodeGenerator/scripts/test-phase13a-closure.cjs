const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cg13a-closure-'));
const root=path.join(temp,'BTS_Office_Employee');
const archive=path.join('baseline',fs.readdirSync('baseline').find(x=>x.endsWith('.zip')));
const script=path.resolve('scripts/inspect-target-symbols.cjs');
const read=p=>fs.readFileSync(p,'utf8');
const inventory=()=>JSON.parse(execFileSync(process.execPath,[script,root,'--inventory'],{encoding:'utf8',maxBuffer:40*1024*1024})).items;
try {
 execFileSync('unzip',['-q',archive,'-d',temp]);
 const before=inventory();
 // The pinned current Nov30 archive contains 884 inventory sources; its hash is checked below.
 assert.equal(before.length,884);
 const item=p=>before.find(f=>f.path===p);
 for(const [folder,name] of [['countries','Country'],['departments','Department']]) {
   const prefix=`client/src/modules/${folder}/`;
   const lower=name[0].toLowerCase()+name.slice(1);
   const model=item(`${prefix}model/${name}Model.ts`);
   assert.deepEqual(model.exports.map(e=>e.name),[`${name}FormValues`,`${name}Entity`,`${name}CreateRequest`,`${name}PatchRequest`,`empty${name}`]);
   assert.equal(item(`${prefix}pages/${name}Detail.tsx`).exports.find(e=>e.kind==='default').localName,`${name}Detail`);
   const queries=item(`${prefix}data/${lower}.queries.ts`);
   for(const e of [`${lower}Api`,`useGet${name}Query`,`useAdd${name}Mutation`,`useSave${name}Mutation`,`useDelete${name}Mutation`])assert(queries.exports.some(s=>s.name===e),e);
   const refs=before.filter(f=>f.imports.some(i=>i.resolved===model.path));
   assert.equal(refs.length,6);
   assert.equal(model.hash,crypto.createHash('sha256').update(read(path.join(root,model.path)).replace(/^\uFEFF/,'')).digest('hex'));
 }
 const contract=JSON.parse(read('Server/Templates/SmartOffice/Configuration/target-consumers.json'));
 assert.equal(contract.baselineHash,crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex'));
 let references=0;
 for(const impact of contract.impact) {
   const actual=before.flatMap(f=>f.imports.filter(i=>i.resolved===impact.path).map(i=>({consumerPath:f.path,originalSpecifier:i.specifier,kind:i.kind,sourceHash:f.hash})));
   assert.deepEqual(impact.references.map(JSON.stringify).sort(),actual.map(JSON.stringify).sort());references+=actual.length;
 }
 assert.equal(references,23);
 const original='client/src/modules/departments/pages/DepartmentDetail.tsx';
 const destination='client/src/modules/departments/pages/DepartmentRenamed.tsx';
 fs.renameSync(path.join(root,original),path.join(root,destination));
 fs.appendFileSync(path.join(root,destination),'\n// developer modification\n');
 const changed=inventory();
 assert(!changed.some(f=>f.path===original));
 const namedDefault=f=>f.exports.some(e=>e.name==='default'&&e.localName==='DepartmentDetail');
 assert.deepEqual(changed.filter(namedDefault).map(f=>f.path),[destination]);
 assert.notEqual(changed.find(f=>f.path===destination).hash,item(original).hash);
 fs.copyFileSync(path.join(root,destination),path.join(root,'client/src/modules/departments/pages/DuplicateDepartment.tsx'));
 assert.equal(inventory().filter(namedDefault).length,2);
 console.log('PASS actual TypeScript AST helper: 884 source files; reviewed model and destructured query exports, named default exports, exact hashes, six consumers per model, 23 pinned reference specifiers and hashes, modified move and duplicate candidates.');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
