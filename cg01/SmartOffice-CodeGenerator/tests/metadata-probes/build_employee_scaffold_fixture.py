"""Build a reproducible offline AppGenerationSnapshot, not a production metadata seed.
Only the test fixture uses the reverse-engineered DDL inventory. The generator
continues to read application-owned metadata exclusively. No database or Apply.
"""
import copy
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / 'tests/fixtures/ar02-reverse'
import sys
sys.path.insert(0, str(ROOT / 'scripts'))
from reference_roots import reference_root
REF = reference_root()

def load(name):
    return json.loads((FIXTURES / name).read_text())

inv = load('employee-reference-inventory.json')
for path, expected in inv['sourceHashes'].items():
    assert hashlib.sha256((REF / path).read_bytes()).hexdigest() == expected, path
rows = inv['referenceSeedRows']
doc = load('employee-basic-designer-draft.json')
page = doc['AppPages'][0]['PageID']
assert page == 1000
# Test-only surrogate IDs. Production Save and allocator are explicitly on hold.
parent = doc['AppTabs']['Tabs'][0]
assert parent['TabID'] < 0
parent['TabID'] = 1000  # derived host block from actual children 1001/1002; not an asserted DB identity
negative_ids = sorted(x['LayoutID'] for x in doc['AppLayoutMappings'] if x['LayoutID'] < 0)
remap = {old: 2_010_000 + i for i, old in enumerate(negative_ids)}
assert not set(remap.values()) & {x['LayoutID'] for x in doc['AppLayoutMappings']}
for x in doc['AppLayoutMappings']:
    x['LayoutID'] = remap.get(x['LayoutID'], x['LayoutID'])
    x['ParentLayoutID'] = remap.get(x['ParentLayoutID'], x['ParentLayoutID'])
    if x['TabID'] == -2:
        x['TabID'] = parent['TabID']
for x in doc['AppLayoutProperties']:
    x['LayoutID'] = remap.get(x['LayoutID'], x['LayoutID'])
for x in doc['ToolbarActions']:
    if x['ChildTabId'] == -2:
        x['ChildTabId'] = parent['TabID']
doc['Revisions'] = {str(page): 'offline-basic-scaffold-not-db-revision'}
placements = {x['ColumnID'] for x in doc['AppLayoutMappings'] if x['LayoutType'] == 'Control'}
props = {x['ColumnId']: x for x in rows['AppColumnProperties']}
physical = inv['physicalColumns']
supplements = {}
for name in ('employee-basic-control-supplement.json','employee-option-temporal-supplement.json'):
    for item in load(name)['columns']:
        ident = item.get('ColumnId',item.get('columnId'))
        supplements.setdefault(ident,{}).update({k:v for k,v in item.items() if k not in ('columnId','columnName','ColumnId','ColumnName','source')})

bool_keys = ['IsRequired','IsReadOnly','IsHidden','IncludedInForm','IsDisabled','Clearable','Searchable','Creatable']
columns = []
for source in rows['AppColumns']:
    c = copy.deepcopy(source)
    ident, name = c['ColumnId'], c['ColumnName']
    c.update(props.get(ident,{}))
    actual = physical[name]
    assert actual['ColumnId'] == ident
    match = re.fullmatch(r'([A-Z0-9]+)(?:\((MAX|\d+)(?:,(\d+))?\))?', actual['sqlType'])
    assert match, name
    sql, first, second = match.groups()
    sql = sql.lower()
    # Correct the legacy UI logical type in the test-only normalized AppColumns.
    datatype = {'nvarchar':'text','int':'integer','bigint':'integer','bit':'boolean','decimal':'decimal','float':'float','date':'date','time':'time','datetime2':'datetime','datetimeoffset':'datetime','uniqueidentifier':'text'}[sql]
    c.update(DataType=datatype, SqlDataType=sql, SqlIsNullable=actual['nullable'],
             SqlIsIdentity='IDENTITY(' in actual['declaration'], SqlIsComputed=False, SqlIsRowVersion=False,
             SqlScale=int(second) if sql=='decimal' else int(first) if sql in ('time','datetime2','datetimeoffset') else None,
             SqlDefaultExpression=None)
    if sql=='nvarchar':
        c['Length']=int(first) if first!='MAX' else None
    if sql=='decimal':
        c['Precision']=int(first)
    # Preserve known database defaults; no invented physical properties.
    if ' DEFAULT' in actual['declaration']:
        default=actual['declaration'].split(' DEFAULT',1)[1].strip()
        while default.startswith('(') and default.endswith(')'):
            default=default[1:-1].strip()
        c['SqlDefaultExpression']=default
    c.update(supplements.get(ident,{}))
    # The normalized temporal datatype is required by the existing engine, unlike the legacy text metadata.
    assert c['DataType']==datatype and c['SqlDataType']==sql
    if ident not in placements:
        c['IncludedInForm']=False
        c['IsReadOnly']=True
    for key in bool_keys:
        if c.get(key) is not None:
            assert c[key] in (0,1,True,False), (name,key)
            c[key]=bool(c[key])
    for key in ('Min','Max','Step'):
        if c.get(key) is not None:
            c[key]=str(c[key])
    # Important: GUID is a read-only text projection, never a scalar write.
    if sql=='uniqueidentifier':
        assert c['IsReadOnly'] is True and c['IncludedInForm'] is False
    columns.append(c)

# FK/group policies retain explicit registered IDs; no new production identities.
registered=[]
for filename in ('departments.json','countries.json','states.json','cities.json'):
    s=load(filename)
    registered.append({'Table':s['Table'],'Columns':s['Layout']['Columns']})
table=copy.deepcopy(rows['AppTables'][0]); table['IsStandardGridSource']=bool(table['IsStandardGridSource'])
snapshot={'Layout':{'Document':doc,'Columns':columns},'Table':table,'RegisteredTables':registered}
assert len(columns)==40 and len(placements)==33 and len(doc['AppSections'])==6
assert len(doc['AppGridColumns'])==34 and doc['AppGrids'][0]['GridID']==1010
assert {x['ColumnId'] for x in columns} == {x['ColumnId'] for x in rows['AppColumns']}
assert all(c['ColumnName']!='RowVersion' for c in columns)
assert not any(c['SqlIsRowVersion'] for c in columns)
assert all(c['ColumnId'] in placements or c['SqlIsNullable'] or c['SqlIsIdentity'] or c['SqlDefaultExpression'] for c in columns)
assert {c['ColumnId'] for c in columns if c['SourceKey'] or c['ChoiceGroupId']} == {83714,83720,83725,83726,83727,83728,83729,83730,83731,83732,83733}
for c in columns:
    if c['ColumnId'] in placements and (c['SourceKey'] or c['ChoiceGroupId']):
        assert 'WritePolicy' in json.loads(c['ValidationSettingsJson']), c['ColumnName']
text=json.dumps(snapshot,indent=2,ensure_ascii=False)+'\n'
output=FIXTURES/'employee-basic-scaffold.json'
output.write_text(text)
print('PASS reverse source hashes:',len(inv['sourceHashes']))
print('PASS offline snapshot: 40 registered columns, 33 basic fields, 6 sections, 34 grid columns')
print('PASS 11 explicit option write policies; 4 registered referenced tables')
print('PASS known production IDs preserved; no RowVersion identity; synthetic parent/layout IDs offline only')
print('PASS required excluded columns have identity or actual SQL default')
print('Fixture SHA-256:',hashlib.sha256(text.encode()).hexdigest())
