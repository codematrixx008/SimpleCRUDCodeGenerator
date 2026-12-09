// Country and Department share the same committed layout snapshot for both artifacts.
// SQL identity allocation is simulated; this test does not execute the C# engine.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-pair-'));
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const native = process.argv.includes('--native');
const pair = [
  { key: 'countries', title: 'Country', tableId: 8400, fields: ['isoCode', 'name', 'isActive'], component: 'CountryDetailForm', schema: 'country.schema.ts', schemaExport: 'COUNTRY_FORM_SCHEMA' },
  { key: 'departments', title: 'Department', tableId: 8380, fields: ['code', 'name', 'cityName', 'category', 'isActive'], component: 'DepartmentDetailForm', schema: 'department.schema.ts', schemaExport: 'DEPARTMENT_FORM_SCHEMA' },
];
const dir = 'tests/fixtures/reference-pair';
const save = (name, value) => fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(value, null, 2)+'\n');
const parse = (file, kind) => {const f=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,kind);assert.equal(f.parseDiagnostics.length,0,file);return f;};
function literal(n) {
  if (ts.isStringLiteral(n)) return n.text;
  if (ts.isNumericLiteral(n)) return Number(n.text);
  if (n.kind===ts.SyntaxKind.TrueKeyword) return true;
  if (n.kind===ts.SyntaxKind.FalseKeyword) return false;
  if (n.kind===ts.SyntaxKind.NullKeyword) return null;
  if (ts.isArrayLiteralExpression(n)) return n.elements.map(literal);
  if (ts.isObjectLiteralExpression(n)) return Object.fromEntries(n.properties.map(p=>[p.name.text,literal(p.initializer)]));
  throw Error(`Unexpected literal ${n.getText()}`);
}
function fields(file, exportName) {const f=parse(file,ts.ScriptKind.TS);return literal(f.statements.filter(ts.isVariableStatement).flatMap(s=>s.declarationList.declarations).find(v=>v.name.getText()===exportName).initializer);}
function controls(file) {
  const source = parse(file, ts.ScriptKind.TSX);
  const result = [];
  function visit(node) {
    if (ts.isJsxSelfClosingElement(node)) {
      const field = node.attributes.properties.find(property =>
        ts.isJsxAttribute(property) && property.name.getText() === 'fieldName');
      if (field) {
        for (const property of node.attributes.properties) {
          assert(ts.isJsxAttribute(property), 'Unexpected control spread');
          if (property === field) continue;
          // Current reviewed Department controls forward the existing disabled prop.
          assert.equal(property.name.getText(), 'disabled');
          assert(ts.isJsxExpression(property.initializer) && ts.isIdentifier(property.initializer.expression));
          assert.equal(property.initializer.expression.text, 'disabled');
        }
        result.push([node.tagName.getText(), ts.isStringLiteral(field.initializer)
          ? field.initializer.text : literal(field.initializer.expression)]);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}
const byName = (a,b)=>a.ColumnName.localeCompare(b.ColumnName);
try {
  execFileSync(process.execPath,[compiler,'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/designerDocumentSerializer.ts','src/model/designerDocumentDeserializer.ts','src/model/databaseMetadata.ts'],{stdio:'inherit'});
  const {serializeDesignerDocument}=require(path.join(out,'model/designerDocumentSerializer.js'));
  const {deserializeDesignerDocument}=require(path.join(out,'model/designerDocumentDeserializer.js'));
  const {toDesignerSchema,parseDesignerTableIds,selectDesignerTableIds}=require(path.join(out,'model/databaseMetadata.js'));
  const {makeChild,makeSection}=require(path.join(out,'model/factory.js'));
  assert.deepEqual(parseDesignerTableIds(),pair.map(p=>p.tableId));
  assert.deepEqual(selectDesignerTableIds(pair.map(p=>({tableId:p.tableId})),fs.readFileSync('.env.example','utf8').match(/^VITE_DESIGNER_TABLE_IDS=(.*)$/m)[1]),pair.map(p=>p.tableId));
  fs.mkdirSync(dir,{recursive:true});
  const snapshots=pair.map(p=>read(`tests/fixtures/form-tsx/${p.key}.json`));
  const tables={tables:pair.flatMap((p,i)=>toDesignerSchema({tableId:p.tableId,tableName:p.title,tableLabel:p.title,primaryKeyColumnId:p.tableId*10+1,softDeleteColumnName:null},snapshots[i].Columns.map(c=>Object.fromEntries(Object.entries(c).map(([k,v])=>[k[0].toLowerCase()+k.slice(1),v])))).tables)};
  const projection=structuredClone(snapshots[0].Document);
  // Distinct fixture IDs for the two pages; retain reviewed section/layout IDs.
  const second=structuredClone(snapshots[1].Document);
  const remap=(x,k='')=>Array.isArray(x)?x.map(v=>remap(v)):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([key,v])=>[key,remap(v,key)])):typeof x==='number'&&x<100&&/^(PageID|TabID|LayoutID|ParentLayoutID)$/.test(k)?x+100:x;
  const d2=remap(second);d2.AppLayoutMappings.forEach(r=>r.ClientKey='department-'+r.ClientKey);d2.AppLayoutMappings.find(r=>r.LayoutType==='Page').PositionIndex=1;d2.AppPages[0].SortOrder=1;
  projection.Revisions={'1':'fixture-revision','101':'fixture-revision'};
  for(const k of ['AppPages','AppSections','AppLayoutMappings','AppLayoutProperties','AppGrids','AppGridColumns','AppGridSources','ToolbarActions'])projection[k].push(...d2[k]);
  for(const k of ['Tabs','ChildTabs'])projection.AppTabs[k].push(...d2.AppTabs[k]);
  projection.AppColumns.DbColumns.push(...d2.AppColumns.DbColumns);
  const initial=deserializeDesignerDocument(projection,tables);
  initial.pages.forEach((page,i)=>{page.name=pair[i].title;page.pageTitle=pair[i].title;const parent=page.tabs[0];parent.name=pair[i].title;const detail=parent.children[0];detail.index=1;const list=makeChild(parent.id,{name:'List'},0,'List');list.id=`reference-${pair[i].key}-list`;parent.children=[list,detail];});
  const draft=JSON.parse(JSON.stringify(serializeDesignerDocument(initial)));
  // Simulate allocation, not real SQL: map negative temporary IDs into valid distinct ranges.
  const alloc=(x,k='')=>Array.isArray(x)?x.map(v=>alloc(v)):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([key,v])=>[key,alloc(v,key)])):typeof x==='number'&&x<0&&/^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId)$/.test(k)?(k==='GridID'?1500-x:200000-x):x;
  const allocVariant=(x,k='')=>Array.isArray(x)?x.map(v=>allocVariant(v)):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([key,v])=>[key,allocVariant(v,key)])):typeof x==='number'&&x<0&&/^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId)$/.test(k)?(k==='GridID'?1700-x:300000-x):x;
  const committed=alloc(draft);const restored=deserializeDesignerDocument(committed,tables);
  const again=JSON.parse(JSON.stringify(serializeDesignerDocument(restored)));
  for(const k of ['AppLayoutMappings','AppPages','AppGridColumns','AppGrids','Revisions'])assert.deepEqual(again[k],committed[k],k);
  if(!native)save('two-page-committed', {Document:committed,Columns:snapshots.flatMap(s=>s.Columns)});
  const variants=[];
  for(const [i,p] of pair.entries()) {
    const page=restored.pages[i], detail=page.tabs[0].children[1], section=detail.sections[0];
    const lookup=new Map(snapshots[i].Columns.map(c=>[c.ColumnId,c.FieldName]));
    assert.deepEqual(section.controls.map(c=>lookup.get(c.columnId)),p.fields);
    assert.deepEqual(section.controls.map(c=>[c.row,c.col,c.rowSpan,c.colSpan]),p.fields.map((_,j)=>[j,0,1,4]));
    const pageId=committed.AppPages[i].PageID, childId=restored.persistence.identities[detail.id].entityId;
    const schemaPath=`generated/reference-fixtures/${p.schema}`, formPath=`generated/form-tsx-reference/${p.key}/${p.component}.tsx`;
    const expectedFields=fields(`tests/fixtures/generation/${p.key}.reference.ts`,p.schemaExport).sort(byName);
    assert.deepEqual(fields(schemaPath,p.schemaExport).sort(byName),expectedFields);
    assert.deepEqual(fields(schemaPath,p.schemaExport).map(f=>f.ColumnName),p.fields);
    const originalControls=controls(`tests/fixtures/form-tsx/${p.key}.reference.tsx`);
    assert.deepEqual(controls(formPath),originalControls);assert.deepEqual(originalControls.map(x=>x[1]),p.fields);
    assert.equal(committed.AppLayoutMappings.filter(r=>r.LayoutType==='Control'&&r.ParentLayoutID===restored.persistence.identities[section.id].layoutId).length,p.fields.length);
    if(native){const nativeDir=`generated/native-reference-pair/${p.key}`;assert.deepEqual(fields(`${nativeDir}/${p.schema}`,p.schemaExport),fields(schemaPath,p.schemaExport));assert.deepEqual(controls(`${nativeDir}/${p.component}.tsx`),originalControls);}
    variants.push({key:p.key,pageId,childTabId:childId,expectedRevision:committed.Revisions[String(pageId)],schema:p.schema,form:p.component+'.tsx',fields:p.fields});
    console.log(`PASS ${p.title}: List/Detail hierarchy, stable layout IDs, sequence and geometry, ${p.fields.length} schema fields and TSX controls match original`);
    // Symmetric custom layout and multiple section checks from actual Designer serialization.
    for(const mode of ['explicit-grid','two-sections']){
      const changed=deserializeDesignerDocument(committed,tables), page=changed.pages[i], s=page.tabs[0].children[1].sections[0];
      page.layoutUnits=12;s.columns=6;s.colSpan=6;s.rowSpan=p.fields.length;s.autoHeight=false;
      if(mode==='explicit-grid'){
        s.row=1;s.col=2;s.controls.forEach((c,j)=>{c.row=j+2;c.col=0;c.rowSpan=1;c.colSpan=6;});
        Object.assign(s.controls[0],{row:0,col:0,rowSpan:2,colSpan:3});Object.assign(s.controls[1],{row:0,col:3,rowSpan:1,colSpan:3});
      }else{
        s.controls.forEach((c,j)=>Object.assign(c,{row:j,col:0,rowSpan:1,colSpan:6}));
        const second=makeSection({name:p.title+' Additional'},1,'Detail');second.id=`reference-${p.key}-section`;second.columns=6;second.row=0;second.col=6;second.colSpan=6;second.rowSpan=1;second.controls=[s.controls.pop()];Object.assign(second.controls[0],{index:0,row:0,col:0,rowSpan:1,colSpan:6});page.tabs[0].children[1].sections.push(second);
      }
      const stored=allocVariant(JSON.parse(JSON.stringify(serializeDesignerDocument(changed))));
      const reload=deserializeDesignerDocument(stored,tables);
      assert.deepEqual(JSON.parse(JSON.stringify(serializeDesignerDocument(reload))).AppLayoutMappings,stored.AppLayoutMappings);
      const sectionControls=reload.pages[i].tabs[0].children[1].sections.flatMap(x=>x.controls);
      assert.deepEqual(sectionControls.map(c=>lookup.get(c.columnId)),p.fields);
      if(!native)save(`${p.key}-${mode}`,{Document:stored,Columns:snapshots.flatMap(s=>s.Columns)});
      variants.push({key:`${p.key}-${mode}`,pageId,childTabId:childId,expectedRevision:stored.Revisions[String(pageId)],schema:p.schema,form:p.component+'.tsx',fields:p.fields});
      if(native){const nativeDir=`generated/native-reference-pair/${p.key}-${mode}`;assert.deepEqual(fields(`${nativeDir}/${p.schema}`,p.schemaExport),fields(schemaPath,p.schemaExport));assert.deepEqual(controls(`${nativeDir}/${p.component}.tsx`),originalControls);const code=fs.readFileSync(`${nativeDir}/${p.component}.tsx`,'utf8');assert(code.includes(mode==='explicit-grid'?"gridRow: '1 / span 2'":"gridColumn: '7 / span 6'"));}
      console.log(`PASS ${p.title} ${mode}: committed layout round-trip and retained field order`);
    }
  }
  if(!native)save('cases',variants);else assert.deepEqual(read(`${dir}/cases.json`),variants);
  console.log(`PASS reference pair: 2 modules, 8 fields, 4 custom layout checks, 6 paired artifact scenarios${native?' including native artifact comparison':' (offline; native pending)'}.`);
} finally {fs.rmSync(out,{recursive:true,force:true});}
