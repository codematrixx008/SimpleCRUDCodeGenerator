#!/usr/bin/env python3
"""Independent assembly of a disposable target from offline template/fixture outputs.
Not the native .NET ZIP endpoint and not production workspace Apply."""
import csv, difflib, hashlib, json, os, re, subprocess, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'Server/Templates/SmartOffice/Skeleton/HRMS-Dec01'
EVIDENCE = ROOT / 'docs/v2/evidence/p07'
EVIDENCE.mkdir(parents=True, exist_ok=True)
REF = ROOT / 'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip'
H = lambda data: hashlib.sha256(data).hexdigest()
manifest = json.loads((BASE / 'manifest.json').read_bytes())
assert H(REF.read_bytes()) == manifest['referenceSha256']
assert H((BASE / 'manifest.json').read_bytes()) == 'ff64e08b63c16f2012a9ede02ffb22b28eedde07ca86a3cdbbbad7250c0bee1c'
base = {f['relativePath']: (BASE/'files'/f['relativePath']).read_bytes() for f in manifest['files'] if f['operation'] != 'MetadataGeneration'}
assert len(base) == 1707
for f in manifest['files']:
    if f['relativePath'] in base: assert H(base[f['relativePath']]) == f['sha256']
reserved = {f['relativePath'] for f in manifest['files'] if f['operation'] == 'MetadataGeneration'}
react_prefix = 'client/src/modules/departments/'
popup = react_prefix + 'popups/DepartmentManagePopup.tsx'
shared = ['client/src/app/config/sidebarMenu.ts','client/src/app/providers/AppOptionActions.tsx','server/ptsOffice.Api/Program.cs']
review_source = (ROOT/'Server/Compatibility/Generation/Services/Dec01DepartmentIntegrationReview.cs').read_text()
assert len(reserved) == 26 and popup in reserved
outputs = {}
for folder in ['p05-react','p06']:
    oracle = ROOT/'docs/v2/evidence'/folder/'oracle'
    outputs.update({p.relative_to(oracle).as_posix(): p.read_bytes() for p in oracle.rglob('*') if p.is_file()})
for relative, fixture in {
    'config/department.schema.ts': 'docs/dec01/evidence/department.schema.offline-oracle.ts',
    'form/DepartmentDetailForm.tsx': 'generated/form-tsx-reference/departments/DepartmentDetailForm.tsx',
    'model/DepartmentModel.ts': 'generated/dec01-integration-oracle/DepartmentModel.ts',
    'pages/DepartmentList.tsx': 'generated/dec01-integration-oracle/DepartmentList.tsx',
    'pages/DepartmentDetail.tsx': 'generated/reference-pair/departments/DepartmentDetail.tsx',
}.items(): outputs[react_prefix + relative] = (ROOT/fixture).read_bytes()
assert len(outputs) == 25 and set(outputs) == reserved - {popup}
assert not set(outputs) & set(base)
with zipfile.ZipFile(REF) as z:
    ref = lambda path: z.read('BTS_Office_Employee/' + path)
    result = dict(base)
    result.update(outputs)
    result[popup] = ref(popup)
    assert H(result[popup]) in review_source
    # Restore only the exact known separation edits; prove the rest of each file is identical.
    diff = []
    for path in shared:
        before, after = base[path], ref(path)
        assert H(before) in review_source and H(after) in review_source
        result[path] = after
        diff.extend(difflib.unified_diff(before.decode().splitlines(True), after.decode().splitlines(True), fromfile='Base/'+path, tofile='Review/'+path))
    assert len(result) == 1733
    assert {p for p in base if base[p] != result[p]} == set(shared)
    assert set(result) - set(base) == reserved
    assert all(result[p] == ref(p) for p in base if p.startswith('database/'))
    assert result[react_prefix+'popups/DepartmentSearchPopup.tsx'] == base[react_prefix+'popups/DepartmentSearchPopup.tsx']
    # Compare all shared changes against the previously reviewed separation diff by exact before/after payload.
    delta = ''.join(diff)
    expected_adds = ['import { departmentModule }', "key: 'departments'", 'import { DepartmentManagePopup }', "registry.register('manage.department'", 'using ptsOffice.Api.Modules.Departments;', 'AddScoped<DepartmentRepository>();', 'AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentQueries>', 'AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentWriteRepository>', 'AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentService,']
    additions = [line[1:] for line in delta.splitlines() if line.startswith('+') and not line.startswith('+++')]
    assert len(additions) == 10 and sum('Building2' in x and 'lucide-react' in x for x in additions)==1
    assert all(sum(x in line for line in additions)==1 for x in expected_adds)
    deletions = [line[1:] for line in delta.splitlines() if line.startswith('-') and not line.startswith('---')]
    assert len(deletions) == 1 and 'lucide-react' in deletions[0] and 'Building2' not in deletions[0]
    (EVIDENCE/'Shared_Registration_Restore.diff').write_text(delta)
    rows = [{'Path':p,'Operation':'GeneratedOfflineOracle' if p in outputs else 'ProtectedSourceCopy' if p==popup else 'SharedRegistrationReview' if p in shared else 'BaseCopy', 'BaseSHA256':H(base[p]) if p in base else '', 'ReviewSHA256':H(result[p]),'ReferenceSHA256':H(ref(p))} for p in sorted(result)]
    with (EVIDENCE/'Integrated_Source_Mapping.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
    # Actual source-only verification in a new disposable directory; no user's project is changed.
    with tempfile.TemporaryDirectory(prefix='hrms-integration-oracle-') as folder:
        target=Path(folder)
        for path,data in result.items():
            file=target/path; file.parent.mkdir(parents=True,exist_ok=True);file.write_bytes(data)
        for name,cmd in [('Local_Import_Audit',['node',str(ROOT/'scripts/test-v2-base-local-imports.cjs'),str(target)]),('Full_Module_Structure',['node','scripts/check-module-structure.mjs']),('Application_Controls',['node','scripts/check-application-controls.mjs'])]:
            p=subprocess.run(cmd,cwd=target,capture_output=True,text=True)
            (EVIDENCE/(name+'.log')).write_text(p.stdout+p.stderr)
            if p.returncode: raise RuntimeError(name+' failed; see evidence')
        # Restore original file set and contents in the disposable trial, checking exact inverse.
        for p in reserved: (target/p).unlink()
        for p in shared: (target/p).write_bytes(base[p])
        assert {p.relative_to(target).as_posix():H(p.read_bytes()) for p in target.rglob('*') if p.is_file()} == {p:H(b) for p,b in base.items()}
    if os.environ.get('P07_REVIEW_ZIP'):
        path=Path(os.environ['P07_REVIEW_ZIP'])
        with zipfile.ZipFile(path,'x',compression=zipfile.ZIP_DEFLATED) as archive:
            for p,data in sorted(result.items()):archive.writestr(p,data)
            archive.writestr('department-integration-review.json',json.dumps({'status':'Offline oracle assembly; no native generation, live SQL or workspace Apply verified','files':rows},indent=2))
        with zipfile.ZipFile(path) as archive:
            assert archive.testzip() is None and len(archive.namelist())==1734
            assert all(H(archive.read(p))==H(b) for p,b in result.items())
assert 'CreateFreshZip' in review_source and 'expectedFingerprint' in review_source
assert 'HRMS_BASE_ONLY' in (ROOT/'Server/CodeGeneration/Adapters/WorkspaceGenerationSource.cs').read_text()
print('PASS: 25 independently expanded artifacts, 1 protected popup, 3 exact shared restorations; 1,733-file disposable source; imports, original module structure, controls and inverse restoration. Native ZIP/Apply not executed.')
