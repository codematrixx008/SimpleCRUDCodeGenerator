"""GBC source/data checks only; no C# or SQL execution."""
import hashlib,json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1]
base=root.parent/'BootstrapSource'
profile=json.loads((root/'Server/CodeGeneration/Contracts/reviewed-section-runtime-ar03.json').read_text())
contracts=json.loads((root/'src/catalogs/related-section-contracts.json').read_text())
for c in profile['contracts']:
    original=next(x for x in contracts if x['gridId']==c['gridId'] and x['tableId']==c['tableId'])
    for key in ('moduleKey','componentName','routeKey','formColumnIds','columns','contexts','dependencies'): assert c[key]==original[key],key
    assert set(map(int,c['formControls']))==set(c['formColumnIds'])
    for path,expected in c['hostFiles'].items():
        text=(base/path).read_bytes().decode('utf-8-sig').replace('\r\n','\n').replace('\r','\n')
        assert hashlib.sha256(text.encode()).hexdigest()==expected,path
    for dep in c['dependencies']:
        path='client/src/modules/'+c['moduleKey']+'/'+dep['Path']
        assert path in c['hostFiles'],path
    print('PASS reviewed profile exact source catalog and',len(c['hostFiles']),'authored source hashes')
audit=json.loads((root.parent/'GBC_HANDOFF/COLUMN_AUDIT.json').read_text())
rows=audit['rows']; assert len(rows)==52 and len({(x['tableId'],x['id']) for x in rows})==52
assert {x['name'] for x in rows if x['oldLogical']!=x['logical']}=={'LargeReferenceNo','WorkStartTime','MeetingLocalAt','RecordedAt'}
assert next(x for x in rows if x['name']=='PreferredContactMethodsJson')['default']=="(N'[]')"
assert next(x for x in rows if x['name']=='RemoteWorkAllowed')['default']=='(0)'
assert audit['unregisteredPhysicalColumns']['Employee']==['CreatedByUserId','ModifiedByUserId','RowVersion','UserId']
sql=(root/'database/63_GBC_ReviewedMetadata.sql').read_text()
assert 'DECLARE @Apply bit = 0;' in sql and 'IF @Apply=1 COMMIT TRANSACTION; ELSE ROLLBACK TRANSACTION;' in sql
assert not re.search(r'(?i)(?:DELETE|INSERT|UPDATE|ALTER TABLE)\s+(?:dbo\.)?(?:Employee|Addresses)\b',sql)
for x in rows: assert f"({x['tableId']},{x['id']},N'{x['table']}',N'{x['name']}'" in sql
print('PASS 52 audited registered identities, four logical corrections, default/rollback guards and business-table write exclusion')
preview=(root/'Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs').read_text()
matcher=(root/'Server/CodeGeneration/Contracts/ReviewedSectionRuntimeProfile.cs').read_text()
assert 'if (reviewed is null)' in preview and 'No matching reviewed specialized runtime profile' in preview
assert 'p.RouteKey==d.ExecutionRouteKey' in matcher and 'p.FormControls.All' in matcher
assert 'RequiredHostTextHashes' in preview and 'Existing-target native integration acceptance remains pending' in preview
assert '3 * modules.Length' not in preview and 'AllTabIds' in preview
print('PASS reviewed-profile route/field/unknown guards, explicit Existing-target native gate and all-tab identity wiring (source assertions)')
