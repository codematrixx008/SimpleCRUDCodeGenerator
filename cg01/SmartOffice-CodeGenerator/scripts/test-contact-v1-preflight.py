#!/usr/bin/env python3
"""Contact V1 independent offline contract checks. Not native C#, SQL, or browser acceptance."""
import json, re
from pathlib import Path
root=Path(__file__).resolve().parents[1]
fixture=root/'tests/fixtures/contact-v1'
s=json.loads((fixture/'contact-native-fixture.json').read_text()); d=s['Layout']['Document']; columns=s['Layout']['Columns']; draft=json.loads((fixture/'contact-designer-draft.json').read_text())
expected={'FullName':'TXT','Email':'EML','Phone':'TEL','BirthDate':'DAT','Description':'TXA','IsActive':'CHK'}
bycol={c['ColumnId']:c for c in columns}; assert len(bycol)==11 and len({c['ColumnName'] for c in columns})==11
assert {c['ColumnName']:c['ControlType'] for c in columns if c['IncludedInForm']}==expected
assert all(c['IsReadOnly'] and not c['IncludedInForm'] for c in columns if c['ColumnName'] not in expected)
assert not any(c['SqlIsRowVersion'] for c in columns)
assert all(c['SqlDataType'] and all(isinstance(c[k],bool) for k in ('SqlIsNullable','SqlIsIdentity','SqlIsComputed','SqlIsRowVersion')) for c in columns)
assert bycol[89001]['SqlIsIdentity'] and not bycol[89001]['SqlIsNullable']
assert bycol[89007]['SqlDefaultExpression']=='1' and bycol[89008]['SqlDefaultExpression']=='SYSUTCDATETIME()'
assert bycol[89008]['SqlScale']==bycol[89010]['SqlScale']==3
roles={89008:'CreatedUtc',89009:'CreatedByUserId',89010:'ModifiedUtc',89011:'ModifiedByUserId'}
assert {i:json.loads(c.get('ValidationSettingsJson') or '{}')['AuditRole'] for i,c in bycol.items() if 'AuditRole' in json.loads(c.get('ValidationSettingsJson') or '{}')}==roles
assert all(bycol[i]['IsReadOnly'] and bycol[i]['SqlIsIdentity'] is False and bycol[i]['SqlIsComputed'] is False for i in roles)
assert all(bycol[i]['SqlIsNullable'] and bycol[i]['SqlDefaultExpression'] is None for i in (89010,89011))
assert bycol[89004]['ValueKind']=='phone' and bycol[89005]['ValueKind']=='date'
assert all(bycol[i]['SqlIsNullable'] and json.loads(bycol[i]['ValidationSettingsJson'])['EmptyValue'] is None for i in (89004,89005,89006))
for doc in (d,draft):
    layouts={l['LayoutID']:l for l in doc['AppLayoutMappings']}; settings={p['LayoutID']:p['Settings'] for p in doc['AppLayoutProperties']}
    assert len(layouts)==len(settings)==11 and layouts.keys()==settings.keys()
    assert len(set(l['ClientKey'] for l in layouts.values()))==11
    assert len(doc['AppPages'])==len(doc['AppTabs']['Tabs'])==len(doc['AppSections'])==len(doc['AppGrids'])==len(doc['AppGridSources'])==1
    assert len(doc['AppTabs']['ChildTabs'])==2
    sections=[l for l in layouts.values() if l['LayoutType']=='Section']; sec=sections[0]; assert settings[sec['LayoutID']]['SectionColumns']==6
    controls=sorted((l for l in layouts.values() if l['LayoutType']=='Control'),key=lambda x:x['PositionIndex'])
    assert [bycol[l['ColumnID']]['ColumnName'] for l in controls]==list(expected)
    assert all(l['ParentLayoutID']==sec['LayoutID'] and l['RowNo']==i and l['ColumnNo']==1 and l['RowSpan']==1 and l['ColSpan']==6 for i,l in enumerate(controls,1))
    root_l=next(l for l in layouts.values() if l['LayoutType']=='Page'); assert root_l['ParentLayoutID'] is None and settings[root_l['LayoutID']]['LayoutUnits']==12
    grid=doc['AppGrids'][0]; tabs=doc['AppTabs']['ChildTabs']; assert grid['GridID']==tabs[0]['GridID']==doc['AppGridSources'][0]['GridID'] and grid['OpenTabId']==tabs[1]['TabID'] and grid['RowIdColumnId']==89001
    assert len(doc['AppGridColumns'])==6 and all(c['GridID']==grid['GridID'] and c['ColumnID'] in bycol for c in doc['AppGridColumns'])
    used_columns={l['ColumnID'] for l in layouts.values() if l.get('ColumnID') is not None}|{c['ColumnID'] for c in doc['AppGridColumns']}
    assert {c['ColumnID'] for c in doc['AppColumns']['DbColumns']}==used_columns, 'Designer column references must match placed/grid fields; audit registrations remain table metadata.'
    assert next(c for c in doc['AppGridColumns'] if c['ColumnID']==89001)['IsHidden']
    assert {a['ChildTabId'] for a in doc['ToolbarActions']}=={t['TabID'] for t in tabs}
assert not draft['Revisions'] and all(l['LayoutID']<0 for l in draft['AppLayoutMappings']) and draft['AppGrids'][0]['GridID']<0
sql=(root/'database/Contact_V1_C01_C02_Setup.sql').read_text()
assert 'BEGIN TRANSACTION' in sql and 'ROLLBACK TRANSACTION' in sql and 'REPLACE_WITH_ISOLATED_DEV_DATABASE' in sql
assert 'RowVersion rowversion NOT NULL' in sql and 'dbo.Users(UserId)' in sql and 'ColumnId BETWEEN 89001 AND 89012' in sql
# Confirm all 11 declared AppColumns rows exactly match the fixture, including NULL and defaults.
fields=['ColumnId','TableId','ColumnName','DataType','FieldName','ColumnHeader','LabelKey','ControlType','ValueKind','IsRequired','Length','Precision','IsReadOnly','IsHidden','IncludedInForm','SqlDataType','SqlIsNullable','SqlIsIdentity','SqlDefaultExpression','SqlIsComputed','SqlIsRowVersion','SqlScale']
def lit(x):
    if x is None:return 'NULL'
    if isinstance(x,bool):return str(int(x))
    if isinstance(x,int):return str(x)
    return "N'"+x.replace("'","''")+"'"
for c in columns:
    assert '('+', '.join(lit(c.get(k)) for k in fields)+')' in sql
    if c.get('ValidationSettingsJson'):assert f"(8900, {c['ColumnId']}, {lit(c['ValidationSettingsJson'])})" in sql
catalog=(root/'Server/CodeGeneration/Engine/TemplateCatalog.cs').read_text().split('StandardCrud { get; }',1)[1]
entries=re.findall(r'new\("([RB]\d{2})",\s*"([^"]+)",\s*"([^"]+)"\)',catalog)
assert len(entries)==23 and len({x[0] for x in entries})==23
paths=[]
for tid,template,path in entries:
    assert (root/'Server/Templates/StandardCrud'/template).is_file()
    for k,v in {'entity_name':'Contact','module_key':'contacts','entity_key':'contact','server_module_namespace':'Contacts'}.items():path=path.replace('{{ '+k+' }}',v)
    assert '{{' not in path; paths.append(path)
assert len(set(paths))==23
from reference_roots import reference_root
ref=reference_root()
assert not any((ref/p).exists() for p in paths)
print('PASS: 12 physical columns / 11 metadata registrations / six editable controls; draft & fixture references; SQL metadata row equality; 23 unique candidate paths (not rendered).')
repo=(root/'Server/CodeGeneration/TokenBuilders/RepositoryServiceTokenBuilder.cs').read_text()
meta=(root/'Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs').read_text()
role=(root/'Server/CodeGeneration/Metadata/AuditRoleMetadata.cs').read_text()
assert 'AuditRoleMetadata.Read(column)' in meta and 'Duplicate AuditRole' in meta
assert 'column.IsReadOnly != true' in role and 'column.SqlIsNullable != true' in role
assert 'SYSUTCDATETIME()' in repo and '@AuditActorId' in repo and 'AuthSession.TryRead(auditContext.HttpContext?.User' in repo
assert 'audit.Where(f => f.AuditRole is "ModifiedUtc" or "ModifiedByUserId")' in repo
assert 'f.AuditRole is "ModifiedUtc" or "ModifiedByUserId" ? "NULL" : AuditValue(f)' in repo
assert (ref/'server/ptsOffice.Api/Modules/Auth/Infrastructure/AuthSession.cs').is_file()
assert 'builder.Services.AddHttpContextAccessor();' in (ref/'server/ptsOffice.Api/Program.cs').read_text()
print('PASS: explicit four AuditRole registrations, generic source wiring and target authentication dependency (static checks only).')
print('OPEN: live SQL and Designer save/reopen; native render, audit token values and stamping, registration composition, generated source syntax; export permissions.')
