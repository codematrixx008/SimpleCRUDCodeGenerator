// Independent reference renderer/checker. Does not execute C# or Scriban.
// --native checks files produced by the native test harness instead.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
const native = process.argv.includes('--native');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const targets = read('Server/Templates/SmartOffice/form-tsx-targets.json');
const schemas = read('Server/Templates/SmartOffice/targets.json');
const fixtures = 'tests/fixtures/form-tsx';
const out = native ? 'generated/native-form-tsx' : 'generated/form-tsx-reference';
const components = {TXT: 'BsInputControl', CHK: 'BsCheckboxControl', DRP: 'BsDropdownControl', DDL: 'BsDropdownControl', MCB: 'BsDropdownControl'};
const q = JSON.stringify;
const g = row => [row.RowNo, row.ColumnNo, row.RowSpan, row.ColSpan];
const place = row => `gridRow: '${row.RowNo} / span ${row.RowSpan}', gridColumn: '${row.ColumnNo} / span ${row.ColSpan}'`;
function checkGeometry(rows, width) {
  const occupied = new Set();
  for (const row of rows) {
    const [r,c,rs,cs] = g(row);
    assert([r,c,rs,cs].every(x => Number.isInteger(x) && x >= 1));
    assert(c + cs - 1 <= width);
    for (let y=r;y<r+rs;y++) for (let x=c;x<c+cs;x++) {const k=`${y}:${x}`;assert(!occupied.has(k));occupied.add(k);}
  }
}
function plan(name, target) {
  const {Document:d,Columns:cols} = read(`${fixtures}/${name}.json`);
  const columnById = new Map(cols.map(c=>[c.ColumnId,c]));
  const config = id => d.AppLayoutProperties.find(p=>p.LayoutID===id)?.Settings || {};
  const children = id => d.AppLayoutMappings.filter(p=>p.ParentLayoutID===id).sort((a,b)=>a.PositionIndex-b.PositionIndex || a.LayoutID-b.LayoutID);
  const root = d.AppLayoutMappings.find(p=>p.LayoutType==='Page');
  const child = children(children(root.LayoutID)[0].LayoutID)[0];
  const width = config(root.LayoutID).LayoutUnits ?? 8;
  const placements = children(child.LayoutID);
  checkGeometry(placements,width);
  const sections = placements.map(p=>{
    const def=d.AppSections.find(s=>s.SectionID===p.SectionID);
    assert.equal(def.SectionType,'Form'); assert(def.IsVisible);
    const inner=config(p.LayoutID).SectionColumns ?? width;
    const rows=children(p.LayoutID);checkGeometry(rows,inner);
    const controls=rows.map(row=>{const c=columnById.get(row.ColumnID);assert(c && components[c.ControlType]);return {row,field:c.FieldName,component:components[c.ControlType]};});
    return {p,def,inner,controls,baseline:def.SectionName===target.sectionName&&def.SectionID===target.sectionId&&p.LayoutID===target.layoutId,
      stack:rows.every((row,i)=>JSON.stringify(g(row))===JSON.stringify([i+1,1,1,inner]))};
  });
  const flow=sections.length===1&&sections[0].p.RowNo===1&&sections[0].p.ColumnNo===1&&(sections[0].p.RowSpan===1||config(sections[0].p.LayoutID).AutoHeight)&&sections[0].p.ColSpan*12%width===0;
  return {width,sections,flow};
}
function reference(target,p) {
  const schema = schemas.find(s=>s.schemaExport===target.schemaExport);
  const imp = '../config/'+path.basename(schema.relativePath,'.ts');
  const imports=new Set(['BsFieldScope','BsSectionForm','useBsMessages']);
  if(p.flow){imports.add('BsPageColumns');imports.add('BsPageColumn');}
  for(const s of p.sections)for(const c of s.controls)imports.add(c.component);
  const out=[`import { ${target.schemaExport} } from ${q(imp)};`, `import { ${[...imports].sort().join(', ')} } from 'my-bs-controls';`];
  if(p.sections.some(s=>s.baseline))out.push("import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';");
  out.push('',`export function ${target.componentName}(${target.supportsDisabled ? "{ disabled = false }: { disabled?: boolean } = {}" : ""}) {`,'  const t = useBsMessages();','  return (',`    <BsFieldScope schema={${target.schemaExport}} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>`,p.flow?'      <BsPageColumns layout="grid">':`      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(${p.width}, minmax(0, 1fr))', gap: '12px', alignItems: 'start' }}>`);
  for(const s of p.sections){
    if(p.flow)out.push(`        <BsPageColumn xl={${s.p.ColSpan*12/p.width}}>`);
    const props=[`title={t(${q(s.def.SectionTitle===target.title?target.titleKey:s.def.SectionTitle)}, ${q(s.def.SectionTitle)})}`,`sectionId={${q(s.def.SectionName)}}`,s.baseline?`{...getSectionMetadata(${q(s.def.SectionName)})}`:`appSectionId={${s.def.SectionID}} layoutId={${s.p.LayoutID}}`,s.def.IsCollapsible?'collapsible':'collapsible={false}',s.def.DefaultExpanded?'defaultOpen':'defaultOpen={false}','keepMounted','bodyClassName="app-section-fields"'];
    if(!p.flow)props.push(`style={{ ${place(s.p)}, minWidth: 0 }}`);
    if(!s.stack)props.push(`bodyStyle={{ gridTemplateColumns: 'repeat(${s.inner}, minmax(0, 1fr))' }}`);
    out.push('          <BsSectionForm',...props.map(x=>'            '+x),'          >');
    for(const c of s.controls){const tag=`<${c.component} fieldName={${q(c.field)}}${target.supportsDisabled ? " disabled={disabled}" : ""} />`;out.push('            '+(s.stack?tag:`<div style={{ ${place(c.row)}, minWidth: 0 }}>${tag}</div>`));}
    out.push('          </BsSectionForm>');if(p.flow)out.push('        </BsPageColumn>');
  }
  out.push(p.flow?'      </BsPageColumns>':'      </div>','    </BsFieldScope>','  );','}','');return out.join('\n');
}
function parse(source){const f=ts.createSourceFile('form.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.deepEqual(f.parseDiagnostics.map(d=>d.messageText),[]);return f;}
function attr(n,key){const a=n.attributes.properties.find(x=>ts.isJsxAttribute(x)&&x.name.getText()===key);if(!a)return undefined; if(!a.initializer)return true;if(ts.isStringLiteral(a.initializer))return a.initializer.text;if(ts.isJsxExpression(a.initializer)){const e=a.initializer.expression;if(ts.isStringLiteral(e))return e.text;if(ts.isNumericLiteral(e))return Number(e.text);if(e.kind===ts.SyntaxKind.TrueKeyword)return true;if(e.kind===ts.SyntaxKind.FalseKeyword)return false;return e.getText();}return a.initializer.getText();}
function details(src){const f=parse(src), fields=[], sections=[], wrappers=[], imports=[];let exp;function walk(n){if(ts.isFunctionDeclaration(n)&&n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword))exp=n.name.text;if(ts.isImportDeclaration(n))imports.push(n.moduleSpecifier.text);if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){const tag=n.tagName.getText();const field=attr(n,'fieldName');if(field){const disabled=attr(n,'disabled');fields.push([tag,field]);assert.deepEqual(n.attributes.properties.map(p=>p.name.getText()),disabled===undefined?['fieldName']:['fieldName','disabled']);if(disabled!==undefined)assert.equal(disabled,'disabled');}if(tag==='BsSectionForm')sections.push([attr(n,'sectionId'),attr(n,'collapsible'),attr(n,'defaultOpen'),attr(n,'keepMounted'),attr(n,'bodyClassName')]);if(tag==='BsFieldScope')wrappers.push([tag,attr(n,'schema')]);if(tag==='BsPageColumns')wrappers.push([tag,attr(n,'layout')]);if(tag==='BsPageColumn')wrappers.push([tag,attr(n,'xl')]);}ts.forEachChild(n,walk);}walk(f);return {exp,fields,sections,wrappers,imports:[...new Set(imports)].sort()};}
for(const target of targets){
 const mod=target.relativePath.split('/')[3];
 const names=mod==='departments'?[mod,mod+'-explicit-grid',mod+'-two-sections']:[mod];
 for(const name of names){
  const p=plan(name,target), folder=`${out}/${name}`, file=`${folder}/${target.componentName}.tsx`;
  if(!native){fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(file,reference(target,p));}
  const content=fs.readFileSync(file,'utf8'), actual=details(content), original=details(fs.readFileSync(mod==='departments'?'tests/fixtures/dec01-department/DepartmentDetailForm.reference.tsx':`${fixtures}/${mod}.reference.tsx`,'utf8'));
  assert.equal(actual.exp,target.componentName);
  if(target.supportsDisabled){assert(content.includes("{ disabled = false }: { disabled?: boolean } = {}"));assert.equal((content.match(/disabled=\{disabled\}/g)||[]).length,actual.fields.length);}else{assert(!content.includes("disabled={disabled}"));}
  assert.deepEqual(actual.fields,p.sections.flatMap(s=>s.controls.map(c=>[c.component,c.field])));
  if(name===mod){assert.deepEqual(actual,original);}
  else {for(const s of p.sections){assert(content.includes(place(s.p)));for(const c of s.controls)if(!s.stack)assert(content.includes(place(c.row)));}assert(!actual.wrappers.some(w=>w[0]==='BsPageColumn'));}
  assert(!content.includes('IsRequired')&&!content.includes('maxLength')&&!content.includes('onSave'));
  console.log(`PASS ${native?'native output':'offline fixture'} ${name}: ${actual.fields.length} controls; ${p.sections.length} section(s)`);
 }
}
