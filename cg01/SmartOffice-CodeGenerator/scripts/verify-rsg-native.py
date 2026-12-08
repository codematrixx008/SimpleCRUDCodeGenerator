"""Native source/renderer/target-build acceptance on a disposable target; no SQL writes.
Run from a trusted developer machine with Python 3.9+, .NET 8 and Node/npm.
Fixture IDs are test-only. Never copy this script's output into a live workspace.
"""
import hashlib
import os
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / 'baseline' / 'SmartOffice_Latest_20261130.zip'
EXPECTED_HASH = 'f4774e559e5e8acca5a670754e8b3d5e3d7b7bda8fb30fdcba3ee14261721ee3'
NPM = 'npm.cmd' if os.name == 'nt' else 'npm'


def run(args, cwd=ROOT, env=None):
    print('RUN', ' '.join(map(str, args)), flush=True)
    subprocess.run([str(a) for a in args], cwd=cwd, env=env, check=True)


def main():
    for executable in ('dotnet', NPM):
        if not shutil.which(executable):
            raise SystemExit(f'Required executable unavailable: {executable}')
    if hashlib.sha256(BASELINE.read_bytes()).hexdigest() != EXPECTED_HASH:
        raise SystemExit('Reviewed target archive hash changed.')
    run(['dotnet', 'build', 'Server/CodeGenerator.Api.csproj'])
    run([NPM, 'ci', '--no-audit', '--no-fund'])
    run([NPM, 'run', 'build'])
    with tempfile.TemporaryDirectory(prefix='rsg-native-test-') as directory:
        temp = Path(directory)
        outputs = temp / 'outputs'
        env = dict(os.environ, RSG_RENDER_TEST_OUTPUT=str(outputs))
        run(['dotnet', 'run', '--project', 'tests/CodeGenerator.Generation.Tests', '--', str(ROOT), '--related-sections'], env=env)
        target = temp / 'target'
        with zipfile.ZipFile(BASELINE) as archive:
            archive.extractall(target)  # archive bytes were pinned by SHA-256 above
        project = target / 'BTS_Office_Employee'
        expected = {
            'client/src/modules/phoneNumbers/config/phoneAddEdit.schema.ts',
            'client/src/modules/phoneNumbers/form/PhoneAddEditForm.tsx',
            'client/src/modules/phoneNumbers/sections/PhoneNumbersSection.tsx',
            'client/src/modules/addresses/config/addressAddEdit.schema.ts',
            'client/src/modules/addresses/form/AddressAddEditForm.tsx',
            'client/src/modules/addresses/sections/PostalAddressesSection.tsx',
            'client/src/modules/employee/form/EmployeeDetailForm.tsx',
            'client/src/framework/sections/RelatedSectionDialog.tsx',
        }
        files = {file.relative_to(outputs).as_posix() for file in outputs.rglob('*') if file.is_file()}
        if files != expected:
            raise SystemExit(f'Native renderer output does not match the reviewed set: {files ^ expected}')
        for name in sorted(expected):
            dest = project / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(outputs / name, dest)
        client = project / 'client'
        run([NPM, 'ci', '--no-audit', '--no-fund'], client)
        run([NPM, 'run', 'build:library'], client)
        run([NPM, 'run', 'typecheck'], client)
        run([NPM, 'run', 'build'], client)
        run(['dotnet', 'build', 'server/ptsOffice.Api/ptsOffice.Api.csproj'], project)
        print('PASS native renderer and disposable generated target builds. Live SQL, workspace transaction and real CRUD acceptance remain separate.')


if __name__ == '__main__':
    main()
