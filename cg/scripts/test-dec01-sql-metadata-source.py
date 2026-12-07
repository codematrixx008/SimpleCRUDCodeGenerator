"""Static Dec01 SQL metadata compatibility audit; not native generation or SQL execution."""
from pathlib import Path
import json, re, hashlib
root=Path(__file__).resolve().parents[1]
read=lambda p:(root/p).read_text(encoding='utf-8-sig')
base=root/'Server/Templates/SmartOffice/Skeleton/HRMS-Dec01/files/database'
readbase=lambda p:(base/p).read_text(encoding='utf-8-sig')
seed=readbase('SeedData/005_GridMetadata.sql')
assert re.search(r"\(8380,N'Department',83801,N'Departments',NULL,1\)",seed)
assert "(1011,8380,83801,1102,1,'Standard',NULL)" in seed
assert '(1011,1011,8380)' in seed
router=readbase('StoredProcedures/usp_Grid_Execute.sql')
assert "IF @Mode='Standard' AND @Route IS NULL" in router and 'EXEC dbo.usp_Grid_ExecuteCore' in router
options=readbase('StoredProcedures/SP_AppDropdownOptions_Get.sql')
assert "IF @source = N'Department'" in options and 'FROM dbo.Department' in options
assert (base/'Views/vw_AppColumnMetadata.sql').is_file()
assert (base/'StoredProcedures/usp_AppColumnMetadata_Get.sql').is_file()
print('PASS actual Dec01 standard grid, table source authorization, central Grid/DropdownOptions and metadata view/procedure contracts')
renderer=read('Server/Compatibility/Generation/Resolvers/SqlMetadataDeployment.cs')
wrapper=read('Server/Compatibility/Generation/Services/Dec01DepartmentMetadataReview.cs')
service=read('Server/Compatibility/Generation/Services/SqlGenerationService.cs')
# Match renderer's explicit presentation fields against actual target column declarations.
tables={p.name.split('_',1)[-1].removesuffix('.sql'):p for p in (base/'Tables').glob('*.sql')}
for table,fields in re.findall(r'(?:Update|UpsertProperties)\(statements, "(App\w+)", [^\n]*?, \[[^\]]*\], "([\w ]+)"\)',renderer):
    if table=='AppLayoutProperties': continue # existing Generator extension, absent in reference
    ddl=tables[table].read_text(encoding='utf-8-sig')
    assert all(re.search(r'\b'+f+r'\b',ddl,re.I) for f in fields.split()),(table,fields)
extfields=re.search(r'const string extensionFields = "([\w ]+)";',renderer)[1]
assert all(re.search(r'\b'+f+r'\b',readbase('Tables/AppColumnProperties.sql'),re.I) for f in extfields.split())
assert 'dec01Existing && extensionFields.Split' in renderer
assert 'dec01Existing && (replaceStructure' in renderer
assert 'IsStandardGridSource = 1' in renderer and "ExecutionMode = 'Standard' AND ExecutionRouteKey IS NULL" in renderer
assert 'Layout identities differ; structural migration required.' in renderer
assert 'Grid column identities differ; structural migration required.' in renderer
assert 'OBJECT_ID(N\'dbo.AppLayoutProperties\', N\'U\') IS NULL' in renderer
for guard in ["@TargetDatabase sysname = N''",'@ApproveMetadataUpdate bit = 0','DB_NAME() <> @TargetDatabase','BEGIN TRANSACTION','ROLLBACK TRANSACTION','sp_getapplock','SERIALIZABLE','sys.columns','is_primary_key']:
    assert guard in wrapper,guard
# Compare all physical column guards to the pinned Department DDL, including technical rowversion.
ddl=readbase('Tables/011_Department.sql')
expected={}
for name,kind,size,nullable in re.findall(r'^\s*(\w+)\s+(INT|NVARCHAR|BIT|DATETIME2|ROWVERSION)(?:\((\d+)\))?\s+(?:IDENTITY\(1,1\)\s+)?(NOT NULL|NULL)\b',ddl,re.M):
    type_id,length={'INT':(56,4),'NVARCHAR':(231,2*int(size or 0)),'BIT':(104,1),'DATETIME2':(42,7),'ROWVERSION':(189,8)}[kind]
    expected[name]=(type_id,length,int(nullable=='NULL'),int(name=='Id'))
actual={name:tuple(map(int,nums)) for name,*nums in re.findall(r"\(N'(\w+)',(\d+),(\d+),(\d+),(\d+)\)",wrapper)}
assert len(expected)==8 and actual==expected,(actual,expected)
assert 'scale = 3' in wrapper and 'DATETIME2(3)' in ddl
assert 'CREATE TABLE' not in wrapper and 'ALTER TABLE' not in wrapper
assert 'dec01Existing: true' in service and 'PreviewDec01DepartmentTable(snapshot, selection, ct)' in service
assert 'ValidateSql(path, content, ct)' in service
assert 'DEC01_METADATA_MANUAL_ONLY' in service
assert 'dec01-department-metadata/preview' in read('Server/CodeGeneration/Api/GenerationController.cs')
assert 'dec01-department-metadata/preview' in read('src/api/generationApi.ts')
assert 'Preview Department SQL Metadata (Dec01)' in read('src/components/generation/ProjectGenerationDialog.tsx')
assert 'Shared database: Final Save is sufficient' in read('src/components/generation/ProjectGenerationDialog.tsx')
fixture=json.loads(read('tests/fixtures/dec01-department/department.grid.snapshot.json'))
doc=fixture['Document']; assert len(fixture['Columns'])==7
parent,=doc['AppTabs']['Tabs']; assert not parent['IsVisible']
rows={r['LayoutID']:r for r in doc['AppLayoutMappings']}
placement,=[r for r in rows.values() if r['TabID']==parent['TabID']]
for child in doc['AppTabs']['ChildTabs']:
    row,=[r for r in rows.values() if r['TabID']==child['TabID']]
    assert row['ParentLayoutID']==placement['LayoutID']
assert len(doc['AppGridColumns'])==6
print('PASS existing metadata renderer columns against Dec01 DDL, guarded manual update, mandatory hidden Parent fixture, 7 core / 6 grid rows, review API/UI wiring')
print('NOTE: no C# execution, SQL parser or SQL Server execution in this audit.')
