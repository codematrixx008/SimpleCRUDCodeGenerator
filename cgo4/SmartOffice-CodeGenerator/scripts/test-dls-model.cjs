/* Strict dependency-free models: no SQL or HTTP runtime. */
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'cg-dls-'));
try {
 execFileSync(process.execPath,[process.env.TSC_PATH||require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/relatedMetadataDraftState.ts','src/model/mergeLoadedDesignerDocument.ts'],{stdio:'inherit'});
 const load=n=>require(path.join(out,'model',n+'.js'));
 const {sameDocument}=load('metadataChanges');
 const {parseRelatedDraft:parse,relatedDraftPending:pending,relatedDraftAlreadyCommitted:committed}=load('relatedMetadataDraftState');
 const a={tableId:8380,columnId:83802,columnName:'Name',dataType:'text',columnHeader:'Name'},b={...a,columnId:83803,columnName:'Code',columnHeader:'Code'};
 const reverse=v=>Object.fromEntries(Object.entries(v).reverse());
 const draft=(original,value)=>parse(JSON.stringify({original,value}),'columns',8380);
 assert(sameDocument(a,reverse(a)));assert(!sameDocument([a,b],[b,a]));assert(!sameDocument(a,{...a,columnHeader:null}));assert(!sameDocument(a,{...a,extra:null}));
 assert(!pending(draft([a,b],[reverse(b),reverse(a)])));
 const changed={...a,columnHeader:'Edited'};const d=draft([a,b],[changed,b]);assert(pending(d));assert(!committed(d,[],[a,b]));assert(committed(d,[],[changed,{...b,columnHeader:'Unrelated later edit'}]));assert(!committed(d,[],[a,b]));
 assert(!committed(draft([a,b],[a]),[],[a]));assert(!committed(draft([a],[a,{...b,columnId:0}]),[],[a,b]));
 assert.throws(()=>parse('{bad','columns',8380));assert.throws(()=>draft([a],[{...a,tableId:42}]));assert.throws(()=>draft([a],[a,a]));assert.throws(()=>draft([a],[{...a,choiceGroup:'legacy'}]));
 const t={tableId:8380,tableName:'Department',tableLabel:'Departments'},pk={columnId:0,tableId:8380},next={...t,tableLabel:'Updated'};
 const td=parse(JSON.stringify({original:{table:t,primaryColumn:pk},value:{table:next,primaryColumn:pk}}),'table',8380);
 assert(pending(td));assert(!committed(td,[t],[]));assert(committed(td,[next],[]));
 assert.throws(()=>parse(JSON.stringify({original:{table:t,primaryColumn:pk},value:{table:{...next,tableId:42},primaryColumn:pk}}),'table',8380));
 console.log('PASS DLS strict models: canonical object comparison, significant array order for layouts, row-order-insensitive global drafts, real edits, stale committed readback, unrelated changes, deletion/staged registration protection, malformed/duplicate/cross-table/legacy data and AppTables.');
}finally{fs.rmSync(out,{recursive:true,force:true});}
