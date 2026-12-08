"""Offline source-contract evidence; not native C# rendering or live SQL validation."""
from pathlib import Path
import json, re, zipfile

root = Path(__file__).resolve().parents[1]
read = lambda path: (root / path).read_text(encoding='utf-8-sig')
source = read('Server/Compatibility/Generation/Resolvers/SqlMetadataDeployment.cs')
with zipfile.ZipFile(next((root/'baseline').glob('*.zip'))) as baseline:
    for table, keys, fields in re.findall(r'(?:Update|UpsertProperties)\(statements, "(\w+)", .*?, \[([^\]]+)\], "([^"]+)"\);', source):
        if table == 'AppLayoutProperties':
            ddl = read('database/58_Designer_Layout_Extensions.sql')
        else:
            path, = [p for p in baseline.namelist() if '/database/Tables/' in p and p.endswith(table + '.sql')]
            ddl = baseline.read(path).decode('utf-8-sig')
        for field in re.findall(r'"(\w+)"', keys) + fields.split():
            assert re.search(r'\b' + field + r'\b', ddl, re.I), (table,field)
    print('PASS: deployment mapping fields match reviewed SQL table declarations and approved Designer extension.')
assert 'if (replaceStructure)' in source and 'DELETE FROM dbo.AppGridColumns WHERE GridId' in source
assert 'Layout identities differ; structural migration required.' in source
assert 'WHERE LayoutID IN' in source and 'layoutTable' in source
assert 'DbColumns' not in source or 'dbo.AppColumns' in source
svc = read('Server/Compatibility/Generation/Services/SqlGenerationService.cs')
assert 'Wrap(deployments)' in svc and 'Wrap(replacementDeployments)' in svc and 'baseline.Read("database/Utilities/Combined_Setup.sql")' in svc
assert 'SERIALIZABLE' in svc and 'ROLLBACK TRANSACTION' in svc and 'SQL_REVIEW_ONLY' in svc
assert 'WorkspaceGenerationSource.Combine' in read('Server/Compatibility/Generation/Services/ProjectGenerationService.cs')
assert 'CuratedProject' in read('src/components/generation/ProjectGenerationDialog.tsx')
assert 'ValidateCuratedFiles' in read('Server/Compatibility/Generation/Services/ProjectGenerationService.cs')
print('PASS: separate guarded fresh/upgrade source paths and curated plan/API/UI wiring.')
registry = json.loads(read('Server/Templates/SmartOffice/react-list-targets.json'))
assert {r['moduleKey'] for r in registry} == {'countries', 'departments'}
for key in ['tableId','pageId','gridId','moduleKey','serverModuleNamespace','navigationIcon']:
    assert len({r[key] for r in registry}) == len(registry)
model = json.loads(read('Server/Templates/SmartOffice/typescript-model-targets.json'))
assert all(f['physicalMaxLength'] >= f['physicalMinLength'] >= 1 for t in model for f in t['formFields'] if f['dataType']=='text')
assert 'ResolveModule(entry.ModuleId).ModuleName' in read('Server/Compatibility/Generation/Services/ModuleArtifactService.cs')
assert 'P14GenericFixtureChecks.Run(root)' in read('tests/CodeGenerator.Generation.Tests/Program.cs')
print('PASS: production registry remains Country/Department only; explicit field limits and test-only POS resolver fixture source.')
result = json.loads(read('generated/m03-modules/result.json'))
paths = {x['relativePath'] for x in result['artifacts']} | {x['relativePath'] for x in json.loads(read('Server/Templates/SmartOffice/Skeleton/manifest.json'))['files']}
for item in result['plan']['artifacts']:
    if item['action'] == 'Generate':
        assert all(d in paths for d in item.get('fileDependencies') or []), item['artifact']['artifactId']
print(f'PASS: {len(paths)} retained/current skeleton and retained module paths close listed file dependencies (not a fresh native generated result).')

assert 'SqlReviewSourceValidator.Validate' in svc and 'sp_getapplock' in svc
assert 'requireApproval: true' in svc and 'ApproveSelectedStructureReplacement bit = 0' in svc
assert 'ValidateSharedCapabilities' in svc and 'SqlStructuralMetadataUpgrade' in svc
assert 'SQL_DIRECTIVE' in read('Server/CodeGeneration/Validation/SqlReviewSourceValidator.cs')
assert 'sql.Prepare' in read('Server/Compatibility/Generation/Services/ProjectGenerationService.cs')
assert 'SqlReviewSourceValidator.Validate' in read('tests/CodeGenerator.Generation.Tests/P14GenericFixtureChecks.cs')
print('PASS: reviewed SQL capability checks, explicit structural approval, parser invocation and nonproduction fixture rendering source.')
