const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-gmg-phase1-'));
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--outDir', out,
    'src/model/index.ts', 'src/model/standardModuleCandidates.ts', 'src/model/designerDocumentSerializer.ts', 'src/model/designerGridSettings.ts'], {stdio:'inherit'});
  const { selectDesignerTableIds, toDesignerSchema } = require(path.join(out, 'model/databaseMetadata.js'));
  const { selectStandardModuleCandidates } = require(path.join(out, 'model/standardModuleCandidates.js'));
  const { createDoc, initializeTabControl, makePage } = require(path.join(out, 'model/index.js'));
  const { serializeDesignerDocument } = require(path.join(out, 'model/designerDocumentSerializer.js'));
  const { newGridSettings, settingsFromCatalog } = require(path.join(out, 'model/designerGridSettings.js'));
  const tables = [
    {tableId:9100,tableName:'Designation',primaryKeyColumnId:91001,tableLabel:'Designation',softDeleteColumnName:null,isStandardGridSource:true},
    {tableId:9200,tableName:'Grade',primaryKeyColumnId:92001,tableLabel:'Grade',softDeleteColumnName:null,isStandardGridSource:true},
    {tableId:9300,tableName:'ProtectedFixture',primaryKeyColumnId:93001,tableLabel:'Protected',softDeleteColumnName:null,isStandardGridSource:false}
  ];
  assert.deepEqual(selectDesignerTableIds(tables), [9100,9200,9300]);
  assert.deepEqual(selectDesignerTableIds(tables, '  '), [9100,9200,9300]);
  assert.deepEqual(selectDesignerTableIds(tables, '9200,9100'), [9200,9100]);
  const page = (id, table, key, root='Page', active=true) => ({PageID:id,PrimaryTableID:table,PageKey:key,LayoutType:root,IsActive:active});
  const pages = [page(2501,9100,'designation'),page(2502,9200,'grade'),page(2503,9300,'protected'),page(2504,9100,'popup','Popup'),page(2505,9100,'inactive','Page',false)];
  assert.deepEqual(selectStandardModuleCandidates(pages,tables,[]).map(p=>p.PageKey),['designation','grade']);
  assert.deepEqual(selectStandardModuleCandidates(pages,tables,['designation']).map(p=>p.PageKey),['grade']);
  const historicalKeys=['countries','departments'];
  assert.deepEqual(selectStandardModuleCandidates([
    page(1100,9100,'designation'),page(1700,9200,'grade'),page(7777,9100,'departments'),page(7778,9100,'DEPARTMENTS')
  ],tables,historicalKeys).map(p=>p.PageKey),['designation','grade'],
    'Reused historical numbers remain eligible; reference keys stay protected after moving Pages');
  for (const table of tables.slice(0,2)) {
    const columns = [
      {tableId:table.tableId,columnId:table.primaryKeyColumnId,columnName:'Id',dataType:'integer',fieldName:null,controlType:null,includedInForm:false},
      {tableId:table.tableId,columnId:table.primaryKeyColumnId+1,columnName:'Name',dataType:'text',fieldName:'name',controlType:'TXT',includedInForm:true,columnHeader:'Name'},
      {tableId:table.tableId,columnId:table.primaryKeyColumnId+2,columnName:'EffectiveDate',dataType:'date',fieldName:'effectiveDate',controlType:'DAT',includedInForm:true,columnHeader:'Effective date'}
    ];
    const schema = toDesignerSchema(table, columns);
    const document = createDoc(schema);
    document.pages.push(initializeTabControl(makePage(table.tableName),schema,table.tableId));
    document.pages[0].tabs[0].visible=false;
    const saved = serializeDesignerDocument(document);
    assert.equal(saved.AppGrids[0].ExecutionMode,'Standard');
    assert.equal(saved.AppGrids[0].ExecutionRouteKey,null);
    assert(saved.AppGrids[0].GridID<0);
    assert.equal(saved.AppTabs.Tabs[0].IsVisible,false);
    assert(saved.AppLayoutMappings.some(row=>row.ColumnID===columns[2].columnId));
    // Existing specialized references remain exact, including non-null route and external identity.
    const entry = {Grid:{GridID:1041,TableID:table.tableId,RowIdColumnId:table.primaryKeyColumnId,OpenTabId:100,SchemaVersion:7,ExecutionMode:'Specialized',ExecutionRouteKey:'LiveSpecialized'},
      Columns:newGridSettings(schema.tables[0]).columns.map(c=>({...c,GridID:1041})),
      Sources:[{SourceID:1024,GridID:1041,TableID:table.tableId,ParentSourceId:null,RelationId:null}]};
    document.pages[0].tabs[0].children[0].gridSettings=settingsFromCatalog(entry);
    assert.deepEqual(serializeDesignerDocument(document).AppGrids[0],entry.Grid);
  }
  console.log('PASS: dynamic table discovery, optional explicit allowlist, independent Page candidates, hidden Parent Tab, new Standard execution metadata, existing specialized route roundtrip.');
  const read = f => fs.readFileSync(f,'utf8');
  const contains = (f, values) => values.forEach(v=>assert(read(f).includes(v),`${f}: missing ${v}`));
  contains('Server/Designer/Persistence/DesignerRepository.cs',['1042, 1999','DesignerSaveReceipt.Stamp','DesignerReadbackVerifier','CommitAsync']);
  contains('Server/Designer/Persistence/DesignerGridWriter.cs',['StandardGridSourcePolicy.ValidateNewGridAsync','@ExecutionMode, @ExecutionRouteKey','Existing grid execution routes cannot be changed']);
  contains('Server/Metadata/Persistence/MetadataWriteRepository.cs',['ValidateStandardSourceAsync','IsStandardGridSource=@IsStandardGridSource']);
  contains('Server/Compatibility/Repositories/FormSchemaReadRepository.cs',['LoadModuleMetadataAsync','sys.columns','sys.default_constraints','PhysicalEligibilitySql','IsolationLevel.Serializable']);
  contains('Server/Compatibility/Generation/Services/ProjectGenerationService.cs',['PrepareStandardContractAsync','ModuleContractResolver.Resolve','planner.PreviewStandardContract','STANDARD_RENDERERS_PENDING','REVIEWED_MODULE_PROTECTED','STATIC_MODULE_PROTECTED']);
  contains('Server/Compatibility/Generation/Planners/GenerationPlanner.cs',['PreviewStandardContract','ArtifactPathResolver.Resolve','BaselineBacked: standard is null']);
  contains('Server/CodeGeneration/Api/GenerationController.cs',['standard-contract/preview','PrepareStandardContractAsync']);
  console.log('PASS: source connectivity checks (not native execution).');
} finally {fs.rmSync(out,{recursive:true,force:true});}
