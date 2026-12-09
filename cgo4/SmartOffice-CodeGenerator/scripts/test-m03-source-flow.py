"""Offline source/fixture verification, not native Scriban, .NET build or live HTTP."""
import hashlib
import json
import os
from pathlib import Path
import posixpath
import re
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent.parent
PACK = ROOT / 'Server/Templates/SmartOffice'
TARGET = ROOT / 'generated/m03-combined/project'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def sha(data):
    return hashlib.sha256(data).hexdigest()


skeleton = read_json(PACK / 'Skeleton/manifest.json')['files']
assert len({entry['relativePath'].casefold() for entry in skeleton}) == len(skeleton)
for entry in skeleton:
    data = (PACK / 'Skeleton/files' / entry['relativePath']).read_bytes()
    assert len(data) == entry['sizeBytes'] and sha(data) == entry['sha256'], entry['relativePath']
print(f'PASS: {len(skeleton)} curated skeleton files match size and SHA-256 manifest.')

catalog = read_json(PACK / 'Configuration/module-artifacts.json')['artifacts']
manifest = read_json(PACK / 'manifest.json')['artifacts']
templates = {entry['templateKey']: entry['template'] for entry in manifest}
assert len({entry['artifactId'] for entry in catalog}) == len(catalog)
assert len({entry['relativePath'].casefold() for entry in catalog}) == len(catalog)
archive = next((ROOT / 'baseline').glob('*.zip'))
assert sha(archive.read_bytes()) == '64a998faf8c07fcd2b40e57b7d5e2688f39fee1a314b913a424062b8085aad8f'


def relative_import(source, destination):
    result = posixpath.relpath(destination, posixpath.dirname(source))
    result = re.sub(r'\.tsx?$', '', result)
    return result if result.startswith('../') else './' + result


# Independently expand only literal reviewed module placeholders. All 47
# current default templates must match the pinned source, before C# formatting.
# Do not present this as a native Scriban execution.
with zipfile.ZipFile(archive) as baseline:
    for entry in catalog:
        path = entry['relativePath']
        original = baseline.read('BTS_Office_Employee/' + path).decode('utf-8-sig')
        assert sha(original.encode()) == entry['baselineHash'], path
        text = (PACK / templates[entry['templateKey']]).read_text(encoding='utf-8')
        values = {'namespace': 'ptsOffice.Api', 'limits.code': '30', 'limits.name': '150',
                  'limits.cityName': '150', 'limits.isoCode': '2', 'limits.category': '150'}
        for key, destination in entry['imports'].items():
            assert (TARGET / destination).is_file(), destination
            values['imports.' + key] = relative_import(path, destination)
        rendered = re.sub(r'\{\{\s*model\.([\w.]+)\s*\}\}', lambda match: values[match[1]], text)
        assert rendered == original.replace('\r\n', '\n').rstrip() + '\n', path
print(f'PASS: {len(catalog)} current reviewed templates independently expand to pinned reference text.')

# The following is a historical common-pipeline output, not regenerated today.
# Verify concrete client/API/DI/SQL contracts in that source independently.
registration = (TARGET / 'server/ptsOffice.Api/Generated/GeneratedModuleRegistration.cs').read_text()
program = (TARGET / 'server/ptsOffice.Api/Program.cs').read_text()
assert 'AddGeneratedBusinessModules()' in program
sidebar = (TARGET / 'client/src/app/config/sidebarMenu.ts').read_text()
assert '...generatedSidebarItems' in sidebar
assert 'registerGeneratedOptionActions(registry)' in (TARGET / 'client/src/app/providers/AppOptionActions.tsx').read_text()
for module, name, table, grid in [('countries', 'Country', 8400, 'countryList'),
                                   ('departments', 'Department', 8380, 'departmentList')]:
    lower = name.lower()
    client = TARGET / 'client/src/modules' / module
    server = TARGET / 'server/ptsOffice.Api/Modules' / module.capitalize()
    controller = (server / f'Controllers/{module.capitalize()}Controller.cs').read_text()
    api = (client / f'data/{lower}.api.ts').read_text()
    service = (server / f'Services/{name}Service.cs').read_text()
    repository = (server / f'Data/{name}Repository.cs').read_text()
    module_config = (client / 'module.ts').read_text()
    assert f"('/{module}')" in api and f'[Route("api/{module}")]' in controller
    for route in ['[HttpGet("options")]', '[HttpGet("{id:int}")]', '[HttpPost]', '[HttpPatch("{id:int}")]', '[HttpDelete("{id:int}")]']:
        assert route in controller, (module, route)
    for operation in ['CreateAsync', 'PatchAsync', 'DeleteAsync']:
        assert f'service.{operation}(' in controller and f'writes.{operation}(' in service, (module, operation)
        assert operation in repository
    assert 'executor.ExecuteAsync' in service and 'GetForUpdateAsync' in service
    assert 'DbExecutor.Borrow' in repository and f'dbo.{name}' in repository and '@Id' in repository
    assert f'AddScoped<{name}Repository>' in registration
    assert f'AddScoped<IApp{name}Queries>' in registration
    assert f'AddScoped<IApp{name}WriteRepository>' in registration
    assert f'AddScoped<I{name}Service, {name}Service>' in registration
    assert f'APPLICATION_GRID_IDS.{grid}' in module_config and str(table * 10 + 2) in module_config
    for locale in ['en', 'hi']:
        messages = read_json(TARGET / f'client/src/app/i18n/locales/{locale}/common.json')
        assert name in messages and module.capitalize() in messages, (locale, module)
    if name == 'Department':
        assert 'ExpectedRowVersion' in service and 'ROW_VERSION_CONFLICT' in service
    else:
        assert 'ExpectedRowVersion' not in service
    print(f'PASS: retained {name} source — GridID, route, CRUD, service, parameterized repository, DI, localization and concurrency boundary.')

# TypeScript AST and relative module resolution using an installed compiler.
node = r'''
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
for (const root of ['generated/m03-combined/project/client', 'generated/m03-skeleton/project/client', '.']) {
  const base = path.resolve(root);
  const config = ts.readConfigFile(path.join(base, 'tsconfig.json'), ts.sys.readFile);
  assert(!config.error);
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, base);
  let files = 0, imports = 0;
  for (const rel of fs.readdirSync(path.join(base, 'src'), {recursive: true})) {
    if (!/\.(tsx?|mjs|js|mts)$/.test(rel)) continue;
    const f = path.join(base, 'src', rel);
    const source = fs.readFileSync(f, 'utf8');
    const ast = ts.createSourceFile(f, source, ts.ScriptTarget.Latest, true);
    assert.equal(ast.parseDiagnostics.length, 0, f);
    files++;
    const specifiers = new Set(ts.preProcessFile(source, true, true).importedFiles.map(i => i.fileName));
    function visit(n) {
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(n.arguments[0])) {
        specifiers.add(n.arguments[0].text);
      }
      ts.forEachChild(n, visit);
    }
    visit(ast);
    for (const spec of specifiers) {
      if (!spec.startsWith('.')) continue;
      imports++;
      assert(ts.resolveModuleName(spec, f, options, ts.sys).resolvedModule ||
        fs.existsSync(path.resolve(path.dirname(f), spec)), `${f}: ${spec}`);
    }
  }
  console.log(`PASS: ${root}: ${files} syntax-parsed source files, ${imports} resolved relative import specifiers.`);
}
'''
subprocess.run(['node', '-e', node], cwd=ROOT, check=True, env=os.environ)
print('LIMIT: no native .NET compile, Scriban execution, target typecheck, database or browser run is inferred.')
