"""Validate reconstructed fixture ancestry and reference file inventory; not native rendering."""
from pathlib import Path
import re,json,hashlib,csv,sys
root=Path(__file__).resolve().parents[1]
from reference_roots import reference_root
r=reference_root(); d=root/'tests/fixtures/ar02-reverse'
ev=json.loads((d/'reverse-evidence.json').read_text()); catalog=(root/'Server/CodeGeneration/Engine/TemplateCatalog.cs').read_text(); specs=re.findall(r'new\("([RB]\d+)", "([^"]+)", "([^"]+)"\)',catalog); assert len(specs)==23
# Guard against silently dropping the AppColumnProperties extension tuples.
expected_extensions={
 'departments':{83804:{'ValidationSettingsJson':'{"EmptyValue":null}'},83807:{'ValidationSettingsJson':'{"EmptyValue":null}','Searchable':True}},
 'states':{84104:{'ValueAdapterKey':'NullableNumericOption','OptionLoadingMode':'eager','OptionSearchMode':'local'}},
 'cities':{84204:{'ValueAdapterKey':'NullableNumericOption','OptionLoadingMode':'lazy','OptionSearchMode':'server'}}}
assert sys.argv[1:] in ([], ['--department'])
department_only=sys.argv[1:]==['--department']
if department_only: ev=[e for e in ev if e['module']=='departments']
rows=[]
for e in ev:
 snap=json.loads((d/(e['module']+'.json')).read_text());
 for columnId, props in expected_extensions.get(e['module'],{}).items():
  field=next(c for c in snap['Layout']['Columns'] if c['ColumnId']==columnId)
  assert all(json.loads(field[k]).get('EmptyValue','missing') is None if k=='ValidationSettingsJson' else field.get(k)==v for k,v in props.items()), (e['module'],columnId,props)
  if columnId==83807:assert [o['Value'] for o in json.loads(field['OptionsJson'])]==['operations','support','management']
 doc=snap['Layout']['Document']; table=snap['Table']; fields=doc['AppLayoutMappings']; ids={x['LayoutID']:x for x in fields}; section=ids[e['sectionLayoutId']]; assert section['ColSpan']==6 and section['RowNo']==section['ColumnNo']==1
 assert len(ids)==len(fields) and len(doc['AppTabs']['ChildTabs'])==2
 controls=sorted((x for x in fields if x['LayoutType']=='Control'),key=lambda x:x['PositionIndex']);assert [x['ColumnID'] for x in controls]==[x['columnId'] for x in e['controls']]
 for c in e['controls']:
  control=next(x for x in controls if x['ColumnID']==c['columnId']); assert control['ParentLayoutID']==section['LayoutID'] and control['RowNo']==c['row'] and control['ColSpan']==6
 assert doc['AppGrids'][0]['OpenTabId']==e['pageId']+2;assert doc['AppTabs']['Tabs'][0]['TabID']==e['pageId'];assert all(ids[x['ParentLayoutID']] for x in fields if x['ParentLayoutID'] is not None)
 for fn,digest in e['sourceSha256'].items():assert hashlib.sha256((r/fn).read_bytes()).hexdigest()==digest
 for q in (r/'database/SeedData').glob('*.sql'):
  assert not re.search(r"\(\s*\d+\s*,\s*N?'Control'\s*,\s*"+str(section['LayoutID'])+r'\s*,',q.read_text(),re.I),q
 name=table['TableName'];tokens={'entity_name':name,'module_key':e['module'],'server_module_namespace':e['module'][0].upper()+e['module'][1:],'entity_key':name[0].lower()+name[1:]}
 for id,_,path in specs:
  path=re.sub(r'{{\s*(\w+)\s*}}',lambda m:tokens[m[1]],path);f=r/path
  rows.append([e['module'],id,path,'Present' if f.exists() else 'Missing',hashlib.sha256(f.read_bytes()).hexdigest() if f.exists() else '', 'Reference inventory only; consult actual native output'])
# Verification is read-only. Never regenerate an inventory by running a test.
assert len(rows)==23*len(ev) and all(x[3]=='Present' for x in rows)
assert sum(len(e['controls']) for e in ev)==(5 if department_only else 16)
print(f'PASS {sum(len(e["controls"]) for e in ev)} placement/ancestry checks, {len(ev)} reference hash inventories, required option/adapter contracts')
print(f'PASS {len(rows)}/{len(rows)} expected reference paths; actual fresh rendering remains unexecuted')
