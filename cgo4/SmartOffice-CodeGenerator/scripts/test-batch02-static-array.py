"""Source guards and independent expected-behavior oracle; not C# execution."""
from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
cg=root/'Server/CodeGeneration'
fixture=json.loads((root/'tests/fixtures/ar02-reverse/skills.json').read_text())
c=next(c for c in fixture['Layout']['Columns'] if c['ColumnId']==83905)
assert c['ColumnName']=='ApplicationAreasJson' and c['FieldName']=='applicationAreas' and c['Length']==200
allowed={o['Value'] for o in json.loads(c['OptionsJson'])}
assert allowed=={'web','desktop','mobile','data','operations'}
for p,strings in {
'Metadata/StaticStringArrayMetadata.cs':['"MCB" or "MSL"','StringComparer.Ordinal','c.SqlIsNullable != false','c.Length.Value','requires separate logical and physical'],
'Metadata/GenerationMetadataBuilder.cs':['D053','StaticStringArrayMetadata.Resolve','"string[]"'],
'TokenBuilders/BackendTokenBuilder.cs':['[JsonIgnore]','Deserialize<string[]>','RequestCSharpType'],
'TokenBuilders/BackendInputTokenBuilder.cs':['ReadStaticArray','!patch.{property}.IsSpecified ? current!.{f.PropertyName}','SerializeStaticArray','StaticArrayError','values.Distinct(StringComparer.Ordinal)','OrderBy(value => value, StringComparer.Ordinal)'],
'TokenBuilders/DetailHookTokenBuilder.cs':['.some((value, index)','.length !== next.'],
}.items():
 s=(cg/p).read_text(); assert all(t in s for t in strings),p
missing=object()
def expected(value=missing,current=missing):
 if value is missing: return '[]' if current is missing else current
 if not isinstance(value,list) or len(value)>len(allowed) or any(type(x)!=str or x not in allowed for x in value) or len(set(value))!=len(value): raise ValueError('invalid array')
 return json.dumps(sorted(value),separators=(',',':'))
assert expected()=='[]' and expected(current='[ "web" ]')=='[ "web" ]'
assert expected([])=='[]' and expected(['web','desktop'])=='["desktop","web"]'
assert expected(list(allowed))=='["data","desktop","mobile","operations","web"]'
for bad in [None,'web',{},[None],[1],['Web'],['unknown'],['web','web'],list(allowed)+['web']]:
 try: expected(bad)
 except ValueError: continue
 raise AssertionError(bad)
print('PASS Skill reference fixture and source guards; independent 14-case logical/physical array oracle (not native generated code).')
