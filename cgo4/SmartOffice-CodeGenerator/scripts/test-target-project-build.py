"""Opt-in native validation against a disposable generated target copy. No DB or deployment."""
import os, subprocess, tempfile, zipfile
from pathlib import Path
root = Path(__file__).resolve().parents[1]
archive = root / 'generated/native-project-planner/complete.zip'
if not archive.is_file():
    raise SystemExit('Run npm run test:project-planner:native first (requires real .NET/Scriban).')
npm = 'npm.cmd' if os.name == 'nt' else 'npm'
def run(args, cwd):
    subprocess.run(args, cwd=cwd, check=True)
with tempfile.TemporaryDirectory(prefix='smartoffice-native-target-') as tmp:
    dest = Path(tmp).resolve()
    with zipfile.ZipFile(archive) as z:
        seen = set()
        for item in z.infolist():
            name = item.filename
            if '\\' in name or ':' in name or name.startswith('/') or '..' in name.split('/') or name.lower() in seen or (item.external_attr >> 16) & 0o170000 == 0o120000:
                raise SystemExit(f'Unsafe or duplicate archive entry: {name}')
            seen.add(name.lower())
            if not (dest / name).resolve().is_relative_to(dest):
                raise SystemExit(f'Archive escape: {name}')
        z.extractall(dest)
    client = dest / 'client'
    run([npm, 'ci', '--no-audit', '--no-fund'], client)
    run([npm, 'run', 'build:library'], client)
    run([npm, 'run', 'typecheck'], client)
    run([npm, 'run', 'build'], client)
    run(['dotnet', 'build', str(dest / 'server/ptsOffice.Api/ptsOffice.Api.csproj')], dest)
    run([npm, 'run', 'test:architecture-contracts'], client)
    print('PASS actual native generated target compilation and architecture contracts; SQL/browser remains separate.')
