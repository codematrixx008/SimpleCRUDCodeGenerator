"""Stage verified *native offline* Department A/B candidates in disposable AR03 copies.
No SDK/SQL/browser needed to prepare. Does not build, execute SQL, or publish to a real project.
Run from an urgent full-testing backup containing the recorded native outputs.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil

PACKAGE = Path(__file__).resolve().parents[2]
REFERENCE = PACKAGE / 'BootstrapSource'
PILOT = PACKAGE / 'TESTING_BACKUP' / 'department-native-pilot'


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def safe(root, relative):
    p = PurePosixPath(relative)
    if not relative or p.is_absolute() or '..' in p.parts or '\\' in relative or ':' in relative:
        raise ValueError(f'Unsafe artifact path: {relative}')
    resolved = root.joinpath(*p.parts).resolve()
    if not resolved.is_relative_to(root.resolve()):
        raise ValueError(f'Artifact path escapes root: {relative}')
    return resolved


def require(condition, message):
    if not condition:
        raise ValueError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path, help='New disposable directory outside the backup package')
    args = parser.parse_args()
    out = args.destination.resolve()
    require(not out.exists() and not out.is_relative_to(PACKAGE) and not PACKAGE.is_relative_to(out),
            'Choose a nonexistent destination outside the backup package.')
    archive_manifest = json.loads((PACKAGE / 'PACKAGE_MANIFEST.json').read_text())['entries']
    base_paths = {p.relative_to(PACKAGE).as_posix() for p in REFERENCE.rglob('*') if p.is_file()}
    expected_base_paths = {p for p in archive_manifest if p.startswith('BootstrapSource/')}
    require(base_paths == expected_base_paths, 'Unexpected or missing reference files')
    for relative in sorted(expected_base_paths):
        require(digest(safe(PACKAGE, relative)) == archive_manifest[relative], 'Reference hash mismatch: '+relative)
    require(len(expected_base_paths) == 1871, 'Unexpected AR03 inventory size')
    a = PILOT / 'departments'; b = PILOT / 'department-two-sections'
    review = json.loads((a / 'generation-review.json').read_text())
    reviewed = {f['RelativePath']: f for f in review['Files']}
    require(len(reviewed) == len(review['Files']), 'Duplicate review path')
    expected_ids = {f'R{i:02}' for i in range(1, 15)} | {f'B{i:02}' for i in range(1, 10)}
    standard = {p: f for p, f in reviewed.items() if f['TemplateId'] in expected_ids}
    require(len(standard) == 23 and {f['TemplateId'] for f in standard.values()} == expected_ids, 'Incomplete standard pilot')
    for relative, entry in reviewed.items():
        actual = digest(safe(a, relative))
        require(actual == entry['GeneratedHash'] == entry['StagedSha256'], 'A review hash mismatch: '+relative)
        require(actual == archive_manifest[(a / relative).relative_to(PACKAGE).as_posix()], 'A package hash mismatch: '+relative)
    b_paths = {p.relative_to(b).as_posix() for p in b.rglob('*') if p.is_file()}
    require(b_paths == set(standard), 'Unexpected or missing B artifact')
    changes = []
    for relative, entry in standard.items():
        actual = digest(safe(b, relative))
        require(actual == archive_manifest[(b / relative).relative_to(PACKAGE).as_posix()], 'B package hash mismatch: '+relative)
        if actual != entry['GeneratedHash']:
            changes.append(entry['TemplateId'])
    require(sorted(changes) == ['R05', 'R09'], f'Unexpected layout delta: {changes}')
    out.mkdir(parents=True)
    result = {'source': 'Retained native offline pilot, not live committed A/B or target build',
              'referenceFiles': len(base_paths), 'AReviewedFiles': len(reviewed), 'BStandardFiles': len(standard),
              'changedTemplateIds': sorted(changes), 'targets': {}}
    for label, variant in [('A-original', a), ('B-two-sections', b)]:
        target = out / label
        shutil.copytree(REFERENCE, target)
        for relative in reviewed:
            # A's reviewed shared integration candidates are reused for B, whose standard delta is layout only.
            source = safe(variant if relative in standard else a, relative)
            destination = safe(target, relative)
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, destination)
            require(digest(destination) == digest(source), 'Target copy mismatch: '+relative)
        for relative in ['client/src/modules/departments/popups/DepartmentManagePopup.tsx',
                         'client/src/modules/departments/popups/DepartmentSearchPopup.tsx']:
            require(digest(safe(target, relative)) == digest(safe(REFERENCE, relative)), 'Authored popup altered')
        result['targets'][label] = {'path': str(target), 'overlayFiles': len(reviewed),
                                    'sharedSource': 'A reviewed native candidates', 'sqlExecuted': False,
                                    'buildExecuted': False}
    (out / 'staging-report.json').write_text(json.dumps(result, indent=2)+'\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
