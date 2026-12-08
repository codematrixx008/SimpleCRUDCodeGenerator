#!/usr/bin/env python3
"""Verify exact separation scope against pinned source; does not run either API."""
import csv
import hashlib
import json
import sys
from pathlib import Path

base = Path(sys.argv[1]).resolve()
original = base / 'RetainedDependencies_Source'
trial = base / 'DepartmentSeparation_Trial'
patterns = base / 'Department_Implementation_Patterns'

def hashes(directory):
    return {p.relative_to(directory).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in directory.rglob('*') if p.is_file()}

a, b, c = map(hashes, (original, trial, patterns))
lookup = 'client/src/modules/departments/popups/DepartmentSearchPopup.tsx'
removed = set(a) - set(b)
changed = {p for p in a.keys() & b.keys() if a[p] != b[p]}
assert not set(b) - set(a), 'Unexpected trial file'
assert len(removed) == 26 and removed == set(c) - {lookup}
assert b[lookup] == a[lookup] == c[lookup]
assert changed == {'client/src/app/config/sidebarMenu.ts', 'client/src/app/providers/AppOptionActions.tsx', 'server/ptsOffice.Api/Program.cs'}
assert all(a[p] == c[p] for p in c)
assert all(a[p] == b[p] for p in a if p.startswith('database/'))
assert all(a[p] == b[p] for p in a if p.startswith(('server/ptsOffice.Api/Modules/Employees/', 'server/ptsOffice.Api/Infrastructure/')))
read = lambda p: (trial / p).read_text(encoding='utf-8-sig')
assert "registry.register('lookup.department'" in read('client/src/app/providers/AppOptionActions.tsx')
assert "registry.register('manage.department'" not in read('client/src/app/providers/AppOptionActions.tsx')
assert 'departmentModule' not in read('client/src/app/config/sidebarMenu.ts')
assert 'IDepartmentService' not in read('server/ptsOffice.Api/Program.cs')
assert 'AddScoped<IEntityOwnerAccessPolicy, EmployeeOwnerAccessPolicy>()' in read('server/ptsOffice.Api/Program.cs')
assert 'AddScoped<IAccountClaimContributor>' in read('server/ptsOffice.Api/Program.cs')
assert 'REFERENCES dbo.Department(Id)' in read('database/Tables/051_Employee.sql')
with (base/'Base_Review_Inventory.csv').open(encoding='utf-8') as f:
    rows = list(csv.DictReader(f))
assert len(rows) == 2866 and len({r['Path'].casefold() for r in rows}) == len(rows)
assert all(r['ProductionWriteApproved'] == 'false' for r in rows)
for row in rows:
    path = row['Path']
    assert row['RetainedSourceSHA256'] == a.get(path, '')
    assert row['TrialSHA256'] == b.get(path, '')
print(json.dumps({'retainedSourceFiles':len(a),'trialFiles':len(b),'separatedFiles':len(removed),'modifiedSharedFiles':len(changed),'unchangedTrialFiles':len(b)-len(changed),'patternFiles':len(c),'exactScopeAndHashes':'PASS','securityAndSQLBytesUnchanged':'PASS','releaseApproved':False}, indent=2))
