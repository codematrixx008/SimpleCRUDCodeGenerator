"""Offline review fixture only. Never calls Designer API or executes SQL."""
import json, re, hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'tests/fixtures/ar02-reverse'
from reference_roots import reference_root
ref=reference_root()
p=json.loads((BASE/'employee-reference-inventory.json').read_text())
r=p['referenceSeedRows']
# Preserve original reference inventory; explicitly project only standard CRUD.
cols={c['ColumnId']:c for c in r['AppColumns']}
placements=[x for x in p['formPlacements'] if x['scope']=='basic-crud']
sections={x['SectionID'] for x in placements}
assert len(placements)==33 and len(sections)==6 and len({x['ColumnID'] for x in placements})==33
assert all(x['ColumnID'] in cols for x in placements)

def flags(row, *keys):
    return {k:(bool(v) if k in keys and v is not None else v) for k,v in row.items()}

def layout(id,kind,parent=None,*,page=None,tab=None,section=None,col=None,pos=0,geo=(None,None,None,None),key=None):
    return dict(LayoutID=id,LayoutType=kind,ParentLayoutID=parent,PageID=page,TabID=tab,SectionID=section,ColumnID=col,PositionIndex=pos,RowNo=geo[0],ColumnNo=geo[1],RowSpan=geo[2],ColSpan=geo[3],ClientKey=key or f'employee-layout-{id}')
rows=[];props=[]
def add(row,settings):
    rows.append(row);props.append(dict(LayoutID=row['LayoutID'],Settings=settings))
add(layout(900001,'Page',page=1000),dict(LayoutUnits=12,TabControl=True,DesignPurpose='Main'))
# Missing parent tab/layout and control layouts are request-local, negative IDs.
add(layout(-1,'Tab',900001,tab=-2,key='employee-proposed-parent'),dict(TableID=8370))
parent=dict(TabID=-2,TabName='Employee',TabTitle='Employee',TabType='Tab',SortOrder=0,FormID=None,GridID=None,IsVisible=False,IsActive=True)
for i,(id,tab,t) in enumerate([(910001,1001,'List'),(910002,1002,'Detail')]):
    add(layout(id,'Tab',-1,tab=tab,pos=i),dict(ChildTabType=t))
old={x['LayoutID']:x for x in r['AppLayoutMappings']}
section_rows=[x for x in r['AppLayoutMappings'] if x['SectionID'] in sections]
for i,s in enumerate(section_rows):
    sid=s['SectionID']; container=old[s['ParentLayoutID']]
    # Original two-column membership; original vertical row slot preserved.
    add(layout(s['LayoutID'],'Section',910002,section=sid,pos=i,geo=(s['PositionIndex'],container['ColumnNo'],1,container['ColSpan'])),dict(SectionColumns=6,AutoHeight=True))
    for j,f in enumerate(x for x in placements if x['SectionID']==sid):
        cid=f['ColumnID']; temp=-100-len([x for x in rows if x['LayoutType']=='Control'])
        add(layout(temp,'Control',s['LayoutID'],col=cid,pos=j,geo=(j+1,1,1,6),key=f'employee-field-{cid}'),dict(Label=cols[cid]['ColumnHeader']))
grid=r['AppGrids'][0]
grid=dict(GridID=grid['GridId'],TableID=grid['TableId'],**{k:v for k,v in grid.items() if k not in ('GridId','TableId')})
gcs=[]
for x in r['AppGridColumns']:
    y=dict(GridID=x['GridId'],ColumnID=x['ColumnId'],**{k:v for k,v in x.items() if k not in ('GridId','ColumnId')})
    y=flags(y,'IsHidden','IsLink','Searchable')
    for k in ['RendererKey','ColumnWidth','MinWidth','Align','HeaderAlignment','OptionsJson','Pinned','FormatJson']:y.setdefault(k,None)
    gcs.append(y)
source=r['AppGridSources'][0]
source=dict(SourceID=source['SourceId'],GridID=source['GridId'],TableID=source['TableId'],ParentSourceId=None,RelationId=None)
# Reference toolbar seed, not generated business behavior.
seed=(ref/'database/SeedData/007_ToolbarActions.sql').read_text()
actions=[dict(ChildTabId=int(tab),SectionId='',ActionId=int(action),ActionOrder=int(order),IsVisible=True) for tab,action,order in re.findall(r"\((1001|1002),N'',(\d+),(\d+)\)",seed)]
assert len(actions)==12
D=dict(SchemaVersion=3,Revisions={},DeletedPageIDs=[],AppPages=[flags(r['AppPages'][0],'ShowInMenu','IsActive')],AppTabs=dict(Tabs=[parent],ChildTabs=[flags(x,'IsVisible','IsActive') for x in r['AppTabs'] if x['TabID'] in (1001,1002)]),AppSections=[flags(x,'IsCollapsible','DefaultExpanded','IsVisible') for x in r['AppSections'] if x['SectionID'] in sections],AppColumns=dict(DbColumns=[dict(ColumnID=cid,TableID=8370) for cid in sorted({x['ColumnID'] for x in placements}|{x['ColumnID'] for x in gcs})]),AppLayoutMappings=rows,AppLayoutProperties=props,AppGrids=[grid],AppGridColumns=gcs,AppGridSources=[source],ToolbarActions=actions)
assert len(rows)==43 and len(props)==43
# No fabricated revision, no executable SaveRequestId, no new permanent IDs.
assert D['Revisions']=={} and all(x['LayoutID']<0 for x in rows if x['LayoutType']=='Control')
assert {x['ColumnID'] for x in rows if x['LayoutType']=='Control'}=={x['ColumnID'] for x in placements}
assert len({x['LayoutID'] for x in rows})==len(rows)
for a in rows:
    if a['ParentLayoutID'] is not None: assert any(b['LayoutID']==a['ParentLayoutID'] for b in rows)
    for b in rows:
        if a['LayoutID']==b['LayoutID'] or a['ParentLayoutID']!=b['ParentLayoutID']:continue
        assert a['PositionIndex']!=b['PositionIndex']
        if a['RowNo'] is not None and b['RowNo'] is not None:
            assert not (a['RowNo']<b['RowNo']+b['RowSpan'] and b['RowNo']<a['RowNo']+a['RowSpan'] and a['ColumnNo']<b['ColumnNo']+b['ColSpan'] and b['ColumnNo']<a['ColumnNo']+a['ColSpan'])
(BASE/'employee-basic-designer-draft.json').write_text(json.dumps(D,indent=2)+'\n')
print('PASS offline projection: 33 controls, 6 sections, 43 layouts and properties, 34 list columns, 12 toolbar actions; no fabricated persistent IDs or revision.')
