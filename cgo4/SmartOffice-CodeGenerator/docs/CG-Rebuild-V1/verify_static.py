"""Source-level checks only. Does not execute C#, Scriban, SQL or production routes."""
from pathlib import Path
import re, shutil, subprocess, tempfile, xml.etree.ElementTree as ET
root = Path(__file__).resolve().parents[2]
server = root / 'Server'
engine = server / 'CodeGeneration'
assert len(list(engine.rglob('*.cs'))) == 22
catalog = (engine / 'Engine/TemplateCatalog.cs').read_text()
entries = re.findall(r'new\("([BR]\d{2})", "([^"\n]+)", "([^"\n]+)"\)', catalog)
assert len(entries) == 23 and len({e[0] for e in entries}) == 23
assert {"B05", "B07"} <= {e[0] for e in entries}
keys = set(re.findall(r'tokens.Add\("([^"\n]+)"', '\n'.join(p.read_text() for p in (engine / 'TokenBuilders').glob('*.cs'))))
keys |= set(re.findall(r'\["([^"\n]+)"\]\s*=', (engine / 'Engine/ModuleCodeGenerator.cs').read_text()))
pattern = re.compile(r'{{\s*(\w+)\s*}}')
for id, rel, path in entries:
    text = (server / 'Templates/StandardCrud' / rel).read_text()
    assert set(pattern.findall(text + path)) <= keys, (id, 'unknown tokens')
    assert path.startswith(('server/ptsOffice.Api/Modules/', 'client/src/modules/'))
    print('PASS static template and output-path token contract:', id)
project = ET.parse(server / 'CodeGenerator.Api.csproj')
assert any(x.get('Remove') == 'GeneratedOutput/**/*.cs' for x in project.iter('Compile'))
ET.parse(root / 'tests/CodeGenerator.Rebuild.Phase01/CodeGenerator.Rebuild.Phase01.csproj')
print('PASS project XML and staging compile exclusion')
entry = (engine / 'Engine/ModuleCodeGenerator.cs').read_text()
reader = (engine / 'Metadata/GenerationMetadataReader.cs').read_text()
shared = (server / 'Repositories/DesignerReadRepository.cs').read_text()
columns = (server / 'Repositories/AppColumnsRepository.cs').read_text()
core = shared.split('internal static async Task<DesignerDocument?> ReadCommittedMetadataAsync', 1)[1]
assert 'repository.ReadAsync(pageId, ct)' in entry
assert 'DesignerReadRepository.ReadCommittedMetadataAsync' in reader
assert 'AppColumnsRepository.SelectSql' in reader and 'FROM dbo.AppTables' in reader
assert 'FROM dbo.AppColumns' in columns and 'dbo.AppColumnProperties' in columns
assert 'DesignerSchemaPrerequisites.RequireAsync' in shared.split('internal static async Task<DesignerDocument?> ReadCommittedMetadataAsync', 1)[0]
new_source = '\n'.join(p.read_text() for p in engine.rglob('*.cs'))
assert not re.search(r'\b(?:sys\s*\.|INFORMATION_SCHEMA|OBJECT_ID\s*\(|COL_LENGTH\s*\(|TYPE_NAME\s*\(|PhysicalColumnMetadata|LoadModuleMetadataAsync|ProjectGenerationService|GenerationPlanner|BaselineSourceReader|DesignerSchemaPrerequisites)', new_source.replace('sys.sp_getapplock', 'sp_getapplock') + '\n' + core + '\n' + columns + '\n' + (server / 'Services/SqlColumnMetadataRules.cs').read_text(), re.I)
# All literal FROM/JOIN targets in the new reader and reachable shared SQL are app-owned metadata or a local CTE/temp table.
query_targets = set(re.findall(r'\b(?:FROM|JOIN)\s+(dbo\.\w+|#\w+|LayoutTree)\b', reader + '\n' + core + '\n' + columns, re.I))
allowed = {'dbo.'+name for name in ['AppTables','AppColumns','AppColumnProperties','AppPages','AppTabs','AppSections','AppLayoutMappings','AppLayoutProperties','AppGrids','AppGridColumns','AppGridSources','ToolbarActions']} | {'#DesignerLayout','LayoutTree'}
assert query_targets <= allowed, query_targets - allowed
assert 'snapshot.Table' in new_source and 'snapshot.Layout.Columns' in new_source
print('PASS app-only generation call path and SQL targets:', ', '.join(sorted(query_targets)))
print('PASS existing Designer prerequisite check preserved; fresh reader does not invoke it')
# Test TypeScript TEMPLATE SHAPE with manually supplied tokens (not actual engine output).
if shutil.which('tsc'):
    tokens = {'entity_name':'StaticProbe','form_fields':'  name: string | null;\n  description: string | null;\n  isActive: boolean | null;', 'entity_fields':'  recordId: number;', 'patch_concurrency':'', 'initial_values':'', 'write_form_type':'StaticProbeFormValues'}
    template = (server / 'Templates/StandardCrud/React/Model.sbn').read_text()
    with tempfile.TemporaryDirectory() as temp:
        p = Path(temp) / 'StaticProbeModel.ts'
        p.write_text(pattern.sub(lambda m: tokens[m.group(1)], template))
        subprocess.run(['tsc','--strict','--noEmit','--target','ES2020',str(p)],check=True)
    print('PASS TypeScript template shape using manually supplied probe tokens (not Scriban/C# execution)')
else:
    print('SKIP TypeScript probe: tsc absent')

# Explicit SQL properties must survive the full UI -> API -> AppColumns -> generation contract.
fields = ['SqlDataType','SqlIsNullable','SqlIsIdentity','SqlDefaultExpression','SqlIsComputed','SqlComputedExpression','SqlIsRowVersion','SqlScale']
writer = (server / 'Repositories/MetadataWriteRepository.cs').read_text()
model = (server / 'Models/AppColumn.cs').read_text()
normalized = (engine / 'Metadata/GenerationMetadata.cs').read_text()
builder = (engine / 'Metadata/GenerationMetadataBuilder.cs').read_text()
editor = (root / 'src/workspace/SqlColumnProperties.tsx').read_text()
contract = (root / 'src/models/AppColumn.ts').read_text()
migration = (root / 'database/61_AppColumns_Sql_Properties.sql').read_text()
insert = writer.split('private const string InsertColumn',1)[1].split('private static bool Same',1)[0]
column_fields = writer.split('private const string ColumnFields',1)[1].split('private const string InsertColumn',1)[0]
update = writer.split('UPDATE dbo.AppColumns SET',1)[1].split('WHERE ColumnId=',1)[0]
for field in fields:
    js = field[0].lower() + field[1:]
    assert re.search(r'ADD \['+field+r'\] [^;]+ NULL;', migration), field
    assert field in model and f'c.{field}' in columns and field in column_fields
    assert f'@{field}' in insert and f'{field}=@{field}' in update
    assert js in editor and js in contract
    assert field in normalized and f'column.{field}' in builder
assert 'column.SqlIsNullable != false' in builder and 'column.SqlIsIdentity == true' in builder and 'column.SqlIsComputed == true' in builder and 'column.SqlIsRowVersion == true' in builder
assert 'SqlColumnMetadataRules.Validate(value' in writer and 'SqlColumnMetadataRules.Validate(column' in builder
assert not re.search(r'\bUPDATE\s+dbo\.AppColumns\b|\bDROP\s+TABLE\b', migration, re.I)
assert '61_AppColumns_Sql_Properties.sql' not in (server / 'CodeGenerator.Api.csproj').read_text()
print('PASS eight SQL properties across migration, API read/write/conflict snapshot, UI and normalized generation model; migration manual only')
