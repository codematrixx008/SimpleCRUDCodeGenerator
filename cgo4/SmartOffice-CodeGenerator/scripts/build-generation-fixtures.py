"""Offline fixture/oracle only. Never production generation; does not run Scriban.
Reads the pinned SQL seed and actual target form JSX order from the original ZIP.
"""
import json, re, zipfile, pathlib, hashlib
ROOT=pathlib.Path(__file__).resolve().parents[1]
pack=ROOT/'Server/Templates/SmartOffice'
archive=next((ROOT/'baseline').glob('*.zip'))
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='f4774e559e5e8acca5a670754e8b3d5e3d7b7bda8fb30fdcba3ee14261721ee3'
with zipfile.ZipFile(archive) as z:
    def read(path): return z.read('BTS_Office_Employee/'+path).decode('utf-8-sig')
    sql=read('database/SeedData/027_AppColumnMetadata.sql')
    def parse_table(name):
        m=re.search(r'INSERT @'+name+r'\((.*?)\) VALUES\s*(.*?);',sql,re.S)
        keys=re.findall(r'\[(\w+)\]',m[1]); result=[]
        for line in m[2].splitlines():
            if not line.strip().startswith('('): continue
            tokens=re.findall(r"N?'(?:[^']|'')*'|NULL|-?\d+(?:\.\d+)?",line)
            assert len(keys)==len(tokens),(name,line,len(keys),len(tokens))
            values=[None if t=='NULL' else t[t.index("'")+1:-1].replace("''","'") if "'" in t else int(t) if '.' not in t else t for t in tokens]
            result.append(dict(zip(keys,values)))
        return result
    core=parse_table('core'); ext={(r['TableId'],r['ColumnId']):r for r in parse_table('extension')}
    bools=set('IsRequired IsReadOnly IsHidden IncludedInForm IsDisabled Clearable Searchable Creatable'.split())
    columns=[]
    for r in core:
        r.update(ext.get((r['TableId'],r['ColumnId']),{}))
        columns.append({k:bool(v) if k in bools else str(v) if k in ('Min','Max','Step') else v for k,v in r.items() if v is not None})
    # Mirror exact fresh-setup migration 60, not a blanket layout override.
    migration=(ROOT/"database/60_BSYNC_Legacy_Layout_Defaults.sql").read_text()
    rows=re.findall(r"\((\d+),\s*(\d+),\s*N'(\{[^']*\})',\s*(NULL|N'\{[^']*\}')\)",migration)
    assert len(rows)==12
    for table,column,old,new in rows:
        target=next(c for c in columns if c["TableId"]==int(table) and c["ColumnId"]==int(column))
        assert target["ControlSettingsJson"]==old
        if new=="NULL": target.pop("ControlSettingsJson")
        else: target["ControlSettingsJson"]=new[2:-1]
    out=ROOT/'tests/fixtures/generation'; out.mkdir(parents=True,exist_ok=True)
    for t in json.loads((pack/'targets.json').read_text()):
        module=t['relativePath'].split('/')[3]; name=pathlib.Path(t['relativePath']).name
        fixture_name=t['schemaExport'] if t.get('region') else module
        if t.get('region'):
            # Synthetic placement order: use baseline schema declaration order for specialized forms.
            # This is not proof of the actual visual layout, which can contain wrappers/custom fields.
            order=t['modelFields']
        else:
            jsx_file=next(n for n in z.namelist() if f'/modules/{module}/form/' in n and n.endswith('DetailForm.tsx'))
            jsx=z.read(jsx_file).decode('utf-8-sig'); order=re.findall(r'fieldName="([^"]+)"',jsx)
            assert set(order)==set(t['modelFields']), (module,order,t['modelFields'])
        cols=[r for r in columns if r['TableId']==t['tableId']]; by_name={r.get('FieldName'):r for r in cols}
        # Synthetic committed relational fixture; positive IDs and revision are fixtures, never SQL readback.
        page, parent, child, section=1,2,3,4
        def layout(i,kind,parent=None,**kw): return dict(LayoutID=i,LayoutType=kind,ParentLayoutID=parent,PageID=None,TabID=None,SectionID=None,ColumnID=None,PositionIndex=0,RowNo=None,ColumnNo=None,RowSpan=None,ColSpan=None,ClientKey=f'fixture-{i}')|kw
        mappings=[layout(1,'Page',PageID=page),layout(2,'Tab',1,TabID=parent),layout(3,'Tab',2,TabID=child),layout(4,'Section',3,SectionID=section)]
        properties=[]
        for i,field in enumerate(order):
            virtual=next((v for v in t.get('region',{}).get('virtualFields',[]) if v['fieldName']==field),None)
            if virtual:
                mappings.append(layout(5+i,'CustomControl',4,PositionIndex=i,RowNo=i,ColumnNo=0,RowSpan=1,ColSpan=4))
                properties.append(dict(LayoutID=5+i,Settings=dict(CustomControl=dict(name=field,field=field,dataType='text'),Label=virtual['properties']['ColumnHeader'])))
            else:
                mappings.append(layout(5+i,'Control',4,ColumnID=by_name[field]['ColumnId'],PositionIndex=i,RowNo=i,ColumnNo=0,RowSpan=1,ColSpan=4))
                guard=next((g for g in t.get('region',{}).get('guards',[]) if g['fieldName']==field),{})
                if guard.get('placement'): properties.append(dict(LayoutID=5+i,Settings=dict(Label=guard['placement']['header'])))
        def tab(i,kind): return dict(TabID=i,TabName=kind,TabTitle=kind,TabType=kind,SortOrder=0,FormID=None,GridID=None,IsVisible=True,IsActive=True)
        doc=dict(SchemaVersion=3,Revisions={'1':'fixture-revision'},AppPages=[dict(PageID=1,PageName=module,PageTitle=module,PageKey=module,PrimaryTableID=t['tableId'],ShowInMenu=True,SortOrder=0,IsActive=True)],AppTabs=dict(Tabs=[tab(parent,'Parent')],ChildTabs=[tab(child,'Detail')]),AppSections=[dict(SectionID=section,SectionName='Details',SectionTitle='Details',SectionType='Form',FormID=None,GridID=None,SortOrder=0,IsCollapsible=False,DefaultExpanded=True,IsVisible=True)],AppColumns=dict(DbColumns=[dict(ColumnID=r['ColumnId'],TableID=r['TableId']) for r in cols]),AppLayoutMappings=mappings,AppLayoutProperties=properties,AppGrids=[],AppGridColumns=[],AppGridSources=[],ToolbarActions=[])
        (out/f'{fixture_name}.json').write_text(json.dumps(dict(Document=doc,Columns=cols),ensure_ascii=False,indent=2)+'\n')
        # Keep original only as a test oracle, not production render input.
        (out/f'{fixture_name}.reference.ts').write_text(read(t['relativePath']))
        (out/f'{fixture_name}.order.json').write_text(json.dumps(order)+'\n')
    # Inventory every schema source; declaration-level inventory generated by TS script below.
    schemas=[n for n in z.namelist() if '/client/src/modules/' in n and n.endswith('.schema.ts')]
    (out/'inventory-sources.json').write_text(json.dumps([{'path':n.removeprefix('BTS_Office_Employee/'),'source':z.read(n).decode('utf-8-sig')} for n in schemas],ensure_ascii=False,indent=2)+'\n')
print('Created SQL-seed / reviewed order fixtures; baseline archive hash verified.')
