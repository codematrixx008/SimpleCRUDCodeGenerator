#!/usr/bin/env python3
"""Fresh disposable migration fixtures; no native API or SQL assertions."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'scripts/bsync-workspace-migration.py'
ARGS = argparse.ArgumentParser()
ARGS.add_argument('--old-baseline', type=Path, required=True)
options, rest = ARGS.parse_known_args()
OLD = options.old_baseline.resolve()


def sha(data):
    return hashlib.sha256(data).hexdigest()


class Migration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.temp.name)
        cls.old = cls.root / 'original'
        with zipfile.ZipFile(OLD) as archive:
            archive.extractall(cls.root / 'old')
        shutil.move(str(next((cls.root / 'old').iterdir())), cls.old)
        state = cls.old / '.codegen'
        state.mkdir()
        (state / 'snapshots').mkdir()
        cls.identity = 'a' * 32
        cls.contract = 'SmartOffice-Employee-20261127-SQL2019'
        cls.project = dict(version=2, projectId=cls.identity, name='Test migration', targetContract=cls.contract,
                           metadataScope='DefaultConnection', layout=dict(clientRoot='client', apiProject='server/ptsOffice.Api/ptsOffice.Api.csproj', rootNamespace='ptsOffice.Api'))
        cls.removed = 'server/ptsOffice.Api/Modules/Countries/Data/ICountryReadRepository.cs'
        # Pick the actual old path associated with a moved registry ID.
        registry = json.loads((ROOT / 'Server/Templates/SmartOffice/Configuration/module-artifacts.json').read_text())['artifacts']
        target = next(a for a in registry if a['relativePath'].endswith('/ICountryQueries.cs'))
        cls.artifact_id = target['artifactId']
        candidates = [p for p in (cls.old / 'server/ptsOffice.Api/Modules/Countries/Data').glob('I*') if 'Queries' in p.name or 'Read' in p.name]
        if not candidates:
            candidates = list((cls.old / 'server/ptsOffice.Api/Modules/Countries').rglob('I*Query*.cs'))
        if not candidates:
            raise AssertionError('Old query interface not found')
        cls.removed = candidates[0].relative_to(cls.old).as_posix()
        data = (cls.old / cls.removed).read_bytes()
        h = sha(data)
        (state / 'snapshots' / h).write_bytes(data)
        cls.manifest = dict(version=2, workspaceId=cls.identity, projectId=cls.identity, targetContract=cls.contract,
                            artifacts={cls.artifact_id: dict(artifactId=cls.artifact_id, relativePath=cls.removed, generatedHash=h, appliedHash=h, ownership='Generated', planFingerprint='fixture')})
        (state / 'project.json').write_text(json.dumps(cls.project))
        (state / 'manifest.json').write_text(json.dumps(cls.manifest))
        (cls.old / 'client/src/developer-owned-fixture.ts').write_text('export const authored = true;\n')

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def run_cli(self, workspace, plan, *args, success=True):
        proc = subprocess.run([sys.executable, str(SCRIPT), str(workspace), '--old-baseline', str(OLD), '--plan', str(plan), *map(str,args)], capture_output=True, text=True)
        self.assertEqual(proc.returncode == 0, success, proc.stdout + proc.stderr)
        return proc

    def test_exact_retirement_and_clone(self):
        plan = self.root / 'success.json'
        result = self.run_cli(self.old, plan)
        print(result.stdout.strip())
        review = json.loads(plan.read_text())
        self.assertFalse(any(x['action'] == 'Conflict' for x in review['changes']))
        destination = self.root / 'migrated'
        self.run_cli(self.old, plan, '--apply-to', destination, '--approve-plan-sha256', sha(plan.read_bytes()))
        state = destination / '.codegen'
        new_manifest = json.loads((state / 'manifest.json').read_text())
        self.assertNotEqual(new_manifest['projectId'], self.identity)
        self.assertEqual(new_manifest['targetContract'], 'SmartOffice-Employee-20261130-BSYNC-V1')
        self.assertFalse((destination / self.removed).exists())
        self.assertNotIn(self.artifact_id, new_manifest['artifacts'])
        self.assertTrue((self.old / self.removed).exists())
        self.assertEqual(json.loads((self.old / '.codegen/manifest.json').read_text()), self.manifest)
        self.assertTrue((destination / 'client/src/developer-owned-fixture.ts').exists())
        self.assertEqual(len(list((state / 'snapshots').iterdir())), 1)
        self.assertTrue(json.loads((state / 'bsync-migration.json').read_text())['retiredArtifacts'])
        self.run_cli(self.old, plan, '--apply-to', destination, '--approve-plan-sha256', sha(plan.read_bytes()), success=False)

    def test_conflict_and_stale_approval(self):
        workspace = self.root / 'conflict'; shutil.copytree(self.old, workspace)
        plan = self.root / 'conflict.json'; self.run_cli(workspace, plan)
        (workspace / self.removed).write_text('// developer changes')
        destination = self.root / 'refused'
        self.run_cli(workspace, plan, '--apply-to', destination, '--approve-plan-sha256', sha(plan.read_bytes()), success=False)
        fresh = self.root / 'conflict-new.json'; self.run_cli(workspace, fresh)
        self.assertTrue(any(x['action'] == 'Conflict' for x in json.loads(fresh.read_text())['changes']))
        self.run_cli(workspace, fresh, '--apply-to', destination, '--approve-plan-sha256', sha(fresh.read_bytes()), success=False)
        self.assertFalse(destination.exists())
        self.assertEqual((workspace / self.removed).read_text(), '// developer changes')

    def test_missing_ancestor_and_pending_journal(self):
        workspace = self.root / 'missing'; shutil.copytree(self.old, workspace)
        next((workspace / '.codegen/snapshots').iterdir()).unlink()
        self.run_cli(workspace, self.root / 'missing.json', success=False)
        workspace = self.root / 'pending'; shutil.copytree(self.old, workspace)
        journal = workspace / '.codegen/history' / ('b'*32) / 'journal.json'
        journal.parent.mkdir(parents=True); journal.write_text(json.dumps({'state':'Pending'}))
        self.run_cli(workspace, self.root / 'pending.json', success=False)


if __name__ == '__main__':
    unittest.main(argv=[sys.argv[0], *rest], verbosity=2)
