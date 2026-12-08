"""Compare untouched baseline and native generated output on disposable projects; report every build gate."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
report = []
npm = 'npm.cmd' if os.name == 'nt' else 'npm'
with tempfile.TemporaryDirectory(prefix='so-m02-target-') as temporary:
    target = Path(temporary) / 'generated'
    with zipfile.ZipFile(root / 'generated/native-project-planner/complete.zip') as archive:
        for item in archive.infolist():
            candidate = (target / item.filename).resolve()
            if not candidate.is_relative_to(target.resolve()) or (item.external_attr >> 16) & 0o170000 == 0o120000:
                raise SystemExit('Unsafe target test archive')
        archive.extractall(target)
    client = target / 'client'
    commands = [
        ([npm, 'ci', '--no-audit', '--no-fund'], client, 'install'),
        ([npm, 'run', 'build:library'], client, 'shared-controls-build'),
        ([npm, 'run', 'typecheck'], client, 'generated-client-typecheck'),
        ([npm, 'run', 'build'], client, 'generated-client-build'),
        (['dotnet', 'build', str(target / 'server/ptsOffice.Api/ptsOffice.Api.csproj')], target, 'generated-server-build'),
        ([npm, 'run', 'test:architecture-contracts'], client, 'architecture-contracts'),
    ]
    for command, cwd, name in commands:
        result = subprocess.run(command, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        (root / 'docs/evidence' / (name + '.txt')).write_text(result.stdout)
        report.append({'gate': name, 'exitCode': result.returncode})
        print(name, result.returncode, flush=True)
        if name == 'install' and result.returncode:
            break
    # Same dependencies, restore ALL original application source files, then rerun typecheck.
    with zipfile.ZipFile(root / 'baseline/SmartOffice_Latest_20261130.zip') as archive:
        prefix = 'BTS_Office_Employee/'
        for item in archive.infolist():
            if item.filename.startswith(prefix + 'client/src/') and not item.is_dir():
                destination = target / item.filename[len(prefix):]
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(archive.read(item))
    result = subprocess.run([npm, 'run', 'typecheck'], cwd=client, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    (root / 'docs/evidence/baseline-client-typecheck.txt').write_text(result.stdout)
    report.append({'gate': 'untouched-baseline-client-typecheck', 'exitCode': result.returncode})
    print('untouched-baseline-client-typecheck', result.returncode, flush=True)
(root / 'docs/evidence/target-build-comparison.json').write_text(json.dumps(report, indent=2) + '\n')
raise SystemExit(1 if any(gate['exitCode'] for gate in report) else 0)
