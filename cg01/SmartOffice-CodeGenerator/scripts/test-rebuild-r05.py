"""Independent metadata geometry and source guards; never executes C#/Scriban or writes target."""
from pathlib import Path
import json,re,copy
root=Path(__file__).resolve().parents[1]; server=root/'Server'; cg=server/'CodeGeneration'
layout=(cg/'Metadata/FormLayoutMetadata.cs').read_text(); builder=(cg/'Metadata/GenerationMetadataBuilder.cs').read_text(); renderer=(cg/'TokenBuilders/DetailFormTokenBuilder.cs').read_text(); schema=(cg/'Metadata/FormSchemaMetadata.cs').read_text(); react=(cg/'TokenBuilders/ReactTokenBuilder.cs').read_text(); backend=(cg/'TokenBuilders/BackendTokenBuilder.cs').read_text()
assert all(s in layout for s in ('doc.AppLayoutMappings','doc.AppLayoutProperties','ParentLayoutID','SectionColumns','LayoutUnits','CheckOverlap','RowSpan','ColSpan','AutoHeight','ColumnID'))
assert all(s in renderer for s in ('BsFieldScope','BsPageColumn','BsSectionForm','model.FormLayout.CanvasColumns','Tracks(section.Columns)','Placement(control.Geometry)','@container','appSectionId','layoutId','Review required:'))
assert '* 12 /' not in renderer and '/ model.FormLayout.CanvasColumns' not in renderer
assert 'FormSchema is not null' in react and 'Pick<' in react and 'FormCandidate' in backend
assert 'IsReadOnly' in schema and 'IsDisabled' in schema and 'visiblePlacements' in builder
assert not re.search(r'\bsys\.(tables|columns|indexes)|INFORMATION_SCHEMA|BaselineSourceReader|FormTsxTargetProvider', '\n'.join(p.read_text() for p in cg.rglob('*.cs')),re.I)
assert all((server/'Templates/StandardCrud'/p).exists() for p in ['Backend/Repository.sbn','Backend/Service.sbn'])
print('PASS fresh R05 source guards: committed hierarchy, independent widths, BS wrappers, visibility/write separation, no catalog/baseline resolver or legacy resolver')
def check(rows,width):
    used=set()
    for p in rows:
        r,c,rs,cs=(p[k] for k in ('RowNo','ColumnNo','RowSpan','ColSpan'))
        if not all(type(x) is int and x>=1 for x in (r,c,rs,cs)) or c+cs-1>width or r+rs>1001: raise ValueError('bounds')
        for y in range(r,r+rs):
            for x in range(c,c+cs):
                if (y,x) in used: raise ValueError('overlap')
                used.add((y,x))
widths=set()
for f in sorted((root/'tests/fixtures/form-tsx').glob('*.json')):
    d=json.loads(f.read_text())['Document']; rows=d['AppLayoutMappings']; settings={p['LayoutID']:p['Settings'] for p in d['AppLayoutProperties']}; page=next(p for p in rows if p['LayoutType']=='Page'); width=settings.get(page['LayoutID'],{}).get('LayoutUnits',8); widths.add(width)
    sections=[p for p in rows if p['LayoutType']=='Section']; check(sections,width)
    for s in sections: check([p for p in rows if p['ParentLayoutID']==s['LayoutID']],settings.get(s['LayoutID'],{}).get('SectionColumns',width))
    print('PASS independent geometry check:',f.stem,'page width',width)
assert widths=={8,12}
rows=[dict(RowNo=1,ColumnNo=1,RowSpan=2,ColSpan=3),dict(RowNo=1,ColumnNo=4,RowSpan=1,ColSpan=5)]
check(rows,8)
for k,v in [('ColumnNo',2),('RowNo',None),('ColSpan',9)]:
    bad=copy.deepcopy(rows);bad[1][k]=v
    try: check(bad,8)
    except ValueError: pass
    else: raise AssertionError(k)
print('PASS independent 3-of-8 exact span, RowSpan, overlap and invalid/missing geometry cases; native R05 fixture remains pending')
