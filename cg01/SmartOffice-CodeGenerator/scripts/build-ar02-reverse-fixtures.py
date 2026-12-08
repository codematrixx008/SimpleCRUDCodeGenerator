"""Offline, test-only reverse engineering of the four AR02 standard forms.
No DB, production generator or target writes. Fail on unsupported source shapes.
"""
from pathlib import Path
import re, json, hashlib, csv, sys
ROOT=Path(__file__).resolve().parents[1]
from reference_roots import reference_root
REF=reference_root()
OUT=ROOT/'tests/fixtures/ar02-reverse'
OUT.mkdir(exist_ok=True)
seed=REF/'database/SeedData'
hierarchy=(seed/'009_ApplicationHierarchy.sql').read_text()
grid=(seed/'005_GridMetadata.sql').read_text()
column=(seed/'027_AppColumnMetadata.sql').read_text()
toolbar=(seed/'007_ToolbarActions.sql').read_text()
# Restricted SQL VALUES parser: only literal tuples, never evaluates SQL.
def tuples(text):
    for line in text.splitlines():
        m=re.fullmatch(r'\s*\((.*)\)[,;]?\s*',line)
        if not m: continue
        parts=re.findall(r"N?'(?:[^']|'')*'|NULL|-?\d+(?:\.\d+)?",m[1])
        if re.sub(r"N?'(?:[^']|'')*'|NULL|-?\d+(?:\.\d+)?|[,\s]",'',m[1]):continue
        yield [None if p=='NULL' else p[p.index("'")+1:-1].replace("''", "'") if "'" in p else int(p) if '.' not in p else p for p in parts]
def rec(keys,values):
    keys=keys.split(); assert len(keys)==len(values),(keys,values);return dict(zip(keys,values))
def bools(d,*keys):
    for k in keys:
        if d.get(k) is not None:d[k]=bool(d[k])
    return d
def one(rows):
    rows=list(rows); assert len(rows)==1,rows;return rows[0]
h=list(tuples(hierarchy));g=list(tuples(grid));c=list(tuples(column));a=list(tuples(toolbar))
core='TableId ColumnId ColumnName FieldName DataType ColumnHeader LabelKey ControlType ValueKind IsRequired Length Precision IsReadOnly IsHidden IncludedInForm SourceKey ChoiceGroupId ChoiceValueMode ActionKey'
ext='TableId ColumnId ValueAdapterKey Placeholder PlaceholderKey HelpText HelpTextKey Min Max Step IsDisabled Clearable Searchable Creatable OptionLoadingMode OptionSearchMode OptionColumnsJson OptionDependsOnJson OptionsJson FormatJson ControlSettingsJson ValidationSettingsJson'
lkeys='LayoutID LayoutType ParentLayoutID PageID TabID SectionID ColumnID PositionIndex RowNo ColumnNo RowSpan ColSpan'
summary=[]
assert sys.argv[1:] in ([], ['--skill'], ['--department']), "Usage: build-ar02-reverse-fixtures.py [--skill|--department]"
department_only = sys.argv[1:] == ['--department']
skill_only = sys.argv[1:] == ['--skill']
modules = [('Department','departments',1100,8380,1011),('Country','countries',1700,8400,1013),('State','states',1800,8410,1014),('City','cities',1900,8420,1015)]
if skill_only: modules = [('Skill','skills',1600,8390,1012)]
if department_only: modules = [m for m in modules if m[1]=='departments']
for entity,module,page,table,gridid in modules:
    base=REF/'client/src/modules'/module
    form=base/'form'/f'{entity}DetailForm.tsx'; schema=base/'config'/f'{entity.lower()}.schema.ts'; ids=base/'ids.ts'
    f=form.read_text();s=schema.read_text();assert re.search(r'\b'+entity.lower()+r':\s*'+str(page)+r'\b',ids.read_text())
    section_name=one(re.findall(r'<BsSectionForm\b[\s\S]*?sectionId="([^"]+)"',f)); width=int(one(re.findall(r'<BsPageColumn\s+xl=\{(\d+)\}>',f)))
    fields=re.findall(r'<(Bs\w+Control)\s+fieldName="([^"]+)"(?:\s+disabled=\{([^}]+)\})?\s*/>',f)
    assert len(fields)==len(re.findall(r'fieldName=',f)) and fields and len(set(x[1] for x in fields))==len(fields)
    columns=[bools(rec(core,r),'IsRequired','IsReadOnly','IsHidden','IncludedInForm') for r in c if len(r)==len(core.split()) and r[0]==table]
    for r in c:
        if len(r)==len(ext.split()) and r[0]==table:
            x=bools(rec(ext,r),'IsDisabled','Clearable','Searchable','Creatable'); one(y for y in columns if y['ColumnId']==x['ColumnId']).update(x)
    for decision in json.loads((OUT/'reviewed-overrides.json').read_text())['decisions']:
        if decision['TableId']==table:one(x for x in columns if x['ColumnId']==decision['ColumnId']).update(decision['settings'])
    columns.sort(key=lambda x:x['ColumnId']); bywire={x['FieldName']:x for x in columns if x['FieldName']}
    ddl=one(p for p in (REF/'database/Tables').glob('*.sql') if p.stem==entity or p.stem.endswith('_'+entity)); dt=ddl.read_text(); missing=[]
    # Read DDL as offline evidence for proposed AppColumns SQL properties. Never allocate missing ColumnId.
    sqlfacts={}; fixture_only=[]
    for m in re.finditer(r'^\s+(\w+)\s+(INT|NVARCHAR\(\d+\)|CHAR\(\d+\)|BIT|DATETIME2\(\d+\)|ROWVERSION)\s+([^\n]+)',dt,re.M):
        name,typ,tail=m.groups(); kind=typ.split('(')[0].lower(); facts=dict(SqlDataType=kind,SqlIsNullable='NOT NULL' not in tail,SqlIsIdentity='IDENTITY(' in tail,SqlIsComputed=False,SqlIsRowVersion=kind=='rowversion')
        if kind in ('nvarchar','char'):facts['Length']=int(re.search(r'\d+',typ)[0])
        default=re.search(r"\bDEFAULT\s*(?:\(\s*)?(1|SYSUTCDATETIME\(\)|N?'\[\]')(?=\s|\)|,|$)",tail)
        if default:facts['SqlDefaultExpression']=default[1]
        if kind=='datetime2':facts['SqlScale']=int(re.search(r'\((\d+)\)',typ)[1])
        sqlfacts[name]=facts
        match=[x for x in columns if x['ColumnName']==name]
        if not match:missing.append(name)
        else:match[0].update(facts)
    assert set(sqlfacts)=={x['ColumnName'] for x in columns}|set(missing)
    # The Department pilot's ID is test-only, not a proposed live allocator.
    # Live registration must use the actual existing ID or an explicitly chosen unused ID.
    if module=='departments' and 'RowVersion' in missing:
        fixture_id=83808
        assert not any((len(r)==len(core.split()) and r[1]==fixture_id) or (len(r)==4 and r[0]==fixture_id) for r in c+g), 'Offline fixture ID collides with seed'
        columns.append(dict(TableId=table,ColumnId=fixture_id,ColumnName='RowVersion',FieldName='rowVersion',DataType='text',IsRequired=False,IsReadOnly=True,IsHidden=True,IncludedInForm=False,**sqlfacts['RowVersion']))
        columns.sort(key=lambda x:x['ColumnId'])
        fixture_only.append({'ColumnName':'RowVersion','ColumnId':fixture_id,'LiveRegistration':'Not verified; use existing or explicitly allocated ID'})
        # Keep the real seed omission visible in evidence; this is NOT a live registration.

    page_row=bools(rec('PageID PageName PageTitle PageKey PrimaryTableID ShowInMenu SortOrder IsActive',one(r for r in h if len(r)==8 and r[0]==page)),'ShowInMenu','IsActive')
    tabs=[bools(rec('TabID TabName TabTitle TabType SortOrder FormID GridID IsVisible IsActive',one(r for r in h if len(r)==9 and r[0]==t)),'IsVisible','IsActive') for t in (page+1,page+2)]
    sec=bools(rec('SectionID SectionName SectionTitle SectionType FormID GridID SortOrder IsCollapsible DefaultExpanded IsVisible',one(r for r in h if len(r)==10 and r[1]==section_name)),'IsCollapsible','DefaultExpanded','IsVisible')
    root=rec(lkeys,one(r for r in h if len(r)==12 and r[1]=='Page' and r[3]==page)); children=[rec(lkeys,one(r for r in h if len(r)==12 and r[1]=='Tab' and r[4]==t)) for t in (page+1,page+2)]
    section=rec(lkeys,one(r for r in h if len(r)==12 and r[1]=='Section' and r[5]==sec['SectionID'])); assert section['ParentLayoutID']==children[1]['LayoutID']
    assert all(section[k] is None for k in ('RowNo','ColumnNo','RowSpan','ColSpan')) and not any(len(r)==12 and r[1]=='Control' and r[2]==section['LayoutID'] for r in h)
    # Preserve all existing IDs; proposed parent/control LayoutIDs are fixture-only.
    parentid=2_000_000+page*10
    parent=rec(lkeys,[parentid,'Tab',root['LayoutID'],None,page,None,None,1,None,None,None,None])
    for t in children:t['ParentLayoutID']=parentid
    section.update(RowNo=1,ColumnNo=1,RowSpan=1,ColSpan=width)
    controls=[];compare=[]
    for i,(component,wire,disabled) in enumerate(fields,1):
        x=bywire[wire]; assert re.search(r"ColumnName:\s*'"+wire+r"',\s*TableId:\s*"+str(table)+r",\s*ColumnId:\s*"+str(x['ColumnId'])+r"\b",s)
        assert component=={'TXT':'BsInputControl','DRP':'BsDropdownControl','MCB':'BsDropdownControl','MSL':'BsDropdownControl','CHK':'BsCheckboxControl'}[x['ControlType']]
        controls.append(rec(lkeys,[parentid+i,'Control',section['LayoutID'],None,None,None,x['ColumnId'],i,i,1,1,width]))
        compare.append(dict(field=wire,columnId=x['ColumnId'],referenceComponent=component,referenceDisabled=disabled,row=i,column=1,colSpan=width,metadataControl=x['ControlType'],preCorrectionGuard='placeholder' if x.get('ValueAdapterKey') or x.get('ValidationSettingsJson') else 'standard control candidate'))
    if skill_only:
        arr=one(x for x in columns if x['ControlType']=='MCB')
        assert arr['ColumnName']=='ApplicationAreasJson' and arr['FieldName']=='applicationAreas' and arr['Length']==200 and arr['SqlDefaultExpression']=="N'[]'"
        assert [o['Value'] for o in json.loads(arr['OptionsJson'])]==re.findall(r"Value:\s*'([^']+)'",s)
    gridrow=rec('GridID TableID RowIdColumnId OpenTabId SchemaVersion ExecutionMode ExecutionRouteKey',one(r for r in g if len(r)==7 and r[0]==gridid))
    source=rec('SourceID GridID TableID',one(r for r in g if len(r)==3 and r[1]==gridid));source.update(ParentSourceId=None,RelationId=None)
    gc=[bools(rec('GridID ColumnID ColumnHeader ColumnOrder IsHidden IsLink DisplayType Searchable ValueKind',r),'IsHidden','IsLink','Searchable') for r in g if len(r)==9 and r[0]==gridid]
    for x in gc:
        for k in 'RendererKey ColumnWidth MinWidth Align HeaderAlignment OptionsJson Pinned FormatJson'.split():x[k]=None
    acts=[rec('ChildTabId SectionId ActionId ActionOrder',r)|{'IsVisible':True} for r in a if len(r)==4 and r[0] in (page+1,page+2)]
    tr=rec('TableId TableName PrimaryKeyColumnId TableLabel SoftDeleteColumnName IsStandardGridSource',one(r for r in g if len(r)==6 and r[0]==table));bools(tr,'IsStandardGridSource')
    doc=dict(SchemaVersion=3,Revisions={str(page):'offline-reverse-fixture-not-db-revision'},AppPages=[page_row],AppTabs=dict(Tabs=[dict(TabID=page,TabName=entity,TabTitle=entity,TabType='Tab',SortOrder=1,FormID=None,GridID=None,IsVisible=False,IsActive=True)],ChildTabs=tabs),AppSections=[sec],AppColumns={'DbColumns':[{'ColumnID':x['ColumnId'],'TableID':table} for x in columns]},AppLayoutMappings=[root,parent,*children,section,*controls],AppLayoutProperties=[dict(LayoutID=root['LayoutID'],Settings={'LayoutUnits':12}),dict(LayoutID=parentid,Settings={'TableID':table}),dict(LayoutID=section['LayoutID'],Settings={'SectionColumns':width,'AutoHeight':True})],AppGrids=[gridrow],AppGridColumns=gc,AppGridSources=[source],ToolbarActions=acts)
    snapshot=dict(Layout=dict(Document=doc,Columns=columns),Table=tr)
    (OUT/f'{module}.json').write_text(json.dumps(snapshot,indent=2)+'\n')
    sources=[form,schema,ids,ddl,*[seed/x for x in ['005_GridMetadata.sql','007_ToolbarActions.sql','009_ApplicationHierarchy.sql','027_AppColumnMetadata.sql']]]
    if skill_only:
        sources += list((base/'model').glob('*.ts')) + list((base/'hooks').glob('*.ts')) + list((base/'data').glob('*.ts')) + list((REF/'server/ptsOffice.Api/Modules/Skills').rglob('*.cs')) + [REF/'server/ptsOffice.Api/Infrastructure/Http/Validation/MasterDataJsonReader.cs',REF/'client/packages/my-bs-controls/src/components/controls/shared/BsControlType.ts']
    summary.append(dict(module=module,pageId=page,tableId=table,gridId=gridid,sectionId=sec['SectionID'],sectionLayoutId=section['LayoutID'],parentLayoutId=parentid,controls=compare,missingRegisteredColumns=missing,referenceSqlFacts=sqlfacts,sourceSha256={str(p.relative_to(REF)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sources}))
    if fixture_only: summary[-1]['fixtureOnlyRegisteredColumns']=fixture_only
    print(f'PASS {entity}: {len(controls)} mapped controls; section 6/12; grid {gridid}; {len(gc)} grid columns; missing registered SQL fields: {missing}')
module_keys=[m[1] for m in modules]
assert len({r['LayoutID'] for p in OUT.glob('*.json') if p.stem in module_keys for r in json.loads(p.read_text())['Layout']['Document']['AppLayoutMappings']})==sum(5+len(x['controls']) for x in summary)
evidence_path=OUT/('skill-reverse-evidence.json' if skill_only else 'reverse-evidence.json')
if department_only:
    old=json.loads(evidence_path.read_text())
    assert len(summary)==1
    updated=[summary[0] if e['module']=='departments' else e for e in old]
else:
    updated=summary
evidence_path.write_text(json.dumps(updated,indent=2)+'\n')
for module in module_keys:
    path=OUT/f'{module}.json';snapshot=json.loads(path.read_text());registered=[]
    for c in snapshot['Layout']['Columns']:
        parent=json.loads(c.get('ValidationSettingsJson') or '{}').get('WritePolicy',{}).get('Parent')
        if parent and not any(x['Table']['TableId']==parent['TableId'] for x in registered):
            candidate=one(json.loads((OUT/f'{m}.json').read_text()) for m in ['departments','countries','states','cities'] if json.loads((OUT/f'{m}.json').read_text())['Table']['TableId']==parent['TableId'])
            registered.append({'Table':candidate['Table'],'Columns':candidate['Layout']['Columns']})
    snapshot['RegisteredTables']=registered;path.write_text(json.dumps(snapshot,indent=2)+'\n')
print(f"PASS {sum(len(x['controls']) for x in summary)} controls across {len(summary)} source-backed snapshots; no live DB or native generator execution")
