#!/usr/bin/env python3
"""Stage a reproducible, review-only Base and Department separation trial.

Never writes to active Skeleton or target projects. No production ownership approval
is implied. Only the pinned Dec01 archive is accepted.
"""
from __future__ import annotations

import argparse
import csv
import difflib
import hashlib
import json
import zipfile
from collections import Counter
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / 'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
PIN = 'fcaa39ff24e58cfd5384a7c487718f9e1aabdd42332ac491c23ccac9a8ea6617'
PREFIX = 'BTS_Office_Employee/'
DEPT_CLIENT = 'client/src/modules/departments/'
DEPT_SERVER = 'server/ptsOffice.Api/Modules/Departments/'
LOOKUP = DEPT_CLIENT + 'popups/DepartmentSearchPopup.tsx'
BUSINESS = ('employee', 'employees', 'phonenumbers', 'skills', 'departments')
BANNED_DIRS = {'.git', '.vs', 'node_modules', 'bin', 'obj', 'dist', 'app_data', '__pycache__'}
SHARED_EDITS = {
    'client/src/app/config/sidebarMenu.ts': (
        ("import { departmentModule } from '../../modules/departments/module';\n", ''),
        ("  { key: 'departments', label: 'Departments', labelKey: 'Departments', title: 'Department Management', icon: Building2, module: departmentModule },\n", ''),
        ('Phone, Building2, Globe2', 'Phone, Globe2'),
    ),
    'client/src/app/providers/AppOptionActions.tsx': (
        ("import { DepartmentManagePopup } from '../../modules/departments/popups/DepartmentManagePopup';\n", ''),
        ("registry.register('manage.department', { kind: 'manage', manageDomain: 'entity', title: 'Department', component: DepartmentManagePopup, accepts: entity('Department') });\n", ''),
    ),
    'server/ptsOffice.Api/Program.cs': (
        ('using ptsOffice.Api.Modules.Departments;\n', ''),
        ('builder.Services.AddScoped<DepartmentRepository>();\n', ''),
        ('builder.Services.AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentQueries>(sp => sp.GetRequiredService<DepartmentRepository>());\n', ''),
        ('builder.Services.AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentWriteRepository>(sp => sp.GetRequiredService<DepartmentRepository>());\n', ''),
        ('builder.Services.AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentService, ptsOffice.Api.Modules.Departments.DepartmentService>();\n', ''),
    ),
}


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_reference() -> dict[str, bytes]:
    if sha(ARCHIVE.read_bytes()) != PIN:
        raise ValueError('Reference archive hash mismatch.')
    files = {}
    seen = set()
    with zipfile.ZipFile(ARCHIVE) as source:
        if source.testzip() is not None:
            raise ValueError('Reference archive CRC failure.')
        for info in source.infolist():
            if info.is_dir():
                continue
            path = info.filename.removeprefix(PREFIX)
            parts = path.split('/')
            if (not info.filename.startswith(PREFIX) or any(p in ('', '.', '..') for p in parts)
                    or '\\' in path or path.casefold() in seen or (info.external_attr >> 16 & 0o170000) == 0o120000):
                raise ValueError(f'Unsafe or duplicate path: {info.filename}')
            seen.add(path.casefold())
            files[path] = source.read(info)
    return files


def is_source(path: str) -> bool:
    parts = PurePosixPath(path).parts
    if any(part.casefold() in BANNED_DIRS for part in parts):
        return False
    # Keep the original development tools and source tests, not historical docs/evidence.
    return parts[0] in {'client', 'server', 'database', 'scripts'} or path in {'README.md', 'AGENTS.md'}


def patch(path: str, data: bytes) -> bytes:
    # Preserve the original BOM and newline convention; exact-match only.
    bom = data.startswith(b'\xef\xbb\xbf')
    text = data.decode('utf-8-sig')
    newline = '\r\n' if '\r\n' in text else '\n'
    text = text.replace('\r\n', '\n')
    for old, new in SHARED_EDITS[path]:
        if text.count(old) != 1:
            raise ValueError(f'Shared entry anchor changed: {path}: {old!r}')
        text = text.replace(old, new, 1)
    return (b'\xef\xbb\xbf' if bom else b'') + text.replace('\n', newline).encode('utf-8')


def write_files(directory: Path, files: dict[str, bytes]) -> None:
    directory.mkdir(parents=True, exist_ok=False)
    for name, data in sorted(files.items()):
        target = directory / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


def write_csv(path: Path, rows: list[dict]) -> None:
    with path.open('w', encoding='utf-8', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path, help='New disposable directory, must not exist.')
    args = parser.parse_args()
    output = args.output.resolve()
    if output.exists() or output == ROOT or ROOT in output.parents:
        raise SystemExit('Output must be a new directory outside Generator source.')
    reference = read_reference()
    source = {p: b for p, b in reference.items() if is_source(p)}
    trial = dict(source)
    removed = {p: b for p, b in source.items() if (p.startswith(DEPT_CLIENT) or p.startswith(DEPT_SERVER)) and p != LOOKUP}
    for p in removed:
        del trial[p]
    for p in SHARED_EDITS:
        trial[p] = patch(p, source[p])
    # Explicitly retain all SQL, security and other business modules. Do not invent replacements.
    assert LOOKUP in trial and 'database/Tables/011_Department.sql' in trial
    assert all(trial[p] == b for p, b in source.items() if p not in removed and p not in SHARED_EDITS)
    assert all(p not in trial for p in removed)
    output.mkdir(parents=True)
    write_files(output / 'RetainedDependencies_Source', source)
    write_files(output / 'DepartmentSeparation_Trial', trial)
    write_files(output / 'Department_Implementation_Patterns', {p: b for p, b in source.items() if p.startswith((DEPT_CLIENT, DEPT_SERVER))})
    rows = []
    for p, b in sorted(reference.items()):
        if p not in source:
            action, reason = 'Excluded historical evidence', 'Not application/development source; immutable reference remains available'
        elif p in removed:
            action, reason = 'Proposed separation', 'Department CRUD implementation pattern; exact ownership review pending'
        elif p in SHARED_EDITS:
            action, reason = 'Proposed shared edit', 'Exact menu, management-popup or DI entry; review only'
        elif p == LOOKUP:
            action, reason = 'Retained protected lookup', 'Existing Employee lookup.department action uses GridId 1011'
        elif p.startswith('database/'):
            action, reason = 'Retained SQL contract', 'Preserve FK, options, metadata and source assembly until SQL disposition approved'
        elif any(p.lower().startswith(prefix + m + '/') for prefix in ('client/src/modules/', 'server/ptsoffice.api/modules/') for m in BUSINESS):
            action, reason = 'Retained business dependency', 'Not approved as reusable static or generated; unchanged for security/behavior closure'
        elif p.startswith(('client/tests/', 'server/tests/', 'scripts/', 'server/tools/')):
            action, reason = 'Development/verification source', 'Retained for original/full contract verification; trial-specific acceptance pending'
        else:
            action, reason = 'Retained source', 'Byte-identical candidate, final D02 classification not approved'
        rows.append({'Path':p, 'OriginalSHA256':sha(b), 'OriginalBytes':len(b), 'ReviewAction':action,
                     'Reason':reason, 'RetainedSourceSHA256':sha(source[p]) if p in source else '',
                     'TrialSHA256':sha(trial[p]) if p in trial else '', 'TrialDestination':p if p in trial else '',
                     'ProductionWriteApproved':'false'})
    write_csv(output / 'Base_Review_Inventory.csv', rows)
    with (output / 'Proposed_Shared_Registration.diff').open('w', encoding='utf-8', newline='\n') as stream:
        for p in SHARED_EDITS:
            stream.writelines(difflib.unified_diff(source[p].decode('utf-8-sig').splitlines(True), trial[p].decode('utf-8-sig').splitlines(True), 'reference/'+p, 'trial/'+p))
    write_csv(output / 'Department_Separation_Exact_Paths.csv', [row for row in rows if row['Path'] in removed or row['Path'] in SHARED_EDITS or row['Path'] == LOOKUP])
    summary = {'referenceSha256':PIN, 'referenceFiles':len(reference), 'retainedSourceFiles':len(source),
               'trialFiles':len(trial), 'trialRemoved':len(removed), 'trialModified':len(SHARED_EDITS),
               'trialUnchanged':len(trial)-len(SHARED_EDITS), 'actions':dict(Counter(row['ReviewAction'] for row in rows)),
               'activeSkeletonChanged':False, 'releaseApproved':False,
               'blockers':['D02 exact ownership and shared registration approval', 'Department lookup/GridId/physical table and mixed navigation metadata still required', 'Employee/Phone/Skill retained; security and audience contracts unresolved', 'Trial disables Department management registration; approval required before release']}
    (output / 'Summary.json').write_text(json.dumps(summary, indent=2)+'\n', encoding='utf-8')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
