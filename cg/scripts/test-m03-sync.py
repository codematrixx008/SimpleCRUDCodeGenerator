"""Offline audit of the active SQL2019 baseline, curated skeleton and retained contracts.
Does not execute native .NET, SQL, HTTP, browser or Windows batch tests.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
pack = root / 'Server/Templates/SmartOffice'
skeleton = pack / 'Skeleton/files'
archive, = (root / 'baseline').glob('*.zip')
old, = (root / 'baseline/history').glob('PTS*.zip')
raw = root / 'baseline/history/SmartOffice_Latest_SQL2019_Source_Only.zip'
sha = lambda data: hashlib.sha256(data).hexdigest()
source = lambda path: path.read_text(encoding='utf-8-sig')
assert sha(old.read_bytes()) == '711689d4869fb2ecc8b2b0b1250f4205ac442920d84bfcb71228215586a6b32c'
assert sha(raw.read_bytes()) == 'fd8477b0b5f45a0cf22a2596a90eac63ca80debe79ed0d67918cd2ba4552c290'
pin = sha(archive.read_bytes())
reader = source(root / 'Server/ChangeManagement/Comparison/BaselineSourceReader.cs')
assert f'ExpectedHash = "{pin}"' in reader and f'ArchiveName = "{archive.name}"' in reader
assert json.loads(source(pack / 'Configuration/target-consumers.json'))['baselineHash'] == pin
print('PASS: exact historical and incoming archives; active baseline reader and AST contract pins agree.')
manifest = json.loads(source(pack / 'Skeleton/manifest.json'))
assert manifest['targetContract'] == 'SmartOffice-Employee-20261127-SQL2019'
entries = manifest['files']
assert {x['relativePath'] for x in entries} == {p.relative_to(skeleton).as_posix() for p in skeleton.rglob('*') if p.is_file()}
for entry in entries:
    path = entry['relativePath']
    data = (skeleton / path).read_bytes()
    assert sha(data) == entry['sha256'] and len(data) == entry['sizeBytes'], path
    # Check current skeleton areas without broadening the existing generation path policy.
    assert '/' not in path or path.split('/')[0] in {'client', 'server', 'scripts', 'database', 'assets'}, path
assert len({e['relativePath'].casefold() for e in entries}) == len(entries)
print(f'PASS: {len(entries)} skeleton file identities, bytes, hashes and approved artifact areas.')
prefix = 'BTS_Office_Employee/'
auth = ['client/src/app/auth/AuthPages.tsx', 'client/src/app/auth/AuthProvider.tsx',
        'client/src/framework/security/credentials/credentialEncryption.ts',
        'server/ptsOffice.Api/Modules/Auth/Controllers/AuthController.cs',
        'server/ptsOffice.Api/Modules/Auth/Infrastructure/CredentialEnvelopeService.cs']
def sections(text):
    text = text.replace('\r\n', '\n')
    matches = list(re.finditer(r'^-- Source: (.+)$', text, re.M))
    return [(m[1], text[m.end():matches[i+1].start() if i+1 < len(matches) else len(text)].strip()) for i,m in enumerate(matches)]
with zipfile.ZipFile(old) as previous, zipfile.ZipFile(raw) as incoming, zipfile.ZipFile(archive) as current:
    assert current.testzip() is None
    for path in auth:
        assert current.read(prefix+path) == incoming.read(prefix+path) == (skeleton/path).read_bytes(), path
    for path in ['server/ptsOffice.Api/Program.cs', 'server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs']:
        assert b'CredentialChallenge' in (skeleton/path).read_bytes()
    startup = source(skeleton / 'server/ptsOffice.Api/Program.cs')
    assert 'AddGeneratedBusinessModules()' in startup and 'AddSingleton<CredentialEnvelopeService>()' in startup
    assert 'UseAuthentication()' in startup and 'UseAuthorization()' in startup
    assert 'REPLACE_WITH_DISPOSABLE_PASSWORD' not in source(skeleton / 'server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs')
    pairs = [p for p in previous.namelist() if re.match(prefix+r'(client/src/modules/(countries|departments)/|server/ptsOffice.Api/Modules/(Countries|Departments)/)',p) and not p.endswith('/')]
    for p in pairs: assert previous.read(p) == incoming.read(p) == current.read(p), p
    print(f'PASS: five auth sources exact upstream parity; curated DI and OpenAPI merge; {len(pairs)} Country/Department files unchanged.')
    old_sql = sections(incoming.read(prefix+'database/Utilities/Combined_Setup.sql').decode('utf-8-sig'))
    new_sql = sections(current.read(prefix+'database/Utilities/Combined_Setup.sql').decode('utf-8-sig'))
    extension = 'Extensions/001_Designer_Layout_Extensions.sql'
    assert [x for x in new_sql if x[0] != extension] == old_sql
    assert len(new_sql) == len(old_sql)+1 and [p for p,_ in new_sql].count(extension)==1
    assert current.read(prefix+'database/'+extension) == (root/'database/58_Designer_Layout_Extensions.sql').read_bytes()
    assert [p for p,_ in new_sql].index(extension) < min(i for i,(p,_) in enumerate(new_sql) if p.startswith('Verification/'))
    for path,_ in new_sql:
        assert prefix+'database/'+path.replace(' (deferred foreign keys)','') in current.namelist(), path
    print(f'PASS: all {len(old_sql)} original SQL sections retain bodies and execution order; one exact Designer extension before verification.')
    with tempfile.TemporaryDirectory() as directory:
        target=Path(directory)
        for p in current.namelist():
            if p.startswith(prefix+'database/'):
                current.extract(p,target)
        db=target/prefix/'database'
        combined=db/'Utilities/Combined_Setup.sql'
        before=combined.read_bytes()
        subprocess.run(['node', str(db/'Utilities/build-combined.cjs')],check=True)
        assert combined.read_bytes()==before
    print('PASS: cross-platform SQL assembly rerun is byte-deterministic with missing optional Types folder.')
# Check actual current skeleton syntax, not historical generated output.
env=os.environ.copy()
if not env.get('NODE_PATH'): env['NODE_PATH']=subprocess.check_output(['npm','root','-g'],text=True).strip()
items=json.loads(subprocess.check_output(['node',str(root/'scripts/inspect-target-symbols.cjs'),str(skeleton),'--inventory'],env=env,text=True))['items']
client_items=[x for x in items if x['path'].startswith('client/src/')]
assert all(not x['parseErrors'] for x in client_items)
relative=[(x['path'],i['specifier']) for x in client_items for i in x['imports'] if i['specifier'].startswith('.') and not i.get('resolved') and not (skeleton / x['path']).parent.joinpath(i['specifier']).is_file()]
assert not relative, relative
print(f'PASS: current skeleton client {len(client_items)} AST source files with no syntax diagnostics or unresolved relative imports.')
subprocess.run(['node',str(skeleton/'client/tests/credential-crypto.unit.cjs')],env=env,check=True)
print('LIMIT: offline source/crypto/assembly only; native C# compilation, SQLCMD execution, HTTP and browser acceptance remain pending.')
