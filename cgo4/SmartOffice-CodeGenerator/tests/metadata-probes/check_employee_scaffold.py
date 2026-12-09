"""Focused offline fixture/source assertions. Not a native .NET test."""
import json,re
from pathlib import Path
r=Path(__file__).resolve().parents[2]
p=r/'tests/fixtures/ar02-reverse/employee-basic-scaffold.json'
s=json.loads(p.read_text()); d=s['Layout']['Document']; cs=s['Layout']['Columns']
source=(r/'Server/Metadata/AppColumns/AppColumn.cs').read_text()
allowed=set(re.findall(r'public\s+[\w?]+\s+(\w+)\s*\{\s*get;',source))
for c in cs:
    assert set(c)<=allowed,(c['ColumnName'],set(c)-allowed)
    for k in ['IsReadOnly','IsRequired','IsHidden','IncludedInForm','SqlIsNullable','SqlIsIdentity','SqlIsComputed','SqlIsRowVersion','Searchable','Creatable']:
        assert c.get(k) is None or type(c[k]) is bool,(c['ColumnName'],k)
    for k in ['Min','Max','Step']:
        assert c.get(k) is None or type(c[k]) is str
print('PASS strict AppColumn JSON property names and boolean/string types')
byid={x['LayoutID']:x for x in d['AppLayoutMappings']}
assert len(byid)==len(d['AppLayoutMappings'])==43
assert {x['LayoutID'] for x in d['AppLayoutProperties']}==set(byid)
for x in byid.values():
    seen=set(); y=x
    while y['ParentLayoutID'] is not None:
        assert y['LayoutID'] not in seen
        seen.add(y['LayoutID']); y=byid[y['ParentLayoutID']]
    assert y['LayoutType']=='Page'
    if x['LayoutType'] in ['Section','Control']:
        assert all(x[k]>=1 for k in ['RowNo','ColumnNo','RowSpan','ColSpan'])
        assert x['ColumnNo']+x['ColSpan']-1 <= (12 if x['LayoutType']=='Section' else 6)
print('PASS all 43 layout IDs, hierarchy, properties and one-based geometry')
ids={x['ColumnId']:x for x in cs}
assert ids[83718]['DataType']=='time' and ids[83719]['DataType']=='datetime'
assert ids[83722]['DataType']=='datetime' and ids[83722]['SqlDataType']=='datetimeoffset'
assert ids[83723]['SqlDataType']=='uniqueidentifier' and ids[83723]['IsReadOnly'] and not ids[83723]['IncludedInForm']
assert {x['ColumnID'] for x in d['AppGridColumns']}<=set(ids)
assert len({x['ColumnID'] for x in d['AppGridColumns']})==34
print('PASS temporal metadata normalization, read-only GUID, registered 34-column grid')
rule=(r/'Server/Metadata/AppColumns/SqlColumnMetadataRules.cs').read_text(); repo=(r/'Server/CodeGeneration/TokenBuilders/RepositoryServiceTokenBuilder.cs').read_text(); engine=(r/'Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs').read_text()
assert 'column.IsReadOnly == true || column.IncludedInForm == false' in rule
assert 'CONVERT(nvarchar(36)' in repo and 'model.Fields.Where(f => f.FormCandidate)' in repo
assert 'command.ExpectedRowVersion' in repo and 'ROW_VERSION_CONFLICT' in repo
assert 'GenerateWorkspacePreviewAsync' in engine
assert 'AR02 B05:' in (r/'Server/ChangeManagement/Review/FreshWorkspaceLifecycle.cs').read_text()
assert 'offline-basic-scaffold-not-db-revision' in (r/'tests/CodeGenerator.Rebuild.Phase01/BasicScaffoldFixtureChecks.cs').read_text()
print('PASS source guard inspection: GUID read-only, concurrency and Apply gate retained, test-only revision marker')
print('NOTE source/fixture checks only; no native build, render or live CRUD.')
