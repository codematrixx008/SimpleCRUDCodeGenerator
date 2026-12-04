const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const root = path.resolve(__dirname, '../..');
const source = 'client/src/framework/';
const grid = 'client/packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/';
const api = 'server/ptsOffice.Api/Modules/';
const sql = 'database/StoredProcedures/';
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const load = relative => settingsTestLoader()(path.join(root, relative));
const { effectiveExportFormats, exportScopeKey } = load(source + 'export/exportPolicy.ts');
const { exportFilename } = load(source + 'export/exportFilename.ts');
const { readGridQueryResponse } = load(source + 'gridById/gridQuery.response.ts');
const formatIds = { csv:16, xlsx:108, pdf:109 };
const list = [1003,1004,1008,1009,1010,1011,1012,1013,1014,1015];
const sections = [1005,1006,1007,1019,1020];
const approved = [...list,...sections].sort((a,b)=>a-b);
const gridSource = {gridId:1005,contextIds:{employee:'1'},formats:['csv','xlsx','pdf'],allowSelected:true,allowAllMatching:true};

test('registered format intersection prevents options-dialog visibility bypass',()=>{
  assert.deepEqual(effectiveExportFormats(gridSource,[16,108,110],formatIds),['csv','xlsx']);
  assert.deepEqual(effectiveExportFormats(gridSource,[110,999],formatIds),[]);
  assert.deepEqual(effectiveExportFormats({...gridSource,formats:['pdf']},[16,108,109],formatIds),['pdf']);
  assert.deepEqual(effectiveExportFormats({...gridSource,allowSelected:false,allowAllMatching:false},undefined,formatIds),[]);
  assert.deepEqual(effectiveExportFormats({...gridSource,formats:undefined},undefined,formatIds),['csv','xlsx','pdf']);
});
test('snapshot scope is independent across page, owner, GridId and session',()=>{
  const key=exportScopeKey('page','account',4,1006,{entityTypeId:102,entityId:'1'});
  assert.equal(key,exportScopeKey('page','account',4,1006,{entityId:'1',entityTypeId:102}));
  for(const changed of [exportScopeKey('page2','account',4,1006,{entityTypeId:102,entityId:'1'}),exportScopeKey('page','account2',4,1006,{entityTypeId:102,entityId:'1'}),exportScopeKey('page','account',5,1006,{entityTypeId:102,entityId:'1'}),exportScopeKey('page','account',4,1019,{entityTypeId:102,entityId:'1'}),exportScopeKey('page','account',4,1006,{entityTypeId:102,entityId:'2'})]) assert.notEqual(key,changed);
});
test('filename parser prefers UTF-8 and strips path/control data',()=>{
  assert.equal(exportFilename(`attachment; filename=records.csv; filename*=UTF-8''%E0%A4%A8%E0%A4%BE%E0%A4%AE.csv`,'fallback.csv'),'नाम.csv');
  assert.equal(exportFilename('attachment; filename="../../safe.xlsx"','fallback.xlsx'),'safe.xlsx');
  assert.equal(exportFilename('attachment; filename="C:\\private\\records.pdf"','fallback.pdf'),'records.pdf');
  assert.equal(exportFilename(`attachment; filename*=UTF-8''%ZZ`,'fallback.csv'),'fallback.csv');
  assert.equal(exportFilename('attachment; filename=".."','fallback.csv'),'fallback.csv');
});
test('capability schema validates format and scope and preserves missing capability',()=>{
  const base = {GridId:1005,SchemaVersion:1,Data:{Rows:[],PageNumber:1,PageSize:1,TotalCount:0,TotalPages:0}};
  assert.equal(readGridQueryResponse(base,1005,false,83201).ExportCapabilities,undefined);
  assert.deepEqual(readGridQueryResponse({...base,ExportCapabilities:{Formats:['csv','pdf'],AllowSelected:false,AllowAllMatching:true}},1005,false,83201).ExportCapabilities,{Formats:['csv','pdf'],AllowSelected:false,AllowAllMatching:true});
  for(const capability of [{Formats:['xls']},{Formats:['csv','csv']},{Formats:[]},{AllowSelected:'false'},{AllowAllMatching:1}]) assert.throws(()=>readGridQueryResponse({...base,ExportCapabilities:capability},1005,false,83201));
});
test('canonical request preserves real owner/filter/selection/timezone and header language',()=>{
  const loader=settingsTestLoader({'my-bs-controls':{readTemporalKind:()=>undefined}});
  const {exportRequest,initialExportDates}=loader(path.join(root,source+'export/exportRequest.ts'));
  const context={...gridSource,selectedIds:['1','2'],query:{page:3,pageSize:10,search:'test',sort:[{columnId:'83203',direction:'asc'}],filters:{columns:{'83203':{selectedValues:['a']}},advanced:{id:'root',combinator:'and',rules:[]}},criteriaAdvanced:{id:'custom',combinator:'and',rules:[{id:'r',columnId:'83203',operator:'equals',value:'a'}]}}};
  const req=exportRequest(context,'Asia/Kolkata','xlsx',true,undefined,'hi');
  assert.equal(req.GridQuery.GridId,1005);assert.deepEqual(req.GridQuery.ContextIds,{employee:'1'});assert.equal(req.GridQuery.HeaderLanguage,'hi');assert.equal(req.GridQuery.TimeZone,'Asia/Kolkata');assert.equal(req.GridQuery.PageNumber,4);assert.equal(req.GridQuery.Criteria.Advanced.Rules[0].ColumnId,83203);assert.deepEqual(req.SelectedRowIds,['1','2']);assert.equal(req.GridQuery.ColumnIds,undefined);
  const all=exportRequest(context,'UTC','csv',false);assert.equal(all.Scope,'allMatching');assert.ok(!Object.hasOwn(all,'SelectedRowIds'));assert.ok(!Object.hasOwn(all.GridQuery,'HeaderLanguage'));
  assert.deepEqual(initialExportDates('Asia/Kolkata',new Date('2026-11-18T20:00:00Z')),{FromDate:'2026-11-13',ToDate:'2026-11-19'});
});
test('canonical C# and SQL streaming allowlists are exactly the 15 approved grids',()=>{
  const catalog=read(api+'Grids/Services/GridExportCatalog.cs');
  assert.deepEqual([...catalog.matchAll(/\[(\d+)\] = new\(/g)].map(m=>+m[1]).sort((a,b)=>a-b),approved);
  const core=read(sql+'001_USP_Grid_ExecuteCore.sql');
  const allow=core.match(/IF @Operation=N'ExportRows' AND @GridId NOT IN \(([^)]+)\)/)[1].split(',').map(Number);
  assert.deepEqual(allow,approved);assert.match(core,/Diagnostic or attachment exports are disabled/);assert.match(core,/Administration exports are not enabled/);assert.match(core,/Notification exports are disabled/);
});
test('five reviewed wrappers forward the streaming arguments to their original static core identity',()=>{
  const dispatch=read(sql+'USP_Grid_Execute.sql');
  for(const [name,id] of [['EmployeePhones',1005],['OwnerAddresses',1006],['AppChoiceGroup',1007],['OwnerDocuments',1019],['OwnerNotes',1020]]){
    const wrapper=read(sql+'USP_'+name+'Grid_Execute.sql');
    assert.match(wrapper,new RegExp(`@ExpectedGridId\\s*=\\s*${id}`));
    for(const arg of ['ExportDateColumnId','ExportFromUtc','ExportUntilUtc','ExportMaxRows']) assert.match(wrapper,new RegExp(`@${arg}\\s*=\\s*@${arg}`));
    const branch=dispatch.match(new RegExp(`IF @Route='${name}'[\\s\\S]*?RETURN;`))[0];
    assert.match(branch,/@ExportMaxRows=@ExportMaxRows/);assert.doesNotMatch(branch,/THROW/);
  }
});
test('original owner constraints and selected/limit projection remain enforced in source',()=>{
  const core=read(sql+'001_USP_Grid_ExecuteCore.sql');
  for(const predicate of ['r.employeeId=TRY_CONVERT(int,@EmployeeId)','r.entityTypeId=@EntityTypeId AND r.entityId=@EmployeeId','r.GroupId=@GroupId','r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId','AddressDirectory=1','OPENJSON(@SelectedIds)','@ExportMaxRows+1','ORDER BY e.Ord','q.']) assert.ok(core.includes(predicate),predicate);
  assert.match(read(api+'Exports/Controllers/ExportsController.cs'),/await owners.RequireGrid\(User, input.GridQuery, cancellationToken\)/);
  assert.match(read(api+'Exports/Models/ExportRequest.cs'),/GroupBy\(p => p.Name, StringComparer.OrdinalIgnoreCase\)/);
  assert.match(read(api+'Exports/Data/GridExportRowSource.cs'),/\+\+count > limit/);
});
test('existing dialog and authenticated transport remain common, with scope and stale-response safeguards',()=>{
  const hook=read(source+'export/useGridExport.ts');
  assert.match(hook,/getAccountSessionRevision\(\)/);assert.match(hook,/exportScopeKey/);assert.match(hook,/effectiveExportFormats/);assert.match(hook,/opened\?\.pageKey === scope/);
  const download=read(source+'export/downloadExport.ts');assert.match(download,/applicationApiUrl/);assert.match(download,/revision !== getAccountSessionRevision\(\)/);assert.match(download,/signal.throwIfAborted\(\)/);assert.match(download,/URL.revokeObjectURL/);
  const section=read(source+'gridById/useOwnerSectionGrid.tsx');assert.match(section,/useGridExport\(/);assert.match(section,/GridExportDialog/);assert.match(section,/downloadExportFormats/);
  const page=read('client/src/app/layout/workspace/AppWorkspace.tsx');assert.match(page,/app.pageGridActive/);assert.match(page,/downloadExportFormats/);
  assert.match(read(grid+'toolbar/BsGridToolbar.tsx'),/downloadExportFormats.includes\('pdf'\)/);
});
test('legacy JSON and reusable provider are deliberately retained until native parity',()=>{
  assert.match(read(api+'Grids/Controllers/GridController.cs'),/HttpPost\("export"\)/);
  assert.match(read(source+'gridById/AppGridByIdProvider.tsx'),/GridQueryProvider.export\(/);
  assert.match(read(sql+'001_USP_Grid_ExecuteCore.sql'),/IF @Operation=N'Export'/);
  assert.match(read(grid+'core/types.ts'),/exportRows\?/);
});
