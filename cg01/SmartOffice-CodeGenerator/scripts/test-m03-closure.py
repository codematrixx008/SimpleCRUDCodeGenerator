"""Independent offline checks of retained source and current pack references.

This is deliberately not a substitute for native compilation or HTTP execution.
"""
import hashlib
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / 'Server/Templates/SmartOffice'
SKELETON = PACK / 'Skeleton/files'
COMBINED = ROOT / 'generated/m03-combined/project'
API = 'server/ptsOffice.Api'


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def source(path):
    return path.read_text(encoding='utf-8-sig')


def check_startup(root):
    api = root / API
    program = source(api / 'Program.cs')
    declarations = set()
    for file in api.rglob('*.cs'):
        declarations.update(re.findall(r'\b(?:class|interface|struct|enum|record(?:\s+struct|\s+class)?)\s+(\w+)', source(file)))
    registrations = re.findall(r'\.(?:AddScoped|AddSingleton|AddTransient|AddHostedService)<([^<>]+)>', program)
    for registration in registrations:
        for name in registration.split(','):
            assert name.strip().split('.')[-1] in declarations, (root, name)
    assert 'AddScoped<IPasswordHasher<string>, PasswordHasher<string>>()' in program
    assert 'using Microsoft.AspNetCore.Identity;' in program
    for boundary in ['AddAuthentication', 'AddAuthorization', 'AddGeneratedBusinessModules()',
                     'AddExceptionHandler<ApiExceptionHandler>', 'AddSingleton<IUtilLog, UtilLog>',
                     'IAppGridQueries', 'IGridQueryService', 'IAppUserQueries', 'UseAuthentication()',
                     'UseAuthorization()', 'MapControllers()']:
        assert boundary in program, boundary
    project = ET.parse(api / 'ptsOffice.Api.csproj')
    for entry in project.findall('.//Content'):
        path = entry.attrib.get('Include')
        if path:
            assert list(api.glob(path)), path
    package = load(root / 'client/package.json')
    for name, version in package.get('dependencies', {}).items():
        if version.startswith('file:'):
            assert (root / 'client' / version[5:]).exists(), name
    assert not (api / 'Modules/Employees').exists()
    print(f'PASS: {root.relative_to(ROOT)} — {len(registrations)} non-nested generic DI registrations have source declarations; shared startup, project content and local package references present.')


check_startup(SKELETON)
check_startup(COMBINED)

# Check the actual retained common-pipeline plan against its files and symbols.
# The current module renderer was source-reviewed separately; these are historical native fixtures.
result = load(ROOT / 'generated/m03-modules/result.json')
plan = result['plan']
artifacts = {entry['artifact']['artifactId']: entry for entry in plan['artifacts']}
symbols = {symbol['symbolId']: symbol for symbol in plan['symbols']}
assert len(artifacts) == len(plan['artifacts']) and len(symbols) == len(plan['symbols'])
assert len({entry['artifact']['relativePath'].casefold() for entry in artifacts.values()}) == len(artifacts)
by_path = {entry['artifact']['relativePath']: entry for entry in artifacts.values() if entry['action'] == 'Generate'}
assert set(by_path) == {entry['relativePath'] for entry in result['artifacts']}
for symbol in symbols.values():
    if symbol.get('artifactId'):
        assert symbol['artifactId'] in artifacts, symbol
for entry in artifacts.values():
    for reference in entry['requiredSymbols']:
        assert reference['symbolId'] in symbols, reference
    for dependency in entry.get('fileDependencies') or []:
        assert (COMBINED / dependency).is_file(), dependency
for entry in result['artifacts']:
    data = entry['content'].encode()
    assert hashlib.sha256(data).hexdigest() == entry['contentHash'], entry['relativePath']
    assert (COMBINED / entry['relativePath']).read_bytes() == data, entry['relativePath']
print(f'PASS: retained plan — {len(artifacts)} artifact identities, {len(symbols)} symbol identities, {len(by_path)} exact generated source hashes, all recorded dependency files and symbol references resolve.')

# The reviewed template catalog is current, not just the retained plan.
pack = load(PACK / 'Configuration/module-artifacts.json')['artifacts']
for entry in pack:
    assert entry['moduleId'] in ('countries', 'departments')
    assert entry['artifactId'] == entry['moduleId'] + '.' + entry['artifactType']
    assert (COMBINED / entry['relativePath']).is_file()
    for dependency in entry['imports'].values():
        assert (COMBINED / dependency).is_file(), dependency
    assert entry['server'] == entry['relativePath'].startswith('server/')
print(f'PASS: {len(pack)} current reviewed module catalog entries — production scope, language area, destination and recorded import paths.')

# Confirm end-to-end recovery and generation route names on both sides.
controller = source(ROOT / 'Server/Workspace/Api/WorkspacesController.cs')
api_client = source(ROOT / 'src/api/workspaceApi.ts')
for route in ('recover', 'rollback/preview', 'rollback/apply', 'history'):
    assert '"{id}/' + route + '"' in controller and '/${id}/' + route in api_client
print('PASS: workspace client/controller recovery, rollback and history route names agree.')
print('LIMIT: lexical declaration/reference checks, historical generated output and current catalog checks; not C# semantic compilation, DI activation or native/runtime execution.')
