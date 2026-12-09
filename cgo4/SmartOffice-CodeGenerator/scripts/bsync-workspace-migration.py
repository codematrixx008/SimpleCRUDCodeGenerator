#!/usr/bin/env python3
"""Review a pinned baseline delta, then apply it only to a new disposable clone.
No writes to source workspace or database; no automatic ownership adoption.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil
import stat
import tempfile
import uuid
import zipfile

ROOT = Path(__file__).resolve().parents[1]
LINEAGE = json.loads((ROOT / 'docs/bsync-v1/baseline-lineage.json').read_text())
REGISTRY = ROOT / 'Server/Templates/SmartOffice/Configuration/module-artifacts.json'
SKIP_DIRS = {'.git', 'node_modules', 'bin', 'obj', 'dist', '.vs'}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return (json.dumps(value, indent=2, sort_keys=True) + '\n').encode()


def safe_relative(value):
    if not isinstance(value, str) or '\\' in value or ':' in value:
        raise ValueError(f'Unsafe path: {value!r}')
    parts = value.split('/')
    if any(not p or p in ('.', '..') or p.endswith(('.', ' ')) for p in parts):
        raise ValueError(f'Unsafe path: {value!r}')
    return PurePosixPath(value)


def load_archive(path, label):
    data = Path(path).read_bytes()
    if digest(data) != LINEAGE[label]['sha256']:
        raise ValueError(f'{label} baseline SHA-256 mismatch')
    result = {}
    with zipfile.ZipFile(path) as archive:
        for item in archive.infolist():
            if item.is_dir():
                continue
            parts = safe_relative(item.filename).parts
            if len(parts) < 2 or stat.S_ISLNK(item.external_attr >> 16):
                raise ValueError('Unexpected archive entry')
            relative = '/'.join(parts[1:])
            if relative.casefold() in {p.casefold() for p in result}:
                raise ValueError('Duplicate archive path')
            result[relative] = archive.read(item)
    return result


def inventory(root):
    """Reject links/reparse points rather than following files outside the workspace."""
    files = {}
    seen = set()
    for path in root.rglob('*'):
        relative = path.relative_to(root)
        if any(part in SKIP_DIRS for part in relative.parts):
            continue
        info = path.lstat()
        if path.is_symlink() or getattr(info, 'st_file_attributes', 0) & 0x400:
            raise ValueError(f'Workspace link/reparse point: {relative}')
        if path.is_dir():
            continue
        if not path.is_file():
            raise ValueError(f'Unsupported workspace file: {relative}')
        key = relative.as_posix()
        if key.casefold() in seen:
            raise ValueError(f'Case-colliding workspace file: {key}')
        seen.add(key.casefold())
        files[key] = digest(path.read_bytes())
    return files


def read_state(root, files):
    manifest_path = '.codegen/manifest.json'
    project_path = '.codegen/project.json'
    if manifest_path not in files or project_path not in files:
        raise ValueError('Migration requires an initialized v2 portable workspace; unregistered/v1 workspaces require manual review.')
    manifest = json.loads((root / manifest_path).read_bytes())
    project = json.loads((root / project_path).read_bytes())
    contract = LINEAGE['previous']['contract']
    if (manifest.get('version') != 2 or project.get('version') != 2 or
        manifest.get('projectId') != project.get('projectId') or not project.get('projectId') or
        manifest.get('targetContract') != contract or project.get('targetContract') != contract or
        project.get('metadataScope') != 'DefaultConnection' or project.get('layout') != {
            'clientRoot': 'client', 'apiProject': 'server/ptsOffice.Api/ptsOffice.Api.csproj', 'rootNamespace': 'ptsOffice.Api'}):
        raise ValueError('Unsupported or inconsistent portable workspace identity')
    uuid.UUID(hex=project['projectId'])
    artifacts = manifest.get('artifacts')
    if not isinstance(artifacts, dict) or len(artifacts) > 4000:
        raise ValueError('Invalid manifest artifacts')
    paths = set()
    for key, artifact in artifacts.items():
        path = safe_relative(artifact['relativePath']).as_posix()
        if (key != artifact['artifactId'] or artifact['ownership'] != 'Generated' or
            path.casefold() in paths or path.startswith('.codegen/')):
            raise ValueError(f'Invalid manifest artifact: {key}')
        paths.add(path.casefold())
        for name in ('generatedHash', 'appliedHash'):
            h = artifact[name]
            if len(h) != 64 or any(c not in '0123456789abcdef' for c in h):
                raise ValueError(f'Invalid artifact hash: {key}')
        if files.get('.codegen/snapshots/' + artifact['generatedHash']) != artifact['generatedHash']:
            raise ValueError(f'Missing/corrupt generated ancestor: {key}')
    # Do not migrate a workspace with interrupted transactions. History remains in the original.
    history = root / '.codegen/history'
    if history.exists():
        for entry in history.iterdir():
            if not entry.is_dir() or not (entry / 'journal.json').is_file():
                raise ValueError(f'Incomplete transaction history: {entry.name}')
    for path in files:
        if path.startswith('.codegen/history/') and path.endswith('/journal.json'):
            journal = json.loads((root / path).read_bytes())
            if journal.get('state') not in ('Committed', 'RolledBack'):
                raise ValueError(f'Unresolved transaction: {path}')
    return manifest, project


def selected_path(path):
    # Docs and historical verification remain outside source migration. Never overwrite local configuration.
    parts = PurePosixPath(path).parts
    return (parts[0] in ('client', 'server', 'database', 'scripts') or path in ('README.md', 'AGENTS.md')) and not any(
        p in SKIP_DIRS or p == 'App_Data' or p.startswith('.env') or '.local.' in p.lower() or
        p.lower() == 'appsettings.development.json' or 'secret' in p.lower() for p in parts)


def build_plan(root, old, new, files, manifest):
    registry = {a['artifactId']: a['relativePath'] for a in json.loads(REGISTRY.read_text())['artifacts']}
    owners = {a['relativePath']: a for a in manifest['artifacts'].values()}
    rows = []
    current_case = {p.casefold(): p for p in files}
    for path in sorted(old.keys() | new.keys()):
        before, after = old.get(path), new.get(path)
        if before == after:
            continue
        previous = digest(before) if before is not None else None
        latest = digest(after) if after is not None else None
        current = files.get(path)
        owner = owners.get(path)
        if not selected_path(path):
            action = 'Excluded'; reason = 'Non-source or local configuration; retained as-is.'
        elif path.casefold() in current_case and current_case[path.casefold()] != path:
            action = 'Conflict'; reason = 'Case-only path collision; review on a separate copy.'
        elif current == latest:
            action = 'AlreadyCurrent'; reason = 'Workspace already equals latest.'
        elif current != previous:
            action = 'Conflict'; reason = 'Workspace differs from pinned ancestor; reconcile manually before migration.'
        elif owner and (current != owner['appliedHash'] or owner['generatedHash'] != owner['appliedHash']):
            action = 'Conflict'; reason = 'Tracked developer/merge changes must be preserved.'
        elif latest is None:
            action = 'Retire'; reason = 'Exact old content; explicit retirement approval required.'
        else:
            action = 'Create' if previous is None else 'Update'; reason = 'Exact pinned ancestor or new file.'
        rows.append(dict(path=path, oldHash=previous, currentHash=current, newHash=latest, action=action, reason=reason,
                         artifactId=owner['artifactId'] if owner else None))
    # Do not carry stale artifact IDs whose reviewed destination has moved. Retire only unchanged owned paths.
    by_path = {r['path']: r for r in rows}
    for key, owner in manifest['artifacts'].items():
        path = owner['relativePath']
        row = by_path.get(path)
        destination = registry.get(key)
        if destination and destination != path:
            if (row and row['action'] == 'Retire' and destination in new and
                files.get(path) == owner['appliedHash'] == owner['generatedHash']):
                row['replacementPath'] = destination
            else:
                rows.append(dict(path=path, action='Conflict', artifactId=key, reason='Moved registry artifact requires manual ownership reconciliation.', replacementPath=destination))
        elif row and row['newHash'] is None and row['action'] != 'Retire':
            rows.append(dict(path=path, action='Conflict', artifactId=key, reason='Removed tracked artifact is not an explicitly reviewable exact retirement.'))
    return dict(version=1, source=str(root), sourceInventoryHash=digest(json_bytes(files)),
                baseline=LINEAGE['previous'], target=LINEAGE['current'], registryHash=digest(REGISTRY.read_bytes()), changes=rows)


def migrate(root, destination, plan, new, manifest, project):
    if any(row['action'] == 'Conflict' for row in plan['changes']):
        raise ValueError('Conflicts remain; no clone created. Resolve manually in an intermediate copy and re-preview.')
    if destination.exists() or root == destination or root in destination.parents or destination in root.parents:
        raise ValueError('Destination must be a new separate directory')
    destination.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix='.bsync-stage-', dir=destination.parent))
    try:
        # The original is never altered. The clone retains all source and snapshots, but not active old journals/builds.
        shutil.copytree(root, staging, dirs_exist_ok=True, ignore=shutil.ignore_patterns(*SKIP_DIRS), symlinks=True)
        if digest(json_bytes(inventory(staging))) != plan['sourceInventoryHash'] or digest(json_bytes(inventory(root))) != plan['sourceInventoryHash']:
            raise ValueError('Workspace changed after preview')
        retired = []
        for row in plan['changes']:
            action = row['action']
            path = staging / safe_relative(row['path'])
            if action in ('Create', 'Update'):
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(new[row['path']])
            elif action == 'Retire':
                path.unlink()
                if row['artifactId']:
                    retired.append(manifest['artifacts'].pop(row['artifactId']))
        # Existing generated ancestors and applied hashes are not reset to new baseline hashes.
        # A future generator preview must review external changes or explicitly adopt new files.
        original_id = project['projectId']
        new_id = uuid.uuid4().hex
        project.update(projectId=new_id, targetContract=LINEAGE['current']['contract'])
        manifest.update(projectId=new_id, workspaceId=new_id, targetContract=LINEAGE['current']['contract'])
        state = staging / '.codegen'
        history = state / 'history'
        if history.exists():
            history.rename(state / ('pre-bsync-history-' + original_id))
        (state / 'project.json').write_bytes(json_bytes(project))
        (state / 'manifest.json').write_bytes(json_bytes(manifest))
        (state / 'bsync-migration.json').write_bytes(json_bytes(dict(originalProjectId=original_id,
            newProjectId=new_id, reviewedPlanHash=digest(json_bytes(plan)), retiredArtifacts=retired, plan=plan)))
        if digest(json_bytes(inventory(root))) != plan['sourceInventoryHash']:
            raise ValueError('Original changed during migration')
        if destination.exists():
            raise ValueError('Destination appeared during migration')
        staging.rename(destination)
    finally:
        if staging.exists():
            shutil.rmtree(staging)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workspace', type=Path)
    parser.add_argument('--old-baseline', type=Path, required=True)
    parser.add_argument('--new-baseline', type=Path, default=ROOT / 'baseline' / LINEAGE['current']['archive'])
    parser.add_argument('--plan', type=Path, required=True)
    parser.add_argument('--apply-to', type=Path)
    parser.add_argument('--approve-plan-sha256')
    args = parser.parse_args()
    root = args.workspace.resolve(strict=True)
    plan_path = args.plan.resolve()
    if root == plan_path or root in plan_path.parents:
        raise ValueError('Write review plan outside source workspace')
    old, new = load_archive(args.old_baseline, 'previous'), load_archive(args.new_baseline, 'current')
    files = inventory(root)
    manifest, project = read_state(root, files)
    plan = build_plan(root, old, new, files, manifest)
    if args.apply_to:
        expected = digest(json_bytes(plan))
        if args.approve_plan_sha256 != expected or plan_path.read_bytes() != json_bytes(plan):
            raise ValueError('Plan changed or explicit SHA-256 approval missing; re-preview')
        migrate(root, args.apply_to.resolve(), plan, new, manifest, project)
        print('Migration clone created; register the new directory as Existing. Original is rollback source.')
    else:
        # Exclusive creation avoids overwriting a previously approved plan.
        with plan_path.open('xb') as file:
            file.write(json_bytes(plan))
        print('Review plan SHA-256:', digest(json_bytes(plan)))
        print('Actions:', {a: sum(r['action'] == a for r in plan['changes']) for a in sorted({r['action'] for r in plan['changes']})})


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError, TypeError) as error:
        raise SystemExit(f'Migration refused: {error}')
