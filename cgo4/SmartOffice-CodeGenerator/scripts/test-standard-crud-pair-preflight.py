"""SCR-B01 static preflight: actual catalog/producer declarations and saved-shaped metadata.
Does not invoke .NET, Scriban, SQL Server or claim generated output.
"""
import hashlib, json, re, sys, os
from pathlib import Path
root = Path(__file__).resolve().parents[1]
server = root/'Server'
engine = server/'CodeGeneration'
catalog = re.findall(r'new\("([BR]\d{2})", "([^"\n]+)", "([^"\n]+)"\)', (engine/'Engine/TemplateCatalog.cs').read_text())
expected = {f'R{i:02}' for i in range(1,15)} | {f'B{i:02}' for i in range(1,10)}
assert len(catalog)==23 and {x[0] for x in catalog}==expected
# Static producer declaration coverage is not execution of the producer methods.
producer_paths = [engine/'Engine/ModuleCodeGenerator.cs', *sorted((engine/'TokenBuilders').glob('*.cs'))]
producer = {}
for path in producer_paths:
    for name in re.findall(r'(?:tokens\.Add\("|\[")(\w+)"(?:\s*,|\]\s*=)',path.read_text()):
        producer.setdefault(name,set()).add(path.name)
pattern = re.compile(r'{{\s*(\w+)\s*}}')
used = set()
for tid,template,out in catalog:
    content = (server/'Templates/StandardCrud'/template).read_text()
    tokens=set(pattern.findall(content+out)); used.update(tokens)
    assert not tokens-producer.keys(), (tid, tokens-producer.keys())
    assert '{{' not in pattern.sub('',content+out), ('non-simple expression requires separate review',tid)
print(f'PASS {len(catalog)} catalog entries, {len(used)} unique template/path tokens have producer declarations')
fixture_dir=root/'tests/fixtures/ar02-reverse'
target=Path(os.environ.get('SMARTOFFICE_TARGET_WORKSPACE', str(root.parent/'SmartOffice-Target-Workspace')))
from reference_roots import reference_root
ref=reference_root()
outputs=[]
assert sys.argv[1:] in ([], ['--include-state'])
modules = ('departments','countries','states') if '--include-state' in sys.argv else ('departments','countries')
for name in modules:
    f=json.loads((fixture_dir/f'{name}.json').read_text()); d=f['Layout']['Document']; t=f['Table']; cols={c['ColumnId']:c for c in f['Layout']['Columns']}
    p,=d['AppPages']; parent,=d['AppTabs']['Tabs']; l,=[x for x in d['AppTabs']['ChildTabs'] if x['TabType']=='List']; detail,=[x for x in d['AppTabs']['ChildTabs'] if x['TabType']=='Detail']; grid,=d['AppGrids']; src,=d['AppGridSources']
    assert d['SchemaVersion']==3 and d['Revisions'][str(p['PageID'])]=='offline-reverse-fixture-not-db-revision'
    assert p['IsActive'] and t['IsStandardGridSource'] and t['TableId']==p['PrimaryTableID']==grid['TableID']==src['TableID']
    assert grid['GridID']==l['GridID']==src['GridID'] and grid['OpenTabId']==detail['TabID'] and grid['ExecutionMode']=='Standard' and grid['ExecutionRouteKey'] is None
    assert 1010<=grid['GridID']<=1015 or 1042<=grid['GridID']<=1999
    pk=cols[t['PrimaryKeyColumnId']]; assert pk['ColumnId']==grid['RowIdColumnId'] and pk['SqlDataType']=='int' and pk['SqlIsIdentity'] is True
    assert src['ParentSourceId'] is None and src['RelationId'] is None and src['SourceID']>0
    assert parent['TabID']%100==0 and 0<l['TabID']-parent['TabID']<100 and 0<detail['TabID']-parent['TabID']<100
    layouts={m['LayoutID']:m for m in d['AppLayoutMappings']}; page_root,=[m for m in layouts.values() if m['LayoutType']=='Page' and m['ParentLayoutID'] is None]; assert page_root['PageID']==p['PageID']
    parent_layout,=[m for m in layouts.values() if m['TabID']==parent['TabID']]; assert parent_layout['ParentLayoutID']==page_root['LayoutID']
    for tab in (l,detail):
        m,=[m for m in layouts.values() if m['TabID']==tab['TabID']]; assert m['ParentLayoutID']==parent_layout['LayoutID']
    section_ids={x['SectionID'] for x in d['AppSections']}; assert all(x['SectionType']=='Form' and x['GridID'] is None for x in d['AppSections'])
    form=sorted([m for m in layouts.values() if m['LayoutType']=='Control'],key=lambda m:m['PositionIndex']); assert len({m['ColumnID'] for m in form})==len(form)>0
    assert all(layouts[m['ParentLayoutID']]['SectionID'] in section_ids and m['ColumnID'] in cols and cols[m['ColumnID']]['TableId']==t['TableId'] for m in form)
    assert all(c['GridID']==grid['GridID'] and c['ColumnID'] in cols for c in d['AppGridColumns'])
    assert all(c['TableId']==t['TableId'] and all(c.get(k) is not None for k in ('SqlDataType','SqlIsNullable','SqlIsIdentity','SqlIsComputed','SqlIsRowVersion')) for c in cols.values())
    selected={m['ColumnID'] for m in form}
    assert all(c['ColumnId'] in selected or c['SqlIsIdentity'] or c['SqlIsComputed'] or c['SqlIsRowVersion'] or c['SqlIsNullable'] or c.get('SqlDefaultExpression') is not None for c in cols.values())
    # Check the explicit registered parent and scoped uniqueness declarations,
    # not inferred relationships from SourceKey or a business module name.
    registered = {r['Table']['TableId']: r for r in f.get('RegisteredTables', [])}
    for c in cols.values():
        policy = json.loads(c.get('ValidationSettingsJson') or '{}').get('WritePolicy', {})
        if 'Parent' in policy:
            parent_policy = policy['Parent']
            target_meta = registered[parent_policy['TableId']]
            target_cols = {x['ColumnId']:x for x in target_meta['Columns']}
            assert target_meta['Table']['PrimaryKeyColumnId']==parent_policy['KeyColumnId']
            assert target_cols[parent_policy['KeyColumnId']]['SqlDataType']=='int'
            assert target_cols[parent_policy['KeyColumnId']]['SqlIsNullable'] is False
            assert target_cols[parent_policy['ActiveColumnId']]['SqlDataType']=='bit'
            assert target_cols[parent_policy['ActiveColumnId']]['SqlIsNullable'] is False
            assert c['ValueAdapterKey']=='NullableNumericOption' and c['SqlDataType']=='int' and c['SqlIsNullable'] is False
            assert c['ColumnId'] in selected and c['SourceKey'] and c['ControlType'] in ('DRP','DDL','CMB','CHS','GCB','LKP','ELK')
            assert type(parent_policy['AllowCurrentInactive']) is bool
            print(f'PASS {name}: explicit parent metadata for {c["FieldName"]}; lookup {c["SourceKey"]}, {c["OptionLoadingMode"]}/{c["OptionSearchMode"]}, adapter {c["ValueAdapterKey"]}')
        if 'UniqueScopeColumnIds' in policy:
            assert c['ColumnId'] in selected and c['SqlIsNullable'] is False
            assert all(i in selected and cols[i]['SqlIsNullable'] is False for i in policy['UniqueScopeColumnIds'])
            print(f'PASS {name}: explicit unique scope for {c["FieldName"]}: {policy["UniqueScopeColumnIds"]}')
    key=p['PageKey']; entity=t['TableName']; path_tokens={'entity_name':entity,'entity_key':entity[0].lower()+entity[1:],'module_key':key,'server_module_namespace':key[0].upper()+key[1:]}
    paths=[pattern.sub(lambda m:path_tokens[m[1]],o) for _,_,o in catalog]
    assert len(set(paths))==23 and all((ref/x).is_file() for x in paths)
    assert all((target/x).is_file() for x in paths), 'Packaged target path inventory differs'
    outputs.extend(paths)
    print(f'PASS {name}: table {t["TableId"]}, page {p["PageID"]}, grid {grid["GridID"]}, registered columns {len(cols)}, selected controls {[cols[m["ColumnID"]]["ColumnName"] for m in form]}, grid columns {len(d["AppGridColumns"])}, all 23 output paths present in packaged reference/target (existence only)')
assert len(set(outputs))==23*len(modules)
print('PASS no cross-pilot output path collisions; shared catalog used for both fixture paths')
print('NOT EXECUTED: metadata reader against live DB, native metadata builder/token values/Scriban, SQL renderer, shared composer, compilation or Apply.')
