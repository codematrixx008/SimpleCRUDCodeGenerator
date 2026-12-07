"""Offline source and fixture checks; does not execute C#, Scriban or SQL Server."""
from pathlib import Path
import hashlib
import json
import re
import zipfile

root = Path(__file__).resolve().parents[1]
read = lambda path: (root / path).read_text(encoding='utf-8-sig')
resolver = read('Server/Compatibility/Generation/Resolvers/SqlGenerationResolver.cs')
physical = {entry['tableName']: entry for entry in json.loads(read('Server/Templates/SmartOffice/sql-physical-targets.json'))}
archive, = (root / 'baseline').glob('*.zip')
with zipfile.ZipFile(archive) as baseline:
    assert baseline.testzip() is None
    for name, filename, fixture in [('Country', '009_Country.sql', 'countries'), ('Department', '011_Department.sql', 'departments')]:
        ddl = baseline.read('BTS_Office_Employee/database/Tables/' + filename).decode('utf-8-sig')
        definitions = ddl[ddl.index('(')+1:ddl.rindex(')')].strip().splitlines()
        for definition in definitions:
            normalized = re.sub(r'\s+', ' ', definition.strip().rstrip(','))
            assert normalized in physical[name]['definitions'], (name, normalized)
        repo = baseline.read(f'BTS_Office_Employee/server/ptsOffice.Api/Modules/{fixture.capitalize()}/Data/{name}Repository.cs').decode('utf-8-sig')
        assert f'INSERT dbo.{name}' in repo and f'UPDATE dbo.{name}' in repo and f'DELETE dbo.{name}' in repo
        snapshot = json.loads(read(f'tests/fixtures/react-list/{fixture}.json'))
        doc = snapshot['Document']
        grid, = doc['AppGrids']
        source, = doc['AppGridSources']
        cols = {c['ColumnId'] for c in snapshot['Columns']}
        grid_cols = doc['AppGridColumns']
        assert grid['GridID'] == source['SourceID'] == source['GridID']
        assert grid['RowIdColumnId'] in {c['ColumnID'] for c in grid_cols} <= cols
        assert all(c['GridID'] == grid['GridID'] for c in grid_cols)
        print(f'PASS {name}: {len(definitions)} exact physical definitions, repository CRUD, {len(cols)} AppColumns and {len(grid_cols)} GridID column references.')
    for table, expected in [('AppGridColumns', 'GridId, ColumnId, ColumnHeader, ColumnOrder, IsHidden, IsLink, DisplayType, RendererKey, ColumnWidth, MinWidth, Align, HeaderAlignment, Searchable, OptionsJson, Pinned, ValueKind, FormatJson'), ('AppGrids', 'GridId, TableId, RowIdColumnId, OpenTabId, SchemaVersion'), ('AppGridSources', 'SourceId, GridId, TableId, ParentSourceId, RelationId'), ('AppColumns', 'ColumnId, TableId, ColumnName, DataType'), ('AppTables', 'TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName')]:
        assert f'INSERT dbo.{table} ({expected})' in resolver
        file, = [p for p in baseline.namelist() if p.startswith('BTS_Office_Employee/database/Tables/') and p.endswith(table+'.sql')]
        ddl = baseline.read(file).decode('utf-8-sig')
        for col in expected.split(', '):
            assert re.search(r'\b'+col+r'\b', ddl), (table, col)
    print('PASS five metadata INSERT column lists checked against active SQL2019 table definitions.')
manifest = json.loads(read('Server/Templates/SmartOffice/manifest.json'))
for key in ['sql.table', 'sql.grid-metadata']:
    entry, = [e for e in manifest['artifacts'] if e['templateKey'] == key]
    assert (root/'Server/Templates/SmartOffice'/entry['template']).is_file()
    assert key in read('Server/Compatibility/Generation/Renderers/SqlGenerationRenderer.cs')
for component in ['SqlGenerationResolver', 'SqlGenerationRenderer', 'SqlGenerationService']:
    assert f'<{component}>()' in read('Server/Program.cs')
project = read('Server/Compatibility/Generation/Services/ProjectGenerationService.cs')
assert 'repository.LoadProjectAsync' in project and 'sql.Render(result, snapshots, request.Modules, ct, sqlPreparation)' in project
assert 'sqlSelected && request.OutputMode is not ("GeneratedFilesOnly" or "CuratedProject")' in project
assert 'expectedExtendedFingerprint != result.Plan.Fingerprint' in project
assert 'BaselineBacked: false' in read('Server/Compatibility/Generation/Services/SqlGenerationService.cs')
assert 'SqlModule' in read('src/components/generation/ProjectGenerationDialog.tsx')
assert 'SqlReviewSourceValidator.Validate' in read('Server/ChangeManagement/Validation/WorkspaceSourceValidator.cs')
assert 'SQL_DEFERRED' in read('Server/CodeGeneration/Validation/SqlReviewSourceValidator.cs')
assert 'models.Resolve(snapshot' in resolver and 'SqlLiteralSerializer.Text' in resolver
assert 'value.Contains("$("' in read('Server/Compatibility/Generation/Serializers/SqlLiteralSerializer.cs')
assert 'BEGIN TRANSACTION;' in read('Server/Templates/SmartOffice/Sql/Metadata/grid-metadata.sql.sbn')
assert 'ROLLBACK TRANSACTION;' in read('Server/Templates/SmartOffice/Sql/Metadata/grid-metadata.sql.sbn')
print('PASS existing project API/DI/renderer/template/UI wiring, revision flow, SQLCMD isolation source, transaction and review-only boundary.')
print('NOTE: static audit only; native P13 tests and SQL execution remain unexecuted.')
