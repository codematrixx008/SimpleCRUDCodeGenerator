"""Source guards, actual extracted TypeScript adapter execution, independent validation oracle.
Does not execute the C# generator, native Scriban, SQL, or a browser.
"""
from pathlib import Path
import json, re, subprocess, tempfile, decimal, shutil
root=Path(__file__).resolve().parents[1]; cg=root/'Server/CodeGeneration'
paths={'Metadata/FormSchemaMetadata.cs':['LocalCreatable','RetainCurrentOption','SupportsNullableBooleanRadio','"JSE"','exactNumber.SchemaValue()'], 'Metadata/GenerationMetadataBuilder.cs':['D056','D057','Scalar(column, exactNumber)'], 'Metadata/ExactNumberMetadata.cs':['c.SqlDataType == "bigint"','c.Precision is >= 1 and <= 28','c.SqlScale is int scale'], 'TokenBuilders/DetailFormTokenBuilder.cs':['"TXA" or "JSE"','BsExactNumberInputControl'], 'TokenBuilders/BackendInputTokenBuilder.cs':['ReadExactNumber','fraction <= scale','whole <= precision - scale','JsonNumberHandling.AllowReadingFromString','Enter a JSON object or array.'], 'TokenBuilders/BackendTokenBuilder.cs':['JsonNumberHandling.WriteAsString']}
for name, needles in paths.items():
    text=(cg/name).read_text(); assert all(n in text for n in needles),name
# Verify exact-number source has the same parser token in the template.
assert '{{ input_exact_reader }}' in (root/'Server/Templates/StandardCrud/Backend/RequestReader.sbn').read_text()
# Execute the actual adapter text emitted by the builder, not an independently retyped adapter.
s=(cg/'TokenBuilders/ReactTokenBuilder.cs').read_text()
m=re.search(r'hasBooleanAdapters \? ("(?:\\.|[^"\\])*") : ""',s); assert m
adapter=json.loads(m.group(1)); assert 'nullableBooleanRadioAdapter' in adapter
with tempfile.TemporaryDirectory() as tmp:
    tmp=Path(tmp); (tmp/'adapter.ts').write_text(adapter+'''
const a = nullableBooleanRadioAdapter;
for (const v of [true,false,null] as const) if (!Object.is(a.fromControl(a.toControl(v)),v)) throw new Error('round trip');
if (a.toControl(undefined)!=='null') throw new Error('initial');
for (const invalid of [true,false,0,'','invalid']) {
  let rejected=false; try { a.fromControl(invalid); } catch { rejected=true; } if (!rejected) throw new Error('bad key');
}
console.log('PASS actual emitted nullable radio adapter: true/false/null, undefined and invalid token rejection');
''')
    subprocess.run(['tsc','--strict','--target','ES2020','--outDir',str(tmp),str(tmp/'adapter.ts')],check=True)
    subprocess.run(['node',str(tmp/'adapter.js')],check=True)
print('PASS generic control source guards')
# Independent oracle: expected outcomes, not C# behavior.
def number(v,p,s,big=False):
    if type(v) is not str or len(v)>p+2 or not re.fullmatch(r'-?[0-9]+(?:\.[0-9]+)?',v): return False
    a,*b=v.lstrip('-').split('.')
    if len(a.lstrip('0'))>p-s or (len(b[0]) if b else 0)>s: return False
    return not big or -(1<<63)<=int(v)<(1<<63)
for v,ok in [('9223372036854775807',True),('-9223372036854775808',True),('9223372036854775808',False),('-9223372036854775809',False),('1.0',False),(9007199254740993,False),('1e3',False),('0',True)]: assert number(v,19,0,True)==ok,v
for v,ok in [('999999999999999.123',True),('1000000000000000',False),('1.0001',False),('-1.234',True),('1e2',False),('0',True),('',False)]: assert number(v,18,3)==ok,v
for v,ok in [('{}',True),('[]',True),('{"a":1}',True),('null',False),('123',False),('"text"',False),('{',False)]:
    try: actual=isinstance(json.loads(v),(dict,list))
    except ValueError: actual=False
    assert actual==ok,v
print('PASS independent exact-number and JSON object/array oracle (22 cases; not generated C# execution)')
# Review-only supplement matches source-backed existing identities and DDL.
inv=json.loads((root/'tests/fixtures/ar02-reverse/employee-reference-inventory.json').read_text()); sup=json.loads((root/'tests/fixtures/ar02-reverse/employee-basic-control-supplement.json').read_text()); rows={x['ColumnId']:x for x in inv['referenceSeedRows']['AppColumns']}
for c in sup['columns']:
    assert rows[c['columnId']]['ColumnName']==c['columnName']; assert c['SqlIsNullable']==inv['physicalColumns'][c['columnName']]['nullable']
assert next(x for x in sup['columns'] if x['columnId']==83751)['Length']==100
print('PASS metadata supplement: 8 existing ColumnIds and DDL nullability; no new identities')
