"""Build fresh M03 or M04 common-pipeline output, then execute SQL-free target contracts."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

root = Path(__file__).resolve().parent.parent
m04 = '--m04' in sys.argv
# Keep the disposable directory alive throughout the build. No historical ZIP is accepted.
temporary = tempfile.TemporaryDirectory(prefix='cg-m04-native-') if m04 else None
project = Path(temporary.name) / 'project' if temporary else root / 'generated/m03-combined/project'
client = project / 'client'
api = project / 'server/ptsOffice.Api/ptsOffice.Api.csproj'
evidence = root / ('docs/m04/evidence' if m04 else 'docs/m03/evidence')
evidence.mkdir(parents=True, exist_ok=True)
dotnet = os.environ.get('DOTNET_HOST_PATH', 'dotnet')
results = []


def run(label, command, directory):
    with (evidence / (label + '.txt')).open('w') as output:
        result = subprocess.run(command, cwd=directory, stdout=output, stderr=subprocess.STDOUT)
    results.append({'check': label, 'exitCode': result.returncode})
    (evidence / 'generated-target-summary.json').write_text(json.dumps(results, indent=2) + '\n')
    print(label, result.returncode, flush=True)
    if result.returncode:
        raise SystemExit(result.returncode)


# Do not compile a retained fixture and report it as the current generator output.
if m04:
    # Execute real native renderers and obtain the actual curated ZIP produced in this invocation.
    fixture = str(root / 'tests/CodeGenerator.Generation.Tests')
    for label, flag in [('native-p13-sql','--p13-sql'), ('native-p14-fixture','--p14-generic-fixture'), ('native-safety','--m03-safety')]:
        run(label, [dotnet, 'run', '--project', fixture, '--', str(root), flag], root)
    archive_path = Path(temporary.name) / 'curated.zip'
    os.environ['M04_CURATED_TEST_ZIP'] = str(archive_path)
    try:
        run('fresh-native-generation', [dotnet, 'run', '--project', fixture, '--', str(root), '--m03-modules'], root)
    finally:
        os.environ.pop('M04_CURATED_TEST_ZIP', None)
    if not archive_path.is_file():
        raise SystemExit('Fresh M04 generator did not emit its curated ZIP.')
    with zipfile.ZipFile(archive_path) as archive:
        if archive.testzip() is not None or 'database/Review/Fresh/Complete_Setup.sql' not in archive.namelist():
            raise SystemExit('Generated curated archive is incomplete.')
        archive.extractall(project)
else:
    run('fresh-native-generation', [dotnet, 'run', '--project', str(root / 'tests/CodeGenerator.Generation.Tests'), '--', str(root), '--m03-foundation'], root)
if not api.is_file():
    raise SystemExit('Fresh native generation did not produce the expected target API project.')
# Reuse dependencies if a local installation already exists; never include them in the source artifact.
source_packages = root.parent.parent / 'skeleton-validation/client/node_modules'
if not (client / 'node_modules').exists():
    if source_packages.is_dir():
        (client / 'node_modules').symlink_to(source_packages, target_is_directory=True)
    else:
        run('generated-client-install', ['npm', 'ci'], client)
run('generated-server-build', [dotnet, 'build', str(project / 'SmartOffice.sln'), '-p:NuGetAudit=false'], project)
run('generated-controls-build', ['npm', 'run', 'build:library'], client)
run('generated-client-typecheck', ['npm', 'run', 'typecheck'], client)
run('generated-client-build', ['npm', 'run', 'build'], client)
# Reuse the original reviewed Department test source against the NEW generated assembly.
archive = next((root / 'baseline').glob('*.zip'))
with zipfile.ZipFile(archive) as source:
    for name in ['Program.cs', 'Architecture.Department.Smoke.csproj']:
        suffix = 'server/tests/Architecture.Department.Smoke/' + name
        entry = next(item for item in source.namelist() if item.endswith('/' + suffix))
        destination = project / suffix
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(source.read(entry))
run('generated-department-contracts', [dotnet, 'run', '--project', 'server/tests/Architecture.Department.Smoke', '-p:NuGetAudit=false'], project)
run('generated-country-contracts', [dotnet, 'run', '--project', str(root / 'tests/Target.Country.Contracts'), '-p:GeneratedApiProject=' + str(api), '-p:NuGetAudit=false'], project)

run('generated-credential-contracts', [dotnet, 'run', '--project', str(root / 'tests/Target.Credential.Contracts'), '-p:GeneratedApiProject=' + str(api), '-p:NuGetAudit=false'], project)
run('generated-credential-crypto', ['npm', 'run', 'test:credential-crypto'], client)
