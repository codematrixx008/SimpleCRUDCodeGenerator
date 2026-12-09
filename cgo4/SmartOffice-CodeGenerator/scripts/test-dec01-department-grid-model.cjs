// Offline oracle: actual template substitutions and strict TS compilation; native C# is separate.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const dir = 'tests/fixtures/dec01-department/';
const read = p => fs.readFileSync(p, 'utf8');
const json = p => JSON.parse(read(p));
const normalize = s => s.replace(/\r\n/g, '\n').trimEnd()+'\n';
const snapshot = json(dir+'department.grid.snapshot.json');
const doc = snapshot.Document;
const c = json('Server/Templates/SmartOffice/typescript-model-targets.json').find(x=>x.tableId===8380);
const registration = json('Server/Templates/SmartOffice/react-list-targets.json').find(x=>x.tableId===8380);
const map = {text:'string',integer:'number',boolean:'boolean',datetime:'string'};
function model(s) {
  const fields = [...c.formFields,...c.entityFields];
  const cols = s.Columns.filter(x=>x.TableId===c.tableId);
  assert.deepEqual(cols.map(x=>x.ColumnId).sort(),fields.map(x=>x.columnId).sort());
  function field(f) {
    const col = cols.find(x=>x.ColumnId===f.columnId);
    assert.equal(col.ColumnName,f.physicalName); assert.equal(col.DataType,f.dataType);
    if (col.FieldName) assert.equal(col.FieldName,f.fieldName);
    return `  ${f.fieldName}: ${map[col.DataType]}${f.nullable?' | null':''};`;
  }
  const form=c.formFields.map(field), entity=c.entityFields.map(field);
  if(c.hasRowVersion) entity.push('  rowVersion: string;');
  const defaults=c.formFields.map(f=>`${f.fieldName}: ${{emptyString:"''",true:'true',null:'null'}[f.defaultKind]}`).join(', ');
  return `export interface DepartmentFormValues {\n${form.join('\n')}\n}\n\nexport interface DepartmentEntity extends DepartmentFormValues {\n${entity.join('\n')}\n}\n\nexport type DepartmentCreateRequest = DepartmentFormValues;\nexport type DepartmentPatchRequest = Partial<DepartmentFormValues> & { rowVersion: string };\n\nexport function emptyDepartment(): DepartmentFormValues {\n  return { ${defaults} };\n}\n`;
}
const code = model(snapshot);
assert.equal(code,normalize(read(dir+'DepartmentModel.reference.ts')));
const changed = structuredClone(snapshot); changed.Columns.forEach(x=>x.IsRequired=!x.IsRequired); changed.Document.AppLayoutMappings=changed.Document.AppLayoutMappings.filter(x=>x.LayoutType!=='Control'); assert.equal(model(changed),code);
const ids=`export const ${registration.idsExport} = {\n  department: ${registration.pageId},\n  departmentList: ${registration.listTabId},\n  departmentDetail: ${registration.detailTabId},\n} as const;\n`;
assert.equal(ids,normalize(read(dir+'ids.reference.ts')));
assert.equal(registration.gridId,doc.AppGrids[0].GridID);
assert.equal(doc.AppGridSources[0].SourceID,registration.gridId);
assert.equal(doc.AppGrids[0].OpenTabId,registration.detailTabId);
assert.equal(doc.AppGridColumns.length,6); assert.equal(doc.AppGridColumns.filter(x=>x.IsHidden).length,1);
assert(!doc.AppGridColumns.some(x=>x.ColumnID===83807));
assert(doc.AppGridColumns.find(x=>x.ColumnID===83802).IsLink);
const template=read('Server/Templates/SmartOffice/React/Pages/list-page.tsx.sbn');
const imports=["import { BsDataGrid } from 'my-bs-controls/enterprise-grid';", "import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';", "import { useListSearchBridge } from '../../../framework/search/topNav';", 'import { DEPARTMENT_IDS } from \'../ids\';', "import { useDepartmentListPage } from '../hooks/useDepartmentListPage';"].join('\n');
const values={imports,module_name:'Department',ids_export:'DEPARTMENT_IDS',grid_key:'departmentList',detail_key:'departmentDetail',config_literal:"{{ mode: 'server-pagination', title: 'Departments', pageSize: 25, showToolbar: false }}"};
const list=normalize(template.replace(/\{\{ model\.([a-z_]+) \}\}/g,(_,k)=>{assert(Object.hasOwn(values,k),k);return values[k];}));
assert.equal(list,normalize(read(dir+'DepartmentList.reference.tsx')));
assert.equal(ts.createSourceFile('DepartmentList.tsx',list,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length,0);
assert(!list.includes('columns=')&&!list.includes('schema='));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dec01-model-'));
try {
 fs.writeFileSync(path.join(tmp,'DepartmentModel.ts'),code); fs.writeFileSync(path.join(tmp,'ids.ts'),ids);
 fs.writeFileSync(path.join(tmp,'consumer.ts'),`import { emptyDepartment, type DepartmentCreateRequest, type DepartmentPatchRequest, type DepartmentEntity } from './DepartmentModel';
import { DEPARTMENT_IDS } from './ids';
const create: DepartmentCreateRequest = emptyDepartment();
const entity: DepartmentEntity = {...create,id:1,createdUtc:'x',rowVersion:'AAAA'};
const patch: DepartmentPatchRequest = {rowVersion:entity.rowVersion,category:null};
const tab:1102 = DEPARTMENT_IDS.departmentDetail;
// @ts-expect-error rowVersion required
const missing: DepartmentPatchRequest = {name:'x'};
// @ts-expect-error non-null string
const bad: DepartmentCreateRequest = {...create,code:null};
// @ts-expect-error no technical fields in create
const technical: DepartmentCreateRequest = {...create,id:1};
`);
 execFileSync(process.execPath,[process.env.TSC_PATH||require.resolve('typescript/bin/tsc'),'--strict','--noEmit','--target','ES2022',path.join(tmp,'consumer.ts')],{stdio:'inherit'});
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
// Persist independent fixture outputs for the disposable integration audit (not native generation).
if (process.argv.includes('--integration-oracle')) {
 const root = 'generated/dec01-integration-oracle';
 fs.mkdirSync(root, {recursive:true});
 for (const [name,content] of [['DepartmentModel.ts',code],['DepartmentList.tsx',list]]) fs.writeFileSync(path.join(root,name),content);
}
if(process.argv.includes('--native')) for(const [name,expected] of [['DepartmentModel.ts',code],['ids.ts',ids],['DepartmentList.tsx',list]]) assert.equal(normalize(read('generated/dec01-native/'+name)),expected);
console.log('PASS exact Dec01 model, IDs and List text (offline oracle); strict TS compile and rowVersion/nullability checks; GridId preserved. No native C# claim.');
