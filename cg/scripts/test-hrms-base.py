#!/usr/bin/env python3
"""Regression checks for the Dec01 Base source pack; no native/runtime assertions."""
import importlib.util
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('hrms_base', ROOT / 'scripts/hrms-base.py')
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)


class BasePackTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest, cls.files = base.verify_pack()
        cls.original = base.review.read_reference()
        cls.entries = {x['relativePath']: x for x in cls.manifest['files']}

    def test_three_categories_and_operations(self):
        self.assertEqual({x['category'] for x in self.entries.values()}, {'StaticFramework', 'StaticModule', 'GeneratedModule'})
        self.assertEqual({x['operation'] for x in self.entries.values()}, {'DirectCopy', 'CopySource', 'MetadataGeneration'})
        self.assertEqual(len(self.entries), 1733)
        self.assertEqual(len(self.files), 1707)
        self.assertFalse(any(x['generatorWriteAllowed'] for x in self.entries.values()))

    def test_exact_department_separation_and_protection(self):
        removed = {p for p,x in self.entries.items() if x['operation']=='MetadataGeneration'}
        expected = {p for p in self.original if p.startswith((base.review.DEPT_CLIENT,base.review.DEPT_SERVER)) and p != base.review.LOOKUP}
        self.assertEqual(removed,expected)
        self.assertEqual(len(removed),26)
        self.assertTrue(removed.isdisjoint(self.files))
        self.assertEqual(self.files[base.review.LOOKUP],self.original[base.review.LOOKUP])
        self.assertEqual({p for p,b in self.files.items() if b != self.original[p]},set(base.review.SHARED_EDITS))
        self.assertTrue(all(self.files[p] == b for p,b in self.original.items() if p.startswith('database/') and base.review.is_source(p)))

    def test_new_copy_and_existing_destination_rejection(self):
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/'HRMS'
            base.initialize(target)
            copied={p.relative_to(target).as_posix():p.read_bytes() for p in target.rglob('*') if p.is_file() and '.codegen' not in p.relative_to(target).parts}
            self.assertEqual(copied,self.files)
            identity=json.loads((target/'.codegen/project.json').read_text())
            self.assertEqual(identity['targetContract'],base.CONTRACT)
            # The native workspace now recognizes the separate copy-only contract.
            contracts=(ROOT/'Server/Workspace/Contracts/WorkspaceContracts.cs').read_text()
            self.assertIn(base.CONTRACT,contracts)
            guard=(ROOT/'Server/ChangeManagement/Review/WorkspacePreviewService.cs').read_text()
            self.assertIn('HRMS_BASE_ONLY',guard)
            self.assertEqual(json.loads((target/'.codegen/hrms-base-manifest.json').read_text()),self.manifest)
            with self.assertRaises(ValueError): base.initialize(target)
            self.assertEqual((target/'client/package.json').read_bytes(),self.files['client/package.json'])

    def test_mutated_pack_manifest_and_bytes_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            pack=Path(tmp)/'pack'
            shutil.copytree(base.PACK,pack)
            p=pack/'files/client/package.json'
            original=p.read_bytes()
            p.write_bytes(original+b'\n')
            with self.assertRaises(ValueError): base.verify_pack(pack)
            p.write_bytes(original)
            m=pack/'manifest.json'
            data=json.loads(m.read_text()); data['files'][0]['generatorWriteAllowed']=True
            m.write_text(json.dumps(data))
            with self.assertRaises(ValueError): base.verify_pack(pack)
            m.write_text(json.dumps(self.manifest))
            p.unlink()
            with self.assertRaises(ValueError): base.verify_pack(pack)

    def test_fresh_rebuild_is_identical(self):
        with tempfile.TemporaryDirectory() as tmp:
            pack=Path(tmp)/'pack'
            base.build_pack(pack)
            manifest,files=base.verify_pack(pack)
            self.assertEqual(manifest,self.manifest)
            self.assertEqual(files,self.files)

    def test_unsafe_destination_rejected(self):
        with self.assertRaises(ValueError):
            base.initialize(ROOT/'scripts'/'..'/'not-a-real-project')
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'target'; p.mkdir()
            linked=Path(tmp)/'link'
            try: linked.symlink_to(p,target_is_directory=True)
            except OSError: self.skipTest('Symlink creation unavailable')
            with self.assertRaises(ValueError): base.initialize(linked/'new')


if __name__ == '__main__': unittest.main(verbosity=2)
