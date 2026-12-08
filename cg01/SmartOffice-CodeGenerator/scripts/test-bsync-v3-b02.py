"""Focused B02 static/independent geometry oracle. Actual C# rendering remains a native fixture gate."""
from pathlib import Path
import json, re, hashlib
root=Path(__file__).resolve().parents[1]
server=root/'Server'; fresh=server/'CodeGeneration'; templates=server/'Templates/StandardCrud/React'
builder=(fresh/'TokenBuilders/DetailFormTokenBuilder.cs').read_text()
flow=(fresh/'TokenBuilders/GroupedFormLayout.cs').read_text()
engine=(fresh/'Engine/ModuleCodeGenerator.cs').read_text() + (Path(__file__).resolve().parents[1]/'Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs').read_text()
assert all(x in flow for x in ('g.RowSpan != 1','g.Row != row','g.Column != column','g.ColSpan * 12 % width != 0','controls[start..index]'))
assert all(x in builder for x in ('GroupedFormLayout.CanFlow','GroupedFormLayout.Groups','Placement(control.Geometry)','AR03 exact geometry fallback','pairedLabel','responsive=\\"container\\"','css.Length == 0 ? ""'))
assert 'bodyClassName=\\"app-section-fields\\"' in builder
assert '!independentForm || sections.All(s => s.Geometry.ColSpan == canvasColumns)' in builder
assert 'GroupedFormLayout.OuterColumn(section.Geometry, canvasColumns)' in builder
assert 'min-width: 768px' in builder and 'min-width: 460px' in builder
assert 'appSectionId={{{section.SectionId}}} layoutId={{{section.LayoutId}}}' in builder # component placement input only
assert all('layoutId=' not in line for line in builder.splitlines() if 'sectionId={Literal(section.Name)}' in line and 'title=' not in line)
for name in ['SectionList','DeclaredSectionList','AuthoredPhoneSection','AuthoredAddressSection']:
    text=(templates/(name+'.sbn')).read_text()
    assert 'layoutId=' not in text and 'data-app-layout-id=' not in text and 'applicationMetadata' not in text
assert '__layoutId:props.layoutId' in (templates/'SectionList.sbn').read_text()
assert 'props.layoutId}:${props.parentId}' in (templates/'SectionList.sbn').read_text()
for name in ['DetailForm','SectionCrudForm']:
    text=(templates/(name+'.sbn')).read_text(); assert '{{ detail_form_styles }}' in text and '<style>{{ detail_form_styles }}</style>' not in text
validator=(server/'ChangeManagement/Review/TargetFrameworkContractValidator.cs').read_text()
assert 'TargetFrameworkContractValidator.Validate' in engine and 'retired runtime metadata is not supported' in engine
assert all(x in validator for x in ('layout/BsPageColumns','Layout + ".tsx"','Layout + ".css"','app-form.css','FRESH_FRAMEWORK_REVISION'))
assert 'data-app-layout-id=' not in (fresh/'TokenBuilders/SectionGridTokenBuilder.cs').read_text()
# Independent placement oracle: simulate automatic row-major wrapping in 12 tracks.
def can_flow(items,width):
    position=0
    for row,col,rs,span in items:
        if rs!=1 or span*12%width or span<1 or col<1 or col+span-1>width:return False
        if (row-1)*12+(col-1)*12/width!=position:return False
        position+=span*12//width
    return True
cases=[('single full width',12,[(1,1,1,12),(2,1,1,12)],True),('paired then full',12,[(1,1,1,6),(1,7,1,6),(2,1,1,12)],True),('8 units halves',8,[(1,1,1,4),(1,5,1,4)],True),('fractional 3 of 8',8,[(1,1,1,3)],False),('rowspan',12,[(1,1,2,6),(1,7,1,6)],False),('leading gap',12,[(1,2,1,11)],False),('row gap',12,[(1,1,1,12),(3,1,1,12)],False),('incomplete prior row',12,[(1,1,1,6),(2,1,1,12)],False),('reverse focus order',12,[(1,7,1,6),(1,1,1,6)],False),('last partial row',12,[(1,1,1,6)],True)]
for name,width,geometry,expected in cases:
    assert can_flow(geometry,width)==expected,name
print('PASS B02 static contracts and 10 independent placement-oracle cases (not C# execution).')
contact=json.loads((root/'tests/fixtures/contact-v1/contact-native-fixture.json').read_text())['Layout']['Document']
rows=sorted((l for l in contact['AppLayoutMappings'] if l['LayoutType']=='Control'),key=lambda x:x['PositionIndex'])
assert can_flow([(l['RowNo'],l['ColumnNo'],l['RowSpan'],l['ColSpan']) for l in rows],6)
assert len(rows)==6 and all(l['ColSpan']==6 for l in rows)
print('PASS Contact six consecutive full-width controls qualify for one group; outer half-width main form now uses native xl; independent forms retain scoped fallback.')
