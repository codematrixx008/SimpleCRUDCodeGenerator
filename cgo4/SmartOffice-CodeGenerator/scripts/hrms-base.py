#!/usr/bin/env python3
"""Build, verify, and initialize the Dec01 HRMS Base source pack.

The versioned pack is deliberately separate from the currently pinned BSYNC
workspace renderer. It copies source; it never renders a business module or
writes to an existing workspace. No SQL is executed.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import shutil
import sys
import tempfile
import uuid
from pathlib import Path, PurePosixPath

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('base_review', ROOT / 'scripts/prepare-v2-base-review.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)
PACK = ROOT / 'Server/Templates/SmartOffice/Skeleton/HRMS-Dec01'
CONTRACT = 'SmartOffice-HRMS-20261201-PendingCutover'
GENERATED_MODULES = {'employee', 'employees', 'departments', 'skills', 'phonenumbers'}


def module_name(path: str) -> str | None:
    for prefix in ('client/src/modules/', 'server/ptsOffice.Api/Modules/'):
        if path.startswith(prefix):
            return path[len(prefix):].split('/')[0].lower()
    return None


def expected_pack() -> tuple[dict, dict[str, bytes]]:
    reference = review.read_reference()
    source = {p: data for p, data in reference.items() if review.is_source(p)}
    files = {}
    entries = []
    for p, data in sorted(source.items()):
        module = module_name(p)
        separated = p.startswith((review.DEPT_CLIENT, review.DEPT_SERVER)) and p != review.LOOKUP
        category = ('GeneratedModule' if module in GENERATED_MODULES else
                    'StaticModule' if module else 'StaticFramework')
        action = 'DirectCopy' if category == 'StaticFramework' else 'CopySource'
        role = 'ReusableSource'
        if separated:
            action, role = 'MetadataGeneration', 'ReferenceOnly'
        elif p in review.SHARED_EDITS:
            action, role = 'DirectCopy', 'SharedRegistrationBase'
        elif p == review.LOOKUP:
            role = 'ProtectedDepartmentLookup'
        elif module in GENERATED_MODULES:
            role = 'TemporarilyRetainedBusinessDependency'
        elif p.startswith('database/'):
            role = 'ProtectedInstalledSqlContract'
        elif p.startswith(('client/tests/', 'server/tests/', 'scripts/', 'server/tools/')):
            role = 'DevelopmentToolOrTest'
        copied = None if separated else review.patch(p, data) if p in review.SHARED_EDITS else data
        if copied is not None:
            files[p] = copied
        entries.append(dict(relativePath=p, category=category, operation=action, role=role,
                            referenceSha256=review.sha(data), sha256=review.sha(copied) if copied is not None else None,
                            sizeBytes=len(copied) if copied is not None else None,
                            # MetadataGeneration is a future capability, not permission to overwrite.
                            generatorWriteAllowed=False))
    manifest = dict(version=1, targetContract=CONTRACT, referenceSha256=review.PIN,
                    state='SourcePackReady_CutoverPending', files=entries)
    return manifest, files


def check_path(path: str) -> None:
    parts = PurePosixPath(path).parts
    if not parts or path.startswith('/') or '\\' in path or any(p in ('', '.', '..') or ':' in p for p in path.split('/')):
        raise ValueError(f'Unsafe path: {path}')


def no_links(path: Path) -> None:
    for part in (path, *path.parents):
        if part.is_symlink() or (hasattr(part, 'is_junction') and part.is_junction()):
            raise ValueError(f'Linked path rejected: {part}')


def verify_pack(pack: Path = PACK) -> tuple[dict, dict[str, bytes]]:
    no_links(pack)
    no_links(pack / 'manifest.json')
    expected, files = expected_pack()
    actual = json.loads((pack / 'manifest.json').read_text(encoding='utf-8'))
    if actual != expected:
        raise ValueError('Manifest differs from pinned reference and approved separation rules.')
    root = pack / 'files'
    no_links(root)
    actual_files = {}
    for path in root.rglob('*'):
        no_links(path)
        if path.is_file():
            relative = path.relative_to(root).as_posix()
            check_path(relative)
            data = path.read_bytes()
            actual_files[relative] = data
            if relative not in files or data != files[relative]:
                raise ValueError(f'Unexpected or modified pack file: {relative}')
    if set(actual_files) != set(files):
        raise ValueError('Pack file set differs from manifest.')
    return actual, actual_files


def build_pack(pack: Path = PACK) -> None:
    if pack.exists() or pack.is_symlink():
        raise ValueError('Pack already exists; verify it or choose a new pack directory.')
    no_links(pack)
    manifest, files = expected_pack()
    pack.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.hrms-pack-', dir=pack.parent) as tmp:
        stage = Path(tmp) / 'pack'
        stage.mkdir()
        review.write_files(stage / 'files', files)
        (stage / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
        verify_pack(stage)
        if pack.exists():
            raise ValueError('Pack appeared during staging.')
        stage.rename(pack)


def initialize(destination: Path, pack: Path = PACK) -> None:
    """Copy the hash-verified source to a NEW directory, without modifying existing projects."""
    destination = destination.absolute()
    no_links(destination)
    destination = destination.resolve()
    if destination.exists() or destination.is_symlink():
        raise ValueError('Destination must not exist; no existing project may be overwritten.')
    if ROOT == destination or ROOT in destination.parents:
        raise ValueError('Choose a destination outside the Code Generator source tree.')
    manifest, files = verify_pack(pack)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.hrms-init-', dir=destination.parent) as tmp:
        stage = Path(tmp) / 'project'
        review.write_files(stage, files)
        # The existing workspace reader rejects unreviewed target contracts. Use its
        # portable identity format, so old BSYNC generation cannot adopt this Base.
        state = stage / '.codegen'
        state.mkdir()
        identity = dict(version=2, projectId=uuid.uuid4().hex, name=destination.name,
                        targetContract=CONTRACT, metadataScope='DefaultConnection',
                        layout=dict(clientRoot='client', apiProject='server/ptsOffice.Api/ptsOffice.Api.csproj', rootNamespace='ptsOffice.Api'))
        (state / 'project.json').write_text(json.dumps(identity, indent=2)+'\n', encoding='utf-8')
        (state / 'hrms-base-manifest.json').write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf-8')
        for p, data in files.items():
            if (stage / p).read_bytes() != data:
                raise ValueError(f'Copy mismatch: {p}')
        if destination.exists() or destination.is_symlink():
            raise ValueError('Destination appeared during staging.')
        # The final rename is only for new paths. No workspace Apply or SQL operation.
        stage.rename(destination)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=['build', 'verify', 'initialize'])
    parser.add_argument('--destination', type=Path)
    args = parser.parse_args()
    if args.operation == 'build':
        build_pack()
    elif args.operation == 'initialize':
        if args.destination is None:
            parser.error('--destination is required')
        initialize(args.destination)
    manifest, files = verify_pack()
    print(json.dumps({'operation': args.operation, 'verifiedSourceFiles': len(files),
                      'referenceOnlyFiles': sum(x['operation']=='MetadataGeneration' for x in manifest['files']),
                      'targetContract': CONTRACT, 'workspaceCutover': 'pending'}, indent=2))


if __name__ == '__main__':
    main()
